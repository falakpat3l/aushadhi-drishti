// How everything looks. The cockpit is the normal view, after God's Eye View,
// the project this one started from. The other views (night vision, thermal,
// screen, film) are filters over the globe, also after that project, and
// Daylight is a plain light version. The choice is remembered on this device.
const KEY = 'ad-theme';
const listeners = new Set();
export const VIEWS = [
  ['dark', 'Normal'],
  ['nvg', 'Night vision'],
  ['flir', 'Thermal'],
  ['crt', 'Old screen'],
  ['noir', 'Black and white'],
  ['light', 'Daylight'],
];

// Map colours for each mode. Page colours live in style.css.
export const MAP_COLORS = {
  light: {
    space: '#e9f1f4', // around the globe
    glow: '#ffffff',
    sea: '#c9dde6',
    neighbour: '#f1f0ea',
    neighbourLine: '#d3d3cb',
    land: '#ffffff',
    districtLine: 'rgba(0,0,0,0.16)',
    stateLine: 'rgba(0,0,0,0.55)',
    border: '#22302d',
    dim: '#f0f0ee',
    noData: '#d9d9d9',
    focus: '#10201d',
    label: '#17211f',
    labelHalo: 'rgba(255,255,255,0.9)',
    labelMuted: '#5d6b69',
    // good to bad: green, yellow-green, sand, orange, red
    scale: ['#1f9e89', '#8fcf9f', '#f3e3a6', '#f2a167', '#d4553d'],
  },
  dark: {
    space: '#050508',
    glow: '#0e6f8c',
    sea: '#070b12',
    neighbour: '#10161e',
    neighbourLine: '#1d3a48',
    land: '#0c1118',
    districtLine: 'rgba(5,8,12,0.55)',
    stateLine: 'rgba(6,10,14,0.9)',
    border: '#7fe9ff',
    dim: '#121820',
    noData: '#2a323b',
    focus: '#ffffff',
    label: '#dff7ff',
    labelHalo: 'rgba(5,8,13,0.92)',
    labelMuted: '#7fa3b1',
    scale: ['#1aa58f', '#66b98a', '#c9b765', '#e88a4a', '#f0523f'],
  },
};

let view = 'dark';
export const currentTheme = () => (view === 'light' ? 'light' : 'dark');
export const currentView = () => VIEWS.find((v) => v[0] === view)[1];

export function mapColors() {
  return MAP_COLORS[currentTheme()];
}

// Pass a scene's signal to stop listening when that country closes.
export function onThemeChange(fn, signal) {
  listeners.add(fn);
  signal?.addEventListener('abort', () => listeners.delete(fn));
}

function apply(next) {
  const before = currentTheme();
  view = VIEWS.some((v) => v[0] === next) ? next : 'dark';
  document.documentElement.dataset.theme = currentTheme();
  document.documentElement.dataset.view = view;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', MAP_COLORS[currentTheme()].space);
  document.querySelectorAll('#view-menu [data-view-mode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.viewMode === view)));
  if (before !== currentTheme()) listeners.forEach((fn) => fn(currentTheme()));
  window.dispatchEvent(new Event('ad:view'));
}

export function setupTheme() {
  const button = document.getElementById('theme-toggle');
  const menu = document.getElementById('view-menu');
  menu.innerHTML = VIEWS.map(([id, name]) => `<button type="button" role="menuitemradio" data-view-mode="${id}"><i></i>${name}</button>`).join('');
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    /* private mode: the normal view */
  }
  apply(saved || 'dark');
  const show = (on) => {
    menu.hidden = !on;
    button.setAttribute('aria-expanded', String(on));
  };
  button.addEventListener('click', () => {
    show(menu.hidden);
    if (!menu.hidden) menu.querySelector('[aria-checked=true]').focus();
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-view-mode]');
    if (!b) return;
    apply(b.dataset.viewMode);
    try {
      localStorage.setItem(KEY, view);
    } catch {
      /* ignore */
    }
    show(false);
    button.focus();
  });
  menu.addEventListener('keydown', (e) => {
    const all = [...menu.children];
    const i = all.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
    }
  });
  document.addEventListener('pointerdown', (e) => !menu.hidden && !e.target.closest('#view-menu, #theme-toggle') && show(false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || menu.hidden) return;
    show(false);
    button.focus();
  });
}
