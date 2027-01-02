// Shading for the cast: living skin, wet eyes and the inside of the mouth.
// js/chars.js splices these pieces into the body material.
import * as THREE from './three.js';

/** Which relief map goes with each skin. */
export const reliefOf = skin => (skin === 'skin_of' ? 'skin_nof' : /^skin_o/.test(skin) ? 'skin_no' : /^skin_(f|c)/.test(skin) ? 'skin_nf' : 'skin_n');

/** Skin albedo from the swatch a look names. Pale skin keeps its blood; nothing is as bright as paper. */
export function skinTint(c, base) {
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const k = 1.16 / (1 + 0.4 * l), s = 1.0;
  return c.setRGB(((l + (c.r - l) * s) * k) / base.r, ((l + (c.g - l) * s) * k) / base.g, ((l + (c.b - l) * s) * k) / base.b);
}

/** Uniforms that differ from person to person. */
export function castUniforms() {
  return { uFace: { value: new THREE.Vector4(0, 0, 0, 1) } };
}
/** Fills them for one look. uFace: x seed, z 1 for people of flesh, w strength of relief. */
export function dressUniforms(u, look) {
  if (!look) return;
  const seed = Math.abs((look.face || []).reduce((a, w, i) => a + w * (i * 7.31 + 1.7), 0.37) * 3.1) % 1;
  u.uFace.value.set(seed, 0, look.kind || look.lurk ? 0 : 1, look.body === 'c' ? 0.4 : 1);
}

export const CAST_PARS = `
uniform vec4 uFace;
float gSkin = 0.0, gThin = 0.0, gCav = 1.0, gMouth = 0.0; vec3 gSoft = vec3(0.0, 0.0, 1.0);
`;

export const EYE = `
// An eye drawn in its own frame: e is the direction from the centre of the eyeball, inner points toward the nose.
vec3 eyeColor(vec2 e, vec3 iris, vec3 V, float inner, out float inIris) {
  vec2 q = e - uGaze.xy; float R = 0.4;
  float r0 = length(q) / R;
  // the iris lies behind the cornea
  vec2 qi = q - V.xy / max(V.z, 0.35) * 0.09 * (1.0 - smoothstep(0.5, 1.0, r0));
  float r = length(qi) / R, a = atan(qi.y, qi.x) + uFace.x * 6.0;
  float fib = textureLod(tWear, vec2(a * 0.7, r * 0.08), 0.0).r, fib2 = textureLod(tWear, vec2(a * 1.9 + 0.3, r * 0.2), 0.0).b;
  float spokes = sin(a * 46.0 + fib * 10.0) * 0.5 + 0.5;
  float lum = dot(iris, vec3(0.3, 0.6, 0.1));
  // dark eyes are never black and light eyes never neon
  iris = mix(vec3(lum), iris, 0.62 + 0.38 * uEyeGlow);
  iris = iris / (1.0 + lum * 2.4) * 1.2 + vec3(0.014, 0.008, 0.005);
  vec3 ic = iris * (0.45 + 0.9 * fib * (0.65 + 0.5 * spokes) + 0.3 * (fib2 - 0.5));
  float collar = smoothstep(0.72, 0.42, r + (fib - 0.5) * 0.3);
  ic = mix(ic, ic * vec3(1.35, 1.0, 0.62) + vec3(0.02, 0.01, 0.0), collar * 0.55);
  ic *= 1.0 - 0.72 * smoothstep(0.7, 1.0, r);                                         // limbal ring
  ic *= 0.62 + 0.75 * smoothstep(0.5, -0.8, qi.y / R);                                // light gathers low in the iris
  float pup = 0.33 + 0.06 * uFace.x;
  ic = mix(vec3(0.004), ic, smoothstep(pup - 0.05, pup + 0.05, r));
  // the white warms toward the corners, with faint veins and the caruncle by the nose
  float edge = smoothstep(1.0, 2.3, r0);
  vec3 white = mix(vec3(0.5, 0.46, 0.43), vec3(0.42, 0.27, 0.23), edge * 0.75);
  float vein = smoothstep(0.55, 0.9, textureLod(tWear, e * 1.3 + uFace.x, 0.0).g) * edge;
  white = mix(white, vec3(0.5, 0.2, 0.17), vein * 0.35);
  white *= 0.82 + 0.18 * smoothstep(1.0, 1.5, r0);
  float car = smoothstep(0.5, 0.68, e.x * inner) * smoothstep(0.4, 0.1, abs(e.y + 0.05));
  white = mix(white, vec3(0.42, 0.17, 0.15), car * 0.85);
  float w = max(fwidth(r0), 0.07); inIris = 1.0 - smoothstep(1.0 - w, 1.0 + w, r0);
  return mix(white, ic, inIris);
}`;

/** Wraps whatever direct light the shared lighting set up. */
export const CAST_LIGHT = `
void RE_Direct_Cast(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight out_) {
  if (gSkin > 0.5) {
    float nl = dot(N, L.direction), ns = dot(gSoft, L.direction);
    // red light travels furthest under the skin and ignores its finest relief
    vec3 n3 = vec3(mix(ns, nl, 0.35), mix(ns, nl, 0.75), nl), wr = gScatter;
    vec3 d = clamp((n3 + wr) / (1.0 + wr), 0.0, 1.0);
    d = d * d * (3.0 - 2.0 * d) * 0.6 + d * 0.4;
    d *= (1.0 + wr * 0.35);
    vec3 c = L.color * RECIPROCAL_PI;
    // light through ears, nostrils and lids
    float back = pow(clamp(dot(V, -normalize(L.direction + gSoft * 0.3)), 0.0, 1.0), 3.0) + 0.35 * clamp(-ns, 0.0, 1.0);
    out_.directDiffuse += c * m.diffuseContribution * (d * mix(vec3(1.0), vec3(gCav), vec3(0.5, 0.8, 0.9)) + back * gThin * vec3(0.5, 0.12, 0.05));
    // two lobes: a broad sheen and the sharper glint of oil
    float ndl = clamp(nl, 0.0, 1.0);
    if (ndl > 0.0) {
      PhysicalMaterial s = m; s.roughness = clamp(m.roughness * 1.25, 0.1, 1.0);
      vec3 sp = BRDF_GGX(L.direction, V, N, s) * 0.75;
      s.roughness = clamp(m.roughness * 0.72, 0.1, 1.0);
      sp += BRDF_GGX(L.direction, V, N, s) * 0.25;
      out_.directSpecular += L.color * ndl * sp * gCav * gCav;
    }
    return;
  }
  if (gMouth > 0.5) { IncidentLight l = L; l.color *= 0.85; RE_Direct(l, P, N, V, CN, m, out_); return; }
  RE_Direct(L, P, N, V, CN, m, out_);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cast
`;
