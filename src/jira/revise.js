// Saves a new ex-factory date the buyer agreed to: on the order's record, as the work item's due
// date, and as a dated comment that watchers get. Endpoints (Jira Cloud REST v3):
// GET/PUT /issue/{key}/properties/whose-days-order, PUT /issue/{key} (duedate), POST /issue/{key}/comment

import api, { route } from '@forge/api';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

export const revisionText = (orderKey, x) =>
  `${orderKey}: new ex-factory date ${fmt(x.to)} (was ${fmt(x.from)}), agreed by ${x.agreedBy}, recorded ${fmt(x.on)}. ` +
  `Days settled by this date: ${x.buyerDays} the buyer's, ${x.factoryDays} the factory's, ${x.sharedDays} shared.`;

async function jira(path, method = 'GET', body = undefined) {
  const res = await api.asApp().requestJira(path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Jira ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

/** Returns a message for the user. The record is saved first; due date and comment follow. */
export async function saveRevision(issueKey, orderKey, revision) {
  const { value } = await jira(route`/rest/api/3/issue/${issueKey}/properties/whose-days-order`);
  const revisions = Array.isArray(value.revisions) ? value.revisions : [];
  await jira(route`/rest/api/3/issue/${issueKey}/properties/whose-days-order`, 'PUT', { ...value, revisions: [...revisions, revision] });
  const missed = [];
  await jira(route`/rest/api/3/issue/${issueKey}`, 'PUT', { fields: { duedate: revision.to } })
    .catch((e) => { console.error(`Whose Days: due date of ${issueKey}: ${e.message}`); missed.push('due date'); });
  await jira(route`/rest/api/3/issue/${issueKey}/comment`, 'POST', {
    body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: revisionText(orderKey, revision) }] }] },
  }).catch((e) => { console.error(`Whose Days: comment on ${issueKey}: ${e.message}`); missed.push('comment'); });
  return `New date saved for ${orderKey}: ${fmt(revision.to)}, agreed by ${revision.agreedBy}.${missed.length ? ` The ${missed.join(' and ')} on ${issueKey} could not be updated.` : ` ${issueKey} has the new due date and a comment.`}`;
}
