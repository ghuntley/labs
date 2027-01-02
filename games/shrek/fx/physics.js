// Cosmetic rigid bodies, debris and destruction.
import * as THREE from '../vendor/three.module.min.js';
import { clamp } from '../engine/math.js';
import { TUNE } from './tune.js';

// surface -> { shape, mat, color, bounce, fric, fx, aniso (stretch of fracture cells) }
export const BREAK = {
  wood: { shape: 'plank', mat: 'wood_rough', color: '#ffffff', bounce: .25, fric: .6, aniso: [1, .35, 1], thick: .04 },
  stone: { shape: 'rock', mat: 'rock', color: '#ffffff', bounce: .15, fric: .8, aniso: [1, 1, 1], thick: .12, fill: 1 },
  pottery: { shape: 'shard', mat: 'terracotta', color: '#ffffff', bounce: .2, fric: .6, aniso: [1, 1, 1], thick: .015 },
  ceramic: { shape: 'shard', mat: 'ceramic', color: '#ffffff', bounce: .2, fric: .6, aniso: [1, 1, 1], thick: .012 },
  glass: { shape: 'shard', mat: 'glass', color: '#cfe8ff', bounce: .3, fric: .4, aniso: [1, 1, 1], thick: .01 },
  metal: { shape: 'rock', mat: 'iron', color: '#ffffff', bounce: .35, fric: .5, aniso: [1, 1, 1], thick: .03, few: 1 },
  straw: { shape: 'plank', mat: 'straw', color: '#ffffff', bounce: .05, fric: .9, aniso: [1, .5, 1], thick: .1, soft: 1 },
  cloth: { shape: 'rock', mat: 'burlap', color: '#ffffff', bounce: .05, fric: .9, aniso: [1, 1, 1], thick: .1, soft: 1 },
  dirt: { shape: 'rock', mat: 'dirt', color: '#ffffff', bounce: .05, fric: .9, aniso: [1, 1, 1], thick: .1 },
  mud: { shape: 'rock', mat: 'mud', color: '#ffffff', bounce: 0, fric: 1, aniso: [1, 1, 1], thick: .1 },
  grass: { shape: 'rock', mat: 'dirt', color: '#ffffff', bounce: .05, fric: .9, aniso: [1, 1, 1], thick: .1 },
  leaves: { shape: 'shard', mat: 'foliage', color: '#ffffff', bounce: .05, fric: .9, aniso: [1, 1, 1], thick: .02, soft: 1 },
  ice: { shape: 'rock', mat: 'glass', color: '#bfe4ff', bounce: .2, fric: .1, aniso: [1, 1, 1], thick: .1, fill: 1 },
  bone: { shape: 'plank', mat: 'bone', color: '#ffffff', bounce: .3, fric: .6, aniso: [1, .4, 1], thick: .03 },
};
const ALIAS = { clay: 'pottery', terracotta: 'pottery', pot: 'pottery', porcelain: 'ceramic', china: 'ceramic', stained_glass: 'glass', rock: 'stone', brick: 'stone', hay: 'straw', iron: 'metal', steel: 'metal', sand: 'dirt' };
export const breakOf = s => (BREAK[s] ? s : ALIAS[s] || 'stone');

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Color(), DOWN = new THREE.Vector3(0, -1, 0);

// ---------------------------------------------------------------- chunk shapes (unit size)
function chunkGeometry(shape, r) {
  let g;
  if (shape === 'plank') {
    g = new THREE.BoxGeometry(.3, 1, .1, 1, 2, 1).toNonIndexed();
    const p = g.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join();
      if (!seen.has(k)) seen.set(k, Math.abs(p.getY(i)) > .4 ? [p.getX(i) * (.3 + r() * .7), p.getY(i) * (.7 + r() * .5), p.getZ(i)] : [p.getX(i), p.getY(i), p.getZ(i)]);
      p.setXYZ(i, ...seen.get(k));
    }
  } else if (shape === 'shard') {
    const a = [[-.5, -.4], [.5, -.25], [-.1, .55]].map(([x, y]) => [x * (.8 + r() * .4), y * (.8 + r() * .4)]), t = .06, P = [];
    const A = a.map(([x, y]) => [x, y, t]), B = a.map(([x, y]) => [x, y, -t]);
    P.push(...A[0], ...A[1], ...A[2], ...B[0], ...B[2], ...B[1]);
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; P.push(...A[i], ...B[i], ...A[j], ...A[j], ...B[i], ...B[j]); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  } else {
    g = new THREE.IcosahedronGeometry(.5, 1); if (g.index) g = g.toNonIndexed();
    const p = g.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join();
      if (!seen.has(k)) { const s = .65 + r() * .5; seen.set(k, [p.getX(i) * s, p.getY(i) * s * .75, p.getZ(i) * s * .9]); }
      p.setXYZ(i, ...seen.get(k));
    }
  }
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); const [u, w] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; uv[i * 2] = u * .5 + .3; uv[i * 2 + 1] = w * .5 + .3; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
const HALF = { plank: [.15, .5, .05], shard: [.4, .4, .06], rock: [.4, .3, .36] };

// ---------------------------------------------------------------- simulation
export class Body {
  constructor(pos, half) {
    this.p = new THREE.Vector3().fromArray(pos); this.q = new THREE.Quaternion();
    this.v = new THREE.Vector3(); this.w = new THREE.Vector3();
    this.h = new THREE.Vector3(Math.max(.01, half[0]), Math.max(.01, half[1]), Math.max(.01, half[2]));
    this.r = this.h.length(); this.bounce = .3; this.fric = .6; this.mass = 1; this.drag = .05;
    this.life = Infinity; this.t = 0; this.still = 0; this.asleep = false; this.sphere = false; this.scale = 1; this.dead = false;
    this.gy = -1e4; this.gx = 1e9; this.gz = 0; this.grav = 1;
  }
  wake() { this.asleep = false; this.still = 0; }
  // half height of the rotated box
  extentY() { const e = _m.makeRotationFromQuaternion(this.q).elements; return this.sphere ? this.h.x : Math.abs(e[1]) * this.h.x + Math.abs(e[5]) * this.h.y + Math.abs(e[9]) * this.h.z; }
}

const tmp3 = [0, 0, 0];
export function stepBody(b, dt, world) {
  if (b.asleep) return;
  b.v.y -= TUNE.gravity * b.grav * dt;
  const dk = Math.exp(-b.drag * dt); b.v.multiplyScalar(dk); b.w.multiplyScalar(Math.exp(-.3 * dt));
  b.p.addScaledVector(b.v, dt);
  const wl = b.w.length();
  if (wl > 1e-5) { _q.setFromAxisAngle(_v.copy(b.w).divideScalar(wl), wl * dt); b.q.premultiply(_q).normalize(); }

  const ey = b.extentY();
  if (Math.abs(b.p.x - b.gx) + Math.abs(b.p.z - b.gz) > .25 || b.p.y - ey < b.gy - .5) {
    const g = world ? world.ground(b.p.x, b.p.y, b.p.z, Math.max(.3, ey)) : { y: 0 };
    b.gy = g ? g.y : -1e4; b.gx = b.p.x; b.gz = b.p.z;
  }
  let contact = false;
  if (b.p.y - ey < b.gy) {
    contact = true; b.p.y = b.gy + ey;
    if (b.v.y < 0) {
      const hit = -b.v.y;
      if (hit > 2 && b.onHit) b.onHit(hit);
      b.v.y = hit * b.bounce < .6 ? 0 : hit * b.bounce;
      const f = Math.max(0, 1 - b.fric * (hit > 1 ? .5 : 8 * dt));
      b.v.x *= f; b.v.z *= f;
      if (b.sphere) { b.w.set(b.v.z / b.h.x, b.w.y * .9, -b.v.x / b.h.x); }
      else {
        // tumbling: an off-centre hit adds spin, then friction bleeds it
        if (hit > 1.5) { b.w.x += b.v.z * .8 + (b.seed || 0) * hit; b.w.z -= b.v.x * .8 - (b.seed || 0) * hit * .7; }
        b.w.multiplyScalar(Math.max(0, 1 - 6 * dt));
      }
    }
    if (!b.sphere && !b.noSettle) settle(b, dt);
  }
  if (world?.list?.length && b.walls !== false) {
    const rr = Math.min(b.h.x, b.h.z) * .9;
    tmp3[0] = b.p.x; tmp3[1] = b.p.y - ey * .5; tmp3[2] = b.p.z;
    if (world.push(tmp3, Math.max(.02, rr), Math.max(.05, ey), .1)) {
      let nx = tmp3[0] - b.p.x, nz = tmp3[2] - b.p.z; const l = Math.hypot(nx, nz);
      if (l > 1e-6) { nx /= l; nz /= l; b.p.x = tmp3[0]; b.p.z = tmp3[2]; const vn = b.v.x * nx + b.v.z * nz; if (vn < 0) { b.v.x -= (1 + b.bounce) * vn * nx; b.v.z -= (1 + b.bounce) * vn * nz; } }
    }
  }
  if (contact && b.v.lengthSq() < TUNE.sleepSpeed ** 2 && b.w.lengthSq() < 1) { if ((b.still += dt) > TUNE.sleepSec) { b.asleep = true; b.v.set(0, 0, 0); b.w.set(0, 0, 0); } }
  else b.still = 0;
  if (b.p.y < (world?.killY ?? -100) - 20) b.dead = true;
}

// Tip a resting box onto its nearest face, preferring the broadest.
const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
function settle(b, dt) {
  let best = -1, bs = -1, sg = 1;
  for (let i = 0; i < 3; i++) {
    _v.copy(AX[i]).applyQuaternion(b.q);
    const s = Math.abs(_v.y) + .35 * (1 - b.h.getComponent(i) / Math.max(b.h.x, b.h.y, b.h.z));
    if (s > bs) { bs = s; best = i; sg = _v.y < 0 ? 1 : -1; }
  }
  _v.copy(AX[best]).applyQuaternion(b.q).multiplyScalar(sg);
  _q.setFromUnitVectors(_v, DOWN);
  b.q.premultiply(_q2.identity().slerp(_q, Math.min(1, dt * 8)));
}

// ---------------------------------------------------------------- fracture
// Splits the meshes under obj into pieces. Returns [{ c, h, parts }] in world space.
function fracture(obj, n, B, r, maxTris) {
  obj.updateWorldMatrix(true, true);
  const meshes = [];
  obj.traverse(m => { if (m.isMesh && m.visible && !m.isInstancedMesh && !m.isSkinnedMesh && m.geometry?.attributes.position && !m.userData.noBreak) meshes.push(m); });
  if (!meshes.length) return null;
  const box = new THREE.Box3(); for (const m of meshes) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
  const size = box.getSize(new THREE.Vector3()), dim = Math.max(size.x, size.y, size.z, .05);
  let total = 0; for (const m of meshes) total += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  if (total > maxTris) return { box, pieces: null };

  // seeds
  const an = B.aniso, seeds = [];
  for (let i = 0; i < n; i++) seeds.push([box.min.x + r() * size.x, box.min.y + r() * size.y, box.min.z + r() * size.z]);
  const cell = dim / Math.cbrt(n) * .8, sub = Math.max(cell * .6, dim / 14);
  const pieces = seeds.map(() => ({ parts: new Map(), box: new THREE.Box3() }));
  const nm = new THREE.Matrix3(); let budget = Math.max(0, maxTris - total);

  for (const m of meshes) {
    const g = m.geometry, names = Object.keys(g.attributes).filter(k => k !== 'gEdge' && k !== 'gForm' && !g.attributes[k].isInstancedBufferAttribute);
    const attrs = names.map(k => ({ k, a: g.attributes[k], n: g.attributes[k].itemSize, o: 0 }));
    let stride = 0; for (const a of attrs) { a.o = stride; stride += a.n; }
    const P = attrs.find(a => a.k === 'position').o, N = attrs.find(a => a.k === 'normal')?.o ?? -1;
    nm.getNormalMatrix(m.matrixWorld);
    const cache = new Map();
    const vert = i => {
      let v = cache.get(i); if (v) return v;
      v = new Float32Array(stride);
      for (const a of attrs) for (let c = 0; c < a.n; c++) v[a.o + c] = a.a.getComponent(i, c);
      _v.set(v[P], v[P + 1], v[P + 2]).applyMatrix4(m.matrixWorld); v[P] = _v.x; v[P + 1] = _v.y; v[P + 2] = _v.z;
      if (N >= 0) { _v.set(v[N], v[N + 1], v[N + 2]).applyMatrix3(nm).normalize(); v[N] = _v.x; v[N + 1] = _v.y; v[N + 2] = _v.z; }
      cache.set(i, v); return v;
    };
    const mid = (a, b) => { const v = new Float32Array(stride); for (let i = 0; i < stride; i++) v[i] = (a[i] + b[i]) * .5; return v; };
    const d2 = (a, b) => (a[P] - b[P]) ** 2 + (a[P + 1] - b[P + 1]) ** 2 + (a[P + 2] - b[P + 2]) ** 2;
    const groups = Array.isArray(m.material) && g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : g.attributes.position.count, materialIndex: 0 }];
    for (const gr of groups) {
      const mat = Array.isArray(m.material) ? m.material[gr.materialIndex] : m.material; if (!mat) continue;
      const key = mat.uuid + names.join();
      const emit = (a, b, c, depth) => {
        const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a), mx = Math.max(ab, bc, ca);
        if (mx > sub * sub && depth < 7 && budget-- > 0) {
          if (mx === ab) { const q = mid(a, b); emit(a, q, c, depth + 1); emit(q, b, c, depth + 1); }
          else if (mx === bc) { const q = mid(b, c); emit(a, b, q, depth + 1); emit(a, q, c, depth + 1); }
          else { const q = mid(c, a); emit(a, b, q, depth + 1); emit(q, b, c, depth + 1); }
          return;
        }
        const x = (a[P] + b[P] + c[P]) / 3, y = (a[P + 1] + b[P + 1] + c[P + 1]) / 3, z = (a[P + 2] + b[P + 2] + c[P + 2]) / 3;
        let bi = 0, bd = Infinity;
        for (let i = 0; i < n; i++) { const s = seeds[i], d = ((x - s[0]) * an[0]) ** 2 + ((y - s[1]) * an[1]) ** 2 + ((z - s[2]) * an[2]) ** 2; if (d < bd) { bd = d; bi = i; } }
        const pc = pieces[bi]; let part = pc.parts.get(key);
        if (!part) pc.parts.set(key, part = { key, mat, attrs, stride, P, N, data: [] });
        for (const v of [a, b, c]) { for (let i = 0; i < stride; i++) part.data.push(v[i]); pc.box.expandByPoint(_v.set(v[P], v[P + 1], v[P + 2])); }
      };
      const end = Math.min(gr.start + gr.count, g.index ? g.index.count : g.attributes.position.count);
      for (let i = gr.start; i + 2 < end; i += 3) { const I = g.index; emit(vert(I ? I.getX(i) : i), vert(I ? I.getX(i + 1) : i + 1), vert(I ? I.getX(i + 2) : i + 2), 0); }
    }
  }
  return { box, pieces: pieces.filter(p => p.parts.size) };
}

// Gives a shell piece an inner face and walls along its open edges.
function thicken(part, t) {
  const { data, stride, P, N } = part; if (N < 0 || t <= 0) return;
  const nv = data.length / stride; if (nv > 1500) return;
  const out = [], q = i => `${Math.round(data[i * stride + P] * 500)},${Math.round(data[i * stride + P + 1] * 500)},${Math.round(data[i * stride + P + 2] * 500)}`;
  const push = (i, inner, nrm) => {
    const o = i * stride, b = out.length; for (let k = 0; k < stride; k++) out.push(data[o + k]);
    if (inner) for (let k = 0; k < 3; k++) out[b + P + k] -= data[o + N + k] * t;
    for (let k = 0; k < 3; k++) out[b + N + k] = nrm ? nrm[k] : -data[o + N + k];
  };
  const edges = new Map();
  for (let i = 0; i < nv; i += 3) {
    push(i, 1); push(i + 2, 1); push(i + 1, 1);
    const ks = [q(i), q(i + 1), q(i + 2)];
    for (let e = 0; e < 3; e++) { const a = ks[e], b = ks[(e + 1) % 3], k = a < b ? a + '|' + b : b + '|' + a, E = edges.get(k); if (E) E.n++; else edges.set(k, { n: 1, i: i + e, j: i + (e + 1) % 3 }); }
  }
  for (const E of edges.values()) {
    if (E.n !== 1) continue;
    const a = E.i * stride, b = E.j * stride;
    _v.set(data[b + P] - data[a + P], data[b + P + 1] - data[a + P + 1], data[b + P + 2] - data[a + P + 2]);
    _w.set(data[a + N], data[a + N + 1], data[a + N + 2]); const n = _v.cross(_w).normalize().toArray();
    push(E.i, 0, n); push(E.i, 1, n); push(E.j, 0, n); push(E.j, 0, n); push(E.i, 1, n); push(E.j, 1, n);
  }
  for (let i = 0; i < out.length; i++) data.push(out[i]);
}

// The library material covering most of an object, if any.
function mainMaterial(obj) {
  let best = null, n = 0;
  obj.traverse(m => { const mat = m.isMesh && !Array.isArray(m.material) && m.material; const c = m.geometry?.attributes.position?.count || 0; if (mat && mat.userData?.lib && !mat.vertexColors && !mat.transparent && c > n) { n = c; best = mat; } });
  return best;
}

// ---------------------------------------------------------------- manager
export function createPhysics(R, F, r) {
  const bodies = [], batches = new Map(), groups = [], broken = new Map();
  const cap = () => TUNE.maxDebris[R.q.level];
  let acc = 0;

  function batch(kind, own) {
    const key = own ? kind + own.uuid : kind;
    let b = batches.get(key); if (b) return b;
    const B = BREAK[kind], g = chunkGeometry(B.shape, r);
    let mat;
    if (own) mat = own;
    else if (B.mat === 'glass') mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .08, metalness: .3, transparent: true, opacity: .6, emissive: 0x203040, envMapIntensity: 2 });
    else mat = R.material(B.mat, { color: B.color, pom: 0, side: 'double' });
    const n = Math.max(8, cap()), im = new THREE.InstancedMesh(g, mat, n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.castShadow = R.q.level >= 2 && B.mat !== 'glass'; im.receiveShadow = true; im.userData.noGi = true; im.userData.velocity = true;
    im.setColorAt(0, _c.set(1, 1, 1));
    F.root.add(im); batches.set(key, b = { im, n, list: [], B }); return b;
  }

  function room(n) {
    let live = 0; for (const b of bodies) if (b.debris && !b.dead) live++;
    const over = live + n - cap(); if (over <= 0) return;
    let k = over; for (const b of bodies) { if (k <= 0) break; if (b.debris && !b.dead && b.life - b.t > TUNE.debrisShrinkSec) { b.life = b.t + TUNE.debrisShrinkSec * .5; k--; } }
  }

  function chunks(surf, pos, dir, n, size, o = {}) {
    if (!TUNE.on.debris) return;
    const kind = breakOf(surf), bt = batch(kind, o.mat), B = bt.B;
    n = Math.min(Math.round(n * Math.max(.4, R.q.physics ?? 1)), Math.floor(cap() / 3)); if (n <= 0) return;
    room(n);
    for (let i = 0; i < n; i++) {
      const s = size * (.5 + r()), sx = s * (.7 + r() * .6), sy = s * (B.shape === 'plank' ? 1.5 + r() * 1.5 : .7 + r() * .6), sz = s * (.7 + r() * .6), H = HALF[B.shape];
      const at = o.box ? [o.box.min.x + r() * (o.box.max.x - o.box.min.x), o.box.min.y + r() * (o.box.max.y - o.box.min.y), o.box.min.z + r() * (o.box.max.z - o.box.min.z)] : [pos[0] + (r() - .5) * size, pos[1] + (r() - .5) * size, pos[2] + (r() - .5) * size];
      const b = new Body(at, [H[0] * sx, H[1] * sy, H[2] * sz]);
      const f = (o.force ?? 4) * (.5 + r());
      b.v.set((r() - .5) * 2, r() * 1.2 + .3, (r() - .5) * 2).multiplyScalar(f * (dir ? .6 : 1));
      if (dir) b.v.addScaledVector(_v.fromArray(dir), f);
      b.w.set(r() - .5, r() - .5, r() - .5).multiplyScalar(20); b.q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6));
      Object.assign(b, { debris: true, bounce: B.bounce, fric: B.fric, life: (o.life ?? TUNE.debrisLifeSec) * (.7 + r() * .5), s3: new THREE.Vector3(sx, sy, sz), seed: r() - .5, walls: R.q.level >= 2, owner: o.owner });
      if (B.soft) { b.drag = 2; b.grav = .5; }
      b.col = new THREE.Color(o.color ?? (B.mat === 'glass' ? B.color : '#ffffff')).multiplyScalar(.8 + r() * .3);
      bt.list.push(b); bodies.push(b);
    }
  }

  function shatter(obj, o = {}) {
    if (!obj) return;
    if (broken.has(obj)) restore(obj);
    const prop = F.propOf?.(obj);
    let surf = o.surface || obj.userData.surface || 'wood';
    const hint = `${prop?.smashFx || ''} ${prop?.id || ''} ${prop?.model || ''} ${obj.name || ''} ${obj.userData.prop || ''}`;
    if (!o.exact) {
      if (/glass|window|mirror|bottle|crystal/.test(hint)) surf = 'glass';
      else if (/(^|[_\s])(pot|vase|jug|urn|amphora|crock|jar)/.test(hint)) surf = 'pottery';
      else if (/(^|[_\s])(plate|bowl|mug|cup|teapot)/.test(hint)) surf = 'ceramic';
      else if (/bones|skull/.test(hint)) surf = 'bone';
      else if (obj.userData.surface && surf === 'wood') surf = obj.userData.surface;
    }
    const kind = breakOf(surf), B = BREAK[kind];
    const rec = { obj, vis: obj.visible, group: null };
    broken.set(obj, rec);
    if (!TUNE.on.debris) { obj.visible = false; return; }

    const bb = new THREE.Box3().setFromObject(obj);
    if (bb.isEmpty()) { obj.visible = false; return; }
    const sz = bb.getSize(new THREE.Vector3()), dim = Math.max(sz.x, sz.y, sz.z), ctr = bb.getCenter(new THREE.Vector3());
    const n = clamp(Math.round((o.pieces || 6 + dim * 6) * (B.few ? .5 : 1) * clamp(R.q.physics ?? 1, .4, 1.2)), 4, Math.min(28, Math.max(4, cap() >> 1)));
    room(n);
    // solid stone breaks into solid lumps; everything else keeps its own surface
    const fr = R.q.level >= 1 && !(B.fill && !o.shell) ? fracture(obj, n, B, r, [0, 5000, 7000, 10000, 14000][R.q.level]) : null;
    obj.visible = false;
    const force = o.force ?? 3.5, dir = o.dir ? new THREE.Vector3().fromArray(o.dir) : null;
    const from = o.point ? new THREE.Vector3().fromArray(o.point) : ctr.clone().setY(ctr.y - sz.y * .3);
    const life = o.life ?? TUNE.debrisLifeSec * (dim > 4 ? 1.5 : 1);

    if (fr?.pieces?.length) {
      const G = { meshes: [], bodies: [], dirty: true }; rec.group = G; groups.push(G);
      const merged = new Map();
      for (const pc of fr.pieces) {
        const c = pc.box.getCenter(new THREE.Vector3()), h = pc.box.getSize(new THREE.Vector3()).multiplyScalar(.5);
        const b = new Body(c.toArray(), [h.x * .8, h.y * .8, h.z * .8]);
        b.v.subVectors(c, from); const l = b.v.length() || 1; b.v.multiplyScalar(force * (.5 + r() * .8) / l); b.v.y += force * (.3 + r() * .5);
        if (dir) b.v.addScaledVector(dir, force * (.6 + r() * .8));
        b.w.set(r() - .5, r() - .5, r() - .5).multiplyScalar(12 / Math.sqrt(Math.max(.3, b.r * 3)));
        Object.assign(b, { debris: true, bounce: B.bounce, fric: B.fric, life: life * (.8 + r() * .4), seed: r() - .5, owner: rec });
        if (B.soft) { b.drag = 1.5; b.grav = .6; }
        G.bodies.push(b); bodies.push(b);
        for (const part of pc.parts.values()) {
          if (R.q.level >= 2 && part.mat.side !== THREE.DoubleSide) thicken(part, Math.min(B.thick * clamp(dim, .5, 4), Math.max(h.x, h.y, h.z) * .5));
          let M = merged.get(part.key); if (!M) merged.set(part.key, M = { part, list: [], n: 0 });
          M.list.push({ b, part, c, start: M.n }); M.n += part.data.length / part.stride;
        }
      }
      for (const M of merged.values()) {
        const g = new THREE.BufferGeometry(), { attrs, stride } = M.part;
        for (const a of attrs) {
          const arr = new Float32Array(M.n * a.n);
          for (const L of M.list) for (let i = 0, cnt = L.part.data.length / stride; i < cnt; i++) for (let k = 0; k < a.n; k++) arr[(L.start + i) * a.n + k] = L.part.data[i * stride + a.o + k];
          const at = new THREE.BufferAttribute(arr, a.n); if (a.k === 'position' || a.k === 'normal') at.setUsage(THREE.DynamicDrawUsage);
          g.setAttribute(a.k, at);
        }
        g.setAttribute('gEdge', new THREE.BufferAttribute(new Float32Array(M.n * 4), 4));
        const pos = g.attributes.position.array, nrm = g.attributes.normal?.array;
        const rp = pos.slice(), rn = nrm?.slice();
        for (const L of M.list) { L.cnt = L.part.data.length / stride; for (let i = L.start; i < L.start + L.cnt; i++) { rp[i * 3] -= L.c.x; rp[i * 3 + 1] -= L.c.y; rp[i * 3 + 2] -= L.c.z; } L.part = null; }
        const mesh = new THREE.Mesh(g, M.part.mat); mesh.frustumCulled = false; mesh.castShadow = R.q.level >= 2 && !M.part.mat.transparent; mesh.receiveShadow = true; mesh.userData.noGi = true;
        F.root.add(mesh); G.meshes.push({ mesh, list: M.list, rp, rn });
      }
    }
    // loose splinters and grit around the break
    const whole = !fr?.pieces?.length, extra = whole ? n * 1.5 : n * .5;
    const inner = whole ? new THREE.Box3().setFromCenterAndSize(ctr, sz.clone().multiplyScalar(.7)) : bb;
    chunks(kind, ctr.toArray(), o.dir, extra, clamp(dim * (whole ? .3 : .12), .03, 1.5), { box: inner, force: whole ? force * .7 : force, life, owner: rec, color: o.color, mat: whole ? mainMaterial(obj) : null });
    if (!prop && o.fx !== false) F.spawn(o.fx || (kind === 'wood' ? 'splinters' : kind === 'glass' ? 'glass_break' : 'debris'), { pos: ctr.toArray(), surface: kind, dir: o.dir, size: sz.toArray(), nochunks: true });
  }

  function restore(obj) {
    const rec = broken.get(obj);
    if (rec) { for (const b of bodies) if (b.owner === rec) b.dead = true; if (rec.group) dropGroup(rec.group); broken.delete(obj); }
    if (obj) obj.visible = rec ? rec.vis : true;
  }
  function dropGroup(G) { for (const m of G.meshes) { m.mesh.removeFromParent(); m.mesh.geometry.dispose(); } G.meshes = []; const i = groups.indexOf(G); if (i >= 0) groups.splice(i, 1); }

  // A whole object tumbling. The object's origin may be anywhere; physics runs about its centre.
  function body(obj, o = {}) {
    obj.updateWorldMatrix(true, true);
    const bb = new THREE.Box3().setFromObject(obj); if (bb.isEmpty()) bb.setFromCenterAndSize(obj.getWorldPosition(new THREE.Vector3()), new THREE.Vector3(.3, .3, .3));
    const c = bb.getCenter(new THREE.Vector3()), h = bb.getSize(new THREE.Vector3()).multiplyScalar(.5);
    const b = new Body(c.toArray(), h.toArray());
    const wp = obj.getWorldPosition(new THREE.Vector3()), wq = obj.getWorldQuaternion(new THREE.Quaternion()), off = wp.sub(c), s0 = obj.scale.clone();
    if (o.vel) b.v.fromArray(o.vel);
    if (Array.isArray(o.spin)) b.w.fromArray(o.spin); else if (o.spin) b.w.set(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(o.spin);
    Object.assign(b, { mass: o.mass ?? 1, bounce: o.bounce ?? .35, fric: o.fric ?? .5, life: o.life ?? Infinity, sphere: !!o.sphere, noSettle: o.settle === false, drag: o.drag ?? .05, keep: !!o.keep, onHit: o.onHit, grav: o.gravity ?? 1 });
    if (b.sphere) b.h.setScalar(Math.max(h.x, h.y, h.z));
    if (o.fixed === undefined && obj.userData) { b.wasFixed = obj.userData.fixed; obj.userData.fixed = true; }
    b.sync = () => {
      _v.copy(off).multiplyScalar(b.scale).applyQuaternion(b.q).add(b.p); _q.copy(b.q).multiply(wq);
      if (obj.parent) { obj.parent.updateWorldMatrix(true, false); obj.parent.worldToLocal(_v); obj.quaternion.copy(obj.parent.getWorldQuaternion(_q2).invert().multiply(_q)); } else obj.quaternion.copy(_q);
      obj.position.copy(_v); if (b.scale < 1) obj.scale.copy(s0).multiplyScalar(Math.max(.001, b.scale));
    };
    b.done = () => { if (o.fixed === undefined) obj.userData.fixed = b.wasFixed; if (b.life < Infinity && b.t >= b.life) { obj.visible = false; obj.scale.copy(s0); } o.onEnd?.(obj); };
    bodies.push(b);
    const H = {
      object: obj, body: b,
      get vel() { return b.v.toArray(); }, set vel(v) { b.v.fromArray(v); b.wake(); },
      get pos() { return b.p.toArray(); },
      get asleep() { return b.asleep; },
      push(imp, at) { const k = 1 / b.mass; b.v.addScaledVector(_v.fromArray(imp), k); if (at) b.w.add(_w.fromArray(at).sub(b.p).cross(_v).multiplyScalar(k / Math.max(.05, b.r * b.r))); else b.w.add(_w.set(imp[2], 0, -imp[0]).multiplyScalar(k)); b.wake(); return H; },
      remove() { b.dead = true; b.life = Infinity; },
    };
    return H;
  }

  function update(dt) {
    if (!bodies.length && !groups.length) return;
    acc = Math.min(acc + dt, TUNE.stepSec * TUNE.maxSteps * (dt > .1 ? 4 : 1));
    while (acc >= TUNE.stepSec - 1e-6) { acc -= TUNE.stepSec; for (const b of bodies) if (!b.dead) stepBody(b, TUNE.stepSec, F.world); }
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i]; b.t += dt;
      const left = b.life - b.t; if (left <= 0) b.dead = true; else if (left < TUNE.debrisShrinkSec) { b.scale = left / TUNE.debrisShrinkSec; b.moved = true; }
      if (b.dead) { b.done?.(); bodies.splice(i, 1); continue; }
      b.sync?.();
    }
    for (const bt of batches.values()) {
      if (!bt.list.length && !bt.im.count) continue;
      bt.list = bt.list.filter(b => !b.dead);
      const n = Math.min(bt.n, bt.list.length);
      for (let i = 0; i < n; i++) { const b = bt.list[i]; bt.im.setMatrixAt(i, _m.compose(b.p, b.q, _s.copy(b.s3).multiplyScalar(b.scale))); bt.im.setColorAt(i, b.col); }
      bt.im.count = n; bt.im.visible = n > 0; bt.im.instanceMatrix.needsUpdate = true; bt.im.instanceColor.needsUpdate = true;
    }
    for (const G of [...groups]) {
      if (G.bodies.every(b => b.dead)) { dropGroup(G); continue; }
      if (!G.dirty && G.bodies.every(b => b.asleep && !b.moved && (!b.dead || b.gone))) continue;
      G.dirty = false;
      for (const M of G.meshes) {
        const pa = M.mesh.geometry.attributes.position, na = M.mesh.geometry.attributes.normal, P = pa.array, N = na?.array;
        for (const L of M.list) {
          const b = L.b, s = b.dead ? 0 : b.scale, e = _m.makeRotationFromQuaternion(b.q).elements;
          for (let i = L.start * 3, end = (L.start + L.cnt) * 3; i < end; i += 3) {
            const x = M.rp[i] * s, y = M.rp[i + 1] * s, z = M.rp[i + 2] * s;
            P[i] = e[0] * x + e[4] * y + e[8] * z + b.p.x; P[i + 1] = e[1] * x + e[5] * y + e[9] * z + b.p.y; P[i + 2] = e[2] * x + e[6] * y + e[10] * z + b.p.z;
            if (N) { const a = M.rn[i], c = M.rn[i + 1], d = M.rn[i + 2]; N[i] = e[0] * a + e[4] * c + e[8] * d; N[i + 1] = e[1] * a + e[5] * c + e[9] * d; N[i + 2] = e[2] * a + e[6] * c + e[10] * d; }
          }
        }
        pa.needsUpdate = true; if (na) na.needsUpdate = true;
      }
      for (const b of G.bodies) { b.moved = false; if (b.dead) b.gone = true; }
    }
  }

  function clear(all) {
    for (let i = bodies.length - 1; i >= 0; i--) { const b = bodies[i]; if (all || !b.keep) { b.dead = true; b.life = Infinity; b.done?.(); bodies.splice(i, 1); } }
    for (const G of [...groups]) dropGroup(G);
    for (const bt of batches.values()) { bt.list = []; bt.im.count = 0; }
    if (all) broken.clear();
  }
  function trim() { for (const bt of batches.values()) if (!bt.list.length) { bt.im.removeFromParent(); bt.im.geometry.dispose(); bt.im.dispose(); } for (const [k, bt] of [...batches]) if (!bt.list.length) batches.delete(k); }

  return { bodies, chunks, shatter, restore, body, update, clear, trim };
}
