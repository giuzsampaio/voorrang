// Sign library: searchable grid with filters, and the sign detail sheet (also used by the games and flashcards).
import { h, mount, icon, button, chip, callout, empty, skeleton, sheet, signImg, speak, loadCss, plural, haptic } from '../core/ui.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';

export const SERIES = {
  A: 'Speed', B: 'Priority', C: 'Closed roads', D: 'Mandatory direction', E: 'Parking and stopping',
  F: 'Other bans and orders', G: 'Road types', H: 'Built-up area', J: 'Warnings', K: 'Direction signs',
  L: 'Information', OB: 'Sub-plates',
};
export const seriesLabel = s => (SERIES[s] ? `${s} · ${SERIES[s]}` : s);

/** A sign image; wide artwork gets a 3:2 box so it stays large without being stretched. */
export function pic(code, size, alt) {
  const box = signImg(code, { size, alt, class: 'sg-pic' });
  box.addEventListener('load', e => {
    const img = e.target;
    box.classList.toggle('sg-wide', img.naturalWidth > img.naturalHeight * 1.2);
  }, true);
  return box;
}

/** Never practised in a game, or got wrong and not yet right twice in a row. */
export const toLearn = sign => {
  const st = progress.signStats(sign.code);
  return !st.seen || (st.wrong > 0 && !st.known);
};

/** Bottom sheet with everything about one sign; previous / next walk through `list`. */
export function openSignSheet(code, list = [], { onClose } = {}) {
  let at = list.findIndex(s => s.code === code);
  const body = h('div.sg-detail');
  const prev = button('Previous', { icon: 'chevronLeft', onClick: () => go(at - 1) });
  const next = button('Next', { iconEnd: 'chevronRight', onClick: () => go(at + 1) });
  const pos = h('span.sg-detail__pos.tnum');
  const nav = at >= 0 && list.length > 1 ? h('div.sg-detail__nav', prev, pos, next) : null;
  let stopWatch = () => {};
  const ref = sheet({ title: 'Sign', content: body, actions: nav, class: 'sg-sheet' });
  const title = ref.el.querySelector('.sheet__title');

  async function show(c) {
    const s = await data.sign(c);
    if (!s) { mount(body, h('p', 'This sign is not available.')); return; }
    stopWatch();
    progress.signSeen(s.code);
    title.textContent = seriesLabel(s.series);
    ref.el.setAttribute('aria-label', s.name);
    const hear = button('Hear it', { icon: 'volume', size: 'sm', class: 'sg-hear', onClick: () => speak(s.nl) });
    stopWatch = speak.watch(ok => { hear.hidden = !ok; });
    const alikes = (await Promise.all((s.confusedWith || []).map(data.sign))).filter(Boolean);
    mount(body,
      h('div.sg-detail__hero', pic(s.code, 148)),
      h('div.sg-detail__head', h('span.signcard__code', s.code), s.exam === 3 && h('span.chip.chip--brand', icon('starFill', { size: 14 }), h('span', 'Exam favourite')),
        h('h3', s.name)),
      h('p.sg-detail__meaning', s.meaning),
      s.nl && h('div.sg-nl', h('div', h('span.sg-nl__tag', 'In Dutch'), h('p', { lang: 'nl' }, s.nl)), hear),
      s.tip && callout({ tone: 'tip', title: 'Exam tip', body: h('p', s.tip) }),
      alikes.length > 0 && h('div.sg-alikes', h('h4', 'Look-alikes'), alikes.map(o => h('div.sg-pair',
        h('div.sg-pair__side.is-this', pic(s.code, 68), h('strong', s.name), h('span.sg-pair__code', `${s.code} · this sign`)),
        h('span.sg-pair__vs', 'vs'),
        h('button.sg-pair__side', { type: 'button', 'aria-label': `Open ${o.name}, sign ${o.code}`, onClick: () => { at = list.findIndex(x => x.code === o.code); show(o.code); } },
          pic(o.code, 68), h('strong', o.name), h('span.sg-pair__code', o.code))))));
    body.scrollTop = 0;
    if (nav) {
      pos.textContent = at >= 0 ? `${at + 1} / ${list.length}` : 'look-alike';
      prev.disabled = at === 0;
      next.disabled = at === list.length - 1;
    }
  }
  function go(i) {
    // after jumping to a look-alike outside the list, previous / next return to the list
    const target = i < 0 ? 0 : Math.min(list.length - 1, i);
    at = target;
    haptic('tap');
    show(list[at].code);
  }
  ref.el.addEventListener('keydown', e => {
    if (!nav) return;
    if (e.key === 'ArrowLeft' && at > 0) go(at - 1);
    else if (e.key === 'ArrowRight' && at < list.length - 1) go(at + 1);
  });
  ref.closed.then(() => { stopWatch(); if (onClose) onClose(); });
  show(code);
  return ref;
}

export default {
  title: 'Signs',
  async render(root, params, ctx) {
    await loadCss('css/cards.css');
    if (!ctx.isActive()) return;
    mount(root, skeleton({ height: 52 }), skeleton({ lines: 6 }));
    const [signs] = await Promise.all([data.signs(), progress.ready()]);
    if (!ctx.isActive()) return;
    if (!signs.length) {
      mount(root, empty({ icon: 'sign', title: 'No signs yet', body: 'The sign library is not available yet.', action: { label: 'Back to practice', href: '#/practice' } }));
      return;
    }

    const series = Object.keys(SERIES).filter(k => signs.some(s => s.series === k));
    const filters = [
      { id: 'all', label: 'All', test: () => true },
      { id: 'fav', label: 'Exam favourites', test: s => s.exam === 3, icon: 'starFill' },
      { id: 'learn', label: 'To learn', test: toLearn, icon: 'target' },
      ...series.map(k => ({ id: k, label: seriesLabel(k), test: s => s.series === k })),
    ];
    let active = filters.find(f => f.id === (params.series || store.get('view.signs.filter', 'all'))) || filters[0];
    let list = [];

    const search = h('input.input.sg-search__input', { type: 'search', placeholder: 'Search name, code or Dutch', 'aria-label': 'Search signs', autocomplete: 'off', onInput: () => draw() });
    const chips = h('div.sg-chips', { role: 'group', 'aria-label': 'Filter signs' });
    const count = h('p.sg-count', { 'aria-live': 'polite' });
    const grid = h('div.sg-grid');

    function drawChips() {
      mount(chips, filters.map(f => chip(f.label, { icon: f.icon, active: f === active, onClick: () => {
        active = f; store.set('view.signs.filter', f.id); haptic('select'); drawChips(); draw();
      } })));
      const on = chips.querySelector('.is-active');
      if (on) chips.scrollLeft = on.offsetLeft - chips.offsetLeft - 16;
    }
    function draw() {
      const q = search.value.trim().toLowerCase();
      list = signs.filter(s => active.test(s) && (!q || `${s.code} ${s.name} ${s.meaning} ${s.nl}`.toLowerCase().includes(q)));
      count.textContent = plural(list.length, 'sign');
      if (!list.length) {
        mount(grid, empty({ icon: active.id === 'learn' && !q ? 'trophy' : 'search', title: active.id === 'learn' && !q ? 'Nothing left to learn' : 'No sign found', body: q ? 'Try another word or clear the filter.' : 'Pick another filter.' }));
        return;
      }
      mount(grid, list.map(s => h('button.sg-tile', { type: 'button', dataset: { code: s.code }, onClick: () => open(s.code) },
        pic(s.code, 68, ''), h('span.sg-tile__name', s.name), h('span.signcard__code', s.code))));
    }
    function open(code) {
      openSignSheet(code, list, { onClose: () => { if (ctx.isActive() && active.id === 'learn') draw(); } });
    }

    mount(root,
      h('a.sg-play', { href: '#/signgame' }, icon('play', { size: 20 }), h('span', 'Practise with the sign games'), icon('chevronRight', { size: 18 })),
      h('div.sg-search', search), chips, count, grid);
    drawChips();
    draw();
    const wanted = params.code || params.id;
    if (wanted && signs.some(s => s.code === wanted)) open(wanted);
  },
};
