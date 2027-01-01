// The shared state of one pit: coal in the faces, loose lumps on the floor,
// and the crew's wagon. The hub runs this for live crews; the browser runs
// the same code when you work alone. No clocks or randomness but the seed.
import { SHAPES, BY_SIZE, encode, decode, validCode, lumpKg, lumpValue, lumpWork, halves, clean, rng, hash } from './coal.js';
import { SLOTS, STATIONS, BOUNDS } from './mine.js';

export const PIT = {
  maxSeats: 8,
  maxOps: 3,
  maxHit: 60,
  hitGapMs: 280, // sustained striking faster than this earns nothing
  hitBurst: 4,
  reachCm: 520,
  scaleReachCm: 600,
  claimMs: 45000,
  spillClaimMs: 90000,
  regrowMs: 60000,
  maxDrops: 36,
  dropLifeMs: 600000,
  shareRatio: 0.5,
  wagonKg: [80, 200, 360, 560, 800],
  wagonStepKg: 300,
  wagonBonus: 25,
  maxOp: 9999999,
  opGapMs: 150, // handling and weighing are paced too
  opBurst: 12,
  maxShare: 9999999,
};

export const OP = { hit: 1, take: 2, drop: 3, weigh: 4, split: 5, knap: 6, give: 7 };

// What each district yields: [grade, weight] and size mix.
const SEAMS = {
  1: { grades: [[0, 12], [1, 1]], sizes: [5, 6, 1], dirt: 0.12 },
  2: { grades: [[1, 10], [3, 1.5]], sizes: [3, 6, 3], dirt: 0.3 },
  5: { grades: [[2, 9], [1, 2], [5, 0.5]], sizes: [4, 6, 2], dirt: 0.1 }, // cannel drift
  3: { grades: [[3, 8], [4, 3], [5, 0.6]], sizes: [3, 6, 3], dirt: 0.25 },
  4: { grades: [[4, 9], [3, 2], [5, 1]], sizes: [2, 5, 5], dirt: 0.15 },
};
const weighted = (r, list) => {
  let t = r() * list.reduce((s, e) => s + e[1], 0);
  for (const [v, w] of list) if ((t -= w) < 0) return v;
  return list[0][0];
};
// Lumps in the face must fit their berth.
const fits = (id) => SHAPES[id].w <= 4 && SHAPES[id].h <= 4;

export function seamLump(seed, slot, gen) {
  const s = SLOTS[slot];
  const r = rng(hash(seed, slot, gen, 77));
  // The first face always opens with honest, modest lumps.
  if (s.face === 0 && gen === 0) return encode({ shape: [4, 0, 5][s.i], grade: 0, v: s.i * 3 + 1 });
  const seam = SEAMS[s.face === 5 ? 5 : s.district];
  const grade = weighted(r, seam.grades);
  let size = weighted(r, seam.sizes.map((w, i) => [i, w]));
  if (grade === 5) size = 0;
  const pool = BY_SIZE[size].filter(fits);
  const shape = pool[Math.floor(r() * pool.length)];
  const dirt = grade !== 5 && r() < seam.dirt ? 1 : 0;
  const fossil = grade !== 5 && r() < 0.05 ? 1 : 0;
  return encode({ shape, grade, dirt, fossil, v: Math.floor(r() * 16) });
}
export const slotWork = (slot, code) => Math.round(lumpWork(code) * (SLOTS[slot].face === 0 ? 0.75 : 1));

export function wagonGoal(n) {
  const g = PIT.wagonKg;
  return n < g.length ? g[n] : g[g.length - 1] + (n - g.length + 1) * PIT.wagonStepKg;
}
// Crew works unlocked by wagons filled: 1 duckboards, 2 lamps on the brow, 3 haulage rope.
export const WORKS = [
  { name: 'Duckboards', text: 'Duckboards laid through the Wet Level.' },
  { name: 'Brow lamps', text: 'Lamps strung down the Long Brow. Easier going in the light.' },
  { name: 'Haulage rope', text: 'A haulage rope now runs up the Ladder. Take hold and ride it.' },
];

export function initial(seed = 1) {
  return {
    seed: seed >>> 0,
    // [code, work left, generation, regrowAt, [[seat, work], ...]]
    slots: SLOTS.map((s) => {
      const c = seamLump(seed, s.id, 0);
      return [c, slotWork(s.id, c), 0, 0, []];
    }),
    drops: [], // [id, code, xcm, zcm, owner, claimUntil, bornAt]
    next: 1,
    kg: 0, // crew total, in tenths of a kg
    wagons: 0,
    seats: [], // {id, on, coat, kg, share, got:[[n, code]], helped}
    broke: [], // recent [slot, owner, seq]
    seq: 0,
  };
}

export function presence(w, seats, now) {
  w.seats = w.seats.filter((p) => seats.some((s) => s.seatId === p.id));
  for (const { seatId, online } of seats) {
    let p = w.seats.find((q) => q.id === seatId);
    if (!p) {
      let coat = 0;
      while (w.seats.some((q) => q.coat === coat)) coat++;
      w.seats.push((p = { id: seatId, on: true, coat, kg: 0, share: 0, got: [], cut: 0, tok: PIT.hitBurst, at: now || 0, ops: PIT.opBurst, oat: now || 0 }));
    }
    p.on = !!online;
  }
  // Coal left behind by a departed miner is anyone's.
  for (const d of w.drops) if (d[4] && !w.seats.some((p) => p.id === d[4])) { d[4] = 0; d[5] = 0; }
}

const near = (s, x, z, reach) => Math.hypot(s.x - x * 100, s.z - z * 100) <= reach;

function addDrop(w, code, x, z, owner, claim, now) {
  if (w.drops.length >= PIT.maxDrops) {
    let i = w.drops.findIndex((d) => !d[4] || d[5] < now);
    if (i < 0) i = 0;
    w.drops.splice(i, 1);
  }
  const cx = Math.round(Math.min(BOUNDS.x1, Math.max(BOUNDS.x0, x)) * 100);
  const cz = Math.round(Math.min(BOUNDS.z1, Math.max(BOUNDS.z0, z)) * 100);
  const d = [w.next++, code, cx, cz, owner, owner ? now + claim : 0, now];
  w.drops.push(d);
  return d;
}
const credit = (m, n) => { m.share = Math.min(PIT.maxShare, m.share + n); };
export const claimable = (d, seat, now) => !d[4] || d[4] === seat || now >= d[5];

// Scatter offsets keep spilled lumps apart without any physics on the hub.
const SCATTER = [[0, 0], [0.45, 0.2], [-0.4, 0.3], [0.1, -0.45], [-0.3, -0.35], [0.5, -0.2]];

export function validOp(q) {
  if (!Array.isArray(q) || q.length !== 3) return false;
  const [op, a, b] = q;
  if (!Number.isSafeInteger(op) || !Number.isSafeInteger(a) || !Number.isSafeInteger(b)) return false;
  switch (op) {
    case OP.hit: return a >= 0 && a < SLOTS.length && b >= 1 && b <= PIT.maxHit;
    case OP.take: case OP.split: case OP.knap: return a >= 1 && a <= PIT.maxOp && b === 0;
    case OP.drop: case OP.give: return validCode(a) && b >= 0 && b < 4096;
    case OP.weigh: return validCode(a) && b === 0;
    default: return false;
  }
}
// Drop offsets travel as two 6-bit signed steps of 10 cm.
export const packOffset = (dx, dz) => {
  const q = (v) => Math.max(-32, Math.min(31, Math.round(v * 10))) + 32;
  return q(dx) * 64 + q(dz);
};
const unpack = (b) => [((b >> 6) - 32) / 10, ((b & 63) - 32) / 10];

// Apply one op. `s` is the sender's pose in cm. Returns true if anything changed.
export function act(w, seat, n, q, s, now) {
  const p = w.seats.find((m) => m.id === seat);
  if (!p) return false;
  const [op, a, b] = q;
  if (op !== OP.hit) {
    p.ops = Math.min(PIT.opBurst, p.ops + Math.max(0, now - p.oat) / PIT.opGapMs);
    p.oat = now;
    if (p.ops < 1) return false;
    p.ops = Math.round((p.ops - 1) * 100) / 100;
  }
  if (op === OP.hit) {
    const sl = w.slots[a], at = SLOTS[a];
    if (sl[1] <= 0 || !near(s, at.x, at.z, PIT.reachCm)) return false;
    p.tok = Math.min(PIT.hitBurst, p.tok + Math.max(0, now - p.at) / PIT.hitGapMs);
    p.at = now;
    if (p.tok < 1) return false;
    p.tok = Math.round((p.tok - 1) * 100) / 100;
    const dmg = Math.min(sl[1], b);
    sl[1] -= dmg;
    const mine = sl[4].find((c) => c[0] === seat);
    if (mine) mine[1] += dmg;
    else {
      sl[4].push([seat, dmg]);
      if (sl[4].length > PIT.maxSeats) sl[4].shift();
    }
    if (sl[1] > 0) return true;
    // Freed. The lump goes to whoever put most work in; the rest get a share.
    let owner = seat, most = -1;
    for (const [id, work] of sl[4]) if (work > most && w.seats.some((m) => m.id === id)) { most = work; owner = id; }
    const total = slotWork(a, sl[0]);
    for (const [id, work] of sl[4]) {
      const m = w.seats.find((k) => k.id === id);
      if (!m) continue;
      m.cut++;
      if (id !== owner) credit(m, Math.max(1, Math.round((lumpValue(sl[0]) * PIT.shareRatio * work) / total + 2)));
    }
    addDrop(w, sl[0], at.dx, at.dz, owner, PIT.claimMs, now);
    sl[3] = now + PIT.regrowMs;
    sl[4] = [];
    w.broke.push([a, owner, ++w.seq]);
    if (w.broke.length > 6) w.broke.shift();
    return true;
  }
  if (op === OP.take || op === OP.split || op === OP.knap) {
    const i = w.drops.findIndex((d) => d[0] === a);
    if (i < 0) return false;
    const d = w.drops[i];
    if (!claimable(d, seat, now) || !near(s, d[2] / 100, d[3] / 100, PIT.reachCm)) return false;
    if (op === OP.take) {
      w.drops.splice(i, 1);
      p.got.push([n, d[1]]);
      if (p.got.length > 4) p.got.shift();
      return true;
    }
    if (op === OP.knap) {
      if (!decode(d[1]).dirt) return false;
      d[1] = clean(d[1]);
      return true;
    }
    const h = halves(d[1]);
    if (!h) return false;
    w.drops.splice(i, 1);
    const x = d[2] / 100, z = d[3] / 100;
    addDrop(w, h[0], x - 0.22, z, seat, PIT.claimMs, now);
    addDrop(w, h[1], x + 0.22, z + 0.1, seat, PIT.claimMs, now);
    return true;
  }
  if (op === OP.drop || op === OP.give) {
    const [ox, oz] = unpack(b);
    const [jx, jz] = SCATTER[w.next % SCATTER.length];
    const k = ox || oz ? 0.3 : 1;
    addDrop(w, a, s.x / 100 + ox + jx * k, s.z / 100 + oz + jz * k, op === OP.give ? 0 : seat, PIT.spillClaimMs, now);
    return true;
  }
  if (op === OP.weigh) {
    if (!near(s, STATIONS.scale.x, STATIONS.scale.z, PIT.scaleReachCm)) return false;
    const t = Math.round(lumpKg(a) * 10);
    if (w.kg > 1e9) return false;
    p.kg += t;
    w.kg += t;
    while (w.kg >= wagonGoal(w.wagons) * 10) {
      w.wagons++;
      for (const m of w.seats) if (m.on && m.kg > 0) credit(m, PIT.wagonBonus + 5 * Math.min(10, w.wagons));
    }
    return true;
  }
  return false;
}

export function reduce(w, s, prev, { seatId, now }) {
  const done = prev ? prev.n : 0;
  const first = s.n - s.q.length + 1;
  for (let i = 0; i < s.q.length; i++) if (first + i > done) act(w, seatId, first + i, s.q[i], s, now);
  return w;
}

export function tick(w, now) {
  let dirty = false;
  for (let i = 0; i < w.slots.length; i++) {
    const sl = w.slots[i];
    if (sl[1] <= 0 && now >= sl[3]) {
      // Leave a berth empty while its last lump still lies there untouched.
      const at = SLOTS[i];
      if (w.drops.some((d) => Math.abs(d[2] - at.dx * 100) < 5 && Math.abs(d[3] - at.dz * 100) < 5) && now < sl[3] + PIT.regrowMs * 3) continue;
      const gen = sl[2] + 1, c = seamLump(w.seed, i, gen);
      w.slots[i] = [c, slotWork(i, c), gen, 0, []];
      dirty = true;
    }
  }
  if (w.drops.length && now - w.drops[0][6] > PIT.dropLifeMs) {
    w.drops.shift();
    dirty = true;
  }
  return dirty;
}

export const faceOpen = (w, face) => SLOTS.some((s) => s.face === face && w.slots[s.id][1] > 0);
