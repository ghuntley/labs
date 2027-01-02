// Procedural geometry for the flights: chamfered blocks and the clutter that
// gathers on rooftops, walls and along a dead highway.
import * as THREE from './three.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// The 44 triangles of a chamfered cube. Each corner has one vertex on each of its
// three faces; `emit(corner, face, normal)` returns an index. Normals follow the
// faces, so the chamfers shade as rounded edges.
function chamfer(emit, tri) {
  const id = [];
  for (let c = 0; c < 8; c++) {
    const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    id.push([0, 1, 2].map(f => { const n = [0, 0, 0]; n[f] = s[f]; return emit(s, f, n); }));
  }
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let f = 0; f < 3; f++) for (const side of [0, 1]) {
    const u = (f + 1) % 3, v = (f + 2) % 3, at = (i, j) => id[(side << f) | (i << u) | (j << v)][f];
    if (side) quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1)); else quad(at(0, 0), at(0, 1), at(1, 1), at(1, 0));
  }
  for (let e = 0; e < 3; e++) for (const i of [0, 1]) for (const j of [0, 1]) {
    const f = (e + 1) % 3, g = (e + 2) % 3, c0 = (i << f) | (j << g), c1 = c0 | (1 << e);
    const [a, b, c, d] = [id[c0][f], id[c0][g], id[c1][g], id[c1][f]];
    if (i === j) quad(a, b, c, d); else quad(a, d, c, b);
  }
  for (let c = 0; c < 8; c++) { const odd = ((c & 1) + ((c >> 1) & 1) + ((c >> 2) & 1)) & 1; if (odd) tri(id[c][0], id[c][1], id[c][2]); else tri(id[c][0], id[c][2], id[c][1]); }
}

// A unit block standing on y = 0 whose chamfer keeps its width in metres however
// the instance is scaled. `aIn` marks the axes along which a vertex is drawn in.
export function bevelBlock() {
  const pos = [], nrm = [], ins = [], idx = [];
  chamfer((s, f, n) => { pos.push(s[0] / 2, s[1] / 2 + 0.5, s[2] / 2); nrm.push(...n); ins.push(f === 0 ? 0 : 1, f === 1 ? 0 : 1, f === 2 ? 0 : 1); return pos.length / 3 - 1; }, (a, b, c) => idx.push(a, b, c));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aIn', new THREE.Float32BufferAttribute(ins, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx); return g;
}

// Collects parts into one geometry. `aM` holds the material of each part and how
// exposed the vertex is to wear.
export class Kit {
  constructor() { this.p = []; this.n = []; this.m = []; this.t = []; this.i = []; this.mat = 0; this.M = new THREE.Matrix4(); this.stack = []; }
  use(mat) { this.mat = mat; return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.M);
    this.M = this.M.clone().multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(s, s, s)));
    return this;
  }
  end() { this.M = this.stack.pop(); return this; }
  vert(p, n, wear = 0, s = 0, t = 0) {
    const q = p.clone().applyMatrix4(this.M), r = n.clone().transformDirection(this.M);
    this.p.push(q.x, q.y, q.z); this.n.push(r.x, r.y, r.z); this.m.push(this.mat, wear); this.t.push(s, t); return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); return this; }
  // box of full size w, h, d with its base centred at x, y, z
  box(w, h, d, x = 0, y = 0, z = 0, b = 0.04) {
    b = Math.min(b, Math.min(w, h, d) * 0.3); const half = [w / 2, h / 2, d / 2];
    if (b <= 0.004) {
      for (let f = 0; f < 3; f++) for (const s of [-1, 1]) {
        const u = (f + 1) % 3, v = (f + 2) % 3, n = [0, 0, 0]; n[f] = s;
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const c = [0, 0, 0]; c[f] = s; c[u] = i; c[v] = j; return this.vert(V(x + c[0] * half[0], y + half[1] + c[1] * half[1], z + c[2] * half[2]), V(...n), 0.5); });
        if (s > 0) this.tri(q[0], q[1], q[2]).tri(q[0], q[2], q[3]); else this.tri(q[0], q[2], q[1]).tri(q[0], q[3], q[2]);
      }
      return this;
    }
    chamfer((s, f, n) => { const c = [0, 1, 2].map(k => s[k] * (half[k] - (k === f ? 0 : b))); return this.vert(V(x + c[0], y + half[1] + c[1], z + c[2]), V(...n), 1); }, (a, c, e) => this.tri(a, c, e));
    return this;
  }
  // surface of revolution about y through (r, y) points, bottom to top
  lathe(prof, seg = 10, x = 0, y = 0, z = 0, wear = 0.3) {
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l, base = this.p.length / 3;
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = V(c * nr, ny, s * nr);
        this.vert(V(x + c * r0, y + y0, z + s * r0), n, wear); this.vert(V(x + c * r1, y + y1, z + s * r1), n, wear);
        if (i < seg) { const q = base + i * 2; this.tri(q, q + 1, q + 2).tri(q + 1, q + 3, q + 2); }
      }
    }
    return this;
  }
  cyl(r, h, x = 0, y = 0, z = 0, seg = 10, r2 = r) { const b = Math.min(0.03, r * 0.2, h * 0.2); return this.lathe([[r, 0], [r2 + (r - r2) * b / h, h - b], [r2 - b, h], [0, h]], seg, x, y, z); }
  // tapered rod from a to b
  rod(a, b, r0, r1 = r0, seg = 6) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(); if (L < 1e-4) return this;
    this.stack.push(this.M);
    this.M = this.M.clone().multiply(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)));
    this.lathe([[r0, 0], [r1, L]], seg); return this.end();
  }
  // a flat card seen from both sides, or from the front alone
  card(a, b, c, d, both = true) {
    const P = [a, b, c, d].map(q => V(...q)), n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize(), T = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const s of both ? [1, -1] : [1]) { const q = P.map((p, i) => this.vert(p, n.clone().multiplyScalar(s), 0.2, ...T[i])); if (s > 0) this.tri(q[0], q[1], q[2]).tri(q[0], q[2], q[3]); else this.tri(q[0], q[2], q[1]).tri(q[0], q[3], q[2]); }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 2)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    g.setIndex(this.i); return g;
  }
}

// Materials understood by the clutter shader.
export const MAT = { concrete: 0, metal: 1, wood: 2, paint: 3, dark: 4, board: 5, leaf: 6, cloth: 7, glow: 8, rust: 9 };

// ---------------------------------------------------------------- city
export function cityKit(r) {
  const K = {}, make = (name, f) => { const k = new Kit(); f(k); K[name] = k.build(); };
  make('tank', k => {
    k.use(MAT.dark);
    for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]) k.box(0.25, 3.2, 0.25, x, 0, z);
    for (const s of [-1.6, 1.6]) { k.rod([-1.6, 0.3, s], [1.6, 3, s], 0.06, 0.06, 4); k.rod([s, 0.3, 1.6], [s, 3, -1.6], 0.06, 0.06, 4); }
    k.box(4.6, 0.25, 4.6, 0, 3.1, 0);
    k.use(MAT.wood).lathe([[2.3, 3.35], [2.15, 7.2]], 12);
    k.use(MAT.dark); for (const y of [4, 5.3, 6.6]) k.lathe([[2.33 - (y - 3.35) * 0.04, y], [2.32 - (y - 3.35) * 0.04, y + 0.12]], 12);
    k.use(MAT.metal).lathe([[2.4, 7.15], [2.4, 7.3], [0.2, 8.7], [0.12, 9.3], [0, 9.4]], 12);
    k.use(MAT.dark).box(0.06, 7.4, 0.06, 2.45, 0, -0.25, 0).box(0.06, 7.4, 0.06, 2.45, 0, 0.25, 0);
    for (let y = 0.5; y < 7.2; y += 0.6) k.box(0.04, 0.04, 0.5, 2.45, y, 0, 0);
  });
  make('plant', k => {
    k.use(MAT.concrete).box(5, 0.3, 3, 0, 0, 0);
    k.use(MAT.paint).box(4.4, 2, 2.4, 0, 0.3, 0, 0.06);
    k.use(MAT.dark); for (let i = 0; i < 6; i++) k.box(3.6, 0.08, 0.12, 0, 0.6 + i * 0.26, 1.22, 0);
    for (const x of [-1.1, 1.1]) { k.use(MAT.metal).lathe([[0.9, 2.3], [0.9, 2.6], [0.8, 2.65], [0.78, 2.4]], 12, x); k.use(MAT.dark).lathe([[0.8, 2.42], [0, 2.42]], 12, x); }
    k.use(MAT.metal).box(2.6, 0.9, 1.1, 3.4, 0.5, 0, 0.05).box(1.1, 1.4, 1.1, 4.3, 0, 0, 0.05);
    k.use(MAT.dark).rod([-2.2, 1.2, 0.5], [-3.4, 1.2, 0.5], 0.12).rod([-3.4, 1.3, 0.5], [-3.4, 0, 0.5], 0.12);
  });
  make('vents', k => {
    k.use(MAT.concrete).box(3.4, 0.4, 1.6, 0, 0, 0);
    for (let i = 0; i < 3; i++) { const x = -1.1 + i * 1.1, h = 1.6 + r() * 2.2; k.use(MAT.metal).lathe([[0.32, 0.4], [0.32, h], [0.55, h + 0.05], [0.55, h + 0.15], [0, h + 0.5]], 8, x); k.use(MAT.dark).lathe([[0.35, h * 0.6], [0.35, h * 0.6 + 0.1]], 8, x); }
  });
  make('mast', k => {
    k.use(MAT.concrete).box(1.6, 0.5, 1.6, 0, 0, 0);
    k.use(MAT.dark); const H = 14, w = y => 0.7 - 0.55 * y / H, c = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (const [x, z] of c) k.rod([x * w(0), 0.4, z * w(0)], [x * w(H), H, z * w(H)], 0.07, 0.05, 4);
    for (let y = 0.5, i = 0; y < H - 1; y += 2, i++) for (let j = 0; j < 4; j++) { const [a, b] = c[j], [e, f] = c[(j + 1) % 4]; k.rod([a * w(y), y, b * w(y)], [e * w(y + 2), y + 2, f * w(y + 2)], 0.035, 0.035, 3); }
    k.rod([0, H, 0], [0, H + 5, 0], 0.08, 0.03, 4);
    k.use(MAT.paint); for (let i = 0; i < 3; i++) k.at(0, 10.5, 0, i * 2.1).box(0.35, 1.8, 0.15, 0, 0, 0.55, 0.03).end();
    k.at(0.5, 7, 0, 0, 0, -1.4).lathe([[0, 0], [0.5, 0.1], [0.8, 0.35], [0.78, 0.38], [0.48, 0.15], [0, 0.06]], 10).end();
  });
  make('dish', k => {
    k.use(MAT.concrete).box(1.4, 0.4, 1.4, 0, 0, 0); k.use(MAT.dark).cyl(0.15, 1.6, 0, 0.4, 0, 6);
    k.at(0, 2, 0, 0, 0.8).use(MAT.paint).lathe([[0, 0], [0.9, 0.15], [1.7, 0.6], [1.68, 0.66], [0.88, 0.23], [0, 0.08]], 14);
    k.use(MAT.dark).rod([0, 0, 0], [0, 1.4, 0], 0.04, 0.04, 4).box(0.2, 0.25, 0.2, 0, 1.3, 0).end();
  });
  // a billboard on legs, its face toward +z
  make('board', k => {
    k.use(MAT.dark);
    for (const x of [-4, 0, 4]) { k.box(0.3, 9, 0.3, x, 0, -0.4); k.rod([x, 0, -3], [x, 6, -0.5], 0.1, 0.1, 4); }
    k.box(12.4, 0.15, 1.2, 0, 3.6, 0.4, 0.03);
    k.use(MAT.metal).box(12.4, 8.4, 0.4, 0, 4, -0.2, 0.06);
    k.use(MAT.board).card([-6, 4.2, 0.02], [6, 4.2, 0.02], [6, 12.2, 0.02], [-6, 12.2, 0.02], false);
    for (const x of [-4, 0, 4]) { k.use(MAT.dark).rod([x, 12.4, 0], [x, 13, 1.6], 0.05, 0.05, 4); k.use(MAT.glow).box(0.7, 0.2, 0.35, x, 12.85, 1.6, 0.03); }
  });
  make('hut', k => {
    k.use(MAT.concrete).box(3.6, 3, 4.4, 0, 0, 0, 0.06).box(4.1, 0.3, 4.9, 0, 3, 0, 0.05);
    k.use(MAT.paint).box(1.1, 2.2, 0.1, 0.4, 0, 2.2, 0.02); k.use(MAT.glow).box(0.4, 0.15, 0.2, 0.4, 2.45, 2.3, 0.02);
    k.use(MAT.metal).cyl(0.4, 1.2, -0.8, 3.3, -1, 8);
  });
  // wall fittings: the wall is the plane z = 0 and they stand out toward +z
  make('ac', k => {
    k.use(MAT.paint).box(1.3, 0.8, 0.8, 0, 0, 0.4, 0.04);
    k.use(MAT.dark); for (let i = 0; i < 4; i++) k.box(1.05, 0.06, 0.05, 0, 0.14 + i * 0.16, 0.81, 0);
    k.box(0.06, 0.06, 0.9, -0.5, -0.06, 0.45, 0).box(0.06, 0.06, 0.9, 0.5, -0.06, 0.45, 0);
  });
  const balcony = k => {
    k.use(MAT.concrete).box(4, 0.22, 1.6, 0, 0, 0.8, 0.04);
    k.use(MAT.dark).box(4, 0.07, 0.07, 0, 1.2, 1.55, 0);
    for (const s of [-1.96, 1.96]) k.box(0.07, 0.07, 1.6, s, 1.2, 0.8, 0);
    for (let i = 0; i <= 8; i++) k.box(0.05, 1, 0.05, -1.96 + i * 0.49, 0.22, 1.55, 0);
  };
  make('balcony', balcony);
  make('awning', k => { balcony(k); k.use(MAT.cloth).at(0, 3, 0, 0, 0.35).box(4, 0.05, 1.9, 0, 0, 0.95, 0).end(); k.box(4, 0.35, 0.04, 0, 2.02, 1.8, 0); });
  make('escape', k => { // one storey of fire escape, 3.25 m
    k.use(MAT.dark).box(5, 0.08, 1.4, 0, 0, 0.7, 0).box(5, 0.06, 0.06, 0, 1, 1.38, 0).box(5, 0.04, 0.04, 0, 0.5, 1.38, 0);
    for (let i = 0; i <= 6; i++) k.box(0.05, 1, 0.05, -2.48 + i * 0.826, 0, 1.38, 0);
    for (const s of [-2.48, 2.48]) k.box(0.06, 0.06, 1.4, s, 1, 0.7, 0);
    for (const z of [0.3, 1]) k.rod([-1.8, 0, z], [1.6, 3.25, z], 0.04, 0.04, 4);
    for (let i = 1; i < 9; i++) k.box(0.3, 0.04, 0.7, -1.8 + i * 0.378, i * 0.361, 0.65, 0);
  });
  make('pipe', k => { // ten metres of riser
    k.use(MAT.rust).lathe([[0.35, 0], [0.35, 10]], 8, 0, 0, 0.6).lathe([[0.18, 0], [0.18, 10]], 6, 0.8, 0, 0.4);
    k.use(MAT.dark); for (const y of [1, 6]) k.lathe([[0.42, y], [0.42, y + 0.2]], 8, 0, 0, 0.6).box(1.8, 0.15, 0.7, 0.3, y, 0.3, 0);
  });
  make('fin', k => { k.use(MAT.concrete).box(0.5, 10, 2.2, 0, 0, 1.1, 0.06); k.use(MAT.metal).box(0.6, 0.3, 2.3, 0, 9.7, 1.1, 0.04); });
  return K;
}

// ---------------------------------------------------------------- waste
export function wasteKit(r) {
  const K = {}, make = (name, f) => { const k = new Kit(); f(k); K[name] = k.build(); };
  const tree = k => {
    k.use(MAT.wood);
    const grow = (a, d, L, w, depth) => {
      const b = a.clone().addScaledVector(d, L); k.rod(a.toArray(), b.toArray(), w, w * 0.68, depth > 1 ? 6 : 4);
      if (!depth) return;
      for (let i = 0, n = depth > 1 ? 3 : 2; i < n; i++) {
        const nd = d.clone().add(V(r.range(-0.9, 0.9), r.range(-0.2, 0.5), r.range(-0.9, 0.9))).normalize();
        grow(b, nd, L * r.range(0.55, 0.8), w * 0.62, depth - 1);
      }
    };
    grow(V(0, -0.5, 0), V(r.range(-0.2, 0.2), 1, r.range(-0.2, 0.2)).normalize(), 3.2, 0.4, 3);
  };
  make('tree', tree); make('tree2', tree);
  make('scrub', k => {
    k.use(MAT.leaf);
    for (let i = 0; i < 22; i++) {
      const a = r() * 6.28, t = r.range(0.3, 1.3), L = r.range(0.6, 1.5), w = r.range(0.05, 0.11), c = Math.cos(a), s = Math.sin(a), b = r() * 0.4;
      const tip = [c * (b + Math.sin(t) * L), Math.cos(t) * L * 0.8, s * (b + Math.sin(t) * L)], o = [-s * w, 0, c * w];
      k.card([c * b - o[0], -0.1, s * b - o[2]], [c * b + o[0], -0.1, s * b + o[2]], [tip[0] + o[0] * 0.2, tip[1], tip[2] + o[2] * 0.2], [tip[0] - o[0] * 0.2, tip[1], tip[2] - o[2] * 0.2]);
    }
  });
  make('pole', k => {
    k.use(MAT.wood).lathe([[0.28, -0.5], [0.16, 10], [0, 10.05]], 7).box(3.4, 0.22, 0.22, 0, 8.6, 0, 0.03).box(2.4, 0.2, 0.2, 0, 7.6, 0, 0.03);
    k.use(MAT.dark).rod([0, 7.9, 0], [1, 8.6, 0], 0.04, 0.04, 3).rod([0, 7.9, 0], [-1, 8.6, 0], 0.04, 0.04, 3);
    k.use(MAT.paint); for (const x of [-1.5, -0.6, 0.6, 1.5]) k.lathe([[0.1, 8.82], [0.07, 9.1], [0, 9.12]], 5, x);
    k.use(MAT.metal).cyl(0.4, 1.1, 0.6, 5.8, 0, 8);
  });
  make('wreck', k => {
    k.use(MAT.rust).box(2, 0.7, 4.6, 0, 0.25, 0, 0.15).box(1.7, 0.12, 2, 0, 1.5, -0.3, 0.05);
    for (const x of [-0.8, 0.8]) for (const z of [-1.25, 0.65]) k.rod([x, 0.9, z * 1.2], [x * 0.95, 1.52, z], 0.06, 0.06, 4);
    k.at(0, 0.95, 1.1, 0, -0.5).box(1.7, 0.06, 1.2, 0, 0, 0.6, 0.02).end();
    k.use(MAT.dark); for (const [x, z] of [[-1, 1.4], [1, 1.4], [-1, -1.4]]) k.at(x, 0.38, z, 0, 0, Math.PI / 2).lathe([[0, -0.14], [0.38, -0.14], [0.4, 0], [0.38, 0.14], [0, 0.14]], 9).end();
  });
  make('drums', k => {
    for (let i = 0; i < 5; i++) {
      const x = r.range(-1.6, 1.6), z = r.range(-1.6, 1.6), lie = i > 2;
      k.use(i % 2 ? MAT.rust : MAT.paint).at(x, lie ? 0.4 : -0.1, z, r() * 6, lie ? Math.PI / 2 : r.range(-0.15, 0.15));
      k.lathe([[0, 0], [0.45, 0], [0.45, 0.6], [0.49, 0.65], [0.45, 0.7], [0.45, 1.3], [0, 1.3]], 9).end();
    }
  });
  make('wall', k => { // what stands of a building
    k.use(MAT.concrete);
    let x = -9;
    while (x < 9) {
      const w = r.range(1.5, 3.5), h = r.range(2, 9) * (1 - Math.abs(x) / 14);
      if (r() < 0.3 && h > 4) { k.box(w, 1.2, 0.6, x + w / 2, -0.5, 0, 0.05); k.box(w, h - 3.5, 0.6, x + w / 2, 3, 0, 0.05); k.box(0.5, 2.4, 0.6, x + 0.25, 0.7, 0, 0.04); }
      else k.box(w, h + 0.5, 0.6, x + w / 2, -0.5, 0, 0.05);
      if (r() < 0.5) { k.use(MAT.rust).rod([x + w / 2, h - 0.2, 0], [x + w / 2 + r.range(-0.5, 0.5), h + r.range(0.6, 1.6), r.range(-0.4, 0.4)], 0.04, 0.03, 3); k.use(MAT.concrete); }
      x += w;
    }
    for (let i = 0; i < 4; i++) k.box(0.6, r.range(1.5, 6), 2.5, -9, -0.5, 1.5 + i * 2.5, 0.05);
    k.at(2, 1.2, 4, 0.4, 0.25, 0.1).box(7, 0.4, 5, 0, 0, 0, 0.05).end();
    for (let i = 0; i < 12; i++) { const s = r.range(0.4, 1.4); k.at(r.range(-9, 9), -0.2, r.range(-3, 6), r() * 6, r() * 0.6, r() * 0.6).box(s * 1.3, s * 0.7, s, 0, 0, 0, 0.06).end(); }
  });
  make('sign', k => {
    k.use(MAT.dark).box(0.3, 8, 0.3, -3.5, -0.5, -0.3).box(0.3, 8, 0.3, 3.5, -0.5, -0.3);
    k.at(0, 5, 0, 0, 0, 0.06).use(MAT.rust).box(10.4, 6.4, 0.3, 0, 0, -0.15, 0.05);
    k.use(MAT.board).card([-5, 0.2, 0.02], [5, 0.2, 0.02], [5, 6.2, 0.02], [-5, 6.2, 0.02], false).end();
  });
  make('pylon', k => {
    k.use(MAT.rust); const H = 30, w = y => 4 - 3.2 * Math.min(1, y / 22), c = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (const [x, z] of c) k.rod([x * 4, -1, z * 4], [x * 0.8, 22, z * 0.8], 0.18, 0.12, 4).rod([x * 0.8, 22, z * 0.8], [x * 0.3, H, z * 0.3], 0.12, 0.08, 4);
    for (let y = 0; y < 26; y += 4.4) for (let j = 0; j < 4; j++) { const [a, b] = c[j], [e, f] = c[(j + 1) % 4]; k.rod([a * w(y), y, b * w(y)], [e * w(y + 4.4), y + 4.4, f * w(y + 4.4)], 0.08, 0.08, 3); }
    for (const y of [20, 25]) { k.box(14, 0.4, 0.5, 0, y, 0, 0); k.rod([-7, y, 0], [0, y + 2.5, 0], 0.08, 0.08, 3).rod([7, y, 0], [0, y + 2.5, 0], 0.08, 0.08, 3); }
  });
  make('barrier', k => {
    k.use(MAT.concrete);
    for (let i = 0; i < 4; i++) k.at(r.range(-0.3, 0.3), -0.1, i * 4.2, r.range(-0.15, 0.15)).box(0.9, 0.4, 4, 0, 0, 0, 0.05).box(0.4, 0.8, 4, 0, 0.4, 0, 0.05).end();
  });
  return K;
}

// A weathered boulder with smooth normals, so that relief can be carved round it.
export function boulder(detail, seed) {
  const src = new THREE.IcosahedronGeometry(1, detail), pa = src.attributes.position, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < pa.count; i++) {
    const key = `${pa.getX(i).toFixed(3)},${pa.getY(i).toFixed(3)},${pa.getZ(i).toFixed(3)}`;
    if (!map.has(key)) { map.set(key, pos.length / 3); pos.push(pa.getX(i), pa.getY(i), pa.getZ(i)); }
    idx.push(map.get(key));
  }
  src.dispose();
  const v = V(), cuts = [0, 1, 2, 3, 4].map(i => V(Math.sin(seed * 3 + i * 2.4), Math.cos(i * 1.7 + seed) * 0.8 + 0.3, Math.cos(seed + i * 2.4)).normalize());
  for (let i = 0; i < pos.length; i += 3) {
    v.fromArray(pos, i);
    let s = 1 + 0.2 * Math.sin(v.x * 3.1 + v.y * 2.3 + seed) + 0.12 * Math.sin(v.z * 5.3 + v.x * 4.1) + 0.05 * Math.sin(v.y * 11 + v.z * 9);
    v.multiplyScalar(s);
    for (const c of cuts) { const d = v.dot(c) - 0.78; if (d > 0) v.addScaledVector(c, -d * 0.85); } // fracture faces
    pos[i] = v.x; pos[i + 1] = v.y * 0.72; pos[i + 2] = v.z;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
}

// Instances of one geometry, gathered and then built.
export class Scatter {
  constructor() { this.sets = new Map(); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); }
  add(name, x, y, z, ry = 0, s = 1, rx = 0, rz = 0, sy = s) {
    const key = name + ':' + Math.floor(z / 300); // in stretches, so that those behind are skipped
    if (!this.sets.has(key)) this.sets.set(key, { name, a: [] });
    this.M.compose(V(x, y, z), this.Q.setFromEuler(this.E.set(rx, ry, rz, 'YXZ')), V(s, sy, s));
    this.sets.get(key).a.push(...this.M.elements);
  }
  build(kit, mat, into) {
    const used = new Set(), out = [];
    for (const { name, a } of this.sets.values()) {
      const im = new THREE.InstancedMesh(kit[name], mat, a.length / 16); im.instanceMatrix.array.set(a); im.computeBoundingSphere(); into.add(im); used.add(name); out.push(im);
    }
    for (const [name, g] of Object.entries(kit)) if (!used.has(name)) g.dispose();
    return out;
  }
}
