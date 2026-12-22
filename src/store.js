// Where the season comes from.
// Default: the sample season, rebuilt for today's date on every call (never stale for judges).
// Settings `source: 'jira'` + `projectKey`: real orders from Jira work items (src/jira/read.js).
// If reading Jira fails, the error is shown, not hidden.

import { kvs } from '@forge/kvs';
import { buildSampleSeason, SAMPLE_FACTORY } from './sample/season.js';
import { readOrdersFromJira } from './jira/read.js';
import { requireProjectPermission } from './jira/access.js';
import { factoryToday } from './jira/time.js';
import { DEFAULT_USD_PER_KG } from './engine/freight.js';

const SETTINGS_KEY = 'settings';
const DEFAULTS = { factoryName: '', source: 'sample', projectKey: '', usdPerKg: DEFAULT_USD_PER_KG };

export async function loadSettings() {
  return { ...DEFAULTS, ...((await kvs.get(SETTINGS_KEY)) || {}) };
}

export async function saveSettings(settings) {
  await kvs.set(SETTINGS_KEY, { ...(await loadSettings()), ...settings });
}

/** forUser: true (default) checks that the person asking may see the project; false only for the daily check. */
export async function loadSeason({ forUser = true } = {}) {
  const today = factoryToday();
  const settings = await loadSettings();
  if (settings.source === 'jira' && settings.projectKey) {
    const [orders] = await Promise.all([
      readOrdersFromJira(settings.projectKey),
      forUser ? requireProjectPermission(settings.projectKey, 'BROWSE_PROJECTS') : null,
    ]);
    const factory = settings.factoryName || (orders.some((o) => o.sample) ? SAMPLE_FACTORY : settings.projectKey);
    return { asOf: today, factory, orders };
  }
  return buildSampleSeason(today);
}
