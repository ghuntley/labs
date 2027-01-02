// The real surfaces of a built set, gathered around one body so that rays against them are cheap.
import * as THREE from '../vendor/three.js';

const box = new THREE.Box3(), M = new THREE.Matrix4(), I4 = new THREE.Matrix4(), S3 = new THREE.Vector3();

function solidLook(m) {
  if (!m) return false;
  if (Array.isArray(m)) return m.some(solidLook);
  if (m.visible === false || m.colorWrite === false || m.blending === THREE.AdditiveBlending || m.blending === THREE.MultiplyBlending) return false;
  if (m.transparent && (m.opacity < 0.5 || m.depthWrite === false)) return false;
  if (m.isShaderMaterial && !m.userData?.solid) return false;
  if (m.wireframe || m.userData?.noContact) return false;
  return true;
}

// Panes a back can lean on, though hands and eyes pass them by.
const clear = m => !!m && !Array.isArray(m) && m.visible !== false && m.transparent && m.blending !== THREE.AdditiveBlending && !m.isShaderMaterial;
const pane = m => clear(m) && /glass|pane|window/i.test(m.name || '');
// When a hand is sent to glass by name, any clear sheet will do.
const sheet = m => clear(m) && !m.map && m.opacity > 0.01;

// Every mesh under `root` a body could rest on.
export class Surfaces {
  // `street` is the city's furniture ({ list: [{ x, y, z, yaw, K }] }), whose instances follow the camera.
  constructor(root, skip = [], street = null) {
    this.street = street?.list || [];
    this.root = root; this.list = []; this.props = []; this.loose = []; this.panes = []; this.sheets = []; this.skip = new Set(skip.filter(Boolean)); this.budget = Infinity;
    this.scan();
  }
  scan() {
    this.list.length = 0; this.props.length = 0; this.loose.length = 0; this.panes.length = 0; this.sheets.length = 0;
    this.root.updateMatrixWorld(true);
    const walk = (o, moving) => {
      const u = o.userData;
      if (u.figure || u.noContact || u.cast || u.fx || this.skip.has(o) || o.name === 'crowd' || o.name === 'prop_contact') return;
      moving = moving || !!u.dynamic;
      if (u.seats || u.anchors) this.props.push(o);
      const g = o.geometry, A = g?.attributes?.position;
      if (o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && A && (A.array || A.data?.array) && solidLook(o.material) && !u.noBake && !u.decal && o.frustumCulled !== false) {
        if (!g.boundingBox) g.computeBoundingBox();
        if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); if (o.boundingBox && !o.boundingBox.isEmpty()) this.list.push({ o, moving, b: o.boundingBox.clone().applyMatrix4(o.matrixWorld) }); }
        else if (!g.boundingBox.isEmpty()) this.list.push({ o, moving, b: g.boundingBox.clone().applyMatrix4(o.matrixWorld) });
      } else if (o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && A && (A.array || A.data?.array) && !u.noBake && !u.decal) {
        // copies a set moves about itself, and window glass, are looked at only when asked for
        if (o.isInstancedMesh && u.dynamic && o.count <= 1500 && solidLook(o.material)) { if (!g.boundingBox) g.computeBoundingBox(); if (g.boundingBox.getSize(S3).length() > 0.5) this.loose.push(o); }
        else if (!o.isInstancedMesh && (pane(o.material) || sheet(o.material))) {
          if (!g.boundingBox) g.computeBoundingBox();
          if (!g.boundingBox.isEmpty()) { const e = { o, b: g.boundingBox.clone().applyMatrix4(o.matrixWorld) }; this.sheets.push(e); if (pane(o.material)) this.panes.push(e); }
        }
      }
      for (const c of o.children) walk(c, moving);
    };
    walk(this.root, false);
    return this;
  }
  shown(o) { for (; o && o !== this.root; o = o.parent) if (!o.visible) return false; return !!o; }

  // Triangles inside a world box, in world space. `more` adds 'loose' copies, 'panes' or any 'glass'.
  patch(cx, cy, cz, rx, ry, rz, only = null, more = null) {
    const P = new Patch(cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz);
    if (only) { only.updateWorldMatrix(true, true); only.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position && !o.userData.fx && solidLook(o.material)) this.take(P, o); }); return P.done(); }
    for (const e of this.list) {
      if (e.moving) { const g = e.o.geometry; e.o.updateWorldMatrix(true, false); e.b.copy(e.o.isInstancedMesh ? e.o.boundingBox : g.boundingBox).applyMatrix4(e.o.matrixWorld); }
      const b = e.b;
      if (b.max.x < P.x0 || b.min.x > P.x1 || b.max.y < P.y0 || b.min.y > P.y1 || b.max.z < P.z0 || b.min.z > P.z1) continue;
      if (!this.shown(e.o)) continue;
      if (!e.moving) this.take(P, e.o, e); else { const n0 = P.n; this.take(P, e.o, e); if (P.n > n0) P.moving = true; }
    }
    if (more === 'loose') for (const o of this.loose) if (this.shown(o)) { o.updateWorldMatrix(true, false); this.take(P, o); }
    if (more === 'panes' || more === 'glass') for (const e of more === 'glass' ? this.sheets : this.panes) {
      const b = e.b; if (b.max.x < P.x0 || b.min.x > P.x1 || b.max.y < P.y0 || b.min.y > P.y1 || b.max.z < P.z0 || b.min.z > P.z1 || !this.shown(e.o)) continue;
      this.take(P, e.o, e);
    }
    for (const it of this.street) {
      if (Math.abs(it.x - cx) > rx + 2 || Math.abs(it.z - cz) > rz + 2 || Math.abs(it.y - cy) > 4 || it.hide >= 1) continue;
      const g = (it.K?.hi || it.K?.lo)?.mesh?.geometry, A = g?.attributes?.position; if (!A || !(A.array || A.data?.array)) continue;
      P.add(g, M.makeRotationY(it.yaw || 0).setPosition(it.x, it.y, it.z));
    }
    return P.done();
  }
  take(P, o, e) {
    const g = o.geometry;
    if (o.isInstancedMesh) {
      if (!g.boundingBox) g.computeBoundingBox();
      const gb = g.boundingBox, reach = Math.hypot(Math.max(-gb.min.x, gb.max.x), Math.max(-gb.min.y, gb.max.y), Math.max(-gb.min.z, gb.max.z));
      for (let i = 0; i < Math.min(o.count, 4000); i++) {
        o.getMatrixAt(i, I4); M.multiplyMatrices(o.matrixWorld, I4);
        const q = M.elements, r = reach * Math.max(Math.hypot(q[0], q[1], q[2]), Math.hypot(q[4], q[5], q[6]), Math.hypot(q[8], q[9], q[10]));
        if (r < 0.01 || q[12] + r < P.x0 || q[12] - r > P.x1 || q[13] + r < P.y0 || q[13] - r > P.y1 || q[14] + r < P.z0 || q[14] - r > P.z1) continue;
        box.copy(g.boundingBox).applyMatrix4(M);
        if (box.max.x < P.x0 || box.min.x > P.x1 || box.max.y < P.y0 || box.min.y > P.y1 || box.max.z < P.z0 || box.min.z > P.z1) continue;
        P.add(g, M);
      }
      return;
    }
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    // a large merged mesh is sorted into columns once, so that later looks near one body skip the rest
    if (e && !e.moving && tris > 3000) { const G = e.grid ||= gridOf(g, o.matrixWorld, e.b); if (G) { P.add(g, o.matrixWorld, G); return; } }
    P.add(g, o.matrixWorld);
  }
  // Props with seats or anchors near a point.
  near(x, y, z, r) {
    const out = [];
    for (const o of this.props) {
      const e = o.matrixWorld.elements, d = Math.hypot(e[12] - x, e[14] - z);
      if (d < r + 1.5 && Math.abs(e[13] - y) < 2.5 && this.shown(o)) out.push(o);
    }
    return out;
  }
}

const flat = A => (!A.isInterleavedBufferAttribute && !A.normalized && A.itemSize === 3 ? A.array : null);

// Sorts the triangles of a large mesh into columns over the ground.
function gridOf(g, m, b) {
  const A = g.attributes.position, F = flat(A); if (!F) return null;
  const I = g.index ? g.index.array : null, e = m.elements, count = I ? I.length : A.count;
  const start = g.drawRange?.start || 0, end = Math.min(count, start + (g.drawRange?.count ?? Infinity));
  const w = b.max.x - b.min.x, d = b.max.z - b.min.z, cell = Math.max(1.5, Math.max(w, d) / 64);
  const nx = Math.max(1, Math.ceil(w / cell)), nz = Math.max(1, Math.ceil(d / cell)), x0 = b.min.x, z0 = b.min.z;
  const n = Math.floor((end - start) / 3), span = new Int32Array(n * 4), cnt = new Int32Array(nx * nz + 1), big = [];
  for (let t = 0; t < n; t++) {
    let ax = Infinity, bx = -Infinity, az = Infinity, bz = -Infinity;
    for (let k = 0; k < 3; k++) {
      const j = (I ? I[start + t * 3 + k] : start + t * 3 + k) * 3, x = F[j], y = F[j + 1], z = F[j + 2];
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (X < ax) ax = X; if (X > bx) bx = X; if (Z < az) az = Z; if (Z > bz) bz = Z;
    }
    const i0 = Math.min(nx - 1, Math.max(0, Math.floor((ax - x0) / cell))), i1 = Math.min(nx - 1, Math.max(0, Math.floor((bx - x0) / cell)));
    const k0 = Math.min(nz - 1, Math.max(0, Math.floor((az - z0) / cell))), k1 = Math.min(nz - 1, Math.max(0, Math.floor((bz - z0) / cell)));
    if ((i1 - i0 + 1) * (k1 - k0 + 1) > 16) { big.push(start + t * 3); span[t * 4] = -1; continue; }
    span[t * 4] = i0; span[t * 4 + 1] = i1; span[t * 4 + 2] = k0; span[t * 4 + 3] = k1;
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) cnt[i * nz + k + 1]++;
  }
  for (let i = 0; i < nx * nz; i++) cnt[i + 1] += cnt[i];
  const list = new Int32Array(cnt[nx * nz]), fill = cnt.slice(0, nx * nz);
  for (let t = 0; t < n; t++) {
    if (span[t * 4] < 0) continue;
    for (let i = span[t * 4]; i <= span[t * 4 + 1]; i++) for (let k = span[t * 4 + 2]; k <= span[t * 4 + 3]; k++) list[fill[i * nz + k]++] = start + t * 3;
  }
  return { cell, nx, nz, x0, z0, cnt, list, big, mark: new Uint32Array(n), start, stamp: 0 };
}

const CELL = 0.25;
export class Patch {
  constructor(x0, y0, z0, x1, y1, z1) { this.x0 = x0; this.y0 = y0; this.z0 = z0; this.x1 = x1; this.y1 = y1; this.z1 = z1; this.t = new Float32Array(9 * 512); this.n = 0; this.hit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 }; }
  add(g, m, G) {
    const A = g.attributes.position, idx = g.index, e = m.elements;
    const count = idx ? idx.count : A.count, start = g.drawRange?.start || 0, end = Math.min(count, start + (g.drawRange?.count ?? Infinity));
    const I = idx ? idx.array : null, F = flat(A), v = this.v ||= new Float32Array(9);
    const m0 = e[0], m1 = e[1], m2 = e[2], m4 = e[4], m5 = e[5], m6 = e[6], m8 = e[8], m9 = e[9], m10 = e[10], m12 = e[12], m13 = e[13], m14 = e[14];
    const { x0, y0, z0, x1, y1, z1 } = this;
    const one = i => {
      for (let k = 0; k < 3; k++) {
        const j = I ? I[i + k] : i + k; let x, y, z;
        if (F) { x = F[j * 3]; y = F[j * 3 + 1]; z = F[j * 3 + 2]; } else { x = A.getX(j); y = A.getY(j); z = A.getZ(j); }
        v[k * 3] = m0 * x + m4 * y + m8 * z + m12; v[k * 3 + 1] = m1 * x + m5 * y + m9 * z + m13; v[k * 3 + 2] = m2 * x + m6 * y + m10 * z + m14;
      }
      if ((v[0] < x0 && v[3] < x0 && v[6] < x0) || (v[0] > x1 && v[3] > x1 && v[6] > x1)) return;
      if ((v[1] < y0 && v[4] < y0 && v[7] < y0) || (v[1] > y1 && v[4] > y1 && v[7] > y1)) return;
      if ((v[2] < z0 && v[5] < z0 && v[8] < z0) || (v[2] > z1 && v[5] > z1 && v[8] > z1)) return;
      if ((this.n + 1) * 9 > this.t.length) { const t = new Float32Array(this.t.length * 2); t.set(this.t); this.t = t; }
      const o = this.n++ * 9, t = this.t; for (let k = 0; k < 9; k++) t[o + k] = v[k];
    };
    if (!G) { for (let i = start; i + 2 < end; i += 3) one(i); return; }
    const st = ++G.stamp, c = (q, o, n) => Math.min(n - 1, Math.max(0, Math.floor((q - o) / G.cell)));
    const i0 = c(x0, G.x0, G.nx), i1 = c(x1, G.x0, G.nx), k0 = c(z0, G.z0, G.nz), k1 = c(z1, G.z0, G.nz);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const q = i * G.nz + k;
      for (let r = G.cnt[q]; r < G.cnt[q + 1]; r++) { const at = G.list[r], t = (at - G.start) / 3; if (G.mark[t] === st) continue; G.mark[t] = st; one(at); }
    }
    for (const at of G.big) one(at);
  }
  // Sorts triangles into columns over the ground.
  done() {
    const nx = this.nx = Math.max(1, Math.ceil((this.x1 - this.x0) / CELL)), nz = this.nz = Math.max(1, Math.ceil((this.z1 - this.z0) / CELL));
    const t = this.t, n = this.n, span = new Int32Array(n * 4), cnt = this.cnt = new Int32Array(nx * nz + 1);
    for (let i = 0; i < n; i++) {
      const o = i * 9;
      const a = span[i * 4] = this.cx(Math.min(t[o], t[o + 3], t[o + 6])), b = span[i * 4 + 1] = this.cx(Math.max(t[o], t[o + 3], t[o + 6]));
      const c = span[i * 4 + 2] = this.cz(Math.min(t[o + 2], t[o + 5], t[o + 8])), d = span[i * 4 + 3] = this.cz(Math.max(t[o + 2], t[o + 5], t[o + 8]));
      for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) cnt[x * nz + z + 1]++;
    }
    for (let i = 0; i < nx * nz; i++) cnt[i + 1] += cnt[i];
    const list = this.list = new Int32Array(cnt[nx * nz]), fill = cnt.slice(0, nx * nz);
    for (let i = 0; i < n; i++) for (let x = span[i * 4]; x <= span[i * 4 + 1]; x++) for (let z = span[i * 4 + 2]; z <= span[i * 4 + 3]; z++) list[fill[x * nz + z]++] = i;
    this.mark = new Uint32Array(n); this.stamp = 0;
    return this;
  }
  cx(x) { return Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.x0) / CELL))); }
  cz(z) { return Math.min(this.nz - 1, Math.max(0, Math.floor((z - this.z0) / CELL))); }

  // First surface along a ray, from either side. The normal faces the ray. Returns this.hit or null.
  ray(ox, oy, oz, dx, dy, dz, max) {
    const t = this.t, ex = ox + dx * max, ez = oz + dz * max, st = ++this.stamp;
    let best = max, bi = -1;
    const a = this.cx(Math.min(ox, ex)), b = this.cx(Math.max(ox, ex)), c = this.cz(Math.min(oz, ez)), d = this.cz(Math.max(oz, ez));
    for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) {
      const cell = x * this.nz + z;
      for (let q = this.cnt[cell]; q < this.cnt[cell + 1]; q++) {
        const i = this.list[q]; if (this.mark[i] === st) continue; this.mark[i] = st;
        const o = i * 9, ax = t[o], ay = t[o + 1], az = t[o + 2];
        const e1x = t[o + 3] - ax, e1y = t[o + 4] - ay, e1z = t[o + 5] - az, e2x = t[o + 6] - ax, e2y = t[o + 7] - ay, e2z = t[o + 8] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-10 && det < 1e-10) continue;
        const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const h = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (h >= 0 && h < best) { best = h; bi = i; }
      }
    }
    if (bi < 0) return null;
    const o = bi * 9, H = this.hit;
    const e1x = t[o + 3] - t[o], e1y = t[o + 4] - t[o + 1], e1z = t[o + 5] - t[o + 2], e2x = t[o + 6] - t[o], e2y = t[o + 7] - t[o + 1], e2z = t[o + 8] - t[o + 2];
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = (Math.hypot(nx, ny, nz) || 1) * (nx * dx + ny * dy + nz * dz > 0 ? -1 : 1);
    H.t = best; H.x = ox + dx * best; H.y = oy + dy * best; H.z = oz + dz * best; H.nx = nx / l; H.ny = ny / l; H.nz = nz / l;
    return H;
  }
  // Height of the highest surface under (x, z) between `top` and `bottom`, or null.
  down(x, z, top, bottom) { const h = this.ray(x, top, z, 0, -1, 0, top - bottom); return h ? h.y : null; }
}
