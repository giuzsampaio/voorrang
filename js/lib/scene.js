/* Voorrang — top-down junction diagrams (SPEC.md §3.6).
 *
 * renderScene(spec, opts) -> SVGSVGElement      draw a scene
 * setActorState(svg, id, state)                 '' | 'selected' | 'correct' | 'wrong'
 * setActorBadge(svg, id, text)                  small order badge ('' removes it)
 * playSequence(svg, ids, opts) -> Promise       drive the listed actors along their routes
 * resetScene(svg)                               put everyone back
 * validateScene(spec) -> string[]               human-readable problems ([] = fine); works in Node
 *
 * North is up, traffic drives on the RIGHT. No dependencies, no network, one ES module.
 *
 * Geometry convention used everywhere below: every arm has a local frame (u, v).
 *   u = distance from the centre of the junction, measured outwards along the arm
 *   v = sideways offset, POSITIVE = to the right of a driver who approaches the junction
 * so the approach lane is always v > 0 and the lane that leaves the junction is v < 0.
 */

const NS = 'http://www.w3.org/2000/svg';
const VB = 400;
const C = 200;

const ARM_IDS = ['N', 'E', 'S', 'W'];
const KIND_IDS = ['car', 'van', 'truck', 'bus', 'tram', 'motorcycle', 'moped', 'bicycle', 'pedestrian',
  'tractor', 'horse', 'ambulance', 'police', 'fire'];
const SURFACE_IDS = ['paved', 'unpaved', 'exit', 'erf', 'cyclepath'];
const LIGHT_IDS = ['red', 'amber', 'green', 'flashing-amber', 'off'];
const SIGN_RE = /^(?:[A-L]\d{1,2}[a-z]?(?:-[A-Za-z0-9.]+)?|OB[A-Za-z0-9-]+)$/;

// outward unit vector of each arm, and the unit vector to the right of an approaching driver
const DIR = {
  N: { out: [0, -1], right: [-1, 0] },
  E: { out: [1, 0], right: [0, -1] },
  S: { out: [0, 1], right: [1, 0] },
  W: { out: [-1, 0], right: [0, 1] },
};
// angle of each arm around the centre; anticlockwise (as seen on screen) = increasing phi
const PHI = { S: 0, E: 90, N: 180, W: 270 };
const ARM_NAME = { N: 'north', E: 'east', S: 'south', W: 'west' };

// half width, lane centre and "near the right edge" offset per surface
const SURF = {
  paved: { hw: 34, lane: 17, edge: 27.5 },
  unpaved: { hw: 29, lane: 14.5, edge: 21 },
  exit: { hw: 20, lane: 10, edge: 13 },
  erf: { hw: 29, lane: 14.5, edge: 21 },
  cyclepath: { hw: 11, lane: 5.5, edge: 5.5 },
};
const SW = 11;        // pavement (sidewalk) width
const KERB = 2.5;     // kerb width
const RO = 86;        // roundabout: outer radius of the ring carriageway
const RI = 48;        // roundabout: radius of the central island
const RING_R = 66;    // driving line on the ring
const RING_EDGE_R = 80.5; // cyclists and mopeds keep to the outside of the ring

const KIND = {
  car: { len: 36, wid: 18, name: 'car' },
  van: { len: 42, wid: 19, name: 'van' },
  truck: { len: 68, wid: 21, name: 'lorry' },
  bus: { len: 72, wid: 21, name: 'bus' },
  tram: { len: 102, wid: 19, name: 'tram' },
  motorcycle: { len: 30, wid: 13, scale: 1.25, name: 'motorcycle' },
  moped: { len: 26, wid: 11, scale: 1.3, narrow: true, name: 'moped' },
  bicycle: { len: 27, wid: 13, scale: 1.35, narrow: true, name: 'cyclist' },
  pedestrian: { len: 17, wid: 17, scale: 1.3, name: 'pedestrian' },
  tractor: { len: 34, wid: 22, name: 'tractor' },
  horse: { len: 36, wid: 13, scale: 1.2, name: 'horse rider' },
  ambulance: { len: 44, wid: 19, name: 'ambulance' },
  police: { len: 36, wid: 18, name: 'police car' },
  fire: { len: 62, wid: 21, name: 'fire engine' },
};

const BRAND = '#F26B21';
// calm, colour-blind-friendly actor colours (they differ in lightness as well as hue)
const PALETTE = ['#2E6BD6', '#B4458F', '#12897B', '#6E56CF', '#C99A1E'];
const INK = '#18202B';
const GLASS = '#1F2B3A';
const COL = {
  ground: '#CFE4C3', sidewalk: '#DEDAD0', joint: '#8F8A80', kerb: '#AAA69D', asphalt: '#666C77',
  mark: '#FFFFFF', sand: '#DCC391', sandDark: '#B79B66', brick: '#B9654B', brickJoint: '#7F3E2B',
  cycle: '#C2553F', drive: '#B9B0A2', driveJoint: '#8B8376', hedge: '#4E8F4A', hedgeDark: '#3C7A3B',
  concrete: '#D8D4CA',
};

// ------------------------------------------------------------------------------------------
// small maths helpers
// ------------------------------------------------------------------------------------------
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const neg = (a) => [-a[0], -a[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const rad = (d) => d * Math.PI / 180;
const hdg = (d) => Math.atan2(d[0], -d[1]) * 180 / Math.PI;      // 0 = north, clockwise
const vecOf = (deg) => [Math.sin(rad(deg)), -Math.cos(rad(deg))]; // inverse of hdg
const f = (x) => String(Math.round(x * 100) / 100);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const loc = (arm, u, v) => {
  const d = DIR[arm];
  return [C + d.out[0] * u + d.right[0] * v, C + d.out[1] * u + d.right[1] * v];
};
const ringPt = (phi, r) => [C + r * Math.sin(rad(phi)), C + r * Math.cos(rad(phi))];
const ringTan = (phi) => [Math.cos(rad(phi)), -Math.sin(rad(phi))];
const isVert = (arm) => arm === 'N' || arm === 'S';

function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function bez(p0, p1, p2, p3, n = 18) { // points after p0, up to and including p3
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n, m = 1 - t;
    out.push([
      m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0],
      m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

function makePath(raw) {
  const pts = [raw[0]];
  for (let i = 1; i < raw.length; i++) if (dist(raw[i], pts[pts.length - 1]) > 0.01) pts.push(raw[i]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i], pts[i - 1]));
  const len = cum[cum.length - 1];
  const at = (s) => {
    const n = pts.length;
    if (n < 2) return pts[0];
    if (s <= 0) return add(pts[0], mul(unit(sub(pts[1], pts[0])), s));
    if (s >= len) return add(pts[n - 1], mul(unit(sub(pts[n - 1], pts[n - 2])), s - len));
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
    const t = (s - cum[lo]) / (cum[hi] - cum[lo]);
    return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
  };
  const slice = (a, b) => {
    const out = [at(a)];
    for (let i = 0; i < pts.length; i++) if (cum[i] > a + 0.01 && cum[i] < b - 0.01) out.push(pts[i]);
    out.push(at(b));
    return out;
  };
  const sOf = (p) => { // distance along the path of the vertex closest to p
    let best = 0, bd = Infinity;
    for (let i = 0; i < pts.length; i++) { const d = dist(pts[i], p); if (d < bd) { bd = d; best = i; } }
    return cum[best];
  };
  return { pts, cum, len, at, slice, sOf, s0: 0, sEnd: len };
}

// oriented rectangle -> polygon; (x, y) centre, heading in degrees, half length / half width
function obb(x, y, deg, hl, hw) {
  const h = vecOf(deg), r = [-h[1], h[0]];
  return [
    [x + h[0] * hl + r[0] * hw, y + h[1] * hl + r[1] * hw],
    [x + h[0] * hl - r[0] * hw, y + h[1] * hl - r[1] * hw],
    [x - h[0] * hl - r[0] * hw, y - h[1] * hl - r[1] * hw],
    [x - h[0] * hl + r[0] * hw, y - h[1] * hl + r[1] * hw],
  ];
}
const boxPoly = (b) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
function polysOverlap(P, Q) { // separating axis test for convex polygons
  for (const poly of [P, Q]) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const nx = b[1] - a[1], ny = a[0] - b[0];
      let minP = Infinity, maxP = -Infinity, minQ = Infinity, maxQ = -Infinity;
      for (const p of P) { const d = p[0] * nx + p[1] * ny; if (d < minP) minP = d; if (d > maxP) maxP = d; }
      for (const p of Q) { const d = p[0] * nx + p[1] * ny; if (d < minQ) minQ = d; if (d > maxQ) maxQ = d; }
      if (maxP <= minQ + 1e-6 || maxQ <= minP + 1e-6) return false;
    }
  }
  return true;
}

// ------------------------------------------------------------------------------------------
// model: everything about a scene that can be worked out without a DOM
// ------------------------------------------------------------------------------------------
function buildModel(spec) {
  const s = spec && typeof spec === 'object' ? spec : {};
  const round = s.center === 'roundabout';
  const m = { round, arms: {}, armList: [], actors: [], signs: [], lights: [], notes: [],
    alt: typeof s.alt === 'string' ? s.alt : '' };

  const rawArms = s.arms && typeof s.arms === 'object' ? s.arms : {};
  for (const id of ARM_IDS) {
    if (!Object.prototype.hasOwnProperty.call(rawArms, id)) continue;
    const a = rawArms[id] && typeof rawArms[id] === 'object' ? rawArms[id] : {};
    const surface = SURF[a.surface] ? a.surface : 'paved';
    const arm = {
      id, surface, hw: SURF[surface].hw, lane: SURF[surface].lane, edge: SURF[surface].edge,
      signs: Array.isArray(a.signs) ? a.signs.filter((c) => typeof c === 'string' && c).slice(0, 2) : [],
      teeth: a.sharkTeeth === true, stop: a.stopLine === true, zebra: a.zebra === true,
      light: LIGHT_IDS.includes(a.light) ? a.light : null,
      priority: a.priority === true,
      oneWay: a.oneWay === 'in' || a.oneWay === 'out' ? a.oneWay : null,
    };
    m.arms[id] = arm;
    m.armList.push(arm);
  }
  const vert = m.armList.filter((a) => isVert(a.id));
  const horiz = m.armList.filter((a) => !isVert(a.id));
  m.hx = vert.length ? Math.max(...vert.map((a) => a.hw)) : 34;   // half width of the junction box (x)
  m.hy = horiz.length ? Math.max(...horiz.map((a) => a.hw)) : 34; // half height of the junction box (y)

  // ---- actors -------------------------------------------------------------------------
  const rawActors = Array.isArray(s.actors) ? s.actors : [];
  let ci = 0;
  for (const raw of rawActors) {
    if (!raw || typeof raw !== 'object') continue;
    const kind = KIND[raw.kind] ? raw.kind : 'car';
    const k = KIND[kind];
    const a = { id: String(raw.id === undefined || raw.id === null ? '?' : raw.id), kind, raw,
      you: raw.you === true, hl: k.len / 2, hw: k.wid / 2, narrow: !!k.narrow,
      signals: raw.signals === true && ['ambulance', 'police', 'fire'].includes(kind) };
    a.color = a.you ? BRAND : PALETTE[ci++ % PALETTE.length];
    if (kind === 'pedestrian') {
      if (!m.arms[raw.cross]) continue;
      a.type = 'ped';
      a.cross = raw.cross;
      const ok = DIR[raw.walk] && isVert(raw.walk) !== isVert(raw.cross);
      a.walk = ok ? raw.walk : (isVert(raw.cross) ? 'E' : 'N');
    } else if (raw.onRoundabout === true && round && m.arms[raw.at]) {
      a.type = 'ring';
      a.at = raw.at;
      a.to = m.arms[raw.to] ? raw.to : null;
    } else {
      if (!m.arms[raw.from]) continue;
      a.type = 'arm';
      a.from = raw.from;
      a.to = m.arms[raw.to] && (round || raw.to !== raw.from) ? raw.to : null;
    }
    m.actors.push(a);
  }

  // ---- where things sit along each arm ----------------------------------------------------
  for (const arm of m.armList) {
    arm.eu = round ? RO : (isVert(arm.id) ? m.hy : m.hx);        // where the arm meets the junction
    arm.cross = arm.zebra || (arm.surface !== 'exit' && m.actors.some((a) => a.type === 'ped' && a.cross === arm.id));
    let cur = arm.eu + (arm.surface === 'exit' ? KERB + SW + 2 : arm.surface === 'erf' ? 13 : 3);
    if (arm.teeth) { arm.teethU = cur; cur += 12; }
    const bar = arm.stop ? 6.5 : arm.light ? 3.5 : 0;
    if (bar && !arm.cross) { arm.barU = [cur, cur + bar]; cur += bar + 3; }
    if (arm.cross) {
      const z0 = Math.max(cur + 3, arm.eu + 12);
      arm.zebraU = [z0, z0 + 22];
      cur = z0 + 25;
      if (bar) { arm.barU = [cur + 1, cur + 1 + bar]; cur += bar + 4; }
    }
    arm.frontU = Math.max(cur + 3, arm.eu + 10);                 // front bumper of the first vehicle
  }

  // vehicles waiting on an arm: a queue in the lane, cyclists and mopeds beside it on the right
  for (const arm of m.armList) {
    const list = m.actors.filter((a) => a.type === 'arm' && a.from === arm.id);
    const wide = list.filter((a) => !a.narrow), nar = list.filter((a) => a.narrow);
    const beside = arm.surface === 'paved' && wide.length > 0 && nar.length > 0;
    const queues = beside ? [[wide, arm.lane - 5.5], [nar, arm.hw - 5]] : [[list, null]];
    for (const [q, vFix] of queues) {
      let acc = 0;
      for (const a of q) {
        a.u = arm.frontU + acc + a.hl + (a.kind === 'tram' ? 4 : 0);
        a.v = vFix !== null ? vFix : (a.narrow ? arm.edge : arm.lane);
        acc += a.hl * 2 + 7;
        if (a.u + a.hl > 203) m.notes.push(`Actor ${a.id} does not fit on arm ${arm.id} (too many or too long vehicles in the queue).`);
      }
    }
  }
  // vehicles already on the roundabout
  if (round) {
    for (const arm of m.armList) {
      const list = m.actors.filter((a) => a.type === 'ring' && a.at === arm.id);
      const groups = [list.filter((a) => !a.narrow), list.filter((a) => a.narrow)];
      for (const g of groups) {
        let frontOff = null;
        for (const a of g) {
          a.r = a.narrow ? RING_EDGE_R : RING_R;
          const half = (a.hl / a.r) * 180 / Math.PI;
          if (frontOff === null) frontOff = a.to === a.at ? 36 : 6;
          a.phi = PHI[arm.id] - frontOff - half;
          frontOff += 2 * half + (7 / a.r) * 180 / Math.PI;
        }
        if (g.length > 2) m.notes.push(`More than two vehicles circulating at arm ${arm.id}: they will not fit.`);
      }
    }
  }
  // pedestrians at the kerb
  for (const arm of m.armList) {
    const peds = m.actors.filter((a) => a.type === 'ped' && a.cross === arm.id);
    peds.forEach((a, j) => {
      // without a zebra, the pedestrian at an exit stays on the pavement that runs across its mouth
      const mid = arm.zebraU ? (arm.zebraU[0] + arm.zebraU[1]) / 2 : arm.eu + KERB + SW * 0.7;
      const uz = mid + (j - (peds.length - 1) / 2) * 11;
      const w = DIR[a.walk].out;
      const side = arm.hw + (arm.surface === 'paved' ? 8.5 : 7.5);
      a.start = add(loc(arm.id, uz, 0), mul(w, -side));
      a.end = add(loc(arm.id, uz, 0), mul(w, side));
    });
  }

  // ---- routes ---------------------------------------------------------------------------
  const arrows = {};
  for (const a of m.actors) {
    a.path = a.type === 'ped' ? pedPath(a) : a.type === 'ring' ? ringPath(m, a) : (round ? armPathRound(m, a) : armPathPlain(m, a));
    a.glyph = glyphFor(a, indicatorFor(m, a));
    a.pose0 = poseAt(a, a.path.s0);
    a.moves = a.path.sEnd > a.path.s0 + 1;
    if (a.moves) {
      a.rs0 = a.path.s0 + a.hl + 3;
      if (a.type === 'ped') a.rs1 = a.path.len - 7;
      else { const n = arrows[a.to] = (arrows[a.to] || 0) + 1; a.rs1 = a.path.sMouth + 16 + n * 9; }
      if (a.rs1 < a.rs0 + 8) a.rs1 = a.rs0 + 8;
    }
  }

  // ---- signs and traffic lights (always at the right-hand side of the approach) ---------------
  for (const arm of m.armList) {
    const vertArm = isVert(arm.id);
    if (arm.light) {
      const bu = arm.barU ? (arm.barU[0] + arm.barU[1]) / 2 : arm.frontU - 5;
      const p = loc(arm.id, bu + (vertArm ? 15 : 7), arm.hw + (vertArm ? 9 : 16.5));
      m.lights.push({ arm: arm.id, aspect: arm.light, x: p[0], y: p[1], box: [p[0] - 6.5, p[1] - 14, p[0] + 6.5, p[1] + 20] });
    }
    // one post per arm; a second sign or a sub-plate hangs under the first, as on a Dutch street
    const [code, sub] = arm.signs;
    if (!code) continue;
    const drop = !sub ? 0 : sub.startsWith('OB') ? 13 : 17; // half the distance between the two faces
    let u = arm.eu + (round ? 48 : 50);
    const v = arm.hw + (arm.surface === 'paved' ? 44 : 40);
    let p, box;
    for (let tries = 0; tries < 12; tries++) {
      p = loc(arm.id, u, v);
      box = [p[0] - 18, p[1] - 18 - drop, p[0] + 18, p[1] + 26 + drop];
      const poly = boxPoly(box);
      if (![...m.lights, ...m.signs].some((o) => polysOverlap(poly, boxPoly(o.box)))) break;
      u += 5;
    }
    m.signs.push({ arm: arm.id, code, sub, drop, x: p[0], y: p[1], box });
  }

  placeLabels(m);
  checkOverlaps(m);
  m.view = viewFor(m);
  return m;
}

// Zoom in as far as the content allows (square, always centred on the junction), so that
// vehicles, signs and labels are as large as possible on a phone.
function viewFor(m) {
  let h = m.round ? 158 : 146;
  const see = (x, y, pad = 0) => { h = Math.max(h, Math.abs(x - C) + pad, Math.abs(y - C) + pad); };
  for (const a of m.actors) {
    for (const poly of a.polys) for (const p of poly) see(p[0], p[1], 9);
    see(a.tag.x - a.tag.lw, a.tag.y - a.tag.lh, 11);
    see(a.tag.x + a.tag.lw, a.tag.y + a.tag.lh, 11);
    if (a.moves) { const t = a.path.at(a.rs1 + 8); see(t[0], t[1], 8); }
  }
  for (const o of [...m.signs, ...m.lights]) { see(o.box[0], o.box[1], 5); see(o.box[2], o.box[3], 5); }
  h = Math.min(C, Math.ceil(h));
  return { x: C - h, y: C - h, size: 2 * h, lo: C - h, hi: C + h };
}

function indicatorFor(m, a) {
  const raw = a.raw.indicator;
  if (a.type === 'ped' || raw === 'none') return 0;
  if (raw === 'left') return -1;
  if (raw === 'right') return 1;
  if (!a.to) return 0;
  if (a.type === 'ring') return a.to === a.at ? 1 : 0;      // signals right only when about to leave
  const rel = (PHI[a.to] - PHI[a.from] + 360) % 360;
  if (rel === 90) return 1;
  if (rel === 270 || rel === 0) return -1;
  return 0;
}

function pedPath(a) {
  const p = makePath([a.start, a.end]);
  p.s0 = 0; p.sEnd = p.len; p.sMouth = p.len;
  return p;
}

function staticPath(pos, dirv) { // an actor that has no valid route still needs a pose
  const p = makePath([sub(pos, mul(dirv, 80)), pos, add(pos, mul(dirv, 80))]);
  p.s0 = 80; p.sEnd = 80; p.sMouth = 80;
  return p;
}

function armPathPlain(m, a) {
  const A = m.arms[a.from], B = a.to ? m.arms[a.to] : null;
  const din = neg(DIR[A.id].out);
  const here = loc(A.id, a.u, a.v);
  const rel = B ? (PHI[B.id] - PHI[A.id] + 360) % 360 : 0;
  if (!B || rel === 0) return staticPath(here, din);
  const vx = a.narrow ? B.edge : B.lane;
  const ext = a.kind === 'tram' && rel === 90 ? 14 : 0;       // rails need a gentler right-hand curve
  const start = loc(A.id, 300, a.v);
  const pA = loc(A.id, A.eu + ext, a.v), pB = loc(B.id, B.eu + ext, -vx), dout = DIR[B.id].out;
  let mid;
  if (rel === 180) {                                          // straight on
    const d = dist(pA, pB) * 0.4;
    mid = bez(pA, add(pA, mul(din, d)), sub(pB, mul(dout, d)), pB, 14);
  } else {                                                    // 90 = right (tight), 270 = left (wide)
    const t = dot(sub(pB, pA), din), s = dot(sub(pB, pA), dout);
    const k = rel === 90 ? 0.5523 : 0.33;
    mid = bez(pA, add(pA, mul(din, k * t)), sub(pB, mul(dout, k * s)), pB, 24);
  }
  const p = makePath([start, pA, ...mid, loc(B.id, 200 + a.hl + 30, -vx)]);
  p.s0 = 300 - a.u;
  p.sMouth = p.sOf(pB);
  p.sEnd = p.len;
  return p;
}

function armPathRound(m, a) {
  const A = m.arms[a.from], B = a.to ? m.arms[a.to] : null;
  const din = neg(DIR[A.id].out);
  if (!B) return staticPath(loc(A.id, a.u, a.v), din);
  const rr = a.narrow ? RING_EDGE_R : RING_R;
  const vx = a.narrow ? B.edge : B.lane;
  const dout = DIR[B.id].out;
  const start = loc(A.id, 300, a.v), pA = loc(A.id, RO + 8, a.v);
  const phiA = PHI[A.id] + 36;
  let phiB = PHI[B.id] - 36;
  while (phiB < phiA) phiB += 360;
  const q0 = ringPt(phiA, rr), q1 = ringPt(phiB, rr), pB = loc(B.id, RO + 8, -vx);
  let h = dist(pA, q0) * 0.42;
  const entry = bez(pA, add(pA, mul(din, h)), sub(q0, mul(ringTan(phiA), h)), q0, 14);
  const arc = [];
  for (let ph = phiA + 3; ph < phiB - 0.5; ph += 3) arc.push(ringPt(ph, rr));
  h = dist(q1, pB) * 0.42;
  const exit = bez(q1, add(q1, mul(ringTan(phiB), h)), sub(pB, mul(dout, h)), pB, 14);
  const p = makePath([start, pA, ...entry, ...arc, q1, ...exit, loc(B.id, 200 + a.hl + 30, -vx)]);
  p.s0 = 300 - a.u;
  p.sMouth = p.sOf(pB);
  p.sEnd = p.len;
  return p;
}

function ringPath(m, a) {
  const B = a.to ? m.arms[a.to] : null;
  const rr = a.r, pts = [];
  for (let i = 0; i <= 24; i++) pts.push(ringPt(a.phi - 84 + 3.5 * i, rr));  // the ring behind the vehicle
  const n0 = pts.length - 1;
  if (!B) {
    for (let i = 1; i <= 12; i++) pts.push(ringPt(a.phi + 3.5 * i, rr));
    const p = makePath(pts);
    p.s0 = p.cum[n0]; p.sEnd = p.s0; p.sMouth = p.s0;
    return p;
  }
  let phiB = PHI[B.id] - 36;
  while (phiB < a.phi + 2) phiB += 360;
  for (let ph = a.phi + 3; ph < phiB - 0.5; ph += 3) pts.push(ringPt(ph, rr));
  const vx = a.narrow ? B.edge : B.lane;
  const q1 = ringPt(phiB, rr), pB = loc(B.id, RO + 8, -vx), dout = DIR[B.id].out;
  const h = dist(q1, pB) * 0.42;
  pts.push(q1, ...bez(q1, add(q1, mul(ringTan(phiB), h)), sub(pB, mul(dout, h)), pB, 14), loc(B.id, 200 + a.hl + 30, -vx));
  const p = makePath(pts);
  p.s0 = p.cum[n0];
  p.sMouth = p.sOf(pB);
  p.sEnd = p.len;
  return p;
}

// pose of every body segment when the actor's centre is at distance s along its path
function poseAt(a, s) {
  const segs = [];
  let cx = 0, cy = 0;
  for (const sg of a.glyph.segs) {
    const sc = s + sg.off, k = Math.max(1.5, sg.hl * 0.62);
    const pA = a.path.at(sc + k), pB = a.path.at(sc - k);
    const x = (pA[0] + pB[0]) / 2, y = (pA[1] + pB[1]) / 2;
    segs.push({ x, y, ang: hdg(sub(pA, pB)) });
    cx += x; cy += y;
  }
  const mid = segs[(segs.length - 1) >> 1];
  return { segs, c: [cx / segs.length, cy / segs.length], ang: mid.ang };
}

// ---- labels: find a free spot next to every actor --------------------------------------------
function placeLabels(m) {
  const hard = [], semi = [], soft = [], routePts = [];
  for (const a of m.actors) {
    a.polys = a.pose0.segs.map((p, j) => obb(p.x, p.y, p.ang, a.glyph.segs[j].hl + 0.5, a.glyph.segs[j].hw + 0.5));
    for (const poly of a.polys) hard.push({ poly, owner: a });
    if (a.moves) for (let s = a.rs0; s <= a.rs1 + 6; s += 3) routePts.push(a.path.at(s));
  }
  for (const o of [...m.signs, ...m.lights]) hard.push({ poly: boxPoly(o.box) });
  for (const arm of m.armList) {
    const full = arm.oneWay === 'in';
    const v0 = full ? -arm.hw : 0;
    const rectOf = (u0, u1, va, vb) => { const p = loc(arm.id, u0, va), q = loc(arm.id, u1, vb); return boxPoly([Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]); };
    if (arm.teeth) semi.push(rectOf(arm.teethU, arm.teethU + 9, v0, arm.hw));
    if (arm.barU) semi.push(rectOf(arm.barU[0], arm.barU[1], v0, arm.hw));
    if (arm.zebra) soft.push(rectOf(arm.zebraU[0], arm.zebraU[1], -arm.hw, arm.hw));
  }
  const order = [...m.actors].sort((p, q) => (q.you ? 1 : 0) - (p.you ? 1 : 0));
  for (const a of order) {
    const lw = a.you ? 25 : 11.5, lh = 11.5;
    const c = a.pose0.c, h = vecOf(a.pose0.ang), r = [-h[1], h[0]];
    let prefs;
    if (a.type === 'ring') { const inw = unit(sub([C, C], c)); prefs = [inw, neg(inw), neg(h)]; }
    else if (a.type === 'ped') prefs = [neg(h), r, neg(r)];
    else if (a.you && isVert(a.from)) prefs = [neg(h), r, neg(r)];
    else prefs = [r, neg(r), neg(h)];
    const cost = (x, y) => {
      const box = [x - lw - 1.5, y - lh - 1.5, x + lw + 1.5, y + lh + 1.5];
      let k = 0;
      if (box[0] < 3 || box[1] < 3 || box[2] > VB - 3 || box[3] > VB - 3) k += 900;
      const poly = boxPoly(box);
      for (const o of hard) if (polysOverlap(poly, o.poly)) k += 1000;
      for (const o of semi) if (polysOverlap(poly, o)) k += 150;
      for (const o of soft) if (polysOverlap(poly, o)) k += 10;
      let hits = 0;
      for (const p of routePts) if (p[0] > box[0] && p[0] < box[2] && p[1] > box[1] && p[1] < box[3]) hits++;
      return k + Math.min(hits, 6) * 14;
    };
    let best = null;
    const consider = (d, extra, bias) => {
      const sa = a.hl * Math.abs(dot(d, h)) + a.hw * Math.abs(dot(d, r));
      const sl = a.you ? lw * Math.abs(d[0]) + lh * Math.abs(d[1]) : lh;
      const p = add(c, mul(d, sa + sl + 2.5 + extra));
      let pref = Infinity;
      prefs.forEach((pd, i) => {
        const ang = Math.acos(clamp(dot(d, pd), -1, 1)) * 180 / Math.PI;
        pref = Math.min(pref, ang / 22.5 * 1.6 + i * 2.2);
      });
      const k = cost(p[0], p[1]) + pref + extra * 0.45 + bias;
      if (!best || k < best.k) best = { k, x: p[0], y: p[1] };
    };
    for (let i = 0; i < 16; i++) {
      const d = [Math.cos(rad(i * 22.5)), Math.sin(rad(i * 22.5))];
      for (const extra of [0, 5, 10, 17, 26]) consider(d, extra, 0);
    }
    // positions beside a long vehicle, towards its nose or its tail
    if (a.hl > 14) {
      [r, neg(r)].forEach((sd, i) => {
        for (const t of [0.5, -0.5, 0.85, -0.85]) {
          const sl = a.you ? lw * Math.abs(sd[0]) + lh * Math.abs(sd[1]) : lh;
          const p = add(add(c, mul(sd, a.hw + sl + 2.5)), mul(h, t * (a.hl - 8)));
          const base = prefs.findIndex((pd) => dot(pd, sd) > 0.9);
          const k = cost(p[0], p[1]) + (base < 0 ? 6 : base * 2.2) + 0.8 + Math.abs(t);
          if (k < best.k) best = { k, x: p[0], y: p[1] };
        }
      });
    }
    a.tag = { x: best.x, y: best.y, lw, lh, cost: best.k };
    a.tagOff = sub([best.x, best.y], c);
    hard.push({ poly: boxPoly([best.x - lw, best.y - lh, best.x + lw, best.y + lh]), owner: a });
    if (best.k >= 900) m.notes.push(`The picture is too crowded: no free place for the label of actor ${a.id}.`);
  }
}

function checkOverlaps(m) {
  for (let i = 0; i < m.actors.length; i++) {
    for (let j = i + 1; j < m.actors.length; j++) {
      const a = m.actors[i], b = m.actors[j];
      if (a.polys.some((p) => b.polys.some((q) => polysOverlap(p, q)))) m.notes.push(`Actors ${a.id} and ${b.id} overlap in the picture.`);
    }
  }
}

// ------------------------------------------------------------------------------------------
// vehicle glyphs: drawn pointing "up" (north), centre at the origin; +x is the vehicle's right
// ------------------------------------------------------------------------------------------
const body = (d, c, w = 1.1) => `<path d="${d}" fill="${c}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"/>`;
const glass = (d) => `<path d="${d}" fill="${GLASS}"/>`;
const rect = (x, y, w, h, rx, attrs) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${rx}"` : ''} ${attrs}/>`;
const both = (fn) => fn(-1) + fn(1);
const heads = (x, y) => both((s) => rect(s * x - 1.9, y, 3.8, 1.7, 0.85, 'fill="#FFF3B8"'));
const tails = (x, y) => both((s) => rect(s * x - 1.9, y, 3.8, 1.6, 0.8, 'fill="#D92D2A"'));
const mirrors = (x, y) => both((s) => `<path d="M${s * x},${y}l${s * 2.3},0.9v1.9l${-s * 2.3},-0.5z" fill="${INK}"/>`);
const lamp = (x, y, k = 1) => `<g class="vr-blink"><circle cx="${f(x)}" cy="${f(y)}" r="${f(4.6 * k)}" fill="#FFB000" opacity=".45"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(2.1 * k)}" fill="#FFB000" stroke="#7A4B00" stroke-width=".5"/></g>`;
const lamps = (ind, fx, fy, rx, ry, k) => (ind ? lamp(ind * fx, fy, k) + lamp(ind * rx, ry, k) : '');
// roof light bar of an emergency vehicle
function lightBar(y, w, on) {
  const h = w / 2;
  const lens = (x, cls) => `<g${on ? ` class="${cls}"` : ''}>${on ? `<circle cx="${f(x + (h - 1.2) / 2)}" cy="${f(y + 1.6)}" r="6.5" fill="#4DA6FF" opacity=".5"/>` : ''}${rect(x, y + 0.5, h - 1.2, 2.2, 1, `fill="${on ? '#2F8FFF' : '#3B4656'}"`)}</g>`;
  return rect(-h, y, w, 3.2, 1.4, 'fill="#141A22"') + lens(-h + 0.6, 'vr-fa') + lens(0.6, 'vr-fb');
}
// sound waves in front of the bumper: siren on
function siren(hl) {
  const y = -hl;
  const arcs = `M-4,${f(y - 2.6)}Q0,${f(y - 5)} 4,${f(y - 2.6)}M-6.6,${f(y - 5)}Q0,${f(y - 9)} 6.6,${f(y - 5)}M-9.2,${f(y - 7.4)}Q0,${f(y - 13)} 9.2,${f(y - 7.4)}`;
  return `<g class="vr-siren" fill="none" stroke-linecap="round"><path d="${arcs}" stroke="${INK}" stroke-width="3.2" opacity=".55"/><path d="${arcs}" stroke="#fff" stroke-width="1.5"/></g>`;
}

function glyphFor(a, ind) { // small road users are drawn a size up so that they stay recognisable on a phone
  const g = baseGlyph(a, ind), k = KIND[a.kind].scale;
  if (k) g.segs = g.segs.map((sg) => ({ off: sg.off * k, hl: sg.hl * k, hw: sg.hw * k, svg: `<g transform="scale(${k})">${sg.svg}</g>` }));
  return g;
}

function baseGlyph(a, ind) {
  const c = a.color, sig = a.signals;
  const one = (hl, hw, svg) => ({ segs: [{ off: 0, hl, hw, svg }] });
  switch (a.kind) {
    case 'van':
      return one(21, 9.5,
        body('M-9.5,-16Q-9.5,-21 -5,-21L5,-21Q9.5,-21 9.5,-16L9.5,17.5Q9.5,21 6,21L-6,21Q-9.5,21 -9.5,17.5Z', c)
        + glass('M-7.5,-14.4Q0,-17 7.5,-14.4L6.9,-9.8L-6.9,-9.8Z')
        + rect(-7.2, -8.2, 14.4, 27, 2, 'fill="#fff" opacity=".3"')
        + `<path d="M-7.2,0.5H7.2M-7.2,9.5H7.2" stroke="${INK}" stroke-width=".6" opacity=".3"/><path d="M0,19V21" stroke="${INK}" stroke-width=".8"/>`
        + mirrors(9.5, -13.6) + heads(5.8, -20.4) + tails(6.2, 19.2) + lamps(ind, 7.9, -19.4, 7.9, 19.6));
    case 'truck':
      return { segs: [
        { off: 25.5, hl: 8.5, hw: 10, svg:
          rect(-4, 6.5, 8, 5, 0, 'fill="#2B313A"')
          + body('M-10,-4.5Q-10,-8.5 -6,-8.5L6,-8.5Q10,-8.5 10,-4.5L10,7Q10,8.5 8.5,8.5L-8.5,8.5Q-10,8.5 -10,7Z', c)
          + glass('M-8.2,-4.6Q0,-6.8 8.2,-4.6L7.6,-0.6L-7.6,-0.6Z')
          + rect(-6.8, 1, 13.6, 5.6, 1.6, 'fill="#fff" opacity=".25"')
          + mirrors(10, -4.4) + heads(6.4, -8) + lamps(ind, 8.6, -7, 8.6, -7) },
        { off: -9.5, hl: 24.5, hw: 10.5, svg:
          rect(-10.5, -24.5, 21, 49, 1.8, `fill="#ECEEF1" stroke="${INK}" stroke-width="1.1"`)
          + rect(-10, -24, 20, 4.4, 1.2, `fill="${c}"`)
          + `<path d="M-10,-12H10M-10,-2H10M-10,8H10M-10,18H10" stroke="${INK}" stroke-width=".6" opacity=".22"/>`
          + rect(-10, 21.6, 20, 2.4, 1, `fill="${c}" opacity=".85"`)
          + tails(7, 22.2) + lamps(ind, 9, 22.8, 9, 22.8) },
      ] };
    case 'bus':
      return one(36, 10.5,
        body('M-10.5,-30Q-10.5,-36 -5,-36L5,-36Q10.5,-36 10.5,-30L10.5,32Q10.5,36 6.5,36L-6.5,36Q-10.5,36 -10.5,32Z', c)
        + glass('M-8.7,-31.4Q0,-34.4 8.7,-31.4L8.3,-27.4L-8.3,-27.4Z')
        + both((s) => rect(s * 8.2 - 1.1, -25.4, 2.2, 56, 1, `fill="${GLASS}"`))
        + both((s) => [-17, -8.6, -0.2, 8.2, 16.6, 25].map((y) => rect(s * 8.2 - 1.2, y, 2.4, 1.1, 0, `fill="${c}"`)).join(''))
        + rect(-6, -25, 12, 55, 3, 'fill="#fff" opacity=".28"')
        + rect(-3.3, -15, 6.6, 7.4, 1.3, `fill="#fff" opacity=".55" stroke="${INK}" stroke-width=".5"`)
        + rect(-3.3, 9, 6.6, 7.4, 1.3, `fill="#fff" opacity=".55" stroke="${INK}" stroke-width=".5"`)
        + rect(-6.6, 32.4, 13.2, 1.9, 0.9, `fill="${GLASS}"`)
        + mirrors(10.5, -30.6) + heads(6.6, -35.3) + tails(7, 34.3) + lamps(ind, 8.9, -34.2, 8.9, 34.4));
    case 'tram': {
      const side = both((s) => rect(s * 7.3 - 1.1, -11.5, 2.2, 23, 1, `fill="${GLASS}"`));
      const roof = rect(-3.6, -12.5, 7.2, 25, 2.4, 'fill="#FFF8E7" opacity=".8"');
      const nose = (flip) => `<g${flip ? ' transform="rotate(180)"' : ''}>`
        + rect(-7.2, 14, 14.4, 4.4, 0, 'fill="#2B313A"')
        + body('M-9.5,16L-9.5,-8Q-9.5,-16 -3.5,-16L3.5,-16Q9.5,-16 9.5,-8L9.5,16Z', c)
        + (flip ? rect(-6, -14.6, 12, 1.8, 0.9, `fill="${GLASS}"`) : glass('M-6.9,-10.6Q0,-14.4 6.9,-10.6L6.5,-7.4L-6.5,-7.4Z'))
        + both((s) => rect(s * 7.3 - 1.1, -5.2, 2.2, 19.4, 1, `fill="${GLASS}"`))
        + rect(-3.6, -5.4, 7.2, 20, 2.4, 'fill="#FFF8E7" opacity=".8"')
        + (flip ? tails(5.4, -15.4) : heads(5.2, -15.4)) + '</g>';
      return { segs: [
        { off: 35, hl: 16, hw: 9.5, svg: nose(false) + lamps(ind, 8.2, -13.6, 8.2, -13.6) },
        { off: 0, hl: 16, hw: 9.5, svg:
          rect(-7.2, -18.2, 14.4, 36.4, 0, 'fill="#2B313A"')
          + rect(-9.5, -16, 19, 32, 1.6, `fill="${c}" stroke="${INK}" stroke-width="1.1"`) + side + roof
          + `<path d="M-4.6,-3.6H4.6M-4.6,3.6H4.6M-3,-3.6L3,3.6M3,-3.6L-3,3.6" stroke="${INK}" stroke-width="1.1" fill="none" opacity=".75"/>` },
        { off: -35, hl: 16, hw: 9.5, svg: nose(true) + lamps(ind, 8.2, 13.6, 8.2, 13.6) },
      ] };
    }
    case 'motorcycle':
      return one(12, 5,
        rect(-1.8, -12, 3.6, 7.2, 1.7, 'fill="#101317"') + rect(-2.2, 4.8, 4.4, 7.2, 1.9, 'fill="#101317"')
        + body('M-3.2,-6.6Q0,-9.6 3.2,-6.6L3.7,4Q0,8.4 -3.7,4Z', c, 0.9)
        + `<path d="M-5.4,-5.4H5.4" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`
        + `<path d="M-4.2,0.6L-4.9,-5M4.2,0.6L4.9,-5" stroke="#2A2F38" stroke-width="2" stroke-linecap="round"/>`
        + `<ellipse cx="0" cy="1.4" rx="5" ry="3.3" fill="#2A2F38" stroke="${INK}" stroke-width=".8"/>`
        + `<circle cx="0" cy="-0.8" r="3.1" fill="#F4F5F7" stroke="${INK}" stroke-width=".9"/><path d="M-2.3,-2.6Q0,-4.4 2.3,-2.6" stroke="${INK}" stroke-width="1.3" fill="none"/>`
        + rect(-1.1, 11, 2.2, 1.2, 0.5, 'fill="#D92D2A"') + lamps(ind, 4.4, -8.6, 3.6, 9.4, 0.65));
    case 'moped':
      return one(10, 4.5,
        rect(-1.4, -10, 2.8, 5.2, 1.3, 'fill="#101317"') + rect(-1.6, 4.4, 3.2, 5.4, 1.4, 'fill="#101317"')
        + rect(-2.5, -4, 5, 10.6, 2.2, `fill="${c}" stroke="${INK}" stroke-width=".8"`)
        + body('M-3.9,-6.4Q0,-8.4 3.9,-6.4L3.3,-3.6L-3.3,-3.6Z', c, 0.8)
        + `<path d="M-4.6,-5.6H4.6" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>`
        + `<path d="M-3.8,0.8L-4.2,-5.2M3.8,0.8L4.2,-5.2" stroke="#39404B" stroke-width="1.7" stroke-linecap="round"/>`
        + `<ellipse cx="0" cy="1.4" rx="4.5" ry="2.9" fill="#39404B" stroke="${INK}" stroke-width=".7"/>`
        + `<circle cx="0" cy="-0.4" r="2.8" fill="#F4F5F7" stroke="${INK}" stroke-width=".8"/><path d="M-2,-2Q0,-3.6 2,-2" stroke="${INK}" stroke-width="1.1" fill="none"/>`
        + rect(-2, 8.7, 4, 2, 0.4, `fill="#FFD600" stroke="${INK}" stroke-width=".5"`) + lamps(ind, 3.8, -8, 3.2, 8, 0.6));
    case 'bicycle': {
      const arm = (s) => (ind === s
        ? `<path d="M${s * 4.6},0.8L${s * 11},-0.6" stroke="${c}" stroke-width="2.3" stroke-linecap="round"/><path d="M${s * 4.6},0.8L${s * 11},-0.6" stroke="${INK}" stroke-width="3.3" stroke-linecap="round" opacity=".0"/><circle cx="${s * 11.4}" cy="-0.7" r="1.7" fill="#F3C9A2" stroke="${INK}" stroke-width=".6"/>`
        : `<path d="M${s * 4.4},0.6L${s * 4.1},-5" stroke="${c}" stroke-width="1.9" stroke-linecap="round"/>`);
      return one(10, 5,
        both((s) => rect(-1.5, s * 7 - 3.8, 3, 7.6, 1.5, 'fill="#101317" stroke="#fff" stroke-width=".8"'))
        + `<path d="M0,-4V4" stroke="#fff" stroke-width="2.6"/><path d="M0,-4V4" stroke="#101317" stroke-width="1.3"/>`
        + `<path d="M-5,-5.2H5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M-5,-5.2H5" stroke="#101317" stroke-width="1.4" stroke-linecap="round"/>`
        + arm(-1) + arm(1)
        + `<ellipse cx="0" cy="1" rx="5" ry="3" fill="${c}" stroke="${INK}" stroke-width=".8"/>`
        + `<circle cx="0" cy="-0.4" r="2.7" fill="#6A4A2F" stroke="${INK}" stroke-width=".7"/>`);
    }
    case 'pedestrian':
      return one(6.5, 6.5,
        `<ellipse cx="-2.3" cy="-3.9" rx="1.5" ry="2.4" fill="#20252C"/><ellipse cx="2.3" cy="2.9" rx="1.5" ry="2.4" fill="#20252C"/>`
        + `<circle cx="-5.6" cy="1.6" r="1.5" fill="#F3C9A2" stroke="${INK}" stroke-width=".5"/><circle cx="5.6" cy="-1.8" r="1.5" fill="#F3C9A2" stroke="${INK}" stroke-width=".5"/>`
        + `<ellipse cx="0" cy="0" rx="6" ry="3.5" fill="${c}" stroke="${INK}" stroke-width=".9"/>`
        + `<circle cx="0" cy="-0.5" r="3.1" fill="#4A3424" stroke="${INK}" stroke-width=".7"/><path d="M-1.9,-2.5Q0,-4.2 1.9,-2.5" stroke="#F3C9A2" stroke-width="1.3" fill="none" stroke-linecap="round"/>`);
    case 'tractor':
      return one(17, 11,
        both((s) => rect(s * 8.2 - 2.8, 0.5, 5.6, 15.5, 2.2, 'fill="#14171C"'))
        + both((s) => `<path d="M${s * 8.2 - 2.8},4.4h5.6M${s * 8.2 - 2.8},8.2h5.6M${s * 8.2 - 2.8},12h5.6" stroke="#4A515C" stroke-width=".8"/>`)
        + both((s) => rect(s * 7 - 1.7, -16, 3.4, 7.6, 1.5, 'fill="#14171C"'))
        + `<path d="M-7,-12.2H7M-8,8H8" stroke="#2B313A" stroke-width="1.6"/>`
        + rect(-4.2, -17, 8.4, 16.5, 2, `fill="${c}" stroke="${INK}" stroke-width="1"`)
        + `<path d="M-2.4,-14.5V-3M0,-14.5V-3M2.4,-14.5V-3" stroke="${INK}" stroke-width=".5" opacity=".35"/><circle cx="2.4" cy="-8.6" r="1.2" fill="#20252C"/>`
        + rect(-6.2, -1.6, 12.4, 13.4, 2.2, `fill="${c}" stroke="${INK}" stroke-width="1"`)
        + rect(-4.9, -0.4, 9.8, 3.2, 1, `fill="${GLASS}"`) + rect(-4.9, 3.6, 9.8, 7, 1.4, 'fill="#fff" opacity=".28"')
        + `<circle cx="0" cy="7" r="1.5" fill="#FF9F0A" stroke="${INK}" stroke-width=".5"/>`
        + rect(-1.4, 11.8, 2.8, 4.6, 0.6, 'fill="#2B313A"') + lamps(ind, 5.4, -16, 5.6, 11.4));
    case 'horse': {
      const arm = (s) => (ind === s
        ? `<path d="M${s * 4.6},4L${s * 10.6},3" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/><circle cx="${s * 11}" cy="2.9" r="1.6" fill="#F3C9A2" stroke="${INK}" stroke-width=".6"/>` : '');
      return one(15, 5.5,
        `<path d="M0,12.4Q1.8,14.4 0.2,16.4" stroke="#3A2616" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
        + `<ellipse cx="0" cy="4.6" rx="4.7" ry="8.8" fill="#8A5A33" stroke="${INK}" stroke-width=".8"/>`
        + `<path d="M-2.4,-3.4L-1.7,-9.6L1.7,-9.6L2.4,-3.4Z" fill="#8A5A33" stroke="${INK}" stroke-width=".7"/>`
        + `<path d="M-1.9,-10L-2.1,-12.2L-0.7,-11.4M1.9,-10L2.1,-12.2L0.7,-11.4" fill="#8A5A33" stroke="${INK}" stroke-width=".6"/>`
        + `<ellipse cx="0" cy="-12" rx="2.2" ry="3.4" fill="#8A5A33" stroke="${INK}" stroke-width=".7"/>`
        + `<path d="M0,-9.4V-3.6" stroke="#3A2616" stroke-width="1.5" stroke-linecap="round"/>`
        + arm(-1) + arm(1)
        + `<ellipse cx="0" cy="4.2" rx="5.2" ry="3" fill="${c}" stroke="${INK}" stroke-width=".8"/>`
        + `<circle cx="0" cy="3.2" r="2.7" fill="#20252C" stroke="${INK}" stroke-width=".6"/>`);
    }
    case 'ambulance':
      return one(22, 9.5,
        (sig ? siren(22) : '')
        + body('M-9.5,-17Q-9.5,-22 -5,-22L5,-22Q9.5,-22 9.5,-17L9.5,18.5Q9.5,22 6,22L-6,22Q-9.5,22 -9.5,18.5Z', '#FFD43B')
        + glass('M-7.5,-15.4Q0,-18 7.5,-15.4L6.9,-10.8L-6.9,-10.8Z')
        + rect(-7.3, -5.2, 14.6, 25, 2, 'fill="#FFFBE6"')
        + `<path d="M-7.3,4.5L7.3,-3.5V0.5L-7.3,8.5Z" fill="#D7263D"/><path d="M-7.3,10.5L7.3,2.5V6.5L-7.3,14.5Z" fill="#1F5FBF"/>`
        + `<path d="M0,13.2V18.8M-2.8,16H2.8" stroke="#1F5FBF" stroke-width="1.7"/>`
        + lightBar(-9.6, 13, sig)
        + mirrors(9.5, -14.6) + heads(5.8, -21.4) + tails(6.2, 20.2) + lamps(ind, 7.9, -20.4, 7.9, 20.6));
    case 'police':
      return one(18, 9,
        (sig ? siren(18) : '')
        + body('M-9,-11.5Q-9,-18 -3.5,-18L3.5,-18Q9,-18 9,-11.5L9,13Q9,18 4.5,18L-4.5,18Q-9,18 -9,13Z', '#F8F9FB')
        + `<path d="M-8.4,-12.6L8.4,-16V-13L-8.4,-9.6Z" fill="#0B4EA2"/><path d="M-8.4,-9L8.4,-12.4V-10.6L-8.4,-7.2Z" fill="#E8452C"/>`
        + `<path d="M-8.4,15.4L8.4,12V14.6L-8.4,17.4Z" fill="#0B4EA2"/><path d="M-8.4,12.8L8.4,9.4V11.2L-8.4,14.6Z" fill="#E8452C"/>`
        + glass('M-6.8,-6.8Q0,-9.4 6.8,-6.8L5.7,-2.4Q0,-3.6 -5.7,-2.4Z')
        + glass('M-5.7,7.2Q0,8.2 5.7,7.2L6.2,9.6Q0,10.6 -6.2,9.6Z')
        + both((s) => rect(s * 7.7 - 1, -1.6, 2, 8, 0, 'fill="#0B4EA2"'))
        + lightBar(0.4, 13, sig)
        + mirrors(9, -6.4) + heads(5.5, -17.3) + tails(5.7, 16.3) + lamps(ind, 7.4, -16.4, 7.4, 16.4));
    case 'fire':
      return one(31, 10.5,
        (sig ? siren(31) : '')
        + body('M-10.5,-26.5Q-10.5,-31 -6.5,-31L6.5,-31Q10.5,-31 10.5,-26.5L10.5,28Q10.5,31 7.5,31L-7.5,31Q-10.5,31 -10.5,28Z', '#D62828')
        + glass('M-8.6,-26.6Q0,-29.2 8.6,-26.6L8.1,-22.6L-8.1,-22.6Z')
        + rect(-10, -13.6, 20, 2.3, 0, 'fill="#fff"') + rect(-10, 26, 20, 2.2, 0, 'fill="#FFD43B"')
        + rect(-7.4, -9.4, 14.8, 33.6, 1.5, 'fill="#B31E1E"')
        + `<path d="M-3.2,-8V23M3.2,-8V23M-3.2,-4H3.2M-3.2,0.5H3.2M-3.2,5H3.2M-3.2,9.5H3.2M-3.2,14H3.2M-3.2,18.5H3.2" stroke="#E7E9EC" stroke-width="1.1" fill="none"/>`
        + lightBar(-20.6, 15, sig)
        + mirrors(10.5, -26) + heads(6.8, -30.3) + tails(7.2, 29) + lamps(ind, 8.9, -29.2, 8.9, 29.4));
    default: // car
      return one(18, 9,
        body('M-9,-11.5Q-9,-18 -3.5,-18L3.5,-18Q9,-18 9,-11.5L9,13Q9,18 4.5,18L-4.5,18Q-9,18 -9,13Z', c)
        + glass('M-6.8,-8.8Q0,-11.6 6.8,-8.8L5.7,-3.4Q0,-4.6 -5.7,-3.4Z')
        + glass('M-5.7,8.3Q0,9.4 5.7,8.3L6.4,12.3Q0,13.7 -6.4,12.3Z')
        + glass('M-7.7,-7L-6.7,-2.6L-6.7,7.6L-7.7,10.8Z') + glass('M7.7,-7L6.7,-2.6L6.7,7.6L7.7,10.8Z')
        + rect(-5.4, -2.6, 10.8, 10.2, 2.2, 'fill="#fff" opacity=".24"')
        + mirrors(9, -8.2) + heads(5.5, -17.3) + tails(5.7, 16.3) + lamps(ind, 7.4, -16.4, 7.4, 16.4));
  }
}

// ------------------------------------------------------------------------------------------
// drawing: roads
// ------------------------------------------------------------------------------------------
const ptsD = (pts, close) => 'M' + pts.map((p) => `${f(p[0])},${f(p[1])}`).join('L') + (close ? 'Z' : '');
const polyL = (arm, uv, close = true) => ptsD(uv.map(([u, v]) => loc(arm, u, v)), close);
const rectL = (arm, u0, u1, v0, v1) => polyL(arm, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
const path = (d, attrs) => `<path d="${d}" ${attrs}/>`;
const lineL = (arm, u0, v0, u1, v1, attrs) => path(polyL(arm, [[u0, v0], [u1, v1]], false), `fill="none" ${attrs}`);

function drawExitUnder(a) { // driveway of an exit; the main road's pavement is drawn over its mouth
  const far = 212;
  return path(rectL(a.id, a.eu - 1, far, -a.hw, a.hw), `fill="${COL.drive}"`)
    + lineL(a.id, a.eu, 0, far, 0, `stroke="${COL.driveJoint}" stroke-width="${a.hw * 2}" stroke-dasharray="0.8 6.2" opacity=".55"`)
    + [-12, -4, 4, 12].map((v, i) => lineL(a.id, a.eu, v, far, v, `stroke="${COL.driveJoint}" stroke-width=".8" stroke-dasharray="7 7" stroke-dashoffset="${i % 2 ? 7 : 0}" opacity=".55"`)).join('')
    + both((s) => lineL(a.id, a.eu, s * a.hw, far, s * a.hw, `stroke="${COL.driveJoint}" stroke-width="1.6"`))
    + both((s) => path(rectL(a.id, a.eu + KERB + SW + 3.5, far, s * (a.hw + 2.6), s * (a.hw + 10.6)), `fill="${COL.hedge}" stroke="${COL.hedgeDark}" stroke-width="1.2" stroke-linejoin="round"`)
      + lineL(a.id, a.eu + KERB + SW + 7, s * (a.hw + 6.6), far, s * (a.hw + 6.6), `stroke="${COL.hedgeDark}" stroke-width="3" stroke-dasharray="1.5 6" stroke-linecap="round" opacity=".7"`));
}

function drawExitOver(a) { // the continuous pavement and lowered kerb across the mouth of an exit
  const w = a.hw + 7;
  let s = path(rectL(a.id, a.eu + KERB, a.eu + KERB + SW, -w, w), `fill="${COL.sidewalk}"`)
    + lineL(a.id, a.eu + KERB + SW / 2, -w, a.eu + KERB + SW / 2, w, `stroke="${COL.joint}" stroke-width="${SW}" stroke-dasharray="0.9 9.6" opacity=".55"`)
    + lineL(a.id, a.eu + KERB + SW, -w, a.eu + KERB + SW, w, `stroke="${COL.joint}" stroke-width=".9" opacity=".6"`);
  // lowered kerb: a band of pale ramp blocks, unbroken
  s += path(rectL(a.id, a.eu - 0.4, a.eu + KERB + 1.6, -w + 2, w - 2), `fill="#F1EEE7" stroke="#8D897F" stroke-width=".7"`)
    + lineL(a.id, a.eu + KERB / 2 + 0.6, -w + 2, a.eu + KERB / 2 + 0.6, w - 2, `stroke="#8D897F" stroke-width="${KERB + 2}" stroke-dasharray="0.7 5.3" opacity=".8"`);
  return s;
}

function drawUnpaved(a, from) {
  const rnd = rng(a.id.charCodeAt(0) * 7919 + 13);
  const top = [], bot = [];
  for (let u = from + 7; u <= 214; u += 8) { top.push([u, a.hw + (rnd() - 0.5) * 5.5]); bot.push([u, -a.hw + (rnd() - 0.5) * 5.5]); }
  const outline = [[from, a.hw - 1], ...top, ...bot.reverse(), [from, -a.hw + 1]];
  let dark = '', light = '';
  for (let i = 0; i < 70; i++) {
    const p = loc(a.id, from + 3 + rnd() * (205 - from), (rnd() - 0.5) * (a.hw * 2 - 7));
    const r = 0.5 + rnd() * 0.9;
    const d = `M${f(p[0] - r)},${f(p[1])}a${f(r)},${f(r)} 0 1,0 ${f(r * 2)},0a${f(r)},${f(r)} 0 1,0 ${f(-r * 2)},0`;
    if (i % 3) dark += d; else light += d;
  }
  return path(polyL(a.id, outline), `fill="${COL.sand}" stroke="${COL.sandDark}" stroke-width="1.3" stroke-linejoin="round"`)
    + both((s) => lineL(a.id, from + 4, s * 9.5, 212, s * 9.5, `stroke="${COL.sandDark}" stroke-width="4.5" stroke-dasharray="17 6 26 9 12 7" stroke-linecap="round" opacity=".38"`))
    + path(dark, `fill="${COL.sandDark}"`) + path(light, 'fill="#F3E3BC"');
}

function drawErf(a, from) {
  const far = 212, thr = a.eu;
  let s = path(rectL(a.id, from, far, -a.hw, a.hw), `fill="${COL.brick}"`)
    + lineL(a.id, thr + 11, 0, far, 0, `stroke="${COL.brickJoint}" stroke-width="${a.hw * 2}" stroke-dasharray="0.8 4.8" opacity=".5"`);
  for (let i = 0, v = -a.hw + 5; v < a.hw; v += 6, i++) {
    s += lineL(a.id, thr + 11, v, far, v, `stroke="${COL.brickJoint}" stroke-width=".8" stroke-dasharray="5.6 5.6" stroke-dashoffset="${i % 2 ? 5.6 : 0}" opacity=".5"`);
  }
  s += both((sg) => lineL(a.id, thr + 11, sg * (a.hw - 1.4), far, sg * (a.hw - 1.4), `stroke="#E3D9CC" stroke-width="2.8"`));
  // raised threshold: a ribbed concrete ramp across the whole mouth
  s += path(rectL(a.id, thr - 0.6, thr + 11, -a.hw - 1.5, a.hw + 1.5), `fill="${COL.concrete}" stroke="#77736A" stroke-width=".9"`)
    + lineL(a.id, thr + 5.2, -a.hw, thr + 5.2, a.hw, `stroke="#77736A" stroke-width="8" stroke-dasharray="1 3.4" opacity=".75"`)
    + lineL(a.id, thr + 0.6, -a.hw - 1, thr + 0.6, a.hw + 1, 'stroke="#fff" stroke-width="1.2" opacity=".9"')
    + lineL(a.id, thr + 9.9, -a.hw - 1, thr + 9.9, a.hw + 1, 'stroke="#fff" stroke-width="1.2" opacity=".9"');
  return s;
}

function drawCyclepath(a, from) {
  const far = 212;
  return path(rectL(a.id, from, far, -a.hw, a.hw), `fill="${COL.cycle}"`)
    + both((s) => lineL(a.id, a.eu, s * a.hw, far, s * a.hw, 'stroke="#F0E4D8" stroke-width="1.5"'))
    + lineL(a.id, a.eu + 5, 0, far, 0, 'stroke="#fff" stroke-width="1.1" stroke-dasharray="5 5" opacity=".9"');
}

function drawSpecial(a, from) {
  return a.surface === 'unpaved' ? drawUnpaved(a, from) : a.surface === 'erf' ? drawErf(a, from) : drawCyclepath(a, from);
}

function drawRoads(m) {
  let s = '';
  const paved = m.armList.filter((a) => a.surface === 'paved');
  const special = m.armList.filter((a) => a.surface !== 'paved' && a.surface !== 'exit');
  const exits = m.armList.filter((a) => a.surface === 'exit');
  const layers = [[KERB + SW, COL.sidewalk], [KERB, COL.kerb], [0, COL.asphalt]];
  for (const a of exits) s += drawExitUnder(a);

  if (m.round) {
    // fillets where an arm flares into the ring
    const fillet = (a, sg) => {
      const rf = 13, uc = Math.sqrt((RO + rf) ** 2 - (a.hw + rf) ** 2), ui = Math.sqrt(RO * RO - a.hw * a.hw);
      const pts = [[ui, a.hw], [uc, a.hw]];
      const a0 = -Math.PI / 2, a1 = Math.atan2(-(a.hw + rf), -uc);   // angles around the fillet centre (u, v)
      for (let i = 1; i <= 8; i++) { const t = a0 + (a1 - a0) * (i / 8); pts.push([uc + rf * Math.cos(t), a.hw + rf + rf * Math.sin(t)]); }
      const b0 = Math.atan2(a.hw + rf, uc), b1 = Math.atan2(a.hw, ui);
      for (let i = 1; i <= 4; i++) { const t = b0 + (b1 - b0) * (i / 4); pts.push([RO * Math.cos(t), RO * Math.sin(t)]); }
      return polyL(a.id, pts.map(([u, v]) => [u, sg * v]));
    };
    layers.forEach(([off, col], li) => {
      s += `<circle cx="${C}" cy="${C}" r="${RO + off}" fill="${col}"/>`;
      for (const a of paved) {
        s += path(rectL(a.id, RO - 14, 212, -a.hw - off, a.hw + off), `fill="${col}"`);
        s += both((sg) => path(fillet(a, sg), `fill="${col}" stroke="${col}" stroke-width="${off * 2}" stroke-linejoin="round"`));
      }
      if (li === 0) {
        s += `<circle cx="${C}" cy="${C}" r="${RO + KERB + SW / 2}" fill="none" stroke="${COL.joint}" stroke-width="${SW}" stroke-dasharray="0.9 9.6" opacity=".5"/>`;
        for (const a of paved) s += both((sg) => lineL(a.id, RO + 22, sg * (a.hw + KERB + SW / 2), 212, sg * (a.hw + KERB + SW / 2), `stroke="${COL.joint}" stroke-width="${SW}" stroke-dasharray="0.9 9.6" opacity=".5"`));
      }
    });
    for (const a of special) s += drawSpecial(a, RO - 14);
    if (special.length) s += `<circle cx="${C}" cy="${C}" r="${RO}" fill="${COL.asphalt}"/>`;
    // central island: kerb, paved overrun strip, planted middle
    s += `<circle cx="${C}" cy="${C}" r="${RI}" fill="#EFECE5" stroke="#8D897F" stroke-width=".8"/>`
      + `<circle cx="${C}" cy="${C}" r="${RI - 2.4}" fill="#B49B8B"/>`
      + `<circle cx="${C}" cy="${C}" r="${RI - 6.4}" fill="none" stroke="#8C7566" stroke-width="8" stroke-dasharray="0.8 5" opacity=".5"/>`
      + `<circle cx="${C}" cy="${C}" r="${RI - 10.5}" fill="#BFDCB0" stroke="#7FA873" stroke-width="1.2"/>`;
  } else {
    const core = paved.length ? COL.asphalt : (special[0] ? { unpaved: COL.sand, erf: COL.brick, cyclepath: COL.cycle }[special[0].surface] : COL.drive);
    const corner = (off, col) => {
      let o = '';
      for (const [vn, hn, sx, sy] of [['N', 'E', 1, -1], ['S', 'E', 1, 1], ['S', 'W', -1, 1], ['N', 'W', -1, -1]]) {
        const V = m.arms[vn], H = m.arms[hn];
        if (!V || !H || V.surface !== 'paved' || H.surface !== 'paved') continue;
        const cx = C + sx * V.hw, cy = C + sy * H.hw, r = 11;
        o += path(`M${cx},${cy + sy * r}L${cx},${cy}L${cx + sx * r},${cy}A${r},${r} 0 0 ${sx * sy > 0 ? 0 : 1} ${cx},${cy + sy * r}Z`,
          `fill="${col}" stroke="${col}" stroke-width="${off * 2}" stroke-linejoin="round"`);
      }
      return o;
    };
    if (paved.length) {
      layers.forEach(([off, col], li) => {
        s += `<rect x="${C - m.hx - off}" y="${C - m.hy - off}" width="${(m.hx + off) * 2}" height="${(m.hy + off) * 2}" fill="${col}"/>`;
        for (const a of paved) s += path(rectL(a.id, 0, 212, -a.hw - off, a.hw + off), `fill="${col}"`);
        s += corner(off, col);
        if (li === 0) { // paving-slab joints
          const j = `stroke="${COL.joint}" stroke-width="${SW}" stroke-dasharray="0.9 9.6" opacity=".5"`;
          for (const a of paved) s += both((sg) => lineL(a.id, a.eu + KERB + SW, sg * (a.hw + KERB + SW / 2), 212, sg * (a.hw + KERB + SW / 2), j));
          for (const id of ARM_IDS) {
            if (m.arms[id] && m.arms[id].surface === 'paved') continue;
            const eu = isVert(id) ? m.hy : m.hx, half = (isVert(id) ? m.hx : m.hy) + KERB + SW;
            s += lineL(id, eu + KERB + SW / 2, -half, eu + KERB + SW / 2, half, j);
          }
        }
      });
    } else {
      s += `<rect x="${C - m.hx}" y="${C - m.hy}" width="${m.hx * 2}" height="${m.hy * 2}" fill="${core}"/>`;
    }
    for (const a of special) s += drawSpecial(a, a.eu - 0.6);
    // a cycle path with priority keeps its red surface right across the road
    for (const [p, q] of [['N', 'S'], ['E', 'W']]) {
      const A = m.arms[p], B = m.arms[q];
      if (A && B && A.surface === 'cyclepath' && B.surface === 'cyclepath' && A.priority && B.priority) {
        s += path(rectL(p, -B.eu - 1, A.eu + 1, -A.hw, A.hw), `fill="${COL.cycle}"`)
          + both((sg) => lineL(p, -B.eu, sg * A.hw, A.eu, sg * A.hw, 'stroke="#fff" stroke-width="2.2" stroke-dasharray="3 3"'));
      }
    }
  }
  for (const a of exits) s += drawExitOver(a);
  return s;
}
// ------------------------------------------------------------------------------------------
// drawing: markings
// ------------------------------------------------------------------------------------------
function drawMarkings(m) {
  let s = '';
  const W = `fill="${COL.mark}"`;
  const prio = m.round ? [] : m.armList.filter((a) => a.priority);
  for (const a of m.armList) {
    const pavedArm = a.surface === 'paved';
    // centre line
    if (pavedArm && !a.oneWay) {
      s += lineL(a.id, a.eu + (m.round ? 12 : 4), 0, 212, 0, `stroke="${COL.mark}" stroke-width="1.9" stroke-dasharray="9 8" opacity=".95"`);
    }
    // one-way arrows on the axis of the road
    if (a.oneWay && a.surface !== 'cyclepath') {
      for (const u of [a.eu + 62, a.eu + 118].filter((x) => x < m.view.size / 2 - 17)) {
        const dir = a.oneWay === 'in' ? -1 : 1; // -1 = pointing at the junction
        const tip = u + dir * 15, back = u - dir * 15, neck = u + dir * 3;
        s += path(polyL(a.id, [[tip, 0], [neck, 6], [neck, 2], [back, 2], [back, -2], [neck, -2], [neck, -6]]), `${W} opacity=".95"`);
      }
    }
    const full = a.oneWay === 'in';
    const v0 = full ? -a.hw + 2 : (a.surface === 'cyclepath' ? 0.8 : 2), v1 = a.hw - 2;
    if (a.zebraU && a.zebra) {
      const [z0, z1] = a.zebraU;
      s += path(rectL(a.id, z0 - 1.5, z1 + 1.5, -a.hw, a.hw), `fill="${pavedArm ? COL.asphalt : 'none'}"`);
      const n = Math.floor((a.hw * 2 - 3) / 7.6), startV = -(n * 7.6 - 3.2) / 2;
      for (let i = 0; i < n; i++) s += path(rectL(a.id, z0, z1, startV + i * 7.6, startV + i * 7.6 + 4.4), W);
    }
    if (a.teeth) { // shark's teeth: the points face the driver who has to give way
      const n = Math.max(2, Math.round((v1 - v0) / 7.5)), step = (v1 - v0) / n, bw = step * 0.8;
      for (let i = 0; i < n; i++) {
        const vc = v0 + step * (i + 0.5);
        s += path(polyL(a.id, [[a.teethU, vc - bw / 2], [a.teethU, vc + bw / 2], [a.teethU + 9, vc]]), W);
      }
    }
    if (a.barU) s += path(rectL(a.id, a.barU[0], a.barU[1], v0 - 0.5, v1 + 0.5), W);
    // edge lines of a priority road
    if (a.priority && pavedArm && prio.length >= 2) {
      s += both((sg) => lineL(a.id, a.eu - 3.6, sg * (a.hw - 3.2), 212, sg * (a.hw - 3.2), `stroke="${COL.mark}" stroke-width="2.3"`));
    }
  }
  if (prio.length >= 2) {
    const e = 3.2, x0 = C - m.hx + e, x1 = C + m.hx - e, y0 = C - m.hy + e, y1 = C + m.hy - e;
    const side = { N: [[x0, y0], [x1, y0]], E: [[x1, y0], [x1, y1]], S: [[x1, y1], [x0, y1]], W: [[x0, y1], [x0, y0]] };
    for (const id of ARM_IDS) {
      const a = m.arms[id];
      if (a && a.priority) continue;
      // carried across the mouth of a side road (broken) or along the far kerb (solid)
      s += path(ptsD(side[id]), `fill="none" stroke="${COL.mark}" stroke-width="2.3" stroke-linecap="square"${a ? ' stroke-dasharray="6.5 4.5"' : ''}`);
    }
    // centre line carried through the junction
    const P = prio.filter((a) => a.surface === 'paved');
    if (P.length === 2) {
      const [a, b] = P;
      const d = `M${loc(a.id, a.eu + 4, 0).map(f).join(',')}Q${C},${C} ${loc(b.id, b.eu + 4, 0).map(f).join(',')}`;
      s += path(d, `fill="none" stroke="${COL.mark}" stroke-width="1.9" stroke-dasharray="9 8" opacity=".95"`);
    }
  }
  if (m.round) { // circulation arrows: anticlockwise
    for (const base of [45, 135, 225, 315]) {
      const p0 = ringPt(base - 9, RING_R), p1 = ringPt(base + 5, RING_R), tip = ringPt(base + 12, RING_R - 0.6);
      const t = ringTan(base + 8), nrm = [-t[1], t[0]];
      const b0 = add(p1, mul(nrm, 5.2)), b1 = add(p1, mul(nrm, -5.2));
      s += path(`M${f(p0[0])},${f(p0[1])}A${RING_R},${RING_R} 0 0 0 ${f(p1[0])},${f(p1[1])}`, `fill="none" stroke="${COL.mark}" stroke-width="3" opacity=".92"`)
        + path(ptsD([tip, b0, b1], true), `${W} opacity=".92"`);
    }
  }
  return s;
}

// ------------------------------------------------------------------------------------------
// drawing: rails, routes, signs, lights, actors
// ------------------------------------------------------------------------------------------
function offsetLine(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const t = unit(sub(b, a));
    return [p[0] - t[1] * d, p[1] + t[0] * d];
  });
}

function drawRails(m) {
  let s = '';
  for (const a of m.actors) {
    if (a.kind !== 'tram') continue;
    const pts = a.path.slice(0, a.path.len);
    for (const d of [-4.4, 4.4]) {
      const dd = ptsD(offsetLine(pts, d));
      s += path(dd, 'fill="none" stroke="#2F353E" stroke-width="2.8" stroke-linejoin="round"') + path(dd, 'fill="none" stroke="#D9DEE5" stroke-width="1.1" stroke-linejoin="round"');
    }
  }
  return s;
}

function drawRoutes(m) {
  let s = '';
  for (const a of m.actors) {
    if (!a.moves) continue;
    const pts = a.path.slice(a.rs0, a.rs1);
    const d = ptsD(pts);
    const tip = a.path.at(a.rs1 + 8), t = unit(sub(tip, a.path.at(a.rs1 + 5))), n = [-t[1], t[0]];
    const base = a.path.at(a.rs1 - 1.5);
    const head = ptsD([tip, add(base, mul(n, 5.4)), add(base, mul(n, -5.4))], true);
    s += `<g class="vr-route" data-route="${esc(a.id)}">`
      + path(d, 'fill="none" stroke="#fff" stroke-width="4.2" stroke-dasharray="6 4" opacity=".85"')
      + path(d, `fill="none" stroke="${a.color}" stroke-width="2.2" stroke-dasharray="6 4"`)
      + path(head, `fill="${a.color}" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"`)
      + '</g>';
  }
  return s;
}

function drawFurniture(m, signBase) {
  let s = '';
  for (const l of m.lights) {
    const lampOn = (name) => l.aspect === name || (name === 'amber' && l.aspect === 'flashing-amber');
    const lens = (y, name, on, off) => (lampOn(name)
      ? `<g${l.aspect === 'flashing-amber' ? ' class="vr-flash"' : ''}><circle cx="0" cy="${y}" r="6.2" fill="${on}" opacity=".4"/><circle cx="0" cy="${y}" r="3.5" fill="${on}" stroke="#fff" stroke-width=".7"/></g>`
      : `<circle cx="0" cy="${y}" r="3.1" fill="${off}"/>`);
    s += `<g class="vr-light" data-arm="${l.arm}" data-aspect="${l.aspect}" transform="translate(${f(l.x)} ${f(l.y)})">`
      + '<path d="M0,12V19" stroke="#59616C" stroke-width="2.4"/><ellipse cx="0" cy="19.4" rx="3" ry="1.5" fill="#444B55"/>'
      + '<rect x="-6" y="-14" width="12" height="28" rx="3.6" fill="#14181E" stroke="#fff" stroke-width=".9" stroke-opacity=".75"/>'
      + lens(-8.4, 'red', '#FF3B30', '#4C2424') + lens(0, 'amber', '#FFB800', '#4A3C17') + lens(8.4, 'green', '#30D158', '#1D3B27')
      + '</g>';
  }
  const face = (code, y) => `<g class="vr-face" transform="translate(0 ${y})">`
    + `<image href="${esc(signBase + encodeURIComponent(code))}.svg" x="-18" y="-18" width="36" height="36" preserveAspectRatio="xMidYMid meet"/>`
    + `<g class="vr-sign-fallback" style="display:none"><rect x="-17" y="-10" width="34" height="20" rx="5" fill="#fff" stroke="${INK}" stroke-width="1.4"/>`
    + `<text x="0" y="4" text-anchor="middle" font-size="${code.length > 4 ? 8 : 11}" fill="${INK}">${esc(code)}</text></g></g>`;
  for (const g of m.signs) {
    const foot = 25 + g.drop;
    s += `<g class="vr-sign" data-arm="${g.arm}" data-code="${esc(g.code)}" transform="translate(${f(g.x)} ${f(g.y)})">`
      + `<path d="M0,${6 - g.drop}V${foot}" stroke="#6B7480" stroke-width="2.4"/><ellipse cx="0" cy="${foot + 0.4}" rx="3.2" ry="1.6" fill="#4F5863"/>`
      + face(g.code, -g.drop) + (g.sub ? face(g.sub, g.drop) : '') + '</g>';
  }
  return s;
}

function segTransform(p) { return `translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.ang)})`; }
function tagPos(c, a, view) {
  return [clamp(c[0] + a.tagOff[0], view.lo + a.tag.lw + 3, view.hi - a.tag.lw - 3), clamp(c[1] + a.tagOff[1], view.lo + a.tag.lh + 3, view.hi - a.tag.lh - 3)];
}

function describeActor(a) {
  let t = `${a.id}: ${KIND[a.kind].name}`;
  if (a.you) t += ' (you)';
  if (a.type === 'ped') t += `, crossing the ${ARM_NAME[a.cross]} arm`;
  else if (a.type === 'ring') t += `, on the roundabout${a.to ? `, leaving to the ${ARM_NAME[a.to]}` : ''}`;
  else t += `, from the ${ARM_NAME[a.from]}${a.to ? ` to the ${ARM_NAME[a.to]}` : ''}`;
  return t;
}

function drawActor(a, interactive, view) {
  const p0 = a.pose0;
  let segs = '';
  a.glyph.segs.forEach((sg, j) => {
    const pad = 4.5, w = (sg.hw + pad) * 2, h = (sg.hl + pad) * 2, rx = Math.min(sg.hw + pad, 10);
    const halo = (cls) => `<rect class="${cls}" x="${f(-sg.hw - pad)}" y="${f(-sg.hl - pad)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}"/>`;
    segs += `<g class="vr-seg" transform="${segTransform(p0.segs[j])}">${halo('vr-halo-glow')}${halo('vr-halo-line')}`
      + `<rect x="${f(-sg.hw - 0.4)}" y="${f(-sg.hl + 0.6)}" width="${f(sg.hw * 2 + 0.8)}" height="${f(sg.hl * 2)}" rx="${f(Math.min(sg.hw, 6))}" fill="#000" opacity=".2" transform="translate(1.2 1.6)"/>`
      + sg.svg + '</g>';
  });
  const t = tagPos(p0.c, a, view);
  const mx = a.tag.lw + (a.you ? 4 : 0), my = a.tag.lh - (a.you ? 1 : 0); // clear of the letters
  let tag;
  if (a.you) {
    tag = '<rect x="-26.2" y="-12.7" width="52.4" height="25.4" rx="12.7" fill="#111827" opacity=".55"/>'
      + `<rect class="vr-tag-ring" x="-25" y="-11.5" width="50" height="23" rx="11.5" fill="${BRAND}" stroke="#fff" stroke-width="1.6"/>`
      + '<circle cx="-13.2" cy="0" r="8.8" fill="#fff"/>'
      + `<text x="-13.2" y="4.9" text-anchor="middle" font-size="14" fill="#111827">${esc(a.id)}</text>`
      + '<text x="9.4" y="4.2" text-anchor="middle" font-size="11.5" letter-spacing=".5" fill="#111827">YOU</text>';
  } else {
    tag = '<circle r="12.9" fill="#111827" opacity=".5"/>'
      + `<circle class="vr-tag-ring" r="10.6" fill="#fff" stroke="${a.color}" stroke-width="3"/>`
      + `<text x="0" y="5.3" text-anchor="middle" font-size="15" fill="#111827">${esc(a.id)}</text>`;
  }
  tag += `<g class="vr-mark" transform="translate(${f(mx)} ${f(my)})"><circle class="vr-mark-bg" r="7.2" stroke="#fff" stroke-width="1.4"/>`
    + '<path class="vr-mark-tick" d="M-3.3,0.2L-1,2.7L3.5,-2.5" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path class="vr-mark-cross" d="M-2.7,-2.7L2.7,2.7M2.7,-2.7L-2.7,2.7" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/></g>'
    + `<g class="vr-badge" transform="translate(${f(mx)} ${f(-my)})" style="display:none"><circle r="8.2" fill="#111827" stroke="#fff" stroke-width="1.5"/>`
    + '<text x="0" y="4" text-anchor="middle" font-size="11.5" fill="#fff"></text></g>';
  const a11y = interactive ? ` role="button" tabindex="0" aria-label="${esc(describeActor(a))}"` : '';
  return `<g class="actor${a.you ? ' you' : ''}" data-actor="${esc(a.id)}" data-kind="${a.kind}"${a11y}>`
    + `<circle class="vr-hit" cx="${f(p0.c[0])}" cy="${f(p0.c[1])}" r="25" fill="#000" fill-opacity="0"/>`
    + `<g class="vr-body">${segs}</g>`
    + `<g class="vr-tag" transform="translate(${f(t[0])} ${f(t[1])})">${tag}</g>`
    + '</g>';
}

const STYLE = `
.vr-scene{display:block;width:100%;height:auto;aspect-ratio:1/1;max-width:100%;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;touch-action:manipulation}
.vr-scene text{font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-weight:800}
.vr-scene .actor{outline:none}
.vr-scene.vr-interactive .actor{cursor:pointer}
.vr-scene .vr-halo-glow,.vr-scene .vr-halo-line{fill:none;stroke:none}
.vr-scene .actor[data-state="selected"] .vr-halo-glow{stroke:#fff;stroke-width:7.5;stroke-opacity:.9}
.vr-scene .actor[data-state="selected"] .vr-halo-line{stroke:#111827;stroke-width:2.6}
.vr-scene .actor[data-state="correct"] .vr-halo-glow{stroke:#5BE49B;stroke-width:8.5;stroke-opacity:.75}
.vr-scene .actor[data-state="correct"] .vr-halo-line{stroke:#0B7A3B;stroke-width:2.8}
.vr-scene .actor[data-state="wrong"] .vr-halo-glow{stroke:#FF8A8A;stroke-width:8.5;stroke-opacity:.75}
.vr-scene .actor[data-state="wrong"] .vr-halo-line{stroke:#C81E2B;stroke-width:2.8;stroke-dasharray:7 3}
.vr-scene .actor[data-flash] .vr-halo-glow{stroke:#fff;stroke-width:8.5;stroke-opacity:.95}
.vr-scene .actor[data-flash] .vr-halo-line{stroke:#F26B21;stroke-width:2.8}
.vr-scene .actor:focus-visible .vr-halo-line{stroke:#111827;stroke-width:2.4;stroke-dasharray:4 3}
.vr-scene .actor:focus-visible .vr-halo-glow{stroke:#fff;stroke-width:7;stroke-opacity:.9}
.vr-scene .actor[data-state="selected"] .vr-tag-ring{stroke:#111827}
.vr-scene .actor[data-state="correct"] .vr-tag-ring{stroke:#0B7A3B}
.vr-scene .actor[data-state="wrong"] .vr-tag-ring{stroke:#C81E2B}
.vr-scene .vr-mark,.vr-scene .vr-mark-tick,.vr-scene .vr-mark-cross{display:none}
.vr-scene .actor[data-state="correct"] .vr-mark,.vr-scene .actor[data-state="wrong"] .vr-mark{display:inline}
.vr-scene .actor[data-state="correct"] .vr-mark-bg{fill:#0B7A3B}
.vr-scene .actor[data-state="wrong"] .vr-mark-bg{fill:#C81E2B}
.vr-scene .actor[data-state="correct"] .vr-mark-tick,.vr-scene .actor[data-state="wrong"] .vr-mark-cross{display:inline}
.vr-scene .actor[data-gone]{visibility:hidden}
.vr-scene .vr-route{transition:opacity .25s}
.vr-scene .vr-route[data-done]{opacity:.28}
@keyframes vr-blink{0%,49%{opacity:1}50%,100%{opacity:.1}}
@keyframes vr-fa{0%,49%{opacity:1}50%,100%{opacity:.18}}
@keyframes vr-fb{0%,49%{opacity:.18}50%,100%{opacity:1}}
@keyframes vr-siren{0%,100%{opacity:1}50%{opacity:.45}}
.vr-scene .vr-blink{animation:vr-blink .8s steps(1,end) infinite}
.vr-scene .vr-flash{animation:vr-blink 1.1s steps(1,end) infinite}
.vr-scene .vr-fa{animation:vr-fa .46s steps(1,end) infinite}
.vr-scene .vr-fb{animation:vr-fb .46s steps(1,end) infinite}
.vr-scene .vr-siren{animation:vr-siren .9s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.vr-scene .vr-blink,.vr-scene .vr-flash,.vr-scene .vr-fa,.vr-scene .vr-fb,.vr-scene .vr-siren{animation:none}.vr-scene .vr-route{transition:none}}
`.replace(/\n/g, '');

let uidCounter = 0;

function buildMarkup(m, opts) {
  const uid = `vrs${++uidCounter}`;
  const interactive = opts.interactive === true;
  const v = m.view;
  const signBase = typeof opts.signBase === 'string' ? opts.signBase : 'assets/signs/';
  return `<svg xmlns="${NS}" viewBox="${v.x} ${v.y} ${v.size} ${v.size}" width="100%" class="vr-scene${interactive ? ' vr-interactive' : ''}" role="img" aria-label="${esc(m.alt)}" preserveAspectRatio="xMidYMid meet">`
    + `<style>${STYLE}</style>`
    + `<defs><clipPath id="${uid}"><rect x="${v.x}" y="${v.y}" width="${v.size}" height="${v.size}" rx="${f(v.size * .045)}"/></clipPath></defs>`
    + `<g clip-path="url(#${uid})">`
    + `<rect x="${v.x}" y="${v.y}" width="${v.size}" height="${v.size}" fill="${COL.ground}"/>`
    + `<g class="vr-roads">${drawRoads(m)}</g>`
    + `<g class="vr-markings">${drawMarkings(m)}</g>`
    + `<g class="vr-rails">${drawRails(m)}</g>`
    + `<g class="vr-routes">${drawRoutes(m)}</g>`
    + `<g class="vr-furniture">${drawFurniture(m, signBase)}</g>`
    + `<g class="vr-actors">${m.actors.map((a) => drawActor(a, interactive, m.view)).join('')}</g>`
    + '</g>'
    + `<rect x="${v.x + .7}" y="${v.y + .7}" width="${v.size - 1.4}" height="${v.size - 1.4}" rx="${f(v.size * .043)}" fill="none" stroke="#0B1220" stroke-opacity=".22" stroke-width="1.5"/>`
    + '</svg>';
}

// ------------------------------------------------------------------------------------------
// public API
// ------------------------------------------------------------------------------------------
const STATE = typeof WeakMap === 'function' ? new WeakMap() : null;
const hasDOM = () => typeof document !== 'undefined' && !!document.createElementNS;

export function renderScene(spec, opts = {}) {
  if (!hasDOM()) throw new Error('renderScene needs a DOM (use validateScene in Node).');
  let m;
  try { m = buildModel(spec); } catch (e) { m = buildModel({ alt: spec && spec.alt }); m.error = e; }
  const tpl = document.createElement('template');
  tpl.innerHTML = buildMarkup(m, opts || {});
  const svg = tpl.content.firstElementChild;

  // sign images that fail to load are replaced by a compact box with the sign code
  svg.querySelectorAll('.vr-sign image').forEach((img) => {
    img.addEventListener('error', () => {
      img.style.display = 'none';
      const fb = img.parentNode.querySelector('.vr-sign-fallback'); // same .vr-face group
      if (fb) fb.style.display = '';
    });
  });

  const st = { model: m, actors: [], run: null, parked: {} };
  for (const a of m.actors) {
    const g = [...svg.querySelectorAll('g.actor')].find((el) => el.getAttribute('data-actor') === a.id && !el.__vr);
    if (!g) continue;
    g.__vr = true;
    st.actors.push({ a, id: a.id, g, segs: [...g.querySelectorAll('.vr-seg')], tag: g.querySelector('.vr-tag'), hit: g.querySelector('.vr-hit'),
      route: [...svg.querySelectorAll('.vr-route')].find((el) => el.getAttribute('data-route') === a.id) || null,
      view: m.view, s: a.path.s0, c: a.pose0.c, ang: a.pose0.ang, gone: false });
  }
  STATE.set(svg, st);

  if (opts && opts.interactive === true) {
    const tap = typeof opts.onActorTap === 'function' ? opts.onActorTap : null;
    svg.addEventListener('click', (ev) => {
      const id = pickActor(svg, st, ev);
      if (id !== null && tap) tap(id);
    });
    svg.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'Spacebar') return;
      const g = ev.target && ev.target.closest ? ev.target.closest('g.actor') : null;
      if (!g || !svg.contains(g)) return;
      ev.preventDefault();
      if (tap) tap(g.getAttribute('data-actor'));
    });
  }
  return svg;
}

// Which actor was tapped? Visible parts win; otherwise the nearest actor within a finger-sized radius,
// so that two actors side by side (a cyclist next to a car) can both be hit reliably.
function pickActor(svg, st, ev) {
  const rectB = svg.getBoundingClientRect();
  if (!rectB.width || !rectB.height) return null;
  const v = st.model.view;
  const x = v.x + (ev.clientX - rectB.left) / rectB.width * v.size, y = v.y + (ev.clientY - rectB.top) / rectB.height * v.size;
  const direct = ev.target && ev.target.closest ? ev.target.closest('.vr-body, .vr-tag') : null;
  if (direct) { const g = direct.closest('g.actor'); if (g) return g.getAttribute('data-actor'); }
  let best = null, bd = Infinity;
  for (const r of st.actors) {
    if (r.gone) continue;
    const h = vecOf(r.ang), n = [-h[1], h[0]], d = [x - r.c[0], y - r.c[1]];
    const du = Math.max(0, Math.abs(dot(d, h)) - r.a.hl), dv = Math.max(0, Math.abs(dot(d, n)) - r.a.hw);
    let dd = Math.hypot(du, dv);
    const reach = Math.max(16, 26 - Math.min(r.a.hw, r.a.hl));
    const t = tagPos(r.c, r.a, r.view);
    const dt = Math.hypot(Math.max(0, Math.abs(x - t[0]) - r.a.tag.lw), Math.max(0, Math.abs(y - t[1]) - r.a.tag.lh));
    if (dt < 7) dd = Math.min(dd, dt);
    else if (dd > reach) continue;
    if (dd < bd) { bd = dd; best = r.id; }
  }
  return best;
}

function findActors(svg, id) {
  if (!svg || !svg.querySelectorAll) return [];
  return [...svg.querySelectorAll('g.actor')].filter((g) => g.getAttribute('data-actor') === String(id));
}

export function setActorState(svg, id, state) {
  const ok = ['selected', 'correct', 'wrong'].includes(state);
  for (const g of findActors(svg, id)) {
    if (ok) g.setAttribute('data-state', state); else g.removeAttribute('data-state');
    if (g.hasAttribute('aria-label')) g.setAttribute('aria-pressed', state === 'selected' ? 'true' : 'false');
  }
}

export function setActorBadge(svg, id, text) {
  const t = text === undefined || text === null ? '' : String(text);
  for (const g of findActors(svg, id)) {
    const b = g.querySelector('.vr-badge');
    if (!b) continue;
    const label = b.querySelector('text');
    label.textContent = t;
    label.setAttribute('font-size', t.length > 1 ? '9.5' : '11.5');
    b.style.display = t ? '' : 'none';
    if (t) g.setAttribute('data-badge', t); else g.removeAttribute('data-badge');
  }
}

function applyPose(r, s) {
  const p = poseAt(r.a, s);
  r.segs.forEach((el, j) => el.setAttribute('transform', segTransform(p.segs[j])));
  const t = tagPos(p.c, r.a, r.view);
  r.tag.setAttribute('transform', `translate(${f(t[0])} ${f(t[1])})`);
  r.hit.setAttribute('cx', f(p.c[0])); r.hit.setAttribute('cy', f(p.c[1]));
  r.s = s; r.c = p.c; r.ang = p.ang;
}

function restore(r) {
  applyPose(r, r.a.path.s0);
  r.g.style.opacity = '';
  r.g.removeAttribute('data-gone');
  r.g.removeAttribute('data-flash');
  if (r.route) r.route.removeAttribute('data-done');
  r.gone = false;
}

function stopRun(st) {
  const run = st.run;
  if (!run) return;
  st.run = null;
  run.cancelled = true;
  if (run.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(run.raf);
  if (run.timer) clearTimeout(run.timer);
  for (const r of st.actors) r.g.removeAttribute('data-flash');
  run.resolve();
}

const prefersReduced = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function playSequence(svg, ids, opts = {}) {
  const st = STATE && svg ? STATE.get(svg) : null;
  if (!st) return Promise.resolve();
  stopRun(st);
  const o = opts || {};
  const list = (Array.isArray(ids) ? ids : [ids]).map((id) => st.actors.find((r) => r.id === String(id))).filter((r) => r && r.a.moves);
  const reduce = typeof o.reducedMotion === 'boolean' ? o.reducedMotion : prefersReduced();
  const dur = Number.isFinite(o.duration) ? Math.max(50, o.duration) : 1200;
  const gap = Number.isFinite(o.gap) ? Math.max(0, o.gap) : 160;
  return new Promise((resolve) => {
    const run = { cancelled: false, resolve, raf: 0, timer: 0 };
    st.run = run;
    let i = 0;
    const next = () => {
      run.timer = 0;
      if (run.cancelled) return;
      if (i >= list.length) { st.run = null; resolve(); return; }
      const r = list[i++];
      const a = r.a, p = a.path;
      if (r.gone || r.s !== p.s0) restore(r);
      if (typeof o.onStep === 'function') { try { o.onStep(r.id, i - 1); } catch (e) { /* ignore */ } }
      const isPed = a.type === 'ped';
      if (reduce) {
        // no motion: jump to the far end of the route and flash a highlight
        let target = p.sEnd;
        if (!isPed) {
          const parked = st.parked[a.to] || 0;
          // park just inside the edge of the picture, well away from anyone still waiting
          target = Math.max(p.sMouth + a.hl, p.len - 230 + r.view.size / 2 - 2 * a.hl - 4 - parked);
          st.parked[a.to] = parked + a.hl * 2 + 8;
        }
        applyPose(r, target);
        if (r.route) r.route.setAttribute('data-done', '');
        r.g.setAttribute('data-flash', '');
        run.timer = setTimeout(() => { r.g.removeAttribute('data-flash'); next(); }, Math.min(700, Math.max(250, dur / 2)));
        return;
      }
      const t0 = performance.now(), from = p.s0, to = p.sEnd;
      const step = (now) => {
        if (run.cancelled) return;
        const t = clamp((now - t0) / dur, 0, 1);
        // pedestrians ease in and out; vehicles pull away and keep going until they have left the picture
        const e = isPed ? (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) * (2 - 2 * t) / 2) : (t * t * (2.2 - 1.2 * t));
        applyPose(r, from + (to - from) * e);
        if (!isPed) r.g.style.opacity = t > 0.86 ? f(1 - (t - 0.86) / 0.14) : '';
        if (t < 1) { run.raf = requestAnimationFrame(step); return; }
        run.raf = 0;
        if (!isPed) { r.g.setAttribute('data-gone', ''); r.gone = true; }
        if (r.route) r.route.setAttribute('data-done', '');
        run.timer = setTimeout(next, gap);
      };
      run.raf = requestAnimationFrame(step);
    };
    next();
  });
}

export function resetScene(svg) {
  const st = STATE && svg ? STATE.get(svg) : null;
  if (!st) return;
  stopRun(st);
  st.parked = {};
  for (const r of st.actors) restore(r);
}

// ------------------------------------------------------------------------------------------
// validation (pure; safe in Node)
// ------------------------------------------------------------------------------------------
export function validateScene(spec) {
  const out = [];
  const P = (msg) => { if (!out.includes(msg)) out.push(msg); };
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return ['The scene must be an object.'];
  for (const k of Object.keys(spec)) if (!['center', 'arms', 'actors', 'alt'].includes(k)) P(`Unknown scene key "${k}" (allowed: center, arms, actors, alt).`);
  if (spec.center !== undefined && spec.center !== 'plain' && spec.center !== 'roundabout') P('"center" must be "plain" or "roundabout".');
  const round = spec.center === 'roundabout';

  const armsOk = spec.arms && typeof spec.arms === 'object' && !Array.isArray(spec.arms);
  const armIds = armsOk ? Object.keys(spec.arms) : [];
  if (!armsOk) P('"arms" must be an object with 3 or 4 of N, E, S, W.');
  else {
    if (armIds.some((a) => !ARM_IDS.includes(a))) P(`Unknown arm "${armIds.find((a) => !ARM_IDS.includes(a))}" (use N, E, S, W).`);
    const n = armIds.filter((a) => ARM_IDS.includes(a)).length;
    if (n < 3 || n > 4) P(`A scene needs 3 or 4 arms, found ${n}.`);
  }
  const has = (a) => armsOk && ARM_IDS.includes(a) && Object.prototype.hasOwnProperty.call(spec.arms, a);
  const armOf = (a) => (has(a) && spec.arms[a] && typeof spec.arms[a] === 'object' ? spec.arms[a] : {});
  let prio = 0;
  for (const id of armIds.filter((a) => ARM_IDS.includes(a))) {
    const arm = spec.arms[id];
    if (!arm || typeof arm !== 'object' || Array.isArray(arm)) { P(`Arm ${id} must be an object (use {} for a plain arm).`); continue; }
    for (const k of Object.keys(arm)) if (!['surface', 'signs', 'sharkTeeth', 'stopLine', 'zebra', 'light', 'priority', 'oneWay'].includes(k)) P(`Arm ${id}: unknown key "${k}".`);
    if (arm.surface !== undefined && !SURFACE_IDS.includes(arm.surface)) P(`Arm ${id}: surface must be one of ${SURFACE_IDS.join(', ')}.`);
    if (arm.light !== undefined && !LIGHT_IDS.includes(arm.light)) P(`Arm ${id}: light must be one of ${LIGHT_IDS.join(', ')}.`);
    if (arm.oneWay !== undefined && arm.oneWay !== 'in' && arm.oneWay !== 'out') P(`Arm ${id}: oneWay must be "in" or "out".`);
    for (const k of ['sharkTeeth', 'stopLine', 'zebra', 'priority']) if (arm[k] !== undefined && typeof arm[k] !== 'boolean') P(`Arm ${id}: ${k} must be true or false.`);
    if (arm.signs !== undefined) {
      if (!Array.isArray(arm.signs) || arm.signs.length > 2) P(`Arm ${id}: signs must be an array of at most 2 sign codes.`);
      else for (const c of arm.signs) if (typeof c !== 'string' || !SIGN_RE.test(c)) P(`Arm ${id}: "${c}" is not a valid sign code.`);
    }
    if (arm.priority === true) prio++;
  }
  if (prio === 1) P('Only one arm has priority: true; a priority road needs at least two arms.');

  if (!Array.isArray(spec.actors) || spec.actors.length < 1 || spec.actors.length > 5) P('"actors" must be an array of 1 to 5 actors.');
  const seen = new Set();
  let you = 0;
  for (const ac of Array.isArray(spec.actors) ? spec.actors : []) {
    if (!ac || typeof ac !== 'object' || Array.isArray(ac)) { P('Every actor must be an object.'); continue; }
    const id = ac.id;
    const w = `Actor ${id}`;
    if (typeof id !== 'string' || !/^[A-E]$/.test(id)) P(`Actor id "${id}" must be a single capital letter A–E.`);
    if (seen.has(id)) P(`Duplicate actor id ${id}.`);
    seen.add(id);
    for (const k of Object.keys(ac)) if (!['id', 'kind', 'you', 'from', 'to', 'cross', 'walk', 'signals', 'indicator', 'onRoundabout', 'at'].includes(k)) P(`${w}: unknown key "${k}".`);
    if (!KIND_IDS.includes(ac.kind)) P(`${w}: unknown kind "${ac.kind}".`);
    if (ac.you !== undefined && typeof ac.you !== 'boolean') P(`${w}: you must be true or false.`);
    if (ac.you === true) you++;
    if (ac.indicator !== undefined && !['left', 'right', 'none'].includes(ac.indicator)) P(`${w}: indicator must be "left", "right" or "none".`);
    if (ac.signals !== undefined && typeof ac.signals !== 'boolean') P(`${w}: signals must be true or false.`);
    if (ac.signals === true && !['ambulance', 'police', 'fire'].includes(ac.kind)) P(`${w}: signals can only be drawn on an ambulance, police car or fire engine.`);
    if (ac.kind === 'pedestrian') {
      if (!has(ac.cross)) P(`${w} (pedestrian): "cross" must be an existing arm.`);
      if (!ARM_IDS.includes(ac.walk)) P(`${w} (pedestrian): "walk" must be N, E, S or W.`);
      else if (has(ac.cross) && isVert(ac.cross) === isVert(ac.walk)) P(`${w} (pedestrian): the walk direction ${ac.walk} does not cross arm ${ac.cross}.`);
      if (ac.onRoundabout) P(`${w}: a pedestrian cannot be onRoundabout.`);
    } else if (ac.onRoundabout) {
      if (!round) P(`${w}: onRoundabout needs center "roundabout".`);
      if (!has(ac.at)) P(`${w}: "at" must be an existing arm.`);
      if (!has(ac.to)) P(`${w}: "to" must be an existing arm.`);
      if (ac.from !== undefined) P(`${w}: an actor that is onRoundabout has no "from".`);
      if (has(ac.to) && armOf(ac.to).oneWay === 'in') P(`${w}: leaves by arm ${ac.to}, which is one-way towards the junction.`);
    } else {
      if (!has(ac.from)) P(`${w}: "from" must be an existing arm.`);
      if (!has(ac.to)) P(`${w}: "to" must be an existing arm.`);
      if (has(ac.from) && ac.from === ac.to && !round) P(`${w}: "from" and "to" are the same arm.`);
      if (has(ac.from) && armOf(ac.from).oneWay === 'out') P(`${w}: comes from arm ${ac.from}, which is one-way away from the junction.`);
      if (has(ac.to) && armOf(ac.to).oneWay === 'in') P(`${w}: drives into arm ${ac.to}, which is one-way towards the junction.`);
      if (has(ac.from) && armOf(ac.from).surface === 'cyclepath' && !['bicycle', 'moped'].includes(ac.kind)) P(`${w}: a ${ac.kind} cannot come from a cycle path.`);
      if (has(ac.to) && armOf(ac.to).surface === 'cyclepath' && !['bicycle', 'moped'].includes(ac.kind)) P(`${w}: a ${ac.kind} cannot drive onto a cycle path.`);
    }
  }
  if (you > 1) P('Only one actor may have you: true.');
  if (typeof spec.alt !== 'string' || spec.alt.trim().length < 30) P('"alt" is required: describe the whole scene in words (at least 30 characters).');

  if (!out.length) { // layout problems (things that cannot be drawn without overlap)
    try { for (const note of buildModel(spec).notes) P(note); } catch (e) { P(`The scene cannot be drawn: ${e && e.message ? e.message : e}`); }
  }
  return out;
}

// for tests and tools: the computed layout (no DOM needed)
export function _layout(spec) { return buildModel(spec); }
export function _markup(spec, opts = {}) { return buildMarkup(buildModel(spec), opts); }
