// =============================================================
//  workout.js — the 💪 Workout tab: the SWCCI programme (workout-plan.js),
//  shared by both logins. Each person ticks their own days; both see both.
//
//  Firestore:
//    workoutlog/{YYYY-MM-DD}   { <person>: { done:true, at, note } }   person = "gia" | "christabel"
//    workouttests/{weekMonday} { <person>: { horse, plank, front, side, pushups, balance, notes, at } }
//    meta/workout              { start: "YYYY-MM-DD" }  Monday the 4-week wave started (first tick)
//    meta/workout_private      { jointIntro }           the programme's note on specific conditions
//                                                       (kept out of this public repo)
// =============================================================
import { PROGRAMME, DAYS, INTENSITY, WAVE, WAVE_NOTE, PROGRESSIONS, RECOVERY, JOINTS, TESTS, TESTS_NOTE, SUCCESS } from "./workout-plan.js?v=1";

const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayStr = () => ymd(new Date());
const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return ymd(d); };
const mondayOf = (s) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
const dow = (s) => new Date(s + "T12:00:00").getDay();
const fmt = (s, o = { weekday: "short", day: "numeric", month: "short" }) => new Date(s + "T12:00:00").toLocaleDateString("en-GB", o);

let DB, F, ME, PEOPLE, root, ON_CHANGE = () => {};
const W = { log: new Map(), tests: new Map(), start: null, jointIntro: "" };
const ui = { week: null, day: null, testsFor: null, sw: null }; // sw = running stopwatch { k, date, start }

// People in a fixed order: Gia first, then the parent. Key = lower-case first name.
const people = () => Object.entries(PEOPLE).map(([email, name]) => ({ email, name, key: name.toLowerCase(), emoji: name === "Gia" ? "🐶" : "👩" }))
  .sort((a, b) => (a.name === "Gia" ? -1 : b.name === "Gia" ? 1 : 0));
const meKey = () => (PEOPLE[ME()?.email] || "").toLowerCase();
const didOn = (date, key) => !!W.log.get(date)?.[key]?.done;

export function initWorkout({ db, fs, me, people: P, el, onChange }) {
  DB = db; F = fs; ME = me; PEOPLE = P; root = el; ON_CHANGE = onChange || ON_CHANGE;
  ui.week = mondayOf(todayStr()); ui.day = dow(todayStr()); ui.testsFor = meKey();
  F.onSnapshot(F.query(F.collection(DB, "workoutlog")), s => { W.log = new Map(s.docs.map(d => [d.id, d.data()])); render(); ON_CHANGE(); });
  F.onSnapshot(F.query(F.collection(DB, "workouttests")), s => { W.tests = new Map(s.docs.map(d => [d.id, d.data()])); render(); });
  F.onSnapshot(F.doc(DB, "meta", "workout"), s => { W.start = s.exists() ? s.data().start : null; render(); });
  F.onSnapshot(F.doc(DB, "meta", "workout_private"), s => { W.jointIntro = s.exists() ? s.data().jointIntro || "" : ""; render(); }, () => {});
}

// ---------- read API (dashboard, Today) ----------
export function workoutWeek(key, monday = mondayOf(todayStr())) {
  let n = 0; for (let i = 0; i < 7; i++) if (didOn(addDays(monday, i), key)) n++; return n;
}
export const workoutDoneToday = (key) => didOn(todayStr(), key);
export function waveWeek(date = todayStr()) {
  if (!W.start) return null;
  const weeks = Math.floor((new Date(mondayOf(date) + "T12:00:00") - new Date(W.start + "T12:00:00")) / (7 * 864e5));
  if (weeks < 0) return null;
  return { ...WAVE[weeks % 4], cycle: Math.floor(weeks / 4) + 1 };
}

// ---------- writes ----------
// My entry for a day: { done, at, note, mins, startedAt, items: { "<section>-<row>": { ok, v, at } } }.
// Always written whole, so it behaves the same with Firestore's deep merge and the demo's shallow one.
const myEntry = (date) => W.log.get(date)?.[meKey()] || {};
async function saveEntry(date, entry) {
  const key = meKey(); if (!key) return;
  W.log.set(date, { ...(W.log.get(date) || {}), [key]: entry }); // show it straight away
  await F.setDoc(F.doc(DB, "workoutlog", date), { [key]: entry }, { merge: true });
  if (!W.start && (entry.done || Object.values(entry.items || {}).some(x => x.ok)))
    await F.setDoc(F.doc(DB, "meta", "workout"), { start: mondayOf(date) }, { merge: true }); // the wave starts on the first week anyone trains
}
async function setDone(date, on, extra = {}) {
  const cur = myEntry(date), now = new Date().toISOString();
  await saveEntry(date, on ? { ...cur, ...extra, done: true, at: now, startedAt: null } : { ...cur, done: false, at: now });
}
async function setItem(date, k, patch) {
  const cur = myEntry(date), items = { ...(cur.items || {}) };
  items[k] = { ...(items[k] || {}), ...patch, at: new Date().toISOString() };
  await saveEntry(date, { ...cur, items });
}
async function saveTests(week, vals) {
  const key = meKey(); if (!key) return;
  await F.setDoc(F.doc(DB, "workouttests", week), { [key]: { ...vals, at: new Date().toISOString() } }, { merge: true });
}

// ---------- rendering ----------
let pending = false;
function render() {
  if (!root || !ME()) return;
  // Don't redraw under someone typing a note or a test score; redraw when they leave the box.
  const a = document.activeElement;
  if (a && root.contains(a) && a.tagName === "INPUT") {
    if (!pending) { pending = true; a.addEventListener("blur", () => { pending = false; render(); }, { once: true }); }
    return;
  }
  const t = todayStr(), mine = meKey();
  const open = new Set([...root.querySelectorAll("details[data-k]")].filter(d => d.open).map(d => d.dataset.k)); // keep sections open across redraws
  const wave = waveWeek();
  const ppl = people();
  const wk = ui.week;

  // Header + wave
  let html = `<h2>💪 Workout</h2>
    <p class="muted small">${esc(PROGRAMME.title)} · ${esc(PROGRAMME.by)}<br>${esc(PROGRAMME.sub)}</p>
    <div class="card wo-wave">${wave
      ? `<b>📈 Week ${wave.n} of 4: ${esc(wave.name)}</b>${wave.cycle > 1 ? ` <span class="muted small">(cycle ${wave.cycle})</span>` : ""}<div class="small" style="margin-top:4px">${esc(wave.aim)}. ${esc(wave.how)}</div>`
      : `<b>📈 4-week wave</b><div class="muted small" style="margin-top:4px">Starts the week either of you ticks your first workout. Week 1 is Foundation: use the listed volume and note quality, effort and any discomfort.</div>`}</div>`;

  // This week grid
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(wk, i));
  const cell = (date, p) => {
    const d = dow(date), done = didOn(date, p.key), future = date > t, isMe = p.key === mine;
    const part = !done && Object.values(W.log.get(date)?.[p.key]?.items || {}).some(x => x.ok);
    const label = done ? "✅" : part ? "◐" : d === 0 ? "😴" : d === 6 ? "○" : future ? "" : "·";
    const title = `${p.name} · ${fmt(date)}${done ? " · done" : ""}${W.log.get(date)?.[p.key]?.note ? " · " + W.log.get(date)[p.key].note : ""}`;
    return `<td class="wo-c${done ? " on" : ""}${date === t ? " today" : ""}${isMe && !future && d !== 0 ? " mine" : ""}" ${isMe && !future && d !== 0 ? `data-tick="${date}"` : ""} title="${esc(title)}">${label}</td>`;
  };
  const isThisWeek = wk === mondayOf(t);
  html += `<div class="card">
    <div class="row-between"><b>🗓️ ${isThisWeek ? "This week" : `Week of ${fmt(wk, { day: "numeric", month: "short" })}`}</b>
      <span><button class="btn tiny ghost" data-wk="-7" type="button">‹</button> ${isThisWeek ? "" : `<button class="btn tiny ghost" data-wk="0" type="button">This week</button> `}<button class="btn tiny ghost" data-wk="7" type="button" ${isThisWeek ? "disabled" : ""}>›</button></span></div>
    <div class="wo-scroll"><table class="wo-grid"><thead><tr><th></th>${days.map(s => `<th class="${s === t ? "today" : ""}">${fmt(s, { weekday: "short" })}<div class="muted">${fmt(s, { day: "numeric" })}</div></th>`).join("")}<th>Total</th></tr></thead>
    <tbody>${ppl.map(p => `<tr><th class="wo-who">${p.emoji} ${esc(p.name)}</th>${days.map(s => cell(s, p)).join("")}<td class="wo-tot">${workoutWeek(p.key, wk)}/5</td></tr>`).join("")}</tbody></table></div>
    <div class="muted small">Tap a day in your own row to tick or untick it. ✅ done · ◐ started · ○ Saturday is optional · 😴 Sunday is rest.</div>
    <div class="small" style="margin-top:6px">${monthLine(ppl)}</div>
  </div>`;

  // The chosen day of the week shown above, with a tick, a value box and (for timed items) a stopwatch on every exercise.
  const dsel = ui.day, D = DAYS[dsel], todayDow = dow(t);
  const date = addDays(wk, (dsel + 6) % 7), future = date > t;
  const E = myEntry(date), items = E.items || {};
  const list = dayItems(D);
  const okN = list.filter(x => items[x.k]?.ok).length;
  const canEdit = !future && dsel !== 0;
  const running = date === t && E.startedAt && !E.done;
  const itemRow = (x) => {
    const it = items[x.k] || {}, sw = ui.sw && ui.sw.k === x.k && ui.sw.date === date;
    return `<div class="wo-it${it.ok ? " ok" : ""}">
      <button type="button" class="wo-chk" ${canEdit ? `data-ik="${x.k}"` : "disabled"} aria-label="Done">${it.ok ? "✓" : ""}</button>
      <div class="wo-lab">${esc(x.label)}${x.detail ? `<div class="muted small">${esc(x.detail)}</div>` : ""}</div>
      ${canEdit ? `<input class="wo-val" data-iv="${x.k}" placeholder="${x.unit || "note"}" value="${esc(it.v || "")}" ${sw ? "disabled" : ""}>
        ${x.timed ? `<button type="button" class="wo-sw${sw ? " on" : ""}" data-sw="${x.k}" title="Stopwatch">${sw ? `■ <span data-swshow>0:00</span>` : "⏱"}</button>` : ""}`
        : it.v ? `<span class="small">${esc(it.v)}</span>` : ""}
    </div>`;
  };
  let ctl = "";
  if (dsel === 0) ctl = `<p class="muted small">Sunday: complete rest. 😴</p>`;
  else if (future) ctl = `<p class="muted small">This is ${fmt(date)}: come back on the day to tick it off.</p>`;
  else if (E.done) ctl = `<div class="wo-done">✅ Done${E.mins ? ` · ⏱ ${E.mins} min` : ""} · ${okN}/${list.length} exercises${E.note ? ` · “${esc(E.note)}”` : ""} <button class="btn tiny ghost" id="woUndo" type="button">Undo</button></div>`;
  else ctl = `${date === t ? (running
      ? `<div class="wo-clock">⏱ Workout running <b data-wclock="${E.startedAt}">0:00</b></div>`
      : `<button class="btn wo-btn" id="woStart" type="button">▶ Start workout timer</button>`) : ""}
    <div class="wo-fin"><label class="small">Minutes <input type="number" min="1" max="240" id="woMins" class="mininput wo-mins" placeholder="${running ? "auto" : "e.g. 45"}" ${running ? "disabled" : ""}></label>
    <input type="text" id="woNote" class="mininput" placeholder="Note (optional): effort /10, anything sore, what you changed" value="${esc(E.note || "")}"></div>
    <button class="btn primary wo-btn" id="woDo" type="button">✓ ${running ? "Finish workout" : "Mark " + (date === t ? "today's" : fmt(date) + "'s") + " workout done"}</button>`;
  html += `<div class="wo-daychips">${[1, 2, 3, 4, 5, 6, 0].map(n => { const d2 = addDays(wk, (n + 6) % 7), e2 = W.log.get(d2)?.[mine]; return `<button type="button" class="chip${n === dsel ? " on" : ""}" data-day="${n}">${e2?.done ? "✅" : DAYS[n].emoji} ${DAYS[n].name.slice(0, 3)} ${fmt(d2, { day: "numeric" })}${d2 === t ? " ·today" : ""}</button>`; }).join("")}</div>
    <div class="card wo-day">
      <div><b>${D.emoji} ${esc(D.name)} ${fmt(date, { day: "numeric", month: "short" })}: ${esc(D.title)}</b><div class="muted small">${esc(D.focus)}${D.rest || D.optional ? "" : " · 45–50 minutes"}</div></div>
      <div class="small" style="margin-top:6px">${esc(D.structure)}</div>
      ${list.length ? `<div class="wo-prog"><div class="progress"><div class="bar" style="width:${100 * okN / list.length}%"></div></div><span class="small muted">${okN}/${list.length} exercises ticked${canEdit ? " · tick each one, add a time or reps, or use ⏱" : ""}</span></div>` : ""}
      ${D.sections.map((sec, si) => `<details class="wo-sec" data-k="d${dsel}-${si}" ${open.has(`d${dsel}-${si}`) || (!open.size && si === 0) ? "open" : ""}><summary><b>${esc(sec.t)}</b>${sec.m ? ` <span class="muted small">${sec.m} min</span>` : ""} <span class="muted small">${list.filter(x => x.si === si && items[x.k]?.ok).length}/${list.filter(x => x.si === si).length}</span></summary>
        ${sec.intro ? `<p class="small">${esc(sec.intro)}</p>` : ""}
        ${list.filter(x => x.si === si).map(itemRow).join("")}
        ${sec.note ? `<p class="muted small">${esc(sec.note)}</p>` : ""}</details>`).join("")}
      ${ctl}
    </div>`;

  // Weekly check
  const thisWeek = mondayOf(t);
  const myTests = W.tests.get(thisWeek)?.[mine] || {};
  const viewKey = ui.testsFor || mine;
  const histWeeks = [...W.tests.keys()].filter(k => W.tests.get(k)?.[viewKey]).sort().slice(-6);
  html += `<details class="card wo-tests" data-k="tests" ${open.has("tests") ? "open" : ""}><summary><b>📏 Weekly check</b> <span class="muted small">once a week: your six tests</span></summary>
    <p class="muted small">${esc(TESTS_NOTE)}</p>
    <div class="wo-tgrid">${TESTS.map(x => `<label class="small">${esc(x.label)} <span class="muted">(${x.unit})</span><input type="number" min="0" class="mininput" data-test="${x.k}" value="${myTests[x.k] ?? ""}"></label>`).join("")}</div>
    <input type="text" class="mininput" data-test="notes" placeholder="Session effort / recovery notes" value="${esc(myTests.notes || "")}">
    <button class="btn" id="woSaveTests" type="button">Save my check for this week</button>
    <div class="wo-daychips" style="margin-top:10px">${ppl.map(p => `<button type="button" class="chip${p.key === viewKey ? " on" : ""}" data-tfor="${p.key}">${p.emoji} ${esc(p.name)}'s checks</button>`).join("")}</div>
    ${histWeeks.length ? `<div class="wo-scroll"><table class="rv-table wo-tbl"><thead><tr><th>Test</th>${histWeeks.map(w => `<th>${fmt(w, { day: "numeric", month: "short" })}${waveWeek(w) ? `<div class="muted">wk ${waveWeek(w).n}</div>` : ""}</th>`).join("")}</tr></thead>
      <tbody>${TESTS.map(x => `<tr><td class="small">${esc(x.label)}</td>${histWeeks.map(w => `<td>${W.tests.get(w)[viewKey][x.k] ?? "–"}</td>`).join("")}</tr>`).join("")}
      <tr><td class="small">Notes</td>${histWeeks.map(w => `<td class="small">${esc(W.tests.get(w)[viewKey].notes || "")}</td>`).join("")}</tr></tbody></table></div>`
      : `<p class="muted small">No checks saved yet.</p>`}
  </details>`;

  // Guides
  const g = (k, title, body) => `<details class="card" data-k="${k}" ${open.has(k) ? "open" : ""}><summary><b>${title}</b></summary>${body}</details>`;
  html += `<h3 class="section-h">📘 About the programme</h3>
    ${g("g-over", "🎯 Training principle and overview", `<p class="small"><b>${esc(PROGRAMME.principle)}</b></p><p class="small">${esc(PROGRAMME.intro)} ${esc(PROGRAMME.overview)}</p><p class="small"><b>Equipment:</b> ${esc(PROGRAMME.equipment)}</p><p class="small"><b>Time management:</b> ${esc(PROGRAMME.timeTip)}</p>
      <div class="wo-scroll"><table class="rv-table wo-tbl"><thead><tr><th>Day</th><th>Main quality</th><th>Session structure</th></tr></thead><tbody>${[1, 2, 3, 4, 5].map(n => `<tr><td>${DAYS[n].name}</td><td class="small">${esc(DAYS[n].title)}</td><td class="small">${esc(DAYS[n].structure)}</td></tr>`).join("")}<tr><td>Saturday</td><td class="small" colspan="2">Optional light Taichi, walking or recovery mobility</td></tr><tr><td>Sunday</td><td class="small" colspan="2">Complete rest</td></tr></tbody></table></div>`)}
    ${g("g-int", "🎚️ Intensity guide", `<dl class="pk-cw">${INTENSITY.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>`)}
    ${g("g-wave", "📈 Four-week progression", `<div class="wo-scroll"><table class="rv-table wo-tbl"><thead><tr><th>Week</th><th>Objective</th><th>Progression</th></tr></thead><tbody>${WAVE.map(w => `<tr><td>${w.n}: ${esc(w.name)}</td><td class="small">${esc(w.aim)}</td><td class="small">${esc(w.how)}</td></tr>`).join("")}</tbody></table></div><p class="muted small">${esc(WAVE_NOTE)}</p>
      <b class="small">Exercise progressions</b><dl class="pk-cw">${PROGRESSIONS.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>`)}
    ${g("g-rec", "🛌 Recovery rules", `<ul class="pk-ul">${RECOVERY.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`)}
    ${g("g-joint", "🦵 Joint-aware training notes (knee and heel)", `${W.jointIntro ? `<p class="small">${esc(W.jointIntro)}</p>` : ""}
      <div class="wo-scroll"><table class="rv-table wo-tbl"><thead><tr><th>Area</th><th>Training modification</th></tr></thead><tbody>${JOINTS.map(([a, b]) => `<tr><td>${esc(a)}</td><td class="small">${esc(b)}</td></tr>`).join("")}</tbody></table></div>`)}
    ${g("g-succ", "🌟 Success indicators", `<ul class="pk-ul">${SUCCESS.map(x => `<li>${esc(x)}</li>`).join("")}</ul><p class="small"><b>The goal:</b> ${esc(PROGRAMME.goal)}</p>`)}`;

  root.innerHTML = html;

  // ---------- events ----------
  root.querySelectorAll("[data-wk]").forEach(b => b.onclick = () => { const n = +b.dataset.wk; ui.week = n ? addDays(ui.week, n) : mondayOf(todayStr()); render(); });
  root.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { ui.day = +b.dataset.day; render(); });
  root.querySelectorAll("[data-tfor]").forEach(b => b.onclick = () => { ui.testsFor = b.dataset.tfor; render(); });
  root.querySelectorAll("[data-tick]").forEach(c => c.onclick = () => {
    const date = c.dataset.tick, on = didOn(date, mine);
    if (on && !confirm(`Untick your workout on ${fmt(date)}?`)) return;
    setDone(date, !on);
    ui.day = dow(date); // show that day's exercises below
  });
  root.querySelectorAll("[data-ik]").forEach(b => b.onclick = () => setItem(date, b.dataset.ik, { ok: !items[b.dataset.ik]?.ok }));
  root.querySelectorAll("[data-iv]").forEach(inp => inp.onchange = () => { const v = inp.value.trim(); setItem(date, inp.dataset.iv, v ? { v, ok: true } : { v: "" }); });
  root.querySelectorAll("[data-sw]").forEach(b => b.onclick = () => {
    const k = b.dataset.sw;
    if (ui.sw && ui.sw.k === k && ui.sw.date === date) { // stop: save the time and tick it
      const sec = Math.round((Date.now() - ui.sw.start) / 1000); ui.sw = null;
      setItem(date, k, { v: clock(sec), ok: true });
    } else { ui.sw = { k, date, start: Date.now() }; render(); }
  });
  const startBtn = root.querySelector("#woStart");
  if (startBtn) startBtn.onclick = () => saveEntry(t, { ...myEntry(t), startedAt: new Date().toISOString() });
  const doBtn = root.querySelector("#woDo");
  if (doBtn) doBtn.onclick = () => {
    const extra = { note: root.querySelector("#woNote")?.value.trim() || "" };
    if (running) extra.mins = Math.max(1, Math.round((Date.now() - new Date(E.startedAt)) / 6e4));
    else { const m = +root.querySelector("#woMins")?.value; if (m > 0) extra.mins = Math.round(m); }
    doBtn.disabled = true; setDone(date, true, extra);
  };
  const undo = root.querySelector("#woUndo");
  if (undo) undo.onclick = () => { if (confirm(`Untick your workout on ${fmt(date)}? Your exercise ticks stay.`)) setDone(date, false); };
  const st = root.querySelector("#woSaveTests");
  if (st) st.onclick = async () => {
    const vals = {};
    root.querySelectorAll("[data-test]").forEach(i => { const k = i.dataset.test; if (k === "notes") { if (i.value.trim()) vals.notes = i.value.trim(); } else if (i.value !== "") vals[k] = +i.value; });
    st.disabled = true; st.textContent = "Saving…";
    try { await saveTests(thisWeek, vals); st.textContent = "✓ Saved"; } catch (e) { alert("Couldn't save: " + e.message); st.disabled = false; st.textContent = "Save my check for this week"; }
  };
}

// Every exercise of a day as a tickable item. Key "<section>-<row>" stays stable as long as the plan's order does.
function dayItems(D) {
  const out = [];
  D.sections.forEach((sec, si) => {
    (sec.rows || []).forEach((r, ri) => out.push(mk(si, ri, r[0], r.slice(1).join(" · "))));
    (sec.items || []).forEach((txt, ri) => { const [a, ...b] = txt.split(" — "); out.push(mk(si, ri, a, b.join(" — "))); });
  });
  return out;
  function mk(si, ri, label, detail) {
    const d = (label + " " + detail).toLowerCase();
    const unit = /sec|second/.test(d) ? "time" : /min/.test(d) ? "time" : /×/.test(d) ? "reps" : "";
    return { k: `${si}-${ri}`, si, label, detail, timed: /sec|second|min/.test(d), unit };
  }
}
const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
// Live stopwatch and workout clock, without redrawing the page.
setInterval(() => {
  if (!root) return;
  const sw = root.querySelector("[data-swshow]");
  if (sw && ui.sw) sw.textContent = clock(Math.round((Date.now() - ui.sw.start) / 1000));
  const wc = root.querySelector("[data-wclock]");
  if (wc) wc.textContent = clock(Math.round((Date.now() - new Date(wc.dataset.wclock)) / 1000));
}, 1000);

function monthLine(ppl) {
  const t = todayStr(), m0 = t.slice(0, 8) + "01";
  const monthName = new Date().toLocaleDateString("en-GB", { month: "long" });
  const parts = ppl.map(p => {
    let n = 0; for (const [d, v] of W.log) if (d >= m0 && d <= t && v[p.key]?.done) n++;
    // streak = weeks in a row (ending this week or last) with 3+ workouts
    let streak = 0, wk = mondayOf(t);
    if (workoutWeek(p.key, wk) < 3) wk = addDays(wk, -7);
    while (workoutWeek(p.key, wk) >= 3) { streak++; wk = addDays(wk, -7); }
    return `${p.emoji} ${esc(p.name)}: <b>${n}</b> in ${monthName}${streak ? ` · ${streak}-week streak 🔥` : ""}`;
  });
  return parts.join(" &nbsp;·&nbsp; ") + `<div class="muted small">Streak = weeks in a row with 3 or more workouts.</div>`;
}

export { render as renderWorkout };
