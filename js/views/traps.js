// Trap lab: the 16 trick patterns, one pattern in detail, and the "Name the trick" game.
import { h, mount, icon, iconBadge, card, button, chip, callout, prose, mdInline, signImg, sceneFigure, progressBar, sectionTitle, celebrate,
  empty, skeleton, loadCss, haptic, sound, confetti, reducedMotion, plural } from '../core/ui.js';
import { mountQuestion, answerText } from '../core/question.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';

const ROUNDS = 10;
const BEST = 'view.traps.best';

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

const tone = a => (a == null ? 'none' : a >= 0.8 ? 'good' : a >= 0.6 ? 'mid' : 'bad');
const barTone = { good: 'green', mid: 'yellow', bad: 'red', none: 'blue' };

function record(stat) {
  const t = tone(stat.accuracy);
  return h('div.trapacc',
    progressBar(stat.accuracy || 0, { tone: barTone[t], thin: true, label: `Accuracy on ${stat.name}` }),
    h('span.trapacc__text.tnum', { class: `acc--${t}` }, stat.n ? `${Math.round(stat.accuracy * 100)}% of ${stat.n}` : 'Not tried'));
}

// ---- overview ---------------------------------------------------------------------------------

function overview(root, traps, pool) {
  const stats = new Map(progress.trapStats().map(s => [s.id, s]));
  // weakest first; patterns never tried keep their normal order behind the tried ones
  const sorted = [...traps].sort((a, b) => (stats.get(a.id)?.accuracy ?? 2) - (stats.get(b.id)?.accuracy ?? 2));
  const best = store.get(BEST);
  mount(root,
    h('a.plate.trapgame', { href: '#/traps?play=1' },
      h('span.trapgame__text',
        h('strong', 'Name the trick'),
        h('span', 'Spot the trap before you answer. Ten rounds.'),
        h('span.trapgame__best', best != null ? `Personal best: ${best}/${ROUNDS}` : 'Not played yet')),
      h('span.trapgame__go', { 'aria-hidden': 'true' }, icon('play', { size: 26 }))),
    sectionTitle('The 16 trick patterns', { sub: 'Your weakest come first.' }),
    h('div.trapgrid', sorted.map(t => {
      const count = pool.filter(q => q.trap === t.id).length;
      return card({ href: `#/traps?trap=${t.id}`, class: 'trapcard', dataset: { trap: t.id } },
        h('div.trapcard__head', h('strong', t.name), icon('chevronRight', { size: 18 })),
        t.nl && h('p.trapcard__nl', { lang: 'nl' }, t.nl),
        record(stats.get(t.id) || { n: 0, accuracy: null, name: t.name }),
        h('span.vh', `${plural(count, 'question')} in the bank`));
    })));
}

// ---- one pattern ------------------------------------------------------------------------------

function detail(root, ctx, trap, pool) {
  ctx.setTitle('Trap lab'); // the pattern's name is the page heading
  const stat = () => progress.trapStats().find(s => s.id === trap.id) || { n: 0, accuracy: null, name: trap.name };
  const mine = shuffle(pool.filter(q => q.trap === trap.id));
  // mistakes first, then new ones, then the rest
  const first = [...progress.mistakes(mine), ...progress.unseenQuestions(mine, Infinity)];
  const queue = [...new Set([...first, ...mine])];
  const meter = h('div', record(stat()));
  const box = h('div.trapq');
  const counter = h('span.trapq__count.tnum');
  let at = 0, question = null;

  function ask(n, scroll) {
    at = n % queue.length;
    question?.destroy();
    const q = queue[at];
    counter.textContent = `${at + 1} of ${queue.length}`;
    question = mountQuestion(box, q, {
      mode: 'learn',
      nextLabel: at === queue.length - 1 ? 'Start over' : 'Next question',
      onAnswer: ({ correct, ms }) => {
        progress.recordAnswer({ question: q, correct, mode: 'trap', ms });
        mount(meter, record(stat()));
      },
      onNext: () => ask(at + 1, true),
    });
    if (scroll) { head.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' }); }
  }
  ctx.onCleanup(() => question?.destroy());
  const head = h('div.trapq__head', h('h2', 'Try real questions'), counter);

  mount(root,
    h('header.traphead',
      trap.nl && h('p.traphead__nl', { lang: 'nl' }, trap.nl),
      h('h1', trap.name),
      meter),
    callout({ tone: 'trap', icon: 'trap', title: 'How the trick works', body: prose(trap.how || '') }),
    callout({ tone: 'good', icon: 'check', title: 'How to beat it', body: prose(trap.beat || '') }),
    trap.examples?.length ? h('section.examples', h('h2', 'Sounds like this'),
      h('ul', trap.examples.map(e => h('li', mdInline(e))))) : null,
    queue.length ? button('Drill this trap', { variant: 'primary', size: 'lg', block: true, icon: 'target', href: `#/quiz?mode=trap&trap=${trap.id}` }) : null,
    queue.length ? head : null,
    queue.length ? box : empty({ icon: 'quiz', title: 'No questions yet', body: 'There are no questions for this pattern in the bank.' }));
  if (queue.length) ask(0, false);
}

// ---- game: name the trick ---------------------------------------------------------------------

/** The question as it appears on the exam, unanswered and not clickable. */
function preview(q) {
  const m = q.media;
  let media = null;
  if (m?.scene) media = h('div.q__media.q__media--scene', sceneFigure(m.scene));
  else if (m?.sign) media = h('div.q__media.q__media--sign', signImg(m.sign, { size: 120 }));
  else if (m?.signs) media = h('div.q__media.q__media--signs', m.signs.map((c, i) => h('div.q__signitem', signImg(c, { size: m.signs.length > 2 ? 76 : 100 }), h('span.q__signno', String(i + 1)))));
  const items = q.type === 'yesno' ? ['Yes', 'No'] : q.options || [];
  const hint = q.type === 'multi' ? 'Choose all that apply.' : q.type === 'number' ? `You would type a number${q.unit ? ` (${q.unit})` : ''}.`
    : q.type === 'pick' ? 'You would tap a road user in the picture.' : q.type === 'order' ? 'You would tap the road users in order.' : '';
  const list = items.length ? h('ul.peek__opts', items.map((text, i) => {
    const right = q.type === 'yesno' ? (i === 0) === q.answer : Array.isArray(q.answer) ? q.answer.includes(i) : q.answer === i;
    return h('li', { dataset: { right: right ? '1' : '' } }, h('span', text), h('span.peek__mark'));
  })) : null;
  const el = h('section.peek', { 'aria-label': 'The exam question' },
    q.context && h('p.q__context', q.context),
    h('h2.q__prompt', q.prompt),
    hint && h('p.q__hint', hint),
    media, list);
  const reveal = () => list?.querySelectorAll('li[data-right="1"]').forEach(li => {
    li.classList.add('is-right');
    li.querySelector('.peek__mark').replaceChildren(icon('check', { size: 18, stroke: 3 }), h('span.vh', 'correct answer'));
  });
  return { el, reveal };
}

/** Ten questions spread over as many different patterns as possible. */
function deal(pool) {
  const groups = new Map();
  for (const q of shuffle(pool)) { if (!groups.has(q.trap)) groups.set(q.trap, []); groups.get(q.trap).push(q); }
  const out = [];
  while (out.length < ROUNDS && groups.size) {
    for (const id of shuffle([...groups.keys()])) {
      if (out.length >= ROUNDS) break;
      out.push(groups.get(id).pop());
      if (!groups.get(id).length) groups.delete(id);
    }
  }
  return out;
}

function game(root, ctx, traps, pool) {
  ctx.setTitle('Name the trick');
  ctx.setFocus(true);
  const byId = new Map(traps.map(t => [t.id, t]));
  const round = deal(pool.filter(q => byId.has(q.trap)));
  if (!round.length) { mount(root, empty({ icon: 'trap', title: 'No questions yet', action: { label: 'Trap lab', href: '#/traps' } })); return; }
  let n = 0, score = 0;
  const missed = new Set();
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
    const q = round[n];
    const trap = byId.get(q.trap);
    const view = preview(q);
    const choices = shuffle([trap, ...shuffle(traps.filter(t => t.id !== trap.id)).slice(0, 3)]);
    const after = h('div.game__after', { 'aria-live': 'polite' });
    const buttons = choices.map((t, i) => h('button.opt', { type: 'button', dataset: { trap: t.id }, onClick: () => pick(t) },
      h('span.opt__key', { 'aria-hidden': 'true' }, String.fromCharCode(65 + i)),
      h('span.opt__label', h('strong', t.name), t.nl && h('small', { lang: 'nl' }, t.nl)), h('span.opt__mark', { 'aria-hidden': 'true' })));
    let done = false;

    function pick(chosen) {
      if (done) return;
      done = true;
      const ok = chosen.id === trap.id;
      if (ok) score += 1; else missed.add(trap.id);
      haptic(ok ? 'correct' : 'wrong');
      sound(ok ? 'correct' : 'wrong');
      paintTop();
      view.reveal();
      buttons.forEach(b => {
        const id = b.dataset.trap;
        b.disabled = true;
        b.classList.toggle('is-selected', id === chosen.id);
        b.classList.toggle('is-right', id === trap.id);
        b.classList.toggle('is-wrong', id === chosen.id && !ok);
        b.querySelector('.opt__mark').replaceChildren(id === trap.id ? icon('check', { size: 18, stroke: 2.8 }) : id === chosen.id ? icon('x', { size: 18, stroke: 2.8 }) : '');
      });
      mount(after,
        h('div.outcome', { class: ok ? 'outcome--good' : 'outcome--bad' },
          h('strong.outcome__head', icon(ok ? 'check' : 'x', { size: 18, stroke: 3 }), ok ? 'You spotted it' : `It was: ${trap.name}`),
          q.trapNote && h('p', mdInline(q.trapNote)),
          !ok && trap.beat && h('p.outcome__beat', h('b', 'Beat it: '), mdInline(trap.beat))),
        h('div.answerbox',
          h('p', h('span', 'Right answer: '), h('strong', answerText(q))),
          q.explanation && prose(q.explanation)));
      actions.hidden = false;
      mount(actions, button(n === round.length - 1 ? 'See score' : 'Next round', { variant: 'primary', size: 'lg', iconEnd: 'arrowRight', class: 'game__next',
        onClick: () => { n += 1; if (n < round.length) show(); else finish(); } }));
      after.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }

    mount(stage, h('div.game__page',
      view.el,
      h('section.game__choose', h('h3', icon('trap', { size: 18 }), h('span', 'Which trick is hiding here?')), h('div.opts', buttons)),
      after));
    window.scrollTo(0, 0);
  }

  function finish() {
    const best = store.get(BEST);
    const record = best == null || score > best;
    if (record) store.set(BEST, score);
    celebrate(progress.gameRound({ game: 'trick', correct: score, total: round.length }));
    mount(stage, h('section.result',
      iconBadge(score >= 8 ? 'trophy' : 'trap', { tone: 'yellow', size: 64 }),
      h('h1', score >= 8 ? 'Trap hunter' : score >= 5 ? 'Getting sharper' : 'The traps won this time'),
      h('p.result__sub', record && best != null ? 'A new personal best!' : 'Naming the trick is half the answer.'),
      h('div.result__stats',
        h('div.stat', h('div.stat__value', `${score}/${round.length}`), h('div.stat__label', 'Spotted')),
        h('div.stat', h('div.stat__value', `${store.get(BEST)}/${ROUNDS}`), h('div.stat__label', 'Personal best'))),
      missed.size ? h('div.blk.blk--trap',
        h('p.blk__tag', icon('trap', { size: 16 }), h('span', 'Study these')),
        h('div.game__missed', [...missed].map(id => chip(byId.get(id).name, { href: `#/traps?trap=${id}`, class: 'chip--tap' })))) : null));
    mount(top);
    actions.hidden = false;
    mount(actions,
      button('Trap lab', { size: 'lg', class: 'actionbar__aux', onClick: () => ctx.navigate('#/traps', { replace: true }) }),
      button('Play again', { variant: 'primary', size: 'lg', icon: 'refresh', onClick: () => ctx.navigate('#/traps?play=1', { replace: true }) }));
    sound('complete');
    if (score >= 8) confetti();
    window.scrollTo(0, 0);
  }

  show();
}

export default {
  title: 'Trap lab',
  async render(root, params, ctx) {
    root.append(skeleton({ height: 96 }), skeleton({ lines: 6 }));
    const [traps, pool] = await Promise.all([data.traps(), data.allQuestions(), progress.ready(), loadCss('css/story.css')]);
    if (!ctx.isActive()) return;
    if (params.play) return game(root, ctx, traps, pool);
    const trap = params.trap && traps.find(t => t.id === params.trap);
    if (trap) return detail(root, ctx, trap, pool);
    return overview(root, traps, pool);
  },
};
