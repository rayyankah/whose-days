// Turn Jira work items into Whose Days orders. Pure functions (no Forge calls) so they are
// tested offline; src/jira/read.js fetches the JSON and passes it here.
//
// Model in Jira:
// - Order: a work item with entity property `whose-days-order`:
//     { po?, buyer, style, quantity, kgPerPiece?, start: 'YYYY-MM-DD', plannedExFactory: 'YYYY-MM-DD', contact?, sample?, story?,
//       revisions? }   <- new ex-factory dates the buyer agreed to (src/engine/revision.js)
// - Step: a child work item with entity property `whose-days-step`:
//     { key: 'LD-APP', owner: 'buyer'|'factory', plan: { factory?, buyer? }, dependsOn: [...], terminal?,
//       segments?, done?, recordedUntil? }   <- earlier dated record for orders already running
// - Who has the step comes from its status history (changelog):
//     status "With factory" -> factory's clock, "With buyer" -> buyer's clock, "Done" -> finished.
//   Any other status (To Do, In Progress, In Review...) is the step OWNER's clock, so Jira's
//   default workflow works too, and moving a Done step back reopens it. A project can map a
//   status to null (e.g. { 'on hold': null }) to stop the clock instead.
// - A comment or status change carrying "buyer change" marks rework as the buyer's (clock rule).

import { segmentsFromJsm } from './jsm.js';
import { localDate } from './time.js';
import { applyRevisions } from '../engine/revision.js';

export const DEFAULT_STATUS_PARTY = {
  'with factory': 'factory',
  'with buyer': 'buyer',
  done: 'done',
};

export { localDate };

/**
 * Status history -> segments.
 * @param histories Jira changelog histories: [{ created, items: [{ field, toString }] }]
 * @returns { segments: [{party, from, to?}], done?: 'YYYY-MM-DD' }
 */
export function segmentsFromHistory(histories, opts = {}) {
  const map = opts.statusParty || DEFAULT_STATUS_PARTY;
  const offset = opts.offsetMinutes ?? 360;
  const changes = [];
  for (const h of histories || []) {
    for (const it of h.items || []) {
      if (it.field !== 'status') continue;
      const mapped = map[String(it.toString || '').toLowerCase()];
      const to = mapped !== undefined ? mapped : opts.owner || null; // unmapped: the step owner's clock
      changes.push({ at: new Date(h.created).getTime(), day: localDate(h.created, offset), to });
    }
  }
  changes.sort((a, b) => a.at - b.at);

  const segments = [];
  let open = null;
  let done;
  for (const c of changes) {
    if (open) {
      open.to = c.day;
      segments.push(open);
      open = null;
    }
    if (c.to === 'done') {
      done = c.day;
    } else if (c.to) {
      done = undefined; // reopened
      open = { party: c.to, from: c.day };
    }
  }
  if (open) segments.push(open);

  // Merge back-to-back pieces of the same party; drop same-day blips that are not the last.
  const merged = [];
  for (const s of segments) {
    const prev = merged[merged.length - 1];
    if (prev && prev.party === s.party && prev.to === s.from) {
      if (s.to === undefined) delete prev.to;
      else prev.to = s.to;
      continue;
    }
    if (s.to !== undefined && s.to === s.from && segments[segments.length - 1] !== s) continue;
    merged.push({ ...s });
  }
  return done === undefined ? { segments: merged } : { segments: merged, done };
}

function mergeRecord(stepProp, fromHistory) {
  const imported = Array.isArray(stepProp.segments) ? stepProp.segments.map((x) => ({ ...x })) : [];
  if (!imported.length) return fromHistory;
  const cutoff = stepProp.recordedUntil || '';
  const later = fromHistory.segments.filter((x) => !cutoff || x.from >= cutoff);
  const last = imported[imported.length - 1];
  if (last.to === undefined && later.length) {
    // The imported record was still open: it ends where Jira history takes over.
    if (later[0].party === last.party) {
      const next = later.shift();
      if (next.to === undefined) delete last.to;
      else last.to = next.to;
    } else {
      last.to = later[0].from;
    }
  }
  const segments = imported.concat(later);
  const done = later.length ? fromHistory.done : stepProp.done || fromHistory.done;
  return done === undefined ? { segments } : { segments, done };
}

function prop(issue, name) {
  const p = issue.properties && issue.properties[name];
  if (!p) {
    throw new Error(name === 'whose-days-order'
      ? 'it has the Whose Days label but no order details. Add orders with the form on this page'
      : `step ${issue.key} has no plan details`);
  }
  return p;
}

/**
 * @param orderIssue Jira issue with properties['whose-days-order']
 * @param stepIssues child issues with properties['whose-days-step'] and changelog.histories
 */
export function orderFromJira(orderIssue, stepIssues, opts = {}) {
  const o = prop(orderIssue, 'whose-days-order');
  const milestones = stepIssues.map((issue) => {
    const s = prop(issue, 'whose-days-step');
    // Jira cannot backdate status history. For orders already running when the app was
    // installed, the step property may carry the earlier record (`segments`, `done`), typed in
    // or imported; changes made in Jira after `recordedUntil` come from the changelog.
    const history = segmentsFromHistory(issue.changelog && issue.changelog.histories, { ...opts, owner: s.owner || 'factory' });
    // A buyer approval linked to a JSM request: the email thread is the clock (src/jira/jsm.js).
    const jsm = opts.jsm && opts.jsm[issue.key];
    const timeline = jsm ? segmentsFromJsm(jsm, history.done, opts) : history;
    const { segments, done } = mergeRecord(s, timeline);
    const m = {
      key: s.key,
      name: issue.fields && issue.fields.summary ? issue.fields.summary : s.key,
      owner: s.owner,
      dependsOn: s.dependsOn || [],
      plan: s.plan || {},
      issueKey: issue.key,
    };
    if (s.terminal) m.terminal = true;
    if (segments.length) m.segments = segments;
    if (done) m.done = done;
    return m;
  });
  return applyRevisions({
    key: o.po || orderIssue.key, // the buyer's PO number when given, else the Jira key
    issueKey: orderIssue.key,
    ...(o.sample ? { sample: true } : {}),
    ...(o.story ? { story: o.story } : {}),
    buyer: o.buyer,
    contact: o.contact,
    style: o.style,
    quantity: o.quantity,
    ...(o.kgPerPiece ? { kgPerPiece: o.kgPerPiece } : {}),
    start: o.start,
    plannedExFactory: o.plannedExFactory,
    milestones,
  }, Array.isArray(o.revisions) ? o.revisions : []);
}
