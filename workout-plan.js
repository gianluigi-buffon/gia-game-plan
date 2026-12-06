// =============================================================
//  workout-plan.js — the SWCCI "Advanced Martial Arts Performance
//  Programme" (Shaolin Wushu Cultural Center India), as data.
//  5 days a week · 45–50 minutes · bodyweight only.
//  Shown in the 💪 Workout tab (workout.js). Pure data, no Firebase.
// =============================================================

export const PROGRAMME = {
  title: "Advanced Martial Arts Performance Programme",
  by: "Shaolin Wushu Cultural Center India (SWCCI)",
  sub: "5 days per week · 45–50 minutes per session · bodyweight only",
  intro: "A practical training plan for strength, mobility, flexibility, balance, conditioning and martial arts movement.",
  principle: "Build a body that can move with strength, control, speed and usable range of motion. Technical quality comes before volume.",
  overview: "This programme is designed for an experienced martial artist. It combines bodyweight strength, stance work, active flexibility, kicking mechanics, core stability and conditioning. It is not intended to replace technical martial arts practice.",
  equipment: "No weights required. Use a clear, non-slip training area. A wall or sturdy support may be used for balance during leg raises.",
  timeTip: "If a session runs over 50 minutes, reduce the number of rounds rather than rushing the cooldown or flexibility work.",
  goal: "Become a stronger, faster, more flexible martial artist — not simply to complete more repetitions.",
};

// day: 1 = Monday … 5 = Friday (JS getDay()). Saturday optional, Sunday rest.
export const DAYS = {
  1: {
    name: "Monday", emoji: "🦵", title: "Lower-body strength and stance power",
    focus: "Leg strength, stance endurance and lower-body control",
    structure: "5 min warm-up • 15 min strength • 10 min stances • 10 min flexibility • 5 min cooldown",
    sections: [
      { t: "A. Dynamic warm-up", m: 5, items: ["Hip circles — 1 minute", "Leg swings, front/back — 1 minute", "Ankle mobility — 1 minute", "Comfortable-range bodyweight squats — 1 minute", "Gentle dynamic split-stance movement — 1 minute"] },
      { t: "B. Bodyweight strength", m: 15, cols: ["Exercise", "Sets / reps", "Notes"], rows: [
        ["Bodyweight squat", "3 × 15", "Use a comfortable depth; keep knees tracking in line with toes."],
        ["Reverse lunge", "3 × 10 each leg", "Shorten the range if the knee is uncomfortable."],
        ["Single-leg glute bridge", "3 × 12 each", "Keep pelvis level; avoid arching the lower back."],
        ["Calf raise", "3 × 15–20", "Use a comfortable range; do not force a deep heel drop."],
        ["Wall sit", "2 × 30–40 sec", "Only use a pain-free knee angle."],
      ] },
      { t: "C. Martial arts stance training", m: 10, items: ["Ma Bu (horse stance) — 3 × 30–45 seconds; use a height that allows good alignment", "Gong Bu (bow stance) — 2 × 30 seconds each side", "Xu Bu (empty stance) — 2 × 20–30 seconds each side", "Controlled stance transitions — 2 minutes"],
        note: "Keep the foot tripod grounded, knee tracking aligned with the toes, torso upright and weight distribution deliberate." },
      { t: "D. Flexibility", m: 10, items: ["Butterfly stretch — 2 minutes", "Gentle adductor stretch — 2 minutes", "Hamstring stretch — 2 minutes", "Half-kneeling hip flexor stretch — 2 minutes", "Controlled hip rotations — 2 minutes"] },
      { t: "E. Cooldown", m: 5, items: ["Easy walking or standing recovery, followed by relaxed breathing and gentle, pain-free stretching"] },
    ],
  },
  2: {
    name: "Tuesday", emoji: "💪", title: "Upper-body strength and core stability",
    focus: "Push strength, shoulder control and trunk stability",
    structure: "5 min warm-up • 15 min strength • 10 min core • 5 min application • 10 min cooldown",
    sections: [
      { t: "A. Warm-up", m: 5, items: ["Shoulder circles, wrist mobility, arm swings, thoracic rotations and scapular push-ups"] },
      { t: "B. Upper-body strength", m: 15, cols: ["Exercise", "Sets / reps", "Notes"], rows: [
        ["Standard push-up", "3 × 12–15", "Maintain a straight body line."],
        ["Diamond push-up", "2 × 8–10", "Use a narrower hand position only if wrists and shoulders tolerate it."],
        ["Pike push-up", "2 × 8–10", "Keep the range controlled; do not force overhead depth."],
        ["Scapular push-up", "2 × 12", "Move shoulder blades without bending elbows."],
        ["Prone Y-T-W raises", "2 × 8 each shape", "Lift gently; avoid shrugging."],
      ] },
      { t: "C. Core conditioning", m: 10, cols: ["Exercise", "Sets / time"], rows: [
        ["Forearm plank", "2 × 40–45 seconds"],
        ["Side plank", "2 × 25–30 seconds each side"],
        ["Dead bug", "2 × 10–12 each side"],
        ["Bird dog", "2 × 10 each side"],
        ["Hollow-body hold", "2 × 15–25 seconds"],
      ] },
      { t: "D. Martial arts application", m: 5, items: ["Guard position holds — 1 minute", "Slow straight punches with stable wrist alignment — 1 minute", "Controlled punching combinations — 2 minutes", "Defensive torso rotations — 1 minute"] },
      { t: "E. Mobility and cooldown", m: 10, items: ["Chest stretch — 2 minutes", "Shoulder stretch — 2 minutes", "Triceps stretch — 2 minutes", "Thoracic rotations — 2 minutes", "Relaxed breathing — 2 minutes"] },
    ],
  },
  3: {
    name: "Wednesday", emoji: "🦶", title: "Mobility, flexibility and kicking performance",
    focus: "Hip range, active flexibility, balance and controlled kicking",
    structure: "5 min warm-up • 10 min mobility • 15 min active flexibility • 10 min kicking • 5 min cooldown",
    sections: [
      { t: "A. Dynamic warm-up", m: 5, items: ["Front/back leg swings — 1 minute", "Side-to-side leg swings — 1 minute", "Hip circles — 1 minute", "Walking knee raises — 1 minute", "Controlled torso rotations — 1 minute"] },
      { t: "B. Hip mobility", m: 10, cols: ["Movement", "Time", "Guidance"], rows: [
        ["90/90 hip rotations", "2 min", "Rotate within a comfortable range; keep movement smooth."],
        ["Supported squat hold", "2 min", "Use support and a comfortable depth; do not force the knees."],
        ["Shallow lateral weight shifts", "2 min", "Keep feet planted; avoid deep Cossack positions if the knee objects."],
        ["Hip flexor mobility", "2 min", "Gently tuck pelvis; avoid arching the back."],
        ["Seated hip rotations", "2 min", "Move slowly without forcing end range."],
      ] },
      { t: "C. Active flexibility", m: 15, cols: ["Exercise", "Volume", "Focus"], rows: [
        ["Standing front leg raises", "2 × 10 each leg", "Lift under control; avoid swinging."],
        ["Standing side leg raises", "2 × 10 each leg", "Keep torso upright and pelvis steady."],
        ["Front-kick chamber holds", "3 × 10–15 sec each", "Hold knee up without leaning back."],
        ["Side-kick chamber holds", "3 × 10–15 sec each", "Keep support foot and hip comfortable."],
        ["Seated straddle active lifts", "2 × 8–10", "Use small, controlled lifts."],
        ["Split preparation", "2 min", "Supported, gentle range only; no forced descent."],
      ] },
      { t: "D. Kicking technique", m: 10, items: ["Front kicks — 2 × 8 each leg", "Side kicks — 2 × 6–8 each leg", "Roundhouse kicks — 2 × 6–8 each leg", "Slow extension and retraction practice — 2 minutes"],
        note: "Use a height at which you can maintain posture, balance and recoil. Stop the set if the movement becomes uncontrolled." },
      { t: "E. Cooldown", m: 5, items: ["Gentle adductor, hamstring and hip-flexor stretches with slow breathing"] },
    ],
  },
  4: {
    name: "Thursday", emoji: "🔥", title: "Martial arts conditioning and endurance",
    focus: "Footwork, combinations, repeat-effort conditioning and movement quality",
    structure: "5 min warm-up • 20 min circuit • 10 min movement • 5 min mobility • 5 min cooldown",
    sections: [
      { t: "A. Warm-up", m: 5, items: ["Dynamic mobility followed by light stance movement and relaxed footwork"] },
      { t: "B. Conditioning circuit", m: 20, intro: "4 rounds. Work for 40 seconds and rest or transition for 20 seconds per station. Choose controlled versions of the movements.",
        cols: ["Station", "Focus", "Low-impact option"], rows: [
          ["Shadow boxing", "Speed and coordination", "Stay grounded; avoid bouncing."],
          ["Alternating knee drives", "Conditioning", "Slow march with strong posture."],
          ["Squat to guard", "Leg endurance", "Shallow squat or sit-to-stand range."],
          ["Mountain climbers", "Core and stamina", "Hands elevated on a stable surface or slow step-ins."],
          ["Fast hand combinations", "Upper-body endurance", "Keep shoulders relaxed and technique crisp."],
        ] },
      { t: "C. Martial arts movement", m: 10, items: ["Forward/backward fighting footwork — 2 minutes", "Lateral movement — 2 minutes", "Defensive slips and evasions — 2 minutes", "Shadow Sanda combinations — 2 minutes", "Controlled attack-and-retreat sequences — 2 minutes"] },
      { t: "D. Mobility", m: 5, items: ["Hip rotations, gentle ankle mobility and thoracic mobility"] },
      { t: "E. Cooldown", m: 5, items: ["Easy walking, relaxed breathing and comfortable full-body stretches"] },
    ],
  },
  5: {
    name: "Friday", emoji: "🐉", title: "Full-body martial arts performance",
    focus: "Integrating strength, balance, technique, flexibility and coordination",
    structure: "5 min warm-up • 15 min strength • 10 min martial arts circuit • 10 min flexibility • 5 min cooldown",
    sections: [
      { t: "A. Warm-up", m: 5, items: ["Full-body dynamic warm-up: shoulders, spine, hips, knees and ankles"] },
      { t: "B. Full-body strength", m: 15, cols: ["Exercise", "Sets / reps", "Notes"], rows: [
        ["Push-up", "3 × 12", "Use a variation that leaves 1–2 good reps in reserve."],
        ["Bodyweight squat", "3 × 15", "Comfortable depth and steady tempo."],
        ["Reverse lunge", "2 × 8 each leg", "Short range if needed."],
        ["Plank shoulder taps", "2 × 20 total", "Keep hips quiet."],
        ["Glute bridge", "2 × 15", "Pause briefly at the top."],
        ["Bird dog", "2 × 10 each side", "Move slowly; resist trunk rotation."],
      ] },
      { t: "C. Martial arts performance circuit", m: 10, items: ["Horse stance — 30 seconds", "Front-kick combinations — 45 seconds", "Side-kick combinations — 45 seconds", "Shadow boxing — 1 minute", "Controlled stance transitions — 1 minute", "Single-leg balance with controlled knee chamber — 30 seconds each leg"],
        note: "Repeat the circuit twice, adjusting the pace so all movements remain controlled." },
      { t: "D. Flexibility", m: 10, items: ["Butterfly stretch — 2 minutes", "Supported straddle stretch — 2 minutes", "Hamstring stretch — 2 minutes", "Hip flexor stretch — 2 minutes", "Active leg raises — 2 minutes"] },
      { t: "E. Cooldown", m: 5, items: ["Slow breathing, relaxation and gentle mobility"] },
    ],
  },
  6: { name: "Saturday", emoji: "🌿", optional: true, title: "Optional: light Taichi, walking or recovery mobility",
    focus: "Easy movement only", structure: "Optional and light. Tick it if you did some.",
    sections: [{ t: "Recovery options", items: ["Light Taichi", "Walking", "Recovery mobility: gentle hip, ankle and thoracic movement"] }] },
  0: { name: "Sunday", emoji: "😴", rest: true, title: "Complete rest", focus: "Rest day", structure: "No training today. Rest helps you get stronger.", sections: [] },
};

export const INTENSITY = [
  ["Strength", "7–8/10 effort; finish most sets with 1–2 good repetitions in reserve."],
  ["Conditioning", "7–8/10 effort; keep movement quality and breathing controlled."],
  ["Mobility", "4–5/10 effort; move smoothly without forcing end ranges."],
  ["Static flexibility", "Moderate stretch tension only; never pain or numbness."],
  ["Martial arts drills", "Prioritise precision, balance, chamber, extension and recoil."],
];

// The 4-week wave. Week numbers run from the first Monday anyone ticked a workout.
export const WAVE = [
  { n: 1, name: "Foundation", aim: "Establish baseline", how: "Use the listed volume. Record quality, effort and any discomfort." },
  { n: 2, name: "Build capacity", aim: "Small volume increase", how: "Add up to 1–2 reps per set to selected strength exercises if form stays clean." },
  { n: 3, name: "Increase challenge", aim: "Controlled difficulty", how: "Add a set to one or two selected exercises, or increase stance holds by 5–10 seconds." },
  { n: 4, name: "Consolidate", aim: "Recover and retain quality", how: "Reduce total training volume by about 30–40%; keep movement quality and comfortable mobility." },
];
export const WAVE_NOTE = "Progress only when repetitions are clean, pain-free and repeatable. Do not increase range, repetitions and intensity all at once. After week 4, reassess. Repeat the cycle with modestly harder variations only if recovery and joint tolerance have been good.";

export const PROGRESSIONS = [
  ["Push-ups", "Standard → diamond → archer progression (only if wrists and shoulders tolerate it)."],
  ["Squats", "Standard → slow-tempo → supported single-leg squat progression."],
  ["Core", "Plank → longer-lever plank → hollow-body hold."],
  ["Active flexibility", "Controlled leg raises → longer chamber holds → slightly higher controlled extensions."],
  ["Stance work", "Comfortable stance depth → longer holds → smoother transitions, without forcing knee angles."],
];

export const RECOVERY = [
  "Keep at least one full rest day each week.",
  "Wednesday is deliberately mobility-focused; avoid turning it into another hard conditioning session.",
  "Thursday is the main conditioning day. If fatigue is high, reduce a circuit round.",
  "Sleep, hydration and adequate food support adaptation.",
  "If pain, swelling or altered walking persists, stop the aggravating exercise and seek assessment from a qualified clinician or physiotherapist.",
];

// Joint-aware notes. The programme's opening sentence about specific conditions is
// kept in Firestore (meta/workout_private), not in this public repo; the app shows it
// to the two logins above this table.
export const JOINTS = [
  ["Knee", "Use pain-free squat and lunge depth; avoid forced deep knee flexion, jumping and rapid pivots if symptomatic."],
  ["Heel / Achilles area", "Avoid deep heel drops and exercises that compress or irritate the back of the heel. Use a comfortable calf-raise range."],
  ["Flexibility", "No bouncing or forced splits. Stretch tension should remain mild to moderate."],
  ["Balance", "Use a wall or stable support for single-leg work if needed."],
  ["Conditioning", "Choose low-impact options and stop if technique breaks down."],
];

// Weekly performance tracker: record once a week under similar conditions.
export const TESTS = [
  { k: "horse", label: "Horse stance hold", unit: "sec" },
  { k: "plank", label: "Forearm plank", unit: "sec" },
  { k: "front", label: "Controlled front leg raises (each leg)", unit: "reps" },
  { k: "side", label: "Controlled side leg raises (each leg)", unit: "reps" },
  { k: "pushups", label: "Push-ups (clean continuous reps)", unit: "reps" },
  { k: "balance", label: "Single-leg balance (each leg)", unit: "sec" },
];
export const TESTS_NOTE = "Record once per week under similar conditions. Compare control and consistency, not just the biggest number.";

export const SUCCESS = [
  "Stances feel more stable without compromising alignment.",
  "Kicks can be raised and retracted with less compensation from the torso.",
  "Footwork stays controlled later in conditioning rounds.",
  "You can maintain good technique without training to exhaustion.",
  "Mobility improves without provoking knee or heel symptoms.",
];
