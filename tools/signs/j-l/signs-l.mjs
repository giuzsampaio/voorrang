// Series L — information signs (mostly blue with white symbols).
import { BLUE, WHITE, BLACK, RED, YELLOW, GREEN, n, path, rect, circle, poly, line, g, at, signArrow, laneArrow, arrowPoly, roundedPoly } from './lib/svg.mjs';
import { text, measure, capBase } from './lib/text.mjs';
import { bluePlate, blueSquare, blueSquareWhiteField } from './lib/shapes.mjs';
import * as P from './lib/pictos.mjs';
import { zebraMan } from './signs-j.mjs';

const wide = { w: 300, h: 200 };
const portrait = (o = {}) => bluePlate(34, 4, 132, 192, o);
const lane = (pts, o = {}) => laneArrow(pts, { w: 8, headW: 27, headL: 27, barb: 3.4, ...o });

// small round prohibition sign shown on a blue sign (red ring, white centre)
function miniRound(cx, cy, r, inner) {
  return circle(cx, cy, r, { fill: WHITE }) + circle(cx, cy, r * 0.86, { fill: 'none', stroke: RED, 'stroke-width': r * 0.2 }) + inner;
}
// "2 m" width limit as on sign C18: figure between two small arrowheads
function widthLimit(cx, cy, r) {
  const s = r * 0.82, tw = measure('2', s) + measure('m', s * 0.46) + s * 0.06, x0 = cx - tw / 2;
  const tri = d => poly([[cx + d * r * 0.72, cy - r * 0.13], [cx + d * r * 0.72, cy + r * 0.13], [cx + d * r * 0.54, cy]], { fill: BLACK });
  return miniRound(cx, cy, r, text('2', { x: x0, y: capBase(cy, s), size: s, fill: BLACK }) +
    text('m', { x: x0 + measure('2', s) + s * 0.06, y: capBase(cy, s), size: s * 0.46, fill: BLACK }) + tri(-1) + tri(1));
}

function L1() {
  const s = 66, w1 = measure('4,2', s), w2 = measure('m', 32), x0 = 100 - (w1 + w2 + 2) / 2;
  return blueSquare() +
    poly([[66, 24], [134, 24], [100, 56]], { fill: WHITE }) + poly([[66, 176], [134, 176], [100, 144]], { fill: WHITE }) +
    text('4,2', { x: x0, y: capBase(100, s), size: s }) + text('m', { x: x0 + w1 + 2, y: capBase(100, s), size: 32 });
}

function L2() {
  return blueSquare() + roundedPoly([[100, 26], [180, 165], [20, 165]], 3, { fill: WHITE }) + zebraMan(100, 160, 1.4);
}

function L3() {
  const grey = '#b9bdc4';
  const lines = (x, rows) => rows.map(([y, w]) => rect(x, y, w, 2.2, { fill: BLACK })).join('');
  return rect(38, 5, 124, 190, { rx: 9, fill: YELLOW, stroke: grey, 'stroke-width': 1.6 }) +
    path('M38.8,54 V14 Q38.8,5.8 47,5.8 H153 Q161.2,5.8 161.2,14 V54Z', { fill: BLUE }) +
    rect(44, 12, 54, 36, { rx: 3, fill: WHITE }) + at(P.bus(), 71, 41, 0.62) +
    rect(102, 12, 54, 36, { rx: 3, fill: WHITE }) + at(P.tram(), 129, 44, 0.6) +
    text('Dorpsstraat', { x: 45, y: 70, size: 12.5, fill: BLACK, spacing: 0.03 }) +
    rect(126, 59, 31, 14, { rx: 1.5, fill: '#D0101C' }) + text('5331', { x: 141.5, y: capBase(66, 10.5), size: 10.5, anchor: 'middle', fill: YELLOW }) +
    line(40, 76.6, 160, 76.6, { stroke: BLACK, 'stroke-width': 1 }) +
    line(79, 77, 79, 150, { stroke: BLACK, 'stroke-width': 1 }) + line(113, 77, 113, 150, { stroke: BLACK, 'stroke-width': 1 }) +
    text('6', { x: 46, y: 96, size: 19, fill: BLACK }) + text('28', { x: 84, y: 96, size: 19, fill: BLACK }) + text('54', { x: 118, y: 96, size: 19, fill: BLACK }) +
    lines(46, [[104, 14], [110, 26], [116, 20], [122, 26], [128, 16], [134, 26], [140, 22]]) +
    lines(84, [[110, 12], [128, 20], [134, 24], [140, 16]]) +
    lines(118, [[104, 26], [110, 22], [116, 30], [122, 18], [128, 30], [134, 24], [140, 28]]) +
    line(40, 150.4, 160, 150.4, { stroke: BLACK, 'stroke-width': 1 });
}

function L4() {
  return bluePlate(4, 24, 292, 152) +
    lane([[90, 162], [90, 116], [54, 64]]) + lane([[150, 162], [150, 48]]) +
    lane([[216, 162], [216, 48]]) + lane([[216, 124], [252, 88]], { headW: 24, headL: 23 });
}
function L5() {
  return bluePlate(4, 14, 192, 172) +
    lane([[46, 166], [46, 134], [80, 92]], { headW: 25, headL: 24 }) + lane([[114, 166], [114, 36]]) + lane([[160, 166], [160, 36]]);
}
function L6() {
  const o = { w: 6.6, headW: 23, headL: 24, barb: 3 };
  return bluePlate(4, 34, 292, 132) +
    [52, 112, 172].map(x => lane([[x, 152], [x, 52]], o)).join('') + lane([[232, 152], [232, 108], [264, 70]], o);
}
function L7() {
  return bluePlate(4, 14, 192, 172) + [48, 100, 152].map(x => lane([[x, 166], [x, 36]])).join('');
}
function L8() {
  return portrait() + rect(92.4, 56, 15.2, 122, { fill: WHITE }) + rect(69, 31, 62, 28, { fill: RED, stroke: WHITE, 'stroke-width': 3 });
}
function L9() {
  return portrait() + lane([[82, 178], [82, 26]], { w: 11, headW: 36, headL: 32, barb: 4 }) +
    rect(82, 116, 40, 11, { fill: WHITE }) + rect(120.6, 98, 26, 47, { fill: RED, stroke: WHITE, 'stroke-width': 3 });
}
function L10() {
  return bluePlate(4, 14, 192, 172) +
    lane([[50, 168], [50, 34]], { w: 9.6, headW: 31, headL: 29, barb: 3.6 }) + rect(50, 113.6, 30, 8.8, { fill: WHITE }) +
    miniRound(107, 118, 27, at(P.lorry(), 107.6, 129, 0.56)) +
    signArrow(161, 118, 19, 90, { fill: WHITE });
}
function L11() {
  return bluePlate(4, 14, 192, 172) +
    lane([[50, 80], [50, 36]]) + rect(46, 80, 8, 12, { fill: WHITE }) + rect(46, 138, 8, 12, { fill: WHITE }) + rect(46, 156, 8, 12, { fill: WHITE }) +
    widthLimit(50, 115, 25) +
    lane([[106, 168], [106, 36]]) + lane([[156, 168], [156, 36]]);
}
function L12() {
  return portrait() + widthLimit(100, 66, 46) + signArrow(100, 151, 25, 180, { fill: WHITE });
}
function L13() {
  return bluePlate(40, 4, 120, 192) +
    rect(55, 19, 90, 90, { rx: 7, fill: WHITE }) + at(P.tunnel(), 100, 66, 1.42) +
    line(45, 124, 155, 124, { stroke: WHITE, 'stroke-width': 2.6 }) +
    text('17 km', { x: 100, y: capBase(158, 28), size: 28, anchor: 'middle', spacing: 0.03 });
}
function L14() {
  let dashes = '';
  for (const y of [24, 68, 112, 156]) dashes += rect(66, y, 13, y === 156 ? 20 : 30, { fill: WHITE });
  return blueSquare() + dashes +
    path('M108,24 V54 L150,80 V122 L108,148 V176', { fill: 'none', stroke: WHITE, 'stroke-width': 13 });
}
function L15() {
  return portrait() +
    path('M50,20 H98 V50 L146,72 V132 L98,154 V180 H50Z', { fill: WHITE }) +
    line(98, 54, 98, 152, { stroke: BLACK, 'stroke-width': 3, 'stroke-dasharray': '9 7' }) +
    ['S', 'O', 'S'].map((c, i) => text(c, { x: 122, y: 92 + i * 21, size: 21, anchor: 'middle', fill: BLACK })).join('');
}
function L16() {
  return blueSquareWhiteField(at(P.handset(), 106, 86, 1.56) +
    text('S.O.S.', { x: 41, y: 157, size: 30, fill: BLACK, spacing: 0.02 }));
}
function L17() {
  return blueSquareWhiteField(at(P.extinguisher(), 103, 156, 1.78));
}
function L18() {
  return rect(5, 34, 290, 132, { rx: 16, fill: WHITE, stroke: BLACK, 'stroke-width': 2.6 }) +
    at(P.extinguisher(), 48, 150, 1.7) +
    text('S.O.S.', { x: 74, y: 150, size: 58, fill: BLACK, spacing: 0.01 }) +
    at(P.handset(), 244, 92, 1.5);
}
function L19() {
  const board = y => rect(5, y, 290, 88, { rx: 9, fill: GREEN }) + rect(9.4, y + 4.4, 281.2, 79.2, { rx: 6, fill: 'none', stroke: WHITE, 'stroke-width': 1.8 });
  const door = (x, y) => rect(x, y, 40, 62, { fill: WHITE });
  const label = (x, y) => text('50 m', { x, y, size: 31, anchor: 'middle', spacing: 0.02 });
  return board(8) + door(22, 21) + label(144, 49) + arrowPoly(190, 70, 96, 70, { w: 6.4, headW: 22, headL: 20, a: { fill: WHITE } }) + at(P.runner(), 246, 88, 1.56, 0, true) +
    board(104) + at(P.runner(), 54, 184, 1.56) + label(156, 145) + arrowPoly(110, 166, 204, 166, { w: 6.4, headW: 22, headL: 20, a: { fill: WHITE } }) + door(238, 117);
}

export const L = {
  L1: [L1], L2: [L2], L3: [L3],
  L3a: [() => blueSquareWhiteField(at(P.tram(), 100, 100, 1.3) + at(P.bus(), 100, 156, 1.3))],
  L3b: [() => blueSquareWhiteField(at(P.bus(), 100, 126, 1.5))],
  L3c: [() => blueSquareWhiteField(at(P.tram(), 100, 135, 1.5))],
  L4: [L4, wide], L5: [L5], L6: [L6, wide], L7: [L7], L8: [L8], L9: [L9], L10: [L10], L11: [L11], L12: [L12],
  L13: [L13], L14: [L14], L15: [L15], L16: [L16], L17: [L17], L18: [L18, wide], L19: [L19, wide]
};
