// Draws a Game through Siri's eyes: scenery, cast, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer, createRenderer, QUALITY, LEVELS } from './gfx/renderer.js';
import { hub, reg, guard } from './gfx/core/hub.js';
import { installAll, lookOver } from './gfx/core/modules.js';
import { lightAt, makeSample, blendSample, field } from './gfx/core/lighting.js';
import { FX } from './gfx/fx.js';
import { Scenery } from './gfx/scenery.js';
import { makeHolo, HOLO_NEEDS, makeGate, makeWarn, makePlasma, makeTrail, makeBeam, makeMark, makePeer, makeShelter, makeSmudge, makeGlow, setAlpha, drop } from './gfx/holo.js';
import { model, instance } from './gfx/kit.js';
import { tex } from './gfx/assets.js';
import { loadBody, loadClips, makeFigure } from './gfx/actors.js';
import { U } from './gfx/materials.js';
import { LOOK, FACE, bodyOf, CREATURE, SUIT_TINT, crewOf } from './cast.js';
import { lookFor } from './looks.js';
import { modelsIn, HOLO_CAST } from './sim.js';
import { T } from './tuning.js';
import { peerColor } from './net.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng, smooth } from './util.js';

export { QUALITY, LEVELS };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const AMBER = 0xffa040, CYAN = 0x50c8ff, GREEN = 0x50ff90, RED = 0xff4030;

// craft, scale, engine offsets, engine colour, gate colour, hazard
const FLIGHTS = {
  comet: { m: 'probe', s: 1.6, jets: [[0, 0, -1.6]], jet: 0x70a0ff, gate: 0x50c8ff, haz: 'asteroid2', cam: 11 },
  ben: { m: 'probe', s: 1.6, jets: [[0, 0, -1.6]], jet: 0x70a0ff, gate: 0x60e0ff, haz: 'fire', hazC: 0xff6020, cam: 11 },
  storm: { m: 'jack', s: 1.5, jets: [[-0.4, -0.1, -1.2], [0.4, -0.1, -1.2]], jet: 0x70a0ff, gate: 0x60ffb0, haz: 'arc', hazC: 0x9060ff, cam: 12 },
  thorns: { m: 'sled', s: 1.3, jets: [[-0.8, -0.2, -2.6], [0.8, -0.2, -2.6]], jet: 0xff9040, gate: 0x50c8ff, haz: 'spire', cam: 11 },
  escape: { m: 'shuttle', s: 1.0, jets: [[-1, 0.1, -3.8], [1, 0.1, -3.8]], jet: 0x70a0ff, gate: 0xffc060, haz: 'debris', cam: 14 },
};
const HAZ_R = { asteroid2: 2.6, debris: 2.8, spire: 6 };

function holosIn(scene) {
  const out = new Set(scene.opt?.holo ? [scene.opt.holo] : []);
  const walk = b => { for (const x of b || []) { if (x.opts) x.opts.forEach(o => walk(o.body)); else if (x.c === 'holo' && x.a[0] !== 'off') out.add(x.a[0]); } };
  for (const s of scene.steps) { walk(s.body); for (const sp of s.spots || []) walk(sp.body); }
  return [...out];
}

export async function createView(canvas, level) {
  const v = new View(canvas, level, await createRenderer(canvas, level));
  await installAll(v.R, v);
  const F = hub.level > 0 && hub.services.vfx?.createFX?.(v.R, FX, v.fx);
  if (F) { if (F.root !== v.fx.root) v.R.scene.remove(v.fx.root); v.fx = v.sc.fx = F; }
  return v;
}
// Makers of holograms and markers; the effects module may replace any of them.
const MAKE = { makeHolo, makeGate, makeWarn, makePlasma, makeTrail, makeBeam, makeMark, makePeer, makeShelter, makeSmudge, makeGlow };
const mk = (n, ...a) => (hub.level > 0 && hub.services.vfx?.make?.[n]?.(...a)) || MAKE[n](...a);
const needsHolo = h => (hub.level > 0 && hub.services.vfx?.holoNeeds?.[h]) || HOLO_NEEDS[h];
const SAMPLE = makeSample(), LP = new THREE.Vector3();

export class View {
  constructor(canvas, level, R) {
    this.R = R || new Renderer(canvas, level);
    this.fx = new FX(this.R); this.sc = new Scenery(this.R, this.fx);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.yaw = Math.PI; this.pitch = 0; this.lookT = 9;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.fov = T.fovDeg;
    this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.fade = 1; this.time = 0; this.dof = 0; this.dofAt = 5;
    this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.peerFigs = new Map(); this.peers = []; this.wisps = [];
    this.K = {}; this.B = {}; this.TX = {}; this.gen = 0; this.mouth = null;
    this.field = { cx: 0, cy: 0, hw: 1, hh: 1 };
  }
  resize(w, h, dpr) {
    this.R.resize(w, h, dpr); this.w = w; this.h = h;
    // the patch of screen that aiming games play in
    const up = h >= w, hh = Math.min(h * (up ? 0.22 : 0.29), w * 0.5), hw = Math.min(w * (up ? 0.38 : 0.34), hh * 1.6);
    this.field = { cx: w / 2, cy: h * (up ? 0.46 : 0.47), hw, hh };
  }
  setQuality(l) { this.R.setQuality(l); this.fx.k = this.R.q.fx; if (this.sc.env && this.sc.root) { const G = this.R.post.grade; this.sc.base.fog.copy(G.uFog.value); this.sc.base.hemi = this.R.hemi.intensity; } }

  // ------------------------------------------------------------------ loading
  async preload(g) {
    const s = g.scene, bodies = new Set([...modelsIn(s), ...g.homeL.crowd.map(c => c.model)]), kits = new Set(), texs = new Set();
    for (const st of s.steps) {
      if (st.k !== 'game') continue;
      if (st.engine === 'fly') { const F = FLIGHTS[st.cfg.course] || FLIGHTS.comet; kits.add(F.m); if (HAZ_R[F.haz]) kits.add(F.haz); }
      if (st.engine === 'dive') kits.add('sensor');
      if (st.engine === 'guard' && st.cfg.mode === 'calibrate') kits.add('target');
    }
    for (const h of holosIn(s)) { const n = needsHolo(h); if (n?.model) kits.add(n.model); if (n?.tex) texs.add(n.tex); for (const m of n?.models || []) kits.add(m); for (const t of n?.texs || []) texs.add(t); }
    await Promise.all([loadClips(), ...reg.systems.filter(x => x.preload).map(x => Promise.resolve().then(() => x.preload(g, this)).catch(err => { console.error('[preload]', err?.stack || err); hub.errors = (hub.errors || 0) + 1; })), ...[...bodies].map(async b => { this.B[b] = await loadBody(b); }), ...[...kits].map(async k => { this.K[k] = await model(k); }), ...[...texs].map(async t => { this.TX[t] = await tex(t, { clampV: true }); })]);
  }
  async load(g) {
    const gen = ++this.gen, alive = () => gen === this.gen, L = g.L;
    const pre = this.preload(g); pre.catch(() => {});
    this.clear(); this.loading = true;
    try {
      if (!await this.sc.build(L, lookOver(L, lookFor(L.id, L.lookName)), L.lookName, alive)) return false;
      await pre;
      if (!alive()) return false;
      this.setup(g);
      return true;
    } finally { if (alive()) this.loading = false; }
  }
  clear() {
    for (const s of reg.systems) if (s.teardown) guard('teardown', () => s.teardown(this));
    this.speech = null;
    for (const f of this.figs.values()) f.dispose();
    for (const e of this.crowd) e.f.dispose();
    for (const f of this.extra || []) f.dispose();
    this.figs.clear(); this.crowd = []; this.extra = []; this.peerFigs.clear(); this.objs.clear();
    if (this.root) drop(this.root);
    this.root = null; this.g = null; this.craft = null; this.holo = null; this.ghost = null; this.swarm = null; this.lamp = null; this.timers = [];
  }
  figure(id, modelName, extra = {}, parent = this.root) {
    const d = this.B[modelName]; if (!d) return null;
    const f = makeFigure(d, { ...(this.L?.net && /S$/.test(modelName) ? { tint: SUIT_TINT } : {}), ...LOOK[id], ...extra }); f.id = id; f.dis = 0; f.mk = 0; parent.add(f.root); return f;
  }
  // A figure that belongs to no actor.
  spare(modelName, extra, parent) { const f = this.figure(modelName, modelName, extra, parent); if (f) this.extra.push(f); return f; }
  prop(name, s = 1, parent = this.root, shadow = true) { const o = instance(this.K[name], { shadow }); o.scale.setScalar(s); parent.add(o); return o; }
  add(o) { this.root.add(o); return o; }
  later(s, f) { this.timers.push({ t: s, f }); }

  setup(g) {
    this.g = g; const L = this.L = g.L, r = rng(L.seed + 7), H = this.sc.hooks, on = g.st.on;
    this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.time = 0; this.trauma = this.hurtV = this.flashV = 0; this.snap = true; this.fadeT = -1; this.dip = 0;
    this.darkV = g.st.dark; this.warpV = this.glitchV = this.blindV = this.surgeV = this.neglectV = this.tunnelV = this.drainV = this.feedV = this.meatV = 0; this.kickV = 0; this.glitch = 0; this.warp = 0;
    this.shiftX = this.shiftY = 0; this.yaw = g.p.yaw; this.pitch = 0; this.lookT = 9; this.fov = T.fovDeg; this.gshot = null; this.bob = 0; this.roll = 0; this.eyeY = null; this.fcam = null; this.seek = undefined; this.skim = this.vent = this.grow = null; this.finale = undefined; this.dying = 0; this.aidV = 0;
    this.R.post.grade.uEdge.value.setRGB(0.5, 0.03, 0.03);
    this.R.torchK = 1;
    for (const [t, v] of Object.entries(g.st.tags)) this.sc.show(t, v);
    if (H.dome) H.dome.k = H.dome.want = on.dome ? 1 : 0;
    if (H.firefall) H.firefall.k = H.firefall.want = on.firefall ? 1 : 0;
    if (H.crown) { H.crown.k = H.crown.want = H.crown.hidden && !on.reveal ? 0 : 1; H.crown.rage = L.lookName === 'battle' || L.lookName === 'escape' || on.kiss ? 1 : 0; }
    if (on.gone) this.vanish();
    if (on.meat) this.meatV = 1;
    if (L.flight) { const st = g.scene.steps.find(s => s.engine === 'fly'); if (st) this.setupCraft(FLIGHTS[st.cfg.course] || FLIGHTS.comet); }
    for (const a of g.actors) this.figFor(a);
    // a soft light that travels with the eye, so faces read in the dark
    if (L.indoor && !L.net) { this.lamp = { pos: V3(), color: 0xd8e0ff, i: 1.6, range: 7, k: 1, pin: true, fill: true }; this.sc.lights.push(this.lamp); }

    const budget = Math.min(1, Math.max(0.2, this.R.q.density));
    L.crowd.forEach((c, i) => {
      if (!c.keep && (i * 0.618) % 1 >= budget) return;
      const f = this.figure('x' + i, c.model, { tint: c.tint, seed: r() * 10, shadow: this.R.q.density > 0.7 });
      if (f) this.crowd.push({ ...c, f, i, acc: 0 });
    });
    this.blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP; void main(){ gl_FragColor=vec4(0.,0.,0.,(1.-smoothstep(.1,1.,length(vP)))*.45); }' });
    this.blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const keep = new THREE.Object3D(); keep.geometry = this.blobGeo; keep.material = this.blobMat; keep.userData.own = keep.userData.ownMat = true; this.root.add(keep);
    this.setHolo(g.st.holo, true);
    if (on.skimmer) this.skimmer(true);
    this.camera(0); this.place(0); this.camera(0);
    for (const s of reg.systems) if (s.setup) guard('setup', () => s.setup(this, g));
    this.R.cut();
    for (let i = 0; i < 10; i++) { this.fx.update(0.15); this.sc.update(0.15, this.time); }
  }
  figFor(a) {
    if (!a.model) return null;
    let f = this.figs.get(a.id);
    if (!f && !a.hidden) {
      f = this.figure(a.id, a.model, a.mark?.holo ? { ghost: 0.85, aura: 0x60a0ff } : {});
      if (f) { this.figs.set(a.id, f); f.mk = this.g.st.on.meat ? 1 : 0; }
    }
    return f;
  }
  setupCraft(F) {
    const root = this.add(new THREE.Group()), tilt = new THREE.Group(); root.add(tilt);
    this.prop(F.m, F.s, tilt);
    const jets = F.jets.map(([x, y, z]) => { const j = mk('makeTrail', F.jet, 0.22 * F.s, 4, 0.9); j.rotation.y = Math.PI; j.position.set(x * F.s, y * F.s, z * F.s); tilt.add(j); const gl = mk('makeGlow', F.jet, 0.8, 0.7); gl.position.copy(j.position); tilt.add(gl); return j; });
    const riders = [];
    if (F.m === 'sled') {
      const b = this.spare('batesS', {}, tilt); if (b) { b.root.position.set(0.5, 0.25, 0.6); riders.push(b); }
      const gr = this.spare('grunt', {}, tilt); if (gr) { gr.root.position.set(-0.6, 1.3, -0.8); riders.push(gr); }
    }
    this.craft = { F, root, tilt, jets, riders };
  }
  vanish() { const H = this.sc.hooks; for (const k of ['comet', 'coma', 'theseus']) if (H[k]) H[k].visible = false; if (H.crown) { H.crown.g.visible = false; const b = H.theseus.position; for (const [c, r, a] of [[0xff6030, 900, 0.5], [0xffc090, 300, 0.8]]) { const o = this.add(mk('makeGlow', c, r, a)); o.position.copy(b); } } }

  setHolo(kind, now) {
    const L = this.L, g = this.g;
    if (this.holo) { if (this.holo.kind === kind) return; this.holo.f?.dispose(); this.extra = this.extra.filter(f => f !== this.holo.f); drop(this.holo.o); this.holo = null; }
    if (!kind || !L.holo) return;
    const h = L.holo, n = needsHolo(kind) || {}, o = this.add(mk('makeHolo', kind, h.r, { model: this.K[n.model], tex: this.TX[n.tex], K: this.K, TX: this.TX, view: this }));
    o.position.set(h.x, h.y, h.z);
    const who = HOLO_CAST[kind]?.(g.scene)?.[0]; let f = null;
    if (who && kind === 'call') { f = this.spare(who, { ghost: 0.85, aura: 0x60a0ff }, o); if (f) { f.root.position.y = -h.y; o.rotation.y = Math.atan2(g.p.x - h.x, g.p.z - h.z); } }
    else if (who && o.userData.slot) f = this.spare(who, { ghost: 0.9, aura: kind === 'pens' ? 0xff5040 : 0x60c0ff, scale: h.r * 0.7 }, o.userData.slot);
    this.holo = { kind, o, f, who, k: now ? 1 : 0 };
    setAlpha(o, this.holo.k);
  }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = 0xffffff) { this.flashV = Math.max(this.flashV, n); this.R.post.grade.uFlashCol.value.set(c); }
  fwd(d = 1, out = V3()) { return this.R.cam.getWorldDirection(out).multiplyScalar(d).add(this.R.cam.position); }
  // A point of the aiming field, `d` metres out from the eye.
  aimPoint(x, y, d, out = V3()) {
    const F = this.field, cam = this.R.cam;
    out.set((F.cx + x * F.hw) / this.w * 2 - 1, -((F.cy - y * F.hh) / this.h * 2 - 1), 0.5).unproject(cam).sub(cam.position).normalize();
    return out.multiplyScalar(d).add(cam.position);
  }
  toField(px, py) { const F = this.field; return [clamp((px - F.cx) / F.hw, -1, 1), clamp((F.cy - py) / F.hh, -1, 1)]; }
  fromField(x, y) { const F = this.field; return { x: F.cx + x * F.hw, y: F.cy - y * F.hh }; }

  handle(g, e) {
    if (this.g !== g || g.L !== this.L) return;
    const fx = this.fx, G = g.game, L = this.L;
    for (const s of reg.systems) if (s.event && guard('event', () => s.event(this, g, e)) === true) return;
    switch (e.type) {
      case 'show': { const f = this.figFor(e.a); if (f) { f.init = false; f.dis = 1; } break; }
      case 'hide': { const f = this.figs.get(e.a.id); if (f) f.leaving = true; break; }
      case 'placed': { const f = this.figs.get(e.a.id); if (f) f.init = false; break; }
      case 'rise': this.figs.get(e.a.id)?.act('getup'); break;
      case 'cut': this.snap = true; this.yaw = g.p.yaw; this.pitch = 0; this.dip = Math.max(this.dip, 0.7); for (const f of this.figs.values()) f.init = false; break;
      case 'act': this.figs.get(e.a?.id)?.act(e.clip); if (e.clip === 'punch') this.later(0.3, () => this.shake(0.15)); break;
      case 'tag': this.sc.show(e.t, e.on); if (e.t === 'bell' && e.on) this.grow = { o: this.sc.tagged.bell?.children[0], t: 0 }; if (e.t === 'septum') { this.shake(0.4); const v = L.views.septum; if (v) fx.puff(v, { n: 10, color: 0x402820, size: 1.5, speed: 3, life: 1.5 }); } break;
      case 'holo': this.setHolo(e.n); break;
      case 'fade': this.fadeT = 0; break;
      case 'finale': this.finale = 0; break;
      case 'sfx':
        if (e.n === 'slam' || e.n === 'thud') this.shake(0.35);
        else if (e.n === 'boom') { this.shake(0.6); this.flash(0.4, 0xffc0a0); }
        else if (e.n === 'groan') this.shake(0.3);
        else if (e.n === 'static') this.glitch = 1;
        else if (e.n === 'stab') { this.shake(0.5); this.hurtV = 1; }
        else if (e.n === 'zap') this.flash(0.3, 0x80c0ff);
        else if (e.n === 'dome') this.shake(0.15);
        break;
      case 'fx': this.effect(g, e); break;
      case 'visited': { const m = g.spotMark(e.sp); fx.burst(m, { color: e.sp.kind === 'see' ? CYAN : AMBER, n: 12, speed: 1.5, grav: 0, life: 0.6, size: 0.025 }); break; }
      case 'talkEnd': { const t = g.target; if (t && g.explore && !g.explore.t) { const q = g.spotPos(t); if (dist2(q, g.p) > 2) this.seek = Math.atan2(q.x - g.p.x, q.z - g.p.z); } break; }
      case 'gameStart': this.clearGame(); this.gshot = null; if (G?.kind === 'fly') this.snap = true; if (G?.kind === 'dive' && G.goal) { const w = L.route(g.p.x, g.p.z, G.goal.x, G.goal.z).find(q => dist2(q, g.p) > 1.5); if (w) this.seek = Math.atan2(w.x - g.p.x, w.z - g.p.z); } break;
      case 'gameEnd': this.clearGame(); if (this.gshot?.pos) { this.snap = true; this.dip = Math.max(this.dip, 0.6); } this.gshot = null; break;
      case 'shove': this.shake(0.35); this.hurtV = 0.4; break;
      case 'right': if (!e.small && L.holo && this.holo) fx.burst(L.holo, { color: CYAN, n: 16, speed: 1.2, grav: 0, size: 0.03 }); break;
      case 'wrong': if (!e.quiet) this.hurtV = 0.35; break;
      case 'caught': if (G?.kind === 'read' && G.subject) { const f = this.figs.get(bodyOf(G.subject)); if (f) f.glow = 1; } this.kickV = 1; break;
      case 'saccade': this.dip = 0.5; this.glitch = 0.5; break;
      case 'locked': if (L.holo && this.holo) fx.wave(at(L.holo), CYAN, 1, 0.5, 1.5); break;
      case 'shot': this.shot(g, e); break;
      case 'gate': fx.wave(at(e.q), this.craft?.F.gate || CYAN, e.q.r * 1.2, 0.22, 1.2); fx.burst(at(e.q), { color: this.craft?.F.gate || CYAN, n: 24, speed: e.q.r * 2, size: 0.3, grav: 0, life: 0.7 }); break;
      case 'graze': this.shake(0.15); break;
      case 'hurt':
        this.hurtV = 0.9; this.shake(0.5);
        if (G?.kind === 'fly') { fx.burst(at(g.p), { n: 30, speed: 14, size: 0.25, grav: 0, life: 0.6 }); fx.glowAt(at(g.p), 0xff8040, 6, 0.3, 3); }
        break;
      case 'worked': {
        const q = at(e); fx.wave(q, GREEN, 1.6, 0.5, 0.6); fx.burst(q, { color: GREEN, n: 20, speed: 2.5, grav: 0, life: 0.8, size: 0.04 });
        if (e.t.kind === 'plant' && L.net) { const w = L.net.wall(q.x, q.y, q.z, 0.4, -1, 0.3), s = this.prop('sensor', 1.6); s.position.set(w.x, w.y, w.z); }
        break;
      }
      case 'calmed': fx.wave(at(e.m.a, 1.3), GREEN, 1.4, 0.6, 0.6); break;
      case 'falter': this.hurtV = Math.max(this.hurtV, 0.3); break;
      case 'surgewarn': this.glitch = 0.4; break;
      case 'surge': this.shake(0.4); this.flash(0.3, RED); break;
      case 'sonar': fx.wave(this.fwd(2), CYAN, 5, 0.6, 0.8); break;
      case 'symptom': if (e.kind === 'ghost') this.haunt(); else this.glitch = 0.5; break;
      case 'died': this.glitch = 1.5; this.dying = 1; break;
      case 'lost': this.shake(0.5); this.hurtV = 1; break;
      case 'courage': this.aidV = 1; break;
      case 'aid': this.aidV = Math.max(this.aidV || 0, 0.4); break;
    }
  }
  shot(g, e) {
    const G = g.game; if (!G) return;
    const o = e.f && this.objs.get('gf' + e.f.id), to = o ? o.position.clone() : this.aimPoint(e.x, e.y, this.aimD || 8);
    const space = G.mode === 'space', from = space ? V3((this.gunSide = -(this.gunSide || 1)) * 7, -4.8, -14) : V3(0.25, -0.3, -0.4).applyMatrix4(this.R.cam.matrixWorld);
    const col = G.mode === 'calibrate' ? CYAN : 0xff7040, k = space ? 6 : 1;
    this.fx.beam(from, to, col, 0.02 * k, 0.15, 6); this.fx.glowAt(from, col, 0.3 * k, 0.1, 3);
    if (e.hit) {
      if (G.mode === 'calibrate') { this.fx.burst(to, { color: CYAN, n: 20, speed: 3, grav: 0, size: 0.05 }); this.fx.wave(to, CYAN, 1.2, 0.4); }
      else if (space) { this.fx.burst(to, { n: 30, color: 0xffa060, speed: 40, size: 1.2, grav: 0, life: 0.8 }); this.fx.glowAt(to, 0xff7040, 14, 0.3, 1.5); this.fx.wave(to, 0xffa060, 22, 0.4, 2); }
      else { this.fx.burst(to, { color: 0xffa080, n: 24, speed: 4, grav: 3, size: 0.04 }); this.fx.glowAt(to, 0xff6040, 1.2, 0.2, 3); this.fx.puff(to, { n: 4, color: 0x302020, size: 0.5 }); this.R.flashLight(to, 0xff6040, 20, 10, 0.2); }
    }
    this.shake(0.08);
  }
  // Something glimpsed at the edge of sight.
  haunt() {
    if (this.ghost) return;
    const f = this.spare('scrambler', { shadow: false, aura: 0x000000, scale: 0.8 }); if (!f) return;
    const side = Math.random() < 0.5 ? -1 : 1, a = this.yaw + side * 0.5, c = this.R.cam.position, L = this.L;
    let d = L.net ? 5 : L.ship && Math.abs(c.z) < 14 ? 6 : 3.2;
    const p = V3(c.x + Math.sin(a) * d, c.y + 0.3, c.z + Math.cos(a) * d);
    if (L.net) { const q = L.route(c.x, c.z, c.x + Math.sin(this.yaw) * 8, c.z + Math.cos(this.yaw) * 8)[0], l = dist2(q, c) || 1; d = Math.min(6, l); p.set(c.x + (q.x - c.x) / l * d, L.ground(c.x + (q.x - c.x) / l * d, c.z + (q.z - c.z) / l * d) + 1.6, c.z + (q.z - c.z) / l * d); }
    else if (L.ship && c.z > -8 && c.z < 4) p.set(c.x + Math.sin(this.yaw) * 3, 6, c.z + Math.cos(this.yaw) * 3);
    f.root.position.copy(p); f.root.lookAt(c);
    this.ghost = { f, t: 0, p, dir: V3(Math.cos(a) * -side, 0.3, -Math.sin(a) * -side) };
    this.glitch = Math.max(this.glitch, 0.6);
  }
  skimmer(now) {
    const o = this.sc.hooks.skimmer; if (!o) return;
    o.visible = true; this.skim = { o, t: now ? 4 : 0, c: this.R.cam.position.clone() };
    if (!o.userData.trail) { const tr = mk('makeTrail', 0xff7030, 2, 50, 1); tr.rotation.y = Math.PI; tr.position.z = -10; o.add(tr); const gl = mk('makeGlow', 0xff7030, 6, 0.6); gl.position.z = -11; o.add(gl); o.userData.trail = tr; }
  }
  effect(g, e) {
    const H = this.sc.hooks, fx = this.fx, L = this.L, C = H.crown;
    if (hub.level > 0 && guard('vfx.effect', () => hub.services.vfx?.effect?.(this, g, e)) === true) return;
    switch (e.n) {
      case 'jolt': this.shake(0.6); this.kickV = 1; break;
      case 'dark': if (e.v > 0.5) this.glitch = 0.6; break;
      case 'dome': if (H.dome) H.dome.want = 1; break;
      case 'firefall': if (H.firefall) H.firefall.want = 1; this.flash(0.3, 0xffa060); break;
      case 'flash':
        this.flash(1.2, 0xfff0e0); this.shake(0.5);
        if (g.st.on.gone) { const b = H.comet || H.theseus; if (b) { fx.explode(b.position.clone(), 25, 0xffc080, true); fx.glowAt(b.position, 0xffffff, 400, 2.5, 6); fx.wave(b.position, 0xffc080, 900, 2.5, 3); } this.vanish(); }
        if (g.st.on.lost) { fx.explode(at(g.p), 2, 0xff8040, true); this.glitch = 1; }
        break;
      case 'skimmer': this.skimmer(); this.dip = 1; break;
      case 'ghost': this.haunt(); break;
      case 'reveal': if (C) { C.want = 1; C.twist = 1; } this.shake(0.3); this.glitch = 0.8; break;
      case 'laser': {
        const v = L.views.septum, b = g.byId.bates; if (!v || !b) break;
        const from = at(b, 1.3), to = at(v);
        for (let i = 0; i < 6; i++) this.later(i * 0.12, () => { fx.beam(from, to, RED, 0.03, 0.2, 8); for (let k = 0; k < 5; k++) fx.beam(to, to.clone().add(V3(rnd(3), rnd(2), 3 + Math.random() * 4)), RED, 0.015, 0.15, 6); fx.glowAt(to, RED, 2, 0.2, 4); this.R.flashLight(to, RED, 30, 14, 0.2); });
        break;
      }
      case 'zap': {
        const a = g.byId.g1, b = g.byId.sc; if (!a || !b) break;
        for (let i = 0; i < 5; i++) this.later(i * 0.08, () => { fx.bolt(at(a, 1.5), at(b, 1.5), 0x80c0ff, 0.03, 0.15); fx.beam(at(a, 1.5), at(b, 1.5), 0xa0d0ff, 0.02, 0.12, 8); this.R.flashLight(at(b, 1.5), 0x80c0ff, 30, 12, 0.15); });
        fx.burst(at(b, 1.5), { color: 0xffc0a0, n: 30, speed: 3, grav: 0, life: 1 });
        break;
      }
      case 'swarm': this.shake(0.5); this.hurtV = 0.6; break;
      case 'vent': if (C) { C.twist = 2; const w = at(L.views.wound || C.g.position); fx.explode(w, 8, 0xffa060, true); this.vent = w; } break;
      case 'hurt': this.hurtV = 1; this.shake(0.7); this.flash(0.4, RED); break;
      case 'meat': this.warp = 1; this.shake(0.4); this.flash(0.4, RED); break;
      case 'grab': this.shake(0.5); this.hurtV = 0.6; break;
      case 'kiss':
        if (C) {
          C.rage = 1.5; C.twist = 2; const from = C.g.position.clone(), to = V3(4, 0, -18);
          for (let i = 0; i < 8; i++) this.later(0.3 + i * 0.1, () => { fx.beam(from, to, 0xff6040, 1.2, 0.3, 8); fx.bolt(from, to, 0xff8060, 0.8, 0.2, 0.05); });
          this.later(0.4, () => { fx.explode(to, 3, 0xff8040, true); fx.puff(to, { n: 16, color: 0xc0c8d0, size: 4, speed: 8, life: 3, up: 6 }); this.flash(0.8, 0xffa080); this.shake(1); });
        }
        break;
    }
  }
  clearGame() {
    for (const [k, o] of this.objs) if (k[0] === 'g') { this.free(o); this.objs.delete(k); }
    this.dying = 0; this.aimD = 0;
  }
  free(o) { const f = o.userData.f; if (f) { f.dispose(); this.extra = this.extra.filter(x => x !== f); } drop(o); }

  // ------------------------------------------------------------------ per frame
  speaker(g) { return (this.voice?.over && this.voice.line) || g.line || g.cue?.line || null; }
  // The line being spoken now and how far into it: { id, line, who, mood, text, t, dur, ch } or null.
  spoken(g) {
    const line = this.speaker(g); if (!line) return null;
    const v = this.voice?.line === line ? this.voice : null;
    const S = this.speech ||= {};
    S.id = line.v; S.line = line; S.who = line.w; S.mood = line.m; S.text = line.t; S.ch = g.scene.ch?.n;
    S.t = v ? v.t : g.line ? g.talk.t : g.cue?.t || 0; S.dur = (v && v.dur) || (g.line ? g.talk.dur : g.cue?.dur) || 0;
    return S;
  }
  // What one character is saying: the same record, or null when silent.
  speechOf(id) { const g = this.g, S = g && this.spoken(g); return S && (S.who === id || bodyOf(S.who) === id) ? S : null; }
  lightFigure(f, x, y, z, dt) {
    if (!f.setLight) return;
    if (!field.provider) { if (f.lit?.on) { f.lit.on = false; f.setLight(f.lit); } return; }
    lightAt(LP.set(x, y, z), SAMPLE, { character: true, figure: f });
    f.setLight(blendSample(f.lit ||= makeSample(), SAMPLE, f.init && dt ? 1 - Math.exp(-6 * dt) : 1));
  }
  // Where the middle of a creature or the feet of a person sit.
  lift(a) { return a.model === 'scrambler' ? 1.5 : a.model === 'grunt' ? (this.L.float ? 1.5 : 1.25) : 0; }
  eyeOf(a) {
    if (a === this.g.p) return at(a, this.g.eye);
    if (CREATURE.has(a.model)) return at(a, this.lift(a));
    const f = this.figs.get(a.id);
    if (f?.trackEyes && f.init) return f.eyePos(V3());
    const h = f?.eyeH || a.h * 0.92;
    if (this.L.float || (a.pose === 'dead' && a.mark?.y !== undefined)) return at(a, a.pose === 'curl' || a.pose === 'dead' ? 1.35 : h - 0.05);
    const k = a.pose === 'sit' ? (a.seat ?? 0.46) + h * 0.45 : a.pose === 'lie' ? (a.seat || 0) + 0.25 : a.pose === 'dead' || a.pose === 'seize' ? 0.3 : a.pose === 'curl' ? h * 0.62 : h;
    const e = at(a, k);
    if (a.pose === 'lie' || a.pose === 'dead' || a.pose === 'seize') { e.x -= Math.sin(a.yaw) * 0.8; e.z -= Math.cos(a.yaw) * 0.8; }
    return e;
  }

  place(dt) {
    const g = this.g, p = g.p, L = this.L, fx = this.fx, t = this.time, G = g.game, cam = this.R.cam.position;
    for (const q of this.timers) if ((q.t -= dt) <= 0) q.f();
    if (this.timers.length) this.timers = this.timers.filter(q => q.t > 0);
    const line = this.speaker(g), spk = line && line.w !== 'n' ? g.actor(line.w) : null;
    U.uPulse.value = this.R.pulse = L.lookName === 'alarm' ? 0.5 + 0.5 * Math.sin(t * 5) : Math.pow(Math.max(0, Math.sin(t * 2.2)), 3);
    const lis = g.talk ? g.listener() : null, subj = G?.kind === 'read' && G.subject ? g.actor(G.subject) : null;
    this.meatV = damp(this.meatV, g.st.on.meat ? 1 : 0, 2, dt);
    const said = this.spoken(g);

    for (const a of g.actors) {
      const f = this.figFor(a); if (!f) continue;
      const air = !!L.float || (a.mark?.y !== undefined && !CREATURE.has(a.model));
      if (a.hidden) {
        if (f.leaving && f.dis < 1 && dt > 0) { f.dis = Math.min(1, f.dis + dt * 2.2); f.dissolve = f.dis; f.update(dt, { pose: a.pose, seat: a.seat, air }); }
        else { f.leaving = false; f.root.visible = false; }
        if (f.blob) f.blob.visible = false;
        continue;
      }
      f.leaving = false; f.dis = Math.max(0, f.dis - dt * 2.5); f.dissolve = f.dis;
      f.mk = damp(f.mk, g.st.on.meat ? 1 : 0, 2.5, dt); f.meat = f.mk < 0.01 ? 0 : f.mk;
      const talking = spk === a || (line?.w === 'captain' && a.id === 'sarasti' && g.scene.id === 'boarded');
      const s = { speed: a.speed, pose: a.pose, seat: a.seat, air, talk: talking, mouth: talking && this.mouth !== null ? this.mouth : undefined, face: spk === a ? FACE[line.m] : '',
        id: a.id, actor: a, line: talking ? said : null, heard: !talking ? said : null, mood: talking ? line?.m : undefined, who: talking ? line?.w : undefined };
      const ck = crewOf(a.id); if (ck) s.composure = g.crew[ck] / 100;
      const look = g.talk ? (spk === a ? lis : spk || p) : subj === a ? p : null;
      if (look && look !== a && dist2(look, a) < 14) { const e1 = this.eyeOf(a), e2 = this.eyeOf(look); s.look = wrap(Math.atan2(look.x - a.x, look.z - a.z) - a.yaw); s.lookUp = Math.atan2(e2.y - e1.y, Math.max(1, dist2(look, a))) * 0.7; s.lookAt = e2; s.lookWho = look === p ? 'siri' : look.id; }
      if (a.pose === 'lie') s.asleep = true;
      if (G?.kind === 'hold' && G.def.id === 'cruncher' && a.id === 'susan') s.pose = 'curl';
      if (a.model === 'scrambler') s.rage = g.st.on.swarm || a.id === 'sc' ? 0.6 : L.id === 'pens' ? 0.15 : 0;
      f.glow = Math.max(0, (f.glow || 0) - dt * 2);
      let aura = f.glow * 0.25; if (aura) f.setAura(AMBER);
      const m = G?.kind === 'dive' && G.crew.find(c => c.a === a); if (m?.down) { aura = 0.25 + 0.15 * Math.sin(t * 6); f.setAura(RED); }
      f.aura = aura;
      f.root.position.set(a.x, a.y + this.lift(a), a.z); f.root.rotation.y = a.yaw;
      const d = Math.hypot(a.x - cam.x, a.z - cam.z);
      f.root.visible = this.cine ? true : d > 0.45 || Math.abs(a.y - p.y) > 2;
      if (d > 60 && !L.space) f.root.visible = false;
      if (f.root.visible) { this.lightFigure(f, a.x, a.y + 1.3, a.z, dt); f.update(dt, s); }
      if (!L.float && !air && !CREATURE.has(a.model)) {
        if (!f.blob) { f.blob = new THREE.Mesh(this.blobGeo, this.blobMat); f.blob.scale.setScalar(0.45); this.root.add(f.blob); }
        f.blob.position.set(a.x, a.y + 0.03, a.z); f.blob.visible = f.root.visible && a.pose !== 'sit' && !f.noBlob;
      }
    }

    for (const e of this.crowd) {
      const f = e.f, d = Math.hypot(e.x - cam.x, e.z - cam.z); f.root.visible = d < 70 && d > 0.5; if (!f.root.visible) continue;
      e.acc += dt; if (d > 30 && e.acc < 0.08 && f.init) continue;
      const up = e.gawk && g.st.on.firefall;
      f.root.position.set(e.x, L.ground(e.x, e.z), e.z); f.root.rotation.y = e.yaw;
      this.lightFigure(f, e.x, f.root.position.y + 1.3, e.z, e.acc);
      f.update(e.acc, { pose: up ? (e.i % 3 ? 'gawk' : 'point') : e.pose, seat: e.seat, talk: e.talk && Math.sin(t * 0.5 + e.i * 3) > 0, crowd: e.i, id: 'x' + e.i });
      e.acc = 0;
    }
    if (this.holo) {
      const H = this.holo; H.k = Math.min(1, H.k + dt * 2); setAlpha(H.o, H.k * (0.92 + 0.08 * Math.sin(t * 23)));
      H.o.userData.tick(dt, t);
      if (H.f) { const talking = line && bodyOf(line.w) === H.who; H.f.dissolve = 1 - H.k; H.f.update(dt, { pose: 'idle', talk: talking, mouth: talking && this.mouth !== null ? this.mouth : undefined, face: talking ? FACE[line.m] : '', line: talking ? said : null, heard: !talking ? said : null, mood: talking ? line.m : undefined, who: talking ? line.w : undefined, holo: true }); }
    }
    if (this.ghost) {
      const q = this.ghost; q.t += dt; const u = q.t / 0.9;
      q.f.root.position.copy(q.p).addScaledVector(q.dir, q.t * 2.5); q.f.dissolve = clamp(Math.abs(u * 2 - 1) * 0.8 + 0.15, 0, 1); q.f.update(dt, { rage: 1 });
      if (u >= 1) { q.f.dispose(); this.extra = this.extra.filter(x => x !== q.f); this.ghost = null; }
    }
    if (g.st.on.swarm && !this.swarm && L.net) {
      const n = L.net.nodes.deep || L.net.list[L.net.list.length - 1], r = rng(5); this.swarm = [];
      for (let i = 0; i < (this.R.q.density < 0.7 ? 4 : 7); i++) { const f = this.spare('scrambler', { shadow: false, scale: 0.8 }); if (!f) break; const a = i * 0.9 + r(); this.swarm.push({ f, a, r: r.range(2.5, 4), y: r.range(-1.5, 2), n, w: r.range(0.3, 0.8) * (i % 2 ? 1 : -1) }); }
    }
    for (const s of this.swarm || []) {
      s.a += dt * s.w; s.f.root.position.set(s.n.x + Math.cos(s.a) * s.r, s.n.y + s.y + Math.sin(t + s.a) * 0.5, s.n.z + Math.sin(s.a) * s.r); s.f.root.lookAt(s.n.x, s.n.y, s.n.z);
      s.f.root.visible = dist2(s.f.root.position, cam) < 30; if (s.f.root.visible) s.f.update(dt, { rage: 1 });
    }
    if (this.grow?.o) { this.grow.t += dt; const k = smooth(this.grow.t / 1.2); this.grow.o.scale.setScalar(0.1 + 0.9 * k); if (k >= 1) this.grow = null; }
    if (this.skim) {
      const s = this.skim; s.t += dt; const u = (s.t % 14) / 14;
      const P = v => V3(s.c.x - 300 + v * 600, s.c.y - 120 - Math.sin(v * Math.PI) * 50 + v * 200, s.c.z - 260 - v * 60);
      const a = P(u), b = P(u + 0.01); s.o.position.copy(a); s.o.lookAt(b); s.o.rotateZ(0.5);
    }
    if ((this.vent || g.st.on.vent) && dt > 0 && L.views.wound && Math.random() < dt * 12) {
      const w = L.views.wound, k = G ? 1 - G.progress : 0.3;
      fx.emit(w.x + rnd(8), w.y + rnd(8), w.z, { k: 1, color: 0xffa080, i: 0.8, a: 0.5 * k + 0.1, vx: rnd(20) - 20, vy: 20 + rnd(15), vz: 30, life: 3, s0: 10, s1: 45 * (0.4 + k), drag: 0.4, spin: 0.3 });
    }
    if (this.lamp) { this.lamp.pos.copy(cam); this.lamp.pos.y += 0.4; }

    this.placeMarks(g, dt);
    if (G) this.placeGame(g, G, dt);
    if (this.craft) {
      const c = this.craft; c.root.visible = !g.st.on.lost;
      if (G?.kind !== 'fly') { c.root.position.set(p.x, p.y, p.z); c.root.rotation.set(0, Math.PI, 0); for (const f of c.riders) f.update(dt, { pose: 'crouch' }); }
    }
    this.placePeers(g, dt);
    for (const s of reg.systems) if (s.update) guard('update', () => s.update(dt, t, this, g));
    this.focus.set(p.x, p.y, p.z);
    if (L.space && !L.flight) { const b = this.sc.hooks.theseus; if (b) this.focus.copy(b.position); else if (L.lookName === 'comet2') this.focus.set(0, 0, -170); }
  }

  placeMarks(g, dt) {
    const live = !this.noMarks && g.explore && !g.talk, open = live ? g.spots : [];
    for (const sp of open) {
      const q = g.spotPos(sp), c = sp.kind === 'see' ? CYAN : AMBER, y = this.L.ground(q.x, q.z);
      if (!q.id && (sp.kind === 'go' || !this.L.marks[sp.at].look)) this.fx.decal('s' + sp.i, q.x, y, q.z, this.L.indoor ? 0.6 : 1.2, 0, c, 2);
      const m = g.spotMark(sp);
      if (Math.random() < dt * 6) this.fx.emit(m.x + rnd(0.15), m.y + rnd(0.15), m.z + rnd(0.15), { color: c, i: 3, s0: 0.02, s1: 0, vy: 0.3, life: 1 });
    }
  }

  obj(k, make) { let o = this.objs.get(k); if (!o) { o = make(); this.objs.set(k, o); } o.userData.live = true; return o; }
  foe(scale) { const o = this.add(new THREE.Group()); o.userData.f = this.spare('scrambler', { scale, shadow: false, aura: RED }, o); return o; }
  placeGame(g, G, dt) {
    const t = this.time, p = g.p, fx = this.fx, L = this.L, cam = this.R.cam.position;
    for (const o of this.objs.values()) o.userData.live = false;
    if (G.kind === 'fly') {
      const c = this.craft, F = c?.F || FLIGHTS.comet, k = G.vx / T.flySteerMps, ahead = G.at(G.d + 10, G.x, G.y), slope = Math.atan2(ahead.y - p.y, 10);
      if (c) {
        c.root.position.set(p.x, p.y, p.z); c.root.rotation.set(0, Math.PI - k * 0.2 - (ahead.x - p.x) * 0.02, 0);
        c.tilt.rotation.set(-slope * 0.8 - G.vy / T.flySteerMps * 0.25, 0, -k * 0.6);
        for (const j of c.jets) j.scale.z = damp(j.scale.z, G.boosting ? 1.8 : 1, 6, dt);
        for (const f of c.riders) f.update(dt, { pose: 'crouch' });
        c.root.visible = !(G.mercy > 0 && Math.floor(t * 12) % 2 && this.opts.flash > 0.3);
      }
      if (dt > 0) for (let i = 0; i < 2; i++) fx.emit(p.x + rnd(40), p.y + rnd(24), p.z - 120, { color: 0xffffff, i: 1, s0: 0.15, s1: 0.15, life: 2.2, a: 0.5 });
      const next = G.next;
      for (const q of G.gates) {
        if (q.st || q.d - G.d > 600) continue;
        const o = this.obj('g' + q.i, () => { const m = this.add(mk('makeGate', F.gate, q.r)); m.position.set(q.x, q.y, q.z); return m; });
        o.visible = !this.noMarks; o.userData.mat.uniforms.uA.value = (q === next ? 1.3 : 0.35) * clamp((q.d - G.d) / 40, 0.15, 1); o.scale.setScalar(q === next ? 1 + Math.sin(t * 5) * 0.03 : 1);
      }
      for (const h of G.haz) {
        const d = h.d - G.d; if (d > 520 || d < -30) continue;
        const o = this.obj('gh' + h.i, () => {
          const m = this.add(new THREE.Group()); m.position.set(h.x, h.y, h.z);
          if (HAZ_R[F.haz]) {
            const b = this.prop(F.haz, h.r / HAZ_R[F.haz] * (F.haz === 'spire' ? 1.3 : 1), m, false); m.userData.b = b;
            if (F.haz === 'spire') { b.rotation.set(0, h.seed, 0); b.position.set(-4 * b.scale.x * Math.cos(h.seed), -7 * b.scale.x, 4 * b.scale.x * Math.sin(h.seed)); }
            else b.rotation.set(h.seed, h.seed * 2, 0);
          } else {
            m.add(mk('makePlasma', F.hazC, h.r, h.seed, F.haz === 'arc' ? 0xc0e0ff : 0xffd080));
            if (F.haz === 'fire') { const tr = mk('makeTrail', F.hazC, h.r * 0.5, 40, 0.7); tr.rotation.set(-0.9, 0.6, 0, 'YXZ'); m.add(tr); }
          }
          m.userData.w = mk('makeWarn', RED, h.r); m.add(m.userData.w); return m;
        });
        const b = o.userData.b; if (b && F.haz !== 'spire') { b.rotation.x += dt * 0.4; b.rotation.y += dt * 0.3; }
        o.userData.w.visible = !this.noMarks && d > 0; o.userData.w.userData.mat.uniforms.uA.value = clamp(1 - d / 300, 0, 1) * 0.8;
        if (F.haz === 'arc' && d < 250 && Math.random() < dt * 8) { const a = at(h), e = a.clone().add(V3(rnd(), rnd(), rnd()).normalize().multiplyScalar(h.r * 1.4)); fx.bolt(a, e, 0xa080ff, 0.12, 0.15, 0.3); }
      }
    } else if (G.kind === 'dive') {
      const goal = G.goal, task = G.task;
      if (goal && task && !task.m && !this.noMarks) {
        const o = this.obj('ggoal', () => this.add(mk('makeMark', AMBER, 0.14)));
        o.position.set(goal.x, goal.y + Math.sin(t * 2) * 0.08, goal.z); o.userData.spin.rotation.y = t * 2;
        if (G.working && Math.random() < dt * 30) fx.emit(goal.x, goal.y, goal.z, { color: CYAN, i: 4, s0: 0.03, s1: 0, vx: rnd(2), vy: rnd(2), vz: rnd(2), life: 0.5 });
      }
      if (G.phase !== 'calm') for (const s of G.shelters) {
        const o = this.obj('gs' + s.k, () => { const m = this.add(mk('makeShelter', GREEN, T.shelterM)); m.position.set(s.x, L.ground(s.x, s.z) + 1.5, s.z); return m; });
        setAlpha(o, 0.7 + 0.3 * Math.sin(t * 6));
      }
      for (const f of G.foes) {
        if (!f.live) continue;
        const o = this.obj('gf' + f.id, () => this.foe(0.85)); o.position.set(f.x, f.y + 1.5, f.z); o.rotation.y = f.yaw;
        const fig = o.userData.f; if (fig) { fig.aura = 0.25; this.lightFigure(fig, f.x, f.y + 1.5, f.z, dt); fig.update(dt, { speed: f.speed, rage: 1, foe: true }); }
      }
      if (G.surge > 0.4 && Math.random() < dt * 10 * G.surge) {
        const a = this.fwd(4 + Math.random() * 8).add(V3(rnd(2), rnd(1.5), rnd(2))), b = a.clone().add(V3(rnd(3), rnd(3), rnd(3)));
        fx.bolt(a, b, 0xff5040, 0.02, 0.15, 0.25);
      }
    } else if (G.kind === 'guard') {
      const space = G.mode === 'space', spine = G.mode === 'spine';
      this.aimD = space ? 90 : spine ? 8 : 6;
      for (const f of G.foes) {
        const o = this.obj('gf' + f.id, () => { if (G.mode === 'calibrate') { const m = this.add(new THREE.Group()); this.prop('target', 0.2, m, false); m.add(mk('makeGlow', AMBER, 0.5, 0.35)); return m; } const m = this.foe(space ? 7 : 0.55); if (space) m.add(mk('makeGlow', RED, 12, 0.35)); return m; });
        const u = f.u || 0, d = space ? 50 + u * 220 : spine ? 16 - u * 13 : 5 + (f.id % 3);
        this.aimPoint(f.x, f.y, d, o.position);
        if (spine) { const k = Math.min(1, 1.15 / Math.max(1e-3, Math.abs(o.position.x)), 1.1 / Math.max(1e-3, Math.abs(o.position.y - 1.5))); if (k < 1) this.aimPoint(f.x, f.y, d * Math.max(k, 2.5 / d), o.position); }
        const fig = o.userData.f;
        if (fig) { o.lookAt(cam); fig.aura = (space ? 0.6 : 0.3) + u * 0.4; fig.update(dt, { rage: 1 }); if (space) o.scale.setScalar(0.8 + u * 1.6); }
        else { o.rotation.set(t, t * 1.3, 0); }
        o.userData.born = Math.min(1, (o.userData.born || 0) + dt * 4); if (!space) o.scale.setScalar(o.userData.born);
      }
    } else if (G.kind === 'blind' && G.mode === 'saccade') {
      this.aimD = 4;
      const o = this.obj('gsac', () => this.foe(0.4)), fig = o.userData.f, s = G.seen || (G.shown?.ok ? G.shown : null);
      o.visible = !!s && !!fig; if (o.visible) { this.aimPoint(s.x, s.y, 4, o.position); o.lookAt(cam); fig.update(dt, { rage: 0.5 }); }
    } else if (G.kind === 'hold' && dt > 0) {
      if (G.look === 'laser') {
        const space = !!L.space, to = at(space ? L.views.wound : L.views.septum || this.fwd(6));
        const from = space ? V3(-60, -18, -140) : g.byId.bates ? at(g.byId.bates, 1.3) : this.fwd(0.5);
        const off = (G.v - G.c) * (space ? 120 : 3); to.x += off; to.y += off * 0.4;
        const o = this.obj('glaser', () => this.add(mk('makeBeam', space ? 0x60c0ff : RED, space ? 1.6 : 0.03)));
        o.userData.set(from, to, G.inside ? 1.3 : 0.7);
        const hit = this.obj('ghit', () => this.add(mk('makeGlow', 0xffa060, space ? 30 : 0.8, 1.5))); hit.position.copy(to);
        if (Math.random() < dt * 20) fx.burst(to, { n: 4, color: 0xffb070, speed: space ? 60 : 3, size: space ? 2 : 0.03, grav: 0, life: 0.6 });
        if (!space && Math.random() < dt * 10) this.R.flashLight(to, 0xff6040, 20, 10, 0.15);
      }
      if (G.look === 'still' && L.marks.deep3) {
        const m = L.marks.deep3, o = this.obj('gsmudge', () => this.add(mk('makeSmudge', 1.0)));
        o.position.set(m.x + Math.sin(t * 0.7) * 0.3, L.ground(m.x, m.z) + 1.5 + Math.sin(t) * 0.1, m.z + Math.cos(t * 0.5) * 0.4); o.rotation.y = t * 0.3;
      }
    }
    for (const [k, o] of this.objs) if (k[0] === 'g' && !o.userData.live) { this.free(o); this.objs.delete(k); }
  }

  placePeers(g, dt) {
    const live = new Set(), fly = g.game?.kind === 'fly';
    for (const pr of [...this.peers, ...this.wisps]) {
      if ((g.talk && !pr.always) || (this.L.space && !fly) || (g.game && g.game.ctl !== 'move')) continue;
      live.add(pr.id);
      let o = this.peerFigs.get(pr.id);
      if (!o) { o = this.add(mk('makePeer', pr.color || peerColor(pr.id), pr.small ? 0.1 : 0.16)); this.peerFigs.set(pr.id, o); }
      const y = (fly ? pr.y : this.L.ground(pr.x, pr.z) + 1.5) + Math.sin(this.time * 2 + pr.id) * 0.1;
      o.position.set(pr.x, y, pr.z); o.scale.setScalar(fly ? 8 : 1); o.userData.spin.rotation.set(this.time, this.time * 1.3, 0);
      o.visible = fly ? Math.abs(pr.z - g.p.z) < 300 : o.position.distanceTo(this.R.cam.position) > 0.8;
      if (o.visible && dt > 0 && Math.random() < dt * 12) this.fx.emit(pr.x + rnd(0.1), y + rnd(0.1), pr.z + rnd(0.1), { color: pr.color || peerColor(pr.id), i: 3, s0: fly ? 0.5 : 0.03, s1: 0, life: 0.7 });
    }
    for (const [id, o] of this.peerFigs) if (!live.has(id)) { drop(o); this.peerFigs.delete(id); }
  }

  // ------------------------------------------------------------------ camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch - dy, -1.3, 1.3); this.lookT = 0; this.seek = undefined; }
  face(v, from, k, dt) {
    const dx = v.x - from.x, dy = v.y - from.y, dz = v.z - from.z, yaw = Math.atan2(dx, dz), pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.2, 1.2);
    if (this.snap || !dt) { this.yaw = yaw; this.pitch = pitch; } else { this.yaw = turn(this.yaw, yaw, k, dt); this.pitch = damp(this.pitch, pitch, k, dt); }
  }
  dir(yaw = this.yaw, pitch = this.pitch) { const c = Math.cos(pitch); return V3(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c); }

  // What draws the eye while the story is told.
  attention(g) {
    const k = g.talk, p = g.p, L = this.L, line = k?.line;
    if (g.st.view && L.views[g.st.view] && (!line || line.w === 'n' || !g.actor(line.w))) return { v: at(L.views[g.st.view]), wide: true };
    const near = a => a && a !== p && !a.hidden && dist2(a, p) < 22;
    const who = line && line.w !== 'n' ? g.actor(line.w) || (line.w === 'captain' && g.scene.id === 'boarded' ? g.byId.sarasti : null) : null;
    if (near(who)) return { v: this.eyeOf(who), a: who };
    if (this.holo?.who && line && bodyOf(line.w) === this.holo.who) return { v: at(L.holo, 0.05), holo: true };
    if (k?.focus && near(k.focus)) return { v: this.eyeOf(k.focus), a: k.focus };
    if (k?.spot) { const m = L.marks[k.spot.at]; if (m?.look) return { v: V3(...m.look), wide: true }; const a = g.byId[k.spot.at]; if (near(a)) return { v: this.eyeOf(a), a }; }
    if (near(k?.speaker)) return { v: this.eyeOf(k.speaker), a: k.speaker };
    return this.rest(g);
  }
  rest(g) {
    const p = g.p, L = this.L, m = p.mark && dist2(p, p.mark) < 1 ? p.mark : null;
    if (m?.look) return { v: V3(...m.look), wide: true };
    const cast = g.actors.filter(a => a !== p && !a.hidden && dist2(a, p) < 12 && !CREATURE.has(a.model) && (!L.net || L.net.clear(p.x, p.z, a.x, a.z)));
    if (cast.length) {
      // the one most nearly ahead
      let best = null, bs = 1e9; for (const a of cast) { const s = Math.abs(wrap(Math.atan2(a.x - p.x, a.z - p.z) - this.yaw)) * 3 + dist2(a, p) * 0.3; if (s < bs) { bs = s; best = a; } }
      if (this.holo && cast.length > 2) return { v: at(L.holo), wide: true };
      return { v: this.eyeOf(best), a: best };
    }
    if (this.holo) return { v: at(L.holo), wide: true };
    if (L.focus && (!L.ship || p.z < -36)) return { v: at(L.focus), wide: true };
    return null;
  }
  // Where to look while a challenge is played on the spot.
  gameGaze(g) {
    const G = g.game, L = this.L, p = g.p, eye = at(p, g.eye), id = G.def.id;
    const ahead = (d = 10, up = 0) => eye.clone().add(V3(Math.sin(p.yaw) * d, up, Math.cos(p.yaw) * d));
    const actor = w => {
      const a = w && g.actor(w); if (!a || a === p) return null;
      const v = this.eyeOf(a), d = dist2(a, p);
      // step closer to read someone across the room
      if (d > 5 && !L.net && !L.space) { const q = L.confine({ x: a.x + (p.x - a.x) / d * 3.2, z: a.z + (p.z - a.z) / d * 3.2 }, 0.3); return { v, a, pos: V3(q.x, L.ground(q.x, q.z) + g.eye, q.z) }; }
      return { v, a };
    };
    if (G.kind === 'read') { const s = G.subject, r = actor(s); if (r) { r.v.y -= dist2(r.a, p) * 0.08; return r; } if (L.views[s]) return { v: at(L.views[s]) }; if (L.holo) return { v: at(L.holo) }; }
    if (G.mode === 'sky' && L.views.sky) return { v: at(L.views.sky), wide: true };
    if (G.kind === 'guard') {
      if (G.mode === 'calibrate') return { v: at(L.views.range), wide: true, pos: V3(-0.5, 1.7, 36) };
      if (G.mode === 'spine') return { v: V3(0, 1.5, p.z - 12), wide: true };
      return { v: at(L.focus), wide: true };
    }
    if (G.look === 'laser') return { v: at(L.views.wound || L.views.septum || ahead()), wide: true };
    if (G.look === 'still') return { v: at(L.views.deep2 || ahead()) };
    if (id === 'cruncher') return actor('susan') || { v: ahead() };
    if (id === 'drag') return actor('sarasti') || { v: ahead() };
    if (id === 'fists') return actor('kpag') || { v: ahead() };
    if (G.kind === 'blind') {
      if (G.mode === 'saccade') { const a = g.byId.robert; const v = a ? this.eyeOf(a) : ahead(); const yaw = Math.atan2(v.x - eye.x, v.z - eye.z) + 1.3; return { v: eye.clone().add(V3(Math.sin(yaw) * 6, 0.5, Math.cos(yaw) * 6)), wide: true }; }
      return actor('ike') || { v: L.focus ? at(L.focus) : ahead(), wide: true };
    }
    if (L.space) return { v: at(L.views.wound && G.mode === 'scan' ? L.views.wound : L.focus || ahead()), wide: true };
    if (G.kind === 'tune') { if (this.holo) return { v: at(L.holo) }; if (L.id === 'studio') return actor('chelsea') || { v: ahead() }; if (L.focus) return { v: at(L.focus), wide: true }; }
    if (G.kind === 'room' && (actor('chelsea') || actor('pag'))) return actor('chelsea') || actor('pag');
    if (this.holo) return { v: at(L.holo, this.holo.who && G.kind === 'room' ? 0.05 : 0), a: this.holo.kind === 'call' ? {} : null };
    if (L.id === 'pens') return { v: at(L.focus), wide: true };
    return this.rest(g) || { v: ahead(), wide: true };
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = this.L, G = g.game, t = this.time, mo = this.opts.motion;
    const portrait = this.w < this.h, wideK = portrait ? 1.3 : 1;
    let pos, look, fov = T.fovDeg * wideK, dof = 0, lens = 0, roll = 0;
    this.lookT += dt;
    if (this.cine) {
      const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look);
      if (!c.dof && !L.flight && !L.float) { lens = T.lensPlay; this.dofAt = Math.min(this.dofAt, 14); }
      if (c.k && c.k < 1000 && !this.snap) { const a = 1 - Math.exp(-c.k * dt); pos = this.camPos.clone().lerp(pos, a); look = this.camAt.clone().lerp(look, a); }
      this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false;
      const d = look.clone().sub(pos); this.yaw = Math.atan2(d.x, d.z); this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    } else if (L.flight) {
      const F = this.craft?.F || FLIGHTS.comet, d = F.cam * (portrait ? 1.5 : 1);
      if (G?.kind === 'fly') {
        const c = G.at(G.d - d, G.x * 0.85, G.y * 0.85), a = G.at(G.d + 30, G.x, G.y);
        pos = V3(c.x, c.y + d * 0.28, c.z); look = V3(lerp(p.x, a.x, 0.6), lerp(p.y, a.y, 0.6) + 1, a.z);
        if (this.snap || !this.fcam) this.fcam = pos.clone();
        this.fcam.x = damp(this.fcam.x, pos.x, 6, dt); this.fcam.y = damp(this.fcam.y, pos.y, 5, dt); this.fcam.z = pos.z; pos = this.fcam.clone();
        fov = (62 + (G.boosting ? 8 * mo : 0)) * (portrait ? 1.25 : 1); roll = -G.vx / T.flySteerMps * 0.08 * mo;
      } else {
        // drifting beside the craft, or where it was
        const sw = Math.sin(t * 0.1);
        pos = V3(p.x + 5 + sw * 3, p.y + 3, p.z + d * 1.2);
        const f = L.focus ? at(L.focus) : V3(p.x, p.y, p.z - 500);
        const H = this.sc.hooks, back = g.st.on.gone && H.theseus ? H.theseus.position.clone() : null;
        look = this.skim ? this.skim.o.position.clone() : back ? back : V3(p.x, p.y, p.z - 60).lerp(f, 0.25);
        if (back) { pos = V3(p.x, p.y + 5, p.z); if (this.camAt.z < p.z && !this.snap) { this.snap = true; this.dip = 1; } }
        if (this.skim) pos = this.skim.c.clone();
        if (!this.snap && dt) { pos = this.camPos.clone().lerp(pos, 1 - Math.exp(-2 * dt)); look = this.camAt.clone().lerp(look, 1 - Math.exp(-1.5 * dt)); }
        fov = 58 * wideK;
      }
      this.camPos.copy(pos); this.camAt.copy(look); this.fov = this.snap ? fov : damp(this.fov, fov, 5, dt); this.snap = false;
    } else {
      const eye = g.eye;
      this.eyeY = this.snap || this.eyeY === null ? eye : damp(this.eyeY, eye, 6, dt);
      pos = V3(p.x, p.y + this.eyeY, p.z);
      if (L.space) { pos.x += Math.sin(t * 0.07) * 6 * mo; pos.y += Math.sin(t * 0.05) * 2 * mo; }
      let gaze = null;
      if (g.talk) {
        gaze = this.attention(g);
        const D = hub.level > 0 && hub.services.act?.direct ? guard('direct', () => hub.services.act.direct(this, g, gaze, pos, dt)) : null;
        if (D) {
          if (D.pos) pos.copy(D.pos);
          if (D.cut) { this.snap = true; this.R.cut(); }
          const d = D.look.distanceTo(pos); fov = D.fov ? D.fov * (D.raw ? 1 : wideK) : fov; dof = D.dof ?? T.dofTalk; this.dofAt = D.focus || d; roll = D.roll || 0;
          this.face(D.look, pos, D.k || T.camTurnPerS, dt);
        } else if (gaze) {
          const d = gaze.v.distanceTo(pos), v = gaze.v.clone();
          if (gaze.a) { v.y -= d * (portrait ? 0.12 : 0.07) * clamp(4 / d, 0.5, 1); fov = clamp(62 - d * 4, 26, 58) * wideK; dof = T.dofTalk; this.dofAt = d; }
          else if (gaze.holo) { fov = T.talkFovDeg * wideK; dof = T.dofTalk; this.dofAt = d; }
          this.face(v, pos, T.camTurnPerS, dt);
        }
      } else if (G && G.ctl !== 'move') {
        const key = G.kind === 'read' ? G.subject : '';
        if (!this.gshot || this.gshot.G !== G || this.gshot.key !== key) { const was = this.gshot; this.gshot = { G, key, ...this.gameGaze(g) }; if ((this.gshot.pos || was?.pos) && dt && !(was && was.key === key && was.G === G)) { this.snap = true; this.dip = Math.max(this.dip, 0.6); } }
        gaze = this.gshot; if (gaze.pos) pos.copy(gaze.pos); const d = gaze.v.distanceTo(pos);
        this.face(gaze.v, pos, 6, dt);
        fov = (gaze.a ? clamp(30 + 40 / Math.max(1, d), 36, 55) : gaze.wide ? 62 : 50) * wideK;
        if (gaze.a || (!gaze.wide && d < 8)) { dof = T.dofFixed; this.dofAt = d; }
      } else if (g.done) {
        // hold still
      } else {
        if (this.autoYaw !== undefined && this.autoYaw !== null) {
          let yaw = this.autoYaw, pitch = this.autoPitch || 0;
          if (G?.kind === 'dive' && G.bgoal && !this.autoPitch) { const w = (G.bpath || []).find(q => dist2(q, p) > 3) || G.bgoal; if (dist2(w, p) > 1) { yaw = Math.atan2(w.x - p.x, w.z - p.z); pitch = clamp(Math.atan2(L.ground(w.x, w.z) - p.y, dist2(w, p)), -0.4, 0.4); } }
          if (this.snap) { this.yaw = yaw; this.pitch = pitch; } else { this.yaw = turn(this.yaw, yaw, 4, dt); this.pitch = damp(this.pitch, pitch, 4, dt); }
        }
        else if (this.seek !== undefined) { this.yaw = turn(this.yaw, this.seek, 5, dt); this.pitch = damp(this.pitch, 0, 5, dt); if (Math.abs(wrap(this.seek - this.yaw)) < 0.03 || p.speed > 1) this.seek = undefined; }
        else if (this.assist && this.lookT > T.camAutoDelayS && p.speed > 1.2) {
          // on touch, the view eases round toward the way ahead
          const tg = G?.kind === 'dive' ? G.goal : g.target && g.spotPos(g.target);
          if (G?.kind === 'dive' && tg && (this.wayT = (this.wayT || 0) - dt) <= 0) { this.wayT = 0.4; this.wayTo = L.route(p.x, p.z, tg.x, tg.z).find(q => dist2(q, p) > 2); } else if (!G) this.wayTo = null;
          if (tg && dist2(tg, p) > 2) { const q = this.wayTo || tg, w = Math.atan2(q.x - p.x, q.z - p.z); if (Math.abs(wrap(w - this.yaw)) < 1.2) this.yaw = turn(this.yaw, w, T.camAutoPerS, dt); }
          this.pitch = damp(this.pitch, 0, 1.5, dt);
        }
        if (p.speed > 5 * Math.max(1, L.speed * 0.9) || G?.boosting) fov += T.sprintFovDeg * mo;
        lens = T.lensPlay; this.dofAt = 4;
        if (!L.float) { this.bob += dt * p.speed * 1.9; const k = clamp(p.speed / 4, 0, 1.3) * mo; pos.y += Math.sin(this.bob * 2) * T.bobM * k; }
        else { const side = (p.vx * -Math.cos(this.yaw) + p.vz * Math.sin(this.yaw)) / 5; roll = -side * 0.08 * mo; }
      }
      if (L.float && !L.space) { pos.y += Math.sin(t * 0.8) * 0.04 * mo; roll += Math.sin(t * 0.5) * 0.012 * mo; }
      else if (!L.space) pos.y += Math.sin(t * 1.4) * 0.004 * mo;
      if (G?.sym?.kind === 'tilt') roll += G.sym.k * G.sym.side * 0.45 * Math.max(0.3, mo);
      if (g.o.hurt) roll += Math.sin(t * 1.3) * 0.03 * mo;
      this.roll = this.snap ? roll : damp(this.roll, roll, 5, dt); roll = this.roll;
      look = pos.clone().add(this.dir().multiplyScalar(10));
      this.camPos.copy(pos); this.camAt.copy(look); this.fov = this.snap || !dt ? fov : damp(this.fov, fov, 4, dt); this.snap = false;
    }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    // turn aside so the subject stays clear of a panel docked at the edge
    const side = !this.cine && G && G.ctl === 'choose' && (g.phase === 'play' || g.phase === 'outro');
    const up = this.h >= this.w || (this.w <= 700 && this.h > 520);
    const tx = side && !up ? (this.w >= 1600 && this.h >= 900 ? 600 : this.h <= 520 ? Math.min(440, this.w * 0.54) : Math.min(500, this.w * 0.46)) / this.w : 0, ty = side && up ? 0.4 : 0;
    this.shiftX = damp(this.shiftX || 0, tx, 6, dt); this.shiftY = damp(this.shiftY || 0, ty, 6, dt);
    if (this.shiftX > 0.002 || this.shiftY > 0.002) { const tn = Math.tan(this.fov * Math.PI / 360); cam.rotateY(-Math.atan(this.shiftX * tn * this.w / this.h)); cam.rotateX(-Math.atan(this.shiftY * tn)); }
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const u = t * 30, m = T.shakeM * s; cam.position.x += Math.sin(u * 1.1) * m; cam.position.y += Math.sin(u * 1.3 + 1) * m; cam.rotateZ(Math.sin(u * 0.9) * s * T.shakeDeg / 57); cam.rotateX(Math.sin(u * 1.7) * s * 0.01); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    this.dof = damp(this.dof, dof, 8, dt); this.lens = damp(this.lens || 0, this.R.q.dof > 1 && this.R.dyn > 0.85 ? lens : 0, 8, dt);
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    if (g.L !== this.L) { // stepping into a drone, or back out
      if (!this.loading) this.load(g).then(ok => { if (ok) { this.dip = 1; this.glitch = 1; } }).catch(e => console.warn(e));
      return;
    }
    this.time += dt;
    const sdt = g.stopT > 0 ? dt * 0.1 : dt;
    if (this.snap) this.R.cut();
    this.camera(dt); this.place(sdt);
    const R = this.R, Gr = R.post.grade, G = g.game, fl = this.opts.flash, mo = this.opts.motion, L = this.L, t = this.time;
    U.uPlayer.value.set(g.p.x, g.p.y, g.p.z);
    this.sc.update(dt, t);
    this.fx.update(sdt);
    const fall = (k, r) => (this[k] = Math.max(0, (this[k] || 0) - dt * r));
    fall('hurtV', 1.6); fall('flashV', 1.6); fall('dip', 2.5); fall('glitch', 1.2); fall('warp', 0.6); fall('kickV', 3); fall('aidV', 1);

    let fade = this.fade;
    if (this.fadeT >= 0) { this.fadeT += dt; const u = this.fadeT / T.fadeS; const end = g.si >= g.scene.steps.length - 1 && (!g.talk || g.talk.seen >= g.talk.total); fade = Math.max(fade, end ? smooth(u) : Math.sin(Math.min(1, u) * Math.PI)); if (u >= 1 && !end) this.fadeT = -1; }
    let dark = g.st.dark, edge = this.hurtV * 0.7, warp = this.warp, blind = 0, surge = 0, neglect = 0, tunnel = 0, drain = 0, feed = g.o.probe ? 0.7 : 0, glitch = this.glitch, blur = 0;
    if (g.o.hurt) { edge = Math.max(edge, 0.3 + 0.1 * Math.sin(t * 5)); tunnel = 0.3; }
    if (G) {
      const live = g.phase === 'play';
      if (G.kind === 'hold') {
        if (G.look === 'revive') { dark = 1 - 0.25 - G.progress * 0.7; tunnel = 0.8 * (1 - G.progress); edge = Math.max(edge, Math.pow(Math.max(0, Math.sin(t * 6)), 6) * 0.5); }
        if (!G.inside && G.started) edge = Math.max(edge, 0.3 + (1 - G.grip) * 0.4);
        if (G.look === 'still') { tunnel = 0.4; warp = Math.max(warp, 0.15); }
        if (G.cfg.shove && live) this.trauma = Math.max(this.trauma, 0.12);
      }
      if (G.kind === 'blind' && !G.mode && g.phase !== 'outro') blind = 1;
      if (G.kind === 'tune' && G.mode === 'memory') { warp = 0.35; drain = 0.5; }
      if (G.kind === 'fly') { if (G.boosting) blur = 0.05; if (G.name === 'storm') glitch = Math.max(glitch, Math.max(0, Math.sin(t * 1.7) - 0.9) * 4); if (G.name !== 'thorns' && G.name !== 'escape') feed = 0.25; }
      if (G.kind === 'guard' && G.mode !== 'spine') feed = 0.2;
      if (G.kind === 'dive') {
        surge = G.surge * (G.safe ? 0.35 : 1); if (G.drone) { feed = 0.75; glitch = Math.max(glitch, G.dose * 0.5 * (Math.sin(t * 3) > 0.3 ? 1 : 0.2)); }
        if (G.dose > 0.6) tunnel = Math.max(tunnel, (G.dose - 0.6) * 1.5);
        if (G.phase === 'surge' && !G.safe) { this.trauma = Math.max(this.trauma, 0.25); glitch = Math.max(glitch, 0.3); }
        const s = G.sym; if (s) { if (s.kind === 'warp') warp = Math.max(warp, s.k); if (s.kind === 'neglect') neglect = s.k * s.side; if (s.kind === 'tilt') warp = Math.max(warp, s.k * 0.3); }
        if (G.boosting) blur = 0.03;
      }
      if (G.lives === 1 && live) edge = Math.max(edge, 0.2);
    }
    if (g.scene.id === 'wave2' && dark > 0.9) dark = 0.55;
    if (this.dying) { this.dying += dt; glitch = 1; dark = Math.max(dark, smooth(this.dying / 1.2)); }
    if (g.st.on.lost) feed = 0.6;
    if (L.net) {
      U.uGut.value.x = G?.kind === 'dive' ? G.surge : damp(U.uGut.value.x, g.st.on.swarm ? 0.3 : 0, 2, dt);
      U.uGut.value.y = 0.4 + 0.6 * mo;
      if (G?.kind === 'dive' && G.ping >= 0) { U.uSonar.value.set(G.pingAt.x, G.pingAt.y, G.pingAt.z, G.ping * T.sonarMps + 0.01); U.uGut.value.w = 1 - smooth((G.ping - T.sonarS * 0.6) / (T.sonarS * 0.4)); }
      else { U.uSonar.value.w = -100; U.uGut.value.w = 0; }
      const inBell = g.st.tags.bell && L.marks.bell && dist2(g.p, L.marks.bell) < 2.4;
      R.torchK = damp(R.torchK, (inBell ? 0.3 : 1) * (G?.surge > 0.5 && Math.sin(t * 31) > 0.6 ? 0.4 : 1), 8, dt);
    }
    if (this.finale !== undefined && g.st.finale) { this.finale += dt; fade = Math.max(fade, smooth(this.finale / 2.5)); }
    const D = (k, v, r = 3) => (this[k] = damp(this[k], v, r, dt));
    D('darkV', dark); D('warpV', warp); D('blindV', blind, 4); D('surgeV', surge, 4); D('neglectV', neglect); D('tunnelV', tunnel); D('drainV', drain); D('feedV', feed, 4); D('glitchV', glitch, 10);
    const z = v => (Math.abs(v) < 0.005 ? 0 : v);
    Gr.uShift.value.set(z(this.feedV), z(this.warpV * Math.max(0.25, mo)), z(this.blindV), z(this.surgeV * Math.max(0.4, fl)));
    Gr.uMind.value.set(z(this.neglectV), z(this.glitchV * fl), z(this.tunnelV), z(this.drainV));
    if (this.aidV > 0.01 && edge < 0.2) { Gr.uEdge.value.setRGB(0.05, 0.4, 0.35); edge = this.aidV * 0.4; } else Gr.uEdge.value.setRGB(0.5, 0.03, 0.03);
    Gr.uFx.value.set(blur * mo, edge * Math.max(0.3, fl), this.flashV * fl * 0.6, clamp(Math.max(fade, this.darkV * 0.97, this.dip), 0, 1));
    Gr.uDof.value.set(this.dofAt, this.dof, this.lens || 0);
    R.render(dt, this.cine && this.camAt.distanceTo(this.focus) > 15 && !L.space ? this.camAt : this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
