#!/usr/bin/env node
// Visual review helper (development only). Renders contact sheets of the generated signs and,
// next to each sign, the matching crop from the official catalogue pages, so the two can be
// compared by eye.
//
//   node tools/signs/a-h/contact.mjs <output dir> [series letters, e.g. AB]
//        [--codes=C6,C11] [--size=420] [--cols=3] [--tag=name]
//
// Needs Playwright (chromium) to be resolvable; it is only used here, never by build.mjs.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { buildAll } from './build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..', '..');
const outDir = process.argv[2];
if (!outDir) { console.error('usage: contact.mjs <output dir> [series] [--codes=..] [--size=..] [--cols=..] [--tag=..]'); process.exit(1); }
const only = (process.argv[3] && !process.argv[3].startsWith('--')) ? process.argv[3] : null;
const opt = name => { const a = process.argv.find(x => x.startsWith(`--${name}=`)); return a ? a.split('=')[1] : null; };
const pick = opt('codes') ? opt('codes').split(',') : null;      // e.g. --codes=C6,C11,G9
const COLS = Number(opt('cols') || 6);
const tag = opt('tag') || (pick ? 'pick' : only || 'all');
mkdirSync(outDir, { recursive: true });

// Where each catalogue sign sits on the scanned pages: [page, centre x, top y, bottom y].
const rowsOf = (page, y0, y1, xs, codes) => Object.fromEntries(codes.map((c, i) => [c, [page, xs[i], y0, y1]]));
const X6 = [228, 418, 608, 797, 987, 1177];
const CATALOGUE = {
  ...rowsOf('07', 288, 458, X6, ['A1', 'A2', 'A3', 'A4', 'A5']),
  ...rowsOf('07', 755, 915, X6, ['B1', 'B2', 'B3', 'B4', 'B5']),
  ...rowsOf('07', 1048, 1210, X6, ['B6', 'B7']),
  ...rowsOf('07', 1485, 1650, [228, 416, 604, 792, 980, 1168], ['C1', 'C2', 'C3', 'C4', 'C5', 'C6']),
  ...rowsOf('08', 212, 378, X6, ['C7', 'C7a', 'C7b', 'C8', 'C9', 'C10']),
  ...rowsOf('08', 662, 828, X6, ['C11', 'C12', 'C13', 'C14', 'C15', 'C16']),
  ...rowsOf('08', 1022, 1190, X6, ['C17', 'C18', 'C19', 'C20', 'C21', 'C22']),
  ...rowsOf('08', 1438, 1606, X6, ['C22a', 'C22b', 'C23-01', 'C23-02', 'C23-03']),
  ...rowsOf('09', 288, 456, X6, ['D1', 'D2', 'D3', 'D4', 'D5']),
  ...rowsOf('09', 648, 816, X6, ['D6', 'D7', 'D8']),
  ...rowsOf('09', 1155, 1325, X6, ['E1', 'E2', 'E3', 'E4', 'E5', 'E6']),
  ...rowsOf('09', 1452, 1622, [215, 378, 541, 705, 868, 1031, 1192], ['E7', 'E8', 'E9', 'E10', 'E11', 'E12', 'E13']),
  ...rowsOf('10', 288, 456, X6, ['F1', 'F2', 'F3', 'F4', 'F5', 'F6']),
  ...rowsOf('10', 590, 756, X6, ['F7', 'F8', 'F9', 'F10']),
  ...rowsOf('10', 1115, 1287, X6, ['G1', 'G2', 'G3', 'G4', 'G5', 'G6']),
  ...rowsOf('10', 1390, 1560, X6, ['G7', 'G8', 'G9', 'G10', 'G11', 'G12']),
  ...rowsOf('11', 212, 378, X6, ['G12a', 'G12b', 'G13', 'G14']),
  ...rowsOf('11', 700, 860, X6, ['H1', 'H2']),
};

const built = buildAll();
const codes = Object.keys(built).filter(c => pick ? pick.includes(c) : (!only || only.includes(c[0])));
const uri = svg => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const pageUri = {};
const page = p => pageUri[p] || (pageUri[p] = 'data:image/png;base64,' + readFileSync(join(ROOT, `sources/pages/signs-${p}.png`)).toString('base64'));

const BIG = Number(opt('size') || 190);
const cell = code => {
  const b = built[code]; const cat = CATALOGUE[code];
  let ref = '<div class="ref none"></div>';
  if (cat) {
    const [p, cx, y0, y1] = cat; const h = y1 - y0, w = 190, k = BIG / h;
    ref = `<div class="ref"><div style="width:${Math.round(w * k)}px;height:${BIG}px;background:url(${page(p)}) no-repeat;background-size:${1406 * k}px ${1988 * k}px;background-position:${-(cx - w / 2) * k}px ${-y0 * k}px"></div></div>`;
  }
  return `<div class="cell"><div class="code">${code}</div>${ref}<div class="mine"><img src="${uri(b.svg)}" style="height:${BIG}px"></div>` +
    `<div class="small"><img src="${uri(b.svg)}" style="height:48px"><img class="dark" src="${uri(b.svg)}" style="height:48px"><img src="${uri(b.svg)}" style="height:28px"></div></div>`;
};

const chunks = [];
const PER = COLS * 2;
for (let i = 0; i < codes.length; i += PER) chunks.push(codes.slice(i, i + PER));

const html = list => `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:10px;background:#fff;font:600 15px/1.2 Arial,sans-serif;width:1500px}
.grid{display:grid;grid-template-columns:repeat(${COLS},1fr);gap:8px}
.cell{border:1px solid #ccc;padding:5px;text-align:center}
.code{font-size:17px;margin-bottom:3px}
.ref,.mine{height:${BIG}px;display:flex;justify-content:center;align-items:center;margin-bottom:4px;overflow:hidden}
.ref.none{background:repeating-linear-gradient(45deg,#f3f3f3,#f3f3f3 6px,#fff 6px,#fff 12px)}
.small{display:flex;gap:10px;justify-content:center;align-items:center;background:#e9eef3;padding:4px}
.small .dark{background:#1b2430;padding:3px;border-radius:4px}
</style><div class="grid">${list.map(cell).join('')}</div>`;

const require = createRequire(existsSync('/opt/node-tools/node_modules') ? '/opt/node-tools/node_modules/x.js' : import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch();
const pg = await browser.newPage({ viewport: { width: 1520, height: 1000 }, deviceScaleFactor: 1 });
let n = 0;
for (const list of chunks) {
  const file = join(outDir, `sheet-${tag}-${String(++n).padStart(2, '0')}.html`);
  writeFileSync(file, html(list));
  await pg.goto(pathToFileURL(file).href);
  await pg.screenshot({ path: file.replace(/\.html$/, '.png'), fullPage: true });
  console.log(file.replace(/\.html$/, '.png'), list.join(' '));
}
await browser.close();
