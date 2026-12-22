// The panel: a card on the left on computers, a sheet you can drag on phones.
import { isPhone, calm } from './fly.js';

const $ = (id) => document.getElementById(id);

export function setupPanel() {
  const panel = $('panel');
  const body = $('panel-body');
  const fold = $('panel-fold');
  const legend = $('legend');

  // ---- phones: the sheet rests at one of three heights ----
  let rest = 'half';
  const heights = () => {
    const full = panel.offsetHeight;
    const peek = Math.min(full, $('sheet-top').offsetHeight + 6);
    return { peek, half: Math.min(full, Math.max(peek, Math.round(window.innerHeight * 0.44))), full };
  };
  const place = (visible) => {
    panel.style.transform = `translate3d(0, ${panel.offsetHeight - visible}px, 0)`;
    document.body.classList.toggle('sheet-high', visible > window.innerHeight - 190); // the tool buttons make room
  };
  function settle(to) {
    rest = to;
    const h = heights()[to];
    panel.classList.remove('dragging');
    place(h);
    document.body.style.setProperty('--sheet', `${h}px`);
    panel.dataset.visible = h;
    panel.dataset.rest = to;
    body.style.paddingBottom = `${panel.offsetHeight - h + 28}px`; // the last line can always be reached
  }
  let drag = null;
  $('sheet-top').addEventListener('pointerdown', (e) => {
    if (!isPhone() || e.target.closest('button, a')) return;
    drag = { y: e.clientY, from: Number(panel.dataset.visible), at: Number(panel.dataset.visible), last: e.clientY, t: e.timeStamp, v: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  });
  $('sheet-top').addEventListener('pointermove', (e) => {
    if (!drag) return;
    const h = heights();
    const dt = Math.max(1, e.timeStamp - drag.t);
    drag.v = 0.7 * ((drag.last - e.clientY) / dt) + 0.3 * drag.v; // pixels per ms, up is positive
    drag.last = e.clientY;
    drag.t = e.timeStamp;
    drag.at = Math.max(h.peek * 0.8, Math.min(h.full, drag.from + drag.y - e.clientY));
    if (Math.abs(drag.y - e.clientY) > 4) drag.moved = true;
    panel.classList.add('dragging');
    place(drag.at);
  });
  const drop = () => {
    if (!drag) return;
    const { at, v, moved } = drag;
    drag = null;
    const h = heights();
    if (!moved) return settle(rest === 'half' ? 'full' : 'half'); // a tap on the handle
    const aim = at + Math.max(-1.1, Math.min(1.1, v)) * 190; // carry a flick through, one stop at a time
    const order = ['peek', 'half', 'full'];
    settle(order.reduce((a, b) => (Math.abs(h[b] - aim) < Math.abs(h[a] - aim) ? b : a)));
  };
  $('sheet-top').addEventListener('pointerup', drop);
  $('sheet-top').addEventListener('pointercancel', drop);

  // ---- computers: the card slides off to the left ----
  let open = true;
  const keyTo = (el) => legend.parentNode !== el && el.append(legend);
  function setOpen(on) {
    open = on;
    document.body.classList.toggle('panel-open', on);
    fold.setAttribute('aria-expanded', String(on));
    fold.setAttribute('aria-label', on ? 'Hide the panel' : 'Show the panel');
    body.inert = $('sheet-top').inert = !isPhone() && !on; // nothing hidden can take the keyboard
    keyTo(on || isPhone() ? $('legend-slot') : document.querySelector('.stage'));
  }
  fold.addEventListener('click', () => {
    setOpen(!open);
    window.dispatchEvent(new Event('ad:room')); // the map shifts to fill the space
  });

  // The colour key sits in the panel, and floats on the map while the panel is hidden.
  function layout() {
    if (isPhone()) {
      body.inert = $('sheet-top').inert = false;
      keyTo($('legend-slot'));
      settle(rest);
    } else {
      panel.style.transform = '';
      document.body.classList.remove('sheet-high');
      body.style.paddingBottom = '';
      setOpen(open);
    }
  }
  let wait = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(wait);
    wait = requestAnimationFrame(() => {
      layout();
      window.dispatchEvent(new Event('ad:room'));
    });
  });
  setOpen(true);

  const bring = (sec) => {
    sec.hidden = false;
    if (isPhone()) {
      if (rest === 'peek') settle('half');
    } else setOpen(true);
    body.scrollTo({ top: Math.max(0, sec.offsetTop - 8), behavior: calm() ? 'auto' : 'smooth' });
  };
  let toastTimer = 0;

  const ui = {
    open: () => (isPhone() ? settle(rest === 'peek' ? 'half' : rest) : setOpen(true)),
    layout,
    // Phones: get out of the way of the map (a tool needs taps, or a place was just picked).
    aside(to = 'peek') {
      if (isPhone() && (to === 'peek' || rest === 'full')) settle(to);
    },
    layerList: $('layer-list'),
    legend,
    crumbs: $('crumbs'),
    // Where you are, in one glance: the path, the place, the question and the key numbers.
    head({ path = [], title, sub, stats = [] }) {
      $('crumbs').innerHTML = `<div class="path">${path.map(([label, go]) => (go ? `<button type="button" data-go="${go}">${esc(label)}</button>` : `<span>${esc(label)}</span>`)).join('<i>/</i>')}</div>
        <h1>${esc(title)}</h1>
        ${sub ? `<p>${esc(sub)}</p>` : ''}
        ${stats.length ? `<dl class="stats">${stats.map(([k, v]) => `<div><dd>${esc(v)}</dd><dt>${esc(k)}</dt></div>`).join('')}</dl>` : ''}`;
      if (isPhone() && !drag) settle(rest); // the peek height follows the title
    },
    busy(name) {
      document.body.classList.add('busy');
      ui.aside('half');
      ui.hideDetail();
      $('answer-section').hidden = true;
      body.scrollTo({ top: 0 });
      ui.head({ title: name, path: [['Opening', null]] });
    },
    done() {
      document.body.classList.remove('busy');
    },
    showDetail(title, html) {
      $('detail-title').textContent = title;
      $('detail').innerHTML = html;
      ui.aside('half');
      bring($('detail-section'));
    },
    hideDetail() {
      $('detail-section').hidden = true;
    },
    showAnswer(html) {
      $('answer').innerHTML = html;
      bring($('answer-section'));
    },
    hideAnswer() {
      $('answer-section').hidden = true;
    },
    toast(text) {
      const t = $('toast');
      t.textContent = text;
      t.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('on'), 4200);
    },
  };
  $('detail-close').addEventListener('click', () => {
    ui.hideDetail();
    window.dispatchEvent(new Event('ad:detail-closed'));
  });
  $('answer-close').addEventListener('click', () => ($('answer-section').hidden = true));
  requestAnimationFrame(layout);
  return ui;
}

// The same panel for one scene: it goes quiet once that country has closed,
// so a slow answer never lands on the next country.
export function sceneUi(ui, signal) {
  return new Proxy(ui, {
    get(t, k) {
      const v = t[k];
      return typeof v === 'function' ? (...a) => (signal.aborted ? undefined : v(...a)) : v;
    },
  });
}

// A ranked list with bars. rows: [attribute, id, name, extra, score]
export function rankList(rows, max = 100) {
  return `<ol class="rank">${rows.map(([attr, id, name, extra, score]) => `<li><button type="button" data-${attr}="${esc(id)}"><span class="who">${esc(name)}${extra ? ` <small>${esc(extra)}</small>` : ''}</span><b>${Math.round(score)}</b><i style="--v:${Math.max(2, Math.min(100, (score / max) * 100))}%"></i></button></li>`).join('')}</ol>`;
}

export const kv = (rows, html = false) => `<table class="kv">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${html ? v : esc(v)}</td></tr>`).join('')}</table>`;

// Big round numbers for the headline figures: 1.4 billion, 26.3 million.
export function short(v, indian = false) {
  if (v == null) return 'n/a';
  const f = (x) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString(indian ? 'en-IN' : 'en-GB');
  if (indian) return v >= 1e7 ? `${f(v / 1e7)} crore` : v >= 1e5 ? `${f(v / 1e5)} lakh` : Math.round(v).toLocaleString('en-IN');
  return v >= 1e9 ? `${f(v / 1e9)} billion` : v >= 1e6 ? `${f(v / 1e6)} million` : Math.round(v).toLocaleString('en-GB');
}

// Escape text before putting it into HTML.
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
