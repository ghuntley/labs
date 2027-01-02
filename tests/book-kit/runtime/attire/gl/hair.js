// The `hair` material family for WebGL2. Marschner-style lobes (R, TT, TRT) over a wrapped diffuse,
// per-strand colour, grey and dye, root occlusion. Soft edges: a depth-writing core and a blended fringe.
import * as THREE from '../../three.gl.js';
import { lit } from './lit.js';
import { fxUniforms, FX_VPARS, FX_VERT, FX_PARS, FX_OUT } from './fx.js';

const VPARS = FX_VPARS + /* glsl */`
#ifdef H_CARDS
attribute vec4 aTan; attribute vec4 aHair; attribute vec4 aHair2;
uniform float uWide;
varying vec3 vTan; varying vec4 vHair; varying vec4 vHair2;
#endif`;
const VERT = /* glsl */`
#ifdef H_CARDS
vec3 ht = aTan.xyz;
#ifdef USE_SKINNING
ht = mat3(skinMatrix) * ht;
#endif
if (uWide != 0.0) transformed += normalize(cross(ht, objectNormal) + 1e-6) * aTan.w * uWide;
vTan = mat3(modelMatrix) * ht; vHair = aHair; vHair2 = aHair2;
#endif` + FX_VERT;

const PARS = FX_PARS + /* glsl */`
uniform sampler2D tHair;
uniform vec4 uCol;     // rgb, grey
uniform vec4 uRoot;    // rgb, amount
uniform vec4 uTip;     // rgb, amount
uniform vec4 uStreak;  // rgb, share
uniform vec4 uHP;      // shine, cutoff, wet, split
uniform vec4 uCap;     // atlas cell of the cap pattern
uniform vec4 uHS;      // snow, dirt, texel scale, coverage gain
#ifdef H_CARDS
varying vec3 vTan; varying vec4 vHair; varying vec4 vHair2;   // along, shade, rnd, alpha ; cap, tint, layer, across
#endif
vec3 hT; float hShift; float hOcc; float hShine; float hRough;

float hG(float B, float t) { return exp(-0.5 * t * t / (B * B)) / (2.5066 * B); }
float hF(float c) { float f = 1.0 - c; float f2 = f * f; return 0.046 + 0.954 * f2 * f2 * f; }
`;

const SURFACE = /* glsl */`
#ifdef H_CARDS
vec4 hv = vHair, hv2 = vHair2;
#else
vec4 hv = vec4(vKitUv.y, 0.8, 0.5, 1.0), hv2 = vec4(0.0, 0.0, 1.0, 0.0);
#endif
float along = hv.x, rnd = hv.z, cap = hv2.x;
vec2 huv = vKitUv, hsz = vec2(1.0);
if (cap > 0.5) hsz = uCap.zw - uCap.xy;
#ifdef H_CARDS
if (cap > 0.5) huv = uCap.xy + fract(vKitUv) * hsz;
vec3 raw = textureGrad(tHair, huv, dFdx(vKitUv) * hsz, dFdy(vKitUv) * hsz).rgb;
#else
vec4 ext = texture2D(tHair, huv); vec3 raw = vec3(ext.a, dot(ext.rgb, vec3(0.333)), 0.5);
#endif
// strand ids follow position across the card, broken up by depth
float sid = fract(sin(floor(hv2.w * 28.0 + raw.g * 3.0) * 12.9898 + hv.z * 78.233) * 43758.5453);
vec4 tx = vec4(raw.g, sid, raw.b, raw.r);
float a = tx.a * hv.w;
vec2 tdx = dFdx(vKitUv * uHS.z * hsz), tdy = dFdy(vKitUv * uHS.z * hsz);
float mip = max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
a = min(1.0, a * uHS.w * (1.0 + mip * 0.22));
if (cap > 0.5) a = clamp(hv.w * 1.25 + (tx.r - 0.5) * 0.5 * (1.0 - abs(hv.w * 2.0 - 1.0)) - 0.1, 0.0, 1.0);
#ifdef H_FRINGE
  if (a < 0.03 || a >= uHP.y) discard;
  s.alpha = a / uHP.y * 0.9;
#else
  #if defined(KIT_TAA) && defined(H_DITHER)
  if (a < uHP.y + (kitNoise() - 0.5) * 0.3) discard;
  #else
  if (a < uHP.y) discard;
  #endif
  s.alpha = 1.0;
#endif

float id = tx.g;
vec3 col = uCol.rgb;
col = mix(col, uRoot.rgb, uRoot.a * (1.0 - smoothstep(0.05, 0.4, along + (id - 0.5) * 0.15)));
col = mix(col, uTip.rgb, uTip.a * smoothstep(0.35, 0.9, along + (id - 0.5) * 0.2));
float streak = uHP.w > 0.5 ? smoothstep(0.4, 0.6, hv2.y + (id - 0.5) * 0.2) : step(1.0 - uStreak.a, fract(rnd * 7.13 + floor(hv2.w * 5.0) * 0.07));
col = mix(col, uStreak.rgb, streak * step(0.001, uStreak.a + uHP.w));
// grey comes in strand by strand
float g = step(fract(id * 3.7 + rnd * 0.61), uCol.a * 1.02 - 0.01);
g = mix(g, uCol.a, max(cap, clamp(mip / 5.0, 0.0, 0.8)));
col = mix(col, vec3(0.5, 0.49, 0.47) * (0.75 + 0.45 * id), g);
col += vec3(0.008, 0.007, 0.006);   // even black hair returns some light
col *= (0.85 + 0.3 * id) * (0.55 + 0.9 * tx.r) * mix(0.8, 1.15, along);
col *= mix(vec3(1.06, 0.99, 0.94), vec3(0.95, 1.0, 1.05), rnd);

float wet = max(uHP.z, kitWet());
col *= mix(1.0, 0.6, wet);
col = mix(col, vec3(0.2, 0.17, 0.13), uHS.y * 0.35 * (0.5 + id));
float depth = tx.r;
hOcc = clamp(hv.y * mix(0.7, 1.0, smoothstep(0.0, 0.3, along)) * (0.75 + 0.35 * depth), 0.1, 1.0);
if (cap > 0.5) hOcc = hv.y * (0.75 + 0.5 * depth);

vec3 N = s.Ng;
#ifdef H_CARDS
if (!gl_FrontFacing) N = -N;   // cards are lit by the mass normal from both sides
vec3 T = normalize(vTan);
#else
vec3 T = normalize(dFdy(s.P) * dFdx(vKitUv.x) - dFdx(s.P) * dFdy(vKitUv.x) + vec3(0.0, -1e-7, 0.0));
#endif
vec3 Bt = normalize(cross(N, T) + 1e-5);
T = normalize(T + Bt * (tx.b - 0.5) * 0.6);
T = normalize(T - N * dot(T, N) * 0.5 + 1e-5);
hT = T; hShift = (depth - 0.5) * 0.25 + (rnd - 0.5) * 0.1;
hShine = uHP.x * (1.0 + wet * 0.8) * (cap > 0.5 ? 0.5 : 1.0) * (1.0 - uHS.y * 0.5) * (0.5 + depth) * smoothstep(0.15, 0.8, a);
hRough = mix(0.36, 0.24, wet);
s.N = N; s.Ng = N; s.albedo = col; s.rough = 0.5; s.metal = 0.0; s.ao = hOcc; s.sunVis = mix(0.65, 1.0, hOcc);
float snow = max(uHS.x, kitSnow());
if (snow > 0.0) { float sm = clamp((N.y - 1.0 + snow) * 3.0, 0.0, 1.0) * step(0.55, fract(id * 3.1)) * hOcc; s.albedo = mix(s.albedo, vec3(0.8, 0.83, 0.88), sm * 0.7); }
fxSurface(s, vKitLocal);
`;

const DIRECT = /* glsl */`
vec3 V = s.V, L = l.L;
float nl = dot(s.N, L);
#if KIT_Q == 0
diffuse += l.color * l.diffuse * s.albedo * clamp(nl * 0.6 + 0.4, 0.0, 1.0) * 0.3183099 * hOcc;
#else
float vis = clamp(nl * 0.8 + 0.5, 0.0, 1.0);
float sinL = clamp(dot(hT, L), -1.0, 1.0), sinV = clamp(dot(hT, V), -1.0, 1.0);
float cosD = cos(0.5 * abs(asin(sinV) - asin(sinL)));
vec3 Lp = L - sinL * hT, Vp = V - sinV * hT;
float cosPhi = dot(Lp, Vp) * inversesqrt(dot(Lp, Lp) * dot(Vp, Vp) + 1e-4);
float cosHalfPhi = sqrt(clamp(0.5 + 0.5 * cosPhi, 0.0, 1.0));
float B = hRough * hRough * 1.4 + 0.05;
float sl = sinL + sinV + hShift;
// R: white primary highlight, shifted toward the root
float R = hG(B * (0.6 + 0.4 * cosHalfPhi), sl + 0.12) * 0.25 * cosHalfPhi * hF(sqrt(clamp(0.5 + 0.5 * dot(L, V), 0.0, 1.0)));
vec3 S = vec3(R) * 1.8;
// TRT: coloured secondary highlight, shifted toward the tip
float f = hF(cosD * 0.5);
vec3 Tp = pow(max(s.albedo, vec3(0.001)), vec3(0.8 / max(cosD, 0.3)));
S += hG(B * 2.0, sl - 0.2) * (1.0 - f) * (1.0 - f) * f * exp(17.0 * cosPhi - 16.78) * (Tp + 0.01) * 4.0;
#if KIT_Q >= 2
// TT: transmission when backlit
float n_p = 1.19 / max(cosD, 0.3) + 0.36 * cosD, aa = 1.0 / n_p, h = cosHalfPhi * (1.0 + aa * (0.6 - 0.8 * cosPhi));
float ft = hF(cosD * sqrt(clamp(1.0 - h * h, 0.0, 1.0)));
S += hG(B * 1.5, sl - 0.06) * exp(-3.65 * cosPhi - 3.98) * (1.0 - ft) * (1.0 - ft) * pow(max(s.albedo, vec3(0.001)), vec3(0.5 * sqrt(clamp(1.0 - h * h * aa * aa, 0.0, 1.0)) / max(cosD, 0.3))) * 1.2;
#endif
// diffuse: Kajiya-Kay blended with a wrapped term for the mass
vec3 fd = normalize(V - hT * sinV + 1e-5);
float kk = clamp((dot(fd, L) + 1.0) * 0.25, 0.0, 1.0);
float wrapd = clamp((nl + 0.6) / 1.6, 0.0, 1.0);
float d = mix(wrapd * (0.4 + 0.6 * wrapd), kk, 0.3);
vec3 scat = min(sqrt(max(s.albedo, vec3(0.0))) * 1.6, vec3(1.0));
diffuse += l.color * l.diffuse * s.albedo * d * 0.4 * mix(0.6, 1.0, hOcc) * mix(scat, vec3(1.0), d) * clamp(nl + 1.0, 0.0, 1.0);
specular += l.color * l.specular * min(S, vec3(3.0)) * hShine * vis * hOcc;
#endif
`;

const INDIRECT = /* glsl */`
vec3 ga = 2.0404 * s.albedo - 0.3324, gb = -4.7951 * s.albedo + 0.6417, gc = 2.7552 * s.albedo + 0.6903;
vec3 occ = max(vec3(i.ao), ((i.ao * ga + gb) * i.ao + gc) * i.ao);
diffuse += i.E * s.albedo * 0.3183099 * occ;
#if KIT_Q > 0
// broad ambient sheen across the strands
vec3 L = normalize(s.V - hT * dot(s.V, hT) + 1e-4);
float sh = hG(0.3, dot(hT, L) + dot(hT, s.V) + hShift + 0.1);
specular += (i.radiance * 0.5 + i.E * 0.16) * sh * 0.04 * hShine * i.ao;
#endif
`;

let blank = null;
export function hairMaterial(engine, o) {
  const v4 = (c, w) => new THREE.Vector4(c[0], c[1], c[2], w);
  blank ||= (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t; })();
  const c = o.color || [0.09, 0.04, 0.02];
  const U = o.uniforms || {
    ...fxUniforms(),
    tHair: { value: o.map || blank }, uCol: { value: v4(c, o.grey || 0) }, uRoot: { value: v4(o.root || c, o.root ? 1 : 0) },
    uTip: { value: v4(o.tip || c, o.tip ? 1 : 0) }, uStreak: { value: v4(o.streak || c, o.streak ? (o.streakShare ?? 0.25) : 0) },
    uHP: { value: new THREE.Vector4(o.shine ?? 1, o.cutoff ?? (o.twoPass ? 0.55 : 0.38), 0, o.split ? 1 : 0) },
    uHS: { value: new THREE.Vector4(0, 0, o.map?.image?.width || 2048, 1) }, uWide: { value: 0 }, uCap: { value: new THREE.Vector4(...(o.capTile || [0, 0, 1, 1])) },
  };
  const defines = {};
  if (o.cards) defines.H_CARDS = 1;
  if (o.fringe) defines.H_FRINGE = 1; else if (!o.twoPass && o.dither) defines.H_DITHER = 1;
  const base = { color: 0xffffff, roughness: 0.5, metalness: 0, side: THREE.DoubleSide };
  if (o.fringe) Object.assign(base, { transparent: true, depthWrite: false });
  const m = lit(engine, base, {
    key: 'attire-hair', defines, uniforms: U, samplers: 1, character: true, backLight: true,
    vertexPars: VPARS, vertex: VERT, pars: PARS, surface: SURFACE, direct: DIRECT, indirect: INDIRECT, output: FX_OUT,
    shadowPars: o.cards ? 'uniform sampler2D tHair; varying vec4 vHair; varying vec4 vHair2;' : 'uniform sampler2D tHair;',
    shadow: o.cards ? 'if ((vHair2.x > 0.5 ? vHair.w : texture2D(tHair, vKitUv).r * vHair.w) < 0.4) discard;' : 'if (texture2D(tHair, vKitUv).a < 0.4) discard;',
    castShadow: !o.fringe,
  });
  if (o.fringe) m.forceSinglePass = true;
  m.userData.avg = c;
  return m;
}
