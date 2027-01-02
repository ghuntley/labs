// Draws a Game: scenery, cast, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer, QUALITY, LEVELS } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery, beamMaterial, glowMat, cu } from './gfx/scenery.js';
import { makeLight, makeShadow, makeVeil, makeWave, makeStrike, makeGate, setAlpha } from './gfx/spells.js';
import { model, instance } from './gfx/kit.js';
import { loadBody, loadClips, Figure } from './gfx/actors.js';
import { U } from './gfx/materials.js';
import { LOOK, FACE, bodyOf } from './cast.js';
import { lookFor } from './looks.js';
import { modelsIn } from './sim.js';
import { T } from './tuning.js';
import { peerColor } from './net.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng, smooth } from './util.js';

export { QUALITY, LEVELS };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const GOLD = 0xffc860, BLUE = 0x80c0ff;
const THEME = { light: { pick: 0xffd890, haz: 0x7040e0 }, essence: { pick: 0xffe0a0, haz: 0x8090c0 }, resist: { pick: 0xffe0a0, haz: 0xff2040 }, crowd: { pick: 0xffd890, haz: 0xc04050 } };

const IN_GAME = new Set(['gameStart', 'note', 'beat', 'pick', 'won']);

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.sc = new Scenery(this.R, this.fx);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.yaw = Math.PI; this.pitch = 0.2; this.lookT = 9; this.zoom = 1;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.fov = T.fovDeg;
    this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.fade = 1; this.time = 0; this.dof = 0; this.dofAt = 5;
    this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.peerFigs = new Map(); this.peers = []; this.wisps = [];
    this.K = {}; this.B = {}; this.gen = 0; this.mouth = null;
    this.orbGeo = new THREE.IcosahedronGeometry(1, 2);
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; }
  setQuality(l) { this.R.setQuality(l); this.fx.k = this.R.q.fx; if (this.sc.env && this.sc.root) { const G = this.R.post.grade; this.sc.base.fog.copy(G.uFog.value); this.sc.base.hemi = this.R.hemi.intensity; } }

  // ------------------------------------------------------------------ loading
  async preload(g) {
    const bodies = new Set([...modelsIn(g.scene), ...g.L.crowd.map(c => c.model)]);
    if (g.L.extras.some(e => e.k === 'flock')) bodies.add('centaur');
    await Promise.all([loadClips(), ...[...bodies].map(async b => { this.B[b] = await loadBody(b); }), ...['ball'].map(async k => { this.K[k] = await model(k); })]);
  }
  async load(g) {
    const gen = ++this.gen, alive = () => gen === this.gen;
    const pre = this.preload(g); pre.catch(() => {});
    this.clear();
    if (!await this.sc.build(g.L, lookFor(g.scene.set, g.st.look), g.st.look, alive)) return false;
    await pre;
    if (!alive()) return false;
    this.setup(g);
    return true;
  }
  clear() {
    for (const f of this.figs.values()) f.dispose();
    for (const e of this.crowd) e.f.dispose();
    this.figs.clear(); this.crowd = []; this.peerFigs.clear(); this.objs.clear();
    if (this.root) { this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); }); this.R.scene.remove(this.root); this.root = null; }
    this.g = null; this.craft = null; this.ball = null;
  }
  own(geo, mat, parent = this.root) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; }
  glow(color, i = 4, o = {}) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), ...o }); }
  orb(color, r, i = 3, parent = this.root) { const m = new THREE.Mesh(this.orbGeo, this.glow(color, i)); m.userData.ownMat = true; m.scale.setScalar(r); parent.add(m); return m; }
  figure(id, modelName, extra = {}, parent = this.root) {
    const d = this.B[modelName]; if (!d) return null;
    const f = new Figure(d, { ...LOOK[id], ...extra }); f.id = id; f.dis = 0; parent.add(f.root); return f;
  }
  prop(name, s = 1, parent = this.root) { const o = instance(this.K[name]); o.scale.setScalar(s); parent.add(o); return o; }

  setup(g) {
    this.g = g; const L = g.L, r = rng(L.seed + 7);
    this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.time = 0; this.trauma = this.hurtV = this.flashV = 0; this.snap = true; this.shot = null; this.boltT = 4; this.lightning = 0;
    this.warp = 0; this.tesserT = -1; this.fadeT = -1; this.darkV = g.st.dark; this.frostV = g.st.frost; this.warmV = 0; this.burst = 0; this.gustV = 0; this.chillV = 0; this.dip = 0;
    this.shiftX = this.shiftY = 0; this.yaw = g.p.yaw; this.pitch = 0.2; this.lookT = 9; this.fov = T.fovDeg; this.gshot = null; this.blobGeo = null; this.side = r() < 0.5 ? 1 : -1;
    this.R.post.grade.uEdge.value.setRGB(0.5, 0.03, 0.05);
    for (const [t, on] of Object.entries(g.st.tags)) this.sc.show(t, on);
    if (g.o.ride) this.setupRide(g);
    else if (!g.o.vision) for (const a of g.actors) this.figFor(a);
    this.wisp = null; if (g.o.vision) { this.wisp = makeLight(0xffe0a0, 0.4, 3, false); this.root.add(this.wisp); }

    const budget = Math.min(1, Math.max(0.2, this.R.q.density));
    g.L.crowd.forEach((c, i) => {
      if (!c.vision && !c.keep && (i * 0.618) % 1 >= budget) return;
      const f = this.figure('x' + i, c.model, { scale: c.scale, tint: c.tint, seed: c.group || c.march ? 0 : r() * 10, walk: c.march ? 'march' : undefined, shadow: this.R.q.density > 0.7 });
      if (!f) return;
      const e = { ...c, f, x0: c.x, z0: c.z, speed: 0, acc: 0, gone: false };
      if (c.ball) e.b = this.prop('ball', 1.1);
      if (c.pose === 'skip') { e.rope = this.own(new THREE.TorusGeometry(0.75, 0.012, 4, 20, Math.PI), new THREE.MeshBasicMaterial({ color: 0x8a8078 })); e.rope.scale.set(0.6, 1, 1); }
      this.crowd.push(e);
    });
    if (g.st.indoors) for (const e of this.crowd) if (e.group) e.gone = true;
    const fl = this.sc.flock;
    if (fl) for (let i = 0; i < Math.max(2, Math.round(fl.n * budget)); i++) this.crowd.push({ f: this.figure('flock', 'centaur', { shadow: false, scale: 1.3 }), fly: { ...fl, ph: i * 1.7, r: fl.r * (0.7 + (i % 3) * 0.25), y: fl.y + (i % 3) * 8 } });
    if (L.ballAt) { this.ball = this.prop('ball', 1.2); this.ball.position.set(L.ballAt.x, L.ground(L.ballAt.x, L.ballAt.z), L.ballAt.z); }
    // a soft contact shadow under each figure
    this.blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP; void main(){ gl_FragColor=vec4(0.,0.,0.,(1.-smoothstep(.1,1.,length(vP)))*.45); }' });
    this.blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const keep = new THREE.Object3D(); keep.geometry = this.blobGeo; keep.material = this.blobMat; keep.userData.own = keep.userData.ownMat = true; this.root.add(keep);
    this.place(0); this.camera(0);
    for (let i = 0; i < 10; i++) { this.fx.update(0.15); this.sc.update(0.15, this.time); }
  }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (!f && !a.hidden) {
      const extra = this.g.scene.set === 'council' && ['whatsit', 'who'].includes(a.id) ? { ghost: 0.35, aura: 0xc0d0ff } : {};
      f = this.figure(a.id, a.model, extra); if (f) { this.figs.set(a.id, f); f.taken = a.taken; f.tk = a.taken; }
    }
    return f;
  }
  makeWisp(color, r) {
    const o = new THREE.Group(); this.root.add(o); this.orb(color, r * 0.28, 3, o);
    const h = this.own(new THREE.SphereGeometry(r * 1.6, 16, 12), glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,2.5)*uA,1.); }', cu(color, 0.8), { side: THREE.FrontSide }), o);
    o.userData.h = h; return o;
  }
  setupRide(g) {
    const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); this.root.add(root);
    const mount = this.figure('uriel', 'centaur', { scale: 1.25 }, tilt);
    const seat = mount.def.marks.seat;
    const kids = [['cw', 'charles', 0.28], ['meg', 'meg', -0.12], ['cal', 'calvin', -0.55]].map(([id, m, z]) => { const f = this.figure(id, m, {}, tilt); f.root.position.set(0, (seat[1] + 0.08) * 1.25, z * 1.25); this.figs.set(id, f); return f; });
    this.figs.set('uriel', mount);
    this.craft = { root, tilt, mount, kids };
  }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = 0xffffff) { this.flashV = Math.max(this.flashV, n); this.R.post.grade.uFlashCol.value.set(c); }
  strike(near = 1) { this.lightning = near; this.flash(0.25 * near, 0x90a8ff); this.shake(0.25 * near); }
  sparkle(p, color = GOLD, n = 30, r = 0.6) {
    for (let i = 0; i < n * this.fx.k; i++) this.fx.emit(p.x + rnd(r), p.y + Math.random() * 1.9, p.z + rnd(r), { color, i: 4, s0: 0.06, s1: 0, vx: rnd(0.6), vy: 0.3 + Math.random(), vz: rnd(0.6), life: 0.8 + Math.random() * 0.8, drag: 1 });
    this.fx.glowAt(V3(p.x, p.y + 1, p.z), color, 1.6, 0.5, 1.5);
  }
  async relight(look) {
    const g = this.g; this.dip = 1;
    await this.sc.setLook(lookFor(g.scene.set, look), look).catch(() => {});
  }

  handle(g, e) {
    if (this.g !== g) return;
    const fx = this.fx, p = g.p, G = g.game;
    if (!G && IN_GAME.has(e.type)) return;
    switch (e.type) {
      case 'show': { const f = this.figFor(e.a); if (f) { f.init = false; f.dis = 1; f.tk = e.a.taken; } break; }
      case 'hide': { const f = this.figs.get(e.a.id); if (f) { f.leaving = true; } break; }
      case 'cut': this.snap = true; this.shot = null; for (const f of this.figs.values()) f.init = false; break;
      case 'act': this.figs.get(e.a?.id)?.act(e.clip); break;
      case 'look': this.relight(e.n); break;
      case 'cam': this.snap = true; this.shot = null; break;
      case 'tag': this.sc.show(e.t, e.on); if (e.t === 'table' && e.on) this.sparkle({ x: 0, y: 0, z: -62 }, 0xff8060, 40, 1.2); if (e.t === 'gate') this.shake(0.2); break;
      case 'gift': this.sparkle(p, e.n === 'faults' ? 0xff9060 : e.n === 'glasses' ? BLUE : GOLD, 50); fx.wave(at(p, 1), GOLD, 2.5, 0.8, 1.5); break;
      case 'tesser': this.tesserT = 0; this.tesserDark = e.dark; this.shake(0.4); break;
      case 'fade': this.fadeT = 0; break;
      case 'finale': this.sparkle(p, GOLD, 60, 3); break;
      case 'sfx':
        if (e.n === 'thunder') this.strike();
        else if (['slam', 'thud', 'smash', 'hit'].includes(e.n)) this.shake(0.3);
        else if (e.n === 'boom') { this.shake(0.6); this.flash(0.5, 0xc0d0ff); }
        else if (e.n === 'gust') this.gustV = 1;
        else if (e.n === 'pulse' || e.n === 'howl') { this.shake(0.5); this.hurtV = 0.7; }
        break;
      case 'fx': this.effect(g, e); break;
      case 'visited': fx.burst(at(e, 1), { color: e.sp.kind === 'see' ? BLUE : GOLD, n: 14, speed: 2, grav: -1.2, life: 0.8, size: 0.04 }); break;
      case 'talkEnd': this.yaw = p.yaw; { const t = g.target; if (t) { const q = g.spotPos(t); if (dist2(q, p) > 2) this.yaw = Math.atan2(q.x - p.x, q.z - p.z); } } break;
      case 'gameStart': this.clearGame(); this.snap = true; if (G.kind === 'arena') { this.yaw = p.yaw; this.pitch = 0.5; } break;
      case 'gameEnd': this.clearGame(); this.snap = true; this.pitch = 0.2; this.yaw = p.yaw; break;
      case 'shove': this.shake(0.35); this.hurtV = 0.4; break;
      case 'note': { const c = G.off ? 0x80c0ff : GOLD; fx.burst(at(p, 1.2), { color: c, n: e.perfect ? 12 : 6, speed: 1.8, grav: -1, life: 0.7, size: 0.04 }); break; }
      case 'beat': if (G.off && !e.lead) { this.hurtV = Math.max(this.hurtV, 0.25); if (g.L.core) fx.wave(V3(g.L.core.x, 2.6, g.L.core.z), 0xff2040, 7, 0.6, 1); } break;
      case 'right': fx.burst(at(p, 1.5), { color: GOLD, n: 16, speed: 2.5, grav: 0 }); break;
      case 'wrong': this.hurtV = 0.4; break;
      case 'gate': fx.wave(at(e.q), GOLD, e.q.r * 1.2, 0.22, 1.2); fx.burst(at(e.q), { color: GOLD, n: 24, speed: e.q.r * 2, size: 0.3, grav: 0, life: 0.7 }); break;
      case 'pick': { const c = THEME[G.theme].pick; fx.burst(V3(e.k.x, p.y + 1, e.k.z), { color: c, n: 20, speed: 3, grav: -1.5, life: 0.8 }); fx.wave(V3(e.k.x, p.y + 1, e.k.z), c, 2, 0.4); break; }
      case 'hurt': this.hurtV = 0.9; this.shake(0.5); this.figs.get('meg')?.act('hit'); break;
      case 'dash': fx.burst(at(p, 0.8), { color: 0xc0d8ff, n: 10, speed: 2, grav: 0, life: 0.4 }); break;
      case 'strike': { (this.blasts ||= []).push({ id: e.s.id, x: e.s.x, z: e.s.z, r: e.s.r, t: 0 }); const q = V3(e.s.x, p.y + 0.3, e.s.z); fx.wave(q, 0xff2040, e.s.r * 1.3, 0.35, 2); fx.burst(q, { color: 0xff3050, n: 14, speed: 5, grav: 4 }); if (g.L.core) fx.bolt(V3(g.L.core.x, 3, g.L.core.z), q, 0xff3050, 0.05, 0.2); break; }
      case 'folded': fx.burst(at(p, 1.5), { color: BLUE, n: 30, speed: 3, grav: 0, life: 1 }); break;
      case 'won':
        fx.burst(at(p, 1.4), { color: GOLD, n: 36, speed: G.kind === 'fly' ? 14 : 4, size: G.kind === 'fly' ? 0.3 : 0.06, grav: 0.5, life: 1.2 });
        if (G.cfg.nova) { this.flash(0.8, 0xffe0b0); this.shake(0.5); this.burst = 0.75; }
        if (G.cfg.love) { this.flash(0.6, 0xffd890); this.sparkle(g.byId.cw || p, GOLD, 80, 1); }
        break;
      case 'lost': this.shake(0.5); this.hurtV = 1; break;
      case 'courage': fx.wave(at(p, 1), 0x80ffc0, G?.kind === 'fly' ? 12 : 3, 0.7); this.sparkle(p, 0x80ffc0, 24); break;
      case 'aid': fx.burst(at(p, 1.2), { color: 0x80ffc0, n: 6, speed: 2, grav: -1, life: 0.6 }); break;
    }
  }
  effect(g, e) {
    const H = this.sc.hooks, m = e.m && { x: e.m.x, y: g.L.ground(e.m.x, e.m.z), z: e.m.z };
    switch (e.n) {
      case 'gust': this.gustV = 1; this.shake(0.2); break;
      case 'chill': this.chillV = 1; break;
      case 'shimmer': case 'vanish': this.sparkle(m, 0xb0c0ff, 40); break;
      case 'transform': this.flash(0.9, 0xfff0e0); this.sparkle(m, 0xffffff, 90, 1.5); for (let i = 0; i < 6; i++) this.fx.wave(at(m, 1.5), new THREE.Color().setHSL(i / 6, 1, 0.6).getHex(), 3 + i, 0.8 + i * 0.15, 1.5); break;
      case 'taken': if (e.v > 0) { this.hurtV = 0.5; this.flash(0.2, 0x6080ff); } else if (e.a) this.sparkle(e.a, GOLD, 40); break;
      case 'vision': this.snap = true; this.dip = 0.8; break;
      case 'indoors': for (const c of this.crowd) if (c.group) { if (e.now) c.gone = true; else c.leaving = 0.001; } break;
      case 'lift': if (H.lift) H.lift.material.uniforms.uA.value = 1; this.shake(0.3); break;
      case 'pass': this.warp = 0.8; this.flash(0.4, BLUE); break;
      case 'song': if (H.song) H.song.k = e.v ? 1 : 0; break;
      case 'lightsoff': this.dip = 0.4; break;
    }
  }
  clearGame() {
    this.blasts = [];
    for (const [k, o] of this.objs) if (k[0] === 'g') { o.userData.f?.dispose(); o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); this.root.remove(o); this.objs.delete(k); }
    if (this.sc.hooks.disc) this.sc.hooks.disc.visible = false;
  }

  // ------------------------------------------------------------------ per frame
  speaker(g) { const l = g.line || g.cue?.line || (g.game?.kind === 'quiz' && g.phase === 'play' ? g.game.q?.line : null); return l; }
  animate(f, a, dt, s) { f.root.position.set(a.x, a.y, a.z); f.root.rotation.y = a.yaw; f.update(dt, s); }

  place(dt) {
    const g = this.g, p = g.p, L = g.L, fx = this.fx, t = this.time, G = g.game, cam = this.R.cam.position;
    const line = this.speaker(g), spk = line && line.w !== 'think' ? g.actor(line.w) : null, inner = line?.w === 'think';
    const pulse = G?.kind === 'rhythm' ? G.pulse : Math.pow(Math.max(0, Math.sin(t * (L.id === 'dome' ? 3.77 : 3))), 4);
    U.uPulse.value = this.R.pulse = pulse;
    const lis = g.talk ? g.listener() : null;

    if (!this.craft && !g.o.vision) for (const a of g.actors) {
      const f = this.figFor(a); if (!f) continue;
      if (a.hidden) {
        if (f.leaving && f.dis < 1 && dt > 0) { f.dis = Math.min(1, f.dis + dt * 1.8); f.dissolve = f.dis; f.update(dt, { pose: a.pose, seat: a.seat }); }
        else { f.leaving = false; f.root.visible = false; }
        continue;
      }
      f.leaving = false; f.dis = Math.max(0, f.dis - dt * 1.5); f.dissolve = f.dis;
      f.root.visible = !(a === p && this.hideHero);
      f.tk = damp(f.tk, a.taken, 4, dt); f.taken = f.tk;
      const talking = spk === a && a.id !== 'red' && a.id !== 'it';
      const s = { speed: a.speed, pose: a.pose, seat: a.seat, talk: talking, mouth: talking && this.mouth !== null ? this.mouth : undefined, face: (spk === a || (inner && a === p)) ? FACE[line.m] : '' };
      const look = g.talk ? (spk === a ? lis : spk || (a === p ? null : p)) : null;
      if (look && look !== a && dist2(look, a) < 12) { s.look = wrap(Math.atan2(look.x - a.x, look.z - a.z) - a.yaw); s.lookUp = Math.atan2((look.y + look.h) - (a.y + a.h), Math.max(1, dist2(look, a))) * 0.7; }
      if (a.pose === 'bounce') { const ph = a.odd ? t * 1.3 + Math.sin(t * 2.1) * 0.3 : t * 1.6; s.beat = Math.abs(Math.sin(ph * Math.PI)); this.dribble(f, a, s.beat); }
      else if (f.ball) f.ball.visible = false;
      if (a.model === 'brain') { s.pulse = pulse * (G?.cfg.love ? 1 - G.progress * 0.7 : 1); }
      if (a.pose === 'lie' && g.st.dark > 0.5) s.asleep = true;
      if (a === p && G && g.phase === 'play' && a.pose === 'idle') {
        if (G.kind === 'hold') s.pose = G.cfg.love ? 'open' : G.mode === 'pull' || G.def.id === 'grip' ? 'pull' : G.mode === 'resist' ? 'brace' : G.mode === 'charge' ? 'open' : 'idle';
        if (G.kind === 'rhythm' && G.off) s.pose = 'hold';
      }
      if (a === p && G?.kind === 'arena') f.root.visible = f.root.visible && !(G.mercy > 0 && Math.floor(t * 5) % 2 && this.opts.flash > 0.3);
      let aura = 0;
      if (a === p && g.courage > 0) { aura = 0.35; f.u.uAura.value.set(0x80ffc0); }
      if (G?.cfg.love && (a === p || a.id === 'cw')) { aura = a === p ? 0.2 + G.progress * 0.5 : G.progress * 0.6; f.u.uAura.value.set(GOLD); }
      if (a.id === 'uriel') aura = 0.12;
      f.aura = aura;
      let yaw = a.yaw;
      if (g.talk && this.shot?.subj === a && this.shot.other && a.pose === 'idle' && !a.path) { // cheat toward the lens
        const o = this.shot.other, c = this.shot.pos, to = Math.atan2(o.x - a.x, o.z - a.z), tc = Math.atan2(c.x - a.x, c.z - a.z);
        f.cheat = turn(f.cheat ?? a.yaw, to + wrap(tc - to) * 0.45, 8, dt || 1); yaw = f.cheat; s.look = 0;
      } else f.cheat = undefined;
      f.root.position.set(a.x, a.y + (a.pose === 'float' ? 0.3 : 0), a.z); f.root.rotation.y = yaw;
      if (L.flat) { f.root.scale.set(1.1 + Math.sin(t * 3) * 0.03, 1, 0.04); f.root.rotation.y = 0; }
      f.update(dt, s);
      if (a !== p && !g.talk && !this.cine && a.model !== 'brain' && this.blocks(a.x, a.z, a.r, a.h)) f.root.visible = false;
      if (this.blobGeo && !L.float && !L.flat && a.model !== 'brain') {
        if (!f.blob) { f.blob = new THREE.Mesh(this.blobGeo, this.blobMat); f.blob.scale.setScalar(Math.max(0.3, a.r * 1.5)); this.root.add(f.blob); }
        f.blob.position.set(a.x, a.y + 0.03, a.z); f.blob.visible = f.root.visible && a.pose !== 'sit';
      }
    }
    for (const [id, f] of this.figs) if (f.blob && g.byId[id]?.hidden) f.blob.visible = false;
    if (this.ball) this.ball.visible = g.st.ball && !g.byId.matron?.hidden;

    this.placeCrowd(g, dt);
    this.placeMarks(g, dt);
    if (G) this.placeGame(g, G, dt);
    else if (this.craft) { this.craft.root.position.set(p.x, p.y, p.z); }
    if (this.wisp) { this.wisp.visible = !!G && (G.kind === 'arena' || G.kind === 'fly'); if (this.wisp.visible) { this.wisp.position.set(p.x, p.y + 1, p.z); this.wisp.scale.setScalar(G.kind === 'fly' ? 3.2 : 1); this.wisp.userData.spin.rotation.y = t * 3; if (dt > 0) fx.emit(p.x + rnd(G.kind === 'fly' ? 0.6 : 0.1), p.y + 1 + rnd(G.kind === 'fly' ? 0.6 : 0.1), p.z, { color: GOLD, i: 2, s0: G.kind === 'fly' ? 0.35 : 0.12, s1: 0, life: 0.4, a: 0.5 }); } }
    if (this.gustV > 0.05 && dt > 0 && !L.indoor) for (let i = 0; i < 3 * fx.k; i++) fx.emit(p.x - 6, p.y + Math.random() * 3, p.z + rnd(6), { soft: true, color: 0xa06030, a: 0.8, vx: 10, vy: rnd(), vz: rnd(), s0: 0.05, s1: 0.05, life: 1.2 });
    this.placePeers(g, dt);
    this.focus.set(p.x, p.y, p.z);
  }
  // Does someone stand between the following camera and the player?
  blocks(x, z, r, h) {
    const c = this.R.cam.position, p = this.g.p, G = this.g.game;
    if (Math.hypot(x - c.x, z - c.z) < 0.8 + r * 1.6) return true;
    if (G && G.kind !== 'arena') return false;
    const vx = p.x - c.x, vz = p.z - c.z, l2 = vx * vx + vz * vz; if (l2 < 1) return false;
    const u = ((x - c.x) * vx + (z - c.z) * vz) / l2; if (u <= 0 || u > 0.85) return false;
    const gap = Math.hypot(c.x + vx * u - x, c.z + vz * u - z);
    return gap < r + 0.15 && lerp(c.y, p.y + 1, u) < p.y + h;
  }
  dribble(f, a, beat) {
    if (!f.ball) f.ball = this.prop('ball', 1.1);
    f.ball.visible = true;
    const fx_ = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    f.ball.position.set(a.x + fx_ * 0.4 - fz * 0.18, a.y + beat * 0.55, a.z + fz * 0.4 + fx_ * 0.18);
  }

  placeCrowd(g, dt) {
    const L = g.L, cam = this.R.cam.position, t = this.time, G = g.game;
    const ph = G?.kind === 'rhythm' ? G.t / G.beat : t * 1.6, beat = Math.abs(Math.sin(ph * Math.PI));
    for (const e of this.crowd) {
      const f = e.f;
      if (e.fly) {
        const F = e.fly, a = t * 0.18 + F.ph; f.root.position.set(F.x + Math.cos(a) * F.r, F.y + Math.sin(a * 2) * 4, F.z + Math.sin(a) * F.r);
        f.root.rotation.set(0, -a, -0.3, 'YXZ'); f.root.visible = f.root.position.distanceTo(cam) < 700; if (f.root.visible) f.update(dt, { fly: true }); continue;
      }
      let vis = !e.gone && (!e.hidden || e.leaving) && (!e.vision || g.st.vision === e.vision) && (e.vision || Math.hypot(e.x - cam.x, e.z - cam.z) < 75);
      if (e.leaving && !e.gone) {
        e.leaving += dt;
        if (e.group === 'moms') { if (e.leaving > 4.5) e.gone = true; }
        else if (e.leaving > 1) {
          const dx = e.home[0] - e.x, dz = e.home[1] - e.z, d = Math.hypot(dx, dz);
          if (d < 0.2) { e.gone = true; vis = false; } else { e.speed = 2.2; e.x += dx / d * Math.min(d, 2.2 * dt); e.z += dz / d * Math.min(d, 2.2 * dt); e.yaw = Math.atan2(dx, dz); e.pose = 'idle'; }
        }
      }
      if (e.walk) { const dir = Math.sign(e.walk[0]); e.speed = 1.4; e.x = ((e.x0 + dir * t * 1.4 + 24) % 48 + 48) % 48 - 24; vis = Math.abs(e.z - cam.z) < 80 && G?.theme !== 'crowd'; }
      if (vis && !e.vision && !g.talk && !this.cine && this.blocks(e.x, e.z, e.model === 'beast' ? 0.8 : 0.3, e.model === 'beast' ? 3 : 1.7)) vis = false;
      f.root.visible = vis; if (e.b) e.b.visible = vis && e.pose === 'bounce'; if (e.rope) e.rope.visible = vis && e.pose === 'skip';
      if (!vis) continue;
      e.acc += dt; const far = Math.hypot(e.x - cam.x, e.z - cam.z) > 35;
      if (far && e.acc < 0.08 && f.init) continue;
      const y = L.ground(e.x, e.z), hop = e.pose === 'skip' ? beat * 0.12 : 0;
      f.root.position.set(e.x, y + hop, e.z); f.root.rotation.y = e.yaw;
      f.update(e.acc, { speed: e.speed, pose: e.pose === 'skip' ? 'idle' : e.pose, seat: e.seat, beat, talk: e.talk || (e.group === 'moms'), lookUp: e.lookUp });
      e.acc = 0;
      const sx = Math.sin(e.yaw), sz = Math.cos(e.yaw);
      if (e.b) e.b.position.set(e.x + sx * 0.4 - sz * 0.18, y + beat * 0.55, e.z + sz * 0.4 + sx * 0.18);
      if (e.rope) { e.rope.position.set(e.x, y + 0.72, e.z); e.rope.rotation.set(ph * Math.PI * 2 + Math.PI, e.yaw, 0, 'YXZ'); }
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
      const c = this.craft, k = G.vx / T.flySteerMps, ahead = G.at(G.d + 10, G.x, G.y), slope = Math.atan2(ahead.y - p.y, 10);
      if (c) {
        c.root.position.set(p.x, p.y - 2, p.z); c.root.rotation.set(0, Math.PI - k * 0.25, 0);
        c.tilt.rotation.set(-slope * 0.7 - G.vy / T.flySteerMps * 0.25, 0, -k * 0.5);
        const line = g.cue?.line, who = line && bodyOf(line.w);
        c.mount.update(dt, { fly: true, talk: who === 'uriel', flap: G.boosting ? 6 : 4.2 });
        for (const f of c.kids) f.update(dt, { pose: 'ride', talk: who === f.id, face: who === f.id ? FACE[line.m] : 'smile', mouth: who === f.id && this.mouth !== null ? this.mouth : undefined });
        if (dt > 0 && Math.random() < 0.7) for (const s of [-1, 1]) { const w = c.tilt.localToWorld(V3(s * 5, 3.4, -0.5)); fx.emit(w.x, w.y, w.z, { color: new THREE.Color().setHSL((t * 0.3 + s * 0.2) % 1, 0.9, 0.6), i: 2, s0: 0.25, s1: 0, life: 0.8, a: 0.6 }); }
      }
      if (dt > 0 && Math.random() < 0.8) fx.emit(p.x + rnd(25), p.y + rnd(14), p.z - 80, { color: 0xffffff, i: 1, s0: 0.12, s1: 0.12, life: 2.2, a: 0.4 });
      const next = G.next;
      for (const q of G.gates) {
        const o = this.obj('g' + q.i, () => { const m = makeGate(G.cfg.color ? new THREE.Color(G.cfg.color).getHex() : G.name === 'cosmos' ? 0x90c0ff : GOLD, q.r); m.position.set(q.x, q.y, q.z); this.root.add(m); return m; });
        o.visible = !q.st && q.d - G.d < 500 && !this.noMarks;
        if (o.visible) { o.userData.mat.uniforms.uA.value = (q === next ? 1.3 : 0.4) * clamp((q.d - G.d) / 40, 0.15, 1); o.scale.setScalar(q === next ? 1 + Math.sin(t * 5) * 0.03 : 1); }
      }
    } else if (G.kind === 'arena') {
      const th = THEME[G.theme], y = L.ground(G.C.x, G.C.z);
      if (this.sc.hooks.disc) { this.sc.hooks.disc.visible = true; this.sc.hooks.disc.scale.setScalar(G.R / 13); }
      else fx.decal('arena', G.C.x, y, G.C.z, G.R, 0, 0x806040, 4);
      for (const o of this.objs.values()) o.userData.live = false;
      for (const k of G.picks) {
        const o = this.obj('gp' + k.id, () => { const m = makeLight(th.pick, 0.36, k.id); this.root.add(m); return m; });
        o.position.set(k.x, y + 1 + Math.sin(t * 3 + k.id) * 0.15, k.z); o.scale.setScalar(smooth(k.t * 3)); o.userData.spin.rotation.y = t * 1.8 + k.id;
        if (Math.random() < dt * 8) fx.emit(k.x + rnd(0.3), y + 1 + rnd(0.3), k.z + rnd(0.3), { color: th.pick, i: 3, s0: 0.05, s1: 0, vy: 0.5, life: 0.8 });
      }
      for (const h of G.haz) {
        if (h.march) {
          const o = this.obj('gh' + h.id, () => { const m = new THREE.Group(); this.root.add(m); m.userData.f = this.figure('m' + h.id, h.id % 3 ? 'citizen' : 'citizeness', { walk: 'march', seed: 0 }, m); return m; });
          o.position.set(h.x, y, h.z); o.rotation.y = h.a; o.userData.f?.update(dt, { speed: h.v || 2.8, pose: 'idle' });
          fx.decal('h' + h.id, h.x, y, h.z, h.r, 1, th.haz, 0);
          continue;
        }
        const dark = G.theme === 'light', col = h.kind ? (dark ? 0xc03080 : 0xd08090) : th.haz;
        const o = this.obj('gh' + h.id, () => { const m = dark ? makeShadow(h.r, col, h.id * 1.7) : makeVeil(h.r, col, h.id * 1.7); this.root.add(m); return m; });
        o.position.set(h.x, y + (dark ? 1.3 + Math.sin(t * 2 + h.id) * 0.15 : 1.1), h.z);
        if (!dark) { const k = clamp((Math.hypot(h.x - this.camPos.x, h.z - this.camPos.z) - 1.5) / 3, 0.15, 1); for (const c of o.userData.spin.children) c.material.uniforms.uA.value = k; }
        o.userData.spin.rotation.y = t * (dark ? 0.6 : 0.9) + h.id;
        fx.decal('h' + h.id, h.x, y, h.z, h.r, 1, h.kind ? 0xff4060 : th.haz, 0);
        if (Math.random() < dt * 10) fx.emit(h.x + rnd(0.8), y + 0.6 + Math.random() * 1.2, h.z + rnd(0.8), { soft: true, k: 1, color: dark ? 0x08040c : 0x30323a, a: dark ? 0.5 : 0.3, s0: 0.5, s1: 1.3, life: 1.3, vy: 0.3, spin: 0.5, fin: 4 });
      }
      for (const s of G.strikes) fx.decal('k' + s.id, s.x, y, s.z, s.r, s.t / s.warn, th.haz, 0);
      for (const w of G.waves) {
        const o = this.obj('gw' + w.id, () => { const m = makeWave(th.haz); this.root.add(m); return m; });
        o.position.set(w.x, y, w.z); o.scale.set(w.r, 1, w.r); o.visible = w.t > 0; setAlpha(o, 1.2 * clamp((30 - w.r) / 8, 0, 1));
        if (w.t < 0) fx.decal('w' + w.id, w.x, y, w.z, 5, 1 + w.t / T.hazardWarnS, th.haz, 0);
      }
      for (const b of this.blasts || []) { b.t += dt; const o = this.obj('gb' + b.id, () => { const m = makeStrike(th.haz, b.r); m.position.set(b.x, y, b.z); this.root.add(m); return m; }); setAlpha(o, Math.max(0, 1.6 * (1 - b.t / 0.5))); }
      if (this.blasts?.length) this.blasts = this.blasts.filter(b => b.t < 0.5);
      for (const [k, o] of this.objs) if (k[0] === 'g' && !o.userData.live) { o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); this.root.remove(o); this.objs.delete(k); }
    } else if (G.kind === 'hold' && dt > 0) {
      const col = new THREE.Color(G.cfg.color || '#ffc860');
      if (G.inside && G.started && Math.random() < dt * 20 && !g.o.vision) fx.emit(p.x + rnd(0.5), p.y + Math.random() * 1.5, p.z + rnd(0.5), { color: col, i: 3, s0: 0.05, s1: 0, vy: 0.8, life: 0.8 });
      if (G.cfg.love && g.byId.cw && G.inside) { const c = g.byId.cw; if (Math.random() < dt * 50) fx.emit(p.x + rnd(0.25), p.y + 1.1 + rnd(0.25), p.z + rnd(0.25), { color: GOLD, i: 3, s0: 0.06, s1: 0.02, vx: (c.x - p.x) * 0.8 + rnd(0.5), vy: rnd(0.5), vz: (c.z - p.z) * 0.8, life: 1.25 }); }
      if (G.cfg.nova) this.burst = G.progress * 0.45;
    }
  }

  placePeers(g, dt) {
    const live = new Set();
    for (const pr of [...this.peers, ...this.wisps]) {
      if (g.talk && !pr.always) continue;
      live.add(pr.id);
      let o = this.peerFigs.get(pr.id);
      if (!o) { o = this.makeWisp(pr.color || peerColor(pr.id), pr.small ? 0.13 : 0.2); this.peerFigs.set(pr.id, o); }
      const fly = g.game?.kind === 'fly';
      const y = (fly ? pr.y : g.L.ground(pr.x, pr.z) + 1.3) + Math.sin(this.time * 2 + pr.id) * 0.12;
      o.position.set(pr.x, y, pr.z); o.scale.setScalar(fly ? 4 : 1); o.visible = !fly || Math.abs(pr.z - g.p.z) < 300;
      if (dt > 0 && Math.random() < dt * 15) this.fx.emit(pr.x + rnd(0.15), y + rnd(0.15), pr.z + rnd(0.15), { color: pr.color || peerColor(pr.id), i: 3, s0: fly ? 0.5 : 0.06, s1: 0, life: 0.7 });
    }
    for (const [id, o] of this.peerFigs) if (!live.has(id)) { o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); this.root.remove(o); this.peerFigs.delete(id); }
  }

  // ------------------------------------------------------------------ camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, -0.3, 1.1); this.lookT = 0; }
  clampCam(from, to) {
    const L = this.g.L;
    if (L.ceil) to.y = Math.min(to.y, (L.ceilAt ? L.ceilAt(to.x, to.z) : L.ceil) - 0.3);
    if (L.indoor || L.terrain) {
      const d = from.distanceTo(to), n = Math.ceil(d / 0.2), q = V3();
      for (let i = 1; i <= n; i++) {
        q.lerpVectors(from, to, i / n);
        let hit = L.camBlocked(q.x, q.z) || (L.circle && L.indoor && Math.hypot(q.x, q.z) > L.circle + 0.2);
        if (!hit && L.cave && (q.z < L.caveAt + 2 || from.z < L.caveAt)) hit = Math.hypot(q.x - L.cave.x, q.z - L.cave.z) > L.cave.r && (Math.abs(q.x) > 3.2 || q.z < L.cave.z || (from.z < L.caveAt - 8 && q.z > L.cave.z + L.cave.r - 2));
        if (hit) { to.lerpVectors(from, to, Math.max(0.1, (i - 1.5) / n)); break; }
      }
    }
    if (!L.float && !L.flight) { const gy = L.ground(to.x, to.z) + 0.3; if (to.y < gy) to.y = gy; }
    if (L.ceilAt) to.y = Math.min(to.y, L.ceilAt(to.x, to.z) - 0.25);
    return to;
  }
  eyeOf(a) {
    const f = this.figs.get(a.id);
    if (a.model === 'brain') return at(a, 1.4);
    const h = f?.eyeH || a.h * 0.92;
    const k = a.pose === 'sit' ? (a.seat ?? 0.46) + h * 0.45 : a.pose === 'lie' ? (a.seat || 0) + 0.25 : a.pose === 'kneel' || a.pose === 'crouch' ? h * (a.model === 'beast' ? 0.85 : 0.68) : a.pose === 'float' ? h + 0.3 : h;
    const e = at(a, k);
    if (a.pose === 'lie') { e.x -= Math.sin(a.yaw) * 0.45; e.z -= Math.cos(a.yaw) * 0.45; }
    if (a.model === 'centaur') { e.x += Math.sin(a.yaw) * 0.7; e.z += Math.cos(a.yaw) * 0.7; }
    if (a.model === 'beast') { e.x += Math.sin(a.yaw) * 0.4; e.z += Math.cos(a.yaw) * 0.4; }
    return e;
  }

  talkShot(g) {
    const k = g.talk, p = g.p, L = g.L, line = k.line;
    if (!line) return this.shot?.talk === k ? this.shot : this.wide(g, 0);
    if (this.shot?.key === k.n && this.shot.talk === k) return this.shot;
    const i = k.seen, cast = g.actors.filter(a => !a.hidden && dist2(a, p) < 14);
    let subj = line.w === 'n' ? null : g.actor(line.w);
    if (subj && subj.model === 'brain') subj = null;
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
      const base = subj.pose === 'idle' && !subj.fixed ? face : subj.yaw + clamp(wrap(face - subj.yaw), -0.6, 0.6);
      const side = this.side * (subj === p ? 1 : -1);
      const close = ['whisper', 'grief', 'tender', 'plead', 'fear'].includes(line.m) || line.w === 'think';
      const dist = (big ? 4.6 : close ? 1.7 : 2.3) * (portrait ? 1.35 : 1) * (subj.h < 1.3 ? 0.85 : 1);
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
      const look = eye.clone(); look.y -= (big ? 0.5 : 0.22) * (portrait ? 1.8 : 1);
      shot = { pos, look, fov: big ? 45 : 36, subj, other: other && other.model !== 'brain' ? other : null, focus: pos.distanceTo(eye) };
    } else shot = this.wide(g, i);
    Object.assign(shot, { key: k.n, talk: k, t: 0 });
    this.shot = shot; this.snap = true;
    return shot;
  }
  wide(g, i) {
    const p = g.p, L = g.L, portrait = this.w < this.h;
    const cast = g.actors.filter(a => !a.hidden && dist2(a, p) < 10);
    const c = V3(); for (const a of cast) c.add(at(a)); c.multiplyScalar(1 / cast.length);
    let r = 1.2; for (const a of cast) r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z) + a.r);
    if (L.focus && !L.indoor && i % 2 === 1 && !g.talk?.spot) { // establish the place
      const f = at(L.focus), dir = f.clone().sub(c).setY(0).normalize();
      const pos = c.clone().addScaledVector(dir, -(r + 3.5)).add(V3(dir.z * 1.2, 1.5, -dir.x * 1.2));
      const look = c.clone().addScaledVector(dir, 30); look.y = c.y + clamp((f.y - c.y) / Math.max(30, dist2(f, c)) * 30, 2, 12) * 0.6;
      return { pos: this.clampCam(c.clone().setY(c.y + 1.5), pos), look, fov: 55, subj: null, talk: g.talk, t: 0 };
    }
    const small = L.indoor && L.ceil < 4, dist = clamp(r * (portrait ? 2.8 : 2.1) + 2.2, 3, small ? 5.5 : 14), anchor = c.clone().setY(c.y + 1.3);
    let best = -1e9, pos; const a0 = (g.L.seed % 7) + i * 1.9;
    for (let j = 0; j < 12; j++) {
      const a = a0 + j * 0.52, want = c.clone().add(V3(Math.sin(a) * dist, 1.6 + (i % 2) * 0.5 + r * 0.15, Math.cos(a) * dist)), q = this.clampCam(anchor, want.clone());
      // prefer seeing faces and keeping people apart on screen
      let sc = -want.distanceTo(q) * 3 - j * 0.05;
      if (L.roomOf && L.roomOf(q.x) !== L.roomOf(p.x)) sc -= 20;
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
      if (L.roomOf && L.roomOf(q.x) !== L.roomOf(p.x)) sc -= 20;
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
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = T.camFollowPerS, dof = 0, lens = 0, roll = 0;
    this.lookT += dt;
    const fixed = L.cams[g.st.vision || g.st.cam || (G && 'game:' + G.def.id)];
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); if (!c.dof && !L.flight && !L.float) { lens = T.lensPlay; this.dofAt = Math.min(this.dofAt, 14); } }
    else if (G?.kind === 'fly') {
      const d = (this.craft ? 13 : 16) * (portrait ? 1.5 : 1), c = G.at(G.d - d, G.x * 0.85, G.y * 0.85), a = G.at(G.d + 30, G.x, G.y);
      pos = V3(c.x, c.y + (this.craft ? 4.5 : 3), c.z); look = V3(lerp(p.x, a.x, 0.6), lerp(p.y, a.y, 0.6) + 1, a.z);
      if (this.snap || !this.fcam) this.fcam = pos.clone();
      this.fcam.x = damp(this.fcam.x, pos.x, 6, dt); this.fcam.y = damp(this.fcam.y, pos.y, 5, dt); this.fcam.z = pos.z; pos = this.fcam.clone();
      k = 1000; fov = (60 + (G.boosting ? 8 * this.opts.motion : 0)) * (portrait ? 1.25 : 1); roll = -G.vx / T.flySteerMps * 0.08 * this.opts.motion;
    } else if (g.o.vision) {
      if (G?.kind === 'arena') { pos = V3(p.x * 0.6, 11 * wide, p.z * 0.6 + 15 * wide); look = V3(p.x * 0.7, 0, p.z * 0.7 - 3); k = 4; fov = 55 * (portrait ? 1.2 : 1); }
      else if (g.st.look === 'earth') { const a = Math.sin(t * 0.05) * 0.3; pos = V3(Math.sin(a) * 60, 4, -60 + Math.cos(a) * 60 * (portrait ? 1.5 : 1)); look = V3(0, -3, -60); k = 2; fov = 50; }
      else { pos = V3(Math.sin(t * 0.07) * 3, 0, 10); look = V3(Math.sin(t * 0.05) * 8, g.st.look === 'galaxy' ? 6 : 4, -100); k = 2; fov = 60 * (portrait ? 1.2 : 1); }
    } else if (fixed && (g.talk || G)) {
      const f = portrait && fixed.tall ? fixed.tall : fixed;
      pos = V3(...f.pos); look = V3(...f.at); fov = f === fixed ? fixed.fov * (portrait ? 1.3 : 1) : f.fov; k = 3;
      this.fixT = (this.fixT || 0) + dt; pos.lerp(look, Math.min(0.06, this.fixT * 0.006) * this.opts.motion);
      const fd = pos.distanceTo(look); if (fd < 14) { dof = T.dofFixed; this.dofAt = fd; }
    } else if (L.flat) { pos = V3(0, 1.3, portrait ? 11 : 6.5); look = V3(0, portrait ? 0.6 : 0.9, 0); fov = 40; }
    else if (g.talk) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(0.1, s.t * 0.01) * this.opts.motion); look = s.look; fov = s.fov * (portrait ? 1.3 : 1); k = 6;
      if (s.subj) { dof = T.dofTalk; this.dofAt = s.focus; } else { const fd = pos.distanceTo(look); if (fd < 16) { dof = T.dofWide; this.dofAt = fd; } }
    } else if (G && G.kind !== 'arena') {
      if (!this.gshot || this.gshot.G !== G || this.gshot.portrait !== portrait) this.gshot = { G, portrait, ...this.gameShot(g, portrait) };
      pos = this.gshot.pos; look = this.gshot.look; fov = 50 * (portrait ? 1.25 : 1); k = 3;
      dof = T.dofFixed; this.dofAt = pos.distanceTo(look);
    } else {
      if (this.autoYaw !== undefined && this.autoYaw !== null) this.yaw = turn(this.yaw, this.autoYaw, 4, dt);
      else if (this.lookT > T.camAutoDelayS && p.speed > 1.5 && !G && Math.abs(wrap(p.yaw - this.yaw)) < 2) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt);
      const dist = (G ? 7.5 : L.camDist) * wide * this.zoom, h = 1.35;
      const fx_ = Math.sin(this.yaw), fz = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const sh = G ? 0 : T.camShoulderM * (portrait ? 0.4 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx_ * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 16, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 16, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = V3(this.pivot.x - fx_ * cp * dist, this.pivot.y + sp * dist + 0.2, this.pivot.z - fz * cp * dist);
      this.clampCam(this.pivot, pos);
      look = V3(this.pivot.x + fx_ * 4, this.pivot.y - sp * 4 + 0.2, this.pivot.z + fz * 4);
      k = 1000; lens = G ? 0 : T.lensPlay; this.dofAt = Math.max(2, pos.distanceTo(this.pivot));
      if (p.speed > 5.5 * Math.max(1, L.speed * 0.9) && !G) fov += T.sprintFovDeg * this.opts.motion;
      const hero = this.figs.get('meg'); if (hero) hero.root.visible = !this.hideHero && hero.root.visible && pos.distanceTo(this.pivot) > 0.7;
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
    if (s > 0.001) { const u = t * 30, m = T.shakeM * s; cam.position.x += Math.sin(u * 1.1) * m; cam.position.y += Math.sin(u * 1.3 + 1) * m; cam.rotateZ(Math.sin(u * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.dof = damp(this.dof, dof, 8, dt); this.lens = damp(this.lens || 0, this.R.q.dof > 1 && this.R.dyn > 0.85 ? lens : 0, 8, dt);
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    const sdt = g.stopT > 0 ? dt * 0.1 : dt;
    this.place(sdt); this.camera(dt);
    const R = this.R, Gr = R.post.grade, G = g.game, env = this.sc.env, fl = this.opts.flash, mo = this.opts.motion;
    U.uPlayer.value.set(g.p.x, g.p.y, g.p.z);
    if (env.storm) { this.boltT -= dt; if (this.boltT <= 0) { this.boltT = 7 + Math.random() * 9; this.lightning = 0.7; this.onCue?.('thunder'); } }
    this.lightning = Math.max(0, this.lightning - dt * 2.5);
    const li = this.lightning * (0.6 + 0.4 * Math.sin(this.time * 50)) * fl;
    U.uPane.value.copy(this.sc.base.pane).multiplyScalar(1 + li * 8);
    for (const l of this.sc.lights) if (l.storm) l.k = 1 + li * 5;
    this.sc.update(dt, this.time);
    this.fx.update(sdt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2); this.gustV = Math.max(0, this.gustV - dt * 0.6); this.chillV = Math.max(0, this.chillV - dt * 0.3); this.dip = Math.max(0, this.dip - dt * 1.5);

    let fade = this.fade, warp = this.warp = Math.max(0, this.warp - dt * 1.2);
    if (this.tesserT >= 0) {
      this.tesserT += dt; const u = this.tesserT / T.tesserS;
      warp = Math.max(warp, Math.sin(Math.min(1, u) * Math.PI) * 1.2);
      const last = g.si >= g.scene.steps.length - 1 && g.talk && g.talk.seen >= g.talk.total;
      fade = Math.max(fade, last ? smooth(u * 1.2 - 0.2) : Math.sin(Math.min(1, u) * Math.PI) * 0.95);
      if (u >= 1 && !last) this.tesserT = -1;
      if (this.tesserDark) this.hurtV = Math.max(this.hurtV, 0.6);
    }
    if (this.fadeT >= 0) { this.fadeT += dt; const u = this.fadeT / T.fadeS; const end = g.si >= g.scene.steps.length - 1 && (!g.talk || g.talk.seen >= g.talk.total); fade = Math.max(fade, end ? smooth(u) : Math.sin(Math.min(1, u) * Math.PI)); if (u >= 1 && !end) this.fadeT = -1; }
    let dark = g.st.dark, frost = g.st.frost, warm = 0, edge = this.hurtV * 0.7;
    if (G) {
      if (G.cfg.thaw) { dark *= 1 - G.progress * 0.8; frost *= 1 - G.progress * 0.5; }
      if (G.kind === 'hold') { if (!G.inside && G.started) edge = Math.max(edge, 0.35 + (1 - G.grip) * 0.4); if (G.cfg.love || G.mode === 'charge') warm = G.progress * 0.6; }
      if (G.kind === 'fly' && G.thin) { frost = (1 - G.air) * 0.8; }
      if (G.kind === 'rhythm' && G.off) edge = Math.max(edge, G.pulse * 0.25);
      if (G.kind === 'arena' && G.lives === 1) edge = Math.max(edge, 0.2);
    }
    if (g.scene.set === 'dome' && g.st.music === 'love') warm = Math.max(warm, 0.5);
    if (this.sc.hooks.shell) { const u = this.sc.hooks.shell.material.uniforms; u.uC.value.lerp(new THREE.Color(warm > 0.05 ? 0xffb060 : 0xff2040), Math.min(1, dt * 2)); this.sc.hooks.inlay?.material.uniforms.uC.value.copy(u.uC.value); }
    if (env.dark && !env.burst) R.sky.u.uDarkD.value.w = damp(R.sky.u.uDarkD.value.w, this.burst, 3, dt);
    this.darkV = damp(this.darkV, dark, 3, dt); this.frostV = damp(this.frostV, Math.max(frost, this.chillV * 0.5), 2.5, dt); this.warmV = damp(this.warmV, warm, 2, dt);
    const z = v => (v < 0.005 ? 0 : v);
    Gr.uShift.value.set(z(this.frostV), z(warp * Math.max(0.15, mo)), env.flat ? 0.8 : 0, z(this.warmV));
    Gr.uEdge.value.setRGB(this.tesserT >= 0 && this.tesserDark ? 0.05 : 0.5, 0.02, this.tesserT >= 0 ? 0.12 : 0.05);
    Gr.uFx.value.set(G?.kind === 'fly' && G.boosting ? 0.04 * mo : 0, edge * Math.max(0.3, fl), this.flashV * fl * 0.6, clamp(Math.max(fade, this.darkV * 0.9, this.dip), 0, 1));
    Gr.uDof.value.set(this.dofAt, this.dof, this.lens || 0);
    if (g.st.vision) { R.sun.intensity = this.sc.base.sun; R.hemi.intensity = this.sc.base.hemi; R.scene.environmentIntensity = this.sc.base.env; Gr.uFog.value.w = 0; }
    R.render(dt, g.st.vision || (this.cine && this.camAt.distanceTo(this.focus) > 15) ? this.camAt : this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
