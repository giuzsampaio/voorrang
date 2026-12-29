#!/usr/bin/env node
// One-off helper: turns the glyph outlines of an open-licensed font into glyphs.json so that
// build.mjs has no dependencies and every sign uses identical letter shapes (paths, no <text>).
//
// Font: Overpass Bold (Delve Withrington / Red Hat), SIL Open Font License 1.1 —
// an open design based on Highway Gothic, close to the lettering on Dutch road signs.
//
// Usage (in a scratch dir, not in the repo):
//   npm i opentype.js wawoff2 @fontsource/overpass
//   node extract-glyphs.mjs <dir-with-node_modules> <out.json>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const base = resolve(process.argv[2] || '.');
const out = resolve(process.argv[3] || 'glyphs.json');
const require = createRequire(join(base, 'noop.js'));
const opentype = require('opentype.js');
const wawoff = require('wawoff2');

const CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;!?()/-+%\'';
const EM = 1000;

async function load(weight) {
  const woff2 = readFileSync(join(base, `node_modules/@fontsource/overpass/files/overpass-latin-${weight}-normal.woff2`));
  const ttf = Buffer.from(await wawoff.decompress(woff2));
  return opentype.parse(ttf.buffer.slice(ttf.byteOffset, ttf.byteOffset + ttf.byteLength));
}

function glyphData(font, ch) {
  const k = EM / font.unitsPerEm;
  const g = font.charToGlyph(ch);
  const r = v => Math.round(v * k);
  let d = '', cx = 0, cy = 0, sx = 0, sy = 0, first = null;
  const rel = (x, y) => `${r(x) - cx}${r(y) - cy < 0 ? '' : ' '}${r(y) - cy}`.replace(/^(-?\d+) (\d)/, '$1 $2');
  for (const c of g.path.commands) {
    // font units are y-up; SVG is y-down
    const X = v => v, Y = v => -v;
    if (c.type === 'M') {
      if (first === null) { first = [r(X(c.x)), r(Y(c.y))]; }
      else d += `m${rel(X(c.x), Y(c.y))}`;
      cx = r(X(c.x)); cy = r(Y(c.y)); sx = cx; sy = cy;
    } else if (c.type === 'L') {
      d += `l${rel(X(c.x), Y(c.y))}`; cx = r(X(c.x)); cy = r(Y(c.y));
    } else if (c.type === 'Q') {
      d += `q${rel(X(c.x1), Y(c.y1))} ${rel(X(c.x), Y(c.y))}`; cx = r(X(c.x)); cy = r(Y(c.y));
    } else if (c.type === 'C') {
      d += `c${rel(X(c.x1), Y(c.y1))} ${rel(X(c.x2), Y(c.y2))} ${rel(X(c.x), Y(c.y))}`; cx = r(X(c.x)); cy = r(Y(c.y));
    } else if (c.type === 'Z') { d += 'z'; cx = sx; cy = sy; }
  }
  d = d.replace(/ -/g, '-');
  return { a: r(g.advanceWidth), p: first, d };
}

const font = await load('700');
const glyphs = {};
for (const ch of CHARS) glyphs[ch] = glyphData(font, ch);
const result = {
  font: 'Overpass Bold', license: 'SIL Open Font License 1.1', source: 'https://github.com/RedHatOfficial/Overpass',
  em: EM, cap: Math.round(font.tables.os2.sCapHeight * EM / font.unitsPerEm), xh: Math.round(font.tables.os2.sxHeight * EM / font.unitsPerEm),
  glyphs
};
writeFileSync(out, JSON.stringify(result));
console.log(`wrote ${out}: ${Object.keys(glyphs).length} glyphs, ${JSON.stringify(result).length} bytes`);
