// Orders and steps -> Jira bulk-create payloads (sample season and the user's own orders). Pure (tested offline); src/jira/loader.js sends them.
// Jira cannot backdate status history, so each step carries its dated record in the
// `whose-days-step` property with recordedUntil = the load date; anything changed in Jira
// after that comes from the status history.

import { addDays, daysBetween } from '../engine/dates.js';

export const ORDER_LABEL = 'whose-days-order';
export const STEP_LABEL = 'whose-days-step';

export function orderIssuePayload(order, { projectId, issueTypeId }) {
  return {
    fields: {
      project: { id: projectId },
      issuetype: { id: issueTypeId },
      summary: `${order.key} · ${order.style}${order.sample ? ' (sample, fictional)' : ''}`,
      labels: [ORDER_LABEL],
      duedate: order.plannedExFactory,
    },
    properties: [{
      key: 'whose-days-order',
      value: {
        po: order.key, buyer: order.buyer, contact: order.contact, style: order.style, quantity: order.quantity, kgPerPiece: order.kgPerPiece,
        start: order.start, plannedExFactory: order.plannedExFactory,
        ...(order.sample ? { sample: true, story: order.story } : {}),
      },
    }],
  };
}

export function stepIssuePayload(m, parentKey, { projectId, issueTypeId, recordedUntil }) {
  const value = { key: m.key, owner: m.owner, plan: m.plan, dependsOn: m.dependsOn };
  if (m.terminal) value.terminal = true;
  if (m.segments && m.segments.length) value.segments = m.segments;
  if (m.done) value.done = m.done;
  if (recordedUntil) value.recordedUntil = recordedUntil;
  return {
    fields: {
      project: { id: projectId },
      issuetype: { id: issueTypeId },
      parent: { key: parentKey },
      summary: m.name,
      labels: [STEP_LABEL],
    },
    properties: [{ key: 'whose-days-step', value }],
  };
}

/** Split into chunks of at most n (Jira bulk create takes 50). */
export function chunks(list, n = 50) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

/** Pick issue types: a standard one for orders (Task preferred) and a sub-task type for steps. */
export function pickIssueTypes(types) {
  const std = types.filter((t) => !t.subtask);
  const sub = types.filter((t) => t.subtask);
  const order = std.find((t) => /^task$/i.test(t.name)) || std.find((t) => !/epic/i.test(t.name)) || std[0];
  const step = sub[0];
  if (!order || !step) throw new Error('This project needs a standard work type (e.g. Task) and a sub-task type.');
  return { orderTypeId: String(order.id), stepTypeId: String(step.id) };
}

// ---------- Resumable loading (Forge stops a request after 25 s, so load in small steps) ----------

/**
 * The date the sample was first loaded, so that a resumed load builds the same season.
 * existingOrders: [{ key, po, start }] already in Jira. Sample dates are relative to the load
 * date, so the shift between an existing order's start and today's build gives it back.
 */
export function sampleAnchor(today, freshSeason, existingOrders) {
  for (const e of existingOrders) {
    const fresh = freshSeason.orders.find((o) => o.key === e.po);
    if (fresh && e.start) return addDays(today, daysBetween(fresh.start, e.start));
  }
  return today;
}

/**
 * What to create next. existingOrders: [{ key (issue key), po }]; existingSteps: [{ parentKey, stepKey }].
 * Returns { kind: 'orders', orders } | { kind: 'steps', order, parentKey, milestones } | { kind: 'done' }.
 * Orders first (one call), then one order's missing steps per call (at most ~13 items).
 */
export function nextSampleLoad(season, existingOrders, existingSteps) {
  const issueOf = new Map(existingOrders.map((e) => [e.po, e.key]));
  const missingOrders = season.orders.filter((o) => !issueOf.has(o.key));
  if (missingOrders.length) return { kind: 'orders', orders: missingOrders };
  const have = new Set(existingSteps.map((s) => `${s.parentKey}|${s.stepKey}`));
  for (const order of season.orders) {
    const parentKey = issueOf.get(order.key);
    const milestones = order.milestones.filter((m) => !have.has(`${parentKey}|${m.key}`));
    if (milestones.length) return { kind: 'steps', order, parentKey, milestones };
  }
  return { kind: 'done' };
}
