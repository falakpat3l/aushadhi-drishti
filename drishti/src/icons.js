// Small line icons, drawn here so nothing extra has to download.
const PATHS = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  near: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>',
  draw: '<path d="M5 8.5 13.5 4l6 7-4 8.5L6 18z"/><circle cx="5" cy="8.5" r="1.6"/><circle cx="13.5" cy="4" r="1.6"/><circle cx="19.5" cy="11" r="1.6"/><circle cx="15.5" cy="19.5" r="1.6"/><circle cx="6" cy="18" r="1.6"/>',
  view: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/><path d="M9 12h6"/>',
  share: '<path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L12 6.3"/><path d="M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.1-1.1"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5.4 5 11.6 0 17M12 3.500c-5 5.4-5 11.6 0 17"/>',
  pin: '<path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  ask: '<path d="M4 5.500h16v10.500H11l-4.5 3.500V16H4z"/>',
  trade: '<path d="M3 15h18l-2.5 5h-13z"/><path d="M6 15v-4h12v4M9 11V7h6v4M12 7V4"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  pill: '<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-45 12 12)"/><path d="m9.2 9.2 5.6 5.6"/>',
  firm: '<path d="M5 20.500V4.500h9v16M14 9.500h5v11M3 20.500h18M8 8.500h3M8 12.500h3M8 16.500h3"/>',
  truck: '<path d="M2.5 6h11.500v10.500H2.500zM14 10h4l3.5 3.500v3H14z"/><circle cx="7" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/>',
  versus: '<path d="M12 3v18M7.500 7H3.500v10h4M16.500 7h4v10h-4"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  fold: '<path d="m14.5 6-6 6 6 6"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

export function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
}
