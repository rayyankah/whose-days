// The buyer says yes to a new ex-factory date. From then on the order is measured against that
// date, and the days already used are settled: they count as agreed, so they are not claimed a
// second time if the order slips again. The split on the day of the agreement stays on record.

import { toDay, toIso } from './dates.js';

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && toIso(toDay(s)) === s;

/**
 * @param r      analyzeOrder result on the day of the agreement
 * @param input  { date, agreedBy }
 * @returns { revision, error } error is one sentence for the user
 */
export function buildRevision(r, input = {}) {
  const agreedBy = String(input.agreedBy || '').trim().slice(0, 80);
  if (!isDate(input.date)) return { revision: null, error: 'Choose the date the buyer agreed to.' };
  if (!agreedBy) return { revision: null, error: 'Enter who agreed to it, so the record can be traced.' };
  if (r.milestones.every((m) => m.status === 'done')) return { revision: null, error: 'This order has already shipped.' };
  if (input.date <= r.plannedExFactory) return { revision: null, error: `The new date has to be after the current one, ${r.plannedExFactory}.` };
  if (input.date < r.forecastExFactory) {
    return { revision: null, error: `At the current pace this order ships on ${r.forecastExFactory}. Agree on that day or later, or it is late again tomorrow.` };
  }
  const { buyerDays, factoryDays, sharedDays } = r.attribution;
  const settled = {};
  for (const m of r.milestones) {
    if (m.excess.factory || m.excess.buyer) {
      settled[m.key] = { factory: Math.max(m.plan.factory, m.total.factory), buyer: Math.max(m.plan.buyer, m.total.buyer) };
    }
  }
  return { error: null, revision: { from: r.plannedExFactory, to: input.date, on: r.asOf, agreedBy, buyerDays, factoryDays, sharedDays, settled } };
}

/** The order as it stands after its agreed new dates (unchanged when there are none). */
export function applyRevisions(order, revisions = []) {
  if (!revisions.length) return order;
  const last = revisions[revisions.length - 1];
  return {
    ...order,
    revisions,
    originalExFactory: revisions[0].from,
    plannedExFactory: last.to,
    milestones: order.milestones.map((m) => {
      const settled = revisions.reduce((p, x) => (x.settled && x.settled[m.key]) || p, null);
      return settled ? { ...m, agreedPlan: m.agreedPlan || m.plan, plan: settled } : m;
    }),
  };
}
