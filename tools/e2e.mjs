#!/usr/bin/env node
// End-to-end check on the REAL content, served from a /voorrang/ sub-path like GitHub Pages.
// Usage: node tools/e2e.mjs            all phases
//        PHASES=journey,dark,bank,offline node tools/e2e.mjs
// Env: PORT (8120), SHOTS (screenshot folder), PROBLEMS (file for content problems).
// Works on a temporary copy of the project (it rebuilds the service worker and edits files there).
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8120;
const BASE = `http://127.0.0.1:${PORT}/voorrang/`;
const OUT = mkdtempSync(join(tmpdir(), 'voorrang-e2e-'));
const SITE = join(OUT, 'voorrang');
const SHOTS = process.env.SHOTS || join(tmpdir(), 'voorrang-e2e-shots');
const PROBLEMS = process.env.PROBLEMS || join(SHOTS, 'data-problems.md');
const PHASES = (process.env.PHASES || 'journey,dark,bank,offline').split(',');
mkdirSync(SHOTS, { recursive: true });

for (const p of ['index.html', 'manifest.webmanifest', 'sw.js', 'sw-manifest.js', 'css', 'js', 'assets', 'data', 'tools/build-sw.mjs']) {
  cpSync(join(ROOT, p), join(SITE, p), { recursive: true });
}
const build = () => execFileSync('node', [join(SITE, 'tools/build-sw.mjs')], { encoding: 'utf8' }).trim();
console.log(build());

// ---- server ------------------------------------------------------------------------------------

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const net = { down: false, missing: new Set(), log: [] };
const server = createServer((req, res) => {
  if (net.down) { req.socket.destroy(); return; }
  const path = decodeURIComponent(new URL(req.url, BASE).pathname);
  const rel = path.startsWith('/voorrang/') ? path.slice(10) || 'index.html' : null;
  let body = null;
  if (rel !== null && !net.missing.has(rel)) { try { body = readFileSync(join(SITE, normalize(rel))); } catch { /* 404 */ } }
  if (!body) { res.writeHead(404).end('not found'); return; }
  const type = TYPES[extname(rel)] || 'application/octet-stream';
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  net.log.push({ rel, bytes: body.length, gzip: /text|javascript|json|svg|manifest/.test(type) ? gzipSync(body).length : body.length });
  if (range) {
    const start = Number(range[1] || 0), end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1, 'accept-ranges': 'bytes' });
    res.end(body.subarray(start, end + 1));
    return;
  }
  res.writeHead(200, { 'content-type': type, 'content-length': body.length, 'cache-control': 'max-age=600', 'accept-ranges': 'bytes' });
  res.end(req.method === 'HEAD' ? undefined : body);
});
await new Promise(r => server.listen(PORT, '127.0.0.1', r));

// ---- checks ------------------------------------------------------------------------------------

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); return ok; };
const links = new Set();
const stats = {};
let where = 'start';

function watch(page, label) {
  // a level-up dialog opens a moment after the answer that earned it: close it whenever it is in the way
  page.addLocatorHandler(page.locator('dialog.dialog[aria-label^="Level "][open]:not(.is-closing)'), d => d.locator('.btn').first().click(), { noWaitAfter: true });
  page.on('console', m => {
    const text = m.text();
    const ours = /^\[(icons|data|ui|router|app|store|progress)\]/.test(text);
    if (m.type() === 'error' || (m.type() === 'warning' && ours)) problems.push(`[${label} @ ${where}] console ${m.type()}: ${text} ${m.location().url || ''}`);
  });
  page.on('pageerror', e => problems.push(`[${label} @ ${where}] exception: ${e.message}`));
  page.on('response', r => { if (r.status() >= 400) problems.push(`[${label} @ ${where}] HTTP ${r.status()} ${r.url()}`); });
  page.on('requestfailed', r => {
    const why = r.failure()?.errorText || '';
    if (!/ERR_ABORTED/.test(why)) problems.push(`[${label} @ ${where}] request failed ${r.url()} ${why}`);
  });
  page.on('request', r => { const u = r.url(); if (!u.startsWith(BASE) && !/^(data|blob):/.test(u)) problems.push(`[${label}] external request ${u}`); });
}

/** Layout rules that hold on every screen; also collects the in-app links and takes a screenshot. */
async function screen(page, name, { full = false, shot = true } = {}) {
  where = name;
  await page.waitForTimeout(450);
  await page.waitForFunction(() => !document.querySelector('#view .skel, #view .skel-lines'), null, { timeout: 8000 }).catch(() => problems.push(`${name}: still loading`));
  const found = await page.evaluate(() => {
    const out = { bad: [], links: [] };
    const visible = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[inert], [hidden]'); };
    const tag = el => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}"`;
    const over = document.documentElement.scrollWidth - innerWidth;
    if (over > 0) out.bad.push(`page is ${over}px wider than the screen`);
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      const r = el.getBoundingClientRect();
      if (r.width > innerWidth + 0.5 && visible(el)) out.bad.push(`wider than the viewport (${Math.round(r.width)}px): ${tag(el)}`);
    }
    const modal = document.querySelector('dialog[open]');
    for (const el of (modal || document).querySelectorAll('button, a[href], [role="button"], summary')) {
      if (el.closest('svg') || el.matches('.skip') || !visible(el)) continue;
      if (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p')) continue; // a link inside a sentence
      // an invisible ::after with a negative inset enlarges the touch target (the switches)
      const grow = parseFloat(getComputedStyle(el, '::after').top) || 0;
      const h = el.getBoundingClientRect().height + (grow < 0 ? -2 * grow : 0);
      if (h < 39.5) out.bad.push(`only ${Math.round(h)}px tall: ${tag(el)}`);
    }
    for (const el of document.querySelectorAll('a[href^="#/"], [data-href]')) out.links.push(el.dataset.href || el.getAttribute('href'));
    return out;
  });
  for (const b of [...new Set(found.bad)].slice(0, 8)) problems.push(`${name}: ${b}`);
  found.links.forEach(l => links.add(l));
  if (shot) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: full });
}

async function closeDialogs(page, wait = 900) {
  await page.waitForTimeout(wait);
  for (let i = 0; i < 6 && await page.locator('dialog.dialog[open]').count(); i++) {
    await page.locator('dialog.dialog[open] .btn').first().click({ timeout: 1500 }).catch(() => {}); // the handler may get there first
    await page.waitForTimeout(350);
  }
}

const click = (page, sel) => page.locator(sel).first().click({ timeout: 8000 });
const go = async (page, hash, ready) => {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForSelector(ready || `.screen[data-route="${hash.slice(2).split(/[?/]/)[0]}"] > *:not(.skel):not(.skel-lines)`);
};
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('voorrang:v1')));

/** Answer the question on screen with its correct answer (looked up in the data) through the UI. */
async function answerRight(page, scope = '.q') {
  const id = await page.$eval(scope, el => el.dataset.qid);
  const q = await page.evaluate(async i => (await import(new URL('js/core/data.js', document.baseURI).href)).question(i), id);
  const root = page.locator(scope).first();
  const option = i => root.locator('.opt', { has: page.locator('.opt__label').getByText(q.options[i], { exact: true }) }).first().click();
  if (q.type === 'single') await option(q.answer);
  else if (q.type === 'yesno') await root.locator('.opt').nth(q.answer ? 0 : 1).click();
  else if (q.type === 'multi') for (const i of q.answer) await option(i);
  else if (q.type === 'number') for (const c of String(q.answer).replace('.', ',')) await root.locator(`.num__key[data-key="${c}"]`).click();
  else if (q.type === 'pick') await root.locator(`.achip[data-actor="${q.answer}"]`).click();
  else for (const a of q.answer) await root.locator(`.achip[data-actor="${a}"]`).click();
  if (['multi', 'number', 'order'].includes(q.type) && await root.locator('.q__confirm').count()) await root.locator('.q__confirm').click();
  return q;
}

// ---- 1. a new learner's first session -----------------------------------------------------------

let carried = null; // progress of the journey, reused by the later phases

async function journey(browser) {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, colorScheme: 'light', hasTouch: true, serviceWorkers: 'block', acceptDownloads: true });
  const page = await context.newPage();
  watch(page, 'journey');

  net.log = [];
  await page.goto(BASE);
  await page.waitForSelector('.ob');
  await page.waitForLoadState('networkidle');
  stats.firstLoad = sizes(net.log);
  check(!net.log.some(e => /data\/topics\/.*questions\.json/.test(e.rel)), 'first load fetched the question bank before it was needed');

  await screen(page, '01-onboarding');
  await click(page, '.actionbar .btn--primary');
  await page.fill('#ob-date', new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10));
  await screen(page, '02-onboarding-plan');
  await click(page, '.actionbar .btn--primary');
  await click(page, '.actionbar .btn--primary');
  await page.waitForSelector('.hero');
  await page.waitForLoadState('networkidle');
  await screen(page, '03-home', { full: true });

  await click(page, '.tab[data-tab="learn"]');
  await page.waitForSelector('.node');
  await screen(page, '04-learn');

  await click(page, '.node.is-next');
  await page.waitForSelector('.lesson__page');
  for (let i = 0; i < 30 && !(await page.locator('.q').count()); i++) {
    if (i < 2) await screen(page, `05-lesson-${i + 1}`);
    await click(page, '.actionbar .btn--primary');
  }
  let n = 0;
  while (!(await page.locator('.result').count())) {
    await page.waitForSelector('.q:not(.is-answered)');
    await answerRight(page);
    await page.waitForSelector('.q.is-answered.is-correct');
    if (!n++) await screen(page, '06-lesson-answer', { full: true });
    await closeDialogs(page, 100);
    await click(page, '.q__nextbtn');
  }
  await closeDialogs(page);
  await page.waitForTimeout(2500);
  await screen(page, '07-lesson-result');
  check(Object.keys((await saved(page)).lessons).length === 1, 'lesson not stored');

  await go(page, '#/practice', '.examcard');
  await screen(page, '08-practice', { full: true });

  // Quick 10, with one wrong answer so that review and trap lists have content
  await go(page, '#/quiz?mode=quick', '.q');
  for (let i = 0; i < 10; i++) {
    await page.waitForSelector('.q:not(.is-answered)');
    if (i === 0 && await page.locator('.q .opt').count() > 1) {
      await page.locator('.q .opt').first().click();
      if (await page.locator('.q__confirm').count()) await click(page, '.q__confirm');
    } else await answerRight(page);
    await page.waitForSelector('.q.is-answered');
    if (i === 2) await screen(page, '09-quiz-answered', { full: true });
    await closeDialogs(page, 100);
    if (i === 3) {
      // the Android back button must ask before the session is lost
      await page.goBack();
      await page.waitForSelector('dialog.dialog[open]');
      await screen(page, '10-quiz-leave');
      await page.getByRole('button', { name: 'Keep going' }).click();
      await page.waitForSelector('dialog.dialog[open]', { state: 'detached' });
      check(await page.locator('.q.is-answered').count() === 1 && page.url().includes('mode=quick'), 'back button: session not kept');
      await page.goBack();
      await page.waitForSelector('dialog.dialog[open]');
      await page.getByRole('button', { name: 'Stop' }).click();
      await page.waitForSelector('.examcard');
      await go(page, '#/quiz?mode=quick', '.q');
      for (let k = 0; k < 10; k++) {
        await answerRight(page);
        await closeDialogs(page, 100);
        await click(page, '.q__nextbtn');
      }
      break;
    }
    await click(page, '.q__nextbtn');
  }
  await page.waitForSelector('.summary');
  await closeDialogs(page);
  await page.waitForTimeout(3000);
  await screen(page, '11-quiz-summary', { full: true });

  // half mock exam and one review
  await go(page, '#/exam', '.examstart');
  await screen(page, '12-exam-intro', { full: true });
  await click(page, '.examstart[data-kind="half"]');
  await page.waitForSelector('.q--exam');
  for (let i = 0; i < 25; i++) {
    if (i !== 3) await answerRight(page);
    if (i === 0) await screen(page, '13-exam');
    if (i < 24) await click(page, '.exam__next');
  }
  await click(page, '.exam__overview');
  await page.waitForSelector('.navgrid');
  await screen(page, '14-exam-overview');
  await click(page, '.exam__submit');
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.waitForSelector('.verdict');
  await closeDialogs(page);
  await page.waitForTimeout(3000);
  await screen(page, '15-exam-result', { full: true });
  const exam = (await saved(page)).exams[0];
  check(exam && exam.total === 25 && exam.correct === 24, `half exam stored as ${exam && `${exam.correct}/${exam.total}`}, expected 24/25`);
  await click(page, '.reviewlist .row');
  await page.waitForSelector('.sheet.review .q.is-answered');
  await screen(page, '16-exam-review');
  await click(page, '.sheet .iconbtn[aria-label="Close"]');
  await page.waitForSelector('.sheet', { state: 'detached' });

  // flashcards, with undo
  await go(page, '#/cards', '.fc-deck');
  await screen(page, '17-cards', { full: true });
  await click(page, '.fc-hero__go');
  await page.waitForSelector('.fc-card');
  await screen(page, '18-card-front');
  for (let i = 0; i < 4; i++) {
    await click(page, '.fc-show');
    if (!i) await screen(page, '19-card-back');
    await click(page, '.fc-grade--good');
  }
  const cardsNow = () => saved(page).then(d => d.counters.cards);
  await page.waitForTimeout(600);
  const before = await cardsNow();
  await click(page, '.iconbtn[aria-label="Undo last grade"]');
  await page.waitForTimeout(600);
  check(before === 4 && await cardsNow() === 3, `flashcard undo: ${before} then ${await cardsNow()} reviews`);
  await go(page, '#/cards?topic=priority&mode=browse', '.fc-row');
  await screen(page, '20-cards-browse');

  // sign library
  await go(page, '#/signs', '.sg-tile');
  await screen(page, '21-signs');
  await page.locator('.sg-chips .chip', { hasText: 'Exam favourites' }).click();
  await click(page, '.sg-tile');
  await page.waitForSelector('.sg-sheet .sg-detail__meaning');
  await screen(page, '22-sign-detail');
  await click(page, '.sheet .iconbtn[aria-label="Close"]');
  await page.waitForSelector('.sheet', { state: 'detached' });

  // one round of each sign game
  await go(page, '#/signgame', '.sg-mode');
  await screen(page, '23-signgames');
  for (const mode of ['name', 'find', 'duel']) {
    await go(page, `#/signgame?mode=${mode}`, '.sg-opt');
    for (let i = 0; i < 10; i++) {
      await click(page, '.sg-opt[data-correct="1"]');
      if (!i && mode === 'name') await screen(page, '24-signgame-answer', { full: true });
      await closeDialogs(page, 50);
      await click(page, '.sg-next');
    }
    await page.waitForSelector('.result');
    await closeDialogs(page);
    await page.waitForTimeout(1500);
    await screen(page, `25-signgame-${mode}-end`);
    await go(page, '#/signgame', '.sg-mode');
  }
  await go(page, '#/signgame?mode=blitz', '.sg-start');
  await click(page, '.sg-start');
  const end = Date.now() + 66000;
  while (Date.now() < end && !(await page.locator('.result__stats').count())) {
    await page.locator('.sg-opt[data-correct="1"]:not([aria-disabled])').first().click({ timeout: 1000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await closeDialogs(page, 0);
  }
  await page.waitForSelector('.result__stats');
  await closeDialogs(page);
  await screen(page, '26-blitz-end');
  check((await saved(page)).counters.games === 4, `sign games: ${(await saved(page)).counters.games} rounds counted`);

  // story chapter to the debrief
  await go(page, '#/story', '.stop__card');
  await screen(page, '27-story', { full: true });
  await click(page, 'a.stop__card');
  await page.waitForSelector('.story__page');
  for (let i = 0; i < 20 && !(await page.locator('.story__take').count()); i++) {
    if (await page.locator('.story__choice .opt:not([disabled])').count()) await click(page, '.story__choice .opt');
    if (i === 1) await screen(page, '28-story-scene', { full: true });
    await click(page, '.story__next');
  }
  await page.waitForSelector('.story__take');
  await closeDialogs(page);
  await page.waitForTimeout(2500);
  await screen(page, '29-story-debrief', { full: true });

  // trap lab
  await go(page, '#/traps', '.trapcard');
  await screen(page, '30-traps', { full: true });
  await click(page, '.trapcard');
  await page.waitForSelector('.trapq .q');
  await screen(page, '31-trap-detail', { full: true });
  await answerRight(page, '.trapq .q');
  await go(page, '#/traps?play=1', '.game__choose');
  for (let i = 0; i < 10; i++) {
    await click(page, '.game__choose .opt');
    if (!i) await screen(page, '32-trick-answer', { full: true });
    await click(page, '.game__next');
  }
  await page.waitForSelector('.result');
  await closeDialogs(page);
  await page.waitForTimeout(1500);
  await screen(page, '33-trick-end');

  // glossary and word match
  await go(page, '#/glossary', '.gllist .gl');
  await page.fill('#gl-q', 'voorrang');
  check(await page.locator('.gl').count() > 0, 'glossary search finds nothing for "voorrang"');
  await screen(page, '34-glossary');
  await page.fill('#gl-q', '');
  await go(page, '#/glossary?play=1', '.game__page');
  for (let i = 0; i < 10; i++) {
    await click(page, '.game__page .opt[data-right="1"]');
    if (!i) await screen(page, '35-words-answer');
    await click(page, '.game__next');
  }
  await page.waitForSelector('.result');
  await closeDialogs(page);
  await page.waitForTimeout(1500);
  await screen(page, '36-words-end');
  check((await saved(page)).counters.games === 6, 'mini-game rounds not counted');

  // audio
  await go(page, '#/audio', '.au-row, .screen[data-route="audio"] .empty');
  await screen(page, '37-audio');
  if (await page.locator('.au-play:not(.is-off)').count()) {
    await click(page, '.au-play:not(.is-off)');
    await page.waitForSelector('.mp');
    await page.waitForTimeout(1500);
    await screen(page, '38-audio-playing');
    await click(page, '.mp__open');
    await page.waitForSelector('.np');
    await screen(page, '39-now-playing');
    await click(page, '.sheet .iconbtn[aria-label="Close"]');
    await click(page, '.mp .iconbtn[aria-label="Stop and hide the player"]');
  }

  await go(page, '#/stats');
  await screen(page, '40-stats', { full: true });
  await go(page, '#/settings', '#set-date');
  await screen(page, '41-settings', { full: true });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByText('Export progress').click()]);
  check(/voorrang-progress-.*\.json/.test(download.suggestedFilename()), 'export: unexpected file name');

  await page.waitForTimeout(600);
  const xp = (await saved(page)).xp;
  await page.reload();
  await page.waitForSelector('#set-date');
  const kept = await saved(page);
  check(kept.xp === xp && xp > 300 && kept.exams.length === 1, `progress after reload: ${kept.xp} XP (was ${xp})`);
  carried = await page.evaluate(() => localStorage.getItem('voorrang:v1'));

  // every in-app link leads to a real screen
  for (const link of [...links]) {
    where = `link ${link}`;
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.waitForSelector('#set-date');
    if (link === '#/settings') continue;
    await page.evaluate(h => { location.hash = h; }, link);
    const route = link.slice(2).split(/[?/]/)[0] || 'home';
    const ok = await page.waitForSelector(`.screen[data-route="${route}"] > *:not(.skel):not(.skel-lines)`, { timeout: 8000 }).then(() => true, () => false);
    const text = ok ? await page.textContent('.screen') : '';
    check(ok && !/Coming soon.*still being built|Something went wrong|Lesson not found/.test(text), `link ${link} does not render a real screen`);
  }
  stats.links = links.size;
  await context.close();
}

// ---- 2. the same screens, dark at 360 px ----------------------------------------------------------

async function dark(browser) {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, colorScheme: 'dark', hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  watch(page, 'dark360');
  await page.goto(BASE);
  await page.waitForSelector('.ob');
  await screen(page, 'd01-onboarding');
  await page.evaluate(d => { if (d) localStorage.setItem('voorrang:v1', d); else { const x = { app: 'voorrang', v: 1, profile: { onboarded: true } }; localStorage.setItem('voorrang:v1', JSON.stringify(x)); } window.addEventListener('pagehide', () => d && localStorage.setItem('voorrang:v1', d)); }, carried);
  await page.reload();
  await page.waitForSelector('.hero');
  const tour = [
    ['03-home', '#/home', '.hero'], ['04-learn', '#/learn', '.node'], ['05-lesson-1', '#/lesson/priority-l01', '.lesson__page'],
    ['08-practice', '#/practice', '.examcard'], ['09-quiz', '#/quiz?mode=scene', '.q'], ['12-exam-intro', '#/exam', '.examstart'],
    ['17-cards', '#/cards', '.fc-deck'], ['18-card-front', '#/cards?topic=priority', '.fc-card'], ['20-cards-browse', '#/cards?topic=law&mode=browse', '.fc-row'],
    ['21-signs', '#/signs', '.sg-tile'], ['23-signgames', '#/signgame', '.sg-mode'], ['24-signgame', '#/signgame?mode=duel', '.sg-opt'],
    ['27-story', '#/story', '.stop__card'], ['28-story-scene', '#/story?topic=law', '.story__page'], ['30-traps', '#/traps', '.trapcard'],
    ['31-trap-detail', '#/traps?trap=negation', '.trapq .q'], ['32-trick', '#/traps?play=1', '.game__choose'], ['34-glossary', '#/glossary', '.gl'],
    ['35-words', '#/glossary?play=1', '.game__page'], ['37-audio', '#/audio', '.au-row'], ['40-stats', '#/stats'], ['41-settings', '#/settings', '#set-date'],
  ];
  for (const [name, hash, ready] of tour) {
    await go(page, hash, ready);
    await screen(page, `d${name}`, { full: /home|stats|practice|settings/.test(name) });
  }
  await go(page, '#/quiz?mode=ids&ids=priority-q001,priority-q002', '.q');
  await answerRight(page);
  await screen(page, 'd09-quiz-answered', { full: true });
  await context.close();
}

// ---- 3. the whole bank, every lesson page, every story scene ---------------------------------------

async function bank(browser) {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, serviceWorkers: 'block', hasTouch: true });
  const page = await context.newPage();
  watch(page, 'bank');
  await page.goto(BASE);
  await page.waitForSelector('.ob');
  await page.evaluate(() => localStorage.setItem('voorrang:v1', JSON.stringify({ app: 'voorrang', v: 1, profile: { onboarded: true }, settings: { sound: false, haptics: false, reducedMotion: true } })));
  await page.reload();
  await page.waitForSelector('.hero');
  where = 'question bank';

  const result = await page.evaluate(async () => {
    const at = p => import(new URL(p, document.baseURI).href);
    const [data, qm, scene] = await Promise.all([at('js/core/data.js'), at('js/core/question.js'), at('js/lib/scene.js')]);
    const found = [];
    const add = (id, what) => found.push(`${id}: ${what}`);
    const all = await data.allQuestions();
    const box = document.createElement('div');
    box.className = 'screen';
    document.getElementById('view').replaceChildren(box);
    const count = { questions: all.length, scenes: 0, signFallbacks: 0, sceneFallbacks: 0, correct: 0 };
    const tick = () => new Promise(r => setTimeout(r, 0));
    const loaded = img => img.complete ? Promise.resolve() : new Promise(r => { img.addEventListener('load', r); img.addEventListener('error', r); });
    const ids = new Set();
    for (const q of all) {
      if (ids.has(q.id)) add(q.id, 'duplicate id');
      ids.add(q.id);
      try {
        const m = qm.mountQuestion(box, q, { mode: 'learn', shuffle: false });
        if (q.media && q.media.scene) {
          count.scenes += 1;
          const check = scene.validateScene ? scene.validateScene(q.media.scene) : [];
          const list = Array.isArray(check) ? check : check.problems || check.errors || [];
          for (const p of list) add(q.id, `scene: ${p}`);
          for (let i = 0; i < 200 && !box.querySelector('.q__media svg.scene__svg, .scene--fallback'); i++) await tick();
          if (box.querySelector('.scene--fallback')) { count.sceneFallbacks += 1; add(q.id, 'scene could not be drawn'); }
          for (const g of box.querySelectorAll('.vr-sign-fallback')) if (g.style.display !== 'none') add(q.id, 'sign image missing in scene');
          await tick();
        }
        await Promise.all([...box.querySelectorAll('img')].map(loaded));
        await tick();
        const missing = box.querySelectorAll('.sign--missing').length;
        if (missing) { count.signFallbacks += missing; add(q.id, `${missing} sign image(s) missing`); }
        const root = box.querySelector('.q');
        const press = el => { if (!el) throw new Error('answer control missing'); if (el.dispatchEvent) el.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
        const option = i => [...root.querySelectorAll('.opt')][i];
        if (q.type === 'single') press(option(q.answer));
        else if (q.type === 'yesno') press(option(q.answer ? 0 : 1));
        else if (q.type === 'multi') q.answer.forEach(i => press(option(i)));
        else if (q.type === 'number') for (const c of String(q.answer).replace('.', ',')) press(root.querySelector(`.num__key[data-key="${c}"]`));
        else if (q.type === 'pick') press(root.querySelector(`.achip[data-actor="${q.answer}"]`));
        else q.answer.forEach(a => press(root.querySelector(`.achip[data-actor="${a}"]`)));
        const confirm = root.querySelector('.q__confirm');
        if (confirm) press(confirm);
        if (root.classList.contains('is-correct')) count.correct += 1; else add(q.id, `the stored answer (${JSON.stringify(q.answer)}) cannot be given or is not accepted`);
        if (root.scrollWidth > root.clientWidth + 1) add(q.id, `content is ${root.scrollWidth - root.clientWidth}px too wide at 360px`);
        m.destroy();
      } catch (e) { add(q.id, `does not render: ${e.message}`); box.replaceChildren(); }
    }
    return { found, count };
  });
  const found = result.found;
  Object.assign(stats, result.count);

  // every lesson page and story scene through the real screens
  const lessons = await page.evaluate(async () => {
    const data = await import(new URL('js/core/data.js', document.baseURI).href);
    const list = await data.allLessons();
    const stories = [];
    for (const t of data.TOPIC_IDS) { const s = await data.story(t); if (s) stories.push({ topic: t, scenes: s.scenes.length }); }
    const out = [];
    for (const l of list) out.push({ id: l.id, quiz: l.quiz.length, unknown: l.quiz.length - (await data.questionsById(l.quiz)).length });
    return { lessons: out, stories };
  });
  const inspect = async id => {
    const bad = await page.evaluate(async () => {
      await Promise.all([...document.querySelectorAll('#view img')].map(img => img.complete ? 1 : new Promise(r => { img.onload = img.onerror = r; })));
      await Promise.all([...document.querySelectorAll('#view figure.scene')].map(f => f.ready));
      const out = [];
      if (document.querySelector('#view .sign--missing')) out.push(`sign image missing (${[...document.querySelectorAll('#view .sign--missing')].map(e => e.dataset.code).join(', ')})`);
      if (document.querySelector('#view .scene--fallback')) out.push('scene could not be drawn');
      const over = document.documentElement.scrollWidth - innerWidth;
      if (over > 0) out.push(`page ${over}px too wide at 360px`);
      for (const el of document.querySelectorAll('#view *')) {
        if (el.closest('svg')) continue;
        if (el.getBoundingClientRect().width > innerWidth + 0.5) { out.push(`element wider than 360px (${el.className || el.tagName})`); break; }
      }
      return out;
    });
    bad.forEach(b => found.push(`${id}: ${b}`));
  };
  let pages = 0, scenes = 0;
  for (const l of lessons.lessons) {
    where = `lesson ${l.id}`;
    if (l.unknown) found.push(`${l.id}: ${l.unknown} quiz id(s) do not exist`);
    await go(page, `#/lesson/${l.id}`, '.lesson__stage .lesson__page');
    for (let i = 0; i < 40; i++) {
      if (await page.locator('.q, .result').count()) break;
      await inspect(`${l.id} page ${i + 1}`);
      pages += 1;
      await click(page, '.actionbar .btn--primary');
    }
  }
  for (const s of lessons.stories) {
    where = `story ${s.topic}`;
    await go(page, '#/settings', '#set-date');
    await go(page, `#/story?topic=${s.topic}`, '.story__page');
    for (let i = 0; i < s.scenes; i++) {
      await closeDialogs(page, 0);
      if (await page.locator('.story__choice .opt:not([disabled])').count()) await click(page, '.story__choice .opt');
      await inspect(`${s.topic} story scene ${i + 1}`);
      scenes += 1;
      await closeDialogs(page, 0);   // a level-up from an earlier chapter may open late
      await click(page, '.story__next');
    }
    await page.waitForSelector('.story__take');
  }
  where = 'sign library';
  await go(page, '#/signs', '.sg-tile');
  await page.locator('.sg-chips .chip', { hasText: 'All' }).first().click();
  stats.signs = await page.locator('.sg-tile').count();
  await inspect('sign library');
  Object.assign(stats, { lessons: lessons.lessons.length, lessonPages: pages, storyScenes: scenes });

  const unique = [...new Set(found)];
  stats.dataProblems = unique.length;
  mkdirSync(dirname(PROBLEMS), { recursive: true });
  writeFileSync(PROBLEMS, `# Content problems found by tools/e2e.mjs\n\n${result.count.questions} questions, ${lessons.lessons.length} lessons (${pages} pages), ${scenes} story scenes checked at 360 px.\n\n${unique.length ? unique.map(p => `- ${p}`).join('\n') : 'None.'}\n`);
  check(!unique.length, `${unique.length} content problem(s), see ${PROBLEMS}`);
  await context.close();
}

// ---- 4. service worker: offline, update, broken deploy --------------------------------------------

function sizes(log) {
  const sum = key => Math.round(log.reduce((a, e) => a + e[key], 0) / 1024);
  return { files: log.length, kb: sum('bytes'), gzipKb: sum('gzip') };
}

async function offline(browser) {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true });
  const page = await context.newPage();
  const before = problems.length;
  watch(page, 'sw');
  net.log = [];
  await page.goto(BASE);
  await page.waitForSelector('.ob');
  await page.evaluate(d => localStorage.setItem('voorrang:v1', d || JSON.stringify({ app: 'voorrang', v: 1, profile: { onboarded: true } })), carried);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  stats.firstVisit = sizes(net.log);
  const manifest = JSON.parse(readFileSync(join(SITE, 'sw-manifest.js'), 'utf8').split('self.__PRECACHE = ')[1].replace(/;\s*$/, ''));
  stats.precache = sizes(Object.keys(manifest.files).map(rel => { const b = readFileSync(join(SITE, rel)); return { bytes: b.length, gzip: /\.(png|woff2)$/.test(rel) ? b.length : gzipSync(b).length }; }));

  net.down = true;
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('.hero');
  await screen(page, 'o-home');
  const pick = await page.evaluate(async () => {
    const data = await import(new URL('js/core/data.js', document.baseURI).href);
    const lessons = await data.allLessons();
    let lesson = null, sceneQ = null;
    for (const l of lessons) {
      const full = await data.lesson(l.id);
      if (!lesson && full.blocks.some(b => b.type === 'sign')) lesson = { id: l.id, signPage: true };
      if (!sceneQ) sceneQ = (await data.questionsById(l.quiz)).find(q => q.media && q.media.scene)?.id;
    }
    return { lesson, sceneQ };
  });
  await go(page, `#/lesson/${pick.lesson.id}`, '.lesson__page');
  for (let i = 0; i < 30 && !(await page.locator('.blk--sign').count()); i++) await click(page, '.actionbar .btn--primary');
  await page.waitForFunction(() => { const i = [...document.querySelectorAll('.blk--sign img')]; return i.length && i.every(x => x.complete && x.naturalWidth > 0); });
  await screen(page, 'o-lesson-signs');
  await go(page, `#/quiz?mode=ids&ids=${pick.sceneQ}`, '.q svg.scene__svg');
  await screen(page, 'o-scene-question');
  for (const [hash, ready] of [['#/learn', '.node'], ['#/practice', '.examcard'], ['#/exam', '.examstart'], ['#/cards', '.fc-deck'], ['#/signs', '.sg-tile'], ['#/signgame?mode=name', '.sg-opt'],
    ['#/story?topic=speed', '.story__page'], ['#/traps', '.trapcard'], ['#/glossary', '.gl'], ['#/audio', '.au-row'], ['#/stats'], ['#/settings', '#set-date']]) {
    await go(page, hash, ready);
    await screen(page, `o-${hash.slice(2).replace(/\W+/g, '-')}`, { shot: false });
  }
  check(await page.evaluate(() => [...document.images].every(i => !i.complete || i.naturalWidth > 0)), 'offline: broken images');
  net.down = false;
  await context.setOffline(false);

  const marker = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--e2e-marker').trim());
  const newBuild = value => { appendFileSync(join(SITE, 'css/components.css'), `\n:root { --e2e-marker: ${value}; }\n`); build(); };
  const workers = () => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { active: !!r.active, waiting: !!r.waiting, installing: !!r.installing }; });

  // a deploy with one unreachable file: the running version must stay, and a later load must retry
  newBuild(1);
  net.missing.add('css/components.css');
  net.log = [];
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  await page.waitForTimeout(3000);
  let state = await workers();
  check(state.active && !state.waiting && !state.installing, `broken deploy: unexpected worker state ${JSON.stringify(state)}`);
  await page.reload();
  await page.waitForSelector('.screen > *');
  check(await marker() === '', 'broken deploy: half-installed version is being served');
  await screen(page, 'o-after-broken-deploy', { shot: false });

  net.missing.clear();
  await page.waitForTimeout(1000);
  await page.reload();
  await page.waitForSelector('.mpbanner--update', { timeout: 30000 });
  check(await marker() === '', 'update applied without asking');
  await screen(page, 'o-update-toast');
  await Promise.all([page.waitForEvent('load'), click(page, '.mpbanner--update .btn')]);
  await page.waitForSelector('.screen > *');
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--e2e-marker').trim() === '1', null, { timeout: 10000 }).catch(() => {});
  check(await marker() === '1', 'update: the new version is not active after Reload');
  check(!carried || (await saved(page)).xp > 0, 'update: progress lost');

  // the broken deploy is expected to fail requests; everything else is not
  for (let i = problems.length - 1; i >= before; i--) if (/sw @ .*(HTTP 404 .*components\.css)/.test(problems[i])) problems.splice(i, 1);
  await context.close();
}

// ---- run ---------------------------------------------------------------------------------------

let browser;
try {
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const [name, run] of Object.entries({ journey, dark, bank, offline })) {
    if (!PHASES.includes(name)) continue;
    const t = Date.now();
    try { await run(browser); }
    catch (e) { problems.push(`${name} stopped at ${where}: ${e.message.replace(/\u001b\[[0-9;]*m/g, '').split('\n').filter(l => /intercept|not |waiting for|locator/.test(l)).slice(0, 8).join(' | ')}`); }
    console.log(`${name}: ${Math.round((Date.now() - t) / 1000)} s, ${problems.length} problem(s) so far`);
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  rmSync(OUT, { recursive: true, force: true });
}

console.log(JSON.stringify(stats));
if (problems.length) { console.error(`E2E FAILED (${problems.length})\n- ${[...new Set(problems)].slice(0, 60).join('\n- ')}`); process.exit(1); }
console.log(`E2E OK. Screenshots in ${SHOTS}`);
