// Content loader. Lazy, cached in memory, and tolerant: a missing or broken file gives an
// empty result and a console.warn, never an exception. All getters are async.

import { CONTENT_BASE, SIGN_BASE, FIXTURE } from './env.js';
import { TOPICS, TOPIC_IDS, STRATEGY, EXAM_DEFAULT, TRAPS, topicMeta } from './topics.js';

export { TOPICS, TOPIC_IDS, STRATEGY, EXAM_DEFAULT, TRAPS, topicMeta, FIXTURE, SIGN_BASE };

const cache = new Map();

/** Resolve a content path ('data/…', 'assets/…') against the active base (production or fixture). */
export function url(path) {
  return CONTENT_BASE + String(path).replace(/^\.?\//, '');
}

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const asArray = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : null);

/**
 * Fetch JSON once. `shape` turns the parsed value into the wanted form or returns null when it
 * is unusable; then `fallback()` is used instead.
 */
function load(path, shape, fallback) {
  if (cache.has(path)) return cache.get(path);
  const job = (async () => {
    try {
      const res = await fetch(url(path), { cache: 'no-cache' });
      if (!res.ok) { console.warn(`[data] ${path}: not available yet (HTTP ${res.status})`); return fallback(); }
      const shaped = shape(await res.json());
      if (shaped == null) { console.warn(`[data] ${path}: unexpected shape, ignored`); return fallback(); }
      return shaped;
    } catch (e) {
      console.warn(`[data] ${path}: could not be loaded (${e && e.message ? e.message : e})`);
      return fallback();
    }
  })();
  cache.set(path, job);
  return job;
}

/** Forget cached content (all of it, or one path). Useful after a content update. */
export function clearCache(path) {
  if (path) cache.delete(path); else cache.clear();
}

const empty = () => [];

// ---- topics ------------------------------------------------------------------------------

/** The eight topics in path order: [{ id, order, title, short, location, color, icon }]. */
export async function topics() { return TOPICS; }

/** lessons.json of a topic (or 'strategy'): { topic, title, intro, lessons: [...] }. Never null. */
export function lessons(topic) {
  const meta = topicMeta(topic);
  const fallback = () => ({ topic, title: meta ? meta.title : topic, intro: '', lessons: [] });
  if (!meta) return Promise.resolve(fallback());
  const path = topic === 'strategy' ? 'data/extra/strategy.json' : `data/topics/${topic}/lessons.json`;
  return load(path, v => {
    if (!isObj(v) || !Array.isArray(v.lessons)) return null;
    return {
      topic,
      title: typeof v.title === 'string' ? v.title : meta.title,
      intro: typeof v.intro === 'string' ? v.intro : '',
      lessons: v.lessons
        .filter(l => isObj(l) && typeof l.id === 'string')
        .map(l => ({ ...l, topic, blocks: Array.isArray(l.blocks) ? l.blocks.filter(isObj) : [], quiz: Array.isArray(l.quiz) ? l.quiz : [] })),
    };
  }, fallback);
}

/** The exam-strategy unit (lessons.json schema). */
export function strategy() { return lessons('strategy'); }

/** Topic id inside a content id: 'priority-l02' → 'priority', 'trap-q004' → 'trap'. */
export function topicOf(id) {
  const m = /^([a-z]+)-[a-z]+\d+$/.exec(String(id || ''));
  return m ? m[1] : null;
}

/** One lesson by id, with `topic`, `index`, `count`, `prev` and `next` (ids) added. Null when unknown. */
export async function lesson(id) {
  const topic = topicOf(id);
  if (!topic || !topicMeta(topic)) return null;
  const set = await lessons(topic);
  const index = set.lessons.findIndex(l => l.id === id);
  if (index < 0) return null;
  const prev = set.lessons[index - 1];
  const next = set.lessons[index + 1];
  return { ...set.lessons[index], topic, index, count: set.lessons.length, prev: prev ? prev.id : null, next: next ? next.id : null };
}

/** Every lesson in path order (eight topics, then strategy): [{ id, topic, title, minutes, quiz }]. */
export async function allLessons() {
  const sets = await Promise.all([...TOPIC_IDS, 'strategy'].map(lessons));
  return sets.flatMap(s => s.lessons.map(l => ({ id: l.id, topic: s.topic, title: l.title || l.id, minutes: l.minutes || 0, quiz: l.quiz })));
}

// ---- questions ---------------------------------------------------------------------------

const QTYPES = new Set(['single', 'yesno', 'multi', 'number', 'order', 'pick']);
const usableQuestion = q => typeof q.id === 'string' && QTYPES.has(q.type) && typeof q.prompt === 'string';
const shapeQuestions = v => { const a = asArray(v); return a ? a.filter(usableQuestion) : null; };

/** questions.json of one topic. */
export function questions(topic) {
  if (!TOPIC_IDS.includes(topic)) return Promise.resolve([]);
  return load(`data/topics/${topic}/questions.json`, shapeQuestions, empty);
}

/** The strategist's extra questions (ids trap-q###; `topic` is the real topic). */
export function trapQuestions() {
  return load('data/extra/trap-questions.json', shapeQuestions, empty);
}

/** Every question of every topic plus the trap questions. */
export async function allQuestions() {
  const sets = await Promise.all([...TOPIC_IDS.map(questions), trapQuestions()]);
  return sets.flat();
}

/** One question by id (any topic or trap-q###). Null when unknown. */
export async function question(id) {
  const topic = topicOf(id);
  const pool = topic === 'trap' ? await trapQuestions() : await questions(topic);
  return pool.find(q => q.id === id) || null;
}

/** Several questions by id, in the given order; unknown ids are dropped. */
export async function questionsById(ids) {
  const found = await Promise.all((ids || []).map(question));
  return found.filter(Boolean);
}

// ---- flashcards, story, audio ----------------------------------------------------------------

const shapeCards = v => { const a = asArray(v); return a ? a.filter(c => typeof c.id === 'string' && c.front && c.back) : null; };

export function flashcards(topic) {
  if (!TOPIC_IDS.includes(topic)) return Promise.resolve([]);
  return load(`data/topics/${topic}/flashcards.json`, shapeCards, empty);
}

export async function allFlashcards() {
  return (await Promise.all(TOPIC_IDS.map(flashcards))).flat();
}

/** story.json of a topic, or null when it is not written yet. */
export function story(topic) {
  if (!TOPIC_IDS.includes(topic)) return Promise.resolve(null);
  return load(`data/topics/${topic}/story.json`, v => (isObj(v) && Array.isArray(v.scenes) ? { ...v, topic } : null), () => null);
}

/** audio.json of a topic ('extra' = data/extra/audio.json): { topic, episodes: [...] }. */
export function audio(topic) {
  const path = topic === 'extra' ? 'data/extra/audio.json' : `data/topics/${topic}/audio.json`;
  if (topic !== 'extra' && !TOPIC_IDS.includes(topic)) return Promise.resolve({ topic, episodes: [] });
  return load(path, v => (isObj(v) && Array.isArray(v.episodes) ? { topic, episodes: v.episodes.filter(isObj) } : null), () => ({ topic, episodes: [] }));
}

/** All audio episodes in path order, each with `topic` added. */
export async function allAudio() {
  const sets = await Promise.all([...TOPIC_IDS, 'extra'].map(audio));
  return sets.flatMap(s => s.episodes.map(e => ({ ...e, topic: s.topic })));
}

/** data/audio-index.json (written by the audio engineer); {} when missing. */
export function audioIndex() {
  return load('data/audio-index.json', v => (isObj(v) || Array.isArray(v) ? v : null), () => ({}));
}

// ---- signs -------------------------------------------------------------------------------

const shapeSigns = v => { const a = asArray(v); return a ? a.filter(s => typeof s.code === 'string') : null; };
let signMap = null;

/** All signs (a-h.json + j-l.json). */
export async function signs() {
  const key = '#signs';
  if (!cache.has(key)) {
    cache.set(key, Promise.all([
      load('data/signs/a-h.json', shapeSigns, empty),
      load('data/signs/j-l.json', shapeSigns, empty),
    ]).then(parts => {
      const all = parts.flat();
      signMap = new Map(all.map(s => [s.code, s]));
      return all;
    }));
  }
  return cache.get(key);
}

/** One sign by code, or null. */
export async function sign(code) {
  await signs();
  return (signMap && signMap.get(code)) || null;
}

/** Synchronous lookup: works only after signs() has resolved once (the app preloads it at boot). */
export function signSync(code) {
  return (signMap && signMap.get(code)) || null;
}

/** URL of a sign image: the sign's `file` when known, else the conventional `<SIGN_BASE><code>.svg`. */
export function signUrl(code) {
  const s = signSync(code);
  return s && typeof s.file === 'string' ? s.file : `${SIGN_BASE}${encodeURIComponent(code)}.svg`;
}

// ---- extras ------------------------------------------------------------------------------

/** Trap patterns: traps.json merged over the built-in list, always all sixteen, in SPEC order. */
export async function traps() {
  const loaded = await load('data/extra/traps.json', asArray, empty);
  const byId = new Map(loaded.filter(t => typeof t.id === 'string').map(t => [t.id, t]));
  return TRAPS.map(t => ({ how: '', beat: '', examples: [], nl: '', ...t, ...(byId.get(t.id) || {}) }));
}

/** One trap pattern by id (with a readable name even when traps.json is missing). */
export async function trap(id) {
  return (await traps()).find(t => t.id === id) || null;
}

/** exam.json merged over the SPEC default: { questions, minutes, pass, blueprint, typeMix, notes, sources }. */
export function exam() {
  return load('data/extra/exam.json', v => {
    if (!isObj(v)) return null;
    const num = (x, d) => (Number.isFinite(x) && x > 0 ? x : d);
    return {
      ...EXAM_DEFAULT, ...v,
      questions: num(v.questions, EXAM_DEFAULT.questions),
      minutes: num(v.minutes, EXAM_DEFAULT.minutes),
      pass: num(v.pass, EXAM_DEFAULT.pass),
      blueprint: isObj(v.blueprint) ? { ...v.blueprint } : { ...EXAM_DEFAULT.blueprint },
      typeMix: isObj(v.typeMix) ? { ...v.typeMix } : { ...EXAM_DEFAULT.typeMix },
      notes: Array.isArray(v.notes) ? v.notes : [],
      sources: Array.isArray(v.sources) ? v.sources : [],
    };
  }, () => ({ ...EXAM_DEFAULT, blueprint: { ...EXAM_DEFAULT.blueprint }, typeMix: { ...EXAM_DEFAULT.typeMix }, notes: [], sources: [] }));
}

/** glossary.json: [{ nl, en, where, note? }]. */
export function glossary() {
  return load('data/extra/glossary.json', v => { const a = asArray(v); return a ? a.filter(g => g.nl && g.en) : null; }, empty);
}
