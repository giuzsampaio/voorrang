# Voorrang — build contract

**Voorrang** ("right of way") is an installable, offline-capable web app (PWA) for passing the
Dutch **car (category B) theory exam in English** at the CBR. One learner, Android phone, Chrome.
It mixes a learning path, a story campaign, quizzes, a mock exam, flashcards with spaced
repetition, sign drills, a "trick question lab" and podcast-style audio.

This file is the contract between all people/agents building it. **If you own a file, only you
write it. Never edit a file you do not own.** If the contract seems wrong, follow it anyway and
say so in your final report.

## 0. Ground rules

- **Accuracy beats volume.** This is exam prep: a wrong rule costs the learner real points.
  Every factual claim must trace to an official source. Primary source available offline:
  - `sources/rvv-english-2024.txt` (layout) / `sources/rvv-english-2024.flow.txt` (reflowed) —
    the Dutch government's official English translation of the traffic regulations **RVV 1990**
    (rules + full sign catalogue, state of law early 2024). Cite as `RVV 1990 art. N`.
  - `sources/participating-in-dutch-traffic.txt` — short official leaflet.
  - `sources/pages/signs-07.png … signs-14.png` — the official sign catalogue pages (images).
  - Anything not in RVV 1990 (licence rules, alcohol, phones, vehicle requirements, novice
    drivers, ADAS, exam format, changes 2024–2026) must be checked with **WebSearch**, preferring
    cbr.nl, rijksoverheid.nl, government.nl, wetten.overheid.nl, rdw.nl, politie.nl, anwb.nl,
    veiligverkeer.nl/vvn.nl, swov.nl. Direct page fetching mostly does not work in this
    environment (only `www.government.nl` and `www.rijksoverheid.nl` are reachable with curl);
    do not try to get around blocks — use WebSearch.
  - If you cannot confirm a fact, **leave it out**. Do not guess numbers.
- **Original writing only.** Do not copy questions or explanations from commercial theory
  courses or practice-exam sites. Rules are facts; the wording must be ours.
- **Language:** English at CEFR **B1** (short sentences, plain words), British spelling
  (kilometres, tyres, kerb), like the CBR English exam. Dutch terms appear in *italics* the first
  time with the English meaning: "*haaientanden* (shark's teeth)". Road text stays Dutch in real
  life, so teach the Dutch words learners will see on signs and sub-plates.
- The learner **already drives** (licence from another country). Do not explain how a clutch
  works. Do spend time on what differs from other countries and on exam traps.
- All JSON: UTF-8, valid, 2-space indent, no comments, no trailing commas.
- Validate before you finish: `node tools/validate.mjs` (or `node tools/validate.mjs <topic>`).
  Zero errors required for the files you own.
- Do not run `git` commands. Do not delete other people's files. Do not start long-lived servers
  without stopping them (stop only processes you started).

## 1. Exam facts the app is built around (verified Dec 2026)

- CBR car theory exam, in force since 7 April 2025: **50 questions, 30 minutes, pass with at
  least 44 correct**. One continuous exam (the old three parts — hazard perception, knowledge,
  insight — were merged; the photo "brake / release accelerator / nothing" part was removed).
- Question formats: yes/no, multiple choice (single answer), multiple response (more than one
  correct), number entry on a keypad, drag/ordering, and tapping a spot in a picture. Some
  questions use short silent animations of traffic situations.
- Available in English (plain B1 English).

## 2. Topics (fixed ids and order)

| # | id | Title | Story location |
|---|----|-------|----------------|
| 1 | `basics`   | Road users, road layout & positioning | Leiden |
| 2 | `priority` | Priority & junctions | Utrecht |
| 3 | `signs`    | Signs, markings & signals | Rotterdam |
| 4 | `speed`    | Speed, overtaking & motorways | A2 / Afsluitdijk |
| 5 | `parking`  | Stopping, parking & manoeuvres | Delft |
| 6 | `hazards`  | Vulnerable road users, hazards & weather | Amsterdam |
| 7 | `vehicle`  | Vehicle, lights, load, towing, tech & eco | Eindhoven |
| 8 | `law`      | Driver, licence, law, accidents & first aid | Den Haag |

Scope per topic:

1. **basics** — definitions that decide exam answers (road user vs driver, vehicle, motor
   vehicle, moped/light moped/speed pedelec, invalid carriage, pedestrian, carriageway, lane,
   cycle lane vs cycle path, hard shoulder, verge, junction, built-up area, *erf*, motorway
   *autosnelweg*, expressway *autoweg*); who may use which part of the road; keeping right;
   lane choice in and outside built-up areas; bus lanes; position when turning; roundabout
   positioning; queues/zip merging; convoys; hierarchy of rules (officer > signals > signs > rules).
2. **priority** — junction definition; priority to the right (all drivers, incl. cyclists and
   mopeds); priority signs B1–B7; shark's teeth; stop sign; unpaved vs paved; exits (*uitrit*)
   and exit constructions; leaving an *erf*; tram exceptions; oncoming traffic when turning
   left ("straight on goes before turning", short turn before long turn); roundabouts;
   pedestrians and zebra crossings; blind persons with white cane; priority vehicles
   (blue lights + siren); military columns / funeral processions; bus leaving a stop in a
   built-up area; special manoeuvres give way to everyone; traffic lights vs signs; blocking a
   junction.
3. **signs** — every sign series A–L with meanings and look-alikes; sub-plates and Dutch words
   on them; zone signs; road markings (continuous/broken lines, double lines, shark's teeth,
   stop line, bus lanes, cycle lanes, yellow lines, blue zone, block markings, arrows,
   hatching); traffic lights (incl. arrows, bus/tram lights, lane signals with green arrow /
   red cross, flashing amber, level-crossing lights, bridge lights); signals from police and
   traffic controllers; temporary (yellow) signs and markings.
4. **speed** — limits by road type and vehicle (30/50 built-up, 60/80 outside, 100 expressway,
   motorway 100 between 06:00–19:00 and up to 130 where signed, trailers, *erf* walking pace
   15 km/h, zones); adapting speed, stopping distance = reaction + braking distance, 2-second
   rule; overtaking rules and bans; overtaking on the right exceptions; trams; motorway and
   expressway rules (who may enter, joining/leaving, slip roads, hard shoulder, rush-hour
   lanes, emergency refuge, minimum vehicle speed), queues and making an emergency corridor
   only if applicable in NL (verify!), tunnels.
5. **parking** — stopping vs parking vs standing still (definitions!); where stopping is
   forbidden; where parking is forbidden; signs E1–E13, zones, blue zone and parking disc,
   disabled spaces, loading/unloading, yellow kerb lines (continuous vs broken), bus stops,
   cycle lanes, pavements, in front of exits; parking lights; special manoeuvres (pulling
   out, reversing, U-turn, entering/leaving an exit, changing lanes, merging); signalling;
   doors; towing.
6. **hazards** — cyclists (incl. blind spot, *fietsstraat*, groups, children), mopeds and
   speed pedelecs, pedestrians, children, elderly, people with disabilities, horses, trams,
   buses, lorries and their blind spots, agricultural vehicles; scanning and anticipation;
   following distance; weather (rain, aquaplaning, fog, snow/ice, wind, low sun), night,
   level crossings, bridges, road works, tunnels; breakdown on a motorway; fatigue,
   distraction, emotions, peer pressure; risk perception; what to do: brake / ease off / carry on.
7. **vehicle** — lights and when to use each (dipped, main beam, front fog, rear fog, parking,
   hazard, daytime running); horn and light signals; tyres (tread depth, pressure, winter
   tyres), brakes, steering, mirrors, windscreen, dashboard warning lights; APK (periodic
   test); load (overhang, marking, securing), roof box, bicycle carriers; trailers and
   caravans with licence B (mass limits, speed, mirrors, breakaway cable, code 96 / BE);
   dimensions; seat belts, child seats, head restraints, airbags; passengers; eco-driving
   (*Het Nieuwe Rijden*); electric vehicles; driver-assistance systems (ADAS: ABS, ESC, ACC,
   lane keeping, AEB, blind-spot, ISA, parking sensors, navigation) and their limits;
   environmental and zero-emission zones.
8. **law** — licence categories and validity, novice driver (*beginnersrijbewijs*) rules and
   points/penalties, accompanied driving from 17 (*2toDrive*), alcohol limits (experienced vs
   novice), drugs, medicines, fatigue, phone/handheld device ban; documents to carry;
   insurance (WA) and registration; duties after an accident, hit-and-run, European accident
   statement form; first aid priorities, emergency number 112; liability towards vulnerable
   road users; Road Traffic Act art. 5 (no danger, no hindrance); police powers; fitness to
   drive and health declaration; mandatory courses and measures (EMA, EMG, etc. — verify
   current state); emergency vehicles etiquette.

## 3. Files, owners and schemas

```
data/topics/<topic>/lessons.json      topic author
data/topics/<topic>/questions.json    topic author
data/topics/<topic>/flashcards.json   topic author
data/topics/<topic>/story.json        topic author
data/topics/<topic>/audio.json        topic author
data/extra/traps.json                 strategist
data/extra/exam.json                  strategist
data/extra/strategy.json              strategist   (lessons.json schema, topic "strategy")
data/extra/trap-questions.json        strategist   (questions; ids "trap-q###", topic = real topic)
data/extra/audio.json                 strategist   (audio schema, topic "extra")
data/extra/glossary.json              strategist
data/signs/a-h.json, assets/signs/[A-H]*.svg     signs author 1
data/signs/j-l.json, assets/signs/[J-L]*.svg, assets/signs/OB*.svg   signs author 2
js/lib/scene.js (+ js/lib/scene-demo.html)       scene author
tools/tts/**, assets/audio/**, data/audio-index.json   audio engineer
index.html, css/**, js/app.js, js/core/**, js/views/** , manifest, sw.js, assets/icons/**   app authors (see docs/DEV.md once it exists)
```

### 3.1 Question (`questions.json` = JSON array)

```json
{
  "id": "priority-q001",
  "topic": "priority",
  "lesson": "priority-l02",
  "type": "single",
  "prompt": "You approach this junction. Who goes first?",
  "context": "There are no signs or markings.",
  "media": { "scene": { "...": "see 3.6" } },
  "options": ["The cyclist", "You", "The lorry"],
  "answer": 0,
  "explanation": "At an equal junction every driver coming from the right goes first. A cyclist is a driver too, so you wait.",
  "rule": "RVV 1990 art. 15",
  "trap": "driver-vs-road-user",
  "trapNote": "Many people think a car outranks a bicycle. Priority to the right covers all drivers.",
  "difficulty": 2,
  "tags": ["cyclist", "equal-junction"]
}
```

- `id`: `<topic>-q###` (3 digits, unique). `lesson`: id of the lesson that teaches it.
- `type` and matching `answer`:
  - `single` — `options` 2–4 strings; `answer` = index (0-based).
  - `yesno` — no `options`; `answer` = `true` (Yes) or `false` (No). Prompt must be a yes/no question.
  - `multi` — `options` 3–5 strings; `answer` = array of ≥2 indices, ascending. Prompt must say "Choose all that apply" style wording.
  - `number` — no `options`; `answer` = number; `unit` required ("km/h", "m", "mm", "‰", "years", "kg", "cm", "hours", "points", …). Only for exact legal numbers.
  - `order` — needs `media.scene`; `answer` = array of actor ids in the order they may go (all actors, or those listed in `"orderOf"`).
  - `pick` — needs `media.scene`; `answer` = actor id to tap (e.g. "Which vehicle must wait?" / "Who goes first?").
- `prompt`: ≤ 200 chars. `context` (optional): ≤ 240 chars of situation.
- `media` (optional): exactly one of `{ "sign": "B6" }`, `{ "signs": ["C1","C2"] }`, `{ "scene": {…} }`.
  Sign codes must exist in section 3.5's code list.
- `explanation`: 2–4 sentences: why the right answer is right **and** why the tempting wrong one is wrong.
- `rule`: the source, e.g. `RVV 1990 art. 15`, `Road Traffic Act 1994 art. 8`, `CBR`, `Vehicle Regulations`. Required.
- `trap`: one id from section 4, or `null`. `trapNote` required when `trap` is set (one sentence naming the trick).
- `difficulty`: 1 (recall), 2 (apply), 3 (tricky / combined rules).
- `tags`: 1–4 lowercase kebab-case strings.
- Shuffle-safe: never write "all of the above", "A and B", or refer to option position.
- Mix per topic (target **75** questions): ≥ 12 `yesno`, ≥ 6 `multi`, ≥ 6 `number` (where the
  topic has legal numbers), the rest `single`; `priority` must have ≥ 25 scene questions
  (`single`/`pick`/`order` with `media.scene`); every other topic ≥ 3 scene questions where
  natural and ≥ 10 sign questions where natural. At least 40% of questions carry a `trap`.
  Difficulty spread roughly 30% / 45% / 25%.
- Write the way CBR does: a concrete situation, then a short question. Distractors must be
  plausible beliefs of a real driver (especially a foreign one), never jokes.

### 3.2 Lessons (`lessons.json`)

```json
{
  "topic": "priority",
  "title": "Priority & junctions",
  "intro": "One or two sentences on why this topic decides exams.",
  "lessons": [
    {
      "id": "priority-l01",
      "title": "Priority to the right",
      "minutes": 4,
      "summary": "One-sentence takeaway.",
      "blocks": [
        { "type": "text", "md": "Plain explanation…" },
        { "type": "rule", "title": "The rule", "md": "…", "ref": "RVV 1990 art. 15" },
        { "type": "trap", "title": "Watch out", "md": "…", "trap": "driver-vs-road-user" },
        { "type": "mnemonic", "md": "…" },
        { "type": "sign", "codes": ["B6", "B7"], "md": "Caption." },
        { "type": "scene", "scene": { "...": "see 3.6" }, "md": "Caption." },
        { "type": "table", "headers": ["Where", "Limit"], "rows": [["Built-up area", "50 km/h"]] },
        { "type": "dutch", "terms": [ { "nl": "haaientanden", "en": "shark's teeth: give-way triangles on the road" } ] },
        { "type": "abroad", "md": "How this differs from many other countries…" }
      ],
      "quiz": ["priority-q001", "priority-q002", "priority-q003", "priority-q004", "priority-q005"]
    }
  ]
}
```

- 5–8 lessons per topic, ids `<topic>-l01`…; each 250–500 words in total, 5–10 blocks, at
  least one `rule`, one `trap` and one `dutch` block per lesson; `quiz` lists 5–8 question ids
  of that lesson (every question belongs to exactly one lesson via its `lesson` field).
- `md` is light markdown only: `**bold**`, `*italic*`, lines starting `- ` for bullets, blank
  line = new paragraph. No headings, links, HTML or images.

### 3.3 Flashcards (`flashcards.json` = JSON array)

```json
{ "id": "priority-f001", "topic": "priority", "lesson": "priority-l01",
  "front": "Who counts as a 'driver' for priority to the right?",
  "back": "All drivers: cars, motorcycles, mopeds, cyclists, riders… Not pedestrians.",
  "sign": "B6", "tags": ["definition"] }
```

- 40–50 per topic. `front` ≤ 140 chars, `back` ≤ 220 chars. `sign` optional. One fact per
  card. Prefer numbers, definitions, look-alikes and trap distinctions. Do **not** make plain
  "what does sign X mean" cards — the app generates those from the sign data.

### 3.4 Story chapter (`story.json`) and audio (`audio.json`)

Story bible (keep it consistent across chapters):

- Second person, present tense: **you** are an experienced driver who recently moved to the
  Netherlands and must pass the Dutch theory exam to get a Dutch licence.
- **Annie de Wit** — your neighbour, 68, retired CBR examiner, dry humour, drives an orange
  1974 DAF 66 she calls *Truus*. She bets you a home-made *appeltaart* that "someone who
  already drives" will fail the Dutch theory exam, then decides to coach you with a road
  trip through eight places (one per topic, see table in section 2), in topic order.
- **Sjoerd** — a cheerful bicycle courier who keeps turning up (comic relief; he is always
  technically in the right).
- Tone: warm, witty, never childish. Each chapter stands alone but may nod to the bet. The
  final chapter (law, Den Haag) ends the evening before the exam.
- No real brands except the DAF; no real people.

```json
{
  "topic": "priority", "chapter": 2, "title": "The Utrecht standoff", "location": "Utrecht",
  "teaser": "One sentence hook.",
  "scenes": [
    { "id": "priority-s01",
      "narration": ["Paragraph (40–90 words).", "Optional second paragraph."],
      "media": { "sign": "B6" },
      "choice": { "prompt": "What do you do?",
        "options": [
          { "text": "Wait for the cyclist from the right.", "correct": true,  "outcome": "What happens, then the rule in one sentence." },
          { "text": "Go: you are the bigger vehicle.",       "correct": false, "outcome": "What goes wrong, then the rule." } ] } }
  ],
  "debrief": ["Key takeaway 1", "Key takeaway 2", "Key takeaway 3"]
}
```

- 8–10 scenes; at least 6 scenes have a `choice` (2–3 options, exactly one `correct`); `media`
  optional (same shapes as questions). Scenes must teach the hardest points of the topic.

```json
{
  "topic": "priority",
  "episodes": [
    { "id": "priority-a01", "kind": "briefing", "title": "…", "summary": "One line.",
      "segments": [
        { "v": "A", "text": "Welcome back. Today: who goes first." },
        { "v": "B", "text": "And why your instincts from home might be wrong." },
        { "pause": 2 }
      ] }
  ]
}
```

- Two episodes per topic: `kind: "briefing"` (a two-host conversation that explains the topic
  the way a good radio feature would; 1,100–1,400 words) and `kind: "recall"` (rapid recall:
  host asks a question, `{ "pause": 4 }`, then the answer with a one-line reason; 25–30
  questions; 900–1,200 words). Host **A** = Annie (mentor), host **B** = the learner.
- Written for the ear and for a text-to-speech voice: no markdown, no lists, no brackets, no
  symbols. Write "kilometres per hour", "per cent", "metres". Spell numbers as digits
  ("50 kilometres per hour"). Sign codes are never read out — describe the sign instead.
  Dutch words: use few, and only common ones; the voice is English.
- Each segment `text` ≤ 400 characters (split long speeches into several segments).

### 3.5 Signs

Sign codes follow RVV 1990 Appendix 1 exactly as in the official catalogue
(`sources/pages/signs-*.png`): `A1`…`A5`, `B1`…`B7`, `C1`…`C23`, `D1`…`D7`, `E1`…`E13`,
`F1`…`F13`, `G1`…`G14`, `H1`, `H2`, `J1`…`J39`, `K1`…`K14`, `L1`…`L21`, with letter suffixes
where the catalogue has them (`C7a`, `C22a`, `G12a`, `L3a`, …), upper-case letter + digits +
lower-case suffix. Variants use a hyphen: `A1-30`, `A1-50`, `A1-80`, `C19-3.1m`, `E1-zone`.
Sub-plates: `OB…` codes chosen by signs author 2 (listed in `data/signs/j-l.json`).

`data/signs/<part>.json` = JSON array of:

```json
{ "code": "B6", "series": "B", "file": "assets/signs/B6.svg",
  "name": "Give way", 
  "meaning": "Give priority to drivers on the road you are joining or crossing.",
  "nl": "Verleen voorrang aan bestuurders op de kruisende weg",
  "shape": "triangle-down",
  "confusedWith": ["B7"],
  "tip": "One exam-relevant sentence: what people get wrong about this sign.",
  "exam": 3 }
```

- `name` ≤ 40 chars (used as quiz answer), `meaning` one or two sentences, `nl` the official
  Dutch description (short), `exam`: 1 (rare) – 3 (exam favourite).
- SVG files: `viewBox="0 0 200 200"` (wide signs may use `0 0 300 200`), no external
  references, no scripts, no embedded raster, no `<text>` relying on a web font (use paths or
  `font-family="Arial, Helvetica, sans-serif"` with `font-weight`), file size < 12 KB each.

### 3.6 Scenes (top-down junction diagrams)

A scene is drawn by `js/lib/scene.js`. North is up. Traffic drives on the right.

```json
{
  "center": "plain",
  "arms": {
    "N": { },
    "E": { "signs": ["B6"], "sharkTeeth": true },
    "S": { },
    "W": { "signs": ["B6"], "sharkTeeth": true }
  },
  "actors": [
    { "id": "A", "kind": "car", "you": true, "from": "S", "to": "N" },
    { "id": "B", "kind": "bicycle", "from": "E", "to": "W" },
    { "id": "C", "kind": "tram", "from": "N", "to": "S" }
  ],
  "alt": "Crossroads. You (car A) come from the south and go straight on. Cyclist B comes from the east on a road with shark's teeth. Tram C comes from the north."
}
```

- `center`: `"plain"` (default) or `"roundabout"`.
- `arms`: 3 or 4 of `N`, `E`, `S`, `W`. Per arm (all optional):
  - `surface`: `"paved"` (default) | `"unpaved"` | `"exit"` (an *uitrit*: driveway/exit with the
    pavement running across it) | `"erf"` (home zone exit) | `"cyclepath"`.
  - `signs`: array of sign codes shown to traffic **arriving from that arm** (max 2).
  - `sharkTeeth`: true | `stopLine`: true | `zebra`: true (pedestrian crossing across that arm).
  - `light`: `"red"` | `"amber"` | `"green"` | `"flashing-amber"` | `"off"`.
  - `priority`: true on the two (or more) arms that form the priority road (thicker edge lines).
  - `oneWay`: `"in"` | `"out"` (traffic only towards / away from the junction).
- `actors`: 1–5. Each: `id` (single capital letter A–E, shown as label), `kind`:
  `car` | `van` | `truck` | `bus` | `tram` | `motorcycle` | `moped` | `bicycle` | `pedestrian` |
  `tractor` | `horse` | `ambulance` | `police` | `fire`; `you`: true on at most one actor
  (by convention the learner comes from `S`); `from` + `to` = arms (must exist, must differ).
  - pedestrians instead use `"cross": "E"` (they cross that arm) and `"walk": "N"` | `"S"` | `"E"` | `"W"`.
  - `signals`: true = blue flashing lights **and** siren on (only then is it a priority vehicle).
  - `indicator`: `"left"` | `"right"` | `"none"` | `"wrong-left"`/`"wrong-right"` are not allowed;
    by default the indicator is derived from the turn. Use `"none"` for "forgot to signal".
  - Roundabout only: `"onRoundabout": true, "at": "S"` = already circulating, about to pass the
    `S` entry (no `from`); `to` = the arm where it leaves.
- `alt`: required. Full description in words (it is read by screen readers and by fact-checkers).
- Keep scenes simple: the question should have one clear, defensible answer.

### 3.7 Extra files (strategist)

`data/extra/traps.json`:
```json
[ { "id": "may-vs-must", "name": "May vs must", "nl": "mag / moet",
    "how": "How the trick works (2–3 sentences).",
    "beat": "How to beat it (1–2 sentences).",
    "examples": ["Short example question stem", "Another"] } ]
```
`data/extra/exam.json`:
```json
{ "questions": 50, "minutes": 30, "pass": 44,
  "blueprint": { "basics": 5, "priority": 9, "signs": 8, "speed": 6, "parking": 5, "hazards": 8, "vehicle": 5, "law": 4 },
  "typeMix": { "yesno": 12, "single": 26, "multi": 4, "number": 4, "scene": 4 },
  "notes": ["facts about the real exam day, each ≤ 160 chars"], "sources": ["url"] }
```
`data/extra/glossary.json`: array of `{ "nl": "uitgezonderd", "en": "except", "where": "sub-plates", "note": "optional" }` (150+ entries: every Dutch word a learner can meet on signs, sub-plates, road surfaces, in the exam booking and on the exam day).

## 4. Trap patterns (fixed ids)

`may-vs-must` · `stop-vs-park` · `overtake-vs-pass` · `driver-vs-road-user` · `exception-word` ·
`negation` · `absolute-words` · `number-swap` · `sign-lookalike` · `who-is-who` · `looks-safe` ·
`priority-illusion` · `home-country-habit` · `picture-detail` · `scope` · `rule-hierarchy`

- `may-vs-must`: allowed vs obliged.
- `stop-vs-park`: standing still for traffic / stopping briefly / parking are three things.
- `overtake-vs-pass`: overtaking moving traffic vs passing something stationary.
- `driver-vs-road-user`: pedestrians are road users, not drivers; cyclists are drivers.
- `exception-word`: except / unless / only / *uitgezonderd* / sub-plates change everything.
- `negation`: "not", "never", "is it forbidden…" flips the answer.
- `absolute-words`: always / never / all — usually (not always!) too strong.
- `number-swap`: nearly-right numbers (5 m vs 12 m, 0.2‰ vs 0.5‰).
- `sign-lookalike`: C1/C2, E1/E2, G11/G12a/G13, D-arrows, B3/B4/B5…
- `who-is-who`: tram, moped vs light moped vs speed pedelec, invalid carriage, motor vehicle.
- `looks-safe`: legal is not the same as sensible (and the reverse).
- `priority-illusion`: wide road, big vehicle, going straight or going fast gives no priority.
- `home-country-habit`: what an experienced foreign driver assumes wrongly.
- `picture-detail`: the answer hangs on a small detail (sub-plate, indicator, marking).
- `scope`: the rule applies only to some vehicles / only inside or outside built-up areas.
- `rule-hierarchy`: officer > traffic lights > signs > general rules.

## 5. Final report (every agent)

End with: files written, counts (lessons / questions by type / cards / scenes / episodes /
signs), validator result, every fact you were unsure about (with what you did), and anything
in this contract that blocked you.
