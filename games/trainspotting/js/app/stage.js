// Puts the director's world on screen: people, props, lights and the camera.
import * as THREE from '../gfx/three.js';
import { propMesh, carMesh, loadProps, isCar, hasProp, footprint } from '../gfx/view.js';
import { driveCar, openDoor } from '../gfx/fine.js';
import { loadRig, loadChapter, loadActor, trimActors, Actor, Animal, clipDur } from '../cast/actor.js';
import { Throng } from '../gfx/throng.js';
import { findSubject, compose, cover, hold, shakeHand, focusOn } from './coverage.js';
import { pack, forget, cached, resident } from '../gfx/assets.js';
import { gather, reach } from '../gfx/sight.js';
import { surface, patch, clearGlass, matQuality, G } from '../gfx/materials.js';
import { signMesh } from '../gfx/land.js';
import { thickets } from '../gfx/flora.js';
import { T } from '../core/tuning.js';
import { MOODS, faceOf } from '../core/moods.js';
import { clamp, damp, dampAngle, wrap, dist2 } from '../core/world.js';
import { modelsIn } from '../core/script.js';
import { ANIMALS, GANG, MODELS } from '../core/roster.js';
import { isSeated, Person, rehearse } from '../core/director.js';
import { ease } from '../core/body.js';
import { tallFov } from '../core/lens.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const v3 = p => V(p.x, p.y, p.z);
const doors = [];
const hip = V(), foot = V(), tip = V(), FEET = [['footL', 'toeL'], ['footR', 'toeR']];
const tmp = V(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(V(), 1.6);
const CALM = /^(idle|idle2|look|arms|listen|proud|think|nervous|sad|angry)$/;

export const preload = sc => Promise.all([pack(`sets/${sc.set}.bin`), loadRig(), ...modelsIn(sc).map(m => loadActor(m).catch(() => null))]);

let coneGeo;
let earGeo;
function cone(len, deg = 80) {
  if (deg >= 360) { // how far a sleeper can hear
    if (!earGeo) { earGeo = new THREE.RingGeometry(0.001, 1, 40, 6).rotateX(-Math.PI / 2); const p = earGeo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); c.fill(0.25 + 0.75 * r ** 6, i * 3, i * 3 + 3); } earGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    const o = new THREE.Mesh(earGeo, new THREE.MeshBasicMaterial({ color: 0xffd890, vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })); o.scale.set(len, 1, len); o.renderOrder = 4; o.userData.ear = true; return o;
  }
  if (!coneGeo) {
    const H = Math.PI / 2, half = 40 * Math.PI / 180;
    coneGeo = new THREE.RingGeometry(0.001, 1, 24, 6, -H - half, half * 2); coneGeo.rotateX(-H);
    const p = coneGeo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), a = Math.abs(Math.atan2(p.getX(i), p.getZ(i))) / half; c.fill((1 - 0.75 * r * r) * (1 - 0.6 * a ** 4), i * 3, i * 3 + 3); }
    coneGeo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const o = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0xffd890, vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
  o.scale.set(len * Math.min(2, deg / 80), 1, len); o.renderOrder = 4; return o;
}

// A soft column of light that marks where to go.
function beacon() {
  const g = new THREE.CylinderGeometry(0.4, 0.5, 1.6, 24, 1, true); g.translate(0, 0.8, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(1, 0.45, 0.12) }, uT: G.uTime, uK: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uT, uK; varying vec2 vU; void main(){ float a = (1.0 - vU.y); a = a * a * a * (0.3 + 0.1 * sin(uT * 3.0 - vU.y * 8.0)); gl_FragColor = vec4(uC * a * uK, 1.0); }' });
  const o = new THREE.Mesh(g, m); o.renderOrder = 6;
  const r = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 0.9, 0.25), transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  r.position.y = 0.04; o.add(r); return o;
}
function glint() {
  const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.5, 0.4) })); o.scale.y = 1.5; o.userData.glint = true; return o;
}

export class Stage {
  constructor(view) {
    this.v = view; this.opts = { shake: 1, flash: 1, motion: 1 };
    this.assets = {}; this.yaw = 0; this.pitch = 0.16; this.zoom = 1; this.dist = 3; this.trauma = 0; this.flashV = 0; this.fadeIn = 0;
    this.pos = V(); this.at = V(); this.pivot = V(); this.fov = T.fovDeg; this.idleLook = 9; this.shotN = 0; this.cine = null;
    this.reset();
  }
  reset() {
    this.figs = {}; this.props = {}; this.throngs = {}; this.lights = {}; this.emitters = {}; this.draws = new Map(); this.peers = new Map(); this.marks = []; this.loading = new Set();
    this.shot = null; this.cov = null; this.axes = {}; this.lastBy = this.prevBy = null; this.subj = null; this.fnOut = null; this.camN = -1; this.seen = null; this.partner = null; this.fill = null; this.gameDraw = null; this.trauma = 0; this.flashV = 0; this.tagKey = null; this.propN = 0;
  }
  dispose() {
    for (const id in this.figs) this.unfigure(id);
    for (const id in this.throngs) this.throngs[id].dispose();
    for (const o of this.marks) for (const m of [o.b, o.b.children[0], o.s]) { m.geometry.dispose(); m.material.dispose(); }
    for (const g of this.peers.values()) g.f.dispose();
    for (const h of this.draws.values()) this.undraw(h);
    if (this.gameDraw) this.undraw(this.gameDraw);
  }
  async load(d) {
    const sc = d.sc; this.d = null; this.dispose(); this.v.clear(); this.reset();
    const ahead = rehearse(d, this.v.fixed ? 2000 : T.rehearseMs);
    const ids = [...new Set([...modelsIn(sc), ...Object.values(d.cast).map(a => a.model), ...ahead.models.filter(m => MODELS.includes(m))])];
    for (const id of trimActors([...ids, ...GANG], this.v.q.mat > 2 ? 28 : this.v.q.mat > 1 ? 18 : 14)) delete this.assets[id];
    for (const k of cached('sets/')) if (k !== `sets/${sc.set}.bin`) forget(k);
    const want = [...(sc.need || []), ...ahead.props, ...Object.values(d.props).map(p => p.model), ...Object.values(d.cast).map(a => a.held).filter(Boolean), 'wheel'];
    const [, , list] = await Promise.all([loadProps(want), loadRig().then(() => loadChapter(d.ch.id)).catch(e => console.warn(e)), Promise.all(ids.map(m => loadActor(m)))]);
    ids.forEach((id, i) => { this.assets[id] = list[i]; });
    await this.v.load(sc.set, d.lookName, { inside: sc.inside, ins: sc.ins, look: sc.lookMod, sun: sc.sun, weather: sc.weather, season: sc.season, exp: sc.exp, shadowExt: sc.shadowExt, fogBase: sc.fogBase });
    this.v.fx.ground.w = d.w;
    this.d = d; this.lookName = d.lookName; this.fadeIn = 1; this.snap = true; this.yaw = d.camYaw; this.pitch = d.w.indoor ? 0.12 : 0.16; this.bushes = thickets(this.v.set.d.trees);
    d.crowdK = [0.3, 0.5, 0.75, 1][this.v.q.mat] ?? 1;
    // how much of the line from a to b is clear of scenery, 0..1
    d.sight = (at, r) => { this.v.world.updateMatrixWorld(true); const tris = gather([this.v.world], v3(at), r); return (a, b) => { const A = v3(a), B = v3(b); return reach(tris, A, B) / (A.distanceTo(B) || 1); }; };
    Object.assign(this.v.grade, { fade: 1, flash: 0, hurt: 0, dof: 0, bars: 0, fx: {} });
    for (const id in d.cast) this.figure(d.cast[id]);
  }
  unload() { this.dispose(); this.d = null; this.v.clear(); this.reset(); }

  asset(model) {
    const a = this.assets[model]; if (a && !a.gone && resident(a)) return a;
    if (!this.loading.has(model)) { this.loading.add(model); loadActor(model).then(x => { this.assets[model] = x; this.loading.delete(model); }).catch(e => console.warn(e)); }
    return null;
  }
  make(model) {
    const a = this.asset(model); if (!a) return null;
    const f = ANIMALS.has(model) ? new Animal(a, model) : new Actor(a, model); this.v.dyn.add(f.root); return f;
  }
  figure(a) {
    this.unfigure(a.id);
    const f = this.make(a.model); if (!f) return null;
    const g = this.figs[a.id] = { f, a, model: a.model, anim: null, held: null, mood: undefined, head: V(), onceN: a.onceN, jumped: a.jumped, moodT: 0 };
    f.root.scale.setScalar(a.scale); f.root.rotation.order = 'YXZ';
    this.place(g); f.update(0.016); this.readHead(g); return g;
  }
  unfigure(id) {
    const g = this.figs[id]; if (!g) return;
    g.f.root.removeFromParent(); g.f.dispose();
    if (g.cone) { g.cone.removeFromParent(); g.cone.material.dispose(); }
    delete this.figs[id];
  }
  place(g) { const a = g.a, b = a.b; g.f.root.position.set(b.x, b.y + a.dy, b.z); g.f.root.rotation.set(a.tilt, b.ry, a.roll, 'YXZ'); }
  readHead(g) { g.f.root.updateMatrixWorld(true); if (g.a.animal) g.head.set(g.a.x, g.a.y + g.f.hipY * 1.3 * g.a.scale, g.a.z); else { g.f.bonePos('head', g.head); g.head.y += 0.08; } }
  headOf(a) { const g = this.figs[a.id]; return g ? g.head.clone() : v3(a.head); }

  hold(g, name) {
    const f = g.f; g.held = name; f.hold('h', name ? this.mesh(name, false) : null);
    if (f.grip && g.a.haul) { f.grip.kind = 'both'; if (g.a.haul !== 1) { f.grip.o.scale.setScalar(g.a.haul); for (const k of ['lo', 'hi', 'size', 'mid']) f.grip[k].multiplyScalar(g.a.haul); } }
  }
  // Whether someone stands right beside a stopped car, as its driver would after stepping out.
  beside(P) {
    const c = Math.cos(P.ry || 0), s = Math.sin(P.ry || 0);
    for (const id in this.d.cast) { const a = this.d.cast[id]; if (a.hidden) continue; const dx = a.x - P.x, dz = a.z - P.z; if (Math.abs(dx * c - dz * s) < 1.9 && Math.abs(dx * s + dz * c) < 1.3) return true; }
    return false;
  }
  mesh(name, shadow = true) {
    if (isCar(name)) return carMesh(name, !!this.v.look?.lamps);
    if (hasProp(name)) return propMesh(name, { shadow });
    // a stand-in until the prop is modelled
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.25).translate(0, 0.125, 0), new THREE.MeshStandardMaterial({ color: 0xc8642a, roughness: 0.6 }));
    const grp = new THREE.Group(); grp.name = name; grp.add(m); return grp;
  }

  // ------------------------------------------------------------ events
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  handle(e, x) {
    if (!this.d) return;
    switch (e) {
      case 'shake': this.shake(x); break;
      case 'flash': this.flashV = Math.max(this.flashV, x); break;
      case 'burst': this.v.fx.burst(x.kind, x.p, x.n, x.s); break;
      case 'line': if (x.talk && x.cam !== false) this.cutFor = x; break;
      case 'choose': if (x.cam !== false) this.cutFor = { ask: true }; break;
      case 'retry': this.snap = true; break;
      case 'use': this.v.fx.burst('glint', [x.p.x, x.p.y + 1, x.p.z], 8); break;
    }
  }
  look(dx, dy) { if (dx || dy) { this.yaw = wrap(this.yaw - dx); this.pitch = clamp(this.pitch + dy, T.pitchMinRad, T.pitchMaxRad); this.idleLook = 0; } }

  // ------------------------------------------------------------ custom drawing
  kit() {
    const root = new THREE.Group(); this.v.dyn.add(root); const st = this;
    return {
      THREE, view: this.v, root, g: this.d, q: this.v.q, camera: this.v.cam, fx: this.v.fx, G,
      add(o) { root.add(o); return o; },
      prop: (n, s) => { const m = st.mesh(n, s); root.add(m); return m; },
      // A lit material that takes the room's baked light.
      mat: (o = {}) => { const m = matQuality.level ? new THREE.MeshStandardMaterial({ roughness: 0.7, ...o }) : new THREE.MeshLambertMaterial({ color: o.color ?? 0xffffff, map: o.map || null, emissive: o.emissive ?? 0, transparent: !!o.transparent, opacity: o.opacity ?? 1, side: o.side ?? 0 }); return patch(m, { key: 'kit', bake: false, vol: true }); },
      surface: n => surface(n, { bake: false }), glass: clearGlass,
      sign: (text, w, h, bg = '#111111', fg = '#ffffff') => { const m = signMesh(text, 0, 0, 0, 0, w, h, bg, fg); root.add(m); return m; },
      // A canvas to paint on: returns { canvas, ctx, tex, mesh }.
      screen: (w, h, px = 512, lit = false) => {
        const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
        const m = lit ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }) : new THREE.MeshBasicMaterial({ map: tex });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); root.add(mesh); return { canvas: c, ctx: c.getContext('2d'), tex, mesh };
      },
      figure: id => st.figs[st.d.who(id)?.id]?.f || null,
      object: P => st.props[P.id || P]?.m || null,
      tagged: t => st.v.set?.tagged[t] || [],
    };
  }
  draw(fn) { const kit = this.kit(); let h = {}; try { h = fn(kit) || {}; } catch (e) { console.error(e); } if (typeof h === 'function') h = { update: h }; return { kit, h }; }
  // A broken effect is dropped; it must not stop the picture.
  redraw(D, dt, real) { if (!D.h.update) return; try { D.h.update(dt, real); } catch (e) { console.error(e); D.h.update = null; D.kit.root.visible = false; } }
  undraw(D) { try { D.h.dispose?.(); } catch (e) { console.error(e); } D.kit.root.removeFromParent(); }

  // ------------------------------------------------------------ frame
  update(dt, peers = []) {
    const d = this.d; if (!d) return;
    const wdt = d.mode === 'play' ? (d.frozen ? 0 : d.stopT > 0 ? 0 : dt * d.scaleT) : 0;
    d.motion = this.opts.motion; this.v.motion = Math.min(this.opts.motion, this.opts.flash); this.v.flashK = this.opts.flash;
    const key = [...d.tags].sort().join();
    if (key !== this.tagKey) { this.tagKey = key; for (const t in this.v.set.tagged) for (const o of this.v.set.tagged[t]) o.visible = d.tags.has(t); for (const e of this.v.fx.emitters) if (e.t) this.v.fx.tag(e.t, d.tags.has(e.t)); this.seen = null; }
    if (d.lookName !== this.lookName) { this.lookName = d.lookName; this.v.relight(d.lookName); }

    let crowd = 0; for (const id in d.cast) if (d.cast[id].extra && !d.cast[id].hidden) crowd++;
    this.busy = crowd > T.crowdBusy; if (this.busy) frustum.setFromProjectionMatrix(pv.multiplyMatrices(this.v.cam.projectionMatrix, this.v.cam.matrixWorldInverse));
    for (const id in d.cast) { const a = d.cast[id]; let g = this.figs[id]; if (!g || g.model !== a.model) g = this.figure(a); if (g) { g.a = a; this.animate(g, wdt, dt); } }
    for (const id in this.figs) if (!d.cast[id]) this.unfigure(id);
    for (const id in d.throngs) { const t = this.throngs[id] ||= new Throng(this, d.throngs[id]); t.update(wdt); }
    for (const id in this.throngs) if (!d.throngs[id]) { this.throngs[id].dispose(); delete this.throngs[id]; }
    for (const id in d.props) {
      const P = d.props[id]; let o = this.props[id];
      if (!o || o.P !== P) { o?.m.removeFromParent(); o = this.props[id] = { P, m: isCar(P.model) ? carMesh(P.model, !!this.v.look?.lamps, true) : this.mesh(P.model) }; o.m.scale.setScalar(P.s); this.v.dyn.add(o.m); this.propN++; }
      o.m.visible = !P.hidden; o.m.position.set(P.x, P.y, P.z); o.m.rotation.set(P.rx, P.ry, P.rz, 'YXZ'); if (o.m.scale.x !== P.s) o.m.scale.setScalar(P.s);
      const W = o.m.userData.wheels; if (W && P.v) for (const w of W) w.children[0].rotation.x += P.v * wdt / o.m.userData.car.r;
      if (o.m.fine) driveCar(o.m, P.x, P.z, P.ry || 0, P.v || 0, wdt, o.out ||= () => this.beside(P));
      if (P.model === 's_cabdoor') doors.push(o);
    }
    // a door opened on a close-up cab opens the cab's own door
    for (const id in this.props) {
      const o = this.props[id]; if (!o.m.fine || o.P.model !== 'cab') continue;
      const D = doors.find(q => !q.P.hidden && Math.hypot(q.P.x - o.P.x, q.P.z - o.P.z) < 0.3);
      if (openDoor(o.m, !!D) && D) D.m.visible = false;
    }
    doors.length = 0;
    for (const id in this.props) if (!d.props[id]) { this.props[id].m.removeFromParent(); delete this.props[id]; }
    for (const id in d.lights) { const L = d.lights[id]; const l = this.lights[id] ||= this.v.addLight(L.p, L.c, L.i, L.r, L.k); l.p = L.p; l.c = L.c; l.r = L.r; l.off = L.off; l.to = L.to; l.angle = L.angle; l.soft = L.soft; l.shadow = L.shadow;
      // with flashes turned down, pulsing lights are evened out
      if (this.opts.flash < 1) { l.avg = damp(l.avg ?? L.i, L.i, 1.5, dt); l.i = l.avg + (L.i - l.avg) * this.opts.flash; } else l.i = L.i; }
    for (const id in this.lights) if (!d.lights[id]) { this.v.removeLight(this.lights[id]); delete this.lights[id]; }
    for (const id in d.emitters) { const E = d.emitters[id]; const e = this.emitters[id] ||= this.v.fx.add({ ...E }); e.p = E.p; e.on = !E.off; if (e.obj) { e.obj.position.set(...E.p); e.obj.visible = !E.off; } }
    for (const id in this.emitters) if (!d.emitters[id]) { this.v.fx.remove(this.emitters[id]); delete this.emitters[id]; }
    for (const h of d.draws) if (!this.draws.has(h)) this.draws.set(h, this.draw(h.fn));
    for (const [h, D] of this.draws) { if (!d.draws.includes(h)) { this.undraw(D); this.draws.delete(h); } else this.redraw(D, wdt, dt); }
    if (this.gameDraw && this.gameDraw.G !== d.game) { this.undraw(this.gameDraw); this.gameDraw = null; }
    if (d.game?.draw && !this.gameDraw) { const g = d.game; this.gameDraw = this.draw(k => g.draw(k)); this.gameDraw.G = g; }
    if (this.gameDraw) this.redraw(this.gameDraw, wdt, dt);

    this.beacons(dt); this.company(peers, dt);
    this.camera(dt); this.lighting(); this.seat();

    const g = this.v.grade;
    this.fadeIn = Math.max(0, this.fadeIn - dt * 2.5);
    g.fade = Math.max(d.fadeV, this.fadeIn);
    this.flashV = Math.max(0, this.flashV - dt * 3); g.flash = this.flashV * this.opts.flash * 0.5;
    g.hurt = damp(g.hurt, d.grades.hurt || 0, 6, dt); g.fx = d.grades;
    const cine = (!!d.talk || !!this.shot && (!d.game || d.game.busy || d.frozen)) && !this.noBars;
    g.bars = damp(g.bars, cine && this.v.cam.aspect > 1.3 ? 0.06 : 0, 4, dt);
    const play = !this.shot && !this.cine && d.camState.mode !== 'shot' && d.camState.mode !== 'fn' && this.v.q.mat > 1 && !this.v.indoor;
    const C = d.camState, F = this.fnOut, own = F && C.sub?.();
    let fd = F ? F.dof ?? own?.dof ?? C.dof : undefined, ff = F ? F.focus ?? own?.focus ?? C.focus : this.shot?.C?.focus;
    if (F && fd === undefined && !this.cine && this.v.q.mat > 1 && (!d.game || d.game.busy || d.talk) && this.subj && this.v.lighting?.subject) { // moving shots of people hold focus on them
      const z = this.pos.distanceTo(this.subj.at), size = 2 * z * Math.tan(this.fov * Math.PI / 360);
      if (size < 2.2) { fd = T.fnDof * clamp(1.6 - size * 0.6, 0.3, 1); ff ??= this.subj.who; }
    }
    const lensOn = !!this.shot || fd !== undefined, want = this.shot ? this.shot.dof ?? 0.5 : fd ?? (play ? T.playDof : 0);
    if (lensOn || play) {
      const near = lensOn ? 1 : 0; if (g.nearDof !== near) { g.dof = 0; g.nearDof = near; }
      g.dead = lensOn ? (this.shot?.C?.dead ?? F?.dead ?? 0.08) : T.playDofDead;
      const f = ff !== undefined && ff !== null ? focusOn(this, ff) : this.shot ? (this.shot.sub ? this.pos.distanceTo(this.shot.sub) : this.pos.distanceTo(this.at)) : F ? this.pos.distanceTo(this.at) : this.pos.distanceTo(tmp.set(d.me.x, d.me.y + 1.2, d.me.z)) + T.playDofAheadM;
      if (this.cutWas || !lensOn || g.dof < 0.05 || ff === undefined) g.focus = f; else g.focus = damp(g.focus, f, this.shot?.C?.pull ?? F?.pull ?? T.focusPullPerSec, dt);
    }
    g.dof = this.cutWas && lensOn ? want : damp(g.dof, want, 5, dt); this.cutWas = false;
  }

  animate(g, dt, real) {
    const d = this.d, a = g.a, f = g.f, b = a.b;
    f.root.visible = !a.hidden; if (g.cone) g.cone.visible = !a.hidden && !!a.cone;
    if (a.hidden) return;
    const jumped = g.jumped !== a.jumped; g.jumped = a.jumped;
    this.place(g);
    if (a.animal) { f.speed = b.speed; f.update(dt); this.readHead(g); return; }
    const sp = d.speaking, talking = !!sp && sp.by === a && sp.t < sp.dur;
    if (a.held !== g.held) this.hold(g, a.held);
    if ((a.overlay || null) !== (g.overlay || null)) { g.overlay = a.overlay; f.setOverlay(a.overlay || null); }

    if (talking) { g.said = sp.line.mood; g.moodT = 0; } else g.moodT += real;
    const moodName = talking ? sp.line.mood : g.said && g.moodT < T.faceLingerSec ? g.said : a.moodName;
    const held = talking || g.moodT > T.faceLingerSec ? (talking ? 1 : 0.7) : 0.6;
    if (moodName !== g.mood || held !== g.heldK) { g.mood = moodName; g.heldK = held; const F = faceOf(moodName); for (const k in F) F[k] *= held; f.setMood(F, 0.7, moodName, held); f.jaw = MOODS[moodName]?.[4] ?? 1; if (g.anim === null || jumped) f.settleFace(); }
    f.talking = talking; f.lips = talking ? this.level : null;
    // what is being said, and how far into it; `moodName` and `moodK` are the feeling shown
    if (talking) { const S = f.speech ||= {}, own = this.level && (!this.level.key || this.level.key === sp.line.key) ? this.level : null; S.line = sp.line; S.t = own?.t ?? sp.t; S.dur = sp.dur; S.ch = own?.ch || d.ch.id; S.voiced = !!own; } else f.speech = null;
    f.moodName = moodName; f.moodK = held; f.hearing = !talking && sp?.by && sp.by !== a ? sp : null; f.extra = a.extra; f.person = a; f.stage = this;

    const moving = b.speed > 0.15 && !a.lockPose;
    let want = a.anim;
    f.gait = a.gait;
    if (moving) want = 'move';
    else if (a.isMe && (d.roam || d.game?.controls.move) && want === 'idle') want = a.gait === 'sneak' ? 'sneakIdle' : 'move';
    if (talking && !moving) { if (CALM.test(want)) want = (MOODS[sp.line.mood] || MOODS.calm)[2]; else if (want === 'sit') want = 'sitTalk'; }
    else if (d.talk && want === 'idle' && !a.extra && d.talk.by && dist2(b, d.talk.by.b) < 6) want = 'listen';
    f.lean = clamp(b.turn * T.leanPerRadPerSec, -T.maxLeanRad, T.maxLeanRad) * (moving ? 1 : 0);

    if (a.once && g.onceN !== a.onceN) {
      g.onceN = a.onceN; g.over = false;
      // fit the clip to the time allowed, within reason
      const fit = a.onceRate !== 1 || a.once === 'fall' ? a.onceRate : clamp(clipDur(a.once) / Math.max(0.1, a.onceT), T.onceSlowest, T.onceFastest);
      f.play(a.once, 0.08, { restart: true, rate: fit }); g.anim = '!' + a.once;
    } else if (a.once && g.anim === '!' + a.once && f.done && a.once !== 'fall' && a.once !== 'dive') g.over = true;
    if (!a.once || g.over || g.anim !== '!' + a.once) {
      if (want === 'move') { if (g.anim !== 'move') f.move(g.anim === null || jumped ? 0 : 0.2); }
      else if (want !== g.anim) { const first = g.anim === null; f.play(want, first || jumped ? 0 : 0.3, { rate: a.rate }); if (first && f.cur && !f.cur.loop) f.t = f.cur.dur; }
      else f.rate = a.rate;
      g.anim = want;
    }
    f.speed = b.speed;

    let look = null;
    if (a.lookAt) look = (g.li ||= V()).copy(v3(d.point(a.lookAt)));
    else if (!moving && !a.extra && !a.eyes && !/lie|fall|sleep|sprawl|slump|swim|cue|aim|crawl|climb/.test(want) && a.overlay !== 'climb') {
      const by = sp?.by;
      if (by && by !== a && this.figs[by.id] && dist2(by.b, b) < 10) look = this.figs[by.id].head;
      else if (talking) { const o = a.isMe ? this.partner : d.me; if (o && o !== a && this.figs[o.id] && !o.hidden) look = this.figs[o.id].head; }
      else if (a.isMe && d.focus) look = (g.li ||= V()).set(d.focus.p.x, d.focus.p.y + 1.1, d.focus.p.z);
      else if (!a.isMe && d.roam && CALM.test(a.anim) && dist2(b, d.me.b) < 4) look = this.figs[d.me.id]?.head;
    }
    f.look = look || null; f.eyesShut = a.eyes || a.anim === 'sleep';

    const far = this.v.cam.position.distanceToSquared(f.root.position);
    g.acc = (g.acc || 0) + dt;
    let step = far < 400 || a.isMe ? 0 : far < 1600 ? 0.05 : 0.12;
    if (this.busy && a.extra && !a.isMe && !a.temp) { // a packed room: bystanders move less often and fewer cast shadows
      ball.center.copy(f.root.position); ball.center.y += 1;
      step = !frustum.intersectsSphere(ball) ? 0.4 : far < 16 ? 0 : far < 100 ? 0.05 : 0.1;
      const cast = far < T.crowdShadowM ** 2 && this.v.q.shadow > 0;
      if (cast !== g.cast) { g.cast = cast; for (const m of f.meshes) m.castShadow = cast && m.userData.kind !== 'hair'; }
    } else if (g.cast === false) { g.cast = true; for (const m of f.meshes) m.castShadow = this.v.q.shadow > 0 && m.userData.kind !== 'hair'; }
    if (g.acc >= step || jumped || this.snap || d.camN !== this.camN && step > 0) { f.update(Math.min(g.acc, 0.4)); g.acc = 0; this.readHead(g); if (a.haul && f.grip) { const o = f.grip.o; o.position.y -= clamp(f.grip.size.y - 0.25, 0, 0.22); o.rotateZ(a.wobble || 0); } }
    if (a.cone) {
      if (!g.cone) { g.cone = cone(a.cone.r, a.cone.fov); this.v.dyn.add(g.cone); }
      const k = clamp(a.cone.k || 0, 0, 1); g.cone.position.set(b.x, b.y + 0.08, b.z); g.cone.rotation.y = b.ry;
      g.cone.material.color.setRGB(1, 0.75 - k * 0.7, 0.25 - k * 0.2); g.cone.material.opacity = (g.cone.userData.ear ? 0.14 : 0.3) + k * 0.3;
    }
  }

  beacons(dt) {
    const d = this.d, list = [];
    if (d.roam && !d.talk) for (const it of d.open()) if (!it.secret) list.push({ p: it.p, big: it.mark, h: it.h ?? (it.at instanceof Person || typeof it.at === 'string' && !d.has(it.at) ? 2.05 : undefined) });
    for (const m of d.markers) list.push({ p: m.p || d.pos(m), big: !m.small, h: m.h });
    while (this.marks.length < list.length) { const o = { b: beacon(), s: glint() }; this.v.dyn.add(o.b, o.s); this.marks.push(o); }
    this.marks.forEach((o, i) => {
      const m = list[i]; o.b.visible = !!m && !!m.big; o.s.visible = !!m && !m.big; if (!m) return;
      if (m.big) { o.b.position.set(m.p.x, m.p.y, m.p.z); o.b.material.uniforms.uK.value = this.v.indoor ? 0.5 : 1; }
      else { o.s.position.set(m.p.x, m.p.y + (m.h ?? 1.3) + Math.sin(this.v.time * 3 + i) * 0.05, m.p.z); o.s.rotation.y += dt * 2; }
    });
  }

  company(peers, dt) {
    const seen = new Set();
    for (const p of peers) {
      seen.add(p.id); let g = this.peers.get(p.id);
      const model = p.model || GANG.filter(m => m !== this.d.me.who)[p.id % 4];
      if (g && g.model !== model) { g.f.root.removeFromParent(); g.f.dispose(); this.peers.delete(p.id); g = null; }
      if (!g) { const f = this.make(model); if (!f) continue; f.move(0); this.peers.set(p.id, g = { f, model }); }
      g.f.root.position.set(p.x, p.y, p.z); g.f.root.rotation.y = p.ry; g.f.speed = Math.min(p.speed, 8);
      if (p.wave > 0) { p.wave -= dt; g.f.play('cheer'); } else if (p.anim) g.f.play(p.anim); else g.f.move();
      g.f.update(dt);
    }
    for (const [id, g] of this.peers) if (!seen.has(id)) { g.f.root.removeFromParent(); g.f.dispose(); this.peers.delete(id); }
  }

  lighting() {
    if (this.v.lighting?.on) { findSubject(this); this.cutNow = false; return; }
    const d = this.d, dark = this.v.look?.night && !this.v.indoor && this.shot && this.v.look.sunI < 1.5;
    if (dark) {
      this.fill ||= this.v.addLight([0, 0, 0], '#c8d4ff', 0, 7, 'fill');
      const h = this.shot.who ? this.headOf(this.shot.who) : this.at, to = V(this.pos.x - h.x, 0, this.pos.z - h.z), n = Math.min(2.2, to.length()); to.normalize();
      Object.assign(this.fill, { off: false, p: [h.x + to.x * n - to.z * 0.9, h.y + 0.9, h.z + to.z * n + to.x * 0.9], i: T.nightFill });
    } else if (this.fill) this.fill.off = true;
  }
  seat() {
    const C = this.v.contacts, cam = this.v.cam.position; C.begin();
    if (this.v.q.mat) {
      const k = T.contactShadow * (this.v.indoor ? 1 : this.v.look.night ? 0.8 : this.v.q.shadow ? 0.75 : 1);
      for (const id in this.figs) {
        const g = this.figs[id], r = g.f.root, a = g.a; if (!r.visible || a.b.free || a.dy > 0.3 || r.position.distanceToSquared(cam) > 1600) continue;
        if (a.animal) { const h = g.f.hipY * a.scale; C.add(a.x, r.position.y, a.z, h * 1.3 + 0.2, h * 2.4 + 0.2, a.ry, k * 0.8); }
        else if (/lie|fall|sleep|sprawl|crawl/.test(g.anim || '')) C.add(a.x, r.position.y, a.z, 1.1, 2.2, a.ry, k * 0.8);
        else if (r.position.distanceToSquared(cam) < 400 && g.f.bonePos) {
          // a broad pool beneath the body and a tight one under each foot that is down
          const y = r.position.y, sc = a.scale; g.f.bonePos('hips', hip);
          const low = clamp(1.3 - (hip.y - y) / sc, 0.3, 1);
          C.add(hip.x, y, hip.z, sc * 1.15, sc * 1.15, 0, k * 0.6 * (0.6 + 0.4 * low));
          for (const [ft, toe] of FEET) {
            g.f.bonePos(ft, foot); g.f.bonePos(toe, tip);
            const up = Math.max(0, Math.min(foot.y - 0.08 * sc, tip.y - 0.03 * sc) - y), on = 1 - clamp(up / (0.3 * sc), 0, 1); if (on <= 0) continue;
            const dx = tip.x - foot.x, dz = tip.z - foot.z;
            C.add(foot.x + dx * 0.5, y, foot.z + dz * 0.5, (0.26 + up) * sc, (0.46 + up) * sc, Math.atan2(dx, dz), Math.min(0.85, k * 1.3) * on);
          }
        } else C.add(a.x, r.position.y, a.z, a.scale, a.scale, 0, k * 0.7);
      }
      // things set down on the ground, vehicles above all
      const w = this.d.w;
      for (const id in this.props) {
        const o = this.props[id], P = o.P; if (!o.m.visible || Math.abs(P.rx || 0) > 0.3 || Math.abs(P.rz || 0) > 0.3) continue;
        if ((P.x - cam.x) ** 2 + (P.z - cam.z) ** 2 > 2500) continue;
        const B = footprint(P.model); if (!B) continue;
        const s = P.s || 1, gy = w.height(P.x, P.z, P.y), up = P.y + B.y * s - gy;
        if (up > 0.35 || up < -0.3) continue;
        const c = Math.cos(P.ry || 0), n = Math.sin(P.ry || 0), car = isCar(P.model);
        C.add(P.x + (B.x * c + B.z * n) * s, gy, P.z + (B.z * c - B.x * n) * s, B.w * s * (car ? 1.35 : 1.3) + 0.1, B.l * s * (car ? 1.2 : 1.3) + 0.1, P.ry || 0, Math.min(0.9, k * (car ? 1.5 : 0.9 * B.k)) * (1 - clamp(up / 0.35, 0, 1) * 0.7), car ? 1 : 0.7);
      }
    }
    C.end();
  }

  // ------------------------------------------------------------ camera
  sight(p, r) {
    const s = this.seen; if (s && s.p.distanceTo(p) + r <= s.r) return s.tris;
    const R = Math.max(r + 2, 6); this.v.world.updateMatrixWorld(true);
    this.seen = { p: p.clone(), r: R, tris: gather([this.v.world], p, R) }; return this.seen.tris;
  }
  // How much of the way from a to b is clear of scenery, 0..1, for cameras that move about.
  clear(a, b) { const A = v3(a), B = v3(b), L = A.distanceTo(B); if (L < 0.01) return 1; const t = this.sight(A, L); return t.length ? reach(t, A, B) / L : 1; }
  nearest(to = this.d.me) {
    let best = null, bd = 10;
    for (const id in this.d.cast) { const a = this.d.cast[id]; if (a === to || a.hidden || a.extra || a.animal) continue; const k = dist2(a.b, to.b); if (k < bd) { bd = k; best = a; } }
    return best;
  }
  frameOn(on, kind = 'mid', o = {}) { return compose(this, on, kind, o); }
  cut(x) {
    const d = this.d, C = d.camState;
    if (x.cam && typeof x.cam === 'object') { this.shot = { ...this.resolve(x.cam), t: 0, drift: x.cam.drift ?? 0.02 }; this.snap = true; return; }
    if (C.mode !== 'auto' && C.mode !== 'follow') return;
    const who = x.by && !x.by.hidden ? x.by : null;
    if (who && !who.isMe) this.partner = who;
    if (!this.partner || this.partner.hidden || d.cast[this.partner.id] !== this.partner || this.partner === d.me) this.partner = this.nearest();
    const turn = (a, b) => { if (a && b && a !== b && !a.fixed && !a.walker && !isSeated(a) && CALM.test(a.anim) && dist2(a, b) > 0.5 && dist2(a, b) < 8) { const ry = Math.atan2(b.x - a.x, b.z - a.z); if (Math.abs(wrap(ry - a.ry)) > 0.9) { a.face(ry, true); const g = this.figs[a.id]; if (g) { this.place(g); this.readHead(g); } } } };
    let other = who ? (who.isMe ? this.partner : d.me.hidden ? this.nearest(who) : d.me) : null;
    // when two others talk, cover the pair of them
    if (who && !who.isMe && this.lastBy && this.lastBy !== who && !this.lastBy.isMe && !this.lastBy.hidden && d.cast[this.lastBy.id] === this.lastBy && dist2(who, this.lastBy) < 5) other = this.lastBy;
    if (who && who !== this.lastBy) { this.prevBy = this.lastBy; this.lastBy = who; } else if (who && !who.isMe && this.prevBy && !this.prevBy.isMe && this.prevBy !== who && !this.prevBy.hidden && d.cast[this.prevBy.id] === this.prevBy) other = this.prevBy;
    if (who && other && !other.hidden) { turn(who, other); turn(other, who); }
    if (!x.ask) {
      if (!who && this.shot && this.shot.t < 5 && this.shot.vo) return;
      if (who && this.shot?.who === who && this.shot.t < T.coverHoldSec && !this.shot.vo && !this.shot.ask) return;
    }
    const s = cover(this, x, who, other);
    this.shot = { ...s, t: 0, drift: s.kind === 'ots' ? 0 : (this.shotN % 2 ? 1 : -1) * 0.015, auto: true, ask: !!x.ask }; this.snap = true;
  }
  resolve(C) {
    const d = this.d;
    if (C.mode === 'frame' || C.on) return { ...this.frameOn(C.on, C.kind, C), C };
    return { pos: v3(d.point(C.pos, C.h ?? 1.7)), at: v3(d.point(C.at, C.ah ?? 1.4)), fov: C.fov || 45, dof: C.dof ?? 0.4, C };
  }

  camera(dt) {
    const d = this.d, cam = this.v.cam, b = d.me.b, w = d.w, C = d.camState, portrait = cam.aspect < 1;
    let pos, at, fov = w.indoor ? T.fovIndoorDeg : T.fovDeg, k = 0, roll = 0; this.v.clearView = false; this.fnOut = null; this.v.held = d.frozen || d.stopT > 0; this.v.playing = !!d.game && !d.game.busy && !d.talk || !this.shot && C.mode !== 'fn';
    if (d.camN !== this.camN) {
      const was = this.camN; this.camN = d.camN; this.camT = 0;
      if (C.mode === 'shot' || C.mode === 'frame') { this.shot = { ...this.resolve(C), t: 0, drift: C.drift ?? (C.mode === 'frame' ? 0.02 : 0) }; if (C.blend && was >= 0) this.blend = 1; else this.snap = true; }
      else if (C.mode === 'fn') { this.shot = null; if (C.blend) this.blend = 1; else this.snap = true; }
      else { if (this.shot || C.snap) { this.yaw = C.yaw ?? b.ry; if (C.snap || was < 0) this.snap = true; else this.blend = 1; } else if (C.yaw !== undefined) this.yaw = C.yaw; if (C.pitch !== undefined) this.pitch = C.pitch; this.shot = null; }
    }
    this.camT += dt;
    const talking = d.talk || d.choice;
    if (this.cutFor) { const c = this.cutFor; this.cutFor = null; if (talking) this.cut(c); }
    else if (talking && !this.shot && talking.cam !== false && d.talk?.o.cam !== false && (C.mode === 'auto' || C.mode === 'follow')) this.cut(d.talk ? { by: d.talk.by, line: d.talk.line, cam: d.talk.o.cam } : { ask: true });
    if (this.shot?.auto && !talking) { this.linger = (this.linger || 0) + dt; if (this.linger > 0.15 || d.roam || d.game) { this.shot = null; this.yaw = C.yaw ?? b.ry; this.blend = 1; } } else this.linger = 0;

    if (this.cine) ({ pos, at, fov = 45 } = this.cine(dt, this));
    else if (this.shot) {
      const s = this.shot, S = s.C || {}; s.t += dt; const m = this.opts.motion;
      if (S.to || S.atTo) {
        const u = (ease[S.ease || 'inOut'])(clamp(s.t / (S.dur || 4), 0, 1));
        pos = v3(d.point(S.pos, S.h ?? 1.7)); at = v3(d.point(S.at, S.ah ?? 1.4));
        if (S.to) pos.lerp(v3(d.point(S.to, S.h ?? 1.7)), u); if (S.atTo) at.lerp(v3(d.point(S.atTo, S.ah ?? 1.4)), u);
        fov = s.fov + ((S.fovTo ?? s.fov) - s.fov) * u;
      } else if (s.sub) { ({ pos, at } = hold(this, s, dt, m)); fov = s.fov; }
      else {
        if (S.mode === 'shot' && (S.track || S.at instanceof Person || typeof S.at === 'string' && !d.has(S.at))) { s.at.lerp(v3(d.point(S.at, S.ah ?? 1.4)), 1 - Math.exp(-6 * dt)); if (S.track) s.pos.copy(v3(d.point(S.pos, S.h ?? 1.7))); }
        const off = s.pos.clone().sub(s.at); off.applyAxisAngle(V(0, 1, 0), s.drift * Math.min(s.t, 12) * m).multiplyScalar(1 - (S.mode === 'shot' ? S.push || 0 : 0.08) * Math.min(1, s.t / 10) * m);
        pos = s.at.clone().add(off); at = s.at; fov = s.fov;
      }
      roll = S.roll || 0; if (portrait) fov = tallFov(fov, cam.aspect, T.tallShotKeep, T.tallShotMaxDeg);
      this.v.clearView = !w.indoor; if (this.blend > 0) { this.blend -= dt; k = S.blend || T.camBlendPerSec; }
    } else if (C.mode === 'fn') {
      const r = this.fnOut = C.fn(dt, this); pos = v3(d.point(r.pos)); at = v3(d.point(r.at)); fov = r.fov || fov; if (portrait) fov = d.game ? tallFov(fov, cam.aspect, T.tallPlayKeep, T.tallPlayMaxDeg) : tallFov(fov, cam.aspect, T.tallShotKeep, T.tallShotMaxDeg); roll = r.roll || 0; k = r.k || 0;
      if (C.yaw === undefined) this.yaw = Math.atan2(at.x - pos.x, at.z - pos.z); else this.yaw = C.yaw;
      if (this.blend > 0) { this.blend -= dt * 1.5; k = C.blend; }
    } else {
      this.idleLook += dt;
      if (C.fixed !== undefined) this.yaw = this.snap ? C.fixed : dampAngle(this.yaw, C.fixed, 4, dt);
      else if (this.idleLook > 1.5 && b.speed > 1 && Math.abs(wrap(b.ry - this.yaw)) < 2.2) this.yaw = dampAngle(this.yaw, b.ry, (C.chase || T.camAutoFollowPerSec) * (this.autoFollow ? 3 : 1), dt);
      const target = V(b.x + b.vx * T.lookAheadM * 0.25, b.y + (C.height ?? T.camHeightM) - (isSeated(d.me) ? 0.4 : 0), b.z + b.vz * T.lookAheadM * 0.25);
      if (this.snap || this.pivot.distanceTo(target) > 10) this.pivot.copy(target); else { this.pivot.x = damp(this.pivot.x, target.x, T.camFollowPerSec, dt); this.pivot.z = damp(this.pivot.z, target.z, T.camFollowPerSec, dt); this.pivot.y = damp(this.pivot.y, target.y, 6, dt); }
      const want = (C.dist ?? (w.indoor ? T.camDistIndoorM : T.camDistM)) * this.zoom * (portrait ? 1.15 : 1), yaw = this.yaw, pitch = this.pitch;
      const dx = -Math.sin(yaw) * Math.cos(pitch), dz = -Math.cos(yaw) * Math.cos(pitch), hl = Math.hypot(dx, dz) || 1;
      const sh = (C.shoulder ?? T.camShoulderM * (w.indoor ? 0.7 : 1)) * (portrait ? 0.3 : 1), rx = -Math.cos(yaw), rz = Math.sin(yaw);
      const free = C.noclip;
      const shOk = free ? sh : Math.min(sh, Math.max(0, w.ray(this.pivot.x, this.pivot.z, rx, rz, sh + 0.25, 1.5) - 0.25));
      const o = V(this.pivot.x + rx * shOk, this.pivot.y, this.pivot.z + rz * shOk);
      let lim = free ? want : Math.min(want, Math.max(0.25, (w.ray(o.x, o.z, dx / hl, dz / hl, want * hl + 0.3, 1.5) - 0.3) / hl));
      if (w.indoor && pitch > 0.05 && !free) lim = Math.min(lim, Math.max(0.3, (w.ceil - 0.15 - o.y) / Math.sin(pitch)));
      this.dist = this.snap ? lim : damp(this.dist, lim, lim < this.dist ? T.camCollideInPerSec : T.camCollideOutPerSec, dt);
      pos = V(o.x + dx * this.dist, o.y + Math.sin(pitch) * this.dist, o.z + dz * this.dist);
      if (!w.indoor && !b.free) pos.y = Math.max(pos.y, w.height(pos.x, pos.z) + 0.3);
      at = o.clone().add(V(-dx * 2, -Math.sin(pitch) * 2, -dz * 2));
      fov = (C.fov || fov) + clamp((b.speed - 2.5) / 3, 0, 1) * T.fovRunAddDeg * this.opts.motion ; if (portrait) fov = tallFov(fov, cam.aspect, T.tallPlayKeep, T.tallFollowMaxDeg);
      if (this.blend > 0) { this.blend -= dt * 1.6; k = this.opts.motion > 0.3 ? T.camBlendPerSec : 0; }
      const me = this.figs[d.me.id]; if (me && !d.me.hidden && this.dist < 0.6) me.f.root.visible = false; else if (me && d.game && !d.me.hidden) for (const id in this.figs) { const o = this.figs[id]; if (o !== me && o.f.root.visible && Math.hypot(o.a.x - pos.x, o.a.z - pos.z) < 0.7) o.f.root.visible = false; }
      this.v.clearView = !w.indoor;
    }
    if (this.shot && !this.cine) {
      const sub = this.shot.who, fx = at.x - pos.x, fz = at.z - pos.z, L = Math.hypot(fx, fz) || 1;
      for (const id in this.figs) {
        const g = this.figs[id]; if (g.a.hidden || g.a.animal || this.shot.keep?.includes(g.a)) continue;
        let hide = pos.distanceTo(g.head) < 0.5;
        if (!hide && sub && g.a !== sub && !this.shot.cast?.includes(g.a) && (this.shot.auto || g.a.extra || this.shot.C?.clear)) { const px = g.head.x - pos.x, pz = g.head.z - pos.z, t = (px * fx + pz * fz) / L, off = Math.abs(px * fz - pz * fx) / L; hide = t > -0.3 && t < L - 0.3 && off < 0.3 + t * 0.25; }
        if (hide) g.f.root.visible = false;
      }
    }
    if (C.mode === 'fn' && !this.shot && !this.cine && d.game) { // bystanders keep out of the way of a game's camera
      const fx = at.x - pos.x, fz = at.z - pos.z, L = Math.hypot(fx, fz) || 1;
      for (const id in this.figs) { const g = this.figs[id]; if (!g.a.extra || g.a.temp || g.a.isMe) continue; const px = g.a.x - pos.x, pz = g.a.z - pos.z, t = (px * fx + pz * fz) / L, off = Math.abs(px * fz - pz * fx) / L; if (t > -0.4 && t < L - 0.6 && off < 0.5 + t * (d.game.clearView ? 0.4 : 0.2) && (d.game.clearView || t < 3.5)) g.f.root.visible = false; }
    }
    if (this.snap) { this.cutNow = this.cutWas = true; this.v.cut?.(); }
    if (this.snap || !k) { this.pos.copy(pos); this.at.copy(at); this.fov = this.snap || this.shot ? fov : damp(this.fov, fov, T.fovBlendPerSec, dt); }
    else { const e = 1 - Math.exp(-k * dt); this.pos.lerp(pos, e); this.at.lerp(at, e); this.fov = damp(this.fov, fov, k, dt); }
    this.snap = false; d.camYaw = this.yaw;
    cam.position.copy(this.pos); cam.lookAt(this.at); if (roll) cam.rotateZ(roll * (0.3 + 0.7 * this.opts.motion));
    if (!this.cine && !d.frozen) { const s = this.shot, own = C.sub?.(); shakeHand(this, cam, +(s ? s.C?.handheld ?? s.handheld ?? 0 : this.fnOut?.handheld ?? own?.handheld ?? C.handheld ?? 0) || 0); }
    const sway = (d.grades.drunk || 0) * this.opts.motion; if (sway > 0.01) cam.rotateZ(Math.sin(this.v.time * 0.9) * 0.06 * sway);
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    const s = this.trauma * this.trauma * this.opts.shake, t = this.v.time * 30;
    if (s > 0.001) { cam.position.x += Math.sin(t * 1.1) * s * T.shakeMaxM; cam.position.y += Math.sin(t * 1.7 + 1) * s * T.shakeMaxM; cam.rotateZ(Math.sin(t * 0.9 + 2) * s * T.shakeMaxRad); }
    // lift the subject clear of a tall gauge along the bottom
    const W = d.widget, lift = W && d.game && !d.talk && !this.cine && C.mode === 'fn' ? (W.k === 'beats' && W.lanes > 1 ? T.gaugeLift : W.k === 'grid' && portrait ? T.gaugeLift : 0) : 0;
    this.lift = this.lift === undefined ? lift : damp(this.lift, lift, 4, dt); if (Math.abs(this.lift - lift) < 0.002) this.lift = lift;
    if (Math.abs(cam.fov - this.fov) > 0.01 || this.lift !== (this.lifted || 0) || this.lift && cam.aspect !== this.liftA) {
      cam.fov = this.fov; this.lifted = this.lift; this.liftA = cam.aspect;
      if (this.lift) cam.setViewOffset(cam.aspect, 1, 0, this.lift, cam.aspect, 1); else if (cam.view?.enabled) cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    const f = this.shot || this.cine || C.mode === 'fn' ? this.at : b;
    this.v.focus.set(f.x, w.height(f.x, f.z, f.y), f.z);
  }
  project(x, y, z, out = {}) { const p = tmp.set(x, y, z).project(this.v.cam); out.x = p.x * 0.5 + 0.5; out.y = -p.y * 0.5 + 0.5; out.behind = p.z > 1; return out; }
}
