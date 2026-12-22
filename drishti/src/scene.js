// A scene is everything one country puts on the globe: its sources, layers,
// map listeners and page listeners. The globe itself never goes away.
// Opening a scene returns something that works like the map, but remembers
// what was added through it, so the whole country can fade in, fade out and
// be cleared away in one go when another country opens.
export const FADE_IN = 380;
export const FADE_OUT = 200;
export const TOP = 'hop-fill'; // data layers go under the other countries' dots

const OPACITY = {
  fill: ['fill-opacity'],
  line: ['line-opacity'],
  circle: ['circle-opacity', 'circle-stroke-opacity'],
  symbol: ['text-opacity', 'icon-opacity'],
};
const NO_SOURCE = { setData() {} };

export function openScene(map) {
  const ctrl = new AbortController();
  const listeners = [];
  const layers = [];
  const sources = [];
  const wanted = new Map(); // 'layer|property' -> [layer, property, final value]
  let shown = false;
  let closed = false;
  const has = (id) => !closed && !!map.getLayer(id);

  const own = {
    signal: ctrl.signal, // pass to addEventListener: listeners go away with the scene
    get closed() {
      return closed;
    },
    addSource(id, def) {
      if (closed) return;
      map.addSource(id, def);
      sources.push(id);
    },
    getSource: (id) => (closed ? NO_SOURCE : map.getSource(id)),
    // Layers start invisible and fade in together on reveal().
    addLayer(def, before = TOP) {
      if (closed) return;
      const paint = { ...(def.paint || {}) };
      for (const p of OPACITY[def.type] || []) {
        if (!shown) {
          wanted.set(`${def.id}|${p}`, [def.id, p, paint[p] ?? 1]);
          paint[p] = 0;
        }
        paint[`${p}-transition`] = { duration: FADE_IN, delay: 0 };
      }
      map.addLayer({ ...def, paint }, map.getLayer(before) ? before : undefined);
      layers.push(def.id);
    },
    setPaintProperty(id, p, v) {
      if (!has(id)) return;
      const key = `${id}|${p}`;
      if (!shown && wanted.has(key)) wanted.set(key, [id, p, v]);
      else map.setPaintProperty(id, p, v);
    },
    setLayoutProperty: (id, p, v) => has(id) && map.setLayoutProperty(id, p, v),
    getLayoutProperty: (id, p) => (has(id) ? map.getLayoutProperty(id, p) : undefined),
    setFilter: (id, f) => has(id) && map.setFilter(id, f),
    setFeatureState: (target, state) => !closed && map.setFeatureState(target, state),
    queryRenderedFeatures: (at, opts) => (closed ? [] : map.queryRenderedFeatures(at, opts)),
    on(type, a, b) {
      if (closed) return;
      if (b) map.on(type, a, b);
      else map.on(type, a);
      listeners.push(() => (b ? map.off(type, a, b) : map.off(type, a)));
    },
    reveal() {
      if (closed || shown) return;
      shown = true;
      for (const [id, p, v] of wanted.values()) if (map.getLayer(id)) map.setPaintProperty(id, p, v);
    },
    fadeOut() {
      if (closed) return Promise.resolve();
      ctrl.abort(); // stop answering taps at once
      for (const off of listeners.splice(0)) off();
      for (const id of layers) {
        const l = map.getLayer(id);
        for (const p of (l && OPACITY[l.type]) || []) {
          map.setPaintProperty(id, `${p}-transition`, { duration: FADE_OUT, delay: 0 });
          map.setPaintProperty(id, p, 0);
        }
      }
      return new Promise((done) => setTimeout(done, FADE_OUT + 30));
    },
    close() {
      if (closed) return;
      if (!ctrl.signal.aborted) ctrl.abort();
      for (const off of listeners.splice(0)) off();
      for (const id of layers.reverse()) if (map.getLayer(id)) map.removeLayer(id);
      for (const id of sources) if (map.getSource(id)) map.removeSource(id);
      closed = true;
    },
  };

  const bound = new Map();
  return new Proxy(map, {
    get(target, key) {
      if (key in own) return own[key];
      const v = target[key];
      if (typeof v !== 'function') return v;
      if (!bound.has(key)) bound.set(key, v.bind(target));
      return bound.get(key);
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
}
