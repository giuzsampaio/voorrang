// Mock exam: intro with history → timed paper (persisted, survives a reload) → results and review.

import { h, mount, icon, appBar, iconButton, button, progressBar, ring, sheet, dialog, confirm, toast, empty,
  skeleton, sectionTitle, row, topicBadge, plural, fmtDate, fmtDuration, fmtClock, confetti, sound, haptic, celebrate,
  overlays, loadCss } from '../core/ui.js';
import { mountQuestion, isCorrect, isComplete } from '../core/question.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';
import { clock } from '../core/env.js';
import { TOPICS, topicMeta } from '../core/topics.js';
import { isScene, shuffle, spreadLessons, reviewList, trapName, loadTrapNames } from './quiz.js';

const RUN = 'view.exam.run';
const URGENT = 5 * 60000;
let justFinished = null; // timestamp of the exam that was just submitted: celebrate it once

// ---- paper ------------------------------------------------------------------------------------

function formats(info) {
  const half = n => Math.floor(n / 2);
  return {
    full: { kind: 'full', title: 'Full exam', questions: info.questions, minutes: info.minutes, pass: info.pass },
    half: { kind: 'half', title: 'Half exam', questions: half(info.questions), minutes: half(info.minutes), pass: half(info.pass) },
  };
}

const passMarkFor = (total, info) => (total === info.questions ? info.pass : Math.ceil(total * (info.pass / info.questions)));

/** Share `total` places over the weights (largest remainder). */
function quotas(weights, total) {
  const sum = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
  const exact = Object.entries(weights).map(([k, w]) => [k, (w / sum) * total]);
  const out = Object.fromEntries(exact.map(([k, x]) => [k, Math.floor(x)]));
  let left = total - Object.values(out).reduce((a, b) => a + b, 0);
  exact.sort((a, b) => (b[1] % 1) - (a[1] % 1));
  for (let i = 0; i < exact.length && left > 0; i++, left--) out[exact[i][0]] += 1;
  return out;
}

/** Blueprint per topic and type mix; prefers little-seen questions, avoids the last paper, spreads lessons. */
function buildPaper(all, info, size, previous) {
  const topic = quotas(info.blueprint, size);
  const type = quotas(info.typeMix, size);
  const topicLeft = { ...topic }, typeLeft = { ...type };
  const lessons = {};
  const last = new Set(previous);
  const category = q => (isScene(q) ? 'scene' : q.type);
  const base = new Map(all.map(q => [q, Math.random() * 60 - 40 * Math.min(progress.questionStats(q.id).seen, 5) - (last.has(q.id) ? 3000 : 0)]));
  const pool = new Set(all);
  const paper = [];
  while (paper.length < size && pool.size) {
    let best = null, top = -Infinity;
    for (const q of pool) {
      const c = category(q);
      const s = base.get(q)
        + (topicLeft[q.topic] > 0 ? 1000 + 300 * (topicLeft[q.topic] / topic[q.topic]) : 0)
        + (typeLeft[c] > 0 ? 400 + 200 * (typeLeft[c] / type[c]) : 0)
        - 150 * (lessons[q.lesson || q.id] || 0);
      if (s > top) { top = s; best = q; }
    }
    pool.delete(best);
    paper.push(best);
    topicLeft[best.topic] -= 1;
    typeLeft[category(best)] -= 1;
    lessons[best.lesson || best.id] = (lessons[best.lesson || best.id] || 0) + 1;
  }
  return spreadLessons(paper);
}

const save = run => store.set(RUN, run);
const clearRun = () => { store.set(RUN, null); store.flush(); };

function newRun(all, info, format) {
  const paper = buildPaper(all, info, Math.min(format.questions, all.length), store.get('view.exam.lastPaper', []));
  const now = clock.now();
  return {
    kind: format.kind,
    ids: paper.map(q => q.id),
    seeds: paper.map(() => 1 + Math.floor(Math.random() * 1e9)),
    answers: {}, flags: {}, ms: {}, pos: 0,
    startedAt: now, endsAt: now + format.minutes * 60000,
  };
}

/** Score a run, record it, clear it. Returns the history timestamp. */
function submitRun(run, questions, info) {
  const limit = run.endsAt - run.startedAt;
  const answers = questions.map(q => {
    const response = run.answers[q.id] === undefined ? null : run.answers[q.id];
    return { question: q, response, correct: isCorrect(q, response), ms: run.ms[q.id] || 0, done: isComplete(q, response) };
  });
  let xp = 0, levelUp = null;
  const achievements = [];
  const collect = r => { xp += r.xp; levelUp = r.levelUp || levelUp; achievements.push(...r.achievements); };
  // unanswered questions count against the score, but do not fill the mistakes notebook
  for (const a of answers) if (a.done) collect(progress.recordAnswer({ question: a.question, correct: a.correct, mode: 'exam', ms: a.ms }));
  const byTopic = {};
  for (const a of answers) {
    const t = byTopic[a.question.topic] || (byTopic[a.question.topic] = { correct: 0, total: 0 });
    t.total += 1;
    if (a.correct) t.correct += 1;
  }
  collect(progress.examDone({
    correct: answers.filter(a => a.correct).length, total: answers.length, byTopic,
    durationMs: Math.min(limit, clock.now() - run.startedAt), answers, record: false,
  }));
  const at = progress.exams().slice(-1)[0].at;
  const extra = { ...store.get('view.exam.extra', {}), [at]: { xp, kind: run.kind, seeds: run.seeds, flags: Object.keys(run.flags) } };
  const keep = new Set(progress.exams().slice(-10).map(e => String(e.at)));
  store.set('view.exam.extra', Object.fromEntries(Object.entries(extra).filter(([k]) => keep.has(k))));
  store.set('view.exam.lastPaper', run.ids);
  clearRun();
  justFinished = { at, levelUp, achievements };
  return at;
}

// ---- intro and history ------------------------------------------------------------------------

function trend(list) {
  const last = list.slice(-10);
  return h('div.trend', { role: 'img', 'aria-label': `Last ${last.length} scores: ${last.map(e => `${e.correct} of ${e.total}`).join(', ')}` },
    h('div.trend__plot',
      h('span.trend__pass', { style: { bottom: `${(last[last.length - 1].passMark / last[last.length - 1].total) * 100}%` } }, h('small', 'pass')),
      last.map(e => h('span.trend__bar', { class: e.pass ? 'is-pass' : '', style: { height: `${Math.max(3, (e.correct / e.total) * 100)}%` } }))));
}

function intro(root, ctx, info, all, start) {
  const f = formats(info);
  const list = progress.exams();
  const have = all.length;
  const option = (format, primary) => button(`${format.title}: ${Math.min(format.questions, have)} questions, ${format.minutes}\u00a0min`, {
    variant: primary ? 'primary' : 'secondary', size: 'lg', block: true, icon: primary ? 'play' : 'clock',
    disabled: !have, onClick: () => start(format), class: 'examstart', dataset: { kind: format.kind },
  });
  mount(root,
    appBar({ title: 'Mock exam', back: () => ctx.back() }),
    h('section.plate.examhero',
      h('p', 'The real CBR car theory exam'),
      h('div.examhero__facts',
        [[info.questions, 'questions'], [info.minutes, 'minutes'], [info.pass, 'to pass']].map(([v, l]) => h('div', h('strong.tnum', String(v)), h('span', l))))),
    h('ul.rules',
      [['clock', `The clock keeps running, even if you close the app. Half exam: pass with ${f.half.pass}.`],
        ['flag', 'Flag doubts, move back and forth, and change answers until you submit.'],
        ['bulb', 'No feedback until the end. Guess rather than leave a blank.']]
        .map(([ic, text]) => h('li', icon(ic, { size: 20 }), h('span', text)))),
    have && have < info.questions ? h('p.examnote', `Only ${have} questions are available so far, so papers are shorter.`) : null,
    have ? null : h('p.examnote', 'Questions are not available yet.'),
    h('div.examstarts', option(f.full, true), option(f.half, false)),
    list.length ? [
      sectionTitle('Your results', { sub: `${list.filter(e => e.pass).length} of ${list.length} passed` }),
      trend(list),
      h('div.list', list.slice(-10).reverse().map(e => row({
        lead: h('span.mark', { class: e.pass ? 'mark--good' : 'mark--bad', role: 'img', 'aria-label': e.pass ? 'Passed' : 'Not passed' },
          icon(e.pass ? 'check' : 'x', { size: 16, stroke: 3 })),
        title: `${e.correct}/${e.total} · ${e.pass ? 'Passed' : 'Not passed'}`,
        sub: `${fmtDate(e.at)} · ${fmtDuration(e.durationMs)}`,
        href: e.answers ? `#/exam?result=${e.at}` : null,
      }))),
    ] : null);
}

// ---- results ----------------------------------------------------------------------------------

async function results(root, ctx, at) {
  const exam = progress.exams().find(e => e.at === at);
  if (!exam || !exam.answers) {
    mount(root, appBar({ title: 'Exam result', back: () => ctx.back() }),
      empty({ icon: 'exam', title: 'No details kept', body: 'Details are kept for your last ten exams.', action: { label: 'Mock exam', href: '#/exam' } }));
    return;
  }
  const found = await Promise.all(exam.answers.map(a => data.question(a.id)));
  if (!ctx.isActive()) return;
  const extra = store.get(`view.exam.extra.${at}`, { flags: [], seeds: [] });
  const flags = new Set(extra.flags);
  const items = exam.answers
    .map((a, i) => found[i] && { q: found[i], response: a.response, correct: a.correct, seed: (extra.seeds || [])[i] || 1, flagged: flags.has(a.id), no: i + 1 })
    .filter(Boolean);
  const attention = items.filter(i => !i.correct || i.flagged);
  const wrong = items.filter(i => !i.correct);
  const unanswered = items.filter(i => !isComplete(i.q, i.response)).length;

  const traps = new Map();
  for (const i of items) {
    if (!i.q.trap) continue;
    const t = traps.get(i.q.trap) || { right: 0, total: 0 };
    t.total += 1;
    if (i.correct) t.right += 1;
    traps.set(i.q.trap, t);
  }
  const fell = [...traps].filter(([, t]) => t.right < t.total).sort((a, b) => (b[1].total - b[1].right) - (a[1].total - a[1].right));
  const short = exam.passMark - exam.correct;

  mount(root,
    appBar({ title: 'Exam result', back: () => ctx.back(), sub: fmtDate(at) }),
    h('section.verdict', { class: exam.pass ? 'verdict--pass' : 'verdict--fail' },
      h('p.verdict__word', exam.pass ? 'Geslaagd!' : 'Gezakt'),
      h('h1', exam.pass ? 'You passed' : 'Not passed yet'),
      ring(exam.total ? exam.correct / exam.total : 0, { size: 140, stroke: 12, tone: 'white', label: `${exam.correct} of ${exam.total} right` },
        h('strong.summary__score.tnum', `${exam.correct}/${exam.total}`), h('span.summary__unit', `pass: ${exam.passMark}`)),
      h('p.verdict__note', exam.pass ? `${plural(exam.correct - exam.passMark, 'question')} to spare.` : `${plural(short, 'more correct answer')} needed.`)),
    h('div.result__stats',
      h('div.stat', h('div.stat__value', fmtClock(exam.durationMs)), h('div.stat__label', 'Time used')),
      h('div.stat', h('div.stat__value', String(unanswered)), h('div.stat__label', 'Unanswered')),
      h('div.stat', h('div.stat__value', `+${extra.xp || 0}`), h('div.stat__label', 'XP'))),
    sectionTitle('By topic'),
    h('div.list.breakdown', TOPICS.filter(t => exam.byTopic[t.id]).map(t => {
      const b = exam.byTopic[t.id];
      return row({
        lead: topicBadge(t.id, { size: 36 }), title: t.short,
        sub: progressBar(b.correct / b.total, { tone: t.color, thin: true, label: `${t.short}: ${b.correct} of ${b.total}` }),
        end: h('span.tnum', `${b.correct}/${b.total}`),
      });
    })),
    traps.size ? [
      sectionTitle('Trap patterns', { action: { label: 'Trap lab', href: '#/traps' } }),
      fell.length
        ? h('div.list', fell.map(([id, t]) => row({
          icon: 'trap', tone: 'red', title: trapName(id), sub: `Fell for it ${plural(t.total - t.right, 'time')}`,
          end: h('span.tnum', `${t.right}/${t.total}`), href: `#/traps?trap=${id}`,
        })))
        : h('p.examnote', 'You beat every trap in this paper.'),
    ] : null,
    sectionTitle('Wrong and flagged', { sub: attention.length ? 'Tap to see the answer and why.' : null }),
    attention.length ? reviewList(attention) : h('p.examnote', 'Nothing wrong and nothing flagged.'),
    h('div.actionbar.actionbar--stack',
      wrong.length ? button(`Practise the ${plural(wrong.length, 'wrong one')}`, { variant: 'primary', size: 'lg', block: true, icon: 'undo',
        href: `#/quiz?mode=ids&ids=${wrong.map(i => i.q.id).join(',')}` }) : null,
      h('div.actionbar__row',
        button('Practice', { icon: 'target', href: '#/practice' }),
        button('New exam', { icon: 'exam', onClick: () => ctx.navigate('#/exam', { replace: true }) }))));

  if (justFinished && justFinished.at === at) {
    const { levelUp, achievements } = justFinished;
    justFinished = null;
    if (exam.pass) { confetti({ count: 160, duration: 2800 }); haptic('success'); }
    sound(exam.pass ? 'complete' : 'wrong');
    celebrate({ xp: 0, levelUp, achievements });
  }
}

// ---- the running exam --------------------------------------------------------------------------

function running(root, ctx, info, run, questions) {
  ctx.setFocus(true);
  let question = null, shownAt = performance.now(), over = false;
  const total = questions.length;

  const clockEl = h('span.timer__time.tnum');
  const timer = h('div.timer', { role: 'timer' }, icon('clock', { size: 18 }), clockEl);
  const announce = h('span.vh', { 'aria-live': 'assertive' });
  const posEl = h('strong.tnum');
  const doneEl = h('span.tnum');
  const bar = progressBar(0, { tone: 'blue', thin: true, label: 'Answered' });
  const stage = h('div.session__stage');
  const prevBtn = button('', { icon: 'chevronLeft', label: 'Previous question', size: 'lg', class: 'actionbar__aux', onClick: () => go(run.pos - 1) });
  const flagBtn = button('Flag', { icon: 'flag', size: 'lg', class: 'actionbar__aux', onClick: toggleFlag });
  flagBtn.classList.add('exam__flag');
  const nextBtn = button('Next', { variant: 'primary', size: 'lg', iconEnd: 'arrowRight', class: 'exam__next', onClick: () => (run.pos < total - 1 ? go(run.pos + 1) : overview()) });
  const overviewBtn = iconButton('list', { label: 'Question overview', class: 'exam__overview', onClick: overview });

  const answered = q => run.answers[q.id] !== undefined && isComplete(q, run.answers[q.id]);

  function status() {
    const n = questions.filter(answered).length;
    posEl.textContent = `Question ${run.pos + 1} of ${total}`;
    doneEl.textContent = `${n} answered`;
    bar.set(n / total);
    const flagged = !!run.flags[questions[run.pos].id];
    flagBtn.classList.toggle('is-on', flagged);
    flagBtn.setAttribute('aria-pressed', String(flagged));
    flagBtn.querySelector('.btn__label').textContent = flagged ? 'Flagged' : 'Flag';
  }

  function spend() {
    const id = questions[run.pos].id;
    run.ms[id] = (run.ms[id] || 0) + Math.round(performance.now() - shownAt);
    shownAt = performance.now();
  }

  function toggleFlag() {
    const id = questions[run.pos].id;
    if (run.flags[id]) delete run.flags[id]; else run.flags[id] = true;
    haptic('select');
    save(run);
    status();
  }

  function go(n) {
    if (over) return;
    if (question) spend();
    run.pos = Math.max(0, Math.min(total - 1, n));
    save(run);
    question?.destroy();
    const q = questions[run.pos];
    const box = h('div');
    stage.replaceChildren(h('div.lesson__page', box));
    question = mountQuestion(box, q, {
      mode: 'exam', shuffle: run.seeds[run.pos], initial: run.answers[q.id],
      onAnswer: ({ response }) => {
        if (over) return;
        if (response == null || (Array.isArray(response) && !response.length)) delete run.answers[q.id];
        else run.answers[q.id] = response;
        save(run);
        status();
      },
    });
    prevBtn.disabled = run.pos === 0;
    nextBtn.querySelector('.btn__label').textContent = run.pos === total - 1 ? 'Finish' : 'Next';
    status();
    window.scrollTo(0, 0);
  }

  function overview() {
    if (over) return;
    const n = questions.filter(answered).length;
    const flagged = Object.keys(run.flags).length;
    const o = sheet({
      title: 'Overview',
      content: [
        h('p.sheet__lead', `${n} answered · ${total - n} open · ${flagged} flagged`),
        h('div.navgrid', questions.map((q, i) => h('button.navcell.tnum', {
          type: 'button',
          class: [answered(q) && 'is-done', run.flags[q.id] && 'is-flag', i === run.pos && 'is-current'],
          'aria-label': `Question ${i + 1}: ${answered(q) ? 'answered' : 'not answered'}${run.flags[q.id] ? ', flagged' : ''}`,
          'aria-current': i === run.pos ? 'true' : null,
          onClick: () => { o.close(); go(i); },
        }, String(i + 1), run.flags[q.id] && icon('flag', { size: 12 })))),
        h('p.navkey', { 'aria-hidden': 'true' }, h('span', h('i.is-done'), 'Answered'), h('span', h('i'), 'Open'), h('span', icon('flag', { size: 12 }), 'Flagged')),
      ],
      actions: button('Submit exam', { variant: 'primary', size: 'lg', block: true, icon: 'check', class: 'exam__submit', onClick: () => { o.close(); ask(); } }),
    });
  }

  async function ask() {
    const open = total - questions.filter(answered).length;
    const flagged = Object.keys(run.flags).length;
    const body = [open ? `${plural(open, 'question')} still unanswered.` : 'Every question has an answer.', flagged ? `${plural(flagged, 'question')} flagged.` : ''].join(' ').trim();
    if (await confirm({ title: 'Submit your exam?', body, ok: 'Submit', cancel: 'Back to the exam' })) submit();
  }

  function submit() {
    if (over || !ctx.isActive()) return;
    spend();
    over = true;
    const at = submitRun(run, questions, info);
    ctx.navigate(`#/exam?result=${at}`, { replace: true });
  }

  async function leave() {
    const choice = await dialog({
      title: 'Leave the exam?', body: 'The clock keeps running. You can come back while there is time left.', icon: 'clock',
      actions: [
        { label: 'Keep going', value: 'stay', variant: 'primary' },
        { label: 'Leave for now', value: 'leave' },
        { label: 'Throw this exam away', value: 'drop', variant: 'danger' },
      ],
    });
    if (!ctx.isActive() || over) return;
    if (choice === 'leave') { spend(); save(run); ctx.navigate('#/practice', { replace: true }); }
    if (choice === 'drop') { over = true; clearRun(); ctx.navigate('#/exam', { replace: true }); }
  }

  let warned = 0;
  function tick() {
    if (over) return;
    const left = run.endsAt - clock.now();
    clockEl.textContent = fmtClock(left);
    timer.classList.toggle('is-urgent', left <= URGENT);
    if (left <= URGENT && warned < 1) { warned = 1; announce.textContent = 'Less than five minutes left.'; }
    if (left <= 60000 && warned < 2) { warned = 2; announce.textContent = 'Less than one minute left.'; }
    if (left <= 0) {
      for (const o of [...overlays]) o.close(null);
      toast('Time is up. Your answers were submitted.', { icon: 'clock', tone: 'brand', ms: 4000 });
      submit();
    }
  }

  const onKey = e => {
    if (e.altKey || e.ctrlKey || e.metaKey || overlays.length || e.target.closest?.('[role=radiogroup], .seg')) return;
    if (e.key === 'ArrowRight') go(run.pos + 1);
    else if (e.key === 'ArrowLeft') go(run.pos - 1);
  };

  mount(root,
    appBar({ close: true, back: leave, center: timer, actions: overviewBtn, class: 'exam__bar' }),
    h('div.exam__status', h('div.exam__statusrow', posEl, doneEl), bar),
    stage, announce,
    h('div.actionbar', prevBtn, flagBtn, nextBtn));

  const interval = setInterval(tick, 500);
  document.addEventListener('keydown', onKey);
  ctx.onCleanup(() => {
    clearInterval(interval);
    document.removeEventListener('keydown', onKey);
    if (!over && store.get(RUN)) { spend(); save(run); }
    question?.destroy();
  });
  go(run.pos);
  tick();
}

// ---- the view ---------------------------------------------------------------------------------

export default {
  title: 'Mock exam',
  bar: false,
  async render(root, params, ctx) {
    root.append(skeleton({ height: 56 }), skeleton({ lines: 5 }));
    await Promise.all([loadCss('css/practice.css'), loadTrapNames()]);
    const [info, all] = await Promise.all([data.exam(), data.allQuestions(), progress.ready()]);
    if (!ctx.isActive()) return;

    if (params.result) { await results(root, ctx, Number(params.result)); return; }

    const begin = (run, questions) => running(root, ctx, info, run, questions);
    const saved = store.get(RUN);
    if (saved && Array.isArray(saved.ids)) {
      const run = JSON.parse(JSON.stringify(saved));
      const byId = new Map(all.map(q => [q.id, q]));
      const keep = run.ids.map((id, i) => [byId.get(id), run.seeds[i]]).filter(([q]) => q);
      run.ids = keep.map(([q]) => q.id);
      run.seeds = keep.map(([, s]) => s);
      const questions = keep.map(([q]) => q);
      if (questions.length && clock.now() < run.endsAt) {
        run.pos = Math.min(run.pos || 0, questions.length - 1);
        toast('Your exam is still running.', { icon: 'clock', ms: 2500 });
        begin(run, questions);
        return;
      }
      if (questions.length && Object.keys(run.answers).length) {
        toast('Time ran out. Your answers were submitted.', { icon: 'clock', ms: 4000 });
        ctx.navigate(`#/exam?result=${submitRun(run, questions, info)}`, { replace: true });
        return;
      }
      clearRun();
    }

    intro(root, ctx, info, all, format => {
      const run = newRun(all, info, format);
      save(run);
      store.flush();
      const byId = new Map(all.map(q => [q.id, q]));
      window.scrollTo(0, 0);
      begin(run, run.ids.map(id => byId.get(id)));
    });
  },
};
