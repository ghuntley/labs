// Character materials: three.js PBR extended with skin scattering, hair anisotropy,
// per-vertex cloth response and the BODY_FX effects.
import * as THREE from '../vendor/three.module.min.js';
import { EXPOSURE, EXPOSURE_PARS } from './exposure.js';
import { TUNING as T } from './tuning.js';

export const FX_SLOTS = ['chrome', 'code', 'morph', 'glow', 'dissolve', 'wet', 'blood', 'sweat', 'mouthseal', 'flash', 'ghost', 'cracks', 'frost', 'coat', 'burn', 'x2'];

const COMMON = /* glsl */`
uniform vec4 uFx[4];
uniform vec4 uFxT; // time, height, seed, flash scale
uniform vec3 uGlow;
uniform sampler2D uNoise;
varying vec3 vRest;
varying vec2 vCUv;
varying vec3 vRestN;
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
${EXPOSURE_PARS}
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
      // trickle from the nose and the corner of the mouth, cut on the brow
      vec3 hq = vHead;
      float tr = (1.0 - smoothstep(0.002, 0.006, abs(hq.x - 0.006 - 0.002 * sin(hq.y * 300.0)))) * step(hq.y, 0.256) * smoothstep(0.256 - 0.07 * bl, 0.256 - 0.05 * bl, hq.y);
      tr = max(tr, (1.0 - smoothstep(0.002, 0.007, abs(hq.x - 0.022))) * step(hq.y, 0.232) * smoothstep(0.232 - 0.06 * bl, 0.232 - 0.04 * bl, hq.y));
      tr = max(tr, (1.0 - smoothstep(0.004, 0.016, length((hq.xy - vec2(-0.035, 0.325)) * vec2(0.7, 1.2)) + (nf.r - 0.5) * 0.01)) * smoothstep(0.3, 0.7, bl));
      tr = max(tr, (1.0 - smoothstep(0.002, 0.006, abs(hq.x + 0.04))) * step(hq.y, 0.325) * smoothstep(0.325 - 0.08 * bl, 0.325 - 0.05 * bl, hq.y) * step(0.4, bl));
      spots = tr * step(0.08, hq.z) * 1.5;
      float m = smoothstep(0.2, 0.5, spots + (nf.g - 0.5) * 0.5);
      spots = m;
    #else
      float drip = cTex(vRest * vec3(5.0, 0.7, 5.0), vRestN, 2.0).r;
      spots = smoothstep(0.0, 0.15, spots + (nz.r - 0.5) * 0.9 + (drip - 0.5) * 0.6 - (1.0 - bl) * 0.9);
      spots = max(spots, smoothstep(0.80, 0.86, nf.b + nz.g * 0.2) * bl * 0.8);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.006, 0.004) * (0.6 + 0.6 * nf.r), spots * 0.95);
    roughnessFactor = mix(roughnessFactor, 0.3, spots); metalnessFactor *= 1.0 - spots;
    cSheen *= 1.0 - spots; cSSS *= 1.0 - spots;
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
    cRefl = max(cRefl, m);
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
    vpars: `attribute vec3 aHead; attribute float aScalp; varying vec3 vHead; varying float vScalp;`,
    vmain: `vHead = aHead; vScalp = aScalp;`,
    fpars: `varying vec3 vHead; varying float vScalp;
uniform sampler2D tAlb; uniform highp sampler2DArray tHead; uniform highp sampler2DArray tPore;
uniform vec3 uSkinAvg, uTint, uHairC, uBeardC, uBrowC, uLipC, uEyeC, uShadowC, uWr;
uniform vec4 uBrowSel, uBrowP; // brow row, brow lift, per-style scalp, blush
uniform vec4 uGroom;  // scalp, beard, goatee, moustache
uniform vec4 uGroom2; // receding, bald crown
uniform vec4 uMake;   // lip, eyeliner, age, flush
uniform vec4 uMake2;  // eyeshadow
uniform vec4 uSkinP;  // roughness bias, pore strength, oil, grime
`,
    surf: `
vec2 uv = vCUv;
vec3 alb = texture2D(tAlb, uv).rgb * uTint;
vec4 mk = texture(tHead, vec3(uv, 1.0)), nr = texture(tHead, vec3(uv, 2.0)), g1 = texture(tHead, vec3(uv, 3.0));
vec4 g3 = texture(tHead, vec3(uv, 4.0)), wr = texture(tHead, vec3(uv, 5.0));
vec4 pr = texture(tPore, vec3(uv * 26.0, 1.0)), pr2 = texture(tPore, vec3(uv * 9.0 + 0.37, 1.0));
float seal = FX(8);
float lipM = g3.r * (1.0 - seal);
alb = mix(alb, uTint * uSkinAvg, g3.r * seal);
alb *= 0.95 + 0.1 * pr2.b;
alb = mix(alb, alb * vec3(1.08, 0.86, 0.84), uMake.w * (1.0 - mk.b * 0.3));
alb = mix(alb, alb * vec3(1.05, 0.78, 0.80), uBrowP.w * nr.a);
alb = mix(alb, uLipC * (0.7 + 0.6 * pr2.b) * (1.0 - 0.4 * nr.b), lipM * uMake.x);
alb = mix(alb, uShadowC * (0.8 + 0.4 * pr2.b), g3.b * uMake2.x);
alb = mix(alb, uEyeC, g3.g * uMake.y);
// brows live in a frontal projection
vec2 bu = vec2((vHead.x + 0.07) / 0.14, (vHead.y - uBrowP.y - 0.300) / 0.035);
float brow = 0.0; float blod = clamp(log2(max(length(fwidth(vHead.xy)) * 7000.0, 1.0)), 0.0, 5.0);
if (bu.x > 0.0 && bu.x < 1.0 && bu.y > 0.0 && bu.y < 1.0 && vHead.z > 0.07) brow = dot(textureLod(tHead, vec3(bu.x, 1.0 - (uBrowP.x + 1.0 - bu.y) * 0.25, 6.0), blod), uBrowSel);
float scalpM = uBrowP.z > 0.5 ? smoothstep(0.0, 1.0, vScalp + (pr.a - 0.5) * 0.5 * vScalp * (1.0 - vScalp) * 2.0) : mix(mix(g1.r, g3.a, uGroom2.x), wr.a, uGroom2.y);
float scalp = clamp(scalpM * uGroom.x, 0.0, 1.0);
float beard = clamp(max(max(g1.g * uGroom.y, g1.b * uGroom.z), g1.a * uGroom.w), 0.0, 1.0);
beard = clamp(beard * (0.8 + 0.6 * pr.a * (1.0 - beard)), 0.0, 1.0);
alb = mix(alb, mix(alb * 0.5, uHairC, uBrowP.z > 0.5 ? 0.92 : 0.8), scalp);
alb = mix(alb, mix(alb * vec3(0.55, 0.56, 0.6), uBeardC, 0.7), beard);
alb = mix(alb, uBrowC, clamp(brow, 0.0, 1.0));
float hairM = max(scalp, beard);
float wrk = clamp(dot(wr.rgb, uWr * vec3(0.6, 0.5, 0.6) + uMake.z * vec3(0.5, 0.6, 0.7)), 0.0, 1.0);
alb *= 1.0 - 0.2 * wrk;
if (uSkinP.w > 0.0) { float gr = cTex(vRest, vRestN, 6.0).r; alb *= mix(vec3(1.0), vec3(0.55, 0.5, 0.45), smoothstep(0.4, 0.8, gr) * uSkinP.w); }
diffuseColor.rgb = alb;
cAO = mk.r * (1.0 - 0.3 * scalp * uBrowP.z);
// inside the mouth: warm flesh that darkens with depth
float inMouth = (1.0 - smoothstep(0.1, 0.35, mk.b)) * (1.0 - smoothstep(0.04, 0.05, abs(vHead.x))) * (1.0 - smoothstep(0.025, 0.035, abs(vHead.y - 0.235)));
if (inMouth > 0.0) {
  float deep = smoothstep(0.075, 0.125, vHead.z + abs(vHead.x) * 0.6);
  vec3 flesh = mix(vec3(0.05, 0.014, 0.012), mix(uTint * uSkinAvg * vec3(0.75, 0.42, 0.4), vec3(0.2, 0.06, 0.05), 0.5), deep);
  diffuseColor.rgb = mix(diffuseColor.rgb, flesh, inMouth);
  cAO = mix(cAO, 0.35 + 0.3 * deep, inMouth);
}
float nearEye = 1.0 - smoothstep(0.012, 0.02, abs(vHead.y - 0.302));
roughnessFactor = clamp(mix(max(mk.g, 0.5), mk.g, max(nearEye, lipM)) + uSkinP.x + (pr2.b - 0.5) * 0.08 + hairM * 0.3 + brow * 0.3 - lipM * uMake.x * 0.15, 0.15, 1.0);
float pk = uSkinP.y * mk.a;
cN = normalize(vec3((nr.xy * 2.0 - 1.0) * (1.0 - seal * g3.r) + (pr.xy * 2.0 - 1.0) * pk + vec2(dFdx(wrk), dFdy(wrk)) * 2.5, 1.0));
cSSS = mk.b * (1.0 - hairM * 0.8); cSpec = 0.7 * (1.0 - 0.6 * hairM) * smoothstep(0.3, 0.8, mk.r);
cCoat = uSkinP.z; cCoatR = 0.35;
cSheen = vec3(0.04, 0.036, 0.033) * (1.0 - hairM); cSheenR = 0.5;
`,
  },
  body: {
    vpars: `attribute float aAO; varying float vAO;`, vmain: `vAO = aAO;`,
    fpars: `varying float vAO; uniform sampler2D tBody, tBodyN; uniform highp sampler2DArray tPore; uniform vec3 uTint; uniform vec4 uSkinP; uniform vec4 uBodyP;`,
    surf: `
vec3 bm = texture2D(tBody, vCUv).rgb; // r: shade, g: redness, b: nails
vec4 pr = texture(tPore, vec3(vCUv * 70.0, 1.0)), pr2 = texture(tPore, vec3(vCUv * 20.0, 1.0));
vec3 alb = uTint * (bm.r * 1.25) * (0.96 + 0.08 * pr2.b);
alb *= mix(vec3(1.0), vec3(1.06, 0.86, 0.84), bm.g);
alb = mix(alb, alb * vec3(1.12, 1.05, 1.08) + 0.03, bm.b);
if (uSkinP.w > 0.0) { float gr = cTex(vRest, vRestN, 5.0).r; alb *= mix(vec3(1.0), vec3(0.55, 0.5, 0.45), smoothstep(0.4, 0.8, gr) * uSkinP.w); }
diffuseColor.rgb = alb;
cAO = vAO;
roughnessFactor = clamp(0.56 + uSkinP.x - bm.b * 0.2 + (pr2.b - 0.5) * 0.06, 0.15, 1.0);
vec3 nm = texture2D(tBodyN, vCUv).xyz * 2.0 - 1.0;
cN = normalize(vec3(nm.xy * uBodyP.x + (pr.xy * 2.0 - 1.0) * uSkinP.y * 0.5, 1.0));
cSSS = 0.5; cSpec = 0.7; cCoat = uSkinP.z; cCoatR = 0.35;
cSheen = vec3(0.05, 0.045, 0.04); cSheenR = 0.5;
`,
  },
  wear: {
    vpars: `attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aTex; attribute vec4 aCol2;
varying vec4 vCol; varying vec4 vMat; varying vec4 vTex; varying vec4 vCol2;`,
    vmain: `vCol = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vMat = aMat; vTex = aTex; vCol2 = vec4(pow(aCol2.rgb, vec3(2.2)), aCol2.a);`,
    fpars: `varying vec4 vCol; varying vec4 vMat; varying vec4 vTex; varying vec4 vCol2;
uniform highp sampler2DArray tMaps; uniform highp sampler2DArray tDetail;`,
    surf: `
float ml = floor(vTex.x + 0.01), mq = floor((vTex.x - ml) * 8.0 + 0.5) - 1.0;
vec2 muv = mq < 0.0 ? vCUv : (clamp(vCUv, 0.004, 0.996) + vec2(mod(mq, 2.0), floor(mq / 2.0))) * 0.5;
vec4 mp = texture(tMaps, vec3(muv, ml));
float layer = floor(vTex.y + 0.5);
vec2 duv = vCUv * vTex.z;
vec4 dt = texture(tDetail, vec3(duv, layer));
// fade micro detail before it turns to sparkle
float foot = length(fwidth(duv));
float dfade = 1.0 - smoothstep(0.08, 0.5, foot);
float wearK = vTex.w;
float sel = mp.a;
vec3 base = mix(vCol.rgb, vCol2.rgb, sel);
float shade = mp.b * 1.6;
vec3 alb = base * shade * mix(1.0, 0.55 + 0.9 * dt.b, 0.4 + 0.6 * dfade);
float rough = vMat.x, metal = vMat.y, sheen = vMat.z, coat = vMat.w;
if (wearK > 0.01) {
  vec4 g = cTex(vRest, vRestN, 3.0); vec4 g2 = cTex(vRest, vRestN, 14.0);
  float dirt = smoothstep(0.45, 0.85, g.r * 0.7 + g2.g * 0.4 + (1.0 - vCol.a) * 0.5) * wearK;
  alb = mix(alb, alb * vec3(0.62, 0.56, 0.48), dirt);
  alb *= 1.0 + (g.g - 0.5) * 0.5 * wearK;
  alb = mix(alb, alb * 1.5 + 0.02, smoothstep(0.75, 1.0, mp.b) * wearK * 0.5);
}
diffuseColor.rgb = alb;
cAO = vCol.a * mix(0.55, 1.0, clamp(shade, 0.0, 1.0));
roughnessFactor = clamp(rough + (dt.a - 0.5) * 0.2 * dfade + (0.62 - mp.b) * 0.12, 0.12, 1.0);
roughnessFactor = mix(roughnessFactor, max(roughnessFactor, vCol2.a > 0.99 ? roughnessFactor : vCol2.a), sel);
metalnessFactor = metal * (1.0 - sel);
vec2 n1 = mp.rg * 2.0 - 1.0, n2 = dt.rg * 2.0 - 1.0;
cN = normalize(vec3(n1 + n2 * 0.7 * dfade * (1.0 - 0.5 * coat), 1.0));
cSheen = (base * 2.0 + 0.025) * sheen; cSheenR = 0.5;
cCoat = coat * (1.0 - sel * 0.8); cCoatR = 0.12 + dt.a * 0.1 + (1.0 - dfade) * 0.05;
cSpec = mix(0.8, 1.0, metal);
cSpecMax = mix(0.4, 0.9, smoothstep(0.1, 0.7, coat));
cRefl = max(coat, metal) * 0.8;
`,
  },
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
else if (softH) {
  // the outline of the shell thins out at grazing angles
  float nv = abs(dot(cSafe(vNormal, vec3(0.0, 0.0, 1.0)), normalize(vViewPosition)));
  a *= mix(0.25, 1.0, smoothstep(0.0, 0.32, nv + (ht.r - 0.5) * 0.25));
}
#else
a = min(1.0, a * (1.0 + mip * 0.12));
#endif
#ifdef C_HAIRPASS2
  if (a >= uHairP.w || a < 0.02) discard;
  diffuseColor.a = pow(clamp(a / uHairP.w, 0.0, 1.0), 1.15);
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

KINDS.eye = {
  vpars: `attribute vec3 aEye; attribute float aSide; varying vec3 vEye; varying vec3 vEyeV; varying vec3 vEyeH; uniform mat3 uEyeRotL; uniform mat3 uEyeRotR;`,
  vmain: `vEye = aEye;`,
  vpost: `{
  mat3 er = aSide > 0.0 ? uEyeRotL : uEyeRotR;
  mat3 sm = mat3(modelMatrix) * mat3(skinMatrix);
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vEyeV = normalize((cameraPosition - wp) * sm);
  vEyeH = er * aEye;
}`,
  fpars: `varying vec3 vEye; varying vec3 vEyeV; varying vec3 vEyeH; uniform sampler2D tEye; uniform vec3 uIris; uniform vec4 uEyeP;`,
  surf: `
vec3 e = normalize(vEye); vec3 v = normalize(vEyeV);
const float IR = 0.40; // iris radius / eyeball radius
float r0 = length(e.xy);
// refract into the cornea and hit the iris plane
vec3 rd = refract(-v, e, 1.0 / 1.336);
float zp = sqrt(1.0 - IR * IR) - 0.06;
float tt = (zp - e.z) / min(rd.z, -0.05);
vec2 ip = e.xy + rd.xy * clamp(tt, 0.0, 0.6);
float front = step(0.0, e.z);
float irisM = (1.0 - smoothstep(IR * 0.93, IR * 1.04, r0)) * front;
vec2 q = ip / IR; float r = length(q);
float pupil = uEyeP.x;
// remap so the pupil can dilate: texture pupil at 0.34 of iris radius
float rr = r < pupil ? r / pupil * 0.34 : 0.34 + (r - pupil) / (1.0 - pupil) * 0.66;
vec3 it = texture2D(tEye, 0.5 + q / max(r, 1e-4) * min(rr, 1.0) * 0.25).rgb;
vec3 iris = uIris * (0.25 + 1.9 * it.r) ;
iris = mix(iris, iris * vec3(1.3, 1.0, 0.7) + 0.02, it.g * 0.5);
iris *= smoothstep(pupil * 0.92, pupil * 1.08, r);
vec3 st = texture2D(tEye, 0.5 + e.xy * 0.5 * (front > 0.5 ? 1.0 : 1.0)).rgb;
float limb = smoothstep(IR, IR * 1.5, r0);
vec3 scl = vec3(0.62, 0.56, 0.52) * mix(vec3(0.75, 0.8, 0.9), vec3(1.0), limb);
scl = mix(scl, vec3(0.55, 0.25, 0.22), smoothstep(0.6, 1.0, r0) * 0.6 + st.b * 0.35);
vec3 col = mix(scl, iris, irisM);
// occlusion from the lids, fixed in head space
vec3 h = normalize(vEyeH);
float occ = smoothstep(0.42 - uEyeP.y * 0.5, 0.05 - uEyeP.y * 0.4, h.y) * smoothstep(-0.55, -0.25, h.y);
occ *= smoothstep(1.0, 0.55, abs(h.x));
cAO = 0.25 + 0.75 * occ;
diffuseColor.rgb = col * mix(0.35, 1.0, occ);
roughnessFactor = 0.35;
cCoat = 0.8 * (0.3 + 0.7 * occ); cCoatR = 0.06; cRefl = 0.6 * occ;
cSSS = 0.3;
`,
};

KINDS.mouth = {
  fpars: `uniform sampler2D tMouth;`,
  surf: `diffuseColor.rgb = texture2D(tMouth, vCUv).rgb; roughnessFactor = 0.4; cAO = 0.6; cSpec = 0.3; cSSS = 0.5;`,
};
KINDS.lash = {
  vpars: `attribute float aKind; varying float vKind;`, vmain: `vKind = aKind;`,
  fpars: `varying float vKind; uniform sampler2D tLash; uniform vec3 uLashC; uniform float uLashA;`,
  surf: `
if (vKind > 0.5) { diffuseColor = vec4(0.5, 0.3, 0.28, 0.25); roughnessFactor = 0.05; cCoat = 1.0; cCoatR = 0.03; cRefl = 0.5; }
else { float a = texture2D(tLash, vCUv).r; diffuseColor = vec4(uLashC, clamp(a * uLashA, 0.0, 1.0)); roughnessFactor = 0.6; cSpec = 0.3; if (diffuseColor.a < 0.03) discard; }
cAO = 0.6;`,
};
KINDS.lens = {
  fpars: `uniform vec3 uLensC; uniform vec4 uLensP;`, // mirror, opacity, rough, -
  surf: `
float fr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
diffuseColor = vec4(uLensC, clamp(uLensP.y + fr * fr * 0.5, 0.0, 1.0));
metalnessFactor = uLensP.x; roughnessFactor = uLensP.z; cCoat = 1.0; cCoatR = 0.02; cRefl = 1.0;`,
};
KINDS.plain = {
  vpars: `attribute vec4 aCol; attribute vec4 aMat; varying vec4 vCol; varying vec4 vMat;`, vmain: `vCol = aCol; vMat = aMat;`,
  fpars: `varying vec4 vCol; varying vec4 vMat;`,
  surf: `diffuseColor.rgb = vCol.rgb; roughnessFactor = vMat.x; metalnessFactor = vMat.y; cCoat = vMat.w; cCoatR = 0.05; cEmit = vCol.rgb * vMat.z * 4.0; cAO = vCol.a; cRefl = max(vMat.y, vMat.w);
#ifdef C_GLASS
float gfr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))); diffuseColor.a = 0.18 + 0.6 * gfr * gfr; cRefl = 1.0;
#endif`,
};

// Custom diffuse and specular for skin and hair. Used by RE_Direct and by the renderer's clustered lights.
const DIRECT = /* glsl */`
void cDirect(vec3 L, vec3 Lc, vec3 N, vec3 V, PhysicalMaterial material, inout ReflectedLight reflectedLight, float specK){
  float nl = dot(N, L);
#if defined(C_SKIN) || defined(C_EYE)
  float ng = dot(cNg, L);
  vec3 w = vec3(0.42, 0.16, 0.09) * (0.6 + 0.8 * cSSS);
  vec3 nn = vec3(mix(nl, ng, 0.6), mix(nl, ng, 0.25), nl);
  vec3 sc = saturate((nn + w) / (1.0 + w));
  sc = sc * sc * (3.0 - 2.0 * sc) * 0.35 + sc * 0.65;
  reflectedLight.directDiffuse += Lc * mix(vec3(saturate(nl)), sc / (1.0 + w * 0.5), step(0.01, cSSS)) * BRDF_Lambert(material.diffuseColor);
  reflectedLight.directSpecular += cLimit(Lc * saturate(nl) * 0.12 * cSpec * specK * BRDF_GGX(L, V, N, cMat2), cSpecMax);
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

// Highlights from very bright practical lights are rolled off so glossy cloth and wet skin keep their shape.
// Limits are in exposed units (1.0 is a bright white in the final picture).
const LIMIT = /* glsl */`
vec3 cLimit(vec3 s, float k){ k *= vExp.z / vExp.x; float l = max(max(s.r, s.g), s.b); return l > 1e-6 ? s * (k * (1.0 - exp(-l / k)) / l) : s; }
// Gain that eases irradiance above a knee toward a ceiling, leaving ordinary lighting untouched.
float cShoulder(float e, float knee, float top){ if (e <= knee) return 1.0; float r = top - knee; return (knee + r * (1.0 - exp(-(e - knee) / r))) / e; }
`;
const CUSTOM = '#if defined(C_SKIN) || defined(C_EYE) || defined(C_HAIR)';
let patched = null;
function lightChunks() {
  const C = THREE.ShaderChunk;
  if (patched && patched.src === C.lights_fragment_begin && patched.src2 === C.lights_physical_pars_fragment) return patched;
  let pars = C.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
    `${CUSTOM}\ncDirect(directLight.direction, directLight.color, geometryNormal, geometryViewDir, material, reflectedLight, 1.0);\n#else\nreflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n#endif`);
  pars = pars.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', 'reflectedLight.directSpecular += cLimit(irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ), cSpecMax);')
    .replace('clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );', 'clearcoatSpecularDirect += cLimit(ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material ), cSpecMax);');
  pars = pars.replace('vec3 clearcoatSpecularDirect', 'PhysicalMaterial cMat2;\nvec3 clearcoatSpecularDirect').replace('void RE_Direct_Physical(', DIRECT + 'void RE_Direct_Physical(');
  // Older renderers light clustered sources inline; send those through the same model.
  // Newer ones call RE_Direct for any material that replaces lights_physical_pars_fragment.
  const begin = C.lights_fragment_begin.replace('reflectedLight.directDiffuse += directLight.color * dif * BRDF_Lambert(material.diffuseColor);',
    `${CUSTOM}\ncDirect(Lv, directLight.color, geometryNormal, geometryViewDir, material, reflectedLight, Dd.z);\n#else\nreflectedLight.directDiffuse += directLight.color * dif * BRDF_Lambert(material.diffuseColor);\n#endif`);
  const begin2 = begin.replace('reflectedLight.directSpecular += min(sp * nl, vec3(40.0)) * directLight.color * Dd.z;', 'reflectedLight.directSpecular += cLimit(min(sp * nl, vec3(40.0)) * directLight.color * Dd.z, cSpecMax);')
    .replace('clearcoatSpecularDirect += directLight.color * saturate(dot(geometryClearcoatNormal, Lv)) * BRDF_GGX_Clearcoat(specL, geometryViewDir, geometryClearcoatNormal, material);', 'clearcoatSpecularDirect += cLimit(directLight.color * saturate(dot(geometryClearcoatNormal, Lv)) * BRDF_GGX_Clearcoat(specL, geometryViewDir, geometryClearcoatNormal, material), cSpecMax);');
  return (patched = { src: C.lights_fragment_begin, src2: C.lights_physical_pars_fragment, pars, begin: begin2, own: C.lights_fragment_begin.includes('MX_OWNBRDF') });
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

/** Builds a patched standard material. o: {fx, uniforms, defines, params, physical} */
export function castMaterial(kind, o = {}) {
  const K = KINDS[kind];
  const phys = o.physical !== false;
  const params = { roughness: 0.5, metalness: 0, ...(o.params || {}) };
  const m = phys ? new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color(1, 1, 1) }) : new THREE.MeshStandardMaterial(params);
  const U = { ...EXPOSURE, ...(o.fx || {}), ...(o.uniforms || {}) };
  m.userData.u = U; m.userData.kind = kind;
  const defs = { ...(o.defines || {}) };
  if (kind === 'skin' || kind === 'body' || kind === 'mouth') defs.C_SKIN = 1;
  if (kind === 'skin') defs.C_HEAD = 1;
  if (kind === 'eye') defs.C_EYE = 1;
  if (kind === 'hair') defs.C_HAIR = 1;
  if (kind === 'lens') defs.C_LENS = 1;
  if (kind === 'wear') defs.C_WEAR = 1;
  m.defines = { ...(m.defines || {}), ...defs };
  const key = 'cast:' + kind + ':' + Object.keys(defs).sort().join(',');
  m.customProgramCacheKey = () => key + (m.defines.C_FX ? ':fx' : '');
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = inject(v, '#include <common>', COMMON + NOISE + CHROME + (K.vpars || ''));
    v = inject(v, '#include <begin_vertex>', `vRest = position; vRestN = normal; vCUv = uv;\n${K.vmain || ''}\n${VERT_FX}`);
    if (K.vpost) v = inject(v, '#include <project_vertex>', K.vpost);
    f = inject(f, '#include <common>', COMMON + NOISE + CHROME + FALLBACK_ENV + FRAG_HEAD + LIMIT + (K.fpars || '') + `
mat3 cTBN(vec3 p, vec3 N, vec2 uv){ vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0); vec3 T = a * s0.x + b * s1.x; vec3 B = a * s0.y + b * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det); return mat3(T * sc, B * sc, N); }`);
    const LC = lightChunks();
    // Cloth keeps the renderer's own path for sized lamps; skin, eyes and hair bring their BRDF.
    if (!LC.own || defs.C_SKIN || defs.C_EYE || defs.C_HAIR) f = f.replace('#include <lights_physical_pars_fragment>', () => LC.pars).replace('#include <lights_fragment_begin>', () => LC.begin);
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
#endif
}`);
    // a degenerate vertex normal must never reach normalize()
    v = inject(v, '#include <beginnormal_vertex>', 'objectNormal = cSafe(objectNormal, vec3(0.0, 1.0, 0.0));');
    f = f.replace('#include <clearcoat_normal_fragment_maps>', `#ifdef USE_CLEARCOAT\n clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, 0.4));\n#endif`);
    f = inject(f, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += cEmit;');
    f = inject(f, '#include <lights_physical_fragment>', `
material.specularColor *= cSpec; material.specularF90 *= cSpec;
#if defined(C_SKIN)
cSpecMax = ${T.skinSpecMax.toFixed(2)};
#endif
cSpecMax = mix(cSpecMax, ${T.metalSpecMax.toFixed(2)}, metalnessFactor);
#if defined(C_EYE)
cSpecMax = 2.5;
#elif defined(C_LENS)
cSpecMax = 4.0;
#endif
${CUSTOM}
cMat2 = material; cMat2.roughness = max(0.2, material.roughness * 0.7);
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
reflectedLight.indirectDiffuse *= cAO;
reflectedLight.directDiffuse *= mix(1.0, cAO, 0.35);
reflectedLight.directSpecular *= mix(1.0, cAO, 0.6);
reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), cAO, material.roughness);
{
  // A character standing in a hot practical light keeps its modelling instead of clipping.
  vec3 dd = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float alb = max(max(material.diffuseColor.r, max(material.diffuseColor.g, material.diffuseColor.b)), 0.25);
  float irr = max(dd.r, max(dd.g, dd.b)) / alb * vExp.x;
  float gain = mix(1.0, cShoulder(irr, ${T.lightKnee.toFixed(2)}, ${T.lightCeiling.toFixed(2)}), vExp.y);
  reflectedLight.directDiffuse *= gain; reflectedLight.indirectDiffuse *= gain;
#if defined(C_SKIN)
  if (uSkinG.z > 0.0) {
    vec3 W3 = vec3(0.2126, 0.7152, 0.0722);
    vec3 lit = dd * gain, al = max(material.diffuseColor, vec3(0.02));
    // take part of a strong cast out of the light, keeping its brightness
    vec3 lc = lit / al; float ll = max(dot(lc, W3), 1e-5);
    vec3 bal = mix(vec3(1.0), clamp(ll / max(lc, vec3(ll * 0.2)), 0.5, 2.2), uSkinG.w * uSkinG.z);
    bal *= ll / max(dot(lc * bal, W3), 1e-5);
    // and hold the brightness near what the scene's key expects; darker skin is judged on the same light
    float ref = dot(lit, W3) / max(dot(al, W3), 0.05) * 0.4 * vExp.x;
    // a gentle power curve keeps the modelling of the face
    float over = max(ref / uSkinG.x, 1.0);
    bal *= mix(1.0, pow(over, -uSkinG.y), uSkinG.z);
    reflectedLight.directDiffuse *= bal; reflectedLight.indirectDiffuse *= bal;
  }
#elif defined(C_WEAR)
  if (uSkinG.z > 0.0) {
    float ref = dot(dd * gain, vec3(0.2126, 0.7152, 0.0722)) * vExp.x;
    float cg = mix(1.0, pow(max(ref / (uSkinG.x * 1.3), 1.0), -${T.clothCompress.toFixed(2)}), uSkinG.z);
    reflectedLight.directDiffuse *= cg; reflectedLight.indirectDiffuse *= cg;
  }
#endif
  // all specular lobes share one budget
  vec3 sp = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= cAO; clearcoatSpecularDirect *= mix(1.0, cAO, 0.6) * material.clearcoat;
  sp += clearcoatSpecularDirect + clearcoatSpecularIndirect;
  #endif
  float l0 = max(max(sp.r, sp.g), sp.b); vec3 sl = cLimit(sp, cSpecMax * 1.8);
  float sg = l0 > 1e-6 ? max(max(sl.r, sl.g), sl.b) / l0 : 1.0;
  reflectedLight.directSpecular *= sg; reflectedLight.indirectSpecular *= sg;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularDirect *= sg / max(material.clearcoat, 1e-3); clearcoatSpecularIndirect *= sg / max(material.clearcoat, 1e-3);
  #endif
  #ifdef USE_SHEEN
  sheenSpecularIndirect *= cAO * gain; sheenSpecularDirect = cLimit(sheenSpecularDirect * gain, 0.6);
  #endif
}`, false);
    // lights_fragment_end consumes radiance, so AO must follow it
    f = f.replace('#include <lights_fragment_end>', '');
    f = f.replace('#if !defined(USE_ENVMAP)\nif (cRefl', '#include <lights_fragment_end>\n#if !defined(USE_ENVMAP)\nif (cRefl');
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
