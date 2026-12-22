// Browser demo: the app's own engine on the sample season, with what-if sliders. No build step.
import { buildSampleSeason } from '../src/sample/season.js';
import { analyzeSeason, draftRevisedDateRequest, freightIfFlown, buyerRecord, ifBuyerAnswers } from '../src/engine/index.js';
import { factoryToday } from '../src/jira/time.js';

const $ = (id) => document.getElementById(id);
const COLORS = { factory: ['var(--blue2)', 'var(--blue)'], buyer: ['var(--orange2)', 'var(--orange)'] };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
const usd = (n) => `US$${Math.round(n).toLocaleString('en-US')}`;

const today = factoryToday();
const took = {}; // what-if days: { order: { step: days } }
let selected = 'PO-4521';

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
const block = (width, color, title) => {
  const i = el('i', { title: title || '' });
  i.style.cssText = `flex:${width} 1 0;background:${color}`;
  return i;
};

function run() {
  const season = buildSampleSeason(today, took);
  const results = analyzeSeason(season.orders, today).orders;
  return { season, results };
}

function drawOrders(results) {
  $('orders').replaceChildren(...results.map((r) => {
    const a = r.attribution;
    const late = Math.max(0, r.slipDays);
    const bar = el('div', { className: 'bar' });
    if (a.buyerDays) bar.append(block(a.buyerDays, 'var(--orange)'));
    if (a.sharedDays) bar.append(block(a.sharedDays, 'var(--grey)'));
    if (a.factoryDays) bar.append(block(a.factoryDays, 'var(--blue)'));
    bar.style.width = `${Math.min(100, late * 5)}%`;
    const ask = r.alerts.some((x) => x.severity === 'act-now' && x.type === 'buyer-overdue');
    const b = el('button', { type: 'button' }, el('b', {}, r.key), el('span', {}, late ? `${days(late)} late` : 'on time'), bar);
    if (ask) b.append(el('span', { className: 'ask' }, 'Ask the buyer today'));
    b.dataset.key = r.key;
    b.setAttribute('aria-pressed', String(r.key === selected));
    b.onclick = () => { selected = r.key; draw(true); $('orders').querySelector(`[data-key="${r.key}"]`).focus(); };
    return b;
  }));
}

function splitLine(className, r) {
  const a = r.attribution;
  const p = el('p', { className });
  if (r.slipDays <= 0) p.append('On the agreed date.');
  else {
    p.append(`${days(r.slipDays)} late: `, el('span', { className: 'b' }, `${a.buyerDays} the buyer's`), ', ', el('span', { className: 'f' }, `${a.factoryDays} the factory's`));
    p.append(a.sharedDays ? `, ${a.sharedDays} shared.` : '.');
  }
  return p;
}

function drawDetail(r, order) {
  const box = $('detail');
  box.replaceChildren(
    el('h2', {}, `${r.key} · ${r.style}`),
    el('p', { className: 'mute' }, `${r.buyer} · ${r.quantity.toLocaleString('en-US')} pcs · agreed ex-factory ${fmt(r.plannedExFactory)} · forecast ${fmt(r.forecastExFactory)}`),
  );
  const split = splitLine('split', r);
  const strip = el('div', { className: 'strip', role: 'img' });
  strip.setAttribute('aria-label', r.strip.map((s) => `${s.name}, ${s.party}, ${days(s.days)}${s.over ? ' over' : ''}`).join('; '));
  for (const s of r.strip) strip.append(block(s.days, COLORS[s.party][s.over ? 1 : 0], `${s.name}: ${days(s.days)} ${s.party}${s.over ? ', past the agreed time' : ''}`));
  box.append(split, strip, el('p', { className: 'mute' }, 'The steps that set the ship date, in order. Blue is the factory, orange is the buyer, dark is past the agreed time.'));
  for (const al of r.alerts.filter((x) => x.severity === 'act-now')) box.append(el('p', { className: 'alert' }, al.message));
  const waiting = ifBuyerAnswers(order, r);
  if (waiting) {
    const rows = waiting.options.map((o) => el('tr', {}, el('td', {}, o.waitDays ? `in ${days(o.waitDays)}` : 'today'), el('td', {}, fmt(o.forecastExFactory)), el('td', {}, days(o.slipDays))));
    box.append(el('table', {}, el('caption', {}, `${waiting.step}: what waiting does`),
      el('tr', {}, el('th', {}, 'If the buyer answers'), el('th', {}, 'It ships'), el('th', {}, 'Late by')), ...rows));
  }
  const fly = freightIfFlown(r, order);
  if (fly) {
    const parts = [[fly.buyerUsd, "the buyer's days"], [fly.factoryUsd, "the factory's days"], [fly.sharedUsd, 'shared days']]
      .filter(([v]) => v > 0).map(([v, label]) => `${usd(v)} on ${label}`).join(', ');
    box.append(el('p', {}, `If it has to fly: about ${usd(fly.totalUsd)} (${parts}).`));
  }
}

function drawBuyers(season, results) {
  const rows = buyerRecord(results, results.map((r, i) => freightIfFlown(r, season.orders[i])));
  $('buyers').replaceChildren(
    el('tr', {}, ...['Buyer', 'Approvals on time', 'Slowest approval', "Late days that were the buyer's", 'That were the factory\'s'].map((h) => el('th', {}, h))),
    ...rows.map((b) => el('tr', {}, el('td', {}, b.buyer), el('td', {}, `${b.onTime} of ${b.approvals}`),
      el('td', {}, b.slowest ? `${b.slowest.order} ${b.slowest.step}: ${b.slowest.days} days against ${b.slowest.agreed}` : '-'),
      el('td', {}, String(b.lateDays)), el('td', {}, String(b.factoryDays)))),
  );
}

function drawSteps(r, order) {
  const started = new Set(order.milestones.filter((m) => m.segments).map((m) => m.key));
  $('steps').replaceChildren(...r.milestones.filter((m) => started.has(m.key)).map((m) => {
    const agreed = m.plan[m.owner];
    const now = m.elapsed.buyer + m.elapsed.factory;
    const out = el('output', {}, `${now} of ${days(agreed)}`);
    const input = el('input', { type: 'range', min: '1', max: String(Math.max(30, agreed + 10)), value: String(now) });
    input.setAttribute('aria-label', `Days for ${m.name}`);
    input.oninput = () => {
      took[r.key] = { ...took[r.key], [m.key]: Number(input.value) };
      out.textContent = `${input.value} of ${days(agreed)}`;
      draw(false);
    };
    return el('div', { className: `step ${m.owner}` }, el('div', {}, m.name, el('small', {}, m.status === 'in-progress' ? `${m.owner}, in progress` : m.owner)), input, out);
  }));
}

function draw(steps) {
  const { season, results } = run();
  const i = results.findIndex((r) => r.key === selected);
  drawOrders(results);
  drawBuyers(season, results);
  drawDetail(results[i], season.orders[i]);
  $('now').replaceChildren(...splitLine('', results[i]).childNodes);
  if (steps) drawSteps(results[i], season.orders[i]);
  const d = draftRevisedDateRequest(results[i], { factoryName: season.factory, contactName: season.orders[i].contact });
  $('draft').textContent = d.canSend ? `Subject: ${d.subject}\n\n${d.body}`
    : results[i].slipDays > 0 ? "Nothing to ask the buyer. The days on this order are the factory's own, so no request is drafted."
      : 'Nothing to ask. This order is on its agreed date.';
}

$('reset').onclick = () => { delete took[selected]; draw(true); };
draw(true);
