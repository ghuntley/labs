// Draws a Game: scenery, cast, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer, QUALITY, LEVELS } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery, beamMaterial, glowMat, cu } from './gfx/scenery.js';
import { makeLight, makeWave, makeStrike, makeGate, makeCloud, setAlpha } from './gfx/spells.js';
import { BattleView, BATTLE_MODELS, bodiesFor } from './gfx/battleview.js';
import { FleetView, FLEET_MODELS } from './gfx/fleetview.js';
import { model, instance } from './gfx/kit.js';
import { tex } from './gfx/assets.js';
import { decalMaterial } from './gfx/decals.js';
import { loadBody, loadClips, Figure } from './gfx/actors.js';
import { U } from './gfx/materials.js';
import { FACE, INNER, dress, colorsOf } from './cast.js';
import { lookFor } from './looks.js';
import { buildLayout } from './places.js';
import { modelsIn } from './sim.js';
import { T, FEEL } from './tuning.js';
import { peerColor } from './net.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng, smooth } from './util.js';

export { QUALITY, LEVELS };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const GOLD = 0xffc860, BLUE = 0x80c0ff;
const THEME = { light: { pick: 0xffd890, haz: 0x9060ff }, resist: { pick: 0xffe0a0, haz: 0xff7030 } };
const IN_GAME = new Set(['gameStart', 'note', 'beat', 'pick', 'won', 'strike', 'gate']);
const MAGIC = new Set(['tower', 'giant', 'fairy']);

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.sc = this.home = new Scenery(this.R, this.fx); this.away = null;
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.yaw = Math.PI; this.pitch = 0.2; this.lookT = 9; this.zoom = 1;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.fov = T.fovDeg;
    this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.fade = 1; this.time = 0; this.dof = 0; this.dofAt = 5; this.slow = 0;
    this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.peerFigs = new Map(); this.peers = []; this.wisps = [];
    this.K = {}; this.B = {}; this.gen = 0; this.mouth = null; this.sub = null;
    this.orbGeo = new THREE.IcosahedronGeometry(1, 2);
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; }
  setQuality(l) { this.R.setQuality(l); this.fx.k = this.R.q.fx; if (this.sc.env && this.sc.root) { const G = this.R.post.grade; this.sc.base.fog.copy(G.uFog.value); this.sc.base.hemi = this.R.hemi.intensity; } }
  // How fast the world should run: a beat of slow motion on decisive moments.
  get timeScale() { return this.slow > 0 && FEEL.slowmo ? lerp(1, 0.35, Math.min(1, this.slow * 2.5)) : 1; }

  // ------------------------------------------------------------------ loading
  async preload(g) {
    const set = g.scene.set, bodies = new Set(), kits = new Set(), jobs = [];
    if (!g.o.vision && !g.scene.match) for (const [w, m] of modelsIn(g.scene)) bodies.add(dress(w, m, set).body);
    for (const c of g.L.crowd) bodies.add(c.model);
    for (const s of g.scene.steps) {
      if (s.k !== 'game') continue;
      if (s.engine === 'battle') { BATTLE_MODELS.forEach(k => kits.add(k)); bodiesFor(s.cfg.m).forEach(b => bodies.add(b)); jobs.push(decalMaterial().then(m => { this.decalMat = m; })); }
      if (s.engine === 'fleet') { FLEET_MODELS.forEach(k => kits.add(k)); if (s.cfg.m === 'final') for (const n of ['homeworld', 'earthclouds']) jobs.push(tex(`tex/${n}.webp`, { clampV: true }).then(t => { this.K[n] = t; })); }
      if (s.engine === 'arena') kits.add(s.cfg.theme === 'resist' ? 'rock3' : 'wolf');
      if (s.engine === 'fly' && s.cfg.craft) { kits.add('copter'); kits.add('rotor'); }
      else if (s.engine === 'fly') jobs.push(tex('tex/puffs.webp', { srgb: false, repeat: false, clampV: true }).then(t => { this.K.puffs = t; }));
    }
    await Promise.all([loadClips(), ...jobs, ...[...bodies].map(async b => { this.B[b] = await loadBody(b); }), ...[...kits].map(async k => { this.K[k] = await model(k); })]);
  }
  async load(g) {
    const gen = ++this.gen, alive = () => gen === this.gen;
    const pre = this.preload(g); pre.catch(() => {});
    this.clear();
    if (g.L.stage) { // a second world visited from inside this one
      const [set, look] = g.L.stage.split('.'), away = new Scenery(this.R, this.fx);
      if (!await away.build(buildLayout(set, look), lookFor(set, look), look, alive)) { away.dispose(); return false; }
      away.root.visible = false; this.away = away;
    }
    if (!await this.home.build(g.L, lookFor(g.scene.set, g.st.look), g.st.look, alive)) return false;
    await pre;
    if (!alive()) return false;
    this.setup(g);
    if (this.sc !== this.home) await this.switching;
    return true;
  }
  // Carry on in the same world with a fresh round.
  adopt(g) { this.clearGame(); this.sub?.dispose(); this.sub = null; this.g = g; this.trauma = this.hurtV = this.flashV = this.slow = 0; this.snap = true; this.syncGame(g); }
  clear() {
    this.sub?.dispose(); this.sub = null;
    for (const f of this.figs.values()) f.dispose();
    for (const e of this.crowd) e.f.dispose();
    this.figs.clear(); this.crowd = []; this.peerFigs.clear(); this.objs.clear();
    if (this.root) { this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); }); this.R.scene.remove(this.root); this.root = null; }
    if (this.away) { this.away.dispose(); this.away = null; }
    this.sc = this.home;
    this.g = null; this.craft = null; this.fight = null;
  }
  own(geo, mat, parent = this.root) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; }
  glow(color, i = 4, o = {}) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), ...o }); }
  orb(color, r, i = 3, parent = this.root) { const m = new THREE.Mesh(this.orbGeo, this.glow(color, i)); m.userData.ownMat = true; m.scale.setScalar(r); parent.add(m); return m; }
  figure(id, modelName, extra = {}, parent = this.root) {
    const d = dress(id, modelName, this.g.scene.set), def = this.B[d.body] || this.B[modelName]; if (!def) return null;
    const o = { ...d, ...extra }; if (o.army) o.colors = colorsOf(o.army);
    const f = new Figure(def, o); f.id = id; f.dis = 0; f.model = modelName; parent.add(f.root); return f;
  }
  prop(name, s = 1, parent = this.root) { const o = instance(this.K[name]); o.scale.setScalar(s); parent.add(o); return o; }

  setup(g) {
    this.g = g; const L = g.L, r = rng(L.seed + 7);
    this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.time = 0; this.trauma = this.hurtV = this.flashV = this.slow = 0; this.snap = true; this.shot = null;
    this.warp = 0; this.fadeT = -1; this.darkV = g.st.dark; this.frostV = 0; this.warmV = 0; this.chillV = 0; this.dip = 0;
    this.shiftX = this.shiftY = 0; this.yaw = g.p.yaw; this.pitch = 0.2; this.lookT = 9; this.fov = T.fovDeg; this.gshot = null; this.side = r() < 0.5 ? 1 : -1;
    this.R.post.grade.uEdge.value.setRGB(0.5, 0.03, 0.05);
    for (const [t, on] of Object.entries(g.st.tags)) this.sc.show(t, on);
    if (!g.o.vision && !g.scene.match) for (const a of g.actors) this.figFor(a);
    const budget = Math.min(1, Math.max(0.25, this.R.q.density));
    L.crowd.forEach((c, i) => {
      if (!c.keep && (i * 0.618) % 1 >= budget) return;
      const f = this.figure('x' + i, c.model, { scale: c.scale, tint: c.tint, army: c.army, idle: c.idle, seed: r() * 10, shadow: this.R.q.density > 0.7 });
      if (f) this.crowd.push({ ...c, f, acc: 0 });
    });
    // a soft contact shadow under each figure
    this.blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP; void main(){ gl_FragColor=vec4(0.,0.,0.,(1.-smoothstep(.1,1.,length(vP)))*.45); }' });
    this.blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const keep = new THREE.Object3D(); keep.geometry = this.blobGeo; keep.material = this.blobMat; keep.userData.own = keep.userData.ownMat = true; this.root.add(keep);
    this.syncGame(g);
    this.place(0); this.camera(0);
    for (let i = 0; i < 10; i++) { this.fx.update(0.15); this.sc.update(0.15, this.time); }
  }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (f && f.model !== a.model) { f.dispose(); f.blob?.removeFromParent(); this.figs.delete(a.id); f = null; }
    if (!f && !a.hidden) { f = this.figure(a.id, a.model); if (f) this.figs.set(a.id, f); }
    return f;
  }
  makeWisp(color, r) {
    const o = new THREE.Group(); this.root.add(o); this.orb(color, r * 0.28, 3, o);
    const h = this.own(new THREE.SphereGeometry(r * 1.6, 16, 12), glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,2.5)*uA,1.); }', cu(color, 0.8), { side: THREE.FrontSide }), o);
    o.userData.h = h; return o;
  }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = 0xffffff) { this.flashV = Math.max(this.flashV, n); this.R.post.grade.uFlashCol.value.set(c); }
  sparkle(p, color = GOLD, n = 30, r = 0.6) {
    for (let i = 0; i < n * this.fx.k; i++) this.fx.emit(p.x + rnd(r), p.y + Math.random() * 1.9, p.z + rnd(r), { color, i: 4, s0: 0.06, s1: 0, vx: rnd(0.6), vy: 0.3 + Math.random(), vz: rnd(0.6), life: 0.8 + Math.random() * 0.8, drag: 1 });
    this.fx.glowAt(V3(p.x, p.y + 1, p.z), color, 1.6, 0.5, 1.5);
  }
  async relight(look) {
    const g = this.g; this.dip = 1;
    await this.home.setLook(lookFor(g.scene.set, look), look).catch(() => {});
  }
  // Battles and simulations bring their own renderer.
  syncGame(g) {
    const G = g.game, want = G && (G.kind === 'battle' || G.kind === 'fleet') ? G : null;
    if ((this.sub?.G || null) === want) return;
    this.sub?.dispose(); this.sub = null;
    const to = want && this.away ? this.away : this.home;
    if (to !== this.sc) {
      this.sc.root.visible = false; to.root.visible = true; this.sc = to; this.fx.clear();
      if (to === this.home) for (const e of g.L.emitters) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
      this.R.setLights(to.lights); this.switching = to.setLook(to.env, to.look).catch(() => {});
      this.warp = 1; this.dip = 0.8;
    }
    if (want) { this.sub = want.kind === 'battle' ? new BattleView(this, want) : new FleetView(this, want); if (want.kind === 'fleet') this.warp = Math.max(this.warp, 0.6); }
    this.snap = true;
  }
  fighters(g) {
    const G = g.game, o = G?.cfg.fight && g.byId[G.cfg.fight]; if (!o) return null;
    const p = g.p, d = dist2(p, o) || 1, cx = (p.x + o.x) / 2, cz = (p.z + o.z) / 2, ux = (o.x - p.x) / d, uz = (o.z - p.z) / d, gap = 0.55;
    return { o, me: { x: cx - ux * gap, z: cz - uz * gap, yaw: Math.atan2(ux, uz) }, foe: { x: cx + ux * gap, z: cz + uz * gap, yaw: Math.atan2(-ux, -uz) }, mid: V3(cx, p.y + 1, cz) };
  }

  handle(g, e) {
    if (this.g !== g) return;
    const fx = this.fx, p = g.p, G = g.game;
    if (!G && IN_GAME.has(e.type)) return;
    if (e.type === 'gameStart' || e.type === 'gameEnd') { this.clearGame(); this.syncGame(g); this.fight = e.type === 'gameStart' ? this.fighters(g) : null; }
    else if (this.sub) {
      this.sub.handle(e);
      if (e.type === 'lost') { this.shake(0.5); this.hurtV = 1; }
      if (e.type === 'courage') fx.wave(at(p, 0), 0x80ffc0, G.kind === 'fleet' ? 14 : 4, 0.7);
      return;
    }
    const F = this.fight;
    switch (e.type) {
      case 'show': { const f = this.figFor(e.a); if (f) { f.init = false; if (MAGIC.has(g.scene.set)) f.dis = 1; else { this.dip = Math.max(this.dip, 0.5); this.snap = true; this.shot = null; } } break; }
      case 'hide': { const f = this.figs.get(e.a.id); if (f) { if (MAGIC.has(g.scene.set)) f.leaving = true; else { this.dip = Math.max(this.dip, 0.5); this.snap = true; this.shot = null; } } break; }
      case 'cut': this.snap = true; this.shot = null; for (const f of this.figs.values()) f.init = false; break;
      case 'act': this.figs.get(e.a?.id)?.act(e.clip); break;
      case 'look': this.relight(e.n); break;
      case 'cam': this.snap = true; this.shot = null; break;
      case 'tag': this.home.show(e.t, e.on); break;
      case 'fade': this.fadeT = 0; break;
      case 'finale': this.sparkle(p, GOLD, 60, 3); break;
      case 'sfx':
        if (['thud', 'smash', 'hit', 'crash'].includes(e.n)) this.shake(0.3);
        else if (e.n === 'boom') { this.shake(0.6); this.flash(0.3, 0xc0d0ff); }
        else if (e.n === 'zap') { this.flash(0.25, 0x80c0ff); this.shake(0.2); }
        else if (e.n === 'sting' || e.n === 'growl') this.hurtV = 0.5;
        break;
      case 'fx': this.effect(g, e); break;
      case 'visited': fx.burst(at(e, 1), { color: e.sp.kind === 'see' ? BLUE : GOLD, n: 14, speed: 2, grav: -1.2, life: 0.8, size: 0.04 }); break;
      case 'talkEnd': this.yaw = p.yaw; { const t = g.target; if (t) { const q = g.spotPos(t); if (dist2(q, p) > 2) this.yaw = Math.atan2(q.x - p.x, q.z - p.z); } } break;
      case 'gameStart': this.snap = true; if (G.kind === 'arena') { this.yaw = p.yaw; this.pitch = 0.5; } break;
      case 'gameEnd': this.snap = true; this.pitch = 0.2; this.yaw = p.yaw; this.shot = null; break;
      case 'shove': this.shake(0.35); this.hurtV = 0.4; break;
      case 'note':
        if (F) { this.figs.get(p.id)?.act(e.i % 3 === 2 ? 'lunge' : 'punch'); this.figs.get(F.o.id)?.act('hit'); fx.burst(F.mid, { color: 0xffe0c0, n: e.perfect ? 12 : 6, speed: 3, grav: 2, life: 0.3, size: 0.04 }); this.shake(e.perfect ? 0.22 : 0.12); }
        else { fx.burst(at(p, 1.2), { color: GOLD, n: e.perfect ? 12 : 6, speed: 1.8, grav: -1, life: 0.7, size: 0.04 }); if (G.def.id === 'topple') this.shake(0.15); }
        break;
      case 'miss': if (F && G) { this.figs.get(F.o.id)?.act('punch'); this.figs.get(p.id)?.act('hit'); this.hurtV = 0.4; this.shake(0.2); } break;
      case 'right': fx.burst(at(p, 1.5), { color: GOLD, n: 16, speed: 2.5, grav: 0 }); break;
      case 'wrong': this.hurtV = 0.4; break;
      case 'gate': fx.wave(at(e.q), GOLD, e.q.r * 1.5, 0.5, 1.5); fx.burst(at(e.q), { color: GOLD, n: 24, speed: e.q.r * 2, size: 0.3, grav: 0, life: 0.7 }); break;
      case 'pick': { const c = THEME[G.theme].pick; fx.burst(V3(e.k.x, p.y + 1, e.k.z), { color: c, n: 20, speed: 3, grav: -1.5, life: 0.8 }); fx.wave(V3(e.k.x, p.y + 1, e.k.z), c, 2, 0.4); break; }
      case 'hurt': this.hurtV = 0.9; this.shake(0.5); this.figs.get(p.id)?.act('hit'); break;
      case 'dash': fx.burst(at(p, 0.8), { color: 0xc0d8ff, n: 10, speed: 2, grav: 0, life: 0.4 }); break;
      case 'strike': { (this.blasts ||= []).push({ id: e.s.id, x: e.s.x, z: e.s.z, r: e.s.r, t: 0 }); const q = V3(e.s.x, p.y + 0.3, e.s.z); fx.puff(q, { n: 8, size: 1.4, speed: 4, life: 1.2, a: 0.5 }); fx.burst(q, { color: 0xc09060, i: 1.5, n: 14, speed: 6, grav: 9, size: 0.1, life: 0.6 }); if (dist2(e.s, p) < 6) this.shake(0.2); break; }
      case 'folded': fx.burst(at(p, 1.5), { color: BLUE, n: 30, speed: 3, grav: 0, life: 1 }); break;
      case 'won':
        fx.burst(at(p, 1.4), { color: GOLD, n: 36, speed: G.kind === 'fly' ? 14 : 4, size: G.kind === 'fly' ? 0.3 : 0.06, grav: 0.5, life: 1.2 });
        if (F) this.figs.get(F.o.id)?.act('knock');
        break;
      case 'lost': this.shake(0.5); this.hurtV = 1; break;
      case 'courage': fx.wave(at(p, 1), 0x80ffc0, G?.kind === 'fly' ? 12 : 3, 0.7); this.sparkle(p, 0x80ffc0, 24); break;
      case 'aid': fx.burst(at(p, 1.2), { color: 0x80ffc0, n: 6, speed: 2, grav: -1, life: 0.6 }); break;
    }
  }
  effect(g, e) {
    const L = g.L, m = e.m ? { x: e.m.x, y: L.ground(e.m.x, e.m.z), z: e.m.z } : g.p;
    switch (e.n) {
      case 'chill': this.chillV = 1; break;
      case 'jolt': this.shake(0.55); this.hurtV = Math.max(this.hurtV, 0.3); break;
      case 'smash': for (const q of L.smashAt || [at(g.p, 1)]) { this.fx.burst(at(q), { color: 0xd0e8ff, n: 40, speed: 6, grav: 9, life: 0.9, size: 0.08 }); this.fx.glowAt(at(q), 0xc0e0ff, 2, 0.2, 2); } this.shake(0.4); break;
      case 'transform': this.flash(0.7, 0xfff0e0); this.sparkle(m, 0xffe0a0, 90, 1.2); for (let i = 0; i < 4; i++) this.fx.wave(at(m, 1.2), i % 2 ? GOLD : 0xffffff, 2 + i, 0.8 + i * 0.2, 1.5); break;
      case 'reveal': { const q = L.revealAt || at(g.p, 1); this.flash(0.3, 0xfff0d0); this.sparkle({ x: q.x, y: q.y - 1, z: q.z }, 0xfff0d0, 60, 0.5); this.fx.wave(at(q), 0xfff0d0, 3, 1.2, 1.5); this.R.flashLight(at(q), 0xffe8c0, 12, 8, 4); break; }
    }
  }
  clearGame() {
    this.blasts = [];
    for (const [k, o] of this.objs) if (k[0] === 'g') { o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); this.root.remove(o); this.objs.delete(k); }
    this.craft = null;
  }

  // ------------------------------------------------------------------ per frame
  speaker(g) { return g.line || g.cue?.line || (g.game?.kind === 'quiz' && g.phase === 'play' ? g.game.q?.line : null); }

  place(dt) {
    const g = this.g, p = g.p, L = g.L, fx = this.fx, t = this.time, G = g.game;
    this.syncGame(g);
    if (this.sub) {
      for (const f of this.figs.values()) { f.root.visible = false; if (f.blob) f.blob.visible = false; }
      for (const e of this.crowd) e.f.root.visible = false;
      this.sub.update(dt); this.placePeers(g, dt);
      if (G.kind === 'fleet') this.focus.copy(this.sub.look); else this.focus.set(p.x, p.y, p.z);
      return;
    }
    const line = this.speaker(g), inner = !!line && INNER.has(line.w), spk = line && !inner ? g.actor(line.w) : null;
    U.uPulse.value = this.R.pulse = G?.kind === 'rhythm' ? G.pulse : Math.pow(Math.max(0, Math.sin(t * 3)), 4);
    const lis = g.talk ? g.listener() : null, F = this.fight, flying = G?.kind === 'fly';

    if (!g.o.vision && !g.scene.match) for (const a of g.actors) {
      const f = this.figFor(a); if (!f) continue;
      if (a.hidden) {
        if (f.leaving && f.dis < 1 && dt > 0) { f.dis = Math.min(1, f.dis + dt * 1.8); f.dissolve = f.dis; f.update(dt, { pose: a.pose, seat: a.seat }); }
        else { f.leaving = false; f.root.visible = false; }
        continue;
      }
      f.leaving = false; f.dis = Math.max(0, f.dis - dt * 1.5); f.dissolve = f.dis;
      f.root.visible = !(a === p && this.hideHero);
      const talking = spk === a;
      const s = { speed: a.speed, pose: a.pose, seat: a.seat, talk: talking, mouth: talking && this.mouth !== null ? this.mouth : undefined, face: (spk === a || (inner && a === p)) ? FACE[line.m] : '' };
      const look = g.talk ? (spk === a ? lis : spk || (a === p ? null : p)) : null;
      if (look && look !== a && dist2(look, a) < 12) { s.look = wrap(Math.atan2(look.x - a.x, look.z - a.z) - a.yaw); s.lookUp = Math.atan2((look.y + look.h) - (a.y + a.h), Math.max(1, dist2(look, a))) * 0.7; }
      if (a.pose === 'lie' && (g.st.dark > 0.3 || a !== p)) s.asleep = true;
      let x = a.x, y = a.y, z = a.z, yaw = a.yaw;
      if (a === p && G && g.phase === 'play' && a.pose === 'idle') {
        if (G.kind === 'hold') s.pose = G.mode === 'pull' ? 'pull' : G.mode === 'resist' ? 'brace' : 'tend';
        if (G.kind === 'rhythm' && !F) s.pose = 'guard';
      }
      if (F && (a === p || a === F.o)) { const q = a === p ? F.me : F.foe; x = q.x; z = q.z; yaw = q.yaw; s.pose = 'guard'; s.face = 'frown'; }
      if (flying && a === p) { s.pose = 'open'; y = p.y - 0.75; yaw = Math.PI - G.vx / T.flySteerMps * 0.3; f.root.scale.setScalar(1.7); f.root.rotation.z = -G.vx / T.flySteerMps * 0.3; }
      else if (f.root.scale.x !== 1) { f.root.scale.setScalar(1); f.root.rotation.z = 0; }
      if (a === p && G?.kind === 'arena') f.root.visible = f.root.visible && !(G.mercy > 0 && Math.floor(t * 5) % 2 && this.opts.flash > 0.3);
      let aura = f.o.glow || 0;
      if (a === p && g.courage > 0) { aura = 0.3; f.u.uAura.value.set(0x80ffc0); }
      f.aura = aura;
      if (g.talk && this.shot?.subj === a && this.shot.other && (a.pose === 'idle' || a.pose === 'float') && !a.path) { // cheat toward the lens
        const o = this.shot.other, c = this.shot.pos, to = Math.atan2(o.x - a.x, o.z - a.z), tc = Math.atan2(c.x - a.x, c.z - a.z);
        f.cheat = turn(f.cheat ?? a.yaw, to + wrap(tc - to) * 0.45, 8, dt || 1); yaw = f.cheat; s.look = 0;
      } else f.cheat = undefined;
      f.root.position.set(x, y + (a.pose === 'float' ? 0.3 : 0), z); f.root.rotation.y = yaw;
      f.update(dt, s);
      if (a !== p && !g.talk && !this.cine && this.blocks(a.x, a.z, a.r, a.h)) f.root.visible = false;
      if (flying && f.blob) f.blob.visible = false;
      if (!L.float && !flying && a.h < 4) {
        if (!f.blob) { f.blob = new THREE.Mesh(this.blobGeo, this.blobMat); f.blob.scale.setScalar(0.42); this.root.add(f.blob); }
        f.blob.position.set(x, y + 0.03, z); f.blob.visible = f.root.visible && a.pose !== 'sit';
      }
    }
    for (const [id, f] of this.figs) if (f.blob && g.byId[id]?.hidden) f.blob.visible = false;

    this.placeCrowd(g, dt);
    this.placeMarks(g, dt);
    if (G) this.placeGame(g, G, dt);
    if (L.revealAt && g.st.tags.broken && dt > 0 && Math.random() < dt * 8) { const q = L.revealAt; fx.emit(q.x + rnd(0.3), q.y + rnd(0.3), q.z + 0.2, { color: 0xfff0d0, i: 3, s0: 0.03, s1: 0, vy: 0.3, life: 1.4 }); }
    this.placePeers(g, dt);
    this.focus.set(p.x, p.y, p.z);
  }
  // Does someone stand between the following camera and the player?
  blocks(x, z, r, h) {
    const c = this.R.cam.position, p = this.g.p, G = this.g.game;
    if (Math.hypot(x - c.x, z - c.z) < 0.8 + r * 1.2) return true;
    if (G && G.kind !== 'arena') return false;
    const vx = p.x - c.x, vz = p.z - c.z, l2 = vx * vx + vz * vz; if (l2 < 1) return false;
    const u = ((x - c.x) * vx + (z - c.z) * vz) / l2; if (u <= 0 || u > 0.85) return false;
    const gap = Math.hypot(c.x + vx * u - x, c.z + vz * u - z);
    return gap < r + 0.15 && lerp(c.y, p.y + 1, u) < p.y + h;
  }

  placeCrowd(g, dt) {
    const L = g.L, cam = this.R.cam.position;
    for (const e of this.crowd) {
      const f = e.f, d = Math.hypot(e.x - cam.x, e.z - cam.z);
      let vis = d < 80 && d > 0.7;
      if (vis && !g.talk && !this.cine && this.blocks(e.x, e.z, 0.3, 1.6)) vis = false;
      f.root.visible = vis; if (!vis) continue;
      e.acc += dt;
      if (e.acc < (d > 25 ? 0.1 : 0.04) && f.init) continue;
      f.root.position.set(e.x, e.y ?? L.ground(e.x, e.z), e.z); f.root.rotation.y = e.yaw;
      f.update(e.acc, { speed: 0, pose: e.pose, seat: e.seat, talk: e.talk && Math.sin(this.time * 0.7 + e.x) > 0 });
      e.acc = 0;
    }
  }

  placeMarks(g, dt) {
    const live = !this.noMarks && g.explore && !g.talk, open = live ? g.spots : [];
    for (const [k, o] of this.objs) if (k[0] === 's') o.visible = false;
    for (const sp of open) {
      const q = g.spotPos(sp), c = sp.kind === 'see' ? BLUE : GOLD, npc = !!q.id, y = g.L.ground(q.x, q.z);
      this.fx.decal('s' + sp.i, q.x, y, q.z, g.L.indoor ? 0.6 : 1.3, 0, c, 2);
      const top = y + (npc ? q.h + 0.35 : 1.1);
      if (Math.random() < dt * 10) this.fx.emit(q.x + rnd(0.25), top + rnd(0.3), q.z + rnd(0.25), { color: c, i: 3, s0: 0.035, s1: 0, vy: 0.4, life: 1 });
      if (!npc && !g.L.indoor && sp.kind !== 'see') {
        let m = this.objs.get('s' + sp.i);
        if (!m) { m = this.own(new THREE.CylinderGeometry(0.2, 0.45, 6, 12, 1, true), beamMaterial(c, 0.4)); this.objs.set('s' + sp.i, m); }
        m.visible = true; m.position.set(q.x, y + 3, q.z); m.material.uniforms.uA.value = 0.45 * clamp((dist2(q, g.p) - 3) / 10, 0, 1);
      }
    }
  }

  obj(k, make) { let o = this.objs.get(k); if (!o) { o = make(); this.objs.set(k, o); } o.userData.live = true; return o; }
  placeGame(g, G, dt) {
    const t = this.time, p = g.p, fx = this.fx, L = g.L;
    if (G.kind === 'fly') {
      const k = G.vx / T.flySteerMps, ahead = G.at(G.d + 10, G.x, G.y), slope = Math.atan2(ahead.y - p.y, 10);
      const c = this.obj('gcraft', () => {
        const o = new THREE.Group(), tilt = new THREE.Group(); o.add(tilt); this.root.add(o); o.userData.tilt = tilt;
        if (G.cfg.craft) { this.prop('copter', 1.3, tilt); const r = this.prop('rotor', 1.3, tilt); r.position.set(0, 1.6, -0.26); o.userData.rotor = r; }
        else tilt.add(makeCloud(this.K.puffs));
        return o;
      });
      this.craft = c;
      c.position.set(p.x, p.y, p.z); c.rotation.set(0, Math.PI - k * 0.25, 0);
      const rot = c.userData.rotor;
      c.userData.tilt.rotation.set(rot ? 0.12 - G.vy / T.flySteerMps * 0.15 : -slope * 0.7 - G.vy / T.flySteerMps * 0.2, 0, -k * 0.45);
      if (rot) rot.rotation.y += dt * 28;
      else if (dt > 0 && Math.random() < 0.8) fx.emit(p.x + rnd(1.5), p.y - 1.2 + rnd(0.3), p.z + 2.5, { soft: true, k: 1, color: 0xd8d8f0, a: 0.35, s0: 1, s1: 2.5, life: 0.8, spin: 0.5 });
      if (dt > 0 && Math.random() < 0.8) fx.emit(p.x + rnd(25), p.y + rnd(14), p.z - 80, { color: 0xffffff, i: 1, s0: 0.12, s1: 0.12, life: 2.2, a: 0.4 });
      const next = G.next;
      for (const q of G.gates) {
        const o = this.obj('g' + q.i, () => { const m = makeGate(G.cfg.craft ? 0x80d0ff : GOLD, q.r); m.position.set(q.x, q.y, q.z); this.root.add(m); return m; });
        o.visible = !q.st && q.d - G.d < 500 && !this.noMarks;
        if (o.visible) { o.userData.mat.uniforms.uA.value = (q === next ? 1.3 : 0.4) * clamp((q.d - G.d) / 40, 0.15, 1); o.scale.setScalar(q === next ? 1 + Math.sin(t * 5) * 0.03 : 1); }
      }
    } else if (G.kind === 'arena') {
      const th = THEME[G.theme] || THEME.light, y = L.ground(G.C.x, G.C.z);
      fx.decal('arena', G.C.x, y, G.C.z, G.R, 0, 0x806040, 4);
      for (const o of this.objs.values()) o.userData.live = false;
      for (const k of G.picks) {
        const o = this.obj('gp' + k.id, () => { const m = makeLight(th.pick, 0.36, k.id); this.root.add(m); return m; });
        o.position.set(k.x, y + 1 + Math.sin(t * 3 + k.id) * 0.15, k.z); o.scale.setScalar(smooth(k.t * 3)); o.userData.spin.rotation.y = t * 1.8 + k.id;
        if (Math.random() < dt * 8) fx.emit(k.x + rnd(0.3), y + 1 + rnd(0.3), k.z + rnd(0.3), { color: th.pick, i: 3, s0: 0.05, s1: 0, vy: 0.5, life: 0.8 });
      }
      for (const h of G.haz) { // storybook wolves made of shadow
        const o = this.obj('gh' + h.id, () => { const m = new THREE.Group(); this.root.add(m); m.userData.w = this.prop('wolf', 1.25, m); return m; });
        const hop = Math.abs(Math.sin(t * 9 + h.id));
        o.position.set(h.x, y, h.z); o.rotation.y = h.a; o.userData.w.position.y = hop * 0.18; o.userData.w.rotation.x = Math.sin(t * 9 + h.id) * 0.12;
        fx.decal('h' + h.id, h.x, y, h.z, h.r, 1, h.kind ? 0xff4060 : th.haz, 0).material.uniforms.uA.value = 0.45;
        if (Math.random() < dt * 14) fx.emit(h.x + rnd(0.4), y + 0.5 + Math.random() * 0.8, h.z + rnd(0.4), { soft: true, k: 1, color: 0x100c18, a: 0.45, s0: 0.4, s1: 1.1, life: 1.1, vy: 0.4, spin: 0.5, fin: 4 });
      }
      for (const s of G.strikes) {
        const u = s.t / s.warn; fx.decal('k' + s.id, s.x, y, s.z, s.r, u, th.haz, 0);
        const o = this.obj('gk' + s.id, () => this.prop('rock3', 2.2)); o.position.set(s.x, y + (1 - u * u) * 16, s.z); o.rotation.set(t * 3, s.id, t * 2);
      }
      for (const w of G.waves) {
        const o = this.obj('gw' + w.id, () => { const m = makeWave(th.haz); this.root.add(m); return m; });
        o.position.set(w.x, y, w.z); o.scale.set(w.r, 1, w.r); o.visible = w.t > 0; setAlpha(o, 1.2 * clamp((30 - w.r) / 8, 0, 1));
        if (w.t < 0) fx.decal('w' + w.id, w.x, y, w.z, 5, 1 + w.t / T.hazardWarnS, th.haz, 0);
      }
      for (const b of this.blasts || []) { b.t += dt; const o = this.obj('gb' + b.id, () => { const m = makeStrike(th.haz, b.r); m.position.set(b.x, y, b.z); this.root.add(m); return m; }); setAlpha(o, Math.max(0, 1.2 * (1 - b.t / 0.5))); }
      if (this.blasts?.length) this.blasts = this.blasts.filter(b => b.t < 0.5);
      for (const [k, o] of this.objs) if (k[0] === 'g' && !o.userData.live) { o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); this.root.remove(o); this.objs.delete(k); }
    } else if (G.kind === 'hold' && dt > 0) {
      const col = new THREE.Color(G.cfg.color || '#ffc860');
      if (G.inside && G.started && Math.random() < dt * 20 && MAGIC.has(g.scene.set)) fx.emit(p.x + rnd(0.5), p.y + Math.random() * 1.5, p.z + rnd(0.5), { color: col, i: 3, s0: 0.05, s1: 0, vy: 0.8, life: 0.8 });
      if (G.cfg.rumble && g.phase === 'play') this.trauma = Math.max(this.trauma, 0.42 * (1 - smooth((G.progress - 0.6) / 0.15)));
    }
  }

  placePeers(g, dt) {
    const live = new Set(), G = g.game;
    for (const pr of [...this.peers, ...this.wisps]) {
      if ((g.talk && !pr.always) || (G?.kind === 'fleet')) continue;
      live.add(pr.id);
      let o = this.peerFigs.get(pr.id);
      if (!o) { o = this.makeWisp(pr.color || peerColor(pr.id), pr.small ? 0.13 : 0.2); this.peerFigs.set(pr.id, o); }
      const air = G?.kind === 'fly' || G?.kind === 'battle', s = G?.kind === 'fly' ? 4 : G?.kind === 'battle' ? 2 : 1;
      const y = (air ? pr.y : g.L.ground(pr.x, pr.z) + 1.3) + Math.sin(this.time * 2 + pr.id) * 0.12;
      o.position.set(pr.x, y, pr.z); o.scale.setScalar(s); o.visible = Math.abs(pr.z - g.p.z) < 300;
      if (dt > 0 && Math.random() < dt * 15) this.fx.emit(pr.x + rnd(0.15), y + rnd(0.15), pr.z + rnd(0.15), { color: pr.color || peerColor(pr.id), i: 3, s0: 0.06 * s * 1.5, s1: 0, life: 0.7 });
    }
    for (const [id, o] of this.peerFigs) if (!live.has(id)) { o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); this.root.remove(o); this.peerFigs.delete(id); }
  }

  // ------------------------------------------------------------------ camera
  look(dx, dy) {
    if (!dx && !dy) return;
    const G = this.g?.game;
    if (G?.kind === 'battle') { if (this.g.phase === 'play') G.look(dx, dy); return; } // applied at once, never smoothed
    if (G?.kind === 'fleet') return;
    this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.3, 1.1); this.lookT = 0;
  }
  // The point on the simulation field under a screen position.
  pick(sx, sy) {
    const v = V3(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.R.cam), c = this.R.cam.position; v.sub(c).normalize();
    if (v.y > -0.01) return null;
    const d = -c.y / v.y; return { x: c.x + v.x * d, z: c.z + v.z * d };
  }
  clampCam(from, to) {
    const L = this.g.L;
    if (L.cube) { const R = L.cube; to.set(clamp(to.x, -R.x + 0.5, R.x - 0.5), clamp(to.y, -R.y + 0.5, R.y - 0.5), clamp(to.z, -R.z + 1.2, R.z - 1.2)); return to; }
    if (L.ceil) to.y = Math.min(to.y, (L.ceilAt ? L.ceilAt(to.x, to.z) : L.ceil) - 0.3);
    if (L.indoor || L.terrain) {
      const d = from.distanceTo(to), n = Math.ceil(d / 0.2), q = V3();
      for (let i = 1; i <= n; i++) {
        q.lerpVectors(from, to, i / n);
        let hit = L.camBlocked(q.x, q.z) || (L.circle && L.indoor && Math.hypot(q.x, q.z) > L.circle + 0.2);
        if (!hit && L.path && L.indoor) hit = Math.abs(q.x - L.path.x(q.z)) > L.path.w(q.z) + 0.1 || q.z < L.path.z0 - 1 || q.z > L.path.z1 + 1.5;
        if (hit) { to.lerpVectors(from, to, Math.max(0.1, (i - 1.5) / n)); break; }
      }
    }
    if (!L.float) { const gy = Math.max(L.ground(to.x, to.z), L.water ? L.water.y : -1e9) + 0.3; if (to.y < gy) to.y = gy; }
    if (L.ceilAt) to.y = Math.min(to.y, L.ceilAt(to.x, to.z) - 0.25);
    return to;
  }
  eyeOf(a) {
    const f = this.figs.get(a.id), h = f?.eyeH || a.h * 0.92;
    const k = a.pose === 'sit' ? (a.seat ?? 0.46) + h * 0.45 : a.pose === 'lie' ? (a.seat || 0) + 0.2 : a.pose === 'lotus' ? h * 0.55 : a.pose === 'kneel' || a.pose === 'crouch' ? h * 0.68 : a.pose === 'float' ? h + 0.3 : h;
    const e = at(a, k);
    if (a.pose === 'lie') { e.x -= Math.sin(a.yaw) * h * 0.35; e.z -= Math.cos(a.yaw) * h * 0.35; }
    if (a.pose === 'sit') { e.x += Math.sin(a.yaw) * h * 0.12; e.z += Math.cos(a.yaw) * h * 0.12; }
    return e;
  }

  talkShot(g) {
    const k = g.talk, p = g.p, L = g.L, line = k.line;
    if (!line) return this.shot?.talk === k ? this.shot : this.wide(g, 0);
    if (this.shot?.key === k.n && this.shot.talk === k) return this.shot;
    const i = k.seen, cast = g.actors.filter(a => !a.hidden && dist2(a, p) < 14);
    let subj = line.w === 'n' ? null : g.actor(line.w);
    const prev = this.shot?.talk === k ? this.shot : null;
    // hold the same framing while one speaker continues
    if (prev && prev.subj === subj && prev.t < 9 && (subj || i % 3)) { prev.key = k.n; return prev; }
    let other = subj ? g.listener() : null;
    if (other && (other.hidden || dist2(other, subj) > 14)) other = null;
    const portrait = this.w < this.h;
    let shot;
    if (subj && (i % 5 !== 4 || !other) && !(i === 1 && !L.indoor && cast.length > 2 && !k.spot)) {
      const eye = this.eyeOf(subj), big = subj.h > 2.4;
      const face = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
      const base = (subj.pose === 'idle' || subj.pose === 'float') && !subj.fixed ? face : subj.yaw + clamp(wrap(face - subj.yaw), -0.6, 0.6);
      const side = this.side * (subj === p ? 1 : -1);
      const close = ['whisper', 'grief', 'tender', 'plead', 'fear'].includes(line.m) || INNER.has(line.w);
      const dist = (big ? 4.6 : close ? 1.7 : 2.3) * (portrait ? 1.35 : 1) * (subj.h < 1.5 ? 0.85 : 1);
      let best = -1e9, pos;
      for (const off of [0.45, -0.45, 0.8, -0.8, 0.2, -0.2, 1.2, -1.2]) for (const s of [1, 0.7]) {
        const a = base + off * side, want = eye.clone().add(V3(Math.sin(a) * dist * s, subj.pose === 'lie' ? 1.1 : big ? -0.5 : 0.05, Math.cos(a) * dist * s)), q = this.clampCam(eye, want.clone());
        let sc = -Math.abs(Math.abs(off) - 0.45) * 2 - (off < 0 ? 0.5 : 0) - (s < 1 ? 0.8 : 0) - want.distanceTo(q) * 5;
        for (const o of cast) {
          if (o === subj) continue;
          const vx = q.x - eye.x, vz = q.z - eye.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - eye.x) * vx + (o.z - eye.z) * vz) / l2, 0, 1.2);
          const gap = Math.hypot(eye.x + vx * u - o.x, eye.z + vz * u - o.z) - o.r; if (gap < 0.35 && o.h > 0.9) sc -= (0.35 - gap) * 8;
        }
        if (L.blocked(q.x, q.z, 0.1)) sc -= 1.5;
        if (sc > best) { best = sc; pos = q; }
      }
      const look = eye.clone(); look.y -= (big ? 0.5 : 0.13 * subj.h) * (portrait ? 1.8 : 1);
      shot = { pos, look, fov: big ? 45 : 36, subj, other, focus: pos.distanceTo(eye) };
    } else shot = this.wide(g, i);
    Object.assign(shot, { key: k.n, talk: k, t: 0 });
    this.shot = shot; this.snap = true;
    return shot;
  }
  wide(g, i) {
    const p = g.p, L = g.L, portrait = this.w < this.h;
    const cast = g.actors.filter(a => !a.hidden && dist2(a, p) < 10);
    const c = V3(); for (const a of cast) c.add(at(a)); if (cast.length) c.multiplyScalar(1 / cast.length); else c.copy(at(p));
    let r = 1.2; for (const a of cast) r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z) + a.r);
    if (L.focus && (!L.indoor || L.cube) && i % 2 === 1 && !g.talk?.spot) { // establish the place
      const f = at(L.focus), dir = f.clone().sub(c).setY(0).normalize();
      const pos = c.clone().addScaledVector(dir, -(r + 3.5)).add(V3(dir.z * 1.2, 1.5, -dir.x * 1.2));
      const look = c.clone().addScaledVector(dir, 30); look.y = c.y + clamp((f.y - c.y) / Math.max(30, dist2(f, c)) * 30, 2, 12) * 0.6;
      return { pos: this.clampCam(c.clone().setY(c.y + 1.5), pos), look, fov: 55, subj: null, talk: g.talk, t: 0 };
    }
    const small = L.indoor && L.ceil < 4, dist = clamp(r * (portrait ? 2.8 : 2.1) + 2.2, 3, small || L.cube ? 5.5 : 14), anchor = c.clone().setY(c.y + 1.3);
    let best = -1e9, pos; const a0 = (g.L.seed % 7) + i * 1.9;
    for (let j = 0; j < 12; j++) {
      const a = a0 + j * 0.52, want = c.clone().add(V3(Math.sin(a) * dist, 1.6 + (i % 2) * 0.5 + r * 0.15, Math.cos(a) * dist)), q = this.clampCam(anchor, want.clone());
      // prefer seeing faces and keeping people apart on screen
      let sc = -want.distanceTo(q) * 3 - j * 0.05 - Math.max(0, 2.2 - q.distanceTo(anchor)) * 6;
      if (L.blocked(q.x, q.z, 0.4)) sc -= 3;
      for (const o of cast) { sc += Math.cos(wrap(o.yaw - a)) * 0.4; }
      if (cast.length > 1) { const xs = cast.map(o => (o.x - c.x) * Math.cos(a) - (o.z - c.z) * Math.sin(a)); sc += (Math.max(...xs) - Math.min(...xs)) * 0.5; }
      if (L.focus && L.indoor) sc += Math.cos(wrap(Math.atan2(c.x - L.focus.x, c.z - L.focus.z) - a)) * 1.5;
      if (sc > best) { best = sc; pos = q; }
    }
    return { pos, look: c.clone().setY(c.y + (portrait ? 0.7 : 1.0)), fov: 48, subj: null, talk: g.talk, t: 0 };
  }

  // A steady frame for a challenge played on the spot.
  gameShot(g, portrait) {
    const p = g.p, L = g.L, G = g.game, w = this.wide(g, 2), cast = g.actors.filter(a => a !== p && !a.hidden && dist2(a, p) < 9);
    const tall = cast.reduce((m, a) => Math.max(m, a.h), p.h), focus = L.focus && L.indoor ? L.focus : null;
    const a0 = focus ? Math.atan2(p.x - focus.x, p.z - focus.z) + 0.5 : Math.atan2(w.pos.x - p.x, w.pos.z - p.z);
    const d = (L.indoor ? 3.6 : 5) * (portrait ? 1.3 : 1) * (tall > 2.4 ? 1.35 : 1), eye = this.eyeOf(p);
    const l = at(p, (portrait ? 0.5 : 0.85) + (tall > 2.4 ? 0.45 : 0));
    if (focus) l.lerp(V3(focus.x, p.y + 1.2, focus.z), Math.min(0.35, 1.1 / Math.max(1, dist2(p, focus))));
    else if (tall > 2.4 || G.kind === 'quiz' || G.kind === 'fold') l.lerp(V3(w.look.x, l.y, w.look.z), 0.6);
    let best = -1e9, pos;
    for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6]) {
      const a = a0 + off, want = V3(l.x + Math.sin(a) * d, p.y + 1.7, l.z + Math.cos(a) * d), q = this.clampCam(eye, want.clone());
      let sc = -Math.abs(off) * (focus ? 2.5 : 1) - want.distanceTo(q) * 4;
      if (L.blocked(q.x, q.z, 0.3)) sc -= 3;
      for (const o of cast) {
        const vx = q.x - eye.x, vz = q.z - eye.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - eye.x) * vx + (o.z - eye.z) * vz) / l2, 0, 1.2);
        const gap = Math.hypot(eye.x + vx * u - o.x, eye.z + vz * u - o.z) - o.r; if (gap < 0.4) sc -= (0.4 - gap) * 6;
      }
      if (sc > best) { best = sc; pos = q; }
    }
    return { pos, look: l };
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = g.L, G = g.game, t = this.time;
    const portrait = this.w < this.h, wide = portrait ? 1.3 : 1;
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = T.camFollowPerS, dof = 0, roll = 0;
    this.lookT += dt;
    const fixed = L.cams[g.st.cam || (G ? 'game:' + G.def.id : g.talk ? 'talk' : '')];
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (this.sub) { const c = this.sub.camera(dt, portrait); pos = c.pos; look = c.look; fov = c.fov; roll = c.roll || 0; k = G.kind === 'battle' ? 1000 : 6; }
    else if (G?.kind === 'fly') {
      const d = (G.cfg.craft ? 15 : 8.5) * (portrait ? 1.5 : 1), c = G.at(G.d - d, G.x * 0.85, G.y * 0.85), a = G.at(G.d + 30, G.x, G.y);
      pos = V3(c.x, c.y + (G.cfg.craft ? 5 : 2.6), c.z); look = V3(lerp(p.x, a.x, 0.6), lerp(p.y, a.y, 0.6) + (G.cfg.craft ? 1 : -1.5), a.z);
      if (this.snap || !this.fcam) this.fcam = pos.clone();
      this.fcam.x = damp(this.fcam.x, pos.x, 6, dt); this.fcam.y = damp(this.fcam.y, pos.y, 5, dt); this.fcam.z = pos.z; pos = this.fcam.clone();
      k = 1000; fov = (60 + (G.boosting ? 8 * this.opts.motion : 0)) * (portrait ? 1.25 : 1); roll = -G.vx / T.flySteerMps * 0.08 * this.opts.motion;
    } else if (g.o.vision) {
      const c = L.cams.vision || { pos: [0, 20, 60], at: [0, 0, 0], fov: 55 };
      pos = V3(...c.pos); look = V3(...c.at); pos.x += Math.sin(t * 0.07) * 14; pos.y += Math.sin(t * 0.11) * 3; k = 2; fov = c.fov * (portrait ? 1.25 : 1);
    } else if (fixed && (g.talk || G)) {
      const f = portrait && fixed.tall ? fixed.tall : fixed;
      pos = V3(...f.pos); look = V3(...f.at); fov = f === fixed ? fixed.fov * (portrait ? 1.3 : 1) : f.fov; k = 3;
      this.fixT = (this.fixT || 0) + dt; pos.lerp(look, Math.min(0.06, this.fixT * 0.006) * this.opts.motion);
      if (!L.flight) { dof = 0.25; this.dofAt = pos.distanceTo(this.eyeOf(p)); }
    } else if (g.talk) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(0.1, s.t * 0.01) * this.opts.motion); look = s.look; fov = s.fov * (portrait ? 1.3 : 1); k = 6;
      if (s.subj) { dof = 0.6; this.dofAt = s.focus; } else { dof = 0.2; this.dofAt = pos.distanceTo(look); }
    } else if (G && G.kind !== 'arena') {
      if (!this.gshot || this.gshot.G !== G || this.gshot.portrait !== portrait) this.gshot = { G, portrait, ...this.gameShot(g, portrait) };
      pos = this.gshot.pos; look = this.gshot.look; fov = 50 * (portrait ? 1.25 : 1); k = 3; dof = 0.25; this.dofAt = pos.distanceTo(look);
    } else {
      if (this.autoYaw !== undefined && this.autoYaw !== null) this.yaw = turn(this.yaw, this.autoYaw, 4, dt);
      else if (this.lookT > T.camAutoDelayS && p.speed > 1.5 && !G && Math.abs(wrap(p.yaw - this.yaw)) < 2) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt);
      const dist = (G ? 7.5 : L.camDist * (p.h < 1.5 ? 0.9 : 1)) * wide * this.zoom, h = p.h * 0.85;
      const fx_ = Math.sin(this.yaw), fz = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const sh = G ? 0 : T.camShoulderM * (portrait ? 0.4 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx_ * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 16, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 16, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = V3(this.pivot.x - fx_ * cp * dist, this.pivot.y + sp * dist + 0.2, this.pivot.z - fz * cp * dist);
      this.clampCam(this.pivot, pos);
      look = V3(this.pivot.x + fx_ * 4, this.pivot.y - sp * 4 + 0.2, this.pivot.z + fz * 4);
      k = 1000;
      if (p.speed > 5.5 * Math.max(1, L.speed * 0.9) && !G) fov += T.sprintFovDeg * this.opts.motion;
      const hero = this.figs.get(p.id); if (hero) hero.root.visible = !this.hideHero && hero.root.visible && pos.distanceTo(this.pivot) > 0.7;
    }
    if (!fixed) this.fixT = 0;
    if (!g.talk && this.shot) { this.shot = null; this.snap = true; }
    if (this.snap) { this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    // turn aside so the subject stays clear of a panel docked at the edge
    const side = !this.cine && G && (G.kind === 'quiz' || G.kind === 'fold') && (g.phase === 'play' || g.phase === 'outro');
    const up = this.h >= this.w || (this.w <= 700 && this.h > 520);
    const tx = side && !up ? (this.w >= 1600 && this.h >= 900 ? 600 : Math.min(500, this.w * 0.46)) / this.w : 0, ty = side && up ? 0.3 : 0;
    this.shiftX = damp(this.shiftX || 0, tx, 4, dt); this.shiftY = damp(this.shiftY || 0, ty, 4, dt);
    if (this.shiftX > 0.002 || this.shiftY > 0.002) {
      const tn = Math.tan(this.fov * Math.PI / 360);
      cam.rotateY(-Math.atan(this.shiftX * tn * this.w / this.h)); cam.rotateX(-Math.atan(this.shiftY * tn));
    }
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const u = t * 30, m = T.shakeM * s * (G?.kind === 'fleet' ? 6 : 1); cam.position.x += Math.sin(u * 1.1) * m; cam.position.y += Math.sin(u * 1.3 + 1) * m; cam.rotateZ(Math.sin(u * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    const near = G?.kind === 'fleet' ? 1 : 0.1;
    if (Math.abs(cam.fov - this.fov) > 0.01 || cam.near !== near) { cam.fov = this.fov; cam.near = near; cam.updateProjectionMatrix(); }
    this.dof = damp(this.dof, dof, 8, dt);
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt; this.slow = Math.max(0, this.slow - dt);
    const sdt = g.stopT > 0 ? dt * 0.1 : dt;
    this.place(sdt); this.camera(dt);
    const R = this.R, Gr = R.post.grade, G = g.game, env = this.sc.env, fl = this.opts.flash, mo = this.opts.motion;
    U.uPlayer.value.set(g.p.x, g.p.y, g.p.z);
    this.sc.update(dt, this.time);
    this.fx.update(sdt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2); this.chillV = Math.max(0, this.chillV - dt * 0.3); this.dip = Math.max(0, this.dip - dt * 1.8);

    let fade = this.fade; const warp = this.warp = Math.max(0, this.warp - dt * 1.2);
    if (this.fadeT >= 0) { this.fadeT += dt; const u = this.fadeT / T.fadeS; const end = g.si >= g.scene.steps.length - 1 && (!g.talk || g.talk.seen >= g.talk.total); fade = Math.max(fade, end ? smooth(u) : Math.sin(Math.min(1, u) * Math.PI)); if (u >= 1 && !end) this.fadeT = -1; }
    let frost = 0, warm = g.st.finale ? 0.5 : 0, edge = this.hurtV * 0.7, blur = 0;
    if (G) {
      if (G.kind === 'hold') { if (!G.inside && G.started) edge = Math.max(edge, 0.35 + (1 - G.grip) * 0.4); if (G.def.id === 'spare') warm = G.progress * 0.6; }
      if (G.kind === 'arena' && G.lives === 1) edge = Math.max(edge, 0.2);
      if (G.kind === 'fly' && G.boosting) blur = 0.04;
      if (G.kind === 'battle') { frost = G.me.out ? 0.9 : G.me.hp * 0.8; edge *= 0.4; blur = G.kick * 0.05; }
    }
    this.darkV = damp(this.darkV, g.st.dark, 3, dt); this.frostV = damp(this.frostV, Math.max(frost, this.chillV * 0.5), G?.kind === 'battle' ? 6 : 2.5, dt); this.warmV = damp(this.warmV, warm, 2, dt);
    const z = v => (v < 0.005 ? 0 : v);
    Gr.uShift.value.set(z(this.frostV), z(warp * Math.max(0.15, mo)), env.flat || 0, z(this.warmV));
    Gr.uFx.value.set(blur * mo, edge * Math.max(0.3, fl), this.flashV * fl * 0.6, clamp(Math.max(fade, this.darkV * 0.9, this.dip), 0, 1));
    Gr.uDof.value.set(this.dofAt, this.dof * this.opts.dof);
    R.render(dt, this.cine && this.camAt.distanceTo(this.focus) > 15 ? this.camAt : this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
