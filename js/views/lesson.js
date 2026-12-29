// Paged lesson reader → lesson quiz → result.
import { h, icon, appBar, iconButton, button, progressBar, prose, md, mdInline, signCard, sceneFigure, stars, empty,
  skeleton, speak, onSwipe, confetti, sound, haptic, celebrate, toast, plural } from '../core/ui.js';
import { mountQuestion } from '../core/question.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import { TRAPS, topicMeta } from '../core/topics.js';

// ---- blocks -----------------------------------------------------------------------------------

const tag = (name, text) => h('p.blk__tag', icon(name, { size: 16 }), h('span', text));

function dutch(block, ctx) {
  const rows = (block.terms || []).map(t => {
    const hear = iconButton('volume', { label: `Hear "${t.nl}"`, class: 'term__hear', onClick: () => {
      if (!speak(t.nl)) toast('No Dutch voice found on this device.', { icon: 'volume' });
    } });
    ctx.onCleanup(speak.watch(ok => { hear.hidden = !ok; }));
    return h('li.term', h('div', h('strong.term__nl', { lang: 'nl' }, t.nl), h('span.term__en', t.en)), hear);
  });
  return h('div.blk.blk--dutch', tag('globe', 'Dutch words'), h('ul', rows));
}

function renderBlock(b, ctx) {
  switch (b.type) {
    case 'text': return h('div.blk.blk--text', prose(b.md));
    case 'rule': return h('div.blk.blk--rule',
      h('div.blk__plate', tag('bookmark', 'The rule'), b.title && b.title !== 'The rule' && h('h3', b.title)),
      h('div.blk__inner', prose(b.md), b.ref && h('p.blk__ref', b.ref)));
    case 'trap': {
      const t = TRAPS.find(x => x.id === b.trap);
      return h('div.blk.blk--trap', tag('trap', t ? `Trap: ${t.name}` : 'Exam trap'), b.title && h('h3', b.title), prose(b.md));
    }
    case 'mnemonic': return h('div.blk.blk--mnemonic', tag('bulb', 'Memory hook'), prose(b.md));
    case 'sign': return h('div.blk.blk--sign',
      h('div.blk__signs', (b.codes || []).map(c => signCard(c, { size: (b.codes || []).length > 2 ? 80 : 112 }))),
      b.md && prose(b.md));
    case 'scene': return h('div.blk.blk--scene', b.scene && sceneFigure(b.scene), b.md && prose(b.md));
    case 'table': return h('div.blk.blk--table', b.title && h('h3', b.title), h('div.blk__scroll', h('table',
      b.headers && h('thead', h('tr', b.headers.map(x => h('th', { scope: 'col' }, mdInline(x))))),
      h('tbody', (b.rows || []).map(r => h('tr', r.map(x => h('td', mdInline(x)))))))));
    case 'dutch': return dutch(b, ctx);
    case 'abroad': return h('div.blk.blk--abroad', tag('globe', 'Different from home?'), prose(b.md));
    default: return b.md ? h('div.blk', md(b.md)) : null;
  }
}

/** One block per page; two neighbouring short ones share a page. */
function paginate(blocks) {
  const size = b => (b.type === 'scene' || b.type === 'table' || b.type === 'dutch' || b.type === 'sign' ? 999 : String(b.md || '').length + (b.title ? 40 : 0));
  const pages = [];
  for (const b of blocks) {
    const last = pages[pages.length - 1];
    if (last && last.length === 1 && size(last[0]) + size(b) <= 420) last.push(b);
    else pages.push([b]);
  }
  return pages;
}

// ---- the view ---------------------------------------------------------------------------------

export default {
  title: 'Lesson',
  bar: false,
  async render(root, params, ctx) {
    root.append(skeleton({ height: 56 }), skeleton({ lines: 5 }));
    const lesson = await data.lesson(params.id);
    if (!ctx.isActive()) return;
    if (!lesson) {
      ctx.setFocus(false);
      root.replaceChildren(appBar({ title: 'Lesson', back: '#/learn' }),
        empty({ icon: 'learn', title: 'Lesson not found', body: 'This lesson is not available yet.', action: { label: 'Back to the path', href: '#/learn' } }));
      return;
    }
    const meta = topicMeta(lesson.topic);
    const [questions] = await Promise.all([data.questionsById(lesson.quiz), progress.ready()]);
    if (!ctx.isActive()) return;

    const pages = paginate(lesson.blocks);
    const steps = pages.length + questions.length;
    let page = 0, qi = 0, score = 0, earned = 0, phase = 'read', question = null;

    const bar = progressBar(0, { tone: 'brand', label: 'Lesson progress' });
    const count = h('span.lesson__count.tnum');
    const head = appBar({ close: true, back: () => ctx.back(), center: bar, actions: count, class: 'lesson__bar' });
    const stage = h('div.lesson__stage');
    const actions = h('div.actionbar');
    root.replaceChildren(head, stage, actions);
    root.style.setProperty('--c', meta.color);

    const setProgress = n => { bar.set(steps ? n / steps : 1); count.textContent = `${Math.min(n + 1, steps)}/${steps}`; };
    const swap = (...nodes) => {
      question?.destroy(); question = null;
      const inner = h('div.lesson__page', nodes);
      stage.replaceChildren(inner);
      window.scrollTo(0, 0);
      return inner;
    };

    function showPage(n) {
      phase = 'read';
      page = Math.max(0, Math.min(pages.length - 1, n));
      setProgress(page);
      swap(
        page === 0 && h('header.lesson__head',
          h('p.lesson__kicker', `${meta.short} · lesson ${lesson.index + 1} of ${lesson.count}`),
          h('h1', lesson.title),
          lesson.summary && h('p.lesson__summary', lesson.summary)),
        (pages[page] || []).map(b => renderBlock(b, ctx)));
      const last = page === pages.length - 1;
      actions.hidden = false;
      actions.replaceChildren(
        page > 0 ? button('', { icon: 'chevronLeft', label: 'Previous page', size: 'lg', class: 'actionbar__aux', onClick: () => showPage(page - 1) }) : '',
        button(last ? (questions.length ? `Quiz me: ${plural(questions.length, 'question')}` : 'Finish lesson') : 'Next',
          { variant: 'primary', size: 'lg', iconEnd: 'arrowRight', onClick: next }));
    }

    function next() {
      haptic('tap');
      if (page < pages.length - 1) showPage(page + 1);
      else if (questions.length) showQuestion(0);
      else finish();
    }

    function showQuestion(n) {
      phase = 'quiz';
      qi = n;
      setProgress(pages.length + qi);
      actions.hidden = true;
      const box = swap();
      question = mountQuestion(box, questions[qi], {
        mode: 'learn',
        nextLabel: qi === questions.length - 1 ? 'See result' : 'Next question',
        onAnswer: ({ correct, ms }) => {
          if (correct) score += 1;
          const res = progress.recordAnswer({ question: questions[qi], correct, mode: 'lesson', ms });
          earned += res.xp;
          bar.set((pages.length + qi + 1) / steps);
          celebrate(res);
        },
        onNext: () => (qi < questions.length - 1 ? showQuestion(qi + 1) : finish()),
      });
    }

    async function finish() {
      phase = 'done';
      const res = progress.lessonDone(lesson.id, { score, total: questions.length });
      earned += res.xp;
      bar.set(1);
      count.textContent = '';
      celebrate(res, { quiet: true });
      if (res.stars === 3) { confetti(); haptic('success'); }
      sound('complete');
      const upcoming = lesson.next
        ? (await data.lesson(lesson.next))
        : progress.nextLesson();
      if (!ctx.isActive()) return;
      const headline = !questions.length ? 'Lesson done' : res.stars === 3 ? 'Uitstekend!' : res.stars === 2 ? 'Good work' : res.stars === 1 ? 'Getting there' : 'Worth another go';
      swap(h('section.result',
        h('div.result__stars', stars(res.stars, { size: 56 })),
        h('h1', headline),
        h('p.result__sub', lesson.title),
        h('div.result__stats',
          questions.length ? h('div.stat', h('div.stat__value', `${score}/${questions.length}`), h('div.stat__label', 'Correct')) : null,
          h('div.stat', h('div.stat__value', `+${earned}`), h('div.stat__label', 'XP earned')),
          h('div.stat', h('div.stat__value', String(progress.streak().current)), h('div.stat__label', 'Day streak'))),
        lesson.summary && h('div.blk.blk--mnemonic', tag('flag', 'Take this with you'), h('p', lesson.summary))));
      const primary = upcoming
        ? button('Next lesson', { variant: 'primary', size: 'lg', block: true, iconEnd: 'arrowRight', onClick: () => ctx.navigate(`#/lesson/${upcoming.id}`, { replace: true }) })
        : button('Back to the path', { variant: 'primary', size: 'lg', block: true, href: '#/learn' });
      actions.hidden = false;
      actions.classList.add('actionbar--stack');
      actions.replaceChildren(primary, h('div.actionbar__row',
        button('Again', { icon: 'refresh', onClick: () => ctx.navigate(`#/lesson/${lesson.id}`, { replace: true }) }),
        upcoming ? button('The path', { icon: 'road', onClick: () => ctx.navigate(`#/learn?topic=${lesson.topic === 'strategy' ? 'strategy' : lesson.topic}`, { replace: true }) }) : ''));
    }

    ctx.onCleanup(onSwipe(stage, {
      left: () => { if (phase === 'read' && page < pages.length - 1) showPage(page + 1); },
      right: () => { if (phase === 'read' && page > 0) showPage(page - 1); },
    }));
    const onKey = e => {
      if (phase !== 'read' || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight' && page < pages.length - 1) showPage(page + 1);
      else if (e.key === 'ArrowLeft' && page > 0) showPage(page - 1);
    };
    document.addEventListener('keydown', onKey);
    ctx.onCleanup(() => { document.removeEventListener('keydown', onKey); question?.destroy(); });

    if (pages.length) showPage(0); else if (questions.length) showQuestion(0); else finish();
  },
};
