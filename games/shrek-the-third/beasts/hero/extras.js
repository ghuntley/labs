// Materials for see-through parts: glass (lenses, visors) and fairy wings.
// Part extras: { color, color2, opacity, glow }. Wing uv: x from root to tip, y across the wing.
import * as THREE from '../../vendor/three.module.min.js';
import { LIGHT, host, sub } from './shade.js';

const PARS = /* glsl */`
uniform vec3 xCol, xCol2, uGlow; uniform vec4 xP, uFxA, uFxC; uniform float uCTime;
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
float glint = step(0.93, gh) * pow(max(0.0, sin(uCTime * 4.0 + gh * 90.0)), 8.0) * smoothstep(0.5, 0.1, length(fract(gq) - 0.5));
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
  totalEmissiveRadiance += uGlow * uFxA.x * (0.4 + fr) + vec3(1.0) * uFxC.x * 0.6 + vec3(0.6, 0.4, 1.0) * uFxA.z * 0.8;
  if (uFxC.y > 0.0) { totalEmissiveRadiance += vec3(0.3, 0.55, 0.8) * uFxC.y * (0.2 + fr); diffuseColor.a *= 1.0 - uFxC.y * 0.5; }
}
`;

export function extraMaterial(g, U, def, lib) {
  const ex = g.ex || {}, wing = g.kind === 'wing';
  const m = new THREE.MeshStandardMaterial({ roughness: wing ? 0.35 : 0.06, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.name = 'cast_' + g.kind; m.forceSinglePass = true;
  const u = {
    xCol: { value: new THREE.Color(ex.color || (wing ? '#bfe0ff' : '#c8e0f0')) }, xCol2: { value: new THREE.Color(ex.color2 || '#e0c8ff') },
    xP: { value: new THREE.Vector4(ex.opacity ?? (wing ? 0.3 : 0.12), ex.glow ?? 0.35, 0, 0) }, uCTime: LIGHT.uCTime,
    uFxA: U.uFxA, uFxC: U.uFxC, uGlow: U.uGlow,
  };
  m.defines = { ...(m.defines || {}) }; if (wing) m.defines.X_WING = '';
  return host(lib.R, m, u, wing ? 'w' : 'g', (sh, hosted) => {
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = sub(v, '#include <common>', '#include <common>\nvarying vec2 xUv;'); v = sub(v, '#include <begin_vertex>', '#include <begin_vertex>\nxUv = uv;');
    f = sub(f, '#include <common>', '#include <common>\n' + PARS); f = sub(f, '#include <color_fragment>', wing ? WING : GLASS);
    f = hosted ? sub(f, '#include <opaque_fragment>', POST + '#include <opaque_fragment>') : sub(f, '#include <aomap_fragment>', POST);
    sh.vertexShader = v; sh.fragmentShader = f;
  }, { rim: 0.3, fill: 0.5 });
}
