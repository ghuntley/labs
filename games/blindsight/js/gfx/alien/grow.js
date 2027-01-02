// Geometry grown at load time over the sculpted passages: lifted leaves, ribs, strands, dashes.
import * as THREE from '../three.js';

export class Soup {
  constructor() { this.p = []; this.m = []; this.l = []; this.i = []; this.n = 0; }
  v(x, y, z, m, l = 0) { this.p.push(x, y, z); this.m.push(m[0], m[1], m[2], m[3]); this.l.push(l); return this.n++; }
  // rows x cols grid; f(u, v, out) fills out = [x,y,z,m0,m1,m2,m3]
  grid(nu, nv, f, flip = false, both = false, toward = null) {
    const o = this.n, q = [0, 0, 0, 0, 0, 1, 1, 0], m = [0, 0, 0, 0];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { f(i / nu, j / nv, q); m[0] = q[3]; m[1] = q[4]; m[2] = q[5]; m[3] = q[6]; this.v(q[0], q[1], q[2], m, q[7]); }
    const w = nv + 1;
    if (toward) { // face the given point
      let acc = 0; const P = this.p;
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = (o + i * w + j) * 3, b = a + w * 3, c = b + 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        acc += (uy * vz - uz * vy) * (toward.x - P[a]) + (uz * vx - ux * vz) * (toward.y - P[a + 1]) + (ux * vy - uy * vx) * (toward.z - P[a + 2]);
      }
      flip = acc < 0;
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = o + i * w + j, b = a + w, c = b + 1, d = a + 1;
      if (flip) this.i.push(a, c, b, a, d, c); else this.i.push(a, b, c, a, c, d);
    }
    if (both) {
      const o2 = this.n, cnt = (nu + 1) * w;
      for (let k = 0; k < cnt * 3; k++) this.p.push(this.p[o * 3 + k]);
      for (let k = 0; k < cnt * 4; k++) this.m.push(this.m[o * 4 + k]);
      for (let k = 0; k < cnt; k++) this.l.push(this.l[o + k]);
      this.n += cnt;
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o2 + i * w + j, b = a + w, c = b + 1, d = a + 1; if (flip) this.i.push(a, b, c, a, c, d); else this.i.push(a, c, b, a, d, c); }
    }
  }
  // A tube through points; rad(t, a) gives the radius.
  tube(pts, seg, rad, mask, lam = 0) {
    const n = pts.length, T = [], N = [], B = [];
    for (let i = 0; i < n; i++) T.push(new THREE.Vector3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize());
    let nn = Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < n; i++) { nn = nn.clone().addScaledVector(T[i], -nn.dot(T[i])).normalize(); N.push(nn); B.push(new THREE.Vector3().crossVectors(T[i], nn)); }
    const o = this.n;
    this.grid(n - 1, seg, (u, v, q) => {
      const i = Math.round(u * (n - 1)), a = v * Math.PI * 2, r = rad(u, a), c = Math.cos(a) * r, s = Math.sin(a) * r, P = pts[i];
      q[0] = P.x + N[i].x * c + B[i].x * s; q[1] = P.y + N[i].y * c + B[i].y * s; q[2] = P.z + N[i].z * c + B[i].z * s;
      const k = mask(u, a); q[3] = k[0]; q[4] = k[1]; q[5] = k[2]; q[6] = k[3]; q[7] = lam + u * n * 0.15 + Math.sin(a) * 0.1;
    }, true);
    return o;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aM', new THREE.BufferAttribute(Uint8Array.from(this.m, x => Math.max(0, Math.min(255, Math.round(x * 255)))), 4, true));
    g.setAttribute('aTan', new THREE.BufferAttribute(new Uint8Array(this.n), 1, true));
    g.setAttribute('aLam', new THREE.Float32BufferAttribute(this.l, 1));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.setAttribute('aGrad', new THREE.BufferAttribute(gradient(g.attributes.position.array, g.index.array, g.attributes.aLam.array), 3));
    g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Finds the wall of the drawn shell along rays from inside.
export function probe(P, N) {
  const cell = 2, map = new Map(), key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (let i = 0; i < P.length; i += 3) {
    const k = key(Math.floor(P[i] / cell), Math.floor(P[i + 1] / cell), Math.floor(P[i + 2] / cell));
    let l = map.get(k); if (!l) map.set(k, l = []); l.push(i);
  }
  return (o, d, far = 8) => {
    // march until a vertex lies close to the ray
    for (let t = 0.5; t < far; t += 0.4) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; let best = -1, bd = 0.45 * 0.45;
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const l = map.get(key(cx + a, cy + b, cz + c)); if (!l) continue;
        for (const i of l) {
          const rx = P[i] - o.x, ry = P[i + 1] - o.y, rz = P[i + 2] - o.z, s = rx * d.x + ry * d.y + rz * d.z;
          if (s < t - 0.6 || s > t + 0.6) continue;
          const e = rx * rx + ry * ry + rz * rz - s * s; if (e < bd) { bd = e; best = i; }
        }
      }
      if (best >= 0) { const s = (P[best] - o.x) * d.x + (P[best + 1] - o.y) * d.y + (P[best + 2] - o.z) * d.z; return { i: best / 3, t: s, p: o.clone().addScaledVector(d, s), n: new THREE.Vector3(N[best], N[best + 1], N[best + 2]) }; }
    }
    return null;
  };
}

// Per-vertex gradient of a scalar carried on the mesh.
export function gradient(P, I, F) {
  const G = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l2 = nx * nx + ny * ny + nz * nz; if (l2 < 1e-14) continue;
    const f1 = F[b] - F[a], f2 = F[c] - F[a], w = 1 / Math.sqrt(l2);
    // (f1 (n x v) + f2 (u x n)) / |n|^2, weighted by area
    const gx = (f1 * (ny * vz - nz * vy) + f2 * (uy * nz - uz * ny)) * w, gy = (f1 * (nz * vx - nx * vz) + f2 * (uz * nx - ux * nz)) * w, gz = (f1 * (nx * vy - ny * vx) + f2 * (ux * ny - uy * nx)) * w;
    for (const i of [a, b, c]) { G[i * 3] += gx; G[i * 3 + 1] += gy; G[i * 3 + 2] += gz; }
  }
  const W = new Float32Array(P.length / 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const l = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); W[I[t]] += l; W[I[t + 1]] += l; W[I[t + 2]] += l;
  }
  for (let i = 0; i < W.length; i++) { const k = 1 / (W[i] || 1); G[i * 3] *= k; G[i * 3 + 1] *= k; G[i * 3 + 2] *= k; }
  return G;
}
