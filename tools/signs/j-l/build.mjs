#!/usr/bin/env node
// Builds the sign SVGs of series J, K, L and the sub-plates (OB...), plus data/signs/j-l.json.
//   node tools/signs/j-l/build.mjs            write everything
//   node tools/signs/j-l/build.mjs --check    build in memory, report sizes, write nothing
// No dependencies. Lettering comes from glyphs.json (see extract-glyphs.mjs).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svgDoc } from './lib/svg.mjs';
import { beginDoc, endDoc } from './lib/text.mjs';
import { J } from './signs-j.mjs';
import { K } from './signs-k.mjs';
import { L } from './signs-l.mjs';
import { OB, OB_SIZE } from './signs-ob.mjs';
import { META } from './meta.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const check = process.argv.includes('--check');
const LIMIT = 12 * 1024, SWITCH = 9500;

// code -> [drawFn, {w,h}]
const defs = new Map();
for (const [code, fn] of Object.entries(J)) defs.set(code, [fn, { w: 200, h: 200 }]);
for (const [code, [fn, size]] of Object.entries(K)) defs.set(code, [fn, size || { w: 200, h: 200 }]);
for (const [code, [fn, size]] of Object.entries(L)) defs.set(code, [fn, size || { w: 200, h: 200 }]);
for (const [code, fn] of Object.entries(OB)) defs.set(code, [fn, OB_SIZE]);

function render(code, mode) {
  const [fn, size] = defs.get(code);
  beginDoc(code, mode);
  const body = fn();
  const title = META[code] ? `${code.startsWith('OB') ? 'Sub-plate' : code}: ${META[code].name}` : code;
  return svgDoc(endDoc() + body, { ...size, title });
}

export function buildAll() {
  const out = new Map();
  for (const code of defs.keys()) {
    let svg = render(code, 'plain');
    if (Buffer.byteLength(svg) > SWITCH) svg = render(code, 'use'); // repeated glyphs stored once
    out.set(code, svg);
  }
  return out;
}

const series = code => code.startsWith('OB') ? 'OB' : code[0];
const all = buildAll();
let problems = 0, total = 0, max = ['', 0];
mkdirSync(join(ROOT, 'assets/signs'), { recursive: true });
mkdirSync(join(ROOT, 'data/signs'), { recursive: true });
for (const [code, svg] of all) {
  const bytes = Buffer.byteLength(svg);
  total += bytes;
  if (bytes > max[1]) max = [code, bytes];
  if (bytes > LIMIT) { problems++; console.log(`TOO BIG  ${code}: ${bytes} bytes`); }
  if (/<script|<image|<text|href="(?!#)/.test(svg)) { problems++; console.log(`FORBIDDEN CONTENT  ${code}`); }
  if (!check) writeFileSync(join(ROOT, 'assets/signs', `${code}.svg`), svg);
}

const data = [];
for (const code of all.keys()) {
  const m = META[code];
  if (!m) { problems++; console.log(`NO METADATA  ${code}`); continue; }
  if (m.name.length > 40) { problems++; console.log(`NAME TOO LONG  ${code}: ${m.name.length}`); }
  for (const c of m.confusedWith || []) if (!all.has(c) && !/^[A-H]\d/.test(c)) { problems++; console.log(`UNKNOWN confusedWith  ${code}: ${c}`); }
  data.push({ code, series: series(code), file: `assets/signs/${code}.svg`, name: m.name, meaning: m.meaning, nl: m.nl, shape: m.shape, confusedWith: m.confusedWith || [], tip: m.tip, exam: m.exam });
}
for (const code of Object.keys(META)) if (!all.has(code)) { problems++; console.log(`METADATA WITHOUT SIGN  ${code}`); }
const names = new Map();
for (const d of data) { if (names.has(d.name)) { problems++; console.log(`DUPLICATE NAME  ${d.code} / ${names.get(d.name)}: ${d.name}`); } names.set(d.name, d.code); }
if (!check) writeFileSync(join(ROOT, 'data/signs/j-l.json'), JSON.stringify(data, null, 2) + '\n');

const count = s => [...all.keys()].filter(c => series(c) === s).length;
console.log(`${all.size} signs (J ${count('J')}, K ${count('K')}, L ${count('L')}, OB ${count('OB')}), ${total} bytes in total, largest ${max[0]} ${max[1]} bytes${check ? ' (check only, nothing written)' : ''}`);
if (problems) { console.log(`${problems} problem(s)`); process.exit(1); }
