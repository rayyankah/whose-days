import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNewOrder, planLength, earliestExFactory, PLAN_STEPS } from '../src/jira/newOrder.js';
import { orderIssuePayload, stepIssuePayload } from '../src/jira/sampleIssues.js';
import { orderFromJira } from '../src/jira/mapping.js';
import { analyzeOrder, analyzeSeason } from '../src/engine/index.js';
import { splitUsable } from '../src/engine/attribution.js';
import { draftRevisedDateRequest } from '../src/engine/draft.js';
import { buildSampleSeason } from '../src/sample/season.js';

const today = '2026-12-22';
const form = { po: 'po-9001', buyer: 'Test Buyer', style: 'Rib tank', quantity: '4000', start: today, plannedExFactory: '2027-03-03' };
const ids = { projectId: '1', issueTypeId: '2' };

// The order as Jira gives it back. doneOn: { stepKey: 'YYYY-MM-DD' } = moved To Do -> Done that day.
function inJira(order, doneOn = {}) {
  const op = orderIssuePayload(order, ids);
  const steps = order.milestones.map((m, i) => {
    const sp = stepIssuePayload(m, 'WD-1', ids);
    const histories = doneOn[m.key] ? [{ created: `${doneOn[m.key]}T06:00:00.000Z`, items: [{ field: 'status', fromString: 'To Do', toString: 'Done' }] }] : [];
    return { key: `WD-${i + 2}`, fields: { summary: m.name }, properties: { 'whose-days-step': sp.properties[0].value }, changelog: { histories } };
  });
  return orderFromJira({ key: 'WD-1', fields: { summary: op.fields.summary }, properties: { 'whose-days-order': op.properties[0].value } }, steps);
}

test('the usual plan takes 71 days, and a longer step on the critical path lengthens it', () => {
  assert.equal(planLength(), 71);
  assert.equal(planLength({ SEW: '15' }), 74);
  assert.equal(planLength({ TRIM: 21 }), 71); // trims have slack
  assert.equal(planLength({ SEW: 'x' }), null);
  assert.equal(earliestExFactory(today), '2027-03-03');
  assert.equal(PLAN_STEPS.length, 13);
});

test('a good form gives an order that is on track and not labelled as a sample', () => {
  const { order, errors } = buildNewOrder(form, today);
  assert.deepEqual(errors, []);
  assert.equal(order.key, 'PO-9001');
  assert.equal(orderIssuePayload(order, ids).fields.summary, 'PO-9001 · Rib tank');
  const back = inJira(order);
  assert.equal(back.sample, undefined);
  const r = analyzeOrder(back, today);
  assert.equal(r.status, 'on-track');
  assert.equal(r.forecastExFactory, '2027-03-03');
});

test('mistakes come back as sentences, all at once', () => {
  const { order, errors } = buildNewOrder({ po: ' ', quantity: '1.5', kgPerPiece: '-1', start: '2026-02-30', stepDays: { CUT: '0' } }, today);
  assert.equal(order, null);
  for (const word of ['order number', 'buyer', 'style', 'pieces', 'weight', 'start date', 'ex-factory date', 'Cutting']) {
    assert.ok(errors.some((e) => e.includes(word)), word);
  }
});

test('an ex-factory date the plan cannot reach is refused, so the days always add up', () => {
  const { errors } = buildNewOrder({ ...form, plannedExFactory: '2027-03-02' }, today);
  assert.match(errors[0], /need 71 days.*2027-03-03/);
  assert.match(buildNewOrder({ ...form, start: '2026-12-21' }, today).errors[0], /today or later/);
});

test('own order: a waiting approval raises the alert with no status change by hand', () => {
  const { order } = buildNewOrder(form, today);
  // Lab dips sent on time (day 7), then the buyer says nothing.
  const at = (asOf) => analyzeOrder(inJira(order, { 'LD-SUB': '2026-12-29' }), asOf);
  const within = at('2027-01-02'); // day 4 of 5 (fit samples are also waiting on us, but have slack)
  assert.equal(within.attribution.buyerDays, 0);
  const after = at('2027-01-08'); // day 10 of 5
  const lab = after.milestones.find((m) => m.key === 'LD-APP');
  assert.equal(lab.status, 'in-progress');
  assert.equal(lab.total.buyer, 10);
  assert.equal(after.attribution.buyerDays, 5);
  assert.ok(after.alerts.some((a) => a.type === 'buyer-overdue' && a.severity === 'act-now' && a.milestone === 'LD-APP'));
});

test('own order: To Do straight to Done counts the days the step really took', () => {
  const { order } = buildNewOrder(form, today);
  const own = { 'FIT-SUB': '2027-01-01', 'FIT-APP': '2027-01-05', TRIM: '2027-01-10' };
  const r = analyzeOrder(inJira(order, { ...own, 'LD-SUB': '2026-12-29', 'LD-APP': '2027-01-10' }), '2027-01-10');
  assert.equal(r.milestones.find((m) => m.key === 'LD-APP').total.buyer, 12);
  assert.equal(r.attribution.buyerDays, 7);
  const d = draftRevisedDateRequest(r, { factoryName: 'Test Factory' });
  assert.ok(d.canSend);
  assert.match(d.body, /sent 29 Dec 2026, reply on 10 Jan 2027; 12 days with you against 5 days agreed/);
});

test('an order that cannot be analysed is set aside and the others still show', () => {
  const s = buildSampleSeason(today);
  const broken = { ...s.orders[0], key: 'BROKEN', milestones: s.orders[0].milestones.filter((m) => m.key !== 'LD-APP') };
  const empty = { ...s.orders[0], key: 'EMPTY', milestones: [] };
  const { usable, problems } = splitUsable([broken, ...s.orders, empty], today);
  assert.equal(analyzeSeason(usable, today).totals.orders, 6);
  assert.deepEqual(problems.map((p) => p.key), ['BROKEN', 'EMPTY']);
  assert.match(problems[0].reason, /LD-APP, which is missing/);
});
