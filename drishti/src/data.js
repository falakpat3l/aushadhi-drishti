// Loads the small JSON files that the data build writes to public/data/.
const base = `${import.meta.env.BASE_URL}data/`;
const cache = new Map();

export async function loadJSON(path) {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(base + path).then((r) => {
        if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
        return r.json();
      }),
    );
  }
  return cache.get(path);
}

export const dataUrl = (path) => base + path;

// Any JSON file under the site (basemaps and the like), fetched once and shared.
const files = new Map();
export function fetchJSON(url) {
  if (!files.has(url)) {
    files.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
      return r.json();
    }));
  }
  return files.get(url);
}

// Start every download a page needs at once, while the map engine starts up,
// instead of one after another.
export function preload(country) {
  const site = import.meta.env.BASE_URL;
  const quiet = (p) => p.catch(() => {});
  quiet(fetchJSON(`${site}basemap/world-land.json`));
  quiet(fetchJSON(`${site}basemap/world-countries.json`));
  if (country) {
    for (const f of ['meta.json', 'regions.geojson', 'points.json', 'basemap.json']) quiet(loadJSON(`world/${country}/${f}`));
  } else {
    for (const f of ['meta.json', 'districts.geojson', 'states.geojson', 'alerts.json', 'medicines.json']) quiet(loadJSON(f));
    quiet(fetchJSON(`${site}basemap/india-basemap.json`));
  }
}
