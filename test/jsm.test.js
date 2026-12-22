import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segmentsFromJsm, jsmFromApi } from '../src/jira/jsm.js';
import { orderFromJira } from '../src/jira/mapping.js';
import { analyzeOrder } from '../src/engine/index.js';

const BUYER = 'acc-buyer';
const US = 'acc-merch';
const c = (created, authorId, pub = true) => ({ created, authorId, public: pub });

test('sent, buyer replies 12 days later, marked done: 12 buyer days', () => {
  const r = segmentsFromJsm({
    createdDate: '2026-01-06T10:00:00.000+0600', customerIds: [BUYER],
    comments: [c('2026-01-09T10:00:00.000+0600', US, false), c('2026-01-18T15:00:00.000+0600', BUYER)],
  }, '2026-01-19');
  assert.deepEqual(r.segments, [{ party: 'buyer', from: '2026-01-06', to: '2026-01-18' }]);
  assert.equal(r.done, '2026-01-18'); // finished at the reply, not when someone clicked Done
});

test('still waiting: the buyer clock stays open', () => {
  const r = segmentsFromJsm({ createdDate: '2026-01-06T10:00:00.000+0600', customerIds: [BUYER], comments: [c('2026-01-11T09:00:00.000+0600', US)] });
  assert.deepEqual(r.segments, [{ party: 'buyer', from: '2026-01-06' }]); // our reminder does not stop the buyer's clock
  assert.equal(r.done, undefined);
});

test('rejected, reworked by us, resubmitted, approved', () => {
  const r = segmentsFromJsm({
    createdDate: '2026-01-06T10:00:00.000+0600', customerIds: [BUYER],
    comments: [
      c('2026-01-09T10:00:00.000+0600', BUYER), // rejected after 3 days
      c('2026-01-13T10:00:00.000+0600', US), // resubmitted after 4 days of rework
      c('2026-01-15T10:00:00.000+0600', BUYER), // approved after 2 days
    ],
  }, '2026-01-15');
  assert.deepEqual(r.segments, [
    { party: 'buyer', from: '2026-01-06', to: '2026-01-09' },
    { party: 'factory', from: '2026-01-09', to: '2026-01-13' },
    { party: 'buyer', from: '2026-01-13', to: '2026-01-15' },
  ]);
  assert.equal(r.done, '2026-01-15');
});

test('approved by phone (no email reply), marked done', () => {
  const r = segmentsFromJsm({ createdDate: '2026-01-06T10:00:00.000+0600', customerIds: [BUYER], comments: [] }, '2026-01-10');
  assert.deepEqual(r.segments, [{ party: 'buyer', from: '2026-01-06', to: '2026-01-10' }]);
  assert.equal(r.done, '2026-01-10');
});

test('JSM REST shapes: reporter and participants count as the buyer', () => {
  const j = jsmFromApi(
    { createdDate: { iso8601: '2026-01-06T10:00:00+0600' }, reporter: { accountId: BUYER } },
    { values: [{ accountId: 'acc-buyer-2' }] },
    { values: [{ created: { iso8601: '2026-01-08T10:00:00+0600' }, public: true, author: { accountId: 'acc-buyer-2' } }] },
  );
  assert.deepEqual(j.customerIds, [BUYER, 'acc-buyer-2']);
  const r = segmentsFromJsm(j);
  assert.deepEqual(r.segments[0], { party: 'buyer', from: '2026-01-06', to: '2026-01-08' });
});

test('an order whose lab dip approval runs through JSM', () => {
  const h = (created, to) => ({ created, items: [{ field: 'status', toString: to }] });
  const step = (key, k, owner, plan, dependsOn, histories, extra = {}) => ({
    key, fields: { summary: k }, changelog: { histories },
    properties: { 'whose-days-step': { key: k, owner, plan, dependsOn, ...extra } },
  });
  const order = { key: 'WD-1', properties: { 'whose-days-order': { po: 'PO-T2', buyer: 'B', style: 'S', quantity: 1, start: '2026-01-01', plannedExFactory: '2026-01-21' } } };
  const steps = [
    step('WD-2', 'A', 'factory', { factory: 5 }, [], [h('2026-01-01T09:00:00.000+0600', 'With factory'), h('2026-01-06T09:00:00.000+0600', 'Done')]),
    step('WD-3', 'B', 'buyer', { buyer: 5 }, ['A'], [h('2026-01-19T11:00:00.000+0600', 'Done')], { jsmRequest: 'SUP-7' }),
    step('WD-4', 'C', 'factory', { factory: 10 }, ['B'], [h('2026-01-18T16:00:00.000+0600', 'With factory'), h('2026-01-28T12:00:00.000+0600', 'Done')], { terminal: true }),
  ];
  const jsm = { 'WD-3': { createdDate: '2026-01-06T10:00:00.000+0600', customerIds: [BUYER], comments: [c('2026-01-18T15:00:00.000+0600', BUYER)] } };
  const r = analyzeOrder(orderFromJira(order, steps, { jsm }), '2026-02-01');
  assert.equal(r.key, 'PO-T2');
  assert.equal(r.slipDays, 7);
  assert.equal(r.attribution.buyerDays, 7);
  assert.equal(r.attribution.factoryDays, 0);
});
