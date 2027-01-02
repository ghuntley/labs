// Light registry, flicker, flashes, importance culling and CPU evaluation. Stands in for core/lightlist.js.
import * as THREE from '../../three.js';
import { resolveLight, v3, color, rgb, vec } from './desc.js';
import { hash } from '../../core/util.js';

const n1 = x => { const i = Math.floor(x), f = x - i, h = k => { const s = Math.sin(k * 127.1) * 43758.5453; return s - Math.floor(s); }; return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f); };
export function flicker(f, t, seed = 0) {
  if (!f) return 1;
  if (typeof f === 'function') return f(t);
  const x = t + seed * 17.13;
  if (typeof f === 'number') return 1 - f * n1(x * 9);
  switch (f) {
    case 'fire': return 0.72 + 0.3 * n1(x * 7) + 0.15 * n1(x * 19);
    case 'candle': return 0.86 + 0.14 * n1(x * 5) + 0.06 * n1(x * 13);
    case 'fluorescent': return n1(x * 0.7) > 0.82 ? (n1(x * 30) > 0.5 ? 1 : 0.35) : 1;
    case 'pulse': return 0.6 + 0.4 * Math.sin(x * 3);
    default: return 1;
  }
}

let uid = 0;
export class LightHandle {
  constructor(list, d) {
    this.list = list; this.uid = ++uid; this.src = { ...d };
    this.position = new THREE.Vector3(); this.direction = new THREE.Vector3(); this.color = new THREE.Color();
    this.apply(resolveLight(d)); this.k = 1; this.slot = -1; this.shadowSlot = -1; this.dirty = true;
    this.seed = (hash(String(d.id || this.uid)) % 1000) / 10;
  }
  apply(r) {
    this.desc = r; this.type = r.type; this.position.fromArray(r.pos); this.direction.fromArray(r.dir); this.color.setRGB(...r.color);
    this.intensity = r.intensity; this.range = r.range; this.enabled = r.enabled; this.dirty = true;
  }
  set(p) {
    // keep live edits that the partial does not touch
    const live = { pos: this.position.toArray(), dir: this.direction.toArray(), color: [this.color.r, this.color.g, this.color.b], intensity: this.intensity, range: this.range, enabled: this.enabled };
    const next = { ...this.src, ...live, ...p };
    delete next.to; if (this.type === 'tube') Object.assign(next, { type: 'tube', length: p.length ?? this.desc.length, axis: p.axis ?? this.desc.axis });
    if (p.target) delete next.dir; else delete next.target;
    if (p.temp && p.color === undefined) delete next.color;
    if (p.position && !p.pos) next.pos = vec(p.position);
    this.src = next; this.apply(resolveLight(next)); return this;
  }
  lookAt(v) { this.direction.copy(v3(v)).sub(this.position).normalize(); this.dirty = true; return this; }
  remove() { this.list.remove(this); }
  get power() { const d = this.desc; return this.intensity * this.k * (this.type === 'area' ? d.size[0] * d.size[1] : 1); }
}

// Irradiance-like contribution of a light at p, ignoring shadows. Matches the shader falloff.
export function attenuation(dist, range, decay = 2) {
  const f = 1 / Math.max(Math.pow(dist, decay), 0.01);
  if (range <= 0) return f;
  const w = Math.min(1, Math.max(0, 1 - Math.pow(dist / range, 4)));
  return f * w * w;
}
const _d = new THREE.Vector3();
export function lightAtPoint(h, p, outDir) {
  _d.subVectors(h.position, p); const dist = _d.length(); if (dist > h.range) return 0;
  _d.divideScalar(dist || 1); if (outDir) outDir.set(_d.x, _d.y, _d.z);
  let a = attenuation(dist, h.range, h.desc.decay) * h.power;
  if (h.type === 'spot') {
    const c = -_d.dot(h.direction), o = Math.cos(h.desc.angle), i = Math.cos(h.desc.angle * (1 - h.desc.penumbra));
    const t = Math.min(1, Math.max(0, (c - o) / Math.max(1e-4, i - o))); a *= t * t * (3 - 2 * t);
  } else if (h.type === 'area') a *= Math.max(0, -_d.dot(h.direction));
  return a;
}

export class LightList {
  constructor(maxFlashes = 8) { this.all = []; this.flashes = []; this.maxFlashes = maxFlashes; this.version = 0; this.active = []; this._f = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._s = new THREE.Sphere(); }
  add(d) { const h = new LightHandle(this, d); this.all.push(h); this.version++; return h; }
  remove(h) { const i = this.all.indexOf(h); if (i >= 0) { this.all.splice(i, 1); h.removed = true; this.version++; } }
  clear() { for (const h of this.all) h.removed = true; this.all.length = 0; this.flashes.length = 0; this.version++; }
  flash(pos, col, intensity, range = 10, life = 0.15, scale = 1) {
    if (scale <= 0 || intensity <= 0) return null;
    if (this.flashes.length >= this.maxFlashes) this.remove(this.flashes.shift().h);
    const h = this.add({ type: 'point', pos: vec(pos), color: rgb(col), intensity: intensity * scale, range, priority: 4, fx: true });
    h.transient = true; this.flashes.push({ h, t: 0, life: Math.max(0.01, life), peak: intensity * scale });
    return h;
  }
  update(dt, time) {
    for (const f of this.flashes) { f.t += dt; const x = Math.max(0, 1 - f.t / f.life); f.h.intensity = f.peak * x * x; if (f.t >= f.life) this.remove(f.h); }
    this.flashes = this.flashes.filter(f => !f.h.removed);
    for (const h of this.all) {
      const d = h.desc;
      if (d.follow) { const o = d.follow; h.position.fromArray(d.offset); if (o.isObject3D) { o.updateWorldMatrix(true, false); h.position.applyMatrix4(o.matrixWorld); } else h.position.add(v3(o)); }
      h.k = d.flicker ? flicker(d.flicker, time, h.seed) : 1;
    }
  }
  // Picks the most important lights for a camera. Result is sorted by importance.
  select(camera, max, cull = true) {
    const cp = camera.getWorldPosition(new THREE.Vector3());
    this._f.setFromProjectionMatrix(this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    const out = [];
    for (const h of this.all) {
      if (!h.enabled || h.intensity * h.k <= 0) continue;
      const r = h.range + (h.type === 'tube' ? h.desc.length / 2 : 0);
      if (cull) { this._s.center.copy(h.position); this._s.radius = r; if (!this._f.intersectsSphere(this._s)) continue; }
      const d = Math.max(1, cp.distanceTo(h.position) - r * 0.5);
      h.score = h.power * h.desc.priority * Math.max(h.color.r, h.color.g, h.color.b) / (d * d) * (h.slot >= 0 ? 1.2 : 1);
      out.push(h);
    }
    out.sort((a, b) => b.score - a.score);
    if (out.length > max) out.length = max;
    for (const h of this.active) h.slot = -1;
    out.forEach((h, i) => h.slot = i);
    return (this.active = out);
  }
}
export { color };
