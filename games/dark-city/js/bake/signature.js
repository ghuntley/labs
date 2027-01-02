// A coarse fingerprint of where a set's large surfaces are, to tell whether a bake still fits.
// Shared by the capture tool and the game.

export const SIG = 12;

// Collects surface area per cell of a SIG^3 grid over bounds, in three orientations.
export function signature(meshes, b) {
  const acc = new Float32Array(SIG * SIG * SIG * 3);
  const sx = SIG / Math.max(0.1, b[3] - b[0]), sy = SIG / Math.max(0.1, b[4] - b[1]), sz = SIG / Math.max(0.1, b[5] - b[2]);
  for (const o of meshes) {
    const g = o.geometry, P = g?.attributes?.position; if (!P || o.isInstancedMesh || o.isSkinnedMesh) continue;
    const I = g.index?.array, n = (I ? I.length : P.count) / 3 | 0; if (!n) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox, e = o.matrixWorld.elements, sc = Math.hypot(e[0], e[1], e[2]);
    if (Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) * sc < 1.2) continue;
    const step = Math.max(1, Math.ceil(n / 6000));
    const A = P.array, st = P.isInterleavedBufferAttribute ? P.data.stride : 3, of = P.isInterleavedBufferAttribute ? P.offset : 0;
    const plain = !P.normalized && (A instanceof Float32Array);
    const get = (i, out) => {
      const x = plain ? A[i * st + of] : P.getX(i), y = plain ? A[i * st + of + 1] : P.getY(i), z = plain ? A[i * st + of + 2] : P.getZ(i);
      out[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    };
    for (let t = 0; t < n; t += step) {
      get(I ? I[t * 3] : t * 3, _a); get(I ? I[t * 3 + 1] : t * 3 + 1, _b); get(I ? I[t * 3 + 2] : t * 3 + 2, _c);
      const ux = _b[0] - _a[0], uy = _b[1] - _a[1], uz = _b[2] - _a[2], vx = _c[0] - _a[0], vy = _c[1] - _a[1], vz = _c[2] - _a[2];
      const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx), ar = Math.hypot(nx, ny, nz) / 2;
      if (ar < 1e-4) continue;
      const ax = nx > ny ? (nx > nz ? 0 : 2) : (ny > nz ? 1 : 2);
      // spread the area over points laid evenly across the triangle
      const span = Math.max(Math.abs(ux) * sx + Math.abs(uy) * sy + Math.abs(uz) * sz, Math.abs(vx) * sx + Math.abs(vy) * sy + Math.abs(vz) * sz);
      const m = Math.min(400, Math.max(1, Math.ceil(span * span * 2))), w = ar * step / m;
      for (let i = 0; i < m; i++) {
        let s = m === 1 ? 1 / 3 : (i + 0.5) / m, r = m === 1 ? 1 / 3 : (i * 0.618034 + 0.31) % 1;
        if (s + r > 1) { s = 1 - s; r = 1 - r; }
        const fx = (_a[0] + ux * s + vx * r - b[0]) * sx - 0.5, fy = (_a[1] + uy * s + vy * r - b[1]) * sy - 0.5, fz = (_a[2] + uz * s + vz * r - b[2]) * sz - 0.5;
        if (fx < -1.5 || fy < -1.5 || fz < -1.5 || fx > SIG + 0.5 || fy > SIG + 0.5 || fz > SIG + 0.5) continue;
        const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz), tx = fx - x0, ty = fy - y0, tz = fz - z0;
        for (let c = 0; c < 8; c++) { // shared among neighbours, so a wall on a border does not flicker between cells
          const X = c & 1, Y = (c >> 1) & 1, Z = c >> 2;
          acc[((cl(z0 + Z) * SIG + cl(y0 + Y)) * SIG + cl(x0 + X)) * 3 + ax] += w * (X ? tx : 1 - tx) * (Y ? ty : 1 - ty) * (Z ? tz : 1 - tz);
        }
      }
    }
  }
  // relative to the typical filled cell, so that tessellation and tier hardly matter
  const cellA = 1 / (sx * sz), out = new Uint8Array(acc.length);
  for (let i = 0; i < acc.length; i++) out[i] = Math.round(Math.sqrt(Math.min(1.5, acc[i] / cellA) / 1.5) * 255);
  return out;
}
const _a = [0, 0, 0], _b = [0, 0, 0], _c = [0, 0, 0];
const cl = v => (v < 0 ? 0 : v >= SIG ? SIG - 1 : v);

// Softens a signature by half a cell so that small shifts do not count.
function soften(a) {
  let src = Float32Array.from(a);
  for (const st of [3, 3 * SIG, 3 * SIG * SIG]) {
    const dst = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) {
      const c = ((i / st) | 0) % SIG;
      dst[i] = src[i] * 0.5 + src[c > 0 ? i - st : i] * 0.25 + src[c < SIG - 1 ? i + st : i] * 0.25;
    }
    src = dst;
  }
  return src;
}

// 0..1 agreement between two signatures: the share of surface both have in the same place.
export function agree(a, b) {
  if (!a || !b || a.length !== b.length) return 1;
  const p = soften(a), q = soften(b); let lo = 0, hi = 0, lo2 = 0, hi2 = 0;
  for (let i = 0; i < p.length; i += 3) {
    let s = 0, t = 0;
    for (let k = 0; k < 3; k++) { lo += Math.min(p[i + k], q[i + k]); hi += Math.max(p[i + k], q[i + k]); s += p[i + k]; t += q[i + k]; }
    lo2 += Math.min(s, t); hi2 += Math.max(s, t);
  }
  return hi > 0 ? 0.5 * lo / hi + 0.5 * lo2 / hi2 : 1;
}

// The meshes a signature is taken from.
export function solidMeshes(root) {
  const out = [];
  const visit = o => {
    const u = o.userData || {};
    if (u.fx || u.figure || u.noBake || u.city) return;
    if (o.isMesh && o.visible && !o.isSkinnedMesh) { const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && !m.transparent && !m.isShaderMaterial && !m.isMeshBasicMaterial && !m.userData?.city) out.push(o); }
    for (const c of o.children) visit(c);
  };
  visit(root); return out;
}
