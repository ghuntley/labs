// Whole-figure effects shared by the cloth and hair families: fade, dissolve, flash, glow, hologram, shimmer, tint, mono, glitch.
// The formulas follow cast's (runtime/cast/gl/glsl.js) so that skin and clothing change together.
import * as THREE from '../../three.gl.js';

export const fxUniforms = () => ({
  uFxA: { value: new THREE.Vector4(0, 0, 0, 0) },   // fade, dissolve, flash, glow
  uFxB: { value: new THREE.Vector4(0, 0, 0, 0) },   // hologram, tint, mono, glitch
  uFxC: { value: new THREE.Vector4(0, 1, 0, 0) },   // soft hologram, comfort, shimmer, 0
  uFxD: { value: new THREE.Vector4(1.75, 0.37, 0, 0) },   // figure height, seed
  uFlash: { value: new THREE.Color(1, 0.9, 0.8) }, uGlow: { value: new THREE.Color(1, 0.55, 0.2) },
  uHolo: { value: new THREE.Color(0.3, 0.7, 1) }, uShim: { value: new THREE.Color(0.75, 0.8, 1) },
  uBurn: { value: new THREE.Color(1, 0.5, 0.15) }, uTint: { value: new THREE.Color(1, 1, 1) },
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
uniform vec4 uFxA; uniform vec4 uFxB; uniform vec4 uFxC; uniform vec4 uFxD;
uniform vec3 uFlash; uniform vec3 uGlow; uniform vec3 uHolo; uniform vec3 uShim; uniform vec3 uBurn; uniform vec3 uTint;
float fxCut = 0.0, fxVeil = 0.0, fxY = 0.0;
float fxH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fxN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fxH(i), fxH(i + vec3(1, 0, 0)), f.x), mix(fxH(i + vec3(0, 1, 0)), fxH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fxH(i + vec3(0, 0, 1)), fxH(i + vec3(1, 0, 1)), f.x), mix(fxH(i + vec3(0, 1, 1)), fxH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fxL(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float fxSoft() { return max(uFxC.z, uFxC.x * uFxB.x); }
// Cuts the surface for the effects. P is in the figure's own space.
void fxSurface(inout KitSurface s, vec3 P) {
  fxY = P.y;
  if (uFxB.y > 0.0) s.albedo = mix(s.albedo, uTint * (0.25 + 1.6 * fxL(s.albedo)), uFxB.y);
  if (uFxA.y > 0.0) {
    vec3 q = P + uFxD.y;
    float f = fxN(q * 7.0) * 0.55 + fxN(q * 23.0) * 0.2 + (1.0 - P.y / uFxD.x) * 0.25;
    float e = uFxA.y * 1.15 - 0.05;
    if (f < e) discard;
    fxCut = smoothstep(e + 0.05, e, f);
  }
  if (uFxA.x > 0.0 && uFxA.x > kitNoise()) discard;
  float sh = fxSoft();
  if (sh > 0.0) {
    float t = kitTime() * uFxC.y;
    vec3 q = P * 3.5 + vec3(uFxD.y, -t * 0.25, t * 0.1);
    fxVeil = fxN(q) * 0.65 + fxN(q * 2.7 + 3.1) * 0.35;
    float edge = 1.0 - abs(dot(s.Ng, s.V));
    float thin = sh * (0.15 + 0.55 * edge * edge + 0.5 * smoothstep(0.35, 0.75, fxVeil)) * smoothstep(uFxD.x * 0.9, uFxD.x * 0.2, P.y * 0.8 + 0.3);
    if (thin > 0.25 + 0.75 * kitNoise()) discard;
  }
}`;

export const FX_OUT = /* glsl */`
if (dot(uFxA, vec4(1.0)) + dot(uFxB, vec4(1.0)) + uFxC.z > 0.0) {
  float fr = 1.0 - clamp(dot(s.Ng, s.V), 0.0, 1.0), kx = max(kitExposure(), 0.02), ex = 1.0 / kx;
  float hk = uFxB.x * (1.0 - uFxC.x), sh = fxSoft();
  if (hk > 0.0) {
    float scan = 0.8 + 0.2 * sin(fxY * 500.0 - kitTime() * uFxC.y * 4.0);
    color = mix(color, uHolo * (0.12 + 1.6 * fr * fr + 0.5 * min(fxL(color) * kx, 1.0)) * scan * ex, hk);
  }
  if (sh > 0.0) {
    float l = min(fxL(color) * kx, 1.5);
    vec3 pearl = (uFxC.z > 0.0 ? uShim : uHolo) * (0.85 + 0.3 * cos(6.2832 * (fxVeil * 1.5 + fr + vec3(0.0, 0.33, 0.67))) * 0.5);
    vec3 h = pearl * (0.10 + 0.7 * l + 0.9 * fr * fr) * (0.75 + 0.5 * fxVeil) * ex;
    color = mix(color, mix(h, color * pearl * 1.3, 0.25), sh * 0.9);
  }
  if (uFxA.w > 0.0) color += uGlow * uFxA.w * (0.05 + 1.3 * fr * fr * fr + 0.2 * fr) * ex;
  color += uBurn * fxCut * 4.0 * ex;
  color += uFlash * uFxA.z * (0.25 + 0.8 * fr) * ex;
  if (uFxB.z > 0.0) {
    float g = fxH(vec3(floor(gl_FragCoord.xy / 2.0), floor(kitTime() * 24.0 * uFxC.y)));
    float l = floor(clamp(fxL(color) * kx, 0.0, 2.0) * 6.0 + g) / 6.0;
    color = mix(color, vec3(l * ex), uFxB.z);
  }
}`;

const SLOT = { fade: ['uFxA', 'x'], dissolve: ['uFxA', 'y'], flash: ['uFxA', 'z'], glow: ['uFxA', 'w'], aura: ['uFxA', 'w'],
  hologram: ['uFxB', 'x'], tint: ['uFxB', 'y'], mono: ['uFxB', 'z'], glitch: ['uFxB', 'w'], hologramSoft: ['uFxC', 'x'], shimmer: ['uFxC', 'z'] };
const COL = { flashColor: 'uFlash', glowColor: 'uGlow', auraColor: 'uGlow', hologramColor: 'uHolo', shimmerColor: 'uShim', dissolveColor: 'uBurn', tintColor: 'uTint' };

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

/** The per-figure uniforms of a cast figure, when it has them. */
export function castUniforms(fig) {
  if (!fig?.cast || !fig.parts) return null;
  for (const k in fig.parts) { const kit = fig.parts[k].material?.userData?.kit, U = kit?.cast && kit.uniforms; if (U?.cGain && U.cFillC && U.cRimC && U.cS2) return U; }
  return null;
}
/** Lines effects up with those of the figure's skin. */
export function fxAdopt(U, fig) {
  if (!U?.uFxD || !fig) return;
  const C = castUniforms(fig);
  if (C) U.uFxD.value.set(C.cS2.value.z, C.cS2.value.w, 0, 0); else U.uFxD.value.x = fig.height || 1.75;
}
