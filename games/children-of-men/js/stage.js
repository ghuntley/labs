// Puts the director's scene on screen: bodies, props, lights and the camera.
import * as THREE from './gfx/three.js';
import { propMesh, carMesh, loadProps } from './gfx/view.js';
import { loadRig, loadActor, trimActors, infantHead, Actor, Animal } from './gfx/actor.js';
import { pack, forget, cached, resident } from './gfx/assets.js';
import { gather, reach } from './gfx/sight.js';
import { pothole, targetCard } from './gfx/materials.js';
import { thickets } from './gfx/flora.js';
import { T } from './core/tuning.js';
import { MOODS, faceOf } from './core/moods.js';
import { clamp, damp, dampAngle, wrap, dist2 } from './core/world.js';
import { ACT } from './net.js';

const ANIMALS = /^(deer|duck|goose|dog|sheep)$/;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const H = Math.PI / 2;
// In the T-pose the right hand points along -X with the thumb toward +Z.
const GRIP = {
  revolver: { bone: 'handR', off: [-0.125, -0.03, 0.02], rot: [H, 0, -H, 'ZXY'], clasp: 1.25 },
  flashlight: { bone: 'handR', off: [-0.07, -0.04, 0], rot: [0, -H, 0], clasp: 1.1 },
  torch: { bone: 'handR', off: [-0.07, -0.03, 0], rot: [H, 0, 0], clasp: 1.3 },
  club: { bone: 'handR', off: [-0.07, -0.03, 0], rot: [H, 0, 0], clasp: 1.3 },
  book: { bone: 'handR', off: [-0.08, -0.04, 0.03], rot: [0, -H, 0] },
  baby: { bone: 'upperChest', off: [0.0, -0.14, 0.24], rot: [-0.4, H + 0.3, 0.35, 'YXZ'], s: 0.85 },
  bundle: { bone: 'upperChest', off: [0.01, -0.13, 0.22], rot: [-0.4, H + 0.25, 0, 'YXZ'], s: 0.85 },
};
const THEN = { shoot: 'aim', getup: 'idle', swing: 'idle', hit: 'idle', shrug: 'idle', wave: 'idle', yes: 'idle', knock: 'idle', pick: 'idle', eat: 'idle' };
const LOOPING = /^(harvest|reach)$/;
const CALM = /^(idle|idle2|look|arms|listen|proud|think|nervous|sad|angry)$/;
const PEER_MODELS = ['miriam', 'luke', 'gascoigne', 'rolf', 'julian'];

export function modelsIn(sc) {
  const s = new Set([typeof sc.me === 'string' || !sc.me ? 'theo' : sc.me[0]]);
  for (const id in sc.cast) { s.add(sc.cast[id].model); if (sc.cast[id].hold === 'baby') s.add('infant'); }
  for (const st of sc.steps) {
    for (const id in st.cast || {}) { s.add(st.cast[id][0]); if (st.cast[id][3]?.hold === 'baby') s.add('infant'); }
    for (const id in st.model || {}) s.add(st.model[id]);
    if (Object.values(st.hold || {}).includes('baby')) s.add('infant');
    for (const g of st.guards || []) s.add(g.model || 'ssp');
  }
  return [...s];
}
let ahead = null;
export const preload = sc => { ahead = sc; return Promise.all([pack(`sets/${sc.set}.bin`), loadRig(), ...modelsIn(sc).map(loadActor)]); };

// The story runs from January to March, then through October.
const seasonOf = n => !n ? null : n >= 20 ? 'autumn' : n >= 15 ? 'spring' : 'winter';

let beamGeo, coneGeo, beamMat;
function beam(len, r, color, k) {
  if (!beamGeo) {
    beamGeo = new THREE.CylinderGeometry(0.03, 1, 1, 20, 1, true); beamGeo.translate(0, -0.5, 0); beamGeo.rotateX(-H);
    beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() } },
      vertexShader: 'varying float vL; varying float vF; void main(){ vL = position.z; vec4 mv = modelViewMatrix * vec4(position,1.); vF = abs(dot(normalize(normalMatrix*normal), normalize(-mv.xyz))); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uC; varying float vL; varying float vF; void main(){ float a = (1.-vL)*(1.-vL)*vF*vF; gl_FragColor = vec4(uC*a,1.); }' });
  }
  const m = beamMat.clone(); m.uniforms.uC.value = new THREE.Color(color).multiplyScalar(k);
  const o = new THREE.Mesh(beamGeo, m); o.scale.set(r, r, len); o.renderOrder = 7; o.userData.k = k; return o;
}
function cone(len, deg) {
  if (!coneGeo) { // what a guard can see, fading with distance and toward its edges
    coneGeo = new THREE.RingGeometry(0.001, 1, 24, 6, -H - deg * Math.PI / 360, deg * Math.PI / 180); coneGeo.rotateX(-H);
    const p = coneGeo.attributes.position, c = new Float32Array(p.count * 3), half = deg * Math.PI / 360;
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), a = Math.abs(Math.atan2(p.getX(i), p.getZ(i))) / half; c.fill((1 - 0.75 * r * r) * (1 - 0.6 * a ** 4), i * 3, i * 3 + 3); }
    coneGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const o = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0xffd890, vertexColors: true, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  o.scale.setScalar(len); o.renderOrder = 4; return o;
}
let holeGeo, holeMat;
const v3s = V();

export class Stage {
  constructor(view) {
    this.v = view; this.opts = { shake: 1, flash: 1, motion: 1 };
    this.figs = {}; this.props = {}; this.fires = {}; this.peers = new Map(); this.assets = {}; this.extra = [];
    this.yaw = 0; this.pitch = 0.18; this.zoom = 1; this.dist = 3; this.trauma = 0; this.flashV = 0; this.fade = 1; this.fadeIn = 0;
    this.pos = V(); this.at = V(); this.pivot = V(); this.fov = T.fovDeg; this.shot = null; this.shotN = 0; this.cine = null; this.idleLook = 9; this.level = null;
    this.onCue = null;
  }

  // ------------------------------------------------------------ building
  async load(d) {
    const sc = d.sc; this.d = null;
    const ids = modelsIn(sc);
    if (ahead === sc) ahead = null;
    for (const id in this.figs) this.figs[id].f.dispose(); for (const g of this.peers.values()) g.f?.dispose();
    this.v.clear();
    for (const id of trimActors([...ids, ...(ahead ? modelsIn(ahead) : []), ...PEER_MODELS], this.v.q.mat > 2 ? 24 : this.v.q.mat > 1 ? 14 : 12)) delete this.assets[id];
    for (const k of cached('sets/')) if (k !== `sets/${sc.set}.bin` && k !== `sets/${ahead?.set}.bin`) forget(k);
    const [, , list] = await Promise.all([loadProps([sc, d.props, Object.values(d.cast || {}).map(a => a.hold), ['rover', 'van', 'car2', 'heli', 'rotor', 'wheel', ...Object.keys(GRIP)]]), loadRig(), Promise.all(ids.map(loadActor))]);
    ids.forEach((id, i) => { this.assets[id] = list[i]; });
    await this.v.load(sc.set, d.look || sc.look, { inside: sc.inside, season: sc.season, frost: sc.frost, sun: sc.sun, mem: sc.mem, weather: sc.weather, out: sc.mem ? null : seasonOf(d.ch?.n) });
    this.figs = {}; this.props = {}; this.fires = {}; this.peers = new Map(); this.extra = []; this.car = null; this.fill = null; this.seen = null; this.bushes = thickets(this.v.set.d.trees); this.propN = 0; this.torchK = undefined; this.actFor = null; this.sweeper = null; this.shot = null; this.cutFor = null; this.trauma = 0; this.flashV = 0;
    this.d = d; this.lookName = d.look || sc.look; this.fade = d.fadeTo || 0; this.fadeIn = 1; this.snap = true; this.yaw = d.camYaw; this.pitch = d.w.indoor ? 0.12 : 0.16; this.stepT = 0; this.partner = null;
    for (const t in this.v.set.tagged) this.tag(t, d.tags.has(t));
    for (const id in d.cast) this.figure(d.cast[id]);
    for (const id in d.props) this.prop(d.props[id]);
    for (const id in d.fires) this.fire(id, d.fires[id]);
    Object.assign(this.v.grade, { fade: 1, flash: 0, hurt: 0, dof: 0, bars: 0 });
  }
  unload() { this.d = null; this.v.clear(); this.figs = {}; this.props = {}; this.peers = new Map(); }

  make(model) {
    const a = this.assets[model]; if (!a) return null;
    const f = ANIMALS.test(model) ? new Animal(a, model) : new Actor(a, model);
    this.v.dyn.add(f.root); return f;
  }
  figure(a) {
    this.unfigure(a.id);
    const f = this.make(a.model); if (!f) return;
    const g = this.figs[a.id] = { f, a, model: a.model, anim: null, hold: null, mood: undefined, animal: ANIMALS.test(a.model), head: V(), t: Math.random() * 5 };
    if (a.scale) f.root.scale.setScalar(a.scale);
    if (a.guard) { g.cone = cone((a.guard.sight || T.guardSightM) * 0.8, T.guardFovDeg); this.v.dyn.add(g.cone); }
    this.place(g); f.update(0.016);
  }
  unfigure(id) {
    const g = this.figs[id]; if (!g) return;
    this.hold(g, null); g.f.root.removeFromParent(); g.f.dispose();
    if (g.cone) { g.cone.removeFromParent(); g.cone.material.dispose(); }
    delete this.figs[id];
  }
  place(g) { const b = g.a.b; g.f.root.position.set(b.x, b.y + (g.a.dy || 0), b.z); g.f.root.rotation.y = b.ry; }
  hold(g, name) {
    if (g.animal) return;
    if (g.flame) { this.v.fx.remove(g.flame); g.flame = null; }
    if (g.light) { this.v.removeLight(g.light); g.light = null; }
    if (g.beam) { g.beam.removeFromParent(); g.beam.material.dispose(); g.beam = null; }
    g.hold = name; g.f.hold('h', null); g.f.hold('h2', null); g.f.setOverlay(null); g.f.clasp = 0;
    if (!name) return;
    const G = GRIP[name] || GRIP.book, m = propMesh(name, { shadow: false });
    g.f.hold('h', m, G.bone, G.off, G.rot.slice(0, 3)); if (G.rot[3]) m.rotation.set(...G.rot); if (G.s) m.scale.setScalar(G.s); g.f.clasp = G.clasp || 0;
    if (name === 'revolver' && g.a.anim === 'aimUp') { const o = g.f.hold('h2', propMesh(name, { shadow: false }), 'handL', [-G.off[0], G.off[1], G.off[2]]); o.rotation.set(H, 0, H, 'ZXY'); }
    if (name === 'torch') { g.f.setOverlay('torch'); g.flame = this.v.fx.add({ k: 'torch', p: [0, -100, 0] }); g.light = this.v.addLight([0, -100, 0], '#ff8a3a', 0.7, 9); }
    if (name === 'flashlight') { g.beam = beam(8, 1.4, '#ffe8c0', 0.1); this.v.dyn.add(g.beam); if (!g.a.guard) g.light = this.v.addLight([0, -100, 0], '#ffe2b8', 0.4, 8, 'lamp'); }
    if (name === 'baby' && this.assets.infant) { g.infant = infantHead(this.assets.infant); m.add(g.infant); } else g.infant = null;
    if (name === 'baby' || name === 'bundle') g.f.setOverlay('cradle');
  }
  prop(p) {
    this.unprop(p.id);
    const m = propMesh(p.model); m.position.set(p.x, p.y, p.z); m.rotation.set(p.rx || 0, p.ry, p.rz || 0, 'YXZ'); if (p.s) m.scale.setScalar(p.s);
    this.v.dyn.add(m); this.props[p.id] = m; this.propN++;
  }
  unprop(id) { this.props[id]?.removeFromParent(); delete this.props[id]; this.propN++; }
  fire(id, f) {
    const o = this.fires[id]; if (o) { this.v.fx.remove(o.e); this.v.removeLight(o.l); delete this.fires[id]; }
    if (!f) return;
    const car = f.s > 1.5 && Object.values(this.d?.props || {}).find(p => /_s$/.test(p.model) && dist2(p, f) < 1.5);
    const e = car ? this.v.fx.add({ k: 'blaze', p: [car.x, car.y, car.z], ry: car.ry, s: f.s }) : this.v.fx.add({ k: f.s > 1.5 ? 'bonfire' : 'fire', p: [f.x, f.y + 0.15, f.z], s: f.s });
    this.fires[id] = { e, l: this.v.addLight([f.x, f.y + 0.8 * f.s, f.z], '#ff8a3a', 1.2 * Math.sqrt(f.s), 8 + 5 * f.s) };
  }
  tag(t, on) { for (const g of this.v.set?.tagged[t] || []) g.visible = on; this.v.fx.tag(t, on); }

  // ------------------------------------------------------------ events
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  flash(k) { this.flashV = Math.max(this.flashV, k); }
  burst([kind, at, s = 1]) {
    const d = this.d; if (!d) return;
    let p;
    if (typeof at === 'string' && at[0] === '$') { const g = this.figs[d.who(at.slice(1))?.id]; if (!g) return; p = g.animal ? g.head.clone() : g.f.bonePos('handR'); }
    else { const q = d.pos(at); p = V(q.x, q.y + ({ glass: 1.2, petals: 1.4, glint: 1.2, paper: 1 }[kind] ?? 0.1), q.z); }
    this.v.fx.burst(kind, p, kind === 'petals' ? 60 : kind === 'muzzle' ? 1 : 16 * s, s);
    if (kind === 'muzzle') this.flash(0.12);
  }
  handle(e, x) {
    const d = this.d; if (!d) return;
    switch (e) {
      case 'prop': this.prop(x); break;
      case 'unprop': this.unprop(x); break;
      case 'fire': this.fire(x[0], x[1]); break;
      case 'tag': this.tag(x[0], x[1]); break;
      case 'recast': this.figure(x); break;
      case 'uncast': this.unfigure(x); break;
      case 'shake': this.shake(x); break;
      case 'flash': this.flash(x); break;
      case 'burst': this.burst(x); break;
      case 'cam': this.shot = null; this.cutFor = null; this.camT = 0; if (!x) this.snap = true; break;
      case 'look': this.relight(x); break;
      // cuts wait until the bodies stand where the script has just put them
      case 'line': this.cutFor = x; break;
      case 'ask': this.cutFor = { who: d.dlg.who, ask: true }; break;
      case 'retry': case 'pass': this.snap = true; this.yaw = d.camYaw; this.shot = null; this.cutFor = null; break;
      case 'step': this.enterStep(x); break;
      case 'done': this.leaveStep(); break;
      case 'use': if (!x.remote) { const g = this.figs.me; if (g && (d.step.take || x.it.take)) { g.once = 'pick'; g.onceT = 0.7; } this.v.fx.burst('glint', [x.it.p.x, x.it.p.y + 1, x.it.p.z], 8); } break;
      case 'answer': if (x.q === 0) { this.v.grade.hurt = 0.5; this.shake(0.15); } break;
      case 'ch': this.challenge(x); break;
    }
  }
  relight(name) { this.lookName = name; return this.v.relight(name); }
  enterStep(st) {
    const d = this.d; this.leaveStep();
    if (st.k === 'drive') {
      const lit = !!this.v.look.lamps; this.car = carMesh(st.car || 'rover', lit); this.v.dyn.add(this.car);
      holeGeo ||= new THREE.CircleGeometry(1.15, 20).rotateX(-H); holeMat ||= pothole();
      for (const h of d.ch_.hazards) { const m = new THREE.Mesh(holeGeo, holeMat); m.receiveShadow = true; m.position.set(h.x, d.w.height(h.x, h.z) + 0.09, h.z); m.scale.set(h.r, 1, h.r * 0.8); m.rotation.y = h.s; this.v.dyn.add(m); this.extra.push(m); }
      this.snap = true; this.yaw = d.me.b.ry;
    }
    if (st.k === 'aim') {
      if (st.prop) for (const t of d.ch_.targets) { const m = propMesh(st.prop); m.position.set(t.x, t.y, t.z); m.lookAt(d.me.b.x, t.y, d.me.b.z); m.scale.setScalar(1.5); for (const c of m.children) { c.material = (this.cardMat ||= targetCard()); c.castShadow = false; } t.mesh = m; this.v.dyn.add(m); this.extra.push(m); }
      this.snap = true;
    }
    if (st.k === 'hide') {
      if (st.kind === 'heli') { this.sweeper = new THREE.Group(); this.sweeper.add(propMesh('heli')); const r = propMesh('rotor'); r.position.y = 3.3; this.sweeper.add(r); this.sweeper.userData.rotor = r; }
      else this.sweeper = carMesh('van', true);
      this.sweeper.visible = false; this.v.dyn.add(this.sweeper); this.sweepT = 0;
    }
    if (st.k === 'act' && st.grip) { const [name, tilt = 0, drop = 0.05] = [].concat(st.grip); this.grip = propMesh(name, { shadow: false }); this.grip.userData.tilt = tilt; this.grip.userData.drop = drop; this.v.dyn.add(this.grip); this.extra.push(this.grip); }
    if (st.k === 'choose') this.cutFor = { who: '', ask: true };
    if (['go', 'explore', 'stealth', 'follow', 'surf', 'hide'].includes(st.k)) {
      if (this.shot) { this.shot = null; this.yaw = d.me.b.ry; this.blend = 1; this.faceGoal(); }
      else if (d.stT === 0 && (this.snap || d.sceneT < 0.5 || this.placed)) { this.yaw = d.camYaw; this.faceGoal(); }
    }
    if (st.k !== 'do') this.placed = false;
    else if (st.place?.me || st.place?.theo) this.placed = true;
  }
  // Begin a walk looking the way it goes.
  faceGoal() {
    const d = this.d, b = d.me.b, m = d.markers?.()[0]; if (!m || d.step.k === 'explore' && d.w.indoor) return;
    if (dist2(m, b) < 4) return;
    const to = d.w.path(b, m).find(p => dist2(p, b) > 3) || m;
    this.yaw = d.camYaw = Math.atan2(to.x - b.x, to.z - b.z);
    if (d.me.anim === 'idle' && !d.me.seated) b.ry = this.yaw;
  }
  leaveStep() {
    for (const m of this.extra) m.removeFromParent(); this.extra = []; this.grip = null;
    if (this.sweeper) { this.sweeper.removeFromParent(); this.sweeper = null; }
    if (this.car) { this.car.removeFromParent(); this.car = null; this.snap = true; }
  }
  challenge({ e, d: x }) {
    const d = this.d, st = d.step, g = this.figs.me, b = d.me.b;
    if (st.k === 'act' && (e === 'hit' || e === 'perfect' || e === 'push')) { if (st.burst) this.burst(st.burst); if (g) { g.kick = 1; if (st.stroke && !(g.onceT > 0.25)) { g.once = st.stroke; g.onceT = 0.55; g.anim = '-'; } } if (e === 'perfect') this.v.fx.burst('glint', [b.x, b.y + 1.3, b.z], 10); }
    if (st.k === 'act' && e === 'miss') this.shake(0.2);
    if (st.k === 'aim' && (e === 'hit' || e === 'miss')) {
      if (g) { this.v.fx.burst('muzzle', g.f.bonePos('handR'), 1); g.f.play('shoot', 0.03, { restart: true }); g.recoil = 0.12; }
      this.shake(0.3); this.flash(0.08);
      if (x) { this.v.fx.burst(st.prop ? 'paper' : 'dust', [x.x, x.y, x.z], 12); if (x.mesh) x.mesh.visible = false; }
    }
    if (e === 'bump') { this.shake(0.6); this.v.fx.burst('dust', [x.x, b.y + 0.2, x.z], 10, 1.5); }
    if (e === 'reset') this.snap = true;
    if (e === 'struck' || e === 'braced') { this.v.fx.burst('splash', [b.x, b.y + 0.8, b.z], e === 'struck' ? 40 : 20, 1.5); this.shake(e === 'struck' ? 0.6 : 0.25); }
  }

  // ------------------------------------------------------------ per frame
  look(dx, dy) { if (dx || dy) { this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, T.pitchMinRad, T.pitchMaxRad); this.idleLook = 0; } }

  update(dt, peers = []) {
    const d = this.d; if (!d) return;
    for (const id in d.cast) { const a = d.cast[id]; let g = this.figs[id]; if (!g || g.model !== a.model) { this.figure(a); g = this.figs[id]; } if (g) { g.a = a; this.animate(g, dt); } }
    for (const id in this.figs) if (!d.cast[id]) this.unfigure(id);
    if (this.cutFor) { const l = this.cutFor; this.cutFor = null; if (d.dlg) this.cut(l); }
    for (const id in d.props) { const p = d.props[id], m = this.props[id]; if (m) { m.position.set(p.x, p.y, p.z); if (p.glide) this.seen = null; } }
    if (d.look && d.look !== this.lookName) this.relight(d.look);
    this.vehicles(dt); this.company(peers, dt); this.camera(dt); this.lights(dt); this.seat();
    const G = this.v.grade;
    this.fadeIn = Math.max(0, this.fadeIn - dt * 1.6);
    const rate = d.slowFade ? 0.4 : 2.5; this.fade += clamp((d.fadeTo || 0) - this.fade, -rate * dt, rate * dt);
    G.fade = Math.max(this.fade, this.fadeIn);
    this.flashV = Math.max(0, this.flashV - dt * 3); G.flash = this.flashV * this.opts.flash * 0.6;
    const c = d.ch_, danger = d.step?.k === 'stealth' && c ? c.alert * 0.6 : d.step?.k === 'hide' && c ? c.exposed * 0.7 : 0;
    G.hurt = damp(G.hurt, danger, danger > G.hurt ? 8 : 2.5, dt);
    const cine = !!d.dlg && d.dlg.kind !== 'card' || !!d.cam;
    G.bars = damp(G.bars, cine && this.v.cam.aspect > 1.3 && !this.noBars ? 0.07 : 0, 4, dt);
    // in play only the far distance softens, and nothing does while aiming or driving
    const play = !this.shot && !this.cine && !d.sc.noBody && !['aim', 'drive'].includes(d.step?.k) && this.v.q.mat > 1 && !this.v.indoor;
    const want = this.shot?.dof || (play ? T.playDof : 0);
    if (this.shot || play) {
      const near = this.shot ? 1 : 0; if (G.nearDof !== near) { G.dof = 0; G.nearDof = near; }
      G.dead = this.shot ? 0.08 : T.playDofDead;
      G.focus = this.shot ? this.pos.distanceTo(this.at) : this.pos.distanceTo(v3s.set(d.me.b.x, d.me.b.y + 1.2, d.me.b.z)) + T.playDofAheadM;
    }
    G.dof = damp(G.dof, want, 5, dt);
  }

  speaking() {
    const d = this.d;
    if (d.dlg?.kind === 'say') return d.dlg.t < d.dlg.dur ? { a: d.dlg.speaker, l: d.dlg.cur } : { a: null, l: d.dlg.cur, on: d.dlg.speaker };
    if (d.overCur && !d.dlg) return { a: d.who(d.overCur.who), l: d.overCur };
    return { a: null };
  }

  animate(g, dt) {
    const d = this.d, a = g.a, f = g.f, b = a.b;
    f.root.visible = !a.hidden; if (g.cone) g.cone.visible = !a.hidden;
    if (a.hidden) { if (g.flame) g.flame.on = false; if (g.light) g.light.off = true; if (g.beam) g.beam.visible = false; return; }
    const jumped = g.f.root.position.distanceToSquared(v3s.set(b.x, b.y + (a.dy || 0), b.z)) > 0.25;
    this.place(g); g.t += dt;
    const far = this.v.cam.position.distanceToSquared(f.root.position);
    if (g.animal) {
      f.speed = a.orbit ? 1 : b.speed; f.graze = damp(f.graze, b.speed < 0.1 && Math.sin(g.t * 0.3) > 0 ? 1 : 0, 2, dt);
      f.update(dt); g.head.set(b.x, b.y + f.hipY * 1.3, b.z); return;
    }
    const sp = this.speaking(), talking = sp.a === a;
    let want = a.anim, moving = b.speed > 0.15 && !a.orbit;
    const holdName = a.hold || (a.isMe && d.step?.k === 'aim' ? 'revolver' : null);
    if (holdName !== g.hold) this.hold(g, holdName);
    if (g.recoil > 0 && (g.recoil -= dt) <= 0 && f.name === 'shoot') f.play('aim', 0.25);
    if (g.onceT > 0) { g.onceT -= dt; if (g.onceT <= 0 || moving) g.once = null; }

    // a feeling shows in full while it is spoken, lingers, and then settles
    const moodName = talking && sp.l.mood ? sp.l.mood : a.mood;
    if (moodName !== g.mood) { g.moodT = 0; g.spoke = false; }
    if (talking) { g.moodT = 0; g.spoke = true; } else g.moodT += dt;
    const held = g.spoke && g.moodT > T.faceLingerSec ? 0.45 : 1;
    if (moodName !== g.mood || held !== g.held) {
      g.mood = moodName; g.held = held; const F = faceOf(moodName); for (const k in F) F[k] *= held; f.setMood(F);
      f.jaw = MOODS[moodName]?.[4] ?? 1;
      if (this.snap || this.cutFor || g.anim === null) f.settleFace();
    }
    f.talking = talking; f.lips = talking ? this.level : null;

    if (a.isMe) {
      const st = d.step;
      f.gait = d.sneak ? 'sneak' : d.w.depth(b.x, b.z) > 0.5 ? 'walk' : d.gait || 'walk';
      if (d.free && want === 'idle' || want === 'wade' && moving) {
        if (d.sneak && !moving) want = 'sneakIdle';
        else if (st?.k === 'hide' && d.ch_?.covered && d.ch_.phase !== 'calm' && !moving) want = 'sneakIdle';
        else if (st?.k === 'surf' && d.ch_?.braced) want = 'push';
        else want = 'move';
      }
      f.lean = clamp(b.turn * T.leanPerRadPerSec, -T.maxLeanRad, T.maxLeanRad) * (moving ? 1 : 0);
    } else if (moving) { want = 'move'; f.gait = d.w.depth(b.x, b.z) > 0.5 ? 'walkSlow' : 'walk'; }
    // dancers going round in a ring prance on their own feet
    let speed = b.speed; f.prance = null;
    if (a.orbit && /dance|jig|cheer/.test(want)) { const o = a.orbit; speed = Math.abs(o[4]) * (o[2] + o[3]) / 2; f.prance = (g.seed ??= (this.seeds = (this.seeds || 0) + 1)); want = 'move'; f.gait = 'prance'; }
    if (g.once && (want === 'move' || CALM.test(want) || a.isMe && d.step?.stroke)) want = g.once;
    else if (want === 'move' && !moving && talking && !a.isMe) want = 'idle';
    if (talking && d.dlg) {
      if (CALM.test(want) || want === 'move' && !moving) want = (MOODS[sp.l.mood] || MOODS.calm)[2];
      else if (want === 'sit') want = 'sitTalk';
    } else if (d.dlg?.kind === 'say' && want === 'idle' && sp.a && dist2(b, sp.a.b) < 6) want = /sad|grief/.test(sp.l.mood || '') ? 'sad' : 'listen';
    if (want === 'wade' && !moving) want = 'idle';
    if (want === 'move') f.move();
    else if (want !== g.anim) {
      const first = g.anim === null;
      f.play(want, first || this.snap || jumped ? 0 : g.once && d.step?.stroke ? 0.12 : 0.3, { then: THEN[want] || null, restart: !!g.once });
      if (want === 'shoot') g.recoil = 0.15;
      if (first && f.cur && !f.cur.loop && !f.then) f.t = f.cur.dur;
    } else if (LOOPING.test(want) && f.done) f.play(want, 0.3, { restart: true });
    g.anim = want;
    f.speed = speed;
    if (g.kick > 0.01) { g.kick = damp(g.kick, 0, 10, dt); f.pitchLean = g.kick * 0.08; } else f.pitchLean = 0;

    // eyes on whoever is speaking
    let look = null;
    const focus = sp.a || sp.on;
    if (d.dlg && !moving && !a.eyes && !/lie|fall|pray|slump|bow|read|aim/.test(want)) {
      let o = focus && focus !== a ? focus : null;
      if (!o) o = a.isMe ? this.partner : d.me;
      if (o && o !== a && !o.hidden && this.figs[o.id] && dist2(o.b, b) < 12) look = this.figs[o.id].head;
    } else if (!a.isMe && !moving && CALM.test(a.anim) && !a.guard && dist2(b, d.me.b) < 4) look = this.figs.me?.head;
    else if (a.isMe && d.focusItem && !moving) look = (g.li ||= V()).set(d.focusItem.p.x, d.focusItem.p.y + 1.1, d.focusItem.p.z);
    // whoever cradles a child looks down at it between words
    if (g.hold === 'baby' && !talking && f.props.h) { look = f.props.h.localToWorld((g.li ||= V()).set(0, 0.05, 0.19)); look.x += Math.sin(b.ry) * 0.5; look.z += Math.cos(b.ry) * 0.5; look.y -= 0.25; }
    if (g.infant) { // the child stirs in its sleep
      const t = g.t, stir = Math.max(0, Math.sin(t * 0.7) - 0.3);
      g.infant.rotation.set(Math.sin(t * 1.3) * 0.05, Math.sin(t * 0.9) * 0.12 + stir * 0.2 * Math.sin(t * 3), 0);
      const br = 1 + 0.015 * Math.sin(t * 4); f.props.h.scale.set(GRIP.baby.s * br, GRIP.baby.s * br, GRIP.baby.s);
    }
    f.look = look || null; f.eyesShut = !!a.eyes || a.anim === 'fall';

    // distant extras update less often
    g.acc = (g.acc || 0) + dt;
    if (far < 900 || a.isMe || g.acc > 0.06 || this.snap || this.cutFor) { f.update(Math.min(g.acc, 0.2)); g.acc = 0; f.root.updateMatrixWorld(true); f.bonePos('head', g.head); g.head.y += 0.08; }
    if (g.flame || g.beam || g.light) {
      const m = f.props.h, p = m ? m.localToWorld(V(0, g.flame ? 0.5 : 0, g.flame ? 0 : 0.15)) : g.head;
      if (g.flame) { g.flame.on = true; g.flame.p = [p.x, p.y, p.z]; }
      if (g.light) { g.light.off = false; g.light.p = g.flame ? [p.x + Math.sin(b.ry) * 0.25, p.y + 0.35, p.z + Math.cos(b.ry) * 0.25] : [b.x + Math.sin(b.ry) * 2.2, b.y + 2.1, b.z + Math.cos(b.ry) * 2.2]; }
      if (g.beam) { const talk = (!!d.dlg || d.step?.k === 'act') && !g.a.guard; g.beam.visible = !talk; g.beam.position.copy(p); g.beam.lookAt(b.x + Math.sin(b.ry) * 6, b.y, b.z + Math.cos(b.ry) * 6); if (m) m.visible = !talk; }
    }
    if (this.grip && a.isMe) { // something carried upright in the hand for the length of a task
      const m = this.grip, c = d.ch_; f.bonePos('handR', m.position); m.position.x += Math.sin(b.ry) * 0.07; m.position.z += Math.cos(b.ry) * 0.07; m.position.y -= m.userData.drop;
      m.rotation.set(m.userData.tilt * (c?.v > 0 ? 1 : 0.3), b.ry, 0, 'YXZ');
    }
    if (g.cone) { g.cone.position.set(b.x, b.y + 0.08, b.z); g.cone.rotation.y = b.ry; const k = clamp(a.guard.alert, 0, 1); g.cone.material.color.setRGB(1, 0.85 - k * 0.75, 0.55 - k * 0.5); g.cone.material.opacity = 0.07 + k * 0.2; }
  }

  vehicles(dt) {
    const d = this.d, c = d.ch_, st = d.step;
    if (this.car && c?.car) {
      const k = c.car, m = this.car, fx = Math.sin(k.ry) * 1.4, fz = Math.cos(k.ry) * 1.4;
      m.position.set(k.x, k.y, k.z); m.rotation.order = 'YXZ'; m.rotation.y = k.ry;
      m.rotation.x = damp(m.rotation.x, -Math.atan2(d.w.height(k.x + fx, k.z + fz) - d.w.height(k.x - fx, k.z - fz), 2.8), 10, dt);
      m.rotation.z = damp(m.rotation.z, k.steer * k.v * 0.002, 6, dt);
      m.userData.wheels.forEach((w, i) => { w.children[0].rotation.x += k.v * dt / m.userData.car.r; if (i < 2) w.rotation.y = -k.steer * 0.4; });
      if (k.off && Math.abs(k.v) > 5 && Math.random() < dt * 20) this.v.fx.burst('dust', [k.x - fx, k.y + 0.2, k.z - fz], 1, 1.5);
    }
    if (this.sweeper && c && st?.k === 'hide') {
      const on = c.phase !== 'calm', m = this.sweeper, b = d.me.b;
      if (on && !m.visible) { this.sweepT = 0; this.sweepAt = { x: b.x, z: b.z, y: b.y }; }
      m.visible = on; if (!on) return;
      this.sweepT += dt; const total = (st.warn || T.sweepWarnSec) * c.ease + T.sweepSec, u = this.sweepT / total, S = this.sweepAt;
      if (st.kind === 'heli') { m.position.set(S.x - 90 + u * 180, S.y + 32, S.z + 10); m.rotation.set(0.12, H, 0, 'YXZ'); m.userData.rotor.rotation.y += dt * 25; }
      else { const z = S.z + 110 - u * 200; m.position.set(1.5, d.w.height(1.5, z), z); m.rotation.y = Math.PI; }
    }
  }

  lights(dt) {
    const d = this.d, s = this.v.spot, c = d.ch_, b = d.me.b;
    s.intensity = 0;
    if (this.car && c?.car && this.v.look.lamps) {
      const k = c.car, fx = Math.sin(k.ry), fz = Math.cos(k.ry);
      s.position.set(k.x + fx * 2, k.y + 1, k.z + fz * 2); s.target.position.set(k.x + fx * 25, k.y - 1, k.z + fz * 25); s.intensity = 220; s.distance = 90; s.angle = 0.55;
    } else if (this.sweeper?.visible) {
      const m = this.sweeper.position;
      if (d.step.kind === 'heli') { s.position.copy(m); s.target.position.set(b.x + Math.sin(this.sweepT * 2) * 4, b.y, b.z); s.intensity = 900; s.distance = 120; s.angle = 0.16; }
      else { s.position.set(m.x, m.y + 1, m.z - 2.5); s.target.position.set(m.x, m.y - 1, m.z - 30); s.intensity = 300; s.distance = 90; s.angle = 0.5; }
    } else if (d.torch) {
      const fx = Math.sin(b.ry), fz = Math.cos(b.ry);
      // ease off when someone stands close in the beam, and lower it in conversation
      let near = 9;
      for (const id in d.cast) { const o = d.cast[id]; if (o.isMe || o.hidden) continue; const x = o.b.x - b.x, z = o.b.z - b.z, t = x * fx + z * fz; if (t > 0.3 && t < near && Math.abs(x * fz - z * fx) < 0.6 + t * 0.45) near = t; }
      const want = d.dlg || d.step?.k === 'act' ? 0 : T.torchPower * clamp((near / 8) ** 1.2, 0.2, 1);
      this.torchK = this.snap || this.torchK === undefined ? want : damp(this.torchK, want, 6, dt);
      s.position.set(b.x + fx * 0.4, b.y + 1.6, b.z + fz * 0.4); s.target.position.set(b.x + fx * 9, b.y, b.z + fz * 9); s.intensity = this.torchK; s.distance = 40; s.angle = 0.5;
    }
    // at night a soft light from beside the lens keeps faces readable
    const L = this.v.look, dark = L?.night && !this.v.indoor && (d.dlg || d.step?.k === 'act') && !this.cine;
    if (dark) {
      this.fill ||= this.v.addLight([0, 0, 0], '#c8d4ff', 0, 7, 'fill');
      const f = this.fill, sub = this.shot?.who || d.me, h = this.headOf(sub), to = V(this.pos.x - h.x, 0, this.pos.z - h.z), n = Math.min(2.2, to.length()); to.normalize();
      f.off = false; f.p = [h.x + to.x * n - to.z * 0.9, h.y + 0.9, h.z + to.z * n + to.x * 0.9]; f.i = d.torch || this.shot ? T.nightFill : T.nightFill * 0.7;
    } else if (this.fill) this.fill.off = true;
  }

  // Contact shadows beneath everyone standing near the camera.
  seat() {
    const C = this.v.contacts, d = this.d, cam = this.v.cam.position; C.begin();
    if (this.v.q.mat) {
      const k = T.contactShadow * (this.v.indoor ? 1 : this.v.look.night ? 0.8 : this.v.q.shadow ? 0.75 : 1);
      for (const id in this.figs) {
        const g = this.figs[id], r = g.f.root; if (!r.visible || g.a.hidden || r.position.distanceToSquared(cam) > 1600) continue;
        const b = g.a.b; if (d.w.depth(b.x, b.z) > 0.05 || (g.a.dy || 0) > 0.3) continue;
        const y = r.position.y, s = r.scale.x;
        if (g.animal) { const h = g.f.hipY; C.add(b.x, y, b.z, h * 1.3 + 0.2, h * 2.4 + 0.2, b.ry, k * 0.8); continue; }
        if (/lie|fall/.test(g.anim || '')) { C.add(b.x, y, b.z, 1.1 * s, 2.2 * s, b.ry, k * 0.8); continue; }
        if (g.anim === 'recline') continue; // resting on bedding
        C.add(b.x, y, b.z, 1.0 * s, 1.0 * s, 0, k * 0.7);
        if (r.position.distanceToSquared(cam) < 150 && !/sit/.test(g.anim || '')) for (const f of ['footL', 'footR']) {
          g.f.bonePos(f, v3s); const up = clamp(1 - (v3s.y - y - 0.1) / 0.25, 0, 1); if (up > 0) C.add(v3s.x, y, v3s.z, 0.3 * s, 0.42 * s, b.ry, k * up);
        }
      }
      for (const g of this.peers.values()) { const p = g.root.position; if (g.car) C.add(p.x, p.y, p.z, 2.6, 5.4, g.root.rotation.y, k); else C.add(p.x, p.y, p.z, 1, 1, 0, k * 0.7); }
      for (const m of [this.car, this.sweeper]) if (m?.visible && m.userData.car) { const c = m.userData.car; C.add(m.position.x, m.position.y + 0.04, m.position.z, c.W * 1.5, c.L * 1.3, m.rotation.y, Math.min(0.8, k * 1.4)); }
      for (const id in this.props) { const m = this.props[id]; if (/_s$/.test(m.name)) C.add(m.position.x, m.position.y + 0.03, m.position.z, 2.7, 5.6, m.rotation.y, Math.min(0.8, k * 1.3)); }
    }
    C.end();
  }

  company(peers, dt) {
    const seen = new Set();
    for (const p of peers) {
      if (p.act === ACT.hidden) continue;
      seen.add(p.id); let g = this.peers.get(p.id);
      const car = p.act === ACT.drive;
      if (g && g.car !== car) { g.root.removeFromParent(); g.f?.dispose(); this.peers.delete(p.id); g = null; }
      if (!g) {
        if (car) { const m = carMesh('car2', !!this.v.look.lamps); this.v.dyn.add(m); g = { root: m, car }; }
        else {
          const model = p.model || PEER_MODELS.filter(m => m !== this.d.me.model)[p.id % 4];
          if (!this.assets[model] || !resident(this.assets[model])) { loadActor(model).then(a => { if (!a.gone) this.assets[model] = a; }).catch(() => {}); continue; }
          const f = this.make(model); f.move(0); g = { f, root: f.root, car };
        }
        this.peers.set(p.id, g);
      }
      g.p = p; g.root.position.set(p.x, p.y, p.z); g.root.rotation.y = p.ry;
      if (g.f) {
        g.f.gait = p.act === ACT.sneak ? 'sneak' : 'walk'; g.f.speed = Math.min(p.speed, 6);
        if (p.wave > 0) { p.wave -= dt; g.f.play('wave'); } else if (p.act === ACT.sneak && p.speed < 0.2) g.f.play('sneakIdle'); else if (p.act === ACT.act) g.f.play('work'); else g.f.move();
        g.f.update(dt);
      }
    }
    for (const [id, g] of this.peers) if (!seen.has(id)) { g.root.removeFromParent(); g.f?.dispose(); this.peers.delete(id); }
  }

  // ------------------------------------------------------------ camera
  // A clear spot around a subject, preferring the given bearing.
  around(sub, bearing, dist, lift = 0, { keep = [], offs, face } = {}) {
    const w = this.d.w; let best = null;
    const tris = this.sight(sub, dist + 1), bushes = (this.bushes || []).filter(q => Math.hypot(q[0] - sub.x, q[1] - sub.z) < dist + q[2] + 1 && q[3] > sub.y - 0.3);
    for (const o of offs || [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3.1]) {
      const a = bearing + o, dx = Math.sin(a), dz = Math.cos(a);
      let r = w.ray(sub.x, sub.z, dx, dz, dist + 0.3, 1.3);
      if (tris.length) { const k = (dist + 0.3) / dist, far = reach(tris, sub, v3s.set(sub.x + dx * (dist + 0.3), sub.y + lift * k, sub.z + dz * (dist + 0.3))); if (far > 0.25) r = Math.min(r, far); }
      r = Math.max(0.4, r - 0.3);
      let score = r / dist - Math.abs(o) * 0.25;
      for (const q of bushes) { const px = q[0] - sub.x, pz = q[1] - sub.z, t = clamp(px * dx + pz * dz, 0.5, r + 0.4); if (Math.hypot(px - dx * t, pz - dz * t) < q[2]) score -= 0.8; }
      if (face !== undefined) score -= Math.max(0, Math.abs(wrap(a - face)) - 1.0) * 2.5; // never the back of the head
      for (const id in this.figs) {
        const g = this.figs[id]; if (g.a.hidden || keep.includes(g.a)) continue;
        const q = g.head.y !== 0 ? g.head : g.a.b; if (dist2(q, sub) < 0.3) continue;
        const px = q.x - sub.x, pz = q.z - sub.z, t = px * dx + pz * dz, off = Math.abs(px * dz - pz * dx);
        // anyone between the lens and the subject, or crowding the lens
        if (t > 0.2 && t < r + 0.5 && off < 0.35 + 0.3 * Math.max(0, r - t)) score -= off < 0.45 ? 1.2 : 0.7;
      }
      if (!best || score > best.score) best = { score, p: V(sub.x + dx * r, sub.y + lift, sub.z + dz * r), r };
      if (score > 0.95) break;
    }
    if (!w.indoor) best.p.y = Math.max(best.p.y, w.height(best.p.x, best.p.z) + 0.4); else best.p.y = Math.min(best.p.y, w.ceil - 0.2);
    return best;
  }
  // The scenery near a subject, gathered again only when the subject has moved on.
  sight(p, r) {
    const s = this.seen;
    if (s && s.p.distanceTo(p) + r <= s.r && s.n === this.propN) return s.tris;
    const R = Math.max(r + 2, 6), roots = [this.v.world, ...Object.values(this.props)];
    for (const o of roots) o.updateMatrixWorld(true);
    this.seen = { p: p.clone(), r: R, n: this.propN, tris: gather(roots, p, R) };
    return this.seen.tris;
  }
  nearest() {
    const d = this.d; let best = null, bd = 9;
    for (const id in d.cast) { const a = d.cast[id]; if (a.isMe || a.hidden || a.loop || ANIMALS.test(a.model) || a.eyes) continue; const k = this.apart(a) - (a.follow ? 1 : 0); if (k < bd) { bd = k; best = a; } }
    return best;
  }
  // How far someone is from the conversation: distance, and more for standing behind the player's back.
  apart(a) { const b = this.d.me.b, off = Math.abs(wrap(Math.atan2(a.b.x - b.x, a.b.z - b.z) - b.ry)); return dist2(a.b, b) + (off > 2 ? 3 : 0); }
  headOf(a) { const g = this.figs[a.id]; return g && g.head.y !== 0 ? g.head.clone() : V(a.b.x, a.b.y + 1.6, a.b.z); }

  turn(a, ry) {
    a.b.ry = ry; a.faceTo = undefined; const g = this.figs[a.id];
    if (g && !g.animal) { this.place(g); g.f.root.updateMatrixWorld(true); g.f.bonePos('head', g.head); g.head.y += 0.08; }
  }

  cut(l) {
    const d = this.d; if (!d || d.cam && !d.cam.cut) return;
    const who = l.who ? d.who(l.who.replace(/!.*/, '')) : null;
    // turns the script has just asked for are finished by the time the shot opens
    for (const a of [d.me, who]) if (a && a.faceTo !== undefined && !a.walker) this.turn(a, a.faceTo);
    if (who && !who.isMe && !who.hidden && !who.seated && !who.faces && !who.walker && !who.orbit && !who.loop && CALM.test(who.anim) && !ANIMALS.test(who.model) && !d.me.hidden) {
      const gap = dist2(who.b, d.me.b), to = Math.atan2(d.me.b.x - who.b.x, d.me.b.z - who.b.z);
      if (gap > 0.5 && gap < 10 && Math.abs(wrap(to - who.b.ry)) > 1.1) this.turn(who, to);
    }
    // a fixed view that gives way to whoever speaks
    if (d.cam && !(l.ask || who && !who.hidden && this.figs[who.id])) { if (this.shot) { this.shot = null; this.snap = true; } return; }
    if (who && !who.isMe && !who.hidden) this.partner = who;
    if (!this.partner || this.partner.hidden || this.partner.eyes || d.cast[this.partner.id] !== this.partner || dist2(this.partner.b, d.me.b) > 14) this.partner = this.nearest();
    else if (who?.isMe || l.ask) { const n = this.nearest(); if (n && n !== this.partner && this.apart(this.partner) > this.apart(n) + (dist2(this.partner.b, d.me.b) > 6 ? 4 : 2.5)) this.partner = n; }
    // the speaker turns to whoever is addressed
    if (who?.isMe && this.partner && !who.seated && CALM.test(who.anim) && dist2(this.partner.b, who.b) > 0.5) {
      const to = Math.atan2(this.partner.b.x - who.b.x, this.partner.b.z - who.b.z);
      if (Math.abs(wrap(to - who.b.ry)) > 0.8) this.turn(who, to);
    }
    const prev = this.shot; this.shotN++;
    const indoor = d.w.indoor, side = this.side ||= 1;
    let s;
    if (who && !who.hidden && this.figs[who.id]) {
      const other = who.isMe ? this.partner : who.faces && !who.faces.hidden && d.cast[who.faces.id] === who.faces ? who.faces : d.me, h = this.headOf(who);
      if (prev && prev.who === who && prev.kind !== 'wide') { prev.t = Math.min(prev.t, 2); return; }
      const intense = /angry|furious|grief|fear|panic|whisper|menace|pleading|tender|pain/.test(l.mood || '');
      if (other && !other.hidden && dist2(other.b, who.b) > 0.5) {
        const o = this.headOf(other), gap = dist2(o, h);
        // film from the side the face is turned to
        let bear = Math.atan2(o.x - h.x, o.z - h.z); const turn = wrap(bear - who.b.ry);
        if (who.seated && Math.abs(turn) > 1.1) bear = who.b.ry + clamp(turn, -1.1, 1.1) * (Math.abs(turn) < 2.1 ? 1 : 0);
        if (who.anim === 'recline') bear = who.b.ry + clamp(turn, -0.5, 0.5); // propped up, the body cannot turn
        const sgn = who.isMe ? -side : side, close = intense || this.shotN % 3 === 0;
        const dist = clamp(close ? 1.6 : 2.3, 1.3, Math.max(1.5, gap + 0.5));
        // stay clear of the listener's head: swing wider when the two stand close
        const swing = Math.max(close ? 0.5 : 0.45, Math.min(1.1, 1.25 / Math.max(0.8, gap)));
        const low = /lie|recline|sitGround/.test(who.anim), lying = /lie/.test(who.anim);
        const r = this.around(h, bear + sgn * swing, lying ? dist + 0.8 : dist, lying ? 1.1 : low ? 0.35 : 0.02, { keep: [who], face: who.anim === 'recline' ? who.b.ry : bear, offs: [0, 0.3, -0.2, 0.6, -2 * swing, 1, -2 * swing - 0.5, -swing, 1.6, -1.6, 2.4].map(x => x * sgn) });
        s = { kind: 'close', pos: r.p, at: h.clone().add(V(0, -0.12, 0)), fov: close ? 32 : 36, dof: 0.7 };
        if (r.r < 1.2) s.fov = clamp(36 * 1.5 / r.r, 40, 60);
      } else {
        const r = this.around(h, who.b.ry + side * 0.5, 2.2, 0, { face: who.b.ry });
        s = { kind: 'close', pos: r.p, at: h.clone().add(V(0, -0.15, 0)), fov: 36, dof: 0.6 };
      }
      s.who = who;
    } else if (l.ask && this.partner) {
      const h = this.headOf(this.partner), o = this.headOf(d.me), bear = Math.atan2(o.x - h.x, o.z - h.z);
      const r = this.around(h, bear + side * 0.7, 2.4, 0.05, { keep: [this.partner], face: this.partner.seated ? this.partner.b.ry : bear });
      s = { kind: 'ask', pos: r.p, at: h.clone().add(V(0, -0.2, 0)), fov: r.r < 1.4 ? 52 : 38, dof: 0.5, who: this.partner };
    } else {
      const it = d.dlg?.o?.item;
      if (prev?.kind === 'wide' && prev.it === it && prev.t < 9) return;
      const me = d.me, h = this.headOf(me);
      if (it && !(typeof it.at === 'string' && it.at[0] === '$')) {
        // over the shoulder: the thing looked at, with the onlooker beside it
        const p = V(it.p.x, it.p.y + 1.1, it.p.z), gap = dist2(p, h), bear = gap > 0.3 ? Math.atan2(h.x - p.x, h.z - p.z) : me.b.ry + Math.PI;
        const mid = gap > 0.3 ? p.clone().lerp(h, 0.5) : h.clone(); mid.y = h.y - 0.35;
        const r = this.around(mid, bear + side * 1.15, indoor ? 2.5 : 4.5, indoor ? 0.25 : 0.5, { keep: [me], offs: [0, 0.4, -2.3, -2.7, -0.4, 0.9, -1.9, -3.2, 1.5].map(x => x * side) });
        s = { kind: 'wide', pos: r.p, at: mid, fov: indoor ? 56 : 48, dof: 0.3, it };
      } else {
        const mid = this.partner && dist2(this.partner.b, me.b) < 6 ? h.clone().lerp(this.headOf(this.partner), 0.5) : h.clone();
        const base = this.partner ? Math.atan2(this.partner.b.x - me.b.x, this.partner.b.z - me.b.z) + side * 1.2 : me.b.ry + (this.shotN % 2 ? 2.4 : 0.8) * side;
        const r = this.around(mid, base + (this.shotN % 4) * 0.3, indoor ? 2.6 : 5.5, indoor ? 0.1 : 0.5, { keep: [me, this.partner] });
        s = { kind: 'wide', pos: r.p, at: mid.add(V(0, indoor ? -0.2 : -0.1, 0)), fov: indoor ? 58 : 46, dof: 0.25, it };
      }
    }
    s.t = 0; s.drift = (this.shotN % 2 ? 1 : -1) * 0.03; this.shot = s; this.snap = true;
  }

  camera(dt) {
    const d = this.d, cam = this.v.cam, b = d.me.b, st = d.step, c = d.ch_, w = d.w;
    let pos, at, fov = w.indoor ? T.fovIndoorDeg : T.fovDeg, k = 0; this.v.clearView = false;
    const portrait = cam.aspect < 1;
    if (this.cine) ({ pos, at, fov = 45 } = this.cine(dt, this));
    else if (d.cam && !(d.cam.cut && this.shot && d.dlg)) {
      const C = d.cam; this.camT = (this.camT || 0) + dt;
      const P = (q, h, def) => { if (Array.isArray(q) && q.length === 3) return V(...q); const p = d.pos(q); return V(p.x, p.y + (h ?? def), p.z); };
      at = P(C.look, C.lh, 1.2); pos = P(C.at, C.h, 1.7);
      pos.lerp(at, Math.min(0.12, this.camT * 0.008) * this.opts.motion); fov = portrait ? 66 : 48; k = this.camT > dt * 1.5 ? 3 : 0;
      if (!this.camT || this.camT <= dt || this.wasCut) this.snap = true;
    } else if (d.dlg && d.dlg.kind !== 'card' && d.dlg.kind !== 'doc' || d.dlg && this.shot) {
      if (!this.shot) this.cut({ who: '' });
      const s = this.shot; s.t += dt;
      if (s.who && this.figs[s.who.id] && s.kind === 'close') s.at.lerp(this.headOf(s.who).add(V(0, -0.12, 0)), 1 - Math.exp(-3 * dt));
      const off = s.pos.clone().sub(s.at), m = this.opts.motion;
      off.applyAxisAngle(V(0, 1, 0), s.drift * Math.min(s.t, 12) * m).multiplyScalar(1 - Math.min(0.1, s.t * 0.01) * m);
      pos = s.at.clone().add(off); at = s.at; fov = s.fov * (portrait ? 1.35 : 1); this.v.clearView = !w.indoor;
    } else if (st?.k === 'aim' && c) {
      const yaw = c.base + c.yaw + c.sy, pitch = c.pitch + c.sp + (c.kick || 0) * 0.5;
      const dir = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      pos = V(b.x, c.eye + 0.05, b.z).addScaledVector(dir, 0.25); at = pos.clone().addScaledVector(dir, 10); fov = portrait ? 50 : 34; this.snap = true;
    } else if (st?.k === 'drive' && c?.car) {
      const car = c.car, sp = clamp(Math.abs(car.v) / car.max, 0, 1);
      this.yaw = this.snap ? car.ry : dampAngle(this.yaw, car.ry, 4, dt);
      const dist = T.carCamDistM + sp * 1.2;
      pos = V(car.x - Math.sin(this.yaw) * dist, car.y + T.carCamHeightM, car.z - Math.cos(this.yaw) * dist); pos.y = Math.max(pos.y, w.height(pos.x, pos.z) + 0.8);
      at = V(car.x + Math.sin(this.yaw) * 3, car.y + 1.1, car.z + Math.cos(this.yaw) * 3); fov = T.fovDeg + sp * T.carFovAddDeg * this.opts.motion + (portrait ? 15 : 0);
    } else if (st?.k === 'act' && c) {
      if (this.actFor !== c) {
        // the clearest three-quarter view of the work, framed on the body as it stands or kneels
        const fresh = !this.shot && !this.snap; this.actFor = c; this.shot = null;
        const h = this.headOf(d.me), tall = clamp(h.y - b.y, 0.6, 1.8), sub = V(b.x, b.y + tall * 0.82, b.z);
        const dist = (w.indoor ? T.camDistIndoorM : T.actCamDistM) * (portrait ? 1.15 : 1) * (tall < 1.3 ? 0.85 : 1);
        const r = this.around(sub, b.ry + (st.view ?? 1.0), dist, dist * T.actCamPitchRad, { keep: [d.me], offs: st.view !== undefined ? [0, 0.3, -0.3, 0.6, -0.6] : [0, -2, 0.5, -2.5, -0.4, -1.6, 1.1, -3.1, 1.7, -3.7] });
        this.actCam = { pos: r.p, at: sub, fov: r.r < 1.6 ? 68 : w.indoor ? 56 : 48 }; this.blend = fresh ? 1 : 0;
      }
      ({ pos, at, fov } = this.actCam); fov += portrait ? 14 : 0;
      if (this.blend > 0) { this.blend -= dt * 1.6; k = this.opts.motion > 0.3 ? 7 : 0; }
      this.pivot.copy(at); this.v.clearView = !w.indoor;
    } else {
      if (this.shot) { this.shot = null; this.yaw = b.ry; this.blend = 1; }
      this.idleLook += dt;
      if (this.idleLook > 1.5 && b.speed > 1 && Math.abs(wrap(b.ry - this.yaw)) < 2.2) this.yaw = dampAngle(this.yaw, b.ry, T.camAutoFollowPerSec * (this.autoFollow ? 3 : 1), dt);
      const tall = b.y + (d.me.model.includes('boy') ? 1.25 : T.camHeightM) - (d.sneak ? 0.35 : 0) - (d.me.seated ? 0.4 : 0);
      const target = V(b.x + b.vx * T.lookAheadM * 0.3, tall, b.z + b.vz * T.lookAheadM * 0.3);
      if (this.snap || this.pivot.distanceTo(target) > 8) this.pivot.copy(target); else { this.pivot.x = damp(this.pivot.x, target.x, T.camFollowPerSec, dt); this.pivot.z = damp(this.pivot.z, target.z, T.camFollowPerSec, dt); this.pivot.y = damp(this.pivot.y, target.y, 6, dt); }
      const want = (w.indoor ? T.camDistIndoorM : T.camDistM) * this.zoom * (portrait ? 1.15 : 1);
      const yaw = this.yaw, pitch = this.pitch;
      const dx = -Math.sin(yaw) * Math.cos(pitch), dz = -Math.cos(yaw) * Math.cos(pitch), hl = Math.hypot(dx, dz) || 1;
      const sh = T.camShoulderM * (w.indoor ? 0.7 : 1), rx = -Math.cos(yaw), rz = Math.sin(yaw);
      const shOk = Math.min(sh, Math.max(0, w.ray(this.pivot.x, this.pivot.z, rx, rz, sh + 0.25, 1.5) - 0.25));
      const o = V(this.pivot.x + rx * shOk, this.pivot.y, this.pivot.z + rz * shOk);
      let free = w.ray(o.x, o.z, dx / hl, dz / hl, want * hl + 0.3, 1.5); free = Math.max(0.25, (free - 0.3) / hl);
      let lim = Math.min(want, free);
      if (w.indoor && pitch > 0.05) lim = Math.min(lim, Math.max(0.3, (w.ceil - 0.15 - o.y) / Math.sin(pitch)));
      this.dist = this.snap ? lim : damp(this.dist, lim, lim < this.dist ? T.camCollideInPerSec : T.camCollideOutPerSec, dt);
      pos = V(o.x + dx * this.dist, o.y + Math.sin(pitch) * this.dist, o.z + dz * this.dist);
      if (!w.indoor) pos.y = Math.max(pos.y, w.height(pos.x, pos.z) + 0.3);
      at = o.clone().add(V(-dx * 2, -Math.sin(pitch) * 2, -dz * 2));
      fov += clamp((b.speed - 2.5) / 2, 0, 1) * T.fovRunAddDeg * this.opts.motion + (portrait ? 14 : 0);
      if (this.blend > 0) { this.blend -= dt * 1.6; k = this.opts.motion > 0.3 ? 7 : 0; }
      const me = this.figs.me; if (me && !d.me.hidden) me.f.root.visible = this.dist > 0.7;
      this.v.clearView = !w.indoor;
    }
    this.wasCut = !!(d.cam && this.shot && d.dlg);
    const me = this.figs.me;
    if (me && !d.me.hidden && st?.k === 'aim' && !this.cine && !d.cam) me.f.root.visible = false;
    else if ((this.shot || d.cam || this.cine || st?.k === 'act')) this.unclutter(pos, at);
    else for (const id in this.figs) { const g = this.figs[id]; if (g.a.follow && !g.a.hidden && Math.hypot(g.head.x - pos.x, g.head.z - pos.z) < T.lensClearM && Math.abs(g.head.y - pos.y) < 1.6) g.f.root.visible = false; }
    if (this.snap || !k) { this.pos.copy(pos); this.at.copy(at); this.fov = this.snap ? fov : damp(this.fov, fov, T.fovBlendPerSec, dt); }
    else { const e = 1 - Math.exp(-k * dt); this.pos.lerp(pos, e); this.at.lerp(at, e); this.fov = damp(this.fov, fov, k, dt); }
    this.cutNow = this.snap; this.snap = false;
    d.camYaw = this.yaw;
    cam.position.copy(this.pos); cam.lookAt(this.at);
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    const s = this.trauma * this.trauma * this.opts.shake, t = this.v.time * 30;
    if (s > 0.001) { cam.position.x += Math.sin(t * 1.1) * s * T.shakeMaxM; cam.position.y += Math.sin(t * 1.7 + 1) * s * T.shakeMaxM; cam.rotateZ(Math.sin(t * 0.9 + 2) * s * T.shakeMaxRad); cam.rotateX(Math.sin(t * 1.3) * s * T.shakeMaxRad * 0.5); }
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    // slide the picture away from a panel of choices or a page
    const cx = this.cover?.x || 0, cy = this.cover?.y || 0, e = this.cutNow ? 1 : 1 - Math.exp(-6 * dt);
    this.cx = (this.cx || 0) + (cx - (this.cx || 0)) * e; this.cy = (this.cy || 0) + (cy - (this.cy || 0)) * e;
    const A = 1000 * cam.aspect; if (this.cx > 0.002 || this.cy > 0.002) cam.setViewOffset(A, 1000, this.cx * A * 0.5, this.cy * 450, A, 1000); else if (cam.view?.enabled) cam.clearViewOffset();
    this.cutNow = false;
    cam.updateMatrixWorld();
    const f = this.shot?.who?.b || (d.cam || this.cine ? this.at : b);
    this.v.focus.set(f.x, d.cam && !this.wasCut || this.cine ? w.height(f.x, f.z) : f.y, f.z);
  }

  // Nobody stands in the lens or across the face being filmed.
  unclutter(pos, at) {
    const sub = this.cine || this.d.cam && !this.wasCut ? null : this.shot?.who || (!this.shot && this.d.step?.k === 'act' ? this.d.me : null), fx = at.x - pos.x, fz = at.z - pos.z, L = Math.hypot(fx, fz) || 1;
    for (const id in this.figs) {
      const g = this.figs[id]; if (g.a.hidden || g.animal) continue;
      let hide = pos.distanceTo(g.head) < 0.6;
      if (!hide && sub && g.a !== sub) {
        const px = g.head.x - pos.x, pz = g.head.z - pos.z, t = (px * fx + pz * fz) / L, off = Math.abs(px * fz - pz * fx) / L;
        hide = t > -0.3 && t < L - (this.shot ? 0.25 : 0.6) && off < 0.3 + t * 0.28;
      }
      g.f.root.visible = !hide;
    }
  }

  // Screen position of a world point, in 0..1.
  project(x, y, z, out = {}) {
    const p = (this._p ||= V()).set(x, y, z).project(this.v.cam);
    out.x = p.x * 0.5 + 0.5; out.y = -p.y * 0.5 + 0.5; out.behind = p.z > 1; return out;
  }
}
