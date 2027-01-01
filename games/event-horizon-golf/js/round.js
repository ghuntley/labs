// Shared rules for a live round. Runs on the hub and, offline, in the browser.
// Keep this file free of imports: the realtime service loads it directly.

export const PARS = [3, 3, 4, 4, 3, 4, 4, 4, 5];
export const LIVE = {
  seats: 8,
  playMs: 100_000,
  hurryMs: 35_000, // clock left once the first ball drops
  joinMs: 25_000, // late arrivals need this long to take part
  closeMs: 2_500,
  tallyMs: 9_000,
  maxMass: 5,
  firstBonus: 100,
  cometPts: 250,
  maxBonus: 450, // 3 motes + style cap
  matchHoles: 5,
};
export const OUT = { none: 0, rest: 1, sunk: 2, horizon: 3, space: 4, orbit: 5, jet: 6, star: 7, capped: 8 };
export const CAUSES = ['', 'rest', 'sunk', 'horizon', 'space', 'orbit', 'jet', 'star', 'capped'];

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
export const capFor = par => Math.min(9, par + 4);
export const holePoints = (strokes, par) => Math.max(0, par + 3 - strokes) * 100 + (strokes === 1 ? 300 : 0);

// Wire format. Positions in tenths of a unit.
// r round · n shot number · h [x, y, angle, power, club, tick, mass, drop]
// o outcome of shot n · e [x, y] resting lie · s strokes · f balls fed this round
// b bonus · c comet touched · d 1 sunk, 2 picked up · w 1 while aiming
// x emote counter * 8 + emote, for private matches (live rooms use events)
// r = 0 from the lone founder adopts hole h[5].
const KEYS = ['r', 'n', 'h', 'o', 'e', 's', 'f', 'b', 'c', 'd', 'w', 'x'];
const C = 20000;
export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  const keys = Object.keys(s);
  if (keys.length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.r, 0, 1e9) || !int(s.n, 0, 1e7) || !Array.isArray(s.h) || s.h.length !== 8 || !Array.isArray(s.e) || s.e.length !== 2) return false;
  const [x, y, a, p, k, t, m, d] = s.h;
  if (!int(x, -C, C) || !int(y, -C, C) || !int(a, 0, 7199) || !int(p, 0, 1000) || !int(k, 0, 1) || !int(t, 0, 1e6) ||
      !int(m, 0, LIVE.maxMass) || !int(d, -1, 1300)) return false;
  if (!int(s.e[0], -C, C) || !int(s.e[1], -C, C)) return false;
  if (!int(s.o, 0, 8) || !int(s.s, 0, 9) || !int(s.f, 0, 9) || !int(s.b, 0, LIVE.maxBonus) || !int(s.c, 0, 1) || !int(s.d, 0, 2) || !int(s.w, 0, 1) || !int(s.x, 0, 1e6)) return false;
  if ((s.x & 7) > 5) return false;
  if (prev && s.n < prev.n) return false;
  return true;
}

function pick(seed, i) {
  // Walk the whole course in a seeded order, never repeating back to back.
  const n = PARS.length, lap = Math.floor(i / n);
  const order = PARS.map((_, k) => k);
  let x = (seed ^ Math.imul(lap + 1, 0x9e3779b1)) >>> 0;
  for (let k = n - 1; k > 0; k--) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const j = (x >>> 8) % (k + 1);
    [order[k], order[j]] = [order[j], order[k]];
  }
  return order[i % n];
}

export function createRound(seed, now, opts = {}) {
  const w = { seed: seed >>> 0, round: 0, idx: 0, hole: 0, phase: 'play', t0: now, ends: now, mass: 0, comet: 0, first: 0, players: [], limit: opts.limit || 0, adopted: !!opts.limit };
  if (opts.start !== undefined) w.offset = opts.start;
  startHole(w, now);
  return w;
}

function holeFor(w, i) {
  if (w.offset !== undefined) return (w.offset + i) % PARS.length;
  return pick(w.seed, i);
}

function startHole(w, now) {
  w.round++;
  w.hole = holeFor(w, w.idx);
  w.phase = 'play'; w.t0 = now; w.ends = now + LIVE.playMs;
  w.mass = 0; w.comet = 0; w.first = 0;
  for (const p of w.players) resetPlayer(p, true);
}
function resetPlayer(p, inRound) {
  Object.assign(p, { in: inRound, s: 0, f: 0, b: 0, done: false, sunk: false, pts: 0 });
}

export function addPlayer(w, id, now) {
  let p = w.players.find(q => q.id === id);
  if (p) { p.on = true; return p; }
  const used = new Set(w.players.map(q => q.col));
  let col = 0; while (used.has(col)) col++;
  p = { id, col: col % 8, on: true, total: 0, played: 0, n: 0, card: [] };
  const open = w.phase === 'play' && w.ends - now >= LIVE.joinMs;
  resetPlayer(p, open);
  w.players.push(p);
  return p;
}
export function removePlayer(w, id) { w.players = w.players.filter(p => p.id !== id); }

// The first golfer in a fresh world may bring the hole they were already playing.
export function adopt(w, hole, now) {
  if (w.adopted || w.round !== 1 || w.players.length !== 1 || w.players[0].s > 0 || !int(hole, 0, PARS.length - 1)) return false;
  w.adopted = true; w.offset = hole; w.idx = 0; w.hole = hole; w.t0 = now; w.ends = now + LIVE.playMs;
  return true;
}

function closeHole(w, now) {
  const par = PARS[w.hole];
  for (const p of w.players) {
    if (!p.in) continue;
    if (!p.done) { p.done = true; p.sunk = false; p.s = capFor(par); p.pts = p.b + (w.comet === p.id ? LIVE.cometPts : 0); }
    p.total += p.pts; p.played++;
    if (w.limit) p.card.push(p.s);
  }
  w.phase = 'tally'; w.ends = now + LIVE.tallyMs; w.t1 = now;
}

// Returns true when something changed.
export function advance(w, now) {
  if (w.phase === 'play') {
    const live = w.players.filter(p => p.in && p.on);
    if (live.length && live.every(p => p.done) && w.ends - now > LIVE.closeMs) { w.ends = now + LIVE.closeMs; return true; }
    if (now >= w.ends) { closeHole(w, now); return true; }
    return false;
  }
  if (w.phase === 'tally' && now >= w.ends) {
    w.idx++;
    if (w.limit && w.idx >= w.limit) { w.phase = 'over'; w.ends = now; return true; }
    startHole(w, now);
    return true;
  }
  return false;
}

export function apply(w, id, s, now) {
  advance(w, now);
  const p = w.players.find(q => q.id === id);
  if (!p) return false;
  p.n = Math.max(p.n, s.n);
  if (s.r === 0) return adopt(w, s.h[5], now);
  if (s.r !== w.round || w.phase !== 'play' || !p.in || p.done) return false;
  const par = PARS[w.hole], cap = capFor(par);
  w.adopted = true;
  if (s.s > p.s) p.s = Math.min(cap, s.s);
  if (s.f > p.f && s.f <= p.s) { w.mass = Math.min(LIVE.maxMass, w.mass + (s.f - p.f)); p.f = s.f; }
  if (s.b > p.b) p.b = Math.min(LIVE.maxBonus, s.b);
  if (s.c && !w.comet && p.s > 0) w.comet = p.id;
  if ((s.d === 1 && p.s > 0) || s.d === 2) {
    p.done = true; p.sunk = s.d === 1;
    if (!p.sunk) p.s = cap;
    let pts = (p.sunk ? holePoints(p.s, par) : 0) + p.b + (w.comet === p.id ? LIVE.cometPts : 0);
    if (p.sunk && !w.first) {
      w.first = p.id;
      if (w.players.filter(q => q.in).length > 1) pts += LIVE.firstBonus;
      w.ends = Math.min(w.ends, now + LIVE.hurryMs);
    }
    p.pts = pts;
    advance(w, now);
  }
  return true;
}
