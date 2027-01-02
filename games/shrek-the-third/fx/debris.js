// Instanced chunks for destruction, loose bodies and projectile models.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { Body } from './physics.js';
import { TUNE, SURF, scaled } from './tuning.js';
import { rng } from '../core/math.js';
import { C } from './kit.js';

const flat = g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); n.deleteAttribute('normal'); n.computeVertexNormals(); return n; };
function jitter(g, amt, seed) {
  const p = g.attributes.position, r = rng(seed), seen = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let o = seen.get(k); if (!o) seen.set(k, (o = [r() - 0.5, r() - 0.5, r() - 0.5])); p.setXYZ(i, p.getX(i) + o[0] * amt, p.getY(i) + o[1] * amt, p.getZ(i) + o[2] * amt); }
  return g;
}
function prism(pts, th) { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); g.translate(0, 0, -th / 2); return g; }

// shape: [geometry, half extents, roughness, metalness]
const SHAPES = {
  rock: () => [flat(jitter(new THREE.DodecahedronGeometry(0.5, 0), 0.3, 3)), [0.5, 0.45, 0.5], 0.9, 0],
  plank: () => [flat(prism([[-0.5, -0.09], [0.38, -0.1], [0.5, -0.03], [0.42, 0.02], [0.48, 0.09], [-0.4, 0.1], [-0.5, 0.03]], 0.06)), [0.5, 0.1, 0.03], 0.85, 0],
  shard: () => [flat(prism([[-0.4, -0.3], [0.5, -0.15], [-0.05, 0.5]], 0.07)), [0.45, 0.4, 0.04], 0.3, 0],
  glass: () => [flat(prism([[-0.3, -0.5], [0.35, -0.1], [0.05, 0.5], [-0.25, 0.1]], 0.04)), [0.3, 0.5, 0.03], 0.08, 0.3],
  plate: () => { const g = new THREE.CylinderGeometry(0.6, 0.6, 0.8, 5, 1, true, 0, 1.4); g.translate(-0.35, 0, -0.4); return [flat(g), [0.4, 0.4, 0.15], 0.4, 0.8]; },
  flake: () => [flat(jitter(new THREE.BoxGeometry(0.8, 0.05, 0.6, 2, 1, 2), 0.15, 5)), [0.4, 0.04, 0.3], 1, 0],
  blob: () => { const g = jitter(new THREE.IcosahedronGeometry(0.5, 1), 0.12, 7); g.scale(1, 0.75, 1); g.deleteAttribute('uv'); return [g, [0.5, 0.38, 0.5], 0.5, 0]; },
};
const SIZE = { rock: 0.22, plank: 0.6, shard: 0.2, glass: 0.16, plate: 0.3, flake: 0.2, blob: 0.14 };

export class Debris {
  constructor(F) {
    this.F = F; this.pools = {}; this.list = []; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
    this.max = Math.max(24, Math.round(TUNE.maxDebris * Math.min(1.3, F.R.q.debris ?? 1)));
  }
  pool(shape) {
    let P = this.pools[shape]; if (P) return P;
    const [g, ext, rough, metal] = SHAPES[shape]();
    const mat = new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, side: shape === 'plate' ? THREE.DoubleSide : THREE.FrontSide });
    if (shape === 'glass') { mat.emissive = new THREE.Color(0.12, 0.16, 0.2); mat.transparent = true; mat.opacity = 0.75; }
    this.F.R.shade(mat, { rim: 0.3, character: false });
    const mesh = new THREE.InstancedMesh(g, mat, this.max); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = shape !== 'glass' && shape !== 'flake'; mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, this.c.set(1, 1, 1)); mesh.visible = false;
    this.F.root.add(mesh);
    return (this.pools[shape] = { mesh, ext, n: 0 });
  }
  // o: { k, size:[w,h,d], dir, speed, up, color, colors, yaw }
  spawn(p, surf, n, o = {}) {
    const sf = SURF[surf] || SURF.stone; if (!sf.n && !o.force) return;
    const shape = sf.glass ? 'glass' : sf.shape, K = this.F.K, count = scaled(n, this.F.R.q.debris ?? 1), P = this.pool(shape);
    const [w, h, d] = o.size || [0.3, 0.3, 0.3], k = o.k || 1, speed = o.speed ?? 5, cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0);
    const gy = this.F.ground(p[0], p[1] + 0.3, p[2]);
    for (let i = 0; i < count; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const lx = K.rr(-0.5, 0.5) * w, lz = K.rr(-0.5, 0.5) * d, ox = lx * cy + lz * sy, oz = -lx * sy + lz * cy, oy = K.rr(-0.5, 0.5) * h;
      let v = K.dir(o.up ? [0, 1, 0] : null, 0.8); const out = Math.hypot(ox, oz);
      if (out > 0.05) { v = [v[0] * 0.5 + ox / out, Math.abs(v[1]) * 0.8 + 0.4, v[2] * 0.5 + oz / out]; } else v[1] = Math.abs(v[1]) + 0.3;
      if (o.dir) v = [v[0] * 0.6 + o.dir[0] * 1.1, v[1] * 0.7 + 0.3 + (o.dir[1] || 0), v[2] * 0.6 + o.dir[2] * 1.1];
      const s = SIZE[shape] * k * K.rr(0.45, 1.25), sp = speed * K.rr(0.4, 1.1), ext = P.ext;
      const sc = [s * K.rr(0.7, 1.3), s * K.rr(0.7, 1.3), s * K.rr(0.8, 1.2)];
      const thin = Math.min(ext[0] * sc[0], ext[1] * sc[1], ext[2] * sc[2]);
      const b = new Body({ pos: [p[0] + ox, Math.max(p[1] + oy, (gy ?? -1e9) + thin), p[2] + oz], vel: [v[0] * sp, v[1] * sp, v[2] * sp], spin: [K.rr(-12, 12), K.rr(-12, 12), K.rr(-12, 12)], radius: Math.max(0.015, thin * (shape === 'rock' || shape === 'blob' ? 0.8 : 1.2)), bounce: sf.bounce, life: TUNE.debrisLifeSec * K.rr(0.7, 1.2), friction: shape === 'blob' ? 1.5 : 0.7, drag: shape === 'flake' ? 2.5 : 0.1 });
      b.rot = [K.rr(0, 6), K.rr(0, 6), K.rr(0, 6)];
      const col = C(o.colors ? o.colors[(K.r() * o.colors.length) | 0] : o.color || sf.chip), j = K.rr(0.75, 1.15);
      // flat pieces settle lying down
      const rest = shape === 'rock' || shape === 'blob' ? null : ext[1] <= ext[2] ? 0 : Math.PI / 2;
      this.list.push({ b, P, sc, col: [col[0] * j, col[1] * j, col[2] * j], rest, gy: gy ?? -1e9 });
    }
  }
  step(dt, W) {
    const L = this.list; let w = 0;
    for (let i = 0; i < L.length; i++) {
      const c = L[i], b = c.b;
      if (c.rest !== null && !b.asleep && b.p[1] - b.r <= (c.gy) + 0.02) { // topple flat
        b.step(dt, W); b.w[0] = b.w[2] = 0;
        const tgt = Math.round((b.rot[0] - c.rest) / Math.PI) * Math.PI + c.rest, tz = Math.round(b.rot[2] / Math.PI) * Math.PI;
        b.rot[0] += (tgt - b.rot[0]) * Math.min(1, dt * 14); b.rot[2] += (tz - b.rot[2]) * Math.min(1, dt * 14);
      } else b.step(dt, W);
      if (b.t < b.life && b.p[1] > -500) L[w++] = c;
    }
    L.length = w;
  }
  draw() {
    for (const k in this.pools) this.pools[k].n = 0;
    for (const c of this.list) {
      const { b, P, sc } = c, f = Math.min(1, (b.life - b.t) / TUNE.debrisFadeSec);
      this.q.setFromEuler(this.e.set(b.rot[0], b.rot[1], b.rot[2], 'YXZ'));
      this.m.compose(this.v.set(b.p[0], b.p[1], b.p[2]), this.q, this.s.set(sc[0] * f, sc[1] * f, sc[2] * f));
      P.mesh.setMatrixAt(P.n, this.m); P.mesh.setColorAt(P.n++, this.c.setRGB(c.col[0], c.col[1], c.col[2]));
    }
    for (const k in this.pools) { const P = this.pools[k]; P.mesh.count = P.n; P.mesh.visible = P.n > 0; if (P.n) { P.mesh.instanceMatrix.needsUpdate = true; P.mesh.instanceColor.needsUpdate = true; } }
  }
  burst(p, rad, force) {
    for (const { b } of this.list) { const d = [b.p[0] - p[0], b.p[1] - p[1], b.p[2] - p[2]], l = Math.hypot(...d); if (l < rad) { const f = (force * (1 - l / rad)) / (l || 1); b.push([d[0] * f, Math.abs(d[1] * f) + force * 0.5 * (1 - l / rad), d[2] * f]); } }
  }
  clear() { this.list.length = 0; this.draw(); }
}

// ---------------------------------------------------------------- projectile models, nose along +Z, about 1.5x life size for readability
function part(g, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  if (s) g.scale(...s); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z);
  const c = new THREE.Color(col), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n), H = Math.PI / 2;
const MODELS = {
  arrow: () => [part(cyl(0.012, 0.012, 0.9, 5), '#8a6038', 0, 0, 0, H), part(new THREE.ConeGeometry(0.035, 0.12, 4), '#c8ccd4', 0, 0, 0.5, H), ...[0, 1, 2].map(i => part(new THREE.BoxGeometry(0.005, 0.07, 0.16).translate(0, 0.035, 0), i ? '#f0ece0' : '#d03030', 0, 0, -0.36, 0, 0, i * 2.094))],
  bolt: () => MODELS.arrow(),
  spear: () => [part(cyl(0.02, 0.02, 1.8, 6), '#7a5430', 0, 0, 0, H), part(new THREE.ConeGeometry(0.05, 0.3, 4), '#c8ccd4', 0, 0, 1.05, H)],
  rock: () => [part(flat(jitter(new THREE.DodecahedronGeometry(0.2, 1), 0.07, 9)), '#8a847c')],
  cannonball: () => [part(new THREE.SphereGeometry(0.18, 14, 10), '#2a2a2e')],
  tomato: () => [part(new THREE.SphereGeometry(0.13, 14, 10), '#d8281a', 0, 0, 0, 0, 0, 0, [1, 0.85, 1]), part(new THREE.ConeGeometry(0.07, 0.03, 5), '#3a8a2a', 0, 0.11, 0)],
  apple: () => [part(new THREE.SphereGeometry(0.12, 14, 10), '#c8202a', 0, 0, 0, 0, 0, 0, [1, 0.92, 1]), part(cyl(0.01, 0.01, 0.07, 4), '#5a3a20', 0, 0.13, 0), part(ball(0.04, 0), '#4a9a30', 0.04, 0.14, 0, 0, 0, 0.4, [1, 0.3, 0.6])],
  pie: () => [part(cyl(0.24, 0.18, 0.09, 16), '#c88838'), part(new THREE.TorusGeometry(0.22, 0.035, 6, 18), '#d89a48', 0, 0.045, 0, H), part(new THREE.SphereGeometry(0.2, 14, 8), '#fff4e4', 0, 0.06, 0, 0, 0, 0, [1, 0.45, 1]), part(ball(0.04), '#d01828', 0, 0.16, 0)],
  cake: () => [part(cyl(0.18, 0.18, 0.16, 14), '#f0c890'), part(cyl(0.19, 0.19, 0.05, 14), '#ff9ac0', 0, 0.09, 0), part(ball(0.04), '#d01828', 0, 0.14, 0)],
  slipper: () => [part(new THREE.SphereGeometry(0.1, 12, 8), '#a8dcff', 0, 0, 0.08, 0, 0, 0, [0.75, 0.5, 1.3]), part(new THREE.BoxGeometry(0.12, 0.025, 0.26), '#c8ecff', 0, 0.0, -0.08, 0.35), part(new THREE.SphereGeometry(0.07, 10, 6), '#a8dcff', 0, 0.07, -0.17, 0, 0, 0, [0.9, 0.8, 0.8]), part(new THREE.ConeGeometry(0.025, 0.14, 6), '#e0f4ff', 0, -0.03, -0.18, Math.PI)],
  egg: () => [part(new THREE.SphereGeometry(0.09, 12, 10), '#f8f0e0', 0, 0, 0, 0, 0, 0, [1, 1.3, 1])],
  snowball: () => [part(jitter(ball(0.14, 1), 0.02, 2), '#f4f8ff')],
  mud: () => [part(jitter(ball(0.15, 1), 0.05, 4), '#5a4028')],
  bottle: () => [part(cyl(0.07, 0.07, 0.24, 10), '#3a7a40'), part(cyl(0.025, 0.06, 0.14, 8), '#3a7a40', 0, 0.19, 0)],
  horseshoe: () => [part(new THREE.TorusGeometry(0.12, 0.03, 6, 14, 4.4), '#8a8e96', 0, 0, 0, H)],
  book: () => [part(new THREE.BoxGeometry(0.26, 0.07, 0.34), '#8a2a2a'), part(new THREE.BoxGeometry(0.25, 0.05, 0.32), '#f0e6cc', 0.012, 0, 0)],
  cabbage: () => [part(jitter(ball(0.17, 1), 0.03, 6), '#8ac060')],
  fish: () => [part(new THREE.SphereGeometry(0.1, 10, 8), '#8aa8c0', 0, 0, 0, 0, 0, 0, [0.5, 1, 2.4]), part(new THREE.ConeGeometry(0.1, 0.14, 4), '#6a88a0', 0, 0, -0.28, H, 0, 0, [0.3, 1, 1])],
  bone: () => [part(cyl(0.03, 0.03, 0.36, 6), '#f0e8d0', 0, 0, 0, H), ...[-1, 1].flatMap(z => [-1, 1].map(x => part(ball(0.045), '#f0e8d0', x * 0.03, 0, z * 0.19)))],
  onion: () => [part(new THREE.SphereGeometry(0.13, 12, 10), '#d8a050'), part(new THREE.ConeGeometry(0.07, 0.12, 8), '#c89040', 0, 0.14, 0)],
  star: () => { const p = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, r = i % 2 ? 0.09 : 0.22; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return [part(prism(p, 0.06), '#ffd040')]; },
};
export const SHOT_MODELS = Object.keys(MODELS);
export const SHOT_STYLE = { arrow: 'fly', bolt: 'fly', spear: 'fly', fish: 'fly', slipper: 'glint', star: 'glint' };

export function shotModels(R) {
  const geos = {}, free = {};
  const mat = R.shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }), { rim: 0.8, fill: 0.6, character: false });
  const shiny = R.shade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.3, emissive: new THREE.Color(0.15, 0.22, 0.3) }), { rim: 1, fill: 0.6, character: false });
  return {
    has: k => !!MODELS[k],
    get(k) {
      const m = free[k]?.pop(); if (m) { m.visible = true; return m; }
      const g = (geos[k] ||= mergeGeometries(MODELS[k]()));
      const mesh = new THREE.Mesh(g, SHOT_STYLE[k] === 'glint' ? shiny : mat); mesh.castShadow = true; mesh.userData.kind = k; return mesh;
    },
    put(m) { m.removeFromParent(); (free[m.userData.kind] ||= []).push(m); },
  };
}
