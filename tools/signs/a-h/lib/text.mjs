// Text as outlines. Glyphs come from glyphs.json (Overpass, SIL OFL 1.1 — a "Highway Gothic"
// style road-sign typeface), so digits and letters look the same on every device and the SVG
// files need no font.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DATA = JSON.parse(readFileSync(join(here, '..', 'glyphs.json'), 'utf8'));

const fmt = (v, dec) => { const m = 10 ** dec; const s = (Math.round(v * m) / m).toString(); return s === '-0' ? '0' : s; };

/**
 * Lay out a string and return { d, width, x1, x2 }.
 *  h       cap height in viewBox units (the height of "H" or of a digit)
 *  x, y    anchor position; y is the baseline
 *  anchor  'start' | 'middle' | 'end'
 *  font    'semi' | 'bold' | 'heavy'
 *  sx      horizontal stretch (1 = as designed, <1 = condensed)
 *  track   extra letter-spacing as a fraction of the cap height
 */
export function textPath(str, { h, x = 0, y = 0, anchor = 'middle', font = 'bold', sx = 1, track = 0 } = {}) {
  const f = DATA.fonts[font];
  const s = h / f.capHeight;
  const tr = track * f.capHeight;
  const chars = [...str];
  // optical width: from the left edge of the first glyph's ink to the right edge of the last one
  let pen = 0; const pos = [];
  chars.forEach((ch, i) => { const g = f.glyphs[ch]; if (!g) throw new Error(`glyph "${ch}" not in glyphs.json`); pos.push(pen); pen += g.adv + (i < chars.length - 1 ? tr : 0); });
  const first = f.glyphs[chars[0]], last = f.glyphs[chars[chars.length - 1]];
  const inkL = first.x1, inkR = pos[pos.length - 1] + last.x2;
  const width = (inkR - inkL) * s * sx;
  const x0 = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  const dec = s * 2000 > 60 ? 1 : 2;
  const X = (gx, p) => fmt(x0 + (gx + p - inkL) * s * sx, dec);
  const Y = gy => fmt(y - gy * s, dec);
  let d = '';
  chars.forEach((ch, i) => {
    const g = f.glyphs[ch]; let lx = null, ly = null;
    for (const c of g.c) {
      if (c[0] === 'Z') { d += 'Z'; continue; }
      const ex = X(c[c.length - 2], pos[i]), ey = Y(c[c.length - 1]);
      if (c[0] === 'L' && ex === lx && ey === ly) continue;        // drop zero-length segments
      if (c[0] === 'M' || c[0] === 'L') d += `${c[0]}${ex} ${ey}`;
      else if (c[0] === 'Q') d += `Q${X(c[1], pos[i])} ${Y(c[2])} ${ex} ${ey}`;
      else d += `C${X(c[1], pos[i])} ${Y(c[2])} ${X(c[3], pos[i])} ${Y(c[4])} ${ex} ${ey}`;
      lx = ex; ly = ey;
    }
  });
  return { d, width, x1: x0, x2: x0 + width };
}

/** Convenience: filled text. With opts.maxW the text is condensed (never stretched) to fit that width. */
export function text(str, fill, opts) {
  let o = opts;
  if (opts.maxW) {
    const natural = textPath(str, { ...opts, x: 0, y: 0 }).width;
    if (natural > opts.maxW) o = { ...opts, sx: (opts.sx || 1) * opts.maxW / natural };
  }
  return `<path d="${textPath(str, o).d}" fill="${fill}"/>`;
}

/** Measure only. */
export function textWidth(str, opts) { return textPath(str, { ...opts, x: 0, y: 0 }).width; }
