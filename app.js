// =============================================================
//  app.js — Firebase wiring + UI for Gia's Game Plan
// =============================================================
import { firebaseConfig, PEOPLE } from "./firebase-config.js";
import { buildDayPlan, WUSHU_DAYS } from "./planner.js?v=3";
import { TIMETABLE, lessonsOn, nextLessonDate } from "./timetable.js?v=1";
import { initRevision, sessionsFor, upcomingTests, overdueSessions, paceSummary, revisionCount, progressHtml as revisionProgressHtml, subjectName, openSubject as openRevisionSubject, render as renderRevision, gradeQueue, mountStudyLog } from "./revision/revision.js?v=22";
import { HW_SUBJECTS as SUBJECTS, SUBJECT_GROUPS } from "./revision/syllabus.js?v=19";
import { initWorkout, renderWorkout, workoutWeek, workoutDoneToday } from "./workout.js?v=1";

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, doc, addDoc, setDoc, getDoc, getDocs,
  updateDoc, deleteDoc, onSnapshot, query, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("demo");
const CONFIGURED = DEMO || !!firebaseConfig.apiKey;
let auth = null, db = null;
if (CONFIGURED) {
  const fb = initializeApp(firebaseConfig);
  auth = getAuth(fb);
  db = getFirestore(fb);
}

// ---------- small helpers (defined before any load-time code uses them) ----------
const nameFor = (email) => PEOPLE[email] || (email ? email.split("@")[0] : "someone");
// Local calendar date (not UTC), so early-morning IST doesn't count as yesterday.
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayStr = () => ymd(new Date());
const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return ymd(d); };
const esc = (s) => String(s ?? "").replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
function fmtT(hhmm) { if (!hhmm) return ""; const [h, m] = hhmm.split(":").map(Number); const ap = h >= 12 ? "pm" : "am"; let hh = h % 12; if (hh === 0) hh = 12; return m ? `${hh}:${String(m).padStart(2, "0")}${ap}` : `${hh}${ap}`; }
function fmtDate(s) { if (!s) return ""; const d = new Date(s + "T00:00:00"); return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); }
function fmtDayMonth(s) { if (!s) return ""; const d = new Date(s + "T00:00:00"); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }
function mondayOf(d) { const x = new Date(d); const k = (x.getDay() + 6) % 7; x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - k); return x; }
const dayOfYear = () => Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);
const rows = (snap) => snap.docs.map(d => ({ id: d.id, ...d.data() }));
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

let ME = null;
let MY_NAME = "";
let progressCache = null;
let progressTimer = null;
// Login emails come from PEOPLE in firebase-config.js (the one place they're listed).
const emailFor = (name) => Object.keys(PEOPLE).find(e => PEOPLE[e] === name) || "";
const MUM_EMAIL = emailFor("Christabel");
const isMum = () => !!ME && ME.email === MUM_EMAIL;
const cache = {
  homework: [], creations: [], wushu: new Map(), events: [], routines: [], dailylog: {},
  books: [], reading: new Map(), holidays: [],
};
const isHoliday = (dateStr) => cache.holidays.some(h => h.from && h.to && dateStr >= h.from && dateStr <= h.to);

// ---------- CREATIONS GOAL ----------
// Gia's commitment: 29 creations on the theme of feelings, 1 per week:
// 23 by Nov 13 (Guns N' Roses concert), 29 by Dec 31.
const CREATIONS = { goal: 29, m1: { n: 23, by: "2026-11-13" }, by: "2026-12-31" };
const MISSION = "Collection of Creations (Sketches, Mixed Media Art, Poems, Short Stories etc.) around the theme of feelings (Emotions) which I will compile into a physical art book and publish in my private Substack. I will create each of these in the best way I can, learning new skills and getting better at my art as well as my time management along the way.";
const isFinished = (c) => !!c.doneOn;
const finishedCreations = () => cache.creations.filter(isFinished);
// Expected finished count today: 1/week leading up to 23 by Nov 13, then a ramp to 29 by Dec 31.
function creationsExpected(dateStr = todayStr()) {
  const now = new Date(dateStr + "T12:00:00");
  const m1 = new Date(CREATIONS.m1.by + "T12:00:00"), end = new Date(CREATIONS.by + "T12:00:00");
  if (now <= m1) return Math.max(0, CREATIONS.m1.n - Math.ceil((m1 - now) / (7 * 864e5)));
  if (now >= end) return CREATIONS.goal;
  return Math.round(CREATIONS.m1.n + (CREATIONS.goal - CREATIONS.m1.n) * (now - m1) / (end - m1));
}

// ---------- WUSHU ----------
// wushulog/{YYYY-MM-DD}: {status: attended|missed|cancelled|rescheduled, reason, note, madeUp, madeUpOn, toDate, from, to}
const MISS_REASONS = ["Sick", "Homework or exams", "School event", "Travel", "Other"];
const wuLog = (date) => cache.wushu.get(date);
const isWushuDay = (dateStr) => WUSHU_DAYS.includes(new Date(dateStr + "T12:00:00").getDay());
// First day the app was used: unmarked classes before it aren't counted.
let APP_START = todayStr();
// Class dates in a range that actually ran (Mon/Wed/Fri, not cancelled, not a holiday).
// Past classes count (from APP_START, or earlier if marked); today counts once marked.
function classDates(from, to, { includeFuture = false } = {}) {
  const out = [], t = todayStr();
  for (let s = from; s <= to; s = addDays(s, 1)) {
    if (!isWushuDay(s) || isHoliday(s)) continue;
    const st = wuLog(s)?.status;
    if (st === "cancelled") continue;
    if (!includeFuture && s > t) continue;
    if (!includeFuture && s === t && !st) continue;
    if (s < APP_START && !st) continue;
    out.push(s);
  }
  return out;
}
const attendedOn = (s) => { const l = wuLog(s); return !l || l.status !== "missed" || !!l.madeUp; };
function wushuStats(from, to) {
  const held = classDates(from, to);
  const attended = held.filter(attendedOn).length;
  return { held: held.length, attended, missed: held.length - attended, pct: held.length ? Math.round(100 * attended / held.length) : null };
}
async function setWushu(date, data) {
  if (!data) return deleteDoc(doc(db, "wushulog", date));
  return setDoc(doc(db, "wushulog", date), { date, ...data, by: ME.email, at: serverTimestamp() });
}

// ---------- READING ----------
// readinglog/{YYYY-MM-DD}: {mins, by}
function readingStreak() {
  let s = todayStr(), n = 0;
  if (!cache.reading.has(s)) s = addDays(s, -1); // today not logged yet: count from yesterday
  while (cache.reading.has(s)) { n++; s = addDays(s, -1); }
  return n;
}
const readDaysBetween = (from, to) => [...cache.reading.keys()].filter(d => d >= from && d <= to).length;

// ---------- DAILY QUOTE ----------
// Art, writing, reading and martial-arts quotes, women leaders encouraging girls, literature and today's role models against complacency.
const QUOTES = [
  ["Creativity takes courage.", "Henri Matisse"],
  ["You can't use up creativity. The more you use, the more you have.", "Maya Angelou"],
  ["There is no greater agony than bearing an untold story inside you.", "Maya Angelou"],
  ["Art enables us to find ourselves and lose ourselves at the same time.", "Thomas Merton"],
  ["Inspiration exists, but it has to find you working.", "Pablo Picasso"],
  ["Every child is an artist. The problem is how to remain an artist once we grow up.", "Pablo Picasso"],
  ["Have no fear of perfection — you'll never reach it.", "Salvador Dalí"],
  ["I dream my painting and I paint my dream.", "Vincent van Gogh"],
  ["Great things are done by a series of small things brought together.", "Vincent van Gogh"],
  ["If you hear a voice within you say you cannot paint, then by all means paint, and that voice will be silenced.", "Vincent van Gogh"],
  ["Colour is my day-long obsession, joy and torment.", "Claude Monet"],
  ["Painting is poetry that is seen rather than felt, and poetry is painting that is felt rather than seen.", "Leonardo da Vinci"],
  ["Learning never exhausts the mind.", "Leonardo da Vinci"],
  ["Fill your paper with the breathings of your heart.", "William Wordsworth"],
  ["Hope is the thing with feathers that perches in the soul.", "Emily Dickinson"],
  ["Write hard and clear about what hurts.", "Ernest Hemingway"],
  ["Start writing, no matter what. The water does not flow until the faucet is turned on.", "Louis L'Amour"],
  ["Imagination is more important than knowledge.", "Albert Einstein"],
  ["I am not afraid of storms, for I am learning how to sail my ship.", "Louisa May Alcott"],
  ["It's no use going back to yesterday, because I was a different person then.", "Lewis Carroll"],
  ["Not all those who wander are lost.", "J.R.R. Tolkien"],
  ["All we have to decide is what to do with the time that is given us.", "J.R.R. Tolkien"],
  ["A reader lives a thousand lives before he dies.", "George R.R. Martin"],
  ["The more that you read, the more things you will know.", "Dr. Seuss"],
  ["Today you are You, that is truer than true. There is no one alive who is Youer than You.", "Dr. Seuss"],
  ["Some day you will be old enough to start reading fairy tales again.", "C.S. Lewis"],
  ["I fear not the man who has practised 10,000 kicks once, but the man who has practised one kick 10,000 times.", "Bruce Lee"],
  ["Absorb what is useful, discard what is useless, add what is specifically your own.", "Bruce Lee"],
  ["Knowing is not enough, we must apply. Willing is not enough, we must do.", "Bruce Lee"],
  ["Be water, my friend.", "Bruce Lee"],
  ["Mistakes are always forgivable, if one has the courage to admit them.", "Bruce Lee"],
  ["Fall seven times, stand up eight.", "Japanese proverb"],
  ["The journey of a thousand miles begins with one step.", "Lao Tzu"],
  ["One must still have chaos in oneself to be able to give birth to a dancing star.", "Friedrich Nietzsche"],
  // Literature: keep going, don't settle
  ["It's the job that's never started as takes longest to finish.", "Sam Gamgee, The Lord of the Rings (J.R.R. Tolkien)"],
  ["The fault, dear Brutus, is not in our stars, but in ourselves.", "Shakespeare, Julius Caesar"],
  ["Our doubts are traitors, and make us lose the good we oft might win by fearing to attempt.", "Shakespeare, Measure for Measure"],
  ["Nothing will come of nothing.", "Shakespeare, King Lear"],
  ["Be not afraid of greatness: some are born great, some achieve greatness, and some have greatness thrust upon 'em.", "Shakespeare, Twelfth Night"],
  ["To strive, to seek, to find, and not to yield.", "Alfred Tennyson, Ulysses"],
  ["Ah, but a man's reach should exceed his grasp, or what's a heaven for?", "Robert Browning, Andrea del Sarto"],
  ["If you can fill the unforgiving minute with sixty seconds' worth of distance run, yours is the Earth and everything that's in it.", "Rudyard Kipling, If—"],
  ["The woods are lovely, dark and deep, but I have promises to keep, and miles to go before I sleep.", "Robert Frost"],
  ["Hold fast to dreams, for if dreams die, life is a broken-winged bird that cannot fly.", "Langston Hughes, Dreams"],
  ["You may trample me in the very dirt, but still, like dust, I'll rise.", "Maya Angelou, Still I Rise"],
  ["It is our choices that show what we truly are, far more than our abilities.", "Dumbledore, Harry Potter (J.K. Rowling)"],
  ["Laziness may appear attractive, but work gives satisfaction.", "Anne Frank, The Diary of a Young Girl"],
  ["How wonderful it is that nobody need wait a single moment before starting to improve the world.", "Anne Frank"],
  ["Tomorrow is always fresh, with no mistakes in it yet.", "Anne of Green Gables (L.M. Montgomery)"],
  ["Where the mind is without fear and the head is held high…", "Rabindranath Tagore, Gitanjali"],
  ["Let me not pray to be sheltered from dangers, but to be fearless in facing them.", "Rabindranath Tagore"],
  ["Do or do not. There is no try.", "Yoda, Star Wars"],
  // Today's role models: keep learning, keep going
  ["Don't be a know-it-all, be a learn-it-all.", "Satya Nadella"],
  ["Just because you are CEO, don't think you have landed. You must continually increase your learning.", "Indra Nooyi"],
  ["Rest at the end, not in the middle.", "Kobe Bryant"],
  ["I've failed over and over and over again in my life. And that is why I succeed.", "Michael Jordan"],
  ["Pressure is a privilege.", "Billie Jean King"],
  ["Becoming is better than being.", "Carol Dweck"],
  ["If not me, who? If not now, when?", "Emma Watson"],
  ["Dream is not that which you see while sleeping, it is something that does not let you sleep.", "A.P.J. Abdul Kalam"],
  ["Self-belief and hard work will always earn you success.", "Virat Kohli"],
  ["Chase your dreams, but make sure you don't find shortcuts.", "Sachin Tendulkar"],
  ["I don't believe in taking right decisions. I take decisions and then make them right.", "Ratan Tata"],
  ["Wear your failure as a badge of honour.", "Sundar Pichai"],
  // From Christabel: sport, business and life
  ["Success is no accident. It’s hard work, perseverance, sacrifice and love of what you’re doing.", "Pelé"],
  ["Change will not come if we wait for some other person or some other time. We are the ones we’ve been waiting for.", "Barack Obama"],
  ["The more difficult the victory, the greater the happiness in winning.", "Pelé"],
  ["Success is a lousy teacher. It seduces smart people into thinking they can’t lose.", "Bill Gates"],
  ["Ease is a greater threat to progress than hardship.", "Denzel Washington"],
  ["Everything is practice.", "Pelé"],
  ["Dreams without goals are just dreams.", "Denzel Washington"],
  ["Enthusiasm is everything. It must be taut and vibrating like a guitar string.", "Pelé"],
  ["Do what you have to do, to do what you want to do.", "Denzel Washington"],
  ["You have to fight to reach your dream. Sacrifice and work hard for it.", "Lionel Messi"],
  ["It’s always Day 1.", "Jeff Bezos"],
  ["The learn-it-all does better than the know-it-all.", "Satya Nadella"],
  ["The day you think there’s no improvement to be made is a sad one for any player.", "Lionel Messi"],
  ["It took me 17 years to become an overnight success.", "Lionel Messi"],
  ["I start early and I stay late, day after day, year after year.", "Lionel Messi"],
  ["Which ring is my favourite? The next one.", "Tom Brady"],
  ["The process is more important than the results.", "MS Dhoni"],
  ["You can overcome anything if you love something enough.", "Lionel Messi"],
  ["Talent without working hard is nothing.", "Cristiano Ronaldo"],
  ["Effortless is a myth.", "Roger Federer"],
  ["We don’t want to tell our dreams. We want to show them.", "Cristiano Ronaldo"],
  ["If you think you’re perfect already, then you never will be.", "Cristiano Ronaldo"],
  ["Losing is not my enemy… fear of losing is my enemy.", "Rafael Nadal"],
  ["I take things as they come, and I give everything I have.", "Zinedine Zidane"],
  ["You have to be able to accept failure to get better.", "LeBron James"],
  ["Every disadvantage has its advantage.", "Johan Cruyff"],
  ["Success is not an accident, success is actually a choice.", "Stephen Curry"],
  ["When people succeed, it’s because of hard work. Luck has nothing to do with it.", "Diego Maradona"],
  ["Be humble. Be hungry. And always be the hardest worker in the room.", "Dwayne Johnson"],
  ["Be the best version of you.", "Stephen Curry"],
  ["I learned all about life with a ball at my feet.", "Ronaldinho"],
  ["It’s fine to celebrate success, but it is more important to heed the lessons of failure.", "Bill Gates"],
  ["Hard work beats talent when talent doesn’t work hard.", "Tim Notke, basketball coach"],
  ["The best investment you can make is in yourself.", "Warren Buffett"],
  ["If you give up the first time, you’ll always give up.", "Sir Alex Ferguson"],
  ["Today I will do what others won’t, so tomorrow I can accomplish what others can’t.", "Jerry Rice"],
  ["Every action you take is a vote for the type of person you wish to become.", "James Clear"],
  ["Practice makes permanent.", "Bobby Robson"],
  ["You do not rise to the level of your goals. You fall to the level of your systems.", "James Clear"],
  ["There’s nothing wrong with losing — there’s something wrong with not trying.", "Bobby Robson"],
  ["Dream big. Start small. But most of all, start.", "Simon Sinek"],
  ["To be a great team you need great mentality and great solidarity.", "Arsène Wenger"],
  ["Some people want it to happen, some wish it would happen, others make it happen.", "Michael Jordan"],
  ["Success isn’t always about greatness. It’s about consistency.", "Dwayne Johnson"],
  ["Success is partly chosen and partly the result of hard work.", "Arsène Wenger"],
  ["You can’t put a limit on anything. The more you dream, the farther you get.", "Michael Phelps"],
  ["The target should be to do it so well that it becomes an art.", "Arsène Wenger"],
  ["I don’t think limits.", "Usain Bolt"],
  ["The team, not the individual, is the ultimate champion.", "Mia Hamm"],
  ["Success is not a goal to reach or a finish line to cross. It is a system to improve, an endless process to refine.", "James Clear"],
  ["If you can’t get a miracle, become one.", "Nick Vujicic"],
  ["Celebrate what you’ve accomplished, but raise the bar higher each time you succeed.", "Mia Hamm"],
  ["Don’t stop when you’re tired. Stop when you’re done.", "David Goggins"],
  ["Somewhere behind the athlete you’ve become are the dreamers who believed.", "Mia Hamm"],
  ["We are our choices.", "Jeff Bezos"],
  ["Lead from wherever you are.", "Abby Wambach"],
  ["When the season starts, the aim is to win everything — with the team.", "Lionel Messi"],
  ["I’m always trying to improve and evolve as a player.", "Cristiano Ronaldo"],
  // Stoicism: the four virtues (wisdom, courage, justice, self-control), 8 each
  ["Men are disturbed not by things, but by the views which they take of them.", "Epictetus"],
  ["We suffer more often in imagination than in reality.", "Seneca"],
  ["Begin at once to live, and count each separate day as a separate life.", "Seneca"],
  ["While we are postponing, life speeds by.", "Seneca"],
  ["He who is everywhere is nowhere.", "Seneca"],
  ["It is impossible for a man to learn what he thinks he already knows.", "Epictetus"],
  ["If you wish to improve, be content to appear foolish and stupid.", "Epictetus"],
  ["The happiness of your life depends upon the quality of your thoughts.", "Marcus Aurelius"],
  ["The impediment to action advances action. What stands in the way becomes the way.", "Marcus Aurelius"],
  ["It is not because things are difficult that we do not dare; it is because we do not dare that they are difficult.", "Seneca"],
  ["Difficulties strengthen the mind, as labour does the body.", "Seneca"],
  ["Fire tests gold, suffering tests brave men.", "Seneca"],
  ["It is a rough road that leads to the heights of greatness.", "Seneca"],
  ["No man is crushed by misfortune unless he has first been deceived by prosperity.", "Seneca"],
  ["Never let the future disturb you. You will meet it, if you have to, with the same weapons of reason which today arm you against the present.", "Marcus Aurelius"],
  ["How long are you going to wait before you demand the best for yourself?", "Epictetus"],
  ["Waste no more time arguing about what a good man should be. Be one.", "Marcus Aurelius"],
  ["What is not good for the swarm is not good for the bee.", "Marcus Aurelius"],
  ["Wherever there is a human being, there is an opportunity for a kindness.", "Seneca"],
  ["The best revenge is to be unlike him who performed the injury.", "Marcus Aurelius"],
  ["If it is not right, do not do it; if it is not true, do not say it.", "Marcus Aurelius"],
  ["We were born to work together like feet, hands, and eyes, like the two rows of teeth, upper and lower.", "Marcus Aurelius"],
  ["He who does wrong does wrong against himself.", "Marcus Aurelius"],
  ["Associate with people who are likely to improve you. Welcome those whom you are capable of improving. Men learn as they teach.", "Seneca"],
  ["No man is free who is not master of himself.", "Epictetus"],
  ["First say to yourself what you would be; and then do what you have to do.", "Epictetus"],
  ["Wealth consists not in having great possessions, but in having few wants.", "Epictetus"],
  ["It is not the man who has too little, but the man who craves more, that is poor.", "Seneca"],
  ["Most powerful is he who has himself in his own power.", "Seneca"],
  ["Very little is needed to make a happy life; it is all within yourself, in your way of thinking.", "Marcus Aurelius"],
  ["Do every act of your life as though it were the very last act of your life.", "Marcus Aurelius"],
  ["Don't let your reflection on the whole sweep of life crush you.", "Marcus Aurelius"],
  // Women leaders and pioneers: encouragement for girls
  ["One child, one teacher, one book, one pen can change the world.", "Malala Yousafzai"],
  ["We realise the importance of our voices only when we are silenced.", "Malala Yousafzai"],
  ["There is no limit to what we, as women, can accomplish.", "Michelle Obama"],
  ["Success isn't about how much money you make; it's about the difference you make in people's lives.", "Michelle Obama"],
  ["The path from dreams to success does exist. May you have the vision to find it, the courage to get on to it, and the perseverance to follow it.", "Kalpana Chawla"],
  ["You cannot shake hands with a clenched fist.", "Indira Gandhi"],
  ["Nothing in life is to be feared, it is only to be understood.", "Marie Curie"],
  ["The most effective way to do it, is to do it.", "Amelia Earhart"],
  ["You must do the thing you think you cannot do.", "Eleanor Roosevelt"],
  ["You must never be fearful about what you are doing when it is right.", "Rosa Parks"],
  ["Women belong in all places where decisions are being made.", "Ruth Bader Ginsburg"],
  ["Fight for the things that you care about, but do it in a way that will lead others to join you.", "Ruth Bader Ginsburg"],
  ["You may be the first. Don't be the last.", "Kamala Harris"],
  ["It takes courage and strength to be empathetic.", "Jacinda Ardern"],
  ["What would you do if you weren't afraid?", "Sheryl Sandberg"],
  ["A champion is defined not by their wins but by how they can recover when they fall.", "Serena Williams"],
  ["I'd rather regret the risks that didn't work out than the chances I didn't take at all.", "Simone Biles"],
  ["It took me quite a long time to develop a voice, and now that I have it, I am not going to be silent.", "Madeleine Albright"],
  ["Never be limited by other people's limited imaginations.", "Mae Jemison"],
  ["Like what you do, and then you will do your best.", "Katherine Johnson"],
  ["You are never too small to make a difference.", "Greta Thunberg"],
  ["Even the smallest person can change the course of the future.", "Galadriel, The Lord of the Rings"],
];
// Inspirational Bible verses (mixed in with the quotes every day)
const VERSES = [
  ["I can do all things through Christ who strengthens me.", "Philippians 4:13"],
  ["Be strong and courageous. Do not be afraid, for the Lord your God is with you wherever you go.", "Joshua 1:9"],
  ["Whatever you do, work at it with all your heart.", "Colossians 3:23"],
  ["Let us run with perseverance the race marked out for us.", "Hebrews 12:1"],
  ["Those who hope in the Lord will renew their strength; they will run and not grow weary.", "Isaiah 40:31"],
  ["Commit to the Lord whatever you do, and your plans will succeed.", "Proverbs 16:3"],
  ["The Lord is my strength and my shield; my heart trusts in him.", "Psalm 28:7"],
  ["For I know the plans I have for you — plans to give you hope and a future.", "Jeremiah 29:11"],
  ["Trust in the Lord with all your heart, and lean not on your own understanding.", "Proverbs 3:5"],
  ["Everyone who competes in the games trains with discipline.", "1 Corinthians 9:25"],
  ["Run in such a way as to get the prize.", "1 Corinthians 9:24"],
  ["I press on toward the goal to win the prize.", "Philippians 3:14"],
  ["Whoever is faithful in little will be faithful in much.", "Luke 16:10"],
  ["Let us not become weary in doing good, for in due time we will reap a harvest.", "Galatians 6:9"],
  ["He gives strength to the weary and increases the power of the weak.", "Isaiah 40:29"],
  ["The plans of the diligent lead surely to abundance.", "Proverbs 21:5"],
  ["Whatever your hand finds to do, do it with all your might.", "Ecclesiastes 9:10"],
  ["Be strong, and let your heart take courage.", "Psalm 31:24"],
  ["In their hearts humans plan their course, but the Lord establishes their steps.", "Proverbs 16:9"],
  ["Iron sharpens iron, so one person sharpens another.", "Proverbs 27:17"],
  ["Be on your guard; stand firm in the faith; be courageous; be strong.", "1 Corinthians 16:13"],
  ["Cast all your anxiety on him, because he cares for you.", "1 Peter 5:7"],
  ["Be strong in the Lord and in his mighty power.", "Ephesians 6:10"],
  ["A cheerful heart is good medicine.", "Proverbs 17:22"],
  ["Wait for the Lord; be strong and take heart.", "Psalm 27:14"],
  ["Encourage one another and build each other up.", "1 Thessalonians 5:11"],
  ["Humble yourselves before the Lord, and he will lift you up.", "James 4:10"],
  ["Whatever is true, whatever is noble, whatever is right — think about such things.", "Philippians 4:8"],
  ["The Lord will fight for you; you need only to be still.", "Exodus 14:14"],
  ["Patience is better than pride.", "Ecclesiastes 7:8"],
  ["A good name is more desirable than great riches.", "Proverbs 22:1"],
  ["Train yourself to be godly.", "1 Timothy 4:7"],
  ["Do everything in love.", "1 Corinthians 16:14"],
  ["Where there is no vision, the people perish.", "Proverbs 29:18"],
  ["Do not be overcome by evil, but overcome evil with good.", "Romans 12:21"],
  ["Plans fail for lack of counsel, but with many advisers they succeed.", "Proverbs 15:22"],
  ["The Lord gives wisdom; from his mouth come knowledge and understanding.", "Proverbs 2:6"],
  ["Let your light shine before others.", "Matthew 5:16"],
  ["Be joyful in hope, patient in affliction, faithful in prayer.", "Romans 12:12"],
  ["I praise you because I am fearfully and wonderfully made.", "Psalm 139:14"],
  ["She is clothed with strength and dignity; she can laugh at the days to come.", "Proverbs 31:25"],
];
// Quotes and verses are mixed together every day (one shared pool).
// Today's quote as a pop-up for 5 seconds when the app opens (once per visit; tap to close early).
let quotePopupShown = false;
function showQuotePopup() {
  if (quotePopupShown) return;
  quotePopupShown = true;
  const [qt, qa] = quoteOfDay();
  const el = document.createElement("div");
  el.className = "qpop";
  el.setAttribute("role", "dialog");
  el.innerHTML = `<div class="qpop-card quote">“${esc(qt)}”<span class="q-by">— ${esc(qa)}</span></div>`;
  document.body.appendChild(el);
  const close = () => { if (!el.isConnected || el.classList.contains("out")) return; el.classList.add("out"); setTimeout(() => el.remove(), 400); };
  el.onclick = close;
  setTimeout(close, 5000);
}
// A new random quote or verse each time the app is opened or refreshed.
// Picked once per page load so the pop-up and the Today card match; never the same as last time.
let pickedQuote = null;
const QUOTE_POOL = [...QUOTES, ...VERSES];
function quoteOfDay() {
  if (pickedQuote) return pickedQuote;
  const list = QUOTE_POOL;
  let last = null;
  try { last = localStorage.getItem("gia-last-quote"); } catch (_) {}
  let i, tries = 0;
  do { i = Math.floor(Math.random() * list.length); } while (list[i][0] === last && list.length > 1 && ++tries < 10);
  pickedQuote = list[i];
  try { localStorage.setItem("gia-last-quote", pickedQuote[0]); } catch (_) {}
  return pickedQuote;
}

// date string of the n-th upcoming school day (Mon–Fri), today included
function workingHorizon(n = 2) {
  const d = new Date(); d.setHours(12, 0, 0, 0);
  let c = 0;
  for (let i = 0; i < 21; i++) {
    const wd = d.getDay();
    if (wd >= 1 && wd <= 5) { c++; if (c >= n) return ymd(d); }
    d.setDate(d.getDate() + 1);
  }
  return ymd(d);
}
// Homework must be finished in advance: by the school day before it's due,
// or at the latest the previous Saturday (if the day-before falls on Sunday).
function effectiveDue(dueStr) {
  if (!dueStr) return "";
  const d = new Date(dueStr + "T12:00:00");
  d.setDate(d.getDate() - 1);
  if (d.getDay() === 0) d.setDate(d.getDate() - 1); // Sunday → Saturday
  return ymd(d);
}

// ---------- AUTH ----------
if (!CONFIGURED) {
  $("loginScreen").classList.remove("hidden");
  $("setupNote").classList.remove("hidden");
} else {
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      ME = user;
      MY_NAME = nameFor(user.email);
      $("loginScreen").classList.add("hidden");
      $("app").classList.remove("hidden");
      $("whoami").textContent = MY_NAME;
      showQuotePopup();
      await ensureSeed();
      subscribeAll();
      initRevision({
        db, me: () => ME, nameFor, isParent: isMum,
        fs: { collection, doc, addDoc, setDoc, getDoc, updateDoc, deleteDoc, onSnapshot, query, serverTimestamp },
        onChange: () => { renderToday(); renderDashboard(); scheduleProgress(); },
      });
      initWorkout({
        db, me: () => ME, people: PEOPLE, el: $("woRoot"),
        fs: { collection, doc, setDoc, onSnapshot, query },
        onChange: renderDashboard,
      });
    } else {
      ME = null;
      $("app").classList.add("hidden");
      $("loginScreen").classList.remove("hidden");
    }
  });
}

$("loginBtn").onclick = async () => {
  if (!CONFIGURED) return;
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
  } catch (e) { $("loginMsg").textContent = friendlyErr(e); }
};
$("forgotBtn").onclick = async () => {
  if (!CONFIGURED) return;
  const email = $("email").value.trim();
  $("loginMsg").textContent = ""; $("loginInfo").textContent = "";
  if (!email) { $("loginMsg").textContent = "Type your email above first, then tap Forgot password."; return; }
  try {
    await sendPasswordResetEmail(auth, email);
    $("loginInfo").textContent = `If ${email} has an account, a reset link is on its way. Check spam, and use only the newest email: each new request cancels the older links.`;
  } catch (e) { $("loginMsg").textContent = friendlyErr(e); }
};
$("logoutBtn").onclick = () => auth && signOut(auth);
function friendlyErr(e) {
  const m = (e.code || "").replace("auth/", "").replace(/-/g, " ");
  return m ? m.charAt(0).toUpperCase() + m.slice(1) : "Something went wrong";
}

// ---------- TABS ----------
function activateTab(name) {
  document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x.dataset.tab === name));
  document.querySelectorAll(".tab-panel").forEach(x => x.classList.remove("active"));
  const panel = $("tab-" + name); if (panel) panel.classList.add("active");
  if (name === "progress") loadProgress();
  if (name === "home") renderDashboard();
  if (name === "revision") renderRevision();
  if (name === "workout") renderWorkout();
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tab").forEach(t => { t.onclick = () => activateTab(t.dataset.tab); });

// ---------- SEED defaults on first run ----------
async function ensureSeed() {
  const metaRef = doc(db, "meta", "seeded");
  try {
    const snap = await getDoc(metaRef);
    if (snap.exists()) { const at = snap.data().at; if (at && at.toDate) APP_START = ymd(at.toDate()); return; }
    await setDoc(metaRef, { at: serverTimestamp() }); // claim first so two devices don't both seed
    const practice = ["Stretching (10 min)", "Basic stances (horse, bow)", "Kicks and punches drill", "Practise my form (taolu)"];
    for (const p of practice) await addDoc(collection(db, "routines"), { title: p, kind: "practice" });
  } catch (e) { console.warn("seed skipped", e); }
}

// ---------- LIVE SUBSCRIPTIONS ----------
function scheduleProgress() { clearTimeout(progressTimer); progressTimer = setTimeout(loadProgress, 800); }
function subscribeAll() {
  onSnapshot(query(collection(db, "homework")), s => { cache.homework = rows(s); renderHomework(); renderToday(); renderDashboard(); scheduleProgress(); });
  onSnapshot(query(collection(db, "creations")), s => { cache.creations = rows(s); renderCreations(); renderDashboard(); scheduleProgress(); });
  onSnapshot(query(collection(db, "wushulog")), s => { cache.wushu = new Map(s.docs.map(d => [d.id, d.data()])); renderWushu(); renderToday(); renderDashboard(); scheduleProgress(); });
  onSnapshot(query(collection(db, "wushuevents")), s => { cache.events = rows(s); renderEvents(); renderToday(); renderDashboard(); });
  onSnapshot(query(collection(db, "routines")), s => { cache.routines = rows(s); renderPractice(); });
  onSnapshot(doc(db, "dailylog", todayStr()), s => { cache.dailylog = s.exists() ? s.data() : {}; renderPractice(); });
  onSnapshot(query(collection(db, "books")), s => { cache.books = rows(s); renderReading(); renderDashboard(); });
  onSnapshot(query(collection(db, "readinglog")), s => { cache.reading = new Map(s.docs.map(d => [d.id, d.data()])); renderReading(); renderDashboard(); });
  onSnapshot(query(collection(db, "holidays")), s => { cache.holidays = rows(s); renderToday(); renderWushu(); });
  loadProgress();
}

// ---------- TODAY / PLAN ----------
(function fillDaySelect() {
  const sel = $("planDay");
  for (let i = 0; i < 7; i++) {
    const ds = addDays(todayStr(), i);
    const o = document.createElement("option");
    o.value = ds;
    o.textContent = i === 0 ? `Today · ${fmtDate(ds)}` : fmtDate(ds);
    sel.appendChild(o);
  }
  sel.onchange = renderToday;
})();

function pendingHw() {
  return cache.homework
    .filter(h => h.status !== "done")
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
}

// Attended / Missed / Cancelled / Rescheduled controls for one class date.
function wushuControls(date) {
  const log = wuLog(date) || {};
  const st = log.status;
  const wrap = document.createElement("div");
  const row = document.createElement("div"); row.className = "stage-btns wu-btns";
  const mk = (label, cls, on, fn) => { const b = document.createElement("button"); b.textContent = label; b.className = cls + (on ? " on" : ""); b.onclick = fn; row.appendChild(b); return b; };
  const why = document.createElement("div"); why.className = "stage-btns"; why.style.display = "none";
  why.innerHTML = `<span class="muted small" style="align-self:center">Why?</span>` + MISS_REASONS.map(r => `<button data-r="${esc(r)}">${esc(r)}</button>`).join("");
  why.querySelectorAll("button").forEach(b => b.onclick = () => setWushu(date, { status: "missed", reason: b.dataset.r, note: "" }));
  const form = document.createElement("div");
  form.style.marginTop = "8px"; form.style.display = "none";
  form.innerHTML = `<div class="muted small">Moved to:</div>
    <input type="date" class="mininput" value="${log.toDate || date}" />
    <div class="grid2" style="margin-top:6px"><input type="time" class="mininput" value="${log.from || "17:00"}" /><input type="time" class="mininput" value="${log.to || "18:30"}" /></div>
    <button class="btn tiny primary" style="margin-top:8px">Save new time</button>`;
  form.querySelector("button").onclick = () => {
    const ins = form.querySelectorAll("input");
    if (!ins[0].value || !ins[1].value || !ins[2].value) return;
    setWushu(date, { status: "rescheduled", toDate: ins[0].value, from: ins[1].value, to: ins[2].value });
  };
  const future = date > todayStr();
  if (!future) mk("✅ Attended", "att", st === "attended", () => setWushu(date, st === "attended" ? null : { status: "attended" }));
  if (!future) mk("❌ Missed", "miss", st === "missed", () => { if (st === "missed") setWushu(date, null); else why.style.display = why.style.display === "none" ? "flex" : "none"; });
  mk("🚫 Cancelled", "canc", st === "cancelled", () => setWushu(date, st === "cancelled" ? null : { status: "cancelled" }));
  mk("🔁 Rescheduled", "canc", st === "rescheduled", () => { form.style.display = form.style.display === "none" ? "block" : "none"; });
  wrap.append(row, why, form);
  return wrap;
}
function wushuStatusText(date) {
  const l = wuLog(date);
  if (!l) return date > todayStr() ? "🥋 Wushu 5–6:30pm" : date === todayStr() ? "🥋 Wushu today 5–6:30pm" : "🥋 Not marked yet";
  if (l.status === "attended") return "✅ Attended Wushu";
  if (l.status === "missed") return `❌ Missed Wushu (${esc(l.reason)})${l.madeUp ? " · made up ✓" : ""}`;
  if (l.status === "cancelled") return "🚫 Class cancelled — extra study time";
  if (l.status === "rescheduled") return `🔁 Class moved to ${fmtDate(l.toDate)} · ${fmtT(l.from)}–${fmtT(l.to)}`;
  return "🥋 Wushu";
}

function renderToday() {
  if (!ME) return;
  const selDate = $("planDay").value || todayStr();
  const day = new Date(selDate + "T12:00:00").getDay();
  $("todayTitle").textContent = `${DAY_NAMES[day]} · ${fmtDayMonth(selDate)}`;
  const holiday = isHoliday(selDate);
  const wl = wuLog(selDate);
  const noWushu = !!wl && ["missed", "cancelled", "rescheduled"].includes(wl.status);
  renderHolidayBox(selDate);
  renderTimetable(day, isHoliday(selDate), selDate);

  const alerts = $("dueAlerts"); alerts.innerHTML = "";
  const t = todayStr();
  const over = pendingHw().filter(h => h.due && effectiveDue(h.due) < t);
  const due = pendingHw().filter(h => h.due && effectiveDue(h.due) === t);
  if (over.length) addAlert(alerts, "red", `⚠️ ${over.length} overdue: ${over.map(h => h.subject).join(", ")}`);
  if (due.length) addAlert(alerts, "amber", `📌 Do today (due next school day): ${due.map(h => h.subject).join(", ")}`);
  if (!over.length && !due.length) addAlert(alerts, "green", "✅ Nothing overdue — nice work!");
  upcomingTests().filter(x => x.date >= selDate && x.date <= addDays(selDate, 7)).forEach(x => {
    const n = Math.round((new Date(x.date + "T12:00:00") - new Date(selDate + "T12:00:00")) / 864e5);
    addAlert(alerts, n <= 1 ? "red" : "amber", `📝 ${x.name} test ${n === 0 ? "today" : n === 1 ? "tomorrow" : "on " + fmtDate(x.date)}`);
  });
  const revToday = sessionsFor(selDate);
  if (revToday.length) addAlert(alerts, "blue", `📖 ${revToday.length} revision session${revToday.length > 1 ? "s" : ""} in the plan below. Tick them off in the Revision tab.`);
  const revMissed = overdueSessions();
  if (selDate === t && revMissed.length) addAlert(alerts, "amber", `📖 ${revMissed.length} missed revision session${revMissed.length > 1 ? "s" : ""}: catch up in the Revision tab.`);
  const ev = cache.events.filter(x => x.date >= selDate).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (ev && ev.date <= addDays(selDate, 14)) addAlert(alerts, "blue", `🏅 ${ev.name} on ${fmtDate(ev.date)}${ev.location ? " · " + ev.location : ""}`);
  if (selDate === t) {
    const behind = creationsExpected() - finishedCreations().length;
    if (behind > 0) addAlert(alerts, "amber", `🎨 ${behind} creation${behind > 1 ? "s" : ""} behind pace (${finishedCreations().length}/${CREATIONS.goal}). Use a free slot to make one.`);
  }
  for (const [orig, l] of cache.wushu) {
    if (l.status === "rescheduled" && l.toDate === selDate) addAlert(alerts, "blue", `🥋 Rescheduled Wushu today: ${fmtT(l.from)}–${fmtT(l.to)} (moved from ${fmtDate(orig)})`);
  }
  if (holiday) addAlert(alerts, "green", "🎉 Holiday — no school today!");

  if (WUSHU_DAYS.includes(day) && !holiday) {
    const box = document.createElement("div");
    box.className = "alert " + (noWushu ? "amber" : "green");
    box.innerHTML = `<div style="margin-bottom:4px">${wushuStatusText(selDate)}</div>`;
    box.appendChild(wushuControls(selDate));
    alerts.appendChild(box);
  }

  const [qt, qa] = quoteOfDay();
  $("dayQuote").innerHTML = `“${esc(qt)}”<span class="q-by">— ${esc(qa)}</span>`;

  const tl = $("timeline"); tl.innerHTML = "";
  const items = pendingHw().map(h => ({ subject: h.subject, task: h.task, mins: h.mins, due: h.due }))
    .concat(sessionsFor(selDate).map(s => ({ subject: "📖 " + subjectName(s.subject) + " revision", task: s.title, mins: s.mins || 45 })));
  const plan = buildDayPlan(day, items, { noWushu, holiday });
  if (plan.rest) {
    tl.innerHTML = `<div class="block rest"><div class="t">All day</div><div class="b">${plan.note}</div></div>`;
    return;
  }
  if (plan.note) tl.insertAdjacentHTML("beforeend", `<div class="block rest"><div class="t">Note</div><div class="b">${plan.note}</div></div>`);
  // Today's lessons go under the School block.
  const lessons = holiday ? [] : lessonsOn(day);
  const lessonLine = lessons.map(l => `${lessonName(l)} ${fmtT(l.from)}`).join(" · ");
  plan.blocks.forEach(b => {
    const el = document.createElement("div");
    el.className = "block " + (b.kind === "rest" ? "rest" : b.kind === "fixed" ? "fixed" : "");
    const sub = /School/.test(b.title) && lessonLine ? lessonLine : b.sub;
    el.innerHTML = `<div class="t">${b.time}</div><div class="b">${esc(b.title)}${sub ? `<div class="b-sub">${esc(sub)}</div>` : ""}</div>`;
    tl.appendChild(el);
  });
  if (plan.overflow.length) {
    tl.insertAdjacentHTML("beforeend", `<div class="block"><div class="t">⚠️ Spillover</div><div class="b">Couldn't fit: ${plan.overflow.map(h => esc(h.subject) + " (" + h.mins + "m left)").join(", ")}<div class="b-sub">Move some to Saturday morning or start earlier.</div></div></div>`);
  }
}
// Short lesson names for the timetable card and the School block.
const LESSON_SHORT = { "Mathematics": "Math", "Games & fitness": "Fitness", "Coordinator time": "CT", "Comprehensive Sexuality Education": "CSE", "Vaayu sessions": "Vaayu S" };
const lessonName = (l) => LESSON_SHORT[l.subject] || l.subject;
// 🏫 School week (Today tab, under the alerts), styled like Jake's: the selected day
// is highlighted, and the current lesson too when it's today.
function renderTimetable(selDay, holiday, selDate) {
  const box = $("ttBox"); if (!box) return;
  const t12 = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return `${h > 12 ? h - 12 : h}:${String(m).padStart(2, "0")}`; };
  const nowHM = new Date().toTimeString().slice(0, 5);
  const isToday = selDate === todayStr();
  const grid = [1, 2, 3, 4, 5].map(d => {
    const sel = d === selDay && !holiday;
    const cells = lessonsOn(d).map(l => {
      const now = sel && isToday && nowHM >= l.from && nowHM < l.to;
      return `<div class="tt-cell ${now ? "now" : ""}"><span class="muted">${t12(l.from)}</span> ${esc(lessonName(l))}</div>`;
    }).join("");
    return `<div class="tt-col ${sel ? "on" : ""}"><div class="tt-day">${DAY_NAMES[d].slice(0, 3)}</div>${cells}</div>`;
  }).join("");
  const note = holiday ? "Holiday: no school" : !lessonsOn(selDay).length ? (isToday ? "No school today" : `No school on ${DAY_NAMES[selDay]}`) : "";
  box.innerHTML = `<div class="card tt-card"><div class="row-between"><b>🏫 School timetable</b>${note ? `<span class="muted small">${note}</span>` : ""}</div><div class="tt-scroll"><div class="tt-grid">${grid}</div></div></div>`;
}

function addAlert(parent, cls, txt) {
  const d = document.createElement("div"); d.className = "alert " + cls; d.textContent = txt; parent.appendChild(d);
}
function renderHolidayBox(selDate) {
  const box = $("holidayBox"); if (!box) return;
  const onHol = isHoliday(selDate);
  let html = `<div class="card add-card" style="margin-top:14px"><b>🎉 Holidays</b>
    <div class="muted small" style="margin:4px 0 8px">${onHol ? "This day is a holiday — no school 🎉" : "Mark school holidays (a single day or a longer break) so the plan gives a day off."}</div>
    <div class="grid2"><label class="mins">From<input type="date" id="holFrom" value="${selDate}" /></label><label class="mins">To<input type="date" id="holTo" value="${selDate}" /></label></div>
    <input type="text" id="holName" placeholder="Name (optional) e.g. Mid-term break" />
    <button class="btn primary" id="holAdd">Add holiday</button>`;
  if (cache.holidays.length) {
    html += `<div class="list" style="margin-top:10px">` +
      [...cache.holidays].sort((a, b) => (a.from || "").localeCompare(b.from || "")).map(h =>
        `<div class="item"><div class="item-main"><div class="item-title">${h.from === h.to ? fmtDate(h.from) : `${fmtDate(h.from)} → ${fmtDate(h.to)}`}</div>${h.name ? `<div class="item-sub">${esc(h.name)}</div>` : ""}</div><button class="del" data-id="${h.id}">✕</button></div>`).join("") +
      `</div>`;
  }
  box.innerHTML = html + `</div>`;
  $("holAdd").onclick = async () => {
    const from = $("holFrom").value; let to = $("holTo").value || from;
    if (!from) return;
    if (to < from) to = from;
    await addDoc(collection(db, "holidays"), { from, to, name: $("holName").value.trim(), by: ME.email, at: serverTimestamp() });
  };
  box.querySelectorAll(".del[data-id]").forEach(b => b.onclick = () => deleteDoc(doc(db, "holidays", b.dataset.id)));
}

// ---------- HOMEWORK ----------
const HW_SUBJECTS = SUBJECTS.map(s => s.key);
// Subject picker grouped like the Revision tab (main subjects, then languages and Art).
const subjectOptions = () => SUBJECT_GROUPS.map(g => `<optgroup label="${esc(g.hwLabel || g.label)}">${SUBJECTS.filter(s => (s.group || "main") === g.key).map(s => `<option value="${esc(s.key)}">${esc(s.name)}</option>`).join("")}</optgroup>`).join("");
$("hwSubject").innerHTML = subjectOptions();
// "Due next lesson" quick-pick, from the school timetable.
function renderHwNext() {
  const box = $("hwNext"); if (!box) return;
  const subj = $("hwSubject").value;
  const next = nextLessonDate(subj, todayStr(), isHoliday);
  if (!next) { box.innerHTML = ""; return; }
  const after = nextLessonDate(subj, next, isHoliday);
  box.innerHTML = `<span class="muted small" style="align-self:center">Due:</span><button type="button" data-d="${next}">Next lesson · ${fmtDate(next)}</button>${after ? `<button type="button" data-d="${after}">The one after · ${fmtDate(after)}</button>` : ""}`;
  box.querySelectorAll("button").forEach(b => b.onclick = () => { $("hwDue").value = b.dataset.d; box.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); });
}
$("hwSubject").onchange = renderHwNext;
renderHwNext();
$("hwAdd").onclick = async () => {
  const task = $("hwTask").value.trim();
  if (!task) return;
  await addDoc(collection(db, "homework"), {
    subject: $("hwSubject").value, task, due: $("hwDue").value || "",
    mins: parseInt($("hwMins").value) || 45, status: "todo",
    addedBy: ME.email, createdAt: serverTimestamp(),
  });
  $("hwTask").value = "";
};
function buildHwEl(h) {
  const done = h.status === "done";
  const t = todayStr();
  let pill = "";
  if (!done && h.due) {
    const eff = effectiveDue(h.due);
    if (eff < t) pill = `<span class="pill over">overdue</span>`;
    else if (eff === t) pill = `<span class="pill today">do today</span>`;
    else pill = `<span class="pill soon">do by ${fmtDate(eff)}</span>`;
  }
  const sub = done
    ? `done${h.doneBy ? " by " + nameFor(h.doneBy) : ""}${h.doneAt && h.doneAt.toDate ? " · " + fmtDate(ymd(h.doneAt.toDate())) : ""}`
    : `${pill} ${h.due ? `· due ${fmtDate(h.due)}` : ""} · ${h.mins || 45} min`;
  const el = document.createElement("div");
  el.className = "item" + (done ? " done" : "");
  el.innerHTML = `
    <button class="check ${done ? "on" : ""}">${done ? "✓" : ""}</button>
    <div class="item-main">
      <div class="item-title"><span class="tag subj">${esc(subjectName(h.subject))}</span>${esc(h.task)}</div>
      <div class="item-sub">${sub}</div>
    </div>
    ${done ? "" : `<button class="edit" title="edit">✎</button>`}`;
  el.querySelector(".check").onclick = () => updateDoc(doc(db, "homework", h.id), {
    status: done ? "todo" : "done", doneBy: done ? "" : ME.email, doneAt: done ? null : serverTimestamp(),
  });
  const editBtn = el.querySelector(".edit");
  if (editBtn) editBtn.onclick = () => editHwForm(el, h);
  return el;
}
function editHwForm(el, h) {
  el.innerHTML = `<div class="item-main">
    <div class="grid2">
      <select class="select" data-f="subject">${subjectOptions()}</select>
      <input type="date" class="select" data-f="due" />
    </div>
    <input type="text" class="select" data-f="task" placeholder="Homework description" />
    <input type="number" class="select" data-f="mins" min="10" step="5" placeholder="Est. minutes" />
    <div class="stage-btns">
      <button class="btn tiny primary" data-act="save">Save</button>
      <button class="btn tiny ghost" data-act="cancel">Cancel</button>
    </div>
  </div>`;
  const f = (n) => el.querySelector(`[data-f="${n}"]`);
  f("subject").value = HW_SUBJECTS.includes(h.subject) ? h.subject : HW_SUBJECTS[0];
  f("due").value = h.due || "";
  f("task").value = h.task || "";
  f("mins").value = h.mins || 45;
  el.querySelector('[data-act="save"]').onclick = () => {
    const task = f("task").value.trim(); if (!task) return;
    updateDoc(doc(db, "homework", h.id), { subject: f("subject").value, task, due: f("due").value || "", mins: parseInt(f("mins").value) || 45 });
  };
  el.querySelector('[data-act="cancel"]').onclick = () => renderHomework();
}
function renderHomework() {
  const list = $("hwList"); list.innerHTML = "";
  const weekStart = mondayOf(new Date());
  const pending = pendingHw();
  const done = cache.homework.filter(h => h.status === "done");
  const doneThisWeek = done.filter(h => h.doneAt && h.doneAt.toDate && h.doneAt.toDate() >= weekStart).sort((a, b) => b.doneAt.toDate() - a.doneAt.toDate());
  const doneEarlier = done.filter(h => !(h.doneAt && h.doneAt.toDate && h.doneAt.toDate() >= weekStart));
  if (!pending.length) list.insertAdjacentHTML("beforeend", `<p class="muted small">${cache.homework.length ? "No homework to do right now 🎉" : "No homework yet. Add this week's tasks above 👆"}</p>`);
  pending.forEach(h => list.appendChild(buildHwEl(h)));
  list.insertAdjacentHTML("beforeend", `<h3 class="section-h">✅ Completed this week (${doneThisWeek.length})</h3>`);
  if (!doneThisWeek.length) list.insertAdjacentHTML("beforeend", `<p class="muted small">Nothing ticked off yet this week — let's change that! 💪</p>`);
  doneThisWeek.forEach(h => list.appendChild(buildHwEl(h)));
  if (doneEarlier.length) {
    list.insertAdjacentHTML("beforeend", `<h3 class="section-h">Earlier completed</h3>`);
    doneEarlier.forEach(h => list.appendChild(buildHwEl(h)));
  }
}

// ---------- CREATIONS ----------
$("crAdd").onclick = async () => {
  const title = $("crTitle").value.trim();
  if (!title) { $("crTitle").focus(); return; }
  await addDoc(collection(db, "creations"), {
    title, type: $("crType").value, emotion: $("crEmotion").value.trim(), doneOn: $("crDate").value || "",
    skill: $("crSkill").value.trim(), next: false, wins: false, substack: false,
    addedBy: ME.email, createdAt: serverTimestamp(),
  });
  ["crTitle", "crEmotion", "crDate", "crSkill"].forEach(id => $(id).value = "");
};
const DONE_STEPS = [["next", "Uploaded on Next"], ["wins", "Added to weekly wins"], ["substack", "Published on Substack"]];
function buildCreationEl(c) {
  const fin = isFinished(c);
  const allDone = fin && DONE_STEPS.every(([k]) => c[k]) && !!c.skill;
  const el = document.createElement("div");
  el.className = "item";
  const chk = (on, label, k) => `<button data-k="${k}" class="${on ? "on" : ""}">${on ? "☑" : "☐"} ${label}</button>`;
  el.innerHTML = `
    <div class="item-main">
      <div class="item-title">${allDone ? "🌟 " : ""}${esc(c.title)}</div>
      <div class="item-sub"><span class="tag cr-type">${esc(c.type || "Creation")}</span>${c.emotion ? `<span class="tag cr-emo">${esc(c.emotion)}</span>` : ""}${fin ? `finished ${fmtDate(c.doneOn)}` : `<span class="pill today">in progress</span>`}</div>
      ${c.skill ? `<div class="cr-skill">🌱 ${esc(c.skill)}</div>` : ""}
      <div class="stage-btns" style="margin-top:6px">
        ${fin ? "" : `<button data-act="finish" class="on">✓ Mark finished today</button>`}
        ${DONE_STEPS.map(([k, l]) => chk(!!c[k], l, k)).join("")}
        ${chk(!!c.skill, "Skill noted", "skill")}
      </div>
      <div class="cr-edit" style="display:none"></div>
    </div>
    <button class="edit" title="edit">✎</button>`;
  el.querySelectorAll("button[data-k]").forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (k === "skill") return openEdit();
    updateDoc(doc(db, "creations", c.id), { [k]: !c[k] });
  });
  const fb = el.querySelector('[data-act="finish"]');
  if (fb) fb.onclick = () => updateDoc(doc(db, "creations", c.id), { doneOn: todayStr() });
  const openEdit = () => {
    const box = el.querySelector(".cr-edit");
    box.style.display = "block";
    box.innerHTML = `<input class="mininput" data-f="title" placeholder="Title" />
      <div class="grid2" style="margin-top:6px">
        <select class="mininput" data-f="type">${["Sketch", "Mixed media", "Poem", "Short story", "Other"].map(x => `<option>${x}</option>`).join("")}</select>
        <input class="mininput" data-f="emotion" placeholder="Feeling" />
      </div>
      <label class="mins" style="margin-top:6px">Finished on<input type="date" class="mininput" data-f="doneOn" /></label>
      <input class="mininput" data-f="skill" placeholder="Skill learned or improved" />
      <div class="stage-btns"><button class="btn tiny primary" data-act="save">Save</button><button class="btn tiny ghost" data-act="cancel">Cancel</button><button class="btn tiny ghost" data-act="del">Delete</button></div>`;
    const f = (n) => box.querySelector(`[data-f="${n}"]`);
    f("title").value = c.title || ""; f("type").value = c.type || "Other"; f("emotion").value = c.emotion || "";
    f("doneOn").value = c.doneOn || ""; f("skill").value = c.skill || "";
    f("skill").focus();
    box.querySelector('[data-act="save"]').onclick = () => {
      const title = f("title").value.trim(); if (!title) return;
      updateDoc(doc(db, "creations", c.id), { title, type: f("type").value, emotion: f("emotion").value.trim(), doneOn: f("doneOn").value || "", skill: f("skill").value.trim() });
    };
    box.querySelector('[data-act="cancel"]').onclick = () => { box.style.display = "none"; };
    box.querySelector('[data-act="del"]').onclick = () => { if (confirm(`Delete “${c.title}”?`)) deleteDoc(doc(db, "creations", c.id)); };
  };
  el.querySelector(".edit").onclick = openEdit;
  return el;
}
function renderCreations() {
  $("missionBox").innerHTML = `“${esc(MISSION)}”<span class="q-by">— Gia</span>`;
  const fin = finishedCreations();
  const done = fin.length;
  const expected = creationsExpected();
  const t = todayStr();
  const m1Left = Math.ceil((new Date(CREATIONS.m1.by + "T12:00:00") - new Date(t + "T12:00:00")) / 864e5);
  const endLeft = Math.ceil((new Date(CREATIONS.by + "T12:00:00") - new Date(t + "T12:00:00")) / 864e5);
  const count = (k) => fin.filter(c => c[k]).length;
  $("crStats").innerHTML = `
    <div class="stat"><div class="n">${done}/${CREATIONS.goal}</div><div class="l">finished</div></div>
    <div class="stat"><div class="n">${Math.min(done, CREATIONS.m1.n)}/${CREATIONS.m1.n}</div><div class="l">by 13 Nov${m1Left >= 0 ? ` (${m1Left}d)` : ""}</div></div>
    <div class="stat"><div class="n">${count("next")}</div><div class="l">on Next</div></div>
    <div class="stat"><div class="n">${count("wins")}</div><div class="l">in weekly wins</div></div>
    <div class="stat"><div class="n">${count("substack")}</div><div class="l">on Substack</div></div>`;
  const pct = Math.round(100 * done / CREATIONS.goal), exp = Math.round(100 * expected / CREATIONS.goal);
  const behind = expected - done;
  $("crPace").innerHTML = `<div class="card">
    <div class="row-between"><b>🎯 ${CREATIONS.m1.n} by 13 Nov · ${CREATIONS.goal} by 31 Dec</b>${behind > 0 ? `<span class="pill over">behind by ${behind}</span>` : `<span class="pill" style="color:var(--good);background:var(--good-bg)">on pace ✓</span>`}</div>
    <div class="progress rv-pace"><div class="bar" style="width:${pct}%"></div><div class="rv-exp" style="left:${exp}%" title="where you should be today"></div></div>
    <div class="muted small">${done} finished · should be ~${expected} by today${endLeft > 0 ? ` · ${Math.max(0, CREATIONS.goal - done)} to go in ${endLeft} days` : ""}. Add the ones you've already made with their finish date so this is accurate.</div></div>`;

  const list = $("crList"); list.innerHTML = "";
  const wip = cache.creations.filter(c => !isFinished(c));
  if (!cache.creations.length) list.innerHTML = `<p class="muted small">No creations yet. Add your first one above 👆 (and any you've already finished, with the date).</p>`;
  if (wip.length) { list.insertAdjacentHTML("beforeend", `<h3 class="section-h">✏️ Working on</h3>`); wip.forEach(c => list.appendChild(buildCreationEl(c))); }
  // Finished, grouped by month (Substack publishes monthly)
  const byMonth = new Map();
  [...fin].sort((a, b) => b.doneOn.localeCompare(a.doneOn)).forEach(c => {
    const k = c.doneOn.slice(0, 7); if (!byMonth.has(k)) byMonth.set(k, []); byMonth.get(k).push(c);
  });
  if (fin.length) list.insertAdjacentHTML("beforeend", `<h3 class="section-h">✅ Finished (${done}/${CREATIONS.goal})</h3>`);
  for (const [k, items] of byMonth) {
    const label = new Date(k + "-01T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const pub = items.filter(c => c.substack).length;
    list.insertAdjacentHTML("beforeend", `<div class="month-h">${label} · ${items.length} made · ${pub}/${items.length} on Substack</div>`);
    items.forEach(c => list.appendChild(buildCreationEl(c)));
  }
  const skills = [...cache.creations].filter(c => c.skill).sort((a, b) => (b.doneOn || "9999").localeCompare(a.doneOn || "9999"));
  $("crSkills").innerHTML = skills.length
    ? `<div class="card"><ul class="pk-ul">${skills.map(c => `<li><b>${esc(c.skill)}</b> <span class="muted small">· ${esc(c.title)}${c.doneOn ? ", " + fmtDayMonth(c.doneOn) : ""}</span></li>`).join("")}</ul></div>`
    : `<p class="muted small">Each skill you note on a creation shows up here, so you can see how you've grown.</p>`;
}

// ---------- WUSHU TAB ----------
$("missReason").innerHTML = MISS_REASONS.map(r => `<option>${esc(r)}</option>`).join("");
$("missDate").value = todayStr();
$("missAdd").onclick = async () => {
  const date = $("missDate").value; if (!date) return;
  await setWushu(date, { status: "missed", reason: $("missReason").value, note: $("missNote").value.trim() });
  $("missNote").value = "";
};
function renderWushu() {
  if (!ME) return;
  const t = todayStr(), monthStart = t.slice(0, 8) + "01";
  const month = wushuStats(monthStart, t), q = wushuStats(addDays(t, -90), t);
  const monthName = new Date().toLocaleDateString("en-GB", { month: "long" });
  const missedAll = [...cache.wushu.values()].filter(l => l.status === "missed");
  $("wuStats").innerHTML = `
    <div class="stat"><div class="n">${month.held ? month.attended + "/" + month.held : "–"}</div><div class="l">classes in ${monthName}${month.pct !== null ? ` (${month.pct}%)` : ""}</div></div>
    <div class="stat"><div class="n" style="${month.missed ? "color:var(--amber)" : ""}">${month.missed}</div><div class="l">missed in ${monthName}</div></div>
    <div class="stat"><div class="n">${q.pct === null ? "–" : q.pct + "%"}</div><div class="l">attendance, last 3 months</div></div>
    <div class="stat"><div class="n">${missedAll.filter(l => l.madeUp).length}</div><div class="l">made up</div></div>`;

  // Recent + next classes, each with Attended / Missed / Cancelled / Rescheduled
  const box = $("wuRecent"); box.innerHTML = `<h3 class="section-h">🗓️ Recent classes</h3>`;
  const dates = [];
  for (let s = addDays(t, -14); s <= addDays(t, 6); s = addDays(s, 1)) if (isWushuDay(s) && !isHoliday(s)) dates.push(s);
  const past = dates.filter(s => s <= t).slice(-4), next = dates.find(s => s > t);
  const unmarkedNote = past.filter(s => !wuLog(s) && s < t && s >= APP_START).length;
  if (unmarkedNote) box.insertAdjacentHTML("beforeend", `<p class="muted small">${unmarkedNote} class${unmarkedNote > 1 ? "es" : ""} not marked yet: unmarked classes count as attended.</p>`);
  [...past.reverse(), next].filter(Boolean).forEach(s => {
    const c = document.createElement("div"); c.className = "item";
    c.innerHTML = `<div class="item-main"><div class="item-title">${fmtDate(s)}${s === t ? " · today" : s > t ? " · next class" : ""}</div><div class="item-sub">${wushuStatusText(s)}</div></div>`;
    c.querySelector(".item-main").appendChild(wushuControls(s));
    box.appendChild(c);
  });

  const list = $("missList"); list.innerHTML = "";
  if (!missedAll.length) { list.innerHTML = `<p class="muted small">No missed classes logged. 💪</p>`; return; }
  [...missedAll].sort((a, b) => b.date.localeCompare(a.date)).forEach(m => {
    const el = document.createElement("div"); el.className = "item" + (m.madeUp ? " done" : "");
    el.innerHTML = `<div class="item-main"><div class="item-title">${fmtDate(m.date)}</div>
      <div class="item-sub"><span class="tag">${esc(m.reason)}</span>${m.note ? esc(m.note) + " · " : ""}logged by ${esc(nameFor(m.by))}${m.madeUp ? ` · made up${m.madeUpOn ? " on " + fmtDate(m.madeUpOn) : ""} ✓` : ""}</div>
      <div class="stage-btns"><button data-act="mu" class="${m.madeUp ? "on" : ""}">${m.madeUp ? "↩︎ Not made up" : "🔁 Mark as made up"}</button></div>
      <div class="mu-form" style="display:none"><label class="mins" style="margin-top:6px">Made up on<input type="date" class="mininput" value="${t}" /></label><button class="btn tiny primary" style="margin-top:6px">Save</button></div></div>
      <button class="del" title="Remove">✕</button>`;
    const form = el.querySelector(".mu-form");
    el.querySelector('[data-act="mu"]').onclick = () => {
      if (m.madeUp) return updateDoc(doc(db, "wushulog", m.date), { madeUp: false, madeUpOn: "" });
      form.style.display = form.style.display === "none" ? "block" : "none";
    };
    form.querySelector("button").onclick = () => updateDoc(doc(db, "wushulog", m.date), { madeUp: true, madeUpOn: form.querySelector("input").value || t });
    el.querySelector(".del").onclick = () => { if (confirm(`Remove the missed class on ${fmtDate(m.date)}?`)) setWushu(m.date, null); };
    list.appendChild(el);
  });
}
$("evAdd").onclick = async () => {
  const name = $("evName").value.trim(); if (!name) return;
  await addDoc(collection(db, "wushuevents"), { name, date: $("evDate").value || "", location: $("evLoc").value.trim() });
  $("evName").value = ""; $("evLoc").value = "";
};
function renderEvents() {
  const list = $("evList"); list.innerHTML = "";
  if (!cache.events.length) { list.innerHTML = `<p class="muted small">No gradings or competitions yet. Add them when the dates are announced.</p>`; return; }
  [...cache.events].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999")).forEach(x => {
    const el = document.createElement("div"); el.className = "item" + (x.date && x.date < todayStr() ? " done" : "");
    el.innerHTML = `<div class="item-main"><div class="item-title">🏅 ${esc(x.name)}</div><div class="item-sub">${x.date ? fmtDate(x.date) : "date TBD"}${x.location ? " · " + esc(x.location) : ""}</div></div><button class="del">✕</button>`;
    el.querySelector(".del").onclick = () => deleteDoc(doc(db, "wushuevents", x.id));
    list.appendChild(el);
  });
}
$("pracAdd").onclick = async () => {
  const title = $("pracNew").value.trim(); if (!title) return;
  await addDoc(collection(db, "routines"), { title, kind: "practice" });
  $("pracNew").value = "";
};
function renderPractice() {
  const list = $("pracList"); list.innerHTML = "";
  const items = cache.routines.filter(r => r.kind === "practice");
  if (!items.length) { list.innerHTML = `<p class="muted small">No practice items yet.</p>`; return; }
  items.forEach(r => {
    const log = cache.dailylog[r.id];
    const el = document.createElement("div");
    el.className = "item" + (log ? " done" : "");
    el.innerHTML = `<button class="check ${log ? "on" : ""}">${log ? "✓" : ""}</button>
      <div class="item-main"><div class="item-title">${esc(r.title)}</div>${log && log.by ? `<div class="item-sub">done by ${esc(nameFor(log.by))}</div>` : ""}</div>
      <button class="del">✕</button>`;
    el.querySelector(".check").onclick = async () => {
      const cur = { ...cache.dailylog };
      if (log) delete cur[r.id]; else cur[r.id] = { by: ME.email };
      await setDoc(doc(db, "dailylog", todayStr()), cur);
    };
    el.querySelector(".del").onclick = () => { if (confirm(`Remove “${r.title}” from the practice list?`)) deleteDoc(doc(db, "routines", r.id)); };
    list.appendChild(el);
  });
}

// ---------- READING ----------
$("bkAdd").onclick = async () => {
  const title = $("bkTitle").value.trim(); if (!title) return;
  const status = $("bkStatus").value;
  await addDoc(collection(db, "books"), {
    title, author: $("bkAuthor").value.trim(), status,
    startedOn: status === "reading" ? todayStr() : "", finishedOn: status === "finished" ? todayStr() : "",
    addedBy: ME.email, createdAt: serverTimestamp(),
  });
  $("bkTitle").value = ""; $("bkAuthor").value = "";
};
function setBook(b, status) {
  const patch = { status };
  if (status === "reading" && !b.startedOn) patch.startedOn = todayStr();
  if (status === "finished") patch.finishedOn = todayStr();
  return updateDoc(doc(db, "books", b.id), patch);
}
function buildBookEl(b) {
  const el = document.createElement("div"); el.className = "item";
  const sub = b.status === "finished" ? `finished ${fmtDate(b.finishedOn)}`
    : b.status === "reading" ? (b.startedOn ? `started ${fmtDate(b.startedOn)}` : "reading now") : "on the list";
  el.innerHTML = `<div class="item-main"><div class="item-title">${esc(b.title)}</div><div class="item-sub">${b.author ? esc(b.author) + " · " : ""}${sub}</div><div class="book-status"></div></div><button class="del" title="Remove">✕</button>`;
  const row = el.querySelector(".book-status"); row.className = "stage-btns";
  const btn = (label, fn) => { const x = document.createElement("button"); x.textContent = label; x.onclick = fn; row.appendChild(x); };
  if (b.status === "want") btn("📖 Start reading", () => setBook(b, "reading"));
  if (b.status === "reading") btn("✅ Finished it!", () => setBook(b, "finished"));
  if (b.status === "finished") [1, 2, 3, 4, 5].forEach(n => btn(n <= (b.rating || 0) ? "★" : "☆", () => updateDoc(doc(db, "books", b.id), { rating: n })));
  el.querySelector(".del").onclick = () => { if (confirm(`Remove “${b.title}”?`)) deleteDoc(doc(db, "books", b.id)); };
  return el;
}
function renderReading() {
  if (!ME) return;
  const t = todayStr(), weekStart = ymd(mondayOf(new Date())), year = t.slice(0, 4);
  const streak = readingStreak();
  const weekDays = readDaysBetween(weekStart, t);
  const finYear = cache.books.filter(b => b.status === "finished" && (b.finishedOn || "").startsWith(year));
  $("rdStats").innerHTML = `
    <div class="stat"><div class="n">${streak}🔥</div><div class="l">day reading streak</div></div>
    <div class="stat"><div class="n">${weekDays}/7</div><div class="l">days read this week</div></div>
    <div class="stat"><div class="n">${finYear.length}</div><div class="l">books finished in ${year}</div></div>`;
  const readToday = cache.reading.get(t);
  const days = []; for (let i = 0; i < 7; i++) days.push(addDays(weekStart, i));
  $("rdToday").innerHTML = `<div class="card"><div class="row-between"><b>${readToday ? `📚 Read today${readToday.mins ? ` · ${readToday.mins} min` : ""} ✓` : "📚 Did you read today?"}</b>
      <button id="rdBtn" class="btn tiny ${readToday ? "ghost" : "primary"}">${readToday ? "Undo" : "I read today"}</button></div>
      ${readToday ? "" : `<div class="stage-btns" id="rdMins"><span class="muted small" style="align-self:center">How long? (optional)</span>${[15, 20, 30, 45, 60].map(m => `<button data-m="${m}">${m} min</button>`).join("")}</div>`}
      <div class="dayrow">${days.map(d => `<span class="${cache.reading.has(d) ? "on" : ""}">${DAY_NAMES[new Date(d + "T12:00:00").getDay()].slice(0, 2)}</span>`).join("")}</div></div>`;
  const log = (mins) => setDoc(doc(db, "readinglog", t), { mins: mins || 0, by: ME.email, at: serverTimestamp() });
  $("rdBtn").onclick = () => readToday ? deleteDoc(doc(db, "readinglog", t)) : log(0);
  document.querySelectorAll("#rdMins button[data-m]").forEach(b => b.onclick = () => log(+b.dataset.m));

  const fill = (id, items, empty) => {
    const el = $(id); el.innerHTML = "";
    if (!items.length) el.innerHTML = `<p class="muted small">${empty}</p>`;
    items.forEach(b => el.appendChild(buildBookEl(b)));
  };
  fill("rdNow", cache.books.filter(b => b.status === "reading"), "Nothing on the go. Add the book you're reading below 👇");
  fill("rdWant", cache.books.filter(b => b.status === "want"), "Keep a list of books you want to read next.");
  fill("rdDone", cache.books.filter(b => b.status === "finished").sort((a, b) => (b.finishedOn || "").localeCompare(a.finishedOn || "")), "Finished books will appear here.");
}

// ---------- PROGRESS: weekly requirements, star badges & gem levels ----------
// (Internal keys firstbow/stance/perfect/dragon and white…black are kept from the
// first version; only the names and pictures changed, Nov 2026.)
const REQ = { revision: 2, creations: 1 };
const SEASON = { creations: CREATIONS.goal, hw: 100, wushu: 60, revision: 30 };
const BADGE_DESC = {
  firstbow: "Your first spark: one full week meeting all four targets.",
  stance: "Rising Star: on target 3 weeks in a row.",
  perfect: "Supernova: a perfect 10/10 week, nothing missed.",
  dragon: "Constellation: on target 6 weeks in a row. Real consistency.",
  white: "Pearl: reach 20% of your overall goals.",
  yellow: "Jade: reach 40% of your overall goals.",
  green: "Sapphire: reach 60% of your overall goals.",
  blue: "Ruby: reach 80% of your overall goals.",
  black: "Diamond: 100%, every goal achieved!",
};
const BADGE_ART = {
  firstbow: { ring: "#f2b544", face: "#3a2363", em: "✨" },
  stance: { ring: "#ffd36b", face: "#3a2c12", em: "🌟" },
  perfect: { ring: "#ff9a5a", face: "#4a1f10", em: "💥" },
  dragon: { ring: "#a9c1ff", face: "#1f2350", em: "🌌" },
  // gems: base colour, light facet, dark facet
  white: { pearl: true, gem: "#f3eee6", hi: "#ffffff", lo: "#cfc6d9" },
  yellow: { gem: "#2fa36b", hi: "#7ee0ad", lo: "#1d6b46" },
  green: { gem: "#2f5fd6", hi: "#8fb0ff", lo: "#1d3a8a" },
  blue: { gem: "#d42f4f", hi: "#ff8fa3", lo: "#8a1c31" },
  black: { gem: "#cdeeff", hi: "#ffffff", lo: "#8fc4e0" },
};
function badgeSVG(key, on) {
  const a = BADGE_ART[key];
  const op = on ? "" : ` opacity="0.45"`;
  const lock = on ? "" : `<rect x="45" y="49" width="11" height="8.5" rx="1.6" fill="#e7e0f2"/><path d="M46.8 49 V46.4 a2.7 2.7 0 0 1 5.4 0 V49" fill="none" stroke="#e7e0f2" stroke-width="1.7"/>`;
  let inner;
  if (a.pearl) {
    inner = `<circle cx="32" cy="30" r="26" fill="#3b2d5a"${op}/><g${op}><circle cx="32" cy="31" r="14" fill="${a.gem}" stroke="${a.lo}" stroke-width="1.5"/><circle cx="27" cy="26" r="4.5" fill="${a.hi}" opacity=".9"/></g>`;
  } else if (a.gem) {
    inner = `<circle cx="32" cy="30" r="26" fill="#3b2d5a"${op}/><g${op} stroke="#00000044" stroke-width=".8"><path d="M20 22 L26 15 L38 15 L44 22 L32 46 Z" fill="${a.gem}"/><path d="M20 22 L44 22 L32 46 Z" fill="${a.lo}" opacity=".55"/><path d="M26 15 L32 22 L38 15 Z" fill="${a.hi}"/><path d="M20 22 L26 15 L32 22 Z M32 22 L38 15 L44 22 Z" fill="${a.hi}" opacity=".6"/><path d="M26 22 L32 46 L28 22 Z" fill="${a.hi}" opacity=".5"/></g>`;
  } else {
    inner = `<circle cx="32" cy="30" r="26" fill="${a.ring}"${op}/><circle cx="32" cy="30" r="21" fill="${a.face}"${op}/><text x="32" y="38" text-anchor="middle" font-size="22"${op}>${a.em}</text>`;
  }
  return `<svg viewBox="0 0 64 64" width="52" height="52" aria-hidden="true">${inner}${lock}</svg>`;
}
function hwOnTimeCount() {
  return cache.homework.filter(h => {
    if (h.status !== "done") return false;
    if (!h.due || !(h.doneAt && h.doneAt.toDate)) return true;
    return ymd(h.doneAt.toDate()) <= h.due;
  }).length;
}
function computeWeek(weekStart) {
  const ws = ymd(weekStart), we = addDays(ws, 6), t = todayStr();
  const overdue = cache.homework.filter(h => h.status !== "done" && h.due && h.due < t).length;
  const creations = finishedCreations().filter(c => c.doneOn >= ws && c.doneOn <= we).length;
  const revision = revisionCount(ws, t);
  // Wushu target = this week's classes that weren't cancelled (holidays excluded), max 3.
  const target = classDates(ws, we, { includeFuture: true }).length;
  const wushu = wushuStats(ws, t).attended;
  // Until revision topics are added there's nothing to tick, so that target counts as met.
  const revisionLive = paceSummary().total > 0;
  const pillars = { hw: overdue === 0, creation: creations >= REQ.creations, wushu: wushu >= target, revision: !revisionLive || revision >= REQ.revision };
  const pillarsMet = Object.values(pillars).filter(Boolean).length;
  const rating = Math.round((pillars.hw ? 2.5 : 0) + Math.min(1, creations / REQ.creations) * 2.5 + (target ? Math.min(1, wushu / target) : 1) * 2.5 + (revisionLive ? Math.min(1, revision / REQ.revision) : 1) * 2.5);
  return { pillars, pillarsMet, creations, revision, revisionLive, wushu, wushuTarget: target, overdue, rating, onTarget: pillarsMet === 4, readingDays: readDaysBetween(ws, t) };
}
async function loadProgress() {
  if (!ME) return;
  const weekStart = mondayOf(new Date());
  const week = computeWeek(weekStart);
  const weekKey = ymd(weekStart);
  try {
    await setDoc(doc(db, "weeklog", weekKey), { weekStart: weekKey, pillarsMet: week.pillarsMet, rating: week.rating, onTarget: week.onTarget, wushu: week.wushu, revision: week.revision, creations: week.creations, readingDays: week.readingDays, updatedAt: serverTimestamp() }, { merge: true });
  } catch (e) { console.warn("weeklog write failed", e); }

  const weekKeys = [];
  for (let i = 0; i < 8; i++) weekKeys.push(addDays(weekKey, -7 * i));
  let recentWeeks = [];
  try {
    const snaps = await Promise.all(weekKeys.map(k => getDoc(doc(db, "weeklog", k))));
    recentWeeks = snaps.map((s, i) => s.exists() ? s.data() : { weekStart: weekKeys[i], onTarget: false, rating: 0 });
  } catch (e) { recentWeeks = [{ ...week, weekStart: weekKey }]; }
  let streak = 0;
  for (let i = 0; i < recentWeeks.length; i++) {
    if (recentWeeks[i].onTarget) streak++;
    else if (i === 0) continue; // this week still in progress
    else break;
  }
  let seasonRevision = 0, seasonWushu = 0;
  try {
    const all = await getDocs(collection(db, "weeklog"));
    all.forEach(d => { const w = d.data(); seasonRevision += w.revision || 0; seasonWushu += w.wushu || 0; });
  } catch (e) { seasonRevision = week.revision; seasonWushu = week.wushu; }
  const creationsDone = finishedCreations().length;
  const hwOnTime = hwOnTimeCount();
  const fr = (a, b) => Math.min(1, a / b);
  const overallPct = Math.round(((fr(creationsDone, SEASON.creations) + fr(hwOnTime, SEASON.hw) + fr(seasonWushu, SEASON.wushu) + fr(seasonRevision, SEASON.revision)) / 4) * 100);

  const streakBadges = [
    { key: "firstbow", name: "First Spark", on: recentWeeks.some(w => w.onTarget) || week.onTarget, meta: "first on-target week" },
    { key: "stance", name: "Rising Star", on: streak >= 3, meta: `${Math.min(streak, 3)}/3 weeks` },
    { key: "perfect", name: "Supernova", on: recentWeeks.some(w => (w.rating || 0) >= 10) || week.rating >= 10, meta: "a 10/10 week" },
    { key: "dragon", name: "Constellation", on: streak >= 6, meta: `${Math.min(streak, 6)}/6 weeks` },
  ];
  const ladder = [
    { p: 20, key: "white", name: "Pearl" }, { p: 40, key: "yellow", name: "Jade" },
    { p: 60, key: "green", name: "Sapphire" }, { p: 80, key: "blue", name: "Ruby" },
    { p: 100, key: "black", name: "Diamond" },
  ].map(tr => ({ ...tr, on: overallPct >= tr.p }));
  progressCache = {
    week, streak, overallPct, streakBadges, ladder,
    ladderTier: ladder.filter(l => l.on).slice(-1)[0],
    season: { creationsDone, hwOnTime, seasonWushu, seasonRevision },
    streakUnlocked: streakBadges.filter(b => b.on).length,
  };
  renderProgress(); renderDashboard();
}
function renderProgress() {
  const statsEl = $("progStats"), detailEl = $("progDetail");
  if (!statsEl || !progressCache) return;
  const { week, streak, overallPct, streakBadges, ladder, season } = progressCache;
  const p = week.pillars;
  statsEl.innerHTML = `
    <div class="stat"><div class="n">${week.rating}/10</div><div class="l">this week's score</div></div>
    <div class="stat"><div class="n">${streak}🔥</div><div class="l">week streak</div></div>
    <div class="stat"><div class="n">${week.pillarsMet}/4</div><div class="l">targets met</div></div>
    <div class="stat"><div class="n">${overallPct}%</div><div class="l">overall goals</div></div>`;
  const chip = (ok, label) => `<span class="chip ${ok ? "on" : ""}">${ok ? "✓" : "✗"} ${label}</span>`;
  const cell = (b, sub) => `<div class="bcell ${b.on ? "" : "lock"}" data-desc="${esc(b.name)}: ${esc(BADGE_DESC[b.key])} ${b.on ? "— unlocked ✓" : "— locked 🔒"}" title="${esc(BADGE_DESC[b.key])}">${badgeSVG(b.key, b.on)}<div class="bname">${b.name}</div><div class="bmeta muted small">${sub}</div></div>`;
  const nextTier = ladder.find(l => !l.on);
  const ladderHeadline = overallPct >= 100 ? "💎 Diamond: unlocked! 🐶"
    : overallPct === 0 ? "💎 Your gem collection starts here: Pearl first!"
      : `💎 Just ${nextTier.p - overallPct}% to ${nextTier.name}!`;
  detailEl.innerHTML = `
    <div class="card"><b>🐶 How it works</b>
      <div class="muted small" style="margin-top:4px">Hit your <b>4 weekly targets</b> to push your score toward a perfect 10. Hit all four and the week is <b>on target</b>: stack those weeks for a <b>streak</b> and earn badges. Everything you finish also earns you gems, from Pearl to Diamond.</div>
    </div>
    <div class="card"><b>🎯 This week: ${week.pillarsMet}/4${week.pillarsMet === 4 ? " — on target! ✨" : ""}</b>
      <div class="chips" style="margin-top:8px">${chip(p.hw, week.overdue ? `${week.overdue} homework overdue` : "homework on time")} ${chip(p.creation, `creation ${week.creations}/${REQ.creations}`)} ${chip(p.wushu, `Wushu ${week.wushu}/${week.wushuTarget}`)} ${chip(p.revision, week.revisionLive ? `revision ${week.revision}/${REQ.revision}` : "revision (starts when topics are added)")}</div>
      <div class="muted small" style="margin-top:8px">✓ = done · ✗ = still to do. Wushu counts the classes that ran this week (cancelled ones don't count against you; made-up ones count). 📚 Read on ${week.readingDays} day${week.readingDays === 1 ? "" : "s"} this week.</div>
    </div>
    <h3 class="section-h">⏱️ Study sessions</h3>
    <div id="progStudy"></div>
    <h3 class="section-h">📖 Revision</h3>
    <div id="progRevision">${revisionProgressHtml()}</div>
    <div id="badgeInfo" class="badge-info">👆 Tap any badge to see how to unlock it.</div>
    <h3 class="section-h">✨ Star badges (${progressCache.streakUnlocked}/4)</h3>
    <div class="badgegrid">${streakBadges.map(b => cell(b, b.on ? "unlocked ✓" : b.meta)).join("")}</div>
    <h3 class="section-h">${ladderHeadline}</h3>
    <div class="progress"><div style="width:${overallPct}%"></div></div>
    <div class="muted small">Made from: creations ${season.creationsDone}/${SEASON.creations} · homework on time ${season.hwOnTime}/${SEASON.hw} · Wushu classes ${season.seasonWushu}/${SEASON.wushu} · revision ${season.seasonRevision}/${SEASON.revision}</div>
    <div class="badgegrid five">${ladder.map(b => cell(b, b.on ? "reached ✓" : `${b.p}%`)).join("")}</div>`;
  mountStudyLog($("progStudy"));
  detailEl.querySelectorAll("[data-rvsub]").forEach(b => b.onclick = () => { activateTab("revision"); openRevisionSubject(b.dataset.rvsub); });
  const info = $("badgeInfo");
  detailEl.querySelectorAll(".bcell").forEach(c => c.onclick = () => {
    info.textContent = c.dataset.desc;
    info.classList.remove("flash"); void info.offsetWidth; info.classList.add("flash");
    detailEl.querySelectorAll(".bcell.sel").forEach(x => x.classList.remove("sel"));
    c.classList.add("sel");
  });
}

// ---------- DASHBOARD (one-glance home) ----------
function renderDashboard() {
  const el = $("dashboard"); if (!el || !ME) return;
  const t = todayStr();
  $("dashHi").textContent = MY_NAME ? `Hi ${MY_NAME} 👋` : "Dashboard";
  const pend = pendingHw();
  const over = pend.filter(h => h.due && effectiveDue(h.due) < t).length;
  const horizon = workingHorizon(2);
  const soon = pend.filter(h => h.due && effectiveDue(h.due) >= t && effectiveDue(h.due) <= horizon);
  const soonSubj = [...new Set(soon.map(h => subjectName(h.subject)))];
  const crDone = finishedCreations().length, crBehind = creationsExpected() - crDone;
  const month = wushuStats(t.slice(0, 8) + "01", t);
  const streak = readingStreak();
  const pg = progressCache;
  const card = (go, h, big, sm, sub, subCls) =>
    `<div class="dcard" data-go="${go}"><div class="dc-h">${h}</div><div class="dc-big ${sm ? "sm" : ""}">${big}</div><div class="dc-sub ${subCls || ""}">${sub}</div></div>`;

  const parts = [];
  parts.push(pend.length ? `${pend.length} homework${over ? ` (${over} overdue)` : soon.length ? ` (${soon.length} due in next 2 school days)` : ""}` : "homework all clear");
  parts.push(`${crDone}/${CREATIONS.goal} creations${crBehind > 0 ? ` (${crBehind} behind)` : ""}`);
  if (month.missed) parts.push(`${month.missed} Wushu class${month.missed > 1 ? "es" : ""} missed this month`);
  parts.push(`${streak}-day reading streak`);
  const tone = over ? "bad" : (soon.length || crBehind > 0) ? "warn" : "good";
  let html = `<div class="dash-summary ${tone}">📋 <b>Gia's ${DAY_NAMES[new Date().getDay()]} snapshot:</b> ${parts.join(" · ")}.${pg ? ` Score ${pg.week.rating}/10 · ${pg.overallPct}% overall.` : ""}</div>`;

  const hwSub = over ? `${over} overdue${soon.length ? ` · ${soon.length} due soon` : ""}`
    : soon.length ? `${soon.length} due in 2 school days: ${esc(soonSubj.join(", "))}`
      : pend.length ? `${pend.length} pending · nothing due in 2 school days` : "all clear ✅";
  html += card("homework", "📝 Homework", pend.length, false, hwSub, over ? "bad" : soon.length ? "warn" : pend.length ? "" : "good");
  html += card("creations", "🎨 Creations", `${crDone}/${CREATIONS.goal}`, true, crBehind > 0 ? `${crBehind} behind pace · 23 by 13 Nov` : "on pace ✅", crBehind > 0 ? "warn" : "good");
  const isWu = isWushuDay(t) && !isHoliday(t);
  html += card("wushu", "🥋 Wushu", month.held ? `${month.attended}/${month.held}` : "–", true,
    [isWu ? wushuStatusText(t) : "", month.missed ? `missed ${month.missed} this month` : "classes this month"].filter(Boolean).join(" · "), month.missed ? "warn" : "");
  html += card("reading", "📚 Reading", `${streak}🔥`, true, cache.reading.has(t) ? "read today ✅" : "not logged today yet", cache.reading.has(t) ? "good" : "");
  {
    const rp = paceSummary();
    const nt = upcomingTests()[0];
    const nDays = nt ? Math.round((new Date(nt.date + "T12:00:00") - new Date(t + "T12:00:00")) / 864e5) : null;
    const sub = nt && nDays <= 7 ? `${esc(nt.name)} ${nDays === 0 ? "today" : nDays === 1 ? "tomorrow" : `in ${nDays} days`}`
      : !rp.total ? "topics coming soon" : rp.behind ? `behind pace by ${rp.behind}` : "on pace";
    const toGrade = gradeQueue().length;
    const gradeNote = toGrade ? (isMum() ? `✍️ ${toGrade} to grade · ` : `✍️ ${toGrade} waiting for marking · `) : "";
    html += card("revision", "📖 Revision", rp.total ? `${rp.done}/${rp.total}` : "–", true, gradeNote + sub, (nt && nDays <= 2) || rp.behind || (toGrade && isMum()) ? "warn" : "");
  }
  {
    const gw = workoutWeek("gia"), mw = workoutWeek("christabel"), me = (MY_NAME || "").toLowerCase();
    const sub = new Date().getDay() === 0 ? "Sunday: rest day 😴" : workoutDoneToday(me) ? "you trained today ✅" : "not done today yet";
    html += card("workout", "💪 Workout", `${gw}/5`, true, `Gia ${gw} · Christabel ${mw} this week · ${sub}`, workoutDoneToday(me) ? "good" : "");
  }
  html += card("today", "📅 Today's plan", DAY_NAMES[new Date().getDay()].slice(0, 3), true, "tap for your schedule");
  if (pg) {
    const nextName = (pg.ladder.find(l => !l.on) || {}).name || "Diamond";
    const h2 = pg.overallPct >= 100 ? "💎 Diamond unlocked: every goal achieved!"
      : pg.streak >= 1 ? `🔥 ${pg.streak}-week streak! Keep going for your ${nextName}!`
        : `Hit all 4 this week to start your streak — next up: ${nextName} 🥋`;
    html += `<div class="dash-h2">${esc(h2)}</div>`;
    const chips = pg.streakBadges.map(b => `<span class="chip ${b.on ? "on" : ""}" title="${esc(BADGE_DESC[b.key])}">${b.name}</span>`).join("");
    html += `<div class="dcard wide" data-go="progress"><div class="dc-h">⭐ Score ${pg.week.rating}/10 · ${pg.streak}-week streak 🔥 · ${pg.streakUnlocked}/4 badges · ${pg.overallPct}% (${pg.ladderTier ? pg.ladderTier.name : "no gem yet"})</div><div class="chips">${chips}</div></div>`;
  }
  el.innerHTML = html;
  el.querySelectorAll(".dcard").forEach(c => (c.onclick = () => activateTab(c.dataset.go)));
}
