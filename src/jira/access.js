// The app reads Jira with its own access, so before showing a project's orders to a person (on
// the page, through Rovo or through an MCP client) check that this person may see that project.
// The daily check has no person behind it and skips this.

import api, { route } from '@forge/api';

const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;

/** @param {string} permission  a Jira permission key, e.g. 'BROWSE_PROJECTS' or 'CREATE_ISSUES' */
export async function requireProjectPermission(projectKey, permission) {
  if (!PROJECT_KEY.test(projectKey || '')) throw new Error(`bad project key ${projectKey}`);
  const res = await api.asUser().requestJira(
    route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=${permission}`,
    { headers: { Accept: 'application/json' } },
  );
  const data = res.ok ? await res.json() : null;
  const p = data && data.permissions && data.permissions[permission];
  if (!p || p.havePermission !== true) {
    const needs = { CREATE_ISSUES: 'create work items', EDIT_ISSUES: 'edit work items' }[permission];
    throw new Error(needs
      ? `You need permission to ${needs} in Jira project ${projectKey}.`
      : `You do not have access to the orders in Jira project ${projectKey}.`);
  }
}
