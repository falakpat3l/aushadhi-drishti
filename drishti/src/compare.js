// Two countries side by side, on every figure both have. ?compare=IND,USA
// opens it, so a comparison can be shared.
import { esc } from './ui.js';
import { FACTS, world } from './profile.js';

export function setupCompare() {
  const box = document.getElementById('compare');
  const body = document.getElementById('compare-body');
  let map = null;
  let pair = ['IND', 'USA'];
  let back = null; // what had the keyboard before

  function save(open) {
    const u = new URL(window.location.href);
    if (open) u.searchParams.set('compare', pair.join(','));
    else u.searchParams.delete('compare');
    window.history.replaceState(window.history.state, '', u.toString().replace(/%2C/g, ',').replace(/%3A/g, ':'));
  }
  function draw() {
    const names = [...map.values()].filter((c) => c.name).sort((a, b) => a.name.localeCompare(b.name));
    const pickers = pair.map((iso, i) => `<select data-side="${i}" aria-label="${i ? 'Second' : 'First'} country">${names.map((c) => `<option value="${c.iso}" ${c.iso === iso ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`);
    const [a, b] = pair.map((iso) => map.get(iso));
    let group = '';
    const rows = FACTS.filter((f) => f.get(a) != null || f.get(b) != null).map((f) => {
      const v = [f.get(a), f.get(b)];
      const max = Math.max(...v.filter((x) => x != null), 1e-9);
      const cell = (x, side) => `<td class="${side}">${x == null ? '<span class="none">no figure</span>' : `<b>${esc(f.fmt(x))}</b><i style="--v:${Math.max(2, (100 * x) / max).toFixed(1)}%"></i>`}</td>`;
      const head = f.group !== group ? `<tr class="cap"><td colspan="3">${esc((group = f.group))}</td></tr>` : '';
      return `${head}<tr>${cell(v[0], 'l')}<th scope="row">${esc(f.label)}</th>${cell(v[1], 'r')}</tr>`;
    });
    body.innerHTML = `<div class="versus">${pickers[0]}<button type="button" data-swap aria-label="Swap the two countries">VS</button>${pickers[1]}</div>
      <table class="duel">${rows.join('')}</table>
      <p class="note">Each figure is the latest one that country has, so the years can differ. Bars compare the two on that line only. Pharmacies are the ones on open maps, so a country that is mapped less looks lower than it really is.</p>`;
  }
  async function open(one, two) {
    back = document.activeElement;
    box.showModal();
    body.innerHTML = '<p class="hint">Loading the figures</p>';
    map = await world();
    if (one && map.has(one)) pair = [one, two && map.has(two) ? two : one === pair[1] || pair[0] === one ? (one === 'IND' ? 'USA' : 'IND') : pair[0]];
    if (!map.has(pair[0]) || !map.has(pair[1])) {
      body.innerHTML = '<p class="hint">The country figures are not available right now. Try again later.</p>';
      return;
    }
    draw();
    save(true);
  }
  body.addEventListener('change', (e) => {
    const s = e.target.dataset.side;
    if (s == null) return;
    pair[Number(s)] = e.target.value;
    draw();
    body.querySelector(`[data-side="${s}"]`).focus();
    save(true);
  });
  body.addEventListener('click', (e) => {
    if (!e.target.closest('[data-swap]')) return;
    pair.reverse();
    draw();
    save(true);
  });
  box.addEventListener('click', (e) => (e.target === box || e.target.closest('.x')) && box.close());
  box.addEventListener('close', () => {
    save(false);
    back?.focus?.();
  });
  document.getElementById('compare-open').addEventListener('click', () => open());
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-compare]');
    if (b) open(b.dataset.compare);
  });
  const asked = new URLSearchParams(window.location.search).get('compare')?.split(',');
  if (asked?.length === 2) open(asked[0].toUpperCase(), asked[1].toUpperCase());
  return { open };
}
