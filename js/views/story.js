// Story campaign "The Appeltaart Bet": route overview → scene reader → debrief.
import { h, mount, icon, button, chip, mdInline, signImg, sceneFigure, progressBar, empty, skeleton, loadCss,
  haptic, sound, confetti, celebrate, reducedMotion } from '../core/ui.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';
import { TOPICS, topicMeta } from '../core/topics.js';

const key = topic => `view.story.${topic}`;

/** Stable shuffle, so a resumed scene keeps its option order; `run` changes it on a replay. */
function order(n, seedText) {
  let x = 2166136261;
  for (const c of seedText) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0;
  const out = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((x / 4294967296) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const scoreOf = (chapter, picks) => chapter.scenes.reduce((a, sc) => {
  if (!sc.choice) return a;
  const i = picks[sc.id];
  return { score: a.score + (sc.choice.options[i]?.correct ? 1 : 0), total: a.total + 1 };
}, { score: 0, total: 0 });

// ---- overview ---------------------------------------------------------------------------------

async function overview(root, ctx) {
  const [chapters] = await Promise.all([Promise.all(TOPICS.map(t => data.story(t.id))), progress.ready()]);
  if (!ctx.isActive()) return;
  let next = null;
  const stops = TOPICS.map((t, i) => {
    const ch = chapters[i];
    const done = progress.storyState(t.id);
    const saved = store.get(key(t.id));
    const going = !!saved && !saved.finished && (saved.scene > 0 || Object.keys(saved.picks || {}).length > 0);
    const perfect = done && done.best === done.total;
    const status = !ch ? chip('Coming soon', { icon: 'clock' })
      : going ? chip(`In progress · ${saved.scene + 1}/${ch.scenes.length}`, { tone: 'brand', icon: 'play' })
      : done ? chip(`Best ${done.best}/${done.total}`, { tone: perfect ? 'green' : 'blue', icon: perfect ? 'starFill' : 'check' })
      : chip('New', { tone: 'yellow' });
    if (ch && !next && (going || !done)) next = { topic: t.id, chapter: i + 1, going, title: ch.title };
    return h('li.stop', { class: [done && 'is-done', !ch && 'is-off'], style: { '--c': t.color } },
      h('span.stop__dot', { 'aria-hidden': 'true' }, done ? icon('check', { size: 18, stroke: 3 }) : String(i + 1)),
      h(ch ? 'a.stop__card' : 'div.stop__card', { href: ch ? `#/story?topic=${t.id}` : null, dataset: { topic: t.id } },
        h('span.stop__place', `Chapter ${i + 1} · ${ch?.location || t.location}`),
        h('strong.stop__title', ch?.title || t.short),
        h('span.stop__teaser', ch?.teaser || 'Annie is still planning this stop.'),
        h('span.stop__status', status)));
  });
  const finished = TOPICS.filter(t => progress.storyState(t.id)).length;
  mount(root,
    h('section.plate.premise',
      h('p.premise__kicker', 'A road trip in eight chapters'),
      h('h2', 'The Appeltaart Bet'),
      h('p', 'You have driven for years, but you are new to the Netherlands. Your neighbour Annie de Wit, a retired examiner, bets you a home-made appeltaart that someone who already drives will fail the Dutch theory exam.'),
      h('p', 'Then she starts her orange 1974 DAF, Truus, and tells you to get in.'),
      h('div.premise__bar', progressBar(finished / TOPICS.length, { tone: 'yellow', label: 'Chapters finished' }), h('span.tnum', `${finished}/${TOPICS.length}`))),
    next && button(next.going ? `Continue chapter ${next.chapter}` : `Start chapter ${next.chapter}`,
      { variant: 'primary', size: 'lg', block: true, iconEnd: 'arrowRight', href: `#/story?topic=${next.topic}` }),
    h('ol.route', { 'aria-label': 'Chapters' }, stops));
}

// ---- reader -----------------------------------------------------------------------------------

async function reader(root, ctx, topic) {
  const meta = topicMeta(topic);
  const [chapter] = await Promise.all([meta ? data.story(topic) : null, progress.ready()]);
  if (!ctx.isActive()) return;
  if (!chapter || !chapter.scenes.length) {
    mount(root, empty({ icon: 'story', title: 'Chapter not written yet', body: 'Annie is still planning this stop. Try another chapter.', action: { label: 'All chapters', href: '#/story' } }));
    return;
  }
  const scenes = chapter.scenes;
  const number = TOPICS.findIndex(t => t.id === topic) + 1;
  ctx.setTitle(`Chapter ${number}`, chapter.location || meta.location);
  root.style.setProperty('--c', meta.color);

  const saved = store.get(key(topic));
  let state = saved ? { scene: saved.scene || 0, picks: { ...saved.picks }, run: saved.run || 0, finished: !!saved.finished }
    : { scene: 0, picks: {}, run: 0, finished: false };
  state.scene = Math.max(0, Math.min(scenes.length - 1, state.scene));
  const save = () => store.set(key(topic), { ...state, picks: { ...state.picks } });

  const dots = h('ol.dots', { 'aria-hidden': 'true' }, scenes.map(() => h('li')));
  const where = h('span.vh', { 'aria-live': 'polite' });
  const stage = h('div.story__stage');
  const actions = h('div.actionbar');
  mount(root, dots, where, stage, actions);

  const paintDots = () => [...dots.children].forEach((d, i) => {
    const sc = scenes[i];
    const pick = state.picks[sc.id];
    d.className = [i === state.scene && !state.finished && 'is-now', pick != null && (sc.choice.options[pick]?.correct ? 'is-good' : 'is-bad'),
      (i < state.scene || state.finished) && 'is-past'].filter(Boolean).join(' ');
  });

  function media(m) {
    if (!m) return null;
    if (m.scene) return { el: h('div.q__media.q__media--scene', sceneFigure(m.scene)), reveal() {} };
    const codes = m.sign ? [m.sign] : m.signs || [];
    if (!codes.length) return null;
    const names = codes.map(() => h('figcaption', { hidden: true }));
    const el = h('div.story__signs', codes.map((c, i) => h('figure', signImg(c, { size: codes.length > 3 ? 72 : codes.length > 1 ? 88 : 128 }), names[i])));
    // names would give the answer away, so they appear only after the choice
    return { el, reveal: () => codes.forEach((c, i) => data.sign(c).then(info => { if (info?.name) { names[i].textContent = info.name; names[i].hidden = false; } })) };
  }

  function show(n, { focus = false } = {}) {
    state.scene = n;
    state.finished = false;
    save();
    paintDots();
    where.textContent = `Scene ${n + 1} of ${scenes.length}`;
    const sc = scenes[n];
    const pic = media(sc.media);
    const last = n === scenes.length - 1;
    const after = h('div.story__after', { 'aria-live': 'polite' });
    const cont = button(last ? 'Finish chapter' : 'Continue', { variant: 'primary', size: 'lg', iconEnd: 'arrowRight', class: 'story__next',
      onClick: () => { haptic('tap'); if (last) finish(true); else show(n + 1, { focus: true }); } });
    let choice = null;

    if (sc.choice) {
      const opts = sc.choice.options;
      const buttons = order(opts.length, `${sc.id}:${state.run}`).map((i, pos) => h('button.opt', { type: 'button', dataset: { i }, onClick: () => pick(i) },
        h('span.opt__key', { 'aria-hidden': 'true' }, String.fromCharCode(65 + pos)),
        h('span.opt__label', mdInline(opts[i].text)), h('span.opt__mark', { 'aria-hidden': 'true' })));
      choice = h('section.story__choice', h('h2', mdInline(sc.choice.prompt)), h('div.opts', buttons));

      const reveal = picked => {
        const ok = !!opts[picked]?.correct;
        buttons.forEach(b => {
          const i = Number(b.dataset.i);
          const right = !!opts[i].correct;
          b.disabled = true;
          b.classList.toggle('is-selected', i === picked);
          b.classList.toggle('is-right', right);
          b.classList.toggle('is-wrong', i === picked && !right);
          b.querySelector('.opt__mark').replaceChildren(right ? icon('check', { size: 18, stroke: 2.8 }) : i === picked ? icon('x', { size: 18, stroke: 2.8 }) : '');
          if (right || i === picked) b.setAttribute('aria-label', `${opts[i].text}: ${right ? 'correct choice' : 'your choice, wrong'}`);
        });
        const right = opts.find(o => o.correct);
        mount(after,
          h('div.outcome', { class: ok ? 'outcome--good' : 'outcome--bad' },
            h('strong.outcome__head', icon(ok ? 'check' : 'x', { size: 18, stroke: 3 }), ok ? 'Right call' : 'Not this time'),
            h('p', mdInline(opts[picked].outcome))),
          !ok && right && h('div.outcome.outcome--good',
            h('strong.outcome__head', icon('check', { size: 18, stroke: 3 }), 'With the right choice'),
            h('p', mdInline(right.outcome))));
        pic?.reveal();
        cont.disabled = false;
        actions.hidden = false;
      };
      function pick(i) {
        if (state.picks[sc.id] != null) return;
        state.picks[sc.id] = i;
        save();
        const ok = !!opts[i].correct;
        haptic(ok ? 'correct' : 'wrong');
        sound(ok ? 'correct' : 'wrong');
        reveal(i);
        paintDots();
        after.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
      }
      cont.disabled = true;
      if (state.picks[sc.id] != null && opts[state.picks[sc.id]]) reveal(state.picks[sc.id]);
      else delete state.picks[sc.id];
    }

    const page = h('article.story__page', { tabIndex: -1 },
      n === 0 && h('header.story__head', h('h1', chapter.title)),
      pic?.el,
      h('div.story__text', (sc.narration || []).map(p => h('p', mdInline(p)))),
      choice, after);
    mount(stage, page);
    mount(actions,
      n > 0 ? button('', { icon: 'chevronLeft', label: 'Previous scene', size: 'lg', class: 'actionbar__aux', onClick: () => show(n - 1, { focus: true }) }) : null,
      cont);
    actions.className = 'actionbar';
    actions.hidden = !!sc.choice && state.picks[sc.id] == null && n === 0;
    window.scrollTo(0, 0);
    if (focus) page.focus({ preventScroll: true });
  }

  async function finish(fresh) {
    const { score, total } = scoreOf(chapter, state.picks);
    let res = null;
    if (fresh && !state.finished) res = progress.storyDone(topic, { score, total });
    state.finished = true;
    save();
    paintDots();
    const [lessonSet, ...rest] = await Promise.all([data.lessons(topic), ...TOPICS.slice(number).map(t => data.story(t.id))]);
    if (!ctx.isActive()) return;
    const upcoming = rest.find(Boolean);
    const lesson = lessonSet.lessons[0];
    const best = progress.storyState(topic);
    where.textContent = `Chapter finished. ${score} of ${total} right.`;
    mount(stage, h('section.result.story__page',
      h('span.story__badge', icon(score === total ? 'trophy' : 'flag', { size: 34 })),
      h('h1', score === total ? 'A flawless drive' : score >= total * 0.7 ? 'Annie is impressed' : 'Annie reaches for the pie'),
      h('p.result__sub', chapter.title),
      h('div.result__stats',
        h('div.stat', h('div.stat__value', `${score}/${total}`), h('div.stat__label', 'Right first time')),
        res ? h('div.stat', h('div.stat__value', `+${res.xp}`), h('div.stat__label', 'XP earned'))
          : h('div.stat', h('div.stat__value', `${best?.best ?? score}/${total}`), h('div.stat__label', 'Your best'))),
      h('div.blk.blk--mnemonic.story__take',
        h('p.blk__tag', icon('flag', { size: 16 }), h('span', 'Take this with you')),
        h('ul', (chapter.debrief || []).map(d => h('li', mdInline(d))))),
      h('div.story__links',
        button('Quiz this topic', { variant: 'primary', size: 'lg', block: true, icon: 'quiz', href: `#/quiz?mode=topic&topic=${topic}` }),
        lesson && button('Read the first lesson', { size: 'lg', block: true, icon: 'learn', href: `#/lesson/${lesson.id}` }),
        upcoming && button(`Next: chapter ${TOPICS.findIndex(t => t.id === upcoming.topic) + 1}`, { variant: 'blue', size: 'lg', block: true, iconEnd: 'arrowRight', class: 'story__chapternext',
          onClick: () => ctx.navigate(`#/story?topic=${upcoming.topic}`, { replace: true }) }),
        h('div.actionbar__row',
          button('Read again', { variant: 'ghost', icon: 'refresh', onClick: () => { state = { scene: 0, picks: {}, run: state.run + 1, finished: false }; actions.hidden = false; show(0, { focus: true }); } }),
          button('All chapters', { variant: 'ghost', icon: 'map', href: '#/story' })))));
    actions.hidden = true;
    window.scrollTo(0, 0);
    if (res) {
      celebrate(res, { quiet: true });
      sound('complete');
      if (score === total) { confetti(); haptic('success'); }
    }
  }

  if (state.finished) finish(false); else show(state.scene);
}

export default {
  title: p => (p.topic ? 'Story' : 'Story mode'),
  async render(root, params, ctx) {
    root.append(skeleton({ height: 140 }), skeleton({ lines: 6 }));
    await loadCss('css/story.css');
    if (!ctx.isActive()) return;
    if (params.topic) { ctx.setFocus(true); await reader(root, ctx, params.topic); }
    else await overview(root, ctx);
  },
};
