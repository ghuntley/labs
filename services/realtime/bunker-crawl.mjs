// Trickle Down: drop-in co-op descent for up to four survivors.
// The hub owns the seed, the floor, every rostered foe's health, opened chests
// and when the lift leaves. Movement and combat are simulated by clients.
// Damage arrives as a share of a foe's health, so mixed-level crews can share a floor.

const SEATS = 4;
const MAX_FOES = 60;
const HP = 1000;                 // health units per foe, whatever its kind
const MAX_BATCH = 24;            // hits carried by one state
const CLEAR = 0.6;               // share of the roster to open the lift
const LIFT_MS = 8000;            // grace for stragglers once someone calls the lift
const MAX_FLOOR = 99;
const BUDGET_PER_SEC = 6000;     // sustained damage units one seat may report
const BUDGET_BURST = 60000;

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (v, ...keys) => v !== null && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const ints = (a, n, lo, hi) => Array.isArray(a) && a.length === n && a.every(v => int(v, lo, hi));
const str = (s, re) => typeof s === 'string' && re.test(s);

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VAL = Object.fromEntries([...ALPHA].map((c, i) => [c, i]));

// Pose: x, z in decimetres; facing 0..255; health %; flags; action counter.
const F_DOWN = 1, F_LIFT = 2;
const LOOK = /^[0-9a-z]{18}$/;
const HITS = new RegExp(`^(?:[A-Za-z0-9_-]{3}){0,${MAX_BATCH}}$`);
const EVENT = /^[A-Za-z0-9_-]{0,200}$/;

function validate(s, prev) {
  if (!exact(s, 'r', 'p', 'l', 'b', 'd', 'c', 'o', 'f', 'n')) return false;
  if (!int(s.r, 0, 1e9) || !int(s.b, prev?.b ?? 0, 1e9) || !int(s.c, 0, 4095)) return false;
  if (!int(s.o, 0, 2 ** 32 - 1) || !int(s.f, 1, MAX_FLOOR) || !int(s.n, 1, MAX_FOES)) return false;
  const p = s.p;
  if (!Array.isArray(p) || p.length !== 6 || !int(p[0], 0, 1100) || !int(p[1], 0, 1100) || !int(p[2], 0, 255) ||
    !int(p[3], 0, 100) || !int(p[4], 0, 15) || !int(p[5], 0, 1023)) return false;
  return str(s.l, LOOK) && str(s.d, HITS);
}

const KINDS = ['m', 's', 'b', 'y', 'e']; // mobs, skill, shared buff, rally, emote
const validateEvent = (e, prev) => exact(e, 'n', 'k', 'r', 'd') && int(e.n, (prev?.n ?? 0) + 1, 1e9) &&
  KINDS.includes(e.k) && int(e.r, 1, 1e9) && str(e.d, EVENT);

const nextSeed = s => (Math.imul(s ^ 0x9e3779b9, 0x85ebca6b) ^ (s >>> 13)) >>> 0;

function open(w, seed, floor, n, now) {
  w.round++; w.seed = seed; w.floor = floor; w.at = now;
  w.hp = Array(n).fill(HP); w.chests = 0; w.open = false; w.liftAt = 0;
  for (const id in w.crew) { w.crew[id].lift = 0; w.crew[id].kills = 0; }
}

function checkOpen(w) {
  if (w.open || !w.hp.length) return;
  if (w.floor % 3 === 0) w.open = w.hp[0] === 0;
  else w.open = w.hp.filter(v => v === 0).length >= w.hp.length * CLEAR;
}

function descend(w, now) {
  open(w, nextSeed(w.seed + w.round), Math.min(MAX_FLOOR, w.floor + 1), 0, now);
}

// Private per-room bookkeeping that clients don't need to see.
const books = new WeakMap();
const book = w => { let b = books.get(w); if (!b) books.set(w, (b = { budget: {}, online: new Set() })); return b; };

const shared = {
  initial: seed => ({ round: 0, seed, floor: 1, at: 0, hp: [], chests: 0, open: false, liftAt: 0, lead: 0, crew: {} }),
  presence(w, seats) {
    const b = book(w);
    b.online = new Set(seats.filter(s => s.online).map(s => String(s.seatId)));
    for (const id of Object.keys(w.crew)) if (!seats.some(s => String(s.seatId) === id)) { delete w.crew[id]; delete b.budget[id]; }
    elect(w);
  },
  tick(w, now) {
    if (!w.liftAt) return false;
    const b = book(w), here = Object.keys(w.crew).filter(id => b.online.has(id));
    if (now < w.liftAt && !(here.length && here.every(id => w.crew[id].lift))) return false;
    descend(w, now);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const b = book(w), id = String(seatId);
    if (s.r === 0) {
      // A newcomer offers the floor they are already on. An empty bunker adopts it.
      const others = Object.keys(w.crew).some(k => k !== id && b.online.has(k));
      const same = w.round && s.o === w.seed && s.f === w.floor;
      if (!same && (!w.round || !others)) open(w, s.o, s.f, s.n, now);
      w.crew[id] = { ack: s.b, lift: 0, kills: w.crew[id]?.kills ?? 0 };
      elect(w);
      return w;
    }
    const me = w.crew[id];
    if (!me || s.r !== w.round) return w;
    if (!w.hp.length && s.f === w.floor && s.o === w.seed) w.hp = Array(s.n).fill(HP);
    if (s.b > me.ack) {
      me.ack = s.b;
      const bud = b.budget[id] ||= { left: BUDGET_BURST, t: now };
      bud.left = Math.min(BUDGET_BURST, bud.left + (now - bud.t) / 1000 * BUDGET_PER_SEC); bud.t = now;
      for (let i = 0; i + 2 < s.d.length; i += 3) {
        const k = VAL[s.d[i]], amt = Math.min(HP, VAL[s.d[i + 1]] * 64 + VAL[s.d[i + 2]], Math.floor(bud.left));
        if (!(w.hp[k] > 0) || amt <= 0) continue;
        bud.left -= amt;
        w.hp[k] = Math.max(0, w.hp[k] - amt);
        if (!w.hp[k]) me.kills++;
      }
      checkOpen(w);
    }
    w.chests |= s.c;
    if (w.open && (s.p[4] & F_LIFT) && !(s.p[4] & F_DOWN)) {
      me.lift = 1;
      if (!w.liftAt) w.liftAt = now + LIFT_MS;
    }
    return w;
  },
};

// The longest-serving connected survivor steers the foes.
function elect(w) {
  const b = book(w);
  const ids = Object.keys(w.crew).filter(id => b.online.has(id)).map(Number);
  w.lead = ids.length ? Math.min(...ids) : 0;
}

const SAVE_KEYS = ['c', 'l', 'a', 't', 'b', 'g', 'i', 'j', 'w', 'p', 'm', 'f', 'k', 's'];
const ITEM = '[0-9a-z]{1,7}(?:\\.[0-9a-z]{1,2}){8}';
const GEAR = new RegExp(`^(?:${ITEM})?(?:\\|(?:${ITEM})?){9}$`);
const BAG = new RegExp(`^(?:${ITEM}(?:\\|${ITEM}){0,23})?$`);
function validSave(d) {
  if (!exact(d, ...SAVE_KEYS)) return false;
  const { c, l, a, t, b, g, i, j, w, p, m, f, k, s } = d;
  return ints(c, 10, -1, 1e7) && int(c[0], 0, 63) && int(c[1], 0, 5) && int(c[2], 0, 63) && int(c[3], -1, 63) && int(c[4], -1, 63) &&
    int(c[5], 1, 50) && int(c[6], 0, 1e6) && int(c[7], 0, 20) && int(c[8], 0, 2) && int(c[9], 0, 63) &&
    str(l, /^[0-9a-z]{12}$/) && ints(a, 5, 0, 400) && ints(b, 4, -1, 1295) &&
    str(t, /^(?:[0-9a-z]{2}[1-5][0-3]){0,80}$/) && str(g, GEAR) && str(i, BAG) &&
    str(j, /^(?:[0-9a-z]\.[0-9a-z]{1,2}(?:,[0-9a-z]\.[0-9a-z]{1,2}){0,31})?$/) &&
    ints(w, 3, 0, 9_999_999) && w[1] <= 99_999 && w[2] <= 9_999 &&
    ints(p, 3, 0, 63) && int(p[1], 1, 10) && ints(m, 4, -1, 4095) && m[0] >= 0 && ints(f, 3, 0, 15) &&
    str(k, /^[0-5]{8}$/) && ints(s, 9, 0, 1e9) && s[0] <= MAX_FLOOR && s[1] <= MAX_FLOOR;
}

export function bunkerCrawlRules() {
  const board = max => ({ score, stats }) => int(score, 1, max) && exact(stats);
  return {
    liveModes: { 'crew-v1': { max: SEATS, validate, validateEvent, shared } },
    boards: { 'haul-v1': board(9_999_999), 'crew-haul-v1': board(9_999_999) },
    slots: { auto: { 1: validSave } },
  };
}
