// The part of the globe that is always there: plain land, and a dot and name
// for every country the map covers. Point at one to light it up, tap it to go.
import { mapColors, onThemeChange } from './theme.js';
import catalog from './catalog.json';
import { fetchJSON, loadJSON, preload } from './data.js';

// Every place the map covers (src/catalog.json, shared with the data build).
// Every other country is added from the weekly build (pipeline/atlas.py) once
// `ready` has loaded; it never changes after that.
export const COUNTRIES = catalog.countries.map(({ osm, ...k }) => k);
export const isEurope = (k) => /Europe/.test(k.group || '') && k.code !== 'eu';
export const countryBy = (code) => COUNTRIES.find((k) => k.code === code) || COUNTRIES[0];

const RECENT_KEY = 'ad-recent';
export const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const names = (k) => [k.name, k.short, ...(k.aliases || [])].filter(Boolean).map(norm);

// A country named in some text ("uae", "Sri Lanka", "UK"), or null.
export function findCountry(text) {
  const q = norm(text);
  return (q && COUNTRIES.find((k) => names(k).includes(q))) || null;
}
// Countries whose name starts with, or contains, what was typed so far.
export function matchCountries(text) {
  const q = norm(text);
  if (!q) return COUNTRIES;
  const rank = (k) => (names(k).some((n) => n.startsWith(q)) ? 0 : q.length > 2 && names(k).some((n) => n.includes(q)) ? 1 : 2);
  return COUNTRIES.map((k) => [rank(k), k]).filter(([r]) => r < 2).sort((a, b) => a[0] - b[0]).map(([, k]) => k);
}

export function recent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((c) => COUNTRIES.some((k) => k.code === c));
  } catch {
    return [];
  }
}
export function remember(code) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([code, ...recent().filter((c) => c !== code)].slice(0, 5)));
  } catch {
    /* private mode: no recent list */
  }
}

// Which countries have data this week. The rest are listed as coming soon.
export const ready = loadJSON('world/countries.json').then((d) => {
  for (const k of d.countries) if (k.bbox && !COUNTRIES.some((x) => x.code === k.code)) COUNTRIES.push({ ...k, kind: 'atlas' });
  return new Set(['', ...d.countries.map((k) => k.code)]);
}).catch(() => new Set(COUNTRIES.map((k) => k.code)));

// main.js sets what happens when a country is picked.
let open = () => {};
export const onGo = (fn) => (open = fn);
export const goToCountry = (code, opts) => open(code, opts);

export async function addWorld(map) {
  const base = import.meta.env.BASE_URL;
  const [land, all, live] = await Promise.all([fetchJSON(`${base}basemap/world-land.json`), fetchJSON(`${base}basemap/world-trade.json`), ready]);
  // Every country that has its own map, by its three-letter code.
  const byIso = new Map(COUNTRIES.filter((k) => live.has(k.code)).map((k) => [k.code === '' ? 'IND' : k.iso3 || { sg: 'SGP', nz: 'NZL', au: 'AUS' }[k.code], k]));
  const shapes = { type: 'FeatureCollection', features: all.features.filter((f) => byIso.has(f.properties.id)).map((f) => {
    const k = byIso.get(f.properties.id);
    return { ...f, properties: { code: k.code, name: k.name, eu: isEurope(k) } };
  }) };
  const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0b7d6e';
  const hovered = ['boolean', ['feature-state', 'hover'], false];
  const c = mapColors();
  const pins = COUNTRIES.filter((k) => live.has(k.code) && k.code !== 'eu').map((k) => ({ type: 'Feature', properties: { code: k.code, name: k.short || k.name, eu: isEurope(k), rank: k.kind === 'atlas' ? 1e10 - (k.people || 0) : 0, own: k.kind !== 'atlas' }, geometry: { type: 'Point', coordinates: k.center } }));

  map.addSource('world-land', { type: 'geojson', data: land, tolerance: 0.6, maxzoom: 6 });
  map.addLayer({ id: 'world-land', type: 'fill', source: 'world-land', paint: { 'fill-color': c.neighbour } });
  map.addSource('hops', { type: 'geojson', data: shapes, maxzoom: 6 });
  map.addSource('hop-pins', { type: 'geojson', data: { type: 'FeatureCollection', features: pins } });
  map.addLayer({ id: 'hop-fill', type: 'fill', source: 'hops', maxzoom: 7, paint: { 'fill-color': accent(), 'fill-opacity': ['case', hovered, 0.28, 0.05] } });
  map.addLayer({ id: 'hop-line', type: 'line', source: 'hops', maxzoom: 7, paint: { 'line-color': accent(), 'line-width': ['case', hovered, 1.6, 0.7], 'line-opacity': ['case', hovered, 1, 0.34] } });
  map.addLayer({ id: 'hop-dot', type: 'circle', source: 'hop-pins', maxzoom: 6, paint: { 'circle-color': c.land, 'circle-radius': ['case', ['get', 'own'], 3.2, 1.8], 'circle-stroke-color': accent(), 'circle-stroke-width': ['case', ['get', 'own'], 1.8, 1.1] } });
  map.addLayer({
    id: 'hop-name', type: 'symbol', source: 'hop-pins', maxzoom: 6,
    layout: { 'text-field': ['get', 'name'], 'text-font': ['NotoSans-Medium'], 'text-size': 11, 'text-letter-spacing': 0.06, 'text-transform': 'uppercase', 'text-offset': [0, 0.8], 'text-anchor': 'top', 'text-padding': 7, 'symbol-sort-key': ['get', 'rank'] },
    paint: { 'text-color': c.label, 'text-halo-color': c.labelHalo, 'text-halo-width': 1.6 },
  });
  onThemeChange(() => {
    const k = mapColors();
    map.setPaintProperty('world-land', 'fill-color', k.neighbour);
    map.setPaintProperty('hop-fill', 'fill-color', accent());
    map.setPaintProperty('hop-line', 'line-color', accent());
    map.setPaintProperty('hop-dot', 'circle-color', k.land);
    map.setPaintProperty('hop-dot', 'circle-stroke-color', accent());
    map.setPaintProperty('hop-name', 'text-color', k.label);
    map.setPaintProperty('hop-name', 'text-halo-color', k.labelHalo);
  });

  // The open country has its own colours, so its dot and tint step aside.
  let quiet = false;
  function setCurrent(code) {
    quiet = code === 'trade';
    // The Europe page shows its countries itself.
    const f = code === 'eu' ? ['!', ['get', 'eu']] : ['!=', ['get', 'code'], code];
    for (const id of ['hop-fill', 'hop-line', 'hop-dot', 'hop-name']) {
      map.setFilter(id, f);
      map.setLayoutProperty(id, 'visibility', code === 'trade' ? 'none' : 'visible'); // World trade draws every country itself
    }
    light(null);
  }

  const tip = document.getElementById('hop-tip');
  const canvas = map.getCanvas();
  let lit = null;
  function light(id) {
    if (lit === id) return;
    if (lit != null) map.setFeatureState({ source: 'hops', id: lit }, { hover: false });
    lit = id;
    if (lit != null) map.setFeatureState({ source: 'hops', id: lit }, { hover: true });
  }
  const at = (point) => {
    const box = [[point.x - 8, point.y - 8], [point.x + 8, point.y + 8]];
    return map.queryRenderedFeatures(box, { layers: ['hop-dot', 'hop-name'] })[0] || map.queryRenderedFeatures(point, { layers: ['hop-fill'] })[0];
  };
  const hide = () => {
    if (!tip.classList.contains('on')) return;
    tip.classList.remove('on');
    canvas.style.cursor = map.__adCapture ? 'crosshair' : '';
    light(null);
  };
  // Mouse only, at most once per frame, and never while the globe is moving.
  let next = null;
  map.on('mousemove', (e) => {
    if (map.isMoving() || map.__adCapture || quiet) return hide();
    if (!next) requestAnimationFrame(look);
    next = e.point;
  });
  function look() {
    const point = next;
    next = null;
    if (!point || quiet || map.isMoving()) return;
    const f = at(point);
    if (!f) return hide();
    const outline = f.source === 'hops' ? f : map.queryRenderedFeatures(point, { layers: ['hop-fill'] })[0];
    light(outline?.id ?? null);
    const name = countryBy(f.properties.code).name;
    tip.textContent = f.properties.area ? `${f.properties.name}, open ${name}` : `Open ${name}`;
    tip.style.transform = `translate(${point.x + 14}px, ${point.y + 14}px)`;
    tip.classList.add('on');
    canvas.style.cursor = 'pointer';
    preload(f.properties.code).catch(() => {});
  }
  map.on('movestart', hide);
  canvas.addEventListener('mouseleave', hide);
  map.on('click', (e) => {
    if (map.__adCapture || quiet) return; // a tool, or the World trade map, is listening to taps
    const f = at(e.point);
    if (!f) return;
    e.preventDefault(); // the open country should not also answer this tap
    hide();
    goToCountry(f.properties.code, { area: f.properties.area || null });
  });
  return { setCurrent };
}
