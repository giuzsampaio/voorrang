// Fixed metadata from SPEC.md §2 (topics), §3.7 (exam default) and §4 (trap patterns),
// plus the game constants (levels). Pure data: safe to import anywhere.

export const TOPICS = Object.freeze([
  { id: 'basics',   order: 1, title: 'Road users, road layout & positioning',       short: 'Road & position',    location: 'Leiden',           color: '#1E73BE', icon: 'lanes' },
  { id: 'priority', order: 2, title: 'Priority & junctions',                        short: 'Priority',           location: 'Utrecht',          color: '#D8342A', icon: 'junction' },
  { id: 'signs',    order: 3, title: 'Signs, markings & signals',                   short: 'Signs & signals',    location: 'Rotterdam',        color: '#D99400', icon: 'sign' },
  { id: 'speed',    order: 4, title: 'Speed, overtaking & motorways',               short: 'Speed & motorways',  location: 'A2 / Afsluitdijk', color: '#7B4FD0', icon: 'gauge' },
  { id: 'parking',  order: 5, title: 'Stopping, parking & manoeuvres',              short: 'Parking',            location: 'Delft',            color: '#0F9C8C', icon: 'parking' },
  { id: 'hazards',  order: 6, title: 'Vulnerable road users, hazards & weather',    short: 'Hazards',            location: 'Amsterdam',        color: '#D6457F', icon: 'bike' },
  { id: 'vehicle',  order: 7, title: 'Vehicle, lights, load, towing, tech & eco',   short: 'Vehicle',            location: 'Eindhoven',        color: '#3E8E41', icon: 'car' },
  { id: 'law',      order: 8, title: 'Driver, licence, law, accidents & first aid', short: 'Driver & law',       location: 'Den Haag',         color: '#56657F', icon: 'scale' },
].map(Object.freeze));

/** The extra unit at the end of the path (data/extra/strategy.json, lesson ids strategy-l##). */
export const STRATEGY = Object.freeze({
  id: 'strategy', order: 9, title: 'Exam strategy', short: 'Exam strategy', location: 'CBR', color: '#F26B21', icon: 'flag',
});

export const TOPIC_IDS = TOPICS.map(t => t.id);

/** Topic metadata by id (also resolves 'strategy'); undefined for unknown ids. */
export function topicMeta(id) {
  return id === 'strategy' ? STRATEGY : TOPICS.find(t => t.id === id);
}

/** Trap patterns (SPEC §4). `name` is a fallback until data/extra/traps.json is loaded. */
export const TRAPS = Object.freeze([
  { id: 'may-vs-must',         name: 'May vs must',          hint: 'Allowed is not the same as obliged.' },
  { id: 'stop-vs-park',        name: 'Stop vs park',         hint: 'Standing still, stopping and parking are three things.' },
  { id: 'overtake-vs-pass',    name: 'Overtake vs pass',     hint: 'Overtaking moving traffic is not passing something that stands still.' },
  { id: 'driver-vs-road-user', name: 'Driver vs road user',  hint: 'Pedestrians are road users, not drivers. Cyclists are drivers.' },
  { id: 'exception-word',      name: 'Exception word',       hint: 'Except, unless, only and sub-plates change everything.' },
  { id: 'negation',            name: 'Negation',             hint: '"Not", "never" and "is it forbidden" flip the answer.' },
  { id: 'absolute-words',      name: 'Absolute words',       hint: 'Always, never and all are usually too strong.' },
  { id: 'number-swap',         name: 'Number swap',          hint: 'Nearly-right numbers.' },
  { id: 'sign-lookalike',      name: 'Sign look-alike',      hint: 'Two signs that look almost the same.' },
  { id: 'who-is-who',          name: 'Who is who',           hint: 'Tram, moped, light moped, speed pedelec, invalid carriage.' },
  { id: 'looks-safe',          name: 'Looks safe',           hint: 'Legal is not the same as sensible, and the reverse.' },
  { id: 'priority-illusion',   name: 'Priority illusion',    hint: 'A wide road, a big vehicle or going straight gives no priority.' },
  { id: 'home-country-habit',  name: 'Home-country habit',   hint: 'What an experienced foreign driver assumes wrongly.' },
  { id: 'picture-detail',      name: 'Picture detail',       hint: 'The answer hangs on a small detail in the picture.' },
  { id: 'scope',               name: 'Scope',                hint: 'The rule covers only some vehicles or only some roads.' },
  { id: 'rule-hierarchy',      name: 'Rule hierarchy',       hint: 'Officer, then traffic lights, then signs, then general rules.' },
].map(Object.freeze));

export const TRAP_IDS = TRAPS.map(t => t.id);

/** Default exam description (SPEC §3.7) used until data/extra/exam.json loads. */
export const EXAM_DEFAULT = Object.freeze({
  questions: 50, minutes: 30, pass: 44,
  blueprint: Object.freeze({ basics: 5, priority: 9, signs: 8, speed: 6, parking: 5, hazards: 8, vehicle: 5, law: 4 }),
  typeMix: Object.freeze({ yesno: 12, single: 26, multi: 4, number: 4, scene: 4 }),
  notes: Object.freeze([]), sources: Object.freeze([]),
});

/** Levels: Dutch road-life titles with the total XP needed to reach them. */
export const LEVELS = Object.freeze([
  { title: 'Voetganger',   en: 'Pedestrian',        xp: 0 },
  { title: 'Fietser',      en: 'Cyclist',           xp: 120 },
  { title: 'Snorfietser',  en: 'Light-moped rider', xp: 350 },
  { title: 'Bromfietser',  en: 'Moped rider',       xp: 750 },
  { title: 'Leerling',     en: 'Learner',           xp: 1400 },
  { title: 'Beginner',     en: 'Novice driver',     xp: 2300 },
  { title: 'Bestuurder',   en: 'Driver',            xp: 3600 },
  { title: 'Routinier',    en: 'Old hand',          xp: 5300 },
  { title: 'Instructeur',  en: 'Instructor',        xp: 7600 },
  { title: 'Examinator',   en: 'Examiner',          xp: 10500 },
].map(Object.freeze));
