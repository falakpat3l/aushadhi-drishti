// Moving between countries: the country search, clicking a country on the
// globe, and a seamless flight from one country's page to the next.
//
// How the flight stays seamless across a page load:
// 1. The old page fades its data off the globe and flies to the next country.
// 2. It saves a still picture of the plain globe and where the camera is.
// 3. The new page shows that picture at once (see index.html), starts its map
//    at the same spot, and fades the picture out once its own data is drawn.
// 4. Then it zooms in.
import { mapColors, onThemeChange } from './theme.js';

import catalog from './catalog.json';
import { fetchJSON } from './data.js';

// Every place the map covers (src/catalog.json, shared with the data build).
export const COUNTRIES = catalog.countries.map(({ osm, ...k }) => k);

const FLIGHT_KEY = 'ad-flight';
const RECENT_KEY = 'ad-recent';
const OVERVIEW_ZOOM = 2.2;
const BASE = ['sea', 'world-land']; // layers that stay while the data fades
let leaving = false;
let markPicked = () => {};

const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();

// A country named in some text ("uae", "Sri Lanka", "UK"), or null.
export function findCountry(text) {
  const q = norm(text);
  if (!q) return null;
  return COUNTRIES.find((k) => [k.name, k.short, ...(k.aliases || [])].filter(Boolean).some((n) => norm(n) === q)) || null;
}

function recent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((c) => COUNTRIES.some((k) => k.code === c));
  } catch {
    return [];
  }
}
function remember(code) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([code, ...recent().filter((c) => c !== code)].slice(0, 4)));
  } catch {
    /* private mode: no recent list */
  }
}

// A search box for countries, with India and the last few countries as
// buttons under it. Countries whose data did not build this week are listed
// as coming soon.
export function countryPicker(el, current, map) {
  const here = COUNTRIES.find((k) => k.code === current) || COUNTRIES[0];
  remember(here.code);
  let ready = new Set(['', current]);
  el.innerHTML = `<div class="cpick">
      <label class="field-label" for="cpick-q">Country</label>
      <div class="cpick-box">
        <input id="cpick-q" type="search" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="cpick-list" placeholder="Search a country (${COUNTRIES.length} places)" />
      </div>
      <ul id="cpick-list" class="cpick-list" role="listbox" hidden></ul>
      <div class="cpick-chips" aria-label="Recent countries"></div>
    </div>`;
  const input = el.querySelector('input');
  const list = el.querySelector('.cpick-list');
  const chips = el.querySelector('.cpick-chips');
  let shown = [];
  let active = 0;

  const label = (k) => k.short || k.name;
  function drawChips(pick = here.code) {
    const codes = [...new Set([pick, '', ...recent()])].slice(0, 5);
    chips.innerHTML = codes.map((c) => COUNTRIES.find((k) => k.code === c)).filter(Boolean)
      .map((k) => `<button type="button" data-code="${k.code}" aria-pressed="${k.code === pick}"${k.short ? ` title="${k.name}"` : ''}>${label(k)}</button>`).join('');
  }
  function drawList() {
    const q = norm(input.value);
    shown = COUNTRIES.filter((k) => !q || [k.name, k.short, k.group, ...(k.aliases || [])].filter(Boolean).some((n) => norm(n).includes(q)))
      .sort((a, b) => Number(ready.has(b.code)) - Number(ready.has(a.code)) || a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
    active = Math.max(0, shown.findIndex((k) => ready.has(k.code)));
    let group = null;
    list.innerHTML = shown.length ? shown.map((k, i) => {
      const head = !q && k.group !== group && ready.has(k.code) ? `<li class="cpick-group" role="presentation">${k.group}</li>` : '';
      group = k.group;
      const ok = ready.has(k.code);
      return `${head}<li role="option" id="cpick-${i}" data-i="${i}" aria-selected="${i === active}" aria-disabled="${!ok}" class="${k.code === current ? 'here' : ''}">${k.name}${ok ? '' : ' <small>coming soon</small>'}${k.code === current ? ' <small>open now</small>' : ''}</li>`;
    }).join('') : '<li class="cpick-none" role="presentation">No country by that name yet</li>';
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  }
  function choose(k) {
    if (!k || !ready.has(k.code)) return;
    close();
    input.value = '';
    if (k.code !== current) goToCountry(k.code, map);
  }
  input.addEventListener('focus', drawList);
  input.addEventListener('input', drawList);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) drawList();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      for (let i = active + step; i >= 0 && i < shown.length; i += step) if (ready.has(shown[i].code)) { active = i; break; }
      list.querySelectorAll('[role=option]').forEach((li) => li.setAttribute('aria-selected', String(Number(li.dataset.i) === active)));
      list.querySelector(`#cpick-${active}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(findCountry(input.value) || shown[active]);
    } else if (e.key === 'Escape') {
      close();
      input.blur();
    }
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // keep the box focused while picking
  list.addEventListener('pointerover', (e) => {
    const li = e.target.closest('li[data-i]');
    if (li && ready.has(shown[Number(li.dataset.i)]?.code)) prefetchCountry(shown[Number(li.dataset.i)].code);
  });
  chips.addEventListener('pointerover', (e) => {
    const b = e.target.closest('button[data-code]');
    if (b) prefetchCountry(b.dataset.code);
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-i]');
    if (li) choose(shown[Number(li.dataset.i)]);
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-code]');
    if (b && b.dataset.code !== current) goToCountry(b.dataset.code, map);
  });
  markPicked = (code) => drawChips(code);
  drawChips();
  // Which countries built this week (the others show as coming soon).
  fetch(`${import.meta.env.BASE_URL}data/world/countries.json`).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (d) ready = new Set(['', current, ...d.countries.map((k) => k.code)]);
    if (!list.hidden) drawList();
  }).catch(() => {});
  return { findCountry };
}

// Start downloading a country's files early (on hover, focus or the first
// tap), so its page opens from the browser cache instead of waiting.
const warmed = new Set();
export function prefetchCountry(code) {
  if (code == null || warmed.has(code)) return;
  warmed.add(code);
  const base = import.meta.env.BASE_URL;
  const files = code
    ? ['meta.json', 'regions.geojson', 'points.json', 'basemap.json'].map((f) => `${base}data/world/${code}/${f}`)
    : [`${base}data/meta.json`, `${base}data/districts.geojson`, `${base}data/states.geojson`, `${base}basemap/india-basemap.json`];
  for (const f of files) fetch(f, { priority: 'low' }).catch(() => {});
}

// Fly to another country and open its page. `area` opens one European country.
export function goToCountry(code, map, area = null) {
  if (leaving) return;
  leaving = true;
  prefetchCountry(code);
  const to = COUNTRIES.find((k) => k.code === code) || COUNTRIES[0];
  const url = new URL(window.location.href);
  url.searchParams.delete('area');
  if (code) url.searchParams.set('country', code);
  else url.searchParams.delete('country');
  if (area) url.searchParams.set('area', area);
  const go = () => window.location.assign(url.toString());
  markPicked(code);
  document.getElementById('hop-tip')?.remove();
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!map || calm) return go();

  document.body.classList.add('leaving');
  fadeData(map);
  map.setMaxBounds(null);
  map.setMinZoom(1);
  const from = map.getCenter();
  const far = Math.min(1, distanceKm([from.lng, from.lat], to.center) / 9000);
  map.flyTo({ center: to.center, zoom: OVERVIEW_ZOOM, bearing: 0, duration: 500 + far * 350, curve: 1.3, easing: easeInOut, essential: true });
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    saveFlight(map, to);
    go();
  };
  map.once('moveend', () => {
    map.once('render', finish); // the picture is taken right after a frame is drawn
    map.triggerRepaint();
  });
  setTimeout(finish, 2000); // in case the map never reports the end
}

// Turn every data layer transparent, leaving the plain globe.
function fadeData(map) {
  const props = { fill: ['fill-opacity'], line: ['line-opacity'], circle: ['circle-opacity', 'circle-stroke-opacity'], symbol: ['text-opacity', 'icon-opacity'] };
  for (const layer of map.getStyle().layers) {
    if (BASE.includes(layer.id)) continue;
    for (const p of props[layer.type] || []) {
      map.setPaintProperty(layer.id, `${p}-transition`, { duration: 250, delay: 0 });
      map.setPaintProperty(layer.id, p, 0);
    }
  }
}

function saveFlight(map, to) {
  const flight = { center: to.center, zoom: map.getZoom(), name: to.name, theme: document.documentElement.dataset.theme, at: Date.now() };
  try {
    flight.snap = snapshot(map);
  } catch {
    /* no picture: the new page simply starts on its own globe */
  }
  try {
    sessionStorage.setItem(FLIGHT_KEY, JSON.stringify(flight));
  } catch {
    try {
      delete flight.snap;
      sessionStorage.setItem(FLIGHT_KEY, JSON.stringify(flight));
    } catch {
      /* private mode: no flight on arrival */
    }
  }
}

// A still of the map, at no more than 1.5x screen size to keep it small.
function snapshot(map) {
  const gl = map.getCanvas();
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  const out = document.createElement('canvas');
  out.width = Math.round(gl.clientWidth * scale);
  out.height = Math.round(gl.clientHeight * scale);
  const ctx = out.getContext('2d');
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor; // space around the globe
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(gl, 0, 0, out.width, out.height);
  return out.toDataURL('image/jpeg', 0.85);
}

// Called on load: where the flight left off (or null when there was none).
export function arrivingFlight() {
  try {
    const f = JSON.parse(sessionStorage.getItem(FLIGHT_KEY) || 'null');
    sessionStorage.removeItem(FLIGHT_KEY);
    return f && Date.now() - f.at < 15000 ? f : null;
  } catch {
    return null;
  }
}

// Once the new page's data is drawn: fade the still picture away, then zoom in.
export function arrive(map, zoomIn) {
  let done = false;
  const start = () => {
    if (done) return;
    done = true;
    const snap = document.getElementById('arrive-snap');
    document.body.classList.remove('arriving');
    if (snap) {
      snap.classList.add('gone');
      setTimeout(() => snap.remove(), 300);
    }
    zoomIn();
  };
  // Start as soon as the new data is drawn; do not wait for every far-off tile.
  map.once('idle', start);
  map.once('render', () => requestAnimationFrame(start));
  setTimeout(start, 1200);
}

// If the data cannot load, still take the picture away.
export function clearArrival() {
  document.body.classList.remove('arriving');
  document.getElementById('arrive-snap')?.remove();
}

// Plain land for the whole world, drawn under everything, so a flight
// between countries passes over continents, not empty sea.
export async function addWorldLand(map, beforeId) {
  const data = await fetchJSON(`${import.meta.env.BASE_URL}basemap/world-land.json`);
  map.addSource('world-land', { type: 'geojson', data });
  map.addLayer({ id: 'world-land', type: 'fill', source: 'world-land', paint: { 'fill-color': mapColors().neighbour } }, beforeId);
  onThemeChange(() => map.setPaintProperty('world-land', 'fill-color', mapColors().neighbour));
}

// The other countries on the globe: a marked dot and name for each, and their
// outlines, which light up on hover. Click or tap one to fly there.
export async function addCountryHops(map, current) {
  const shapes = await fetchJSON(`${import.meta.env.BASE_URL}basemap/world-countries.json`);
  shapes.features = shapes.features.filter((f) => f.properties.code !== current);
  const pins = COUNTRIES.filter((k) => k.code !== current).map((k) => ({ type: 'Feature', properties: { code: k.code, name: k.short || k.name }, geometry: { type: 'Point', coordinates: k.center } }));
  map.addSource('hops', { type: 'geojson', data: shapes });
  map.addSource('hop-pins', { type: 'geojson', data: { type: 'FeatureCollection', features: pins } });
  const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0f8a7a';
  const hovered = ['boolean', ['feature-state', 'hover'], false];
  map.addLayer({ id: 'hop-fill', type: 'fill', source: 'hops', paint: { 'fill-color': accent(), 'fill-opacity': ['case', hovered, 0.22, 0] } });
  map.addLayer({ id: 'hop-line', type: 'line', source: 'hops', paint: { 'line-color': accent(), 'line-width': 1.4, 'line-opacity': ['case', hovered, 1, 0] } });
  map.addLayer({ id: 'hop-halo', type: 'circle', source: 'hop-pins', maxzoom: 5.5, paint: { 'circle-color': accent(), 'circle-opacity': 0.18, 'circle-radius': 12 } });
  map.addLayer({ id: 'hop-dot', type: 'circle', source: 'hop-pins', maxzoom: 5.5, paint: { 'circle-color': accent(), 'circle-radius': 5, 'circle-stroke-color': mapColors().land, 'circle-stroke-width': 2 } });
  map.addLayer({
    id: 'hop-name', type: 'symbol', source: 'hop-pins', maxzoom: 5.5,
    layout: { 'text-field': ['upcase', ['get', 'name']], 'text-font': ['NotoSans-Medium'], 'text-size': 11, 'text-letter-spacing': 0.1, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-optional': true },
    paint: { 'text-color': mapColors().label, 'text-halo-color': mapColors().labelHalo, 'text-halo-width': 1.6 },
  });
  onThemeChange(() => {
    const c = mapColors();
    for (const id of ['hop-fill', 'hop-halo', 'hop-dot']) map.setPaintProperty(id, id === 'hop-fill' ? 'fill-color' : 'circle-color', accent());
    map.setPaintProperty('hop-line', 'line-color', accent());
    map.setPaintProperty('hop-dot', 'circle-stroke-color', c.land);
    map.setPaintProperty('hop-name', 'text-color', c.label);
    map.setPaintProperty('hop-name', 'text-halo-color', c.labelHalo);
  });

  const tip = document.createElement('div');
  tip.id = 'hop-tip';
  tip.className = 'hop-tip';
  tip.hidden = true;
  document.querySelector('.stage').append(tip);
  let hover = null;
  const at = (point) => {
    const box = [[point.x - 8, point.y - 8], [point.x + 8, point.y + 8]];
    return map.queryRenderedFeatures(box, { layers: ['hop-dot', 'hop-name'] })[0] || map.queryRenderedFeatures(point, { layers: ['hop-fill'] })[0];
  };
  const setHover = (id) => {
    if (hover === id) return;
    if (hover != null) map.setFeatureState({ source: 'hops', id: hover }, { hover: false });
    hover = id;
    if (hover != null) map.setFeatureState({ source: 'hops', id: hover }, { hover: true });
  };
  map.on('mousemove', (e) => {
    if (leaving) return;
    const f = at(e.point);
    if (!f) {
      if (!tip.hidden) {
        tip.hidden = true;
        map.getCanvas().style.cursor = '';
      }
      return setHover(null);
    }
    // Over a dot or name too, light up that country's outline.
    const outline = f.source === 'hops' ? f : map.queryRenderedFeatures(e.point, { layers: ['hop-fill'] })[0];
    setHover(outline?.id ?? null);
    const p = f.properties;
    const name = COUNTRIES.find((k) => k.code === p.code)?.name;
    tip.textContent = p.area ? `${p.name} · open ${name} →` : `Open ${name} →`;
    prefetchCountry(p.code);
    tip.style.transform = `translate(${e.point.x + 14}px, ${e.point.y + 14}px)`;
    tip.hidden = false;
    map.getCanvas().style.cursor = 'pointer';
  });
  map.getCanvas().addEventListener('mouseleave', () => {
    tip.hidden = true;
    setHover(null);
  });
  map.on('click', (e) => {
    const f = at(e.point);
    if (f) goToCountry(f.properties.code, map, f.properties.area || null);
  });
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function distanceKm([lng1, lat1], [lng2, lat2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
