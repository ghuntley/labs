// Sun shadows fitted to the view, and a fixed pool of real lights shared among every lamp in a stage.
import * as THREE from '../vendor/three.module.min.js';
import { GFX_TUNE } from './tiers.js';
import { toColor, toVec3, SHADOW_U } from './shared.js';

const V = new THREE.Vector3(), F = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4(), MI = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), PL = new THREE.Plane(), DOWN = new THREE.Vector3(0, -1, 0);

export class SunShadows {
  constructor(scene) {
    this.scene = scene;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.name = 'gfx:sun';
    this.far = new THREE.DirectionalLight(0xffffff, 0); this.far.name = 'gfx:sun-far';
    scene.add(this.sun, this.sun.target, this.far.target);
    this.frame = 0; this.cascades = 0;
  }
  setTier(q) {
    this.cascades = q.shadows ? Math.max(1, q.cascades) : 0;
    for (const l of [this.sun, this.far]) {
      l.shadow.map?.dispose(); l.shadow.map = null;
      l.shadow.mapSize.set(q.shadows || 512, q.shadows || 512);
      l.shadow.autoUpdate = false; l.shadow.needsUpdate = true;
    }
    this.sun.castShadow = this.cascades > 0; this.far.castShadow = this.cascades > 1;
    if (this.cascades > 1) this.scene.add(this.far); else this.far.removeFromParent();
    this.size = q.shadows || 512; this.force = true; this.hard = q.level >= 2 && !!q.taa; SHADOW_U.value.w = 0; SHADOW_U.value.x = 0;
  }
  // cut: a height above which nothing casts (ceilings and beams of a room lit through its roof).
  fit(l, center, R, dir, reach, cut = null) {
    const s = l.shadow, cam = s.camera, depth = reach;
    if (cam.right !== R || cam.far !== depth + R * 1.5 || s.cut) { cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R; cam.near = 0.1; cam.far = depth + R * 1.5; cam.updateProjectionMatrix(); s.cut = false; }
    // snap to texels in light space so edges hold still as the view moves
    M.lookAt(Z, V.copy(dir).negate(), Math.abs(dir.y) > 0.99 ? F.set(0, 0, 1) : UP); MI.copy(M).invert();
    const texel = 2 * R / this.size;
    C.copy(center).applyMatrix4(MI); C.x = Math.round(C.x / texel) * texel; C.y = Math.round(C.y / texel) * texel; C.applyMatrix4(M);
    l.target.position.copy(C); l.position.copy(C).addScaledVector(dir, depth);
    l.updateMatrixWorld(); l.target.updateMatrixWorld();
    let range = cam.far - cam.near;
    if (cut !== null) {
      // lay the near plane flat at that height
      s.updateMatrices(l);
      PL.set(DOWN, cut).applyMatrix4(cam.matrixWorldInverse);
      const n = PL.normal; let far = 1;
      for (const x of [-R, R]) for (const y of [-R, R]) far = Math.max(far, n.x * x + n.y * y - n.z * cam.far + PL.constant);
      const k = 2 / far, e = cam.projectionMatrix.elements;
      e[2] = n.x * k; e[6] = n.y * k; e[10] = n.z * k; e[14] = PL.constant * k - 1;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      range = far / Math.max(-n.z, 0.2); s.cut = true;
    }
    s.bias = -(texel * 1.2) / range; s.normalBias = texel * 1.6;
    s.grow = range / (2 * R); s.half = R;
    s.needsUpdate = true;
  }
  // focus: point of interest. scale: size of the hero relative to a person.
  // room: { floor, ceiling } around the focus, for lighting indoors.
  update(cam, dir, L, focus, scale = 1, force = false, room = null) {
    this.frame++;
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    if (!this.cascades) { this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(dir, 80); return; }
    const inside = L.interior, two = this.cascades > 1;
    const k = Math.min(8, Math.max(0.6, scale));
    let near = inside ? GFX_TUNE.shadowIndoorM * 0.6 : GFX_TUNE.shadowNearM * k;
    let far = inside ? GFX_TUNE.shadowIndoorM * 2 : GFX_TUNE.shadowFarM * k;
    if (L.shadowRange) { far = L.shadowRange; near = Math.min(near, far * 0.4); }
    // a camera far from its subject needs a wider near map
    const dist = cam.position.distanceTo(focus);
    near = Math.max(near, Math.min(far * 0.6, Math.ceil(dist * 0.9 / 4) * 4));
    if (!two) near = Math.min(far, near * 2.2);
    // Indoors nothing above head height casts, so a roof never blacks out the room.
    // With full shadow strength the whole building takes part.
    const open = !inside || L.shadow >= 0.99;
    let reach = open ? 90 * Math.min(k, 3) + near : L.shadowReach || 40, cut = null;
    if (!open && !L.shadowReach) {
      const fl = room ? room.floor : focus.y - 1.2, head = room?.ceiling ?? 6;
      cut = fl + Math.min(GFX_TUNE.shadowIndoorCutM * Math.max(k, 0.6) + Math.max(0, head - 6) * 0.5, head * 0.78);
    }
    // softer-edged shadows indoors can afford to be firmer
    const firm = inside && this.hard && L.shadow > 0.2 ? L.shadow + (1 - L.shadow) * (this.firm || 0) : L.shadow;
    for (const l of [this.sun, this.far]) { l.shadow.intensity = firm; l.shadow.radius = L.soft * (this.size / 2048) * 1.2 + 0.6; }
    const c = new THREE.Vector3().copy(cam.position).addScaledVector(fwd, Math.min(dist, near) * 0.5 + near * 0.25);
    c.lerp(focus, 0.35);
    this.fit(this.sun, c, near, dir, reach, cut);
    if (two && (force || this.force || this.frame % GFX_TUNE.shadowFarEvery === 0 || !this.far.shadow.map)) {
      const f = new THREE.Vector3().copy(cam.position).addScaledVector(fwd, far * 0.55); f.y = focus.y;
      this.fit(this.far, f, far, dir, open ? reach + far : cut !== null ? reach + far : reach * 1.5, cut);
    }
    this.force = false;
    this.reach = two ? far : near;
    // angular size of the source: the sun is small, a window or an overcast sky is broad
    // pools of sun under a canopy keep their shape
    const woods = 1 + (GFX_TUNE.penumbraWoods - 1) * Math.min(1, Math.max(L.gaps || 0, L.dapple || 0) * 2);
    const spread = (inside ? GFX_TUNE.penumbraIn : GFX_TUNE.penumbra) * Math.min(3, Math.max(0.5, L.soft / 1.6)) * woods * (L.penumbra ?? 1);
    const a = this.sun.shadow, b = this.far.shadow;
    SHADOW_U.value.y = (a.grow || 0) * spread; SHADOW_U.value.z = (b.grow || 0) * spread;
    if (this.hard) SHADOW_U.value.w = spread > 0 ? Math.min(GFX_TUNE.penumbraMaxM * k * (inside ? 2 : 1) * (0.5 + 0.5 * woods) * Math.min(1.6, Math.max(0.7, L.soft / 1.6)), a.half * 0.06) / (2 * a.half) : 0;
  }
}

// ------------------------------------------------------------------ lamps
const KINDS = {
  candle: { color: '#ffb060', intensity: 3, range: 6, flicker: 0.25 },
  torch: { color: '#ff9040', intensity: 14, range: 12, flicker: 0.35 },
  fire: { color: '#ff8030', intensity: 30, range: 16, flicker: 0.4 },
  lamp: { color: '#ffc880', intensity: 16, range: 14, flicker: 0.04 },
  lantern: { color: '#ffb868', intensity: 10, range: 10, flicker: 0.12 },
  window: { color: '#ffe8c8', intensity: 20, range: 14, flicker: 0 },
  magic: { color: '#e080ff', intensity: 12, range: 10, flicker: 0.15 },
  moon: { color: '#90b0ff', intensity: 14, range: 16, flicker: 0 },
};

// Stands in for a light. Move it, parent it, change color / intensity / distance, hide or remove it.
export class Lamp extends THREE.Object3D {
  constructor(d, pool) {
    super();
    const K = KINDS[d.kind] || (KINDS[d.type]) || {};
    this.isLamp = true; this.pool = pool; this.def = d;
    this.spot = d.type === 'spot' || d.type === 'SpotLight' || d.type === 'spotlight' || (!d.type && !!d.target);
    this.color = toColor(d.color ?? K.color ?? 0xffd8a0);
    this.intensity = d.intensity ?? K.intensity ?? 20;
    this.distance = d.range ?? d.distance ?? K.range ?? (this.spot ? 20 : 15);
    this.angle = d.angle > 1.6 ? d.angle * Math.PI / 180 : d.angle ?? 0.6; this.penumbra = d.penumbra ?? 0.5; this.decay = d.decay ?? 2;
    this.flicker = d.flicker === true ? 0.3 : +(d.flicker ?? K.flicker ?? 0) || 0;
    this.wantsShadow = !!d.shadow; this.noShadow = d.shadow === false; this.haze = d.haze ?? 1; this.priority = d.priority ?? 1; this.fixedGain = d.gain === false || d.always;
    this.castShadow = false;
    toVec3(d.pos || d.position || [0, 0, 0], this.position);
    this.target = new THREE.Object3D();
    if (d.target) toVec3(d.target, this.target.position);
    else if (d.dir) this.target.position.copy(this.position).add(toVec3(d.dir).normalize().multiplyScalar(5));
    else this.target.position.copy(this.position).add(new THREE.Vector3(0, -5, 0));
    this.seed = (pool.serial++ * 7.31) % 100; this.w = 0; this.slot = null; this.world = new THREE.Vector3(); this.aim = new THREE.Vector3(); this.out = 0;
    this.follow = d.follow || null;
    if (d.parent?.isObject3D) { d.parent.add(this); d.parent.add(this.target); }
  }
  get range() { return this.distance; } set range(v) { this.distance = v; }
  set(p) {
    if (p.pos) toVec3(p.pos, this.position); if (p.target) toVec3(p.target, this.target.position); if (p.color !== undefined) toColor(p.color, this.color);
    for (const k of ['intensity', 'angle', 'flicker', 'penumbra', 'visible']) if (p[k] !== undefined) this[k] = p[k];
    if (p.range !== undefined) this.distance = p.range;
    return this;
  }
  remove(...kids) { if (kids.length) return super.remove(...kids); this.dead = true; this.pool.drop(this); super.removeFromParent(); this.target.removeFromParent(); }
  // Object3D.add() detaches through here first, so decide on the next microtask whether the lamp was moved or dropped.
  removeFromParent() { super.removeFromParent(); queueMicrotask(() => { if (!this.parent && !this.dead) this.remove(); }); return this; }
  dispose() { this.remove(); }
}

// Is a wall standing between two points? Furniture and the fitting a lamp sits in do not count.
function walled(world, a, b) {
  const d = [b.x - a.x, b.y - a.y, b.z - a.z], len = Math.hypot(d[0], d[1], d[2]);
  if (len < 1.5) return false;
  const n = d.map(v => v / len), o = [a.x, a.y, a.z]; let gone = 0;
  for (let i = 0; i < 3; i++) {
    const h = world.ray(o, n, len - gone - 0.6, 'cam');
    if (!h || !h.solid) return false;
    const s = h.solid, tall = s.y1 - s.y0, wide = s.kind === 'cyl' ? s.r * 2 : Math.max(s.hx, s.hz) * 2;
    if ((tall > 2.2 && wide > 2.5 && s.kind !== 'cyl') || s.tag === 'ceiling' || (wide > 6 && tall < 1.5)) return true;
    const adv = h.t + 0.5; gone += adv; if (gone > len - 1) return false;
    o[0] += n[0] * adv; o[1] += n[1] * adv; o[2] += n[2] * adv;
  }
  return false;
}

const flick = (t, s) => 0.5 * Math.sin(t * 11 + s) * Math.sin(t * 7.3 + s * 2) + 0.3 * Math.sin(t * 23 + s * 3) + 0.4 * Math.sin(t * 3.1 + s * 5);

export class LightPool {
  constructor(scene) { this.scene = scene; this.lamps = []; this.flashes = []; this.slots = []; this.serial = 0; this.since = 1; this.gain = 1; this.world = null; this.reach = 1; this.share = 1; this.lastFlash = -9; this.clock = 0; }
  setTier(q) {
    for (const s of this.slots) { s.l.removeFromParent(); s.l.target?.removeFromParent(); s.l.dispose?.(); if (s.lamp) s.lamp.slot = null; }
    this.slots = [];
    const add = (l, spot, shadow) => { l.name = 'gfx:lamp'; this.scene.add(l); if (l.target) this.scene.add(l.target); this.slots.push({ l, spot, shadow, lamp: null }); };
    for (let i = 0; i < q.lights; i++) add(new THREE.PointLight(0xffffff, 0, 10, 2), false, false);
    for (let i = 0; i < (q.spots || 0); i++) {
      const l = new THREE.SpotLight(0xffffff, 0, 10, 0.6, 0.5, 2), sh = i < (q.shadowLights || 0) && !q.lampShadows;
      if (sh) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.03; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; l.shadow.camera.near = 0.3; }
      add(l, true, sh);
    }
    this.since = 1;
  }
  add(d) { if (Array.isArray(d)) d = { pos: d }; const l = new Lamp(d || {}, this); this.lamps.push(l); this.since = 1; return l; }
  drop(l) { const i = this.lamps.indexOf(l); if (i >= 0) this.lamps.splice(i, 1); if (l.slot) { l.slot.lamp = null; l.slot.l.intensity = 0; l.slot = null; } this.since = 1; }
  take() { const all = this.lamps; for (const l of all) { if (l.slot) { l.slot.lamp = null; l.slot.l.intensity = 0; } l.slot = null; l.w = 0; } this.lamps = []; this.flashes = []; this.want = null; return all; }
  give(all) { this.lamps = all.filter(l => !l.dead); this.since = 1; }

  flash(pos, color, intensity, dur, range, safety = 1) {
    if (safety <= 0) return;
    // no more than three bright flashes a second
    if (this.clock - this.lastFlash < GFX_TUNE.flashMinGapSec && this.flashes.length) intensity *= 0.3; else this.lastFlash = this.clock;
    if (this.flashes.length > 4) this.flashes.shift();
    this.flashes.push({ pos: toVec3(pos), color: toColor(color), i: Math.min(intensity, 200) * safety, t: 0, dur: Math.max(0.05, dur), range });
  }

  live(l) {
    if (!l.visible || l.intensity <= 0) return false;
    if (l.parent) { let o = l; while (o.parent) { if (!o.visible) return false; o = o.parent; } if (o !== this.scene) return false; l.getWorldPosition(l.world); }
    else if (l.follow) { const o = l.follow.root || l.follow; if (o.isObject3D) { if (!o.visible) return false; o.getWorldPosition(l.world).add(l.position); } else if (o.pos) { if (o.visible === false || o.gone) return false; l.world.fromArray(o.pos).add(l.position); } }
    else l.world.copy(l.position);
    return true;
  }

  assign(cam, focus, snap) {
    const cand = [];
    cam.getWorldDirection(F);
    for (const l of this.lamps) {
      if (!this.live(l)) { l.score = 0; continue; }
      V.subVectors(l.world, cam.position); const d = V.length(), along = V.dot(F);
      if (along < -l.distance) { l.score = 0; continue; }
      const df = l.world.distanceTo(focus), near = Math.max(0, Math.min(d, df + 2) - l.distance * 0.5);
      l.score = l.priority * Math.sqrt(l.intensity) * l.distance / (4 + near * near * 0.15 + near) * (l.slot ? 1.25 : 1);
      cand.push(l);
    }
    cand.sort((a, b) => b.score - a.score);
    // lamps behind a wall would only shine through it
    for (const l of cand) l.hidden = false;
    if (this.world && cand.length) {
      for (const l of cand.slice(0, this.slots.length * 2 + 2)) {
        l.hidden = !l.spot && !l.def.through && l.def.kind !== 'window' && walled(this.world, l.world, this.eye || cam.position) && walled(this.world, l.world, cam.position);
        if (l.hidden) l.score *= 0.15;
      }
      cand.sort((a, b) => b.score - a.score);
    }
    const want = new Set();
    const free = { p: this.slots.filter(s => !s.spot).length - (this.flashes.length ? 1 : 0), s: this.slots.filter(s => s.spot).length };
    for (const l of cand) { const k = l.spot && free.s > 0 ? 's' : 'p'; if (free[k] > 0) { free[k]--; want.add(l); l.as = k; } }
    for (const s of this.slots) if (s.lamp && (!want.has(s.lamp) || (s.lamp.as === 's') !== s.spot)) { s.lamp.leaving = true; if (snap) this.release(s); }
    for (const l of want) l.leaving = false;
    this.want = want;
  }
  release(s) { if (s.lamp) { s.lamp.slot = null; s.lamp.w = 0; s.lamp = null; } s.l.intensity = 0; }

  update(dt, time, cam, focus, snap, calm = 1) {
    this.clock += dt; this.since += dt;
    for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.t += dt; if (f.t >= f.dur) { this.flashes.splice(i, 1); this.since = 1; } }
    if (this.flashes.length && !this.hadFlash) this.since = 1;
    this.hadFlash = this.flashes.length > 0;
    if (snap || this.since >= GFX_TUNE.lightResortSec) { this.since = 0; this.assign(cam, focus, snap); }
    const step = snap ? 1 : dt / GFX_TUNE.lightFadeSec;
    let flashSlot = null;
    if (this.flashes.length) {
      const pts = this.slots.filter(s => !s.spot);
      flashSlot = pts.find(s => !s.lamp) || pts.sort((a, b) => a.lamp.score - b.lamp.score)[0] || null;
      if (flashSlot) this.release(flashSlot);
    }
    for (const s of this.slots) if (s.lamp) {
      const l = s.lamp;
      if (!this.live(l)) { this.release(s); continue; }
      l.w = Math.min(1, Math.max(0, l.w + (l.leaving ? -step : step)));
      if (l.leaving && l.w <= 0) this.release(s);
    }
    if (this.want) for (const l of this.want) {
      if (l.slot || l.dead) continue;
      const opts = this.slots.filter(s => !s.lamp && s !== flashSlot && s.spot === (l.as === 's'));
      const s = opts.find(o => o.shadow === l.wantsShadow) || opts[0];
      if (!s) continue;
      s.lamp = l; l.slot = s; l.w = snap || !this.warm ? 1 : 0; if (s.shadow) s.l.shadow.needsUpdate = true;
      this.live(l);
    }
    this.warm = true;
    for (const s of this.slots) {
      const L = s.l, l = s.lamp;
      if (s === flashSlot) {
        const f = this.flashes.reduce((a, b) => (b.i * (1 - b.t / b.dur) > a.i * (1 - a.t / a.dur) ? b : a));
        const k = 1 - f.t / f.dur; L.position.copy(f.pos); L.color.copy(f.color); L.intensity = f.i * k * k; L.distance = f.range; L.decay = 2; continue;
      }
      if (!l) { L.intensity = 0; continue; }
      const fl = l.flicker ? 1 + flick(time, l.seed) * l.flicker * calm : 1;
      l.veil = snap || l.veil === undefined ? (l.hidden ? 0.3 : 1) : l.veil + ((l.hidden ? 0.3 : 1) - l.veil) * Math.min(1, step);
      l.out = l.intensity * l.w * fl * l.veil * (l.fixedGain ? 1 : this.gain);
      L.position.copy(l.world); L.color.copy(l.color); L.intensity = l.out * (l.baked ? this.share : 1); L.distance = l.distance * (s.spot || l.fixedGain ? 1 : this.reach); L.decay = l.decay;
      if (s.spot) {
        if (l.target.parent) l.target.getWorldPosition(L.target.position); else if (l.parent && !l.def.target) L.target.position.copy(l.world).add(V.subVectors(l.target.position, l.position)); else L.target.position.copy(l.target.position);
        L.angle = l.angle; L.penumbra = l.penumbra;
        if (s.shadow) { L.shadow.intensity = l.wantsShadow ? 1 : 0; if (l.wantsShadow) L.shadow.needsUpdate = true; }
      }
    }
  }
}
