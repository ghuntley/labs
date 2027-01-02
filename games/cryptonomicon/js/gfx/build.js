// Static geometry batching: everything sharing a material becomes one mesh.
// Boxes are held back until the batch is built, so that edges buried in a neighbour
// stay closed while exposed ones are chamfered, worn and carved by relief.
import * as THREE from './three.js';
import { surf, modelMat, propMatFor, plain, patch, imageTex, quality, track, leafMat, loadShared } from './materials.js';
import { FAR, slab, Grid, expose, boxMesh, OPEN_FACES, SHUT_FACES } from './relief.js';
import { T as TUNE, FEEL } from '../../core/tuning.js';
import { loadPack, loadImage } from './assets.js';
import { extList } from './ext/index.js';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _m3 = new THREE.Matrix3();
export const SCALE = { sand: 4, grass: 3, forest: 3, mud: 3, dirt: 3, soil: 4, rock: 4, cliff: 6, mossrock: 4, pebbles: 2.5, snow: 4, cobble: 2.5, asphalt: 5, concrete: 3, cfloor: 4, rubble: 3, brick: 2.2, stone: 3, fort: 4, plaster: 3, stucco: 3, roof: 3, slate: 3, thatch: 2.5, planks: 2.5, floor: 2.5, parquet: 2.5, panel: 2.5, wood: 1.5, pine: 2, bark: 2, palm: 1.5, metal: 2, rust: 2, paint: 2, iron: 2, marble: 2.5, tiles: 2, cloth: 1, carpet: 2, bamboo: 2, tatami: 2, leather: 1, deck: 2.5, gravel: 3, burnt: 3, coral: 4, church: 3 };

// ---------------------------------------------------------------- model library
export const LIB = { models: new Map(), atlas: null };
// panel size (m), detail scale and weathering for particular models
const SEAMS = { warship: 4, vmillion: 2.5, uboat: 2.2, dakota: 1.2, p38: 1, zero: 0.9, workboat: 1.6, turret: 1.8, pump: 0.9, computer: 0.8, tabulator: 0.6, switchbox: 0.8, humvee: 0, servers: 0 };
const OUTDOOR = new Set('truck jeep car40 car90 humvee bicycle minecart cart dakota p38 zero uboat vmillion warship pamboat workboat rov liferaft sandbags tent tower wire headstone lamppost campfire stall moneybox turret bollard vent fountain torii obelisk pump tripod rubblepile buoy cache flag radiopost antenna huffduff drill'.split(' '));
const HIDE = new Set(['shark', 'lizard']);
const CLEAN = new Set('goldbar goldstack goldpile buddha enigma papers note deck cards roses'.split(' '));
// worn or carried, so no grime climbs from the ground
const CARRIED = new Set('rifle tommy pistol shovel detector gps briefcase helmet brodie fieldcap peaked fedora hardhat bushhat salakot navycap sailorcap veil chute'.split(' '));
function unpack(pk, name, kind) {
  const d = pk.meta.models[name], [vo, vn] = d.v, [io, inn] = d.i;
  const P = pk.u16(pk.meta.p), N = pk.i8(pk.meta.n), I = pk.u16(pk.meta.i);
  const g = new THREE.BufferGeometry(), pos = new Float32Array(vn * 3), nor = new Float32Array(vn * 3);
  for (let i = 0; i < vn * 3; i++) { const k = i % 3; pos[i] = d.lo[k] + P[vo * 3 + i] / 65535 * d.ext[k]; nor[i] = N[vo * 3 + i] / 127; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (kind === 'm') {
    const C = pk.u8(pk.meta.c), S = pk.u8(pk.meta.s), E = pk.meta.e ? pk.u16(pk.meta.e) : null;
    const col = new Float32Array(vn * 3), sf = new Uint8Array(vn * 4), ed = new Float32Array(vn * 4), fx = new Float32Array(vn * 4);
    const big = Math.max(...d.ext), seam = d.seam ?? SEAMS[name] ?? 0, dsc = big > 8 ? Math.max(0.15, 6 / big) : big < 0.5 ? 2 : 1;
    const age = d.age ?? (CLEAN.has(name) ? 0.1 : OUTDOOR.has(name) ? 1 : 0.45), base = Math.max(d.lo[1], 0);
    for (let i = 0; i < vn; i++) {
      const o = (vo + i) * 4, s = (vo + i) * 3;
      for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.pow(C[o + k] / 255, 2.2);
      sf[i * 4] = S[s]; sf[i * 4 + 1] = S[s + 1]; sf[i * 4 + 2] = d.cls ?? (HIDE.has(name) ? 9 : S[s + 2]); sf[i * 4 + 3] = C[o + 3];
      for (let k = 0; k < 4; k++) ed[i * 4 + k] = E ? E[o + k] / 100 : 60;
      fx[i * 4] = d.carried || CARRIED.has(name) ? 5 : (pos[i * 3 + 1] - base) * (big > 8 ? 0.3 : 1); fx[i * 4 + 1] = seam; fx[i * 4 + 2] = dsc; fx[i * 4 + 3] = age;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('surf', new THREE.BufferAttribute(sf, 4, true));
    g.setAttribute('edge', new THREE.BufferAttribute(ed, 4)); g.setAttribute('mfx', new THREE.BufferAttribute(fx, 4));
  } else {
    const T = pk.u16(pk.meta.uv), uv = new Float32Array(vn * 2);
    for (let i = 0; i < vn * 2; i++) uv[i] = T[vo * 2 + i] / 65535;
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  g.setIndex(new THREE.BufferAttribute(I.slice(io, io + inn), 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return { g, kind, marks: d.marks || {}, size: d.ext, name };
}
export async function loadLibrary() {
  if (LIB.ready) return LIB.ready;
  return LIB.ready = (async () => {
    const q = quality(), px = q.lite ? 512 : q.tex <= 256 ? 1024 : 0;
    const [m, p, img, nrm, arm] = await Promise.all([loadPack('models.bin'), loadPack('props.bin'), loadImage('props.webp', q.lite ? 512 : 0), loadImage('props_n.webp', px), loadImage('props_r.webp', px), loadShared()]);
    for (const k in p.meta.models) LIB.models.set(k, unpack(p, k, 'p'));
    for (const k in m.meta.models) LIB.models.set(k, unpack(m, k, 'm'));
    LIB.atlas = imageTex(img, { repeat: false }); LIB.nrm = imageTex(nrm, { srgb: false, repeat: false }); LIB.arm = imageTex(arm, { srgb: false, repeat: false });
    await Promise.all(extList('props').map(addProps));
    const more = await Promise.all(extList('models').map(loadPack));
    for (const pk of more) for (const k in pk.meta.models) LIB.models.set(k, unpack(pk, k, 'm'));
  })().catch(e => { LIB.ready = null; throw e; });
}
// Another pack of vertex-coloured models, or of textured props with an atlas of their own.
export async function addModels(path) { const pk = await loadPack(path); for (const k in pk.meta.models) LIB.models.set(k, unpack(pk, k, 'm')); }
export async function addProps(base) {
  const q = quality(), px = q.lite ? 512 : q.tex <= 256 ? 1024 : 0;
  const [pk, img, nrm, arm] = await Promise.all([loadPack(`${base}.bin`), loadImage(`${base}.webp`, px), loadImage(`${base}_n.webp`, px), loadImage(`${base}_r.webp`, px)]);
  const at = { atlas: imageTex(img, { repeat: false }), nrm: imageTex(nrm, { srgb: false, repeat: false }), arm: imageTex(arm, { srgb: false, repeat: false }) };
  for (const k in pk.meta.models) LIB.models.set(k, Object.assign(unpack(pk, k, 'p'), { at }));
}
let atlasMat, atlasKey;
export function matFor(def) {
  if (def.kind === 'm') return modelMat();
  if (def.at) { if (def.at.key !== quality()) { def.at.key = quality(); def.at.mat = propMatFor(def.at.atlas, def.at.nrm, def.at.arm); } return def.at.mat; }
  const k = quality();
  if (!atlasMat || atlasKey !== k) { atlasKey = k; atlasMat = propMatFor(LIB.atlas, LIB.nrm, LIB.arm); }
  return atlasMat;
}
export function model(name, { shadow = true } = {}) {
  const d = LIB.models.get(name);
  if (!d) { console.warn('missing model', name); return new THREE.Group(); }
  const m = new THREE.Mesh(d.g, matFor(d)); m.castShadow = shadow; m.receiveShadow = true; m.userData.def = d; m.userData.shared = true;
  return m;
}
export const modelSize = n => LIB.models.get(n)?.size || [1, 1, 1];

// ---------------------------------------------------------------- batching
const NOEDGE = [FAR, FAR, FAR, FAR];
const _e = new THREE.Euler(), _r = new THREE.Matrix4(), _t = new THREE.Matrix4();

// Resolves a material spec to the group it lands in.
function resolve(mat) {
  if (typeof mat === 'string') return { M: surf(mat), scale: SCALE[mat] || 2 };
  if (Array.isArray(mat)) return { M: surf(mat[0], mat[1]), scale: SCALE[mat[0]] || 2 };
  if (mat.userData.plain) return { M: modelMat(), scale: 2, plain: mat };
  return { M: mat, scale: 2 };
}

export class Batch {
  // o.far: distant scenery, left sharp and uncarved. o.ground(x,z): terrain height.
  constructor(o = {}) { this.groups = new Map(); this.stack = [new THREE.Matrix4()]; this.ao = null; this.boxes = []; this.blocks = []; this.items = []; Object.assign(this, { far: false, ground: null, shut: null, near: null, age: 0.6 }, o); }
  get M() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    this.stack.push(this.M.clone().multiply(m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  at(x, y, z, ry, fn, s = 1) { this.push(x, y, z, ry, 0, 0, s); fn(this); this.pop(); return this; }
  grp(mat, kind) {
    let g = this.groups.get(mat);
    if (!g) this.groups.set(mat, g = { mat, kind, p: [], n: [], uv: [], c: [], s: [], e: [], f: [], i: [], count: 0 });
    return g;
  }
  // Per-piece emitter state.
  piece(mat, o, M = this.M, ao = this.ao) {
    const R = resolve(mat), S = R.M.userData.surf, kind = R.plain ? 'm' : S ? 's' : 'x';
    const scale = o.scale || R.scale, g = this.grp(R.M, kind);
    const col = new THREE.Color(o.color ?? 0xffffff).multiplyScalar(o.k ?? 1);
    if (R.plain) col.multiply(R.plain.color);
    const depth = S && !this.far && o.relief !== 0 ? Math.min(TUNE.reliefMaxM, S.depth * scale * (o.relief ?? 1)) : 0;
    return { g, S, kind, scale, col, o, M, mat, ao: o.shade || ao, depth, plain: R.plain?.userData.plain, flip: M.determinant() < 0 };
  }
  vert(P, v, n, u, w, edge, depth, curv, extra = 1) {
    const g = P.g, a = P.ao ? P.ao(v, n) : 1;
    g.p.push(v.x, v.y, v.z); g.n.push(n.x, n.y, n.z);
    const hgt = this.ground ? v.y - this.ground(v.x, v.z) : v.y;
    if (P.kind === 'm') {
      const q = P.plain, c = P.o.cls ?? q.cls;
      g.c.push(P.col.r * a, P.col.g * a, P.col.b * a);
      g.s.push(q.rough * 255, q.metal * 255, c, 255);
      g.e.push(edge[0], edge[1], edge[2], edge[3]);
      g.f.push(hgt, P.seam || 0, 1, P.o.age ?? this.age);
    } else {
      g.uv.push(u, w); g.c.push(P.col.r * a, P.col.g * a, P.col.b * a);
      if (P.kind === 's') { g.e.push(edge[0], edge[1], edge[2], edge[3]); g.f.push(depth, curv, this.far ? 50 : hgt, extra); }
    }
    return g.count++;
  }
  proj(P, v, n, out) {
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    let u, w;
    if (ay > 0.7) { u = v.x; w = v.z; } else if (ax > az) { u = -v.z * Math.sign(n.x); w = -v.y; } else { u = v.x * Math.sign(n.z || 1); w = -v.y; }
    if (P.o.rot) [u, w] = [w, u];
    out[0] = u / P.scale; out[1] = w / P.scale; return out;
  }
  // mat: surface name, [name, opts] or a THREE.Material. o: {color, k (brightness), scale, uv:'box'|'keep', ao}
  // shape(i, v, n) may return [edge, depth, curv] per vertex.
  add(geo, mat, o = {}, shape = null) {
    const P = this.piece(mat, o), g = P.g, A = geo.attributes.position, N = geo.attributes.normal, T = geo.attributes.uv, base = g.count, uv = [0, 0];
    _m3.getNormalMatrix(this.M);
    for (let i = 0; i < A.count; i++) {
      _v.fromBufferAttribute(A, i).applyMatrix4(this.M); _n.fromBufferAttribute(N, i).applyMatrix3(_m3).normalize();
      if (o.uv === 'keep' && T) { uv[0] = T.getX(i) * (o.rep?.[0] ?? 1); uv[1] = -T.getY(i) * (o.rep?.[1] ?? 1); } else this.proj(P, _v, _n, uv);
      const s = shape ? shape(i) : null;
      this.vert(P, _v, _n, uv[0], uv[1], s ? s[0] : NOEDGE, s ? s[1] : P.depth, s ? s[2] : 0, o.seam ?? 1);
    }
    const I = geo.index ? geo.index.array : null, n = I ? I.length : A.count;
    for (let i = 0; i < n; i += 3) {
      const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2;
      if (P.flip) g.i.push(base + a, base + c, base + b); else g.i.push(base + a, base + b, base + c);
    }
    if (!o.keepGeo) geo.dispose();
    return this;
  }
  // box with its base at y
  box(mat, w, h, d, x = 0, y = 0, z = 0, o = {}) {
    const seg = o.seg || (this.ao ? Math.min(8, Math.ceil(Math.max(w, h, d) / 2)) : 1);
    const M = new THREE.Matrix4().makeTranslation(x, y, z);
    if (o.rx || o.ry || o.rz) M.multiply(_r.makeRotationFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')));
    M.multiply(_t.makeTranslation(0, h / 2, 0)).premultiply(this.M);
    const P = this.piece(mat, o);
    const s = Object.assign(slab(M.elements, w, h, d), { P, seg: [w > 2 ? seg : 1, h > 2 ? seg : 1, d > 2 ? seg : 1] });
    this.boxes.push(s);
    return this;
  }
  emitBoxes() {
    const q = quality(), grid = this.grid = new Grid([...this.boxes.filter(s => Math.max(...s.half) > 0.1 && s.half[0] + s.half[1] + s.half[2] - Math.max(...s.half) - Math.min(...s.half) > 0.08), ...this.blocks]);
    let budget = this.far || !FEEL.bevel ? 0 : q.bevel || 0;
    const shut = (p, s) => (this.ground && p[1] < this.ground(p[0], p[2]) - 0.01) || this.shut?.(p, s);
    const uv = [0, 0];
    // nearest first when the budget is tight
    const order = this.boxes.slice();
    if (this.near) { const [cx, cz, R] = this.near; for (const s of order) s.dist = Math.max(0, Math.hypot(s.c[0] - cx, s.c[2] - cz) - Math.max(s.half[0], s.half[2])) - R; order.sort((a, b) => a.dist - b.dist); }
    for (const s of order) {
      const P = s.P, g = P.g, o = P.o, dims = s.half.map(v => v * 2).sort((a, b) => a - b), [thin, mid, long] = dims;
      const carved = P.kind === 's' || P.kind === 'm';
      const far = this.far || !carved || (s.dist ?? 0) > 60;
      const small = mid < 0.12 || long < 0.3;
      const faces = far || (q.lite && P.depth < 0.01) ? SHUT_FACES : small ? OPEN_FACES : expose(s, grid, { shut });
      let depth = Math.min(P.depth, thin * 0.3, mid * 0.15);
      const deep = depth >= 0.014;
      let bevel = 0;
      if (!far && !deep && budget > 0 && o.bevel !== 0 && !o.shell && !small && thin >= 0.04 && long >= 0.5 && long < 80 && (s.dist ?? 0) < 15) {
        bevel = Math.min(o.bevel || TUNE.bevelM * (1 + Math.min(2, mid * 0.5)), thin * 0.2); budget--;
      }
      if (P.kind === 'm') P.seam = o.seam ?? (mid > 2.5 && long > 4 && P.plain.cls !== 4 && P.plain.cls !== 7 ? 1.5 : 0);
      const seamK = o.seam ?? (mid > 1.2 ? 1 : 0);
      const toW = (l, out) => out.set(s.c[0] + s.ax[0][0] * l[0] + s.ax[1][0] * l[1] + s.ax[2][0] * l[2], s.c[1] + s.ax[0][1] * l[0] + s.ax[1][1] * l[1] + s.ax[2][1] * l[2], s.c[2] + s.ax[0][2] * l[0] + s.ax[1][2] * l[1] + s.ax[2][2] * l[2]);
      const dirW = (l, out) => out.set(s.ax[0][0] * l[0] + s.ax[1][0] * l[1] + s.ax[2][0] * l[2], s.ax[0][1] * l[0] + s.ax[1][1] * l[1] + s.ax[2][1] * l[2], s.ax[0][2] * l[0] + s.ax[1][2] * l[1] + s.ax[2][2] * l[2]);
      // modelMat reads opposite edges from (x,z) and (y,w)
      boxMesh(s.half, faces, { seg: s.seg, bevel }, (p, n, e, ch) => {
        toW(p, _v); dirW(n, _n); this.proj(P, _v, _n, uv);
        const E = P.kind === 'm' ? [e[0], e[2], e[1], e[3]] : e;
        return this.vert(P, _v, _n, uv[0], uv[1], E, ch || bevel ? (bevel && !ch ? Math.min(depth, 0.004) : 0) : depth, 0, ch ? 0 : seamK);
      }, (a, b, c) => { if (P.flip) g.i.push(a, c, b); else g.i.push(a, b, c); });
    }
    this.slabs = this.boxes; this.boxes = []; this.blocks = [];
  }
  cyl(mat, r, h, x = 0, y = 0, z = 0, o = {}) {
    const n = o.n || 14, r2 = o.r2 ?? r;
    const geo = new THREE.CylinderGeometry(r2, r, h, n, 1, !!o.open);
    const sc = o.scale || SCALE[typeof mat === 'string' ? mat : mat[0]] || 2;
    const R = resolve(mat), S = R.M.userData.surf, k = new THREE.Vector3().setFromMatrixScale(this.M).x;
    const D = S && !this.far ? Math.min(TUNE.reliefMaxM, S.depth * sc, Math.min(r, Math.max(r2, r * 0.3)) * k * 0.18) : 0;
    const A = geo.attributes.position, side = (n + 1) * 2, round = n >= 8;
    const info = [];
    for (let i = 0; i < A.count; i++) {
      const yy = (A.getY(i) + h / 2) * k;
      if (i < side) { const rr = (A.getY(i) > 0 ? r2 : r) * k; info.push([[FAR, FAR, yy, h * k - yy], round ? D : D * 0.5, round ? 1 / Math.max(rr, 0.02) : 0]); }
      else info.push([NOEDGE, D * 0.5, 0]);
    }
    geo.translate(0, h / 2, 0);
    if (o.rx || o.rz) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, 0, o.rz || 0)));
    geo.translate(x, y, z);
    if (r > 0.3 && !o.rx && !o.rz) this.blocks.push(slab(_t.makeTranslation(x, y + h / 2, z).clone().premultiply(this.M).elements, r * 1.4, h, r * 1.4));
    return this.add(geo, mat, { uv: 'keep', rep: [Math.max(1, Math.round(r * 6.28 / sc)), h / sc], ...o }, i => info[i]);
  }
  // a round bar from a to b
  rod(mat, a, b, r, o = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); if (len < 1e-4) return this;
    const geo = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.n || 6, 1, !!o.open);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    geo.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    return this.add(geo, mat, { uv: 'keep', rep: [1, len / 2], relief: 0, ...o });
  }
  // quad facing +z in local space, centred on x, base at y
  quad(mat, w, h, x = 0, y = 0, z = 0, o = {}) {
    const geo = new THREE.PlaneGeometry(w, h, o.sw || 1, o.sh || 1); geo.translate(0, h / 2, 0);
    if (o.rx || o.ry) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, 0, 'YXZ')));
    geo.translate(x, y, z); return this.add(geo, mat, o);
  }
  // extruded outline in xy, depth along z centred
  prism(mat, pts, depth, x = 0, y = 0, z = 0, o = {}) {
    const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    for (const h of o.holes || []) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
    const R = resolve(mat), S = R.M.userData.surf, sc = o.scale || R.scale;
    const D = S && !this.far ? Math.min(TUNE.reliefMaxM, S.depth * sc, depth * 0.3) : 0;
    const bev = !this.far && FEEL.bevel && quality().bevel && D < 0.014 && depth > 0.05 && (S || R.plain) ? Math.min(TUNE.bevelM * 1.5, depth * 0.2) : 0;
    const geo = bev ? new THREE.ExtrudeGeometry(s, { depth: depth - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 1, curveSegments: 8 }).translate(0, 0, bev)
      : new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 });
    geo.translate(0, 0, -depth / 2);
    const info = prismEdges(geo, pts, o.holes || [], depth, D, bev);
    if (o.ry || o.rx) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, 0, 'YXZ')));
    geo.translate(x, y, z); return this.add(geo, mat, o, i => info[i]);
  }
  // gable roof spanning w (x) by d (z), ridge along z
  roof(mat, w, h, d, x, y, z, o = {}) {
    const ov = o.over ?? 0.4, hw = w / 2 + ov, len = Math.hypot(hw, h), a = Math.atan2(h, hw);
    for (const s of [-1, 1]) {
      // box() turns about its base, so place the base such that the centre lands mid-slope
      const t = 0.15, cx = x + s * hw / 2, cy = y + h / 2, rz = -s * a;
      this.box(mat, len, t, d + ov * 2, cx + Math.sin(rz) * t / 2, cy - Math.cos(rz) * t / 2, z, { ...o, rz });
    }
    if (o.detail) { // ridge capping, fascia and rafter tails
      const rest = { color: o.color, scale: o.scale };
      this.box(mat, 0.32, 0.2, d + ov * 2 + 0.06, x, y + h - 0.04, z, { ...rest, k: (o.k ?? 1) * 0.8 });
      const wood = plain(0x3a2c22, 0.85);
      for (const s of [-1, 1]) {
        this.box(wood, 0.05, 0.2, d + ov * 2, x + s * (hw - 0.02), y - 0.2, z, { cls: 2 });
        if (o.detail > 1) for (let k = -d / 2; k <= d / 2; k += 0.8) this.box(wood, ov + 0.1, 0.1, 0.08, x + s * (w / 2 + ov / 2), y + h * (ov / 2) / hw - 0.2, z + k, { rz: -s * a, cls: 2, bevel: 0 });
      }
    }
    if (o.gable) for (const s of [-1, 1]) this.prism(o.gable, [[-w / 2, 0], [w / 2, 0], [0, h * (w / 2) / hw]], 0.2, x, y, z + s * (d / 2 - 0.1), o.gableO || {});
    return this;
  }
  // hanging cloth with folds, spanning w along x
  drape(mat, w, h, d, x = 0, y = 0, z = 0, o = {}) {
    const folds = Math.max(2, Math.round(w / 0.28)), n = folds * 6, pos = [], uv = [], idx = [];
    for (let side = 0; side < 2; side++) {
      const base = pos.length / 3, sg = side ? -1 : 1;
      for (let j = 0; j <= 3; j++) for (let i = 0; i <= n; i++) {
        const t = i / n, v = j / 3, a = t * folds * Math.PI * 2, amp = d * (0.35 + 0.25 * (1 - v));
        pos.push((t - 0.5) * w, v * h, Math.sin(a) * amp + Math.sin(a * 0.37) * amp * 0.3 + sg * 0.01); uv.push(t * w * 1.3, v * h);
        if (i < n && j < 3) { const k = base + j * (n + 1) + i; side ? idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2) : idx.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (o.ry) g.rotateY(o.ry);
    g.translate(x, y, z); return this.add(g, mat, { ...o, uv: 'keep', relief: 0.5 });
  }
  // a library model merged into the batch
  put(name, x = 0, y = 0, z = 0, ry = 0, s = 1, o = {}) {
    const d = LIB.models.get(name); if (!d) { console.warn('missing model', name); return this; }
    this.push(x, y, z, ry, o.rx || 0, o.rz || 0, s);
    const g = this.grp(matFor(d), d.kind), G = d.g, P = G.attributes.position, N = G.attributes.normal, base = g.count;
    _m3.getNormalMatrix(this.M);
    const tint = o.tint ? _c.set(o.tint) : null;
    const e = this.M.elements; this.items.push({ name, x: e[12], y: e[13], z: e[14], ry: Math.atan2(e[8], e[10]), s: Math.hypot(e[0], e[1], e[2]), size: d.size, lo: G.boundingBox.min, hi: G.boundingBox.max, tilted: !!(o.rx || o.rz) });
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(this.M); _n.fromBufferAttribute(N, i).applyMatrix3(_m3).normalize();
      g.p.push(_v.x, _v.y, _v.z); g.n.push(_n.x, _n.y, _n.z);
    }
    if (d.kind === 'm') {
      const C = G.attributes.color.array, S = G.attributes.surf.array, E = G.attributes.edge.array, F = G.attributes.mfx.array, k = typeof s === 'number' ? s : s[0];
      for (let i = 0; i < C.length; i += 3) tint ? g.c.push(C[i] * tint.r, C[i + 1] * tint.g, C[i + 2] * tint.b) : g.c.push(C[i], C[i + 1], C[i + 2]);
      for (let i = 0; i < S.length; i++) g.s.push(S[i]);
      for (let i = 0; i < E.length; i++) g.e.push(E[i] * k);
      for (let i = 0; i < F.length; i += 4) g.f.push(F[i] * k, F[i + 1] * k, F[i + 2] / k, F[i + 3]);
    } else { const T = G.attributes.uv.array; for (let i = 0; i < T.length; i++) g.uv.push(T[i]); }
    const I = G.index.array; for (let i = 0; i < I.length; i++) g.i.push(base + I[i]);
    g.count += P.count; this.pop(); return this;
  }
  build({ shadow = true, receive = true } = {}) {
    this.emitBoxes();
    const root = new THREE.Group();
    for (const g of this.groups.values()) {
      if (!g.count) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
      if (g.uv.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      if (g.c.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3));
      if (g.s.length) geo.setAttribute('surf', new THREE.BufferAttribute(new Uint8Array(g.s), 4, true));
      if (g.e.length) { geo.setAttribute('edge', new THREE.Float32BufferAttribute(g.e, 4)); geo.setAttribute(g.kind === 'm' ? 'mfx' : 'shell', new THREE.Float32BufferAttribute(g.f, 4)); }
      geo.setIndex(g.i); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, g.mat); m.castShadow = shadow; m.receiveShadow = receive; m.matrixAutoUpdate = false;
      root.add(m);
    }
    this.groups.clear();
    return root;
  }
}

// Open edges for each vertex of an unindexed extrusion: caps measure to the outline
// segments their triangle touches, sides to the rim and to sharp corners.
function prismEdges(geo, pts, holes, depth, D, bev) {
  const A = geo.attributes.position, N = geo.attributes.normal, out = new Array(A.count);
  const segs = [];
  for (const [li, loop] of [pts, ...holes].entries()) {
    let area = 0; for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length]; area += p[0] * q[1] - q[0] * p[1]; }
    const sg = (area < 0 ? -1 : 1) * (li ? -1 : 1), n = loop.length;
    const L = loop.map((p, i) => { const q = loop[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6, tx = (q[0] - p[0]) / l, ty = (q[1] - p[1]) / l; return { p, q, l, tx, ty, nx: -ty * sg, ny: tx * sg }; });
    L.forEach((s, i) => { const a = L[(i + n - 1) % n], b = L[(i + 1) % n];
      s.c0 = (a.tx * s.ty - a.ty * s.tx) * sg > 0.5; s.c1 = (s.tx * b.ty - s.ty * b.tx) * sg > 0.5; segs.push(s); });
  }
  const dist = (s, x, y) => (x - s.p[0]) * s.nx + (y - s.p[1]) * s.ny, along = (s, x, y) => (x - s.p[0]) * s.tx + (y - s.p[1]) * s.ty;
  const tol = bev + 0.01;
  const on = (s, x, y) => Math.abs(dist(s, x, y)) < tol && along(s, x, y) > -tol && along(s, x, y) < s.l + tol;
  for (let t = 0; t < A.count; t += 3) {
    const V = [0, 1, 2].map(i => [A.getX(t + i), A.getY(t + i), A.getZ(t + i)]), nz = Math.abs(N.getZ(t));
    if (nz > 0.99) {
      const use = segs.filter(s => V.filter(v => on(s, v[0], v[1])).length >= 2 && V.every(v => dist(s, v[0], v[1]) > -tol)).slice(0, 4);
      V.forEach((v, i) => { out[t + i] = [[0, 1, 2, 3].map(k => (use[k] ? Math.max(0, dist(use[k], v[0], v[1]) - bev) : FAR)), bev ? Math.min(D, 0.004) : D, 0]; });
    } else if (nz < 0.01) {
      const cx = (V[0][0] + V[1][0] + V[2][0]) / 3, cy = (V[0][1] + V[1][1] + V[2][1]) / 3, s = segs.find(s => on(s, cx, cy));
      V.forEach((v, i) => { const a = s ? along(s, v[0], v[1]) : 0;
        out[t + i] = [[s?.c0 ? a : FAR, s?.c1 ? s.l - a : FAR, v[2] + depth / 2, depth / 2 - v[2]], bev ? Math.min(D, 0.004) : Math.min(D, (s?.l || 1) * 0.2), 0]; });
    } else for (let i = 0; i < 3; i++) out[t + i] = [[0, 0, 0, 0], 0, 0];
  }
  return out;
}

// A standalone box carrying relief attributes, for instancing.
export function block(w, h, d, mat, o = {}) {
  const b = new Batch(); b.box(mat, w, h, d, 0, -h / 2, 0, o);
  const m = b.build().children[0]; return m;
}

export function instanced(name, list, { shadow = true } = {}) {
  const d = LIB.models.get(name); if (!d || !list.length) return new THREE.Group();
  const m = new THREE.InstancedMesh(d.g, matFor(d), list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((t, i) => { q.setFromEuler(e.set(t.rx || 0, t.ry || 0, t.rz || 0, 'YXZ')); const s = t.s || 1; m.setMatrixAt(i, M.compose(new THREE.Vector3(t.x, t.y || 0, t.z), q, new THREE.Vector3(s, s, s))); });
  m.castShadow = shadow; m.receiveShadow = true; m.userData.shared = true; m.computeBoundingSphere();
  return m;
}

export function dispose(root) {
  root.traverse(o => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); if (o.userData.own) [].concat(o.material).forEach(m => m.dispose()); if (o.isInstancedMesh) o.dispose(); });
  root.removeFromParent();
}
export { plain, surf, patch, track, leafMat };
