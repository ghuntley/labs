// Play-space layout for a beat. The simulation and the renderer both read it.
import { SETS, isHuman, povOf } from './world.js';
import { T } from './tuning.js';
import { rng, hash, clamp } from './util.js';

export const GROUND = new Set(['explore', 'run', 'hunt', 'fight']);
const INDOOR = new Set(['room', 'corridor']);

export function layoutFor(ch, bi) {
  const b = ch.beats[bi], set = SETS[b.set], seed = hash(ch.id + '/' + bi), R = rng(seed);
  const human = isHuman(povOf(ch, b));
  const L = { k: 1, set: b.set, env: set.env, look: set.look ?? '', seed, human, mode: b.mode, obstacles: [], giant: b.p.scale === 'giant' || (set.env === 'hull' && !human) || (set.env === 'corridor' && !human) };
  const indoor = INDOOR.has(set.env);
  if (b.mode === 'run') {
    const len = b.p.len === 'short' ? T.runShortU : T.runLenU;
    const w = indoor ? 2.1 : set.env === 'canopy' ? 1.5 : set.env === 'web' ? 4 : 6;
    Object.assign(L, { shape: 'lane', w, z0: 4, z1: -len - 6, len, k: 1 }); if (indoor) L.room = 'set_corridor';
    L.start = { x: 0, z: 0 };
  } else if (indoor) {
    const k = L.giant ? 1.6 : 1; L.k = k;
    if (set.env === 'corridor') {
      if (b.mode === 'fight') Object.assign(L, { shape: 'box', w: 10 * k, d: 10 * k, cz: 0, room: 'set_hall' });
      else Object.assign(L, { shape: 'box', w: 2 * k, d: 16 * k, cz: 0, room: 'set_corridor' });
    } else if (set.kind === 'arena') Object.assign(L, { shape: 'disc', r: set.r, room: set.room });
    else Object.assign(L, { shape: 'box', w: set.r, d: set.len, cz: set.cz ?? 0, room: set.room });
    L.start = { x: 0, z: (L.cz ?? 0) + (L.d ?? L.r) * 0.6 };
  } else if (set.kind === 'lane') {
    Object.assign(L, { shape: 'box', w: Math.max(set.r, 1.5), d: 10, cz: 0 }); L.start = { x: 0, z: 4 };
  } else {
    const r = b.mode === 'hunt' && b.p.goal === 'reach' ? set.r + 8 : b.mode === 'fight' ? clamp(set.r * 0.8, 12, 16) : set.r > 14 ? set.r * 0.85 : set.r;
    Object.assign(L, { shape: 'disc', r }); L.start = { x: 0, z: r * 0.7 };
  }
  // obstacles the renderer dresses as trunks, rocks or crates
  if (GROUND.has(b.mode) && !['canopy', 'web', 'temple', 'voyager', 'mind'].includes(set.env) && !(indoor && L.room !== 'set_hall') && set.env !== 'cave') {
    const n = L.shape === 'lane' ? (indoor ? 0 : Math.floor(L.len / 14)) : Math.round((L.r ?? L.w) / (b.mode === 'hunt' ? 1.6 : 3));
    for (let i = 0; i < n; i++) {
      const o = { ...spot(L, R, 0.85), r: 0.8 + R() * 0.8, k: R() };
      if (Math.hypot(o.x - L.start.x, o.z - L.start.z) > 5 && Math.hypot(o.x, o.z) > 4) L.obstacles.push(o);
    }
  }
  return L;
}

export function spot(L, R, f = 0.8) {
  if (L.shape === 'disc') { const a = R() * Math.PI * 2, r = Math.sqrt(R()) * L.r * f; return { x: Math.cos(a) * r, z: Math.sin(a) * r }; }
  if (L.shape === 'lane') return { x: (R() * 2 - 1) * L.w * f, z: -R() * L.len };
  return { x: (R() * 2 - 1) * L.w * f, z: L.cz + (R() * 2 - 1) * L.d * f };
}

export function confine(L, p, rad = 0.4) {
  if (L.shape === 'disc') { const d = Math.hypot(p.x, p.z), m = L.r - rad; if (d > m) { p.x *= m / d; p.z *= m / d; } }
  else if (L.shape === 'lane') { p.x = clamp(p.x, -L.w + rad, L.w - rad); p.z = clamp(p.z, L.z1, L.z0); }
  else { p.x = clamp(p.x, -L.w + rad, L.w - rad); p.z = clamp(p.z, L.cz - L.d + rad, L.cz + L.d - rad); }
  for (const o of L.obstacles) {
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + rad;
    if (d < m && d > 1e-4) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; }
  }
  return p;
}

export function clear(L, p, rad = 1.5) {
  for (let i = 0; i < 4; i++) confine(L, p, Math.min(rad, (L.w ?? 9) * 0.8));
  return p;
}
