// Sunglasses. A lens is judged against the light around it: what it mirrors is held in proportion to the
// face it sits on, so a bright or featureless backdrop never turns the lenses into pale discs.
import { TUNING as T } from './tuning.js';

const f = v => (+v).toFixed(3);

// uLensP: mirror coating, opacity, roughness. vCUv runs -1..1 across each lens.
export const LENS_PARS = /* glsl */`
uniform vec3 uLensC; uniform vec4 uLensP;
vec3 cLensL = vec3(0.0); vec3 cLensG = vec3(0.0);
// Stand-in surroundings with a horizon, a few uprights and one bright opening. Mean near 1.
float cLensRoom(vec3 r, float soft){
  float a = atan(r.z, r.x), s = 0.04 + soft;
  float up = smoothstep(-s, s, r.y + 0.04);
  float sky = mix(1.5, 0.9, smoothstep(0.1, 0.9, r.y));
  float gnd = mix(0.45, 0.18, smoothstep(0.0, 0.6, -r.y));
  float cell = a * 2.2, id = floor(cell), u = fract(cell);
  float hgt = 0.1 + 0.45 * fract(sin(id * 12.9898) * 437.585);
  float block = (1.0 - smoothstep(hgt - s, hgt + s, r.y)) * smoothstep(0.0, 0.08 + soft, u) * (1.0 - smoothstep(0.7 - soft, 1.0, u));
  float pane = smoothstep(0.25 - soft, 0.3, u) * (1.0 - smoothstep(0.65, 0.7 + soft, u)) * smoothstep(0.12 - soft, 0.16, r.y) * (1.0 - smoothstep(0.46, 0.5 + soft, r.y)) * step(0.6, fract(sin(id * 78.233) * 137.13));
  return mix(gnd, sky * mix(1.0, 0.45, block) + pane * 1.6, up);
}
`;

export const LENS_SURF = /* glsl */`
float fr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
diffuseColor = vec4(vec3(1.0), clamp(uLensP.y + fr * fr * 0.5, 0.0, 1.0));
// a perfect mirror, so the renderer hands back the surroundings untouched
metalnessFactor = 1.0; roughnessFactor = max(uLensP.z, 0.06); cRefl = 1.0;`;

export const LENS_DIRECT = /* glsl */`
  cLensL += Lc * saturate(dot(cNg, L) * 0.6 + 0.4) * 0.3183;
  vec3 H = cSafe(L + V, N); float nh = saturate(dot(N, H));
  cLensG += Lc * (pow(nh, 500.0) * 3.0 + pow(nh, 60.0) * 0.06) * specK * step(0.0, nl);`;

export const LENS_LIGHT = /* glsl */`
{
  vec3 N = geometryNormal, V = geometryViewDir;
  vec3 R = reflect(-V, N), Rw = inverseTransformDirection(R, viewMatrix);
  vec3 env = reflectedLight.indirectSpecular;
  vec3 amb = iblIrradiance * 0.3183 + irradiance * 0.3183;
  #ifdef C_PROBE
  vec3 here = vLAmb.rgb + vLDir.rgb;
  here *= vLAmb.w / max(cLum(here), 1e-4);
  float gain = cLum(vLGain.rgb);
  #else
  vec3 here = amb + cLensL * 0.6;
  float gain = 1.0;
  #endif
  float lvl = max(cLum(here), 1e-4), el = cLum(env);
  vec3 hue = here / lvl;
  // the surroundings relative to the light on the face, with their contrast raised and their peaks held
  float rel = el / lvl;
  float shaped = pow(max(rel, 1e-3), 1.35);
  shaped = shaped / (1.0 + shaped * 0.9) * 1.5;
  vec3 envHue = el > 1e-5 ? mix(vec3(1.0), env / el, 0.8) : hue;
  float foot = clamp(length(fwidth(Rw)) * 1.5, 0.0, 0.4);
  float room = cLensRoom(Rw, foot);
  // featureless surroundings borrow some structure; busy ones keep their own
  float flatK = 1.0 - smoothstep(0.15, 0.8, abs(log2(max(rel, 0.02))));
  vec3 seen = envHue * shaped * mix(1.0, room, ${f(T.lensRoom)} * (0.4 + 0.6 * flatK));

  float coat = uLensP.x * uLensP.x;
  float clearK = 1.0 - smoothstep(0.3, 0.8, uLensP.y);
  vec3 tint = uLensC / max(max(uLensC.r, max(uLensC.g, uLensC.b)), 1e-3);
  float bright = smoothstep(0.02, 0.25, cLum(uLensC));
  float F0 = mix(${f(T.lensDark)}, ${f(T.lensMirror)}, coat * bright);
  F0 = mix(F0, 0.05, clearK);
  float nv = saturate(dot(N, V));
  float F = F0 + (0.5 - F0 * 0.5) * pow(1.0 - nv, 5.0);
  vec3 Fc = mix(vec3(1.0), tint, coat * bright * 0.8) * F;

  // darker toward the rim, where the frame and the brow shade the glass
  float rr = length(vCUv);
  float rim = mix(1.0, 0.45, smoothstep(0.6, 1.05, rr)) * mix(1.0, 0.7, smoothstep(0.3, 1.0, vCUv.y));
  vec3 refl = seen * Fc * lvl * rim;
  // the body of the glass: a little of its own tint
  vec3 body = here * min(uLensC, vec3(0.3)) * mix(0.5, 0.12, coat) * (1.0 - clearK * 0.8);
  vec3 glint = cLensG * (0.3 + coat) * rim;
  float gl = cLum(glint) / lvl; glint *= (gl > 1e-5 ? (1.0 - exp(-gl / 1.2)) * 1.2 / gl : 1.0);
  // dark glass stays darker than the face around it
  float ol = cLum(refl + body) / lvl, cap = mix(0.05, 0.2, clearK);
  vec3 o = (refl + body) * (cap * (1.0 - exp(-ol / cap)) / max(ol, 1e-5)) * gain + glint * gain * 0.25;
  reflectedLight.directDiffuse = vec3(0.0);
  reflectedLight.indirectDiffuse = o;
  reflectedLight.directSpecular = vec3(0.0);
  reflectedLight.indirectSpecular = vec3(0.0);
}
`;
