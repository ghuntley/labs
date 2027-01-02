// Draws a Game: scenery, figures, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer, QUALITY, LEVELS } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery, beamMaterial } from './gfx/scenery.js';
import { model, instance, forget } from './gfx/kit.js';
import { tier, retier } from './gfx/materials.js';
import { loadBody, loadClips, trimBodies, Actor, LIB } from './gfx/actors.js';
import { Trail, Serpent, Walker, Brethren, Puppet, Eyes } from './gfx/rigs.js';
import { CAST, BEARING, CLUES, STANCE, GESTURE, guise, heroBody } from './cast.js';
import { castOf, foesOf } from './sim.js';
import { T, FOES } from './tuning.js';
import { ACT } from './net.js';
import { clamp, lerp, damp, turn, wrap, dist2 } from './util.js';

export { QUALITY, LEVELS };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const GOLD = 0xffc060, RED = 0xff3020, BLUE = 0x70a8ff, AMBER = 0xffa030;
const CHAIN = [['cutA', 'recA'], ['cutB', 'recB'], ['cutD', null]];
const FOE_CUT = { cut: 'cutA', flurry: 'cutB', slam: 'cutD', sweep: 'cutC', charge: 'dash', quake: 'cutD', barrage: 'cutD' };
const FOE_FIST = { cut: 'cross', flurry: 'jab', slam: 'claw', sweep: 'hook', charge: 'dash', quake: 'claw', barrage: 'claw' };
const ART_C = { stillness: 0x80ffb0, quiet: 0x80b0ff, tempest: 0xff7040 };
const RIGKIT = { spider: ['spider', 'spiderleg', 'spiderfoot'], brethren: ['brethren', 'hand'], nahute: ['nahute', 'segment'] };
const _x = V3(), _y = V3(), _z = V3(), _m = new THREE.Matrix4();

function armOf(g, id, role, type) {
  if (g.spar && (role === 'foe' || role === 'hero')) return 'practice';
  if (role === 'foe') return type === 'som' ? null : type === 'somgun' ? 'stunner' : type === 'oalicomn' ? 'ceramic' : guise(id, g.ch.n, g.L.id).arm || CAST[id]?.arm;
  if (role === 'hero') return id === 'valka' ? 'ceramic' : 'highmatter';
  return CAST[id]?.arm || 'stunner';
}

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.sc = new Scenery(this.R, this.fx);
    this.sc.onCue = c => this.onCue?.(c);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.yaw = Math.PI; this.pitch = 0.16; this.lookT = 9; this.zoom = 1;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.fov = T.fovDeg;
    this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.fade = 1; this.shiftV = 0; this.time = 0; this.dof = 0; this.dofAt = 5; this.dofDeep = 0;
    this.figs = new Map(); this.objs = new Map(); this.extras = []; this.peerFigs = new Map(); this.peers = [];
    this.K = {}; this.gen = 0; this.level = -1;
    this.glowGeo = new THREE.SphereGeometry(1, 10, 8);
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; }
  setQuality(l) {
    const was = tier(); this.R.setQuality(l); this.fx.k = this.R.q.fx;
    if (tier() !== was) { retier(); forget(); this.stale = true; }
  }

  // ------------------------------------------------------------------ loading
  needs(g) {
    const bodies = new Set(), kit = new Set(['shard', 'mote', 'highmatter', 'ceramic', 'stunner', 'practice', 'lance', 'baton', 'chair']);
    const add = id => {
      const d = CAST[id]; if (!d) return;
      const gu = guise(id, g.ch.n, g.L.id);
      if (gu.body || d.body) bodies.add(gu.body || d.body);
      if (d.model) kit.add(d.model);
      if (d.eyes) kit.add('eyedrone');
      for (const k of RIGKIT[d.rig] || []) kit.add(k);
    };
    for (const st of g.ch.steps) {
      if (st.env !== g.L.id) continue;
      bodies.add(heroBody(st.play || 'hadrian', g.ch.n));
      castOf(st).forEach(add);
      for (const f of foesOf(st)) { if (f === 'nahute') RIGKIT.nahute.forEach(k => kit.add(k)); else add(FOES[f].who); }
      if (st.k === 'sneak') ['merc', 'jaddian', 'calvert', 'legion', 'jinan', 'guard', g.L.sentry, g.ch.steps[g.ch.steps.indexOf(st) + 1]?.a[0]].forEach(add);
      if (st.k === 'search') for (const it of st.items) if (CLUES[it.prop]) kit.add(CLUES[it.prop]);
      if (st.k === 'escape') kit.add('hand');
    }
    bodies.add(heroBody(g.p.who, g.ch.n));
    for (const e of g.L.extrasCast) add(e.id);
    return { bodies: [...bodies], kit: [...kit] };
  }
  async preload(g) {
    const n = this.needs(g);
    await Promise.all([loadClips(), ...n.bodies.map(loadBody), ...n.kit.map(async k => { this.K[k] = await model(k); })]);
    return n;
  }
  async load(g) {
    const gen = ++this.gen, alive = () => gen === this.gen;
    this.clear();
    const pre = this.preload(g); pre.catch(() => {});
    if (!(this.sc.root && this.sc.L === g.L) || this.stale) { this.stale = false; if (!await this.sc.build(g.L, alive)) { this.stale = true; return false; } }
    const n = await pre;
    if (!alive()) return false;
    trimBodies(new Set(n.bodies), this.R.q.detail ? 18 : 10);
    this.setup(g);
    return true;
  }
  drop(f) { if (f.trail) { this.root.remove(f.trail.mesh); f.trail.mesh.geometry.dispose(); f.trail.mesh.material.dispose(); } f.eyes?.dispose(); f.dispose(); }
  clear() {
    for (const f of this.figs.values()) this.drop(f);
    if (this.hero) this.drop(this.hero);
    for (const e of this.extras) e.f.dispose();
    for (const p of this.peerFigs.values()) this.drop(p);
    this.figs.clear(); this.extras = []; this.peerFigs.clear(); this.objs.clear();
    if (this.root) { this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); }); this.R.scene.remove(this.root); this.root = null; }
    this.hero = null; this.g = null;
  }
  own(geo, mat) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; this.root.add(m); return m; }
  prop(name, s = 1) { const o = instance(this.K[name]); o.scale.setScalar(s); this.root.add(o); return o; }

  figure(id, o = {}) {
    const d = { ...CAST[id], ...o };
    let f;
    if (id === 'nahute') f = new Serpent(this.K);
    else if (d.eyesOnly) { f = new Eyes(this.K, 5); f.bare = true; }
    else if (d.rig === 'spider') f = new Walker(this.K);
    else if (d.rig === 'brethren') f = new Brethren(this.K);
    else if (d.model) f = new Puppet(this.K[d.model]);
    else {
      if (!d.body || !LIB.bodies.has(d.body)) return null;
      f = new Actor(d.body, { scale: d.scale, width: d.width, tint: d.tint, holo: d.holo, idle: d.idle });
      f.idle = f.base; f.human = true; f.key = -1;
      if (d.eyes) { f.eyes = new Eyes(this.K, d.eyes); this.root.add(f.eyes.root); }
    }
    f.who = id; this.root.add(f.root);
    if (f instanceof Eyes) f.cam = this.R.cam.position; else if (f.eyes) f.eyes.cam = this.R.cam.position;
    return f;
  }
  wield(f, w) {
    if (!f.human || f.arm === w) return;
    f.drop('R'); f.arm = w; f.held3 = null; f.over = null; f.overW = 0;
    if (f.trail) { this.root.remove(f.trail.mesh); f.trail.mesh.geometry.dispose(); f.trail.mesh.material.dispose(); f.trail = null; }
    if (!w || !this.K[w]) return;
    const m = instance(this.K[w]);
    if (w === 'stunner') { const g = f.hold(m, 'R'); _z.set(-1, 0, 0); _y.set(0, 0, 1); _x.crossVectors(_y, _z); g.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); m.scale.setScalar(1.3); }
    else {
      f.hold(m, 'R', { rot: [0, Math.PI / 2, 0] });
      if (f.height > 2.1) m.scale.setScalar(1.25);
      f.trail = new Trail(w === 'highmatter' ? 0x3a60d0 : w === 'practice' ? 0x302418 : w === 'ceramic' ? 0x707888 : 0x404858); this.root.add(f.trail.mesh);
    }
    f.held3 = m; f.sw = 0;
  }

  setup(g) {
    this.g = g; const L = g.L;
    this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.time = 0; this.artT = -9; this.trauma = this.hurtV = this.flashV = this.shiftV = this.dimV = this.dreadV = this.alarmV = this.rumbleV = this.blackV = this.kickV = 0; this.snap = true; this.shot = null;
    this.rest = !L.ceil || L.ceil > 12 ? 0.08 : 0.14; this.yaw = g.p.yaw; this.pitch = this.rest; this.lookT = 9; this.fov = T.fovDeg;
    const few = this.R.q.density < 0.7;
    for (const e of L.extrasCast) {
      if (few && e.opt) continue;
      const f = this.figure(e.id, { idle: e.idle }); if (!f) continue;
      if (e.armed) { this.wield(f, CAST[e.id].arm); if (!e.duel && f.arm === 'lance') f.held3.rotation.set(0, 0, -1.3); }
      f.root.position.set(e.x, L.ground(e.x, e.z), e.z); f.root.rotation.y = e.yaw; f.update(0.01);
      this.extras.push({ ...e, f, hx: e.x, hz: e.z, tx: e.x, tz: e.z, wait: Math.random() * 5, speed: 0, acc: 0, t: Math.random() * 2, k: -1 });
    }
  }
  heroFor(g) {
    const body = heroBody(g.p.who, g.ch.n);
    if (this.hero?.name !== body) { if (this.hero) this.drop(this.hero); this.hero = this.figure(g.p.who, { body, idle: undefined }); }
    return this.hero;
  }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (f === undefined) { f = this.figure(a.who, a.guise); this.figs.set(a.id, f); }
    return f;
  }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = 0xffffff) { this.flashV = Math.max(this.flashV, n); this.R.post.grade.uFlashCol.value.set(c); }
  handle(g, e) {
    if (this.g !== g) return;
    const fx = this.fx, p = g.p, H = this.hero, f = e.f && this.figs.get(e.f.id);
    switch (e.type) {
      case 'step': if (e.resumed) { this.snap = true; this.yaw = p.yaw; } break;
      case 'fx': this.stage(g, e.fx); break;
      case 'cue': {
        const F = e.a === p ? H : this.figs.get(e.a.id);
        if (e.cue === 'draw') fx.glowAt(at(e.a, 1.2), BLUE, 0.8, 0.3, 2);
        if (!F?.human) break;
        if (GESTURE[e.cue]) F.play(GESTURE[e.cue], { fade: 0.2, dur: e.cue === 'shake' ? 1.6 : e.cue === 'nod' ? 1.5 : undefined, upper: !!e.a.sit || !!e.a.stance });
        if (e.cue === 'stagger') { F.flash = 0.6; this.shake(0.2); }
        break;
      }
      case 'gather': if (H) { const c = H.clip('cutD'); H.play('cutD', { speed: Math.max(0.05, (c.hit || 0.3) * 0.6 / 0.35), fade: 0.08, hold: true }); H.gathering = true; } break;
      case 'charged': fx.wave(at(p, 1.3), 0xa0c8ff, 1.8, 0.3, 2); fx.burst(at(p, 1.5), { color: BLUE, n: 16, speed: 4, grav: 0 }); if (H) H.flash = 0.5; break;
      case 'shield': fx.wave(at(e), e.broke ? 0xc0d0ff : 0x7090ff, e.broke ? 3 : 1.8, e.broke ? 0.4 : 0.25, 2); fx.glowAt(at(e), 0x6080ff, 1.1, 0.15, 1.2); if (e.broke) fx.burst(at(e), { color: 0x90b0ff, n: 30, speed: 6 }); break;
      case 'ready': fx.burst(at(p, 1), { color: GOLD, n: 16, speed: 2.5, grav: -2, life: 0.7 }); break;
      case 'execute': this.shake(0.3); fx.wave(at(e.f, 1.2), GOLD, 2.6, 0.3, 2.5); break;
      case 'undying': this.flash(0.5, 0xa0c0ff); fx.shock(at(p), 0xa0c0ff, 9, 0.9, 3); fx.burst(at(p, 1), { color: 0xa0c0ff, n: 40, speed: 6, grav: 0, life: 0.8 }); break;
      case 'art': {
        const c = ART_C[e.id] || GOLD, q = at(e, 1.1);
        this.artT = this.time; this.flash(0.2, c); this.kickV = 1; this.R.flashLight(q, c, 40, 16, 0.5);
        fx.shock(at(e), c, e.id === 'quiet' ? 16 : 7.5, 0.8, 3); if (e.id !== 'tempest') fx.wave(q, c, 3, 0.4, 1.5);
        fx.burst(q, { color: c, n: 50, speed: e.id === 'tempest' ? 12 : 5, grav: e.id === 'stillness' ? -3 : 0, life: 0.8 });
        if (e.id === 'tempest') { this.shake(0.6); if (H) { H.play('cutC', { hit: 0.12, fade: 0.03 }); H.sw = 0.5; } fx.puff(at(e, 0.2), { n: 12, size: 1, speed: 6 }); }
        else if (H) H.play(e.id === 'stillness' ? 'cast' : 'zap', { dur: 0.5, fade: 0.05 });
        break;
      }
      case 'sweep': this.release(f); fx.shock(at(e), 0xff6040, e.r * 1.3, 0.4, 2.5); fx.puff(at(e, 0.2), { n: 8, size: 0.8, speed: e.r * 1.5 }); this.shake(0.25); break;
      case 'heave': this.shake(0.12); if (H) H.flash = 0.15; break;
      case 'cut': this.snap = true; this.yaw = p.yaw; this.fade = Math.max(this.fade, 0.8); break;
      case 'go': if (g.fighting) { this.yaw = p.yaw; this.pitch = 0.28; } else this.pitch = this.rest; break;
      case 'swing': if (H) { const [c, n] = CHAIN[e.n]; H.gathering = false; H.play(c, { hit: Math.max(0.08, p.lead), next: n, fade: 0.04 }); H.sw = e.charged ? 0.45 : 0.28; } break;
      case 'guard': H?.play('block', { from: 0.1, speed: 1.6, fade: 0.04 }); break;
      case 'roll': H?.play('roll', { dur: 0.45, fade: 0.04 }); fx.puff(at(e, 0.1), { n: 4, size: 0.5, a: 0.25 }); break;
      case 'hit': {
        const q = at(e), crush = e.how === 'crush', heavy = e.how === 'heavy' || crush, zap = e.how === 'shot' || e.how === 'stun';
        if (f) { if (f.human) f.flash = e.ally ? 0.4 : 1; else f.hit(); }
        const c = zap ? 0x80b0ff : g.spar ? 0xd0b080 : g.nonlethal ? 0xffd090 : BLUE;
        fx.burst(q, { n: e.ally ? 4 : heavy ? 20 : 10, color: c, speed: heavy ? 8 : 5, dir: { x: e.dx, z: e.dz } });
        if (!e.ally) { fx.glowAt(q, c, heavy ? 0.8 : 0.4, 0.1, 2); this.shake(crush ? 0.5 : heavy ? 0.32 : 0.14); }
        if (crush) { if (this.time - this.artT > 0.2) fx.wave(q, c, 2.2, 0.3, 2); fx.burst(q, { n: 12, color: 0xffffff, speed: 10, dir: { x: e.dx, z: e.dz } }); this.R.flashLight(q, c, 20, 10, 0.15); this.kickV = 0.6; }
        break;
      }
      case 'block': { const q = at(p, 1.3).lerp(at(e), 0.5); fx.burst(q, { n: 12, color: 0xffe0b0, speed: 6 }); if (e.broke) fx.wave(q, GOLD, 2.5, 0.3, 2); else if (f?.human) f.play('block', { from: 0.15, speed: 2, fade: 0.04 }); this.shake(0.1); break; }
      case 'parry': { const q = at(e); fx.burst(q, { n: 26, color: 0xfff0c0, speed: 9 }); fx.wave(q, 0xffe0a0, 1.6, 0.25, 1.2); fx.glowAt(q, 0xffe0a0, 0.7, 0.12, 2); this.R.flashLight(q, 0xffd090, 20, 10, 0.15); this.shake(0.35); H?.play('block', { from: 0.2, speed: 1.8 }); break; }
      case 'kill': this.shake(e.f.boss ? 0.7 : 0.28); if (e.f.D.fly) { fx.burst(at(e, 0.3), { n: 24, color: 0xff6040, speed: 8 }); fx.glowAt(at(e, 0.3), 0xff6040, 1.2, 0.2, 3); } else { fx.puff(at(e, -0.8), { n: 6, size: 0.8 }); if (!g.nonlethal) fx.burst(at(e), { color: BLUE, n: 10, speed: 3, grav: -1, life: 0.6 }); } break;
      case 'final': this.flash(0.2, BLUE); break;
      case 'shot': {
        const a = at(e), b = V3(e.tx, e.ty, e.tz);
        if (!e.ally) { if (!e.arc) H?.play('shoot', { dur: 0.35, upper: true }); fx.bolt(a, b, 0x80b0ff, 0.04, 0.2, 0.06); this.R.flashLight(a, 0x60a0ff, 10, 10, 0.1); }
        fx.beam(a, b, e.ally ? 0xff9060 : 0x60a0ff, e.ally ? 0.02 : 0.03, 0.08, e.ally ? 2.5 : 5); fx.glowAt(a, 0x80c0ff, 0.25, 0.08, 3);
        break;
      }
      case 'wind': if (f?.human) {
        if (e.kind === 'shoot') break;
        const c = f.arm ? ((e.kind === 'cut' || e.kind === 'flurry') && (e.f.n + e.f.chain) % 2 ? (e.kind === 'cut' ? 'cutB' : 'cutA') : FOE_CUT[e.kind]) : FOE_FIST[e.kind], clip = f.clip(c);
        f.play(c, { speed: Math.max(0.05, (clip.hit || 0.2) * 0.8 / e.f.wind), fade: 0.1, hold: true }); f.key = e.f.key;
      } break;
      case 'foeSwing': case 'charge': this.release(f); break;
      case 'foeShot': fx.glowAt(at(e.f, 1.4), RED, 0.35, 0.1, 3); if (f?.human) { f.play('shoot', { upper: true, dur: 0.4 }); f.key = e.f.key; } break;
      case 'impact': fx.burst(at(e), { n: 8, color: 0xff6040 }); break;
      case 'slam': for (const o of g.foes) if (o.st === 'strike' && o.tx === e.x) this.release(this.figs.get(o.id));
        fx.puff(at(e, 0.2), { n: 14, size: 1.2, speed: e.r * 1.5 }); fx.shock(at(e), 0xffa060, e.r * 1.4, 0.45, 2.5); this.shake(0.4); break;
      case 'hurt': this.hurtV = Math.min(1, 0.5 + e.n / 30); this.shake(0.45); if (H) { H.flash = 0.7; if (!g.failed) H.play('hit2', { dur: 0.4, upper: p.act === 'strike' }); } break;
      case 'wardHit': if (f?.human) { f.flash = 1; f.play('hit', { dur: 0.35 }); } break;
      case 'perfect': fx.wave(at(p, 1), 0xa0d0ff, 2, 0.35, 1.5); break;
      case 'phase': this.shake(0.4); fx.wave(at(e.f, 1.2), RED, 4, 0.5, 1.5); break;
      case 'doom': this.flash(0.6, 0xff2010); this.shake(0.8); break;
      case 'held': this.flash(0.2, GOLD); fx.shock(at(p), GOLD, 12, 1, 2); break;
      case 'pickup': { const c = e.kind === 'heal' ? 0x60ff90 : e.kind === 'mote' ? BLUE : GOLD; fx.burst(at(e), { color: c, n: 14, speed: 3, grav: -1, life: 0.6 }); fx.glowAt(at(e), c, 0.7, 0.25, 1.2); break; }
      case 'visit': fx.burst(at(e.m, 1), { color: GOLD, n: 12, speed: 2.5, grav: -1.5, life: 0.8 }); break;
      case 'focus': if (e.ok) { fx.wave(at(p, 1.2), e.perfect ? GOLD : BLUE, 2.5, 0.4, 1.5); fx.burst(at(p, 1.2), { color: BLUE, n: 14, speed: 3, grav: 0 }); } else this.shake(0.15); break;
      case 'right': fx.burst(at(p, 1.5), { color: GOLD, n: 14, speed: 2.5, grav: 0 }); break;
      case 'rallied': fx.wave(at(p, 1), 0x80ffb0, 3, 0.6); fx.burst(at(p, 1), { color: 0x80ffb0, n: 20, speed: 3, grav: -2, life: 0.8 }); break;
      case 'strikeAt': {
        const q = at(e, 0.2), near = clamp(1 - dist2(e, p) / 20, 0.1, 1);
        if (e.kind === 'hands') { fx.puff(q, { n: 10, color: 0x8090b0, size: 1.4, speed: 3 }); fx.shock(at(e), 0x8090ff, e.r * 1.4, 0.5); }
        else fx.explode(q, 0.6);
        this.shake(0.35 * near); break;
      }
      case 'fail': this.shake(0.5); if (H && p.act === 'down') H.play('death', { hold: true, speed: 1.4 }); break;
    }
  }
  // Effects called for by the script.
  stage(g, k) {
    const fx = this.fx, p = g.p, ahead = (d, s = 0) => { const a = p.yaw + s; return V3(p.x + Math.sin(a) * d, p.y + 1.5, p.z + Math.cos(a) * d); };
    switch (k) {
      case 'flash': this.flash(0.7, 0xc0d8ff); break;
      case 'red': this.flash(0.6, 0xff2010); this.hurtV = 0.8; break;
      case 'shake': this.shake(0.7); break;
      case 'rumble': this.rumbleV = 2; break;
      case 'boom': fx.explode(ahead(g.L.ceil ? 6 : 14, rnd(0.8)), g.L.ceil ? 0.7 : 1.6); this.shake(0.7); this.flash(0.3, 0xff8040); break;
      case 'thunder': this.flash(0.8, 0xd0e0ff); this.rumbleV = 1; break;
      case 'dread': this.dreadV = 1; break;
      case 'light': this.flash(0.8, 0xfff0d0); fx.burst(at(p, 1.5), { color: 0xfff0d0, n: 40, speed: 4, grav: -1, life: 1.5 }); break;
      case 'chime': fx.wave(at(p, 1.5), GOLD, 3, 0.8, 1.5); break;
      case 'alarm': this.alarmV = 4; break;
      case 'clash': { const q = ahead(1); fx.burst(q, { n: 24, color: 0xffe0b0, speed: 8 }); fx.glowAt(q, 0xffe0a0, 1, 0.15, 3); this.shake(0.3); break; }
      case 'shot': { const s = g.actors.find(a => a.stance === 'aim' && !a.hidden), a = s ? at(s, 1.4) : ahead(12, 1.2), b = s ? at(g.actors.find(o => o.stance === 'down') || p, 1.3) : ahead(3, -1); fx.beam(a, b, 0xff6040, 0.04, 0.15, 6); fx.glowAt(a, 0xff8050, 0.6, 0.12, 4); this.flash(0.15, 0xff8060); this.shake(0.2); break; }
      case 'fade': this.blackV = 1; break;
    }
  }
  // Carries a figure's stance from the script onto its body. Returns the base clip, if any.
  stance(f, a, talk) {
    const s = a.stance || null, down = s === 'down' || s === 'lie';
    if (f.stance !== s) {
      const was = f.stance; f.stance = s;
      if (down) f.play('death', { hold: true, speed: 1.3, from: s === 'lie' || this.snap ? 2.3 : 0, fade: 0.1 });
      else if (was === 'down' || was === 'lie') f.play('getup', { dur: 1.1, fade: 0.2 });
      if (s === 'sit' && !a.sit) { f.seat ||= instance(this.K.chair); f.seat.position.z = -0.05; f.root.add(f.seat); } else f.seat?.removeFromParent();
    }
    if (!s || down) return null;
    return s === 'sit' && talk ? 'sitTalk' : STANCE[s];
  }
  release(f) { if (f?.human && f.act) { const c = f.act.c; f.act.t = Math.max(0, (c.hit || 0.2) - 0.06); f.act.rate = 1.4; f.act.hold = false; f.sw = 0.25; } }

  // ------------------------------------------------------------------ per frame
  animate(f, a, dt, s) {
    if (!f.human) {
      const sp = f.rider || f; sp.talkT = s.talk ? 1 : 0; if (f.rider) f.rider.voice = s.talk ? this.level : -1;
      f.update(dt, a, this.g.p); return;
    }
    f.root.position.set(a.x, a.y, a.z); f.root.rotation.y = s.yaw ?? a.yaw;
    f.speed = a.speed || 0; f.talkT = s.talk ? 1 : 0; f.voice = s.talk ? this.level : -1; f.lookT = s.look || 0;
    f.set(s.base || f.idle, 0.3);
    if (f.act && f.act.c.name.startsWith('rec') && f.speed > 2) f.stop(0.15);
    f.update(dt);
    if (f.trail) {
      f.sw -= dt;
      if (f.sw > 0 && f.held3) { f.held3.updateWorldMatrix(true, false); f.trail.push(_x.set(0, 0.55, 0).applyMatrix4(f.held3.matrixWorld), _y.set(0, 1.15, 0).applyMatrix4(f.held3.matrixWorld)); }
      f.trail.update(dt);
    }
    if (f.eyes) { f.eyes.talkT = s.talk ? 1 : 0; f.eyes.update(dt, a, this.g.p); }
  }
  bearing(f, l, talking) {
    if (!f.human) return null;
    if (talking) { const b = BEARING[l?.e]; return b && !(b === 'talk2' && f.def.female) ? b : f.def.female ? 'talkF' : 'talk'; }
    return f.idle;
  }

  place(dt) {
    const g = this.g, p = g.p, L = g.L, fx = this.fx, t = this.time, cam = this.R.cam.position;
    const spk = g.speaker(), line = g.line || g.bark, speaking = line && (!line.menu || line.menu === 'quiz') && (!g.talk || g.talk.t < (g.talk.len || g.dur(line)));
    const lookAt = (a, b) => (b && b !== a ? wrap(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw) : 0);
    const adt = g.stopT > 0 ? dt * 0.05 : g.slowT > 0 ? dt * T.slowMoScale : dt;
    const fight = g.fighting;

    const H = this.heroFor(g);
    if (H) {
      this.wield(H, fight || (g.failed && H.arm) || p.drawn ? armOf(g, p.who, 'hero') : p.stance === 'aim' ? 'stunner' : null);
      if (H.wasDown && p.act !== 'down') H.stop(0.2);
      H.wasDown = p.act === 'down';
      if (H.gathering) { if (p.act !== 'charge') { H.gathering = false; if (H.act?.hold) H.stop(0.15); } else if (H.act && H.act.t > (H.act.c.hit || 0.3) * 0.6) H.act.rate = 0; }
      H.gait = p.crouch ? 'sneak' : null;
      H.setPose(p.pose || null);
      const talk = spk === p && speaking, held = this.stance(H, p, talk);
      let base = fight ? 'guard' : held || (p.crouch ? 'crouch' : p.drawn && !talk ? 'guard' : g.talk ? this.bearing(H, line, talk) : H.idle);
      if (g.focus && !p.pose) base = 'cast';
      const tr = !g.talk && g.trial;
      if (tr) base = tr.kind === 'struggle' ? 'push' : tr.kind === 'steady' ? 'cast' : 'crossed';
      H.rate = tr?.kind === 'struggle' ? 0.6 + tr.kick * 2.5 : 1;
      if (p.act === 'charge' && Math.random() < dt * 30) { const a = Math.random() * 6.28; fx.emit(p.x + Math.sin(a) * 0.8, p.y + 0.4 + Math.random() * 1.4, p.z + Math.cos(a) * 0.8, { color: p.full ? 0xffffff : BLUE, i: 4, s0: 0.07, s1: 0, vx: -Math.sin(a) * 2.5, vz: -Math.cos(a) * 2.5, life: 0.3 }); }
      if (fight && p.resolve >= T.resolveMax && !this.noMarks) fx.decal('resolve', p.x, p.y, p.z, 0.8, 0, GOLD, 2);
      this.animate(H, p, adt, { base, talk, look: g.talk && !p.stance ? lookAt(p, spk) : 0 });
      H.root.visible = !this.hideHero && !(g.talk && this.shot && !this.cine && this.blocks(p));
      if (p.speed > 6.5 && L.terrain && !L.walk && Math.random() < dt * 8) fx.puff(at(p, 0.1), { n: 1, size: 0.35, a: 0.18, life: 0.7 });
    }

    const seen = new Set();
    for (const a of g.actors) {
      const f = this.figFor(a); if (!f) continue;
      seen.add(a.id);
      const talk = spk === a && speaking;
      let vis = !a.hidden && !(a.st === 'dead' && a.actT > 6);
      if (vis && a.role !== 'foe' && !g.talk && f.human && Math.hypot(a.x - cam.x, a.z - cam.z) < 1.2) vis = false;
      if (vis && g.talk && this.shot?.subj && f.human && this.shot.subj !== a && Math.hypot(a.x - cam.x, a.z - cam.z) < 1.0) vis = false;
      if (vis && g.talk && this.shot && f.human && this.blocks(a)) vis = false;
      f.root.visible = vis; if (f.eyes) f.eyes.root.visible = vis;
      if (!vis) { if (f.trail) f.trail.mesh.visible = false; continue; }
      const s = { talk, look: g.talk ? lookAt(a, spk || p) : 0 };
      if (f.human) {
        if (a.role === 'foe') {
          this.wield(f, armOf(g, a.who, 'foe', a.type));
          f.gait = a.type === 'som' ? 'shamble' : null;
          s.base = a.st === 'stun' && a.act === 'stun' ? 'dazed' : f.arm === 'stunner' ? (a.st === 'wind' ? 'aim' : 'armed') : a.type === 'som' ? 'dazed' : 'guard';
          if (f.key !== a.key) {
            f.key = a.key;
            if (a.act === 'hurt') f.play(a.key % 2 ? 'hit' : 'hit2', { dur: 0.4 });
            else if (a.act === 'stun') f.play('stagger', { dur: 0.8 });
            else if (a.act === 'down') f.play(a.boss ? 'death' : 'knock', { hold: true });
          }
        } else if (a.role === 'ally') {
          this.wield(f, armOf(g, a.who, 'ally'));
          s.base = f.arm === 'stunner' ? 'armed' : 'guard';
          if (f.key !== a.key) { f.key = a.key; if (a.act === 'shoot') f.play('shoot', { upper: true, dur: 0.4 }); else if (a.act === 'strike') { const [c, n] = CHAIN[a.key % 2]; f.play(c, { hit: 0.1, next: n }); f.sw = 0.3; } }
        } else {
          const arm = CAST[a.who]?.arm;
          this.wield(f, a.role === 'guard' && !a.glance ? 'lance' : a.stance === 'aim' ? 'stunner' : a.drawn || (a.stance === 'guard' && arm && arm !== 'stunner') ? (arm && arm !== 'stunner' ? arm : 'highmatter') : null);
          if (f.wasFoe) { f.stop(0.3); }
          const held = this.stance(f, a, talk);
          if (a.stance === 'down' || a.stance === 'lie') s.look = 0;
          s.base = held || (a.sit ? (talk ? 'sitTalk' : 'sit') : a.role === 'ward' ? 'push' : a.role === 'guard' ? f.idle : a.drawn && !talk ? 'guard' : g.talk || talk ? this.bearing(f, line, talk) : f.idle);
          if (a.role === 'party' && g.kind === 'sneak' && g.phase === 'act') { s.base = 'crouch'; f.gait = 'sneak'; } else f.gait = null;
        }
        f.wasFoe = a.role === 'foe' || a.role === 'ally';
        if (g.talk && this.shot?.subj === a && this.shot.other && !a.fixed && !a.stance) {
          const o = this.shot.other, c = this.shot.pos, to = Math.atan2(o.x - a.x, o.z - a.z), tc = Math.atan2(c.x - a.x, c.z - a.z);
          f.cheat = s.yaw = turn(f.cheat ?? a.yaw, to + wrap(tc - to) * 0.4, 8, dt || 1); s.look = 0;
        } else f.cheat = undefined;
      }
      this.animate(f, a, a.role === 'foe' ? adt * g.foeTime : adt, s);
      if (a.st === 'dead' && a.actT > 5 && f.human) f.root.position.y -= (a.actT - 5) * 0.6;
      if (a.role === 'foe' && a.st === 'wind') this.telegraph(a, f);
      if (a.role === 'foe' && a.open > 0 && a.st === 'stun') fx.decal('o' + a.id, a.x, a.y, a.z, a.D.r + 0.5, 0, GOLD, 2);
      if (a.role === 'guard') {
        const c = a.gs === 'look' ? RED : a.gs === 'warn' ? AMBER : 0x6080a0;
        if (a.glance) { if (a.gs !== 'away') fx.decal('g' + a.id, a.x, a.y, a.z, 2, g.alert, c); }
        else { const r = T.guardSightM; fx.decal('g' + a.id, a.x + Math.sin(a.yaw) * r / 2, a.y, a.z + Math.cos(a.yaw) * r / 2, r * 0.33, a.sees ? 1 : g.alert, c, 1, a.yaw, r); }
      }
      if (a.role === 'ward') fx.decal('ward', a.x, a.y, a.z, 1.4, 0, 0x60c0ff, 2);
    }
    for (const [id, f] of this.figs) if (!seen.has(id)) { if (f) this.drop(f); this.figs.delete(id); }

    for (const e of this.extras) {
      const f = e.f, d = Math.hypot(e.x - cam.x, e.z - cam.z);
      f.root.visible = d < 90 && d > 1 && !(fight && e.roam) && !(g.talk && this.shot && (d < 3 || this.blocks(e))); if (!f.root.visible) continue;
      if (e.duel) {
        e.t += dt; const k = Math.floor(e.t / 1.3);
        if (k !== e.k) { e.k = k; const [c, n] = CHAIN[k % 2]; f.play(c, { hit: 0.2, next: n }); f.sw = 0.4; }
        f.set('guard');
      } else if (e.roam) {
        const dx = e.tx - e.x, dz = e.tz - e.z, dd = Math.hypot(dx, dz);
        if (dd < 0.3) { e.speed = damp(e.speed, 0, 8, dt); e.wait -= dt; if (e.wait < 0) { e.wait = 3 + Math.random() * 6; const q = L.confine({ x: e.hx + rnd(6), z: e.hz + rnd(8) }, 0.6); if (g.clear(e, q)) { e.tx = q.x; e.tz = q.z; } } }
        else { e.speed = damp(e.speed, 1.3, 4, dt); const st = Math.min(dd, e.speed * dt); e.x += dx / dd * st; e.z += dz / dd * st; e.yaw = turn(e.yaw, Math.atan2(dx, dz), 5, dt); }
      }
      e.acc += dt; if (e.acc < 0.066 && dt > 0 && d > 28) continue;
      this.animate(f, { x: e.x, y: L.ground(e.x, e.z), z: e.z, yaw: e.yaw, speed: e.speed }, e.acc, { base: e.duel ? 'guard' : f.idle }); e.acc = 0;
    }

    // markers, pickups, hazards
    const live = new Set(), obj = (id, make) => { live.add(id); let o = this.objs.get(id); if (!o) { o = make(); this.objs.set(id, o); } return o; };
    const show = !this.noMarks && !g.talk && !g.done && !g.failed;
    for (const m of g.marks) {
      const id = 'm' + g.si + ':' + m.i, c = m.kind === 'look' ? 0x60c8ff : GOLD, clue = CLUES[m.prop];
      if (clue && this.K[clue]) {
        const o = obj(id, () => { const q = this.prop(clue, 1.15); q.position.set(m.x, m.y, m.z); q.rotation.y = Math.atan2(p.x - m.x, p.z - m.z); return q; });
        if (m.prop === 'holo') o.rotation.y = t * 0.3;
        if (!m.done) {
          if (show) fx.decal(id, m.x, m.y, m.z, 1.2, 0, c, 2);
          if (Math.random() < dt * 6) fx.emit(m.x + rnd(0.5), m.y + 0.6 + Math.random(), m.z + rnd(0.5), { color: c, i: 3, s0: 0.06, s1: 0, vy: 0.5, life: 1 });
        }
        continue;
      }
      if (m.done || m.hidden) continue;
      if (show) fx.decal(id, m.x, m.y, m.z, m.kind === 'go' ? 2 : 1.2, 0, c, 2);
      if (m.kind === 'go') { const o = obj(id, () => this.own(new THREE.CylinderGeometry(0.3, 0.6, 8, 12, 1, true), beamMaterial(c, 0.5))); o.position.set(m.x, m.y + 4, m.z); o.visible = show; o.material.uniforms.uA.value = 0.5 * clamp((dist2(m, p) - 2) / 8, 0, 1); }
      if (m.kind === 'look' && !m.npc) { const o = obj(id, () => this.prop('shard', 0.9)); o.position.set(m.x, m.y + 1.3 + Math.sin(t * 2 + m.i) * 0.1, m.z); o.rotation.y = t * 1.5; o.visible = !this.noMarks; }
    }
    for (const k of g.pickups) {
      if (k.got) continue;
      const o = obj('k' + k.id, () => (k.kind === 'heal' ? this.own(this.glowGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 3, 1.2) })) : this.prop(k.kind === 'mote' ? 'mote' : 'shard', k.kind === 'mote' ? 1.6 : 0.6)));
      if (k.kind === 'heal') { o.userData.own = false; o.scale.setScalar(0.16); }
      o.visible = !this.noMarks || k.kind === 'mote'; o.position.set(k.x, k.y + Math.sin(t * 2 + k.id) * 0.12, k.z); o.rotation.y = t * 1.8 + k.id;
      if (o.visible && Math.random() < dt * 5) fx.emit(k.x + rnd(0.3), k.y + rnd(0.3), k.z + rnd(0.3), { color: k.kind === 'heal' ? 0x60ff90 : k.kind === 'mote' ? BLUE : GOLD, i: 3, s0: 0.05, s1: 0, vy: 0.4, life: 0.8 });
    }
    for (const h of g.hazards) {
      const u = clamp(h.t / h.warn, 0, 1);
      if (!h.hit) fx.decal('h' + h.id, h.x, h.y, h.z, h.r, u, h.kind === 'hands' ? 0x8090ff : RED);
      if (h.kind === 'hands') { const o = obj('h' + h.id, () => this.prop('hand', 1.6)); const k = h.hit ? 1 - (h.t - h.warn) / 0.6 : u * 0.3; o.position.set(h.x, h.y - 3 + k * 3, h.z); o.rotation.y = h.id; }
      else if (!h.hit && Math.random() < dt * 20) fx.emit(h.x + rnd(h.r * 0.7), h.y + 0.1, h.z + rnd(h.r * 0.7), { color: 0xff7030, i: 5, s0: 0.08, s1: 0, vy: 3, life: 0.4 });
    }
    for (const [id, o] of this.objs) if (!live.has(id)) { this.root.remove(o); if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); this.objs.delete(id); }
    if (dt > 0) for (const b of g.bolts) { const q = at(b); fx.beam(V3(b.x - b.vx * 0.05, b.y - b.vy * 0.05, b.z - b.vz * 0.05), q, 0xff4020, 0.04, 0.04, 4); fx.glowAt(q, 0xff5030, 0.25, 0.04, 3); }
    this.placePeers(g, dt);
    this.focus.set(p.x, p.y, p.z);
  }
  telegraph(a, f) {
    const fx = this.fx, u = clamp(a.stT / a.wind, 0, 1), id = 'f' + a.id;
    if (a.mv === 'slam' || a.mv === 'quake' || a.mv === 'sweep') fx.decal(id, a.tx, this.g.L.ground(a.tx, a.tz), a.tz, a.rad, u, RED);
    else if (a.mv === 'charge') fx.decal(id, a.x + Math.sin(a.yaw) * a.len / 2, a.y, a.z + Math.cos(a.yaw) * a.len / 2, a.D.r + 0.6, u, RED, 1, a.yaw, a.len);
    else if (a.mv === 'barrage') fx.glowAt(at(a, f.height), RED, 0.4 + u, 0.05, 3);
    else if (a.mv === 'shoot') { const q = at(a, 1.4); fx.glowAt(q, RED, 0.15 + u * 0.3, 0.05, 3); if (u > 0.4) fx.beam(q, at(this.g.p, 1.1), RED, 0.006, 0.03, 1); }
    else { fx.decal(id, a.x, a.y, a.z, a.D.r + 0.7, u, AMBER); fx.glowAt(at(a, f.height + 0.3), AMBER, 0.12 + u * 0.16, 0.05, 1.6); }
  }
  placePeers(g, dt) {
    const live = new Set();
    for (const pr of this.peers) {
      if (g.talk) break;
      live.add(pr.id);
      let f = this.peerFigs.get(pr.id);
      if (!f) {
        const body = pr.id % 2 ? 'merc' : 'merc2';
        if (!LIB.bodies.has(body)) { loadBody(body).catch(() => {}); continue; }
        f = this.figure(body); f.pa2 = -1; this.peerFigs.set(pr.id, f);
      }
      this.wield(f, g.fighting ? (g.spar ? 'practice' : 'ceramic') : null);
      if (f.pa2 !== pr.a) { f.pa2 = pr.a; if (pr.a === ACT.strike) { f.swings = (f.swings || 0) + 1; f.play(CHAIN[f.swings % 2][0], { dur: 0.4 }); f.sw = 0.3; } else if (pr.a === ACT.roll) f.play('roll', { dur: 0.45 }); else if (pr.a === ACT.down) f.play('knock', { hold: true }); else if (f.act?.hold) f.stop(); }
      const y = g.L.ground(pr.x, pr.z);
      this.animate(f, { x: pr.x, y, z: pr.z, yaw: pr.yaw, speed: pr.speed }, dt, { base: pr.a === ACT.crouch ? 'crouch' : pr.a === ACT.talk ? 'talk' : f.arm ? 'guard' : f.idle });
      this.fx.decal('peer' + pr.id, pr.x, y, pr.z, 0.7, 0, 0xff5050, 2);
    }
    for (const [id, f] of this.peerFigs) if (!live.has(id)) { this.drop(f); this.peerFigs.delete(id); }
  }

  // ------------------------------------------------------------------ camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.3, 1.1); this.lookT = 0; }
  clampCam(from, to) {
    const L = this.g.L;
    if (L.ceil) to.y = Math.min(to.y, L.ceil - 0.35);
    const inside = q => {
      if (L.roomSize) { const r = L.roomSize; return Math.abs(q.x) < r.w / 2 - 0.6 && Math.abs(q.z - r.cz) < r.d / 2 - 0.6; }
      if (L.circle && L.ceil) return Math.hypot(q.x, q.z) < L.circle + 0.2;
      return true;
    };
    const d = from.distanceTo(to), n = Math.ceil(d / 0.3), q = V3();
    for (let i = 1; i <= n; i++) {
      q.lerpVectors(from, to, i / n);
      let hit = !inside(q);
      if (!hit && q.y - from.y < 3 && !L.ordered) for (const s of L.solids) {
        if (s.top !== undefined) { // clutter only matters when the lens would end up inside it
          const dx = q.x - s.x, dz = q.z - s.z;
          if (q.y < s.top + 0.2 && Math.abs(dx * s.c - dz * s.s) < s.hw + 0.35 && Math.abs(dx * s.s + dz * s.c) < s.hd + 0.35) { hit = true; break; }
          continue;
        }
        if (s.r !== undefined ? s.r < 2 : Math.min(s.hw, s.hd) < 1.4 && Math.max(s.hw, s.hd) < 3) continue;
        if (s.r !== undefined && Math.hypot(from.x - s.x, from.z - s.z) < s.r + 0.3) continue; // seated on a dais
        const dx = q.x - s.x, dz = q.z - s.z;
        if (s.r !== undefined ? dx * dx + dz * dz < (s.r + 0.3) ** 2 : Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd) { hit = true; break; }
      }
      if (hit) { to.lerpVectors(from, to, Math.max(0.12, (i - 1.5) / n)); break; }
    }
    const gy = (L.walk || L.terrain || L.ceil ? L.ground(to.x, to.z) : -1e9) + 0.35; if (to.y < gy) to.y = gy;
    return to;
  }
  hOf(a) { const f = a === this.g.p ? this.hero : this.figs.get(a.id); return (f?.height || 1.75) * (a.stance === 'down' || a.stance === 'lie' ? 0.3 : a.stance === 'kneel' ? 0.68 : a.sit || a.stance === 'sit' ? 0.72 : 1); }

  // Whether a bystander stands between the camera and what the shot is about.
  blocks(a) {
    const S = this.shot; if (this.cine || S.subj === a || S.set?.has(a) || (!S.subj && !S.set)) return false;
    const c = S.pos, vx = S.look.x - c.x, vz = S.look.z - c.z, l2 = vx * vx + vz * vz || 1, u = ((a.x - c.x) * vx + (a.z - c.z) * vz) / l2;
    if (u < 0 || u > (S.set ? 0.85 : 0.7)) return false;
    return Math.hypot(c.x + vx * u - a.x, c.z + vz * u - a.z) < (S.set ? 1.3 : 0.55);
  }

  // A framed shot of whoever is speaking.
  talkShot(g) {
    const p = g.p, tk = g.talk, key = tk.i;
    if (this.shot?.key === key && this.shot.talk === tk) return this.shot;
    const L = g.L, i = tk.i + g.si, portrait = this.w < this.h;
    let subj = g.speaker();
    // arriving somewhere grand, the first words are heard over the view
    if (subj === p && L.vista && tk.i === 0 && g.visits === 0 && !tk.q[0].menu && !g.actors.some(a => !a.hidden && dist2(a, p) < 10)) subj = null;
    // a line that stages something is shown happening
    const staged = (tk.q[tk.i].cues || []).filter(c => c.cue && !['leave', 'nod', 'shake', 'shrug'].includes(c.cue)).map(c => (c.who === p.who ? p : g.find(c.who))).filter(Boolean);
    const group = staged.length > 1;
    if (group) subj = null; else if (staged.length && (!subj || tk.q[tk.i].menu)) subj = staged[0];
    const cast = g.actors.filter(a => a.st !== 'dead' && !a.hidden && this.figs.get(a.id) && dist2(a, p) < 40);
    const near = cast.filter(a => dist2(a, p) < 10);
    const other = subj === p ? (g.goal?.npc && cast.includes(g.goal.npc) ? g.goal.npc : this.lastOther && cast.includes(this.lastOther) ? this.lastOther : near[0] || cast[0] || (staged.length ? { x: p.x + Math.sin(p.yaw) * 3, y: p.y, z: p.z + Math.cos(p.yaw) * 3 } : null)) : p;
    if (subj && subj !== p) this.lastOther = subj;
    const fig = subj && subj !== p ? this.figs.get(subj.id) : null;
    let pos, look, fov = 40;
    const big = !staged.length && cast.find(a => a.who === 'brethren');
    if (fig instanceof Brethren || (big && !subj)) {
      const b = big || subj, a = (i % 2 ? 0.35 : -0.3);
      pos = V3(p.x + Math.sin(a) * 9, p.y + 2.5 + (i % 3), p.z + 7); look = V3(b.x, b.y + 11, b.z); fov = 55; subj = null;
    } else if (subj && other && (i % 5 !== 4 || tk.q[tk.i].menu || staged.length) && (subj === p || fig)) {
      const face = Math.atan2(other.x - subj.x, other.z - subj.z), sgn = g.si % 2 ? 1 : -1;
      const h = this.hOf(subj), full = (subj === p ? this.hero : fig)?.height || 1.75, k0 = fig instanceof Walker ? 2.6 : Math.max(0.85, full / 1.75), posed = subj.stance || subj.drawn;
      const dist = ((portrait ? 2.7 : 2.5) + (i % 3) * 0.35) * k0 * (posed ? 1.3 : 1) + (subj.fixed ? 1.2 : 0), eye = at(subj, Math.max(0.8, h * 0.9));
      let best = -1e9;
      const offs = subj.stance === 'aim' || subj.drawn ? [0.9, 1.2, -0.9, -1.2, 0.6] : [0.45, 0.75, -0.45, 0.2, -0.75, 1.1];
      for (const off of offs) for (const k of [1, 0.75]) {
        const a = face + off * sgn, want = at(subj, Math.max(1.3, h * 0.93)).add(V3(Math.sin(a) * dist * k, 0, Math.cos(a) * dist * k)), q = this.clampCam(eye, want.clone());
        let sc = -Math.abs(off - offs[0]) * 2 - (k < 1 ? 0.6 : 0) - want.distanceTo(q) * 4;
        for (const o of [p, ...near]) {
          if (o === subj) continue;
          const vx = q.x - subj.x, vz = q.z - subj.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - subj.x) * vx + (o.z - subj.z) * vz) / l2, 0, 1.3);
          const gap = Math.hypot(subj.x + vx * u - o.x, subj.z + vz * u - o.z); if (gap < 0.7) sc -= (0.7 - gap) * 6;
        }
        if (sc > best) { best = sc; pos = q; }
      }
      look = at(subj, h * (tk.q[tk.i].menu ? (portrait ? 0.55 : 0.82) : portrait ? 0.78 : 0.8) - (posed ? 0.1 : 0)); fov = 38;
    } else {
      const prev = this.shot;
      if (!group && prev && prev.talk === tk && !prev.subj && !subj && tk.i % 3) return Object.assign(prev, { key });
      const set = group ? staged : [p, ...near];
      const c = V3(); for (const a of set) c.add(at(a)); c.divideScalar(set.length);
      const spread = Math.max(1.5, ...set.map(a => Math.hypot(a.x - c.x, a.z - c.z)));
      const scenic = L.vista || !L.ceil || (L.roomSize && L.roomSize.d >= 30) || dist2(L.focus, p) > 14;
      if (!group && ((!subj && scenic && i % 2 === 0) || (!near.length && scenic)) && dist2(L.focus, p) > 6) {
        const f = at(L.focus), dir = f.clone().sub(at(p)).setY(0).normalize(), side = i % 4 < 2 ? 1.6 : -1.6;
        pos = at(p, 2.0).addScaledVector(dir, -5).add(V3(dir.z * side, 0, -dir.x * side)); this.clampCam(at(p, 1.6), pos);
        look = at(p, 2).addScaledVector(dir, 20); look.y = lerp(p.y + 2, f.y * Math.min(1, 20 / Math.max(20, dist2(f, p))) * 1.5, 0.5); fov = 55;
      } else {
        // stand with the heart of the place behind the speakers
        const away = dist2(L.focus, c) > 4 ? Math.atan2(c.x - L.focus.x, c.z - L.focus.z) : this.yaw + Math.PI;
        const r = spread * (portrait ? 2.4 : 1.7) + 2.8, a = group ? Math.atan2(set[1].x - set[0].x, set[1].z - set[0].z) + 1.3 : away + [0.5, -0.6, 1.1][i % 3];
        let best = -1e9;
        for (let j = 0; j < 8; j++) { const b = a + j * 0.785, q = this.clampCam(c.clone().setY(c.y + 1.5), V3(c.x + Math.sin(b) * r, c.y + 2 + (i % 2) * 0.5, c.z + Math.cos(b) * r)), d = q.distanceTo(c) - Math.abs(wrap(b - a)) * (group ? 0.6 : 1.2); if (d > best) { best = d; pos = q; } }
        look = V3(c.x, c.y + (portrait ? 0.6 : group ? 0.8 : 1.1), c.z); fov = 50;
      }
      subj = null;
    }
    // choices stand at the right of a wide screen, so the subject moves left
    if (tk.q[tk.i].menu && !portrait && this.w >= 560) {
      const dir = look.clone().sub(pos), d = dir.length(), right = V3().crossVectors(dir.normalize(), V3(0, 1, 0)).normalize();
      look.addScaledVector(right, d * Math.tan(fov * Math.PI / 360) * (this.w / this.h) * 0.4);
    }
    this.shot = { key, talk: tk, pos, look, fov, subj, other, t: 0, set: group ? new Set(staged) : null };
    this.snap = true;
    return this.shot;
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = g.L, portrait = this.w < this.h;
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = 1000, dof = 0, roll = 0, deep = 0;
    this.lookT += dt;
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (g.talk) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(0.1, s.t * 0.01) * this.opts.motion); look = s.look; fov = s.fov * (portrait ? (s.subj ? 1.15 : 1.3) : 1); k = 6;
      if (s.subj) { dof = T.dofTalk; this.dofAt = pos.distanceTo(look); } else { dof = T.dofPlay; deep = 1; this.dofAt = Math.min(pos.distanceTo(look), 8); }
    } else {
      const fight = g.fighting, boss = fight && g.foes.find(f => f.boss && f.st !== 'dead');
      if (this.autoYaw != null) this.yaw = turn(this.yaw, this.autoYaw, 5, dt);
      else if (this.lookT > T.camAutoDelayS) {
        if (fight) { const f = g.nearest(p); if (f && dist2(f, p) > 1.2) this.yaw = turn(this.yaw, Math.atan2(f.x - p.x, f.z - p.z) + (dist2(f, p) < 6 ? 0.35 : 0), T.camAutoPerS * 1.3, dt); }
        else if (p.speed > 2 && Math.abs(wrap(p.yaw - this.yaw)) < 2) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.5, dt);
      }
      const small = g.pace === T.indoorMps;
      const dist = (boss && boss.D.r > 1 ? T.camBossDistM : fight ? T.camFightDistM : g.kind === 'escape' || g.kind === 'chase' ? 5 : T.camDistM) * (small && !fight ? 0.85 : 1) * (portrait ? 1.3 : 1) * this.zoom;
      const h = (this.hero?.height || 1.75) * 0.88, fx_ = Math.sin(this.yaw), fz = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const sh = (fight ? (boss ? 1.1 : 0.6) : T.camShoulderM) * (portrait ? 0.5 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx_ * sh);
      if (boss) tgt.lerp(at(boss, boss.D.r > 1 ? 2.4 : h), boss.D.r > 1 ? 0.4 : 0.15);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 16, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 16, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = V3(this.pivot.x - fx_ * cp * dist, this.pivot.y + sp * dist + 0.25, this.pivot.z - fz * cp * dist);
      this.clampCam(this.pivot, pos);
      look = V3(this.pivot.x + fx_ * 4, this.pivot.y - sp * 4 + 0.3, this.pivot.z + fz * 4);
      if (p.speed > 6.8) fov += T.sprintFovDeg * this.opts.motion;
      fov -= this.kickV * 5 * this.opts.motion;
      if (g.trial && !portrait) { const off = g.board ? 1.6 : 0.9; look.x -= fz * off; look.z += fx_ * off; pos.x -= fz * off * 0.5; pos.z += fx_ * off * 0.5; }
      else if (g.trial) look.y -= g.board ? 1.2 : 0.6;
      if (this.hero) this.hero.root.visible = !this.hideHero && pos.distanceTo(this.pivot) > 0.9;
      if (g.done || g.focus || g.trial) this.yaw += dt * 0.12 * this.opts.motion;
      dof = fight ? T.dofFight : T.dofPlay; deep = 1; this.dofAt = pos.distanceTo(this.pivot);
    }
    if (!g.talk && this.shot) { this.shot = null; this.snap = true; if (!this.cine) { this.yaw = p.yaw; this.pivot = null; return this.camera(dt); } }
    if (this.snap) { this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const t = this.time * 30, m = T.shakeM * s; cam.position.x += Math.sin(t * 1.1) * m; cam.position.y += Math.sin(t * 1.3 + 1) * m; cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.dof = damp(this.dof, dof, 8, dt); this.dofDeep = damp(this.dofDeep, deep, 8, dt);
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    this.place(dt); this.camera(dt);
    const R = this.R, G = R.post.grade, fl = this.opts.flash;
    this.sc.update(dt, this.time, this.focus);
    this.fx.update(g.stopT > 0 ? dt * 0.1 : dt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2.5);
    const low = g.p.hp < 30 && !g.done && !g.talk ? 0.25 + 0.1 * Math.sin(this.time * 5) : 0;
    this.kickV = Math.max(0, this.kickV - dt * 3); this.dreadV = Math.max(0, this.dreadV - dt * 0.3); this.blackV = Math.max(0, this.blackV - dt * 0.5);
    if (this.rumbleV > 0) { this.rumbleV -= dt; this.trauma = Math.max(this.trauma, 0.35 * Math.min(1, this.rumbleV)); }
    this.alarmV = Math.max(0, this.alarmV - dt);
    const alarm = this.alarmV > 0 ? (0.5 + 0.5 * Math.sin(this.alarmV * 10)) * 0.35 * Math.min(1, this.alarmV) : 0;
    this.dimV = damp(this.dimV, g.dim ? 0.72 : 0, 2.5, dt);
    this.shiftV = damp(this.shiftV, g.quietT > 0 ? -1 : g.perfectT > 0 || g.slowT > 0 ? 0.5 : this.dreadV > 0 ? -0.7 * Math.min(1, this.dreadV * 2) : 0, 8, dt);
    G.uShift.value = Math.abs(this.shiftV) < 0.01 ? 0 : this.shiftV;
    G.uFx.value.set(0, Math.max(this.hurtV * 0.8, low, alarm) * fl, this.flashV * fl * 0.6, Math.max(this.fade, this.dimV, Math.min(1, this.blackV * 1.5)));
    G.uDof.value.set(this.dofAt, this.dof, this.dofDeep);
    R.render(dt, this.focus);
  }
  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
