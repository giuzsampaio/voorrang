// Flashcards: deck chooser, spaced-repetition study sessions with flip cards, and a browse list.
import { h, mount, icon, button, iconButton, iconBadge, topicBadge, row, sectionTitle, progressBar, toggle, stat, callout,
  empty, skeleton, loadCss, plural, speak, onSwipe, sound, haptic, celebrate, sheet } from '../core/ui.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';
import { TOPICS, topicMeta } from '../core/topics.js';
import { pic, seriesLabel } from './signs.js';

const DUE_CAP = 40;
const NEW_CAP = 15;
const DAY = 86400000;
const GRADES = [['again', 'Again'], ['hard', 'Hard'], ['good', 'Good'], ['easy', 'Easy']];

const slug = text => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---- decks ------------------------------------------------------------------------------------

async function loadDecks() {
  const [byTopic, signs, glossary] = await Promise.all([
    Promise.all(TOPICS.map(t => data.flashcards(t.id))), data.signs(), data.glossary()]);
  const decks = TOPICS.map((t, i) => ({ id: t.id, title: t.short, cards: byTopic[i], lead: () => topicBadge(t.id, { size: 40 }) }))
    .filter(d => d.cards.length);
  const subplates = !!store.get('view.cards.subplates', false);
  const signCards = signs.filter(s => subplates || s.series !== 'OB')
    .sort((a, b) => (b.exam || 0) - (a.exam || 0))
    .map(s => ({ id: `sign-${s.code}`, kind: 'sign', sign: s.code, info: s, front: s.code, back: s.name }));
  if (signCards.length) decks.push({ id: 'roadsigns', title: 'All road signs', cards: signCards, lead: () => iconBadge('sign', { tone: 'yellow', size: 40 }) });
  const seen = new Set();
  const words = glossary.map(g => ({ id: `word-${slug(g.nl)}`, kind: 'word', front: g.nl, back: g.en, info: g }))
    .filter(c => !seen.has(c.id) && seen.add(c.id));
  if (words.length) decks.push({ id: 'words', title: 'Dutch words', cards: words, lead: () => iconBadge('globe', { tone: 'green', size: 40 }) });
  return decks;
}

const allDeck = decks => ({ id: 'all', title: 'All due', cards: decks.flatMap(d => d.cards) });

/** Due cards (most overdue first, capped) plus a handful of new ones. */
function sessionCards(deck) {
  const due = progress.dueCards(deck.cards, DUE_CAP, { fresh: 0 });
  const fresh = deck.cards.filter(c => !progress.cardStats(c.id).seen).slice(0, NEW_CAP);
  return [...due, ...fresh];
}

// ---- chooser ----------------------------------------------------------------------------------

function deckRow(deck, ctx) {
  const c = progress.cardCounts(deck.cards);
  const parts = [c.due && `${c.due} due`, c.fresh && `${c.fresh} new`].filter(Boolean);
  return h('div.fc-deck', { dataset: { deck: deck.id } },
    h('a.fc-deck__main', { href: `#/cards?topic=${deck.id}` },
      deck.lead(),
      h('span.fc-deck__text',
        h('strong', deck.title),
        h('span.fc-deck__counts', c.due > 0 && h('em.is-due', `${c.due} due`), c.fresh > 0 && h('em', `${c.fresh} new`), !parts.length && h('em', 'All caught up')),
        progressBar(c.total ? c.known / c.total : 0, { tone: 'green', thin: true, label: `${deck.title}: ${c.known} of ${c.total} known` }))),
    iconButton('list', { label: `Browse the ${deck.title} cards`, href: `#/cards?topic=${deck.id}&mode=browse`, class: 'fc-deck__browse' }));
}

function chooser(root, ctx, decks, reload) {
  const all = allDeck(decks);
  const counts = progress.cardCounts(all.cards);
  const next = sessionCards(all);
  const due = Math.min(counts.due, DUE_CAP);
  const fresh = next.length - due;
  mount(root,
    h('section.plate.fc-hero',
      h('p.fc-hero__kicker', 'All due'),
      h('p.fc-hero__big.tnum', `${counts.due}`, h('small', counts.due === 1 ? ' card due' : ' cards due')),
      h('p.fc-hero__sub', `${counts.known} of ${counts.total} known · ${counts.fresh} not seen yet`),
      next.length
        ? button(`Study ${plural(next.length, 'card')}`, { variant: 'primary', size: 'lg', block: true, iconEnd: 'arrowRight', href: '#/cards?topic=all', class: 'fc-hero__go' })
        : h('p.fc-hero__done', 'Nothing to review right now.'),
      next.length > 0 && h('p.fc-hero__mix', `${due} due and ${fresh} new`)),
    sectionTitle('Decks', { sub: 'Green bar: cards you know well' }),
    h('div.list', decks.map(d => deckRow(d, ctx))),
    decks.some(d => d.id === 'roadsigns') && h('div.fc-option',
      h('div', h('strong', 'Include sub-plates'), h('span', 'Add the small plates under signs to the road signs deck.')),
      toggle({ label: 'Include sub-plates in the road signs deck', checked: !!store.get('view.cards.subplates', false), onChange: on => { store.set('view.cards.subplates', on); reload(); } })));
}

// ---- card faces --------------------------------------------------------------------------------

const label = card => (card.kind === 'sign' ? seriesLabel(card.info.series) : card.kind === 'word' ? 'Dutch word' : topicMeta(card.topic)?.short || 'Card');

function hearButton(text, ctx) {
  const b = button('Hear it', { icon: 'volume', size: 'sm', class: 'fc-hear', onClick: e => { e.stopPropagation(); speak(text); } });
  ctx.onCleanup(speak.watch(ok => { b.hidden = !ok; }));
  return b;
}

function front(card, ctx) {
  if (card.kind === 'sign') return [pic(card.sign, 184, 'Sign to recognise'), h('p.fc-q', 'What does this sign mean?')];
  if (card.kind === 'word') return [h('p.fc-word', { lang: 'nl' }, card.front), h('p.fc-q', 'What does it mean?'), hearButton(card.front, ctx)];
  return [card.sign && pic(card.sign, 112, `Sign ${card.sign}`), h('p.fc-text', card.front)];
}

function back(card) {
  if (card.kind === 'sign') {
    return [h('div.fc-mini', pic(card.sign, 76), h('span.signcard__code', card.sign)), h('p.fc-answer', card.info.name), h('p.fc-note', card.info.meaning),
      card.info.tip && callout({ tone: 'tip', body: h('p', card.info.tip) })];
  }
  if (card.kind === 'word') {
    return [h('p.fc-echo', { lang: 'nl' }, card.front), h('p.fc-answer', card.back),
      card.info.where && h('p.fc-note', `Where you meet it: ${card.info.where}`), card.info.note && callout({ tone: 'tip', body: h('p', card.info.note) })];
  }
  return [h('p.fc-echo', card.front), card.sign && pic(card.sign, 76), h('p.fc-text.fc-text--back', card.back)];
}

// ---- study session ------------------------------------------------------------------------------

const shortTime = ms => (ms < 3600000 ? `${Math.round(ms / 60000)} min` : ms < DAY ? `${Math.round(ms / 3600000)} h` : `${+(ms / DAY).toFixed(ms < 2 * DAY ? 1 : 0)} d`);
function whenBucket(ms) {
  if (ms < DAY / 24) return 'In a few minutes';
  if (ms <= DAY) return 'Today or tomorrow';
  if (ms <= 3 * DAY) return 'In 2 to 3 days';
  if (ms <= 7 * DAY) return 'Within a week';
  return 'In more than a week';
}
const BUCKETS = ['In a few minutes', 'Today or tomorrow', 'In 2 to 3 days', 'Within a week', 'In more than a week'];

function study(root, ctx, deck) {
  const cards = sessionCards(deck);
  const exit = () => ctx.navigate('#/cards', { replace: true });
  if (!cards.length) {
    mount(root, empty({ icon: 'check', title: 'All caught up', body: `No cards are due in "${deck.title}" right now. Come back later, or browse the deck.`, action: { label: 'Back to decks', onClick: exit } }),
      h('div.fc-center', button('Browse this deck', { icon: 'list', variant: 'ghost', href: `#/cards?topic=${deck.id}&mode=browse` })));
    return;
  }
  ctx.setFocus(true);
  let queue = [...cards];
  const results = new Map(); // card id → { grade, ms, card } (last grade wins)
  const tally = { again: 0, hard: 0, good: 0, easy: 0 };
  let reviews = 0, flipped = false, stopSwipe = null;
  let last = null; // snapshot for undo

  const bar = progressBar(0, { label: 'Session progress' });
  const count = h('span.tnum');
  const undo = iconButton('undo', { label: 'Undo last grade', onClick: undoLast });
  undo.disabled = true;
  ctx.setActions(undo);

  function undoLast() {
    if (!last || progress.undoCard() !== last.id) return;
    queue = last.queue;
    reviews -= 1;
    tally[last.grade] -= 1;
    if (last.before) results.set(last.id, last.before); else results.delete(last.id);
    last = null;
    undo.disabled = true;
    haptic('tap');
    show();
  }

  function grade(g) {
    if (!flipped || !queue.length) return;
    const card = queue[0];
    const next = progress.previewCard(card.id, g);
    last = { queue: [...queue], id: card.id, grade: g, before: results.get(card.id) };
    celebrate(progress.recordCard(card.id, g), { quiet: true });
    undo.disabled = false;
    results.set(card.id, { grade: g, ms: next.ms, card });
    reviews += 1;
    tally[g] += 1;
    queue.shift();
    if (g === 'again') queue.splice(Math.min(3, queue.length), 0, card); // see it again this session
    sound(g === 'again' ? 'tap' : 'select');
    haptic('tap');
    show();
  }

  function progressNow() {
    const left = new Set(queue.map(c => c.id)).size;
    const done = cards.length - left;
    bar.set(done / cards.length);
    count.textContent = `${done} / ${cards.length}`;
  }

  let flip = () => {};
  function show() {
    stopSwipe?.();
    progressNow();
    if (!queue.length) { summary(); return; }
    flipped = false;
    const card = queue[0];
    const again = results.get(card.id)?.grade === 'again';
    const tag = () => h('p.fc-tag', h('span', label(card)), (again || !progress.cardStats(card.id).seen) && h('em', again ? 'Again' : 'New'));
    const faceFront = h('div.fc-face.fc-face--front', tag(), h('div.fc-body', front(card, ctx)), h('p.fc-hint', icon('refresh', { size: 14 }), h('span', 'Tap to flip')));
    const faceBack = h('div.fc-face.fc-face--back', { 'aria-hidden': 'true', inert: true }, tag(), h('div.fc-body', back(card)), h('p.fc-hint', h('span', 'Swipe left: again · right: good')));
    const inner = h('div.fc-inner', faceFront, faceBack);
    const flipper = h('div.fc-card', { tabIndex: 0, role: 'group', 'aria-label': 'Flashcard. Press space to flip.', dataset: { card: card.id }, onClick: () => flip() }, inner);
    const actions = h('div.actionbar', button('Show answer', { variant: 'primary', size: 'lg', class: 'fc-show', onClick: () => flip() }));
    flip = () => {
      const first = !flipped;
      flipped = true;
      const showBack = first || !flipper.classList.contains('is-flipped');
      flipper.classList.toggle('is-flipped', showBack);
      for (const [face, on] of [[faceFront, !showBack], [faceBack, showBack]]) {
        face.inert = !on;
        face.setAttribute('aria-hidden', String(!on));
      }
      sound('flip');
      if (!first) return;
      mount(actions, h('div.fc-grades', { role: 'group', 'aria-label': 'How well did you know it?' }, GRADES.map(([id, text]) =>
        h(`button.fc-grade.fc-grade--${id}`, { type: 'button', onClick: () => grade(id) }, h('strong', text), h('span.tnum', shortTime(progress.previewCard(card.id, id).ms))))));
    };
    mount(root, h('div.fc-top', bar, count), flipper, actions);
    stopSwipe = onSwipe(flipper, { left: () => grade('again'), right: () => grade('good') });
    window.scrollTo(0, 0);
  }

  function summary() {
    const byBucket = new Map();
    for (const r of results.values()) byBucket.set(whenBucket(r.ms), (byBucket.get(whenBucket(r.ms)) || 0) + 1);
    const good = tally.good + tally.easy;
    sound('complete');
    mount(root,
      h('section.result',
        iconBadge('cards', { tone: 'green', size: 64 }),
        h('h1', 'Session done'),
        h('p.result__sub', deck.title),
        h('div.result__stats',
          stat({ value: String(results.size), label: 'Cards' }),
          stat({ value: String(reviews), label: 'Reviews' }),
          stat({ value: `${reviews ? Math.round((good / reviews) * 100) : 0}%`, label: 'Good or easy' }))),
      sectionTitle('When they come back'),
      h('div.list', BUCKETS.filter(b => byBucket.has(b)).map(b => row({ icon: 'clock', title: b, end: plural(byBucket.get(b), 'card') }))),
      h('div.actionbar',
        button('Decks', { class: 'actionbar__aux', size: 'lg', onClick: exit }),
        button('Study more', { variant: 'primary', size: 'lg', class: 'fc-more', onClick: () => ctx.navigate(`#/cards?topic=${deck.id}`, { replace: true }) })));
    window.scrollTo(0, 0);
  }

  const onKey = e => {
    if (e.altKey || e.ctrlKey || e.metaKey || !queue.length || document.querySelector('dialog[open]')) return;
    const onControl = e.target.closest?.('button, a, input');
    if ((e.key === ' ' || e.key === 'Enter') && !onControl) { e.preventDefault(); flip(); }
    else if (e.key >= '1' && e.key <= '4') grade(GRADES[Number(e.key) - 1][0]);
    else if (e.key === 'ArrowLeft') grade('again');
    else if (e.key === 'ArrowRight') grade('good');
    else if (e.key === 'z') undoLast();
  };
  document.addEventListener('keydown', onKey);
  ctx.onCleanup(() => {
    stopSwipe?.();
    document.removeEventListener('keydown', onKey);
  });
  show();
}

// ---- browse -----------------------------------------------------------------------------------

const PAGE = 60;

function browse(root, ctx, deck) {
  const search = h('input.input', { type: 'search', placeholder: 'Search these cards', 'aria-label': 'Search cards', autocomplete: 'off', onInput: () => { limit = PAGE; draw(); } });
  const count = h('p.sg-count', { 'aria-live': 'polite' });
  const list = h('div.list');
  const more = button('Show more', { onClick: () => { limit += PAGE; draw(); } });
  let limit = PAGE;

  const level = card => {
    const st = progress.cardStats(card.id);
    return h('span.fc-box', { class: st.seen ? `is-box${st.box}` : 'is-new' }, st.seen ? `Box ${st.box}` : 'New');
  };
  const titleOf = c => (c.kind === 'sign' ? c.info.name : c.front);
  function open(card) {
    sheet({ title: label(card), class: 'fc-sheet', content: h('div.fc-body', card.kind === 'sign' ? back(card) : [
      h('p.fc-q', { lang: card.kind === 'word' ? 'nl' : null }, card.front), back(card).slice(1),
      card.kind === 'word' && hearButton(card.front, ctx)]) });
  }
  function draw() {
    const q = search.value.trim().toLowerCase();
    const hits = deck.cards.filter(c => !q || `${c.front} ${c.back} ${c.info?.meaning || ''} ${c.info?.nl || ''}`.toLowerCase().includes(q));
    count.textContent = plural(hits.length, 'card');
    more.hidden = hits.length <= limit;
    list.hidden = !hits.length;
    mount(list, hits.slice(0, limit).map(c => row({
      lead: c.kind === 'sign' ? pic(c.sign, 44, '') : null,
      title: titleOf(c), sub: c.kind === 'sign' ? c.sign : c.back, end: level(c), onClick: () => open(c), class: 'fc-row',
    })));
  }
  mount(root,
    button('Study this deck', { variant: 'primary', icon: 'cards', href: `#/cards?topic=${deck.id}` }),
    search, count, list, h('div.fc-center', more));
  draw();
}

// ---- view -------------------------------------------------------------------------------------

export default {
  title: 'Flashcards',
  async render(root, params, ctx) {
    await loadCss('css/cards.css');
    if (!ctx.isActive()) return;
    mount(root, skeleton({ height: 160 }), skeleton({ lines: 5 }));
    let [decks] = await Promise.all([loadDecks(), progress.ready()]);
    if (!ctx.isActive()) return;
    if (!decks.length) {
      mount(root, empty({ icon: 'cards', title: 'No cards yet', body: 'Flashcards are not available yet.', action: { label: 'Back to practice', href: '#/practice' } }));
      return;
    }
    const wanted = params.topic;
    const deck = wanted === 'all' ? allDeck(decks) : decks.find(d => d.id === wanted);
    if (deck) {
      ctx.setTitle(deck.title);
      ctx.setBack(() => ctx.back());
      if (params.mode === 'browse') browse(root, ctx, deck);
      else study(root, ctx, deck);
      return;
    }
    const reload = async () => { decks = await loadDecks(); if (ctx.isActive()) chooser(root, ctx, decks, reload); };
    chooser(root, ctx, decks, reload);
  },
};
