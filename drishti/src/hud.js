// The instruments around the globe: a scope ring that turns with it, corner
// marks, the position under the centre, height, heading and the time. After
// God's Eye View. Nothing here takes taps, and it only redraws while the
// globe moves.
import { framePadding, isPhone } from './fly.js';
import { currentView } from './theme.js';

const R = 430; // radius of the ring in its own drawing, 1000 by 1000

function ring() {
  const at = (deg, r) => [500 + r * Math.sin((deg * Math.PI) / 180), 500 - r * Math.cos((deg * Math.PI) / 180)].map((v) => v.toFixed(1));
  let ticks = '', long = '', text = '';
  for (let d = 0; d < 360; d += 2) {
    const [x1, y1] = at(d, R + 14), [x2, y2] = at(d, R + (d % 30 === 0 ? 30 : d % 10 === 0 ? 24 : 19));
    if (d % 10 === 0) long += `M${x1} ${y1}L${x2} ${y2}`;
    else ticks += `M${x1} ${y1}L${x2} ${y2}`;
    if (d % 30 === 0) {
      const [x, y] = at(d, R + 43);
      text += `<text x="${x}" y="${y}" transform="rotate(${d} ${x} ${y})">${String(d).padStart(3, '0')}</text>`;
    }
  }
  return `<svg id="scope" viewBox="0 0 1000 1000" aria-hidden="true"><circle cx="500" cy="500" r="${R + 10}"/><g class="turn"><path class="t" d="${ticks}"/><path class="l" d="${long}"/>${text}</g></svg>`;
}

const pad = (v, n = 2) => String(v).padStart(n, '0');
function dms(v, pos, neg) {
  const a = Math.abs(v);
  const d = Math.floor(a), m = Math.floor((a - d) * 60), s = Math.floor(((a - d) * 60 - m) * 60);
  return `${pad(d)}\u00b0${pad(m)}'${pad(s)}"${v >= 0 ? pos : neg}`;
}

export function setupHud(map) {
  const hud = document.getElementById('hud');
  hud.innerHTML = `${ring()}
    <div class="corner tl"><b id="hud-place"></b><span>Open data // public sources</span></div>
    <div class="corner tr"><span><i class="live"></i><b id="hud-clock"></b></span><span>View: <b id="hud-view"></b></span></div>
    <div class="corner bl"><b id="hud-lat"></b><b id="hud-lng"></b></div>
    <div class="corner br"><span>Alt <b id="hud-alt"></b></span><span>Hdg <b id="hud-hdg"></b></span></div>`;
  const $ = (id) => document.getElementById(id);
  const scope = $('scope');
  const turn = scope.querySelector('.turn');
  const set = (el, t) => el.textContent !== t && (el.textContent = t);
  let free = framePadding();
  let shown = null;

  function room() {
    free = framePadding();
    for (const k of ['top', 'left', 'right', 'bottom']) hud.style.setProperty(`--${k}`, `${free[k]}px`);
    draw();
  }
  function draw() {
    const c = map.getCenter();
    const z = map.getZoom();
    const cos = Math.cos((c.lat * Math.PI) / 180);
    const radius = (512 * 2 ** z) / (2 * Math.PI) / cos;
    const w = window.innerWidth - free.left - free.right;
    const h = window.innerHeight - free.top - free.bottom;
    const on = radius < Math.min(w, h) * 0.62;
    if (on !== shown) {
      shown = on;
      scope.classList.toggle('on', on);
    }
    if (on) {
      const s = (radius * 1.0) / R;
      scope.style.transform = `translate(${(free.left + w / 2 - 500).toFixed(1)}px, ${(free.top + h / 2 - 500).toFixed(1)}px) scale(${s.toFixed(4)})`;
      turn.style.transform = `rotate(${(-c.lng - map.getBearing()).toFixed(2)}deg)`;
    }
    set($('hud-lat'), dms(c.lat, 'N', 'S'));
    set($('hud-lng'), dms(c.lng, 'E', 'W'));
    const km = ((40075.017 * cos) / (512 * 2 ** z)) * window.innerHeight * 1.5;
    set($('hud-alt'), km >= 100 ? `${Math.round(km).toLocaleString('en-GB')} km` : km >= 10 ? `${km.toFixed(1)} km` : `${Math.round(km * 1000).toLocaleString('en-GB')} m`);
    set($('hud-hdg'), `${pad(Math.round((map.getBearing() + 360) % 360), 3)}\u00b0`);
  }
  let wait = 0;
  map.on('move', () => {
    if (!wait) wait = requestAnimationFrame(() => { wait = 0; draw(); });
  });
  const later = () => requestAnimationFrame(room);
  window.addEventListener('ad:room', later);
  window.addEventListener('resize', later);
  map.on('movestart', () => framePadding().left !== free.left && room());
  const view = () => set($('hud-view'), currentView());
  window.addEventListener('ad:view', view);
  const tick = () => !document.hidden && set($('hud-clock'), `${new Date().toISOString().slice(0, 19).replace('T', ' ')}Z`);
  setInterval(tick, 1000);
  tick();
  view();
  room();
  return {
    place(name) {
      set($('hud-place'), name);
      if (!isPhone()) later();
    },
  };
}
