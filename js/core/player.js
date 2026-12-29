// The one audio player, the mini player in the dock, and the two app-shell prompts that live in
// the same place (update available, install the app). Imported once at boot by app.js.

import { h, icon, iconButton, button, loadCss, celebrate } from './ui.js';
import * as data from './data.js';
import * as store from './store.js';
import * as progress from './progress.js';

export const RATES = [0.8, 1, 1.2, 1.4, 1.6, 1.8, 2];
export const SKIP = 15;

// ---- catalogue ---------------------------------------------------------------------------------

let catalogJob = null;
let episodes = [];

/** Rough listening time of a script that has no recording yet (about 150 words a minute). */
const estimate = segments => Math.round(segments.reduce((n, s) => n + String(s.text || '').split(/\s+/).length, 0) / 2.5);

/**
 * Every episode in path order (topics, then extra): the scripts merged with data/audio-index.json.
 * `ready` = a recording is listed; `missing` is set later if the file turns out not to be there.
 */
export function catalog() {
  if (!catalogJob) {
    catalogJob = Promise.all([data.allAudio(), data.audioIndex()]).then(([scripts, index]) => {
      const listed = Array.isArray(index) ? index.filter(e => e && e.id) : [];
      const byId = new Map(listed.map(e => [e.id, e]));
      const known = new Set(scripts.map(s => s.id));
      const all = [...scripts, ...listed.filter(e => !known.has(e.id))];
      const order = [...data.TOPIC_IDS, 'extra'];
      episodes = all.map(script => {
        const rec = byId.get(script.id) || {};
        const segments = Array.isArray(script.segments) ? script.segments : [];
        const cues = Array.isArray(rec.cues) && rec.cues.length ? rec.cues : null;
        const ready = !!rec.file;
        return {
          id: script.id,
          topic: rec.topic || script.topic || 'extra',
          kind: rec.kind || script.kind || 'briefing',
          title: rec.title || script.title || script.id,
          summary: rec.summary || script.summary || '',
          ready,
          missing: false,
          src: ready ? data.url(rec.file) + (rec.hash ? `?h=${encodeURIComponent(rec.hash)}` : '') : '',
          seconds: Number(rec.seconds) || estimate(segments),
          bytes: Number(rec.bytes) || 0,
          hash: rec.hash || '',
          lines: cues || segments.map(s => ({ t: null, v: s.v, text: s.text })),
        };
      }).sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
      return episodes;
    });
  }
  return catalogJob;
}

export const episode = id => episodes.find(e => e.id === id) || null;
export const playable = e => !!e && e.ready && !e.missing;
export const listened = id => !!progress.audioState(id)?.done;

/** What "Continue" should play: the last episode if unfinished, else the next one not heard yet. */
export function continueTarget() {
  const open = episodes.filter(playable);
  const last = store.get('view.audio.last');
  const i = open.findIndex(e => e.id === last);
  if (i >= 0 && (!listened(last) || progress.audioState(last)?.position > 0)) return open[i];
  const after = i >= 0 ? [...open.slice(i + 1), ...open.slice(0, i)] : open;
  return after.find(e => !listened(e.id)) || null;
}

// ---- the player ---------------------------------------------------------------------------------

const audio = new Audio();
audio.preload = 'auto';

const state = {
  current: null,        // episode object
  queue: [],            // ids
  playing: false,
  waiting: false,
  error: '',
  rate: clampRate(store.get('view.audio.speed', 1)),
  sleep: null,          // null | { minutes, until } | { end: true }
};

let loaded = false;     // metadata of the current source is in: currentTime is meaningful
let startAt = 0;        // where to go once it is
let lastSaved = 0;
let sleepTimer = 0;
const subs = new Set();

function clampRate(r) { return Math.min(2, Math.max(0.8, Number(r) || 1)); }

function emit(type = 'state') {
  for (const fn of [...subs]) {
    try { fn(type, state); } catch (e) { console.warn('[player] listener failed', e); }
  }
}

const time = () => (loaded ? audio.currentTime : startAt);
const duration = () => (loaded && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : state.current?.seconds || 0);

/** Keep the resume point. Never after the end: audioDone() resets it. */
function save() {
  if (!state.current || !loaded || audio.ended) return;
  lastSaved = Date.now();
  const t = audio.currentTime;
  progress.audioProgress(state.current.id, t > 3 && t < duration() - 3 ? t : 0);
}

/**
 * Load an episode. `queue` (ids) decides what follows; by default every recorded episode.
 * `at` overrides the saved resume position.
 */
function load(ep, { autoplay = true, queue, at } = {}) {
  if (!playable(ep)) return false;
  if (queue) state.queue = queue;
  else if (!state.queue.includes(ep.id)) state.queue = episodes.filter(playable).map(e => e.id);
  if (state.current?.id === ep.id && !state.error) {
    if (at != null) seek(at);
    if (autoplay) play(); else emit();
    return true;
  }
  save();
  const resume = progress.audioState(ep.id)?.position || 0;
  state.current = ep;
  state.error = '';
  state.waiting = true;
  loaded = false;
  startAt = at != null ? at : resume < (ep.seconds || Infinity) - 5 ? resume : 0;
  store.set('view.audio.last', ep.id);
  audio.src = ep.src;
  audio.defaultPlaybackRate = audio.playbackRate = state.rate;
  setMetadata(ep);
  renderDock();
  emit();
  // called synchronously (also from 'ended') so that Android keeps playing with the screen off
  if (autoplay) play(); else audio.load();
  return true;
}

function play() {
  if (!state.current) return;
  if (state.error) {                                 // retry from where it failed
    const ep = state.current;
    if (!playable(ep)) return;
    const at = time();
    state.current = null;
    load(ep, { at });
    return;
  }
  const p = audio.play();
  if (p) p.catch(e => {
    if (e.name === 'AbortError') return;        // superseded by another source
    state.playing = false; state.waiting = false; emit();
  });
}

function pause() { audio.pause(); }
function toggle() { if (audio.paused || state.error) play(); else pause(); }

function seek(seconds) {
  if (!state.current) return;
  const t = Math.max(0, Math.min(Number(seconds) || 0, Math.max(0, duration() - 0.25)));
  if (loaded) audio.currentTime = t; else startAt = t;
  emit('time');
}

const skip = delta => seek(time() + delta);

/** The next or previous playable episode in the queue, or null. */
function neighbour(step) {
  const i = state.queue.indexOf(state.current?.id);
  if (i < 0) return null;
  for (let j = i + step; j >= 0 && j < state.queue.length; j += step) {
    const e = episode(state.queue[j]);
    if (playable(e)) return e;
  }
  return null;
}

function next() { const e = neighbour(1); if (e) load(e); }
function previous() {
  const e = neighbour(-1);
  if (time() > 5 || !e) seek(0); else load(e);
}

function setRate(rate) {
  state.rate = clampRate(rate);
  audio.defaultPlaybackRate = audio.playbackRate = state.rate;
  store.set('view.audio.speed', state.rate);
  emit();
}

/** minutes (15/30/45), 'end' (of this episode) or null to switch off. */
function setSleep(value) {
  clearTimeout(sleepTimer);
  if (!value) state.sleep = null;
  else if (value === 'end') state.sleep = { end: true };
  else {
    state.sleep = { minutes: value, until: Date.now() + value * 60000 };
    sleepTimer = setTimeout(checkSleep, value * 60000);
  }
  emit();
}

/** Timers are throttled in the background, so playback progress checks the deadline as well. */
function checkSleep() {
  if (state.sleep?.until && Date.now() >= state.sleep.until - 250) {
    state.sleep = null;
    clearTimeout(sleepTimer);
    pause();
    emit();
  }
}

/** Forget what is loaded; the mini player disappears. */
function stop() {
  save();
  setSleep(null);
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  Object.assign(state, { current: null, queue: [], playing: false, waiting: false, error: '' });
  loaded = false;
  if (ms) { ms.metadata = null; ms.playbackState = 'none'; }
  renderDock();
  emit();
}

audio.addEventListener('loadedmetadata', () => {
  loaded = true;
  if (startAt > 0) audio.currentTime = startAt;
  audio.playbackRate = state.rate;
  position();
  emit();
});
audio.addEventListener('play', () => { state.playing = true; if (ms) ms.playbackState = 'playing'; position(); emit(); });
audio.addEventListener('pause', () => {
  if (!audio.paused) return;
  state.playing = false; state.waiting = false;
  if (ms && state.current) ms.playbackState = 'paused';
  save(); position(); emit();
});
audio.addEventListener('playing', () => { state.waiting = false; emit(); });
audio.addEventListener('waiting', () => { state.waiting = true; emit(); });
audio.addEventListener('canplay', () => { if (state.waiting) { state.waiting = false; emit(); } });
audio.addEventListener('seeked', () => { position(); save(); emit('time'); });
audio.addEventListener('ratechange', () => position());
audio.addEventListener('timeupdate', () => {
  if (!loaded) return;
  if (!audio.paused && Date.now() - lastSaved > 5000) save();
  checkSleep();
  emit('time');
});

audio.addEventListener('ended', () => {
  const done = state.current;
  if (!done) return;
  const result = progress.audioDone(done.id);
  const endHere = state.sleep?.end;
  if (endHere) state.sleep = null;
  const following = neighbour(1);
  state.playing = false;
  if (following && !endHere) load(following);
  else { if (ms) ms.playbackState = 'paused'; emit(); }
  emit('done');
  if (document.visibilityState === 'visible' && !document.documentElement.classList.contains('is-focus')) celebrate(result, { quiet: true });
});

audio.addEventListener('error', async () => {
  const ep = state.current;
  if (!ep || !audio.getAttribute('src')) return;
  const at = time();
  Object.assign(state, { playing: false, waiting: false, error: 'This episode could not be played.' });
  emit();
  try {
    const res = await fetch(ep.src, { headers: { range: 'bytes=0-1' }, cache: 'no-store' });
    if (res.status === 404) { ep.missing = true; state.error = 'Audio not generated yet.'; }
  } catch { state.error = 'You are offline and this episode is not downloaded.'; }
  if (state.current !== ep) return;
  startAt = at; loaded = false;
  emit();
});

window.addEventListener('pagehide', () => { save(); store.flush(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { save(); store.flush(); } });

// ---- Media Session: lock screen, notification and headphone buttons ------------------------------

const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;

function setMetadata(ep) {
  if (!ms || typeof MediaMetadata !== 'function') return;
  const art = (size) => ({ src: new URL(`assets/icons/icon-${size}.png`, document.baseURI).href, sizes: `${size}x${size}`, type: 'image/png' });
  ms.metadata = new MediaMetadata({ title: ep.title, artist: 'Voorrang', album: 'Voorrang', artwork: [art(192), art(512)] });
}

function position() {
  if (!ms?.setPositionState || !loaded) return;
  const d = duration();
  try { ms.setPositionState({ duration: d, playbackRate: audio.playbackRate || 1, position: Math.min(audio.currentTime, d) }); }
  catch { /* values out of range while switching tracks */ }
}

if (ms) {
  const handlers = {
    play, pause,
    seekbackward: d => skip(-(d.seekOffset || SKIP)),
    seekforward: d => skip(d.seekOffset || SKIP),
    previoustrack: previous,
    nexttrack: next,
    seekto: d => seek(d.seekTime),
    stop,
  };
  for (const [action, fn] of Object.entries(handlers)) {
    try { ms.setActionHandler(action, fn); } catch { /* action not supported */ }
  }
}

export const player = {
  state, audio, load, play, pause, toggle, seek, skip, next, previous, setRate, setSleep, stop,
  hasNext: () => !!neighbour(1),
  get time() { return time(); },
  get duration() { return duration(); },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
};

// ---- now playing: the sheet belongs to the Audio view -------------------------------------------

let opener = null;
let wantSheet = false;

/** The Audio view registers how to open the sheet; returns the function that unregisters. */
export function onOpenNowPlaying(fn) {
  opener = fn;
  if (wantSheet) { wantSheet = false; queueMicrotask(() => opener?.()); }
  return () => { if (opener === fn) opener = null; };
}

export function openNowPlaying() {
  if (opener) { opener(); return; }
  wantSheet = true;
  location.hash = '#/audio';
}

// ---- install ------------------------------------------------------------------------------------

let installEvent = null;
const installSubs = new Set();
const installChanged = () => { for (const fn of [...installSubs]) fn(); renderDock(); };

export const install = {
  canPrompt: () => !!installEvent,
  installed: () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || !!store.get('view.install.done'),
  async prompt() {
    const e = installEvent;
    if (!e) return false;
    installEvent = null;
    e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === 'accepted') store.set('view.install.done', true);
    installChanged();
    return outcome === 'accepted';
  },
  subscribe(fn) { installSubs.add(fn); return () => installSubs.delete(fn); },
};

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvent = e;
  store.set('view.install.done', false);     // offered again after an uninstall
  installChanged();
});
window.addEventListener('appinstalled', () => { installEvent = null; store.set('view.install.done', true); installChanged(); });

// ---- updates ------------------------------------------------------------------------------------
// The new service worker installs and waits. We show "Update available", and only a tap on
// Reload activates it (postMessage 'skipWaiting'), then the page reloads once it has taken over.

let updateReg = null;
let updateHidden = false;

function offerUpdate(reg) { updateReg = reg; updateHidden = false; renderDock(); }

export function applyUpdate() {
  save(); store.flush();
  const worker = updateReg?.waiting;
  if (!worker) { location.reload(); return; }
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  worker.postMessage('skipWaiting');
}

function watchUpdates() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready.then(reg => {
    const track = worker => {
      if (!worker) return;
      const check = () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(reg); };
      worker.addEventListener('statechange', check);
      check();
    };
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg);
    track(reg.installing);
    reg.addEventListener('updatefound', () => track(reg.installing));
    // an installed app is resumed far more often than it is restarted
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}

// ---- the dock: update banner, install offer, mini player ------------------------------------------

const host = document.getElementById('miniplayer');
let mini = null;     // { root, title, sub, bar, toggle }

const onHome = () => /^#?\/?(home)?(\?.*)?$/.test(location.hash);

function banner(cls, ic, title, text, action, onDismiss) {
  return h(`div.mpbanner.${cls}`, { role: 'status' },
    h('span.mpbanner__icon', icon(ic, { size: 20 })),
    h('span.mpbanner__text', h('strong', title), text && h('span', text)),
    action,
    iconButton('close', { label: 'Dismiss', onClick: onDismiss }));
}

function buildMini() {
  const title = h('strong.mp__title');
  const sub = h('span.mp__sub');
  const bar = h('i.mp__fill');
  const toggleBtn = h('button.mp__btn', { type: 'button', onClick: toggle });
  const root = h('div.mp',
    h('div.mp__bar', { 'aria-hidden': 'true' }, bar),
    h('button.mp__open', { type: 'button', 'aria-label': 'Open now playing', onClick: openNowPlaying }, title, sub),
    toggleBtn,
    iconButton('close', { label: 'Stop and hide the player', onClick: stop }));
  return { root, title, sub, bar, toggle: toggleBtn, icon: '' };
}

function updateMini() {
  if (!mini || !state.current) return;
  const d = duration();
  mini.bar.style.width = `${d ? Math.min(100, (time() / d) * 100) : 0}%`;
  const name = state.playing ? 'pause' : 'play';
  if (mini.icon !== name) {
    mini.icon = name;
    mini.toggle.replaceChildren(icon(name, { size: 24 }));
    mini.toggle.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
  }
  if (mini.title.textContent !== state.current.title) mini.title.textContent = state.current.title;
  const sub = state.error || (state.waiting && state.playing ? 'Loading…' : `${clock(time())} / ${clock(d)}`);
  if (mini.sub.textContent !== sub) mini.sub.textContent = sub;
  mini.root.classList.toggle('has-error', !!state.error);
}

export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function renderDock() {
  if (!host) return;
  const nodes = [];
  if (updateReg && !updateHidden) {
    nodes.push(banner('mpbanner--update', 'refresh', 'Update available', '',
      button('Reload', { size: 'sm', variant: 'primary', onClick: applyUpdate }),
      () => { updateHidden = true; renderDock(); }));
  }
  // offered on Home until dismissed or installed
  if (installEvent && onHome() && !store.get('view.install.dismissed')) {
    nodes.push(banner('mpbanner--install', 'download', 'Install the app', 'Full screen and offline',
      button('Install app', { size: 'sm', variant: 'primary', onClick: () => install.prompt() }),
      () => { store.set('view.install.dismissed', true); renderDock(); }));
  }
  if (state.current) {
    mini = mini || buildMini();
    nodes.push(mini.root);
  }
  host.replaceChildren(...nodes);
  updateMini();
}

subs.add(updateMini);
window.addEventListener('hashchange', renderDock);
loadCss('css/audio.css').then(renderDock);
watchUpdates();
