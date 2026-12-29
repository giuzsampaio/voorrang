// Audio screen: episode list, offline downloads and the now-playing sheet with a synced transcript.
import { h, s, icon, mount, loadCss, button, iconButton, card, progressBar, topicBadge, sectionTitle, callout,
  empty, skeleton, sheet, confirm, toast, reducedMotion, plural } from '../core/ui.js';
import * as data from '../core/data.js';
import * as store from '../core/store.js';
import * as progress from '../core/progress.js';
import { player, catalog, playable, listened, continueTarget, onOpenNowPlaying, install, clock, RATES, SKIP } from '../core/player.js';
import { topicMeta } from '../core/topics.js';

const KIND = { briefing: 'Briefing', recall: 'Recall drill' };
const HOST = { A: 'Annie', B: 'You' };
const EXTRA = { title: 'Extra', color: '#F26B21', icon: 'flag' };

const mb = bytes => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(bytes >= 10485760 ? 0 : 1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const minutes = seconds => (seconds < 60 ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} min`);

// ---- downloads (module scope: they carry on when you leave the screen) --------------------------

const CACHE = 'voorrang-audio-v1';          // sw.js serves these, including byte ranges
const canStore = 'caches' in window;
const saved = new Map();                    // absolute file URL → { hash, bytes }
const busy = new Map();                     // episode id → 0..1
const waiting = [];                         // episodes still to fetch
const dlSubs = new Set();
let running = false;
let abort = null;

const fileUrl = ep => new URL(ep.src.split('?')[0], document.baseURI).href;
const stored = ep => (ep.src ? saved.get(fileUrl(ep)) : null);
const fresh = ep => { const r = stored(ep); return !!r && (!ep.hash || r.hash === ep.hash); };
const changed = () => { for (const fn of [...dlSubs]) fn(); };

async function scan() {
  if (!canStore) return;
  const cache = await caches.open(CACHE);
  const found = await Promise.all((await cache.keys()).map(async req => {
    const res = await cache.match(req);
    return [req.url, { hash: res.headers.get('x-voorrang-hash') || '', bytes: Number(res.headers.get('content-length')) || 0 }];
  }));
  saved.clear();
  for (const [url, rec] of found) saved.set(url, rec);
  changed();
}

async function fetchOne(ep) {
  const res = await fetch(ep.src, { cache: 'no-store', signal: abort.signal });
  if (res.status !== 200) {
    if (res.status === 404) ep.missing = true;
    throw new Error(res.status === 404 ? 'not generated yet' : `HTTP ${res.status}`);
  }
  const total = ep.bytes || Number(res.headers.get('content-length')) || 0;
  const chunks = [];
  let got = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    busy.set(ep.id, total ? Math.min(0.99, got / total) : 0.5);
    changed();
  }
  const blob = new Blob(chunks, { type: 'audio/mpeg' });
  const cache = await caches.open(CACHE);
  await cache.put(fileUrl(ep), new Response(blob, {
    headers: { 'content-type': 'audio/mpeg', 'content-length': String(blob.size), 'x-voorrang-hash': ep.hash },
  }));
  saved.set(fileUrl(ep), { hash: ep.hash, bytes: blob.size });
}

async function download(list) {
  if (!canStore) { toast('This browser cannot keep files for offline use.', { tone: 'bad' }); return; }
  for (const ep of list) {
    if (!playable(ep) || fresh(ep) || busy.has(ep.id)) continue;
    busy.set(ep.id, 0);
    waiting.push(ep);
  }
  changed();
  // ask the browser not to clear the downloads when the phone runs low on space
  navigator.storage?.persist?.().then(changed).catch(() => {});
  if (running) return;
  running = true;
  let failed = 0, ok = 0, reason = '';
  while (waiting.length) {
    const ep = waiting.shift();
    abort = new AbortController();
    try { await fetchOne(ep); ok++; }
    catch (e) {
      if (e.name !== 'AbortError') {
        failed++;
        reason = e.name === 'QuotaExceededError' ? 'the phone is out of space' : navigator.onLine ? e.message : 'you are offline';
        if (e.name === 'QuotaExceededError') for (const w of waiting.splice(0)) busy.delete(w.id);
      }
    }
    busy.delete(ep.id);
    changed();
  }
  running = false;
  changed();
  if (failed) toast(`${plural(failed, 'download')} failed: ${reason}.`, { tone: 'bad', icon: 'offline', ms: 4500 });
  else if (ok > 1) toast(`${plural(ok, 'episode')} saved for offline listening.`, { tone: 'good', icon: 'check' });
}

function cancelDownloads() {
  for (const w of waiting.splice(0)) busy.delete(w.id);
  abort?.abort();
  changed();
}

async function removeDownloads(ep) {
  const yes = await confirm({
    title: ep ? 'Remove this download?' : 'Remove all downloads?',
    body: ep ? `"${ep.title}" will need a connection again.` : 'The episodes will need a connection again. Your progress stays.',
    ok: 'Remove', danger: true, icon: 'trash',
  });
  if (!yes) return;
  if (ep) { const cache = await caches.open(CACHE); await cache.delete(fileUrl(ep)); }
  else { cancelDownloads(); await caches.delete(CACHE); }
  await scan();
}

// ---- small pieces ---------------------------------------------------------------------------------

const filled = d => s('path', { d, fill: 'currentColor', stroke: 'none' });
const glyph = (size, ...kids) => s('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
  'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, ...kids);
const prevGlyph = () => glyph(28, filled('M19 6.2v11.6a1 1 0 0 1-1.6.8L9.5 12.8a1 1 0 0 1 0-1.6l7.9-5.8a1 1 0 0 1 1.6.8z'), s('path', { d: 'M5.5 5.5v13', 'stroke-width': 2.6 }));
const nextGlyph = () => glyph(28, filled('M5 6.2v11.6a1 1 0 0 0 1.6.8l7.9-5.8a1 1 0 0 0 0-1.6L6.6 5.4a1 1 0 0 0-1.6.8z'), s('path', { d: 'M18.5 5.5v13', 'stroke-width': 2.6 }));
const jumpGlyph = back => h('span.np__jump',
  glyph(40, s('g', back ? {} : { transform: 'matrix(-1 0 0 1 24 0)' }, s('path', { d: 'M4.6 9.5A8 8 0 1 1 4 12.8' }), s('path', { d: 'M4.2 4.6v5.2h5.2' }))),
  h('small', String(SKIP)));

const roundBtn = (cls, label, child, onClick) => h(`button.${cls}`, { type: 'button', 'aria-label': label, onClick }, child);

// ---- now playing sheet -----------------------------------------------------------------------------

/** `target` without a recording shows its script; otherwise the sheet follows the player. */
function openSheet(target) {
  const follow = playable(target);
  let ep = target;
  let cueIndex = -1, dragging = false, touched = 0, panel = null;

  const head = h('div.np__head');
  const alert = h('div.np__alert', { role: 'status' });
  const range = h('input.np__range', { type: 'range', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Position' });
  const now = h('span.tnum'), total = h('span.tnum');
  const playBtn = roundBtn('np__play', 'Play', null, () => player.toggle());
  const prevBtn = roundBtn('np__btn', 'Previous episode', prevGlyph(), () => player.previous());
  const nextBtn = roundBtn('np__btn', 'Next episode', nextGlyph(), () => player.next());
  const speedBtn = h('button.np__opt', { type: 'button', onClick: () => showPanel('speed') });
  const sleepBtn = h('button.np__opt', { type: 'button', onClick: () => showPanel('sleep') });
  const options = h('div.np__panel', { hidden: true });
  const script = h('ol.np__script', { tabIndex: 0, 'aria-label': 'Transcript' });
  for (const ev of ['pointerdown', 'wheel', 'touchmove']) script.addEventListener(ev, () => { touched = Date.now(); }, { passive: true });

  range.addEventListener('input', () => { dragging = true; now.textContent = clock(range.value / 1000 * player.duration); paintRange(); });
  range.addEventListener('change', () => { dragging = false; player.seek(range.value / 1000 * player.duration); });
  const paintRange = () => range.style.setProperty('--p', `${range.value / 10}%`);

  const controls = follow && h('div.np__controls',
    h('div.np__scrub', range, h('div.np__times', now, total)),
    h('div.np__buttons', prevBtn,
      roundBtn('np__btn', `Back ${SKIP} seconds`, jumpGlyph(true), () => player.skip(-SKIP)),
      playBtn,
      roundBtn('np__btn', `Forward ${SKIP} seconds`, jumpGlyph(false), () => player.skip(SKIP)),
      nextBtn),
    h('div.np__opts', speedBtn, sleepBtn),
    options);

  function choices() {
    const chip = (label, on, onClick) => h('button.np__choice', { type: 'button', 'aria-pressed': String(on), onClick }, label);
    const { rate, sleep } = player.state;
    if (panel === 'speed') return RATES.map(r => chip(`${r}×`, r === rate, () => { player.setRate(r); showPanel(null); }));
    return [chip('Off', !sleep, () => pick(null)),
      ...[15, 30, 45].map(m => chip(`${m} min`, sleep?.minutes === m, () => pick(m))),
      chip('End of episode', !!sleep?.end, () => pick('end'))];
  }
  function pick(v) { player.setSleep(v); showPanel(null); }
  function showPanel(name) {
    panel = panel === name ? null : name;
    options.hidden = !panel;
    speedBtn.setAttribute('aria-expanded', String(panel === 'speed'));
    sleepBtn.setAttribute('aria-expanded', String(panel === 'sleep'));
    mount(options, panel ? choices() : null);
  }

  function drawEpisode() {
    const meta = topicMeta(ep.topic) || EXTRA;
    mount(head,
      ep.topic === 'extra' ? h('span.au-extra', icon('flag', { size: 22 })) : topicBadge(ep.topic, { size: 40 }),
      h('div', h('strong', ep.title), h('span', `${meta.short || meta.title} · ${KIND[ep.kind] || ep.kind}`)));
    cueIndex = -1;
    mount(script, ep.lines.map(line => {
      const seekable = follow && line.t != null;
      return h('li.np__line', { class: `is-${line.v === 'B' ? 'b' : 'a'}` },
        h(seekable ? 'button' : 'div', seekable
          ? { type: 'button', onClick: () => { player.seek(line.t + 0.01); player.play(); touched = 0; } }
          : {},
          h('span.np__host', HOST[line.v] || line.v), h('span.np__text', line.text)));
    }));
    script.scrollTop = 0;
  }

  function drawState() {
    const st = player.state;
    if (follow && st.current && st.current.id !== ep.id) { ep = st.current; drawEpisode(); }
    const active = follow && st.current?.id === ep.id;
    mount(alert,
      !follow && callout({ tone: 'info', title: 'Audio not generated yet', body: 'You can already read the script below.' }),
      active && st.error && callout({ tone: 'bad', title: st.error, body: playable(st.current) ? 'Tap play to try again.' : 'You can read the script below.' }));
    if (!follow) return;
    mount(playBtn, icon(st.playing ? 'pause' : 'play', { size: 34 }));
    playBtn.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
    playBtn.classList.toggle('is-waiting', st.playing && st.waiting);
    nextBtn.disabled = !player.hasNext();
    mount(speedBtn, icon('gauge', { size: 18 }), h('span', `Speed ${st.rate}×`));
    const sleep = st.sleep;
    mount(sleepBtn, icon('moon', { size: 18 }), h('span',
      !sleep ? 'Sleep timer' : sleep.end ? 'Stops after this' : `Stops in ${Math.max(1, Math.ceil((sleep.until - Date.now()) / 60000))} min`));
    sleepBtn.classList.toggle('is-on', !!sleep);
    if (panel) mount(options, choices());
  }

  function drawTime() {
    if (!follow || player.state.current?.id !== ep.id) return;
    const t = player.time, d = player.duration;
    if (!dragging) {
      range.value = d ? Math.round(t / d * 1000) : 0;
      now.textContent = clock(t);
      paintRange();
    }
    range.setAttribute('aria-valuetext', `${clock(t)} of ${clock(d)}`);
    total.textContent = clock(d);
    let i = -1;
    for (let k = 0; k < ep.lines.length && ep.lines[k].t != null && ep.lines[k].t <= t + 0.15; k++) i = k;
    if (i === cueIndex) return;
    script.children[cueIndex]?.classList.remove('is-now');
    cueIndex = i;
    const li = script.children[i];
    if (!li) return;
    li.classList.add('is-now');
    if (Date.now() - touched > 4000) {
      const top = script.scrollTop + li.getBoundingClientRect().top - script.getBoundingClientRect().top - script.clientHeight * 0.25;
      script.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }

  drawEpisode();
  const o = sheet({ title: follow ? 'Now playing' : 'Script', class: 'np', content: [head, alert, controls, script] });
  drawState();
  drawTime();
  const off = player.subscribe(type => { if (type !== 'time') drawState(); drawTime(); });
  o.closed.then(off);
  return o;
}

// ---- the screen -------------------------------------------------------------------------------------

export default {
  title: 'Audio',
  async render(root, params, ctx) {
    root.append(skeleton({ height: 140 }), skeleton({ lines: 6 }));
    const [, list] = await Promise.all([loadCss('css/audio.css'), catalog(), progress.ready()]);
    if (!ctx.isActive()) return;
    if (!list.length) {
      mount(root, empty({ icon: 'audio', title: 'No episodes yet', body: 'The audio lessons are not available yet.' }));
      return;
    }
    await scan().catch(e => console.warn('[audio] downloads not readable', e));
    if (!ctx.isActive()) return;

    let np = null;
    const show = ep => {
      if (np) return;
      np = openSheet(ep);
      np.closed.then(() => { np = null; });
    };
    const openCurrent = () => { if (player.state.current) show(player.state.current); };
    /** Start a list of episodes from its first one and show the player. */
    const playList = (eps, at) => {
      if (!eps.length) { toast('Nothing left to play here. Well done!', { icon: 'check', tone: 'good' }); return; }
      player.load(eps[0], { queue: eps.map(e => e.id), at });
      openCurrent();
    };

    // header ------------------------------------------------------------------------------------
    const heardText = h('p.au-hero__sub');
    const contTitle = h('strong'), contKicker = h('span');
    const contBtn = h('button.au-cont', { type: 'button', onClick: () => {
      const t = player.state.current && player.state.playing ? player.state.current : continueTarget();
      if (!t) return;
      if (player.state.current?.id !== t.id) player.load(t, { queue: list.filter(playable).map(e => e.id) });
      else player.play();
      openCurrent();
    } }, h('span.au-cont__go', icon('play', { size: 24 })), h('span.au-cont__text', contKicker, contTitle));
    const hero = h('section.plate.au-hero',
      h('h2', 'Listen on the go'), heardText, contBtn,
      h('div.au-hero__row',
        h('button.au-pill', { type: 'button', onClick: () => playList(list.filter(playable), 0) }, icon('list', { size: 18 }), h('span', 'Play all')),
        h('button.au-pill', { type: 'button', onClick: () => playList(list.filter(e => playable(e) && !listened(e.id))) }, icon('sparkle', { size: 18 }), h('span', 'Play unlistened'))));

    // install -----------------------------------------------------------------------------------
    const installBox = h('div');
    const drawInstall = () => mount(installBox,
      install.installed() ? null
        : install.canPrompt()
          ? card({ class: 'au-install' }, h('div', h('strong', 'Install the app'), h('p', 'Opens full screen and works offline.')),
            button('Install app', { variant: 'primary', icon: 'download', onClick: () => install.prompt() }))
          : h('details.au-help', h('summary', icon('download', { size: 20 }), h('span', 'Install on your phone')),
            h('ol', h('li', 'Open this page in Chrome on your Android phone.'),
              h('li', 'Tap the menu (three dots, top right).'),
              h('li', 'Tap "Add to Home screen" or "Install app" and confirm.'))));

    // offline -----------------------------------------------------------------------------------
    const dlText = h('p.au-off__text'), dlStore = h('p.au-off__store');
    const dlBar = progressBar(0, { tone: 'green', label: 'Download progress' });
    const allBtn = button('Download all', { variant: 'blue', icon: 'download', onClick: () => download(list) });
    const stopBtn = button('Cancel', { variant: 'ghost', onClick: cancelDownloads });
    const removeBtn = button('Remove downloads', { variant: 'ghost', icon: 'trash', onClick: () => removeDownloads() });
    const offline = card({ class: 'au-off' }, h('h3', 'Offline listening'), dlText, dlBar, dlStore,
      h('div.au-off__row', allBtn, stopBtn, removeBtn));
    let storeInfo = '';
    async function drawStorage() {
      if (!navigator.storage?.estimate) return;
      const [{ usage = 0 }, kept] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.() ?? false]);
      const text = `App storage on this phone: ${mb(usage)}${saved.size ? kept ? ' · protected from clean-up' : ' · Android may clear it if space runs low' : ''}`;
      if (text !== storeInfo) dlStore.textContent = storeInfo = text;
    }
    function drawOffline() {
      const have = list.filter(e => e.ready && !e.missing);
      const done = have.filter(fresh);
      const left = have.filter(e => !fresh(e));
      const size = [...saved.values()].reduce((n, r) => n + r.bytes, 0);
      dlText.textContent = !have.length ? 'Downloads appear here once the audio has been generated.'
        : `${done.length} of ${plural(have.length, 'episode')} downloaded${size ? ` · ${mb(size)}` : ''}`;
      const working = busy.size > 0;
      dlBar.hidden = !working;
      if (working) dlBar.set((done.length + [...busy.values()].reduce((a, b) => a + b, 0)) / (done.length + busy.size));
      const bytes = left.reduce((n, e) => n + e.bytes, 0);
      allBtn.hidden = working || !left.length || !canStore;
      allBtn.querySelector('.btn__label').textContent = `Download all${bytes ? ` (${mb(bytes)})` : ''}`;
      stopBtn.hidden = !working;
      removeBtn.hidden = working || !saved.size;
      if (!working) drawStorage().catch(() => {});
    }

    // list --------------------------------------------------------------------------------------
    const rows = [];
    function episodeRow(ep) {
      const play = h('button.au-play', { type: 'button', onClick: () => {
        if (!playable(ep)) show(ep);
        else if (player.state.current?.id === ep.id) player.toggle();
        else player.load(ep, { queue: list.filter(playable).map(e => e.id) });
      } });
      const meta = h('span.au-row__meta');
      const main = h('button.au-row__main', { type: 'button', onClick: () => {
        if (playable(ep)) { if (player.state.current?.id !== ep.id) player.load(ep, { queue: list.filter(playable).map(e => e.id) }); openCurrent(); }
        else show(ep);
      } }, h('strong', ep.title), meta);
      const dl = h('button.au-dl', { type: 'button', onClick: () => {
        if (busy.has(ep.id)) return;
        if (fresh(ep)) removeDownloads(ep); else download([ep]);
      } });
      const el = h('div.au-row', { dataset: { id: ep.id }, title: ep.summary }, play, main, dl);
      let last = '';
      rows.push(() => {
        const current = player.state.current?.id === ep.id;
        const playing = current && player.state.playing;
        const ok = playable(ep), done = listened(ep.id), have = fresh(ep), old = !have && !!stored(ep);
        const pos = progress.audioState(ep.id)?.position || 0;
        const pctBusy = busy.has(ep.id) ? Math.round(busy.get(ep.id) * 100) : null;
        const key = [current, playing, ok, done, have, old, pos > 0, pctBusy].join();
        if (key === last) return;
        last = key;
        el.classList.toggle('is-current', current);
        mount(play, icon(!ok ? 'list' : playing ? 'pause' : 'play', { size: 22 }));
        play.setAttribute('aria-label', `${!ok ? 'Read' : playing ? 'Pause' : 'Play'} ${ep.title}`);
        play.classList.toggle('is-off', !ok);
        mount(meta,
          h('span.au-kind', { class: `au-kind--${ep.kind}` }, KIND[ep.kind] || ep.kind),
          h('span.tnum', `${ok ? '' : '≈ '}${minutes(ep.seconds)}${ep.bytes ? ` · ${mb(ep.bytes)}` : ''}`),
          !ok && h('span', 'Audio not generated yet'),
          done ? h('span.au-done', icon('check', { size: 14, stroke: 3 }), 'Listened') : ok && pos > 0 && h('span', `at ${clock(pos)}`),
          have && h('span.au-saved', 'Offline'),
          old && h('span', 'New version'));
        dl.hidden = !ok || !canStore;
        dl.classList.toggle('is-saved', have);
        mount(dl, pctBusy != null ? h('span.au-dl__pct.tnum', `${pctBusy}%`) : icon(have ? 'check' : old ? 'refresh' : 'download', { size: 22 }));
        dl.setAttribute('aria-label', pctBusy != null ? `Downloading ${ep.title}` : have ? `Downloaded. Remove ${ep.title}` : `Download ${ep.title}`);
      });
      return el;
    }

    const groups = [...data.TOPIC_IDS, 'extra'].flatMap(id => {
      const eps = list.filter(e => e.topic === id);
      if (!eps.length) return [];
      const meta = topicMeta(id) || EXTRA;
      return [h('section.au-group',
        h('div.au-group__head', id === 'extra' ? h('span.au-extra', icon('flag', { size: 18 })) : topicBadge(id, { size: 32 }),
          sectionTitle(meta.short || meta.title)),
        h('div.list', eps.map(episodeRow)))];
    });

    function refresh() {
      const open = list.filter(playable);
      const heard = list.filter(e => listened(e.id)).length;
      const secs = open.reduce((n, e) => n + e.seconds, 0);
      heardText.textContent = open.length
        ? `${heard} of ${open.length} heard · ${secs >= 5400 ? `${(secs / 3600).toFixed(1)} hours` : minutes(secs)} in total`
        : 'The recordings are not generated yet. You can already read every script.';
      const current = player.state.playing && player.state.current;
      const target = current || continueTarget();
      contBtn.hidden = !target;
      if (target) {
        contKicker.textContent = current ? 'Now playing' : store.get('view.audio.last') ? 'Continue' : 'Start listening';
        contTitle.textContent = target.title;
      }
      hero.querySelector('.au-hero__row').hidden = !open.length;
      for (const fn of rows) fn();
    }

    mount(root, hero, installBox, offline, groups);
    drawInstall();
    refresh();
    drawOffline();

    const update = () => { refresh(); drawOffline(); };
    dlSubs.add(update);
    ctx.onCleanup(() => dlSubs.delete(update));
    ctx.onCleanup(player.subscribe(type => { if (type !== 'time') refresh(); }));
    ctx.onCleanup(install.subscribe(drawInstall));
    ctx.onCleanup(onOpenNowPlaying(openCurrent));
  },
};
