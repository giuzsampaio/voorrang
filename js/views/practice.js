// Practice hub: every way to practise, with live counts.

import { h, mount, icon, iconBadge, topicBadge, row, sheet, sectionTitle, progressBar, skeleton, empty, plural,
  fmtDate, loadCss } from '../core/ui.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';
import { TOPICS, topicMeta } from '../core/topics.js';
import { isScene, isSign, reviewPool, trapName, loadTrapNames } from './quiz.js';

const count = (n, tone = '') => h('span.count.tnum', { class: n && tone ? `count--${tone}` : '' }, String(n));

/** A row that is greyed out when there is nothing behind it. */
function way({ icon: ic, tone, title, sub, n, countTone, href, onClick }) {
  const off = n === 0;
  return row({
    icon: ic, tone, title, sub, end: n == null ? null : count(n, countTone),
    href: off ? null : href, onClick: off ? null : onClick, chevron: !off,
    class: off ? 'is-off' : '', 'aria-disabled': off ? 'true' : null,
  });
}

function topicSheet(all) {
  sheet({
    title: 'Topic drill',
    content: h('div.list', TOPICS.map(t => {
      const n = all.filter(q => q.topic === t.id).length;
      const m = progress.mastery(t.id);
      return row({
        lead: topicBadge(t.id, { size: 40 }), title: t.short,
        sub: n ? h('span.drillsub', progressBar(m, { tone: t.color, thin: true, label: `${t.short} mastery` }), h('span.tnum', `${Math.round(m * 100)}%`)) : 'Coming soon',
        end: n ? count(n) : null, href: n ? `#/quiz?mode=topic&topic=${t.id}` : null, chevron: false, class: n ? '' : 'is-off',
      });
    })),
  });
}

function trapSheet(all) {
  sheet({
    title: 'Trap drill',
    content: [h('p.sheet__lead', 'Choose a trick. Your accuracy is shown per pattern.'), h('div.list', progress.trapStats().map(t => {
      const n = all.filter(q => q.trap === t.id).length;
      const acc = t.accuracy == null ? null : Math.round(t.accuracy * 100);
      return row({
        title: trapName(t.id),
        sub: `${plural(n, 'question')}${t.n ? ` · ${t.n} answered` : ''}`,
        end: acc == null ? h('span.acc', 'New') : h('span.acc.tnum', { class: acc >= 85 ? 'acc--good' : acc >= 60 ? 'acc--mid' : 'acc--bad' }, `${acc}%`),
        href: n ? `#/quiz?mode=trap&trap=${t.id}` : null, chevron: false, class: n ? '' : 'is-off',
      });
    }))],
  });
}

function mistakeSheet(list) {
  const start = `#/quiz?mode=mistakes`;
  sheet({
    title: 'Mistakes notebook',
    content: list.length ? [
      h('p.sheet__lead', 'A question leaves the notebook after two right answers in a row.'),
      h('div.list.reviewlist', list.map(q => row({
        title: q.prompt,
        sub: `${(topicMeta(q.topic) || { short: q.topic }).short} · wrong ${plural(progress.questionStats(q.id).wrong, 'time')}`,
        href: `#/quiz?mode=ids&ids=${q.id}`,
      }))),
    ] : empty({ icon: 'check', title: 'No open mistakes', body: 'Questions you get wrong are collected here.' }),
    actions: list.length ? h('a.btn.btn--primary.btn--lg.btn--block', { href: start },
      icon('play', { size: 20 }), h('span.btn__label', list.length > 20 ? 'Practise 20 of them' : 'Practise them')) : null,
  });
}

function examCard() {
  const r = progress.readinessDetail();
  const last = progress.exams().slice(-1)[0];
  const running = store.get('view.exam.run');
  const info = progress.examInfo();
  return h('a.plate.examcard', { href: '#/exam' },
    h('span.examcard__icon', icon('exam', { size: 28 })),
    h('span.examcard__text',
      h('strong', running ? 'Resume your exam' : 'Mock exam'),
      h('span', running ? 'The clock is running.'
        : last ? `Last: ${last.correct}/${last.total}, ${last.pass ? 'passed' : 'not passed'} · ${fmtDate(last.at)}`
          : `${info.questions} questions, ${info.minutes} minutes, ${info.pass} to pass.`),
      h('span.examcard__ready', `Readiness ${r.score}% · ${r.label}`)),
    icon('chevronRight', { size: 22 }));
}

export default {
  title: 'Practice',
  async render(root, params, ctx) {
    root.append(skeleton({ height: 100 }), skeleton({ lines: 6 }));
    await loadCss('css/practice.css');
    const [all] = await Promise.all([data.allQuestions(), progress.ready(), loadTrapNames()]);
    if (!ctx.isActive()) return;

    const review = reviewPool(all);
    const mistakes = progress.mistakes(all);
    const due = progress.dueQuestions(all).length;
    const n = f => all.filter(f).length;
    const tile = (label, ic, href, tone) => h('a.quick__item', { href }, iconBadge(ic, { tone, size: 48 }), h('span', label));

    mount(root,
      h(all.length ? 'a.next' : 'div.next', { href: all.length ? '#/quiz?mode=quick' : null },
        h('span.next__text', h('span.next__kicker', 'Mixed practice'), h('strong.next__title', 'Quick 10'),
          h('span.next__sub', all.length ? `Due, weak and new, from ${all.length} questions` : 'Questions are on their way.')),
        h('span.next__go', { 'aria-hidden': 'true' }, icon('bolt', { size: 26 }))),
      h('div.list',
        way({ icon: 'refresh', tone: 'blue', title: 'Smart review', sub: review.length ? `${due} due, plus your weak ones` : 'Nothing due or weak', n: review.length, countTone: 'blue', href: '#/quiz?mode=due' }),
        way({ icon: 'undo', tone: 'red', title: 'Mistakes notebook', sub: 'Questions you still get wrong', n: mistakes.length, countTone: 'red', onClick: () => mistakeSheet(mistakes) })),
      sectionTitle('Drills'),
      h('div.list',
        way({ icon: 'map', tone: 'blue', title: 'Topic drill', sub: 'One topic at a time', n: all.length, onClick: () => topicSheet(all) }),
        way({ icon: 'trap', tone: 'red', title: 'Trap drill', sub: '16 kinds of trick question', n: n(q => q.trap), onClick: () => trapSheet(all) }),
        way({ icon: 'gauge', tone: 'yellow', title: 'Number drill', sub: 'Speeds, distances and limits', n: n(q => q.type === 'number'), href: '#/quiz?mode=number' }),
        way({ icon: 'junction', tone: 'green', title: 'Diagram drill', sub: 'Who goes first?', n: n(isScene), href: '#/quiz?mode=scene' }),
        way({ icon: 'sign', tone: 'yellow', title: 'Sign questions', sub: 'Signs in exam situations', n: n(isSign), href: '#/quiz?mode=sign' })),
      sectionTitle('Test yourself'),
      examCard(),
      sectionTitle('More tools'),
      h('nav.quick.quick--three', { 'aria-label': 'More tools' },
        tile('Flashcards', 'cards', '#/cards', 'green'),
        tile('Sign trainer', 'sign', '#/signgame', 'yellow'),
        tile('Trap lab', 'trap', '#/traps', 'red')));
  },
};
