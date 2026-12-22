import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleSeason } from '../src/sample/season.js';
import { analyzeSeason, freightIfFlown, sumFreight } from '../src/engine/index.js';
import { orderFromJira } from '../src/jira/mapping.js';
import { orderIssuePayload } from '../src/jira/sampleIssues.js';

const AS_OF = '2026-12-22';
const season = buildSampleSeason(AS_OF);
const { orders } = analyzeSeason(season.orders, AS_OF);
const flown = (key, opts) => {
  const i = orders.findIndex((o) => o.key === key);
  return freightIfFlown(orders[i], season.orders[i], opts);
};

test('PO-4521: US$27,000 by air, 7/9 of it on the buyer\'s days', () => {
  const x = flown('PO-4521');
  assert.deepEqual([x.totalUsd, x.buyerUsd, x.factoryUsd, x.sharedUsd], [27000, 21000, 6000, 0]);
});

test("PO-4547: the factory's own days, the factory's own cost", () => {
  const x = flown('PO-4547');
  assert.equal(x.buyerUsd, 0);
  assert.equal(x.factoryUsd, x.totalUsd);
});

test('no estimate for an order on time or already shipped', () => {
  assert.equal(flown('PO-4540'), null);
  assert.equal(flown('PO-4560'), null);
});

test('parts always add up, also with an odd rate', () => {
  for (const usdPerKg of [7.77, 8, 9, 10.01]) {
    for (const o of orders) {
      const x = flown(o.key, { usdPerKg });
      if (x) assert.equal(x.buyerUsd + x.factoryUsd + x.sharedUsd, x.totalUsd);
    }
  }
});

test('bad rate or missing weight falls back to the stated assumption', () => {
  assert.equal(flown('PO-4521', { usdPerKg: 'abc' }).usdPerKg, 9);
  const x = freightIfFlown(orders[0], { quantity: 1000 });
  assert.equal(x.weightAssumed, true);
  assert.equal(x.totalUsd, 2700);
});

test('season total adds only late, unshipped orders', () => {
  const s = sumFreight(orders.map((o) => flown(o.key)));
  assert.equal(s.orders, 4);
  assert.equal(s.buyerUsd + s.factoryUsd + s.sharedUsd, s.totalUsd);
});

test('weight per piece survives the round trip through Jira', () => {
  const p = orderIssuePayload(season.orders[0], { projectId: '1', issueTypeId: '2' });
  const back = orderFromJira({ key: 'X-1', properties: { [p.properties[0].key]: p.properties[0].value } }, []);
  assert.equal(back.kgPerPiece, 0.25);
});
