// States and UTs as one shape each, coloured by the same measures as districts
// (numbers added up from the districts, and a gap score among states).
import { loadJSON, shapeURL } from '../data.js';
import { metricById, aboutMetric } from '../metrics.js';
import { mapColors, onThemeChange } from '../theme.js';
import { classBreaks, classOf, fillColor, drawLegend } from './districts.js';

export async function addStates(map, ui) {
  const { rows } = await loadJSON('states.json');
  const bySlug = new Map(rows.map((p) => [p.slug, p]));
  // The shapes are only fetched when someone asks to see states.
  map.addSource('states', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, promoteId: 'slug', maxzoom: 9 });
  let drawn = false;
  let c = mapColors();
  map.addLayer({ id: 'states-fill', type: 'fill', source: 'states', layout: { visibility: 'none' }, paint: { 'fill-color': fillColor(c.scale, c), 'fill-opacity': 0.92 } }, 'districts-line');
  let current = 'gap_score';
  function paint(metricId = current) {
    current = metricId;
    const m = metricById(metricId === 'gap_score_state' ? 'gap_score' : metricId);
    const vals = [...bySlug.values()].map((p) => m.get(p));
    const breaks = classBreaks(vals);
    const pal = m.worse === 'low' ? [...c.scale].reverse() : c.scale;
    for (const [slug, p] of bySlug) map.setFeatureState({ source: 'states', id: slug }, { cls: classOf(m.get(p), breaks) });
    map.setPaintProperty('states-fill', 'fill-color', fillColor(pal, c));
    drawLegend(ui.legend, { ...m, source: aboutMetric(m.id).source }, vals, breaks, pal);
  }
  onThemeChange(() => {
    c = mapColors();
    if (map.getLayoutProperty('states-fill', 'visibility') === 'visible') paint();
  }, map.signal);
  return {
    bySlug,
    paint,
    setVisible(on) {
      if (on && !drawn) {
        drawn = true;
        shapeURL('states-map.geojson').then((u) => map.getSource('states').setData(u)).catch(() => (drawn = false));
      }
      map.setLayoutProperty('states-fill', 'visibility', on ? 'visible' : 'none');
    },
  };
}
