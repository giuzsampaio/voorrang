// Small SVG helpers shared by all sign builders. No dependencies.

export const RED = '#C1121C';
export const BLUE = '#0B4EA2';
export const YELLOW = '#F7B500';
export const WHITE = '#fff';
export const BLACK = '#111';
export const GREEN = '#00843D';
export const ORANGE = '#EE7203';
export const GREY = '#8a8f98';

// number formatting: max 2 decimals, no trailing zeros
export const n = v => {
  const s = (Math.round(v * 100) / 100).toString();
  return s === '-0' ? '0' : s;
};
export const pt = (x, y) => `${n(x)},${n(y)}`;

export const attrs = o => Object.entries(o)
  .filter(([, v]) => v !== undefined && v !== null && v !== false)
  .map(([k, v]) => ` ${k}="${typeof v === 'number' ? n(v) : v}"`).join('');

export const el = (tag, a = {}, inner) => inner === undefined ? `<${tag}${attrs(a)}/>` : `<${tag}${attrs(a)}>${inner}</${tag}>`;
export const path = (d, a = {}) => el('path', { d, ...a });
export const rect = (x, y, w, h, a = {}) => el('rect', { x, y, width: w, height: h, ...a });
export const circle = (cx, cy, r, a = {}) => el('circle', { cx, cy, r, ...a });
export const ellipse = (cx, cy, rx, ry, a = {}) => el('ellipse', { cx, cy, rx, ry, ...a });
export const line = (x1, y1, x2, y2, a = {}) => el('line', { x1, y1, x2, y2, ...a });
export const poly = (pts, a = {}) => el('polygon', { points: pts.map(p => pt(p[0], p[1])).join(' '), ...a });
export const polyline = (pts, a = {}) => el('polyline', { points: pts.map(p => pt(p[0], p[1])).join(' '), fill: 'none', ...a });
export const g = (inner, a = {}) => el('g', a, Array.isArray(inner) ? inner.join('') : inner);

// transform helper: place a fragment drawn around (0,0)
export const at = (inner, x, y, s = 1, rot = 0, flip = false) => {
  let t = `translate(${n(x)} ${n(y)})`;
  if (rot) t += ` rotate(${n(rot)})`;
  if (s !== 1 || flip) t += ` scale(${n(flip ? -s : s)} ${n(s)})`;
  return g(inner, { transform: t });
};
export const mirrorX = (inner, axis = 100) => g(inner, { transform: `translate(${n(axis * 2)} 0) scale(-1 1)` });

// closed polygon path with rounded corners (radius r), points in order
export function roundedPolyD(pts, r) {
  const N = pts.length;
  let d = '';
  for (let i = 0; i < N; i++) {
    const p0 = pts[(i + N - 1) % N], p1 = pts[i], p2 = pts[(i + 1) % N];
    const v1 = [p0[0] - p1[0], p0[1] - p1[1]], v2 = [p2[0] - p1[0], p2[1] - p1[1]];
    const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2);
    const ang = Math.acos((v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2));
    const t = Math.min(r / Math.tan(ang / 2), l1 / 2, l2 / 2);
    const a = [p1[0] + v1[0] / l1 * t, p1[1] + v1[1] / l1 * t];
    const b = [p1[0] + v2[0] / l2 * t, p1[1] + v2[1] / l2 * t];
    d += `${i ? 'L' : 'M'}${pt(a[0], a[1])}Q${pt(p1[0], p1[1])} ${pt(b[0], b[1])}`;
  }
  return d + 'Z';
}
export const roundedPoly = (pts, r, a = {}) => path(roundedPolyD(pts, r), a);

// rounded rectangle as a path string (for compound paths)
export function rrectD(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  return `M${pt(x + r, y)}H${n(x + w - r)}Q${pt(x + w, y)} ${pt(x + w, y + r)}V${n(y + h - r)}Q${pt(x + w, y + h)} ${pt(x + w - r, y + h)}H${n(x + r)}Q${pt(x, y + h)} ${pt(x, y + h - r)}V${n(y + r)}Q${pt(x, y)} ${pt(x + r, y)}Z`;
}

// ---- arrows ------------------------------------------------------------------------------
// Dutch direction-sign arrow (barbed head, short shaft), centred on (0,0), pointing up, total length 2*s.
export function signArrow(x, y, s, rot = 0, a = {}) {
  const P = [[0, -1], [0.72, -0.1], [0.24, -0.3], [0.24, 1], [-0.24, 1], [-0.24, -0.3], [-0.72, -0.1]]
    .map(([px, py]) => [px * s, py * s]);
  return g(poly(P, a), { transform: `translate(${n(x)} ${n(y)})${rot ? ` rotate(${n(rot)})` : ''}` });
}

// Lane arrow along a polyline: stroked shaft with round joins + barbed triangular head at the end.
export function laneArrow(pts, { w = 6, headW = 20, headL = 22, barb = 3, fill = WHITE } = {}) {
  const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1];
  const L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L;
  const px = -dy, py = dx;
  // shaft ends at the base of the head
  const bx = x2 - dx * headL, by = y2 - dy * headL;
  const shaft = [...pts.slice(0, -1), [bx + dx * 1, by + dy * 1]];
  const head = [[x2, y2],
    [bx + px * headW / 2 - dx * barb, by + py * headW / 2 - dy * barb],
    [bx + dx * 0.5, by + dy * 0.5],
    [bx - px * headW / 2 - dx * barb, by - py * headW / 2 - dy * barb]];
  return polyline(shaft, { stroke: fill, 'stroke-width': w, 'stroke-linejoin': 'round' }) + poly(head, { fill });
}

// simple straight arrow (shaft + plain triangular head) as one polygon, from (x1,y1) to tip (x2,y2)
export function arrowPoly(x1, y1, x2, y2, { w = 6, headW = 18, headL = 16, a = {} } = {}) {
  const L = Math.hypot(x2 - x1, y2 - y1), dx = (x2 - x1) / L, dy = (y2 - y1) / L, px = -dy, py = dx;
  const bx = x2 - dx * headL, by = y2 - dy * headL;
  return poly([
    [x1 + px * w / 2, y1 + py * w / 2], [bx + px * w / 2, by + py * w / 2], [bx + px * headW / 2, by + py * headW / 2],
    [x2, y2],
    [bx - px * headW / 2, by - py * headW / 2], [bx - px * w / 2, by - py * w / 2], [x1 - px * w / 2, y1 - py * w / 2]
  ], a);
}

export function svgDoc(inner, { w = 200, h = 200, title } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img"${title ? ` aria-label="${title.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : ''}>${inner}</svg>\n`;
}
