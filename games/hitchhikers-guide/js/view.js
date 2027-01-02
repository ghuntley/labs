// Draws a Game: scenery, cast, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer, QUALITY, LEVELS } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery, beamMaterial, haloMaterial } from './gfx/scenery.js';
import { makeLight, makeGlint, makeWormhole, makeWarn, makeWave, makeStrike, makeGate, setAlpha } from './gfx/spells.js';
import { model, instance } from './gfx/kit.js';
import { loadBody, loadClips, Figure } from './gfx/actors.js';
import { U } from './gfx/materials.js';
import { lookOf, FACE, bodyOf } from './cast.js';
import { lookFor } from './looks.js';
import { modelsIn } from './sim.js';
import { T } from './tuning.js';
import { peerColor } from './net.js';
import { clamp, lerp, damp, turn, wrap, dist2, rng, smooth } from './util.js';

export { QUALITY, LEVELS };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (o, dy = 0) => V3(o.x, o.y + dy, o.z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const GOLD = 0xffc860, BLUE = 0x80c0ff, GREEN = 0x80ff90;
const PANEL = new Set(['quiz', 'fold', 'mix', 'align']);
const PICK = { key: ['key', 1.3, 0xffc860], doughnut: ['doughnut', 1.3, 0xff90c0], biro: ['biro', 1.6, 0x80c0ff], plate: ['dish', 1.3, 0xffd890], cell: ['cell', 1.4, 0x60ffb0] };
const HAZ = { guard: 0xff4040, fish: 0xff6040, wormhole: 0xa060ff, mouse: 0xff4060, bolt: 0xff5020 };
// What the player rides on each course.
const CRAFT = {
  boat: { m: 'boat', s: 1.6, dy: -1.9, crew: [['zaphod', 'seat']], cam: 15, up: 5, wake: true, jet: 0x60c0ff },
  aircar: { m: 'aircar', s: 1.5, dy: -0.8, crew: [['arthur', 'seatL'], ['slarti', 'seatR']], cam: 15, up: 5, jet: 0x80c0ff },
  scooter: { m: 'scooter', s: 2, dy: -0.5, crew: [['zaphod', 'seat']], cam: 14, up: 4.5, jet: 0x60ff90 },
  ship: { m: 'heart', s: 0.55, dy: -3, cam: 32, up: 14, jet: 0xffc860 },
  fleet: { m: 'warship1', s: 1, dy: -1, cam: 24, up: 8, jet: 0xff5080, wing: 8 },
  whale: { body: 'whale', s: 1.5, dy: -4, cam: 28, up: 9, side: 14, yaw: 0.75, rate: 0.35, amp: 0.1 },
  dolphin: { body: 'dolphin', s: 3, dy: -1.2, cam: 11, up: 4, rate: 1.3, amp: 0.16, leap: true, pod: 3 },
};
const ROCK = { sea: ['seastack', 0.13, -2.5], orbit: ['missile', 0.45], raid: ['asteroid', 0.2], war: ['debris', 0.24], tunnel: ['debris', 0.22] };
// How the player carries themself in each challenge.
const POSE = { thumb: 'thumb', monkeys: 'push', drive: 'pull', panic: 'brace', normal: 'tend', pints: 'drink', verse: 'cover', count: 'tend' };
const WARP = { beam: 0x80ffc0, improb: 0xff80e0, hyper: 0x8080ff, tape: 0xffd8a0 };

const IN_GAME = new Set(['gameStart', 'note', 'beat', 'pick', 'won', 'gate', 'strike']);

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
    this.orbGeo = new THREE.IcosahedronGeometry(1, 2); this.haloGeo = new THREE.SphereGeometry(1, 16, 12);
  }
  resize(w, h, dpr) { this.R.resize(w, h, dpr); this.w = w; this.h = h; }
  setQuality(l) { this.R.setQuality(l); this.fx.k = this.R.q.fx; if (this.sc.env && this.sc.root) { const G = this.R.post.grade; this.sc.base.fog.copy(G.uFog.value); this.sc.base.hemi = this.R.hemi.intensity; } }

  // ------------------------------------------------------------------ loading
  crewOf(g) {
    const C = CRAFT[g.o.ride]; if (!C?.crew) return [];
    return g.scene.look === 'escape' && g.o.ride === 'aircar' ? [['arthur', 'seatL'], ['ford', 'seatR']] : C.crew;
  }
  async preload(g) {
    const bodies = new Set([...modelsIn(g.scene), ...g.L.crowd.map(c => c.model)]), kit = new Set(['towel']);
    const C = CRAFT[g.o.ride];
    if (C) { if (C.m) kit.add(C.m); if (C.body) bodies.add(C.body); for (const [b] of this.crewOf(g)) bodies.add(b); if (C.wing) kit.add('warship2'); if (C.body === 'whale') kit.add('petunias'); }
    for (const e of g.L.extras) if (e.k === 'beast') bodies.add(e.model);
    if (Object.values(g.L.marks).some(m => m.ride)) kit.add('transport');
    for (const st of g.scene.steps) {
      if (st.k !== 'game') continue; const c = st.cfg;
      if (c.pick && PICK[c.pick]) kit.add(PICK[c.pick][0]);
      if (c.haz === 'guard') kit.add('drone'); if (c.haz === 'fish') kit.add('fish'); if (c.haz === 'mouse') { kit.add('transport'); bodies.add('mouse'); }
      if (c.rocks) kit.add((ROCK[c.course] || ROCK.raid)[0]);
      if (c.course === 'ocean') kit.add('hoop');
    }
    await Promise.all([loadClips(), ...[...bodies].map(async b => { this.B[b] = await loadBody(b); }), ...[...kit].map(async k => { this.K[k] = await model(k); })]);
  }
  async load(g) {
    const gen = ++this.gen, alive = () => gen === this.gen;
    const pre = this.preload(g); pre.catch(() => {});
    this.clear();
    const out = g.L.extras.find(e => e.k === 'outside' && e.cam === g.st.cam);
    if (!await this.sc.build(g.L, out ? lookFor(out.look, 'default') : lookFor(g.scene.set, g.st.look), g.st.look, alive)) return false;
    await pre;
    if (!alive()) return false;
    this.out = !!out;
    this.setup(g);
    return true;
  }
  clear() {
    for (const f of this.figs.values()) f.dispose();
    for (const e of this.crowd) e.f.dispose();
    this.figs.clear(); this.crowd = []; this.peerFigs.clear(); this.objs.clear();
    if (this.root) { this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); }); this.R.scene.remove(this.root); this.root = null; }
    this.g = null; this.craft = null;
  }
  own(geo, mat, parent = this.root) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; }
  glow(color, i = 4, o = {}) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), ...o }); }
  orb(color, r, i = 3, parent = this.root) { const m = new THREE.Mesh(this.orbGeo, this.glow(color, i)); m.userData.ownMat = true; m.scale.setScalar(r); parent.add(m); return m; }
  halo(color, r, a = 0.8, parent = this.root) { const m = new THREE.Mesh(this.haloGeo, haloMaterial(color, a)); m.userData.ownMat = true; m.scale.setScalar(r); m.renderOrder = 12; parent.add(m); return m; }
  figure(id, modelName, extra = {}, parent = this.root) {
    const d = this.B[modelName]; if (!d) return null;
    const o = { ...lookOf(id, modelName) }; for (const k in extra) if (extra[k] !== undefined) o[k] = extra[k];
    const f = new Figure(d, o); f.id = id; f.model = modelName; f.dis = 0; parent.add(f.root); return f;
  }
  prop(name, s = 1, parent = this.root) { const o = instance(this.K[name]); o.scale.setScalar(s); parent.add(o); return o; }

  setup(g) {
    this.g = g; const L = g.L, r = rng(L.seed + 7);
    this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.time = 0; this.trauma = this.hurtV = this.flashV = 0; this.snap = true; this.shot = null;
    this.warp = 0; this.warpT = -1; this.warpKind = ''; this.fadeT = -1; this.darkV = g.st.dark; this.stillV = g.st.frozen ? 0.35 : 0; this.oddV = 0; this.wobble = 0; this.warmV = 0; this.gasV = g.st.gas ? 1 : 0; this.dip = 0; this.rise = g.st.tags.sunrise ? 1 : 0;
    this.shiftX = this.shiftY = 0; this.yaw = g.p.yaw; this.pitch = 0.2; this.lookT = 9; this.fov = T.fovDeg; this.gshot = null; this.glance = null; this.blobGeo = null; this.side = r() < 0.5 ? 1 : -1;
    this.k = L.small ? 0.2 : 1; // the camera works at the scale of whoever leads the scene
    this.R.cam.near = L.small ? 0.03 : L.flight ? 0.5 : 0.1; this.R.cam.updateProjectionMatrix();
    this.R.post.grade.uEdge.value.setRGB(0.5, 0.03, 0.05);
    this.sc.fresh = true;
    for (const [t, on] of Object.entries(g.st.tags)) this.sc.show(t, on, true);
    if (g.o.ride) this.setupRide(g);
    else if (!g.o.vision) for (const a of g.actors) this.figFor(a);
    this.wisp = null; if (g.o.vision && L.flight) { this.wisp = makeLight(0xffe0a0, 0.4, 3, false); this.root.add(this.wisp); }

    const budget = Math.min(1, Math.max(0.2, this.R.q.density));
    L.crowd.forEach((c, i) => {
      if (!c.keep && (i * 0.618) % 1 >= budget) return;
      const f = this.figure('x' + i, c.model, { scale: c.scale, tint: c.tint, seed: r() * 10, shadow: this.R.q.density > 0.7 });
      if (f) this.crowd.push({ ...c, f, x0: c.x, z0: c.z, speed: 0, acc: 0, ph: r() * 6, i });
    });
    for (const e of this.sc.beasts) { const f = this.figure('beast', e.model, { scale: e.s, shadow: false }); if (f) this.crowd.push({ ...e, f, beast: true, acc: 0 }); }
    // a soft contact shadow under each figure
    this.blobMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 vP; void main(){vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vP; void main(){ gl_FragColor=vec4(0.,0.,0.,(1.-smoothstep(.1,1.,length(vP)))*.45); }' });
    this.blobGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const keep = new THREE.Object3D(); keep.geometry = this.blobGeo; keep.material = this.blobMat; keep.userData.own = keep.userData.ownMat = true; this.root.add(keep);
    this.place(0); this.camera(0);
    for (let i = 0; i < 10; i++) { this.fx.update(0.15); this.sc.update(0.15, this.time); }
  }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (f && f.model !== a.model && !a.hidden) { // somebody has turned into something else
      f.dispose(); if (f.blob) this.root.remove(f.blob); this.figs.delete(a.id); f = null;
      f = this.figure(a.id, a.model); if (f) { this.figs.set(a.id, f); f.dis = 0.6; }
      return f;
    }
    if (!f && !a.hidden) {
      f = this.figure(a.id, a.model);
      if (f) { this.figs.set(a.id, f); if (a.mark?.ride && this.K.transport) { f.ride = this.prop('transport', 1.5, f.root); f.ride.position.y = -0.01; } }
    }
    return f;
  }
  // Another hitchhiker, seen as a drifting towel in a halo of their colour.
  makeWisp(color, r) {
    const o = new THREE.Group(); this.root.add(o);
    const t = this.prop('towel', r * 3.2, o); t.rotation.x = 1.2; o.userData.t = t;
    this.halo(color, r * 2.2, 0.45, o); this.orb(color, r * 0.18, 3, o).position.y = r * 1.6;
    return o;
  }
  setupRide(g) {
    const C = CRAFT[g.o.ride], root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); this.root.add(root);
    const c = this.craft = { C, root, tilt, crew: [], wing: [] };
    if (C.m) {
      c.body = this.prop(C.m, C.s, tilt);
      const md = this.K[C.m]; c.tail = md.box.min.z * C.s; c.span = md.box.max.x * C.s;
      for (const [id, seat] of this.crewOf(g)) {
        const s = md.marks[seat], f = this.figure(id, id, {}, tilt); if (!f || !s) continue;
        f.root.scale.setScalar(C.s); f.root.position.set(s[0] * C.s, s[1] * C.s, s[2] * C.s); this.figs.set(id, f); c.crew.push(f);
      }
      if (C.jet) for (const s of [-1, 1]) { const h = this.halo(C.jet, c.span * 0.3, 0.8, tilt); h.position.set(s * c.span * 0.3, 0, c.tail); }
      for (let i = 0; i < (C.wing || 0); i++) { const w = this.prop(i % 2 ? 'warship2' : 'warship1', 0.8); const row = 1 + (i >> 1), s = i % 2 ? 1 : -1; w.userData.o = V3(s * row * 13, (row % 2) * 4 - 2, row * 9 - 30 + (i % 3) * 6); c.wing.push(w); }
    } else {
      c.mount = this.figure(C.body, C.body, { scale: C.s }, tilt); this.figs.set(C.body, c.mount);
      for (let i = 0; i < (C.pod || 0); i++) { const f = this.figure('pod' + i, C.body, { scale: C.s * 0.9 }); f.o3 = V3((i % 2 ? 1 : -1) * (8 + i * 4), 0, -10 - i * 9); c.wing.push(f); }
      if (C.body === 'whale') { c.pot = this.prop('petunias', 7); }
    }
  }

  // ------------------------------------------------------------------ events
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  flash(n, c = 0xffffff) { this.flashV = Math.max(this.flashV, n); this.R.post.grade.uFlashCol.value.set(c); }
  sparkle(p, color = GOLD, n = 30, r = 0.6) {
    const k = this.k;
    for (let i = 0; i < n * this.fx.k; i++) this.fx.emit(p.x + rnd(r * k), p.y + Math.random() * 1.9 * k, p.z + rnd(r * k), { color, i: 4, s0: 0.06 * k, s1: 0, vx: rnd(0.6 * k), vy: (0.3 + Math.random()) * k, vz: rnd(0.6 * k), life: 0.8 + Math.random() * 0.8, drag: 1 });
    this.fx.glowAt(V3(p.x, p.y + k, p.z), color, 1.6 * k, 0.5, 1.5);
  }
  async relight(look, env) {
    const g = this.g; this.dip = 1;
    await this.sc.setLook(env || lookFor(g.scene.set, look), look).catch(() => {});
  }
  burst(p, o) { const k = this.k; this.fx.burst(p, { ...o, speed: (o.speed ?? 6) * k, size: (o.size ?? 0.06) * k }); }

  handle(g, e) {
    if (this.g !== g) return;
    const fx = this.fx, p = g.p, G = g.game, k = this.k;
    if (!G && IN_GAME.has(e.type)) return;
    switch (e.type) {
      case 'show': { const f = this.figFor(e.a); if (f) { f.init = false; f.dis = 1; } break; }
      case 'hide': { const f = this.figs.get(e.a.id); if (f) f.leaving = true; break; }
      case 'cut': this.snap = true; this.shot = null; for (const f of this.figs.values()) f.init = false; break;
      case 'act': this.figs.get(e.a?.id)?.act(e.clip); break;
      case 'look': this.relight(e.n); break;
      case 'cam': this.snap = true; this.shot = null; break;
      case 'tag':
        this.sc.show(e.t, e.on);
        if (e.t === 'fleet' || e.t === 'dome') this.shake(0.5);
        if (e.t === 'gold' || e.t === 'awake' || e.t === 'fortytwo') this.flash(0.25, GOLD);
        if (e.t === 'whale' && g.L.cams.whale) this.glance = { cam: 'whale', t: 5 };
        if (e.t === 'missiles') this.glance = { cam: 'screen', t: 3.5 };
        if (this.glance) this.snap = true;
        break;
      case 'gift': this.sparkle(p, e.n === 'fish' ? 0xffe040 : e.n === 'guide' ? GREEN : GOLD, 50); fx.wave(at(p, 1), GOLD, 2.5, 0.8, 1.5); break;
      case 'guide': if (!g.o.vision && !this.craft) this.burst(at(p, 1.4 * k), { color: GREEN, n: 14, speed: 2, grav: 0 }); break;
      case 'warp': this.warpT = 0; this.warpKind = e.kind; this.shake(e.kind === 'tape' ? 0.1 : 0.4); this.flash(0.3, WARP[e.kind] || 0xffffff); if (!g.o.vision && !this.craft) for (const a of g.actors) if (!a.hidden) this.sparkle(a, WARP[e.kind] || GOLD, 40); break;
      case 'fade': this.fadeT = 0; break;
      case 'finale': this.sparkle(p, GOLD, 60, 3); break;
      case 'sfx':
        if (['slam', 'thud', 'clank', 'knock'].includes(e.n)) this.shake(0.25);
        else if (e.n === 'crash' || e.n === 'rumble' || e.n === 'flyby' || e.n === 'barrage') this.shake(0.6);
        else if (e.n === 'boom') { this.shake(0.7); this.flash(0.5, 0xffc080); }
        else if (e.n === 'zap') this.flash(0.25, 0x80c0ff);
        else if (e.n === 'pop') this.burst(at(g.byId.ford || p, 1), { color: 0xffffff, n: 30, speed: 4, grav: 0 });
        break;
      case 'fx': this.effect(g, e); break;
      case 'visited': fx.burst(at(e, 1), { color: e.sp.kind === 'see' ? BLUE : GOLD, n: 14, speed: 2, grav: -1.2, life: 0.8, size: 0.04 }); break;
      case 'talkEnd': this.glance = null; this.yaw = p.yaw; { const t = g.target; if (t) { const q = g.spotPos(t); if (dist2(q, p) > 2) this.yaw = Math.atan2(q.x - p.x, q.z - p.z); } } break;
      case 'gameStart': this.clearGame(); this.snap = true; if (G.kind === 'arena') { this.yaw = p.yaw; this.pitch = 0.5; } break;
      case 'gameEnd': this.clearGame(); this.snap = true; this.pitch = 0.2; this.yaw = p.yaw; break;
      case 'shove': this.shake(0.35); this.hurtV = 0.4; break;
      case 'note': {
        const c = G.off ? 0x80c0ff : GOLD; this.burst(at(p, 1.2), { color: c, n: e.perfect ? 12 : 6, speed: 1.8, grav: -1, life: 0.7, size: 0.04 });
        if (G.def.id === 'cricket') { this.figs.get(p.id)?.act(e.streak % 2 ? 'punch' : 'lunge'); const o = this.crowd[e.streak % Math.max(1, this.crowd.length)]; o?.f.act('hit'); }
        this.gulp = 1; break;
      }
      case 'beat': if (G.off && !e.lead) { this.hurtV = Math.max(this.hurtV, 0.25); if (g.L.core) fx.wave(V3(g.L.core.x, 2.2, g.L.core.z), 0xa0ff40, 3.6, 0.6, 1, 0.4); } break;
      case 'right': if (!g.o.vision) this.burst(at(p, 1.5 * k), { color: GOLD, n: 16, speed: 2.5, grav: 0 }); break;
      case 'wrong': this.hurtV = 0.4; break;
      case 'mix': if (g.L.glass && G?.theme === 'cocktail') this.burst(V3(g.L.glass[0], g.L.glass[1] + 0.3, g.L.glass[2]), { color: new THREE.Color().setHSL((e.n * 0.17) % 1, 0.9, 0.6), n: 16, speed: 1.2, grav: 2, life: 0.7, size: 0.03 });
        else if (!g.o.vision) this.burst(at(p, 1.3), { color: new THREE.Color().setHSL((e.n * 0.17) % 1, 0.9, 0.6), n: 12, speed: 2, grav: -1, life: 0.7 }); break;
      case 'gate': { const c = new THREE.Color(G.cfg.color || '#ffc860'); fx.wave(at(e.q), c, e.q.r, 0.16, 1, 0.45); fx.burst(at(e.q), { color: c, n: 24, speed: e.q.r * 2, size: 0.18, grav: 0, life: 0.6, i: 2.5 }); if (this.craft) this.craft.trick = 1; break; }
      case 'pick': { const c = (PICK[G.cfg.pick] || PICK.key)[2]; fx.burst(V3(e.k.x, p.y + 1, e.k.z), { color: c, n: 20, speed: 3, grav: -1.5, life: 0.8 }); fx.wave(V3(e.k.x, p.y + 1, e.k.z), c, 1.3, 0.35, 1.5, 0.6); break; }
      case 'hurt':
        this.hurtV = 0.9; this.shake(0.5);
        if (e.o) fx.explode(at(p), 1.5, G.name === 'sea' ? 0xc0e8ff : 0xff8030); else this.figs.get(p.id)?.act('hit');
        break;
      case 'dash': fx.burst(at(p, 0.8), { color: 0xc0d8ff, n: 10, speed: 2, grav: 0, life: 0.4 }); break;
      case 'strike': {
        (this.blasts ||= []).push({ id: e.s.id, x: e.s.x, z: e.s.z, r: e.s.r, t: 0 }); const q = V3(e.s.x, p.y + 0.3, e.s.z), c = HAZ[G.cfg.haz] || 0xff5020;
        fx.wave(q, c, e.s.r * 1.3, 0.35, 2); fx.burst(q, { color: c, n: 14, speed: 5, grav: 4, size: 0.04 });
        const from = g.byId[e.s.id % 2 ? 'cop1' : 'cop2'] || g.L.core; if (from) fx.beam(V3(from.x, 1.4, from.z), q, c, 0.06, 0.18);
        this.shake(0.15); break;
      }
      case 'folded': if (!g.o.vision) fx.burst(at(p, 1.5), { color: BLUE, n: 30, speed: 3, grav: 0, life: 1 }); break;
      case 'won':
        if (G.def.id === 'whale') { this.shake(1); this.flash(0.6); break; }
        if (!g.o.vision || G.kind === 'fly') this.burst(at(p, 1.4 * k), { color: GOLD, n: 36, speed: G.kind === 'fly' ? 14 : 4, size: G.kind === 'fly' ? 0.3 : 0.06, grav: 0.5, life: 1.2 });
        break;
      case 'lost': this.shake(0.5); this.hurtV = 1; break;
      case 'courage': fx.wave(at(p, 1), GREEN, G?.kind === 'fly' ? 10 : 2.5 * k, 0.7, 1.5, 0.6); this.sparkle(p, GREEN, 24); break;
      case 'aid': this.burst(at(p, 1.2 * k), { color: GREEN, n: 6, speed: 2, grav: -1, life: 0.6 }); break;
    }
  }
  effect(g, e) {
    switch (e.n) {
      case 'shake': this.shake(0.8); break;
      case 'flash': this.flash(0.8); break;
      case 'freeze': this.flash(0.5, 0x90c0ff); this.fx.wave(at(g.p, 1), 0x90c0ff, 30, 1.2, 2); break;
      case 'wobble': this.wobble = 1; break;
      case 'gas': this.gasV = Math.max(this.gasV, 0.1); break;
    }
  }
  drop(o) { o.userData.f?.dispose(); o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); this.root.remove(o); }
  clearGame() {
    this.blasts = [];
    for (const [k, o] of this.objs) if (k[0] === 'g') { this.drop(o); this.objs.delete(k); }
  }

  // ------------------------------------------------------------------ per frame
  speaker(g) { return g.line || g.cue?.line || (g.game?.kind === 'quiz' && g.phase === 'play' ? g.game.q?.line : null); }

  place(dt) {
    const g = this.g, p = g.p, L = g.L, fx = this.fx, t = this.time, G = g.game;
    const line = this.speaker(g), inner = line?.w === 'think', spk = line && !inner ? g.actor(line.w) : null;
    const voice = line && !spk ? L.voice?.[line.w] : null;
    const pulse = G?.kind === 'rhythm' ? G.pulse : Math.pow(Math.max(0, Math.sin(t * (this.sc.env.alarm ? 6 : 3))), 4);
    U.uPulse.value = this.R.pulse = pulse;
    this.sc.talk = voice ? (this.mouth ?? 0.5 + 0.5 * Math.sin(t * 13) * Math.sin(t * 5.1)) : 0;
    this.rise = g.st.tags.sunrise ? damp(this.rise, 1, 2, dt) : G?.cfg.dawn ? G.progress : this.rise;
    this.sc.progress = this.rise;
    this.gulp = Math.max(0, (this.gulp || 0) - dt * 3);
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
      const talking = spk === a;
      const s = { speed: a.speed, pose: a.pose, seat: a.seat, talk: talking, mouth: talking && this.mouth !== null ? this.mouth : undefined, face: (spk === a || (inner && a === p)) ? FACE[line.m] : '' };
      const look = g.talk ? (spk === a ? lis : spk || voice || (a === p ? null : p)) : null;
      if (look && look !== a && dist2(look, a) < 14) { s.look = wrap(Math.atan2(look.x - a.x, look.z - a.z) - a.yaw); s.lookUp = Math.atan2((look.y + (look.h || 0)) - (a.y + a.h), Math.max(0.5, dist2(look, a))) * 0.7; }
      if (a.pose === 'lie' && (a.mark?.seat || g.st.dark > 0.5 || a.model === 'cop')) s.asleep = !talking;
      if (a.pose === 'sit' && a.model === 'marvin' && L.id === 'crater') s.asleep = !talking;
      if (G && g.phase === 'play') {
        const id = G.def.id, lead = id === 'thumb' ? a.id === 'ford' : a === p;
        if (lead && a.pose === 'idle') {
          if (POSE[id]) s.pose = POSE[id];
          else if (G.kind === 'hold') s.pose = G.mode === 'pull' ? 'pull' : G.mode === 'resist' ? 'brace' : G.mode === 'charge' ? 'open' : 'idle';
          s.beat = this.gulp;
        } else if (POSE[id] === 'cover' && a.pose === 'sit' && a.model !== 'jeltz') s.lookUp = -0.3 * G.pulse;
      }
      if (a === p && G?.kind === 'arena') f.root.visible = f.root.visible && !(G.mercy > 0 && Math.floor(t * 5) % 2 && this.opts.flash > 0.3);
      if (a === p && g.courage > 0) { f.u.uAura.value.set(GREEN); f.aura = 0.35; } else f.aura = 0;
      let yaw = a.yaw;
      if (g.talk && this.shot?.subj === a && this.shot.other && a.pose === 'idle' && !a.path && !a.mark?.hold) { // cheat toward the lens
        const o = this.shot.other, c = this.shot.pos, to = Math.atan2(o.x - a.x, o.z - a.z), tc = Math.atan2(c.x - a.x, c.z - a.z);
        f.cheat = turn(f.cheat ?? a.yaw, to + wrap(tc - to) * 0.45, 8, dt || 1); yaw = f.cheat; s.look = 0;
      } else f.cheat = undefined;
      const bob = a.pose === 'float' ? 0.3 + Math.sin(t * 0.7 + a.x) * 0.15 : f.ride ? Math.sin(t * 2 + a.x * 3) * 0.03 : 0;
      f.root.position.set(a.x, a.y + bob, a.z); f.root.rotation.set(0, yaw, a.pose === 'float' ? Math.sin(t * 0.5 + a.x) * 0.15 : 0);
      f.update(dt, s);
      if (a !== p && !g.talk && !this.cine && !L.small && this.blocks(a.x, a.z, a.r, a.h)) f.root.visible = false;
      if (this.blobGeo && !L.float && !f.ride) {
        if (!f.blob) { f.blob = new THREE.Mesh(this.blobGeo, this.blobMat); f.blob.scale.setScalar(Math.max(0.1, a.r * 1.5)); this.root.add(f.blob); }
        f.blob.position.set(a.x, a.y + 0.03 * this.k, a.z); f.blob.visible = f.root.visible && a.pose !== 'sit';
      }
    }
    for (const [id, f] of this.figs) if (f.blob && g.byId[id]?.hidden) f.blob.visible = false;

    this.placeCrowd(g, dt);
    this.placeMarks(g, dt);
    if (G) this.placeGame(g, G, dt);
    if (this.craft && G?.kind !== 'fly') this.placeCraft(g, null, dt);
    if (this.wisp) { this.wisp.visible = G?.kind === 'fly'; if (this.wisp.visible) { this.wisp.position.set(p.x, p.y, p.z); this.wisp.scale.setScalar(3.2); this.wisp.userData.spin.rotation.y = t * 3; if (dt > 0) fx.emit(p.x + rnd(0.6), p.y + rnd(0.6), p.z, { color: GOLD, i: 2, s0: 0.35, s1: 0, life: 0.4, a: 0.5 }); } }
    if (g.st.gas && dt > 0 && Math.random() < dt * 14) fx.emit(p.x + rnd(4), p.y + Math.random() * 2, p.z + rnd(4), { soft: true, k: 1, color: 0x80c060, a: 0.35, s0: 1, s1: 3, life: 3, vy: 0.3, vx: rnd(0.5), fin: 3, spin: 0.3 });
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

  placeCrowd(g, dt) {
    const L = g.L, cam = this.R.cam.position, t = this.time, G = g.game, frozen = g.st.frozen;
    for (const e of this.crowd) {
      const f = e.f;
      if (e.beast) {
        const on = e.when === 'end' ? !g.game && g.si > 0 : !e.tag || !!g.st.tags[e.tag];
        f.root.visible = on; if (!on) continue;
        f.root.position.set(e.x + (e.when ? 0 : Math.sin(t * 0.2) * 4), e.y + (e.when ? 0 : Math.sin(t * 0.5) * 1.5), e.z); f.root.rotation.set(e.when ? 0 : 0.3, e.ry, e.when ? 0 : Math.sin(t * 0.4) * 0.4, 'YXZ');
        f.update(dt, { rate: 0.4, amp: 0.15, talk: !!e.when }); continue;
      }
      let vis = Math.hypot(e.x - cam.x, e.z - cam.z) < 80;
      if (vis && !g.talk && !this.cine && !L.small && !e.brawl && this.blocks(e.x, e.z, 0.3, 1.7)) vis = false;
      f.root.visible = vis; if (!vis) continue;
      if (frozen && f.init) { f.u.uAura.value.set(0x80b0ff); f.aura = 0.25; continue; }
      e.acc += dt; const far = Math.hypot(e.x - cam.x, e.z - cam.z) > 35;
      if (far && e.acc < 0.08 && f.init) continue;
      let pose = e.pose, speed = 0;
      if (e.brawl) { // Brockian Ultra Cricket: hit someone, run away
        const u = (t * 0.25 + e.ph) % 1, a = Math.atan2(e.x0, e.z0) + Math.sin(t * 0.3 + e.ph) * 0.8, d = 2.5 + Math.abs(Math.sin(u * Math.PI)) * 5;
        const nx = Math.sin(a) * d, nz = Math.cos(a) * d, mv = Math.hypot(nx - e.x, nz - e.z);
        if (e.acc > 0 && mv > 1e-4) { speed = Math.min(6, mv / e.acc); e.yaw = turn(e.yaw, Math.atan2(nx - e.x, nz - e.z), 8, e.acc); }
        e.x = nx; e.z = nz; if (Math.random() < e.acc * 0.5) f.act('punch');
      }
      f.root.position.set(e.x, L.ground(e.x, e.z), e.z); f.root.rotation.y = e.yaw;
      f.update(e.acc, { speed, pose, seat: e.seat, talk: e.talk, asleep: pose === 'lie', face: e.cheer ? 'smile' : '' });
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

  placeCraft(g, G, dt) {
    const c = this.craft, C = c.C, p = g.p, t = this.time, fx = this.fx;
    const k = G ? G.vx / T.flySteerMps : 0, ahead = G ? G.at(G.d + 10, G.x, G.y) : p, slope = G ? Math.atan2(ahead.y - p.y, 10) : 0;
    c.trick = Math.max(0, (c.trick || 0) - dt * 1.4);
    let y = p.y + C.dy + Math.sin(t * 1.3) * 0.15, pitch = -slope * 0.8 - (G ? G.vy / T.flySteerMps * 0.25 : 0), roll = -k * 0.5;
    if (C.leap) { const ph = t * 2.6, h = Math.sin(ph); y = 0.6 + Math.max(-0.6, h) * 3 + c.trick * 2; pitch = -Math.cos(ph) * 0.6; if (c.trick > 0) pitch -= (1 - c.trick) * Math.PI * 2; if (dt > 0 && Math.abs(h) < 0.12) fx.puff(V3(p.x, 0.3, p.z), { n: 3, color: 0xe8f4ff, size: 1.6, speed: 3, up: 4, a: 0.5 }); }
    else if (c.trick > 0 && (C.m === 'scooter' || C.m === 'warship1')) roll += (1 - c.trick) * Math.PI * 2 * (this.opts.motion > 0.3 ? 1 : 0);
    if (C.body === 'whale') { roll += Math.sin(t * 0.5) * 0.35; pitch += Math.sin(t * 0.37) * 0.15; }
    c.root.position.set(p.x, y, p.z); c.root.rotation.set(0, Math.PI - k * 0.25 + (C.yaw || 0), 0);
    c.tilt.rotation.set(pitch, 0, roll);
    c.root.visible = !(!G && g.si > 0 && (C.body === 'whale' || this.sc.beasts.some(b => b.when === 'end')));
    const line = this.speaker(g), who = line && bodyOf(line.w), mouth = this.mouth ?? undefined;
    if (c.mount) c.mount.update(dt, { rate: C.rate * (G?.boosting ? 1.5 : 1), amp: C.amp, bank: k, talk: who === C.body, mouth });
    for (const f of c.crew) f.update(dt, { pose: 'seat', seat: 0, talk: who === f.id, face: who === f.id ? FACE[line.m] : '', mouth: who === f.id ? mouth : undefined });
    c.wing.forEach((w, i) => {
      if (w.o3) { const ph = t * 2.6 + i * 1.7; w.root.position.set(p.x + w.o3.x, 0.4 + Math.max(-0.8, Math.sin(ph)) * 3, p.z + w.o3.z); w.root.rotation.set(-Math.cos(ph) * 0.6, Math.PI, 0, 'YXZ'); w.update(dt, { rate: 1.3, amp: 0.16 }); return; }
      const o = w.userData.o; w.visible = c.root.visible; if (!w.visible) return; w.position.set(p.x + o.x + Math.sin(t + i) * 1.5, p.y + o.y + Math.sin(t * 1.3 + i) * 1.2, p.z + o.z); w.rotation.set(0, Math.PI, -k * 0.4 + Math.sin(t + i) * 0.1, 'YXZ');
      if (dt > 0 && Math.random() < dt * 1.5) fx.beam(w.position.clone(), V3(w.position.x + rnd(20), w.position.y + rnd(10), w.position.z - 200), i % 2 ? 0x50c0ff : 0xff5080, 0.25, 0.15);
    });
    if (c.pot) { c.pot.position.set(p.x + 16, p.y + 5 + Math.sin(t) * 1.5, p.z - 6); c.pot.rotation.set(t * 0.4, t * 0.6, 0.3); }
    if (dt > 0 && G) {
      if (C.wake) for (let i = 0; i < 2; i++) fx.emit(p.x + rnd(2), 0.3, p.z - c.tail * 0.8, { soft: true, k: 1, color: 0xf0f8ff, a: 0.45, s0: 1, s1: 4, vx: rnd(6), vy: 2 + Math.random() * 3, grav: 6, life: 1.1, fin: 6 });
      if (C.jet && Math.random() < 0.8) fx.emit(p.x + rnd(c.span * 0.3), y, p.z - c.tail, { color: C.jet, i: 1.5, s0: c.span * 0.18, s1: 0, life: 0.25, a: 0.5 });
    }
  }

  obj(k, make) { let o = this.objs.get(k); if (!o) { o = make(); this.objs.set(k, o); } o.userData.live = true; return o; }
  placeGame(g, G, dt) {
    const t = this.time, p = g.p, fx = this.fx, L = g.L;
    if (G.kind === 'fly') {
      if (this.craft) this.placeCraft(g, G, dt);
      if (dt > 0 && Math.random() < 0.8) fx.emit(p.x + rnd(25), p.y + rnd(14), p.z - 80, { color: 0xffffff, i: 1, s0: 0.12, s1: 0.12, life: 2.2, a: 0.4 });
      const next = G.next, col = new THREE.Color(G.cfg.color || '#ffc860').getHex();
      for (const q of G.gates) {
        const o = this.obj('g' + q.i, () => {
          const m = makeGate(col, q.r); m.position.set(q.x, q.y + (G.name === 'ocean' ? 2 : 0), q.z); this.root.add(m);
          if (G.name === 'ocean') this.prop('hoop', q.r * 0.95, m);
          return m;
        });
        o.visible = !q.st && q.d - G.d < 600 && !this.noMarks;
        if (o.visible) { o.userData.mat.uniforms.uA.value = (q === next ? 1.3 : 0.4) * clamp((q.d - G.d) / 40, 0.15, 1); o.scale.setScalar(q === next ? 1 + Math.sin(t * 5) * 0.03 : 1); }
      }
      const [rm, rs, ry] = ROCK[G.name] || ROCK.raid;
      for (const q of G.rocks) {
        const near = q.d - G.d; if (near > 700 || near < -40) { const o = this.objs.get('gr' + q.i); if (o) o.visible = false; continue; }
        const o = this.obj('gr' + q.i, () => {
          const m = new THREE.Group(); m.position.set(q.x, ry !== undefined ? ry : q.y, q.z); this.root.add(m);
          m.userData.b = this.prop(rm, q.r * rs, m); m.userData.w = makeWarn(0xff4030, q.r); m.add(m.userData.w); m.userData.w.position.y = q.y - m.position.y;
          if (rm === 'missile') this.halo(0xff8030, q.r * 0.6, 1.5, m).position.z = -q.r * 1.4;
          return m;
        });
        o.visible = q.st !== 2 || rm === 'seastack';
        if (rm !== 'seastack') { const gap = Math.hypot(q.x - this.camPos.x, q.y - this.camPos.y, q.z - this.camPos.z); o.scale.setScalar(clamp((gap - q.r) / (q.r * 1.5), 0.01, 1)); } // never swallow the lens
        if (rm !== 'seastack' && rm !== 'missile') o.userData.b.rotation.set(t * 0.4 + q.i, t * 0.3 + q.i * 2, 0);
        o.userData.w.visible = !q.st && !this.noMarks; o.userData.w.userData.mat.uniforms.uA.value = 1.5 * clamp((400 - near) / 200, 0, 1);
      }
    } else if (G.kind === 'arena') {
      const [pm, ps, pc] = PICK[G.cfg.pick] || PICK.key, hz = G.cfg.haz, hc = HAZ[hz] || 0xff4040, y = L.ground(G.C.x, G.C.z);
      fx.decal('arena', G.C.x, y, G.C.z, G.R, 0, 0x806040, 4);
      for (const o of this.objs.values()) o.userData.live = false;
      for (const k of G.picks) {
        const o = this.obj('gp' + k.id, () => { const m = makeGlint(pc, 0.4, k.id); this.prop(pm, ps, m.userData.spin); this.root.add(m); return m; });
        o.position.set(k.x, y + 1 + Math.sin(t * 3 + k.id) * 0.15, k.z); o.scale.setScalar(smooth(k.t * 3)); o.userData.spin.rotation.y = t * 1.8 + k.id;
        if (Math.random() < dt * 8) fx.emit(k.x + rnd(0.3), y + 1 + rnd(0.3), k.z + rnd(0.3), { color: pc, i: 3, s0: 0.05, s1: 0, vy: 0.5, life: 0.8 });
      }
      for (const h of G.haz) {
        const o = this.obj('gh' + h.id, () => {
          if (hz === 'wormhole') { const m = makeWormhole(h.r, hc, h.id * 1.7); this.root.add(m); return m; }
          const m = new THREE.Group(), b = m.userData.b = new THREE.Group(); m.add(b); this.root.add(m);
          if (hz === 'guard') { this.prop('drone', 1.3, b); this.halo(hc, 1.3, 0.7, b); }
          else if (hz === 'fish') for (let i = 0; i < 5; i++) { const f = this.prop('fish', 0.9, b); f.userData.i = i; }
          else { this.prop('transport', h.r * 3.4, b); m.userData.f = this.figure('m' + h.id, 'mouse', { scale: h.r * 0.5 }, b); this.halo(hc, h.r * 0.9, 0.4, b); }
          return m;
        });
        const b = o.userData.b;
        if (hz === 'wormhole') { o.position.set(h.x, y + 1.2, h.z); o.userData.spin.lookAt(this.camPos); o.userData.spin.rotateZ(t + h.id); }
        else if (hz === 'fish') { o.position.set(h.x, y, h.z); for (const f of b.children) { const i = f.userData.i, u = (t * 1.3 + i * 0.2 + h.id * 0.37) % 1; f.position.set(Math.sin(i * 2.4) * h.r * 0.6, 0.2 + (1 - u) * 5, Math.cos(i * 2.4) * h.r * 0.6); f.rotation.set(1.3, i + t, 0, 'YXZ'); } }
        else { o.position.set(h.x, y + (hz === 'guard' ? 1.3 : 0.9) + Math.sin(t * 3 + h.id) * 0.15, h.z); o.visible = !this.blocks(h.x, h.z, h.r, 2.5) && Math.hypot(h.x - this.camPos.x, h.z - this.camPos.z) > 3.5; b.rotation.set(0.2, h.a, 0, 'YXZ'); o.userData.f?.update(dt, { pose: 'cheer' }); }
        fx.decal('h' + h.id, h.x, y, h.z, h.r, 1, hc, 0);
        if (hz === 'wormhole' && Math.random() < dt * 14) fx.emit(h.x + rnd(1), y + 1.2 + rnd(1), h.z + rnd(1), { color: hc, i: 3, s0: 0.06, s1: 0, life: 0.6 });
      }
      for (const s of G.strikes) fx.decal('k' + s.id, s.x, y, s.z, s.r, s.t / s.warn, hc, 0);
      for (const w of G.waves) {
        const o = this.obj('gw' + w.id, () => { const m = makeWave(hc); this.root.add(m); return m; });
        o.position.set(w.x, y, w.z); o.scale.set(w.r, 1, w.r); o.visible = w.t > 0; setAlpha(o, 1.2 * clamp((30 - w.r) / 8, 0, 1));
        if (w.t < 0) fx.decal('w' + w.id, w.x, y, w.z, 5, 1 + w.t / T.hazardWarnS, hc, 0);
      }
      for (const b of this.blasts || []) { b.t += dt; const o = this.obj('gb' + b.id, () => { const m = makeStrike(hc, b.r); m.position.set(b.x, y, b.z); this.root.add(m); return m; }); setAlpha(o, Math.max(0, 0.8 * (1 - b.t / 0.5))); }
      if (this.blasts?.length) this.blasts = this.blasts.filter(b => b.t < 0.5);
      for (const [k, o] of this.objs) if (k[0] === 'g' && !o.userData.live) { this.drop(o); this.objs.delete(k); }
    } else if (G.kind === 'mix' && L.glass && G.theme === 'cocktail') {
      const [x, y, z] = L.glass, o = this.obj('gglass', () => {
        const m = new THREE.Group(), stem = new THREE.MeshStandardMaterial({ color: 0xc8d8e8, roughness: 0.1, transparent: true, opacity: 0.45 }); m.position.set(x, y, z); m.scale.setScalar(0.7); this.root.add(m);
        this.own(new THREE.CylinderGeometry(0.16, 0.02, 0.2, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }), m).position.y = 0.32;
        this.own(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 8), stem, m).position.y = 0.11;
        this.own(new THREE.CylinderGeometry(0.08, 0.09, 0.012, 20), stem, m).position.y = 0.008;
        m.userData.drink = this.own(new THREE.CylinderGeometry(0.14, 0.02, 0.18, 20).translate(0, 0.09, 0), this.glow(0xffffff, 1), m); m.userData.drink.position.y = 0.23;
        m.userData.h = this.halo(0xffffff, 0.5, 0.5, m); m.userData.h.position.y = 0.35; m.userData.k = 0.05; return m;
      });
      const u = o.userData; u.k = damp(u.k, 0.1 + 0.9 * G.done / G.total, 5, dt); u.drink.scale.set(0.3 + 0.7 * u.k, u.k, 0.3 + 0.7 * u.k);
      u.drink.material.color.setHSL((0.1 + G.done * 0.13) % 1, 0.9, 0.5); u.h.material.uniforms.uC.value.copy(u.drink.material.color); u.drink.material.color.multiplyScalar(1.3);
      if (dt > 0 && Math.random() < dt * 12) fx.emit(x + rnd(0.06), y + 0.3, z + rnd(0.06), { color: u.drink.material.color, i: 1.5, s0: 0.02, s1: 0, vy: 0.4, life: 0.8 });
    } else if (G.kind === 'hold' && dt > 0) {
      const col = new THREE.Color(G.cfg.color || '#ffc860'), who = G.def.id === 'thumb' ? g.byId.ford || p : p;
      if (G.inside && G.started && Math.random() < dt * 20 && !g.o.vision) fx.emit(who.x + rnd(0.5), who.y + Math.random() * 1.5, who.z + rnd(0.5), { color: col, i: 3, s0: 0.05, s1: 0, vy: 0.8, life: 0.8 });
      if (G.def.id === 'thumb' && G.inside && Math.random() < dt * 6) { const h = this.figs.get(who.id)?.bone('handR'); fx.beam(h ? h.getWorldPosition(V3()) : at(who, 2.1), V3(-40, 175, -420), 0x60e0a0, 0.015 + G.progress * 0.04, 0.2, 3); }
    }
  }

  placePeers(g, dt) {
    const live = new Set();
    for (const pr of [...this.peers, ...this.wisps]) {
      if (g.talk && !pr.always) continue;
      live.add(pr.id);
      let o = this.peerFigs.get(pr.id);
      if (!o) { o = this.makeWisp(pr.color || peerColor(pr.id), pr.small ? 0.13 : 0.2); this.peerFigs.set(pr.id, o); }
      const fly = g.game?.kind === 'fly' || !!g.L.flight;
      const y = (fly ? pr.y : g.L.ground(pr.x, pr.z) + 1.3 * this.k) + Math.sin(this.time * 2 + pr.id) * 0.12;
      const fs = Math.max(5, (this.craft?.C.cam || 16) / 3); // stay readable beside a big ship
      o.position.set(pr.x, y, pr.z); o.scale.setScalar(fly ? fs : this.k); o.visible = !fly || Math.abs(pr.z - g.p.z) < 300; o.rotation.y = this.time * 1.5 + pr.id;
      if (dt > 0 && Math.random() < dt * 15) this.fx.emit(pr.x + rnd(0.15), y + rnd(0.15), pr.z + rnd(0.15), { color: pr.color || peerColor(pr.id), i: 3, s0: fly ? fs / 10 : 0.06, s1: 0, life: 0.7 });
    }
    for (const [id, o] of this.peerFigs) if (!live.has(id)) { this.drop(o); this.peerFigs.delete(id); }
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
        if (L.camBlocked(q.x, q.z) || (L.circle && L.indoor && Math.hypot(q.x, q.z) > L.circle + 0.2)) { to.lerpVectors(from, to, Math.max(0.1, (i - 1.5) / n)); break; }
      }
    }
    if (!L.float && !L.flight) { const gy = L.ground(to.x, to.z) + 0.3 * this.k; if (to.y < gy) to.y = gy; }
    if (L.ceilAt) to.y = Math.min(to.y, L.ceilAt(to.x, to.z) - 0.25);
    return to;
  }
  eyeOf(a) {
    const f = this.figs.get(a.id), h = f?.eyeH || a.h * 0.92, s = a.h / 1.78;
    const k = a.pose === 'sit' ? (a.seat ?? 0.46) + h * 0.45 : a.pose === 'lie' ? (a.seat || 0) + 0.25 * s : a.pose === 'kneel' || a.pose === 'crouch' ? h * 0.68 : a.pose === 'float' ? h + 0.3 : h;
    const e = at(a, k);
    if (a.pose === 'lie') { e.x -= Math.sin(a.yaw) * 0.45 * s; e.z -= Math.cos(a.yaw) * 0.45 * s; }
    return e;
  }
  // Framing for a voice that comes from a machine in the room.
  voiceShot(g, v) {
    const p = g.p, eye = V3(v.x, v.y, v.z), d = (v.d || 3) * (this.w < this.h ? 1.3 : 1), a = Math.atan2(p.x - v.x, p.z - v.z) + 0.35 * this.side;
    const pos = this.clampCam(eye.clone().add(V3(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5)), V3(v.x + Math.sin(a) * d, lerp(v.y, p.y + 1.6, 0.6), v.z + Math.cos(a) * d));
    return { pos, look: eye, fov: v.d ? 50 : 42, subj: null, voice: v, focus: pos.distanceTo(eye) };
  }

  talkShot(g) {
    const k = g.talk, p = g.p, L = g.L, line = k.line;
    if (!line) return this.shot?.talk === k ? this.shot : this.wide(g, 0);
    if (this.shot?.key === k.n && this.shot.talk === k) return this.shot;
    const i = k.seen, cast = g.actors.filter(a => !a.hidden && dist2(a, p) < 14);
    const subj = line.w === 'narr' ? null : g.actor(line.w), voice = !subj && L.voice?.[line.w];
    const prev = this.shot?.talk === k ? this.shot : null;
    // hold the same framing while one speaker continues
    if (prev && prev.subj === subj && (prev.voice || null) === (voice || null) && prev.t < 9 && (subj || voice || i % 3)) { prev.key = k.n; return prev; }
    let other = subj ? g.listener() : null;
    if (other && (other.hidden || dist2(other, subj) > 14)) other = null;
    const portrait = this.w < this.h;
    let shot;
    if (voice && (voice.d ? i % 3 !== 2 : i % 2 === 0)) shot = this.voiceShot(g, voice);
    else if (subj && (i % 5 !== 4 || !other) && !(i === 1 && !L.indoor && cast.length > 2 && !k.spot)) {
      const eye = this.eyeOf(subj), tiny = subj.h < 0.6, big = subj.r > 0.45;
      const face = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
      const base = subj.pose === 'idle' && !subj.fixed && !subj.mark?.hold ? face : subj.yaw + clamp(wrap(face - subj.yaw), -0.6, 0.6);
      const side = this.side * (subj === p ? 1 : -1);
      const close = ['whisper', 'grief', 'tender', 'plead', 'dread', 'shock'].includes(line.m) || line.w === 'think';
      const sc0 = tiny ? 0.32 : big ? 1.35 : subj.h < 1.55 ? 0.9 : 1;
      const dist = (close ? 1.7 : 2.3) * (portrait ? 1.35 : 1) * sc0;
      let best = -1e9, pos;
      for (const off of [0.45, -0.45, 0.8, -0.8, 0.2, -0.2, 1.2, -1.2]) for (const s of [1, 0.7]) {
        const a = base + off * side, want = eye.clone().add(V3(Math.sin(a) * dist * s, (subj.pose === 'lie' ? 1.1 : tiny ? 0.3 : 0.05) * sc0, Math.cos(a) * dist * s)), q = this.clampCam(eye, want.clone());
        let sc = -Math.abs(Math.abs(off) - 0.45) * 2 - (off < 0 ? 0.5 : 0) - (s < 1 ? 0.8 : 0) - want.distanceTo(q) * 5 / sc0;
        for (const o of cast) {
          if (o === subj) continue;
          const vx = q.x - eye.x, vz = q.z - eye.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - eye.x) * vx + (o.z - eye.z) * vz) / l2, 0, 1.2);
          const gap = Math.hypot(eye.x + vx * u - o.x, eye.z + vz * u - o.z) - o.r; if (gap < 0.35 * sc0 && (o.h > 0.9 || tiny)) sc -= (0.35 * sc0 - gap) * 8 / sc0;
        }
        if (!tiny && L.blocked(q.x, q.z, 0.1)) sc -= 1.5;
        if (sc > best) { best = sc; pos = q; }
      }
      const look = eye.clone(); look.y -= 0.22 * sc0 * (portrait ? 1.8 : 1);
      shot = { pos, look, fov: 36, subj, other, focus: pos.distanceTo(eye) };
    } else shot = this.wide(g, i);
    Object.assign(shot, { key: k.n, talk: k, t: 0 });
    this.shot = shot; this.snap = true;
    return shot;
  }
  wide(g, i) {
    const p = g.p, L = g.L, portrait = this.w < this.h, K = this.k < 1 ? 0.3 : 1;
    const cast = g.actors.filter(a => !a.hidden && dist2(a, p) < 10);
    const c = V3(); for (const a of cast) c.add(at(a)); c.multiplyScalar(1 / cast.length);
    let r = 1.2 * K; for (const a of cast) r = Math.max(r, Math.hypot(a.x - c.x, a.z - c.z) + a.r);
    if (L.wide && (i % 2 === 1 || L.wide.always)) { const [a, b, f] = L.wide; return { pos: V3(...a), look: V3(...b), fov: f, subj: null, talk: g.talk, t: 0 }; }
    if (L.focus && !L.indoor && i % 2 === 1 && !g.talk?.spot) { // establish the place
      const f = at(L.focus), dir = f.clone().sub(c).setY(0).normalize(), from = c.clone().setY(c.y + 1.5);
      let pos = null, far = -1;
      for (const sw of [0, 0.5, -0.5, 0.9, -0.9]) { // swing aside rather than sit behind a bulldozer
        const d = dir.clone().applyAxisAngle(V3(0, 1, 0), sw), want = c.clone().addScaledVector(d, -(r + 3.5)).add(V3(d.z * 1.2, L.lift || 1.5, -d.x * 1.2)), q = this.clampCam(from, want.clone());
        const k = q.distanceTo(from) / want.distanceTo(from) - Math.abs(sw) * 0.2;
        if (k > far) { far = k; pos = q; }
        if (k > 0.95) break;
      }
      const look = c.clone().addScaledVector(dir, 30); look.y = c.y + clamp((f.y - c.y) / Math.max(30, dist2(f, c)) * 30, 2, 12) * 0.6;
      return { pos, look, fov: 55, subj: null, talk: g.talk, t: 0 };
    }
    const small = L.indoor && L.ceil < 4, dist = clamp(r * (portrait ? 2.8 : 2.1) + 2.2 * K, 3 * K, small ? 5.5 : 14 * K), anchor = c.clone().setY(c.y + 1.3 * K);
    let best = -1e9, pos; const a0 = (g.L.seed % 7) + i * 1.9;
    for (let j = 0; j < 12; j++) {
      const a = a0 + j * 0.52, want = c.clone().add(V3(Math.sin(a) * dist, (1.6 + (i % 2) * 0.5) * K + r * 0.15, Math.cos(a) * dist)), q = this.clampCam(anchor, want.clone());
      // prefer seeing faces and keeping people apart on screen
      let sc = -want.distanceTo(q) * 3 / K - j * 0.05;
      if (L.roomOf && L.roomOf(q.x, q.z) !== L.roomOf(p.x, p.z)) sc -= 20;
      if (L.blocked(q.x, q.z, 0.4 * K)) sc -= 3;
      for (const o of cast) sc += Math.cos(wrap(o.yaw - a)) * 0.4;
      if (cast.length > 1) { const xs = cast.map(o => (o.x - c.x) * Math.cos(a) - (o.z - c.z) * Math.sin(a)); sc += (Math.max(...xs) - Math.min(...xs)) * 0.5 / K; }
      if (L.focus && L.indoor) sc += Math.cos(wrap(Math.atan2(c.x - L.focus.x, c.z - L.focus.z) - a)) * 1.5;
      if (sc > best) { best = sc; pos = q; }
    }
    return { pos, look: c.clone().setY(c.y + (portrait ? 0.7 : 1.0) * K), fov: 48, subj: null, talk: g.talk, t: 0 };
  }

  // A steady frame for a challenge played on the spot.
  gameShot(g, portrait) {
    const p = g.p, L = g.L, G = g.game, w = this.wide(g, 2), cast = g.actors.filter(a => a !== p && !a.hidden && dist2(a, p) < 9), K = this.k < 1 ? 0.3 : 1;
    const focus = L.focus && L.indoor ? L.focus : null;
    const a0 = focus ? Math.atan2(p.x - focus.x, p.z - focus.z) + 0.5 : Math.atan2(w.pos.x - p.x, w.pos.z - p.z);
    const d = (L.indoor ? 3.6 : 5) * (portrait ? 1.3 : 1) * K, eye = this.eyeOf(p);
    const l = at(p, (portrait ? 0.5 : 0.85) * K * (p.pose === 'lie' ? 0.5 : 1));
    if (focus) l.lerp(V3(focus.x, p.y + 1.2 * K, focus.z), Math.min(0.35, 1.1 * K / Math.max(K, dist2(p, focus))));
    else if (PANEL.has(G.kind)) l.lerp(V3(w.look.x, l.y, w.look.z), 0.6);
    let best = -1e9, pos;
    for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6]) {
      const a = a0 + off, want = V3(l.x + Math.sin(a) * d, p.y + 1.7 * K, l.z + Math.cos(a) * d), q = this.clampCam(eye, want.clone());
      let sc = -Math.abs(off) * (focus ? 2.5 : 1) - want.distanceTo(q) * 4 / K;
      if (L.roomOf && L.roomOf(q.x, q.z) !== L.roomOf(p.x, p.z)) sc -= 20;
      if (L.blocked(q.x, q.z, 0.3 * K)) sc -= 3;
      for (const o of cast) {
        const vx = q.x - eye.x, vz = q.z - eye.z, l2 = vx * vx + vz * vz || 1, u = clamp(((o.x - eye.x) * vx + (o.z - eye.z) * vz) / l2, 0, 1.2);
        const gap = Math.hypot(eye.x + vx * u - o.x, eye.z + vz * u - o.z) - o.r; if (gap < 0.4 * K) sc -= (0.4 * K - gap) * 6 / K;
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
    if (this.glance && (this.glance.t -= dt) <= 0) { this.glance = null; this.snap = true; }
    const fixed = L.cams[g.st.cam || (g.talk && this.glance?.cam) || (G && 'game:' + G.def.id) || (g.talk?.cam && (g.talk.after || g.talk.stack[0].i <= g.talk.lead) && g.talk.cam)];
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (G?.kind === 'fly') {
      const C = this.craft?.C, d = (C?.cam || 16) * (portrait ? 1.5 : 1), c = G.at(G.d - d, G.x * 0.9, G.y * 0.9), a = G.at(G.d + 30, G.x, G.y);
      pos = V3(c.x - (C?.side || 0) * (portrait ? 0.5 : 1), c.y + (C?.up || 3), c.z); look = V3(lerp(p.x, a.x, 0.6), lerp(p.y, a.y, 0.6) + 1, a.z);
      if (this.snap || !this.fcam) this.fcam = pos.clone();
      const fy = G.at(G.d - d, 0, 0).y; // follow the slope of the course without lag
      this.fcam.x = damp(this.fcam.x, pos.x, 9, dt); this.foff = this.snap || this.foff === undefined ? pos.y - fy : damp(this.foff, pos.y - fy, 5, dt); this.fcam.y = fy + this.foff; this.fcam.z = pos.z; pos = this.fcam.clone();
      k = 1000; fov = (60 + (G.boosting ? 8 * this.opts.motion : 0)) * (portrait ? 1.25 : 1); roll = -G.vx / T.flySteerMps * 0.08 * this.opts.motion;
    } else if (L.flight && (this.craft || g.si > 0)) {
      const C = this.craft?.C, d = (C?.cam || 16) * 1.1, a = (g.si > 0 ? 2.6 : 0.7) + Math.sin(t * 0.15) * 0.5;
      const end = g.si > 0 && this.sc.beasts.find(b => b.when === 'end');
      if (end) { pos = V3(end.x - 40, end.y + 130, end.z + 440); look = V3(end.x, end.y + 100, end.z); fov = 55 * (portrait ? 1.3 : 1); }
      else if (C?.body === 'whale' && g.si > 0) { pos = V3(p.x + 22, p.y + 8, p.z + 6); look = V3(p.x + 16, p.y + 6.5, p.z - 6); fov = 50; }
      else { pos = V3(p.x + Math.sin(a) * d * (portrait ? 1.4 : 1), p.y + (C?.up || 3) * 0.7, p.z + Math.cos(a) * d * (portrait ? 1.4 : 1)); look = V3(p.x, p.y + (C?.dy || 0) * 0.5, p.z - (g.si > 0 ? 0 : 10)); fov = 55 * (portrait ? 1.25 : 1); }
      k = 3;
    } else if (g.o.vision) {
      const v = L.view || { pos: [0, 0, 10], at: [0, 4, -100], fov: 60, orbit: 0.1 }, a = Math.sin(t * 0.06) * v.orbit;
      look = V3(...v.at); const off = V3(...v.pos).sub(look).applyAxisAngle(V3(0, 1, 0), a).multiplyScalar(portrait ? 1.5 : 1);
      pos = look.clone().add(off); k = 2; fov = v.fov * (portrait ? 1.2 : 1);
    } else if (fixed && (g.talk || G)) {
      const f = portrait && fixed.tall ? fixed.tall : fixed;
      pos = V3(...f.pos); look = V3(...f.at); fov = f === fixed ? fixed.fov * (portrait ? 1.3 : 1) : f.fov; k = 3;
      this.fixT = (this.fixT || 0) + dt; pos.lerp(look, Math.min(0.06, this.fixT * 0.006) * this.opts.motion);
    } else if (g.talk) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(0.1, s.t * 0.01) * this.opts.motion); look = s.look; fov = s.fov * (portrait ? 1.3 : 1); k = 6;
      if (s.subj || s.voice) { dof = 0.6; this.dofAt = s.focus; } else { dof = 0.25; this.dofAt = s.pos.distanceTo(s.look); }
    } else if (G && G.kind !== 'arena') {
      if (!this.gshot || this.gshot.G !== G || this.gshot.portrait !== portrait) this.gshot = { G, portrait, ...this.gameShot(g, portrait) };
      pos = this.gshot.pos; look = this.gshot.look; fov = 50 * (portrait ? 1.25 : 1); k = 3; dof = 0.3; this.dofAt = pos.distanceTo(at(p, p.h * 0.6));
    } else {
      if (this.autoYaw !== undefined && this.autoYaw !== null) this.yaw = turn(this.yaw, this.autoYaw, 4, dt);
      else if (this.lookT > T.camAutoDelayS && p.speed > 1.5 && !G && Math.abs(wrap(p.yaw - this.yaw)) < 2) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt);
      const dist = (G ? clamp(G.R * 0.75, 5.5, 8) : L.camDist) * wide * this.zoom, h = 1.35;
      const fx_ = Math.sin(this.yaw), fz = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const sh = G ? 0 : T.camShoulderM * (portrait ? 0.4 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx_ * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 16, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 16, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = V3(this.pivot.x - fx_ * cp * dist, this.pivot.y + sp * dist + 0.2, this.pivot.z - fz * cp * dist);
      this.clampCam(this.pivot, pos);
      look = V3(this.pivot.x + fx_ * 4, this.pivot.y - sp * 4 + 0.2, this.pivot.z + fz * 4);
      k = 1000;
      if (!G && this.R.q.dof >= 1) { dof = 0.12; this.dofAt = pos.distanceTo(this.pivot) + 1; }
      if (p.speed > 5.5 * Math.max(1, L.speed * 0.9) && !G) fov += T.sprintFovDeg * this.opts.motion;
      const hero = this.figs.get(p.id); if (hero) hero.root.visible = !this.hideHero && hero.root.visible && pos.distanceTo(this.pivot) > 0.7;
    }
    if (!fixed) this.fixT = 0;
    if (!g.talk && this.shot) { this.shot = null; this.snap = true; }
    if (this.snap) { this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    // turn aside so the subject stays clear of a panel docked at the edge
    const side = !this.cine && G && PANEL.has(G.kind) && (g.phase === 'play' || g.phase === 'outro');
    const up = this.h >= this.w || (this.w <= 700 && this.h > 520);
    const tx = side && !up ? (this.w >= 1600 && this.h >= 900 ? 600 : Math.min(500, this.w * 0.46)) / this.w : 0, ty = side && up ? 0.3 : 0;
    this.shiftX = damp(this.shiftX || 0, tx, 4, dt); this.shiftY = damp(this.shiftY || 0, ty, 4, dt);
    if (this.shiftX > 0.002 || this.shiftY > 0.002) {
      const tn = Math.tan(this.fov * Math.PI / 360);
      cam.rotateY(-Math.atan(this.shiftX * tn * this.w / this.h)); cam.rotateX(-Math.atan(this.shiftY * tn));
    }
    if (this.wobble > 0.01) roll += Math.sin(t * 9) * 0.08 * this.wobble * this.opts.motion;
    if (G?.def.id === 'drive' && g.phase === 'play') roll += Math.sin(t * 1.7) * 0.06 * this.opts.motion;
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const u = t * 30, m = T.shakeM * s * this.k; cam.position.x += Math.sin(u * 1.1) * m; cam.position.y += Math.sin(u * 1.3 + 1) * m; cam.rotateZ(Math.sin(u * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.dof = damp(this.dof, dof, 8, dt);
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    const sdt = g.stopT > 0 ? dt * 0.1 : dt;
    const O = this.sc.outside;
    if (O && (g.st.cam === O.cam) !== this.out) { this.out = !this.out; this.relight(g.st.look, this.out ? lookFor(O.look, 'default') : null); }
    this.place(sdt); this.camera(dt);
    const R = this.R, Gr = R.post.grade, G = g.game, env = this.sc.env, fl = this.opts.flash, mo = this.opts.motion;
    U.uPlayer.value.set(g.p.x, g.p.y, g.p.z);
    this.sc.cease = !G && g.si > 0; this.sc.update(g.st.frozen ? dt * 0.05 : dt, this.time);
    this.fx.update(sdt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2); this.dip = Math.max(0, this.dip - dt * 1.5); this.wobble = Math.max(0, this.wobble - dt * 0.5);

    const last = g.si >= g.scene.steps.length - 1 && (!g.talk || g.talk.seen >= g.talk.total);
    let fade = this.fade, warp = this.warp = Math.max(0, this.warp - dt * 1.2), odd = (env.odd || 0) + this.wobble * 0.8, still = g.st.frozen ? 0.35 : 0, blur = 0;
    if (this.warpT >= 0) {
      this.warpT += dt; const u = this.warpT / T.warpS, bell = Math.sin(Math.min(1, u) * Math.PI), kind = this.warpKind;
      if (kind === 'improb') { warp = Math.max(warp, bell * 1.2); odd = Math.max(odd, bell); }
      else if (kind === 'hyper') { warp = Math.max(warp, bell * 0.6); blur = bell * 0.3; odd = Math.max(odd, bell * 0.4); }
      else if (kind === 'tape') { still = Math.max(still, bell); warp = Math.max(warp, bell * 0.3); }
      else blur = bell * 0.15;
      const end = last && !g.talk?.spot;
      fade = Math.max(fade, end ? smooth(u * 1.2 - 0.2) : bell * 0.95);
      if (u >= 1 && !end) this.warpT = -1;
    }
    if (this.fadeT >= 0) { this.fadeT += dt; const u = this.fadeT / T.fadeS; fade = Math.max(fade, last ? smooth(u) : Math.sin(Math.min(1, u) * Math.PI)); if (u >= 1 && !last) this.fadeT = -1; }
    let warm = g.st.finale ? 0.4 : 0, edge = this.hurtV * 0.7;
    if (G) {
      if (G.kind === 'hold') {
        if (!G.inside && G.started) edge = Math.max(edge, 0.35 + (1 - G.grip) * 0.4);
        if (G.mode === 'charge') warm = G.progress * 0.6;
        if (G.def.id === 'normal') odd = Math.max(odd, (1 - G.progress) * 0.6);
        if (G.def.id === 'breath') still = Math.max(still, G.progress * 0.4);
      }
      if (G.kind === 'rhythm' && G.off) { edge = Math.max(edge, G.pulse * 0.25); odd = Math.max(odd, G.pulse * 0.25); }
      if (G.kind === 'arena' && G.lives === 1) edge = Math.max(edge, 0.2);
    }
    if (g.st.gas) { this.gasV = damp(this.gasV, 1, 1.5, dt); edge = Math.max(edge, this.gasV * 0.8); }
    if (env.alarm) edge = Math.max(edge, R.pulse * 0.3);
    this.darkV = damp(this.darkV, g.st.dark, 3, dt); this.stillV = damp(this.stillV, still, 4, dt); this.warmV = damp(this.warmV, warm, 2, dt); this.oddV = damp(this.oddV, odd, 6, dt);
    const z = v => (v < 0.005 ? 0 : v);
    Gr.uShift.value.set(z(this.stillV), z(warp * Math.max(0.15, mo)), z(this.oddV * Math.max(0.3, fl)), z(this.warmV));
    if (g.st.gas) Gr.uEdge.value.setRGB(0.1, 0.35, 0.05); else if (g.L.id === 'vogon') Gr.uEdge.value.setRGB(0.25, 0.4, 0.02); else Gr.uEdge.value.setRGB(0.5, 0.03, 0.05);
    Gr.uFx.value.set(G?.kind === 'fly' && G.boosting ? 0.04 * mo : 0, edge * Math.max(0.3, fl), this.flashV * fl * 0.6, clamp(Math.max(fade, this.darkV * (g.st.dark >= 1 ? 1 : 0.88), this.dip), 0, 1));
    Gr.uFx2.value.y = blur * mo;
    Gr.uDof.value.set(this.dofAt, this.dof);
    R.render(dt, this.out || (this.cine && this.camAt.distanceTo(this.focus) > 15) ? this.camAt : this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
