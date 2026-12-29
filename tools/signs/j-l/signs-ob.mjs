// Sub-plates (onderborden): white plates with a black border, viewBox 300 x 120.
import { BLACK, WHITE, n, path, rect, circle, poly, line, g, at, arrowPoly } from './lib/svg.mjs';
import { text, measure, capBase } from './lib/text.mjs';
import { subPlate } from './lib/shapes.mjs';
import * as P from './lib/pictos.mjs';

const plate = { w: 300, h: 120 };
const T = (s, o) => text(s, { fill: BLACK, anchor: 'middle', x: 150, spacing: 0.03, maxW: 262, ...o });
const one = (s, size) => subPlate(T(s, { y: capBase(60, size), size }));
const two = (a, b, size) => subPlate(T(a, { y: capBase(39, size), size }) + T(b, { y: capBase(82, size), size }));
const arrow = (x1, x2, y = 60, o = {}) => arrowPoly(x1, y, x2, y, { w: 13, headW: 44, headL: 38, a: { fill: BLACK }, ...o });

export const OB = {
  'OB-uitgezonderd-fiets': () => subPlate(T('uitgezonderd', { y: 43, size: 31 }) + at(P.bicycle(BLACK, 2.6), 150, 86, 1.12)),
  'OB-uitgezonderd-fiets-bromfiets': () => subPlate(T('uitgezonderd', { y: 43, size: 31 }) + at(P.bicycle(BLACK, 2.6), 108, 86, 1.12) + at(P.moped(BLACK, 2.6), 194, 86, 1.12)),
  'OB-bestemmingsverkeer': () => two('uitgezonderd', 'bestemmingsverkeer', 27),
  'OB-laden-lossen': () => two('uitgezonderd', 'laden en lossen', 29),
  'OB-vergunninghouders': () => one('vergunninghouders', 29),
  'OB-afstand': () => one('200 m', 58),
  'OB-lengte': () => subPlate(T('2 km', { y: capBase(60, 52), size: 52 }) +
    arrowPoly(44, 96, 44, 22, { w: 10, headW: 34, headL: 30, a: { fill: BLACK } }) + arrowPoly(256, 96, 256, 22, { w: 10, headW: 34, headL: 30, a: { fill: BLACK } })),
  'OB-tijd': () => two('ma t/m vr', '7-9 h   16-18 h', 30),
  'OB-nat-wegdek': () => one('bij nat wegdek', 33),
  'OB-let-op': () => one('let op!', 54),
  'OB-pijl-links': () => subPlate(arrow(226, 66)),
  'OB-pijl-rechts': () => subPlate(arrow(74, 234)),
  'OB-pijl-beide': () => subPlate(arrow(150, 40) + arrow(150, 260)),
  'OB-voorrang-bocht': () => subPlate(
    path('M150,12 V62 M150,60 H226', { fill: 'none', stroke: BLACK, 'stroke-width': 6 }) +
    path('M150,112 V72 Q150,60 138,60 H74', { fill: 'none', stroke: BLACK, 'stroke-width': 16 })),
  'OB-fietsers-beide-richtingen': () => subPlate(
    arrow(76, 22, 60, { w: 9, headW: 30, headL: 26 }) + arrow(224, 278, 60, { w: 9, headW: 30, headL: 26 }) +
    at(P.bicycle(BLACK, 2.6), 118, 68, 1.0) + at(P.moped(BLACK, 2.6), 184, 68, 1.0)),
  'OB-vrachtauto': () => subPlate(at(P.lorry(), 150, 100, 2.3)),
  'OB-aanhanger': () => subPlate(at(P.trailer(), 150, 100, 2.3))
};
export const OB_SIZE = plate;
