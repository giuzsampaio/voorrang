import { h, icon, logo, card, button, iconButton, iconBadge, topicBadge, row, sectionTitle, ring, progressBar,
  segmented, plural, fmtDate, haptic } from '../core/ui.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';
import { TOPICS, topicMeta } from '../core/topics.js';

const QUICK = [
  ['Quick 10', 'bolt', '#/quiz?mode=quick', 'brand'],
  ['Review due', 'refresh', '#/quiz?mode=due', 'blue'],
  ['Flashcards', 'cards', '#/cards', 'green'],
  ['Story', 'story', '#/story', 'yellow'],
  ['Mock exam', 'exam', '#/exam', 'blue'],
  ['Trap lab', 'trap', '#/traps', 'red'],
  ['Signs', 'sign', '#/signs', 'yellow'],
  ['Audio', 'audio', '#/audio', 'green'],
];
/** From this many due items on, reviewing comes before a new lesson. */
const DUE_FIRST = 15;

function greeting() {
  const hr = new Date().getHours();
  return hr < 5 ? 'Goedenacht' : hr < 12 ? 'Goedemorgen' : hr < 18 ? 'Goedemiddag' : 'Goedenavond';
}

function countdownText() {
  const c = progress.examCountdown();
  if (!c) return { big: 'Set your exam date', small: 'Get a countdown and a plan', href: '#/settings' };
  if (c.days > 1) return { big: `${c.days} days`, small: `to your exam · ${fmtDate(c.date)}`, href: '#/settings' };
  if (c.days === 1) return { big: 'Tomorrow', small: 'Exam day. Sleep well tonight.', href: '#/settings' };
  if (c.days === 0) return { big: 'Today', small: 'Exam day. Succes!', href: '#/settings' };
  return { big: 'Date passed', small: 'Set a new exam date', href: '#/settings' };
}

function nextAction() {
  const due = progress.dueCount();
  const next = progress.nextLesson();
  const review = { kicker: 'Time to review', title: `${plural(due.questions, 'question')} due`, sub: 'Repeat them now, before they fade.', href: '#/quiz?mode=due', icon: 'refresh' };
  if (due.questions >= DUE_FIRST) return review;
  if (next) {
    const meta = topicMeta(next.topic);
    const started = Object.keys(store.get('lessons')).length > 0;
    return { kicker: started ? 'Continue' : 'Start here', title: next.title, sub: `${meta.short}${next.minutes ? ` · ${next.minutes} min` : ''}`, href: `#/lesson/${next.id}`, icon: 'play' };
  }
  if (due.questions) return review;
  return { kicker: 'Keep sharp', title: 'Quick 10', sub: 'Ten mixed questions.', href: '#/quiz?mode=quick', icon: 'bolt' };
}

function hero() {
  const r = progress.readinessDetail();
  const c = countdownText();
  return h('section.plate.hero', { 'aria-label': 'Exam countdown and readiness' },
    h('div.hero__text',
      h('p.hero__hello', greeting()),
      h('a.hero__count', { href: c.href }, h('strong', c.big), h('span', c.small))),
    h('a.hero__ring', { href: '#/stats', 'aria-label': `Exam readiness ${r.score} out of 100: ${r.label}` },
      ring(r.score / 100, { size: 108, stroke: 10, tone: 'yellow' }, h('strong.hero__score', `${r.score}%`), h('span.hero__ready', 'ready')),
      h('span.hero__band', r.label)));
}

function goalCard() {
  const t = progress.today();
  const st = progress.streak();
  const lv = progress.level();
  return card({ class: 'goal' },
    h('div.goal__row',
      h('span.goal__flame', { class: st.doneToday ? 'is-on' : '' }, icon(st.current ? 'flameFill' : 'flame', { size: 26 }), h('strong', String(st.current))),
      h('div.goal__main',
        h('div.goal__label', h('strong', t.done ? 'Daily goal reached' : "Today's goal"), h('span.tnum', `${t.xp} / ${t.goal} XP`)),
        progressBar(t.progress, { tone: t.done ? 'green' : 'brand', label: "Today's XP goal" }))),
    h('p.goal__foot',
      st.current ? `${plural(st.current, 'day')} in a row${st.doneToday ? '' : ': study today to keep it'}` : 'Answer one question to start a streak',
      h('span', `Level ${lv.number} · ${lv.title}`)));
}

function dashboard(root) {
  const a = nextAction();
  const topics = TOPICS.map(t => {
    const m = progress.mastery(t.id);
    return row({
      lead: topicBadge(t.id, { size: 40 }), title: t.short, href: `#/learn?topic=${t.id}`, chevron: false,
      sub: progressBar(m, { tone: t.color, thin: true, label: `${t.short} mastery` }),
      end: h('span.tnum.pct', `${Math.round(m * 100)}%`),
    });
  });
  root.replaceChildren(
    hero(),
    h('a.next', { href: a.href },
      h('span.next__text', h('span.next__kicker', a.kicker), h('strong.next__title', a.title), h('span.next__sub', a.sub)),
      h('span.next__go', { 'aria-hidden': 'true' }, icon(a.icon, { size: 26 }))),
    goalCard(),
    h('nav.quick', { 'aria-label': 'Quick actions' }, QUICK.map(([label, ic, href, tone]) =>
      h('a.quick__item', { href }, iconBadge(ic, { tone, size: 48 }), h('span', label)))),
    sectionTitle('Topic mastery', { action: { label: 'Open path', href: '#/learn' } }),
    h('div.list.mastery', topics));
}

// ---- first run ------------------------------------------------------------------------------

function onboarding(root, ctx, done) {
  let step = 0;
  const settings = () => progress.settings();
  const date = h('input.input', { type: 'date', id: 'ob-date', value: settings().examDate || '', onChange: e => progress.setSetting('examDate', e.target.value) });
  const goals = segmented({ label: 'Daily goal', value: settings().dailyGoal, onChange: v => progress.setSetting('dailyGoal', v),
    options: [{ value: 30, label: '30 XP' }, { value: 60, label: '60 XP' }, { value: 100, label: '100 XP' }] });

  const point = (ic, title, text) => h('li.ob__point', iconBadge(ic, { tone: 'blue', size: 40 }), h('div', h('strong', title), h('span', text)));
  const steps = [
    () => [h('div.ob__art', logo(96)), h('h1.ob__title', 'Welcome to Voorrang'),
      h('p.ob__lead', '"Right of way": your road to passing the Dutch car theory exam in English.'),
      h('ul.ob__points',
        point('road', 'A path of short lessons', 'Built around what differs from other countries.'),
        point('trap', 'Trap training', 'Learn how trick questions are built.'),
        point('exam', 'Mock exams', '50 questions, 30 minutes, 44 to pass.'))],
    () => [h('h1.ob__title', 'Your plan'), h('p.ob__lead', 'Both can be changed later in Settings.'),
      h('div.field', h('label.field__label', { htmlFor: 'ob-date' }, 'When is your exam? (optional)'), date),
      h('div.field', h('span.field__label', 'Daily goal'), goals,
        h('p.ob__note', 'A first correct answer earns 10 XP, so 60 XP takes about 5 minutes.'))],
    () => [h('h1.ob__title', 'How it works'),
      h('ul.ob__points',
        point('learn', 'Learn', 'Read a lesson, then answer its questions.'),
        point('refresh', 'Review', 'Questions come back just before you forget them.'),
        point('download', 'Install it', 'In Chrome, open the menu and tap "Add to Home screen".'),
        point('offline', 'Works offline', 'Once installed, study anywhere, even in a tunnel.'))],
  ];

  const body = h('div.ob__body');
  const dots = h('div.ob__dots', { 'aria-hidden': 'true' }, steps.map(() => h('i')));
  const backBtn = button('Back', { variant: 'ghost', size: 'lg', onClick: () => go(step - 1), class: 'actionbar__aux' });
  const nextBtn = button('Next', { variant: 'primary', size: 'lg', onClick: () => (step === steps.length - 1 ? finish() : go(step + 1)) });
  function go(n) {
    step = Math.max(0, Math.min(steps.length - 1, n));
    body.replaceChildren(...steps[step]());
    [...dots.children].forEach((d, i) => d.classList.toggle('is-on', i === step));
    backBtn.hidden = step === 0;
    nextBtn.querySelector('.btn__label').textContent = step === steps.length - 1 ? "Let's drive" : 'Next';
    haptic('tap');
    window.scrollTo(0, 0);
  }
  function finish() { progress.setOnboarded(); done(); }
  root.replaceChildren(h('div.ob', dots, body), h('div.actionbar', backBtn, nextBtn));
  go(0);
}

export default {
  title: 'Voorrang',
  async render(root, params, ctx) {
    const showHome = () => {
      ctx.setFocus(false);
      const st = progress.streak();
      ctx.setTitle(h('span.brand', logo(30), h('span.brand__word', 'Voorrang')));
      ctx.setActions(
        h('a.status.status--streak', { href: '#/stats', class: st.current ? 'is-on' : '', 'aria-label': `Streak: ${plural(st.current, 'day')}` },
          icon(st.current ? 'flameFill' : 'flame', { size: 18 }), h('span', String(st.current))),
        iconButton('settings', { label: 'Settings', href: '#/settings' }));
      dashboard(root);
    };
    if (!store.get('profile.onboarded')) {
      ctx.setFocus(true);
      ctx.setTitle(h('span.brand', logo(30), h('span.brand__word', 'Voorrang')));
      onboarding(root, ctx, async () => {
        showHome();
        window.scrollTo(0, 0);
        await progress.ready();
        if (ctx.isActive()) dashboard(root);
      });
      return;
    }
    showHome();
    await progress.ready();
    if (ctx.isActive() && store.get('profile.onboarded')) dashboard(root);
  },
};
