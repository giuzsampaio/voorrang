// The shared question component: renders all six question types of SPEC §3.1.
// It never writes progress: the host calls progress.recordAnswer() from onAnswer.

import { h, icon, button, signImg, sceneFigure, prose, haptic, sound, reducedMotion } from './ui.js';
import { TRAPS } from './topics.js';
import * as data from './data.js';

const KIND_LABEL = {
  car: 'Car', van: 'Van', truck: 'Lorry', bus: 'Bus', tram: 'Tram', motorcycle: 'Motorcycle', moped: 'Moped', bicycle: 'Cyclist',
  pedestrian: 'Pedestrian', tractor: 'Tractor', horse: 'Horse rider', ambulance: 'Ambulance', police: 'Police car', fire: 'Fire engine',
};
const KIND_WORDS = {
  car: /\bcars?\b/i, van: /\bvans?\b/i, truck: /\b(lorry|lorries|trucks?)\b/i, bus: /\bbus(es)?\b/i, tram: /\btrams?\b/i,
  motorcycle: /\b(motorcycl\w*|motorbikes?)\b/i, moped: /\bmopeds?\b/i, bicycle: /\b(cyclists?|bicycles?|bikes?)\b/i,
  pedestrian: /\bpedestrians?\b/i, tractor: /\btractors?\b/i, horse: /\b(horses?|riders?)\b/i, ambulance: /\bambulances?\b/i,
  police: /\bpolice\b/i, fire: /\bfire (engine|brigade|truck)\b/i,
};
const GOOD = ['Correct!', 'Goed zo!', 'Spot on!', 'Exactly right.'];
const BAD = ['Not quite.', 'Helaas.', 'Not this time.'];

// ---- pure helpers (also useful for exam scoring and review screens) ----------------------------

const sameSet = (a, b) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Parse what the learner typed on the keypad: "0,5" and "0.5" both give 0.5. NaN when empty or invalid. */
export function parseNumber(text) {
  const t = String(text == null ? '' : text).trim().replace(',', '.');
  return t === '' || t === '.' ? NaN : Number(t);
}

/**
 * Is this response right? Response shapes: single → option index · yesno → boolean · multi → index array ·
 * number → number · pick → actor id · order → array of actor ids. null/undefined/empty = not answered = wrong.
 */
export function isCorrect(question, response) {
  if (!question || response == null) return false;
  const a = question.answer;
  switch (question.type) {
    case 'single': return Number.isInteger(response) && response === a;
    case 'yesno': return typeof response === 'boolean' && response === a;
    case 'multi': return Array.isArray(response) && Array.isArray(a) && sameSet(response, a);
    case 'number': return typeof response === 'number' && Number.isFinite(response) && Math.abs(response - Number(a)) < 1e-9;
    case 'pick': return response === a;
    case 'order': return Array.isArray(response) && Array.isArray(a) && sameList(response, a);
    default: return false;
  }
}

/** Has the learner given a complete response? (multi: at least one tick · order: every actor placed) */
export function isComplete(question, response) {
  if (response == null) return false;
  if (question.type === 'multi') return Array.isArray(response) && response.length > 0;
  if (question.type === 'order') return Array.isArray(response) && response.length === orderSet(question).length;
  if (question.type === 'number') return typeof response === 'number' && Number.isFinite(response);
  return true;
}

function sceneOf(question) {
  return question && question.media && question.media.scene ? question.media.scene : null;
}

function actorLabel(actor) {
  const kind = KIND_LABEL[actor.kind] || actor.kind || 'Road user';
  return actor.you ? `You (${kind.toLowerCase()})` : kind;
}

function orderSet(question) {
  const scene = sceneOf(question);
  const all = scene && Array.isArray(scene.actors) ? scene.actors.map(a => a.id) : [];
  return Array.isArray(question.orderOf) && question.orderOf.length ? question.orderOf : (all.length ? all : [...(question.answer || [])]);
}

const formatNumber = n => String(n).replace('.', ',');

/** The correct answer in words, e.g. "Yes", "50 km/h", "B, then A, then C", or the option text(s). */
export function answerText(question) {
  const a = question.answer;
  switch (question.type) {
    case 'single': return (question.options || [])[a] || '';
    case 'yesno': return a ? 'Yes' : 'No';
    case 'multi': return (a || []).map(i => (question.options || [])[i]).filter(Boolean).join(' · ');
    case 'number': return `${formatNumber(a)}${question.unit ? ` ${question.unit}` : ''}`;
    case 'pick': { const actor = (sceneOf(question)?.actors || []).find(x => x.id === a); return actor ? `${a} (${actorLabel(actor).toLowerCase()})` : String(a); }
    case 'order': return (a || []).join(', then ');
    default: return '';
  }
}

/** Seeded PRNG (mulberry32) so an exam can keep the same option order when a question is shown again. */
function rng(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

function shuffled(list, shuffle) {
  const out = [...list];
  if (shuffle === false || shuffle == null) return out;
  const rand = typeof shuffle === 'number' ? rng(shuffle) : Math.random;
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

function hash(text) {
  let x = 0;
  for (const ch of String(text)) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x;
}

/** Which actors to animate for "Play": the order for `order`; the one that goes first for pick/single when that is clear. */
export function playSequenceFor(question) {
  const scene = sceneOf(question);
  if (!scene || !Array.isArray(scene.actors)) return null;
  const ids = scene.actors.map(a => a.id);
  if (Array.isArray(question.play) && question.play.every(id => ids.includes(id))) return question.play;
  if (question.type === 'order') return Array.isArray(question.answer) ? question.answer : null;
  const asksFirst = /\b(first|goes before|go before|has priority|have priority|may go|can go)\b/i.test(question.prompt)
    && !/\b(wait|last|give way|yield|stop|not)\b/i.test(question.prompt);
  if (!asksFirst) return null;
  if (question.type === 'pick') return ids.includes(question.answer) ? [question.answer] : null;
  if (question.type === 'single') {
    const text = (question.options || [])[question.answer] || '';
    const letters = [...text.matchAll(/(?:^|[\s(])([A-E])(?=$|[\s).,])/g)].map(m => m[1]).filter((id, i) => ids.includes(id) && !(i === 0 && /^A\s+[a-z]/.test(text)));
    if (letters.length === 1) return letters;
    if (letters.length > 1) return null;
    const you = scene.actors.find(a => a.you);
    if (you && /\byou\b/i.test(text) && !/\bbefore you\b/i.test(text)) return [you.id];
    const hits = scene.actors.filter(a => !a.you && KIND_WORDS[a.kind] && KIND_WORDS[a.kind].test(text));
    return hits.length === 1 ? [hits[0].id] : null;
  }
  return null;
}

// ---- the component -----------------------------------------------------------------------------

/**
 * Render a question into `root`.
 * @param {HTMLElement} root
 * @param {object} question  SPEC §3.1
 * @param {object} [opts]
 * @param {'learn'|'exam'} [opts.mode='learn']  learn: lock after answering and show feedback · exam: selection only, changeable
 * @param {boolean|number} [opts.shuffle=true]   shuffle options; a number is a seed (same seed = same order)
 * @param {(result: {correct: boolean, response: any, ms: number}) => void} [opts.onAnswer]
 *        learn: once, when answered · exam: every time the selection changes
 * @param {any} [opts.initial]                   earlier response to show again
 * @param {() => void} [opts.onNext]             learn mode: adds a sticky Next button once the feedback shows
 * @param {string} [opts.nextLabel='Next']
 * @param {boolean} [opts.revealed=false]        show the feedback straight away (review screens)
 * @returns {{el: HTMLElement, destroy(): void, getResponse(): any, isAnswered(): boolean, reveal(): void, focus(): void}}
 */
export function mountQuestion(root, question, opts = {}) {
  const { mode = 'learn', shuffle = true, onAnswer, initial, onNext, nextLabel = 'Next', revealed = false } = opts;
  const q = question;
  const type = q.type;
  const learn = mode !== 'exam';
  const scene = sceneOf(q);
  const t0 = performance.now();
  let response = normaliseInitial(initial);
  let locked = false;      // inputs frozen (answered in learn mode, or revealed)
  let shown = false;       // feedback visible
  let destroyed = false;
  let sceneCtrl = null;
  const cleanups = [];

  const live = h('div.q__feedback', { 'aria-live': 'polite' });
  const nextBar = h('div.q__next', { hidden: true });
  const actions = h('div.q__actions');
  const body = h('div.q__body');
  const media = buildMedia();
  const el = h('article.q', { class: [`q--${type}`, `q--${mode}`], dataset: { qid: q.id, type } },
    h('header.q__head',
      q.context && h('p.q__context', q.context),
      h('h2.q__prompt', q.prompt),
      hint() && h('p.q__hint', hint())),
    media, body, actions, live, nextBar);

  let api; // per-type renderer: { sync(), lock(), marks() }
  if (type === 'single' || type === 'yesno' || type === 'multi') api = buildOptions();
  else if (type === 'number') api = buildNumber();
  else api = buildActors();

  root.replaceChildren(el);
  api.sync();
  if (revealed) reveal();

  // -- shared ----------------------------------------------------------------------------------

  function hint() {
    if (type === 'multi') return 'Choose all that apply.';
    if (type === 'order') return 'Tap the road users in the order they may go.';
    if (type === 'pick') return 'Tap the road user in the picture.';
    return '';
  }

  function normaliseInitial(v) {
    if (v == null) return type === 'multi' || type === 'order' ? [] : null;
    if (type === 'multi' || type === 'order') return Array.isArray(v) ? [...v] : [];
    return v;
  }

  function canonical() {
    if (type === 'multi') return [...response].sort((a, b) => a - b);
    if (type === 'order') return [...response];
    return response;
  }

  function emit() {
    if (!onAnswer) return;
    const r = canonical();
    onAnswer({ correct: isCorrect(q, r), response: r, ms: Math.round(performance.now() - t0) });
  }

  /** The selection changed. */
  function changed() {
    api.sync();
    if (!learn) emit();
  }

  /** Learn mode: the learner commits the answer. */
  function commit() {
    if (locked || !learn) return;
    const r = canonical();
    if (!isComplete(q, r)) return;
    const ok = isCorrect(q, r);
    haptic(ok ? 'correct' : 'wrong');
    sound(ok ? 'correct' : 'wrong');
    emit();
    reveal();
  }

  function reveal() {
    if (shown || destroyed) return;
    shown = true;
    locked = true;
    const r = canonical();
    const ok = isCorrect(q, r);
    const answered = isComplete(q, r);
    el.classList.add('is-answered', ok ? 'is-correct' : 'is-wrong');
    api.sync();
    api.marks(ok);
    actions.replaceChildren();
    live.replaceChildren(feedback(ok, answered));
    if (learn && onNext) {
      nextBar.replaceChildren(button(nextLabel, { variant: 'primary', size: 'lg', block: true, iconEnd: 'arrowRight', onClick: () => onNext(), class: 'q__nextbtn' }));
      nextBar.hidden = false;
    }
    if (learn && !revealed) {
      requestAnimationFrame(() => {
        if (destroyed) return;
        const target = live.querySelector('.fb');
        if (target) target.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
      });
    }
  }

  function feedback(ok, answered) {
    const trapId = q.trap || null;
    const trapMeta = trapId ? TRAPS.find(t => t.id === trapId) : null;
    const trapName = h('span', trapMeta ? trapMeta.name : trapId);
    if (trapId) data.trap(trapId).then(t => { if (t && t.name) trapName.textContent = t.name; });
    const headline = ok ? GOOD[hash(q.id) % GOOD.length] : answered ? BAD[hash(q.id) % BAD.length] : 'Not answered.';
    const showAnswer = !ok || type === 'number' || type === 'order';
    const seq = playSequenceFor(q);
    let playBtn = null;
    if (seq && seq.length && sceneCtrl) {
      playBtn = button(type === 'order' ? 'Play the right order' : 'Play who goes first', {
        icon: 'play', size: 'sm', variant: 'secondary', class: 'fb__play',
        onClick: async () => {
          playBtn.disabled = true;
          sceneCtrl.reset();
          el.querySelector('.q__media')?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
          await sceneCtrl.play(seq);
          if (destroyed) return;
          playBtn.disabled = false;
          const label = playBtn.querySelector('.btn__label');
          if (label) label.textContent = 'Play again';
        },
      });
    }
    return h('div.fb', { class: ok ? 'fb--good' : 'fb--bad' },
      h('div.fb__head', h('span.fb__icon', icon(ok ? 'check' : 'x', { size: 18, stroke: 3 })), h('strong', headline)),
      showAnswer && h('p.fb__answer', h('span', ok ? 'Answer: ' : 'Correct answer: '), h('strong', answerText(q))),
      q.explanation && prose(q.explanation, 'fb__explain'),
      trapId && h('div.fb__trap', h('span.fb__trapicon', icon('trap', { size: 18 })),
        h('div', h('div.fb__traptitle', 'Trap: ', trapName), q.trapNote && h('p', q.trapNote))),
      (q.rule || playBtn) && h('div.fb__foot', q.rule && h('span.fb__rule', icon('bookmark', { size: 14 }), q.rule), playBtn));
  }

  function confirmButton(label = 'Check') {
    const btn = button(label, { variant: 'primary', size: 'lg', block: true, onClick: commit, class: 'q__confirm' });
    return btn;
  }

  // -- media -----------------------------------------------------------------------------------

  function buildMedia() {
    const m = q.media;
    if (!m) return null;
    if (m.sign) return h('div.q__media.q__media--sign', signImg(m.sign, { size: 132 }));
    if (Array.isArray(m.signs) && m.signs.length) {
      return h('div.q__media.q__media--signs', m.signs.map((code, i) => h('div.q__signitem', signImg(code, { size: m.signs.length > 3 ? 68 : m.signs.length === 3 ? 84 : 104 }), h('span.q__signno', String(i + 1)))));
    }
    if (m.scene) {
      const interactive = type === 'pick' || type === 'order';
      const fig = sceneFigure(m.scene, { interactive, onActorTap: id => tapActor(id) });
      fig.ready.then(ctrl => {
        if (destroyed || !ctrl) return;
        sceneCtrl = ctrl;
        if (interactive) makeActorsFocusable(ctrl.svg);
        api.sync();
        if (shown) { api.marks(isCorrect(q, canonical())); live.replaceChildren(feedback(isCorrect(q, canonical()), isComplete(q, canonical()))); }
      });
      return h('div.q__media.q__media--scene', fig);
    }
    return null;
  }

  function makeActorsFocusable(svg) {
    const allowed = type === 'order' ? orderSet(q) : (scene.actors || []).map(a => a.id);
    svg.querySelectorAll('[data-actor]').forEach(g => {
      const id = g.getAttribute('data-actor');
      if (!allowed.includes(id)) return;
      const actor = (scene.actors || []).find(a => a.id === id);
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', `${id}: ${actor ? actorLabel(actor) : 'road user'}`);
      // Enter / Space are handled by the scene renderer (interactive mode).
    });
  }

  // -- single / yesno / multi --------------------------------------------------------------------

  function buildOptions() {
    const multi = type === 'multi';
    const base = type === 'yesno'
      ? [{ value: true, label: 'Yes' }, { value: false, label: 'No' }]
      : (q.options || []).map((label, i) => ({ value: i, label }));
    const items = type === 'yesno' ? base : shuffled(base, shuffle);
    const isOn = v => (multi ? response.includes(v) : response === v);
    const group = h('div.opts', { class: type === 'yesno' ? 'opts--yesno' : '', role: multi ? 'group' : 'radiogroup', 'aria-label': 'Answers' });
    const buttons = items.map((item, i) => h('button.opt', {
      type: 'button', role: multi ? 'checkbox' : 'radio', 'aria-checked': 'false',
      onClick: () => choose(item.value),
    }, h('span.opt__key', { 'aria-hidden': 'true' }, type === 'yesno' ? icon(item.value ? 'check' : 'x', { size: 16, stroke: 2.6 }) : String.fromCharCode(65 + i)),
      h('span.opt__label', item.label), h('span.opt__mark', { 'aria-hidden': 'true' })));
    buttons.forEach(b => group.append(b));
    body.append(group);
    if (multi && learn) actions.append(confirmButton());

    function choose(value) {
      if (locked) return;
      if (multi) {
        response = isOn(value) ? response.filter(v => v !== value) : [...response, value];
        haptic('select'); sound('select');
        changed();
      } else {
        response = value;
        if (learn) { api.sync(); commit(); } else { haptic('select'); sound('select'); changed(); }
      }
    }

    const onKey = e => {
      if (locked || e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      let i = -1;
      if (/^[1-9]$/.test(k)) i = Number(k) - 1;
      else if (type !== 'yesno' && /^[a-e]$/.test(k)) i = k.charCodeAt(0) - 97;
      else if (type === 'yesno' && (k === 'y' || k === 'n')) i = k === 'y' ? 0 : 1;
      if (i >= 0 && i < items.length) { e.preventDefault(); buttons[i].focus(); choose(items[i].value); }
    };
    el.addEventListener('keydown', onKey);

    return {
      sync() {
        buttons.forEach((b, i) => {
          const on = isOn(items[i].value);
          b.classList.toggle('is-selected', on);
          b.setAttribute('aria-checked', String(on));
          b.disabled = locked;
        });
        const confirm = actions.querySelector('.q__confirm');
        if (confirm) confirm.disabled = !isComplete(q, canonical());
      },
      marks() {
        buttons.forEach((b, i) => {
          const v = items[i].value;
          const right = multi ? (q.answer || []).includes(v) : q.answer === v;
          const on = isOn(v);
          b.classList.toggle('is-right', right);
          b.classList.toggle('is-wrong', on && !right);
          b.classList.toggle('is-missed', right && !on);
          const mark = b.querySelector('.opt__mark');
          mark.replaceChildren(right ? icon('check', { size: 18, stroke: 2.8 }) : on ? icon('x', { size: 18, stroke: 2.8 }) : '');
          if (right || on) b.setAttribute('aria-label', `${items[i].label}: ${right ? 'correct answer' : 'your answer, wrong'}${right && on ? ', your answer' : ''}`);
        });
      },
    };
  }

  // -- number ----------------------------------------------------------------------------------

  function buildNumber() {
    let text = typeof response === 'number' && Number.isFinite(response) ? formatNumber(response) : '';
    const value = h('span.num__value');
    const display = h('div.num__display', { tabIndex: 0, role: 'textbox', 'aria-label': `Your answer${q.unit ? ` in ${q.unit}` : ''}`, 'aria-readonly': 'true' },
      value, q.unit && h('span.num__unit', q.unit));
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'];
    const pad = h('div.num__pad', keys.map(k => h('button.num__key', {
      type: 'button', dataset: { key: k }, 'aria-label': k === 'del' ? 'Delete' : k === ',' ? 'Decimal comma' : k,
      onClick: () => press(k),
    }, k === 'del' ? icon('backspace', { size: 24 }) : k)));
    body.append(h('div.num', display, pad));
    if (learn) actions.append(confirmButton());

    function press(k) {
      if (locked) return;
      if (k === 'del') text = text.slice(0, -1);
      else if (k === ',') { if (!text.includes(',') && text.length < 6) text = (text || '0') + ','; }
      else if (text.length < 7) text = text === '0' ? k : text + k;
      const n = parseNumber(text);
      response = Number.isFinite(n) ? n : null;
      haptic('tap'); sound('tap');
      changed();
    }
    const onKey = e => {
      if (locked || e.altKey || e.ctrlKey || e.metaKey) return;
      if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === ',' || e.key === '.') { e.preventDefault(); press(','); }
      else if (e.key === 'Backspace') { e.preventDefault(); press('del'); }
      else if (e.key === 'Enter' && learn && e.target === display) { e.preventDefault(); commit(); }
    };
    el.addEventListener('keydown', onKey);

    return {
      sync() {
        value.textContent = text;
        display.classList.toggle('is-empty', !text);
        pad.querySelectorAll('button').forEach(b => { b.disabled = locked; });
        const confirm = actions.querySelector('.q__confirm');
        if (confirm) confirm.disabled = !isComplete(q, response);
      },
      marks(ok) { display.classList.add(ok ? 'is-right' : 'is-wrong'); pad.hidden = true; },
    };
  }

  // -- pick / order ----------------------------------------------------------------------------

  function tapActor(id) {
    if (locked || destroyed) return;
    if (type === 'pick') {
      if (!(scene.actors || []).some(a => a.id === id)) return;
      response = id;
      if (learn) { api.sync(); commit(); } else { haptic('select'); sound('select'); changed(); }
    } else if (type === 'order') {
      if (!orderSet(q).includes(id)) return;
      response = response.includes(id) ? response.filter(x => x !== id) : [...response, id];
      haptic('select'); sound('select');
      changed();
    }
  }

  function buildActors() {
    const set = type === 'order' ? orderSet(q) : (scene && scene.actors ? scene.actors.map(a => a.id) : []);
    const actors = set.map(id => (scene && scene.actors ? scene.actors.find(a => a.id === id) : null) || { id, kind: '' });
    const chips = actors.map(actor => h('button.actor', { type: 'button', dataset: { actor: actor.id }, 'aria-pressed': 'false', onClick: () => tapActor(actor.id) },
      h('span.actor__id', actor.id), h('span.actor__label', actorLabel(actor)), h('span.actor__pos', { 'aria-hidden': 'true' })));
    const undo = type === 'order' ? button('Undo', { icon: 'undo', variant: 'ghost', onClick: () => { if (locked || !response.length) return; response = response.slice(0, -1); haptic('tap'); changed(); }, class: 'q__undo' }) : null;
    body.append(h('div.actors', { role: 'group', 'aria-label': type === 'order' ? 'Road users, tap in order' : 'Road users' }, chips));
    if (type === 'order') actions.append(h('div.q__actionrow', undo, learn && confirmButton()));

    return {
      sync() {
        const ids = type === 'order' ? response : (response ? [response] : []);
        chips.forEach((chip, i) => {
          const id = actors[i].id;
          const pos = ids.indexOf(id);
          chip.classList.toggle('is-selected', pos >= 0);
          chip.setAttribute('aria-pressed', String(pos >= 0));
          chip.querySelector('.actor__pos').textContent = type === 'order' && pos >= 0 ? String(pos + 1) : '';
          chip.disabled = locked;
        });
        if (sceneCtrl && !shown) {
          for (const actor of (scene.actors || [])) {
            const pos = ids.indexOf(actor.id);
            sceneCtrl.setState(actor.id, pos >= 0 ? 'selected' : '');
            if (type === 'order') sceneCtrl.setBadge(actor.id, pos >= 0 ? String(pos + 1) : '');
          }
        }
        if (undo) undo.disabled = locked || !response.length;
        const confirm = actions.querySelector('.q__confirm');
        if (confirm) confirm.disabled = !isComplete(q, canonical());
      },
      marks() {
        const state = id => {
          if (type === 'pick') return id === q.answer ? 'correct' : id === response ? 'wrong' : '';
          const pos = response.indexOf(id);
          return pos < 0 ? '' : (q.answer || [])[pos] === id ? 'correct' : 'wrong';
        };
        chips.forEach((chip, i) => {
          const st = state(actors[i].id);
          chip.classList.toggle('is-right', st === 'correct');
          chip.classList.toggle('is-wrong', st === 'wrong');
        });
        if (sceneCtrl) for (const actor of (scene.actors || [])) sceneCtrl.setState(actor.id, state(actor.id));
      },
    };
  }

  // -- controller ------------------------------------------------------------------------------

  return {
    el,
    /** Remove the question and its listeners. */
    destroy() { destroyed = true; cleanups.forEach(fn => fn()); el.remove(); },
    /** The current response in canonical form (see isCorrect), or null / [] when nothing is chosen. */
    getResponse: canonical,
    /** True once the feedback is showing (learn mode: after the answer; exam mode: after reveal()). */
    isAnswered: () => shown,
    /** Lock the inputs and show the feedback (used by review screens and by exam results). */
    reveal,
    /** Move keyboard focus to the first control. */
    focus() { const first = el.querySelector('button:not([disabled]), [tabindex="0"]'); if (first) first.focus({ preventScroll: true }); },
  };
}
