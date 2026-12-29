// Dutch → English glossary with instant search, and the "Word match" round.
import { h, mount, icon, button, iconButton, iconBadge, chip, mdInline, progressBar, empty, skeleton, loadCss, speak,
  haptic, sound, confetti, celebrate, plural } from '../core/ui.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';

const ROUNDS = 10;
const STATS = 'view.glossary.stats';   // { [nl]: { r, w, streak } }
const BEST = 'view.glossary.best';

const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

const hearButton = nl => iconButton('volume', { label: `Hear "${nl}"`, class: 'gl__hear', onClick: () => speak(nl) });

// ---- list -------------------------------------------------------------------------------------

function list(root, entries) {
  const groups = [...new Set(entries.map(e => e.where).filter(Boolean))];
  let query = store.get('view.glossary.query', '');
  let where = store.get('view.glossary.where', '');
  if (!groups.includes(where)) where = '';

  const items = entries.map(e => ({
    e, nl: fold(e.nl), en: fold(e.en),
    el: h('li.gl', h('div.gl__text',
      h('strong.gl__nl', { lang: 'nl' }, e.nl),
      h('span.gl__en', e.en),
      e.note && h('span.gl__note', mdInline(e.note)),
      h('span.gl__where', e.where)), hearButton(e.nl)),
  }));
  const ul = h('ul.gllist');
  const count = h('p.glcount', { 'aria-live': 'polite' });
  const none = empty({ icon: 'search', title: 'No match', body: 'Try a shorter word, or another group.' });
  const input = h('input.input', { type: 'search', id: 'gl-q', value: query, placeholder: 'Search Dutch or English', autocomplete: 'off', autocapitalize: 'off', spellcheck: false,
    'aria-label': 'Search Dutch or English',
    onInput: e => { query = e.target.value; store.set('view.glossary.query', query); apply(); },
    onKeydown: e => { if (e.key === 'Enter') e.target.blur(); } });

  const chips = ['', ...groups].map(g => chip(g ? cap(g) : 'All', { class: 'chip--tap', dataset: { where: g }, onClick: () => {
    where = g; store.set('view.glossary.where', g); haptic('select'); apply();
  } }));

  function apply() {
    const q = fold(query).trim();
    const rank = it => (it.nl === q || it.en === q ? 0 : it.nl.startsWith(q) || it.en.startsWith(q) ? 1 : 2);
    let hits = items.filter(it => (!where || it.e.where === where) && (!q || it.nl.includes(q) || it.en.includes(q)));
    if (q) hits = hits.sort((a, b) => rank(a) - rank(b));
    ul.replaceChildren(...hits.map(it => it.el));
    ul.hidden = !hits.length;
    none.hidden = !!hits.length;
    count.textContent = plural(hits.length, 'word');
    chips.forEach(c => { const on = c.dataset.where === where; c.classList.toggle('is-active', on); c.setAttribute('aria-pressed', String(on)); });
  }

  const best = store.get(BEST);
  mount(root,
    button(best != null ? `Word match · best ${best}/${ROUNDS}` : 'Play Word match', { variant: 'primary', size: 'lg', block: true, icon: 'play', href: '#/glossary?play=1', class: 'gl__play' }),
    h('div.glsearch', input, h('div.glchips', { role: 'group', 'aria-label': 'Where you meet the word' }, chips)),
    count, ul, none);
  apply();
}

// ---- game -------------------------------------------------------------------------------------

/** Missed words first (up to 6), then new ones, then the rest. */
function deal(entries) {
  const stats = store.get(STATS, {});
  const missed = shuffle(entries.filter(e => stats[e.nl]?.w > 0 && stats[e.nl].streak < 2)).slice(0, 6);
  const fresh = shuffle(entries.filter(e => !stats[e.nl]));
  const rest = shuffle(entries.filter(e => stats[e.nl] && !missed.includes(e)));
  return shuffle([...missed, ...fresh, ...rest].slice(0, ROUNDS));
}

/** Meanings that overlap ("only" / "only, exclusively") must not both be offered. */
const senses = e => fold(e.en).split(/[,;/]| or /).map(x => x.trim()).filter(Boolean);

function distractors(entry, entries) {
  const used = new Set(senses(entry));
  const out = [];
  const near = shuffle(entries.filter(e => e.where === entry.where));
  for (const e of [...near, ...shuffle(entries)]) {
    if (out.length === 3) break;
    const s = senses(e);
    if (s.some(x => used.has(x))) continue;
    s.forEach(x => used.add(x));
    out.push(e);
  }
  return out;
}

function game(root, ctx, entries) {
  ctx.setTitle('Word match');
  ctx.setFocus(true);
  const round = deal(entries);
  if (round.length < 4) { mount(root, empty({ icon: 'globe', title: 'No words yet', action: { label: 'Glossary', href: '#/glossary' } })); return; }
  let n = 0, score = 0;
  const missed = [];
  const top = h('div.game__top');
  const stage = h('div.game__stage');
  const actions = h('div.actionbar', { hidden: true });
  mount(root, top, stage, actions);

  const paintTop = () => mount(top,
    progressBar(n / round.length, { tone: 'brand', label: 'Round progress' }),
    h('span.tnum', `${Math.min(n + 1, round.length)}/${round.length}`),
    h('span.game__score.tnum', icon('check', { size: 14, stroke: 3 }), String(score)));

  function show() {
    paintTop();
    actions.hidden = true;
    const entry = round[n];
    const after = h('div.game__after', { 'aria-live': 'polite' });
    const choices = shuffle([entry, ...distractors(entry, entries)]);
    const buttons = choices.map((c, i) => h('button.opt', { type: 'button', dataset: { right: c === entry ? '1' : '' }, onClick: () => pick(i) },
      h('span.opt__key', { 'aria-hidden': 'true' }, String.fromCharCode(65 + i)), h('span.opt__label', c.en), h('span.opt__mark', { 'aria-hidden': 'true' })));
    let done = false;

    function pick(i) {
      if (done) return;
      done = true;
      const ok = choices[i] === entry;
      if (ok) score += 1; else missed.push(entry);
      const prev = store.get(STATS, {})[entry.nl] || { r: 0, w: 0, streak: 0 };
      const all = { ...store.get(STATS, {}) };
      all[entry.nl] = { r: prev.r + (ok ? 1 : 0), w: prev.w + (ok ? 0 : 1), streak: ok ? prev.streak + 1 : 0 };
      store.set(STATS, all);
      haptic(ok ? 'correct' : 'wrong');
      sound(ok ? 'correct' : 'wrong');
      paintTop();
      buttons.forEach((b, j) => {
        const right = !!b.dataset.right;
        b.disabled = true;
        b.classList.toggle('is-selected', i === j);
        b.classList.toggle('is-right', right);
        b.classList.toggle('is-wrong', i === j && !right);
        b.querySelector('.opt__mark').replaceChildren(right ? icon('check', { size: 18, stroke: 2.8 }) : i === j ? icon('x', { size: 18, stroke: 2.8 }) : '');
      });
      mount(after, entry.note && h('p.answerbox', mdInline(entry.note)));
      actions.hidden = false;
      const next = button(n === round.length - 1 ? 'See score' : 'Next word', { variant: 'primary', size: 'lg', iconEnd: 'arrowRight', class: 'game__next',
        onClick: () => { n += 1; if (n < round.length) show(); else finish(); } });
      mount(actions, next);
      next.focus({ preventScroll: true });
    }

    mount(stage, h('div.game__page',
      h('section.plate.word',
        h('p.word__where', entry.where),
        h('h2', { lang: 'nl' }, entry.nl),
        hearButton(entry.nl)),
      h('div.opts', buttons), after));
    window.scrollTo(0, 0);
  }

  function finish() {
    const best = store.get(BEST);
    const record = best == null || score > best;
    if (record) store.set(BEST, score);
    celebrate(progress.gameRound({ game: 'words', correct: score, total: round.length }));
    mount(top);
    mount(stage, h('section.result',
      iconBadge(score >= 8 ? 'trophy' : 'globe', { tone: 'yellow', size: 64 }),
      h('h1', score === round.length ? 'Uitstekend!' : score >= 7 ? 'Goed gedaan' : 'Keep practising'),
      h('p.result__sub', record && best != null ? 'A new personal best!' : missed.length ? 'Missed words come back next round.' : 'Every word right.'),
      h('div.result__stats',
        h('div.stat', h('div.stat__value', `${score}/${round.length}`), h('div.stat__label', 'Correct')),
        h('div.stat', h('div.stat__value', `${store.get(BEST)}/${ROUNDS}`), h('div.stat__label', 'Personal best'))),
      missed.length ? h('ul.gllist', missed.map(e => h('li.gl', h('div.gl__text', h('strong.gl__nl', { lang: 'nl' }, e.nl), h('span.gl__en', e.en)), hearButton(e.nl)))) : null));
    actions.hidden = false;
    mount(actions,
      button('Glossary', { size: 'lg', class: 'actionbar__aux', onClick: () => ctx.navigate('#/glossary', { replace: true }) }),
      button('Play again', { variant: 'primary', size: 'lg', icon: 'refresh', onClick: () => ctx.navigate('#/glossary?play=1', { replace: true }) }));
    sound('complete');
    if (score === round.length) confetti();
    window.scrollTo(0, 0);
  }

  show();
}

export default {
  title: 'Glossary',
  async render(root, params, ctx) {
    root.append(skeleton({ height: 56 }), skeleton({ lines: 8 }));
    const [entries] = await Promise.all([data.glossary(), loadCss('css/story.css')]);
    if (!ctx.isActive()) return;
    const usable = (entries || []).filter(e => e && e.nl && e.en);
    // hear buttons show only when the device has a Dutch voice
    ctx.onCleanup(speak.watch(ok => root.classList.toggle('has-voice', !!ok)));
    ctx.onCleanup(() => { try { window.speechSynthesis?.cancel(); } catch { /* none */ } });
    if (!usable.length) mount(root, empty({ icon: 'globe', title: 'Glossary not available', body: 'The word list could not be loaded.' }));
    else if (params.play) game(root, ctx, usable);
    else list(root, usable);
  },
};
