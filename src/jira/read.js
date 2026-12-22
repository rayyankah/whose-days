// Fetch orders from Jira and hand them to the tested mapping. Verified live on 10 Dec 2026
// (6 orders, 78 steps on the dev site):
// - POST /rest/api/3/search/jql (enhanced search; pages with nextPageToken)
// - `properties` returns entity properties; `expand: 'changelog'` returns status history
//   (search returns at most 100 histories per issue; fetch /issue/{key}/changelog if more).
// - JSM reads (servicedeskapi) are NOT verified live yet.

import api, { route } from '@forge/api';
import { orderFromJira } from './mapping.js';
import { jsmFromApi } from './jsm.js';

const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;
const ISSUE_KEY = /^[A-Z][A-Z0-9_]{1,9}-\d+$/;

export async function searchAll(body) {
  const issues = [];
  let nextPageToken;
  for (let page = 0; page < 20; page++) {
    const res = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, maxResults: 100, ...(nextPageToken ? { nextPageToken } : {}) }),
    });
    if (!res.ok) throw new Error(`Jira search failed (${res.status}): ${await res.text()}`);
    const data = await res.json();
    issues.push(...(data.issues || []));
    if (data.isLast !== false || !data.nextPageToken) break;
    nextPageToken = data.nextPageToken;
  }
  return issues;
}

/** All Whose Days orders in a Jira project: { orders, problems }. Orders whose details are
 * missing are listed in problems instead of failing the page. Two searches in parallel
 * (orders, and all steps with their history), not one per order: the page must load well
 * inside Forge's 25 s limit (one search per order took ~15 s for six orders live). */
export async function readOrdersFromJira(projectKey, opts = {}) {
  if (!PROJECT_KEY.test(projectKey || '')) throw new Error(`bad project key ${projectKey}`);
  const [orders, steps] = await Promise.all([
    searchAll({
      jql: `project = "${projectKey}" AND labels = whose-days-order ORDER BY key`,
      fields: ['summary'],
      properties: ['whose-days-order'],
    }),
    searchAll({
      jql: `project = "${projectKey}" AND labels = whose-days-step ORDER BY key`,
      fields: ['summary', 'issuelinks', 'parent'],
      properties: ['whose-days-step'],
      expand: 'changelog',
    }),
  ]);
  const byParent = new Map();
  for (const step of steps) {
    const parent = step.fields && step.fields.parent && step.fields.parent.key;
    if (!parent) continue;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(step);
  }
  const jsm = await readJsmForSteps(steps);
  const found = [];
  const problems = [];
  for (const o of orders) {
    if (!ISSUE_KEY.test(o.key)) continue;
    try {
      found.push(orderFromJira(o, byParent.get(o.key) || [], { ...opts, jsm }));
    } catch (e) {
      problems.push({ key: o.key, reason: e.message });
    }
  }
  return { orders: found, problems };
}

/** The order a work item belongs to (the item itself, or a step's parent), for the issue
 * panel; null if none. One search if the item is an order (the order and its
 * steps come back together), two if it is a step (its parent is the order). */
export async function readOrderForIssue(issueKey, opts = {}) {
  if (!ISSUE_KEY.test(issueKey || '')) return null;
  let family = await familyOf(issueKey);
  let order = family.find((i) => i.key === issueKey);
  if (!order) return null;
  if (!hasProperty(order, 'whose-days-order')) {
    const parentKey = order.fields && order.fields.parent && order.fields.parent.key;
    if (!hasProperty(order, 'whose-days-step') || !ISSUE_KEY.test(parentKey || '')) return null;
    family = await familyOf(parentKey);
    order = family.find((i) => i.key === parentKey);
    if (!order || !hasProperty(order, 'whose-days-order')) return null;
  }
  const orderKey = order.key;
  const steps = family.filter((i) => i.key !== orderKey);
  return orderFromJira(order, steps, { ...opts, jsm: await readJsmForSteps(steps) });
}

const hasProperty = (issue, name) => Boolean(issue.properties && issue.properties[name]);

// A work item and its Whose Days steps in one search (a step has no children, so for a step
// this returns just the step).
function familyOf(key) {
  return searchAll({
    jql: `key = ${key} OR (parent = ${key} AND labels = whose-days-step) ORDER BY key`,
    fields: ['summary', 'issuelinks', 'parent'],
    properties: ['whose-days-order', 'whose-days-step'],
    expand: 'changelog',
  });
}

async function getJson(path) {
  const res = await api.asApp().requestJira(path, { headers: { Accept: 'application/json' } });
  if (res.status === 404 || res.status === 403) return null; // not a JSM request (or no access)
  if (!res.ok) throw new Error(`JSM request failed (${res.status}): ${await res.text()}`);
  return res.json();
}

// Buyer steps: the JSM request named in the step property (jsmRequest), else the first linked
// work item that turns out to be a JSM request.
async function readJsmForSteps(steps) {
  const out = {};
  await Promise.all(steps.map(async (step) => {
    const p = step.properties && step.properties['whose-days-step'];
    if (!p || p.owner !== 'buyer') return;
    const links = ((step.fields && step.fields.issuelinks) || [])
      .map((l) => (l.outwardIssue || l.inwardIssue || {}).key)
      .filter(Boolean);
    const candidates = [p.jsmRequest, ...links].filter((k) => ISSUE_KEY.test(k || ''));
    for (const key of candidates) {
      const request = await getJson(route`/rest/servicedeskapi/request/${key}`);
      if (!request) continue;
      const participants = await getJson(route`/rest/servicedeskapi/request/${key}/participant?start=0&limit=50`);
      const comments = await getJson(route`/rest/servicedeskapi/request/${key}/comment?public=true&internal=false&start=0&limit=100`);
      out[step.key] = jsmFromApi(request, participants, comments);
      break;
    }
  }));
  return out;
}
