// The 3D stage: current set, people, markers, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/render.js';
import { buildSet } from './gfx/sets.js';
import { loadLibrary, model, modelSize, dispose } from './gfx/build.js';
import { loadFoliage, Particles, PK } from './gfx/nature.js';
import { Actor, loadClips, loadFaces, spoken } from './gfx/actors.js';
import { settled, U } from './gfx/materials.js';
import * as Marks from './gfx/marks.js';
import { loadVistas } from './gfx/vista.js';
import { ext, extAll } from './gfx/ext/index.js';
import { T, FEEL } from '../core/tuning.js';
import { clamp, damp, dampAngle, smooth } from '../core/util.js';
import { inside } from '../core/nav.js';
import { Contacts, loadDecals } from './gfx/dress.js';

const V = () => new THREE.Vector3();
const _a = V(), _b = V();

export class World {
  constructor(canvas, tier) {
    this.R = new Renderer(canvas, tier); this.scene = this.R.scene; this.cam = this.R.camera;
    this.actors = new Set(); this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.fx = new Particles(); this.scene.add(this.fx.root);
    this.orbit = { yaw: Math.PI, pitch: 0.22, dist: T.camDistM, idle: 9 }; this.look = V(); this.cpos = V(); this.trauma = 0; this.shake = 1; this.flashK = 1; this.motion = 1;
    this.time = 0; this.blend = 1; this.shot = null; this.fovAdd = 0; this.tracers = []; this.marks = [];
    this.fill = { x: 0, y: 0, z: 0, color: 0xffe8d0, power: 0, range: 9, pri: 1e6, quiet: true };
    this.contacts = new Contacts(); this.scene.add(this.contacts.mesh); this.casters = [];
  }
  async load() { loadFaces(); loadVistas(); await Promise.all([loadLibrary(), loadFoliage(), loadClips(), loadDecals(), extAll('load')]); }
  // A recorded line for an actor's face to perform: actor.say(world.spoken(pack, cue, seconds)).
  spoken(key, cue, at) { return spoken(key, cue, at); }

  async setStage(spec) {
    const key = JSON.stringify([spec.set, spec.v, spec.era, spec.seed, !!spec.arena, this.R.tier]);
    if (this.key === key && this.set) return this.set;
    this.clearStage();
    const S = this.set = buildSet(spec); this.key = key; this.spec = spec;
    this.scene.add(S.root); void S.block;
    for (const f of S.fx) this.fx.emit(...f);
    this.fx.weather(S.weather || null); this.fx.ground = S.swim ? null : S.floorAt;
    this.R.setLamps(S.dark ? [this.fill, ...S.lamps] : S.lamps); this.fill.power = S.dark ? (S.indoor ? 2.5 : spec.arena ? 16 : 8) : 0; this.fill.range = S.indoor ? 9 : 16; this.fill.color = S.indoor ? 0xffe8d0 : 0xb8ccff;
    await this.R.setLook(S.grade); await settled(); await settled();
    if (this.set === S) this.R.setField(S, [this.fx.root, this.dyn, this.contacts.mesh]);
    await extAll('stage', this, S); await settled();
    this.fx.warm(3, _a.set(S.spawn.x, 2, S.spawn.z));
    return S;
  }
  clearStage() {
    ext('clear', this);
    this.clearDyn();
    if (this.set) { this.set.dispose(); this.set = null; this.key = null; }
    this.fx.clear(); this.fx.ground = null; this.R.setLamps([]); this.R.setField(null);
  }
  clearDyn() {
    for (const a of this.actors) a.dispose(); this.actors.clear();
    for (const c of [...this.dyn.children]) dispose(c);
    this.tracers = []; this.casters = []; this.R.lens.play = 1; this.R.lens.k = 0; this.fx.add.list = []; this.fx.marks.list = []; U.uCut.value.w = 0; this.shot = null; this.talkFov = 0; this.trauma = 0; this.R.fx.hurt = 0; this.R.fx.flash = 0; this.R.fx.dof = 0;
  }
  setTier(t) {
    this.R.setTier(t); this.scene.remove(this.fx.root); dispose(this.fx.root); this.fx = new Particles(); this.scene.add(this.fx.root); extAll('load');
  }
  h(x, z) { return this.set ? this.set.height(x, z) : 0; }

  actor(look, x, z, yaw = 0) {
    const a = new Actor(look); a.place(x, this.h(x, z), z, yaw); this.scene.add(a.root); this.actors.add(a); return a;
  }
  drop(a) { if (a) { a.dispose(); this.actors.delete(a); } }
  prop(name, x, z, ry = 0, s = 1, y = 0) { const m = model(name); m.position.set(x, this.h(x, z) + y, z); m.rotation.y = ry; m.scale.setScalar(s); this.dyn.add(m); if (!y) this.cast(m, name, s); return m; }
  // soft shadow on the ground beneath a moving or loose object
  cast(o, name, s = 1, ground = null) { const [w, , d] = modelSize(name); this.casters.push({ o, hw: w * s * 0.4, hd: d * s * 0.4, ground }); return o; }
  add(o) { this.dyn.add(o); return o; }

  // a column of light with a ring on the ground
  drape() { const S = this.set; return S?.land && !S.swim ? S.floorAt : null; }
  beacon(x, z, color = 0xffc860, o = {}) { return this.add(Marks.beacon(x, this.h(x, z) + 0.05, z, color, o, this.drape())); }
  disc(x, z, r, color = 0xff3020) { return this.add(Marks.disc(x, this.h(x, z) + 0.08, z, r, color, this.drape())); }
  pool(g, color, r) { return Marks.glint(g, color, r); }
  cone(r, deg, color = 0xffe0a0) { return this.add(Marks.cone(r, deg, color)); }
  remove(o) { if (o) dispose(o); }

  // a streak of light turned to face the camera, brightest at its head
  tracer(x0, y0, z0, x1, y1, z1, color = [6, 4, 1.5]) {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), len = d.length() || 1;
    a.lerp(b, Math.max(0, 1 - 14 / len) * 0.6);
    const side = p => { const s = d.clone().cross(_a.subVectors(p, this.cam.position)).normalize(); return s.multiplyScalar(0.012 + _a.length() * 0.0008); };
    const sa = side(a), sb = side(b), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([a.x - sa.x, a.y - sa.y, a.z - sa.z, a.x + sa.x, a.y + sa.y, a.z + sa.z, b.x + sb.x, b.y + sb.y, b.z + sb.z, b.x - sb.x, b.y - sb.y, b.z - sb.z], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 1, 1, 1, 1, 1, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const l = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), vertexColors: true, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    l.userData.own = true; l.renderOrder = 12; this.dyn.add(l); this.tracers.push({ l, t: 0.07 });
    this.fx.muzzle(x0, y0, z0);
  }
  sparks(x, y, z, c = [5, 3, 1], n = 10) { this.fx.burst(x, y, z, n, { k: PK.spark, speed: 6, s: 0.025, s1: 0.01, life: 0.35, c, g: 9 }); }
  dust(x, y, z, n = 6, c = [0.35, 0.3, 0.25]) { this.fx.burst(x, y, z, n, { k: PK.smoke, speed: 1.5, up: 0.2, s: 0.3, s1: 0.9, life: 0.9, c, a: 0.4, drag: 2 }); }
  glint(x, y, z, c = [4, 3, 1.2]) { this.fx.burst(x, y, z, 16, { speed: 3, up: 0.3, s: 0.05, life: 0.7, c, drag: 2, g: -1 }); this.fx.spawn({ x, y, z, s: 0.3, s1: 0.8, life: 0.3, c, a: 0.15 }); }
  kick(t) { this.trauma = Math.min(1, this.trauma + t); }
  clearCut() { U.uCut.value.w = 0; }
  flash(v, c = 0xffffff) { this.R.fx.flash = Math.max(this.R.fx.flash, v * this.flashK); this.R.fx.flashCol.set(c); }

  // ------------------------------------------------------------ camera
  snapCam(x, z, yaw, free = false) { this.orbit.yaw = free && this.set && !this.set.indoor ? this.clearYaw(x, this.h(x, z) + T.camHeightM, z, yaw, Math.min(T.camDistM, this.set.indoor ? this.set.camMax : 99)) : yaw; this.orbit.pitch = 0.2; this.look.set(x, this.h(x, z) + T.camHeightM, z); this.cut = true; }
  turn(dx, dy) { if (!dx && !dy) return; this.orbit.yaw -= dx; this.orbit.pitch = clamp(this.orbit.pitch + dy, T.camPitchMin, T.camPitchMax); this.orbit.idle = 0; }
  // keep the camera out of walls and tall props
  reach(from, dir, dist, fine = false) {
    const S = this.set; if (!S) return dist;
    let d = dist;
    if (S.indoor) {
      const B = S.bounds, m = 0.15;
      for (const [o, v, lo, hi] of [[from.x, dir.x, B.x0 - m, B.x1 + m], [from.z, dir.z, B.z0 - m, B.z1 + m], [from.y, dir.y, 0.3, (S.ceil || 4) - 0.3]]) {
        if (v > 1e-4) d = Math.min(d, (hi - o) / v); else if (v < -1e-4) d = Math.min(d, (lo - o) / v);
      }
    }
    for (let t = 0.6; t < d; t += 0.3) {
      const x = from.x + dir.x * t, y = from.y + dir.y * t, z = from.z + dir.z * t;
      if (y < (S.solidAt || S.height)(x, z) + 0.3) return Math.max(0.8, t - 0.3);
      const up = y - S.height(x, z);
      for (const c of S.cols) {
        if (c.tree || Math.abs(c.x - x) > 40 || Math.abs(c.z - z) > 40) continue;
        const big = c.r === undefined ? c.hw * c.hd > 0.6 : c.r > 0.5;
        if (big && up < (c.tall || (c.low ? 1 : 6)) + 0.15 && inside(c, x, z, 0.15)) return Math.max(1, t - 0.4);
      }
    }
    { const hit = S.block.cast(from, dir, d, 0.7, fine); if (hit < d) d = hit - 0.3; }
    return Math.max(0.8, d);
  }
  // the nearest heading to `yaw` from which the camera has room behind the subject
  clearYaw(x, y, z, yaw, dist) {
    const from = V().set(x, y, z), dir = V(), room = a => this.reach(from, dir.set(-Math.sin(a) * 0.98, 0.2, -Math.cos(a) * 0.98), dist);
    if (room(yaw) > dist * 0.7) return yaw;
    let best = yaw, score = -1;
    for (let i = 1; i <= 8; i++) for (const s of [1, -1]) { const a = yaw + s * i * 0.39, k = room(a) / dist - i * 0.04; if (k > score) { score = k; best = a; } }
    return best;
  }
  follow(p, dt, o = {}) {
    const O = this.orbit, S = this.set; O.idle += dt;
    if (o.auto && p.speed > 1 && O.idle > T.camAutoDelayS) O.yaw = dampAngle(O.yaw, p.yaw, T.camAutoPerS * o.auto, dt);
    const want = Math.min(o.dist || T.camDistM, S?.indoor ? S.camMax : 99) * (this.cam.aspect < 1 ? 1.4 : 1);
    O.dist = this.cut ? want : damp(O.dist, want, 4, dt);
    const y = (p.y ?? this.h(p.x, p.z)) + (o.height || T.camHeightM);
    if (this.cut) this.look.set(p.x, y, p.z); else { this.look.x = damp(this.look.x, p.x, T.camFollowPerS, dt); this.look.z = damp(this.look.z, p.z, T.camFollowPerS, dt); this.look.y = damp(this.look.y, y, 6, dt); }
    const cp = Math.cos(O.pitch), fx = Math.sin(O.yaw), fz = Math.cos(O.yaw), sh = (o.shoulder ?? T.camShoulderM) * (this.cam.aspect < 1 ? 0.4 : 1);
    const tgt = _a.set(this.look.x - fz * sh, this.look.y, this.look.z + fx * sh);
    const dir = _b.set(-fx * cp, Math.sin(O.pitch), -fz * cp);
    const d = this.reach(tgt, dir, O.dist);
    this.cur = this.cut || d < this.cur ? d : damp(this.cur, d, 3, dt);
    this.place(V().copy(tgt).addScaledVector(dir, this.cur), tgt.clone(), dt);
    this.R.focus.set(p.x, y - 1, p.z);
    U.uCut.value.set(p.x, y - 0.5, p.z, 1.5);
  }
  // move the camera, easing out of any previous framing
  place(pos, at, dt) {
    if (this.cut) { this.snap = true; this.R.fresh = true; this.cpos.copy(pos); (this.cat ||= V()).copy(at); this.blend = 1; this.cut = false; }
    else if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / T.talkBlendS); const k = smooth(this.blend); this.cpos.lerpVectors(this.fromP, pos, k); this.cat.lerpVectors(this.fromA, at, k); }
    else { this.cpos.copy(pos); this.cat.copy(at); }
  }
  reframe() { if (!this.cat) return; this.fromP = this.cpos.clone(); this.fromA = this.cat.clone(); this.blend = this.motion > 0.3 ? 0 : 1; }

  project(x, y, z, out = {}) {
    _a.set(x, y, z).project(this.cam); out.x = (_a.x * 0.5 + 0.5) * this.W; out.y = (-_a.y * 0.5 + 0.5) * this.H; out.behind = _a.z > 1; out.on = !out.behind && Math.abs(_a.x) < 1 && Math.abs(_a.y) < 1; return out;
  }
  resize(w, h, dpr, fixed) { this.W = w; this.H = h; this.R.resize(w, h, dpr, fixed); }

  render(dt) {
    this.time += dt;
    for (const a of this.actors) a.update(dt);
    if (this.set) for (const f of this.set.ticks) f(this.time, dt);
    for (const g of this.dyn.children) if (g.userData.beam) Marks.tickBeacon(g, this.time, this.cpos);
    for (const t of this.tracers) { t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.07); if (t.t <= 0) dispose(t.l); }
    this.tracers = this.tracers.filter(t => t.t > 0);
    if (this.cat) {
      this.cam.position.copy(this.cpos); this.cam.lookAt(this.cat);
      this.trauma = Math.max(0, this.trauma - T.traumaDrainPerS * dt);
      const s = this.trauma * this.trauma * this.shake * T.shakeMaxDeg * Math.PI / 180;
      if (s > 0) { this.cam.rotateX(Math.sin(this.time * 47) * s); this.cam.rotateY(Math.sin(this.time * 39 + 1) * s); this.cam.rotateZ(Math.sin(this.time * 31 + 2) * s); }
    }
    const base = this.cam.aspect < 1 ? 68 : T.fovDeg, fov = (this.fov || this.talkFov || base) + this.fovAdd * this.motion;
    if (Math.abs(fov - this.cam.fov) > 0.01) { this.cam.fov = dt && !this.snap ? damp(this.cam.fov, fov, 6, dt) : fov; this.cam.updateProjectionMatrix(); }
    this.snap = false;
    const F = this.R.fx; F.flash = damp(F.flash, 0, 8, dt); F.hurt = damp(F.hurt, 0, 3, dt);
    this.fill.x = this.R.focus.x + (this.cam.position.x - this.R.focus.x) * 0.4; this.fill.z = this.R.focus.z + (this.cam.position.z - this.R.focus.z) * 0.4; this.fill.y = this.R.focus.y + (this.set?.indoor ? 2.2 : 3.5);
    this.cam.updateMatrixWorld(); this.fx.flashK = this.flashK; this.fx.update(dt, this.cam.position, this.cam); this.R.flashes = this.fx.flashes;
    ext('tick', this, dt);
    this.groundShadows();
    this.R.render(dt);
  }
  groundShadows() {
    const C = this.contacts, S = this.set; C.begin();
    if (FEEL.contact) {
      const k = this.R.q.shadow ? 0.5 : 0.65, hf = S?.land ? S.floorAt : null, F = S ? S.floorAt : () => 0;
      if (!S?.swim) for (const a of this.actors) {
        if (!a.ready || !a.root.visible || a.state === 'swim' || a.noShadow) continue;
        const g = a.floor ?? F(a.x, a.z), up = a.y - g; if (up > 1.5 || up < -0.5) continue;
        const down = a.state === 'down';
        C.add(a.x, g, a.z, down ? 0.25 : 0.12, down ? 0.6 : 0.12, a.yaw, 0.45, k * (1 - clamp(up / 1.5, 0, 1)), hf);
      }
      if (this.casters.length > 60) this.casters = this.casters.filter(c => c.o.parent);
      for (const c of this.casters) {
        if (!c.o.parent || !c.o.visible || !c.o.parent.visible) continue;
        const p = c.o.getWorldPosition(_a), g = c.ground ?? F(p.x, p.z);
        if (p.y - g < 1) C.add(p.x, g, p.z, c.hw, c.hd, c.o.rotation.y + (c.ry || 0), clamp(Math.min(c.hw, c.hd), 0.25, 0.8), k, hf);
      }
    }
    C.end();
  }
}
export { THREE, model, modelSize, PK };
