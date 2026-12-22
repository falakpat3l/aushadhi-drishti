// Share links: the address bar always holds the current view, so copying it
// (or pressing Copy link) reopens the same map for someone else.
//   ?state=gujarat&district=491&by=pincode&colour=kendras_per_lakh
//   &show=gov,pharmacy&at=72.99,21.70,9.5&near=72.99,21.70,5&area=72.9,21.6;73.1,21.6;73,21.8
// A tracked thing in God's Eye View works the same way.

const num = (v) => Number(Number(v).toFixed(4));
const pairs = (t) => String(t || '').split(';').map((p) => p.split(',').map(Number)).filter((p) => p.length >= 2 && p.every(Number.isFinite));

export function readShare(search = window.location.search) {
  const q = new URLSearchParams(search);
  const at = (q.get('at') || '').split(',').map(Number);
  const near = (q.get('near') || '').split(',').map(Number);
  return {
    state: q.get('state') || null,
    district: q.get('district') ? Number(q.get('district')) : null,
    pin: q.get('pin') || null,
    by: q.get('by') || null,
    colour: q.get('colour') || null,
    show: (q.get('show') || '').split(',').filter(Boolean),
    at: at.length === 3 && at.every(Number.isFinite) ? at : null,
    near: near.length >= 2 && near.every(Number.isFinite) ? near : null,
    area: pairs(q.get('area')),
  };
}

export function writeShare(s) {
  const q = new URLSearchParams();
  if (s.state) q.set('state', s.state);
  if (s.district) q.set('district', String(s.district));
  if (s.pin) q.set('pin', s.pin);
  if (s.by && s.by !== 'district') q.set('by', s.by);
  if (s.colour) q.set('colour', s.colour);
  if (s.show?.length) q.set('show', s.show.join(','));
  if (s.near) q.set('near', [num(s.near.center[0]), num(s.near.center[1]), s.near.radius].join(','));
  if (s.area?.length >= 3) q.set('area', s.area.map((c) => `${num(c[0])},${num(c[1])}`).join(';'));
  if (s.at) q.set('at', [num(s.at[0]), num(s.at[1]), Math.round(s.at[2] * 10) / 10].join(','));
  const text = q.toString().replace(/%2C/g, ',').replace(/%3B/g, ';');
  return text ? `?${text}` : '';
}

// Keep the address bar in step with the map, and open a shared view on arrival.
export async function setupShare(map, layers, tools) {
  const list = document.getElementById('layer-list');
  const metric = document.getElementById('metric');
  let moved = false;

  function current() {
    const c = map.getCenter();
    return {
      state: layers.state ? layers.state.slug : null,
      district: layers.openLgd || null,
      pin: tools.pin,
      by: layers.level,
      colour: metric && metric.value !== 'gap_score' && metric.value !== 'gap_score_state' ? metric.value : null,
      show: [...list.querySelectorAll('input[data-layer]:checked')].map((b) => b.dataset.layer),
      near: tools.near,
      area: tools.shape,
      at: moved ? [c.lng, c.lat, map.getZoom()] : null,
    };
  }

  let timer = null;
  function save() {
    clearTimeout(timer);
    if (map.signal.aborted) return;
    timer = setTimeout(() => {
      const url = `${window.location.pathname}${writeShare(current())}${window.location.hash}`;
      if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, '', url);
    }, 250);
  }

  // Open what the link asks for.
  const s = readShare();
  if (s.state) await layers.pickState(s.state, { fly: !s.at && !s.district && !s.pin });
  if (s.by) layers.setLevel(s.by);
  if (s.colour && metric && [...metric.options].some((o) => o.value === s.colour)) {
    metric.value = s.colour;
    metric.dispatchEvent(new Event('change'));
  }
  for (const id of s.show) {
    const box = list.querySelector(`input[data-layer="${id}"]`);
    if (box && !box.closest('label').hidden && !box.checked) {
      box.checked = true;
      box.dispatchEvent(new Event('change'));
    }
  }
  if (s.district) layers.showDistrict(s.district);
  if (s.pin) await tools.goTo(s.pin);
  if (s.area.length >= 3) await tools.drawArea(s.area);
  if (s.near) await tools.runNearby([s.near[0], s.near[1]], s.near[2]);
  if (s.at) {
    moved = true;
    map.jumpTo({ center: [s.at[0], s.at[1]], zoom: s.at[2] });
  }

  // From now on, every change updates the address bar.
  map.on('dragstart', () => (moved = true));
  map.on('zoomstart', (e) => {
    if (e.originalEvent) moved = true;
  });
  map.on('moveend', save);
  list.addEventListener('change', save, { signal: map.signal });
  window.addEventListener('ad:change', save, { signal: map.signal });
  map.signal.addEventListener('abort', () => clearTimeout(timer));
  tools.onChange(save);
  save();
  return { current, readShare, writeShare };
}
