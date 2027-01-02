// Registry of local lights shared by both backends: handles, flicker, flashes, selection, CPU evaluation.
import * as THREE from '../three.js';
import { resolveLight, rgb, vec } from './descriptors.js';
import { luminance, MAX_KEYS } from './lighting.js';
import { clamp, smooth } from './util.js';

const hash1 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise1 = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash1(i) * (1 - u) + hash1(i + 1) * u; };

export function flickerAt(kind, t, seed = 0) {
  if (!kind) return 1;
  if (typeof kind === 'function') return Math.max(0, +kind(t) || 0);
  const x = t + seed * 17.31;
  if (typeof kind === 'number') return 1 - kind * noise1(x * 8);
  switch (kind) {
    case 'fire': return 0.72 + 0.3 * noise1(x * 7) + 0.14 * noise1(x * 17) - 0.07;
    case 'candle': return 0.86 + 0.16 * noise1(x * 5) + 0.08 * noise1(x * 13) - 0.04;
    case 'fluorescent': { const b = Math.floor(x * 1.3); return hash1(b + seed) > 0.86 ? (hash1(Math.floor(x * 14)) > 0.5 ? 1 : 0.25) : 1; }
    case 'pulse': return 0.6 + 0.4 * Math.sin(x * 3);
    default: return 1;
  }
}

// Same falloff as the shaders: three.js window over inverse square, softened by the source radius.
export function attenuation(d2, range, radius = 0.05, decay = 2) {
  const r2 = d2 / (range * range); if (r2 >= 1) return 0;
  const w = 1 - r2 * r2, q = Math.max(d2, radius * radius + 0.01);
  return (w * w) / (decay === 2 ? q : Math.pow(q, decay * 0.5));
}

let nextId = 1;
const SIMPLE = new Set(['pos', 'color', 'intensity', 'range', 'enabled', 'radius', 'priority']);
const _v = new THREE.Vector3(), _s = new THREE.Sphere();

export class LightHandle {
  constructor(list, desc) {
    this.list = list; this.uid = nextId++;
    this.position = new THREE.Vector3(); this.direction = new THREE.Vector3(0, -1, 0); this.color = new THREE.Color();
    this.world = new THREE.Vector3(); this.worldDir = new THREE.Vector3(0, -1, 0);
    this.power = 0; this.score = 0; this.shadowSlot = -1; this.owner = null; this.removed = false;
    this.apply(resolveLight(desc)); this.source = { ...desc };
  }
  apply(r) {
    this.desc = r;
    this.position.fromArray(r.pos); this.direction.fromArray(r.dir); this.color.setRGB(r.color[0], r.color[1], r.color[2]);
    for (const k of ['id', 'type', 'intensity', 'range', 'radius', 'angle', 'penumbra', 'enabled', 'shadow', 'priority', 'baked', 'specular', 'diffuse', 'volumetric']) this[k] = r[k];
  }
  set(p) {
    // fast path for per-frame animation
    let simple = true; for (const k in p) if (!SIMPLE.has(k)) { simple = false; break; }
    if (simple) {
      if (p.pos) this.position.fromArray(vec(p.pos)); if (p.color !== undefined) this.color.setRGB(...rgb(p.color));
      for (const k of ['intensity', 'range', 'enabled', 'radius', 'priority']) if (p[k] !== undefined) this[k] = p[k];
      Object.assign(this.source, p); return this;
    }
    const cur = { ...this.desc, pos: this.position.toArray(), dir: this.direction.toArray(), color: [this.color.r, this.color.g, this.color.b] };
    for (const k of ['intensity', 'range', 'radius', 'angle', 'penumbra', 'enabled', 'shadow', 'priority', 'baked', 'specular', 'diffuse', 'volumetric']) cur[k] = this[k];
    if (p.to) { delete cur.pos; delete cur.length; delete cur.axis; } if (p.target) delete cur.dir; if (p.position) delete cur.pos; if (p.temp && p.color === undefined) delete cur.color;
    this.source = { ...this.source, ...p };
    this.apply(resolveLight({ ...cur, ...p })); this.list.version++;
    return this;
  }
  lookAt(x, y, z) { if (typeof x === 'number') _v.set(x, y, z); else _v.fromArray(vec(x)); this.direction.subVectors(_v, this.position).normalize(); return this; }
  remove() { this.list.remove(this); }
  dispose() { this.remove(); }
  get cosOuter() { return this.type === 'spot' ? Math.cos(this.angle) : -2; }
  get cosInner() { return Math.cos(this.angle * (1 - this.penumbra)); }
}

// Irradiance scale and direction from light l to point p. Returns 0 outside.
export function lightToward(l, x, y, z, out) {
  let px = l.world.x, py = l.world.y, pz = l.world.z;
  const d = l.desc;
  if (l.type === 'tube') {
    const a = d.axis, h = d.length / 2, t = clamp((x - px) * a[0] + (y - py) * a[1] + (z - pz) * a[2], -h, h);
    px += a[0] * t; py += a[1] * t; pz += a[2] * t;
  }
  let dx = px - x, dy = py - y, dz = pz - z; const d2 = dx * dx + dy * dy + dz * dz;
  let k = attenuation(d2, l.range, l.radius, d.decay); if (k <= 0) return 0;
  const inv = 1 / Math.sqrt(Math.max(d2, 1e-8)); dx *= inv; dy *= inv; dz *= inv;
  const c = -(dx * l.worldDir.x + dy * l.worldDir.y + dz * l.worldDir.z);
  if (l.type === 'spot') k *= smooth(l.cosOuter, Math.max(l.cosInner, l.cosOuter + 1e-4), c);
  else if (l.type === 'area') k *= Math.max(0, c);
  out[0] = dx; out[1] = dy; out[2] = dz;
  return k;
}

export class LightList {
  constructor() { this.items = []; this.flashes = []; this.active = []; this.version = 0; this.time = 0; }
  add(desc, owner = null) { const l = new LightHandle(this, desc); l.owner = owner; this.items.push(l); this.version++; return l; }
  remove(l) { const i = this.items.indexOf(l); if (i >= 0) { this.items.splice(i, 1); l.removed = true; this.version++; } }
  clear(owner) { for (const l of [...this.items]) if (owner === undefined || l.owner === owner) this.remove(l); if (owner === undefined) this.flashes.length = 0; }
  flash(pos, color, intensity, range = 10, life = 0.15, comfort = 1) {
    if (!(intensity > 0) || comfort <= 0) return null;
    if (this.flashes.length >= 8) this.flashes.shift();
    const l = new LightHandle(this, { pos: vec(pos), color: rgb(color), intensity: intensity * comfort, range, radius: 0.2, priority: 4 });
    l.life = Math.max(life, 0.02); l.age = 0; l.peak = l.intensity; l.isFlash = true; l.desc.volumetric = 0.6;
    this.flashes.push(l); return l;
  }
  update(dt, comfort = 1) {
    this.time += dt;
    for (const f of this.flashes) { f.age += dt; const u = clamp(f.age / f.life); f.intensity = f.peak * (1 - u) * (1 - u); }
    if (this.flashes.length) this.flashes = this.flashes.filter(f => f.age < f.life);
    for (const l of this.items) this.place(l, comfort);
    for (const f of this.flashes) this.place(f, 1);
  }
  place(l, comfort = 1) {
    const d = l.desc;
    if (l.native) l.sync?.();
    if (d.follow) {
      d.follow.updateWorldMatrix(true, false);
      l.world.fromArray(d.offset).add(l.position).applyMatrix4(d.follow.matrixWorld);
      l.worldDir.copy(l.direction).transformDirection(d.follow.matrixWorld);
    } else { l.world.copy(l.position); l.worldDir.copy(l.direction).normalize(); }
    let k = d.flicker ? flickerAt(d.flicker, this.time * d.rate, l.uid) : 1;
    if (d.flicker) k = 1 + (k - 1) * (d.flicker === 'fluorescent' ? comfort : 0.3 + 0.7 * comfort);
    l.power = l.enabled ? Math.max(0, l.intensity * k * (d.power ?? 1)) : 0;
  }
  // Choose up to `max` lights for this view. frustum: THREE.Frustum or null.
  // With `fade`, lights near the cut-off dim toward zero, so that selection changes do not pop.
  select(eye, frustum, max, fade = false) {
    const all = this.flashes.length ? this.items.concat(this.flashes) : this.items, c = [];
    const s = _s;
    for (const l of all) {
      if (l.power <= 0 || l.range <= 0) { l.wasActive = false; continue; }
      const reach = l.range + (l.type === 'tube' ? l.desc.length / 2 : 0);
      if (frustum) { s.center.copy(l.world); s.radius = reach; if (!frustum.intersectsSphere(s)) { l.wasActive = false; continue; } }
      const dist = Math.max(0, l.world.distanceTo(eye) - reach * 0.5);
      l.rank = (l.power * luminance(l.color.r, l.color.g, l.color.b) * l.priority) / (16 + dist * dist);
      l.score = fade ? l.rank : l.rank * (l.wasActive ? 1.3 : 1);
      l.fade = 1; c.push(l);
    }
    this.overflow = 0;
    if (c.length > max) {
      c.sort((a, b) => b.score - a.score); for (let i = max; i < c.length; i++) c[i].wasActive = false;
      this.overflow = c.length - max;
      if (fade) { const cut = c[max].rank; for (let i = 0; i < max; i++) c[i].fade = smooth(cut, cut * 1.8 + 1e-9, c[i].rank); }
      c.length = max;
    }
    for (const l of c) l.wasActive = true;
    return (this.active = c);
  }
  // Strongest lights at a point as sample keys. `visible(l, x,y,z)` may reject occluded ones.
  keysAt(x, y, z, { max = MAX_KEYS, visible = null, filter = null } = {}) {
    const o = [0, 0, 0], c = [];
    for (const l of this.items) {
      if (l.power <= 0 || l.desc.only === 'world' || (filter && !filter(l))) continue;
      if (Math.abs(l.world.x - x) > l.range + 8 || Math.abs(l.world.z - z) > l.range + 8) continue;
      const k = lightToward(l, x, y, z, o) * l.power * l.diffuse; if (k <= 0) continue;
      const w = k * luminance(l.color.r, l.color.g, l.color.b); if (w < 1e-3) continue;
      c.push({ l, w, dir: [o[0], o[1], o[2]], col: [l.color.r * k, l.color.g * k, l.color.b * k] });
    }
    c.sort((a, b) => b.w - a.w);
    const out = [];
    for (const e of c) { if (out.length >= max) break; if (visible && !visible(e.l, x, y, z)) continue; out.push({ dir: e.dir, col: e.col }); }
    return out;
  }
}
