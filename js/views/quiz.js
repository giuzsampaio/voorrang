// Practice sessions: builds a question set for a mode, runs it in learn mode, shows the result.
// Also exports the selection helpers (used by the practice hub and the mock exam) and the review list.

import { h, mount, icon, appBar, button, progressBar, ring, sheet, confirm, empty, skeleton, topicBadge, row,
  sectionTitle, plural, confetti, sound, haptic, celebrate, loadCss } from '../core/ui.js';
import { mountQuestion } from '../core/question.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import { clock, DAY_MS } from '../core/env.js';
import { TRAPS, topicMeta } from '../core/topics.js';

// ---- selection --------------------------------------------------------------------------------

export const isScene = q => !!(q.media && q.media.scene);
export const isSign = q => !!(q.media && (q.media.sign || (q.media.signs && q.media.signs.length)));

export function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Answered right less than a day ago: not worth asking again yet. */
function fresh(q) {
  const st = progress.questionStats(q.id);
  return st.seen > 0 && st.streak > 0 && clock.now() - st.last < DAY_MS;
}

/** Order a set so that two questions of one lesson do not follow each other (where that is possible). */
export function spreadLessons(list) {
  const groups = new Map();
  for (const q of shuffle(list)) {
    const key = q.lesson || q.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }
  const out = [];
  let prev = null;
  while (out.length < list.length) {
    let best = null;
    for (const [key, qs] of groups) if (qs.length && key !== prev && (!best || qs.length > groups.get(best).length)) best = key;
    if (best === null) best = prev;
    out.push(groups.get(best).pop());
    prev = best;
  }
  return out;
}

/** Take up to `k` of `list` (kept in its priority order within a topic), sharing places by blueprint weight. */
function takeWeighted(list, k, chosen, counts, weights) {
  const byTopic = new Map();
  for (const q of list) {
    if (chosen.has(q)) continue;
    if (!byTopic.has(q.topic)) byTopic.set(q.topic, []);
    byTopic.get(q.topic).push(q);
  }
  while (k > 0 && byTopic.size) {
    let best = null, score = -1;
    for (const topic of byTopic.keys()) {
      const s = ((weights[topic] || 1) / ((counts[topic] || 0) + 1)) * (0.6 + Math.random() * 0.8);
      if (s > score) { score = s; best = topic; }
    }
    const q = byTopic.get(best).shift();
    if (!byTopic.get(best).length) byTopic.delete(best);
    chosen.add(q);
    counts[best] = (counts[best] || 0) + 1;
    k -= 1;
  }
}

/** Due, then weak, then new questions of a narrow pool; answered ones only to fill up. */
function drill(pool, n) {
  const oldest = (a, b) => progress.questionStats(a.id).last - progress.questionStats(b.id).last;
  const ranked = [
    ...progress.dueQuestions(pool), ...progress.weakQuestions(pool), ...shuffle(progress.unseenQuestions(pool)),
    ...pool.filter(q => !fresh(q)).sort(oldest), ...pool.filter(fresh).sort(oldest),
  ];
  return [...new Set(ranked)].slice(0, n);
}

/** Questions that are due or weak (not answered right within the last day). */
export function reviewPool(all) {
  return [...new Set([...progress.dueQuestions(all), ...progress.weakQuestions(all)])].filter(q => !fresh(q));
}

export const MODES = {
  quick: { title: 'Quick 10', n: 10 },
  due: { title: 'Smart review', n: 15 },
  weak: { title: 'Weak spots', n: 10 },
  topic: { title: 'Topic drill', n: 10 },
  trap: { title: 'Trap drill', n: 10 },
  number: { title: 'Number drill', n: 10 },
  scene: { title: 'Diagram drill', n: 10 },
  sign: { title: 'Sign questions', n: 10 },
  mistakes: { title: 'Mistakes', n: 20 },
  ids: { title: 'Practice set', n: 100 },
};

export async function buildSet(mode, params = {}) {
  const [all, exam] = await Promise.all([data.allQuestions(), data.exam()]);
  await progress.ready();
  const n = Math.max(1, Number(params.n) || MODES[mode].n);
  if (mode === 'ids') {
    const byId = new Map(all.map(q => [q.id, q]));
    return String(params.ids || '').split(',').map(id => byId.get(id)).filter(Boolean).slice(0, n);
  }
  if (mode === 'quick' || mode === 'due') {
    const chosen = new Set(), counts = {};
    const due = progress.dueQuestions(all).filter(q => !fresh(q));
    const weak = progress.weakQuestions(all).filter(q => !fresh(q));
    const take = (list, k) => takeWeighted(list, Math.min(k, n - chosen.size), chosen, counts, exam.blueprint);
    if (mode === 'quick') {
      const unseen = shuffle(progress.unseenQuestions(all));
      take(due, 4); take(weak, 3); take(unseen, n); take(due, n); take(weak, n);
      take(shuffle(all.filter(q => !fresh(q))), n);
    } else {
      take(due, Math.ceil(n * 0.7)); take(weak, n); take(due, n);
    }
    return spreadLessons([...chosen]);
  }
  const pool = {
    weak: () => progress.weakQuestions(all),
    topic: () => all.filter(q => q.topic === params.topic),
    trap: () => all.filter(q => q.trap && (!params.trap || q.trap === params.trap)),
    number: () => all.filter(q => q.type === 'number'),
    scene: () => all.filter(isScene),
    sign: () => all.filter(isSign),
    mistakes: () => progress.mistakes(all),
  }[mode]();
  return spreadLessons(mode === 'mistakes' || mode === 'weak' ? pool.slice(0, n) : drill(pool, n));
}

// ---- review list (shared with the exam results) -------------------------------------------------

export function openReview(item, title = 'Question') {
  const box = h('div');
  const o = sheet({ title, content: box, class: 'review' });
  const q = mountQuestion(box, item.q, { mode: 'learn', initial: item.response, revealed: true, shuffle: item.seed });
  o.closed.then(() => q.destroy());
}

/** items: [{ q, response, seed, correct, flagged, no }] */
export function reviewList(items) {
  return h('div.list.reviewlist', items.map((item, i) => {
    const meta = topicMeta(item.q.topic);
    return row({
      lead: h('span.mark', { class: item.correct ? 'mark--good' : 'mark--bad', role: 'img', 'aria-label': item.correct ? 'Right' : 'Wrong' },
        icon(item.correct ? 'check' : 'x', { size: 16, stroke: 3 })),
      title: item.q.prompt,
      sub: [`${item.no || i + 1}.`, meta && meta.short, item.flagged ? 'Flagged' : ''].filter(Boolean).join(' · '),
      chevron: true,
      onClick: () => openReview(item, `Question ${item.no || i + 1}`),
    });
  }));
}

const trapNames = new Map(TRAPS.map(t => [t.id, t.name]));
export const trapName = id => trapNames.get(id) || id;
/** Use the names of traps.json, as the question feedback does. */
export async function loadTrapNames() {
  for (const t of await data.traps()) trapNames.set(t.id, t.name);
}

// ---- the view ---------------------------------------------------------------------------------

const EMPTY = {
  quick: ['check', 'All done for today', 'You got everything right in the last day. Come back tomorrow, or run a mock exam.'],
  due: ['refresh', 'Nothing to review', 'No questions are due or weak right now.'],
  weak: ['check', 'No weak spots', 'Answer more questions and the hard ones will collect here.'],
  mistakes: ['check', 'No open mistakes', 'A mistake leaves this list after two right answers in a row.'],
};

const results = new Map(); // finished sessions, so that Back from the trap lab shows the result again

export default {
  title: 'Quiz',
  bar: false,
  async render(root, params, ctx) {
    const mode = MODES[params.mode] ? params.mode : 'quick';
    const title = mode === 'topic' && topicMeta(params.topic) ? topicMeta(params.topic).short
      : mode === 'trap' && params.trap ? `Trap: ${trapName(params.trap)}` : MODES[mode].title;
    root.append(skeleton({ height: 56 }), skeleton({ lines: 5 }));
    await Promise.all([loadCss('css/practice.css'), loadTrapNames()]);
    if (!ctx.isActive()) return;

    const done = results.get(history.state && history.state.quiz);
    const set = done ? [] : await buildSet(mode, params);
    if (!ctx.isActive()) return;

    let index = 0, score = 0, combo = 0, best = 0, earned = 0, question = null;
    const log = [];
    ctx.onCleanup(() => question?.destroy());

    if (done) { showResult(done); return; }
    if (!set.length) {
      const [ic, head, body] = EMPTY[mode] || ['quiz', 'Nothing here yet', 'These questions are not available yet.'];
      mount(root, appBar({ title, back: () => ctx.back() }),
        empty({ icon: ic, title: head, body, action: { label: 'Other ways to practise', href: '#/practice' } }));
      return;
    }

    ctx.setFocus(true);
    const bar = progressBar(0, { tone: 'brand', label: 'Session progress' });
    const count = h('span.lesson__count.tnum');
    const scoreEl = h('span.session__score');
    const comboEl = h('span.session__combo', { 'aria-live': 'polite' });
    const stage = h('div.session__stage');
    const STOP = { title: 'Stop this session?', body: 'The answers you gave so far are saved.', ok: 'Stop', cancel: 'Keep going' };
    let finished = false;
    ctx.setLeaveGuard(() => (log.length && !finished ? STOP : null));
    const quit = async () => {
      if (!log.length || await confirm(STOP)) {
        finished = true;
        if (ctx.isActive()) ctx.back();
      }
    };
    mount(root,
      appBar({ close: true, back: quit, center: bar, actions: count, class: 'lesson__bar' }),
      h('div.session__meta', h('span.session__title', title), comboEl, scoreEl),
      stage);

    function updateMeta() {
      scoreEl.replaceChildren(icon('check', { size: 16, stroke: 3 }), h('span.tnum', `${score}/${log.length}`));
      scoreEl.setAttribute('aria-label', `${score} of ${log.length} right`);
      comboEl.replaceChildren(...(combo >= 2 ? [icon('flameFill', { size: 16 }), h('span', `${combo} in a row`)] : []));
      comboEl.classList.toggle('is-on', combo >= 2);
    }

    function show(n) {
      index = n;
      question?.destroy();
      bar.set(n / set.length);
      count.textContent = `${n + 1}/${set.length}`;
      const q = set[n];
      const meta = topicMeta(q.topic);
      const box = h('div');
      stage.replaceChildren(h('div.lesson__page',
        meta && h('p.qtopic', topicBadge(q.topic, { size: 24 }), h('span', meta.short)), box));
      window.scrollTo(0, 0);
      const seed = 1 + Math.floor(Math.random() * 1e9);
      question = mountQuestion(box, q, {
        mode: 'learn',
        shuffle: seed,
        nextLabel: n === set.length - 1 ? 'See result' : 'Next question',
        onAnswer: ({ correct, response, ms }) => {
          log.push({ q, response, seed, correct });
          if (correct) { score += 1; combo += 1; best = Math.max(best, combo); } else combo = 0;
          const res = progress.recordAnswer({ question: q, correct, mode: mode === 'trap' ? 'trap' : mode === 'due' ? 'review' : 'quiz', ms });
          earned += res.xp;
          bar.set((n + 1) / set.length);
          updateMeta();
          celebrate(res);
        },
        onNext: () => (index < set.length - 1 ? show(index + 1) : finish()),
      });
    }

    function finish() {
      finished = true;
      const result = { log, score, best, earned };
      const key = `${clock.now()}-${Math.random()}`;
      results.set(key, result);
      history.replaceState({ ...history.state, quiz: key }, '');
      sound('complete');
      if (score === log.length && log.length >= 5) { confetti(); haptic('success'); }
      showResult(result);
    }

    function showResult({ log: items, score: right, best: run, earned: xp }) {
      question?.destroy(); question = null;
      ctx.setFocus(true);
      const share = items.length ? right / items.length : 0;
      const wrong = items.filter(i => !i.correct);
      const traps = new Map();
      for (const i of wrong) if (i.q.trap) traps.set(i.q.trap, (traps.get(i.q.trap) || 0) + 1);
      const headline = share === 1 ? 'Foutloos!' : share >= 0.88 ? 'Exam standard' : share >= 0.6 ? 'Good work' : 'Worth another go';
      const again = () => ctx.navigate(location.hash, { replace: true });
      mount(root,
        appBar({ title, close: true, back: () => ctx.back() }),
        h('section.summary',
          ring(share, { size: 132, stroke: 12, tone: share >= 0.88 ? 'green' : share >= 0.6 ? 'yellow' : 'red', label: `${right} of ${items.length} right` },
            h('strong.summary__score.tnum', `${right}/${items.length}`), h('span.summary__unit', 'correct')),
          h('h1', headline),
          h('div.summary__chips',
            h('span.chip.chip--yellow', icon('boltFill', { size: 16 }), h('span', `+${xp} XP`)),
            run >= 2 && h('span.chip.chip--brand', icon('flameFill', { size: 16 }), h('span', `Best run ${run}`)))),
        traps.size ? h('section.fellfor',
          h('h2', icon('trap', { size: 20 }), h('span', traps.size === 1 ? 'You fell for this trap' : 'You fell for these traps')),
          [...traps].map(([id, n]) => h('a.fellfor__row', { href: `#/traps?trap=${id}` },
            h('span', trapName(id), n > 1 && h('small', ` × ${n}`)), h('span.fellfor__go', 'Trap lab', icon('chevronRight', { size: 16 }))))) : null,
        sectionTitle('Your answers', { sub: 'Tap one to read it again.' }),
        reviewList(items),
        h('div.actionbar.actionbar--stack',
          wrong.length ? button(`Retry the ${plural(wrong.length, 'wrong one')}`, { variant: 'primary', size: 'lg', block: true, icon: 'undo',
            onClick: () => ctx.navigate(`#/quiz?mode=ids&ids=${wrong.map(i => i.q.id).join(',')}`, { replace: true }) }) : null,
          h('div.actionbar__row',
            button('Practice', { icon: 'target', onClick: () => ctx.navigate('#/practice', { replace: true }) }),
            mode === 'ids'
              ? button('Quick 10', { icon: 'bolt', variant: wrong.length ? 'secondary' : 'primary', onClick: () => ctx.navigate('#/quiz?mode=quick', { replace: true }) })
              : button('Another set', { icon: 'refresh', variant: wrong.length ? 'secondary' : 'primary', onClick: again }))));
      window.scrollTo(0, 0);
    }

    updateMeta();
    show(0);
  },
};
