// Architecture assembled at load time: bevelled blocks, columns, stairs and decals,
// merged into one mesh per surface. Each face knows how far its exposed edges lie,
// which drives silhouette parallax and edge wear.
import * as THREE from './three.js';
import { material, reliefOf } from './materials.js';
import { rng, fbm, ridge } from '../util.js';

// metres per texture repeat
export const SCALE = { floor: 2, planks: 2, wood: 1.2, darkwood: 1.2, plaster: 2.5, oldplaster: 2.5, clay: 2.5, bamboo: 2, roof: 2.5, thatch: 2.5, cobble: 2.5, mossy: 2.5, stone: 2.2,
  blocks: 3.5, temple: 3, tiles: 3, slabs: 3, marble: 3, terra: 2, carved: 2, bronze: 1.5, coins: 1.2, rock: 4, cragrock: 6, cliff: 5, metal: 2, rust: 2, linen: 0.6, velvet: 0.6, leather: 0.8,
  bark: 2, palmbark: 2, weave: 1.5, coral: 3, sand: 3, mud: 3, soil: 3, leaves: 3, grass: 3, ash: 3 };
export const DECAL = { crack: 0, moss: 1, drip: 2, scorch: 3, mud: 4, maze: 5, glyph: 6, tri: 7, chalk: 8, leaves: 9, web: 10, rune: 11, sun: 12, band: 13, steps: 14, mold: 15 };
const FAR = 50;
const col = c => (c?.isColor ? c : new THREE.Color(c ?? 0xffffff));

export class Builder {
  constructor(seed = 1) { this.b = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.r = rng(seed); this.solids = []; this.vary = 0.08; }
  bucket(mat) {
    if (!this.b.has(mat)) this.b.set(mat, { P: [], N: [], T: [], C: [], E: [], I: [], n: 0 });
    return this.b.get(mat);
  }
  // Run fn inside a local frame.
  at(x, y, z, ry, fn, s = 1) {
    this.stack.push(this.M);
    this.M = this.M.clone().multiply(new THREE.Matrix4().makeRotationY(ry || 0).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z));
    fn(this); this.M = this.stack.pop(); return this;
  }
  with(m, fn) { this.stack.push(this.M); this.M = this.M.clone().multiply(m); fn(this); this.M = this.stack.pop(); return this; }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.M); }

  // A quad from origin o spanning u and v (vectors). `open` lists which edges are exposed: [u0, u1, v0, v1].
  face(mat, o, u, v, c = 0xffffff, { open = [1, 1, 1, 1], ao = [1, 1], uv, scale } = {}) {
    const B = this.bucket(mat), k = scale || SCALE[mat] || 1, C = col(c);
    const O = new THREE.Vector3(...o), Uu = new THREE.Vector3(...u), Vv = new THREE.Vector3(...v);
    const lu = Uu.length(), lv = Vv.length();
    const n = new THREE.Vector3().crossVectors(Uu, Vv).normalize();
    const nm = new THREE.Matrix3().getNormalMatrix(this.M), wn = n.clone().applyMatrix3(nm).normalize();
    const ws = this.M.getMaxScaleOnAxis();
    const du = Uu.clone().normalize(), dv = Vv.clone().normalize();
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const [a, b] of corners) {
      const p = O.clone().addScaledVector(Uu, a).addScaledVector(Vv, b), w = p.clone().applyMatrix4(this.M);
      B.P.push(w.x, w.y, w.z); B.N.push(wn.x, wn.y, wn.z);
      if (uv) B.T.push(uv[0] + (uv[2] - uv[0]) * a, uv[1] + (uv[3] - uv[1]) * b);
      else B.T.push(p.dot(du) / k, p.dot(dv) / k);
      B.C.push(C.r, C.g, C.b, ao[b]);
      B.E.push(open[0] ? a * lu * ws : FAR, open[1] ? (1 - a) * lu * ws : FAR, open[2] ? b * lv * ws : FAR, open[3] ? (1 - b) * lv * ws : FAR);
    }
    const i = B.n; B.I.push(i, i + 1, i + 2, i, i + 2, i + 3); B.n += 4;
    return this;
  }
  tri(mat, a, b, c, color, ao = 1) {
    const B = this.bucket(mat), k = SCALE[mat] || 1, C = col(color);
    const A = new THREE.Vector3(...a), n = new THREE.Vector3().crossVectors(new THREE.Vector3(...b).sub(A), new THREE.Vector3(...c).sub(A)).normalize();
    const wn = n.clone().transformDirection(this.M), ax = Math.abs(n.x) > Math.abs(n.y) && Math.abs(n.x) > Math.abs(n.z) ? [2, 1] : Math.abs(n.y) > Math.abs(n.z) ? [0, 2] : [0, 1];
    for (const p of [a, b, c]) {
      const w = this.world(...p); B.P.push(w.x, w.y, w.z); B.N.push(wn.x, wn.y, wn.z); B.T.push(p[ax[0]] / k, p[ax[1]] / k); B.C.push(C.r, C.g, C.b, ao); B.E.push(0.01, 0.01, 0.01, 0.01);
    }
    B.I.push(B.n, B.n + 1, B.n + 2); B.n += 3;
  }

  // Box centred on x, z with its base at y. bev chamfers every edge.
  box(mat, x, y, z, w, h, d, c, o = {}) {
    const C = col(c).clone().multiplyScalar(1 + (this.r() - 0.5) * 2 * (o.vary ?? this.vary));
    if (o.ry || o.rx || o.rz) {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')).setPosition(x, y, z);
      return this.with(m, () => this.box(mat, 0, 0, 0, w, h, d, C, { ...o, rx: 0, ry: 0, rz: 0, vary: 0 }));
    }
    // deep relief carves its own edges, so those blocks stay square for the shader to cut
    const b = reliefOf(mat) > 0.02 && o.open !== 0 ? 0 : Math.min(o.bev ?? 0.015, w / 3, h / 3, d / 3);
    const x0 = x - w / 2 + b, x1 = x + w / 2 - b, y0 = y + b, y1 = y + h - b, z0 = z - d / 2 + b, z1 = z + d / 2 - b, W = x1 - x0, H = y1 - y0, D = z1 - z0;
    const ao = o.ao || [o.ground === false ? 1 : 0.72, 1];
    const lo = o.ground === false ? 1 : 0, open = o.open === 0 ? [0, 0, 0, 0] : [1, 1, lo, 1];
    const F = (p, u, v, op = open, a = ao) => this.face(mat, p, u, v, C, { open: op, ao: a, scale: o.scale });
    F([x0, y0, z1 + b], [W, 0, 0], [0, H, 0]);
    F([x1, y0, z0 - b], [-W, 0, 0], [0, H, 0]);
    F([x1 + b, y0, z1], [0, 0, -D], [0, H, 0]);
    F([x0 - b, y0, z0], [0, 0, D], [0, H, 0]);
    F([x0, y1 + b, z1], [W, 0, 0], [0, 0, -D], o.open === 0 ? open : [1, 1, 1, 1], [1, 1]);
    if (o.bottom) F([x0, y0 - b, z0], [W, 0, 0], [0, 0, D], [1, 1, 1, 1], [0.6, 0.6]);
    if (b > 0) {
      const E = [0.005, 0.005, 0.005, 0.005], q = (p, u, v) => { this.face(mat, p, u, v, C, { open: [0, 0, 0, 0], ao: [1, 1], scale: o.scale }); const B = this.bucket(mat); for (let i = 0; i < 4; i++) B.E.splice(B.E.length - 16 + i * 4, 4, ...E); };
      // vertical chamfers
      q([x1, y0, z1 + b], [b, 0, -b], [0, H, 0]); q([x1 + b, y0, z0], [-b, 0, -b], [0, H, 0]); q([x0, y0, z0 - b], [-b, 0, b], [0, H, 0]); q([x0 - b, y0, z1], [b, 0, b], [0, H, 0]);
      for (const [yy, s] of o.bottom ? [[y1, 1], [y0, -1]] : [[y1, 1]]) {
        const e = (p, u, v) => (s > 0 ? q(p, u, v) : q([p[0] + u[0], p[1], p[2] + u[2]], [-u[0], 0, -u[2]], v));
        e([x0, yy, z1 + b], [W, 0, 0], [0, s * b, -b]); e([x1, yy, z0 - b], [-W, 0, 0], [0, s * b, b]);
        e([x1 + b, yy, z1], [0, 0, -D], [-b, s * b, 0]); e([x0 - b, yy, z0], [0, 0, D], [b, s * b, 0]);
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
          const cx = sx > 0 ? x1 : x0, cz = sz > 0 ? z1 : z0, A = [cx + sx * b, yy, cz], Bq = [cx, yy, cz + sz * b], T = [cx, yy + s * b, cz];
          if (sx * sz * s > 0) this.tri(mat, Bq, A, T, C); else this.tri(mat, A, Bq, T, C);
        }
      }
    }
    if (o.solid !== false && h > 0.4 && !o.nosolid) this.solid(x, z, w, d, y + h);
    return this;
  }
  solid(x, z, w, d, top = 9) {
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => this.world(x + i * w / 2, 0, z + j * d / 2));
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    this.solids.push({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), top });
  }
  // A flat floor with no exposed edges.
  floor(mat, x, y, z, w, d, c, o = {}) { return this.face(mat, [x - w / 2, y, z + d / 2], [w, 0, 0], [0, 0, -d], c, { open: [0, 0, 0, 0], ...o }); }

  // Surface of revolution. prof: [[r, y], ...] from bottom to top.
  lathe(mat, x, y, z, prof, c, { seg = 16, ao = 1, flute = 0, a0 = 0, a1 = Math.PI * 2 } = {}) {
    const B = this.bucket(mat), k = SCALE[mat] || 1, C = col(c), nm = new THREE.Matrix3().getNormalMatrix(this.M);
    let L = 0; const R = Math.max(...prof.map(p => p[0]));
    const start = B.n;
    for (let j = 0; j < prof.length; j++) {
      if (j) L += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
      const p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(prof.length - 1, j + 1)];
      const tr = p1[0] - p0[0], ty = p1[1] - p0[1], tl = Math.hypot(tr, ty) || 1;
      for (let i = 0; i <= seg; i++) {
        const a = a0 + (a1 - a0) * i / seg, s = Math.sin(a), co = Math.cos(a), r = prof[j][0] * (flute && i % 2 ? 1 - flute : 1);
        const w = this.world(x + s * r, y + prof[j][1], z + co * r), n = new THREE.Vector3(s * ty / tl, -tr / tl, co * ty / tl).applyMatrix3(nm).normalize();
        B.P.push(w.x, w.y, w.z); B.N.push(n.x, n.y, n.z); B.T.push(a * R / k, L / k);
        B.C.push(C.r, C.g, C.b, ao * (0.75 + 0.25 * Math.min(1, prof[j][1] / 1.5))); B.E.push(FAR, FAR, FAR, FAR);
      }
    }
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const q = start + j * (seg + 1) + i; B.I.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1); }
    B.n += prof.length * (seg + 1);
    return this;
  }
  cyl(mat, x, y, z, r, h, c, o = {}) {
    const r2 = o.r2 ?? r, b = Math.min(o.bev ?? 0.03, r2 / 3, h / 3);
    if (o.solid !== false && h > 0.4) this.solid(x, z, r * 1.7, r * 1.7, y + h);
    return this.lathe(mat, x, y, z, [[r, 0], [r, 0.001], [r2, h - b], [r2, h - b + 0.0005], [r2 - b, h], [r2 - b - 0.0005, h], [0, h]], c, o);
  }
  // Arbitrary three.js geometry.
  geo(mat, g, m, c, ao = 1) {
    const B = this.bucket(mat), C = col(c), M = this.M.clone().multiply(m || new THREE.Matrix4()), nm = new THREE.Matrix3().getNormalMatrix(M);
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, v = new THREE.Vector3(), k = 1 / (SCALE[mat] || 1);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M); B.P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); B.N.push(v.x, v.y, v.z);
      B.T.push(t ? t.getX(i) * k * 4 : 0, t ? t.getY(i) * k * 4 : 0); B.C.push(C.r, C.g, C.b, ao); B.E.push(FAR, FAR, FAR, FAR);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) B.I.push(B.n + g.index.getX(i)); else for (let i = 0; i < p.count; i++) B.I.push(B.n + i);
    B.n += p.count; g.dispose(); return this;
  }
  ball(mat, x, y, z, r, c, s = [1, 1, 1], seg = 12) { return this.geo(mat, new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1)), new THREE.Matrix4().makeScale(...s).setPosition(x, y, z), c); }
  beam(mat, a, b, r, c, seg = 8, r2 = r) {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length();
    const m = new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()), new THREE.Vector3(1, 1, 1));
    return this.geo(mat, new THREE.CylinderGeometry(r2, r, L, seg), m, c);
  }
  // A sagging or curving cord through a list of points, tapering from r to r2.
  cord(mat, pts, r, c, r2 = r, seg = 6, n = 16) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, n, 1, seg), P = g.attributes.position, UV = g.attributes.uv, q = new THREE.Vector3(), v = new THREE.Vector3(), L = curve.getLength();
    for (let i = 0; i < P.count; i++) { const t = UV.getX(i); curve.getPointAt(t, q); v.fromBufferAttribute(P, i).sub(q).multiplyScalar(r + (r2 - r) * t).add(q); P.setXYZ(i, v.x, v.y, v.z); UV.setXY(i, UV.getY(i) * r * 1.6, t * L / 4); }
    return this.geo(mat, g, null, c);
  }
  // The inside of a cavern: a rough dome of rock. `gap` opens a mouth toward -z, `gapW` radians wide.
  vault(mat, x, y, z, R, H, c, { gap = 0, seed = 3, rough = 0.12, n = 64 } = {}) {
    const g = new THREE.SphereGeometry(1, n, n >> 1, 0, Math.PI * 2, 0, Math.PI * 0.56), P = g.attributes.position, UV = g.attributes.uv, v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      const k = 1 + (fbm(v.x * 2.2 + v.y * 1.3, v.z * 2.2 - v.y, seed, 4) - 0.5) * rough * 4 + (ridge(v.x * 5 + v.y * 3, v.z * 5, seed, 3) - 0.3) * rough;
      P.setXYZ(i, v.x * R * k, v.y * H * k, v.z * R * k); UV.setXY(i, UV.getX(i) * R * 1.5, UV.getY(i) * R * 0.5);
    }
    const I = g.index.array, keep = [];
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], px = P.getX(a) / R, py = P.getY(a) / H, pz = P.getZ(a) / R;
      if (gap && pz < 0 && Math.hypot(px / gap, Math.max(py, 0) / (gap * 1.3)) < 1) continue;
      keep.push(I[i], I[i + 2], I[i + 1]);
    }
    g.setIndex(keep); g.computeVertexNormals();
    return this.geo(mat, g, new THREE.Matrix4().makeTranslation(x, y, z), c, 0.8);
  }
  // A ring of wall or inlay lying flat.
  annulus(mat, x, y, z, r0, r1, h, c, seg = 48) { return this.lathe(mat, x, y, z, [[r1, 0], [r1, h], [r1 - 0.001, h], [r0 + 0.001, h], [r0, h], [r0, 0]], c, { seg }); }
  // Stairs climbing toward -z from (x, y, z).
  stairs(mat, x, y, z, w, n, rise, run, c) {
    for (let i = 0; i < n; i++) this.box(mat, x, y, z - run * (i + 0.5), w, rise * (i + 1), run, c, { bev: 0.02, nosolid: true, vary: 0.04 });
    return this;
  }
  // Gabled roof over w x d, ridge along x.
  roof(mat, x, y, z, w, d, h, c, gable = mat, gc = c) {
    const o = 0.4, X = w / 2 + o, Z = d / 2 + o;
    this.face(mat, [x - X, y, z + Z], [2 * X, 0, 0], [0, h, -Z], c); this.face(mat, [x + X, y, z - Z], [-2 * X, 0, 0], [0, h, Z], c);
    this.face(mat, [x + X, y - 0.05, z + Z], [-2 * X, 0, 0], [0, h, -Z], c, { ao: [0.5, 0.5], open: [0, 0, 0, 0] }); this.face(mat, [x - X, y - 0.05, z - Z], [2 * X, 0, 0], [0, h, Z], c, { ao: [0.5, 0.5], open: [0, 0, 0, 0] });
    this.tri(gable, [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y + h * 0.95, z], gc, 0.85);
    this.tri(gable, [x - w / 2, y, z - d / 2], [x - w / 2, y, z + d / 2], [x - w / 2, y + h * 0.95, z], gc, 0.85);
    return this;
  }
  // A decal lying on the floor (ry spins it) or on a wall facing direction `wall`.
  decal(kind, x, y, z, s, { ry = 0, wall = false, c = 0xffffff, h = s, glow = false } = {}) {
    const i = DECAL[kind], u = (i % 4) / 4, v = 1 - (Math.floor(i / 4) + 1) / 4, e = 0.004;
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    if (!wall) m.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    return this.with(m, () => this.face(glow ? 'rune' : 'decal', [-s / 2, -h / 2, 0.012], [s, 0, 0], [0, h, 0], c, { uv: [u + e, v + e, u + 0.25 - e, v + 0.25 - e], open: [0, 0, 0, 0] }));
  }

  async build(parent, { shadow = true } = {}) {
    const out = [];
    await Promise.all([...this.b].map(async ([name, B]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(B.T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 4));
      const mat = await material(name, true);
      if (mat.normalMap) g.setAttribute('edge', new THREE.Float32BufferAttribute(B.E, 4));
      g.setIndex(B.I); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat), flat = name === 'decal' || name === 'rune';
      mesh.castShadow = shadow && !flat && !['glow', 'lamp', 'lava', 'glass'].includes(name); mesh.receiveShadow = !['glow', 'lava', 'rune'].includes(name);
      mesh.matrixAutoUpdate = false; mesh.userData.own = true; if (flat) mesh.renderOrder = 1;
      parent.add(mesh); out.push(mesh);
    }));
    this.b.clear();
    return out;
  }
}
