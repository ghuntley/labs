// Rules shared by the hub and offline play: world bosses, the incursion clock and the save format.
// No imports: packages/realtime.nix ships this file alone.

export const MODE = 'oasis-v1';
export const BOARD = 'hunt-v1';
export const R = {
  seats: 8, zones: 64, lim: 6000, maxCmds: 4, maxHit: 60, hitPerS: 45, hitBurst: 90,
  bossHp: 1000, bossHpPer: 600, bossLifeMs: 240_000, bossGapMs: 45_000, firstMs: 8_000,
  healGapMs: 4000, rallyGapMs: 20_000, maxScore: 9_999_999, chapters: 40, maxLevel: 99, maxCredits: 99_999_999,
};
// World bosses rotate through these zones (indices into ZONE_IDS are fixed in core/zones.js).
export const RAIDS = [
  { zone: 'gygax', zi: 10, foe: 'redDragon' },
  { zone: 'neonoir', zi: 15, foe: 'overseer' },
  { zone: 'syrinx', zi: 29, foe: 'bytor' },
  { zone: 'tokusatsu', zi: 19, foe: 'kaiju' },
  { zone: 'frobozz', zi: 22, foe: 'sixerc' },
  { zone: 'chthonia', zi: 35, foe: 'dread' },
];
export const OP = { HIT: 1, RALLY: 2 };
export const EV = { EMOTE: 1, SAY: 2, HEAL: 3, CAST: 4, CHEER: 5 };
export const EMOTES = ['wave', 'cheer', 'dance', 'bow', 'point', 'think'];
export const PHRASES = ['Hello!', 'Follow me!', 'Need help here!', 'Thanks!', 'Good game!', 'On my way!', 'Eighty-six the Sixers!', 'Ready, player one?'];

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const obj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const exact = (o, ks) => obj(o) && Object.keys(o).length === ks.length && ks.every(k => Object.hasOwn(o, k));

// p: [zone, x, y, z (dm), yaw (crad), anim, speed]  c: [skin, level, chapter, score, form]  n, q: commands
const KEYS = ['p', 'c', 'n', 'q'];
export function validState(s, prev) {
  if (!exact(s, KEYS) || !Array.isArray(s.p) || s.p.length !== 7 || !Array.isArray(s.c) || s.c.length !== 5 || !Array.isArray(s.q)) return false;
  const [z, x, y, zz, a, an, sp] = s.p, [k, l, ch, sc, f] = s.c;
  if (!int(z, 0, R.zones - 1) || !int(x, -R.lim, R.lim) || !int(y, -R.lim, R.lim) || !int(zz, -R.lim, R.lim) || !int(a, -400, 400) || !int(an, 0, 31) || !int(sp, 0, 100)) return false;
  if (!int(k, 0, 15) || !int(l, 1, R.maxLevel) || !int(ch, 0, R.chapters) || !int(sc, 0, R.maxScore) || !int(f, 0, 7) || !int(s.n, 0, 1e9)) return false;
  if (s.q.length > R.maxCmds || s.n < s.q.length || (prev && s.n < prev.n)) return false;
  return s.q.every(c => Array.isArray(c) && c.length === 3 && int(c[0], 1, 2) && int(c[1], 0, 1e9) && int(c[2], 0, R.maxHit));
}
export const validEvent = (e, prev) => exact(e, ['n', 'k', 'v', 't']) && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 1, 5) && int(e.v, 0, 15) && int(e.t, 0, 1e9);

// ---------------------------------------------------------------- world boss
// b: { id, r (raid index), hp, max, st: 0 waiting | 1 up | 2 slain | 3 escaped, t0, end, by: [[seat, dmg]] }
export function initial(seed) { return { seed: seed >>> 0, on: [], b: { id: 0, r: 0, hp: 0, max: 0, st: 0, t0: 0, end: 0, by: [] }, m: [], slain: 0, rally: null }; }
const mix = (a, b) => { let x = Math.imul(a ^ Math.imul(b, 0x9e3779b1), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return (x ^ (x >>> 16)) >>> 0; };
const member = (w, id) => { let m = w.m.find(m => m.id === id); if (!m && w.m.length < 16) w.m.push(m = { id, z: -1, bud: R.hitBurst, t: 0, rt: 0 }); return m; };

export function presence(w, seats, now) {
  w.on = seats.filter(s => s.online).map(s => s.seatId);
  w.m = w.m.filter(m => seats.some(s => s.seatId === m.id));
  if (!w.b.end) { w.b.end = now + R.firstMs; w.b.r = mix(w.seed, 0) % RAIDS.length; }
}
function spawn(w, now, pick) {
  const b = w.b; b.id++;
  // Prefer a raid where somebody already is, every other time.
  const here = RAIDS.map((r, i) => i).filter(i => w.m.some(m => m.z === RAIDS[i].zi && w.on.includes(m.id)));
  b.r = pick ?? (here.length && b.id % 2 ? here[mix(w.seed, b.id) % here.length] : (b.r + 1 + (mix(w.seed, b.id) % (RAIDS.length - 1))) % RAIDS.length);
  b.max = b.hp = R.bossHp + R.bossHpPer * Math.max(0, Math.min(w.on.length, 6) - 1);
  b.st = 1; b.t0 = now; b.end = now + R.bossLifeMs; b.by = [];
}
export function tick(w, now) {
  const b = w.b; if (!b.end || now < b.end) return false;
  if (b.st === 1) { b.st = 3; b.end = now + R.bossGapMs / 2; } else spawn(w, now);
  return true;
}
function act(w, m, [op, a, v], now) {
  const b = w.b;
  if (op === OP.HIT) {
    if (b.st !== 1 || a !== b.id || m.z !== RAIDS[b.r].zi) return;
    m.bud = Math.min(R.hitBurst, m.bud + Math.max(0, now - m.t) / 1000 * R.hitPerS); m.t = now;
    const d = Math.min(v, Math.floor(m.bud), b.hp); if (d <= 0) return;
    m.bud -= d; b.hp -= d;
    const row = b.by.find(r => r[0] === m.id); if (row) row[1] += d; else if (b.by.length < 12) b.by.push([m.id, d]);
    if (b.hp <= 0) { b.st = 2; b.end = now + R.bossGapMs; w.slain++; }
  } else if (op === OP.RALLY) {
    if (now - m.rt < R.rallyGapMs || m.z < 0) return;
    m.rt = now; w.rally = { id: m.id, z: m.z, t: now };
    // Calling a raid where you stand brings the next boss forward.
    const i = RAIDS.findIndex(r => r.zi === m.z);
    if (i >= 0 && (b.st !== 1 || (!b.by.length && b.r !== i))) spawn(w, now, i);
  }
}
export function reduce(w, s, prev, { seatId, now }) {
  const m = member(w, seatId); if (!m) return w;
  m.z = s.p[0];
  const done = prev ? prev.n : 0, first = s.n - s.q.length;
  for (let i = 0; i < s.q.length; i++) if (first + i >= done) act(w, m, s.q[i], now);
  return w;
}

// ---------------------------------------------------------------- save
// ch furthest chapter, st step, lvl, xp, cr credits, sc hunt score, own bitmask of gear, eq [weapon, armor],
// perks counts, seen zone bitmask (two words), side bitmask, best arcade scores, kills, raids, skin, time seconds, lore bitmask,
// at: where the hero stood [zone + 1, x, y, z (dm), yaw (crad), roaming, contract + 1, progress inside the step]
export const LIMITS = { ch: R.chapters, st: 200, lvl: R.maxLevel, xp: 1e9, cr: R.maxCredits, sc: R.maxScore, own: 2 ** 30, seenA: 2 ** 30, seenB: 2 ** 30, side: 2 ** 30, kills: 1e8, raids: 1e7, skin: 15, time: 1e9, loreA: 2 ** 30, loreB: 2 ** 30, bonus: 1e7 };
export const blank = () => ({ ...Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0])), lvl: 3, eq: [0, 0], perks: Array(8).fill(0), best: Array(8).fill(0), at: Array(8).fill(0) });
const SKEYS = [...Object.keys(LIMITS), 'eq', 'perks', 'best', 'at'];
const AT = [[0, R.zones], [-1e5, 1e5], [-1e5, 1e5], [-1e5, 1e5], [-400, 400], [0, 1], [0, 64], [0, 2 ** 20]];
const arr = (a, n, max) => Array.isArray(a) && a.length === n && a.every(v => int(v, 0, max));
export const validSave = d => exact(d, SKEYS) && Object.entries(LIMITS).every(([k, max]) => int(d[k], k === 'lvl' ? 1 : 0, max)) && arr(d.eq, 2, 15) && arr(d.perks, 8, 99) && arr(d.best, 8, 9_999_999) &&
  Array.isArray(d.at) && d.at.length === AT.length && AT.every(([lo, hi], i) => int(d.at[i], lo, hi));
