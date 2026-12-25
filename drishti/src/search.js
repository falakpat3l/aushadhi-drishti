// One search box for everything: countries, and on the map of India also
// states, districts, pincodes, coordinates and plain questions.
import { COUNTRIES, countryBy, findCountry, matchCountries, norm, ready, recent, goToCountry } from './countries.js';
import { preload } from './data.js';
import { esc } from './ui.js';
import { icon } from './icons.js';

export function setupSearch(ui) {
  const form = document.getElementById('ask');
  const input = document.getElementById('ask-input');
  const list = document.getElementById('search-list');
  let live = new Set(COUNTRIES.map((k) => k.code));
  ready.then((s) => (live = s));
  let here = '';
  let india = null; // { layers, ask } while the map of India is open
  let trade = null; // the World trade view, while it is open
  let rows = [];
  let active = -1;

  const country = (k) => ({
    pic: 'globe', label: k.name, off: !live.has(k.code), code: k.code,
    sub: !live.has(k.code) ? 'coming soon' : k.code === here ? 'open now' : '',
    run: () => (k.code === here ? ui.open() : goToCountry(k.code)),
  });
  const TRADE_WORDS = /^(world t|trade|ship|logist|pharma comp|compan|port|medicine t|quarter|supply)/;
  const worldTrade = () => ({ pic: 'trade', label: 'World trade', sub: here === 'trade' ? 'open now' : 'ships, medicine, companies', code: 'trade', run: () => (here === 'trade' ? ui.open() : goToCountry('trade')) });
  const starts = (name, q) => norm(name).startsWith(q);

  function find() {
    const text = input.value.trim();
    const q = norm(text);
    if (!q) {
      const last = recent().filter((c) => c !== here && live.has(c)).slice(0, 3).map(countryBy);
      const groups = [...new Set(COUNTRIES.map((k) => k.group))];
      return {
        rows: [
          worldTrade(),
          ...(last.length ? [{ head: 'Recent' }, ...last.map(country)] : []),
          ...groups.flatMap((g) => [{ head: g }, ...COUNTRIES.filter((k) => k.group === g).map(country).sort((a, b) => a.off - b.off)]),
        ],
        pick: -1,
      };
    }
    const found = matchCountries(text).slice(0, 5).map(country);
    if (TRADE_WORDS.test(q)) found.unshift(worldTrade());
    if (trade) found.unshift(...trade.find(q, norm));
    if (india) {
      const { layers, ask } = india;
      if (/^\d{6}$/.test(text)) found.push({ pic: 'pin', label: `Pincode ${text}`, sub: 'India', run: () => ask.run(text) });
      else {
        const states = [...layers.states.values()].filter((p) => starts(p.name, q)).slice(0, 3);
        const districts = layers.districts.rows.filter((p) => starts(p.name, q)).slice(0, 5);
        found.push(...states.map((p) => ({ pic: 'pin', label: p.name, sub: 'State', run: () => layers.pickState(p.slug) })));
        found.push(...districts.map((p) => ({ pic: 'pin', label: p.name, sub: p.state, run: () => layers.showDistrict(p.lgd) })));
      }
      const exact = found.findIndex((r) => !r.off && norm(r.label) === q);
      const near = found.findIndex((r) => !r.off && starts(r.label, q));
      const known = findCountry(text);
      found.push({ pic: 'ask', label: text, sub: 'Ask about India', run: () => ask.run(text) });
      const pick = known && live.has(known.code) ? found.findIndex((r) => r.code === known.code) : /^\d{6}$/.test(text) ? found.length - 2 : exact >= 0 ? exact : near >= 0 ? near : found.length - 1;
      return { rows: found, pick };
    }
    found.push({ pic: 'pin', label: text, sub: 'Look it up in India', run: () => goToCountry('', { then: text }) });
    return { rows: found, pick: Math.max(0, found.findIndex((r) => !r.off)) };
  }

  function mark(i) {
    active = i;
    list.querySelectorAll('[role=option]').forEach((li) => li.setAttribute('aria-selected', String(Number(li.dataset.i) === i)));
    const li = list.querySelector(`#find-${i}`);
    if (li) input.setAttribute('aria-activedescendant', li.id);
    else input.removeAttribute('aria-activedescendant');
    return li;
  }
  function draw() {
    const f = find();
    rows = f.rows;
    list.innerHTML = rows.map((r, i) => (r.head
      ? `<li class="find-head" role="presentation">${esc(r.head)}</li>`
      : `<li role="option" id="find-${i}" data-i="${i}" aria-disabled="${!!r.off}">${icon(r.pic)}<span>${esc(r.label)}</span>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</li>`)).join('');
    if (list.hidden) {
      list.hidden = false;
      list.scrollTop = 0;
      input.setAttribute('aria-expanded', 'true');
    }
    mark(f.pick);
  }
  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }
  function choose(r) {
    if (!r || r.head || r.off) return;
    close();
    input.blur();
    input.value = r.code != null ? '' : r.label.replace(/^Pincode /, '');
    r.run();
  }
  const step = (by) => {
    let i = active;
    do i += by; while (rows[i] && (rows[i].head || rows[i].off));
    if (rows[i]) mark(i)?.scrollIntoView({ block: 'nearest' });
  };

  input.addEventListener('focus', () => {
    input.select();
    draw();
  });
  input.addEventListener('input', draw);
  input.addEventListener('blur', () => setTimeout(close, 100));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) draw();
      step(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Escape') {
      close();
      input.blur();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (list.hidden || !rows.length) draw();
    choose(rows[active]);
  });
  list.addEventListener('mousedown', (e) => e.preventDefault()); // keep the box focused while picking
  list.addEventListener('pointerover', (e) => {
    const r = rows[Number(e.target.closest('li[data-i]')?.dataset.i)];
    if (r?.code != null && !r.off && r.code !== here) preload(r.code).catch(() => {}); // ready before the click
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-i]');
    if (li) choose(rows[Number(li.dataset.i)]);
  });
  // Press / anywhere to search.
  window.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    e.preventDefault();
    input.focus();
  });

  return {
    setPlace(code, ctx = null) {
      here = code;
      india = ctx?.layers ? ctx : null;
      trade = ctx?.trade || null;
      input.placeholder = code === 'trade' ? 'Search a company, port, route or country' : code ? 'Search a country' : 'Search a place, pincode or country';
    },
  };
}
