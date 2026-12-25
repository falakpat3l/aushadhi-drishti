// Loads the files the data build writes to public/data/. Each file is
// downloaded once and shared, so coming back to a country is instant.
const site = import.meta.env.BASE_URL;
const jsons = new Map();
const blobs = new Map();

const get = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url.replace(site, '')} (${r.status})`);
  return r;
};
function once(store, key, make) {
  if (!store.has(key)) {
    const p = make();
    store.set(key, p);
    p.catch(() => store.delete(key)); // a failed download can be tried again
  }
  return store.get(key);
}

export const fetchJSON = (url) => once(jsons, url, () => get(url).then((r) => r.json()));
export const loadJSON = (path) => fetchJSON(`${site}data/${path}`);
// Border files go straight to the map's background worker, so reading them
// never makes the globe stutter.
export const shapeURL = (path) => once(blobs, path, () => get(`${site}data/${path}`).then((r) => r.blob()).then((b) => URL.createObjectURL(b)));

// Everything a country needs, all at once. Also called when you point at a
// country, so it is usually ready before the globe gets there.
export function preload(code) {
  if (code === 'trade') return Promise.all([fetchJSON(`${site}basemap/world-trade.json`), loadJSON('trade/meta.json').then((m) => Promise.all(m.ready.map((n) => loadJSON(`trade/${n}.json`))))]);
  if (code) return Promise.all(['meta.json', 'regions.geojson', 'points.json', 'basemap.json'].map((f) => loadJSON(`world/${code}/${f}`)));
  shapeURL('districts-map.geojson').catch(() => {});
  return Promise.all([
    ...['meta.json', 'districts.json', 'states.json', 'alerts.json', 'medicines.json'].map(loadJSON),
    fetchJSON(`${site}basemap/india-basemap.json`),
  ]);
}
