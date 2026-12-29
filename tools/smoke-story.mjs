#!/usr/bin/env node
// Smoke test of story, trap lab and glossary against the real content. Usage: node tools/smoke-story.mjs
// Fails on console errors, uncaught exceptions, HTTP errors or horizontal overflow.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8113;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/803165973967/scratchpad/v3/shots';
mkdirSync(SHOTS, { recursive: true });

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };
// files owned by others that may not exist yet
const OPTIONAL = [/\/sw\.js/, /manifest\.webmanifest/, /audio-index\.json/, /assets\/icons\//, /favicon/, /data\/topics\/law\/story\.json/, /js\/core\/player\.js/];

async function shot(page, name, { full = false } = {}) {
  await page.waitForTimeout(500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `${name}: page is ${overflow}px wider than the screen`);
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
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`[${run.name}] console: ${m.text()}`); });
    page.on('pageerror', e => problems.push(`[${run.name}] exception: ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && !OPTIONAL.some(re => re.test(r.url()))) problems.push(`[${run.name}] HTTP ${r.status()} ${r.url()}`); });
    const n = s => `${run.name}-${s}`;
    const click = sel => page.locator(sel).first().click();
    const go = hash => page.evaluate(h => { location.hash = h; }, hash);

    await page.goto(`${BASE}index.html?fixture=0#/story`);
    await page.waitForSelector('.route');
    await shot(page, n('story-overview'), { full: true });

    // one whole chapter; the first choice is answered wrongly on purpose
    await click('.stop__card[data-topic="priority"]');
    await page.waitForSelector('.story__page');
    const chapter = await page.evaluate(() => fetch('data/topics/priority/story.json').then(r => r.json()));
    let wrongDone = false, right = 0;
    for (let i = 0; i < chapter.scenes.length; i++) {
      const sc = chapter.scenes[i];
      await page.waitForFunction(t => document.querySelector('.story__text')?.textContent.startsWith(t), sc.narration[0].replace(/\*/g, '').slice(0, 30));
      if (i === 0) await shot(page, n('story-scene'), { full: true });
      if (sc.choice) {
        const pick = sc.choice.options.findIndex(o => (wrongDone ? o.correct : !o.correct));
        if (wrongDone) right += 1;
        await click(`.story__choice .opt[data-i="${pick}"]`);
        await page.waitForSelector('.outcome');
        if (!wrongDone) { await shot(page, n('story-wrong'), { full: true }); wrongDone = true; }
      }
      if (i === 1) {   // leaving and coming back resumes on the same scene
        await page.reload();
        await page.waitForSelector('.story__page');
      }
      await click('.story__next');
    }
    await page.waitForSelector('.story__take');
    const total = chapter.scenes.filter(s => s.choice).length;
    check((await page.textContent('.result__stats')).includes(`${right}/${total}`), 'debrief: wrong score');
    await page.waitForTimeout(3200);
    while (await page.locator('dialog[open]').count()) { await click('dialog[open] .btn'); await page.waitForTimeout(300); }
    await shot(page, n('story-debrief'), { full: true });
    await go('#/story');
    await page.waitForSelector('.stop.is-done');
    await go('#/story?topic=signs');
    await page.waitForSelector('.story__page');
    await shot(page, n('story-signs'));

    await go('#/traps');
    await page.waitForSelector('.trapcard');
    check(await page.locator('.trapcard').count() === 16, 'trap lab: expected 16 patterns');
    await shot(page, n('traps'));
    await click('.trapcard[data-trap="priority-illusion"]');
    await page.waitForSelector('.trapq .q');
    await shot(page, n('trap-detail'), { full: true });
    check((await page.getAttribute('a.btn--primary', 'href')) === '#/quiz?mode=trap&trap=priority-illusion', 'trap detail: drill link');

    await go('#/traps?play=1');
    for (let i = 0; i < 10; i++) {
      await page.waitForSelector('.game__choose .opt:not([disabled])');
      if (i === 0) await shot(page, n('game-ask'), { full: true });
      await click('.game__choose .opt');
      await page.waitForSelector('.answerbox');
      if (i === 0) await shot(page, n('game-answered'), { full: true });
      await click('.game__next');
    }
    await page.waitForSelector('.result');
    await shot(page, n('game-result'));

    await go('#/glossary');
    await page.waitForSelector('.gl');
    await shot(page, n('glossary'));
    await page.fill('#gl-q', 'uitgezon');
    check(/uitgezonderd/.test(await page.textContent('.gllist li:first-child')), 'glossary: Dutch search');
    await page.fill('#gl-q', 'except');
    check(await page.locator('.gl').count() >= 2, 'glossary: English search');
    await shot(page, n('glossary-search'));
    await page.fill('#gl-q', 'zzzz');
    check(await page.locator('.gl').count() === 0, 'glossary: empty result');
    await page.fill('#gl-q', '');
    await click('.glchips .chip[data-where="parking"]');
    check(await page.locator('.gl').count() > 5, 'glossary: group filter');

    await go('#/glossary?play=1');
    for (let i = 0; i < 10; i++) {
      await page.waitForSelector('.opt:not([disabled])');
      await click('.opt');
      if (i === 0) await shot(page, n('word-answered'));
      await click('.game__next');
    }
    await page.waitForSelector('.result');
    await shot(page, n('word-result'));
    await context.close();
  }
} catch (e) {
  problems.push(`test stopped: ${e.message.split('\n').slice(0, 6).join(' ')}`);
} finally {
  await browser?.close();
  server.kill();
}

if (problems.length) { console.error(`SMOKE FAILED (${problems.length})\n- ${problems.join('\n- ')}`); process.exit(1); }
console.log(`SMOKE OK. Screenshots in ${SHOTS}`);
