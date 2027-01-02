// Sky dome: photographed HDR skies, procedural space with planets, or an interior backdrop.
import * as THREE from 'three';
import { SKIES, PROBES } from './manifest.js';

const C = h => new THREE.Color(h);
// sky: photographed set; az: where the sun sits (deg); el overrides light elevation.
const base = { sky: null, az: 140, el: 35, sun: '#fff0dd', sunI: 3, skyK: 1, skyTint: '#ffffff', fog: null, fogK: 1, fogD: 0.0025, fogH: 0.02, fogMax: 0.92, ground: '#4a4038', env: 0.8, exp: 1, fill: 0.25,
  zen: '#203050', hor: '#607080', stars: 0, neb: 0, nebA: '#4030a0', nebB: '#1080a0', mode: 0, tint: [1, 1, 1], sat: 1.05, con: 1.05, bloom: 0.5, shafts: 0.4, rim: [0.4, 0.5, 0.7], key: 0.12, lamps: 1, bodies: [], grid: 0, lift: [0, 0, 0], vig: 0.35 };
const L = o => ({ ...base, ...o });
export const LOOKS = {
  ludus: L({ sky: 'day', az: 50, sun: '#fff1dc', sunI: 3.4, fogD: 0.0016, ground: '#4a5a30', sat: 1.12, exp: 0.95 }),
  forest: L({ sky: 'day', az: 200, el: 32, sun: '#ffe8c4', sunI: 3.6, fog: '#8fa8a0', fogD: 0.006, fogH: 0.05, ground: '#3a4028', env: 0.9, shafts: 0.8, sat: 1.08 }),
  autumn: L({ sky: 'autumn', az: 230, el: 24, sun: '#ffc890', sunI: 3.6, fogD: 0.0028, ground: '#6a4a28', tint: [1.05, 1, 0.94], sat: 1.12, shafts: 0.6 }),
  stacks: L({ sky: 'dawn', az: 100, el: 14, sun: '#ffb080', sunI: 2.6, skyK: 0.9, fog: '#6a6c80', fogD: 0.006, fogH: 0.03, ground: '#3a3430', env: 1.1, exp: 1.15, sat: 0.9, fill: 0.5, key: 0.2, shafts: 0.6 }),
  burn: L({ sky: 'storm', az: 120, el: 25, sun: '#ff9a60', sunI: 1.8, skyK: 0.6, skyTint: '#c09080', fog: '#4a3a38', fogD: 0.012, fogH: 0.02, ground: '#302420', env: 1.0, exp: 1.2, fill: 0.5, key: 0.25 }),
  gygax: L({ sky: 'gold', az: 110, el: 22, sun: '#ffc080', sunI: 3.8, fogD: 0.0022, ground: '#4a4430', sat: 1.12, shafts: 0.7, bodies: [[40, 28, 9, '#c8d8ff', 0], [75, 16, 4, '#ffd0a0', 0]] }),
  frobozz: L({ sky: 'dusk', az: 250, el: 18, sun: '#ffc8a0', sunI: 3.0, fog: '#6a7088', fogD: 0.007, fogH: 0.06, ground: '#30342a', env: 1.1, exp: 1.1, fill: 0.4, key: 0.2, shafts: 0.8 }),
  chthonia: L({ sky: 'storm', az: 120, el: 24, sun: '#ffc8a0', sunI: 3.6, skyK: 0.75, skyTint: '#dcc4c4', fog: '#6a5a64', fogD: 0.0012, fogH: 0.008, ground: '#3a3430', env: 1.0, exp: 1.05, con: 1.12, shafts: 0.7, fill: 0.4 }),
  crimson: L({ sky: 'storm', az: 120, el: 24, sun: '#ffc0a8', sunI: 3.4, skyK: 0.8, skyTint: '#ff7a6a', fog: '#6a3a3c', fogD: 0.0012, fogH: 0.008, ground: '#3a2420', env: 1.0, exp: 1.05, con: 1.12, shafts: 0.7, fill: 0.45, rim: [0.9, 0.4, 0.35] }),
  crater: L({ sky: 'overcast', az: 160, el: 40, sun: '#c8d0e0', sunI: 1.6, skyK: 0.7, fog: '#70747c', fogD: 0.006, ground: '#403c3a', sat: 0.7, exp: 1.1, fill: 0.5, key: 0.2 }),
  syrinx: L({ sky: 'overcast', az: 200, el: 30, sun: '#d0d4e0', sunI: 2.0, skyK: 0.75, skyTint: '#c8c8d0', fog: '#7a7c84', fogD: 0.004, ground: '#444448', sat: 0.8, exp: 1.1, fill: 0.4, key: 0.2, bodies: [[300, 30, 7, '#d8d8e0', 0], [325, 22, 4.5, '#e0d0c8', 0]] }),
  winter: L({ sky: 'overcast', az: 150, el: 35, sun: '#d8e0f0', sunI: 1.5, skyK: 0.7, skyTint: '#c0c8d8', fog: '#80889a', fogD: 0.012, fogH: 0.015, ground: '#60646c', sat: 0.8, exp: 1.1, fill: 0.6, key: 0.2, shafts: 0 }),
  oregon: L({ sky: 'day', az: 60, el: 45, sun: '#fff0d8', sunI: 3.4, fogD: 0.0012, ground: '#4a5a30', sat: 1.12, exp: 0.95 }),
  moonlit: L({ sky: 'night', mode: 0, az: 200, el: 35, sun: '#90a8e8', sunI: 1.3, skyK: 0.12, skyTint: '#8090c0', fog: '#141c30', fogD: 0.003, ground: '#14161c', env: 1.4, exp: 1.5, fill: 0.6, key: 0.3, stars: 1, shafts: 0.2 }),
  fog: L({ sky: 'overcast', az: 150, el: 35, sun: '#e0e0d8', sunI: 1.6, skyK: 0.9, fog: '#a0a4a0', fogD: 0.03, fogH: 0.05, ground: '#4a5040', sat: 0.85, fill: 0.6, key: 0.15, shafts: 0 }),
  neon: L({ mode: 1, az: 200, el: 50, sun: '#8090ff', sunI: 0.9, zen: '#05060f', hor: '#3a1a50', fog: '#241838', fogD: 0.006, fogH: 0.008, ground: '#101018', env: 1.6, exp: 1.3, fill: 0.7, key: 0.35, bloom: 0.9, shafts: 0, stars: 0.2, neb: 0.6, nebA: '#802080', nebB: '#1060a0', rim: [0.8, 0.3, 0.9], grid: 0 }),
  blade: L({ mode: 1, az: 250, el: 20, sun: '#ffb070', sunI: 2.6, zen: '#101820', hor: '#a06030', fog: '#5a4030', fogD: 0.004, fogH: 0.006, ground: '#201810', env: 1.2, exp: 1.15, fill: 0.5, key: 0.25, bloom: 0.8, shafts: 0.8, neb: 0.5, nebA: '#804020', nebB: '#204060', rim: [0.9, 0.6, 0.3] }),
  space: L({ mode: 2, az: 130, el: 30, sun: '#fff4e8', sunI: 3.6, zen: '#020308', hor: '#0a1020', fog: '#05070c', fogD: 0.0004, ground: '#202024', env: 1.0, exp: 1.1, fill: 0.5, key: 0.2, stars: 1.5, neb: 1, shafts: 0.3, bodies: [[230, 18, 22, '#c08858', 1], [60, 35, 5, '#8090b0', 0]] }),
  holodeck: L({ mode: 2, az: 70, el: 32, sun: '#fff0dc', sunI: 3.4, zen: '#020308', hor: '#0a1020', fog: '#05070c', fogD: 0.0004, ground: '#202024', env: 1.0, exp: 1.1, fill: 0.5, key: 0.2, stars: 1.5, neb: 1, shafts: 0.3, bodies: [[165, 20, 22, '#c08858', 1], [250, 30, 5, '#8090b0', 0]] }),
  ioi: L({ mode: 2, az: 100, el: 35, sun: '#e0ecff', sunI: 3.2, zen: '#020308', hor: '#0a1428', fog: '#060a14', fogD: 0.0005, ground: '#30343c', env: 1.1, exp: 1.05, fill: 0.6, key: 0.2, stars: 1.2, neb: 0.7, nebA: '#2040a0', nebB: '#4080c0', shafts: 0.2, bodies: [[200, -5, 40, '#a0a8b8', 2], [300, 25, 6, '#c08060', 0], [20, 30, 8, '#6080c0', 0]] }),
  vector: L({ mode: 3, az: 140, el: 50, sun: '#c0ffd0', sunI: 2.2, zen: '#000000', hor: '#001808', fog: '#000000', fogD: 0.002, ground: '#002008', env: 1.2, exp: 1.2, fill: 0.8, key: 0.3, bloom: 1.1, shafts: 0, rim: [0.2, 1, 0.4] }),
  hub: L({ sky: 'gold', az: 160, el: 26, sun: '#ffd8b0', sunI: 3.2, fogD: 0.0015, ground: '#504a48', sat: 1.1, bodies: [[330, 30, 14, '#80b0ff', 1]] }),
  kaiju: L({ sky: 'dusk', az: 120, el: 24, sun: '#ffb890', sunI: 3.2, fogD: 0.0006, fogK: 0.6, exp: 0.85, ground: '#404048', sat: 1.15, shafts: 0.6 }),
  // interiors
  room: L({ mode: 4, az: 140, el: 60, sun: '#ffd8a8', sunI: 1.4, zen: '#806048', hor: '#604030', fog: '#201810', fogD: 0.004, ground: '#402818', env: 0.9, exp: 1.25, fill: 0.7, key: 0.25, shafts: 0, bloom: 0.6 }),
  cold: L({ mode: 4, az: 140, el: 65, sun: '#d8e4ff', sunI: 1.6, zen: '#7080a0', hor: '#505868', fog: '#10141c', fogD: 0.004, ground: '#30343a', env: 0.9, exp: 1.15, fill: 0.7, key: 0.2, shafts: 0 }),
  tomb: L({ mode: 4, az: 140, el: 65, sun: '#ffb070', sunI: 0.9, zen: '#403028', hor: '#503020', fog: '#0c0806', fogD: 0.02, fogH: 0.02, ground: '#201408', env: 1.0, exp: 1.5, fill: 0.6, key: 0.35, shafts: 0, bloom: 0.8, lamps: 1.4, rim: [0.8, 0.5, 0.3] }),
  cave: L({ mode: 4, az: 140, el: 65, sun: '#a0c0ff', sunI: 0.9, zen: '#283040', hor: '#303848', fog: '#06080c', fogD: 0.02, ground: '#181818', env: 1.0, exp: 1.5, fill: 0.6, key: 0.35, shafts: 0, bloom: 0.8, lamps: 1.4 }),
  arcade: L({ mode: 4, az: 140, el: 65, sun: '#c0a0ff', sunI: 1.0, zen: '#403060', hor: '#603050', fog: '#0c0814', fogD: 0.012, ground: '#201828', env: 1.1, exp: 1.35, fill: 0.7, key: 0.3, shafts: 0, bloom: 0.9, rim: [0.8, 0.4, 1] }),
  club: L({ mode: 4, az: 140, el: 60, sun: '#a080ff', sunI: 1.2, zen: '#3020a0', hor: '#8020a0', fog: '#100830', fogD: 0.006, ground: '#201060', env: 1.3, exp: 1.3, fill: 0.8, key: 0.35, shafts: 0, bloom: 1.1, rim: [0.4, 0.6, 1.2] }),
  abyss: L({ mode: 2, az: 140, el: 50, sun: '#ffc0a0', sunI: 2.4, zen: '#000000', hor: '#180808', fog: '#080404', fogD: 0.008, fogH: 0.01, ground: '#100808', env: 1.2, exp: 1.3, fill: 0.7, key: 0.3, stars: 0.3, neb: 0.6, nebA: '#801010', nebB: '#401060', shafts: 0, bloom: 0.8, rim: [1, 0.4, 0.3] }),
  gilded: L({ mode: 4, az: 140, el: 60, sun: '#ffe0b0', sunI: 1.3, zen: '#a08050', hor: '#806040', fog: '#302010', fogD: 0.004, ground: '#604020', env: 0.8, exp: 0.95, fill: 0.5, key: 0.2, shafts: 0, bloom: 0.7 }),
  hangar: L({ mode: 4, az: 140, el: 65, sun: '#c8dcff', sunI: 1.8, zen: '#506080', hor: '#404858', fog: '#0c1018', fogD: 0.006, ground: '#282c34', env: 1.0, exp: 1.2, fill: 0.7, key: 0.25, shafts: 0, bloom: 0.7 }),
  void: L({ mode: 2, az: 140, el: 70, sun: '#c0d0ff', sunI: 2.0, zen: '#000000', hor: '#000004', fog: '#000000', fogD: 0.01, ground: '#000000', env: 1.0, exp: 1.3, fill: 0.6, key: 0.3, stars: 0.4, shafts: 0, bloom: 1 }),
  dream: L({ sky: 'storm', az: 200, el: 20, sun: '#ff8060', sunI: 2.4, skyK: 0.6, skyTint: '#ff8070', fog: '#502820', fogD: 0.01, ground: '#301810', env: 1.1, exp: 1.2, fill: 0.6, key: 0.3, sat: 0.9 }),
};

// Photographed surroundings that light places without a photographed sky: [probe, share of the probe's own colour].
const PROBE = { neon: ['city', 0.5], blade: ['city', 0.3], space: ['studio', 0.2], holodeck: ['studio', 0.2], ioi: ['lobby', 0.4], vector: ['neon', 0], abyss: ['cave', 0.1], void: ['studio', 0.2],
  room: ['lounge', 0.5], cold: ['lobby', 0.5], tomb: ['cellar', 0.4], cave: ['cave', 0.3], arcade: ['neon', 0.6], club: ['neon', 0.7], gilded: ['hall', 0.5], hangar: ['hangar', 0.5] };
// Strength of light scattered in the air.
const VOL = { forest: 1.6, frobozz: 1.5, autumn: 1.2, gygax: 1.3, stacks: 1.4, burn: 1.3, chthonia: 1.2, crimson: 1.2, blade: 1.6, neon: 1.3, fog: 1.2, dream: 1.3, moonlit: 1.2, tomb: 1.6, cave: 1.6, arcade: 1.2, club: 1.6, gilded: 1.2, hangar: 1.3, ioi: 0.4, space: 0.5, holodeck: 0.5, vector: 0, void: 0.3 };

export function resolve(name) {
  const o = typeof name === 'string' ? LOOKS[name] || LOOKS.ludus : L(name), s = o.sky && SKIES[o.sky];
  const r = { ...o, name };
  for (const k of ['sun', 'skyTint', 'ground', 'zen', 'hor', 'nebA', 'nebB']) r[k] = C(o[k]);
  if (s) {
    r.mode = 0; r.range = s.r;
    r.zen = new THREE.Color(...s.zen).multiply(r.skyTint).multiplyScalar(o.skyK); r.hor = new THREE.Color(...s.hor).multiply(r.skyTint).multiplyScalar(o.skyK);
    r.rot = s.u - o.az / 360; r.visEl = s.el;
  } else { r.rot = 0; const p = PROBE[name] || (o.mode === 4 ? ['lounge', 0.4] : ['studio', 0.2]); r.probe = p[0]; r.probeHue = p[1]; }
  r.vol = o.vol ?? VOL[name] ?? 1;
  r.fog = o.fog ? C(o.fog) : r.hor.clone().multiplyScalar(0.8 * o.fogK);
  const a = o.az * Math.PI / 180, e = o.el * Math.PI / 180;
  r.dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  return r;
}

export function makeSky(noise) {
  const U = v => ({ value: v });
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { tNoise: U(noise), tSky: U(null), uSun: U(new THREE.Vector3()), uSunCol: U(C(0)), uZen: U(C(0)), uHor: U(C(0)), uGround: U(C(0)), uFogC: U(C(0)), uTint: U(C(0)), uNebA: U(C(0)), uNebB: U(C(0)),
      uK: U(new THREE.Vector4()), uProbe: U(new THREE.Vector4()), uMode: U(0), uEnv: U(0), uTime: U(0), uFlash: U(0), uB: U([0, 1, 2].map(() => new THREE.Vector4(0, 1, 0, 0))), uBC: U([0, 1, 2].map(() => new THREE.Vector4())) },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `precision highp float; varying vec3 vD;
uniform sampler2D tNoise, tSky; uniform vec3 uSun, uSunCol, uZen, uHor, uGround, uFogC, uTint, uNebA, uNebB; uniform vec4 uK, uProbe, uB[3], uBC[3]; uniform float uMode, uEnv, uTime, uFlash;
float h1(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float nz(vec3 d, float f){ vec3 w = abs(d); w = w * w; w /= w.x + w.y + w.z; return texture2D(tNoise, d.yz * f).r * w.x + texture2D(tNoise, d.xz * f + 0.3).r * w.y + texture2D(tNoise, d.xy * f + 0.6).r * w.z; }
float fbm3(vec3 d){ return nz(d, 0.35) * 0.6 + nz(d, 1.1) * 0.28 + nz(d, 3.1) * 0.12; }
vec3 stars(vec3 d){ vec3 c = vec3(0.0); for (int i = 0; i < 2; i++) { float k = i == 0 ? 180.0 : 420.0; vec3 g = floor(d * k); float h = h1(g + float(i) * 7.0);
  if (h > 0.996) { vec3 o = (fract(d * k) - 0.5); float s = smoothstep(0.5, 0.0, length(o)); c += mix(vec3(1.0, 0.8, 0.6), vec3(0.7, 0.8, 1.0), fract(h * 77.0)) * s * (0.5 + 4.0 * pow(fract(h * 911.0), 4.0)); } } return c; }
void main(){
  vec3 d = normalize(vD); float y = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
  vec3 col;
  if (uMode < 0.5) {
    float u = atan(d.x, d.z) / 6.2831853 + uK.y; float v = acos(clamp(d.y, -0.09, 1.0)) / 3.1415927 / 0.53125;
    col = pow(textureLod(tSky, vec2(u, min(v, 0.995)), uEnv * 3.0).rgb, vec3(2.4)) * uK.x * uTint;
    col = mix(col, uFogC, exp(-y * 14.0) * 0.55);
    if (uK.z > 0.0 && uEnv < 0.5) col += stars(d) * uK.z * 0.5;
  } else if (uMode < 1.5) {
    col = mix(uHor, uZen, pow(y, 0.4));
    col += uSunCol * (pow(s, 6.0) * 0.3 + pow(s, 60.0) * 0.6);
    float n = fbm3(d * vec3(1.0, 2.5, 1.0) + uTime * 0.004);
    col = mix(col, mix(uNebA, uNebB, nz(d, 0.2)) * (0.3 + n), smoothstep(0.4, 0.75, n) * uK.w * 0.6);
    col += stars(d) * uK.z * smoothstep(0.2, 0.6, y);
    if (uEnv < 0.5) col += uSunCol * smoothstep(0.9995, 0.9998, s) * 8.0;
  } else if (uMode < 2.5) {
    col = mix(uHor, uZen, abs(d.y));
    if (uK.w > 0.0) { float band = exp(-abs(dot(d, normalize(vec3(0.4, 0.8, 0.3)))) * 3.0); float n = fbm3(d), m = fbm3(d.zxy + 3.0);
      col += (mix(uNebA, uNebB, smoothstep(0.35, 0.65, m)) * smoothstep(0.38, 0.8, n) * (0.25 + band) * 0.9 + vec3(0.05, 0.05, 0.07) * band) * uK.w; }
    if (uEnv < 0.5) { col += stars(d) * uK.z; col += uSunCol * (smoothstep(0.9996, 0.9998, s) * 20.0 + pow(s, 200.0) * 1.5 + pow(s, 12.0) * 0.08); }
    else col += vec3(0.25, 0.27, 0.32) * (0.5 + 0.5 * d.y) + uSunCol * pow(s, 8.0) * 0.5;
  } else if (uMode < 3.5) {
    float a = atan(d.x, d.z) * 6.0; float seg = floor(a), f = fract(a);
    float h0 = 0.04 + 0.12 * h1(vec3(seg, 1.0, 2.0)), h1v = 0.04 + 0.12 * h1(vec3(seg + 1.0, 1.0, 2.0));
    float ridge = mix(h0, h1v, f); float vol = 0.22 - abs(atan(d.x, -d.z)) * 0.9; if (abs(atan(d.x, -d.z)) < 0.03) vol = 0.19;
    ridge = max(ridge, vol);
    col = vec3(0.0);
    float ln = smoothstep(0.004, 0.0, abs(d.y - ridge)) + smoothstep(0.003, 0.0, abs(d.y)) ;
    col += vec3(0.2, 2.4, 0.6) * ln;
    vec2 g = floor(vec2(atan(d.x, -d.z), d.y - uTime * 0.03) * 160.0);
    if (d.y > 0.19 && d.y < 0.32 && abs(atan(d.x, -d.z)) < (d.y - 0.18) * 0.8 && h1(vec3(g, 3.0)) > 0.93) col += vec3(0.2, 2.0, 0.5);
    if (uEnv > 0.5) col += vec3(0.1, 0.3, 0.15) * (0.6 + 0.4 * d.y);
  } else {
    col = mix(uHor, uZen, smoothstep(-0.2, 0.8, d.y));
    if (uEnv > 0.5) { // soft boxes so metal reads indoors
      float a = atan(d.x, d.z);
      float box = smoothstep(0.75, 0.9, sin(a * 3.0)) * smoothstep(0.0, 0.1, d.y) * smoothstep(0.6, 0.45, d.y);
      col = col * 0.8 + uSunCol * box * 1.6 + uSunCol * smoothstep(0.8, 0.95, d.y) * 1.2;
    } else col = uFogC;
  }
  if (uEnv > 0.5 && uMode > 0.5) { // light the scene from a photographed room or street, graded to this place
    vec3 pr = pow(textureLod(tSky, vec2(atan(d.x, d.z) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.1415927), 1.0).rgb, vec3(2.4)) * 24.0;
    vec3 own = uMode > 3.5 ? mix(uHor, uZen, 0.5) * 0.8 + uSunCol * 0.16 : uMode > 2.5 ? vec3(0.08, 0.24, 0.12) : uMode > 1.5 ? vec3(0.2, 0.215, 0.255) + uHor * 0.5 : mix(uHor, uZen, 0.4) + uSunCol * 0.03;
    float pl = dot(pr, vec3(0.2126, 0.7152, 0.0722));
    vec3 graded = mix(vec3(pl), pr * uProbe.rgb, uProbe.a) * own;
    col = mix(col, graded, uMode > 3.5 ? 0.85 : 0.6);
  }
  for (int i = 0; i < 3; i++) {
    if (uB[i].w <= 0.0) continue;
    vec3 c = uB[i].xyz; float r = uB[i].w; vec3 bc = uBC[i].rgb; float kind = uBC[i].w;
    vec3 tx = normalize(cross(c, vec3(0.2, 1.0, 0.1))), ty = cross(tx, c);
    float dc = dot(d, c); if (dc < 0.0) continue;
    vec2 q = vec2(dot(d, tx), dot(d, ty)) / (r * dc); float l = length(q);
    if (kind > 0.5 && kind < 1.5) { vec2 rq = vec2(q.x, q.y * 3.6); float rl = length(rq);
      if (rl > 1.35 && rl < 2.3 && (l > 1.0 || q.y < 0.0)) { float b = 0.5 + 0.5 * sin(rl * 40.0) * sin(rl * 13.0); col = mix(col, bc * (0.5 + 0.5 * b) * (uMode < 0.5 ? 1.4 : 0.9), 0.55 * b + 0.15); if (l < 1.0) continue; } }
    if (l < 1.0) {
      vec3 n = tx * q.x + ty * q.y - c * sqrt(1.0 - l * l);
      float lit = max(dot(n, uSun), 0.0);
      vec3 t = kind > 0.5 && kind < 1.5 ? bc * (0.7 + 0.5 * texture2D(tNoise, vec2(q.x * 0.15 + q.y * 0.1, q.y * 0.9)).r) : bc * (0.6 + 0.8 * texture2D(tNoise, q * 0.5 + float(i)).g);
      vec3 pc = t * (lit * 1.6 + 0.02);
      if (kind > 1.5) { // a machine world: plated hull, lit seams and city grids on the night side
        vec3 rf = reflect(d, n); vec2 sp = vec2(atan(n.x, -n.z), asin(clamp(n.y, -1.0, 1.0)));
        vec2 g = sp * vec2(14.0, 22.0); g.x += floor(g.y) * 0.37; vec2 id = floor(g), f = fract(g); float h = h1(vec3(id, 5.0));
        vec2 g2 = sp * vec2(70.0, 110.0); float h2 = h1(vec3(floor(g2), 9.0));
        float seam = smoothstep(0.0, 0.06, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
        float trench = smoothstep(0.012, 0.02, abs(sp.y - 0.12));
        vec3 hull = bc * (0.55 + 0.5 * h) * (0.85 + 0.3 * h2) * mix(0.45, 1.0, seam) * mix(0.3, 1.0, trench);
        pc = hull * (0.05 + 0.75 * lit) + bc * 0.12 * smoothstep(-0.2, 1.0, rf.y) + uSunCol * pow(max(dot(rf, uSun), 0.0), 40.0) * 1.5 * seam;
        float city = smoothstep(0.5, 0.7, texture2D(tNoise, sp * 0.8).r) * step(0.72, h2);
        pc += vec3(0.35, 0.6, 1.0) * (city * 0.9 + (1.0 - seam) * step(0.7, h) * 0.5 + (1.0 - trench) * 0.6) * (1.0 - 0.7 * lit);
      }
      pc += bc * pow(l, 6.0) * 0.5 * (0.2 + lit);
      col = uMode < 0.5 ? col + pc * 0.45 : mix(col, pc, smoothstep(1.0, 0.985, l));
    } else col += bc * exp(-(l - 1.0) * 14.0) * 0.25;
  }
  if (uEnv > 0.5 && uMode > 0.5) col = mix(col, uGround * (uMode > 3.5 ? 1.0 : 0.6), smoothstep(-0.1, -0.6, d.y) * 0.6);
  else if (uMode < 1.5 || uMode > 3.5) col = mix(col, uEnv > 0.5 ? uGround * (uMode > 3.5 ? 1.0 : 0.6) : (uMode > 3.5 ? uFogC : uFogC * 0.8), smoothstep(0.0, -0.06, d.y));
  else if (uEnv > 0.5) col = mix(col, uGround, smoothstep(0.0, -0.2, d.y));
  col += uFlash * vec3(0.7, 0.8, 1.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

export function applySky(sky, r, tex) {
  const u = sky.material.uniforms;
  u.tSky.value = tex || null;
  if (r.probe) { const a = PROBES[r.probe]; u.uProbe.value.set(0.5 / a[0], 0.5 / a[1], 0.5 / a[2], r.probeHue); } u.uMode.value = r.mode; u.uSun.value.copy(r.dir); u.uSunCol.value.copy(r.sun);
  u.uZen.value.copy(r.zen); u.uHor.value.copy(r.hor); u.uGround.value.copy(r.ground); u.uFogC.value.copy(r.fog); u.uTint.value.copy(r.skyTint);
  u.uNebA.value.copy(r.nebA); u.uNebB.value.copy(r.nebB); u.uK.value.set((r.range || 1) * r.skyK, r.rot, r.stars, r.neb);
  for (let i = 0; i < 3; i++) {
    const b = r.bodies[i];
    if (!b) { u.uB.value[i].w = 0; continue; }
    const a = b[0] * Math.PI / 180, e = b[1] * Math.PI / 180, c = C(b[3]);
    u.uB.value[i].set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e), Math.tan(b[2] * Math.PI / 180));
    u.uBC.value[i].set(c.r, c.g, c.b, b[4]);
  }
}
