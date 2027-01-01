// Draws a Watch. Owns the camera, the light, the cast and the effects.
import * as THREE from 'three';
import { makeUniforms, MAXL, litMaterial } from './shade.js';
import { Pipeline } from './pipeline.js';
import { buildWorld, landY, frontAt, rearAt, SHELTER } from './world.js';
import { buildWater } from './water.js';
import { buildRain, Particles } from './fx.js';
import { Soldier, Geo, B as BONE } from './soldier.js';
import { ViewModel } from './viewmodel.js';
import { L, SPOTS, groundY, alongRoute, vnoise, poolY } from '../layout.js';
import { EYE } from '../sim.js';
import { T } from '../tuning.js';
import { rng, clamp, lerp, damp, smooth } from '../rng.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C3 = (r, g, b) => new THREE.Color(r, g, b);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const yawTo = (fx, fz, tx, tz) => Math.atan2(-(tx - fx), -(tz - fz));

// Where the eye rests for each facing.
const EYE_Y = L.floorY + 1.5;
export const VIEWS = {
  front: { p: V3(0, L.floorY + 1.5, 0.75), yaw: 0, pitch: 0.13 },
  left: { p: V3(-1.2, EYE_Y, -0.2), yaw: Math.PI / 2 + 0.03, pitch: -0.1 },
  right: { p: V3(1.2, EYE_Y, -0.25), yaw: -Math.PI / 2 - 0.03, pitch: -0.1 },
  dugout: { p: V3(0.35, L.floorY + 1.4, 1.95), yaw: Math.PI - 0.3, pitch: -0.25 },
};
const UP = { p: V3(EYE.x, EYE.y, EYE.z), yaw: 0, pitch: -0.035 };

export const waterY = w => L.floorY + 0.12 + w * 0.85;

export class View {
  constructor(canvas, { quality = 2 } = {}) {
    this.q = quality;
    this.canvas = canvas;
    this.U = makeUniforms();
    this.pipe = new Pipeline(canvas, this.U, quality);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(T.fovDeg, 16 / 9, 0.05, 1200);
    this.cam.rotation.order = 'YXZ';
    this.world = buildWorld(this.U, this.scene, quality);
    this.water = buildWater(this.U, this.scene);
    this.rain = buildRain(this.U, this.scene, [1500, 5000, 9000][quality]);
    this.fx = new Particles(this.U, this.scene, [350, 700, 1100][quality]);
    this.fx.scale = [0.4, 0.75, 1][quality];
    this.prefs = { shake: 1, flash: 1, motion: 1 };
    this.buildCast();
    this.vm = new ViewModel(this.U, this.scene, quality);
    this.scale = 1;
    this.look = { yaw: 0, pitch: 0 };
    this.reset();
  }

  buildCast() {
    const U = this.U, det = this.q > 0;
    const mk = (kind, o) => { const s = new Soldier(U, kind, { detail: det, ...o }); this.scene.add(s.root); return s; };
    this.cast = { pike: mk('own', { scale: 0.97 }), finch: mk('old', { scale: 1.02 }), officer: mk('officer'), you: mk('own') };
    this.cast.pike.mat.uniforms.uTint.value.setRGB(1.08, 1.02, 0.95);
    this.cast.you.root.visible = false;
    this.foes = []; this.mkFoe = () => { const s = new Soldier(U, 'foe', { detail: false, bayonet: true, scale: 1.08 }); s.mat.uniforms.uTint.value.setRGB(0.62, 0.62, 0.62); s.mat.uniforms.uExtra.value.w = 1; this.scene.add(s.root); return s; };
    for (let i = 0; i < 6; i++) { const s = this.mkFoe(); s.root.visible = false; this.foes.push(s); }
    // One finely made raider for the fighting at arm's length.
    this.closeFoe = det ? new Soldier(U, 'foe', { detail: true, bayonet: true }) : null;
    if (this.closeFoe) { this.closeFoe.root.visible = false; this.closeFoe.mat.uniforms.uTint.value.setRGB(0.7, 0.7, 0.7); this.scene.add(this.closeFoe.root); }
    this.callerOwn = mk('hurt'); this.callerFoe = new Soldier(U, 'foe', { detail: det }); this.scene.add(this.callerFoe.root);
    this.callerOwn.root.visible = this.callerFoe.root.visible = false;
    for (const s of [this.callerOwn, this.callerFoe]) s.mat.uniforms.uExtra.value.x = 0.85;

    // Groundsheet under the officer and a blanket over his legs. Built in his
    // own frame: he faces -z.
    const g = new Geo();
    // Cloth draped over his legs: a height field over the limbs, let fall
    // away at a slope and gathered into folds.
    const limbs = [[[-0.1, 0.13, 0.0], [-0.12, 0.18, -0.44], 0.12], [[-0.12, 0.18, -0.44], [-0.13, 0.1, -0.86], 0.09], [[-0.13, 0.1, -0.86], [-0.13, 0.2, -0.95], 0.07],
      [[0.1, 0.13, 0.0], [0.18, 0.3, -0.39], 0.12], [[0.18, 0.3, -0.39], [0.16, 0.1, -0.76], 0.09], [[0.16, 0.1, -0.76], [0.17, 0.2, -0.86], 0.07], [[-0.1, 0.15, -0.05], [0.1, 0.15, -0.05], 0.13]];
    const under = (x, z) => {
      let h = -1;
      for (const [A, Bv, r] of limbs) {
        const dx = Bv[0] - A[0], dz = Bv[2] - A[2], k = clamp(((x - A[0]) * dx + (z - A[2]) * dz) / (dx * dx + dz * dz));
        const d = Math.hypot(x - A[0] - dx * k, z - A[2] - dz * k), top = lerp(A[1], Bv[1], k) + r;
        h = Math.max(h, top - (d < r ? r - Math.sqrt(r * r - d * d) : r + (d - r) * 2.2));
      }
      return h;
    };
    const BW = 1.1, BL = 1.25, bl = new THREE.PlaneGeometry(BW, BL, 56, 64); bl.rotateX(-Math.PI / 2); bl.translate(0.02, 0, -0.6);
    const p = bl.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      let h = under(x, z);
      // Span the hollow between the legs.
      h = Math.max(h, Math.min(under(x - 0.16, z), under(x + 0.16, z)) - 0.05);
      const hang = smooth(0.0, 0.08, h) * (1 - smooth(0.22, 0.4, h));
      const fold = Math.sin(z * 26 + x * 7 + vnoise(x * 4, z * 4) * 5) * 0.012 * (0.4 + hang) + Math.sin(x * 31 - z * 11) * 0.006 + (vnoise(x * 7 + 3, z * 7) - 0.5) * 0.03;
      const hem = 0.03 * Math.exp(-((z - 0.0) ** 2) / 0.0012);
      // Draw the loose skirt in toward the legs so the hem lies close.
      const loose = smooth(0.12, -0.2, h);
      const rag = (vnoise(z * 9 + 2, x * 9) - 0.5) * 0.12 * loose;
      const cx = 0.02 + (x - 0.02) * (1 - loose * 0.3) + rag * Math.sign(x), cz = z < -0.8 ? z + (-0.8 - z) * loose * 0.45 + rag : z;
      const y = Math.max(0.012 + (vnoise(x * 12, z * 12)) * 0.02, h + fold + hem * smooth(0.05, 0.15, h));
      p.setXYZ(i, cx, y + 0.01, cz + (z > -0.1 ? -Math.abs(x) * 0.25 : 0));
    }
    bl.computeVertexNormals();
    const wool = new THREE.Color(0x4d463a), band = new THREE.Color(0x3a352c);
    g.add(bl, new THREE.Matrix4(), v => { const k = (Math.abs(v.z + 0.2) < 0.025 || Math.abs(v.z + 0.27) < 0.012 ? band : wool); const j = 0.85 + 0.3 * vnoise(v.x * 5, v.z * 5); return [k.r * j, k.g * j, k.b * j]; }, 10, (x, y) => 0.55 + 0.45 * smooth(0, 0.25, y));
    // A rolled greatcoat behind his shoulders.
    const roll = new THREE.CapsuleGeometry(0.13, 0.42, 6, 14); roll.rotateZ(Math.PI / 2); roll.scale(1, 1.5, 1); roll.translate(0, 0.2, 0.36);
    g.add(roll, new THREE.Matrix4(), 0x4a4232, 0);
    this.blanket = new THREE.Mesh(g.build(), litMaterial(U, { side: THREE.DoubleSide }));
    this.scene.add(this.blanket);

    // The empty coat caught on a strand of wire, for when nobody is there.
    const c = new Geo(), stake = 0x3a3028;
    c.rod([-0.9, -0.4, 0.05], [-0.8, 1.25, 0], 0.045, 0.03, stake, 3.3);
    c.rod([0.95, -0.4, -0.05], [1.1, 1.05, 0.05], 0.045, 0.03, stake, 3.3);
    c.rod([-0.82, 1.0, 0], [-0.35, 1.3, 0.05], 0.02, 0.012, stake, 3.3);
    const wy = x => 0.95 - (x + 0.8) * 0.07 - Math.sin(clamp((x + 0.85) / 1.9) * Math.PI) * 0.12;
    for (let i = 0; i < 10; i++) { const x0 = -0.85 + i * 0.19, x1 = x0 + 0.19; c.rod([x0, wy(x0), 0], [x1, wy(x1), 0], 0.007, 0.007, 0x2b2622, 2, 3); c.rod([x0, wy(x0) - 0.4, 0.02], [x1, wy(x1) - 0.42, 0.02], 0.007, 0.007, 0x2b2622, 2, 3); }
    // A sheet folded over the wire: shoulders on one side, skirts on the other.
    const coat = new THREE.PlaneGeometry(1, 1, 40, 48); const cp = coat.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const u = cp.getX(i) * 2, v = cp.getY(i) * 2; // v from -1 (front hem) to 1 (back hem)
      const drop = Math.abs(v), side = v < 0 ? -1 : 1, len = v < 0 ? 0.85 : 0.55;
      const half = 0.2 + drop * 0.16;
      const x = u * half + drop * drop * 0.22 + Math.sin(v * 9) * 0.01;
      const fold = Math.sin(u * 9 + v * 2) * 0.035 * (0.3 + drop) + (vnoise(u * 3 + 5, v * 4) - 0.5) * 0.05;
      const rag = drop > 0.9 ? (vnoise(u * 8, side * 3) - 0.5) * 0.16 : 0;
      const over = Math.min(1, drop * 8);
      cp.setXYZ(i, x, wy(x) + 0.03 - Math.max(0, drop - 0.05) * len + rag - Math.abs(u) * 0.04, side * (0.03 + 0.06 * drop) * over + fold * over + (side < 0 ? -0.04 * drop : 0.02));
    }
    coat.computeVertexNormals();
    const khaki = new THREE.Color(0x5a5038);
    c.add(coat, new THREE.Matrix4(), v => { const m = smooth(0.6, 0.1, v.y) * 0.6; return [lerp(khaki.r, 0.06, m), lerp(khaki.g, 0.045, m), lerp(khaki.b, 0.03, m)]; }, 10, (x, y) => 0.6 + 0.4 * smooth(0, 0.8, y));
    // Sleeves hanging limp, one snagged out along the wire.
    const sleeve = (pts, r0) => { for (let i = 0; i < pts.length - 1; i++) { c.rod(pts[i], pts[i + 1], r0 - i * 0.006, r0 - (i + 1) * 0.006, 0x51482f, 10, 8); c.ball(r0 - (i + 1) * 0.006, ...pts[i + 1], 0x51482f, 10); } };
    sleeve([[0.18, wy(0.18) - 0.02, -0.02], [0.36, wy(0.36) - 0.06, -0.03], [0.55, wy(0.55) - 0.05, -0.02], [0.66, wy(0.66) - 0.22, -0.04]], 0.05);
    sleeve([[-0.18, wy(-0.18) - 0.04, -0.06], [-0.24, 0.62, -0.12], [-0.22, 0.42, -0.14], [-0.17, 0.28, -0.15]], 0.05);
    c.rod([0.8, wy(0.8), 0], [0.8, wy(0.8) - 0.15, 0], 0.004, 0.004, 0x222222, 2, 3);
    c.cyl(0.045, 0.045, 0.11, 0.8, wy(0.8) - 0.2, 0, 0x6a6a60, 2);
    c.add(new THREE.SphereGeometry(0.12, 12, 6, 0, 6.3, 0, 1.6), new THREE.Matrix4().makeTranslation(0.75, 0.05, -0.3), 0x55523c, 2);
    c.cyl(0.18, 0.18, 0.01, 0.75, 0.05, -0.3, 0x55523c, 2, 0, 0, 0, 14);
    this.coat = new THREE.Mesh(c.build(), litMaterial(U, { side: THREE.DoubleSide }));
    this.coat.visible = false; this.scene.add(this.coat);

    const sg = new Geo(); for (const s of [-1, 1]) sg.rod([s * 0.1, 0, -0.5], [s * 0.12, 0, 0.5], 0.01, 0.01, 0x3a342a, 0, 4);
    this.strap = new THREE.Mesh(sg.build(), this.world.mat); this.strap.visible = false; this.strap.frustumCulled = false; this.scene.add(this.strap);

    // Breach: a slump of mud and a spout.
    const b = new Geo(); const r = rng(4);
    for (let i = 0; i < 14; i++) b.add(new THREE.SphereGeometry(1, 8, 6), new THREE.Matrix4().compose(V3(r.range(-0.7, 0.7), r.range(-1.6, -0.2), r.range(0, 0.5)), new THREE.Quaternion(), V3(r.range(0.25, 0.5), r.range(0.2, 0.4), 0.3)), 0x4a3a2a, 5);
    for (let i = 0; i < 4; i++) b.box(1.0, 0.14, 0.04, r.range(-0.4, 0.4), r.range(-1.2, -0.4), 0.55, 0x54463a, 3, r.range(-0.5, 0.5), r.range(-0.5, 0.5), r.range(-0.8, 0.8));
    this.breach = new THREE.Mesh(b.build(), this.world.mat); this.breach.visible = false; this.scene.add(this.breach);

    const bm = new Geo(); bm.cyl(0.018, 0.018, 0.24, 0, -0.1, 0, 0x6a5030, 3); bm.cyl(0.035, 0.035, 0.1, 0, 0.07, 0, 0x3a3d3a, 2);
    this.bomb = new THREE.Mesh(bm.build(), this.world.mat); this.bomb.visible = false; this.scene.add(this.bomb);
  }

  reset(seed = 1) {
    this.time = 0; this.r = rng(seed * 7 + 3);
    this.fx.reset(seed + 11);
    this.lights = []; this.bursts = [0, 1, 2].map(() => ({ x: 0, z: -1, v: 0 }));
    this.trauma = 0; this.hurtV = 0; this.fade = 0; this.fadeCol = C3(0, 0, 0);
    this.camPos = VIEWS.front.p.clone(); this.camYaw = 0; this.camPitch = 0.1; this.roll = 0;
    this.look.yaw = this.look.pitch = 0;
    this.lightning = 0; this.nextFlash = 3; this.nextLight = 14;
    this.foeMap = new Map(); for (const f of [...this.foes, this.closeFoe]) if (f) { f.root.visible = false; f.used = false; }
    this.gongV = 0; this.pumpPh = 0; this.gasVis = 0; this.gasFront = -60; this.maskVis = 0; this.breath = 0;
    this.override = null; this.mgT = 0; this.tracers = [];
    this.exposure = 1; this.speak = {}; this.thrust = 0; this.crawlPh = 0; this.outBlend = 0;
    this.key = 0; this.mistT = 0; this.dripT = 0; this.snapped = false; this.adapt = 1;
    this.flinch = {}; this.bombFly = null; this.endT = 0; this.shape = null; this.lightningDir = V3(0, 0.5, -1).normalize();
    for (const s of Object.values(this.cast)) { s.cur = null; s.root.visible = s !== this.cast.you; s.mask.visible = false; }
    this.vm.st.raise = 0; this.vm.st.free = 0; this.vm.st.bolt = -1; this.vm.st.kick = 0;
    this.cine = null;
    this.lagX = this.lagY = this.wade = this.dip = this.kickP = this.breathPh = this.foeJolt = this.calling = this.rescTalk = this.mgAcc = this.gasAcc = 0;
    this.gasPrev = undefined; this.directLook = false; this.work = 0; this.hold = null;
    for (const s of [...Object.values(this.cast), this.callerOwn, this.callerFoe]) { s.cur = null; s.talk = s.duck = s.firing = 0; s.mask.visible = false; }
    for (const r of this.water.u.uRings.value) r.set(0, 0, -10, 0);
    Object.assign(this.vm.st, { t: 0, low: 1, tilt: 0, fight: 0, jab: 0, mode: '', hold: null, ejected: false });
    this.pipe.G.uFear.value = 0; this.cam.fov = this.baseFov ?? this.cam.fov; this.cam.updateProjectionMatrix();
  }
  bind(w) { this.w = w; this.reset(w.seed); }

  resize(w, h, scale = 1) {
    this.cw = w; this.ch = h; this.scale = scale;
    this.pipe.setSize(w, h, scale);
    this.cam.aspect = w / h;
    // Keep enough width in portrait.
    const base = T.fovDeg * Math.PI / 180;
    const need = 2 * Math.atan(Math.tan(0.5) / this.cam.aspect);
    this.baseFov = clamp(Math.max(base, Math.min(need, 1.75)) * 180 / Math.PI, 50, 100);
    this.cam.fov = this.baseFov; this.cam.updateProjectionMatrix();
  }

  // ---------- helpers for input ----------
  project(x, y, z, out = {}) {
    const v = V3(x, y, z).project(this.cam);
    out.x = (v.x * 0.5 + 0.5) * this.cw; out.y = (-v.y * 0.5 + 0.5) * this.ch; out.on = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
    out.behind = v.z > 1;
    return out;
  }
  ray(sx, sy) {
    const v = V3(sx / this.cw * 2 - 1, -(sy / this.ch) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position).normalize();
    // Re-aim from the simulation eye through the same point in the world.
    let d = 60;
    for (let t = 3; t < 120; t += 1) { const y = this.cam.position.y + v.y * t; if (y < groundY(this.cam.position.x + v.x * t, this.cam.position.z + v.z * t)) { d = t; break; } }
    // Prefer the depth of a target near the ray so parallax never costs a hit.
    let best = 0.05;
    for (const t of this.w.targets()) {
      const o = V3(t.x, t.y, t.z).sub(this.cam.position), l = o.length(); o.divideScalar(l);
      const a = Math.acos(clamp(o.dot(v), -1, 1)); if (a < best) { best = a; d = l; }
    }
    const p = this.cam.position.clone().addScaledVector(v, d).sub(V3(EYE.x, EYE.y, EYE.z)).normalize();
    return { x: p.x, y: p.y, z: p.z };
  }
  // Bearing of a world point relative to the view, for HUD markers. +right.
  bearing(x, z) { return -angDiff(this.camYaw, yawTo(this.camPos.x, this.camPos.z, x, z)); }

  anchor(id) {
    const w = this.w;
    switch (id) {
      case 'pike': case 'finch': { const s = this.cast[id].root.position; return V3(s.x, s.y + 1.9, s.z); }
      case 'officer': return V3(SPOTS.officer.x - 0.25, SHELTER.floor + 0.82, SPOTS.officer.z);
      case 'pump': return this.world.pump.clone().add(V3(0, 0.25, 0));
      case 'stores': return this.world.stores.clone().add(V3(0, 0.45, 0));
      case 'gong': return this.world.gongAt.clone().add(V3(0, 0.1, 0));
      case 'breach': return this.breach.position.clone().add(V3(0, -0.3, 0.4));
      case 'left': return V3(-11, -0.6, frontAt(-11) + 1.2);
      case 'right': return V3(11, -0.6, frontAt(11) + 1.2);
      case 'voice': return V3(w.voice.x, groundY(w.voice.x, w.voice.z) + 1.2, w.voice.z);
      case 'rescued': return V3(0.85, SHELTER.floor + 0.9, 4.0);
    }
    return V3();
  }

  addLight(x, y, z, r, c, life, k = 1) { this.lights.push({ x, y, z, r, c, life, t: 0, k }); if (this.lights.length > 12) this.lights.shift(); }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  // ---------- events ----------
  on(e) {
    const w = this.w, fx = this.fx, fl = this.prefs.flash;
    switch (e.type) {
      case 'shot': {
        let m;
        if (e.who === 'you') {
          this.vm.kick(); this.shake(T.traumaShot * 0.6); this.kickP = 1;
          m = this.vm.root.visible && this.vm.rifle.visible ? this.vm.muzzle(V3()) : this.cast.you.muzzle();
          if (fl > 0.02) fx.muzzle(m.x, m.y, m.z, 0.45 * fl); else fx.puff(m.x, m.y, m.z, { s0: 0.06, s1: 0.3, a: 0.18 });
          this.addLight(m.x, m.y + 0.2, m.z - 0.5, 14, [9, 5, 2], 0.09, fl);
        } else {
          const s = this.cast[e.who]; m = s.muzzle(); this.flinch[e.who] = 1; s.firing = 1.5;
          if (fl > 0.02) fx.muzzle(m.x, m.y, m.z, 0.8 * fl);
          this.addLight(m.x, m.y, m.z - 0.3, 12, [8, 4.5, 1.8], 0.08, fl);
        }
        if (e.end) {
          const gy = groundY(e.end.x, e.end.z);
          if (e.hit !== 'raider') fx.splash(e.end.x, Math.max(gy, Math.min(e.end.y, gy + 0.3)), e.end.z, 1.3);
          else fx.puff(e.end.x, e.end.y, e.end.z, { c: [0.25, 0.2, 0.17], s0: 0.2, s1: 0.6, life: 0.6, a: 0.5 });
        }
        break;
      }
      case 'bolt': this.vm.work(); break;
      case 'burst': {
        const y = e.inTrench ? waterY(w.water) : Math.max(e.y, landY(e.x, e.z));
        const d = Math.hypot(e.x - this.camPos.x, e.z - this.camPos.z);
        fx.explosion(e.x, y, e.z, e.big * (d < 8 ? 0.7 : 1.15));
        this.addLight(e.x, y + 3, e.z, 40 * e.big, [12, 5.5, 1.8], 0.5, fl);
        this.addLight(e.x, y + 1.5, e.z, 12, [2, 0.7, 0.2], 0.8, fl);
        this.shake(T.traumaShell * clamp(1.3 - d / 30, 0.12, 1) * e.big);
        if (d < 14) { this.water.ring(clamp(e.x, -8, 8), 0, 1.5); for (let i = 0; i < fx.n(26); i++) fx.add({ x: this.camPos.x + fx.r.range(-3, 3), y: fx.r.range(2, 5), z: this.camPos.z + fx.r.range(-2.5, 1.5), vy: -2, grav: 9, kind: 2, life: 1.5, s0: fx.r.range(0.012, 0.035), s1: 0.02, c: [0.12, 0.1, 0.08], floor: -1.6 }); }
        for (const id of ['pike', 'finch']) if (d < 25) this.cast[id].duck = 1.6;
        break;
      }
      case 'plop': {
        const y = groundY(e.x, e.z);
        for (let i = 0; i < fx.n(8); i++) fx.add({ x: e.x, y: y + 0.5, z: e.z, vx: fx.r.range(-1.5, 1.5), vy: fx.r.range(0.3, 1.5), vz: fx.r.range(-1, 1.5), drag: 1, life: fx.r.range(5, 8), s0: 0.8, s1: 4.5, c: [0.6, 0.6, 0.38], a: 0.35, wind: 0.3 });
        break;
      }
      case 'hurt': this.hurtV = Math.min(1, this.hurtV + 0.4 + e.d / 40); this.shake(T.traumaHurt); break;
      case 'crack': {
        const x = this.camPos.x + (e.x || 0.5) * (this.r() < 0.5 ? -1 : 1) - 0.0, z = frontAt(x) - 0.2;
        if (!e.hit) { fx.splash(x + (e.x > 0 ? 0.6 : -0.6), 0.3, z, 0.9, [0.3, 0.26, 0.2]); this.shake(0.25); }
        this.addLight(this.r.range(-20, 20), 8, -95, 30, [6, 4, 2], 0.08, fl);
        break;
      }
      case 'mg': this.mgT = e.dur; this.mgAt = { x: e.x, z: e.z }; this.mgFrom = { x: e.x * 0.5 + 10, z: -92 }; break;
      case 'gong': this.gongV = 1; break;
      case 'strike': if (e.by === 'you') { this.vm.st.jab = 1; this.shake(0.3); } this.foeJolt = 1; break;
      case 'struggle': this.shake(0.4); break;
      case 'say': if (this.cast[e.who]) this.cast[e.who].talk = Math.min(4, 1 + e.text.length * 0.05); if (e.who === 'rescued') this.rescTalk = 3; break;
      case 'voice': this.calling = 2.5; break;
      case 'glimpse': this.shape = e.shape; break;
      case 'farShot': {
        const sx = e.side === 'left' ? -1 : 1, n = e.many ? 4 : 1;
        for (let i = 0; i < n; i++) this.tracers.push({ delay: i * 0.35, x: sx * this.r.range(32, 45), z: 2 });
        break;
      }
      case 'bombBack': this.bombFly = { t: 0, from: this.camPos.clone(), to: V3(this.camPos.x, 0, -9) }; break;
      case 'manState': if (e.state === 'down') this.water.ring(SPOTS[e.who].x, -0.3, 1.5); break;
      case 'turn': case 'goOut': this.water.ring(this.camPos.x * 0.8, this.camPos.z, 0.6); break;
      case 'comeBack': this.water.ring(0, -0.5, 1.6); fx.splash(0, waterY(w.water), -0.6, 1.2); this.dip = 1; break;
      case 'crawl': { const p = this.camPos; if (this.r() < 0.5) fx.splash(p.x + this.r.range(-0.3, 0.3), groundY(p.x, p.z) + 0.05, p.z - 0.6, 0.35); break; }
      case 'lightning': this.strikeLightning(e.k ?? 1); break;
    }
  }
  strikeLightning(k = 1) {
    this.lightning = k; this.lightningT = 0;
    this.lightningDir.set(this.r.range(-0.8, 0.8), 0.55, -1).normalize();
  }

  // ---------- per frame ----------
  update(dt) {
    const w = this.w; if (!w) return;
    this.time += dt;
    const U = this.U; U.uTime.value = this.time;
    this.stepCamera(dt);
    this.stepEnv(dt);
    this.stepCast(dt);
    this.stepFx(dt);
    this.stepViewModel(dt);
    this.fx.update(dt, w.plan.wind * 1.5);
  }

  stepCamera(dt) {
    const w = this.w, p = w.p;
    let pos, yaw, pitch, k = T.camFollowK, roll = 0;
    this.hold = null;
    if (w.out) {
      const o = w.out, q = alongRoute(w.route, o.s);
      const ahead = alongRoute(w.route, clamp(o.s + 0.12));
      let tx = ahead.x, tz = ahead.z;
      if (o.s > o.goal - 0.15 || o.phase !== 'go') { tx = w.voice.x; tz = w.voice.z; }
      if (o.phase === 'back' && !o.drag) { const b = alongRoute(w.route, clamp(o.s - 0.15)); tx = b.x; tz = b.z + 0.5; if (o.s < 0.05) { tx = 0; tz = 5; } }
      if (o.phase === 'back' && o.drag) { tx = q.x + q.dx * 3; tz = q.z + q.dz * 3; }
      const moving = Math.abs(o.speed);
      this.crawlPh += moving * dt * 3.2;
      const gy = Math.max(groundY(q.x, q.z), groundY(q.x + q.dx, q.z + q.dz) - 0.2);
      const h = (o.drag ? 1.0 : o.phase === 'reach' ? 0.95 : 0.62) - (o.burn > 0 && moving < 0.2 ? 0.15 : 0);
      pos = V3(q.x, gy + h + Math.abs(Math.sin(this.crawlPh)) * 0.05 * this.prefs.motion, q.z);
      // Climbing out.
      const climb = smooth(0, 1.3, o.t);
      if (climb < 1) { pos.lerpVectors(V3(0, 0.9, -1.2), pos, climb); pos.y += Math.sin(climb * Math.PI) * 0.5; }
      yaw = yawTo(q.x, q.z, tx, tz) + this.look.yaw * 0.6;
      const dist = Math.hypot(tx - q.x, tz - q.z);
      pitch = (o.phase === 'reach' ? -Math.atan2(h - 0.3, Math.max(1.5, dist)) * 0.8 : o.drag ? -0.24 : -0.06) + this.look.pitch * 0.6;
      roll = Math.sin(this.crawlPh) * 0.025 * Math.min(1, moving) * this.prefs.motion;
      k = 5;
    } else {
      const v = VIEWS[p.facing];
      const up = p.facing === 'front' ? smooth(0, 1, p.stance) : 0;
      pos = v.p.clone().lerp(UP.p, up);
      // Wading: the eye rides a little higher in deep water and labours.
      yaw = v.yaw + this.look.yaw;
      pitch = lerp(v.pitch, UP.pitch, up) + this.look.pitch;
      // Step toward the work in hand.
      const a = p.act?.id ?? '';
      let focus = null, stand = 1.3, lift = 0.3;
      const man = p.facing === 'left' ? 'pike' : 'finch';
      this.hold = a ? this.holdFor(a) : null;
      if (this.hold) { focus = this.hold.look ?? this.hold.at; stand = this.hold.stand; lift = this.hold.lift; }
      else if (a === 'steady' || a === 'fit:' + man) { const s = this.cast[man]; focus = s.bones[BONE.head].getWorldPosition(V3()); focus.y -= 0.12; stand = a === 'steady' ? 1.5 : 0.9; lift = 0.15; }
      else if (a === 'fix') { focus = this.anchor('breach').add(V3(0, -0.4, 0)); stand = 1.6; lift = 0.2; }
      else if (a === 'fit:officer') { focus = V3(SPOTS.officer.x - 0.2, SHELTER.floor + 0.6, SPOTS.officer.z); stand = 1.0; lift = 0.1; }
      else if (a === 'talk') { focus = V3(SPOTS.officer.x - 0.15, SHELTER.floor + 0.5, SPOTS.officer.z); stand = 1.5; lift = 0.2; }
      else if (a === 'tend') { focus = this.anchor('rescued').add(V3(0, -0.4, 0)); stand = 1.3; lift = 0.25; }
      if (focus) {
        const flat = this.hold?.from ? this.hold.from.clone() : V3(pos.x - focus.x, 0, pos.z - focus.z);
        const len = flat.length(); flat.normalize();
        const dist = this.hold?.from ? stand : Math.min(len, stand);
        pos.set(focus.x + flat.x * dist, Math.max(focus.y + lift, waterY(w.water) + 0.45), focus.z + flat.z * dist);
        if (p.facing === 'dugout') pos.y = Math.min(pos.y, SHELTER.top - 0.28);
        yaw = yawTo(pos.x, pos.z, focus.x, focus.z); pitch = Math.atan2(focus.y - pos.y, Math.hypot(focus.x - pos.x, focus.z - pos.z));
        k = 5;
      }
      if (w.struggle && w.struggle.side === p.facing) {
        const s = this.strugglePos();
        if (p.facing !== 'front' || !p.up) { yaw = yawTo(pos.x, pos.z, s.x, s.z); pitch = Math.atan2(s.y + (w.struggle.kind === 'bomb' ? 0.1 : 1.3) - pos.y, Math.hypot(s.x - pos.x, s.z - pos.z)); }
      }
      if (w.over && !w.over.won) { this.endT += dt; const e = smooth(0, 2.5, this.endT); pos.y -= e * 0.8; roll = e * 0.5; pitch += e * 0.25; }
    }
    if (this.cine) { const c = this.cine(this, dt); if (c) { this.applyCam(c.pos, c.yaw, c.pitch, c.roll ?? 0, c.fov, dt); this.camPos.copy(c.pos); this.camYaw = c.yaw; this.camPitch = c.pitch; return; } }

    if (!this.snapped) { this.camPos.copy(pos); this.camYaw = yaw; this.camPitch = pitch; this.snapped = true; }
    const prevYaw = this.camYaw, prevPitch = this.camPitch;
    const moved = this.camPos.distanceTo(pos);
    this.camPos.x = damp(this.camPos.x, pos.x, k * 0.8, dt); this.camPos.y = damp(this.camPos.y, pos.y, k, dt); this.camPos.z = damp(this.camPos.z, pos.z, k * 0.8, dt);
    // Large turns ease; small look offsets follow tightly.
    const dyaw = angDiff(this.camYaw, yaw);
    const ky = this.directLook && Math.abs(dyaw) < 0.25 && !p.act ? 40 : k;
    this.camYaw += dyaw * (1 - Math.exp(-ky * dt));
    this.camPitch = damp(this.camPitch, pitch, ky === 40 ? 40 : k, dt);
    this.roll = damp(this.roll, roll + clamp(-dyaw * 0.03, -0.04, 0.04) * this.prefs.motion, 6, dt);
    this.lagX = damp(this.lagX ?? 0, clamp((this.camYaw - prevYaw) / Math.max(dt, 1e-3) * 0.01, -0.05, 0.05), 10, dt);
    this.lagY = damp(this.lagY ?? 0, clamp(-(this.camPitch - prevPitch) / Math.max(dt, 1e-3) * 0.02, -0.05, 0.05), 10, dt);
    this.wade = (this.wade ?? 0) + Math.min(moved, 0.2) * (w.out ? 0 : 1);
    const bob = w.out ? 0 : Math.sin(this.wade * 2.2) * 0.03 * clamp(moved * 3) * this.prefs.motion;
    this.dip = damp(this.dip ?? 0, 0, 3, dt);
    const cp = this.camPos.clone(); cp.y += bob - this.dip * 0.4;
    cp.y = Math.max(cp.y, w.out ? -50 : waterY(w.water) + 0.25);
    this.applyCam(cp, this.camYaw, this.camPitch, this.roll, 0, dt);
  }
  // Where the hands go for work that touches something.
  holdFor(a) {
    const o = this.cast.officer;
    if (!o.cur) return null;
    const onBody = (bone, x, y, z) => o.bones[bone].localToWorld(V3(x, y, z));
    const fwd = V3(-Math.sin(o.root.rotation.y), 0, -Math.cos(o.root.rotation.y));
    const side = V3(fwd.x * 0.85 + fwd.z * 0.5, 0, fwd.z * 0.85 - fwd.x * 0.5).normalize();
    if (a === 'press' || a === 'dress') {
      const at = onBody(BONE.spine, -0.06, 0.07, -0.13);
      return { at, n: V3(fwd.x, 0.9, fwd.z).normalize(), from: side, stand: 0.6, lift: 0.3, gap: 0.03, look: at.clone().add(V3(0, 0.2, 0)) };
    }
    if (a === 'pump') {
      const h = this.world.pumpHandle; h.updateMatrixWorld(true);
      const at = h.localToWorld(V3(0.7, -0.1, 0)), axis = h.localToWorld(V3(0.7, -0.1, 1)).sub(at).normalize();
      const from = h.localToWorld(V3(1.7, -0.1, 0)).sub(at).setY(0).normalize();
      const rest = this.world.pump.clone().addScaledVector(from, 0.7);
      return { at, axis, n: V3(0, 1, 0), fists: true, gap: 0.1, from, stand: 0.5, lift: 0.42, look: rest.add(V3(0, 0.02, 0)) };
    }
    if (a === 'search') {
      const s = this.world.stores, at = V3(s.x - 0.35, s.y + 0.1, s.z);
      return { at, n: V3(0, 1, 0), from: V3(0.1, 0, -1), stand: 0.62, lift: 0.4, gap: 0.1, look: at.clone().add(V3(0.05, 0.1, 0.05)) };
    }
    return null;
  }
  applyCam(pos, yaw, pitch, roll, fov, dt) {
    const w = this.w, t = this.time, m = this.prefs.motion;
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    const sh = this.trauma * this.trauma * T.shakeMaxRad * this.prefs.shake;
    const n = (f, o) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 1.73 + o * 2) * 0.4;
    const fear = this.cine ? 0 : w.fear;
    const sway = (T.swayRad + T.swayFearRad * fear * (w.p.up ? 1 : 0.4)) * m * (this.cine ? 0.3 : 1);
    this.kickP = damp(this.kickP ?? 0, 0, 10, dt);
    const cam = this.cam;
    cam.position.copy(pos);
    cam.position.x += n(23, 1) * sh * 2; cam.position.y += n(19, 4) * sh * 2;
    cam.rotation.set(pitch + n(0.9, 0) * sway + n(31, 2) * sh + this.kickP * 0.025 * m, yaw + n(0.7, 3) * sway + n(27, 5) * sh, roll + n(21, 7) * sh * 0.7, 'YXZ');
    // On the fire step the eye narrows on the ground ahead.
    const narrow = !w.out && w.p.facing === 'front' ? lerp(1, T.stepZoom, smooth(0, 1, w.p.stance)) : 1;
    const f = fov || this.baseFov * narrow * (w.p.mask ? 0.94 : 1) * (this.zoom ?? 1);
    if (Math.abs(cam.fov - f) > 0.01) { cam.fov = fov ? f : damp(cam.fov, f, 6, dt); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  stepEnv(dt) {
    const w = this.w, U = this.U, S = this.world.skyU, G = this.pipe.G, r = this.r;
    const dawn = this.forceDawn ?? w.dawn, rain = w.rain;
    const fl = this.prefs.flash;

    // Distant guns.
    this.nextFlash -= dt;
    if (this.nextFlash <= 0 && !this.noAmbient) {
      this.nextFlash = r.range(0.4, 3.5) * (dawn > 0.5 ? 3 : 1);
      const b = this.bursts[Math.floor(r() * 3)];
      b.x = r.range(-1.2, 1.2); b.z = -1; b.v = r.range(0.3, 1.2) * fl; b.hold = r.range(1, 3);
      this.onFarGun?.(b.v, b.x);
    }
    this.bursts.forEach((b, i) => { b.v = Math.max(0, b.v - dt * 5); if (b.hold > 0 && r() < dt * 8) { b.hold--; b.v = Math.max(b.v, r.range(0.3, 0.9) * fl); } S.uBurst.value[i].set(b.x, 0, b.z, b.v); });

    // Lightning now and then in the heavy rain.
    this.nextLight -= dt * (rain > 0.7 ? 1.5 : 0.6);
    if (this.nextLight <= 0 && !this.noAmbient) { this.nextLight = r.range(22, 45); if (dawn < 0.3) { this.strikeLightning(r.range(0.6, 1)); this.onThunder?.(this.lightning); } }
    let li = 0;
    if (this.lightning > 0) {
      this.lightningT += dt; const t = this.lightningT;
      li = this.lightning * (t < 0.08 ? 1 : t < 0.16 ? 0.25 : t < 0.26 ? 0.8 : Math.max(0, 0.8 - (t - 0.26) * 2.2));
      if (fl < 0.5) li = this.lightning * Math.sin(clamp(t / 0.8) * Math.PI) * 0.5;
      li *= fl;
      if (t > 0.9) this.lightning = 0;
    }

    // Palette from night to first light.
    const mixc = (a, b, k = dawn) => C3(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
    const gloom = 1.08 - rain * 0.2;
    U.uSky.value.copy(mixc([0.085, 0.11, 0.155], [0.26, 0.3, 0.4])).multiplyScalar(gloom);
    U.uGround.value.copy(mixc([0.03, 0.027, 0.024], [0.1, 0.085, 0.08]));
    U.uFogCol.value.copy(mixc([0.05, 0.064, 0.085], [0.2, 0.21, 0.26]));
    S.uZenith.value.copy(mixc([0.012, 0.017, 0.028], [0.07, 0.11, 0.2]));
    S.uHorizon.value.copy(mixc([0.075, 0.092, 0.118], [0.26, 0.27, 0.33]));
    S.uDawn.value = dawn * 0.8; S.uCloud.value = lerp(0.6, 0.0, dawn);
    U.uFog.value.set(lerp(0.011 + rain * 0.011, 0.009, dawn), lerp(0.075, 0.12, dawn), -1, 0.0012 + rain * 0.0015);
    U.uGlowDir.value.copy(V3(-0.25, 0.06, -1).normalize().lerp(V3(0.55, 0.08, -0.83).normalize(), dawn).normalize());
    const gun = this.bursts.reduce((s, b) => s + b.v, 0);
    U.uGlowCol.value.copy(mixc([0.085 + gun * 0.04, 0.07 + gun * 0.02, 0.065], [0.3, 0.15, 0.07]));

    // Key light: strongest flare, else lightning, else moon or dawn.
    let best = null, bl = 0;
    for (const f of w.flares) { const l = w.flareLevel(f) * (f.by === 'you' || f.by === 'foe' ? 1 : 0.6); if (f.t > T.flareRiseSec * 0.8 && l > bl) { bl = l; best = f; } }
    const focus = this.w.out ? V3(this.camPos.x, 0, this.camPos.z - 8) : V3(0, 0, -12);
    let sdir;
    if (best && bl > 0.05 && dawn < 0.7) {
      const y = w.flareY(best), flick = 0.9 + 0.1 * Math.sin(this.time * 37) * Math.sin(this.time * 13.7);
      const I = 2.1 * bl * lerp(0.95, flick, fl) * (0.6 + 0.4 * fl);
      U.uKeyPos.value.set(best.x, y, best.z, 1);
      U.uKeyCol.value.setRGB(I * 0.95, I, I * 0.86);
      sdir = V3(best.x, y + 6, best.z).sub(focus).normalize();
      this.key = bl;
    } else if (li > 0.02) {
      U.uKeyPos.value.set(0, 50, -50, 0); U.uKeyDir.value.copy(this.lightningDir);
      U.uKeyCol.value.setRGB(2.2 * li, 2.5 * li, 3.2 * li); sdir = this.lightningDir; this.key = li;
      U.uSky.value.addScalar(li * 0.25);
    } else {
      U.uKeyPos.value.set(0, 50, -50, 0);
      sdir = V3(-0.4, 0.6, -0.7).normalize().lerp(V3(0.55, 0.3, -0.78).normalize(), dawn).normalize();
      U.uKeyDir.value.copy(sdir);
      U.uKeyCol.value.copy(mixc([0.16, 0.21, 0.3], [1.6, 0.95, 0.55]));
      this.key = dawn;
    }
    this.sdir = sdir; this.focus = focus;

    // Local lights, most significant first.
    const Ls = [];
    const lan = this.world.lantern, lf = 0.85 + 0.1 * Math.sin(this.time * 11) + 0.05 * Math.sin(this.time * 23.1);
    const lanK = (w.officer.alive ? 1 : 0.55) * lf * (1 - dawn * 0.5);
    for (const l of this.lights) { l.t += dt; const k = Math.max(0, 1 - l.t / l.life) ** 2 * l.k; if (k > 0.01) Ls.push({ p: l, r: l.r, c: l.c, k, pri: 10 + k }); }
    this.lights = this.lights.filter(l => l.t < l.life);
    Ls.push({ p: { x: lan.x - 0.25, y: lan.y - 0.05, z: lan.z - 0.5 }, r: 7, c: [1.25, 0.62, 0.24], k: lanK, pri: 9 });
    for (const f of w.flares) if (f !== best || this.key !== bl) { const l = w.flareLevel(f); if (l > 0.02) Ls.push({ p: { x: f.x, y: w.flareY(f), z: f.z }, r: 60, c: [30, 31, 27], k: l * (0.5 + 0.5 * fl) * (f.t < T.flareRiseSec ? 0.3 : 1), pri: 8 }); }
    this.world.candles.forEach((c, i) => Ls.push({ p: { x: c.x, y: c.y + 0.1, z: c.z + 0.25 }, r: 7, c: [2.6, 1.3, 0.5], k: (0.8 + 0.2 * Math.sin(this.time * (9 + i * 3) ) * Math.sin(this.time * 5.3 + i)) * (1 - dawn * 0.6), pri: 7 }));
    // Faint bounce so the trench never goes wholly black.
    Ls.push({ p: { x: this.camPos.x * 0.7, y: 0.6, z: 0.6 }, r: 10, c: [0.2, 0.25, 0.34], k: w.out ? 0 : 1 - dawn, pri: 1 });
    if (w.out) Ls.push({ p: { x: this.camPos.x, y: this.camPos.y + 1.5, z: this.camPos.z + 1 }, r: 10, c: [0.22, 0.27, 0.36], k: 1 - dawn, pri: 1 });
    Ls.sort((a, b) => b.pri - a.pri);
    U.uLN.value = Math.min(MAXL, Ls.length);
    for (let i = 0; i < MAXL; i++) {
      const l = Ls[i];
      if (l) { U.uLPos.value[i].set(l.p.x, l.p.y, l.p.z, l.r); U.uLCol.value[i].set(l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k); }
      else { U.uLPos.value[i].set(0, -500, 0, 1); U.uLCol.value[i].set(0, 0, 0); }
    }
    this.world.flame.scale.setScalar(0.8 + lf * 0.25);
    this.lanK = lanK;

    // Weather and water.
    const wy = waterY(w.water);
    this.water.mesh.position.y = wy; U.uWaterY.value = wy;
    this.world.flotsam.position.y = wy + Math.sin(this.time * 0.8) * 0.008;
    this.world.flotsam.position.x = Math.sin(this.time * 0.05) * 0.15;
    this.rain.u.uAmt.value = clamp(rain * 1.05) * (this.rainScale ?? 1);
    this.rain.u.uVel.value.set(w.plan.wind * (0.8 + rain * 2.2), -11, 0.8);
    this.water.u.uRain.value = this.world.terrain.material.uniforms.uRain.value = rain;

    // Gas rolls in from the field during the warning.
    const g = w.gas;
    let target = 0, front = -70;
    // For the first seconds only the ear can tell gas from a false alarm.
    if (g.real && g.phase === 'warn') { const k = clamp((g.t - 3.5) / (T.gasWarnSec - 3.5)); target = 0.9 * smooth(0, 0.5, k); front = lerp(-50, -4, k); }
    else if (g.real) { target = g.phase === 'on' ? 1 : g.level; front = 12; }
    this.gasVis = damp(this.gasVis, target, 1.5, dt);
    this.gasFront = target > 0 ? (this.gasVis < 0.03 ? front : damp(this.gasFront, front, 2, dt)) : this.gasFront;
    U.uGas.value.set(this.gasVis, this.gasFront, w.plan.wind, 0);

    // Grade.
    const p = w.p;
    this.maskVis = damp(this.maskVis, p.mask && !this.cine ? 1 : 0, p.mask ? 7 : 9, dt);
    this.breathPh = (this.breathPh ?? 0) + dt * (1.8 + w.fear * 1.8);
    this.hurtV = damp(this.hurtV, p.health < 35 && !w.over ? 0.25 + 0.1 * Math.sin(this.time * 4) : 0, 1.8, dt);
    G.uT.value = this.time;
    G.uMask.value = this.maskVis < 0.01 ? 0 : this.maskVis;
    G.uBreath.value = 0.5 + 0.5 * Math.sin(this.breathPh);
    G.uFear.value = damp(G.uFear.value, this.cine ? 0.1 : clamp(w.fear - 0.25), 2, dt);
    G.uHurt.value = this.cine ? 0 : this.hurtV * (0.35 + 0.65 * fl);
    G.uGasT.value = clamp(g.smell * 0.35 + g.level * 0.6) * (p.mask ? 0.4 : 1);
    G.uDaze.value = this.cine ? 0 : clamp(p.daze / T.dazeSec) * (0.3 + 0.7 * this.prefs.motion);
    G.uDawn.value = dawn;
    // Eyes adapt: open up in the dark, stop down under flares.
    const want = lerp(2.6, 1.35, dawn) * lerp(1, 0.6, best ? bl : 0);
    this.adapt = this.snapAdapt ? want : damp(this.adapt, want, want < this.adapt ? 5 : 1.2, dt);
    G.uExposure.value = this.adapt * (this.expMul ?? 1);
    G.uFade.value = this.fade; G.uFadeCol.value.copy(this.fadeCol);
    G.uDesat.value = lerp(0.28, 0.12, dawn);
  }

  // ---------- people ----------
  strugglePos() {
    const s = this.w.struggle; if (!s) return V3();
    if (s.kind === 'bomb') return V3(s.side === 'left' ? -2.2 : s.side === 'right' ? 2.2 : 0.5, waterY(this.w.water), s.side === 'front' ? -0.75 : -0.2);
    return s.side === 'left' ? V3(-3.0, L.floorY, -0.3) : s.side === 'right' ? V3(3.0, L.floorY, -0.35) : V3(0.2, this.w.p.up ? -0.55 : L.floorY, this.w.p.up ? -3.0 : -0.75);
  }
  foeFor(id, close = false) {
    let s = this.foeMap.get(id);
    if (close && this.closeFoe && s !== this.closeFoe && !this.closeFoe.used) {
      if (s) { this.closeFoe.root.position.copy(s.root.position); this.closeFoe.root.rotation.y = s.root.rotation.y; s.used = false; s.root.visible = false; s.seen = false; }
      s = this.closeFoe; s.used = true; s.cur = null; this.foeMap.set(id, s);
    }
    if (!s) { s = this.foes.find(f => !f.used) ?? (() => { const f = this.mkFoe(); this.foes.push(f); return f; })(); s.used = true; s.cur = null; s.vis = 0; this.foeMap.set(id, s); }
    s.root.visible = true; s.seen = true;
    return s;
  }

  stepCast(dt) {
    const w = this.w, t = this.time, wy = waterY(w.water);
    const breathe = (s, amt = 1) => q => { q.spine[0] += Math.sin(t * 1.7 + s.seed) * 0.015 * amt; q.head[1] += Math.sin(t * 0.4 + s.seed) * 0.12 * amt; if (s.talk > 0) q.head[0] += Math.sin(t * 13) * 0.05; return q; };

    for (const id of ['pike', 'finch']) {
      const m = w.men[id], s = this.cast[id], home = SPOTS[id], sd = id === 'pike' ? -1 : 1;
      s.talk = (s.talk ?? 0) - dt; s.duck = (s.duck ?? 0) - dt; s.firing = (s.firing ?? 0) - dt;
      this.flinch[id] = damp(this.flinch[id] ?? 0, 0, 12, dt);
      let x = home.x, y = L.stepY, z = frontAt(home.x) + 0.36, yaw = sd * 0.25, pose = 'watch', k = 6;
      const attended = w.p.act && w.p.facing === m.side && (w.p.act.id === 'steady' || w.p.act.id === 'fit:' + id);
      const toMe = yawTo(x, z, this.camPos.x, this.camPos.z);
      const fighting = w.raidActive();
      if (m.state === 'ok') {
        if (s.duck > 0) pose = 'crouch';
        else if (s.firing > 0 || (fighting && w.raids.some(r => r.seen && !r.done))) pose = 'aim';
        else if (attended || (s.talk > 0 && !fighting)) { pose = 'stand'; yaw = toMe; }
        else if (!fighting && Math.sin(t * 0.11 + s.seed * 3) > 0.55) { pose = 'stand'; yaw = toMe + sd * 0.5; }
        if (w.dawn > 0.6 && !fighting) pose = 'watch';
      } else if (m.state === 'shaken') {
        x = home.x - sd * 0.3; z = frontAt(x) + 0.95; y = L.floorY + 0.12; yaw = Math.PI + sd * 0.9; pose = s.firing > 0 ? 'lowReady' : 'slump';
        if (s.firing > 0) yaw = 0;
        if (attended) { yaw = yawTo(x, z, this.camPos.x, this.camPos.z); pose = 'crouch'; }
      } else if (m.state === 'panic') {
        if (id === 'pike' && !attended) { pose = 'aim'; yaw = Math.sin(t * 2) * 0.5; }
        else { x = home.x - sd * 0.5; z = -0.3; y = L.floorY; pose = 'panic'; yaw = yawTo(x, z, this.camPos.x, this.camPos.z); }
      } else if (m.state === 'bolting') {
        const k2 = 1 - m.boltT / T.boltWindowSec;
        x = home.x + sd * (1.5 + k2 * 5); z = (frontAt(x) + rearAt(x)) / 2 + 0.2; y = L.floorY; yaw = attended ? yawTo(x, z, this.camPos.x, this.camPos.z) : -sd * Math.PI / 2; pose = attended ? 'stand' : 'wade';
      } else if (m.state === 'gone') { s.root.visible = false; continue; }
      else if (m.state === 'down') { x = home.x; z = frontAt(x) + 0.75; y = Math.max(L.stepY, wy - 0.25) - 0.05; z = frontAt(x) + 0.33; yaw = -sd * Math.PI / 2; pose = 'propped'; }
      s.root.visible = true;
      const far = s.root.position.distanceTo(V3(x, y, z));
      if (!s.cur || far > 8) { s.root.position.set(x, y, z); s.root.rotation.y = yaw; }
      else {
        const ox = s.root.position.x;
        s.root.position.x = damp(ox, x, 3, dt); s.root.position.y = damp(s.root.position.y, y, 6, dt); s.root.position.z = damp(s.root.position.z, z, 4, dt);
        s.root.rotation.y += angDiff(s.root.rotation.y, yaw) * (1 - Math.exp(-6 * dt));
        if (Math.abs(x - ox) > 0.25 && m.state !== 'down') pose = 'wade';
      }
      s.mask.visible = m.mask && m.state !== 'down';
      s.rifle.visible = m.state !== 'down';
      const mod = breathe(s, m.state === 'down' ? 0.3 : 1);
      s.pose(pose, dt, s.cur ? k : Infinity, q => {
        mod(q);
        if (pose === 'wade') gait(q, t * 7 + s.seed, 1);
        if (attended && m.state === 'shaken') { q.grip = [0, 0]; q.rp = [0.36, 0.06, -0.2]; q.rr = [0, 0.2, 1.57]; q.hL = [-0.14, 0.62, -0.3]; q.hR = [0.14, 0.6, -0.32]; q.head[0] = 0.45; }
        if (pose === 'aim') { q.rp[2] += this.flinch[id] * 0.06; q.rr[0] += this.flinch[id] * 0.1; }
        if (m.state === 'shaken' || m.state === 'panic') { q.spine[2] += Math.sin(t * 23) * 0.012; q.head[1] += Math.sin(t * (m.state === 'panic' ? 5 : 1.3)) * 0.3; }
        if (pose === 'watch' || pose === 'stand') { if (w.p.facing === m.side && !attended && Math.sin(t * 0.3 + s.seed) > 0.3) q.head[1] += clamp(angDiff(s.root.rotation.y, toMe), -1.1, 1.1); }
        return q;
      });
    }

    // The officer, propped in the shelter with his back to the left wall.
    {
      const o = w.officer, s = this.cast.officer;
      s.talk = (s.talk ?? 0) - dt;
      s.root.position.set(SPOTS.officer.x, SHELTER.floor + 0.04, SPOTS.officer.z);
      s.root.rotation.y = yawTo(0, 0, 1, -0.3);
      s.mask.visible = o.mask && o.alive;
      const awake = o.alive && (o.lucid || s.talk > 0);
      s.pose('propped', dt, s.cur ? 3 : Infinity, q => {
        q.tilt[0] = o.alive ? 0.62 : 0.8; q.fR = [0.16, 0.08, -0.76]; q.fL = [-0.13, 0.08, -0.86];
        const br = o.alive ? Math.sin(t * (o.bleeding ? 3.2 : 1.8)) * 0.025 : 0;
        q.spine[0] += br - (awake ? 0.15 : 0);
        // Head turns toward the door, which is on his left.
        if (!o.alive) { q.head[0] = -0.6; q.head[1] = 0.3; q.head[2] = 0.5; q.hL = [-0.3, 0.08, -0.1]; }
        else if (w.p.act && (w.p.act.id === 'press' || w.p.act.id === 'dress')) { q.head[0] = -0.15; q.head[1] = 0.5; q.head[2] = 0.15; q.hL = [-0.3, 0.12, -0.05]; }
        else if (awake) { q.head[0] = -0.3 + (s.talk > 0 ? Math.sin(t * 12) * 0.05 : 0); q.head[1] = 0.6; q.head[2] = 0.05; if (s.talk > 0 && !o.bleeding) { q.hL = [-0.28, 0.42 + Math.sin(t * 3) * 0.03, -0.22]; } }
        else { q.head[0] = -0.65; q.head[1] = 0.3; q.head[2] = 0.3; }
        return q;
      });
      this.blanket.position.copy(s.root.position);
      this.blanket.rotation.y = s.root.rotation.y;
    }

    // Raiders.
    for (const f of this.foes) f.seen = false;
    if (this.closeFoe) this.closeFoe.seen = false;
    for (const e of w.raiders) {
      if (e.gone) continue;
      if (!e.alive && e.deadT > 40) continue;
      const inStruggle = w.struggle?.ref === e;
      if (e.state === 'in' && !inStruggle) continue;
      const s = this.foeFor(e.id, inStruggle || e.state === 'climb');
      let x = e.x, z = e.z, y = groundY(x, z), yaw = yawTo(x, z, e.tx, 0), pose = 'prone', k = 8;
      switch (e.state) {
        case 'hide': pose = e.pin > 0 || (e.z < -12 && e.seed < 0.4) ? 'prone' : 'crouch'; break;
        case 'crawl': pose = 'crawl'; break;
        case 'rush': pose = 'lowReady'; break;
        case 'back': pose = 'lowReady'; yaw = Math.PI + (e.x > 0 ? -0.2 : 0.2); break;
        case 'throw': pose = 'throw'; break;
        case 'climb': { const c = 1 - clamp(e.t / T.raidClimbSec); z = lerp(-2.6, frontAt(x) - 0.5, c); y = lerp(-0.3, -0.1, c); pose = c < 0.5 ? 'crawl' : 'crouch'; yaw = Math.PI; break; }
        case 'in': { const sp = this.strugglePos(); x = sp.x; y = sp.y; z = sp.z; yaw = yawTo(x, z, this.camPos.x, this.camPos.z); pose = 'thrust'; k = 10; break; }
        case 'dead': pose = e.seed > 0.5 ? 'fallen' : 'lying'; yaw = s.root.rotation.y; k = 7; if (z > -3) { z = -3.2; y = landY(x, z); } break;
      }
      if (!s.cur) { s.root.position.set(x, y, z); s.root.rotation.y = yaw; }
      s.root.position.set(x, damp(s.root.position.y, y, 12, dt), z);
      if (inStruggle && this.foeJolt > 0) s.root.position.addScaledVector(V3(Math.sin(yaw), 0, Math.cos(yaw)), this.foeJolt * 0.25);
      s.root.rotation.y += angDiff(s.root.rotation.y, yaw) * (1 - Math.exp(-8 * dt));
      // Visibility is mostly the scene's own light; thin it further in deep dark by sinking contrast.
      s.pose(pose, dt, s.cur ? k : Infinity, q => {
        if (e.state === 'rush' || e.state === 'back') gait(q, t * 11 + e.seed * 9, 1.5);
        if (e.state === 'crawl') crawlGait(q, t * 5 + e.seed * 9);
        if (inStruggle) { const j = Math.max(0, Math.sin(t * 5)); q.rp[2] -= j * 0.2; q.rp[0] += 0.05; q.rr[0] = 0.1; q.rr[1] = -0.15; q.spine[0] -= j * 0.15; }
        return q;
      });
    }
    this.foeJolt = damp(this.foeJolt ?? 0, 0, 8, dt);

    // Phantoms: a suggestion of a man that the eye loses again.
    w.phantoms.forEach((f, i) => {
      const s = this.foeFor('ph' + f.id);
      const a = Math.sin(clamp(f.t / 9) * Math.PI);
      s.root.position.set(f.x + Math.sin(t * 0.8 + i) * 0.3, groundY(f.x, f.z) - (1 - a) * 1.6 - 0.1, f.z);
      s.root.rotation.y = Math.PI + Math.sin(t + i) * 0.6;
      s.pose(Math.sin(t * 0.7 + f.id) > 0 ? 'stand' : 'lowReady', dt, s.cur ? 2 : Infinity);
    });

    // The caller.
    const v = w.voice, kind = v.c.kind;
    this.calling = (this.calling ?? 0) - dt; this.rescTalk = (this.rescTalk ?? 0) - dt;
    const body = kind === 'foe' ? this.callerFoe : this.callerOwn;
    this.callerOwn.root.visible = this.callerFoe.root.visible = this.coat.visible = this.strap.visible = false;
    const place = (s, x, y, z, yaw, pose, mod, k = 5) => { s.root.visible = true; s.root.position.set(x, y, z); s.root.rotation.y = yaw; s.pose(pose, dt, s.cur ? k : Infinity, mod); };
    const wave = q => { if (this.calling > 0 || this.rescTalk > 0) { q.hR[0] += Math.sin(t * 6) * 0.12; q.head[0] += Math.sin(t * 11) * 0.06; } q.spine[0] += Math.sin(t * 2.5) * 0.03; return q; };
    const gy = groundY(v.x, v.z);
    const faceMe = yawTo(v.x, v.z, this.camPos.x, this.camPos.z);
    if (v.state === 'calling') {
      const close = w.out && w.out.s > w.out.goal - 0.3;
      let shape = close ? 'real' : this.shape;
      if (shape === 'real') {
        if (kind === 'none') { this.coat.visible = true; this.coat.position.set(v.x, gy - 0.05, v.z); this.coat.rotation.set(Math.sin(t * 3) * 0.03, faceMe + Math.PI, Math.sin(t * 2.1) * 0.02, 'YXZ'); }
        else if (kind !== 'lure') {
          body.rifle.visible = false; body.helmet.visible = true;
          const yaw = w.voice.meet ? faceMe : yawTo(v.x, v.z, w.route.pts[3].x, w.route.pts[3].z) + 0.5;
          // Lie along the slope of the bank.
          const fx = -Math.sin(yaw), fz = -Math.cos(yaw), slope = Math.atan2(groundY(v.x + fx * 0.8, v.z + fz * 0.8) - groundY(v.x - fx * 0.6, v.z - fz * 0.6), 1.4);
          place(body, v.x, gy - 0.05, v.z, yaw, 'propped', q => {
            wave(q); q.bodyRot[0] = slope * 0.8; q.lift[1] = -0.98 * (1 - Math.cos(slope * 0.8)); q.lift[2] = 0.98 * Math.sin(slope * 0.8);
            q.tilt[0] = 0.8 - slope * 0.5; q.head[0] = -0.4; q.head[1] = 0.45; q.fR = [0.2, 0.08, -0.74]; q.fL = [-0.16, 0.08, -0.88]; q.kR = [0.5, 1, -0.2];
            const up = this.calling > 0 || w.out.phase === 'reach' ? 1 : 0;
            q.hR = [0.3 + Math.sin(t * 5) * 0.06 * up, 0.15 + up * 0.7, 0.05 - up * 0.3]; q.eR = [1, -0.6, 0]; return q;
          });
        }
      } else if (shape && shape !== 'nothing') {
        // What a glimpse seemed to show is what is drawn.
        const s = shape === 'helmetDeep' || (shape === 'two' && kind !== 'own') ? this.callerFoe : this.callerOwn;
        if (shape === 'still') { this.coat.visible = true; this.coat.position.set(v.x, gy + 0.3, v.z); this.coat.rotation.set(0, faceMe + Math.PI, 0, 'YXZ'); this.coat.scale.setScalar(1.2); }
        else { s.rifle.visible = false; const sx = v.x, sz = v.z + 2.2; place(s, sx, Math.max(gy, groundY(sx, sz)) + 0.1, sz, faceMe, 'wave', wave); }
        if (shape === 'two') for (let i = 0; i < 2; i++) { const f = this.foeFor('lure' + i); const fx = v.x + (i ? 2.2 : -1.8), fz = v.z - 2.5 - i; f.root.position.set(fx, groundY(fx, fz) + 0.1, fz); f.root.rotation.y = faceMe; f.pose(i ? 'crouch' : 'prone', dt, f.cur ? 5 : Infinity); }
      }
    } else if (v.state === 'coming') {
      const s = kind === 'lure' ? this.callerFoe : body; s.rifle.visible = kind === 'lure';
      place(s, v.x, gy, v.z, yawTo(v.x, v.z, 0, 0), 'crawl', q => crawlGait(q, t * 3));
    } else if (v.state === 'carried' && w.out) {
      const q = alongRoute(w.route, w.out.s);
      body.rifle.visible = false;
      if (this.cine) { const bx = q.x + q.dx * 1.1, bz = q.z + q.dz * 1.1; place(body, bx, groundY(bx, bz), bz, yawTo(0, 0, q.dx, q.dz), 'lying'); }
      else {
        // Hauling him backward on a loop of webbing through his belt.
        const yaw = yawTo(0, 0, q.dx, q.dz), fx = q.dx, fz = q.dz, bx = q.x + fx * 2.5, bz = q.z + fz * 2.5;
        const by = groundY(bx, bz), slope = Math.atan2(groundY(bx + fx, bz + fz) - groundY(bx - fx, bz - fz), 2);
        place(body, bx, by - 0.02, bz, yaw + 0.2, 'lying', qq => { qq.bodyRot[0] = 1.5 + slope; qq.head = [-0.35, 0.4, 0]; qq.hL = [-0.3, 1.05, -0.08]; qq.hR = [0.05, 1.15, -0.2]; qq.eL = [-1, 0, 0]; qq.fR = [0.2, 0.2, 0]; return qq; });
        this.strap.visible = true;
        const from = V3(this.camPos.x + fx * 0.5, this.camPos.y - 0.4, this.camPos.z + fz * 0.5), to = V3(bx - fx * 0.4, by + 0.25 - slope * 0.4, bz - fz * 0.4);
        this.strap.position.lerpVectors(from, to, 0.5); this.strap.lookAt(to); this.strap.scale.set(1, 1, from.distanceTo(to));
      }
    } else if (w.rescued) {
      body.rifle.visible = false; body.helmet.visible = kind === 'own';
      body.mask.visible = w.gas.level > 0.1;
      place(body, 0.8, SHELTER.floor + 0.04, 3.95, yawTo(0, 0, -0.5, -1), 'propped', q => { q.tilt[0] = 0.45; q.head[0] = -0.2 + (this.rescTalk > 0 ? Math.sin(t * 12) * 0.06 : 0); q.fL = [-0.15, 0.1, -0.6]; q.fR = [0.18, 0.1, -0.55]; return q; });
    } else if (v.state === 'done' && (v.fate === 'shot' || v.fate === 'killedComing' || v.fate === 'left') && (kind === 'own' || kind === 'foe')) {
      if (w.dawn > 0.05 || v.fate !== 'left') { body.rifle.visible = false; place(body, v.x, gy, v.z, 1, 'lying'); }
    }
    if (v.fate === 'empty') { this.coat.visible = true; this.coat.position.set(v.x, gy - 0.05, v.z); }
    if (!(v.state === 'calling' && this.shape === 'still')) this.coat.scale.setScalar(1);

    for (const [id, f] of this.foeMap) if (!f.seen) { f.used = false; f.root.visible = false; this.foeMap.delete(id); }

    // The sentry himself is only seen from outside.
    const me = this.cast.you;
    me.root.visible = !!this.showSelf;
    if (this.showSelf) this.poseSelf?.(me, dt);

    // Props with state.
    this.breach.visible = !!w.breach;
    if (w.breach) { const x = w.breach.side === 'left' ? -2.9 : 3.0; this.breach.position.set(x + (x < 0 ? -3.2 : 3.4), 0, frontAt(x < 0 ? -6.1 : 6.4)); this.breach.position.y = 0; if (w.p.act?.id === 'fix') this.breach.position.y = -w.p.act.t / w.p.act.dur * 0.8; }
    this.gongV = Math.max(0, this.gongV - dt * 0.25);
    this.world.gong.rotation.z = Math.sin(t * 14) * 0.25 * this.gongV + Math.sin(t * 1.3) * 0.03;
    this.world.gong.rotation.x = Math.sin(t * 9.1) * 0.15 * this.gongV;
    if (w.p.act?.id === 'pump') this.pumpPh += dt * Math.PI * 2 / T.pumpStrokeSec;
    this.world.pumpHandle.rotation.z = Math.sin(this.pumpPh) * 0.3;

    const b = w.bombs[0];
    this.bomb.visible = !!b || !!this.bombFly;
    if (b) {
      const end = V3(b.side === 'left' ? -2.2 : b.side === 'right' ? 2.2 : 0.5, wy + 0.03, b.side === 'front' ? -0.75 : -0.2);
      if (!b.landed) { const k = clamp(1 - (b.t - T.bombFuseSec) / 0.8); this.bomb.position.lerpVectors(V3(b.from.x, 1.5, b.from.z), end, k); this.bomb.position.y += Math.sin(k * Math.PI) * 4; this.bomb.rotation.x += dt * 15; }
      else { this.bomb.position.copy(end); this.bomb.rotation.set(1.4, 0.5, 0); if (this.r() < 0.5) this.fx.add({ x: end.x, y: end.y + 0.05, z: end.z, kind: 3, vx: this.r.range(-1, 1), vy: this.r.range(0.5, 2), vz: this.r.range(-1, 1), grav: 6, life: 0.3, s0: 0.015, s1: 0.01, c: [10, 5, 1.5] }); }
    } else if (this.bombFly) {
      const f = this.bombFly; f.t += dt / 0.9; this.bomb.position.lerpVectors(f.from, f.to, f.t); this.bomb.position.y += Math.sin(f.t * Math.PI) * 2.5; this.bomb.rotation.x += dt * 15;
      if (f.t >= 1) this.bombFly = null;
    }
  }

  stepFx(dt) {
    const w = this.w, fx = this.fx, r = fx.r, fl = 0.3 + 0.7 * this.prefs.flash;
    fx.flash = this.prefs.flash;
    fx.imm.length = 0;
    // Flares
    for (const f of w.flares) {
      if (f.t < 0) continue;
      const y = w.flareY(f), l = w.flareLevel(f);
      const I = (f.t < T.flareRiseSec ? 3 : 16 * l) * fl;
      fx.glow(f.x, y, f.z, f.t < T.flareRiseSec ? 1.2 : 5, [1.0, 1.0, 0.9].map(c => c * I), 1);
      fx.glow(f.x, y, f.z, 16, [0.12, 0.13, 0.12], l * fl);
      if (f.t >= T.flareRiseSec && r() < dt * 5) fx.add({ x: f.x + r.range(-0.4, 0.4), y: y + 0.5, z: f.z, vy: 0.6, vx: w.plan.wind * 1.2, life: 7, s0: 1.5, s1: 6, c: [0.5, 0.5, 0.48], a: 0.07, wind: 0.5, drag: 0.5, fin: 0.3 });
    }
    // Lantern and candle halos
    const lan = this.world.lantern;
    fx.glow(lan.x, lan.y, lan.z, 0.3, [0.3, 0.13, 0.04], 0.6 * this.lanK);
    for (const c of this.world.candles) fx.glow(c.x, c.y, c.z, 0.35, [0.8, 0.38, 0.12], 0.7 * (1 - w.dawn * 0.6));

    for (const tr of this.tracers) {
      tr.delay -= dt;
      if (tr.delay <= 0 && !tr.done) { tr.done = true; if (fx.flash > 0.02) fx.muzzle(tr.x, 1.2, tr.z, 2.5 * fx.flash); this.addLight(tr.x, 2, tr.z, 25, [8, 4.5, 2], 0.1, fx.flash); }
    }
    this.tracers = this.tracers.filter(t => !t.done);

    // Machine gun
    if (this.mgT > 0) {
      this.mgT -= dt; this.mgAcc = (this.mgAcc ?? 0) + dt * 11;
      while (this.mgAcc > 1) {
        this.mgAcc--;
        const { x, z } = this.mgAt, fr = this.mgFrom;
        const hx = x + r.range(-2.5, 2.5), hz = z + r.range(-2.5, 2);
        fx.splash(hx, groundY(hx, hz), hz, 0.8);
        const fy = groundY(fr.x, fr.z) + 1.5;
        if (fx.flash > 0.02) fx.add({ x: fr.x, y: fy, z: fr.z, kind: 1, life: 0.06, s0: 3, s1: 3, c: [12, 7, 3], a: fx.flash, fin: 0.01 });
        const d = V3(hx - fr.x, groundY(hx, hz) - fy, hz - fr.z), len = d.length(), sp = 160; d.divideScalar(len);
        const st = r.range(0.3, 0.8) * len;
        fx.add({ x: fr.x + d.x * st, y: fy + d.y * st, z: fr.z + d.z * st, vx: d.x * sp, vy: d.y * sp, vz: d.z * sp, kind: 3, life: (len - st) / sp, s0: 0.09, s1: 0.09, c: [10, 5, 2], fin: 0.01, keep: true });
      }
    }
    // Ground mist and rain haze drifting over the field.
    this.mistT -= dt;
    if (this.mistT <= 0) {
      this.mistT = [0.9, 0.45, 0.3][this.q];
      const cx = this.camPos.x + r.range(-40, 40), cz = Math.min(-8, this.camPos.z - r.range(8, 70)) ;
      const z = w.out ? this.camPos.z - r.range(-5, 50) : cz;
      if (Math.hypot(cx - this.camPos.x, z - this.camPos.z) > 9) fx.add({ x: cx, y: groundY(cx, z) + 1.0, z, vx: w.plan.wind * r.range(0.4, 1.2), life: r.range(9, 14), s0: r.range(5, 8), s1: r.range(8, 12), c: [0.55, 0.6, 0.66], a: 0.10 + w.rain * 0.06, fin: 0.35, stretch: 0.4, rot: 0 });
    }
    // Gas billows
    if (this.gasVis > 0.05) {
      const adv = this.gasFront - (this.gasPrev ?? this.gasFront); this.gasPrev = this.gasFront;
      if (adv > 0 && adv < 5) for (const p of fx.list) if (p.kind === 6) { p.z = Math.min(-3, p.z + adv); p.y = damp(p.y, groundY(p.x, p.z) + p.h, 3, dt); }
      this.gasAcc = (this.gasAcc ?? 0) + dt * (this.gasFront < -4 ? 26 : 16) * this.gasVis * fx.scale;
      while (this.gasAcc > 1) {
        this.gasAcc--;
        const inside = this.gasFront > 0 && r() < 0.35 && !w.out;
        const x = inside ? r.range(-10, 10) : this.camPos.x + r.range(-35, 35);
        const rolling = this.gasFront < -4;
        const z = inside ? frontAt(x) + r.range(0.6, 2.2) : rolling ? this.gasFront - r.range(0, 10) : Math.min(-4, this.camPos.z - r.range(5, 35));
        const h = r.range(0.8, rolling ? 3.2 : 2.2), y = inside ? waterY(w.water) + r.range(0.2, 0.9) : groundY(x, z) + h;
        if (inside && Math.hypot(x - this.camPos.x, z - this.camPos.z) < 2.5) continue;
        fx.add({ x, y, z, h, vx: w.plan.wind * 0.5, vz: inside || rolling ? 0 : 1.2, vy: 0.05, life: r.range(3.5, 6), s0: inside ? 0.8 : 3.5, s1: inside ? 1.8 : 7, c: [0.7, 0.68, 0.3], a: (inside ? 0.16 : rolling ? 0.5 : 0.26) * this.gasVis, fin: 0.2, spin: 0, stretch: inside ? 1 : 0.75, rot: inside ? r() * 6 : 0, kind: rolling && !inside ? 6 : 0 });
      }
    }
    // Drips off the helmet brim edge and spouts; splashes on the water.
    this.dripT -= dt * w.rain;
    if (this.dripT <= 0) {
      this.dripT = 0.05 / fx.scale;
      const x = clamp(this.camPos.x + r.range(-5, 5), -11, 11), z = r.range(frontAt(x) + 0.7, rearAt(x) - 0.1);
      if (!w.out) fx.add({ x, y: waterY(w.water) + 0.02, z, vy: r.range(0.6, 1.4), vx: r.range(-0.2, 0.2), vz: r.range(-0.2, 0.2), grav: 9, kind: 2, life: 0.25, s0: 0.008, s1: 0.006, c: [0.5, 0.5, 0.5], a: 0.7, fin: 0.01 });
      // Runnel from the shelter hood
      if (r() < 0.5) fx.add({ x: r.range(-1.4, 1.4), y: SHELTER.top, z: SHELTER.z0 - 0.68, vy: -1, grav: 9, kind: 2, life: 0.5, s0: 0.008, s1: 0.008, stretch: 3, rot: 0, c: [0.6, 0.55, 0.5], a: 0.6, fin: 0.01 });
    }
    if (w.breach && r() < dt * 40) { const b = this.breach.position; fx.add({ x: b.x + r.range(-0.3, 0.3), y: -0.5, z: b.z + 0.3, vx: r.range(-0.4, 0.4), vy: r.range(0, 1), vz: r.range(1.5, 2.5), grav: 9, kind: 2, life: 0.6, s0: 0.04, s1: 0.05, c: [0.3, 0.25, 0.18], a: 0.9, fin: 0.01 }); if (r() < 0.1) this.water.ring(b.x, b.z + 1.2, 1); }
    if (w.p.act?.id === 'pump' && r() < dt * 4) this.water.ring(this.world.pump.x, this.world.pump.z - 0.3, 0.8);
  }

  stepViewModel(dt) {
    const w = this.w, p = w.p;
    this.vm.root.visible = !this.cine && !(w.over && !w.over.won);
    if (!this.vm.root.visible) return;
    let mode = 'rifle', phase, pad = false, hold = this.hold;
    const a = p.act?.id ?? '';
    // Hands only close on the work once the body has come up to it.
    if (hold && this.camPos.distanceTo(hold.at) > 1.25) { this.vm.update(dt, this.cam, { mode: 'none', ready: 0, fear: w.fear, reload: 0 }); return; }
    if (w.out) { mode = w.out.drag ? 'drag' : a === 'reach' ? 'work' : w.out.phase === 'reach' ? 'none' : 'crawl'; phase = this.crawlPh; }
    else if (w.struggle) mode = w.struggle.side === p.facing ? (w.struggle.kind === 'bomb' ? 'work' : 'fight') : 'rifle';
    else if (a === 'pump') { mode = 'pump'; phase = this.pumpPh; }
    else if (a === 'press' || a === 'dress' || a === 'self') { mode = 'press'; pad = a !== 'press'; }
    else if (hold || a === 'fix') mode = 'work';
    else if (a && a !== 'goout') mode = 'none';
    else if (p.maskT > 0) mode = 'none';
    else if (p.facing === 'dugout') mode = 'none';
    this.vm.update(dt, this.cam, {
      mode, phase, pad, hold, ready: p.up ? smooth(0.3, 1, p.stance) : p.facing === 'front' ? 0.25 : 0, fear: w.fear,
      reload: p.reload > 0 ? 1 - p.reload / p.reloadMax : 0, boltSec: T.boltSec + T.boltShakySec * w.fear, lagX: this.lagX, lagY: this.lagY,
    });
  }

  render() {
    const P = this.pipe;
    this.fx.draw(this.cam);
    const shadows = this.q > 0 && !this.noShadow;
    // Moonlight shadows are faint; refresh them lazily.
    this.frame = (this.frame ?? 0) + 1;
    if (shadows) {
      if (this.key > 0.05 || this.frame % 6 === 1 || this.alwaysShadow) P.shadow(this.scene, this.sdir, this.focus);
      this.U.uShadowOn.value = 1;
    } else this.U.uShadowOn.value = 0;
    const refl = this.q > 0 && !this.noRefl && !this.w.out || (this.q > 0 && this.cine && this.camPos.z > -3);
    if (refl && (this.q > 1 || this.frame % 2 === 0 || !this.water.u.uRefl.value)) P.reflect(this.scene, this.cam, this.water, this.water.mesh.position.y);
    this.water.u.uReflOn.value = refl && this.water.u.uRefl.value ? 1 : 0;
    P.render(this.scene, this.cam);
  }
}

function gait(q, ph, amp) {
  const s = Math.sin(ph), c = Math.cos(ph);
  q.fL = [-0.13, 0.09 + Math.max(0, c) * 0.14 * amp, -s * 0.26 * amp];
  q.fR = [0.13, 0.09 + Math.max(0, -c) * 0.14 * amp, s * 0.26 * amp];
  q.hip[1] -= 0.04 + Math.abs(c) * 0.03 * amp;
  q.spine[1] += s * 0.08; q.spine[0] -= 0.08 * amp;
  return q;
}
function crawlGait(q, ph) {
  const s = Math.sin(ph);
  q.fL = [-0.28, 0.2 + Math.max(0, s) * 0.25, -0.03]; q.fR = [0.28, 0.2 + Math.max(0, -s) * 0.25, -0.03];
  q.rp[1] += s * 0.06; q.spine[2] += s * 0.08; q.bodyRot[1] = s * 0.08;
  return q;
}
