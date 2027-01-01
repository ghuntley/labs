// Rules of the Circle: rolling races through ever more dimensions.
// Runs on the realtime hub and, offline, in the browser. No imports.

export const C = {
  seats: 6,
  ladder: [4, 5, 6, 7, 8, 9, 10],
  baseMs: 70000, perDimMs: 9000,
  leadMs: 3500,        // breather before each later round
  hurryMs: 25000,      // left on the clock after the first arrival
  closeMs: 2500,
  tallyMs: 8000,
  places: [1000, 750, 550, 400, 300, 250],
  dnf: 300,
  pie: 300,
  share: 50, shareCap: 6,
  bonusCap: 200,
  heatPerRip: 12, heatMax: 100, hotMs: 10000, ripGapMs: 700,
  minFinishMs: 4000,
  maxDims: 16, coord: 4000,
};

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const KEYS = ['r', 'p', 'f', 's', 'g', 'k', 'c', 'd', 'm', 'o', 'b'];
// r round · p position (tenths) · f facing · s pose flags · g progress ‰
// k rips · c pie touched · d arrived · m clouds shared · o whose cloud · b snack bonus
// Round 0 from a lone founder hands over the race already under way: p = [seed, elapsed, step].
export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  if (Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.r, 0, 1e9) || !Array.isArray(s.p)) return false;
  if (s.r === 0) { if (s.p.length !== 3 || !int(s.p[0], 0, 2 ** 32 - 1) || !int(s.p[1], 0, 600000) || !int(s.p[2], 0, 1e6)) return false; }
  else if (s.p.length < 4 || s.p.length > C.maxDims || !s.p.every(v => int(v, -C.coord, C.coord))) return false;
  if (!int(s.f, 0, 63) || !int(s.s, 0, 255) || !int(s.g, 0, 1000) || !int(s.k, 0, 1e6) || !int(s.c, 0, 1) || !int(s.d, 0, 1) ||
      !int(s.m, 0, 1e6) || !int(s.o, 0, 1e9) || !int(s.b, 0, C.bonusCap)) return false;
  if (prev && (s.k < prev.k || s.m < prev.m)) return false;
  return true;
}

export const POSE = { inhale: 1, shift: 2, stun: 4, cough: 8, lifted: 16, moving: 32, air: 64 };
export const dimsFor = i => C.ladder[i % C.ladder.length];
export const lengthFor = n => C.baseMs + (n - 4) * C.perDimMs;
export function seedFor(seed, i) {
  let h = Math.imul((seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0;
}

export function createCircle(seed, now, step = 0) {
  const w = { seed: seed >>> 0, round: 0, step, n: 4, course: 0, phase: 'run', t0: now, ends: now, first: 0, arrived: 0, pie: 0, heat: 0, hot: 0, hots: 0, adopted: false, players: [] };
  begin(w, now, 0);
  return w;
}
function begin(w, now, lead) {
  w.round++; w.n = dimsFor(w.step); w.course = seedFor(w.seed, w.step);
  w.phase = 'run'; w.t0 = now + lead; w.ends = w.t0 + lengthFor(w.n);
  w.first = 0; w.arrived = 0; w.pie = 0; w.hot = 0; w.heat = Math.min(w.heat, 60);
  for (const p of w.players) reset(p);
}
function reset(p) { Object.assign(p, { g: 0, place: 0, ms: 0, b: 0, sh: 0, pts: 0, c: 0 }); }

export function join(w, id, now) {
  let p = w.players.find(q => q.id === id);
  if (p) { p.on = true; return p; }
  let col = 0; while (w.players.some(q => q.col === col)) col++;
  p = { id, col: col % 8, on: true, total: 0, wins: 0, rounds: 0, k: -1, m: -1, ripAt: 0 };
  reset(p); w.players.push(p);
  return p;
}
export function part(w, id) { w.players = w.players.filter(p => p.id !== id); }

function close(w, now) {
  for (const p of w.players) {
    p.pts = (p.place ? C.places[Math.min(p.place, C.places.length) - 1] : Math.round(p.g / 1000 * C.dnf)) + p.b + p.sh * C.share + (w.pie === p.id ? C.pie : 0);
    p.total += p.pts; p.rounds++; if (p.place === 1) p.wins++;
  }
  w.phase = 'tally'; w.ends = now + C.tallyMs; w.hot = 0;
}

export function advance(w, now) {
  let changed = false;
  if (w.phase === 'run') {
    if (w.hot && now >= w.hot) { w.hot = 0; changed = true; }
    const live = w.players.filter(p => p.on);
    if (live.length && live.every(p => p.place) && w.ends - now > C.closeMs) { w.ends = now + C.closeMs; changed = true; }
    if (now >= w.ends) { close(w, now); return true; }
    return changed;
  }
  if (now >= w.ends) { w.step++; begin(w, now, C.leadMs); return true; }
  return false;
}

export function apply(w, id, s, now) {
  advance(w, now);
  const p = w.players.find(q => q.id === id);
  if (!p) return false;
  const rips = p.k < 0 ? 0 : s.k - p.k, shares = p.m < 0 ? 0 : s.m - p.m;
  p.k = Math.max(p.k, s.k); p.m = Math.max(p.m, s.m);
  if (s.r === 0) {
    // Only the first, lone arrival may bring their own race along.
    if (w.adopted || w.round !== 1 || w.players.length !== 1) return false;
    const [seed, ago, step] = s.p;
    w.adopted = true; w.seed = seed; w.step = step; w.round = 0;
    begin(w, now - Math.min(ago, 30000), 0);
    return true;
  }
  if (s.r !== w.round || w.phase !== 'run' || s.p.length !== w.n) return false;
  w.adopted = true;
  if (now < w.t0 - 250) return false;
  if (rips > 0 && now - p.ripAt >= C.ripGapMs) {
    p.ripAt = now;
    if (!w.hot) {
      // Fewer heads, bigger share each, so a pair can still fill the room.
      const heads = Math.max(1, w.players.filter(q => q.on).length);
      w.heat = Math.min(C.heatMax, w.heat + Math.round(C.heatPerRip * Math.max(1, 3 / heads) ));
      if (w.heat >= C.heatMax) { w.heat = 0; w.hot = now + C.hotMs; w.hots++; }
    }
  }
  if (shares > 0 && s.o !== id) {
    const o = w.players.find(q => q.id === s.o);
    if (o && o.sh < C.shareCap && now - (p.shareAt ?? 0) > 1500) { o.sh++; p.shareAt = now; }
  }
  if (p.place) return true;
  p.g = Math.max(p.g, s.g); // furthest reached
  p.b = Math.max(p.b, s.b);
  if (s.c && !w.pie && now - w.t0 > 1500) w.pie = id;
  if (s.d && now - w.t0 >= C.minFinishMs) {
    p.place = ++w.arrived; p.ms = now - w.t0; p.g = 1000;
    if (!w.first) { w.first = id; w.ends = Math.min(w.ends, now + C.hurryMs); }
    advance(w, now);
  }
  return true;
}

// What clients see.
export const publish = w => ({
  round: w.round, step: w.step, n: w.n, course: w.course, phase: w.phase, t0: w.t0, ends: w.ends, first: w.first, pie: w.pie, heat: w.heat, hot: w.hot, hots: w.hots,
  players: w.players.map(({ id, col, on, total, wins, rounds, g, place, ms, b, sh, pts }) => ({ id, col, on, total, wins, rounds, g, place, ms, b, sh, pts })),
});
