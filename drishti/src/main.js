import './style.css';
import { setupTheme } from './theme.js';
import { createMap } from './map.js';
import { setupPanel } from './ui.js';
import { registerLayers } from './layers/index.js';
import { setupAsk } from './ask.js';
import { startWorld } from './world.js';
import { arrivingFlight, countryTabs, clearArrival } from './countries.js';
import { setupTools } from './tools.js';
import { setupShare } from './share.js';

setupTheme();
const ui = setupPanel();
const flight = arrivingFlight();
const map = createMap(document.getElementById('map'), flight);
window.__flight = flight;

// The ask box shows once the data has loaded.
document.getElementById('ask').hidden = true;

// Handy for debugging in the browser console and for the browser tests.
window.__ad = { map, ui, ready: false };

// ?country=sg or ?country=nz opens another country; no country means India.
const country = new URLSearchParams(window.location.search).get('country');
countryTabs(document.getElementById('country-tabs'), ['sg', 'nz', 'au', 'eu'].includes(country) ? country : '', map);

map.on('load', () => {
  if (['sg', 'nz', 'au', 'eu'].includes(country)) {
    document.querySelector('.tag').textContent = 'medicine access';
    document.getElementById('tools-section').hidden = true; // the tools work on the map of India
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
      window.__ad.ask = setupAsk(ui, layers, tools);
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
