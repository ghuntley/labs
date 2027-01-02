// Sky dome and the moods each set is lit with. Photographed panoramas supply the light and the clouds.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { U } from './mats.js';
import { ENVS, HDRI_GLSL, envFor, envGain, domeMean } from './hdri.js';

const C = h => new THREE.Color(h);

// top, horizon, ground, sun colour, sun strength, sun elevation/azimuth (deg), fog density, exposure
const OUT = { glow: '#ffffff', glowK: 0.1, el: 40, az: 150, cloud: 0.4, cloudC: '#ffffff', stars: 0, fog: 0.002, fall: 0.008, exp: 1, env: 1, wet: 0, field: 1, bloom: 0.05, amb: 0.35, tint: [[0.94, 1.0, 1.06], [1.04, 1.0, 0.96]], sat: 1, rim: [0.12, 0.13, 0.15], night: 0.2 };
const IN = { ...OUT, glow: '#a0c0ff', el: 62, az: 35, cloud: 0, cloudC: '#000000', fog: 0.008, fall: 0.05, exp: 1.3, env: 1.5, field: 3.2, fieldH: 6, bloom: 0.065, amb: 0.8, rim: [0.2, 0.24, 0.3], disc: 0, inside: 1, panels: 1, sat: 0.95 };
const o = (b, x) => ({ ...b, ...x });
export const MOODS = {
  day: o(OUT, { top: '#2f5f9e', hor: '#c4cfd6', gnd: '#4a443c', glow: '#fff0d8', glowK: 0.2, sun: '#fff0dc', sunK: 3.4, el: 45, exp: 0.85, env: 0.9, field: 0.6, bloom: 0.04, rays: 0.3, night: 0.1 }),
  tropic: o(OUT, { top: '#1f5aa8', hor: '#bcd4e2', gnd: '#5a5448', glow: '#fff0d8', glowK: 0.25, sun: '#fff2e0', sunK: 3.6, el: 34, az: 200, cloud: 0.45, fog: 0.00035, fall: 0.002, exp: 0.85, env: 0.9, field: 0.5, bloom: 0.045, sat: 1.1, rays: 0.4, night: 0.1 }),
  golden: o(OUT, { top: '#3a5a88', hor: '#e8b888', gnd: '#3a3028', glow: '#ffb060', glowK: 0.4, sun: '#ffc890', sunK: 3.2, el: 18, az: 210, cloud: 0.45, cloudC: '#ffd8b0', fog: 0.0012, exp: 0.95, bloom: 0.055, tint: [[0.92, 0.98, 1.08], [1.08, 1.0, 0.9]], sat: 1.08, rim: [0.3, 0.2, 0.1], rays: 0.6, night: 0.3, grade: 0.65 }),
  dawn: o(OUT, { top: '#34486c', hor: '#d0a898', gnd: '#2a2c30', glow: '#ffa880', glowK: 0.35, sun: '#ffc0a0', sunK: 2.2, el: 9, az: 200, cloud: 0.55, cloudC: '#b0a0a8', fog: 0.004, fall: 0.012, exp: 1.1, env: 1.1, wet: 0.15, field: 1.5, bloom: 0.065, amb: 0.45, tint: [[0.9, 0.98, 1.12], [1.06, 1.0, 0.96]], sat: 0.95, rim: [0.25, 0.22, 0.25], rays: 0.5, night: 0.5, grade: 0.7 }),
  reddawn: o(OUT, { top: '#1e2a50', hor: '#d86a48', gnd: '#1a1416', glow: '#ff5030', glowK: 0.45, sun: '#ff9068', sunK: 2.3, el: 6, az: 180, cloud: 0.5, cloudC: '#b05850', stars: 0.1, fog: 0.003, exp: 1.2, env: 1.2, field: 2, bloom: 0.07, amb: 0.5, tint: [[0.9, 0.94, 1.12], [1.1, 0.98, 0.9]], sat: 1.05, rim: [0.5, 0.25, 0.18], rays: 0.6, night: 0.7, grade: 0.8 }),
  overcast: o(OUT, { top: '#5c6670', hor: '#a0a8ae', gnd: '#2c2e30', glowK: 0.05, sun: '#dfe6ee', sunK: 1.3, el: 50, az: 120, cloud: 0.95, cloudC: '#9aa2aa', fog: 0.0045, fall: 0.01, env: 1.2, wet: 0.35, field: 1.2, amb: 0.45, tint: [[0.92, 1.0, 1.06], [1.02, 1.0, 0.98]], sat: 0.85, rim: [0.15, 0.17, 0.2], night: 0.4, disc: 0 }),
  rain: o(OUT, { top: '#3e464e', hor: '#7c858c', gnd: '#1e2022', glowK: 0.04, sun: '#cfd8e2', sunK: 1.1, el: 55, az: 120, cloud: 1, cloudC: '#70787e', fog: 0.007, fall: 0.006, exp: 1.2, env: 1.3, wet: 0.7, field: 1.5, amb: 0.55, tint: [[0.9, 1.0, 1.08], [1.0, 1.0, 1.0]], sat: 0.8, rim: [0.18, 0.2, 0.24], night: 0.6, disc: 0 }),
  gloom: o(OUT, { top: '#1a2230', hor: '#5a5a66', gnd: '#14161a', glow: '#c07050', glowK: 0.25, sun: '#c0a8b0', sunK: 1.2, el: 12, az: 200, cloud: 0.85, cloudC: '#4a4c58', fog: 0.005, fall: 0.01, exp: 1.35, env: 1.4, wet: 0.5, field: 3.5, bloom: 0.08, amb: 0.5, tint: [[0.88, 0.98, 1.1], [1.08, 0.98, 0.92]], sat: 0.9, rim: [0.25, 0.28, 0.35], night: 0.9, disc: 0.3, grade: 1, punch: 2.2, skyGain: 0.7 }),
  night: o(OUT, { top: '#05080f', hor: '#1e2230', gnd: '#0a0a0c', glow: '#ff7a30', glowK: 0.1, sun: '#8fa8e0', sunK: 0.9, el: 38, az: 140, cloud: 0.55, cloudC: '#262630', stars: 0.3, fog: 0.006, fall: 0.012, exp: 1.6, env: 1.4, wet: 0.8, field: 5, bloom: 0.09, amb: 0.55, tint: [[0.85, 0.95, 1.15], [1.08, 1.0, 0.92]], rim: [0.25, 0.3, 0.45], night: 1 }),
  sunset: o(OUT, { top: '#2a3a6a', hor: '#f09a58', gnd: '#2a201c', glow: '#ff7030', glowK: 0.5, sun: '#ff9a58', sunK: 3.0, el: 7, az: 180, cloud: 0.5, cloudC: '#e08a68', fog: 0.0016, fall: 0.004, exp: 1.05, env: 1.1, bloom: 0.07, amb: 0.45, tint: [[0.9, 0.95, 1.12], [1.12, 0.98, 0.86]], sat: 1.1, rim: [0.5, 0.28, 0.14], rays: 0.7, night: 0.5, grade: 0.85 }),
  haze: o(OUT, { top: '#6a7480', hor: '#c8c0b0', gnd: '#3a342c', glow: '#ffd8a0', glowK: 0.15, sun: '#ffe8c8', sunK: 2.2, el: 35, az: 150, cloud: 0.7, cloudC: '#c8c0b4', fog: 0.004, fall: 0.008, exp: 1.0, env: 1.1, field: 1, amb: 0.45, tint: [[0.98, 1.0, 1.02], [1.06, 1.0, 0.92]], sat: 0.85, rim: [0.2, 0.18, 0.15], night: 0.2, disc: 0.5, grade: 0.8, rays: 0.3 }),
  // skies of Trisolaris
  starry: o(OUT, { top: '#03060e', hor: '#141c30', gnd: '#08090c', glow: '#304a80', glowK: 0.12, sun: '#8aa4e8', sunK: 0.8, el: 40, az: 150, cloud: 0, cloudC: '#101420', stars: 1.6, fog: 0.004, fall: 0.008, exp: 1.7, env: 1.6, field: 5, bloom: 0.09, amb: 0.6, tint: [[0.85, 0.95, 1.18], [1.05, 1.0, 0.96]], rim: [0.3, 0.38, 0.6], night: 1, disc: 0, milky: 1 }),
  frost: o(OUT, { top: '#101c38', hor: '#5a7098', gnd: '#1a2030', glow: '#6080c0', glowK: 0.2, sun: '#a8c4ff', sunK: 1.3, el: 10, az: 230, cloud: 0.15, cloudC: '#506080', stars: 0.8, fog: 0.005, fall: 0.01, exp: 1.45, env: 1.4, field: 4, bloom: 0.08, amb: 0.6, tint: [[0.84, 0.96, 1.2], [0.96, 1.02, 1.1]], sat: 0.85, rim: [0.35, 0.45, 0.7], night: 0.9, disc: 0, grade: 1 }),
  scorch: o(OUT, { top: '#6a2a14', hor: '#f08a40', gnd: '#3a2014', glow: '#ff6020', glowK: 0.5, sun: '#ffa060', sunK: 3.6, el: 16, az: 190, cloud: 0.2, cloudC: '#c06030', fog: 0.0025, fall: 0.006, exp: 0.95, env: 1.1, field: 1, bloom: 0.08, amb: 0.5, tint: [[1.0, 0.95, 0.95], [1.12, 0.98, 0.84]], sat: 1.1, rim: [0.6, 0.3, 0.12], night: 0.1, disc: 0, grade: 1, rays: 0.5 }),
  inferno: o(OUT, { top: '#3a0c04', hor: '#ff6a20', gnd: '#200c06', glow: '#ff4010', glowK: 0.6, sun: '#ff7a38', sunK: 3.4, el: 10, az: 180, cloud: 0, cloudC: '#802008', fog: 0.003, fall: 0.006, exp: 1.0, env: 1.3, field: 2, bloom: 0.09, amb: 0.55, tint: [[1.05, 0.92, 0.9], [1.12, 0.96, 0.82]], sat: 1.1, rim: [0.8, 0.3, 0.1], night: 0.1, disc: 0, rays: 0.4 }),
  ash: o(OUT, { top: '#2a2422', hor: '#7a5a48', gnd: '#14100e', glow: '#c04a20', glowK: 0.25, sun: '#d0a088', sunK: 1.2, el: 20, az: 180, cloud: 0.9, cloudC: '#4a3e38', fog: 0.006, fall: 0.008, exp: 1.35, env: 1.4, field: 3, bloom: 0.08, amb: 0.55, tint: [[0.95, 0.98, 1.05], [1.08, 0.98, 0.9]], sat: 0.7, rim: [0.4, 0.25, 0.18], night: 0.8, disc: 0, grade: 1, punch: 1.8 }),
  dusk: o(OUT, { top: '#1a2040', hor: '#a05a50', gnd: '#14100e', glow: '#ff7040', glowK: 0.35, sun: '#ff9070', sunK: 1.5, el: 4, az: 160, cloud: 0.3, cloudC: '#6a4048', stars: 0.5, fog: 0.003, fall: 0.008, exp: 1.35, env: 1.4, field: 3, bloom: 0.08, amb: 0.6, tint: [[0.9, 0.94, 1.14], [1.1, 0.98, 0.9]], sat: 1.0, rim: [0.5, 0.3, 0.3], night: 0.8, disc: 0, grade: 1 }),
  cmb: o(OUT, { top: '#3a0806', hor: '#5a100a', gnd: '#100404', glow: '#ff3020', glowK: 0.1, sun: '#ff5040', sunK: 0.8, el: 60, az: 180, cloud: 0, cloudC: '#000000', stars: 0, fog: 0.006, fall: 0.008, exp: 1.4, env: 1.4, field: 3, bloom: 0.1, amb: 0.6, tint: [[1.05, 0.9, 0.9], [1.1, 0.95, 0.9]], rim: [0.6, 0.15, 0.1], night: 1, disc: 0 }),
  ruin: o(OUT, { top: '#1c0808', hor: '#7a2a1c', gnd: '#140c0a', glow: '#ff3a18', glowK: 0.3, sun: '#ff7a58', sunK: 1.7, el: 11, az: 180, cloud: 0.25, cloudC: '#3a1410', fog: 0.0032, fall: 0.006, exp: 1.35, env: 1.4, field: 2.5, bloom: 0.08, amb: 0.6, tint: [[0.95, 0.95, 1.08], [1.1, 0.96, 0.9]], sat: 0.9, rim: [0.5, 0.2, 0.12], night: 0.1, disc: 0, grade: 1 }),
  crater: o(OUT, { top: '#4a4a50', hor: '#b8a888', gnd: '#2a2824', glow: '#ffd890', glowK: 0.25, sun: '#ffe0b0', sunK: 2.0, el: 30, az: 160, cloud: 0.7, cloudC: '#a89c90', fog: 0.005, fall: 0.01, exp: 1.05, env: 1.1, amb: 0.45, sat: 0.85, rim: [0.2, 0.18, 0.15], disc: 0.4, rays: 0.3, grade: 0.9 }),
  void: o(OUT, { top: '#000000', hor: '#0c0606', gnd: '#000000', glow: '#ff3010', glowK: 0.06, sun: '#ff6a48', sunK: 0.9, el: 50, az: 30, cloud: 0, cloudC: '#000000', stars: 0.4, fog: 0.012, fall: 0.004, exp: 1.5, env: 1.5, wet: 0.7, field: 5, bloom: 0.12, amb: 0.5, rim: [0.5, 0.35, 0.2], disc: 0 }),
  ideatic: o(OUT, { top: '#020308', hor: '#0a0c1c', gnd: '#04050c', glow: '#6080c0', glowK: 0.1, sun: '#ffe8c8', sunK: 1.6, el: 40, az: 30, cloud: 0, cloudC: '#000000', stars: 2.2, fog: 0.0004, fall: 0.001, exp: 1.3, env: 1.5, field: 3, bloom: 0.13, amb: 0.6, tint: [[0.95, 0.95, 1.12], [1.06, 1.0, 0.96]], sat: 1.15, rim: [0.5, 0.45, 0.7], disc: 0, nebula: 1 }),
  // interiors
  warm: o(IN, { top: '#2a2018', hor: '#4a3828', gnd: '#1a140e', glow: '#ffb070', glowK: 0.2, sun: '#ffd8b0', sunK: 1.5, fog: 0.006, field: 3, tint: [[0.95, 0.97, 1.05], [1.06, 1.0, 0.93]], sat: 1.02, rim: [0.3, 0.22, 0.15] }),
  cold: o(IN, { top: '#1c2228', hor: '#30383e', gnd: '#121416', sun: '#d8e8ff', sunK: 1.4, fog: 0.01, exp: 1.35, wet: 0.12, field: 3.5, tint: [[0.9, 1.0, 1.08], [1.0, 1.02, 1.0]], sat: 0.9 }),
  dim: o(IN, { top: '#08090c', hor: '#14161a', gnd: '#080808', glow: '#ff8030', sun: '#c0c8d8', sunK: 0.9, fog: 0.02, exp: 1.6, env: 1.8, wet: 0.25, field: 5, bloom: 0.09, amb: 0.9, tint: [[0.9, 0.98, 1.1], [1.08, 1.0, 0.92]], rim: [0.3, 0.32, 0.4], panels: 0.4 }),
  dark: o(IN, { top: '#040506', hor: '#0a0b0e', gnd: '#040404', glow: '#4060a0', glowK: 0.05, sun: '#90a0c0', sunK: 0.35, fog: 0.025, exp: 1.8, env: 1.6, wet: 0.2, field: 5, bloom: 0.1, amb: 0.8, tint: [[0.88, 0.98, 1.15], [1.05, 1.0, 0.95]], rim: [0.25, 0.3, 0.42], panels: 0.15 }),
  bright: o(IN, { top: '#6a7078', hor: '#8a9098', gnd: '#40444a', glow: '#ffffff', sun: '#f4f8ff', sunK: 1.8, el: 68, fog: 0.004, exp: 1.0, env: 1.2, wet: 0.15, field: 1.5, bloom: 0.05, amb: 0.6, tint: [[0.95, 1.0, 1.05], [1.02, 1.0, 0.98]], rim: [0.12, 0.14, 0.16] }),
  alarm: o(IN, { top: '#140404', hor: '#2a0c0a', gnd: '#0a0404', glow: '#ff2010', glowK: 0.2, sun: '#ff9080', sunK: 1.0, fog: 0.018, exp: 1.5, env: 1.6, wet: 0.3, field: 5, bloom: 0.1, amb: 0.9, rim: [0.5, 0.2, 0.15], panels: 0.5 }),
  memory: o(IN, { top: '#3a3028', hor: '#6a5848', gnd: '#201a14', glow: '#ffc080', glowK: 0.3, sun: '#ffe0c0', sunK: 1.7, fog: 0.03, fogC: '#6a5a4c', exp: 1.25, field: 2.5, bloom: 0.12, sat: 0.6, vig: 0.6, tint: [[1.0, 0.98, 0.98], [1.1, 1.0, 0.88]], rim: [0.4, 0.32, 0.24] }),
  ember: o(IN, { top: '#140c08', hor: '#2a1a10', gnd: '#0c0806', glow: '#ff7020', glowK: 0.2, sun: '#ffb080', sunK: 0.9, fog: 0.018, exp: 1.6, env: 1.7, field: 5, bloom: 0.09, amb: 0.9, tint: [[0.92, 0.97, 1.08], [1.1, 1.0, 0.88]], sat: 1.05, rim: [0.5, 0.3, 0.16], panels: 0.2 }),
  alien: o(IN, { top: '#081018', hor: '#142430', gnd: '#060a0e', glow: '#30c0ff', glowK: 0.2, sun: '#a0d8ff', sunK: 1.1, fog: 0.016, exp: 1.5, env: 1.8, wet: 0.35, field: 4.5, bloom: 0.09, amb: 0.8, tint: [[0.88, 1.0, 1.14], [1.02, 1.02, 1.0]], sat: 1.05, rim: [0.2, 0.5, 0.7], panels: 0.6 }),
  // daylit interiors: real sky outside the windows
  office: o(OUT, { top: '#4a78b0', hor: '#c8d4dc', gnd: '#4a4844', glow: '#fff0d8', glowK: 0.15, sun: '#fff4e6', sunK: 1.7, el: 55, az: 160, cloud: 0.4, fog: 0.0012, fall: 0.004, exp: 1.05, env: 0.8, wet: 0.1, field: 1.8, fieldH: 6, amb: 0.55, inside: 1, rim: [0.15, 0.16, 0.18], night: 0.1, disc: 0.6 }),
};

export function makeSky() {
  const u = {
    tNoise: U.tCloud, uTime: U.uTime, uSunDir: U.uSunDir,
    uTop: { value: C(0) }, uHor: { value: C(0) }, uGnd: { value: C(0) }, uGlow: { value: C(0) }, uSunC: { value: C(0) }, uCloudC: { value: C(0) },
    uP: { value: new THREE.Vector4() }, // cloud, stars, neon, disc
    uQ: { value: new THREE.Vector4() }, // capture, panels, gain, 0
    uR: { value: new THREE.Vector4() }, // milky way, nebula
    uB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 0, 0)) }, // bodies: direction and angular radius
    uBc: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, // colour and kind
    uX: { value: new THREE.Vector4() }, // phenomenon, its strength, pulse, time since it began
    uXd: { value: new THREE.Vector3(0, 0.5, -1).normalize() },
    tEnv: { value: null }, uEnv: { value: new THREE.Vector4() }, // turn, share of the light, share of the visible sky, open sky
    uBand: { value: new THREE.Vector4(1, 1, 1, 1) }, uEnvG: { value: new THREE.Vector4(1, 0, 1, 0) }, // 1/span, grading, contrast, brightness
    uEnvGain: { value: new THREE.Vector3(1, 1, 1) }, uEnvMean: { value: new THREE.Vector3() },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: COMMON + HDRI_GLSL + `
      varying vec3 vD; uniform sampler2D tNoise; uniform float uTime; uniform vec3 uSunDir, uTop, uHor, uGnd, uGlow, uSunC, uCloudC; uniform vec4 uP, uQ, uR;
      uniform vec4 uB[4], uBc[4], uX; uniform vec3 uXd;
      float cl(vec2 p){ return texture2D(tNoise, p).r * .62 + texture2D(tNoise, p * 3.1 + .3).r * .26 + texture2D(tNoise, p * 9.3).g * .12 + (texture2D(tNoise, p * .23).b - .5) * .5; }
      float nz(vec3 p){ vec3 w = abs(p); w /= w.x + w.y + w.z; return texture2D(tNoise, p.yz).r * w.x + texture2D(tNoise, p.zx + .37).g * w.y + texture2D(tNoise, p.xy + .71).b * w.z; }
      float fb(vec3 p){ return nz(p) * .55 + nz(p * 2.7 + .3) * .3 + nz(p * 7.1 + .6) * .15; }
      vec2 tang(vec3 d, vec3 n){ vec3 t1 = normalize(cross(n, abs(n.y) > .99 ? vec3(1, 0, 0) : vec3(0, 1, 0))); return vec2(dot(d, t1), dot(d, cross(t1, n))); }
      vec3 body(vec3 c, vec3 d, vec4 B, vec4 K){
        float r = B.w; if (r <= 0.) return c;
        float cs = dot(d, B.xyz), a = acos(clamp(cs, -1., 1.)), q = a / r;
        if (K.w > 2.5) { // a moon
          if (q < 1.) {
            vec2 t = tang(d, B.xyz) / sin(r); float z = sqrt(max(0., 1. - dot(t, t)));
            vec3 n = vec3(t, z), s = n * .35 + vec3(.2, .5, .1);
            float m = fb(s), ridge = 1. - abs(nz(s * 3.) * 2. - 1.);
            float cr = smoothstep(.55, .7, nz(s * 5.));
            float alb = .45 + .7 * smoothstep(.35, .65, m) + ridge * .25 - cr * .15;
            float l = sat(dot(n, normalize(vec3(-.55, .45, .7))) * 1.1 + .04);
            return mix(c, K.rgb * alb * l, smoothstep(1., .985, q));
          }
          return c + K.rgb * exp(-(q - 1.) * 5.) * .12;
        }
        if (K.w > 1.5) { // a flying star
          vec2 t = tang(d, B.xyz) / r;
          float s = exp(-q * q * 2.) * 8. + exp(-q * .35) * .4 + (exp(-abs(t.x) * 3.) + exp(-abs(t.y) * 3.)) * exp(-q * .18) * 1.2;
          return c + K.rgb * s * step(0., cs);
        }
        // a sun: granulated disc with a darkened limb, corona and glare
        float big = smoothstep(.03, .2, r);
        float out_ = max(a - r, 0.);
        vec3 glow = K.rgb * (exp(-out_ / (r * .5 + .01)) * .9 + exp(-out_ * 5.) * .35 + exp(-out_ * 1.5) * .12);
        if (K.w > .5) { // a dense core inside a vast envelope of gas
          float g = fb(d * 2. + uTime * .01);
          glow += K.rgb * exp(-a / (r * 3.)) * (.4 + g) * .8;
        }
        if (big > 0. && q < 1.6) { vec2 t = tang(d, B.xyz); float an = atan(t.y, t.x); glow += K.rgb * exp(-out_ / (r * .12)) * (.3 + 1.4 * texture2D(tNoise, vec2(an * .95, a * 2. - uTime * .02)).r) * big; }
        c += glow * (uQ.x > .5 ? .5 : 1.);
        if (q < 1.02) {
          vec2 t = tang(d, B.xyz) / sin(min(r, 1.5)); float z = sqrt(max(0., 1. - q * q));
          vec3 n = vec3(t * r * 3., z * r * 3.);
          float g = fb(n * .9 + vec3(0., uTime * .004, K.r));
          float limb = .35 + .65 * pow(z, .6);
          vec3 hot = mix(K.rgb * vec3(1., .55, .35), K.rgb * 1.3 + .15, smoothstep(.3, .7, g) * limb);
          float I = mix(14., 2.6, big) * (uQ.x > .5 ? .2 : 1.);
          vec3 disc = mix(K.rgb * 1.2 + .3, hot * (.7 + .6 * g), big) * limb * I;
          c = mix(c, disc, smoothstep(1.02, .98, q));
        }
        return c;
      }
      vec3 omen(vec3 c, vec3 d){
        float k = uX.x, s = uX.y, T = uX.w;
        if (k < 1.5) { // the afterglow of creation
          float n = fb(d * 1.3) * .7 + nz(d * 6.) * .3;
          vec3 m = mix(vec3(.25, .02, .01), vec3(1., .22, .08), smoothstep(.3, .7, n)) * .55;
          return mix(c, m * (.35 + uX.z * 1.3) * smoothstep(-.05, .15, d.y), s);
        }
        if (k < 2.5) { // gossamer threads
          float az = atan(d.z, d.x); vec3 o = vec3(0.);
          for (int i = 0; i < 4; i++) {
            float f = float(i), n = 90. + f * 70.;
            float x = az / 6.2832 * n + sin(d.y * 5. + f * 2. + uTime * .3) * .4;
            float id = floor(x), h = hash12(vec2(id, f));
            float w = abs(fract(x) - .5 - (h - .5) * .5);
            float seg = fract(d.y * (1.5 + h) + uTime * (.05 + h * .08) + h * 9.);
            float l = smoothstep(.06, 0., w) * smoothstep(0., .3, seg) * smoothstep(1., .6, seg) * step(.45, h);
            o += mix(vec3(.5, .8, 1.), vec3(1., .8, .6), h) * l * (1.5 + 2. * sin(uTime * 3. + h * 50.) * .5);
          }
          return c + o * s * smoothstep(0., .2, d.y);
        }
        if (k < 3.5) { // mirrored solids gathering into eyes
          vec3 o = c; float eye = smoothstep(5., 9., T);
          for (int i = 0; i < 3; i++) {
            float f = float(i), sc = 3. + f * 2.5;
            vec2 p = vec2(atan(d.z, d.x) * sc * .6366, asin(clamp(d.y, -1., 1.)) * sc * .6366);
            vec2 id = floor(p), u = fract(p) - .5; float h = hash12(id + f * 17.);
            if (h < .35) continue;
            u -= (vec2(hash12(id + 3.), hash12(id + 7.)) - .5) * .3;
            float an = uTime * (.2 + h * .4) + h * 20.; an *= 1. - eye;
            u = mat2(cos(an), -sin(an), sin(an), cos(an)) * u;
            float sides = 3. + floor(h * 4.), R = .16 + .14 * fract(h * 7.);
            float th = atan(u.y, u.x), sec = 6.2832 / sides;
            float poly = cos(floor(.5 + th / sec) * sec - th) * length(u);
            float facet = floor(.5 + th / sec);
            float solid = smoothstep(R, R - .01, poly);
            vec3 mir = mix(vec3(.05, .08, .15), vec3(1.2, 1.1, 1.), pow(.5 + .5 * sin(facet * 2.4 + uTime + h * 30.), 3.));
            vec2 e = u / (R * 1.3); float lid = abs(e.y) - .55 * (1. - e.x * e.x);
            float al = smoothstep(.03, -.03, lid) * step(abs(e.x), 1.);
            float ir = length(e - vec2(sin(uTime * .7 + h * 9.) * .2, 0.));
            vec3 ec = mix(vec3(.9, .85, .8), mix(vec3(.05), vec3(.9, .5, .15), smoothstep(.14, .2, ir)), smoothstep(.42, .38, ir));
            o = mix(o, mix(mir, ec * .8, eye), mix(solid, al, eye) * s * smoothstep(0., .15, d.y));
          }
          return o;
        }
        if (k < 5.5) { // a parabolic mirror, whole or in shards
          float a = acos(clamp(dot(d, uXd), -1., 1.)), R = .42, q = a / R;
          vec2 t = tang(d, uXd) / sin(R);
          if (k > 4.5) {
            float br = sat(T / 4.);
            vec2 g = t * 5. / (1. + br * .8); vec2 id = floor(g), u = fract(g) - .5; float h = hash12(id);
            float an = br * 6. * h + T * h; u = mat2(cos(an), -sin(an), sin(an), cos(an)) * u;
            float sh = step(max(abs(u.x) * 1.6 + u.y, -u.y * 1.2), .45 * (1. - br * .6)) * step(length((id + .5) / 5.), 1.05);
            return mix(c, mix(vec3(.2, .25, .35), vec3(3., 2.2, 1.4), pow(.5 + .5 * sin(T * 5. + h * 40.), 4.)), sh * s * step(0., dot(d, uXd)));
          }
          if (q < 1. && dot(d, uXd) > 0.) {
            vec3 n = normalize(vec3(-t * 1.2, 1.));
            float rings = .5 + .5 * sin(q * 60.);
            float m = fb(vec3(t * .8, .3));
            vec3 mir = mix(vec3(.08, .1, .16), vec3(.6, .5, .4), smoothstep(.35, .7, m)) * (.85 + .15 * rings);
            mir += vec3(1.2, .95, .6) * exp(-q * q * 30.) * (.6 + uX.z);
            mir += vec3(.6, .8, 1.) * smoothstep(.9, 1., q);
            return mix(c, mir, s * smoothstep(1., .98, q));
          }
          return c + vec3(1., .8, .6) * exp(-max(a - R, 0.) * 8.) * .3 * s;
        }
        // a membrane wrapped round the world, holding its reflection
        float open = smoothstep(0., 6., T) * 1.7;
        float a = acos(clamp(d.y, -1., 1.));
        vec2 p = d.xz / (max(d.y, 0.) + .35);
        float m = fb(vec3(p * .5, .7)), land = smoothstep(.48, .52, m);
        vec3 ref = mix(vec3(.03, .08, .16), mix(vec3(.22, .17, .12), vec3(.5, .48, .45), smoothstep(.55, .75, m)), land);
        float cl2 = smoothstep(.5, .7, nz(vec3(p * .9 + uTime * .005, 2.)));
        ref = mix(ref, vec3(.6, .62, .68), cl2 * .6) * (.5 + .8 * sat(.6 - p.x * .4));
        ref += vec3(.2, .5, 1.) * .15 * (1. - d.y);
        float edge = exp(-abs(a - open) * 20.) * (1. - smoothstep(5., 6.5, T));
        return mix(c, ref, s * smoothstep(open, open - .05, a) * smoothstep(-.02, .1, d.y)) + vec3(.5, .8, 1.5) * edge * 3. * s;
      }
      void main(){
        vec3 d = normalize(vD); float y = d.y;
        float sd = max(dot(d, uSunDir), 0.);
        vec3 c = mix(uHor, uTop, pow(sat(y), .45));
        c += uGlow * exp(-max(y, 0.) * 7.) * (.6 + .4 * sd);
        c += uSunC * (pow(sd, 8.) * .12 + pow(sd, 64.) * .3) * uP.w;
        if (uR.y > 0.) {
          vec2 np = vec2(atan(d.z, d.x) * .32, y * .6);
          float n1 = texture2D(tNoise, np * .7 + uTime * .002).r, n2 = texture2D(tNoise, np * 1.3 + n1 * .4).g;
          float band = exp(-abs(d.y + d.x * .4) * 2.2);
          c = mix(uGnd, uTop, sat(y * .5 + .5)) + uGlow * band;
          c += (vec3(.25, .12, .4) * smoothstep(.45, .8, n1) + vec3(.5, .3, .12) * smoothstep(.5, .85, n2) * band) * .35 * uR.y;
        }
        if (uR.x > 0. && y > 0.) {
          float b = dot(d, normalize(vec3(.6, .5, .62)));
          float n = fb(d * 1.6), dust = smoothstep(.45, .65, fb(d * 3.5 + 1.));
          c += mix(vec3(.10, .12, .2), vec3(.3, .22, .16), n) * exp(-abs(b) * 6.) * (.3 + n * 1.4) * (1. - dust * .7 * exp(-abs(b) * 14.)) * .35 * uR.x * smoothstep(0., .25, y);
        }
        if (uP.y > 0. && (y > 0. || uR.y > 0.) && uQ.x < .5) {
          vec3 q = d * 220.; vec3 id = floor(q); float h = hash13(id);
          vec3 o = fract(q) - .5 - (hash33(id) - .5) * .5;
          float s = step(.985, h) * smoothstep(.22, 0., length(o)) * (h - .985) * 60.;
          float vis = uR.y > 0. ? 1. : smoothstep(0., .2, y);
          c += vec3(.8, .9, 1.) * s * uP.y * vis * (.7 + .3 * sin(uTime * 2. + h * 900.));
          if (uP.y > 1.) { // brighter stars that survive a small screen
            vec3 q2 = d * 90.; vec3 i2 = floor(q2); float h2 = hash13(i2 + 7.);
            float s2 = step(.975, h2) * smoothstep(.16, 0., length(fract(q2) - .5 - (hash33(i2) - .5) * .5));
            c += mix(vec3(1., .8, .6), vec3(.7, .85, 1.), fract(h2 * 91.)) * s2 * uP.y * vis * 1.5;
          }
        }
        if (uEnv.z > 0. && uQ.x < .5 && y > -.02) {
          // photographed cloud, graded to the mood
          vec3 raw = envAt(vec3(d.x, max(d.y, .004), d.z), 0.), h = raw * uEnvGain;
          h = min(h, uEnvMean * 5. + .02); h = max(mix(vec3(luma(h)), h, 1.15), 0.);
          if (uEnvG.y > 0.) {
            // the photograph's cloud shapes, in the colours of the mood
            float r = clamp(pow(luma(raw) / bandAt(y), uEnvG.z), .25, 3.);
            vec3 g = mix(c, uCloudC + uGlow * .8 + uSunC * pow(sd, 6.) * .25 * uP.w, uP.x * .6) * r * uEnvG.w;
            h = mix(h, g, uEnvG.y);
          }
          c = mix(c, h + uSunC * pow(sd, 64.) * .15 * uP.w, uEnv.z * smoothstep(-.02, .12, y));
        } else if (uP.x > 0. && y > 0.) {
          vec2 p = d.xz / (y + .1) * .22 + uTime * .002;
          float n = cl(p); float th = .64 - uP.x * .36; float cov = smoothstep(th - .04, th + .22, n);
          float n2 = cl(p + uSunDir.xz * .02);
          float sh = sat(.7 + (n - n2) * 3. - (n - th) * .8);
          vec3 cc = uCloudC * (.6 + .55 * sh) + uSunC * pow(sd, 6.) * .25 * uP.w + uGlow * .8;
          c = mix(c, cc, cov * smoothstep(0., .2, y) * .85);
        }
        if (uQ.x < .5) c += uSunC * smoothstep(.9993, .9997, sd) * 30. * uP.w;
        if (y > -.02 || uR.y > 0.) for (int i = 3; i >= 0; i--) c = body(c, d, uB[i], uBc[i]);
        if (uX.y > 0. && y > -.05) c = omen(c, d);
        if (y < 0. && uR.y <= 0.) c = mix(uHor + uGlow * .6, uGnd, smoothstep(0., .12, -y));
        if (uQ.x > .5 && uEnv.y > 0.) {
          vec3 h = envAt(d, 0.) * uEnvGain;
          if (uEnv.w > .5) h = mix(h, (uGnd + uEnvMean * .1) * (.6 + .8 * sat(luma(h) / max(luma(uEnvMean), 1e-4))), smoothstep(0., .1, -y));
          c = mix(c, h, uEnv.y);
          c += uSunC * pow(sd, 20.) * .25 * uP.w;
        } else if (uQ.x > .5) {
          // reflections of signage and ceiling panels that the dome itself doesn't show
          float az = atan(d.z, d.x);
          if (uP.z > 0.) {
            float k = floor(az * 9.); float h = hash12(vec2(k, 3.));
            float band = step(abs(y - (.08 + h * .25)), .05 + h * .08) * step(.35, hash12(vec2(k, 9.))) * step(.15, fract(az * 9.));
            vec3 nc = .5 + .5 * cos(6.283 * (h * 3. + vec3(0., .33, .67)));
            c += nc * band * uP.z * 1.5;
          }
          if (uQ.y > 0.) {
            vec2 g = d.xz / max(y, .05); vec2 f = abs(fract(g * .8) - .5);
            c += uSunC * step(f.x, .12) * step(f.y, .3) * step(.2, y) * uQ.y * 2.;
            c += uSunC * .25 * uQ.y * smoothstep(.1, .0, abs(y - .15)) * step(.5, fract(az * 1.3));
          }
          c += uSunC * pow(sd, 20.) * .5 * uP.w;
        }
        gl_FragColor = vec4(c * uQ.z, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), m);
  mesh.frustumCulled = false; mesh.renderOrder = 10;
  return mesh;
}

export function setSky(mesh, M) {
  const u = mesh.material.uniforms;
  u.uTop.value.set(M.top); u.uHor.value.set(M.hor); u.uGnd.value.set(M.gnd);
  u.uGlow.value.set(M.glow).multiplyScalar(M.glowK);
  u.uSunC.value.set(M.sun).multiplyScalar(Math.min(M.sunK, 2.5) * 0.6);
  u.uCloudC.value.set(M.cloudC).multiplyScalar(M.sunK > 2 ? 1.1 : 1);
  u.uP.value.set(M.cloud, M.stars, M.neon ?? 0, M.disc ?? 1);
  u.uQ.value.set(0, M.panels || 0, 1, 0);
  u.uR.value.set(M.milky || 0, M.nebula || 0, 0, 0);
  const E = ENVS[envFor(M.name, M)];
  if (!E) { u.uEnv.value.set(0, 0, 0, 0); return; }
  u.tEnv.value = E.t;
  u.uEnvG.value.set(1 / (E.span || 1), E.band ? M.grade || 0 : 0, M.punch || 1.3, M.skyGain || 1); u.uBand.value.set(...(E.band || [1, 1, 1, 1]));
  const odd = M.nebula || M.milky, gain = envGain(E, M, odd ? 0 : E.name === 'day' ? 0.7 : E.sky ? 0.45 : 0.3);
  u.uEnvGain.value.copy(gain);
  const { up, dn } = domeMean(M), mean = E.sky ? up : up.add(dn).multiplyScalar(0.5);
  u.uEnvMean.value.set(mean.r, mean.g, mean.b);
  const seen = E.sky && !odd && M.cloud > 0 ? (M.skyK ?? 0.75) : 0;
  u.uEnv.value.set(0.5 - THREE.MathUtils.degToRad(M.envAz ?? M.az) / (Math.PI * 2), M.envK ?? (odd ? 0.6 : 0.85), seen, E.sky ? 1 : 0);
}
