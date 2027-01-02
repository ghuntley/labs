// Shared surface maps and the mesh measures that relief and wear depend on.
import * as THREE from './three.js';
import { tex } from './assets.js';

const flat = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
export const SURF = { tWear: { value: flat(128, 0, 128) }, tGrain: { value: flat(128, 128, 200) }, tDecal: { value: flat(0, 0, 0, 0) } };
let loading;
// Neutral until they arrive; nothing waits on them.
export function loadSurfaces() {
  const put = (k, name, o) => tex(`img/${name}.webp`, o).then(t => { SURF[k].value = t; }, () => {});
  return loading ||= Promise.all([put('tWear', 'wear', { srgb: false, repeat: true }), put('tGrain', 'grain', { srgb: false, repeat: true }), put('tDecal', 'decals', {})]);
}

// Per-vertex curvature (1/m, positive where convex), welded across uv seams.
export function curvature(pos, nrm, idx, passes = 2) {
  const n = pos.length / 3, id = new Int32Array(n), seen = new Map(); let m = 0;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 4000)},${Math.round(pos[i * 3 + 1] * 4000)},${Math.round(pos[i * 3 + 2] * 4000)}`;
    let j = seen.get(k); if (j === undefined) seen.set(k, j = m++); id[i] = j;
  }
  const N = new Float32Array(m * 3), P = new Float32Array(m * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { N[id[i] * 3 + c] += nrm[i * 3 + c]; P[id[i] * 3 + c] = pos[i * 3 + c]; }
  for (let j = 0; j < m; j++) { const l = Math.hypot(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]) || 1; for (let c = 0; c < 3; c++) N[j * 3 + c] /= l; }
  let K = new Float32Array(m); const W = new Float32Array(m);
  const each = f => { for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = id[idx[t + e]], b = id[idx[t + (e + 1) % 3]]; if (a !== b) f(a, b); } };
  each((a, b) => {
    let dd = 0, dn = 0;
    for (let c = 0; c < 3; c++) { const d = P[b * 3 + c] - P[a * 3 + c]; dd += d * d; dn += d * (N[b * 3 + c] - N[a * 3 + c]); }
    if (dd < 1e-12) return; K[a] += dn / dd; W[a]++; K[b] += dn / dd; W[b]++;
  });
  for (let j = 0; j < m; j++) K[j] /= W[j] || 1;
  for (let p = 0; p < passes; p++) {
    const S = K.slice(), C = new Float32Array(m).fill(1);
    each((a, b) => { S[a] += K[b]; C[a]++; });
    for (let j = 0; j < m; j++) S[j] /= C[j];
    K = S;
  }
  return Float32Array.from(id, j => K[j]);
}

export const SURFACE = /* glsl */`
uniform sampler2D tWear, tGrain, tDecal;
// One cell of the 4x4 decal atlas; q runs 0..1 inside the cell.
vec4 decal(float i, vec2 q, float lod){
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return vec4(0.);
  vec2 c=vec2(mod(i,4.),3.-floor(i/4.));
  return textureLod(tDecal,(c+clamp(q,.01,.99))/4.,lod);
}
`;
