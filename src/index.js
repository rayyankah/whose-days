// Forge backend: one set of functions used by the Jira project page (resolver), the
// Rovo agent actions, and the MCP tools. Every answer comes from the
// deterministic engine, so the page, the agent and other agents always agree.

import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { loadSeason, loadSettings, saveSettings, signerFor } from './store.js';
import { loadSampleStep, createOrder } from './jira/loader.js';
import { readOrderForIssue } from './jira/read.js';
import { requireProjectPermission } from './jira/access.js';
import { factoryToday } from './jira/time.js';
import { newActNowAlerts, alertCommentAdf } from './notify.js';
import { publishDelayRecords, graphConnection } from './graph/connector.js';

export { onConnectionChange } from './graph/connector.js';
import {
  analyzeSeason, analyzeOrder, draftRevisedDateRequest, freightIfFlown, sumFreight,
  buyerRecord, ifBuyerAnswers, buildRevision,
} from './engine/index.js';
import { saveRevision } from './jira/revise.js';

async function seasonAnalysis(opts) {
  const season = await loadSeason(opts);
  return { season, analysis: analyzeSeason(season.orders, season.asOf) };
}

function findOrder(season, orderKey) {
  const key = String(orderKey || '').trim().toUpperCase();
  const o = season.orders.find((x) => x.key.toUpperCase() === key);
  if (!o) {
    const known = season.orders.map((x) => x.key).join(', ');
    throw new Error(`No order ${orderKey}. Known orders: ${known}`);
  }
  return o;
}

/** What the pages show for one order. */
const orderView = (r, order, freight) => ({
  ...r, freight, story: order.story, contact: order.contact, issueKey: order.issueKey, ifBuyerAnswers: ifBuyerAnswers(order, r),
});

// ---------- Resolver for the Jira project page ----------
const resolver = new Resolver();

const projectKeyOf = (context) =>
  (context && context.extension && context.extension.project && context.extension.project.key) || '';

resolver.define('getSeason', async ({ context }) => {
  const settings = await loadSettings();
  let season;
  let analysis;
  let loadError = null;
  try {
    ({ season, analysis } = await seasonAnalysis());
  } catch (e) {
    // Keep the page usable (data controls stay visible) and show what went wrong.
    loadError = String(e && e.message ? e.message : e);
    const asOf = factoryToday();
    season = { asOf, factory: settings.projectKey, orders: [] };
    analysis = analyzeSeason([], asOf);
  }
  const freight = analysis.orders.map((r, i) => freightIfFlown(r, season.orders[i], settings));
  return {
    loadError,
    usdPerKg: settings.usdPerKg,
    freight: sumFreight(freight),
    asOf: season.asOf,
    factory: season.factory,
    factoryName: settings.factoryName,
    today: factoryToday(),
    problems: season.problems || [],
    source: settings.source,
    sourceProject: settings.projectKey,
    thisProject: projectKeyOf(context),
    graphConnected: Boolean(await graphConnection()),
    sample: season.orders.some((o) => o.sample),
    allSample: season.orders.every((o) => o.sample),
    totals: analysis.totals,
    buyers: buyerRecord(analysis.orders, freight),
    orders: analysis.orders.map((r, i) => orderView(r, season.orders[i], freight[i])),
  };
});

resolver.define('getDraft', async ({ payload, context }) => {
  const settings = await loadSettings();
  const issueKey = context && context.extension && context.extension.issue ? context.extension.issue.key : '';
  const fromPanel = issueKey ? await readOrderForIssue(issueKey) : null;
  const season = fromPanel ? { asOf: factoryToday(), orders: [fromPanel] } : await loadSeason();
  const order = findOrder(season, payload.orderKey);
  const r = analyzeOrder(order, season.asOf);
  return draftRevisedDateRequest(r, { factoryName: signerFor(order, settings), contactName: order.contact });
});

// Work item panel: the order this work item belongs to, analysed as of today.
resolver.define('getOrderForIssue', async ({ context }) => {
  const issueKey = context && context.extension && context.extension.issue ? context.extension.issue.key : '';
  const order = await readOrderForIssue(issueKey);
  if (!order) return { order: null };
  const asOf = factoryToday();
  const r = analyzeOrder(order, asOf);
  const freight = freightIfFlown(r, order, await loadSettings());
  return { order: orderView(r, order, freight) };
});

// The buyer agreed to a new ex-factory date: record it on the order's work item.
resolver.define('agreeDate', async ({ payload, context }) => {
  const panelIssue = context && context.extension && context.extension.issue ? context.extension.issue.key : '';
  const order = (panelIssue && (await readOrderForIssue(panelIssue))) || findOrder(await loadSeason(), payload.orderKey);
  if (!order.issueKey) return { ok: false, error: 'This is the built-in sample. Load the sample season into this project first, then the date can be saved in Jira.' };
  await requireProjectPermission(order.issueKey.split('-')[0], 'EDIT_ISSUES');
  const { revision, error } = buildRevision(analyzeOrder(order, factoryToday()), payload);
  if (error) return { ok: false, error };
  return { ok: true, message: await saveRevision(order.issueKey, order.key, revision) };
});

// Teamwork Graph: is the connector connected, and publish the delay records now.
resolver.define('graphStatus', async () => ({ connected: Boolean(await graphConnection()) }));

resolver.define('publishToGraph', async () => {
  const { season, analysis } = await seasonAnalysis();
  return publishDelayRecords(analysis.orders, season.orders);
});

// Creates the fictional sample orders as real work items in this project, then reads from Jira.
// One step per call (Forge's 25 s limit); the page calls again while done is false.
resolver.define('loadSampleStep', async ({ context }) => {
  const projectKey = projectKeyOf(context);
  await requireProjectPermission(projectKey, 'CREATE_ISSUES');
  const result = await loadSampleStep(projectKey);
  if (result.done) await saveSettings({ source: 'jira', projectKey });
  return result;
});

// The user's own order from the form. Returns { ok, message } or { ok: false, errors }.
resolver.define('addOrder', async ({ payload, context }) => {
  const projectKey = projectKeyOf(context);
  await requireProjectPermission(projectKey, 'CREATE_ISSUES');
  const result = await createOrder(projectKey, payload);
  if (result.ok) await saveSettings({ source: 'jira', projectKey });
  return result;
});

resolver.define('saveSettings', async ({ payload, context }) => {
  const projectKey = projectKeyOf(context);
  const update = {};
  if (typeof payload.factoryName === 'string') update.factoryName = payload.factoryName.slice(0, 120);
  const rate = Number(payload.usdPerKg);
  if (rate > 0 && rate <= 100) update.usdPerKg = rate;
  if (payload.source === 'jira' || payload.source === 'sample') update.source = payload.source;
  if (update.source === 'jira') update.projectKey = String(payload.projectKey || projectKey || '').toUpperCase().slice(0, 10);
  if (update.projectKey) await requireProjectPermission(update.projectKey, 'BROWSE_PROJECTS');
  await saveSettings(update);
  return loadSettings();
});

export const handler = resolver.getDefinitions();

// ---------- Rovo actions (also exposed to other agents) ----------

/** Agents and MCP clients must be able to tell the invented orders from real ones. */
const sampleLabel = (orders) => {
  const sample = orders.filter((o) => o.sample);
  if (!sample.length) return {};
  return {
    dataLabel: sample.length === orders.length
      ? 'Fictional sample data: invented orders, buyers and factory. Say so when you answer.'
      : `These orders are fictional samples, the rest are real: ${sample.map((o) => o.key).join(', ')}. Say so when you answer.`,
  };
};

/** Season overview: which orders are late, at risk, and whose days. */
export async function listOrders() {
  const { season, analysis } = await seasonAnalysis();
  const settings = await loadSettings();
  const freight = analysis.orders.map((r, i) => freightIfFlown(r, season.orders[i], settings));
  return {
    ...sampleLabel(season.orders),
    asOf: analysis.asOf,
    totals: analysis.totals,
    estimatedAirFreightIfLateOrdersFly: sumFreight(freight),
    ...(season.problems && season.problems.length ? { notRead: season.problems } : {}),
    orders: analysis.orders.map((r, i) => ({
      order: r.key,
      buyer: r.buyer,
      style: r.style,
      status: r.status,
      agreedExFactory: r.plannedExFactory,
      forecastExFactory: r.forecastExFactory,
      slipDays: r.slipDays,
      buyerDays: r.attribution.buyerDays,
      factoryDays: r.attribution.factoryDays,
      sharedDays: r.attribution.sharedDays,
      estimatedAirFreightUsd: freight[i] ? freight[i].totalUsd : null,
      actNow: r.alerts.filter((a) => a.severity === 'act-now').map((a) => a.message),
    })),
  };
}

/** Why one order is late and whose days they were, with the dated record. */
export async function explainOrder(payload) {
  const season = await loadSeason();
  const order = findOrder(season, payload && payload.orderKey);
  const r = analyzeOrder(order, season.asOf);
  return {
    ...sampleLabel([order]),
    order: r.key,
    buyer: r.buyer,
    style: r.style,
    asOf: r.asOf,
    agreedExFactory: r.plannedExFactory,
    forecastExFactory: r.forecastExFactory,
    slipDays: r.slipDays,
    attribution: r.attribution,
    ifItHasToFly: freightIfFlown(r, order, await loadSettings()),
    freightNote: 'Estimate: pieces x weight per piece x air rate per kg, split by late days. Not a quote or a claim.',
    ...(r.revisions ? { agreedNewDates: r.revisions.map(({ settled, ...x }) => x), originalExFactory: r.originalExFactory } : {}),
    ifTheBuyerAnswers: ifBuyerAnswers(order, r),
    ifBuyerOnTime: r.butFor.buyerOnTime,
    ifFactoryOnTime: r.butFor.factoryOnTime,
    criticalPath: r.criticalPath,
    alerts: r.alerts.map((a) => a.message),
    steps: r.milestones
      .filter((m) => m.status !== 'not-started' || m.critical)
      .map((m) => ({
        step: m.name,
        status: m.status,
        critical: m.critical,
        agreedDays: m.plan,
        actualOrForecastDays: m.total,
        overBy: m.excess,
        record: m.pieces.map((p) => `${p.party} ${p.from} to ${p.to}${p.open ? ' (still open)' : ''}${p.note ? ` - ${p.note}` : ''}`),
      })),
    method:
      'But-for analysis on the Time & Action network, measured against the agreed ex-factory date: a ' +
      "side's days are the late days that disappear if that side alone had kept to the agreed times. " +
      'Shared days disappear only if both had (concurrentDays) or if either alone had (overlapDays). ' +
      "buyerDays + factoryDays + sharedDays = days late. movedBy is how far each side's over-runs moved " +
      'the schedule before any recovery (context only; never claim it as late days).',
  };
}

/** Each buyer's record this season: approvals on time, days over, late days, freight. */
export async function buyerRecords() {
  const { season, analysis } = await seasonAnalysis();
  const settings = await loadSettings();
  const freight = analysis.orders.map((r, i) => freightIfFlown(r, season.orders[i], settings));
  return {
    ...sampleLabel(season.orders),
    asOf: analysis.asOf,
    buyers: buyerRecord(analysis.orders, freight),
    fields:
      "approvals = answers the buyer has given, or owes past the agreed time; onTime = within the agreed days; averageOver = average days over, late ones only; lateDays = days of ship-date delay that were the buyer's; " +
      "factoryDays = late days on the same orders that were the factory's; freightUsd = estimated air freight on the buyer's late days, not an amount owed.",
  };
}

/** Draft the revised ex-factory date request for one order, from recorded dates only. */
export async function draftRequest(payload) {
  const season = await loadSeason();
  const settings = await loadSettings();
  const order = findOrder(season, payload && payload.orderKey);
  const r = analyzeOrder(order, season.asOf);
  return draftRevisedDateRequest(r, { factoryName: signerFor(order, settings), contactName: order.contact });
}

/**
 * Daily check. For orders read from Jira, posts a comment on the order work item the first
 * time each act-now alert appears (watchers get Jira's normal notification). Sent alert ids
 * are kept in KVS so nobody is told twice; alerts that clear are forgotten.
 */
export async function dailyCheck() {
  const { season, analysis } = await seasonAnalysis({ forUser: false });
  const sent = (await kvs.get('alerted')) || [];
  const { notify, active } = newActNowAlerts(analysis.orders, season.orders, sent);
  const posted = [];
  for (const n of notify) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${n.issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: alertCommentAdf(n.orderKey, n.alert) }),
    });
    if (res.ok) posted.push(n.id);
    else console.error(`Whose Days: comment on ${n.issueKey} failed (${res.status}): ${await res.text()}`);
  }
  // Keep ids that are still active (posted now or earlier); drop ones that cleared.
  const keep = active.filter((id) => posted.includes(id) || sent.includes(id));
  await kvs.set('alerted', keep);
  let graphResult = null;
  try {
    graphResult = await publishDelayRecords(analysis.orders, season.orders);
  } catch (e) {
    console.error('Whose Days: Teamwork Graph publish failed', e);
  }
  console.log(`Whose Days daily check ${analysis.asOf}: ${active.length} act-now, ${posted.length} new comment(s); graph: ${graphResult ? graphResult.message : 'failed'}`);
  return { asOf: analysis.asOf, actNow: active, posted, graph: graphResult };
}
