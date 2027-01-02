// Materials for see-through parts: glass (lenses, visors) and fairy wings.
// Part extras: { color, color2, opacity, glow }. Wing uv: x from root to tip, y across the wing.
import * as THREE from '../../vendor/three.module.min.js';
import { LIGHT } from './shade.js';

const PARS = /* glsl */`
uniform vec3 xCol, xCol2, uGlow, uMorph; uniform vec4 xP, uFxA, uFxC, uFxD; uniform float uTime;
varying vec2 xUv;
float xH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 xCell(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = vec2(xH(i + g), xH(i + g + 17.0)); float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return vec2(a, b - a);
}
`;
const WING = /* glsl */`
vec2 w = xUv; float across = abs(w.y - 0.5) * 2.0;
vec2 cell = xCell(vec2(w.x * 7.0, w.y * 3.5 + w.x * 1.5));
float vein = 1.0 - smoothstep(0.02, 0.09, cell.y);
float spar = (1.0 - smoothstep(0.0, 0.035, abs(w.y - 0.5 - sin(w.x * 3.0) * 0.05))) * (1.0 - w.x * 0.6);
float edge = smoothstep(0.72, 1.0, max(across, w.x * 1.02));
float lines = max(max(vein * 0.7, spar), edge);
vec3 xEm = vec3(0.0);
diffuseColor.rgb = mix(xCol, xCol2, clamp(w.x * 0.8 + across * 0.3, 0.0, 1.0));
diffuseColor.a = clamp(xP.x + lines * 0.45 + (1.0 - w.x) * 0.15, 0.0, 0.95);
vec2 gq = w * vec2(60.0, 30.0); float gh = xH(floor(gq));
float glint = step(0.93, gh) * pow(max(0.0, sin(uTime * 4.0 + gh * 90.0)), 8.0) * smoothstep(0.5, 0.1, length(fract(gq) - 0.5));
xEm = diffuseColor.rgb * (xP.y * (0.4 + lines) + glint * 3.0);
`;
const GLASS = /* glsl */`
vec3 xEm = vec3(0.0);
diffuseColor.rgb = xCol; diffuseColor.a = xP.x;
`;
const POST = /* glsl */`
{
  float fr = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 2.5);
  #ifdef X_WING
  vec3 irid = 0.5 + 0.5 * cos(6.283 * (fr * 1.2 + xUv.x * 0.8 + vec3(0.0, 0.33, 0.67)));
  totalEmissiveRadiance += xEm + irid * xCol2 * (0.12 + fr * 0.5) * xP.y * 2.0;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.15;
  #else
  diffuseColor.a = clamp(diffuseColor.a + fr * 0.5, 0.0, 1.0);
  float streak = smoothstep(0.08, 0.0, abs(xUv.x + xUv.y * 0.6 - 0.7)) * 0.5 + smoothstep(0.03, 0.0, abs(xUv.x + xUv.y * 0.6 - 0.95)) * 0.3;
  totalEmissiveRadiance += vec3(1.0) * streak * 0.25; diffuseColor.a = clamp(diffuseColor.a + streak * 0.2, 0.0, 1.0);
  #endif
  totalEmissiveRadiance += uGlow * uFxA.x * (0.4 + fr) + vec3(1.0) * uFxC.x * 0.6 + uMorph * uFxA.z * 1.5;
  diffuseColor.a = max(diffuseColor.a, max(uFxA.z, uFxA.x * 0.5));
  if (uFxC.w > 0.0) { reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, vec3(0.8, 0.55, 0.2), uFxC.w); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(0.5, 0.35, 0.12), uFxC.w); diffuseColor.a = mix(diffuseColor.a, 1.0, uFxC.w); }
  if (uFxC.y > 0.0) { totalEmissiveRadiance += vec3(0.35, 0.6, 1.0) * uFxC.y * (0.2 + fr); diffuseColor.a *= 1.0 - uFxC.y * 0.5; }
  if (uFxD.x > 0.0) { float k = 1.0 - uFxD.x * 0.97; reflectedLight.directDiffuse *= k; reflectedLight.indirectDiffuse *= k; reflectedLight.directSpecular *= k; reflectedLight.indirectSpecular *= k; totalEmissiveRadiance *= k; }
  float gone = max(uFxA.w, uFxD.y);
  if (gone > 0.0 && xH(floor(xUv * 24.0)) < gone * 1.1) discard;
}
`;

export function extraMaterial(g, U, def, lib) {
  const ex = g.ex || {}, wing = g.kind === 'wing';
  const m = new THREE.MeshStandardMaterial({ roughness: wing ? 0.35 : 0.06, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.name = 'cast_' + g.kind; m.forceSinglePass = true;
  const u = {
    xCol: { value: new THREE.Color(ex.color || (wing ? '#bfe0ff' : '#c8e0f0')) }, xCol2: { value: new THREE.Color(ex.color2 || '#e0c8ff') },
    xP: { value: new THREE.Vector4(ex.opacity ?? (wing ? 0.3 : 0.12), ex.glow ?? 0.35, 0, 0) }, uTime: LIGHT.uTime,
    uFxA: U.uFxA, uFxC: U.uFxC, uFxD: U.uFxD, uGlow: U.uGlow, uMorph: U.uMorph,
  };
  m.defines = { ...(m.defines || {}) }; if (wing) m.defines.X_WING = '';
  Object.assign(m.userData, { cast: u, clear: true, character: true, castPost: POST });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 xUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nxUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', wing ? WING : GLASS).replace('#include <aomap_fragment>', m.userData.hosted ? '#include <aomap_fragment>\n' : POST);
  };
  m.customProgramCacheKey = () => 'castx1' + (wing ? 'w' : 'g') + (m.userData.hosted ? 'h' : '');
  return m;
}
