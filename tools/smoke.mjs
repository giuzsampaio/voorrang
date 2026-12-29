#!/usr/bin/env node
// Smoke test of the core app against tools/fixtures/. Usage: node tools/smoke.mjs
// Fails on console errors, uncaught exceptions, unexpected 404s or horizontal overflow.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8101;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/803165973967/scratchpad/core/shots';
mkdirSync(SHOTS, { recursive: true });

// files that other people write later; the app must cope without them
const OPTIONAL = [/\/sw\.js/, /manifest\.webmanifest/, /js\/core\/player\.js/, /js\/views\/(?!_stub|home|learn|lesson|settings)\w+\.js/,
  /data\/(topics|extra|signs)\//, /data\/audio-index\.json/, /assets\/(icons|signs)\//, /favicon/];

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

function watch(page, label) {
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`[${label}] console: ${m.text()}`); });
  page.on('pageerror', e => problems.push(`[${label}] exception: ${e.message}`));
  page.on('response', r => {
    const u = r.url();
    const fixtureMiss = /tools\/fixtures\//.test(u) && !/data\/topics\/(signs|speed|parking|hazards|vehicle|law)\//.test(u);
    if (r.status() >= 400 && (fixtureMiss || !OPTIONAL.some(re => re.test(u)))) problems.push(`[${label}] HTTP ${r.status()} ${u}`);
  });
  page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) problems.push(`[${label}] external request ${r.url()}`); });
}

async function shot(page, name, { full = false } = {}) {
  await page.waitForTimeout(450);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `${name}: page is ${overflow}px wider than the screen`);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: full });
}

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + 'index.html')).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch();

  for (const run of [{ name: 'light', width: 412, height: 915, scheme: 'light' }, { name: 'dark360', width: 360, height: 780, scheme: 'dark' }]) {
    const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, deviceScaleFactor: 1, colorScheme: run.scheme, hasTouch: true });
    const page = await context.newPage();
    watch(page, run.name);
    const n = s => `${run.name}-${s}`;
    const click = sel => page.locator(sel).first().click();
    const next = () => click('.actionbar .btn--primary');

    await page.goto(`${BASE}index.html?fixture=1`);
    await page.waitForSelector('.ob');
    await shot(page, n('01-onboarding'));
    await next();
    await page.fill('#ob-date', new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10));
    await shot(page, n('02-onboarding-plan'));
    await next();
    await shot(page, n('03-onboarding-how'));
    await next();
    await page.waitForSelector('.hero');
    check(/29|30|31/.test(await page.textContent('.hero__count')), 'home: countdown missing');
    await shot(page, n('04-home'), { full: true });
    await shot(page, n('04-home-fold'));

    await click('.tab[data-tab="learn"]');
    await page.waitForSelector('.node');
    await shot(page, n('05-learn'), { full: true });

    await click('.node[data-lesson="priority-l01"]');
    await page.waitForSelector('.lesson__page');
    let pageNo = 0;
    while (!(await page.locator('.q').count())) {
      await page.waitForTimeout(250);
      await shot(page, n(`06-lesson-p${++pageNo}`));
      await next();
      check(pageNo < 20, 'lesson never reaches the quiz');
      if (pageNo >= 20) break;
    }

    const seen = new Set();
    for (let i = 0; i < 7; i++) {
      await page.waitForSelector('.q:not(.is-answered)');
      const { id, type } = await page.$eval('.q', el => ({ id: el.dataset.qid, type: el.dataset.type }));
      seen.add(type);
      if (type === 'order' || type === 'pick') await page.waitForSelector('.q svg [data-actor]');
      await shot(page, n(`07-${id}-ask`));
      const option = text => page.locator('.opt', { has: page.locator('.opt__label', { hasText: new RegExp(`^${text}$`) }) }).click();
      if (id === 'priority-q001') await option('You');                        // a wrong answer, to see that state
      else if (id === 'priority-q002') await option('No');
      else if (id === 'priority-q003') { await option('A cyclist'); await option('A rider on a horse'); await click('.q__confirm'); }
      else if (id === 'priority-q004') { await click('.num__key[data-key="5"]'); await click('.q__confirm'); }
      else if (id === 'priority-q005') await click('.q svg g[data-actor="A"] .vr-tag');
      else if (id === 'priority-q006') {
        await page.locator('.q svg g[data-actor="B"]').focus(); await page.keyboard.press('Enter');   // keyboard on the picture
        await click('.actor[data-actor="A"]'); await click('.q__confirm');
      } else await option('Give way');
      await page.waitForSelector('.q.is-answered');
      const right = await page.$eval('.q', el => el.classList.contains('is-correct'));
      check(right === (id !== 'priority-q001'), `${id}: marked ${right ? 'correct' : 'wrong'}`);
      await shot(page, n(`07-${id}-answered`), { full: true });
      if (await page.locator('.fb__play').count()) { await click('.fb__play'); await page.waitForTimeout(600); }
      await click('.q__nextbtn');
    }
    check(seen.size === 6, `only these question types were answered: ${[...seen]}`);

    await page.waitForSelector('.result');
    await page.waitForTimeout(1800);
    // a level-up dialog may be open
    while (await page.locator('dialog[open]').count()) { await click('dialog[open] .btn'); await page.waitForTimeout(300); }
    check((await page.textContent('.result__stats')).includes('6/7'), 'result: score should be 6/7');
    await page.waitForTimeout(3500);
    await shot(page, n('08-result'));

    await page.goto(`${BASE}index.html#/home`);
    await page.waitForSelector('.hero');
    await page.waitForTimeout(600);
    await shot(page, n('09-home-after'), { full: true });
    await click('.iconbtn[href="#/settings"]');
    await page.waitForSelector('#set-date');
    await shot(page, n('10-settings'), { full: true });
    await click('.seg__opt[data-value="dark"]');
    check(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'theme switch did not apply');
    await click('.seg__opt[data-value="auto"]');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByText('Export progress').click()]);
    check(/voorrang-progress-.*\.json/.test(download.suggestedFilename()), 'export: unexpected file name');
    await page.getByText('Reset progress').click();
    await page.waitForSelector('dialog[open]');
    await shot(page, n('11-reset-dialog'));
    await page.getByRole('button', { name: 'Cancel' }).click();

    // progress survives a reload, and every route renders something (view or stub)
    await page.reload();
    await page.waitForSelector('#set-date');
    check(await page.evaluate(() => JSON.parse(localStorage.getItem('voorrang:v1:fixture')).xp > 0), 'progress was not saved');
    for (const route of ['practice', 'quiz?mode=quick', 'exam', 'cards', 'signs', 'signgame', 'story', 'traps', 'glossary', 'audio', 'stats', 'lesson/nope', 'lesson/strategy-l01']) {
      await page.evaluate(r => { location.hash = `#/${r}`; }, route);
      await page.waitForSelector(`.screen[data-route="${route.split(/[?/]/)[0]}"] > *:not(.skel):not(.skel-lines)`);
    }
    await page.evaluate(() => { location.hash = '#/stats'; });
    await page.waitForSelector('.screen[data-route="stats"] > *');
    await shot(page, n('12-stats'));
    await page.goBack();
    await page.waitForSelector('.screen[data-route="lesson"] .lesson__page');
    await context.close();
  }
} catch (e) {
  problems.push(`test stopped: ${e.message}`);
} finally {
  await browser?.close();
  server.kill();
}

if (problems.length) { console.error(`SMOKE FAILED (${problems.length})\n- ${problems.join('\n- ')}`); process.exit(1); }
console.log(`SMOKE OK. Screenshots in ${SHOTS}`);
