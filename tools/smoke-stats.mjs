#!/usr/bin/env node
// Smoke test of the "Me" tab (#/stats): empty state and a seeded learner, light and dark.
// Usage: node tools/smoke-stats.mjs   (SHOTS=/some/dir for the screenshots, PORT to change the port)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8115;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS || join(tmpdir(), 'voorrang-stats-shots');
mkdirSync(SHOTS, { recursive: true });

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

// Build a learner with two weeks of history through the app's own progress API.
async function seed() {
  const [progress, store, data, env] = await Promise.all(['progress', 'store', 'data', 'env'].map(m => import(new URL(`js/core/${m}.js`, location.href).href)));
  await progress.ready();
  const real = env.clock.now;
  const [qs, lessons, cards, signs] = await Promise.all([data.allQuestions(), data.allLessons(), data.allFlashcards(), data.signs()]);
  const byTopic = t => qs.filter(q => q.topic === t);
  const at = daysAgo => { env.clock.now = () => real() - daysAgo * env.DAY_MS; };
  const topics = ['basics', 'priority', 'signs', 'speed', 'parking', 'hazards'];
  const used = {};
  let n = 0;
  const exam = correct => {
    const answers = qs.filter((q, i) => i % Math.floor(qs.length / 50) === 0).slice(0, 50).map((q, i) => ({ question: q, correct: i < correct }));
    progress.examDone({ correct, total: answers.length, durationMs: 21 * 60000 + correct * 1000, answers, record: false });
  };
  for (const ago of [34, 33, 25, 13, 12, 11, 9, 8, 6, 5, 4, 3, 2, 1, 0]) {
    at(ago);
    const t = topics[n % topics.length];
    const count = [4, 9, 22, 14][n % 4];
    used[t] = used[t] || 0;
    for (const q of byTopic(t).slice(used[t], used[t] + count)) progress.recordAnswer({ question: q, correct: (++n % (t === 'priority' ? 3 : 6)) !== 0, ms: 9000 });
    used[t] += count;
    for (const q of qs.filter(x => x.trap).slice(n % 40, n % 40 + 4)) progress.recordAnswer({ question: q, correct: (++n % 3) !== 0, mode: 'trap' });
    for (const c of cards.slice(n % 60, n % 60 + 8)) progress.recordCard(c.id, ['good', 'good', 'easy', 'again'][++n % 4]);
    for (const s of signs.slice(n % 30, n % 30 + 5)) { progress.recordSign(s.code, true); progress.recordSign(s.code, true); }
    if (ago === 9) exam(38);
    if (ago === 4) exam(45);
    n++;
  }
  lessons.slice(0, 14).forEach((l, i) => { at(Math.max(1, 13 - i)); progress.lessonDone(l.id, { score: i % 3 ? 8 : 6, total: 8 }); });
  env.clock.now = real;
  progress.setOnboarded();
  progress.setSetting('examDate', env.dayKey(real() + 19 * env.DAY_MS));
  store.flush();
}

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + 'index.html')).ok) break; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch();

  for (const run of [{ name: 'light', width: 412, height: 915, scheme: 'light' }, { name: 'dark360', width: 360, height: 780, scheme: 'dark' }]) {
    const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, colorScheme: run.scheme, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('console', m => { if (m.type() === 'error') problems.push(`[${run.name}] console: ${m.text()} ${m.location().url}`); });
    page.on('pageerror', e => problems.push(`[${run.name}] exception: ${e.message}`));
    const open = async () => {
      await page.goto(`${BASE}index.html#/stats`);
      await page.reload();
      await page.waitForSelector('.st-ready');
      await page.waitForTimeout(700);
    };
    const shot = async name => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(overflow <= 0, `${name}: page is ${overflow}px wider than the screen`);
      // grow the window to the page so the fixed tab bar sits at the end, not across the middle
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: run.width, height });
      await page.screenshot({ path: join(SHOTS, `${run.name}-${name}.png`) });
      await page.setViewportSize({ width: run.width, height: run.height });
    };
    const small = () => page.$$eval('.screen[data-route="stats"] :is(a, button, summary)', els => els
      .filter(e => e.offsetParent && !e.closest('p, .sect') && e.getBoundingClientRect().height < 43.5).map(e => e.textContent.trim().slice(0, 40)));

    await open();
    check(await page.locator('.st-fresh').count() === 1, 'empty: placeholder missing');
    check(await page.locator('.st-chart, .st-heat, .st-topics').count() === 0, 'empty: charts should be hidden');
    check(await page.locator('.st-plan .row').count() >= 2, 'empty: plan needs at least 2 items');
    check(await page.locator('.st-setdate').count() === 1, 'empty: date prompt missing');
    check(!(await small()).length, `empty: small targets ${await small()}`);
    await shot('empty');

    await page.evaluate(seed);
    await open();
    const items = await page.locator('.st-plan .row').count();
    check(items >= 2 && items <= 4, `seeded: plan has ${items} items`);
    check(await page.locator('.st-topic').count() === 8, 'seeded: eight topics expected');
    check(await page.locator('.st-chart__col').count() === 2, 'seeded: two mock exams expected');
    check(await page.locator('.st-trap').count() > 0, 'seeded: trap bars missing');
    check(await page.locator('.st-ach li.is-unlocked').count() > 3, 'seeded: achievements missing');
    check(/45\/50, pass with 1 to spare/.test(await page.textContent('.st-ready__last')), 'seeded: last mock line');
    check(!(await small()).length, `seeded: small targets ${await small()}`);
    for (const href of await page.$$eval('.st-plan a', a => a.map(x => x.getAttribute('href')))) check(/^#\/(lesson\/|quiz\?mode=|cards|exam|traps\?trap=)/.test(href), `seeded: odd plan link ${href}`);
    console.log(`${run.name}: ${await page.textContent('.st-ready__verdict')} | ${await page.textContent('.st-pace')} | ${(await page.locator('.st-plan .row__title').allTextContents()).join(' / ')}`);
    await shot('seeded');
    await page.locator('.st-ready .btn').click();
    await page.waitForSelector('dialog[open]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(SHOTS, `${run.name}-sheet.png`) });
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
