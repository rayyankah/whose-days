// "Add your own order": checks the form and turns it into an order with its T&A steps.
// Pure (tested); used by the page for instant messages and by the backend before it writes.

import { toDay, toIso } from '../engine/dates.js';
import { forwardPass, terminalKey } from '../engine/network.js';
import { TNA_TEMPLATE } from '../sample/season.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STEP_DAYS = 120;

const defaultDays = (m) => m.plan[m.owner];

/** The steps with who acts and the usual days, for the form. */
export const PLAN_STEPS = TNA_TEMPLATE.map((m) => ({ key: m.key, name: m.name, owner: m.owner, days: defaultDays(m) }));

const daysFor = (m, stepDays) => {
  const v = stepDays && stepDays[m.key];
  return v === undefined || v === '' || v === null ? defaultDays(m) : Number(v);
};

/** Length of the plan in days (its critical path), or null while a step's days are not usable. */
export function planLength(stepDays = {}) {
  if (TNA_TEMPLATE.some((m) => badDays(daysFor(m, stepDays)))) return null;
  const sched = forwardPass(TNA_TEMPLATE, 0, (m) => ({ duration: daysFor(m, stepDays) }));
  return sched.get(terminalKey(TNA_TEMPLATE, sched)).finish;
}

const badDays = (n) => !Number.isInteger(n) || n < 1 || n > MAX_STEP_DAYS;
const isDate = (s) => ISO.test(s || '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && toIso(toDay(s)) === s;
const text = (v, max) => String(v === undefined || v === null ? '' : v).trim().slice(0, max);

/** Earliest ex-factory date this plan can be agreed for. */
export function earliestExFactory(start, stepDays) {
  const length = planLength(stepDays);
  return isDate(start) && length !== null ? toIso(toDay(start) + length) : null;
}

/**
 * @param input { po, buyer, contact?, style, quantity, kgPerPiece?, start, plannedExFactory, stepDays? }
 * @param today ISO date at the factory
 * @returns { order, errors } errors is a list of sentences for the user; order is null if there are any
 */
export function buildNewOrder(input = {}, today) {
  const errors = [];
  const po = text(input.po, 40).toUpperCase();
  const buyer = text(input.buyer, 80);
  const style = text(input.style, 80);
  const contact = text(input.contact, 80);
  const quantity = Number(input.quantity);
  const kg = input.kgPerPiece === undefined || input.kgPerPiece === '' ? null : Number(input.kgPerPiece);
  const stepDays = input.stepDays || {};

  if (!po) errors.push('Enter the order number.');
  if (!buyer) errors.push('Enter the buyer.');
  if (!style) errors.push('Enter the style.');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000000) errors.push('Enter the number of pieces as a whole number.');
  if (kg !== null && !(kg > 0 && kg <= 20)) errors.push('Enter the weight per piece in kg, for example 0.25, or leave it empty.');
  for (const m of TNA_TEMPLATE) {
    if (badDays(daysFor(m, stepDays))) errors.push(`${m.name}: enter whole days from 1 to ${MAX_STEP_DAYS}.`);
  }
  if (!isDate(input.start)) errors.push('Choose the start date.');
  else if (input.start < today) errors.push('Start today or later. Jira cannot backdate its history, so earlier days would be counted wrongly.');
  const earliest = earliestExFactory(input.start, stepDays);
  if (!isDate(input.plannedExFactory)) errors.push('Choose the agreed ex-factory date.');
  else if (earliest && input.plannedExFactory < earliest) {
    errors.push(`These steps need ${planLength(stepDays)} days, so the ex-factory date cannot be before ${earliest}. Choose a later date or shorten a step.`);
  }
  if (errors.length) return { order: null, errors };

  return {
    errors,
    order: {
      key: po, buyer, style, quantity,
      ...(contact ? { contact } : {}),
      ...(kg !== null ? { kgPerPiece: kg } : {}),
      start: input.start,
      plannedExFactory: input.plannedExFactory,
      milestones: TNA_TEMPLATE.map((m) => ({
        key: m.key, name: m.name, owner: m.owner, dependsOn: [...m.dependsOn],
        plan: { [m.owner]: daysFor(m, stepDays) },
        ...(m.terminal ? { terminal: true } : {}),
      })),
    },
  };
}
