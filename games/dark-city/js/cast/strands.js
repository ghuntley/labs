// Real strands of hair for the few figures seen close. Guide locks grown by tests/dark-city/cast/art/groom.py
// are filled out here with single hairs, each a ribbon turned to the camera.
import * as THREE from '../vendor/three.js';
import { rng } from '../core/util.js';
import { TUNE } from './tuning.js';

// Grows `count` hairs about the guides. pos: guide points already fitted to this head. keep: per guide, the first and last points to keep.
export function strandGeometry(G, pos, count, head, keep = null) {
  const { n, k } = G, r = rng(n * 31 + k), S = G.s, NR = G.nrm;
  let total = 0; const share = new Float32Array(n), segs = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (keep && keep[i * 2 + 1] - keep[i * 2] < 2) continue;
    let len = 0; for (let q = 1; q < k; q++) { const a = (i * k + q) * 3; len += Math.hypot(pos[a] - pos[a - 3], pos[a + 1] - pos[a - 2], pos[a + 2] - pos[a - 1]); }
    segs[i] = Math.max(3, Math.min(k - 1, Math.ceil(len / TUNE.strandSegM)));
    share[i] = (S[i * 4 + 2] / 255) * (0.4 + Math.min(len / 0.06, 1.5)) * (S[i * 4] / 255 / 0.15) ** 0.5; total += share[i];
  }
  const per = new Uint16Array(n); let m = 0, acc = 0, nv = 0, ni = 0;
  for (let i = 0; i < n; i++) { acc += (share[i] / (total || 1)) * count; per[i] = Math.max(0, Math.floor(acc) - m); m += per[i]; nv += per[i] * (segs[i] + 1) * 2; ni += per[i] * segs[i] * 6; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), T = new Int8Array(nv * 4), A = new Uint8Array(nv * 4), I = new Uint32Array(ni);
  const J = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4);
  const side = new Float32Array(k * 3), tan = new Float32Array(k * 3);
  let v = 0, o = 0;
  for (let i = 0; i < n; i++) {
    if (!per[i]) continue;
    const g0 = i * k, w = (S[i * 4] / 255) * 0.04, th = (S[i * 4 + 1] / 255) * 0.02, kind = Math.round((S[i * 4 + 3] / 255) * 4), sg = segs[i];
    const first = keep ? keep[i * 2] : 0, last = keep ? keep[i * 2 + 1] : k - 1;
    for (let q = 0; q < k; q++) {
      const a = (g0 + Math.max(q - 1, 0)) * 3, b = (g0 + Math.min(q + 1, k - 1)) * 3, c = (g0 + q) * 3;
      let x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      tan[q * 3] = x; tan[q * 3 + 1] = y; tan[q * 3 + 2] = z;
      const nx = NR[c], ny = NR[c + 1], nz = NR[c + 2]; const sx = y * nz - z * ny, sy = z * nx - x * nz, sz = x * ny - y * nx, sl = Math.hypot(sx, sy, sz) || 1;
      side[q * 3] = sx / sl; side[q * 3 + 1] = sy / sl; side[q * 3 + 2] = sz / sl;
    }
    const tone = r();
    for (let s = 0; s < per[i]; s++) {
      const ang = r() * 6.2832, rad = Math.sqrt(r()), ox = Math.cos(ang) * rad, oy = Math.sin(ang) * rad;
      const end = (0.72 + 0.28 * r()) * (last - first), gather = kind === 2 ? 0 : G.clump * (0.6 + 0.6 * r());
      const fz = (0.0003 + 0.0012 * r() * r()) * G.frizz * (kind === 2 ? 3 : 1), ph = r() * 6.28, fq = 3 + r() * 5, id = tone * 0.5 + r() * 0.5, jit = 0.9 + 0.2 * r();
      const wid = Math.min(255, (kind === 1 ? 0.7 : kind === 2 ? 0.6 : 1) * (0.75 + 0.5 * r()) * 160);
      for (let q = 0; q <= sg; q++) {
        const t = q / sg, u = first + t * end, q0 = Math.min(Math.floor(u), k - 2), f = u - q0, a = (g0 + q0) * 3, b = a + 3, sa = q0 * 3;
        const spread = 1 - gather * Math.pow(t, 1.3), wob = Math.sin(ph + t * fq) * fz * t, wob2 = Math.cos(ph * 1.7 + t * fq * 0.8) * fz * t;
        const dx = ox * w * spread + wob, dy = oy * th * spread * Math.min(1, t * 5) + wob2 * 0.5;
        const ao = Math.min(1, Math.max(0, ((G.a[g0 + q0] * (1 - f) + G.a[g0 + q0 + 1] * f) / 255) * (0.88 + 0.15 * oy) * jit)) * 255;
        for (let c = 0; c < 3; c++) {
          const nn = NR[a + c] + (NR[b + c] - NR[a + c]) * f, sd = side[sa + c] + (side[sa + 3 + c] - side[sa + c]) * f, tt = tan[sa + c] + (tan[sa + 3 + c] - tan[sa + c]) * f;
          const p = pos[a + c] + (pos[b + c] - pos[a + c]) * f + sd * dx + nn * dy;
          P[v * 3 + c] = P[v * 3 + 3 + c] = p; N[v * 4 + c] = N[v * 4 + 4 + c] = nn * 127; T[v * 4 + c] = T[v * 4 + 4 + c] = tt * 127;
        }
        T[v * 4 + 3] = -127; T[v * 4 + 7] = 127;
        for (let e = 0; e < 2; e++) {
          const p = (v + e) * 4; A[p] = t * 255; A[p + 1] = id * 255; A[p + 2] = ao; A[p + 3] = wid;
          if (G.j) for (let c = 0; c < 4; c++) { J[p + c] = G.j[(g0 + q0) * 4 + c]; W[p + c] = G.w[(g0 + q0) * 4 + c]; }
          else { J[p] = head; W[p] = 255; }
        }
        if (q < sg) { I[o++] = v; I[o++] = v + 1; I[o++] = v + 2; I[o++] = v + 1; I[o++] = v + 3; I[o++] = v + 2; }
        v += 2;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  geo.setAttribute('aTan', new THREE.BufferAttribute(T, 4, true)); geo.setAttribute('aS', new THREE.BufferAttribute(A, 4, true));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true));
  geo.setIndex(new THREE.BufferAttribute(I, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2); geo.computeBoundingBox();
  return geo;
}

const f = (v) => (+v).toFixed(4);

// Light on hair: a white glint off the surface of each fibre, a coloured one from within it, light carried through from behind,
// and the soft light scattered among many fibres.
export const HAIR_LIGHT = `
float hShift = 0.0, hGloss = 1.0, hOcc = 1.0;
float hLobe(float x, float w) { return exp(-0.5 * x * x / (w * w)); }
void cLight(const in IncidentLight l, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight o) {
  vec3 L = l.direction, T = cTan; float nl = dot(N, L);
  float tl = dot(T, L), tv = dot(T, V);
  // diffuse: wrapped about the mass, and a little about each fibre
  float fib = sqrt(max(0.0, 1.0 - tl * tl));
  float mass = saturate((nl + 0.35) / 1.35);
  vec3 alb = m.diffuseColor;
  o.directDiffuse += l.color * alb * RECIPROCAL_PI * mass * mix(0.7, 1.15, fib) * hOcc;
  // light scattered among many fibres deepens the colour inside the mass
  o.directDiffuse += l.color * alb * alb * RECIPROCAL_PI * 0.4 * saturate(nl * 0.5 + 0.5) * hOcc;
  vec3 lp = L - T * tl, vp = V - T * tv;
  float cphi = dot(lp, vp) * inversesqrt(dot(lp, lp) * dot(vp, vp) + 1e-4), ch = sqrt(saturate(0.5 + 0.5 * cphi));
  float vis = saturate(nl * 1.4 + 0.15) * hOcc * hGloss;
  float s = (tl + tv) * 0.5, w = mix(0.13, 0.07, saturate(uCFx.x));
  float F = 0.046 + 0.25 * pow(1.0 - sqrt(saturate(0.5 + 0.5 * dot(L, V))), 5.0);
  float R = hLobe(s + 0.06 + hShift, w) * ch * F;
  float TRT = hLobe(s - 0.1 + hShift * 1.5, w * 2.0) * ch * ch;
  float TT = hLobe(s + 0.03, w * 1.5) * pow(saturate(-dot(L, V)), 4.0);
  o.directSpecular += l.color * vis * (R * ${f(TUNE.hairGlint)} * mix(vec3(1.0), saturate(alb * 6.0 + 0.4), 0.35) + TRT * (alb * 1.5 + 0.01) * ${f(TUNE.hairSheen)});
  o.directDiffuse += min(l.color, vec3(6.0)) * TT * (alb + 0.01) * ${f(TUNE.hairThrough)} * hOcc;
}`;

export function hairColor(color) {
  const l = color.r * 0.3 + color.g * 0.59 + color.b * 0.11; return color.clone().multiplyScalar((0.012 + 0.75 * l ** 0.85) / Math.max(l, 1e-3));
}

// Groomed hair shows its form even when nearly black.
export function groomColor(color, G) {
  const l = color.r * 0.3 + color.g * 0.59 + color.b * 0.11, c = color.clone().lerp(new THREE.Color(l, l, l), 0.2);
  return c.multiplyScalar(((TUNE.hairFloor + 0.7 * l ** 0.9) / Math.max(l, 1e-3)) * (G?.tone ?? 1));
}

export const strandView = { value: new THREE.Vector2(1 / 1080, 0) };
// Turns each ribbon to the camera, never much thinner than a pixel.
const WIDEN = `
  float dist = max(-mvPosition.z, 0.05), px = dist * 2.0 / projectionMatrix[1][1] * uView.x;
  float w = uStrand.x * aS.w * 1.6 * (1.0 - 0.6 * aS.x * aS.x * aS.x), ww = max(w, px * uStrand.y * 0.5);
  vec3 sd = normalize(cross(T, normalize(mvPosition.xyz)) + 1e-6);
  mvPosition.xyz += sd * ww * aTan.w; gl_Position = projectionMatrix * mvPosition;`;
const SPARS = `attribute vec4 aTan; attribute vec4 aS; uniform vec4 uStrand; uniform vec2 uView;`;
const SMOVE = `#include <common>
#include <skinning_pars_vertex>
${SPARS}
void main() {
#include <skinbase_vertex>
#include <begin_vertex>
#include <skinning_vertex>
#include <project_vertex>
  vec3 T = normalize(normalMatrix * (skinMatrix * vec4(aTan.xyz, 0.0)).xyz);${WIDEN}
}
`;
export function strandMaterial(R, color, U, G, { extend, patch }) {
  const a2c = (R.q?.msaa || 0) > 0 && !R.taa;
  const m = new THREE.MeshStandardMaterial({ color: groomColor(color, G), roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
  m.alphaToCoverage = a2c;
  const uni = { ...U, uStrand: { value: new THREE.Vector4(G.width * TUNE.strandWidth, TUNE.strandMinPx, G.gloss ?? 1, 0) }, uView: strandView };
  const out = extend(R, m, `strand${a2c ? 'a' : ''}`, uni, (s) => {
    s.vertexShader = patch(s.vertexShader, 'common', `${SPARS} varying vec4 vS; varying vec3 vTan; varying vec2 vCov;`);
    s.vertexShader = patch(s.vertexShader, 'project_vertex', `{
      vec3 T = normalize(normalMatrix * (skinMatrix * vec4(aTan.xyz, 0.0)).xyz); vTan = T; vS = aS;${WIDEN}
      vCov = vec2(w / ww, aTan.w); }`);
    let fs = s.fragmentShader;
    fs = patch(fs, 'common', `uniform vec4 uStrand; varying vec4 vS; varying vec3 vTan; varying vec2 vCov;`);
    fs = patch(fs, 'map_fragment', `
      float cov = vCov.x * smoothstep(1.0, 0.8, vS.x) * mix(0.35, 1.0, smoothstep(0.0, 0.2, vS.x));
      ${a2c ? 'diffuseColor.a = clamp(cov * 1.5, 0.0, 1.0);' : `
#ifdef G_TAA
      if (!gCover(clamp(cov * 1.5, 0.0, 1.0), 0.3)) discard;
#else
      if (cov * (0.5 + fract(vS.y * 91.7)) < 0.3) discard;
#endif`}
      diffuseColor.rgb *= (0.75 + 0.5 * vS.y) * mix(0.8, 1.15, vS.x) * mix(0.6, 1.1, vS.z) * (1.0 - 0.3 * uCFx.x);
      cAO = mix(0.3, 1.0, vS.z); cHair = 1.0; cTan = normalize(vTan);`, 'replace');
    fs = patch(fs, 'normal_fragment_begin', `float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`, 'replace');
    fs = patch(fs, 'lights_physical_fragment', `material.specularColor = vec3(0.01); material.specularF90 = 0.15; hShift = (vS.y - 0.5) * 0.16; hOcc = mix(0.35, 1.0, vS.z); hGloss = (0.6 + 0.8 * fract(vS.y * 7.31)) * (1.0 + uCFx.x) * uStrand.z;`);
    s.fragmentShader = fs;
  }, { light: HAIR_LIGHT, rim: 0.3 });
  out.userData.move = { vertexShader: SMOVE, uniforms: { uStrand: uni.uStrand, uView: strandView } };
  return out;
}
