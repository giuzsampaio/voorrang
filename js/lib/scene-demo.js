/* Demo and visual check page for scene.js.
 *   scene-demo.html                     all demo scenes with JSON, state buttons and Play
 *   scene-demo.html?grid=3              pictures only, three per row (for visual review)
 *   &set=data                           the scenes found in data/ instead of the demo scenes
 *   &from=0&count=12                    a slice
 *   &ids=a,b                            only these ids
 *   &signBase=/some/dir/                alternative sign folder
 */
import { renderScene, setActorState, setActorBadge, playSequence, resetScene, validateScene } from './scene.js';

const A = (id, kind, from, to, extra = {}) => ({ id, kind, from, to, ...extra });
const YOU = (kind, from, to, extra = {}) => A('A', kind, from, to, { you: true, ...extra });
const PED = (id, cross, walk, extra = {}) => ({ id, kind: 'pedestrian', cross, walk, ...extra });
const RING = (id, kind, at, to, extra = {}) => ({ id, kind, onRoundabout: true, at, to, ...extra });
const S = (id, title, arms, actors, center) => ({
  id, title, spec: { ...(center ? { center } : {}), arms, actors, alt: `Demonstration scene for this page: ${title}.` },
});
const plain4 = () => ({ N: {}, E: {}, S: {}, W: {} });
const give = { signs: ['B6'], sharkTeeth: true };
const prio = (sign = 'B1') => ({ priority: true, signs: [sign] });

export const DEMOS = [
  S('equal', 'Equal crossroads: car, cyclist, lorry', plain4(), [YOU('car', 'S', 'N'), A('B', 'bicycle', 'E', 'W'), A('C', 'truck', 'W', 'E')]),
  S('teeth', "Shark's teeth on the side road", { N: prio(), E: give, S: prio(), W: give }, [YOU('car', 'W', 'E'), A('B', 'car', 'N', 'S'), A('C', 'motorcycle', 'S', 'W')]),
  S('stop', 'Stop sign and stop line', { N: {}, E: prio(), S: { signs: ['B7'], stopLine: true }, W: prio() }, [YOU('car', 'S', 'W'), A('B', 'van', 'E', 'W')]),
  S('unpaved', 'Unpaved road from the east', { N: {}, E: { surface: 'unpaved' }, S: {}, W: {} }, [YOU('car', 'S', 'N'), A('B', 'tractor', 'E', 'W')]),
  S('unpaved2', 'Unpaved crossroads without paved roads', { N: { surface: 'unpaved' }, E: { surface: 'unpaved' }, S: { surface: 'unpaved' }, W: { surface: 'unpaved' } }, [YOU('car', 'S', 'N'), A('B', 'horse', 'E', 'W')]),
  S('exit', 'Exit (uitrit) on the east side', { N: {}, E: { surface: 'exit' }, S: {} }, [YOU('car', 'S', 'N'), A('B', 'car', 'E', 'S')]),
  S('exit-you', 'You leave an exit (uitrit)', { E: {}, S: { surface: 'exit' }, W: {} }, [YOU('car', 'S', 'W'), A('B', 'bicycle', 'E', 'W')]),
  S('erf', 'Home zone (erf) exit', { N: { surface: 'erf' }, E: {}, W: {} }, [YOU('car', 'E', 'W'), A('B', 'moped', 'N', 'E')]),
  S('cyclepath', 'Priority cycle path across the road', { N: {}, E: { surface: 'cyclepath', priority: true }, S: {}, W: { surface: 'cyclepath', priority: true } }, [YOU('car', 'S', 'N'), A('B', 'bicycle', 'E', 'W'), A('C', 'moped', 'W', 'E')]),
  S('t-n', 'T-junction, stem north', { N: {}, E: {}, W: {} }, [YOU('car', 'E', 'W'), A('B', 'van', 'N', 'E')]),
  S('t-e', 'T-junction, stem east', { N: {}, E: {}, S: {} }, [YOU('car', 'S', 'N'), A('B', 'car', 'E', 'S'), A('C', 'car', 'N', 'E')]),
  S('t-s', 'T-junction, stem south', { E: prio(), S: give, W: prio() }, [YOU('car', 'S', 'E'), A('B', 'bus', 'W', 'E')]),
  S('t-w', 'T-junction, stem west', { N: {}, S: {}, W: {} }, [YOU('motorcycle', 'W', 'N'), A('B', 'car', 'N', 'S'), A('C', 'bicycle', 'S', 'W')]),
  S('lights', 'Traffic lights: red, green, amber', { N: { light: 'green', stopLine: true }, E: { light: 'red', stopLine: true }, S: { light: 'green', stopLine: true }, W: { light: 'amber', stopLine: true } }, [YOU('car', 'S', 'W'), A('B', 'car', 'N', 'S'), A('C', 'van', 'E', 'W')]),
  S('flash', 'Flashing amber and switched-off lights', { N: { light: 'flashing-amber' }, E: { light: 'off', signs: ['B6'], sharkTeeth: true }, S: { light: 'flashing-amber' }, W: { light: 'off', signs: ['B6'], sharkTeeth: true } }, [YOU('car', 'S', 'N'), A('B', 'car', 'E', 'W')]),
  S('zebra', 'Zebra crossing with pedestrian', { N: {}, E: { zebra: true }, S: {}, W: {} }, [YOU('car', 'S', 'E'), PED('B', 'E', 'N')]),
  S('peds', 'Two pedestrians, zebra and stop line', { N: { zebra: true }, E: {}, S: { zebra: true, stopLine: true, light: 'green' }, W: {} }, [YOU('car', 'S', 'N'), PED('B', 'N', 'E'), PED('C', 'E', 'S')]),
  S('tram', 'Turning tram', plain4(), [YOU('car', 'S', 'N'), A('B', 'tram', 'N', 'W')]),
  S('tram-r', 'Tram turns right, cyclist straight on', plain4(), [YOU('bicycle', 'S', 'N'), A('B', 'tram', 'S', 'E')]),
  S('bike-right', 'Cyclist on the right of a right-turning car', plain4(), [YOU('car', 'S', 'E'), A('B', 'bicycle', 'S', 'N')]),
  S('emerg-on', 'Ambulance with blue lights and siren', { N: {}, E: give, S: {}, W: give }, [YOU('car', 'S', 'N'), A('B', 'ambulance', 'E', 'W', { signals: true }), A('C', 'police', 'W', 'N', { signals: true })]),
  S('emerg-off', 'Emergency vehicles without signals', plain4(), [YOU('car', 'S', 'N'), A('B', 'fire', 'E', 'W'), A('C', 'ambulance', 'W', 'E'), A('D', 'police', 'N', 'S')]),
  S('fire-on', 'Fire engine with signals', plain4(), [YOU('car', 'S', 'W'), A('B', 'fire', 'W', 'S', { signals: true })]),
  S('five', 'Five road users', plain4(), [YOU('car', 'S', 'W'), A('B', 'bus', 'N', 'S'), A('C', 'truck', 'E', 'W'), A('D', 'horse', 'W', 'N'), A('E', 'moped', 'S', 'E')]),
  S('queue', 'Two vehicles queued on your arm', plain4(), [YOU('car', 'S', 'N'), A('B', 'car', 'S', 'W', { indicator: 'none' }), A('C', 'car', 'N', 'E')]),
  S('oneway', 'One-way roads', { N: { oneWay: 'out', signs: ['C2'] }, E: { oneWay: 'in', signs: ['C3'] }, S: {}, W: {} }, [YOU('car', 'S', 'W'), A('B', 'car', 'E', 'W')]),
  S('signs2', 'Two signs per arm', { N: {}, E: { priority: true, signs: ['B1', 'OB-voorrang-bocht'] }, S: { priority: true, signs: ['B1', 'OB-voorrang-bocht'] }, W: { signs: ['B6', 'OB-voorrang-bocht'], sharkTeeth: true } }, [YOU('car', 'S', 'E'), A('B', 'car', 'N', 'S'), A('C', 'car', 'W', 'E')]),
  S('badsign', 'Missing sign file (fallback box)', { N: {}, E: {}, S: { signs: ['B99', 'C19-9.9m'] }, W: {} }, [YOU('van', 'S', 'N')]),
  S('rb2', 'Roundabout: you enter, one car circulates', { N: {}, E: {}, S: give, W: {} }, [YOU('car', 'S', 'N'), RING('B', 'car', 'S', 'E')], 'roundabout'),
  S('rb3', 'Roundabout: cyclist and lorry', { N: give, E: give, S: give, W: give }, [YOU('car', 'S', 'W'), RING('B', 'bicycle', 'S', 'N'), A('C', 'truck', 'E', 'S')], 'roundabout'),
  S('rb4', 'Roundabout with four road users', { N: {}, E: {}, S: {}, W: {} }, [YOU('car', 'S', 'E'), RING('B', 'car', 'W', 'N'), A('C', 'bus', 'N', 'S'), RING('D', 'moped', 'E', 'E')], 'roundabout'),
  S('rb-leave', 'Roundabout: car leaving past your entry', { E: {}, S: { signs: ['B6'], sharkTeeth: true, zebra: true }, W: {}, N: {} }, [YOU('car', 'S', 'E'), RING('B', 'car', 'S', 'S', { indicator: 'right' }), PED('C', 'S', 'E')], 'roundabout'),
  S('rb-t', 'Roundabout with three arms', { N: { signs: ['D1'] }, E: {}, S: {} }, [YOU('motorcycle', 'N', 'E'), A('B', 'tractor', 'S', 'N'), RING('C', 'car', 'N', 'S')], 'roundabout'),
];

const params = new URLSearchParams(location.search);
const signBase = params.get('signBase') || '../../assets/signs/';

async function dataScenes() {
  const out = [];
  const topics = ['basics', 'priority', 'signs', 'speed', 'parking', 'hazards', 'vehicle', 'law'];
  const files = [];
  for (const t of topics) for (const f of ['questions', 'lessons', 'story']) files.push(`data/topics/${t}/${f}.json`);
  files.push('data/extra/traps.json', 'data/extra/exam.json', 'data/extra/glossary.json', 'data/extra/mock.json', 'data/extra/questions.json');
  const walk = (o, id, file, n) => {
    if (Array.isArray(o)) o.forEach((x) => walk(x, id, file, n));
    else if (o && typeof o === 'object') {
      const nid = typeof o.id === 'string' && o.id.length > 1 ? o.id : id;
      if (o.arms && o.actors) { out.push({ id: `${nid}${n[nid] ? '+' + n[nid] : ''}`, title: file, spec: o }); n[nid] = (n[nid] || 0) + 1; return; }
      for (const v of Object.values(o)) walk(v, nid, file, n);
    }
  };
  const seen = {};
  for (const f of files) {
    try { const r = await fetch(`../../${f}`); if (r.ok) walk(await r.json(), f, f, seen); } catch (e) { console.warn('skipped', f, e.message); }
  }
  return out;
}

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

function card(d, grid) {
  const problems = validateScene(d.spec);
  let tapped = null;
  const readout = el('p', { className: 'readout' });
  const svg = renderScene(d.spec, {
    interactive: true, signBase,
    onActorTap: (id) => {
      if (tapped) setActorState(svg, tapped, '');
      tapped = id; setActorState(svg, id, 'selected'); readout.textContent = `Tapped ${id}`;
    },
  });
  const box = el('section', { id: d.id }, el('h2', { textContent: grid ? d.id : `${d.id} — ${d.title}` }), svg);
  if (problems.length) box.append(el('p', { className: 'problems', textContent: problems.join(' · ') }));
  if (grid) return box;
  const ids = (d.spec.actors || []).map((a) => a.id);
  const btn = (label, fn) => el('button', { type: 'button', textContent: label, onclick: fn });
  const each = (state) => ids.forEach((id, i) => setActorState(svg, id, Array.isArray(state) ? state[i % state.length] : state));
  box.append(el('div', { className: 'buttons' },
    btn('Play', () => playSequence(svg, ids)),
    btn('Reset', () => { resetScene(svg); each(''); ids.forEach((id) => setActorBadge(svg, id, '')); readout.textContent = ''; }),
    btn('Selected', () => each('selected')),
    btn('Correct / wrong', () => each(['correct', 'wrong'])),
    btn('Badges', () => ids.forEach((id, i) => setActorBadge(svg, id, i + 1)))),
  readout,
  el('details', {}, el('summary', { textContent: 'JSON' }), el('pre', { textContent: JSON.stringify(d.spec, null, 1) })));
  return box;
}

async function main() {
  const grid = Number(params.get('grid')) || 0;
  let list = params.get('set') === 'data' ? await dataScenes() : DEMOS;
  if (params.get('ids')) { const want = params.get('ids').split(','); list = list.filter((d) => want.includes(d.id)); }
  const from = Number(params.get('from')) || 0;
  list = list.slice(from, from + (Number(params.get('count')) || list.length));
  const main_ = document.querySelector('main');
  if (grid) { document.body.classList.add('grid'); main_.style.gridTemplateColumns = `repeat(${grid}, 400px)`; }
  for (const d of list) main_.append(card(d, grid));
  window.demo = { list, renderScene, setActorState, setActorBadge, playSequence, resetScene, validateScene };
  document.body.dataset.ready = '1';
}
main();
