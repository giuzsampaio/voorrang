# Voorrang developer guide

No build step, no framework: ES modules, plain CSS, hash routing. Relative URLs only (the app is
served from a sub-path on GitHub Pages). No requests to other origins.

## Run and test

    python3 -m http.server 8101            # from the project root
    http://localhost:8101/index.html?fixture=1     # test content; ?fixture=0 turns it off
    node tools/smoke.mjs                   # Playwright walk-through, uses port 8101
    for f in tools/smoke*.mjs; do node $f; done   # every screen, one suite per area
    node tools/e2e.mjs                     # the real content under /voorrang/, incl. offline and update

Fixture mode (remembered for the browser session) reads `tools/fixtures/data/`, uses separate
storage keys and skips the service worker. The smoke test fails on console errors, exceptions,
horizontal overflow and unexpected 404s. Screenshots: `SHOTS=/some/dir node tools/smoke.mjs`.

`e2e.mjs` works on a temporary copy (port 8120, `PORT=`), serves it under `/voorrang/` and runs
four phases (`PHASES=journey,dark,bank,offline`): a first session through every screen, the same
screens dark at 360 px, every question, lesson page and story scene, and the service worker
(offline, a broken deploy, an update). Content problems go to `data-problems.md` (`PROBLEMS=`),
screenshots to `SHOTS=`.

## Deploy (GitHub Pages)

    node tools/validate.mjs                # content: must report 0 errors
    node tools/build-sw.mjs                # ALWAYS after any change to app, data or signs
    for f in tools/smoke*.mjs; do node $f || break; done
    node tools/e2e.mjs
    node tools/build-sw.mjs                # once more if anything changed since
    git add -A && git commit && git push

Keep `.nojekyll` (without it Pages drops `js/views/_stub.js` and the install fails). The phone
shows "Update available" on the next start; the new version runs after a tap on Reload. A deploy
that is incomplete or was not rebuilt fails to install: the old version keeps working and the
next start tries again.

## Rules
- Do not edit core files (`index.html`, `css/{tokens,base,components}.css`, `js/app.js`,
  `js/core/*` except your own `player.js`, the four core views). Ask for a change instead.
- One view per file in `js/views/`; extra styles in `css/<name>.css`, loaded with `loadCss`.
- Learning state changes only through `progress.js`. View-only state goes under `view.<name>`.
- Build DOM with `h()`; never put content into `innerHTML`.

## Adding a view

Create the file; the route already exists (until then a "coming soon" stub shows).

| route | file | route | file |
|---|---|---|---|
| `#/practice` | practice.js | `#/story?topic=` | story.js |
| `#/quiz?mode=quick\|due`, `?mode=topic&topic=` | quiz.js | `#/traps` | traps.js |
| `#/exam` | exam.js | `#/glossary` | glossary.js |
| `#/cards?topic=` | flashcards.js | `#/audio` | audio.js |
| `#/signs` | signs.js | `#/stats` (tab "Me") | stats.js |
| `#/signgame` | signgame.js | `#/settings` | (core) |

```js
import { h, mount, loadCss } from '../core/ui.js';
export default {
  title: 'Flashcards',                  // string or (params) => string
  async render(root, params, ctx) {     // root: empty <div class="screen"> (flex column with gap)
    await loadCss('css/flashcards.css');
    if (!ctx.isActive()) return;        // check after every await
    ctx.onCleanup(() => {/* stop timers, listeners, speech */});
    return () => {};                    // optional cleanup, same effect
  },
};
```

`params`: query parameters as strings, plus `id` = first path segment after the route name.

`ctx`: `route`, `args`, `params`, `navigate(hash, {replace})`, `back()`,
`setTitle(title, sub)`, `setActions(...nodes)`, `setBack(hrefOrFn)`, `setFocus(bool)` (hides tabs
and mini player: use while an exam, quiz or game runs), `onCleanup(fn)`, `isActive()`,
`setLeaveGuard(fn)`.

**Leave guard.** `ctx.setLeaveGuard(() => unsaved ? { title, body, ok, cancel } : null)`: when the
hash changes away (Android Back, a link) and `fn` returns options, the router steps back to the
view, asks with `ui.confirm(options)` and only leaves on yes. `navigate(…, { replace: true })` is
not guarded. A view that leaves on its own after asking must make `fn` return null first. It cannot
stop Back from closing the app when the view is the first history entry (a home-screen shortcut).

The router draws the top bar (with Back on every screen that is not a tab). Export `bar: false`
to draw your own with `ui.appBar()`. Changing the query (`navigate('#/quiz?mode=due')`)
re-renders the view. A "Me" screen should link to `#/settings`.

`js/core/player.js` is imported once at boot (optional). Render into `#miniplayer`; empty = hidden.
`sw.js` is registered at boot (not in fixture mode). `manifest.webmanifest` and icons are linked by
`index.html` (add nothing there; ask if you need more tags).

## progress.js (`import * as progress from '../core/progress.js'`)

Call `await progress.ready()` once before showing mastery, readiness or lesson lists.
Every `record…/…Done` call returns `{ xp, levelUp, achievements }`; pass it to `ui.celebrate()`.

- `recordAnswer({question, correct, mode, ms})` (+ `first, box, due`); mode: 'quiz','review','trap',…
- `recordCard(cardId, 'again'|'hard'|'good'|'easy')` (+ `box, due`)
- `previewCard(cardId, grade)` → `{box, due, ms}` without recording; `undoCard()` takes back the
  latest `recordCard` (XP, streak, counters, achievements) if nothing else was recorded since, and
  returns its card id or null
- `gameRound({game, correct, total})`: a finished mini-game round (`trick`, `words`, `sign-name`,
  `sign-find`, `sign-duel`, `sign-blitz`). 2 XP plus 1 per right answer, at most 12; `sign-*` games
  get only the 2 (each answer already earns through `recordSign`). Nothing when `total` is 0
- `recordSign(code, correct)` (+ `known`: two right in a row), `signSeen(code)`, `signStats(code)`,
  `signKnown(code)`, `signsKnown()`
- `lessonDone(id, {score,total})` → `stars 0–3`; `lessonState(id)`, `nextLesson()`, `lessonList()`
- `storyDone(topic, {score,total})`, `storyState(topic)`
- `audioProgress(episodeId, seconds)`, `audioDone(episodeId)`, `audioState(episodeId)`
- `examDone({correct,total,byTopic,durationMs,answers:[{question,correct,response,ms}]})` →
  `pass, passMark`. It records every answer itself: do not also call `recordAnswer`
  (`record:false` to skip). `exams()` (oldest first; answers kept for the last ten), `examInfo()`
- `dueQuestions(qs, limit)`, `weakQuestions(qs, limit)`, `mistakes(qs)`, `unseenQuestions(qs, limit)`,
  `questionStats(id)`, `dueCount()` → `{questions,cards,total,mistakes}`
- `dueCards(cards, limit, {fresh})` (due first, then new), `cardCounts(cards)`, `cardStats(id)`
- `mastery(topic)` 0–1, `coverage(topic)`, `questionCount(topic)`, `readiness()` 0–100,
  `readinessDetail()` → `{score,band,label,practice,mock,mocks,answered,byTopic[],predicted,passMark,questions,passPct}`
- `trapStats()` → 16 × `{id,name,n,right,wrong,accuracy,recent,drilled}`
- `level(xp?)`, `streak()`, `today()`, `history(days)`, `summary()`, `achievements()`
- `settings()`, `setSetting(key, value)`, `examCountdown()`, `setOnboarded()`, `starsFor()`, `XP`, `INTERVALS`

**Scheduling.** Leitner boxes 1–6 with intervals 0, 1, 3, 7, 16, 35 days. A wrong answer goes to
box 1; a right answer moves up only if the item was due. An open mistake = wrong at least once and
not yet right twice in a row.

**Readiness.** Per topic `recent` = share right of the last 30 answers, `firstTry` =
firstRight / (first + 6), `cov` = share of questions seen;
`expected = cov × recent + (1 − cov) × firstTry`. `practice` = Σ blueprint weight × expected
(weights from exam.json). Score = `min(practice, 0.85)` with no mock exam, else
`0.65 × practice + 0.35 × mock` (last three mocks weighted 3, 2, 1). Times 100.

**Streak.** Any XP counts as a study day; one missed day per 7 is forgiven automatically.

## data.js (`import * as data from '../core/data.js'`)

All async, cached, never throw (missing file → empty value):
`topics()`, `lessons(topic|'strategy')` → `{topic,title,intro,lessons[]}`, `lesson(id)` (+ `topic,
index, count, prev, next`), `allLessons()`, `strategy()`, `questions(topic)`, `trapQuestions()`,
`allQuestions()`, `question(id)`, `questionsById(ids)`, `flashcards(topic)`, `allFlashcards()`,
`story(topic)` (or null), `audio(topic|'extra')` → `{topic,episodes[]}`, `allAudio()`,
`audioIndex()`, `signs()`, `sign(code)`, `traps()` (always 16), `trap(id)`, `exam()`, `glossary()`.
Sync: `signSync(code)`, `signUrl(code)`, `topicOf(id)`, `topicMeta(id)`, `TOPICS`, `TOPIC_IDS`,
`TRAPS`. Use `data.url('assets/audio/x.mp3')` for any other content file so fixtures work.

## store.js

`get(path?, fallback)`, `set(path, value)`, `update(fn)` or `update(path, fn)`, `subscribe(fn)`
(returns unsubscribe), `flush()`, `exportFile()`, `importFile(file)`, `reset()`. One document in
`localStorage['voorrang:v1']`; add migrations in `migrate()`. Objects returned by `get` are live:
do not mutate them.

```js
const saved = store.get('view.cards.topic', 'priority');
store.set('view.cards.topic', 'speed');
```

## ui.js

DOM: `h('button.btn.x', {onClick, dataset, style, 'aria-label'}, ...children)` (null/false are
skipped), `s()` for SVG, `mount(root, ...nodes)` (prefer it over `replaceChildren`, which prints
`false`). Text: `md(text)`, `mdInline(text)`, `prose(text)`, `plural(n,'card')`, `pct(0.5)`,
`fmtDate(d)`, `fmtDuration(ms)`, `fmtClock(ms)`.

- `button(label, {variant:'primary'|'secondary'|'ghost'|'danger'|'blue', size:'sm'|'md'|'lg', icon, iconEnd, block, href, onClick, disabled, class, label})`
- `iconButton(icon, {label, onClick, href})`, `card({tone:'plain'|'sunken'|'blue'|'brand'|'outline', href, onClick, class}, ...kids)`
- `chip(label, {icon, tone, href, onClick, active})`, `topicBadge(topicId, {size})`, `iconBadge(icon, {tone, size})`
- `row({lead|icon, tone, title, sub, end, chevron, href, onClick})` inside `h('div.list')`; `sectionTitle(text, {sub, action:{label,href}})`
- `segmented({options:[{value,label,icon}], value, onChange, label})`, `toggle({checked, onChange, label})`
- `progressBar(0–1, {tone, thin, label})` and `ring(0–1, {size, stroke, tone, label}, ...centre)`, both with `.set(v)`
- `stat({value,label,icon,tone,sub})`, `stars(n)`, `callout({tone:'info'|'rule'|'trap'|'tip'|'good'|'bad', title, body})`
- `empty({icon,title,body,action:{label,href|onClick}})`, `skeleton({lines}|{height})`
- `appBar({title, sub, back, close, actions, center})`
- `signImg(code, {size, alt})`, `signCard(code, {size, name, href})`
- `sceneFigure(spec, {interactive, onActorTap, caption})`; `await fig.ready` →
  `{svg, setState(id,'selected'|'correct'|'wrong'|''), setBadge(id,text), play(ids), reset()}` or null
- `dialog({title, body, icon, tone, actions:[{label,value,variant}], dismissable})` → Promise of value;
  `confirm({title, body, ok, cancel, danger})` → boolean; `sheet({title, content, actions})` →
  `{el, close(v), closed}`. Never use `alert`/`confirm` of the browser.
- `toast(message, {icon, tone:'neutral'|'good'|'bad'|'brand', title, ms, action})`
- `confetti()`, `xpBurst(n, {at})`, `celebrate(progressResult, {at, quiet})`
- `haptic('tap'|'select'|'correct'|'wrong'|'success')`, `sound('tap'|'select'|'correct'|'wrong'|'xp'|'flip'|'complete'|'level')`
- `speak(dutchText)`, `speak.available()`, `speak.watch(fn)`; `onSwipe(el, {left, right})` → cleanup;
  `loadCss(path)`, `reducedMotion()`
- `icon(name, {size, stroke, class, label})`; names are the keys of `ICONS` in `js/core/icons.js`.

## question.js

```js
const q = mountQuestion(container, question, {
  mode: 'learn',          // 'learn': locks and explains · 'exam': selection only, changeable
  shuffle: true,          // or a number = seed (keeps the order when an exam re-shows it)
  initial, revealed,      // earlier response; revealed shows feedback at once (review)
  onAnswer: ({ correct, response, ms }) => {},   // learn: once · exam: on every change
  onNext, nextLabel,      // learn: sticky Next button after the feedback
});
q.getResponse(); q.isAnswered(); q.reveal(); q.focus(); q.destroy();
```

Also exported: `isCorrect(question, response)`, `isComplete(question, response)`,
`answerText(question)`, `parseNumber(text)`. Responses: option index, boolean, index array, number,
actor id, actor id array. The host records answers; `ms` counts from mounting. In exam mode score
with `isCorrect` at the end. The component replaces the container's content.

## CSS

Tokens (`css/tokens.css`, light and dark): `--paper --surface --surface-2 --surface-3 --line
--line-strong --ink --ink-2 --ink-3 --brand --brand-soft --brand-ink --on-brand`; `--blue --red
--yellow --green`, each with `-soft` and `-ink`; `--sign-blue --sign-red --sign-yellow`;
`--r-xs|sm|md|lg|xl|pill`, `--shadow-1|2|3`, `--s-1…10`, `--gutter`, `--fs-xs…3xl`, `--ease-out`,
`--fast|med|slow`, `--dock-h`, `--bar-h`, `--safe-top|bottom`.

Reusable classes: `.plate` (blue direction sign), `.card`, `.list` + `.row`, `.sect`, `.chip`,
`.stat`, `.prose`, `.field` + `.input`, `.form`, `.actionbar` (sticky bottom buttons, make it the
last child of the screen), `.actionbar--stack`, `.vh` (screen reader only), `.tnum`.

Touch targets at least 44 px; test at 360 px in both themes; dark mode is
`:root[data-theme='dark']` (do not use `prefers-color-scheme`); animations are switched off
globally for reduced motion, but check `reducedMotion()` for JS-driven ones.
