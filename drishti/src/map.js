// The globe, drawn with MapLibre GL (free, open source). There is one globe
// for the whole visit: countries open and close on it (see scene.js).
// No street-map tiles and no API keys: everything on it comes from the
// boundary and data files in public/.
// MapLibre 6 ships as ES modules with its worker as a separate file. Vite copies
// the worker next to the build, and setWorkerUrl tells MapLibre where it is.
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { mapColors, onThemeChange } from './theme.js';
import { addCredit } from './credits.js';
import { calm, flyTo, fitTo, framePadding, globeView } from './fly.js';

export { framePadding, fitTo } from './fly.js';
maplibregl.setWorkerUrl(workerUrl);
if ((navigator.hardwareConcurrency || 2) >= 6) maplibregl.setWorkerCount(2);
maplibregl.prewarm();

export const INDIA_BOUNDS = [[68.0, 6.5], [97.5, 37.2]];

const sky = (c) => ({
  'sky-color': c.space, 'horizon-color': c.glow, 'fog-color': c.glow, 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.9,
  'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 1.4, 0.36, 2.5, 0],
});

export function createMap(container, start) {
  const c = mapColors();
  const map = new maplibregl.Map({
    container,
    style: {
      version: 8,
      projection: { type: 'globe' }, // a round globe when zoomed out, flat when zoomed in
      glyphs: `${import.meta.env.BASE_URL}fonts/{fontstack}/{range}.pbf`,
      sky: sky(c),
      light: { anchor: 'viewport', position: [1.5, 0, 180] }, // light from behind you: an even glow, no dark side
      sources: {},
      layers: [{ id: 'sea', type: 'background', paint: { 'background-color': c.sea } }],
    },
    center: start.center,
    zoom: start.zoom,
    minZoom: 0.8,
    maxZoom: 14,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2), // sharp, without drawing 9 pixels for every 1
    fadeDuration: 180,
    refreshExpiredTiles: false,
  });
  map.setPadding(framePadding()); // the free part of the screen counts as the middle
  // The feel: a longer glide after a flick, and zoom that keeps up with the wheel.
  map.dragPan.enable({ linearity: 0.25, easing: (t) => 1 - (1 - t) ** 3, maxSpeed: 2200, deceleration: 1700 });
  map.scrollZoom.setWheelZoomRate(1 / 320);
  map.scrollZoom.setZoomRate(1 / 80);

  onThemeChange(() => {
    const k = mapColors();
    map.setPaintProperty('sea', 'background-color', k.sea);
    map.setSky(sky(k));
  });
  addCredit('engine', 'Map engine <a href="https://maplibre.org" target="_blank" rel="noopener">MapLibre</a>');
  addCredit('gev', 'Idea from <a href="https://github.com/bilawalsidhu/gods-eye-view" target="_blank" rel="noopener">God\'s Eye View</a> by Bilawal Sidhu');
  return map;
}

// Zoom, compass and whole-globe buttons.
export function setupControls(map) {
  const $ = (id) => document.getElementById(id);
  const zoom = (by) => map.easeTo({ zoom: map.getZoom() + by, duration: calm() ? 0 : 320, easing: (t) => 1 - (1 - t) ** 3 });
  $('zoom-in').addEventListener('click', () => zoom(1));
  $('zoom-out').addEventListener('click', () => zoom(-1));
  $('zoom-globe').addEventListener('click', () => flyTo(map, globeView(map.getCenter())));
  const north = $('north');
  const needle = north.querySelector('svg');
  north.addEventListener('click', () => map.easeTo({ bearing: 0, pitch: 0, duration: calm() ? 0 : 350 }));
  map.on('rotate', () => {
    const b = map.getBearing();
    needle.style.transform = `rotate(${-b}deg)`;
    north.hidden = Math.abs(b) < 1;
  });
}

export function resetView(map, animate = true) {
  fitTo(map, INDIA_BOUNDS, animate);
}
