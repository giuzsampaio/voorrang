// Series K — direction signs. Simplified but characteristic versions of the catalogue examples.
import { BLUE, WHITE, BLACK, RED, YELLOW, ORANGE, GREY, n, path, rect, circle, poly, line, g, at, signArrow, laneArrow, roundedPoly, rrectD } from './lib/svg.mjs';
import { text, measure, capBase } from './lib/text.mjs';
import { panel, shield, whiteBox } from './lib/shapes.mjs';
import * as P from './lib/pictos.mjs';

const W = (s, o) => text(s, { fill: WHITE, spacing: 0.04, ...o });
const B = (s, o) => text(s, { fill: BLACK, spacing: 0.03, ...o });
const wide = { w: 300, h: 200 };

// destination followed by a smaller distance figure
function dest(name, km, x, y, size) {
  const w = measure(name, size, 0.04);
  return W(name, { x, y, size }) + W(km, { x: x + w + size * 0.34, y, size: size * 0.72 });
}

function K1() {
  return panel(6, 22, 288, 156, { r: 12, inset: 4, lw: 3 }) +
    signArrow(50, 66, 24, 0, { fill: WHITE }) +
    shield('A 44', 222, 64, 40, 'A') +
    dest('Haarlem', '23', 28, 122, 31) + dest('Amsterdam', '34', 28, 160, 31);
}

function K2() {
  const exitIcon = g(path('M-7,7 V-7 M-1.6,7 V-1 L4.6,-7', { fill: 'none', stroke: WHITE, 'stroke-width': 2.6 }));
  return panel(4, 6, 142, 188) + panel(154, 6, 142, 188) +
    // left: advance sign with distance
    rect(14, 17, 78, 26, { rx: 4, fill: 'none', stroke: WHITE, 'stroke-width': 2 }) + W('1200 m', { x: 53, y: capBase(30, 17), size: 17, anchor: 'middle' }) +
    signArrow(120, 32, 15, 45, { fill: WHITE }) +
    W('Arnhem', { x: 15, y: 76, size: 21 }) + W('Apeldoorn', { x: 15, y: 103, size: 21 }) +
    whiteBox('Terlet', 14, 125, 25, { icon: at(P.airportPlane(), 0, 0, 0.92, 90), iconW: 22, size: 18 }) +
    shield('N 50', 40, 166, 25, 'N') +
    // right: exit number
    rect(164, 17, 54, 26, { rx: 4, fill: 'none', stroke: WHITE, 'stroke-width': 2 }) + at(exitIcon, 180, 30) + W('7', { x: 200, y: capBase(30, 18), size: 18, anchor: 'middle' }) +
    signArrow(270, 32, 15, 45, { fill: WHITE }) +
    W('Zoetermeer', { x: 165, y: 76, size: 19.5, maxW: 122 }) + W('Pijnacker', { x: 165, y: 103, size: 19.5 }) + W('Berkel', { x: 165, y: 130, size: 19.5 }) +
    shield('N 470', 197, 166, 25, 'N');
}

function K3() {
  return panel(4, 12, 192, 176, { r: 12, inset: 4, lw: 3 }) +
    signArrow(158, 46, 21, 45, { fill: WHITE }) +
    W('P', { x: 20, y: 128, size: 64, spacing: 0 }) +
    rect(70, 84, 46, 46, { rx: 2, fill: WHITE }) + at(P.forkSpoon(), 93, 107, 0.86) +
    rect(126, 84, 46, 46, { rx: 2, fill: WHITE }) + at(P.petrolPump(), 150.6, 127, 1.02) +
    rect(24, 142, 152, 32, { rx: 3, fill: WHITE }) + B('Boermark', { x: 100, y: capBase(158, 23), size: 23, anchor: 'middle', spacing: 0.06 });
}

function K4() {
  return panel(4, 66, 172, 112) +
    shield('E 31', 90, 55, 21, 'E') +
    W('Rotterdam', { x: 90, y: 100, size: 25, anchor: 'middle' }) +
    shield('A 15', 90, 138, 28, 'A') +
    signArrow(32, 140, 18, 180, { fill: WHITE }) + signArrow(148, 140, 18, 180, { fill: WHITE }) +
    panel(184, 22, 112, 156) +
    signArrow(268, 48, 15, 45, { fill: WHITE }) +
    W('Gorinchem', { x: 194, y: 90, size: 17.5, maxW: 90 }) + W('Utrecht', { x: 194, y: 113, size: 17.5 }) + W('Breda', { x: 194, y: 136, size: 17.5 }) +
    shield('A 27', 216, 158, 23, 'A');
}

function K5() {
  const arrow = pts => laneArrow(pts, { w: 5.6, headW: 17, headL: 15, barb: 2 });
  return panel(6, 4, 188, 192, { r: 10 }) +
    whiteBox('Boekmeer', 100, 27, 24, { anchor: 'middle', icon: at(P.factory(), 0, 6, 0.9), iconW: 25, size: 17 }) +
    W('Driebergen', { x: 100, y: 62, size: 19, anchor: 'middle' }) +
    shield('N 225', 100, 82, 21, 'N') +
    arrow([[100, 188], [100, 100]]) + arrow([[100, 130], [66, 130]]) + arrow([[100, 160], [134, 160]]) +
    path('M92.4,138.6 Q95.6,145 92.4,151.4 M107.6,138.6 Q104.4,145 107.6,151.4', { fill: 'none', stroke: WHITE, 'stroke-width': 2 }) +
    shield('A 12', 40, 129.6, 21, 'A') + W('Arnhem', { x: 16, y: 160, size: 17 }) +
    shield('A 12', 162, 159.6, 21, 'A') + W('Utrecht', { x: 112, y: 187, size: 17 });
}

function K6() {
  const fingerD = (y, h) => `M42,${n(y)} H258 Q262,${n(y)} 264.6,${n(y + 3)} L291,${n(y + h / 2 - 2.4)} Q293,${n(y + h / 2)} 291,${n(y + h / 2 + 2.4)} L264.6,${n(y + h - 3)} Q262,${n(y + h)} 258,${n(y + h)} H42Z`;
  const finger = (y, top, bottom, icon) => path(fingerD(y, 70), { fill: BLUE }) +
    path(`M46,${n(y + 4)} H257 L288,${n(y + 35)} L257,${n(y + 66)} H46Z`, { fill: 'none', stroke: WHITE, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }) +
    rect(50, y + 8, 184, 26, { fill: WHITE }) +
    (icon ? at(P.factory(), 67, y + 29, 1.05) : '') +
    B(top, { x: icon ? 84 : 58, y: capBase(y + 21, 20), size: 20 }) +
    (bottom ? W(bottom, { x: 58, y: capBase(y + 50, 20), size: 20 }) : '') +
    signArrow(254, y + 35, 14, 90, { fill: WHITE });
  const clamp = y => rect(22, y, 18, 10, { rx: 2, fill: '#d7dade', stroke: GREY, 'stroke-width': 1 });
  return rect(26, 4, 9, 192, { rx: 2, fill: '#d7dade', stroke: GREY, 'stroke-width': 1.2 }) +
    clamp(34) + clamp(64) + clamp(128) + clamp(158) +
    finger(16, 'Centrum', '') + finger(110, 'Ladonk', 'Oisterwijk', true);
}

function K7() {
  const R = o => text(o.s, { fill: RED, spacing: 0.03, ...o });
  const finger = (y, a, ka, b, kb, badge) =>
    path(`M12,${y} H246 L290,${y + 38} L246,${y + 76} H12Z`, { fill: WHITE, stroke: '#c9ccd1', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }) +
    path(`M19,${y + 6.4} H243 L279.6,${y + 38} L243,${y + 69.6} H19Z`, { fill: 'none', stroke: RED, 'stroke-width': 3.2, 'stroke-linejoin': 'round' }) +
    R({ s: a, x: 30, y: y + 32, size: 24 }) + R({ s: b, x: 30, y: y + 61, size: 24 }) +
    R({ s: ka, x: 196, y: y + 32, size: 19, anchor: 'end' }) + R({ s: kb, x: 196, y: y + 61, size: 19, anchor: 'end' }) +
    badge(y);
  const hex = y => roundedPoly([[206, y + 38], [213, y + 27], [241, y + 27], [248, y + 38], [241, y + 49], [213, y + 49]], 2, { fill: 'none', stroke: RED, 'stroke-width': 2 }) +
    R({ s: '13', x: 227, y: capBase(y + 38, 15), size: 15, anchor: 'middle' });
  const box = y => rect(207, y + 27, 40, 22, { rx: 3, fill: RED }) + text('F6', { x: 227, y: capBase(y + 38, 15), size: 15, anchor: 'middle', fill: WHITE });
  return finger(14, 'Centrum', '1', 'Brielle', '32', hex) + finger(110, 'Delft', '6', 'Den Haag', '16', box);
}

function K8() {
  const R = o => text(o.s, { fill: RED, spacing: 0.03, ...o });
  const board = y => rect(10, y, 280, 84, { rx: 7, fill: WHITE, stroke: '#c9ccd1', 'stroke-width': 1.2 }) +
    rect(15.6, y + 5.6, 268.8, 72.8, { rx: 4.6, fill: 'none', stroke: RED, 'stroke-width': 3.2 });
  const bike = (x, y) => at(P.bicycle(RED, 3.4), x, y, 0.52);
  return board(10) +
    R({ s: 'Esbeek', x: 28, y: 44, size: 26 }) + R({ s: '2', x: 142, y: 44, size: 26 }) +
    R({ s: 'Reusel', x: 28, y: 79, size: 26 }) + R({ s: '12', x: 142, y: 79, size: 26 }) +
    signArrow(254, 36, 13, 0, { fill: RED }) + bike(254, 70) +
    board(106) +
    signArrow(40, 130, 13, -90, { fill: RED }) + bike(40, 168) +
    text('Esbeek', { x: 68, y: 140, size: 26, fill: '#9aa7bd', spacing: 0.03, skew: 12 }) + text('3', { x: 268, y: 140, size: 26, fill: '#9aa7bd', anchor: 'end', skew: 12 }) +
    R({ s: 'Middelbeers', x: 68, y: 175, size: 26 }) + R({ s: '8', x: 268, y: 175, size: 26, anchor: 'end' });
}

function K9() {
  const arrow = pts => laneArrow(pts, { w: 5, headW: 15, headL: 13, barb: 2 });
  const wW = measure('Woerden', 17, 0.04);
  return panel(24, 2, 152, 172, { r: 9 }) +
    W('Montfoort', { x: 36, y: 26, size: 17 }) +
    W('Woerden', { x: 36, y: 48, size: 17 }) +
    path(`M33,39.4 L${n(39 + wW)},45 M33,45 L${n(39 + wW)},39.4`, { stroke: YELLOW, 'stroke-width': 2.6, fill: 'none' }) +
    shield('N 121', 60, 66, 19, 'N') +
    arrow([[64, 150], [64, 84]]) + arrow([[64, 112], [96, 112]]) +
    shield('N 120', 126, 112, 19, 'N') +
    W('IJsselstein', { x: 78, y: 136, size: 14 }) + W('Utrecht', { x: 78, y: 152, size: 14 }) +
    line(28, 157.6, 172, 157.6, { stroke: WHITE, 'stroke-width': 2 }) + W('400 m', { x: 100, y: 169.4, size: 10.5, anchor: 'middle' }) +
    rect(96, 176, 80, 22, { rx: 2, fill: YELLOW }) + B('Woerden', { x: 136, y: capBase(187, 15), size: 15, anchor: 'middle', spacing: 0.06 });
}

function K10() {
  const arrow = pts => laneArrow(pts, { w: 5.6, headW: 17, headL: 15, barb: 2 });
  const pIcon = g(rect(-8, -8, 16, 16, { rx: 2, fill: BLUE }) + text('P', { x: 0, y: capBase(0, 15), size: 15, anchor: 'middle', fill: WHITE }));
  const hIcon = g(rect(-8, -8, 16, 16, { rx: 2, fill: BLUE }) + text('H', { x: 0, y: capBase(0, 14), size: 14, anchor: 'middle', fill: WHITE }));
  return panel(10, 4, 280, 192, { r: 10 }) +
    W('Den Haag', { x: 150, y: 30, size: 19, anchor: 'middle' }) +
    whiteBox('Centrum', 150, 49, 22, { anchor: 'middle', size: 16 }) +
    shield('s 101', 150, 76, 20, 'S') +
    arrow([[150, 190], [150, 94]]) + arrow([[150, 126], [112, 126]]) + arrow([[150, 126], [188, 126]]) +
    shield('s 101', 228, 126, 20, 'S') +
    whiteBox('Oude Maas', 136, 160, 23, { anchor: 'end', size: 16 }) +
    whiteBox('Centrum', 164, 151, 22, { icon: pIcon, iconW: 20, size: 15.5 }) +
    whiteBox('Dijkzicht', 164, 177, 22, { icon: hIcon, iconW: 20, size: 15.5 });
}

function K11() {
  const arrow = pts => laneArrow(pts, { w: 5.6, headW: 19, headL: 19, barb: 2.4 });
  return panel(4, 10, 188, 180, { r: 10 }) + panel(196, 10, 100, 180, { r: 10 }) +
    W('Den Haag (A12)', { x: 98, y: 44, size: 20.5, anchor: 'middle', maxW: 170 }) +
    W('Woerden', { x: 98, y: 72, size: 20.5, anchor: 'middle' }) +
    shield('N 212', 98, 100, 27, 'N') +
    arrow([[56, 178], [56, 122]]) + arrow([[140, 178], [140, 122]]) +
    W('Utrecht', { x: 246, y: 66, size: 20.5, anchor: 'middle', maxW: 86 }) +
    shield('A 12', 246, 96, 27, 'A') +
    arrow([[236, 178], [236, 150], [258, 124]]);
}

function K12() {
  const names = ['Bomenwijk', 'Vogelwijk', 'Planetenwijk', 'Molenwijk'];
  return panel(8, 4, 184, 192, { r: 10, inset: 3.4 }) +
    rect(22, 18, 156, 116, { fill: WHITE }) +
    names.map((s, i) => B(s, { x: 32, y: 44 + i * 26, size: 20 })).join('') +
    signArrow(100, 165, 19, 0, { fill: WHITE });
}

function K13() {
  const cell = (x, y, s) => rect(x, y, 66, 44, { rx: 7, fill: WHITE, stroke: BLACK, 'stroke-width': 2.8 }) + B(s, { x: x + 33, y: capBase(y + 22, 32), size: 32, anchor: 'middle', spacing: 0 });
  return panel(8, 4, 184, 192, { r: 10, inset: 3.4 }) +
    rect(22, 18, 156, 112, { fill: WHITE }) +
    cell(30, 26, '10') + cell(104, 26, '12') + cell(30, 78, '14') + cell(104, 78, '25') +
    signArrow(100, 163, 19, 90, { fill: WHITE });
}

function K14() {
  return rect(36, 5, 128, 190, { rx: 11, fill: BLACK }) + rect(40.6, 9.6, 118.8, 180.8, { rx: 7, fill: ORANGE }) +
    path('M100,26 Q103,26 105,29 L139,80 Q142,86 136,86 L116,84 L113,84 V122 H87 V84 H84 L64,86 Q58,86 61,80 L95,29 Q97,26 100,26Z', { fill: BLACK }) +
    circle(100, 154, 26, { fill: BLACK });
}

export const K = {
  K1: [K1, wide], K2: [K2, wide], K3: [K3], K4: [K4, wide], K5: [K5], K6: [K6, wide], K7: [K7, wide],
  K8: [K8, wide], K9: [K9], K10: [K10, wide], K11: [K11, wide], K12: [K12], K13: [K13], K14: [K14]
};
