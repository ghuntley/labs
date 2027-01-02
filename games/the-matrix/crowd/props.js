// Things people carry and wear. Every prop in view is transformed on the CPU into one shared mesh,
// so all of them cost a single draw.
import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { B } from './rig.js';
import { ROW_W } from './shaders.js';

// part builder: geometry pieces with a colour (or tint weight) and roughness
function kit() {
  const parts = [];
  const add = (g, col, rough = 0.6, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z);
    const n = g.attributes.position.count, c = new Float32Array(n * 4), tint = col === null || typeof col === 'number' && col <= 2;
    const k = tint ? [col ?? 1, col ?? 1, col ?? 1] : new THREE.Color(col).toArray();
    for (let i = 0; i < n; i++) c.set([k[0], k[1], k[2], tint ? -rough - 0.001 : rough], i * 4);
    g.setAttribute('c', new THREE.BufferAttribute(c, 4)); parts.push(g); return g;
  };
  const box = (w, h, d, r = 0.01) => (r > 0 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d));
  const cyl = (a, b, h, n = 10, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
  const done = () => {
    const g = mergeGeometries(parts), P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.c.array;
    // weld identical vertices
    const map = new Map(), pos = [], nrm = [], col = [], idx = [];
    for (let i = 0; i < P.length / 3; i++) {
      const k = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], C[i * 4], C[i * 4 + 3]].map(v => Math.round(v * 2000)).join();
      let j = map.get(k);
      if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nrm.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); col.push(C[i * 4], C[i * 4 + 1], C[i * 4 + 2], C[i * 4 + 3]); }
      idx.push(j);
    }
    return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), col: new Float32Array(col), idx: new Uint16Array(idx), n: pos.length / 3 };
  };
  return { add, box, cyl, done };
}
const taper = (g, top) => { const p = g.attributes.position; g.computeBoundingBox(); const b = g.boundingBox; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) - b.min.y) / (b.max.y - b.min.y), k = 1 + (top - 1) * t; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * (1 + (top - 1) * t * 0.5)); } g.computeVertexNormals(); return g; };

const strap = (pts, w) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 8, w / 2.5, 4);

// Held props hang from the grip at the origin, +Z forward, +Y up.
// Body props are modelled in rest space around their anchor.
const BUILD = {
  briefcase() { const k = kit();
    k.add(k.box(0.09, 0.31, 0.43, 0.015), null, 0.45, 0, -0.2, 0);
    k.add(k.box(0.094, 0.012, 0.4, 0), 0.5, 0.5, 0, -0.1, 0);
    k.add(new THREE.TorusGeometry(0.05, 0.011, 5, 8, Math.PI), 0.6, 0.5, 0, -0.05, 0, 0, Math.PI / 2);
    for (const z of [-0.12, 0.12]) k.add(k.box(0.1, 0.025, 0.03, 0), '#8a7a50', 0.3, 0, -0.1, z);
    return k.done(); },
  handbag() { const k = kit();
    k.add(taper(k.box(0.13, 0.22, 0.32, 0.03), 0.8), null, 0.4, 0, -0.25, 0);
    k.add(new THREE.TorusGeometry(0.09, 0.008, 4, 10, Math.PI).scale(1, 1.5, 1), 0.7, 0.5, 0, -0.14, 0, 0, Math.PI / 2);
    k.add(k.box(0.14, 0.03, 0.04, 0), '#9a8450', 0.3, 0, -0.2, 0);
    return k.done(); },
  shopping() { const k = kit();
    const g = new THREE.SphereGeometry(0.16, 10, 8); g.scale(0.75, 1.15, 1.1);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.05) { const s = 1 - (y - 0.05) * 5; p.setX(i, p.getX(i) * Math.max(s, 0.3)); p.setZ(i, p.getZ(i) * Math.max(s, 0.5)); } }
    g.computeVertexNormals(); k.add(g, null, 0.35, 0, -0.27, 0);
    k.add(k.cyl(0.01, 0.03, 0.12, 5), null, 0.4, 0, -0.06, 0);
    return k.done(); },
  tote() { const k = kit();
    k.add(k.box(0.1, 0.34, 0.34, 0.02), null, 0.9, 0, -0.36, 0);
    k.add(new THREE.TorusGeometry(0.08, 0.01, 4, 8, Math.PI).scale(1, 2.4, 1), 0.8, 0.9, 0, -0.19, 0, 0, Math.PI / 2);
    return k.done(); },
  newspaper() { const k = kit(); k.add(k.box(0.03, 0.3, 0.2, 0.008), '#b8b4a8', 0.9, 0, -0.1, 0.02); k.add(k.box(0.032, 0.04, 0.16, 0), '#3a3a3a', 0.9, 0, -0.02, 0.02); return k.done(); },
  folder() { const k = kit(); k.add(k.box(0.025, 0.31, 0.24, 0.004), null, 0.7, 0, 0, 0); k.add(k.box(0.018, 0.29, 0.235, 0), '#c8c4b8', 0.9, 0, 0.004, 0.008); return k.done(); },
  // in the hand frame: +Y along the fingers... see mount()
  phone() { const k = kit(); k.add(k.box(0.048, 0.13, 0.022, 0.008), '#1c1e22', 0.4); k.add(k.box(0.03, 0.025, 0.024, 0), '#5a6a50', 0.3, 0, 0.03, 0); k.add(k.cyl(0.006, 0.007, 0.03, 5), '#111214', 0.5, 0.014, 0.078, 0); return k.done(); },
  cup() { const k = kit(); k.add(k.cyl(0.043, 0.032, 0.12, 10), '#c8c2b4', 0.6); k.add(k.cyl(0.041, 0.037, 0.045, 10), '#6a4a30', 0.9); k.add(k.cyl(0.046, 0.046, 0.015, 10), '#e0e0dc', 0.4, 0, 0.066, 0); return k.done(); },
  glass() { const k = kit(); k.add(k.cyl(0.036, 0.03, 0.13, 10), '#3a4a44', 0.15); k.add(k.cyl(0.033, 0.029, 0.08, 10), '#7a4a14', 0.2, 0, -0.02, 0); return k.done(); },
  umbrella() { const k = kit();
    k.add(k.cyl(0.008, 0.008, 0.95, 5), '#202020', 0.4, 0, 0.4, 0);
    k.add(k.cyl(0.016, 0.016, 0.12, 6), '#2a1c14', 0.5, 0, -0.04, 0);
    const pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(new THREE.Vector2(0.56 * Math.sin(t * 1.35) + 0.001, 0.9 - 0.3 * (1 - Math.cos(t * 1.35)) * 1.25)); }
    const g = new THREE.LatheGeometry(pts.reverse(), 16), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), s = 1 - 0.05 * Math.abs(Math.sin(a * 4)); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); }
    g.computeVertexNormals(); k.add(g, null, 0.35);
    return k.done(); },
  // worn: modelled around the anchor, scaled to the body
  backpack() { const k = kit(); // origin on the back surface, extends toward -Z
    k.add(k.box(0.3, 0.4, 0.16, 0.06), null, 0.8, 0, 0, -0.08);
    k.add(k.box(0.22, 0.16, 0.06, 0.025), 0.75, 0.8, 0, -0.09, -0.17);
    for (const s of [-1, 1]) { k.add(k.box(0.05, 0.03, 0.26, 0.01), 0.5, 0.8, s * 0.1, 0.2, 0.1); k.add(k.box(0.045, 0.26, 0.02, 0.005), 0.5, 0.8, s * 0.11, 0.07, 0.235); }
    return k.done(); },
  shoulder() { const k = kit(); // origin at the hip on the left side; the strap runs over the same shoulder
    k.add(k.box(0.08, 0.22, 0.28, 0.025), null, 0.55, 0.04, 0, 0);
    k.add(k.box(0.09, 0.11, 0.28, 0.02), 0.8, 0.55, 0.04, 0.055, 0);
    for (const z of [-1, 1]) k.add(strap([[0.03, 0.1, z * 0.1], [0.0, 0.25, z * 0.1], [-0.03, 0.42, z * 0.1], [-0.05, 0.52, z * 0.05], [-0.05, 0.54, 0]], 0.03), 0.6, 0.7);
    return k.done(); },
  cap() { const k = kit(); // origin at the centre of the skull, unit-ish head radius 0.1
    k.add(new THREE.SphereGeometry(0.105, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.92, 0.95, 1.12), null, 0.85);
    k.add(new THREE.CylinderGeometry(0.09, 0.09, 0.01, 10, 1, false, -Math.PI / 2, Math.PI).scale(0.9, 1, 1.1), 0.8, 0.85, 0, 0.005, 0.09, 0.12);
    return k.done(); },
  hat() { const k = kit();
    k.add(new THREE.CylinderGeometry(0.085, 0.1, 0.1, 12).scale(0.92, 1, 1.12), null, 0.9, 0, 0.05, 0);
    k.add(new THREE.CylinderGeometry(0.16, 0.165, 0.01, 14).scale(0.92, 1, 1.1), null, 0.9, 0, 0.005, 0);
    k.add(new THREE.CylinderGeometry(0.1, 0.102, 0.025, 12, 1, true).scale(0.92, 1, 1.12), '#151515', 0.6, 0, 0.022, 0);
    return k.done(); },
  shades() { const k = kit(); // origin between the eyes
    for (const s of [-1, 1]) { k.add(k.box(0.052, 0.036, 0.008, 0.004), '#08090a', 0.12, s * 0.033, 0, 0.03); k.add(k.box(0.005, 0.008, 0.1, 0), '#08090a', 0.3, s * 0.068, 0.008, -0.02, 0, -s * 0.12); }
    k.add(k.box(0.02, 0.006, 0.006, 0), '#08090a', 0.3, 0, 0.008, 0.03);
    return k.done(); },
};
export const PROPS = {
  briefcase: { at: 'hand', cols: ['#1a1512', '#121214', '#3a2416', '#2a1c14', '#4a3020'] },
  handbag: { at: 'hand', sex: 'f', cols: ['#151313', '#3a2418', '#5a4030', '#2a2a30', '#6a5a48'] },
  shopping: { at: 'hand', cols: ['#c8c8c0', '#b0b8b0', '#8a7a60', '#3a4a6a', '#a8a090'] },
  tote: { at: 'hand', cols: ['#a89c80', '#3a4048', '#6a5a48', '#4a5a48'] },
  newspaper: { at: 'hand', cols: ['#ffffff'] },
  folder: { at: 'grip', cols: ['#8a7448', '#2a3040', '#3a3a3a', '#5a2a24'] },
  phone: { at: 'grip', cols: ['#ffffff'] },
  cup: { at: 'grip', cols: ['#ffffff'] },
  glass: { at: 'grip', cols: ['#ffffff'] },
  umbrella: { at: 'up', cols: ['#141518', '#141518', '#1c2434', '#2a2a2c', '#3a1c1c', '#1e2e26'] },
  backpack: { at: 'back', cols: ['#22262c', '#3a3030', '#2c3a30', '#4a4034', '#1a1a1c'] },
  shoulder: { at: 'hip', cols: ['#2a1e16', '#161616', '#4a3a28', '#3a3a34'] },
  cap: { at: 'head', cols: ['#2a3040', '#5a2a24', '#3a3a3a', '#6a6048'] },
  hat: { at: 'head', cols: ['#2a2a2c', '#4a4038', '#1a1a1c'] },
  shades: { at: 'eyes', cols: ['#ffffff'] },
};

const cache = {};
const shape = id => (cache[id] ||= BUILD[id]());

export class PropLayer {
  constructor(R, tier) {
    this.R = R; this.tier = tier; this.max = tier.props ? [0, 12, 30, 80, 140][tier.detail] : 0;
    if (tier.name === 'handheld') this.max = 16;
    const m = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    m.name = 'crowd-props'; m.userData.finish = false; m.userData.character = true;
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRough; varying float vRough;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = aRough;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;');
    };
    m.customProgramCacheKey = () => 'crowd-props';
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.receiveShadow = true; this.mesh.name = 'crowd-props';
    Object.assign(this.mesh.userData, { noGI: true, noAO: true, character: true, keepGpu: true, contact: false, velocity: false });
    this.alloc(4096, 16384);
  }
  alloc(nv, ni) {
    const g = new THREE.BufferGeometry(), old = this.g;
    const mk = (n, k, name) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); if (old) a.array.set(old.attributes[name].array); g.setAttribute(name, a); return a; };
    this.P = mk(nv, 3, 'position'); this.N = mk(nv, 3, 'normal'); this.C = mk(nv, 3, 'color'); this.Rg = mk(nv, 1, 'aRough');
    this.I = new THREE.BufferAttribute(new Uint32Array(ni), 1).setUsage(THREE.DynamicDrawUsage); if (old) this.I.array.set(old.index.array); g.setIndex(this.I);
    this.nv = nv; this.ni = ni; this.g = g; this.mesh.geometry = g; old?.dispose();
  }
  begin(cr) { this.cr = cr; if (!this.mesh.parent) cr.root.add(this.mesh); this.v = 0; this.i = 0; this.count = 0; }

  // transform of a rest-space point by bone b of the current row
  pt(b, x, y, z, o) { const D = this.D, k = this.at + b * 12; o[0] = D[k] * x + D[k + 1] * y + D[k + 2] * z + D[k + 3]; o[1] = D[k + 4] * x + D[k + 5] * y + D[k + 6] * z + D[k + 7]; o[2] = D[k + 8] * x + D[k + 9] * y + D[k + 10] * z + D[k + 11]; return o; }
  dir(b, x, y, z, o) { const D = this.D, k = this.at + b * 12; o[0] = D[k] * x + D[k + 1] * y + D[k + 2] * z; o[1] = D[k + 4] * x + D[k + 5] * y + D[k + 6] * z; o[2] = D[k + 8] * x + D[k + 9] * y + D[k + 10] * z; const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return o; }

  emit(id, col, X, Y, Z, O, s = 1, sy = s, sz = s) {
    const S = shape(id);
    if (this.v + S.n > this.nv || this.i + S.idx.length > this.ni) this.alloc(this.nv * 2, this.ni * 2);
    const P = this.P.array, N = this.N.array, C = this.C.array, Rg = this.Rg.array, I = this.I.array, v0 = this.v;
    for (let i = 0; i < S.n; i++) {
      const a = i * 3, o = (v0 + i) * 3, x = S.pos[a] * s, y = S.pos[a + 1] * sy, z = S.pos[a + 2] * sz, nx = S.nrm[a], ny = S.nrm[a + 1], nz = S.nrm[a + 2];
      for (let c = 0; c < 3; c++) { P[o + c] = O[c] + X[c] * x + Y[c] * y + Z[c] * z; N[o + c] = X[c] * nx + Y[c] * ny + Z[c] * nz; }
      const r = S.col[i * 4 + 3];
      if (r < 0) { const t = S.col[i * 4]; C[o] = col[0] * t; C[o + 1] = col[1] * t; C[o + 2] = col[2] * t; Rg[v0 + i] = -r; }
      else { C[o] = S.col[i * 4]; C[o + 1] = S.col[i * 4 + 1]; C[o + 2] = S.col[i * 4 + 2]; Rg[v0 + i] = r; }
    }
    for (let i = 0; i < S.idx.length; i++) I[this.i + i] = v0 + S.idx[i];
    this.v += S.n; this.i += S.idx.length; this.count++;
  }

  add(p, row, level, fade) {
    if (row < 0 || level > 1 && p.d > this.tier.props * 0.6 || p.d > this.tier.props || this.count >= this.max || (fade > 0 && fade < 0.5)) return;
    const held = p.anim.held(), own = p.prop;
    if (!held && !own && !p.wear) return;
    this.D = this.cr.data; this.at = row * ROW_W * 4;
    const rig = p.anim.rig, meta = p.body.meta;
    if (p.wear) for (const w of p.wear) this.worn(p, w, rig, meta);
    let id = null, hand = 'R';
    if (held === 'umbrella') { id = 'umbrella'; hand = 'L'; }
    else if (held === 'phone') id = 'phone';
    else if (held === 'cup') id = p.kind === 'club' || p.kind === 'restaurant' ? 'glass' : 'cup';
    else if (held === 'folder') id = 'folder';
    if (id) this.inHand(p, id, hand, own?.id === id ? own.col : p.propCol || WHITE, rig);
    if (own && own.id !== id) {
      const at = PROPS[own.id].at;
      if (at === 'hand') {
        // the free hand takes the bag when the right one is busy
        const h = id && hand === 'R' ? 'L' : own.hand || 'R';
        if (!(id && h === hand)) this.inHand(p, own.id, h, own.col, rig, true);
      }
    }
  }
  inHand(p, id, hand, col, rig, hang) {
    const b = hand === 'L' ? B.handL : B.handR, [f, a, n] = rig.hand[hand], J = rig.J;
    const gx = J[b * 3] + f[0] * 0.085 + n[0] * 0.03, gy = J[b * 3 + 1] + f[1] * 0.085 + n[1] * 0.03, gz = J[b * 3 + 2] + f[2] * 0.085 + n[2] * 0.03;
    const O = this.pt(b, gx, gy, gz, _o), F = this.dir(b, f[0], f[1], f[2], _a), A = this.dir(b, a[0], a[1], a[2], _b), N = this.dir(b, n[0], n[1], n[2], _c);
    const at = PROPS[id].at;
    if (at === 'hand' || hang) {
      // hangs plumb, turned with the knuckles
      let zx = A[0], zz = A[2]; const l = Math.hypot(zx, zz);
      const fx = Math.sin(p.wyaw), fz = Math.cos(p.wyaw);
      if (l < 0.3) { zx = fx; zz = fz; } else { zx /= l; zz /= l; if (zx * fx + zz * fz < 0) { zx = -zx; zz = -zz; } zx = zx * 0.5 + fx * 0.5; zz = zz * 0.5 + fz * 0.5; const m = Math.hypot(zx, zz) || 1; zx /= m; zz /= m; }
      _x[0] = zz; _x[1] = 0; _x[2] = -zx; _z[0] = zx; _z[1] = 0; _z[2] = zz;
      this.emit(id, col, _x, UP, _z, O);
    } else if (at === 'up') {
      // lean the canopy back over the head
      this.pt(B.head, J[15], J[16] + 0.1, J[17], _h);
      let yx = (_h[0] - O[0]) * 0.9, yy = 1, yz = (_h[2] - O[2]) * 0.9; const l = Math.hypot(yx, yy, yz); _y[0] = yx / l; _y[1] = yy / l; _y[2] = yz / l;
      basis(_y, [Math.sin(p.wyaw), 0, Math.cos(p.wyaw)]);
      this.emit(id, col, _x, _y, _z, O);
    } else if (id === 'phone') {
      // lies in the palm, long axis from the heel of the hand toward the index finger
      for (let c = 0; c < 3; c++) _y[c] = F[c] * 0.75 + A[c] * 0.65;
      nrmz(_y); basis(_y, N);
      this.emit(id, col, _x, _y, _z, O);
    } else if (id === 'folder') {
      for (let c = 0; c < 3; c++) { _z[c] = F[c]; _y[c] = A[c]; O[c] += F[c] * 0.06; }
      cross(_y, _z, _x); nrmz(_x); cross(_z, _x, _y);
      this.emit(id, col, _x, _y, _z, O);
    } else {
      // cups stay mostly upright
      for (let c = 0; c < 3; c++) { _y[c] = A[c] * 0.5 + (c === 1 ? 0.5 : 0); O[c] += N[c] * 0.02; }
      nrmz(_y); basis(_y, F);
      this.emit(id, col, _x, _y, _z, O);
    }
  }
  worn(p, w, rig, m) {
    const at = PROPS[w.id].at, J = rig.J;
    let b, x, y, z, s = p.s, sy = s, sz = s;
    if (at === 'back') { b = B.upperChest; x = 0; y = J[10] - 0.06; z = m.chest[1] + 0.01; sz = s * Math.max(0.8, (m.chest[2] - m.chest[1]) / 0.24); }
    else if (at === 'hip') { b = B.chest; x = m.hip[0] - 0.01; z = (m.chest[1] + m.chest[2]) / 2; y = J[22] + 0.06 - 0.54; sz = s * Math.max(0.8, (m.chest[2] - m.chest[1]) / 0.2); }
    else if (at === 'head') { m = p.hd?.meta || m; b = B.head; x = 0; y = rig.eye[1] + 0.045; z = (m.skull[2] + m.skull[3]) / 2; s = p.s * Math.min(1.25, Math.max(0.9, m.skull[0] / 0.085)); sy = s; sz = p.s * Math.min(1.3, Math.max(0.9, (m.skull[3] - m.skull[2]) / 0.21)); }
    else { b = B.head; [x, y, z] = rig.eye; x = 0; }
    this.pt(b, x, y, z, _o); this.dir(b, 1, 0, 0, _x); this.dir(b, 0, 1, 0, _y); this.dir(b, 0, 0, 1, _z);
    this.emit(w.id, w.col, _x, _y, _z, _o, s * p.w, sy, sz * p.w);
  }
  end() {
    this.mesh.visible = this.i > 0; if (!this.i) return;
    for (const a of [this.P, this.N, this.C, this.Rg]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.v * a.itemSize); a.needsUpdate = true; }
    this.I.clearUpdateRanges(); this.I.addUpdateRange(0, this.i); this.I.needsUpdate = true;
    this.g.setDrawRange(0, this.i); this.cr.stats.tris += this.i / 3;
  }
  clear() { this.mesh.visible = false; }
  dispose() { this.g.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
const WHITE = [0.05, 0.05, 0.06], UP = [0, 1, 0];
const _o = [0, 0, 0], _a = [0, 0, 0], _b = [0, 0, 0], _c = [0, 0, 0], _x = [0, 0, 0], _y = [0, 0, 0], _z = [0, 0, 0], _h = [0, 0, 0];
function nrmz(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; }
function cross(a, b, o) { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; }
function basis(Y, hint) { cross(Y, hint, _x); if (Math.hypot(_x[0], _x[1], _x[2]) < 1e-3) cross(Y, [1, 0, 0], _x); nrmz(_x); cross(_x, Y, _z); }
