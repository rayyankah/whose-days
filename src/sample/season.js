// Sample season for demos and for judges: six invented export orders from one invented
// knitwear factory. All names are fictional. Dates are generated relative to "today" so
// the demo always looks current.
//
// Each order is a script of what actually happened per milestone; the builder lays the
// script on the Time & Action template, then shifts it so the order's anchor (the step
// in progress, or the shipping day) lands on the right day before today.

import { toDay, toIso } from '../engine/dates.js';
import { topoSort } from '../engine/network.js';

// Time & Action template (calendar days). Agreed times per step and who must act.
export const TNA_TEMPLATE = [
  { key: 'LD-SUB', name: 'Lab dip submission', owner: 'factory', dependsOn: [], plan: { factory: 7 } },
  { key: 'LD-APP', name: 'Lab dip approval', owner: 'buyer', dependsOn: ['LD-SUB'], plan: { buyer: 5 } },
  { key: 'FIT-SUB', name: 'Fit sample submission', owner: 'factory', dependsOn: [], plan: { factory: 10 } },
  { key: 'FIT-APP', name: 'Fit sample approval', owner: 'buyer', dependsOn: ['FIT-SUB'], plan: { buyer: 5 } },
  { key: 'TRIM', name: 'Trims in-house', owner: 'factory', dependsOn: [], plan: { factory: 20 } },
  { key: 'FAB', name: 'Bulk fabric in-house', owner: 'factory', dependsOn: ['LD-APP'], plan: { factory: 25 } },
  { key: 'PP-SUB', name: 'PP sample submission', owner: 'factory', dependsOn: ['FAB', 'TRIM', 'FIT-APP'], plan: { factory: 7 } },
  { key: 'PP-APP', name: 'PP sample approval', owner: 'buyer', dependsOn: ['PP-SUB'], plan: { buyer: 5 } },
  { key: 'CUT', name: 'Cutting', owner: 'factory', dependsOn: ['PP-APP'], plan: { factory: 3 } },
  { key: 'SEW', name: 'Sewing', owner: 'factory', dependsOn: ['CUT'], plan: { factory: 12 } },
  { key: 'FIN', name: 'Finishing and packing', owner: 'factory', dependsOn: ['SEW'], plan: { factory: 4 } },
  { key: 'INSP', name: 'Final inspection (buyer QC)', owner: 'buyer', dependsOn: ['FIN'], plan: { buyer: 2 } },
  { key: 'EXF', name: 'Ex-factory', owner: 'factory', dependsOn: ['INSP'], plan: { factory: 1 }, terminal: true },
];

export const SAMPLE_FACTORY = 'Sample Knit Ltd (fictional)';

export const TEMPLATE_DAYS = 71; // planned critical path of the template

const P = 'plan'; // step done exactly in its agreed time
const f = (d, note) => ({ p: 'factory', d, note });
const b = (d, note) => ({ p: 'buyer', d, note });
const open = (p, d, note) => ({ p, d, note, open: true });

// What happened, per order. Steps not listed have not started.
const ORDERS = [
  {
    key: 'PO-4521', buyer: 'Brightwater Apparel', contact: 'Ms Lena Hart', style: "Men's pique polo", quantity: 12000, kgPerPiece: 0.25,
    story: "Lab dips waited 12 days for approval against 5 agreed; the ship date has moved 9 days, 7 of them the buyer's.",
    script: {
      'LD-SUB': [f(8)], 'LD-APP': [b(12, 'Two reminders sent (day 5 and day 9)')],
      'FIT-SUB': P, 'FIT-APP': P, TRIM: P, FAB: P,
      'PP-SUB': [f(8)], 'PP-APP': P, CUT: P, SEW: [open('factory', 5)],
    },
  },
  {
    key: 'PO-4533', buyer: 'Corvid & Co', contact: 'Mr Tom Reyes', style: "Girls' fleece hoodie", quantity: 8000, kgPerPiece: 0.5,
    story: 'PP sample approval is overdue right now and on the critical path: ask for a revised date today.',
    script: {
      'LD-SUB': P, 'LD-APP': P, 'FIT-SUB': P, 'FIT-APP': P, TRIM: P, FAB: P, 'PP-SUB': P,
      'PP-APP': [open('buyer', 9, 'Sample delivered by courier; reminder sent day 6')],
    },
  },
  {
    key: 'PO-4540', buyer: 'Halden Stores', contact: 'Ms Ida Berg', style: 'Baby bodysuit 3-pack', quantity: 20000, kgPerPiece: 0.18,
    story: 'On track: every approval came within the agreed time.',
    script: { 'LD-SUB': P, 'LD-APP': P, 'FIT-SUB': P, 'FIT-APP': P, TRIM: P, FAB: [open('factory', 10)] },
  },
  {
    key: 'PO-4547', buyer: 'Brightwater Apparel', contact: 'Ms Lena Hart', style: "Women's denim jacket", quantity: 5000, kgPerPiece: 0.8,
    story: 'Our side: bulk fabric came 6 days late. Whose Days says so, and drafts nothing to the buyer.',
    script: {
      'LD-SUB': P, 'LD-APP': P, 'FIT-SUB': P, 'FIT-APP': P, TRIM: P,
      FAB: [f(31, 'Mill delayed dyeing')], 'PP-SUB': [open('factory', 3)],
    },
  },
  {
    key: 'PO-4552', buyer: 'Halden Stores', contact: 'Ms Ida Berg', style: "Boys' cargo shorts", quantity: 9000, kgPerPiece: 0.35,
    story: "The buyer changed the colour standard after lab dips were sent; the re-dye counts as the buyer's time.",
    script: {
      'LD-SUB': P,
      'LD-APP': [
        b(5, 'Buyer changed colour standard after submission'),
        b(6, 'Re-dye to the new standard (buyer change)'),
        b(2, 'Approved on second submission'),
      ],
      'FIT-SUB': P, 'FIT-APP': P, TRIM: P, FAB: P, 'PP-SUB': P, 'PP-APP': P, CUT: [open('factory', 1)],
    },
  },
  {
    key: 'PO-4560', buyer: 'Corvid & Co', contact: 'Mr Tom Reyes', style: "Men's crew-neck tee", quantity: 30000, kgPerPiece: 0.18,
    story: 'Shipped 3 days late; all 3 days were ours (sewing line rebalanced).',
    endsDaysAgo: 6,
    script: {
      'LD-SUB': P, 'LD-APP': P, 'FIT-SUB': P, 'FIT-APP': P, TRIM: P, FAB: P, 'PP-SUB': P, 'PP-APP': P,
      CUT: P, SEW: [f(15, 'Line rebalanced after absenteeism')], FIN: P, INSP: P, EXF: P,
    },
  },
];

function buildOrder(def, asOfDay, took = {}) {
  const rel = new Map(); // key -> { pieces, done }
  let anchor = null;
  for (const m of topoSort(TNA_TEMPLATE)) {
    const script = def.script[m.key];
    if (!script) continue;
    for (const d of m.dependsOn) {
      const r = rel.get(d);
      if (!r || r.done === undefined) throw new Error(`${def.key}: ${m.key} started before ${d} was done`);
    }
    const earliest = m.dependsOn.length ? Math.max(...m.dependsOn.map((d) => rel.get(d).done)) : 0;
    let steps = script === P ? [{ p: m.owner, d: m.plan.factory || m.plan.buyer || 0 }] : script;
    if (took[m.key] !== undefined) steps = [{ ...steps[steps.length - 1], p: m.owner, d: took[m.key], note: undefined }];
    let cur = earliest;
    const pieces = [];
    let done;
    for (const s of steps) {
      if (s.open) {
        pieces.push({ p: s.p, from: cur, note: s.note, open: true });
        anchor = cur + s.d;
        break;
      }
      pieces.push({ p: s.p, from: cur, to: cur + s.d, note: s.note });
      cur += s.d;
    }
    if (!pieces.some((x) => x.open)) done = cur;
    rel.set(m.key, { pieces, done });
  }
  if (anchor === null) {
    const end = rel.get('EXF');
    if (!end || end.done === undefined) throw new Error(`${def.key}: no step in progress and not shipped`);
    anchor = end.done + (def.endsDaysAgo || 0);
  }
  const shift = asOfDay - anchor;
  const iso = (d) => toIso(shift + d);

  const milestones = TNA_TEMPLATE.map((m) => {
    const r = rel.get(m.key);
    const out = {
      key: m.key, name: m.name, owner: m.owner, dependsOn: [...m.dependsOn], plan: { ...m.plan },
      ...(m.terminal ? { terminal: true } : {}),
    };
    if (r) {
      out.segments = r.pieces.map((x) => ({
        party: x.p, from: iso(x.from), ...(x.open ? {} : { to: iso(x.to) }), ...(x.note ? { note: x.note } : {}),
      }));
      if (r.done !== undefined) out.done = iso(r.done);
    }
    return out;
  });

  return {
    key: def.key, buyer: def.buyer, contact: def.contact, style: def.style, quantity: def.quantity, kgPerPiece: def.kgPerPiece,
    story: def.story, sample: true, start: iso(0), plannedExFactory: iso(TEMPLATE_DAYS), milestones,
  };
}

/**
 * Build the sample season as of a date (default today, UTC).
 * took: what-if days for the browser demo, e.g. { 'PO-4521': { 'LD-APP': 5 } }.
 */
export function buildSampleSeason(asOf = new Date().toISOString().slice(0, 10), took = {}) {
  const asOfDay = toDay(asOf);
  return { asOf, factory: SAMPLE_FACTORY, orders: ORDERS.map((o) => buildOrder(o, asOfDay, took[o.key])) };
}
