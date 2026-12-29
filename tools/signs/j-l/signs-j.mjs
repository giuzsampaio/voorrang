// Series J — warning signs (white triangle, red border).
import { BLACK, WHITE, n, path, rect, circle, poly, line, g, at, mirrorX } from './lib/svg.mjs';
import { text } from './lib/text.mjs';
import { warningTriangle as T, FIELD } from './lib/shapes.mjs';
import * as P from './lib/pictos.mjs';

const halo = (frag, w = 3) => g(frag, { stroke: WHITE, 'stroke-width': w, 'stroke-linejoin': 'round' }) + frag;
// x of the white field's edge at height y (left: -1, right: +1)
const edge = (y, side) => 100 + side * (y - FIELD[0][1]) * 0.57735;

function slope(pct, up) {
  // black wedge filling the bottom of the field, drawn under the red band so the band trims it
  const a = [edge(160.6, -1), 160.6], b = [edge(112, 1), 112];
  const ext = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const s = ext(a, b, -0.06), e = ext(a, b, 1.06);
  let wedge = poly([s, [166, s[1]], e], { fill: BLACK });
  const ang = Math.atan2(a[1] - b[1], b[0] - a[0]) * 180 / Math.PI; // about 30 degrees
  const mid = ext(a, b, 0.6), r = ang * Math.PI / 180;
  const pos = [mid[0] - Math.sin(r) * 3.4, mid[1] - Math.cos(r) * 3.4];
  let label = text(pct, { x: pos[0], y: pos[1], size: 20.5, anchor: 'middle', fill: BLACK, rot: -ang });
  if (!up) {
    wedge = mirrorX(wedge);
    label = text(pct, { x: 200 - pos[0], y: pos[1], size: 20.5, anchor: 'middle', fill: BLACK, rot: ang });
  }
  return T({ under: wedge, over: label });
}

function looseChippings() {
  const o = [95, 152];
  const ends = [[121, 109], [128.5, 122], [134, 137], [143, 150]];
  const rays = ends.map(e => line(o[0], o[1], e[0], e[1], { stroke: BLACK, 'stroke-width': 1.5, 'stroke-linecap': 'round' })).join('');
  const stones = [[110, 117, 2], [117.6, 105.6, 1.7], [113, 131, 2.2], [123, 119, 1.8], [121, 130.4, 2.4], [131, 127, 1.8],
    [118, 141.6, 2], [128.6, 142, 2.3], [137.6, 143.4, 1.8], [106, 141, 1.7], [129, 152, 2], [112, 150.6, 1.6]]
    .map(([x, y, r]) => circle(x, y, r, { fill: BLACK })).join('');
  return T({ under: at(P.carRear(), 72, 155, 1.42), over: rays + stones });
}

function quay() {
  const block = poly([[69.6, 126.5], [99, 126.5], [99, 163], [48, 163]], { fill: BLACK });
  const water = P.waves(103, 143, 148.6) + P.waves(103, 147, 155);
  return T({ under: block + water, over: at(P.carSide(), 106, 131.4, 0.86, 32) });
}

function bridge() {
  const blocks = poly([[35, 166], [56.4, 131.6], [80, 131.6], [80, 166]], { fill: BLACK }) + poly([[120, 131.6], [143.6, 131.6], [165, 166], [120, 166]], { fill: BLACK });
  const deck = line(76.4, 133.6, 111, 99, { stroke: BLACK, 'stroke-width': 7.4 });
  const water = P.waves(84, 116, 147.6) + P.waves(84, 116, 154.6);
  return T({ under: blocks + water, over: deck });
}

function slippery() {
  const trail = d => path(d, { fill: 'none', stroke: BLACK, 'stroke-width': 3, 'stroke-linecap': 'round' });
  return T({
    over: trail('M91,122 C82,131 96,136 112,139.6 C127,143 136,148 135.4,155.4') +
      trail('M111.4,119.6 C112,130 100,135 86,139 C73,142.8 65,148 66.4,155.4') +
      halo(at(P.carRear(), 101, 122, 1, -12), 2.4)
  });
}

function zebraMan(cx, baseY, s) {
  // five stripes in perspective + pedestrian with a white halo; origin = centre of the stripes' bottom edge
  let stripes = '';
  for (let i = -2; i <= 2; i++) stripes += poly([[i * 17.4 - 4.6, 0], [i * 17.4 + 4.6, 0], [i * 12.6 + 3.5, -15], [i * 12.6 - 3.5, -15]], { fill: BLACK });
  const man = at(P.pedestrian(WHITE, 3.4) + P.pedestrian(), 0, -6.4, 0.94);
  return at(stripes + man, cx, baseY, s);
}
export { zebraMan };

function queue() {
  const car = (x, y, s) => at(halo(P.carFront(), 3.2 / s), x, y, s);
  return T({ over: car(86.6, 124.6, 0.66) + car(96.4, 138.4, 0.84) + car(109.4, 155, 1.04) });
}

function accident() {
  return T({ over: at(P.carFront(), 116.4, 129.4, 1.45, -75) + line(64, 156.4, 136, 156.4, { stroke: BLACK, 'stroke-width': 3.2 }) });
}

function visibility() {
  const streaks = [[89, 91], [103, 95], [82, 108], [97.4, 110], [113, 108], [70, 124], [128, 122], [62.4, 141], [137, 139], [120, 133.6], [77.6, 137.6], [109.6, 122.6]]
    .map(([x, y]) => line(x, y, x + 2.9, y + 6.4, { stroke: BLACK, 'stroke-width': 1.7, 'stroke-linecap': 'round' })).join('');
  return T({ over: streaks + halo(at(P.carFront(), 100, 156, 1.3), 4) });
}

function bollard() {
  return T({
    over: line(60, 156.4, 143, 156.4, { stroke: BLACK, 'stroke-width': 2.6 }) +
      path('M88.6,156 V144 Q88.6,141.4 91.2,141.4 H94.8 Q97.4,141.4 97.4,144 V156Z', { fill: BLACK }) +
      at(P.carSide(), 106, 150, 1.36, 7)
  });
}

export const J = {
  J1: () => T({ over: at(P.unevenRoad(), 100, 152.6, 1.14) }),
  J2: () => T({ over: at(P.bendRight(), 97.6, 126.2, 1.06) }),
  J3: () => T({ over: mirrorX(at(P.bendRight(), 97.6, 126.2, 1.06)) }),
  J4: () => T({ over: at(P.doubleBendRight(), 98, 126, 0.95) }),
  J5: () => T({ over: mirrorX(at(P.doubleBendRight(), 98, 126, 0.95)) }),
  J6: () => slope('15%', true),
  J7: () => slope('7%', false),
  J8: () => T({ over: at(P.crossX(24.5, 11.6), 100, 131.4) }),
  J9: () => T({ over: at(P.roundaboutArrows(19, 7.6), 100, 131.6) }),
  J10: () => T({ over: at(P.gate(), 100, 153.4, 0.96) }),
  J11: () => T({ over: at(P.locomotive(), 101.6, 153.6, 0.86) }),
  J12: () => P.andreasCross(false),
  J13: () => P.andreasCross(true),
  J14: () => T({ over: at(P.tram(), 100, 153, 0.92) }),
  J15: bridge,
  J16: () => T({ over: at(P.worker(), 98.6, 154.6, 1.12) }),
  J17: () => T({ over: at(P.narrowing('both'), 100, 123.4, 1.05) }),
  J18: () => T({ over: at(P.narrowing('right'), 100, 123.4, 1.05) }),
  J19: () => T({ over: at(P.narrowing('left'), 100, 123.4, 1.05) }),
  J20: slippery,
  J21: () => T({ over: at(P.children(), 98, 153.6, 1.08) }),
  J22: () => T({ over: zebraMan(100, 156.4, 0.92) }),
  J23: () => T({ over: at(P.pedestrian(), 100, 155.6, 1.12) }),
  J24: () => T({ over: at(P.bicycle(), 100, 137, 1.22) }),
  J25: looseChippings,
  J26: quay,
  J27: () => T({ over: at(P.deer(), 105.4, 127.4, 1) }),
  J28: () => T({ over: at(P.cow(), 102, 153.6, 1.05) }),
  J29: () => T({ over: at(P.twoWay(), 100, 128.6, 1.05) }),
  J30: () => T({ over: at(P.aeroplane(), 100, 131, 0.95) }),
  J31: () => T({ over: at(P.windsock(), 70, 155, 0.98) }),
  J32: () => T({ over: at(P.trafficLight(), 100, 124.6, 0.95) }),
  J33: queue,
  J34: accident,
  J35: visibility,
  J36: () => T({ over: at(P.snowflake(23.5, 4.6), 100, 131) }),
  J37: () => T({ over: at(P.exclamation(), 100, 154.4, 1.04) }),
  J38: () => T({ over: at(P.hump(), 100, 150.6, 1.14) }),
  J39: bollard
};
