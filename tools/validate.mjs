#!/usr/bin/env node
// Validates all content JSON against SPEC.md. Usage: node tools/validate.mjs [topic|extra|signs] [--strict]
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const strict = args.includes('--strict');
const only = args.find(a => !a.startsWith('--')) || null;

export const TOPICS = ['basics', 'priority', 'signs', 'speed', 'parking', 'hazards', 'vehicle', 'law'];
export const TRAPS = ['may-vs-must', 'stop-vs-park', 'overtake-vs-pass', 'driver-vs-road-user', 'exception-word',
  'negation', 'absolute-words', 'number-swap', 'sign-lookalike', 'who-is-who', 'looks-safe', 'priority-illusion',
  'home-country-habit', 'picture-detail', 'scope', 'rule-hierarchy'];
const QTYPES = ['single', 'yesno', 'multi', 'number', 'order', 'pick'];
const BLOCKS = ['text', 'rule', 'trap', 'mnemonic', 'sign', 'scene', 'table', 'dutch', 'abroad'];
const KINDS = ['car', 'van', 'truck', 'bus', 'tram', 'motorcycle', 'moped', 'bicycle', 'pedestrian', 'tractor', 'horse', 'ambulance', 'police', 'fire'];
const ARMS = ['N', 'E', 'S', 'W'];
const SIGN_RE = /^(?:[A-L]\d{1,2}[a-z]?(?:-[A-Za-z0-9.]+)?|OB[A-Za-z0-9-]+)$/;

let errors = 0, warnings = 0;
const err = (f, m) => { errors++; console.log(`ERROR  ${f}: ${m}`); };
const warn = (f, m) => { warnings++; console.log(`warn   ${f}: ${m}`); };
const isStr = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;
const words = s => (s || '').trim().split(/\s+/).filter(Boolean).length;

function load(rel) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) return undefined;
  try { return JSON.parse(readFileSync(p, 'utf8')); }
  catch (e) { err(rel, `invalid JSON: ${e.message}`); return null; }
}

// ---- signs -------------------------------------------------------------------------------
const signCodes = new Set();
function validateSigns() {
  const dir = join(ROOT, 'data/signs');
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const rel = `data/signs/${f}`;
    const arr = load(rel);
    if (!Array.isArray(arr)) { if (arr !== null) err(rel, 'must be an array'); continue; }
    for (const s of arr) {
      const w = `${rel} [${s && s.code}]`;
      if (!s || !isStr(s.code) || !SIGN_RE.test(s.code)) { err(w, 'bad sign code'); continue; }
      if (signCodes.has(s.code)) err(w, 'duplicate sign code');
      signCodes.add(s.code);
      if (!isStr(s.name) || s.name.length > 40) err(w, 'name required, <= 40 chars');
      if (!isStr(s.meaning, 10)) err(w, 'meaning required');
      if (!isStr(s.series)) err(w, 'series required');
      if (!isStr(s.file) || !existsSync(join(ROOT, s.file))) err(w, `file missing: ${s.file}`);
      if (![1, 2, 3].includes(s.exam)) err(w, 'exam must be 1, 2 or 3');
      if (s.confusedWith && !Array.isArray(s.confusedWith)) err(w, 'confusedWith must be an array');
      if (!isStr(s.nl)) warn(w, 'nl (Dutch description) missing');
    }
  }
}
function checkSign(where, code) {
  if (!isStr(code) || !SIGN_RE.test(code)) return err(where, `bad sign code "${code}"`);
  if (signCodes.size && !signCodes.has(code)) (strict ? err : warn)(where, `sign "${code}" not in data/signs`);
}

// ---- scenes ------------------------------------------------------------------------------
function checkScene(where, sc) {
  if (!sc || typeof sc !== 'object') return err(where, 'scene must be an object');
  if (sc.center !== undefined && !['plain', 'roundabout'].includes(sc.center)) err(where, 'scene.center must be plain|roundabout');
  const arms = sc.arms && typeof sc.arms === 'object' ? Object.keys(sc.arms) : [];
  if (arms.length < 3 || arms.length > 4 || arms.some(a => !ARMS.includes(a))) err(where, 'scene.arms needs 3 or 4 of N,E,S,W');
  for (const a of arms) {
    const arm = sc.arms[a] || {};
    for (const k of Object.keys(arm)) if (!['surface', 'signs', 'sharkTeeth', 'stopLine', 'zebra', 'light', 'priority', 'oneWay'].includes(k)) err(where, `arm ${a}: unknown key "${k}"`);
    if (arm.surface && !['paved', 'unpaved', 'exit', 'erf', 'cyclepath'].includes(arm.surface)) err(where, `arm ${a}: bad surface`);
    if (arm.light && !['red', 'amber', 'green', 'flashing-amber', 'off'].includes(arm.light)) err(where, `arm ${a}: bad light`);
    if (arm.oneWay && !['in', 'out'].includes(arm.oneWay)) err(where, `arm ${a}: bad oneWay`);
    if (arm.signs) { if (!Array.isArray(arm.signs) || arm.signs.length > 2) err(where, `arm ${a}: signs must be an array of max 2`); else arm.signs.forEach(c => checkSign(where, c)); }
  }
  if (!Array.isArray(sc.actors) || sc.actors.length < 1 || sc.actors.length > 5) err(where, 'scene.actors needs 1–5 actors');
  const ids = new Set(); let you = 0;
  for (const ac of sc.actors || []) {
    if (!/^[A-E]$/.test(ac.id || '')) err(where, `actor id "${ac.id}" must be A–E`);
    if (ids.has(ac.id)) err(where, `duplicate actor id ${ac.id}`);
    ids.add(ac.id);
    if (!KINDS.includes(ac.kind)) err(where, `actor ${ac.id}: bad kind "${ac.kind}"`);
    if (ac.you) you++;
    if (ac.indicator && !['left', 'right', 'none'].includes(ac.indicator)) err(where, `actor ${ac.id}: bad indicator`);
    if (ac.kind === 'pedestrian') {
      if (!arms.includes(ac.cross)) err(where, `pedestrian ${ac.id}: "cross" must be an existing arm`);
      if (!ARMS.includes(ac.walk)) err(where, `pedestrian ${ac.id}: "walk" must be N|E|S|W`);
      else if (arms.includes(ac.cross) && ((['N', 'S'].includes(ac.cross)) !== (['E', 'W'].includes(ac.walk)))) err(where, `pedestrian ${ac.id}: walk direction must be across arm ${ac.cross}`);
    } else if (ac.onRoundabout) {
      if (sc.center !== 'roundabout') err(where, `actor ${ac.id}: onRoundabout needs center "roundabout"`);
      if (!arms.includes(ac.at)) err(where, `actor ${ac.id}: "at" must be an existing arm`);
      if (!arms.includes(ac.to)) err(where, `actor ${ac.id}: "to" must be an existing arm`);
    } else {
      if (!arms.includes(ac.from)) err(where, `actor ${ac.id}: "from" must be an existing arm`);
      if (!arms.includes(ac.to)) err(where, `actor ${ac.id}: "to" must be an existing arm`);
      if (ac.from === ac.to && sc.center !== 'roundabout') err(where, `actor ${ac.id}: from and to are the same`);
    }
  }
  if (you > 1) err(where, 'only one actor may have you:true');
  if (!isStr(sc.alt, 30)) err(where, 'scene.alt (full description) required');
  return ids;
}
function checkMedia(where, m, needScene) {
  if (m == null) { if (needScene) err(where, 'media.scene required for this type'); return null; }
  const keys = Object.keys(m);
  if (keys.length !== 1 || !['sign', 'signs', 'scene'].includes(keys[0])) return err(where, 'media must have exactly one of sign|signs|scene'), null;
  if (m.sign) checkSign(where, m.sign);
  if (m.signs) { if (!Array.isArray(m.signs) || m.signs.length < 2 || m.signs.length > 4) err(where, 'media.signs must list 2–4 codes'); else m.signs.forEach(c => checkSign(where, c)); }
  if (needScene && !m.scene) err(where, 'media.scene required for this type');
  return m.scene ? checkScene(where, m.scene) : null;
}

// ---- questions ---------------------------------------------------------------------------
const allQ = new Map();
function checkQuestion(rel, q, topic, lessonIds, idPrefix) {
  const w = `${rel} [${q && q.id}]`;
  if (!q || typeof q !== 'object') return err(rel, 'question must be an object');
  if (!new RegExp(`^${idPrefix}-q\\d{3}$`).test(q.id || '')) err(w, `id must match ${idPrefix}-q###`);
  if (allQ.has(q.id)) err(w, 'duplicate question id');
  allQ.set(q.id, q);
  if (!TOPICS.includes(q.topic)) err(w, `bad topic "${q.topic}"`);
  else if (topic && q.topic !== topic) err(w, `topic must be "${topic}"`);
  if (lessonIds && !lessonIds.has(q.lesson)) err(w, `lesson "${q.lesson}" not found in lessons.json`);
  if (!QTYPES.includes(q.type)) return err(w, `bad type "${q.type}"`);
  if (!isStr(q.prompt, 8)) err(w, 'prompt required'); else if (q.prompt.length > 200) err(w, `prompt too long (${q.prompt.length})`);
  if (q.context != null && (!isStr(q.context) || q.context.length > 240)) err(w, 'context must be a string <= 240 chars');
  const actorIds = checkMedia(w, q.media, ['order', 'pick'].includes(q.type));
  const opts = q.options;
  if (['single', 'multi'].includes(q.type)) {
    const [lo, hi] = q.type === 'single' ? [2, 4] : [3, 5];
    if (!Array.isArray(opts) || opts.length < lo || opts.length > hi || opts.some(o => !isStr(o))) err(w, `options must be ${lo}–${hi} strings`);
    else {
      if (new Set(opts.map(o => o.trim().toLowerCase())).size !== opts.length) err(w, 'duplicate options');
      if (opts.some(o => /all of the above|none of the above|both a and b|\b[ab] and [bc]\b/i.test(o))) err(w, 'options must be shuffle-safe');
      if (q.type === 'single' && !(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < opts.length)) err(w, 'answer must be an option index');
      if (q.type === 'multi' && !(Array.isArray(q.answer) && q.answer.length >= 2 && q.answer.length <= opts.length && q.answer.every((a, i) => Number.isInteger(a) && a >= 0 && a < opts.length && (i === 0 || a > q.answer[i - 1])))) err(w, 'answer must be >=2 ascending option indices');
    }
  } else if (opts !== undefined) err(w, `type ${q.type} must not have options`);
  if (q.type === 'yesno' && typeof q.answer !== 'boolean') err(w, 'answer must be true/false');
  if (q.type === 'number') { if (typeof q.answer !== 'number') err(w, 'answer must be a number'); if (!isStr(q.unit)) err(w, 'unit required'); }
  if (q.type === 'pick' && actorIds && !actorIds.has(q.answer)) err(w, 'answer must be an actor id');
  if (q.type === 'order' && actorIds) {
    const set = q.orderOf || [...actorIds];
    if (!Array.isArray(q.answer) || q.answer.length !== set.length || q.answer.some(a => !set.includes(a)) || new Set(q.answer).size !== q.answer.length) err(w, 'answer must order all actors (or orderOf)');
  }
  if (!isStr(q.explanation, 40)) err(w, 'explanation required (>= 40 chars)');
  if (!isStr(q.rule, 3)) err(w, 'rule (source) required');
  if (q.trap != null) { if (!TRAPS.includes(q.trap)) err(w, `unknown trap "${q.trap}"`); if (!isStr(q.trapNote, 10)) err(w, 'trapNote required when trap is set'); }
  if (![1, 2, 3].includes(q.difficulty)) err(w, 'difficulty must be 1, 2 or 3');
  if (!Array.isArray(q.tags) || q.tags.length < 1 || q.tags.length > 4 || q.tags.some(t => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t))) err(w, 'tags: 1–4 kebab-case strings');
}

function checkLessons(rel, data, topic, qIds) {
  if (!data || typeof data !== 'object') return new Set();
  if (data.topic !== topic) err(rel, `topic must be "${topic}"`);
  if (!isStr(data.title) || !isStr(data.intro)) err(rel, 'title and intro required');
  const ids = new Set();
  if (!Array.isArray(data.lessons) || data.lessons.length < 3) { err(rel, 'lessons array required'); return ids; }
  if (topic !== 'strategy' && (data.lessons.length < 5 || data.lessons.length > 8)) warn(rel, `expected 5–8 lessons, found ${data.lessons.length}`);
  const used = new Set();
  for (const l of data.lessons) {
    const w = `${rel} [${l.id}]`;
    if (!new RegExp(`^${topic}-l\\d{2}$`).test(l.id || '')) err(w, `id must match ${topic}-l##`);
    if (ids.has(l.id)) err(w, 'duplicate lesson id');
    ids.add(l.id);
    if (!isStr(l.title) || !isStr(l.summary)) err(w, 'title and summary required');
    if (!Number.isFinite(l.minutes)) err(w, 'minutes required');
    if (!Array.isArray(l.blocks) || l.blocks.length < 3) { err(w, 'blocks required'); continue; }
    let wc = 0; const types = new Set();
    for (const b of l.blocks) {
      if (!BLOCKS.includes(b.type)) { err(w, `unknown block type "${b.type}"`); continue; }
      types.add(b.type);
      if (['text', 'rule', 'trap', 'mnemonic', 'abroad'].includes(b.type) && !isStr(b.md, 5)) err(w, `${b.type} block needs md`);
      if (b.md && /<[a-z][^>]*>|^#{1,6}\s|\]\(http/im.test(b.md)) err(w, `${b.type} block: md must be light markdown only`);
      wc += words(b.md);
      if (b.type === 'rule' && !isStr(b.ref)) err(w, 'rule block needs ref');
      if (b.type === 'trap' && !TRAPS.includes(b.trap)) err(w, `trap block: unknown trap "${b.trap}"`);
      if (b.type === 'sign') { if (!Array.isArray(b.codes) || !b.codes.length) err(w, 'sign block needs codes'); else b.codes.forEach(c => checkSign(w, c)); }
      if (b.type === 'scene') checkScene(w, b.scene);
      if (b.type === 'table' && !(Array.isArray(b.headers) && Array.isArray(b.rows) && b.rows.every(r => Array.isArray(r) && r.length === b.headers.length))) err(w, 'table needs headers and matching rows');
      if (b.type === 'table') wc += words([...(b.headers || []), ...(b.rows || []).flat()].join(' '));
      if (b.type === 'dutch' && !(Array.isArray(b.terms) && b.terms.length && b.terms.every(t => isStr(t.nl) && isStr(t.en)))) err(w, 'dutch block needs terms[{nl,en}]');
    }
    if (topic !== 'strategy') for (const t of ['rule', 'trap', 'dutch']) if (!types.has(t)) warn(w, `no "${t}" block`);
    if (wc < 180) warn(w, `only ${wc} words`); if (wc > 700) warn(w, `${wc} words (long)`);
    if (qIds) {
      if (!Array.isArray(l.quiz) || l.quiz.length < 4) warn(w, 'quiz should list 5–8 question ids');
      for (const id of l.quiz || []) { if (!qIds.has(id)) err(w, `quiz id "${id}" not in questions.json`); if (used.has(id)) warn(w, `quiz id "${id}" used in two lessons`); used.add(id); }
    }
  }
  return ids;
}

function checkCards(rel, arr, topic, lessonIds) {
  if (!Array.isArray(arr)) return err(rel, 'must be an array');
  const ids = new Set();
  for (const c of arr) {
    const w = `${rel} [${c.id}]`;
    if (!new RegExp(`^${topic}-f\\d{3}$`).test(c.id || '')) err(w, `id must match ${topic}-f###`);
    if (ids.has(c.id)) err(w, 'duplicate id'); ids.add(c.id);
    if (c.topic !== topic) err(w, 'wrong topic');
    if (!lessonIds.has(c.lesson)) err(w, `lesson "${c.lesson}" not found`);
    if (!isStr(c.front) || c.front.length > 140) err(w, 'front required, <= 140 chars');
    if (!isStr(c.back) || c.back.length > 220) err(w, 'back required, <= 220 chars');
    if (c.sign) checkSign(w, c.sign);
  }
  if (arr.length < 40) warn(rel, `expected 40–50 cards, found ${arr.length}`);
}

function checkStory(rel, s, topic) {
  if (!s || typeof s !== 'object') return;
  if (s.topic !== topic) err(rel, 'wrong topic');
  if (s.chapter !== TOPICS.indexOf(topic) + 1) err(rel, `chapter must be ${TOPICS.indexOf(topic) + 1}`);
  for (const k of ['title', 'location', 'teaser']) if (!isStr(s[k])) err(rel, `${k} required`);
  if (!Array.isArray(s.scenes) || s.scenes.length < 6) return err(rel, 'scenes: 8–10 expected');
  let choices = 0; const ids = new Set();
  for (const sc of s.scenes) {
    const w = `${rel} [${sc.id}]`;
    if (!new RegExp(`^${topic}-s\\d{2}$`).test(sc.id || '')) err(w, `id must match ${topic}-s##`);
    if (ids.has(sc.id)) err(w, 'duplicate id'); ids.add(sc.id);
    if (!Array.isArray(sc.narration) || !sc.narration.length || sc.narration.some(p => !isStr(p, 20))) err(w, 'narration paragraphs required');
    if (sc.media) checkMedia(w, sc.media, false);
    if (sc.choice) {
      choices++;
      const o = sc.choice.options;
      if (!isStr(sc.choice.prompt)) err(w, 'choice.prompt required');
      if (!Array.isArray(o) || o.length < 2 || o.length > 3) err(w, 'choice needs 2–3 options');
      else { if (o.filter(x => x.correct === true).length !== 1) err(w, 'exactly one correct option'); if (o.some(x => !isStr(x.text) || !isStr(x.outcome, 20))) err(w, 'options need text and outcome'); }
    }
  }
  if (choices < 6) warn(rel, `only ${choices} scenes with a choice (6+ expected)`);
  if (!Array.isArray(s.debrief) || s.debrief.length < 3) err(rel, 'debrief needs 3+ takeaways');
}

function checkAudio(rel, a, topic) {
  if (!a || typeof a !== 'object') return;
  if (a.topic !== topic) err(rel, 'wrong topic');
  if (!Array.isArray(a.episodes) || !a.episodes.length) return err(rel, 'episodes required');
  const ids = new Set();
  for (const e of a.episodes) {
    const w = `${rel} [${e.id}]`;
    if (!new RegExp(`^${topic}-a\\d{2}$`).test(e.id || '')) err(w, `id must match ${topic}-a##`);
    if (ids.has(e.id)) err(w, 'duplicate id'); ids.add(e.id);
    if (!isStr(e.title) || !isStr(e.summary)) err(w, 'title and summary required');
    if (!isStr(e.kind)) err(w, 'kind required');
    if (!Array.isArray(e.segments) || e.segments.length < 10) { err(w, 'segments required'); continue; }
    let wc = 0;
    e.segments.forEach((s, i) => {
      if (typeof s.pause === 'number') { if (s.pause <= 0 || s.pause > 10) err(w, `segment ${i}: pause 0–10 s`); return; }
      if (!['A', 'B'].includes(s.v)) err(w, `segment ${i}: v must be "A" or "B"`);
      if (!isStr(s.text)) return err(w, `segment ${i}: text required`);
      if (s.text.length > 400) err(w, `segment ${i}: text > 400 chars (${s.text.length})`);
      if (/[*_#\[\]<>{}|]|km\/h|\bm\/s\b|‰|%/.test(s.text)) err(w, `segment ${i}: symbols/markdown not allowed in speech: "${s.text.slice(0, 50)}…"`);
      if (/\b[A-L]\d{1,2}[a-z]?\b/.test(s.text) && !/\bA\d{1,2}\b/.test(s.text)) warn(w, `segment ${i}: looks like a sign code in speech`);
      wc += words(s.text);
    });
    if (wc < 800) warn(w, `only ${wc} words`); if (wc > 1700) warn(w, `${wc} words (long)`);
  }
}

// ---- run ---------------------------------------------------------------------------------
if (!only || only === 'signs' || TOPICS.includes(only) || only === 'extra') validateSigns();
const summary = [];
for (const topic of TOPICS) {
  if (only && only !== topic) continue;
  const base = `data/topics/${topic}`;
  const lessons = load(`${base}/lessons.json`);
  const questions = load(`${base}/questions.json`);
  if (lessons === undefined && questions === undefined) { if (only) err(base, 'no content found'); continue; }
  const qIds = new Set(Array.isArray(questions) ? questions.map(q => q && q.id) : []);
  const lessonIds = lessons ? checkLessons(`${base}/lessons.json`, lessons, topic, qIds) : new Set();
  if (lessons === undefined) err(base, 'lessons.json missing');
  const c = { single: 0, yesno: 0, multi: 0, number: 0, order: 0, pick: 0, scene: 0, sign: 0, trap: 0 };
  if (Array.isArray(questions)) {
    for (const q of questions) {
      checkQuestion(`${base}/questions.json`, q, topic, lessonIds, topic);
      if (q && c[q.type] !== undefined) c[q.type]++;
      if (q && q.media && q.media.scene) c.scene++;
      if (q && q.media && (q.media.sign || q.media.signs)) c.sign++;
      if (q && q.trap) c.trap++;
    }
    const n = questions.length, rel = `${base}/questions.json`;
    if (n < 70) warn(rel, `expected ~75 questions, found ${n}`);
    if (c.yesno < 12) warn(rel, `yesno: ${c.yesno} (12+ expected)`);
    if (c.multi < 6) warn(rel, `multi: ${c.multi} (6+ expected)`);
    if (topic === 'priority' && c.scene < 25) warn(rel, `scene questions: ${c.scene} (25+ expected)`);
    if (c.trap < n * 0.4) warn(rel, `trap questions: ${c.trap} (40%+ expected)`);
    if (lessons) { const inQuiz = new Set(lessons.lessons.flatMap(l => l.quiz || [])); const orphan = questions.filter(q => !inQuiz.has(q.id)).length; if (orphan > n * 0.6) warn(rel, `${orphan} questions are in no lesson quiz (fine, but each lesson needs 5–8)`); }
  } else if (questions === undefined) err(base, 'questions.json missing');
  const cards = load(`${base}/flashcards.json`);
  if (cards === undefined) err(base, 'flashcards.json missing'); else if (cards) checkCards(`${base}/flashcards.json`, cards, topic, lessonIds);
  const story = load(`${base}/story.json`);
  if (story === undefined) err(base, 'story.json missing'); else checkStory(`${base}/story.json`, story, topic);
  const audio = load(`${base}/audio.json`);
  if (audio === undefined) err(base, 'audio.json missing'); else checkAudio(`${base}/audio.json`, audio, topic);
  summary.push(`${topic}: ${lessons ? lessons.lessons.length : 0} lessons, ${Array.isArray(questions) ? questions.length : 0} questions ${JSON.stringify(c)}, ${Array.isArray(cards) ? cards.length : 0} cards, ${story && story.scenes ? story.scenes.length : 0} story scenes, ${audio && audio.episodes ? audio.episodes.length : 0} audio episodes`);
}

if (!only || only === 'extra') {
  const traps = load('data/extra/traps.json');
  if (Array.isArray(traps)) {
    const seen = new Set(traps.map(t => t.id));
    for (const t of TRAPS) if (!seen.has(t)) err('data/extra/traps.json', `missing trap "${t}"`);
    for (const t of traps) { if (!TRAPS.includes(t.id)) err('data/extra/traps.json', `unknown trap id "${t.id}"`); for (const k of ['name', 'how', 'beat']) if (!isStr(t[k])) err(`data/extra/traps.json [${t.id}]`, `${k} required`); if (!Array.isArray(t.examples) || t.examples.length < 2) err(`data/extra/traps.json [${t.id}]`, '2+ examples required'); }
  } else if (only === 'extra' && traps === undefined) err('data/extra/traps.json', 'missing');
  const exam = load('data/extra/exam.json');
  if (exam) {
    if (exam.questions !== 50 || exam.minutes !== 30 || exam.pass !== 44) warn('data/extra/exam.json', 'expected 50 questions / 30 minutes / pass 44');
    const sum = Object.entries(exam.blueprint || {}).reduce((a, [k, v]) => { if (!TOPICS.includes(k)) err('data/extra/exam.json', `blueprint: unknown topic ${k}`); return a + v; }, 0);
    if (sum !== exam.questions) err('data/extra/exam.json', `blueprint sums to ${sum}, not ${exam.questions}`);
  } else if (only === 'extra' && exam === undefined) err('data/extra/exam.json', 'missing');
  const strat = load('data/extra/strategy.json');
  if (strat) checkLessons('data/extra/strategy.json', strat, 'strategy', null);
  const tq = load('data/extra/trap-questions.json');
  if (Array.isArray(tq)) { for (const q of tq) checkQuestion('data/extra/trap-questions.json', q, null, null, 'trap'); summary.push(`extra: ${tq.length} trap questions`); }
  const xa = load('data/extra/audio.json');
  if (xa) checkAudio('data/extra/audio.json', xa, 'extra');
  const gl = load('data/extra/glossary.json');
  if (Array.isArray(gl)) { for (const g of gl) if (!isStr(g.nl) || !isStr(g.en)) err('data/extra/glossary.json', `entry needs nl and en: ${JSON.stringify(g).slice(0, 60)}`); summary.push(`extra: ${gl.length} glossary entries`); }
}

console.log('\n' + summary.join('\n'));
if (signCodes.size) console.log(`signs: ${signCodes.size} codes`);
console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
