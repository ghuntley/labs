// Wire format and referee rules shared by the browser and the realtime hub.
// No imports: the hub loads this file on its own.

export const LINK = 'link-v1', SPAR = 'spar-v1', SIEGE = 'siege-v1';
export const BOARD_STORY = 'story-v1', BOARD_SIEGE = 'siege-v1';
export const CHAPTERS_N = 29;
export const NET = {
  linkSeats: 8, sparSeats: 2, siegeSeats: 4,
  maxScore: 999999, maxCount: 100000000, poseLim: 400000,
  // link
  chargeBase: 80, chargePerSeat: 30, chargeRate: 8, chargeBurst: 40, surgeMs: 12000,
  linkRate: 3000, linkBurst: 6000, maxFoe: 63, maxHits: 6,
  // spar
  hp: 1000, readyMs: 3000, roundMs: 75000, overMs: 3500, doneMs: 7000, wins: 2, sparRate: 160, sparBurst: 320, sparMaxHit: 160, sparAckMs: 1500,
  // siege
  maxFoes: 14, breakMs: 6000, wipeMs: 7000, siegeRate: 2500, siegeBurst: 6000,
};
export const EMOTES = ['Follow me', 'Nice one', 'Need help', 'On my way', 'Whoa'];
export const ROSTER = ['neo:coat', 'trinity:leather', 'morpheus:coat', 'smith:suit', 'switch:white', 'apoc:coat'];
export const FLAG = { DOWN: 1, CINE: 2, HIDDEN: 4, FOCUS: 8, AIR: 16, CROUCH: 32, FIRE: 64 };

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (v, ...keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
export const ci = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : 0)));

// pose: [x cm, y cm, z cm, yaw centirad, speed dm/s, clip+1, clip serial, base+1, look]
const PL = NET.poseLim;
const POSE_LIM = [[-PL, PL], [-PL, PL], [-PL, PL], [-400, 400], [0, 2000], [0, 1023], [0, 255], [0, 1023], [0, 1023]];
export const packPose = p => POSE_LIM.map(([lo, hi], i) => ci(p[i], lo, hi));
const pose = p => Array.isArray(p) && p.length === POSE_LIM.length && p.every((v, i) => int(v, POSE_LIM[i][0], POSE_LIM[i][1]));
// hits: flat [target, amount, target, amount...]
const hits = h => Array.isArray(h) && h.length % 2 === 0 && h.length <= NET.maxHits * 2 && h.every((v, i) => (i % 2 ? int(v, 1, 5000) : int(v, 0, 255)));

export const validEvent = (e, prev) => exact(e, 'n', 'k') && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 0, EMOTES.length - 1);

const books = new WeakMap();
const book = w => { let b = books.get(w); if (!b) books.set(w, b = { on: new Set(), bud: {} }); return b; };
function spend(w, id, key, want, rate, burst, now) {
  const q = ((book(w).bud[id] ||= {})[key] ||= { left: burst, t: now });
  q.left = Math.min(burst, q.left + Math.max(0, now - q.t) / 1000 * rate); q.t = now;
  const got = Math.max(0, Math.min(want, Math.floor(q.left))); q.left -= got; return got;
}
function roster(w, seats, table) {
  const b = book(w); b.on = new Set(seats.filter(s => s.online).map(s => s.seatId));
  const keep = id => seats.some(s => String(s.seatId) === id);
  for (const id of Object.keys(b.bud)) if (!keep(id)) delete b.bud[id];
  for (const id of Object.keys(table)) if (!keep(id)) delete table[id];
}
const here = (w, table) => Object.keys(table).map(Number).filter(id => book(w).on.has(id)).sort((a, b) => a - b);

// ---------------------------------------------------------------- link: the shared broadcast over the campaign
// k = chapter*32+beat, m = set hash, c = cumulative charge, n = hit batch, h = [[foeKey, permille]]
export const validLink = (s, prev) => exact(s, 'k', 'm', 'p', 'f', 'c', 'n', 'h') && int(s.k, 0, 2047) && int(s.m, 0, 2 ** 31) && pose(s.p) && int(s.f, 0, 255) &&
  int(s.c, prev?.c ?? 0, NET.maxCount) && int(s.n, prev?.n ?? 0, 1e9) && hits(s.h);
export const chargeGoal = n => NET.chargeBase + NET.chargePerSeat * Math.max(0, n - 1);
export const link = {
  initial: () => ({ charge: 0, goal: chargeGoal(1), surges: 0, until: 0, by: 0, seats: {} }),
  presence(w, seats) { roster(w, seats, w.seats); w.goal = chargeGoal(book(w).on.size); },
  tick(w, now) { if (w.until && now >= w.until) { w.until = 0; return true; } return false; },
  reduce(w, s, prev, { seatId, now }) {
    let me = w.seats[seatId];
    if (!me || me.k !== s.k) me = w.seats[seatId] = { k: s.k, d: {} };
    if (!prev) return w;
    const c = spend(w, seatId, 'c', s.c - prev.c, NET.chargeRate, NET.chargeBurst, now);
    if (!w.until) {
      w.charge += c;
      if (w.charge >= w.goal) { w.charge = 0; w.surges++; w.until = now + NET.surgeMs; w.by = seatId; }
    }
    if (s.n > prev.n && s.k === prev.k) for (let i = 0; i < s.h.length; i += 2) {
      const d = spend(w, seatId, 'd', s.h[i + 1], NET.linkRate, NET.linkBurst, now);
      if (d > 0 && (me.d[s.h[i]] !== undefined || Object.keys(me.d).length < 48)) me.d[s.h[i]] = Math.min(100000, (me.d[s.h[i]] || 0) + d);
    }
    return w;
  },
};

// ---------------------------------------------------------------- spar and siege share one wire shape
// r = round, n = hit batch, h = hits, f = flags
export const validArena = (s, prev) => exact(s, 'r', 'p', 'f', 'n', 'h') && int(s.r, 0, 1e9) && pose(s.p) && int(s.f, 0, 255) && int(s.n, prev?.n ?? 0, 1e9) && hits(s.h);

function sparRound(w, now) {
  w.r++; w.ph = 1; w.until = now + NET.readyMs; w.win = 0;
  for (const id in w.seats) { Object.assign(w.seats[id], { hp: NET.hp, q: [0, 0, 0], o: 0, at: 0 }); delete book(w).bud[id]; }
}
// Sparring wire codes. The attacker claims a strike; the defender judges it and reports what landed.
export const STRIKE = { LIGHT: 0, HEAVY: 1, SURE: 2, TOOK: 3, AVOIDED: 4 };
function sparHurt(w, id, d, now) {
  const s = w.seats[id]; if (!s || d <= 0) return;
  s.hp = Math.max(0, s.hp - d);
  if (!s.hp) sparEnd(w, w.pair.find(x => x !== +id), now);
}
function sparReset(w) { w.r++; w.ph = 0; w.until = 0; w.win = 0; w.pair = []; for (const id in w.seats) { w.seats[id].hp = NET.hp; w.seats[id].w = 0; } }
function sparStart(w, now) { const l = here(w, w.seats); if (l.length < 2) return false; sparReset(w); w.pair = l.slice(0, 2); sparRound(w, now); return true; }
function sparEnd(w, win, now) {
  w.win = win; if (win && w.seats[win]) w.seats[win].w++;
  const champ = w.pair.find(id => w.seats[id]?.w >= NET.wins);
  w.ph = champ ? 4 : 3; w.until = now + (champ ? NET.doneMs : NET.overMs);
  if (champ) { w.win = champ; w.seats[champ].m = Math.min(9999, w.seats[champ].m + 1); }
}
// ph: 0 waiting, 1 ready, 2 fight, 3 round over, 4 match over
export const spar = {
  initial: () => ({ r: 0, ph: 0, until: 0, win: 0, pair: [], seats: {} }),
  presence(w, seats, now) {
    roster(w, seats, w.seats);
    const l = here(w, w.seats);
    if (w.ph && !w.pair.every(id => l.includes(id))) sparReset(w);
    if (!w.ph) sparStart(w, now);
  },
  tick(w, now) {
    if (w.ph === 2) for (const id of w.pair) {
      const s = w.seats[id];
      // A defender who never answers takes the full blow.
      if (s?.o > 0 && now - s.at >= NET.sparAckMs) { const d = s.o; s.o = 0; sparHurt(w, id, d, now); return true; }
    }
    if (!w.ph || now < w.until) return false;
    if (w.ph === 1) { w.ph = 2; w.until = now + NET.roundMs; }
    else if (w.ph === 2) { const [a, b] = w.pair, ha = w.seats[a]?.hp ?? 0, hb = w.seats[b]?.hp ?? 0; sparEnd(w, ha === hb ? 0 : ha > hb ? a : b, now); }
    else if (w.ph === 3) sparRound(w, now);
    else if (!sparStart(w, now)) sparReset(w);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats[seatId] ||= { hp: NET.hp, w: 0, m: 0, q: [0, 0, 0], o: 0, at: 0 };
    if (!w.ph) { sparStart(w, now); return w; }
    if (!prev || s.n <= prev.n || s.r !== w.r || w.ph !== 2 || !w.pair.includes(seatId)) return w;
    const them = w.seats[w.pair.find(id => id !== seatId)];
    for (let i = 0; i < s.h.length; i += 2) {
      const k = s.h[i], v = s.h[i + 1];
      if (k <= STRIKE.SURE) {
        const d = spend(w, seatId, 'd', Math.min(v, NET.sparMaxHit), NET.sparRate, NET.sparBurst, now);
        if (d <= 0) continue;
        if (!them.o) them.at = now;
        them.q[k] = Math.min(1e6, them.q[k] + d); them.o += d;
      } else if (k === STRIKE.TOOK || k === STRIKE.AVOIDED) {
        const d = Math.min(me.o, v); me.o -= d; me.at = now;
        if (k === STRIKE.TOOK) { sparHurt(w, seatId, d, now); if (w.ph !== 2) break; }
      }
    }
    return w;
  },
};

// Siege waves. Clients derive the same roster from (seed, wave, count).
export const isBoss = wave => wave % 5 === 4;
export const waveSize = (wave, players) => Math.min(NET.maxFoes, (isBoss(wave) ? 3 + Math.min(3, Math.floor(wave / 5)) : 5 + Math.min(5, Math.floor(wave * 0.75))) + (Math.max(1, players) - 1) * 2);
export const SIEGE_SETS = ['dojo', 'construct'];
const mix = s => { s = Math.imul((s ^ 0x9e3779b9) >>> 0, 0x85ebca6b); s ^= s >>> 13; s = Math.imul(s, 0xc2b2ae35); return (s ^ (s >>> 16)) >>> 0; };
// Armed players burn through health quickly, so these sit well above story values.
const SIEGE_HP = { thug: 130, cop_melee: 150, cop: 120, guard: 110, soldier: 170, swat: 200, heavy: 480, agent: 420 };
const SIEGE_TIERS = [['thug', 'thug', 'cop_melee', 'cop'], ['thug', 'cop_melee', 'cop', 'guard', 'soldier'], ['cop', 'guard', 'soldier', 'swat', 'cop_melee', 'soldier'], ['soldier', 'swat', 'heavy', 'guard', 'cop_melee', 'swat'], ['soldier', 'swat', 'heavy', 'swat', 'agent', 'soldier']];
const SIEGE_BOSSES = [{ type: 'agent', cast: 'jones', name: 'Agent Jones', hp: 700 }, { type: 'agent_boss', cast: 'brown', name: 'Agent Brown', hp: 950 }, { type: 'boss_smith', cast: 'smith', name: 'Agent Smith', hp: 1300 }];
export function waveFoes(seed, wave, n) {
  const tier = SIEGE_TIERS[Math.min(SIEGE_TIERS.length - 1, Math.floor(wave / 2))];
  const hpK = 1 + Math.min(wave, 30) * 0.07, dmgMul = +(1 + Math.min(wave, 30) * 0.06).toFixed(2);
  let agents = 0;
  return Array.from({ length: n }, (_, i) => {
    const r = mix(seed + wave * 131 + i * 7);
    if (isBoss(wave) && i === 0) { const k = Math.floor(wave / 5), b = SIEGE_BOSSES[Math.min(k, 2)]; return { ...b, boss: true, hp: Math.round(b.hp * (1 + Math.max(0, k - 2) * 0.25)), dmgMul: +(1 + (dmgMul - 1) * 0.5).toFixed(2) }; }
    let type = tier[r % tier.length];
    if (type === 'agent' && (agents++ >= 1 + Math.floor(wave / 10) || isBoss(wave))) type = 'swat';
    const f = { type, hp: Math.round(SIEGE_HP[type] * hpK), dmgMul };
    if (type === 'agent') f.cast = r & 256 ? 'brown' : 'jones';
    return f;
  });
}
function siegeWave(w, wave, now) {
  w.r++; w.wave = wave; w.ph = 1; w.until = 0; w.at = now;
  w.foes = Array(waveSize(wave, book(w).on.size)).fill(NET.hp);
  for (const id in w.seats) w.seats[id].down = 0;
}
// ph: 0 idle, 1 fight, 2 break, 3 wiped
export const siege = {
  initial: seed => ({ seed: (seed >>> 0) % 1000000, r: 0, wave: 0, ph: 0, until: 0, at: 0, foes: [], seats: {}, cleared: 0 }),
  presence(w, seats) { roster(w, seats, w.seats); },
  tick(w, now) {
    if (w.ph === 1) {
      const l = here(w, w.seats);
      if (l.length && l.every(id => w.seats[id].down)) { w.ph = 3; w.until = now + NET.wipeMs; return true; }
      return false;
    }
    if (!w.until || now < w.until) return false;
    if (w.ph === 3) { w.seed = mix(w.seed) % 1000000; siegeWave(w, 0, now); } else siegeWave(w, Math.min(999, w.wave + 1), now);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats[seatId] ||= { down: 0, kos: 0, dealt: 0 };
    if (!w.ph) { siegeWave(w, 0, now); return w; }
    if (s.r !== w.r || w.ph !== 1) return w;
    me.down = s.f & FLAG.DOWN ? 1 : 0;
    if (!prev || s.n <= prev.n || me.down) return w;
    for (let i = 0; i < s.h.length; i += 2) {
      const t = s.h[i]; if (!(w.foes[t] > 0)) continue;
      const d = Math.min(w.foes[t], spend(w, seatId, 'd', s.h[i + 1], NET.siegeRate, NET.siegeBurst, now));
      if (d <= 0) continue;
      w.foes[t] -= d; me.dealt = Math.min(NET.maxCount, me.dealt + d);
      if (!w.foes[t]) me.kos = Math.min(1e6, me.kos + 1);
    }
    if (w.foes.every(v => !v)) { w.ph = 2; w.until = now + NET.breakMs; w.cleared = Math.min(1e6, w.cleared + 1); }
    return w;
  },
};

// Runs a referee locally for offline play.
export class LocalHub {
  constructor(rules, seed = 1) { this.rules = rules; this.seat = 1; this.prev = null; this.w = rules.initial(seed); rules.presence(this.w, [{ seatId: 1, online: true }], 0); }
  send(s, now) { this.w = this.rules.reduce(this.w, s, this.prev, { seatId: 1, now }); this.prev = s; }
  tick(now) { return this.rules.tick(this.w, now); }
}

// ---------------------------------------------------------------- saves
// ch/b: continue point. g: one grade digit per chapter (0 uncleared, 1..4). best: best chapter score.
export const blankSave = () => ({ ch: 0, b: 0, g: '0'.repeat(CHAPTERS_N), best: 0, total: 0, wave: 0, wins: 0, memo: {} });
const GRADES = new RegExp(`^[0-4]{${CHAPTERS_N}}$`);
export const validSave = d => exact(d, 'ch', 'b', 'g', 'best', 'total', 'wave', 'wins', 'memo') && validMemo(d.memo) && int(d.ch, 0, CHAPTERS_N - 1) && int(d.b, 0, 31) &&
  typeof d.g === 'string' && GRADES.test(d.g) && int(d.best, 0, NET.maxScore) && int(d.total, 0, NET.maxCount) && int(d.wave, 0, 1000) && int(d.wins, 0, 1e6);

// memo: small facts that let a returning player resume mid-chapter.
// { v: chapter vars, c: facts carried between chapters, s: [stats...], m: { id, b, v, s } solo program in progress }
export const MEMO_MAX = 2400;
const KEY = /^[\w.:-]{1,40}$/;
function plain(v, depth) {
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= 1e12;
  if (typeof v === 'string') return v.length <= 80;
  if (typeof v !== 'object' || depth > 3) return false;
  if (Array.isArray(v)) return v.length <= 32 && v.every(x => plain(x, depth + 1));
  const ks = Object.keys(v);
  return ks.length <= 64 && ks.every(k => KEY.test(k) && k !== '__proto__' && k !== 'constructor' && plain(v[k], depth + 1));
}
export const validMemo = m => m !== null && typeof m === 'object' && !Array.isArray(m) && plain(m, 0) && new TextEncoder().encode(JSON.stringify(m)).length <= MEMO_MAX;
// Copy whatever of `v` a memo may hold.
export function prune(v, depth = 0) {
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= 1e12 ? Math.round(v * 1000) / 1000 : undefined;
  if (typeof v === 'string') return v.length <= 80 ? v : undefined;
  if (typeof v !== 'object' || depth > 3) return undefined;
  if (Array.isArray(v)) return v.slice(0, 32).map(x => prune(x, depth + 1)).filter(x => x !== undefined);
  if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) return undefined;
  const o = {}; let n = 0;
  for (const k of Object.keys(v)) { if (n >= 64) break; if (!KEY.test(k) || k === '__proto__' || k === 'constructor') continue; const x = prune(v[k], depth + 1); if (x !== undefined) { o[k] = x; n++; } }
  return o;
}
