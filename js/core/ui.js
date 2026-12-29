// UI kit: DOM helper, safe light-markdown, components, overlays and small delights.
// Styles live in css/components.css. Everything here is framework-free and returns real DOM nodes.

import { icon, logo, ICONS } from './icons.js';
import * as store from './store.js';
import * as data from './data.js';
import { SIGN_BASE } from './env.js';
import { topicMeta } from './topics.js';

export { icon, logo, ICONS };

const SVG_NS = 'http://www.w3.org/2000/svg';
const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected', 'tabIndex', 'htmlFor', 'type', 'href', 'src', 'alt',
  'id', 'title', 'name', 'min', 'max', 'step', 'placeholder', 'open', 'download', 'target', 'rel', 'colSpan', 'rowSpan', 'accept',
  'autocomplete', 'inputMode', 'required', 'readOnly', 'width', 'height', 'loading', 'decoding', 'draggable', 'lang']);

function append(el, kids) {
  for (const kid of kids) {
    if (kid == null || kid === false || kid === true) continue;
    if (Array.isArray(kid)) append(el, kid);
    else el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
}

function applyProps(el, props) {
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class' || k === 'className') {
      // strings may hold several names, also inside an array ('a b', ['x', 'a b', false])
      const list = [v].flat(Infinity).filter(Boolean).flatMap(c => String(c).split(/\s+/)).filter(Boolean);
      if (list.length) el.classList.add(...list);
    } else if (k === 'style') {
      if (typeof v === 'string') el.style.cssText = v;
      else for (const [p, val] of Object.entries(v)) { if (val != null) { if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val; } }
    } else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'html') el.innerHTML = v; // trusted markup only (icons); never content
    else if (k === 'text') el.textContent = v;
    else if (k === 'ref') v(el);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (PROPS.has(k) && !(el instanceof SVGElement)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
}

const isProps = p => p !== null && typeof p === 'object' && !(p instanceof Node) && !Array.isArray(p);

/**
 * Create an element. h('button.btn.btn--primary', { onClick }, 'Go')
 * tag: 'div', 'a.card', 'span#id.x'. props (optional): class, style (string|object), dataset, on<Event>,
 * aria-*, role, text, ref(el), and DOM properties. children: nodes, strings, numbers, arrays; null/false are skipped.
 */
export function h(tag, props, ...children) {
  const m = /^([a-z][a-z0-9-]*)?(?:#([\w-]+))?((?:\.[\w-]+)*)$/i.exec(tag) || [];
  const el = document.createElement(m[1] || 'div');
  if (m[2]) el.id = m[2];
  if (m[3]) el.classList.add(...m[3].split('.').filter(Boolean));
  if (isProps(props)) applyProps(el, props); else children.unshift(props);
  append(el, children);
  return el;
}

/** Same as h() for SVG elements: s('circle', { cx: 5, cy: 5, r: 2 }). */
export function s(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  if (isProps(props)) applyProps(el, props); else children.unshift(props);
  append(el, children);
  return el;
}

/** Replace the content of `root` with the given nodes. Returns root. */
export function mount(root, ...nodes) {
  const frag = document.createDocumentFragment();
  append(frag, nodes);
  root.replaceChildren(frag);
  return root;
}

// ---- light markdown (SPEC §3.2): **bold**, *italic*, "- " bullets, blank line = paragraph ------------

function inline(text) {
  const out = [];
  const re = /\*\*([^*]+(?:\*(?!\*)[^*]+)*)\*\*|\*([^*\n]+)\*/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
    const el = document.createElement(m[1] !== undefined ? 'strong' : 'em');
    if (m[1] !== undefined) append(el, inline(m[1])); else el.textContent = m[2];
    out.push(el);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(document.createTextNode(text.slice(last)));
  return out;
}

/** Inline markdown only (bold, italic) as an array of nodes. Text is never parsed as HTML. */
export function mdInline(text) {
  return inline(String(text == null ? '' : text));
}

/** Render light markdown to a DocumentFragment of <p> and <ul>. Everything is escaped. */
export function md(text) {
  const frag = document.createDocumentFragment();
  const blocks = String(text == null ? '' : text).replace(/\r/g, '').split(/\n{2,}/);
  for (const block of blocks) {
    let para = [], list = null;
    const flushPara = () => { if (para.length) { const p = document.createElement('p'); append(p, inline(para.join(' '))); frag.append(p); para = []; } };
    for (const raw of block.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      if (/^[-•]\s+/.test(line)) {
        flushPara();
        if (!list) { list = document.createElement('ul'); frag.append(list); }
        const li = document.createElement('li');
        append(li, inline(line.replace(/^[-•]\s+/, '')));
        list.append(li);
      } else { list = null; para.push(line); }
    }
    flushPara();
  }
  return frag;
}

/** A <div class="prose"> with rendered markdown. */
export function prose(text, cls = '') {
  return h('div.prose', { class: cls }, md(text));
}

// ---- formatting helpers ----------------------------------------------------------------------

export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const pct = x => `${Math.round((Number(x) || 0) * 100)}%`;

export function fmtDate(value, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', opts);
}

export function fmtDuration(ms) {
  const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  if (hh) return `${hh} h ${String(mm).padStart(2, '0')} min`;
  if (mm) return ss && mm < 10 ? `${mm} min ${ss} s` : `${mm} min`;
  return `${ss} s`;
}

/** mm:ss clock text. */
export function fmtClock(ms) {
  const sec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

// ---- preferences, haptics, sound ---------------------------------------------------------------

/** True when animation should be avoided (system setting or the app setting). */
export function reducedMotion() {
  if (store.get('settings.reducedMotion')) return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const HAPTICS = { tap: 8, select: 12, correct: [14, 40, 22], wrong: [40, 50, 40], success: [16, 50, 16, 50, 40] };

/** Short vibration: 'tap' | 'select' | 'correct' | 'wrong' | 'success'. Silent when switched off or unsupported. */
export function haptic(kind = 'tap') {
  if (!store.get('settings.haptics') || typeof navigator === 'undefined' || !navigator.vibrate) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // Chrome logs an error otherwise
  try { navigator.vibrate(HAPTICS[kind] || HAPTICS.tap); } catch { /* not allowed before a gesture */ }
}

let audioCtx = null;
const TONES = {
  tap: { notes: [540], dur: 0.04, gain: 0.03 },
  select: { notes: [620], dur: 0.05, gain: 0.035 },
  correct: { notes: [659, 988], dur: 0.11, gain: 0.06 },
  wrong: { notes: [233, 185], dur: 0.14, gain: 0.05, type: 'triangle' },
  xp: { notes: [988, 1319], dur: 0.07, gain: 0.04 },
  flip: { notes: [440], dur: 0.03, gain: 0.025 },
  complete: { notes: [523, 659, 784, 1047], dur: 0.12, gain: 0.06 },
  level: { notes: [523, 784, 1047, 1319, 1568], dur: 0.12, gain: 0.06 },
};

/** Tiny WebAudio blip: 'tap' | 'select' | 'correct' | 'wrong' | 'xp' | 'flip' | 'complete' | 'level'. */
export function sound(kind = 'tap') {
  if (!store.get('settings.sound')) return;
  const tone = TONES[kind];
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!tone || !Ctx) return;
  try {
    audioCtx = audioCtx || new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    let t = audioCtx.currentTime + 0.01;
    for (const freq of tone.notes) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = tone.type || 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(tone.gain, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + tone.dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + tone.dur + 0.02);
      t += tone.dur * 0.82;
    }
  } catch { /* audio is a nicety */ }
}

// ---- basic components ------------------------------------------------------------------------

/**
 * Button or link styled as a button.
 * opts: variant 'primary' | 'secondary' | 'ghost' | 'danger' | 'blue' (default 'secondary'), size 'sm' | 'md' | 'lg',
 * icon, iconEnd (icon names), block, href, onClick, disabled, class, label (aria-label), type.
 */
export function button(label, opts = {}) {
  const { variant = 'secondary', size = 'md', icon: lead, iconEnd, block, href, onClick, disabled, class: cls, label: aria, type = 'button', ...rest } = opts;
  const classes = ['btn', `btn--${variant}`, size !== 'md' && `btn--${size}`, block && 'btn--block', cls];
  const kids = [lead && icon(lead, { size: size === 'sm' ? 18 : 20 }), label != null && label !== '' && h('span.btn__label', label), iconEnd && icon(iconEnd, { size: size === 'sm' ? 18 : 20 })];
  return href
    ? h('a', { class: classes, href, onClick, 'aria-label': aria, ...rest }, kids)
    : h('button', { class: classes, type, onClick, disabled: !!disabled, 'aria-label': aria, ...rest }, kids);
}

/** Round icon-only button (44 px). `label` is required for screen readers. */
export function iconButton(name, { label, onClick, href, class: cls, size = 22, ...rest } = {}) {
  const kids = icon(name, { size });
  return href
    ? h('a.iconbtn', { class: cls, href, 'aria-label': label, title: label, onClick, ...rest }, kids)
    : h('button.iconbtn', { class: cls, type: 'button', 'aria-label': label, title: label, onClick, ...rest }, kids);
}

/** A surface. opts: tone 'plain' | 'sunken' | 'blue' | 'brand' | 'outline', pad (default true), href, onClick, class. */
export function card(opts, ...children) {
  if (!isProps(opts)) { children.unshift(opts); opts = {}; }
  const { tone = 'plain', pad = true, href, onClick, class: cls, ...rest } = opts;
  const tag = href ? 'a' : onClick ? 'button' : 'div';
  return h(tag, { class: ['card', `card--${tone}`, pad && 'card--pad', (href || onClick) && 'card--tap', cls], href, onClick, type: tag === 'button' ? 'button' : null, ...rest }, children);
}

/** Small pill. opts: icon, tone 'neutral' | 'blue' | 'brand' | 'green' | 'red' | 'yellow', href, onClick, active, class. */
export function chip(label, { icon: lead, tone = 'neutral', href, onClick, active, class: cls, ...rest } = {}) {
  const tag = href ? 'a' : onClick ? 'button' : 'span';
  return h(tag, { class: ['chip', `chip--${tone}`, active && 'is-active', (href || onClick) && 'chip--tap', cls], href, onClick, type: tag === 'button' ? 'button' : null, 'aria-pressed': onClick && active != null ? String(!!active) : null, ...rest },
    lead && icon(lead, { size: 16 }), h('span', label));
}

/** Coloured rounded tile with a topic's icon. */
export function topicBadge(topicId, { size = 40 } = {}) {
  const meta = topicMeta(topicId) || { color: 'var(--blue)', icon: 'info' };
  return h('span.tbadge', { style: { '--c': meta.color, width: `${size}px`, height: `${size}px` } }, icon(meta.icon, { size: Math.round(size * 0.55) }));
}

/** Tinted icon tile for lists and tiles. tone: 'blue' | 'brand' | 'red' | 'yellow' | 'green' | 'neutral' or a CSS colour. */
export function iconBadge(name, { tone = 'blue', size = 40 } = {}) {
  const named = ['blue', 'brand', 'red', 'yellow', 'green', 'neutral'].includes(tone);
  return h('span.ibadge', { class: named ? `ibadge--${tone}` : '', style: { width: `${size}px`, height: `${size}px`, ...(named ? {} : { '--c': tone }) } }, icon(name, { size: Math.round(size * 0.55) }));
}

/**
 * List row. opts: lead (node) or icon (+ tone), title, sub, end (node or text), chevron, href, onClick, class.
 * Wrap rows in h('div.list') to get dividers and a card frame.
 */
export function row({ lead, icon: iconName, tone = 'blue', title, sub, end, chevron, href, onClick, class: cls, ...rest } = {}) {
  const tag = href ? 'a' : onClick ? 'button' : 'div';
  return h(tag, { class: ['row', (href || onClick) && 'row--tap', cls], href, onClick, type: tag === 'button' ? 'button' : null, ...rest },
    lead || (iconName && iconBadge(iconName, { tone, size: 36 })),
    h('span.row__main', h('span.row__title', title), sub != null && sub !== '' && h('span.row__sub', sub)),
    end != null && h('span.row__end', end),
    (chevron || (chevron !== false && href)) && icon('chevronRight', { size: 18, class: 'row__chev' }));
}

/** Section heading with an optional action link on the right: sectionTitle('Topics', { action: { label, href } }). */
export function sectionTitle(text, { action, sub } = {}) {
  return h('div.sect', h('div', h('h2.sect__title', text), sub && h('p.sect__sub', sub)),
    action && h('a.sect__action', { href: action.href, onClick: action.onClick }, action.label));
}

/** Segmented control. options: [{ value, label, icon? }]. onChange(value). Returns the element; `.value` reads the choice. */
export function segmented({ options, value, onChange, label, class: cls } = {}) {
  let current = value;
  const el = h('div.seg', { class: cls, role: 'radiogroup', 'aria-label': label });
  const buttons = options.map(o => h('button.seg__opt', {
    type: 'button', role: 'radio', 'aria-checked': String(o.value === current), dataset: { value: String(o.value) },
    onClick: () => { if (current === o.value) return; current = o.value; sync(); haptic('select'); if (onChange) onChange(current); },
  }, o.icon && icon(o.icon, { size: 18 }), h('span', o.label)));
  function sync() { buttons.forEach((b, i) => b.setAttribute('aria-checked', String(options[i].value === current))); }
  el.addEventListener('keydown', e => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const i = Math.max(0, options.findIndex(o => o.value === current));
    const next = buttons[(i + dir + buttons.length) % buttons.length];
    next.focus(); next.click();
  });
  append(el, buttons);
  Object.defineProperty(el, 'value', { get: () => current, set: v => { current = v; sync(); } });
  return el;
}

/** On/off switch. Returns a <button role="switch">; `.checked` reads the state. */
export function toggle({ checked = false, onChange, label } = {}) {
  let on = !!checked;
  const el = h('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': label, onClick: () => { on = !on; el.setAttribute('aria-checked', String(on)); haptic('select'); if (onChange) onChange(on); } }, h('span.switch__knob'));
  Object.defineProperty(el, 'checked', { get: () => on, set: v => { on = !!v; el.setAttribute('aria-checked', String(on)); } });
  return el;
}

/** Progress bar, value 0–1. opts: tone 'brand' | 'blue' | 'green' | 'yellow' | CSS colour, label (aria), thin. `.set(v)` updates it. */
export function progressBar(value = 0, { tone = 'brand', label, thin, class: cls } = {}) {
  const named = ['brand', 'blue', 'green', 'yellow', 'red'].includes(tone);
  const fill = h('span.bar__fill');
  const el = h('div.bar', { class: [named && `bar--${tone}`, thin && 'bar--thin', cls], style: named ? null : { '--c': tone }, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': label }, fill);
  el.set = v => { const p = Math.max(0, Math.min(1, Number(v) || 0)); fill.style.width = `${p * 100}%`; el.setAttribute('aria-valuenow', Math.round(p * 100)); return el; };
  return el.set(value);
}

/**
 * SVG progress ring, value 0–1. opts: size, stroke, tone ('brand' | 'blue' | 'green' | 'yellow' | 'white' | CSS colour),
 * label (aria). Extra children are centred inside. `.set(v)` updates it.
 */
export function ring(value = 0, { size = 96, stroke = 10, tone = 'brand', label, class: cls } = {}, ...children) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const named = ['brand', 'blue', 'green', 'yellow', 'white', 'red'].includes(tone);
  const arc = s('circle', { class: 'ring__arc', cx: size / 2, cy: size / 2, r, 'stroke-width': stroke, 'stroke-dasharray': c, 'stroke-dashoffset': c, transform: `rotate(-90 ${size / 2} ${size / 2})` });
  const el = h('div.ring', { class: [named && `ring--${tone}`, cls], style: { width: `${size}px`, height: `${size}px`, ...(named ? {} : { '--c': tone }) }, role: 'img', 'aria-label': label },
    s('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, 'aria-hidden': 'true' },
      s('circle', { class: 'ring__track', cx: size / 2, cy: size / 2, r, 'stroke-width': stroke }), arc),
    h('div.ring__center', children));
  el.set = v => { const p = Math.max(0, Math.min(1, Number(v) || 0)); arc.setAttribute('stroke-dashoffset', String(c * (1 - p))); return el; };
  // start empty so the arc animates in on first paint
  if (reducedMotion()) el.set(value); else requestAnimationFrame(() => requestAnimationFrame(() => el.set(value)));
  return el;
}

/** Number tile: stat({ value: '82%', label: 'Accuracy', icon: 'target', tone: 'blue' }). */
export function stat({ value, label, icon: iconName, tone = 'blue', sub } = {}) {
  return h('div.stat', iconName && iconBadge(iconName, { tone, size: 32 }), h('div.stat__value', value), h('div.stat__label', label), sub && h('div.stat__sub', sub));
}

/** Row of three (or `of`) stars with `n` filled. */
export function stars(n = 0, { of = 3, size = 18, class: cls } = {}) {
  return h('span.stars', { class: cls, role: 'img', 'aria-label': `${n} of ${of} stars` },
    Array.from({ length: of }, (_, i) => icon(i < n ? 'starFill' : 'star', { size, class: i < n ? 'is-on' : '' })));
}

/** Callout box. tone: 'info' | 'rule' | 'trap' | 'tip' | 'good' | 'bad'. */
export function callout({ tone = 'info', icon: iconName, title, body, class: cls } = {}, ...children) {
  const defaultIcon = { info: 'info', rule: 'bookmark', trap: 'trap', tip: 'bulb', good: 'check', bad: 'x' }[tone] || 'info';
  return h('div.callout', { class: [`callout--${tone}`, cls] },
    h('span.callout__icon', icon(iconName || defaultIcon, { size: 20 })),
    h('div.callout__body', title && h('div.callout__title', title), typeof body === 'string' ? prose(body) : body, children));
}

/** Friendly placeholder for "nothing here". action: { label, href | onClick, variant }. */
export function empty({ icon: iconName = 'info', title, body, action } = {}) {
  return h('div.empty', h('span.empty__icon', icon(iconName, { size: 28 })), title && h('h2.empty__title', title), body && h('p.empty__body', body),
    action && button(action.label, { variant: action.variant || 'primary', href: action.href, onClick: action.onClick }));
}

/** Loading placeholder: skeleton({ lines: 3 }) or skeleton({ height: 120 }). */
export function skeleton({ lines = 0, height = 0, class: cls } = {}) {
  if (height) return h('div.skel', { class: cls, style: { height: `${height}px` }, 'aria-hidden': 'true' });
  return h('div.skel-lines', { class: cls, 'aria-hidden': 'true' }, Array.from({ length: lines || 3 }, (_, i) => h('div.skel.skel--line', { style: { width: `${[92, 100, 68, 84][i % 4]}%` } })));
}

/**
 * Top app bar for views that draw their own (view.bar === false). opts: title, sub, back (href | function | true),
 * close (use an X instead of an arrow), actions (nodes), center (node shown instead of the title).
 */
export function appBar({ title, sub, back, close, actions, center, class: cls } = {}) {
  const onBack = typeof back === 'function' ? back : null;
  const backBtn = back && iconButton(close ? 'close' : 'back', {
    label: close ? 'Close' : 'Back', class: 'appbar__back',
    href: typeof back === 'string' ? back : null,
    onClick: typeof back === 'string' ? null : (onBack || (() => history.back())),
  });
  return h('header.appbar', { class: cls },
    h('div.appbar__side', backBtn),
    center ? h('div.appbar__center', center) : h('div.appbar__titles', h('h1.appbar__title', title), sub && h('div.appbar__sub', sub)),
    h('div.appbar__side.appbar__side--end', actions));
}

// ---- signs and scenes --------------------------------------------------------------------------

/**
 * A road sign image by code. Uses the sign's `file` from the sign data; when the image is missing a
 * neutral tile with the code is shown instead. opts: size (px, default 72), alt.
 */
export function signImg(code, { size = 72, alt, class: cls } = {}) {
  const box = h('span.sign', { class: cls, style: { '--size': `${size}px` }, dataset: { code } });
  const fallback = () => {
    box.classList.add('sign--missing');
    box.replaceChildren(h('span.sign__code', code));
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', alt || `Sign ${code}`);
  };
  const show = info => {
    const img = h('img.sign__img', { alt: alt || (info && info.name ? `${info.name} (sign ${code})` : `Sign ${code}`), draggable: false, decoding: 'async', onError: fallback });
    img.src = info && typeof info.file === 'string' ? info.file : `${SIGN_BASE}${encodeURIComponent(code)}.svg`;
    box.replaceChildren(img);
  };
  const known = data.signSync(code);
  if (known) show(known); else data.sign(code).then(show, () => show(null));
  return box;
}

/** Sign with its code and (when known) its name underneath. opts: size, name (default true), href. */
export function signCard(code, { size = 84, name = true, href } = {}) {
  const label = h('span.signcard__name');
  const el = h(href ? 'a.signcard' : 'div.signcard', { href }, signImg(code, { size }), h('span.signcard__code', code), name && label);
  if (name) data.sign(code).then(info => { if (info && info.name) label.textContent = info.name; else label.remove(); });
  return el;
}

let sceneLib;
/** The junction renderer (js/lib/scene.js), or null when it is missing or broken. Loaded once. */
export function sceneModule() {
  if (sceneLib === undefined) {
    sceneLib = import('../lib/scene.js')
      .then(m => (typeof m.renderScene === 'function' ? m : null))
      .catch(e => { console.warn('[ui] scene renderer not available; showing descriptions instead.', e && e.message); return null; });
  }
  return sceneLib;
}

/**
 * A scene diagram (SPEC §3.6) in a figure. Falls back to the scene's `alt` text when the renderer is unavailable.
 * opts: interactive, onActorTap(id), caption (markdown).
 * The returned element has `.ready`: a Promise of a controller
 *   { svg, setState(id, state), setBadge(id, text), play(ids) → Promise, reset() }  or null in fallback mode.
 */
export function sceneFigure(spec, { interactive = false, onActorTap, caption, class: cls } = {}) {
  const stage = h('div.scene__stage', skeleton({ height: 220 }));
  const el = h('figure.scene', { class: cls }, stage, caption && h('figcaption.scene__caption', md(caption)));
  const fallback = () => {
    el.classList.add('scene--fallback');
    stage.replaceChildren(h('div.scene__alt', icon('junction', { size: 22 }), h('p', (spec && spec.alt) || 'Traffic situation (no description available).')));
    return null;
  };
  el.ready = sceneModule().then(lib => {
    if (!lib || !spec) return fallback();
    try {
      const svg = lib.renderScene(spec, { interactive, onActorTap, signBase: SIGN_BASE });
      if (!(svg instanceof Element)) return fallback();
      svg.classList.add('scene__svg');
      if (!svg.getAttribute('role')) svg.setAttribute('role', 'img');
      if (!svg.getAttribute('aria-label') && spec.alt) svg.setAttribute('aria-label', spec.alt);
      stage.replaceChildren(svg);
      const safe = (fn, ...args) => { try { return typeof fn === 'function' ? fn(...args) : undefined; } catch (e) { console.warn('[ui] scene call failed', e); return undefined; } };
      return {
        svg,
        setState: (id, state = '') => safe(lib.setActorState, svg, id, state),
        setBadge: (id, text = '') => safe(lib.setActorBadge, svg, id, text),
        play: ids => Promise.resolve(safe(lib.playSequence, svg, ids)).catch(() => {}),
        reset: () => safe(lib.resetScene, svg),
      };
    } catch (e) {
      console.warn('[ui] scene could not be drawn', e);
      return fallback();
    }
  });
  return el;
}

// ---- overlays: dialog, sheet, toast ------------------------------------------------------------

/** Open overlays, newest last. The router closes the top one when the user presses Back. */
export const overlays = [];

/** Close the top overlay, if any. Returns true when one was closed. */
export function closeTopOverlay() {
  const top = overlays[overlays.length - 1];
  if (!top) return false;
  top.close(null);
  return true;
}

function openOverlay(el, { dismissable = true } = {}) {
  let done;
  const closed = new Promise(res => { done = res; });
  let finished = false;
  const entry = { close };
  function close(value = null) {
    if (finished) return;
    finished = true;
    const i = overlays.indexOf(entry);
    if (i >= 0) overlays.splice(i, 1);
    el.classList.add('is-closing');
    const end = () => { try { el.close(); } catch { /* already closed */ } el.remove(); done(value); };
    if (reducedMotion()) end(); else setTimeout(end, 170);
  }
  el.addEventListener('cancel', e => { e.preventDefault(); if (dismissable) close(null); });
  el.addEventListener('click', e => { if (e.target === el && dismissable) close(null); });
  document.body.append(el);
  try { el.showModal(); } catch { el.setAttribute('open', ''); }
  overlays.push(entry);
  return { el, close, closed };
}

/**
 * Modal dialog (use instead of alert/confirm). Resolves with the chosen action's `value`, or null when dismissed.
 * opts: title, body (text or node), icon, tone ('blue' | 'brand' | 'red' | 'green' | 'yellow'),
 * actions [{ label, value, variant }], dismissable (default true).
 */
export function dialog({ title, body, icon: iconName, tone = 'blue', actions = [{ label: 'OK', value: true, variant: 'primary' }], dismissable = true, class: cls } = {}) {
  const el = h('dialog.dialog', { class: cls, 'aria-label': title });
  const o = openOverlay(el, { dismissable });
  el.append(h('div.dialog__box',
    iconName && iconBadge(iconName, { tone, size: 52 }),
    title && h('h2.dialog__title', title),
    body && (typeof body === 'string' ? h('p.dialog__body', body) : h('div.dialog__body', body)),
    h('div.dialog__actions', actions.map(a => button(a.label, { variant: a.variant || 'secondary', block: true, size: 'lg', onClick: () => o.close(a.value) })))));
  const first = el.querySelector('.btn--primary, .btn');
  if (first) first.focus({ preventScroll: true });
  return o.closed;
}

/** Yes/no question. Resolves true or false. opts: title, body, ok, cancel, danger, icon. */
export function confirm({ title, body, ok = 'OK', cancel = 'Cancel', danger = false, icon: iconName } = {}) {
  return dialog({
    title, body, icon: iconName || (danger ? 'trap' : null), tone: danger ? 'red' : 'blue',
    actions: [{ label: ok, value: true, variant: danger ? 'danger' : 'primary' }, { label: cancel, value: false, variant: 'ghost' }],
  }).then(v => v === true);
}

/**
 * Bottom sheet. opts: title, content (node or nodes), actions (nodes), dismissable.
 * Returns { el, close(value), closed: Promise<value> }.
 */
export function sheet({ title, content, actions, dismissable = true, class: cls } = {}) {
  const el = h('dialog.sheet', { class: cls, 'aria-label': title });
  const o = openOverlay(el, { dismissable });
  el.append(h('div.sheet__box',
    h('div.sheet__grab', { 'aria-hidden': 'true' }),
    h('div.sheet__head', title && h('h2.sheet__title', title), dismissable && iconButton('close', { label: 'Close', onClick: () => o.close(null) })),
    h('div.sheet__content', content),
    actions && h('div.sheet__actions', actions)));
  return o;
}

function toastHost() {
  return document.getElementById('toasts') || document.body.appendChild(h('div#toasts.toasts', { role: 'status', 'aria-live': 'polite' }));
}

/** Brief message above the bottom bar. opts: icon, tone ('neutral' | 'good' | 'bad' | 'brand'), ms, action { label, onClick }, title. */
export function toast(message, { icon: iconName, tone = 'neutral', ms = 2800, action, title } = {}) {
  const el = h('div.toast', { class: `toast--${tone}` },
    iconName && h('span.toast__icon', icon(iconName, { size: 20 })),
    h('div.toast__text', title && h('strong', title), h('span', message)),
    action && h('button.toast__action', { type: 'button', onClick: () => { action.onClick(); dismiss(); } }, action.label));
  let gone = false;
  function dismiss() { if (gone) return; gone = true; el.classList.add('is-leaving'); setTimeout(() => el.remove(), reducedMotion() ? 0 : 200); }
  toastHost().append(el);
  setTimeout(dismiss, ms);
  return dismiss;
}

// ---- delights --------------------------------------------------------------------------------

const CONFETTI_COLORS = ['#F26B21', '#F7B500', '#0B4EA2', '#D0271D', '#FFFFFF', '#2FA35A'];

/** A short burst of confetti (skipped when motion is reduced). */
export function confetti({ count = 110, duration = 2200 } = {}) {
  if (reducedMotion() || typeof document === 'undefined') return;
  const canvas = h('canvas.confetti', { 'aria-hidden': 'true' });
  document.body.append(canvas);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.width = innerWidth * dpr, H = canvas.height = innerHeight * dpr;
  const ctx = canvas.getContext('2d');
  const parts = Array.from({ length: count }, (_, i) => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.32,
    vx: (Math.random() - 0.5) * 16 * dpr, vy: (-Math.random() * 15 - 5) * dpr,
    w: (6 + Math.random() * 6) * dpr, hgt: (8 + Math.random() * 8) * dpr,
    rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length], round: i % 5 === 0,
  }));
  const start = performance.now();
  (function frame(t) {
    const k = (t - start) / duration;
    if (k >= 1) { canvas.remove(); return; }
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
    for (const p of parts) {
      p.vy += 0.42 * dpr; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, 6.28); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.hgt / 2, p.w, p.hgt * Math.abs(Math.cos(p.rot * 1.7)) + 1);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  })(start);
}

/** Floating "+10 XP" chip. opts: at (an element to rise from; default: just under the top bar). */
export function xpBurst(amount, { at } = {}) {
  if (!(amount > 0) || typeof document === 'undefined') return;
  const el = h('div.xpburst', { 'aria-hidden': 'true' }, icon('boltFill', { size: 16 }), `+${amount} XP`);
  const rect = at && at.getBoundingClientRect ? at.getBoundingClientRect() : null;
  if (rect && rect.width) { el.style.left = `${rect.left + rect.width / 2}px`; el.style.top = `${rect.top}px`; el.classList.add('xpburst--at'); }
  document.body.append(el);
  setTimeout(() => el.remove(), reducedMotion() ? 900 : 1300);
}

/**
 * Show what a progress call earned: celebrate(progress.recordAnswer(…)).
 * XP chip, a level-up dialog with confetti, and a toast per new achievement. opts: at (element for the XP chip), quiet (no XP chip).
 */
export function celebrate(result, { at, quiet = false } = {}) {
  if (!result) return;
  if (result.xp > 0 && !quiet) xpBurst(result.xp, { at });
  (result.achievements || []).forEach((a, i) => {
    setTimeout(() => { toast(a.desc, { title: a.title, icon: a.icon || 'trophy', tone: 'brand', ms: 4200 }); sound('xp'); }, 500 + i * 900);
  });
  if (result.levelUp) {
    setTimeout(() => {
      confetti(); sound('level'); haptic('success');
      dialog({
        icon: 'trophy', tone: 'brand', title: `Level ${result.levelUp.number}: ${result.levelUp.title}`,
        body: `You are now a ${result.levelUp.title} (${result.levelUp.en.toLowerCase()}). Keep going.`,
        actions: [{ label: 'Continue', value: true, variant: 'primary' }],
      });
    }, 700);
  }
}

// ---- misc ------------------------------------------------------------------------------------

const cssJobs = new Map();
/** Load a stylesheet once (path relative to index.html, e.g. 'css/practice.css'). Resolves when it is applied. */
export function loadCss(path) {
  if (cssJobs.has(path)) return cssJobs.get(path);
  const job = new Promise(resolve => {
    const link = h('link', { rel: 'stylesheet', href: path });
    link.addEventListener('load', () => resolve(true));
    link.addEventListener('error', () => { console.warn(`[ui] stylesheet ${path} failed to load`); resolve(false); });
    document.head.append(link);
  });
  cssJobs.set(path, job);
  return job;
}

/** Dutch speech for "hear it" buttons. speak.available() is true only when the device has a Dutch voice. */
export const speak = Object.assign(function speak(text, lang = 'nl-NL') {
  if (typeof speechSynthesis === 'undefined') return false;
  const voice = speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  if (!voice) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice; u.lang = voice.lang; u.rate = 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}, {
  available(lang = 'nl') {
    return typeof speechSynthesis !== 'undefined' && speechSynthesis.getVoices().some(v => v.lang && v.lang.toLowerCase().startsWith(lang));
  },
  /** Calls fn(available) now and again when the voice list arrives (it loads late on Android). */
  watch(fn, lang = 'nl') {
    if (typeof speechSynthesis === 'undefined') { fn(false); return () => {}; }
    const run = () => fn(speak.available(lang));
    run();
    speechSynthesis.addEventListener('voiceschanged', run);
    return () => speechSynthesis.removeEventListener('voiceschanged', run);
  },
});

/** Swipe detection for paged views: onSwipe(el, { left(), right() }). Returns a cleanup function. */
export function onSwipe(el, { left, right, threshold = 56 } = {}) {
  let x0 = 0, y0 = 0, tracking = false;
  const start = e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; tracking = e.touches.length === 1; };
  const end = e => {
    if (!tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    if (dx < 0 && left) left(); else if (dx > 0 && right) right();
  };
  el.addEventListener('touchstart', start, { passive: true });
  el.addEventListener('touchend', end, { passive: true });
  return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchend', end); };
}
