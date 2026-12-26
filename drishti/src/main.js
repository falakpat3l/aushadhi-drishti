import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './style.css';
import { setupTheme } from './theme.js';
import { createMap, setupControls } from './map.js';
import { fitTo, flyTo, calm, framePadding, globeView } from './fly.js';
import { setupPanel, sceneUi, esc } from './ui.js';
import { openScene } from './scene.js';
import { registerLayers } from './layers/index.js';
import { setupAsk } from './ask.js';
import { startWorld } from './world.js';
import { startTrade, TRADE, WIDE } from './trade.js';
import { addWorld, countryBy, COUNTRIES, onGo, ready, remember } from './countries.js';
import { setupTools } from './tools.js';
import { setupShare } from './share.js';
import { setupSearch } from './search.js';
import { preload } from './data.js';
import { clearCredits } from './credits.js';
import { fillIcons, icon } from './icons.js';
import { setupHud } from './hud.js';
import { setupCompare } from './compare.js';

fillIcons();
setupTheme();
const ui = setupPanel();
const search = setupSearch(ui);

// ?country=sg, ?country=bd and so on open another country; ?view=trade opens
// World trade (pick= names what is open in it); neither means India.
const placeOf = (code) => (code === 'trade' ? TRADE : countryBy(code));
function asked() {
  const q = new URLSearchParams(window.location.search);
  if (q.get('view') === 'trade') return { code: 'trade', area: null, pick: q.get('pick') };
  const code = q.get('country');
  return { code: COUNTRIES.some((k) => k.code && k.code === code) ? code : '', area: q.get('area') };
}
// Most countries are listed in the weekly build, so a link to one waits for that list.
if (new URLSearchParams(window.location.search).has('country')) await ready;
const first = asked();
preload(first.code).catch(() => {}); // the data starts downloading while the map engine starts
const shared = !first.code && ['state', 'district', 'pin', 'at', 'near', 'area'].some((k) => new URLSearchParams(window.location.search).has(k));
const [lng, lat] = placeOf(first.code).center;
const map = createMap(document.getElementById('map'), globeView({ lng: lng - 30, lat: lat * 0.6 }));
setupControls(map);
const hud = setupHud(map);
const compare = setupCompare();
// Any card can send you to a country's place in World trade.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-trade]');
  if (b) show('trade', { pick: `country:${b.dataset.trade}` });
});
window.addEventListener('ad:room', () => map.easeTo({ padding: framePadding(), duration: calm() ? 0 : 360 }));

// Handy for debugging in the browser console and for the browser tests.
window.__ad = { map, ui, ready: false, show, compare };

// Land and country dots, always there.
let world = null;
const grounded = new Promise((done) => map.once('load', done)).then(() => addWorld(map)).then((w) => {
  world = w;
  w.setCurrent(here);
}).catch(console.warn);
let here = first.code;
let scene = null; // the open country
let clearing = Promise.resolve(); // the last country, on its way out
let lastMap = first.code === 'trade' ? '' : first.code; // the pharmacy map to go back to
let turn = 0; // goes up with every pick, so only the latest one opens

// One button switches between the pharmacy maps and World trade.
const swap = document.getElementById('trade-open');
function tradeButton(on) {
  swap.innerHTML = `${icon(on ? 'pin' : 'trade')}<span>${on ? 'Pharmacy map' : 'World trade'}</span>`;
}
swap.addEventListener('click', () => show(here === 'trade' ? lastMap : 'trade'));

// Open a country on the globe. No page load: the camera flies while the old
// country fades out, its data arrives, and the new one fades in on the way down.
async function show(code, { area = null, push = true, animate = true, fit = true, then = null, pick = null } = {}) {
  const mine = ++turn;
  here = code;
  const trade = code === 'trade';
  const to = placeOf(code);
  if (!trade) lastMap = code;
  tradeButton(trade);
  const loading = preload(code);
  loading.catch(() => {});
  window.__ad.ready = false;
  document.body.dataset.country = code || 'in';
  document.title = `${to.name}: aushadhi-drishti`;
  if (!trade) remember(code);
  search.setPlace(code);
  hud.place(to.name);
  ui.busy(to.name);
  if (push) {
    const q = new URLSearchParams(trade ? { view: 'trade', ...(pick ? { pick } : {}) } : code ? { country: code, ...(area ? { area } : {}) } : {}).toString();
    window.history.pushState({ code, area }, '', window.location.pathname + (q ? `?${q}` : ''));
  }
  if (!trade) document.body.classList.remove('board');
  const old = scene;
  scene = null;
  if (old) clearing = Promise.all([clearing, old.fadeOut()]).then(() => old.close());
  world?.setCurrent(code);
  if (trade) {
    document.body.classList.toggle('board', window.matchMedia(WIDE).matches); // so the globe flies to the right spot
    const [x, y] = TRADE.center;
    if (animate) flyTo(map, globeView({ lng: x, lat: y }));
    else map.jumpTo({ ...globeView({ lng: x, lat: y }), padding: framePadding(), bearing: 0, pitch: 0 });
  } else if (fit && !area) fitTo(map, [to.bbox.slice(0, 2), to.bbox.slice(2)], animate, 9);

  try {
    const live = await ready;
    await Promise.all([trade || live.has(code) ? loading : null, clearing, grounded]);
    if (mine !== turn) return;
    if (!trade && !live.has(code)) {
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
    if (trade) {
      window.__ad.trade = await startTrade(s, quiet, { pick });
      if (mine === turn) search.setPlace('trade', { trade: window.__ad.trade });
    } else if (code) {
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
    document.getElementById('retry').addEventListener('click', () => show(code, { area, pick, push: false }));
  }
  if (mine !== turn) return;
  ui.done();
  window.__ad.ready = true;
  document.getElementById('boot')?.classList.add('off');
}

onGo((code, opts) => show(code, opts));
window.addEventListener('popstate', () => {
  const { code, ...rest } = asked();
  show(code, { ...rest, push: false });
});
document.getElementById('share').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    ui.toast('Link copied. It opens this same view.');
  } catch {
    ui.toast(`Copy this link: ${window.location.href}`);
  }
});

// The app works again without a connection, and can be put on the home screen.
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));

// Come in from space, unless the link asks for an exact view.
map.once('load', () => show(first.code, { area: first.area, pick: first.pick, push: false, animate: !shared && !calm() }));
