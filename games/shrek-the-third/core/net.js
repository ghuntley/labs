// Wire format, referees and save format shared by the browser and the realtime hub. No imports.
export const PARTY = 'party-v1', BRAWL = 'brawl-v1', RUSH = 'rush-v1';
export const BOARDS = { story: 'story-v1', brawl: 'brawl-v1', rush: 'rush-v1' };
export const CHAPTER_COUNT = 25;
export const NET = {
  partySeats: 6, brawlSeats: 4, rushSeats: 6, maxScore: 999999, maxCount: 100000000, lim: 500000,
  spiritBase: 60, spiritPerSeat: 25, spiritRate: 6, spiritBurst: 30, powerMs: 15000,
  foeHp: 1000, maxFoes: 12, maxHits: 6, hitRate: 2500, hitBurst: 5000, breakMs: 5000, wipeMs: 7000,
  rushMs: 90000, rushRestMs: 8000, rushReadyMs: 4000, onions: 10, onionGapMs: 1500,
};
export const EMOTES = ['Over here!', 'Nice one!', 'Help me out!', 'On my way!', 'Huzzah!'];
export const ROSTER = ['shrek:tunic', 'fiona:dress', 'donkey:plain', 'puss:boots', 'artie:tunic', 'lillian:battle', 'snow:battle', 'doris:battle'];
export const FLAG = { DOWN: 1, CINE: 2, HIDDEN: 4, AIR: 8, SNEAK: 16 };

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const exact = (v, ...k) => obj(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
export const ci = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : 0)));
const bump = (v, n = 1) => Math.min(NET.maxCount, v + n);

// pose: x y z (cm), yaw (centirad), speed (dm/s), clip+1, serial, base+1, look
const L = NET.lim, PL = [[-L, L], [-L, L], [-L, L], [-400, 400], [0, 2000], [0, 1023], [0, 255], [0, 1023], [0, 1023]];
export const packPose = p => PL.map(([lo, hi], i) => ci(p[i], lo, hi));
const pose = p => Array.isArray(p) && p.length === PL.length && p.every((v, i) => int(v, PL[i][0], PL[i][1]));
export const validEvent = (e, prev) => exact(e, 'n', 'k') && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, EMOTES.length - 1);

const books = new WeakMap();
const book = w => { let b = books.get(w); if (!b) books.set(w, b = { on: new Set(), bud: {} }); return b; };
function spend(w, id, want, rate, burst, now) {
  const q = (book(w).bud[id] ||= { left: burst, t: now });
  q.left = Math.min(burst, q.left + Math.max(0, now - q.t) / 1000 * rate); q.t = now;
  const got = Math.max(0, Math.min(want, Math.floor(q.left))); q.left -= got; return got;
}
function seat(w, seats, make) {
  const b = book(w); b.on = new Set(seats.filter(s => s.online).map(s => s.seatId));
  const keep = id => seats.some(s => String(s.seatId) === id);
  for (const id in w.seats) if (!keep(id)) delete w.seats[id];
  for (const id in b.bud) if (!keep(id)) delete b.bud[id];
  for (const s of seats) w.seats[s.seatId] ||= make();
}
const here = w => Object.keys(w.seats).filter(id => book(w).on.has(+id));
const mix = s => { s = Math.imul((s ^ 0x9e3779b9) >>> 0, 0x85ebca6b); s ^= s >>> 13; s = Math.imul(s, 0xc2b2ae35); return (s ^ (s >>> 16)) >>> 0; };

// ---------------------------------------------------------------- party: companions across the story
// k = chapter*32+scene, m = set hash, c = cumulative spirit, o = cumulative knockouts
export const validParty = (s, prev) => exact(s, 'k', 'm', 'p', 'f', 'c', 'o') && int(s.k, 0, 2047) && int(s.m, 0, 2 ** 31) && pose(s.p) && int(s.f, 0, 63) && int(s.c, prev?.c ?? 0, NET.maxCount) && int(s.o, prev?.o ?? 0, NET.maxCount);
export const spiritGoal = n => NET.spiritBase + NET.spiritPerSeat * Math.max(0, n - 1);
export const party = {
  initial: () => ({ spirit: 0, goal: spiritGoal(1), powers: 0, until: 0, by: 0, seats: {} }),
  presence(w, seats) { seat(w, seats, () => ({ k: -1, o: 0 })); w.goal = spiritGoal(book(w).on.size); },
  tick(w, now) { if (w.until && now >= w.until) { w.until = 0; return true; } return false; },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats[seatId] ||= { k: -1, o: 0 };
    if (me.k !== s.k) { me.k = s.k; me.o = 0; }
    if (!prev) return w;
    if (s.k === prev.k && s.o > prev.o) me.o = Math.min(999, me.o + Math.min(3, s.o - prev.o));
    const c = spend(w, seatId, s.c - prev.c, NET.spiritRate, NET.spiritBurst, now);
    if (!w.until && c > 0) { w.spirit += c; if (w.spirit >= w.goal) { w.spirit = 0; w.powers = bump(w.powers); w.until = now + NET.powerMs; w.by = seatId; } }
    return w;
  },
};

// ---------------------------------------------------------------- brawl: hold the swamp together
// r round, n batch, h flat [foe, amount, ...]
export const validBrawl = (s, prev) => exact(s, 'r', 'p', 'f', 'n', 'h') && int(s.r, 0, 1e9) && pose(s.p) && int(s.f, 0, 63) && int(s.n, prev?.n ?? 0, 1e9) &&
  Array.isArray(s.h) && s.h.length % 2 === 0 && s.h.length <= NET.maxHits * 2 && s.h.every((v, i) => (i % 2 ? int(v, 1, 1000) : int(v, 0, NET.maxFoes - 1)));
export const isBossWave = w => w % 5 === 4;
export const waveSize = (w, n) => Math.min(NET.maxFoes, (isBossWave(w) ? 3 : 4 + Math.min(5, w)) + (Math.max(1, n) - 1) * 2);
const TIERS = [['pirate', 'dwarf', 'pirate'], ['pirate', 'guard', 'dwarf', 'archer'], ['guard', 'knight', 'witch', 'pirate', 'brute'], ['knight', 'brute', 'witch', 'archer', 'tree', 'knight']];
const BOSSES = ['boss_hook', 'boss_cyclops', 'boss_queen', 'boss_charming'];
export function waveFoes(seed, w, n) {
  const tier = TIERS[Math.min(3, Math.floor(w / 2))], k = 1 + Math.min(w, 30) * 0.08;
  return Array.from({ length: n }, (_, i) => (isBossWave(w) && i === 0 ? { type: BOSSES[Math.floor(w / 5) % 4], boss: true, hp: Math.round(350 * k), dmgMul: +(1 + (k - 1) * 0.5).toFixed(2) } : { type: tier[mix(seed + w * 131 + i * 7) % tier.length], hpMul: +k.toFixed(2), dmgMul: +(1 + (k - 1) * 0.6).toFixed(2) }));
}
function openWave(w, wave) { w.r = bump(w.r); w.wave = wave; w.ph = 1; w.until = 0; w.foes = Array(waveSize(wave, book(w).on.size)).fill(NET.foeHp); for (const id in w.seats) w.seats[id].down = 0; }
// ph 0 idle, 1 fight, 2 break, 3 wiped
export const brawl = {
  initial: seed => ({ seed: (seed >>> 0) % 1000000, r: 0, wave: 0, ph: 0, until: 0, foes: [], seats: {} }),
  presence(w, seats) { seat(w, seats, () => ({ down: 0, kos: 0 })); },
  tick(w, now) {
    if (w.ph === 1) { const l = here(w); if (l.length && l.every(id => w.seats[id].down)) { w.ph = 3; w.until = now + NET.wipeMs; return true; } return false; }
    if (!w.until || now < w.until) return false;
    if (w.ph === 3) { w.seed = mix(w.seed) % 1000000; openWave(w, 0); } else openWave(w, Math.min(999, w.wave + 1));
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats[seatId] ||= { down: 0, kos: 0 };
    if (!w.ph) { openWave(w, 0); return w; }
    if (s.r !== w.r || w.ph !== 1) return w;
    me.down = s.f & FLAG.DOWN ? 1 : 0;
    if (!prev || s.n <= prev.n || me.down) return w;
    for (let i = 0; i < s.h.length; i += 2) {
      const t = s.h[i]; if (!(w.foes[t] > 0)) continue;
      const d = Math.min(w.foes[t], spend(w, seatId, s.h[i + 1], NET.hitRate, NET.hitBurst, now)); if (d <= 0) continue;
      w.foes[t] -= d; if (!w.foes[t]) me.kos = bump(me.kos);
    }
    if (w.foes.every(v => !v)) { w.ph = 2; w.until = now + NET.breakMs; }
    return w;
  },
};

// ---------------------------------------------------------------- rush: grab the most golden onions
// r round, n batch, g flat [slot, generation, ...] claimed
export const validRush = (s, prev) => exact(s, 'r', 'p', 'f', 'n', 'g') && int(s.r, 0, 1e9) && pose(s.p) && int(s.f, 0, 63) && int(s.n, prev?.n ?? 0, 1e9) &&
  Array.isArray(s.g) && s.g.length % 2 === 0 && s.g.length <= 8 && s.g.every((v, i) => (i % 2 ? int(v, 0, 100000) : int(v, 0, NET.onions - 1)));
// Where onion (slot, gen) lies, as fractions of the arena: [angle, radius 0..1, height 0..1, golden]
export function onionAt(seed, r, slot, gen) { const h = mix(seed + r * 7919 + slot * 104729 + gen * 31); return [((slot + (h % 1000) / 1000) / NET.onions) * Math.PI * 2 + gen * 2.4, 0.2 + ((h >>> 10) % 800) / 1000, ((h >>> 20) % 4) / 3, (h >>> 24) % 8 === 0]; }
function openRush(w, now) { w.r = bump(w.r); w.ph = 1; w.until = now + NET.rushReadyMs; w.gen = Array(NET.onions).fill(0); w.at = Array(NET.onions).fill(0); w.win = 0; for (const id in w.seats) w.seats[id].s = 0; }
export function claim(w, slot, gen, now) { if (w.ph !== 2 || w.gen[slot] !== gen || now < w.at[slot]) return 0; const pts = onionAt(w.seed, w.r, slot, gen)[3] ? 5 : 1; w.gen[slot] = Math.min(100000, gen + 1); w.at[slot] = now + NET.onionGapMs; return pts; }
// ph 0 idle, 1 ready, 2 go, 3 results
export const rush = {
  initial: seed => ({ seed: (seed >>> 0) % 1000000, r: 0, ph: 0, until: 0, gen: [], at: [], win: 0, seats: {} }),
  presence(w, seats) { seat(w, seats, () => ({ s: 0, wins: 0 })); },
  tick(w, now) {
    if (!w.ph || now < w.until) return false;
    if (w.ph === 1) { w.ph = 2; w.until = now + NET.rushMs; }
    else if (w.ph === 2) { w.ph = 3; w.until = now + NET.rushRestMs; let best = 0; for (const id in w.seats) if (w.seats[id].s > best) { best = w.seats[id].s; w.win = +id; } if (w.win) w.seats[w.win].wins = bump(w.seats[w.win].wins); }
    else openRush(w, now);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats[seatId] ||= { s: 0, wins: 0 };
    if (!w.ph) { openRush(w, now); return w; }
    if (!prev || s.n <= prev.n || s.r !== w.r) return w;
    for (let i = 0; i < s.g.length; i += 2) { if (w.gen[s.g[i]] !== s.g[i + 1] || !spend(w, seatId, 1, 4, 6, now)) continue; me.s = Math.min(9999, me.s + claim(w, s.g[i], s.g[i + 1], now)); }
    return w;
  },
};

export class LocalHub {
  constructor(rules, seed = 1) { this.rules = rules; this.prev = null; this.w = rules.initial(seed); rules.presence(this.w, [{ seatId: 1, online: true }], 0); }
  send(s, now) { this.w = this.rules.reduce(this.w, s, this.prev, { seatId: 1, now }); this.prev = s; }
  tick(now) { return this.rules.tick(this.w, now); }
}

// ---------------------------------------------------------------- saves
// ch, b: where to continue. s: best stars per chapter (0..3). memo: small facts for resuming mid-scene.
export const blankSave = () => ({ ch: 0, b: 0, s: '0'.repeat(CHAPTER_COUNT), best: 0, onions: 0, wave: 0, rush: 0, memo: {} });
const STARS = new RegExp(`^[0-3]{${CHAPTER_COUNT}}$`), KEY = /^[\w.:-]{1,40}$/;
export const MEMO_MAX = 2200;
function plain(v, d) {
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= 1e12;
  if (typeof v === 'string') return v.length <= 80;
  if (typeof v !== 'object' || d > 3) return false;
  if (Array.isArray(v)) return v.length <= 64 && v.every(x => plain(x, d + 1));
  const ks = Object.keys(v); return ks.length <= 64 && ks.every(k => KEY.test(k) && k !== '__proto__' && k !== 'constructor' && plain(v[k], d + 1));
}
export const validMemo = m => obj(m) && plain(m, 0) && new TextEncoder().encode(JSON.stringify(m)).length <= MEMO_MAX;
export const validSave = d => exact(d, 'ch', 'b', 's', 'best', 'onions', 'wave', 'rush', 'memo') && int(d.ch, 0, CHAPTER_COUNT - 1) && int(d.b, 0, 31) && typeof d.s === 'string' && STARS.test(d.s) &&
  int(d.best, 0, NET.maxScore) && int(d.onions, 0, 10000) && int(d.wave, 0, 1000) && int(d.rush, 0, 10000) && validMemo(d.memo);
export function prune(v, d = 0) {
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= 1e12 ? Math.round(v * 1000) / 1000 : undefined;
  if (typeof v === 'string') return v.length <= 80 ? v : undefined;
  if (typeof v !== 'object' || d > 3) return undefined;
  if (Array.isArray(v)) return v.slice(0, 64).map(x => prune(x, d + 1)).filter(x => x !== undefined);
  const o = {}; let n = 0; for (const k of Object.keys(v)) { if (n >= 64) break; if (!KEY.test(k) || k === '__proto__' || k === 'constructor') continue; const x = prune(v[k], d + 1); if (x !== undefined) { o[k] = x; n++; } } return o;
}
