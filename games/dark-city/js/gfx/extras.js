// Decals, light shafts, planar reflections, contact shadows and screen ripples.
import * as THREE from '../vendor/three.js';
import { META } from './meta.js';
import { GOBOS } from './lights.js';
import { U } from './shared.js';
import { hash } from '../core/util.js';

export const v3 = (p, out = new THREE.Vector3()) => (!p ? out.set(0, 0, 0) : p.isVector3 ? out.copy(p) : Array.isArray(p) || ArrayBuffer.isView(p) ? out.set(p[0], p[1], p[2]) : out.set(p.x || 0, p.y || 0, p.z || 0));
export const col = c => (c && c.isColor ? c.clone() : Array.isArray(c) ? new THREE.Color().setRGB(c[0], c[1], c[2]) : new THREE.Color(c));

// ---------------------------------------------------------------- decals
// kind: [default size in m, lies on the ground, may be turned freely]
const DECAL = {
  crack: [1.6, 0, 1], stain: [1.2, 0, 1], leak: [1.8, 0, 0], soot: [1.6, 0, 0], grime: [1.6, 0, 1], scuff: [1.0, 0, 0], poster: [1.1, 0, 0], newspaper: [0.6, 1, 1],
  puddle: [2.5, 1, 1], oil: [1.4, 1, 1], manhole: [0.8, 1, 1], spiral: [1.0, 0, 1], scrawl: [1.8, 0, 0], blood: [0.9, 1, 1], smear: [1.0, 0, 0], footprints: [2.2, 1, 1],
  leaves: [1.6, 1, 1], papers: [1.2, 1, 1], chalk: [1.6, 1, 0],
};
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();

export function decalGeometry(kind, pos, normal, size, o = {}) {
  const cells = META.decals.cells[kind] || META.decals.cells.stain, D = DECAL[kind] || DECAL.stain;
  const P = v3(pos), N = v3(normal || (D[1] ? [0, 1, 0] : [0, 0, 1])).normalize();
  const h = o.seed !== undefined ? hash(String(o.seed)) : hash(`${kind}${P.x.toFixed(2)},${P.y.toFixed(2)},${P.z.toFixed(2)}`);
  const rnd = (h % 10007) / 10007;
  const cell = cells[(o.variant ?? (h >>> 3)) % cells.length];
  const [w, hh] = Array.isArray(size) ? size : [size || D[0], size || D[0]];
  const ground = Math.abs(N.y) > 0.7;
  // up the wall, or along -Z on the ground
  _y.set(0, 1, 0); if (ground) _y.set(0, 0, -1);
  if (o.up) v3(o.up, _y);
  _x.crossVectors(_y, N); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(N, _x);
  const rot = o.rot ?? o.rotation ?? o.angle ?? ((D[2] || (ground && kind !== 'chalk')) ? rnd * Math.PI * 2 : kind === 'poster' ? (rnd - 0.5) * 0.08 : 0);
  _x.applyAxisAngle(N, rot); _y.applyAxisAngle(N, rot);
  const { cols, rows } = META.decals, cu = cell % cols, cv = Math.floor(cell / cols), pad = 0.004;
  const u0 = cu / cols + pad, u1 = (cu + 1) / cols - pad, v1 = 1 - cv / rows - pad, v0 = 1 - (cv + 1) / rows + pad;
  const lift = o.lift ?? 0.004, pos_ = [], nor = [], uv = [], c = [];
  const flip = o.flip ?? (D[2] && (h & 1) ? true : false);
  const wet = kind === 'puddle' ? (o.keep ? 0.7 : 1) : kind === 'oil' || kind === 'blood' ? 0.5 : 0;
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    _z.copy(P).addScaledVector(_x, (a - 0.5) * w).addScaledVector(_y, (b - 0.5) * hh).addScaledVector(N, lift);
    pos_.push(_z.x, _z.y, _z.z); nor.push(N.x, N.y, N.z);
    uv.push((a === 1) !== !!flip ? u1 : u0, b ? v1 : v0); c.push(o.opacity ?? 1, wet, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos_, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  return { g, wet: wet > 0 };
}

// ---------------------------------------------------------------- shafts
const SHAPES = { cone: 0, spot: 0, beam: 0, cylinder: 0, round: 0, circle: 0, tube: 0, box: 10, rect: 10, square: 10, slab: 10, door: 10, ...GOBOS };
SHAPES.window = 2;
const COUNT = { 1: 14, 2: 3, 3: 6, 5: 4, 6: 10, 7: 5 };

// 1 is a normal beam; values given in lamp units are folded back into range.
const beamK = k => (k <= 4 ? k : 4 + Math.log2(k / 4) * 0.6);

export class Shafts {
  constructor(R) { this.R = R; this.list = []; }
  add(o = {}) {
    const s = { obj: new THREE.Object3D(), color: new THREE.Color(), dir: new THREE.Vector3(), side: new THREE.Vector3(), wp: new THREE.Vector3(), wd: new THREE.Vector3(), ws: new THREE.Vector3() };
    s.obj.name = 'shaft';
    const set = p => {
      Object.assign(s, { len: p.length ?? s.len ?? 6, r: p.radius ?? s.r ?? 1, k: p.intensity ?? s.k ?? 1 });
      if (p.pos) v3(p.pos, s.obj.position);
      if (p.target || p.to) v3(p.target || p.to, s.dir).sub(s.obj.position); else if (p.dir) v3(p.dir, s.dir); else if (!s.dir.lengthSq()) s.dir.set(0, -1, 0);
      if ((p.target || p.to) && p.length === undefined) s.len = s.dir.length();
      s.dir.normalize();
      if (p.color !== undefined || !s.init) s.color = col(p.color ?? 0xffe2b8);
      if (p.shape !== undefined || !s.init) { s.shapeName = p.shape || 'cone'; s.shape = typeof p.shape === 'number' ? p.shape : SHAPES[p.shape] ?? 0; }
      const boxy = s.shape > 0;
      if (p.size) { const [w, h] = Array.isArray(p.size) ? p.size : [p.size, p.size]; s.r = h / 2; s.aspect = w / h; }
      if (p.width !== undefined) { s.r = (p.height ?? p.width) / 2; s.aspect = p.width / (p.height ?? p.width); }
      s.aspect = p.aspect ?? s.aspect ?? 1;
      const straight = boxy || ['beam', 'cylinder', 'tube'].includes(s.shapeName);
      s.spread = p.spread ?? s.spread ?? (straight ? 0.15 : null);
      s.r0 = p.radius0 ?? p.start ?? (s.spread === null ? (p.radius0 ?? s.r0set ?? s.r * 0.15) : s.r);
      if (p.radius0 !== undefined || p.start !== undefined) s.r0set = s.r0;
      s.r1 = s.spread === null || s.r0set !== undefined ? s.r : s.r * (1 + s.spread);
      s.count = p.count ?? p.slats ?? s.count ?? COUNT[s.shape] ?? 4;
      s.soft = p.soft ?? s.soft ?? (boxy ? 0.15 : 0.6);
      s.fall = p.falloff ?? s.fall ?? 1;
      const up = p.up ? v3(p.up) : Math.abs(s.dir.y) > 0.98 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      s.side.crossVectors(s.dir, up).normalize();
      if (p.roll) s.side.applyAxisAngle(s.dir, p.roll);
      s.init = true;
      if (s.mesh) this.fit(s);
      return h;
    };
    const h = { obj: s.obj, set, remove: () => { const i = this.list.indexOf(s); if (i >= 0) this.list.splice(i, 1); s.obj.removeFromParent(); if (s.mesh) { s.mesh.geometry.dispose(); s.mesh.material.dispose(); } } };
    s.h = h; set(o);
    (o.parent || this.R.world).add(s.obj);
    this.list.push(s);
    if (!this.R.post && this.R.q.level > 0) this.fit(s);
    return h;
  }
  // Without post-processing a shaft is a soft additive shell.
  fit(s) {
    if (!s.mesh) {
      const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, -0.5, 0);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: U(new THREE.Color()), uR: U(new THREE.Vector2()) },
        vertexShader: 'uniform vec2 uR; varying float vA; varying float vF; void main(){ vA = -position.y; vec3 p = position; p.xz *= mix(uR.x, uR.y, vA); vec4 mv = modelViewMatrix * vec4(p, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uC; varying float vA; varying float vF; void main(){ gl_FragColor = vec4(uC * vF * vF * (1.0 - vA) * smoothstep(0.0, 0.1, vA), 1.0); }' });
      s.mesh = new THREE.Mesh(g, m); s.mesh.frustumCulled = false; s.obj.add(s.mesh);
    }
    s.mesh.scale.set(1, s.len, 1); s.mesh.quaternion.setFromUnitVectors(_y.set(0, -1, 0), s.dir);
    s.mesh.material.uniforms.uR.value.set(s.r0, s.r1); s.mesh.material.uniforms.uC.value.copy(s.color).multiplyScalar(0.08 * beamK(s.k));
  }
  upload(post, cam, gain) {
    const u = post.vol.uniforms; let n = 0;
    const live = this.list.filter(s => s.k > 0 && visible(s.obj, this.R.scene));
    for (const s of live) { s.obj.updateWorldMatrix(true, false); s.wp.setFromMatrixPosition(s.obj.matrixWorld); s.wd.copy(s.dir).transformDirection(s.obj.matrixWorld); s.ws.copy(s.side).transformDirection(s.obj.matrixWorld); s.d = s.wp.distanceTo(cam.position); }
    live.sort((a, b) => a.d - b.d);
    for (const s of live) {
      if (n >= post.NS) break;
      u.uShA.value[n].set(s.wp.x, s.wp.y, s.wp.z, s.len); u.uShB.value[n].set(s.wd.x, s.wd.y, s.wd.z, s.r1);
      const k = beamK(s.k) * gain * (s.shape > 0 && s.shape < 10 ? 1.6 : 1);
      const c = this.R.lights?.recast ? this.R.lights.recast(s.color, this._c ||= [0, 0, 0]) : [s.color.r, s.color.g, s.color.b];
      u.uShC.value[n].set(c[0] * k, c[1] * k, c[2] * k, s.r0);
      u.uShD.value[n].set(s.shape, s.count, s.aspect, s.fall); u.uShE.value[n].set(s.ws.x, s.ws.y, s.ws.z, s.soft); n++;
    }
    for (let i = n; i < post.NS; i++) u.uShA.value[i].w = 0;
    return n;
  }
  clear(all) { for (const s of this.list.slice()) if (all || !visible(s.obj, this.R.scene, true)) s.h.remove(); }
}

export function visible(o, scene, ignoreVis) {
  for (; o; o = o.parent) { if (!ignoreVis && !o.visible) return false; if (o === scene) return true; }
  return false;
}

// ---------------------------------------------------------------- planar reflection
export class Reflections {
  constructor(R, G, T, mats) {
    Object.assign(this, { R, G, T, mats });
    this.list = []; this.cam = new THREE.PerspectiveCamera(); this.plane = new THREE.Plane(); this.ground = null;
    this.frustum = new THREE.Frustum(); this.active = null;
  }
  add(mesh, o = {}) {
    if (!mesh) return null;
    let target = mesh;
    if (!mesh.isMesh) { const all = []; mesh.traverse(c => c.isMesh && all.push(c)); target = all.find(c => /mirror|glass|reflect/i.test(c.name + ' ' + (c.material?.name || ''))) || all[0] || mesh; }
    if (!target.isMesh) return null;
    const mirror = o.mirror ?? !(o.floor || o.water || o.strength !== undefined && o.strength < 1);
    const src = target.material;
    let m;
    if (o.keep || (!mirror && this.mats.info.get(src)?.lib)) {
      m = this.mats.info.get(src)?.o ? this.mats.cloneOf(src) : this.mats.get('mirror', { unique: true });
    } else if (mirror) m = this.mats.get('mirror', { unique: true, color: o.color ?? o.tint, rough: o.rough ?? 0.05, side: src?.side });
    else m = this.mats.adoptMat(src);
    const spec = this.mats.info.get(m);
    if (spec?.uniforms) spec.uniforms.uReflOwn = U(1);
    target.material = m; target.receiveShadow = true; if (mirror) target.castShadow = false;
    const r = { mesh: target, o, mirror, k: o.strength ?? 1, n: new THREE.Vector3(), p: new THREE.Vector3(), sphere: new THREE.Sphere(), own: m };
    const h = { obj: mesh, mesh: target, set(p) { Object.assign(o, p); if (p.strength !== undefined) r.k = p.strength; return h; }, remove: () => { this.list = this.list.filter(x => x !== r); } };
    r.h = h; this.list.push(r);
    return h;
  }
  // The plane of a mesh: its thinnest axis, facing the camera.
  place(r, camPos) {
    const g = r.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere();
    r.mesh.updateWorldMatrix(true, false);
    const b = g.boundingBox, s = b.getSize(_x);
    if (r.o.normal) v3(r.o.normal, r.n).transformDirection(r.mesh.matrixWorld);
    else {
      if (s.x <= s.y && s.x <= s.z) r.n.set(1, 0, 0); else if (s.y <= s.z) r.n.set(0, 1, 0); else r.n.set(0, 0, 1);
      r.n.transformDirection(r.mesh.matrixWorld);
    }
    b.getCenter(r.p).applyMatrix4(r.mesh.matrixWorld);
    if (_y.subVectors(camPos, r.p).dot(r.n) < 0) r.n.negate();
    const thick = Math.min(s.x, s.y, s.z) * r.mesh.matrixWorld.getMaxScaleOnAxis();
    r.p.addScaledVector(r.n, thick / 2);
    r.sphere.copy(g.boundingSphere).applyMatrix4(r.mesh.matrixWorld);
  }
  size(w, h) {
    const k = this.T.reflect; if (!k) return;
    const W = Math.max(64, Math.round(w * k)), H = Math.max(64, Math.round(h * k));
    if (this.rt) this.rt.setSize(W, H);
    else this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  }
  choose(cam) {
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(_m);
    let best = null, bs = 0;
    for (const r of this.list) {
      if (r.k <= 0 || !visible(r.mesh, this.R.scene)) continue;
      r.seen = true;
      this.place(r, cam.position);
      if (!this.frustum.intersectsSphere(r.sphere)) continue;
      const d = Math.max(0.5, r.sphere.center.distanceTo(cam.position)); if (d > (r.o.range || 60)) continue;
      const s = r.sphere.radius / d * (r.o.priority ?? 1) * (r === this.active ? 1.3 : 1) + (r.mirror ? 0.05 : 0);
      if (s > bs) { bs = s; best = r; }
    }
    if (best && (bs > 0.04 || !this.ground)) return best;
    return this.ground;
  }
  // Draws the mirrored view. `prep(cam)` readies lights for that camera.
  render(cam, prep) {
    const G = this.G; G.uReflK.value.x = 0;
    if (!this.rt || !this.R.tune.on.reflect) { this.active = null; return; }
    const r = this.active = this.choose(cam); if (!r) return;
    const n = r.n, p = r.p, c = this.cam;
    const dist = _x.subVectors(cam.position, p).dot(n); if (dist <= 0.01) return;
    c.position.copy(cam.position).addScaledVector(n, -2 * dist);
    const fwd = cam.getWorldDirection(new THREE.Vector3()).reflect(n), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion).reflect(n);
    c.up.copy(up); c.lookAt(_y.copy(c.position).add(fwd)); c.near = cam.near; c.far = cam.far;
    c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    G.uReflM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    prep(c);
    // oblique near plane clips what lies behind the mirror
    this.plane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(c.matrixWorldInverse);
    const cp = new THREE.Vector4(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant + (r.clip ?? 0.01));
    const e = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    cp.multiplyScalar(2 / cp.dot(q));
    e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1 - 0.003; e[14] = cp.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const rr = this.R.renderer, hidden = [];
    const hide = o => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
    hide(r.mesh); for (const o of this.hide || []) hide(o); for (const o of r.o?.hide || []) hide(o);
    G.tRefl.value = null;
    const sm = rr.shadowMap.autoUpdate; rr.shadowMap.autoUpdate = false;
    rr.setRenderTarget(this.rt); rr.clear(); rr.render(this.R.scene, c); rr.setRenderTarget(null);
    rr.shadowMap.autoUpdate = sm;
    for (const o of hidden) o.visible = true;
    G.tRefl.value = this.rt.texture;
    G.uReflP.value.set(n.x, n.y, n.z, -n.dot(p));
    G.uReflK.value.set(r.k, r.tol ?? r.o?.tolerance ?? (r.mirror ? 0.1 : 0.35), r.mirror ? 0 : (r.o?.stretch ?? this.R.tune.reflectStretch), r.mirror || r.o?.only ? 1 : 0);
  }
  setGround(y, k = 1, tol = 0.3) { this.ground = y === null ? null : { n: new THREE.Vector3(0, 1, 0), p: new THREE.Vector3(0, y, 0), k, tol, mirror: false, clip: 0.02, o: {} }; }
  clear(all) { this.list = all ? [] : this.list.filter(r => visible(r.mesh, this.R.scene, true) || (!r.seen && (r.wait = (r.wait || 0) + 1) < 3)); this.ground = null; this.G.uReflK.value.x = 0; }
  dispose() { this.rt?.dispose(); this.list = []; }
}

// ---------------------------------------------------------------- soft shadows under figures
export class Contacts {
  constructor(max = 48) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aK', this.k);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'attribute float aK; varying vec2 vU; varying float vK; void main(){ vU = uv * 2.0 - 1.0; vK = aK; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; varying float vK; void main(){ float a = 1.0 - smoothstep(0.0, 1.0, length(vU)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * (3.0 - 2.0 * a) * vK); }' });
    this.mesh = new THREE.InstancedMesh(g, m, max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 2; this.mesh.name = 'contacts';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.max = max; this.list = []; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(); this.Y = new THREE.Vector3(0, 1, 0);
  }
  add(obj, o = {}) {
    const old = this.list.find(c => c.obj === obj); if (old) { Object.assign(old, o); return old.h; }
    const c = { obj, radius: 0.45, k: 0.55, ...o };
    c.h = { set: p => Object.assign(c, p), remove: () => { this.list = this.list.filter(x => x !== c); } };
    this.list.push(c); return c.h;
  }
  update(scene, on) {
    let n = 0;
    if (on) for (const c of this.list) {
      if (n >= this.max) break; if (!visible(c.obj, scene)) continue;
      c.seen = true;
      const e = c.obj.matrixWorld.elements; this.P.set(e[12], e[13], e[14]);
      const gy = typeof c.ground === 'function' ? c.ground(this.P.x, this.P.z, this.P.y) : c.ground ?? this.P.y;
      const hgt = Math.max(0, this.P.y - gy), f = Math.max(0, 1 - hgt / 2.5); if (f <= 0) continue;
      const w = (c.size?.[0] ?? c.radius * 2) * (1 + hgt * 0.3), l = (c.size?.[1] ?? c.radius * 2) * (1 + hgt * 0.3);
      this.Q.setFromAxisAngle(this.Y, Math.atan2(e[8], e[10]));
      this.mesh.setMatrixAt(n, this.M.compose(this.P.setY(gy + 0.015), this.Q, this.S.set(w, 1, l))); this.k.array[n++] = c.k * f;
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = true;
  }
  // figures prepared ahead of the next set keep their shadow
  clear(scene, all) { this.list = all ? [] : this.list.filter(c => visible(c.obj, scene, true) || (!c.seen && (c.wait = (c.wait || 0) + 1) < 3)); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

// ---------------------------------------------------------------- local distortion of the picture
const RIPPLE = { ripple: 0, rings: 0, wave: 1, shockwave: 1, pulse: 1, spiral: 2, swirl: 2, lens: 3, bulge: 3 };
export class Ripples {
  constructor() { this.list = []; this.v = new THREE.Vector3(); }
  add(o = {}) {
    const r = { pos: v3(o.pos), radius: o.radius ?? 1.5, k: o.strength ?? o.k ?? 1, kind: RIPPLE[o.kind] ?? 0, dur: o.dur ?? 0, age: 0, speed: o.speed ?? 6, phase: 0, screen: o.screen };
    if (r.kind === 1 && !o.dur) r.dur = 0.8;
    const h = { set(p) { if (p.pos) v3(p.pos, r.pos); if (p.radius !== undefined) r.radius = p.radius; if ((p.strength ?? p.k) !== undefined) r.k = p.strength ?? p.k; return h; }, remove: () => { this.list = this.list.filter(x => x !== r); } };
    r.h = h; this.list.push(r); if (this.list.length > 16) this.list.shift();
    return h;
  }
  update(dt, cam, post) {
    for (const r of this.list) { r.age += dt; r.phase += dt * r.speed; }
    this.list = this.list.filter(r => !r.dur || r.age < r.dur);
    if (!post) return;
    const A = post.u.uRip.value, K = post.u.uRipK.value; let n = 0;
    for (const r of this.list) {
      if (n >= post.NR) break; if (r.k <= 0) continue;
      let x, y, rad;
      if (r.screen) { [x, y] = r.screen; rad = r.radius; }
      else {
        this.v.copy(r.pos).applyMatrix4(cam.matrixWorldInverse); const z = -this.v.z; if (z < 0.1) continue;
        rad = r.radius / z * cam.projectionMatrix.elements[5] * 0.5;
        this.v.applyMatrix4(cam.projectionMatrix); x = this.v.x * 0.5 + 0.5; y = this.v.y * 0.5 + 0.5;
      }
      const t = r.dur ? r.age / r.dur : 0;
      const k = r.k * (r.dur ? (r.kind === 1 ? 1 - t : Math.sin(Math.PI * t)) : 1);
      A[n].set(x, y, Math.min(Math.max(rad, 0.01), 1.5), r.kind === 1 ? t : r.phase); K[n].set(k, r.kind, 0, 0); n++;
    }
    for (let i = n; i < post.NR; i++) K[i].x = 0;
  }
}
