#!/usr/bin/env node
// Renders contact sheets (PNG) of the generated signs for visual review.
//   node tools/signs/j-l/contact.mjs <out-dir> [filter-regex] [cell-px] [columns] [signs-per-sheet]
// Needs Playwright (dev tool only; not needed to build the signs).
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const outDir = resolve(process.argv[2] || '.');
const filter = new RegExp(process.argv[3] || '^(J|K|L|OB)');
const cell = +(process.argv[4] || 170);
const cols = +(process.argv[5] || 6);
const perSheet = +(process.argv[6] || 18);
mkdirSync(outDir, { recursive: true });

const order = c => { const m = c.match(/^([A-Z]+)(\d+)?([a-z]?)/); return [m[1], +(m[2] || 0), m[3] || '', c]; };
const files = readdirSync(join(ROOT, 'assets/signs')).filter(f => f.endsWith('.svg')).map(f => f.slice(0, -4))
  .filter(c => /^(J|K|L|OB)/.test(c) && filter.test(c))
  .sort((a, b) => { const x = order(a), y = order(b); return x[0].localeCompare(y[0]) || x[1] - y[1] || x[2].localeCompare(y[2]) || x[3].localeCompare(y[3]); });

const groups = {};
for (const c of files) (groups[c.startsWith('OB') ? 'OB' : c[0]] ||= []).push(c);

const browser = await chromium.launch();
for (const [name, codes] of Object.entries(groups)) {
  const per = Math.ceil(codes.length / Math.ceil(codes.length / perSheet));
  for (let i = 0, sheet = 1; i < codes.length; i += per, sheet++) {
    const part = codes.slice(i, i + per);
    const html = `<!doctype html><meta charset="utf-8"><style>
      body{margin:0;padding:10px;font:600 13px Arial,sans-serif;background:#eef0f3;display:grid;grid-template-columns:repeat(${cols},${cell + 14}px);gap:8px;width:${cols * (cell + 22)}px}
      .c{background:#fff;border-radius:6px;padding:6px;text-align:center}
      .c img.big{width:${cell}px;height:${cell}px;object-fit:contain;display:block}
      .c .row{display:flex;align-items:center;justify-content:space-between;margin-top:4px}
      .c img.small{width:48px;height:48px;object-fit:contain}
      .dark{background:#222;color:#fff}
    </style>` + part.map((c, k) => {
      const svg = readFileSync(join(ROOT, 'assets/signs', c + '.svg'), 'utf8');
      const uri = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
      return `<div class="c"><img class="big" src="${uri}"><div class="row"><span>${c}</span><img class="small" src="${uri}"></div></div>`;
    }).join('');
    const page = await browser.newPage({ viewport: { width: cols * (cell + 22) + 20, height: 400 }, deviceScaleFactor: 1 });
    await page.setContent(html);
    const file = join(outDir, `sheet-${name}-${sheet}.png`);
    await page.screenshot({ path: file, fullPage: true });
    await page.close();
    console.log(file, part.join(' '));
  }
}
await browser.close();
