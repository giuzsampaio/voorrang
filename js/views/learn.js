import { h, s, icon, topicBadge, chip, stars, progressBar, skeleton, plural } from '../core/ui.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import { TOPICS, STRATEGY } from '../core/topics.js';

const ROW = 92;                         // px per lesson on the road
const LANE = [12, 22, 30, 22];          // node centre in % of the width, repeating

/** The winding road behind the lesson nodes (x in %, y in px; strokes do not scale). */
function road(n, offset) {
  const x = i => LANE[(i + offset) % LANE.length];
  let d = `M ${x(0)} 0 L ${x(0)} ${ROW / 2}`;
  for (let i = 1; i < n; i++) {
    const y0 = (i - 1) * ROW + ROW / 2, y1 = i * ROW + ROW / 2;
    d += ` C ${x(i - 1)} ${y0 + ROW / 2}, ${x(i)} ${y1 - ROW / 2}, ${x(i)} ${y1}`;
  }
  d += ` L ${x(n - 1)} ${n * ROW}`;
  const line = cls => s('path', { d, class: cls, 'vector-effect': 'non-scaling-stroke' });
  return s('svg', { class: 'road__svg', viewBox: `0 0 100 ${n * ROW}`, preserveAspectRatio: 'none', width: '100%', height: n * ROW, 'aria-hidden': 'true' },
    line('road__edge'), line('road__tarmac'), line('road__stripe'));
}

function node(lesson, i, offset, nextId) {
  const st = progress.lessonState(lesson.id);
  const isNext = lesson.id === nextId;
  const x = LANE[(i + offset) % LANE.length];
  return h('li.road__row', { style: { '--x': `${x}%` } },
    h('a.node', { href: `#/lesson/${lesson.id}`, class: st ? 'is-done' : isNext ? 'is-next' : '', dataset: { lesson: lesson.id } },
      h('span.node__dot', { 'aria-hidden': 'true' }, st ? icon('check', { size: 24, stroke: 3 }) : isNext ? icon('play', { size: 22 }) : String(i + 1)),
      h('span.node__text',
        isNext && h('span.node__flag', 'Next up'),
        h('span.node__title', lesson.title),
        h('span.node__meta', st ? stars(st.stars, { size: 15 }) : null, lesson.minutes ? `${lesson.minutes} min` : null))));
}

function unit(meta, set, offset, nextId) {
  const isStrategy = meta.id === 'strategy';
  const done = set.lessons.filter(l => progress.lessonState(l.id)).length;
  const m = progress.mastery(meta.id);
  return h('section.unit', { id: `unit-${meta.id}`, style: { '--c': meta.color }, 'aria-label': meta.title },
    h('header.unit__head',
      h('div.unit__top',
        topicBadge(meta.id, { size: 48 }),
        h('div.unit__titles',
          h('p.unit__place', isStrategy ? 'Final stop' : `Stop ${meta.order} · ${meta.location}`),
          h('h2.unit__title', meta.title))),
      !isStrategy && h('div.unit__progress', progressBar(m, { tone: meta.color, thin: true, label: `${meta.short} mastery` }),
        h('span.tnum', `${Math.round(m * 100)}%`)),
      !isStrategy && h('div.unit__links',
        chip('Story', { icon: 'story', href: `#/story?topic=${meta.id}` }),
        chip('Quiz', { icon: 'quiz', href: `#/quiz?mode=topic&topic=${meta.id}` }),
        chip('Cards', { icon: 'cards', href: `#/cards?topic=${meta.id}` }))),
    set.lessons.length
      ? h('div.road', road(set.lessons.length, offset), h('ol.road__list', set.lessons.map((l, i) => node(l, i, offset, nextId))))
      : h('p.unit__soon', icon('clock', { size: 18 }), h('span', 'Lessons for this stop are on their way.')),
    done > 0 && done === set.lessons.length && h('p.unit__done', icon('flag', { size: 18 }), h('span', `All ${plural(done, 'lesson')} done`)));
}

export default {
  title: 'Learn',
  async render(root, params, ctx) {
    root.append(skeleton({ height: 140 }), skeleton({ lines: 4 }));
    const metas = [...TOPICS, STRATEGY];
    const [sets] = await Promise.all([Promise.all(metas.map(m => data.lessons(m.id))), progress.ready()]);
    if (!ctx.isActive()) return;
    const next = progress.nextLesson();
    let offset = 0;
    const units = metas.map((m, i) => {
      const el = unit(m, sets[i], offset, next && next.id);
      offset += sets[i].lessons.length;
      return el;
    });
    root.replaceChildren(
      next
        ? h('a.upnext', { href: `#/lesson/${next.id}` }, icon('pin', { size: 20 }),
          h('span.upnext__text', h('small', 'Next on your route'), h('strong', next.title)), icon('arrowRight', { size: 20 }))
        : '',
      ...units);
    if (params.topic) {
      const target = root.querySelector(`#unit-${CSS.escape(params.topic)}`);
      if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }
  },
};
