import './style.css';
import { setupTheme } from './theme.js';
import { createMap, setupControls } from './map.js';
import { fitTo, calm, framePadding, globeView } from './fly.js';
import { setupPanel, sceneUi, esc } from './ui.js';
import { openScene } from './scene.js';
import { registerLayers } from './layers/index.js';
import { setupAsk } from './ask.js';
import { startWorld } from './world.js';
import { addWorld, countryBy, COUNTRIES, onGo, ready, remember } from './countries.js';
import { setupTools } from './tools.js';
import { setupShare } from './share.js';
import { setupSearch } from './search.js';
import { preload } from './data.js';
import { clearCredits } from './credits.js';
import { fillIcons } from './icons.js';

fillIcons();
setupTheme();
const ui = setupPanel();
const search = setupSearch(ui);

// ?country=sg, ?country=bd and so on open another country; no country means India.
function asked() {
  const q = new URLSearchParams(window.location.search);
  const code = q.get('country');
  return { code: COUNTRIES.some((k) => k.code && k.code === code) ? code : '', area: q.get('area') };
}
const first = asked();
preload(first.code).catch(() => {}); // the data starts downloading while the map engine starts
const shared = !first.code && ['state', 'district', 'pin', 'at', 'near', 'area'].some((k) => new URLSearchParams(window.location.search).has(k));
const [lng, lat] = countryBy(first.code).center;
const map = createMap(document.getElementById('map'), globeView({ lng: lng - 30, lat: lat * 0.6 }));
setupControls(map);
window.addEventListener('ad:room', () => map.easeTo({ padding: framePadding(), duration: calm() ? 0 : 360 }));

// Handy for debugging in the browser console and for the browser tests.
window.__ad = { map, ui, ready: false, show };

// Land and country dots, always there.
let world = null;
const grounded = new Promise((done) => map.once('load', done)).then(() => addWorld(map)).then((w) => {
  world = w;
  w.setCurrent(here);
}).catch(console.warn);
let here = first.code;
let scene = null; // the open country
let clearing = Promise.resolve(); // the last country, on its way out
let turn = 0; // goes up with every pick, so only the latest one opens

// Open a country on the globe. No page load: the camera flies while the old
// country fades out, its data arrives, and the new one fades in on the way down.
async function show(code, { area = null, push = true, animate = true, fit = true, then = null } = {}) {
  const mine = ++turn;
  here = code;
  const to = countryBy(code);
  const loading = preload(code);
  loading.catch(() => {});
  window.__ad.ready = false;
  document.body.dataset.country = code || 'in';
  document.title = `${to.name}: aushadhi-drishti`;
  remember(code);
  search.setPlace(code);
  ui.busy(to.name);
  if (push) {
    const q = new URLSearchParams(code ? { country: code, ...(area ? { area } : {}) } : {}).toString();
    window.history.pushState({ code, area }, '', window.location.pathname + (q ? `?${q}` : ''));
  }
  const old = scene;
  scene = null;
  if (old) clearing = Promise.all([clearing, old.fadeOut()]).then(() => old.close());
  world?.setCurrent(code);
  if (fit && !area) fitTo(map, [to.bbox.slice(0, 2), to.bbox.slice(2)], animate, 9);

  try {
    const live = await ready;
    await Promise.all([live.has(code) ? loading : null, clearing, grounded]);
    if (mine !== turn) return;
    if (!live.has(code)) {
      ui.head({ title: to.name, path: [] });
      ui.legend.innerHTML = '';
      ui.layerList.innerHTML = `<p class="hint">${esc(to.name)} is coming soon: there are no official figures for all of its regions yet.</p>`;
      document.getElementById('soon').innerHTML = '';
      ui.done();
      window.__ad.ready = true;
      return;
    }
    clearCredits();
    const s = openScene(map);
    scene = s;
    const quiet = sceneUi(ui, s.signal);
    if (code) {
      window.__ad.world = await startWorld(s, quiet, code, area);
    } else {
      const layers = await registerLayers(s, quiet);
      const tools = setupTools(s, quiet, layers);
      const ask = setupAsk(quiet, layers, tools, s.signal);
      Object.assign(window.__ad, { layers, tools, ask });
      s.reveal();
      window.__ad.share = await setupShare(s, layers, tools);
      if (mine === turn) search.setPlace('', { layers, ask });
      if (then && mine === turn) ask.run(then);
    }
    s.reveal();
  } catch (err) {
    if (mine !== turn) return; // another country was picked meanwhile
    console.warn(err);
    ui.head({ title: to.name, path: [] });
    ui.layerList.innerHTML = `<p class="note">${esc(to.name)} could not load (${esc(err.message || err)}).</p><button type="button" class="plain" id="retry">Try again</button>`;
    document.getElementById('retry').addEventListener('click', () => show(code, { area, push: false }));
  }
  if (mine !== turn) return;
  ui.done();
  window.__ad.ready = true;
}

onGo((code, opts) => show(code, opts));
window.addEventListener('popstate', () => {
  const { code, area } = asked();
  show(code, { area, push: false });
});
document.getElementById('share').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    ui.toast('Link copied. It opens this same view.');
  } catch {
    ui.toast(`Copy this link: ${window.location.href}`);
  }
});

// Come in from space, unless the link asks for an exact view.
map.once('load', () => show(first.code, { area: first.area, push: false, animate: !shared && !calm() }));
