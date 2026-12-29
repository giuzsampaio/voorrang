// Progress engine: the ONLY place where learning state changes.
// Views call record…()/…Done() and read the derived numbers; they never write store.q, store.xp, etc.

import * as store from './store.js';
import * as data from './data.js';
import { clock, dayKey, dayDiff, shiftDay, DAY_MS, FIXTURE } from './env.js';
import { TOPIC_IDS, TRAPS, TRAP_IDS, EXAM_DEFAULT, LEVELS } from './topics.js';

// ---- constants ---------------------------------------------------------------------------

/** Leitner intervals in days by box (1…6). Box 0 = never seen. */
export const INTERVALS = Object.freeze([0, 0, 1, 3, 7, 16, 35]);
export const MAX_BOX = 6;
/** How much a question in each box counts towards topic mastery. */
const STRENGTH = [0, 0.2, 0.5, 0.7, 0.85, 0.95, 1];
const RECENT_TOPIC = 30;
const RECENT_TRAP = 10;
const TARGET_PER_TOPIC = 75; // SPEC target, used until the real counts are known
export const XP = Object.freeze({
  firstCorrect: 10, repeatCorrect: 4, wrong: 1,
  lesson: 20, lessonStar: 5, lessonRepeat: 5,
  story: 30, storyPerfect: 10, storyRepeat: 10,
  exam: 40, examPass: 60,
  card: { again: 1, hard: 2, good: 3, easy: 3 },
  sign: 2, audio: 15,
  game: { round: 2, correct: 1, max: 12 },
});

const clamp01 = x => Math.max(0, Math.min(1, x));
const now = () => clock.now();

// ---- catalog (content counts needed for coverage, mastery and "next lesson") ----------------

const CATALOG_KEY = FIXTURE ? 'voorrang:catalog:fixture' : 'voorrang:catalog';
let catalog = readCatalog();
let readyJob = null;

function readCatalog() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CATALOG_KEY) : null;
    const c = raw ? JSON.parse(raw) : null;
    return c && typeof c === 'object' && c.counts && Array.isArray(c.lessons) ? c : null;
  } catch { return null; }
}

async function buildCatalog() {
  const [qs, ls, ex] = await Promise.all([data.allQuestions(), data.allLessons(), data.exam()]);
  const counts = {};
  for (const q of qs) counts[q.topic] = (counts[q.topic] || 0) + 1;
  catalog = {
    at: now(),
    counts,
    total: qs.length,
    lessons: ls.map(l => ({ id: l.id, topic: l.topic, title: l.title, minutes: l.minutes })),
    exam: { questions: ex.questions, minutes: ex.minutes, pass: ex.pass, blueprint: ex.blueprint },
  };
  try { localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog)); } catch { /* optional cache */ }
  return catalog;
}

/**
 * Load the content catalog (question counts per topic, lesson list, exam blueprint) once per
 * session. mastery(), readiness() and nextLesson() work before this resolves (from the cached
 * copy of the last session, or from SPEC defaults) but are exact afterwards.
 */
export function ready() {
  if (!readyJob) {
    readyJob = buildCatalog().catch(e => { console.warn('[progress] catalog failed', e); return catalog; });
  }
  return readyJob;
}

/** Exam description: { questions, minutes, pass, blueprint }. */
export function examInfo() {
  return (catalog && catalog.exam) || EXAM_DEFAULT;
}

/** Number of questions that exist for a topic (falls back to what has been seen / the SPEC target). */
export function questionCount(topic) {
  const known = catalog && catalog.counts ? catalog.counts[topic] : 0;
  if (known) return known;
  const seen = (store.get(`topics.${topic}.first`) || 0);
  return Math.max(TARGET_PER_TOPIC, seen);
}

/** Lesson list in path order [{ id, topic, title, minutes }] ([] until the catalog is known). */
export function lessonList() {
  return catalog ? catalog.lessons : [];
}

// ---- levels ------------------------------------------------------------------------------

function levelIndex(xp) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  return i;
}

/** Current level: { index, number, title, en, xp, floor, ceil, toNext, progress }. */
export function level(xp = store.get('xp') || 0) {
  const index = levelIndex(xp);
  const cur = LEVELS[index];
  const next = LEVELS[index + 1] || null;
  return {
    index, number: index + 1, title: cur.title, en: cur.en, xp,
    floor: cur.xp, ceil: next ? next.xp : null,
    toNext: next ? next.xp - xp : 0,
    next: next ? next.title : null,
    progress: next ? clamp01((xp - cur.xp) / (next.xp - cur.xp)) : 1,
  };
}

// ---- day, goal and streak ------------------------------------------------------------------

function day(s, key = dayKey(now())) {
  return s.days[key] || (s.days[key] = { xp: 0, n: 0, right: 0, ms: 0, cards: 0, goal: false });
}

function freezeAvailable(st, today) {
  return !st.freezes.some(d => Math.abs(dayDiff(d, today)) < 7);
}

function touchStreak(s) {
  const today = dayKey(now());
  const st = s.streak;
  if (st.last === today) return;
  const gap = st.last ? dayDiff(st.last, today) : Infinity;
  if (gap === 1) st.current += 1;
  else if (gap === 2 && st.current > 0 && freezeAvailable(st, today)) {
    st.freezes.push(shiftDay(today, -1)); // yesterday was saved by the weekly freeze
    if (st.freezes.length > 12) st.freezes = st.freezes.slice(-12);
    st.current += 1;
  } else st.current = 1;
  st.last = today;
  st.best = Math.max(st.best || 0, st.current);
}

/** Add XP inside an update(). Handles the day record, the daily goal, the streak and the clock achievements. */
function grant(s, amount) {
  if (!(amount > 0)) return 0;
  const d = day(s);
  s.xp += amount;
  d.xp += amount;
  if (!d.goal && d.xp >= s.settings.dailyGoal) { d.goal = true; s.counters.goalDays += 1; }
  touchStreak(s);
  const hour = new Date(now()).getHours();
  if (hour >= 23 || hour < 4) s.counters.night += 1;
  else if (hour >= 4 && hour < 7) s.counters.early += 1;
  return amount;
}

/** Streak as it stands right now: { current, best, doneToday, atRisk, freezeAvailable, frozen[] }. */
export function streak() {
  const st = store.get('streak');
  const today = dayKey(now());
  const gap = st.last ? dayDiff(st.last, today) : Infinity;
  const canFreeze = freezeAvailable(st, today);
  const alive = gap <= 1 || (gap === 2 && canFreeze);
  return {
    current: alive ? st.current : 0,
    best: st.best || 0,
    doneToday: gap === 0,
    atRisk: alive && gap >= 1 && st.current > 0,
    freezeAvailable: canFreeze,
    frozen: [...st.freezes],
  };
}

/** Today's numbers: { key, xp, goal, left, progress, done, answers, right, ms, cards }. */
export function today() {
  const s = store.get();
  const key = dayKey(now());
  const d = s.days[key] || { xp: 0, n: 0, right: 0, ms: 0, cards: 0, goal: false };
  const goal = s.settings.dailyGoal;
  return {
    key, xp: d.xp, goal, left: Math.max(0, goal - d.xp), progress: clamp01(d.xp / goal),
    done: d.xp >= goal, answers: d.n, right: d.right, ms: d.ms, cards: d.cards || 0,
  };
}

/** The last `n` days, oldest first: [{ key, date, xp, answers, right, goal, active, frozen, today }]. */
export function history(n = 7) {
  const s = store.get();
  const todayKey = dayKey(now());
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = shiftDay(todayKey, -i);
    const d = s.days[key];
    out.push({
      key, date: new Date(`${key}T12:00:00`), xp: d ? d.xp : 0, answers: d ? d.n : 0, right: d ? d.right : 0,
      ms: d ? d.ms : 0, goal: !!(d && d.goal), active: !!(d && d.xp > 0),
      frozen: s.streak.freezes.includes(key), today: key === todayKey,
    });
  }
  return out;
}

// ---- outcome plumbing ----------------------------------------------------------------------

/** Run a state change and report what it earned: { xp, levelUp, achievements, …extra }. */
function transact(fn) {
  let out = null;
  lastCard = null; // an undo is only valid for the very latest change
  store.update(s => {
    const beforeXp = s.xp;
    const extra = fn(s) || {};
    const fresh = unlockAchievements(s);
    const before = levelIndex(beforeXp);
    const after = levelIndex(s.xp);
    out = {
      ...extra,
      xp: s.xp - beforeXp,
      levelUp: after > before ? { index: after, number: after + 1, title: LEVELS[after].title, en: LEVELS[after].en } : null,
      achievements: fresh,
    };
  });
  return out;
}

// ---- questions ---------------------------------------------------------------------------

function applyAnswer(s, { question, correct, mode = 'quiz', ms = 0 }) {
  const t = now();
  const id = question.id;
  const topic = question.topic;
  const st = s.q[id] || (s.q[id] = { t: topic, seen: 0, right: 0, wrong: 0, streak: 0, box: 0, due: 0, last: 0 });
  const first = st.seen === 0;
  const wasMistake = !first && st.wrong > 0 && st.streak < 2;
  const due = first || t >= st.due;
  st.seen += 1;
  st.last = t;
  st.t = topic;
  if (correct) {
    st.right += 1;
    st.streak += 1;
    if (due) {
      st.box = Math.min(MAX_BOX, Math.max(st.box, 1) + 1);
      st.due = t + INTERVALS[st.box] * DAY_MS;
    }
    if (wasMistake && st.streak === 2) s.counters.fixed += 1;
  } else {
    st.wrong += 1;
    st.streak = 0;
    st.box = 1;
    st.due = t;
  }

  if (topic) {
    const tt = s.topics[topic] || (s.topics[topic] = { n: 0, right: 0, first: 0, firstRight: 0, recent: [] });
    tt.n += 1;
    if (correct) tt.right += 1;
    if (first) { tt.first += 1; if (correct) tt.firstRight += 1; }
    tt.recent.push(correct ? 1 : 0);
    if (tt.recent.length > RECENT_TOPIC) tt.recent = tt.recent.slice(-RECENT_TOPIC);
  }
  if (question.trap) {
    const tr = s.traps[question.trap] || (s.traps[question.trap] = { n: 0, right: 0, recent: [] });
    tr.n += 1;
    if (correct) tr.right += 1;
    tr.recent.push(correct ? 1 : 0);
    if (tr.recent.length > RECENT_TRAP) tr.recent = tr.recent.slice(-RECENT_TRAP);
  }

  const d = day(s);
  d.n += 1;
  if (correct) d.right += 1;
  d.ms += Math.max(0, Math.min(Number(ms) || 0, 5 * 60000));
  d.modes = d.modes || {};
  d.modes[mode] = (d.modes[mode] || 0) + 1;

  const c = s.counters;
  c.answers += 1;
  if (correct) { c.right += 1; c.run += 1; c.runBest = Math.max(c.runBest, c.run); } else c.run = 0;

  grant(s, correct ? (first ? XP.firstCorrect : XP.repeatCorrect) : XP.wrong);
  return { first, box: st.box, due: st.due };
}

/**
 * Record one answered question.
 * @param {{question: object, correct: boolean, mode?: string, ms?: number}} a  mode: 'lesson' | 'quiz' | 'review' | 'exam' | 'trap' | …
 * @returns {{xp: number, levelUp: object|null, achievements: object[], first: boolean, box: number, due: number}}
 */
export function recordAnswer(a) {
  if (!a || !a.question || !a.question.id) return { xp: 0, levelUp: null, achievements: [], first: false, box: 0, due: 0 };
  return transact(s => applyAnswer(s, a));
}

/** Stats of one question (zeros when never seen): { seen, right, wrong, streak, box, due, last }. */
export function questionStats(id) {
  return store.get('q')[id] || { seen: 0, right: 0, wrong: 0, streak: 0, box: 0, due: 0, last: 0 };
}

const isDue = (st, t) => !!st && st.seen > 0 && st.due <= t;
const isMistake = st => !!st && st.wrong > 0 && st.streak < 2;

/** Seen questions whose review date has come, most overdue first. */
export function dueQuestions(questions, limit = Infinity) {
  const q = store.get('q');
  const t = now();
  return (questions || []).filter(x => isDue(q[x.id], t))
    .sort((a, b) => q[a.id].due - q[b.id].due || q[a.id].box - q[b.id].box)
    .slice(0, limit);
}

/** Seen questions the learner struggles with, weakest first (never seen ones are not included). */
export function weakQuestions(questions, limit = Infinity) {
  const q = store.get('q');
  const score = st => (st.wrong / st.seen) * 2 + (st.streak === 0 ? 1.5 : 0) + (MAX_BOX - st.box) * 0.15 + Math.min(st.wrong, 5) * 0.2;
  return (questions || []).filter(x => q[x.id] && q[x.id].wrong > 0 && q[x.id].box < 4)
    .sort((a, b) => score(q[b.id]) - score(q[a.id]) || q[a.id].last - q[b.id].last)
    .slice(0, limit);
}

/** Open mistakes: answered wrong at least once and not yet right twice in a row since. Latest first. */
export function mistakes(questions) {
  const q = store.get('q');
  return (questions || []).filter(x => isMistake(q[x.id])).sort((a, b) => q[b.id].last - q[a.id].last);
}

/** Questions never answered, in the given order. */
export function unseenQuestions(questions, limit = Infinity) {
  const q = store.get('q');
  return (questions || []).filter(x => !q[x.id] || !q[x.id].seen).slice(0, limit);
}

/** Counts that need no content: { questions, cards, total } due right now, and open mistakes. */
export function dueCount() {
  const s = store.get();
  const t = now();
  let questions = 0, cards = 0, open = 0;
  for (const id in s.q) { if (isDue(s.q[id], t)) questions++; if (isMistake(s.q[id])) open++; }
  for (const id in s.cards) if (s.cards[id].seen > 0 && s.cards[id].due <= t) cards++;
  return { questions, cards, total: questions + cards, mistakes: open };
}

// ---- flashcards --------------------------------------------------------------------------

/** The scheduling rule of one card grade, without side effects. */
function scheduleCard(box, grade, t) {
  if (grade === 'again') return { box: 1, due: t + 60000 };
  if (grade === 'hard') {
    const same = Math.max(1, box);
    return { box: same, due: t + Math.max(10 * 60000, INTERVALS[same] * DAY_MS * 0.5) };
  }
  const up = Math.min(MAX_BOX, Math.max(box, 1) + (grade === 'easy' ? 2 : 1));
  return { box: up, due: t + INTERVALS[up] * DAY_MS };
}

/** When a card would come back for this grade, without recording anything: { box, due, ms }. */
export function previewCard(cardId, grade) {
  const t = now();
  const next = scheduleCard(cardStats(cardId).box, grade, t);
  return { ...next, ms: next.due - t };
}

let lastCard = null; // snapshot taken by recordCard, dropped by any other progress change
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/**
 * Record a flashcard review. grade: 'again' | 'hard' | 'good' | 'easy'.
 * again → box 1, back in a minute · hard → same box, half the interval · good → next box · easy → two boxes up.
 */
export function recordCard(cardId, grade) {
  if (!cardId || !XP.card[grade]) return { xp: 0, levelUp: null, achievements: [], box: 0, due: 0 };
  let snap = null;
  const out = transact(s => {
    const t = now();
    const key = dayKey(t);
    snap = copy({ id: cardId, key, card: s.cards[cardId], day: s.days[key], xp: s.xp, streak: s.streak, counters: s.counters, ach: Object.keys(s.ach) });
    const st = s.cards[cardId] || (s.cards[cardId] = { seen: 0, box: 0, due: 0, last: 0, lapses: 0 });
    st.seen += 1;
    st.last = t;
    if (grade === 'again' && st.box > 1) st.lapses += 1;
    Object.assign(st, scheduleCard(st.box, grade, t));
    s.counters.cards += 1;
    day(s).cards = (day(s).cards || 0) + 1;
    grant(s, XP.card[grade]);
    return { box: st.box, due: st.due };
  });
  lastCard = snap;
  return out;
}

/** Take back the latest recordCard(), if nothing else was recorded since. Returns the card id or null. */
export function undoCard() {
  const u = lastCard;
  if (!u) return null;
  lastCard = null;
  store.update(s => {
    if (u.card) s.cards[u.id] = u.card; else delete s.cards[u.id];
    if (u.day) s.days[u.key] = u.day; else delete s.days[u.key];
    s.xp = u.xp;
    s.streak = u.streak;
    s.counters = u.counters;
    for (const id of Object.keys(s.ach)) if (!u.ach.includes(id)) delete s.ach[id];
  });
  return u.id;
}

// ---- mini-games --------------------------------------------------------------------------

/**
 * A finished mini-game round ('trick', 'words', 'sign-name', …). Earns a little XP, so it counts for
 * the daily goal and the streak. Sign games already earn XP per answer (recordSign), so they only get
 * the round bonus. Nothing is earned for a round without any answer.
 * @returns {{xp: number, levelUp: object|null, achievements: object[]}}
 */
export function gameRound({ game, correct = 0, total = 0 } = {}) {
  if (!game || !(total > 0)) return { xp: 0, levelUp: null, achievements: [] };
  return transact(s => {
    const perAnswer = String(game).startsWith('sign') ? 0 : XP.game.correct * Math.max(0, Math.min(correct, total));
    s.counters.games = (s.counters.games || 0) + 1;
    grant(s, Math.min(XP.game.max, XP.game.round + perAnswer));
  });
}

/** Stats of one card (zeros when never seen): { seen, box, due, last, lapses }. */
export function cardStats(id) {
  return store.get('cards')[id] || { seen: 0, box: 0, due: 0, last: 0, lapses: 0 };
}

/**
 * Cards to study now: the due ones (most overdue first), then new ones in the given order.
 * @param {object[]} cards @param {number} [limit] @param {{fresh?: number}} [opts] cap on new cards (default: fill up to limit)
 */
export function dueCards(cards, limit = Infinity, { fresh = Infinity } = {}) {
  const c = store.get('cards');
  const t = now();
  const due = [], unseen = [];
  for (const card of cards || []) {
    const st = c[card.id];
    if (!st || !st.seen) unseen.push(card);
    else if (st.due <= t) due.push(card);
  }
  due.sort((a, b) => c[a.id].due - c[b.id].due);
  return [...due, ...unseen.slice(0, fresh)].slice(0, limit);
}

/** Deck overview for a set of cards: { total, fresh, due, learning, known }. known = box 4 or higher. */
export function cardCounts(cards) {
  const c = store.get('cards');
  const t = now();
  const out = { total: 0, fresh: 0, due: 0, learning: 0, known: 0 };
  for (const card of cards || []) {
    const st = c[card.id];
    out.total++;
    if (!st || !st.seen) { out.fresh++; continue; }
    if (st.due <= t) out.due++;
    if (st.box >= 4) out.known++; else out.learning++;
  }
  return out;
}

// ---- signs -------------------------------------------------------------------------------

/** Record one sign-trainer answer. A sign is "known" after two correct answers in a row. */
export function recordSign(code, correct) {
  if (!code) return { xp: 0, levelUp: null, achievements: [], known: false };
  return transact(s => {
    const st = s.signs[code] || (s.signs[code] = { seen: 0, right: 0, wrong: 0, streak: 0, last: 0 });
    st.seen += 1;
    st.last = now();
    if (correct) { st.right += 1; st.streak += 1; grant(s, XP.sign); } else { st.wrong += 1; st.streak = 0; }
    return { known: st.streak >= 2 };
  });
}

/** Mark a sign as looked at in the catalogue (no XP, no streak change). */
export function signSeen(code) {
  if (!code) return;
  store.update(s => {
    const st = s.signs[code] || (s.signs[code] = { seen: 0, right: 0, wrong: 0, streak: 0, last: 0 });
    st.viewed = now();
  });
}

/** { seen, right, wrong, streak, last, known } for one sign. */
export function signStats(code) {
  const st = store.get('signs')[code] || { seen: 0, right: 0, wrong: 0, streak: 0, last: 0 };
  return { ...st, known: st.streak >= 2 };
}

export function signKnown(code) { return signStats(code).known; }

/** How many signs are known. */
export function signsKnown() {
  const all = store.get('signs');
  let n = 0;
  for (const code in all) if (all[code].streak >= 2) n++;
  return n;
}

// ---- lessons, story, audio, exams ----------------------------------------------------------

/** Stars for a quiz score: 3 = at least 90%, 2 = at least 70%, 1 = at least 50%. No quiz = 3. */
export function starsFor(score, total) {
  if (!total) return 3;
  const r = score / total;
  return r >= 0.9 ? 3 : r >= 0.7 ? 2 : r >= 0.5 ? 1 : 0;
}

/** Finish a lesson. Returns { stars, best, firstTime, xp, levelUp, achievements }. */
export function lessonDone(lessonId, { score = 0, total = 0 } = {}) {
  return transact(s => {
    const stars = starsFor(score, total);
    const prev = s.lessons[lessonId];
    const firstTime = !prev;
    const rec = prev || (s.lessons[lessonId] = { done: now(), last: 0, stars: 0, best: 0, total, runs: 0 });
    const gained = Math.max(0, stars - rec.stars);
    rec.last = now();
    rec.runs += 1;
    rec.total = total;
    rec.best = Math.max(rec.best, score);
    rec.stars = Math.max(rec.stars, stars);
    if (total > 0 && score === total) rec.perfect = true;
    grant(s, firstTime ? XP.lesson + XP.lessonStar * stars : XP.lessonRepeat + XP.lessonStar * gained);
    return { stars, best: rec.stars, firstTime };
  });
}

/** State of a lesson or null: { done, last, stars, best, total, runs }. */
export function lessonState(id) {
  return store.get('lessons')[id] || null;
}

/** First lesson on the path that is not done yet: { id, topic, title, minutes } or null (all done / unknown). */
export function nextLesson() {
  const done = store.get('lessons');
  return lessonList().find(l => !done[l.id]) || null;
}

/** Finish a story chapter. Returns { firstTime, xp, levelUp, achievements }. */
export function storyDone(topic, { score = 0, total = 0 } = {}) {
  return transact(s => {
    const prev = s.story[topic];
    const firstTime = !prev;
    const rec = prev || (s.story[topic] = { done: now(), last: 0, best: 0, total, runs: 0 });
    rec.last = now();
    rec.runs += 1;
    rec.total = total;
    rec.best = Math.max(rec.best, score);
    grant(s, firstTime ? XP.story + (total > 0 && score === total ? XP.storyPerfect : 0) : XP.storyRepeat);
    return { firstTime };
  });
}

export function storyState(topic) {
  return store.get('story')[topic] || null;
}

/** Save the listening position of an audio episode (seconds). No XP. */
export function audioProgress(episodeId, position) {
  if (!episodeId) return;
  store.update(s => {
    const rec = s.audio[episodeId] || (s.audio[episodeId] = { done: 0, last: 0, position: 0 });
    rec.position = Math.max(0, Number(position) || 0);
    rec.last = now();
  });
}

/** Mark an audio episode as listened to the end (XP the first time). */
export function audioDone(episodeId) {
  if (!episodeId) return { xp: 0, levelUp: null, achievements: [] };
  return transact(s => {
    const rec = s.audio[episodeId] || (s.audio[episodeId] = { done: 0, last: 0, position: 0 });
    const firstTime = !rec.done;
    rec.done = rec.done || now();
    rec.last = now();
    rec.position = 0;
    if (firstTime) grant(s, XP.audio);
    return { firstTime };
  });
}

export function audioState(episodeId) {
  return store.get('audio')[episodeId] || null;
}

/**
 * Finish a mock exam and keep it in the history.
 * `answers`: [{ question, correct, response?, ms? }]. Each one is also recorded as a normal answer
 * (mode 'exam'), so do NOT call recordAnswer for them yourself. Pass { record: false } to skip that.
 * @returns {{pass: boolean, passMark: number, xp: number, levelUp: object|null, achievements: object[]}}
 */
export function examDone({ correct = 0, total = 0, byTopic = {}, durationMs = 0, answers = [], record = true } = {}) {
  return transact(s => {
    const info = examInfo();
    const passMark = total === info.questions ? info.pass : Math.ceil(total * (info.pass / info.questions));
    const pass = total > 0 && correct >= passMark;
    if (record) for (const a of answers) if (a && a.question && a.question.id) applyAnswer(s, { question: a.question, correct: !!a.correct, mode: 'exam', ms: a.ms || 0 });
    s.exams.push({
      at: now(), correct, total, pass, passMark, byTopic, durationMs,
      answers: answers.map(a => ({ id: a.question ? a.question.id : a.id, correct: !!a.correct, response: a.response === undefined ? null : a.response })),
    });
    // keep every result, but the per-answer detail only for the latest ten
    s.exams.slice(0, -10).forEach(e => { delete e.answers; });
    grant(s, XP.exam + (pass ? XP.examPass : 0));
    return { pass, passMark };
  });
}

/** Mock exam history, oldest first. */
export function exams() {
  return store.get('exams');
}

// ---- mastery, readiness, traps -------------------------------------------------------------

/** Mastery of a topic, 0–1: every question counts by its Leitner box (see STRENGTH), unseen = 0. */
export function mastery(topic) {
  const q = store.get('q');
  let sum = 0, seen = 0;
  for (const id in q) if (q[id].t === topic) { sum += STRENGTH[q[id].box] || 0; seen++; }
  const total = Math.max(questionCount(topic), seen);
  return total ? clamp01(sum / total) : 0;
}

/** Share of a topic's questions answered at least once, 0–1. */
export function coverage(topic) {
  const first = store.get(`topics.${topic}.first`) || 0;
  return clamp01(first / Math.max(questionCount(topic), first, 1));
}

/**
 * Readiness with its parts. Formula (documented in docs/DEV.md):
 *   per topic  expected = coverage × recent + (1 − coverage) × firstTry
 *   practice   = Σ blueprintWeight × expected
 *   score      = no mock yet: min(practice, 0.85) · with mocks: 0.65 × practice + 0.35 × mock
 */
export function readinessDetail() {
  const s = store.get();
  const info = examInfo();
  const weightSum = TOPIC_IDS.reduce((a, t) => a + (info.blueprint[t] || 0), 0) || 1;
  let practice = 0, answered = 0;
  const byTopic = TOPIC_IDS.map(topic => {
    const tt = s.topics[topic] || { n: 0, right: 0, first: 0, firstRight: 0, recent: [] };
    const cov = coverage(topic);
    const recent = tt.recent.length ? tt.recent.reduce((a, b) => a + b, 0) / tt.recent.length : 0;
    const firstTry = tt.firstRight / (tt.first + 6); // pessimistic until there is evidence
    const expected = clamp01(cov * recent + (1 - cov) * firstTry);
    const weight = (info.blueprint[topic] || 0) / weightSum;
    practice += weight * expected;
    answered += tt.n;
    return { topic, weight, coverage: cov, recent, firstTry, expected, answers: tt.n, mastery: mastery(topic) };
  });
  const last = s.exams.slice(-3).reverse();
  const w = [3, 2, 1];
  const mock = last.length ? last.reduce((a, e, i) => a + w[i] * (e.total ? e.correct / e.total : 0), 0) / last.reduce((a, e, i) => a + w[i], 0) : null;
  const raw = mock === null ? Math.min(practice, 0.85) : 0.65 * practice + 0.35 * mock;
  const score = Math.round(clamp01(raw) * 100);
  const passPct = Math.round((info.pass / info.questions) * 100);
  const band = score >= passPct ? 'ready' : score >= 70 ? 'close' : score >= 40 ? 'building' : 'starting';
  const label = { ready: 'Exam ready', close: 'Nearly there', building: 'Building up', starting: 'Getting started' }[band];
  return {
    score, band, label, practice, mock, mocks: s.exams.length, answered, byTopic,
    predicted: Math.round((score / 100) * info.questions), passMark: info.pass, questions: info.questions, passPct,
  };
}

/** Exam readiness, 0–100: the share of exam questions the learner would probably answer right. */
export function readiness() {
  return readinessDetail().score;
}

/** All sixteen trap patterns with tallies: [{ id, name, n, right, accuracy, recent, drilled }]. drilled = 3 or more right. */
export function trapStats() {
  const tr = store.get('traps');
  return TRAPS.map(t => {
    const st = tr[t.id] || { n: 0, right: 0, recent: [] };
    const recent = st.recent.length ? st.recent.reduce((a, b) => a + b, 0) / st.recent.length : null;
    return { id: t.id, name: t.name, n: st.n, right: st.right, wrong: st.n - st.right, accuracy: st.n ? st.right / st.n : null, recent, drilled: st.right >= 3 };
  });
}

/** Totals for a stats screen. */
export function summary() {
  const s = store.get();
  let ms = 0, activeDays = 0;
  for (const k in s.days) { ms += s.days[k].ms || 0; if (s.days[k].xp > 0) activeDays++; }
  const lessonsDone = Object.keys(s.lessons).length;
  const stars = Object.values(s.lessons).reduce((a, l) => a + (l.stars || 0), 0);
  return {
    xp: s.xp, level: level(s.xp), streak: streak(),
    answers: s.counters.answers, right: s.counters.right,
    accuracy: s.counters.answers ? s.counters.right / s.counters.answers : null,
    questionsSeen: Object.keys(s.q).length, questionsTotal: catalog ? catalog.total : null,
    lessonsDone, lessonsTotal: lessonList().length || null, stars,
    storyDone: Object.keys(s.story).length, cardsReviewed: s.counters.cards, cardsSeen: Object.keys(s.cards).length,
    signsKnown: signsKnown(), exams: s.exams.length, examsPassed: s.exams.filter(e => e.pass).length,
    bestRun: s.counters.runBest, activeDays, studyMs: ms, since: s.createdAt,
  };
}

// ---- achievements --------------------------------------------------------------------------

const lessonsDoneCount = s => Object.keys(s.lessons).length;
const topicLessonsDone = (s, topic) => {
  const list = lessonList().filter(l => l.topic === topic);
  return list.length > 0 && list.every(l => s.lessons[l.id]);
};
const known = s => { let n = 0; for (const c in s.signs) if (s.signs[c].streak >= 2) n++; return n; };
const pct = e => (e.total ? e.correct / e.total : 0);

/** id, title, description, icon name, [value(s), target]. Unlocked when value >= target. */
const ACHIEVEMENTS = [
  ['first-answer',   'Ignition',           'Answer your first question.',                         'bolt',    s => s.counters.answers, 1],
  ['answers-100',    'Century',            'Answer 100 questions.',                               'target',  s => s.counters.answers, 100],
  ['answers-500',    'High mileage',       'Answer 500 questions.',                               'gauge',   s => s.counters.answers, 500],
  ['run-20',         'Groene golf',        'A green wave: 20 correct answers in a row.',          'light',   s => s.counters.runBest, 20],
  ['fixed-10',       'Course correction',  'Turn 10 old mistakes into two correct answers in a row.', 'undo', s => s.counters.fixed, 10],
  ['first-lesson',   'First lesson',       'Finish a lesson.',                                    'learn',   lessonsDoneCount, 1],
  ['lessons-10',     'Getting around',     'Finish 10 lessons.',                                  'map',     lessonsDoneCount, 10],
  ['perfect-lesson', 'Clean sheet',        'Finish a lesson quiz without a single mistake.',      'star',    s => Object.values(s.lessons).filter(l => l.perfect).length, 1],
  ['stars-30',       'Star pupil',         'Collect 30 lesson stars.',                            'star',    s => Object.values(s.lessons).reduce((a, l) => a + (l.stars || 0), 0), 30],
  ['topic-done',     'Local knowledge',    'Finish every lesson of one topic.',                   'pin',     s => TOPIC_IDS.filter(t => topicLessonsDone(s, t)).length, 1],
  ['all-lessons',    'End of the road',    'Finish every lesson of all eight topics.',            'flag',    s => TOPIC_IDS.filter(t => topicLessonsDone(s, t)).length, 8],
  ['streak-3',       'Warming up',         'Study three days in a row.',                          'flame',   s => s.streak.best, 3],
  ['streak-7',       'A full week',        'Study seven days in a row.',                          'flame',   s => s.streak.best, 7],
  ['streak-30',      'Second nature',      'Study thirty days in a row.',                         'flame',   s => s.streak.best, 30],
  ['goal-1',         'Daily goal',         'Reach your daily XP goal.',                           'check',   s => s.counters.goalDays, 1],
  ['goal-7',         'Seven good days',    'Reach your daily goal on 7 days.',                    'calendar', s => s.counters.goalDays, 7],
  ['signs-50',       'Sign spotter',       'Know 50 signs (two correct answers in a row each).',  'sign',    known, 50],
  ['signs-150',      'Sign language',      'Know 150 signs.',                                     'sign',    known, 150],
  ['first-exam',     'Dress rehearsal',    'Finish a mock exam.',                                 'exam',    s => s.exams.length, 1],
  ['exam-pass',      'Geslaagd!',          'Pass a mock exam.',                                   'trophy',  s => s.exams.filter(e => e.pass).length, 1],
  ['exam-pass-3',    'No fluke',           'Pass three mock exams.',                              'trophy',  s => s.exams.filter(e => e.pass).length, 3],
  ['exam-ace',       'Bijna foutloos',     'Score 96% or more in a full mock exam.',              'medal',   s => s.exams.filter(e => e.total >= 40 && pct(e) >= 0.96).length, 1],
  ['traps-all',      'Trap-proof',         'Beat all sixteen trap patterns three times each.',    'trap',    s => TRAP_IDS.filter(t => s.traps[t] && s.traps[t].right >= 3).length, 16],
  ['story-1',        'Road trip',          'Finish a story chapter with Annie.',                  'story',   s => Object.keys(s.story).length, 1],
  ['story-8',        'Appeltaart',         'Finish all eight chapters. Annie owes you a pie.',    'pie',     s => TOPIC_IDS.filter(t => s.story[t]).length, 8],
  ['cards-100',      'Card shark',         'Review 100 flashcards.',                              'cards',   s => s.counters.cards, 100],
  ['listener',       'Good listener',      'Listen to three audio episodes to the end.',          'audio',   s => Object.values(s.audio).filter(a => a.done).length, 3],
  ['night-owl',      'Nachtuil',           'Study after 23:00.',                                  'moon',    s => s.counters.night, 1],
  ['early-bird',     'Vroege vogel',       'Study before 07:00.',                                 'sun',     s => s.counters.early, 1],
].map(([id, title, desc, icon, value, target]) => ({ id, title, desc, icon, value, target }));

function unlockAchievements(s) {
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (s.ach[a.id]) continue;
    let v = 0;
    try { v = a.value(s); } catch { v = 0; }
    if (v >= a.target) {
      s.ach[a.id] = now();
      fresh.push({ id: a.id, title: a.title, desc: a.desc, icon: a.icon });
    }
  }
  return fresh;
}

/** All achievements: [{ id, title, desc, icon, unlocked (timestamp|null), value, target, progress 0–1 }]. */
export function achievements() {
  const s = store.get();
  return ACHIEVEMENTS.map(a => {
    let v = 0;
    try { v = a.value(s); } catch { v = 0; }
    return { id: a.id, title: a.title, desc: a.desc, icon: a.icon, unlocked: s.ach[a.id] || null, value: Math.min(v, a.target), target: a.target, progress: clamp01(v / a.target) };
  });
}

// ---- settings ----------------------------------------------------------------------------

/** Current settings: { examDate, dailyGoal, theme, sound, haptics, reducedMotion }. */
export function settings() {
  return store.get('settings');
}

const SETTING_RULES = {
  examDate: v => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null),
  dailyGoal: v => Math.max(10, Math.min(500, Math.round(Number(v) || 60))),
  theme: v => (['auto', 'light', 'dark'].includes(v) ? v : 'auto'),
  sound: v => !!v,
  haptics: v => !!v,
  reducedMotion: v => !!v,
};

/** Change one setting (validated). Unknown keys are ignored. */
export function setSetting(key, value) {
  if (!SETTING_RULES[key]) return;
  store.set(`settings.${key}`, SETTING_RULES[key](value));
}

/** Days until the exam: { date: 'YYYY-MM-DD', days } (0 = today, negative = past) or null when no date is set. */
export function examCountdown() {
  const date = store.get('settings.examDate');
  if (!date) return null;
  return { date, days: dayDiff(dayKey(now()), date) };
}

/** Mark the first-run onboarding as done. */
export function setOnboarded() {
  store.set('profile.onboarded', true);
}
