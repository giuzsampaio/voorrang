import { h, mount, row, segmented, toggle, sectionTitle, confirm, toast, iconBadge, sound, haptic } from '../core/ui.js';
import * as store from '../core/store.js';
import * as progress from '../core/progress.js';
import { FIXTURE } from '../core/env.js';

const DISCLAIMER = 'Unofficial study aid. Based on the Dutch traffic regulations (RVV 1990) and public information from the Dutch government and CBR. Rules change: always check cbr.nl and rijksoverheid.nl before your exam.';

function draw(root, ctx) {
  const cfg = progress.settings();
  const set = (k, v) => progress.setSetting(k, v);

  const date = h('input.input', { type: 'date', id: 'set-date', value: cfg.examDate || '', onChange: e => { set('examDate', e.target.value); toast(e.target.value ? 'Exam date saved.' : 'Exam date removed.', { icon: 'calendar' }); } });
  const goalOptions = [30, 60, 100, 150];
  if (!goalOptions.includes(cfg.dailyGoal)) goalOptions.push(cfg.dailyGoal);
  const goal = segmented({ label: 'Daily goal in XP', value: cfg.dailyGoal, onChange: v => set('dailyGoal', v), options: goalOptions.sort((a, b) => a - b).map(v => ({ value: v, label: `${v} XP` })) });
  const theme = segmented({ label: 'Theme', value: cfg.theme, onChange: v => set('theme', v),
    options: [{ value: 'auto', label: 'Auto', icon: 'contrast' }, { value: 'light', label: 'Light', icon: 'sun' }, { value: 'dark', label: 'Dark', icon: 'moon' }] });

  const switchRow = (key, iconName, title, sub, after) => row({ icon: iconName, title, sub,
    end: toggle({ checked: cfg[key], label: title, onChange: on => { set(key, on); if (on && after) after(); } }) });

  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onChange: async e => {
    const chosen = e.target.files[0];
    e.target.value = '';
    if (!chosen) return;
    if (!await confirm({ title: 'Replace your progress?', body: `Everything on this phone will be replaced by "${chosen.name}".`, ok: 'Import', icon: 'upload' })) return;
    const res = await store.importFile(chosen);
    toast(res.ok ? 'Progress imported.' : res.error, { icon: res.ok ? 'check' : 'x', tone: res.ok ? 'good' : 'bad' });
    if (res.ok && ctx.isActive()) draw(root, ctx);
  } });

  mount(root,
    sectionTitle('Your exam'),
    h('div.card.card--pad.form',
      h('div.field', h('label.field__label', { htmlFor: 'set-date' }, 'Exam date'), date),
      h('div.field', h('span.field__label', 'Daily goal'), goal)),
    sectionTitle('Look and feel'),
    h('div.card.card--pad.form', h('div.field', h('span.field__label', 'Theme'), theme)),
    h('div.list',
      switchRow('sound', 'volume', 'Sounds', 'Short blips when you answer', () => sound('correct')),
      switchRow('haptics', 'vibrate', 'Vibration', 'A tap on correct and wrong answers', () => haptic('success')),
      switchRow('reducedMotion', 'motion', 'Reduce motion', 'No confetti or sliding')),
    sectionTitle('Your progress', { sub: 'Stored only on this phone. Export it now and then as a backup.' }),
    h('div.list',
      row({ icon: 'download', title: 'Export progress', sub: 'Download a backup file', chevron: true, onClick: () => { const name = store.exportFile(); toast(`Saved ${name}`, { icon: 'download', tone: 'good' }); } }),
      row({ icon: 'upload', title: 'Import progress', sub: 'Restore from a backup file', chevron: true, onClick: () => file.click() }),
      row({ icon: 'trash', tone: 'red', title: 'Reset progress', sub: 'Start again from zero', chevron: true, class: 'row--danger', onClick: async () => {
        if (!await confirm({ title: 'Reset all progress?', body: 'XP, streak, answers and exam history will be erased. This cannot be undone.', ok: 'Erase everything', danger: true })) return;
        store.reset();
        toast('Progress erased.', { icon: 'check' });
        if (ctx.isActive()) draw(root, ctx);
      } })),
    file,
    sectionTitle('About'),
    h('div.card.card--pad.about',
      iconBadge('info', { tone: 'neutral', size: 36 }),
      h('p', DISCLAIMER)),
    FIXTURE && h('p.about__fixture', 'Test content is switched on. ', h('a', { href: '?fixture=0#/home' }, 'Use real content')));
}

export default {
  title: 'Settings',
  render(root, params, ctx) { draw(root, ctx); },
};
