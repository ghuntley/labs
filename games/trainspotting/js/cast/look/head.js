// The new heads: loading, assembly on a body, and the face each wearer shows.
import * as THREE from '../../gfx/three.js';
import { pack, unpack, hold, letGo, bytes, once, forget, texture } from '../../gfx/assets.js';
import { matQuality } from '../../gfx/materials.js';
import { readRig, readHead, resolve, blend, cards, groomed, fromLegacy, positions } from './rig.js';
import { readGuides, grow, faceGuides } from './fibres.js';
import { skinMaterial, eyeMaterial, mouthMaterial, hairMaterial, fuzzMaterial, fibreMaterial } from './shaders.js';
import { LOOK } from './tuning.js';

const U = v => ({ value: v });
const col = c => new THREE.Color().setRGB(c[0], c[1], c[2]);
const v4 = (a = 0, b = 0, c = 0, d = 0) => U(new THREE.Vector4(a, b, c, d));
const attr = (a, n, norm = false) => new THREE.BufferAttribute(a, n, norm);
const dyn = (a, n) => attr(a, n).setUsage(THREE.DynamicDrawUsage);
const ball = () => new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Several maps of one size stacked in one texture, since a figure's shader has few samplers to spare.
async function stack(list, n) {
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(n * n * 4 * list.length);
  for (let i = 0; i < list.length; i++) {
    const t = await texture(list[i], { srgb: false, flip: false, mips: false });
    x.setTransform(1, 0, 0, -1, 0, n); x.drawImage(t.image, 0, 0, n, n); t.image.close?.();
    data.set(x.getImageData(0, 0, n, n).data, i * n * n * 4);
  }
  const t = new THREE.DataArrayTexture(data, n, n, list.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

function loadRig() {
  const lv = matQuality.level;
  return once('look:rig:' + lv, async () => {
    const d = await pack('cast/look/rig.bin'), R = readRig(d), v = d.v, lin = { srgb: false };
    if (lv === 0) return R;
    const small = lv < 3 ? 256 : 0;
    const [more, eye, mouth, str] = await Promise.all([lv >= 2 ? stack([v['t.pore'], v['t.wr']], lv >= 3 ? 512 : 256) : null,
      hold(v['t.eye'], { ...lin, max: small }), hold(v['t.mouth'], { max: small }), hold(v['t.strands'], { ...lin, max: lv < 3 ? 512 : 0 })]);
    R.u = { tMore: U(more), tEye: U(eye), tMouth: U(mouth), tStr: U(str) };
    return R;
  });
}

// What every costume of one person shares: the file and its maps.
const worn = new Map();
function loadFace(id) {
  const lv = matQuality.level, key = `look:${id}:${lv}`;
  let F = worn.get(key);
  if (!F) {
    F = { n: 0, key, p: (async () => {
      const d = await pack(`cast/look/${id}.bin`), v = d.v, lin = { srgb: false };
      const far = v['t.hairfar'] ? hold(v['t.hairfar']) : null;
      if (lv >= 3) { // the full maps travel apart and are fetched only where they can be seen
        const K = ['c', 'n', ...(d.groom ? ['h'] : [])];
        const maps = await Promise.all(K.map(async k => hold(await bytes(`cast/look/${id}_${k}.webp`), k === 'c' ? {} : lin)));
        const guides = d.groom?.fibres ? readGuides(await unpack(await bytes(`cast/look/${id}_s.bin`)), 16000) : null;
        return { d, maps: [...maps, await far], guides };
      }
      if (lv === 0) return { d, maps: [await hold(v['t.alb'], { max: 256 }), null, null, await far] };
      return { d, maps: await Promise.all([hold(v['t.alb']), hold(v['t.nrm'], lin), v['t.hair'] ? hold(v['t.hair'], { ...lin, max: lv < 2 ? 256 : 0 }) : null, far]) };
    })() };
    F.p.catch(() => worn.delete(key)); worn.set(key, F);
  }
  F.n++; return F;
}
function dropFace(F, id) {
  if (--F.n > 0) return;
  worn.delete(F.key); forget(`cast/look/${id}.bin`);
  F.p.then(x => x.maps.forEach(letGo)).catch(() => {});
}

function gather(A, src, n, k, C = Float32Array) { const o = new C(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * k + j] = A[src[i] * k + j]; return o; }
function rigid(n, b) { const j = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { j[i * 4] = b; w[i * 4] = 255; } return [j, w]; }
function geo(A, I) { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(I.isBufferAttribute ? I : attr(I, 1)); g.boundingSphere = ball(); return g; }

function eyes(E, bone, seg, rings) {
  const P = [], N = [], A = [], I = [];
  E.at.forEach((c, s) => {
    const o = P.length / 3, put = (x, y, z) => { P.push(c[0] + x * E.r, c[1] + y * E.r, c[2] + z * E.r); N.push(x, y, z); A.push(x, y, z, s ? -1 : 1); };
    put(0, 0, 1);
    for (let r = 1; r <= rings; r++) { const a = (r / rings) ** 1.3 * 2.0; for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2; put(Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t), Math.cos(a)); } }
    for (let i = 0; i < seg; i++) I.push(o, o + 1 + i, o + 1 + (i + 1) % seg);
    for (let r = 0; r < rings - 1; r++) for (let i = 0; i < seg; i++) { const a = o + 1 + r * seg + i, b = o + 1 + r * seg + (i + 1) % seg; I.push(a, a + seg, b + seg, a, b + seg, b); }
  });
  const [j, w] = rigid(P.length / 3, bone);
  return geo({ position: attr(new Float32Array(P), 3), normal: attr(new Float32Array(N), 3), aEye: attr(new Float32Array(A), 4), skinIndex: attr(j, 4), skinWeight: attr(w, 4, true) }, new Uint16Array(I));
}

// A stand-in for the light copies drawn far off (lod.js): the layout those expect.
function standIn(P, N, uv, J, W, I, kind, map, color, skin = 0) {
  const n = P.length / 3, A = { position: attr(P, 3), normal: attr(Int8Array.from(N, x => Math.round(clamp(x, -1, 1) * 127)), 3, true), uv: attr(uv || new Float32Array(n * 2), 2), skinIndex: attr(J, 4), skinWeight: attr(W, 4, true) };
  if (color) A.color = attr(color, 3);
  if (skin) A.skin = attr(new Uint8Array(n).fill(255), 1, true);
  return { g: geo(A, I), m: { map }, kind, names: [], gain: 0, keep: true };
}

// Loads the head `id` for the body in pack `body`. Returns the parts to add to the asset and the handle that drives them.
export async function loadHead(id, body, Q) {
  const lv = matQuality.level, F = loadFace(id);
  const [R, { d, maps, guides }] = await Promise.all([loadRig(), F.p]);
  const H = readHead(R, d, body.v), top = LOOK.finest[lv], [alb, nrm, hairT, hairFar] = maps;
  const mk = name => {
    const p = R[name], n = p.count[top];
    return { n, src: p.src, P: gather(H.P, p.src, n, 3), N: gather(H.N, p.src, n, 3), lods: p.lods.map(i => attr(i, 1)), count: p.count,
      A: { uv: attr(p.uv.subarray(0, n * 2), 2), skinIndex: attr(gather(H.J, p.src, n, 4, Uint8Array), 4), skinWeight: attr(gather(H.W, p.src, n, 4, Uint8Array), 4, true),
        aT: attr(gather(R.tmpl, p.src, n, 3), 3), aReg: attr(gather(R.reg, p.src, n, 4, Uint8Array), 4, true) } };
  };
  const skin = mk('skin'), mouth = mk('mouth');
  const L = { id, F, H, R, top, skin, mouth, maps, live: lv > 0 && !!Q.morphs, own: [] };
  const rest = p => geo({ ...p.A, position: attr(p.P, 3), normal: attr(p.N, 3) }, p.lods[top]);
  const E = d.eyes, eg = eyes(E, R.head, lv >= 3 ? 24 : lv ? 14 : 8, lv >= 3 ? 10 : lv ? 6 : 4);
  L.own.push(eg);
  const parts = [];
  let plain;
  const far = [standIn(skin.P.subarray(0, skin.count[2] * 3), skin.N.subarray(0, skin.count[2] * 3), skin.A.uv.array.subarray(0, skin.count[2] * 2), skin.A.skinIndex.array, skin.A.skinWeight.array, R.skin.lods[2], 'head', alb, null, 1)];
  { // eyes from afar are a dull patch of colour
    const A = eg.attributes, c = new Float32Array(A.position.array.length);
    for (let i = 0; i < c.length / 3; i++) { const k = A.aEye.array[i * 4 + 2] > 0.9 ? 0.25 : 1; c.set([0.24 * k, 0.2 * k, 0.18 * k], i * 3); }
    far.push(plain = standIn(A.position.array, A.normal.array, null, A.skinIndex.array, A.skinWeight.array, eg.index.array, 'kit', null, c));
  }
  L.far = far;

  if (lv === 0) {
    parts.push({ g: rest(skin), m: new THREE.MeshLambertMaterial({ map: alb }), names: [], kind: 'head' });
    parts.push({ g: plain.g, m: new THREE.MeshLambertMaterial({ vertexColors: true }), names: [], kind: 'eyes', own: 'eyes' });
    if (d.groom && hairFar) {
      const c = groomed(H, 0, true), [j, w] = rigid(c.n, R.head);
      const g = geo({ position: attr(c.P, 3), normal: attr(c.N, 3), uv: attr(c.uv, 2), skinIndex: attr(j, 4), skinWeight: attr(w, 4, true) }, c.I);
      parts.push({ g, m: new THREE.MeshLambertMaterial({ map: hairFar, alphaTest: 0.35, side: THREE.DoubleSide }), names: [], kind: 'hair', own: 'hair' });
    }
    return { parts, look: L };
  }

  const u = L.u = { ...R.u, tAlb: U(alb), tNrm: U(nrm), uTone: U(col(d.tone)), uTeeth: U(col(d.teeth)), uIris: U(col(E.iris)), uLids: v4(...E.open) };
  // real irises keep to a narrow range of colour and brightness
  const ir = u.uIris.value, il = 0.2126 * ir.r + 0.7152 * ir.g + 0.0722 * ir.b;
  ir.lerp(new THREE.Color(il, il, il), LOOK.irisMute).multiplyScalar((0.03 + 0.06 * (1 - Math.exp(-il / 0.09))) / Math.max(il, 0.004));
  const sl = 0.2126 * d.tone[0] + 0.7152 * d.tone[1] + 0.0722 * d.tone[2];
  u.uEyeK = v4(clamp(0.5 + sl * 1.4, 0.6, 1) * LOOK.white, E.red);
  // the upper lid covers the top of the iris, whose foot rests on the lower
  L.drop = clamp(Math.min(E.open[2] - LOOK.irisR + LOOK.lidCover, E.open[3] + LOOK.irisR - 0.02), -0.12, 0.08);
  // how far each movement carries the middle of the lids
  L.lid = ['L', 'R'].map((s, k) => lidTravel(H, k));
  L.make = {
    skin: i => skinMaterial({ ...pick(u, 'tAlb tNrm tMore uTone'), ...pick(i, 'uWrL uWrR uFace uCond') }),
    eyes: i => eyeMaterial({ ...pick(u, 'tEye uIris uLids uEyeK'), ...pick(i, 'uEye uGaze uLidK') }),
    mouth: i => mouthMaterial({ ...pick(u, 'tMouth uTeeth'), ...pick(i, 'uFace') }),
  };
  const still = instanceU(L);
  L.still = { skin: L.make.skin(still), eyes: L.make.eyes(still), mouth: L.make.mouth(still) };
  parts.push({ g: rest(skin), m: L.still.skin, names: [], kind: 'head', own: 'skin' });
  parts.push({ g: eg, m: L.still.eyes, names: [], kind: 'eyes', own: 'eyes' });
  parts.push({ g: rest(mouth), m: L.still.mouth, names: [], kind: 'mouth', own: 'mouth' });

  u.uHairC = U(col([0, 0, 0])); u.uHairP = v4(0.5, 1);
  if (d.groom && hairT) {
    const build = (share, coarse) => {
      const c = groomed(H, share, coarse), [j, w] = rigid(c.n, R.head);
      const g = geo({ position: attr(c.P, 3), normal: attr(c.N, 3), uv: attr(c.uv, 2), aH: attr(c.A, 4, true), aTan: attr(c.T, 3), skinIndex: attr(j, 4), skinWeight: attr(w, 4, true) }, c.I);
      L.own.push(g); return g;
    };
    const G = d.groom, hu = { tStr: U(hairT), uHairC: U(col(G.c)), uHairP: v4(G.rough, G.shine) };
    L.hair = [build(LOOK.hairShare[lv], lv < 2), build(LOOK.hairShare[lv] * LOOK.hairFarShare, true)];
    const soft = lv >= 3 && !Q.taa, mode = Q.taa ? 'dither' : !soft && Q.msaa ? 'cover' : 'cut';
    L.make.hair = i => hairMaterial({ ...hu, ...pick(i, 'uCond uSway uCut') }, mode);
    L.still.hair = L.make.hair(still);
    parts.push({ g: L.hair[0], m: L.still.hair, names: [], kind: 'hair', own: 'hair' });
    if (soft) { // the soft fringe of the same hair, blended over what lies behind
      L.make.fringe = i => hairMaterial({ ...hu, ...pick(i, 'uCond uSway uCut') }, 'fringe');
      L.still.fringe = L.make.fringe(still);
      parts.push({ g: L.hair[0], m: L.still.fringe, names: [], kind: 'hair', own: 'fringe' });
    }
    if (guides && Q.taa) { // up close, single strands take the place of the cards
      const c = grow(guides, LOOK.fibreShare), [j, w] = rigid(c.n, R.head);
      const g = geo({ position: attr(c.P, 3), normal: attr(c.N, 3, true), aTan: attr(c.T, 3, true), aH: attr(c.F, 4, true), skinIndex: attr(j, 4), skinWeight: attr(w, 4, true) }, c.I);
      L.own.push(g); L.hair.push(build(0, false));
      const fu = { ...hu, uFib: v4(c.width, 540, LOOK.fibreCover) };
      L.make.fibres = i => fibreMaterial({ ...fu, ...pick(i, 'uCond uSway') });
      L.still.fibres = L.make.fibres(still);
      parts.push({ g, m: L.still.fibres, names: [], kind: 'hair', own: 'fibres' });
    }
    const c = groomed(H, 0, true), [j, w] = rigid(c.n, R.head);
    far.push(standIn(c.P, c.N, c.uv, j, w, c.I, 'hair', hairFar));
  }

  const FG = lv >= 3 && Q.taa && d.lead ? faceGuides(H, positions) : null;
  if (FG) {
    const c = grow(FG, 1, 3), [j, w] = rigid(c.n, R.head), C = new Float32Array(c.n * 3);
    for (let i = 0; i < c.n; i++) C.set(d.fuzzc[c.kind[i]], i * 3);
    L.down = { n: c.n, P: c.P, src: c.src, I: attr(c.I, 1), A: { normal: attr(c.N, 3, true), aTan: attr(c.T, 3, true), aH: attr(c.F, 4, true), aC: attr(C, 3), skinIndex: attr(j, 4), skinWeight: attr(w, 4, true) } };
    const fu = { uHairC: u.uHairC, uHairP: v4(0.6, 0.4), uFib: v4(c.width, 540, LOOK.fibreCover) };
    L.make.down = i => fibreMaterial({ ...fu, ...pick(i, 'uCond uSway') }, true);
    L.still.down = L.make.down(still);
    parts.push({ g: geo({ ...L.down.A, position: attr(c.P, 3) }, L.down.I), m: L.still.down, names: [], kind: 'hair', own: 'down' });
  }
  if (LOOK.fuzzM[lv]) {
    L.fuzz = fuzz(H, FG ? 0.3 : lv >= 3 ? 1 : 0.5);
    L.make.fuzz = i => fuzzMaterial({ ...pick(u, 'tStr uHairC uHairP'), ...pick(i, 'uCond uSway uEye uCut') });
    L.still.fuzz = L.make.fuzz(still);
    parts.push({ g: geo({ ...L.fuzz.A, position: attr(L.fuzz.P, 3) }, L.fuzz.I), m: L.still.fuzz, names: [], kind: 'hair', own: 'fuzz' });
  }
  return { parts, look: L };
}
const pick = (u, s) => Object.fromEntries(s.split(' ').map(k => [k, u[k]]));

function instanceU(L) {
  return { uWrL: U(new THREE.Vector3()), uWrR: U(new THREE.Vector3()), uFace: v4(0, 0, 0, L.H.d.age), uCond: v4(), uEye: v4(LOOK.pupil, 0, 0, L.drop), uGaze: v4(1, 0, 1, 0), uLidK: v4(), uSway: v4(0, 0, 0, L.H.d.groom?.sway || 0), uCut: U(L.make?.fringe ? LOOK.hairCore : LOOK.hairCut) };
}

// For each movement, how far it lifts the middle of the upper and lower lid of one eye, in eyeball radii.
function lidTravel(H, k) {
  const E = H.d.eyes, c = E.at[k], R = H.rig; let up = -1, dn = -1, bu = 1e9, bd = 1e9;
  for (let i = 0; i < R.need[1]; i++) {
    const x = H.P[i * 3] - c[0], y = H.P[i * 3 + 1] - c[1], z = H.P[i * 3 + 2] - c[2];
    if (z < 0 || R.reg[i * 4 + 2] < 200 || Math.abs(x) > E.r * 0.3) continue;
    const a = Math.abs(y - E.open[2] * E.r) + Math.abs(x), b = Math.abs(y - E.open[3] * E.r) + Math.abs(x);
    if (y > 0 && a < bu) { bu = a; up = i; } if (y < 0 && b < bd) { bd = b; dn = i; }
  }
  return { up, dn };
}

function fuzz(H, share) {
  const R = H.rig, lash = R.lash, nl = lash.src.length, c = cards(H, 'fuzz', share, 1 / Math.sqrt(share)), n = nl + c.n, C = H.d.fuzzc;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 3), uv = new Float32Array(n * 2), A = new Uint8Array(n * 4), K = new Float32Array(n * 4), src = new Uint16Array(n);
  P.set(H.lash.P); P.set(c.P, nl * 3); N.set(c.N, nl * 3); T.set(c.T, nl * 3); uv.set(lash.uv); uv.set(c.uv, nl * 2); A.set(c.A, nl * 4); src.set(lash.src); src.set(c.src, nl);
  for (let i = 0; i < nl; i++) {
    const k = lash.k[i];
    N.set([0, 0.3, 0.95], i * 3); T.set([0, k < 2 ? 0.5 : -0.5, 0.86], i * 3); A.set([128, 128, 128, k < 2 ? 210 : 90], i * 4);
    K.set([...C[0], k < 2 ? 1 : 2 + (k & 1)], i * 4);
  }
  for (let i = 0; i < c.n; i++) K.set([...C[c.kind[i]], 0], (nl + i) * 4);
  const I = new Uint16Array(lash.i.length + c.I.length); I.set(c.I); for (let i = 0; i < lash.i.length; i++) I[c.I.length + i] = lash.i[i];
  const [j, w] = rigid(n, R.head);
  return { n, nl, P, src, I: attr(I, 1), A: { normal: attr(N, 3), uv: attr(uv, 2), aH: attr(A, 4, true), aTan: attr(T, 3), aC: attr(K, 4), skinIndex: attr(j, 4), skinWeight: attr(w, 4, true) } };
}

export function dropHead(L, parts) {
  for (const p of parts) if (p.kind === 'head' || p.own) { p.g.dispose(); p.m.dispose(); }
  for (const g of L.own) g.dispose();
  for (const m of L.kept || []) m.dispose();
  dropFace(L.F, L.id);
}

// ------------------------------------------------------------------ one wearer
export class Visage {
  constructor(f, L, meshes) {
    this.f = f; this.L = L; this.H = L.H; this.lod = L.top; this.m = {};
    this.u = instanceU(L);
    for (const [p, m] of meshes) {
      const k = p.own; this.m[k] = m;
      m.material = L.make[k](this.u);
      if (k !== 'skin') Object.defineProperty(m, 'castShadow', { get: () => false, set: () => {}, configurable: true });
      if (k === 'fuzz') m.renderOrder = 2;
      if (k === 'fringe') m.renderOrder = 1;
      if (k === 'fibres' || k === 'down') { m.userData.still = true; const u = m.material.userData.u.uFib.value; m.onBeforeRender = r => { const t = r.getRenderTarget(); u.y = (t ? t.height : r.domElement.height) / 2; }; }
      if (!L.live) continue;
      const S = k === 'skin' ? L.skin : k === 'mouth' ? L.mouth : k === 'fuzz' ? L.fuzz : k === 'down' ? L.down : null;
      if (!S) continue;
      const g = geo({ ...S.A, position: dyn(S.P.slice(), 3), ...(S.N ? { normal: dyn(S.N.slice(), 3) } : {}) }, S.lods ? S.lods[this.lod] : S.I);
      m.geometry = g; (this.g ||= {})[k] = g;
    }
    const n = L.R.n, s = this.H.list.length;
    this.D = new Float32Array(n * 3); this.E = new Float32Array(n * 3); this.w = new Float32Array(s); this.was = new Float32Array(s).fill(-1);
    this.legacy = {}; this.dist = 0; this.show = { fuzz: true, mouth: true, close: !!L.make.fibres || !!L.make.down };
    if (L.hair?.[2]) this.m.hair.geometry = L.hair[2];
    this.sw = new THREE.Vector3(); this.sv = new THREE.Vector3(); this.last = null;
  }

  weight(n) { const i = this.H.index[n]; return i === undefined ? 0 : this.w[i]; }

  face(W) {
    this.lastW = W;
    const f = this.f, old = W.jawOpen === undefined && W.eyeBlinkL === undefined;
    const S = old ? fromLegacy(W, this.legacy) : W;
    const w = resolve(this.H, S, f.gaze, this.w);
    const yaw = clamp(f.gaze?.[0] || 0, -LOOK.gazeMaxRad, LOOK.gazeMaxRad), pitch = clamp(f.gaze?.[1] || 0, -LOOK.gazeMaxRad, LOOK.gazeMaxRad);
    this.u.uGaze.value.set(Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch));
    if (!this.g) return;
    let moved = false;
    for (let i = 0; i < w.length; i++) if (Math.abs(w[i] - this.was[i]) > LOOK.faceStep || (w[i] === 0) !== (this.was[i] === 0) && Math.abs(w[i] - this.was[i]) > 1e-4) { moved = true; break; }
    if (!moved) return;
    this.was.set(w);
    const { D, E, H, L } = this, g = n => this.weight(n);
    const fz = this.g.fuzz && this.show.fuzz, dn = this.g.down && this.show.close;
    blend(H, w, D, E, fz || dn ? L.R.n : L.R.need[this.lod]);
    for (const k of ['skin', 'mouth']) {
      if (k === 'mouth' && !this.show.mouth) continue;
      const S_ = L[k], G = this.g[k], P = G.attributes.position.array, N = G.attributes.normal.array, n = S_.count[this.lod], src = S_.src;
      for (let i = 0; i < n; i++) {
        const o = i * 3, q = src[i] * 3;
        P[o] = S_.P[o] + D[q]; P[o + 1] = S_.P[o + 1] + D[q + 1]; P[o + 2] = S_.P[o + 2] + D[q + 2];
        N[o] = S_.N[o] + E[q]; N[o + 1] = S_.N[o + 1] + E[q + 1]; N[o + 2] = S_.N[o + 2] + E[q + 2];
      }
      for (const a of [G.attributes.position, G.attributes.normal]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 3); a.needsUpdate = true; }
    }
    const bl = g('eyeBlinkL'), br = g('eyeBlinkR');
    if (fz) {
      const Z = L.fuzz, P = this.g.fuzz.attributes.position.array, LD = H.lash.D, K = L.R.lash.k;
      for (let i = 0; i < Z.n; i++) {
        const o = i * 3, q = Z.src[i] * 3;
        if (i < Z.nl) { // lashes swing down with the lid
          const b = K[i] & 1 ? br : bl, B = this.blinkD(K[i] & 1, Z.src[i]);
          for (let a = 0; a < 3; a++) P[o + a] = Z.P[o + a] + D[q + a] + (LD[o + a] - B[a]) * b;
        } else { P[o] = Z.P[o] + D[q]; P[o + 1] = Z.P[o + 1] + D[q + 1]; P[o + 2] = Z.P[o + 2] + D[q + 2]; }
      }
      this.g.fuzz.attributes.position.needsUpdate = true;
    }
    if (dn) {
      const Z = L.down, P = this.g.down.attributes.position.array;
      for (let i = 0; i < Z.n; i++) { const o = i * 3, q = Z.src[i] * 3; P[o] = Z.P[o] + D[q]; P[o + 1] = Z.P[o + 1] + D[q + 1]; P[o + 2] = Z.P[o + 2] + D[q + 2]; }
      this.g.down.attributes.position.needsUpdate = true;
    }
    const open = Math.max(0, g('jawOpen') - g('mouthClose')) + 0.3 * g('mouthFunnel');
    this.u.uFace.value.set(bl, br, Math.min(1, open), H.d.age);
    this.u.uEye.value.y = bl; this.u.uEye.value.z = br;
    const r = H.d.eyes.r, lift = i => (i < 0 ? 0 : D[i * 3 + 1] / r);
    this.u.uLidK.value.set(lift(L.lid[0].up), lift(L.lid[0].dn), lift(L.lid[1].up), lift(L.lid[1].dn));
    const inner = g('browInnerUp');
    for (const s of 'LR') {
      const sm = g('mouthSmile' + s), sn = g('noseSneer' + s);
      this.u['uWr' + s].value.set(Math.min(1, g('browOuterUp' + s) + inner * 0.8 + g('eyeWide' + s) * 0.4),
        Math.min(1, g('eyeSquint' + s) * 0.8 + g('cheekSquint' + s) * 0.7 + sm * 0.5),
        Math.min(1, sm + sn * 0.8 + g('mouthUpperUp' + s) * 0.5 + g('mouthStretch' + s) * 0.4 + g('mouthFrown' + s) * 0.4));
    }
    this.u.uCond.value.w = Math.min(1, (g('browDownL') + g('browDownR')) * 0.5 + (g('noseSneerL') + g('noseSneerR')) * 0.3);
  }
  blinkD(k, i) {
    if (!this.bd) { this.bd = new Float32Array(this.L.R.n * 3); for (const s of 'LR') { const S = this.H.list[this.H.index['eyeBlink' + s]]; if (S) for (let j = 0; j < S.i.length; j++) for (let a = 0; a < 3; a++) this.bd[S.i[j] * 3 + a] += S.d[j * 3 + a]; } }
    this.bt ||= [0, 0, 0]; this.bt[0] = this.bd[i * 3]; this.bt[1] = this.bd[i * 3 + 1]; this.bt[2] = this.bd[i * 3 + 2]; return this.bt;
  }

  // Chooses how much to draw at `d` metres (as seen through an ordinary lens), with `ahead` nearer heads drawn strand by strand.
  // Returns whether this one is.
  detail(d, ahead = 0) {
    const lv = matQuality.level, L = this.L, h = on => (on ? 1.1 : 0.9); this.dist = d; // a margin against flicker
    const lod = Math.max(L.top, d > LOOK.coarseM[lv] * h(this.lod < 2) ? 2 : d > LOOK.midM[lv] * h(this.lod < 1) ? 1 : 0);
    const fz = d < LOOK.fuzzM[lv] * h(this.show.fuzz), mo = d < LOOK.mouthM[lv] * h(this.show.mouth);
    const cl = !!(L.make.fibres || L.make.down) && ahead < LOOK.fibreHeads && d < LOOK.fibreM * h(this.show.close);
    if (lod !== this.lod || fz !== this.show.fuzz || mo !== this.show.mouth || cl !== this.show.close) {
      this.lod = lod; this.show.fuzz = fz; this.show.mouth = mo; this.show.close = cl;
      if (this.g) { this.g.skin.setIndex(L.skin.lods[lod]); this.g.mouth.setIndex(L.mouth.lods[lod]); }
      if (L.hair) this.m.hair.geometry = L.hair[cl && L.hair[2] ? 2 : lod > L.top ? 1 : 0];
      if (L.make.fringe) this.u.uCut.value = lod > L.top ? LOOK.hairCut : LOOK.hairCore;
      this.was.fill(-1);
      if (this.g && this.lastW) this.face(this.lastW);
    }
    this.sync(); return cl;
  }
  sync() { if (this.f.far) return; for (const k of ['fibres', 'down']) if (this.m[k]) this.m[k].visible = this.show.close; if (this.m.fringe) this.m.fringe.visible = this.lod === this.L.top; if (this.m.fuzz) this.m.fuzz.visible = this.show.fuzz; if (this.m.mouth) this.m.mouth.visible = this.show.mouth; }

  update(dt) {
    const f = this.f, c = this.u.uCond.value;
    c.x = clamp(f.wet || 0, 0, 1); c.y = clamp(f.sweat || 0, 0, 1); c.z = clamp(f.dirt || 0, 0, 1);
    const S = this.u.uSway.value;
    if (S.w > 0 && dt > 0) { // loose hair lags behind the head on a spring
      const b = f.bones[this.L.R.head], p = b.getWorldPosition(_p);
      if (!this.last || this.last.distanceTo(p) > 1) { this.last = p.clone(); this.sw.set(0, 0, 0); this.sv.set(0, 0, 0); }
      const h = Math.min(dt, 0.05);
      this.sw.sub(_v.subVectors(p, this.last)); this.last.copy(p);
      this.sv.addScaledVector(this.sw, -LOOK.hairStiff * h).multiplyScalar(Math.exp(-LOOK.hairDamp * h)); this.sw.addScaledVector(this.sv, h).clampLength(0, LOOK.hairSwayM);
      _v.copy(this.sw).applyQuaternion(b.getWorldQuaternion(_q).invert());
      S.set(_v.x, _v.y, _v.z, S.w);
    }
  }

  dispose() {
    // the first set of materials stays with the head, so that its programs outlive any one wearer
    if (!this.L.kept) this.L.kept = Object.values(this.m).map(m => m.material);
    else for (const k in this.m) this.m[k].material.dispose();
    for (const k in this.g || {}) { // give back only what was this wearer's own
      const g = this.g[k]; for (const a in g.attributes) if (a !== 'position' && !(a === 'normal' && (k === 'skin' || k === 'mouth'))) g.deleteAttribute(a);
      g.setIndex(null); g.dispose();
    }
  }
}
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
