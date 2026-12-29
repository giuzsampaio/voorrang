// Sign games: Name it, Find it, Look-alike duel and Blitz. Every answer feeds progress.recordSign().
import { h, mount, icon, button, iconBadge, progressBar, stat, row, empty, skeleton, loadCss, sectionTitle,
  celebrate, confetti, sound, haptic, reducedMotion, plural } from '../core/ui.js';
import * as data from '../core/data.js';
import * as progress from '../core/progress.js';
import * as store from '../core/store.js';
import { pic, openSignSheet, toLearn } from './signs.js';

const ROUNDS = 10;
const BLITZ_MS = 60000;
const MODES = {
  name:  { title: 'Name it', sub: 'See the sign, pick its name.', icon: 'sign', tone: 'blue' },
  find:  { title: 'Find it', sub: 'Read the name, pick the sign.', icon: 'search', tone: 'green' },
  duel:  { title: 'Look-alike duel', sub: 'Two similar signs. Which one is meant?', icon: 'trap', tone: 'red' },
  blitz: { title: 'Blitz', sub: '60 seconds. Build a combo.', icon: 'bolt', tone: 'brand' },
};
const bestOf = mode => store.get(`view.signgame.best.${mode}`, 0);

const shuffle = a => {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
};

/** How much a sign deserves to be asked: exam importance, unseen, and past mistakes. */
function weight(s) {
  const st = progress.signStats(s.code);
  let w = [1, 1, 3, 6][s.exam] || 1;
  if (!st.seen) w *= 1.5;
  else if (st.known) w *= 0.35;
  if (st.wrong && !st.known) w *= 3;
  return w;
}

/** `n` different signs, drawn without replacement by weight. */
function draw(pool, n) {
  return pool.map(s => ({ s, key: Math.random() ** (1 / weight(s)) })).sort((a, b) => b.key - a.key).slice(0, n).map(x => x.s);
}

/** A1 is drawn with a 50, so it looks and reads like the specific speed limits: never offer them together. */
const clash = (a, b) => a.name === b.name || [a, b].some((x, i) => x.code === 'A1' && /^A1-\d+$/.test([b, a][i].code));

/** The sign plus three distractors: look-alikes first, then the same series, then anything. */
function options(target, pool) {
  const byCode = new Map(pool.map(s => [s.code, s]));
  const chosen = [target];
  const tiers = [
    shuffle((target.confusedWith || []).map(c => byCode.get(c)).filter(Boolean)),
    shuffle(pool.filter(s => s.series === target.series)),
    shuffle(pool),
  ];
  for (const tier of tiers) {
    for (const s of tier) {
      if (chosen.length < 4 && !chosen.some(c => c === s || clash(c, s))) chosen.push(s);
    }
  }
  return shuffle(chosen);
}

function duelPartners(s, byCode) {
  return (s.confusedWith || []).map(c => byCode.get(c)).filter(o => o && !clash(s, o));
}

// ---- hub --------------------------------------------------------------------------------------

function hub(root, signs) {
  const main = signs.filter(s => s.series !== 'OB');
  const known = main.filter(s => progress.signKnown(s.code)).length;
  const open = main.filter(toLearn).length;
  mount(root,
    h('section.plate.sg-hero',
      h('div', h('p.sg-hero__kicker', 'Signs you know'), h('p.sg-hero__big.tnum', `${known}`, h('small', ` / ${main.length}`))),
      h('p.sg-hero__sub', `Right twice in a row counts as known. ${open} still to learn.`),
      progressBar(main.length ? known / main.length : 0, { tone: 'yellow', label: 'Signs known' })),
    h('div.sg-modes', Object.entries(MODES).map(([id, m]) => h('a.sg-mode', { href: `#/signgame?mode=${id}`, dataset: { mode: id } },
      iconBadge(m.icon, { tone: m.tone, size: 48 }), h('strong', m.title), h('span', m.sub),
      h('em.tnum', bestOf(id) ? (id === 'blitz' ? `Best ${bestOf(id)} pts` : `Best ${bestOf(id)}/${ROUNDS}`) : 'Not played yet')))),
    h('div.list', row({ icon: 'sign', tone: 'yellow', title: 'Sign library', sub: 'Look them up and compare look-alikes', href: '#/signs' })));
}

// ---- shared game pieces ------------------------------------------------------------------------

function reviseList(wrong) {
  if (!wrong.length) return h('p.sg-clean', icon('check', { size: 18 }), h('span', 'No mistakes. Nothing to revise from this round.'));
  return [sectionTitle('Signs to revise'), h('div.list.sg-revise', wrong.map(s => row({
    lead: pic(s.code, 48, ''), title: s.name, sub: s.code, chevron: true, onClick: () => openSignSheet(s.code, wrong),
  })))];
}

function endScreen(root, ctx, mode, { headline, score, stats, wrong, result }) {
  let xp = 0;
  const before = bestOf(mode);
  const isBest = score > before;
  if (isBest) store.set(`view.signgame.best.${mode}`, score);
  sound('complete');
  if (isBest && before > 0) { confetti(); haptic('success'); }
  if (result) {
    const bonus = progress.gameRound({ game: `sign-${mode}`, correct: result.correct, total: result.total });
    xp = result.earned + bonus.xp;
    celebrate({ xp: 0, levelUp: bonus.levelUp || result.levelUp, achievements: [...result.achievements, ...bonus.achievements] }, { quiet: true });
    stats = stats.map(([value, label]) => (label === 'XP earned' ? [`+${xp}`, label] : [value, label]));
  }
  mount(root,
    h('section.result',
      iconBadge(MODES[mode].icon, { tone: MODES[mode].tone, size: 64 }),
      h('h1', headline),
      isBest && h('p.chip.chip--yellow', icon('trophy', { size: 14 }), h('span', 'New personal best')),
      h('div.result__stats', stats.map(([value, label]) => stat({ value, label })))),
    reviseList(wrong),
    h('div.actionbar',
      button('Games', { class: 'actionbar__aux', size: 'lg', onClick: () => ctx.navigate('#/signgame', { replace: true }) }),
      button('Play again', { variant: 'primary', size: 'lg', icon: 'refresh', onClick: () => ctx.navigate(`#/signgame?mode=${mode}`, { replace: true }) })));
  ctx.setFocus(true);
  window.scrollTo(0, 0);
}

// ---- Name it / Find it / Duel -----------------------------------------------------------------

function buildRounds(mode, main) {
  if (mode !== 'duel') return draw(main, ROUNDS).map(target => ({ target, opts: options(target, main) }));
  const byCode = new Map(main.map(s => [s.code, s]));
  const pool = main.filter(s => duelPartners(s, byCode).length);
  return draw(pool, ROUNDS).map(target => {
    const partners = duelPartners(target, byCode);
    return { target, opts: shuffle([target, partners[Math.floor(Math.random() * partners.length)]]) };
  });
}

/** One question. Calls onPick(chosen) once. */
function question(mode, { target, opts }, onPick) {
  const byName = mode === 'name' || mode === 'blitz';
  const stem = byName
    ? h('div.sg-stem.sg-stem--sign', pic(target.code, mode === 'blitz' ? 132 : 156, 'The sign to name'))
    : mode === 'find'
      ? h('div.sg-stem', h('p.sg-stem__kicker', 'Which sign is this?'), h('h2', target.name))
      : h('div.sg-stem', h('p.sg-stem__kicker', 'Tap the sign that means'), h('p.sg-stem__text', target.meaning.replace(/\s*\(here [^)]*\)/g, '')));
  let done = false;
  const buttons = opts.map((o, i) => h('button.sg-opt', {
    type: 'button', dataset: { code: o.code, correct: o === target ? '1' : '0' },
    'aria-label': byName ? null : `Sign ${i + 1}`,
    onClick: () => {
      if (done) return;
      done = true;
      buttons.forEach((b, j) => {
        b.setAttribute('aria-disabled', 'true');
        if (opts[j] === target) b.classList.add('is-right');
        else if (j === i) b.classList.add('is-wrong');
        if (!byName) b.append(h('span.sg-opt__name', opts[j].name));
      });
      onPick(o);
    },
  }, byName ? h('span', o.name) : pic(o.code, mode === 'duel' ? 124 : 104, ' ')));
  return h('div.sg-q', stem, h('div', { class: byName ? 'sg-names' : 'sg-pics' }, buttons));
}

function rounds(root, ctx, mode, main) {
  const list = buildRounds(mode, main);
  if (!list.length) { mount(root, empty({ icon: 'sign', title: 'Not enough signs', body: 'This game needs more sign data.' })); return; }
  let i = 0, score = 0, xp = 0;
  const wrong = [], achievements = [];
  let levelUp = null;
  const bar = progressBar(0, { label: 'Game progress' });
  const count = h('span.tnum');
  const stage = h('div.sg-stage');
  const foot = h('div.actionbar.actionbar--stack');

  function show() {
    const r = list[i];
    count.textContent = `${i + 1} / ${list.length}`;
    bar.set(i / list.length);
    foot.hidden = true;
    mount(stage, question(mode, r, chosen => {
      const ok = chosen === r.target;
      const res = progress.recordSign(r.target.code, ok);
      xp += res.xp;
      achievements.push(...res.achievements);
      levelUp = res.levelUp || levelUp;
      if (ok) { score += 1; sound('correct'); haptic('correct'); } else { wrong.push(r.target); sound('wrong'); haptic('wrong'); }
      bar.set((i + 1) / list.length);
      const fb = h('div.sg-fb', { class: ok ? 'is-good' : 'is-bad', role: 'status' },
        h('p.sg-fb__head', icon(ok ? 'check' : 'x', { size: 20 }), h('strong', ok ? 'Correct' : 'Not this one')),
        h('div.sg-fb__sign', pic(r.target.code, 52, ''), h('div', h('strong', r.target.name), h('span', r.target.code))),
        h('p', r.target.meaning),
        r.target.tip && h('p.sg-fb__tip', icon('bulb', { size: 16 }), h('span', r.target.tip)),
        !ok && h('p.sg-fb__you', `You picked: ${chosen.name} (${chosen.code}).`),
        button('Sign details', { variant: 'ghost', size: 'sm', icon: 'info', onClick: () => openSignSheet(r.target.code, [r.target, ...r.opts.filter(o => o !== r.target)]) }));
      stage.append(fb);
      mount(foot, button(i === list.length - 1 ? 'See result' : 'Next', { variant: 'primary', size: 'lg', block: true, iconEnd: 'arrowRight', class: 'sg-next', onClick: advance }));
      foot.hidden = false;
      foot.querySelector('button').focus({ preventScroll: true });
      fb.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }));
    window.scrollTo(0, 0);
  }

  function advance() {
    i += 1;
    if (i < list.length) { show(); return; }
    const share = score / list.length;
    endScreen(root, ctx, mode, {
      headline: share === 1 ? 'Flawless!' : share >= 0.8 ? 'Strong round' : share >= 0.5 ? 'Getting there' : 'Worth another round',
      score, wrong,
      stats: [[`${score}/${list.length}`, 'Correct'], [`+${xp}`, 'XP earned'], [`${bestOf(mode) > score ? bestOf(mode) : score}/${list.length}`, 'Best']],
      result: { correct: score, total: list.length, earned: xp, levelUp, achievements },
    });
  }

  mount(root, h('div.sg-top', bar, count), stage, foot);
  const onKey = e => {
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const n = Number(e.key);
    const btn = n >= 1 && stage.querySelectorAll('.sg-opt')[n - 1];
    if (btn) btn.click();
  };
  document.addEventListener('keydown', onKey);
  ctx.onCleanup(() => document.removeEventListener('keydown', onKey));
  show();
}

// ---- Blitz ------------------------------------------------------------------------------------

const multiplier = combo => (combo >= 10 ? 4 : combo >= 6 ? 3 : combo >= 3 ? 2 : 1);

function blitz(root, ctx, main) {
  let left = BLITZ_MS, last = 0, timer = 0, pause = 0, over = false;
  let score = 0, combo = 0, bestCombo = 0, right = 0, total = 0, xp = 0, levelUp = null;
  const wrong = [], achievements = [];
  let queue = [];

  const bar = progressBar(1, { tone: 'brand', label: 'Time left' });
  const clock = h('strong.sg-blitz__clock.tnum', '60');
  const points = h('strong.tnum', '0');
  const mult = h('span.sg-blitz__mult.tnum', 'x1');
  const stage = h('div.sg-stage');

  function nextQuestion() {
    if (over) return;
    if (!queue.length) queue = draw(main, 40);
    const target = queue.shift();
    mount(stage, question('blitz', { target, opts: options(target, main) }, chosen => {
      const ok = chosen === target;
      const res = progress.recordSign(target.code, ok);
      xp += res.xp; total += 1;
      achievements.push(...res.achievements);
      levelUp = res.levelUp || levelUp;
      if (ok) {
        right += 1; combo += 1; bestCombo = Math.max(bestCombo, combo);
        score += 10 * multiplier(combo);
        sound('correct'); haptic('correct');
      } else {
        combo = 0;
        if (!wrong.includes(target)) wrong.push(target);
        sound('wrong'); haptic('wrong');
        stage.append(h('p.sg-blitz__miss', { role: 'status' }, h('strong', `${target.name}. `), target.tip || target.meaning));
      }
      points.textContent = String(score);
      mult.textContent = `x${multiplier(combo)}`;
      mult.classList.toggle('is-hot', combo >= 3);
      pause = setTimeout(nextQuestion, ok ? 350 : 1800);
    }));
  }

  function stop() { over = true; clearInterval(timer); clearTimeout(pause); }
  function tick() {
    const now = performance.now();
    if (!document.hidden) left -= Math.min(now - last, 1000);
    last = now;
    bar.set(left / BLITZ_MS);
    clock.textContent = String(Math.max(0, Math.ceil(left / 1000)));
    clock.classList.toggle('is-low', left <= 10000);
    if (left > 0) return;
    stop();
    endScreen(root, ctx, 'blitz', {
      headline: 'Time!', score, wrong,
      stats: [[String(score), 'Points'], [`${right}/${total}`, 'Correct'], [String(Math.max(score, bestOf('blitz'))), 'Best'], [String(bestCombo), 'Longest combo'], [`+${xp}`, 'XP earned']],
      result: { correct: right, total, earned: xp, levelUp, achievements },
    });
  }

  function start() {
    mount(root,
      h('div.sg-blitz__head', h('div', clock, h('span', 'seconds')), h('div', points, h('span', 'points')), mult),
      bar, stage);
    last = performance.now();
    timer = setInterval(tick, 100);
    nextQuestion();
  }

  mount(root,
    h('section.result',
      iconBadge('bolt', { tone: 'brand', size: 64 }),
      h('h1', 'Blitz'),
      h('p.result__sub', 'Name as many signs as you can in 60 seconds. Three right in a row doubles your points, six triples, ten quadruples.'),
      h('p.chip.chip--neutral', bestOf('blitz') ? `Personal best: ${bestOf('blitz')} points` : 'No personal best yet')),
    h('div.actionbar', button('Start', { variant: 'primary', size: 'lg', icon: 'play', class: 'sg-start', onClick: start })));
  ctx.onCleanup(stop);
}

export default {
  title: params => (MODES[params.mode] ? MODES[params.mode].title : 'Sign games'),
  async render(root, params, ctx) {
    await loadCss('css/cards.css');
    if (!ctx.isActive()) return;
    mount(root, skeleton({ height: 120 }), skeleton({ lines: 4 }));
    const [signs] = await Promise.all([data.signs(), progress.ready()]);
    if (!ctx.isActive()) return;
    const main = signs.filter(s => s.series !== 'OB');
    if (main.length < 4) {
      mount(root, empty({ icon: 'sign', title: 'No signs yet', body: 'The sign games need the sign data.', action: { label: 'Back to practice', href: '#/practice' } }));
      return;
    }
    const mode = MODES[params.mode] ? params.mode : null;
    if (!mode) { hub(root, signs); return; }
    ctx.setFocus(true);
    if (mode === 'blitz') blitz(root, ctx, main);
    else rounds(root, ctx, mode, main);
  },
};
