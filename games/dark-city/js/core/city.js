// The city as moving masses. Each building is a box standing on the ground whose
// position, size, turn and twist can be driven by the machines or by the player.
// Pure simulation; js/city/view.js draws it.
import { clamp, lerp, damp, EASE, rng } from './util.js';

export const STOREY = 3.4;
const KEYS = ['x', 'z', 'w', 'd', 'h', 'y', 'yaw', 'twist', 'lean', 'morph', 'glow', 'damage'];

export class Building {
  constructor(o, i) {
    Object.assign(this, { id: o.id ?? `b${i}`, x: 0, z: 0, y: 0, w: 14, d: 14, h: 24, yaw: 0, twist: 0, lean: 0,
      style: 'tenement', style2: null, morph: 0, glow: 0, damage: 0, seed: i * 7919 + 13, lit: 0.35, sign: '',
      solid: true, tunable: false, min: 0, max: 80, range: null, crown: '', fixed: false }, o);
    this.home = this.snapshot();
    this.vel = [0, 0, 0]; this.strain = 0; this.anim = null; this.goal = null; this.held = 0; this.i = i;
    this.moving = 0;
  }
  snapshot() { const s = {}; for (const k of KEYS) s[k] = this[k]; return s; }
  get top() { return this.y + this.h; }
  // world -> local
  local(x, z) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), dx = x - this.x, dz = z - this.z; return [dx * c - dz * s, dx * s + dz * c]; }
  world(lx, lz) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + lx * c + lz * s, this.z - lx * s + lz * c]; }
  contains(x, z, pad = 0) { const [lx, lz] = this.local(x, z); return Math.abs(lx) <= this.w / 2 + pad && Math.abs(lz) <= this.d / 2 + pad; }
}

export class City {
  constructor(def = {}) {
    this.def = def;
    this.rand = rng(def.seed ?? 7);
    this.time = 0;
    this.activity = 0; // 0..1, how hard the machines are working
    this.frozen = !!def.frozen; // midnight: traffic and crowds asleep
    this.chaos = 0; // background churn of the skyline 0..1
    this.list = [];
    this.byId = new Map();
    this.events = [];
    const specs = [...(def.buildings || []), ...(def.grid ? generate(def.grid, def.seed ?? 7) : [])];
    specs.forEach(s => this.add(s));
    this.ground = def.ground === undefined ? 0 : def.ground;
  }
  add(o) { const b = new Building(o, this.list.length); this.list.push(b); this.byId.set(b.id, b); return b; }
  get(id) { return typeof id === 'string' ? this.byId.get(id) : id; }

  // Drive a building to new values over `dur` seconds.
  to(id, target, dur = 4, { ease = 'inOut', delay = 0, done } = {}) {
    const b = this.get(id); if (!b) return null;
    if (target.style2) b.style2 = target.style2;
    const from = {}, goal = {};
    for (const k of KEYS) if (target[k] !== undefined) { from[k] = b[k]; goal[k] = target[k]; }
    if (dur <= 0 && !delay) { Object.assign(b, goal); b.anim = null; done?.(); return b; }
    b.anim = { from, goal, t: -delay, dur: Math.max(dur, 1e-3), ease: EASE[ease] || EASE.inOut, done };
    return b;
  }
  // Continuous pull toward a goal, used while the player or the machines hold a building.
  pull(id, goal, rate = 2) { const b = this.get(id); if (b) { b.goal = goal ? { ...goal, rate } : null; if (goal) b.anim = null; } return b; }
  stop(id) { const b = this.get(id); if (b) { b.anim = null; b.goal = null; } }
  restore(dur = 0) { for (const b of this.list) this.to(b, b.home, dur); }

  update(dt) {
    this.time += dt;
    let act = 0;
    for (const b of this.list) {
      // values written directly since the last step count as movement too
      const L = b.last || (b.last = [b.x, b.z, b.top, b.twist + b.yaw + b.morph]);
      const px = L[0], pz = L[1], pt = L[2];
      let moved = Math.abs(b.x - px) + Math.abs(b.z - pz) + Math.abs(b.top - pt) + Math.abs(b.twist + b.yaw + b.morph - L[3]) * 10;
      if (moved > 20) moved = 0;
      if (b.anim) {
        const a = b.anim; a.t += dt;
        if (a.t >= 0) {
          const u = Math.min(1, a.t / a.dur), e = a.ease(u);
          for (const k in a.goal) { const v = lerp(a.from[k], a.goal[k], e); if (k !== 'glow' && k !== 'damage') moved += Math.abs(v - b[k]) * (k === 'yaw' || k === 'twist' || k === 'morph' ? 10 : 1); b[k] = v; }
          if (u >= 1) { b.anim = null; a.done?.(b); }
        }
      } else if (b.goal) {
        for (const k of KEYS) if (b.goal[k] !== undefined) {
          const v = damp(b[k], b.goal[k], b.goal.rate, dt);
          if (k !== 'glow') moved += Math.abs(v - b[k]);
          b[k] = v;
        }
      }
      L[0] = b.x; L[1] = b.z; L[2] = b.top; L[3] = b.twist + b.yaw + b.morph;
      if (dt > 0) {
        b.vel[0] = (b.x - px) / dt; b.vel[1] = (b.top - pt) / dt; b.vel[2] = (b.z - pz) / dt;
        b.moving = damp(b.moving, clamp(moved / dt / 4, 0, 1), 6, dt);
      }
      b.strain = damp(b.strain, b.held, 5, dt);
      act += b.moving;
    }
    this.activity = damp(this.activity, clamp(act / 4 + this.chaos * 0.5, 0, 1), 2, dt);
  }

  // Highest walkable roof at or below y + step.
  floorAt(x, z, y = 1e9, step = 0.45) {
    let best = this.ground ?? -1e9, on = null;
    for (const b of this.list) {
      if (!b.solid || b.h <= 0.05) continue;
      const t = b.top;
      if (t > best && t <= y + step && b.contains(x, z)) { best = t; on = b; }
    }
    return { y: best, on };
  }
  // Push a vertical capsule out of building walls. Returns true on contact.
  collide(p, r = 0.35, height = 1.7, step = 0.45) {
    let hit = null;
    for (const b of this.list) {
      if (!b.solid || b.h <= 0.05 || p[1] >= b.top - step || p[1] + height <= b.y) continue;
      const R = (b.w + b.d) * 0.75 + r;
      if (Math.abs(p[0] - b.x) > R || Math.abs(p[2] - b.z) > R) continue;
      let [lx, lz] = b.local(p[0], p[2]);
      const hw = b.w / 2 + r, hd = b.d / 2 + r;
      if (Math.abs(lx) >= hw || Math.abs(lz) >= hd) continue;
      const ox = hw - Math.abs(lx), oz = hd - Math.abs(lz);
      if (ox < oz) lx = Math.sign(lx || 1) * hw; else lz = Math.sign(lz || 1) * hd;
      [p[0], p[2]] = b.world(lx, lz);
      hit = b;
    }
    return hit;
  }
  // Distance along a ray to the first building, or Infinity.
  ray(o, d, max = 200, filter) {
    let best = max, who = null;
    for (const b of this.list) {
      if (!b.solid || b.h <= 0.05 || (filter && !filter(b))) continue;
      const [ox, oz] = b.local(o[0], o[2]);
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = d[0] * c - d[2] * s, dz = d[0] * s + d[2] * c;
      const t = slab([ox, o[1], oz], [dx, d[1], dz], [-b.w / 2, b.y, -b.d / 2], [b.w / 2, b.top, b.d / 2]);
      if (t < best) { best = t; who = b; }
    }
    return who ? { t: best, b: who } : null;
  }
  near(x, z, r) { return this.list.filter(b => Math.hypot(b.x - x, b.z - z) < r); }
}

export function slab(o, d, lo, hi) {
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return Infinity; continue; }
    let a = (lo[i] - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return Infinity;
  }
  return t0;
}

const MIX = ['tenement', 'tenement', 'deco', 'gothic', 'victorian', 'warehouse', 'office', 'brownstone', 'industrial', 'hotel'];
const SIGNS = ['HOTEL', 'BAR', 'DRUGS', 'FOOD', 'BANK', 'ROOMS', 'CAFE', 'LOANS', 'TAILOR', 'DINER', 'BOOKS', 'SHOES'];

// A grid of blocks around the origin. `clear` lists [x0,z0,x1,z1] rectangles left empty.
export function generate({ cols = 5, rows = 5, block = 44, street = 14, cx = 0, cz = 0, low = 12, high = 60, clear = [], styles = MIX, split = 2, tunable = false, peak = 0.6, solid = true } = {}, seed = 7) {
  const r = rng(seed), out = [], pitch = block + street;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const bx = cx + (i - (cols - 1) / 2) * pitch, bz = cz + (j - (rows - 1) / 2) * pitch;
    const n = r() < 0.3 ? 1 : split, cell = block / n;
    for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) {
      const gap = n > 1 ? r.range(0.5, 3) : 2;
      const w = cell - gap, d = cell - gap, x = bx - block / 2 + cell * (a + 0.5), z = bz - block / 2 + cell * (c + 0.5);
      if (clear.some(([x0, z0, x1, z1]) => x + w / 2 > x0 && x - w / 2 < x1 && z + d / 2 > z0 && z - d / 2 < z1)) continue;
      const far = Math.hypot(x - cx, z - cz) / (pitch * Math.max(cols, rows) * 0.5);
      const h = Math.round(lerp(low, high, clamp(r() * 0.8 + (1 - far) * peak * 0.6, 0, 1)) / STOREY) * STOREY;
      out.push({ id: `g${i}_${j}_${a}${c}`, x, z, w, d, h, style: r.pick(styles), seed: r.int(1, 1e6), lit: r.range(0.15, 0.5),
        sign: r() < 0.3 ? r.pick(SIGNS) : '', tunable, solid, max: Math.max(high, h + 20), min: 0 });
    }
  }
  return out;
}
