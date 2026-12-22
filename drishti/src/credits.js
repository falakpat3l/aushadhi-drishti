// Who made the data. The short line always stays on the map; every source is
// one tap away in the full list. Credits belong to the open country.
const credits = new Map();
const KEEP = ['engine', 'gev']; // for every country

export function addCredit(id, html) {
  credits.set(id, html);
  render();
}

export function clearCredits() {
  for (const id of credits.keys()) if (!KEEP.includes(id)) credits.delete(id);
  render();
}

function render() {
  const all = document.getElementById('credit-line');
  if (all) all.innerHTML = [...credits.values()].map((h) => `<li>${h}</li>`).join('');
}
