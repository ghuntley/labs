// Skin for hero faces: pre-integrated scattering by curvature, two specular lobes, cavity and micro relief.
import * as THREE from '../../vendor/three.module.min.js';

// Diffuse response over N.L (x) and curvature (y) for three scattering widths, after Penner's pre-integrated skin.
// Each channel integrates clamped cosine around a ring, weighted by a sum of Gaussians.
let lut = null;
export function scatterLut() {
  if (lut) return lut;
  const W = 64, H = 16, d = new Uint8Array(W * H * 4);
  const G = [[0.0064, 0.233], [0.0484, 0.1], [0.187, 0.118], [0.567, 0.113], [1.99, 0.358], [7.41, 0.078]];
  const prof = (r, k) => { let s = 0; for (const [v, w] of G) s += w * Math.exp(-r * r / (2 * v * k)) / (v * k); return s; };
  const widths = [1.0, 0.32, 0.1];
  for (let j = 0; j < H; j++) {
    const R = 1 / (0.06 + (j / (H - 1)) * 0.6);      // ring radius in mm
    const wts = widths.map(k => { const a = []; for (let i = -48; i <= 48; i++) { const th = i / 48 * Math.PI; a.push([th, prof(2 * R * Math.sin(Math.abs(th) / 2), k)]); } return a; });
    for (let i = 0; i < W; i++) {
      const th0 = Math.acos(i / (W - 1) * 2 - 1);
      widths.forEach((_, c) => { let s = 0, n = 0; for (const [th, w] of wts[c]) { s += Math.max(0, Math.cos(th0 + th)) * w; n += w; } d[(j * W + i) * 4 + c] = Math.round(255 * Math.min(1, s / n)); });
      d[(j * W + i) * 4 + 3] = 255;
    }
  }
  lut = new THREE.DataTexture(d, W, H); lut.magFilter = lut.minFilter = THREE.LinearFilter; lut.needsUpdate = true;
  return lut;
}

export const SKIN_PARS = /* glsl */`
#ifdef CAST_SKIN
uniform sampler2D uLut; uniform sampler2D uMicro; uniform vec4 uSkinP;
vec3 cN0, cNd, cSw; float cCurv, cCav, cPore, cSkinOn;
// uSkinP: scattering reach, specular gain, micro relief, tiles per metre
vec3 cDiffuse(vec3 L) {
  // red travels furthest, so it sees the smoothest normal
  float a = dot(cNd, L), b = dot(cN0, L);
  float v = clamp(cCurv * uSkinP.x, 0.03, 0.97);
  vec3 wide = texture2D(uLut, vec2(b * 0.49 + 0.5, v)).rgb, fine = texture2D(uLut, vec2(a * 0.49 + 0.5, v)).rgb;
  // feature-animation skin is softer than life, so every channel keeps a little wrap
  float s0 = saturate((a + 0.25) / 1.25), s1 = saturate((b + 0.45) / 1.45);
  vec3 lo = max(fine.bbb, vec3(mix(s0, s0 * s0, 0.5))), hi = max(mix(wide.ggg, wide.rrr, 0.7), vec3(mix(s1, s1 * s1, 0.6)));
  return mix(lo, hi, cSw * cSss) * 1.06;
}
float cGGX(float nh, float nl, float nv, float r) {
  float a = r * r, a2 = a * a, q = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (PI * q * q);
  float V = 0.5 / max(nl * (nv * (1.0 - a) + a) + nv * (nl * (1.0 - a) + a), 1e-4);
  return D * V;
}
vec3 cSkinSpec(vec3 L, vec3 V, vec3 N, float r) {
  float nl = saturate(dot(N, L)); if (nl <= 0.0) return vec3(0.0);
  vec3 H = normalize(L + V); float nh = saturate(dot(N, H)), nv = max(dot(N, V), 1e-3), vh = saturate(dot(V, H));
  float F = 0.028 + 0.972 * pow(1.0 - vh, 5.0);
  float s = mix(cGGX(nh, nl, nv, r * 0.85), cGGX(nh, nl, nv, min(1.0, r * 1.3)), 0.25);
  return vec3(min(s * F * nl, 4.0)) * uSkinP.y * cCav * cCav;
}
#endif
`;

// Inside RE_Direct_Cast.
export const SKIN_LIGHT = /* glsl */`
#ifdef CAST_SKIN
if (cSkinOn > 0.5) {
  // light creeps into the penumbra, reddened
  vec3 sh = cShadow < 0.999 && cShadow > 0.001 ? cRaw * pow(vec3(cShadow), 1.0 - 0.3 * cSw * cSss) : lc;
  vec3 dif = cDiffuse(directLight.direction);
  reflectedLight.directDiffuse += sh * dif * BRDF_Lambert(material.diffuseColor);
  vec3 th = normalize(directLight.direction + cN0 * 0.35);
  float tr = pow(saturate(dot(geometryViewDir, -th)), 4.0) + saturate(-dot(cN0, directLight.direction)) * 0.18;
  reflectedLight.directDiffuse += cRaw * mix(0.3, 1.0, cShadow) * tr * cTrans * cScatter * material.diffuseColor * 0.4;
  reflectedLight.directSpecular += lc * cSkinSpec(directLight.direction, geometryViewDir, geometryNormal, material.roughness) * cSpec;
  // vellus sheen at grazing angles
  float nv = saturate(dot(cN0, geometryViewDir));
  reflectedLight.indirectSpecular += lc * pow(1.0 - nv, 4.0) * saturate(dot(cN0, directLight.direction) + 0.4) * 0.035 * cFuzz * 5.0 * (material.diffuseColor + 0.1);
  return;
}
#endif
`;
