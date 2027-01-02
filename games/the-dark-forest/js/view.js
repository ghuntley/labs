// Draws a Game: scenery, cast, vehicles, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery, OVERRIDE } from './gfx/scenery.js';
import { Streaks, Glows } from './gfx/streaks.js';
import { model, instance } from './gfx/kit.js';
import { tex } from './gfx/assets.js';
import { loadBody, loadClips, loadLips, Figure } from './gfx/actors.js';
import { U, material, loadShared, defineSurfaces } from './gfx/materials.js';
import { V3, rnd, own, dispose, MIRROR, loadProps, additive, basic } from './gfx/props.js';
import { STAGE } from './gfx/stage.js';
import { lightPlace } from './gfx/bake.js';
import { CastLight, seat } from './gfx/rig.js';
import { Movers } from './gfx/taa.js';
import { crowdBodies, makeCrowd, placeCrowd } from './gfx/crowd.js';
import * as AREA from './areas/gfx.js';
import { SpaceView, spaceModels, isSpaceScene, craft, engines } from './gfx/space.js';
import { buildExtras, defineExtras, EXTRA_MODELS } from './gfx/extras.js';
import { SPEAKER, dress, colorsFor, heroOf, onRadio } from './cast.js';
import { lookFor } from './looks.js';
import { buildLayout } from './places.js';
import { fwd } from './modes/base.js';
import { T, FEEL } from './tuning.js';
import { clamp, lerp, damp, dampA, rng, smooth, noise1, hashStr } from './util.js';

defineSurfaces(AREA.SURFACES);
Object.assign(EXTRA_MODELS, AREA.MODELS); defineExtras(AREA.BUILD);
for (const k in AREA.BUILD) OVERRIDE.extras.add(k);
Object.assign(OVERRIDE.ground, AREA.GROUND);

const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const GOLD = 0xffc060, BLUE = 0x70c8ff;
const HAZARD = { car: ['flycar', 1.3], debris: ['wreck1', 0.5], robot: ['robot', 1.3] };

export class View {
  constructor(canvas, level, drops = 0) {
    this.R = new Renderer(canvas, level, drops);
    this.castLight = new CastLight(this.R); this.movers = new Movers(V3); this.fx = new FX(this.R); this.sc = new Scenery(this.R, this.fx);
    this.beams = new Streaks(this.R.scene, 1500); this.glows = new Glows(this.R.scene, 3000);
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.fov = 55;
    this.trauma = 0; this.hurtV = 0; this.fl = 0; this.fade = 1; this.time = 0; this.dof = 0; this.dofAt = 5;
    this.peers = []; this.peerFigs = new Map(); this.K = {}; this.B = {}; this.M = {}; this.gen = 0; this.mouth = null; this.clock = -1; this.st = null;
    this.torch = new THREE.SpotLight(0xfff0d8, 0, 40, 0.5, 0.6, 1.2); this.R.scene.add(this.torch, this.torch.target);
  }
  async init() { await Promise.all([loadShared(), loadClips(), loadLips(), loadProps(), AREA.all('init', this), tex('tex/moon.webp', { clampV: true }).then(t => { this.K.moon = t; })]); }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; }
  setQuality(l) { this.R.setQuality(l); this.fx.k = this.R.q.fx; if (this.sc.env && this.sc.root) { this.sc.base.fog.copy(this.R.post.grade.uFog.value); this.sc.base.hemi = this.R.hemi.intensity; this.castLight.reset(); if (this.root) this.relighting = lightPlace(this).catch(e => console.warn(e)); } }

  // ------------------------------------------------------------------ loading
  needs(g) {
    const m = g.m, L = m.L, b = g.beat, bodies = new Set(), kits = new Set(spaceModels(g)), mats = new Set();
    for (const a of this.castOf(g)) bodies.add(dress(a.id, b).body);
    for (const c of crowdBodies(L, b)) bodies.add(c);
    for (const e of L.extras) { (EXTRA_MODELS[e.k] || []).forEach(k => kits.add(k)); if (e.mat) mats.add(e.mat); }
    if (g.mode === 'drive') kits.add(m.V.m);
    if (g.mode === 'crawl') ['ant', 'antleg', 'spider'].forEach(k => kits.add(k));
    if (g.mode === 'forest') kits.add('hunter');
    for (const t of g.tasks) if (HAZARD[t.a?.hazard]) kits.add(HAZARD[t.a.hazard][0]);
    AREA.call('needs', this, g, { bodies, kits, mats });
    return { bodies, kits, mats };
  }
  castOf(g) { return [...(g.m.hero ? [g.m.hero] : []), ...g.m.cast]; }
  async fetch(g) {
    const { bodies, kits, mats } = this.needs(g);
    await Promise.all([...[...bodies].map(async b => { this.B[b] = await loadBody(b); }), ...[...kits].map(async k => { this.K[k] = await model(k); }), ...[...mats].map(async k => { this.M[k] = await material(k); }), AREA.all('fetch', this, g), g.mode === 'crawl' && tex('tex/carving.webp', { srgb: false, repeat: false }).then(t => { this.K.carving = t; })]);
  }
  // Fetch what the next scene will need.
  preload(b) {
    try {
      const L = buildLayout(b), ids = new Set([heroOf(b), ...(b.o.cast || []), ...(L.extraCast || []), ...L.crowd.map(c => c.model)]);
      if (['walk', 'talk', 'eva', 'scan', 'rig'].includes(b.mode)) for (const id of ids) loadBody(dress(id, b).body).catch(() => {});
      const k = L.items.find(i => !i.prim); if (k) model(k.m).catch(() => {});
    } catch { /* only a head start */ }
  }
  async load(g) {
    const gen = ++this.gen, alive = () => gen === this.gen, L = g.m.L;
    const pre = this.fetch(g); pre.catch(() => {});
    if (!await this.sc.build(L, L.env, L.lookName, alive)) return false;
    await pre;
    if (!alive()) return false;
    this.clear();
    this.R.field.set(null); this.castLight.reset(); this.movers.clear();
    this.setup(g);
    for (const c of g.fx) this.cue(c, true);
    g.events = g.events.filter(e => !(e.type === 'fx' && e.again));
    if (this.relighting) await this.relighting;
    this.place(0); this.camera(0);
    await lightPlace(this);
    if (!alive()) return false;
    this.capture();
    for (let i = 0; i < 8; i++) { this.fx.update(0.15); this.sc.update(0.15, this.time); }
    this.beams.n = this.glows.n = 0;
    return true;
  }
  clear() {
    if (this.root) AREA.call('clear', this);
    for (const f of this.figs?.values() || []) f.dispose();
    for (const e of this.crowd || []) e.f.dispose();
    for (const f of this.peerFigs.values()) f.fig?.dispose();
    this.peerFigs.clear();
    if (this.root) dispose(this.root);
    this.root = null; this.st = null; this.space = null; this.R.flashes = []; this.beams.live = []; this.beams.n = this.glows.n = 0;
  }
  get lite() { return this.R.q.density < 0.7; }

  // What the mirrors see.
  capture() {
    if (!this.mirrorAt) return;
    const size = this.lite ? 128 : 256;
    if (!this.cube || this.cube.width !== size) { this.cube?.dispose(); this.cube = new THREE.WebGLCubeRenderTarget(size, { type: this.R.floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType }); this.cubeCam = new THREE.CubeCamera(0.3, 9000, this.cube); }
    const hide = []; this.root.traverse(o => { if (o.material?.uniforms?.tCube && o.visible) { o.visible = false; hide.push(o); } });
    for (const o of this.sc.root.children) o.traverse(c => { if (c.material?.uniforms?.tCube && c.visible) { c.visible = false; hide.push(c); } });
    this.beams.mesh.visible = this.glows.mesh.visible = this.fx.root.visible = false;
    this.cubeCam.position.copy(this.mirrorAt); this.cubeCam.updateMatrixWorld();
    const r = this.R.r, prev = r.getRenderTarget(); r.setClearColor(this.R.clear || 0, 1);
    this.cubeCam.update(r, this.R.scene); r.setRenderTarget(prev);
    for (const o of hide) o.visible = true;
    this.beams.mesh.visible = this.glows.mesh.visible = this.fx.root.visible = true;
    MIRROR.tCube.value = this.cube.texture;
    const space = this.sc.env.sky === 'space';
    MIRROR.uSpace.value = space ? 1 : this.L.id === 'mantis' ? 0.15 : 0; MIRROR.uGain.value = this.L.id === 'mantis' ? 1.6 : this.L.id === 'meadow' ? 1.3 : 1.6;
  }

  figure(id, extra = {}) {
    const d = dress(id, this.g.beat), def = this.B[d.body]; if (!def) return null;
    const f = new Figure(def, { ...d, ...extra }); f.id = id; seat(f, this.R); this.root.add(f.root); return f;
  }
  // A soft shadow under someone's feet.
  blob() { const b = new THREE.Mesh(this.blobGeo, this.blobMat); b.scale.setScalar(0.42); this.root.add(b); return b; }
  moon(x, y, z, r, c) {
    const m = own(new THREE.SphereGeometry(r, 48, 24), new THREE.MeshStandardMaterial({ map: this.K.moon, color: c, roughness: 1 }), this.root); m.position.set(x, y, z); return m;
  }

  setup(g) {
    this.g = g; const m = g.m, L = this.L = m.L, r = rng(L.seed + g.beat.i);
    this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.st = { L }; this.figs = new Map(); this.crowd = []; this.mirrors = {}; this.panels = []; this.mirrorAt = null; this.follow = null; this.sun = null; this.objs = {}; this.left = [];
    this.trauma = this.hurtV = this.fl = this.dip = this.warp = this.chill = this.warm = this.dark = this.heating = this.dying = this.dim = this.giant = 0; this.embers = false; this.lastOther = this.relighting = null; this.snap = true; this.shot = null; this.seen = 0; this.gshot = null;
    this.orb = { yaw: 0, pitch: 0, t: 9 }; this.side = r() < 0.5 ? 1 : -1; this.bolt = 4; this.shifted = [0, 0]; this.pivot = null; this.cyaw = m.p.yaw; this.dof = 0;
    this.torch.visible = !!L.torch; this.torch.intensity = L.torch ? 40 : 0;
    this.sc.show('dig', false);
    this.castOf(g).forEach(a => { const f = this.figure(a.id, { seed: r() * 10, ...(a.ghost ? { ghost: a.ghost, aura: 0x80c0ff } : {}) }); if (f) this.figs.set(a, f); });
    this.crowd = makeCrowd(this, r);
    this.blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP; void main(){ gl_FragColor=vec4(0.,0.,0.,(1.-smoothstep(.1,1.,length(vP)))*.45); }' });
    this.blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const keep = new THREE.Object3D(); keep.geometry = this.blobGeo; keep.material = this.blobMat; keep.userData.own = keep.userData.ownMat = true; this.root.add(keep);
    if (isSpaceScene(g)) this.space = new SpaceView(this, g);
    this.ticks = buildExtras(this);
    if (g.mode === 'drive') this.makeDrive();
    if (g.mode === 'crawl') this.makeCrawl();
    if (g.mode === 'forest') this.makeForest();
    AREA.call('setup', this, g);
  }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = [1, 1, 1]) { this.fl = Math.max(this.fl, n); this.R.post.grade.uFlashCol.value.setRGB(c[0], c[1], c[2]); }
  relight(look, now) {
    const env = lookFor(this.L.id, look); if (!now) this.dip = 1;
    this.relighting = this.sc.setLook(env, look).then(async () => { this.castLight.reset(); AREA.call('relit', this, env, look); if (!now) { await lightPlace(this); this.capture(); } }).catch(e => console.warn(e));
  }
  handle(g, e) {
    if (this.g !== g || !this.root) return;
    const fx = this.fx, m = g.m, p = m.p, hero = this.figs.get(m.hero);
    this.space?.handle(e);
    AREA.call('handle', this, e);
    switch (e.type) {
      case 'fx': this.cue(e.fx, e.again); break;
      case 'task':
        if (e.t.x !== undefined && (g.mode === 'walk' || g.mode === 'eva' || g.mode === 'crawl')) fx.burst(e.t, { color: e.t.opt ? BLUE : GOLD, n: 14, speed: 1.8, grav: -0.8, life: 0.8, size: 0.04 });
        if (g.mode === 'walk' && m.act > 0) hero?.act('interact');
        if (g.mode === 'drive') fx.wave(at(e.t), GOLD, 12, 0.6, 1.5);
        if (g.mode === 'scan' && e.t.a?.star) fx.wave(at(e.t), e.t.a.star, at(e.t).distanceTo(at(p)) * 0.08, 0.8, 1.5);
        break;
      case 'stumble': this.hurtV = 0.9; this.shake(0.5); hero?.act('hit'); break;
      case 'dodge': fx.puff(at(p, 0.2), { n: 5, size: 0.6 }); break;
      case 'strike': this.strike(e); break;
      case 'step': if ((e.surf === 'sand' || e.surf === 'snow') && e.k > 0.6) fx.puff(at(p, 0.1), { n: 1, size: 0.4, color: e.surf === 'snow' ? 0xd0d8e8 : 0x9a8060, a: 0.25 }); break;
      case 'jet': { const d = fwd(p.yaw, p.pitch); fx.burst(V3(p.x - d[0], p.y - 0.6, p.z - d[2]), { color: 0xc0d8ff, n: 10, speed: 2, grav: 0, i: 1.5, size: 0.08 }); break; }
      case 'gate': if (g.mode === 'drive') fx.burst(at(e, 1.5), { color: BLUE, n: 20, speed: 8, grav: 0, size: 0.2, life: 0.6 }); break;
      case 'smite': this.smite(e); break;
      case 'camp': this.sc.show('camp', true); break;
      case 'quake': this.shake(0.6); break;
      case 'release': this.flash(0.2, [1, 0.85, 0.6]); this.shake(0.2); break;
      case 'hit': if (g.o.look === 'cradle') this.hurtV = Math.max(this.hurtV, 0.35); else this.shake(0.15); break;
      case 'deny': if (g.mode === 'rig') this.hurtV = Math.max(this.hurtV, 0.2); break;
      case 'wrong': this.hurtV = 0.3; break;
      case 'aid': this.flash(0.12, [0.6, 0.9, 1]); if (g.mode === 'walk') fx.wave(at(p, 1), 0x80e0ff, 3, 0.7); break;
      case 'fail': this.hurtV = 1; break;
    }
  }
  cue(c, again = false) {
    const g = this.g, m = g.m, L = this.L, fx = this.fx, p = m.p;
    this.space?.cue(c, again);
    AREA.call('cue', this, c, again);
    // lasting changes
    switch (c) {
      case 'fire': case 'seal': case 'dig': case 'sophons': case 'sophon': this.sc.show(c, true); if (again) for (const k in this.mirrors) if (this.mirrors[k].userData.grow !== undefined) this.mirrors[k].userData.grow = 1; break;
      case 'orbit': this.sc.show('orbit', true); for (const k of ['clouds', 'cloudsea']) if (this.sc.hooks[k]) this.sc.hooks[k].visible = false; this.relight('orbit', again); break;
      case 'dissolve': this.sc.show('dissolve', true); this.relight('stars', again); break;
      case 'dawn': this.torch.intensity = 0; this.relight('dawn', again); break;
      case 'dusk': this.relight('dusk', again); break;
      case 'sunrise': this.warm = 0.5; break;
      case 'sunset': this.dim = 0.25; break;
      case 'vaporize': if (again) this.dark = 1; break;
      case 'tremor': this.giant = 1; break;
      case 'ember': this.embers = true; break;
    }
    if (again) return;
    const ahead = (d = 3) => at(p, 1.5).addScaledVector(V3(...fwd(p.yaw, 0)), d);
    switch (c) {
      case 'tremor': case 'quake': this.shake(0.8); if (c === 'quake') this.flash(0.8, [1, 0.8, 0.6]); break;
      case 'crash': this.shake(0.7); if (L.id === 'street') { this.dip = 0.9; this.flash(0.3); } break;
      case 'crack': this.shake(0.6); if (L.iceZ !== undefined) { fx.burst(at(p, 0.2), { color: 0xc0e0ff, n: 50, speed: 5, grav: 9, size: 0.08, life: 1 }); this.chill = 1; this.dip = 0.6; } break;
      case 'shot': this.flash(0.5, [1, 0.8, 0.6]); this.shake(0.6); this.hurtV = 1; this.figs.get(m.hero)?.act('stagger'); break;
      case 'stab': case 'jolt': this.shake(0.4); this.hurtV = 0.5; break;
      case 'chaos': this.warp = 0.35; this.flash(0.3, [1, 0.6, 0.4]); this.chill = 0.8; break;
      case 'glitch': case 'jam': this.warp = 0.25; this.hurtV = 0.4; this.shake(0.2); if (this.mirrors.drop) this.heating = 0.01; break;
      case 'vaporize': this.flash(1, [1, 0.6, 0.3]); this.shake(1); this.dying = 0.01; break;
      case 'reveal': this.flash(0.2, [0.8, 0.9, 1]); break;
      case 'launch': case 'beam': this.shake(0.4); this.flash(0.25, [1, 0.8, 0.6]); break;
      case 'pulse': case 'spiral': this.flash(0.5, [1, 0.8, 0.5]); this.shake(0.4); break;
      case 'cascade': case 'seal': this.flash(0.25, [0.6, 0.8, 1]); break;
      case 'orbit': case 'dissolve': case 'dawn': case 'dusk': this.flash(0.15, [0.8, 0.9, 1]); break;
      case 'alert': case 'alarm': this.hurtV = 0.6; break;
      case 'flood': this.chill = 0.8; break;
      case 'gasp': this.chill = 1; this.shake(0.3); break;
      case 'clang': if (this.mirrors.drop) { fx.wave(this.mirrors.drop.position, 0xc0d8ff, 4, 1, 1.5); fx.burst(this.mirrors.drop.position, { color: 0xffffff, n: 12, speed: 3, grav: 0 }); } break;
      case 'paper': if (L.burst) { fx.nova(L.burst, 0.5, 0xff9040); for (let i = 0; i < 40; i++) fx.emit(L.burst.x, L.burst.y, L.burst.z, { soft: true, color: 0xf0f0f0, vx: rnd(2.5), vy: rnd(1.5) + 1, vz: rnd(2.5), drag: 2, grav: 0.8, life: 2.5, s0: 0.04 }); } break;
      case 'fire': for (const e of L.emitters) if (e.tag === 'fire') fx.burst(e, { color: 0xff8030, n: 30, speed: 2, grav: -2, life: 1.2 }); break;
      case 'dig': fx.puff(ahead(1.5).setY(p.y + 0.3), { n: 10, size: 1, color: 0x5a4a3a }); break;
      case 'sophons': case 'sophon': this.flash(0.4, [0.8, 0.9, 1]); this.warp = 0.3; break;
      case 'meteor': this.flash(0.15, [0.7, 0.85, 1]); break;
      case 'salute': this.flash(0.1, [0.7, 0.85, 1]); break;
      case 'heartbeat': this.hurtV = 0.5; break;
    }
  }
  strike(e) {
    const fx = this.fx, q = at(e, 0.3);
    this.shake(0.6);
    fx.puff(q, { n: 12, size: 2, speed: 5, life: 1.6, a: 0.5 });
    fx.burst(q, { color: e.kind === 'pit' ? 0x80c0ff : 0xffa040, n: 30, speed: 8, grav: 9, size: 0.08, life: 0.8 });
    const o = this.objs.haz; this.objs.haz = null;
    if (o) { if (e.kind === 'robot') this.left.push({ o, t: 1.5 }); else { o.position.set(e.x, e.y + 0.5, e.z); o.rotation.set(0.1, 1, 0.3); if (e.kind === 'car') fx.emitter('smoke', e.x, e.y + 1, e.z, 1); } }
    if (e.kind === 'pit') { const h = own(new THREE.CircleGeometry(2.2, 32).rotateX(-Math.PI / 2), basic(0x020203, 1, { polygonOffset: true, polygonOffsetFactor: -4 }), this.root); h.position.set(e.x, e.y + 0.05, e.z); const rim = own(new THREE.RingGeometry(2.1, 2.4, 32).rotateX(-Math.PI / 2), additive(0xff4020, 2), this.root); rim.position.set(e.x, e.y + 0.07, e.z); }
  }
  smite(e) {
    const fx = this.fx, q = at(e, 1);
    this.beams.flash(V3(e.x + 30, e.y + 80, e.z - 60), q, 0.6, 0xc0d8ff, 8, 1.2); this.beams.flash(V3(e.x + 30, e.y + 80, e.z - 60), q, 2.5, 0x6080ff, 2, 1);
    fx.glowAt(q, 0xc0d8ff, 8, 0.6, 5); fx.wave(q, 0xc0d8ff, 10, 0.8, 2); fx.burst(q, { color: 0xc0d8ff, n: 50, speed: 8, grav: 0, size: 0.1, life: 1.2 });
    this.R.flashLight(q, 0xa0c0ff, 300, 40, 1.2); this.flash(0.35, [0.8, 0.9, 1]); this.shake(0.5);
    if (e.me) this.dip = 1; else if (!this.g.m.camp) this.sc.show('camp', false);
  }

  // ------------------------------------------------------------------ per frame
  get line() { return this.g.choice?.l || this.g.line; }
  actorFor(l) { const id = l && SPEAKER[l.w]; if (!id) return null; for (const a of this.figs.keys()) if (a.id === id && !a.hidden) return a; return null; }
  get talking() { const g = this.g; return g.mode === 'talk' || (g.mode === 'walk' && g.blocked && !this.cine); }
  place(dt) {
    const g = this.g, m = g.m, p = m.p, L = this.L, t = this.time;
    const line = this.line, spk = line && !onRadio(g.beat, line) ? this.actorFor(line) : null;
    if (spk && spk !== m.hero) this.lastOther = spk;
    U.uPulse.value = this.R.pulse = m.kind === 'pulse' ? Math.pow(1 - Math.abs(m.beat - Math.round(m.beat)) * 2, 4) : Math.pow(Math.max(0, Math.sin(t * 3)), 4);
    const talking = this.talking;

    this.placeCast(dt, line, spk, talking);
    placeCrowd(this, dt, t);
    this.placeMarks(dt);
    if (this.space) this.space.update(dt, t);
    for (const f of this.ticks) f(dt, t);
    AREA.call('update', this, dt, t);
    if (g.mode === 'drive') this.driveUpdate(dt, t);
    if (g.mode === 'crawl') this.crawlUpdate(dt, t);
    if (g.mode === 'forest') this.forestUpdate(dt, t);
    this.placePeers(dt);

    // the droplet waking
    if (this.heating && this.mirrors.drop?.userData.u.uHeat) {
      this.heating = Math.min(1, this.heating + dt * 0.12); const d = this.mirrors.drop; d.userData.u.uHeat.value = this.heating;
      const c = HALO.copy(HALO_C[0]).lerp(HALO_C[1], smooth((this.heating - 0.2) / 0.4)).lerp(HALO_C[2], smooth((this.heating - 0.6) / 0.4)), q = V3(-Math.sin(d.rotation.y) * 1.6, 0, -Math.cos(d.rotation.y) * 1.6).add(d.position);
      this.glows.add(q.x, q.y, q.z, 1.2 + this.heating * 2, c, 1.5); this.glows.add(q.x, q.y, q.z, 0.8 + this.heating * 1.6 + Math.sin(t * 6) * 0.1, c, 2.5, 1);
      if (dt && Math.random() < dt * 10) this.R.flashLight(q, c, 12, 15, 0.2);
    }
    if (this.dying) { this.dying += dt; this.warm = 1; this.dark = smooth((this.dying - 1.5) / 2); if (this.heating) this.heating = 1; }
    if (this.dim) this.R.sun.intensity = damp(this.R.sun.intensity, this.R.sunBase * this.dim, 1, dt || 10);
    if (this.embers && m.cast[0]) for (const a of [m.hero, m.cast[0]]) this.glows.add(a.x + Math.sin(a.yaw) * 0.3, a.y + 1.3, a.z + Math.cos(a.yaw) * 0.3, 0.06, 0xff5020, 4 + Math.sin(t * 2 + a.x));
    if (L.voice && this.mirrors.voice?.parent.visible && line && /Trisolaris|Listener/.test(line.w || '')) this.glows.add(L.voice.x, L.voice.y, L.voice.z, 0.9 + Math.sin(t * 8) * 0.1, 0x90c0ff, 0.8);
    if (this.torch.visible && this.torch.intensity) { const h = m.hero || p; this.torch.position.set(h.x, h.y + 1.8, h.z); this.torch.target.position.set(h.x + Math.sin(h.yaw) * 8, h.y, h.z + Math.cos(h.yaw) * 8); }
    // lightning in storms
    if (this.sc.env.storm && dt > 0 && (this.bolt -= dt) < 0) { this.bolt = 5 + Math.random() * 8; this.R.sky.u.uFlash.value = 1.5; this.flash(0.15, [0.7, 0.8, 1]); this.onSound?.('thunder'); if (!L.indoor) { const x = p.x + rnd(300), z = p.z - 400; this.fx.bolt(V3(x, 300, z), V3(x + rnd(50), 0, z), 0xa0b0ff, 1.5, 0.3); } }
    this.R.sky.u.uFlash.value = Math.max(0, this.R.sky.u.uFlash.value - dt * 4);
    this.focus.set(p.x, p.y, p.z);
    if (g.mode === 'rig' && !m.hero) this.focus.copy(this.camAt);
  }

  placeMarks(dt) {
    const g = this.g, m = g.m, L = this.L, t = this.time, live = !this.noMarks && (g.phase === 'play' || g.roam) && !g.blocked;
    if (g.mode === 'walk' || g.mode === 'forest') {
      for (const q of g.tasks) {
        if (!live || !g.open(q) || q.a.hazard) continue;
        const c = q.opt ? BLUE : GOLD, y = L.ground(q.x, q.z);
        if (!L.blocked(q.x, q.z, 0)) this.fx.decal('m' + q.i, q.x, y, q.z, L.indoor ? 0.5 : 1.1, 0, c, 2).material.uniforms.uA.value = 0.7;
        if (Math.random() < dt * 8) this.fx.emit(q.x + rnd(0.25), q.y + rnd(0.3), q.z + rnd(0.25), { color: c, i: 3, s0: 0.035, s1: 0, vy: 0.4, life: 1 });
      }
      const H = m.haz;
      if (H && H.t >= 0) {
        const u = H.t / H.dur, y = L.ground(H.x, H.z);
        this.fx.decal('haz', H.x, y, H.z, H.r, u, 0xff3020, 0);
        if (HAZARD[H.kind]) {
          const o = this.objs.haz ||= craft(this, ...HAZARD[H.kind]);
          if (H.kind === 'robot') { o.position.set(lerp(H.x + 8, H.x, u * u), y, H.z - 2 * (1 - u)); o.rotation.y = -Math.PI / 2 + 0.25; }
          else { o.position.set(H.x, y + 0.5 + (1 - u * u) * 25, H.z); o.rotation.set(t * 2, t, t * 1.5); }
        }
      }
      this.left = this.left.filter(l => { l.t -= dt; if (l.t <= 0) l.o.removeFromParent(); return l.t > 0; });
    } else if (g.mode === 'eva' && live) {
      for (const q of g.tasks) if (g.open(q) && !q.who && !q.a.aim) this.glows.add(q.x, q.y, q.z, L.space ? 2 : 0.5, q.opt ? BLUE : GOLD, 0.8 + 0.3 * Math.sin(t * 3));
    }
    // stars worth looking at
    for (const k in L.marks) {
      const a = L.marks[k]; if (!a.star) continue;
      const q = g.task(k) || a, d = Math.hypot(q.x - m.p.x, q.y - m.p.y, q.z - m.p.z), s = d * 0.012 * (a.big || 1);
      const n = a.triple ? 3 : a.twin ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const o = n > 1 ? (i - (n - 1) / 2) * s * 1.6 : 0, ang = Math.atan2(q.x - m.p.x, q.z - m.p.z), x = q.x + Math.cos(ang) * o, z = q.z - Math.sin(ang) * o, y = q.y + (n === 3 && i === 1 ? s : 0);
        this.glows.add(x, y, z, s * 2.5, a.star, 2.5); this.glows.add(x, y, z, s * 0.6, 0xffffff, 5);
        this.beams.add(x - Math.cos(ang) * s * 3, y, z + Math.sin(ang) * s * 3, x + Math.cos(ang) * s * 3, y, z - Math.sin(ang) * s * 3, s * 0.12, a.star, 2, 0.6);
      }
      if (a.ring) { this.glows.add(q.x, q.y, q.z, s * 2.2, a.star, q.done ? 1.5 : 0.6, 1); const w = t * 0.8; this.glows.add(q.x + Math.cos(w) * s * 1.7, q.y + Math.sin(w) * s * 1.7, q.z, s * 0.5, 0x80c0ff, 3); }
      if (a.move && q === g.next) { const M = a.move[0]; this.beams.add(M[0], M[1], M[2], q.x, q.y, q.z, s * 0.4, a.star, 2, 0.7); }
    }
  }

  placePeers(dt) {
    const g = this.g, m = g.m, live = new Set();
    const kind = { walk: 'p', forest: 'p', eva: 'p', drive: 'c', fly: 'c', crawl: 'a' }[g.mode];
    if (kind) for (const pr of this.peers) {
      live.add(pr.id);
      let f = this.peerFigs.get(pr.id);
      if (!f) {
        f = { root: new THREE.Group(), h: 2.3 }; this.peerFigs.set(pr.id, f); this.root.add(f.root);
        const n = hashStr(String(pr.id));
        if (kind === 'p') {
          const body = g.mode === 'eva' ? 'eva' : 'crew';
          loadBody(body).then(def => { if (this.peerFigs.get(pr.id) !== f) return; f.fig = new Figure(def, { colors: colorsFor(n), aura: 0x60e0d0 }); f.fig.aura = 0.3; seat(f.fig, this.R); f.root.add(f.fig.root); }).catch(() => {});
        } else if (kind === 'c') { const name = g.mode === 'fly' ? m.F.craft : m.V.m; f.o = instance(this.K[name], { shadow: false }); f.o.scale.setScalar(g.mode === 'fly' ? m.F.s : 1); f.root.add(f.o); f.h = g.mode === 'fly' ? this.space.len * 0.6 : m.V.sail ? 10 : 3; }
        else { f.root.add(instance(this.K.ant)); f.root.scale.setScalar(2); f.root.rotation.x = -Math.PI / 2; }
      }
      const y = g.mode === 'walk' || g.mode === 'forest' ? this.L.ground(pr.x, pr.z) : g.mode === 'eva' ? pr.y - 1.2 : pr.y;
      f.root.position.set(pr.x, y, pr.z + (kind === 'a' ? 0.05 : 0));
      if (kind !== 'a') f.root.rotation.y = pr.yaw + Math.PI;
      f.root.visible = !this.talking && Math.hypot(pr.x - this.camPos.x, y - this.camPos.y, pr.z - this.camPos.z) > 1;
      if (f.fig && f.root.visible) f.fig.update(dt, { speed: g.mode === 'eva' ? 0 : pr.speed, pose: g.mode === 'eva' ? 'float' : 'idle' });
      if (g.mode === 'fly') { f.root.updateMatrixWorld(); engines(this, f.o, 0.7, 0x60e0d0, this.space.eng); this.glows.add(pr.x, y, pr.z, this.space.len, 0x60e0d0, 0.6); }
    }
    for (const [id, f] of this.peerFigs) if (!live.has(id)) { f.fig?.dispose(); f.root.removeFromParent(); this.peerFigs.delete(id); }
  }

  // ------------------------------------------------------------------ camera
  orbit(dt) {
    const O = this.orb, i = this.lookIn;
    if (i && (i[0] || i[1])) { O.yaw = clamp(O.yaw - i[0], -2.8, 2.8); O.pitch = clamp(O.pitch + i[1], -0.6, 0.6); O.t = 0; }
    else { O.t += dt; if (O.t > 2) { O.yaw = damp(O.yaw, 0, 2, dt); O.pitch = damp(O.pitch, 0, 2, dt); } }
    this.lookIn = null; return O;
  }
  // The ground point under a screen position.
  pick(sx, sy) {
    const c = this.R.cam.position, v = V3(sx / this.w * 2 - 1, -(sy / this.h) * 2 + 1, 0.5).unproject(this.R.cam).sub(c).normalize();
    if (v.y > -0.01) return null; const d = -c.y / v.y; return { x: c.x + v.x * d, z: c.z + v.z * d };
  }
  clampCam(from, to) {
    const L = this.L;
    if (L.float) {
      if (L.eva?.box) { const b = L.eva.box; to.set(clamp(to.x, -b[0], b[0]), clamp(to.y, -b[1], b[1]), clamp(to.z, -b[2], b[2])); }
      else if (L.shellR && to.length() > L.shellR - 1) to.setLength(L.shellR - 1);
      return to;
    }
    if (L.ceil) to.y = Math.min(to.y, L.ceil - 0.3);
    const d = from.distanceTo(to), n = Math.ceil(d / 0.2), q = V3();
    for (let i = 1; i <= n; i++) { q.lerpVectors(from, to, i / n); if (L.camBlocked(q.x, q.z)) { to.lerpVectors(from, to, Math.max(0.1, (i - 1.5) / n)); break; } }
    const gy = Math.max(L.ground(to.x, to.z), L.water ? L.water.y : -1e9) + 0.3; if (to.y < gy) to.y = gy;
    return to;
  }
  camera(dt) {
    const g = this.g, m = g.m, p = m.p, cam = this.R.cam, L = this.L, t = this.time, tall = this.w < this.h, W = tall ? 1.25 : 1;
    let pos, look, fov = 55 * W, k = 1000, dof = 0, roll = 0;
    const sp = !this.cine && this.space?.camera(dt, tall);
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (sp) { ({ pos, look, fov } = sp); roll = sp.roll || 0; dof = sp.dof || 0; if (sp.focus) this.dofAt = sp.focus; }
    else if (this.talking && this.figs.size) {
      const s = this.talkCam(dt, tall); ({ pos, look, fov } = s); k = s.k || 6; dof = s.dof || 0; roll = s.roll || 0; this.dofAt = s.focus;
    } else if (g.mode === 'walk' || g.mode === 'forest') {
      if (this.shot) { this.shot = null; this.snap = true; }
      const h = m.hero, dist = L.camDist * (tall ? 1.25 : 1) * (g.mode === 'forest' ? 1.1 : 1), d = V3(...fwd(p.yaw, p.pitch));
      const sh = tall ? 0.2 : 0.45, tgt = V3(p.x + Math.cos(p.yaw) * sh, p.y + h.h * 0.9, p.z - Math.sin(p.yaw) * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 18, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 18, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      // looking up brings the camera in low behind the shoulder
      const back = d.clone(); back.y = Math.min(back.y, 0.25); back.normalize();
      pos = this.pivot.clone().addScaledVector(back, -dist * (p.pitch > 0 ? 1 - p.pitch * 0.6 : 1)); pos.y += 0.25;
      this.clampCam(V3(p.x, this.pivot.y, p.z), pos);
      look = this.pivot.clone().addScaledVector(d, 6); look.y += 0.1;
      if (FEEL.fovKick && p.speed > 5.5) fov += T.fovRunDeg * this.opts.motion;
      const f = this.figs.get(h); if (f && pos.distanceTo(this.pivot) < 0.8) f.root.visible = false;
      dof = 0.12; this.dofAt = pos.distanceTo(this.pivot) + 1;
    } else if (g.mode === 'eva' || g.mode === 'scan') {
      pos = at(p); look = pos.clone().add(V3(...fwd(p.yaw, p.pitch)));
      fov = (g.mode === 'scan' ? m.fov : 65) * W;
      if (g.mode === 'eva' && !L.space) { pos.y += Math.sin(t * 0.8) * 0.03 * this.opts.motion; roll = Math.sin(t * 0.5) * 0.01 * this.opts.motion; }
      if (g.mode === 'scan' && m.subject?.who) { dof = 0.4; this.dofAt = pos.distanceTo(at(m.subject)); }
    } else if (g.mode === 'drive') {
      const o = this.orbit(dt), sail = m.V.sail;
      this.cyaw = this.snap ? p.yaw : dampA(this.cyaw, p.yaw, 4, dt);
      const d = (sail ? 16 : 8.5) * (tall ? 1.3 : 1), f = V3(...fwd(this.cyaw + o.yaw, 0));
      pos = at(p, (sail ? 5 : 3.2) - o.pitch * 5).addScaledVector(f, -d); pos.y = Math.max(pos.y, (sail ? 0 : m.C.height(pos.x, pos.z)) + 1);
      look = at(p, sail ? 3.5 : 1.5).addScaledVector(f, 8);
      fov = (60 + (m.boosting && m.v > 20 ? 8 * this.opts.motion : 0)) * W;
      if (m.rough) this.trauma = Math.max(this.trauma, 0.2);
    } else if (g.mode === 'crawl') {
      const d = tall ? 15 : 10; pos = V3(p.x * 0.9 + 3, Math.max(1.5, p.y - 2.5), d); look = V3(p.x, p.y + 1.2, 0); k = 4; fov = 55 * W; dof = 0.4; this.dofAt = pos.distanceTo(V3(p.x, p.y, 0));
    } else { // instruments
      const c = L.cams.rig;
      if (c) { const f = tall && c.tall ? c.tall : c; pos = V3(...f.pos); look = V3(...f.at); fov = f.fov * (tall ? 1.3 : 1); }
      else {
        if (!this.gshot) {
          const h = m.hero, o = m.cast[0];
          if (h && o) { // over the shoulder toward the one across from us
            const a = this.eyeOf(h), b = this.eyeOf(o), d = b.clone().sub(a).setY(0).normalize(), side = V3(-d.z, 0, d.x);
            let best = null;
            for (const s of [1, -1]) { const want = a.clone().addScaledVector(d, -1.3).addScaledVector(side, s * 1.1).add(V3(0, 0.25, 0)), q = this.clampCam(a, want.clone()); if (!best || q.distanceTo(want) < best.e) best = { q, e: q.distanceTo(want) }; }
            this.gshot = { pos: best.q, look: b.clone().lerp(a, 0.2).add(V3(0, -0.2, 0)) };
          } else this.gshot = this.wide(2);
        }
        pos = this.gshot.pos.clone(); look = this.gshot.look.clone(); fov = 48 * W;
      }
      const span = pos.distanceTo(look);
      if (this.follow) { look.lerp(this.follow, 0.8); }
      if (this.space?.drop && g.o.look === 'claw') look.z += this.space.drop.position.z * 0.7;
      pos.x += Math.sin(t * 0.1) * span * 0.04 * this.opts.motion; pos.y += Math.sin(t * 0.13) * span * 0.01 * this.opts.motion;
      k = 3;
      if (!L.space && span < 30) { dof = 0.3; this.dofAt = !c && m.cast[0] ? pos.distanceTo(this.eyeOf(m.cast[0])) : m.hero ? pos.distanceTo(this.eyeOf(m.hero)) : span; }
    }
    const snap = this.snap;
    this.cutNow = snap; if (snap) { this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = g.mode === 'scan' ? fov : damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    const near = L.space ? (g.mode === 'eva' || g.o.look === 'claw' || g.mode === 'title' ? 0.3 : 2) : g.mode === 'drive' ? 0.3 : 0.1, far = L.space ? 16000 : 9000;
    if (Math.abs(cam.fov - this.fov) > 0.01 || cam.near !== near || cam.far !== far) { cam.fov = this.fov; cam.near = near; cam.far = far; cam.updateProjectionMatrix(); }
    // swing the subject clear of docked panels
    const sh = this.cine || !this.shift ? [0, 0] : this.shift, S = this.shifted;
    for (let i = 0; i < 2; i++) S[i] = snap ? sh[i] : damp(S[i], sh[i], 4, dt);
    if (Math.abs(S[0]) + Math.abs(S[1]) > 1e-3) { const tn = Math.tan(this.fov * Math.PI / 360); cam.rotateY(Math.atan(S[0] * tn * cam.aspect)); cam.rotateX(-Math.atan(S[1] * tn)); }
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * dt);
    const s = this.trauma * this.trauma * this.opts.shake, n = t * 25;
    cam.rotateZ(roll + noise1(n, 1) * T.shakeRad * 2 * s); if (s > 0.001) { cam.rotateX(noise1(n, 2) * T.shakeRad * s); cam.rotateY(noise1(n, 3) * T.shakeRad * s); }
    cam.updateMatrixWorld();
    this.dof = snap ? dof : damp(this.dof, dof, 6, dt);
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    const m = g.m, R = this.R, G = R.post.grade, fl = this.opts.flash, mo = this.opts.motion;
    this.place(dt); this.camera(dt);
    AREA.call('frame', this, dt);
    U.uPlayer.value.set(m.p.x, m.p.y, m.p.z);
    this.sc.update(dt, this.time); this.fx.update(dt); this.beams.update(dt); this.glows.update();
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.fl = Math.max(0, this.fl - dt * 1.8); this.chill = Math.max(0, this.chill - dt * 0.3); this.dip = Math.max(0, this.dip - dt * 1.6); this.warp = Math.max(0, this.warp - dt * 1.2);
    let edge = this.hurtV * 0.7, blur = 0, frost = this.chill * 0.6, warm = this.warm;
    if (m.hp !== undefined && m.hp < 0.35 && g.phase === 'play') edge = Math.max(edge, 0.25);
    if (g.mode === 'fly' && m.boosting) blur = 0.04;
    if (g.mode === 'drive' && m.boosting && m.v > 25) blur = 0.025;
    if (g.mode === 'forest') edge = Math.max(edge, m.seen * 0.6);
    if (g.o.look === 'insight' || g.o.look === 'ice') frost = Math.max(frost, 0.5);
    if (g.o.look === 'cradle' && g.phase === 'play') edge = Math.max(edge, 0.15);
    if (this.heating) warm = this.heating * 0.8;
    if (m.glare) this.fl = Math.max(this.fl, m.glare * 0.12);
    const z = v => (v < 0.005 ? 0 : v);
    G.uShift.value.set(z(frost), z(this.warp * Math.max(0.15, mo)), this.sc.env.flat || 0, z(warm));
    G.uFx.value.set(blur * mo, edge * fl, this.fl * fl * 0.6, clamp(Math.max(this.fade, this.dip, this.dark * 0.75), 0, 1));
    G.uDof.value.set(this.dofAt, this.dof * this.opts.dof);
    // shadows gather on whatever the camera is looking at
    let at = this.focus;
    if (!this.L.space && (this.cine || this.talking || g.mode === 'rig')) { const d = Math.min(this.camPos.distanceTo(this.camAt), this.dof > 0.15 ? this.dofAt : 12); at = P3.subVectors(this.camAt, this.camPos).setLength(Math.max(0.5, d)).add(this.camPos); if (this.cine && this.camAt.distanceTo(this.focus) <= 15 && R.q.cascades < 2) at = this.focus; }
    this.castLight.update(this, dt); R.noMirror = [this.beams.mesh, this.glows.mesh];
    if (R.post.hist) {
      if (this.cutNow) R.post.cut();
      const M = this.movers, p = m.p; M.begin();
      if (g.mode === 'drive') { M.add(p, p.x, p.y + (m.V.sail ? 5 : 1.6), p.z, m.V.sail ? 4 : 2.5, m.V.sail ? 3 : 0); for (const e of m.escort) M.add(e, e.x, e.y + 1.3, e.z, 2.6); }
      else if (this.space?.ship) { const s = this.space.ship.position; M.add(p, s.x, s.y, s.z, (this.space.len || 10) * 0.6); }
      else for (const [a, f] of this.figs) if (f.root.visible) M.add(a, a.x, f.root.position.y + f.height * 0.55, a.z, f.height * 0.27, f.height * 0.25);
      R.post.movers = M.list;
    }
    R.render(dt, at);
  }

  // Screen position of a scene point: [x, y, visible].
  project(x, y, z) {
    const cam = this.R.cam, behind = this.behind(x, y, z), v = P2.set(x, y, z).project(cam);
    let sx = v.x, sy = v.y; if (behind) { sx = -sx; sy = -sy; }
    return [(sx * 0.5 + 0.5) * this.w, (0.5 - sy * 0.5) * this.h, !behind && Math.abs(sx) < 1 && Math.abs(sy) < 1];
  }
  behind(x, y, z) { return P1.set(x, y, z).applyMatrix4(this.R.cam.matrixWorldInverse).z > 0; }
  peerAt(g, pr) { const f = this.peerFigs.get(pr.id); if (!f?.root.visible) return null; const p = f.root.position; return [p.x, p.y + f.h, p.z]; }
}
Object.assign(View.prototype, STAGE, ...Object.values(AREA.MODES));
const P1 = V3(), P2 = V3(), P3 = V3();
// blue, through gold, to red
const HALO = new THREE.Color(), HALO_C = [new THREE.Color(0.2, 0.4, 1), new THREE.Color(1, 0.65, 0.15), new THREE.Color(1, 0.18, 0.04)];
