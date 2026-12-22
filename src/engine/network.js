// Time & Action network: milestones with dependencies, scheduled by a forward pass
// (earliest start/finish) and a backward pass from a deadline (latest finish, float).
//
// All days here are integers (days since 1970-01-01, see dates.js).

/**
 * Order milestones so every milestone comes after the ones it depends on.
 * Throws on unknown dependencies and on cycles, naming the milestones involved.
 */
export function topoSort(milestones) {
  const byKey = new Map(milestones.map((m) => [m.key, m]));
  for (const m of milestones) {
    for (const d of m.dependsOn || []) {
      if (!byKey.has(d)) throw new Error(`Milestone ${m.key} depends on unknown milestone ${d}`);
    }
  }
  const state = new Map(); // key -> 'visiting' | 'done'
  const out = [];
  const visit = (key, path) => {
    const s = state.get(key);
    if (s === 'done') return;
    if (s === 'visiting') throw new Error(`Dependency cycle: ${[...path, key].join(' -> ')}`);
    state.set(key, 'visiting');
    for (const d of byKey.get(key).dependsOn || []) visit(d, [...path, key]);
    state.set(key, 'done');
    out.push(byKey.get(key));
  };
  for (const m of milestones) visit(m.key, []);
  return out;
}

/**
 * Forward pass.
 * @param milestones array of { key, dependsOn }
 * @param startDay the order's start day (roots start here)
 * @param durationOf (milestone, earliestStart) => { duration, start? }
 *        A milestone may report its own start (e.g. when it actually began late);
 *        it can never start before its predecessors finish.
 * @returns Map key -> { start, finish, duration }
 */
export function forwardPass(milestones, startDay, durationOf) {
  const sched = new Map();
  for (const m of topoSort(milestones)) {
    const deps = m.dependsOn || [];
    const earliest = deps.length ? Math.max(...deps.map((d) => sched.get(d).finish)) : startDay;
    const { duration, start } = durationOf(m, earliest);
    const s = start === undefined ? earliest : Math.max(earliest, start);
    sched.set(m.key, { start: s, finish: s + Math.max(0, duration), duration: Math.max(0, duration) });
  }
  return sched;
}

/**
 * Backward pass from a deadline (latest allowed finish of the terminal milestones).
 * Returns Map key -> latestFinish. Float = latestFinish - finish (negative = will miss).
 */
export function backwardPass(milestones, sched, deadlineDay) {
  const successors = new Map(milestones.map((m) => [m.key, []]));
  for (const m of milestones) for (const d of m.dependsOn || []) successors.get(d).push(m.key);
  const latest = new Map();
  const order = topoSort(milestones).reverse();
  for (const m of order) {
    const succ = successors.get(m.key);
    if (!succ.length) {
      latest.set(m.key, deadlineDay);
    } else {
      latest.set(
        m.key,
        Math.min(...succ.map((s) => latest.get(s) - sched.get(s).duration)),
      );
    }
  }
  return latest;
}

/** Terminal milestone: the one flagged terminal, else the one finishing last. */
export function terminalKey(milestones, sched) {
  const flagged = milestones.find((m) => m.terminal);
  if (flagged) return flagged.key;
  let best = null;
  for (const m of milestones) {
    if (!best || sched.get(m.key).finish > sched.get(best).finish) best = m.key;
  }
  return best;
}

/**
 * Critical path in a schedule: walk back from the terminal milestone, always taking the
 * predecessor whose finish drives this milestone's start.
 */
export function criticalPath(milestones, sched, endKey) {
  const byKey = new Map(milestones.map((m) => [m.key, m]));
  const path = [];
  let cur = endKey;
  while (cur) {
    path.push(cur);
    const m = byKey.get(cur);
    const deps = m.dependsOn || [];
    if (!deps.length) break;
    const start = sched.get(cur).start;
    // Predecessor that finished last; if the milestone started later than all of them
    // (it began late on its own), the chain still continues through the latest one.
    let driver = deps[0];
    for (const d of deps) if (sched.get(d).finish > sched.get(driver).finish) driver = d;
    cur = driver;
    if (sched.get(driver).finish > start) break; // defensive; cannot happen with forwardPass
  }
  return path.reverse();
}
