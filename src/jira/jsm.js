// Buyer approvals by email through Jira Service Management. Pure (tested).
//
// The merchandiser raises a JSM request on behalf of the buyer for each approval (lab dip,
// fit, PP sample, final inspection) and links it to the T&A step. The buyer just replies to
// the email; JSM records the reply as a public comment with a timestamp. The thread is the clock:
//   request created            -> buyer's clock starts (sent for approval)
//   customer public comment    -> buyer's clock stops; until we answer, the step is with us
//   our next public comment    -> buyer's clock starts again (e.g. resubmission after rejection)
// Internal comments are ignored. When the step is marked Done, it finished at the buyer's
// last reply (the approval came by email), unless no reply was ever recorded.

import { localDate } from './time.js';

/**
 * @param jsm { createdDate: ISO timestamp, customerIds: [accountId], comments: [{ created, public, authorId }] }
 * @param doneDay 'YYYY-MM-DD' if the step's status is Done (from the Jira history), else undefined
 * @returns { segments, done? }
 */
export function segmentsFromJsm(jsm, doneDay, opts = {}) {
  const offset = opts.offsetMinutes ?? 360;
  const customers = new Set(jsm.customerIds || []);
  const start = new Date(jsm.createdDate).getTime();
  const events = (jsm.comments || [])
    .filter((c) => c.public !== false && new Date(c.created).getTime() >= start)
    .map((c) => ({ at: new Date(c.created).getTime(), day: localDate(c.created, offset), customer: customers.has(c.authorId) }))
    .sort((a, b) => a.at - b.at);

  const segments = [];
  let open = { party: 'buyer', from: localDate(jsm.createdDate, offset) };
  let lastReply;
  for (const e of events) {
    if (e.customer && open.party === 'buyer') {
      segments.push({ ...open, to: e.day });
      open = { party: 'factory', from: e.day };
      lastReply = e.day;
    } else if (!e.customer && open.party === 'factory') {
      segments.push({ ...open, to: e.day });
      open = { party: 'buyer', from: e.day };
    }
  }

  if (doneDay !== undefined) {
    if (open.party === 'factory' && lastReply !== undefined) return { segments: tidy(segments), done: lastReply };
    segments.push({ ...open, to: doneDay });
    return { segments: tidy(segments), done: doneDay };
  }
  segments.push(open);
  return { segments: tidy(segments) };
}

// Drop zero-length pieces that are not the last one (same-day reply and answer).
function tidy(segments) {
  return segments.filter((s, i) => i === segments.length - 1 || s.to === undefined || s.to !== s.from);
}

/** Shape the JSM REST responses into the input of segmentsFromJsm. */
export function jsmFromApi(request, participants, comments) {
  const ids = new Set();
  if (request.reporter && request.reporter.accountId) ids.add(request.reporter.accountId);
  for (const p of (participants && participants.values) || []) if (p.accountId) ids.add(p.accountId);
  return {
    createdDate: request.createdDate.iso8601,
    customerIds: [...ids],
    comments: ((comments && comments.values) || []).map((c) => ({
      created: c.created.iso8601, public: c.public, authorId: c.author && c.author.accountId,
    })),
  };
}
