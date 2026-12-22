import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleSeason } from '../src/sample/season.js';
import { analyzeOrder } from '../src/engine/index.js';
import { delayRecordObject, recordText } from '../src/graph/records.js';

const asOf = '2026-12-09';
const season = buildSampleSeason(asOf);
const withIssue = (o, i) => ({ ...o, issueKey: `WD-${i + 1}` });
const now = new Date('2026-12-09T03:00:00Z');

test('PO-4521 record says whose days, with the dated record of the lab dip approval', () => {
  const o = withIssue(season.orders[0], 0);
  const r = analyzeOrder(o, asOf);
  const t = recordText(r);
  assert.match(t, /9 days late: 7 the buyer's, 2 the factory's\./);
  assert.match(t, /Lab dip approval: done, over by buyer 7, drives the ship date\. Record: buyer \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d\./);
  assert.match(t, /not a legal finding/);
});

test('document object: id, link to the work item, association, workspace permission', () => {
  const o = withIssue(season.orders[1], 1);
  const doc = delayRecordObject(analyzeOrder(o, asOf), o, { siteUrl: 'https://example.atlassian.net/', now, sequence: 7 });
  assert.equal(doc.id, 'whose-days-WD-2');
  assert.equal(doc.url, 'https://example.atlassian.net/browse/WD-2');
  assert.equal(doc.updateSequenceNumber, 7);
  assert.equal(doc.displayName, "PO-4533 delay record: 4 buyer's days, 0 factory's days");
  assert.deepEqual(doc.associations.set, [{ associationType: 'issueIdOrKeys', values: ['WD-2'] }]);
  assert.equal(doc.permissions[0].accessControls[0].principals[0].type, 'ATLASSIAN_WORKSPACE');
  assert.match(doc['atlassian:document'].content.text, /Act now: PP sample approval is 4 days past the agreed 5/);
  assert.equal(doc.lastUpdatedAt, now.toISOString());
});

test('shared days appear in the title when there are any', () => {
  const o = withIssue(season.orders[0], 0);
  const r = analyzeOrder(o, asOf);
  const shared = { ...r, attribution: { ...r.attribution, buyerDays: 5, sharedDays: 2 } };
  const doc = delayRecordObject(shared, o, { siteUrl: 'https://x', now });
  assert.equal(doc.displayName, "PO-4521 delay record: 5 buyer's days, 2 factory's days, 2 shared");
});

test('orders that are not in Jira are never published', () => {
  const o = season.orders[2];
  assert.throws(() => delayRecordObject(analyzeOrder(o, asOf), o, { siteUrl: 'https://x', now }), /only orders stored in Jira/);
});

test('on-track order is labelled on track', () => {
  const o = withIssue(season.orders[2], 2);
  const doc = delayRecordObject(analyzeOrder(o, asOf), o, { siteUrl: 'https://x', now });
  assert.equal(doc.displayName, 'PO-4540 delay record: on track');
});
