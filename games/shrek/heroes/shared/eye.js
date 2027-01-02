// Eyeballs: refracted iris with depth, limbal ring, lid shadow, wet cornea and a steady catchlight.
import * as THREE from '../../vendor/three.module.min.js';
import { patch, sharedUniforms } from './material.js';

const lin = c => new THREE.Color(c);

// o: { iris, iris2, ring, white, pupil, slit, glow, veins }
export function eyeMaterial(R, U, o = {}) {
  if (o.v === 2) return eyeMaterial2(R, U, o);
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
vec3 sc = uWhite * mix(vec3(1.0), vec3(0.95, 0.86, 0.82), smoothstep(1.4, 2.8, r0));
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

// Eyes of the sculpted heads. The shadow of the lids stays with the head while the eye turns, and follows the lids.
// o: { iris, iris2, ring, white, size, pupil, lids: [inner x, outer x, top, bottom], tilt, shade, veins, glint, depth }
function eyeMaterial2(R, U, o) {
  const iris = lin(o.iris ?? '#6b4a2a'), L = o.lids || [-0.8, 0.85, 0.4, -0.33];
  const uni = {
    uFx1: U.uFx1, uFx2: U.uFx2, uFx3: U.uFx3, uTime: sharedUniforms.uTime,
    uIris: { value: iris }, uIris2: { value: o.iris2 ? lin(o.iris2) : iris.clone().lerp(new THREE.Color(1, 0.8, 0.5), 0.3) },
    uRing: { value: o.ring ? lin(o.ring) : iris.clone().multiplyScalar(0.15) }, uWhite: { value: lin(o.white ?? '#e4dccf') },
    uFlesh: { value: lin(o.flesh ?? '#c08a78') },
    uEye: { value: new THREE.Vector4(o.pupil ?? 0.36, o.slit ?? 0, o.glow ?? 0, o.shade ?? 1) },
    uLid: { value: new THREE.Vector2(0, 0) },
    uOpen: { value: new THREE.Vector4(...L) },
    uShut: { value: new THREE.Vector4(0, 0, 0, 0) },   // upper and lower lid closure of the left eye, then the right
    uTurn: { value: new THREE.Matrix3() },
    uE2: { value: new THREE.Vector4(o.size ?? 0.5, o.tilt ?? 0, o.glint ?? 1, o.veins ?? 0.3) },
    uE3: { value: new THREE.Vector4(o.depth ?? 1, o.lift ?? 0.25, o.soft ?? 0.3, o.bright ?? 1) },
    uEyeT: { value: o.map || null },
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0 }); mat.name = 'cast_eye';
  const m = patch(R, mat, 'castEye3' + (o.map ? 't' : ''), uni, sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying float vSide; varying vec3 vEV; uniform mat3 uTurn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = normal; vSide = sign(position.x);')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
#ifdef USE_SKINNING
vEV = transpose(mat3(skinMatrix)) * ((inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - transformed);
#else
vEV = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - transformed;
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
#define cPatched 1
${o.map ? '#define E_MAP' : ''}
uniform sampler2D uEyeT;
uniform vec3 uIris, uIris2, uRing, uWhite, uFlesh; uniform vec4 uEye, uFx1, uFx2, uFx3, uOpen, uShut, uE2, uE3; uniform vec2 uLid; uniform mat3 uTurn;
varying vec3 vD; varying float vSide; varying vec3 vEV;
float eh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float en(float x, float per) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(eh(mod(i, per) + per), eh(mod(i + 1.0, per) + per), f); }
`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uFx2.w > 0.001) { float dth = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dth < uFx2.w) discard; }`)
      .replace('#include <color_fragment>', `
vec3 d = normalize(vD), ev = normalize(vEV); float ir = uE2.x, rr = length(d.xy), r0 = rr / ir;
float ang = atan(d.y, d.x) / 6.2832 + 0.5;
// refract through the bulging cornea and meet the iris plane behind it
float cr = ir * 1.5;
vec3 cn = normalize(vec3(d.xy, sqrt(max(cr * cr - rr * rr, 0.04))));
vec3 rd = refract(-ev, normalize(mix(d, cn, 0.7)), 0.727);
float zp = sqrt(1.0 - ir * ir) - 0.22 * ir * uE3.x;
vec2 e = (d.xy + rd.xy * clamp((zp - d.z) / min(rd.z, -0.1), 0.0, 0.5)) / ir;
float r = length(e), pup = uEye.x;
float pr = length(vec2(e.x / mix(1.0, 0.3, uEye.y), e.y / mix(1.0, 1.8, uEye.y)));
float t = clamp((pr - pup) / (1.0 - pup), 0.0, 1.0);
vec3 sc = uWhite * mix(vec3(1.0), vec3(0.93, 0.84, 0.8), smoothstep(ir * 1.1, 1.0, rr));
sc = mix(sc * vec3(0.9, 0.92, 0.97), sc, smoothstep(1.0, 1.3, r0));
#ifdef E_MAP
vec2 qd = e / max(r, 1e-4); qd.x *= vSide;
float tr = pr < pup ? pr / pup * 0.34 : 0.34 + t * 0.66;
vec3 it = texture(uEyeT, 0.5 + qd * tr * 0.25).rgb;
float vein = texture(uEyeT, 0.5 + vec2(d.x * vSide, d.y) / max(rr, 1e-4) * mix(0.5, 1.0, saturate((rr - ir) / (1.0 - ir))) * 0.5).b;
vec3 ic = mix(uIris, uIris2, it.g) * mix(1.0, it.r * 2.0, 0.85);
#else
float vein = smoothstep(0.9, 1.0, en(ang * 60.0 + sin(rr * 25.0 + ang * 40.0) * 0.8, 60.0)) * smoothstep(ir * 1.25, 0.95, rr);
float a = atan(e.y, e.x) / 6.2832 + 0.5;
float fib = en(a * 110.0 + t * 1.5, 110.0) * 0.45 + en(a * 43.0 + t * 3.0, 43.0) * 0.35 + en(a * 190.0, 190.0) * 0.2;
vec3 ic = mix(uIris2, uIris, smoothstep(0.05, 0.6, t + (fib - 0.5) * 0.5)) * (0.6 + 0.8 * fib);
#endif
sc = mix(sc, sc * vec3(0.85, 0.5, 0.48), vein * uE2.w);
ic = mix(ic, uRing, smoothstep(0.74, 1.0, max(r, r0 * 0.98)) * 0.8);
ic *= 1.0 - 0.35 * smoothstep(-0.2, 0.9, e.y);
ic += uIris * 0.45 * smoothstep(0.1, -0.9, e.y) * (1.0 - t * 0.6);
float aa = fwidth(r0) * 1.2 + 0.015;
ic = mix(vec3(0.006), ic, smoothstep(pup - aa, pup + aa * 1.5, pr));
float inIris = (1.0 - smoothstep(0.93 - aa, 1.05 + aa, r0)) * step(0.0, d.z);
// where this point lies between the lids
vec3 hd = uTurn * d; hd.x *= vSide;
vec2 shut = vSide > 0.0 ? uShut.xy : uShut.zw;
float u = clamp((hd.x - uOpen.x) / (uOpen.y - uOpen.x), 0.0, 1.0), arc = pow(max(sin(u * 3.14159), 0.0), 0.75);
float mid = (hd.x - (uOpen.x + uOpen.y) * 0.5) * uE2.y;
float top = mid + (uOpen.z - mid) * arc, bot = mid + (uOpen.w - mid) * arc, meet = mix(bot, top, 0.25);
float top2 = mix(top, meet, shut.x), bot2 = mix(bot, meet, shut.y);
float fromTop = top2 - hd.y, fromBot = hd.y - bot2;
float occ = mix(0.3, 1.0, smoothstep(-0.02, uE3.z, fromTop)) * mix(0.65, 1.0, smoothstep(0.0, 0.14, fromBot)) * mix(0.55, 1.0, smoothstep(0.0, 0.3, min(u, 1.0 - u)));
occ = mix(1.0, occ, uEye.w);
sc = mix(sc, uFlesh, (1.0 - smoothstep(0.02, 0.12, u)) * 0.6);
vec3 ecol = mix(sc, ic, inIris) * uE3.w;
ecol = mix(ecol, ecol * mix(vec3(1.0), uFlesh * 1.6, 0.5), (1.0 - occ) * (1.0 - inIris));
diffuseColor.rgb = ecol;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += ic * inIris * uEye.z + vec3(1.0, 0.8, 0.4) * uFx2.y * 0.5 + vec3(1.0) * uFx1.w * 0.3;`)
      .replace('#include <lights_fragment_begin>', `#ifdef GFX
gOcc = occ; gCharK = 0.6;
#endif
#include <lights_fragment_begin>`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{
  vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float lum = dot(lit, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 0.03);
  // eyes gather light from all round, so they never go fully dark on the shaded side
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (uE3.y * 0.25 * clamp(lum, 0.2, 1.0)) + reflectedLight.indirectDiffuse * 0.3;
  reflectedLight.directDiffuse *= occ * 0.85; reflectedLight.indirectDiffuse *= occ;
  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(4.0)) * occ; reflectedLight.indirectSpecular *= mix(0.2, 1.2, occ);
  vec2 c1 = (normal.xy - vec2(-0.26, 0.3)) * vec2(1.0, 1.2), c2 = normal.xy - vec2(0.3, -0.2);
  float k1 = smoothstep(0.11, 0.06, length(c1)), k2 = smoothstep(0.06, 0.03, length(c2));
  totalEmissiveRadiance += vec3(1.0, 0.98, 0.95) * (k1 * 1.4 + k2 * 0.35) * uE2.z * clamp(lum * 1.5, 0.1, 1.4) * (0.4 + 0.6 * occ) * step(0.3, normal.z);
  // the meniscus of tears along the lower lid
  float tw = max(0.03, fwidth(fromBot) * 1.5);
  float tear = (1.0 - smoothstep(0.0, tw, abs(fromBot - 0.035))) * (0.03 / tw) * smoothstep(0.1, 0.3, min(u, 1.0 - u)) * (0.6 + 0.4 * sin(u * 23.0 + vSide * 2.0) * sin(u * 9.0));
  totalEmissiveRadiance += vec3(1.0, 0.97, 0.95) * tear * 0.35 * clamp(lum * 1.5, 0.05, 1.2);
}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'if (uFx3.x > 0.001) outgoingLight *= 1.0 - uFx3.x;\n#include <opaque_fragment>');
  });
  m.userData.eye = uni;
  return m;
}

const m4 = new THREE.Matrix4();
export function driveEyes(mat, bone, W) {
  const u = mat?.userData.eye; if (!u?.uTurn || !bone) return;
  u.uTurn.value.setFromMatrix4(m4.makeRotationFromQuaternion(bone.quaternion));
  const g = k => W[k] || 0;
  const up = s => Math.max(-0.6, Math.min(1, g('blink' + s) + g('squint' + s) * 0.2 - g('wide' + s) * 0.4 + g('lookDown') * 0.45 - g('lookUp') * 0.35 + g('browDown' + s) * 0.12));
  const lo = s => Math.max(-0.6, Math.min(1, g('blink' + s) + g('squint' + s) * 0.55 + g('cheek' + s) * 0.3 - g('wide' + s) * 0.3));
  u.uShut.value.set(up('L'), lo('L'), up('R'), lo('R'));
}
