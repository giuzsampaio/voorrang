// One versioned JSON document in localStorage. Everything the learner has done lives here.
// Views read with get(); only js/core/progress.js should write learning state.
// View-private data (UI preferences, resume positions, …) belongs under `view.<yourView>`.

import { FIXTURE, clock } from './env.js';

export const VERSION = 1;
export const KEY = FIXTURE ? 'voorrang:v1:fixture' : 'voorrang:v1';
const SAVE_DELAY = 400;

const hasStorage = (() => {
  try { return typeof localStorage !== 'undefined' && localStorage !== null; } catch { return false; }
})();

/** A fresh document. Every key that core code reads must exist here. */
export function defaults() {
  return {
    app: 'voorrang',
    v: VERSION,
    createdAt: clock.now(),
    updatedAt: clock.now(),
    profile: { onboarded: false },
    settings: { examDate: null, dailyGoal: 60, theme: 'auto', sound: true, haptics: true, reducedMotion: false },
    xp: 0,
    q: {},        // per question: { t, seen, right, wrong, streak, box, due, last }
    cards: {},    // per flashcard: { seen, box, due, last, lapses }
    signs: {},    // per sign code: { seen, right, wrong, streak, last }
    lessons: {},  // per lesson id: { done, last, stars, best, total, runs }
    story: {},    // per topic: { done, last, best, total, runs }
    audio: {},    // per episode id: { done, last, position }
    exams: [],    // history: { at, correct, total, pass, byTopic, durationMs, answers? }
    topics: {},   // per topic: { n, right, first, firstRight, recent[] }
    traps: {},    // per trap id: { n, right, recent[] }
    days: {},     // per 'YYYY-MM-DD': { xp, n, right, ms, cards, goal }
    streak: { current: 0, best: 0, last: null, freezes: [] },
    counters: { answers: 0, right: 0, run: 0, runBest: 0, fixed: 0, cards: 0, games: 0, goalDays: 0, night: 0, early: 0 },
    ach: {},      // achievement id -> unlock timestamp
    view: {},     // free space for views: view.<name> = anything JSON
  };
}

/** Migration hook: bring an older (or partial) document up to VERSION. Never throws away progress. */
export function migrate(doc) {
  const base = defaults();
  if (!doc || typeof doc !== 'object') return base;
  const from = Number(doc.v) || 1;
  // Example for the future:
  // if (from < 2) { doc.newThing = convert(doc.oldThing); }
  void from;
  const out = { ...base, ...doc };
  for (const k of ['profile', 'settings', 'streak', 'counters']) {
    out[k] = { ...base[k], ...(doc[k] && typeof doc[k] === 'object' ? doc[k] : {}) };
  }
  for (const k of ['q', 'cards', 'signs', 'lessons', 'story', 'audio', 'topics', 'traps', 'days', 'ach', 'view']) {
    if (!out[k] || typeof out[k] !== 'object' || Array.isArray(out[k])) out[k] = {};
  }
  if (!Array.isArray(out.exams)) out.exams = [];
  if (!Array.isArray(out.streak.freezes)) out.streak.freezes = [];
  out.xp = Math.max(0, Number(out.xp) || 0);
  out.app = 'voorrang';
  out.v = VERSION;
  return out;
}

function read() {
  if (!hasStorage) return defaults();
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* blocked storage */ }
  if (!raw) return defaults();
  try { return migrate(JSON.parse(raw)); }
  catch (e) {
    console.warn('[store] saved progress was unreadable; a copy is kept under', KEY + ':corrupt', e);
    try { localStorage.setItem(KEY + ':corrupt', raw); } catch { /* ignore */ }
    return defaults();
  }
}

let state = read();
let timer = null;
let dirty = false;
const subs = new Set();

function notify(path) {
  for (const fn of [...subs]) {
    try { fn(state, path); } catch (e) { console.warn('[store] subscriber failed', e); }
  }
}

function schedule() {
  dirty = true;
  if (timer !== null || typeof setTimeout === 'undefined') return;
  timer = setTimeout(() => { timer = null; flush(); }, SAVE_DELAY);
}

/** Write pending changes now. Called automatically after a short delay and when the page is hidden. */
export function flush() {
  if (timer !== null) { clearTimeout(timer); timer = null; }
  if (!dirty || !hasStorage) { dirty = false; return true; }
  try {
    state.updatedAt = clock.now();
    localStorage.setItem(KEY, JSON.stringify(state));
    dirty = false;
    return true;
  } catch (e) {
    console.warn('[store] could not save progress', e);
    return false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}

function walk(path) {
  return String(path).split('.').filter(Boolean);
}

/**
 * Read state. get() returns the whole document, get('settings.theme') a nested value.
 * The returned objects are live: treat them as read-only and change them with set()/update().
 */
export function get(path, fallback) {
  if (!path) return state;
  let node = state;
  for (const key of walk(path)) {
    if (node == null || typeof node !== 'object') return fallback;
    node = node[key];
  }
  return node === undefined ? fallback : node;
}

/** Set a nested value by dot path, creating objects on the way. */
export function set(path, value) {
  const keys = walk(path);
  if (!keys.length) return;
  let node = state;
  for (const key of keys.slice(0, -1)) {
    if (!node[key] || typeof node[key] !== 'object') node[key] = {};
    node = node[key];
  }
  node[keys[keys.length - 1]] = value;
  schedule();
  notify(path);
}

/**
 * Change state with a function that mutates the document in place.
 * update(s => { s.xp += 10 })  or  update('view.cards', v => ({ ...v, flipped: true })) (path form: return the new value).
 */
export function update(pathOrFn, fn) {
  if (typeof pathOrFn === 'function') {
    const result = pathOrFn(state);
    schedule();
    notify('');
    return result;
  }
  const next = fn(get(pathOrFn));
  set(pathOrFn, next);
  return next;
}

/** Listen to changes: fn(state, path). Returns an unsubscribe function. */
export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

/** The document as pretty JSON (for export). */
export function exportJSON() {
  state.updatedAt = clock.now();
  return JSON.stringify({ ...state, exportedAt: new Date(clock.now()).toISOString() }, null, 2);
}

/** Download the progress document as a .json file. */
export function exportFile() {
  const stamp = new Date(clock.now()).toISOString().slice(0, 10);
  const blob = new Blob([exportJSON()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `voorrang-progress-${stamp}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return a.download;
}

/** Replace the document with imported JSON text. Returns { ok, error? }. */
export function importJSON(text) {
  let doc;
  try { doc = JSON.parse(text); } catch { return { ok: false, error: 'This file is not valid JSON.' }; }
  if (!doc || typeof doc !== 'object' || doc.app !== 'voorrang') {
    return { ok: false, error: 'This is not a Voorrang progress file.' };
  }
  if (Number(doc.v) > VERSION) {
    return { ok: false, error: 'This file comes from a newer version of the app. Update the app first.' };
  }
  delete doc.exportedAt;
  state = migrate(doc);
  dirty = true;
  flush();
  notify('');
  return { ok: true };
}

/** Read a File (from <input type="file">) and import it. Returns a Promise of { ok, error? }. */
export async function importFile(file) {
  if (!file) return { ok: false, error: 'No file chosen.' };
  try { return importJSON(await file.text()); }
  catch { return { ok: false, error: 'The file could not be read.' }; }
}

/** Erase progress. With keepSettings (default) the settings and the onboarding flag survive. */
export function reset({ keepSettings = true } = {}) {
  const fresh = defaults();
  if (keepSettings) {
    fresh.settings = { ...state.settings };
    fresh.profile = { ...state.profile };
  }
  state = fresh;
  dirty = true;
  flush();
  notify('');
}
