// How skin, hair and eyes answer light.
import * as THREE from 'three';

/** Tiling micro relief: rg pores and fine creases of skin, b cavity, a slow mottling. */
let pores;
export function poreTex() {
  if (pores) return pores;
  const S = 256, H = new Float32Array(S * S), M = new Float32Array(S * S), px = new Uint8Array(S * S * 4);
  let s = 7; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const at = (x, y) => (((y % S) + S) % S) * S + (((x % S) + S) % S);
  for (let i = 0; i < 1400; i++) {
    const cx = r() * S, cy = r() * S, rad = 1.2 + r() * 2.2, a = 0.5 + r() * 0.8;
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) H[at(Math.floor(cx) + x, Math.floor(cy) + y)] -= a * Math.exp(-(x * x + y * y) / (rad * rad));
  }
  const waves = Array.from({ length: 10 }, (_, i) => [Math.round((r() - 0.5) * (i < 5 ? 40 : 6)) || 1, Math.round((r() - 0.5) * (i < 5 ? 40 : 6)) || 2, r() * 6.28]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let f = 0, m = 0;
    waves.forEach(([a, b, p], i) => { const v = Math.sin((a * x + b * y) / S * 6.2832 + p); if (i < 5) f += Math.abs(v); else m += v; });
    H[y * S + x] += (f / 5 - 0.6) * 1.2; M[y * S + x] = m / 5;
  }
  const e = v => Math.max(0, Math.min(255, Math.round(128 + v * 127)));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    px[i] = e((H[at(x - 1, y)] - H[at(x + 1, y)]) * 0.9); px[i + 1] = e((H[at(x, y - 1)] - H[at(x, y + 1)]) * 0.9);
    px[i + 2] = e(0.6 + H[y * S + x] * 0.7); px[i + 3] = e(M[y * S + x] * 1.5);
  }
  pores = new THREE.DataTexture(px, S, S); pores.wrapS = pores.wrapT = THREE.RepeatWrapping; pores.generateMipmaps = true;
  pores.minFilter = THREE.LinearMipmapLinearFilter; pores.magFilter = THREE.LinearFilter; pores.needsUpdate = true;
  return pores;
}

const COMMON = `
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float vis(float nv, float nl, float a) { float k = a * 0.5; return 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)); }
`;

// Skin: light scatters under the surface, furthest in red and where the form curves tightly;
// two specular lobes; thin flesh such as ears glows when lit from behind.
export const SKIN_GLSL = COMMON + `
float gSkin = 1.0, gCurve = 0.3, gEar = 0.0, gCav = 1.0; vec3 gG = vec3(0.0, 0.0, 1.0);
void lookDirect(const in IncidentLight l, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight r) {
  vec3 L = l.direction, Nd = normalize(mix(N, gG, 0.55 * gSkin));
  float nd = dot(Nd, L), ng = dot(gG, L), nl = saturate(dot(N, L));
  vec3 w = mix(vec3(0.15), vec3(0.55, 0.24, 0.15) * (0.6 + 0.8 * gCurve), gSkin);
  // green and blue keep more of the fine relief than red does
  vec3 n3 = mix(vec3(dot(N, L)), vec3(nd), vec3(1.0, 0.6, 0.4) * gSkin);
  vec3 d = saturate((n3 + w) / (1.0 + w)); d = d * d * (3.0 - 2.0 * d) * 0.5 + d * 0.5; d /= 1.0 + w * 0.5;
  r.directDiffuse += l.color * d * m.diffuseColor * RECIPROCAL_PI;
  float back = pow(saturate(dot(V, -normalize(L + gG * 0.4))), 4.0) + saturate(-ng) * 0.4;
  r.directDiffuse += l.color * vec3(0.9, 0.25, 0.12) * m.diffuseColor * back * gEar * 0.5 * RECIPROCAL_PI;
  vec3 H = normalize(L + V); float nh = saturate(dot(N, H)), nv = max(dot(N, V), 1e-3), a = max(m.roughness * m.roughness, 0.02);
  float D = mix(ggx(nh, a), ggx(nh, min(a * 0.55, 1.0)), 0.15);
  float F = 0.028 + 0.972 * pow(1.0 - saturate(dot(V, H)), 5.0);
  r.directSpecular += l.color * min(D * vis(nv, nl, a) * F * nl, 6.0) * gCav * smoothstep(-0.2, 0.2, ng) * mix(0.4, 1.0, gSkin);
}
void lookIndirect(const in vec3 E, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight r) {
  #if LOOK_TIER > 0
  if (uGIK.x > 0.0) {
    // gather from a wider cone for red, so that soft light also warms the shaded side
    vec3 wp = worldAt() + toWorld(gG) * uGIK.z, g = toWorld(gG), n = toWorld(N);
    vec3 soft = giAt(wp, g), fine = giAt(wp, n), wide = (giAt(wp, normalize(g + vec3(0.0, 0.8, 0.0))) + giAt(wp, normalize(g - vec3(0.0, 0.8, 0.0))) + soft * 2.0) * 0.25;
    vec3 e = mix(fine, mix(soft, wide, 0.5), vec3(0.9, 0.55, 0.4));
    r.indirectDiffuse = mix(r.indirectDiffuse, e * m.diffuseColor * RECIPROCAL_PI, gSkin);
  }
  #endif
  float fr = 1.0 - saturate(dot(gG, V));
  r.indirectDiffuse += E * m.diffuseColor * RECIPROCAL_PI * fr * fr * fr * 0.25 * gSkin;
  r.indirectSpecular *= mix(0.5, 0.8, gSkin) * gCav;
}
`;

// Hair: two shifted highlights running across the strands (Kajiya-Kay), and light through the edges.
export const HAIR_GLSL = COMMON + `
vec3 gT = vec3(0.0, 1.0, 0.0); float gJ = 0.0;
float strand(vec3 T, vec3 H, float e) { float th = dot(T, H); return pow(sqrt(max(1.0 - th * th, 0.0)), e) * smoothstep(-1.0, 0.0, th); }
void lookDirect(const in IncidentLight l, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight r) {
  vec3 L = l.direction; float nl = dot(N, L);
  r.directDiffuse += l.color * saturate((nl + 0.4) / 1.4) * 0.85 * m.diffuseColor * RECIPROCAL_PI;
  vec3 H = normalize(L + V);
  float s1 = strand(normalize(gT + N * (0.1 + gJ)), H, 90.0), s2 = strand(normalize(gT - N * (0.12 - gJ)), H, 24.0);
  r.directSpecular += l.color * (vec3(s1 * 0.016) + m.diffuseColor * s2 * 0.2) * saturate(nl + 0.2);
  r.directDiffuse += l.color * m.diffuseColor * pow(saturate(dot(V, -L)), 4.0) * 0.25;
}
void lookIndirect(const in vec3 E, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight r) {
  vec3 up = toView(vec3(0.0, 1.0, 0.0)), H = normalize(normalize(up + V * 0.6) + V);
  r.indirectSpecular = E * (vec3(strand(normalize(gT + N * (0.1 + gJ)), H, 40.0) * 0.012) + m.diffuseColor * strand(gT, H, 12.0) * 0.12);
}
`;
