// The Children of Men: two live worlds for up to five.
// company-v1: each player follows their own story; the hub keeps the shared
// resolve, rate-limits help and raises patrol sweeps the company answers together.
// leaflets-v1: a co-operative night round. The hub owns the doors, the clock and the alarm,
// and sends two of the Five Fishes along with anyone who comes alone.
// Keep these numbers in step with games/children-of-men/js/net.js.

export const SEATS = 5;
export const MAX_SCENE = 255;
export const LIM = 99_999; // decimetres
export const GOAL = 30;
export const GRACE_MS = 20_000;
export const AID_MS = 10_000;
export const SWEEP_EVERY_MS = 90_000;
export const SWEEP_MS = 12_000;
export const ROUND_MS = 120_000;
export const REST_MS = 10_000;
export const STRIKES = 3;
export const DOORS = 20;
export const ALLY_MS = 22_000, ALLY_MAX = 4; // allies help, but never win a round alone
const MAX_COUNT = 1_000_000;

// Door positions in decimetres along St John Street.
export const door = i => [i % 2 ? 63 : -63, Math.floor(i / 2) * 105 - (i % 2 ? 838 : 862)];
export const quota = n => Math.min(DOORS, 8 + 4 * (Math.max(1, n) - 1));

export function childrenOfMen(exact, integer) {
  const count = (s, prev, key) => integer(s[key], prev ? prev[key] : 0, MAX_COUNT);
  const bump = (v, n = 1) => Math.min(MAX_COUNT, v + n);
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const pose = s => integer(s.x, -LIM, LIM) && integer(s.y, -LIM, LIM) && integer(s.z, -LIM, LIM) && integer(s.r, 0, 628) && integer(s.a, 0, 7);
  const seat = (w, seats, make) => {
    w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
    for (const { seatId, online } of seats) {
      const p = w.seats.find(q => q.seatId === seatId);
      if (p) p.on = online; else if (w.seats.length < SEATS) w.seats.push({ seatId, on: online, ...make() });
    }
  };

  // ------------------------------------------------------------ company
  // s scene, i step, m items done in that step, x y z r a pose, d deeds, c chapters, k help given, o sweep answered
  const validate = (s, prev) => exact(s, 's', 'i', 'm', 'x', 'y', 'z', 'r', 'a', 'd', 'c', 'k', 'o') && pose(s) &&
    integer(s.s, 0, MAX_SCENE) && integer(s.i, 0, 255) && integer(s.m, 0, 65535) &&
    count(s, prev, 'd') && count(s, prev, 'c') && count(s, prev, 'k') && integer(s.o, 0, MAX_COUNT);
  function credit(w, n, now) {
    if (w.until > now) return;
    w.resolve = Math.min(GOAL, w.resolve + n);
    if (w.resolve >= GOAL) { w.graces = bump(w.graces); w.until = now + GRACE_MS; }
  }
  function settle(w, now, held) {
    w.sweep = { n: w.sweep.n, live: false, end: 0, need: 0, by: [], held };
    if (held) { w.held = bump(w.held); credit(w, 8, now); }
    w.next = now + SWEEP_EVERY_MS;
  }
  const company = {
    initial: () => ({ seats: [], resolve: 0, graces: 0, until: 0, aids: 0, aidBy: 0, cleared: 0, held: 0, next: 0, sweep: { n: 0, live: false, end: 0, need: 0, by: [], held: false } }),
    presence: guard((w, seats, now) => { seat(w, seats, () => ({ aid: 0 })); if (!w.next) w.next = now + SWEEP_EVERY_MS / 2; }, () => undefined),
    tick: guard((w, now) => {
      let changed = false;
      if (w.until && now >= w.until) { w.until = 0; w.resolve = 0; changed = true; }
      if (w.sweep.live && now >= w.sweep.end) { settle(w, now, w.sweep.by.length >= w.sweep.need); changed = true; }
      else if (!w.sweep.live && w.next && now >= w.next) {
        const n = w.seats.filter(p => p.on).length;
        if (n >= 2) { w.sweep = { n: bump(w.sweep.n), live: true, end: now + SWEEP_MS, need: Math.ceil(n / 2), by: [], held: false }; changed = true; }
        else w.next = now + SWEEP_EVERY_MS / 3;
      }
      return changed;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      if (prev && me) { // the first sample from a seat is only a baseline
        if (s.d > prev.d) credit(w, Math.min(3, s.d - prev.d), now);
        if (s.c > prev.c) { w.cleared = bump(w.cleared); credit(w, 8, now); }
        if (s.k > prev.k && now >= me.aid) { me.aid = now + AID_MS; w.aids = bump(w.aids); w.aidBy = seatId; credit(w, 2, now); }
      }
      if (me && w.sweep.live && s.o === w.sweep.n && !w.sweep.by.includes(seatId) && w.sweep.by.length < SEATS) {
        w.sweep.by.push(seatId);
        if (w.sweep.by.length >= w.sweep.need) settle(w, now, true);
      }
      return w;
    }, w => w),
  };

  // ------------------------------------------------------------ leaflets
  // n round, m doors this player has posted, k times caught, l lures thrown at (lx, lz)
  const validateRun = (s, prev) => exact(s, 'n', 'm', 'x', 'y', 'z', 'r', 'a', 'k', 'l', 'u', 'v') && pose(s) &&
    integer(s.n, 0, MAX_COUNT) && integer(s.m, 0, 2 ** DOORS - 1) && count(s, prev, 'k') && count(s, prev, 'l') && integer(s.u, -LIM, LIM) && integer(s.v, -LIM, LIM);
  const alone = w => w.seats.filter(p => p.on).length === 1;
  // Each ally works up one side of the street, a little ahead of the player.
  function errand(w, a, i, now, wait) {
    const taken = w.allies.map(o => o.door), from = a.door < 0 ? 4 + i : a.door + 2 * (1 + (w.seed + w.n + a.n) % 2);
    let pick = -1;
    for (let k = 0; k < DOORS && pick < 0; k++) {
      const j = (from + 2 * k + (k >= DOORS / 2 ? 1 : 0)) % DOORS;
      if (!(w.doors & (1 << j)) && !taken.includes(j)) pick = j;
    }
    a.door = pick; a.at = now + wait;
  }
  function muster(w, now) {
    if (!w.live || !alone(w)) { w.allies = []; return; }
    if (w.allies.length) return;
    w.allies = [{ door: -1, at: 0, n: 0 }, { door: -1, at: 0, n: 1 }];
    w.allies.forEach((a, i) => errand(w, a, i, now, ALLY_MS * (0.7 + 0.5 * i)));
  }
  function open(w, now) {
    w.n = bump(w.n); w.live = true; w.start = now; w.end = now + ROUND_MS; w.doors = 0; w.got = 0; w.strikes = 0; w.won = false; w.lure = null;
    w.need = quota(w.seats.filter(p => p.on).length);
    for (const p of w.seats) p.got = 0;
    w.helped = 0; w.allies = []; muster(w, now);
  }
  function close(w, now, won) {
    w.live = false; w.won = won; w.end = now + REST_MS; w.lure = null;
    if (won) { w.wins = bump(w.wins); w.level = Math.min(5, w.level + 1); } else w.level = Math.max(0, w.level - 1);
  }
  const run = {
    initial: seed => ({ seats: [], seed: (seed >>> 0) % 100000, n: 0, live: false, start: 0, end: 0, doors: 0, got: 0, need: 8, strikes: 0, won: false, wins: 0, level: 0, total: 0, lure: null, by: 0, allies: [], helped: 0 }),
    presence: guard((w, seats, now) => {
      seat(w, seats, () => ({ got: 0, caught: 0, lure: 0 }));
      if (!w.n) open(w, now);
      else if (w.live) { w.need = Math.max(w.need, quota(w.seats.filter(p => p.on).length)); muster(w, now); }
    }, () => undefined),
    tick: guard((w, now) => {
      if (w.live && now < w.end && w.helped < ALLY_MAX) {
        let changed = false;
        w.allies.forEach((a, i) => {
          if (a.door < 0) return;
          if (w.doors & (1 << a.door)) { errand(w, a, i, now, Math.max(8000, a.at - now)); changed = true; return; }
          if (now < a.at || w.helped >= ALLY_MAX || w.got + 1 >= w.need) return;
          w.doors |= 1 << a.door; w.got++; w.helped++; w.total = bump(w.total); w.by = 0; a.n++;
          errand(w, a, i, now, ALLY_MS); changed = true;
        });
        return changed;
      }
      if (!w.n || now < w.end) return false;
      if (w.live) close(w, now, false); else open(w, now);
      return true;
    }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      if (!me || !w.live || s.n !== w.n) return w;
      const fresh = s.m & ~w.doors;
      if (fresh) for (let i = 0; i < DOORS; i++) {
        if (!(fresh & (1 << i))) continue;
        const [x, z] = door(i);
        if (Math.hypot(s.x - x, s.z - z) > 80) continue; // must be standing at the door
        w.doors |= 1 << i; w.got++; me.got++; w.total = bump(w.total); w.by = seatId;
        if (w.got >= w.need) { close(w, now, true); return w; }
        break;
      }
      if (prev && s.k > prev.k && now >= me.caught) {
        me.caught = now + 5000; w.strikes++; w.by = seatId;
        if (w.strikes >= STRIKES) { close(w, now, false); return w; }
      }
      if (prev && s.l > prev.l && now >= me.lure && Math.hypot(s.u - s.x, s.v - s.z) < 200) { me.lure = now + 6000; w.lure = { x: s.u, z: s.v, at: now, by: seatId }; }
      return w;
    }, w => w),
  };

  const fields = { at: 255, step: 255, best: 20_000, total: 10_000_000, lore: 100_000, run: 20_000 };
  return {
    liveModes: {
      'company-v1': { max: SEATS, validate, shared: company,
        // 0 wave, 1 mark a spot
        validateEvent: (e, prev) => exact(e, 'n', 'k', 'x', 'z') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 1) && integer(e.x, -LIM, LIM) && integer(e.z, -LIM, LIM) },
      'leaflets-v1': { max: SEATS, validate: validateRun, shared: run },
    },
    boards: {
      'company-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats),
      'leaflets-v1': ({ score, stats }) => integer(score, 0, 20_000) && exact(stats),
    },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done') &&
      Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 2 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) } },
  };
}
