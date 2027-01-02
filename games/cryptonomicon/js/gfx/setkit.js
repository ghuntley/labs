// Building blocks shared by every set: collision, rooms, facades, scatter.
import * as THREE from './three.js';
import { Batch, model, modelSize, instanced, plain, surf, dispose } from './build.js';
import { terrain, grove, water, density } from './nature.js';
import { rng, noise2, clamp, smooth, hash } from '../../core/util.js';
import { FEEL } from '../../core/tuning.js';
import { quality, patch } from './materials.js';
import { Solid } from './solid.js';
import { ROOMS } from './rooms.js';
import { FACADES } from './facades.js';
import { collide, blocked, free, Nav } from '../../core/nav.js';

export class SetCtx {
  constructor(o) {
    Object.assign(this, { era: 40, arena: false, seed: 1, v: {} }, o);
    this.r = rng(this.seed); this.n = noise2(this.seed);
    this.dr = rng(hash(`detail${this.seed}${this.name}`)); // ornament only, so layouts never shift
    this.ornate = FEEL.bevel ? (quality().detail ?? 1) : 0; this.sills = [];
    this.root = new THREE.Group(); this.b = new Batch({ age: 0.9 }); this.far = new Batch({ far: true });
    this.cols = []; this.lamps = []; this.fx = []; this.spots = []; this.ticks = []; this.extras = [];
    this.bounds = { x0: -14, x1: 14, z0: -14, z1: 14 };
    this.height = () => 0; this.spawn = { x: 0, z: 8, yaw: Math.PI }; this.look = 'day'; this.lookX = {}; this.amb = 'wind'; this.indoor = false; this.camMax = 6;
    this.table = 'table'; this.desk = 'papers';
  }
  get S() { return this.arena ? 1.6 : 1; } // arenas are roomier
  // ---- collision
  solid(x, z, w, d, ry = 0, low = false) { this.cols.push({ x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), low }); }
  post(x, z, r) { this.cols.push({ x, z, r }); }
  free(x, z, pad = 0.5) { return free(this, x, z, pad); }
  // ---- placement
  put(name, x, z, ry = 0, o = {}) {
    const s = o.s || 1, y = (o.y ?? 0) + (o.abs ? 0 : this.height(x, z));
    (o.far ? this.far : this.b).put(name, x, y, z, ry, s, o);
    if (o.solid !== false && !o.y && !o.far) { const [w, h, d] = modelSize(name); if (h * s > 0.3) { this.solid(x, z, w * s * (o.k || 0.9), d * s * (o.k || 0.9), ry, h * s < 1.3); this.cols[this.cols.length - 1].tall = h * s; } }
    return modelSize(name)[1] * s;
  }
  on(name, base, x, z, ry = 0, dx = 0, dz = 0, o = {}) { // item resting on another model
    const c = Math.cos(ry), s = Math.sin(ry), top = typeof base === 'number' ? base : modelSize(base)[1];
    this.put(name, x + dx * c + dz * s, z - dx * s + dz * c, ry + (o.ry || 0), { ...o, y: top });
  }
  box(mat, w, h, d, x, y, z, o = {}) { this.b.box(mat, w, h, d, x, y, z, o); if (o.solid ?? (y < 1 && h > 0.4)) { this.solid(x, z, w, d, o.ry || 0, h < 1.3); this.cols[this.cols.length - 1].tall = y + h; } }
  lamp(x, y, z, color = 0xffc890, power = 12, range = 12, o = {}) { this.lamps.push({ x, y, z, color, power, range, ...o }); }
  emit(type, x, y, z, k = 1) { this.fx.push([type, x, y, z, k]); }
  spot(x, z, yaw) { this.spots.push({ x, z, yaw }); }
  add(o) { this.root.add(o); return o; }
  area(x0, x1, z0, z1) { this.bounds = { x0, x1, z0, z1 }; }

  // ---- nature
  ground(o) {
    const { flat = 22, hills = 12, freq = 0.012, shape, size = 900 } = o, n = this.n;
    const h = (x, z) => {
      const d = Math.hypot(x, z), k = smooth((d - flat) / 60);
      let y = (n.fbm(x * 0.08, z * 0.08, 2) - 0.5) * (o.bump ?? 0.25) + k * ((n.fbm(x * freq + 3, z * freq, 4) - 0.35) * hills * 2 + hills * 0.3);
      return shape ? shape(x, z, y, k) : y;
    };
    this.height = h; this.b.ground = h; this.land = o;
    this.add(terrain({ size, height: h, layers: o.layers, splat: o.splat || ((x, z) => [smooth((n.fbm(x * 0.05, z * 0.05, 3) - 0.45) * 4), 0]), scale: o.scale, tint: o.tint, albedo: o.albedo, shade: o.shade, inner: o.inner || 50, seg: o.seg || 128 }));
    return h;
  }
  scatter(n, r0, r1, o = {}) {
    const out = [], r = this.r;
    for (let tries = 0; out.length < n && tries < n * 8; tries++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r.range(r0 * r0, r1 * r1)), x = Math.cos(a) * d + (o.cx || 0), z = Math.sin(a) * d + (o.cz || 0);
      if (o.ok && !o.ok(x, z)) continue;
      if (o.clear && !this.free(x, z, o.clear)) continue;
      const t = { x, z, y: this.height(x, z) - (o.sink || 0), s: r.range(o.s0 || 0.8, o.s1 || 1.25), ry: r() * 6.28 };
      out.push(t);
      if (o.post) { this.post(x, z, o.post * t.s); const c = this.cols[this.cols.length - 1]; if (o.low) c.low = true; c.tall = o.tall ? o.tall * t.s : 0; c.tree = !!o.tree; }
    }
    return out;
  }
  trees(kind, n, r0, r1, o = {}) { const l = this.scatter(density(n), r0, r1, { ...o, tree: true }); this.add(grove(kind, l, { shadow: o.shadow ?? r1 < 70, tint: o.tint })); return l; }
  props(name, n, r0, r1, o = {}) { const l = this.scatter(n, r0, r1, { ...o, tall: modelSize(name)[1] - (o.sink || 0) / (o.s1 || 1.25) }); const m = this.add(instanced(name, l, { shadow: o.shadow ?? true })); m.userData.solid = true; return l; }
  sea(o = {}) { (this.waters ||= []).push({ y: o.y || 0, x: o.x || 0, z: o.z || 0, w: o.w || o.size || 2000, d: o.d || o.size || 2000 }); return this.add(water({ depthAt: o.shore ? (x, z) => (o.y || 0) - this.height(x, z) : null, ...o })); }

  finish() {
    const B = this.bounds; this.b.near = [(B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2, Math.max(B.x1 - B.x0, B.z1 - B.z0) / 2];
    this.b.age = this.indoor ? 0.4 : 0.9;
    this.built = this.b.build(); this.root.add(this.built, this.far.build({ shadow: false }));
    this.nav = new Nav(this);
    Object.assign(this.spawn, this.nav.snap(this.spawn.x, this.spawn.z));
    return this;
  }
  // what the camera can see past, worked out the first time it is asked
  get block() { return this._block ||= new Solid(this, this.built); }
  dispose() { dispose(this.root); }
}

for (const K of [ROOMS, FACADES]) for (const k of Object.getOwnPropertyNames(K.prototype)) if (k !== 'constructor') SetCtx.prototype[k] = K.prototype[k];

export { collide, blocked, Nav };
export { THREE, model, modelSize, instanced, plain, surf, grove, water, terrain, density, quality, patch, smooth, clamp };
