// Daily check: which act-now alerts are new since the last run, and the Jira comment for each.
// Pure (tested). Posting happens in src/index.js (dailyCheck) for orders read from Jira.

export const alertId = (orderKey, a) => `${orderKey}:${a.milestone}:${a.type}`;

/**
 * @param results  analyzeSeason(...).orders
 * @param orders   the season orders (same order), for issueKey
 * @param sent     ids already notified (array)
 * @returns { notify: [{ id, issueKey, orderKey, alert }], active: [ids of act-now alerts still open] }
 */
export function newActNowAlerts(results, orders, sent = []) {
  const done = new Set(sent);
  const notify = [];
  const active = [];
  results.forEach((r, i) => {
    for (const a of r.alerts) {
      if (a.severity !== 'act-now') continue;
      const id = alertId(r.key, a);
      active.push(id);
      if (!done.has(id) && orders[i] && orders[i].issueKey) notify.push({ id, issueKey: orders[i].issueKey, orderKey: r.key, alert: a });
    }
  });
  return { notify, active };
}

/** Atlassian Document Format body for the comment on the order work item. */
export function alertCommentAdf(orderKey, alert) {
  const p = (content) => ({ type: 'paragraph', content });
  const t = (text, marks) => (marks ? { type: 'text', text, marks } : { type: 'text', text });
  return {
    type: 'doc',
    version: 1,
    content: [
      p([t(`Whose Days, act now (${orderKey}): `, [{ type: 'strong' }]), t(alert.message)]),
      p([t(alert.type === 'buyer-overdue'
        ? 'Open the Whose Days project page for the dated record and a draft revised-date request.'
        : 'This one is on our side: open the Whose Days project page to see the recovery needed.')]),
    ],
  };
}
