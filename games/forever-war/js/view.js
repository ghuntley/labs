// Presents a ground Sim: actors, effects and the camera.
import * as THREE from './gfx/three.js';
import { T } from './tuning.js';
import { FOES } from './defs.js';
import { clamp, damp, dampAngle, lerp, smooth, wrap, fitFov } from './util.js';
import { loadBody, touchBody, Figure, Beast } from './gfx/actors.js';
import { loadProps, makeProp, propInfo } from './gfx/props.js';
import { buildScene } from './gfx/scene.js';
import { ENVS } from './gfx/envs.js';
import { FX } from './gfx/fx.js';
import { G } from './gfx/materials.js';
import { nextScene, trimTextures } from './gfx/assets.js';

const GUNS = new Set(['rifle', 'pistol', 'tgun', 'launcher', 'rocket', 'spear', 'harpoon']);
const slotFor = p => (GUNS.has(p) ? 'gun' : p === 'bow' ? 'bow' : p === 'shield' || p === 'tshield' ? 'shield' : 'hand');
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V();

export function equip(f, prop, off) {
  if (!f.hold) return;
  for (const k of Object.keys(f.held)) if (k !== 'load') f.hold(k, null);
  f.armed = false; f.blade = false;
  if (prop) { f.hold(slotFor(prop), makeProp(prop, { shadow: false })); f.armed = GUNS.has(prop); f.blade = slotFor(prop) === 'hand'; }
  if (off) f.hold('shield', makeProp(off, { shadow: false }));
}

export class View {
  constructor(R) {
    this.R = R; this.fx = new FX(R); this.cam = { yaw: 0, pitch: -0.08, dist: T.camDistM, pos: V(), look: V(), fov: T.camFovDeg, trauma: 0, kick: 0, init: false };
    this.actors = new Map(); this.items = new Map(); this.shotMeshes = new Map(); this.defs = new Map();
    this.opt = { shake: 1, flash: 1, motion: 1 }; this.t = 0; this.cine = null; this.layer = new THREE.Group(); R.scene.add(this.layer);
    this.lights = []; this.aimO = { x: 0, y: 0, z: 0 }; this.aimD = { x: 0, y: 0, z: 1 };
  }
  setOptions(o) { Object.assign(this.opt, o); this.fx.flashK = this.opt.flash; }

  async load(W, envId, bodies = [], props = []) {
    this.unload(); nextScene();
    const env = this.env = ENVS[envId || W.def.env] || ENVS.charon; this.envId = envId || W.def.env; this.W = W;
    await this.R.setEnv(env);
    const [S] = await Promise.all([buildScene(W, this.R), loadProps(['rifle', 'cache', 'crate', 'dart', 'arrow', 'spear', ...props]), this.need(bodies)]);
    trimTextures(); this.S = S; this.R.world.add(S.root); this.fx.setEnv(env, W);
    Object.assign(this.R.fx, { nv: env.nv || 0, stasis: env.stasis || 0, frenzy: 0, warp: 0, dof: 0, far: 0, blur: 0, hurt: 0, exp: 1 });
    this.base = { nv: env.nv || 0, stasis: env.stasis || 0 };
    this.cam.init = false; this.cine = null;
  }
  async need(bodies) { await Promise.all([...new Set(bodies)].filter(b => b && !b.startsWith('prop:')).map(async b => this.defs.set(b, await loadBody(b)))); await loadProps(bodies.filter(b => b?.startsWith('prop:')).map(b => b.slice(5))); }
  async setEnv(id) { const env = this.env = ENVS[id]; this.envId = id; await this.R.setEnv(env); this.fx.setEnv(env, this.W); this.base = { nv: env.nv || 0, stasis: env.stasis || 0 }; Object.assign(this.R.fx, this.base); }
  unload() {
    this.clearActors(); this.S?.dispose(); this.S = null; this.sim = null; this.fx.reset(); this.fx.weather = null; this.fx.emitters = []; this.fx.W = null;
  }
  clearActors() {
    for (const a of this.actors.values()) this.drop(a);
    this.actors.clear();
    for (const m of this.items.values()) m.removeFromParent(); this.items.clear();
    for (const m of this.shotMeshes.values()) m.removeFromParent(); this.shotMeshes.clear();
    this.me?.dispose(); this.me = null; this.layer.clear();
  }
  drop(a) { if (a.dispose) a.dispose(); else { a.root.removeFromParent(); a.root.userData.mat?.dispose(); } }

  attach(sim, body, o = {}) {
    this.clearActors(); this.sim = sim;
    this.camo = o.camo || this.env.camo; this.me = this.figure(body, { camo: this.camo, seed: 1 });
    this.meBody = body; this.talking = false; this.partner = null; this.wid = null; this.carried = null; this.pose = null; this.hideMe = false; this.cam.cur = undefined;
    this.cam.yaw = sim.p.yaw; this.cam.pitch = -0.08; this.cam.init = false;
  }
  figure(body, o = {}) {
    const d = this.defs.get(body); if (!d) return null;
    touchBody(d)?.catch(() => {});
    const f = d.custom ? new Beast(d, o) : new Figure(d, o);
    f.flashK = 0.3 + 0.7 * this.opt.flash; this.layer.add(f.root); return f;
  }
  actorFor(e) {
    let a = this.actors.get(e.id); if (a !== undefined) return a;
    const body = e.body || e.d.body;
    if (body.startsWith('prop:')) {
      const n = body.slice(5), root = makeProp(n, { own: true, s: e.s || e.d?.s || 1, color: e.tint });
      this.layer.add(root); a = { root, prop: true, u: root.userData.mat?.userData.u, flash: 0, hit(c, k = 1) { this.flash = k; this.u?.uFlash.value.set(c); } };
    } else {
      const suit = body.startsWith('suit');
      a = this.figure(body, { camo: suit ? (e.camo || this.camo || this.env.camo) : undefined, seed: e.id * 1.37, scale: e.s || e.d?.s || 1, moves: e.d?.moves || e.moves, dye: e.dye, idle: e.idle });
      if (a) { equip(a, e.prop || e.d?.prop, e.off || e.d?.off); if (e.d?.ghost || e.ghost) { a.mat.transparent = true; a.mat.opacity = 0.6; a.ghost = true; } }
    }
    this.actors.set(e.id, a); return a;
  }

  // ------------------------------------------------------------ camera
  // While a thumb holds fire, ease the view toward the target under the assist cone.
  track(dt, range) {
    const s = this.sim; if (!s || this.cine) return;
    const h = s.pick(this.aimO, this.aimD, range, T.touchAssistDeg, false); if (!h.e || h.e.d.harmless) return;
    const o = this.aimO, dx = h.pt.x - o.x, dy = h.pt.y - o.y, dz = h.pt.z - o.z;
    this.cam.yaw = dampAngle(this.cam.yaw, Math.atan2(dx, dz), T.touchTrackPerS, dt);
    this.cam.pitch = clamp(damp(this.cam.pitch, Math.atan2(dy, Math.hypot(dx, dz)), T.touchTrackPerS, dt), -1.1, 1.0);
  }
  look(dx, dy) { this.cam.yaw -= dx; this.cam.pitch = clamp(this.cam.pitch - dy, -1.1, 1.0); }
  shake(k) { this.cam.trauma = Math.min(1, this.cam.trauma + k); }
  // Cinematic framing: {from:[x,y,z], to:[x,y,z], from2, to2, dur, fov, orbit}
  shot(c) { this.cine = c ? { t: 0, dur: 6, ...c } : null; if (!c) this.cam.init = false; }

  updateCamera(dt) {
    const C = this.cam, cam = this.R.camera, W = this.W;
    let fov = T.camFovDeg;
    if (this.cine) {
      const c = this.cine; c.t += dt; const u = c.linear ? clamp(c.t / c.dur, 0, 1) : smooth(c.t / c.dur);
      if (c.orbit) { const [x, y, z, r, h, a0, sp] = c.orbit, a = a0 + c.t * sp; cam.position.set(x + Math.sin(a) * r, y + h, z + Math.cos(a) * r); C.look.set(x, y, z); }
      else if (c.track) { cam.position.set(...c.from); const t = c.track(); if (c.t <= dt) C.look.set(...t); else C.look.lerp(_b.set(...t), 1 - Math.exp(-4 * dt)); }
      else if (c.follow) { const p = c.follow(); cam.position.set(p.x + c.off[0], p.y + c.off[1], p.z + c.off[2]); C.look.set(p.x, p.y + 1.2, p.z); }
      else { const f2 = c.from2 || c.from, t2 = c.to2 || c.to; cam.position.set(lerp(c.from[0], f2[0], u), lerp(c.from[1], f2[1], u), lerp(c.from[2], f2[2], u)); C.look.set(lerp(c.to[0], t2[0], u), lerp(c.to[1], t2[1], u), lerp(c.to[2], t2[2], u)); }
      if (W && !c.free) cam.position.y = Math.max(cam.position.y, W.height(cam.position.x, cam.position.z) + 0.4);
      cam.up.set(0, 1, 0); cam.lookAt(C.look); fov = c.fov || 50; if (!c.focus) fov = fitFov(fov, cam.aspect, 0.45);
      this.R.fx.focus = c.focus || cam.position.distanceTo(C.look); this.R.fx.dof = c.dof || 0; this.R.fx.far = c.dof || !W ? 0 : 0.3; this.R.fx.farAt = Math.max(80, this.R.fx.focus * 6);
      C.focus = C.look;
    } else if (this.sim) {
      const p = this.sim.p, indoor = W.indoor, swim = this.sim.rules.swim;
      this.R.fx.dof = 0;
      const aim = p.aiming && p.weapon.kind !== 'melee';
      // a gentle far-field softness, a little deeper while aiming
      this.R.fx.far = damp(this.R.fx.far || 0, aim ? T.dofAim : T.dofPlay, 5, dt); this.R.fx.farAt = indoor ? 45 : swim ? 40 : aim ? T.dofAimM : T.dofFarM;
      const want = (aim ? T.camAimDistM : T.camDistM) * (indoor ? 0.7 : 1) * (this.sim.suit ? 1.1 : 1) * (swim ? 1.4 : 1) * (p.weapon.kind === 'melee' ? 1.1 : 1) * (cam.aspect < 1 && !indoor ? 1.15 : 1);
      const h = swim ? 0.6 : p.crouch ? 1.15 : T.camHeightM;
      const tx = p.x, ty = p.y + h, tz = p.z;
      if (!C.init) { C.pos.set(tx, ty, tz); C.dist = want; C.init = true; C.fov = fov; }
      C.pos.x = damp(C.pos.x, tx, T.camFollowPerS, dt); C.pos.z = damp(C.pos.z, tz, T.camFollowPerS, dt); C.pos.y = damp(C.pos.y, ty, p.ground || swim ? 10 : 5, dt);
      C.dist = damp(C.dist, want, 8, dt);
      const cp = Math.cos(C.pitch), fx = Math.sin(C.yaw) * cp, fy = Math.sin(C.pitch), fz = Math.cos(C.yaw) * cp, rx = -Math.cos(C.yaw), rz = Math.sin(C.yaw);
      const sh = T.camShoulderM * (p.weapon.kind === 'none' ? 0.6 : 1) * (indoor ? 0.8 : 1) * (cam.aspect < 1 ? 0.8 : 1);
      let o = { x: C.pos.x, y: C.pos.y, z: C.pos.z };
      const sd = W.raycast(o, { x: rx, y: 0, z: rz }, sh + 0.3, false); const s2 = Math.max(0, Math.min(sh, sd - 0.3));
      o = { x: o.x + rx * s2, y: o.y, z: o.z + rz * s2 };
      const back = { x: -fx, y: -fy, z: -fz };
      let d = W.raycast(o, back, C.dist + 0.3, !swim); d = Math.max(0.4, Math.min(C.dist, d - 0.3));
      if (indoor) { // stay inside the room
        const [x0, z0, x1, z1] = W.bounds;
        for (const [pp, v, lo, hi] of [[o.x, back.x, x0 + 0.25, x1 - 0.25], [o.z, back.z, z0 + 0.25, z1 - 0.25], [o.y, back.y, 0.3, (W.ceil || 4) - 0.25]]) {
          if (v > 1e-4) d = Math.min(d, (hi - pp) / v); else if (v < -1e-4) d = Math.min(d, (lo - pp) / v);
        }
        d = Math.max(0.3, d);
      }
      C.cur = C.cur === undefined || d < C.cur ? d : damp(C.cur, d, 6, dt);
      cam.position.set(o.x + back.x * C.cur, o.y + back.y * C.cur, o.z + back.z * C.cur);
      if (this.me) this.me.root.visible = C.cur > 0.9 && !this.hideMe;
      C.look.set(cam.position.x + fx * 10, cam.position.y + fy * 10, cam.position.z + fz * 10);
      cam.up.set(0, 1, 0); cam.lookAt(C.look);
      // aim ray starts level with the player so nothing behind counts
      this.aimO.x = o.x; this.aimO.y = o.y; this.aimO.z = o.z; this.aimD.x = fx; this.aimD.y = fy; this.aimD.z = fz;
      fov = (T.camFovDeg + (p.sprint ? T.camSprintFovDeg * this.opt.motion : 0) - (aim && p.weapon.kind !== 'bow' ? 6 : 0)) * (indoor ? 1.08 : 1);
      fov = fitFov(fov, cam.aspect, 0.4);
      C.focus = p;
    }
    C.fov = C.init || this.cine ? damp(C.fov, fov, 6, dt) : fov;
    if (this.cine?.snap) { C.fov = fov; this.cine.snap = false; }
    if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
    // trauma shake
    C.trauma = Math.max(0, C.trauma - T.traumaDecayPerS * dt); C.kick = damp(C.kick, 0, 12, dt);
    const k = C.trauma * C.trauma * this.opt.shake, t = this.t * 30;
    if (k > 0.0005) {
      const n = i => Math.sin(t * 1.1 + i * 7) * 0.6 + Math.sin(t * 2.3 + i * 3) * 0.4, r = T.shakeMaxDeg * Math.PI / 180 * k;
      cam.rotateX(n(1) * r); cam.rotateY(n(2) * r); cam.rotateZ(n(3) * r * 1.5);
      cam.position.x += n(4) * T.shakeMaxM * k; cam.position.y += n(5) * T.shakeMaxM * k;
    }
    if (C.kick > 0.001) cam.rotateX(C.kick * 0.02 * this.opt.motion);
    cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------ events
  muzzle(a, e, out = V()) {
    if (a?.muzzle) return a.muzzle(out);
    return out.set(e.x, e.y + 1.4, e.z);
  }
  handle(ev) {
    const fx = this.fx, sim = this.sim, p = sim.p, near = (e, r = 40) => clamp(1 - Math.hypot(e.x - p.x, e.z - p.z) / r, 0, 1);
    switch (ev.type) {
      case 'shot': { const m = this.muzzle(this.me, p); fx.muzzle(m, ev.color); fx.tracer(m, ev.to, ev.color, 0.07); fx.sparks(ev.to.x, ev.to.y, ev.to.z, ev.color, ev.hit ? 8 : 5, 5); if (!ev.hit) fx.puff(ev.to.x, ev.to.y, ev.to.z, undefined, 2, 0.5, 0.8); if (this.me) this.me.recoil = 1; this.cam.kick = 1; break; }
      case 'launch': { const m = this.muzzle(this.me, p); fx.muzzle(m, 0xffa040); fx.puff(m.x, m.y, m.z, 0x999999, 3, 0.5, 0.8); this.shake(ev.w === 'rocket' ? 0.3 : 0.15); if (this.me) this.me.recoil = 1.5; break; }
      case 'boom': fx.explode(ev.x, ev.y, ev.z, ev.r, ev.team === 'foe' ? 0xff5a20 : 0xff8a30); this.shake(0.6 * near(ev, ev.r * 6)); break;
      case 'hit': { const a = this.actors.get(ev.id); if (a) { a.hit(ev.how === 'beam' ? 0xff5020 : 0xffd0a0, ev.by === 'me' ? 0.8 : 0.3); if (a.flinch !== undefined) a.flinch = 1; } if (ev.how === 'melee') fx.sparks(ev.x, ev.y, ev.z, 0xffe0b0, 8, 5); else if (ev.how === 'beam') fx.sparks(ev.x, ev.y, ev.z, 0xff6020, 3, 4); break; }
      case 'kill': {
        const d = FOES[ev.foe];
        if (d.body.startsWith('prop:') && d.ai !== 'fly' && ev.foe !== 'target') { fx.explode(ev.x, ev.y, ev.z, Math.max(3, d.r * 1.6)); if (d.big) for (let i = 0; i < 3; i++) fx.explode(ev.x + (i - 1) * d.r * 0.6, ev.y + i, ev.z + (i % 2) * 2, d.r); this.shake(0.5 * near(ev, 80)); }
        else if (d.ghost) { fx.sparks(ev.x, ev.y, ev.z, 0x60c0ff, 20, 5); }
        else if (d.ai === 'fly') { fx.sparks(ev.x, ev.y, ev.z, 0xffa060, 16, 8); fx.puff(ev.x, ev.y, ev.z, 0x888888, 3, 0.8, 1); }
        else { fx.puff(ev.x, ev.y - 0.8, ev.z, undefined, 3, 0.7, 1); if (ev.how === 'beam' || ev.how === 'blast') fx.sparks(ev.x, ev.y, ev.z, 0xff7030, 10, 5); }
        if (ev.by === 'me') this.shake(0.12);
        break;
      }
      case 'efire': if (!ev.dart) fx.muzzle(ev, ev.color || 0xff8030); { const a = this.actors.get(ev.id); if (a) a.recoil = 1; } break;
      case 'afire': { const e = sim.ents.find(q => q.id === ev.id); if (!e) break; const a = this.actors.get(ev.id), m = this.muzzle(a, e), c = (e.body || '').startsWith('suit') ? 0xff3020 : 0xffc070; fx.tracer(m, ev.to, c, 0.18, 0.05); fx.tracer(m, ev.to, 0xffffff, 0.1, 0.015); fx.muzzle(m, c); fx.sparks(ev.to.x, ev.to.y, ev.to.z, c, 3, 4); if (a) a.recoil = 1; break; }
      case 'spark': if (ev.kind === 'bolt') fx.sparks(ev.x, ev.y, ev.z, ev.color || 0xff8030, 5, 5); else fx.puff(ev.x, ev.y, ev.z, undefined, 1, 0.3, 0.6); break;
      case 'hurt': this.shake(clamp(ev.dmg / 30, 0.2, 0.7)); this.hurtK = 1; if (this.me) { this.me.hit(0xff2010, 0.8); this.me.flinch = 1; } break;
      case 'impact': this.shake(ev.blocked ? 0.06 : ev.fin ? 0.3 : 0.15); break;
      case 'slipped': fx.shock(ev.x, ev.y, ev.z, 4, 0xc0d0ff, 0.5); break;
      case 'glance': fx.sparks(ev.x, ev.y, ev.z, 0xa0c0d0, 6, 4); break;
      case 'weak': fx.sparks(ev.x, ev.y, ev.z, 0xffe0a0, 18, 7); fx.puff(ev.x, ev.y, ev.z, 0x402020, 3, 1.2, 1.4); this.shake(0.25); break;
      case 'parry': fx.sparks(ev.x, ev.y, ev.z, 0xfff0c0, 24, 8); fx.shock(p.x, p.y, p.z, 4, 0xffe0a0, 0.4); break;
      case 'block': fx.sparks(ev.x, ev.y, ev.z, 0xffd090, 8, 5); this.shake(0.15); break;
      case 'land': if (ev.v > 6) { fx.puff(p.x, p.y + 0.1, p.z, undefined, 5, 0.8, 1); this.shake(clamp(ev.v / 40, 0, 0.3)); } break;
      case 'dodge': fx.puff(p.x, p.y + 0.2, p.z, undefined, 4, 0.6, 0.7); if (sim.suit) fx.sparks(p.x, p.y + 1.2, p.z, 0x80c0ff, 6, 3); break;
      case 'rally': fx.shock(ev.x, ev.y, ev.z, 14, 0x60c0ff, 0.8); fx.light(ev.x, ev.y + 2, ev.z, 0x60c0ff, 100, 0.8); break;
      case 'hazard': if (ev.kind === 'quake') this.shake(0.8); break;
      case 'overheat': { const m = this.muzzle(this.me, p); fx.puff(m.x, m.y, m.z, 0xcccccc, 5, 0.4, 1.2, 1.5); break; }
      case 'backlash': this.shake(0.4); break;
    }
  }

  // ------------------------------------------------------------ frame
  frame(dt) {
    this.t += dt;
    const sim = this.sim, fx = this.fx, cam = this.R.camera;
    this.lights.length = 0;
    if (sim) this.drawSim(dt);
    this.updateCamera(dt);
    this.extra?.(dt);
    // a portrait light for close shots, stronger when the subject is backlit
    const close = this.cine && (this.cine.talk || this.cine.fill) && this.cine.focus ? 1 : 0;
    if (close) {
      const R = this.R, back = R.lightDir ? clamp(0.5 + 0.5 * cam.getWorldDirection(_a).dot(R.lightDir), 0, 1) : 0.5;
      const k = (this.W?.indoor ? 0.22 : 0.2 + 0.25 * back) * (this.cine.fill ?? 1) / Math.max(0.5, R.look.exp);
      G.uFill.value.setRGB(1, 0.95, 0.9).multiplyScalar(k);
    } else G.uFill.value.setRGB(0, 0, 0);
    if (this.S) { this.S.update(dt, cam.position); for (const l of this.S.lights) this.lights.push(l); }
    this.R.shafts = this.S ? this.S.shafts : null;
    fx.update(dt, cam.position);
    for (const l of fx.flashes) this.lights.push(l);
    this.R.lights(this.lights);
    this.hurtK = Math.max(0, (this.hurtK || 0) - dt * 2.5);
    const low = sim && !sim.p.dead && sim.p.hp < 35 ? 0.35 + Math.sin(this.t * 5) * 0.1 : 0;
    this.R.fx.hurt = Math.max(this.hurtK * 0.6, low) * (0.4 + 0.6 * this.opt.flash);
    if (this.cam.focus) this.R.focus(this.cam.focus);
  }

  // Direction from one person's eyes to another's, relative to the way the first faces.
  gazeAt(a, fa, b, fb) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, yaw = wrap(Math.atan2(dx, dz) - a.yaw);
    if (Math.abs(yaw) > 1.9) return null;
    const eye = (e, f) => e.y + (e.st === 'lie' || e.st === 'down' ? (e.lift || 0) + 0.3 : e.pose === 'sit' ? 1.2 : (f?.def?.h || 1.78) * (f?.scale || 1) - 0.12);
    return [yaw, Math.atan2(eye(b, fb) - eye(a, fa), L)];
  }
  drawSim(dt) {
    const sim = this.sim, p = sim.p, fx = this.fx, me = this.me, q = this.R.q, cam = this.R.camera.position;
    // mouth movement: the voice's loudness, or a stand-in rhythm for silent lines
    this.talkT = (this.talkT || 0) + dt;
    const mouth = this.voiceLevel ? this.voiceLevel() : this.talkT < (this.talkLen || 3) ? Math.max(0, Math.sin(this.t * 17) * 0.5 + Math.sin(this.t * 7.3) * 0.4 + 0.2) : 0;
    const mate = this.partner && this.cine?.talk && sim.ents.includes(this.partner) && !this.partner.hidden ? this.partner : null;
    if (me) {
      if (this.wid !== p.wid) { this.wid = p.wid; equip(me, p.weapon.prop, p.weapon.off); }
      const load = p.carry ? p.carry.prop : null;
      if (load !== this.carried) { this.carried = load; me.hold?.('load', load ? this.loadMesh(load) : null); }
      const w = p.weapon, swim = sim.rules.swim;
      const back = p.aiming && (p.vx * Math.sin(p.yaw) + p.vz * Math.cos(p.yaw)) < -0.5;
      let st = p.st; if (swim && st !== 'dead') st = 'swim'; else if (this.pose) st = this.pose; else if (this.talking && this.cine?.talk && st === 'move' && !me.armed) st = 'talk';
      me.update(dt, { x: p.x, y: p.y - (swim ? 1 : 0), z: p.z, yaw: p.yaw, speed: p.speed, back, air: !p.ground && !swim, vy: p.vy, st, stT: p.stT, stN: p.stN, moves: w.moves || ['cross'],
        aim: p.aiming && (w.kind === 'beam' || w.kind === 'gun' || w.kind === 'throw'), armed: w.kind === 'gun', pitch: p.pitch, crouch: p.crouch, carry: !!p.carry, block: p.block,
        guard: w.kind === 'melee' && sim.hostiles().length ? 1 : 0, bow: w.kind === 'bow' && p.draw > 0, draw: p.draw, turn: 20, mouth: this.talking ? mouth : 0, snap: this.cine?.snap, gaze: mate && !p.aiming && p.speed < 0.5 ? this.gazeAt(p, me, mate, this.actors.get(mate.id)) : null });
      if (this.cine) me.root.visible = !this.hideMe && !this.cine.hide?.includes(p);
      if (p.buff > 0 && Math.random() < 0.3) fx.emit({ x: p.x + (Math.random() - 0.5), y: p.y + Math.random() * 1.8, z: p.z + (Math.random() - 0.5), vy: 1, s0: 0.08, s1: 0, life: 0.6, c: [0.5, 1.5, 3], add: true });
      if (sim.beam) {
        const m = this.muzzle(me, p, _a), b = sim.beam;
        fx.laser(m, b.to, b.color, 0.035 + Math.random() * 0.01); fx.glow(m.x, m.y, m.z, 0.25, b.color, 5);
        if (b.hit) { fx.glow(b.to.x, b.to.y, b.to.z, 0.8, 0xff8030, 5); if (Math.random() < 0.5) fx.sparks(b.to.x, b.to.y, b.to.z, 0xff7030, 2, 5); if (Math.random() < 0.15 && !fx.vacuum) fx.puff(b.to.x, b.to.y, b.to.z, 0x555555, 1, 0.5, 1.2, 1.5); this.beamL ||= { p: V(), c: 0xff4020, i: 40, r: 14 }; this.beamL.p.set(b.to.x, b.to.y + 0.5, b.to.z); this.lights.push(this.beamL); }
      }
      if (p.speed > 6 && p.ground && Math.random() < dt * 8 && !this.W.indoor) fx.puff(p.x, p.y + 0.1, p.z, undefined, 1, 0.4, 0.7, 0.5, 0.25);
    }
    // actors, nearest first within budget
    const seen = new Set();
    const list = sim.ents.map(e => [Math.hypot(e.x - cam.x, e.z - cam.z) + (e.alive ? 0 : 30), e]).sort((a, b) => a[0] - b[0]);
    let n = 0;
    for (const [d, e] of list) {
      seen.add(e.id);
      if (e.hidden) { const a = this.actors.get(e.id); if (a) a.root.visible = false; continue; }
      const a = this.actorFor(e); if (!a) continue;
      let vis = a.prop || (n++ < q.actors && d < 160) || e.vip;
      // a squadmate between the camera and the player steps out of the shot
      if (vis && !a.prop && e.team === 'ally' && !this.cine && d < 2.2) vis = false;
      else if (vis && !a.prop && e.team === 'ally' && !this.cine && !sim.rules.swim && d < 6) { // nor crowd the edges of the frame
        const fx2 = p.x - cam.x, fz2 = p.z - cam.z, L = Math.hypot(fx2, fz2) || 1, along = ((e.x - cam.x) * fx2 + (e.z - cam.z) * fz2) / L;
        if (along < L * 0.75 && d < 6) vis = false;
      }
      if (vis && this.cine?.hide?.includes(e)) vis = false;
      a.root.visible = vis; if (!vis) continue;
      if (a.prop) {
        const D = e.d || {};
        if (!e.alive && e.team === 'foe') { if (D.ai === 'static' && !D.big && e.type === 'target') { a.root.rotation.x = damp(a.root.rotation.x, -1.5, 8, dt); } else a.root.visible = false; continue; }
        a.root.position.set(e.x, e.y, e.z);
        if (a.root.userData.head) { a.root.userData.head.rotation.y = e.yaw - a.root.rotation.y; } else if (!D.big || e.spin) a.root.rotation.y = e.yaw;
        if (D.ai === 'fly') { a.root.rotation.x += dt * 5; a.root.rotation.z += dt * 3; }
        if (D.hover) a.root.rotation.z = Math.sin(this.t * 2 + e.id) * 0.2;
        if (a.flash > 0) { a.flash = Math.max(0, a.flash - dt * 6); a.u?.uFlash.value.multiplyScalar(Math.max(0, 1 - dt * 12)); }
        if (e.st === 'wind') { const c = sim.center(e), k = Math.min(1, e.stT / (e.wind || 0.6)); fx.glow(c.x, c.y + e.h * 0.3, c.z, 0.6 + k * 1.2, D.bolt || 0xff6020, 4 * fx.gain); fx.glint(c.x, c.y + e.h * 0.3, c.z, 0.8 + k * 1.4, D.bolt || 0xff6020, 4 * fx.gain); }
        continue;
      }
      a.setFar(d > q.lod);
      let s;
      if (e.team === 'foe') {
        const D = e.d, melee = D.ai === 'melee';
        let st = !e.alive ? 'dead' : e.st === 'wind' ? (melee ? 'wind' : 'move') : e.st === 'swing' || e.st === 'stun' ? e.st : e.st === 'sit' || e.st === 'graze' ? e.st : 'move';
        if (e.alive && e.st === 'wind' && melee) { const k = e.stT / e.wind * (0.4 + 0.6 * this.opt.flash); a.u.uFlash.value.setRGB(0.5 * k, 0.06 * k, 0.03 * k); }
        s = { x: e.x, y: e.y, z: e.z, yaw: e.yaw, speed: e.alive ? e.speed : 0, st, stT: e.stT, wind: e.wind, aim: e.alive && a.armed, armed: a.armed, guard: melee && e.alive ? 1 : 0, pitch: e.pitch || 0, bend: e.bend, open: e.st === 'wind' || e.st === 'charge', knock: true, roll: e.st === 'reel' ? Math.sin(e.stT * 3) * 0.5 : 0 };
        if (e.alive && e.st === 'wind') {
          const c = sim.center(e), k = e.stT / e.wind;
          if (melee) { // a glint that gathers on the weapon hand
            const m = this.muzzle(a, e, _a), g = fx.gain * (0.5 + 0.5 * this.opt.flash);
            fx.glow(m.x, m.y, m.z, 0.25 + k * 0.3, 0xff3020, 4 * g); fx.glow(m.x, m.y, m.z, 0.08 + k * 0.08, 0xffe0c0, 6 * g);
            fx.glint(m.x, m.y, m.z, 0.3 + k * 0.5, 0xff6040, 4 * g);
          } else if (D.ai === 'boss') fx.glow(c.x, e.y + e.h + 0.35, c.z, 0.3 + k * 0.4, 0xffa040, 5);
          else { const m = this.muzzle(a, e, _a); fx.glow(m.x, m.y, m.z, 0.2 + k * 0.35, D.bolt || 0xffa040, 5 * fx.gain); fx.glow(c.x, e.y + e.h + 0.35, c.z, 0.15 + k * 0.2, D.bolt || 0xffa040, 4 * fx.gain); }
          if (D.snipe) fx.beam(this.muzzle(a, e, _a), _b.set(p.x, p.y + 1.2, p.z), 0.02, 0xff3020, 3, 0.3 + k * 0.6);
        }
        if (D.bubble && e.alive) fx.bubble(e.x, e.y + 1, e.z, 1.35, 0xd0e0ff, 0.9, 0.8, e.id * 0.37);
        if (!e.alive && e.stT > 10) s.y -= (e.stT - 10) * 0.5;
      } else {
        const swim = sim.rules.swim;
        s = { x: e.x, y: e.y + (e.lift || 0) - (swim ? 1 : 0), z: e.z, yaw: e.yaw, speed: e.speed, st: swim ? 'swim' : e.talking && e.st === 'move' && !e.pose ? 'talk' : (e.speed > 0.5 && e.pose ? 'move' : e.pose || e.st), stT: e.stT, stN: e.stN, aim: e.aim, armed: a.armed && !e.pose, guard: e.melee && e.tgt?.alive ? 1 : 0, clip: e.clip, carry: e.carry, crouch: e.crouch, mouth: e.talking ? mouth : 0 };
        if (this.cine?.snap && (e.talking || e === mate)) s.snap = true;
        if (e === mate && e.speed < 0.5 && !e.aim && e.body !== 'cat') s.gaze = this.gazeAt(e, a, p, me);
        if (!e.pose && e.st === 'move' && e.speed < 0.5 && !e.aim) { const da = wrap(Math.atan2(p.x - e.x, p.z - e.z) - e.yaw); if (Math.abs(da) < 1.8 && d < 12) s.look = da; }
      }
      if (a.ghost && e.alive) { a.update(dt, s); a.u.uFlash.value.r += 0.05; a.u.uFlash.value.g += 0.2; a.u.uFlash.value.b += 0.45; } else a.update(dt, s);
      if (a.ghost && !e.alive) a.root.visible = false;
    }
    for (const [id, a] of this.actors) if (!seen.has(id)) { if (a) this.drop(a); this.actors.delete(id); }

    // projectiles
    const live = new Set();
    for (const s of sim.shots) {
      if (s.kind === 'bolt') { const k = clamp((Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z) - 1.5) / 5, 0, 1) * fx.gain; if (k > 0.02) { fx.streak(s.x, s.y, s.z, s.vx, s.vy, s.vz, 0.07, 1.1, s.color || 0xff8030, 5 * k); fx.glow(s.x, s.y, s.z, 0.24, s.color || 0xff8030, 2.5 * k); } }
      else if (s.kind === 'bubble') fx.bubble(s.x, s.y, s.z, 0.6, 0xffffff, 1.5, 1, s.vx);
      else if (s.kind === 'arrow' || s.kind === 'dart') {
        live.add(s); let m = this.shotMeshes.get(s);
        if (!m) { m = makeProp(s.kind === 'dart' ? 'dart' : s.kind2 === 'spear' ? (p.wid === 'harpoon' ? 'harpoon' : 'spear') : 'arrow', { shadow: false, s: s.kind === 'dart' ? 2 : 1.3 }); this.layer.add(m); this.shotMeshes.set(s, m); }
        m.position.set(s.x, s.y, s.z); m.lookAt(s.x + s.vx, s.y + s.vy, s.z + s.vz);
        fx.streak(s.x, s.y, s.z, s.vx, s.vy, s.vz, 0.03, 0.8, s.team === 'foe' ? 0xff6040 : 0xfff0d0, 1.5);
      } else if (s.kind === 'volley') fx.streak(s.x, s.y, s.z, s.vx, s.vy, s.vz, 0.05, 0.8, 0xffd0a0, 2);
      else {
        const c = s.team === 'foe' ? 0xff5020 : 0xffa040; fx.glow(s.x, s.y, s.z, s.kind === 'shell' ? 0.9 : 0.4, c, 6);
        fx.emit({ x: s.x, y: s.y, z: s.z, kind: 1, s0: 0.15, s1: 0.6, life: 0.7, c: [0.5, 0.5, 0.5], a: 0.35 });
      }
    }
    for (const [s, m] of this.shotMeshes) if (!live.has(s)) { m.removeFromParent(); this.shotMeshes.delete(s); }
    for (const z of sim.zones) fx.ring(z.x, this.W.height(z.x, z.z), z.z, z.r, 0xff3010, 2.2 * fx.gain, 0.9, 1 - z.t / z.T);
    for (const d of sim.drops) { const y = d.y + Math.sin(d.t * 4) * 0.12, c = d.kind === 'heal' ? 0x40ff80 : 0xffc040; fx.glow(d.x, y, d.z, 0.35, c, 1.6); fx.beam(_a.set(d.x - 0.16, y, d.z), _b.set(d.x + 0.16, y, d.z), 0.035, c, 2.5); if (d.kind === 'heal') fx.beam(_a.set(d.x, y - 0.16, d.z), _b.set(d.x, y + 0.16, d.z), 0.035, c, 2.5); }

    // objective items
    const keep = new Set();
    for (const it of sim.items) {
      if (it.prop && (!it.done || it.stay)) {
        keep.add(it); let m = this.items.get(it);
        if (!m) { m = makeProp(it.prop, { s: it.s || 1 }); m.position.set(it.x, it.y, it.z); m.rotation.y = it.rot ?? it.i; this.layer.add(m); this.items.set(it, m); }
      }
      if (!it.done && !sim.obj?.done && (it.after === undefined || sim.items[it.after]?.done) && !this.cine) {
        const pulse = 0.6 + Math.sin(this.t * 4 + it.i) * 0.3;
        fx.ring(it.x, this.W.height(it.x, it.z), it.z, 0.9, sim.obj.t === 'free' ? 0x80c0ff : 0xffc060, 1.5 * fx.gain, pulse);
      }
    }
    for (const [it, m] of this.items) if (!keep.has(it)) { m.removeFromParent(); this.items.delete(it); }
    const ob = sim.obj;
    if (ob && !ob.done && ob.goal && !this.cine && (ob.t !== 'carry' || p.carry) && ((ob.t !== 'use' && ob.t !== 'free') || ob.n >= ob.need)) {
      const g = ob.goal, y = this.W.height(g.x, g.z);
      fx.ring(g.x, y, g.z, Math.min(ob.r || 3, 4), 0xffc060, 1.5 * fx.gain, 0.7);
      if (!this.W.indoor) fx.beacon(g.x, y - 1, g.z, 22, 0.8, 0xffc060, 1.2 * fx.gain, 0.45 * clamp((Math.hypot(g.x - cam.x, g.z - cam.z) - 4) / 12, 0, 1));
    }
  }
  loadMesh(n) {
    const I = propInfo(n), g = new THREE.Group(); if (!I) return g;
    const m = makeProp(n, { s: Math.min(1, 0.45 / I.size) }); const b = I.hi.boundingBox; m.position.y = -(b.min.y + b.max.y) / 2 * m.scale.x; g.add(m); return g;
  }
  // Screen position of a world point, in 0..1.
  project(x, y, z, out = {}) {
    _c.set(x, y, z).project(this.R.camera);
    out.x = _c.x * 0.5 + 0.5; out.y = 0.5 - _c.y * 0.5; out.on = _c.z < 1 && Math.abs(_c.x) < 1 && Math.abs(_c.y) < 1; out.behind = _c.z > 1;
    return out;
  }
}
