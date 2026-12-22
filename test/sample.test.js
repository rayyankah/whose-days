// The sample season must tell exactly the stories the demo and the README promise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleSeason, TNA_TEMPLATE, TEMPLATE_DAYS } from '../src/sample/season.js';
import { analyzeSeason, analyzeOrder, forwardPass, toDay, draftRevisedDateRequest } from '../src/engine/index.js';

const AS_OF = '2026-12-08';
const season = buildSampleSeason(AS_OF);
const result = analyzeSeason(season.orders, AS_OF);
const byKey = Object.fromEntries(result.orders.map((r) => [r.key, r]));

test('template critical path is 71 days', () => {
  const s = forwardPass(TNA_TEMPLATE, 0, (m) => ({ duration: (m.plan.factory || 0) + (m.plan.buyer || 0) }));
  assert.equal(s.get('EXF').finish, TEMPLATE_DAYS);
});

test("PO-4521: 9 days late, 7 of them the buyer's (lab dip approval)", () => {
  const r = byKey['PO-4521'];
  assert.equal(r.slipDays, 9);
  assert.equal(r.attribution.buyerDays, 7);
  assert.equal(r.attribution.factoryDays, 2);
  assert.equal(r.status, 'late');
  const ld = r.milestones.find((m) => m.key === 'LD-APP');
  assert.equal(ld.total.buyer, 12);
  assert.equal(ld.critical, true);
});

test('PO-4533: PP approval overdue now, act-now alert, ship date moves 4 days', () => {
  const r = byKey['PO-4533'];
  const a = r.alerts.find((x) => x.type === 'buyer-overdue');
  assert.equal(a.severity, 'act-now');
  assert.equal(a.overdueDays, 4);
  assert.equal(a.shipImpactDays, 4);
  assert.equal(r.slipDays, 4);
});

test('PO-4540 is on track', () => {
  const r = byKey['PO-4540'];
  assert.equal(r.slipDays, 0);
  assert.equal(r.status, 'on-track');
  assert.equal(r.alerts.length, 0);
});

test("PO-4547: the factory's own 6 days, and no request is drafted to the buyer", () => {
  const r = byKey['PO-4547'];
  assert.equal(r.slipDays, 6);
  assert.equal(r.attribution.factoryDays, 6);
  assert.equal(r.attribution.buyerDays, 0);
  assert.equal(draftRevisedDateRequest(r).canSend, false);
});

test("PO-4552: buyer changed the colour standard, 8 days are the buyer's", () => {
  const r = byKey['PO-4552'];
  assert.equal(r.slipDays, 8);
  assert.equal(r.attribution.buyerDays, 8);
  assert.equal(r.attribution.factoryDays, 0);
});

test("PO-4560: shipped 3 days late, all the factory's", () => {
  const r = byKey['PO-4560'];
  assert.equal(r.slipDays, 3);
  assert.equal(r.attribution.factoryDays, 3);
  assert.equal(r.milestones.every((m) => m.status === 'done'), true);
});

test('season totals', () => {
  assert.equal(result.totals.orders, 6);
  assert.equal(result.totals.onTrack, 1);
  assert.equal(result.totals.buyerDays, 7 + 4 + 8);
  assert.equal(result.totals.factoryDays, 2 + 6 + 3);
  assert.equal(result.totals.actNow, 1);
});

test('the season tells the same story whatever day it is built on', () => {
  for (const day of ['2027-01-15', '2026-06-30']) {
    const s = buildSampleSeason(day);
    const r = analyzeOrder(s.orders[0], day);
    assert.equal(r.slipDays, 9);
    assert.equal(r.attribution.buyerDays, 7);
  }
});

test('nothing in the sample happens after today', () => {
  const today = toDay(AS_OF);
  for (const o of season.orders) {
    for (const m of o.milestones) {
      for (const s of m.segments || []) {
        assert.ok(toDay(s.from) <= today, `${o.key} ${m.key} starts in the future`);
        if (s.to) assert.ok(toDay(s.to) <= today, `${o.key} ${m.key} ends in the future`);
      }
    }
  }
});
