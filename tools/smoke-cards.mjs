#!/usr/bin/env node
// Smoke test of the flashcards, sign library and sign games with the real data.
// Usage: node tools/smoke-cards.mjs   (screenshots: SHOTS=/some/dir)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8112;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS || join(tmpdir(), 'voorrang-shots');
mkdirSync(SHOTS, { recursive: true });

// content that other people may still be writing
const OPTIONAL = [/\/sw\.js/, /js\/core\/player\.js/, /css\/audio\.css/, /data\/topics\//, /data\/audio-index\.json/, /favicon/];

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

function watch(page, label) {
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`[${label}] console: ${m.text()}`); });
  page.on('pageerror', e => problems.push(`[${label}] exception: ${e.message}`));
  page.on('response', r => { if (r.status() >= 400 && !OPTIONAL.some(re => re.test(r.url()))) problems.push(`[${label}] HTTP ${r.status()} ${r.url()}`); });
  page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) problems.push(`[${label}] external request ${r.url()}`); });
}

async function shot(page, name, { full = false } = {}) {
  await page.waitForTimeout(550);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `${name}: page is ${overflow}px wider than the screen`);
  const stretched = await page.evaluate(() => [...document.querySelectorAll('img.sign__img')]
    .filter(i => i.complete && !i.naturalWidth).length);
  check(!stretched, `${name}: ${stretched} broken sign images`);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: full });
}

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + 'index.html')).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch();

  for (const run of [{ name: 'light', width: 412, height: 860, scheme: 'light' }, { name: 'dark360', width: 360, height: 740, scheme: 'dark' }]) {
    const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, colorScheme: run.scheme, hasTouch: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    watch(page, run.name);
    const n = s => `${run.name}-${s}`;
    const click = sel => page.locator(sel).first().click();
    const go = async (hash, sel) => { await page.goto(`${BASE}index.html?fixture=0${hash}`); await page.waitForSelector(sel); };
    const cards = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('voorrang:v1') || '{}').cards || {}).length);

    // --- flashcards ---
    await go('#/cards', '.fc-deck');
    await shot(page, n('01-decks'), { full: true });
    await click('.fc-deck[data-deck="priority"] .fc-deck__main');
    await page.waitForSelector('.fc-card');
    await shot(page, n('02-front'));
    await click('.fc-card');
    await page.waitForSelector('.fc-grade');
    await shot(page, n('03-back'));
    const first = await page.getAttribute('.fc-card', 'data-card');
    await click('.fc-grade--good');
    check((await page.getAttribute('.fc-card', 'data-card')) !== first, 'grading did not move on');
    await click('.appbar [aria-label="Undo last grade"]');
    check((await page.getAttribute('.fc-card', 'data-card')) === first, 'undo did not bring the card back');
    check((await cards()) === 0, 'an undone grade was recorded');
    for (let i = 0; i < 40 && (await page.locator('.fc-card').count()); i++) {
      await click('.fc-show');
      await click(i === 1 ? '.fc-grade--again' : i % 4 === 0 ? '.fc-grade--easy' : '.fc-grade--good');
    }
    await page.waitForSelector('.result');
    await shot(page, n('04-summary'), { full: true });
    await click('.actionbar__aux');
    await page.waitForSelector('.fc-deck');
    await page.waitForTimeout(600); // the store saves with a short delay
    check((await cards()) === 15, `expected 15 recorded cards, got ${await cards()}`);
    await go('#/cards?topic=roadsigns', '.fc-card');
    await shot(page, n('05-sign-front'));
    await page.keyboard.press(' ');
    await shot(page, n('06-sign-back'), { full: true });
    await go('#/cards?topic=words', '.fc-card');
    await click('.fc-card');
    await shot(page, n('07-word-back'));
    await go('#/cards?topic=roadsigns&mode=browse', '.fc-row');
    await shot(page, n('08-browse'));

    // --- sign library ---
    await go('#/signs', '.sg-tile');
    await shot(page, n('09-library'));
    await click('.sg-chips .chip:has-text("B · Priority")');
    check((await page.locator('.sg-tile').count()) === 7, 'series B should show 7 signs');
    await shot(page, n('10-library-b'));
    await click('.sg-tile[data-code="B6"]');
    await page.waitForSelector('.sg-detail .sg-pair');
    await shot(page, n('11-detail'));
    await page.evaluate(() => { document.querySelector('.sheet__content').scrollTop = 1e4; });
    await shot(page, n('12-detail-bottom'));
    await click('.sg-detail__nav .btn:has-text("Next")');
    await page.waitForFunction(() => document.querySelector('.sg-detail h3').textContent.includes('Stop'));
    await page.keyboard.press('Escape');
    await click('.sg-chips .chip:has-text("K · Direction")');
    await shot(page, n('13-library-wide'));
    await page.fill('.sg-search__input', 'zzzz');
    check(await page.locator('.sg-grid .empty').count() === 1, 'no empty state for a search without hits');

    // --- games ---
    await go('#/signgame', '.sg-mode');
    await shot(page, n('14-hub'), { full: true });
    for (const mode of ['name', 'find', 'duel']) {
      await go(`#/signgame?mode=${mode}`, '.sg-opt');
      await shot(page, n(`15-${mode}`));
      for (let q = 0; q < 10; q++) {
        // one wrong answer first, the rest right
        await click(`.sg-opt[data-correct="${q === 0 ? 0 : 1}"]`);
        await page.waitForSelector('.sg-fb');
        if (q === 0) await shot(page, n(`16-${mode}-wrong`), { full: true });
        await click('.sg-next');
      }
      await page.waitForSelector('.result');
      check((await page.textContent('.result')).includes('9/10'), `${mode}: score should be 9/10`);
      await shot(page, n(`17-${mode}-end`), { full: true });
    }
    await click('.sg-revise .row');
    await page.waitForSelector('.sg-detail h3');
    await page.keyboard.press('Escape');

    await page.clock.install();
    await go('#/signgame?mode=blitz', '.sg-start');
    await click('.sg-start');
    await page.waitForSelector('.sg-opt');
    for (let q = 0; q < 5; q++) {
      await click(`.sg-opt[data-correct="${q === 4 ? 0 : 1}"]`);
      if (q === 4) await shot(page, n('18-blitz'));
      await page.clock.runFor(2000);
    }
    await page.clock.runFor(61000);
    await page.waitForSelector('.result');
    await shot(page, n('19-blitz-end'), { full: true });
    check(await page.evaluate(() => JSON.parse(localStorage.getItem('voorrang:v1')).view.signgame.best.blitz > 0), 'blitz best not stored');
    await context.close();
  }
} catch (e) {
  problems.push(`smoke script: ${e.stack || e.message}`);
} finally {
  await browser?.close();
  server.kill();
}

if (problems.length) { console.error(`FAIL (${problems.length})\n${problems.join('\n')}`); process.exit(1); }
console.log(`OK. Screenshots in ${SHOTS}`);
