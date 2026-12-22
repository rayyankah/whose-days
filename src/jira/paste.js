// "Paste orders from Excel": rows copied from a sheet (tab-separated) or CSV become orders.
// Pure (tested). Every row goes through the same checks as the form.

import { buildNewOrder, earliestExFactory } from './newOrder.js';

export const PASTE_COLUMNS = ['Order', 'Buyer', 'Style', 'Pieces', 'Start', 'Ex-factory', 'Kg per piece', 'Contact'];
export const MAX_ROWS = 30;
const FIELDS = ['po', 'buyer', 'style', 'quantity', 'start', 'plannedExFactory', 'kgPerPiece', 'contact'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NAMES = {
  po: /^(order|po|order (no|number)\.?|po (no|number)\.?)$/, buyer: /^(buyer|customer)$/, style: /^(style|item|description)$/,
  quantity: /^(pieces|pcs|qty|quantity)$/, start: /^start( date)?$/, plannedExFactory: /^ex[- ]?(factory|fty)( date)?$/,
  kgPerPiece: /^(kg|kg per piece|kg\/pc|weight)$/, contact: /^contact( name)?$/,
};

/** 2027-03-14 or 14 Mar 2027 / 14-Mar-27. Anything else (03/04/2027 could be two dates) is refused. */
export function readDate(text) {
  const s = String(text || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[A-Za-z]*[ -](\d{4}|\d{2})$/);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
  if (!month) return null;
  return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

function cells(line, sep) {
  if (sep === '\t') return line.split('\t').map((c) => c.trim());
  const out = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') out[out.length - 1] += line[++i];
      else quoted = !quoted;
    } else if (c === ',' && !quoted) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((c) => c.trim());
}

/**
 * @param text   what was pasted
 * @param today  ISO date at the factory
 * @returns { rows: [{ line, key, input, errors }], error }  a row can be added when errors is empty
 */
export function readPastedOrders(text, today) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { rows: [], error: 'Paste at least one row.' };
  const sep = lines[0].includes('\t') ? '\t' : ',';
  const first = cells(lines[0], sep).map((c) => c.toLowerCase());
  const named = first.map((c) => FIELDS.find((k) => NAMES[k].test(c)) || null);
  const hasHeader = named.filter(Boolean).length >= 3;
  const fields = hasHeader ? named : FIELDS;
  const body = hasHeader ? lines.slice(1) : lines;
  if (!body.length) return { rows: [], error: 'Only the heading row was pasted. Add the orders under it.' };
  if (body.length > MAX_ROWS) return { rows: [], error: `Paste at most ${MAX_ROWS} orders at a time (this is ${body.length}).` };

  const seen = new Set();
  const rows = body.map((l, i) => {
    const input = {};
    cells(l, sep).forEach((c, j) => { if (fields[j] && c !== '') input[fields[j]] = c; });
    const errors = [];
    if (input.quantity) input.quantity = input.quantity.replace(/[, ]/g, '');
    for (const [k, label] of [['start', 'start date'], ['plannedExFactory', 'ex-factory date']]) {
      if (input[k] === undefined) continue;
      const iso = readDate(input[k]);
      if (!iso) errors.push(`Write the ${label} like 14 Mar 2027 ("${input[k]}" could be read two ways).`);
      input[k] = iso || undefined;
    }
    if (input.start === undefined && !errors.length) input.start = today;
    if (input.plannedExFactory === undefined && !errors.length) input.plannedExFactory = earliestExFactory(input.start) || undefined;
    if (!errors.length) errors.push(...buildNewOrder(input, today).errors);
    const key = String(input.po || '').trim().toUpperCase();
    if (key && seen.has(key)) errors.push(`${key} is in the paste twice.`);
    seen.add(key);
    return { line: i + 1 + (hasHeader ? 1 : 0), key, input, errors };
  });
  return { rows, error: null };
}
