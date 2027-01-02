// One character instance.
import * as THREE from '../vendor/three.module.min.js';
import { SOCKETS, REF_HEIGHT } from '../core/rig.js';
import { faceNormals, expand, facePositions, fixNormals } from './kit.js';
import { buildSkeleton, updateHelpers } from './skeleton.js';
import { Face } from './face.js';
import { castMaterial, makeFx, setFxEnabled, FX_SLOTS } from './shaders.js';
import { TUNING as T } from './tuning.js';
import { seatProp } from './props.js';
import { headLayers, poreLayer } from './textures.js';
import { lodIndex, useLod, tuckSkin, tuckNeck } from './assemble.js';
import { skinUniforms } from './skinlight.js';
import { BodyShape, measure } from './shape.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m4 = new THREE.Matrix4();
const col = c => ({ value: new THREE.Color(c) });
const v4 = (a, b, c, d) => ({ value: new THREE.Vector4(a, b, c, d) });
const v3 = (a, b, c) => ({ value: new THREE.Vector3(a, b, c) });

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const ease = (a, m) => m * Math.tanh(a / m);
const attr = (a, k, norm = false) => new THREE.BufferAttribute(a, k, norm);

function eyeGeometry(K, centers, r, seg, rings) {
  const P = [], E = [], S = [], I = [], J = [], W = [], ang = [];
  for (let i = 1; i <= rings; i++) { const u = i / rings; ang.push(u < 0.6 ? (u / 0.6) * 0.6 : 0.6 + ((u - 0.6) / 0.4) * 1.5); }
  for (let s = 0; s < 2; s++) {
    const o = P.length / 3, c = centers[s], bone = K.bi[s ? 'eyeR' : 'eyeL'];
    const push = (x, y, z) => {
      const rr = Math.hypot(x, y), bulge = z > 0 ? 0.05 * Math.max(0, 1 - (rr / 0.45) ** 2) : 0, k = r * (1 + bulge);
      P.push(c.x + x * k, c.y + y * k, c.z + z * k); E.push(x, y, z); S.push(s ? -1 : 1); J.push(bone, 0, 0, 0); W.push(255, 0, 0, 0);
    };
    push(0, 0, 1);
    for (const a of ang) for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2; push(Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t), Math.cos(a)); }
    for (let i = 0; i < seg; i++) I.push(o, o + 1 + i, o + 1 + ((i + 1) % seg));
    for (let q = 0; q < rings - 1; q++) for (let i = 0; i < seg; i++) {
      const a = o + 1 + q * seg + i, b = o + 1 + q * seg + ((i + 1) % seg), c2 = a + seg, d = b + seg; I.push(a, c2, d, a, d, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(new Float32Array(P), 3)); g.setAttribute('aEye', attr(new Float32Array(E), 3)); g.setAttribute('aSide', attr(new Float32Array(S), 1));
  g.setAttribute('uv', attr(new Float32Array(S.length * 2), 2));
  g.setAttribute('skinIndex', attr(new Uint16Array(J), 4)); g.setAttribute('skinWeight', attr(new Uint8Array(W), 4, true));
  g.setIndex(I); g.computeVertexNormals(); return fixNormals(g);
}

const SHARED = new WeakSet(), noop = () => {};
const share = a => { SHARED.add(a); return a; };
function rigidSkin(n, bone) { const j = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { j[i * 4] = bone; w[i * 4] = 255; } return [attr(j, 4), attr(w, 4, true)]; }

/** The unchanging half of a head or mouth, shared by every figure and trimmed to the LODs in use. */
function headPart(K, name, from) {
  const key = name + from; K.parts ||= {};
  if (K.parts[key]) return K.parts[key];
  const p = K[name]; let src = p.src, uv = p.uv, lods = p.lods;
  if (from > 0) {
    const map = new Int32Array(src.length).fill(-1); let n = 0;
    for (let l = from; l < lods.length; l++) for (const i of lods[l]) if (map[i] < 0) map[i] = n++;
    const s2 = new Uint16Array(n), u2 = new Float32Array(n * 2);
    for (let i = 0; i < map.length; i++) if (map[i] >= 0) { s2[map[i]] = src[i]; u2[map[i] * 2] = uv[i * 2]; u2[map[i] * 2 + 1] = uv[i * 2 + 1]; }
    src = s2; uv = u2; lods = lods.map((t, l) => (l < from ? null : t.map(i => map[i])));
    for (let l = 0; l < from; l++) lods[l] = lods[from];
  }
  const fixed = { uv: share(attr(uv, 2)) };
  if (name === 'head') {
    fixed.skinIndex = share(attr(expand(src, p.j, 4), 4)); fixed.skinWeight = share(attr(expand(src, p.w, 4), 4, true));
    fixed.aHead = share(attr(expand(src, K.face.pos, 3), 3));
  } else { const [j, w] = rigidSkin(src.length, K.bi.head); fixed.skinIndex = share(j); fixed.skinWeight = share(w); }
  const L = lodIndex(lods); share(L.index);
  return (K.parts[key] = { src, fixed, idx: L.idx, L });
}

export class Figure {
  constructor(C, rec, o = {}) {
    const K = this.K = C.K; this.C = C; this.rec = rec; if (C.live) C.live.n++;
    this.id = rec.id; this.costume = rec.costume; this.seed = o.seed ?? 1; this.hero = !!o.hero;
    this.rand = rng(this.seed * 7 + rec.id.length * 131);
    const body = this.body = K.bodies[rec.body] || Object.values(K.bodies)[0];
    const head = this.headDef = K.heads[rec.head] || Object.values(K.heads)[0];
    this.height = rec.height; const k = this.k = rec.height / body.h;
    this.scale = rec.height / REF_HEIGHT;
    this.detail = C.detail;
    this.fixedLod = o.lod ?? null;
    this.minLod = C.detail === 0 ? 2 : C.detail === 1 ? 1 : (this.hero || rec.hero ? 0 : (C.detail >= 3 ? 0 : 1));
    if (this.fixedLod !== null) this.minLod = this.fixedLod;
    // close-ups get the full face on every tier but the lowest
    this.headMin = this.fixedLod === null && (C.detail >= 2 || (C.detail === 1 && (rec.lead || this.hero))) ? 0 : this.minLod;

    // ---- face geometry in bind space
    const FP = facePositions(K, body, head);
    const toB = p => new THREE.Vector3(p[0] * body.s + body.off[0], p[1] * body.s + body.off[1], p[2] * body.s + body.off[2]);
    this.toB = toB;
    const eyes = head.eyes.map(toB);
    const jaw = toB([0, head.fit.mouth[1] + 0.03, head.eyes[0][2] - 0.075]);
    this.fit = {}; for (const n in head.fit) this.fit[n] = toB(head.fit[n]);
    this.eyesB = eyes;

    // ---- assembled clothing (cached per recipe)
    const A = this.asm = C.assemble(rec, body, head, FP, k, Math.min(2, this.minLod));
    const S = this.S = buildSkeleton(K, body, k, eyes, jaw, A.nDyn);
    this.bones = S.bones; this.rest = S.rest; this.hipHeight = S.rest.hips.y;
    const root = this.root = new THREE.Group(); root.name = 'fig:' + rec.id;
    root.add(S.bones.hips);
    this.dyn = new THREE.Group(); this.dyn.name = 'dyn'; root.add(this.dyn); for (const b of S.extra) this.dyn.add(b);

    this.fx = {}; this.fxU = makeFx(rec.height, this.seed, null);
    this.fxU.uNoise = C.tex.get('fx/noise.png');
    if (rec.glow) this.fxU.uGlow.value.set(rec.glow);
    this.fxU.uFxT.value.w = C.R?.settings?.flash ?? 1;
    this.mats = []; this.meshes = []; this.own = []; this.lods = [];

    for (let i = 0; i < FP.length; i++) FP[i] *= k;
    if (A.tuck) tuckNeck(FP, K.face.nskin, body.jb[K.bi.upperArmL], k, A.tuck); // the base of the neck goes in with the shoulders
    this.face = new Face(K, FP, body.s * k, head, this.rand);
    this.faceN = new Float32Array(FP.length);
    this.texHeld = { tex: new Set() };
    C.tex.owned(this.texHeld, () => { this.buildHead(rec); this.buildBody(rec); C.dress(this, rec); });
    // Scenes may lay another figure's clothing over this one (acts/awakening/view/shirt.js).
    if (this.bodyMesh && !A.tuck) {
      const lent = e => { const m = e.child, t = m.isSkinnedMesh && m.material?.userData?.tuck; if (t) this.tuckUnder(e.type === 'childadded' ? t : 0); };
      root.addEventListener('childadded', lent); root.addEventListener('childremoved', lent);
    }

    this.sockets = {}; this.wind = new THREE.Vector3(); this.windSet = false; this.time = this.rand() * 10;
    this.eyeBase = [new THREE.Quaternion(), new THREE.Quaternion()]; this.eyeOut = [new THREE.Quaternion(), new THREE.Quaternion()];
    this.lod = -1; this.applyLod(this.minLod);
    this.glassesOn = !!rec.glasses && (rec.glassesOn ?? true); this.setGlasses(this.glassesOn);
    for (const f in rec.fx || {}) this.setEffect(f, rec.fx[f]);
    updateHelpers(S);
  }

  mat(kind, uniforms, o = {}) {
    if (this.lightU && (kind === 'skin' || kind === 'body' || kind === 'mouth' || kind === 'eye' || kind === 'hair' || kind === 'lens')) uniforms = { ...this.lightU, ...uniforms };
    const m = castMaterial(kind, { fx: this.fxU, uniforms, physical: this.detail > 0, ...o });
    // the shader ignores `color`; it only describes the surface to outside readers (fx snapshots)
    const u = uniforms || {}, c = o.tint || u.uHairC?.value || u.uLensC?.value || (kind === 'skin' || kind === 'body' ? this.tone : null) || '#202020';
    m.color.set(c);
    this.mats.push(m); return m;
  }
  mesh(g, m, name, o = {}) {
    const me = new THREE.SkinnedMesh(g, m); me.name = name;
    me.bind(this.S.skel, new THREE.Matrix4());
    me.castShadow = o.shadow ?? true; me.receiveShadow = o.receive ?? true;
    me.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.height * 0.5, 0), this.height * 0.9);
    me.frustumCulled = true;
    const part = g.userData.part;
    if (part) { const seen = () => { (part.drawn ||= []).push(g); if (part.drawn.length > 2) part.drawn.shift(); me.onBeforeRender = me.onBeforeShadow = noop; }; me.onBeforeRender = me.onBeforeShadow = seen; }
    this.root.add(me); this.meshes.push(me); return me;
  }

  // ------------------------------------------------------------------ head
  buildHead(rec) {
    const K = this.K, C = this.C, tx = C.tex, F = K.face, sk = rec.skin || {};
    // a head fitted to portraits brings maps of its own
    const own = sk.shared ? null : this.headDef.face, lead = rec.lead || this.hero;
    const tone = new THREE.Color().setRGB(...(own ? own.tone : K.skins[sk.tex] || [0.75, 0.58, 0.5]), THREE.SRGBColorSpace);
    const tint = new THREE.Color((own ? sk.ftint : sk.tint) || '#ffffff');
    const maps = own && tx.face(this.headDef.name, lead, !!own.hero);
    this.tone = tone.clone().multiply(tint);
    const mid = this.eyesB[0].clone().add(this.eyesB[1]).multiplyScalar(0.5); mid.y -= 0.02 * this.body.s; mid.z -= 0.03 * this.body.s;
    this.lightU = skinUniforms(mid.multiplyScalar(this.k), K.bi.head, this.tone);
    const skinP = v4(sk.rough ?? 0, sk.pores ?? 0.5, sk.oil ?? 0.0, sk.grime ?? 0);
    this.skinP = skinP;
    const g = rec.groom || {}, hairC = g.color || rec.hairColor || '#1a1410';
    const bi = g.brow ?? 0, brow = [0, 0, 0, 0]; if (bi >= 0 && !own) brow[bi % 4] = g.browK ?? 0.9;
    let mk = rec.makeup || {};
    // a photographed face already carries colour in its lips and lids, so makeup goes on lighter
    if (own && !mk.keep) mk = { ...mk, lipK: (mk.lipK ?? (mk.lip ? 0.8 : 0)) * 0.6, eyeK: (mk.eyeK ?? (mk.eye ? 0.6 : 0)) * 0.6, shadowK: (mk.shadowK ?? (mk.shadow ? 0.5 : mk.eye ? 0.25 : 0)) * 0.5, blush: (mk.blush ?? 0) * 0.5 };
    const sc = this.asm.scalp;
    this.headU = {
      tAlb: own ? maps.alb : tx.get(`skin/${sk.tex || 'm_fair'}.webp`, lead), tHead: headLayers(tx, this.detail), tPore: poreLayer(tx, this.detail),
      uTint: { value: tint }, uSkinAvg: { value: tone }, uHairC: col(hairC), uBeardC: col(g.beardColor || hairC), uBrowC: col(g.browColor || hairC),
      uLipC: col(mk.lip || '#802020'), uEyeC: col(mk.eye || '#100c0c'), uShadowC: col(mk.shadow || mk.eye || '#2a1c1c'),
      uBrowSel: v4(...brow), uBrowP: v4(bi >= 4 ? 1 : 0, g.browY || 0, sc ? 1 : 0, mk.blush ?? 0), uWr: v3(0, 0, 0), uWrR: v3(0, 0, 0),
      uGroom: v4(g.scalp ?? (sc ? 0.85 : 0), g.beard ?? 0, g.goatee ?? 0, g.tache ?? 0), uGroom2: v4(g.recede ?? 0, g.bald ?? 0, 0, 0),
      uMake: v4(mk.lipK ?? (mk.lip ? 0.8 : 0), mk.eyeK ?? (mk.eye ? 0.6 : 0), own ? 0 : sk.age ?? 0, sk.flush ?? 0), uMake2: v4(mk.shadowK ?? (mk.shadow ? 0.5 : mk.eye ? 0.25 : 0), 0, sk.define ?? 1, sk.bare ?? 0), uSkinP: skinP,
    };
    // uFace: relief, share of the brows in the photo taken away, cavity, specular
    if (own) Object.assign(this.headU, { tFaceN: maps.n, tFaceM: maps.m, uFace: v4(sk.relief ?? 1, g.shave ?? 0, 1, sk.spec ?? 1) });
    const P = this.face.P; faceNormals(K, P, this.faceN, this.headDef); this.face.gain = rec.express ?? 1;
    this.seamN = this.asm.seamN; this.fixSeam();
    const mkPart = part => {
      const geo = new THREE.BufferGeometry(), n = part.src.length;
      geo.setAttribute('position', attr(expand(part.src, P, 3), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('normal', attr(expand(part.src, this.faceN, 3), 3).setUsage(THREE.DynamicDrawUsage));
      for (const k in part.fixed) geo.setAttribute(k, part.fixed[k]);
      useLod(geo, part.L, 0);
      this.own.push(geo); return { geo, idx: part.idx, L: part.L, src: part.src, n };
    };
    const hp = headPart(K, 'head', this.headMin), H = this.headPart = mkPart(hp);
    H.geo.setAttribute('aScalp', attr(sc ? expand(hp.src, sc, 1) : new Uint8Array(hp.src.length), 1, true));
    this.headMesh = this.mesh(H.geo, this.mat('skin', this.headU, own ? { defines: { C_FACE: 1 } } : {}), 'head');

    const rigid = (n, bone) => rigidSkin(n, bone);
    if (this.headMin < 2) {
      const Mo = this.mouthPart = mkPart(headPart(K, 'mouth', this.headMin));
      this.mouthMesh = this.mesh(Mo.geo, this.mat('mouth', { tMouth: tx.get('skin/mouth.webp') }, { physical: false }), 'mouth', { shadow: false });
    }
    // eyes
    const ec = this.eyesB.map(e => e.clone().multiplyScalar(this.k));
    const eg = eyeGeometry(K, ec, 0.0146 * this.body.s * this.k, this.headMin ? 12 : 28, this.headMin ? 6 : 14); this.own.push(eg);
    const L2 = this.headDef.lids || [[-0.73, 0.87, 0.22, -0.36], [-0.73, 0.87, 0.22, -0.36]];
    this.opening = [0, 1, 2, 3].map(i => (L2[0][i] + L2[1][i]) / 2);
    const iris = own?.iris ? new THREE.Color().setRGB(...own.iris, THREE.SRGBColorSpace) : new THREE.Color(rec.eyes || '#4a2c18'), il = 0.2126 * iris.r + 0.7152 * iris.g + 0.0722 * iris.b;
    // cool irises read as glass under green and blue grades, so they are muted further
    const cool = iris.b > iris.r;
    iris.lerp(new THREE.Color(il, il, il), cool ? Math.min(1, T.irisMute * 2) : T.irisMute);
    // keep every iris inside the narrow range real ones span
    iris.multiplyScalar((0.032 + 0.066 * (1 - Math.exp(-il / 0.09))) / Math.max(il, 0.004));
    // the white of the eye sits near the brightness of the skin around it
    const sl = 0.2126 * this.tone.r + 0.7152 * this.tone.g + 0.0722 * this.tone.b;
    const o = this.opening;
    // the iris rests with its lower edge on the lower lid and its top under the upper one
    const size = Math.min(1.06, Math.max(1, (o[2] - o[3]) / 0.62)), ir = 0.415 * size;
    const drop = Math.max(-0.12, Math.min(0.03, 0.8 * (o[3] + ir - 0.07) + 0.2 * (o[2] - ir * 0.7)));
    const age = own?.age ?? sk.age ?? 0;
    this.eyeU = { tEye: tx.get('skin/eye.webp'), uIris: { value: iris }, uEyeP: v4(0.34, 0, Math.min(0.95, Math.max(0.6, 0.48 + sl * 1.35)), drop),
      uLids: v4(...this.opening), uLidsR: v4(...this.opening), uEyeQ: v4(0, Math.min(1, 0.15 + age * 0.8 + Math.min(0.6, Math.max(0, (0.25 - sl) * 4))), (cool ? 1.15 : 0.8) * (1 - 0.4 * age), size), uEyeRotL: { value: new THREE.Matrix3() }, uEyeRotR: { value: new THREE.Matrix3() } };
    this.eyeMesh = this.mesh(eg, this.mat('eye', this.eyeU), 'eyes', { shadow: false });
    // lashes
    if (this.headMin < 1 && rec.lashes !== 0) {
      const L = K.lash, n = F.nlash, off = F.nskin + F.nmouth, geo = new THREE.BufferGeometry();
      const src = Uint16Array.from({ length: n }, (_, i) => off + i), nrm = new Float32Array(n * 3); for (let i = 0; i < n; i++) { nrm[i * 3 + 1] = 0.3; nrm[i * 3 + 2] = 0.95; }
      geo.setAttribute('position', attr(expand(src, P, 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', attr(nrm, 3));
      geo.setAttribute('uv', attr(L.uv, 2)); geo.setAttribute('aKind', attr(Float32Array.from(L.kind), 1));
      const [j, w] = rigid(n, K.bi.head); geo.setAttribute('skinIndex', j); geo.setAttribute('skinWeight', w); geo.setIndex(attr(L.tri, 1));
      this.own.push(geo); this.lashPart = { geo, src, n };
      this.lashMesh = this.mesh(geo, this.mat('lash', { tLash: tx.get('skin/lash.webp'), uLashC: col(g.lash || '#0c0908'), uLashA: { value: rec.lashes ?? 1.3 }, uLashS: { value: 0 } },
        { params: { transparent: true, depthWrite: false, side: THREE.DoubleSide } }), 'lashes', { shadow: false });
      this.lashMesh.renderOrder = 2; this.lashMesh.userData.fx = true;
    }
  }

  fixSeam() {
    const s = this.K.seam, N = this.faceN, S = this.seamN; if (!S) return;
    for (let i = 0; i < s.length / 2; i++) { const o = s[i * 2 + 1] * 3; N[o] = S[i * 3]; N[o + 1] = S[i * 3 + 1]; N[o + 2] = S[i * 3 + 2]; }
  }

  buildBody(rec) {
    const A = this.asm, tx = this.C.tex;
    if (!A.skin) return;
    const geo = this.shareGeo(A.skin);
    this.bodyMesh = this.mesh(geo, this.mat('body', { tBody: tx.get('skin/body.webp'), tBodyN: tx.get('skin/body_n.webp'), tPore: poreLayer(tx, this.detail), uBodyP: v4(rec.skin?.muscle ?? 0.6, 0, 0, 0), uTint: { value: this.tone }, uSkinP: this.skinP }), 'body');
    this.lods.push({ geo, idx: A.skin.lods, L: A.skin.L });
  }
  /** Draw the shoulders in under close-cut clothing borrowed from another figure; 0 lets them out again. */
  tuckUnder(t) {
    if (this.disposed || (this.tucked?.t || 0) === t) return;
    const K = this.K, sh = this.body.jb[K.bi.upperArmL], k = this.k, geo = this.bodyMesh.geometry, src = this.asm.skin.geo.attributes;
    const f = this.face, n = K.face.nskin * 3;
    if (!this.tucked) {
      const N = new Float32Array(src.position.count * 3);
      for (let i = 0; i < src.position.count; i++) { N[i * 3] = src.normal.getX(i); N[i * 3 + 1] = src.normal.getY(i); N[i * 3 + 2] = src.normal.getZ(i); }
      const pos = attr(new Float32Array(src.position.array), 3).setUsage(THREE.DynamicDrawUsage);
      const own = new THREE.BufferGeometry(); own.setAttribute('position', pos); this.own.push(own);
      geo.setAttribute('position', pos);
      this.tucked = { t: 0, N, pos, neck: f.base.slice(0, n) };
    }
    const U = this.tucked; U.t = t;
    U.pos.array.set(src.position.array); if (t) tuckSkin(U.pos.array, U.N, sh, k, t); U.pos.needsUpdate = true;
    const next = U.neck.slice(); if (t) tuckNeck(next, K.face.nskin, sh, k, t);
    for (let i = 0; i < n; i++) { f.P[i] += next[i] - f.base[i]; f.base[i] = next[i]; }
    const H = this.headPart, a = H.geo.attributes.position; expand(H.src, f.P, 3, a.array); a.needsUpdate = true;
  }
  shareGeo(part) { // per-instance wrapper so each figure picks its own LOD
    const g = part.geo, geo = new THREE.BufferGeometry(); for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]);
    useLod(geo, part.L, 0); geo.boundingSphere = g.boundingSphere;
    geo.userData.part = part;
    return geo;
  }

  // ------------------------------------------------------------------ API
  /** Outer surface of the dressed body (shape.js), measured the first time it is asked for. */
  get shape() { return (this._shape ||= new BodyShape(this, this.asm.shape ||= measure(this))); }
  socket(name) {
    if (this.sockets[name]) return this.sockets[name];
    const s = SOCKETS[name] || SOCKETS.handR, o = new THREE.Object3D(), k = this.scale; o.name = 'socket_' + name;
    o.position.fromArray(s.pos).multiplyScalar(k);
    if (name === 'handR' || name === 'handL') { // centre the grip in this hand's palm
      const m = this.rest['middle1' + name[4]]; o.position.set(m.x * 0.82, -0.028 * k, m.z);
    } else if (name === 'head') { o.position.copy(this.fit.nasion).sub(this.S.jt[this.K.bi.head]).multiplyScalar(this.k); }
    if (s.fwd) { const z = new THREE.Vector3(...s.fwd), y = new THREE.Vector3(...s.up), x = new THREE.Vector3().crossVectors(y, z); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
    this.bones[s.bone].add(o); return (this.sockets[name] = o);
  }
  attach(name, obj) {
    const s = this.socket(name); s.add(obj);
    if (obj.userData?.hold && (name === 'handR' || name === 'handL')) { const up = seatProp(obj, s, name, this); if (up) { (this.held ||= []).push({ obj, s, up }); up(); } }
    return obj;
  }
  setFace(w) { this.face.set(w || {}); }
  setMouth(open, viseme) { this.face.mouth(open, viseme); }
  setEffect(name, v) {
    if (name === 'glasses') return this.setGlasses(v > 0.5);
    if (name === 'coatPart') { this.fx.coatPart = Math.max(-1, Math.min(1, +v || 0)); return; }
    if (name === 'glowColor') { this.fxU.uGlow.value.set(v); return; }
    const i = FX_SLOTS.indexOf(name === 'coatOpen' ? 'coat' : name); if (i < 0) return;
    v = Math.max(this.rec.fx?.[name] || 0, Math.min(1, +v || 0)); this.fx[name] = v;
    this.fxU.uFx.value[i >> 2].setComponent(i & 3, v);
    if (name === 'mouthseal') this.face.seal = v;
    const on = FX_SLOTS.some(f => f !== 'coat' && f !== 'mouthseal' && this.fx[f] > 0), tr = (this.fx.ghost || 0) > 0;
    for (const m of this.mats) setFxEnabled(m, on, tr);
    const hide = (this.fx.dissolve || 0) > 0.98;
    for (const me of this.meshes) me.userData.hidden = hide;
    if (this.lashMesh) this.lashMesh.userData.fxHide = (this.fx.chrome || 0) > 0.6 || (this.fx.dissolve || 0) > 0.3 || tr;
    if (this.mouthMesh) this.mouthMesh.userData.fxHide = this.face.seal > 0.7;
    this.vis();
  }
  setGlasses(on) { this.glassesOn = !!on; if (on && !this.hasGlasses) this.C.W?.glasses(this); this.vis(); }
  setWind(v) {
    this.windSet = v !== null && v !== undefined;
    if (typeof v === 'number') this.wind.set(v, 0, v * 0.3); else if (Array.isArray(v)) this.wind.fromArray(v); else if (v) this.wind.copy(v); else this.wind.set(0, 0, 0);
  }
  setLod(n) { this.fixedLod = n === null || n === undefined || n < 0 ? null : Math.min(2, n | 0); if (this.fixedLod !== null) this.applyLod(this.fixedLod); }
  applyLod(n, hn = n) {
    if (n === this.lod && hn === this.headLod) return; this.lod = n; this.headLod = hn;
    useLod(this.headPart.geo, this.headPart.L, hn);
    if (this.mouthPart) useLod(this.mouthPart.geo, this.mouthPart.L, hn);
    for (const l of this.lods) { useLod(l.geo, l.L, l.head ? hn : n); if (l.cut) l.cut.w = hn === 0 ? 0.8 : 0.42; }
    this.vis();
  }
  vis() {
    for (const me of this.meshes) {
      const u = me.userData; let v = !u.hidden && !u.fxHide;
      if (u.glasses && !this.glassesOn) v = false;
      if (u.maxLod !== undefined && this.headLod > u.maxLod) v = false;
      me.visible = v;
    }
    if (this.lashMesh && this.headLod > 0) this.lashMesh.visible = false;
    if (this.mouthMesh && this.headLod > 1) this.mouthMesh.visible = false;
  }
  teleport() { this.cloth?.reset(); }

  update(dt, ctx = {}) {
    dt = Math.max(0, Math.min(dt || 0, 0.1)); this.time += dt; this.frame = (this.frame || 0) + 1; this.fxU.uFxT.value.x = this.time;
    let dist = ctx.dist ?? (ctx.camera ? ctx.camera.position.distanceTo(this.root.position) : 0);
    // a long lens brings the subject closer
    if (ctx.camera?.fov && ctx.dist !== undefined) dist *= Math.min(1.6, Math.max(0.3, Math.tan((ctx.camera.fov * Math.PI) / 360) / 0.466));
    if (this.fixedLod === null) {
      const bias = this.hero ? 1.6 : 1, h = 1.1;
      let n = this.wantLod ?? 0; const d0 = T.lodDist[0] * bias, d1 = T.lodDist[1] * bias;
      const want = dist < d0 ? 0 : dist < d1 ? 1 : 2;
      if (want !== n) { const edge = want > n ? (n === 0 ? d0 : d1) * h : (n === 2 ? d1 : d0) / h; if ((want > n && dist > edge) || (want < n && dist < edge) || !this.lodInit) n = want; }
      this.lodInit = true; this.wantLod = n;
      const lod = Math.max(this.minLod, n), close = dist < T.closeDist * (this.headLod === 0 ? h : 1);
      this.applyLod(lod, close ? Math.min(lod, this.headMin) : lod);
      if (close && this.headMin === 0) for (const t of this.texHeld.tex) if (t.hi) this.C.tex.sharpen(t.u);
    } else if (this.fixedLod === 0 && dist < T.closeDist) for (const t of this.texHeld.tex) if (t.hi) this.C.tex.sharpen(t.u);
    updateHelpers(this.S);
    this.updateFace(dt, dist < T.faceDist * (this.hero ? 1.5 : 1) && this.headLod < 2);
    if (!this.windSet) {
      const w = ctx.wind;
      if (typeof w === 'number') this.wind.set(w * 3, 0, w); else if (Array.isArray(w)) this.wind.fromArray(w); else if (w && w.isVector3) this.wind.copy(w);
      else if (w && typeof w === 'object') { const s = w.strength ?? w.speed ?? 1, d = w.dir || [1, 0, 0]; this.wind.set(d[0] * s, d[1] * s || 0, d[d.length - 1] * s); }
      else this.wind.set(0, 0, 0);
    }
    if (this.cloth) this.cloth.update(dt, ctx, dist < T.clothDist);
    if (this.held?.length) { this.held = this.held.filter(h => { if (h.obj.parent === h.s) return true; h.up.end?.(); return false; }); for (const h of this.held) h.up(dt); }
  }

  updateFace(dt, active) {
    const f = this.face, E = [this.bones.eyeL, this.bones.eyeR];
    for (let i = 0; i < 2; i++) { const q = E[i].quaternion; if (!q.equals(this.eyeOut[i])) this.eyeBase[i].copy(q); }
    _v.set(0, 0, 1).applyQuaternion(this.eyeBase[0]);
    // wide glances are eased in, so the eyes never roll to show their whites
    const gx = ease(Math.atan2(_v.x, _v.z) + f.dart[0], T.gazeSide), gy0 = Math.asin(Math.max(-1, Math.min(1, _v.y))) + f.dart[1];
    const gy = ease(gy0, gy0 > 0 ? T.gazeUp : T.gazeDown);
    f.gaze[0] = gx; f.gaze[1] = gy;
    const changed = f.update(dt, active);
    _q.setFromEuler(_e.set(-gy, gx, 0, 'YXZ'));
    const still = f.lids > 0.9 ? 0 : 1;
    for (let i = 0; i < 2; i++) {
      const q = E[i].quaternion; if (still) q.copy(_q); else q.identity(); this.eyeOut[i].copy(q);
      (i ? this.eyeU.uEyeRotR : this.eyeU.uEyeRotL).value.setFromMatrix4(_m4.makeRotationFromQuaternion(q));
    }
    if (!changed) return;
    this.bones.jaw.rotation.x = f.jaw * 0.35;
    const W6 = f.wrS, wk = this.rec.skin?.wrinkles ?? 1; this.headU.uWr.value.set(W6[0] * wk, W6[1] * wk, W6[2] * wk); this.headU.uWrR.value.set(W6[3] * wk, W6[4] * wk, W6[5] * wk); this.headU.uMake2.value.y = f.lidS[0]; this.headU.uGroom2.value.z = f.lidS[1];
    this.eyeU.uEyeP.value.y = f.lidS[0]; this.eyeU.uEyeQ.value.x = f.lidS[1];
    for (let s = 0; s < 2; s++) {
      const o = this.opening, c = f.lidS[s], bot = o[3] + f.lidMove[s * 2 + 1], top = o[2] + f.lidMove[s * 2], meet = bot + (top - bot) * 0.2;
      (s ? this.eyeU.uLidsR : this.eyeU.uLids).value.set(o[0], o[1], top + (meet - top) * c, bot + (meet - bot) * c);
    }
    if (this.lashMesh) this.lashMesh.material.userData.u.uLashS.value = f.lids;
    const K = this.K; faceNormals(K, f.P, this.faceN, this.headDef); this.fixSeam();
    for (const p of [this.headPart, this.mouthPart, this.lashPart]) {
      if (!p) continue; const a = p.geo.attributes; expand(p.src, f.P, 3, a.position.array); a.position.needsUpdate = true;
      if (p !== this.lashPart) { expand(p.src, this.faceN, 3, a.normal.array); a.normal.needsUpdate = true; }
    }
    this.onFace?.();
  }

  dispose() {
    if (this.disposed) return; this.disposed = true;
    this.root.removeFromParent();
    const last = this.C.live && --this.C.live.n <= 0;
    for (const g of this.own) {
      if (!last) { // leave buffers shared with other figures alone
        for (const k in g.attributes) if (SHARED.has(g.attributes[k])) g.deleteAttribute(k);
        if (SHARED.has(g.index)) g.setIndex(null);
      }
      g.dispose();
    }
    this.C.tex.unhold(this.texHeld);
    for (const m of this.mats) m.dispose();
    this.S.skel.dispose(); this.cloth?.dispose?.();
    this.C.release?.(this.asm);
  }
}
