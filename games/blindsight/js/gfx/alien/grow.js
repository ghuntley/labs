// Geometry grown at load time over the sculpted passages: lifted leaves, ribs, strands, dashes.
import * as THREE from '../three.js';

export class Soup {
  constructor() { this.p = []; this.m = []; this.i = []; this.n = 0; }
  v(x, y, z, m) { this.p.push(x, y, z); this.m.push(m[0], m[1], m[2], m[3]); return this.n++; }
  // rows x cols grid; f(u, v, out) fills out = [x,y,z,m0,m1,m2,m3]
  grid(nu, nv, f, flip = false, both = false) {
    const o = this.n, q = [0, 0, 0, 0, 0, 1, 1], m = [0, 0, 0, 0];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { f(i / nu, j / nv, q); m[0] = q[3]; m[1] = q[4]; m[2] = q[5]; m[3] = q[6]; this.v(q[0], q[1], q[2], m); }
    const w = nv + 1;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = o + i * w + j, b = a + w, c = b + 1, d = a + 1;
      if (flip) this.i.push(a, c, b, a, d, c); else this.i.push(a, b, c, a, c, d);
    }
    if (both) {
      const o2 = this.n, cnt = (nu + 1) * w;
      for (let k = 0; k < cnt * 3; k++) this.p.push(this.p[o * 3 + k]);
      for (let k = 0; k < cnt * 4; k++) this.m.push(this.m[o * 4 + k]);
      this.n += cnt;
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o2 + i * w + j, b = a + w, c = b + 1, d = a + 1; if (flip) this.i.push(a, b, c, a, c, d); else this.i.push(a, c, b, a, d, c); }
    }
  }
  // A tube through points; rad(t, a) gives the radius.
  tube(pts, seg, rad, mask, closed = false) {
    const n = pts.length, T = [], N = [], B = [];
    for (let i = 0; i < n; i++) T.push(new THREE.Vector3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize());
    let nn = Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < n; i++) { nn = nn.clone().addScaledVector(T[i], -nn.dot(T[i])).normalize(); N.push(nn); B.push(new THREE.Vector3().crossVectors(T[i], nn)); }
    const o = this.n;
    this.grid(n - 1, seg, (u, v, q) => {
      const i = Math.round(u * (n - 1)), a = v * Math.PI * 2, r = rad(u, a), c = Math.cos(a) * r, s = Math.sin(a) * r, P = pts[i];
      q[0] = P.x + N[i].x * c + B[i].x * s; q[1] = P.y + N[i].y * c + B[i].y * s; q[2] = P.z + N[i].z * c + B[i].z * s;
      const k = mask(u, a); q[3] = k[0]; q[4] = k[1]; q[5] = k[2]; q[6] = k[3];
    }, true);
    return o;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('aM', new THREE.BufferAttribute(Uint8Array.from(this.m, x => Math.max(0, Math.min(255, Math.round(x * 255)))), 4, true));
    g.setAttribute('aTan', new THREE.BufferAttribute(new Uint8Array(this.n), 1, true));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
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
