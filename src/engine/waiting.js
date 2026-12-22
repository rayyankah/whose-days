// "What does each day of waiting cost?" For an order that is with the buyer right now: the
// ship date and the split of late days if the answer comes today, in 3 days or in 7.

import { analyzeOrder } from './attribution.js';
import { daysBetween } from './dates.js';

export const WAITS = [0, 3, 7];

/**
 * @param r      analyzeOrder result for this order
 * @returns null when nothing is with the buyer, else { step, milestone, options: [{ waitDays, forecastExFactory, slipDays, buyerDays, factoryDays, sharedDays }] }
 */
export function ifBuyerAnswers(order, r, waits = WAITS) {
  const waiting = r.milestones.filter((m) => m.status === 'in-progress' && m.openParty === 'buyer');
  if (!waiting.length) return null;
  const step = waiting.sort((x, y) => x.float - y.float)[0];
  const piece = step.pieces[step.pieces.length - 1];
  const soFar = daysBetween(piece.from, r.asOf);
  const options = waits.map((waitDays) => {
    const milestones = order.milestones.map((m) => {
      if (m.key !== step.key) return m;
      const segments = m.segments && m.segments.length ? m.segments : [{ party: 'buyer', from: piece.from }];
      const last = segments[segments.length - 1];
      return { ...m, segments: [...segments.slice(0, -1), { ...last, expectedDays: soFar + waitDays }] };
    });
    const then = analyzeOrder({ ...order, milestones }, r.asOf);
    const { buyerDays, factoryDays, sharedDays } = then.attribution;
    return { waitDays, forecastExFactory: then.forecastExFactory, slipDays: Math.max(0, then.slipDays), buyerDays, factoryDays, sharedDays };
  });
  return { step: step.name, milestone: step.key, options };
}
