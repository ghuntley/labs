// The `hair` material family for WebGL2. Marschner-style lobes (R, TT, TRT) over a wrapped diffuse,
// per-strand colour, grey and dye, root occlusion. Soft edges: a depth-writing core and a blended fringe.
import * as THREE from '../../three.gl.js';
import { lit } from './lit.js';

const VPARS = /* glsl */`
attribute vec4 aTan; attribute vec4 aHair; attribute vec4 aHair2;
varying vec3 vTan; varying vec4 vHair; varying vec4 vHair2;`;
const VERT = /* glsl */`
vec3 ht = aTan.xyz;
#ifdef USE_SKINNING
ht = (skinMatrix * vec4(ht, 0.0)).xyz;
#endif
vTan = (modelMatrix * vec4(ht, 0.0)).xyz; vHair = aHair; vHair2 = aHair2;`;

const PARS = /* glsl */`
uniform sampler2D tHair;
uniform vec4 uCol;     // rgb, grey
uniform vec4 uRoot;    // rgb, amount
uniform vec4 uTip;     // rgb, amount
uniform vec4 uStreak;  // rgb, share
uniform vec4 uHP;      // shine, cutoff, wet, fade
uniform vec4 uHS;      // flash, glow, split, snow
uniform vec3 uFlash; uniform vec3 uGlow;
varying vec3 vTan; varying vec4 vHair; varying vec4 vHair2;   // vHair: along, shade, rnd, alpha ; vHair2: cap, tint, layer, across
vec3 hT; float hShift; float hOcc; float hShine; float hRough; vec3 hSpecC;

float hLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hG(float B, float t) { return exp(-0.5 * t * t / (B * B)) / (2.5066 * B); }
float hF(float c) { float f = 1.0 - c; float f2 = f * f; return 0.046 + 0.954 * f2 * f2 * f; }
float hHash(float x) { return fract(sin(x * 91.345) * 47453.5453); }
`;

const SURFACE = /* glsl */`
vec4 tx = texture2D(tHair, vKitUv);
float along = vHair.x, rnd = vHair.z, cap = vHair2.x;
float a = tx.a * vHair.w;
if (cap > 0.5) a = clamp(vHair.w * 1.6 - (1.0 - tx.r) * 0.6 * (1.0 - vHair.w), 0.0, 1.0);
// keep coverage in the distance
vec2 tdx = dFdx(vKitUv * 2048.0), tdy = dFdy(vKitUv * 2048.0);
float mip = max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
a = min(1.0, a * (1.0 + mip * 0.18));
#ifdef H_FRINGE
  if (a < 0.04 || a >= uHP.y) discard;
  s.alpha = a / uHP.y;
#else
  #if defined(KIT_TAA) && defined(H_DITHER)
  if (a < uHP.y + (kitNoise() - 0.5) * 0.35) discard;
  #else
  if (a < uHP.y) discard;
  #endif
  s.alpha = 1.0;
#endif
if (uHP.w > 0.0 && uHP.w > kitNoise()) discard;

float id = fract(tx.g * 0.73 + rnd * 1.37);
float id2 = hHash(floor(tx.g * 24.0) + rnd * 57.0);
vec3 col = uCol.rgb;
col = mix(col, uRoot.rgb, uRoot.a * (1.0 - smoothstep(0.05, 0.4, along + (id - 0.5) * 0.15)));
col = mix(col, uTip.rgb, uTip.a * smoothstep(0.35, 0.9, along + (id - 0.5) * 0.2));
float streak = uHS.z > 0.5 ? step(0.5, vHair2.y + (id - 0.5) * 0.3) : step(1.0 - uStreak.a, fract(rnd * 7.13 + tx.g * 0.35));
col = mix(col, uStreak.rgb, streak * step(0.001, uStreak.a + uHS.z));
// grey comes in strand by strand, temples and sides first
float g = step(fract(id2 * 0.6 + rnd * 0.4 + tx.g * 0.5), uCol.a * 1.05 - 0.02);
if (cap > 0.5) g = uCol.a;
col = mix(col, vec3(0.52, 0.51, 0.49) * (0.7 + 0.5 * id), g);
col *= 0.78 + 0.44 * id;
col *= mix(vec3(1.06, 0.98, 0.94), vec3(0.95, 1.0, 1.05), rnd);

float wet = max(uHP.z, kitWet());
col *= mix(1.0, 0.6, wet);
float depth = tx.r;
hOcc = clamp(vHair.y * mix(0.55, 1.0, smoothstep(0.0, 0.35, along)) * (0.7 + 0.4 * depth), 0.05, 1.0);
if (cap > 0.5) hOcc = vHair.y * (0.6 + 0.6 * depth);

vec3 N = s.Ng; if (!gl_FrontFacing) N = -N;   // cards are lit by the mass normal from both sides
vec3 T = normalize(vTan);
vec3 Bt = normalize(cross(N, T) + 1e-5);
T = normalize(T + Bt * (tx.b - 0.5) * 0.8);
hT = T; hShift = (id - 0.5) * 0.25 + (rnd - 0.5) * 0.2;
hShine = uHP.x * (1.0 + wet * 0.8) * (cap > 0.5 ? 0.4 : 1.0);
hRough = mix(0.32, 0.2, wet);
// multiple scattering tint: light through hair is more saturated
hSpecC = col / max(hLum(col), 0.02);
hSpecC = min(hSpecC, vec3(3.0));
s.N = N; s.Ng = N; s.albedo = col; s.rough = 0.5; s.metal = 0.0; s.ao = hOcc;
float snow = max(uHS.w, kitSnow());
if (snow > 0.0) { float sm = clamp((N.y - 1.0 + snow) * 3.0, 0.0, 1.0) * step(0.5, fract(id * 3.1)) * hOcc; s.albedo = mix(s.albedo, vec3(0.8, 0.83, 0.88), sm * 0.7); }
s.emissive += uFlash * uHS.x + uGlow * uHS.y * (0.3 + 1.5 * pow(1.0 - abs(dot(N, s.V)), 2.0));
`;

const DIRECT = /* glsl */`
vec3 V = s.V, L = l.L;
float nl = dot(s.N, L);
float vis = clamp(nl * 0.8 + 0.45, 0.0, 1.0) * mix(0.35, 1.0, hOcc);
vec3 lc = l.color * vis;
#if KIT_Q == 0
diffuse += lc * s.albedo * clamp(nl * 0.6 + 0.4, 0.0, 1.0) * 0.3183099;
#else
float sinL = clamp(dot(hT, L), -1.0, 1.0), sinV = clamp(dot(hT, V), -1.0, 1.0);
float cosD = cos(0.5 * abs(asin(sinV) - asin(sinL)));
vec3 Lp = L - sinL * hT, Vp = V - sinV * hT;
float cosPhi = dot(Lp, Vp) * inversesqrt(dot(Lp, Lp) * dot(Vp, Vp) + 1e-4);
float cosHalfPhi = sqrt(clamp(0.5 + 0.5 * cosPhi, 0.0, 1.0));
float B = hRough * hRough * 1.6 + 0.04;
float sl = sinL + sinV + hShift;
// R: white primary highlight shifted toward the root
float R = hG(B * (0.6 + 0.4 * cosHalfPhi), sl + 0.12) * 0.25 * cosHalfPhi * hF(sqrt(clamp(0.5 + 0.5 * dot(L, V), 0.0, 1.0)));
vec3 S = vec3(R) * 1.6;
// TRT: coloured secondary highlight shifted toward the tip
float f = hF(cosD * 0.5);
vec3 Tp = pow(max(s.albedo, vec3(0.001)), vec3(0.8 / max(cosD, 0.3)));
S += hG(B * 2.0, sl - 0.2) * (1.0 - f) * (1.0 - f) * f * exp(17.0 * cosPhi - 16.78) * Tp * 3.0;
#if KIT_Q >= 2
// TT: transmission when backlit
float n_p = 1.19 / max(cosD, 0.3) + 0.36 * cosD; float aa = 1.0 / n_p; float h = cosHalfPhi * (1.0 + aa * (0.6 - 0.8 * cosPhi));
float ft = hF(cosD * sqrt(clamp(1.0 - h * h, 0.0, 1.0)));
S += hG(B * 1.5, sl - 0.06) * exp(-3.65 * cosPhi - 3.98) * (1.0 - ft) * (1.0 - ft) * pow(max(s.albedo, vec3(0.001)), vec3(0.5 * sqrt(clamp(1.0 - h * h * aa * aa, 0.0, 1.0)) / max(cosD, 0.3))) * 1.5;
#endif
// diffuse: Kajiya-Kay blended with a wrapped mass term
vec3 fd = normalize(V - hT * sinV);
float kk = clamp((dot(fd, L) + 1.0) * 0.25, 0.0, 1.0);
float wrapd = clamp((nl + 0.6) / 1.6, 0.0, 1.0);
float d = mix(wrapd, kk, 0.4);
vec3 scat = sqrt(max(s.albedo, vec3(0.0)));
diffuse += l.color * l.diffuse * s.albedo * d * 0.3183099 * mix(0.4, 1.0, hOcc) * mix(scat * 1.5, vec3(1.0), d) * clamp(nl + 1.0, 0.0, 1.0);
specular += lc * l.specular * min(S, vec3(4.0)) * hShine * hOcc;
#endif
`;

const INDIRECT = /* glsl */`
diffuse += i.E * s.albedo * 0.3183099 * i.ao;
#if KIT_Q > 0
// broad ambient sheen along the strands
vec3 L = normalize(s.V - hT * dot(s.V, hT) + 1e-4);
float sh = hG(0.25, dot(hT, L) + dot(hT, s.V) + hShift + 0.1);
specular += (i.radiance * 0.5 + i.E * 0.16) * sh * 0.03 * hShine * i.ao;
#endif
`;

export function hairMaterial(engine, o) {
  const q = engine.q.level;
  const v4 = (c, w) => new THREE.Vector4(c[0], c[1], c[2], w);
  const U = o.uniforms || {
    tHair: { value: o.map }, uCol: { value: v4(o.color, o.grey || 0) }, uRoot: { value: v4(o.root || o.color, o.root ? 1 : 0) },
    uTip: { value: v4(o.tip || o.color, o.tip ? 1 : 0) }, uStreak: { value: v4(o.streak || o.color, o.streak ? (o.streakShare ?? 0.25) : 0) },
    uHP: { value: new THREE.Vector4(o.shine ?? 1, o.cutoff ?? (o.twoPass ? 0.6 : 0.4), 0, 0) }, uHS: { value: new THREE.Vector4(0, 0, o.split ? 1 : 0, 0) },
    uFlash: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: new THREE.Color(1, 0.6, 0.3) },
  };
  const defines = {};
  if (o.fringe) defines.H_FRINGE = 1; else if (!o.twoPass) defines.H_DITHER = 1;
  const base = { color: 0xffffff, roughness: 0.5, metalness: 0, side: THREE.DoubleSide };
  if (o.fringe) Object.assign(base, { transparent: true, depthWrite: false });
  const m = lit(engine, base, {
    key: 'attire-hair', defines, uniforms: U, samplers: 1, character: true, backLight: true,
    vertexPars: VPARS, vertex: VERT, pars: PARS, surface: SURFACE, direct: DIRECT, indirect: INDIRECT,
    shadowPars: 'uniform sampler2D tHair; varying vec4 vHair; varying vec4 vHair2;',
    shadow: 'if ((vHair2.x > 0.5 ? vHair.w : texture2D(tHair, vKitUv).a * vHair.w) < 0.4) discard;',
    castShadow: !o.fringe,
  });
  if (o.fringe) m.forceSinglePass = true;
  m.userData.avg = o.color || [0.1, 0.07, 0.05];
  return m;
}
