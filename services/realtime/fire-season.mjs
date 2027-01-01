// Total Fire Ban: neighbouring shires along one shared fire front.
// Each client simulates its own district. The hub owns the seating along the
// valley, the mutual-aid ledger and the joint boundary fires between pairs.

export const VALLEY = {
  max: 4,
  aidGapMs: 8000,
  aidInbox: 12,
  firstFrontMs: 6000,
  frontGapMs: 40000,
  frontLifeMs: 75000,
  frontMinMs: 4000,
  frontNeedSec: 30,
  keepFronts: 6,
  maxScore: 200000,
  medals: 63,
};
const FIRE = 1, CHASE = 4;
const onShift = p => p === FIRE || p === CHASE;
const KEYS = ['g', 'o', 'p', 'd', 'r', 'w', 'h', 'f', 's', 'e', 'm', 'q', 'n', 't', 'k', 'j', 'l', 'c'];

export function validState(s, prev, exact, integer) {
  return exact(s, ...KEYS) &&
    integer(s.g, 0, 1e9) && integer(s.o, 0, VALLEY.max - 1) && integer(s.p, 0, 4) && integer(s.d, 0, 9) &&
    integer(s.r, 0, 3) && integer(s.w, 0, 7) && integer(s.h, 0, 100) && integer(s.f, 0, 999) &&
    integer(s.s, 0, VALLEY.maxScore) &&
    typeof s.e === 'string' && /^[0-3]{12}$/.test(s.e) &&
    typeof s.m === 'string' && /^[0-9a-f]{24}$/.test(s.m) &&
    integer(s.q, 0, 1) && integer(s.n, prev?.n ?? 0, 1e6) && integer(s.t, 0, 1e9) && integer(s.k, 0, 1) &&
    integer(s.j, 0, 1e9) && integer(s.l, 0, 99) && integer(s.c, 0, 300);
}

// Seats sit in slot order along the valley. [west, east] pairs; three or more wrap around.
export function linksFor(seats) {
  const row = seats.filter(s => s.on && s.slot >= 0).sort((a, b) => a.slot - b.slot);
  if (row.length < 2) return [];
  const out = [];
  for (let i = 0; i < row.length - 1; i++) out.push([row[i].id, row[i + 1].id]);
  if (row.length > 2) out.push([row[row.length - 1].id, row[0].id]);
  return out;
}

const seatOf = (w, id) => w.seats.find(s => s.id === id);
const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

function initial(seed) {
  return { seed: seed >>> 0, seats: [], links: [], aid: [], aidN: 0, fronts: [], frontN: 0, due: {}, won: 0 };
}

function relink(w) {
  w.links = linksFor(w.seats);
  const live = new Set(w.links.map(([a, b]) => pairKey(a, b)));
  for (const k of Object.keys(w.due)) if (!live.has(k)) delete w.due[k];
  for (const f of w.fronts) if (f.st === 0 && !live.has(pairKey(f.a, f.b))) f.st = 2;
}

function presence(w, seats) {
  w.seats = w.seats.filter(s => seats.some(q => q.seatId === s.id));
  for (const { seatId, online } of seats) {
    let s = seatOf(w, seatId);
    if (!s) w.seats.push(s = { id: seatId, slot: -1, on: online, p: 0, c: 0, g: -1, gave: 0, got: 0, cool: 0, n: 0 });
    s.on = online;
  }
  relink(w);
}

function closeFront(w, f, st, now) {
  f.st = st;
  w.due[pairKey(f.a, f.b)] = now + VALLEY.frontGapMs;
  if (st === 1) w.won = Math.min(1e6, w.won + 1);
}

function reduce(w, s, prev, { seatId, now }) {
  const me = seatOf(w, seatId);
  if (!me) return w;
  if (me.slot < 0) {
    const free = i => !w.seats.some(o => o.slot === i);
    me.slot = free(s.o) ? s.o : [0, 1, 2, 3].find(free);
    relink(w);
  }
  if (me.g !== s.g) {
    // A fresh summer never inherits the last one's fires.
    if (me.g !== -1) for (const f of w.fronts) if (f.st === 0 && (f.a === seatId || f.b === seatId)) closeFront(w, f, 2, now);
    me.g = s.g;
  }
  me.p = s.p;
  me.c = s.c;

  // The first packet of a seat is a baseline: old counters are never replayed.
  if (!prev) me.n = s.n;
  else if (s.n > me.n) {
    me.n = s.n;
    const to = seatOf(w, s.t);
    if (to && to !== me && to.on && now >= me.cool) {
      me.cool = now + VALLEY.aidGapMs;
      me.gave = Math.min(9999, me.gave + 1);
      to.got = Math.min(9999, to.got + 1);
      w.aid.push({ i: ++w.aidN, from: seatId, fs: me.slot, to: to.id, k: s.k });
      if (w.aid.length > VALLEY.aidInbox) w.aid.shift();
    }
  }

  for (const f of w.fronts) {
    if (f.st !== 0 || (f.a !== seatId && f.b !== seatId)) continue;
    if (!onShift(s.p)) { closeFront(w, f, 2, now); continue; }
    if (s.j !== f.id) continue;
    if (f.a === seatId) f.la = s.l; else f.lb = s.l;
  }
  settle(w, now);
  return w;
}

function settle(w, now) {
  let changed = false;
  for (const f of w.fronts) {
    if (f.st !== 0) continue;
    if (f.la === 0 && f.lb === 0 && now - f.at >= VALLEY.frontMinMs) { closeFront(w, f, 1, now); changed = true; }
    else if (now - f.at >= VALLEY.frontLifeMs) { closeFront(w, f, 2, now); changed = true; }
  }
  return changed;
}

function tick(w, now) {
  let changed = settle(w, now);
  for (const [a, b] of w.links) {
    const A = seatOf(w, a), B = seatOf(w, b), key = pairKey(a, b);
    // One joint fire per shire at a time.
    if (w.fronts.some(f => f.st === 0 && (f.a === a || f.b === a || f.a === b || f.b === b))) continue;
    if (A.p !== FIRE || B.p !== FIRE) {
      if ((!onShift(A.p) || !onShift(B.p)) && w.due[key] !== undefined && w.due[key] - now <= VALLEY.firstFrontMs) delete w.due[key];
      continue;
    }
    if (w.due[key] === undefined) { w.due[key] = now + VALLEY.firstFrontMs; continue; }
    if (now < w.due[key] || A.c < VALLEY.frontNeedSec || B.c < VALLEY.frontNeedSec) continue;
    const id = ++w.frontN;
    // Deterministic spread of start points, kept off the highway in the middle.
    const hsh = Math.imul(id ^ w.seed, 2654435761) >>> 0;
    const y = [14, 22, 30, 38, 76, 82, 88][hsh % 7];
    w.fronts.push({ id, a, b, y, at: now, st: 0, la: -1, lb: -1 });
    while (w.fronts.length > VALLEY.keepFronts) {
      const i = w.fronts.findIndex(f => f.st !== 0);
      if (i < 0) break;
      w.fronts.splice(i, 1);
    }
    changed = true;
  }
  return changed;
}

export function fireSeason(exact, integer) {
  return {
    liveModes: {
      'front-v1': {
        max: VALLEY.max,
        validate: (s, prev) => validState(s, prev, exact, integer),
        shared: { initial, presence, reduce, tick },
      },
    },
    boards: { 'summer-v1': ({ score, stats }) => integer(score, 0, VALLEY.maxScore) && exact(stats) },
    slots: {
      auto: {
        1: d => exact(d, 'best', 'summers', 'wins', 'busts', 'medals') && integer(d.best, 0, VALLEY.maxScore) &&
          integer(d.summers, 0, 1e6) && integer(d.wins, 0, d.summers) && integer(d.busts, 0, 1e7) && integer(d.medals, 0, VALLEY.medals),
      },
    },
  };
}
