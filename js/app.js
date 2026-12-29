// Boot and hash router. Route table below; views are lazy-loaded and may be missing (→ stub).

import * as store from './core/store.js';
import * as data from './core/data.js';
import * as progress from './core/progress.js';
import { FIXTURE } from './core/env.js';
import { h, icon, appBar, overlays, confirm, closeTopOverlay } from './core/ui.js';

/** route name → { file in js/views/, bottom tab to highlight, title, focus: hide the tabs } */
export const ROUTES = {
  home:     { file: 'home',       tab: 'home',     title: 'Home' },
  learn:    { file: 'learn',      tab: 'learn',    title: 'Learn' },
  lesson:   { file: 'lesson',     tab: 'learn',    title: 'Lesson', focus: true },
  practice: { file: 'practice',   tab: 'practice', title: 'Practice' },
  quiz:     { file: 'quiz',       tab: 'practice', title: 'Quiz' },
  exam:     { file: 'exam',       tab: 'practice', title: 'Mock exam' },
  cards:    { file: 'flashcards', tab: 'practice', title: 'Flashcards' },
  signs:    { file: 'signs',      tab: 'practice', title: 'Signs' },
  signgame: { file: 'signgame',   tab: 'practice', title: 'Sign game' },
  story:    { file: 'story',      tab: 'learn',    title: 'Story' },
  traps:    { file: 'traps',      tab: 'practice', title: 'Trap lab' },
  glossary: { file: 'glossary',   tab: 'practice', title: 'Glossary' },
  audio:    { file: 'audio',      tab: 'audio',    title: 'Audio' },
  stats:    { file: 'stats',      tab: 'stats',    title: 'Me' },
  settings: { file: 'settings',   tab: 'stats',    title: 'Settings' },
};

const TABS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'learn', label: 'Learn', icon: 'road' },
  { id: 'practice', label: 'Practice', icon: 'target' },
  { id: 'audio', label: 'Audio', icon: 'audio' },
  { id: 'stats', label: 'Me', icon: 'user' },
];

const root = document.documentElement;
const viewEl = document.getElementById('view');
const barEl = document.getElementById('topbar');
const navEl = document.getElementById('nav');
const dockEl = document.getElementById('dock');

// ---- appearance -----------------------------------------------------------------------------

const darkQuery = matchMedia('(prefers-color-scheme: dark)');

function applyAppearance() {
  const { theme, reducedMotion } = store.get('settings');
  const resolved = theme === 'light' || theme === 'dark' ? theme : darkQuery.matches ? 'dark' : 'light';
  root.dataset.theme = resolved;
  if (reducedMotion) root.dataset.motion = 'reduce'; else delete root.dataset.motion;
  document.querySelector('meta[name="theme-color"]').content = resolved === 'dark' ? '#0C1220' : '#F8F5EE';
}

// ---- parsing and navigation -------------------------------------------------------------------

/** '#/lesson/priority-l01?x=1' → { name: 'lesson', args: ['priority-l01'], params: { x: '1', id: 'priority-l01' } } */
export function parseHash(hash) {
  const [path, query = ''] = String(hash || '').replace(/^#\/?/, '').split('?');
  const [name = '', ...args] = path.split('/').filter(Boolean).map(safeDecode);
  const params = Object.fromEntries(new URLSearchParams(query));
  if (args.length) params.id = args[0];
  return { name: name || 'home', args, params };
}

function safeDecode(s) { try { return decodeURIComponent(s); } catch { return s; } }

let depth = 0;          // position of the current entry in this session's history
let current = null;     // { token, cleanups }
let token = 0;
const scrolls = new Map();

export function navigate(hash, { replace = false } = {}) {
  if (replace) { history.replaceState({ i: depth }, '', hash); render(); }
  else if (hash === location.hash) render();
  else location.hash = hash;
}

function back() {
  if (depth > 0) history.back(); else navigate('#/home', { replace: true });
}

function teardown() {
  for (const o of [...overlays]) o.close(null);
  if (!current) return;
  const fns = current.cleanups.splice(0);
  current.dead = true;
  for (const fn of fns) runCleanup(fn);
}

function runCleanup(fn) {
  try { fn(); } catch (e) { console.warn('[router] cleanup failed', e); }
}

async function loadView(route) {
  try {
    const mod = await import(`./views/${route.file}.js`);
    if (mod.default && typeof mod.default.render === 'function') return mod.default;
    console.warn(`[router] views/${route.file}.js has no default export with render()`);
  } catch (e) {
    console.warn(`[router] views/${route.file}.js could not be loaded: ${e && e.message}`);
  }
  return (await import('./views/_stub.js')).default;
}

// ---- chrome ----------------------------------------------------------------------------------

function setTabs(active) {
  for (const a of navEl.children) {
    if (a.dataset.tab === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}

function buildNav() {
  navEl.replaceChildren(...TABS.map(t => h('a.tab', { href: `#/${t.id}`, dataset: { tab: t.id } },
    h('span.tab__pill', icon(t.icon, { size: 22 })), h('span.tab__label', t.label))));
  navEl.hidden = false;
}

function setFocus(on) { root.classList.toggle('is-focus', !!on); }

// ---- render -----------------------------------------------------------------------------------

async function render() {
  const { name, args, params } = parseHash(location.hash);
  const route = ROUTES[name];
  if (!route) { navigate('#/home', { replace: true }); return; }
  teardown();
  const me = { token: ++token, cleanups: [], dead: false };
  current = me;
  const view = await loadView(route);
  if (me.token !== token) return;

  const isRoot = TABS.some(t => t.id === name);
  const bar = { title: typeof view.title === 'function' ? view.title(params) : view.title || route.title, sub: '', actions: [], back: null };
  const drawBar = () => {
    if (me.dead) return;
    if (view.bar === false) { barEl.hidden = true; return; }
    const fresh = appBar({ title: bar.title, sub: bar.sub, actions: bar.actions, back: isRoot ? null : bar.back || back });
    if (bar.title instanceof Node) fresh.querySelector('.appbar__titles').replaceChildren(h('h1.appbar__title', bar.title));
    barEl.replaceChildren(...fresh.childNodes);
    barEl.classList.toggle('appbar--root', isRoot);
    barEl.hidden = false;
    document.title = typeof bar.title === 'string' && name !== 'home' ? `${bar.title} · Voorrang` : 'Voorrang · Dutch driving theory';
  };

  const ctx = {
    route: name,
    args,
    params,
    navigate,
    back,
    setTitle(title, sub = '') { bar.title = title; bar.sub = sub; drawBar(); },
    setActions(...nodes) { bar.actions = nodes.flat(); drawBar(); },
    setBack(to) { bar.back = to; drawBar(); },
    setFocus(on) { if (!me.dead) setFocus(on); },
    onCleanup(fn) { if (me.dead) runCleanup(fn); else me.cleanups.push(fn); },
    isActive: () => !me.dead,
    /** fn() returns confirm() options while leaving would lose something, else null. */
    setLeaveGuard(fn) { me.guard = fn; },
  };

  const screen = h('div.screen.screen--enter', { dataset: { route: name } });
  setTabs(route.tab);
  setFocus(route.focus);
  drawBar();
  viewEl.replaceChildren(screen);
  const y = scrolls.get(depth) || 0;
  window.scrollTo(0, 0);
  try {
    const cleanup = await view.render(screen, params, ctx);
    if (typeof cleanup === 'function') ctx.onCleanup(cleanup);
  } catch (e) {
    console.error(`[router] ${name} failed to render`, e);
    if (!me.dead) {
      const stub = (await import('./views/_stub.js')).default;
      screen.replaceChildren();
      stub.render(screen, params, ctx, { error: true });
    }
  }
  if (!me.dead && y) window.scrollTo(0, y);
}

// ---- boot ----------------------------------------------------------------------------------

// The hash has already changed when we hear about it, so a guarded view is kept by stepping back.
let restoring = null;   // resolves once that step back has happened
let asking = false;

async function guardLeave(options) {
  const state = history.state;
  const delta = state && typeof state.i === 'number' ? state.i - depth : null;   // null: a new entry
  if (delta === 0) return false;
  await new Promise(done => { restoring = done; if (delta === null) history.back(); else history.go(-delta); });
  if (asking) { closeTopOverlay(); return true; }          // Back while the question is open: stay
  asking = true;
  const me = current;
  const leave = await confirm(options);
  asking = false;
  if (leave && !me.dead) {
    me.guard = null;
    if (delta === null) history.forward(); else history.go(delta);
  }
  return true;
}

async function onHashChange() {
  if (restoring) { const done = restoring; restoring = null; done(); return; }
  const options = current && !current.dead && current.guard ? current.guard() : null;
  if (options && await guardLeave(options)) return;
  scrolls.set(depth, window.scrollY);
  const state = history.state;
  if (state && typeof state.i === 'number') depth = state.i;          // back / forward
  else { depth += 1; history.replaceState({ i: depth }, ''); scrolls.delete(depth); }
  render();
}

function watchDock() {
  const set = () => root.style.setProperty('--dock-h', `${dockEl.offsetHeight}px`);
  if (typeof ResizeObserver === 'function') new ResizeObserver(set).observe(dockEl);
  set();
}

async function registerServiceWorker() {
  if (FIXTURE || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('sw.js');
  } catch (e) { console.warn('[app] service worker not registered', e && e.message); }
}

function boot() {
  applyAppearance();
  darkQuery.addEventListener('change', applyAppearance);
  store.subscribe((_, path) => { if (!path || String(path).startsWith('settings')) applyAppearance(); });
  buildNav();
  watchDock();
  // the skip link must not change the hash: that belongs to the router
  document.querySelector('.skip').addEventListener('click', e => { e.preventDefault(); viewEl.focus(); });
  window.addEventListener('scroll', () => root.classList.toggle('is-scrolled', window.scrollY > 4), { passive: true });
  window.addEventListener('hashchange', onHashChange);
  if (history.state && typeof history.state.i === 'number') depth = history.state.i;
  else history.replaceState({ i: 0 }, '');
  data.signs();
  if (store.get('profile.onboarded')) progress.ready();
  render();
  import('./core/player.js').catch(e => console.warn('[app] audio player not available', e && e.message));
  registerServiceWorker();
}

boot();
