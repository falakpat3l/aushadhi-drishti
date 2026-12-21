// Plain geometry and the numbers behind Search, Nearby, Inspect and Draw an area.
// No map and no browser code in here, so the same file runs in the browser and
// in the MCP server (mcp/server.mjs), and can be tested on its own
// (tests/analysis.test.mjs).
import { DISTRICT_ALIASES } from './askRules.js';

const R = 6371.0088; // mean Earth radius in km
const rad = (d) => (d * Math.PI) / 180;

// Distance in km between two [lon, lat] points.
export function km(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Rings of a Polygon or MultiPolygon as a list of polygons, each a list of rings.
function polys(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}

function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Is the [lon, lat] point inside a Polygon or MultiPolygon (holes respected)?
export function inside(pt, geom) {
  return polys(geom).some(([outer, ...holes]) => inRing(pt, outer) && !holes.some((h) => inRing(pt, h)));
}

export function bboxOf(geom) {
  let w = 180, s = 90, e = -180, n = -90;
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      if (c[0] < w) w = c[0];
      if (c[0] > e) e = c[0];
      if (c[1] < s) s = c[1];
      if (c[1] > n) n = c[1];
    } else c.forEach(walk);
  };
  walk(geom.coordinates);
  return [w, s, e, n];
}

const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

// Area in square km of one ring (spherical excess formula, good at district size).
function ringArea(ring) {
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    total += rad(x2 - x1) * (2 + Math.sin(rad(y1)) + Math.sin(rad(y2)));
  }
  return Math.abs((total * R * R) / 2);
}

export function areaKm2(geom) {
  return polys(geom).reduce((t, [outer, ...holes]) => t + ringArea(outer) - holes.reduce((h, r) => h + ringArea(r), 0), 0);
}

// A closed Polygon from a list of [lon, lat] corners.
export function polygonFrom(corners) {
  const ring = corners.map((c) => [c[0], c[1]]);
  if (ring.length && (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1])) ring.push([...ring[0]]);
  return { type: 'Polygon', coordinates: [ring] };
}

// A circle as a Polygon (for drawing the Nearby radius on the map).
export function circle(center, radiusKm, steps = 72) {
  const [lon, lat] = center;
  const ring = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    const dLat = (radiusKm / R) * Math.cos(a);
    const dLon = ((radiusKm / R) * Math.sin(a)) / Math.cos(rad(lat));
    ring.push([lon + (dLon * 180) / Math.PI, lat + (dLat * 180) / Math.PI]);
  }
  return { type: 'Polygon', coordinates: [ring] };
}

// Turn the rows of points.json into plain objects for one kind of place.
export function pointRows(points, kind) {
  const fields = points?.fields?.[kind];
  const rows = points?.[kind] || [];
  if (!fields) return [];
  return rows.map((r) => Object.fromEntries(fields.map((f, i) => [f, r[i]])));
}

export const KIND_LABELS = {
  jak: 'Jan Aushadhi Kendras (store list)',
  pharmacy: 'Pharmacies (OpenStreetMap)',
  hospital: 'Hospitals (OpenStreetMap)',
  gov: 'Government health centres',
};

// Pincode index rows (data/pincodes.json) as plain objects.
export function pincodeRows(index) {
  const f = index?.fields || [];
  return (index?.rows || []).map((r) => Object.fromEntries(f.map((k, i) => [k, r[i]])));
}

const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Read a search: coordinates, a geo: link, a pincode, a state or a district.
// Returns null when the text is not a place (so it can go to "Ask the map").
export function readPlace(text, { districts = [], states = [] } = {}) {
  const t = String(text || '').trim();
  if (!t) return null;
  const geoUri = t.match(/^geo:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i);
  const pair = geoUri || t.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (pair) {
    const lat = Number(pair[1]);
    const lon = Number(pair[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { kind: 'point', lon, lat, label: `${lat.toFixed(4)}, ${lon.toFixed(4)}` };
  }
  const pin = t.replace(/\s+/g, '').match(/^(?:pin(?:code)?:?)?(\d{6})$/i);
  if (pin) return { kind: 'pincode', pincode: pin[1] };
  const q = norm(t.replace(/\b(district|state|ut)\b/gi, ''));
  if (!q || q.split(' ').length > 4) return null;
  const st = states.find((s) => norm(s.name) === q);
  if (st) return { kind: 'state', slug: st.slug, label: st.name };
  const alias = Object.entries(DISTRICT_ALIASES).find(([a]) => norm(a) === q);
  const want = alias ? norm(alias[1]) : q;
  const ds = districts.filter((d) => norm(d.name) === want);
  if (ds.length) return { kind: 'district', lgd: ds[0].lgd, label: `${ds[0].name}, ${ds[0].state}`, others: ds.slice(1).map((d) => d.lgd) };
  return null;
}

// Which district a point falls in (features from districts.geojson).
export function districtAt(pt, features) {
  return features.find((f) => {
    const b = f.bbox || (f.bbox = bboxOf(f.geometry));
    return pt[0] >= b[0] && pt[0] <= b[2] && pt[1] >= b[1] && pt[1] <= b[3] && inside(pt, f.geometry);
  }) || null;
}

// Places near a point: how many of each kind within the radius, and the
// nearest few, with distances. `points` is a list of points.json objects
// (one per state); `pins` are pincode index rows.
export function nearby(center, radiusKm, { points = [], pins = [], features = [] } = {}) {
  const kinds = {};
  for (const kind of Object.keys(KIND_LABELS)) {
    const all = points.flatMap((p) => pointRows(p, kind));
    const close = all.map((r) => ({ ...r, km: km(center, [r.lon, r.lat]) })).filter((r) => r.km <= radiusKm).sort((a, b) => a.km - b.km);
    const nearest = close[0] || all.reduce((best, r) => {
      const d = km(center, [r.lon, r.lat]);
      return !best || d < best.km ? { ...r, km: d } : best;
    }, null);
    kinds[kind] = { count: close.length, nearest: nearest ? roundKm(nearest) : null, list: close.slice(0, 5).map(roundKm) };
  }
  const pinsIn = pins.map((p) => ({ ...p, km: km(center, [p.lon, p.lat]) })).filter((p) => p.km <= radiusKm).sort((a, b) => a.km - b.km);
  const home = districtAt(center, features);
  return {
    center, radius_km: radiusKm, kinds,
    pincodes: pinsIn.slice(0, 8).map((p) => ({ pincode: p.pincode, office: p.office, km: Math.round(p.km * 10) / 10 })),
    pincode_count: pinsIn.length,
    district: home ? home.properties : null,
  };
}

const roundKm = (r) => ({ ...r, km: Math.round(r.km * 10) / 10 });

// Totals inside a drawn shape. District numbers (population, Kendras, health
// centres) are shared out by how much of each district's area is inside the
// shape, so they are estimates; dots inside the shape are counted exactly.
export function areaSummary(shape, { features = [], points = [], pins = [] } = {}) {
  const box = bboxOf(shape);
  const area = areaKm2(shape);
  const cands = features.filter((f) => overlaps(f.bbox || (f.bbox = bboxOf(f.geometry)), box));
  // Sample the shape on a grid of about 6,000 cells to see how much of each district it covers.
  const cells = 6000;
  const midLat = (box[1] + box[3]) / 2;
  const wKm = km([box[0], midLat], [box[2], midLat]) || 1e-6;
  const hKm = km([box[0], box[1]], [box[0], box[3]]) || 1e-6;
  const step = Math.sqrt((wKm * hKm) / cells);
  const nx = Math.max(1, Math.ceil(wKm / step));
  const ny = Math.max(1, Math.ceil(hKm / step));
  const dx = (box[2] - box[0]) / nx;
  const dy = (box[3] - box[1]) / ny;
  const covered = new Map();
  for (let j = 0; j < ny; j++) {
    const lat = box[1] + (j + 0.5) * dy;
    const cellKm2 = km([0, lat], [dx, lat]) * km([0, lat - dy / 2], [0, lat + dy / 2]);
    for (let i = 0; i < nx; i++) {
      const pt = [box[0] + (i + 0.5) * dx, lat];
      if (!inside(pt, shape)) continue;
      const d = cands.find((f) => pt[0] >= f.bbox[0] && pt[0] <= f.bbox[2] && pt[1] >= f.bbox[1] && pt[1] <= f.bbox[3] && inside(pt, f.geometry));
      if (d) covered.set(d, (covered.get(d) || 0) + cellKm2);
    }
  }
  // Small districts that sit wholly inside the shape can fall between grid cells.
  for (const f of cands) {
    if (covered.has(f)) continue;
    const [w, s, e, n] = f.bbox;
    if ([[w, s], [e, s], [e, n], [w, n]].every((c) => inside(c, shape))) covered.set(f, areaKm2(f.geometry));
  }
  const parts = [...covered.entries()].map(([f, a]) => {
    const p = f.properties;
    const share = Math.min(1, a / (areaKm2(f.geometry) || a));
    return { lgd: p.lgd, name: p.name, state: p.state, share, p };
  }).sort((a, b) => b.share - a.share);
  const est = (fn) => Math.round(parts.reduce((t, d) => t + (fn(d.p) || 0) * d.share, 0));
  const pop = est((p) => p.pop2011);
  const kendras = est((p) => p.jak_official);
  const govCentres = est((p) => (p.no_centre_data ? 0 : p.phc + p.chc + p.hospital_gov));
  const counts = {};
  for (const kind of Object.keys(KIND_LABELS)) {
    counts[kind] = points.flatMap((pp) => pointRows(pp, kind)).filter((r) => inside([r.lon, r.lat], shape)).length;
  }
  const pinsIn = pins.filter((p) => inside([p.lon, p.lat], shape));
  const outlets = kendras + counts.pharmacy;
  return {
    area_km2: Math.round(area),
    population_2011_est: pop,
    kendras_est: kendras,
    people_per_kendra: kendras ? Math.round(pop / kendras) : null,
    gov_centres_est: govCentres,
    outlets_per_10k: pop ? Math.round((outlets / pop) * 1e5) / 10 : null,
    dots: counts,
    pincodes: pinsIn.length,
    districts: parts.map((d) => ({ lgd: d.lgd, name: d.name, state: d.state, share: Math.round(d.share * 1000) / 1000, gap_score: d.p.gap_score ?? null })),
  };
}

// What is in a map view: districts whose label point is inside the bounds.
export function viewSummary(bounds, features) {
  const [w, s, e, n] = bounds;
  const ds = features.map((f) => f.properties).filter((p) => p.label && p.label[0] >= w && p.label[0] <= e && p.label[1] >= s && p.label[1] <= n);
  const sum = (k) => ds.reduce((t, p) => t + (p[k] || 0), 0);
  const pop = sum('pop2011');
  const jak = sum('jak_official');
  const states = [...new Set(ds.map((p) => p.state))];
  return {
    districts: ds.length,
    states,
    population_2011: pop,
    kendras: jak,
    people_per_kendra: jak ? Math.round(pop / jak) : null,
    gov_centres: ds.reduce((t, p) => t + (p.no_centre_data ? 0 : p.phc + p.chc + p.hospital_gov), 0),
    most_in_need: [...ds].filter((p) => p.gap_score != null).sort((a, b) => b.gap_score - a.gap_score).slice(0, 3).map((p) => ({ lgd: p.lgd, name: p.name, state: p.state, gap_score: p.gap_score })),
    best_served: [...ds].filter((p) => p.gap_score != null).sort((a, b) => a.gap_score - b.gap_score).slice(0, 3).map((p) => ({ lgd: p.lgd, name: p.name, state: p.state, gap_score: p.gap_score })),
  };
}
