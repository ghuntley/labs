// Rules and wire format for live play. The realtime hub runs this same file
// to referee duels and co-op waves; offline co-op runs it in the browser.
// No imports: it is copied into the server package on its own.

export const NET = {
  duelMode: 'duel-v1', coopMode: 'coop-v1', duelSeats: 2, coopSeats: 4,
  hp: 1000,                 // health units for every fighter
  maxHits: 10, logLen: 16,
  // duel
  readyMs: 2500, roundMs: 90000, overMs: 3500, doneMs: 7000, winsNeeded: 2,
  duelPerSec: 160, duelBurst: 450, duelMaxHit: 400,
  // co-op
  maxFoes: 14, breakMs: 4000, wipeMs: 5000, coopPerSec: 2500, coopBurst: 8000,
  sendHz: 10,
};

// ---------- packing ----------
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const V = new Int8Array(128).fill(-1); for (let i = 0; i < 64; i++) V[A.charCodeAt(i)] = i;
const enc = (n, len) => { n = Math.max(0, Math.min(64 ** len - 1, Math.round(n) || 0)); let s = ''; for (let i = 0; i < len; i++) { s = A[n & 63] + s; n = Math.floor(n / 64); } return s; };
const dec = (s, o, len) => { let n = 0; for (let i = 0; i < len; i++) n = n * 64 + V[s.charCodeAt(o + i)]; return n; };
const RANGE = 1300; // metres either side of the origin, in centimetres
const pos = v => enc((Math.max(-RANGE, Math.min(RANGE, v)) + RANGE) * 100, 3);
const unpos = (s, o) => dec(s, o, 3) / 100 - RANGE;
const ang = a => enc((((a / (Math.PI * 2)) % 1) + 1) % 1 * 4096 % 4096, 2);
const unang = (s, o) => { const a = dec(s, o, 2) / 4096 * Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a; };

export const F = { fly: 1, form: 2, boost: 4, aura: 8, invuln: 16, down: 32 };

// [name, chars, encode, decode]
const unit = (max, len) => [len, v => enc(v / max * (64 ** len - 1), len), (s, o) => dec(s, o, len) / (64 ** len - 1) * max];
const int = len => [len, v => enc(v, len), (s, o) => dec(s, o, len)];
const idx = [2, v => enc(v + 1, 2), (s, o) => dec(s, o, 2) - 1];
const P3 = [3, pos, unpos];
const schema = fields => {
  const len = fields.reduce((n, f) => n + f[1][0], 0);
  return {
    len,
    pack(r) { let s = ''; for (const [k, f] of fields) s += f[1](r[k] ?? 0); return s; },
    unpack(s, o = 0) { const r = {}; for (const [k, f] of fields) { r[k] = f[2](s, o); o += f[0]; } return r; },
  };
};
const pitch = [1, v => enc((v / 1.3 + 1) * 31.5, 1), (s, o) => (dec(s, o, 1) / 31.5 - 1) * 1.3];
const yaw = [2, ang, unang];
const serial = [2, v => enc((v | 0) % 4096, 2), (s, o) => dec(s, o, 2)];

/** One player's fighter. `who` is the roster index, `to` a target reference. */
export const POSE = schema([['who', int(1)], ['x', P3], ['y', P3], ['z', P3], ['yaw', yaw], ['st', int(1)], ['mv', idx], ['sn', serial], ['fl', int(1)],
  ['to', int(2)], ['pitch', pitch], ['dur', unit(10, 2)], ['t', unit(10, 2)], ['hp', unit(1, 2)]]);
/** One foe steered by the leading player. */
export const FOE = schema([['id', int(1)], ['x', P3], ['y', P3], ['z', P3], ['yaw', yaw], ['st', int(1)], ['mv', idx], ['sn', serial], ['fl', int(1)],
  ['to', int(2)], ['tk', int(1)], ['tele', unit(3, 1)], ['dur', unit(6, 1)]]);
/** A reported hit. */
export const HIT = schema([['to', int(2)], ['amt', int(2)], ['mv', idx], ['force', int(1)], ['dir', yaw]]);
/** A transient cue. */
export const CUE = schema([['k', int(1)], ['from', int(2)], ['to', int(2)], ['mv', idx], ['amt', int(2)], ['force', int(1)], ['dir', yaw], ['pitch', pitch]]);
export const CUES = { bolt: 0, beam: 1, beamEnd: 2, hurt: 3, react: 4, counter: 5, parry: 6, burst: 7 };

export const packForce = f => Math.min(31, Math.round((f >= 4 ? f - 4 : f) * 10));
export const unpackForce = n => ({ force: (n & 31) / 10 });

const B64 = '[A-Za-z0-9_-]';
const rePose = new RegExp(`^${B64}{${POSE.len}}$`);
const reHits = new RegExp(`^(?:${B64}{${HIT.len}}){0,${NET.maxHits}}$`);
export const FOES_PER_EVENT = Math.floor(220 / FOE.len), CUES_PER_EVENT = Math.floor(220 / CUE.len);
const reFoes = new RegExp(`^(?:${B64}{${FOE.len}}){1,${FOES_PER_EVENT}}$`);
const reCues = new RegExp(`^(?:${B64}{${CUE.len}}){1,${CUES_PER_EVENT}}$`);
const isInt = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (v, keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const SKEYS = ['r', 'b', 'p', 'h'], EKEYS = ['n', 'r', 'k', 'd'];

export const unpackAll = (S, s) => { const out = []; for (let o = 0; o + S.len <= s.length; o += S.len) out.push(S.unpack(s, o)); return out; };

/** r: round the sender believes it is in. b: batch counter, so a repeated batch counts once. */
export function validState(s, prev) {
  return exact(s, SKEYS) && isInt(s.r, 0, 1e9) && isInt(s.b, prev?.b ?? 0, 1e9) && typeof s.p === 'string' && rePose.test(s.p) && typeof s.h === 'string' && reHits.test(s.h);
}
export function validEvent(e, prev) {
  return exact(e, EKEYS) && isInt(e.n, (prev?.n ?? 0) + 1, 1e9) && isInt(e.r, 0, 1e9) && typeof e.d === 'string' &&
    (e.k === 'f' ? reFoes.test(e.d) : e.k === 'c' ? reCues.test(e.d) : false);
}

// ---------- shared bookkeeping ----------
const books = new WeakMap();
const book = w => { let b = books.get(w); if (!b) books.set(w, b = { online: new Set(), budget: {}, seen: {} }); return b; };
function spend(w, id, amt, now, perSec, burst) {
  const b = book(w), u = b.budget[id] ??= { left: burst, t: now };
  u.left = Math.min(burst, u.left + Math.max(0, now - u.t) / 1000 * perSec); u.t = now;
  const got = Math.max(0, Math.min(amt, Math.floor(u.left))); u.left -= got; return got;
}
const here = w => Object.keys(w.seats).filter(id => book(w).online.has(id)).map(Number).sort((a, b) => a - b);
function roster(w, seats) {
  const b = book(w); b.online = new Set(seats.filter(s => s.online).map(s => String(s.seatId)));
  for (const id of Object.keys(w.seats)) if (!seats.some(s => String(s.seatId) === id)) { delete w.seats[id]; delete b.budget[id]; }
}
/** Wire references: 0 nobody, 1..63 foes, 64 and up players. */
export const foeRef = i => i + 1, seatRef = id => 64 + (Number(id) % 4000);

// ---------- duel ----------
function duelRound(w, now) {
  w.round++; w.phase = 'ready'; w.until = now + NET.readyMs; w.winner = 0; w.log = [];
  for (const id in w.seats) { w.seats[id].hp = NET.hp; delete book(w).budget[id]; }
}
function duelReset(w) { w.round++; w.phase = 'wait'; w.until = 0; w.winner = 0; w.log = []; w.pair = []; for (const id in w.seats) { w.seats[id].hp = NET.hp; w.seats[id].wins = 0; } }
function duelStart(w, now) { duelReset(w); w.pair = here(w).slice(0, 2); duelRound(w, now); }
function duelEnd(w, winner, now) {
  w.winner = winner; if (winner && w.seats[winner]) w.seats[winner].wins++;
  const champ = w.pair.find(id => w.seats[id]?.wins >= NET.winsNeeded);
  w.phase = champ ? 'done' : 'over'; w.until = now + (champ ? NET.doneMs : NET.overMs);
  if (champ) { w.winner = champ; w.seats[champ].matches = Math.min(9999, w.seats[champ].matches + 1); }
}

export const duel = {
  initial: seed => ({ kind: 'duel', seed, round: 0, phase: 'wait', until: 0, winner: 0, pair: [], seats: {}, log: [], n: 0 }),
  presence(w, seats, now) {
    roster(w, seats);
    const live = here(w);
    if (w.phase !== 'wait' && !w.pair.every(id => live.includes(id))) duelReset(w);
    if (w.phase === 'wait' && live.length >= 2) duelStart(w, now);
  },
  tick(w, now) {
    if (w.phase === 'wait' || now < w.until) return false;
    if (w.phase === 'ready') { w.phase = 'fight'; w.until = now + NET.roundMs; }
    else if (w.phase === 'fight') { const [a, b] = w.pair, ha = w.seats[a]?.hp ?? 0, hb = w.seats[b]?.hp ?? 0; duelEnd(w, ha === hb ? 0 : ha > hb ? a : b, now); }
    else if (w.phase === 'over') duelRound(w, now);
    else if (here(w).length >= 2) duelStart(w, now); else duelReset(w);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats[seatId] ??= { hp: NET.hp, wins: 0, matches: 0, ack: 0 };
    if (w.phase === 'wait' && here(w).length >= 2) duelStart(w, now);
    if (s.b <= me.ack) return w;
    me.ack = s.b;
    if (s.r !== w.round || w.phase !== 'fight' || !w.pair.includes(seatId) || me.hp <= 0) return w;
    const foe = w.pair.find(id => id !== seatId), them = w.seats[foe];
    for (const h of unpackAll(HIT, s.h)) {
      if (h.to !== seatRef(foe) || them.hp <= 0) continue;
      const amt = spend(w, seatId, Math.min(h.amt, NET.duelMaxHit), now, NET.duelPerSec, NET.duelBurst);
      if (amt <= 0) continue;
      them.hp = Math.max(0, them.hp - amt);
      w.log.push([++w.n, foe, amt, h.mv, h.force, Math.round(h.dir * 100)]);
      if (w.log.length > NET.logLen) w.log.shift();
      if (them.hp === 0) { duelEnd(w, seatId, now); break; }
    }
    return w;
  },
};

// ---------- co-op ----------
/** How many foes a wave fields. Clients choose which ones from the same numbers. */
export const waveSize = (wave, players) => Math.min(NET.maxFoes, 4 + Math.min(wave, 6) + (Math.max(1, players) - 1) * 2);
export const isBossWave = wave => wave % 4 === 3;

function coopWave(w, wave, now) {
  w.round++; w.wave = wave; w.phase = 'fight'; w.until = 0;
  const n = waveSize(wave, here(w).length);
  w.foes = Array(n).fill(NET.hp);
  for (const id in w.seats) w.seats[id].down = 0;
}
function elect(w) { const live = here(w); if (!live.includes(w.lead)) w.lead = live[0] ?? 0; }

export const coop = {
  initial: seed => ({ kind: 'coop', seed, round: 0, wave: 0, phase: 'wait', until: 0, lead: 0, foes: [], seats: {}, cleared: 0 }),
  presence(w, seats) { roster(w, seats); elect(w); },
  tick(w, now) {
    if (w.phase === 'fight') {
      const live = here(w);
      if (live.length && live.every(id => w.seats[id].down)) { w.phase = 'wipe'; w.until = now + NET.wipeMs; return true; }
      return false;
    }
    if (!w.until || now < w.until) return false;
    coopWave(w, w.phase === 'wipe' ? Math.max(0, w.wave - 2) : Math.min(999, w.wave + 1), now);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const me = w.seats[seatId] ??= { ack: 0, down: 0, kos: 0, dealt: 0 };
    elect(w);
    if (w.phase === 'wait') coopWave(w, 0, now);
    const fresh = s.b > me.ack; if (fresh) me.ack = s.b;
    if (s.r !== w.round) return w;
    if (w.phase === 'fight') me.down = POSE.unpack(s.p).fl & F.down ? 1 : 0;
    if (!fresh || w.phase !== 'fight' || me.down) return w;
    for (const h of unpackAll(HIT, s.h)) {
      if (!(w.foes[h.to] > 0)) continue;
      const amt = Math.min(w.foes[h.to], spend(w, seatId, Math.min(h.amt, NET.hp), now, NET.coopPerSec, NET.coopBurst));
      if (amt <= 0) continue;
      w.foes[h.to] -= amt; me.dealt = Math.min(1e9, me.dealt + amt);
      if (w.foes[h.to] === 0) me.kos = Math.min(1e6, me.kos + 1);
    }
    if (w.foes.every(v => v === 0)) { w.phase = 'break'; w.until = now + NET.breakMs; w.cleared = Math.min(1e6, w.cleared + 1); }
    return w;
  },
};

/** Runs a referee in the page for a single player. */
export class LocalHub {
  constructor(rules, seed = 1, now = 0) { this.rules = rules; this.seat = 1; this.w = rules.initial(seed); rules.presence(this.w, [{ seatId: 1, online: true }], now); }
  send(s, now) { this.w = this.rules.reduce(this.w, s, null, { seatId: this.seat, now }); }
  tick(now) { return this.rules.tick(this.w, now); }
}
