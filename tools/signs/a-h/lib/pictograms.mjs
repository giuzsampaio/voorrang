// Pictogram library for Dutch road signs. Every pictogram is drawn in its own small coordinate
// system (roughly 100 units wide) and returns { w, h, svg }. Use put() to place one on a sign.
//
//   fg = colour of the symbol, bg = colour of the ground behind it (used for the gaps around
//   wheels; windows and headlights are real holes, so they work on any ground).
import { r2, roundedPoly, circle } from './geometry.mjs';

const ev = (d, fill) => `<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`;
const fl = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const st = (d, col, w, cap = 'round', join = 'round') =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="${join}"/>`;
const ring = (cx, cy, r, col, w) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}"/>`;

/** Place a pictogram: centre (cx, cy), scaled to the given width (or height with {h}). */
export function put(p, cx, cy, width, { byHeight = false, flip = false, stretchY = 1 } = {}) {
  const s = byHeight ? width / p.h : width / p.w, sy = s * stretchY;
  const tx = cx - (flip ? -1 : 1) * p.w * s / 2, ty = cy - p.h * sy / 2;
  const k = v => String(Math.round(v * 1000) / 1000);
  return `<g transform="translate(${r2(tx)} ${r2(ty)}) scale(${k(flip ? -s : s)} ${k(sy)})">${p.svg}</g>`;
}

// ---- cars ----------------------------------------------------------------------------------

const CAR_BODY = 'M18,4Q50,-2.5 82,4Q86.5,5 88.5,9.5L95,24.5Q100,26.5 100,32V54Q100,58 96,58H94.5V71.5Q94.5,75 91,75H84.5Q81,75 81,71.5V58H19V71.5Q19,75 15.500,75H9Q5.5,75 5.5,71.5V58H4Q0,58 0,54V32Q0,26.5 5,24.5L11.5,9.5Q13.500,5 18,4Z';
const CAR_GLASS = 'M23.500,10Q50,5.5 76.500,10Q79,10.5 80,13L85.500,25.500H14.500L20,13Q21,10.5 23.500,10Z';

/** Car seen from the front: roof, windscreen, two headlights, two tyres (C6, C12, G3). */
export function carFront(fg) {
  return { w: 100, h: 75, svg: ev(`${CAR_BODY}${CAR_GLASS}M5.5,33.5H25V44.500H5.5ZM75,33.5H94.500V44.500H75Z`, fg) };
}
/** Car seen from behind: rear window and number plate (overtaking signs F1–F4). */
export function carRear(fg) {
  return { w: 100, h: 75, svg: ev(`${CAR_BODY}${CAR_GLASS}M34,36.500H66V45.500H34Z`, fg) };
}
/** Car, side view, facing left (E8). */
export function carSide(fg, bg) {
  const body = 'M1,25Q1,19.5 7,18.500L24,15.500L33.500,5.5Q36,3 40,3H65Q69,3 72,5.5L83,15.500L94,17Q99,17.500 99,22.500V27Q99,30 96,30H4Q1,30 1,27Z' +
    'M38,7H50V15.500H29.500ZM54,7H65L75.500,15.500H54Z';
  const wheel = x => circle(x, 30, 9.2, bg) + circle(x, 30, 7, fg) + circle(x, 30, 2.6, bg);
  return { w: 100, h: 37, svg: ev(body, fg) + wheel(23) + wheel(77) };
}

// ---- lorry, bus, tractor, trailer ----------------------------------------------------------------

/** Lorry, side view, facing left: cab, box body, one front and two rear wheels (C7, C7b, E7). */
export function lorrySide(fg, bg, { rearAxles = 2 } = {}) {
  const d = 'M25.500,0H100V34.500H25.500Z' +                                   // box
    'M5.5,8H23V34.500H0V21.500Q0,19.5 0.6,17.800L3.4,10Q4.1,8 5.5,8Z' +       // cab
    'M7,11.5H19V21.500H3.700Z' +                                              // side window
    'M22.500,29.500H26V34.500H22.500Z';
  const wheel = x => circle(x, 36.6, 10.4, bg) + circle(x, 36.6, 8.4, fg);
  return { w: 100, h: 45, svg: ev(d, fg) + wheel(14.5) + (rearAxles === 2 ? wheel(64) + wheel(83) : wheel(76)) };
}
/** Lorry seen from behind: tall box, bumper strip, axle with two tyres (F3, F4). */
export function lorryRear(fg) {
  const d = 'M4,0H96Q100,0 100,4V100H0V4Q0,0 4,0Z' +                          // box
    'M0,104.5H100V116H0Z' +                                                   // strip under the box
    'M5,116H24V141H5ZM76,116H95V141H76Z' +                                    // tyres
    'M24,125.5H76V130.500H24ZM43,121.500H57V134.500H43Z';                             // axle with differential
  return { w: 100, h: 141, svg: ev(d, fg) };
}
/** Bus, side view, facing left (C7a, C7b). */
export function busSide(fg, bg) {
  let d = 'M6.5,0H97Q100,0 100,3V35.500H0V15Q0,12.5 0.8,10.200L3.4,2.600Q4.3,0 6.5,0Z' +
    'M6.3,4.800H11.500V18.800H2.6V14.500Z';
  for (let i = 0; i < 5; i++) { const x = 14.6 + i * 16.9; d += `M${r2(x)},4.800H${r2(x + 14.2)}V18.800H${r2(x)}Z`; }
  const wheel = x => circle(x, 36, 10.2, bg) + circle(x, 36, 8.2, fg);
  return { w: 100, h: 44.2, svg: ev(d, fg) + wheel(21.5) + wheel(76) };
}
/** Tractor, side view, facing left: open cab frame, bonnet, big rear wheel, small front wheel (C8, C9). */
export function tractor(fg, bg) {
  const cab = 'M46.500,2H89V38H40.5ZM50.800,6.800H84.200V38H45.800Z';
  const hood = 'M2,38.500H60V63H0V40.500Q0,38.5 2,38.500Z';
  const guard = st('M48.5,55A28.200,28.200 0 0 1 97.500,43.500', fg, 4.2, 'butt');
  return {
    w: 100, h: 86, svg: ev(cab, fg) + fl(hood, fg) + guard +
      circle(76, 61.5, 25.9, bg) + circle(76, 61.5, 23.5, fg) + circle(76, 61.5, 13.8, bg) + circle(76, 61.5, 8.6, fg) +
      circle(13.5, 73.5, 14, bg) + circle(13.5, 73.5, 12, fg) + circle(13.5, 73.5, 5, bg),
  };
}
/** Trailer: box on one axle with a drawbar to the left (C10). */
export function trailer(fg, bg) {
  return {
    w: 100, h: 57.5, svg: fl('M17,0H100V44H17ZM0,40.500H17V44H0Z', fg) + circle(58.5, 45, 14.6, bg) + circle(58.5, 45, 12.2, fg),
  };
}

// ---- two-wheelers --------------------------------------------------------------------------

/** Motorcycle with rider, facing left: crouched rider (helmet, straight back, zig-zag leg) over two wheels (C11, C12). */
export function motorcycle(fg) {
  return {
    w: 100, h: 88, svg:
      ring(16, 71.5, 12.6, fg, 6.8) + ring(84, 71.5, 12.6, fg, 6.8) +
      // helmet with a visor notch at the front
      fl('M44,0C50,0 54.500,4.500 54.500,10.500C54.500,16 50,20.500 44.500,20.500C40,20.500 36,18 34.500,14.500L41,13.500V8.500L34.500,7.500C36,3 39.500,0 44,0Z', fg) +
      fl(roundedPoly([[35, 26], [55, 20.500], [76, 45], [64, 56.5], [44, 43]], [4, 6, 5, 4, 3]), fg) +   // torso
      st('M39.500,28.500L25.500,42.500', fg, 6.4) +                              // arm to the handlebar
      st('M64,51H42L58.500,72', fg, 8) +                                        // thigh and lower leg
      st('M69,49L78,56.500', fg, 7),                                            // seat / tail
  };
}
/** Moped, facing left, no rider: the Dutch "bromfiets" symbol (C13, C15, C9, E3, G12a). */
export function moped(fg) {
  const w = 4.7;
  return {
    w: 100, h: 60.5, svg:
      ring(16.5, 44, 14, fg, w) + ring(83.5, 44, 14, fg, w) +
      st('M16.500,44L32.500,8.5Q34,5 38,5H44', fg, w) +                               // fork and handlebar
      fl('M35.500,13.5H46Q50.5,13.500 52.500,18L56.500,27.500Q51,32.500 43,31Q38,24 35.500,13.5Z', fg) +   // tank
      st('M41.500,24Q45,44 57,44H83.500', fg, w) +                                     // frame to the rear hub
      fl('M60.500,12.5H97.500Q99.500,12.500 99.500,14.500V17.500Q99.500,19.500 97.500,19.500H68Q65.500,19.500 64,18Z', fg), // saddle and carrier
  };
}
/** Bicycle, facing left (C14, C15, C9, E3, G11, G12a). `sw` = line width. */
export function bicycle(fg, sw = 3.5) {
  return {
    w: 100, h: 62, svg:
      ring(17.5, 44.5, 15.7, fg, sw) + ring(82.5, 44.5, 15.7, fg, sw) +
      st('M17.500,44.5L32,8H26.500M32,8H38.500', fg, sw) +                       // fork, handlebar
      st('M28.700,16.5H66.500L82.500,44.5H52L29.500,18.500M52,44.500L68.500,10', fg, sw) +   // frame
      st('M62,9.800H76', fg, sw + 1.2),                                        // saddle
  };
}

// ---- people --------------------------------------------------------------------------------

/** Walking pedestrian (C16). */
export function pedestrian(fg) {
  return {
    w: 56, h: 100, svg:
      circle(31, 7.8, 7.8, fg) +
      fl('M25,18H37.500Q43,18 42.600,23.500L39,53.500H24L19.600,23.500Q19.200,18 25,18Z', fg) +
      st('M22.500,21.500L2.800,46', fg, 4.6) + st('M40,21.500L47.500,47.500', fg, 4.6) +
      fl('M23.500,50H33.500L13.800,98.5Q13,100 11.500,99.500L9,98.500Q7.500,97.800 8,96.200Z', fg) +
      fl('M29.500,50H39.500L53.800,94.500Q54.300,96.200 52.800,96.800L50.300,97.800Q48.800,98.400 48.200,96.800Z', fg),
  };
}

/** Adult holding a child's hand (G7 footpath). */
export function adultChild(fg) {
  return {
    w: 100, h: 134, svg:
      // adult
      circle(26, 9.6, 9.6, fg) +
      fl('M17.500,22.5H34.500Q41.500,22.500 41,29.500L36.500,76H16L11,29.500Q10.500,22.500 17.500,22.500Z', fg) +
      st('M13.500,27.5L3,65', fg, 5) + st('M39,27.500L60.500,68.5', fg, 5) +
      fl('M16,72H27L13.500,132Q13,134 11,134H7.500Q5.5,134 5.800,132Z', fg) +
      fl('M25.500,72H36.500L48.500,132Q48.800,134 46.800,134H43.300Q41.300,134 40.800,132Z', fg) +
      // child
      circle(79.5, 63, 7.6, fg) +
      fl('M73.500,73H86Q90.500,73 90,77.500L86.500,102H73.500L70,77.500Q69.500,73 73.500,73Z', fg) +
      st('M72,76.500L60.500,68.5', fg, 4.4) + st('M88,76.500L97.500,91', fg, 4.4) +
      fl('M73.500,99H81L72,129.500Q71.500,131 70,131H67.500Q65.800,131 66.200,129.300Z', fg) +
      fl('M79.500,99H87L97,127Q97.500,128.500 96,129L93.500,129.800Q92,130.200 91.300,128.800Z', fg),
  };
}

/** Horse with rider, walking to the left (G9 bridle path). */
export function horseRider(fg) {
  const horse = roundedPoly([
    [1.8, 20], [2.6, 16], [5.8, 18.4],                                   // forehead top, ear
    [9.5, 18], [24, 20.5], [41, 30.5],                                   // crest of the neck, withers
    [56, 34.6], [77, 34], [86, 35.6],                                    // back, croup, tail root
    [94.6, 43], [99.6, 58.5], [94.6, 59.6], [90.6, 47], [86, 43.4],      // tail
    [86.6, 53],                                                          // buttock
    [87.2, 72.5], [91.8, 86.6], [90.4, 90.2], [87, 89.8], [82.6, 74.6], [75, 63.6],     // hind leg, stretched back
    [71.4, 74.6], [64.8, 91.4], [59.8, 91.6], [59.4, 88.6], [66, 74.2], [61.5, 62],   // hind leg, stepping forward
    [47, 64], [37.6, 61.2],                                              // belly
    [37.4, 77.5], [38.8, 90.8], [33.4, 91.4], [32.6, 79], [27.2, 62.6],  // front leg, standing
    [14, 70.4], [8.4, 89.6], [4.4, 89.3], [3.8, 85.5], [8.6, 67.6],      // front leg, stepping forward
    [18.6, 53.5], [15.8, 37.4],                                          // chest, throat
    [12.4, 34.6], [6.6, 41.6], [2.6, 42.6], [0.3, 38.6], [1, 27.5],      // jaw, chin, muzzle, forehead
  ], [1, 0.4, 0.8, 3, 9, 6, 10, 7, 4, 7, 1, 1.5, 5, 2, 5, 3, 1.5, 0.8, 0.8, 3, 3, 3, 0.8, 0.8, 1, 3, 4, 10, 3, 2, 0.8, 0.8, 2, 2, 3, 0.8, 0.8, 1, 3, 5, 4, 2, 2.5, 1.6, 1.6, 4]);
  return {
    w: 100, h: 92, svg: fl(horse, fg) +
      circle(47.2, 5.2, 5.2, fg) +
      fl('M44.500,12.5H50.200Q54.400,12.500 54.600,16.500L55.500,35H43.800L42.300,16.500Q42,12.500 44.500,12.500Z', fg) +
      st('M45.500,17.500L34,26.500', fg, 3.8),
  };
}

/** Running child with a ball (G5 home zone). */
export function childBall(fg) {
  return {
    w: 60, h: 72, svg:
      circle(33, 7, 7, fg) +
      fl('M27.500,16.5H38Q42,16.500 41.500,20.500L39,40H28L24.500,20.500Q24,16.500 27.500,16.500Z', fg) +
      st('M26.500,20L14,33.500', fg, 4) + st('M39.500,20L53,30', fg, 4) +
      st('M30.500,39L27.500,69', fg, 5) + st('M36.500,39L45,53L57.500,56.500', fg, 5) +
      circle(7.5, 64.5, 7.5, fg),
  };
}

/** House: gable roof, window and door (G5 home zone). */
export function house(fg) {
  return {
    w: 100, h: 96, svg: ev(
      'M46,1.500Q48.500,-0.5 51,1.500L98.500,41Q100.500,43 98.500,45.500Q96.500,47.500 94.500,46L92,44V96H8V44L5.5,46Q3.5,47.500 1.500,45.500Q-0.5,43 1.500,41Z' +
      'M21,52H56V80H21ZM66,52H80V96H66Z', fg) + fl('M14,12H25V22L14,31.500Z', fg),
  };
}

/** International wheelchair symbol, facing right (E6). */
export function wheelchair(fg) {
  return {
    w: 84, h: 100, svg:
      circle(30, 8.5, 8.5, fg) +
      st('M30,22V56H56L70,88H80', fg, 7.4) +
      st('M30,37H54', fg, 6.4) +
      st('M19.500,45A27,27 0 1 0 62.500,84', fg, 6.4),
  };
}

/** Person pushing a sack truck with a box (E7 loading and unloading). */
export function handTruck(fg) {
  return {
    w: 100, h: 100, svg:
      circle(66, 13, 10, fg) +
      st('M68,29L74,62L62,96M74,62L88,96', fg, 9) +                 // body and legs
      st('M66,36L42,56', fg, 7.5) +                                 // arm
      st('M46,48L22,92H2', fg, 6) +                                 // sack truck
      fl('M4,62H26L30,84H8Z', fg) + circle(24, 92, 8, fg),
  };
}

/** Small parking-disc symbol (E10): blue card with a white dial. */
export function parkingDisc(blue, white) {
  return {
    w: 60, h: 80, svg:
      `<rect x="0" y="0" width="60" height="80" rx="6" fill="${blue}"/>` +
      `<path d="M10,44A20,20 0 0 1 50,44Z" fill="${white}"/>` +
      `<path d="M30,44L30,29" stroke="${blue}" stroke-width="4" stroke-linecap="round"/>` +
      `<rect x="12" y="54" width="36" height="12" rx="2" fill="${white}"/>`,
  };
}
