#!/usr/bin/env node
// Builds the traffic signs of series A–H (RVV 1990, Appendix 1) for Voorrang.
//
//   node tools/signs/a-h/build.mjs            write assets/signs/<CODE>.svg and data/signs/a-h.json
//   node tools/signs/a-h/build.mjs --check    build in memory only and report problems
//
// No dependencies. Structure:
//   lib/geometry.mjs    colours and sign bodies (ring, disc, triangle, octagon, diamond, plates, arrows)
//   lib/pictograms.mjs  pictogram library (car, lorry, bus, tractor, bicycle, moped, people, ...)
//   lib/text.mjs        digits and letters as outlines (glyphs.json, from the open Overpass typeface)
//   signs.mjs           one definition per sign code
//   meta.mjs            names, meanings, Dutch descriptions and exam tips
//   contact.mjs         contact sheets for visual review (needs Playwright; optional)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIGNS } from './signs.mjs';
import { svgDoc } from './lib/geometry.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..', '..');
const check = process.argv.includes('--check');

/** Natural order of sign codes: A1, A1-30, …, A2, …, C7, C7a, C7b, C8 … */
export function codeKey(code) {
  const m = /^([A-L])(\d+)([a-z]?)(?:-(.+))?$/.exec(code);
  const v = m[4] || '';
  const num = /^\d+/.test(v) ? parseInt(v, 10) : 0;
  return [m[1], String(m[2]).padStart(3, '0'), m[3] || ' ', v ? '1' : '0', String(num).padStart(4, '0'), v].join('|');
}
export const sortCodes = codes => [...codes].sort((a, b) => codeKey(a) < codeKey(b) ? -1 : 1);

/** Shorten numbers in path data and transforms ("15.500" -> "15.5"). */
const tidy = svg => svg.replace(/-?\d+\.\d+/g, m => String(parseFloat(m)));

export function buildAll(names = {}) {
  const out = {};
  for (const code of sortCodes(Object.keys(SIGNS))) {
    const s = SIGNS[code];
    out[code] = { svg: tidy(svgDoc(s.fn(), s.w, s.h, names[code] ? `${code}: ${names[code]}` : code)), w: s.w, h: s.h };
  }
  return out;
}

async function main() {
  let META = null;
  try { META = (await import('./meta.mjs')).META; } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
  const names = META ? Object.fromEntries(Object.entries(META).map(([k, v]) => [k, v.name])) : {};
  const built = buildAll(names);
  const codes = Object.keys(built);
  const problems = [];

  for (const code of codes) {
    const { svg } = built[code];
    const size = Buffer.byteLength(svg);
    if (size >= 12 * 1024) problems.push(`${code}: ${size} bytes (limit 12 KB)`);
    if (/<script|<image|href=|<text|url\(/i.test(svg)) problems.push(`${code}: forbidden content`);
    if (/NaN|undefined|Infinity/.test(svg)) problems.push(`${code}: bad number in output`);
  }

  let json = null;
  if (META) {
    for (const code of codes) if (!META[code]) problems.push(`${code}: no metadata`);
    for (const code of Object.keys(META)) if (!built[code]) problems.push(`${code}: metadata without a drawing`);
    const seen = new Map();
    json = codes.filter(c => META[c]).map(code => {
      const m = META[code];
      if (seen.has(m.name)) problems.push(`${code}: name "${m.name}" also used by ${seen.get(m.name)}`);
      seen.set(m.name, code);
      if (m.name.length > 40) problems.push(`${code}: name longer than 40 characters`);
      for (const k of ['name', 'meaning', 'nl', 'shape', 'tip']) if (!m[k]) problems.push(`${code}: ${k} missing`);
      if (![1, 2, 3].includes(m.exam)) problems.push(`${code}: exam must be 1–3`);
      for (const c of m.confusedWith || []) if (/^[A-H]/.test(c) && !built[c]) problems.push(`${code}: confusedWith "${c}" does not exist`);
      return {
        code, series: code[0], file: `assets/signs/${code}.svg`,
        name: m.name, meaning: m.meaning, nl: m.nl, shape: m.shape,
        confusedWith: m.confusedWith || [], tip: m.tip, exam: m.exam,
      };
    });
  }

  if (!check) {
    mkdirSync(join(ROOT, 'assets/signs'), { recursive: true });
    for (const code of codes) writeFileSync(join(ROOT, 'assets/signs', `${code}.svg`), built[code].svg);
    if (json) {
      mkdirSync(join(ROOT, 'data/signs'), { recursive: true });
      writeFileSync(join(ROOT, 'data/signs/a-h.json'), JSON.stringify(json, null, 2) + '\n');
    }
  }
  const sizes = codes.map(c => Buffer.byteLength(built[c].svg));
  console.log(`${codes.length} signs ${check ? 'checked' : 'written'}; largest ${Math.max(...sizes)} bytes, total ${Math.round(sizes.reduce((a, b) => a + b, 0) / 1024)} KB` +
    (json ? `; metadata for ${json.length}` : '; no meta.mjs yet'));
  if (problems.length) { console.log(problems.map(p => 'PROBLEM ' + p).join('\n')); process.exit(1); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
