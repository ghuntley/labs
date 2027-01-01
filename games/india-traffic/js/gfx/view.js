// Draws a Game: camera, actors, effects and markers.
import * as THREE from 'three';
import { Renderer, S } from './renderer.js';
import { World, SKINS, CLOTH, PANTS } from './world.js';
import { T, QUALITY } from '../tuning.js';
import { clamp, damp, dampAngle, lerp, wrap, smooth } from '../util.js';
import { city, rayCast, kerbAt, signalGreen } from '../city.js';
import { VEHICLES } from '../vehicles.js';
import { POSE } from '../folk.js';
import { KITES, CHAI, GARAGES } from '../places.js';

const hex = (c) => (typeof c === 'string' ? parseInt(c.slice(1), 16) : c);
const KITE_COLS = [[0xff1744, 0xffea00], [0x00e676, 0xff6d00], [0xd500f9, 0x00e5ff], [0xffea00, 0x2979ff], [0xff6d00, 0xffffff], [0x2979ff, 0x76ff03]];
const COW_COLS = [[0xf2ede4, 0xb0a090, 0xff7043], [0xc89b6d, 0x8d5a3b, 0x2979ff], [0xf5f5f0, 0x5d4a40, 0xe91e63], [0x9e9a94, 0x6d6a66, 0xffc107], [0xe8d8c0, 0xa1887f, 0x43a047]];
const CAST_LOOK = { usha: [0x00897b, 0x004d40, 0xff8f00], salim: [0xf5f5f0, 0xe0e0e0, 0x00897b], pinky: [0xff4081, 0xfce4ec, 0xffd600], iyer: [0xffffff, 0x5d4037, 0], golu: [0xfff3d6, 0xffe0b2, 0xd50000] };
const EXTRAS = ['kurta', 'saree', 'shirt', 'salwar', 'saree', 'kurta'];
// seat offsets for visible riders: [x, y, z], pillion z
const SEAT = { auto: [0, -0.1, 0.12, 1], scooter: [0, -0.08, -0.28, 11], bike: [0, -0.02, -0.25, 11], copbike: [0, -0.02, -0.25, 11] };

/** True when WebGL is being rasterised on the CPU. */
export function softwareGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch { return false; }
}

export class View {
  constructor(canvas, settings) {
    this.settings = settings;
    this.q = QUALITY[settings.quality] || QUALITY.high;
    this.r = new Renderer(canvas, this.q);
    this.r.resize();
    this.world = new World(this.r);
    this.cam = this.r.camera;
    this.parts = []; this.skids = []; this.rings = [];
    this.yaw = 0; this.pitch = 0.12; this.orbit = 0; this.orbitT = 0; this.dist = 6; this.fov = T.fovDeg;
    this.eye = new THREE.Vector3(); this.at = new THREE.Vector3(); this.focus = new THREE.Vector3(); this.pivot = new THREE.Vector3();
    this.snap = true; this.mode = 0; this.t = 0; this.cine = null; this.hurt = 0; this.seed = 1;
    this.v = new THREE.Vector3();
    this.perf = { acc: 0, n: 0, good: 0 };
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  setQuality(name) { this.q = QUALITY[name]; this.r.setQuality(this.q); }
  resize() { this.r.resize(); }

  /** Returns true when even the lowest resolution can't keep up. */
  adapt(dt) {
    if (this.fixed || dt > 1.5) return false;
    const P = this.perf; P.acc += dt; P.n++;
    if (P.acc < 2) return false;
    const ms = (P.acc / P.n) * 1000; P.acc = P.n = 0;
    let s = this.r.scale;
    if (ms > 40 && s <= 0.6) { if ((P.bad = (P.bad || 0) + 1) >= 2) { P.bad = 0; return true; } } else P.bad = 0;
    if (ms > 26 && s > 0.6) { s = Math.max(0.6, s - (ms > 60 ? 0.2 : 0.1)); P.good = 0; }
    else if (ms < 18 && s < 1 && ++P.good > 3) { s = Math.min(1, s + 0.05); P.good = 0; }
    if (s !== this.r.scale) { this.r.scale = s; this.r.resize(); }
    return false;
  }
  /** Advance the camera without drawing. */
  follow(g, dt) { this.updateCamera(g, dt); this.applyCamera(g, dt); this.r.updateFrustum(); }

  // ------------------------------------------------------------ effects
  puff(x, y, z, o = {}) {
    if (this.parts.length > 700) this.parts.shift();
    this.parts.push({ x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life: 0, max: o.max || 1, s0: o.s0 ?? 0.5, s1: o.s1 ?? 1.5, col: o.col ?? 0xffffff, a: o.a ?? 0.6, kind: o.kind ?? S.SMOKE, add: !!o.add, g: o.g || 0, drag: o.drag ?? 1.5, k: o.k || 1, rot: this.rnd() * 6, spin: o.spin || 0, e: this.rnd(), st: o.st || 1 });
  }
  burst(x, y, z, n, o) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * 6.283, u = this.rnd(), sp = (o.sp || 5) * (0.4 + this.rnd() * 0.8);
      this.puff(x, y, z, { ...o, col: Array.isArray(o.cols) ? o.cols[i % o.cols.length] : o.col, vx: Math.cos(a) * sp + (o.vx || 0), vz: Math.sin(a) * sp + (o.vz || 0), vy: (o.up ?? 3) * (0.4 + u), max: (o.max || 0.8) * (0.6 + this.rnd() * 0.6) });
    }
  }
  ring(x, z, col, r = 8, max = 0.6, y = 0.25, a = 0.8) { this.rings.push({ x, y, z, col, r, t: 0, max, a }); }

  fx(type, d, g) {
    const confetti = [0xff1744, 0xffea00, 0x00e676, 0x2979ff, 0xff9100, 0xe040fb];
    switch (type) {
      case 'crash':
        this.burst(d.x, 0.8, d.z, 4 + d.k * 16, { kind: S.STAR, add: true, col: 0xffb040, k: 4, s0: 0.25, s1: 0.05, sp: 5 + d.k * 6, up: 5, g: 14, max: 0.5, drag: 0.5 });
        if (d.k > 0.3) { this.burst(d.x, 0.8, d.z, 6, { col: 0xbbbbbb, s0: 0.5, s1: 1.8, a: 0.4, sp: 2, up: 1.5, max: 1 }); this.burst(d.x, 0.8, d.z, 6, { kind: S.CHIP, cols: [0x333333, 0xcccccc, 0x884422], s0: 0.07, s1: 0.07, a: 1, sp: 5, up: 5, g: 16, max: 0.9, spin: 12 }); }
        break;
      case 'hit': this.burst(d.x, 1.3, d.z, d.heavy ? 10 : 6, { kind: S.STAR, add: true, col: 0xfff0a0, k: 3, s0: 0.4, s1: 0.05, sp: 5, up: 3, max: 0.3 }); this.puff(d.x, 1.3, d.z, { kind: S.GLOW, add: true, col: 0xffffff, k: 2, s0: 0.6, s1: 1.4, max: 0.12, a: 0.8 * this.settings.flash }); break;
      case 'ko': this.burst(d.x, 1.3, d.z, 16, { kind: S.STAR, add: true, col: 0xffd740, k: 3, s0: 0.45, s1: 0.1, sp: 6, up: 5, max: 0.6, g: 6 }); this.ring(d.x, d.z, 0xffd740, 4, 0.4); break;
      case 'clang': case 'targetHit': this.burst(d.x, 1.2, d.z, 12, { kind: S.STAR, add: true, col: 0xffc860, k: 4, s0: 0.35, s1: 0.05, sp: 7, up: 5, g: 12, max: 0.45 }); break;
      case 'splat': this.burst(d.x, d.y, d.z, 10, d.kind === 'tomato' ? { kind: S.CHIP, col: 0xff3d00, s0: 0.09, s1: 0.04, a: 1, sp: 4, up: 4, g: 14, max: 0.5 } : { kind: S.CHIP, cols: [0x7cb342, 0xffffff, 0x8d6e63], s0: 0.08, s1: 0.05, a: 1, sp: 4, up: 4, g: 14, max: 0.5 }); break;
      case 'thud': this.burst(d.x, 0.6, d.z, 6, { col: 0xd8c8b0, s0: 0.4, s1: 1.2, a: 0.5, sp: 2.5, up: 1.5, max: 0.7 }); break;
      case 'smash': {
        const cols = { crates: [0xff8f00, 0x1e88e5, 0x8bc34a], pots: [0xb5562e, 0xd7824a], sacks: [0xe8dcc0, 0xc8b088], barrel: [0x1565c0, 0x90caf9], barrier: [0xfbc02d, 0x222222], tyres: [0x222222], cones: [0xff6d00, 0xffffff], chair: [0xd32f2f, 0xffffff] }[d.kind];
        this.burst(d.x, 0.6, d.z, 12, { kind: S.CHIP, cols, s0: 0.11, s1: 0.08, a: 1, sp: 5, up: 6, g: 16, max: 1, spin: 10 });
        this.burst(d.x, 0.4, d.z, 4, { col: 0xcdbb9f, s0: 0.5, s1: 1.6, a: 0.4, sp: 2, up: 1, max: 0.8 });
        break;
      }
      case 'honk': if (d.self || d.peer) { const c = d.car, o = c ? c.hl + 1 : 1, fx = c ? Math.sin(c.a) * o : 0, fz = c ? Math.cos(c.a) * o : 0; this.ring(d.x + fx, d.z + fz, d.peer ? 0x80d8ff : 0xffc040, d.self ? 11 : 8, 0.45, 0.25, 0.5); this.ring(d.x + fx, d.z + fz, 0xffe0a0, 6, 0.3, 0.25, 0.35); } break;
      case 'land': this.burst(d.car.x, 0.3, d.car.z, 12, { col: 0xcdbb9f, s0: 0.6, s1: 2.2, a: 0.45, sp: 5, up: 1, max: 0.9 }); break;
      case 'step': case 'roll': case 'jump': this.burst(d.x, 0.15, d.z, 4, { col: 0xcdbb9f, s0: 0.2, s1: 0.6, a: 0.35, sp: 1.5, up: 0.6, max: 0.5 }); break;
      case 'wreck': if (!d.soft) { this.burst(d.x, 1.2, d.z, 18, { kind: S.GLOW, add: true, col: 0xff7a20, k: 3, s0: 1.2, s1: 2.6, a: 0.8, sp: 5, up: 5, max: 0.7 }); } this.burst(d.x, 1.5, d.z, 14, { col: 0x333333, s0: 1, s1: 3.5, a: 0.6, sp: 3, up: 4, max: 2 }); break;
      case 'checkpoint': case 'mango': case 'kite': case 'pickup': case 'respray': case 'called': {
        const col = { mango: 0xffb300, kite: 0xff4081, pickup: d.kind === 'chai' ? 0xffcc80 : 0x9ccc65, respray: 0x69f0ae, called: 0xffd700 }[type] || 0xffd740;
        if (type === 'mango' && !d.mine && Math.hypot(d.x - g.player.x, d.z - g.player.z) > 60) break;
        this.burst(d.x, 1.2, d.z, type === 'pickup' ? 10 : 22, { kind: S.STAR, add: true, col, k: 3, s0: 0.5, s1: 0.1, sp: 6, up: 6, g: 8, max: 0.8 });
        if (type !== 'pickup') this.ring(d.x, d.z, col, 8, 0.6, 0.25, 0.6);
        break;
      }
      case 'missionPass': case 'eventEnd': {
        if (type === 'eventEnd' && !d.pay) break;
        const p = g.player;
        for (let i = 0; i < 3; i++) this.burst(p.x, 3 + i, p.z, 40, { kind: S.CHIP, cols: confetti, s0: 0.1, s1: 0.1, a: 1, sp: 8, up: 9, g: 7, max: 2.6, spin: 9, drag: 1.2, st: 0.6 });
        break;
      }
      case 'hurt': this.hurt = 1; break;
      case 'nearMiss': this.burst(d.x, 1, d.z, 5, { kind: S.STAR, add: true, col: 0x80d8ff, k: 3, s0: 0.4, s1: 0, sp: 3, up: 2, max: 0.35 }); break;
      case 'moo': if (d.happy) this.burst(d.x, 2, d.z, 10, { kind: S.CHIP, cols: [0xff9800, 0xffd600], s0: 0.08, s1: 0.08, a: 1, sp: 2, up: 3, g: 5, max: 1.2, spin: 6 }); break;
      case 'cut': this.snap = true; this.parts.length = 0; this.skids.length = 0; this.rings.length = 0; break;
    }
  }

  // ------------------------------------------------------------ camera
  look(dx, dy) {
    this.orbitT = T.orbitReturnSec;
    if (this.onFoot) this.yaw = wrap(this.yaw - dx); else this.orbit = wrap(this.orbit - dx);
    this.pitch = clamp(this.pitch + dy, -0.15, 1.1);
  }
  updateCamera(g, dt) {
    const p = g.player, cam = this.cam, st = this.settings;
    const ride = p.car || (p.ride && g.peers.get(p.ride));
    const spec = ride ? VEHICLES[ride.type] : null;
    this.onFoot = !spec;
    const sp = ride ? Math.abs(ride.v) : 0;
    this.orbitT -= dt;
    let dist, height, look = 0;
    if (this.snap) { this.yaw = p.a; this.orbit = 0; this.pitch = spec ? T.camDrivePitchRad : T.camFootPitchRad; this.pivot.set(p.x, p.y, p.z); this.dist = spec ? spec.cam : T.camFootDistM; }
    if (spec) {
      let target = ride.a;
      if (p.car && sp > 6 && !p.car.air) { const va = Math.atan2(p.car.vx, p.car.vz); if (p.car.v > 0) target = ride.a + wrap(va - ride.a) * 0.6; }
      this.yaw = dampAngle(this.yaw, target, sp > 1 ? T.camYawPerSec * (0.5 + Math.min(1, sp / 15)) : 1.2, dt);
      if (this.orbitT <= 0 && sp > 3) { this.orbit = damp(this.orbit, 0, 2.5, dt); this.pitch = damp(this.pitch, T.camDrivePitchRad, 2, dt); }
      const zoom = [1, 1.45, 0.62][this.mode];
      dist = spec.cam * T.camDistRatio * zoom * (1 + clamp(sp / 40, 0, 1) * 0.18 + (p.car?.boost ? 0.12 : 0));
      height = 1.0 + spec.hgt * 0.55 + (this.mode === 1 ? 1.2 : 0);
      look = T.camLookAheadM * clamp(sp / 25, 0, 1);
    } else {
      // drift behind the runner when they're heading away
      const mv = Math.hypot(p.vx, p.vz);
      if (this.orbitT <= 0 && mv > 2) {
        const d = wrap(p.a - this.yaw);
        if (this.autoFollow) this.yaw = dampAngle(this.yaw, p.a, this.autoFollow * 0.5, dt);
        else if (Math.abs(d) < 2.2) this.yaw = wrap(this.yaw + d * Math.min(1, dt * (this.touch ? 1.6 : 0.9) * Math.min(1, Math.abs(d))));
      }
      const fight = g.foes.some((f) => f.hp > 0 && f.state !== 'idle' && Math.abs(f.x - p.x) < 14 && Math.abs(f.z - p.z) < 14);
      dist = T.camFootDistM * [1, 1.35, 0.75][this.mode] + (fight ? 1.6 : 0);
      height = 1.55;
    }
    if (p.down) { this.yaw += dt * 0.5; dist += 3; }
    const portrait = cam.aspect < 1 ? 1 + (1 - cam.aspect) * 0.7 : 1;
    dist *= portrait;
    this.dist = this.snap ? dist : damp(this.dist, dist, 3, dt);
    // follow tightly in xz, softly in y
    const ky = this.snap ? 1 : 1 - Math.exp(-(spec ? 10 : 8) * dt);
    this.pivot.x = p.x; this.pivot.z = p.z; this.pivot.y += (p.y - this.pivot.y) * ky;
    this.h = this.snap || !this.h ? height : damp(this.h, height, 4, dt);
    const yaw = this.yaw + this.orbit, pitch = this.pitch + (spec ? 0.08 : 0.06);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), cp = Math.cos(pitch);
    let ex = this.pivot.x - fx * this.dist * cp, ez = this.pivot.z - fz * this.dist * cp, ey = this.pivot.y + this.h + Math.sin(pitch) * this.dist;
    // keep out of walls
    const t = rayCast(this.pivot.x, this.pivot.z, ex, ez, Math.min(ey, 2.5));
    const allowed = t < 1 ? Math.max(0.25, t - 0.6 / this.dist) : 1;
    this.boom = this.snap || allowed < (this.boom ?? 1) ? allowed : damp(this.boom, allowed, 3, dt);
    ex = lerp(this.pivot.x, ex, this.boom); ez = lerp(this.pivot.z, ez, this.boom); ey = lerp(this.pivot.y + this.h, ey, this.boom) + (1 - this.boom) * 0.8;
    this.eye.set(ex, Math.max(0.5, ey), ez);
    this.lookK = damp(this.lookK || 0, look, 3, dt);
    this.at.set(this.pivot.x + fx * this.lookK, this.pivot.y + this.h + (spec ? 0.5 : 0.2), this.pivot.z + fz * this.lookK);
    let fov = T.fovDeg + (cam.aspect < 1 ? 12 : 0);
    if (T.on.speedFov && st.motion) fov += clamp((sp - 12) / 30, 0, 1) * T.fovBoostDeg * 0.7 + (p.car?.boost ? 6 : 0);
    this.fov = this.snap ? fov : damp(this.fov, fov, 4, dt);
    this.snap = false;
  }

  applyCamera(g, dt) {
    const cam = this.cam;
    if (this.cine) { this.eye.copy(this.cine.eye); this.at.copy(this.cine.at); cam.fov = this.cine.fov || 55; }
    else cam.fov = this.fov;
    cam.position.copy(this.eye);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.at);
    const sh = T.on.shake ? g.trauma * g.trauma * this.settings.shake : 0;
    if (sh > 0.001 && !this.cine) {
      const t = this.t * 38;
      cam.position.x += Math.sin(t * 1.1) * sh * T.shakeMaxM; cam.position.y += Math.sin(t * 1.7 + 1) * sh * T.shakeMaxM;
      cam.rotateZ(Math.sin(t * 0.9 + 2) * sh * T.shakeMaxRad);
    }
    if (this.cine?.roll) cam.rotateZ(this.cine.roll);
    cam.near = 0.3;
    if (this.cine && (this.cine.shift || this.cine.lift)) cam.setViewOffset(1000, 1000, (this.cine.shift || 0) * 1000, (this.cine.lift || 0) * 1000, 1000, 1000);
    else if (!this.cine && this.touch && cam.aspect < 0.8) cam.setViewOffset(1000, 1000, 0, 150, 1000, 1000); // lift the action clear of the thumbs
    else if (cam.view?.enabled) cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }
  get heading() { return this.yaw + this.orbit; }

  /** World -> css pixels. */
  project(x, y, z, out = {}) {
    const v = this.v.set(x, y, z).project(this.cam);
    out.x = (v.x * 0.5 + 0.5) * this.r.w; out.y = (-v.y * 0.5 + 0.5) * this.r.h; out.behind = v.z > 1; out.vis = !out.behind && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
    return out;
  }

  // ------------------------------------------------------------ actors
  person(look, x, y, z, a, tint, phase, stride, pose, poseT, o = {}) {
    const d = Math.hypot(x - this.eye.x, z - this.eye.z);
    if (d > 130 || !this.r.visible(x, y + 1, z, 1.5)) return;
    const pool = this.world.people[look][d > 38 ? 1 : 0];
    let A = CLOTH[tint % 12], B = PANTS[(tint >> 3) % 7], C = CLOTH[(tint * 7 + 3) % 12];
    const skin = SKINS[(tint >> 2) % 6];
    if (look === 'cop') { A = tint % 2 ? 0xf2f2f2 : 0xc8b48a; B = tint % 2 ? 0x6d5a44 : 0xb09c74; }
    else if (look === 'goon' || look === 'brute') { A = look === 'brute' ? 0x311b92 : o.ranged ? 0x00897b : 0x6a1b9a; B = 0x26232e; }
    else if (look === 'kurta') { B = 0xeeeae0; if (tint % 3 === 0) A = 0xf3ead8; }
    else if (look === 'shirt' && tint % 4 === 0) A = [0xdfe7ef, 0xf5f5f5, 0xc5cae9][tint % 3];
    if (o.cols) [A, B, C] = o.cols;
    const fall = o.fall || 0;
    let pitch = -fall + (o.pitch || 0), roll = o.roll || 0;
    if (pose === POSE.ROLL) { pitch = poseT * 6.283; y += Math.sin(poseT * Math.PI) * 0.5; }
    pool.add(x, y + fall * 0.1, z, a, pitch, roll, o.s || 1, (o.flash || 0) * 0.7, A, B, C, skin, phase, stride, pose + clamp(poseT || 0, 0, 0.99), o.item ? 1 : 0);
    if (d < 50 && !o.noBlob) this.r.decal.add(S.BLOB, x, (o.gy ?? y) + 0.04, z, 0.5, 0x000000, 0.35);
  }

  car(c, g, isPlayer) {
    const d = Math.hypot(c.x - this.eye.x, c.z - this.eye.z);
    const S_ = c.spec, night = this.r.night;
    if (d > this.q.far * 0.6) return;
    const vis = this.r.visible(c.x, c.y + 1, c.z, S_.len * 0.7 + 1);
    if (!vis && d > 30) return;
    const lod = d > (this.q.detail >= 1 ? 55 : 38) ? 1 : 0;
    const pool = this.world.carPool(c.type, c.variant || 0, lod);
    const id = c.rider ?? c.id;
    const seat = SEAT[S_.key];
    const occupied = !!c.driver;
    const hideBaked = !occupied || ((isPlayer || c.peer) && seat);
    let lights = (occupied && night > 0.25 ? 1 : 0);
    if (c.siren) lights = 2;
    if (occupied && !isPlayer && !c.peer) { if (id % 3 !== 0) lights += 4; if (id % 4 === 1) lights += 8; }
    if (c.wedding) lights += 8;
    if (c.pillion && S_.key === 'auto') lights += 4;
    const col = c.wrecked ? 0x3a3330 : c.color;
    const gy = c.y;
    pool.add(c.x, gy, c.z, c.a, c.pitch || 0, c.roll || 0, hideBaked ? -1 : 1, c.flash > 0 ? (isPlayer ? 0.08 : 0.22) : 0, col, CLOTH[id % 12], CLOTH[(id * 5 + 2) % 12], SKINS[id % 6], c.wheel || 0, c.steer || 0, c.braking ? 1 : 0, lights);
    const fx = Math.sin(c.a), fz = Math.cos(c.a);
    if (seat && occupied && (isPlayer || c.peer) && vis) {
      const ox = c.x + fx * seat[2], oz = c.z + fz * seat[2];
      this.person('hero', ox, gy + seat[1], oz, c.a, 3, 0, 0, seat[3], 0, { cols: c.peerCols || this.heroCols, pitch: c.pitch, roll: c.roll, noBlob: true });
      if (c.pillion) { const back = S_.bike ? 0.36 : 0; if (back) this.person('hero', ox - fx * back, gy + seat[1] + 0.05, oz - fz * back, c.a, 5, 0, 0, POSE.PILLION, 0, { cols: [c.pillion, 0x263238, 0xffffff], pitch: c.pitch, roll: c.roll, noBlob: true }); }
    }
    if (!vis) return;
    if (d < 90) this.r.decal.add(S.BLOB, c.x, 0.05, c.z, S_.wid * 0.72, 0x000000, (this.q.shadow ? 0.4 : 0.55) * clamp(1 - gy / 4, 0.2, 1), 1, c.a, (S_.len / S_.wid) * 0.82);
    if (night > 0.25 && occupied && d < 140) {
      const k = smooth((night - 0.25) / 0.4);
      const hx = c.x + fx * c.hl, hz = c.z + fz * c.hl;
      if (d < 80) this.r.glow.add(S.CONE, hx + fx * 6, 0.08, hz + fz * 6, 2.6 + c.hw, 0xffe2b0, 0.32 * k, 1, c.a, 2.4);
      // lamp flares, stronger when facing us
      const tx = (this.eye.x - c.x) / (d || 1), tz = (this.eye.z - c.z) / (d || 1), face = tx * fx + tz * fz;
      if (face > 0.2) for (const s of S_.small ? [0] : [-0.65, 0.65]) this.r.glow.add(S.GLOW, hx + fz * s * c.hw + fx * 0.2, gy + 0.8, hz - fx * s * c.hw + fz * 0.2, 0.9 + d * 0.012, 0xffe8c0, 0.55 * k * face, 1.6);
      if (face < -0.2) for (const s of S_.bike ? [0] : [-0.65, 0.65]) this.r.glow.add(S.GLOW, c.x - fx * (c.hl + 0.15) + fz * s * c.hw, gy + 0.85, c.z - fz * (c.hl + 0.15) - fx * s * c.hw, (c.braking ? 0.7 : 0.4) * (isPlayer ? 0.6 : 1), 0xff2010, 0.5 * k, 1.3);
    }
    if (c.siren) {
      const ph = Math.floor(this.t * 5) % 2, fl = 0.35 + 0.65 * this.settings.flash;
      const y = gy + S_.hgt + (S_.bike ? -0.5 : 0.25);
      this.r.glow.add(S.GLOW, c.x + fz * 0.35, y, c.z - fx * 0.35, ph ? 2.6 : 1.2, 0xff2020, (ph ? 0.9 : 0.3) * fl + 0.1, 2.5);
      this.r.glow.add(S.GLOW, c.x - fz * 0.35, y, c.z + fx * 0.35, ph ? 1.2 : 2.6, 0x2050ff, (ph ? 0.3 : 0.9) * fl + 0.1, 2.5);
      if (d < 70) this.r.glow.add(S.POOL, c.x, 0.1, c.z, 7, ph ? 0xff2020 : 0x2050ff, (0.12 + night * 0.3) * fl, 1.5);
    }
    if (c.hornT > 0 && !isPlayer && d < 45 && this.settings.captions) this.honkers.push(c);
  }

  // ------------------------------------------------------------ frame
  draw(g, dt) {
    this.t += dt;
    const r = this.r, W = this.world, p = g.player;
    this.heroCols = this.heroCols || [0x00897b, 0x283593, 0xfafafa];
    r.u.uTime.value = this.t;
    r.u.uSiren.value = 0.3 + 0.7 * this.settings.flash; r.u.uFlashK.value = this.settings.flash;
    if (Math.abs((this.hourSet ?? -1) - g.hour) > 0.01) { r.setHour(g.hour); this.hourSet = g.hour; }
    this.updateCamera(g, dt);
    this.applyCamera(g, dt);
    r.u.uSee.value.set(p.x, p.y + 1.2, p.z, this.cine ? 0 : 1);
    r.updateFrustum();
    const fw = this.cine ? this.at : this.v.set(p.x + Math.sin(this.heading) * 25, 0, p.z + Math.cos(this.heading) * 25);
    this.focus.set(fw.x, 0, fw.z);
    W.cull(this.eye, this.focus);
    W.begin();
    this.honkers = [];
    const night = r.night;

    // vehicles
    let dyn = 0;
    for (const c of g.traffic.cars) {
      if (c.dead) continue;
      const mine = c === p.car;
      if (mine) { c.pillion = 0; for (const q of g.peers.values()) if (q.ride === g.street.seat && q.ready) c.pillion = q.color; if (g.missions.cur && g.missions.step_?.care) c.pillion = 0xffffff; }
      this.car(c, g, mine);
      if (dt > 0) this.carFx(c, dt, mine);
      if (c.siren && dyn < 2 && night > 0.2 && Math.abs(c.x - p.x) < 50 && Math.abs(c.z - p.z) < 50) r.setDyn(dyn++, c.x, 3, c.z, 14, Math.floor(this.t * 5) % 2 ? 0xff2010 : 0x1040ff, 1.5 * (0.4 + 0.6 * this.settings.flash));
    }
    if (p.car && night > 0.25) r.setDyn(dyn++, p.x + Math.sin(p.a) * 9, 2.5, p.z + Math.cos(p.a) * 9, 16, 0xffe0b0, 1.6 * night);
    if (p.car?.boost) r.setDyn(dyn++, p.x - Math.sin(p.a) * 2.5, 1, p.z - Math.cos(p.a) * 2.5, 8, 0x40a0ff, 2);
    r.clearDyn(dyn);

    // people
    if (!p.car && !p.ride && !this.hidePlayer) {
      const gy = kerbAt(p.x, p.z);
      const armed = p.swing >= 0 || p.pose === POSE.GUARD || g.foes.some((f) => f.hp > 0 && f.state !== 'idle');
      const blink = p.mercy > 0 && p.rollT <= 0 && p.hurtAgo < 1 && Math.floor(this.t * 20) % 2 ? 0.5 : 0;
      this.person('hero', p.x, p.y + gy, p.z, p.a, 3, p.phase, p.stride, p.pose, p.poseT, { cols: this.heroCols, fall: p.fall, item: armed, flash: blink, gy });
    }
    for (const q of g.crowd.list) {
      const gy = kerbAt(q.x, q.z);
      this.person(q.look, q.x, q.y + gy, q.z, q.a, q.tint, q.phase, q.stride, q.pose, q.poseT, { fall: q.fall, item: q.item, cols: CAST_LOOK[q.who], gy });
    }
    for (const f of g.foes) {
      const gy = kerbAt(f.x, f.z);
      const sink = f.state === 'ko' && f.t > 5 ? (f.t - 5) * 0.5 : 0;
      this.person(f.look, f.x, f.y + gy - sink, f.z, f.a, f.tint, f.phase, f.stride, f.pose, f.poseT, { fall: f.fall, item: f.item, flash: Math.max(0, f.flash), ranged: f.F.ranged, gy, s: f.F.armor ? 1.12 : 1 });
      if (f.state === 'windup') {
        const k = f.poseT;
        if (f.F.ranged) r.glow.add(S.GLOW, f.x, 2.3, f.z, 0.5 + k * 0.6, 0xff3d00, 0.9, 2);
        else { r.glow.add(S.RING, f.x + Math.sin(f.a) * 1.2, 0.12, f.z + Math.cos(f.a) * 1.2, f.F.reach * (0.5 + k * 0.6), 0xff3020, 0.9, 2, 0, 1, 1); r.glow.add(S.STAR, f.x, 2.35, f.z, 0.45 + k * 0.3, 0xff4020, 1, 3, this.t * 8); }
      }
      if (f.state === 'ko' && f.t < 4) for (let i = 0; i < 3; i++) { const a = this.t * 5 + i * 2.1; r.glow.add(S.STAR, f.x - Math.sin(f.a) * 1.5 + Math.cos(a) * 0.4, 0.6, f.z - Math.cos(f.a) * 1.5 + Math.sin(a) * 0.4, 0.22, 0xffe040, 1, 2.5, a); }
    }
    // background cricketers
    if (Math.abs(this.eye.x + 167) < 160 && Math.abs(this.eye.z - 54) < 160) {
      this.fielders ||= city.props.filter((q) => q.kind === 'fielder');
      this.fielders.forEach((q, i) => this.person('shirt', q.x, 0.05, q.z, q.a + Math.sin(this.t * 0.3 + i) * 0.5, i, 0, 0, i === 0 ? POSE.SWING1 : (Math.sin(this.t * 0.7 + i * 3) > 0.93 ? POSE.CHEER : 0), (this.t * 0.8) % 1 * 0.99, { cols: [0xffffff, 0xf0f0f0, 0], item: i === 0 }));
    }
    this.extras ||= city.props.filter((q) => q.kind === 'extra');
    for (let i = 0; i < this.extras.length; i++) {
      const q = this.extras[i];
      if (Math.abs(q.x - this.eye.x) > 110 || Math.abs(q.z - this.eye.z) > 110) continue;
      const dance = q.mood === 'dance', hop = dance ? Math.abs(Math.sin(this.t * 6 + i)) * 0.18 : 0;
      this.person(EXTRAS[i % EXTRAS.length], q.x, 0.05 + hop, q.z, q.a + (dance ? Math.sin(this.t * 1.5 + i) * 0.8 : 0), i * 53 + 7, 0, 0, dance ? (i % 3 ? POSE.CHEER : POSE.HALT) : 0, 0, { item: !dance && i % 4 === 0 && EXTRAS[i % EXTRAS.length] !== 'shirt' && EXTRAS[i % EXTRAS.length] !== 'kurta', gy: 0.05 });
    }
    for (const c of g.cows) {
      const d = Math.hypot(c.x - this.eye.x, c.z - this.eye.z);
      if (d > 160 || !r.visible(c.x, 1, c.z, 2)) continue;
      const cc = c.name ? [0xfaf6ee, 0xd7ccc8, 0xff4081] : COW_COLS[c.tint % 5];
      W.cows[d > 50 ? 1 : 0].add(c.x, 0, c.z, c.a, 0, 0, 1.05, 0, cc[0], cc[1], cc[2], 0, c.phase, c.stride, c.sit, c.look);
      if (d < 70) r.decal.add(S.BLOB, c.x, 0.05, c.z, 0.75, 0, 0.4, 1, c.a, 1.9);
    }
    // peers
    for (const q of g.peers.values()) {
      if (!q.ready || q.ride) continue;
      const cols = [q.color, 0x263238, 0xffffff];
      if (q.type) {
        const b = (q.body ||= { id: q.id, variant: q.variant || 0 });
        Object.assign(b, { type: q.type, spec: VEHICLES[q.type], x: q.x, y: q.y || 0, z: q.z, a: q.a, v: q.v, color: q.color, driver: 'peer', peer: true, peerCols: cols, wheel: (b.wheel || 0) + (q.v * dt) / 0.33, braking: !!(q.f & 1), boost: !!(q.f & 2), vx: Math.sin(q.a) * q.v, vz: Math.cos(q.a) * q.v, hp: 100, roll: 0, pitch: 0 });
        b.hw = b.spec.wid / 2; b.hl = b.spec.len / 2; b.variant = q.variant || 0;
        b.pillion = p.ride === q.id ? this.heroCols[0] : 0;
        for (const o of g.peers.values()) if (o.ride === q.id) b.pillion = o.color;
        if (q.f & 4) b.roll = b.spec.bike ? 0.3 : 0;
        this.car(b, g, false); if (dt > 0) this.carFx(b, dt, false);
      } else {
        q.phase = (q.phase || 0) + dt * (q.v > 0.3 ? 4 + q.v * 1.25 : 0);
        const pose = q.f & 8 ? POSE.SWING1 : q.f & 16 ? POSE.AIR : q.f & 32 ? POSE.ROLL : 0;
        this.person('hero', q.x, (q.y || 0) + kerbAt(q.x, q.z), q.z, q.a, q.id, q.phase, clamp(q.v / 5, 0, 1.1), pose, (this.t * 3) % 1, { cols, item: !!(q.f & 8) });
      }
      r.glow.add(S.RING, q.x, 0.1, q.z, q.type ? 2.6 : 1, q.color, 0.5, 1.5);
    }

    // props
    for (const s of g.smash) if (Math.abs(s.x - this.eye.x) < 90 && Math.abs(s.z - this.eye.z) < 90) W.props[s.kind].add(s.x, s.y + 0.15 + (s.hit && !s.vy ? 0.2 : 0), s.z, s.a, s.rx, 0, 1, 0, 0xffffff, 0, 0, 0);
    for (const b of g.barriers) { W.props.barrier.add(b.x, b.y, b.z, b.a, b.rx, 0, 1, 0, 0xffffff, 0, 0, 0); if (!b.hit) r.glow.add(S.GLOW, b.x, 1.6, b.z, 0.8, 0xff3020, 0.5 + 0.5 * Math.sin(this.t * 10) * this.settings.flash, 2); }
    for (const s of g.shots) {
      W.items[s.kind === 'tomato' ? 'tomato' : 'coconut'].add(s.x, s.y, s.z, s.t * 9, s.t * 7, 0, 1.2, 0, 0xffffff, 0, 0, 0);
      if (!s.mine && !s.fx) r.glow.add(S.RING, s.tx, 0.12, s.tz, 1.3, 0xff3d00, 0.9, 2, 0, 1, 1);
      r.glow.add(S.GLOW, s.x, s.y, s.z, 0.6, s.mine || s.fx ? 0xc6ff00 : 0xff3d00, 0.5, 1.5);
    }
    const item = (k, x, y, z, s, col, a = this.t * 2) => { W.items[k].add(x, y + Math.sin(this.t * 3 + x) * 0.15, z, a, 0, 0, s, 0, 0xffffff, 0xffffff, 0, 0); r.glow.add(S.GLOW, x, y, z, 1.3 * s, col, 0.35, 1.3); };
    for (const k of g.pickups) item(k.kind, k.x, 0.8, k.z, 1, k.kind === 'cash' ? 0x9ccc65 : 0xffb74d);
    if (!this.clean) {
      for (const k of KITES) if (!(g.save.kites & (1 << k.id)) && Math.abs(k.x - p.x) < 120 && Math.abs(k.z - p.z) < 120) {
        const [a, b] = KITE_COLS[k.hue], y = 1.8 + Math.sin(this.t * 2 + k.id) * 0.3;
        W.items.kite.add(k.x, y, k.z, this.t * 1.5 + k.id, 0, Math.sin(this.t * 2.3) * 0.3, 1.1, 0, a, b, 0, 0);
        r.glow.add(S.GLOW, k.x, y, k.z, 1.8, a, 0.4, 1.5);
      }
      CHAI.forEach((c, i) => { if (g.chaiCd[i] <= 0 && Math.abs(c.x - p.x) < 90 && Math.abs(c.z - p.z) < 90) item('chai', c.x, 1.3, c.z, 0.9, 0xffa040); });
      for (const G of GARAGES) if (Math.abs(G.x - p.x) < 160 && Math.abs(G.z - p.z) < 160) {
        item('wrench', G.x, 3.2, G.z, 2.2, 0x40c4ff);
        r.glow.add(S.RING, G.x, 0.1, G.z, 7, 0x40ffb0, 0.55, 1.5, 0, 1, 0.6);
      }
    }
    // kites riding the wind over the rooftops, purely for joy
    for (let i = 0; i < 14; i++) {
      const kx = -250 + ((i * 97) % 520), kz = -250 + ((i * 173) % 520);
      if (Math.abs(kx - this.eye.x) > 260 || Math.abs(kz - this.eye.z) > 260) continue;
      const [a, b] = KITE_COLS[i % 6];
      W.items.kite.add(kx + Math.sin(this.t * 0.5 + i) * 6, 38 + (i % 5) * 7 + Math.sin(this.t * 0.8 + i * 2) * 3, kz, this.t * 0.2 + i, -0.5, Math.sin(this.t * 1.3 + i) * 0.4, 2.6, 0, a, b, 0, 0);
    }
    // metro
    for (let i = 0; i < 2; i++) {
      const span = 1500, u = ((g.clock + 40) * 17 + i * 700) % span, z = i ? 750 - u : u - 750;
      W.items.metro.add(city.metro.x + (i ? 2.1 : -2.1), city.metro.y + 0.4, z, 0, 0, 0, 1, 0, 0xffffff, 0, 0, 0);
    }
    const h = g.police.heli;
    if (h) {
      W.items.heli.add(h.x, h.y, h.z, h.a, 0.15, 0, 1.5, 0, 0xffffff, 0, 0, 0);
      W.items.rotor.add(h.x, h.y + 2.75, h.z, this.t * 25, 0.15, 0, 1.5, 0, 0xffffff, 0, 0, 0);
      r.glow.add(S.GLOW, h.x, h.y - 2, h.z, 3, Math.floor(this.t * 4) % 2 ? 0xff2020 : 0x3060ff, 0.8, 2);
      if (!h.leaving) { const L = g.police.seen ? p : g.police.last; r.glow.add(S.POOL, L.x, 0.15, L.z, 8, 0xfff4d0, 0.12 + night * 0.16, 1.2); r.glow.add(S.RING, L.x, 0.16, L.z, 7, 0xfff4d0, 0.5, 1.4, 0, 1, 1); const near = clamp((Math.hypot(L.x - this.eye.x, L.z - this.eye.z) - 14) / 30, 0, 1); if (near > 0) r.glow.add(S.BEAM, L.x, 0, L.z, 4, 0xfff4d0, (0.06 + night * 0.14) * near, 1, 0, h.y); }
    }

    // street life after dark, signals always
    if (night > 0.15) for (const L of W.scenery.glows) {
      const dx = L[0] - this.eye.x, dz = L[2] - this.eye.z;
      if (dx * dx + dz * dz < 260 * 260 || L[4] > 10) r.glow.add(S.GLOW, L[0], L[1], L[2], L[4], L[3], 0.5 * night, 1.6);
    }
    for (const L of W.scenery.lamps) {
      if (Math.abs(L.x - this.eye.x) > 130 || Math.abs(L.z - this.eye.z) > 130) continue;
      const on = signalGreen(L.n, L.axis, g.clock);
      r.glow.add(S.GLOW, L.x, L.y + (on ? -0.35 : 0.35), L.z, 0.75, on ? 0x20ff60 : 0xff2010, 1, 3);
    }

    if (!this.clean) this.drawMarkers(g);
    this.drawParts(dt);
    W.end();

    // lens
    const sp = p.car ? Math.abs(p.car.v) : 0;
    r.fx.speed = damp(r.fx.speed, this.settings.motion && !this.cine ? clamp((sp - 22) / 20, 0, 0.6) + (p.car?.boost ? 0.5 : 0) : 0, 5, dt || 1);
    this.hurt = Math.max(0, this.hurt - dt * 2.5);
    const low = !p.car && p.hp < 30 && !p.down ? 0.25 + Math.sin(this.t * 5) * 0.1 : 0;
    r.fx.hurt = Math.max(this.hurt * 0.6, low) * (0.3 + 0.7 * this.settings.flash);
    r.fx.desat = damp(r.fx.desat, p.down ? 0.9 : 0, 4, dt || 1);
    r.render(this.focus);
  }

  carFx(c, dt, mine) {
    const near = Math.abs(c.x - this.eye.x) < 70 && Math.abs(c.z - this.eye.z) < 70;
    if (!near) return;
    const fx = Math.sin(c.a), fz = Math.cos(c.a), bx = c.x - fx * c.hl, bz = c.z - fz * c.hl;
    const R = this.rnd(), dmg = 1 - c.hp / c.spec.hp;
    if ((c.wrecked || dmg > 0.55) && R < dt * (c.wrecked ? 14 : 8)) {
      if (!c.wrecked || (c.smokeT = (c.smokeT || 0) + 1) < 300) this.puff(c.x + fx * c.hl * 0.6, c.y + c.spec.hgt * 0.7, c.z + fz * c.hl * 0.6, { col: c.wrecked || dmg > 0.8 ? 0x2a2a2a : 0xbbbbbb, s0: 0.4, s1: 2.2, a: 0.5, vy: 2.5, vx: c.vx * 0.3, vz: c.vz * 0.3, max: 1.6 });
    }
    if (c.wrecked && R < dt * 30 && (c.fireT = (c.fireT || 0) + 1) < 500) this.puff(c.x + fx * c.hl * 0.5, c.y + c.spec.hgt * 0.6, c.z + fz * c.hl * 0.5, { kind: S.GLOW, add: true, col: R < 0.2 ? 0xff5010 : 0xffa020, k: 2.5, s0: 0.9, s1: 0.2, a: 0.8, vy: 3, vx: (this.rnd() - 0.5) * 1.5, vz: (this.rnd() - 0.5) * 1.5, max: 0.5 });
    if (c.boost) for (let i = 0; i < 2; i++) this.puff(bx + fz * (i - 0.5) * 0.5, c.y + 0.45, bz - fx * (i - 0.5) * 0.5, { kind: S.GLOW, add: true, col: i ? 0x40c4ff : 0xff9100, k: 3, s0: 0.55, s1: 0.1, a: 0.9, vx: c.vx * 0.6 - fx * 6, vz: c.vz * 0.6 - fz * 6, max: 0.18, drag: 0 });
    const sliding = (c.drift > 0.4 && c.slip > 3) || (c.braking && Math.abs(c.v) > 14 && mine) || (c.mode === 'loose' && Math.hypot(c.vx, c.vz) > 6);
    if (sliding && !c.air) {
      for (const s of c.spec.bike ? [0] : [-1, 1]) {
        const wx = c.x - fx * c.hl * 0.6 + fz * s * c.hw * 0.85, wz = c.z - fz * c.hl * 0.6 - fx * s * c.hw * 0.85;
        if (R < dt * 25) this.puff(wx, 0.3, wz, { col: 0xdddddd, s0: 0.4, s1: 1.8, a: 0.35, vy: 0.8, vx: c.vx * 0.2, vz: c.vz * 0.2, max: 1 });
        if (mine) { this.skids.push({ x: wx, z: wz, a: Math.atan2(c.vx, c.vz), l: Math.hypot(c.vx, c.vz) * dt * 0.75 + 0.05 }); if (this.skids.length > 400) this.skids.shift(); }
      }
    }
    // two-stroke haze from the autos and tempos sells the traffic
    if (!mine && c.mode === 'drive' && (c.type === 1 || c.type === 10 || c.type === 9) && c.v > 2 && R < dt * 1.5 * this.q.detail) this.puff(bx, 0.4, bz, { col: 0x9a9a9a, s0: 0.2, s1: 1.1, a: 0.22, vy: 0.6, max: 1.2 });
  }

  drawParts(dt) {
    const r = this.r, lit = 1 - r.night * 0.6;
    let j = 0;
    for (let i = 0; i < this.parts.length; i++) {
      const q = this.parts[i];
      q.life += dt; if (q.life >= q.max) continue;
      this.parts[j++] = q;
      const k = Math.exp(-q.drag * dt);
      q.vx *= k; q.vz *= k; q.vy = q.vy * (q.g ? 1 : k) - q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += q.spin * dt;
      if (q.g && q.y < 0.05) { q.y = 0.05; q.vy *= -0.3; q.vx *= 0.6; q.vz *= 0.6; }
      const t = q.life / q.max, s = lerp(q.s0, q.s1, 1 - (1 - t) * (1 - t));
      const a = q.a * (q.kind === S.CHIP ? (t > 0.8 ? (1 - t) * 5 : 1) : 1 - t) * (q.kind === S.SMOKE ? Math.min(1, t * 8) : 1);
      (q.add ? r.glow : r.soft).add(q.kind, q.x, q.y, q.z, s, q.col, a, q.add ? q.k : lit, q.rot, q.st, q.e);
    }
    this.parts.length = j;
    for (const g of this.rings) { g.t += dt; const t = g.t / g.max; if (t < 1) { const rad = 1 + g.r * (1 - (1 - t) ** 3); r.glow.add(S.RING, g.x, g.y, g.z, rad, g.col, (1 - t) * (1 - t) * g.a, 1.4, 0, 1, 0); } }
    this.rings = this.rings.filter((g) => g.t < g.max);
    for (const s of this.skids) r.decal.add(S.SKID, s.x, 0.04, s.z, 0.13, 0x000000, 0.3, 1, s.a, s.l / 0.13);
  }

  drawMarkers(g) {
    const r = this.r, W = this.world, p = g.player;
    const list = this.markers || [];
    for (const m of list) {
      const d = Math.hypot(m.x - this.eye.x, m.z - this.eye.z), col = hex(m.color);
      if (d > 400) continue;
      const pulse = 1 + Math.sin(this.t * 4) * 0.06, fade = m.faint ? 0.35 : 1;
      switch (m.kind) {
        case 'zone': case 'gate': case 'giver': {
          const rad = m.r || 5;
          r.glow.add(S.RING, m.x, 0.15, m.z, rad * 1.15, col, 0.95 * fade, 2, 0, 1, 1);
          r.glow.add(S.RING, m.x, 0.15, m.z, rad * (0.3 + ((this.t * 0.8) % 1)) * 1.1, col, (1 - ((this.t * 0.8) % 1)) * 0.7 * fade, 2);
          r.soft.add(S.RING, m.x, 0.14, m.z, rad * 1.15, col, 0.5 * fade, 1, 0, 1, 1);
          if (!m.faint) {
            const near = clamp((d - rad) / 30, 0.15, 1);
            r.glow.add(S.BEAM, m.x, 0, m.z, m.kind === 'giver' ? 1.6 : rad * 0.7, col, 0.5 * near + 0.1, 1.6, 0, m.kind === 'giver' ? 30 : 60);
            // a curtain of light around the edge
            if (d < 120) for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + this.t * 0.5; r.glow.add(S.BEAM, m.x + Math.cos(a) * rad, 0, m.z + Math.sin(a) * rad, rad * 0.24, col, 0.35, 1.5, 0, m.kind === 'gate' ? 5 : 2.2); }
          }
          if (m.item) W.items[m.item].add(m.x, 2.6 + Math.sin(this.t * 3) * 0.3, m.z, this.t * 2, 0, 0, 2.4, 0, 0xffffff, 0, 0, 0);
          else if (!m.faint && m.kind !== 'giver') W.items.arrow.add(m.x, 5 + Math.sin(this.t * 3) * 0.5, m.z, this.t * 2, 0, 0, 1.8 * pulse, 0, col, 0, 0, 0);
          if (m.kind === 'giver') W.items.arrow.add(m.x, 4.2 + Math.sin(this.t * 3) * 0.3, m.z, this.t * 2, 0, 0, 1.1, 0, col, 0, 0, 0);
          break;
        }
        case 'car':
          W.items.arrow.add(m.x, (m.y || 3) + 0.6 + Math.sin(this.t * 4) * 0.25, m.z, this.t * 3, 0, 0, (m.chase ? 1.3 : 0.8) * (1 + d / 80), 0, col, 0, 0, 0);
          if (m.item) W.items[m.item].add(m.x, 3.6, m.z, this.t * 2, 0, 0, 1.6, 0, 0xffffff, 0, 0, 0);
          if (d > 60) r.glow.add(S.BEAM, m.x, 0, m.z, 2.5, col, 0.5, 1.6, 0, 50);
          break;
        case 'foe': W.items.arrow.add(m.x, (m.y || 2.5) + 0.3, m.z, this.t * 3, 0, 0, 0.4, 0, col, 0, 0, 0); break;
        case 'mango':
          if (d > 220) break;
          W.items.mango.add(m.x, 1.5 + Math.sin(this.t * 3 + m.x) * 0.25, m.z, this.t * 2.5, 0, 0.3, 1.7, 0, 0xffffff, 0, 0, 0);
          r.glow.add(S.GLOW, m.x, 1.5, m.z, 2.6, col, 0.55, 1.6);
          r.glow.add(S.RING, m.x, 0.12, m.z, 2.6, col, 0.7, 1.6, 0, 1, 0.5);
          if (d > 50) r.glow.add(S.BEAM, m.x, 0, m.z, 1.2, col, 0.4, 1.4, 0, 22);
          break;
      }
    }
    // racing line chevrons on the tarmac
    const path = this.path;
    if (path && p.car && path.length) {
      let x = p.x, z = p.z, acc = -((this.t * 12) % 8) - 6, n = 0;
      const col = hex(this.pathColor || '#ffc928');
      for (const w of path) {
        const dx = w.x - x, dz = w.z - z, L = Math.hypot(dx, dz);
        if (L < 0.1) continue;
        const a = Math.atan2(dx, dz);
        let s = Math.max(0, -acc);
        for (; s < L && n < 9; s += 8, n++) { if (n === 0 && s < 5 && x === p.x) continue; r.glow.add(S.CHEVRON, x + (dx / L) * s, 0.1, z + (dz / L) * s, 1.1, col, 0.55 * (1 - n / 10), 1.4, a, 0.8); }
        acc = -(s - L); x = w.x; z = w.z;
        if (n >= 9) break;
      }
    }
  }
}
