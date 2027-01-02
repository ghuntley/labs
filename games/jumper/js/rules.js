// Rules shared by the browser and the realtime hub. No imports, no I/O.
// The hub owns the clock of each rescue, who is carrying whom, which jump sites the crew
// remembers, and the fill-in rescuers. Movement and patrols are worked out by each client.

export const R = {
  seats: 6, lim: 9999, maxScene: 255, maxCount: 1_000_000,
  roundMs: 150_000, breakMs: 10_000, people: 12, wave: 4, waveMs: 30_000, waveMinMs: 15_000, reach: 4, safe: 5, slack: 3, minCarryMs: 700,
  crew: 3, botOutMs: 9000, botBackMs: 5000, botRestMs: 6000,
  goal: 40, surgeMs: 15_000, aidMs: 12_000,
};

// Each map: the safe zone first among its jump sites, then where people wait and where patrols walk.
export const MAPS = [
  { set: 'harbor', look: 'storm', name: 'Storm harbour', call: 2,
    sites: [[-44, 0], [-25, 5.2], [11, 7.8], [46, 10]],
    people: [[-37, 0], [-31, 2.6], [-17, 0], [-10, 6], [-3, 0], [5, 2.6], [18, 0], [-8, 12.4], [8, 12.4], [26, 12.4], [33, 0], [39, 5.2]],
    patrols: [[-21, -15, 0], [15, 21, 0], [0, 20, 12.4], [43, 49, 0]] },
  { set: 'ship', look: 'dusk', name: 'The Argos', call: 0,
    sites: [[44, 6.8], [-30, 6.8], [-30, 0], [28, 0]],
    people: [[-37, 0], [-22, 0], [-8, 0], [6, 0], [20, 0], [36, 0], [-36, 3.4], [-18, 3.4], [0, 3.4], [16, 3.4], [-24, 10.2], [4, 10.2]],
    patrols: [[-14, 10, 0], [-28, -12, 3.4], [-4, 18, 3.4], [-20, 10, 6.8]] },
  { set: 'street', look: 'rain', name: 'Flooded avenue', call: 1,
    sites: [[-36, 0], [-1.5, 4.6], [19.5, 4.4], [39.5, 4.6]],
    people: [[-46, 0], [-45, 3.6], [-28.5, 4.2], [-20, 0], [-12, 0], [-6, 0], [6, 0], [11.5, 8.4], [15, 0], [26, 0], [31, 0], [43, 0]],
    patrols: [[-24, -10, 0], [2, 14, 0], [22, 34, 0]] },
];

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const bump = (v, n = 1) => Math.min(R.maxCount, v + n);
const near = (s, [x, y], r) => Math.abs(s.x / 10 - x) <= r && Math.abs(s.y / 10 - y) <= r;

// ------------------------------------------------------------------ the story, side by side
// s scene, l place, x y decimetres, f facing and activity, g progress %, d deeds, c scenes finished, k aid sent
const STORY = ['s', 'l', 'x', 'y', 'f', 'g', 'd', 'c', 'k'];
export const validStory = (s, prev) => exact(s, STORY) && int(s.s, 0, R.maxScene) && int(s.l, 0, 127) && int(s.x, -R.lim, R.lim) && int(s.y, -R.lim, R.lim) &&
  int(s.f, 0, 15) && int(s.g, 0, 100) && ['d', 'c', 'k'].every(k => int(s[k], prev ? prev[k] : 0, R.maxCount));

export const story = {
  initial: () => ({ seats: [], charge: 0, surges: 0, until: 0, aids: 0, aidBy: 0, cleared: 0 }),
  presence(w, seats) {
    w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
    for (const { seatId } of seats) if (!w.seats.some(p => p.seatId === seatId) && w.seats.length < R.seats) w.seats.push({ seatId, aid: 0 });
  },
  tick(w, now) { if (w.until && now >= w.until) { w.until = 0; w.charge = 0; return true; } return false; },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats.find(p => p.seatId === seatId);
    if (!prev || !me) return w; // the first sample is only a baseline
    const credit = n => { if (w.until > now) return; w.charge = Math.min(R.goal, w.charge + n); if (w.charge >= R.goal) { w.surges = bump(w.surges); w.until = now + R.surgeMs; } };
    if (s.d > prev.d) credit(Math.min(4, s.d - prev.d));
    if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(5); }
    if (s.k > prev.k && now >= me.aid) { me.aid = now + R.aidMs; w.aids = bump(w.aids); w.aidBy = seatId; credit(3); }
    return w;
  },
};

// ------------------------------------------------------------------ Rescue Relay
// r round, x y decimetres, f facing and activity, h person held + 1, v rescues made, m site being learned + 1
const RELAY = ['r', 'x', 'y', 'f', 'h', 'v', 'm'];
export const validRelay = (s, prev) => exact(s, RELAY) && int(s.r, 0, R.maxCount) && int(s.x, -R.lim, R.lim) && int(s.y, -R.lim, R.lim) && int(s.f, 0, 15) &&
  int(s.h, 0, R.people) && int(s.v, prev ? prev.v : 0, R.maxCount) && int(s.m, 0, 4);

export const mapOf = w => MAPS[(w.seed + w.r) % MAPS.length];
export const savedIn = w => w.who.filter(v => v === -1).length;
// who[i]: 0 waiting, -1 safe, LATER not yet found, >0 carried by that seat, -2-k carried by fill-in rescuer k
export const LATER = -99;
// People turn up in waves, spread across the map.
const waveOf = (w, i) => ((i * 7 + w.r) % R.people) % (R.people / R.wave);

function round(w, now) {
  w.r = bump(w.r); w.t0 = now; w.end = now + R.roundMs; w.over = 0; w.sites = 1; w.wave = 0; w.who = Array.from({ length: R.people }, (_, i) => (waveOf(w, i) ? LATER : 0)); w.bots = []; w.by = 0;
  for (const p of w.seats) { p.n = 0; p.at = 0; }
}
function drop(w, id) { w.who = w.who.map(v => (v === id ? 0 : v)); }
function save(w, i, id, now) {
  w.who[i] = -1; w.by = id; w.total = bump(w.total);
  if (savedIn(w) === R.people) { w.over = now; w.won = 1; }
}

export const relay = {
  initial: seed => ({ seed: (seed >>> 0) % 997, r: 0, t0: 0, end: 0, over: 0, won: 0, sites: 1, wave: 0, who: Array(R.people).fill(0), seats: [], bots: [], by: 0, total: 0 }),
  presence(w, seats, now) {
    for (const p of w.seats) if (!seats.some(s => s.seatId === p.id && s.online)) drop(w, p.id);
    w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.id));
    for (const { seatId, online } of seats) {
      const p = w.seats.find(q => q.id === seatId);
      if (p) p.on = online ? 1 : 0; else if (w.seats.length < R.seats) w.seats.push({ id: seatId, on: online ? 1 : 0, n: 0, at: 0 });
    }
    if (!w.r) round(w, now);
  },
  tick(w, now) {
    if (!w.r) return false;
    if (w.over) { if (now - w.over >= R.breakMs) { w.won = 0; round(w, now); return true; } return false; }
    if (now >= w.end) { w.over = now; w.won = 0; w.who = w.who.map(v => (v === -1 ? -1 : v === LATER ? LATER : 0)); w.bots = []; return true; }
    let changed = false;
    // the next wave comes early once the last is nearly cleared
    if (w.wave < R.people / R.wave - 1 && (now - w.t0 >= (w.wave + 1) * R.waveMs || (now - w.t0 >= (w.wave + 1) * R.waveMinMs && w.who.filter(v => v !== -1 && v !== LATER).length <= 1))) {
      w.wave++; w.who = w.who.map((v, i) => (v === LATER && waveOf(w, i) === w.wave ? 0 : v)); changed = true;
    }
    // Fill-in rescuers make up a crew of three. Each picks someone, goes out, and brings them back.
    const want = Math.max(0, R.crew - w.seats.filter(p => p.on).length);
    while (w.bots.length < want) { const k = w.bots.length; w.bots.push({ k, i: -1, ph: 0, t: now + 2000 + k * 5000, n: 0 }); changed = true; }
    while (w.bots.length > want) { const b = w.bots.pop(); drop(w, -2 - b.k); changed = true; }
    for (const b of w.bots) {
      if (now < b.t) continue;
      changed = true;
      if (b.ph === 0) {
        const free = w.who.map((v, i) => i).filter(i => w.who[i] === 0 && !w.bots.some(o => o.i === i));
        if (!free.length) { b.t = now + 3000; continue; }
        b.i = free[free.length - 1 - ((w.seed + b.k * 5 + b.n * 3) % Math.min(4, free.length))]; b.ph = 1; b.t0 = now; b.t = now + R.botOutMs + b.k * 1500;
      } else if (b.ph === 1) {
        if (w.who[b.i] !== 0) { b.ph = 0; b.i = -1; b.t = now + 1500; continue; }
        w.who[b.i] = -2 - b.k; b.ph = 2; b.t0 = now; b.t = now + R.botBackMs;
        // on the way they learn the nearest site for everyone
        const M = mapOf(w), q = M.people[b.i]; let best = 1;
        for (let s = 2; s < 4; s++) if (Math.hypot(M.sites[s][0] - q[0], M.sites[s][1] - q[1]) < Math.hypot(M.sites[best][0] - q[0], M.sites[best][1] - q[1])) best = s;
        w.sites |= 1 << best;
      } else { save(w, b.i, -2 - b.k, now); b.n++; b.ph = 0; b.i = -1; b.t = now + R.botRestMs; if (w.over) break; }
    }
    return changed;
  },
  reduce(w, s, prev, { seatId, now }) {
    relay.tick(w, now);
    const me = w.seats.find(p => p.id === seatId);
    if (!me || w.over || s.r !== w.r) return w;
    const M = mapOf(w), held = w.who.indexOf(seatId);
    if (s.m && !(w.sites & (1 << (s.m - 1))) && near(s, M.sites[s.m - 1], R.reach + R.slack)) w.sites |= 1 << (s.m - 1);
    if (held >= 0) {
      if (prev && s.v > prev.v && now - me.at >= R.minCarryMs && near(s, M.sites[0], R.safe + R.slack)) { me.n++; save(w, held, seatId, now); }
      else if (s.h !== held + 1) w.who[held] = 0;
    } else if (s.h && w.who[s.h - 1] === 0 && near(s, M.people[s.h - 1], R.reach + R.slack)) { w.who[s.h - 1] = seatId; me.at = now; }
    return w;
  },
};

// Patrols walk the same beat for everyone, read off the round clock.
export function patrolAt(M, i, ms) {
  const [a, b, y] = M.patrols[i], len = b - a, walk = len / 1.6, rest = 1.6, per = 2 * (walk + rest);
  const t = ((ms / 1000 + i * 3.7) % per + per) % per;
  if (t < walk) return { x: a + t / walk * len, y, face: 1, moving: true };
  if (t < walk + rest) return { x: b, y, face: 1, moving: false };
  if (t < 2 * walk + rest) return { x: b - (t - walk - rest) / walk * len, y, face: -1, moving: true };
  return { x: a, y, face: -1, moving: false };
}
