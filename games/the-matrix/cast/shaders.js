// Character materials: three.js PBR extended with skin scattering, hair anisotropy,
// per-vertex cloth response and the BODY_FX effects.
import * as THREE from '../vendor/three.module.min.js';
import { EXPOSURE, EXPOSURE_PARS } from './exposure.js';
import { TUNING as T } from './tuning.js';
import { LENS_PARS, LENS_SURF, LENS_DIRECT, LENS_LIGHT } from './lens.js';
import { EYE_VPARS, EYE_VMAIN, EYE_VPOST, EYE_PARS, EYE_SURF, EYE_DIRECT, EYE_WET } from './eyes.js';
import { SKIN_PARS, SKIN_PRE, SKIN_LIGHT, skinHook } from './skinlight.js';
import { WEAR_VPARS, WEAR_VMAIN, WEAR_PARS, WEAR_SURF, PROP_VPARS, PROP_PARS, PROP_SURF } from './surface.js';

export const FX_SLOTS = ['chrome', 'code', 'morph', 'glow', 'dissolve', 'wet', 'blood', 'sweat', 'mouthseal', 'flash', 'ghost', 'cracks', 'frost', 'coat', 'burn', 'x2'];

const COMMON = /* glsl */`
uniform vec4 uFx[4];
uniform vec4 uFxT; // time, height, seed, flash scale
uniform vec3 uGlow;
uniform sampler2D uNoise;
varying vec4 vRestP; varying vec4 vRestQ;
#define vRest vRestP.xyz
#define vCUv vec2(vRestP.w, vRestQ.w)
#define vRestN vRestQ.xyz
#define FX(i) uFx[i / 4][i % 4]
`;

const NOISE = /* glsl */`
vec3 cSafe(vec3 v, vec3 alt){ float l = dot(v, v); return l > 1e-12 ? v * inversesqrt(l) : alt; }
float cHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cHash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cHash3(i), cHash3(i + vec3(1,0,0)), f.x), mix(cHash3(i + vec3(0,1,0)), cHash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(cHash3(i + vec3(0,0,1)), cHash3(i + vec3(1,0,1)), f.x), mix(cHash3(i + vec3(0,1,1)), cHash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec4 cTex(vec3 p, vec3 n, float s){ vec3 w = abs(n) + 0.001; w *= w; w *= w; w /= (w.x + w.y + w.z);
  return texture2D(uNoise, p.zy * s) * w.x + texture2D(uNoise, p.xz * s) * w.y + texture2D(uNoise, p.xy * s) * w.z; }
float cCells(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z); vec3 o = vec3(cHash3(i + g), cHash3(i + g + 17.1), cHash3(i + g + 41.7));
    float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return b - a; }
`;

// Creeping front of the liquid chrome: starts at the right hand, climbs the arm, then covers the body.
const CHROME = /* glsl */`
float chromeField(vec3 p){
  float h = uFxT.y / 1.8;
  vec3 q = p / h;
  float d = length((q - vec3(-0.62, 1.08, 0.05)) * vec3(1.0, 0.8, 1.0));
  return d / 1.75 + (cNoise(q * 9.0) - 0.5) * 0.12 + (cNoise(q * 28.0) - 0.5) * 0.04;
}
`;

const VERT_FX = /* glsl */`
#ifdef C_FX
{
  float mo = FX(2), ch = FX(0);
  if (mo > 0.0) {
    float t = uFxT.x;
    vec3 q = position * 7.0;
    float w = sin(q.y * 2.3 + t * 9.0 + sin(q.x * 3.0 + t * 5.0)) * 0.5 + (cNoise(q * 1.7 + vec3(0.0, t * 4.0, 0.0)) - 0.5) * 1.6;
    float band = step(0.72, cHash(vec2(floor(position.y * 28.0), floor(t * 18.0))));
    transformed += objectNormal * w * 0.022 * mo + vec3(band * 0.03 * mo * sin(t * 40.0 + position.y * 9.0), 0.0, 0.0);
  }
  if (ch > 0.0) {
    float f = chromeField(position), e = ch * 1.25 - 0.1;
    float lq = (f - e) * 28.0, lip = exp(-lq * lq);
    float inside = smoothstep(e, e - 0.1, f);
    transformed += objectNormal * (lip * 0.006 + inside * (0.002 + 0.0015 * sin(position.y * 60.0 - uFxT.x * 6.0)));
  }
}
#endif
`;

const FALLBACK_ENV = /* glsl */`
vec3 cEnv(vec3 r, float rough){
  float y = r.y;
  vec3 sky = mix(vec3(0.30, 0.34, 0.33), vec3(0.75, 0.82, 0.80), smoothstep(0.0, 0.8, y));
  vec3 gnd = mix(vec3(0.10, 0.11, 0.10), vec3(0.03), smoothstep(0.0, -0.6, y));
  float s = 0.02 + rough * 0.6;
  vec3 c = mix(gnd, sky, smoothstep(-s, s, y));
  float a = atan(r.z, r.x);
  float win = smoothstep(0.55 - rough, 0.75, sin(a * 5.0) * 0.5 + 0.5) * smoothstep(0.05, 0.2, y) * smoothstep(0.75, 0.5, y);
  return c + win * (1.0 - rough) * 1.2;
}
`;

const FRAG_HEAD = /* glsl */`
float cAO = 1.0; float cCoat = 0.0; float cCoatR = 0.1; vec3 cSheen = vec3(0.0); float cSheenR = 0.5;
float cSSS = 0.0; float cSpec = 1.0; vec3 cN = vec3(0.0, 0.0, 1.0); vec3 cEmit = vec3(0.0); float cAniso = 0.0; vec3 cTan = vec3(0.0, 1.0, 0.0);
float cShift = 0.0; vec3 cNg = vec3(0.0, 0.0, 1.0); float cRefl = 0.0; float cAlphaCut = 0.0; vec3 cBump = vec3(0.0); float cSpecMax = 1.0;
float cOil = 0.3; float cLip = 0.0; float cOcc = 1.0; float cIris = 0.0; float cTear = 0.0; float cCav = 1.0; float cFuzz = 0.0;  float cGain = 1.0; vec3 cGlint = vec3(0.0);
${EXPOSURE_PARS}
${SKIN_PARS}
`;

const FACE_BLOOD = /* glsl */`
#ifdef C_HEAD
// One trickle running down from o. Returns thickness 0..1.
float cTrickle(vec2 p, vec2 o, float len, float w, float drift, float seed){
  float d = o.y - p.y; if (d < -w * 2.0 || d > len + w * 2.0) return 0.0;
  float t = clamp(d / len, 0.0, 1.0);
  float x = o.x + drift * d + (sin(d * 240.0 + seed) * 0.0005 + sin(d * 700.0 + seed * 3.0) * 0.00012) * smoothstep(0.0, 0.008, d);
  float wd = w * (1.3 - 0.6 * t) * (0.9 + 0.15 * sin(d * 450.0 + seed * 5.0) + 0.08 * sin(d * 1100.0 + seed));
  float bd = (t - 0.95) * 12.0; wd += w * 0.35 * exp(-bd * bd); // bead at the end
  float r = length(vec2(p.x - x, d - clamp(d, 0.0, len)));
  return (1.0 - smoothstep(wd * 0.35, wd * 1.35, r)) * (1.0 - 0.25 * t * (1.0 - exp(-bd * bd)));
}
float cBlot(vec2 p, vec2 o, vec2 r, float ang){ vec2 q = p - o; float c = cos(ang), s = sin(ang); q = mat2(c, -s, s, c) * q; return exp(-dot(q / r, q / r)); }
// x: fresh blood thickness, y: dried smear, z: bruise
vec3 cFaceBlood(vec3 h, float bl, float lip){
  vec2 p = h.xy; float front = smoothstep(0.085, 0.105, h.z);
  if (front <= 0.0) return vec3(0.0);
  vec4 n1 = texture2D(uNoise, p * 16.0 + 0.3), n2 = texture2D(uNoise, p * 50.0 + 0.7);
  vec4 n3 = texture2D(uNoise, p * vec2(60.0, 14.0) + 0.1);
  vec2 w = p + (n1.rg - 0.5) * 0.003 + (n2.rg - 0.5) * 0.0012;
  vec2 wt = p + (n1.rg - 0.5) * 0.0012 + (n2.rg - 0.5) * 0.0003;
  float g1 = smoothstep(0.05, 0.3, bl), g2 = smoothstep(0.18, 0.45, bl), g3 = smoothstep(0.3, 0.65, bl), g4 = smoothstep(0.6, 1.0, bl);
  float b = 0.0, s = 0.0, br = 0.0;
  float rag = (n2.r - 0.5) * 0.5 + (n1.g - 0.5) * 0.4;
  // split lip near the corner of the mouth, a short run down the chin
  float run = 0.004 + 0.014 * g1 + 0.012 * g3 + 0.015 * g4;
  b = max(b, cTrickle(wt, vec2(0.019, 0.2295), run, 0.0023, -0.1, 1.0) * step(0.001, g1));
  b = max(b, smoothstep(0.3, 0.75, cBlot(w, vec2(0.019, 0.2300), vec2(0.0055, 0.0026), 0.25) + rag) * g1);
  float lower = lip * (1.0 - smoothstep(0.2305, 0.2335, p.y));
  b = max(b, lower * smoothstep(0.0, 0.018, p.x + rag * 0.01) * 0.6 * g1);
  s = max(s, cBlot(w, vec2(0.019, 0.222), vec2(0.008, 0.011), 0.15) * g1);
  br = max(br, cBlot(w, vec2(0.02, 0.226), vec2(0.012, 0.01), 0.0) * g1 * 0.7);
  // from one nostril onto the upper lip
  b = max(b, cTrickle(wt, vec2(-0.0078, 0.2585), 0.003 + 0.012 * g2 + 0.006 * g4, 0.0021, -0.1, 4.0) * step(0.001, g2));
  b = max(b, smoothstep(0.3, 0.8, cBlot(w, vec2(-0.008, 0.2585), vec2(0.0045, 0.0025), 0.0) + rag) * g2);
  s = max(s, cBlot(w, vec2(-0.010, 0.249), vec2(0.007, 0.008), -0.2) * g2 * 0.9);
  // cut over the brow on the other side
  vec2 cp = vec2(-0.043, 0.327);
  b = max(b, smoothstep(0.3, 0.7, cBlot(w, cp, vec2(0.006, 0.0014), -0.35) + rag * 0.5) * g3);
  b = max(b, cTrickle(wt, cp + vec2(-0.004, -0.0015), 0.003 + 0.016 * g3 + 0.03 * g4, 0.0018, -0.35, 7.0) * step(0.001, g3));
  s = max(s, cBlot(w, cp, vec2(0.011, 0.006), -0.35) * g3);
  br = max(br, cBlot(w, cp, vec2(0.016, 0.011), -0.3) * g3);
  // graze and bruise on the cheekbone
  float graze = cBlot(w, vec2(0.043, 0.281), vec2(0.010, 0.0045), 0.35);
  b = max(b, smoothstep(0.55, 0.95, graze * (0.3 + 1.1 * n2.g)) * g3 * 0.7);
  s = max(s, graze * g2 * 0.9);
  br = max(br, cBlot(w, vec2(0.041, 0.283), vec2(0.016, 0.011), 0.3) * g2);
  // heavier bleeding
  b = max(b, cTrickle(wt, vec2(0.0078, 0.2585), 0.004 + 0.04 * g4, 0.0023, 0.1, 9.0) * step(0.001, g4));
  b = max(b, cTrickle(wt, vec2(-0.020, 0.2295), 0.004 + 0.03 * g4, 0.0023, 0.1, 12.0) * step(0.001, g4));
  b = max(b, lip * 0.6 * g4);
  s = max(s, cBlot(w, vec2(0.0, 0.215), vec2(0.025, 0.02), 0.0) * g4);
  s = clamp(s * (0.3 + 1.1 * n1.g) * (0.55 + 0.9 * n3.r) - 0.08, 0.0, 1.0);
  return vec3(b, s, br) * front;
}
#endif
`;

const FX_SURFACE = /* glsl */`
#ifdef C_FX
{
  float t = uFxT.x; float hN = vRest.y / uFxT.y;
  vec4 nz = cTex(vRest + uFxT.z, vRestN, 2.2);
  vec4 nf = cTex(vRest + uFxT.z, vRestN, 9.0);
  // dissolve
  float ds = FX(4);
  if (ds > 0.0) {
    float f = nz.r * 0.65 + nf.g * 0.15 + (1.0 - hN) * 0.25;
    float e = ds * 1.15 - 0.05;
    if (f < e) discard;
    cEmit += uGlow * smoothstep(e + 0.06, e, f) * 6.0;
  }
  // wet
  float wet = FX(5);
  if (wet > 0.0) {
    float streak = cTex(vRest * vec3(6.0, 0.6, 6.0) + vec3(0.0, t * 0.05, 0.0), vRestN, 3.0).g;
    float w = clamp(wet * (0.75 + 0.5 * streak), 0.0, 1.0);
    #ifdef C_SKIN
      diffuseColor.rgb *= mix(1.0, 0.92, w);
      float drop = smoothstep(0.62, 0.85, nf.b) * w;
      cN.xy += (nf.rg - 0.5) * 0.2 * drop;
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.4), w * 0.7);
      cCoat = max(cCoat, w * 0.12 + drop * 0.2); cCoatR = mix(cCoatR, 0.25, w);
    #else
      float absorb = smoothstep(0.45, 0.8, roughnessFactor);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6), w * (1.0 - metalnessFactor) * smoothstep(0.3, 0.8, roughnessFactor));
      // soaked cloth darkens and gains a soft sheen; only hard surfaces turn glossy
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, mix(0.36, 0.55, absorb)), w * 0.7);
      cCoat = max(cCoat, w * mix(0.3, 0.12, absorb) * (0.6 + 0.8 * streak)); cCoatR = mix(cCoatR, mix(0.2, 0.32, absorb), w);
    #endif
    cSheen *= 1.0 - w * 0.7;
  }
  // sweat
  float sw = FX(7);
  if (sw > 0.0) {
    #ifdef C_SKIN
      vec4 beads = cTex(vRest, vRestN, 22.0);
      float b = smoothstep(0.62, 0.8, beads.b) * sw;
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.38), sw * (0.6 + 0.4 * nz.r));
      cCoat = max(cCoat, sw * 0.2 + b * 0.25); cCoatR = 0.22;
      cN.xy += (beads.rg - 0.5) * b * 0.4;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.02, 0.93, 0.92), sw * 0.6);
    #else
      float patchy = smoothstep(0.75 - sw * 0.5, 0.95 - sw * 0.4, nz.r + (1.0 - cAO) * 0.6);
      diffuseColor.rgb *= 1.0 - 0.35 * patchy * sw;
      roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.5), patchy * sw * 0.6);
    #endif
  }
  // blood
  float bl = FX(6);
  if (bl > 0.0) {
    vec3 q = vRest / (uFxT.y / 1.8);
    float spots = 0.0;
    spots = max(spots, 1.0 - length((q - vec3(0.07, 1.30, 0.13)) * vec3(1.0, 0.7, 1.0)) / 0.16);
    spots = max(spots, 1.0 - length((q - vec3(-0.09, 1.12, 0.13)) * vec3(1.0, 0.6, 1.0)) / 0.14);
    spots = max(spots, 1.0 - length((q - vec3(0.02, 1.22, -0.12)) * vec3(1.0, 0.7, 1.0)) / 0.15);
    spots = max(spots, 1.0 - length((q - vec3(-0.30, 1.30, 0.03))) / 0.10);
    spots = max(spots, 1.0 - length((q - vec3(0.11, 0.70, 0.08)) * vec3(1.0, 0.6, 1.0)) / 0.12);
    #ifdef C_HEAD
      vec3 fb = cFaceBlood(vHead, bl, cLip);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.62, 0.66), fb.z * 0.75);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.24, 0.20), fb.y * 0.8);
      vec3 fresh = mix(diffuseColor.rgb * vec3(0.6, 0.12, 0.1), vec3(0.11, 0.006, 0.005), smoothstep(0.3, 1.0, fb.x));
      diffuseColor.rgb = mix(diffuseColor.rgb, fresh, smoothstep(0.0, 0.7, fb.x) * 0.92);
      roughnessFactor = mix(roughnessFactor, 0.5, fb.y * 0.5);
      roughnessFactor = mix(roughnessFactor, 0.22, fb.x);
      cCoat = max(cCoat, fb.x * 0.35); cCoatR = mix(cCoatR, 0.15, fb.x);
      cSpec = mix(cSpec, 1.0, fb.x); cSSS *= 1.0 - 0.7 * fb.x; cSheen *= 1.0 - fb.x;
      vec2 bsl = vec2(dFdx(fb.x), dFdy(fb.x)) / max(length(fwidth(vHead)), 1e-5) * 0.0003;
      cN = normalize(cN + vec3(clamp(-bsl, -0.6, 0.6), 0.0));
      cGuard = 1.0 - 0.5 * max(fb.x, fb.y * 0.5);
    #elif !defined(C_EYE) && !defined(C_LASH) && !defined(C_HAIR) && !defined(C_LENS)
      float drip = cTex(vRest * vec3(5.0, 0.7, 5.0), vRestN, 2.0).r;
      spots = smoothstep(0.0, 0.15, spots + (nz.r - 0.5) * 0.9 + (drip - 0.5) * 0.6 - (1.0 - bl) * 0.9);
      spots = max(spots, smoothstep(0.80, 0.86, nf.b + nz.g * 0.2) * bl * 0.8);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.006, 0.004) * (0.6 + 0.6 * nf.r), spots * 0.95);
      roughnessFactor = mix(roughnessFactor, 0.3, spots); metalnessFactor *= 1.0 - spots;
      cSheen *= 1.0 - spots; cSSS *= 1.0 - spots;
    #endif
  }
  // electrical burns: scorched patches with raw edges
  float bn = FX(14);
  if (bn > 0.0) {
    vec3 q = vRest / (uFxT.y / 1.8);
    float zone = 1.0 - length((q - vec3(0.10, 1.32, 0.10)) * vec3(1.0, 0.8, 0.7)) / 0.32;
    zone = max(zone, 1.0 - length(q - vec3(0.30, 1.30, 0.0)) / 0.2);
    zone = max(zone, 0.6 - length(q - vec3(0.05, 1.62, 0.08)) / 0.2);
    float f = zone + (nz.r - 0.5) * 1.1 + (nf.g - 0.5) * 0.4 - (1.0 - bn);
    float raw = smoothstep(-0.1, 0.15, f), chr = smoothstep(0.15, 0.45, f);
    #ifdef C_SKIN
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.04, 0.03), raw * 0.8);
      roughnessFactor = mix(roughnessFactor, 0.4, raw);
    #else
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.05, 0.03), raw * 0.8);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.02, 0.018) * (0.6 + nf.r), chr * 0.9);
    roughnessFactor = mix(roughnessFactor, 0.85, chr); cSheen *= 1.0 - raw; cCoat *= 1.0 - raw;
    cN.xy += (nf.rg - 0.5) * chr * 0.8;
  }
  // frost
  float fr = FX(12);
  if (fr > 0.0) {
    float up = clamp(vRestN.y * 0.5 + 0.5, 0.0, 1.0);
    float m = smoothstep(1.0 - fr, 1.25 - fr, nz.r * 0.5 + nf.g * 0.3 + up * 0.45);
    float cr = smoothstep(0.7, 0.9, nf.b);
    diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), vec3(0.75, 0.88, 1.1), fr), vec3(0.72, 0.82, 0.92), m * 0.85);
    roughnessFactor = mix(roughnessFactor, 0.55 - cr * 0.4, m); metalnessFactor *= 1.0 - m;
    cN.xy += (nf.rg - 0.5) * m * 1.2; cSheen = mix(cSheen, vec3(0.5, 0.6, 0.7), m);
    cEmit += vec3(0.02, 0.05, 0.09) * fr;
  }
  // chrome
  float ch = FX(0);
  if (ch > 0.0) {
    float f = chromeField(vRest), e = ch * 1.25 - 0.1;
    float m = smoothstep(e + 0.004, e - 0.004, f);
    float lq = (f - e + 0.012) * 60.0, lip = exp(-lq * lq);
    vec3 rip = vec3(cNoise(vRest * 30.0 + t * 1.5), cNoise(vRest * 30.0 + 7.0 - t * 1.3), 0.0) - vec3(0.5, 0.5, 0.0);
    float live = 1.0 - smoothstep(0.0, 0.35, e - f) * 0.7;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.88, 0.90), m);
    metalnessFactor = mix(metalnessFactor, 1.0, m); roughnessFactor = mix(roughnessFactor, 0.06, m);
    cN = normalize(mix(cN, normalize(vec3(rip.xy * 0.35 * live + lip * 0.8, 1.0)), m));
    cAO = mix(cAO, 0.6 + 0.4 * cAO, m); cSheen *= 1.0 - m; cSSS *= 1.0 - m; cCoat *= 1.0 - m; cAniso *= 1.0 - m; cSpec = mix(cSpec, 1.0, m);
    cRefl = max(cRefl, m); cMetal = m; cShapeK *= 1.0 - m; cThin *= 1.0 - m;
    diffuseColor.a = mix(diffuseColor.a, 1.0, m * step(0.5, diffuseColor.a));
  }
  // cracks of light
  float ck = FX(11);
  if (ck > 0.0) {
    float grow = smoothstep(1.0 - ck * 1.3, 1.2 - ck * 1.3, nz.g * 0.6 + (1.0 - abs(hN - 0.72) * 1.6) * 0.6);
    float c = 0.0, halo = 0.0;
    if (grow > 0.0) {
      vec3 wp = vRest * 9.0 + (nz.rgb - 0.5) * 1.2 + (nf.rg - 0.5).xyx * 0.25;
      float e1 = cCells(wp);
      c = (1.0 - smoothstep(0.0, 0.03 + ck * 0.09, e1)) * grow;
      halo = (1.0 - smoothstep(0.0, 0.35, e1)) * grow;
    }
    diffuseColor.rgb *= 1.0 - 0.6 * halo;
    cEmit += mix(vec3(1.0, 0.75, 0.4), vec3(1.0, 0.97, 0.9), c) * (c * 9.0 + halo * 0.8) * (0.4 + ck) * (0.85 + 0.15 * sin(t * 20.0 + nz.r * 10.0));
  }
}
#endif
`;

const FX_POST = /* glsl */`
#ifdef C_FX
{
  float t = uFxT.x;
  float fr1 = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  float cd = FX(1);
  if (cd > 0.0) {
    vec3 an = abs(vRestN);
    vec2 g = (an.x > an.z ? vRest.zy : vRest.xy) * vec2(70.0, 52.0);
    vec2 cell = floor(g), f = fract(g);
    float col = cHash(vec2(cell.x, 3.0));
    float speed = 4.0 + col * 10.0;
    float y = cell.y + floor(t * speed) + col * 50.0;
    float trail = fract(y / (10.0 + col * 14.0));
    float head = smoothstep(0.9, 1.0, trail);
    vec2 sub = floor(f * vec2(4.0, 5.0));
    float glyph = step(0.45, cHash(sub + cell * 7.13 + floor(t * (2.0 + col * 6.0)) * step(0.6, cHash(cell))));
    glyph *= step(0.12, f.x) * step(0.1, f.y);
    float lum = dot(outgoingLight, vec3(0.3, 0.6, 0.1));
    float body = 0.25 + 1.6 * min(lum * 3.0, 1.0) + fr1 * 0.8;
    vec3 code = vec3(0.1, 1.0, 0.35) * (glyph * (0.15 + trail * trail * 1.6) * body + 0.04 * body) + vec3(0.7, 1.0, 0.8) * glyph * head * 2.0;
    outgoingLight = mix(outgoingLight, code + outgoingLight * vec3(0.1, 0.5, 0.2) * (1.0 - cd), cd);
  }
  float mo = FX(2);
  if (mo > 0.0) {
    float band = cHash(vec2(floor(vRest.y * 40.0), floor(t * 24.0)));
    outgoingLight = outgoingLight * (1.0 + (band - 0.5) * 1.2 * mo) + vec3(0.25, 0.5, 0.4) * fr1 * mo * 1.5 + vec3(0.6) * step(0.93, band) * mo;
  }
  float gl = FX(3);
  if (gl > 0.0) outgoingLight += uGlow * gl * (0.25 + 2.5 * fr1 * fr1) * (0.9 + 0.1 * sin(t * 3.0));
  float fl = FX(9) * uFxT.w;
  if (fl > 0.0) outgoingLight += vec3(1.0, 0.95, 0.9) * fl * (0.6 + fr1);
  float gh = FX(10);
  if (gh > 0.0) {
    float scan = 0.85 + 0.15 * sin(vRest.y * 400.0 + t * 5.0);
    vec3 gcol = (uGlow * 0.5 + vec3(0.2, 0.35, 0.4)) * (0.15 + 2.2 * fr1 * fr1) * scan + outgoingLight * 0.15;
    outgoingLight = mix(outgoingLight, gcol, gh);
    diffuseColor.a *= mix(1.0, 0.18 + 0.7 * fr1 * fr1, gh);
  }
}
#endif
`;

// ---------------------------------------------------------------- per-kind surface code
const KINDS = {
  skin: {
    vpars: `attribute vec3 aHead; attribute float aScalp; varying vec4 vHeadS;`,
    vmain: `vHeadS = vec4(aHead, aScalp);`,
    fpars: `varying vec4 vHeadS;
#define vHead vHeadS.xyz
#define vScalp vHeadS.w
float cBlob(vec3 p, vec3 c, vec3 r){ vec3 q = (vec3(abs(p.x), p.yz) - c) / r; return exp(-dot(q, q)); }
uniform sampler2D tAlb; uniform highp sampler2DArray tHead; uniform highp sampler2DArray tPore;
uniform vec3 uSkinAvg, uTint, uHairC, uBeardC, uBrowC, uLipC, uEyeC, uShadowC, uWr, uWrR;
uniform vec4 uBrowSel, uBrowP; // brow row, brow lift, per-style scalp, blush
uniform vec4 uGroom;  // scalp, beard, goatee, moustache
uniform vec4 uGroom2; // receding, bald crown, right lids closed
uniform vec4 uMake;   // lip, eyeliner, age, flush
uniform vec4 uMake2;  // eyeshadow, lids closed, definition, bare chest
uniform vec4 uSkinP;  // roughness bias, pore strength, oil, grime
#ifdef C_FACE
uniform sampler2D tFaceN, tFaceM; // normal xy and cavity; occlusion, roughness and the hair in the photo
uniform vec4 uFace; // relief, brows taken away, cavity, specular
#endif
`,
    surf: `
vec2 uv = vCUv;
vec3 alb = texture2D(tAlb, uv).rgb * uTint;
vec4 mk = texture(tHead, vec3(uv, 0.0)), nr = texture(tHead, vec3(uv, 1.0)), g1 = texture(tHead, vec3(uv, 2.0));
vec4 g3 = texture(tHead, vec3(uv, 3.0)), wr = texture(tHead, vec3(uv, 4.0));
vec4 pr = texture(tPore, vec3(uv * 30.0, 0.0)), pr2 = texture(tPore, vec3(uv * 11.0 + 0.37, 0.0));
#ifdef C_FACE
vec4 pr3 = texture(tPore, vec3(mat2(0.8, 0.6, -0.6, 0.8) * uv * 17.0, 0.0));
#endif
float cav = 1.0, ownHair = 0.0;
#ifdef C_FACE
{
  vec3 fn = texture2D(tFaceN, uv).rgb, fm = texture2D(tFaceM, uv).rgb;
  nr.xy = 0.5 + (fn.xy - 0.5) * uFace.x; cav = mix(1.0, fn.z, uFace.z);
  mk.r = fm.r; mk.g = fm.g; ownHair = fm.b;
  if (uFace.y > 0.0) { // brows shaved away: plain skin with a trace of its grain
    float sh = smoothstep(0.05, 0.6, ownHair) * uFace.y;
    alb = mix(alb, uTint * uSkinAvg * (0.86 + 0.1 * pr2.b), sh); ownHair *= 1.0 - uFace.y; mk.g -= 0.2 * sh;
  }
  if (textureSize(tAlb, 0).x < 4) alb = uTint * uSkinAvg;
}
#endif
// mk.b: 0 inside the head, 0.4..0.6 how freely light spreads under the skin, above that how thin the flesh is
float spread = clamp((mk.b - 0.4) * 5.0, 0.0, 1.0), thin = clamp((mk.b - 0.6) * 2.5, 0.0, 1.0);
vec3 avg = uTint * uSkinAvg;
float deep = 1.0 - smoothstep(0.08, 0.25, cLum(avg));
float seal = FX(8);
float lipM = g3.r * (1.0 - seal); cLip = lipM;
alb = mix(alb, avg, g3.r * seal);
alb *= 0.97 + 0.06 * pr2.b;
alb *= mix(vec3(0.84, 0.76, 0.74), vec3(1.0), cav);
alb = mix(alb, alb * vec3(1.08, 0.86, 0.84), uMake.w * (0.85 - spread * 0.15));
float frontF = smoothstep(0.05, 0.09, vHead.z);
float cheekZ = cBlob(vHead, vec3(0.040, 0.272, 0.11), vec3(0.024, 0.020, 0.05)) * frontF;
float noseZ = cBlob(vHead, vec3(0.0, 0.268, 0.14), vec3(0.018, 0.016, 0.03)) * frontF;
float sockZ = cBlob(vHead, vec3(0.031, 0.302, 0.11), vec3(0.022, 0.014, 0.04)) * frontF;
alb = mix(alb, alb * vec3(1.05, 0.82, 0.82), uBrowP.w * clamp(cheekZ * 1.1 + 0.4 * noseZ, 0.0, 1.0));
// lipstick keeps the shading of the lips beneath
float lipShade = clamp(cLum(alb) / max(cLum(avg) * 0.55, 1e-3), 0.5, 1.3);
#ifdef C_FACE
// over photographed lips it stains them and keeps their own texture
vec3 stain = uLipC / max(cLum(uLipC), 0.01);
stain = mix(vec3(1.0), stain, 0.6) * mix(cLum(alb), cLum(uLipC) * lipShade, 0.5);
alb = mix(alb, stain, smoothstep(0.1, 0.9, lipM) * uMake.x);
#else
alb = mix(alb, uLipC * lipShade * (0.9 + 0.2 * pr2.b), lipM * uMake.x);
#endif
float shut = vHead.x > 0.0 ? uMake2.y : uGroom2.z;
float lidZone = g3.b;
alb = mix(alb, mix(alb * uShadowC * 2.0, uShadowC, 0.5) * (0.85 + 0.3 * pr2.b), lidZone * uMake2.x * (1.0 - 0.4 * shut));
#ifdef C_FACE
alb = mix(alb, uEyeC, g3.g * g3.g * uMake.y);
#else
alb = mix(alb, uEyeC, g3.g * uMake.y);
#endif
// brows live in a frontal projection
vec2 bu = vec2((vHead.x + 0.07) / 0.14, (vHead.y - uBrowP.y - 0.300) / 0.035);
float brow = 0.0; float blod = clamp(log2(max(length(fwidth(vHead.xy)) * 7000.0, 1.0)), 0.0, 5.0);
if (bu.x > 0.0 && bu.x < 1.0 && bu.y > 0.0 && bu.y < 1.0 && vHead.z > 0.07) brow = dot(textureLod(tHead, vec3(bu.x, 1.0 - (uBrowP.x + 1.0 - bu.y) * 0.25, 5.0), blod), uBrowSel);
float scalpM = uBrowP.z > 0.5 ? smoothstep(0.0, 1.0, vScalp + (pr.a - 0.5) * 0.5 * vScalp * (1.0 - vScalp) * 2.0) : mix(mix(g1.r, g3.a, uGroom2.x), wr.a, uGroom2.y);
float scalp = clamp(scalpM * uGroom.x, 0.0, 1.0);
float beard = clamp(max(max(g1.g * uGroom.y, g1.b * uGroom.z), g1.a * uGroom.w), 0.0, 1.0);
beard = clamp(beard * (0.8 + 0.6 * pr.a * (1.0 - beard)), 0.0, 1.0);
alb = mix(alb, mix(alb * 0.5, uHairC, uBrowP.z > 0.5 ? 0.92 : 0.8), scalp);
alb = mix(alb, mix(alb * vec3(0.55, 0.54, 0.56), uBeardC + 0.008, 0.72), beard * 0.92);
alb = mix(alb, mix(uBrowC, alb * 0.25, 0.25), clamp(brow, 0.0, 1.0) * 0.92);
brow = max(brow, ownHair);
float hairM = max(scalp, beard);
// folds driven by expression, each side on its own
vec3 wW = mix(uWrR, uWr, smoothstep(-0.012, 0.012, vHead.x)) * vec3(0.9, 0.85, 0.9) * ${T.wrinkles.toFixed(2)} + uMake.z * vec3(0.4, 0.5, 0.6);
float wrk = clamp(dot(wr.rgb, wW), 0.0, 1.0);
vec2 wsl = vec2(0.0);
if (wW.x + wW.y + wW.z > 0.01) {
  vec2 o = vec2(3.5 / 1024.0, 0.0);
  float wx = dot(texture(tHead, vec3(uv + o.xy, 4.0)).rgb, wW) - dot(texture(tHead, vec3(uv - o.xy, 4.0)).rgb, wW);
  float wy = dot(texture(tHead, vec3(uv + o.yx, 4.0)).rgb, wW) - dot(texture(tHead, vec3(uv - o.yx, 4.0)).rgb, wW);
  wsl = vec2(wx, wy) * 1.1; // a fold sinks in
}
alb *= 1.0 - vec3(0.07, 0.11, 0.11) * wrk;
if (uSkinP.w > 0.0) { float gr = cTex(vRest, vRestN, 6.0).r; alb *= mix(vec3(1.0), vec3(0.55, 0.5, 0.45), smoothstep(0.4, 0.8, gr) * uSkinP.w); }
#ifdef C_FACE
alb = max(mix(vec3(cLum(alb)), alb, ${T.skinSat.toFixed(2)}), 0.0);
#endif
diffuseColor.rgb = alb;
cAO = mk.r * (1.0 - 0.3 * scalp * uBrowP.z) * (1.0 - 0.15 * wrk);
// where a low neckline bares the join between head and body, the head's shading eases into the body's
if (uMake2.w > 0.0) cAO = mix(cAO, 0.97, uMake2.w * (1.0 - smoothstep(0.004, 0.05, vHead.y - (0.0723 + 3.5 * vHead.x * vHead.x - 0.13 * vHead.z))));
// a closed lid is a smooth dome: the shading baked for the open eye lets go of it
float lidOpen = 1.0 - shut * smoothstep(0.1, 0.6, lidZone);
cAO = mix(0.85, cAO, lidOpen);
cBaked = vec3(nr.b, nr.a, mk.a) * 2.4;
cFaceK = smoothstep(0.135, 0.195, vHead.y);
cBakeK = lidOpen * cFaceK;
cShapeK = mix(uMake2.z, 1.0, uMake2.w * (1.0 - cFaceK));
// inside the mouth: warm flesh that darkens with depth
float inHead = 1.0 - smoothstep(0.1, 0.35, mk.b);
float inMouth = inHead * (1.0 - smoothstep(0.04, 0.05, abs(vHead.x))) * (1.0 - smoothstep(0.025, 0.035, abs(vHead.y - 0.235))) * (1.0 - smoothstep(0.250, 0.254, vHead.y));
// inside the nostrils
float inNose = inHead * step(0.250, vHead.y) * (1.0 - step(0.28, vHead.y)) * (1.0 - step(0.02, abs(vHead.x)));
diffuseColor.rgb = mix(diffuseColor.rgb, avg * vec3(0.2, 0.1, 0.08), inNose);
cAO *= 1.0 - 0.6 * inNose; cIn = inNose;
if (inMouth > 0.0) {
  float dp = smoothstep(0.075, 0.125, vHead.z + abs(vHead.x) * 0.6);
  vec3 flesh = mix(vec3(0.07, 0.018, 0.015), mix(avg * vec3(0.6, 0.3, 0.28), vec3(0.20, 0.055, 0.048), 0.6), dp);
  diffuseColor.rgb = mix(diffuseColor.rgb, flesh, inMouth);
  cAO = mix(cAO, 0.45 + 0.3 * dp, inMouth);
  cShapeK *= 1.0 - inMouth; cIn = max(cIn, inMouth);
}
float nearEye = 1.0 - smoothstep(0.012, 0.02, abs(vHead.y - 0.302));
#ifdef C_FACE
float rgh = mix(max(mk.g, 0.34), mk.g, max(nearEye * (1.0 - shut), lipM));
#else
float rgh = mix(max(mk.g, 0.44), mk.g, max(nearEye * (1.0 - shut), lipM));
#endif
roughnessFactor = clamp(rgh + uSkinP.x + (pr2.b - 0.5) * 0.08 + (pr.r - 0.5) * 0.1 + hairM * 0.3 + (brow - ownHair) * 0.3 - lipM * uMake.x * 0.08 + deep * 0.05, 0.15, 1.0);
float pk = uSkinP.y *
#ifdef C_FACE
${T.skinMicro.toFixed(2)} *
#endif
 (0.5 + 0.5 * clamp(noseZ + cheekZ, 0.0, 1.0)) * (1.0 - 0.8 * sockZ) * (1.0 - lipM) * smoothstep(0.2, 0.4, mk.b) * (1.0 - 0.3 * deep);
vec2 micro = (pr.xy * 2.0 - 1.0) * pk;
#ifdef C_FACE
micro = micro * (0.6 + 0.8 * pr2.b) * (1.0 - ownHair) + (pr3.xy * 2.0 - 1.0) * pk * 0.4 * (1.0 - ownHair);
roughnessFactor = clamp(roughnessFactor + (pr3.x - 0.5) * 0.12 * pk, 0.15, 1.0);
#endif
cN = normalize(vec3((nr.xy * 2.0 - 1.0) * (1.0 - seal * g3.r) * lidOpen + micro + clamp(wsl, -0.5, 0.5), 1.0));
cSSS = (0.5 + 0.5 * spread) * smoothstep(0.1, 0.4, mk.b) * (1.0 - hairM * 0.8); cThin = thin * (1.0 - scalp) * mix(1.0, 0.6, deep) * mix(0.5, 1.0, smoothstep(0.05, 0.065, abs(vHead.x))); cSpec = mix(0.75, 0.7, deep) * (1.0 - 0.6 * hairM) * (1.0 - 0.5 * brow) * smoothstep(0.3, 0.8, mk.r) * (1.0 - inMouth);
#ifdef C_FACE
cSpec = mix(1.0, 0.8, deep) * (1.0 - 0.6 * hairM) * (1.0 - 0.6 * brow) * smoothstep(0.25, 0.7, mk.r) * (1.0 - cIn);
cSpec *= uFace.w * cav * cav * mix(1.2, 0.75, smoothstep(0.38, 0.62, mk.g)); cAO *= mix(1.0, cav, 0.5); cCav = cav;
cOil = smoothstep(0.52, 0.38, mk.g);
#endif
cCoat = uSkinP.z; cCoatR = 0.35;
cFuzz = ${T.skinFuzz.toFixed(3)} * (1.0 - hairM) * (1.0 - brow) * (1.0 - lipM) * (1.0 - 0.7 * sockZ) * (1.0 - 0.5 * noseZ) * smoothstep(0.5, 0.9, mk.r);
cSheen = avg * 0.06 * (1.0 - hairM) * (1.0 - inMouth); cSheenR = 0.5;
`,
  },
  body: {
    vpars: `attribute vec2 aAO; varying vec2 vAO;`, vmain: `vAO = aAO;`,
    fpars: `varying vec2 vAO; uniform sampler2D tBody, tBodyN; uniform highp sampler2DArray tPore; uniform vec3 uTint; uniform vec4 uSkinP; uniform vec4 uBodyP;`,
    surf: `
vec3 bm = texture2D(tBody, vCUv).rgb; // r: shade, g: redness, b: nails
vec4 pr = texture(tPore, vec3(vCUv * 70.0, 0.0)), pr2 = texture(tPore, vec3(vCUv * 20.0, 0.0));
vec3 alb = uTint * (bm.r * 1.25) * (0.97 + 0.06 * pr2.b);
alb *= mix(vec3(1.0), vec3(1.06, 0.86, 0.84), bm.g);
alb = mix(alb, alb * vec3(1.12, 1.05, 1.08) + 0.03, bm.b);
if (uSkinP.w > 0.0) { float gr = cTex(vRest, vRestN, 5.0).r; alb *= mix(vec3(1.0), vec3(0.55, 0.5, 0.45), smoothstep(0.4, 0.8, gr) * uSkinP.w); }
diffuseColor.rgb = alb;
cAO = vAO.x;
float deep = 1.0 - smoothstep(0.08, 0.25, cLum(uTint));
roughnessFactor = clamp(0.56 + uSkinP.x - bm.b * 0.2 + (pr2.b - 0.5) * 0.06, 0.15, 1.0);
vec3 nm = texture2D(tBodyN, vCUv).xyz * 2.0 - 1.0;
cN = normalize(vec3(nm.xy * uBodyP.x + (pr.xy * 2.0 - 1.0) * uSkinP.y * 0.5, 1.0));
cSSS = 0.5 + 0.4 * vAO.y; cThin = vAO.y * mix(1.0, 0.6, deep); cSpec = mix(0.75, 0.6, deep); cCoat = uSkinP.z; cCoatR = 0.35;
cFuzz = ${(T.skinFuzz * 0.7).toFixed(3)} * (1.0 - bm.b);
cSheen = uTint * 0.12; cSheenR = 0.5;
`,
  },
  wear: { vpars: WEAR_VPARS, vmain: WEAR_VMAIN, fpars: WEAR_PARS, surf: WEAR_SURF },
  hair: {
    vpars: `attribute vec4 aHair; attribute vec3 aTan; varying vec4 vHair; varying vec3 vTan;`,
    vmain: `vHair = aHair;`,
    vpost: `vTan = cSafe((modelViewMatrix * vec4(
#ifdef USE_SKINNING
mat3(skinMatrix) * aTan
#else
aTan
#endif
, 0.0)).xyz, vec3(0.0, 1.0, 0.0));`,
    fpars: `varying vec4 vHair; varying vec3 vTan; uniform sampler2D tHair; uniform vec3 uHairC; uniform vec3 uHairC2; uniform vec4 uHairP;`,
    surf: `
vec4 ht = texture2D(tHair, vCUv);
float a = ht.a * vHair.w;
// keep coverage in the distance where mips thin the strands out
vec2 tsz = vec2(textureSize(tHair, 0)); vec2 ddx = dFdx(vCUv * tsz), ddy = dFdy(vCUv * tsz);
float mip = max(0.0, 0.5 * log2(max(max(dot(ddx, ddx), dot(ddy, ddy)), 1e-8)));
bool softH = uHairP.w > 0.6;
#ifdef C_GROOM
// groomed hair: a baked shell above a strip of strand cards
bool card = vCUv.y < 0.2;
if (card) a = min(1.0, a * (1.0 + mip * 0.12));
#ifndef C_BEARD
else if (softH) {
  // the outline of the shell thins out at grazing angles
  float nv = abs(dot(cSafe(vNormal, vec3(0.0, 0.0, 1.0)), normalize(vViewPosition)));
  a *= mix(0.25, 1.0, smoothstep(0.0, 0.32, nv + (ht.r - 0.5) * 0.25));
}
#endif
#else
a = min(1.0, a * (1.0 + mip * 0.12));
#endif
#ifdef C_HAIRPASS2
  if (a >= uHairP.w || a < 0.02) discard;
#ifdef C_BEARD
  diffuseColor.a = pow(clamp(a / 0.8, 0.0, 1.0), 1.15); // a cut-off above 1 blends the whole beard in this one pass
#else
  diffuseColor.a = pow(clamp(a / uHairP.w, 0.0, 1.0), 1.15);
#endif
#else
  // dithered cut-off turns a soft coverage ramp into fine strands
  float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (a < uHairP.w + (dith - 0.5) * (softH ? 0.0 : 0.36)) discard;
#endif
float along = vHair.x;
float hi = ht.r;
vec3 hc = mix(uHairC, uHairC2, vHair.z * uHairP.z);
// even black hair returns some light, which lets its shape read
hc += vec3(0.010, 0.0085, 0.0075);
hc *= (0.35 + 1.3 * hi) * mix(0.5, 1.25, along) * (0.9 + 0.2 * vHair.y);
diffuseColor.rgb = hc;
cAO = mix(0.4, 1.0, along) * (0.65 + 0.5 * hi);
roughnessFactor = uHairP.x;
cSpecMax = 0.35;
cAniso = uHairP.y * (0.6 + 0.8 * hi) * smoothstep(0.2, 0.9, a); cTan = cSafe(vTan, vec3(0.0, 1.0, 0.0)); cShift = (hi - 0.5) * 0.3 + (vHair.y - 0.5) * 0.03;
cSpec = 0.0;
// relief from the strand intensity
vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 n0 = cSafe(vNormal, vec3(0.0, 0.0, 1.0));
vec3 r1 = cross(sy, n0), r2 = cross(n0, sx); float det = dot(sx, r1);
vec3 grad = sign(det) * (dFdx(hi) * r1 + dFdy(hi) * r2);
cBump = grad / max(abs(det), 1e-10) * 0.00015;
`,
  },
};

KINDS.eye = { vpars: EYE_VPARS, vmain: EYE_VMAIN, vpost: EYE_VPOST, fpars: EYE_PARS, surf: EYE_SURF };

KINDS.mouth = {
  fpars: `uniform sampler2D tMouth;`,
  surf: `vec3 mc = texture2D(tMouth, vCUv).rgb; float enamel = smoothstep(0.45, 0.7, mc.g / max(mc.r, 1e-3));
diffuseColor.rgb = mc * vec3(0.80, 0.76, 0.74); roughnessFactor = mix(0.4, 0.28, enamel); cAO = 0.85; cSpec = mix(0.25, 0.6, enamel) * step(0.25, vCUv.y); cSSS = 1.0 - 0.6 * enamel; cShapeK = 0.0; cIn = 1.0;`,
};
KINDS.lash = {
  vpars: `attribute float aKind; varying float vKind;`, vmain: `vKind = aKind;`,
  fpars: `varying float vKind; uniform sampler2D tLash; uniform vec3 uLashC; uniform float uLashA; uniform float uLashS;`,
  surf: `
float a = texture2D(tLash, vCUv).r * uLashA * (vKind > 0.5 ? 0.45 * (1.0 - uLashS) : 1.0 - 0.15 * uLashS);
diffuseColor = vec4(uLashC, clamp(a, 0.0, 1.0)); roughnessFactor = 0.9; cSpec = 0.0; if (diffuseColor.a < 0.03) discard;
cAO = 0.4;`,
};
KINDS.lens = { fpars: LENS_PARS, surf: LENS_SURF };
KINDS.plain = { vpars: PROP_VPARS, vmain: `vCol = aCol; vMat = aMat;`, fpars: PROP_PARS, surf: PROP_SURF };

// Custom diffuse and specular for skin and hair. Used by RE_Direct and by the renderer's clustered lights.
const DIRECT = /* glsl */`
#if defined(C_SKIN)
// Diffuse response of skin, after pre-integrated scattering: each channel is a Lambert term blurred by how far
// that colour travels under the skin. k scales the spread (curvature and thinness).
vec3 cScatter(vec3 nl, float k){
  vec3 s = vec3(0.34, 0.14, 0.08) * k;
  // soft maximum of a Gaussian-blurred clamped cosine
  vec3 x = nl / s;
  vec3 g = s * (0.4 * exp(-0.5 * x * x) + x * (1.0 / (1.0 + exp(-1.7 * x))));
  return clamp(g / (1.0 + 0.12 * s), 0.0, 1.0);
}
float cGGX(float nh, float nv, float nl, float a){
  float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0;
  float vis = 0.5 / max(nl * (nv * (1.0 - a) + a) + nv * (nl * (1.0 - a) + a), 1e-4);
  return a2 / (3.14159 * d * d) * vis;
}
// Two lobes of skin: a broad one from the surface and a tighter one from its film of oil.
float cSkinSpec(vec3 L, vec3 V, vec3 N, float rough){
  vec3 H = cSafe(L + V, N);
  float nh = saturate(dot(N, H)), nv = max(dot(N, V), 0.02), nl = saturate(dot(N, L)), vh = saturate(dot(V, H));
  float r1 = min(rough * 1.08, 1.0), r2 = max(rough * 0.62, 0.2);
  float F = 0.028 + 0.972 * pow(1.0 - vh, 5.0);
  return F * mix(cGGX(nh, nv, nl, r1 * r1), cGGX(nh, nv, nl, r2 * r2), 0.15 + 0.15 * cOil) * nl;
}
// Fine hair over the skin catches light at grazing angles.
float cFuzzL(vec3 L, vec3 V, vec3 N){
  float nv = saturate(dot(N, V)), nl = dot(N, L);
  float e = 1.0 - nv; e *= e;
  return e * e * 2.0 * saturate(nl * 0.8 + 0.25) + e * 0.25 * saturate(nl);
}
#endif
void cDirect(vec3 L, vec3 Lc, vec3 N, vec3 V, PhysicalMaterial material, inout ReflectedLight reflectedLight, float specK){
  float nl = dot(N, L);
#if defined(C_SKIN) || defined(C_EYE)
  Lc *= cLampK(Lc);
#endif
#if defined(C_SKIN)
  float ng = dot(cNg, L);
  float k = (0.6 + 0.9 * cSSS) * ${T.skinScatter.toFixed(2)};
  // red light loses the fine relief, blue keeps it
  vec3 nn = vec3(mix(nl, ng, 0.75), mix(nl, ng, 0.3), mix(nl, ng, 0.08));
  vec3 sc = cScatter(nn, k) + cBleed(ng, ${T.skinBleed.toFixed(3)} * cSSS);
  reflectedLight.directDiffuse += Lc * mix(vec3(saturate(nl)), sc, step(0.01, cSSS)) * BRDF_Lambert(material.diffuseColor);
  #ifndef C_PROBE
  if (cThin > 0.01) cThru += Lc * 0.3183 * cThrough(L, V, cNg, cThin);
  #endif
  float sv = cSpec * specK;
  if (sv > 0.0 && nl > 0.0) reflectedLight.directSpecular += cLimit(Lc * sv * cSkinSpec(L, V, N, material.roughness) * ${T.skinSpec.toFixed(2)}, cSpecMax);
  if (cFuzz > 0.0) reflectedLight.directDiffuse += Lc * cFuzzL(L, V, cNg) * cFuzz * 0.3183 * cCav;
#elif defined(C_EYE)
${EYE_DIRECT}
#elif defined(C_LENS)
${LENS_DIRECT}
#elif defined(C_HAIR)
  vec3 T = cSafe(cTan - N * dot(cTan, N) * 0.5, vec3(0.0, 1.0, 0.0));
  vec3 H = cSafe(L + V, N);
  float wrapd = saturate(nl * 0.6 + 0.4);
  reflectedLight.directDiffuse += Lc * wrapd * wrapd * BRDF_Lambert(material.diffuseColor) * 1.3;
  vec3 T1 = cSafe(T + N * (cShift - 0.08), T), T2 = cSafe(T + N * (cShift + 0.12), T);
  float d1 = dot(T1, H), d2 = dot(T2, H);
  float s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), mix(140.0, 30.0, material.roughness));
  float s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), mix(60.0, 12.0, material.roughness));
  float vis = smoothstep(-0.2, 0.4, nl) * cAO;
  reflectedLight.directSpecular += cLimit(Lc * vis * cAniso * specK * (s1 * 0.035 + s2 * 0.3 * (material.diffuseColor + 0.015)), cSpecMax);
#endif
}
`;

// Scenes may relight characters after the lighting above (acts/finale/view/portrait.js does). Light added to the eyes
// there is treated like the rest: dimmer than on the skin around them, and glinting only where the lids leave them open.
const EYE_LATE = /* glsl */`
#if defined(C_EYE)
#ifdef C_FINKEY
if (finP0.w > 0.001) {
  // The finale's portrait key is known, so the eye answers it as it answers any lamp: softly wrapped, with fill.
  mat3 fV = mat3(viewMatrix);
  vec3 w = cameraPosition + transpose(fV) * geometryPosition;
  float k = finP0.w * (1.0 - smoothstep(1.6, 2.6, distance(w, finP0.xyz)));
  if (k > 0.0) {
    vec3 L = cSafe(fV * (finP1.xyz - w), vec3(0.0, 0.0, 1.0));
    vec3 key = mix(vec3(cLum(finP2.rgb)), finP2.rgb, 0.75) * k * ${T.eyeLate.toFixed(2)};
    float keep = mix(1.0, finP2.w, k);
    float wrapd = saturate(dot(cNg, L) * 0.5 + 0.5);
    vec3 irr = key * (0.17 + 0.42 * wrapd);
    vec2 lq = vec2(dot(L, cEyeRt), dot(L, cEyeUp));
    float side = length(lq);
    float cr = saturate(dot(cIrisQ, -lq / max(side, 1e-3)) * 1.3) * saturate(side * 2.0);
    vec3 tint = mix(vec3(1.0), uEyeG.rgb, uSkinG.z);
    totalDiffuse = (cOwnD + cOwnI) * keep + (irr + key * cr * cr * cIris * ${T.eyeCaustic.toFixed(2)} * 1.5) * cAlb * tint;
    float lvl = cHere * keep + cLum(key) * 0.5;
    totalSpecular = cOwnS * clamp(lvl / max(cHere, 1e-5), 0.5, 6.0);
  }
}
#else
if (totalDiffuse != cOwnD + cOwnI || totalSpecular != cOwnS) {
  // what is left of our own light, judged from the indirect part, which relighting only scales
  float own = cLum(cOwnI), keep = own > 1e-7 ? clamp(cLum(reflectedLight.indirectDiffuse) / own, 0.0, 1.0) : 1.0;
  vec3 kept = min(totalDiffuse, (cOwnD + cOwnI) * keep), add = totalDiffuse - kept;
  // a side key reaches the eye weakly; part of our own even light stays on as fill
  add = mix(vec3(cLum(add)), add, 0.75) * ${T.eyeLate.toFixed(2)};
  totalDiffuse = kept + add + (cOwnD + cOwnI) * (1.0 - keep) * 0.5;
  vec3 mine = min(totalSpecular, cOwnS), glint = totalSpecular - mine;
  // our own catchlight follows the level of the light that replaced ours
  float was = cLum(cOwnD + cOwnI), now = cLum(totalDiffuse);
  float relit = was > 1e-7 ? clamp(now / was, 0.8, 3.0) : 1.0;
  totalSpecular = cOwnS * relit + cLimit(glint, 0.5) * smoothstep(0.2, 0.7, cOcc) * (0.3 + 0.7 * cEyeOpen);
}
#endif
#elif defined(C_HEAD)
if (totalDiffuse != cOwnD + cOwnI || totalSpecular != cOwnS) {
  // light added later meets the same pores and folds, and skin keeps some of its own response beneath it
  float own = cLum(cOwnI), keep = own > 1e-7 ? clamp(cLum(reflectedLight.indirectDiffuse) / own, 0.0, 1.0) : 1.0;
  vec3 kept = min(totalDiffuse, (cOwnD + cOwnI) * keep), add = totalDiffuse - kept;
  totalDiffuse = kept + (cOwnD + cOwnI) * (1.0 - keep) * 0.12 * (1.0 - cMetal) + add * mix(vec3(1.0), mix(vec3(0.8, 0.7, 0.68), vec3(1.0), cCav), 0.8);
  vec3 mine = min(totalSpecular, cOwnS), addS = totalSpecular - mine;
  totalSpecular = mine * mix(1.0, keep, 0.5) + cLimit(addS, 0.6) * mix(clamp(cSpec * 1.4, 0.0, 1.6), 1.0, cMetal);
}
#elif defined(C_MOUTH)
if (totalDiffuse != cOwnD + cOwnI || totalSpecular != cOwnS) {
  // light added later is held back by the lips as well, and part of what it replaced stays on as bounce
  float own = cLum(cOwnI), keep = own > 1e-7 ? clamp(cLum(reflectedLight.indirectDiffuse) / own, 0.0, 1.0) : 1.0;
  vec3 kept = min(totalDiffuse, (cOwnD + cOwnI) * keep), add = totalDiffuse - kept;
  totalDiffuse = kept + (cOwnD + cOwnI) * (1.0 - keep) * 0.35 + add * ${T.mouthLight.toFixed(2)};
  vec3 mine = min(totalSpecular, cOwnS);
  totalSpecular = mine + cLimit(totalSpecular - mine, 0.1) * 0.3;
}
#endif`;

// Highlights from very bright practical lights are rolled off so glossy cloth and wet skin keep their shape.
// Limits are in exposed units (1.0 is a bright white in the final picture).
const LIMIT = /* glsl */`
vec3 cLimit(vec3 s, float k){ k *= vExp.z / vExp.x; float l = max(max(s.r, s.g), s.b); return l > 1e-6 ? s * (k * (1.0 - exp(-l / k)) / l) : s; }
// Gain that eases irradiance above a knee toward a ceiling, leaving ordinary lighting untouched.
float cShoulder(float e, float knee, float top){ if (e <= knee) return 1.0; float r = top - knee; return (knee + r * (1.0 - exp(-(e - knee) / r))) / e; }
`;
const CUSTOM = '#if defined(C_SKIN) || defined(C_EYE) || defined(C_HAIR) || defined(C_LENS)';
let patched = null;
function lightChunks() {
  const C = THREE.ShaderChunk;
  if (patched && patched.src === C.lights_fragment_begin && patched.src2 === C.lights_physical_pars_fragment) return patched;
  let pars = C.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
    `${CUSTOM}\ncDirect(directLight.direction, directLight.color, geometryNormal, geometryViewDir, material, reflectedLight, 1.0);\n#else\nreflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n#endif`);
  pars = pars.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', 'reflectedLight.directSpecular += cLimit(irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ), cSpecMax);')
    .replace('clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );', 'clearcoatSpecularDirect += cLimit(ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material ), cSpecMax);');
  pars = pars.replace('void RE_Direct_Physical(', DIRECT + 'void RE_Direct_Physical(');
  // Older renderers light clustered sources inline; send those through the same model.
  // Newer ones call RE_Direct for any material that replaces lights_physical_pars_fragment.
  const begin = C.lights_fragment_begin.replace('reflectedLight.directDiffuse += directLight.color * dif * BRDF_Lambert(material.diffuseColor);',
    `${CUSTOM}\ncDirect(Lv, directLight.color, geometryNormal, geometryViewDir, material, reflectedLight, Dd.z);\n#else\nreflectedLight.directDiffuse += directLight.color * dif * BRDF_Lambert(material.diffuseColor);\n#endif`);
  const begin2 = begin.replace('reflectedLight.directSpecular += min(sp * nl, vec3(40.0)) * directLight.color * Dd.z;', 'reflectedLight.directSpecular += cLimit(min(sp * nl, vec3(40.0)) * directLight.color * Dd.z, cSpecMax);')
    .replace('clearcoatSpecularDirect += directLight.color * saturate(dot(geometryClearcoatNormal, Lv)) * BRDF_GGX_Clearcoat(specL, geometryViewDir, geometryClearcoatNormal, material);', 'clearcoatSpecularDirect += cLimit(directLight.color * saturate(dot(geometryClearcoatNormal, Lv)) * BRDF_GGX_Clearcoat(specL, geometryViewDir, geometryClearcoatNormal, material), cSpecMax);');
  // Lamps that sets dim the highlights of, or widen, still leave skin its own sheen.
  const begin3 = begin2.replace('vec3 sp = reflectedLight.directSpecular * Dd.z;', `#ifdef C_SKIN
      vec3 sp = reflectedLight.directSpecular * (Dd.z > 0.0 ? mix(Dd.z, max(Dd.z, 1.0), ${T.skinLampSpec.toFixed(2)}) : 0.0);
      #else
      vec3 sp = reflectedLight.directSpecular * Dd.z;
      #endif`).replace('wide = min(Dd.y, 0.5) * 0.5 * inv;', `wide = min(Dd.y, 0.5) * 0.5 * inv;
      #ifdef C_SKIN
      wide *= 0.4;
      #endif`);
  return (patched = { src: C.lights_fragment_begin, src2: C.lights_physical_pars_fragment, pars, begin: begin3, own: C.lights_fragment_begin.includes('MX_OWNBRDF'), skin: skinHook() });
}

// Whether a wrapper laid over this material's hook will splice in the finale's portrait key.
let probing = false;
function hasFinKey(m, own) {
  const sym = Object.getOwnPropertySymbols(m).find(s => m[s]?.fn && m[s].fn === m.onBeforeCompile);
  const outer = sym ? m[sym].inner : m.onBeforeCompile;
  if (typeof outer !== 'function' || outer === own) return false;
  const sh = { uniforms: {}, defines: {}, vertexShader: '#include <common>\nvoid main(){}',
    fragmentShader: '#include <common>\nvoid main(){\n#include <emissivemap_fragment>\nvec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;\n}' };
  probing = true;
  try { outer.call(m, sh, null); } catch { return false; } finally { probing = false; }
  return /uniform vec4 finP0, finP1, finP2\b/.test(sh.fragmentShader) && ['finP0', 'finP1', 'finP2'].every(n => sh.uniforms[n]?.value?.isVector4);
}

function inject(src, key, code, after = true) {
  if (!src.includes(key)) { console.warn('cast shader: missing', key); return src; }
  return src.replace(key, after ? key + '\n' + code : code + '\n' + key);
}

export function makeFx(height, seed, noise) {
  return {
    uFx: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
    uFxT: { value: new THREE.Vector4(0, height, (seed % 97) * 0.37, 1) },
    uGlow: { value: new THREE.Color(0.35, 1.0, 0.6) },
    uNoise: { value: noise },
  };
}

/** Builds a patched standard material. o: {fx, uniforms, defines, params, physical, finish} */
export function castMaterial(kind, o = {}) {
  const K = KINDS[kind];
  const phys = o.physical !== false;
  const params = { roughness: 0.5, metalness: 0, ...(o.params || {}) };
  const m = phys ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color(1, 1, 1) }) : new THREE.MeshStandardMaterial(params);
  const U = { ...EXPOSURE, ...(o.fx || {}), ...(o.uniforms || {}) };
  m.userData.u = U; m.userData.kind = kind;
  // characters carry their own surface finish
  m.userData.finish = false;
  const defs = { ...(o.defines || {}) };
  if (kind === 'skin' || kind === 'body' || kind === 'mouth') defs.C_SKIN = 1;
  if (kind === 'skin') defs.C_HEAD = 1;
  if (kind === 'body') defs.C_BODY = 1;
  if (kind === 'mouth') defs.C_MOUTH = 1;
  // skin and eyes meter their own light
  if (defs.C_SKIN || kind === 'eye') m.userData.charLimits = false;
  if (kind === 'eye') defs.C_EYE = 1;
  if (kind === 'lash') defs.C_LASH = 1;
  if (kind === 'hair') defs.C_HAIR = 1;
  if (kind === 'lens') defs.C_LENS = 1;
  if (kind === 'wear') defs.C_WEAR = 1;
  if (kind === 'wear' || kind === 'plain') defs.C_FIN = U.tMarks ? o.finish || 0 : 0;
  m.defines = { ...(m.defines || {}), ...defs };
  const key = 'cast:' + kind + ':' + Object.keys(defs).sort().map(k => (k === 'C_FIN' ? k + defs[k] : k)).join(',');
  m.customProgramCacheKey = () => key + (m.defines.C_FX ? ':fx' : '');
  m.onBeforeCompile = function compile(sh) {
    if (probing) return;
    Object.assign(sh.uniforms, U);
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = inject(v, '#include <common>', COMMON + NOISE + CHROME + (K.vpars || ''));
    v = inject(v, '#include <begin_vertex>', `vRestP = vec4(position, uv.x); vRestQ = vec4(normal, uv.y);\n${K.vmain || ''}\n${VERT_FX}`);
    if (K.vpost) v = inject(v, '#include <project_vertex>', K.vpost);
    f = inject(f, '#include <common>', COMMON + NOISE + CHROME + FALLBACK_ENV + FRAG_HEAD + LIMIT + (K.fpars || '') + (defs.C_HEAD ? FACE_BLOOD : '') + `
mat3 cTBN(vec3 p, vec3 N, vec2 uv){ vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0); vec3 T = a * s0.x + b * s1.x; vec3 B = a * s0.y + b * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det); return mat3(T * sc, B * sc, N); }`);
    const LC = lightChunks();
    // Cloth keeps the renderer's own path for sized lamps; skin, eyes and hair bring their BRDF.
    if (!LC.own || defs.C_SKIN || defs.C_EYE || defs.C_HAIR || defs.C_LENS) f = f.replace('#include <lights_physical_pars_fragment>', () => LC.pars).replace('#include <lights_fragment_begin>', () => LC.begin);
    if (LC.skin && (defs.C_SKIN || defs.C_EYE || defs.C_HAIR || defs.C_LENS) && U.uAnchor) {
      v = inject(v, '#include <clipping_planes_pars_vertex>', LC.skin.vpars);
      v = inject(v, '#include <project_vertex>', LC.skin.vmain);
      if (!defs.C_HAIR) f = f.replace('#include <lights_fragment_maps>', () => LC.skin.maps);
      f = '#if defined(MX) && !defined(MX_LITE)\n#define C_PROBE\n#endif\n' + f;
    }
    f = f.replace('#include <map_fragment>', '');
    f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n{\n${K.surf}\n}\n${FX_SURFACE}`);
    f = f.replace('#include <normal_fragment_maps>', `{
#ifdef C_HAIR
  normal = cSafe(vNormal, vec3(0.0, 0.0, 1.0));
  nonPerturbedNormal = normal; cNg = normal;
  normal = cSafe(normal - cBump / max(1.0, length(cBump) * 2.0), cNg);
#else
  cNg = normal; mat3 tb = cTBN(-vViewPosition, normal, vCUv);
  normal = cSafe(tb * cN, cNg);
  normal = cSafe(normal - cBump / max(1.0, length(cBump) * 2.0), normal);
  #ifdef C_EYE
  normal = cEyeN;
  #endif
#endif
}`);
    // a degenerate vertex normal must never reach normalize()
    v = inject(v, '#include <beginnormal_vertex>', 'objectNormal = cSafe(objectNormal, vec3(0.0, 1.0, 0.0));');
    f = f.replace('#include <clearcoat_normal_fragment_maps>', `#ifdef USE_CLEARCOAT\n clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, 0.4));\n#endif`);
    f = inject(f, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += cEmit;');
    f = inject(f, '#include <lights_physical_fragment>', SKIN_PRE + `
material.specularColor *= cSpec; material.specularF90 *= cSpec;
#if defined(C_SKIN)
material.specularColor *= 0.75; // skin reflects 2.8%
cFuzz *= (1.0 - cMetal) * (1.0 - cIn);
cSpecMax = ${T.skinSpecMax.toFixed(2)};
#endif
cSpecMax = mix(cSpecMax, ${T.metalSpecMax.toFixed(2)}, metalnessFactor);
#if defined(C_EYE)
cSpecMax = 2.5; material.roughness = 0.08;
#elif defined(C_LENS)
cSpecMax = 2.0;
#endif
${CUSTOM}
#endif
#ifdef USE_CLEARCOAT
material.clearcoat = saturate(cCoat); material.clearcoatRoughness = min(max(cCoatR, 0.0525) + geometryRoughness, 1.0);
#endif
#ifdef USE_SHEEN
material.sheenColor = cSheen; material.sheenRoughness = cSheenR;
#endif`);
    f = inject(f, '#include <lights_fragment_end>', `
#if !defined(USE_ENVMAP)
if (cRefl > 0.0) {
  vec3 rv = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
  float nv = saturate(dot(normal, geometryViewDir));
  vec3 F = material.specularColor + (1.0 - material.specularColor) * pow(1.0 - nv, 5.0);
  reflectedLight.indirectSpecular += cEnv(rv, material.roughness) * F * cRefl * (0.4 + 0.6 * cAO) + cEnv(rv, 0.05) * cCoat * (0.04 + 0.5 * pow(1.0 - nv, 5.0)) * cRefl;
}
#endif
#if defined(C_SKIN) || defined(C_EYE)
${SKIN_LIGHT}
#elif defined(C_LENS)
${LENS_LIGHT}
#elif defined(C_LASH)
// lashes are dark strands: no fill or rim from the renderer
reflectedLight.indirectDiffuse *= 0.3; reflectedLight.directDiffuse *= 0.3; reflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0);
#else
reflectedLight.indirectDiffuse *= cAO;
reflectedLight.directDiffuse *= mix(1.0, cAO, 0.35);
#ifdef C_PROBE
reflectedLight.indirectDiffuse *= vLGain.rgb; reflectedLight.directDiffuse *= vLGain.rgb;
cGain = cLum(vLGain.rgb); reflectedLight.directSpecular *= cGain; reflectedLight.indirectSpecular *= cGain;
#endif
#endif
reflectedLight.directSpecular *= mix(1.0, cAO, 0.6);
reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), cAO, material.roughness);
{
  // A character standing in a hot practical light keeps its modelling instead of clipping.
  vec3 dd = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float alb = max(max(material.diffuseColor.r, max(material.diffuseColor.g, material.diffuseColor.b)), 0.25);
  float irr = max(dd.r, max(dd.g, dd.b)) / alb * vExp.x;
  float gain = mix(1.0, cShoulder(irr, ${T.lightKnee.toFixed(2)}, ${T.lightCeiling.toFixed(2)}), vExp.y);
  reflectedLight.directDiffuse *= gain; reflectedLight.indirectDiffuse *= gain;
#if defined(C_WEAR)
  if (uSkinG.z > 0.0) {
    float ref = dot(dd * gain, vec3(0.2126, 0.7152, 0.0722)) * vExp.x;
    float cg = mix(1.0, pow(max(ref / (uSkinG.x * 1.55), 1.0), -${T.clothCompress.toFixed(2)}), uSkinG.z);
    reflectedLight.directDiffuse *= cg; reflectedLight.indirectDiffuse *= cg;
  }
#endif
  // all specular lobes share one budget
  vec3 sp = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= cAO * cGain; clearcoatSpecularDirect *= mix(1.0, cAO, 0.6) * material.clearcoat * cGain;
  sp += clearcoatSpecularDirect + clearcoatSpecularIndirect;
  #endif
  float l0 = max(max(sp.r, sp.g), sp.b); vec3 sl = cLimit(sp, cSpecMax * 1.8);
  float sg = l0 > 1e-6 ? max(max(sl.r, sl.g), sl.b) / l0 : 1.0;
  reflectedLight.directSpecular *= sg; reflectedLight.indirectSpecular *= sg;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularDirect *= sg / max(material.clearcoat, 1e-3); clearcoatSpecularIndirect *= sg / max(material.clearcoat, 1e-3);
  #endif
  #ifdef USE_SHEEN
  sheenSpecularIndirect *= cAO * gain * cGain; sheenSpecularDirect = cLimit(sheenSpecularDirect * gain * cGain, 0.6);
  #endif
}
#if defined(C_EYE)
${EYE_WET}
vec3 cOwnI = reflectedLight.indirectDiffuse, cOwnD = reflectedLight.directDiffuse, cOwnS = reflectedLight.directSpecular;
#elif defined(C_MOUTH) || defined(C_HEAD)
vec3 cOwnI = reflectedLight.indirectDiffuse, cOwnD = reflectedLight.directDiffuse, cOwnS = reflectedLight.directSpecular;
#endif`, false);
    f = inject(f, '#include <transmission_fragment>', EYE_LATE, false);
    if (defs.C_EYE && hasFinKey(this && this.isMaterial ? this : m, compile)) f = '#define C_FINKEY\n' + f;
    // lights_fragment_end consumes radiance, so AO must follow it
    f = f.replace('#include <lights_fragment_end>', '');
    f = f.replace('#if !defined(USE_ENVMAP)\nif (cRefl', '#ifdef C_EYE\ncEyeRad = radiance;\n#endif\n#include <lights_fragment_end>\n#if !defined(USE_ENVMAP)\nif (cRefl');
    f = inject(f, '#include <opaque_fragment>', FX_POST, false);
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  return m;
}

export function setFxEnabled(m, on, transparent) {
  const has = !!m.defines.C_FX;
  if (has !== on) { if (on) m.defines.C_FX = 1; else delete m.defines.C_FX; m.needsUpdate = true; }
  if (m.userData.baseT === undefined) m.userData.baseT = m.transparent;
  const t = m.userData.baseT || !!transparent;
  if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
}
