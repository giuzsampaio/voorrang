// Sign definitions for series A–H. Each entry returns the inner SVG markup (and optionally a
// wide viewBox). Geometry was measured from the official catalogue (sources/pages/signs-07…11.png).
import {
  COL, r2, path, circle, rect, line, stroke, group, roundedPoly, regular,
  ringPlate, discPlate, endPlate, endBars, trianglePlate, octagonPlate, diamondPlate,
  bluePlate, whiteBoard, matrixPanel, arrow, arrowHead, endBarsBoard, RING,
} from './lib/geometry.mjs';
import { text, textPath, textWidth } from './lib/text.mjs';
import * as pic from './lib/pictograms.mjs';
const { put } = pic;

const { red, blue, yellow, white, black, grey } = COL;
export const SIGNS = {};
const def = (code, fn, opt = {}) => { SIGNS[code] = { fn, w: opt.w || 200, h: 200 }; };

// ---------------------------------------------------------------------------------------------
// shared pieces
// ---------------------------------------------------------------------------------------------

/** Speed-limit digits, fitted to the white middle of a ring sign. */
function speedDigits(n, cx, cy, k, fill) {
  const s = String(n);
  const h = (s.length === 2 ? 60 : 54) * k;
  const maxW = (s.length === 2 ? 110 : 116) * k;
  const natural = textWidth(s, { h, font: 'heavy' });
  const sx = Math.min(1.05, maxW / natural);
  return text(s, fill, { h, x: cx, y: cy + h / 2, font: 'heavy', sx });
}
const speedSign = (n, cx = 100, cy = 100, k = 1) => ringPlate(cx, cy, k) + speedDigits(n, cx, cy, k, black);
const greySpeedSign = (n, cx, cy, k) => ringPlate(cx, cy, k, COL.grey) + speedDigits(n, cx, cy, k, COL.grey);

/** Parking / stopping prohibition: red ring, blue middle, red bar(s) with a fine white edge. */
function noParking(cx = 100, cy = 100, k = 1, cross = false, colours = { ring: red, mid: blue }) {
  const a = 66.2 * k * Math.SQRT1_2, b = 80 * k * Math.SQRT1_2;
  let s = ringPlate(cx, cy, k, colours.ring) + circle(cx, cy, 65.4 * k, colours.mid);
  const bars = cross ? [[-1, -1, 1, 1], [1, -1, -1, 1]] : [[-1, -1, 1, 1]];
  for (const [x1, y1, x2, y2] of bars) s += line(cx + x1 * a, cy + y1 * a, cx + x2 * a, cy + y2 * a, white, 17.2 * k);
  for (const [x1, y1, x2, y2] of bars) s += line(cx + x1 * b, cy + y1 * b, cx + x2 * b, cy + y2 * b, colours.ring, 14.4 * k);
  return s;
}

/** Red diagonal bar across a blue disc (end of footpath etc.), lower left to upper right. */
const discSlash = () => line(100 - 64.5, 100 + 64.5, 100 + 64.5, 100 - 64.5, red, 15);

/** Portrait blue plate used by the P-signs and the motorway sign. */
const PORTRAIT = { x: 36, y: 5, w: 128, h: 190 };
const portraitPlate = () => bluePlate(PORTRAIT.x, PORTRAIT.y, PORTRAIT.w, PORTRAIT.h, { rx: 10 });
const SQUARE = { x: 5, y: 5, w: 190, h: 190 };
const squarePlate = () => bluePlate(SQUARE.x, SQUARE.y, SQUARE.w, SQUARE.h, { rx: 11 });
/** Red bar from the lower-left to the upper-right corner of a blue plate, round ends. */
const plateSlash = (p, w, inset = 15) => line(p.x + inset, p.y + p.h - inset, p.x + p.w - inset, p.y + inset, red, w, 'round');

const bigP = (cx, baseline, h, fill = white) => text('P', fill, { h, x: cx, y: baseline, font: 'semi', sx: 1.1 });

// ---------------------------------------------------------------------------------------------
// A — speed
// ---------------------------------------------------------------------------------------------
def('A1', () => speedSign(50));
for (const n of [30, 60, 70, 80, 100, 120, 130]) def(`A1-${n}`, () => speedSign(n));

const ZONE = { x: 28, y: 4, w: 144, h: 192 };
const zoneWord = (fill, y = 181) => text('ZONE', fill, { h: 25, x: 100, y, font: 'semi', track: 0.1 });
/** Three thin black bars from corner to corner of a zone board (end of zone). */
const zoneEndBars = () => endBarsBoard(ZONE.x + 3.2, ZONE.y + 3.2, ZONE.w - 6.4, ZONE.h - 6.4);
def('A1-30zone', () => whiteBoard(ZONE.x, ZONE.y, ZONE.w, ZONE.h) + speedSign(30, 100, 78, 0.64) + zoneWord(black));
def('A1-60zone', () => whiteBoard(ZONE.x, ZONE.y, ZONE.w, ZONE.h) + speedSign(60, 100, 78, 0.64) + zoneWord(black));
def('A1-30zoneEnd', () => whiteBoard(ZONE.x, ZONE.y, ZONE.w, ZONE.h) + greySpeedSign(30, 100, 78, 0.64) + zoneWord(COL.grey) + zoneEndBars());

def('A2', () => endPlate() + speedDigits(50, 100, 100, 1.04, COL.grey) + endBars());

/** Dotted (LED) stroke: a zero-length dash with round caps gives one dot per step. */
const dots = (d, step = 8.2, size = 4.2, col = COL.led) =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${size}" stroke-linecap="round" stroke-dasharray="0.01 ${step}"/>`;
def('A3', () => {
  const seven = (o) => `M${27 + o},${44 - o}H${88 + o * 1.6}L${46 + o * 2.2},158`;
  const zero = (o) => { const rx = 24 - o, x1 = 108 + o, x2 = 172 - o, y1 = 44 - o + o * 2, y2 = 158 - o; return `M${x1},${y1 + rx}A${rx},${rx} 0 0 1 ${x1 + rx},${y1}H${x2 - rx}A${rx},${rx} 0 0 1 ${x2},${y1 + rx}V${y2 - rx}A${rx},${rx} 0 0 1 ${x2 - rx},${y2}H${x1 + rx}A${rx},${rx} 0 0 1 ${x1},${y2 - rx}Z`; };
  return matrixPanel(5, 5, 190, 190) + dots(seven(0), 8.6, 4.6) + dots(seven(8), 8.6, 4.6) + dots(zero(0), 8.6, 4.6) + dots(zero(8), 8.6, 4.6);
});

const advisory = (n) => squarePlate() + text(String(n), white, { h: 76, x: 100, y: 110, font: 'semi', sx: 1.06, track: 0.03 }) +
  text('km/h', white, { h: 33, x: 100, y: 165, font: 'semi', track: 0.12 });
def('A4', () => advisory(50));
def('A5', () => advisory(50) + plateSlash(SQUARE, 19, 17));

// ---------------------------------------------------------------------------------------------
// B — priority
// ---------------------------------------------------------------------------------------------
def('B1', () => diamondPlate());
def('B2', () => diamondPlate() + endBars(100, 100, 131, { w: 4.6, gap: 4.4, deg: 45 }));

/** Junction symbol inside a warning triangle: thick main road (arrow-like top, notched bottom) and thin side roads. */
function junction(left, right) {
  const x = 100, top = 91, bottom = 154, w = 17.5;
  let s = path(`M${x},${top - 9.5}L${x + w / 2},${top}V${bottom}L${x},${bottom - 7.5}L${x - w / 2},${bottom}V${top}Z`, black);
  const y = 123, t = 7.4, len = 28.5;
  if (left) s += rect(x - len, y - t / 2, len, t, black);
  if (right) s += rect(x, y - t / 2, len, t, black);
  return s;
}
def('B3', () => trianglePlate(true) + junction(true, true));
def('B4', () => trianglePlate(true) + junction(true, false));
def('B5', () => trianglePlate(true) + junction(false, true));
def('B6', () => trianglePlate(false));
def('B7', () => octagonPlate() + text('STOP', white, { h: 66, x: 100, y: 133, font: 'semi', maxW: 152, track: 0.02 }));

// ---------------------------------------------------------------------------------------------
// C — closed roads
// ---------------------------------------------------------------------------------------------
def('C1', () => ringPlate());
def('C2', () => circle(100, 100, RING.R, red) + circle(100, 100, RING.white, white) + circle(100, 100, RING.ring, red) + rect(23, 82, 154, 36, white, 2));
def('C3', () => squarePlate() + path(arrow(100, 162, 100, 36, { sw: 28, hw: 112, hl: 82, round: 5 }), white));
def('C4', () => bluePlate(6, 4, 288, 192, { rx: 12 }) + path(arrow(47, 100, 252, 100, { sw: 28, hw: 98, hl: 72, round: 4 }), white), { w: 300 });
def('C5', () => squarePlate() +
  path(arrow(60, 35, 60, 166, { sw: 16.5, hw: 66, hl: 47, round: 3 }), white) +
  path(arrow(140, 166, 140, 35, { sw: 16.5, hw: 66, hl: 47, round: 3 }), white));
def('C6', () => ringPlate() + put(pic.carFront(black), 100, 100, 94));
def('C7', () => ringPlate() + put(pic.lorrySide(black, white), 100, 101, 112));
def('C7a', () => ringPlate() + put(pic.busSide(black, white), 100, 101, 110));
def('C7b', () => ringPlate() + put(pic.lorrySide(black, white), 100, 78, 89) + put(pic.busSide(black, white), 100, 122.5, 87));
def('C8', () => ringPlate() + put(pic.tractor(black, white), 99, 99.5, 96));
def('C9', () => ringPlate() + put(pic.tractor(black, white), 100, 64.5, 50) + put(pic.moped(black), 100, 105, 54) + put(pic.bicycle(black, 4), 100, 140.5, 54));
def('C10', () => ringPlate() + put(pic.trailer(black, white), 98, 99, 96));
def('C11', () => ringPlate() + put(pic.motorcycle(black), 100, 90, 104));
def('C12', () => ringPlate() + put(pic.carFront(black), 100, 73, 62) + put(pic.motorcycle(black), 100, 126, 64));
def('C13', () => ringPlate() + put(pic.moped(black), 100, 97, 107));
def('C14', () => ringPlate() + put(pic.bicycle(black), 100, 96, 105));
def('C15', () => ringPlate() + put(pic.moped(black), 100, 70.5, 80) + put(pic.bicycle(black, 3.8), 100, 127, 81));
def('C16', () => ringPlate() + put(pic.pedestrian(black), 99, 101, 108, { byHeight: true }));

/** Dimension text such as "2,3 m": big integer part, smaller decimal, small unit. Returns markup centred on cx. */
function measure(str, unit, cx, baseline, hBig, { sx = 0.84, hSmall = hBig * 0.76, hUnit = hBig * 0.5, gap = 3 } = {}) {
  const [int, dec] = str.split(',');
  const parts = [{ s: int, h: hBig }];
  if (dec !== undefined) parts.push({ s: ',' + dec, h: hSmall });
  parts.push({ s: unit, h: hUnit, gapBefore: gap });
  const widths = parts.map(p => textWidth(p.s, { h: p.h, font: 'semi', sx }));
  const total = widths.reduce((a, b) => a + b, 0) + parts.reduce((a, p) => a + (p.gapBefore || 1.5), -1.5);
  let x = cx - total / 2, out = '';
  parts.forEach((p, i) => { if (i) x += p.gapBefore || 1.5; out += text(p.s, black, { h: p.h, x, y: baseline, anchor: 'start', font: 'semi', sx }); x += widths[i]; });
  return out;
}
const tri = (x, y, deg, size = 19) => path(arrowHead(x, y, deg, size, size * 0.72), black);

def('C17', () => ringPlate() + measure('10', 'm', 100, 101, 45, { hUnit: 27, gap: 6 }) +
  line(62, 131, 138, 131, black, 3.6) + path(arrowHead(50, 131, 180, 22, 20), black) + path(arrowHead(150, 131, 0, 22, 20), black));
def('C18', () => ringPlate() + measure('2,3', 'm', 100, 126, 58, { sx: 0.8, hUnit: 26 }) + tri(47, 100, 0) + tri(153, 100, 180));
def('C19', () => ringPlate() + measure('3,1', 'm', 100, 127, 58, { sx: 0.84, hUnit: 26 }) + tri(100, 48.5, 90) + tri(100, 151.5, 270));
def('C20', () => ringPlate() + measure('4,8', 't', 100, 93, 43, { hUnit: 30 }) +
  path(arrowHead(100, 118.5, 90, 21, 13), black) +
  rect(52.5, 115, 10.5, 29, black, 1.5) + rect(137, 115, 10.5, 29, black, 1.5) + rect(60, 127.4, 80, 4.2, black) + circle(100, 129.5, 6.8, black));
def('C21', () => ringPlate() + measure('5,4', 't', 100, 126, 58, { sx: 0.84, hUnit: 40 }));
def('C22', () => ringPlate() +
  rect(67, 55.5, 66, 62, black, 1.5) + rect(73, 61.5, 54, 50, red) +
  rect(67, 122.6, 66, 3, black) +
  rect(68, 129, 9, 18, black, 1) + rect(123, 129, 9, 18, black, 1) + rect(76, 136.6, 48, 3, black) + circle(100, 138, 4.4, black));

const milieu = (fill) => text('Milieu', fill, { h: 23.5, x: 100, y: 93, font: 'heavy', track: 0.09 }) + text('zone', fill, { h: 23.5, x: 100, y: 128, font: 'heavy', track: 0.09 });
def('C22a', () => ringPlate() + milieu(black));
def('C22b', () => endPlate() + milieu(COL.grey) + endBars());

// C22e: emission zone (the 2026 sign): car seen from the front with exhaust clouds in a red ring, on a zone board
const puff = (x, y, r) => circle(x, y, r, black);
const exhaust = (x, y, m) => puff(x, y, 3.4) + puff(x + m * 5.6, y - 2.2, 4.6) + puff(x + m * 12, y + 0.6, 5.4) + puff(x + m * 6, y + 3, 3.8);
def('C22e', () => whiteBoard(ZONE.x, ZONE.y, ZONE.w, ZONE.h) + text('ZONE', black, { h: 25, x: 100, y: 44, font: 'semi', track: 0.1 }) +
  ringPlate(100, 122, 0.66) + put(pic.carFront(black), 100, 114, 50) + exhaust(84, 143, -1) + exhaust(116, 143, 1));

const LANES = { x: 4, y: 23, w: 192, h: 154 };
const lanePlate = () => bluePlate(LANES.x, LANES.y, LANES.w, LANES.h, { rx: 12, edge: 4, lw: 2.6 });
const laneArrow = (x) => path(arrow(x, 157.5, x, 43.5, { sw: 6.4, hw: 31, hl: 23, round: 1.5 }), white);
const laneLine = () => rect(118.4, 38, 2.4, 124, white);
def('C23-01', () => lanePlate() + laneArrow(43) + laneArrow(81.5) + laneLine() + laneArrow(157));
def('C23-02', () => lanePlate() + laneArrow(43) + laneArrow(81.5) + laneLine() +
  stroke('M171,158V121L152,102.500', white, 6.4, { join: 'round' }) + path(arrowHead(138.5, 89, 225, 31, 23, 1.5), white));
def('C23-03', () => lanePlate() + laneArrow(43) + laneArrow(81.5) + laneLine() + laneArrow(157) + line(128.5, 170, 185, 33, red, 6.6, 'round'));

// ---------------------------------------------------------------------------------------------
// D — mandatory directions
// ---------------------------------------------------------------------------------------------
def('D1', () => {
  // three arc arrows, anticlockwise (the direction you drive round a Dutch roundabout)
  const r = 50, w = 20; let s = '';
  const pt = (deg, rad) => [100 + rad * Math.cos(deg * Math.PI / 180), 100 - rad * Math.sin(deg * Math.PI / 180)];
  for (const a0 of [-6, 114, 234]) {                       // math angles (y up): tail at a0, head follows the circle
    const a1 = a0 + 48;
    const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1 + 3, r);
    s += `<path d="M${r2(x0)},${r2(y0)}A${r},${r} 0 0 0 ${r2(x1)},${r2(y1)}" fill="none" stroke="${white}" stroke-width="${w}"/>`;
    s += path(roundedPoly([pt(a1, r - 23), pt(a1 + 50, r + 1), pt(a1, r + 24)], [2, 1.5, 2]), white);
  }
  return discPlate() + s;
});
def('D2', () => discPlate() + path(arrow(54, 51, 151, 148, { sw: 31, hw: 120, hl: 89, round: 5 }), white));
def('D3', () => discPlate() +
  path(arrow(85, 50, 33.5, 138, { sw: 18, hw: 65, hl: 46, round: 3 }), white) +
  path(arrow(115, 50, 166.5, 138, { sw: 18, hw: 65, hl: 46, round: 3 }), white));
def('D4', () => discPlate() + path(arrow(100, 172, 100, 27.5, { sw: 19, hw: 72, hl: 54, round: 4 }), white));
def('D5', () => discPlate() + stroke('M73.500,167V90Q73.500,68.5 95,68.500H118', white, 19) + path(arrowHead(169.5, 68.5, 0, 72, 54, 4), white));
def('D6', () => discPlate() + path(arrow(81.5, 171.5, 81.5, 25.5, { sw: 15, hw: 58, hl: 43, round: 3 }), white) +
  path(arrow(81.5, 117, 177, 117, { sw: 15, hw: 58, hl: 43, round: 3 }), white));
def('D7', () => {
  const branch = (m) => stroke(`M100,176.500V121Q100,87 ${100 + m * 27},84L${100 + m * 41},83`, white, 15) +
    path(roundedPoly([[100 + m * 42.5, 54], [100 + m * 73.5, 72.5], [100 + m * 38.5, 110]], [3, 2, 3]), white);
  return discPlate() + branch(-1) + branch(1);
});
const uTurn = (cx, cy, k, fill) => group(
  stroke('M35.500,57.500V-15A33.400,33.400 0 0 0 -31.300,-15V0', fill, 19) + path(arrowHead(-31.3, 46, 90, 68, 49, 4), fill),
  `translate(${cx} ${cy}) scale(${k})`);
def('D8', () => discPlate() + uTurn(100, 100, 1, white));

// ---------------------------------------------------------------------------------------------
// E — parking and stopping
// ---------------------------------------------------------------------------------------------
def('E1', () => noParking(100, 100, 1, false));
def('E2', () => noParking(100, 100, 1, true));
def('E3', () => noParking(100, 100, 1, false) + put(pic.moped(white), 126, 79, 46) + put(pic.bicycle(white, 4.4), 73, 122, 46));
def('E1-zone', () => whiteBoard(ZONE.x, ZONE.y, ZONE.w, ZONE.h) + noParking(100, 78, 0.64) + zoneWord(black));
def('E1-zoneEnd', () => whiteBoard(ZONE.x, ZONE.y, ZONE.w, ZONE.h) + noParking(100, 78, 0.64, false, { ring: COL.grey, mid: '#C9CBCE' }) + zoneWord(COL.grey) + zoneEndBars());

def('E4', () => squarePlate() + bigP(100, 163, 126));
const pSign = (below) => portraitPlate() + bigP(100, 108, 86) + below;
def('E5', () => pSign(text('taxi', white, { h: 28, x: 100, y: 168, font: 'semi', track: 0.1 })));
def('E6', () => pSign(put(pic.wheelchair(white), 101, 148, 60, { byHeight: true })));
def('E7', () => pSign(put(pic.lorrySide(white, blue, { rearAxles: 1 }), 84, 150, 62, { stretchY: 1.22 }) + put(pic.handTruck(white), 135.5, 150, 33)));
def('E8', () => pSign(put(pic.carSide(white, blue), 100, 153, 92)));
def('E9', () => pSign(text('vergunning-', white, { h: 11.2, x: 152, y: 150, anchor: 'end', font: 'bold', track: 0.06 }) +
  text('houders', white, { h: 11.2, x: 152, y: 168, anchor: 'end', font: 'bold', track: 0.06 })));

function parkingZone(end) {
  const ink = end ? COL.grey : black, mid = end ? COL.grey : blue;
  let s = whiteBoard(ZONE.x, ZONE.y, ZONE.w, ZONE.h) +
    text('ZONE', ink, { h: 16, x: 100, y: 29.5, font: 'semi', track: 0.1 }) +
    rect(47, 38, 106, 106, mid, 4) + text('P', white, { h: 78, x: 101, y: 130, font: 'semi', sx: 1.1 }) +
    put(pic.parkingDisc(mid, white), 53, 165.5, 15) +
    text('max 2h', ink, { h: 16, x: 110.5, y: 173, font: 'semi', track: 0.08 });
  if (end) s += zoneEndBars();
  return s;
}
def('E10', () => parkingZone(false));
def('E11', () => parkingZone(true));
def('E12', () => portraitPlate() + rect(54, 24, 92, 84, white, 5) +
  rect(63, 32.5, 74, 6, black, 3) + rect(63, 93.5, 74, 6, black, 3) +
  text('P+R', black, { h: 34, x: 100, y: 83, font: 'semi', maxW: 76 }));
def('E13', () => pSign(text('carpool', white, { h: 19.5, x: 100, y: 164, font: 'semi', track: 0.04, maxW: 104 })));

// ---------------------------------------------------------------------------------------------
// F — other prohibitions and orders
// ---------------------------------------------------------------------------------------------
const twoCars = (c1, c2) => put(pic.carRear(c1), 72, 101.5, 54) + put(pic.carRear(c2), 128, 101.5, 54);
def('F1', () => ringPlate() + twoCars(red, black));
def('F2', () => endPlate() + put(pic.carRear(COL.grey), 62, 101.5, 66) + put(pic.carRear(COL.grey), 138, 101.5, 66) + endBars());
const lorryAndCar = (c1, c2, k = 1) => put(pic.lorryRear(c1), 100 - 27 * k, 101, 50 * k) + put(pic.carRear(c2), 100 + 27 * k, 101 + 35.25 * k - 17.25 * k, 46 * k);
def('F3', () => ringPlate() + lorryAndCar(red, black, 0.94));
def('F4', () => endPlate() + lorryAndCar(COL.grey, COL.grey, 1.28) + endBars());
def('F5', () => ringPlate() +
  path(arrow(73, 55, 73, 146, { sw: 10.4, hw: 46, hl: 35, round: 2 }), black) +
  path(arrow(127, 146, 127, 55, { sw: 8.4, hw: 46, hl: 35, round: 2 }), red));
def('F6', () => squarePlate() +
  path(arrow(60, 30, 60, 168, { sw: 14.5, hw: 70, hl: 51, round: 3 }), red, `stroke="${white}" stroke-width="2.4" stroke-linejoin="round"`) +
  path(arrow(140, 168, 140, 30, { sw: 17.5, hw: 68, hl: 51, round: 3 }), white));
def('F7', () => ringPlate() + uTurn(101, 101, 0.74, black));
def('F8', () => endPlate() + endBars());
def('F9', () => {
  const sq = (o) => { const a = 58 - o, r = 20 - o * 0.6; return `M${100 - a + r},${100 - a}H${100 + a - r}A${r},${r} 0 0 1 ${100 + a},${100 - a + r}V${100 + a - r}A${r},${r} 0 0 1 ${100 + a - r},${100 + a}H${100 - a + r}A${r},${r} 0 0 1 ${100 - a},${100 + a - r}V${100 - a + r}A${r},${r} 0 0 1 ${100 - a + r},${100 - a}Z`; };
  return matrixPanel(4, 24, 192, 152) + dots(sq(0), 7.4, 3.6) + dots(sq(6.6), 7.4, 3.6) +
    dots('M62,133L133,62', 7.4, 3.6) + dots('M67,138L138,67', 7.4, 3.6);
});
def('F10', () => ringPlate() + line(55, 100, 145, 100, black, 19, 'round'));

// ---------------------------------------------------------------------------------------------
// G — road types
// ---------------------------------------------------------------------------------------------
const motorway = () => path(
  'M96.100,22H99L96.800,64H82.700ZM101,22H103.900L117.300,64H103.200Z' +                     // carriageways beyond the viaduct
  'M50,69.500H150V76.500H141.500V87H132V76.500H68V87H58.500V76.500H50Z' +                             // viaduct
  'M75.400,87.500H94.500L89.400,175.500H50ZM105.500,87.500H124.600L150,175.500H110.600Z', white);    // carriageways in front
def('G1', () => portraitPlate() + motorway());
def('G2', () => portraitPlate() + motorway() + plateSlash(PORTRAIT, 13.5, 14.5));
def('G3', () => squarePlate() + put(pic.carFront(white), 100, 101, 132));
def('G4', () => squarePlate() + put(pic.carFront(white), 100, 101, 132) + plateSlash(SQUARE, 19, 17));

const ERF = { x: 6, y: 4, w: 288, h: 192 };
const erf = () => bluePlate(ERF.x, ERF.y, ERF.w, ERF.h, { rx: 13, edge: 6.5, lw: 4.4 }) +
  put(pic.pedestrian(white), 71, 115, 126, { byHeight: true, flip: true }) +
  put(pic.carFront(white), 136.5, 52, 57) +
  put(pic.house(white), 229, 80, 78) +
  put(pic.childBall(white), 157, 136.5, 76, { byHeight: true });
def('G5', () => erf(), { w: 300 });
def('G6', () => erf() + line(ERF.x + 21, ERF.y + ERF.h - 21, ERF.x + ERF.w - 21, ERF.y + 21, red, 15, 'round'), { w: 300 });

def('G7', () => discPlate() + put(pic.adultChild(white), 100, 102, 137, { byHeight: true }));
def('G8', () => discPlate() + put(pic.adultChild(white), 100, 102, 137, { byHeight: true }) + discSlash());
def('G9', () => discPlate() + put(pic.horseRider(white), 101, 100, 139));
def('G10', () => discPlate() + put(pic.horseRider(white), 101, 100, 139) + discSlash());
def('G11', () => discPlate() + put(pic.bicycle(white, 4.3), 100, 97, 148));
def('G12', () => discPlate() + put(pic.bicycle(white, 4.3), 100, 97, 148) + discSlash());
const mopedBike = () => put(pic.moped(white), 100, 67, 94) + put(pic.bicycle(white, 4.4), 100, 131, 94);
def('G12a', () => discPlate() + mopedBike());
def('G12b', () => discPlate() + mopedBike() + discSlash());

const WIDE = { x: 6, y: 52, w: 288, h: 96 };
const widePlate = (colour) => bluePlate(WIDE.x, WIDE.y, WIDE.w, WIDE.h, { rx: 9, edge: 5, lw: 3.4, colour });
const wideSlash = () => line(WIDE.x + 20, WIDE.y + WIDE.h - 13, WIDE.x + WIDE.w - 20, WIDE.y + 13, red, 9.5, 'round');
const fietspad = () => widePlate(blue) + text('fietspad', white, { h: 42, x: 150, y: 116, font: 'semi', track: 0.12, maxW: 236 });
def('G13', () => fietspad(), { w: 300 });
def('G14', () => fietspad() + wideSlash(), { w: 300 });

// ---------------------------------------------------------------------------------------------
// H — built-up area
// ---------------------------------------------------------------------------------------------
const placeName = () => widePlate(blue) + text('Helmond', white, { h: 42, x: 150, y: 121, font: 'semi', track: 0.12, maxW: 236 });
def('H1', () => placeName(), { w: 300 });
def('H2', () => placeName() + wideSlash(), { w: 300 });
