// Rules shared by the browser and the realtime hub. No imports, so the hub can load it alone.

export const CIC = 'cic-v1', RUN = 'run-v1';
export const BOARD_STORY = 'chapter-v1', BOARD_RUN = 'run-v1';
export const NET = {
  seats: 8, maxBeat: 255, poseLim: 200000, maxScore: 999999, maxCount: 100000000,
  chargeBase: 60, chargePerSeat: 25, chargeRate: 6, chargeBurst: 30, surgeMs: 10000,
  dmgRate: 400, dmgBurst: 1500,
  gridMs: 6000, graceMs: 20000, raceMaxMs: 150000, resultsMs: 9000, drops: 8, dropPts: 150,
};
export const FLAG = { ACT: 1, BOOST: 2, TOW: 4, DOWN: 8 };
export const EMOTES = ['Nice one!', 'Follow me', 'On my way', 'Watch out!'];
export const PLACE_PTS = [1000, 700, 500, 350, 250, 200, 150, 100];

// Street Run courses. len in metres.
export const COURSES = [
  { name: 'Thirty-Minute Dash', mode: 'drive', set: 'strip', p: { car: 'pizza' }, len: 2400 },
  { name: 'Kourier Rush', mode: 'skate', set: 'freeway', p: { draft: 1 }, len: 1100 },
  { name: 'Port Zero Sprint', mode: 'drive', set: 'street', p: { car: 'metabike' }, len: 3200 },
  { name: 'Canal Run', mode: 'boat', set: 'canals', p: { craft: 'zodiac', wires: 1 }, len: 1200 },
  { name: 'Bago Slalom', mode: 'drive', set: 'alcan', p: { car: 'bike' }, len: 2600 },
  { name: 'Good Dog', mode: 'drive', set: 'desert', p: { car: 'fido', pov: 'fido' }, len: 3000 },
  { name: 'Burbclave Skitch', mode: 'skate', set: 'burbclave', p: {}, len: 1000 },
];

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (v, ...keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const pose = p => Array.isArray(p) && p.length === 5 && p.every(v => int(v, -NET.poseLim, NET.poseLim));
const ci = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v) || 0));
export const packPose = p => [ci(p[0] * 10, -NET.poseLim, NET.poseLim), ci(p[1] * 10, -NET.poseLim, NET.poseLim), ci(p[2] * 10, -NET.poseLim, NET.poseLim), ci(p[3] * 100, -NET.poseLim, NET.poseLim), ci(p[4] * 10, -NET.poseLim, NET.poseLim)];
export const unpackPose = p => [p[0] / 10, p[1] / 10, p[2] / 10, p[3] / 100, p[4] / 10];
export { ci };

export const validEvent = (e, prev) => exact(e, 'n', 'k') && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, EMOTES.length - 1);

// Per-room bookkeeping clients never see.
const books = new WeakMap();
const book = w => { let b = books.get(w); if (!b) books.set(w, b = { on: new Set(), bud: {} }); return b; };
function spend(b, id, key, want, rate, burst, now) {
  const q = (b.bud[id] ||= {})[key] ||= { left: burst, t: now };
  q.left = Math.min(burst, q.left + Math.max(0, now - q.t) / 1000 * rate); q.t = now;
  const got = Math.max(0, Math.min(want, Math.floor(q.left))); q.left -= got; return got;
}

// ---------------------------------------------------------------- campaign network
export const validCic = (s, prev) => exact(s, 'b', 'p', 'f', 'g', 'c', 'd') && int(s.b, 0, NET.maxBeat) && pose(s.p) && int(s.f, 0, 15) &&
  int(s.g, 0, 100) && int(s.c, prev?.c ?? 0, NET.maxCount) && int(s.d, prev?.d ?? 0, NET.maxCount);

export const chargeGoal = n => NET.chargeBase + NET.chargePerSeat * Math.max(0, n - 1);
export const cic = {
  initial: () => ({ charge: 0, goal: chargeGoal(1), surges: 0, until: 0, by: 0, total: 0, hits: {} }),
  presence(w, seats) {
    const b = book(w); b.on = new Set(seats.filter(s => s.online).map(s => s.seatId));
    w.goal = chargeGoal(b.on.size);
    for (const id of Object.keys(b.bud)) if (!seats.some(s => String(s.seatId) === id)) delete b.bud[id];
    for (const id of Object.keys(w.hits)) if (!seats.some(s => String(s.seatId) === id)) delete w.hits[id];
  },
  tick(w, now) { if (w.until && now >= w.until) { w.until = 0; return true; } return false; },
  reduce(w, s, prev, { seatId, now }) {
    const b = book(w);
    if (!prev) return w; // the first sample is only a baseline
    const c = spend(b, seatId, 'c', s.c - prev.c, NET.chargeRate, NET.chargeBurst, now);
    w.total = Math.min(NET.maxCount, w.total + c);
    if (!w.until) {
      w.charge += c;
      if (w.charge >= w.goal) { w.charge = 0; w.surges++; w.until = now + NET.surgeMs; w.by = seatId; }
    }
    const h = w.hits[seatId];
    const d = s.b === prev.b ? spend(b, seatId, 'd', s.d - prev.d, NET.dmgRate, NET.dmgBurst, now) : 0;
    w.hits[seatId] = [s.b, Math.min(NET.maxCount, (h && h[0] === s.b ? h[1] : 0) + d)];
    return w;
  },
};

// ---------------------------------------------------------------- Street Run
export const validRun = (s, prev) => exact(s, 'r', 'p', 'f', 'k', 's', 'e') && int(s.r, 0, 1e9) && pose(s.p) && int(s.f, 0, 15) &&
  int(s.k, 0, (1 << NET.drops) - 1) && int(s.s, 0, NET.maxScore) && int(s.e, 0, 1);

const mix = s => (Math.imul((s ^ 0x9e3779b9) >>> 0, 0x85ebca6b) ^ (s >>> 13)) >>> 0;
// Where the contested drops sit: [fraction along the course, lane fraction -1..1].
export function dropSpots(seed) {
  let s = seed >>> 0; const out = [];
  for (let i = 0; i < NET.drops; i++) { s = mix(s + i); out.push([0.12 + i * (0.8 / NET.drops) + (s % 100) / 4000, ((s >>> 8) % 200) / 100 - 1]); }
  return out;
}
function openRound(w, now, course) {
  w.r++; w.c = course % COURSES.length; w.seed = mix(w.seed + w.r) % 1000000; w.ph = 0; w.at = now; w.end = now + NET.gridMs;
  w.drops = Array(NET.drops).fill(0); w.done = 0;
  for (const id in w.crew) Object.assign(w.crew[id], { fin: 0, place: 0, got: 0, s: 0, pts: 0, in: 0 });
}
function closeRound(w, now) {
  w.ph = 2; w.at = now; w.end = now + NET.resultsMs;
  const rest = Object.values(w.crew).filter(m => m.in && !m.fin).sort((a, b) => b.s - a.s);
  for (const m of rest) { m.place = ++w.done; m.pts = Math.round((PLACE_PTS[m.place - 1] || 50) / 2) + m.got * NET.dropPts; m.tot = Math.min(NET.maxCount, m.tot + m.pts); }
}
export const run = {
  initial: seed => ({ r: 0, c: 0, seed: seed >>> 0, ph: 0, at: 0, end: 0, drops: [], done: 0, crew: {} }),
  presence(w, seats) {
    const b = book(w); b.on = new Set(seats.filter(s => s.online).map(s => String(s.seatId)));
    for (const id of Object.keys(w.crew)) if (!seats.some(s => String(s.seatId) === id)) delete w.crew[id];
  },
  tick(w, now) {
    if (!w.r) return false;
    const b = book(w), here = Object.keys(w.crew).filter(id => b.on.has(id)).map(id => w.crew[id]);
    if (w.ph === 0 && now >= w.end) { w.ph = 1; w.at = now; w.end = now + NET.raceMaxMs; return true; }
    if (w.ph === 1) {
      const racing = here.filter(m => m.in);
      if (now >= w.end || (racing.length && racing.every(m => m.fin)) || (!racing.length && now - w.at > 15000)) { closeRound(w, now); return true; }
    }
    if (w.ph === 2 && now >= w.end) { openRound(w, now, w.c + 1); return true; }
    return false;
  },
  reduce(w, s, prev, { seatId, now }) {
    const id = String(seatId);
    if (!w.r) openRound(w, now, 0);
    const m = w.crew[id] ||= { fin: 0, place: 0, got: 0, s: 0, pts: 0, in: 0, tot: 0 };
    if (s.r !== w.r || w.ph === 2) return w;
    m.in = 1;
    if (w.ph !== 1 || m.fin) return w;
    const len = COURSES[w.c].len, t = now - w.at;
    m.s = Math.max(m.s, Math.min(len, s.p[0] / 10));
    for (let i = 0; i < NET.drops; i++) if (s.k & (1 << i) && !w.drops[i]) { w.drops[i] = seatId; m.got++; }
    if (s.e && m.s >= len - 5 && t > 1000) {
      m.fin = t; m.place = ++w.done; m.s = len;
      m.pts = (PLACE_PTS[m.place - 1] || 50) + m.got * NET.dropPts; m.tot = Math.min(NET.maxCount, m.tot + m.pts);
      w.end = Math.min(w.end, now + NET.graceMs);
    }
    return w;
  },
};

// ---------------------------------------------------------------- saves
export const CHAPTER_COUNT = 71;
export const blankSave = () => ({ ch: 1, b: 0, stars: '0'.repeat(CHAPTER_COUNT), best: 0, run: 0, runs: 0, wins: 0 });
export const validSave = d => exact(d, 'ch', 'b', 'stars', 'best', 'run', 'runs', 'wins') && int(d.ch, 1, CHAPTER_COUNT) && int(d.b, 0, 9) &&
  typeof d.stars === 'string' && /^[0-3]{71}$/.test(d.stars) && int(d.best, 0, NET.maxScore) && int(d.run, 0, NET.maxScore) &&
  int(d.runs, 0, 10000000) && int(d.wins, 0, d.runs);
