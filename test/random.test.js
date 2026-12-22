// Property test: 3,000 random orders (random times, idle gaps, rework, late or early steps, stopped
// on a random day). Whatever happened, these statements have to hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeOrder, freightIfFlown, buyerRecord, ifBuyerAnswers, buildRevision, applyRevisions, draftRevisedDateRequest } from '../src/engine/index.js';
import { addDays, daysBetween } from '../src/engine/dates.js';
import { TNA_TEMPLATE, TEMPLATE_DAYS } from '../src/sample/season.js';

const START = '2026-09-01';

function generator(seed) { // mulberry32: the same orders on every run
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Plays an order out day by day, then keeps only what was known on `asOf`. */
function randomOrder(rnd, n) {
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const ends = {};
  const plan = TNA_TEMPLATE.map((m) => {
    const from = m.dependsOn.reduce((d, k) => (ends[k] > d ? ends[k] : d), START);
    const agreed = m.plan[m.owner];
    const took = Math.max(1, agreed + (rnd() < 0.45 ? int(-3, 9) : 0));
    const start = addDays(from, m.owner === 'factory' && rnd() < 0.1 ? int(1, 4) : 0);
    const segments = [{ party: m.owner, from: start, to: addDays(start, took) }];
    if (m.owner === 'buyer' && rnd() < 0.15) { // rejected: the factory reworks it, the buyer looks again
      const back = addDays(segments[0].to, int(1, 5));
      segments.push({ party: 'factory', from: segments[0].to, to: back }, { party: 'buyer', from: back, to: addDays(back, int(1, 6)) });
    }
    ends[m.key] = segments[segments.length - 1].to;
    return { ...m, segments };
  });
  const asOf = addDays(START, int(1, daysBetween(START, ends.EXF) + 3));
  const milestones = plan.map((m) => {
    const segments = m.segments.filter((s) => s.from < asOf).map((s) => (s.to <= asOf ? s : { party: s.party, from: s.from }));
    return { ...m, segments };
  });
  const order = { key: `R-${n}`, buyer: `Buyer ${n % 4}`, style: 'x', quantity: int(500, 20000), kgPerPiece: 0.3, start: START, plannedExFactory: addDays(START, TEMPLATE_DAYS), milestones };
  return { order, asOf, shipped: ends.EXF };
}

test('3,000 random orders: the split always adds up, and nobody is charged for days they did not cause', () => {
  const rnd = generator(20261222);
  let late = 0; let shippedLate = 0; let waited = 0; let revised = 0;
  for (let n = 0; n < 3000; n++) {
    const { order, asOf, shipped } = randomOrder(rnd, n);
    const r = analyzeOrder(order, asOf);
    const a = r.attribution;
    const where = `order ${n} on ${asOf}`;
    const parts = [a.buyerDays, a.factoryDays, a.sharedDays];
    assert.ok(parts.every((x) => Number.isInteger(x) && x >= 0), `${where}: ${parts}`);
    assert.equal(parts[0] + parts[1] + parts[2], Math.max(0, r.slipDays), `${where}: parts add up to the days late`);
    assert.equal(r.slipDays, daysBetween(r.plannedExFactory, r.forecastExFactory), where);

    // A side that never ran over is never given a day.
    const over = (p) => r.milestones.some((m) => m.excess[p] > 0);
    if (!over('buyer')) assert.equal(a.buyerDays + a.sharedDays, 0, `${where}: the buyer kept to every time`);
    if (!over('factory')) assert.equal(a.factoryDays + a.sharedDays, 0, `${where}: the factory kept to every time`);

    // Once it has shipped, the forecast is the day it really left.
    if (shipped <= asOf) { assert.equal(r.forecastExFactory, shipped, `${where}: shipped`); if (r.slipDays > 0) shippedLate += 1; }

    const f = freightIfFlown(r, order);
    if (f) assert.equal(f.buyerUsd + f.factoryUsd + f.sharedUsd, f.totalUsd, `${where}: freight adds up`);

    // Waiting longer never brings the ship date forward.
    const w = ifBuyerAnswers(order, r);
    if (w) { waited += 1; w.options.reduce((p, x) => { assert.ok(x.slipDays >= p, `${where}: waiting`); return x.slipDays; }, 0); }

    // No letter goes to a buyer who owns none of the late days.
    if (a.buyerDays + a.sharedDays === 0) assert.equal(draftRevisedDateRequest(r, { factoryName: 'F', contactName: 'C' }).canSend, false, `${where}: no letter`);

    if (r.slipDays > 0) {
      late += 1;
      const { revision } = buildRevision(r, { date: r.forecastExFactory, agreedBy: 'C' });
      if (revision) {
        revised += 1;
        const after = analyzeOrder(applyRevisions(order, [revision]), asOf);
        assert.equal(after.slipDays, 0, `${where}: on time after the agreed date`);
        assert.equal(after.attribution.buyerDays + after.attribution.factoryDays + after.attribution.sharedDays, 0, `${where}: nothing charged twice`);
        assert.equal(buyerRecord([after])[0].lateDays, a.buyerDays, `${where}: the buyer's days stay on record`);
      }
    }
  }
  // The generator has to reach the interesting cases, or the checks above mean little.
  assert.ok(late > 500 && shippedLate > 20 && waited > 200 && revised > 400, `late ${late}, shipped late ${shippedLate}, waiting ${waited}, revised ${revised}`);
});
