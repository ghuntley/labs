// Skin up close: light scattered beneath the surface from a pre-integrated table, pores,
// and the two specular lobes of skin and the oil on it. Maps from tests/cryptonomicon/art/cast_skin.py.
import * as THREE from '../three.js';
import { loadImage } from '../assets.js';
import { imageTex, track } from '../materials.js';

const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
export const SHARED = { tPores: { value: flat(128, 128, 255) }, tScatter: { value: flat(0, 0, 0) }, tEye: { value: flat(128, 0, 0) } };
let job;
const fetchMap = (u, file, repeat, data) => loadImage(`ext/cast/${file}`).then(im => {
  const t = imageTex(im, { srgb: false, repeat });
  if (data) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  u.value = t;
});
export function loadShared() {
  return job ||= track(Promise.all([fetchMap(SHARED.tPores, 'pores.webp', true), fetchMap(SHARED.tScatter, 'scatter.png', false, true), fetchMap(SHARED.tEye, 'eye.webp', false)]).catch(e => { job = null; throw e; }));
}

export const SKIN_PARS = `uniform sampler2D tPores, tScatter; uniform vec4 uSkinK;`;

// Declarations for the per-light code.
export const SKIN_LIGHT = `vec3 cNg = vec3(0.0, 0.0, 1.0); float cCurv = 0.3, cCav = 1.0, cThru = 0.0, cSpecK = 1.0;
float cGGX(float nh, float nl, float nv, float r) { float a = r * r; return D_GGX(a, nh) * V_GGX_SmithCorrelated(a, nl, nv); }
vec3 cScatter(float x) { return texture2D(tScatter, vec2(clamp(x * 0.5 + 0.5, 0.004, 0.996), clamp(cCurv, 0.01, 0.99))).rgb; }`;

// Replaces the standard response on skin. Runs after RE_Direct_Physical, so it takes that back out.
export const skinDirect = k => `if (cSkin > 0.01) {
  float ng = dot(cNg, l.direction), d0 = saturate(nl);
  // red light travels furthest and sees the smoothest surface
  vec3 sc = vec3(cScatter(mix(nl, ng, 0.7)).r, cScatter(mix(nl, ng, 0.4)).g, cScatter(mix(nl, ng, 0.15)).b);
  // a little light still reaches round the far side of the face
  sc += max(saturate((vec3(ng) + vec3(0.45, 0.25, 0.2)) / vec3(1.45, 1.25, 1.2)) * 0.75 - sc, 0.0) * 0.6;
  sc = mix(vec3(d0), sc, ${k});
  vec3 lam = m.diffuseContribution * RECIPROCAL_PI;
  o.directDiffuse += l.color * lam * (sc - d0) * cSkin;
  if (cThru > 0.01) {
    // thin flesh glows red when lit from behind
    float b = pow(saturate(dot(V, -normalize(l.direction + cNg * 0.3))), 3.0) * 0.9 + saturate(-ng) * 0.25;
    o.directDiffuse += l.color * lam * vec3(1.0, 0.32, 0.16) * b * cThru * ${k};
  }
  if (d0 > 0.0) {
    vec3 H = normalize(l.direction + V); float nh = saturate(dot(N, H)), nv = max(dot(N, V), 1e-3), vh = saturate(dot(V, H));
    float fr = 0.028 + 0.972 * pow(1.0 - vh, 5.0), r = m.roughness;
    float s = (0.82 * cGGX(nh, d0, nv, r) + 0.18 * cGGX(nh, d0, nv, max(r * 0.62, 0.15))) * fr * d0;
    o.directSpecular += l.color * min(s, 4.0) * cSkin * cCav * cSpecK * smoothstep(-0.05, 0.25, ng);
  }
}`;
