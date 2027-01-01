// Draws a Game: ships, capital hulls, effects and the chase camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { surfaceMaterial, Batch } from './gfx/surface.js';
import { Fx, rng32 } from './gfx/fx.js';
import { Env, envAssets, hullTextures, capAssets, capMaterial } from './gfx/env.js';
import { all, ship, model, tex, tiled, setAniso } from './gfx/lib.js';
import { T, FEEL } from '../core/tuning.js';
import { SECTORS, HULLS, groundAt } from '../core/world.js';
import { R as RULES, ST } from '../core/battle.js';
import { LIVERIES } from './sim.js';

const FOES = ['tie', 'tie_interceptor', 'tie_bomber', 'tie_ace'];
const RED = [8, 0.45, 0.3], GREEN = [1.0, 8, 1.4];
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1);
const damp = (k, dt) => 1 - Math.exp(-k * dt);

export function baseAssets(onStep = () => {}) {
  const spec = { xwing: ship('xwing'), noise: tiled('noise.webp'), smoke: tex('smoke.webp'), blast: tex('blast.webp'), hull: hullTextures(), turret: model('turret'), dome: model('dome'), debris: model('debris') };
  for (const f of FOES) spec[f] = ship(f);
  const keys = Object.keys(spec); let n = 0;
  for (const k of keys) spec[k] = spec[k].then(v => { onStep(++n / keys.length); return v; });
  return all(spec);
}
export function sectorAssets(si) {
  const spec = { env: envAssets(si) };
  for (const c of SECTORS[si].caps) spec[c.kind] = capAssets(c.kind);
  return all(spec);
}

// Orientation from a forward vector and a bank angle. Models face -z.
function orient(m, x, y, z, dx, dy, dz, bank, scale = 1) {
  _f.set(-dx, -dy, -dz);
  _r.crossVectors(UP, _f); if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0); _r.normalize();
  _u.crossVectors(_f, _r);
  m.makeBasis(_r, _u, _f);
  if (bank) m.multiply(_m2.makeRotationZ(bank));
  if (scale !== 1) m.scale(_s.set(scale, scale, scale));
  m.setPosition(x, y, z);
  return m;
}

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    setAniso(Math.min(this.R.q.aniso, this.R.r.capabilities.getMaxAnisotropy()));
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.trauma = 0; this.kick = 0; this.hurtV = 0; this.flashV = 0; this.fade = 0; this.time = 0;
    this.camQ = new THREE.Quaternion(); this.camPos = new THREE.Vector3(); this.fov = T.fovDeg; this.pull = 0;
    this.camMode = 'chase'; this.cine = null;
    this.rand = rng32(3);
    this.dust = Array.from({ length: 160 }, () => new THREE.Vector3(this.rand() * 400 - 200, this.rand() * 400 - 200, this.rand() * 400 - 200));
    this.wrecks = [];
  }

  async load(onStep) { this.A = await baseAssets(onStep); this.build(); }

  build() {
    const { R, A } = this;
    if (this.fx) { R.scene.remove(this.fx.group); for (const b of this.batches) R.scene.remove(b.mesh); }
    this.fx = new Fx(R, A); this.batches = []; R.casters = [];
    const mk = (name, max, o) => {
      const S = A[name], k = S.model.marks, ex = k.exhaust[0];
      const mat = surfaceMaterial(R.env, 'ship', { a: S.a, m: S.m, n: S.n, noise: A.noise, shadows: R.shadows, foils: !!k.hinge, hinge: k.hinge, paint: !!k.hinge,
        glowP: [ex[0], ex[1], ex[2], k.hinge ? -ex[3] : ex[3]], ...o });
      const hi = new Batch(S.model.geos[0], mat, max), lo = new Batch(S.model.geos[1] || S.model.geos[0], mat, max);
      for (const b of [hi, lo]) { R.scene.add(b.mesh); this.batches.push(b); }
      R.casters.push(hi.mesh);
      return { hi, lo, k };
    };
    this.xw = mk('xwing', 6, { glow: [3.2, 0.32, 0.75] });
    this.foes = FOES.map((f, i) => mk(f, RULES.maxEnemies, { glow: [5, 0.8, 0.5], tint: i === 3 ? [1.1, 1.05, 1.05] : [1.15, 1.18, 1.22] }));
    const hm = capMaterial(R, A.hull, 'destroyer', null, { scale: 30, pal: [[.45, .47, .5], [.3, .32, .35], [.1, .1, .1], [.5, .2, .1], [1, 1, 1], [1, .25, .1]] });
    const part = (g, n, mat = hm) => { const b = new Batch(g, mat, n); R.scene.add(b.mesh); this.batches.push(b); return b; };
    this.turrets = part(A.turret.geos[0], 24); this.domes = part(A.dome.geos[0], 4);
    this.allyTurrets = part(A.turret.geos[0], 8, capMaterial(R, A.hull, 'cruiser', null, { scale: 30 }));
    this.debris = part(A.debris.geos[0], 120, capMaterial(R, A.hull, 'destroyer', null, { scale: 3, shadows: false }));
    this.open = this.xw.k.open * Math.PI / 180;
    this.lodD = [0, 120, 220, 400, 700][R.q.lod];
  }

  setQuality(level) {
    this.R.setQuality(level); this.build();
    if (this.env) { const si = this.env.si, A = this.secA; this.clearSector(); this.setSector(si, A); }
  }

  clearSector() {
    if (!this.env) return;
    this.env.dispose(); this.env = null;
    for (const c of this.caps) { this.R.scene.remove(c.b.mesh); c.b.geo.dispose(); c.mat.dispose(); }
    this.caps = []; this.fx.clear(); this.wrecks = [];
  }

  setSector(si, A) {
    this.clearSector();
    this.secA = A; this.si = si;
    this.env = new Env(this.R, si, A.env);
    const S = SECTORS[si];
    this.fx.air = S.air;
    this.fx.smoke.mat.uniforms.uAmb.value.setRGB(...(S.air ? [0.05, 0.06, 0.07] : [0.02, 0.02, 0.03]));
    this.caps = S.caps.map((c, i) => {
      const CA = A[c.kind], mat = capMaterial(this.R, this.A.hull, c.kind, CA);
      const geo = CA.model.geos[this.R.q.lod === 0 ? 1 : 0];
      const b = new Batch(geo, mat, 1);
      const m = new THREE.Matrix4().makeRotationY(c.yaw).setPosition(c.x, c.y, c.z);
      b.begin(); b.push(m); b.end(); this.R.scene.add(b.mesh);
      return { c, i, b, mat, m, k: CA.model.marks, burns: 0, deadT: -1 };
    });
    this.rebake(0);
    this.snap = true;
  }

  rebake(dead) {
    const S = SECTORS[this.si];
    const list = [...this.env.statics, ...this.caps.filter(c => !(dead & (1 << c.i))).map(c => c.b.mesh)];
    for (const c of this.caps) c.b.mesh.visible = true;
    // fit the static shadow map around the capital ships (and rocks)
    const box = new THREE.Box3();
    for (const c of S.caps) { const r = HULLS[c.kind].r * 0.8; box.expandByPoint(_a.set(c.x - r, c.y - 200, c.z - r)); box.expandByPoint(_a.set(c.x + r, c.y + 300, c.z + r)); }
    if (S.rocks) box.expandByPoint(_a.set(-2500, -600, -2500)).expandByPoint(_a.set(2500, 600, 2500));
    const sph = box.getBoundingSphere(new THREE.Sphere());
    this.R.bakeStatic(list, sph.center, Math.min(sph.radius, 3600));
    this.bakedDead = dead;
  }

  // ------------------------------------------------------------ events
  handle(g, e) {
    const fx = this.fx, cam = this.R.cam.position;
    const near = (x, y, z, r) => Math.max(0, 1 - Math.hypot(x - cam.x, y - cam.y, z - cam.z) / r);
    switch (e.type) {
      case 'spawn': this.snap = true; break;
      case 'fire':
        if (e.own) { fx.flash(e.x, e.y, e.z, 1.6, 8, 1.0, 0.7, 0.06); this.kick = Math.min(1, this.kick + 0.25); this.muzzle = e; }
        else if (e.heavy) fx.flash(e.x, e.y, e.z, 16, 1.5, 8, 2, 0.15);
        else if (near(e.x, e.y, e.z, 600) > 0) fx.flash(e.x, e.y, e.z, 2.5, e.enemy ? 1 : 6, e.enemy ? 6 : 1, 1, 0.06);
        break;
      case 'hit': fx.hit(e.x, e.y, e.z, [1, 0.3, 0.2], e.t.vx, e.t.vy, e.t.vz, e.heavy ? 3 : e.t.sub ? 1.6 : 1); break;
      case 'blocked': fx.flash(e.x, e.y, e.z, 14, 0.6, 1.5, 5, 0.2); break;
      case 'spark': if (near(e.x, e.y, e.z, 800) > 0) fx.flash(e.x, e.y, e.z, 4, 5, 2, 1, 0.1); break;
      case 'impact': {
        const n = near(e.x, e.y, e.z, e.heavy ? 4000 : 900); if (n <= 0) break;
        if (e.water) { const p = fx.puff(e.x, 2, e.z, 4, 16, 1.4, 0.9, 0.5, 0, 14, 0); if (p) p.drag = 1.5; }
        else if (e.heavy) { fx.flash(e.x, e.y, e.z, 30, 2, 7, 2.5, 0.25); if (this.rand() < 0.3) fx.fireball(e.x, e.y, e.z, 22, 1.4); }
        else { fx.flash(e.x, e.y, e.z, 6, e.side ? 1 : 6, e.side ? 6 : 1.5, 1, 0.15); if (n > 0.5) fx.sparks(e.x, e.y, e.z, 4, 50, 6, 3, 1, 0, 0, 0, 0.3); }
        break;
      }
      case 'boom': fx.explode(e.x, e.y, e.z, 0.55, 0, 0, 0, { debris: 0 }); this.trauma += 0.3 * near(e.x, e.y, e.z, 150); break;
      case 'kill': {
        const t = e.t;
        if (t.sub) {
          const c = this.caps[t.sub.cap], s = t.sub, big = s.kind !== 'turret';
          fx.explode(t.x, t.y, t.z, big ? 4 : 2, 0, s.n[1] * 20, 0, { ring: big });
          if (big) fx.barrage(t.x, t.y, t.z, s.r * 1.5, 6, 1.5, 2);
          if (c.burns < 8 && c.deadT < 0) c.mat.uniforms.uBurn.value[c.burns++].set(s.lp[0], s.lp[1], s.lp[2], s.r * 1.6);
          this.trauma += (big ? T.traumaBig : 0.35) * Math.max(0.3, near(t.x, t.y, t.z, 1500));
          if (big) this.flashV = Math.max(this.flashV, 0.12);
        } else {
          const sc = t.heavy ? 1.8 : 1.15;
          // some kills spiral away burning before they blow
          if (!t.heavy && this.rand() < 0.3 && this.wrecks.length < 4) {
            fx.explode(t.x, t.y, t.z, 0.5, t.vx, t.vy, t.vz, { debris: 3 });
            this.wrecks.push({ k: t.k, x: t.x, y: t.y, z: t.z, dx: t.dx, dy: t.dy, dz: t.dz, sp: t.sp, t: 0, life: 0.8 + this.rand() * 0.9, spin: (this.rand() < .5 ? -1 : 1) * 7, bank: t.bank });
          } else fx.explode(t.x, t.y, t.z, sc, t.vx, t.vy, t.vz);
          this.trauma += T.traumaKill * sc * near(t.x, t.y, t.z, 400);
        }
        break;
      }
      case 'capDown': {
        const c = this.caps[e.i]; if (c) this.sink(c);
        break;
      }
      case 'hurt': this.trauma += T.traumaHit * (e.shield ? 0.6 : 1.2); this.hurtV = Math.min(1, this.hurtV + (e.shield ? 0.15 : 0.5)); this.shieldHit = e.shield ? 1 : this.shieldHit; break;
      case 'crash': this.trauma += 0.6; fx.sparks(e.x, e.y, e.z, 30, 80, 8, 4, 1, g.p.vel.x, g.p.vel.y, g.p.vel.z, 0.6, 0.3); break;
      case 'death': fx.explode(e.x, e.y, e.z, 1.6, g.p.vel.x, g.p.vel.y, g.p.vel.z); this.trauma = 1; this.deathAt = new THREE.Vector3(e.x, e.y, e.z); break;
      case 'evade': if (e.perfect) this.flashV = Math.max(this.flashV, 0.08); break;
    }
    this.trauma = Math.min(1, this.trauma);
  }

  sink(c) {
    const fx = this.fx, r = HULLS[c.c.kind].r, big = c.c.kind === 'destroyer';
    c.deadT = 0;
    const n = big ? 26 : 12, dur = big ? 5 : 2.5;
    for (let i = 0; i < n; i++) {
      const lz = (this.rand() - 0.5) * r * 1.5, lx = (this.rand() - 0.5) * r * (big ? 0.5 * (lz / r + 1) : 0.5);
      const p = new THREE.Vector3(lx, 20 + this.rand() * (big ? 150 : 50), lz).applyMatrix4(c.m);
      fx.after(i / n * dur, () => { fx.explode(p.x, p.y, p.z, (big ? 5 : 2.5) * (0.7 + this.rand() * 0.8), 0, 0, 0, { debris: 4 }); this.onRumble?.(p); });
    }
    fx.after(dur, () => {
      const p = new THREE.Vector3().setFromMatrixPosition(c.m);
      fx.explode(p.x, p.y, p.z, big ? 16 : 7, 0, 0, 0, { ring: true, n: { x: 0.1, y: 1, z: 0.05 }, debris: 30 });
      fx.ring(p.x, p.y, p.z, r * 0.3, r * 3.5, 2.2, 0.6, 0.45, 0.35, { x: 0, y: 1, z: 0.1 });
      // the hull vanishes inside a wall of fire laid along its length
      const L = c.k.len || r * 1.8, nb = Math.round((big ? 20 : 10) * Math.max(0.5, Math.min(1, fx.density)));
      for (let i = 0; i < nb; i++) {
        const u = i / (nb - 1) - 0.5, w = big ? 0.12 + 0.4 * (u + 0.5) : 0.25;
        const q = new THREE.Vector3((this.rand() - .5) * L * w, (this.rand() - .3) * L * 0.1, u * L * 0.85).applyMatrix4(c.m);
        const f = fx.fireball(q.x, q.y, q.z, L * (big ? 0.13 + 0.12 * (u + 0.5) : 0.24) * (0.8 + this.rand() * 0.5), 2.4 + this.rand() * 1.6);
        if (f) f.t = -this.rand() * 0.3;
      }
      this.flashV = 0.25; this.trauma = 1; this.onRumble?.(p, true);
      fx.after(0.35, () => { c.gone = true; });
    });
  }

  resetStage(g) {
    this.fx.clear(); this.wrecks = [];
    for (const c of this.caps) {
      c.burns = 0; c.deadT = -1; c.gone = !!(g.view.dd & (1 << c.i));
      c.mat.uniforms.uBurn.value.forEach(v => v.set(0, 0, 0, 0));
      c.m.makeRotationY(c.c.yaw).setPosition(c.c.x, c.c.y, c.c.z);
      c.b.begin(); c.b.push(c.m); c.b.end();
    }
    if (this.bakedDead !== g.view.dd) this.rebake(g.view.dd);
  }

  // ------------------------------------------------------------ camera
  shipMatrix(p, m) {
    _r.set(p.r.x, p.r.y, p.r.z); _u.set(p.u.x, p.u.y, p.u.z); _f.set(-p.f.x, -p.f.y, -p.f.z);
    return m.makeBasis(_r, _u, _f);
  }

  updateCamera(g, dt) {
    const cam = this.R.cam, p = g.p;
    if (this.cine) { this.cine(cam, dt, this); }
    else if (!p.alive && this.deathAt) {
      const a = p.deadT * 0.25;
      _a.set(Math.cos(a + this.deathYaw) * 70, 18, Math.sin(a + this.deathYaw) * 70).add(this.deathAt);
      cam.position.lerp(_a, damp(2, dt)); cam.up.set(0, 1, 0); cam.lookAt(this.deathAt);
    } else {
      this.shipMatrix(p, _m);
      _q.setFromRotationMatrix(_m);
      _q2.setFromAxisAngle(ZAX, p.bank * T.camRollShare * this.opts.motion);
      _q.multiply(_q2);
      if (this.snap) { this.camQ.copy(_q); this.snap = false; }
      else this.camQ.slerp(_q, damp(T.camFollowPerS, dt));
      const boost = p.boosting ? 1 : 0, mo = FEEL.speedFov ? this.opts.motion : 0;
      this.pull += ((boost * T.camBoostPullM - (p.braking ? 3 : 0)) * mo - this.pull) * damp(3, dt);
      const portrait = cam.aspect < 1 ? 1 + (1 - cam.aspect) * 0.5 : 1;
      const baseFov = cam.aspect < 1 ? Math.min(90, T.fovDeg / Math.max(0.62, cam.aspect) * 0.85) : T.fovDeg;
      this.fov += (baseFov + boost * T.fovBoostDeg * mo - this.fov) * damp(T.fovResponsePerS, dt);
      if (Math.abs(this.fov - baseFov) > 30) this.fov = baseFov;
      _a.set(0, T.camHeightM, (T.camDistM + this.pull) * portrait).applyQuaternion(this.camQ);
      cam.position.set(p.pos.x + _a.x, p.pos.y + _a.y, p.pos.z + _a.z);
      // intro sweep
      const w = g.view;
      if (w.st === ST.INTRO && this.intro !== false) {
        const u = 1 - Math.min(1, Math.max(0, (w.tt / 10 - 0.6) / T.introS));
        const e = u * u * (3 - 2 * u), k = 1 - e;
        if (k > 0) {
          const ang = k * 2.4;
          _b.set(Math.sin(ang) * 30, 4 + k * 6, Math.cos(ang) * (T.camDistM + 8) * portrait).applyQuaternion(this.camQ);
          cam.position.set(p.pos.x + _b.x, p.pos.y + _b.y, p.pos.z + _b.z);
          _c.set(0, T.camHeightM + Math.tan(0.02) * 200, -200).applyQuaternion(this.camQ); _c.multiplyScalar(e); _c.x += p.pos.x; _c.y += p.pos.y; _c.z += p.pos.z;
          cam.up.set(0, 1, 0).applyQuaternion(this.camQ); cam.lookAt(_c);
          this.introK = k;
        } else this.introK = 0;
      } else this.introK = 0;
      if (!this.introK) {
        cam.quaternion.copy(this.camQ);
        cam.rotateX(0.02 + this.kick * 0.002 * this.opts.shake);
      }
      cam.fov = this.fov;
      this.deathYaw = Math.atan2(_a.z, _a.x);
    }
    if (g.S.air) { const gh = Math.max(0, this.env.terrain.height(cam.position.x, cam.position.z)) + 4; if (cam.position.y < gh) cam.position.y = gh; }
    // shake
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerS * dt);
    const s = this.trauma * this.trauma * this.opts.shake + (p.boosting && !this.cine ? 0.04 * this.opts.shake : 0);
    if (s > 0.0005) {
      const t = this.time * 28, n = k => Math.sin(t * 1.0 + k) * 0.6 + Math.sin(t * 2.3 + k * 2) * 0.4;
      const a = s * T.shakeMaxDeg * Math.PI / 180;
      cam.rotateX(n(1) * a); cam.rotateY(n(7) * a); cam.rotateZ(n(13) * a);
    }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------ frame
  drawShip(S, m, d, a0, a1, a2, a3, col, seed, forceHi) {
    (forceHi || d < this.lodD ? S.hi : S.lo).push(m, a0, a1, a2, a3, col ? col[0] : 1, col ? col[1] : 1, col ? col[2] : 1, seed);
  }

  engines(m, k, power, d) {
    const ex = k.exhaust[0], fx = this.fx;
    _f.set(0, 0, 1).transformDirection(m);
    for (let i = 0; i < 4; i++) {
      const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, a = this.curFoil;
      const lx = ex[0] - k.hinge[0], ly = ex[1];
      const x = sx * (k.hinge[0] + lx * Math.cos(a) - ly * Math.sin(a)), y = sy * (lx * Math.sin(a) + ly * Math.cos(a));
      _a.set(x, y, ex[2] + 0.15).applyMatrix4(m);
      const fl = 0.94 + 0.06 * Math.sin(this.time * 50 + i * 2);
      // the halo is strongest when looking into the nozzle
      const cp = this.R.cam.position, vx = cp.x - _a.x, vy = cp.y - _a.y, vz = cp.z - _a.z, vl = Math.hypot(vx, vy, vz) || 1;
      const face = Math.max(0.15, Math.min(1, 0.35 + (vx * _f.x + vy * _f.y + vz * _f.z) / vl));
      const far = 1 + Math.max(0, vl - 150) / 250;
      fx.sprite(_a.x, _a.y, _a.z, (1.0 + power * 0.6) * fl * far, 2.4, 0.2, 0.55, (0.4 + power * 0.35) * face, 7);
      if (d < 300 && power > 0.4) fx.plume(_a.x, _a.y, _a.z, _f.x, _f.y, _f.z, (power - 0.3) * 7, 0.3 + power * 0.15, 2.0, 0.25, 0.7, i * 0.37);
    }
  }

  render(g, dt) {
    if (!this.env) return;
    this.time += dt;
    const R = this.R, fx = this.fx, cam = R.cam, p = g.p, w = g.view;
    R.env.uTime.value = this.time;
    this.updateCamera(g, dt);
    const cp = cam.position, D = (x, y, z) => Math.hypot(x - cp.x, y - cp.y, z - cp.z);
    fx.update(dt); fx.begin();
    this.env.update(cam, this.time, fx);
    for (const b of this.batches) b.begin();

    // player
    if (p.alive && !this.hidePlayer) {
      this.shipMatrix(p, _m); _m.multiply(_m2.makeRotationZ(p.bank + p.roll)); _m.setPosition(p.pos.x, p.pos.y, p.pos.z);
      const e = p.foil * p.foil * (3 - 2 * p.foil); this.curFoil = this.open * e;
      const pw = p.boosting ? 1 : p.braking ? 0 : 0.3;
      this.pw = (this.pw ?? 0.3) + (pw - (this.pw ?? 0.3)) * damp(6, dt);
      const slot = g.me ? g.me[1] : 0;
      this.drawShip(this.xw, _m, 0, this.curFoil, 0, Math.max(0, 1 - p.hull / 70) * 0.8, 0.7 + this.pw, LIVERIES[slot % 4], 0.3, true);
      this.engines(_m, this.xw.k, this.pw, 0);
      if (this.shieldHit > 0.02) { fx.sprite(p.pos.x, p.pos.y, p.pos.z, 9, 0.3, 0.8, 2.0, this.shieldHit * 0.5 * this.opts.flash); }
      if (this.kick > 0.05 && this.muzzle) fx.addLight(this.muzzle.x, this.muzzle.y, this.muzzle.z, 4 * this.kick, 0.7 * this.kick, 0.4 * this.kick, 20);
      if (p.hull < 45) fx.trail(this.ptrail || (this.ptrail = {}), p.pos.x, p.pos.y, p.pos.z, 4, 1.5, 6, 1.2, 0.08, 0.3, p.hull < 25 ? 1 : 0, p.vel.x * 0.3, p.vel.y * 0.3, p.vel.z * 0.3);
      // spray when skimming the sea
      if (g.S.air && p.pos.y < 45 && groundAt(p.pos.x, p.pos.z) < 2 && this.rand() < dt * 40 * fx.density) {
        const k = 1 - p.pos.y / 45;
        fx.puff(p.pos.x - p.f.x * 10 + (this.rand() - .5) * 10, 2, p.pos.z - p.f.z * 10, 5, 22 * k + 8, 1.6, 1, 0.45 * k + 0.1, p.vel.x * 0.25, 10 * k + 4, p.vel.z * 0.25);
      }
      if (g.S.air && (Math.abs(p.yr) > 0.8 || p.evadeT >= 0)) {
        const vt = this.vtrail || (this.vtrail = [{}, {}]);
        for (let i = 0; i < 2; i++) { _a.set((i ? 1 : -1) * 5.15, 2.3, 3.5).applyMatrix4(_m); fx.trail(vt[i], _a.x, _a.y, _a.z, 3, 0.5, 1.8, 0.5, 1, 0.1); }
      } else if (this.vtrail) { this.vtrail[0].trl = this.vtrail[1].trl = null; }
    }
    this.shieldHit = Math.max(0, (this.shieldHit || 0) - dt * 4);
    this.kick = Math.max(0, this.kick - dt * 8);

    // wingmen
    this.curFoil = this.open;
    for (const m of g.mates.values()) {
      if (m.down) continue;
      const d = D(m.x, m.y, m.z); if (d > 5000) continue;
      orient(_m, m.x, m.y, m.z, m.dx, m.dy, m.dz, m.bank || 0);
      this.drawShip(this.xw, _m, d, this.open, 0, 0, 1, LIVERIES[(m.slot || 0) % 4], 0.1 * (m.slot || 0));
      if (d < 1500) this.engines(_m, this.xw.k, m.boost ? 1 : 0.3, d);
    }

    // enemies and subsystems
    for (const t of g.targets.values()) {
      const d = D(t.x, t.y, t.z);
      if (t.sub) {
        const s = t.sub, c = this.caps[s.cap];
        if (t.hp <= 0) {
          if (c.deadT < 0 && !c.gone && d < 3000 && this.rand() < dt * (s.kind === 'turret' ? 3 : 6) * fx.density) {
            fx.puff(t.x, t.y, t.z, s.r * 0.6, s.r * 2.5, 3, 0.07, 0.5, (this.rand() - .5) * 10, s.n[1] * 25 + 5, (this.rand() - .5) * 10, 1);
            if (this.rand() < 0.25) fx.fireball(t.x + (this.rand() - .5) * s.r, t.y, t.z + (this.rand() - .5) * s.r, s.r * 0.9, 1.2);
          }
          continue;
        }
        if (c.gone || c.deadT >= 0) continue;
        const sc = s.r / 10;
        if (s.kind === 'turret') {
          let yaw = c.c.yaw;
          const aim = t.aim || (d < 2000 ? p.pos : null);
          if (aim) { const want = Math.atan2(-(aim.x - t.x), -(aim.z - t.z)); t.yaw ??= yaw; let df = (want - t.yaw) % (Math.PI * 2); if (df > Math.PI) df -= Math.PI * 2; if (df < -Math.PI) df += Math.PI * 2; t.yaw += df * damp(2, dt); yaw = t.yaw; }
          _m.makeRotationY(yaw); if (s.n[1] < 0) _m.multiply(_m2.makeRotationZ(Math.PI));
          _m.scale(_s.set(sc, sc, sc)).setPosition(t.x, t.y - s.n[1] * s.r * 0.5, t.z);
          this.turrets.push(_m, 0, t.flash * 0.8, (1 - t.hp) * 0.6, 1);
        } else if (s.kind === 'dome') {
          _m.makeRotationY(c.c.yaw).scale(_s.set(sc, sc, sc)).setPosition(t.x, t.y, t.z);
          this.domes.push(_m, 0, t.flash * 0.8, (1 - t.hp) * 0.6, 1);
        }
        if (t.obj && t.open) fx.sprite(t.x, t.y, t.z, s.r * (1.6 + 0.3 * Math.sin(this.time * 5)), 2.5, 0.5, 0.15, t.flash > 0 ? 0.8 : 0.35);
        else if (!t.open && s.kind === 'bridge' && w.st === ST.FIGHT && c.c.kind === 'destroyer') fx.sprite(t.x, t.y, t.z, 120, 0.1, 0.3, 1.0, 0.25 + 0.1 * Math.sin(this.time * 2));
        continue;
      }
      if (d > 6000) continue;
      const S = this.foes[t.k], sc = t.k === 3 ? 1.6 : t.k === 2 ? 1.5 : 1.4;
      orient(_m, t.x, t.y, t.z, t.dx, t.dy, t.dz, t.bank, sc);
      this.drawShip(S, _m, d, 0, t.flash, (1 - t.hp) * 0.7, 1, null, (t.id % 17) / 17);
      const ex = S.k.exhaust[0];
      for (const sx of [-1, 1]) { _a.set(ex[0] * sx, ex[1], ex[2] + 0.3).applyMatrix4(_m); fx.sprite(_a.x, _a.y, _a.z, 1.2 + ex[3] * 3, 3, 0.5, 0.3, 0.6, 7); }
      if (t.wind > 0) fx.sprite(t.x + t.dx * 4, t.y + t.dy * 4, t.z + t.dz * 4, 3 + t.wind * 14, 1, 6, 1.5, 0.8, 6);
      if (t.hp < 0.5 && d < 1200) fx.trail(t, t.x, t.y, t.z, 5, 2, 7, 1.0, 0.08, 0.3, 0.9, t.vx * 0.2, t.vy * 0.2, t.vz * 0.2);
    }
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const k = this.wrecks[i]; k.t += dt;
      k.x += k.dx * k.sp * dt; k.y += k.dy * k.sp * dt - k.t * 20 * dt; k.z += k.dz * k.sp * dt; k.bank += k.spin * dt; k.dy -= dt * 0.3;
      if (k.t > k.life) { fx.explode(k.x, k.y, k.z, 1.1, k.dx * k.sp, k.dy * k.sp, k.dz * k.sp); this.wrecks.splice(i, 1); this.onRumble?.(k); continue; }
      orient(_m, k.x, k.y, k.z, k.dx, k.dy, k.dz, k.bank, 1.4);
      this.drawShip(this.foes[k.k], _m, D(k.x, k.y, k.z), 0, 0.2, 0.9, 0, null, 0.5);
      fx.sprite(k.x, k.y, k.z, 7, 5, 1.6, 0.3, 0.8);
      fx.trail(k, k.x, k.y, k.z, 5, 3, 10, 1.4, 0.07, 0.4, 1);
    }

    // capital ships
    let deadMask = this.bakedDead;
    for (const c of this.caps) {
      if (w.dd & (1 << c.i) && c.deadT < 0 && !c.gone) c.gone = true;
      if (!(w.dd & (1 << c.i)) && (c.gone || c.deadT >= 0)) { this.resetStage(g); }
      if (c.gone) { c.b.mesh.visible = false; deadMask |= 1 << c.i; continue; }
      let burn = 0, glow = 1;
      if (c.deadT >= 0) {
        c.deadT += dt; burn = Math.min(0.8, c.deadT * 0.25); glow = Math.max(0, 1 - c.deadT) * (Math.sin(c.deadT * 40) > 0 ? 1 : 0.3);
        c.m.makeRotationY(c.c.yaw).multiply(_m2.makeRotationZ(c.deadT * 0.02)).multiply(_m2.makeRotationX(-c.deadT * 0.015)).setPosition(c.c.x, c.c.y - c.deadT * c.deadT * 2, c.c.z);
      } else if (c.c.side === 0) burn = (1 - w.al / 100) * 0.5;
      c.b.begin(); c.b.push(c.m, 0, 0, burn, glow); c.b.end();
      if (glow > 0) for (const e of c.k.engines) {
        _a.set(e[0], e[1], e[2] + e[3] * 0.2).applyMatrix4(c.m);
        fx.sprite(_a.x, _a.y, _a.z, e[3] * 2.4, 0.5, 1.0, 2.6, 0.7 * glow);
        _f.set(0, 0, 1).transformDirection(c.m);
        fx.plume(_a.x, _a.y, _a.z, _f.x, _f.y, _f.z, e[3] * 5, e[3] * 1.1, 0.25, 0.5, 1.4, e[0] * 0.01);
      }
      if (c.c.side === 0) for (const h of HULLS.cruiser.hp) if (h.k === 'turret') {
        _m.copy(c.m).multiply(_m2.makeTranslation(h.p[0], h.p[1] - 2, h.p[2])).scale(_s.set(1.2, 1.2, 1.2)); this.allyTurrets.push(_m);
      }
    }
    if (deadMask !== this.bakedDead) this.rebake(deadMask);

    // ambient broadsides from the allied cruiser
    this.ambT = (this.ambT || 0) - dt;
    if (this.ambT <= 0 && w.st === ST.FIGHT) {
      this.ambT = 0.25 + this.rand() * 0.5;
      const ally = this.caps.find(c => c.c.side === 0), foes = this.caps.filter(c => c.c.side === 1 && !c.gone);
      if (ally && foes.length) {
        const f = foes[Math.floor(this.rand() * foes.length)].c, h = HULLS.cruiser.hp[Math.floor(this.rand() * 6)];
        _a.set(h.p[0], h.p[1] + 8, h.p[2]).applyMatrix4(ally.m);
        _b.set(f.x + (this.rand() - .5) * 200, f.y + 20, f.z + (this.rand() - .5) * 300).sub(_a); const l = _b.length(); _b.divideScalar(l);
        (this.amb || (this.amb = [])).push({ x: _a.x, y: _a.y, z: _a.z, dx: _b.x, dy: _b.y, dz: _b.z, left: l });
      }
    }
    if (this.amb) for (let i = this.amb.length - 1; i >= 0; i--) {
      const b = this.amb[i], s = 900 * dt; b.x += b.dx * s; b.y += b.dy * s; b.z += b.dz * s; b.left -= s;
      if (b.left <= 0) { fx.flash(b.x, b.y, b.z, 40, 6, 1.5, 0.6, 0.3); this.amb.splice(i, 1); continue; }
      fx.bolt(b.x, b.y, b.z, b.dx, b.dy, b.dz, 70, 3, RED, 0.8);
    }

    // bolts and missiles
    for (const b of g.bolts) {
      const len = Math.min(b.heavy ? 80 : b.own ? 42 : 34, b.age * b.sp + 6);
      fx.bolt(b.x, b.y, b.z, b.dx, b.dy, b.dz, len, b.heavy ? 2.6 : b.side ? 0.9 : 0.7, b.side ? GREEN : RED, b.own || b.side ? 1 : 0.7);
    }
    for (const m of g.missiles) {
      if (m.age < 0) { fx.sprite(m.x, m.y, m.z, 10, 8, 2, 0.5, 1, 6, this.time * 3); continue; }
      const c = m.side ? [8, 2.5, 0.6] : [6, 2.2, 3.5], nk = Math.min(1, 0.25 + D(m.x, m.y, m.z) / 150);
      fx.sprite(m.x, m.y, m.z, 3.5, c[0], c[1], c[2], nk); if (m.side) fx.sprite(m.x, m.y, m.z, 10, c[0] * 0.3, c[1] * 0.3, c[2] * 0.3, 0.6, 6);
      fx.streak(m.x - m.dx * 10, m.y - m.dy * 10, m.z - m.dz * 10, m.dx, m.dy, m.dz, Math.min(20, m.age * 100 + 1), 0.8, c[0] * 0.5, c[1] * 0.5, c[2] * 0.5, nk);
      fx.trail(m, m.x, m.y, m.z, 6, 1.5, 5, g.S.air ? 1.4 : 0.6, g.S.air ? 0.7 : 0.4, g.S.air ? 0.22 : 0.14);
      if (m.own) fx.addLight(m.x, m.y, m.z, 4, 1.5, 2.5, 60);
    }

    // debris
    for (const q of fx.debris) {
      _q.setFromAxisAngle(q.ax, q.t * q.spin); const s = q.s * Math.min(1, (q.life - q.t) * 2);
      _m.compose(_a.set(q.x, q.y, q.z), _q, _s.set(s, s, s)); this.debris.push(_m, 0, 0, 0.7, 1);
      if (q.trail) fx.sprite(q.x, q.y, q.z, q.s * 1.8, 4, 1.2, 0.25, 0.7 * (1 - q.t / q.life));
    }

    // speed motes
    if (!this.cine || this.cineDust) {
      const vx = p.vel.x, vy = p.vel.y, vz = p.vel.z, sp = Math.hypot(vx, vy, vz) || 1, B = 400;
      const n = Math.floor(this.dust.length * Math.min(1, fx.density)), k = (g.S.air ? 0.10 : 0.22) * (0.5 + this.pw) * (p.alive ? 1 : 0);
      if (k > 0) for (let i = 0; i < n; i++) {
        const d = this.dust[i];
        const x = ((d.x - cp.x) % B + B * 1.5) % B - B / 2, y = ((d.y - cp.y) % B + B * 1.5) % B - B / 2, z = ((d.z - cp.z) % B + B * 1.5) % B - B / 2;
        const r = Math.hypot(x, y, z); if (r < 15) continue;
        fx.streak(cp.x + x, cp.y + y, cp.z + z, vx / sp, vy / sp, vz / sp, sp * 0.035, 0.06, 0.8, 0.9, 1, k * (1 - r / 200));
      }
    }

    for (const b of this.batches) b.end();
    fx.end(cam);

    const G = R.post.grade;
    this.hurtV = Math.max(0, this.hurtV - dt * 1.5); this.flashV = Math.max(0, this.flashV - dt * 1.2);
    const low = p.alive && p.hull < 30 && !this.cine ? 0.25 + 0.1 * Math.sin(this.time * 5) : 0;
    G.uFx.value.set(this.cine ? (this.cineBlur || 0) : (this.pw > 0.5 ? (this.pw - 0.5) * 0.08 : 0) * this.opts.motion, Math.max(low, this.hurtV * 0.6) * this.opts.flash * (this.cine ? 0 : 1), this.flashV * this.opts.flash, this.fade);
    R.render(p.alive ? _c.set(p.pos.x, p.pos.y, p.pos.z) : null, 11);
  }

  // world -> css pixels; returns false when behind
  project(x, y, z, out) {
    _a.set(x, y, z).applyMatrix4(this.R.cam.matrixWorldInverse);
    out.behind = _a.z > 0; out.depth = -_a.z;
    _b.set(x, y, z).project(this.R.cam);
    let nx = _b.x, ny = _b.y; if (out.behind) { nx = -nx; ny = -ny; }
    out.nx = nx; out.ny = ny;
    out.x = (nx * 0.5 + 0.5) * this.R.cssW; out.y = (-ny * 0.5 + 0.5) * this.R.cssH;
    return out;
  }
}
