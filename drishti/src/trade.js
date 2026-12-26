// World trade: ships, medicine trade, company results and logistics on the
// same globe. Data comes from pipeline/trade.py (public/data/trade/).
// One dashboard: everything is on the globe at once, with the lists and charts
// around it (on phones, in one scroll). Every number says which period it is for.
import { fetchJSON, loadJSON } from './data.js';
import { mapColors, currentTheme, onThemeChange } from './theme.js';
import { classBreaks, classOf } from './layers/districts.js';
import { flyTo, globeView, isPhone } from './fly.js';
import { createFlow, lngLat, smooth } from './flow.js';
import { esc, kv } from './ui.js';
import { chart, spark } from './charts.js';
import { addCredit } from './credits.js';
import { COUNTRIES, goToCountry } from './countries.js';
import { icon } from './icons.js';
import { FACTS, factRows, factTable, world } from './profile.js';

export const TRADE = { code: 'trade', name: 'World trade', center: [20, 26] };
export const WIDE = '(min-width: 1240px) and (min-height: 620px)'; // room for the full board around the globe
// What can be on the globe. All of it is, until a button switches it off.
const LAYERS = [
  ['ships', 'Sea routes', 'trade', ['t-pass', 't-pass-name']],
  ['ports', 'Ports', 'pin', ['t-ports']],
  ['flows', 'Medicine flows', 'pill', ['t-flows', 't-gates']],
  ['firms', 'Companies', 'firm', ['t-firms', 't-firm-name']],
];
const COLORS = {
  light: { steps: ['#d5ebe5', '#a5d4c9', '#6cb7a8', '#2f9384', '#0a6357'], down: '#d4553d', flat: '#7f8b88', up: '#2f7fc1', flow: '#c26a12', arrive: '#0a6fb0', port: '#46605c', maker: '#0b8a78', seller: '#c26a12', mover: '#3f6fd0', ring: '#ffffff' },
  dark: { steps: ['#0d222c', '#103543', '#144d61', '#1a6d88', '#2b96b5'], down: '#ff5d4d', flat: '#8b97a3', up: '#4f9df0', flow: '#ffb347', arrive: '#8df5ff', port: '#a9c4d2', maker: '#1fae9a', seller: '#c9752a', mover: '#6b8df0', ring: '#070b12' },
};
const GROUPS = { maker: 'Medicine makers', seller: 'Distributors', mover: 'Shipping and delivery' };
// Ways to colour the countries. tile says which list on the board shows it.
const MEASURES = {
  x: { tile: 'meds', label: 'Medicine sold abroad', fmt: (v) => cash(v) },
  m: { tile: 'meds', label: 'Medicine bought abroad', fmt: (v) => cash(v) },
  lpi: { tile: 'bank', label: 'Logistics score, 1 to 5', fmt: (v) => v.toFixed(1), about: 'World Bank: customs, roads and ports, arriving on time' },
  boxes: { tile: 'bank', label: 'Containers through ports', fmt: (v) => big(v), about: '20 foot containers a year, World Bank' },
  air: { tile: 'bank', label: 'Air cargo, tonne-km', fmt: (v) => big(v * 1e6), about: 'Tonnes times kilometres a year, World Bank' },
  ...Object.fromEntries(FACTS.filter((f) => ['per_10k', 'pharmacists', 'doctors', 'nurses', 'beds', 'cover', 'spend', 'own_pocket', 'life', 'share_65'].includes(f.id)).map((f) => [f.id, { tile: 'care', label: f.label, fmt: f.fmt, about: f.id === 'per_10k' ? 'Pharmacies on record in open data, so a floor. Overture Maps, WorldPop' : f.id === 'share_65' ? 'WorldPop 2025' : 'The latest year each country has. World Health Organization', get: f.get }])),
  calls: { tile: 'bank', label: 'Ships calling, 4 weeks', fmt: (v) => v.toLocaleString('en-GB'), about: 'IMF PortWatch' },
};
const LANDMARKS = ['Malacca Strait', 'Dover Strait', 'Cape of Good Hope', 'Gibraltar Strait', 'Bab el-Mandeb Strait']; // named even when zoomed out
const JUMP = 'Take big yearly changes at ports with care: in some countries, India among them, the count jumped in April and May 2026, which may be better tracking and not more ships.';
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const trim = (x) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString('en-GB');
const big = (v) => (v >= 1e12 ? `${trim(v / 1e12)} trillion` : v >= 1e9 ? `${trim(v / 1e9)} billion` : v >= 1e6 ? `${trim(v / 1e6)} million` : v >= 1e4 ? `${trim(v / 1e3)}k` : Math.round(v).toLocaleString('en-GB'));
const money = (m) => (m == null ? 'n/a' : `${m < 0 ? 'minus ' : ''}$${big(Math.abs(m) * 1e6)}`); // from million dollars
const cash = (m) => (m == null ? 'n/a' : m >= 1e6 ? `$${trim(m / 1e6)}tn` : m >= 1e3 ? `$${trim(m / 1e3)}bn` : `$${trim(m)}m`); // the same, short, for lists
const own = (m, cur) => (m == null ? 'n/a' : cur === 'INR' ? `Rs ${Math.round(m / 10).toLocaleString('en-IN')} crore` : cur === 'USD' ? money(m) : `${m < 0 ? 'minus ' : ''}${cur} ${big(Math.abs(m) * 1e6)}`);
const date = (iso) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const month = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const quarter = (s, e) => {
  // A quarter can start a few days before or after the month does (52 week years).
  const near = (iso, d) => month(new Date(Date.parse(iso) + d * 864e5).toISOString());
  return `${near(s, 6).slice(0, 3)} to ${near(e, -6)}`;
};
const perDay = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-GB');
const moved = (c) => (c == null ? '' : `<span class="delta ${Math.abs(c) < 1 ? 'flat' : c > 0 ? 'up' : 'down'}"><i aria-hidden="true"></i><span class="sr-only">${c > 0 ? 'up' : 'down'} </span>${Math.abs(c) < 10 ? Math.abs(c).toFixed(1) : Math.round(Math.abs(c))}%</span>`);
const words = (c) => (c == null ? 'no figure a year ago' : Math.abs(c) < 1 ? 'about the same as a year ago' : `${c > 0 ? 'up' : 'down'} ${Math.round(Math.abs(c))}% in a year`);

// The shortest way round the globe between two places.
function arc([x1, y1], [x2, y2], n = 40) {
  const r = Math.PI / 180;
  const v = ([x, y]) => [Math.cos(y * r) * Math.cos(x * r), Math.cos(y * r) * Math.sin(x * r), Math.sin(y * r)];
  const a = v([x1, y1]), b = v([x2, y2]);
  const w = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) || 1e-6;
  const out = [];
  for (let i = 0; i <= n; i += 1) {
    const f = Math.sin((1 - i / n) * w) / Math.sin(w), g = Math.sin((i / n) * w) / Math.sin(w);
    const p = [0, 1, 2].map((k) => f * a[k] + g * b[k]);
    let x = Math.atan2(p[1], p[0]) / r;
    if (out.length) x += 360 * Math.round((out[out.length - 1][0] - x) / 360); // do not jump at the date line
    out.push([x, Math.asin(p[2]) / r]);
  }
  return out;
}
const fc = (features) => ({ type: 'FeatureCollection', features });
const point = (at, properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: at } });

export const tradeShapes = () => fetchJSON(`${import.meta.env.BASE_URL}basemap/world-trade.json`);

export async function startTrade(map, ui, start = {}) {
  const [shapes, meta, facts] = await Promise.all([tradeShapes(), loadJSON('trade/meta.json'), world()]);
  const care = [...facts.values()].some((c) => c.a);
  const [ships, meds, firms, bank, ways] = await Promise.all(['shipping', 'medicines', 'companies', 'logistics', 'routes'].map((n) => (meta.ready.includes(n) ? loadJSON(`trade/${n}.json`) : null)));
  const land = new Map(shapes.features.map((f) => [f.properties.id, { ...f.properties, n: f.id }]));
  const nameOf = (iso) => land.get(iso)?.name || iso;
  const nick = (iso) => ({ USA: 'US', GBR: 'UK', ARE: 'UAE' })[iso] || nameOf(iso); // for lists
  const passages = ships?.passages || [];
  const companies = firms?.companies || [];
  const ports = (ships?.ports || []).map(([name, iso, x, y, calls, ago, boxes, tankers, inn, out]) => ({ name, iso, at: [x, y], calls, ago, boxes, tankers, inn, out }));
  const year = meds?.years.at(-1);
  // The routes that say most: the biggest changes among busy ones, then the two famous canals.
  const telling = passages.filter((p) => Math.max(p.ships, p.ago || 0) >= 25 && p.change != null).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 3);
  telling.push(...passages.filter((p) => ['Suez Canal', 'Panama Canal'].includes(p.name) && !telling.includes(p)));
  let c = mapColors();
  let k = COLORS[currentTheme()];
  const on = { ships: true, ports: true, flows: true, firms: true };
  let measure = meds ? 'x' : 'lpi'; // what the countries are coloured by
  const shown = { meds: 'x', bank: 'lpi', care: 'pharmacists' }; // what each list compares
  let picked = null; // what the details card is about
  const el = (id) => document.getElementById(id);

  // ---------- map ----------
  const tone = (p) => ['case', ['==', ['get', p], null], k.flat, ['<', ['get', p], -10], k.down, ['>', ['get', p], 10], k.up, k.flat];
  const step = () => ['match', ['coalesce', ['feature-state', 'cls'], -1], 0, k.steps[0], 1, k.steps[1], 2, k.steps[2], 3, k.steps[3], 4, k.steps[4], c.neighbour];
  map.addSource('t-land', { type: 'geojson', data: shapes, tolerance: 0.4, maxzoom: 7 });
  map.addLayer({ id: 't-fill', type: 'fill', source: 't-land', paint: { 'fill-color': step() } });
  map.addLayer({ id: 't-line', type: 'line', source: 't-land', paint: { 'line-color': c.neighbourLine, 'line-width': 0.7 } });
  map.addLayer({ id: 't-focus', type: 'line', source: 't-land', paint: { 'line-color': c.focus, 'line-width': ['case', ['boolean', ['feature-state', 'on'], false], 2, 0] } });
  map.addSource('t-flows', { type: 'geojson', data: fc([]), tolerance: 0.2 });
  map.addLayer({ id: 't-flows', type: 'line', source: 't-flows', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['match', ['get', 'tint'], 1, k.arrive, k.flow], 'line-width': ['get', 'w'], 'line-opacity': ['get', 'o'] } });
  // Ports the medicine goes through: a ring as big as the trade.
  map.addSource('t-gates', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 't-gates', type: 'circle', source: 't-gates', paint: { 'circle-color': k.flow, 'circle-opacity': 0.12, 'circle-stroke-color': k.flow, 'circle-stroke-width': 1.2, 'circle-stroke-opacity': 0.8, 'circle-radius': ['+', 3, ['*', 10, ['sqrt', ['get', 'part']]]] } });
  map.addSource('t-ports', { type: 'geojson', data: fc(ports.map((p, i) => point(p.at, { i, calls: p.calls }))) });
  map.addLayer({ id: 't-ports', type: 'circle', source: 't-ports', paint: { 'circle-color': k.port, 'circle-opacity': 0.75, 'circle-stroke-color': k.ring, 'circle-stroke-width': 0.8, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, ['+', 1.2, ['*', 0.075, ['sqrt', ['get', 'calls']]]], 6, ['+', 3, ['*', 0.2, ['sqrt', ['get', 'calls']]]]] } });
  map.addSource('t-pass', { type: 'geojson', data: fc(passages.map((p, i) => point(p.at, { i, name: p.name, ships: p.ships, change: p.change, said: `${p.name}\n${perDay(p.ships)} a day`, lead: telling.includes(p) || (!isPhone() && LANDMARKS.includes(p.name)), rank: telling.includes(p) ? 0 : i + 1 }))) });
  map.addLayer({ id: 't-pass', type: 'circle', source: 't-pass', paint: { 'circle-color': tone('change'), 'circle-radius': ['+', 5, ['*', 0.62, ['sqrt', ['get', 'ships']]]], 'circle-opacity': 0.92, 'circle-stroke-color': k.ring, 'circle-stroke-width': 2 } });
  map.addSource('t-firms', { type: 'geojson', data: fc(companies.map((f, i) => point(f.at, { i, name: f.name, group: f.group, usd: f.usd || 0 }))) });
  map.addLayer({ id: 't-firms', type: 'circle', source: 't-firms', layout: { 'circle-sort-key': ['-', 0, ['get', 'usd']] }, paint: { 'circle-color': ['match', ['get', 'group'], 'maker', k.maker, 'seller', k.seller, k.mover], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, ['+', 2.5, ['*', 0.022, ['sqrt', ['get', 'usd']]]], 4, ['+', 4, ['*', 0.045, ['sqrt', ['get', 'usd']]]]], 'circle-opacity': 0.9, 'circle-stroke-color': k.ring, 'circle-stroke-width': 2 } });
  const text = () => ({ 'text-color': c.label, 'text-halo-color': c.labelHalo, 'text-halo-width': 1.6 });
  map.addSource('t-names', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 't-names', type: 'symbol', source: 't-names', layout: { 'text-field': ['get', 'name'], 'text-font': ['NotoSans-Medium'], 'text-size': 12, 'text-padding': 5, 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank'] }, paint: text() });
  map.addLayer({ id: 't-pass-name', type: 'symbol', source: 't-pass', filter: ['any', ['get', 'lead'], ['>=', ['zoom'], 2]], layout: { 'text-field': ['get', 'said'], 'text-font': ['NotoSans-Medium'], 'text-size': 11.5, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.15, 'text-justify': 'auto', 'text-padding': 6, 'symbol-sort-key': ['get', 'rank'] }, paint: text() });
  map.addLayer({ id: 't-firm-name', type: 'symbol', source: 't-firms', minzoom: 2.6, layout: { 'text-field': ['get', 'name'], 'text-font': ['NotoSans-Medium'], 'text-size': 11.5, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1, 'text-justify': 'auto', 'text-padding': 4, 'symbol-sort-key': ['-', 0, ['get', 'usd']] }, paint: text() });
  const vis = (id, on) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');

  // ---------- medicine on the move ----------
  // Every known flow with its likely way (pipeline/routes.py). Without that
  // file, the biggest flows are drawn straight from country to country.
  const gates = (ways?.ports || []).map(([name, x, y, out, inn]) => ({ name, at: [x, y], out, inn }));
  const trips = (ways ? ways.routes : (meds?.flows || []).map((f) => [...f, null, null, [], []]))
    .filter(([a, b]) => land.has(a) && land.has(b))
    .map(([a, b, v, p, q, via, steps]) => ({ a, b, v, via, id: `${a}-${b}`, from: gates[p] || null, into: gates[q] || null, steps }));
  function wayOf(t) {
    if (t.path) return t.path;
    if (!t.from) return (t.path = smooth(arc(land.get(t.a).at, land.get(t.b).at, 12)));
    const sea = [];
    for (const n of t.steps) sea.push(...(n > 0 ? ways.lines[n - 1] : [...ways.lines[-n - 1]].reverse()));
    return (t.path = smooth([land.get(t.a).at, t.from.at, ...sea, t.into.at, land.get(t.b).at]));
  }
  const flow = createFlow(map, 't-arrows');
  if (flow.layer) map.addLayer(flow.layer);
  let special = false; // showing one thing's flows, not the world's
  // list: trips. side: which of two colours a trip gets (0 leaving, 1 arriving); without it, it changes on the way.
  function flows(list, side = null) {
    const world = list === trips;
    const max = Math.max(1, ...list.map((t) => t.v));
    // All flows as faint lines, so shared sea lanes glow, with arrows on them; phones leave out the smallest.
    const lead = world && isPhone() ? list.slice(0, 120) : [...list];
    if (world) for (const t of list) if (t.a === 'IND' && !lead.includes(t)) lead.push(t);
    const tint = (t) => (side ? side(t) : null);
    const room = Math.min(210, 46 + 2.6 * list.length); // the more flows share the view, the further apart their arrows
    map.getSource('t-flows').setData(fc(list.map((t) => ({
      type: 'Feature', properties: { id: t.id, v: t.v, tint: tint(t) ?? 0, w: 0.7 + (world ? 3.2 : 4) * Math.sqrt(t.v / max), o: world ? 0.13 + 0.2 * Math.sqrt(t.v / max) : 0.42 }, geometry: { type: 'LineString', coordinates: lngLat(wayOf(t)) },
    }))));
    flow.set(lead.map((t) => ({ path: wayOf(t), value: t.v / max, tint: tint(t), many: list.length > 3, space: world ? 60 + 100 * (1 - Math.sqrt(t.v / max)) : room })));
    const sums = new Map();
    for (const t of list) for (const g of [t.from, t.into]) if (g) sums.set(g, (sums.get(g) || 0) + t.v);
    const top = Math.max(1, ...sums.values());
    map.getSource('t-gates').setData(fc([...sums].map(([g, v]) => point(g.at, { name: g.name, part: v / top }))));
    special = !world;
  }
  // Which way a trip goes through a passage: 0 for north or east, 1 for south or west.
  function heading(t, p) {
    const at = lngLat(wayOf(t));
    let best = 1e9, n = 1;
    at.forEach(([x, y], i) => {
      const dx = ((((x - p.at[0]) % 360) + 540) % 360) - 180;
      const d = dx * dx + (y - p.at[1]) ** 2;
      if (i && d < best) [best, n] = [d, i];
    });
    const [a, b] = [at[Math.max(0, n - 2)], at[Math.min(at.length - 1, n + 2)]];
    return [b[0] - a[0], b[1] - a[1]];
  }
  function twoWays(p) {
    const list = passing(p.id);
    const go = new Map(list.map((t) => [t, heading(t, p)]));
    const upright = [...go.values()].reduce((s, [x, y]) => s + Math.abs(y) - Math.abs(x), 0) > 0;
    const side = (t) => (go.get(t)[upright ? 1 : 0] > 0 ? 1 : 0);
    return { list, side, names: upright ? ['Southbound', 'Northbound'] : ['Westbound', 'Eastbound'] };
  }
  const redrawFlows = () => flows(trips);
  const passing = (id) => trips.filter((t) => t.via.includes(id));
  const using = (name) => trips.filter((t) => t.from?.name === name || t.into?.name === name);
  const worth = (list) => list.reduce((n, t) => n + t.v, 0);
  const about = (v) => `about ${cash(v)}`;
  const GUESS = 'The way is an estimate: the usual shortest one by land or sea. Trade figures do not say how much went by air, and costly medicine often does.';
  const tripRows = (list, n = 6) => `<ul class="rows">${list.slice(0, n).map((t) => `<li><button type="button" data-pick="flow:${t.id}"><span class="who">${esc(nick(t.a))} <span class="to">to</span> ${esc(nick(t.b))}</span><span class="num"><b>${esc(cash(t.v))}</b></span></button></li>`).join('')}</ul>`;
  // Colours the countries by a value and names the biggest. Returns the breaks for the key.
  function shade(value, names = 14) {
    const vals = new Map([...land.keys()].map((iso) => [iso, value ? value(iso) : null]));
    const breaks = classBreaks([...vals.values()]);
    for (const [iso, v] of vals) map.setFeatureState({ source: 't-land', id: land.get(iso).n }, { cls: v == null ? -1 : classOf(v, breaks) });
    const top = [...vals].filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]);
    map.getSource('t-names').setData(fc((value ? top.slice(0, names) : []).map(([iso], i) => point(land.get(iso).at, { name: nameOf(iso), rank: i }))));
    return { breaks, vals: [...vals.values()].filter((v) => v != null), top };
  }

  const valueOf = (m) => (MEASURES[m].get ? (iso) => MEASURES[m].get(facts.get(iso) || {}) ?? null : (iso) => (m === 'x' || m === 'm' ? meds?.countries[iso]?.[m].at(-1) || null : m === 'calls' ? ships?.by_country[iso]?.[0] ?? null : bank?.measures[m][iso]?.[0] ?? null));
  const ranked = (m) => [...land.keys()].map((iso) => [iso, valueOf(m)(iso)]).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]);
  const placeIn = (rows, iso) => 1 + rows.filter(([, v]) => v > (rows.find(([i]) => i === iso)?.[1] ?? Infinity)).length;

  // ---------- pieces of the board ----------
  const row = (kind, id, name, sub, mid, value, change) => `<li><button type="button" data-pick="${kind}:${esc(id)}"><span class="who">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${mid || ''}<span class="num"><b>${esc(value)}</b>${change || ''}</span></button></li>`;
  const list = (rows) => `<ul class="rows">${rows.join('')}</ul>`;
  const recent36 = (p) => Object.values(p.months).slice(-36);
  const passRow = (p) => row('passage', p.id, p.name, ways?.passages[p.id] >= 1000 ? `${cash(ways.passages[p.id])} medicine` : '', spark(recent36(p)), perDay(p.ships), moved(p.change));
  const firmRow = (f) => row('firm', f.id, f.name, nick(f.country), f.run.length > 2 ? spark(f.run.map((r) => r[1])) : '', f.usd == null ? own(f.sales, f.currency) : cash(f.usd), moved(f.change));
  const gone = (what) => `<p class="hint">${esc(what)} could not be read from its source this week. It is tried again every Monday.</p>`;
  const yearTicks = (pts) => Object.fromEntries(pts.map(([m], i) => [i, m]).filter(([, m]) => m.endsWith('-01') && Number(m.slice(0, 4)) % 2 === 0).map(([i, m]) => [i, m.slice(0, 4)]));
  const strain = (v) => (v > 1 ? 'well above normal' : v > 0.25 ? 'above normal' : v < -1 ? 'well below normal' : v < -0.25 ? 'below normal' : 'close to normal');
  const pct = (a, b) => (b ? (100 * (a - b)) / b : null);
  const sellers = ranked('x');
  const buyers = ranked('m');
  const rankOf = (iso, side) => placeIn(side === 'x' ? sellers : buyers, iso);
  const gauge = Object.entries(ships?.pressure || {});
  const india = meds?.countries.IND;

  // Growth in the last year, among the countries that reported both years.
  const both = Object.values(meds?.countries || {}).map((d) => d.x.slice(-2)).filter(([a, b]) => a > 0 && b > 0);
  const lastYear = pct(both.reduce((t, [, b]) => t + b, 0), both.reduce((t, [a]) => t + a, 0));

  // One line of the biggest numbers, over the globe.
  function headline() {
    const p = (n) => passages.find((q) => q.name === n);
    const tile = (label, value, change, pickId) => `<button type="button" ${pickId ? `data-pick="${pickId}"` : 'disabled'}><small>${esc(label)}</small><b>${esc(value)}</b>${change || ''}</button>`;
    const route = (n, label) => (p(n) ? tile(label, `${perDay(p(n).ships)} a day`, moved(p(n).change), `passage:${p(n).id}`) : '');
    return [
      route('Suez Canal', 'Suez'), route('Strait of Hormuz', 'Hormuz'), route('Panama Canal', 'Panama'),
      gauge.length ? tile('Supply strain', gauge.at(-1)[1].toFixed(2), `<span class="delta">${strain(gauge.at(-1)[1])}</span>`) : '',
      meds ? tile(`Medicine ${year}`, cash(meds.world.at(-1)), moved(lastYear)) : '',
      india ? tile('India sells', cash(india.x.at(-1)), moved(pct(india.x.at(-1), india.x.at(-2))), 'country:IND') : '',
    ].join('');
  }
  // What stands out, in plain words, worked out from the figures.
  function standouts() {
    const out = [];
    const say = (id, html) => out.push(`<li><button type="button" ${id ? `data-pick="${id}"` : 'disabled'}>${html}</button></li>`);
    const busy = passages.filter((p) => Math.max(p.ships, p.ago || 0) >= 25 && p.change != null).sort((a, b) => a.change - b.change);
    if (busy.length) {
      const [lo, hi] = [busy[0], busy.at(-1)];
      say(`passage:${lo.id}`, `<b>${esc(lo.name)}</b> is down ${Math.round(-lo.change)}%: ${perDay(lo.ships)} ships a day, from ${perDay(lo.ago)} a year ago`);
      say(`passage:${hi.id}`, `<b>${esc(hi.name)}</b> is up ${Math.round(hi.change)}%: ${perDay(hi.ships)} a day, from ${perDay(hi.ago)}`);
    }
    const f = companies.filter((x) => x.change != null).sort((a, b) => b.change - a.change);
    if (f.length) {
      say(`firm:${f[0].id}`, `<b>${esc(f[0].name)}</b> grew most: sales up ${Math.round(f[0].change)}% in a year`);
      if (f.at(-1).change < 0) say(`firm:${f.at(-1).id}`, `<b>${esc(f.at(-1).name)}</b> fell most: sales down ${Math.abs(f.at(-1).change).toFixed(1)}%`);
    }
    const lane = passages.map((p) => [p, ways?.passages[p.id] || 0]).sort((a, b) => b[1] - a[1])[0];
    if (lane?.[1]) say(`passage:${lane[0].id}`, `<b>${esc(lane[0].name)}</b> has the most medicine on its way through: ${about(lane[1])} a year (estimate)`);
    if (meds) say('', `<b>Medicine trade</b> is ${meds.growth >= 0 ? 'up' : 'down'} ${Math.round(Math.abs(meds.growth))}% since ${meds.years[0]}`);
    if (india) say('country:IND', `<b>India</b> is seller number ${rankOf('IND', 'x')} of medicine and buyer number ${rankOf('IND', 'm')}`);
    if (gauge.length) say('', `<b>Supply chain strain</b> is ${strain(gauge.at(-1)[1])} (${esc(month(`${gauge.at(-1)[0]}-01`))})`);
    return out.length ? `<ul class="news">${out.join('')}</ul>` : '';
  }
  // A ranked list of countries for one measure; India is always there.
  function compare(tile) {
    const m = shown[tile];
    const rows = ranked(m);
    const max = rows[0]?.[1] || 1;
    const top = rows.slice(0, 12);
    const ind = rows.find(([iso]) => iso === 'IND');
    if (ind && !top.includes(ind)) top.push(ind);
    const options = Object.entries(MEASURES).filter(([id, x]) => x.tile === tile && (id !== 'calls' || ships));
    return `<select data-measure="${tile}" aria-label="Compare countries by">${options.map(([id, x]) => `<option value="${id}" ${id === m ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select>
      <ol class="rank calm">${top.map(([iso, v]) => `<li value="${placeIn(rows, iso)}"><button type="button" data-n="${placeIn(rows, iso)}" data-pick="country:${iso}"><span class="who">${esc(nick(iso))}</span><b>${esc(MEASURES[m].fmt(v))}</b><i style="--v:${Math.max(1.5, (100 * v) / max).toFixed(1)}%"></i></button></li>`).join('')}</ol>
      <p class="note">${esc(tile === 'meds' ? `${year}, as each country reports it. UN Comtrade` : MEASURES[m].about)}</p>`;
  }
  const onMap = (tile) => `<button type="button" class="pinit" data-colour="${tile}">Colour map</button>`;
  // Every section of the board: [id, title, extra for the title, content]
  const SECTIONS = {
    news: ['What stands out', '', standouts],
    routes: ['Key sea routes', ships ? `ships a day, to ${date(ships.to)}` : '', () => (ships ? `${list([...telling, ...passages.filter((p) => !telling.includes(p))].map(passRow))}<p class="note">Average over four weeks, with the change in a year. The line shows three years. Counted from ships' own position signals; ships that switch them off are missed. IMF PortWatch</p>` : gone('Shipping'))],
    firms: ['Company results', companies.length ? quarter(companies[0].start, companies[0].end) : '', () => (companies.length ? `${Object.entries(GROUPS).map(([g, t]) => `<h4><i style="background:var(--${g})"></i>${t}</h4>${list(companies.filter((f) => f.group === g).map(firmRow))}`).join('')}<p class="note">Sales in the latest quarter and the change in a year. SEC filings and company reports. Not investment advice</p>` : gone('Company results'))],
    ports: ['Busiest ports', 'ships in 4 weeks', () => (ports.length ? `${list(ports.slice(0, 25).map((p) => row('port', p.name, p.name, nick(p.iso), '', p.calls.toLocaleString('en-GB'), moved(pct(p.calls, p.ago)))))}<p class="note">${JUMP}</p>` : gone('Ports'))],
    meds: ['Medicine trade', onMap('meds'), () => (meds ? compare('meds') : gone('Medicine trade'))],
    pairs: ['Medicine flows', String(year || ''), () => (meds ? `${tripRows(trips, 30)}<p class="note">Tap one to follow it. ${GUESS}</p>` : gone('Medicine trade'))],
    strain: ['Supply strain', gauge.length ? month(`${gauge.at(-1)[0]}-01`) : '', () => (gauge.length ? '<div class="chart" id="t-pressure"></div><p class="note">0 is normal; higher means more delay and cost. New York Fed</p>' : gone('Supply chain strain'))],
    care: ['Health care', onMap('care'), () => (care ? compare('care') : gone('Health figures'))],
    bank: ['Logistics', onMap('bank'), () => (bank ? compare('bank') : gone('Logistics'))],
  };
  // Where each one goes when there is room. Otherwise they all follow each other in the panel.
  const ZONES = { panel: ['news', 'strain', 'routes'], right: ['firms', 'ports'], bottom: ['care', 'meds', 'pairs', 'bank'] };
  const ORDER = ['news', 'routes', 'firms', 'care', 'meds', 'pairs', 'ports', 'strain', 'bank'];

  // ---------- details ----------
  function focus(iso) {
    for (const [id, p] of land) map.setFeatureState({ source: 't-land', id: p.n }, { on: id === iso });
  }
  const near = (at, zoom) => flyTo(map, { center: at, zoom: Math.max(zoom, Math.min(map.getZoom(), 4.5)) });
  const sum = (list, side, n) => worth(list.filter((t) => side(t) === n));
  const medicineHere = (list, verb, side, names) => (list.length ? `<h3>Medicine on its way</h3><p>${worth(list) >= 1 ? `<strong>${esc(about(worth(list)).replace(/^a/, 'A'))}</strong> a year ${verb}, in ${list.length} flow${list.length > 1 ? 's' : ''} between countries.` : ''}</p>${side ? `<p class="ways">${[0, 1].map((n) => `<span><i class="way ${n ? 'in' : 'out'}"></i>${names[n]} <b>${esc(cash(sum(list, side, n)))}</b></span>`).join('')}</p>` : ''}${tripRows(list, 5)}<p class="note">${GUESS}</p>` : '');
  const cards = {
    flow(id, fly) {
      const t = trips.find((x) => x.id === id);
      if (!t) return false;
      const back = trips.find((x) => x.id === `${t.b}-${t.a}`);
      flows([t]);
      if (fly) {
        const at = lngLat(wayOf(t));
        const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
        const wide = Math.max(Math.max(...xs) - Math.min(...xs), 1.6 * (Math.max(...ys) - Math.min(...ys)));
        near([(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2], Math.max(1.3, Math.min(4.6, 1.3 + Math.log2(115 / Math.max(wide, 1)))));
      }
      const share = (iso, side) => {
        const whole = meds?.countries[iso]?.[side].at(-1);
        return whole ? ` (${Math.round((100 * t.v) / whole)}% of all it ${side === 'x' ? 'sells' : 'buys'} abroad)` : '';
      };
      const stops = [nameOf(t.a), ...(t.from ? [`Port of ${t.from.name}`, ...t.via.map((i) => passages.find((p) => p.id === i)?.name).filter(Boolean), `Port of ${t.into.name}`] : []), nameOf(t.b)];
      ui.showDetail(`${nick(t.a)} to ${nick(t.b)}`, `
        <p><strong>${esc(money(t.v))}</strong> of medicine in ${year}.</p>
        ${kv([[`Out of ${nameOf(t.a)}`, `${esc(cash(t.v))}${share(t.a, 'x')}`], [`Into ${nameOf(t.b)}`, `${esc(cash(t.v))}${share(t.b, 'm')}`], ...(back ? [['The other way', cash(back.v)]] : [])])}
        <h3>Likely way</h3><ol class="stops">${stops.map((n) => `<li>${esc(n)}</li>`).join('')}</ol>
        <p class="note">${t.from ? GUESS : 'Neighbours on one landmass: drawn over land. Trade figures do not say how much went by road, rail or air.'} UN Comtrade; sea lanes from searoute.</p>
        <p class="acts">${[t.a, t.b].map((i) => `<button type="button" class="link" data-pick="country:${i}">All flows of ${esc(nameOf(i))}</button>`).join('')}</p>`);
      return true;
    },
    // A tap on a sea lane: everything that shares it.
    lane(ids) {
      const list = trips.filter((t) => ids.split(',').includes(t.id));
      if (!list.length) return false;
      flows(list);
      ui.showDetail('Medicine lane', medicineHere(list, 'shares this stretch'));
      return true;
    },
    passage(id, fly) {
      const p = passages.find((x) => x.id === id);
      if (!p) return false;
      if (fly) near(p.at, 3.2);
      const kinds = Object.entries({ container: 'Container ships', tanker: 'Tankers', bulk: 'Dry bulk (grain, ore, coal)', general: 'General cargo', roro: 'Vehicle carriers' }).map(([t, n]) => [n, p.kinds[t]]).sort((a, b) => b[1] - a[1]);
      const pts = Object.entries(p.months);
      const years = {};
      for (const [m, v] of pts) (years[m.slice(0, 4)] ||= []).push(v);
      const med = twoWays(p);
      if (med.list.length) flows(med.list, med.side);
      ui.showDetail(p.name, `
        <p><strong>${perDay(p.ships)} ships a day</strong>, ${words(p.change)}${p.ago != null ? ` (${perDay(p.ago)} then)` : ''}.</p>
        ${medicineHere(med.list, 'goes this way', med.side, med.names)}
        <div class="chart" id="t-chart"></div>
        <p class="note">Average ships a day, by month, since 2019.</p>
        ${kv([...kinds.map(([n, v]) => [`${n} a day`, perDay(v)]), ['Cargo a day (estimate)', `${big(p.tonnes)} tonnes`], ...(p.goods.length ? [['Main goods', p.goods.slice(0, 2).join(', ')]] : [])])}
        <details class="more"><summary>Every year in numbers</summary>${kv(Object.entries(years).map(([y, v]) => [v.length < 12 ? `${y} (${v.length} months)` : y, `${perDay(v.reduce((a, b) => a + b, 0) / v.length)} a day`]))}</details>
        <p class="note">Four weeks to ${date(ships.to)}. Source: IMF PortWatch, from ships' own position signals; ships that switch theirs off are missed.</p>`);
      chart(el('t-chart'), { points: pts.map(([m, v]) => [month(`${m}-01`), v]), fmt: (v) => `${perDay(v)} a day`, title: `Ships a day through ${p.name}`, ticks: yearTicks(pts) });
      return true;
    },
    port(name, fly) {
      const p = ports.find((x) => x.name === name);
      if (!p) return false;
      if (fly) near(p.at, 4.2);
      const ch = p.ago ? (100 * (p.calls - p.ago)) / p.ago : null;
      const side = (t) => (t.from?.name === name ? 0 : 1);
      if (using(name).length) flows(using(name), side);
      ui.showDetail(`Port of ${p.name}`, `<p><strong>${p.calls.toLocaleString('en-GB')} ships</strong> called in four weeks, ${words(ch)}.</p>
        ${medicineHere(using(name), 'goes through here', side, ['Going out', 'Coming in'])}
        ${kv([['Country', nameOf(p.iso)], ['Container ships', p.boxes.toLocaleString('en-GB')], ['Tankers', p.tankers.toLocaleString('en-GB')], ['Goods in (estimate)', `${big(p.inn * 1000)} tonnes`], ['Goods out (estimate)', `${big(p.out * 1000)} tonnes`]])}
        <p class="note">Four weeks to ${date(ships.ports_to)}. Source: IMF PortWatch.${Math.abs(ch ?? 0) > 30 ? ` ${JUMP}` : ''}</p>`);
      return true;
    },
    firm(id, fly) {
      const f = companies.find((x) => x.id === id);
      if (!f) return false;
      if (fly) near(f.at, 3.4);
      ui.showDetail(f.name, `
        <p><strong>${own(f.sales, f.currency)}</strong> in sales, ${esc(quarter(f.start, f.end))}, ${words(f.change)}.</p>
        ${f.run.length > 2 ? '<div class="chart" id="t-chart"></div><p class="note">Sales by quarter, in billion US dollars.</p>' : ''}
        ${kv([['Head office', `${f.city}, ${nameOf(f.country)}`], ['Same quarter a year before', own(f.ago, f.currency)], ...(f.currency !== 'USD' && f.usd != null ? [['In US dollars', `about ${money(f.usd)}`]] : []), ...(f.profit != null ? [['Net profit', own(f.profit, f.currency)]] : []), ...(f.research != null ? [['Research spending', own(f.research, f.currency)]] : [])])}
        ${f.run.length > 2 ? `<details class="more"><summary>Every quarter in numbers</summary>${kv(f.run.map(([e, v]) => [`Quarter to ${date(e)}`, money(v)]))}</details>` : ''}
        <p class="note"><a href="${esc(f.link)}" target="_blank" rel="noopener">${esc(f.source)}</a>. Information only, not investment advice.</p>`);
      chart(el('t-chart'), { kind: 'columns', points: f.run.map(([e, v]) => [`Quarter to ${date(e)}`, v / 1000]), fmt: (v) => money(v * 1000), title: `Sales by quarter, ${f.name}`, ticks: Object.fromEntries(f.run.map(([e], i) => [i, i % 2 === (f.run.length - 1) % 2 ? `${month(e).slice(0, 3)} ${e.slice(2, 4)}` : '']).filter(([, t]) => t)) });
      return true;
    },
    country(iso, fly) {
      const p = land.get(iso);
      if (!p) return false;
      const d = meds?.countries[iso];
      if (fly) near(p.at, 2.4);
      focus(iso);
      const own = trips.filter((t) => t.a === iso || t.b === iso);
      if (own.length) flows(own, (t) => (t.a === iso ? 0 : 1));
      const calls = ships?.by_country[iso];
      const here = companies.filter((f) => f.country === iso);
      const part = (rows, out) => list(rows.slice(0, 5).map(([i, v]) => row('flow', out ? `${iso}-${i}` : `${i}-${iso}`, nameOf(i), '', '', money(v))));
      const covered = COUNTRIES.find((x) => (iso === 'IND' ? x.code === '' : x.iso3 === iso || { SGP: 'sg', NZL: 'nz', AUS: 'au' }[iso] === x.code));
      const rows = factRows(facts, iso);
      const jumped = calls?.[1] && Math.abs(pct(calls[0], calls[1])) > 30;
      ui.showDetail(p.name, `${d?.to.length ? `<h3><i class="way out"></i>Sells medicine to</h3>${part(d.to, true)}` : ''}
        ${d?.from.length ? `<h3><i class="way in"></i>Buys medicine from</h3>${part(d.from)}` : ''}
        ${rows.length ? factTable(rows) : '<p class="note">No figures for this place in these sources.</p>'}
        ${calls?.[1] ? `<p class="note">Ships calling: ${jumped ? `${calls[1].toLocaleString('en-GB')} a year ago. ${JUMP}` : words(pct(calls[0], calls[1]))}</p>` : ''}
        ${here.length ? `<h3>Companies based here</h3>${list(here.slice(0, 6).map(firmRow))}` : ''}
        ${covered ? `<p><button type="button" class="link" data-map="${covered.code}">Open the pharmacy map of ${esc(covered.name)}</button></p>` : ''}
        <p><button type="button" class="link" data-compare="${iso}">Compare with another country</button></p>`);
      return true;
    },
  };
  function pick(kind, id, fly = true) {
    focus(null);
    const had = special;
    special = false;
    picked = [kind, id];
    if (!cards[kind]?.(id, fly)) picked = null;
    if (had && !special) redrawFlows();
    save();
    return !!picked;
  }

  // ---------- putting it together ----------
  const board = el('board');
  const wide = window.matchMedia(WIDE);
  const nodes = Object.fromEntries(Object.entries(SECTIONS).map(([id, [title, extra, html]]) => {
    const n = document.createElement('section');
    n.className = 'tile';
    n.dataset.sec = id;
    n.innerHTML = `<h3>${esc(title)}${extra.startsWith('<') ? extra : `<small>${esc(extra)}</small>`}</h3><div class="tile-body">${html()}</div>`;
    return [id, n];
  }));
  const top = document.createElement('div');
  top.className = 'headline';
  top.innerHTML = headline();

  // Full board on a computer; one long scroll in the panel on anything smaller.
  function arrange() {
    const full = wide.matches;
    document.body.classList.toggle('board', full);
    board.hidden = !full;
    ui.layerList.replaceChildren(...(full ? ZONES.panel : ORDER).map((id) => nodes[id]));
    if (!full) el('legend-slot').before(top); // the numbers come first
    else {
      el('board-top').replaceChildren(top);
      el('board-right').replaceChildren(...ZONES.right.map((id) => nodes[id]));
      el('board-bottom').replaceChildren(...ZONES.bottom.map((id) => nodes[id]));
    }
  }
  wide.addEventListener('change', () => {
    arrange();
    window.dispatchEvent(new Event('ad:room'));
  }, { signal: map.signal });

  const tabs = el('tools');
  tabs.setAttribute('aria-label', 'Show on the globe');
  tabs.innerHTML = LAYERS.map(([id, name, pic]) => `<button type="button" data-show="${id}" class="on" aria-pressed="true">${icon(pic)}<span>${name}</span></button>`).join('');
  map.signal.addEventListener('abort', () => {
    tabs.innerHTML = '';
    document.body.classList.remove('board');
    board.hidden = true;
    top.remove();
    for (const z of board.children) z.replaceChildren();
  });

  function save() {
    if (map.signal.aborted) return;
    const q = new URLSearchParams({ view: 'trade', ...(picked && picked[0] !== 'lane' ? { pick: picked.join(':') } : {}) });
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q.toString().replace(/%3A/g, ':')}`);
  }
  // The colours of the countries, and the key that explains everything on the globe.
  function colour() {
    const m = MEASURES[measure];
    const s = shade(valueOf(measure), 10);
    board.parentNode.querySelectorAll('.pinit').forEach((b) => {
      b.classList.toggle('on', m.tile === b.dataset.colour);
      b.textContent = m.tile === b.dataset.colour ? 'On map' : 'Colour map';
    });
    const dot = (c1, label) => `<span><i style="background:${c1}"></i>${esc(label)}</span>`;
    ui.legend.innerHTML = `<div class="legend-title">Countries: ${esc(m.label.toLowerCase())}</div>
      <div class="ramp">${k.steps.map((x) => `<span style="background:${x}"></span>`).join('')}</div>
      <div class="ends"><span>${s.vals.length ? esc(m.fmt(Math.min(...s.vals))) : ''}</span><span>${s.vals.length ? esc(m.fmt(Math.max(...s.vals))) : ''}</span></div>
      <div class="dots">${dot(k.down, 'Route down over 10%')}${dot(k.flat, 'Little change')}${dot(k.up, 'Up over 10%')}${dot(k.port, 'Port')}</div>
      ${trips.length ? `<div class="way-key"><span>Seller</span><i style="--from:${k.flow};--to:${k.arrive}"></i><span>Buyer</span></div><p class="note">Arrows carry medicine from seller to buyer. Bigger arrows, more money.</p>` : ''}`;
  }
  function drawCharts() {
    const pts = gauge;
    if (pts.length > 1 && el('t-pressure')) chart(el('t-pressure'), { points: pts.map(([m, v]) => [month(`${m}-01`), v]), fmt: (v) => v.toFixed(2), title: 'Supply chain strain by month', ticks: yearTicks(pts) });
  }
  function toggle(id) {
    on[id] = !on[id];
    for (const l of LAYERS.find((x) => x[0] === id)[3]) vis(l, on[id]);
    if (id === 'flows') flow.show(on.flows);
    const b = tabs.querySelector(`[data-show=${id}]`);
    b.classList.toggle('on', on[id]);
    b.setAttribute('aria-pressed', String(on[id]));
  }
  const clicks = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pick) {
      const i = b.dataset.pick.indexOf(':');
      pick(b.dataset.pick.slice(0, i), b.dataset.pick.slice(i + 1));
    } else if (b.dataset.show) toggle(b.dataset.show);
    else if (b.dataset.colour) {
      measure = shown[b.dataset.colour];
      colour();
    } else if (b.dataset.map != null) goToCountry(b.dataset.map);
  };
  const changes = (e) => {
    const tile = e.target.dataset?.measure;
    if (!tile) return;
    measure = shown[tile] = e.target.value;
    const body = nodes[tile].querySelector('.tile-body');
    body.innerHTML = compare(tile);
    body.querySelector('select').focus();
    colour();
  };
  for (const host of [tabs, el('panel'), board]) host.addEventListener('click', clicks, { signal: map.signal });
  for (const host of [el('panel'), board]) host.addEventListener('change', changes, { signal: map.signal });
  window.addEventListener('ad:detail-closed', () => {
    picked = null;
    focus(null);
    if (special) redrawFlows();
    save();
  }, { signal: map.signal });

  // What is under the pointer: routes and offices first, then ports, then countries.
  function under(at) {
    const r = 9;
    const box = [[at.x - r, at.y - r], [at.x + r, at.y + r]];
    const layers = ['t-pass', 't-firms', 't-ports'].filter((id) => map.getLayoutProperty(id, 'visibility') !== 'none');
    const f = map.queryRenderedFeatures(box, { layers })[0];
    if (f) {
      const i = f.properties.i;
      if (f.layer.id === 't-pass') return ['passage', passages[i].id, `${passages[i].name}: ${perDay(passages[i].ships)} ships a day`];
      if (f.layer.id === 't-firms') return ['firm', companies[i].id, `${companies[i].name}: ${companies[i].usd == null ? own(companies[i].sales, companies[i].currency) : money(companies[i].usd)}`];
      return ['port', ports[i].name, `${ports[i].name}: ${ports[i].calls.toLocaleString('en-GB')} ships in four weeks`];
    }
    const g = map.queryRenderedFeatures(at, { layers: ['t-fill'] })[0];
    if (!g || special) {
      const lanes = on.flows ? [...new Map(map.queryRenderedFeatures([[at.x - 5, at.y - 5], [at.x + 5, at.y + 5]], { layers: ['t-flows'] }).map((x) => [x.properties.id, x.properties.v]))].sort((a, b) => b[1] - a[1]) : [];
      if (lanes.length === 1) {
        const t = trips.find((x) => x.id === lanes[0][0]);
        return ['flow', t.id, `${nick(t.a)} to ${nick(t.b)}: ${cash(t.v)} of medicine`];
      }
      if (lanes.length) return ['lane', lanes.map((x) => x[0]).join(','), `${lanes.length} medicine flows, about ${cash(lanes.reduce((n, x) => n + x[1], 0))} a year`];
    }
    if (!g) return null;
    const iso = g.properties.id;
    const v = valueOf(measure)(iso);
    return ['country', iso, v == null ? nameOf(iso) : `${nameOf(iso)}: ${MEASURES[measure].fmt(v)}`];
  }
  map.on('click', (e) => {
    const u = under(e.point);
    if (u) pick(u[0], u[1], false);
  });
  const tip = el('trade-tip');
  const hide = () => {
    tip.classList.remove('on');
    map.getCanvas().style.cursor = '';
  };
  let next = null;
  map.on('mousemove', (e) => {
    if (map.isMoving()) return hide();
    if (!next) {
      requestAnimationFrame(() => {
        const at = next;
        next = null;
        const u = at && !map.isMoving() && !map.closed ? under(at) : null;
        if (!u) return hide();
        tip.textContent = u[2];
        tip.style.transform = `translate(${at.x + 14}px, ${at.y + 14}px)`;
        tip.classList.add('on');
        map.getCanvas().style.cursor = 'pointer';
      });
    }
    next = e.point;
  });
  map.on('movestart', hide);
  map.getCanvas().addEventListener('mouseleave', hide, { signal: map.signal });
  map.signal.addEventListener('abort', hide);

  onThemeChange(() => {
    c = mapColors();
    k = COLORS[currentTheme()];
    map.setPaintProperty('t-fill', 'fill-color', step());
    map.setPaintProperty('t-line', 'line-color', c.neighbourLine);
    map.setPaintProperty('t-focus', 'line-color', c.focus);
    map.setPaintProperty('t-flows', 'line-color', ['match', ['get', 'tint'], 1, k.arrive, k.flow]);
    for (const p of ['circle-color', 'circle-stroke-color']) map.setPaintProperty('t-gates', p, k.flow);
    flow.colors(k.flow, k.arrive, c.space);
    map.setPaintProperty('t-ports', 'circle-color', k.port);
    map.setPaintProperty('t-pass', 'circle-color', tone('change'));
    map.setPaintProperty('t-firms', 'circle-color', ['match', ['get', 'group'], 'maker', k.maker, 'seller', k.seller, k.mover]);
    for (const id of ['t-ports', 't-pass', 't-firms']) map.setPaintProperty(id, 'circle-stroke-color', k.ring);
    for (const id of ['t-names', 't-pass-name', 't-firm-name']) for (const [p, v] of Object.entries(text())) map.setPaintProperty(id, p, v);
    colour();
  }, map.signal);

  el('soon').innerHTML = [
    ['Live ship positions', 'free live tracking for the whole world does not exist; these counts are updated weekly'],
    ['Medicines on their own at sea', 'open data shows how much cargo moves, not what is inside each container, so the ways drawn here are the usual ones, not tracked shipments'],
    ['Medicine trade by month', 'the open world table is yearly; months are published country by country'],
    ['More companies', 'large private companies do not publish quarterly results'],
  ].map(([t, why]) => `<li><strong>${esc(t)}</strong><span>${esc(why)}</span></li>`).join('');
  if (ships) addCredit('t-ships', 'Shipping: International Monetary Fund, <a href="https://portwatch.imf.org" target="_blank" rel="noopener">PortWatch</a>, averaged and added up for this map');
  if (ships?.pressure) addCredit('t-gscpi', 'Supply chain pressure: Federal Reserve Bank of New York, Global Supply Chain Pressure Index, https://www.newyorkfed.org/research/policy/gscpi. Content from the New York Fed subject to the Terms of Use at newyorkfed.org. Not an official estimate of the New York Fed');
  if (meds) addCredit('t-un', 'Medicine trade: Source: <a href="https://comtradeplus.un.org" target="_blank" rel="noopener">UN Comtrade</a>, product group HS 30');
  if (companies.length) addCredit('t-sec', 'Company results: US Securities and Exchange Commission (EDGAR) and the companies\' own reports; exchange rates: US Treasury');
  if (bank) addCredit('t-wb', 'Logistics: World Bank, World Development Indicators (CC BY 4.0)');
  if (ways) addCredit('t-ways', 'Sea lanes: <a href="https://github.com/genthalili/searoute-py" target="_blank" rel="noopener">searoute</a> (Apache 2.0), from the lane network of Oak Ridge National Laboratory and Eurostat. The way of each medicine flow is an estimate');
  addCredit('t-land', 'Borders: Survey of India for India, Natural Earth elsewhere');

  ui.head({ title: 'World trade', sub: 'Ships, medicine and money on the move', stats: [] });
  arrange();
  flow.colors(k.flow, k.arrive, c.space);
  redrawFlows();
  colour();
  drawCharts();
  save();
  if (start.pick) {
    const i = start.pick.indexOf(':');
    pick(start.pick.slice(0, i), start.pick.slice(i + 1));
  }

  // For the search box: routes, ports, companies and countries by name.
  function find(q, norm) {
    const hit = (n) => norm(n).split(' ').some((w, i, all) => all.slice(i).join(' ').startsWith(q));
    return [
      ...passages.filter((p) => hit(p.name)).slice(0, 3).map((p) => ({ pic: 'trade', label: p.name, sub: 'Sea route', run: () => pick('passage', p.id) })),
      ...companies.filter((f) => hit(f.name)).slice(0, 4).map((f) => ({ pic: 'firm', label: f.name, sub: GROUPS[f.group], run: () => pick('firm', f.id) })),
      ...ports.filter((p) => hit(p.name)).slice(0, 3).map((p) => ({ pic: 'pin', label: p.name, sub: `Port, ${nameOf(p.iso)}`, run: () => pick('port', p.name) })),
      ...[...land.values()].filter((p) => hit(p.name)).slice(0, 4).map((p) => ({ pic: 'globe', label: `${p.name}: trade`, sub: 'World trade', run: () => pick('country', p.id) })),
    ];
  }
  return { pick, find, toggle, flow, data: { ships, meds, firms, bank, routes: ways } };
}
