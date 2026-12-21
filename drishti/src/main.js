import './style.css';
import { setupTheme } from './theme.js';
import { createMap } from './map.js';
import { setupPanel } from './ui.js';
import { registerLayers } from './layers/index.js';
import { setupAsk } from './ask.js';
import { startWorld } from './world.js';
import { arrivingFlight, countryPicker, clearArrival, COUNTRIES, findCountry, goToCountry } from './countries.js';
import { setupTools } from './tools.js';
import { setupShare } from './share.js';
import { preload } from './data.js';

setupTheme();
const ui = setupPanel();
const flight = arrivingFlight();
const map = createMap(document.getElementById('map'), flight);
window.__flight = flight;

// The ask box shows once the data has loaded.
document.getElementById('ask').hidden = true;

// Handy for debugging in the browser console and for the browser tests.
window.__ad = { map, ui, ready: false };

// ?country=sg, ?country=bd and so on open another country; no country means India.
const asked = new URLSearchParams(window.location.search).get('country');
const country = COUNTRIES.some((k) => k.code && k.code === asked) ? asked : '';
countryPicker(document.getElementById('country-tabs'), country, map);
preload(country); // all the data downloads start now, in parallel with the map engine

map.on('load', () => {
  if (country) {
    document.querySelector('.tag').textContent = 'medicine access';
    document.getElementById('tools-section').hidden = true; // the tools work on the map of India
    countrySearchOnly(map, ui);
    startWorld(map, ui, country)
      .then((w) => {
        window.__ad.world = w;
        window.__ad.ready = true;
      })
      .catch((err) => {
        ui.layerList.innerHTML = `<p class="note">This country's data could not load: ${String(err.message || err)}</p>`;
        window.__ad.ready = true;
        clearArrival();
        console.error(err);
      });
    return;
  }
  registerLayers(map, ui)
    .then((layers) => {
      window.__ad.layers = layers;
      const tools = setupTools(map, ui, layers);
      window.__ad.tools = tools;
      window.__ad.ask = setupAsk(ui, layers, tools, (text) => {
        const k = findCountry(text);
        if (!k || !k.code) return null;
        goToCountry(k.code, map);
        return `<p>Opening ${k.name}...</p>`;
      });
      return setupShare(map, layers, tools).then((share) => {
        window.__ad.share = share;
        window.__ad.ready = true;
      });
    })
    .catch((err) => {
      ui.layerList.innerHTML = `<p class="note">Map data could not load: ${String(err.message || err)}</p>`;
      window.__ad.ready = true;
      clearArrival();
      console.error(err);
    });
});

// Outside India the box at the top finds countries (pincodes and questions are for India's map).
function countrySearchOnly(map, ui) {
  const form = document.getElementById('ask');
  const input = document.getElementById('ask-input');
  form.hidden = false;
  input.placeholder = 'Search a country';
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const k = findCountry(input.value);
    if (k) return goToCountry(k.code, map);
    ui.showAnswer('<p>Search here finds countries, for example "Sri Lanka" or "UAE". Pincodes, places and questions work on the map of India.</p>');
  });
}
