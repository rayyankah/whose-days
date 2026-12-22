// The season by buyer: how often each one approved within the agreed time, how long the late
// approvals ran over, and how many late days and how much air freight fall on them.
// Uses the times agreed at the start, so granting a new date later does not rewrite the record.

/**
 * @param results   analyzeSeason(...).orders
 * @param freights  freightIfFlown per order (same order as results; entries may be null)
 * @returns one row per buyer, most late days first
 */
export function buyerRecord(results, freights = []) {
  const rows = new Map();
  results.forEach((r, i) => {
    if (!rows.has(r.buyer)) {
      rows.set(r.buyer, { buyer: r.buyer, orders: 0, approvals: 0, onTime: 0, daysOver: 0, lateDays: 0, factoryDays: 0, freightUsd: 0, slowest: null });
    }
    const row = rows.get(r.buyer);
    row.orders += 1;
    const settled = r.revisions || [];
    row.lateDays += r.attribution.buyerDays + settled.reduce((n, x) => n + (x.buyerDays || 0), 0);
    row.factoryDays += r.attribution.factoryDays + settled.reduce((n, x) => n + (x.factoryDays || 0), 0);
    row.freightUsd += freights[i] ? freights[i].buyerUsd : 0;
    for (const m of r.milestones) {
      if (m.owner !== 'buyer') continue;
      const agreed = m.agreedPlan.buyer;
      const over = Math.max(0, m.elapsed.buyer - agreed);
      if (m.status !== 'done' && !over) continue; // not answered yet, but not late either
      row.approvals += 1;
      if (!over) row.onTime += 1;
      row.daysOver += over;
      if (over && (!row.slowest || over > row.slowest.over)) {
        row.slowest = { order: r.key, step: m.name, over, days: m.elapsed.buyer, agreed, open: m.status !== 'done' };
      }
    }
  });
  return [...rows.values()]
    .map((row) => ({
      ...row,
      late: row.approvals - row.onTime,
      averageOver: row.approvals > row.onTime ? Math.round((row.daysOver / (row.approvals - row.onTime)) * 10) / 10 : 0,
    }))
    .sort((x, y) => y.lateDays - x.lateDays || y.daysOver - x.daysOver || x.buyer.localeCompare(y.buyer));
}
