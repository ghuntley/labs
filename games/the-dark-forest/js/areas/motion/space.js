// What stands around the cast: a coarse occupancy grid of the built scenery, used to keep cameras out of
// walls and furniture and to find the seats and tables people touch.

export class Space {
  constructor(cx, cy, cz, r = 9, up = 5, down = 2.5, cell = 0.15) {
    this.c = [cx, cy, cz]; this.r = r; this.cell = cell; this.inv = 1 / cell;
    this.lo = [cx - r, cy - down, cz - r];
    this.n = [Math.ceil(2 * r / cell), Math.ceil((up + down) / cell), Math.ceil(2 * r / cell)];
    this.hi = this.lo.map((v, i) => v + this.n[i] * cell);
    this.g = new Uint8Array(this.n[0] * this.n[1] * this.n[2]); this.sz = this.n[0] * this.n[1];
  }
  covers(x, y, z, m = 4) { return Math.abs(x - this.c[0]) < this.r - m && Math.abs(z - this.c[2]) < this.r - m && y > this.lo[1] && y < this.hi[1] - 0.5; }
  at(x, y, z) {
    const i = Math.floor((x - this.lo[0]) * this.inv), j = Math.floor((y - this.lo[1]) * this.inv), k = Math.floor((z - this.lo[2]) * this.inv), n = this.n;
    return i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? 0 : this.g[i + j * n[0] + k * this.sz];
  }
  put(x, y, z, v) {
    const i = Math.floor((x - this.lo[0]) * this.inv), j = Math.floor((y - this.lo[1]) * this.inv), k = Math.floor((z - this.lo[2]) * this.inv), n = this.n;
    if (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2]) return;
    const o = i + j * n[0] + k * this.sz; if (this.g[o] < v) this.g[o] = v;
  }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, v = 2) {
    const lo = this.lo, hi = this.hi;
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
    if (x1 < lo[0] || y1 < lo[1] || z1 < lo[2] || x0 > hi[0] || y0 > hi[1] || z0 > hi[2]) return;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, s = this.cell * 0.8;
    const len = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(cx - bx, cy - by, cz - bz));
    if (len < s) { this.put((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3, v); return; }
    if (len > s * 40) {
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz); if (nl < 1e-10) return;
      nx /= nl; ny /= nl; nz /= nl;
      // walk the two axes the triangle spans most
      const A = [ax, ay, az], B = [bx, by, bz], C = [cx, cy, cz], N = [nx, ny, nz], an = N.map(Math.abs);
      const w = an[0] > an[1] && an[0] > an[2] ? 0 : an[1] > an[2] ? 1 : 2, p = (w + 1) % 3, q = (w + 2) % 3, d = nx * ax + ny * ay + nz * az;
      const mn = [x0, y0, z0], mx = [x1, y1, z1], st = this.cell * 0.7, P = [0, 0, 0];
      const den = (B[q] - C[q]) * (A[p] - C[p]) + (C[p] - B[p]) * (A[q] - C[q]); if (Math.abs(den) < 1e-12) return;
      for (let a = Math.max(mn[p], lo[p]); a <= Math.min(mx[p], hi[p]) + 1e-6; a += st) for (let b = Math.max(mn[q], lo[q]); b <= Math.min(mx[q], hi[q]) + 1e-6; b += st) {
        const l0 = ((B[q] - C[q]) * (a - C[p]) + (C[p] - B[p]) * (b - C[q])) / den, l1 = ((C[q] - A[q]) * (a - C[p]) + (A[p] - C[p]) * (b - C[q])) / den;
        if (l0 < -0.01 || l1 < -0.01 || l0 + l1 > 1.01) continue;
        P[p] = a; P[q] = b; P[w] = (d - N[p] * a - N[q] * b) / N[w]; this.put(P[0], P[1], P[2], v);
      }
      return;
    }
    const m = Math.ceil(len / s);
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const a = i / m, b = j / m; this.put(ax + ux * a + vx * b, ay + uy * a + vy * b, az + uz * a + vz * b, v); }
  }
  // Distance from a toward b that is clear, starting `skip` metres out. Leaves count after a while.
  clear(a, b, skip = 0.3) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz); if (L < 1e-6) return 0;
    const st = this.cell * 0.6; let leaf = 0;
    for (let t = skip; t <= L; t += st) {
      const u = t / L, c = this.at(a.x + dx * u, a.y + dy * u, a.z + dz * u);
      if (c === 2 || (c === 1 && (leaf += st) > 0.6)) return t;
    }
    return L;
  }
  // How crowded the space right around a point is, 0..1.
  crowd(p, r = 0.25) {
    let n = 0;
    for (const [x, y, z] of NEAR) if (this.at(p.x + x * r, p.y + y * r, p.z + z * r)) n++;
    return n / NEAR.length;
  }
  // Height of the first surface below (x, y, z), or null.
  below(x, y, z, depth = 1.5) { for (let t = 0; t <= depth; t += this.cell * 0.5) if (this.at(x, y - t, z) === 2) return this.lo[1] + (Math.floor((y - t - this.lo[1]) * this.inv) + 0.5) * this.cell; return null; }
}
const NEAR = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// Fill a grid from three.js objects.
export function fill(S, roots, skip, THREE) {
  const M = new THREE.Matrix4(), I = new THREE.Matrix4(), B = new THREE.Box3(), G = new THREE.Box3(new THREE.Vector3(...S.lo), new THREE.Vector3(...S.hi));
  const walk = o => {
    if (!o.visible || skip.has(o) || o.isSkinnedMesh || o.userData.noBlock || o.userData.noBake) return;
    const g = o.geometry;
    if (o.isMesh && g?.attributes.position && !g.isInstancedBufferGeometry) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && !m.transparent && !m.isShaderMaterial && m.visible !== false && m.colorWrite !== false && !m.userData.noBake && m.name !== 'rug') {
        const v = m.name === 'leaf' || m.name === 'petal' || m.userData.spec?.leaf || m.alphaTest > 0 ? 1 : 2;
        if (!g.boundingBox) g.computeBoundingBox();
        const P = g.attributes.position, idx = g.index, cnt = Math.min(idx ? idx.count : P.count, g.drawRange.count), inst = o.isInstancedMesh ? o.count : 1;
        const pa = P.isBufferAttribute && !P.normalized && P.itemSize === 3 ? P.array : null, ia = idx ? idx.array : null;
        for (let q = 0; q < inst; q++) {
          if (o.isInstancedMesh) { o.getMatrixAt(q, I); M.multiplyMatrices(o.matrixWorld, I); } else M.copy(o.matrixWorld);
          B.copy(g.boundingBox).applyMatrix4(M); if (!B.intersectsBox(G)) continue;
          const size = Math.max(B.max.x - B.min.x, B.max.y - B.min.y, B.max.z - B.min.z); if (size < S.cell) continue;
          const E = M.elements, cap = size < 1 ? 600 : 30000, step = 3 * Math.max(1, Math.ceil(cnt / 3 / cap)), T = new Float64Array(9);
          for (let t = 0; t + 2 < cnt; t += step) {
            for (let k = 0; k < 3; k++) {
              const i = ia ? ia[t + k] : t + k, x = pa ? pa[i * 3] : P.getX(i), y = pa ? pa[i * 3 + 1] : P.getY(i), z = pa ? pa[i * 3 + 2] : P.getZ(i);
              T[k * 3] = E[0] * x + E[4] * y + E[8] * z + E[12]; T[k * 3 + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]; T[k * 3 + 2] = E[2] * x + E[6] * y + E[10] * z + E[14];
            }
            S.tri(T[0], T[1], T[2], T[3], T[4], T[5], T[6], T[7], T[8], v);
          }
        }
      }
    }
    for (const c of o.children) walk(c);
  };
  for (const r of roots) if (r) { r.updateMatrixWorld(true); walk(r); }
  return S;
}
