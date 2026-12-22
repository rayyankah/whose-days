// Buyer record, cost of waiting, agreed new dates and orders pasted from Excel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeOrder, analyzeSeason, freightIfFlown, buyerRecord, ifBuyerAnswers, buildRevision, applyRevisions } from '../src/engine/index.js';
import { addDays } from '../src/engine/dates.js';
import { buildSampleSeason } from '../src/sample/season.js';
import { orderIssuePayload, stepIssuePayload } from '../src/jira/sampleIssues.js';
import { orderFromJira } from '../src/jira/mapping.js';
import { recordText } from '../src/graph/records.js';
import { readPastedOrders, readDate, MAX_ROWS } from '../src/jira/paste.js';

const today = '2026-12-22';
const season = buildSampleSeason(today);
const order = (key, on = today) => buildSampleSeason(on).orders.find((o) => o.key === key);

test('buyer record: late days add up to the season total, and a punctual buyer has none', () => {
  const s = analyzeSeason(season.orders, today);
  const freight = s.orders.map((r, i) => freightIfFlown(r, season.orders[i]));
  const rows = buyerRecord(s.orders, freight);
  assert.equal(rows.reduce((n, b) => n + b.lateDays, 0), s.totals.buyerDays);
  assert.equal(rows.reduce((n, b) => n + b.factoryDays, 0), s.totals.factoryDays);
  assert.equal(rows.reduce((n, b) => n + b.orders, 0), 6);
  assert.equal(rows.reduce((n, b) => n + b.freightUsd, 0), freight.reduce((n, f) => n + (f ? f.buyerUsd : 0), 0));
  const bright = rows.find((b) => b.buyer === 'Brightwater Apparel');
  assert.deepEqual(bright.slowest, { order: 'PO-4521', step: 'Lab dip approval', over: 7, days: 12, agreed: 5, open: false });
  const punctual = buyerRecord(analyzeSeason([order('PO-4540')], today).orders)[0];
  assert.equal(punctual.onTime, punctual.approvals);
  assert.equal(punctual.averageOver, 0);
});

test('an overdue open approval counts as late; one still in time is not counted yet', () => {
  const late = buyerRecord([analyzeOrder(order('PO-4533'), today)])[0];
  assert.equal(late.slowest.open, true);
  assert.equal(late.late, 1);
  const start = { ...order('PO-4533') };
  start.milestones = start.milestones.map((m) => (m.key === 'PP-APP' ? { ...m, segments: [{ party: 'buyer', from: addDays(today, -9) }], plan: { buyer: 15 } } : m));
  assert.equal(buyerRecord([analyzeOrder(start, today)])[0].late, 0);
});

test('cost of waiting: each day of waiting moves the ship date one day, all of it the buyer\'s', () => {
  const o = order('PO-4533');
  const r = analyzeOrder(o, today);
  const w = ifBuyerAnswers(o, r);
  assert.equal(w.step, 'PP sample approval');
  assert.deepEqual(w.options.map((x) => x.slipDays), [4, 7, 11]);
  assert.deepEqual(w.options.map((x) => x.buyerDays), [4, 7, 11]);
  assert.equal(w.options[0].forecastExFactory, r.forecastExFactory);
  assert.equal(ifBuyerAnswers(order('PO-4547'), analyzeOrder(order('PO-4547'), today)), null);
});

test('cost of waiting also works for an approval nobody opened in Jira', () => {
  const o = order('PO-4533');
  const quiet = { ...o, milestones: o.milestones.map((m) => (m.key === 'PP-APP' ? { ...m, segments: undefined } : m)) };
  const w = ifBuyerAnswers(quiet, analyzeOrder(quiet, today));
  assert.deepEqual(w.options.map((x) => x.slipDays), [4, 7, 11]);
});

test('a new date is refused when it is early, earlier than the forecast, unsigned or not a date', () => {
  const r = analyzeOrder(order('PO-4521'), today);
  assert.match(buildRevision(r, { date: r.plannedExFactory, agreedBy: 'Ms Hart' }).error, /after the current one/);
  assert.match(buildRevision(r, { date: addDays(r.forecastExFactory, -1), agreedBy: 'Ms Hart' }).error, /Agree on that day or later/);
  assert.match(buildRevision(r, { date: r.forecastExFactory, agreedBy: ' ' }).error, /who agreed/);
  assert.match(buildRevision(r, { date: '2027-02-31', agreedBy: 'Ms Hart' }).error, /Choose the date/);
  assert.match(buildRevision(analyzeOrder(order('PO-4560'), today), { date: '2027-05-01', agreedBy: 'x' }).error, /already shipped/);
});

test('after the agreement the order is on time, and the 7 and 2 days stay on record', () => {
  const o = order('PO-4521');
  const { revision } = buildRevision(analyzeOrder(o, today), { date: analyzeOrder(o, today).forecastExFactory, agreedBy: 'Ms Lena Hart' });
  assert.deepEqual([revision.buyerDays, revision.factoryDays, revision.sharedDays], [7, 2, 0]);
  const after = applyRevisions(o, [revision]);
  const r = analyzeOrder(after, today);
  assert.equal(r.slipDays, 0);
  assert.equal(r.status, 'on-track');
  assert.equal(r.originalExFactory, o.plannedExFactory);
  assert.equal(buyerRecord([r])[0].lateDays, 7);
  assert.equal(buyerRecord([r])[0].slowest.agreed, 5);
  assert.match(recordText(r), /agreed by Ms Lena Hart/);
});

test('if it slips again, only the new days count, and they go to the side that lost them', () => {
  const o = order('PO-4521'); // sewing is in progress on the factory's side
  const first = analyzeOrder(o, today);
  const { revision } = buildRevision(first, { date: first.forecastExFactory, agreedBy: 'Ms Lena Hart' });
  const after = applyRevisions(o, [revision]);
  const later = addDays(today, 10); // 15 days of sewing against 12
  const r = analyzeOrder(after, later);
  assert.equal(r.slipDays, 3);
  assert.deepEqual([r.attribution.buyerDays, r.attribution.factoryDays, r.attribution.sharedDays], [0, 3, 0]);
  const second = buildRevision(r, { date: r.forecastExFactory, agreedBy: 'Ms Lena Hart' }).revision;
  const twice = analyzeOrder(applyRevisions(o, [revision, second]), later);
  assert.equal(twice.slipDays, 0);
  assert.deepEqual([buyerRecord([twice])[0].lateDays, buyerRecord([twice])[0].factoryDays], [7, 5]);
});

test('an agreed date survives the trip through Jira', () => {
  const o = order('PO-4533');
  const r = analyzeOrder(o, today);
  const { revision } = buildRevision(r, { date: r.forecastExFactory, agreedBy: 'Mr Tom Reyes' });
  const ids = { projectId: '1', issueTypeId: '2' };
  const prop = JSON.parse(JSON.stringify({ ...orderIssuePayload(o, ids).properties[0].value, revisions: [revision] }));
  const steps = o.milestones.map((m, i) => ({
    key: `WD-${i + 2}`, fields: { summary: m.name }, changelog: { histories: [] },
    properties: { 'whose-days-step': stepIssuePayload(m, 'WD-1', { ...ids, recordedUntil: today }).properties[0].value },
  }));
  const back = orderFromJira({ key: 'WD-1', fields: {}, properties: { 'whose-days-order': prop } }, steps);
  const again = analyzeOrder(back, today);
  assert.equal(again.plannedExFactory, revision.to);
  assert.equal(again.slipDays, 0);
  // Two more days without an answer: late again, by those two days only.
  const waited = analyzeOrder(back, addDays(today, 2));
  assert.deepEqual([waited.slipDays, waited.attribution.buyerDays], [2, 2]);
});

test('pasted rows from Excel, with or without headings', () => {
  const row = 'PO-9101\tTest Buyer\tRib tank\t4,000\t22 Dec 2026\t14-Mar-27\t0.2\tMs Test';
  const plain = readPastedOrders(row, today);
  assert.equal(plain.error, null);
  assert.deepEqual(plain.rows[0].errors, []);
  assert.equal(plain.rows[0].input.plannedExFactory, '2027-03-14');
  assert.equal(plain.rows[0].input.quantity, '4000');
  const named = readPastedOrders('Buyer\tPO\tQty\tStyle\nTest Buyer\tPO-9102\t500\tPolo\n\n', today);
  assert.deepEqual(named.rows[0].errors, []);
  assert.equal(named.rows[0].key, 'PO-9102');
  assert.equal(named.rows[0].input.start, today);
  assert.equal(named.rows[0].input.plannedExFactory, '2027-03-03');
  const csv = readPastedOrders('PO-9103,"Buyer, Inc",Tee,100', today);
  assert.equal(csv.rows[0].input.buyer, 'Buyer, Inc');
});

test('pasted rows: unclear dates, repeats and gaps are named, and good rows still pass', () => {
  assert.equal(readDate('03/04/2027'), null);
  assert.equal(readDate('4 March 2027'), '2027-03-04');
  const { rows } = readPastedOrders('PO-1\tA\tTee\t10\t03/04/2027\nPO-2\tA\tTee\t10\nPO-2\tA\tTee\t10\nPO-3\t\tTee\t10', today);
  assert.match(rows[0].errors[0], /two ways/);
  assert.deepEqual(rows[1].errors, []);
  assert.match(rows[2].errors.join(), /twice/);
  assert.match(rows[3].errors.join(), /buyer/);
  assert.match(readPastedOrders('', today).error, /at least one row/);
  assert.match(readPastedOrders(Array(MAX_ROWS + 1).fill('x').join('\n'), today).error, /at most/);
});
