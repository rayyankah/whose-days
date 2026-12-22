// Teamwork Graph: each order read from Jira becomes one "delay record" document, linked to the
// order's work item, so Rovo Search, Rovo Chat and other agents can find
// "PO-4521: 9 days late, 7 the buyer's (lab dip approval: 12 days against 5 agreed)".
// Pure (tested). Sending happens in src/graph/connector.js.
// Field names follow @forge/teamwork-graph 5.4 types (DocumentObject) and the connector tutorial.

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function recordText(r) {
  const a = r.attribution;
  const lines = [
    `${r.key} (${r.style}, buyer ${r.buyer}). Agreed ex-factory ${r.plannedExFactory}; forecast ${r.forecastExFactory} as of ${r.asOf}.`,
    r.slipDays > 0
      ? `${plural(r.slipDays, 'day')} late: ${a.buyerDays} the buyer's, ${a.factoryDays} the factory's` +
        (a.sharedDays > 0 ? `, ${a.sharedDays} shared (either or both sides keeping to time would have saved them).` : '.')
      : 'On the agreed date so far.',
  ];
  for (const m of r.milestones) {
    const over = m.excess.factory + m.excess.buyer;
    if (!over && m.status !== 'in-progress') continue;
    const record = m.pieces.map((p) => `${p.party} ${p.from} to ${p.to}${p.open ? ' (open)' : ''}`).join('; ');
    lines.push(`${m.name}: ${m.status}${over ? `, over by ${[m.excess.buyer ? `buyer ${m.excess.buyer}` : '', m.excess.factory ? `factory ${m.excess.factory}` : ''].filter(Boolean).join(' and ')}` : ''}` +
      `${m.critical ? ', drives the ship date' : ''}. Record: ${record || 'not started'}.`);
  }
  for (const x of r.revisions || []) lines.push(`New ex-factory date ${x.to} (was ${x.from}) agreed by ${x.agreedBy} on ${x.on}; ${x.buyerDays} buyer's, ${x.factoryDays} factory's and ${x.sharedDays} shared days settled.`);
  for (const al of r.alerts.filter((x) => x.severity === 'act-now')) lines.push(`Act now: ${al.message}`);
  lines.push('Whose Days record for agreeing a new date early; not a legal finding.');
  return lines.join('\n');
}

/**
 * @param {any} r       analyzeOrder result
 * @param {any} order   the order as read from Jira (needs issueKey)
 * @param {{ siteUrl: string, now?: Date, sequence?: number }} opts  sequence must grow on every update
 * @returns {import('@forge/teamwork-graph').types.DocumentObject}
 */
export function delayRecordObject(r, order, { siteUrl, now = new Date(), sequence = now.getTime() }) {
  if (!order.issueKey) throw new Error(`${r.key}: only orders stored in Jira are published`);
  const a = r.attribution;
  return {
    schemaVersion: '1.0',
    id: `whose-days-${order.issueKey}`,
    updateSequenceNumber: sequence,
    displayName: `${r.key} delay record: ${r.slipDays > 0 ? `${a.buyerDays} buyer's days, ${a.factoryDays} factory's days${a.sharedDays ? `, ${a.sharedDays} shared` : ''}` : 'on track'}`,
    description: `Whose days was the delay on ${r.key} (${r.style})?`,
    url: `${String(siteUrl).replace(/\/$/, '')}/browse/${order.issueKey}`,
    createdAt: new Date(`${order.start}T00:00:00Z`).toISOString(),
    lastUpdatedAt: now.toISOString(),
    // Visible to people in this Atlassian workspace (the same people who can open the Jira site).
    permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }],
    associations: { lastUpdatedAt: now.toISOString(), set: [{ associationType: 'issueIdOrKeys', values: [order.issueKey] }] },
    'atlassian:document': {
      type: { category: 'DOCUMENT', mimeType: 'text/plain' },
      content: { mimeType: 'text/plain', text: recordText(r) },
      labels: ['whose-days', r.status],
    },
  };
}
