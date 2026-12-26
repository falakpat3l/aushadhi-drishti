// A country in numbers: health workers and beds (WHO), medicine trade, ports
// and logistics. Shown on every country's page, in World trade and in Compare.
import { loadJSON } from './data.js';
import { addCredit } from './credits.js';
import { esc } from './ui.js';

const n = (v, d = 0) => v.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const big = (v) => (v >= 1e9 ? `${n(v / 1e9, 2)} billion` : v >= 1e6 ? `${n(v / 1e6, 1)} million` : n(v));
const bn = (m) => (m >= 1e3 ? `$${n(m / 1e3, 1)}bn` : `$${n(m, 1)}m`);

// Every figure a country can have. good: is a higher number better for people?
export const FACTS = [
  { id: 'people', group: 'People', label: 'People', get: (c) => c.a?.people, fmt: big },
  { id: 'share_65', group: 'People', label: 'Aged 65 and over', get: (c) => c.a?.share_65, fmt: (v) => `${n(v, 1)}%` },
  { id: 'life', group: 'People', label: 'Life expectancy', get: (c) => c.a?.life?.[0], year: (c) => c.a?.life?.[1], fmt: (v) => `${n(v, 1)} years`, good: true },
  { id: 'per_10k', group: 'Access to care', label: 'Pharmacies on open maps, per 10,000', get: (c) => c.a?.per_10k, fmt: (v) => n(v, 2), good: true, floor: true },
  { id: 'pharmacists', group: 'Access to care', label: 'Pharmacists per 10,000', get: (c) => c.a?.pharmacists?.[0], year: (c) => c.a?.pharmacists?.[1], fmt: (v) => n(v, 1), good: true },
  { id: 'doctors', group: 'Access to care', label: 'Doctors per 10,000', get: (c) => c.a?.doctors?.[0], year: (c) => c.a?.doctors?.[1], fmt: (v) => n(v, 1), good: true },
  { id: 'nurses', group: 'Access to care', label: 'Nurses per 10,000', get: (c) => c.a?.nurses?.[0], year: (c) => c.a?.nurses?.[1], fmt: (v) => n(v, 1), good: true },
  { id: 'beds', group: 'Access to care', label: 'Hospital beds per 10,000', get: (c) => c.a?.beds?.[0], year: (c) => c.a?.beds?.[1], fmt: (v) => n(v, 1), good: true },
  { id: 'cover', group: 'Access to care', label: 'Health cover, 0 to 100', get: (c) => c.a?.cover?.[0], year: (c) => c.a?.cover?.[1], fmt: (v) => n(v), good: true },
  { id: 'spend', group: 'Money', label: 'Health spending a person', get: (c) => c.a?.spend?.[0], year: (c) => c.a?.spend?.[1], fmt: (v) => `$${n(v)}`, good: true },
  { id: 'own_pocket', group: 'Money', label: 'Paid from own pocket', get: (c) => c.a?.own_pocket?.[0], year: (c) => c.a?.own_pocket?.[1], fmt: (v) => `${n(v)}%`, good: false },
  { id: 'sold', group: 'Trade', label: 'Medicine sold abroad', get: (c) => c.m?.x.at(-1) || null, year: (c) => c.myear, fmt: bn },
  { id: 'bought', group: 'Trade', label: 'Medicine bought abroad', get: (c) => c.m?.m.at(-1) || null, year: (c) => c.myear, fmt: bn },
  { id: 'lpi', group: 'Trade', label: 'Logistics score, 1 to 5', get: (c) => c.b?.lpi?.[0], year: (c) => c.b?.lpi?.[1], fmt: (v) => v.toFixed(1), good: true },
  { id: 'boxes', group: 'Trade', label: 'Containers a year', get: (c) => c.b?.boxes?.[0], year: (c) => c.b?.boxes?.[1], fmt: big },
  { id: 'calls', group: 'Trade', label: 'Ships calling, 4 weeks', get: (c) => c.calls, fmt: (v) => n(v) },
];

let all = null;
// Everything known about every country: Map of three-letter code to its figures.
export function world() {
  all ||= (async () => {
    const quiet = (p) => p.catch(() => null);
    const meta = await quiet(loadJSON('trade/meta.json'));
    const part = (name) => (meta?.ready.includes(name) ? quiet(loadJSON(`trade/${name}.json`)) : null);
    const [atlas, meds, bank, ships] = await Promise.all([quiet(loadJSON('atlas.json')), part('medicines'), part('logistics'), part('shipping')]);
    const out = new Map();
    const at = (iso) => out.get(iso) || out.set(iso, { iso }).get(iso);
    for (const a of atlas?.countries || []) Object.assign(at(a.iso3), { a, name: a.name, code: a.code });
    for (const [iso, m] of Object.entries(meds?.countries || {})) Object.assign(at(iso), { m, myear: meds.years.at(-1) });
    for (const k of ['lpi', 'boxes', 'air']) for (const [iso, v] of Object.entries(bank?.measures[k] || {})) (at(iso).b ||= {})[k] = v;
    for (const [iso, v] of Object.entries(ships?.by_country || {})) [at(iso).calls] = v;
    return out;
  })();
  all.catch(() => (all = null));
  return all;
}

// 1 for the highest. Countries without a figure are left out.
export function placeOf(map, fact, iso) {
  const mine = fact.get(map.get(iso) || {});
  if (mine == null || fact.floor) return null; // mapped places are a floor: a rank would rank the mapping
  const vals = [...map.values()].map(fact.get).filter((v) => v != null);
  return [1 + vals.filter((v) => v > mine).length, vals.length];
}

export function factRows(map, iso, skip = []) {
  const c = map.get(iso);
  if (!c) return [];
  return FACTS.filter((f) => !skip.includes(f.id) && f.get(c) != null).map((f) => {
    const [at, of] = placeOf(map, f, iso) || [];
    return { f, value: f.fmt(f.get(c)), year: f.year?.(c), at, of };
  });
}

export const factTable = (rows) => {
  let group = '';
  return `<table class="kv facts">${rows.map(({ f, value, year, at, of }) => {
    const head = f.group !== group ? `<tr class="cap"><td colspan="3">${esc((group = f.group))}</td></tr>` : '';
    return `${head}<tr><td>${esc(f.label)}${year ? ` <small>${year}</small>` : ''}</td><td>${esc(value)}</td><td>${at ? `${at}<small>/${of}</small>` : ''}</td></tr>`;
  }).join('')}</table>`;
};

export async function fillProfile(host, iso, signal) {
  if (!host || !iso) return;
  const map = await world();
  if (signal?.aborted) return;
  const rows = factRows(map, iso);
  if (!rows.length) return;
  host.innerHTML = `<h3>Country profile</h3>${factTable(rows)}
    <p class="note">The last column is the place in the world, 1 for the highest number. WHO, WorldPop, Overture Maps, UN Comtrade, World Bank, IMF PortWatch.</p>
    <p class="acts"><button type="button" class="link" data-compare="${iso}">Compare with another country</button><button type="button" class="link" data-trade="${iso}">See it in World trade</button></p>`;
  addCredit('who', 'Health workers, beds, spending and life expectancy: <a href="https://www.who.int/data/gho" target="_blank" rel="noopener">World Health Organization</a>, Global Health Observatory, from the countries themselves');
}
