// Dutch road-sign geometry: colours and the "plates" (sign bodies) that pictograms are drawn on.
// All coordinates are in viewBox units; a normal sign lives in a 200 x 200 box.
//
// Real Dutch signs have a hairline edge in the sign colour, then a narrow white band, then the
// coloured part. All plates below follow that build-up (see sources/pages/signs-07.png).

export const COL = {
  red: '#C1121C',
  blue: '#0B4EA2',
  yellow: '#F7B500',
  white: '#FFFFFF',
  black: '#151515',
  grey: '#A9ACB0',      // "end of ..." signs: greyed-out symbol
  rim: '#8E9196',       // edge of white plates
  panel: '#1D1F22',     // electronic matrix signs
  led: '#F4F4EC',
};

export const r2 = v => { const s = (Math.round(v * 100) / 100).toString(); return s === '-0' ? '0' : s; };
export const r1 = v => { const s = (Math.round(v * 10) / 10).toString(); return s === '-0' ? '0' : s; };
const P = (x, y) => `${r2(x)},${r2(y)}`;

// ---- generic helpers -----------------------------------------------------------------------

/** Closed polygon with rounded corners. pts = [[x,y],...], rad = corner radius (number or array). */
export function roundedPoly(pts, rad) {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const r = Array.isArray(rad) ? rad[i] : rad;
    const v1 = [p0[0] - p1[0], p0[1] - p1[1]], v2 = [p2[0] - p1[0], p2[1] - p1[1]];
    const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2);
    if (!r) { d += `${i ? 'L' : 'M'}${P(p1[0], p1[1])}`; continue; }
    const ang = Math.acos((v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2));
    const t = Math.min(r / Math.tan(ang / 2), l1 / 2, l2 / 2);
    const a = [p1[0] + v1[0] / l1 * t, p1[1] + v1[1] / l1 * t];
    const b = [p1[0] + v2[0] / l2 * t, p1[1] + v2[1] / l2 * t];
    d += `${i ? 'L' : 'M'}${P(a[0], a[1])}Q${P(p1[0], p1[1])} ${P(b[0], b[1])}`;
  }
  return d + 'Z';
}

export const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
export const circle = (cx, cy, r, fill, extra = '') => `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
export const rect = (x, y, w, h, fill, rx = 0, extra = '') =>
  `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}"${rx ? ` rx="${r2(rx)}"` : ''} fill="${fill}"${extra ? ' ' + extra : ''}/>`;
export const line = (x1, y1, x2, y2, stroke, w, cap = 'butt', extra = '') =>
  `<path d="M${P(x1, y1)}L${P(x2, y2)}" fill="none" stroke="${stroke}" stroke-width="${r2(w)}"${cap !== 'butt' ? ` stroke-linecap="${cap}"` : ''}${extra ? ' ' + extra : ''}/>`;
export const stroke = (d, col, w, { cap = 'butt', join = 'miter', extra = '' } = {}) =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${r2(w)}"${cap !== 'butt' ? ` stroke-linecap="${cap}"` : ''}${join !== 'miter' ? ` stroke-linejoin="${join}"` : ''}${extra ? ' ' + extra : ''}/>`;
export const group = (inner, transform, extra = '') => `<g${transform ? ` transform="${transform}"` : ''}${extra ? ' ' + extra : ''}>${inner}</g>`;

/** Regular polygon points (centre, circumradius, n, start angle in degrees; 0 = east, clockwise on screen). */
export function regular(cx, cy, R, n, startDeg) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (startDeg + i * 360 / n) * Math.PI / 180;
    pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
  }
  return pts;
}

// ---- round signs ---------------------------------------------------------------------------

export const RING = { R: 97, white: 95.2, ring: 91.6, inner: 67 };

/** Prohibition sign: red ring on white. `inner` = radius of the white middle (default 67). */
export function ringPlate(cx = 100, cy = 100, k = 1, colour = COL.red, ground = COL.white) {
  return circle(cx, cy, RING.R * k, colour) + circle(cx, cy, RING.white * k, COL.white) +
    circle(cx, cy, RING.ring * k, colour) + circle(cx, cy, RING.inner * k, ground);
}

/** Mandatory sign: blue disc with the narrow white band near the edge. */
export function discPlate(cx = 100, cy = 100, k = 1, colour = COL.blue) {
  return circle(cx, cy, RING.R * k, colour) + circle(cx, cy, RING.white * k, COL.white) + circle(cx, cy, RING.ring * k, colour);
}

/** "End of ..." disc: white with a thin grey rim. */
export function endPlate(cx = 100, cy = 100, k = 1) {
  return circle(cx, cy, 96.2 * k, COL.white, `stroke="${COL.rim}" stroke-width="${r2(1.6 * k)}"`);
}

/** The three black bars of Dutch "end" signs, lower left to upper right at 60 degrees. */
export function endBars(cx = 100, cy = 100, len = 160, { w = 5.4, gap = 4.2, deg = 60, colour = COL.black } = {}) {
  let s = '';
  for (const i of [-1, 0, 1]) s += rect(-len / 2, i * (w + gap) - w / 2, len, w, colour);
  return group(s, `translate(${r2(cx)} ${r2(cy)}) rotate(${-deg})`);
}

/** Sutherland–Hodgman: clip a convex polygon to the axis-aligned box x0..x1, y0..y1. */
export function clipToBox(pts, x0, y0, x1, y1) {
  const edges = [
    [p => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]],
    [p => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
    [p => p[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]],
    [p => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]],
  ];
  let out = pts;
  for (const [inside, cut] of edges) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i], b = inp[(i + 1) % inp.length];
      if (inside(a)) { out.push(a); if (!inside(b)) out.push(cut(a, b)); }
      else if (inside(b)) out.push(cut(a, b));
    }
  }
  return out;
}

/** The three "end" bars drawn corner to corner across a rectangular board and cut off at its edge. */
export function endBarsBoard(x, y, w, h, { bw = 5, gap = 4.4, colour = COL.black } = {}) {
  const cx = x + w / 2, cy = y + h / 2, L = Math.hypot(w, h), ux = w / L, uy = -h / L, nx = -uy, ny = ux;
  let d = '';
  for (const i of [-1, 0, 1]) {
    const o = i * (bw + gap);
    const q = (along, across) => [cx + ux * along + nx * (o + across), cy + uy * along + ny * (o + across)];
    const poly = clipToBox([q(-L, -bw / 2), q(L, -bw / 2), q(L, bw / 2), q(-L, bw / 2)], x, y, x + w, y + h);
    d += poly.map((p, j) => `${j ? 'L' : 'M'}${P(p[0], p[1])}`).join('') + 'Z';
  }
  return path(d, colour);
}

/** Red (or other) diagonal bar, lower left to upper right by default. */
export function slash(x1, y1, x2, y2, w, colour = COL.red, cap = 'butt') {
  return line(x1, y1, x2, y2, colour, w, cap);
}

// ---- triangles -----------------------------------------------------------------------------

function triPts(cx, top, side, up) {
  const h = side * Math.sqrt(3) / 2;
  return up ? [[cx, top], [cx + side / 2, top + h], [cx - side / 2, top + h]]
            : [[cx - side / 2, top], [cx + side / 2, top], [cx, top + h]];
}
function insetTri(pts, d) {
  const c = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3];
  return pts.map(p => { const v = [c[0] - p[0], c[1] - p[1]], l = Math.hypot(...v); return [p[0] + v[0] / l * 2 * d, p[1] + v[1] / l * 2 * d]; });
}
/** Red-bordered triangle. up=true: warning/priority junction shape; up=false: give way. */
export function trianglePlate(up = true, { side = 196, band = 17.5 } = {}) {
  const h = side * Math.sqrt(3) / 2;
  const top = (200 - h) / 2 + (up ? 1 : -1) * 1.5;      // optical centring: the pointed end has less weight
  const p = triPts(100, top, side, up);
  return path(roundedPoly(p, 9), COL.red) + path(roundedPoly(insetTri(p, 1.7), 7.5), COL.white) +
    path(roundedPoly(insetTri(p, 5), 5), COL.red) + path(roundedPoly(insetTri(p, 5 + band), 1.5), COL.white);
}

// ---- octagon, diamond ----------------------------------------------------------------------

export function octagonPlate() {
  const R = 97 / Math.cos(Math.PI / 8);
  return path(roundedPoly(regular(100, 100, R, 8, 22.5), 5), COL.white, `stroke="${COL.rim}" stroke-width="1.2"`) +
    path(roundedPoly(regular(100, 100, R - 6.5, 8, 22.5), 2.5), COL.red);
}

export function diamondPlate() {
  return path(roundedPoly(regular(100, 100, 97, 4, 0), 7), COL.black) +
    path(roundedPoly(regular(100, 100, 93.4, 4, 0), 5), COL.white) +
    path(roundedPoly(regular(100, 100, 60, 4, 0), 1.5), COL.black) +
    path(roundedPoly(regular(100, 100, 56.8, 4, 0), 0.8), COL.yellow);
}

// ---- rectangles ----------------------------------------------------------------------------

/** Blue information plate: blue edge, white inset line, blue ground. */
export function bluePlate(x, y, w, h, { rx = 10, edge = 5.5, lw = 3.4, colour = COL.blue } = {}) {
  return rect(x, y, w, h, colour, rx) + rect(x + edge, y + edge, w - 2 * edge, h - 2 * edge, COL.white, Math.max(rx - edge, 1)) +
    rect(x + edge + lw, y + edge + lw, w - 2 * (edge + lw), h - 2 * (edge + lw), colour, Math.max(rx - edge - lw, 0.8));
}

/** White board with a black line at the edge (zone boards). */
export function whiteBoard(x, y, w, h, { rx = 9, lw = 3.2, lineCol = COL.black } = {}) {
  return rect(x, y, w, h, lineCol, rx) + rect(x + lw, y + lw, w - 2 * lw, h - 2 * lw, COL.white, Math.max(rx - lw, 1));
}

/** Electronic matrix panel (dark, with a thin light inset line). */
export function matrixPanel(x, y, w, h) {
  return rect(x, y, w, h, COL.panel, 6) +
    rect(x + 5, y + 5, w - 10, h - 10, 'none', 4, `stroke="#8A8D91" stroke-width="1.4"`);
}

// ---- arrows --------------------------------------------------------------------------------

/**
 * Straight arrow as one polygon. from tail (x1,y1) to tip (x2,y2).
 * sw = shaft width, hw = head width, hl = head length, round = corner radius at the head's base corners.
 */
export function arrow(x1, y1, x2, y2, { sw, hw, hl, round = 0, barb = 0 }) {
  const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const pt = (along, across) => [x1 + ux * along + nx * across, y1 + uy * along + ny * across];
  const b = L - hl;
  const pts = [pt(0, -sw / 2), pt(b + barb, -sw / 2), pt(b, -hw / 2), pt(L, 0), pt(b, hw / 2), pt(b + barb, sw / 2), pt(0, sw / 2)];
  return roundedPoly(pts, [0, 0, round, round * 0.6, round, 0, 0]);
}

/** Arrow head only (triangle) at tip (x,y) pointing along angle deg (0 = east, 90 = south). */
export function arrowHead(x, y, deg, hw, hl, round = 0) {
  const a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const bx = x - ux * hl, by = y - uy * hl;
  return roundedPoly([[bx + nx * hw / 2, by + ny * hw / 2], [x, y], [bx - nx * hw / 2, by - ny * hw / 2]], [round, round * 0.6, round]);
}

export function svgDoc(inner, w = 200, h = 200, title = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img"${title ? ` aria-label="${title.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"` : ''}>${inner}</svg>\n`;
}
