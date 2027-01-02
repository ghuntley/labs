// Draws the simulation: camera, people, animals, enemies and effects.
import * as THREE from './three.js';
import { Renderer } from './renderer.js';
import { Fx } from './fx.js';
import { U, LITE } from './materials.js';
import { buildSet } from './sets.js';
import { buildFlight } from './flight.js';
import { instance, MODELS, loadModels, heroMat } from './models.js';
import { loadBody, Figure, LIB } from './actors.js';
import { Hands, loadHands } from './hands.js';
import { fallPlan, P_ } from './ragdoll.js';
import { trimTex, canvasTex } from './assets.js';
import { T, ON, WEAPONS } from '../../core/tuning.js';
import { clamp, damp, lerp, sat, smooth, wrap, rng, hashStr } from '../../core/util.js';

const _l = [0, 0, 0], _v = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color();
const LOOKS = { mercer: { hunch: 0.12 }, sloat: { hunch: 0.1 }, roy: { h: 1.05 }, polokov: { h: 1.03 }, killer: { h: 1.05 } };
export const preload = looks => Promise.all([loadModels(), loadHands(), ...looks.map(l => loadBody(l).catch(() => null))]);

function figure(look, o = {}) {
  const def = LIB.bodies.get(look) || LIB.bodies.get('civ1'); if (!def) return null;
  const f = new Figure(def, { ...LOOKS[look], ...o }); f.gear = [];
  const gear = (n, bone, x = 0, y = 0, z = 0, s = 1, flip = false) => { const m = instance(n, { wear: 0.6, tint: o.tint }); m.position.set(x, y, z); m.scale.set(flip ? -s : s, s, s); f.bone(bone).add(m); f.gear.push(m); return m; };
  if (o.armor) {
    const t = o.tint; gear('ff_chest', 'chest2', 0, 0.02, 0.02); gear('ff_head', 'head', 0, -0.03, 0.02); gear('ff_hips', 'hips');
    gear('ff_pad', 'uaL', 0.03, 0.02, 0); gear('ff_pad', 'uaR', -0.03, 0.02, 0); gear('ff_gun', 'faR'); gear('ff_arm', 'faL', 0, 0, 0, 1, true);
    for (const s of 'LR') { gear('ff_thigh', 'th' + s); gear('ff_leg', 'sh' + s); }
    f.u.uDye.value.set(0.03, 0.03, 0.03, 1); f.u.uDye2.value.set(0.03, 0.03, 0.03, 1);
  }
  if (o.prop) { const m = instance(o.prop, { wear: 0.2 }); m.rotation.x = 0.18; f.gear.push(m); f.held = f.hold(m); }
  if (o.shade) { f.mat.color.set('#0c0a0a'); f.u.uDye.value.set(0.02, 0.02, 0.02, 1); f.u.uDye2.value.set(0.02, 0.02, 0.02, 1); f.mesh.castShadow = false; }
  return f;
}
// How a struck body falls: away from whoever struck it, toward clear floor, harder after a heavy blow.
function fallOf(L, f, e, sim) {
  const h = e.hit && sim.t - e.hit.t < 1.5 ? e.hit : null, k = f.d.scale || LOOKS[f.look]?.h || 1;
  let from = h?.by === 'me' ? sim.p : h?.by === 'ally' ? sim.allies[0] || f.tgt : f.tgt || sim.p;
  if (!from) from = sim.p;
  let dx = f.x - from.x, dz = f.z - from.z; const d = Math.hypot(dx, dz);
  if (d < 0.1) { dx = -Math.sin(f.yaw); dz = -Math.cos(f.yaw); } else { dx /= d; dz /= d; }
  const knock = Math.hypot(f.kx || 0, f.kz || 0), push = clamp(0.7 + Math.min(h?.k || 30, 80) / 100 + knock * 0.15, 0.7, f.d.shade ? 1.2 : 2.5);
  const vx = e.vx || 0, vz = e.vz || 0, sp = Math.hypot(vx, vz), carry = Math.min(1, 4 / (sp || 1));
  // a body running hard goes on the way it was going
  const running = sp > 3.5 && push < T.fallKnockPush, run = running ? 0.5 : 0;
  const plan = fallPlan(L, f.x, f.z, f.yaw, dx + vx * run, dz + vz * run, { k, push, running, boss: !!f.d.boss && !f.d.armor, heavy: !!f.d.armor, vx: vx * carry, vz: vz * carry, seed: f.id * 31 + (f.hits || 0) });
  return plan && { ...plan, L, heavy: !!f.d.armor };
}
// A fall the story calls for, or a companion going down: backward from where they stand.
function dropOf(L, c, kneeling = false) {
  const plan = fallPlan(L, c.x, c.z, c.yaw, -Math.sin(c.yaw), -Math.cos(c.yaw), { k: LOOKS[c.look]?.h || 1, kneeling, seed: hashStr(String(c.id)) % 9973 + 1 });
  return plan && { ...plan, L };
}
const _fall = [0, 0], _zero = [0, 0, 0, 0], _q = new THREE.Quaternion(), _e = new THREE.Euler();
const dropFig = f => { for (const g of f.gear) g.userData.mat?.dispose(); f.dispose(); };
const dropObj = o => { o.removeFromParent(); o.traverse(c => { if (c.material?.userData.u) c.material.dispose(); }); };

class Animal {
  constructor(kind) {
    this.kind = kind; this.root = new THREE.Group(); this.mat = heroMat({ baked: false, wear: 0.3 });
    this.body = instance(kind, { mat: this.mat }); this.root.add(this.body);
    const n = MODELS[kind]?.marks.neck; this.t = Math.random() * 10; this.yaw = 0; this.pitch = 0; this.ty = 0; this.tp = 0; this.next = 0;
    if (n) { this.head = instance(kind + '_h', { mat: this.mat }); this.head.position.fromArray(n); this.head.rotation.order = 'YXZ'; this.body.add(this.head); }
  }
  update(dt, px, pz) {
    this.t += dt; this.next -= dt;
    const graze = ['sheep', 'horse', 'goat', 'donkey'].includes(this.kind);
    if (this.next <= 0) {
      this.next = 2 + Math.random() * 4; const p = this.root.position, d = Math.hypot(px - p.x, pz - p.z);
      if (d < 5 && Math.random() < 0.7) { this.ty = clamp(wrap(Math.atan2(px - p.x, pz - p.z) - this.root.rotation.y), -1, 1); this.tp = -0.05; }
      else if (graze && Math.random() < 0.4) { this.ty = 0; this.tp = this.kind === 'horse' || this.kind === 'donkey' ? 1.0 : 0.8; }
      else { this.ty = (Math.random() - 0.5) * (this.kind === 'owl' ? 2.4 : 1.2); this.tp = (Math.random() - 0.3) * 0.3; }
    }
    const k = this.kind === 'owl' || this.kind === 'ostrich' ? 9 : 3;
    this.yaw = damp(this.yaw, this.ty, k, dt); this.pitch = damp(this.pitch, this.tp, k, dt);
    if (this.head) this.head.rotation.set(this.pitch + Math.sin(this.t * (this.tp > 0.5 ? 7 : 1.3)) * 0.03, this.yaw, 0);
    this.body.scale.set(1 + Math.sin(this.t * 2) * 0.008, 1 + Math.sin(this.t * 2) * 0.006, 1);
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); }
}

export class View {
  constructor(canvas, tier) {
    this.R = new Renderer(canvas, tier); this.q = this.R.q;
    this.world = new THREE.Group(); this.R.scene.add(this.world);
    this.fx = new Fx(this.R.scene, this.q.parts); this.fx.group.userData.noRefl = true; this.fx.light = (x, y, z, out) => this.airLight(x, y, z, out);
    this.opt = { shake: 1, flash: 1, fov: T.fovDeg, motion: 1, dof: 1 };
    this.ents = new Map(); this.launched = new WeakMap(); this.things = new Map(); this.stones = []; this.t = 0; this.trauma = 0; this.hurtK = 0; this.flashK = 0; this.stop = 0; this.slow = 0; this.fade = 1; this.fadeTo = 0;
    this.camY = 0; this.fovK = 1; this.roll = 0; this.lookDX = 0; this.lookDY = 0; this.lights = []; this.r = rng(5); this.gen = 0;
    this.mood = { dark: 0, decay: 0, bloom: 0, xray: 0, dim: 0, silence: 0 };
    const tex = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(10,8,6,0.95)'); g.addColorStop(0.4, 'rgba(20,16,12,0.7)'); g.addColorStop(1, 'rgba(20,16,12,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), this.q.detail ? T.decalMax : 40);
    this.decals.count = 0; this.decals.frustumCulled = false; this.decals.userData.noRefl = true; this.R.scene.add(this.decals); this.di = 0;
    this.dummy = new THREE.Object3D();
  }
  async init() { await preload([]); this.hands = new Hands(this.R); }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); }

  clear() {
    for (const e of this.ents.values()) this.drop(e); this.ents.clear();
    for (const o of this.things.values()) dropObj(o); this.things.clear();
    for (const s of this.stones) s.visible = false;
    this.K?.dispose(); this.K = null; this.fx.clear(); this.decals.count = 0; this.di = 0; this.lights = []; this.R.extra = []; this.R.lamps = [];
    for (const k in this.mood) this.mood[k] = 0; U.uDecay.value = 0; U.uTorch.value.w = 0; this.trauma = this.hurtK = this.flashK = this.stop = this.slow = 0;
  }
  // How many bodies lie fallen, and how many of those have gone astray.
  fallen() { let n = 0, astray = 0; for (const e of this.ents.values()) { const r = e.f?.rag; if (r) { n++; if (!r.sound) astray++; } } return [n, astray]; }
  drop(e) { e.loose?.o.removeFromParent(); if (e.f) dropFig(e.f); if (e.a) e.a.dispose(); if (e.o) dropObj(e.o); }
  async load(L, mood, looks = [], flight = null, who = 'rick') {
    const gen = ++this.gen;
    await preload(looks);
    const K = flight ? await buildFlight(flight, mood, this.q) : await buildSet(L, mood, this.q);
    if (gen !== this.gen) { K.dispose(); return false; }
    this.clear(); this.K = K; this.L = L; this.R.scene.add(K.group); this.R.lamps = K.lamps;
    await this.R.setLook(K.look);
    if (flight) this.R.sun.castShadow = false;
    this.hands.wear(who); this.snap = true; this.base = { bake: U.uBake.value, glow: U.uGlow.value, env: this.R.scene.environmentIntensity };
    const keep = new Set(); K.group.traverse(o => { if (o.material) for (const k of ['map', 'normalMap']) if (o.material[k]) keep.add(o.material[k]); });
    for (const l of looks) { const b = LIB.bodies.get(l); if (b) { keep.add(b.map); keep.add(b.nrm); } }
    keep.add(this.hands.skin.map); keep.add(this.hands.skin.normalMap); keep.add(this.hands.skin.roughnessMap); keep.add(this.hands.cloth.map);
    trimTex(keep);
    return true;
  }

  // ------------------------------------------------------------ helpers
  lightFor(x, y, z, min = 0) {
    const K = this.K; K.lightAt(x, y, z, _l);
    const pk = Math.max(_l[0], _l[1], _l[2]), knee = 2.4;
    if (pk > knee) { const q = (knee + (pk - knee) / (1 + (pk - knee) / knee)) / pk; for (let i = 0; i < 3; i++) _l[i] *= q; }
    const m = (_l[0] + _l[1] + _l[2]) / 3; for (let i = 0; i < 3; i++) _l[i] = (_l[i] + (m - _l[i]) * 0.3) * (1 - this.mood.dark * 0.8);
    const tw = U.uTorch.value.w;
    if (tw > 0) { const c = this.R.cam.position; _d.set(x - c.x, y - c.y, z - c.z); const d = _d.length(), s = smooth((_d.dot(U.uTorchD.value) / (d || 1) - 0.8) / 0.15) * tw * Math.min(1.6, 4 / (1 + d * d * 0.07)); _l[0] += s; _l[1] += s * 0.93; _l[2] += s * 0.82; }
    for (const l of this.lights) { const d = Math.hypot(l.x - x, l.y - y, l.z - z), s = l.k * T.muzzleOnBody * Math.max(0, 1 - d / l.r); _l[0] += l.c[0] * s; _l[1] += l.c[1] * s; _l[2] += l.c[2] * s; }
    const mx = Math.max(_l[0], _l[1], _l[2]); if (mx < min) for (let i = 0; i < 3; i++) _l[i] += (min - mx) * [1, 0.96, 0.92][i];
    return _l;
  }
  // The light that smoke and dust scatter at a point.
  airLight(x, y, z, out) {
    const K = this.K; if (!K) { out[0] = out[1] = out[2] = 1; return out; }
    const c = this.lightFor(x, y, z, 0), sun = this.R.sun, si = K.outdoor ? sun.intensity * 0.22 : 0, F = U.uFill.value, amb = (K.outdoor ? 0.25 : 0.3) * (this.R.scene.environmentIntensity || 0.3) + 0.04;
    const L = [c[0] * 0.3 + sun.color.r * si + F.x + amb, c[1] * 0.3 + sun.color.g * si + F.y + amb, c[2] * 0.3 + sun.color.b * si + F.z + amb];
    const m = (L[0] + L[1] + L[2]) / 3, cap = m > 0.8 ? 0.8 / m : m < 0.3 ? 0.3 / m : 1;
    for (let i = 0; i < 3; i++) out[i] = (L[i] + (m - L[i]) * 0.4) * cap * T.smokeLight;
    return out;
  }
  lightFig(f, x, y, z, min, dt) {
    const c = this.lightFor(x, y + 1.3, z, min); f.u.uLoc.value.set(c[0], c[1], c[2]);
    for (const g of f.gear) g.userData.mat?.userData.u?.uLoc.value.set(c[0] * 0.8 + 0.1, c[1] * 0.8 + 0.1, c[2] * 0.8 + 0.1);
    if (!this.q.lite) {
      this.K.lightDir(x, y + 1.5, z, _d); const p = this.R.cam.position, cx = p.x - x, cz = p.z - z, cl = Math.hypot(cx, cz) || 1;
      _d.x += (cx * 0.6 - cz * 0.7) / cl * 0.6; _d.z += (cz * 0.6 + cx * 0.7) / cl * 0.6; _d.y = Math.max(_d.y, 0.3);
      const l = _d.length(); _d.multiplyScalar(Math.min(1, l * 1.5) * 0.85 / (l || 1)); f.u.uKey.value.lerp(_d, this.snap ? 1 : 1 - Math.exp(-6 * dt));
    }
  }
  flashLight(x, y, z, color, k = 3, r = 7, life = 0.08) {
    if (this.opt.flash <= 0) return; _c.set(color); this.lights.push({ x, y, z, c: [_c.r, _c.g, _c.b], k: k * this.opt.flash, k0: k * this.opt.flash, r, t: life, life });
    if (this.lights.length > 4) this.lights.shift();
  }
  decal(x, y, z, nx, ny, nz, s = 0.12) {
    const d = this.dummy; d.position.set(x + nx * 0.005, y + ny * 0.005, z + nz * 0.005); d.lookAt(x + nx, y + ny, z + nz); d.rotateZ(this.r() * 6); d.scale.setScalar(s); d.updateMatrix();
    this.decals.setMatrixAt(this.di, d.matrix); this.di = (this.di + 1) % this.decals.instanceMatrix.count; this.decals.count = Math.min(this.decals.instanceMatrix.count, this.decals.count + 1); this.decals.instanceMatrix.needsUpdate = true;
  }
  // A sidearm slips from a dead hand and clatters to the floor.
  dropHeld(e, g, dt, t) {
    let d = e.loose;
    if (!d) {
      if (t < T.dropAfterSec) return; // the grip holds for a moment
      const o = g.held; g.root.updateMatrixWorld(true); this.world.attach(o);
      const R = g.rag;
      _d.set(0, 0, 1).applyQuaternion(o.quaternion);
      // it comes to rest on its side, lying the way it pointed
      const rest = new THREE.Quaternion().setFromEuler(_e.set(0, Math.atan2(_d.x, _d.z) + (this.r() - 0.5) * 1.2, Math.PI / 2, 'YXZ')).multiply(_q.setFromEuler(_e.set(-o.children[0].rotation.x, 0, 0)));
      d = e.loose = { o, vx: R.dx * 0.4 + (this.r() - 0.5) * 0.4, vy: 0, vz: R.dz * 0.4 + (this.r() - 0.5) * 0.4, spin: 3 + this.r() * 2, rest, down: false, s: o.scale.x };
    }
    const o = d.o, P = o.position;
    if (!d.down) {
      d.vy -= T.fallGravityMps2 * dt;
      const nx = P.x + d.vx * dt, nz = P.z + d.vz * dt;
      if (this.L.free(nx, nz, 0.1)) { P.x = nx; P.z = nz; } else d.vx = d.vz = 0;
      P.y += d.vy * dt; o.rotateX(d.spin * dt);
      const y = this.L.floorAt(P.x, P.z) + 0.025;
      if (P.y <= y) { P.y = y; if (d.vy < -2.5) { d.vy *= -0.2; d.vx *= 0.5; d.vz *= 0.5; d.spin *= 0.4; } else d.down = true; }
    } else o.quaternion.slerp(d.rest, 1 - Math.exp(-20 * dt));
    const k = sat((6 - t) / 0.5); o.scale.setScalar(d.s * k); o.visible = k > 0.01;
  }
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  muzzleWorld(out) { const m = this.hands.muzzle, k = Math.tan(this.R.cam.fov * Math.PI / 360) / Math.tan(this.R.overCam.fov * Math.PI / 360); return out.set(m.x * k, m.y * k, m.z).applyMatrix4(this.R.cam.matrixWorld); }

  // ------------------------------------------------------------ events
  onSim(e, sim) {
    const fx = this.fx, p = sim.p;
    switch (e.t) {
      case 'fire': {
        const w = WEAPONS[e.id]; this.hands.fire(); this.shake(T.traumaPerShot * (0.4 + w.kickDeg * 0.4));
        const m = this.muzzleWorld(_v);
        if (!w.orb) this.flashLight(m.x, m.y, m.z, e.color, 2.5, 7, 0.07);
        else { const q = sim.orbs[sim.orbs.length - 1]; if (q) this.launched.set(q, [m.x - q.x, m.y - q.y, m.z - q.z, this.r()]); }
        e.ends.forEach((q, i) => {
          if (w.beam) { fx.tracer(m.x, m.y, m.z, q.x, q.y, q.z, e.color, w.wide ? T.beamWidthM * 1.6 : T.beamWidthM, w.wide ? 0.1 : T.beamSec, w.wide ? 2 : 3.5, 0, true); if (q.hit && !w.wide) fx.flash(q.x, q.y, q.z, e.color, 0.3, 0.12, 3); }
          else if (i < 5) { // a short streak somewhere along the first stretch of the path
            const len = Math.hypot(q.x - m.x, q.y - m.y, q.z - m.z) || 1, a = Math.min(0.3, this.r() * 1.5 / len), b = Math.min(1, a + 14 / len);
            fx.tracer(lerp(m.x, q.x, a), lerp(m.y, q.y, a), lerp(m.z, q.z, a), lerp(m.x, q.x, b), lerp(m.y, q.y, b), lerp(m.z, q.z, b), e.color, w.pellets > 1 ? 0.016 : 0.024, T.tracerSec, w.pellets > 1 ? 2 : 3); }
          if (q.wall && i < 4) {
            fx.burst(q.x, q.y, q.z, e.color, { n: w.wide ? 2 : 8, sp: 3.5, life: 0.3, s: 0.025, dir: [q.nx, q.ny, q.nz], spread: 0.8 });
            if (!w.wide) { fx.flash(q.x + q.nx * 0.05, q.y + q.ny * 0.05, q.z + q.nz * 0.05, e.color, 0.25, 0.15, 3); this.decal(q.x, q.y, q.z, q.nx, q.ny, q.nz, 0.1 + w.kickDeg * 0.02); if (i === 0) fx.smoke(q.x + q.nx * 0.05, q.y + q.ny * 0.05, q.z + q.nz * 0.05, '#b0a89e', { n: 2, s: 0.08, s1: 0.45, life: 0.8, a: 0.3, dir: [q.nx, q.ny, q.nz], spread: 0.6 }); }
          }
        });
        break;
      }
      case 'hit': {
        const f = e.f, en = this.ents.get(f); if (en?.f) en.f.flinch = 1; if (en) { en.hit = { k: e.k, by: e.by, t: sim.t }; en.jolt = 1; en.glow = e.by !== 'me' || sim.arm?.w.auto ? T.hitFlashAuto : 1; }
        if (e.head && e.by === 'me' && ON.hitStop && !sim.arm?.w.auto) this.stop = Math.max(this.stop, T.hitStopMs / 1000);
        const soft = f.d.model === 'kipple';
        if (soft) fx.burst(e.x, e.y, e.z, '#c8bca8', { n: 3, sp: 2, life: 0.5, s: 0.05, e: 1, soft: true, s1: 0.12, g: -3 });
        else if (f.d.shade) fx.burst(e.x, e.y, e.z, '#ffc060', { n: 10, sp: 3, life: 0.45, s: 0.03, g: 1, st: 0.05 });
        else fx.burst(e.x, e.y, e.z, f.d.armor || f.d.model ? '#ffc070' : '#ffd0b0', { n: e.head ? 12 : 6, sp: 4, life: 0.25, s: 0.025 });
        break;
      }
      case 'kill': {
        const f = e.f, c = sim.center(f);
        if (e.by === 'me' && ON.hitStop) this.stop = Math.max(this.stop, (f.d.boss ? T.bossStopMs : f.d.soft ? 0 : T.killStopMs) / 1000);
        if ((e.last || f.d.boss) && ON.slowMo && !f.d.soft && !sim.puppet && !sim.peers.length) this.slow = T.slowMoSec;
        if (f.d.fly || f.d.armor) { fx.explode(...c, T.blastM); this.flashLight(...c, '#ff9040', 6, 12, 0.3); this.shake(T.traumaPerBlast * sat(1 - Math.hypot(f.x - p.x, f.z - p.z) / 20)); }
        else if (f.d.model === 'kipple') { fx.burst(...c, '#d0c4b0', { n: 24, sp: 3.5, life: 0.9, s: 0.07, e: 1, soft: true, s1: 0.12, g: -4, a: 1 }); fx.smoke(...c, '#b0a694', { n: 5, a: 0.3 }); }
        else if (f.d.model) { fx.burst(...c, '#60ffb0', { n: 20, sp: 3, life: 0.6, s: 0.04, g: 1 }); fx.wave(f.x, f.y + 0.05, f.z, '#60ffb0', 1.5); }
        else if (f.d.shade) { // burnt away into embers and ash
          const box = [0.25, 0.75, 0.25], y = f.y + 0.95;
          fx.burst(f.x, y, f.z, '#ffa040', { n: 46, sp: 1.2, life: 1.1, s: 0.022, g: 1.6, drag: 1.5, e: 5, st: 0.05, box, wait: T.burnSec * 0.8, vary: 0.5 });
          fx.burst(...c, '#ffd890', { n: 14, sp: 3.5, life: 0.4, s: 0.03, g: 0, st: 0.05 });
          fx.smoke(f.x, y, f.z, '#6a625c', { n: 6, sp: 0.5, life: 1.3, s: 0.25, s1: 0.7, g: 0.9, a: 0.28, box, wait: T.burnSec * 0.7 });
          this.flashLight(...c, '#ffa040', 1.5, 5, 0.35);
        }
        else { fx.burst(...c, '#ffc890', { n: 14, sp: 4, life: 0.35, s: 0.03 }); }
        break;
      }
      case 'hurt': this.hurtK = Math.min(1, this.hurtK + 0.4 + e.k / 30); this.shake(T.traumaPerHurt); break;
      case 'shoot': if (!e.b.stone) { fx.flash(e.b.x, e.b.y, e.b.z, e.b.color, 0.35, 0.08, 4); } break;
      case 'impact': if (e.stone) fx.smoke(e.x, e.y, e.z, '#b8a48c', { n: 4, s: 0.2, s1: 0.8, life: 0.8 }); else { fx.burst(e.x, e.y, e.z, e.color, { n: 6, sp: 3, life: 0.25, s: 0.025, dir: [e.nx, e.ny, e.nz] }); if (this.r() < 0.3) this.decal(e.x, e.y, e.z, e.nx, e.ny, e.nz, 0.1); } break;
      case 'pop': fx.burst(e.x, e.y, e.z, '#ffc870', { n: 16, sp: 4, life: 0.4, s: 0.035 }); fx.flash(e.x, e.y, e.z, '#ffc870', 0.6, 0.15, 3); break;
      case 'burst': fx.burst(e.x, e.y, e.z, '#ffc060', { n: 10, sp: 2.5, life: 0.4, s: 0.03, g: 0 }); fx.flash(e.x, e.y, e.z, '#ffb050', 0.45, 0.14, 2.5); break;
      case 'allyfire': { const a = e.a, x = a.x + Math.sin(a.yaw) * 0.5, z = a.z + Math.cos(a.yaw) * 0.5; fx.tracer(x, a.y + 1.4, z, e.x, e.y, e.z, '#ffb060', 0.03, 0.12, 3); fx.flash(x, a.y + 1.4, z, '#ffb060', 0.3, 0.07); break; }
      case 'peerfire': fx.tracer(e.x, e.y, e.z, e.tx, e.ty, e.tz, e.color, 0.035, 0.14, 3); fx.flash(e.x, e.y, e.z, e.color, 0.3, 0.07); break;
      case 'melee': this.hands.swing = 1; break;
      case 'stasis': fx.wave(p.x, p.y + 0.1, p.z, '#80d0ff', T.stasisRadiusM, 0.7); fx.wave(p.x, p.y + 1, p.z, '#80d0ff', T.stasisRadiusM * 0.7, 0.5); this.flash('#80c0ff', 0.25); break;
      case 'peerstasis': fx.wave(e.q.x, e.q.y + 0.1, e.q.z, '#80d0ff', T.stasisRadiusM, 0.7); break;
      case 'slam': fx.wave(e.f.x, e.f.y + 0.1, e.f.z, '#ff8030', 5, 0.5); fx.smoke(e.f.x, e.f.y + 0.3, e.f.z, '#a09890', { n: 10, sp: 4, g: 0.2 }); this.shake(0.5); break;
      case 'blink': fx.burst(e.x, e.y + 1, e.z, '#ff6040', { n: 16, sp: 2, life: 0.4, s: 0.05, g: 0 }); break;
      case 'spawn': if (e.f.d.shade) fx.smoke(e.f.x, e.f.y + 0.8, e.f.z, '#5a544e', { n: 6, a: 0.35, s: 0.3, s1: 0.8, box: [0.3, 0.6, 0.3] }); else if (e.f.d.model === 'kipple') fx.smoke(e.f.x, e.f.y + 0.4, e.f.z, '#b0a694', { n: 6, a: 0.4 }); break;
      case 'land': this.hands.dip = T.landDipM * 0.4; this.landK = Math.min(1, e.v / 8); break;
      case 'dash': this.dashK = 1; break;
      case 'pickup': this.flash('#60ff90', 0.08); break;
    }
  }
  // A scripted shot between two people.
  shot(a, b) {
    const x = a.x + Math.sin(a.yaw) * 0.45, y = a.y + 1.4, z = a.z + Math.cos(a.yaw) * 0.45;
    this.fx.tracer(x, y, z, b.x, b.y, b.z, '#ff4a28', 0.05, 0.3, 4); this.fx.flash(x, y, z, '#ff6a40', 0.4, 0.12); this.fx.burst(b.x, b.y, b.z, '#ffc890', { n: 16, sp: 4, life: 0.35, s: 0.03 });
    this.flashLight(x, y, z, '#ff4a28', 3, 8, 0.15); this.shake(0.25);
  }
  pulse(x, y, z, c, r = 8) { this.fx.wave(x, y + 0.1, z, c, r, 0.7); this.fx.wave(x, y + 1, z, c, r * 0.7, 0.5); this.flash(c, 0.2); }
  flash(c, k) { _c.set(c); this.R.fx.flashC = [_c.r, _c.g, _c.b]; this.flashK = Math.max(this.flashK, k); }
  // How fast the simulation should run this frame.
  timeScale(dt) {
    if (this.stop > 0) { this.stop -= dt; return 0.05; }
    if (this.slow > 0) { this.slow -= dt; return lerp(1, T.slowMoScale, sat(this.slow / 0.25)); }
    return 1;
  }

  // ------------------------------------------------------------ frame
  // S: {sim, cast, fx, flight, mouth, speaker, tags, taken, targets, peers, lower, hideHands}
  frame(dt, S) {
    const K = this.K; if (!K) return;
    this.t += dt; const sim = S.sim, p = sim.p, cam = this.R.cam, F = S.fx || {}, M = this.mood, o = this.opt;
    M.dark = damp(M.dark, F.dark ? 1 : 0, 6, dt); M.dim = damp(M.dim, F.dim ? 1 : 0, 2, dt); M.decay = damp(M.decay, F.decay ? 1 : 0, 0.5, dt);
    M.bloom = damp(M.bloom, F.bloom ? 1 : 0, 0.8, dt); M.silence = damp(M.silence, F.silence && !sim.fight ? 0.6 : 0, 1, dt); M.xray = Math.max(0, M.xray - dt * 0.4);
    if (this.snap) { M.dark = F.dark ? 1 : 0; M.dim = F.dim ? 1 : 0; M.decay = F.decay ? 1 : 0; M.bloom = F.bloom ? 1 : 0; }
    const dimK = (1 - M.dark * 0.85) * (1 - M.dim * 0.45);
    U.uBake.value = this.base.bake * dimK * (1 + M.bloom * 1.5); U.uGlow.value = this.base.glow * (1 - M.dark * 0.8); U.uDecay.value = M.decay;
    this.R.scene.environmentIntensity = this.base.env * dimK * (1 + M.bloom);

    // camera
    let fov = o.fov;
    if (S.flight) {
      const f = S.flight, c = K.cabin; c.position.set(f.x, f.y, f.z); c.rotation.set(-f.pitch, f.yaw, f.roll * o.motion);
      cam.position.set(f.x, f.y + Math.sin(this.t * 7) * 0.004 * o.motion, f.z);
      cam.rotation.set(f.pitch + (S.flyPitch || 0) - 0.04, f.yaw + Math.PI + (S.flyYaw || 0), f.roll * 0.6 * o.motion);
      fov += (f.speed - T.flyMps) * 0.3 * o.motion;
      while (K.gates.length < f.gates.length) { const G = f.gates[K.gates.length], m = new THREE.Mesh(K.gates[0].geometry, K.gates[0].material.clone()); m.rotation.y = G.yaw; K.gates.push(K.add(m, G.x, G.y, G.z)); }
      K.gates.forEach((g, i) => { g.visible = i >= f.i && i < f.i + 3 && !f.done; g.material.opacity = i === f.i ? 0.9 : 0.25; g.scale.setScalar(i === f.i ? 1 + Math.sin(this.t * 5) * 0.04 : 0.8); });
      if (f.R.rider) {
        let e = this.ents.get('rider'); if (!e) { e = { f: figure(f.R.rider) }; this.ents.set('rider', e); if (e.f) { c.add(e.f.root); e.f.mesh.castShadow = false; } }
        if (e.f) { const talk = S.speaker && f.R.rider.startsWith(S.speaker); e.f.update(dt, { x: -0.85, y: -1.3, z: 0.1, yaw: 0.25, pose: 'sit', talk, mouth: talk ? S.mouth : null, look: talk ? 0.9 : 0.2 }); const l = K.night ? 0.4 : 0.9; e.f.u.uLoc.value.set(l, l * 0.95, l * 0.9); }
      }
    } else {
      this.camY = this.snap || Math.abs(p.y - this.camY) > 1.5 ? p.y : damp(this.camY, p.y, p.ground ? T.stepDampPerSec : 60, dt);
      this.landK = damp(this.landK || 0, 0, 8, dt); this.dashK = damp(this.dashK || 0, 0, 6, dt);
      this.bobT = (this.bobT || 0) + dt * p.speed * T.bobRadPerM; this.bobA = damp(this.bobA || 0, p.ground ? sat(p.speed / 6) : 0, 8, dt);
      const bob = Math.sin(this.bobT * 2) * T.bobM * this.bobA * o.motion * (1 - sim.aimK * 0.8);
      this.deadK = damp(this.deadK || 0, p.dead ? 1 : 0, 4, dt);
      cam.position.set(p.x + 0.0013, this.camY + lerp(p.eye, 0.35, this.deadK) + bob - this.landK * T.landDipM * o.motion, p.z + 0.0017);
      const sh = this.trauma * this.trauma * T.shakeMaxRad * o.shake, n = k => Math.sin(this.t * 47 + k) * 0.6 + Math.sin(this.t * 31 + k * 2) * 0.4;
      this.roll = damp(this.roll, -(S.strafe || 0) * 0.012 * o.motion, 8, dt);
      cam.rotation.set(p.pitch + p.kick * 0.5 + n(1) * sh, p.yaw + Math.PI + n(4) * sh, this.roll + n(7) * sh + this.deadK * 0.5);
      const w = sim.arm?.w; this.fovK = damp(this.fovK, lerp(1, w?.zoom || 1, smooth(sim.aimK)) * (S.zoom || 1), 20, dt);
      fov = fov * this.fovK + ((p.sprint && p.speed > 5 ? T.sprintFovAddDeg : 0) + this.dashK * T.dashFovAddDeg) * o.motion;
    }
    if (S.cam) { cam.position.fromArray(S.cam.pos); cam.lookAt(...S.cam.at); if (S.cam.fov) fov = S.cam.fov; }
    // keep a usable width on tall screens
    const asp = cam.aspect, vf = asp < 1.2 ? Math.min(100, fov * (1 + (1.2 - asp) * 0.55)) : fov * 0.82;
    this.fov = this.snap ? vf : damp(this.fov, vf, T.fovDampPerSec * 1.5, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);

    // torch
    const torch = (K.torch || F.torch || M.dark > 0.5) && !S.flight ? 1 : 0; this.torchK = this.snap ? torch : damp(this.torchK || 0, torch, 8, dt);
    cam.getWorldDirection(_d); U.uTorchD.value.lerp(_d, this.snap ? 1 : 1 - Math.exp(-14 * dt)).normalize(); U.uTorch.value.set(cam.position.x, cam.position.y - 0.15, cam.position.z, this.torchK < 0.01 ? 0 : this.torchK);

    for (const l of this.lights) { l.t -= dt; l.k = l.k0 * sat(l.t / l.life); }
    this.lights = this.lights.filter(l => l.t > 0);
    this.R.extra = this.lights.slice(-2).map(l => ({ x: l.x, y: l.y, z: l.z, c: l.c, r: l.r, i: 1, real: l.k * 4 }));
    for (const f of K.ticks) f(this.t, dt);
    for (const id in K.doors) { const d = K.doors[id], src = this.L.doors[id]; d.a = this.snap ? +src.open : damp(d.a, src.open ? 1 : 0, 4, dt); d.hinge.rotation.y = -d.a * 1.75; }
    for (const tag in K.tagged) { const vis = tag.startsWith('take:') ? !S.taken?.has(tag.slice(5)) : !!S.tags?.has(tag); for (const ob of K.tagged[tag]) ob.visible = vis; }
    for (const s of K.screens) if (s.cover) {
      const off = F.tv === 0; s.cover.material.opacity = off ? 0.96 : (0.12 + 0.1 * Math.sin(this.t * 13) * Math.sin(this.t * 3.1)) * o.flash;
      if (s.lamp) { s.lamp.i0 ??= s.lamp.i; s.lamp.i = off ? 0 : s.lamp.i0; }
      if (!off && K.lampK > 0.5) this.fx.glow(s.x + Math.sin(s.ry) * 0.15, s.y, s.z + Math.cos(s.ry) * 0.15, 0.55, '#8090ff', 0.12, 1);
    }
    if (K.steam.length && this.r() < dt * 6) { const s = K.steam[(this.r() * K.steam.length) | 0]; this.fx.smoke(s[0], s[1], s[2], '#c8c2ba', { n: 1, s: 1, s1: 4, life: 4, g: 0.8, a: 0.25 }); }

    // cast
    const live = new Set();
    const minL = K.outdoor ? 0 : K.torch ? 0.3 : 0.55;
    if (S.cast) for (const c of S.cast.values()) {
      live.add(c); let e = this.ents.get(c);
      if (!e) { e = c.animal ? { a: new Animal(c.look) } : { f: figure(c.look, { prop: 'sidearm' }) }; this.ents.set(c, e); const root = e.a?.root || e.f?.root; if (root) this.world.add(root); e.alpha = this.snap ? 1 : 0; }
      e.alpha = Math.min(1, e.alpha + dt * 3);
      if (e.a) { e.a.root.position.set(c.x, c.y, c.z); e.a.root.rotation.y = c.yaw; e.a.update(dt, p.x, p.z); e.a.mat.userData.u.uLoc.value.fromArray(c.glow || this.lightFor(c.x, c.y + 0.8, c.z, minL * 0.6)); if (!c.fixed || c.look !== 'owl') { const r = c.look === 'horse' ? 1.1 : c.look === 'donkey' ? 0.9 : 0.6, fx = Math.sin(c.yaw) * r * 0.45, fz = Math.cos(c.yaw) * r * 0.45; this.fx.shadow(c.x + fx, c.y + 0.06, c.z + fz, r, 0.4); this.fx.shadow(c.x - fx, c.y + 0.06, c.z - fz, r, 0.4); } continue; }
      const f = e.f; if (!f) continue;
      if (f.held) f.held.visible = c.pose === 'aim';
      if (c.pose === 'dead') { e.deadT = c.fell ? (e.deadT || 0) + dt : 9; if (e.fall === undefined) e.fall = dropOf(this.L, c, c.was === 'kneel'); }
      else { e.fall = undefined; e.deadT = 0; }
      const near = Math.hypot(c.x - cam.position.x, c.z - cam.position.z);
      f.update(dt, { rag: e.fall, x: c.x, y: c.y, z: c.z, yaw: c.yaw, speed: c.speed, pose: c.pose === 'dead' ? '' : c.pose, st: c.pose === 'dead' ? 'dead' : 'move', stT: e.deadT, talk: c.talk, mouth: c.talk ? S.mouth : null, look: Math.abs(c.lookA || 0) < 1.9 ? c.lookA : 0 });
      this.lightFig(f, c.x, c.y, c.z, c.talk ? Math.max(minL, K.outdoor ? 0 : 0.8) : minL, dt);
      f.u.uAlpha.value = e.alpha * (S.cam ? 1 : sat((near - 0.25) / 0.4));
      if (c.id === 'roy' && M.xray > 0) { f.u.uFlash.value.set(0.3, 0.8, 1, M.xray * 1.5); f.u.uMode.value = 2; f.u.uAlpha.value = 0.5 + 0.5 * (1 - M.xray); } else { f.u.uMode.value = 0; f.u.uFlash.value.w = 0; }
      if (c.id === 'mercer') f.u.uFlash.value.set(1, 0.8, 0.5, 0.12 + 0.05 * Math.sin(this.t * 2));
      f.offset(_fall); this.fx.shadow(c.x + _fall[0], c.y + 0.02, c.z + _fall[1], 0.5, 0.5 * e.alpha);
    }
    // enemies
    let si = 0;
    for (const f of sim.foes) {
      live.add(f); let e = this.ents.get(f);
      if (!e) {
        e = { t: 0, jolt: 0 }; this.ents.set(f, e);
        if (f.d.model) { e.o = instance(f.d.model === 'kipple' && f.id % 2 ? 'kipple2' : f.d.model, { wear: 0.6 }); e.o.rotation.order = 'YXZ'; this.world.add(e.o); e.s = f.d.model === 'kipple' ? 1.3 : f.d.model === 'stray' ? 1.25 : 1.15; }
        else { e.f = figure(f.look, { prop: f.d.prop, armor: f.d.armor, h: f.d.scale || LOOKS[f.look]?.h || 1, shade: f.d.shade, tint: f.kind === 'proto' ? '#c08090' : undefined, moves: f.d.boss ? ['hook', 'cross', 'heavy'] : undefined }); if (e.f) this.world.add(e.f.root); }
      }
      e.t += dt; e.jolt = damp(e.jolt, 0, 14, dt);
      if (f.dead) f.frozen = 0; // the dead fall free of stasis
      const wind = f.st === 'wind' ? sat(f.stT / (f.wind || 0.6)) : 0, fl = f.flash > 0 ? T.hitFlash * o.flash * sat(f.flash * 1000 / T.hitFlashMs) ** 0.7 : 0, born = sat(e.t * 3), gone = sat((6 - f.deadT) / 1);
      const c = sim.center(f);
      if (e.o) {
        const ob = e.o, u = ob.userData.mat.userData.u; ob.position.set(f.x, f.y, f.z); ob.rotation.y = f.yaw;
        let s = e.s * (0.3 + 0.7 * smooth(born));
        if (f.d.fly) {
          if (f.dead) { // tumbles down, trails smoke and comes to rest
            const air = f.y > this.L.floorAt(f.x, f.z) + 0.2; e.spin ??= 0;
            if (air) { e.spin += dt * 7; if (this.r() < dt * 30) this.fx.smoke(f.x, f.y, f.z, '#6e6862', { n: 1, sp: 0.3, life: 1.2, s: 0.18, s1: 0.6, g: 0.5, a: 0.4 }); if (this.r() < dt * 20) this.fx.burst(f.x, f.y, f.z, '#ff9030', { n: 1, sp: 1, life: 0.4, s: 0.03 }); }
            else if (!e.down) { e.down = true; if (f.deadT > 0.05) { this.fx.burst(f.x, f.y, f.z, '#ffb060', { n: 12, sp: 3, life: 0.35, s: 0.025, dir: [0, 1, 0] }); this.fx.smoke(f.x, f.y, f.z, '#a09890', { n: 3, s: 0.2, s1: 0.7, life: 1, a: 0.25 }); } }
            else if (f.deadT < 3 && this.r() < dt * 5) this.fx.smoke(f.x, f.y + 0.1, f.z, '#6e6862', { n: 1, sp: 0.2, life: 1.6, s: 0.12, s1: 0.6, g: 0.8, a: 0.3 });
            if (air) { ob.rotation.x = e.spin; ob.rotation.z = 0.6 * sat(f.deadT * 5); }
            else { e.spin = wrap(e.spin); e.spin = damp(e.spin, 0.25, 14, dt); ob.rotation.x = e.spin; ob.rotation.z = damp(ob.rotation.z, 0.35, 14, dt); }
            s *= gone;
          } else { ob.position.y += Math.sin(this.t * 3 + f.id) * 0.06; ob.rotation.x = 0.15 * sat(f.speed / 5) - e.jolt * 0.3; ob.rotation.z = Math.sin(this.t * 2 + f.id) * 0.1; }
        }
        else { const hop = Math.abs(Math.sin(e.t * (f.d.model === 'stray' ? 12 : 6))) * sat(f.speed / 2); ob.position.y += hop * 0.08; ob.rotation.z = Math.sin(e.t * 6) * 0.08 * sat(f.speed); ob.rotation.x = -wind * 0.3 + (f.st === 'act' ? 0.3 * (1 - sat(f.stT * 3)) : 0);
          if (f.dead) { if (f.d.model === 'kipple') s = 0; else { ob.rotation.z = Math.min(1.4, f.deadT * 5); s *= gone; } } }
        const sq = 1 + e.jolt * 0.12; ob.scale.set(s * sq, s / sq, s * sq); ob.visible = s > 0.01;
        u.uLoc.value.fromArray(this.lightFor(c[0], c[1], c[2], K.outdoor ? 0.1 : 0.4));
        if (f.frozen > 0) u.uFlash.value.set(0.3, 0.7, 1, 0.5); else u.uFlash.value.set(1, fl ? 0.9 : 0.3, fl ? 0.8 : 0.1, fl || wind * 0.35);
        u.uK.value.x = f.dead ? 0 : 1 + wind * 2;
        if (!f.d.fly && s > 0) this.fx.shadow(f.x, f.y + 0.02, f.z, 0.6, 0.5);
      } else if (e.f) {
        const g = e.f, ranged = f.mode !== 'melee' && f.mode !== 'charge' && f.mode !== 'slam';
        let st = 'move', stT = f.stT;
        if (f.dead) { st = 'dead'; stT = f.deadT; } else if (f.frozen > 0 || f.stun > 0) st = 'stun'; else if (f.st === 'hurt') st = 'hurt';
        else if (f.st === 'wind') { st = f.mode === 'stone' ? 'throw' : 'wind'; if (f.mode === 'stone') stT = wind * 0.2; }
        else if (f.st === 'fire') { st = f.mode === 'stone' ? 'throw' : 'shoot'; stT = f.mode === 'stone' ? 0.2 + f.stT : (f.stT % 0.16); }
        else if (f.st === 'act') { st = 'act'; stT = Math.max(0, f.stT); }
        const tgt = f.tgt || p, pitch = Math.atan2(tgt.y + 1.3 - c[1], Math.hypot(tgt.x - f.x, tgt.z - f.z));
        if (f.dead && !e.fall) e.fall = fallOf(this.L, f, e, sim);
        else if (!f.dead && dt > 0) { const mx = (f.x - (e.px ?? f.x)) / dt, mz = (f.z - (e.pz ?? f.z)) / dt; if (Math.hypot(mx, mz) < 15) { e.vx = damp(e.vx || 0, mx, 10, dt); e.vz = damp(e.vz || 0, mz, 10, dt); } e.px = f.x; e.pz = f.z; }
        g.update(f.frozen > 0 ? dt * 0.05 : dt, { rag: e.fall, x: f.x, y: f.y, z: f.z, yaw: f.yaw, speed: f.speed, st, stT, act: f.id, wind: f.wind, ranged: ranged && f.mode !== 'stone', combat: f.d.atk === 'melee' && !f.d.shade, aim: f.d.atk === 'bolt' && !f.dead, pitch, hits: f.hits });
        if (g.held) { if (f.dead && g.rag) this.dropHeld(e, g, dt, f.deadT); else g.held.visible = !f.dead; }
        g.offset(_fall); this.lightFig(g, f.x + _fall[0], f.y, f.z + _fall[1], K.outdoor ? 0.15 : 0.5, dt);
        if (f.d.shade) {
          g.u.uLoc.value.multiplyScalar(0.1); const burn = f.dead ? sat(f.deadT / T.burnSec) : 0; g.u.uAlpha.value = f.dead ? 1 : born; g.u.uBurn.value = f.dead ? Math.max(0.001, burn) : 0; g.root.visible = burn < 1;
          if (!f.dead) { const hx = f.x + Math.sin(f.yaw) * 0.14, hz = f.z + Math.cos(f.yaw) * 0.14; this.fx.glow(hx, f.y + 1.72, hz, 0.1 + wind * 0.15, '#ffb060', 0.9, 3); if (this.r() < dt * 6) this.fx.smoke(f.x, f.y + 0.5 + this.r() * 1.1, f.z, '#5a544e', { n: 1, sp: 0.3, s: 0.2, s1: 0.55, life: 1, g: 0.6, a: 0.25, box: [0.15, 0.1, 0.15] }); }
        }
        else {
          g.u.uAlpha.value = Math.min(born, gone); const k = f.d.scale || 1;
          if (f.dead && g.rag) { const R = g.rag, low = sat(1 - (R.height - 0.15 * k) / (0.6 * k)); for (const i of [P_.PEL, P_.NEC, P_.KL]) { const x = R.x[i * 3], z = R.x[i * 3 + 2]; this.fx.shadow(x, (this.L.inside(x, z) ? this.L.floorAt(x, z) : f.y) + 0.02, z, (i === P_.PEL ? 0.55 + 0.1 * low : 0.5 * low) * k, 0.45 * gone); } }
          else this.fx.shadow(f.x, f.y + 0.02, f.z, 0.55 * k, 0.5 * gone);
        }
        if (f.frozen > 0) g.u.uFlash.value.set(0.3, 0.7, 1, 0.45); else if (fl) g.u.uFlash.value.set(1, 0.85, 0.7, fl * (e.glow ?? 1) * (f.d.shade ? 0.3 : 1)); else if (wind) g.u.uFlash.value.set(1, 0.25, 0.1, ((f.mode === 'bolt' ? 0.05 : 0.1) + wind * (f.mode === 'bolt' ? 0.15 : 0.3)) * (f.d.shade ? 0.3 : 1)); else g.u.uFlash.value.set(1, 0.2, 0.1, f.phase && !f.dead ? 0.12 : 0);
      }
      if (wind > 0 && !f.dead) {
        const tgt = f.tgt || p;
        if (f.mode === 'bolt') { const x = c[0] + Math.sin(f.yaw) * 0.45, y = c[1] + (f.d.fly ? -0.15 : 0.25), z = c[2] + Math.cos(f.yaw) * 0.45; this.fx.glow(x, y, z, 0.06 + wind * 0.16, f.d.color, 1, 3); const cut = 0.85; this.fx.ray(x, y, z, lerp(x, tgt.x, cut), lerp(y, tgt.y + 1.2, cut), lerp(z, tgt.z, cut), 0.012 + wind * 0.012, f.d.color, 0.15 + wind * 0.4, 1.5, 1); }
        else if (f.mode === 'slam') { this.fx.ring(f.x, f.y + 0.05, f.z, 4.5, '#ff5020', 0.9); this.fx.disc(f.x, f.y + 0.05, f.z, 4.5 * wind, '#ff5020', 0.5); }
        else if (f.mode === 'charge') { this.fx.ray(f.x, f.y + 0.06, f.z, tgt.x, tgt.y + 0.06, tgt.z, 0.6, '#ff3020', 0.35 + wind * 0.5, 1.5, 2); this.fx.glow(f.x, f.y + f.d.h + 0.3, f.z, 0.4, '#ff3020', 1, 4); }
        else this.fx.glow(f.x, f.y + f.d.h + 0.25, f.z, 0.1 + wind * 0.12, f.d.soft ? '#ffc060' : '#ff4020', 0.9, 3);
      }
    }
    // companions and other players
    const others = [...sim.allies, ...(S.peers || [])];
    for (const a of others) {
      live.add(a); let e = this.ents.get(a);
      if (!e) { e = { f: figure(a.look, a.ghost ? { holo: a.color || '#60c0ff' } : { prop: 'sidearm' }) }; this.ents.set(a, e); if (e.f) this.world.add(e.f.root); }
      if (!e.f) continue;
      const armed = !!a.tgt || !!a.armed; if (e.f.held) e.f.held.visible = (armed || e.f.aimW > 0.3) && !a.dead;
      if (a.dead) { if (e.fall === undefined) e.fall = dropOf(this.L, a); } else e.fall = undefined;
      e.f.update(dt, { rag: e.fall, x: a.x, y: a.y, z: a.z, yaw: a.yaw, speed: a.speed, st: a.dead ? 'dead' : a.shootT < 0.2 ? 'shoot' : 'move', stT: a.dead ? (a.deadT = (a.deadT || 0) + dt) : a.shootT, aim: armed && !a.dead });
      if (!a.dead) a.deadT = 0;
      if (a.ghost) e.f.u.uAlpha.value = 0.35 * sat((Math.hypot(a.x - p.x, a.z - p.z) - 1) / 2); else { this.lightFig(e.f, a.x, a.y, a.z, K.outdoor ? 0.1 : 0.5, dt); e.f.u.uAlpha.value = sat((Math.hypot(a.x - cam.position.x, a.z - cam.position.z) - 0.3) / 0.5); e.f.offset(_fall); this.fx.shadow(a.x + _fall[0], a.y + 0.02, a.z + _fall[1], 0.5, 0.5); }
    }
    for (const [k, e] of this.ents) if (!live.has(k) && k !== 'rider') { this.drop(e); this.ents.delete(k); }

    // projectiles and pickups
    for (const b of sim.bolts) {
      if (b.stone) { let s = this.stones[si]; if (!s) { s = this.stones[si] = instance('stone', { shadow: false }); s.userData.mat.userData.u.uLoc.value.set(0.6, 0.55, 0.5); s.scale.setScalar(1.6); this.world.add(s); } si++; s.visible = true; s.position.set(b.x, b.y, b.z); s.rotation.set(b.t * 8, b.t * 5, 0); this.fx.glow(b.x, b.y, b.z, 0.35, '#ffb060', 0.5, 2); continue; }
      this.fx.ray(b.x, b.y, b.z, b.x - b.vx * 0.06, b.y - b.vy * 0.06, b.z - b.vz * 0.06, 0.06, b.color, 1, 5, 1); this.fx.glow(b.x, b.y, b.z, 0.16, b.color, 0.8, 3);
    }
    for (; si < this.stones.length; si++) this.stones[si].visible = false;
    for (const q of sim.orbs) { // leaves the hand and joins its true path
      const o = this.launched.get(q) || _zero, j = (1 - sat(q.t / 0.15)) ** 2, x = q.x + o[0] * j, y = q.y + o[1] * j, z = q.z + o[2] * j, tail = Math.min(0.07, q.t);
      this.fx.orb(x, y, z, T.orbGlowM * (0.5 + 0.5 * sat(q.t / 0.1)), '#ffa040', 1, 3.2, o[3]);
      if (tail > 0.005) { const b = (1 - sat((q.t - tail) / 0.15)) ** 2; this.fx.ray(x, y, z, q.x - q.vx * tail + o[0] * b, q.y - q.vy * tail + o[1] * b, q.z - q.vz * tail + o[2] * b, 0.07, '#ffa040', 0.7, 3, 1); }
      if (dt > 0 && q.t > 0.08 && this.r() < dt * 50) this.fx.burst(x, y, z, '#ffb050', { n: 1, sp: 0.6, life: 0.35, s: 0.02, g: 0.5, e: 4 });
    }
    for (const d of sim.drops) { const y = d.y + 0.5 + Math.sin(this.t * 3 + d.x) * 0.08; this.fx.glow(d.x, y, d.z, 0.35, '#50ff90', 0.8, 2.5); this.fx.beam(d.x - 0.12, y, d.z, d.x + 0.12, y, d.z, 0.035, '#e0ffe8', 1, 3); this.fx.beam(d.x, y - 0.12, d.z, d.x, y + 0.12, d.z, 0.035, '#e0ffe8', 1, 3); this.fx.ring(d.x, d.y + 0.04, d.z, 0.5, '#50ff90', 0.6); }

    // things the story points at
    const want = new Set();
    for (const t of S.targets || []) {
      const th = t.m?.thing;
      if (th && th !== 'weeds') {
        want.add(t.id); let ob = this.things.get(t.id);
        if (!ob) { ob = instance(th, { wear: 0.2 }); const s = { spider: 2.2, toad: 2.2, sensor: 1.3, book: 1.2 }[th] || 1; ob.scale.setScalar(s); ob.position.set(t.x, this.L.floorAt(t.x, t.z), t.z); ob.rotation.y = t.m.yaw + Math.PI + 0.5; this.world.add(ob); this.things.set(t.id, ob); }
        ob.userData.mat?.userData.u?.uLoc.value.fromArray(this.lightFor(t.x, t.y + 0.3, t.z, 0.5));
        if (th === 'spider') ob.rotation.y += Math.sin(this.t * 0.7) * dt * 0.5;
        if (S.burn > 0 && th === 'book') { this.fx.burst(t.x, t.y + 0.05, t.z, '#ff8020', { n: 2, sp: 0.6, life: 0.6, s: 0.08, g: 2, dir: [0, 1, 0], spread: 0.5 }); if (this.r() < 0.2) this.fx.smoke(t.x, t.y + 0.3, t.z, '#6a6662', { n: 1, s: 0.15, s1: 0.6 }); }
      }
      if (t.kind === 'prop') continue;
      if (t.kind === 'go') { const y = t.m ? t.m.y : t.who.y; this.fx.ring(t.stand.x, y + 0.05, t.stand.z, 1.2 + Math.sin(this.t * 3) * 0.08, '#ffc870', 0.5, 1.5); }
      else if (!t.who || t.who.animal) this.fx.glow(t.x, t.y + (th ? 0.25 : 0), t.z, 0.12 + Math.sin(this.t * 4) * 0.03, '#ffd080', 0.7, 2.5);
    }
    for (const [k, ob] of this.things) if (!want.has(k)) { dropObj(ob); this.things.delete(k); }

    // hands
    const a = sim.arm, showHands = a && !p.dead && !S.flight && !S.cam && !S.hideHands;
    if (!S.flight) {
      const c = this.lightFor(p.x, p.y + 1.4, p.z, 0.35), sun = this.R.sun, out = K.outdoor && sun.intensity > 0;
      const m = Math.max(c[0], c[1], c[2], 0.01), nrm = [c[0] / m, c[1] / m, c[2] / m];
      if (out) this.hands.light([sun.color.r, sun.color.g, sun.color.b], Math.max(0.8, sun.intensity * 1.1), [0.5 + c[0] * 0.3, 0.5 + c[1] * 0.3, 0.55 + c[2] * 0.3]);
      else this.hands.light(nrm, clamp(m * 1.3, 0.7, 2.2), [0.45 * nrm[0] + 0.1, 0.45 * nrm[1] + 0.1, 0.45 * nrm[2] + 0.1]);
      this.hands.amb.intensity = LITE.on ? 2 : 1;
    }
    this.hands.update(dt, { id: showHands ? a.id : null, aim: sim.aimK, speed: p.ground ? p.speed : 0, sprint: p.sprint && p.speed > 5, reload: a && sim.reloadT > 0 ? 1 - sim.reloadT / a.w.reloadSec : -1, swap: sim.swapT / T.swapSec, lower: S.lower || 0, lowerRate: S.lowerRate, lookX: this.lookDX, lookY: this.lookDY, motion: o.motion, flashK: o.flash });
    this.lookDX = this.lookDY = 0;

    // grade
    const X = this.R.fx;
    this.fade = this.fade < this.fadeTo ? Math.min(this.fadeTo, this.fade + dt / T.fadeSec) : Math.max(this.fadeTo, this.fade - dt / T.fadeSec);
    this.hurtK = damp(this.hurtK, 0, 3, dt); this.flashK = damp(this.flashK, 0, 6, dt);
    const lowHp = p.dead ? 1 : sat(1 - p.hp / 35);
    X.fade = this.fade; X.hurt = Math.min(1, this.hurtK * 0.7 + lowHp * (0.35 + 0.1 * Math.sin(this.t * 5))) * (0.4 + 0.6 * o.flash); X.flash = this.flashK * o.flash;
    X.desat = Math.max(lowHp * 0.6, M.silence * 0.6, M.decay * 0.5, M.dim * 0.3); X.warp = (M.decay * 0.8 + M.silence * 0.3) * o.motion; X.glitch = M.xray * 0.6 * o.flash;
    X.speed = (this.dashK || 0) * 0.6 * o.motion + (S.flight ? sat((S.flight.speed - 55) / 30) * 0.3 * o.motion : 0);
    X.tintC = M.bloom > 0.01 ? [1, 0.85, 0.6] : [0.8, 0.7, 0.6]; X.tintK = M.bloom * 0.25 + M.decay * 0.3;
    this.R.lampDim = dimK;
    // depth of field: a faint softening of the distance in play, deeper on whoever is speaking and down the sights
    let focus = S.focus || 0, dof = S.dof;
    if (!focus && this.q.dof && !S.flight) {
      this.focusT = (this.focusT || 0) - dt;
      const sp = S.speaker && S.cast?.get(S.speaker);
      if (sp) this.want = Math.hypot(sp.x - cam.position.x, sp.y + 1.5 - cam.position.y, sp.z - cam.position.z);
      else if (this.focusT <= 0 || this.snap) { this.focusT = 0.1; cam.getWorldDirection(_d); this.want = this.L.ray(cam.position.x, cam.position.y, cam.position.z, _d.x, _d.y, _d.z, 60); }
      focus = clamp(this.want || 10, 0.8, 60);
      if (dof === undefined) dof = sp && !sim.fight && focus < 8 ? T.dofTalk : sim.aimK > 0.5 ? T.dofAim : T.dofPlay;
    }
    if (S.flight) { focus = 60; dof ??= T.dofPlay; }
    this.focus = this.snap || !this.focus ? focus : damp(this.focus, focus, T.focusPerSec, dt); this.dof = this.snap ? dof || 0 : damp(this.dof || 0, dof || 0, 4, dt);
    X.dof = this.opt.dof === 0 ? 0 : this.dof; X.focus = this.focus || 5;
    if (!S.flight) { cam.getWorldDirection(_d); this.R.focus(_v.copy(cam.position).addScaledVector(_d, K.outdoor ? 8 : 2)); } else this.R.focus(cam.position);
    if (this.R.overOn) this.fx.anchor(this.muzzleWorld(_v));
    this.fx.update(dt);
    this.R.render(dt);
    this.snap = false;
  }
  // Screen position of a world point, in 0..1; z<0 when behind.
  project(x, y, z, out = {}) { _v.set(x, y, z).project(this.R.cam); out.x = _v.x * 0.5 + 0.5; out.y = 0.5 - _v.y * 0.5; out.behind = _v.z > 1; return out; }
  dispose() { this.clear(); this.hands?.dispose(); this.fx.dispose(); this.R.dispose(); }
}
