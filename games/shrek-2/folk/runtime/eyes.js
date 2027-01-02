// Eyeballs: refracted iris with fibres and a dilating pupil, wet cornea, catchlights, lid shadow.
import * as THREE from '../../vendor/three.module.min.js';
import { LIGHT } from './shade.js';

const geos = {};
// One or two eyeballs in a single geometry; aSide tells them apart.
export function eyeGeometry(low, pair) {
  const key = (low ? 'l' : 'h') + (pair ? 2 : 1); if (geos[key]) return geos[key];
  const g = ball(low), n = g.attributes.position.count;
  if (!pair) { g.setAttribute('aSide', new THREE.BufferAttribute(new Float32Array(n), 1)); return (geos[key] = g); }
  const o = new THREE.BufferGeometry(), cat = (a, T) => { const r = new T(a.length * 2); r.set(a); r.set(a, a.length); return r; };
  for (const k of ['position', 'normal']) o.setAttribute(k, new THREE.BufferAttribute(cat(g.attributes[k].array, Float32Array), 3));
  const s = new Float32Array(n * 2); s.fill(1, n); o.setAttribute('aSide', new THREE.BufferAttribute(s, 1));
  const I = g.index.array, J = cat(I, Uint16Array); for (let i = 0; i < I.length; i++) J[I.length + i] += n; o.setIndex(new THREE.BufferAttribute(J, 1));
  return (geos[key] = o);
}
function ball(low) {
  // sphere looking down +Z, denser at the front
  const g = new THREE.SphereGeometry(1, low ? 12 : 22, low ? 8 : 14); g.rotateX(Math.PI / 2);
  const p = g.attributes.position, nr = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const a = Math.acos(THREE.MathUtils.clamp(v.z, -1, 1)), b = Math.pow(a / Math.PI, 1.5) * Math.PI * 0.82, r = Math.hypot(v.x, v.y) || 1;
    const bulge = 1 + 0.06 * Math.max(0, 1 - (b / 0.6) ** 2);
    v.set(v.x / r * Math.sin(b), v.y / r * Math.sin(b), Math.cos(b));
    p.setXYZ(i, v.x * bulge, v.y * bulge, v.z * bulge); nr.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  return g;
}

const PARS = /* glsl */`
uniform vec3 uIris, uIris2, uSclera, uRim, uFill; uniform vec4 uEye; uniform vec4 uLid; uniform vec4 uFxC, uFxD, uFxA; uniform vec3 uGlow, uMorph; uniform float uTime; uniform vec4 uOpen;
varying vec3 vEye; varying vec3 vEyeV; varying vec4 vEyeH; varying vec3 vEyeX; varying vec3 vEyeY;
float eH(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float eN(float x, float per) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(eH(mod(i, per)), eH(mod(i + 1.0, per)), f); }
`;
// uEye: iris angular radius (sine), pupil 0..1, slit 0..1, glow.  uLid: upper shadow, lower shadow, wet, seed
// uOpen: true lid margins (upper, lower; sine of elevation), half width, side (+1 left eye). Zero width keeps the plain shading.
const MAIN = /* glsl */`
vec3 d = normalize(vEye); vec3 vv = normalize(vEyeV);
float ir = uEye.x;
// sclera
float rr = length(d.xy);
vec3 scl = uSclera * mix(vec3(1.0), vec3(0.93, 0.72, 0.68), smoothstep(ir, 1.0, rr) * 0.8 + (1.0 - smoothstep(-0.2, 0.5, d.z)) * 0.2);
scl *= 1.0 - 0.12 * smoothstep(ir * 1.5, ir, rr);
float vein = smoothstep(0.93, 1.0, eN(atan(d.y, d.x) * 9.0 + sin(rr * 30.0) * 0.4, 400.0)) * smoothstep(ir * 1.2, 1.0, rr);
scl = mix(scl, vec3(0.75, 0.3, 0.28), vein * 0.25);
// refract into the iris plane
vec3 rd = refract(-vv, d, 0.72);
float depth = 0.16 * ir / 0.5;
vec2 ip = d.xy + rd.xy / max(-rd.z, 0.35) * depth * (1.0 - smoothstep(0.0, ir, rr) * 0.7);
float r = length(ip) / ir; float ang = atan(ip.y, ip.x) / 6.2832 + 0.5;
float front = step(0.0, d.z);
float inIris = (1.0 - smoothstep(0.94, 1.04, rr / ir)) * front;
// pupil
vec2 pp = ip / ir; float sl = uEye.z; float pr = mix(0.22, 0.72, uEye.y);
vec2 pq = vec2(pp.x / mix(1.0, 0.38, sl), pp.y / mix(1.0, 1.25, sl));
float pd = length(pq) / pr;
float pupil = 1.0 - smoothstep(0.9, 1.08, pd);
float t = clamp((length(pp) - pr * 0.8) / (1.0 - pr * 0.8), 0.0, 1.0);
float fib = eN(ang * 90.0 + uLid.w, 90.0) * 0.5 + eN(ang * 37.0 + t * 2.0, 37.0) * 0.3 + eN(ang * 160.0, 160.0) * 0.2;
vec3 ic = mix(uIris2, uIris, smoothstep(0.1, 0.65, t + (fib - 0.5) * 0.5));
ic *= 0.55 + 0.9 * fib;
ic *= 1.0 + 0.5 * smoothstep(0.25, 0.0, abs(t - 0.28 + (fib - 0.5) * 0.2));
float crypt = eN(ang * 23.0 + t * 5.0 + uLid.w, 23.0);
ic *= 0.85 + 0.3 * crypt;
ic *= 1.0 - 0.25 * smoothstep(1.4, 1.0, pd);                          // dark collar around the pupil
ic = mix(ic, uIris * 0.15, smoothstep(0.76, 1.0, rr / ir));           // limbal ring
ic += uIris * 0.6 * smoothstep(0.2, -0.8, pp.y) * (1.0 - t * 0.5);    // caustic glow opposite the key light
ic = mix(ic, vec3(0.012, 0.008, 0.008), pupil);
diffuseColor.rgb = mix(scl, ic, inIris);
`;
// The cornea is a tighter dome over the iris, so reflections curve across it.
const CORNEA = /* glsl */`
vec3 eBall = normal;
{
  float dome = (1.0 - smoothstep(0.75, 1.15, rr / ir)) * front;
  normal = normalize(normal + (vEyeX * d.x + vEyeY * d.y) * 0.55 * dome);
}
`;
const POST = /* glsl */`
{
  // shadow cast by the lids, in head space
  vec3 hn = normalize(vEyeH.xyz);
  float occ = (1.0 - smoothstep(uLid.x - 0.45, uLid.x + 0.05, hn.y)) * (1.0 - 0.6 * smoothstep(uLid.y - 0.4, uLid.y + 0.05, -hn.y));
  occ *= 1.0 - 0.5 * smoothstep(0.55, 0.95, abs(hn.x));
  float wetl = 0.0;
  if (uOpen.z > 0.0) {
    // occlusion that follows the almond between the lids: deepest under the upper lid and in the corners
    float ax = clamp(hn.x / uOpen.z, -1.0, 1.0), arc = sqrt(max(0.0, 1.0 - ax * ax));
    float top = uOpen.x * arc, bot = -uOpen.y * arc;
    float du = (top - hn.y) / max(uOpen.x + uOpen.y, 0.2), dl = (hn.y - bot) / max(uOpen.x + uOpen.y, 0.2);
    occ = mix(0.25, 1.0, smoothstep(-0.05, 0.36, du)) * mix(0.65, 1.0, smoothstep(-0.02, 0.14, dl));
    occ *= 1.0 - 0.45 * smoothstep(0.6, 1.05, abs(hn.x / uOpen.z));
    wetl = smoothstep(0.10, 0.02, dl) * smoothstep(-0.05, 0.02, dl) * (1.0 - smoothstep(0.5, 0.9, abs(ax)));
    // the inner corner turns pink toward the caruncle
    float inner = smoothstep(0.55, 1.0, -hn.x * vEyeH.w / uOpen.z);
    reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(1.0, 0.62, 0.58), inner); reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.0, 0.62, 0.58), inner);
  }
  occ = clamp(occ, 0.0, 1.0);
  reflectedLight.directDiffuse *= mix(0.25, 0.85, occ); reflectedLight.indirectDiffuse *= mix(0.3, 1.0, occ);
  reflectedLight.directSpecular *= occ * 1.5; reflectedLight.indirectSpecular *= mix(0.15, 1.3, occ);
  reflectedLight.indirectDiffuse += uFill * 2.0 * diffuseColor.rgb * occ;
  float lum = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 0.03);
  // catchlights fixed to the view so eyes always look alive
  vec3 n = normalize(mix(eBall, normal, 0.5)); vec2 c1 = n.xy - vec2(-0.30, 0.36), c2 = n.xy - vec2(0.32, -0.22);
  float big = uLid.z;
  float k1 = smoothstep(0.13 + big * 0.12, 0.07 + big * 0.08, length(c1 * vec2(1.0, 1.25)));
  float k2 = smoothstep(0.07 + big * 0.06, 0.03, length(c2));
  totalEmissiveRadiance += vec3(1.0, 0.98, 0.95) * (k1 * 1.5 + k2 * 0.5) * clamp(lum * 1.6, 0.12, 1.6) * (0.35 + 0.65 * occ) * step(0.3, n.z);
  {
    // a broad, dim reflection of the surroundings in the wet cornea
    vec3 rf = reflect(-normalize(vViewPosition), normal); float fr = 0.03 + 0.97 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0);
    float sky = smoothstep(-0.1, 0.7, rf.y) * (0.6 + 0.4 * smoothstep(0.2, 0.5, abs(rf.x)));
    totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * sky * (fr * 0.25 + 0.008) * clamp(lum, 0.05, 1.2) * occ * inIris;
  }
  totalEmissiveRadiance += vec3(1.0, 0.97, 0.95) * wetl * 0.10 * clamp(lum * 1.6, 0.1, 1.4) * (0.6 + 0.4 * sin(hn.x * 23.0 + uLid.w));
  totalEmissiveRadiance += diffuseColor.rgb * uEye.w;
  if (uFxD.x > 0.0) { totalEmissiveRadiance += (diffuseColor.rgb * 0.9 + k1) * uFxD.x * mix(0.4, 1.0, occ) * (inIris > 0.5 ? 1.6 : 0.8); }
  totalEmissiveRadiance += vec3(1.0) * uFxC.x * 0.5 + uGlow * uFxA.x * 0.4 + uMorph * uFxA.z * uFxA.z * 2.0;
  if (uFxC.w > 0.0) { reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, reflectedLight.directDiffuse * vec3(1.0, 0.75, 0.3), uFxC.w); }
  if (uFxC.y > 0.0) { totalEmissiveRadiance += vec3(0.4, 0.7, 1.0) * uFxC.y; diffuseColor.a = 1.0 - uFxC.y * 0.5; }
  if (uFxA.w > 0.6 || uFxD.y > 0.6) discard;
}
`;

// spec: { iris, iris2, sclera, size (0..1 of radius), pupil, slit, glow }
export function eyeMaterial(spec, U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0 });
  m.name = 'folk_eye';
  const c = new THREE.Color(spec.iris || '#6a4a2a');
  const u = {
    uIris: { value: c }, uIris2: { value: new THREE.Color(spec.iris2 || c.clone().lerp(new THREE.Color('#c8a060'), 0.35)) }, uSclera: { value: new THREE.Color(spec.sclera || '#e8e0d6') },
    uEye: { value: new THREE.Vector4(spec.size || 0.5, spec.pupil ?? 0.35, spec.slit || 0, spec.glow || 0) },
    uLid: { value: new THREE.Vector4(spec.lidTop ?? 0.42, spec.lidBot ?? 0.5, 0, (spec.seed || 3) % 10) },
    uOpen: { value: new THREE.Vector4(0, 0, spec.open ? spec.open[2] : 0, spec.side || 1) },
    uEyeM: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uEyeP: { value: [new THREE.Matrix3(), new THREE.Matrix3()] }, uRim: LIGHT.uRim, uFill: LIGHT.uFill, uTime: LIGHT.uTime,
    uFxA: U.uFxA, uFxC: U.uFxC, uFxD: U.uFxD, uGlow: U.uGlow, uMorph: U.uMorph,
  };
  m.userData.cast = u; m.userData.character = true; m.userData.castPost = POST; m.userData.eye = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    // both eyes hang in head space; uEyeM places and turns each
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSide; uniform mat4 uEyeM[2]; uniform mat3 uEyeP[2]; varying vec3 vEye; varying vec3 vEyeV; varying vec4 vEyeH; varying vec3 vEyeX; varying vec3 vEyeY;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 eM = aSide > 0.5 ? uEyeM[1] : uEyeM[0];\nobjectNormal = normalize(mat3(eM) * normal); vEyeH = vec4((aSide > 0.5 ? uEyeP[1] : uEyeP[0]) * normal, aSide > 0.5 ? -1.0 : 1.0); vEyeX = normalize(normalMatrix * mat3(eM)[0]); vEyeY = normalize(normalMatrix * mat3(eM)[1]);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = position; vEyeV = (inverse(modelMatrix * eM) * vec4(cameraPosition, 1.0)).xyz - position;\ntransformed = (eM * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', MAIN).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + CORNEA).replace('#include <aomap_fragment>', m.userData.hosted ? '#include <aomap_fragment>\n' : POST);
  };
  m.customProgramCacheKey = () => 'folkeye2' + (m.userData.hosted ? 'h' : '');
  return m;
}
