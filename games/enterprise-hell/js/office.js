// The shared office. The hub runs this for live rooms and the browser runs the
// same rules offline with computer coworkers. Plain JSON, every list bounded.

export const O = {
  seats: 6, maxRows: 10, maxOps: 4, maxLog: 14, maxScore: 200000,
  width: 2000, floors: 7, depts: 5, emotes: 8,
  askLifeMs: 90000, askCdMs: 4000, giveRange: 420, nearRange: 320,
  coffeeCdMs: 8000, kudosCdMs: 10000, emoteCdMs: 1200, shipCdMs: 2500, helpCdMs: 700,
  okrBase: 12, okrPer: 8, partyMs: 30000,
  incEveryMs: 75000, incFirstMs: 35000, incLifeMs: 45000, incBase: 6, incPer: 4, incKinds: 4,
  scorePerSec: 400, scoreSlack: 30000,
};
export const OP = { ask: 1, give: 2, coffee: 3, kudos: 4, ship: 5, help: 6, emote: 7, unask: 8, promo: 9 };
export const EV = { ask: 1, give: 2, coffee: 3, kudos: 4, ship: 5, help: 6, emote: 7, party: 8, promo: 9, inc: 10, incDone: 11, incFail: 12 };
// Where shared incidents can break out: [floor, x]
export const INC_SPOTS = [[0, 540], [1, 1250], [2, 540], [3, 540], [4, 540], [5, 540], [1, 620], [4, 1640]];

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const KEYS = ['x', 'f', 'a', 'd', 'r', 'l', 's', 'o'];
const ARG = { 1: 4, 5: 3, 7: O.emotes - 1, 8: 0, 9: 5 };

// x, floor, anim, dept, rank, look, score, ops
export function validState(s) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  if (!int(s.x, 0, O.width) || !int(s.f, 0, O.floors - 1) || !int(s.a, 0, 15) || !int(s.d, 0, O.depts - 1) || !int(s.r, 0, 5) || !int(s.l, 0, 63) || !int(s.s, 0, O.maxScore)) return false;
  if (!Array.isArray(s.o) || s.o.length > O.maxOps) return false;
  let last = 0;
  for (const op of s.o) {
    if (!Array.isArray(op) || op.length !== 3 || !int(op[0], last + 1, 1e9) || !int(op[1], 1, 9) || !int(op[2], 0, ARG[op[1]] ?? 1e9)) return false;
    last = op[0];
  }
  return true;
}

function rand(w) {
  w.q = (w.q + 0x6d2b79f5) >>> 0;
  let t = w.q; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function initial(seed) { return { q: seed >>> 0, t0: 0, live: [], rows: [], log: [], seq: 0, okr: 0, goal: O.okrBase + O.okrPer, parties: 0, party: 0, inc: null, incAt: 0, incN: 0, quarter: 1 }; }
const log = (w, k, by, a = 0, b = 0) => { w.log.push([++w.seq, k, by, a, b]); if (w.log.length > O.maxLog) w.log.shift(); };
const rowOf = (w, id) => w.rows.find(r => r.id === id);
const setGoal = w => { w.goal = O.okrBase + O.okrPer * Math.max(1, w.live.length); };

export function presence(w, seats, now) {
  w.live = seats.filter(s => s.online).map(s => s.seatId).slice(0, O.seats);
  if (!w.t0) { w.t0 = now; w.incAt = now + O.incFirstMs; }
  const held = new Set(seats.map(s => s.seatId));
  w.rows = w.rows.filter(r => held.has(r.id));
  setGoal(w);
}

export function tick(w, now) {
  if (!w.t0) return false;
  let ch = false;
  for (const r of w.rows) if (r.ask >= 0 && now - r.askAt > O.askLifeMs) { r.ask = -1; ch = true; }
  if (w.party && now >= w.party) { w.party = 0; ch = true; }
  if (w.inc) { if (now >= w.inc.end) { log(w, EV.incFail, 0, w.inc.k); w.inc = null; w.incAt = now + O.incEveryMs; ch = true; } }
  else if (now >= w.incAt && w.live.length) {
    const spot = Math.floor(rand(w) * INC_SPOTS.length), k = Math.floor(rand(w) * O.incKinds);
    w.inc = { n: ++w.incN, k, spot, hp: 0, need: O.incBase + O.incPer * w.live.length, end: now + O.incLifeMs, by: [] };
    log(w, EV.inc, 0, k, spot); ch = true;
  }
  return ch;
}

function credit(w, r, n, now) {
  r.c = Math.min(9999, r.c + n);
  if (w.party) return;
  w.okr = Math.min(w.goal, w.okr + n);
  if (w.okr >= w.goal) { w.okr = 0; w.party = now + O.partyMs; w.parties++; w.quarter = (w.quarter % 4) + 1; log(w, EV.party, r.id, w.parties); }
}
const near = (a, b, R) => a.f === b.f && Math.abs(a.x - b.x) <= R;
// Can `giver` answer `asker`'s data request right now?
export const canGive = (giver, asker) => !!giver && !!asker && giver.id !== asker.id && asker.ask >= 0 && (giver.d === asker.ask || near(giver, asker, O.giveRange));

function act(w, r, op, arg, now) {
  const other = () => { const o = rowOf(w, arg); return o && o !== r && w.live.includes(o.id) ? o : null; };
  switch (op) {
    case OP.ask:
      if (now - r.askAt < O.askCdMs && r.ask >= 0) return;
      r.ask = arg; r.askAt = now; log(w, EV.ask, r.id, arg); return;
    case OP.unask: r.ask = -1; return;
    case OP.give: { const o = other(); if (!canGive(r, o)) return; const d = o.ask; o.ask = -1; r.g++; log(w, EV.give, r.id, o.id, d); credit(w, r, 3, now); return; }
    case OP.coffee: { const o = other(); if (!o || now - r.cof < O.coffeeCdMs || !near(r, o, O.nearRange)) return; r.cof = now; log(w, EV.coffee, r.id, o.id); credit(w, r, 1, now); return; }
    case OP.kudos: { const o = other(); if (!o || now - r.kud < O.kudosCdMs) return; r.kud = now; o.k = Math.min(9999, o.k + 1); log(w, EV.kudos, r.id, o.id); credit(w, r, 1, now); return; }
    case OP.ship: if (now - r.shp < O.shipCdMs || arg < 1) return; r.shp = now; log(w, EV.ship, r.id, arg); credit(w, r, 2 + arg * 2, now); return;
    case OP.promo: log(w, EV.promo, r.id, arg); return;
    case OP.emote: if (now - r.emo < O.emoteCdMs) return; r.emo = now; log(w, EV.emote, r.id, arg); return;
    case OP.help: {
      const i = w.inc; if (!i || i.n !== arg || now - r.hlp < O.helpCdMs) return;
      const [f, x] = INC_SPOTS[i.spot]; if (!near(r, { f, x }, O.nearRange)) return;
      r.hlp = now; i.hp++; if (!i.by.includes(r.id) && i.by.length < O.seats) i.by.push(r.id);
      log(w, EV.help, r.id, i.hp);
      if (i.hp >= i.need) { log(w, EV.incDone, r.id, i.k, i.by.length); for (const id of i.by) { const q = rowOf(w, id); if (q) credit(w, q, 3, now); } w.inc = null; w.incAt = now + O.incEveryMs; }
      return;
    }
  }
}

export function reduce(w, s, prev, { seatId, now }) {
  tick(w, now);
  if (!w.live.includes(seatId)) return w;
  let r = rowOf(w, seatId);
  if (!r) {
    if (w.rows.length >= O.maxRows) return w;
    r = { id: seatId, x: s.x, f: s.f, d: s.d, r: s.r, s: 0, at: now, ack: 0, ask: -1, askAt: 0, c: 0, k: 0, g: 0, cof: 0, kud: 0, shp: 0, hlp: 0, emo: 0 };
    w.rows.push(r);
  }
  r.x = s.x; r.f = s.f; r.d = s.d; r.r = s.r;
  r.s = Math.min(s.s, Math.floor(O.scoreSlack + ((now - r.at) / 1000) * O.scorePerSec));
  for (const [n, op, arg] of s.o) { if (n <= r.ack) continue; r.ack = n; act(w, r, op, arg, now); }
  return w;
}
