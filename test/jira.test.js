import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDate, segmentsFromHistory, orderFromJira } from '../src/jira/mapping.js';
import { analyzeOrder } from '../src/engine/index.js';

const h = (created, to) => ({ created, items: [{ field: 'status', toString: to }] });

test('Jira timestamps become Bangladesh calendar dates', () => {
  assert.equal(localDate('2026-01-05T20:30:00.000+0000'), '2026-01-06'); // 02:30 in Dhaka
  assert.equal(localDate('2026-01-05T10:00:00.000+0600'), '2026-01-05');
});

test('status history becomes who-had-it segments', () => {
  const r = segmentsFromHistory([
    h('2026-01-01T09:00:00.000+0600', 'With factory'),
    h('2026-01-06T11:00:00.000+0600', 'With buyer'),
    h('2026-01-18T16:00:00.000+0600', 'Done'),
  ]);
  assert.deepEqual(r.segments, [
    { party: 'factory', from: '2026-01-01', to: '2026-01-06' },
    { party: 'buyer', from: '2026-01-06', to: '2026-01-18' },
  ]);
  assert.equal(r.done, '2026-01-18');
});

test('a step still with the buyer stays open', () => {
  const r = segmentsFromHistory([h('2026-01-06T11:00:00.000+0600', 'With buyer')]);
  assert.deepEqual(r.segments, [{ party: 'buyer', from: '2026-01-06' }]);
  assert.equal(r.done, undefined);
});

test('back-to-back pieces of one party merge; reopening clears done', () => {
  const r = segmentsFromHistory([
    h('2026-01-06T09:00:00.000+0600', 'With buyer'),
    h('2026-01-08T09:00:00.000+0600', 'With buyer'),
    h('2026-01-10T09:00:00.000+0600', 'Done'),
    h('2026-01-11T09:00:00.000+0600', 'With factory'),
  ]);
  assert.deepEqual(r.segments, [
    { party: 'buyer', from: '2026-01-06', to: '2026-01-10' },
    { party: 'factory', from: '2026-01-11' },
  ]);
  assert.equal(r.done, undefined);
});

test('an order read from Jira gives the same answer as the hand-built one', () => {
  const step = (key, k, owner, plan, dependsOn, histories, extra = {}) => ({
    key, fields: { summary: extra.name || k },
    properties: { 'whose-days-step': { key: k, owner, plan, dependsOn, ...(extra.terminal ? { terminal: true } : {}) } },
    changelog: { histories },
  });
  const order = {
    key: 'PO-T1',
    properties: { 'whose-days-order': { buyer: 'Test Buyer', style: 'Tee', quantity: 1000, start: '2026-01-01', plannedExFactory: '2026-01-21' } },
  };
  const steps = [
    step('WD-2', 'A', 'factory', { factory: 5 }, [], [h('2026-01-01T09:00:00.000+0600', 'With factory'), h('2026-01-06T09:00:00.000+0600', 'Done')]),
    step('WD-3', 'B', 'buyer', { buyer: 5 }, ['A'], [h('2026-01-06T10:00:00.000+0600', 'With buyer'), h('2026-01-18T15:00:00.000+0600', 'Done')], { name: 'Lab dip approval' }),
    step('WD-4', 'C', 'factory', { factory: 10 }, ['B'], [h('2026-01-18T16:00:00.000+0600', 'With factory'), h('2026-01-28T12:00:00.000+0600', 'Done')], { terminal: true }),
  ];
  const r = analyzeOrder(orderFromJira(order, steps), '2026-02-01');
  assert.equal(r.slipDays, 7);
  assert.equal(r.attribution.buyerDays, 7);
  assert.equal(r.attribution.factoryDays, 0);
  assert.equal(r.milestones.find((m) => m.key === 'B').name, 'Lab dip approval');
});

test('missing entity property is a clear error', () => {
  assert.throws(() => orderFromJira({ key: 'X-1', properties: {} }, []), /missing entity property whose-days-order/);
});

test('earlier record in the step property, later changes from Jira history', () => {
  const order = {
    key: 'PO-T9',
    properties: { 'whose-days-order': { buyer: 'B', style: 'S', quantity: 1, start: '2026-01-01', plannedExFactory: '2026-01-21' } },
  };
  const steps = [
    {
      key: 'WD-10', fields: { summary: 'A' },
      properties: { 'whose-days-step': { key: 'A', owner: 'factory', plan: { factory: 5 }, dependsOn: [],
        segments: [{ party: 'factory', from: '2026-01-01', to: '2026-01-06' }], done: '2026-01-06', recordedUntil: '2026-01-10' } },
      changelog: { histories: [h('2026-01-10T09:00:00.000+0600', 'Done')] }, // app installed 10 Jan: marked done on day one
    },
    {
      key: 'WD-11', fields: { summary: 'Lab dip approval' },
      properties: { 'whose-days-step': { key: 'B', owner: 'buyer', plan: { buyer: 5 }, dependsOn: ['A'],
        segments: [{ party: 'buyer', from: '2026-01-06' }], recordedUntil: '2026-01-10' } },
      changelog: { histories: [h('2026-01-10T09:00:00.000+0600', 'With buyer'), h('2026-01-18T15:00:00.000+0600', 'Done')] },
    },
    {
      key: 'WD-12', fields: { summary: 'C' },
      properties: { 'whose-days-step': { key: 'C', owner: 'factory', plan: { factory: 10 }, dependsOn: ['B'], terminal: true } },
      changelog: { histories: [h('2026-01-18T16:00:00.000+0600', 'With factory'), h('2026-01-28T12:00:00.000+0600', 'Done')] },
    },
  ];
  const o = orderFromJira(order, steps);
  const a = o.milestones.find((m) => m.key === 'A');
  assert.equal(a.done, '2026-01-06');
  const b = o.milestones.find((m) => m.key === 'B');
  assert.deepEqual(b.segments, [{ party: 'buyer', from: '2026-01-06', to: '2026-01-18' }]);
  assert.equal(b.done, '2026-01-18');
  const r = analyzeOrder(o, '2026-02-01');
  assert.equal(r.slipDays, 7);
  assert.equal(r.attribution.buyerDays, 7);
});

test("Jira's default statuses: anything not mapped is the step owner's clock", () => {
  const approval = segmentsFromHistory([
    h('2026-01-06T11:00:00.000+0600', 'In Progress'),
    h('2026-01-09T11:00:00.000+0600', 'In Review'),
    h('2026-01-12T16:00:00.000+0600', 'Done'),
  ], { owner: 'buyer' });
  assert.deepEqual(approval.segments, [{ party: 'buyer', from: '2026-01-06', to: '2026-01-12' }]);
  assert.equal(approval.done, '2026-01-12');
  // A project can still map a status to stop the clock.
  const held = segmentsFromHistory([
    h('2026-01-06T11:00:00.000+0600', 'In Progress'),
    h('2026-01-08T11:00:00.000+0600', 'On hold'),
  ], { owner: 'factory', statusParty: { 'on hold': null, done: 'done' } });
  assert.deepEqual(held.segments, [{ party: 'factory', from: '2026-01-06', to: '2026-01-08' }]);
});

test('found live: a loaded step marked Done, then moved back to To Do, is open again', () => {
  const order = {
    key: 'ORD-1',
    properties: { 'whose-days-order': { po: 'PO-T10', buyer: 'B', style: 'S', quantity: 1, start: '2026-12-01', plannedExFactory: '2026-12-30' } },
  };
  const sewing = (histories) => ({
    key: 'ORD-16', fields: { summary: 'Sewing' },
    properties: { 'whose-days-step': { key: 'SEW', owner: 'factory', plan: { factory: 12 }, dependsOn: [], terminal: true,
      segments: [{ party: 'factory', from: '2026-12-05' }], recordedUntil: '2026-12-10' } },
    changelog: { histories },
  });
  const doneOnly = orderFromJira(order, [sewing([h('2026-12-10T02:00:00.000+0600', 'Done')])]).milestones[0];
  assert.equal(doneOnly.done, '2026-12-10');
  const reopened = orderFromJira(order, [sewing([
    h('2026-12-10T02:00:00.000+0600', 'Done'),
    h('2026-12-10T09:00:00.000+0600', 'To Do'),
  ])]).milestones[0];
  assert.equal(reopened.done, undefined);
  assert.deepEqual(reopened.segments, [{ party: 'factory', from: '2026-12-05' }]);
});
