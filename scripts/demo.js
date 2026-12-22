// Print the sample season and one drafted request, no Forge needed:
//   node scripts/demo.js [YYYY-MM-DD] [ORDER]
import { buildSampleSeason } from '../src/sample/season.js';
import { analyzeSeason, analyzeOrder, draftRevisedDateRequest } from '../src/engine/index.js';
import { factoryToday } from '../src/jira/time.js';

const asOf = process.argv[2] || factoryToday();
const pick = (process.argv[3] || 'PO-4521').toUpperCase();
const season = buildSampleSeason(asOf);
const s = analyzeSeason(season.orders, asOf);

console.log(`Whose Days, ${season.factory}, as of ${asOf}\n`);
console.log('Order    Status    Agreed      Forecast    Late  Buyer  Factory  Shared');
for (const r of s.orders) {
  const a = r.attribution;
  console.log(
    `${r.key.padEnd(8)} ${r.status.padEnd(9)} ${r.plannedExFactory}  ${r.forecastExFactory}  ` +
    `${String(Math.max(0, r.slipDays)).padStart(4)}  ${String(a.buyerDays).padStart(5)}  ${String(a.factoryDays).padStart(7)}  ${String(a.sharedDays).padStart(6)}`,
  );
}
console.log('');
for (const r of s.orders) for (const al of r.alerts.filter((x) => x.severity === 'act-now')) console.log(`ACT NOW ${r.key}: ${al.message}`);

const order = season.orders.find((o) => o.key === pick);
if (order) {
  const d = draftRevisedDateRequest(analyzeOrder(order, asOf), { factoryName: season.factory, contactName: order.contact });
  console.log(`\n--- Draft for ${pick} ---`);
  console.log(d.canSend ? `Subject: ${d.subject}\n\n${d.body}` : 'Nothing to ask the buyer: the days are not the buyer\'s.');
}
