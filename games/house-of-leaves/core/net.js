// Wire format and shared ledger for a live expedition. Runs in the browser and on the hub.
// Players in the same scene share objectives and damage. Everyone in the room
// feeds one beacon, wherever they are in the book.

export const MODE = 'expedition-v1';
export const BOARD = 'expedition-v1';
export const LIM = { seats: 4, scenes: 400, coord: 6000, ops: 6, obj: 199, foe: 999, dmg: 400, step: 31, ledgers: 4, foes: 48, beacon: 60, chapters: 48, perks: 16 };
export const OP = { OBJ: 1, STEP: 2, HIT: 3, FEED: 4, REVIVE: 5 };
export const EV = { FLASH: 1, CALL: 2, FLARE: 3, PING: 4 };
export const STATES = ['move', 'strike', 'dodge', 'flash', 'call', 'throw', 'hurt', 'use', 'down', 'getup', 'aim'];

const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const obj = (o, n) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === n;

export function validOp(c) {
  if (!Array.isArray(c)) return false;
  switch (c[0]) {
    case OP.OBJ: return c.length === 2 && int(c[1], 0, LIM.obj);
    case OP.STEP: return c.length === 2 && int(c[1], 0, LIM.step);
    case OP.HIT: return c.length === 3 && int(c[1], 0, LIM.foe) && int(c[2], 1, LIM.dmg);
    case OP.FEED: return c.length === 2 && int(c[1], 1, 10);
    case OP.REVIVE: return c.length === 2 && int(c[1], 0, 1e9);
    default: return false;
  }
}
// s: scene id. p: [x, z (decimetres), yaw (centiradians), state, act, hp%, body, speed]
// n: running count of ops. q: the latest ops.
export function validState(s, prev) {
  if (!obj(s, 4) || !Array.isArray(s.p) || s.p.length !== 8 || !Array.isArray(s.q) || s.q.length > LIM.ops) return false;
  const p = s.p, last = prev ? prev.n : 0;
  return int(s.s, 0, LIM.scenes) && int(p[0], -LIM.coord, LIM.coord) && int(p[1], -LIM.coord, LIM.coord) && int(p[2], -700, 700) && int(p[3], 0, STATES.length - 1) &&
    int(p[4], 0, 9) && int(p[5], 0, 100) && int(p[6], 0, 99) && int(p[7], 0, 300) && int(s.n, Math.max(last, s.q.length), last + s.q.length) && s.q.every(validOp);
}
export const validEvent = (e, prev) => obj(e, 5) && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.k, 1, 4) && int(e.s, 0, LIM.scenes) && int(e.x, -LIM.coord, LIM.coord) && int(e.z, -LIM.coord, LIM.coord);

const hidden = new WeakMap();
// w.b beacon charge, w.g times the beacon has filled, w.l per-scene ledgers, w.r revives [seat, count]
export function initial() {
  const w = { b: 0, g: 0, l: [], r: [] };
  hidden.set(w, { at: new Map(), budget: new Map() });
  return w;
}
function prune(w, h) {
  const live = new Set(h.at.values());
  w.l = w.l.filter(l => live.has(l.s));
  w.r = w.r.filter(r => h.at.has(r[0]));
}
export function presence(w, seats) {
  const h = hidden.get(w); if (!h) return;
  for (const id of [...h.at.keys()]) if (!seats.some(s => s.seatId === id)) { h.at.delete(id); h.budget.delete(id); }
  prune(w, h);
}
function ledger(w, s) {
  let l = w.l.find(l => l.s === s);
  if (!l) { l = { s, k: -1, o: [], d: [] }; w.l.push(l); if (w.l.length > LIM.ledgers) w.l.shift(); }
  return l;
}
export function reduce(w, s, prev, { seatId, now = 0 }) {
  const h = hidden.get(w); if (!h) return w;
  if (h.at.get(seatId) !== s.s) { h.at.set(seatId, s.s); prune(w, h); }
  const fresh = Math.min(s.q.length, s.n - (prev ? prev.n : 0));
  if (fresh <= 0) return w;
  // a token bucket bounds how fast one seat can feed the beacon
  let bud = h.budget.get(seatId); if (!bud) h.budget.set(seatId, bud = { v: 20, t: now });
  bud.v = Math.min(20, bud.v + Math.max(0, now - bud.t) / 500); bud.t = now;
  const l = ledger(w, s.s);
  for (const c of s.q.slice(s.q.length - fresh)) {
    if (c[0] === OP.OBJ) { if (!l.o.includes(c[1]) && l.o.length < 120) l.o.push(c[1]); }
    else if (c[0] === OP.STEP) l.k = Math.max(l.k, c[1]);
    else if (c[0] === OP.HIT) {
      // damage is kept per attacker so nobody is charged twice for their own blows
      let e = l.d.find(e => e[0] === c[1] && e[1] === seatId);
      if (!e) { e = [c[1], seatId, 0]; l.d.push(e); if (l.d.length > LIM.foes) l.d.shift(); }
      e[2] = Math.min(99999, e[2] + c[2]);
    } else if (c[0] === OP.FEED) {
      const v = Math.min(c[1], Math.floor(bud.v)); bud.v -= v; w.b += v;
      if (w.b >= LIM.beacon) { w.b = 0; w.g = (w.g + 1) % 1e6; }
    } else if (c[0] === OP.REVIVE && c[1] !== seatId && h.at.get(c[1]) === s.s) {
      const r = w.r.find(r => r[0] === c[1]); if (r) r[1] = (r[1] + 1) % 1e6; else w.r.push([c[1], 1]);
    }
  }
  return w;
}

// ---- checkpoint: where you are, which chapters are finished, pages found, perks taken.
// mid keeps the place inside the bookmarked scene, or is empty:
// [step, objectives done (bitmask), x, z (decimetres), hp%, flares, score, kills, deaths, seconds, flags]
export const blankSave = () => ({ at: 0, sc: 0, done: '', pages: '', perks: '', best: 0, kills: 0, runs: 0, mid: [] });
export const MID = [[0, LIM.step], [0, 65535], [-LIM.coord, LIM.coord], [-LIM.coord, LIM.coord], [0, 100], [0, 20], [0, 9_999_999], [0, 99999], [0, 9999], [0, 999999], [0, 7]];
const SAVE_KEYS = Object.keys(blankSave());
export function validSave(d) {
  return obj(d, SAVE_KEYS.length) && SAVE_KEYS.every(k => Object.hasOwn(d, k)) && int(d.at, 0, LIM.chapters - 1) && int(d.sc, 0, 7) &&
    typeof d.done === 'string' && /^[0-3]{0,48}$/.test(d.done) && typeof d.pages === 'string' && /^[0-9a-f]{0,480}$/.test(d.pages) &&
    typeof d.perks === 'string' && /^[0-5]{0,16}$/.test(d.perks) && int(d.best, 0, 9_999_999) && int(d.kills, 0, 1e8) && int(d.runs, 0, 1e7) &&
    Array.isArray(d.mid) && (d.mid.length === 0 || (d.mid.length === MID.length && d.mid.every((v, i) => int(v, MID[i][0], MID[i][1]))));
}
