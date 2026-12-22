// "Load sample season into this project": creates the six fictional orders and their T&A
// steps as real Jira work items. Forge stops a request after 25 s and one bulk create of 50
// work items takes about that long, so loading is resumable: each call does one small step
// (all orders, or one order's steps) and says whether there is more. The page calls it again
// until done. A load cut off half-way is finished by the next click, without duplicates.
// Endpoints used (checked live on 10 Dec 2026):
// GET  /rest/api/3/project/{key}                             (project id)
// GET  /rest/api/3/issue/createmeta/{key}/issuetypes          (work types)
// POST /rest/api/3/search/jql  with `properties`              (what is already loaded)
// POST /rest/api/3/issue/bulk  { issueUpdates: [{ fields, properties }] }

import api, { route } from '@forge/api';
import { buildSampleSeason } from '../sample/season.js';
import {
  orderIssuePayload, stepIssuePayload, chunks, pickIssueTypes, sampleAnchor, nextSampleLoad,
  ORDER_LABEL, STEP_LABEL,
} from './sampleIssues.js';
import { searchAll } from './read.js';
import { factoryToday } from './time.js';

const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;

async function jira(path, init = {}) {
  const res = await api.asApp().requestJira(path, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Jira ${res.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : {};
}

async function bulkCreate(issueUpdates) {
  const created = [];
  for (const part of chunks(issueUpdates)) {
    const r = await jira(route`/rest/api/3/issue/bulk`, { method: 'POST', body: JSON.stringify({ issueUpdates: part }) });
    if (r.errors && r.errors.length) throw new Error(`Bulk create: ${JSON.stringify(r.errors).slice(0, 500)}`);
    created.push(...r.issues);
  }
  return created; // [{ id, key, self }] in request order
}

async function projectTarget(projectKey) {
  const project = await jira(route`/rest/api/3/project/${projectKey}`);
  const meta = await jira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
  return { projectId: String(project.id), ...pickIssueTypes(meta.issueTypes || meta.values || []) };
}

/**
 * One step of loading the sample season. Returns { done, created, message }.
 * Call again while done is false.
 */
export async function loadSampleStep(projectKey, today = factoryToday()) {
  if (!PROJECT_KEY.test(projectKey || '')) throw new Error(`bad project key ${projectKey}`);

  const orderIssues = await searchAll({
    jql: `project = "${projectKey}" AND labels = ${ORDER_LABEL} ORDER BY key`,
    fields: ['summary'],
    properties: ['whose-days-order'],
  });
  const existingOrders = orderIssues
    .map((i) => ({ key: i.key, ...((i.properties || {})['whose-days-order'] || {}) }))
    .filter((o) => o.sample && o.po);
  if (orderIssues.length && !existingOrders.length) {
    return { done: true, created: 0, message: 'This project already has real orders; the sample was not loaded.' };
  }

  const anchor = sampleAnchor(today, buildSampleSeason(today), existingOrders);
  const season = buildSampleSeason(anchor);

  const stepIssues = existingOrders.length
    ? await searchAll({
      jql: `project = "${projectKey}" AND labels = ${STEP_LABEL}`,
      fields: ['parent'],
      properties: ['whose-days-step'],
    })
    : [];
  const existingSteps = stepIssues.map((i) => ({
    parentKey: i.fields && i.fields.parent ? i.fields.parent.key : null,
    stepKey: ((i.properties || {})['whose-days-step'] || {}).key,
  }));

  const next = nextSampleLoad(season, existingOrders, existingSteps);
  if (next.kind === 'done') {
    const steps = season.orders.reduce((n, o) => n + o.milestones.length, 0);
    return { done: true, created: 0, message: `Sample season loaded: ${season.orders.length} orders and ${steps} steps (fictional data).` };
  }

  const target = await projectTarget(projectKey);
  if (next.kind === 'orders') {
    const created = await bulkCreate(
      next.orders.map((o) => orderIssuePayload(o, { projectId: target.projectId, issueTypeId: target.orderTypeId })),
    );
    return { done: false, created: created.length, message: `Created ${created.length} sample orders. Adding their steps…` };
  }

  const created = await bulkCreate(next.milestones.map((m) => stepIssuePayload(m, next.parentKey, {
    projectId: target.projectId, issueTypeId: target.stepTypeId, recordedUntil: anchor,
  })));
  return { done: false, created: created.length, message: `Added ${created.length} steps to ${next.order.key}…` };
}
