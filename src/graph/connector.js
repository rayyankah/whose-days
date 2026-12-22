// Teamwork Graph connector (graph:connector). Verified live on 10 Dec 2026: connected, 6 records
// published, all 6 found by Rovo Search. A site admin connects it in admin.atlassian.com >
// Connectors > All connectors > Add connector > "Whose Days delay records" > name it > Connect
// (Dec 2026 admin layout). Atlassian then calls onConnectionChange; we
// keep the connectionId and publish one delay record per Jira order (daily, and on demand).
// When the admin disconnects, Atlassian deletes the connection's data.

import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { graph } from '@forge/teamwork-graph';
import { delayRecordObject } from './records.js';

const KEY = 'graph-connection';

export async function onConnectionChange(request) {
  try {
    if (request.action === 'DELETED') await kvs.delete(KEY);
    else await kvs.set(KEY, { connectionId: request.connectionId, name: request.name || '' });
    return { success: true, message: `Whose Days connection ${String(request.action).toLowerCase()}.` };
  } catch (e) {
    console.error('Whose Days: connection change failed', e);
    return { success: false, message: 'Connection change failed.' };
  }
}

export async function graphConnection() {
  return (await kvs.get(KEY)) || null;
}

async function siteUrl() {
  const res = await api.asApp().requestJira(route`/rest/api/3/serverInfo`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`serverInfo failed (${res.status})`);
  return (await res.json()).baseUrl;
}

/**
 * Publish the delay record of every order that lives in Jira.
 * @param results analyzeSeason(...).orders; @param orders the season orders, same order
 */
export async function publishDelayRecords(results, orders) {
  const conn = await graphConnection();
  if (!conn) return { published: 0, message: 'Teamwork Graph is not connected on this site yet.' };
  const base = await siteUrl();
  const now = new Date();
  const objects = results
    .map((r, i) => (orders[i] && orders[i].issueKey ? delayRecordObject(r, orders[i], { siteUrl: base, now }) : null))
    .filter(Boolean);
  if (!objects.length) return { published: 0, message: 'No orders stored in Jira to publish.' };
  const res = await graph.setObjects({ objects, connectionId: conn.connectionId });
  const rejected = (res.results && res.results.rejected) || [];
  if (!res.success || rejected.length) {
    console.error('Whose Days: setObjects', JSON.stringify(res).slice(0, 2000));
    throw new Error(`Teamwork Graph rejected ${rejected.length || objects.length} record(s): ${res.error || JSON.stringify(rejected[0] && rejected[0].errors).slice(0, 300)}`);
  }
  return { published: objects.length, message: `Published ${objects.length} delay record(s) to the Teamwork Graph.` };
}
