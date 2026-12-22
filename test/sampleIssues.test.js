import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleSeason } from '../src/sample/season.js';
import { analyzeSeason } from '../src/engine/index.js';
import { orderIssuePayload, stepIssuePayload, chunks, pickIssueTypes, sampleAnchor, nextSampleLoad } from '../src/jira/sampleIssues.js';
import { orderFromJira } from '../src/jira/mapping.js';

const today = '2026-12-09';
const ids = { projectId: '10000', issueTypeId: '10001' };

// Simulate Jira: what the search returns for the created issues (properties as stored, no history yet).
function roundTrip(season) {
  return season.orders.map((o, i) => {
    const op = orderIssuePayload(o, ids);
    const orderIssue = { key: `WD-${100 + i}`, fields: { summary: op.fields.summary }, properties: { [op.properties[0].key]: op.properties[0].value } };
    const steps = o.milestones.map((m, j) => {
      const sp = stepIssuePayload(m, orderIssue.key, { ...ids, recordedUntil: today });
      assert.equal(sp.fields.parent.key, orderIssue.key);
      return { key: `WD-${200 + i * 20 + j}`, fields: { summary: sp.fields.summary }, properties: { [sp.properties[0].key]: sp.properties[0].value }, changelog: { histories: [] } };
    });
    return orderFromJira(orderIssue, steps);
  });
}

test('sample season loaded into Jira gives the same analysis as the in-app sample', () => {
  const season = buildSampleSeason(today);
  const direct = analyzeSeason(season.orders, today);
  const viaJira = analyzeSeason(roundTrip(season), today);
  assert.deepEqual(viaJira.totals, direct.totals);
  for (let i = 0; i < direct.orders.length; i++) {
    assert.equal(viaJira.orders[i].key, direct.orders[i].key); // PO number, not the Jira key
    assert.deepEqual(viaJira.orders[i].attribution, direct.orders[i].attribution);
    assert.deepEqual(viaJira.orders[i].alerts, direct.orders[i].alerts);
  }
});

test('a week after loading, the open buyer approval keeps counting', () => {
  const season = buildSampleSeason(today);
  const later = analyzeSeason(roundTrip(season), '2026-12-16');
  const po4533 = later.orders.find((o) => o.key === 'PO-4533');
  assert.equal(po4533.attribution.buyerDays, 4 + 7);
  assert.ok(po4533.alerts.some((a) => a.severity === 'act-now'));
});

test('order summary is labelled fictional; due date is the agreed ex-factory', () => {
  const o = buildSampleSeason(today).orders[0];
  const p = orderIssuePayload(o, ids);
  assert.match(p.fields.summary, /^PO-4521 · .*\(sample, fictional\)$/);
  assert.equal(p.fields.duedate, o.plannedExFactory);
});

test('chunks of at most 50 for bulk create', () => {
  assert.deepEqual(chunks([...Array(78).keys()]).map((c) => c.length), [50, 28]);
});

test('issue types: Task for orders, the sub-task type for steps', () => {
  const r = pickIssueTypes([
    { id: '1', name: 'Epic', subtask: false }, { id: '2', name: 'Task', subtask: false },
    { id: '3', name: 'Subtask', subtask: true }, { id: '4', name: 'Bug', subtask: false },
  ]);
  assert.deepEqual(r, { orderTypeId: '2', stepTypeId: '3' });
  assert.throws(() => pickIssueTypes([{ id: '1', name: 'Task', subtask: false }]), /sub-task type/);
});

test('resumed load: anchor is the first load date, so dates match what is already in Jira', () => {
  const first = buildSampleSeason('2026-12-10');
  const existing = [{ key: 'ORD-1', po: first.orders[0].key, start: first.orders[0].start }];
  assert.equal(sampleAnchor('2026-12-12', buildSampleSeason('2026-12-12'), existing), '2026-12-10');
  assert.equal(sampleAnchor('2026-12-12', buildSampleSeason('2026-12-12'), []), '2026-12-12');
});

test('resumable load: orders first, then one order\'s missing steps per call, then done', () => {
  const season = buildSampleSeason('2026-12-10');
  assert.equal(nextSampleLoad(season, [], []).kind, 'orders');
  assert.equal(nextSampleLoad(season, [], []).orders.length, season.orders.length);

  const orders = season.orders.map((o, i) => ({ key: `ORD-${i + 1}`, po: o.key }));
  // first order fully loaded, second half loaded (as after the live 25 s timeout)
  const steps = [
    ...season.orders[0].milestones.map((m) => ({ parentKey: 'ORD-1', stepKey: m.key })),
    ...season.orders[1].milestones.slice(0, 5).map((m) => ({ parentKey: 'ORD-2', stepKey: m.key })),
  ];
  const next = nextSampleLoad(season, orders, steps);
  assert.equal(next.kind, 'steps');
  assert.equal(next.parentKey, 'ORD-2');
  assert.deepEqual(next.milestones.map((m) => m.key), season.orders[1].milestones.slice(5).map((m) => m.key));

  const all = season.orders.flatMap((o, i) => o.milestones.map((m) => ({ parentKey: `ORD-${i + 1}`, stepKey: m.key })));
  assert.equal(nextSampleLoad(season, orders, all).kind, 'done');
});
