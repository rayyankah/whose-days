// Hand-worked cases for the Whose Days engine. Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toDay, toIso, addDays, topoSort, analyzeOrder, analyzeSeason, draftRevisedDateRequest,
} from '../src/engine/index.js';

// A -> B -> C chain: factory 5, buyer approval 5, factory 10. Start 1 Jan, plan ex-factory 21 Jan.
function chain({ a, b, c }) {
  return {
    key: 'PO-T1', buyer: 'Test Buyer', style: 'Tee', quantity: 1000,
    start: '2026-01-01', plannedExFactory: '2026-01-21',
    milestones: [
      { key: 'A', name: 'Lab dip submission', owner: 'factory', plan: { factory: 5 }, ...a },
      { key: 'B', name: 'Lab dip approval', owner: 'buyer', dependsOn: ['A'], plan: { buyer: 5 }, ...b },
      { key: 'C', name: 'Bulk production', owner: 'factory', dependsOn: ['B'], plan: { factory: 10 }, terminal: true, ...c },
    ],
  };
}

test('dates round-trip in UTC', () => {
  assert.equal(toIso(toDay('2026-03-01')), '2026-03-01');
  assert.equal(addDays('2026-02-27', 2), '2026-03-01');
  assert.equal(toDay('2026-01-02') - toDay('2026-01-01'), 1);
  assert.throws(() => toDay('1 Jan 2026'));
});

test('topoSort finds cycles and unknown dependencies', () => {
  assert.throws(() => topoSort([{ key: 'X', dependsOn: ['Y'] }]), /waits for step Y, which is missing/);
  assert.throws(
    () => topoSort([{ key: 'X', dependsOn: ['Y'] }, { key: 'Y', dependsOn: ['X'] }]),
    /cycle/,
  );
});

test('everything on time: no slip, nobody owns any days', () => {
  const o = chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }] },
    b: { segments: [{ party: 'buyer', from: '2026-01-06', to: '2026-01-11' }] },
    c: { segments: [{ party: 'factory', from: '2026-01-11', to: '2026-01-21' }] },
  });
  const r = analyzeOrder(o, '2026-01-25');
  assert.equal(r.forecastExFactory, '2026-01-21');
  assert.equal(r.slipDays, 0);
  assert.deepEqual([r.attribution.buyerDays, r.attribution.factoryDays], [0, 0]);
  assert.equal(r.status, 'on-track');
  assert.deepEqual(r.criticalPath, ['A', 'B', 'C']);
});

test('buyer sits on the approval for 12 days: 7 days are the buyer\'s', () => {
  const o = chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }] },
    b: { segments: [{ party: 'buyer', from: '2026-01-06', to: '2026-01-18' }] },
    c: { segments: [{ party: 'factory', from: '2026-01-18', to: '2026-01-28' }] },
  });
  const r = analyzeOrder(o, '2026-02-01');
  assert.equal(r.forecastExFactory, '2026-01-28');
  assert.equal(r.slipDays, 7);
  assert.equal(r.attribution.buyerDays, 7);
  assert.equal(r.attribution.factoryDays, 0);
  assert.equal(r.butFor.buyerOnTime, '2026-01-21');
  assert.equal(r.status, 'late');
  const strip = r.strip.filter((s) => s.over);
  assert.deepEqual(strip.map((s) => [s.milestone, s.party, s.days]), [['B', 'buyer', 7]]);
});

test('factory late on its own step: 2 days are the factory\'s', () => {
  const o = chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-08' }] },
    b: { segments: [{ party: 'buyer', from: '2026-01-08', to: '2026-01-13' }] },
    c: { segments: [{ party: 'factory', from: '2026-01-13', to: '2026-01-23' }] },
  });
  const r = analyzeOrder(o, '2026-02-01');
  assert.equal(r.slipDays, 2);
  assert.equal(r.attribution.factoryDays, 2);
  assert.equal(r.attribution.buyerDays, 0);
});

test('an overdue buyer approval on the critical path raises an act-now alert', () => {
  const o = chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }] },
    b: { segments: [{ party: 'buyer', from: '2026-01-06' }] }, // still waiting
    c: {},
  });
  const r = analyzeOrder(o, '2026-01-15'); // 9 days waiting vs 5 agreed
  assert.equal(r.forecastExFactory, '2026-01-25');
  assert.equal(r.slipDays, 4);
  assert.equal(r.attribution.buyerDays, 4);
  const alert = r.alerts.find((a) => a.type === 'buyer-overdue');
  assert.ok(alert, 'alert expected');
  assert.equal(alert.severity, 'act-now');
  assert.equal(alert.overdueDays, 4);
  assert.equal(alert.shipImpactDays, 4);
  assert.match(alert.message, /Ask the buyer for a revised date today/);
});

test('a buyer approval overdue but with slack only gets a watch alert', () => {
  const o = {
    key: 'PO-T2', buyer: 'B', style: 'S', quantity: 1, start: '2026-01-01', plannedExFactory: '2026-01-31',
    milestones: [
      { key: 'LONG', name: 'Fabric', owner: 'factory', plan: { factory: 25 } },
      { key: 'APP', name: 'Fit approval', owner: 'buyer', plan: { buyer: 5 }, segments: [{ party: 'buyer', from: '2026-01-01' }] },
      { key: 'END', name: 'Ship', owner: 'factory', dependsOn: ['LONG', 'APP'], plan: { factory: 5 }, terminal: true },
    ],
  };
  // LONG not started either: make it in progress on plan so it is not idle.
  o.milestones[0].segments = [{ party: 'factory', from: '2026-01-01' }];
  const r = analyzeOrder(o, '2026-01-09'); // APP waited 8 vs 5, but LONG runs to 26 Jan
  const alert = r.alerts.find((a) => a.type === 'buyer-overdue');
  assert.equal(alert.severity, 'watch');
  assert.equal(r.slipDays, 0);
});

test('a step nobody has started yet is idle time of its owner', () => {
  const o = chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }] },
    b: { segments: [{ party: 'buyer', from: '2026-01-06', to: '2026-01-11' }] },
    c: {},
  });
  const r = analyzeOrder(o, '2026-01-14'); // C could start 11 Jan, not started by 14 Jan
  assert.equal(r.forecastExFactory, '2026-01-24');
  assert.equal(r.attribution.factoryDays, 3);
  assert.equal(r.attribution.buyerDays, 0);
});

test('rework inside an approval: rework is the factory\'s, extra review is the buyer\'s', () => {
  const o = chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }] },
    b: {
      segments: [
        { party: 'buyer', from: '2026-01-06', to: '2026-01-11' }, // rejected
        { party: 'factory', from: '2026-01-11', to: '2026-01-17' }, // redo
        { party: 'buyer', from: '2026-01-17', to: '2026-01-20' }, // second review
      ],
    },
    c: { segments: [{ party: 'factory', from: '2026-01-20', to: '2026-01-30' }] },
  });
  const r = analyzeOrder(o, '2026-02-05');
  assert.equal(r.slipDays, 9);
  assert.equal(r.attribution.factoryDays, 6);
  assert.equal(r.attribution.buyerDays, 3);
  assert.equal(r.attribution.concurrentDays, 0);
});

test('a buyer change of standard makes the rework the buyer\'s', () => {
  const o = chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }] },
    b: {
      segments: [
        { party: 'buyer', from: '2026-01-06', to: '2026-01-11', note: 'Buyer changed colour standard' },
        { party: 'buyer', from: '2026-01-11', to: '2026-01-17', note: 'Redo for new standard (buyer change)' },
        { party: 'buyer', from: '2026-01-17', to: '2026-01-20' },
      ],
    },
    c: { segments: [{ party: 'factory', from: '2026-01-20', to: '2026-01-30' }] },
  });
  const r = analyzeOrder(o, '2026-02-05');
  assert.equal(r.attribution.buyerDays, 9);
  assert.equal(r.attribution.factoryDays, 0);
});

test('both late on parallel paths at once: concurrent days, nobody owns them alone', () => {
  const base = (aTo, bTo) => ({
    key: 'PO-T3', buyer: 'B', style: 'S', quantity: 1, start: '2026-01-01', plannedExFactory: '2026-01-16',
    milestones: [
      { key: 'TRIMS', name: 'Trims in-house', owner: 'factory', plan: { factory: 10 }, segments: [{ party: 'factory', from: '2026-01-01', to: aTo }] },
      { key: 'FIT', name: 'Fit approval', owner: 'buyer', plan: { buyer: 10 }, segments: [{ party: 'buyer', from: '2026-01-01', to: bTo }] },
      { key: 'CUT', name: 'Cutting', owner: 'factory', dependsOn: ['TRIMS', 'FIT'], plan: { factory: 5 }, terminal: true },
    ],
  });
  // Both 4 days late: neither alone moved the date.
  let r = analyzeOrder(base('2026-01-15', '2026-01-15'), '2026-01-15');
  assert.equal(r.slipDays, 4);
  assert.equal(r.attribution.buyerDays, 0);
  assert.equal(r.attribution.factoryDays, 0);
  assert.equal(r.attribution.concurrentDays, 4);
  // Factory 4 late, buyer 6 late: buyer alone owns 2, 4 are concurrent.
  r = analyzeOrder(base('2026-01-15', '2026-01-17'), '2026-01-17');
  assert.equal(r.slipDays, 6);
  assert.equal(r.attribution.buyerDays, 2);
  assert.equal(r.attribution.factoryDays, 0);
  assert.equal(r.attribution.concurrentDays, 4);
});

test('draft request: built from dated facts, only when the buyer moved the date', () => {
  const late = analyzeOrder(chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }] },
    b: { segments: [{ party: 'buyer', from: '2026-01-06', to: '2026-01-18' }] },
    c: { segments: [{ party: 'factory', from: '2026-01-18', to: '2026-01-28' }] },
  }), '2026-02-01');
  const d = draftRevisedDateRequest(late, { factoryName: 'Sample Knit Ltd', contactName: 'Ms Rahman' });
  assert.equal(d.canSend, true);
  assert.match(d.subject, /PO-T1: revised ex-factory date 28 Jan 2026/);
  assert.match(d.body, /7 days of this change come from approval times/);
  assert.match(d.body, /Lab dip approval: sent 6 Jan 2026, reply on 18 Jan 2026; 12 days with you against 5 days agreed/);
  assert.equal(d.evidence.length, 1);

  const ok = analyzeOrder(chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-08' }] },
    b: { segments: [{ party: 'buyer', from: '2026-01-08', to: '2026-01-13' }] },
    c: {},
  }), '2026-01-13');
  const d2 = draftRevisedDateRequest(ok);
  assert.equal(d2.canSend, false);
});

test('factory recovers time: late days are measured against the agreed date and shared fairly', () => {
  // Found live on 10 Dec 2026: sewing finished 7 days early, the order was 2 days late, and
  // the table said "buyer's days 7". Factory 2 over (A), buyer 7 over (B), factory 7 under (C).
  const r = analyzeOrder(chain({
    a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-08' }] },
    b: { segments: [{ party: 'buyer', from: '2026-01-08', to: '2026-01-20' }] },
    c: { segments: [{ party: 'factory', from: '2026-01-20', to: '2026-01-23' }] },
  }), '2026-01-23');
  const a = r.attribution;
  assert.equal(r.slipDays, 2);
  // Either side alone keeping to the agreed times would have avoided both late days.
  assert.equal(a.buyerDays, 0);
  assert.equal(a.factoryDays, 0);
  assert.equal(a.sharedDays, 2);
  assert.equal(a.overlapDays, 2);
  assert.equal(a.buyerDays + a.factoryDays + a.sharedDays, r.slipDays);
  assert.equal(a.movedBy.buyer, 7); // context: the approval over-run moved the schedule 7 days

  const d = draftRevisedDateRequest(r, { factoryName: 'Sample Knit Ltd', contactName: 'Ms Rahman' });
  assert.equal(d.canSend, true);
  assert.doesNotMatch(d.body, /7 days of/); // never claim more than the days late
  assert.match(d.body, /2 days would not have been lost if either side had kept to the agreed times/);
  assert.match(d.body, /we would ship by the agreed date/);
});

test('the parts always add up to the days late', () => {
  const cases = [
    { a: '2026-01-06', b: '2026-01-18', c: '2026-01-28' },
    { a: '2026-01-08', b: '2026-01-20', c: '2026-01-23' },
    { a: '2026-01-09', b: '2026-01-14', c: '2026-01-26' },
    { a: '2026-01-06', b: '2026-01-11', c: '2026-01-21' },
  ];
  for (const t of cases) {
    const r = analyzeOrder(chain({
      a: { segments: [{ party: 'factory', from: '2026-01-01', to: t.a }] },
      b: { segments: [{ party: 'buyer', from: t.a, to: t.b }] },
      c: { segments: [{ party: 'factory', from: t.b, to: t.c }] },
    }), t.c);
    const a = r.attribution;
    assert.equal(a.buyerDays + a.factoryDays + a.sharedDays, Math.max(0, r.slipDays), JSON.stringify(t));
    assert.ok(a.buyerDays >= 0 && a.factoryDays >= 0 && a.sharedDays >= 0);
  }
});

test('season summary counts orders and owned days', () => {
  const s = analyzeSeason([
    chain({
      a: { segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }] },
      b: { segments: [{ party: 'buyer', from: '2026-01-06', to: '2026-01-18' }] },
      c: { segments: [{ party: 'factory', from: '2026-01-18', to: '2026-01-28' }] },
    }),
  ], '2026-02-01');
  assert.equal(s.totals.orders, 1);
  assert.equal(s.totals.late, 1);
  assert.equal(s.totals.buyerDays, 7);
});
