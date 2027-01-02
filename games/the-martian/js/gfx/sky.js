// Skies: Martian dust, Earth daylight and deep space with a planet.
import * as THREE from './three.js';
import { ENV, FOG_GLSL } from './shade.js';
import { PROBE_GLSL, probe } from './probe.js';

const C = (r, g, b) => new THREE.Color(r, g, b);
const dir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

// Linear HDR colours. az is measured like yaw.
export const LOOKS = {
  day: { sun: [2.3, 0.55], sunCol: [1.0, 0.95, 0.9], sunI: 4.2, zen: [0.30, 0.20, 0.14], hor: [0.85, 0.60, 0.42], halo: [0.62, 0.70, 0.85], fog: 0.0011, amb: 0.75, exp: 1.0, dust: 0.3 },
  dawn: { sun: [1.25, 0.2], sunCol: [1.0, 0.84, 0.72], sunI: 4.0, zen: [0.13, 0.10, 0.10], hor: [0.62, 0.42, 0.31], halo: [0.45, 0.58, 0.80], fog: 0.0014, amb: 1.5, exp: 1.35, dust: 0.4 },
  dusk: { sun: [-1.9, 0.17], sunCol: [1.0, 0.80, 0.66], sunI: 3.8, zen: [0.11, 0.085, 0.09], hor: [0.58, 0.38, 0.28], halo: [0.42, 0.56, 0.82], fog: 0.0014, amb: 1.5, exp: 1.4, dust: 0.4 },
  haze: { sun: [2.0, 0.6], sunCol: [1.0, 0.75, 0.55], sunI: 1.5, zen: [0.30, 0.17, 0.09], hor: [0.52, 0.30, 0.16], halo: [0.8, 0.5, 0.3], fog: 0.007, amb: 1.0, exp: 1.05, dust: 1 },
  front: { sun: [-1.6, 0.5], sunCol: [1.0, 0.88, 0.75], sunI: 3.0, zen: [0.18, 0.11, 0.08], hor: [0.55, 0.34, 0.21], halo: [0.6, 0.6, 0.7], fog: 0.0016, amb: 0.75, exp: 1.0, dust: 0.6, wall: 1 },
  storm: { sun: [1.5, 0.7], sunCol: [1.0, 0.6, 0.35], sunI: 0.5, zen: [0.10, 0.045, 0.02], hor: [0.20, 0.09, 0.04], halo: [0.3, 0.14, 0.06], fog: 0.045, amb: 1.3, exp: 1.5, dust: 3 },
  night: { sun: [0.8, 0.7], sunCol: [0.55, 0.65, 1.0], sunI: 0.55, zen: [0.006, 0.008, 0.016], hor: [0.028, 0.028, 0.036], halo: [0.03, 0.035, 0.06], fog: 0.001, amb: 2.2, exp: 1.9, dust: 0.1, stars: 1 },
  earth: { sun: [2.2, 0.7], sunCol: [1.0, 0.96, 0.9], sunI: 3.4, zen: [0.06, 0.16, 0.45], hor: [0.45, 0.58, 0.75], halo: [1.0, 0.9, 0.75], fog: 0.00025, amb: 0.8, exp: 1.0, dust: 0, clouds: 1 },
  cold: { sun: [-0.9, 0.32], sunCol: [1.0, 0.9, 0.8], sunI: 3.2, zen: [0.08, 0.17, 0.38], hor: [0.55, 0.58, 0.62], halo: [1.0, 0.85, 0.65], fog: 0.0004, amb: 0.8, exp: 1.0, dust: 0, clouds: 0.4 },
};
export function mixLook(a, b, t) {
  const o = {};
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + ((b[k] ?? a[k])[i] - v) * t) : a[k] + ((b[k] ?? 0) - a[k]) * t;
  return o;
}

const VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;

const MARS = /* glsl */`
${FOG_GLSL}
${PROBE_GLSL}
uniform sampler2D tProbe; uniform vec4 uProbe; uniform vec3 uGround; // turn, weight in the light probe, weight in view, gain
uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uHalo; uniform vec4 uP; uniform sampler2D uNoise; uniform sampler2D uStars; uniform float uFlash; uniform float uDisc;
varying vec3 vDir;
vec3 safe(vec3 c, float top){ return (c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0) ? min(c, vec3(top)) : vec3(0.0); }
void main(){
  vec3 d = normalize(vDir); float y = max(d.y, 0.0);
  float s = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(uHor, uZen, pow(y, 0.45));
  // forward scattering through dust: broad warm glow and the tight blue aureole of a Martian sky
  c += uHor * pow(s, 4.0) * 0.35;
  c = mix(c, uHalo * (0.55 + 0.6 * pow(s, 8.0)), clamp(pow(s, 14.0) * 0.6 + pow(s, 60.0) * 0.3, 0.0, 0.85));
  c += uHalo * pow(s, 300.0) * 2.0;
  vec2 uv = d.xz / (d.y + 0.12);
  if (uProbe.z > 0.0) {
    vec3 ph = probeAt(tProbe, vec3(d.x, max(d.y, 0.0), d.z), uProbe.x) * uProbe.w;
    c = mix(c, ph, uProbe.z * smoothstep(0.0, 0.12, y));
  } else if (uP.y > 0.0) {
    float n = texture2D(uNoise, uv * 0.08 + uTime * 0.002).r * 0.6 + texture2D(uNoise, uv * 0.23).g * 0.4;
    float cl = smoothstep(0.5, 0.8, n) * uP.y * smoothstep(0.0, 0.25, y);
    c = mix(c, vec3(1.0, 0.98, 0.95) * (0.7 + 0.5 * n) * length(uHor) , cl * 0.85);
  } else {
    vec2 w = vec2(uv.x * 0.04 + uTime * 0.002, uv.y * 0.11);
    float n = texture2D(uNoise, w).b * 0.6 + texture2D(uNoise, w * 3.1).r * 0.4;
    float wisp = smoothstep(0.52, 0.8, n) * smoothstep(0.03, 0.35, y);
    c = mix(c, c * 1.35 + uHalo * 0.06, wisp * 0.6);
    if (uProbe.w > 0.0 && uP.z < 0.5) { // high ice cloud borrowed from a photographed sky
      float ph = dot(probeAt(tProbe, vec3(d.x, max(d.y, 0.02), d.z), uProbe.x), vec3(0.3, 0.5, 0.2));
      c *= mix(1.0, clamp(0.75 + ph * 0.25, 0.8, 1.3), smoothstep(0.05, 0.4, y) * 0.7);
    }
  }
  if (uP.z > 0.0) {
    vec2 st = vec2(atan(d.z, d.x) / 6.2832 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1416 + 0.5);
    c += texture2D(uStars, st).rgb * 1.6 * uP.z * smoothstep(0.0, 0.3, y);
  }
  c += uSunCol * smoothstep(0.99985, 0.99995, s) * 60.0 * uDisc;
  if (uP.w > 0.0) { // storm wall on the eastern horizon
    float az = atan(d.x, d.z); float face = smoothstep(-0.2, 0.8, cos(az - 1.2));
    vec2 q = vec2(az * 0.9, d.y * 2.5);
    float n = texture2D(uNoise, q * vec2(0.5, 0.4) + vec2(uTime * 0.003, 0.0)).r;
    float n2 = texture2D(uNoise, q * vec2(1.7, 1.3) - vec2(0.0, uTime * 0.01)).g;
    float top = (0.12 + n * 0.3) * face;
    float w = (1.0 - smoothstep(top - 0.04, top + 0.03, d.y + (n2 - 0.5) * 0.08)) * face;
    vec3 wc = mix(vec3(0.07, 0.03, 0.015), vec3(0.42, 0.22, 0.11), smoothstep(0.0, max(top, 0.01), d.y) * (0.4 + n2));
    wc += vec3(1.0, 0.7, 0.5) * uFlash * n2 * 1.5;
    c = mix(c, wc, w * uP.w);
  }
  c += uFogCol * uFlash * 0.6;
  // meet the fog at the horizon
  vec3 f = fogTint(normalize(vec3(d.x, max(d.y, 0.02), d.z)));
  c = mix(f, c, smoothstep(-0.02, 0.10 + uP.x * 0.25, d.y));
  if (uProbe.y > 0.0) { // light probe: the photographed desert, recoloured for Mars
    vec3 ph = probeAt(tProbe, d, uProbe.x);
    float l = dot(ph, vec3(0.2126, 0.7152, 0.0722));
    vec3 below = uGround * (0.5 + l);
    vec3 base = d.y > 0.0 ? c : below;
    vec3 lit = uProbe.z > 0.0 ? ph * uProbe.w : base * clamp(0.45 + 0.55 * l, 0.3, 2.6) * mix(vec3(1.0), ph / max(l, 1e-3), 0.15);
    if (uProbe.z > 0.0 && d.y < 0.0) lit = below;
    c = mix(base, lit, uProbe.y);
  }
  gl_FragColor = vec4(safe(c, uProbe.y > 0.0 ? 16.0 : 200.0), 1.0);
}`;

const SPACE = /* glsl */`
uniform vec3 uSunDir; uniform sampler2D uStars; uniform sampler2D uPlanet; uniform sampler2D uClouds; uniform sampler2D uNoise;
uniform vec4 uBody; uniform vec4 uP; uniform mat3 uRot; uniform vec3 uAtmo; uniform float uTime; uniform float uDisc;
varying vec3 vDir;
vec3 safe(vec3 c, float top){ return (c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0) ? min(c, vec3(top)) : vec3(0.0); }
vec2 sph(vec3 n){ return vec2(atan(n.z, -n.x) / 6.2832 + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.1416 + 0.5); }
void main(){
  vec3 d = normalize(vDir);
  float s = max(dot(d, uSunDir), 0.0);
  vec3 c = texture2D(uStars, sph(d)).rgb; c = max(c - 0.02, 0.0) * 0.55;
  c += vec3(1.0, 0.95, 0.9) * ((smoothstep(0.9997, 0.9999, s) * 80.0 + pow(max(s, 1e-4), 900.0) * 6.0) * uDisc + pow(max(s, 1e-4), 60.0) * 0.12);
  // ray-traced planet
  vec3 o = -uBody.xyz; float R = uBody.w;
  float b = dot(o, d), h = b * b - (dot(o, o) - R * R);
  float closest = length(o - d * b);
  float A = R * uP.y;
  if (b < 0.0) {
    if (h > 0.0) {
      float t = -b - sqrt(h); vec3 n = normalize(o + d * t);
      vec3 m = uRot * n; vec2 uv = sph(m);
      vec3 alb;
      if (uP.z > 0.0) { // close swath, mirrored to avoid seams
        vec2 q = vec2(atan(m.x, m.z), asin(clamp(m.y, -1.0, 1.0))) * uP.z;
        alb = texture2D(uPlanet, q).rgb;
        alb *= 0.8 + 0.4 * texture2D(uNoise, q * 3.0).g;
      } else alb = texture2D(uPlanet, uv).rgb;
      float l = dot(n, uSunDir); float lit = smoothstep(-0.08, 0.5, l) * (0.4 + 0.6 * max(l, 0.0));
      vec3 col = alb * lit * 2.6;
      if (uP.x > 0.5) {
        vec2 cu = uv + vec2(uTime * 0.0006, 0.0);
        float cl = texture2D(uClouds, cu).r; cl = smoothstep(0.05, 0.8, cl + (texture2D(uNoise, cu * 12.0).g - 0.5) * 0.25 * cl);
        float sh = texture2D(uClouds, cu + vec2(0.002, 0.001)).r;
        float water = smoothstep(0.02, 0.08, alb.b - alb.r);
        col *= 1.0 - sh * 0.5;
        col += vec3(1.0, 0.9, 0.7) * pow(max(dot(reflect(-uSunDir, n), -d), 0.0), 60.0) * water * 1.5;
        col = mix(col, vec3(1.0) * lit * 2.2, cl);
      }
      float rim = clamp(1.0 - dot(n, -d), 0.0, 1.0); rim *= rim * rim;
      col = mix(col, uAtmo * lit * 1.8, clamp(rim * 0.9 + 0.08, 0.0, 1.0) * uP.w);
      c = col;
    } else if (closest < R + A) {
      float k = 1.0 - (closest - R) / A; vec3 n = normalize(o - d * b);
      float l = smoothstep(-0.3, 0.6, dot(n, uSunDir));
      k = clamp(k, 0.0, 1.0); c += uAtmo * k * k * k * l * 2.2 * uP.w;
    }
  }
  gl_FragColor = vec4(safe(c, uDisc > 0.5 ? 200.0 : 16.0), 1.0);
}`;

export class Sky {
  constructor(noise, stars) {
    this.geo = new THREE.SphereGeometry(10, 32, 16);
    this.mars = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: MARS, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
      uniforms: { ...ENV, uZen: { value: C() }, uHor: { value: C() }, uHalo: { value: C() }, uP: { value: new THREE.Vector4() }, uNoise: { value: noise }, uStars: { value: stars }, uFlash: { value: 0 }, uDisc: { value: 1 }, tProbe: { value: null }, uProbe: { value: new THREE.Vector4() }, uGround: { value: C() } },
    });
    this.space = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: SPACE, side: THREE.BackSide, depthWrite: false,
      uniforms: { uDisc: { value: 1 }, uSunDir: ENV.uSunDir, uTime: ENV.uTime, uStars: { value: stars }, uPlanet: { value: null }, uClouds: { value: null }, uNoise: { value: noise }, uBody: { value: new THREE.Vector4(0, -1, 0, 1) }, uP: { value: new THREE.Vector4() }, uRot: { value: new THREE.Matrix3() }, uAtmo: { value: C() } },
    });
    this.mesh = new THREE.Mesh(this.geo, this.mars); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000;
  }
  setLook(L) {
    this.look = L; this.mesh.material = this.mars;
    const U = this.mars.uniforms;
    ENV.uSunDir.value.copy(dir(L.sun[0], L.sun[1]));
    ENV.uSunCol.value.setRGB(...L.sunCol).multiplyScalar(L.sunI);
    U.uZen.value.setRGB(...L.zen); U.uHor.value.setRGB(...L.hor); U.uHalo.value.setRGB(...L.halo);
    U.uP.value.set(Math.min(1, L.fog * 60), L.clouds || 0, L.stars || 0, L.wall || 0);
    U.uDisc.value = L.stars ? 0 : L.fog > 0.02 ? 0 : 1;
    ENV.uFogCol.value.setRGB(...L.hor);
    ENV.uFogSun.value.setRGB(...L.hor).lerp(C(...L.halo), 0.5).multiplyScalar(1.25);
    ENV.uFog.value.set(L.fog, L.fog > 0.02 ? 0.004 : 0.006, L.base || 0, 1);
    const earth = L.clouds !== undefined, up = Math.max(0.15, Math.sin(L.sun[1]));
    ENV.uBounce.value.setRGB(...(earth ? [0.12, 0.12, 0.08] : [0.30, 0.18, 0.11])).multiplyScalar(L.sunI * (0.08 + 0.1 * up));
    ENV.uBounce2.value.setRGB(...(earth ? [0.05, 0.06, 0.07] : [0.16, 0.10, 0.07])).multiplyScalar(L.sunI * 0.1);
    ENV.uRim.value.setRGB(...L.sunCol).lerp(C(...L.halo), 0.4).multiplyScalar(0.12 + L.sunI * 0.16);
    U.uGround.value.setRGB(...(earth ? [0.12, 0.12, 0.1] : [0.2, 0.1, 0.05])).multiplyScalar(0.3 + L.sunI * 0.3);
    const P = probe(this.probeName);
    U.tProbe.value = P;
    U.uProbe.value.set(L.sun[0], 0, P && earth ? 0.85 : 0, P ? (earth ? 0.75 : 1) : 0);
  }
  setSpace({ planet, clouds, earth, center, radius, swath = 0, sun = [1, 0.4, 0.5], rot = [0, 0, 0] }) {
    this.look = null; this.mesh.material = this.space;
    const U = this.space.uniforms;
    ENV.uSunDir.value.set(...sun).normalize(); ENV.uSunCol.value.setRGB(4, 3.9, 3.8);
    ENV.uFog.value.set(0, 0.01, 0, 0);
    U.uPlanet.value = planet; U.uClouds.value = clouds || planet;
    U.uBody.value.set(...center, radius);
    U.uP.value.set(earth ? 1 : 0, earth ? 0.05 : 0.03, swath, earth ? 1 : 0.7);
    U.uAtmo.value.setRGB(...(earth ? [0.2, 0.45, 1.0] : [0.9, 0.5, 0.3]));
    U.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    ENV.uBounce.value.setRGB(...(earth ? [0.05, 0.08, 0.14] : [0.16, 0.08, 0.04]));
    ENV.uBounce2.value.setRGB(0.01, 0.012, 0.016);
    ENV.uRim.value.setRGB(...(earth ? [0.25, 0.4, 0.7] : [0.6, 0.36, 0.22]));
  }
  // Image-based light captured from the current sky.
  capture(pmrem) {
    const sc = new THREE.Scene(), m = new THREE.Mesh(this.geo, this.mesh.material);
    sc.add(m);
    const U = this.mars.uniforms, disc = U.uDisc.value; U.uDisc.value = 0; U.uProbe.value.y = U.tProbe.value ? 0.8 : 0.001;
    this.space.uniforms.uDisc.value = 0;
    const rt = pmrem.fromScene(sc, 0.02, 0.1, 100);
    this.space.uniforms.uDisc.value = 1; U.uDisc.value = disc; U.uProbe.value.y = 0;
    return rt;
  }
}
