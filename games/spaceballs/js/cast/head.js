// Principal heads: a separate, finer head with its own skin, eyes, mouth and hair, worn in place of the one a body was built with.
import * as THREE from '../gfx/three.js';
import { SEAMS } from '../gfx/seams.js';
import { settings } from '../gfx/materials.js';
import { pack, tex, image, forget, cfg } from '../app/assets.js';
import { HEADS, JEWEL, YOKE, decodeKit, decodeHead, decodeGrooms, blendShapes, keepTris } from './headkit.js';
import { headMaterial, lashMaterial, hairMaterial, hairDepth } from './headmat.js';
import { spread } from './hair.js';
import { K as T } from './tune.js';

const dir = 'cast/heads/';
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
// ?heads=0 keeps the old heads; ?heads=v tries the alternative set while one is being compared.
const mode = Q.get('heads');
export const headFor = body => (!settings.maps || mode === '0' || !HEADS[body] ? null : HEADS[body] + (mode && mode !== '1' ? '_' + mode : ''));

let kit = null;
const heads = new Map();
const flat = { repeat: false }, data = { repeat: false, srgb: false };

// Phones and `medium` hold smaller maps.
async function sized(name, max, srgb) {
  let im = await image(name);
  if (im.width > max) { const c = document.createElement('canvas'); c.width = c.height = max; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, max, max); im = c; }
  const t = new THREE.Texture(im); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = cfg.aniso; t.needsUpdate = true; return t;
}

function loadKit() {
  return kit ||= (async () => {
    const [pk, pore, wr, eye, mouth, lash] = await Promise.all([pack(dir + 'kit.bin'), tex(dir + 'pores.webp', { srgb: false }), tex(dir + 'wrinkle.webp', data), tex(dir + 'eye.webp', data), tex(dir + 'mouth.webp', flat), tex(dir + 'lash.webp', data)]);
    forget(dir + 'kit.bin');
    return { ...decodeKit(pk), pore, wrT: wr, eye, mouth, lash };
  })().catch(e => { kit = null; throw e; });
}

export function loadHead(name) {
  if (!heads.has(name)) {
    const max = !settings.detail ? 512 : settings.pom >= 3 ? 2048 : 1024;
    const job = (async () => {
      const [K, pk, alb, nrm] = await Promise.all([loadKit(), pack(`${dir}${name}.bin`), sized(`${dir}${name}.webp`, max, true), sized(`${dir}${name}_n.webp`, Math.min(max, 1024), false)]);
      forget(`${dir}${name}.bin`);
      const H = { ...decodeHead(pk), name, K, alb, nrm, users: 0 };
      if (H.m.hair) { const f = `${dir}${name}_hair.bin`; const [g, t] = await Promise.all([pack(f), tex(dir + 'hair.webp', data)]); H.hair = decodeGrooms(g); H.hairT = t; forget(f); }
      prepare(H);
      return H;
    })();
    job.catch(() => heads.delete(name));
    heads.set(name, job);
  }
  return heads.get(name);
}
export function dropHeads(keep) {
  for (const [n, job] of heads) if (!keep.has(n)) job.then(H => { if (H.users > 0 || heads.get(n) !== job) return; heads.delete(n); H.gone = true; H.alb.dispose(); H.nrm.dispose(); for (const g of [...Object.values(H.hairG || {}), ...Object.values(H.hairL || {})]) g.dispose(); }, () => {});
}

const attr = (a, n, norm = false) => new THREE.BufferAttribute(a, n, norm);

function prepare(H) {
  const K = H.K;
  H.list = K.names.map(s => H.shapes[s] || K.shapes[s]);
  H.wr = K.names.map(s => K.wr[s] || null);
  H.face = { at: K.at, names: K.names, K: K.names.length, rich: true };
  H.hairG = {}; H.hairL = {};
  const q = !settings.detail ? { share: T.hairLow, strands: 0, round: false } : settings.pom >= 3 ? { share: 1, strands: 1 } : { share: T.hairMid, strands: 0.5, round: false };
  for (const [k, v] of Object.entries(H.hair || {})) {
    const m = spread(v, K.tiles, q), c = m.n, g = new THREE.BufferGeometry(), j = new Uint8Array(c * 4), w = new Uint8Array(c * 4);
    for (let i = 0; i < c; i++) {
      // hair below the jaw follows the neck and shoulders in part
      const t = Math.min(1, Math.max(0, (-0.06 - (m.pos[i * 3 + 1] - H.m.o[1])) / 0.14)), hang = t * t * (3 - 2 * t) * v.hang;
      const a = Math.round(255 * (1 - hang)), b = Math.round(255 * hang * 0.5);
      j[i * 4] = 5; j[i * 4 + 1] = 4; j[i * 4 + 2] = 3; w[i * 4] = a; w[i * 4 + 1] = b; w[i * 4 + 2] = Math.max(0, 255 - a - b);
    }
    g.setAttribute('position', attr(m.pos, 3)); g.setAttribute('normal', attr(m.nor, 3)); g.setAttribute('aTan', attr(m.tan, 3)); g.setAttribute('aW', attr(m.s, 1));
    g.setAttribute('uv', attr(m.uv, 2)); g.setAttribute('aD', attr(m.d, 4)); g.setAttribute('skinIndex', attr(j, 4)); g.setAttribute('skinWeight', attr(w, 4, true));
    g.setIndex(attr(m.idx, 1)); H.hairG[k] = g; v.lo = m.lo;
    const l = new THREE.BufferGeometry(); for (const a in g.attributes) l.setAttribute(a, g.attributes[a]); l.setIndex(g.index); l.setDrawRange(0, v.lo); H.hairL[k] = l;
  }
}

// The head with its earrings and the skin that carries its neck down into one body's clothes.
function assemble(H, Y) {
  const K = H.K, J = H.jewel, n = K.n, nj = J ? J.pos.length / 3 : 0, ny = Y ? Y.pos.length / 3 : 0, m = n + nj + ny;
  const P = new Float32Array(m * 3), N = new Float32Array(m * 3), uv = new Float32Array(m * 2), kind = new Float32Array(m * 3), aux = new Float32Array(m * 4), j = new Uint8Array(m * 4), w = new Uint8Array(m * 4);
  P.set(H.pos); N.set(H.nor); uv.set(K.uv); aux.set(K.aux); j.set(H.j); w.set(H.w);
  for (let i = 0; i < n; i++) { kind[i * 3] = K.kind[i] & 7; kind[i * 3 + 1] = H.a[i * 2] / 255; kind[i * 3 + 2] = H.a[i * 2 + 1] / 255; }
  if (J) {
    P.set(J.pos, n * 3); N.set(J.nor, n * 3);
    for (let i = n; i < n + nj; i++) { const q = (i - n) * 3; kind[i * 3] = JEWEL; kind[i * 3 + 1] = 1; aux.set([J.c[q], J.c[q + 1], J.c[q + 2], 0], i * 4); j[i * 4] = 5; w[i * 4] = 255; }
  }
  if (Y) {
    const o = n + nj; P.set(Y.pos, o * 3); N.set(Y.nor, o * 3); j.set(Y.j, o * 4); w.set(Y.w, o * 4);
    for (let i = 0; i < ny; i++) { kind[(o + i) * 3] = YOKE; kind[(o + i) * 3 + 1] = Y.a[i * 2] / 255; kind[(o + i) * 3 + 2] = Y.a[i * 2 + 1] / 255; }
  }
  const more = a => { const o = new Uint16Array(a.length + (J ? J.i.length : 0) + (Y ? Y.i.length : 0)); o.set(a); let k = a.length; if (J) for (const i of J.i) o[k++] = i + n; if (Y) for (const i of Y.i) o[k++] = i + n + nj; return attr(o, 1); };
  return { P0: P, N0: N, hi: more(K.hi.subarray(0, K.nhi)), lo: more(K.lo), lashI: attr(K.hi.subarray(K.nhi), 1),
    shared: { uv: attr(uv, 2), aK: attr(kind, 3), aAux: attr(aux, 4), skinIndex: attr(j, 4), skinWeight: attr(w, 4, true) } };
}

// The body without its old head. Shares the body's vertices.
export function behead(def, H) {
  const fit = H.fit[def.name.slice(5)];
  if (!fit || fit.n !== def.g.attributes.position.count) return null;
  if (def.cut) return def.cut;
  const cut = attr(fit.cut, 1, true);
  // the skin about the join gets even normals and occlusion, and sinks beneath the new neck
  const nor = def.g.attributes.normal.array.slice(), mt = def.g.attributes.mt.array.slice(), pos = def.g.attributes.position.array.slice();
  for (let k = 0; k < fit.mi.length; k++) { const i = fit.mi[k]; for (let c = 0; c < 3; c++) { nor[i * 3 + c] = fit.mn[k * 3 + c]; pos[i * 3 + c] += fit.md[k * 3 + c]; } mt[i * 4 + 3] = fit.ma[k]; }
  const own = { cut, position: attr(pos, 3), normal: attr(nor, 3, true), mt: attr(mt, 4) };
  const make = g => {
    if (!g) return null;
    const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]);
    for (const k in own) o.setAttribute(k, own[k]);
    const I = g.index.array, op = g.groups[0].count, a = keepTris(I.subarray(0, op), fit.cut), b = keepTris(I.subarray(op), fit.cut);
    const all = new Uint16Array(a.length + b.length); all.set(a); all.set(b, a.length);
    o.setIndex(attr(all, 1)); o.addGroup(0, a.length, 0); if (b.length) o.addGroup(a.length, b.length, 1);
    return o;
  };
  const L = H.m.look || {};
  return (def.cut = { g: make(def.g), lo: make(def.lo), A: assemble(H, fit.yoke), u: { uSkinT: { value: V3(fit.tint) }, uNeck: U4(...H.m.neck, fit.even), uNeckS: { value: L.spec ?? 0.8 } } });
}

const V3 = a => new THREE.Vector3(a[0], a[1], a[2]), U4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Head {
  constructor(H, body) {
    this.H = H; this.body = body; H.users++;
    const K = H.K, L = H.m.look || {};
    this.face = H.face; this.W = new Float32Array(K.names.length); this.last = new Float32Array(K.names.length).fill(9);
    this.extra = { flush: 0, pupil: 0 };
    this.u = { tAlb: { value: H.alb }, tNrm: { value: H.nrm }, tPore: { value: K.pore }, tWr: { value: K.wrT }, tEye: { value: K.eye }, tMouth: { value: K.mouth }, tLash: { value: K.lash },
      uGaze: { value: new THREE.Matrix3() }, uEyeC: { value: H.m.eyes.map(V3) }, uEyeP: U4(L.pupil ?? 0.36, 0, L.white ?? 1, L.drop ?? -0.04), uLids: U4(...H.m.lids),
      uIris: { value: V3(H.m.iris) }, uNeck: { value: V3(H.m.neck) }, uWr: U4(), uSkinP: U4(L.rough ?? 0.04, L.bump ?? 0.55, L.pore ?? 0.22, L.spec ?? 0.8),
      uLash: U4(...H.m.lashc, L.lash ?? 1) };
    const A = this.A = body.geo.A;
    this.P = attr(A.P0.slice(), 3).setUsage(THREE.DynamicDrawUsage); this.N = attr(A.N0.slice(), 3).setUsage(THREE.DynamicDrawUsage);
    const geo = idx => { const g = new THREE.BufferGeometry(); g.setAttribute('position', this.P); g.setAttribute('normal', this.N); for (const k in A.shared) g.setAttribute(k, A.shared[k]); g.setIndex(idx); return g; };
    this.g = geo(A.hi); this.lo = geo(A.lo); this.lg = geo(A.lashI);
    this.mat = headMaterial(body.u, this.u); this.lmat = lashMaterial(body.u, this.u);
    this.mats = [this.mat, this.lmat]; this.meshes = [];
    this.mesh = this.add(this.g, this.mat); this.mesh.onBeforeRender = () => this.flush();
    this.lash = this.add(this.lg, this.lmat); this.lash.renderOrder = 2;
    this.hair = {}; this.swing = new THREE.Vector3(); this.sv = new THREE.Vector3(); this.prev = null;
    for (const [k, g] of Object.entries(H.hairG)) {
      const v = H.hair[k];
      const hu = { tHair: { value: H.hairT }, uHairC: { value: V3(v.c) }, uHairC2: { value: V3(v.c2) }, uHairP: U4(...v.par), uSwing: { value: this.swing } };
      const m = hairMaterial(body.u, hu), dm = hairDepth(body.u, hu); this.mats.push(m, dm);
      const e = this.hair[k] = { v, mesh: this.add(g, m) }; e.mesh.customDepthMaterial = dm;
      // a third of the cards is enough to cast the shadow
      e.mesh.onBeforeShadow = (r, o, c, sc, geo) => { e.range = geo.drawRange.count; geo.drawRange.count = Math.min(e.range, v.lo); };
      e.mesh.onAfterShadow = (r, o, c, sc, geo) => { geo.drawRange.count = e.range; };
      if (settings.detail) { const s = hairMaterial(body.u, hu, true); this.mats.push(s); e.soft = this.add(g, s); e.soft.renderOrder = 3; }
    }
    this.lod = 0; this.dist = 0;
  }
  add(g, m) {
    const b = this.body, s = new THREE.SkinnedMesh(g, m);
    s.frustumCulled = false; s.scale.copy(b.mesh.scale); s.castShadow = !m.transparent;
    b.inner.add(s); s.bind(b.mesh.skeleton, b.mesh.bindMatrix); this.meshes.push(s); return s;
  }
  w(n) { const i = this.H.K.at[n]; return i === undefined ? 0 : this.W[i]; }
  // Carry the weights the animator left into the mesh.
  flush() {
    const W = this.W, L = this.last, H = this.H; let moved = false;
    for (let i = 0; i < W.length; i++) if (Math.abs(W[i] - L[i]) > 0.003) { moved = true; break; }
    const u = this.u, look = H.m.look || {};
    u.uWr.value.w = this.extra.flush; u.uEyeP.value.x = (look.pupil ?? 0.36) + this.extra.pupil * 0.15;
    if (!moved) return;
    L.set(W);
    blendShapes(H.list, W, H.m.s, this.A.P0, this.A.N0, this.P.array, this.N.array);
    this.P.needsUpdate = this.N.needsUpdate = true;
    const gx = this.w('gaze'), gy = this.w('look');
    _e.set(-(gy > 0 ? gy * T.gazeUpRad : gy * T.gazeDownRad), gx * T.gazeSideRad, 0); u.uGaze.value.setFromMatrix4(_m.makeRotationFromEuler(_e));
    const shut = Math.min(1, this.w('blink') + this.w('squint') * 0.3 + this.w('wince') * 0.4);
    u.uEyeP.value.y = shut;
    const l = H.m.lids, wide = this.w('wide') * 0.12 + this.w('gasp') * 0.1 + this.w('fear') * 0.08;
    u.uLids.value.set(l[0], l[1], l[2] + wide + gy * 0.06 - (l[2] - l[3]) * 0.7 * shut, l[3] + this.w('smile') * 0.05 + this.w('cheek') * 0.06);
    let a = look.age || 0, b = a, c = a * 0.8;
    for (let i = 0; i < W.length; i++) { const r = H.wr[i]; if (r && W[i] > 0) { a += r[0] * W[i]; b += r[1] * W[i]; c += r[2] * W[i]; } }
    const k = look.wrinkle ?? 1; u.uWr.value.set(Math.min(1, a) * k, Math.min(1, b) * k, Math.min(1, c) * k, this.extra.flush);
  }
  update(dt, { dist = 0, singe = 0, hat = false, snap = false } = {}) {
    const b = this.body, vis = b.mesh.visible, lim = (b.low ? T.headLodLowM : T.headLodM) * (this.lod ? 0.9 : 1.05);
    const lod = dist > lim ? 1 : 0; if (lod !== this.lod) { this.lod = lod; this.mesh.geometry = lod ? this.lo : this.g; }
    this.mesh.visible = vis; this.mesh.castShadow = b.mesh.castShadow; this.mesh.receiveShadow = b.mesh.receiveShadow;
    this.lash.visible = vis && !lod && dist < T.lashM;
    const want = singe > 0.5 && this.hair.frizz ? 'frizz' : hat && this.hair.hat ? 'hat' : 'main';
    for (const k in this.hair) {
      const e = this.hair[k], on = vis && k === want;
      e.mesh.geometry = lod || (b.low && dist > 1.5) ? this.H.hairL[k] : this.H.hairG[k];
      e.mesh.visible = on; e.mesh.castShadow = b.mesh.castShadow; e.mesh.receiveShadow = b.mesh.receiveShadow;
      if (e.soft) { e.soft.visible = on && !lod && dist < T.hairSoftM && !SEAMS.taa.on; e.soft.receiveShadow = e.mesh.receiveShadow; }
    }
    if (this.hair.main) this.sway(dt, snap);
  }
  // Hair lags behind the head on a spring.
  sway(dt, snap) {
    const hb = this.body.B.head; if (!hb) return;
    hb.updateWorldMatrix(true, false); _v.setFromMatrixPosition(hb.matrixWorld);
    const k = this.hair.main.v.sway ?? 1;
    if (!this.prev || snap || _v.distanceTo(this.prev) > 1) { (this.prev ||= new THREE.Vector3()).copy(_v); (this.vel ||= new THREE.Vector3()); this.vel.set(0, 0, 0); this.swing.set(0, 0, 0); this.sv.set(0, 0, 0); return; }
    if (dt <= 0) return;
    dt = Math.min(dt, 0.05);
    const v = _v.clone().sub(this.prev).divideScalar(dt); this.prev.copy(_v);
    hb.getWorldQuaternion(_q).invert();
    const acc = v.clone().sub(this.vel).applyQuaternion(_q); this.vel.lerp(v, 1 - Math.exp(-12 * dt));
    const w = T.hairSpringHz * 6.283, tgt = v.applyQuaternion(_q).multiplyScalar(-T.hairSwingK * 0.3 * k).addScaledVector(acc, -T.hairSwingK * k);
    tgt.clampLength(0, T.hairSwingMaxM * k);
    this.sv.addScaledVector(tgt.sub(this.swing), w * w * dt).multiplyScalar(Math.exp(-2 * T.hairDamp * w * dt));
    this.swing.addScaledVector(this.sv, dt).clampLength(0, T.hairSwingMaxM * 1.5);
  }
  dispose() { for (const m of this.meshes) m.removeFromParent(); for (const m of this.mats) m.dispose(); this.g.dispose(); this.lo.dispose(); this.lg.dispose(); this.H.users--; }
}
