// World trade: ships, medicine trade, company results and logistics on the
// same globe. Data comes from pipeline/trade.py (public/data/trade/).
// Five views share one map; every number says which period it is for.
import { fetchJSON, loadJSON } from './data.js';
import { mapColors, currentTheme, onThemeChange } from './theme.js';
import { classBreaks, classOf } from './layers/districts.js';
import { flyTo, globeView, isPhone } from './fly.js';
import { esc, kv } from './ui.js';
import { chart, spark } from './charts.js';
import { addCredit } from './credits.js';
import { COUNTRIES, goToCountry } from './countries.js';
import { icon } from './icons.js';

export const TRADE = { code: 'trade', name: 'World trade', center: [62, 18] };
export const VIEWS = [
  ['overview', 'Overview', 'grid', [62, 18]],
  ['shipping', 'Shipping', 'trade', [72, 16]],
  ['medicines', 'Medicines', 'pill', [-32, 28]],
  ['companies', 'Companies', 'firm', [-36, 28]],
  ['logistics', 'Logistics', 'truck', [50, 18]],
];
const COLORS = {
  light: { steps: ['#d5ebe5', '#a5d4c9', '#6cb7a8', '#2f9384', '#0a6357'], down: '#d4553d', flat: '#7f8b88', up: '#2f7fc1', flow: '#c26a12', port: '#46605c', maker: '#0b8a78', seller: '#c26a12', mover: '#3f6fd0', ring: '#ffffff' },
  dark: { steps: ['#1f3a38', '#24584f', '#2f7d6f', '#4aa896', '#84d6c5'], down: '#e45b44', flat: '#8b959b', up: '#4a94d8', flow: '#f0a93f', port: '#9db5b0', maker: '#2aa190', seller: '#c9752a', mover: '#5b8ae6', ring: '#0e1f2a' },
};
const GROUPS = { maker: 'Medicine makers', seller: 'Distributors', mover: 'Shipping and delivery' };
const MEASURES = {
  lpi: { label: 'Logistics score (1 to 5)', title: 'How easily do goods move?', fmt: (v) => v.toFixed(1), about: 'World Bank Logistics Performance Index: customs, roads and ports, tracking and arriving on time' },
  boxes: { label: 'Containers through its ports', title: 'How many shipping containers pass through?', fmt: (v) => big(v), about: 'Counted as 20 foot containers a year, World Bank and UNCTAD' },
  air: { label: 'Air cargo', title: 'How much cargo flies?', fmt: (v) => `${big(v * 1e6)} tonne-km`, about: 'Tonnes times kilometres in a year, by airlines registered there, World Bank and ICAO' },
  calls: { label: 'Ships calling at its ports', title: 'Where do ships call most?', fmt: (v) => v.toLocaleString('en-GB'), about: 'Port calls in four weeks, IMF PortWatch' },
};
const LANDMARKS = ['Malacca Strait', 'Dover Strait', 'Cape of Good Hope', 'Gibraltar Strait', 'Bab el-Mandeb Strait']; // named even when zoomed out
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const trim = (x) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString('en-GB');
const big = (v) => (v >= 1e12 ? `${trim(v / 1e12)} trillion` : v >= 1e9 ? `${trim(v / 1e9)} billion` : v >= 1e6 ? `${trim(v / 1e6)} million` : v >= 1e4 ? `${trim(v / 1e3)}k` : Math.round(v).toLocaleString('en-GB'));
const money = (m) => (m == null ? 'n/a' : `${m < 0 ? 'minus ' : ''}$${big(Math.abs(m) * 1e6)}`); // from million dollars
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
  const [shapes, meta] = await Promise.all([tradeShapes(), loadJSON('trade/meta.json')]);
  const [ships, meds, firms, bank] = await Promise.all(['shipping', 'medicines', 'companies', 'logistics'].map((n) => (meta.ready.includes(n) ? loadJSON(`trade/${n}.json`) : null)));
  const land = new Map(shapes.features.map((f) => [f.properties.id, { ...f.properties, n: f.id }]));
  const nameOf = (iso) => land.get(iso)?.name || iso;
  const passages = ships?.passages || [];
  const companies = firms?.companies || [];
  const ports = (ships?.ports || []).map(([name, iso, x, y, calls, ago, boxes, tankers, inn, out]) => ({ name, iso, at: [x, y], calls, ago, boxes, tankers, inn, out }));
  const year = meds?.years.at(-1);
  // The routes that say most: the biggest changes among busy ones, then the two famous canals.
  const telling = passages.filter((p) => Math.max(p.ships, p.ago || 0) >= 25 && p.change != null).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 3);
  telling.push(...passages.filter((p) => ['Suez Canal', 'Panama Canal'].includes(p.name) && !telling.includes(p)));
  let c = mapColors();
  let k = COLORS[currentTheme()];
  let view = VIEWS.some((v) => v[0] === start.tab) ? start.tab : 'overview';
  let side = 'x'; // medicines: x sells, m buys
  let measure = 'lpi';
  let group = 'maker';
  let picked = null; // what the details card is about
  const el = (id) => document.getElementById(id);

  // ---------- map ----------
  const tone = (p) => ['case', ['==', ['get', p], null], k.flat, ['<', ['get', p], -10], k.down, ['>', ['get', p], 10], k.up, k.flat];
  const step = () => ['match', ['coalesce', ['feature-state', 'cls'], -1], 0, k.steps[0], 1, k.steps[1], 2, k.steps[2], 3, k.steps[3], 4, k.steps[4], c.neighbour];
  map.addSource('t-land', { type: 'geojson', data: shapes, tolerance: 0.4, maxzoom: 7 });
  map.addLayer({ id: 't-fill', type: 'fill', source: 't-land', paint: { 'fill-color': step() } });
  map.addLayer({ id: 't-line', type: 'line', source: 't-land', paint: { 'line-color': c.neighbourLine, 'line-width': 0.7 } });
  map.addLayer({ id: 't-focus', type: 'line', source: 't-land', paint: { 'line-color': c.focus, 'line-width': ['case', ['boolean', ['feature-state', 'on'], false], 2, 0] } });
  map.addSource('t-flows', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 't-flows', type: 'line', source: 't-flows', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': k.flow, 'line-width': ['get', 'w'], 'line-opacity': 0.62 } });
  map.addSource('t-ports', { type: 'geojson', data: fc(ports.map((p, i) => point(p.at, { i, calls: p.calls }))) });
  map.addLayer({ id: 't-ports', type: 'circle', source: 't-ports', layout: { visibility: 'none' }, paint: { 'circle-color': k.port, 'circle-opacity': 0.75, 'circle-stroke-color': k.ring, 'circle-stroke-width': 0.8, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, ['+', 1.2, ['*', 0.075, ['sqrt', ['get', 'calls']]]], 6, ['+', 3, ['*', 0.2, ['sqrt', ['get', 'calls']]]]] } });
  map.addSource('t-pass', { type: 'geojson', data: fc(passages.map((p, i) => point(p.at, { i, name: p.name, ships: p.ships, change: p.change, said: `${p.name}\n${perDay(p.ships)} a day`, lead: telling.includes(p) || (!isPhone() && LANDMARKS.includes(p.name)), rank: telling.includes(p) ? 0 : i + 1 }))) });
  map.addLayer({ id: 't-pass', type: 'circle', source: 't-pass', paint: { 'circle-color': tone('change'), 'circle-radius': ['+', 5, ['*', 0.62, ['sqrt', ['get', 'ships']]]], 'circle-opacity': 0.92, 'circle-stroke-color': k.ring, 'circle-stroke-width': 2 } });
  map.addSource('t-firms', { type: 'geojson', data: fc(companies.map((f, i) => point(f.at, { i, name: f.name, group: f.group, usd: f.usd || 0 }))) });
  map.addLayer({ id: 't-firms', type: 'circle', source: 't-firms', layout: { visibility: 'none', 'circle-sort-key': ['-', 0, ['get', 'usd']] }, paint: { 'circle-color': ['match', ['get', 'group'], 'maker', k.maker, 'seller', k.seller, k.mover], 'circle-radius': ['+', 4, ['*', 0.045, ['sqrt', ['get', 'usd']]]], 'circle-opacity': 0.9, 'circle-stroke-color': k.ring, 'circle-stroke-width': 2 } });
  const text = () => ({ 'text-color': c.label, 'text-halo-color': c.labelHalo, 'text-halo-width': 1.6 });
  map.addSource('t-names', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 't-names', type: 'symbol', source: 't-names', layout: { 'text-field': ['get', 'name'], 'text-font': ['NotoSans-Medium'], 'text-size': 12, 'text-padding': 5, 'text-max-width': 8, 'symbol-sort-key': ['get', 'rank'] }, paint: text() });
  map.addLayer({ id: 't-pass-name', type: 'symbol', source: 't-pass', filter: ['any', ['get', 'lead'], ['>=', ['zoom'], 2]], layout: { 'text-field': ['get', 'said'], 'text-font': ['NotoSans-Medium'], 'text-size': 11.5, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.15, 'text-justify': 'auto', 'text-padding': 6, 'symbol-sort-key': ['get', 'rank'] }, paint: text() });
  map.addLayer({ id: 't-firm-name', type: 'symbol', source: 't-firms', layout: { visibility: 'none', 'text-field': ['get', 'name'], 'text-font': ['NotoSans-Medium'], 'text-size': 11.5, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1, 'text-justify': 'auto', 'text-padding': 4, 'symbol-sort-key': ['-', 0, ['get', 'usd']] }, paint: text() });
  const vis = (id, on) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');

  function flows(rows, most = 60) {
    const max = Math.max(1, ...rows.map((r) => r[2]));
    map.getSource('t-flows').setData(fc(rows.slice(0, most).filter(([a, b]) => land.has(a) && land.has(b)).map(([a, b, v]) => ({
      type: 'Feature', properties: { a, b, v, w: 0.8 + 5 * Math.sqrt(v / max) }, geometry: { type: 'LineString', coordinates: arc(land.get(a).at, land.get(b).at) },
    }))));
  }
  // Colours the countries by a value and names the biggest. Returns the breaks for the key.
  function shade(value, names = 14) {
    const vals = new Map([...land.keys()].map((iso) => [iso, value ? value(iso) : null]));
    const breaks = classBreaks([...vals.values()]);
    for (const [iso, v] of vals) map.setFeatureState({ source: 't-land', id: land.get(iso).n }, { cls: v == null ? -1 : classOf(v, breaks) });
    const top = [...vals].filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]);
    map.getSource('t-names').setData(fc((value ? top.slice(0, names) : []).map(([iso], i) => point(land.get(iso).at, { name: nameOf(iso), rank: i }))));
    return { breaks, vals: [...vals.values()].filter((v) => v != null), top };
  }

  // ---------- pieces of the panel ----------
  const row = (kind, id, name, sub, mid, value, change) => `<li><button type="button" data-pick="${kind}:${esc(id)}"><span class="who">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${mid || ''}<span class="num"><b>${esc(value)}</b>${change || ''}</span></button></li>`;
  const list = (rows) => `<ul class="rows">${rows.join('')}</ul>`;
  const recent36 = (p) => Object.values(p.months).slice(-36);
  const passRow = (p) => row('passage', p.id, p.name, '', spark(recent36(p)), `${perDay(p.ships)} a day`, moved(p.change));
  const firmRow = (f) => row('firm', f.id, f.name, f.country === 'IND' ? 'India' : nameOf(f.country), f.run.length > 2 ? spark(f.run.map((r) => r[1])) : '', f.usd == null ? own(f.sales, f.currency) : money(f.usd), moved(f.change));
  const bar = (rows, kind, fmt) => {
    const max = Math.max(...rows.map((r) => r[1]), 1e-9);
    return `<ol class="rank calm">${rows.map(([iso, v]) => `<li><button type="button" data-pick="${kind}:${esc(iso)}"><span class="who">${esc(nameOf(iso))}</span><b>${esc(fmt(v))}</b><i style="--v:${Math.max(1.5, (100 * v) / max).toFixed(1)}%"></i></button></li>`).join('')}</ol>`;
  };
  const more = (to, label) => `<button type="button" class="link" data-view="${to}">${esc(label)}</button>`;
  const gone = (what) => `<p class="hint">${esc(what)} could not be read from its source this week. It is tried again every Monday.</p>`;
  function missing(what) {
    shade(null);
    flows([]);
    ui.head({ path: [['World trade', 'overview']], title: what });
    ui.legend.innerHTML = '';
    return gone(what);
  }
  const key = (title, html, source) => {
    ui.legend.innerHTML = `<div class="legend-title">${esc(title)}</div>${html}<div class="source">${esc(source)}</div>`;
  };
  const ramp = ({ breaks, vals }, fmt) => `<div class="ramp">${k.steps.map((s) => `<span style="background:${s}"></span>`).join('')}</div><div class="ends"><span>${vals.length ? esc(fmt(Math.min(...vals))) : ''}</span><span>${breaks.length ? esc(fmt(Math.max(...vals))) : ''}</span></div>`;
  const dots = (rows) => `<div class="dots">${rows.map(([color, label]) => `<span><i style="background:${color}"></i>${esc(label)}</span>`).join('')}</div>`;
  const period = () => `Four weeks to ${date(ships.to)}, against the same weeks a year before. Source: IMF PortWatch`;
  const passKey = () => key('Ships passing each day', dots([[k.down, 'Down over 10%'], [k.flat, 'Little change'], [k.up, 'Up over 10%']]), period());

  const strain = (v) => (v > 1 ? 'well above normal' : v > 0.25 ? 'above normal' : v < -1 ? 'well below normal' : v < -0.25 ? 'below normal' : 'close to normal');
  function pressure(host) {
    const pts = Object.entries(ships?.pressure || {});
    if (!host || pts.length < 2) return;
    chart(host, { points: pts.map(([m, v]) => [month(`${m}-01`), v]), fmt: (v) => v.toFixed(2), title: 'Supply chain pressure by month', ticks: yearTicks(pts) });
  }
  const yearTicks = (pts) => Object.fromEntries(pts.map(([m], i) => [i, m]).filter(([, m]) => m.endsWith('-01') && Number(m.slice(0, 4)) % 2 === 0).map(([i, m]) => [i, m.slice(0, 4)]));

  // ---------- the five views ----------
  const makers = () => companies.filter((f) => f.group === 'maker');
  const draw = {
    overview() {
      shade(null);
      flows(meds?.flows || [], 25);
      const suez = passages.find((p) => p.name === 'Suez Canal');
      const stats = [];
      if (meds) stats.push([`Medicine traded (${year})`, money(meds.world.at(-1))]);
      if (suez) stats.push(['Suez ships a day', perDay(suez.ships)]);
      if (companies.length) stats.push(['Companies', String(companies.length)]);
      ui.head({ title: 'World trade', sub: 'What is moving, and who makes the medicine', stats });
      if (ships) passKey();
      else ui.legend.innerHTML = '';
      const last = Object.entries(ships?.pressure || {}).at(-1);
      const ind = meds?.countries.IND;
      const best = bank && Object.entries(bank.measures.lpi).sort((a, b) => b[1][0] - a[1][0]);
      return `
        <h3 class="first">Sea routes that changed most ${more('shipping', 'All routes')}</h3>
        ${ships ? list(telling.map(passRow)) : gone('Shipping')}
        ${last ? `<h3>Pressure on supply chains</h3><p>${esc(month(`${last[0]}-01`))}: <strong>${last[1].toFixed(2)}</strong>, ${strain(last[1])}. Zero is normal; higher means more delay and cost.</p><div class="chart" id="t-pressure"></div>` : ''}
        <h3>Biggest medicine makers, last quarter ${more('companies', 'All companies')}</h3>
        ${companies.length ? list(makers().slice(0, 5).map(firmRow)) : gone('Company results')}
        <h3>Medicine trade ${more('medicines', 'All countries')}</h3>
        ${meds ? `${kv([['Traded between countries', `${money(meds.world.at(-1))} in ${year}`], ['Biggest seller', top1('x')], ['Biggest buyer', top1('m')], ...(ind ? [['India sells', `${money(ind.x.at(-1))} (number ${rankOf('IND', 'x')})`]] : [])])}` : gone('Medicine trade')}
        <h3>Logistics ${more('logistics', 'All countries')}</h3>
        ${best ? kv([['Best score', `${nameOf(best[0][0])}, ${best[0][1][0].toFixed(1)} of 5`], ...(bank.measures.lpi.IND ? [['India', `${bank.measures.lpi.IND[0].toFixed(1)} of 5 (number ${1 + best.filter(([, v]) => v[0] > bank.measures.lpi.IND[0]).length} of ${best.length})`]] : [])]) : gone('Logistics')}`;
    },
    shipping() {
      shade(null);
      flows([]);
      if (!ships) return missing('Shipping');
      const total = ports.reduce((a, p) => a + p.calls, 0);
      ui.head({ path: [['World trade', 'overview']], title: 'Shipping', sub: 'Are ships getting through?', stats: [['Routes watched', String(passages.length)], ['Busiest ports', String(ports.length)], ['Their port calls', total.toLocaleString('en-GB')]] });
      passKey();
      return `
        <h3 class="first">Key sea routes</h3>
        <p class="note">Cargo ships and tankers passing each day. The small line shows the last three years.</p>
        ${list(passages.map(passRow))}
        <h3>Busiest ports</h3>
        <p class="note">Ships calling in the four weeks to ${date(ships.ports_to)}.</p>
        ${list(ports.slice(0, 15).map((p) => row('port', p.name, p.name, nameOf(p.iso), '', p.calls.toLocaleString('en-GB'), moved(p.ago ? (100 * (p.calls - p.ago)) / p.ago : null))))}
        <p class="note">Counted from the position signals ships send out. Ships that switch theirs off are missed.</p>`;
    },
    medicines() {
      if (!meds) return missing('Medicine trade');
      const v = (iso) => meds.countries[iso]?.[side].at(-1) || null;
      const s = shade(v);
      flows(meds.flows);
      ui.head({ path: [['World trade', 'overview']], title: 'Medicine trade', sub: 'Who sells medicine to whom?', stats: [[`Traded in ${year}`, money(meds.world.at(-1))], [`Since ${meds.years[0]}`, growth(meds.world)], ['Countries', String(Object.keys(meds.countries).length)]] });
      key(`Medicines ${side === 'x' ? 'sold abroad' : 'bought from abroad'}, ${year}`, `${ramp(s, money)}${dots([[k.flow, 'The largest flows between two countries']])}`, 'Source: CEPII BACI, from UN Comtrade. Finished medicines, vaccines, blood products and dressings');
      return `
        <div class="seg" role="group" aria-label="Show"><button type="button" data-side="x" class="${side === 'x' ? 'on' : ''}">Sellers</button><button type="button" data-side="m" class="${side === 'm' ? 'on' : ''}">Buyers</button></div>
        <h3>${side === 'x' ? 'Sell the most medicine abroad' : 'Buy the most medicine from abroad'}</h3>
        ${bar(s.top.slice(0, 15), 'country', money)}
        <p class="note">Tap any country for its buyers and suppliers. Ireland, Belgium and Switzerland rank high because large companies make or route medicine there. ${year} is the latest full year; a new year is added each January.</p>`;
    },
    companies() {
      shade(null);
      flows([]);
      if (!companies.length) return missing('Company results');
      const rows = companies.filter((f) => f.group === group);
      const up = rows.filter((f) => f.change > 0).length;
      const newest = rows.reduce((a, f) => (f.end > a.end ? f : a));
      ui.head({ path: [['World trade', 'overview']], title: 'Company results', sub: 'How did the big companies do last quarter?', stats: [['Latest quarter', quarter(newest.start, newest.end)], ['Growing', `${up} of ${rows.length}`]] });
      key('Head offices, sized by sales', dots(Object.entries(GROUPS).map(([g, t]) => [k[g], t])), 'Sources: SEC filings and company reports');
      return `
        <div class="seg" role="group" aria-label="Kind of company">${[['maker', 'Makers'], ['seller', 'Distributors'], ['mover', 'Shipping']].map(([g, t]) => `<button type="button" data-group="${g}" class="${g === group ? 'on' : ''}">${t}</button>`).join('')}</div>
        <h3>${GROUPS[group]} by sales</h3>
        <p class="note">Sales in the latest quarter, in US dollars, and the change from the same quarter a year before in the company's own currency.</p>
        ${list(rows.map(firmRow))}
        <p class="note">Information only, not investment advice. Figures in other currencies are turned into dollars at the US Treasury rate for the end of the quarter.</p>`;
    },
    logistics() {
      flows([]);
      if (!bank) return missing('Logistics');
      const m = MEASURES[measure];
      const s = shade((iso) => (measure === 'calls' ? ships?.by_country[iso]?.[0] : bank.measures[measure][iso]?.[0]) ?? null);
      const ind = s.top.findIndex(([iso]) => iso === 'IND');
      ui.head({ path: [['World trade', 'overview']], title: 'Logistics', sub: m.title, stats: [['Top country', s.top.length ? nameOf(s.top[0][0]) : 'n/a'], ...(ind >= 0 ? [['India', m.fmt(s.top[ind][1])], ['India ranks', `${1 + s.top.filter(([, v]) => v > s.top[ind][1]).length} of ${s.top.length}`]] : [])] });
      key(m.label, ramp(s, m.fmt), m.about);
      return `
        <div class="field"><label for="t-measure">Colour by</label><select id="t-measure">${Object.entries(MEASURES).filter(([id]) => id !== 'calls' || ships).map(([id, x]) => `<option value="${id}" ${id === measure ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></div>
        <h3>Top 15</h3>
        ${bar(s.top.slice(0, 15), 'country', m.fmt)}
        <p class="note">${measure === 'calls' ? `Four weeks to ${date(ships.ports_to)}.` : 'The latest year each country has; the country card names the year.'}</p>`;
    },
  };
  const growth = (v) => (v.length > 1 && v[0] ? `${v.at(-1) >= v[0] ? 'up' : 'down'} ${Math.round(Math.abs((100 * (v.at(-1) - v[0])) / v[0]))}%` : 'n/a');
  const sorted = (s) => Object.entries(meds.countries).sort((a, b) => b[1][s].at(-1) - a[1][s].at(-1));
  const top1 = (s) => {
    const [iso, d] = sorted(s)[0];
    return `${nameOf(iso)}, ${money(d[s].at(-1))}`;
  };
  const rankOf = (iso, s) => 1 + sorted(s).findIndex(([i]) => i === iso);

  // ---------- details ----------
  function focus(iso) {
    for (const [id, p] of land) map.setFeatureState({ source: 't-land', id: p.n }, { on: id === iso });
  }
  const near = (at, zoom) => flyTo(map, { center: at, zoom: Math.max(zoom, Math.min(map.getZoom(), 4.5)) });
  const cards = {
    passage(id, fly) {
      const p = passages.find((x) => x.id === id);
      if (!p) return false;
      if (fly) near(p.at, 3.2);
      const kinds = Object.entries({ container: 'Container ships', tanker: 'Tankers', bulk: 'Dry bulk (grain, ore, coal)', general: 'General cargo', roro: 'Vehicle carriers' }).map(([t, n]) => [n, p.kinds[t]]).sort((a, b) => b[1] - a[1]);
      const pts = Object.entries(p.months);
      const years = {};
      for (const [m, v] of pts) (years[m.slice(0, 4)] ||= []).push(v);
      ui.showDetail(p.name, `
        <p><strong>${perDay(p.ships)} ships a day</strong>, ${words(p.change)}${p.ago != null ? ` (${perDay(p.ago)} then)` : ''}.</p>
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
      ui.showDetail(`Port of ${p.name}`, `<p><strong>${p.calls.toLocaleString('en-GB')} ships</strong> called in four weeks, ${words(ch)}.</p>
        ${kv([['Country', nameOf(p.iso)], ['Container ships', p.boxes.toLocaleString('en-GB')], ['Tankers', p.tankers.toLocaleString('en-GB')], ['Goods in (estimate)', `${big(p.inn * 1000)} tonnes`], ['Goods out (estimate)', `${big(p.out * 1000)} tonnes`]])}
        <p class="note">Four weeks to ${date(ships.ports_to)}. Source: IMF PortWatch.</p>`);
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
      if (d) flows([...d.to.map(([b, v]) => [iso, b, v]), ...d.from.map(([a, v]) => [a, iso, v])]);
      const b = (m) => bank?.measures[m][iso];
      const calls = ships?.by_country[iso];
      const here = companies.filter((f) => f.country === iso);
      const part = (rows) => list(rows.slice(0, 5).map(([i, v]) => row('country', i, nameOf(i), '', '', money(v))));
      const covered = COUNTRIES.find((x) => (iso === 'IND' ? x.code === '' : x.iso3 === iso || { SGP: 'sg', NZL: 'nz', AUS: 'au' }[iso] === x.code));
      const facts = [
        ...(d ? [...[['x', 'sold abroad'], ['m', 'bought']].filter(([s]) => d[s].at(-1) >= 0.05).map(([s, t]) => [`Medicine ${t} (${year})`, `${money(d[s].at(-1))}, number ${rankOf(iso, s)}`])] : []),
        ...(b('lpi') ? [[`Logistics score (${b('lpi')[1]})`, `${b('lpi')[0].toFixed(1)} of 5`]] : []),
        ...(b('boxes') ? [[`Containers through its ports (${b('boxes')[1]})`, big(b('boxes')[0])]] : []),
        ...(b('air') && b('air')[0] >= 1 ? [[`Air cargo (${b('air')[1]})`, MEASURES.air.fmt(b('air')[0])]] : []),
        ...(calls ? [['Ships calling, last four weeks', `${calls[0].toLocaleString('en-GB')}${calls[1] ? `, ${words((100 * (calls[0] - calls[1])) / calls[1])}` : ''}`]] : []),
      ];
      ui.showDetail(p.name, `${facts.length ? kv(facts) : '<p class="note">No trade figures for this place in these sources.</p>'}
        ${d?.to.length ? `<h3>Sells medicine to</h3>${part(d.to)}` : ''}
        ${d?.from.length ? `<h3>Buys medicine from</h3>${part(d.from)}` : ''}
        ${here.length ? `<h3>Companies based here</h3>${list(here.slice(0, 6).map(firmRow))}` : ''}
        ${covered ? `<p><button type="button" class="link" data-map="${covered.code}">Open the pharmacy map of ${esc(covered.name)}</button></p>` : ''}`);
      return true;
    },
  };
  function pick(kind, id, fly = true) {
    if (picked?.[0] === 'country') focus(null);
    const had = picked?.[0] === 'country';
    picked = [kind, id];
    if (!cards[kind]?.(id, fly)) picked = null;
    if (had && picked?.[0] !== 'country') redrawFlows();
    save();
    return !!picked;
  }
  const redrawFlows = () => flows(view === 'medicines' || view === 'overview' ? meds?.flows || [] : [], view === 'overview' ? 25 : 60);

  // ---------- putting it together ----------
  const tabs = el('tools');
  tabs.setAttribute('aria-label', 'World trade views');
  tabs.innerHTML = VIEWS.map(([id, name, pic]) => `<button type="button" data-view="${id}">${icon(pic)}<span>${name}</span></button>`).join('');
  map.signal.addEventListener('abort', () => (tabs.innerHTML = ''));

  function save() {
    if (map.signal.aborted) return;
    const q = new URLSearchParams({ view: 'trade', ...(view !== 'overview' ? { tab: view } : {}), ...(picked ? { pick: picked.join(':') } : {}) });
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q.toString().replace(/%3A/g, ':')}`);
  }
  function paint() {
    ui.layerList.innerHTML = draw[view]();
    ui.crumbs.querySelectorAll('button[data-go]').forEach((b) => (b.dataset.view = b.dataset.go));
    vis('t-pass', view === 'overview' || view === 'shipping');
    vis('t-pass-name', view === 'overview' || view === 'shipping');
    vis('t-ports', view === 'shipping');
    vis('t-firms', view === 'companies');
    vis('t-firm-name', view === 'companies');
    const only = ['==', ['get', 'group'], group];
    map.setFilter('t-firm-name', only);
    map.setPaintProperty('t-firms', 'circle-opacity', ['case', only, 0.92, 0.22]);
    tabs.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.view === view);
      b.setAttribute('aria-pressed', String(b.dataset.view === view));
      if (b.dataset.view === view) tabs.parentNode.scrollTo({ left: b.offsetLeft - 60, behavior: 'smooth' }); // phones: keep the open view's button in sight
    });
    pressure(el('t-pressure'));
    save();
  }
  function show(to, { fly = true } = {}) {
    view = to;
    picked = null;
    focus(null);
    ui.hideDetail();
    paint();
    el('panel-body').scrollTo({ top: 0 });
    const [lng, lat] = VIEWS.find((v) => v[0] === to)[3];
    if (fly) flyTo(map, globeView({ lng, lat }));
  }
  const clicks = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.view) show(b.dataset.view);
    else if (b.dataset.pick) {
      const i = b.dataset.pick.indexOf(':');
      pick(b.dataset.pick.slice(0, i), b.dataset.pick.slice(i + 1));
    } else if (b.dataset.side) {
      side = b.dataset.side;
      paint();
    } else if (b.dataset.group) {
      group = b.dataset.group;
      paint();
    } else if (b.dataset.map != null) goToCountry(b.dataset.map);
  };
  for (const host of [tabs, el('panel')]) host.addEventListener('click', clicks, { signal: map.signal });
  ui.layerList.addEventListener('change', (e) => {
    if (e.target.id !== 't-measure') return;
    measure = e.target.value;
    paint();
    el('t-measure').focus();
  }, { signal: map.signal });
  window.addEventListener('ad:detail-closed', () => {
    const was = picked;
    picked = null;
    focus(null);
    if (was?.[0] === 'country') redrawFlows();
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
    if (!g) return null;
    const iso = g.properties.id;
    const v = view === 'medicines' ? meds?.countries[iso] && money(meds.countries[iso][side].at(-1)) : view === 'logistics' ? (measure === 'calls' ? ships?.by_country[iso]?.[0] : bank?.measures[measure][iso]?.[0]) : null;
    return ['country', iso, v == null || v === undefined ? nameOf(iso) : `${nameOf(iso)}: ${view === 'logistics' ? MEASURES[measure].fmt(v) : v}`];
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
    map.setPaintProperty('t-flows', 'line-color', k.flow);
    map.setPaintProperty('t-ports', 'circle-color', k.port);
    map.setPaintProperty('t-pass', 'circle-color', tone('change'));
    map.setPaintProperty('t-firms', 'circle-color', ['match', ['get', 'group'], 'maker', k.maker, 'seller', k.seller, k.mover]);
    for (const id of ['t-ports', 't-pass', 't-firms']) map.setPaintProperty(id, 'circle-stroke-color', k.ring);
    for (const id of ['t-names', 't-pass-name', 't-firm-name']) for (const [p, v] of Object.entries(text())) map.setPaintProperty(id, p, v);
    paint();
  }, map.signal);

  el('soon').innerHTML = [
    ['Live ship positions', 'free live tracking for the whole world does not exist; these counts are updated weekly'],
    ['Medicines on their own at sea', 'open data shows how much cargo moves, not what is inside each container'],
    ['Medicine trade by month', 'the open world table is yearly; months are published country by country'],
    ['More companies', 'large private companies do not publish quarterly results'],
  ].map(([t, why]) => `<li><strong>${esc(t)}</strong><span>${esc(why)}</span></li>`).join('');
  if (ships) addCredit('t-ships', 'Shipping: International Monetary Fund, <a href="https://portwatch.imf.org" target="_blank" rel="noopener">PortWatch</a>, averaged and added up for this map');
  if (ships?.pressure) addCredit('t-gscpi', 'Supply chain pressure: Federal Reserve Bank of New York, Global Supply Chain Pressure Index, https://www.newyorkfed.org/research/policy/gscpi. Content from the New York Fed subject to the Terms of Use at newyorkfed.org. Not an official estimate of the New York Fed');
  if (meds) addCredit('t-baci', 'Medicine trade: CEPII, <a href="https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37" target="_blank" rel="noopener">BACI</a> (Etalab Open Licence 2.0), based on UN Comtrade, product group HS 30');
  if (companies.length) addCredit('t-sec', 'Company results: US Securities and Exchange Commission (EDGAR) and the companies\' own reports; exchange rates: US Treasury');
  if (bank) addCredit('t-wb', 'Logistics: World Bank, World Development Indicators (CC BY 4.0)');
  addCredit('t-land', 'Borders: Survey of India for India, Natural Earth elsewhere');

  paint();
  if (start.pick) {
    const i = start.pick.indexOf(':');
    pick(start.pick.slice(0, i), start.pick.slice(i + 1));
  }

  // For the search box: routes, ports, companies and countries by name.
  function find(q, norm) {
    const hit = (n) => norm(n).split(' ').some((w, i, all) => all.slice(i).join(' ').startsWith(q));
    return [
      ...passages.filter((p) => hit(p.name)).slice(0, 3).map((p) => ({ pic: 'trade', label: p.name, sub: 'Sea route', run: () => go('shipping', 'passage', p.id) })),
      ...companies.filter((f) => hit(f.name)).slice(0, 4).map((f) => ({ pic: 'firm', label: f.name, sub: GROUPS[f.group], run: () => go('companies', 'firm', f.id) })),
      ...ports.filter((p) => hit(p.name)).slice(0, 3).map((p) => ({ pic: 'pin', label: p.name, sub: `Port, ${nameOf(p.iso)}`, run: () => go('shipping', 'port', p.name) })),
      ...[...land.values()].filter((p) => hit(p.name)).slice(0, 4).map((p) => ({ pic: 'globe', label: `${p.name}: trade`, sub: 'World trade', run: () => pick('country', p.id) })),
    ];
  }
  function go(to, kind, id) {
    if (view !== to && !(to === 'shipping' && kind === 'passage' && view === 'overview')) show(to, { fly: false });
    if (kind === 'firm') {
      group = companies.find((f) => f.id === id).group;
      paint();
    }
    pick(kind, id);
  }
  return { show, pick, find, get view() { return view; }, data: { ships, meds, firms, bank } };
}
