// The small things that make a set look lived in: decals, scattered clutter, contact shadows and shafts of lamplight.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/addons.js';
import { tex } from './assets.js';
import { surface, U } from './materials.js';
import { shade, budget } from './shade.js';
import { clusters, pick, Floor, walls, fixtures, topOf } from './scatter.js';
import { rng } from './util.js';
import { GROUND } from './layout.js';

const TAU = Math.PI * 2, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DECAL = Object.fromEntries(['oil', 'scorch', 'crack', 'grime', 'hazard', 'stencil', 'arrow', 'vent', 'drip', 'rust', 'scuff', 'frost', 'moss', 'leaves', 'puddle', 'silk'].map((n, i) => [n, i]));
let atlas;
export async function loadDressing(low) {
  const [map, n, r] = await Promise.all([tex('decals', { srgb: true, repeat: false }), low ? null : tex('decals_n', { repeat: false }), low ? null : tex('decals_r', { repeat: false })]);
  atlas = { map, n, r };
}
const cellUv = (name, u, v) => { const i = DECAL[name]; return [((i % 4) + 0.01 + u * 0.98) / 4, (Math.floor(i / 4) + 0.01 + v * 0.98) / 4]; };
const decalGeos = {};
// One flat decal, for marks left during play.
export function decalGeo(name) {
  if (!atlas) return null;
  return (decalGeos[name] ??= (() => { const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, ...cellUv(name, uv.getX(i), 1 - uv.getY(i))); return geo; })());
}
export const decalMap = () => atlas?.map;

// Brightness and strength of each decal once laid over a lit surface.
const TONE = { silk: [0.55, 0.8], frost: [0.6, 0.6], hazard: [0.6, 0.75], arrow: [0.6, 0.7], stencil: [0.7, 0.8], rust: [0.6, 0.7], puddle: [1, 0.45], moss: [0.85, 0.7], leaves: [0.9, 0.8], vent: [0.8, 1] };

// ---------- decals, merged into one draw
class Decals {
  constructor() { this.count = 0; this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  // o: centre; ax, ay: half extents along the decal's right and up; ground: optional height function
  add(name, o, ax, ay, { a = 1, ground = null, seg = 1, tint = null } = {}) {
    const [tone, alpha] = TONE[name] ?? [1, 1]; a *= alpha;
    const n = V3().crossVectors(ax, ay).normalize(), base = this.p.length / 3, col = tint ? new THREE.Color(...tint) : new THREE.Color(tone, tone, tone);
    if (ground) seg = Math.max(seg, 4); this.count++;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const u = i / seg, v = j / seg, q = o.clone().addScaledVector(ax, u * 2 - 1).addScaledVector(ay, 1 - v * 2);
      if (ground) q.y = ground(q.x, q.z) + o.y;
      this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.uv.push(...cellUv(name, u, v)); this.c.push(col.r, col.g, col.b, a);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; this.i.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
  }
  flat(name, x, z, s, rot, o = {}) { const c = Math.cos(rot) * s, d = Math.sin(rot) * s; this.add(name, V3(x, o.y ?? 0.015, z), V3(c, 0, d), V3(d, 0, -c).multiplyScalar(o.aspect ?? 1), o); }
  wall(name, w, s, dx = 0, dy = 0, o = {}) { const t = V3(w.nz, 0, -w.nx), c = V3(w.x, w.y + dy, w.z).addScaledVector(t, dx).add(V3(w.nx, 0, w.nz).multiplyScalar(o.lift ?? 0.012)); this.add(name, c, t.multiplyScalar(s), V3(0, s, 0), o); }
  build(st, glow = null) {
    if (!this.i.length || !atlas) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i);
    const m = glow ? new THREE.MeshBasicMaterial({ map: atlas.map, color: new THREE.Color(...glow), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) : new THREE.MeshStandardMaterial({ map: atlas.map, normalMap: atlas.n, roughnessMap: atlas.r, roughness: atlas.r ? 1 : 0.8, normalScale: new THREE.Vector2(1, -1), vertexColors: true, transparent: true, alphaTest: 0.01, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    // On open ground marks settle into the hollows and wear off the crests of the soil beneath.
    const soil = !glow && st.soil?.h && budget.level >= 2 ? { key: 'soil', uniforms: { tSoil: { value: st.soil.h }, soilK: { value: st.soil.scale } }, fpars: 'uniform sampler2D tSoil; uniform float soilK;',
      surf: 'float sh = texture2D(tSoil, sWp.xz * soilK).r; diffuseColor.a = clamp(diffuseColor.a * (1.55 - 1.3 * sh), 0.0, 1.0);' } : undefined;
    const mesh = st.mesh(g, glow ? m : shade(m, { hooks: soil }), 0, 0, 0); mesh.renderOrder = 1; mesh.name = 'decals'; mesh.userData.count = this.count;
  }
}

// ---------- contact shadows: soft darkening where things meet the floor
let blob;
function blobTex() {
  if (blob) return blob;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), im = g.createImageData(64, 64);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const r = Math.hypot(i - 31.5, j - 31.5) / 32, a = Math.max(0, 1 - r); im.data[(j * 64 + i) * 4 + 3] = 255 * Math.min(1, a * a * (3 - 2 * a) * 1.15); }
  g.putImageData(im, 0, 0); return (blob = new THREE.CanvasTexture(c));
}
export class Contacts {
  constructor(parent, max, strength = 0.6) {
    this.max = max; this.n = 0; this.k = strength;
    this.geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.geo.setAttribute('aK', this.alpha);
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: blobTex() } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      vertexShader: 'attribute float aK; varying vec2 vU; varying float vK; void main(){ vU = uv; vK = aK; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying float vK; void main(){ gl_FragColor = vec4(0., 0., 0., texture2D(map, vU).a * vK); }' });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.name = 'contacts';
    parent.add(this.mesh); this.M = new THREE.Matrix4();
  }
  begin() { this.n = 0; }
  add(x, y, z, rx, rz = rx, rot = 0, k = 1) {
    if (this.n >= this.max) return;
    const c = Math.cos(rot), s = Math.sin(rot);
    this.M.set(c * rx, 0, s * rz, x, 0, 1, 0, y + 0.02, -s * rx, 0, c * rz, z, 0, 0, 0, 1);
    this.mesh.setMatrixAt(this.n, this.M); this.alpha.array[this.n++] = this.k * k;
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.alpha.needsUpdate = true; }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.mesh.dispose(); }
}

// ---------- clutter shapes, each about one unit across and resting on y = 0
const shapes = {};
function paint(g, f) {
  g = g.index ? g.toNonIndexed() : g; const P = g.attributes.position, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const v = f(P.getX(i), P.getY(i), P.getZ(i)); const k = typeof v === 'number' ? [v, v, v] : v; c.set(k, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.count * 2), 2));
  return g;
}
const join = (...gs) => mergeGeometries(gs.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; }));
// a box with chamfered edges
export function bevelBox(w, h, d, b = Math.min(w, h, d) * 0.12, uvs = 1) {
  const H = [w / 2, h / 2, d / 2], P = [], N = [], UV = [], E = []; let edge = 0;
  const pt = (s, ax) => s.map((v, i) => v * (i === ax ? H[i] : H[i] - b)), nr = (s, ax) => s.map((v, i) => (i === ax ? v : 0));
  const tri = (A, B, C) => {
    const e1 = B[0].map((v, i) => v - A[0][i]), e2 = C[0].map((v, i) => v - A[0][i]);
    const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (f[0] * (A[1][0] + B[1][0] + C[1][0]) + f[1] * (A[1][1] + B[1][1] + C[1][1]) + f[2] * (A[1][2] + B[1][2] + C[1][2]) < 0) [B, C] = [C, B];
    const ax = [0, 1, 2].reduce((m, i) => (Math.abs(f[i]) > Math.abs(f[m]) ? i : m), 0), [a, c] = [[2, 1], [0, 2], [0, 1]][ax];
    for (const [p, n] of [A, B, C]) { P.push(...p); N.push(...n); UV.push(p[a] * uvs, p[c] * uvs); E.push(edge); }
  };
  const quad = (A, B, C, D) => { tri(A, B, C); tri(A, C, D); };
  const V = (s, ax) => [pt(s, ax), nr(s, ax)];
  for (let ax = 0; ax < 3; ax++) {
    const a = (ax + 1) % 3, c = (ax + 2) % 3, S = (i, j, k) => { const s = [0, 0, 0]; s[ax] = i; s[a] = j; s[c] = k; return s; };
    edge = 0; for (const i of [1, -1]) quad(V(S(i, -1, -1), ax), V(S(i, 1, -1), ax), V(S(i, 1, 1), ax), V(S(i, -1, 1), ax));
    edge = 1;
    for (const j of [1, -1]) for (const k of [1, -1]) quad(V(S(-1, j, k), a), V(S(1, j, k), a), V(S(1, j, k), c), V(S(-1, j, k), c));
  }
  for (const i of [1, -1]) for (const j of [1, -1]) for (const k of [1, -1]) tri(V([i, j, k], 0), V([i, j, k], 1), V([i, j, k], 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.userData.bevel = Uint8Array.from(E);
  return g;
}
// A rough column, such as a trunk or a spire of earth, with bark-like furrows and an even texture scale.
export function column(r0, r1, h, { seg = 20, rows = 16, tile = 3, rough = 0.08, seed = 1 } = {}) {
  const g = new THREE.CylinderGeometry(r1, r0, h, seg, rows, true), P = g.attributes.position, uv = g.attributes.uv, rep = Math.max(1, Math.round(TAU * (r0 + r1) / 2 / tile));
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), t = y / h * rows * 0.35;
    const k = 1 + rough * (Math.sin(a * 5 + t + seed) * 0.6 + Math.sin(a * 3 - t * 1.7 + seed * 2) * 0.6 + Math.sin(t * 2.3 + a * 2) * 0.5);
    P.setXYZ(i, x * k, y, z * k); uv.setXY(i, uv.getX(i) * rep, (1 - uv.getY(i)) * h / tile);
  }
  g.computeVertexNormals();
  const N = g.attributes.normal, w = seg + 1; // close the seam
  for (let j = 0; j <= rows; j++) { const a = j * w, b = a + seg, n = V3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); }
  return g;
}
// A fallen log lying along x, capped at both ends.
export function log(len) {
  const body = column(0.32, 0.28, len, { seg: 16, rows: Math.max(4, Math.round(len * 2)), tile: 1.2, rough: 0.08, seed: len }).toNonIndexed();
  const cap = (r, y, s) => new THREE.CircleGeometry(r, 16).rotateX(-s * Math.PI / 2).translate(0, y, 0).toNonIndexed();
  return mergeGeometries([body, cap(0.3, len / 2, 1), cap(0.34, -len / 2, -1)]).rotateZ(Math.PI / 2);
}
const lathe = (pts, seg = 10) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const tube = (pts, r, seg = 16, sides = 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), seg, r, sides);
function lump(seed, detail = 1, amp = 0.3, sy = 0.6) {
  const g = new THREE.IcosahedronGeometry(0.5, detail), P = g.attributes.position, v = V3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); const k = 0.5 * (1 + amp * (Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.7 + seed * 2) + 0.5 * Math.sin(v.y * 5 + v.x * 4 + seed))); P.setXYZ(i, v.x * k, v.y * k * sy + 0.5 * sy * 0.6, v.z * k); }
  g.computeVertexNormals(); return g;
}
const SHAPES = {
  pebble: () => paint(lump(1, 1), (x, y) => 0.55 + y),
  leaf: () => { const g = new THREE.PlaneGeometry(1, 0.5, 4, 2).rotateX(-Math.PI / 2), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), t = x + 0.5, w = Math.sin(Math.PI * Math.min(0.98, Math.max(0.02, t))); P.setZ(i, P.getZ(i) * w); P.setY(i, 0.03 + Math.abs(P.getZ(i)) * 0.35 + x * x * 0.3); }
    g.computeVertexNormals(); return paint(g, (x, y, z) => (Math.abs(z) < 0.01 ? 1.1 : 0.8)); },
  stick: () => join(paint(new THREE.CylinderGeometry(0.012, 0.02, 1, 5).rotateZ(Math.PI / 2).translate(0, 0.02, 0), () => 1), paint(new THREE.CylinderGeometry(0.006, 0.012, 0.4, 4).rotateZ(Math.PI / 2).rotateY(-0.6).translate(0.2, 0.02, 0.11), () => 0.9)),
  shroom: () => join(...[[0, 0, 1], [0.35, 0.15, 0.7], [-0.25, 0.3, 0.55]].flatMap(([x, z, s]) => [
    paint(lathe([[0.07, 0], [0.05, 0.3], [0.05, 0.5]], 6).scale(s, s, s).translate(x, 0, z), () => [0.8, 0.75, 0.65]),
    paint(lathe([[0.04, 0.45], [0.28, 0.46], [0.3, 0.5], [0.2, 0.62], [0.001, 0.68]], 10).scale(s, s, s).translate(x, 0, z), (a, y) => (y < 0.48 * s ? [0.5, 0.45, 0.4] : [1, 0.7, 0.5]))])),
  pod: () => paint(lump(4, 1, 0.12, 1.1).scale(0.8, 1, 0.8), (x, y) => 0.6 + y * 0.6),
  shard: () => paint(new THREE.SphereGeometry(0.5, 7, 4, 0, 2.2, 0.3, 1.3).rotateX(Math.PI).translate(0, 0.5, 0), (x, y) => 0.6 + y),
  // a store wound in silk: a tapered spindle lying on its side, banded by its wrappings
  husk: () => { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([0.01 + 0.24 * Math.pow(Math.sin(Math.PI * t), 0.8) * (1 + 0.07 * Math.sin(t * 31)), t - 0.5]); }
    return paint(lathe(pts, 10).rotateZ(Math.PI / 2).scale(1, 0.85, 1).translate(0, 0.17, 0), (x, y) => (0.55 + y * 1.2) * (0.85 + 0.15 * Math.sin(x * 31 + y * 9))); },
  can: () => join(paint(lathe([[0.001, 0], [0.3, 0], [0.32, 0.03], [0.32, 0.9], [0.28, 1], [0.001, 1]], 12), (x, y) => (y > 0.2 && y < 0.8 ? 1 : 0.6)), paint(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 8).translate(0, 1.05, 0), () => 0.4)),
  box: () => join(paint(bevelBox(1, 0.6, 0.7, 0.04).translate(0, 0.3, 0), () => 1), paint(bevelBox(1.04, 0.1, 0.74, 0.02).translate(0, 0.52, 0), () => 0.7), paint(bevelBox(0.3, 0.08, 0.76, 0.01).translate(0, 0.4, 0), () => 0.35)),
  coil: () => { const pts = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU * 3, r = 0.45 - i * 0.004; pts.push([Math.cos(a) * r, 0.04 + i * 0.002, Math.sin(a) * r]); } pts.push([0.9, 0.04, 0.3], [1.5, 0.04, 0.1]); return paint(tube(pts, 0.035, 80, 5), () => 1); },
  cable: () => paint(tube([[-2, 0.04, 0], [-1, 0.04, 0.4], [0, 0.04, -0.2], [1, 0.04, 0.3], [2, 0.04, 0]], 0.035, 30, 5), () => 1),
  pipe: () => join(paint(new THREE.CylinderGeometry(0.1, 0.1, 2, 10).rotateZ(Math.PI / 2).translate(0, 0.12, 0), () => 1), ...[-0.8, 0.8].map(x => paint(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 10).rotateZ(Math.PI / 2).translate(x, 0.14, 0), () => 0.7))),
  sheet: () => { const g = new THREE.PlaneGeometry(0.7, 1, 3, 3).rotateX(-Math.PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, 0.01 + 0.04 * Math.max(0, P.getX(i) + P.getZ(i))); g.computeVertexNormals(); return paint(g, () => 1); },
  scrap: () => { const g = new THREE.PlaneGeometry(1, 0.7, 4, 3).rotateX(-Math.PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setXYZ(i, x * (1 + 0.2 * Math.sin(z * 9)), 0.02 + x * x * 0.6 + 0.05 * Math.sin(z * 8 + x * 5), z * (1 + 0.2 * Math.cos(x * 7))); } g.computeVertexNormals(); return paint(g, () => 1); },
  bolt: () => paint(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 6).translate(0, 0.2, 0), () => 1),
  bundle: () => join(paint(lump(3, 2, 0.1, 0.7), (x, y) => 0.7 + y * 0.5), paint(new THREE.TorusGeometry(0.47, 0.03, 4, 16).scale(1, 0.72, 1).translate(0, 0.22, 0), () => 0.4)),
  vent: () => join(paint(bevelBox(1, 0.3, 1, 0.04).translate(0, 0.15, 0), () => 1), ...[-0.3, -0.1, 0.1, 0.3].map(x => paint(bevelBox(0.08, 0.06, 0.8, 0.01).translate(x, 0.32, 0), () => 0.4))),
};
const shape = n => (shapes[n] ??= SHAPES[n]());

// kind: [material, size range, colours, casts a contact shadow]
const KINDS = {
  pebble: ['stone', [0.08, 0.3], [0x55504a, 0x48443e, 0x625a4e], 1], leaf: ['soft', [0.18, 0.4], [0x7a4a20, 0x8a6a28, 0x5a3a20, 0x5a6028], 0], stick: ['stone', [0.4, 1.1], [0x3a2c20, 0x46382a], 0],
  shroom: ['flesh', [0.2, 0.45], [0x8a6a50, 0x7a4a30, 0x9a8a70], 1], pod: ['flesh', [0.1, 0.22], [0x4e3c22, 0x40341e, 0x5a4a2c], 1], shard: ['shell', [0.15, 0.4], [0x4a2616, 0x33201a, 0x54402a], 0],
  husk: ['soft', [0.3, 0.55], [0x8a8070, 0x746a5c, 0x968c78], 1],
  can: ['metal', [0.18, 0.4], [0x8a8a88, 0x8a4a30, 0x4a6070, 0x9a8040], 1], box: ['metal', [0.3, 0.6], [0x5a6058, 0x70706a, 0x6a5a48, 0x4a5058], 1], coil: ['rubber', [0.4, 0.6], [0x141414, 0x3a2814, 0x1c2430], 0],
  cable: ['rubber', [0.6, 1.1], [0x181818, 0x2a2a2a, 0x4a3020], 0], pipe: ['metal', [0.5, 0.9], [0x707070, 0x8a7058], 0], sheet: ['soft', [0.25, 0.32], [0xc8c4b8, 0xa8b0b8], 0],
  scrap: ['metal', [0.3, 0.8], [0x606060, 0x504840, 0x707478], 0], bolt: ['metal', [0.03, 0.06], [0x909090], 0], bundle: ['soft', [0.4, 0.7], [0x7a6a50, 0x5a6458, 0x6a5048], 1], vent: ['metal', [0.6, 1.4], [0x707276, 0x5c5e62], 1],
};
function clutterMat(kind) {
  const o = { vertexColors: true, look: { geo: false, depth: 0, rim: 0.1, age: 0.5 } };
  switch (kind) {
    case 'stone': return surface('grain', { ...o, roughness: 0.95, look: { ...o.look, sss: null, rim: 0, age: 0 } });
    case 'flesh': return surface('grain', { ...o, roughness: 0.7, look: { ...o.look, rim: 0, age: 0 } });
    case 'shell': return surface('grain', { ...o, roughness: 0.35, side: THREE.DoubleSide });
    case 'metal': return surface('brushed', { ...o, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide });
    case 'rubber': return surface('grain', { ...o, roughness: 0.6, look: { ...o.look, sss: null } });
    default: return surface('grain', { ...o, roughness: 0.85, side: THREE.DoubleSide, look: { ...o.look, rim: 0, sss: [1, 0.8, 0.6, 0.3], through: 0.3 } });
  }
}
class Clutter {
  constructor(st, R, contacts) { this.st = st; this.R = R; this.by = {}; this.contacts = contacts; }
  add(kind, x, y, z, s = 1, { rot = this.R() * TAU, tilt = 0, flat = 1, c = null } = {}) {
    const [, [a, b], cols, shadow] = KINDS[kind], k = (a + (b - a) * this.R()) * s;
    (this.by[kind] ??= []).push({ x, y, z, k, rot, tilt, flat, c: c ?? cols[Math.floor(this.R() * cols.length)] });
    if (shadow) this.contacts?.add(x, y, z, k * 0.9, k * 0.9, 0, 0.8);
  }
  build() {
    const mats = {}, M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    for (const [kind, list] of Object.entries(this.by)) {
      const mk = KINDS[kind][0], mat = (mats[mk] ??= this.st.keep(clutterMat(mk)));
      const im = new THREE.InstancedMesh(shape(kind), mat, list.length);
      list.forEach((o, i) => { M.compose(V3(o.x, o.y, o.z), q.setFromEuler(e.set(o.tilt, o.rot, o.tilt * 0.5, 'YXZ')), V3(o.k, o.k * o.flat, o.k)); im.setMatrixAt(i, M); im.setColorAt(i, c.set(o.c).multiplyScalar(0.8 + this.R() * 0.4)); });
      im.receiveShadow = true; im.castShadow = ['box', 'can', 'bundle', 'vent'].includes(kind) && this.st.q.shadow >= 2048; im.computeBoundingSphere(); im.name = 'clutter';
      this.st.root.add(im);
    }
  }
}

// ---------- shafts of light under lamps
function beams(st, list, color, k = 1) {
  if (!list.length) return;
  const g = new THREE.CylinderGeometry(0.35, 1, 1, 20, 1, true).translate(0, -0.5, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { col: { value: new THREE.Color(...color).multiplyScalar(0.022 * k * (st.q.post ? 1 : 0.6)) }, time: U.time, noise: { value: st.S.noise } },
    vertexShader: `varying vec3 vN, vV, vW; varying float vH; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vH = -position.y;
      vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 col; uniform float time; uniform sampler2D noise; varying vec3 vN, vV, vW; varying float vH;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); f *= f * f; float h = clamp(vH, 0., 1.);
        float d = texture2D(noise, vW.xz * 0.35 + vec2(vW.y * 0.3 + time * 0.03, time * 0.02)).r;
        float near = smoothstep(0.5, 3., length(cameraPosition - vW));
        gl_FragColor = vec4(col * f * pow(1. - h, 1.6) * smoothstep(0., 0.08, h) * (0.4 + 1.2 * d) * near, 1.); }` });
  const im = new THREE.InstancedMesh(st.keep(g), st.keep(m), list.length), M = new THREE.Matrix4();
  list.forEach((b, i) => im.setMatrixAt(i, M.makeScale(b.rx, b.h, b.rz).setPosition(b.x, b.y, b.z)));
  im.computeBoundingSphere(); im.renderOrder = 3; im.name = 'beams'; st.root.add(im);
}

// ---------- recipes
const OUT = {
  forest: { decals: { leaves: 5, moss: 3, puddle: 1, grime: 1 }, bits: { leaf: 5, stick: 2, pebble: 2, shroom: 1.2 } },
  plantation: { decals: { puddle: 3, grime: 3, crack: 1, leaves: 1 }, bits: { pebble: 3, pod: 3, stick: 2, shard: 1 } },
  ants: { decals: { crack: 4, grime: 3, puddle: 1 }, bits: { pebble: 5, shard: 2, pod: 2, stick: 1 } },
  fortress: { decals: { grime: 3, scorch: 2, crack: 2 }, bits: { shard: 5, pebble: 2 } },
  battle: { decals: { scorch: 5, crack: 2, grime: 3, puddle: 1 }, bits: { shard: 5, stick: 3, pebble: 2 } },
  crash: { decals: { scorch: 4, puddle: 3, oil: 1, leaves: 2 }, bits: { scrap: 3, leaf: 2, stick: 2, pebble: 2, bolt: 1 } },
  city: { decals: { leaves: 4, silk: 1.2, moss: 2, grime: 1 }, bits: { leaf: 3, husk: 2, pebble: 2, pod: 1.5, stick: 1 } },
};
const ROOMS = {
  '': { age: 0.55, decals: { grime: 3, scuff: 4, oil: 1.5, rust: 0.5 }, wall: { drip: 3, grime: 2, stencil: 1.5, vent: 1.5, rust: 0.7 }, bits: { box: 2, can: 2, sheet: 1 }, n: 4 },
  brin: { age: 0.12, decals: { scuff: 1 }, wall: { vent: 2, stencil: 1 }, bits: { box: 2, can: 1 }, n: 5, run: 1, tint: [0xd0d4dc, 0x9aa4b0, 0x5a7088] },
  pod: { age: 0.25, decals: { scuff: 2, grime: 1 }, wall: { vent: 2, stencil: 1 }, bits: { can: 1, box: 1 }, n: 2 },
  cold: { age: 0.45, decals: { frost: 1, grime: 1, scuff: 2 }, wall: { frost: 2, drip: 2, stencil: 1, vent: 1 }, bits: { can: 2, box: 1 }, n: 4 },
  cabin: { age: 0.4, decals: { scuff: 2, grime: 1 }, wall: { vent: 1, stencil: 1 }, bits: { bundle: 2, box: 1 }, n: 3 },
  dim: { age: 0.7, decals: { grime: 3, oil: 2, scuff: 2 }, wall: { drip: 3, rust: 2, vent: 1, grime: 2 }, bits: { box: 2, can: 2, coil: 2, pipe: 1 }, n: 5 },
  bay: { age: 0.65, decals: { oil: 4, scuff: 4, grime: 3, scorch: 1 }, wall: { drip: 3, stencil: 3, vent: 2, grime: 2, rust: 1 }, bits: { box: 4, can: 3, coil: 2, pipe: 2, bundle: 1, cable: 1 }, n: 16 },
  station: { age: 0.9, decals: { grime: 4, rust: 3, crack: 2, puddle: 2 }, wall: { drip: 4, rust: 4, crack: 2, grime: 2 }, bits: { scrap: 3, box: 1, cable: 2, pipe: 1, bolt: 2 }, n: 8 },
  quarters: { age: 0.35, decals: { scuff: 2, grime: 1 }, wall: { vent: 2, stencil: 1, drip: 0.5 }, bits: { bundle: 1, box: 1, can: 1 }, n: 3 },
  shanty: { age: 0.9, decals: { grime: 5, rust: 2, oil: 2, scorch: 1.5, scuff: 2 }, wall: { drip: 4, rust: 3, grime: 3, stencil: 1 }, bits: { bundle: 4, box: 3, can: 3, sheet: 2, scrap: 1, coil: 1 }, n: 22 },
  wreck: { age: 1, decals: { scorch: 3, grime: 4, rust: 3, oil: 2, crack: 2 }, wall: { drip: 3, rust: 4, scorch: 2, crack: 2, grime: 2 }, bits: { scrap: 5, cable: 3, pipe: 2, box: 1, bolt: 2, can: 1 }, n: 12 },
  shrine: { age: 0.85, decals: { grime: 3, scuff: 2, scorch: 1 }, wall: { drip: 2, rust: 2, grime: 3 }, bits: { bundle: 2, can: 2, sheet: 2, box: 1 }, n: 6 },
};
export const roomAge = (look, part) => Math.min(1, (ROOMS[look] ?? ROOMS['']).age + (look === 'brin' || look === 'pod' ? 0 : (part - 2) * 0.05));

const groupsOf = (p, f) => p.geo.groups.filter((g, i) => f(p.mats[i]));

function indoors(st, R, D, Cl) {
  const L = st.L, rec = ROOMS[L.look] ?? ROOMS[''], p = st.P[L.room], k = st.roomK ?? 1, age = roomAge(L.look, st.ch.part);
  const pos = p.geo.attributes.position.array, idx = p.geo.index.array, play = GROUND.has(st.b.mode);
  const solid = groupsOf(p, m => !/glow|glass|screen/.test(m));
  const faces = solid.filter(g => /hull|plate|paint/.test(p.mats[g.materialIndex])).flatMap(g => walls(pos, idx, g.start, g.count, k, 0.7 * k));
  const lamps = groupsOf(p, m => m === 'glow').flatMap(g => fixtures(pos, idx, g.start, g.count, k, 0.3 * k));
  const glow = st.pal.glow[0], dens = Math.max(0.4, st.q.density), tint = () => (rec.tint ? rec.tint[Math.floor(R() * rec.tint.length)] : null);
  const wallDecals = (list, n, place) => {
    for (let i = 0; i < n && list.length; i++) {
      const w = place(list[Math.floor(R() * list.length)]); if (w.nx * -w.x + w.nz * -(w.z - (w.cz ?? 0)) < 0) continue; // faces away from the room
      const name = pick(R, rec.wall), s = Math.min(w.w, w.h, (name === 'stencil' || name === 'vent' ? 0.9 : 1.6) * k) * (0.6 + R() * 0.4) / 2 * (name === 'drip' ? 1.2 : 1);
      const sz = Math.min(s, w.w / 2, w.h / 2), dx = (R() * 2 - 1) * (w.w / 2 - sz);
      const dy = name === 'drip' ? w.h / 2 - sz : Math.max(-w.h / 2 + sz, Math.min(w.h / 2 - sz, 1.6 * k - w.y + (R() - 0.5)));
      D.wall(name, w, sz, dx, dy, { a: name === 'stencil' || name === 'vent' ? 0.9 : 0.5 + age * 0.5, lift: 0.01 * k });
    }
  };
  const shafts = [];
  // rings of light around a whole room cast no single shaft
  const shaft = (f, dz = 0, flip = 1) => { if (f.y < 2.2 * k || f.h > 0.3 * k || (f.w > 4 * k && f.d > 4 * k)) return; const h = Math.min(f.y, 5 * k); shafts.push({ x: f.x * flip, y: f.y, z: f.z * flip + dz, h, rx: f.w / 2 + h * 0.3, rz: f.d / 2 + h * 0.3 }); };
  if (L.room === 'set_corridor') {
    const mods = st.mods ?? [];
    mods.forEach(([z, flip], i) => {
      const near = Math.abs(z) < 60 || play;
      if (!near) return;
      for (let j = 0; j < Math.round(5 * dens * (0.5 + age)); j++) D.flat(pick(R, rec.decals), (R() * 2 - 1) * 1.8 * k, z + (R() * 2 - 1) * 6 * k, (0.5 + R() * 0.9) * k, R() * TAU, { a: 0.45 + age * 0.4 });
      if (i % 2 === 0) D.flat('arrow', 0, z, 0.7 * k, 0, { a: 0.6 });
      wallDecals(faces, Math.round(4 * dens * (0.5 + age)), w => ({ ...w, x: w.x * flip, z: w.z * flip + z, nx: w.nx * flip, nz: w.nz * flip, cz: z }));
      for (let j = 0; j < Math.round((rec.run ?? rec.n * 0.5) * dens); j++) {
        const kind = pick(R, rec.bits), s = R() < 0.5 ? -1 : 1, low = ['scrap', 'bolt', 'cable', 'sheet'].includes(kind);
        Cl.add(kind, s * (low ? 0.6 + R() * 1.4 : 2.05) * k, 0, z + (R() * 2 - 1) * 5.5 * k, k * (low ? 0.8 : 0.7), { c: tint(), rot: kind === 'pipe' || kind === 'cable' ? Math.PI / 2 + (R() - 0.5) * 0.4 : R() * TAU });
      }
      for (const f of lamps) if (R() < 0.5) shaft(f, z, flip);
    });
  } else {
    const bb = p.geo.boundingBox, F = new Floor(bb.min.x * k, bb.min.z * k, bb.max.x * k, bb.max.z * k, 0.25 * k);
    for (const g of solid) F.fill(pos, idx, g.start, g.count, k);
    const S = st.stage, area = (bb.max.x - bb.min.x) * (bb.max.z - bb.min.z);
    const round = L.room === 'set_brin', inside = (x, z) => !round || Math.hypot(x, z) < 8.6 * k;
    const any = () => { const x = (bb.min.x + R() * (bb.max.x - bb.min.x)) * k, z = (bb.min.z + R() * (bb.max.z - bb.min.z)) * k; return inside(x, z) && F.free(x, z, 0.3 * k) ? { x, z } : null; };
    for (const c of clusters(R, Math.round(Math.min(60, area / 5) * (0.4 + age) * dens), [1, 2], 0.8 * k, any)) D.flat(pick(R, rec.decals), c.x, c.z, (0.5 + R() * 0.8) * c.s * k * (area > 300 ? 1.5 : 1), c.r, { a: 0.4 + age * 0.45 });
    if (L.room === 'set_hall') {
      for (const s of [-1, 1]) for (let z = -8; z <= 8; z += 2.4) D.flat('hazard', s * 7.4 * k, z * k, 1.2 * k, Math.PI / 2, { a: 0.75 });
      for (const x of [-6, 6]) { D.flat('hazard', x * k, -10.6 * k, 1.3 * k, 0, { a: 0.8 }); D.flat('arrow', x * k, -8.5 * k, 1 * k, 0, { a: 0.7 }); }
      D.flat('stencil', 4 * k, 6 * k, 1.6 * k, 0, { a: 0.6 });
    } else if (L.room !== 'set_brin' && L.room !== 'set_cabin') D.flat('hazard', 0, (bb.max.z - 0.9) * k, 1 * k, 0, { a: 0.7 });
    wallDecals(faces.filter(w => w.y < 5 * k), Math.round(Math.min(30, 6 + area / 12) * (0.4 + age) * dens), w => w);
    // things left along the walls, clear of where people stand and walk
    const rim = c => (round ? Math.hypot(c.x, c.z) > 6.4 * k : Math.min(c.x - bb.min.x * k, bb.max.x * k - c.x, c.z - bb.min.z * k, bb.max.z * k - c.z) < (area > 300 ? 4 : 1.6) * k);
    // a narrow cabin keeps its stores between the seats, out of the aisle
    const room = S.line ? 0.2 * k : 0.3 * k;
    const spots = F.edges(room, 0.9 * k).filter(c => inside(c.x, c.z) && rim(c) && (S.line ? Math.abs(c.x) > 1.3 * k && c.z > -2.4 * k : Math.hypot(c.x - S.x, c.z - S.z) > S.r + 1.3 && (play || c.z < S.z + 1)));
    const n = Math.max(1, Math.round(rec.n * dens));
    for (let i = 0; i < n && spots.length; i++) {
      const c = spots[Math.floor(R() * spots.length)], kind = pick(R, rec.bits), big = S.line ? 0.7 : area > 300 ? 1.4 : 1;
      if (!F.free(c.x, c.z, room)) continue;
      const inPlay = play && st.out(c.x, c.z) < 0.5;
      if (inPlay && !['scrap', 'bolt', 'cable', 'sheet'].includes(kind)) { Cl.add('scrap', c.x, 0, c.z, k); continue; }
      Cl.add(kind, c.x, 0, c.z, k * big, { c: tint() });
      if (R() < 0.6 && !S.line) Cl.add(R() < 0.5 ? 'can' : kind, c.x + (R() - 0.5) * 0.8 * k * big, 0, c.z + (R() - 0.5) * 0.8 * k * big, k * big * 0.8, { c: tint() });
      F.block(c.x, c.z, 0.6 * k);
    }
    if (play && age > 0.8) for (let i = 0; i < 30 * dens; i++) { const c = any(); if (c) Cl.add(pick(R, { scrap: 2, bolt: 3, sheet: 1 }), c.x, 0, c.z, k); }
    lamps.forEach((f, i) => { if (lamps.length < 8 || i % 2 === 0 || f.w > 5) shaft(f); });
  }
  if (st.q.density >= 0.4) beams(st, shafts, glow, L.room === 'set_hall' ? 1.3 : 1);
}

function outdoors(st, R, D, Cl) {
  const L = st.L, env = L.env; let rec = OUT[env];
  if (L.look === 'ruins') rec = { decals: { crack: 3, grime: 3, leaves: 3, silk: 1 }, bits: { stick: 3, husk: 3, leaf: 2, shard: 1 } };
  if (L.look === 'landing') rec = { decals: { leaves: 1, grime: 2, moss: 1 }, bits: { pebble: 3, leaf: 1, stick: 1 } };
  const macro = L.look === 'macro' ? 1.8 : 1, dens = st.q.density, lane = L.shape === 'lane';
  const at = outer => () => { const [x, z] = spotIn(st, R, outer); return { x, z }; };
  const clearOf = (x, z, r) => !(st.clearing && Math.hypot(x, z) < r);
  const g = (x, z) => st.ground(x, z);
  const burnt = st.moodName === 'fire';
  for (const c of clusters(R, Math.round((lane ? 70 : 46) * Math.max(0.4, dens)), [1, 3], 1.5, at(6))) {
    const name = burnt && R() < 0.4 ? 'scorch' : pick(R, rec.decals), s = (0.7 + R() * 1.1) * c.s * macro;
    D.flat(name, c.x, c.z, s, c.r, { a: 0.85, ground: st.out(c.x, c.z) > -s ? g : null, y: 0.02 });
  }
  for (const e of st.emitters) D.flat('scorch', e.x, e.z, 2.2 * e.s, R() * TAU, { ground: g, y: 0.03 });
  for (const o of L.obstacles) { D.flat(env === 'battle' || env === 'ants' ? 'crack' : 'grime', o.x, o.z, o.r * 2, R() * TAU, { a: 0.7, y: 0.02 }); }
  const kinds = Object.keys(rec.bits);
  for (const kind of kinds) {
    const n = Math.round(rec.bits[kind] * (lane ? 9 : 7) * dens);
    for (const c of clusters(R, n, [2, 6], 1.2 * macro, at(10))) {
      if (!clearOf(c.x, c.z, kind === 'leaf' || kind === 'pebble' ? 1.5 : 3)) continue;
      Cl.add(kind, c.x, g(c.x, c.z) - 0.01, c.z, c.s * macro * (st.out(c.x, c.z) > 2 ? 1.5 : 1), { rot: c.r, tilt: (c.v - 0.5) * 0.2 });
    }
  }
  // growth gathers at the foot of obstacles
  for (const o of L.obstacles) for (let i = 0; i < 8 * dens; i++) { const a = R() * TAU, d = o.r * (1 + R() * 0.6); Cl.add(pick(R, rec.bits), o.x + Math.cos(a) * d, 0, o.z + Math.sin(a) * d, 1.2 * macro); }
}
function spotIn(st, R, outer) {
  const L = st.L;
  if (L.shape === 'lane') return [(R() * 2 - 1) * (L.w + outer), L.z0 + 5 - R() * (L.len + 20)];
  const a = R() * TAU, r = Math.sqrt(R()) * ((L.r ?? 15) + outer); return [Math.cos(a) * r, Math.sin(a) * r];
}

function others(st, R, D, Cl) {
  const L = st.L, env = L.env, dens = st.q.density, r = L.r ?? 10;
  const ring = (a, b) => () => { const t = R() * TAU, d = a + R() * (b - a); return { x: Math.cos(t) * d, z: Math.sin(t) * d }; };
  const lay = (table, n, a, b, s0, s1, o = {}) => { for (const c of clusters(R, Math.round(n * Math.max(0.4, dens)), [1, 2], 1, ring(a, b))) D.flat(pick(R, table), c.x, c.z, (s0 + R() * (s1 - s0)) * c.s, c.r, { a: 0.7, y: 0.015, ...o }); };
  const bits = (table, n, a, b, s = 1) => { for (const c of clusters(R, Math.round(n * dens), [2, 5], 0.8, ring(a, b))) if (!(st.clearing && c.z > 1 && Math.abs(c.x) < 4)) Cl.add(pick(R, table), c.x, 0, c.z, c.s * s, { rot: c.r }); };
  if (env === 'cave') {
    lay({ grime: 3, crack: 2, moss: 1 }, 22, 0, r + 3, 0.8, 1.6); lay({ puddle: 1 }, 4, r * 0.5, r + 2, 0.6, 1); lay({ silk: 1 }, 8, r * 0.6, r + 3, 0.8, 1.4);
    bits({ pebble: 5, husk: 1.5, shroom: 1.5, pod: 1 }, 14, r * 0.75, r + 3, 1.2); bits({ pebble: 3, stick: 1 }, 8, 2, r, 0.8);
    beams(st, [0, 1, 2].map(i => ({ x: Math.cos(i * 2.1) * r * 0.5, y: 9, z: Math.sin(i * 2.1) * r * 0.5 - 2, h: 9, rx: 2.6, rz: 2.6 })), st.pal.glow[1], 1.2);
  } else if (env === 'temple') {
    lay({ silk: 4, grime: 2, leaves: L.look === 'chamber' ? 0 : 2, moss: 1 }, 18, 0, r + 2, 0.8, 1.6, { a: 0.5 });
    bits(L.look === 'chamber' ? { husk: 3, pod: 2 } : { husk: 2, leaf: 3, pod: 1 }, 10, r * 0.7, r + 2);
    if (L.look !== 'chamber') for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; D.flat('silk', Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 0.9, -a, { a: 0.35, aspect: 0.5 }); }
    beams(st, [{ x: 0, y: 14, z: -4, h: 14, rx: 3.5, rz: 3.5 }], st.pal.glow[1], 1);
  } else if (env === 'voyager') {
    lay({ silk: 2, grime: 1 }, 12, 0, r + 3, 0.8, 1.6, { a: 0.4 }); bits({ husk: 2, pod: 2, bundle: 1 }, 8, r * 0.8, r + 3);
    beams(st, [{ x: 0, y: 6, z: 0, h: 6, rx: 3, rz: 3 }], [0.5, 0.75, 1], 2.5);
  } else if (env === 'hull') {
    const k = L.human ? 1 : 1.8;
    lay({ scorch: 2, grime: 3, scuff: 4, oil: 1, crack: 1 }, 34, 0, r + 6, 0.8, 1.8, { a: 0.55 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; D.flat(i % 2 ? 'hazard' : 'arrow', Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 1.4, -a - Math.PI / 2, { a: 0.7 }); }
    for (const o of L.obstacles) { D.flat('grime', o.x, o.z, o.r * 2.2, R() * TAU, { a: 0.8 }); D.flat('stencil', o.x + o.r * 1.8, o.z, 0.8, 0, { a: 0.6 }); }
    bits({ vent: 4, pipe: 2, box: 2, can: 1 }, 22, r + 1, r + 22, 1.6 * k); bits({ bolt: 3, scrap: 1 }, 10, 3, r, 1.5 * k);
    for (const c of clusters(R, Math.round(8 * dens), [1, 1], 0, ring(r + 1, r + 10))) Cl.add('cable', c.x, 0, c.z, 2.5 * k, { rot: c.r });
  } else if (env === 'canopy') {
    const z0 = L.shape === 'lane' ? 10 : 14, z1 = L.shape === 'lane' ? L.z1 - 10 : -14;
    // the branch repeats every 118 units; marks and growth follow its real surface
    const p = st.P.bough, g = groupsOf(p, m => m === 'bark')[0], surf = (p.top ??= topOf(p.geo.attributes.position.array, p.geo.index.array, g.start, g.count, -2.5, -60, 2.5, 60, 0.2, -2.3));
    const top = (x, z) => { let y = -2.3; for (let o = z0; o > z1 - 100; o -= 118) if (Math.abs(z - o) < 60) y = Math.max(y, surf(x, z - o)); return y; };
    for (let z = z0; z > z1; z -= 2.2 / Math.max(0.4, dens)) {
      const s = R() < 0.5 ? -1 : 1;
      D.flat(pick(R, { moss: 4, leaves: 2, grime: 1.5 }), s * (0.3 + R() * 1.1), z + R(), 0.45 + R() * 0.4, R() * TAU, { a: 0.75, ground: top, seg: 6, y: 0.06 });
      if (R() < 0.7) { const px = -s * (1.5 + R() * 0.4); Cl.add(pick(R, { shroom: 2, leaf: 2, husk: 1 }), px, top(px, z) - 0.06, z, 1.2); }
    }
  } else if (env === 'web') {
    const len = L.shape === 'lane' ? L.len + 40 : 60, w = (L.w ?? 4);
    for (let i = 0; i < len / 3 * Math.max(0.4, dens); i++) { const x = (R() * 2 - 1) * w, z = st.cz + (R() - 0.5) * len; D.flat(pick(R, { silk: 4, grime: 1, scorch: st.b.p.fx === 'alarm' ? 2 : 0 }), x, z, 0.8 + R(), R() * TAU, { a: 0.5, y: 0.03, ground: px => -0.3 * (px / (w + 1)) ** 2 }); }
    for (let i = 0; i < len / 5 * dens; i++) { const x = (R() < 0.5 ? -1 : 1) * (w + 0.2); Cl.add(pick(R, { husk: 2, pod: 1 }), x, -0.3, st.cz + (R() - 0.5) * len, 1.6); }
  } else if (env === 'edge') {
    lay({ grime: 2, silk: 2, scuff: 1 }, 10, 0.5, 3, 0.4, 0.7, { a: 0.45 }); for (let i = 0; i < 7; i++) { const a = Math.PI * (1.05 + 0.9 * (i + R() * 0.6) / 7), d = 3.3 + R() * 0.35; Cl.add(i % 3 ? 'husk' : 'pod', Math.cos(a) * d, 0, Math.sin(a) * d, 0.9, { rot: -a - Math.PI / 2 + (R() - 0.5) }); }
  }
}

// Footprint of each prop that stands on the ground.
const FOOT = { rocks0: 1, rocks1: 1, rocks2: 1, stump0: 0.8, log0: 1, crate0: 1.1, drum0: 1.2, cabinet0: 1.1, console: 1, cryopod: 1, cover0: 1.1, cover1: 1.1, cover2: 1.1, wartree: 0.45, tree0: 0.16, tree1: 0.16, tree2: 0.16, deadtree: 0.2, pillar: 1.6, table: 1, shuttle: 0.9, sensor: 1.2, transmitter: 0.8, embryos: 1, hullbit: 1.1, shanty: 0.9, wreck: 1 };

export function dressSet(st) {
  const R = rng(st.L.seed ^ 0x51ed27), env = st.L.env;
  if (st.q.every) return;
  if (env === 'mind') { memories(st, R); return; }
  const D = new Decals(), C = st.keep(new Contacts(st.root, 900, st.q.shadow ? 0.5 : 0.65)), Cl = new Clutter(st, R, C);
  const M = new THREE.Matrix4(), p = V3(), q = new THREE.Quaternion(), s = V3();
  const foot = (name, m) => {
    name = name.replace('_lo', '');
    const f = FOOT[name]; if (!f) return; m.decompose(p, q, s); if (Math.abs(p.y - st.ground(p.x, p.z)) > 1.5 || Math.hypot(p.x, p.z - st.cz) > st.ext + 30) return;
    const bb = (st.P[name] ?? st.P[name + '_lo']).geo.boundingBox, e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    const cx = (bb.min.x + bb.max.x) / 2 * s.x, cz = (bb.min.z + bb.max.z) / 2 * s.z, tree = /tree/.test(name);
    const c = Math.cos(e.y), sn = Math.sin(e.y);
    C.add(p.x + (tree ? 0 : cx * c + cz * sn), st.ground(p.x, p.z), p.z + (tree ? 0 : cz * c - cx * sn), (bb.max.x - bb.min.x) / 2 * s.x * f * 1.35, (bb.max.z - bb.min.z) / 2 * s.z * f * 1.35, e.y);
  };
  for (const [key, ms] of Object.entries(st.batch)) for (const m of ms) foot(key.split('|')[0], m);
  for (const o of st.root.children) if (o.isMesh && !o.isInstancedMesh && FOOT[o.name]) { o.updateMatrix(); foot(o.name, M.copy(o.matrix)); }
  if (st.L.room) indoors(st, R, D, Cl); else if (OUT[env]) outdoors(st, R, D, Cl); else others(st, R, D, Cl);
  C.end(); D.build(st); Cl.build();
}

// Cast-off memories: traces of silk on the floor of the mind and fragments of the old station adrift around it.
function memories(st, R) {
  const D = new Decals(), r = st.L.r ?? 16;
  for (let i = 0; i < 26 * Math.max(0.4, st.q.density); i++) {
    const a = R() * TAU, d = 3 + Math.sqrt(R()) * (r + 6);
    D.flat(pick(R, { silk: 3, crack: 2, frost: 1 }), Math.cos(a) * d, Math.sin(a) * d, 1.5 + R() * 2.5, R() * TAU, { a: 0.5, y: 0.02 });
  }
  D.build(st, [0.15, 0.5, 1.4]);
  drift(st, 60, r + 10, r + 40, { c: V3(0, 8, 0), s: 2.5, tint: [0x40608a, 0x2a3a58, 0x6a88b0] });
}

// Drifting fragments around spacecraft, or whatever the air carries past a craft in flight.
export function drift(st, n, r0, r1, { c = V3(), len = 0, s = 1, kinds = { scrap: 4, pebble: 3, pipe: 1, box: 1 }, tint = null } = {}) {
  if (st.q.every) return;
  const R = rng(st.L.seed ^ 0x2f6b), Cl = new Clutter(st, R, null);
  for (let i = 0; i < n * st.q.density; i++) {
    const a = R() * TAU, d = r0 + R() * (r1 - r0), kind = pick(R, kinds);
    Cl.add(kind, c.x + Math.cos(a) * d, c.y + (len ? Math.sin(a) * d * 0.6 : (R() - 0.5) * d * 0.6), len ? c.z - R() * len : c.z + Math.sin(a) * d, s * (0.5 + R() * R() * 3), { tilt: R() * TAU, c: tint ? tint[i % tint.length] : null });
  }
  Cl.build();
}

// Large marks and scattered debris on the land beneath a flight path. `ground` is its height.
export function overflight(st, env, ground, len, width = 60) {
  if (st.q.every) return;
  const R = rng(st.L.seed ^ 0x7a11), D = new Decals(), Cl = new Clutter(st, R, null), dens = Math.max(0.4, st.q.density);
  const rec = { grey: { decals: { crack: 4, grime: 3 }, bits: { pebble: 1 }, tint: [0x4a4a4a, 0x3a3a3a] }, hull: { decals: { scorch: 2, grime: 3, scuff: 3, oil: 1 }, bits: { vent: 4, pipe: 2, box: 2 } } }[env] ?? OUT[env] ?? OUT.forest;
  const at = () => ({ x: (R() * 2 - 1) * width, z: 60 - R() * (len + 300) });
  for (const c of clusters(R, Math.round(len / 9 * dens), [1, 3], 10, at)) D.flat(pick(R, rec.decals), c.x, c.z, (4 + R() * 6) * c.s, c.r, { a: 0.8, ground, y: 0.25 });
  for (const e of st.emitters) D.flat('scorch', e.x, e.z, 2.2 * e.s, R() * TAU, { ground, y: 0.3 });
  if (env === 'hull') for (let z = 0; z > -len - 200; z -= 120) { D.flat('arrow', 0, z, 9, 0, { a: 0.6, ground, y: 0.3 }); D.flat('stencil', 24, z - 50, 10, 0, { a: 0.6, ground, y: 0.3 }); }
  const bits = Object.fromEntries(Object.entries(rec.bits).filter(([k]) => k !== 'shard'));
  for (const c of clusters(R, Math.round(len / 12 * dens), [2, 5], 9, at)) Cl.add(pick(R, bits), c.x, ground(c.x, c.z) - 0.1, c.z, c.s * (env === 'hull' ? 3 : 7), { rot: c.r, c: rec.tint ? rec.tint[c.c % rec.tint.length] : null });
  D.build(st); Cl.build();
}
