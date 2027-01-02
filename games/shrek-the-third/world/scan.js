// Reads the built set into a coarse top-down map: where the visible floor is, what it is made of and what stands on it.
import * as THREE from '../vendor/three.module.min.js';
import { LIB } from '../gfx/library.js';

export const SURF = { none: 0, hard: 1, unknown: 8, green: 2, earth: 3, sand: 4, soft: 5, wood: 6, water: 7 };
export function surfClass(id, c) {
  if (!id) return SURF.hard;
  if (id === 'grass' || id === 'meadow' || id === 'moss' || id === 'leaves') {
    // vertex-tinted grass may really be a dirt path
    if (c && c[0] > c[1] * 1.15) return c[0] > 0.45 && c[2] > 0.15 ? SURF.sand : SURF.earth;
    return SURF.green;
  }
  if (/sand/.test(id)) return SURF.sand;
  if (/dirt|mud|forest|autumn|gravel|ash|hay|snow/.test(id)) return SURF.earth;
  if (id === 'water') return SURF.water;
  const k = LIB[id]?.k;
  if (k === 'cloth') return SURF.soft;
  if (k === 'wood') return SURF.wood;
  return SURF.hard;
}

// What a vertical face is made of, for deciding whether things may lean on it or be stuck to it.
export const FACE = { none: 0, masonry: 1, timber: 2, other: 3, plain: 4, drape: 5 };
export function faceClass(id, kind) {
  if (!id) return kind === 'cloth' ? FACE.drape : kind === 'metal' || kind === 'glass' ? FACE.other : FACE.plain;
  if (/^bark/.test(id)) return FACE.plain;
  if (id === 'books') return FACE.drape;
  const k = LIB[id]?.k;
  if (id === 'wood_painted' || k === 'wood') return FACE.timber;
  if (k === 'stone' || k === 'polish' || k === 'paint') return FACE.masonry;
  if (k === 'glass' || k === 'metal') return FACE.other;
  return k === 'cloth' ? FACE.drape : FACE.plain;
}

const RANK = [0, 2, 3, 5, 1, 4];
const _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _v = new THREE.Vector3();

export class Scan {
  // ref(x, z) -> expected floor height or null
  constructor(b, cell, ref) {
    this.b = b; this.cell = cell; this.nx = Math.max(1, Math.ceil((b[2] - b[0]) / cell)); this.nz = Math.max(1, Math.ceil((b[3] - b[1]) / cell));
    const n = this.nx * this.nz;
    this.ref = new Float32Array(n).fill(NaN); this.vis = new Float32Array(n).fill(NaN); this.occ = new Uint8Array(n); this.surf = new Uint8Array(n); this.tall = new Uint8Array(n); this.under = new Uint8Array(n); this.face = new Uint8Array(n); this.low = new Float32Array(n).fill(NaN); this.people = [];
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const y = ref(b[0] + (i + 0.5) * cell, b[1] + (j + 0.5) * cell); if (y != null) this.ref[j * this.nx + i] = y; }
    this.tris = 0; this.walls = [];
  }
  idx(x, z) { const i = Math.floor((x - this.b[0]) / this.cell), j = Math.floor((z - this.b[1]) / this.cell); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }

  add(root, kitIds, limit = 600000) {
    root.updateMatrixWorld(true);
    const list = [];
    // crowds and figures, hidden ones too, since they may appear later
    const folk = new Set();
    root.traverse(n => {
      if (!n.isMesh) return;
      const m = Array.isArray(n.material) ? n.material[0] : n.material;
      if (!(n.isSkinnedMesh || m?.userData?.s3shade?.fig || m?.userData?.s3shade?.p?.character || /^crowd/.test(n.name) || m?.name === 'crowd')) return;
      folk.add(n);
      if (n.isInstancedMesh) { for (let i = 0; i < n.count; i++) { n.getMatrixAt(i, _i); if (!_i.elements[0] && !_i.elements[1] && !_i.elements[2]) continue; _m.multiplyMatrices(n.matrixWorld, _i); this.people.push([_m.elements[12], _m.elements[13], _m.elements[14]]); } }
      else { let p = n; while (p.parent && p.parent !== root) p = p.parent; _v.setFromMatrixPosition(p.matrixWorld); this.people.push([_v.x, _v.y, _v.z]); }
    });
    root.traverseVisible(n => {
      if (!n.isMesh || n.isSkinnedMesh || !n.geometry?.attributes?.position || folk.has(n)) return;
      if (n.geometry.isInstancedBufferGeometry) return;
      const u = n.userData; if (u.grass || u.noScan || n.name === 'decal' || n.name === 'decals' || n.name.startsWith('decal:')) return;
      for (let p = n; p && p !== root; p = p.parent) if (p.userData.grass || p.userData.noScan || p.name?.startsWith('backdrop:')) return;
      const m = Array.isArray(n.material) ? n.material[0] : n.material; if (!m || m.visible === false) return;
      if (m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial || m.blending !== THREE.NormalBlending) return;
      list.push(n);
    });
    for (const n of list) {
      if (this.tris > limit) break;
      const g = n.geometry, m = Array.isArray(n.material) ? n.material[0] : n.material;
      if (!g.boundingBox) g.computeBoundingBox();
      const kind = m.userData?.s3shade?.p?.kind, lib = m.userData?.lib;
      const leafy = m.name === 'leaf' || m.alphaTest > 0 || kind === 'foliage' || lib === 'leaves';
      const info = { g, face: faceClass(lib, kind), cls: !lib ? (kind === 'cloth' ? SURF.soft : SURF.unknown) : surfClass(lib), lib: m.userData?.lib, leafy, kit: m.userData?.kit && g.attributes.s3m ? kitIds : null, terrain: n.userData.terrain ? n.userData : null };
      if (n.isInstancedMesh) {
        for (let i = 0; i < n.count; i++) { n.getMatrixAt(i, _i); _m.multiplyMatrices(n.matrixWorld, _i); this.mesh(info, _m, true); }
      } else this.mesh(info, n.matrixWorld, false);
    }
    return this;
  }

  mesh(info, M, inst) {
    const { g } = info, bb = g.boundingBox, e = M.elements, b = this.b;
    // reject meshes wholly outside
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let k = 0; k < 8; k++) { _v.set(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).applyMatrix4(M); x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); z0 = Math.min(z0, _v.z); z1 = Math.max(z1, _v.z); }
    if (x1 < b[0] || x0 > b[2] || z1 < b[1] || z0 > b[3]) return;
    const P = g.attributes.position, I = g.index, C = g.attributes.color, K = info.kit ? g.attributes.s3m : null;
    const cnt = I ? I.count : P.count, ia = I ? I.array : null;
    const fast = !P.isInterleavedBufferAttribute && P.array instanceof Float32Array && P.itemSize === 3 ? P.array : null;
    const W = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = fast ? fast[i * 3] : P.getX(i), y = fast ? fast[i * 3 + 1] : P.getY(i), z = fast ? fast[i * 3 + 2] : P.getZ(i);
      W[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const stride = inst && cnt > 3000 ? 6 : 3;
    const col = [0, 0, 0];
    for (let t = 0; t + 2 < cnt; t += stride) {
      const a = ia ? ia[t] : t, c = ia ? ia[t + 1] : t + 1, d = ia ? ia[t + 2] : t + 2;
      let cls = info.cls; this.fc = info.face;
      if (K) { const id = info.kit[K.array[a * 4]]; cls = surfClass(id); this.fc = faceClass(id); }
      else if (C && cls === SURF.green) { col[0] = C.getX(a); col[1] = C.getY(a); col[2] = C.getZ(a); cls = surfClass(info.lib, col); }
      this.tri(W, a * 3, c * 3, d * 3, cls, info);
    }
    this.tris += cnt / 3;
  }

  tri(W, a, c, d, cls, info) {
    const ax = W[a], ay = W[a + 1], az = W[a + 2], bx = W[c], by = W[c + 1], bz = W[c + 2], cx = W[d], cy = W[d + 1], cz = W[d + 2];
    const cell = this.cell, ox = this.b[0], oz = this.b[1];
    const minx = Math.min(ax, bx, cx), maxx = Math.max(ax, bx, cx), minz = Math.min(az, bz, cz), maxz = Math.max(az, bz, cz);
    let i0 = Math.floor((minx - ox) / cell), i1 = Math.floor((maxx - ox) / cell), j0 = Math.floor((minz - oz) / cell), j1 = Math.floor((maxz - oz) / cell);
    if (i1 < 0 || j1 < 0 || i0 >= this.nx || j0 >= this.nz) return;
    i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(this.nx - 1, i1); j1 = Math.min(this.nz - 1, j1);
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz); if (nl < 1e-9) return;
    const up = Math.abs(ny / nl), miny = Math.min(ay, by, cy), maxy = Math.max(ay, by, cy);
    if (up > 0.6 && !info.leafy) {
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-10) return;
      let any = false;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = ox + (i + 0.5) * cell, z = oz + (j + 0.5) * cell;
        const w0 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, w1 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        any = true; this.floorHit(j * this.nx + i, w0 * ay + w1 * by + w2 * cy, info.terrain ? surfClass(info.terrain.matAt(x, z)) : cls);
      }
      if (!any && i0 === i1 && j0 === j1) { const k = j0 * this.nx + i0, r = this.ref[k], y = (ay + by + cy) / 3; if (y > r + 0.12 && y < r + 1.8) this.occ[k] = 1; }
      return;
    }
    // steep faces and foliage block the cells they pass through
    if (!info.leafy && up < 0.2 && nl > 0.3 && this.walls.length < 20000 && (maxy - miny > 0.3 || Math.max(maxx - minx, maxz - minz) > 0.5)) this.walls.push([ax, ay, az, bx, by, bz, cx, cy, cz, nx / nl, nz / nl, this.fc]);
    const steps = Math.min(200, Math.ceil(Math.max(maxx - minx, maxz - minz) / (cell * 0.7)));
    const mark = (x, z, lo, hi) => { const k = this.idx(x, z); if (k < 0) return; const r = this.ref[k]; if (r !== r) return; if (hi > r + 0.25 && lo < r + 1.6) this.occ[k] = 1; if (!info.leafy) { if (hi > r + 1.0 && lo < r + 0.6) this.tall[k] |= 1; if (hi > r + 2.0 && lo < r + 1.6) this.tall[k] |= 2; if (hi > r + 1.5 && lo < r + 1.9) { const f = this.face[k]; if (RANK[this.fc] > RANK[f]) this.face[k] = this.fc; } } };
    if (steps <= 1) { mark((ax + bx + cx) / 3, (az + bz + cz) / 3, miny, maxy); return; }
    const edge = (px, py, pz, qx, qy, qz) => { const n = Math.min(400, Math.ceil(Math.hypot(qx - px, qz - pz) / (cell * 0.7))); for (let s = 0; s <= n; s++) { const t = n ? s / n : 0; mark(px + (qx - px) * t, pz + (qz - pz) * t, miny, maxy); } };
    edge(ax, ay, az, bx, by, bz); edge(bx, by, bz, cx, cy, cz); edge(cx, cy, cz, ax, ay, az);
  }
  floorHit(k, y, cls) {
    const r = this.ref[k]; if (r !== r) return;
    if (y < r - 0.45) { this.under[k] = 1; if (!(this.low[k] >= y)) this.low[k] = y; return; }
    if (y <= r + 0.3) { if (!(this.vis[k] >= y)) { this.vis[k] = y; this.surf[k] = cls; } }
    else if (y < r + 2.2) this.occ[k] = 1;
  }
}
