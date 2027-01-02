// Deterministic floor plans. The simulation collides with them and the renderer dresses them.
// Forward is -Z. The player starts at +Z.
import { rng } from './util.js';
import { T } from './tuning.js';

export const INDOOR = new Set(['cryo', 'tomb', 'manor', 'study', 'ship', 'cathedral', 'prison', 'industry', 'train', 'cavern']);
const TIGHT = new Set(['study', 'train', 'prison']);

export function layoutKind(b) {
  if (b.mode === 'fly') return b.type === 'fight' ? 'dogfight' : 'fly';
  if (b.type === 'run') return b.mode === 'drive' ? 'drive' : 'run';
  if (b.type === 'sneak') return 'sneak';
  if (b.type === 'fight' || b.type === 'duel') return 'arena';
  if (b.type === 'search') return 'search';
  return 'stage';
}

export function makeLayout(b, seed) {
  const R = rng(seed), kind = layoutKind(b), set = new Set(b.set || []);
  const indoor = INDOOR.has(b.env) && !set.has('ocean');
  const L = { kind, env: b.env, indoor, hw: 12, z0: -12, z1: 12, obs: [], spots: [], spawns: [], start: { x: 0, z: 8 }, exit: null, cast: [], seed, round: false };
  const tight = TIGHT.has(b.env);

  if (kind === 'fly' || kind === 'dogfight' || kind === 'drive') {
    L.hw = T.laneHalfM; L.len = kind === 'drive' ? T.driveLengthM : kind === 'fly' ? T.flyLengthM : 1e9;
    L.z0 = -L.len; L.z1 = 10; L.start = { x: 0, z: 0 };
    return L;
  }
  if (kind === 'run') { L.hw = indoor ? 4.5 : 6; L.z1 = 6; L.z0 = -T.runLengthM; }
  else if (kind === 'sneak') { L.hw = 11; L.z1 = 16; L.z0 = -22; }
  else if (kind === 'arena') {
    const big = b.boss && (b.boss.tier >= 4 || ['titan', 'carnodon', 'star'].includes(b.boss.arch));
    L.hw = tight ? 9 : big ? 15 : 12.5; L.z0 = -L.hw; L.z1 = L.hw;
    if (b.boss?.arch === 'titan') { L.hw = 18; L.z0 = -22; L.z1 = 14; }
    if (set.has('trainroof')) { L.hw = 5; L.z0 = -16; L.z1 = 16; }
    L.round = b.env === 'arena';
  } else if (kind === 'search') { L.hw = tight ? 7.5 : 10; L.z0 = -L.hw; L.z1 = L.hw * 0.8; }
  else { L.hw = tight ? 6 : 8; L.z0 = -8; L.z1 = 7; }
  if (b.env === 'train' && kind !== 'run') L.hw = Math.min(L.hw, kind === 'arena' ? 5.5 : 4.5);
  if (b.env === 'train' && kind === 'arena') { L.z0 = -15; L.z1 = 15; }
  if (b.env === 'train' && kind === 'sneak') L.hw = 6;
  L.start = { x: 0, z: L.z1 - 3 };

  const free = (x, z, r, pad = 1.5) => Math.abs(x) < L.hw - r - 0.5 && z > L.z0 + r + 0.5 && z < L.z1 - r - 0.5 &&
    L.obs.every(o => Math.hypot(o.x - x, o.z - z) > o.r + r + pad) && Math.hypot(x - L.start.x, z - L.start.z) > r + 3.5;

  if (kind === 'arena') {
    const n = b.type === 'duel' || set.has('trainroof') ? (set.has('trainroof') ? 0 : 2) : tight ? 3 : 4 + R.int(0, 2);
    // symmetric-ish cover so fights read clearly
    const ring = L.hw * 0.58;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / n + R.range(-0.2, 0.2), r = R.range(0.7, 1.2);
      let x = Math.sin(a) * ring, z = Math.cos(a) * ring;
      if (b.env === 'train') { x = (i % 2 ? 1 : -1) * (L.hw - 1.6); z = -9 + i * 6; }
      if (free(x, z, r)) L.obs.push({ x, z, r, k: 'cover', v: R.int(0, 99) });
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.PI + (i / 9 - 0.5) * 3.6;
      L.spawns.push({ x: Math.sin(a) * (L.hw - 2.5), z: Math.cos(a) * (-L.z0 - 2.5) * (Math.cos(a) < 0 ? 1 : 0.4) });
    }
    L.bossAt = { x: 0, z: b.boss?.arch === 'titan' ? L.z0 + 3 : L.z0 * 0.45 };
  } else if (kind === 'search') {
    const clues = b.clues || [], n = clues.length;
    for (let i = 0; i < n; i++) {
      let p = null;
      for (let tries = 0; tries < 60 && !p; tries++) {
        const a = (i / n) * Math.PI * 2 + R.range(-0.3, 0.3) + tries * 0.7, d = R.range(0.45, 0.8);
        const x = Math.sin(a) * (L.hw - 1.8) * d * 1.15, z = Math.cos(a) * (L.hw - 2) * d - 1.5;
        const q = { x: Math.max(-L.hw + 1.8, Math.min(L.hw - 1.8, x)), z: Math.max(L.z0 + 1.8, Math.min(L.z1 - 2, z)) };
        if (L.spots.every(s => Math.hypot(s.x - q.x, s.z - q.z) > 3.2 - tries * 0.04) && Math.hypot(q.x - L.start.x, q.z - L.start.z) > 3) p = q;
      }
      p ||= { x: (i - n / 2) * 1.5, z: 0 };
      L.spots.push(p);
      const c = clues[i];
      if (!['mark', 'body', 'echo'].includes(c.p)) L.obs.push({ x: p.x, z: p.z, r: 0.45, k: 'clue', i });
    }
  } else if (kind === 'sneak') {
    L.exit = { x: R.range(-5, 5), z: L.z0 + 2 };
    for (let row = 0; row < 5; row++) {
      const z = L.z1 - 9 - row * 6.2;
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * (L.hw * 0.62) + R.range(-1.5, 1.5), r = R.range(1.0, 1.5);
        if (R.chance(0.85) && free(x, z, r, 2.2)) L.obs.push({ x, z: z + R.range(-1, 1), r, k: 'cover', v: R.int(0, 99), tall: true });
      }
    }
    const guards = (b.foes || []).flat().reduce((s, f) => s + f[1], 0);
    for (let i = 0; i < guards; i++) {
      const z = L.z1 - 12 - (i + 0.5) * ((L.z1 - L.z0 - 16) / guards);
      const w = L.hw - 2.5;
      L.spawns.push(i % 2 ? { x: w, z, x2: -w, z2: z + R.range(-1.5, 1.5) } : { x: -w, z, x2: w, z2: z + R.range(-1.5, 1.5) });
    }
    // keep patrol lanes clear
    L.obs = L.obs.filter(o => L.spawns.every(s => Math.abs(o.z - s.z) > o.r + 1.6));
    for (let i = 0; L.obs.length < 7 && i < 80; i++) {
      const x = R.range(-L.hw + 2, L.hw - 2), z = R.range(L.z0 + 5, L.z1 - 7), r = R.range(0.9, 1.3);
      if (free(x, z, r, 2) && L.spawns.every(s => Math.abs(s.z - z) > r + 1.6)) L.obs.push({ x, z, r, k: 'cover', v: R.int(0, 99), tall: true });
    }
  } else if (kind === 'run') {
    L.exit = { x: 0, z: L.z0 + 3 };
    for (let z = -12; z > L.z0 + 10; z -= R.range(7, 11)) {
      const side = R.pick([-1, 0, 1]), r = R.range(0.8, 1.3);
      L.obs.push({ x: side * (L.hw - r - R.range(0, 1.5)), z, r, k: 'cover', v: R.int(0, 99) });
    }
  } else {
    L.start = { x: 0, z: 2.2 };
  }
  // where the cast stands
  const cast = castOf(b);
  cast.forEach((name, i) => {
    const n = cast.length;
    if (kind === 'stage') {
      const main = i === 0 && b.who;
      const a = n === 1 ? 0 : (i / (n - 1) - 0.5) * Math.min(2.2, 0.75 * n);
      const ang = main ? 0 : b.who ? (i % 2 ? 1 : -1) * (0.7 + 0.45 * Math.floor((i - 1) / 2)) : a;
      const d = main ? 3.2 : 3.8;
      L.cast.push({ name, x: Math.sin(ang) * d, z: L.start.z - Math.cos(ang) * d });
    } else L.cast.push({ name, x: (i % 2 ? 1 : -1) * (1.6 + (i >> 1) * 1.2), z: L.start.z + 0.8 + (i >> 1) * 0.6 });
  });
  return L;
}

export function castOf(b) {
  const out = [];
  if (b.who) out.push(b.who);
  for (const n of b.with || []) if (!out.includes(n) && n !== (b.hero || 'Eisenhorn')) out.push(n);
  return out.slice(0, 6);
}

// Push a circle out of obstacles and back inside the bounds.
export function collide(L, e, r = T.bodyRadiusM) {
  for (const o of L.obs) {
    const dx = e.x - o.x, dz = e.z - o.z, m = o.r + r, d2 = dx * dx + dz * dz;
    if (d2 < m * m) { const d = Math.sqrt(d2) || 1e-3; e.x = o.x + dx / d * m; e.z = o.z + dz / d * m; }
  }
  if (L.round) {
    const d = Math.hypot(e.x, e.z), m = L.hw - r; if (d > m) { e.x *= m / d; e.z *= m / d; }
  } else {
    e.x = Math.max(-L.hw + r, Math.min(L.hw - r, e.x)); e.z = Math.max(L.z0 + r, Math.min(L.z1 - r, e.z));
  }
  return e;
}

// Does the segment cross any obstacle?
export function blocked(L, ax, az, bx, bz, pad = 0) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-6;
  for (const o of L.obs) {
    if (o.k === 'clue') continue;
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / l2));
    const px = ax + dx * t - o.x, pz = az + dz * t - o.z, r = o.r + pad;
    if (px * px + pz * pz < r * r) return o;
  }
  return null;
}
