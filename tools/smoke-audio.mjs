#!/usr/bin/env node
// Smoke test of install, offline and audio. Usage: node tools/smoke-audio.mjs
// Works on a temporary copy of the app (with its own tiny test MP3s and audio index), served
// under /voorrang/ like GitHub Pages. Needs ffmpeg and Playwright. Screenshots: SHOTS=/dir.
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8114;
const BASE = `http://localhost:${PORT}/voorrang/`;
const SHOTS = process.env.SHOTS || join(tmpdir(), 'voorrang-audio-shots');
mkdirSync(SHOTS, { recursive: true });

const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };
const step = msg => console.log(`- ${msg}`);

// ---- a copy of the app with test audio ---------------------------------------------------------
const APP = mkdtempSync(join(tmpdir(), 'voorrang-app-'));
for (const p of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'data', 'assets/fonts', 'assets/icons', 'assets/signs', 'tools/build-sw.mjs']) {
  cpSync(join(ROOT, p), join(APP, p), { recursive: true });
}
mkdirSync(join(APP, 'assets/audio'), { recursive: true });
const script = JSON.parse(readFileSync(join(ROOT, 'data/topics/priority/audio.json'), 'utf8'));
const index = [['priority-a01', 40, 440], ['priority-a02', 6, 550]].map(([id, seconds, hz]) => {
  const ep = script.episodes.find(e => e.id === id) || { id, title: id, kind: 'recall', summary: '', segments: [{ v: 'A', text: 'Test line.' }] };
  const file = `assets/audio/${id}.mp3`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=${hz}:duration=${seconds}`, '-ac', '1', '-b:a', '48k', join(APP, file)]);
  const lines = ep.segments.slice(0, 12);
  return { id, topic: 'priority', kind: ep.kind, title: ep.title, summary: ep.summary, file, seconds, bytes: statSync(join(APP, file)).size,
    hash: `test-${hz}`, cues: lines.map((l, i) => ({ t: Math.round(i * seconds / lines.length * 100) / 100, v: l.v, text: l.text })) };
});
writeFileSync(join(APP, 'data/audio-index.json'), JSON.stringify(index));
const build = () => execFileSync('node', [join(APP, 'tools/build-sw.mjs'), APP]).toString().trim();
step(build());

// ---- server: sub-path, byte ranges, request log, can go "down" ---------------------------------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
let down = false;
const log = [];
const server = createServer((req, res) => {
  if (down) { req.socket.destroy(); return; }
  const url = new URL(req.url, BASE);
  log.push(url.pathname + url.search);
  let path = url.pathname.startsWith('/voorrang/') ? url.pathname.slice('/voorrang/'.length) : null;
  if (path === '') path = 'index.html';
  const file = path && join(APP, path);
  if (!file || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
  const body = readFileSync(file);
  const headers = { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'max-age=600' };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    const start = +range[1], end = range[2] ? Math.min(+range[2], body.length - 1) : body.length - 1;
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1 });
    res.end(body.subarray(start, end + 1));
  } else { res.writeHead(200, { ...headers, 'content-length': body.length }); res.end(req.method === 'HEAD' ? undefined : body); }
});
await new Promise(r => server.listen(PORT, r));

let browser;
const wait = ms => new Promise(r => setTimeout(r, ms));
try {
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const run of [{ name: 'light', width: 412, height: 860, scheme: 'light' }, { name: 'dark360', width: 360, height: 740, scheme: 'dark' }]) {
    down = false;
    build();
    const context = await browser.newContext({ viewport: { width: run.width, height: run.height }, colorScheme: run.scheme, hasTouch: true });
    const page = await context.newPage();
    let offline = false;
    page.on('pageerror', e => problems.push(`[${run.name}] exception: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !offline && !/Failed to load resource/.test(m.text())) problems.push(`[${run.name}] console: ${m.text()}`); });
    page.on('request', r => { if (!/^(http:\/\/localhost:8114\/|data:|blob:)/.test(r.url())) problems.push(`[${run.name}] external request ${r.url()}`); });
    const shot = async name => {
      await wait(450);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(overflow <= 0, `${run.name} ${name}: ${overflow}px wider than the screen`);
      await page.screenshot({ path: join(SHOTS, `${run.name}-${name}.png`) });
    };
    const small = sel => page.$$eval(sel, els => els.filter(e => e.offsetParent).map(e => e.getBoundingClientRect())
      .filter(r => r.width < 43.5 || r.height < 43.5).map(r => `${Math.round(r.width)}x${Math.round(r.height)}`));
    const state = () => page.evaluate(async () => {
      const { player } = await import('./js/core/player.js');
      return { id: player.state.current?.id, playing: player.state.playing, time: player.time, error: player.state.error, rate: player.state.rate };
    });
    const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000 });

    step(`${run.name}: manifest, icons, service worker`);
    await page.goto(BASE);
    const manifest = await (await context.request.get(BASE + 'manifest.webmanifest')).json();
    check(manifest.start_url === './' && manifest.scope === './' && manifest.shortcuts.length === 4, 'manifest: start_url, scope or shortcuts');
    for (const icon of manifest.icons) check((await context.request.get(BASE + icon.src)).ok(), `icon missing: ${icon.src}`);
    await page.waitForSelector('.ob');
    for (let i = 0; i < 3; i++) await page.locator('.actionbar .btn--primary').click();
    await page.waitForSelector('.hero');
    await until(() => navigator.serviceWorker.controller);
    const cached = await page.evaluate(async () => {
      const name = (await caches.keys()).find(k => k.startsWith('voorrang-precache-'));
      return (await (await caches.open(name)).keys()).length;
    });
    const listed = (readFileSync(join(APP, 'sw-manifest.js'), 'utf8').match(/": "[0-9a-f]{16}"/g) || []).length - 0;
    check(cached > 200 && cached >= listed - 1, `precache holds ${cached} of ${listed} files`);

    step(`${run.name}: install offer`);
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = () => {}; e.userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(e);
    });
    await page.waitForSelector('.mpbanner--install');
    await shot('01-home-install');
    await page.locator('.mpbanner--install .iconbtn').click();
    check(!(await page.locator('.mpbanner--install').count()), 'install banner did not close');

    step(`${run.name}: audio screen and download`);
    await page.locator('.tab[data-tab="audio"]').click();
    await page.waitForSelector('.au-row');
    await shot('02-audio');
    check(await page.locator('.au-row').count() > 5, 'expected the scripted episodes to be listed');
    await page.locator('.au-row[data-id="priority-a01"] .au-dl').click();
    await page.waitForSelector('.au-row[data-id="priority-a01"] .au-dl.is-saved');
    const range = await page.evaluate(async () => {
      const r = await fetch('assets/audio/priority-a01.mp3?h=test-440', { headers: { range: 'bytes=100-199' } });
      return { status: r.status, header: r.headers.get('content-range'), length: (await r.arrayBuffer()).byteLength };
    });
    check(range.status === 206 && /^bytes 100-199\/\d+$/.test(range.header) && range.length === 100, `Range on cached MP3: ${JSON.stringify(range)}`);
    const bad = await page.evaluate(async () => (await fetch('assets/audio/priority-a01.mp3', { headers: { range: 'bytes=9999999-' } })).status);
    check(bad === 416, `out-of-range request gave ${bad}`);
    await page.locator('.au-row[data-id="priority-a01"]').scrollIntoViewIfNeeded();
    await shot('03-audio-downloaded');
    check(!(await small('.au-play, .au-dl, .au-row__main, .au-pill, .au-cont')).length, `small touch targets: ${await small('.au-play, .au-dl, .au-pill')}`);

    step(`${run.name}: offline (server down and browser offline)`);
    down = true; offline = true;
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('.au-row');
    const off = await page.evaluate(async () => ({
      shell: (await fetch('index.html')).status,
      data: (await (await fetch('data/topics/priority/questions.json')).json()).length,
      mp3: (await fetch('assets/audio/priority-a01.mp3', { headers: { range: 'bytes=0-9' } })).status,
    }));
    check(off.shell === 200 && off.data > 0 && off.mp3 === 206, `offline: ${JSON.stringify(off)}`);
    await page.locator('.au-row[data-id="priority-a01"] .au-row__main').click();
    await page.waitForSelector('dialog.np');
    await until(() => document.querySelector('.np__range').value > 5);
    await page.evaluate(async () => (await import('./js/core/player.js')).player.seek(21));
    await wait(1200);
    let s = await state();
    check(s.playing && s.time > 21.5 && s.time < 26 && !s.error, `offline play and seek: ${JSON.stringify(s)}`);
    check((await page.locator('.np__line.is-now').count()) === 1, 'no highlighted cue');
    await shot('04-now-playing');
    await page.locator('.np__line button').nth(2).click();
    await wait(500);
    s = await state();
    check(Math.abs(s.time - index[0].cues[2].t) < 2, `tap on a transcript line went to ${s.time}`);
    await page.locator('.np__opt').first().click();
    await page.getByRole('button', { name: '1.4×' }).click();
    check((await state()).rate === 1.4, 'speed not applied');
    await page.locator('.np__opt').nth(1).click();
    await shot('05-sleep-options');
    await page.getByRole('button', { name: '30 min' }).click();
    check(/Stops in (29|30) min/.test(await page.textContent('.np__opts')), 'sleep timer label');
    check(!(await small('.np__btn, .np__play, .np__opt, .np__line button, .np__range')).length, 'small touch targets in the sheet');
    const media = await page.evaluate(() => navigator.mediaSession.metadata && { t: navigator.mediaSession.metadata.title, a: navigator.mediaSession.metadata.artist, n: navigator.mediaSession.metadata.artwork.length });
    check(media && media.t === index[0].title && media.a === 'Voorrang' && media.n === 2, `media session: ${JSON.stringify(media)}`);
    await page.locator('dialog.np .sheet__head .iconbtn').click();
    await page.locator('.tab[data-tab="home"]').click();
    await page.waitForSelector('.hero');
    await page.waitForSelector('.mp');
    await shot('06-home-miniplayer');
    check(!(await small('.mp button')).length, 'small touch targets in the mini player');
    await page.locator('.mp__btn').click();
    await wait(200);
    check(!(await state()).playing, 'mini player pause');

    step(`${run.name}: resume, finish, auto-advance, missing download`);
    const before = (await state()).time;
    await page.reload();
    await page.waitForSelector('.hero');
    await page.locator('.tab[data-tab="audio"]').click();
    await page.waitForSelector('.au-cont');
    await page.locator('.au-cont').click();
    await page.waitForSelector('dialog.np');
    await wait(900);
    s = await state();
    check(s.id === 'priority-a01' && s.time >= before - 1 && s.rate === 1.4, `resume: was ${before}, now ${JSON.stringify(s)}`);
    await page.evaluate(async () => (await import('./js/core/player.js')).player.seek(39));
    // the next episode in the queue was never downloaded: offline it must say so
    await page.waitForSelector('.np__alert .callout', { timeout: 15000 });
    s = await state();
    check(s.id === 'priority-a02' && /offline/i.test(s.error), `after the end: ${JSON.stringify(s)}`);
    await shot('07-offline-error');
    const done = await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('voorrang:v1')); return { a: st.audio['priority-a01'], xp: st.xp }; });
    check(done.a?.done > 0 && done.xp >= 15, `listened state / XP: ${JSON.stringify(done)}`);

    down = false; offline = false;
    await context.setOffline(false);
    await page.locator('.np__play').click();
    await until(() => !document.querySelector('.np__alert .callout'));
    await page.locator('dialog.np .sheet__head .iconbtn').click();
    await page.waitForSelector('.au-row[data-id="priority-a01"] .au-done');

    step(`${run.name}: script without a recording`);
    await page.locator('.au-row:has(.au-play.is-off) .au-row__main').first().click();
    await page.waitForSelector('dialog.np .np__line');
    await shot('08-script-only');
    await page.locator('dialog.np .sheet__head .iconbtn').click();

    step(`${run.name}: update`);
    await page.locator('.mp [aria-label^="Stop"]').click();
    appendFileSync(join(APP, 'css/audio.css'), `\n/* update ${run.name} */\n`);
    build();
    log.length = 0;
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.waitForSelector('.mpbanner--update');
    const refetched = log.filter(u => !/sw(-manifest)?\.js|\.mp3/.test(u));   // unchanged files come from the old cache
    check(refetched.length === 1 && refetched[0].includes('css/audio.css'), `update re-downloaded: ${refetched.join(', ') || 'nothing'}`);
    await shot('09-update');
    await Promise.all([page.waitForEvent('load'), page.locator('.mpbanner--update .btn').click()]);
    await page.waitForSelector('.au-row');
    const after = await page.evaluate(async () => ({ css: await (await fetch('css/audio.css')).text(), caches: await caches.keys() }));
    check(after.css.includes(`update ${run.name}`), 'new version not active after Reload');
    check(after.caches.filter(k => k.startsWith('voorrang-precache-')).length === 1 && after.caches.includes('voorrang-audio-v1'), `caches after update: ${after.caches}`);

    step(`${run.name}: remove downloads`);
    await page.getByRole('button', { name: 'Remove downloads' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await until(() => !document.querySelector('.au-dl.is-saved'));
    await page.getByRole('button', { name: /^Download all/ }).click();
    await until(() => document.querySelectorAll('.au-dl.is-saved').length === 2);
    await context.close();
  }
} catch (e) {
  problems.push(`test stopped: ${e.message}`);
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  rmSync(APP, { recursive: true, force: true });
}

if (problems.length) { console.error(`SMOKE FAILED (${problems.length})\n- ${problems.join('\n- ')}`); process.exit(1); }
console.log(`SMOKE OK. Screenshots in ${SHOTS}`);
