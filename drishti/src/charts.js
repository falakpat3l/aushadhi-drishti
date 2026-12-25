// Small charts drawn as SVG: a line over time, columns for quarters, and a
// tiny trend line for lists. Point at a chart (or use the arrow keys) to read
// any value; the same numbers are in the tables next to them.
import { esc } from './ui.js';

const W = 320, H = 128, L = 34, R = 10, T = 10, B = 20;

// A round number at or above v, for the top of the scale.
export function niceTop(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((m) => m >= v * 0.999);
}

export function spark(values, w = 64, h = 24) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return '<span class="spark"></span>';
  const top = Math.max(...v) || 1;
  const pts = v.map((y, i) => `${((i / (v.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - (y / top) * (h - 6)).toFixed(1)}`);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts.join(' ')}"/><circle cx="${pts[pts.length - 1].split(',')[0]}" cy="${pts[pts.length - 1].split(',')[1]}" r="2.2"/></svg>`;
}

// Fills an element with a chart. points: [[label, value]], oldest first.
//   kind 'line' (starts at 0, or lower if values do) or 'columns'
//   ticks: { index: text } for the bottom labels
export function chart(host, { points, kind = 'line', fmt = String, title, ticks = {} }) {
  if (!host || points.length < 2) return;
  const vals = points.map((p) => p[1]);
  const low = Math.min(0, ...vals);
  const top = niceTop(Math.max(...vals));
  const bottom = low < 0 ? -niceTop(-low) : 0;
  const y = (v) => T + (1 - (v - bottom) / (top - bottom)) * (H - T - B);
  const slot = (W - L - R) / points.length;
  const x = (i) => (kind === 'line' ? L + (i / (points.length - 1)) * (W - L - R) : L + slot * (i + 0.5));
  const grid = [...new Set([bottom, 0, top / 2, top])];
  const axis = (v) => (Math.abs(v) >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(+v.toFixed(2)));
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('');
  const bw = Math.min(24, slot - 6);
  const marks = kind === 'line'
    ? `<path class="wash" d="${line}L${x(points.length - 1).toFixed(1)} ${y(0)}L${x(0)} ${y(0)}Z"/><path class="line" d="${line}"/><circle class="end" cx="${x(points.length - 1)}" cy="${y(vals[vals.length - 1])}" r="4"/>`
    : points.map((p, i) => {
      const h = Math.max(1, y(0) - y(p[1]));
      const r = Math.min(4, h);
      return `<path class="col${i === points.length - 1 ? ' now' : ''}" d="M${x(i) - bw / 2} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`;
    }).join('');
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(title)}. Latest: ${esc(points[points.length - 1][0])}, ${esc(fmt(vals[vals.length - 1]))}">
    ${grid.map((v) => `<line class="${v === 0 ? 'zero' : 'grid'}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${axis(v)}</text>`).join('')}
    ${Object.entries(ticks).map(([i, t]) => `<text class="tick" x="${x(Number(i))}" y="${H - 5}" text-anchor="middle">${esc(t)}</text>`).join('')}
    ${marks}
    <g class="cross" hidden><line y1="${T}" y2="${H - B}"/><circle r="4"/></g>
  </svg><div class="tip" aria-live="polite" hidden><b></b><span></span></div>`;
  const svg = host.querySelector('svg');
  const cross = host.querySelector('.cross');
  const tip = host.querySelector('.tip');
  let at = points.length - 1;
  function show(i) {
    at = Math.max(0, Math.min(points.length - 1, i));
    const px = x(at);
    cross.removeAttribute('hidden');
    cross.firstElementChild.setAttribute('x1', px);
    cross.firstElementChild.setAttribute('x2', px);
    cross.lastElementChild.setAttribute('cx', px);
    cross.lastElementChild.setAttribute('cy', y(points[at][1]));
    tip.hidden = false;
    tip.firstElementChild.textContent = fmt(points[at][1]);
    tip.lastElementChild.textContent = points[at][0];
    const w = host.clientWidth;
    const half = tip.offsetWidth / 2;
    tip.style.transform = `translate(${Math.max(0, Math.min(w - half * 2, (px / W) * w - half))}px, 0)`;
  }
  const hide = () => {
    cross.setAttribute('hidden', '');
    tip.hidden = true;
  };
  svg.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    show(kind === 'line' ? Math.round(((px - L) / (W - L - R)) * (points.length - 1)) : Math.floor((px - L) / slot));
  });
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('blur', hide);
  svg.addEventListener('focus', () => svg.matches(':focus-visible') && show(at));
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    show(at + (e.key === 'ArrowLeft' ? -1 : 1));
  });
}
