// Turns simulation state into a rendered frame: camera, models, effects.
import { Renderer } from './gfx/renderer.js';
import { Objects } from './gfx/objects.js';
import { Fx, PUFF, GLOW, STREAK, RING, STAR, WISP, HAZE } from './gfx/fx.js';
import { heroJet } from './gfx/models.js';
import * as Fleet from './gfx/fleet.js';
import { LIVERIES } from './gfx/skins.js';
import { orient, lookBasis, norm, sub, m4 } from './gfx/math.js';
import { Course } from './course.js';
import { T } from './tuning.js';
import * as L from './rules.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const noise1 = x => Math.sin(x * 1.7) * 0.5 + Math.sin(x * 3.1 + 1.3) * 0.3 + Math.sin(x * 5.3 + 4.1) * 0.2;

// Hostile paint per stage: [main, camo, accent]
const HOSTILE = [
  [[0.11, 0.105, 0.10], [0.05, 0.05, 0.05], [0.75, 0.06, 0.03]],
  [[0.12, 0.11, 0.10], [0.05, 0.05, 0.05], [0.75, 0.06, 0.03]],
  [[0.10, 0.11, 0.12], [0.04, 0.045, 0.05], [0.75, 0.06, 0.03]],
  [[0.08, 0.08, 0.09], [0.04, 0.04, 0.045], [0.75, 0.08, 0.03]],
  [[0.16, 0.15, 0.15], [0.07, 0.065, 0.065], [0.70, 0.10, 0.03]],
];
const LOOK = {
  raider: { m: 'raider', s: 2.1 },
  dart: { m: 'dart', s: 2.1, tint: [0.8, 0.9, 1.1] },
  striker: { m: 'striker', s: 1.7, tint: [1.1, 0.95, 0.8] },
  hunter: { m: 'hunter', s: 1.9, tint: [0.7, 0.75, 0.85] },
  ace: { m: 'ace', s: 1.9, col: [[0.32, 0.03, 0.025], [0.03, 0.03, 0.035], [0.7, 0.55, 0.15]] },
  bomber: { m: 'bomber', s: 1.25, tint: [0.75, 0.75, 0.75] },
  cruiser: { m: 'cruiser', s: 0.8, col: [[0.16, 0.17, 0.18], [0.1, 0.1, 0.11], [0.5, 0.06, 0.03]] },
  turret: { m: 'bossTurret', s: 1.9 },
  core: { m: 'bossCore', s: 1.9 },
};
const SURFACE = { land: { m: 'samSite', s: 1.3 }, sea: { m: 'boat', s: 1.25 }, sky: { m: 'skyFort', s: 1.4 } };
const PICK = { ammo: [1, 0.6, 0.1], repair: [0.15, 1, 0.35], fuel: [0.2, 0.6, 1] };
export const SLOT_COL = ['#ffb347', '#5cc8ff', '#7dffa0', '#ff7ab8'];
const FORT = [[0.17, 0.165, 0.17], [0.09, 0.088, 0.09], [0.5, 0.08, 0.03]];

export class View {
  constructor(canvas, quality, opts = {}) {
    this.R = new Renderer(canvas, quality, opts);
    this.O = new Objects(this.R);
    this.fx = new Fx(this.R);
    this.R.drawShadow = w => this.O.drawShadow(w);
    this.R.drawOpaque = (w, f) => this.O.draw(w, f);
    this.R.drawFx = (w, f) => this.fx.draw(w, f);
    this.settings = { shake: 1, flash: 1, motion: 1, livery: 0 };
    const low = this.R.q.name === 'low' || this.R.q.name === 'min';
    this.O.add('hero', heroJet(low ? 0.6 : 1));
    this.O.add('mate', heroJet(low ? 0.35 : 0.5));
    this.builders = { ...Fleet };
    this.lod = low ? 0.4 : 0.6;
    this.pool = []; this.used = 0;
    this.courses = {};
    this.time = 0;
    this.cam = { x: 0, y: 0, z: 0, roll: 0, fov: T.fovDeg, init: false };
    this.trauma = 0; this.hurtFx = 0; this.flashFx = 0; this.kick = 0;
    this.override = null; // cinematic camera
    this.reset();
  }

  model(name) {
    if (!this.O.models[name]) {
      const big = ['fortress', 'cruiser', 'tanker', 'missileModel', 'supply', 'debris'].includes(name);
      this.O.add(name, name === 'debris2' ? Fleet.debris(5) : big ? this.builders[name]() : this.builders[name](this.lod));
    }
    return this.O.models[name];
  }
  warm(names) { for (const n of names) this.model(n); }

  async load(stage) {
    const w = await this.R.loadWorld(stage);
    this.courses[stage] ||= new Course(stage, (x, z) => w.terrain.heightAt(x, z));
    // keep at most two worlds resident
    for (const k of [...this.R.worlds.keys()]) if (k !== stage && this.R.worlds.size > 2 && k !== this.world?.i) this.R.dropWorld(k);
    return w;
  }
  ready(stage) { return this.R.worlds.has(stage) && !!this.courses[stage]; }
  use(stage) {
    this.world = this.R.worlds.get(stage);
    this.course = this.courses[stage];
    this.stage = stage;
    const e = this.world.env.exposure;
    this.gain = 1.5 / e * (this.world.env.fxBoost || 1);
    this.reset();
  }

  reset() {
    this.fx.clear();
    this.vis = new Map();
    this.wrecks = []; this.chunks = []; this.flares = []; this.bolts = [];
    this.props = new Map();
    this.motes = [];
    this.cam.init = false;
    this.boss = null;
    this.boltT = 2; this.bolt = 0;
    this.heroVis = {};
  }

  // ------------------------------------------------------------ mapping
  W(x, y, z, out) { return this.course.toWorld(this.s, x, y, z, this.lift, out || [0, 0, 0]); }
  rel(w) { return [w[0] - this.eye[0], w[1] - this.eye[1], w[2] - this.eye[2]]; }
  railYaw(z) { return Math.atan(this.course.slope(this.s + z)); }
  railPitch(z) { const d = this.s + z; return Math.atan((this.course.railY(d + 60) - this.course.railY(d - 60)) / 120); }
  // world velocity of something moving at formation velocity v
  WV(v, k = 1) { return [this.fwdV[0] * k + v[0], this.fwdV[1] * k + v[1], this.fwdV[2] * k - v[2]]; }
  project(x, y, z, out) {
    const w = this.W(x, y, z, TMP);
    TMP2[0] = w[0] - this.eye[0]; TMP2[1] = w[1] - this.eye[1]; TMP2[2] = w[2] - this.eye[2];
    return this.R.project(TMP2, out);
  }

  inst(model, wpos, b, s, col, o) {
    this.model(model);
    let i = this.pool[this.used];
    if (!i) i = this.pool[this.used] = { M: m4(), pos: [0, 0, 0] };
    this.used++;
    i.model = model; i.pos[0] = wpos[0] - this.eye[0]; i.pos[1] = wpos[1] - this.eye[1]; i.pos[2] = wpos[2] - this.eye[2];
    i.r = b.r; i.u = b.u; i.f = b.f; i.s = s;
    i.colA = col[0]; i.colB = col[1]; i.colC = col[2];
    i.sun = this.course.sky ? 1 : 0.15 + 0.85 * this.world.terrain.sunAt(wpos[0], wpos[1] + 4, wpos[2]);
    i.flash = 0; i.burn = 0.3; i.marks = false; i.plate = 0; i.dmg = 0; i.glow = 1; i.glowCol = null; i.angles = null; i.seed = 0;
    if (o) Object.assign(i, o);
    return this.O.push(i);
  }
  local(i, p) { // model point -> camera relative
    const s = i.s;
    return [i.pos[0] + (i.r[0] * p[0] + i.u[0] * p[1] - i.f[0] * p[2]) * s, i.pos[1] + (i.r[1] * p[0] + i.u[1] * p[1] - i.f[1] * p[2]) * s, i.pos[2] + (i.r[2] * p[0] + i.u[2] * p[1] - i.f[2] * p[2]) * s];
  }
  abs(r) { return [r[0] + this.eye[0], r[1] + this.eye[1], r[2] + this.eye[2]]; }

  // ------------------------------------------------------------ events
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  handle(g, ev) {
    const fx = this.fx, p = g.p;
    for (const e of ev) {
      if (this.calm && (e.type !== 'kill' || e.pos[2] < 250)) continue;
      switch (e.type) {
        case 'kill': {
          const en = e.e, w = this.W(...e.pos), v = this.vis.get(en.id);
          const near = clamp(1.4 - en.pos[2] / 600, 0.4, 1.4);
          if (en.K.ground) {
            const base = [w[0], en.anchor.h + 4, w[2]];
            if (en.surface === 'sky') { fx.bigExplosion(w, [0, 0, 0], 2, 3, 12); }
            else {
              fx.explosion(base, [0, 8, 0], en.kind === 'cruiser' ? 2.4 : 1.6, { carry: 0, ring: true });
              if (en.kind === 'cruiser') for (let i = 1; i < 6; i++) fx.after(i * 0.25, () => fx.explosion([base[0] + fx.rr(-8, 8), base[1] + 6, base[2] + fx.rr(-50, 50)], [0, 10, 0], 1.5, { carry: 0, small: true }));
              if (en.surface === 'sea') fx.splash(base, en.kind === 'cruiser' ? 2 : 1.2);
              else fx.splash(base, 1.2, [0.35, 0.25, 0.17]);
            }
            if (v?.look) this.wrecks.push({ ground: true, look: v.look, p: v.w.slice(), yaw: v.yaw, age: 0, life: 6, col: v.col, sea: en.surface !== 'land' });
            this.shake(en.K.heavy ? T.traumaPerBigKill : T.traumaPerKill * near);
          } else if (en.K.boss) {
            const vel = this.WV([0, 0, 0]);
            if (en.kind === 'core') {
              this.boss = { ...(this.boss || {}), dead: 0.001 };
              fx.bigExplosion(w, vel, 5, 8, 60);
              this.shake(1); this.flashFx = 0.8;
            } else { fx.bigExplosion(w, vel, 2.6, 4, 14); this.shake(0.6); this.flashFx = Math.max(this.flashFx, 0.25); }
            this.debris(w, vel, 10, 3);
          } else {
            const vel = this.WV(en.vel);
            if (en.kind === 'bomber') { fx.bigExplosion(w, vel, 2.6, 6, 22); this.debris(w, vel, 14, 2.5); this.shake(T.traumaPerBigKill * 1.3); this.flashFx = Math.max(this.flashFx, 0.2); }
            else {
              const big = en.kind === 'ace' ? 2.0 : 1.3;
              // Some victims spin away burning before they blow.
              if (v?.look && en.kind !== 'striker' && fx.rnd() < 0.3 && en.pos[2] > 150) {
                fx.explosion(w, vel, 0.7, { small: true });
                this.wrecks.push({ look: v.look, col: v.col, p: w, v: vel, yaw: v.yaw, pitch: 0, roll: v.roll, spin: fx.rr(4, 8) * (fx.rnd() < 0.5 ? -1 : 1), age: 0, life: fx.rr(0.9, 1.6), big });
              } else fx.explosion(w, vel, big);
              this.debris(w, vel, 4, 0.8);
              this.shake((en.K.heavy ? T.traumaPerBigKill : T.traumaPerKill) * near);
            }
          }
          break;
        }
        case 'hit': {
          if (fx.rnd() < 0.6) { const w = this.W(...e.pos), v = this.WV(e.e.vel || [0, 0, 0], e.e.K.ground ? 0 : 1); fx.sparks(w, v, 3, 1.6); const q = fx.spawn(GLOW, w, v, 0.08, 7, 9); q.c[1] = 0.7; q.c[2] = 0.4; q.a = 3; q.fin = 0; q.fout = 1; }
          break;
        }
        case 'impact': if (!e.e.dead) fx.explosion(this.W(...e.pos), this.WV(e.e.vel, e.e.K.ground ? 0 : 1), 0.6, { small: true, carry: e.e.K.ground ? 0 : 1 }); break;
        case 'pop': fx.pop(this.W(...e.pos), this.WV([0, 0, -40]), e.big ? 1.6 : 1); break;
        case 'flak': fx.flak(this.W(e.pos[0], e.pos[1], e.pos[2] + 6), this.WV([0, 0, -60])); this.shake(0.15); break;
        case 'launch': if (e.mine) this.shake(T.traumaPerLaunch); break;
        case 'hurt': this.shake(T.traumaPerHurt); this.hurtFx = 1; fx.sparks(this.W(p.x, p.y, p.z), this.WV([0, 0, 0]), 14, 0.8); break;
        case 'death': {
          const w = this.W(...e.pos), v = this.WV([0, 0, -20]);
          fx.bigExplosion(w, v, 1.5, 4, 6); this.debris(w, v, 12, 1.2); this.shake(1); this.flashFx = 0.5;
          break;
        }
        case 'roll': this.throwFlares([p.x, p.y, p.z], 6); break;
        case 'flare': this.throwFlares(e.e.pos, 12, e.e.vel); break;
        case 'boost': this.kick = 1; this.shake(0.15); break;
        case 'overdrive': this.flashFx = Math.max(this.flashFx, 0.3); this.kick = 1; break;
        case 'respawn': this.heroVis = {}; break;
        case 'flyby': if (e.d < 60) this.shake(0.2); break;
        case 'freeze': this.freeze = e.sec + 0.05; this.freezeLen = e.sec; break;
      }
    }
  }

  debris(w, v, n, s) {
    const fx = this.fx;
    for (let i = 0; i < fx.count(n); i++) {
      if (this.chunks.length > 60) this.chunks.shift();
      const d = fx.dir(), sp = fx.rr(15, 60);
      this.chunks.push({ p: w.slice(), v: [v[0] + d[0] * sp, v[1] + d[1] * sp, v[2] + d[2] * sp], r: [fx.rr(0, 6), fx.rr(0, 6), fx.rr(0, 6)], sp: fx.rr(3, 12), s: s * fx.rr(0.6, 1.6), age: 0, life: fx.rr(1.2, 2.4), m: i % 2 ? 'debris' : 'debris2' });
    }
  }

  throwFlares(pos, n, vel = null) {
    const fx = this.fx;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, k = (i >> 1) / (n / 2);
      fx.after(k * 0.35, () => {
        const d = k * 0.35, src = vel ? [pos[0] + vel[0] * d, pos[1] + vel[1] * d, pos[2] + vel[2] * d] : [this.g.p.x, this.g.p.y, this.g.p.z];
        const u = vel || [0, 0, 0];
        const w = this.W(src[0], src[1] - 1, src[2] - 4);
        const q = fx.flare(w, this.WV([u[0] + side * (30 + k * 50), u[1] + fx.rr(-12, 14), u[2] + (vel ? -30 : 12)]));
        q.owner = true;
        if (this.flares.length < 40 && this.scale2()) this.flares.push({ q, t: fx.trail({ life: 0.8, w0: 0.25, w1: 1.3, a: 0.3, col: [0.75, 0.75, 0.75], gap: 4 }) });
      });
    }
  }
  scale2() { return this.fx.scale > 0.5 || this.fx.rnd() < 0.5; }

  // ------------------------------------------------------------ frame
  // dt: simulated seconds elapsed this frame (0 when paused)
  frame(g, dt, aspect) {
    this.g = g;
    this.time += dt;
    const p = g.p, fx = this.fx, c = this.course;
    this.s = g.s;
    const t = g.t, outro = L.outroOf(g.n) / 1000, left = g.end + outro - t;

    // transitions: climb out into cloud, drop in from above
    let lift = 0, fade = 0, climb = 0;
    const fin = L.isFinal(g.n);
    if (!this.noTransit) {
      if (t > g.end && !(fin && g.over)) {
        const k = sstep(3.2, 0, left);
        lift = k * k * 500; climb = sstep(3.4, 1.5, left);
        fade = sstep(1.3, 0.15, left);
      }
      if (t < 3 && this.dropIn) {
        const k = 1 - sstep(0, 3, t);
        lift = k * k * 260; climb = -k * 0.6;
        fade = 1 - sstep(0, 1.1, t);
      }
    }
    this.lift = lift; this.climb = climb;
    const yaw0 = this.railYaw(0), pit0 = this.railPitch(0);
    const fb = orient(yaw0, pit0, 0).f;
    this.fwdV = [fb[0] * g.speed, fb[1] * g.speed, fb[2] * g.speed];
    // Effects from formation-relative combat hang in a medium that keeps
    // most of the formation's speed, so blasts stay readable.
    fx.air = [this.fwdV[0] * 0.72, this.fwdV[1] * 0.72, this.fwdV[2] * 0.72];

    this.updateCamera(g, dt, aspect);
    if (this.freeze > 0) { this.freeze -= dt; fx.update(this.freeze < this.freezeLen ? dt * 0.1 : dt); } else fx.update(dt);
    this.O.begin(); this.used = 0; fx.begin();
    const extra = [];

    this.drawScenery();
    if (p.alive) this.drawHero(g, dt, extra);
    if (!this.hideMates) for (const m of g.mates.values()) this.drawMate(g, m, dt);
    this.drawBoss(g, dt, extra);
    for (const e of g.enemies) if (!this.calm || e.pos[2] > 200) this.drawEnemy(g, e, dt);
    this.drawWrecks(dt);
    this.drawOrdnance(g, dt, extra);
    this.drawSupport(g);
    this.drawAir(g, dt);

    // forget trails of things that vanished
    for (const [k, v] of this.vis) if (v.seen !== this.R.frame) { this.release(v); this.vis.delete(k); }

    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    this.hurtFx = Math.max(0, this.hurtFx - dt * 2.2);
    this.flashFx = Math.max(0, this.flashFx - dt * 2.5);
    this.kick = Math.max(0, this.kick - dt * 1.5);

    const focus = this.rel(this.W(p.x, p.y, p.z));
    const { lamps, lampCol } = fx.gatherLights(this.eye, focus, this.gain * 2.2, extra);
    const vp = this.project(p.x * 0.5, p.y * 0.5, 600, [0, 0, 0]);
    const mo = this.settings.motion, fl = this.settings.flash;
    const low = p.alive && p.armor <= T.lowArmor && !g.over ? 0.25 + 0.1 * Math.sin(this.time * 5) : 0;
    const sp = (0.008 + p.burn * 0.03 + this.kick * 0.012) * mo * (this.override ? 0.4 : 1);
    const hz = this.world.sky.horizon, ex = this.world.env.exposure;
    const fadeCol = this.fadeCol || hz.map(v => clamp(0.25 + v * ex * 0.9, 0.3, 0.92));
    this.R.render(this.world, this.camera, {
      time: this.time, lamps, lampCol, fxGain: this.gain,
      speed: [clamp(vp[0], 0.2, 0.8), 1 - clamp(vp[1], 0.2, 0.8), sp, (p.burn * 0.0012 + this.hurtFx * 0.004) * mo],
      fx: [Math.min(1, this.hurtFx * 0.8 + low) * fl, this.flashFx * 0.5 * fl, Math.max(fade, this.fade || 0), g.over && !g.victory ? 0.6 : !p.alive ? 0.4 : 0],
      fadeCol, flash: this.boltLight, sunVis: this.sunVis ?? 1, exposure: this.exposure || 1,
    });
  }

  release(v) { if (v.trails) for (const t of v.trails) this.fx.endTrail(t); if (v.trail) this.fx.endTrail(v.trail); }
  V(key) { let v = this.vis.get(key); if (!v) this.vis.set(key, v = { t: 0 }); v.seen = this.R.frame; return v; }

  updateCamera(g, dt, aspect) {
    const p = g.p, C = this.cam, mo = this.settings.motion;
    // portrait: keep enough width in view
    const base = T.fovDeg * DEG;
    let fov = base;
    const minH = 56 * DEG;
    if (2 * Math.atan(Math.tan(fov / 2) * aspect) < minH) fov = Math.min(100 * DEG, 2 * Math.atan(Math.tan(minH / 2) / aspect));
    const narrow = clamp((1.5 - aspect) / 0.9, 0, 1);
    const fxk = T.camFollowX + (0.95 - T.camFollowX) * narrow;
    const tx = p.x * fxk, ty = p.y * T.camFollowY, tz = p.z;
    if (!C.init) { Object.assign(C, { x: tx, y: ty, z: tz, roll: 0, fov, init: true, px: 0 }); }
    const k = damp(T.camResp, dt);
    C.x += (tx - C.x) * k; C.y += (ty - C.y) * k; C.z += (tz - C.z) * damp(2.2, dt);
    // bank into the bends of the rail
    const curv = (this.course.slope(this.s + 500) - this.course.slope(this.s - 100)) / 600;
    const targetRoll = (clamp(curv * 500, -0.22, 0.22) * T.camPathRoll + p.roll * T.camRollFrac) * (0.3 + 0.7 * mo);
    C.roll += (targetRoll - C.roll) * damp(3.5, dt);
    const tf = fov + (T.fovBoostDeg * p.burn + this.kick * 3) * DEG * mo;
    C.fov += (tf - C.fov) * damp(T.fovResp, dt);

    const dist = T.camDistM + T.camBoostPullM * p.burn + narrow * 2;
    let eye = this.W(C.x, C.y + T.camHeightM, C.z - dist);
    let at = this.W(C.x * 1.25 + p.vx * 0.12, C.y + T.camHeightM * 0.55 + 4, C.z + 160);
    let roll = C.roll, f = C.fov, shiftX = 0, shiftY = 0;
    if (this.climb) at = this.W(C.x, C.y + 10 + this.climb * 60, C.z + 160);

    if (this.override) {
      const o = this.override(this, g);
      eye = o.eye; at = o.at; roll = o.roll || 0; f = (o.fov || 50) * DEG; shiftX = o.shiftX || 0; shiftY = o.shiftY || 0;
    }
    // never dip under the surface
    if (!this.course.sky) eye[1] = Math.max(eye[1], Math.max(0, this.world.terrain.heightAt(eye[0], eye[2])) + 4);

    let fwd = norm(sub(at, eye));
    const sh = this.trauma * this.trauma * this.settings.shake + p.burn * 0.03 * this.settings.shake;
    if (sh > 0.0001) {
      const tt = this.time * 22, a = sh * T.shakeMaxDeg * DEG, b = lookBasis(fwd);
      fwd = norm([0, 1, 2].map(i => fwd[i] + b.r[i] * noise1(tt) * a + b.u[i] * noise1(tt + 40) * a));
      eye = [0, 1, 2].map(i => eye[i] + (b.r[i] * noise1(tt + 80) + b.u[i] * noise1(tt + 120)) * sh * T.shakeMaxM);
      roll += noise1(tt + 160) * a;
    }
    const b0 = lookBasis(fwd);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    const up = [0, 1, 2].map(i => b0.u[i] * cr + b0.r[i] * sr);
    this.eye = eye;
    this.camera = { pos: eye, basis: lookBasis(fwd, up), fov: f, shiftX, shiftY };
    this.R.setCamera(this.camera);
    const sv = this.course.sky ? 1 : this.world.terrain.sunAt(eye[0], eye[1], eye[2]);
    this.sunVis = this.sunVis === undefined ? sv : this.sunVis + (sv - this.sunVis) * damp(6, dt || 0.016);
  }

  livery(i) { const l = LIVERIES[((i % LIVERIES.length) + LIVERIES.length) % LIVERIES.length]; return [l.a, l.b, l.c]; }

  engines(i, power, scale = 1, haze = false, tint, glowK = 1) {
    const m = i.m, fx = this.fx;
    if (!m.nozzles) return;
    const d = Math.hypot(i.pos[0], i.pos[1], i.pos[2]);
    m.nozzles.forEach((n, k) => {
      const r = this.local(i, n), rad = n[3] * i.s;
      const len = rad * (5 + power * 13) * scale;
      if (d < 700) fx.plume(r, i, rad, len, power, k * 0.37 + i.seed, tint);
      const gl = (0.5 + power * 1.6) * glowK;
      const back = [r[0] - i.f[0] * rad, r[1] - i.f[1] * rad, r[2] - i.f[2] * rad];
      fx.sprite(GLOW, back[0], back[1], back[2], rad * (2.2 + power * 2.5) * (d > 200 ? 2.4 : 1), 1, 0.45, 0.18, gl * (d > 200 ? 1.6 : 0.35));
      if (haze) {
        const h = len * 1.3;
        fx.sprite(HAZE, r[0] - i.f[0] * h, r[1] - i.f[1] * h, r[2] - i.f[2] * h, rad * 2.2, 0, 0, 0, 0.4 + power * 0.6, -i.f[0] * h, -i.f[1] * h, -i.f[2] * h, 0, k * 0.3);
      }
    });
  }

  tipTrails(v, i, k, o) {
    const tips = i.m.tips;
    if (!tips) return;
    if (!v.trails || v.trails[0].done || !this.fx.trails.includes(v.trails[0])) {
      if (k < 0.05) return;
      v.trails = tips.map(() => this.fx.trail({ life: 0.7, w0: 0.12, w1: 0.7, a: 0.4, gap: 8, col: [0.9, 0.9, 0.9], ...o }));
    }
    tips.forEach((tp, j) => this.fx.extend(v.trails[j], this.abs(this.local(i, tp)), k));
  }

  drawHero(g, dt, extra) {
    const p = g.p, fx = this.fx, v = this.V('hero');
    const w = this.W(p.x, p.y + Math.sin(this.time * 1.3) * 0.15, p.z);
    const yaw = this.railYaw(p.z) + p.yaw + p.x * 0.004;
    const pitch = this.railPitch(p.z) + p.pitch + 0.03 + this.climb * 0.35;
    const roll = p.roll + p.spin + Math.sin(this.time * 0.9) * 0.02 + this.cam.roll * 0.5;
    const b = orient(yaw, pitch, roll);
    const m = this.O.models.hero, rig = m.rig;
    const ang = this.angles ||= [];
    const pr = clamp(p.vy / T.climbMps, -1, 1), rr = clamp(p.vx / T.strafeMps, -1, 1) + (p.rollT >= 0 ? p.rollDir : 0);
    ang[rig.stabL] = -pr * 0.25 - rr * 0.15; ang[rig.stabR] = -pr * 0.25 + rr * 0.15;
    ang[rig.flapL] = -rr * 0.35; ang[rig.flapR] = rr * 0.35;
    ang[rig.rudL] = ang[rig.rudR] = rr * 0.3;
    const od = g.overdrive;
    const blink = p.invuln > 0 && p.rollT < 0 && g.phase === 'combat' ? (Math.sin(this.time * 30) > 0 ? 0.25 : 0) * this.settings.flash : 0;
    const i = this.inst('hero', w, b, 1, this.livery(this.settings.livery), {
      marks: true, burn: 0.25 + p.burn * 0.75, angles: ang, flash: blink + this.hurtFx * 0.5 * this.settings.flash,
      dmg: p.armor < 50 ? (1 - p.armor / 50) * 0.5 : 0, glowCol: od ? [0.3, 0.7, 1] : null, glow: od ? 3 : 1,
    });
    this.O.caster = i;
    this.hero = i;
    const power = 0.3 + p.burn * 0.7 + (od ? 0.3 : 0);
    this.engines(i, Math.min(1, power), 1, true, od ? [0.3, 0.6, 1] : null);
    const tail = this.local(i, [0, 0, 13]);
    const li = (0.4 + p.burn * 2.5) * this.gain;
    extra.push({ rel: tail, c: od ? [li * 0.3, li * 0.6, li] : [li, li * 0.45, li * 0.18], w: 5 });

    const gk = clamp(Math.abs(p.roll) * 1.1 - 0.25 + Math.abs(p.pitch) * 2 + (p.rollT >= 0 ? 1 : 0) + p.burn * 0.3, 0, 1);
    this.tipTrails(v, i, gk);

    // vapour cone on boost onset, and over the wings in hard turns
    if (this.kick > 0.05 && p.boosting) {
      const c = this.local(i, [0, 0, 3]);
      fx.sprite(RING, c[0], c[1], c[2], 9 + (1 - this.kick) * 10, 0.8, 0.85, 0.9, this.kick * 0.25 * this.settings.motion, 0, 0, 0, 0, 0.4);
    }
    v.t -= dt;
    if (dt > 0 && v.t <= 0) {
      v.t = 0.03;
      if (gk > 0.6 && this.scale2()) for (const s of [-1, 1]) {
        const q = fx.spawn(PUFF, this.abs(this.local(i, [s * 2.6, 0.7, 1.5])), this.WV([p.vx, p.vy, -20]), 0.12, 1.2, 2.2);
        q.c[0] = q.c[1] = q.c[2] = 0.9; q.a = 0.16 * gk; q.fin = 0.3;
      }
      if (p.armor < 50) fx.smoke(this.abs(this.local(i, [1.3, 0.3, 8])), this.WV([p.vx, p.vy, -30]), 0.9, 0.06, p.armor < 30 ? 0.9 : 0, 0.9, 0.45);
      // spray or dust when skimming
      if (p.agl < T.skimHeightM + 10 && !this.course.sky) {
        const fl = this.course.floor(p.x, this.s + p.z);
        const k = clamp(1.2 - p.agl / (T.skimHeightM + 10), 0.2, 1);
        for (const s of [-1, 1]) {
          const q = fx.spawn(PUFF, [w[0] + s * fx.rr(2, 8), Math.max(0, fl) + 1, w[2] + 10], [s * fx.rr(8, 20) + this.fwdV[0] * 0.5, fx.rr(4, 12), this.fwdV[2] * 0.5], fx.rr(0.8, 1.4), 3, 10);
          const col = fl > 0 ? [0.45, 0.33, 0.22] : [0.85, 0.9, 0.95];
          q.c[0] = col[0]; q.c[1] = col[1]; q.c[2] = col[2]; q.a = 0.22 * k; q.drag = 1; q.carry = 0.3; q.fin = 0.15;
        }
      }
    }
    if (p.firing) {
      const gp = this.local(i, [((g.stats.shots % 2) ? 1 : -1) * 1.2, 0.3, -6]);
      const fl = 0.6 + fx.rnd() * 0.8;
      fx.sprite(STAR, gp[0], gp[1], gp[2], 2.6 * fl, 1, 0.7, 0.35, 3, 0, 0, 0, 0, 0, 0, fx.rnd() * 3);
      extra.push({ rel: gp, c: [2 * fl * this.gain, 1.3 * fl * this.gain, 0.6 * fl * this.gain], w: 4 });
    }
  }

  drawMate(g, m, dt) {
    if (m.down) return;
    const v = this.V('m' + m.seat);
    const w = this.W(m.x, m.y, m.z);
    if (!m.bot && m.rolling && !(v.spinT > 0) && !v.wasRoll) v.spinT = 0.6;
    v.wasRoll = m.rolling;
    let spin = m.spin || 0;
    if (v.spinT > 0) { v.spinT -= dt; spin = (1 - Math.max(0, v.spinT) / 0.6) * Math.PI * 2; }
    v.burn = (v.burn || 0) + ((m.boost ? 1 : 0) - (v.burn || 0)) * damp(4, dt);
    const b = orient(this.railYaw(m.z), this.railPitch(m.z) + 0.03 + this.climb * 0.35, m.roll + spin + this.cam.roll * 0.5);
    const me = g.me?.c ?? 0;
    const i = this.inst('mate', w, b, 1, this.livery(this.settings.livery + ((m.c - me + 4) % 4 || 1)), { marks: true, burn: 0.3 + v.burn * 0.7, seed: m.c * 0.21 });
    this.engines(i, 0.3 + v.burn * 0.7);
    this.tipTrails(v, i, clamp(Math.abs(m.roll) - 0.2 + (spin ? 1 : 0), 0, 0.8));
  }

  lookOf(e) {
    const base = e.kind === 'battery' ? SURFACE[e.surface] : LOOK[e.kind];
    let col = base.col || (e.K.boss ? FORT : HOSTILE[this.stage]);
    if (base.tint) col = [col[0].map((c, i) => c * base.tint[i]), col[1], col[2]];
    if (e.kind === 'battery' && e.surface === 'sea') col = LOOK.cruiser.col;
    return { m: base.m, s: base.s, col };
  }

  drawEnemy(g, e, dt) {
    if (e.dead || e.gone) return;
    const fx = this.fx, v = this.V(e.id);
    v.look ||= this.lookOf(e); v.col = v.look.col;
    const look = v.look;
    let w = this.W(e.pos[0], e.pos[1], e.pos[2]);
    let yaw, pitch = 0, roll = 0;
    if (e.anchor) {
      w = [w[0], e.anchor.h - (e.surface === 'land' ? 1 : 0), w[2]];
      yaw = this.railYaw(e.pos[2]) + (e.surface === 'sea' ? Math.PI + (e.def.x > 0 ? 0.35 : -0.35) : e.def.ph);
      if (e.surface === 'sky') { w[1] += Math.sin(this.time + e.id) * 2; yaw = this.time * 0.3 + e.id; }
    } else if (e.K.boss) {
      if (!this.bossB) return;
      w = this.bossPoint(e.def); yaw = this.bossYaw; roll = this.bossRoll; pitch = this.bossPitch;
    } else {
      // heading from actual air velocity
      const vz = g.speed + e.vel[2];
      const hv = e.kind === 'striker' ? -250 : Math.max(vz, 120);
      yaw = this.railYaw(e.pos[2]) + Math.atan2(e.vel[0], hv);
      pitch = this.railPitch(e.pos[2]) + clamp(Math.atan2(e.vel[1], Math.abs(hv)), -0.6, 0.6);
      roll = e.kind === 'bomber' ? e.bank * 0.5 : clamp(e.bank * (e.kind === 'striker' ? -1.5 : 2.4), -1.35, 1.35) + Math.sin(g.t * 0.8 + e.def.ph) * 0.25;
      if (e.kind === 'ace') roll += Math.sin(g.t * 1.05 + e.def.ph) * 0.5;
      if (e.flare) { v.fr = (v.fr || 0) + dt * 7; roll += v.fr; } else if (v.fr) { v.fr = v.fr % 6.283; v.fr = Math.max(0, v.fr - dt * 8); roll += v.fr; }
    }
    v.w = w; v.yaw = yaw; v.roll = roll;
    const b = orient(yaw, pitch, roll);
    const hurt = 1 - e.hp / e.max;
    const o = { flash: (e.flash / T.hitFlashSec) * 0.8 * this.settings.flash, burn: 0.6, seed: (e.id % 7) * 0.13, dmg: e.K.heavy ? hurt * 0.5 : 0, glowCol: [1, 0.25, 0.1] };
    if (e.kind === 'core') { o.glowCol = e.shield ? [0.15, 0.3, 1] : [1, 0.4, 0.1]; o.glow = e.shield ? 0.12 : 1.6 + Math.sin(this.time * 8) * 0.5; }
    if (e.kind === 'battery' || e.kind === 'cruiser') o.plate = 0.05;
    // Oversized hostiles shrink back toward life size as they sweep past the camera.
    let sc = look.s;
    if (!e.anchor && !e.K.boss && sc > 1) {
      const dc = Math.hypot(w[0] - this.eye[0], w[1] - this.eye[1], w[2] - this.eye[2]);
      sc = 1 + (sc - 1) * sstep(40, 160, dc);
    }
    const i = this.inst(look.m, w, b, sc, look.col, o);
    const r = i.pos;
    if (!e.K.ground && !e.K.boss) {
      this.engines(i, e.kind === 'bomber' ? 0.3 : 0.5, 0.8, false, null, 0.45);
      if (e.kind !== 'bomber' && e.pos[2] < 700) this.tipTrails(v, i, clamp(Math.abs(e.bank) * 1.5 - 0.2, 0, 0.7), { w0: 0.3, w1: 1.4, life: 0.6, a: 0.22, gap: 14 });
    }
    if (e.kind === 'core' && !e.shield) fx.sprite(GLOW, r[0], r[1], r[2] + 8, 45, 1, 0.45, 0.12, 0.8 + Math.sin(this.time * 8) * 0.3);
    // damage smoke
    v.t -= dt;
    if (e.K.heavy && hurt > 0.3 && v.t <= 0 && dt > 0) {
      v.t = 0.06;
      const q = fx.smoke(w, e.anchor ? [0, 10, 0] : this.WV(e.vel, 0.95), e.r * 0.25, 0.06, hurt > 0.6 ? 1 : 0.3, 1.4, 0.5);
      if (e.anchor) q.carry = 0;
    }
    if (e.surface === 'sea' && dt > 0) { // wake
      if (!v.trail) v.trail = fx.trail({ life: 5, w0: 5 * look.s * (e.kind === 'cruiser' ? 2 : 1), w1: 16, a: 0.5, gap: 10, carry: 0, col: [0.9, 0.9, 0.9] });
      const back = this.abs(this.local(i, [0, 0.5, i.m.max[2] * 0.8]));
      fx.extend(v.trail, [back[0], 0.8, back[2]]);
      for (const pt of v.trail.pts) { pt.p[0] -= b.f[0] * 25 * dt; pt.p[2] -= b.f[2] * 25 * dt; }
    }
    // telegraph
    if (e.wind > 0) {
      const k = 1 - e.wind / e.windMax, pulse = 0.6 + 0.4 * Math.sin(this.time * 40);
      const col = e.attack === 'gun' ? [1, 0.25, 0.1] : e.attack === 'missile' ? [1, 0.5, 0.1] : [1, 0.2, 0.6];
      const s = Math.max(e.r * 1.6, e.pos[2] * 0.035) * (0.6 + k);
      fx.sprite(STAR, r[0], r[1], r[2], s, col[0], col[1], col[2], (2 + 4 * k) * pulse, 0, 0, 0, 0, 0, 0, this.time * 3);
    }
  }

  bossPoint(d) {
    const b = this.bossFlat, c = this.bossW; // part offsets already include the fixed pitch
    // def offsets: x right, y up, z ahead (model forward is -z)
    return [0, 1, 2].map(j => c[j] + b.r[j] * d.x + b.u[j] * d.y + b.f[j] * d.z);
  }

  drawBoss(g, dt, extra) {
    this.bossB = null;
    if (!L.isFinal(g.n) || g.t < L.R.bossAtMs / 1000) { this.boss = null; return; }
    const fx = this.fx;
    const B = this.boss ||= { dead: 0, t: 0, ex: 0 };
    if (g.w.won && !B.dead) B.dead = 0.001;
    const bp = L.bossPos(B.dead ? g.end : g.t);
    if (!g.w.won && g.t > g.end) { const k = g.t - g.end; bp[1] += k * k * 12; bp[2] += k * k * 30; }
    let fall = 0;
    if (B.dead) { B.dead += dt; fall = B.dead; if (fall > 9) return; }
    this.bossW = this.W(bp[0] + fall * 6, bp[1] - fall * fall * 3.2, bp[2] + fall * 10);
    this.bossYaw = this.railYaw(bp[2]) + Math.cos((g.t - 16) * 0.21) * 0.06;
    this.bossRoll = Math.cos((g.t - 16) * 0.21) * -0.05 + fall * 0.05;
    this.bossPitch = L.BOSS_PITCH - fall * 0.06; // nose up, baring the underside
    this.bossB = orient(this.bossYaw, this.bossPitch, this.bossRoll); this.bossFlat = orient(this.bossYaw, this.bossPitch - L.BOSS_PITCH, this.bossRoll);
    const i = this.inst('fortress', this.bossW, this.bossB, L.BOSS_SCALE, FORT, { burn: B.dead ? 0.1 : 0.7, dmg: g.w.boss * 0.06 + (B.dead ? 0.5 : 0), glowCol: [1, 0.3, 0.08], glow: B.dead ? Math.max(0, 1 - fall) : 1 });
    if (!B.dead) this.engines(i, 0.3, 0.45, false, null, 0.12);
    // burning hardpoints
    B.t -= dt;
    const tick = B.t <= 0 && dt > 0;
    if (tick) B.t = 0.07;
    for (const d of g.list) {
      if (d.kind !== 'turret') continue;
      const r = L.find(g.w, d.id);
      if (r && r[1] <= 0 && tick) {
        const w = this.bossPoint(d);
        const q = fx.smoke(w, this.WV([fx.rr(-8, 8), fx.rr(0, 10), -60]), 9, 0.05, 1.3, 1.8, 0.6); q.cool = 1.6;
      }
    }
    if (B.dead && dt > 0) {
      B.ex -= dt;
      if (B.ex <= 0 && fall < 7) {
        B.ex = 0.16;
        const w = this.bossPoint({ x: fx.rr(-180, 180), y: fx.rr(-10, 20), z: fx.rr(-50, 80) });
        fx.explosion(w, this.WV([0, -10, 0]), fx.rr(2, 3.5));
        this.shake(0.25);
      }
    }
    if (!B.dead) extra.push({ rel: this.rel(this.bossPoint({ x: 0, y: -70, z: -90 })), c: [8 * this.gain, 3.5 * this.gain, 2 * this.gain], w: 2 });
  }

  drawWrecks(dt) {
    const fx = this.fx;
    for (const k of this.wrecks) {
      k.age += dt;
      if (k.ground) {
        if (k.sea) k.p[1] -= dt * (k.look.m === 'skyFort' ? 30 : 2.5);
        if (k.look.m !== 'skyFort') this.inst(k.look.m, k.p, orient(k.yaw, k.sea ? k.age * 0.03 : 0, k.sea ? k.age * 0.06 : 0), k.look.s, k.col, { dmg: 1, glow: 0, plate: 0.05 });
        k.t = (k.t || 0) - dt;
        if (k.t <= 0 && dt > 0) { k.t = 0.12; const q = fx.smoke([k.p[0], k.p[1] + 8, k.p[2]], [fx.rr(-3, 3), 16, fx.rr(-3, 3)], 5, 0.05, 1.1, 2.2, 0.45); q.carry = 0; q.cool = 2; }
        continue;
      }
      k.v[1] -= 40 * dt; k.pitch -= dt * 0.4; k.roll += k.spin * dt;
      for (let j = 0; j < 3; j++) k.p[j] += k.v[j] * dt;
      this.inst(k.look.m, k.p, orient(k.yaw, k.pitch, k.roll), k.look.s, k.col, { dmg: 0.8, burn: 0 });
      k.t = (k.t || 0) - dt;
      if (k.t <= 0 && dt > 0) { k.t = 0.025; fx.smoke(k.p, k.v.map(c => c * 0.8), 3, 0.05, 1.3, 1.3, 0.6); }
      if (k.age >= k.life) fx.explosion(k.p, k.v, k.big);
    }
    this.wrecks = this.wrecks.filter(k => k.age < k.life);
    for (const c of this.chunks) {
      c.age += dt; c.v[1] -= 25 * dt;
      const dr = Math.exp(-0.8 * dt);
      for (let j = 0; j < 3; j++) { c.v[j] = fx.air[j] + (c.v[j] - fx.air[j]) * dr; c.p[j] += c.v[j] * dt; c.r[j] += c.sp * dt * (j + 1) * 0.5; }
      this.inst(c.m, c.p, orient(c.r[0], c.r[1], c.r[2]), c.s * Math.min(1, (c.life - c.age) * 3), HOSTILE[this.stage], { dmg: 0.7 });
    }
    this.chunks = this.chunks.filter(c => c.age < c.life);
    for (const f of this.flares) {
      if (f.q.age >= f.q.life || !f.q.owner) { fx.endTrail(f.t); f.done = true; } else fx.extend(f.t, f.q.p);
    }
    this.flares = this.flares.filter(f => !f.done);
  }

  drawOrdnance(g, dt, extra) {
    const fx = this.fx, p = g.p;
    const dirW = (pos, vel) => { const a = this.W(pos[0], pos[1], pos[2]), b = this.W(pos[0] + vel[0] * 0.02, pos[1] + vel[1] * 0.02, pos[2] + vel[2] * 0.02); return [a, norm(sub(b, a))]; };
    for (const s of g.shots) {
      const [w, d] = dirW(s.pos, s.vel), r = this.rel(w), l = 16;
      if (s.mine) fx.sprite(STREAK, r[0], r[1], r[2], 0.55, 1, 0.62, 0.25, 7, d[0] * l, d[1] * l, d[2] * l);
      else fx.sprite(STREAK, r[0], r[1], r[2], 0.45, 0.5, 0.8, 1, 4, d[0] * l, d[1] * l, d[2] * l);
    }
    let lit = 0;
    for (const m of g.missiles) {
      const v = this.V(m), [w, d] = dirW(m.pos, m.vel);
      if (!v.trail) v.trail = fx.trail({ life: m.owner ? 0.9 : 1.5, w0: 0.35, w1: 3.6, a: m.owner ? 0.25 : 0.42, gap: 9, col: [0.82, 0.82, 0.82], max: 70 });
      const tail = [w[0] - d[0] * 3, w[1] - d[1] * 3, w[2] - d[2] * 3];
      if (dt > 0) fx.extend(v.trail, tail);
      const r = this.rel(tail);
      if (m.pos[2] - p.z < 250) this.inst('missileModel', w, lookBasis(d), 1.5, HOSTILE[0]);
      const fl = 0.8 + fx.rnd() * 0.4, od = g.overdrive && !m.owner;
      const gs = (2.2 + Math.min(4, m.pos[2] * 0.012)) * fl;
      fx.sprite(GLOW, r[0], r[1], r[2], gs, od ? 0.4 : 1, od ? 0.7 : 0.55, od ? 1 : 0.25, 2.2);
      fx.sprite(STREAK, r[0] - d[0] * 3, r[1] - d[1] * 3, r[2] - d[2] * 3, 0.5, 1, 0.65, 0.35, 3, d[0] * 4, d[1] * 4, d[2] * 4);
      if (!m.owner && lit++ < 1) extra.push({ rel: r, c: [3 * this.gain, 1.6 * this.gain, 0.6 * this.gain], w: 3 });
    }
    for (const m of g.threats) {
      if (this.calm) break;
      if (m.kind === 'bolt') {
        const [w, d] = dirW(m.pos, m.vel), r = this.rel(w);
        fx.sprite(STREAK, r[0], r[1], r[2], 1.1, 1, 0.12, 0.06, 9, d[0] * 14, d[1] * 14, d[2] * 14);
        fx.sprite(GLOW, r[0], r[1], r[2], 4.5, 1, 0.15, 0.08, 2.5);
      } else if (m.kind === 'missile' && m.age >= 0) {
        const v = this.V(m), [w, d] = dirW(m.pos, m.vel);
        if (!v.trail) v.trail = fx.trail({ life: 1.1, w0: 0.6, w1: 3, a: 0.4, gap: 8, col: [0.6, 0.58, 0.56], max: 70 });
        if (dt > 0) fx.extend(v.trail, w);
        const r = this.rel(w);
        this.inst('missileModel', w, lookBasis(d), 2.2, HOSTILE[0]);
        const pulse = 0.75 + 0.25 * Math.sin(this.time * 25);
        if (m.isCover) fx.sprite(GLOW, r[0], r[1], r[2], 12, 1, 0.3, 0.8, 4 * pulse);
        else fx.sprite(GLOW, r[0], r[1], r[2], m.homing ? 10 : 6, 1, m.homing ? 0.2 : 0.5, 0.1, (m.homing ? 5 : 2) * pulse);
      } else if (m.kind === 'flak') {
        // incoming shell streaking toward the marked point
        const k = 1 - m.fuse / m.max;
        const a = this.W(...m.from), b = this.W(m.pos[0], m.pos[1], m.pos[2] + 6);
        const q = this.rel([0, 1, 2].map(j => a[j] + (b[j] - a[j]) * k + (j === 1 ? Math.sin(k * Math.PI) * 40 : 0)));
        fx.sprite(GLOW, q[0], q[1], q[2], 5, 1, 0.3, 0.5, 4);
      }
    }
    for (const k of g.pickups) {
      if (this.calm) break;
      const w = this.W(...k.pos), col = PICK[k.kind];
      const i = this.inst('supply', w, orient(this.railYaw(k.pos[2]), 0.3, this.time * 3), 2, [[0.5, 0.5, 0.5], [0.3, 0.3, 0.3], col.map(c => c * 0.6)], { glowCol: col, glow: 2 });
      fx.sprite(GLOW, i.pos[0], i.pos[1], i.pos[2], 11, col[0], col[1], col[2], 1.2);
      fx.sprite(RING, i.pos[0], i.pos[1], i.pos[2], 9 + Math.sin(this.time * 6), col[0], col[1], col[2], 1.5);
    }
  }

  // Tanker between stages.
  drawSupport(g) {
    const t = g.t;
    if (t > g.end && !L.isFinal(g.n)) {
      const a = t - g.end, out = L.outroOf(g.n) / 1000;
      const k = sstep(0, 3.5, a), leave = sstep(out - 4, out, a);
      const x = 70 - k * 40 + leave * 120, y = 90 - k * 55 + leave * 60, z = 420 - k * 300 + leave * 500;
      const w = this.W(x, y, z);
      this.inst('tanker', w, orient(this.railYaw(z) + leave * 0.3, this.railPitch(z) + 0.03, -0.15 * (1 - k) + leave * 0.5), 1.2, this.livery(0), { burn: 0.1, glowCol: [1, 0.7, 0.2] });
    }
  }

  // ------------------------------------------------------------ scenery props
  propsAt(ci) {
    let list = this.props.get(ci);
    if (list) return list;
    list = [];
    const r = L.rng(L.hash(ci, this.stage, 9)), c = this.course, CH = 700;
    const s = (ci + 0.2 + r() * 0.6) * CH, side = r() < 0.5 ? -1 : 1;
    const yaw = Math.atan(c.slope(s));
    const put = (m, x, y, sc, col, ry = r() * 6.28, ss = s) => list.push({ m, p: [c.railX(ss) + x, y, -ss], s: sc, col, b: orient(ry, 0, 0) });
    const grey = [[0.2, 0.2, 0.2], [0.12, 0.12, 0.12], [0.5, 0.1, 0.05]];
    const roll = r();
    switch (this.stage) {
      case 0:
        if (roll < 0.3) put('boat', side * (150 + r() * 60), 0, 1.3, [[0.5, 0.5, 0.48], [0.2, 0.25, 0.3], [0.1, 0.3, 0.5]], yaw + (r() - 0.5));
        else if (roll < 0.5) { for (let x = 250; x < 700; x += 40) { const h = c.floor(side * x, s); if (h > 15 && h < 200) { put('radarPost', side * (x + 30), c.floor(side * (x + 30), s), 1, grey); break; } } }
        break;
      case 1:
        if (roll < 0.5) for (let k = 0; k < 3; k++) { const ss = s + k * 220, x = side * 120; const h = c.floor(x, ss); if (h < 80) put('pylon', x, h, 1.1, grey, Math.atan(c.slope(ss)), ss); }
        break;
      case 2:
        if (roll < 0.3) put('cruiser', side * 190, 0, 0.7, [[0.2, 0.22, 0.24], [0.12, 0.13, 0.14], [0.6, 0.6, 0.6]], yaw + 0.2 * side);
        break;
      case 4:
        if (roll < 0.45) for (let x = 300; x < 900; x += 50) { const h = c.floor(side * x, s); if (h > 10 && h < 250) { put(r() < 0.5 ? 'radarPost' : 'pylon', side * (x + 20), h, 1.6, grey); break; } }
        break;
    }
    this.props.set(ci, list);
    if (this.props.size > 40) this.props.delete(this.props.keys().next().value);
    return list;
  }
  drawScenery() {
    if (this.course.sky) return;
    const c0 = Math.floor((this.s - 300) / 700);
    for (let i = c0; i < c0 + 9; i++) for (const q of this.propsAt(i)) this.inst(q.m, q.p, q.b, q.s, q.col, { glowCol: [1, 0.5, 0.2] });
  }

  // Lightning leaps from the flank of a thunderhead down into the cloud sea.
  strike() {
    const fx = this.fx, topAt = this.world.clouds?.topAt;
    if (!topAt) return;
    let best = null, bh = 0;
    for (let i = 0; i < 40; i++) {
      const side = fx.rnd() < 0.5 ? -1 : 1, z = fx.rr(3500, 9000), q = this.W(side * z * fx.rr(0.2, 0.6), 0, z), h = topAt(q[0], q[2]);
      if (h > bh) { bh = h; best = q; }
    }
    const sea = topAt(this.eye[0], this.eye[2]);
    const dist = Math.hypot(best[0] - this.eye[0], best[2] - this.eye[2]);
    const dx = (this.eye[0] - best[0]) / dist, dz = (this.eye[2] - best[2]) / dist;
    const at = [best[0] + dx * 500, Math.max(sea + 200, bh - 900), best[2] + dz * 500];
    const b = { at, dist, age: 0, pts: null };
    if (bh > sea + 1200) {
      // walk out of the tower toward the viewer until clear of it
      let o = 0; while (o < 3000 && topAt(best[0] + dx * o, best[2] + dz * o) > bh - 1100) o += 100;
      const top = [best[0] + dx * o, bh - 1000, best[2] + dz * o], n = 18, drop = (top[1] - sea + 300) / n;
      b.pts = [top];
      for (let i = 1; i <= n; i++) { const l = b.pts[i - 1]; b.pts.push([l[0] + dx * 40 + fx.rr(-90, 90), l[1] - drop, l[2] + dz * 40 + fx.rr(-90, 90)]); }
      b.br = [b.pts[6]];
      const s = fx.rnd() < 0.5 ? -1 : 1;
      for (let i = 1; i < 8; i++) { const l = b.br[i - 1]; b.br.push([l[0] - dz * s * fx.rr(30, 140), l[1] - drop * 0.8, l[2] + dx * s * fx.rr(30, 140)]); }
    }
    this.bolts = [b];
    this.onThunder?.(dist);
  }

  // Speed motes, weather and lightning.
  drawAir(g, dt) {
    const fx = this.fx, p = g.p, mo = this.settings.motion;
    const n = Math.round(46 * Math.max(0.5, fx.scale) * (0.4 + 0.6 * mo));
    const storm = this.stage === 3, ash = this.stage === 4;
    while (this.motes.length < n) this.motes.push({ x: fx.rr(-70, 70), y: fx.rr(-35, 40), z: fx.rr(0, 400), k: fx.rnd() });
    const adv = g.speed * (1 + p.burn * 0.8) * dt;
    const len = (4 + p.burn * 16) * (0.5 + mo * 0.5);
    for (const m of this.motes) {
      m.z -= adv;
      if (m.z < -20) { m.z += 420; m.x = fx.rr(-70, 70); m.y = fx.rr(-35, 40); }
      if (Math.abs(m.x - this.cam.x) < 8 && Math.abs(m.y - this.cam.y) < 6) continue;
      const w = this.W(m.x, m.y, m.z, TMP), r = [w[0] - this.eye[0], w[1] - this.eye[1], w[2] - this.eye[2]];
      const a = clamp(1 - m.z / 400, 0, 1) * clamp(m.z / 30, 0, 1);
      const ax = this.fwdV[0] / g.speed * len, ay = this.fwdV[1] / g.speed * len, az = this.fwdV[2] / g.speed * len;
      if (ash && m.k < 0.5) fx.sprite(STREAK, r[0], r[1] + Math.sin(m.k * 50 + this.time) * 3, r[2], 0.12, 1, 0.4, 0.1, 3 * a, ax * 0.4, ay * 0.4, az * 0.4);
      else fx.sprite(WISP, r[0], r[1], r[2], storm ? 0.06 : 0.05, 1, 1, 1, a * ((storm ? 0.22 : 0.07) + p.burn * 0.22) * mo, ax, ay - (storm ? 1.5 : 0), az);
    }
    // cloud wisps rushing past in the storm
    if (storm && dt > 0) {
      this.wispT = (this.wispT || 0) - dt;
      if (this.wispT <= 0) {
        this.wispT = 0.12 / Math.max(0.4, fx.scale);
        const side = fx.rnd() < 0.5 ? -1 : 1;
        const q = fx.spawn(PUFF, this.W(side * fx.rr(60, 260), fx.rr(-110, 30), 900), [0, 0, 0], 3.4, fx.rr(30, 60), fx.rr(60, 90));
        q.c[0] = q.c[1] = q.c[2] = 0.8; q.a = 0.22; q.carry = 0; q.fin = 0.3; q.fout = 0.3;
      }
    }
    // lightning
    this.boltLight = null;
    if (storm) {
      this.boltT -= dt;
      if (this.boltT <= 0 && dt > 0) {
        this.boltT = fx.rr(2.5, 6);
        this.strike();
      }
      for (const b of this.bolts) {
        b.age += dt;
        const k = Math.max(0, 1 - b.age / 0.6) * (0.55 + 0.45 * Math.sin(b.age * 60)) * (0.25 + 0.75 * this.settings.flash);
        this.boltLight = [b.at[0], b.at[1], b.at[2], k * 5];
        if (k > 0.05 && b.pts) {
          const w = b.dist * 0.004;
          fx.ribbon(b.pts.map(q => this.rel(q)), w * 4, [0.4, 0.5, 1], k * 1.2);
          fx.ribbon(b.pts.map(q => this.rel(q)), w, [0.7, 0.8, 1], k * 14);
          fx.ribbon(b.br.map(q => this.rel(q)), w * 0.6, [0.6, 0.7, 1], k * 9);
        }
      }
      this.bolts = this.bolts.filter(b => b.age < 0.6);
    }
  }
}
const TMP = [0, 0, 0], TMP2 = [0, 0, 0];
