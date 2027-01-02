// How the light of the world reaches a figure. Every material worn by a character goes through lightFigure(),
// so that baked light, shadowed lamps and the light set for a shot reach skin, hair and cloth alike.
//
// The contract for a figure's shader:
//   - Direct light arrives through RE_Direct. Wrap it (as skin does) to shape how a surface answers each lamp.
//   - Before the lights, set `figAO` (0..1, occlusion of the surface) and `figRim` (0..1, how much rim light it takes).
//   - `figWorld()` gives the world position, `figIrradiance()` the light arriving from the surroundings (irradiance).
//   - Uniforms on hand: uTime, uFrame, uWet, uWear (y = 1 indoors), uSunDir, uSunCol.
import * as THREE from './three.js';
import { G, VOL_PARS, IND_PARS, INDIRECT, RIG_PARS, RIG_SKIN, SHAPE } from './materials.js';

const U = v => ({ value: v });
// Shared by every figure. uRim, uRim2: edge light from either side. uFill: a floor under the light. uFillK: gain on baked light.
export const figLight = { uRim: U(new THREE.Color(0, 0, 0)), uRim2: U(new THREE.Color(0, 0, 0)), uFill: U(new THREE.Color(0, 0, 0)), uFillK: U(0.5), uKey: U(0) };

const VPARS = `${VOL_PARS}
uniform vec4 uWear; uniform vec3 uBake, uBake2; uniform float uFillK;
varying vec3 vAW; varying vec3 vAE; varying vec3 vAL;`;
const VERT = `vAW = (modelMatrix * vec4(transformed, 1.0)).xyz; vAE = vec3(0.0); vAL = vec3(0.0, 0.5, 0.0);
if (uWear.w > 0.5) { vec3 q = volAt(vAW + inverseTransformDirection(transformedNormal, viewMatrix) * 0.15); vec2 e = texture(tVol, q).xy;
  vAE = (uBake * e.x + uBake2 * e.y) * uFillK; vAL = texture(tDir, q).xyz * 2.0 - 1.0; }`;
const FPARS = `${RIG_PARS}
uniform vec3 uRim, uRim2, uFill, uSunDir, uSunCol; uniform vec4 uWear; uniform float uKey, uAmb, uWet, uFrame, uTime;
varying vec3 vAW; varying vec3 vAE; varying vec3 vAL;
float figAO = 1.0, figRim = 1.0;
vec3 figWorld(){ return vAW; }
vec3 figIrradiance(){ return vAE + uFill * PI; }`;
const LIGHT = `vec3 gP = vAW; vec3 gL = vAL; float gAO = figAO;
vec3 gE = vAE + uFill * PI * (uWear.y > 0.5 ? 1.0 : 0.0);
{ vec3 gE0 = gE; ${SHAPE} gE = mix(gE0, gE, 0.5); }
${INDIRECT}
#include <lights_fragment_end>
${RIG_SKIN}
// a soft key from beside the lens, so that faces read in a dim room; it fades where the room is bright enough
if (uKey > 0.0) { float kk = saturate(dot(normal, normalize(vec3(-0.45, 0.5, 0.75))) * 0.7 + 0.3);
  vec3 kl = gE * RECIPROCAL_PI + uFill; float kn = 1.0 / (1.0 + dot(kl, vec3(0.3, 0.6, 0.1)) * 4.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (kl * 0.8 + 0.02) * kn * kk * uKey; }
{ float fr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * figRim;
  if (uWear.y < 0.5) reflectedLight.indirectDiffuse += diffuseColor.rgb * uFill * (0.6 + 0.4 * normal.y);
  // rim: strongest on the side the key light comes from
  vec3 wN = inverseTransformDirection(normal, viewMatrix); float side = uWear.y > 0.5 ? 0.5 + 0.8 * saturate(dot(wN, vAL) + 0.3) : 1.0;
  // the second rim comes from the other side of the frame
  vec3 rim = uRim * (0.5 + 0.5 * saturate(0.5 - normal.x)) + uRim2 * saturate(normal.x * 1.2 + 0.1);
  reflectedLight.indirectDiffuse += rim * fr * side * (0.35 + diffuseColor.rgb) + gE * RECIPROCAL_PI * fr * fr * 0.3 * side * (0.3 + diffuseColor.rgb); }`;

// Call inside onBeforeCompile of a MeshStandardMaterial or MeshPhysicalMaterial worn by a figure, before any edits of your own.
// `after` is GLSL run once all light is gathered, with gP, gE, gL and gAO in scope.
export function lightFigure(s, after = '') {
  Object.assign(s.uniforms, G, figLight);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VPARS}\n`).replace('#include <project_vertex>', `#include <project_vertex>\n${VERT}\n`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FPARS}\n`)
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${IND_PARS}\n`)
    .replace('#include <lights_fragment_end>', `${LIGHT}\n${after}\n`);
  return s;
}
