// Whose Days: who owns each day of an order's delay.
//
// Method: "but-for" analysis on the Time & Action network (the method used for delay
// claims in construction, applied to a garment order).
//   1. Forecast: schedule every milestone with its real (or forecast) time, per party.
//   2. But-for buyer: same, but the buyer never takes longer than the agreed time.
//   3. But-for factory: same, but the factory never takes longer than the agreed time.
//   Each answer is compared with the AGREED ex-factory date: the late days that disappear
//   if that side alone had kept to the agreed times. Days that disappear only if both had
//   (parallel paths), or if either alone had (one side recovered the other's time), are
//   shared. buyer's + factory's + shared = days late.
//
// Clock rule: a gap before a segment belongs to that segment's party ("the ball was in
// their court"). A milestone nobody has started yet, though it could start, is idle time
// of its owner. A buyer approval needs no "start": it is with the buyer from the day the
// step before it finished. A step marked done with no other record took from the day it
// could start until the day it was done, on its owner's clock.

import { toDay, toIso } from './dates.js';
import { forwardPass, backwardPass, terminalKey, criticalPath } from './network.js';

export const PARTIES = ['factory', 'buyer'];

function planOf(m) {
  return { factory: (m.plan && m.plan.factory) || 0, buyer: (m.plan && m.plan.buyer) || 0 };
}

function planTotal(m) {
  const p = planOf(m);
  return p.factory + p.buyer;
}

/**
 * Status of a milestone in the real history: done (marked done, or its last segment is
 * closed), in-progress (last segment still open) or not-started (no segments).
 */
export function statusOf(m) {
  if (m.done) return 'done';
  const segs = m.segments || [];
  if (!segs.length) return 'not-started';
  return segs[segs.length - 1].to ? 'done' : 'in-progress';
}

/**
 * Time each party spent (or is forecast to spend) on one milestone, given the day the
 * milestone could start in reality (earliestDay) and today (asOfDay).
 * Returns { plan, elapsed, remaining, total, openParty, pieces }; every value is in days,
 * per party. pieces are the contiguous pieces of history [{party, from, to, open}].
 */
export function partyTime(m, earliestDay, asOfDay) {
  const plan = planOf(m);
  const elapsed = { factory: 0, buyer: 0 };
  const remaining = { factory: 0, buyer: 0 };
  const pieces = [];
  const owner = m.owner || 'factory';
  if (!(m.segments || []).length) {
    const sentToBuyer = !m.done && owner === 'buyer' && asOfDay > earliestDay;
    if (m.done || sentToBuyer) {
      const only = { party: owner, from: toIso(earliestDay), ...(m.done ? { to: m.done } : {}) };
      return partyTime({ ...m, segments: [only] }, earliestDay, asOfDay);
    }
  }
  const status = statusOf(m);

  if (status === 'not-started') {
    // Could start but nobody has started it: the owner's clock is running.
    const idle = Math.max(0, asOfDay - earliestDay);
    if (idle > 0) {
      pieces.push({ party: owner, from: earliestDay, to: asOfDay, open: true, idle: true });
      elapsed[owner] += idle;
    }
    // The work itself still takes the time agreed at the start. After an agreed new date the
    // allowance (plan) also holds idle days already settled, and those are not worked again.
    const work = planOf({ plan: m.agreedPlan || m.plan });
    remaining.factory = work.factory;
    remaining.buyer = work.buyer;
    return result(plan, elapsed, remaining, null, pieces);
  }

  // Walk the segments contiguously from the day the milestone could start. A gap before
  // a segment is that segment's party's time; nothing counts before earliestDay.
  const segs = m.segments.map((s) => ({
    party: s.party,
    to: s.to ? toDay(s.to) : null,
    note: s.note,
    expectedDays: s.expectedDays,
  }));
  for (const s of segs) {
    if (!PARTIES.includes(s.party)) throw new Error(`Milestone ${m.key}: unknown party ${s.party}`);
  }
  let cursor = earliestDay;
  let openParty = null;
  let openElapsed = 0;
  let openExpected;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const isLast = i === segs.length - 1;
    let end;
    if (isLast && status === 'done' && m.done) end = toDay(m.done);
    else if (s.to !== null) end = s.to;
    else if (isLast) end = asOfDay;
    else throw new Error(`Milestone ${m.key}: only the last segment may be open`);
    const len = Math.max(0, end - cursor);
    const open = isLast && status === 'in-progress';
    pieces.push({ party: s.party, from: cursor, to: cursor + len, open, note: s.note });
    elapsed[s.party] += len;
    cursor = Math.max(cursor, end);
    if (open) {
      openParty = s.party;
      openElapsed = len;
      openExpected = s.expectedDays;
    }
  }

  if (status === 'done') return result(plan, elapsed, remaining, null, pieces);

  // In progress: forecast what is left. The open segment is expected to take its own
  // estimate if one is given, otherwise what is left of that party's allowance. An
  // overdue reply is assumed to arrive today (never negative).
  const before = elapsed[openParty] - openElapsed;
  const expected = openExpected !== undefined ? openExpected : Math.max(0, plan[openParty] - before);
  remaining[openParty] = Math.max(0, expected - openElapsed);
  // Parties that have not acted yet in this milestone and come after the open one.
  const sequence = m.sequence || PARTIES;
  const seen = new Set(segs.map((s) => s.party));
  for (const p of sequence.slice(sequence.indexOf(openParty) + 1)) {
    if (!seen.has(p)) remaining[p] += plan[p];
  }
  return result(plan, elapsed, remaining, openParty, pieces);
}

function result(plan, elapsed, remaining, openParty, pieces) {
  const total = {
    factory: elapsed.factory + remaining.factory,
    buyer: elapsed.buyer + remaining.buyer,
  };
  return { plan, elapsed, remaining, total, openParty, pieces };
}

/**
 * Schedule an order under a scenario.
 * capped: set of parties whose time is capped at the agreed plan ("but-for" that party).
 * Actual earliest-start days come from the real (forecast) schedule so measured times
 * stay the same in every scenario; only the caps differ.
 */
function schedule(order, times, capped) {
  const startDay = toDay(order.start);
  return forwardPass(order.milestones, startDay, (m) => {
    const t = times.get(m.key);
    let d = 0;
    for (const p of PARTIES) d += capped.has(p) ? Math.min(t.total[p], t.plan[p]) : t.total[p];
    return { duration: d };
  });
}

/**
 * Measure per-party times. Needs the real earliest start of each milestone, which depends
 * on the real finish of its predecessors, so walk the network in dependency order.
 */
function measure(order, asOfDay) {
  const times = new Map();
  const startDay = toDay(order.start);
  forwardPass(order.milestones, startDay, (m, earliest) => {
    const t = partyTime(m, earliest, asOfDay);
    times.set(m.key, t);
    return { duration: t.total.factory + t.total.buyer };
  });
  return times;
}

/**
 * Analyse one order. order = {
 *   key, buyer, style, quantity, start (ISO), plannedExFactory (ISO),
 *   milestones: [{ key, name, owner, dependsOn, plan:{factory,buyer}, segments, done, terminal, sequence }]
 * }
 */
export function analyzeOrder(order, asOf) {
  const asOfDay = toDay(asOf);
  const times = measure(order, asOfDay);
  const forecast = schedule(order, times, new Set());
  const noBuyer = schedule(order, times, new Set(['buyer']));
  const noFactory = schedule(order, times, new Set(['factory']));
  const onPlan = schedule(order, times, new Set(PARTIES));

  const endKey = terminalKey(order.milestones, forecast);
  const forecastEnd = forecast.get(endKey).finish;
  const plannedEnd = toDay(order.plannedExFactory);
  const endOf = (s) => s.get(endKey).finish;

  const slipDays = forecastEnd - plannedEnd;

  // Whose LATE days (past the agreed ex-factory date)? Measured against the agreed date,
  // not against how far the schedule moved, so time one side recovered is never counted
  // against the other, and the parts always add up to the days late.
  const late = Math.max(0, slipDays);
  const lateIf = (s) => Math.max(0, endOf(s) - plannedEnd);
  const buyerAlone = late - lateIf(noBuyer); // late days gone if the buyer alone had kept to the agreed times
  const factoryAlone = late - lateIf(noFactory);
  const bothDays = late - lateIf(onPlan); // late days gone if both had (all of them, for a consistent plan)
  // Gone only if BOTH sides had been on time (late on parallel paths at once).
  const concurrentDays = Math.max(0, bothDays - buyerAlone - factoryAlone);
  // Gone if EITHER side alone had been on time (e.g. the factory recovered part of the buyer's delay).
  const overlapDays = Math.max(0, buyerAlone + factoryAlone - bothDays);
  const buyerDays = buyerAlone - overlapDays; // the buyer's own late days
  const factoryDays = factoryAlone - overlapDays; // the factory's own late days
  const sharedDays = concurrentDays + overlapDays; // buyerDays + factoryDays + sharedDays = bothDays

  const latest = backwardPass(order.milestones, forecast, plannedEnd);
  const crit = new Set(criticalPath(order.milestones, forecast, endKey));

  const milestones = order.milestones.map((m) => {
    const t = times.get(m.key);
    const s = forecast.get(m.key);
    const excess = {};
    for (const p of PARTIES) excess[p] = Math.max(0, t.total[p] - t.plan[p]);
    return {
      key: m.key,
      name: m.name,
      owner: m.owner || 'factory',
      status: t.openParty ? 'in-progress' : statusOf(m),
      dependsOn: m.dependsOn || [],
      planDays: t.plan.factory + t.plan.buyer,
      plan: t.plan,
      agreedPlan: planOf({ plan: m.agreedPlan || m.plan }), // as agreed at the start, before any new date
      total: t.total,
      elapsed: t.elapsed,
      excess,
      openParty: t.openParty,
      start: toIso(s.start),
      finish: toIso(s.finish),
      float: latest.get(m.key) - s.finish,
      critical: crit.has(m.key),
      pieces: t.pieces.map((p) => ({ ...p, from: toIso(p.from), to: toIso(p.to) })),
    };
  });

  const alerts = buildAlerts(order, milestones, { slipDays, forecastEnd, plannedEnd });

  let status = 'on-track';
  if (slipDays > 0) status = 'late';
  else if (alerts.some((a) => a.severity !== 'info')) status = 'at-risk';

  return {
    key: order.key,
    buyer: order.buyer,
    style: order.style,
    quantity: order.quantity,
    asOf,
    start: order.start,
    plannedExFactory: order.plannedExFactory,
    ...(order.revisions ? { revisions: order.revisions, originalExFactory: order.originalExFactory } : {}),
    forecastExFactory: toIso(forecastEnd),
    slipDays,
    status,
    butFor: {
      buyerOnTime: toIso(endOf(noBuyer)),
      factoryOnTime: toIso(endOf(noFactory)),
      bothOnTime: toIso(endOf(onPlan)),
    },
    attribution: {
      buyerDays, factoryDays, sharedDays, concurrentDays, overlapDays, totalDays: bothDays, slipDays,
      // How far each side's over-runs moved the schedule, before any recovery (context only).
      movedBy: { buyer: forecastEnd - endOf(noBuyer), factory: forecastEnd - endOf(noFactory) },
    },
    criticalPath: [...crit].filter(Boolean),
    milestones,
    alerts,
    strip: buildStrip(milestones, crit),
  };
}

function buildAlerts(order, milestones, { slipDays }) {
  const alerts = [];
  for (const m of milestones) {
    if (m.status !== 'in-progress' || !m.openParty) continue;
    const p = m.openParty;
    const over = m.elapsed[p] - m.plan[p];
    if (over <= 0) continue;
    const impact = Math.max(0, -m.float);
    const onPath = m.critical && impact > 0;
    if (p === 'buyer') {
      alerts.push({
        type: 'buyer-overdue',
        severity: onPath ? 'act-now' : 'watch',
        milestone: m.key,
        milestoneName: m.name,
        overdueDays: over,
        agreedDays: m.plan.buyer,
        waitedDays: m.elapsed.buyer,
        shipImpactDays: onPath ? impact : 0,
        message: onPath
          ? `${m.name} is ${over} day${over === 1 ? '' : 's'} past the agreed ${m.plan.buyer}. ` +
            `It is on the critical path: the ex-factory date moves ${impact} day${impact === 1 ? '' : 's'}, ` +
            `and every further day of waiting moves it one more. Ask the buyer for a revised date today.`
          : `${m.name} is ${over} day${over === 1 ? '' : 's'} past the agreed ${m.plan.buyer}. ` +
            `There is still slack (${m.float} day${m.float === 1 ? '' : 's'}) before it moves the ship date.`,
      });
    } else {
      alerts.push({
        type: 'factory-overdue',
        severity: onPath ? 'act-now' : 'watch',
        milestone: m.key,
        milestoneName: m.name,
        overdueDays: over,
        agreedDays: m.plan.factory,
        shipImpactDays: onPath ? impact : 0,
        message: onPath
          ? `${m.name} (our side) is ${over} day${over === 1 ? '' : 's'} over plan and on the critical path: ` +
            `the ex-factory date moves ${impact} day${impact === 1 ? '' : 's'} unless we recover.`
          : `${m.name} (our side) is ${over} day${over === 1 ? '' : 's'} over plan; slack left: ${m.float} day${m.float === 1 ? '' : 's'}.`,
      });
    }
  }
  if (slipDays > 0 && !alerts.some((a) => a.severity === 'act-now')) {
    alerts.push({
      type: 'late',
      severity: 'info',
      message: `Forecast ex-factory is ${slipDays} day${slipDays === 1 ? '' : 's'} after the agreed date.`,
    });
  }
  return alerts;
}

/**
 * The "whose days" strip along the critical path: for each critical milestone, the days
 * each party used within the agreed time and beyond it, in order.
 */
function buildStrip(milestones, crit) {
  const out = [];
  for (const m of milestones) {
    if (!crit.has(m.key)) continue;
    for (const p of PARTIES) {
      const within = Math.min(m.total[p], m.plan[p]);
      const beyond = Math.max(0, m.total[p] - m.plan[p]);
      if (within > 0) out.push({ milestone: m.key, name: m.name, party: p, days: within, over: false });
      if (beyond > 0) out.push({ milestone: m.key, name: m.name, party: p, days: beyond, over: true });
    }
  }
  return out;
}

/**
 * Set aside orders that cannot be analysed (a step deleted, no steps, details missing), so one
 * badly set up order never hides the others.
 * @returns {{ usable: any[], problems: { key: string, reason: string }[] }}
 */
export function splitUsable(orders, asOf) {
  const usable = [];
  const problems = [];
  for (const o of orders) {
    try {
      if (!o.milestones || !o.milestones.length) throw new Error('it has no steps');
      analyzeOrder(o, asOf);
      usable.push(o);
    } catch (e) {
      problems.push({ key: o.key, reason: e.message });
    }
  }
  return { usable, problems };
}

/** Analyse a list of orders and summarise the season. */
export function analyzeSeason(orders, asOf) {
  const results = orders.map((o) => analyzeOrder(o, asOf));
  const sum = (f) => results.reduce((a, r) => a + f(r), 0);
  return {
    asOf,
    orders: results,
    totals: {
      orders: results.length,
      late: results.filter((r) => r.status === 'late').length,
      atRisk: results.filter((r) => r.status === 'at-risk').length,
      onTrack: results.filter((r) => r.status === 'on-track').length,
      buyerDays: sum((r) => Math.max(0, r.attribution.buyerDays)),
      factoryDays: sum((r) => Math.max(0, r.attribution.factoryDays)),
      sharedDays: sum((r) => Math.max(0, r.attribution.sharedDays)),
      actNow: sum((r) => r.alerts.filter((a) => a.severity === 'act-now').length),
    },
  };
}
