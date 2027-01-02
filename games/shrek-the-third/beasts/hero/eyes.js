// Eyeballs: an iris seen through a refracting cornea, fibres and a dilating pupil, a wet surface that mirrors
// the scene's lights, and occlusion that follows the real opening between the lids.
import * as THREE from '../../vendor/three.module.min.js';
import { LIGHT, host, sub, afterLights, ownLights } from './shade.js';

let geo = null, geoLow = null;
export function eyeGeometry(low) {
  if (low ? geoLow : geo) return low ? geoLow : geo;
  // sphere looking down +Z, denser at the front
  const g = new THREE.SphereGeometry(1, low ? 12 : 32, low ? 8 : 22); g.rotateX(Math.PI / 2);
  const p = g.attributes.position, nr = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); const a = Math.acos(THREE.MathUtils.clamp(v.z, -1, 1)), b = Math.pow(a / Math.PI, 1.5) * Math.PI * 0.82, r = Math.hypot(v.x, v.y) || 1;
    const bulge = 1 + 0.03 * Math.max(0, 1 - (b / 0.6) ** 2);
    v.set(v.x / r * Math.sin(b), v.y / r * Math.sin(b), Math.cos(b));
    p.setXYZ(i, v.x * bulge, v.y * bulge, v.z * bulge); nr.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('uv');
  if (low) geoLow = g; else geo = g; return g;
}

const PARS = /* glsl */`
uniform vec3 uIris, uIris2, uSclera, uCFill; uniform vec4 uEye; uniform vec4 uLid; uniform vec4 uFxC, uFxA; uniform vec3 uGlow; uniform mat3 uHeadInv, uEyeRot;
uniform vec4 uCar; uniform vec4 uOpen; uniform vec4 uLidU[2]; uniform vec4 uLidL[2];
varying vec3 vEye; varying vec3 vEyeV;
float cShadow; vec3 cRaw; float eIrr = 0.0;
vec3 eN0, eIrisN, eHn; float eIn, eOcc, eVis, eWet; vec2 eP;
float eH(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float eN(float x, float per) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(eH(mod(i, per)), eH(mod(i + 1.0, per)), f); }
float eN2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float n = i.x + i.y * 57.0; return mix(mix(eH(n), eH(n + 1.0), f.x), mix(eH(n + 57.0), eH(n + 58.0), f.x), f.y); }
float eProf(vec4 a, vec4 b, float t) {
  float x = clamp(t, 0.0, 1.0) * 7.0; int i = int(min(floor(x), 6.0)); float f = x - float(i);
  float A[8] = float[8](a.x, a.y, a.z, a.w, b.x, b.y, b.z, b.w);
  return mix(A[i], A[i + 1], f);
}
`;
// uEye: iris angular radius (sine), pupil 0..1, slit 0..1, glow.  uLid: upper closure, lower closure, wet, seed
// uOpen: azimuth of inner and outer corner, side sign, tilt of the upper lid
const MAIN = /* glsl */`
vec3 d = normalize(vEye); vec3 vv = normalize(vEyeV);
float ir = uEye.x;
float rr = length(d.xy);
float front = step(0.0, d.z);
float aa = max(fwidth(rr / ir), 0.01);
// cornea: a tighter sphere sitting on the eyeball
float z0 = sqrt(max(0.0, 1.0 - ir * ir));
float rc = ir * 1.45; vec3 cc = vec3(0.0, 0.0, z0 - sqrt(rc * rc - ir * ir));
vec3 cn = normalize(vec3(d.xy, z0 + sqrt(max(rc * rc - rr * rr, 0.0)) - sqrt(rc * rc - ir * ir)) - cc);
float inIris = (1.0 - smoothstep(1.0 - aa - 0.02, 1.0 + aa + 0.02, rr / ir)) * front;
eIn = inIris;
// sclera, warmer and pinker toward the corners
float sang = atan(d.y, d.x);
float edge = smoothstep(ir, 1.05, rr + (1.0 - smoothstep(0.0, 0.6, d.z)) * 0.3);
vec3 scl = uSclera * mix(vec3(1.0), vec3(0.92, 0.70, 0.66), edge * 0.85);
float vein = smoothstep(0.035, 0.0, abs(eN2(vec2(sang * 5.0 + uLid.w, rr * 6.0)) - 0.5)) * smoothstep(ir * 1.25, 1.0, rr);
scl = mix(scl, vec3(0.7, 0.25, 0.22), vein * 0.22);
scl *= 1.0 - 0.12 * smoothstep(1.25, 1.0, rr / ir) * front;
// refract through the cornea onto the iris, a shallow bowl behind the limbus
vec3 rd = refract(-vv, normalize(mix(d, cn, 0.5)), 1.0 / 1.376);
float hgt = ir * 0.30 * (1.0 - smoothstep(0.0, ir, rr));
vec2 ip = d.xy + rd.xy / max(-rd.z, 0.4) * hgt;
vec2 pp = ip / ir; float r = length(pp); float ang = atan(pp.y, pp.x) / 6.2832 + 0.5;
eP = pp;
float sl = uEye.z; float pr = mix(0.2, 0.72, uEye.y);
vec2 pq = vec2(pp.x / mix(1.0, 0.38, sl), pp.y / mix(1.0, 1.25, sl));
float pd = length(pq) / pr;
float pupil = 1.0 - smoothstep(0.93 - aa * 2.0, 1.05 + aa * 2.0, pd);
float t = clamp((r - pr) / (1.0 - pr), 0.0, 1.0);
float sd = uLid.w;
float wob = eN(ang * 24.0 + sd, 24.0);
float fib = eN(ang * 110.0 + sd + t * 1.5, 110.0) * 0.45 + eN(ang * 46.0 + t * 3.0 + sd, 46.0) * 0.35 + eN(ang * 190.0 + sd * 3.0, 190.0) * 0.2;
float crypt = smoothstep(0.55, 0.8, eN2(vec2(ang * 40.0 + sd, t * 4.0))) * smoothstep(0.15, 0.4, t) * smoothstep(0.9, 0.6, t);
float collar = 0.22 + (wob - 0.5) * 0.2;
vec3 ic = mix(mix(uIris, uIris2, 0.6), uIris, smoothstep(collar - 0.2, collar + 0.25, t + (fib - 0.5) * 0.5));
ic *= 0.72 + 0.8 * fib;
ic *= 1.0 - 0.25 * crypt;
ic *= 1.0 + 0.18 * smoothstep(0.12, 0.0, abs(t - collar));
ic *= mix(0.6, 1.0, smoothstep(0.0, 0.1, t));
ic = mix(ic, uIris * 0.14, smoothstep(0.78, 1.0, rr / ir) * 0.85);   // limbal ring
ic = mix(ic, vec3(0.008, 0.006, 0.006), pupil);
diffuseColor.rgb = mix(scl, ic, inIris);
vec3 eGlow = mix(vec3(1.0, 0.08, 0.03), vec3(1.0, 0.7, 0.2), 1.0 - smoothstep(0.0, 1.0, rr / ir));
if (uFxC.w > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, eGlow * 0.5, uFxC.w);
`;

const NORMAL = /* glsl */`
eN0 = normal;
{
  mat3 toView = mat3(viewMatrix) * uEyeRot;
  normal = normalize(mix(normal, normalize(toView * cn), inIris));
  // the iris is concave, so light gathers on the side away from the lamp
  eIrisN = normalize(toView * normalize(vec3(-pp * 0.75, 1.0)));
  eHn = normalize(uHeadInv * (uEyeRot * d));
  float az = atan(eHn.x * uOpen.z, eHn.z), el = asin(clamp(eHn.y, -1.0, 1.0));
  float lt = (az - uOpen.x) / (uOpen.y - uOpen.x);
  float up = eProf(uLidU[0], uLidU[1], lt), lo = eProf(uLidL[0], uLidL[1], lt);
  float meet = mix(lo, up, 0.28);
  float arc = pow(max(sin(3.14159 * clamp(lt, 0.0, 1.0)), 0.0), 0.7);
  up = mix(up, meet, uLid.x) + (-uOpen.w * (0.5 - lt) * 2.0 * 0.28 - abs(uOpen.w) * 0.087) * arc;
  lo = mix(lo, meet, uLid.y);
  float du = up - el, dl = el - lo, span = max(up - lo, 0.05);
  float side = min(lt, 1.0 - lt);
  float oU = smoothstep(-0.02, min(0.34, span * 0.6), du), oL = smoothstep(-0.02, 0.16, dl), oS = smoothstep(0.0, 0.28, side);
  eOcc = oU * mix(0.55, 1.0, oL) * mix(0.35, 1.0, oS);
  eVis = smoothstep(0.0, 0.12, du) * smoothstep(0.0, 0.06, dl) * smoothstep(0.0, 0.1, side);
  // meniscus where the lower lid meets the eye
  eWet = smoothstep(0.07 + uLid.z * 0.05, 0.0, dl) * step(-0.05, dl) * smoothstep(0.05, 0.25, side);
  vec3 upV = normalize(mat3(viewMatrix) * (transpose(uHeadInv) * vec3(0.0, 1.0, 0.0)));
  normal = normalize(normal + upV * eWet * 0.9);
  // caruncle tucked into the inner corner
  float car = (1.0 - smoothstep(0.06, 0.13, lt + 0.04 * abs(el - mix(lo, up, 0.4)) / span)) * uCar.a;
  diffuseColor.rgb = mix(diffuseColor.rgb, uCar.rgb * (0.8 + 0.4 * smoothstep(0.0, 0.1, lt)), car);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, uCar.rgb, 0.35), eWet * 0.6);
  eOcc = max(eOcc, car * 0.6);
}
`;

const LIGHTS = /* glsl */`
void RE_Direct_Eye(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight r) {
  float nl = dot(eN0, L.direction);
  float wrap = saturate((nl + 0.35) / 1.35);
  float caus = saturate(dot(eIrisN, L.direction) * 0.8 + 0.25);
  float dif = mix(wrap, mix(wrap, caus * 1.35, 0.7), eIn);
  r.directDiffuse += L.color * dif * m.diffuseColor * RECIPROCAL_PI; eIrr += dot(L.color, vec3(0.333)) * wrap * RECIPROCAL_PI;
  // a soft-edged window of light rather than a pinpoint
  vec3 R = reflect(-V, N); float c = saturate(dot(R, L.direction));
  float size = 0.9965 - uLid.z * 0.006;
  float spot = smoothstep(size - 0.002, size + 0.0015, c);
  float F = 0.025 + 0.975 * pow(1.0 - saturate(dot(N, V)), 5.0);
  r.directSpecular += L.color * (spot * 1.6 + pow(c, 80.0) * 0.04) * (0.6 + F * 6.0) * step(-0.2, nl);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Eye
`;

const POST = /* glsl */`
{
  float lum = eIrr + dot(irradiance + iblIrradiance, vec3(0.333)) * RECIPROCAL_PI;
  #ifdef CAST_HOST
  lum += dot(uFill, vec3(0.333)) * gFill * 0.6;
  #endif
  vec3 occC = mix(vec3(0.38, 0.28, 0.26), vec3(1.1), eOcc);
  reflectedLight.directDiffuse *= mix(vec3(0.55, 0.46, 0.44), vec3(1.1), eOcc); reflectedLight.indirectDiffuse *= occC;
  // reflections show a bright sky over darker ground, cut off by the lids
  vec3 n = normal; vec3 R = reflect(-normalize(vViewPosition), n);
  float F = 0.025 + 0.975 * pow(1.0 - saturate(dot(n, normalize(vViewPosition))), 5.0);
  vec3 env = mix(vec3(0.25, 0.2, 0.18), vec3(1.0, 1.05, 1.15), smoothstep(-0.15, 0.35, R.y));
  reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * 0.35 + env * lum * F * 0.7;
  reflectedLight.directSpecular *= eVis; reflectedLight.indirectSpecular *= eVis * (0.4 + 0.6 * eOcc);
  #ifndef CAST_HOST
  reflectedLight.indirectDiffuse += uCFill * 2.0 * diffuseColor.rgb * eOcc;
  #endif
  // a portrait catchlight keeps the gaze alive when no lamp faces the eye
  float big = uLid.z;
  vec2 c1 = (eN0.xy - vec2(-0.26, 0.30)) * vec2(1.0, 1.2), c2 = eN0.xy - vec2(0.30, -0.24);
  float k1 = smoothstep(0.085 + big * 0.12, 0.06 + big * 0.09, length(c1));
  float k2 = smoothstep(0.05 + big * 0.06, 0.025, length(c2));
  float have = saturate(dot(reflectedLight.directSpecular, vec3(0.333)));
  totalEmissiveRadiance += vec3(1.0, 0.98, 0.95) * (k1 * 1.3 + k2 * (0.25 + big * 0.5)) * clamp(lum * 1.5, 0.1, 1.5) * eVis * (1.0 - have * 0.5) * step(0.3, eN0.z);
  totalEmissiveRadiance += vec3(1.0) * eWet * lum * 0.12 * (0.5 + big);
  totalEmissiveRadiance += diffuseColor.rgb * uEye.w;
  totalEmissiveRadiance += eGlow * uFxC.w * 3.0;
  totalEmissiveRadiance += vec3(1.0) * uFxC.x * 0.5 + uGlow * uFxA.x * 0.4 + vec3(0.6, 0.4, 1.0) * uFxA.z * 0.4;
  if (uFxC.y > 0.0) { if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uFxC.y * 0.55) discard; totalEmissiveRadiance += vec3(0.3, 0.55, 0.8) * uFxC.y * 0.4; }
}
`;

// Eight samples of a lid's elevation from the inner to the outer corner.
function profile(a, fallback) {
  const s = [];
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    if (a) { const x = t * (a.length - 1), j = Math.min(a.length - 2, Math.floor(x)); s.push(a[j] + (a[j + 1] - a[j]) * (x - j)); }
    else s.push(fallback * Math.sin(Math.PI * t) ** 0.8);
  }
  return [new THREE.Vector4(...s.slice(0, 4)), new THREE.Vector4(...s.slice(4))];
}

// spec: { iris, iris2, sclera, size (0..1 of radius), pupil, slit, glow, lids: { az, up, lo }, side }
export function eyeMaterial(spec, U, R) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0 });
  m.name = 'cast_eye';
  const c = new THREE.Color(spec.iris || '#6a4a2a'), L = spec.lids;
  const u = {
    uIris: { value: c }, uIris2: { value: new THREE.Color(spec.iris2 || c.clone().lerp(new THREE.Color('#c8a060'), 0.35)) }, uSclera: { value: new THREE.Color(spec.sclera || '#e8e0d6') },
    uEye: { value: new THREE.Vector4(spec.size || 0.5, spec.pupil ?? 0.35, spec.slit || 0, spec.glow || 0) },
    uLid: { value: new THREE.Vector4(0, 0, 0, (spec.seed || 3) % 10) },
    uOpen: { value: new THREE.Vector4(L ? L.az[0] : -1.0, L ? L.az[1] : 1.05, spec.side || 1, 0) },
    uLidU: { value: profile(L?.up, Math.asin(Math.min(0.95, (spec.lidTop ?? 0.42) - 0.12))) },
    uLidL: { value: profile(L?.lo, -Math.asin(Math.min(0.95, (spec.lidBot ?? 0.5) - 0.2))) },
    uCar: { value: (() => { const k = new THREE.Color(spec.caruncle || '#b0605a'); return new THREE.Vector4(k.r, k.g, k.b, L ? spec.car ?? 1 : 0); })() },
    uHeadInv: { value: new THREE.Matrix3() }, uEyeRot: { value: new THREE.Matrix3() }, uCFill: LIGHT.uCFill,
    uFxA: U.uFxA, uFxC: U.uFxC, uGlow: U.uGlow,
  };
  return host(R, m, u, 'e2', (sh, hosted) => {
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = sub(v, '#include <common>', '#include <common>\nvarying vec3 vEye; varying vec3 vEyeV;');
    v = sub(v, '#include <begin_vertex>', '#include <begin_vertex>\nvEye = position; vEyeV = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;');
    f = sub(f, '#include <common>', '#include <common>\n' + (hosted ? '#define CAST_HOST\n' : '') + PARS);
    f = sub(f, '#include <color_fragment>', MAIN);
    f = sub(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL);
    f = ownLights(f, hosted, 'RE_Direct_Eye', LIGHTS);
    f = afterLights(f, POST);
    sh.vertexShader = v; sh.fragmentShader = f;
  }, { kind: 'eye', rim: 0, fill: 0.8, coat: 0 });
}
