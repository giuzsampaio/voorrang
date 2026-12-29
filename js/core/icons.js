// Voorrang icon set: 24×24, 2px round strokes, currentColor. Static trusted strings only.
// Use ui.icon(name) (or icon() from here). See tools/fixtures/icons.html for a gallery.

const SVG_NS = 'http://www.w3.org/2000/svg';
const dot = (x, y, r = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;

export const ICONS = {
  // navigation
  home: '<path d="M4 11.2 12 4l8 7.2"/><path d="M6 9.8V20h12V9.8"/><path d="M10 20v-5.5h4V20"/>',
  road: '<path d="M8.5 3 5 21"/><path d="M15.5 3 19 21"/><path d="M12 4v2.5M12 10.5v3M12 17.5V20"/>',
  target: `<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>${dot(12, 12, 1.2)}`,
  audio: '<path d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3"/><rect x="3" y="13.5" width="4.5" height="7" rx="1.8"/><rect x="16.5" y="13.5" width="4.5" height="7" rx="1.8"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.7-3.5 3.5-5.5 7.2-5.5s6.5 2 7.2 5.5"/>',
  chart: '<path d="M5 20v-9M12 20V4M19 20v-6"/>',
  back: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevronRight: '<path d="m9 5 7 7-7 7"/>',
  chevronLeft: '<path d="m15 5-7 7 7 7"/>',
  chevronDown: '<path d="m5 9 7 7 7-7"/>',
  settings: '<path d="M4 7h9M17.5 7H20M4 12h2.5M11 12h9M4 17h7M15.5 17H20"/><circle cx="15.3" cy="7" r="2.2"/><circle cx="8.7" cy="12" r="2.2"/><circle cx="13.3" cy="17" r="2.2"/>',
  more: `${dot(5.5, 12, 1.5)}${dot(12, 12, 1.5)}${dot(18.5, 12, 1.5)}`,
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',

  // feedback and game
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6z"/>',
  starFill: '<path fill="currentColor" d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6z"/>',
  flame: '<path d="M12.5 3c.3 3 1.9 4.5 3.3 6.2 1.2 1.5 2.2 3 2.2 5a6 6 0 0 1-12 0c0-1.9.8-3.5 2-4.7.2 1.5.8 2.5 1.9 3.1C9.8 9.3 10.6 5.8 12.5 3z"/>',
  flameFill: '<path fill="currentColor" d="M12.5 3c.3 3 1.9 4.5 3.3 6.2 1.2 1.5 2.2 3 2.2 5a6 6 0 0 1-12 0c0-1.9.8-3.5 2-4.7.2 1.5.8 2.5 1.9 3.1C9.8 9.3 10.6 5.8 12.5 3z"/>',
  bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3z"/>',
  boltFill: '<path fill="currentColor" d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3z"/>',
  sparkle: '<path d="m12 4 1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8L12 4z"/><path d="M19 4v3M17.5 5.5h3M5.5 17v2.5M4.2 18.2h2.6"/>',
  trophy: '<path d="M8 4.5h8v5a4 4 0 0 1-8 0v-5z"/><path d="M8 6H5v1.3a3.2 3.2 0 0 0 3.2 3.2M16 6h3v1.3a3.2 3.2 0 0 1-3.2 3.2"/><path d="M12 13.5V17M8.5 20.5h7M9.8 17h4.4v3.5H9.8z"/>',
  medal: '<circle cx="12" cy="14.5" r="5.5"/><path d="M8.8 9.9 6.5 3.5h4l1.5 4M15.2 9.9l2.3-6.4h-4L12 7.5"/><path d="m12 12 .8 1.7 1.8.2-1.3 1.3.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.3 1.8-.2L12 12z"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 0 1 0 11H9"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 0 1-13.2 4.9M4.5 12a7.5 7.5 0 0 1 13.2-4.9"/><path d="M18.5 3.5v4h-4M5.5 20.5v-4h4"/>',
  backspace: '<path d="M9 5.5h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9L3 12l6-6.5z"/><path d="m12 9.5 5 5M17 9.5l-5 5"/>',

  // media
  play: '<path fill="currentColor" d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5z"/>',
  pause: '<rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
  volume: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',

  // content types
  learn: '<path d="M12 6.5C10.3 5 7.8 4.5 3.5 4.8v13.4c4.3-.3 6.8.2 8.5 1.7 1.7-1.5 4.2-2 8.5-1.7V4.8c-4.3-.3-6.8.2-8.5 1.7z"/><path d="M12 6.5v13.4"/>',
  cards: '<rect x="4" y="7.5" width="12.5" height="12.5" rx="2.5"/><path d="M8 4h9.5A2.5 2.5 0 0 1 20 6.5V16"/>',
  story: '<path d="M12 6.5C10.5 5 8 4.5 4 4.5v13c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-13c-4 0-6.5.5-8 2z"/><path d="M12 6.5v13"/>',
  exam: '<rect x="5" y="4.5" width="14" height="16.5" rx="2.5"/><path d="M9 4.5v-1h6v1"/><path d="m9 13 2.2 2.2 4.3-4.4"/>',
  trap: `<path d="M12 4.2 21 19.5H3L12 4.2z"/><path d="M12 10v4.3"/>${dot(12, 16.8)}`,
  sign: '<circle cx="12" cy="8.5" r="5.5"/><path d="M12 14v7M9 21h6M9.5 8.5h5"/>',
  quiz: `<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2.9-1.2 1.9"/>${dot(12, 16.6)}`,
  bookmark: '<path d="M7 4h10v16.5l-5-3.5-5 3.5V4z"/>',
  bulb: '<path d="M9.5 17.5h5M10.5 20.5h3"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.2 1.1 2v1.2h5v-1.2c0-.8.4-1.4 1.1-2A6 6 0 0 0 12 3.5z"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.5 5.2 3.5 8.5s-1.1 6.2-3.5 8.5c-2.4-2.3-3.5-5.2-3.5-8.5s1.1-6.2 3.5-8.5z"/>',
  list: `<path d="M9 6.5h11M9 12h11M9 17.5h11"/>${dot(4.8, 6.5)}${dot(4.8, 12)}${dot(4.8, 17.5)}`,
  map: '<path d="M9 5 4 7v13l5-2 6 2 5-2V5l-5 2-6-2z"/><path d="M9 5v13M15 7v13"/>',
  pin: '<path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.3"/>',
  flag: '<path d="M6 21V4"/><path d="M6 5h11.5l-2.3 3.5 2.3 3.5H6"/>',
  pie: '<path d="M3.5 12.5h17l-1.7 6.5H5.2l-1.7-6.5z"/><path d="M5.2 12.5c.5-3.4 3.3-5.8 6.8-5.8s6.3 2.4 6.8 5.8"/><path d="M10 9.8v-1M14 9.8v-1M12 9.3v-1.1"/>',

  // topics
  lanes: '<path d="M5 3v18M19 3v18M12 3.5v3M12 10.5v3M12 17.5v3"/>',
  junction: '<path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"/>',
  gauge: `<path d="M5.2 18a8.5 8.5 0 1 1 13.6 0"/><path d="m12 13.5 3.6-5"/>${dot(12, 13.5, 1.4)}`,
  parking: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M10 16.5v-9h2.7a2.7 2.7 0 0 1 0 5.4H10"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16 9.5 9.5h5L18 16M9.5 9.5 12 16H6M14.5 9.5l-1-3H16"/>',
  car: '<path d="m5 11 1.5-4a2.2 2.2 0 0 1 2-1.5h7a2.2 2.2 0 0 1 2 1.5l1.5 4"/><rect x="3.5" y="11" width="17" height="6" rx="2"/><path d="M6.5 17v2M17.5 17v2M7 14h1.5M15.5 14H17"/>',
  scale: '<path d="M12 4v16M8 20h8M5 7h14"/><path d="m5 7-2.5 6a2.7 2.7 0 0 0 5 0L5 7zM19 7l-2.5 6a2.7 2.7 0 0 0 5 0L19 7z"/>',
  light: `<rect x="7.5" y="2.5" width="9" height="19" rx="3.5"/><circle cx="12" cy="7" r="1.5"/><circle cx="12" cy="12" r="1.5"/>${dot(12, 17, 1.7)}`,

  // utility
  calendar: '<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  info: `<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/>${dot(12, 7.8)}`,
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15.5v-11M7.5 9 12 4.5 16.5 9M5 19.5h14"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12a1.5 1.5 0 0 0 1.5 1.5h5.4a1.5 1.5 0 0 0 1.5-1.5L17 7M10.5 11v5.5M13.5 11v5.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  moon: '<path d="M19.5 14.5a8 8 0 0 1-10-10 8 8 0 1 0 10 10z"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path fill="currentColor" stroke="none" d="M12 3.5a8.5 8.5 0 0 1 0 17v-17z"/>',
  vibrate: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 9v6M19.5 9v6"/>',
  offline: '<path d="M7 18.5h10a4 4 0 0 0 .7-7.9A6 6 0 0 0 6.2 9.2 4.7 4.7 0 0 0 7 18.5z"/><path d="m9.5 14.5 2 2 3.5-3.8"/>',
  motion: '<path d="M3 8h9M5 12h11M3 16h8"/><circle cx="17.5" cy="12" r="3.5"/>',
};

/** SVG markup of an icon as a string (for templates you build by hand). */
export function iconMarkup(name, { size = 24, stroke = 2 } = {}) {
  if (!Object.hasOwn(ICONS, name)) console.warn(`[icons] unknown icon "${name}"`);
  const body = ICONS[name] || ICONS.info;
  return `<svg xmlns="${SVG_NS}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/**
 * An icon element.
 * @param {string} name key of ICONS @param {{size?: number, stroke?: number, class?: string, label?: string}} [opts]
 * @returns {SVGSVGElement}
 */
export function icon(name, { size = 24, stroke = 2, class: cls = '', label = '' } = {}) {
  const tpl = document.createElement('template');
  tpl.innerHTML = iconMarkup(name, { size, stroke });
  const svg = tpl.content.firstChild;
  svg.setAttribute('class', `icon ${cls}`.trim());
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); svg.removeAttribute('aria-hidden'); }
  return svg;
}

/** The brand mark: the Dutch priority-road diamond (sign B1) in brand colours. */
export function logoMarkup(size = 32) {
  return `<svg xmlns="${SVG_NS}" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" focusable="false">`
    + '<rect x="9.5" y="9.5" width="29" height="29" rx="5" transform="rotate(45 24 24)" fill="#fff" stroke="#14213A" stroke-width="2"/>'
    + '<rect x="15" y="15" width="18" height="18" rx="2.5" transform="rotate(45 24 24)" fill="#F7B500"/>'
    + '<rect x="19.5" y="19.5" width="9" height="9" rx="1.5" transform="rotate(45 24 24)" fill="#F26B21"/>'
    + '</svg>';
}

export function logo(size = 32) {
  const tpl = document.createElement('template');
  tpl.innerHTML = logoMarkup(size);
  const svg = tpl.content.firstChild;
  svg.setAttribute('class', 'logo');
  return svg;
}
