// One character instance.
import * as THREE from '../../gfx/three.js';
import { SOCKETS, REF_HEIGHT } from './rig.js';
import { faceNormals, expand, facePositions, fixNormals } from './kit.js';
import { buildSkeleton, updateHelpers } from './skeleton.js';
import { Face } from './face.js';
import { castMaterial, makeFx, FX_SLOTS } from './shaders.js';
import { TUNING as T } from './tuning.js';
import { headLayers, poreLayer, skinMaps, skinLead, ownSkin } from './textures.js';
import { lodIndex, useLod, tuckNeck } from './assemble.js';
import { BodyShape, measure } from './shape.js';
import { showFibres, growFibres } from './strands.js';
import { split, lift, carry, carrySkin, curvature } from './subdiv.js';
import { meterUniforms, roomUniforms, meter, syncHost } from './host.js';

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

const SHARED = new WeakSet();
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

/** The same head with every triangle of its finest LOD split in four, for close-ups on desktop. */
function finePart(K, name) {
  const key = name + 'fine'; K.parts ||= {};
  if (K.parts[key]) return K.parts[key];
  const base = headPart(K, name, 0), p = K[name], F = K.face.pos, src = p.src;
  // the inside of the mouth and the base of the neck, where the head meets the body, stay as they are
  const seam = new Set(); for (let i = 1; i < K.seam.length; i += 2) seam.add(K.seam[i]);
  const len = (a, b) => Math.hypot(F[a] - F[b], F[a + 1] - F[b + 1], F[a + 2] - F[b + 2]);
  const pick = name === 'head' ? (a, b, c) => {
    const i = src[a], j = src[b], l = src[c];
    if (seam.has(i) || seam.has(j) || seam.has(l) || K.face.blend[i] < 0.5) return false;
    const x = i * 3, y = j * 3, z = l * 3;
    if (F[x + 2] < 0.0 && F[x + 1] > 0.3) return false; // the back of the skull
    return Math.max(len(x, y), len(y, z), len(z, x)) > T.fineEdge;
  } : null;
  const S = split(p.lods[0], src.length, src, pick), fixed = { uv: share(attr(carry(S, p.uv, 2), 2)) };
  const [j, w] = carrySkin(S, base.fixed.skinIndex.array, base.fixed.skinWeight.array);
  fixed.skinIndex = share(attr(j, 4)); fixed.skinWeight = share(attr(w, 4, true));
  if (name === 'head') fixed.aHead = share(attr(carry(S, base.fixed.aHead.array, 3), 3));
  const L = lodIndex([S.tris, p.lods[1], p.lods[2]]); share(L.index);
  return (K.parts[key] = { src, fixed, idx: L.idx, L, S });
}

// Only the nearest few people show single hairs. Returns how many are nearer.
const FIBRED = new Map();
function fibreRank(fig, dist) {
  const now = performance.now(); FIBRED.set(fig, { dist, t: now });
  let n = 0;
  for (const [f, s] of FIBRED) { if (now - s.t > 1500) FIBRED.delete(f); else if (f !== fig && s.dist < dist) n++; }
  return n;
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
    this.minLod = C.detail === 0 ? 2 : C.detail === 1 || rec.extra ? 1 : (this.hero || rec.hero ? 0 : (C.detail >= 3 ? 0 : 1));
    if (this.fixedLod !== null) this.minLod = this.fixedLod;
    // close-ups get the full face on every tier but the lowest
    this.headMin = this.fixedLod === null && !rec.extra && (C.detail >= 2 || (C.detail === 1 && (rec.lead || this.hero))) ? 0 : this.minLod;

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
    this.fxU.uCNoise = C.tex.get('fx/noise.png');
    this.fxOn = !!o.fx || Object.keys(rec.fx || {}).length > 0;
    if (rec.glow) this.fxU.uGlow.value.set(rec.glow);
    this.fxU.uFxT.value.w = C.R?.settings?.flash ?? 1;
    this.roomU = roomUniforms();
    this.mats = []; this.meshes = []; this.own = []; this.lods = [];

    for (let i = 0; i < FP.length; i++) FP[i] *= k;
    if (A.tuck) tuckNeck(FP, K.face.nskin, body.jb[K.bi.upperArmL], k, A.tuck); // the base of the neck goes in with the shoulders
    this.face = new Face(K, FP, body.s * k, head, this.rand);
    this.faceN = new Float32Array(FP.length);
    this.texHeld = { tex: new Set() };
    C.tex.owned(this.texHeld, () => { this.buildHead(rec); this.buildBody(rec); C.dress(this, rec); });

    this.sockets = {}; this.wind = new THREE.Vector3(); this.windSet = false; this.time = this.rand() * 10;
    this.eyeBase = [new THREE.Quaternion(), new THREE.Quaternion()]; this.eyeOut = [new THREE.Quaternion(), new THREE.Quaternion()];
    this.lod = -1; this.applyLod(this.minLod);
    this.glassesOn = !!rec.glasses && (rec.glassesOn ?? true); this.setGlasses(this.glassesOn);
    for (const f in rec.fx || {}) this.setEffect(f, rec.fx[f]);
    updateHelpers(S);
  }

  mat(kind, uniforms, o = {}) {
    if (this.lightU && (kind === 'skin' || kind === 'body' || kind === 'mouth' || kind === 'eye' || kind === 'hair' || kind === 'lens')) uniforms = { ...this.lightU, ...uniforms };
    const m = castMaterial(kind, { fx: { ...this.fxU, ...this.roomU }, uniforms, physical: this.detail > 0, fxOn: this.fxOn, ...o });
    // the shader ignores `color`; it only describes the surface to outside readers (fx snapshots)
    const u = uniforms || {}, c = o.tint || u.uHairC?.value || u.uLensC?.value || (kind === 'skin' || kind === 'body' ? this.tone : null) || '#202020';
    m.color.set(c);
    this.mats.push(m); return m;
  }
  mesh(g, m, name, o = {}) {
    const me = new THREE.SkinnedMesh(g, m); me.name = name;
    me.bind(this.S.skel, new THREE.Matrix4());
    const sh = this.C.q.shadows !== false; me.castShadow = sh && (o.shadow ?? true); me.receiveShadow = sh && (o.receive ?? true);
    me.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, this.height * 0.5, 0), this.height * 0.9);
    me.frustumCulled = true;
    const part = g.userData.part;
    let seen = !!part;
    const note = () => { if (seen) { seen = false; (part.drawn ||= []).push(g); if (part.drawn.length > 2) part.drawn.shift(); } };
    me.onBeforeShadow = note;
    me.onBeforeRender = (r, scene, cam) => { note(); const fr = r.info.render.frame; if (fr !== this.metered && !scene.overrideMaterial) { this.metered = fr; if (syncHost(this.root, cam)) meter(this, cam); } };
    this.root.add(me); this.meshes.push(me); return me;
  }

  // ------------------------------------------------------------------ head
  buildHead(rec) {
    const K = this.K, C = this.C, tx = C.tex, F = K.face, sk = rec.skin || {};
    const tone = new THREE.Color().setRGB(...(K.skins[sk.tex] || [0.75, 0.58, 0.5]), THREE.SRGBColorSpace);
    const tint = new THREE.Color(sk.tint || '#ffffff');
    this.tone = tone.clone().multiply(tint);
    const mid = this.eyesB[0].clone().add(this.eyesB[1]).multiplyScalar(0.5); mid.y -= 0.02 * this.body.s; mid.z -= 0.03 * this.body.s;
    this.lightU = meterUniforms(mid.multiplyScalar(this.k), K.bi.head, this.tone);
    const skinP = v4(sk.rough ?? 0, sk.pores ?? 0.5, sk.oil ?? 0.0, sk.grime ?? 0);
    this.skinP = skinP;
    const g = rec.groom || {}, hairC = g.color || rec.hairColor || '#1a1410';
    const bi = g.brow ?? 0, brow = [0, 0, 0, 0]; if (bi >= 0) brow[bi % 4] = g.browK ?? 0.9;
    const mk = rec.makeup || {};
    const sc = this.asm.scalp;
    this.headU = {
      tAlb: tx.get(`skin/${sk.tex || 'm_fair'}.webp`, skinLead(rec)), tHead: headLayers(tx, this.detail), tPore: poreLayer(tx, this.detail),
      uTint: { value: tint }, uSkinAvg: { value: tone }, uHairC: col(hairC), uBeardC: col(g.beardColor || hairC), uBrowC: col(g.browColor || hairC),
      uLipC: col(mk.lip || '#802020'), uEyeC: col(mk.eye || '#100c0c'), uShadowC: col(mk.shadow || mk.eye || '#2a1c1c'),
      uBrowSel: v4(...brow), uBrowP: v4(bi >= 4 ? 1 : 0, g.browY || 0, sc ? 1 : 0, mk.blush ?? 0), uWr: v3(0, 0, 0),
      uGroom: v4(g.scalp ?? (sc ? 0.85 : 0), g.beard ?? 0, g.goatee ?? 0, g.tache ?? 0), uGroom2: v4(g.recede ?? 0, g.bald ?? 0, 0, 0),
      uMake: v4(mk.lipK ?? (mk.lip ? 0.8 : 0), mk.eyeK ?? (mk.eye ? 0.6 : 0), sk.age ?? 0, sk.flush ?? 0), uMake2: v4(mk.shadowK ?? (mk.shadow ? 0.5 : mk.eye ? 0.25 : 0), 0, sk.define ?? 1, sk.bare ?? 0), uSkinP: skinP,
    };
    // a face of its own brings its brows, relief, roughness and occlusion
    const own = ownSkin(rec, K), maps = skinMaps(rec, K, this.detail), defs = {};
    if (own) {
      this.headU.uGroom2.value.z = 1;
      if (maps.length > 1) { this.headU.tOwnN = tx.get(maps[1]); this.headU.tOwnS = tx.get(maps[2]); defs.C_OWN = 1; }
      this.faceMaps = { maps: [this.headU.tAlb, this.headU.tOwnN, this.headU.tOwnS].filter(Boolean).map(u => u.e) };
    }
    const P = this.face.P; faceNormals(K, P, this.faceN, this.headDef); this.face.gain = rec.express ?? 1; this.face.narrowMost = rec.narrow;
    this.seamN = this.asm.seamN; this.fixSeam();
    const mkPart = part => {
      const geo = new THREE.BufferGeometry(), n = part.S ? part.S.n : part.src.length;
      if (part.S) {
        const pa = new Float32Array(n * 3), na = new Float32Array(n * 3); expand(part.src, P, 3, pa); expand(part.src, this.faceN, 3, na); lift(part.S, pa, na, T.fineLift);
        geo.setAttribute('position', attr(pa, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', attr(na, 3).setUsage(THREE.DynamicDrawUsage));
        for (const k in part.fixed) geo.setAttribute(k, part.fixed[k]);
        useLod(geo, part.L, 0); this.own.push(geo); return { geo, idx: part.idx, L: part.L, src: part.src, n, S: part.S };
      }
      geo.setAttribute('position', attr(expand(part.src, P, 3), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('normal', attr(expand(part.src, this.faceN, 3), 3).setUsage(THREE.DynamicDrawUsage));
      for (const k in part.fixed) geo.setAttribute(k, part.fixed[k]);
      useLod(geo, part.L, 0);
      this.own.push(geo); return { geo, idx: part.idx, L: part.L, src: part.src, n };
    };
    const fine = this.fine = this.detail >= 3 && this.headMin === 0 && !!(rec.hero || this.hero) && T.fineLift > 0;
    const hp = fine ? finePart(K, 'head') : headPart(K, 'head', this.headMin), H = this.headPart = mkPart(hp);
    // x: scalp under this hairstyle, y: how sharply the surface bends
    const cv = defs.C_OWN ? (this.headDef.curv ||= curvature(P, this.faceN, K.head.wl[0], F.nskin)) : null, sc2 = new Uint8Array(hp.src.length * 2);
    for (let i = 0; i < hp.src.length; i++) { const s = hp.src[i]; if (sc) sc2[i * 2] = sc[s]; sc2[i * 2 + 1] = cv ? Math.min(255, cv[s] * 255) : 80; }
    H.geo.setAttribute('aScalp', attr(hp.S ? carry(hp.S, sc2, 2) : sc2, 2, true));
    if (defs.C_OWN && this.detail >= 3) defs.C_FINE = 1;
    this.headMesh = this.mesh(H.geo, this.mat('skin', this.headU, { defines: defs }), 'head');

    const rigid = (n, bone) => rigidSkin(n, bone);
    if (this.headMin < 2) {
      const Mo = this.mouthPart = mkPart(fine ? finePart(K, 'mouth') : headPart(K, 'mouth', this.headMin));
      this.mouthMesh = this.mesh(Mo.geo, this.mat('mouth', { tMouth: tx.get('skin/mouth.webp') }, { physical: false }), 'mouth', { shadow: false });
    }
    // eyes
    const ec = this.eyesB.map(e => e.clone().multiplyScalar(this.k));
    const eg = eyeGeometry(K, ec, 0.0146 * this.body.s * this.k, this.headMin ? 12 : fine ? 32 : 20, this.headMin ? 6 : fine ? 16 : 10); this.own.push(eg);
    const L2 = this.headDef.lids || [[-0.73, 0.87, 0.22, -0.36], [-0.73, 0.87, 0.22, -0.36]];
    this.opening = [0, 1, 2, 3].map(i => (L2[0][i] + L2[1][i]) / 2);
    const iris = new THREE.Color(rec.eyes || '#4a2c18'), il = 0.2126 * iris.r + 0.7152 * iris.g + 0.0722 * iris.b;
    // cool irises read as glass under green and blue grades, so they are muted further
    iris.lerp(new THREE.Color(il, il, il), iris.b > iris.r ? Math.min(1, T.irisMute * 1.5) : T.irisMute);
    // keep every iris inside the narrow range real ones span
    iris.multiplyScalar((0.03 + 0.06 * (1 - Math.exp(-il / 0.09))) / Math.max(il, 0.004));
    // the white of the eye sits near the brightness of the skin around it
    const sl = 0.2126 * this.tone.r + 0.7152 * this.tone.g + 0.0722 * this.tone.b;
    const o = this.opening;
    // the iris rests with its lower edge on the lower lid and its top under the upper one
    const drop = Math.max(-0.1, Math.min(0.03, 0.6 * (o[3] + 0.39) + 0.4 * (o[2] - 0.27)));
    this.eyeU = { tEye: tx.get(fine ? 'skin/eye.hi.webp' : 'skin/eye.webp'), uEyeQ: v4(rec.eyeQ?.veins ?? 1, rec.eyeQ?.wet ?? 1, 0, 0), uIris: { value: iris }, uEyeP: v4(0.38, 0, Math.min(1, Math.max(0.6, 0.45 + sl * 1.5)), drop),
      uLids: v4(...this.opening), uEyeRotL: { value: new THREE.Matrix3() }, uEyeRotR: { value: new THREE.Matrix3() } };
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
    const hands = !!geo.attributes.aHand;
    this.bodyMesh = this.mesh(geo, this.mat('body', { tBody: tx.get('skin/body.webp'), tBodyN: tx.get('skin/body_n.webp'), tPore: poreLayer(tx, this.detail), uBodyP: v4(rec.skin?.muscle ?? 0.6, rec.skin?.hands ?? 1, 0, 0), uTint: { value: this.tone }, uSkinP: this.skinP,
      ...(hands ? { tHand: tx.get('skin/hand.hi.webp'), tHandN: tx.get('skin/hand_n.hi.webp') } : {}) }, hands ? { defines: { C_HANDS: 1 } } : {}), 'body');
    this.lods.push({ geo, idx: A.skin.lods, L: A.skin.L });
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
        return obj;
  }
  setFace(w) { this.face.set(w || {}); }
  setMouth(open, viseme) { this.face.mouth(open, viseme); }
  setEffect(name, v) {
    if (name === 'glasses') return this.setGlasses(v > 0.5);
    if (name === 'glowColor') { this.fxU.uGlow.value.set(v); return; }
    const i = FX_SLOTS.indexOf(name); if (i < 0) return;
    v = Math.max(this.rec.fx?.[name] || 0, Math.min(1, +v || 0)); this.fx[name] = v;
    this.fxU.uFx.value[i >> 2].setComponent(i & 3, v);
    if (v > 0 && !this.fxOn) { // the effect code joins the shaders the first time it is wanted
      this.fxOn = true;
      for (const m of this.mats) if (m.userData.kind) { m.defines.C_FX = 1; m.needsUpdate = true; }
    }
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
    for (const l of this.lods) { useLod(l.geo, l.L, l.fixed ?? (l.head ? hn : n)); if (l.cut) l.cut.w = (l.cuts || [0.8, 0.42])[l.fixed == null && hn <= (l.softTo || 0) ? 0 : 1]; }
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
      // a crowded scene and a modest device both pull the changes of detail nearer
      const crowd = Math.max(T.crowdFloor, Math.min(1, Math.sqrt(T.crowdFree / Math.max(1, this.C.live?.n || 1))));
      const bias = (this.hero ? 1.5 : this.rec.extra ? 0.6 : 1) * crowd * (this.detail <= 1 ? 0.6 : this.detail === 2 ? 0.8 : 1), h = 1.1;
      let n = this.wantLod ?? 0; const d0 = T.lodDist[0] * bias, d1 = T.lodDist[1] * bias;
      const want = dist < d0 ? 0 : dist < d1 ? 1 : 2;
      if (want !== n) { const edge = want > n ? (n === 0 ? d0 : d1) * h : (n === 2 ? d1 : d0) / h; if ((want > n && dist > edge) || (want < n && dist < edge) || !this.lodInit) n = want; }
      this.lodInit = true; this.wantLod = n;
      const lod = Math.max(this.minLod, n), close = dist < T.closeDist * (this.headLod === 0 ? h : 1);
      this.applyLod(lod, close ? Math.min(lod, this.headMin) : lod);
      if (close && this.headMin === 0 && this.detail < 3) for (const t of this.texHeld.tex) if (t.hi) this.C.tex.sharpen(t.u);
      if (this.faceMaps && this.headMin === 0) {
        if (dist < T.sharpDist) this.C.tex.near(this.faceMaps, dist);
        else if (this.faceMaps.sharp) { this.C.tex.faces.delete(this.faceMaps); this.faceMaps.sharp = false; this.C.tex.rank(); }
      }
    }
    if (this.fibres || this.growers) {
      // judged from the head, at the distance a 50 degree lens would show it this large
      let hd = dist; const cam = ctx.camera;
      if (cam?.fov) { this.bones.head.getWorldPosition(_v); hd = cam.position.distanceTo(_v) * Math.tan((cam.fov * Math.PI) / 360) / 0.466; }
      const near = this.fixedLod === null ? hd < T.fibreDist * (this.fibresOn ? 1.15 : 1) : this.fixedLod === 0;
      if (!near) FIBRED.delete(this);
      const rank = near ? fibreRank(this, hd) : 99, on = rank < T.fibreMost;
      if (on && this.growers) growFibres(this);
      if (this.fibres) {
        const was = this.fibresOn;
        showFibres(this, !on ? 0 : rank > 0 ? 0.5 : hd < T.fibreFull || this.fixedLod === 0 ? 1 : 0.7);
        if (this.lashes && this.fibresOn && !was) this.lashes.update(this.face.P);
      }
    }
    updateHelpers(this.S);
    this.updateFace(dt, dist < T.faceDist * (this.hero ? 1.5 : this.rec.extra ? 0.5 : 1) * (this.detail <= 1 ? 0.7 : 1) && this.headLod < 2);
    if (!this.windSet) {
      const w = ctx.wind;
      if (typeof w === 'number') this.wind.set(w * 3, 0, w); else if (Array.isArray(w)) this.wind.fromArray(w); else if (w && w.isVector3) this.wind.copy(w);
      else if (w && typeof w === 'object') { const s = w.strength ?? w.speed ?? 1, d = w.dir || [1, 0, 0]; this.wind.set(d[0] * s, d[1] * s || 0, d[d.length - 1] * s); }
      else this.wind.set(0, 0, 0);
    }
    if (this.cloth) this.cloth.update(dt, ctx, dist < T.clothDist * (this.detail <= 1 ? (this.rec.extra ? 0.3 : 0.5) : 1));
    // the body may travel away from its root, as in a bowling approach
    const hp = this.bones.hips.position;
    for (const me of this.meshes) me.boundingSphere.center.set(hp.x, Math.max(hp.y, 0.5), hp.z);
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
    this.headU.uWr.value.set(f.wr[0], f.wr[1], f.wr[2]); this.headU.uMake2.value.y = f.lids;
    const o = this.opening, bot = o[3] + f.lidBot, top = o[2] + f.lidTop, meet = bot + (top - bot) * 0.2;
    this.eyeU.uEyeP.value.y = f.lids; this.eyeU.uLids.value.set(o[0], o[1], top + (meet - top) * f.lids, bot + (meet - bot) * f.lids);
    if (this.lashMesh) this.lashMesh.material.userData.u.uLashS.value = f.lids;
    const K = this.K; faceNormals(K, f.P, this.faceN, this.headDef); this.fixSeam();
    for (const p of [this.headPart, this.mouthPart, this.lashPart]) {
      if (!p) continue; const a = p.geo.attributes; expand(p.src, f.P, 3, a.position.array); a.position.needsUpdate = true;
      if (p !== this.lashPart) { expand(p.src, this.faceN, 3, a.normal.array); if (p.S) lift(p.S, a.position.array, a.normal.array, T.fineLift); a.normal.needsUpdate = true; }
    }
    if (this.lashes && this.fibresOn) this.lashes.update(f.P);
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
    FIBRED.delete(this);
    if (this.faceMaps?.sharp) { this.faceMaps.disposed = true; this.C.tex.rank(); }
    this.C.tex.unhold(this.texHeld);
    for (const m of this.mats) m.dispose();
    this.S.skel.dispose(); this.cloth?.dispose?.();
    this.C.release?.(this.asm);
  }
}
