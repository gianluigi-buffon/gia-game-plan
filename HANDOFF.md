# Gia's Game Plan — Project Handoff

A personal planner web app for Gia, shared live with her mum Christabel. Pure static web app (HTML/CSS/vanilla JS) on **free GitHub Pages**, backed by **Firebase** (Auth + Firestore). No build step, no server. Modelled on Jake's Game Plan (`jakesamuel2011-a11y/game-plan`); don't change Jake's repo or Firebase project from here.

---

## 🔗 Key links

- **Code:** https://github.com/gianluigi-buffon/gia-game-plan (Christabel's account `Christabelsingh` has write access; Claude pushes with `gh` as that account)
- **Live app (once Pages is on):** https://gianluigi-buffon.github.io/gia-game-plan/
- **Firebase:** its own project (not Jake's `jake-challenge-2026`), set up per README Part A.

## 👤 Logins

Two Firebase Auth (Email/Password) users: Gia and Christabel. Emails live in **one place in code**, the `PEOPLE` map in `firebase-config.js`, plus the live security rules in the Firebase console. Christabel sees the parent-only Revision "parent check". Passwords are never stored in this repo.

> The repo is **public** (free GitHub Pages needs that), so keep personal details out of these notes. App data lives in Firebase, readable only by the two logins.

---

## 🚀 Making changes & deploying

1. Work on a **branch**, test in demo mode (below), then ask Christabel before merging to `main` (main is live).
2. **Bump the cache-busters** whenever a file changes, or browsers keep the old copy:
   - `index.html`: `styles.css?v=NN`, `app.js?v=NN`
   - `app.js`: imports of `planner.js?v=NN`, `revision/revision.js?v=NN`, `revision/syllabus.js?v=NN`
   - `revision/revision.js`: imports of `syllabus.js?v=NN` (must match app.js's) and `packview.js?v=NN`
   - pack JSON changes: `PACK_VERSION` in `revision/syllabus.js`
3. After deploying, check the live `index.html` serves the new version numbers.

### Current cache-buster versions
- `styles.css?v=12`, `app.js?v=45`, `timetable.js?v=1`, `planner.js?v=3`, `revision.js?v=22`, `syllabus.js?v=19`, `packview.js?v=4`

## 🧪 Testing without logging in (demo mode)

`python3 -m http.server 8767` from the repo root (or the `gia-game-plan` entry in `.claude/launch.json`, port 8767 since another project uses 8765 on this Mac), then `http://localhost:8767/?demo=gia` or `?demo=mum`. An import map in `index.html` swaps the three Firebase modules for `dev/mock/*.js`: an in-browser database saved to localStorage (`gia-demo-db`) with live updates. Only on localhost with `?demo`. "Log out" in demo wipes the demo data. There is no Node on this Mac: the email scripts were checked by running them in the browser against the demo data with stubbed `firebase-admin`/`nodemailer`; test for real with **Run workflow** on GitHub.

---

## 🗂️ File map

- `index.html`: markup, tabs, login screen, demo-mode import map, cache-busters.
- `styles.css`: plum and gold (puppy 🐶 logo) theme (CSS variables at the top), mobile-first.
- `app.js`: Firebase wiring, auth, live subscriptions, all tabs, dashboard, progress/badges, quotes.
- `timetable.js`: Gia's Grade 7 school timetable (subjects and times only, no school or teacher names: public repo). Shown in the Today tab (lessons inside the School block + a weekly card) and used by Homework's 'Due: next lesson' buttons. `hw` links a lesson to a subject key.
- `workout-plan.js`: the SWCCI Advanced Martial Arts Performance Programme as data (Mon–Fri sessions, intensity, 4-week wave, progressions, recovery, joint-aware table, weekly tests). `workout.js`: the 💪 Workout tab, shared by both logins: a week grid with a row each for Gia and Christabel (each ticks only their own row; ◐ = started), the day's session with a tick, a value box (time or reps) and, for timed items, a ⏱ stopwatch on every exercise, a whole-workout timer (Start / Finish saves the minutes), the wave week, a weekly six-test check per person, streaks. The programme's sentence naming specific knee/heel conditions is NOT in the repo (public): it lives in Firestore `meta/workout_private.jointIntro` and shows in the joint-aware notes. Workouts don't count toward Gia's weekly score; they show on Home and in the digest.
- `planner.js`: **pure** daily-plan builder (`dayTemplate()` = Gia's week). No Firebase.
- `firebase-config.js`: Firebase web keys (empty until Part A is done; the login screen then shows a "not connected" note) + `PEOPLE`.
- `firestore.rules`: rules template with placeholder emails.
- `revision/syllabus.js`: **edit this to add subjects and topics**. The subject list also feeds the Homework subject picker. Subjects (Nov 2026): main group Maths, Science, Humanities, English, planned around Cambridge IGCSE at Core tier (she is in Grade 7 and sits IGCSE in Grade 10): each has an IGCSE paper-format guide and an "IGCSE skills to build" unit of skill topics. Hindi and Kannada: a simple "Language practice" plan (vocabulary, grammar, reading, writing) with revision tips. Art: Homework only (`revise: false`), no revision. `HW_SUBJECTS` = all seven; `SUBJECTS` = revision subjects. Revision goal (`REVISION_GOAL`): 2 rounds of every topic by 31 Jan 2027, confirmed by Christabel. Add chapter topics to each subject as school covers them. Humanities History = NCERT Our Pasts II, older 10-chapter edition (ids hist7-ch01…ch10); all ten checklists checked against her chapter PDFs (Ch 5 from a 2019-20 PDF, Nov 2026). Also in Humanities: NCERT Geography 'Our Environment' Class 7 (geo7-ch01…ch09) and Subhadra Sen Gupta's 'A Children's History of India' (chi-a01…a09 Ancient, chi-m01…m09 Medieval, chi-b01…b09 British, chi-i01…i04 Independent), from the contents pages. Geography checklists and practice pack `geo7-ncert.json` were written from her PDF (2018-19 edition; its extra 'Life in the Temperate Grasslands' chapter is left out because her printed book has 9 chapters). Children's History checklists follow the book's own section headings (read from an online copy, Nov 2026); practice pack `chi-history.json` covers the whole book (units a01–a09, m01–m09, b01–b09, i01–i04), written from that online copy. Practice pack `revision/packs/history7-our-pasts-2.json` (units ch01–ch10: flashcards, MCQ quiz, 4- and 6-mark exam questions with model answers, timeline), written from her chapter PDFs. Bump `PACK_VERSION` when it changes. Maths = Cambridge Lower Secondary Mathematics Learner's Book 8 (CUP 2nd ed., Byrd/Byrd/Pearce): topics math8-u01…u16 + pack `math8-cup.json`. Science = Cambridge Lower Secondary Science Learner's Book 7 (CUP 2nd ed., Jones/Fellowes-Freeman/Smyth): topics sci7-u1…u9 + pack `sci7-cup.json`. Maths and Science checklists now list each book's numbered sub-topics, from her contents pages (Nov 2026). English = Cambridge Lower Secondary English Learner's Book 7 (CUP 2nd ed.): topics eng7-u1…u9 from her contents page (reading texts, writing tasks, language focus, speaking) + pack `eng7-cup.json` (language terms, text-type features, short writing tasks with model answers; written from the contents page, not the book's text). In every subject the textbook topics come first, then 'IGCSE skills to build'.
- `revision/revision.js`, `revision/packview.js`: the Revision tab and practice-pack renderer, ported from Jake's app (Nov 2026 version, with study sessions, Submit, marking) plus Gia's changes: local dates, subject groups in the nav and overview, optional subject `guide`, a "no topics yet" pace card, and **several books at once**: the practice page has a Books row (only the books of the subject she's in: Humanities has three; hidden when a subject has one book); picking more than one merges them (`mergeBooks`) with chapters grouped under each book, item keys `<packId>::<key>`, and every save split back into each book's own `revpractice/{packId}` (quiz attempts carry `byUnit` scores so a mixed quiz is filed per book).
- `scripts/send-digest.mjs`, `scripts/send-monthly.mjs`, `scripts/send-session-email.mjs` + `.github/workflows/digest.yml` (Wed & Sun 13:30 UTC = 7pm IST), `monthly.yml` (1st of month), `session-email.yml` (every 15 min: emails Christabel each finished study session once, with Gia's answers ready to paste into Claude). Workflow files can't be pushed with the `gh` token (no `workflow` scope): add or edit them in the GitHub web UI as Gia.
- `dev/mock/`: demo-mode stand-ins for Firebase.

---

## 🔥 Firestore data model

- `homework` {subject (a syllabus subject key), task, due, mins, status (todo|done), addedBy, doneBy, doneAt}
- `creations` {title, type (Sketch|Mixed media|Poem|Short story|Other), emotion, doneOn (YYYY-MM-DD, "" = in progress), next, wins, substack (bools), skill, addedBy, createdAt}
- `wushulog/{YYYY-MM-DD}` {date, status (attended|missed|cancelled|rescheduled), reason, note, madeUp, madeUpOn, toDate, from, to, by}
- `wushuevents` {name, date, location}: gradings and competitions
- `routines` {title, kind:"practice"} + `dailylog/{YYYY-MM-DD}` {routineId: {by}}: home practice ticks
- `books` {title, author, status (reading|want|finished), startedOn, finishedOn, rating}
- `readinglog/{YYYY-MM-DD}` {mins, by}
- `workoutlog/{YYYY-MM-DD}` {gia:{done, at, note, mins, startedAt, items:{"<section>-<row>":{ok, v, at}}}, christabel:{…}} (each person's entry is always written whole; item keys follow the order in workout-plan.js, so don't reorder exercises) · `workouttests/{weekMonday}` {gia:{horse, plank, front, side, pushups, balance, notes}, christabel:{…}} · `meta/workout` {start: Monday the 4-week wave began} · `meta/workout_private` {jointIntro}
- `holidays` {from, to, name}
- `weeklog/{weekMonday}` {pillarsMet, rating, onTarget, wushu, revision, creations, readingDays}: drives streaks, badges, belts, emails
- Revision: `revprogress/{topicId}`, `revsessions`, `revtests`, `revpractice/{packId}` {answers, cards, cardLog, quizzes, drills, done (Submitted), sent (already sent for marking)}, `meta/revision_v1`
- `studysessions` (one subject per session, picked at Start; Christabel's choice so timings stay clear) {by, date, start, end, mins, subjects[], status running|done, conf, notes, answers, answersBy, grades{subject:gradeId}, practice{subject:{quizzes, cards, notYet}}, emailed}: Gia's timed study sessions (Start / End bar on every Revision page and in Progress). While one runs, model answers are hidden. Ending it puts her new answers into one `revgrade` set per subject. Sessions of 20+ min count toward the weekly revision target. A session open longer than 3 hours (`LONG_SESSION`, she forgot to end it) shows a warning, and ending it leaves the minutes blank for her to type the real time (no more automatic 240).
- `revgrade` {sessionId, subject, date, by, items[{q, marks, answer, guide}], prompt, practice, status waiting|graded, feedback, score}: Christabel copies `prompt` into Claude and pastes the feedback and score back (Revision ▸ Ready to grade, or Progress ▸ Study sessions).
- `meta/seeded`: first-run flag; its timestamp is the app start date (Wushu classes before it only count if marked)

## ⏰ Gia's schedule rules (planner.js)
School 6:30am–4:15pm. Wushu Mon/Wed/Fri 5–6:30pm (a missed/cancelled/rescheduled class frees that slot for study). Wake up 6am. Reading + wind-down 9:15–9:30pm, lights out 9:30pm. Weekdays + Saturday morning for work; Saturday afternoon + Sunday free.

## ⭐ Progress rules
Weekly targets: homework on time · 1 creation finished · Wushu = attended ≥ classes held that week (cancelled ones don't count; made-up ones do) · 2 revision rounds (counts as met until revision topics exist). Score /10 = 2.5 per target (partial credit for creations, Wushu, revision). Star badges: First Spark (first on-target week), Rising Star (3 wks), Supernova (10/10), Constellation (6 wks). Gem levels Pearl / Jade / Sapphire / Ruby / Diamond at 20/40/60/80/100% of overall goals (internal keys still firstbow/stance/perfect/dragon and white…black): creations 29, homework on time 100, Wushu classes 60, revision 30.

## ✅ Setup status (16 Nov 2026)
- Firebase connected, logins and rules live; browser API key restricted to the Pages site, `gia-plan-2026.firebaseapp.com` and `localhost:8765` (checked: other sites get "referer blocked").
- Email secrets added (Part C); a manual digest run sent successfully.

## ⏳ Waiting on Christabel
- Optional links: Next, weekly wins document, Substack

## ⚠️ Gotchas (from Jake's app)
- Always bump cache-busters.
- Every `$("id").onclick = …` at load needs its element in `index.html`, or the whole script stops.
- Define top-level helper `const`s before load-time code uses them.
- Topic ids and subject keys are permanent (progress is stored by them).
- One-time data changes use a `meta/<name>_v1` flag doc.
