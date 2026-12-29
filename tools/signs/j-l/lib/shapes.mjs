// Sign blanks: the Dutch warning triangle, blue information signs, direction-sign panels,
// white sub-plates. All in a 200-unit grid.
import { RED, BLUE, WHITE, BLACK, YELLOW, GREEN, n, pt, path, rect, roundedPolyD, rrectD, g } from './svg.mjs';
import { text, measure, capBase } from './text.mjs';

// ---- warning triangle (series J) ---------------------------------------------------------
// Equilateral, point up. Official look: thin red edge, thin white contour line, broad red
// band, white field. Proportions measured from the RVV catalogue (inner field ~0.58 of side).
export const TRI = { cx: 100, cy: 128, rOuter: 56, rLine: 53.5, rBand: 51.3, rField: 32.6 };
export function triPts(inr, cx = TRI.cx, cy = TRI.cy) {
  const w = inr * Math.sqrt(3);
  return [[cx, cy - 2 * inr], [cx + w, cy + inr], [cx - w, cy + inr]];
}
// Corner points of the white field: apex (100, 62.8), base y = 160.6, x from 43.5 to 156.5
export const FIELD = triPts(TRI.rField);

export function warningTriangle({ under = '', over = '' } = {}) {
  const outer = roundedPolyD(triPts(TRI.rOuter), 7.5);
  const lineT = roundedPolyD(triPts(TRI.rLine), 5.6);
  const band = roundedPolyD(triPts(TRI.rBand), 4.2);
  const field = roundedPolyD(triPts(TRI.rField), 2.2);
  return path(outer, { fill: RED }) + path(lineT, { fill: WHITE }) + under +
    path(band + field, { fill: RED, 'fill-rule': 'evenodd' }) + over;
}

// ---- blue information signs (series L) ---------------------------------------------------
// Blue plate with the thin white contour line just inside the edge.
export function bluePlate(x, y, w, h, { r = 9, inset = 4.5, lw = 2.6, fill = BLUE, line = WHITE } = {}) {
  return rect(x, y, w, h, { rx: r, fill }) +
    rect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, { rx: Math.max(1, r - inset * 0.6), fill: 'none', stroke: line, 'stroke-width': lw });
}
export const blueSquare = (o = {}) => bluePlate(4, 4, 192, 192, o);
// blue square with a large white field (bus stop, emergency phone ...)
export function blueSquareWhiteField(inner = '', { field = 128 } = {}) {
  const o = (200 - field) / 2;
  return blueSquare() + rect(o, o, field, field, { fill: WHITE }) + inner;
}

// ---- direction-sign panels (series K) ----------------------------------------------------
export function panel(x, y, w, h, { fill = BLUE, line = WHITE, r = 8, inset = 3, lw = 2.4 } = {}) {
  return rect(x, y, w, h, { rx: r, fill }) +
    rect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, { rx: Math.max(1, r - inset * 0.5), fill: 'none', stroke: line, 'stroke-width': lw });
}

// road-number shield: kind A (red, motorway), N (yellow), E (green), S (white city ring)
export function shield(label, cx, cy, h, kind = 'A') {
  const size = h * 0.92;
  const tw = measure(label, size, 0.02);
  const w = tw + h * 0.5;
  const styles = {
    A: { fill: RED, stroke: WHITE, tf: WHITE },
    N: { fill: YELLOW, stroke: 'none', tf: BLACK },
    E: { fill: GREEN, stroke: WHITE, tf: WHITE },
    S: { fill: WHITE, stroke: BLACK, tf: BLACK }
  }[kind];
  const sw = h * 0.08;
  return rect(cx - w / 2, cy - h / 2, w, h, { rx: kind === 'S' ? h / 2 : h * 0.14, fill: styles.fill, stroke: styles.stroke, 'stroke-width': styles.stroke === 'none' ? undefined : sw }) +
    text(label, { x: cx, y: capBase(cy, size), size, anchor: 'middle', fill: styles.tf, spacing: 0.02 });
}
export const shieldWidth = (label, h) => measure(label, h * 0.92, 0.02) + h * 0.5;

// white box with black text (local destination / object on a blue sign)
export function whiteBox(label, x, cy, h, { anchor = 'start', pad, icon = '', iconW = 0, size, fill = WHITE, tf = BLACK, w } = {}) {
  size = size || h * 0.74;
  pad = pad ?? h * 0.28;
  const tw = measure(label, size, 0.03);
  const bw = w || tw + 2 * pad + iconW;
  const bx = anchor === 'middle' ? x - bw / 2 : anchor === 'end' ? x - bw : x;
  return rect(bx, cy - h / 2, bw, h, { rx: h * 0.1, fill }) +
    (icon ? g(icon, { transform: `translate(${n(bx + pad + iconW / 2 - 1)} ${n(cy)})` }) : '') +
    text(label, { x: bx + pad + iconW, y: capBase(cy, size), size, fill: tf, spacing: 0.03 });
}

// ---- sub-plates (onderborden) ------------------------------------------------------------
// White rectangle, black border, viewBox 300x120.
export function subPlate(inner = '', { w = 300, h = 120 } = {}) {
  return rect(3, 3, w - 6, h - 6, { rx: 9, fill: BLACK }) + rect(7.5, 7.5, w - 15, h - 15, { rx: 5.5, fill: WHITE }) + inner;
}
