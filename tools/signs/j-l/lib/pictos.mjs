// Pictogram library. Every pictogram is drawn around a local origin (usually centre-bottom,
// y grows downwards) and placed with at(fragment, x, y, scale, rotation).
import { BLACK, WHITE, RED, n, pt, path, rect, circle, ellipse, poly, polyline, line, g, rrectD } from './svg.mjs';

const stroke = (d, w, c = BLACK, extra = {}) => path(d, { fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra });

// ---- road shape symbols ------------------------------------------------------------------
// J1: two bumps on a base. Origin centre-bottom, 68 wide.
export const unevenRoad = (c = BLACK) => path('M-34,0V-8.5H-29C-23,-8.5 -22,-21 -14.5,-21C-7,-21 -6,-10.5 0,-10.5C6,-10.5 7,-21 14.5,-21C22,-21 23,-8.5 29,-8.5H34V0Z', { fill: c });
// J38: one hump on a base. Origin centre-bottom, 68 wide.
export const hump = (c = BLACK) => path('M-34,0V-8H-25C-15,-8 -13,-21 0,-21C13,-21 15,-8 25,-8H34V0Z', { fill: c });

// J2: bend to the right. Band with a fishtail foot and a slanted, pointed top end. Origin centre of the symbol.
export const bendRight = (c = BLACK) => path('M-17,27 L-17,2 C-17,-17 -4,-27 18,-28 L8,-13 C1,-11 -3,-6 -3,2 L-3,27 L-10,21Z', { fill: c });
// J4: double bend, first right. Origin centre.
export const doubleBendRight = (c = BLACK) => path(
  'M-23,28 L-23,13 C-23,-1 -13,-5 -3,-5 C5,-5 9,-8 9,-14 L9,-18 L23,-30 L23,-14 C23,0 13,8 0,8 C-6,8 -9,10 -9,15 L-9,28 L-16,22Z', { fill: c });

// J8: St Andrew's cross for a dangerous crossing. Origin centre.
export const crossX = (s = 26, w = 12, c = BLACK) =>
  g(rect(-s, -w / 2, 2 * s, w, { fill: c, transform: 'rotate(45)' }) + rect(-s, -w / 2, 2 * s, w, { fill: c, transform: 'rotate(-45)' }));

// J9: three arrows turning anticlockwise. Origin centre.
export function roundaboutArrows(R = 20, w = 8, c = BLACK) {
  let out = '';
  const P = (r, deg) => [r * Math.cos(deg * Math.PI / 180), -r * Math.sin(deg * Math.PI / 180)]; // visual anticlockwise angle
  for (let i = 0; i < 3; i++) {
    const a0 = 100 + i * 120, a1 = a0 + 62, tip = a1 + 34;
    const [x0, y0] = P(R, a0), [x1, y1] = P(R, a1);
    out += path(`M${pt(x0, y0)}A${R},${R} 0 0 0 ${pt(x1, y1)}`, { fill: 'none', stroke: c, 'stroke-width': w });
    out += poly([P(R + w * 1.05, a1 - 1), P(R - w * 1.05, a1 - 1), P(R * 0.98, tip)], { fill: c });
  }
  return out;
}

// J17/J18/J19: carriageway edge lines. Origin centre; side = which edge(s) bend inwards.
export function narrowing(side = 'both', c = BLACK) {
  const w = 5.6, kink = x => `M${n(x * 21)},30 V8 L${n(x * 9)},-8 V-30`, straight = x => `M${n(x * 9)},30 V-30`;
  const L = side === 'right' ? straight(-1) : kink(-1), Rr = side === 'left' ? straight(1) : kink(1);
  return path(L + Rr, { fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'round' });
}

// J29: two-way traffic. Origin centre.
export function twoWay(c = BLACK) {
  const arrow = 'M-3.2,24 V-6 H-11 L0,-25 L11,-6 H3.2 V24Z';
  return path(arrow, { fill: c, transform: 'translate(12.5 0)' }) + path(arrow, { fill: c, transform: 'translate(-12.5 0) rotate(180)' });
}

// J37: exclamation mark. Origin centre-bottom, 58 high.
export const exclamation = (c = BLACK) => path('M-6.3,-52.5 Q-6.3,-58 0,-58 Q6.3,-58 6.3,-52.5 L4,-21 Q3.7,-18 0,-18 Q-3.7,-18 -4,-21Z', { fill: c }) + circle(0, -6.6, 6.6, { fill: c });

// ---- level crossings ---------------------------------------------------------------------
// J10: gate/fence. Origin centre-bottom, 60 wide, 44 high.
export function gate(c = BLACK) {
  let d = '';
  for (const x of [-22, -11, 0, 11, 22]) d += `M${n(x - 3.2)},0V-39L${n(x)},-44L${n(x + 3.2)},-39V0Z`;
  d += 'M-30,-33H30V-27.5H-30ZM-30,-14H30V-8.5H-30Z';
  return path(d, { fill: c });
}
// J11: steam locomotive, facing left. Origin centre-bottom, 62 wide, 54 high.
export function locomotive(c = BLACK) {
  return path('M-29,-9 V-24 Q-29,-27 -26,-27 H-23 L-24.5,-36 H-15.5 L-17,-27 H-9 Q-9,-31 -5,-31 Q-1,-31 -1,-27 H7 V-38 H5 V-41.5 H31 V-38 H29 V-9 Z', { fill: c }) +
    rect(12, -34, 11, 9, { fill: WHITE }) +
    path('M-33,-9 H31 V-5.5 H-29 L-34,-1 H-37 Z', { fill: c }) +
    [-20, -5, 10].map(x => circle(x, -5.2, 6.2, { fill: c }) + circle(x, -5.2, 1.7, { fill: WHITE })).join('') +
    circle(24, -4.2, 4.2, { fill: c }) +
    // smoke
    path('M-22,-39 C-30,-41 -29,-51 -21,-50 C-21,-58 -9,-60 -5,-54 C1,-61 14,-58 13,-50 C20,-50 20,-41 12,-42 C9,-38 1,-39 -1,-43 C-5,-39 -12,-40 -13,-44 C-15,-40 -19,-38 -22,-39Z', { fill: c });
}
// J12 / J13: St Andrew's cross(es) on a red-and-white post. Drawn in sign coordinates (200x200).
// The double cross (two or more tracks) is two crosses stacked so that their tips meet.
export function andreasCross(double = false) {
  const grey = '#9aa0a6', L = 64, H = 8.2, tip = 20, rot = 21;
  const span = 2 * L * Math.sin(rot * Math.PI / 180);
  const arm = (cy, r) => g(
    rect(-L, -H, 2 * L, 2 * H, { fill: WHITE, stroke: grey, 'stroke-width': 1.1 }) +
    rect(-L, -H, tip, 2 * H, { fill: RED }) + rect(L - tip, -H, tip, 2 * H, { fill: RED }),
    { transform: `translate(100 ${n(cy)}) rotate(${r})` });
  const centres = double ? [36, 36 + span] : [42];
  const postTop = centres[centres.length - 1];
  let post = rect(95.4, postTop, 9.2, 197 - postTop, { fill: WHITE, stroke: grey, 'stroke-width': 1.1 });
  for (let y = postTop + 24, i = 0; y < 197; y += 19, i++) if (i % 2 === 0) post += rect(95.4, y, 9.2, Math.min(19, 197 - y), { fill: RED });
  return post + centres.map(cy => arm(cy, rot) + arm(cy, -rot)).join('');
}

// ---- vehicles ----------------------------------------------------------------------------
// Tram, side view. Origin centre-bottom (rail level), 74 wide, 46 high with pantograph.
export function tram(c = BLACK, bg = WHITE) {
  let win = '';
  for (let i = 0; i < 6; i++) win += rect(-33.4 + i * 11.3, -24, 9.6, 8.4, { fill: bg });
  return path(rrectD(-37, -28, 74, 22.5, 3), { fill: c }) + win +
    rect(-37, -12.6, 74, 1.6, { fill: bg }) +
    path('M-29,-5.5H-11V-2.4H-29ZM11,-5.5H29V-2.4H11Z', { fill: c }) +
    [-25.5, -14.5, 14.5, 25.5].map(x => circle(x, -2.2, 2.6, { fill: c })).join('') +
    path('M-8,-28 L4,-36.5 L-8,-45 L-20,-36.5Z', { fill: 'none', stroke: c, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }) +
    rect(-14, -46.4, 12, 2.4, { fill: c });
}
// Bus, side view, front to the left. Origin centre-bottom, 74 wide, 32 high.
export function bus(c = BLACK, bg = WHITE) {
  let win = '';
  for (let i = 0; i < 5; i++) win += rect(-24.5 + i * 11.6, -27.5, 9.6, 9.5, { fill: bg });
  return path('M-37,-9 L-34.5,-27 Q-34,-31 -30,-31 H33 Q37,-31 37,-27 V-9 Q37,-6 34,-6 H-34 Q-37,-6 -37,-9Z', { fill: c }) +
    path('M-33.5,-18 L-32.2,-27.5 H-27 V-18Z', { fill: bg }) + win +
    [-21, 21].map(x => circle(x, -5.6, 7.4, { fill: bg }) + circle(x, -5.6, 5.6, { fill: c })).join('');
}
// Car, side view, front to the right. Origin centre-bottom, 50 wide, 20 high.
export function carSide(c = BLACK, bg = WHITE) {
  return path('M-25,-4.5 V-9.5 Q-25,-12 -22,-12.3 L-14.5,-13 L-9,-19.6 Q-8,-20.6 -6,-20.6 H6.5 Q8.5,-20.6 9.6,-19.4 L15,-13 L22,-11.8 Q25,-11.2 25,-8.5 V-4.5Z', { fill: c }) +
    path('M-11.2,-13.2 L-7,-18.4 H-1.2 V-13.2Z M1.2,-13.2 V-18.4 H6.6 L11,-13.2Z', { fill: bg }) +
    [-14.5, 14.5].map(x => circle(x, -4.8, 6.3, { fill: bg }) + circle(x, -4.8, 4.8, { fill: c })).join('');
}
// Car, front view. Origin centre-bottom, 34 wide, 27 high.
export function carFront(c = BLACK, bg = WHITE) {
  return path('M-10.5,-27 Q0,-28.6 10.5,-27 L14,-15.5 H-14Z', { fill: c }) +
    path('M-8.6,-24.6 Q0,-25.8 8.6,-24.6 L10.9,-17 H-10.9Z', { fill: bg }) +
    path(rrectD(-17, -16.5, 34, 12.5, 3.2), { fill: c }) +
    path(rrectD(-14, -13.6, 6, 4.2, 1.3) + rrectD(8, -13.6, 6, 4.2, 1.3), { fill: bg }) +
    rect(-5, -12.4, 10, 1.7, { fill: bg }) +
    path(rrectD(-16, -5.5, 6.6, 5.5, 1.4) + rrectD(9.4, -5.5, 6.6, 5.5, 1.4), { fill: c });
}
// Car, rear view. Origin centre-bottom, 34 wide, 27 high.
export function carRear(c = BLACK, bg = WHITE) {
  return path('M-10.5,-27 Q0,-28.6 10.5,-27 L14,-15.5 H-14Z', { fill: c }) +
    path('M-8,-24.4 Q0,-25.6 8,-24.4 L9.8,-18.4 H-9.8Z', { fill: bg }) +
    path(rrectD(-17, -16.5, 34, 12.5, 3.2), { fill: c }) +
    path(rrectD(-14.4, -13.4, 5, 3, 1) + rrectD(9.4, -13.4, 5, 3, 1), { fill: bg }) +
    path(rrectD(-16, -5.5, 6.6, 5.5, 1.4) + rrectD(9.4, -5.5, 6.6, 5.5, 1.4), { fill: c });
}
// Lorry, side view, front to the left. Origin centre-bottom, 66 wide, 34 high.
export function lorry(c = BLACK, bg = WHITE) {
  return path('M-33,-6.5 V-17 L-29,-26 Q-28.4,-27.4 -26.6,-27.4 H-16.6 V-6.5Z', { fill: c }) +
    path('M-30,-17.2 L-27.2,-24 H-20.4 V-17.2Z', { fill: bg }) +
    rect(-14.4, -34, 47.4, 27.5, { rx: 1.5, fill: c }) +
    rect(-33, -8.5, 66, 3, { fill: c }) +
    [-24, 10, 23].map(x => circle(x, -5.4, 7, { fill: bg }) + circle(x, -5.4, 5.4, { fill: c })).join('');
}
// Trailer (single axle, drawbar to the left). Origin centre-bottom, 70 wide, 34 high.
export function trailer(c = BLACK, bg = WHITE) {
  return rect(-16, -34, 50, 25, { rx: 1.5, fill: c }) +
    path('M-16,-12.5 H-33 V-9.5 H-16Z', { fill: c }) + circle(-33.6, -11, 3, { fill: c }) +
    circle(9, -6.2, 8.2, { fill: bg }) + circle(9, -6.2, 6.2, { fill: c });
}
// Bicycle, side view, front to the right. Origin between the axles at axle height; wheels r 12.5 at x = +-17.5.
export function bicycle(c = BLACK, w = 2.7) {
  return [-17.5, 17.5].map(x => circle(x, 0, 12.2, { fill: 'none', stroke: c, 'stroke-width': w })).join('') +
    stroke('M-17.5,0 L-7.5,-16.5 H10.8 L-2,0Z M-2,0 L-9.4,-21 M17.5,0 L10.4,-18.5 L9,-24 H3.6', w, c) +
    stroke('M-14,-21.6 H-5.4', w * 1.35, c);
}
// Moped, side view, front to the right. Same origin convention as bicycle.
export function moped(c = BLACK, w = 2.7) {
  return [-17.5, 17.5].map(x => circle(x, 0, 10.6, { fill: 'none', stroke: c, 'stroke-width': w * 1.5 })).join('') +
    stroke('M17.5,0 L9.5,-20 L8.4,-25 H2.4', w, c) +
    path('M-20,-13 Q-20,-17.5 -15,-17.5 H-3 Q0,-17.5 1.4,-14.4 L10.6,-17.5 L12.4,-12.6 L3,-3.4 Q1.6,-1.6 -1,-1.6 H-8 Q-10.6,-1.6 -11,-4.4 L-12,-11 H-17 Q-20,-11 -20,-13Z', { fill: c }) +
    stroke('M-17.5,0 L-9,-8', w * 1.3, c);
}

// ---- people and animals ------------------------------------------------------------------
// Walking pedestrian (walks to the left). Origin centre-bottom, 34 wide, 62 high.
// grow > 0 draws a fatter copy (used in white as a halo where the figure crosses other shapes).
export function pedestrian(c = BLACK, grow = 0) {
  const h = grow ? { stroke: c, 'stroke-width': grow, 'stroke-linejoin': 'round' } : {};
  return circle(0.5, -55.4, 6.2, { fill: c, ...h }) +
    path('M-6.6,-46.6 Q0.5,-49 7.6,-46.6 L5.8,-25 H-3.8Z', { fill: c, ...h }) +
    stroke('M-5.6,-45.6 L-13.6,-32.2 L-16,-28.6', 4.2 + grow, c) + stroke('M6.8,-45.6 L10.4,-30 L10,-26', 4.2 + grow, c) +
    stroke('M-1,-26 L-6,-13 L-11.4,-2.4', 5.4 + grow, c) + stroke('M3,-26 L5.4,-13 L10.4,-2.4', 5.4 + grow, c);
}
// Two children running to the left (big one right, small one left). Origin centre-bottom, 50 wide, 54 high.
export function children(c = BLACK) {
  return circle(9.6, -48.6, 5.6, { fill: c }) + stroke('M8.6,-40.4 L6,-23.4', 7.6, c) +
    stroke('M6,-22.6 L-2.6,-12.4 L-4.4,-2.4', 4.8, c) + stroke('M6.4,-22.6 L14,-12 L22.4,-7.6', 4.8, c) +
    stroke('M7,-39.6 L-3.6,-31.6', 3.8, c) + stroke('M10.4,-39.6 L18.6,-31.6 L22.6,-35', 3.8, c) +
    circle(-13.6, -36.4, 4.7, { fill: c }) + stroke('M-13.8,-29.6 L-14.6,-17', 6.4, c) +
    stroke('M-14.8,-16.4 L-20.4,-8.4 L-20,-2.2', 4.2, c) + stroke('M-14.4,-16.4 L-8.6,-9 L-3.4,-6', 4.2, c) +
    stroke('M-13,-28.6 L-3.6,-31.6', 3.4, c) + stroke('M-14.8,-28.6 L-22,-22.4', 3.4, c);
}
// Road worker digging into a heap. Origin centre-bottom, 70 wide, 54 high.
export function worker(c = BLACK) {
  return path('M-2,0 L12.4,-18.4 Q15.4,-22.4 18.6,-18.4 L23,-12.4 Q25.2,-15 27.6,-12.2 L36,0Z', { fill: c }) +
    circle(-3.4, -48.4, 5.3, { fill: c }) +
    stroke('M-17,-25.6 L-9,-40.4', 8.6, c) +
    stroke('M-18,-24 L-25.6,-11.4 L-29.4,-2.4', 5.2, c) + stroke('M-15.6,-24 L-10,-12.4 L-9.4,-2.4', 5.2, c) +
    stroke('M-8.4,-40 L1.6,-30.4 L3,-27', 4, c) + stroke('M-11.6,-36 L-3,-27.6', 4, c) +
    stroke('M-6.4,-35.6 L13,-9', 2.4, c);
}
// Leaping deer (to the left). Origin centre, about 60 wide and 62 high.
export function deer(c = BLACK) {
  return path('M-13,-11 C-6,-10.4 6,-8.4 14,-5.4 C19.6,-3.2 21.4,2 18,6.4 C12,9.4 2,8.4 -4,6.6 C-10,5 -13.6,0 -13,-4Z', { fill: c }) +
    path('M-29.4,-14.6 L-22,-21 L-19,-23.6 L-15.2,-27 L-14.8,-21 L-8,-11.4 L-12.6,-0.6 L-17,-6 L-20.6,-12.4 L-28.4,-12.2Z', { fill: c, stroke: c, 'stroke-width': 1, 'stroke-linejoin': 'round' }) +
    stroke('M-9,3 L-19,5.6 L-26,3.4 M-6,5 L-14.6,10.4 L-12.2,15.4 M14,4 L24,10.6 L28.6,22.4 M10,6 L18.4,14.4 L21,26', 3.2, c) +
    stroke('M17.6,-3.4 L21.8,-8', 2.6, c) +
    stroke('M-18.4,-23.6 L-21.4,-34.4 M-20.2,-29.6 L-25.8,-32.2 M-16.6,-24.8 L-11.8,-34.8 M-14,-30.2 L-8.6,-31.2', 2.1, c);
}
// Cow (facing left). Origin centre-bottom, 62 wide, 38 high.
export function cow(c = BLACK) {
  return path('M-32,-25 L-28.6,-31.4 L-27.6,-36.6 L-24.6,-34 L-21.4,-34.6 L-13,-34 H19 Q25.6,-34 26.2,-28 L28.4,-10.6 L25.6,-10 L24,-20.6 V0 H19.6 V-12 Q16.4,-7.6 13.4,-12 V0 H9 V-15 H-8.6 V0 H-13 V-14 L-15.6,-16 V0 H-20 V-20.6 L-23.4,-23.6 L-28.6,-20.6 L-33,-22.6Z', { fill: c, stroke: c, 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
}

// ---- other warning symbols ---------------------------------------------------------------
// Aeroplane seen from above, nose to the left. Origin centre, 62 x 56.
export const aeroplane = (c = BLACK) => path(
  'M-31,0 Q-30.4,-3.6 -23,-4 H-9 L5.4,-28 H12.4 L4.6,-4 H19 L24.4,-12 H28.6 L26.6,-1.6 L30.6,0 L26.6,1.6 L28.6,12 H24.4 L19,4 H4.6 L12.4,28 H5.4 L-9,4 H-23 Q-30.4,3.6 -31,0Z', { fill: c });

// Windsock on a pole. Origin: foot of the pole; the sock tapers to the right and droops. About 66 wide, 45 high.
export function windsock(c = BLACK) {
  // top and bottom edges of the sock as quadratic curves, cut into five bands with rounded ends
  const q = (a, b, d, t) => (1 - t) * (1 - t) * a + 2 * t * (1 - t) * b + t * t * d;
  const top = t => [q(2, 30, 62, t), q(-43, -46, -24, t)];
  const bot = t => [q(3, 26, 55, t), q(-19, -23, -10, t)];
  const P = p => `${n(p[0])},${n(p[1])}`;
  const bulge = t => { const a = top(t), b = bot(t); return [(a[0] + b[0]) / 2 + 5, (a[1] + b[1]) / 2 - 1.5]; };
  let out = stroke('M2,0 L-1,-45', 3.6, c, { 'stroke-linecap': 'butt' });
  for (let i = 0; i < 5; i++) {
    const s = i / 5, e = (i + 1) / 5, m = (s + e) / 2;
    const ctl = f => { const a = f(s), b = f(e), h = f(m); return [2 * h[0] - (a[0] + b[0]) / 2, 2 * h[1] - (a[1] + b[1]) / 2]; };
    out += path(`M${P(top(s))} Q${P(ctl(top))} ${P(top(e))} Q${P(bulge(e))} ${P(bot(e))} Q${P(ctl(bot))} ${P(bot(s))} Q${P(bulge(s))} ${P(top(s))}Z`,
      { fill: i % 2 ? WHITE : c, stroke: c, 'stroke-width': 1.8, 'stroke-linejoin': 'round' });
  }
  return out + path(`M${P(top(1))} Q${P([top(1)[0] - 9, top(1)[1] + 6])} ${P(bot(1))} Q${P(bulge(1))} ${P(top(1))}Z`, { fill: WHITE, stroke: c, 'stroke-width': 1.8 });
}

// Traffic light. Origin centre, 24 x 56.
export const trafficLight = () => path(rrectD(-12, -28, 24, 56, 11), { fill: BLACK }) +
  circle(0, -16.6, 7.4, { fill: '#E2001A' }) + circle(0, 0, 7.4, { fill: '#FFD200' }) + circle(0, 16.6, 7.4, { fill: '#00A650' });

// Snowflake. Origin centre, radius 24.
export function snowflake(R = 24, w = 4.6, c = BLACK) {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a);
    d += `M0,0L${pt(R * ca, R * sa)}`;
    for (const side of [1, -1]) {
      const b = a + side * Math.PI / 3, r0 = R * 0.56;
      d += `M${pt(r0 * ca, r0 * sa)}L${pt(r0 * ca + R * 0.34 * Math.cos(b), r0 * sa + R * 0.34 * Math.sin(b))}`;
    }
  }
  return path(d, { fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' });
}

// wavy water line from x1 to x2 at y
export function waves(x1, x2, y, c = BLACK, w = 2.2, amp = 2.2, len = 8) {
  let d = `M${pt(x1, y)}`;
  for (let x = x1, i = 0; x < x2 - 0.01; x += len / 2, i++) d += `q${n(len / 4)},${n(i % 2 ? amp : -amp)} ${n(len / 2)},0`;
  return path(d, { fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linecap': 'round' });
}

// ---- service symbols ---------------------------------------------------------------------
// Telephone handset, drawn diagonally (earpiece top-left). Origin centre, about 56 x 56.
export function handset(c = BLACK) {
  return g(path('M-27,7 Q-29,7 -29,4.4 V-2 Q-29,-5 -26,-6.4 Q0,-17 26,-6.4 Q29,-5 29,-2 V4.4 Q29,7 27,7 H17 Q14.6,7 14.6,4.6 V1.6 Q0,-4 -14.6,1.6 V4.6 Q-14.6,7 -17,7Z', { fill: c }), { transform: 'rotate(48)' });
}
// Fire extinguisher. Origin centre-bottom, 30 wide, 60 high.
export function extinguisher(c = '#D0101C') {
  return path('M-9,0 V-36 Q-9,-45 0,-45 Q9,-45 9,-36 V0Z', { fill: c }) +
    rect(-3.4, -51, 6.8, 7, { fill: c }) +
    path('M-5.6,-56.6 L10.4,-59.6 L11,-56.4 L4,-54.6 V-50.6 H-5.6Z', { fill: c }) +
    path('M-3.4,-49.4 Q-14,-51 -15.6,-39', { fill: 'none', stroke: c, 'stroke-width': 3.2, 'stroke-linecap': 'round' });
}
// Crossed fork and spoon (restaurant). Origin centre, 36 x 44.
export function forkSpoon(c = BLACK) {
  const spoon = ellipse(0, -14, 5.2, 8, { fill: c }) + rect(-1.7, -8, 3.4, 30, { rx: 1.6, fill: c });
  const fork = path('M-5.4,-22 V-11 Q-5.4,-6 -1.7,-5 V22 H1.7 V-5 Q5.4,-6 5.4,-11 V-22 H3.4 V-11.6 H1 V-22 H-1 V-11.6 H-3.4 V-22Z', { fill: c });
  return g(spoon, { transform: 'rotate(-32)' }) + g(fork, { transform: 'rotate(32)' });
}
// Petrol pump. Origin centre-bottom, 30 wide, 40 high.
export function petrolPump(c = BLACK, bg = WHITE) {
  return path(rrectD(-9, -38, 19, 36, 2.5), { fill: c }) + rect(-5.6, -33.6, 12.2, 9, { fill: bg }) +
    rect(-12, -3.4, 25, 3.4, { fill: c }) +
    path('M-9,-22 H-13.4 Q-16.6,-22 -16.6,-18.4 V-9 Q-16.6,-5.6 -13.6,-5.6', { fill: 'none', stroke: c, 'stroke-width': 2.4, 'stroke-linecap': 'round' }) +
    path('M-16.6,-25 L-12.4,-30 V-21Z', { fill: c });
}
// Factory (industrial estate). Origin centre-bottom, 24 wide, 16 high.
export const factory = (c = BLACK) => path('M-12,0 V-8 L-5,-12.4 V-8 L2,-12.4 V-8 H4.6 V-16 H9 V-8 H12 V0Z', { fill: c });
// Small aeroplane for airport destinations (nose up). Origin centre, 20 x 20.
export const airportPlane = (c = BLACK) => path('M0,-10 Q1.6,-9 1.6,-6 V-2.4 L10,3 V5.4 L1.6,2.6 V7 L4.4,9 V10.4 L0,9.4 L-4.4,10.4 V9 L-1.6,7 V2.6 L-10,5.4 V3 L-1.6,-2.4 V-6 Q-1.6,-9 0,-10Z', { fill: c });
// Tunnel mouth. Origin centre, 52 x 44.
export function tunnel(c = BLACK) {
  let d = 'M-24,22 V-3 A24,24 0 0 1 24,-3 V22';
  // brick joints
  for (const a of [20, 45, 70, 90, 110, 135, 160]) {
    const r = a * Math.PI / 180;
    d += `M${pt(15 * Math.cos(r), -3 - 15 * Math.sin(r))}L${pt(24 * Math.cos(r), -3 - 24 * Math.sin(r))}`;
  }
  for (const y of [5, 13]) d += `M-24,${y}H-15M15,${y}H24`;
  return path(d + 'M-24,22H24', { fill: 'none', stroke: c, 'stroke-width': 1.8 }) +
    path('M-15,22 V-3 A15,15 0 0 1 15,-3 V22Z', { fill: c });
}
// Running person (runs to the right). Origin centre-bottom, 36 wide, 44 high.
export function runner(c = WHITE) {
  return circle(7, -38, 4.8, { fill: c }) +
    stroke('M3,-30 L-3,-16', 7.4, c) +
    stroke('M2.6,-30 L11,-24 L16,-27.4', 3.8, c) + stroke('M0,-29 L-9,-27 L-13,-21', 3.8, c) +
    stroke('M-3,-15 L6,-9.6 L6.6,-1.6 L11,-1.6', 4.4, c) + stroke('M-4,-15 L-9.6,-7.4 L-17.4,-6', 4.4, c);
}
