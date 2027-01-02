// Whole-figure effects shared by the cloth and hair families: fade, dissolve, flash, glow, hologram, tint, mono, glitch.
import * as THREE from '../../three.gl.js';

export const fxUniforms = () => ({
  uFxA: { value: new THREE.Vector4(0, 0, 0, 0) },   // fade, dissolve, flash, glow
  uFxB: { value: new THREE.Vector4(0, 0, 0, 0) },   // hologram, tint, mono, glitch
  uFxC: { value: new THREE.Vector4(0, 1, 0, 0) },   // soft hologram, comfort, shimmer, 0
  uFlash: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: new THREE.Color(1, 0.55, 0.25) },
  uHolo: { value: new THREE.Color(0.25, 0.65, 1) }, uBurn: { value: new THREE.Color(1, 0.5, 0.15) }, uTint: { value: new THREE.Color(1, 1, 1) },
});

export const FX_VPARS = /* glsl */`
uniform vec4 uFxB; uniform vec4 uFxC;`;
export const FX_VERT = /* glsl */`
if (uFxB.w > 0.0) {
  float tk = floor(kitTime() * 12.0), row = floor(transformed.y * 14.0);
  float h = fract(sin(row * 12.9898 + tk * 78.233) * 43758.5453);
  transformed.x += (h - 0.5) * 0.16 * uFxB.w * uFxC.y * step(0.72, fract(h * 7.31));
}`;

export const FX_PARS = /* glsl */`
uniform vec4 uFxA; uniform vec4 uFxB; uniform vec4 uFxC;
uniform vec3 uFlash; uniform vec3 uGlow; uniform vec3 uHolo; uniform vec3 uBurn; uniform vec3 uTint;
float fxH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fxN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fxH(i), fxH(i + vec3(1, 0, 0)), f.x), mix(fxH(i + vec3(0, 1, 0)), fxH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fxH(i + vec3(0, 0, 1)), fxH(i + vec3(1, 0, 1)), f.x), mix(fxH(i + vec3(0, 1, 1)), fxH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fxL(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Applies the effects to a finished surface. P is in the figure's own space.
void fxSurface(inout KitSurface s, vec3 P) {
  float ex = 1.0 / max(kitExposure(), 1e-3);
  if (uFxA.x > 0.0 && uFxA.x > kitNoise()) discard;
  if (uFxA.y > 0.0) {
    float n = fxN(P * 9.0) * 0.7 + fxN(P * 31.0) * 0.3, e = n - (uFxA.y * 1.1 - 0.05);
    if (e < 0.0) discard;
    s.emissive += uBurn * 3.0 * ex * (1.0 - smoothstep(0.0, 0.06, e));
  }
  if (uFxB.y > 0.0) s.albedo = mix(s.albedo, uTint * (0.25 + 1.6 * fxL(s.albedo)), uFxB.y);
  if (uFxB.x + uFxC.z > 0.0) {
    float hk = max(uFxB.x, uFxC.z), sf = uFxC.z > uFxB.x ? 1.0 : uFxC.x;
    float keep = 1.0 - hk * mix(0.55, 0.4, sf);
    if (keep < kitNoise()) discard;
  }
  s.emissive += uFlash * uFxA.z * ex;
  if (uFxA.w > 0.0) { float r = 1.0 - abs(dot(s.N, s.V)); s.emissive += uGlow * ex * uFxA.w * (0.08 + 1.4 * r * r * r); }
}`;

export const FX_OUT = /* glsl */`
if (uFxB.x + uFxC.z > 0.0) {
  float hk = max(uFxB.x, uFxC.z), sf = uFxC.z > uFxB.x ? 1.0 : uFxC.x;
  float r = 1.0 - abs(dot(s.N, s.V)), l = fxL(color), ex = 1.0 / max(kitExposure(), 1e-3);
  float scan = sf > 0.5 ? 0.7 + 0.6 * fxN(vKitLocal * 7.0 + vec3(0.0, -kitTime() * 0.8 * uFxC.y, 0.0)) : 0.65 + 0.35 * step(0.5, fract(s.P.y * 90.0 - kitTime() * 1.5 * uFxC.y));
  vec3 h = uHolo * ex * (0.25 + 1.4 * r * r + min(l / ex, 1.5) * 0.6) * scan;
  color = mix(color, h, hk);
}
if (uFxB.z > 0.0) {
  float ex = 1.0 / max(kitExposure(), 1e-3), g = fxH(vec3(floor(gl_FragCoord.xy / 2.0), floor(kitTime() * 24.0 * uFxC.y)));
  float l = fxL(color) / ex; l = floor(clamp(l, 0.0, 2.0) * 6.0 + g) / 6.0;
  color = mix(color, vec3(l * ex), uFxB.z);
}`;

const SLOT = { fade: ['uFxA', 'x'], dissolve: ['uFxA', 'y'], flash: ['uFxA', 'z'], glow: ['uFxA', 'w'], aura: ['uFxA', 'w'],
  hologram: ['uFxB', 'x'], tint: ['uFxB', 'y'], mono: ['uFxB', 'z'], glitch: ['uFxB', 'w'], hologramSoft: ['uFxC', 'x'], shimmer: ['uFxC', 'z'] };
const COL = { flashColor: 'uFlash', glowColor: 'uGlow', auraColor: 'uGlow', hologramColor: 'uHolo', shimmerColor: 'uHolo', dissolveColor: 'uBurn', tintColor: 'uTint' };

/** Sets one effect. Returns false when `n` is not an effect. A colour given for `tint` or `glow` sets both colour and amount. */
export function fxSet(U, n, v, colorOf, gain = {}) {
  if (!U.uFxA) return false;
  if (COL[n]) { const c = colorOf(v); if (c) U[COL[n]].value.setRGB(c[0], c[1], c[2]); return true; }
  if (n === 'hologramStyle') { U.uFxC.value.x = v === 'soft' || v === 'shimmer' ? 1 : 0; return true; }
  const s = SLOT[n]; if (!s) return false;
  if (typeof v !== 'number' && v != null && typeof v !== 'boolean') {
    const c = colorOf(v); if (c && COL[n + 'Color']) U[COL[n + 'Color']].value.setRGB(c[0], c[1], c[2]); v = c ? 1 : 0;
  }
  v = Math.min(1, Math.max(0, +v || 0));
  U[s[0]].value[s[1]] = v * (gain[n] ?? 1);
  return true;
}
