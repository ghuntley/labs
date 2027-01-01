// Shared atmosphere and the stylised lighting patched into every surface.
import { THREE } from './kit.js';

const c3 = () => ({ value: new THREE.Color() });
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.6).normalize() },   // key light
  uSkySun: { value: new THREE.Vector3(0.3, 0.3, -0.9).normalize() },  // visible sun
  uSunCol: c3(), uSkyAmb: c3(), uGndAmb: c3(),
  uZenith: c3(), uHorizon: c3(), uGlow: c3(), uFogCol: c3(),
  uFog: { value: new THREE.Vector4(0.004, 0.03, 20, 0.85) }, // density, height falloff, start, max
  uRim: c3(),
  uNight: { value: 0 },    // 0 day .. 1 dusk: lamps and windows come on
  uRecede: { value: 1 },
  uWind: { value: 1 },
  uCloudLit: c3(), uCloudDark: c3(),
};

// Mood for each district. Colours are sRGB hex; intensities scale them.
export const MOODS = [
  { // fresh spring morning
    sun: [-0.55, 0.72, 0.5], skySun: [-0.5, 0.42, -0.76],
    sunCol: [0xfff0d6, 2.15], skyAmb: [0x9cc4ff, 0.85], gndAmb: [0x8a7a58, 0.5],
    zenith: [0x1f6fd6, 1.0], horizon: [0xbfe4ff, 1.15], glow: [0xffe2b0, 1.0], fog: [0xb4d6f2, 1.05],
    fogP: [0.0042, 0.018, 30, 0.9], rim: [0xfff1d0, 0.5], night: 0,
    cloudLit: [0xffffff, 1.5], cloudDark: [0x9fb4d8, 0.95], exposure: 1.0,
  },
  { // golden hour
    sun: [0.72, 0.45, 0.55], skySun: [-0.5, 0.16, -0.85],
    sunCol: [0xffc27e, 2.5], skyAmb: [0x7f9ae0, 0.8], gndAmb: [0x8a6048, 0.5],
    zenith: [0x2a5cb0, 1.0], horizon: [0xffc890, 1.1], glow: [0xffa04a, 1.3], fog: [0xe8b898, 0.9],
    fogP: [0.004, 0.02, 30, 0.85], rim: [0xffb060, 0.9], night: 0.35,
    cloudLit: [0xffd2a0, 1.6], cloudDark: [0x8a7fa8, 0.9], exposure: 1.0,
  },
  { // beach sunset
    sun: [-0.7, 0.36, 0.6], skySun: [0.28, 0.07, -0.96],
    sunCol: [0xffb080, 2.3], skyAmb: [0x8090e0, 0.95], gndAmb: [0x6a5068, 0.55],
    zenith: [0x22357e, 1.0], horizon: [0xffa070, 1.2], glow: [0xff7a4a, 1.3], fog: [0xc88a9a, 0.85],
    fogP: [0.004, 0.02, 30, 0.88], rim: [0xff8a70, 1.2], night: 0.8,
    cloudLit: [0xff9a80, 1.5], cloudDark: [0x5a4a88, 0.9], exposure: 1.05,
  },
];

const ta = new THREE.Color(), tb = new THREE.Color(), va = new THREE.Vector3(), vb = new THREE.Vector3();
function blend(u, a, b, t) { ta.set(a[0]).multiplyScalar(a[1]); tb.set(b[0]).multiplyScalar(b[1]); u.value.copy(ta).lerp(tb, t); }
export function setMood(i, j = i, t = 0) {
  const a = MOODS[i], b = MOODS[j];
  for (const [k, u] of [['sunCol', 'uSunCol'], ['skyAmb', 'uSkyAmb'], ['gndAmb', 'uGndAmb'], ['zenith', 'uZenith'], ['horizon', 'uHorizon'], ['glow', 'uGlow'], ['fog', 'uFogCol'], ['rim', 'uRim'], ['cloudLit', 'uCloudLit'], ['cloudDark', 'uCloudDark']])
    blend(U[u], a[k], b[k], t);
  U.uSunDir.value.copy(va.fromArray(a.sun).normalize()).lerp(vb.fromArray(b.sun).normalize(), t).normalize();
  U.uSkySun.value.copy(va.fromArray(a.skySun).normalize()).lerp(vb.fromArray(b.skySun).normalize(), t).normalize();
  U.uFog.value.set(...a.fogP.map((v, n) => v + (b.fogP[n] - v) * t));
  U.uNight.value = a.night + (b.night - a.night) * t;
  return a.exposure + (b.exposure - a.exposure) * t;
}

export const ATMO = /* glsl */`
uniform float uTime, uNight, uWind, uRecede;
uniform vec3 uSunDir, uSkySun, uSunCol, uSkyAmb, uGndAmb, uZenith, uHorizon, uGlow, uFogCol, uRim, uCloudLit, uCloudDark;
uniform vec4 uFog;
// Falling edge; GLSL leaves reversed smoothstep undefined.
float fall(float hi, float lo, float x) { return 1.0 - smoothstep(lo, hi, x); }
vec3 skyCol(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(clamp(h * 1.9, 0.0, 1.0), 0.55));
  float mu = max(dot(d, uSkySun), 0.0);
  c += uGlow * (pow(mu, 6.0) * 0.28 + pow(mu, 48.0) * 0.5) * (1.0 - h * 0.6);
  c = mix(c, uFogCol, fall(0.08, -0.05, d.y) * 0.6);
  return c;
}
vec3 atmo(vec3 c, vec3 wp) {
  vec3 v = wp - cameraPosition;
  float d = length(v);
  vec3 dir = v / max(d, 1e-3);
  float dist = max(d - uFog.z, 0.0);
  float hf = exp(-max(wp.y, 0.0) * uFog.y);
  float f = min(1.0 - exp(-dist * uFog.x * (0.35 + 0.65 * hf)), uFog.w);
  float mu = max(dot(dir, uSkySun), 0.0);
  vec3 fc = mix(uFogCol, uHorizon, 0.35) + uGlow * pow(mu, 5.0) * 0.45;
  return mix(c, fc, f);
}
`;

const NOISE = /* glsl */`
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;
export { NOISE };

const SWAY = /* glsl */`
  if (ext.x > 0.0) {
    vec3 w0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float ph = w0.x * 0.35 + w0.z * 0.27;
    float gust = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.9 + ph * 2.3 + w0.y) * 0.4;
    transformed.x += gust * ext.x * uWind;
    transformed.z += cos(uTime * 1.7 + ph * 1.3) * ext.x * 0.5 * uWind;
    transformed.y += sin(uTime * 3.7 + w0.x * 2.0 + w0.z) * ext.x * 0.25 * uWind;
  }`;

// kind: 'solid' | 'leaf' | 'ground' | 'part' | 'bird' | 'card'
export function surface(kind, opts = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: kind !== 'part', ...opts });
  const hasExt = kind !== 'part' && kind !== 'bird';
  mat.customProgramCacheKey = () => 'swoopy-' + kind;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `attribute vec2 ext; varying vec2 vExt; varying vec3 vWp; uniform float uTime, uWind;
      ${kind === 'part' ? 'attribute vec2 pext;' : ''}\n` + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${hasExt ? `vExt = ext; ${SWAY}` : kind === 'part' ? 'vExt = pext;' : 'vExt = ext;'}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpp = instanceMatrix * wpp;
        #endif
        vWp = (modelMatrix * wpp).xyz;`);

    let f = ATMO + NOISE + 'varying vec2 vExt; varying vec3 vWp; float gSh = 1.0;\n' + sh.fragmentShader;
    f = f.replace('#include <lights_lambert_pars_fragment>', THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
      /void RE_Direct_Lambert[\s\S]*?\n}\n/, `void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, in LambertMaterial material, inout ReflectedLight reflectedLight ) {
        gSh = directLight.color.r;
      }\n`));
    // Leaf cards keep their authored canopy normals on both faces.
    if (kind === 'card' || kind === 'grass') f = f.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));

    let albedo = '', light = '';
    if (kind === 'solid') albedo = `
      // Gentle painterly breakup so flat colours never look like plastic.
      vec2 q = abs(Nw.y) > 0.7 ? vWp.xz : vec2(vWp.x + vWp.z, vWp.y);
      alb *= 0.9 + 0.2 * vn(q * 1.7) * (0.6 + 0.4 * vn(q * 9.0));`;
    if (kind === 'ground') albedo = `
      float n1 = vn(vWp.xz * 0.35), n2 = vn(vWp.xz * 3.1), n3 = vn(vWp.xz * 17.0);
      alb *= 0.82 + 0.22 * n1 + 0.12 * n2 + 0.1 * n3;
      if (vExt.y < -0.5) { // paving slabs
        vec2 g = vWp.xz / vec2(1.6, 1.2); g.x += floor(g.y) * 0.5;
        vec2 e = abs(fract(g) - 0.5);
        float seam = smoothstep(0.47, 0.495, max(e.x, e.y));
        alb *= (0.93 + 0.12 * h21(floor(g))) * (1.0 - seam * 0.3);
      } else if (vExt.y < -0.1) { // asphalt grain
        alb *= 0.9 + 0.2 * h21(floor(vWp.xz * 40.0));
      } else { // lawn mottling
        alb = mix(alb, alb * vec3(1.25, 1.1, 0.7), smoothstep(0.55, 0.8, vn(vWp.xz * 0.8 + 7.0)) * 0.6);
      }`;
    if (kind === 'leaf' || kind === 'card') {
      albedo = kind === 'leaf' ? `
      vec2 lq = vec2(vWp.x * 0.8 + vWp.z * 0.6, vWp.y * 0.9 - vWp.z * 0.45 + vWp.x * 0.2) * 3.0;
      float l1 = vn(lq), l2 = vn(lq * 2.3 + 5.0);
      float leafN = l1 * 0.65 + l2 * 0.35;
      alb *= 0.7 + 0.55 * smoothstep(0.25, 0.75, leafN);
      Nw = normalize(Nw + vec3(l1 - 0.5, l2 - 0.5, 0.0) * 0.9);` : `alb *= 0.85 + 0.3 * vn(vWp.xy * 2.5 + vWp.z);`;
      light = `float back = pow(max(dot(-V, uSkySun), 0.0), 3.0) + pow(max(dot(-V, uSunDir), 0.0), 3.0);
        lit += alb * uSunCol * (0.10 + 0.35 * back) * (0.4 + 0.6 * sh);`;
    }
    if (kind === 'grass') light = `lit += alb * uSunCol * 0.12 * vExt.x * 4.0;`;
    if (kind === 'part' || kind === 'bird') light = `
      float fr = pow(clamp(1.0 - dot(Nw, V), 0.0, 1.0), 2.5);
      lit += uRim * fr * (0.25 + 0.75 * max(dot(Nw, uSunDir) * 0.5 + 0.5, 0.0)) * ${kind === 'bird' ? '(0.10 + alb * 0.4) * (1.0 - vExt.x * 0.6)' : '(0.3 + alb)'};
      vec3 Hh = normalize(V + uSunDir);
      lit += uSunCol * pow(max(dot(Nw, Hh), 0.0), ${kind === 'bird' ? '28.0' : '40.0'}) * ${kind === 'bird' ? '(0.05 + 0.10 * vExt.x)' : '0.06'} * sh;
      ${kind === 'bird' ? 'lit = mix(lit, alb * (0.55 + 0.9 * dif * sh) + uSkyAmb * 0.012, vExt.x * 0.85); lit += vec3(0.035, 0.05, 0.1) * (fr * fr * 1.6 + 0.22 * smoothstep(0.2, 1.0, dot(Nw, normalize(vec3(-0.3, 0.8, 0.5))))) * vExt.x;' : 'lit += uSkyAmb * alb * 0.12; lit = mix(lit, vec3(2.2, 2.1, 1.9), vExt.x);'}`;

    const wrap = kind === 'leaf' || kind === 'card' || kind === 'grass' ? '0.6' : kind === 'part' || kind === 'bird' ? '0.45' : '0.25';
    f = f.replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', `
      vec3 Nw = inverseTransformDirection(normal, viewMatrix);
      vec3 V = normalize(cameraPosition - vWp);
      vec3 alb = diffuseColor.rgb;
      ${albedo}
      float sh = gSh;
      float ndl = dot(Nw, uSunDir);
      float dif = clamp((ndl + ${wrap}) / (1.0 + ${wrap}), 0.0, 1.0);
      dif = dif * dif * (3.0 - 2.0 * dif) * 0.55 + dif * 0.45;
      vec3 amb = mix(uGndAmb, uSkyAmb, Nw.y * 0.5 + 0.5);
      vec3 lit = alb * (amb + uSunCol * dif * sh);
      ${light}
      ${kind === 'ground' || kind === 'grass' ? '' : `
      if (vExt.y > 0.0) {
        // glow: 0..1 lamps that wake at dusk, >1 always on
        float on = vExt.y > 1.0 ? vExt.y - 1.0 : vExt.y * (0.1 + 1.5 * uNight);
        lit = mix(lit, alb * (0.9 + on * ${kind === 'sign' ? '0.45' : '1.3'}), clamp(on * 1.2, 0.0, 1.0));
      } else if (vExt.y < 0.0) { // glass; below -1 the room lights up at dusk
        vec3 R = reflect(-V, Nw); R.y = abs(R.y) + 0.1 * sin(vWp.x * 0.7);
        float fr = 0.2 + 0.6 * pow(clamp(1.0 - dot(Nw, V), 0.0, 1.0), 3.0);
        float gl = vExt.y < -1.0 ? 0.6 : -vExt.y;
        lit = mix(lit, skyCol(normalize(R)), fr * gl);
        if (vExt.y < -1.0) lit = mix(lit, vec3(2.4, 1.35, 0.55) * (0.75 + 0.25 * vn(vWp.xy * 3.0)), clamp(uNight * 1.6, 0.0, 1.0) * (-vExt.y - 1.0));
      }`}
      ${kind === 'part' || kind === 'bird' ? '' : `// Scenery steps back so the cast reads clearly.
      { float rc = fall(-1.8, -5.0, vWp.z) * uRecede; float l0 = dot(lit, vec3(0.3, 0.59, 0.11));
        lit = mix(lit, mix(vec3(l0), lit, 0.74) * 0.84 + uFogCol * 0.06, rc); }`}
      vec3 outgoingLight = atmo(lit, vWp);`);
    f = f.replace('#include <fog_fragment>', '');
    sh.fragmentShader = f;
  };
  return mat;
}

export function swayDepth(map) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...(map ? { map, alphaTest: 0.5 } : {}) });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind;
    sh.vertexShader = 'attribute vec2 ext; uniform float uTime, uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SWAY);
  };
  m.customProgramCacheKey = () => 'swaydepth';
  return m;
}
