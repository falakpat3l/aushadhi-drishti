// Small line icons, drawn here so nothing extra has to download.
const PATHS = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  near: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>',
  draw: '<path d="M5 8.5 13.5 4l6 7-4 8.5L6 18z"/><circle cx="5" cy="8.5" r="1.6"/><circle cx="13.5" cy="4" r="1.6"/><circle cx="19.5" cy="11" r="1.6"/><circle cx="15.5" cy="19.5" r="1.6"/><circle cx="6" cy="18" r="1.6"/>',
  view: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/><path d="M9 12h6"/>',
  share: '<path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7L12 6.3"/><path d="M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.1-1.1"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5.4 5 11.600 0 17M12 3.500c-5 5.400-5 11.600 0 17"/>',
  pin: '<path d="M12 21s6.500-6 6.500-11a6.500 6.500 0 0 0-13 0c0 5 6.500 11 6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  ask: '<path d="M4 5.500h16v10.500H11l-4.500 3.500V16H4z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  fold: '<path d="m14.500 6-6 6 6 6"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

export function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
}
