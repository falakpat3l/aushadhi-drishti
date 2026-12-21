// Tools in the style of God's Eye View, for the pharmacy map:
//   Search    a pincode, district, state or coordinates flies there (no geocoder, no key)
//   Nearby    tap a spot (or use your location): what is within 1 to 25 km
//   Draw      tap corners to draw an area: people, Kendras and outlets inside it
//   Inspect   what the current view holds, with nothing selected
// The numbers come from src/analysis.js, which the MCP server shares.
import { loadJSON } from './data.js';
import { esc } from './ui.js';
import { readPlace, nearby, areaSummary, viewSummary, circle, polygonFrom, pincodeRows, bboxOf, KIND_LABELS } from './analysis.js';

const EMPTY = { type: 'FeatureCollection', features: [] };
const RADII = [1, 2, 5, 10, 25];
const n = (v) => (v == null ? 'n/a' : Number(v).toLocaleString('en-IN'));
const coord = ([lon, lat]) => `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
const rows = (list) => `<table class="kv">${list.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join('')}</table>`;

export function setupTools(map, ui, layers) {
  const panel = document.getElementById('tools');
  const bar = document.getElementById('tool-bar');
  const features = layers.districts.features;
  let mode = null; // 'nearby', 'draw' or null
  let radius = 5;
  let corners = [];
  let near = null; // last Nearby centre
  let shape = null; // last finished shape (list of corners)
  let pinShown = null; // pincode opened from search
  window.addEventListener('ad:change', () => (pinShown = null)); // moving on elsewhere forgets it
  const listeners = new Set();
  const changed = () => listeners.forEach((fn) => fn());

  // ---- map layers for the tools: a shape, a circle and a point ----
  map.addSource('tool-shape', { type: 'geojson', data: EMPTY });
  map.addSource('tool-points', { type: 'geojson', data: EMPTY });
  map.addLayer({ id: 'tool-fill', type: 'fill', source: 'tool-shape', paint: { 'fill-color': '#2d68d8', 'fill-opacity': 0.12 } });
  map.addLayer({ id: 'tool-line', type: 'line', source: 'tool-shape', paint: { 'line-color': '#2d68d8', 'line-width': 2, 'line-dasharray': [2, 1.5] } });
  map.addLayer({ id: 'tool-dots', type: 'circle', source: 'tool-points', paint: { 'circle-radius': 5, 'circle-color': '#2d68d8', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
  const setShape = (geoms) => map.getSource('tool-shape').setData({ type: 'FeatureCollection', features: geoms.map((g) => ({ type: 'Feature', properties: {}, geometry: g })) });
  const setDots = (pts) => map.getSource('tool-points').setData({ type: 'FeatureCollection', features: pts.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } })) });
  const clearDrawing = () => {
    setShape([]);
    setDots([]);
  };

  // ---- the data the tools need, loaded only when first used ----
  let pins = null;
  const loadPins = async () => (pins ||= pincodeRows(await loadJSON('pincodes.json').catch(() => ({ rows: [] }))));
  const statesNear = (box) => layers.meta.states.filter((s) => s.bbox[0] <= box[2] && box[0] <= s.bbox[2] && s.bbox[1] <= box[3] && box[1] <= s.bbox[3]);
  const pointsFor = (box) => Promise.all(statesNear(box).filter((s) => Object.values(s.counts).some((c) => c > 0)).map((s) => loadJSON(`states/${s.slug}/points.json`).catch(() => null))).then((l) => l.filter(Boolean));

  // ---- the panel buttons and the bar on the map ----
  panel.innerHTML = `
    <div class="tool-row" role="group" aria-label="Tools">
      <button type="button" data-tool="nearby">Nearby</button>
      <button type="button" data-tool="draw">Draw an area</button>
      <button type="button" data-tool="inspect">Inspect view</button>
      <button type="button" data-tool="share">Copy link</button>
    </div>
    <p class="note" id="tool-note">Tools work on the map of India. Your location, if you use it, stays in your browser.</p>`;
  const note = panel.querySelector('#tool-note');
  const say = (t) => (note.textContent = t);

  function setMode(m) {
    mode = m;
    map.__adCapture = !!m; // the map's own tap handler steps aside while a tool listens
    document.body.classList.toggle('tool-on', !!m); // the bar takes the title card's place
    panel.querySelectorAll('button[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === m));
    map.getCanvas().style.cursor = m ? 'crosshair' : '';
    if (m === 'draw') map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
    drawBar();
  }

  function drawBar() {
    if (!mode) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    bar.hidden = false;
    if (mode === 'nearby') {
      bar.innerHTML = `<span>Tap a spot to see what is within</span>
        <select aria-label="Distance">${RADII.map((r) => `<option value="${r}"${r === radius ? ' selected' : ''}>${r} km</option>`).join('')}</select>
        <button type="button" data-act="me">Near me</button><button type="button" data-act="done">Done</button>`;
    } else {
      const left = Math.max(0, 3 - corners.length);
      bar.innerHTML = `<span>${left ? `Tap the map to add corners (${left} more)` : `${corners.length} corners. Tap to add more, or finish`}</span>
        <button type="button" data-act="undo"${corners.length ? '' : ' disabled'}>Undo</button>
        <button type="button" data-act="finish"${corners.length >= 3 ? '' : ' disabled'}>Finish</button>
        <button type="button" data-act="cancel">Cancel</button>`;
    }
  }

  bar.addEventListener('change', (ev) => {
    if (ev.target.tagName !== 'SELECT') return;
    radius = Number(ev.target.value);
    if (near) runNearby(near);
  });
  bar.addEventListener('click', (ev) => {
    const act = ev.target.closest('button[data-act]')?.dataset.act;
    if (act === 'done') setMode(null);
    if (act === 'me') nearMe();
    if (act === 'undo') {
      corners.pop();
      sketch();
    }
    if (act === 'finish') finish();
    if (act === 'cancel') {
      corners = [];
      clearDrawing();
      setMode(null);
    }
  });

  panel.addEventListener('click', (ev) => {
    const t = ev.target.closest('button[data-tool]')?.dataset.tool;
    if (!t) return;
    if (t === 'inspect') return inspect();
    if (t === 'share') return copyLink();
    if (mode === t) return setMode(null);
    if (t === 'draw') {
      corners = [];
      shape = null;
      clearDrawing();
    }
    setMode(t);
    say(t === 'nearby' ? 'Tap anywhere in India. Pick the distance on the bar at the top of the map.' : 'Tap the map to place corners. Double-tap or press Finish to close the shape.');
  });

  map.on('click', (e) => {
    if (!mode) return;
    const pt = [e.lngLat.lng, e.lngLat.lat];
    if (mode === 'nearby') runNearby(pt);
    else {
      corners.push(pt);
      sketch();
    }
  });
  map.on('dblclick', (e) => {
    if (mode !== 'draw') return;
    e.preventDefault();
    if (corners.length >= 3) finish();
  });

  function sketch() {
    const geoms = corners.length >= 2 ? [corners.length >= 3 ? polygonFrom(corners) : { type: 'LineString', coordinates: corners }] : [];
    setShape(geoms);
    setDots(corners);
    drawBar();
  }

  // ---- Nearby ----
  async function runNearby(pt, { fly = false } = {}) {
    near = pt;
    setShape([circle(pt, radius)]);
    setDots([pt]);
    if (fly) map.flyTo({ center: pt, zoom: Math.max(map.getZoom(), radius <= 2 ? 12 : radius <= 5 ? 11 : 9.5), essential: true });
    ui.showDetail(`Within ${radius} km`, '<p class="note">Counting...</p>');
    const box = bboxOf(circle(pt, radius));
    const [points, pinList] = await Promise.all([pointsFor(box), loadPins()]);
    const r = nearby(pt, radius, { points, pins: pinList, features });
    const d = r.district;
    if (d && (!layers.state || layers.state.slug !== d.slug)) await layers.pickState(d.slug, { fly: false });
    layers.clearDistrict();
    const line = (kind) => {
      const k = r.kinds[kind];
      const nearest = k.nearest ? ` <small>nearest ${esc(k.nearest.name || k.nearest.type || 'one')}, ${k.nearest.km} km</small>` : '';
      return [KIND_LABELS[kind], `${n(k.count)}${nearest}`];
    };
    const have = (kind) => points.some((p) => (p[kind] || []).length);
    const list = [
      ['Where', d ? `${esc(d.name)}, ${esc(d.state)}` : 'outside the districts on this map'],
      ...['gov', 'pharmacy', 'hospital', 'jak'].filter(have).map(line),
      ['Pincode areas (centre within reach)', n(r.pincode_count)],
    ];
    if (d) list.push([`Jan Aushadhi Kendras in ${esc(d.name)} district`, `${n(d.jak_official)} <small>official count</small>`]);
    const pinsHtml = r.pincodes.length ? `<p class="note">Closest pincodes: ${r.pincodes.map((p) => `${esc(p.pincode)} ${esc(p.office)} (${p.km} km)`).join(', ')}.</p>` : '';
    const missing = ['pharmacy', 'jak'].filter((k) => !have(k));
    const gaps = missing.length ? `<p class="note">Not in this build: ${missing.map((k) => esc(KIND_LABELS[k].toLowerCase())).join(' and ')}. ${missing.includes('jak') ? 'Kendra locations wait for PMBI permission, so Kendras are counted by district.' : ''}</p>` : '';
    ui.showDetail(`Within ${radius} km of ${coord(pt)}`, rows(list) + pinsHtml + gaps + `<p class="note">Straight-line distances. OpenStreetMap misses many shops, so its counts are a floor.</p>`);
    changed();
    return r;
  }

  function nearMe() {
    if (!navigator.geolocation) return say('This browser cannot share a location.');
    say('Finding your location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        say('Your location is used only here, in your browser.');
        runNearby([pos.coords.longitude, pos.coords.latitude], { fly: true });
      },
      () => say('Location was not shared. Tap a spot on the map instead.'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }

  // ---- Draw an area ----
  async function finish(given = corners) {
    if (given.length < 3) return;
    shape = given.map((c) => [Math.round(c[0] * 1e4) / 1e4, Math.round(c[1] * 1e4) / 1e4]);
    corners = [];
    setMode(null);
    const geom = polygonFrom(shape);
    setShape([geom]);
    setDots([]);
    ui.showDetail('Your area', '<p class="note">Adding up...</p>');
    const [points, pinList] = await Promise.all([pointsFor(bboxOf(geom)), loadPins()]);
    const r = areaSummary(geom, { features, points, pins: pinList });
    layers.clearDistrict();
    const govDots = points.some((p) => (p.gov || []).length);
    const dots = Object.entries(r.dots).filter(([k]) => points.some((p) => (p[k] || []).length)).map(([k, v]) => [`${KIND_LABELS[k]} inside`, n(v)]);
    const list = [
      ['Area', `${n(r.area_km2)} km²`],
      ['People (Census 2011, estimated)', n(r.population_2011_est)],
      ['Jan Aushadhi Kendras (estimated)', n(r.kendras_est)],
      ['People per Kendra', n(r.people_per_kendra)],
      ...(govDots ? [] : [['Government health centres (estimated)', n(r.gov_centres_est)]]),
      ...dots,
      ['Pincode areas (centre inside)', n(r.pincodes)],
    ];
    const ds = r.districts.slice(0, 8).map((d) => `<li><button type="button" data-lgd="${d.lgd}">${esc(d.name)}</button>, ${esc(d.state)} <small>${Math.round(d.share * 100)}% inside${d.gap_score != null ? `, gap score ${Math.round(d.gap_score)}` : ''}</small></li>`).join('');
    ui.showDetail('Your area', rows(list) + (ds ? `<p class="note"><strong>Districts it covers</strong></p><ol class="results">${ds}</ol>` : '') +
      `<p class="note">District totals are shared out by how much of each district is inside the shape, so they are estimates. Dots are counted exactly.</p>
       <p><button type="button" class="link" data-act="clear-shape">Clear the shape</button></p>`);
    changed();
    return r;
  }

  // ---- Inspect the view ----
  function inspect() {
    const b = map.getBounds();
    const v = viewSummary([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], features);
    if (!v.districts) {
      ui.showDetail('In view', '<p class="note">No district centres are in view. Zoom out or move the map over India.</p>');
      return v;
    }
    const li = (l) => l.map((d) => `<li><button type="button" data-lgd="${d.lgd}">${esc(d.name)}</button>, ${esc(d.state)} <small>${Math.round(d.gap_score)}</small></li>`).join('');
    ui.showDetail('In view', rows([
      ['Districts', n(v.districts)],
      ['States and UTs', v.states.length > 3 ? n(v.states.length) : esc(v.states.join(', '))],
      ['People (Census 2011)', n(v.population_2011)],
      ['Jan Aushadhi Kendras', n(v.kendras)],
      ['People per Kendra', n(v.people_per_kendra)],
      ['Government health centres', n(v.gov_centres)],
    ]) + `<p class="note"><strong>Most in need of a generic store here</strong> (gap score)</p><ol class="results">${li(v.most_in_need)}</ol>
      <p class="note"><strong>Best served here</strong></p><ol class="results">${li(v.best_served)}</ol>
      <p class="note">Counts districts whose centre is in view.</p>`);
    return v;
  }

  // Buttons inside the details card.
  document.getElementById('detail').addEventListener('click', (ev) => {
    const lgd = ev.target.closest('button[data-lgd]')?.dataset.lgd;
    if (lgd) layers.showDistrict(Number(lgd));
    if (ev.target.closest('button[data-act=clear-shape]')) {
      shape = null;
      clearDrawing();
      document.getElementById('detail-section').hidden = true;
      changed();
    }
  });

  // ---- Copy link ----
  async function copyLink() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      say('Link copied. It opens this same view.');
    } catch {
      say(`Copy this link: ${url}`);
    }
  }

  // ---- Search (called from the box at the top) ----
  async function goTo(text) {
    const place = readPlace(text, { districts: features.map((f) => f.properties), states: layers.meta.states });
    if (!place) return null;
    if (place.kind === 'state') {
      await layers.pickState(place.slug);
      return `<p>Showing <strong>${esc(place.label)}</strong>.</p>`;
    }
    if (place.kind === 'district') {
      layers.showDistrict(place.lgd);
      return `<p>Showing <strong>${esc(place.label)}</strong>. Details are open below.</p>`;
    }
    if (place.kind === 'point') {
      await runNearby([place.lon, place.lat], { fly: true });
      return `<p>Showing ${esc(place.label)} with what is within ${radius} km.</p>`;
    }
    const pin = (await loadPins()).find((p) => p.pincode === place.pincode);
    if (!pin) return `<p>Pincode ${esc(place.pincode)} is not in the pincode boundaries this map uses.</p>`;
    await layers.pickState(pin.state, { fly: false });
    layers.setLevel('pincode');
    map.flyTo({ center: [pin.lon, pin.lat], zoom: 11, essential: true });
    setShape([]);
    setDots([[pin.lon, pin.lat]]);
    const d = layers.districts.byLgd.get(pin.district_lgd);
    ui.showDetail(`Pincode ${pin.pincode}`, rows([
      ['Post office', esc(pin.office || 'n/a')],
      ['District', d ? `${esc(d.name)}, ${esc(d.state)}` : 'n/a'],
      ['Pharmacies mapped in OpenStreetMap', n(pin.osm_pharmacy)],
      ['Hospitals mapped in OpenStreetMap', n(pin.osm_hospital)],
      ['Government health centres', n(pin.gov_facilities)],
      ...(d ? [[`Jan Aushadhi Kendras in ${esc(d.name)} district`, n(d.jak_official)]] : []),
    ]));
    near = null;
    pinShown = pin.pincode;
    changed();
    return `<p>Showing pincode <strong>${esc(pin.pincode)}</strong> (${esc(pin.office)}).</p>`;
  }

  return {
    goTo,
    inspect,
    runNearby: (pt, r) => {
      if (r && RADII.includes(r)) radius = r;
      return runNearby(pt, { fly: true });
    },
    drawArea: (list) => finish(list),
    onChange: (fn) => listeners.add(fn),
    get near() {
      return near ? { center: near, radius } : null;
    },
    get shape() {
      return shape;
    },
    get pin() {
      return pinShown;
    },
  };
}
