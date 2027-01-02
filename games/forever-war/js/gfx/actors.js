// Skinned figures. Model space: +y up, facing +z, feet at the origin.
import * as THREE from './three.js';
import { clamp, lerp, damp, smooth, dampAngle } from '../util.js';
import { loadPack, texture, geometry, subGeometry, loadKit, texCfg, wake, wakeKit } from './assets.js';
import { kitMaterial, skinMaterial } from './materials.js';

export const LIB = { clips: null, defs: new Map() };
let NB = 26, PAR = [], B = {}, UPPER, ARMS, ARMR, ARML, LEGS;

export function loadClips() {
  return LIB.job ||= loadPack('anim.bin').then(pk => {
    const { bones, par, clips } = pk.meta;
    NB = bones.length; PAR = par; B = Object.fromEntries(bones.map((b, i) => [b, i]));
    LIB.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767); LIB.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
    for (const k in clips) clips[k].name = k;
    LIB.clips = clips; LIB.B = B;
    CHAIN = bones.map((_, i) => { const c = []; for (let b = i; b >= 0; b = par[b]) c.unshift(b); return c; });
    UPPER = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
    ARMR = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)R$/.test(b) ? 1 : 0));
    ARML = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)L$/.test(b) ? 1 : 0));
    ARMS = Float32Array.from(bones, (b, i) => ARMR[i] + ARML[i]);
    LEGS = Float32Array.from(bones, (b, i) => 1 - UPPER[i]);
  });
}

export const CAMO = {
  green: ['#4a7f3a', '#4a7f3a', '#4a7f3a', 0], grey: ['#8d9092', '#74777a', '#a3a5a6', 0.6], white: ['#d8dadc', '#c0c4c8', '#e8e8e8', 0.4],
  jungle: ['#4a5a2c', '#6a5232', '#2c3a20', 1], desert: ['#b09a70', '#a08a60', '#c0aa80', 0.5], black: ['#4a4e55', '#5c6068', '#3c3e44', 0.5],
  olive: ['#5c6446', '#4a5038', '#6c7050', 0.6], slate: ['#4c5866', '#3c4652', '#66727e', 0.6], rust: ['#8a5a3a', '#6a4630', '#a07050', 0.6],
  blue: ['#3a6a9a', '#2e567e', '#5a86b0', 0.5],
};
const MODELS = new Set(['suit', 'suit2', 'tauran', 'tauran2', 'grazer', 'shark', 'cat']);

export function loadBody(name) {
  if (!LIB.defs.has(name)) LIB.defs.set(name, (async () => {
    await loadClips();
    if (MODELS.has(name)) {
      const kit = await loadKit(name), o = kit.objs[name], r = kit.rig;
      const g = subGeometry(o.geo, o.groups[0][1], o.groups[0][2]);
      const lod = o.lod ? subGeometry(o.geo, o.lod[0][1], o.lod[0][2]) : g;
      const si = o.geo.attributes.skinIndex.array; for (let i = 0; i < si.length; i++) if (si[i] >= r.bones.length) si[i] = 0;
      return { name, kit, J: r.J, par: r.par, bones: r.bones, geo: g, lod, marks: o.marks, custom: r.bones.length !== NB, h: o.box.max.y };
    }
    const [pk, map, nrm] = await Promise.all([loadPack(`cast/${name}.bin`), texture(`cast/${name}.webp`), texCfg.detail ? texture(`cast/${name}_n.webp`, { srgb: false }) : null]);
    const m = pk.meta, g = geometry(pk, m), [a, b, c] = m.r;
    const face = m.FJ ? { J: [...m.J, ...m.FJ], par: [...PAR, B.head, B.head, B.head] } : { J: m.J, par: PAR };
    return { name, ...face, face: !!m.FJ, geo: subGeometry(g, 0, a), hair: b ? hairGeometry(g, a, b, m.eye) : null, lod: subGeometry(g, a + b, c), map, nrm, female: !!m.f, marks: {}, h: m.eye[1] + 0.12 };
  })());
  return LIB.defs.get(name).then(d => touchBody(d)?.then(() => d) || d);
}
export const touchBody = d => (d.kit ? wakeKit(d.kit) : wake(d.map, d.nrm));

// Hair cards come in opposed pairs. Keep one of each and light them as a single volume around the skull.
function hairGeometry(g, start, count, eye) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, keep = [], seen = new Set();
  const key = i => `${Math.round(P[i * 3] * 2000)},${Math.round(P[i * 3 + 1] * 2000)},${Math.round(P[i * 3 + 2] * 2000)}`;
  const cz = eye[2] - 0.09, cy = eye[1] + 0.02;
  for (let t = start; t < start + count; t += 3) {
    const k = [key(I[t]), key(I[t + 1]), key(I[t + 2])].sort().join('|');
    if (seen.has(k)) continue; seen.add(k);
    for (let j = 0; j < 3; j++) {
      const i = I[t + j] * 3, x = P[i], y = Math.max(P[i + 1] - cy, -0.04) + 0.03, z = P[i + 2] - cz, l = Math.hypot(x, y, z) || 1;
      N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; keep.push(I[t + j]);
    }
  }
  const h = subGeometry(g, start, count); h.setIndex(keep); h.setDrawRange(0, keep.length); return h;
}

// ------------------------------------------------------------------ poses
const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
const copyPose = (d, s) => { d.q.set(s.q); d.h.set(s.h); };
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    let x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
// pre-multiply a rotation in the parent's frame
function rot(P, bone, ax, ay, az, ang) {
  if (!ang) return;
  const o = B[bone] * 4, s = Math.sin(ang / 2), q = P.q, x = ax * s, y = ay * s, z = az * s, w = Math.cos(ang / 2);
  const bx = q[o], by = q[o + 1], bz = q[o + 2], bw = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
// set an absolute local rotation, optionally blended
function setE(P, bone, x, y, z, w = 1, order = 'YXZ') {
  const o = B[bone] * 4; _q.setFromEuler(_e.set(x, y, z, order));
  if (w < 1) { _q2.fromArray(P.q, o).slerp(_q, w); _q2.toArray(P.q, o); } else _q.toArray(P.q, o);
}
let T1, T2;
const _w = new THREE.Quaternion(), _w2 = new THREE.Quaternion(), _w3 = new THREE.Quaternion(), _f = new THREE.Vector3(), _g = new THREE.Vector3();
// Model-space rotation of a bone and of its parent.
function worldQ(P, i, out, parent) {
  const chain = CHAIN[i]; out.identity();
  for (let k = 0; k < chain.length; k++) { if (k === chain.length - 1 && parent) parent.copy(out); out.multiply(_q.fromArray(P.q, chain[k] * 4)); }
  return out;
}
let CHAIN;
// Turn a bone by a share of a model-space rotation.
function turnBone(P, bone, delta, k) {
  const i = B[bone]; worldQ(P, i, _w, _w2);
  _w.premultiply(_w3.identity().slerp(delta, k));
  _w.premultiply(_w2.invert()).toArray(P.q, i * 4);
}
const _d = new THREE.Quaternion();
// Hold the eyes on a direction (yaw, pitch in model space), keeping a little of the clip's own motion.
function gaze(P, yaw, pitch, w) {
  for (const [bone, k] of [['neck', 0.45], ['head', 1]]) {
    _f.set(0, 0, 1).applyQuaternion(worldQ(P, B[bone], _w));
    _g.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    _d.setFromUnitVectors(_f, _g); turnBone(P, bone, _d, k * w);
  }
}

function buildRig(def) {
  const n = def.par.length, bones = [], J = def.J;
  for (let i = 0; i < n; i++) {
    const b = new THREE.Bone(), p = def.par[i];
    if (p < 0) b.position.set(J[i * 3], J[i * 3 + 1], J[i * 3 + 2]);
    else { b.position.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); bones[p].add(b); }
    bones.push(b);
  }
  bones[0].updateMatrixWorld(true);
  return { bones, skel: new THREE.Skeleton(bones) };
}

class Body {
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    const { bones, skel } = buildRig(def); this.bones = bones; this.skel = skel;
    this.inner.add(bones[0]);
    this.mat = def.kit ? kitMaterial(def.kit, { own: true, actor: true, camo: !!o.camo || def.name.startsWith('suit'), glow: o.glow ?? 3 }) : skinMaterial(def.map, def.nrm, false);
    this.u = this.mat.userData.u;
    const mk = (g, m) => { const s = new THREE.SkinnedMesh(g, m); s.bind(skel, new THREE.Matrix4()); s.frustumCulled = false; s.boundingSphere = new THREE.Sphere(g.boundingSphere.center.clone(), g.boundingSphere.radius * 1.5); s.castShadow = o.shadow !== false; s.receiveShadow = true; this.inner.add(s); return s; };
    this.mesh = mk(def.geo, this.mat);
    if (def.hair) { this.hairMat = skinMaterial(def.map, null, true); this.hairMat.userData.u.uFlash = this.u.uFlash; this.hairMat.userData.u.uDye = this.u.uDye; this.hair = mk(def.hair, this.hairMat); this.hair.castShadow = this.hair.receiveShadow = false; }
    if (o.camo && this.u.uCamoA) this.setCamo(o.camo);
    if (o.dye) this.u.uDye?.value.set(...o.dye, 0);
    this.scale = o.scale || 1; this.inner.scale.setScalar(this.scale);
    this.t = o.seed || 0; this.yaw = 0; this.far = false; this.flash = 0; this.flashC = new THREE.Color(1, 0.8, 0.6);
  }
  setCamo(name) {
    const c = CAMO[name] || CAMO.grey; this.camo = name;
    this.u.uCamoA.value.set(c[0]); this.u.uCamoB.value.set(c[1]); this.u.uCamoC.value.set(c[2]); this.u.uCamoK.value = c[3];
  }
  setFar(f) { if (f === this.far) return; this.far = f; this.mesh.geometry = f ? this.def.lod : this.def.geo; if (this.hair) this.hair.visible = !f; }
  hit(c = 0xffc8a0, k = 1) { this.flashC.set(c); this.flash = k; }
  tickFlash(dt) { this.flash = Math.max(0, this.flash - dt * 7); this.u.uFlash.value.copy(this.flashC).multiplyScalar(this.flash * (this.flashK ?? 1)); }
  bone(n) { return this.bones[this.def.custom ? this.def.bones.indexOf(n) : B[n]]; }
  // attach an object at a model-space point, following a bone
  attach(n, obj, at) {
    const i = this.def.custom ? this.def.bones.indexOf(n) : B[n], J = this.def.J;
    if (at) obj.position.set(at[0] - J[i * 3], at[1] - J[i * 3 + 1], at[2] - J[i * 3 + 2]);
    this.bones[i].add(obj); return obj;
  }
  joint(n, out = new THREE.Vector3()) { return this.bone(n).getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.hairMat?.dispose(); this.skel.dispose(); }
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Figure extends Body {
  constructor(def, o = {}) {
    super(def, o);
    T1 ||= newPose(); T2 ||= newPose();
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.leg = def.J[1]; this.phase = (o.seed || 0) % 1; this.state = ''; this.fade = 1; this.fadeT = 0.15; this.init = false;
    this.sp = 0; this.move = 0; this.aimW = 0; this.crouchW = 0; this.guardW = 0; this.carryW = 0; this.air = 0; this.lookA = 0; this.lean = 0; this.recoil = 0; this.flinch = 0;
    this.stT = 0; this.n = 0; this.alien = def.name.startsWith('tauran'); this.heavy = def.name.startsWith('suit');
    this.held = {};
    if (def.face) { this.jaw = this.bones[NB]; this.lids = this.bones[NB + 1]; this.brows = this.bones[NB + 2]; this.browY = this.brows.position.y; this.mouth = 0; this.brow = 0; this.blinkT = 1 + (o.seed || 0) % 3; }
  }
  // Jaw follows the loudness of the voice; eyes blink; brows lift on stress.
  face(dt, s) {
    const want = s.mouth || 0;
    this.mouth = damp(this.mouth, want, want > this.mouth ? 30 : 18, dt);
    this.brow = damp(this.brow, want, 4, dt);
    this.jaw.rotation.x = this.mouth * 0.1;
    this.brows.position.y = this.browY + this.brow * 0.004;
    this.blinkT -= dt; if (this.blinkT < -0.16) this.blinkT = 2 + ((this.t * 7.31) % 3.5);
    const shut = s.st === 'dead' || s.st === 'down' ? 1 : this.blinkT < 0 ? Math.sin(-this.blinkT / 0.16 * Math.PI) : 0;
    this.lids.rotation.x = shut * 0.75;
  }
  hold(slot, obj) {
    if (this.held[slot]) this.held[slot].removeFromParent();
    this.held[slot] = obj; if (!obj) return;
    if (slot === 'hand') { // grip in the right hand: prop +y runs out of the thumb side
      const g = new THREE.Group(); g.add(obj); g.position.set(-0.08, -0.03, 0);
      _m.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)); g.quaternion.setFromRotationMatrix(_m);
      this.bone('handR').add(g); this.held[slot] = g;
    } else if (slot === 'handL') {
      const g = new THREE.Group(); g.add(obj); g.position.set(0.08, -0.03, 0);
      _m.makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)); g.quaternion.setFromRotationMatrix(_m);
      this.bone('handL').add(g); this.held[slot] = g;
    } else this.inner.add(obj);
  }

  loco(P, dt, s) {
    const C = LIB.clips, F = this.def.female, sp = Math.abs(s.speed || 0);
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const v = this.sp / (this.leg * this.scale);
    const walk = C[F ? 'walkF' : 'walk'], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'], spr = C.sprint;
    let a = walk, b = jog, k = 0;
    if (v > run.v) { a = run; b = spr; k = clamp((v - run.v) / (spr.v - run.v), 0, 0.7); }
    else if (v > jog.v) { a = jog; b = run; k = (v - jog.v) / (run.v - jog.v); }
    else k = clamp((v - walk.v * 1.2) / (jog.v * 0.85 - walk.v * 1.2), 0, 1);
    const stride = lerp(a.v * a.d, b.v * b.d, k) * (this.alien ? 1.3 : 1);
    this.phase += (s.back ? -1 : 1) * dt * Math.min(v, 12) / stride;
    sample(C[s.idle || this.o.idle || (F ? 'idleF' : 'idle')], this.t, P);
    const ease = (key, on, r = 10) => (this[key] = this.init ? damp(this[key], on ? 1 : 0, r, dt) : +!!on);
    if (ease('guardW', s.guard, 8) > 0.01) blend(P, sample(C[s.guard === 2 ? 'guard2' : 'guard'], this.t, T1), this.guardW);
    const mw = clamp((sp - 0.15) / 0.7, 0, 1); this.move = this.init ? damp(this.move, mw, 14, dt) : mw;
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, T1);
      if (k > 0.01) blend(T1, sample(b, this.phase * b.d, T2), k);
      if (this.alien) { // stiff, bounding gait
        for (const n of ['shL', 'shR']) { _q.fromArray(T1.q, B[n] * 4).slerp(_q2.identity(), 0.6).toArray(T1.q, B[n] * 4); }
        T1.h[1] += Math.abs(Math.sin(this.phase * Math.PI * 2)) * 0.12 * clamp(v / 4, 0, 1);
      }
      blend(P, T1, this.move);
    }
    if (ease('crouchW', s.crouch, 12) > 0.01) {
      sample(C.crouch, this.t, T1);
      if (this.move > 0.01) { const sw = Math.sin(this.phase * Math.PI * 2) * 0.45 * this.move; rx(T1, 'thL', sw); rx(T1, 'thR', -sw); rx(T1, 'shL', Math.max(0, -sw)); rx(T1, 'shR', Math.max(0, sw)); }
      blend(P, T1, this.crouchW);
    }
    if (s.armed && !s.aim) blend(P, sample(C.gun, this.t, T1), 0.85, UPPER);
    if (ease('aimW', s.aim, 18) > 0.01) {
      const p = clamp(s.pitch || 0, -1, 1);
      sample(C.aim, 0, T1);
      if (Math.abs(p) > 0.02) blend(T1, sample(p > 0 ? C.aimUp : C.aimDn, 0, T2), Math.min(1, Math.abs(p) / 1.1));
      blend(P, T1, this.aimW, this.move > 0.3 || this.crouchW > 0.3 ? UPPER : null);
      if (this.recoil > 0.01) { rx(P, 'chest2', -0.08 * this.recoil); rx(P, 'uaR', -0.12 * this.recoil); }
    }
    if (s.block) blend(P, sample(C.shield, this.t, T1), 1, UPPER);
    else if (this.held.shield) blend(P, sample(C.shield, this.t, T1), 0.8, ARML);
    if (ease('carryW', s.carry, 8) > 0.01) {
      const w = this.carryW;
      for (const [sd, sg] of [['L', 1], ['R', -1]]) {
        setE(P, 'clav' + sd, 0, 0, 0, w);
        setE(P, 'ua' + sd, 0, -sg * 1.35, -sg * 0.75, w, 'YZX');
        setE(P, 'fa' + sd, 0, -sg * 0.5, sg * 0.9, w, 'ZYX');
        setE(P, 'hand' + sd, 0, 0, 0, w);
      }
      rx(P, 'spine', -0.08 * w);
    }
    if (s.bow) { // draw pose
      const d = s.draw || 0;
      setE(P, 'chest2', 0, -0.9, 0, 1); setE(P, 'head', 0, 0.8, 0, 1);
      setE(P, 'clavL', 0, 0, 0); setE(P, 'uaL', 0, -0.6, 0.05 + (s.pitch || 0) * 0.5, 1, 'YZX'); setE(P, 'faL', 0, 0, 0); setE(P, 'handL', 0, 0, 0);
      setE(P, 'clavR', 0, 0, 0); setE(P, 'uaR', 0, 2.3 - d * 1.6, 0, 1, 'YZX'); setE(P, 'faR', 0, 0.6 + d * 1.9, 0); setE(P, 'handR', 0, 0, 0);
    }
  }

  // s: {x,y,z,yaw,speed,back,air,st,stT,clip,clipT,aim,pitch,crouch,guard,carry,look,block,bow,draw,armed,roll,tilt}
  update(dt, s) {
    const C = LIB.clips, P = this.tgt;
    this.t += dt; this.tickFlash(dt);
    this.recoil = damp(this.recoil, 0, 14, dt); this.flinch = damp(this.flinch, 0, 10, dt);
    this.yaw = this.init && !s.snap ? dampAngle(this.yaw, s.yaw || 0, s.turn || 14, dt) : (s.yaw || 0);
    const st = s.st || 'move';
    const entered = st !== this.lastSt || (s.stN !== undefined && s.stN !== this.lastN);
    if (entered) { this.stT = 0; this.n++; } else this.stT += dt;
    this.lastSt = st; this.lastN = s.stN;
    const T = s.stT ?? this.stT;
    let key = st, fade = 0.15, tilt = s.tilt || 0, lift = 0;
    const play = (n, t) => sample(C[n] || C.idle, t, P);
    const blow = (n, t, lead = 0.08, rate = 1.4) => { const c = C[n], h = c.h ?? c.d * 0.4, t0 = Math.max(0, h - 0.18); play(n, t < lead ? lerp(t0, h, t / lead) : h + (t - lead) * rate); };
    if (s.clip) { key = 'c' + s.clip; fade = s.fade ?? 0.25; play(s.clip, s.clipT ?? this.t); }
    else switch (st) {
      case 'strike': { const mv = s.moves || this.o.moves || ['slash', 'slash2', 'heavy']; key = 'strike' + this.n; fade = 0.05; blow(mv[(s.stN ?? this.n) % mv.length], T); break; }
      case 'throw': key = 'throw' + this.n; fade = 0.06; blow('throw', T, 0.12, 1.3); break;
      case 'wind': { const mv = this.o.moves || ['slash', 'heavy']; const c = C[mv[this.n % mv.length]]; const hold = Math.max(0.02, c.h - 0.12); key = 'wind' + this.n; fade = 0.12; sample(c, lerp(0, hold, smooth(T / (s.wind || 0.5))), P); this.windClip = c; break; }
      case 'swing': { const c = this.windClip || C.slash; key = 'swing' + this.n; fade = 0.04; sample(c, c.h - 0.12 + T * 1.3, P); break; }
      case 'dodge': key = 'dodge' + this.n; fade = 0.05; if (this.heavy) { play('dash', 0.1 + T * 1.4); } else play('roll', 0.12 + T * 2.6); break;
      case 'hurt': key = 'hurt' + this.n; fade = 0.05; play(this.n % 2 ? 'hit' : 'hit2', T * 1.1); break;
      case 'dead': fade = 0.08; play(s.slow || (!this.heavy && !this.alien && !s.knock) ? 'die' : 'knock', (s.slow ? 0.2 : 0.05) + T * 1.1); break;
      case 'down': fade = 0.2; play('knock', 0.05 + T); break;
      case 'lie': fade = 0.3; play('knock', 5); break;
      case 'getup': fade = 0.1; play('getup', 0.2 + T * 1.6); break;
      case 'work': fade = 0.2; play('work', this.t * 1.2); break;
      case 'use': fade = 0.15; this.loco(P, dt, s); blend(P, sample(C.reach, 0.3 + (T % 0.8), T1), 1, UPPER); break;
      case 'sit': fade = 0.3; play('sit', this.t); break;
      case 'talk': fade = 0.3; play('talk', this.t); break;
      case 'kneel': fade = 0.3; play('crouch', this.t); break;
      case 'stun': fade = 0.1; play('stun', this.t * 1.4); rx(P, 'spine', 0.2); break;
      case 'cheer': fade = 0.2; play('raise', Math.min(T, 0.7)); break;
      case 'float': fade = 0.4; play('float', this.t * 0.8); tilt += Math.sin(this.t * 0.7) * 0.2; break;
      case 'prone': case 'swim': {
        fade = 0.25; play('idle', 0); tilt += 1.45; lift = st === 'prone' ? 0.22 : 0;
        const sw = st === 'swim' ? Math.sin(this.t * 7) * 0.25 : 0;
        setE(P, 'hips', 0, 0, 0); setE(P, 'spine', -0.1, 0, 0); setE(P, 'chest', -0.1, 0, 0); setE(P, 'chest2', -0.1, 0, 0); setE(P, 'neck', -0.4, 0, 0); setE(P, 'head', -0.5, 0, 0);
        for (const [sd, sg] of [['L', 1], ['R', -1]]) {
          setE(P, 'clav' + sd, 0, 0, 0); setE(P, 'ua' + sd, 0, -sg * 0.25, sg * 1.2, 1, 'ZYX'); setE(P, 'fa' + sd, 0, -sg * 0.3, 0); setE(P, 'hand' + sd, 0, 0, 0);
          setE(P, 'th' + sd, sw * sg, 0, sg * 0.08); setE(P, 'sh' + sd, 0.15 + Math.max(0, sw * sg), 0, 0); setE(P, 'ft' + sd, 0.6, 0, 0);
        }
        P.h[0] = 0; P.h[1] = 1; P.h[2] = 0; break;
      }
      default: {
        key = 'move'; fade = 0.18;
        const acc = clamp((Math.abs(s.speed || 0) - this.sp) * 0.04, -0.12, 0.15);
        this.loco(P, dt, s);
        this.lean = damp(this.lean, acc, 8, dt); rx(P, 'spine', this.lean);
        this.air = damp(this.air, s.air ? 1 : 0, s.air ? 14 : 20, dt);
        if (this.air > 0.01) blend(P, sample((s.vy || 0) > 1 ? C.jump : C.fall, (s.vy || 0) > 1 ? 0.35 : this.t, T1), this.air, this.aimW > 0.5 ? LEGS : null);
      }
    }
    if (this.flinch > 0.01) { rx(P, 'chest', -0.2 * this.flinch); rx(P, 'head', -0.2 * this.flinch); }
    if (this.jaw) { if (!this.far) this.face(dt, s); if (this.brow > 0.01) { rx(P, 'head', this.brow * 0.05); rz(P, 'head', Math.sin(this.t * 1.7) * 0.03 * this.brow); } }
    // in conversation both people keep their eyes on each other
    const gz = s.gaze && (st === 'talk' || st === 'move') && !s.clip && !this.alien;
    this.gazeW = !this.init || s.snap ? +!!gz : damp(this.gazeW || 0, gz ? 1 : 0, 5, dt);
    if (gz) { this.gazeY = this.gazeW < 0.05 || s.snap ? s.gaze[0] : damp(this.gazeY ?? s.gaze[0], s.gaze[0], 8, dt); this.gazeP = s.gaze[1]; }
    if (this.gazeW > 0.01) gaze(P, clamp(this.gazeY || 0, -1.2, 1.2) + Math.sin(this.t * 0.9) * 0.03, clamp(this.gazeP || 0, -0.4, 0.4) - (this.brow || 0) * 0.04 + Math.sin(this.t * 1.3) * 0.015, this.gazeW * 0.8);
    this.lookA = damp(this.lookA, clamp(gz ? 0 : s.look || 0, -1.1, 1.1), 6, dt);
    if (Math.abs(this.lookA) > 0.01) { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    if (this.alien) { rz(P, 'chest2', Math.sin(this.t * 1.3) * 0.04); }
    if (key !== this.state) { if (this.init) { copyPose(this.from, this.cur); this.fade = 0; this.fadeT = fade; } this.state = key; }
    if (!this.init || s.snap) { copyPose(this.cur, P); this.fade = 1; this.tilt = tilt; this.lift = lift; this.init = true; }
    else {
      this.fade = Math.min(1, this.fade + dt / this.fadeT); copyPose(this.cur, P);
      if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
      this.tilt = damp(this.tilt, tilt, 10, dt); this.lift = damp(this.lift, lift, 10, dt);
    }
    this.apply(s);
  }

  apply(s) {
    const { q, h } = this.cur, J = this.def.J;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.fromArray(q, i * 4).normalize();
    const hb = this.bones[0];
    hb.position.set(h[0] * this.leg, h[1] * this.leg + this.lift / this.scale, h[2] * this.leg + J[2]);
    if (Math.abs(this.tilt) > 1e-3) hb.quaternion.premultiply(_q.setFromAxisAngle(_v.set(1, 0, 0), this.tilt));
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.set(0, this.yaw, s.roll || 0, 'YXZ');
    // props carried in the body frame
    const H = this.held;
    if (H.gun || H.shield || H.load || H.bow) {
      this.inner.updateMatrixWorld(true);
      const loc = (n, o) => this.inner.worldToLocal(this.bones[B[n]].getWorldPosition(o));
      const dead = this.lastSt === 'dead' || this.lastSt === 'down' || this.lastSt === 'lie';
      if (H.gun) {
        H.gun.visible = !dead; loc('handR', H.gun.position);
        const p = this.aimW > 0.5 ? (s.pitch || 0) : -0.5;
        H.gun.rotation.set(-p, this.aimW > 0.5 ? 0 : 0.5, 0, 'YXZ');
      }
      if (H.bow) { H.bow.visible = !dead; loc('handL', H.bow.position); H.bow.rotation.set(-(s.pitch || 0), 0, s.bow ? 0.15 : 1.2, 'YXZ'); }
      if (H.shield) {
        H.shield.visible = !dead; loc('handL', _v); loc('chest2', _v2);
        H.shield.position.set(s.block ? 0.05 : _v.x + 0.08, s.block ? _v2.y - 0.1 : _v.y, Math.max(_v.z, _v2.z + 0.25) + 0.12);
        H.shield.rotation.set(-0.05, s.block ? 0 : 0.5, 0);
      }
      if (H.load) { loc('handL', _v); loc('handR', _v2); H.load.position.addVectors(_v, _v2).multiplyScalar(0.5); H.load.position.y += 0.08; H.load.position.z += 0.1; }
    }
    for (const k of ['hand', 'handL']) if (H[k]) H[k].visible = this.lastSt !== 'dead';
  }
  muzzle(out) {
    if (this.held.gun) { this.held.gun.updateWorldMatrix(true, false); return this.held.gun.localToWorld(out.set(0, 0.05, 0.6)); }
    const mk = this.def.marks.muzzle;
    if (mk && this.heavy) { const i = B.faR, J = this.def.J; return this.bones[i].localToWorld(out.set(mk[0] - J[i * 3], mk[1] - J[i * 3 + 1], mk[2] - J[i * 3 + 2])); }
    return this.joint('handR', out);
  }
}

// Procedurally animated creatures.
export class Beast extends Body {
  constructor(def, o = {}) { super(def, o); this.phase = 0; this.dead = 0; this.idx = Object.fromEntries(def.bones.map((b, i) => [b, i])); this.sit = 0; this.gait = 0; }
  b(n) { return this.bones[this.idx[n]]; }
  update(dt, s) {
    this.t += dt; this.tickFlash(dt);
    this.yaw = this.init && !s.snap ? dampAngle(this.yaw, s.yaw || 0, s.turn || 6, dt) : (s.yaw || 0); this.init = true;
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.set(0, this.yaw, 0);
    const sp = Math.abs(s.speed || 0), J = this.def.J, t = this.t;
    this.dead = s.st === 'dead' ? Math.min(1, this.dead + dt * 2.5) : 0;
    const d = smooth(this.dead), alive = 1 - d;
    if (this.def.name === 'grazer') {
      this.gait = damp(this.gait, clamp(sp / 1.5, 0, 1), 8, dt); this.phase += dt * (2 + sp * 3.2);
      this.sit = damp(this.sit, s.st === 'sit' ? 1 : 0, 4, dt);
      const g = this.gait * alive, ph = this.phase;
      [['legL', 'shinL', 0], ['legR', 'shinR', 2.1], ['legF', 'shinF', 4.2]].forEach(([a, c, o], i) => {
        const sw = Math.sin(ph + o) * 0.4 * g, kn = Math.max(0, Math.cos(ph + o)) * 0.5 * g;
        this.b(a).rotation.set(sw - (i < 2 ? this.sit * 1.1 : this.sit * 0.5) - d * 0.6, 0, 0); this.b(c).rotation.set(kn + (i < 2 ? this.sit * 1.6 : 0) + d * 0.8, 0, 0);
      });
      const body = this.b('body');
      body.position.y = J[1] + Math.abs(Math.sin(ph * 1.5)) * 0.04 * g - this.sit * 0.25 - d * 0.35;
      body.rotation.set(-this.sit * 0.35, 0, Math.sin(ph) * 0.04 * g + d * 1.3);
      const graze = (s.st === 'graze' || (!s.st && g < 0.1)) ? 0.5 + Math.sin(t * 0.8) * 0.3 : 0;
      this.gz = damp(this.gz || 0, graze * (1 - this.sit), 3, dt);
      this.b('chest').rotation.set(this.gz * 0.5 + Math.sin(t * 1.6) * 0.02 * alive, 0, 0);
      this.b('head').rotation.set(this.gz * 0.6 + Math.sin(t * 5) * 0.04 * alive * (this.gz > 0.3 ? 1 : 0), Math.sin(t * 0.5) * 0.25 * alive, 0);
      this.b('arm').rotation.set(Math.sin(t * 2.2) * 0.4 * alive - 0.3, 0, 0); this.b('fore').rotation.set(-0.5 + Math.sin(t * 2.2 + 1) * 0.4, 0, 0);
    } else if (this.def.name === 'shark') {
      this.phase += dt * (2.5 + sp * 0.35);
      this.root.rotation.set(-(s.pitch || 0), this.yaw, d * 2.6 + (s.roll || 0), 'YXZ');
      for (let i = 1; i < 6; i++) this.b('b' + i).rotation.y = Math.sin(this.phase - i * 0.8) * (0.06 + i * 0.035) * (0.2 + 0.8 * alive) + (s.bend || 0) * 0.15;
      this.b('b0').rotation.y = -Math.sin(this.phase) * 0.05 * alive;
      this.jaw = damp(this.jaw || 0.1, s.open ? 0.55 : 0.12 + Math.sin(t * 2) * 0.04, 8, dt);
      this.b('jaw').rotation.x = this.jaw;
    } else {
      this.phase += dt * sp * 14; const g = clamp(sp, 0, 1);
      this.b('body').position.y = J[1] + Math.abs(Math.sin(this.phase)) * 0.015 * g;
      this.b('head').rotation.y = Math.sin(t * 0.7) * 0.5; this.b('tail').rotation.z = Math.sin(t * 2.5) * 0.35;
    }
  }
}

export async function makeActor(name, o) { const d = await loadBody(name); return d.custom ? new Beast(d, o) : new Figure(d, o); }
