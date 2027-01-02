// Builds shared geometry for one recipe on one body.
import * as THREE from '../vendor/three.module.min.js';
import { computeNormals, expand } from './kit.js';

const attr = (a, k, n = false) => new THREE.BufferAttribute(a, k, n);

export function seamNormals(K, body, FP) {
  const B = K.body, N = computeNormals(body.pos, B.wl[0], new Float32Array(body.pos.length), B.n), H = computeNormals(FP, K.head.wl[0], new Float32Array(FP.length), K.face.n);
  const s = K.seam, out = new Float32Array(s.length / 2 * 3);
  for (let i = 0; i < s.length / 2; i++) {
    const a = s[i * 2] * 3, b = s[i * 2 + 1] * 3; let x = N[a] + H[b], y = N[a + 1] + H[b + 1], z = N[a + 2] + H[b + 2]; const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = N[a] = x / l; out[i * 3 + 1] = N[a + 1] = y / l; out[i * 3 + 2] = N[a + 2] = z / l;
  }
  return { N, seamN: out };
}

export function skinGeometry(K, body, k, hidden, N) {
  const B = K.body, P = body.pos.map(v => v * k);
  const lods = B.wl.map((wt, l) => {
    if (!hidden) return B.lods[l];
    const out = [], t = B.lods[l];
    for (let i = 0; i < wt.length; i += 3) if (!(hidden[wt[i]] && hidden[wt[i + 1]] && hidden[wt[i + 2]])) out.push(t[i], t[i + 1], t[i + 2]);
    return Uint16Array.from(out);
  });
  if (!lods[0].length) return null;
  // compact to used vertices
  const map = new Int32Array(B.src.length).fill(-1); let n = 0;
  for (const t of lods) for (const i of t) if (map[i] < 0) map[i] = n++;
  const src = new Uint16Array(n), uv = new Float32Array(n * 2);
  for (let i = 0; i < map.length; i++) if (map[i] >= 0) { src[map[i]] = B.src[i]; uv[map[i] * 2] = B.uv[i * 2]; uv[map[i] * 2 + 1] = B.uv[i * 2 + 1]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(expand(src, P, 3), 3)); g.setAttribute('normal', attr(expand(src, N, 3), 3)); g.setAttribute('uv', attr(uv, 2));
  g.setAttribute('skinIndex', attr(expand(src, B.j, 4), 4)); g.setAttribute('skinWeight', attr(expand(src, B.w, 4), 4, true));
  g.setAttribute('aAO', attr(expand(src, K.bodyAO, 1), 1, true));
  return { geo: g, lods: lods.map(t => attr(t.map(i => map[i]), 1)) };
}
