#!/usr/bin/env node
// Smoke test of practice hub, quiz and mock exam, with fixtures and with the real content.
// Usage: node tools/smoke-practice.mjs   (SHOTS=/some/dir, PORT=8111)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8111;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS || '/tmp/claude-0/s/803165973967/scratchpad/v1/shots';
mkdirSync(SHOTS, { recursive: true });

// files that other people write; the app must cope without them
const OPTIONAL = [/\/sw\.js/, /manifest\.webmanifest/, /js\/core\/player\.js/, /data\/(topics|extra|signs)\//, /data\/audio-index\.json/, /assets\/(icons|signs)\//, /favicon/, /css\/(?!practice)\w+\.css/];

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

function watch(page, label) {
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`[${label}] console: ${m.text()}`); });
  page.on('pageerror', e => problems.push(`[${label}] exception: ${e.message}`));
  page.on('response', r => { if (r.status() >= 400 && !OPTIONAL.some(re => re.test(r.url()))) problems.push(`[${label}] HTTP ${r.status()} ${r.url()}`); });
  page.on('request', r => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) problems.push(`[${label}] external request ${r.url()}`); });
}

async function shot(page, name, { full = false } = {}) {
  await page.waitForTimeout(500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `${name}: page is ${overflow}px wider than the screen`);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: full });
}

/** Answer whatever question is on screen (first choice). In learn mode also press Check. */
async function answer(page, learn) {
  const type = await page.$eval('.q', el => el.dataset.type);
  const click = sel => page.locator(sel).first().click();
  if (type === 'single' || type === 'yesno') await click('.q .opt');
  else if (type === 'multi') await click('.q .opt');
  else if (type === 'number') await click('.q .num__key[data-key="5"]');
  else if (type === 'pick') await click('.q button.achip');
  else for (const chip of await page.locator('.q button.achip').all()) await chip.click();
  if (learn && ["multi", "number", "order"].includes(type)) await page.locator(".q .q__confirm").first().click({ timeout: 3000 }).catch(async () => { throw new Error(`cannot confirm: ${await page.$eval(".q", el => el.dataset.qid + " " + el.innerText)}`); });
}

const closeDialogs = async page => {
  await page.waitForTimeout(900);
  while (await page.locator('dialog.dialog[open]').count()) { await page.locator('dialog[open] .btn').first().click(); await page.waitForTimeout(300); }
};

const runs = [
  { name: 'fx-light', fixture: 1, width: 412, height: 915, scheme: 'light' },
  { name: 'fx-dark360', fixture: 1, width: 360, height: 740, scheme: 'dark' },
  { name: 'real-light', fixture: 0, width: 412, height: 915, scheme: 'light' },
  { name: 'real-dark360', fixture: 0, width: 360, height: 740, scheme: 'dark' },
];

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + 'index.html')).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch();

  for (const run of runs) {
    const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, colorScheme: run.scheme, hasTouch: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    watch(page, run.name);
    const n = s => `${run.name}-${s}`;
    const click = sel => page.locator(sel).first().click();
    const go = async hash => { await page.evaluate(h => { location.hash = h; }, hash); };
    const key = run.fixture ? 'voorrang:v1:fixture' : 'voorrang:v1';
    const doc = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);

    await page.goto(`${BASE}index.html?fixture=${run.fixture}#/practice`);
    await page.waitForSelector('.examcard');
    await shot(page, n('01-hub'), { full: true });

    // quick quiz to the end screen
    await click('.next');
    await page.waitForSelector('.q');
    const ids = [];
    for (let i = 0; i < 20 && !(await page.locator('.summary').count()); i++) {
      await page.waitForSelector('.q:not(.is-answered)');
      ids.push(await page.$eval('.q', el => el.dataset.qid));
      await answer(page, true);
      await page.waitForSelector('.q.is-answered');
      if (i === 1) await shot(page, n('02-quiz-answered'));
      await closeDialogs(page);
      await click('.q__nextbtn');
    }
    await page.waitForSelector('.summary');
    check(ids.length === (run.fixture ? 10 : 10), `${run.name}: quick set had ${ids.length} questions`);
    check(new Set(ids).size === ids.length, `${run.name}: a question repeated in the quick set`);
    await closeDialogs(page);
    await page.waitForTimeout(3500);
    await shot(page, n('03-summary'), { full: true });
    await click('.reviewlist .row');
    await page.waitForSelector('.sheet.review .q.is-answered');
    await shot(page, n('04-review'));
    await click('.sheet .iconbtn[aria-label="Close"]');
    await page.waitForSelector('.sheet', { state: 'detached' });

    // the choosers and the other modes
    await go('#/practice');
    await page.waitForSelector('.examcard');
    for (const [name, title] of [['05-traps', 'Trap drill'], ['06-topics', 'Topic drill'], ['07-mistakes', 'Mistakes notebook']]) {
      await page.locator('.row', { hasText: title }).click();
      await page.waitForSelector('.sheet[open]');
      await shot(page, n(name));
      await click('.sheet .iconbtn[aria-label="Close"]');
      await page.waitForSelector('.sheet', { state: 'detached' });
    }
    for (const mode of ['due', 'weak', 'number', 'scene', 'sign', 'mistakes', 'topic&topic=priority', 'topic&topic=law', 'trap&trap=negation', 'ids&ids=nope']) {
      await go(`#/quiz?mode=${mode}`);
      await page.waitForFunction(() => document.querySelector('.screen[data-route="quiz"] .q, .screen[data-route="quiz"] .empty'));
    }

    // half exam
    await go('#/exam');
    await page.waitForSelector('.examstart');
    await shot(page, n('08-intro'), { full: true });
    await click('.examstart[data-kind="half"]');
    await page.waitForSelector('.q--exam');
    const total = Number((await page.textContent('.exam__statusrow strong')).match(/of (\d+)/)[1]);
    check(total === (run.fixture ? 10 : 25), `${run.name}: half exam has ${total} questions`);
    for (let i = 0; i < total - 1; i++) {           // the last one stays open
      await answer(page, false);
      if (i === 1) await click('.exam__flag');
      if (i === 2) await shot(page, n('09-exam'));
      await click('.exam__next');
    }
    await click('.exam__overview');
    await page.waitForSelector('.navgrid');
    await shot(page, n('10-overview'));
    await click('.navcell');
    await page.waitForSelector('.sheet', { state: 'detached' });

    // a reload resumes the same paper with the time still running
    const before = (await doc()).view.exam.run;
    await page.reload();
    await page.waitForSelector('.q--exam');
    const after = (await doc()).view.exam.run;
    check(after && after.endsAt === before.endsAt && after.ids.join() === before.ids.join(), `${run.name}: exam was not resumed`);
    check((await page.textContent('.exam__statusrow')).includes(`${Object.keys(before.answers).length} answered`), `${run.name}: answers lost on reload`);
    if (run.scheme === 'light') {
      await page.evaluate(k => { const d = JSON.parse(localStorage.getItem(k)); d.view.exam.run.endsAt = Date.now() + 200000; localStorage.setItem(k, JSON.stringify(d)); window.addEventListener('pagehide', () => localStorage.setItem(k, JSON.stringify(d))); }, key);
      await page.reload();
      await page.waitForSelector('.timer.is-urgent');
      await shot(page, n('11-urgent'));
    }
    await click('.exam__overview');
    await click('.exam__submit');
    await page.waitForSelector('dialog.dialog[open]');
    check(/unanswered/.test(await page.textContent('dialog.dialog[open]')), `${run.name}: submit dialog does not count unanswered`);
    await shot(page, n('12-submit'));
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await page.waitForSelector('.verdict');
    await closeDialogs(page);
    await page.waitForTimeout(3500);
    await shot(page, n('13-result'), { full: true });
    const saved = await doc();
    check(saved.exams.length === 1 && saved.exams[0].total === total && !saved.view.exam.run, `${run.name}: exam not stored`);
    await click('.reviewlist .row');
    await page.waitForSelector('.sheet.review .q.is-answered');
    await shot(page, n('14-result-review'));
    await click('.sheet .iconbtn[aria-label="Close"]');

    // history, then time running out while the app is closed
    await go('#/exam');
    await page.waitForSelector('.trend');
    await shot(page, n('15-history'), { full: true });
    await click('.examstart[data-kind="half"]');
    await page.waitForSelector('.q--exam');
    await answer(page, false);
    await page.evaluate(() => { location.hash = '#/practice'; });
    await page.waitForSelector('.examcard');
    await page.evaluate(k => { const d = JSON.parse(localStorage.getItem(k)); d.view.exam.run.endsAt = Date.now() + 1500; localStorage.setItem(k, JSON.stringify(d)); window.addEventListener('pagehide', () => localStorage.setItem(k, JSON.stringify(d))); }, key);
    await page.reload();
    await page.waitForSelector('.examcard');
    await go('#/exam');
    await page.waitForSelector('.verdict', { timeout: 8000 });
    check((await doc()).exams.length === 2, `${run.name}: time-up did not submit`);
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
