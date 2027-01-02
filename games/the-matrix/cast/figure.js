// One character instance.
import * as THREE from '../vendor/three.module.min.js';
import { SOCKETS, REF_HEIGHT } from '../core/rig.js';
import { computeNormals, expand, facePositions, fixNormals } from './kit.js';
import { buildSkeleton, updateHelpers } from './skeleton.js';
import { Face } from './face.js';
import { castMaterial, makeFx, setFxEnabled, FX_SLOTS } from './shaders.js';
import { TUNING as T } from './tuning.js';
import { seatProp } from './props.js';
import { headLayers, poreLayer } from './textures.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m4 = new THREE.Matrix4();
const col = c => ({ value: new THREE.Color(c) });
const v4 = (a, b, c, d) => ({ value: new THREE.Vector4(a, b, c, d) });
const v3 = (a, b, c) => ({ value: new THREE.Vector3(a, b, c) });

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const attr = (a, k, norm = false) => new THREE.BufferAttribute(a, k, norm);

function eyeGeometry(K, centers, r, seg, rings) {
  const P = [], E = [], S = [], I = [], J = [], W = [], ang = [];
  for (let i = 1; i <= rings; i++) { const u = i / rings; ang.push(u < 0.6 ? (u / 0.6) * 0.6 : 0.6 + ((u - 0.6) / 0.4) * 1.5); }
  for (let s = 0; s < 2; s++) {
    const o = P.length / 3, c = centers[s], bone = K.bi[s ? 'eyeR' : 'eyeL'];
    const push = (x, y, z) => {
      const rr = Math.hypot(x, y), bulge = z > 0 ? 0.11 * Math.max(0, 1 - (rr / 0.45) ** 2) : 0, k = r * (1 + bulge);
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

export class Figure {
  constructor(C, rec, o = {}) {
    const K = this.K = C.K; this.C = C; this.rec = rec;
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
    this.headMin = this.fixedLod === null && C.detail >= 1 ? 0 : this.minLod;

    // ---- face geometry in bind space
    const FP = facePositions(K, body, head);
    const toB = p => new THREE.Vector3(p[0] * body.s + body.off[0], p[1] * body.s + body.off[1], p[2] * body.s + body.off[2]);
    this.toB = toB;
    const eyes = head.eyes.map(toB);
    const jaw = toB([0, head.fit.mouth[1] + 0.03, head.eyes[0][2] - 0.075]);
    this.fit = {}; for (const n in head.fit) this.fit[n] = toB(head.fit[n]);
    this.eyesB = eyes;

    // ---- assembled clothing (cached per recipe)
    const A = this.asm = C.assemble(rec, body, head, FP, k);
    const S = this.S = buildSkeleton(K, body, k, eyes, jaw, A.nDyn);
    this.bones = S.bones; this.rest = S.rest; this.hipHeight = S.rest.hips.y;
    const root = this.root = new THREE.Group(); root.name = 'fig:' + rec.id;
    root.add(S.bones.hips);
    this.dyn = new THREE.Group(); this.dyn.name = 'dyn'; root.add(this.dyn); for (const b of S.extra) this.dyn.add(b);

    this.fx = {}; this.fxU = makeFx(rec.height, this.seed, C.tex.slot('fx/noise.png', { repeat: true, fill: 'grey' }).value);
    this.fxU.uNoise = C.tex.slot('fx/noise.png', { repeat: true, fill: 'grey' });
    if (rec.glow) this.fxU.uGlow.value.set(rec.glow);
    this.fxU.uFxT.value.w = C.R?.settings?.flash ?? 1;
    this.mats = []; this.meshes = []; this.own = []; this.lods = [];

    for (let i = 0; i < FP.length; i++) FP[i] *= k;
    this.face = new Face(K, FP, body.s * k, head, this.rand);
    this.faceN = new Float32Array(FP.length);
    this.buildHead(rec);
    this.buildBody(rec);
    C.dress(this, rec);

    this.sockets = {}; this.wind = new THREE.Vector3(); this.windSet = false; this.time = this.rand() * 10;
    this.eyeBase = [new THREE.Quaternion(), new THREE.Quaternion()]; this.eyeOut = [new THREE.Quaternion(), new THREE.Quaternion()];
    this.lod = -1; this.applyLod(this.minLod);
    this.glassesOn = !!rec.glasses && (rec.glassesOn ?? true); this.setGlasses(this.glassesOn);
    for (const f in rec.fx || {}) this.setEffect(f, rec.fx[f]);
    updateHelpers(S);
  }

  mat(kind, uniforms, o = {}) {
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
    this.root.add(me); this.meshes.push(me); return me;
  }

  // ------------------------------------------------------------------ head
  buildHead(rec) {
    const K = this.K, C = this.C, tx = C.tex, F = K.face, sk = rec.skin || {};
    const tone = new THREE.Color().setRGB(...(K.skins[sk.tex] || [0.75, 0.58, 0.5]), THREE.SRGBColorSpace);
    const tint = new THREE.Color(sk.tint || '#ffffff');
    this.tone = tone.clone().multiply(tint);
    const skinP = v4(sk.rough ?? 0, sk.pores ?? 0.5, sk.oil ?? 0.0, sk.grime ?? 0);
    this.skinP = skinP;
    const g = rec.groom || {}, hairC = g.color || rec.hairColor || '#1a1410';
    const bi = g.brow ?? 0, brow = [0, 0, 0, 0]; if (bi >= 0) brow[bi % 4] = g.browK ?? 0.9;
    const mk = rec.makeup || {};
    const sc = this.asm.scalp;
    this.headU = {
      tAlb: tx.slot(`skin/${sk.tex || 'm_fair'}.webp`, { srgb: true, fill: 'grey' }), tHead: headLayers(tx, this.detail), tPore: poreLayer(tx, this.detail),
      uTint: { value: tint }, uSkinAvg: { value: tone }, uHairC: col(hairC), uBeardC: col(g.beardColor || hairC), uBrowC: col(g.browColor || hairC),
      uLipC: col(mk.lip || '#802020'), uEyeC: col(mk.eye || '#100c0c'), uShadowC: col(mk.shadow || mk.eye || '#2a1c1c'),
      uBrowSel: v4(...brow), uBrowP: v4(bi >= 4 ? 1 : 0, g.browY || 0, sc ? 1 : 0, mk.blush ?? 0), uWr: v3(0, 0, 0),
      uGroom: v4(g.scalp ?? (sc ? 0.85 : 0), g.beard ?? 0, g.goatee ?? 0, g.tache ?? 0), uGroom2: v4(g.recede ?? 0, g.bald ?? 0, 0, 0),
      uMake: v4(mk.lipK ?? (mk.lip ? 0.8 : 0), mk.eyeK ?? (mk.eye ? 0.6 : 0), sk.age ?? 0, sk.flush ?? 0), uMake2: v4(mk.shadowK ?? (mk.shadow ? 0.5 : mk.eye ? 0.3 : 0), 0, 0, 0), uSkinP: skinP,
    };
    const P = this.face.P; computeNormals(P, K.faceTris, this.faceN, F.n);
    this.seamN = this.asm.seamN; this.fixSeam();
    const mkPart = (part, extra) => {
      const geo = new THREE.BufferGeometry(), n = part.src.length;
      geo.setAttribute('position', attr(expand(part.src, P, 3), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('normal', attr(expand(part.src, this.faceN, 3), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('uv', attr(part.uv, 2));
      const idx = part.lods.map(t => attr(t, 1)); geo.setIndex(idx[0]);
      this.own.push(geo); return { geo, idx, src: part.src, n };
    };
    const H = this.headPart = mkPart(K.head);
    H.geo.setAttribute('skinIndex', attr(expand(K.head.src, K.head.j, 4), 4)); H.geo.setAttribute('skinWeight', attr(expand(K.head.src, K.head.w, 4), 4, true));
    H.geo.setAttribute('aHead', attr(expand(K.head.src, F.pos, 3), 3));
    if (sc && !this.asm.scalpX) this.asm.scalpX = attr(expand(K.head.src, sc, 1), 1, true);
    H.geo.setAttribute('aScalp', sc ? this.asm.scalpX : (K.noScalp ||= attr(new Uint8Array(K.head.src.length), 1, true)));
    this.headMesh = this.mesh(H.geo, this.mat('skin', this.headU), 'head');

    const rigid = (n, bone) => { const j = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { j[i * 4] = bone; w[i * 4] = 255; } return [attr(j, 4), attr(w, 4, true)]; };
    if (this.minLod < 2) {
      const Mo = this.mouthPart = mkPart(K.mouth); const [j, w] = rigid(Mo.n, K.bi.head);
      Mo.geo.setAttribute('skinIndex', j); Mo.geo.setAttribute('skinWeight', w);
      this.mouthMesh = this.mesh(Mo.geo, this.mat('mouth', { tMouth: tx.slot('skin/mouth.webp', { srgb: true, fill: 'grey' }) }, { physical: false }), 'mouth', { shadow: false });
    }
    // eyes
    const ec = this.eyesB.map(e => e.clone().multiplyScalar(this.k));
    const eg = eyeGeometry(K, ec, 0.0146 * this.body.s * this.k, this.headMin ? 12 : 20, this.headMin ? 6 : 10); this.own.push(eg);
    this.eyeU = { tEye: tx.slot('skin/eye.webp', { fill: 'grey' }), uIris: col(rec.eyes || '#4a2c18'), uEyeP: v4(0.36, 0, 0, 0), uEyeRotL: { value: new THREE.Matrix3() }, uEyeRotR: { value: new THREE.Matrix3() } };
    this.eyeMesh = this.mesh(eg, this.mat('eye', this.eyeU), 'eyes', { shadow: false });
    // lashes
    if (this.headMin < 1 && rec.lashes !== 0) {
      const L = K.lash, n = F.nlash, off = F.nskin + F.nmouth, geo = new THREE.BufferGeometry();
      const src = Uint16Array.from({ length: n }, (_, i) => off + i), nrm = new Float32Array(n * 3); for (let i = 0; i < n; i++) { nrm[i * 3 + 1] = 0.3; nrm[i * 3 + 2] = 0.95; }
      geo.setAttribute('position', attr(expand(src, P, 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', attr(nrm, 3));
      geo.setAttribute('uv', attr(L.uv, 2)); geo.setAttribute('aKind', attr(Float32Array.from(L.kind), 1));
      const [j, w] = rigid(n, K.bi.head); geo.setAttribute('skinIndex', j); geo.setAttribute('skinWeight', w); geo.setIndex(attr(L.tri, 1));
      this.own.push(geo); this.lashPart = { geo, src, n };
      this.lashMesh = this.mesh(geo, this.mat('lash', { tLash: tx.slot('skin/lash.webp', { fill: 'clear' }), uLashC: col(g.lash || '#0c0908'), uLashA: { value: rec.lashes ?? 1.3 } },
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
    const g = A.skin.geo;
    const geo = this.shareGeo(g, A.skin.lods);
    this.bodyMesh = this.mesh(geo, this.mat('body', { tBody: tx.slot('skin/body.webp', { fill: 'grey' }), tBodyN: tx.slot('skin/body_n.webp', { fill: 'normal' }), tPore: poreLayer(tx, this.detail), uBodyP: v4(rec.skin?.muscle ?? 0.6, 0, 0, 0), uTint: { value: this.tone }, uSkinP: this.skinP }), 'body');
    this.lods.push({ geo, idx: A.skin.lods });
  }
  shareGeo(g, lods) { // per-instance wrapper so each figure picks its own LOD
    const geo = new THREE.BufferGeometry(); for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]);
    geo.setIndex(lods[0]); geo.boundingSphere = g.boundingSphere; return geo;
  }

  // ------------------------------------------------------------------ API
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
    this.headPart.geo.setIndex(this.headPart.idx[hn]);
    if (this.mouthPart) this.mouthPart.geo.setIndex(this.mouthPart.idx[hn]);
    for (const l of this.lods) l.geo.setIndex(l.idx[Math.min(l.head ? hn : n, l.idx.length - 1)]);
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
    dt = Math.max(0, Math.min(dt || 0, 0.1)); this.time += dt; this.fxU.uFxT.value.x = this.time;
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
    }
    updateHelpers(this.S);
    this.updateFace(dt, dist < T.faceDist * (this.hero ? 1.5 : 1) && this.headLod < 2);
    if (!this.windSet) {
      const w = ctx.wind;
      if (typeof w === 'number') this.wind.set(w * 3, 0, w); else if (Array.isArray(w)) this.wind.fromArray(w); else if (w && w.isVector3) this.wind.copy(w);
      else if (w && typeof w === 'object') { const s = w.strength ?? w.speed ?? 1, d = w.dir || [1, 0, 0]; this.wind.set(d[0] * s, d[1] * s || 0, d[d.length - 1] * s); }
      else this.wind.set(0, 0, 0);
    }
    if (this.cloth) this.cloth.update(dt, ctx, dist < T.clothDist);
    if (this.held?.length) { this.held = this.held.filter(h => h.obj.parent === h.s); for (const h of this.held) h.up(dt); }
  }

  updateFace(dt, active) {
    const f = this.face, E = [this.bones.eyeL, this.bones.eyeR];
    for (let i = 0; i < 2; i++) { const q = E[i].quaternion; if (!q.equals(this.eyeOut[i])) this.eyeBase[i].copy(q); }
    _v.set(0, 0, 1).applyQuaternion(this.eyeBase[0]);
    f.gaze[0] = Math.atan2(_v.x, _v.z) + f.dart[0]; f.gaze[1] = Math.asin(Math.max(-1, Math.min(1, _v.y))) + f.dart[1];
    const changed = f.update(dt, active);
    _q.setFromEuler(_e.set(-f.dart[1], f.dart[0], 0, 'YXZ'));
    const still = f.lids > 0.9 ? 0 : 1;
    for (let i = 0; i < 2; i++) {
      const q = E[i].quaternion; q.copy(this.eyeBase[i]); if (still) q.multiply(_q); this.eyeOut[i].copy(q);
      (i ? this.eyeU.uEyeRotR : this.eyeU.uEyeRotL).value.setFromMatrix4(_m4.makeRotationFromQuaternion(q));
    }
    if (!changed) return;
    this.bones.jaw.rotation.x = f.jaw * 0.35;
    this.headU.uWr.value.set(f.wr[0], f.wr[1], f.wr[2]); this.eyeU.uEyeP.value.y = f.lids;
    const K = this.K; computeNormals(f.P, K.faceTris, this.faceN, K.face.n); this.fixSeam();
    for (const p of [this.headPart, this.mouthPart, this.lashPart]) {
      if (!p) continue; const a = p.geo.attributes; expand(p.src, f.P, 3, a.position.array); a.position.needsUpdate = true;
      if (p !== this.lashPart) { expand(p.src, this.faceN, 3, a.normal.array); a.normal.needsUpdate = true; }
    }
    this.onFace?.();
  }

  dispose() {
    this.root.removeFromParent();
    for (const g of this.own) g.dispose();
    for (const m of this.mats) m.dispose();
    this.S.skel.dispose(); this.cloth?.dispose?.();
    this.C.release?.(this.asm);
  }
}
