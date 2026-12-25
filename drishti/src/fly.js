// Camera moves. Everything flies: the globe pulls back, turns and comes down
// on the new place in one movement, and longer trips take a little longer.
export const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const isPhone = () => window.innerWidth <= 760;

// Quick to leave, slow to settle.
export function glide(t) {
  // a cubic-bezier(0.42, 0, 0.12, 1), solved by bisection
  let lo = 0, hi = 1, u = t;
  for (let i = 0; i < 18; i += 1) {
    u = (lo + hi) / 2;
    const x = 3 * (1 - u) ** 2 * u * 0.42 + 3 * (1 - u) * u * u * 0.12 + u ** 3;
    if (x < t) lo = u;
    else hi = u;
  }
  return 3 * (1 - u) * u * u + u ** 3;
}

export function distanceKm([lng1, lat1], [lng2, lat2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Room to leave around the map so the panel or the bottom sheet does not cover it.
export function framePadding() {
  const panel = document.getElementById('panel');
  if (isPhone()) {
    const sheet = Math.min(Number(panel?.dataset.visible) || 0, window.innerHeight * 0.5);
    return { top: 124, left: 18, right: 18, bottom: Math.round(sheet) + 18 };
  }
  const open = document.body.classList.contains('panel-open');
  if (document.body.classList.contains('board')) { // World trade: lists on both sides and below
    return { top: 146, left: open ? (panel?.offsetWidth || 340) + 40 : 40, right: 372, bottom: 262 };
  }
  return { top: 84, left: open ? (panel?.offsetWidth || 380) + 48 : 48, right: 72, bottom: 64 };
}

// The whole globe, as large as fits in the free part of the screen.
export function globeView(center) {
  const p = framePadding();
  const w = window.innerWidth - p.left - p.right;
  const h = window.innerHeight - p.top - p.bottom;
  const radius = Math.max(90, Math.min(w, h) * 0.47);
  return {
    center: [center.lng, Math.max(-28, Math.min(28, center.lat))],
    zoom: Math.log2((radius * 2 * Math.PI) / 512),
  };
}

export function flyTo(map, target) {
  const c = map.getCenter();
  const to = target.center.lng != null ? [target.center.lng, target.center.lat] : target.center;
  const km = distanceKm([c.lng, c.lat], to);
  const zooms = Math.abs((target.zoom ?? map.getZoom()) - map.getZoom());
  const duration = target.duration ?? Math.min(2300, 520 + 1300 * (km / (km + 2600)) + 130 * zooms);
  map.flyTo({ padding: framePadding(), bearing: 0, pitch: 0, curve: 1.35, easing: glide, ...target, duration: calm() ? 0 : duration });
}

export function fitTo(map, bounds, animate = true, maxZoom = 9) {
  // Work it out as if the free space were already right, then put it back:
  // nothing is drawn in between, so the globe does not jump.
  const want = framePadding();
  const now = map.getPadding();
  map.setPadding(want);
  const cam = map.cameraForBounds(bounds, { padding: 0, maxZoom, bearing: 0, pitch: 0 });
  map.setPadding(now);
  if (!cam) return;
  if (animate) flyTo(map, cam);
  else map.jumpTo({ ...cam, padding: want, bearing: 0, pitch: 0 });
}
