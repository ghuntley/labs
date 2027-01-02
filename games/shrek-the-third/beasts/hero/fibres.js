// Real strands for close-ups. A groom ships the crest of each clump as a guide; at load time every guide grows a
// bundle of single hairs, drawn as camera-facing ribbons that never fall below a pixel and fade instead.
import * as THREE from '../../vendor/three.module.min.js';
import { rng } from './face.js';
import { TUNE } from './tuning.js';

// part: guides of `ex.guides` points each. pos crest, nrm outward, duv (half width, bulge), col (rgb, along), surf.z gloss, surf.w density.
export function growFibres(def, part, count) {
  const K = part.ex.guides, G = Math.floor(part.n / K), bi = {};
  def.bones.forEach((b, i) => (bi[b[0]] = i));
  const map = part.bones.map(b => bi[b] ?? bi[def.alias?.[b]] ?? 0);
  const dens = (part.surf[3] / 255) * 2, total = Math.round(count * dens), S = TUNE.fibres.segments;   // segments per hair
  const nv = total * (S + 1) * 2;
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), tan = new Float32Array(nv * 4), uv = new Float32Array(nv * 2), duv = new Float32Array(nv * 2);
  const col = new Uint8Array(nv * 4), surf = new Uint8Array(nv * 4), si = new Uint16Array(nv * 4), sw = new Uint8Array(nv * 4);
  const index = new (nv > 65535 ? Uint32Array : Uint16Array)(total * S * 6);
  const R = rng(total + G), P = new Float32Array((S + 1) * 3), T = TUNE.fibres;
  // sub-clumps: hairs of one share their wander and tone
  const sub = new Float32Array(G * 4 * 4); for (let i = 0; i < sub.length; i++) sub[i] = R();
  const gp = part.pos, gn = part.nrm;
  // frames along every guide
  const fr = new Float32Array(G * K * 3);
  for (let g = 0; g < G; g++) for (let k = 0; k < K; k++) {
    const i = g * K + k, a = (g * K + Math.max(0, k - 1)) * 3, b = (g * K + Math.min(K - 1, k + 1)) * 3, o = i * 3;
    const tx = gp[b] - gp[a], ty = gp[b + 1] - gp[a + 1], tz = gp[b + 2] - gp[a + 2];
    let x = ty * gn[o + 2] - tz * gn[o + 1], y = tz * gn[o] - tx * gn[o + 2], z = tx * gn[o + 1] - ty * gn[o]; const l = 1 / (Math.hypot(x, y, z) || 1);
    fr[o] = x * l; fr[o + 1] = y * l; fr[o + 2] = z * l;
  }
  const at = (A, g, f, c, n = 3) => { const i = Math.min(K - 2, Math.floor(f)), u = f - i, o = (g * K + i) * n + c; return A[o] + (A[o + n] - A[o]) * u; };
  // Catmull-Rom, so long hairs bend without kinks
  const cr = (A, g, f, c) => {
    const i = Math.min(K - 2, Math.floor(f)), u = f - i, o = (g * K + i) * 3 + c;
    const b = A[o], d = A[o + 3], a = i > 0 ? A[o - 3] : 2 * b - d, e = i < K - 2 ? A[o + 6] : 2 * d - b;
    return b + 0.5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a)));
  };
  let v = 0, w = 0;
  for (let h = 0; h < total; h++) {
    // spread hairs over guides in a shuffled order so any prefix covers the head
    const g = Math.floor(((h * 0.6180339887) % 1) * G) % G;
    const fly = R() < T.fly, x0 = (R() * 2 - 1) * 0.9, si_ = Math.min(3, Math.floor((x0 + 0.9) / 1.8 * 4)), so = (g * 4 + si_) * 4, mid = -0.9 + (si_ + 0.5) * 0.45;
    const f0 = 0.04 + R() * 0.3, f1 = 1 - (sub[so] * 0.6 + R() * 0.4) * 0.3;
    const lift = R(), ph = (fly ? R() : sub[so + 1]) * 6.28 + R() * 0.6, fr_ = 0.7 + sub[so + 2] * 0.8, wob = fly ? 0.25 * R() : 0.06 * sub[so + 2];
    const drift = ((fly ? R() : sub[so + 1]) - 0.5) * (fly ? 0.7 : 0.2) + (R() - 0.5) * 0.06;
    const tone = 1 + ((sub[so + 3] - 0.5) + (R() - 0.5)) * T.tone, rnd = Math.floor(255 * (sub[so + 3] * 0.6 + R() * 0.4)), wid = 0.75 + R() * 0.5;
    for (let s = 0; s <= S; s++) {
      const q = s / S, f = (f0 + (f1 - f0) * q) * (K - 1);
      const hw = at(part.duv, g, f, 0, 2) / 2048, hb = at(part.duv, g, f, 1, 2) / 2048;
      const x = x0 + (mid - x0) * 0.55 * q + drift * q * q + wob * Math.sin(q * fr_ * 6.28 + ph) * q;
      const dome = Math.sqrt(Math.max(0, 1 - (x / 1.15) ** 2));
      const up = -hb * (1 - dome) + (lift - 0.5) * T.depth * hw * 0.16 - (1 - Math.min(1, q * 4)) * hw * 0.3 + (fly ? Math.sin(Math.PI * q * 0.8) * hw * 0.3 * lift : 0);
      for (let c = 0; c < 3; c++) P[s * 3 + c] = cr(gp, g, f, c) + cr(fr, g, f, c) * x * hw + cr(gn, g, f, c) * up;
    }
    const v0 = v;
    for (let s = 0; s <= S; s++) {
      const q = s / S, f = (f0 + (f1 - f0) * q) * (K - 1), i = g * K + Math.round(f), a = Math.max(0, s - 1) * 3, b = Math.min(S, s + 1) * 3;
      let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const l = 1 / (Math.hypot(tx, ty, tz) || 1);
      const taper = wid * (1 - 0.75 * q * q) * Math.min(1, 0.25 + q * 5), along = at(part.col, g, f, 3, 4) / 255;
      const ao = Math.round(255 * (0.72 + 0.2 * lift) * (0.8 + 0.2 * Math.min(1, along * 4)));
      for (let e = 0; e < 2; e++, v++) {
        pos[v * 3] = P[s * 3]; pos[v * 3 + 1] = P[s * 3 + 1]; pos[v * 3 + 2] = P[s * 3 + 2];
        nrm[v * 3] = gn[i * 3]; nrm[v * 3 + 1] = gn[i * 3 + 1]; nrm[v * 3 + 2] = gn[i * 3 + 2];
        tan[v * 4] = tx * l; tan[v * 4 + 1] = ty * l; tan[v * 4 + 2] = tz * l; tan[v * 4 + 3] = e ? 1 : -1;
        uv[v * 2] = taper; uv[v * 2 + 1] = lift; duv[v * 2] = e; duv[v * 2 + 1] = along;
        for (let c = 0; c < 3; c++) col[v * 4 + c] = Math.min(255, at(part.col, g, f, c, 4) * tone);
        col[v * 4 + 3] = part.surf[i * 4 + 2];
        surf[v * 4] = 6; surf[v * 4 + 1] = ao; surf[v * 4 + 2] = rnd; surf[v * 4 + 3] = 255;
        for (let c = 0; c < 4; c++) { si[v * 4 + c] = map[part.joints[i * 4 + c]]; sw[v * 4 + c] = part.weights[i * 4 + c]; }
      }
      if (s < S) { const o = v0 + s * 2; index[w++] = o; index[w++] = o + 1; index[w++] = o + 2; index[w++] = o + 1; index[w++] = o + 3; index[w++] = o + 2; }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aDuv', new THREE.BufferAttribute(duv, 2)); geo.setAttribute('aTan', new THREE.BufferAttribute(tan, 4));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  geo.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4, true)); geo.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return { kind: 'fibres', fibres: true, pack: part.pack, ex: part.ex, geo, count: total, per: S * 6, ranges: [[0, 0], [0, 0], [0, 0]], tris: [0, 0, 0] };
}

export const FIBRE_VERT_PARS = 'uniform vec4 uFibre; varying vec2 vFibre;\n';   // uFibre: half width (m), viewport height (px), fade, -
// After projection: widen the ribbon across the view.
export const FIBRE_VERT = /* glsl */`
{
  vec3 fv = normalize(-mvPosition.xyz); vec3 fs = cross(vTan.xyz, fv); float fl = length(fs); fs = fl > 1e-4 ? fs / fl : vec3(1.0, 0.0, 0.0);
  float px = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * uFibre.y);
  float w0 = uFibre.x * uv.x * length(modelMatrix[0].xyz), w1 = max(w0, px * 0.55);
  vFibre = vec2(clamp(w0 / w1, 0.0, 1.0) * uFibre.z, uv.y);
  mvPosition.xyz += fs * w1 * aTan.w;
  gl_Position = projectionMatrix * mvPosition;
}
`;
