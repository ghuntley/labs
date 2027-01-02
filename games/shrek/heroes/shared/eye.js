// Eyeballs: refracted iris with depth, limbal ring, lid shadow, wet cornea and a steady catchlight.
import * as THREE from '../../vendor/three.module.min.js';
import { patch, sharedUniforms } from './material.js';

const lin = c => new THREE.Color(c);

// o: { iris, iris2, ring, white, pupil, slit, glow, veins }
export function eyeMaterial(R, U, o = {}) {
  const iris = lin(o.iris ?? '#6b4a2a');
  const uni = {
    uFx1: U.uFx1, uFx2: U.uFx2, uFx3: U.uFx3, uTime: sharedUniforms.uTime,
    uIris: { value: iris }, uIris2: { value: o.iris2 ? lin(o.iris2) : iris.clone().lerp(new THREE.Color(1, 0.9, 0.6), 0.35) },
    uRing: { value: o.ring ? lin(o.ring) : iris.clone().multiplyScalar(0.18) }, uWhite: { value: lin(o.white ?? '#e9e0d6') },
    uEye: { value: new THREE.Vector4(o.pupil ?? 0.4, o.slit ?? 0, o.glow ?? 0, o.shade ?? 1) },
    uLid: { value: new THREE.Vector2(0, 0) },
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0 }); mat.name = 'cast_eye';
  const m = patch(R, mat, 'castEye1', uni, sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vE;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
#define cPatched 1
uniform vec3 uIris, uIris2, uRing, uWhite; uniform vec4 uEye, uFx1, uFx2, uFx3; uniform vec2 uLid; uniform float uTime;
varying vec2 vE;
float eh(float n) { return fract(sin(n) * 43758.5453); }
float en(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = i.x + i.y * 57.0; return mix(mix(eh(a), eh(a + 1.0), f.x), mix(eh(a + 57.0), eh(a + 58.0), f.x), f.y); }
`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uFx2.w > 0.001) { float dth = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dth < uFx2.w) discard; }`)
      .replace('#include <color_fragment>', `
vec3 eN = normalize(vNormal), eV = normalize(vViewPosition);
vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vE), s1 = dFdy(vE);
vec3 q1p = cross(q1, eN), q0p = cross(eN, q0);
vec3 eT = q1p * s0.x + q0p * s1.x, eB = q1p * s0.y + q0p * s1.y;
float ed = max(dot(eT, eT), dot(eB, eB)); float es = ed == 0.0 ? 0.0 : inversesqrt(ed); eT *= es; eB *= es;
float r0 = length(vE);
// parallax into the anterior chamber
float depth = 0.35 * (1.0 - smoothstep(0.0, 1.0, r0));
vec2 e = vE - vec2(dot(eV, eT), dot(eV, eB)) / max(dot(eV, eN), 0.35) * depth;
float r = length(e), a = atan(e.y, e.x);
float pup = uEye.x;
vec2 pe = vec2(e.x / mix(1.0, 0.28, uEye.y), e.y / mix(1.0, 1.9, uEye.y));
float pr = length(pe);
float fib = en(vec2(a * 9.0, r * 3.0)) * 0.6 + en(vec2(a * 23.0, r * 5.0)) * 0.4;
float t = clamp((pr - pup) / (1.0 - pup), 0.0, 1.0);
vec3 ic = mix(uIris2, uIris, smoothstep(0.05, 0.55, t + (fib - 0.5) * 0.4));
ic *= 0.65 + 0.7 * fib;
ic = mix(ic, uRing, smoothstep(0.72, 1.0, r0) * 0.85);
ic *= 1.0 - 0.35 * smoothstep(-0.1, 0.9, e.y);
ic += uIris * 0.5 * smoothstep(0.0, 0.9, -e.y) * (1.0 - t * 0.5);   // caustic on the far side
float aa = fwidth(r0) * 1.5 + 0.01;
ic = mix(vec3(0.008), ic, smoothstep(pup - aa, pup + aa * 1.5, pr));
vec3 sc = uWhite * mix(vec3(1.0), vec3(0.95, 0.72, 0.68), smoothstep(1.3, 2.6, r0));
float inIris = 1.0 - smoothstep(0.97 - aa, 1.05 + aa, r0);
vec3 ecol = mix(sc, ic, inIris);
// soft shadow cast by the upper lid and the socket
float lid = 1.0 - smoothstep(0.1, 1.5, vE.y + uLid.y + uLid.x);
float esh = mix(1.0, mix(0.45, 1.0, lid), uEye.w) * mix(1.0, 0.55, smoothstep(1.2, 2.4, r0) * uEye.w);
diffuseColor.rgb = ecol * esh;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += ic * inIris * uEye.z + vec3(1.0, 0.8, 0.4) * uFx2.y * 0.5 + vec3(1.0) * uFx1.w * 0.3;`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.directSpecular *= 1.6 * esh; reflectedLight.indirectSpecular *= 0.8 * esh;
reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, reflectedLight.indirectDiffuse * 1.5 + reflectedLight.directDiffuse, 0.3);
{
  // catchlight fixed to the view so eyes stay alive in any lighting
  vec3 cl = normalize(vec3(-0.35, 0.45, 1.0)); float c1 = smoothstep(0.9955, 0.998, dot(reflect(-eV, normal), cl));
  vec3 cl2 = normalize(vec3(0.5, -0.2, 1.0)); float c2 = smoothstep(0.997, 0.999, dot(reflect(-eV, normal), cl2));
  float amb = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.33)) / max(dot(diffuseColor.rgb, vec3(0.33)), 0.02), 0.15, 1.5);
  reflectedLight.directSpecular += vec3(1.0, 0.98, 0.95) * (c1 * 1.6 + c2 * 0.4) * amb * (1.0 - uLid.x);
}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'if (uFx3.x > 0.001) outgoingLight *= 1.0 - uFx3.x;\n#include <opaque_fragment>');
  });
  m.userData.eye = uni;
  return m;
}
