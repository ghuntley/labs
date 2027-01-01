// The shared stretch of line. Up to four posts sit side by side; the same
// reducer runs on the hub for live play and in the browser for the
// computer-held posts on either flank. No imports: the hub loads this file alone.

export const F = {
  seats: 4,
  kinds: ['flare', 'shot', 'giveRounds', 'giveDressing', 'cover', 'word', 'gaswarn', 'seek', 'heard', 'need', 'fell', 'thanks', 'held', 'dawn'],
  // Minimum gap per sender and kind, in ms.
  gap: { flare: 1500, shot: 400, giveRounds: 12000, giveDressing: 12000, cover: 4000, word: 15000, gaswarn: 20000, seek: 15000, heard: 8000, need: 20000, fell: 5000, thanks: 4000, held: 3000, dawn: 5000 },
  log: 16,
  maxBatch: 4,
  gasFirstMs: 90000, gasEveryMs: 200000, gasTravelMs: 14000,
  raidFirstMs: 100000, raidEveryMs: 130000, raidLifeMs: 70000,
};
export const K = Object.fromEntries(F.kinds.map((k, i) => [k, i]));
const BROADCAST = new Set([K.flare, K.shot, K.gaswarn, K.fell, K.held, K.dawn]);
export const STATUS = { holding: 0, pressed: 1, gas: 2, out: 3, over: 4, dawn: 5 };

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const KEYS = ['g', 'c', 'm', 's', 'n', 'q'];

// g: watch generation, c: minute of the watch, m: morale, s: status,
// n: running count of signals, q: the latest few as [kind, targetSeat, arg].
export function validState(s, prev) {
  if (!exact(s, KEYS) || !int(s.g, 0, 1e6) || !int(s.c, 0, 240) || !int(s.m, 0, 100) || !int(s.s, 0, 5) || !int(s.n, prev?.n ?? 0, 1e7)) return false;
  if (!Array.isArray(s.q) || s.q.length > F.maxBatch || s.q.length > s.n) return false;
  return s.q.every(e => Array.isArray(e) && e.length === 3 && int(e[0], 0, F.kinds.length - 1) && int(e[1], -8, 1e9) && int(e[2], 0, 1e6));
}

function mix(a) { let x = Math.imul((a ^ 0x9e3779b9) >>> 0, 0x85ebca6b) >>> 0; x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35) >>> 0; return (x ^ (x >>> 16)) >>> 0; }

export function initial(seed) {
  return { seed: seed >>> 0, wind: (seed & 1) ? 1 : -1, posts: [], log: [], n: 0, gas: null, gasAt: 0, gasN: 0, raid: null, raidAt: 0, raidN: 0, cool: {} };
}
const find = (w, id) => w.posts.find(p => p.id === id);
const active = p => p.on && p.seen && p.s !== STATUS.over && p.s !== STATUS.dawn;

export function presence(w, seats, now) {
  w.posts = w.posts.filter(p => seats.some(s => s.seatId === p.id));
  for (const k of Object.keys(w.cool)) if (!w.posts.some(p => k.startsWith(p.id + ':'))) delete w.cool[k];
  for (const { seatId, online } of seats) {
    let p = find(w, seatId);
    if (!p) {
      let slot = 0; while (w.posts.some(o => o.slot === slot)) slot++;
      w.posts.push(p = { id: seatId, slot, on: online, seen: false, g: 0, c: 0, m: 50, s: 0, n: 0 });
    }
    p.on = online;
  }
  if (!w.gasAt) { w.gasAt = now + F.gasFirstMs; w.raidAt = now + F.raidFirstMs; }
}

// Left and right neighbours of a seat: the nearest occupied posts either side.
export function flanks(w, id) {
  const me = find(w, id);
  if (!me) return { left: null, right: null };
  const row = w.posts.filter(p => p.on && p.id !== id).sort((a, b) => a.slot - b.slot);
  let left = row.filter(p => p.slot < me.slot).pop() ?? null, right = row.find(p => p.slot > me.slot) ?? null;
  return { left, right };
}
const adjacent = (w, a, b) => { const f = flanks(w, a); return f.left?.id === b || f.right?.id === b; };

function push(w, from, to, k, a, now) {
  w.log.push({ i: ++w.n, f: from, t: to, k, a, at: now });
  if (w.log.length > F.log) w.log.shift();
}

export function reduce(w, s, prev, { seatId, now }) {
  const me = find(w, seatId);
  if (!me) return w;
  const fresh = !prev || !me.seen;
  if (me.seen && s.g !== me.g && w.raid && (w.raid.a === seatId || w.raid.b === seatId) && !w.raid.st) w.raid.st = 3;
  Object.assign(me, { seen: true, g: s.g, c: s.c, m: s.m, s: s.s });
  const count = fresh ? 0 : Math.min(s.q.length, s.n - me.n);
  me.n = Math.max(me.n, s.n);
  for (let i = s.q.length - count; i < s.q.length; i++) {
    const [k, to, a] = s.q[i];
    const key = seatId + ':' + k;
    if (now < (w.cool[key] ?? 0)) continue;
    if (BROADCAST.has(k)) {
      w.cool[key] = now + F.gap[F.kinds[k]];
      if (k === K.gaswarn && w.gas && now < w.gas.until) w.gas.warned = w.gas.warned || seatId;
      if (k === K.held) {
        const r = w.raid;
        if (!r || r.st || r.id !== a || (r.a !== seatId && r.b !== seatId)) continue;
        if (r.a === seatId) r.ha = 1; else r.hb = 1;
        if (r.ha && r.hb) r.st = 1;
      }
      const f = flanks(w, seatId);
      for (const o of [f.left, f.right]) if (o) push(w, seatId, o.id, k, a, now);
    } else {
      const o = find(w, to);
      if (!o || o === me || !o.on || !adjacent(w, seatId, to)) continue;
      w.cool[key] = now + F.gap[F.kinds[k]];
      push(w, seatId, to, k, a, now);
    }
  }
  return w;
}

export function tick(w, now) {
  let changed = false;
  const live = w.posts.filter(active).sort((a, b) => a.slot - b.slot);
  if (w.gas && now > w.gas.until) { w.gas = null; changed = true; }
  if (w.raid && !w.raid.st && (now - w.raid.at > F.raidLifeMs || !find(w, w.raid.a) || !find(w, w.raid.b))) { w.raid.st = 2; changed = true; }
  if (live.length < 2) {
    // Hold the clocks while a post is alone on the line.
    if (w.gasAt < now + 20000) w.gasAt = now + 20000;
    if (w.raidAt < now + 15000) w.raidAt = now + 15000;
    return changed;
  }
  if (now >= w.gasAt && !w.gas) {
    const order = live.map(p => p.id);
    if (w.wind < 0) order.reverse();
    w.gas = { id: ++w.gasN, at: now, order, step: F.gasTravelMs, until: now + F.gasTravelMs * order.length + 40000, warned: 0 };
    w.gasAt = now + F.gasEveryMs + mix(w.seed + w.gasN) % 40000;
    changed = true;
  }
  if (now >= w.raidAt && (!w.raid || w.raid.st)) {
    const i = mix(w.seed ^ (w.raidN * 7919)) % (live.length - 1);
    w.raid = { id: ++w.raidN, a: live[i].id, b: live[i + 1].id, at: now, ha: 0, hb: 0, st: 0 };
    w.raidAt = now + F.raidEveryMs + mix(w.seed + w.raidN * 31) % 30000;
    changed = true;
  }
  return changed;
}
