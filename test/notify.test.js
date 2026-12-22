import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleSeason } from '../src/sample/season.js';
import { analyzeSeason } from '../src/engine/index.js';
import { newActNowAlerts, alertCommentAdf } from '../src/notify.js';

const season = buildSampleSeason('2026-12-09');
const orders = season.orders.map((o, i) => ({ ...o, issueKey: `WD-${i + 1}` }));
const results = analyzeSeason(orders, '2026-12-09').orders;

test('first run notifies each act-now alert once, on the order work item', () => {
  const { notify, active } = newActNowAlerts(results, orders, []);
  assert.ok(notify.length >= 1);
  const pp = notify.find((n) => n.orderKey === 'PO-4533');
  assert.equal(pp.issueKey, 'WD-2');
  assert.equal(pp.alert.type, 'buyer-overdue');
  assert.deepEqual(active.sort(), notify.map((n) => n.id).sort());
});

test('next run with the same alerts sends nothing new', () => {
  const first = newActNowAlerts(results, orders, []);
  const second = newActNowAlerts(results, orders, first.active);
  assert.equal(second.notify.length, 0);
});

test('sample orders without a work item are never notified', () => {
  const { notify } = newActNowAlerts(results, season.orders, []);
  assert.equal(notify.length, 0);
});

test('comment is valid-looking ADF with the alert message', () => {
  const { notify } = newActNowAlerts(results, orders, []);
  const n = notify.find((x) => x.orderKey === 'PO-4533');
  const adf = alertCommentAdf(n.orderKey, n.alert);
  assert.equal(adf.type, 'doc');
  assert.equal(adf.version, 1);
  assert.match(adf.content[0].content[1].text, /Ask the buyer for a revised date today/);
});
