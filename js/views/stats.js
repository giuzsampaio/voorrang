// "Me": exam readiness, today's study plan and every progress chart. Read-only: nothing here changes state.

import { h, mount, icon, iconBadge, iconButton, topicBadge, row, sectionTitle, ring, progressBar, button, sheet,
  empty, skeleton, plural, pct, fmtDate, fmtDuration, loadCss } from '../core/ui.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';
import { TOPICS, topicMeta } from '../core/topics.js';
import { clock, dayKey, dayDiff, parseDay, shiftDay } from '../core/env.js';

const DISCLAIMER = 'Unofficial study aid. Rules change: always check cbr.nl and rijksoverheid.nl before your exam.';
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
/** Days kept free of new lessons before the exam, for review and mock exams. */
const BUFFER_DAYS = 2;
const PACE_WITHOUT_DATE = 2;
const MOCK_GAP_DAYS = 3;

const share = (a, b) => (b ? a / b : 0);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---- 1. readiness ---------------------------------------------------------------------------

function parts(r) {
  const answered = r.byTopic.filter(t => t.answers > 0);
  const weights = answered.reduce((a, t) => a + t.weight, 0);
  return {
    coverage: r.byTopic.reduce((a, t) => a + t.weight * t.coverage, 0),
    accuracy: weights ? answered.reduce((a, t) => a + t.weight * t.recent, 0) / weights : null,
    mock: r.mock,
    untested: r.byTopic.length - answered.length,
    weakest: [...answered].sort((a, b) => a.expected - b.expected)[0] || null,
  };
}

const marginText = e => {
  const d = e.correct - e.passMark;
  if (d < 0) return `fail by ${-d}`;
  return d === 0 ? 'pass, exactly on the line' : `pass with ${d} to spare`;
};

function verdict(r, p, exams) {
  if (!r.answered) return 'No score yet. Answer a few questions to get one.';
  if (p.untested) return `Not ready yet: ${NUMBERS[p.untested]} ${p.untested === 1 ? 'topic' : 'topics'} untested.`;
  const weak = topicMeta(p.weakest.topic).short;
  if (p.coverage < 0.5) return 'Not ready yet: you have not seen most questions.';
  if (!exams.length) return r.practice >= r.passPct / 100 ? 'Promising, but unproven. Take a mock exam.' : `Not ready yet. Weakest: ${weak}.`;
  const last = exams[exams.length - 1];
  if (r.band === 'ready') return last.pass ? 'Ready. Keep your reviews up until exam day.' : 'Close, but your last mock was a fail.';
  if (r.band === 'close') return `Nearly there. ${weak} holds you back.`;
  return `Not ready yet. Weakest: ${weak}.`;
}

function part(label, value, note, tone) {
  return h('div.st-part',
    h('span.st-part__label', label),
    value == null ? h('span.bar.st-part__none', { 'aria-hidden': 'true' }) : progressBar(value, { tone, label }),
    h('span.st-part__value.tnum', value == null ? note : pct(value)));
}

function explain(r) {
  sheet({
    title: 'How is this calculated?',
    content: h('div.prose',
      h('p', 'The score estimates how many exam questions you would answer correctly today.'),
      h('ul',
        h('li', h('strong', 'Accuracy: '), 'the share you got right in your last 30 answers in each topic.'),
        h('li', h('strong', 'Coverage: '), 'the share of questions you have seen. For unseen ones we expect less, based on your first tries.'),
        h('li', h('strong', 'Topic weight: '), 'topics with more exam questions count for more.'),
        h('li', h('strong', 'Mock exams: '), 'your last three make up 35% of the score. The newest counts most.')),
      h('p', `Without a mock exam the score stops at 85. The pass mark is ${r.passMark} of ${r.questions} (${r.passPct}%).`),
      h('p', 'It is an estimate made by this app, not by the CBR.')),
  });
}

function readinessCard(r, exams) {
  const p = parts(r);
  const last = exams[exams.length - 1];
  return h('section.card.card--pad.st-ready', { 'aria-label': 'Exam readiness' },
    h('div.st-ready__top',
      ring(r.score / 100, { size: 124, stroke: 12, tone: r.band === 'ready' ? 'green' : 'brand', label: `Readiness ${r.score} out of 100` },
        h('strong.st-ready__score.tnum', `${r.score}%`), h('span.st-ready__word', 'ready')),
      h('div.st-ready__text',
        h('p.st-ready__verdict', verdict(r, p, exams)),
        r.answered > 0 && h('p.st-ready__predict', `About ${r.predicted} of ${r.questions} right today. You need ${r.passMark}.`))),
    h('div.st-parts',
      part('Coverage', p.coverage, '', 'blue'),
      part('Accuracy', p.accuracy, 'no data', 'blue'),
      part('Mock exams', p.mock, 'none yet', 'blue')),
    last && h('p.st-ready__last', { class: last.pass ? 'is-pass' : 'is-fail' },
      icon(last.pass ? 'check' : 'x', { size: 18 }),
      h('span', `Last mock exam: ${last.correct}/${last.total}, ${marginText(last)}`)),
    button('How is this calculated?', { variant: 'ghost', icon: 'info', block: true, onClick: () => explain(r) }));
}

// ---- 2. study plan --------------------------------------------------------------------------

function buildPlan({ r, lessons, traps, trapNames }) {
  const today = dayKey(clock.now());
  const count = progress.examCountdown();
  const days = count && count.days >= 0 ? count.days : null;
  const due = progress.dueCount();
  const exams = progress.exams();
  const p = parts(r);
  const remaining = lessons.filter(l => !progress.lessonState(l.id));
  const doneToday = lessons.filter(l => { const s = progress.lessonState(l.id); return s && dayKey(s.done) === today; }).length;

  // New lessons are spread over the days before a short review buffer. On exam day there are none.
  let studyDays = null, perDay = PACE_WITHOUT_DATE;
  if (days !== null) {
    studyDays = Math.max(1, days > BUFFER_DAYS + 1 ? days - BUFFER_DAYS : days);
    perDay = Math.ceil((remaining.length + doneToday) / studyDays);
  }
  const lessonsToday = days === 0 ? 0 : Math.max(0, Math.min(remaining.length, perDay - doneToday));

  const items = [];
  const add = (ic, tone, title, sub, href) => items.push({ icon: ic, tone, title, sub, href });
  if (due.questions) add('refresh', 'blue', `Review ${plural(due.questions, 'question')}`, due.questions > 15 ? 'Do these first, 15 per round.' : 'Due now. Do these first.', '#/quiz?mode=due');
  if (lessonsToday) {
    const next = remaining[0];
    add('road', 'brand', next.title, `${lessonsToday === 1 ? 'Next lesson' : `Lesson 1 of ${lessonsToday} for today`} · ${topicMeta(next.topic).short}`, `#/lesson/${next.id}`);
  }
  const lastExam = exams[exams.length - 1];
  const rested = !lastExam || dayDiff(dayKey(lastExam.at), today) >= MOCK_GAP_DAYS;
  const covered = p.coverage >= 0.5 || (lessons.length > 0 && !remaining.length) || (days !== null && days <= 7 && p.coverage >= 0.25);
  if (covered && rested && days !== 0) {
    add('exam', 'blue', 'Take a mock exam', lastExam ? `Last one ${plural(dayDiff(dayKey(lastExam.at), today), 'day')} ago` : 'Your first real test run', '#/exam');
  }
  if (p.weakest && p.weakest.expected < 0.9) {
    const t = topicMeta(p.weakest.topic);
    add('target', 'red', `Drill ${t.short}`, `Your weakest topic: ${pct(p.weakest.recent)} recent accuracy`, `#/quiz?mode=topic&topic=${t.id}`);
  }
  if (due.cards) add('cards', 'green', `Review ${plural(due.cards, 'flashcard')}`, 'Due now', '#/cards');
  const trap = traps.filter(t => t.n >= 3 && t.accuracy < 0.75).sort((a, b) => a.accuracy - b.accuracy)[0];
  if (trap) add('trap', 'red', `Beat the trap: ${trapNames.get(trap.id) || trap.name}`, `${pct(trap.accuracy)} correct so far`, `#/traps?trap=${trap.id}`);
  if (items.length < 2) add('cards', 'green', 'Flashcards', 'A few minutes of recall', '#/cards');
  if (items.length < 2) add('bolt', 'brand', 'Quick 10', 'Ten mixed questions', '#/quiz?mode=quick');

  let pace;
  if (days === 0) pace = 'Exam day. Only light review, no new material. Succes!';
  else if (!lessons.length) pace = 'Keep your reviews up every day.';
  else if (!remaining.length) pace = 'All lessons done. Now it is reviews and mock exams.';
  else if (days === null) pace = `Without a date: ${PACE_WITHOUT_DATE} lessons a day finishes the path in ${plural(Math.ceil(remaining.length / PACE_WITHOUT_DATE), 'day')}.`;
  else {
    const finish = shiftDay(today, studyDays - 1);
    const by = finish === today ? 'today' : `by ${fmtDate(finish)}`;
    pace = `${plural(perDay, 'lesson')} a day to finish ${by}${lessonsToday ? '' : ". Today's lessons are done"}.`;
  }
  return { days, date: count && count.date, expired: !!count && count.days < 0, pace, items: items.slice(0, 4) };
}

function planSection(plan) {
  const when = plan.days === null ? null : plan.days === 0 ? 'Exam today' : plan.days === 1 ? 'Exam tomorrow' : `${plan.days} days to your exam`;
  return [
    sectionTitle("Today's plan", { sub: when ? `${when} · ${fmtDate(plan.date)}` : null }),
    plan.days === null && h('a.st-setdate', { href: '#/settings' },
      iconBadge('calendar', { tone: 'yellow', size: 36 }),
      h('span', h('strong', plan.expired ? 'Your exam date has passed' : 'Set your exam date'), h('span', 'Get a plan that finishes in time.')),
      icon('chevronRight', { size: 18 })),
    h('p.st-pace', icon('flag', { size: 18 }), h('span', plan.pace)),
    h('div.list.st-plan', plan.items.map(i => row({ icon: i.icon, tone: i.tone, title: i.title, sub: i.sub, href: i.href }))),
  ];
}

// ---- 3. topics ------------------------------------------------------------------------------

/** The lesson whose quiz questions go worst; before any answers, the first one not done. */
function weakestLesson(lessons) {
  const scored = lessons.map(l => {
    let right = 0, tries = 0;
    for (const id of l.quiz || []) { const s = progress.questionStats(id); right += s.right; tries += s.right + s.wrong; }
    return { l, acc: tries ? right / tries : null };
  });
  const tried = scored.filter(x => x.acc !== null && x.acc < 1).sort((a, b) => a.acc - b.acc);
  if (tried.length) return { lesson: tried[0].l, text: `Weakest lesson (${pct(tried[0].acc)})` };
  const open = lessons.find(l => !progress.lessonState(l.id));
  return open ? { lesson: open, text: 'Next lesson' } : null;
}

function topicSection(lessons) {
  const q = store.get('q');
  const list = TOPICS.map(t => {
    const stats = store.get(`topics.${t.id}`);
    let seen = 0;
    for (const id in q) if (q[id].t === t.id) seen++;
    return { t, m: progress.mastery(t.id), seen, total: Math.max(seen, progress.questionCount(t.id)), acc: stats && stats.n ? stats.right / stats.n : null };
  }).sort((a, b) => a.m - b.m || share(a.seen, a.total) - share(b.seen, b.total));

  return [
    sectionTitle('Topics', { sub: 'Weakest first' }),
    h('div.list.st-topics', list.map(({ t, m, seen, total, acc }) => {
      const weak = weakestLesson(lessons.filter(l => l.topic === t.id));
      return h('div.st-topic', { dataset: { topic: t.id } },
        h('a.st-topic__main', { href: `#/quiz?mode=topic&topic=${t.id}`, 'aria-label': `${t.short}: mastery ${pct(m)}, ${seen} of ${total} questions seen, ${acc === null ? 'no answers yet' : `accuracy ${pct(acc)}`}. Drill this topic.` },
          topicBadge(t.id, { size: 36 }),
          h('span.st-topic__body',
            h('span.st-topic__head', h('strong', t.short), h('span.tnum', `${pct(m)} mastery`)),
            progressBar(m, { tone: t.color, thin: true, label: `${t.short} mastery` }),
            h('span.st-topic__meta.tnum', `${seen}/${total} seen · ${acc === null ? 'no answers yet' : `${pct(acc)} correct`}`))),
        weak && h('a.st-topic__lesson', { href: `#/lesson/${weak.lesson.id}` },
          icon('road', { size: 16 }), h('span', h('em', weak.text), h('strong', weak.lesson.title)), icon('chevronRight', { size: 16 })));
    })),
  ];
}

// ---- 4. trick questions ---------------------------------------------------------------------

const level3 = x => (x >= 0.85 ? 'good' : x >= 0.6 ? 'mid' : 'bad');

function trapSection(traps, names) {
  const list = traps.filter(t => t.n > 0).sort((a, b) => a.accuracy - b.accuracy || b.n - a.n);
  return [
    sectionTitle('Trick questions', { sub: list.length ? 'Share correct per trick, weakest first' : null }),
    list.length
      ? h('div.list.st-traps', list.map(t => h('a.st-trap', { href: `#/traps?trap=${t.id}`, class: `is-${level3(t.accuracy)}` },
        h('span.st-trap__name', names.get(t.id) || t.name),
        h('span.st-trap__value.tnum', `${pct(t.accuracy)} · ${t.right}/${t.n}`),
        h('span.st-trap__track', { 'aria-hidden': 'true' }, h('span', { style: { width: `${t.accuracy * 100}%` } })))))
      : h('div.card.card--pad.st-none', 'No trick questions answered yet. ', h('a', { href: '#/traps' }, 'Open the Trap lab')),
  ];
}

// ---- 5. mock exams --------------------------------------------------------------------------

function examSection(exams, info) {
  const title = sectionTitle('Mock exams', { action: exams.length ? { label: 'New exam', href: '#/exam' } : null });
  if (!exams.length) {
    return [title, h('div.card.card--pad.st-none', `No mock exams yet. You need ${info.pass} of ${info.questions} to pass. `, h('a', { href: '#/exam' }, 'Take one'))];
  }
  const shown = exams.slice(-8);
  const line = info.pass / info.questions;
  const passed = exams.filter(e => e.pass).length;
  return [
    title,
    h('div.card.card--pad',
      h('div.st-chart', { role: 'img', 'aria-label': `${plural(exams.length, 'mock exam')}, ${passed} passed. Scores, oldest first: ${shown.map(e => `${e.correct} of ${e.total} ${e.pass ? 'pass' : 'fail'}`).join(', ')}.` },
        h('div.st-chart__plot', { style: { '--line': line } },
          shown.map(e => h('div.st-chart__col',
            h('div.st-chart__bar', { class: e.pass ? 'is-pass' : 'is-fail', style: { height: `${share(e.correct, e.total) * 100}%` } }),
            h('b.tnum', { style: { bottom: `${share(e.correct, e.total) * 100}%` } }, String(e.correct)))),
          h('div.st-chart__line')),
        h('div.st-chart__dates', shown.map(e => h('span', fmtDate(e.at, { day: 'numeric', month: 'short' }))))),
      h('p.st-key',
        h('span', h('i.st-key__pass'), 'pass'), h('span', h('i.st-key__fail'), 'fail'),
        h('span', h('i.st-key__line'), `pass line ${info.pass}/${info.questions} (${pct(line)})`))),
    h('div.list', [...exams].reverse().slice(0, 5).map(e => row({
      lead: h('span.st-mark', { class: e.pass ? 'is-pass' : 'is-fail' }, icon(e.pass ? 'check' : 'x', { size: 18 })),
      title: `${e.correct}/${e.total} · ${e.pass ? 'Pass' : 'Fail'}`,
      sub: [fmtDate(e.at), e.durationMs ? fmtDuration(e.durationMs) : null, `needed ${e.passMark}`].filter(Boolean).join(' · '),
    }))),
  ];
}

// ---- 6. memory ------------------------------------------------------------------------------

function boxCounts(items) {
  const boxes = [0, 0, 0, 0, 0, 0];
  const now = clock.now();
  const tonight = parseDay(shiftDay(dayKey(now), 1)).setHours(0, 0, 0, 0);
  const tomorrowNight = parseDay(shiftDay(dayKey(now), 2)).setHours(0, 0, 0, 0);
  let today = 0, tomorrow = 0, seen = 0;
  for (const id in items) {
    const it = items[id];
    if (!it.seen) continue;
    seen++;
    boxes[Math.max(1, Math.min(6, it.box)) - 1]++;
    if (it.due < tonight) today++;
    else if (it.due < tomorrowNight) tomorrow++;
  }
  return { boxes, seen, today, tomorrow };
}

function boxBar(label, c, total) {
  const fresh = Math.max(0, total - c.seen);
  return h('div.st-boxes',
    h('div.st-boxes__head', h('strong', label), h('span.tnum', `${c.seen} started${total ? ` · ${fresh} new` : ''}`)),
    h('div.st-boxes__bar', { role: 'img', 'aria-label': `${label} per box: ${c.boxes.map((n, i) => `box ${i + 1}: ${n}`).join(', ')}` },
      c.seen ? c.boxes.map((n, i) => n > 0 && h(`span.st-box.st-box--${i + 1}`, { style: { flexGrow: n } })) : null),
    h('div.st-boxes__counts', { 'aria-hidden': 'true' }, c.boxes.map((n, i) => h('span', h(`i.st-box.st-box--${i + 1}`), h('b.tnum', String(n))))),
    h('p.st-boxes__due', 'Due today ', h('b.tnum', String(c.today)), ' · tomorrow ', h('b.tnum', String(c.tomorrow))));
}

function memorySection({ questionTotal, cardTotal, signTotal }) {
  const q = boxCounts(store.get('q'));
  const c = boxCounts(store.get('cards'));
  const known = progress.signsKnown();
  return [
    sectionTitle('Memory', { sub: 'Box 1 is fresh or shaky. Box 6 sticks.' }),
    h('div.card.card--pad.st-memory',
      h('div.st-boxkey', { 'aria-hidden': 'true' }, [1, 2, 3, 4, 5, 6].map(i => h('span', `Box ${i}`))),
      boxBar('Questions', q, questionTotal),
      boxBar('Flashcards', c, cardTotal)),
    h('div.list', row({ icon: 'sign', tone: 'yellow', title: 'Signs known', href: '#/signgame',
      sub: progressBar(share(known, signTotal), { tone: 'yellow', thin: true, label: 'Signs known' }),
      end: h('span.tnum', signTotal ? `${known}/${signTotal}` : String(known)) })),
  ];
}

// ---- 7. activity ----------------------------------------------------------------------------

function activitySection() {
  const weekday = (new Date(clock.now()).getDay() + 6) % 7; // Monday = 0
  const days = progress.history(7 * 7 + weekday + 1);
  const goal = progress.settings().dailyGoal;
  const st = progress.streak();
  const lv = progress.level();
  const sum = progress.summary();
  const active = days.filter(d => d.active).length;
  const xpInView = days.reduce((a, d) => a + d.xp, 0);
  const heat = d => (!d.xp ? 0 : d.xp >= goal ? 3 : d.xp >= goal / 2 ? 2 : 1);
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const figure = (value, label) => h('div', h('strong.tnum', value), h('span', label));

  return [
    sectionTitle('Activity', { sub: 'XP per day, last 8 weeks' }),
    h('div.card.card--pad.st-activity',
      h('div.st-figures',
        figure(String(st.current), 'day streak'),
        figure(String(st.best), 'best streak'),
        figure(String(lv.xp), 'total XP')),
      h('div.st-heat', { role: 'img', 'aria-label': `Last 8 weeks: studied on ${plural(active, 'day')}, ${xpInView} XP in total. Daily goal ${goal} XP.` },
        h('span'), ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => h('span.st-heat__dow', d)),
        weeks.map(week => [
          h('span.st-heat__week', fmtDate(week[0].key, { day: 'numeric', month: 'short' })),
          week.map(d => h('span.st-heat__day.tnum', { class: [`h${heat(d)}`, d.today && 'is-today', d.frozen && 'is-frozen'] }, d.xp ? String(d.xp) : d.frozen ? '–' : '')),
        ])),
      h('p.st-key',
        h('span', h('i.st-key__h1'), 'some'), h('span', h('i.st-key__h2'), 'half goal'), h('span', h('i.st-key__h3'), `goal (${goal})`)),
      h('div.st-level',
        h('div.st-level__head', h('strong', `Level ${lv.number} · ${lv.title}`), h('span', lv.en)),
        progressBar(lv.progress, { tone: 'brand', label: 'Progress to the next level' }),
        h('p', lv.next ? `${lv.toNext} XP to ${lv.next}` : 'Top level reached.',
          sum.studyMs >= 60000 && h('span', `${fmtDuration(sum.studyMs)} on questions`)))),
  ];
}

// ---- 8. achievements and footer --------------------------------------------------------------

function achievementGrid(list) {
  const sorted = [...list].sort((a, b) => (b.unlocked ? 1 : 0) - (a.unlocked ? 1 : 0) || (a.unlocked && b.unlocked ? b.unlocked - a.unlocked : b.progress - a.progress));
  return h('ul.st-ach', sorted.map(a => h('li', { class: a.unlocked ? 'is-unlocked' : 'is-locked' },
    iconBadge(a.icon, { tone: a.unlocked ? 'brand' : 'neutral', size: 36 }),
    h('strong', a.title),
    h('span.st-ach__desc', a.desc),
    h('span.st-ach__state.tnum', a.unlocked ? fmtDate(a.unlocked, { day: 'numeric', month: 'short' }) : a.target > 1 ? `${a.value}/${a.target}` : 'Locked'))));
}

function footer() {
  return [
    h('div.list',
      row({ icon: 'bookmark', title: 'Glossary', sub: 'Dutch words on signs and in the exam', href: '#/glossary' }),
      row({ icon: 'trap', tone: 'red', title: 'Trap lab', sub: 'How trick questions work', href: '#/traps' }),
      row({ icon: 'settings', tone: 'neutral', title: 'Settings', sub: 'Exam date, goal, theme, backup', href: '#/settings' })),
    h('p.st-disclaimer', DISCLAIMER),
  ];
}

export default {
  title: 'Me',
  async render(root, params, ctx) {
    ctx.setActions(iconButton('settings', { label: 'Settings', href: '#/settings' }));
    root.append(skeleton({ height: 190 }), skeleton({ lines: 6 }));
    await loadCss('css/stats.css');
    const [lessons, cards, signs, trapInfo] = await Promise.all([data.allLessons(), data.allFlashcards(), data.signs(), data.traps(), progress.ready()]);
    if (!ctx.isActive()) return;

    const r = progress.readinessDetail();
    const exams = progress.exams();
    const traps = progress.trapStats();
    const names = new Map(trapInfo.map(t => [t.id, t.name]));
    const info = progress.examInfo();
    const achievements = progress.achievements();
    const unlocked = achievements.filter(a => a.unlocked).length;
    const fresh = !store.get('xp') && !exams.length;

    mount(root,
      readinessCard(r, exams),
      planSection(buildPlan({ r, lessons, traps, trapNames: names })),
      fresh ? [
        h('div.card.st-fresh', empty({ icon: 'gauge', title: 'Your progress shows up here', body: 'Topic scores, trick questions, memory and your streak appear after your first answers.' })),
        h('details.st-more', h('summary', `${achievements.length} achievements to unlock`), achievementGrid(achievements)),
      ] : [
        topicSection(lessons),
        trapSection(traps, names),
        examSection(exams, info),
        memorySection({ questionTotal: progress.summary().questionsTotal || 0, cardTotal: cards.length, signTotal: signs.length }),
        activitySection(),
        sectionTitle('Achievements', { sub: `${unlocked} of ${achievements.length} unlocked` }),
        achievementGrid(achievements),
      ],
      footer());
  },
};
