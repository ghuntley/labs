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
  // the world after U-3125: a black sun with a red corona
  ruin: o(OUT, { top: '#1c0808', hor: '#7a2a1c', gnd: '#140c0a', glow: '#ff3a18', glowK: 0.3, sun: '#ff7a58', sunK: 1.7, el: 11, az: 180, cloud: 0.25, cloudC: '#3a1410', fog: 0.0032, fall: 0.006, exp: 1.35, env: 1.4, field: 2.5, bloom: 0.08, amb: 0.6, tint: [[0.95, 0.95, 1.08], [1.1, 0.96, 0.9]], sat: 0.9, rim: [0.5, 0.2, 0.12], night: 0.1, disc: 0, eclipse: 1 }),
  crater: o(OUT, { top: '#4a4a50', hor: '#b8a888', gnd: '#2a2824', glow: '#ffd890', glowK: 0.25, sun: '#ffe0b0', sunK: 2.0, el: 30, az: 160, cloud: 0.7, cloudC: '#a89c90', fog: 0.005, fall: 0.01, exp: 1.05, env: 1.1, amb: 0.45, sat: 0.85, rim: [0.2, 0.18, 0.15], disc: 0.4, rays: 0.3, grade: 0.9 }),
  void: o(OUT, { top: '#000000', hor: '#0c0606', gnd: '#000000', glow: '#ff3010', glowK: 0.06, sun: '#ff6a48', sunK: 0.9, el: 50, az: 30, cloud: 0, cloudC: '#000000', stars: 0.4, fog: 0.012, fall: 0.004, exp: 1.5, env: 1.5, wet: 0.7, field: 5, bloom: 0.12, amb: 0.5, rim: [0.5, 0.35, 0.2], disc: 0, eclipse: 0.25 }),
  ideatic: o(OUT, { top: '#020308', hor: '#0a0c1c', gnd: '#04050c', glow: '#8060ff', glowK: 0.1, sun: '#ffe8c8', sunK: 1.6, el: 40, az: 30, cloud: 0, cloudC: '#000000', stars: 2.2, fog: 0.0004, fall: 0.001, exp: 1.3, env: 1.5, field: 3, bloom: 0.13, amb: 0.6, tint: [[0.95, 0.95, 1.12], [1.06, 1.0, 0.96]], sat: 1.15, rim: [0.5, 0.45, 0.7], disc: 0, nebula: 1 }),
  // interiors
  warm: o(IN, { top: '#2a2018', hor: '#4a3828', gnd: '#1a140e', glow: '#ffb070', glowK: 0.2, sun: '#ffd8b0', sunK: 1.5, fog: 0.006, field: 3, tint: [[0.95, 0.97, 1.05], [1.06, 1.0, 0.93]], sat: 1.02, rim: [0.3, 0.22, 0.15] }),
  cold: o(IN, { top: '#1c2228', hor: '#30383e', gnd: '#121416', sun: '#d8e8ff', sunK: 1.4, fog: 0.01, exp: 1.35, wet: 0.12, field: 3.5, tint: [[0.9, 1.0, 1.08], [1.0, 1.02, 1.0]], sat: 0.9 }),
  dim: o(IN, { top: '#08090c', hor: '#14161a', gnd: '#080808', glow: '#ff8030', sun: '#c0c8d8', sunK: 0.9, fog: 0.02, exp: 1.6, env: 1.8, wet: 0.25, field: 5, bloom: 0.09, amb: 0.9, tint: [[0.9, 0.98, 1.1], [1.08, 1.0, 0.92]], rim: [0.3, 0.32, 0.4], panels: 0.4 }),
  dark: o(IN, { top: '#040506', hor: '#0a0b0e', gnd: '#040404', glow: '#4060a0', glowK: 0.05, sun: '#90a0c0', sunK: 0.35, fog: 0.025, exp: 1.8, env: 1.6, wet: 0.2, field: 5, bloom: 0.1, amb: 0.8, tint: [[0.88, 0.98, 1.15], [1.05, 1.0, 0.95]], rim: [0.25, 0.3, 0.42], panels: 0.15 }),
  bright: o(IN, { top: '#6a7078', hor: '#8a9098', gnd: '#40444a', glow: '#ffffff', sun: '#f4f8ff', sunK: 1.8, el: 68, fog: 0.004, exp: 1.0, env: 1.2, wet: 0.15, field: 1.5, bloom: 0.05, amb: 0.6, tint: [[0.95, 1.0, 1.05], [1.02, 1.0, 0.98]], rim: [0.12, 0.14, 0.16] }),
  alarm: o(IN, { top: '#140404', hor: '#2a0c0a', gnd: '#0a0404', glow: '#ff2010', glowK: 0.2, sun: '#ff9080', sunK: 1.0, fog: 0.018, exp: 1.5, env: 1.6, wet: 0.3, field: 5, bloom: 0.1, amb: 0.9, rim: [0.5, 0.2, 0.15], panels: 0.5 }),
  memory: o(IN, { top: '#3a3028', hor: '#6a5848', gnd: '#201a14', glow: '#ffc080', glowK: 0.3, sun: '#ffe0c0', sunK: 1.7, fog: 0.03, fogC: '#6a5a4c', exp: 1.25, field: 2.5, bloom: 0.12, sat: 0.6, vig: 0.6, tint: [[1.0, 0.98, 0.98], [1.1, 1.0, 0.88]], rim: [0.4, 0.32, 0.24] }),
  // daylit interiors: real sky outside the windows
  office: o(OUT, { top: '#4a78b0', hor: '#c8d4dc', gnd: '#4a4844', glow: '#fff0d8', glowK: 0.15, sun: '#fff4e6', sunK: 1.7, el: 55, az: 160, cloud: 0.4, fog: 0.0012, fall: 0.004, exp: 1.05, env: 0.8, wet: 0.1, field: 1.8, fieldH: 6, amb: 0.55, inside: 1, rim: [0.15, 0.16, 0.18], night: 0.1, disc: 0.6 }),
};

export function makeSky() {
  const u = {
    tNoise: U.tCloud, uTime: U.uTime, uSunDir: U.uSunDir,
    uTop: { value: C(0) }, uHor: { value: C(0) }, uGnd: { value: C(0) }, uGlow: { value: C(0) }, uSunC: { value: C(0) }, uCloudC: { value: C(0) },
    uP: { value: new THREE.Vector4() }, // cloud, stars, neon, disc
    uQ: { value: new THREE.Vector4() }, // capture, panels, gain, 0
    uR: { value: new THREE.Vector4() }, // eclipse, nebula
    tEnv: { value: null }, uEnv: { value: new THREE.Vector4() }, // turn, share of the light, share of the visible sky, open sky
    uBand: { value: new THREE.Vector4(1, 1, 1, 1) }, uEnvG: { value: new THREE.Vector4(1, 0, 1, 0) }, // 1/span, grading, contrast, brightness
    uEnvGain: { value: new THREE.Vector3(1, 1, 1) }, uEnvMean: { value: new THREE.Vector3() },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: COMMON + HDRI_GLSL + `
      varying vec3 vD; uniform sampler2D tNoise; uniform float uTime; uniform vec3 uSunDir, uTop, uHor, uGnd, uGlow, uSunC, uCloudC; uniform vec4 uP, uQ, uR;
      float cl(vec2 p){ return texture2D(tNoise, p).r * .62 + texture2D(tNoise, p * 3.1 + .3).r * .26 + texture2D(tNoise, p * 9.3).g * .12 + (texture2D(tNoise, p * .23).b - .5) * .5; }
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
        if (uP.y > 0. && (y > 0. || uR.y > 0.) && uQ.x < .5) {
          vec3 q = d * 220.; vec3 id = floor(q); float h = hash13(id);
          vec3 o = fract(q) - .5 - (hash33(id) - .5) * .5;
          float s = step(.985, h) * smoothstep(.22, 0., length(o)) * (h - .985) * 60.;
          c += vec3(.8, .9, 1.) * s * uP.y * (uR.y > 0. ? 1. : smoothstep(0., .2, y)) * (.7 + .3 * sin(uTime * 2. + h * 900.));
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
        if (uR.x > 0. && y > -.05) {
          // eclipsed sun
          float a = acos(clamp(dot(d, uSunDir), -1., 1.));
          vec3 t1 = normalize(cross(uSunDir, vec3(0, 1, 0))), t2 = cross(t1, uSunDir);
          float ang = atan(dot(d, t2), dot(d, t1));
          float fl = texture2D(tNoise, vec2(ang * .6366, a * 1.5 - uTime * .01)).r;
          float cor = exp(-max(a - .07, 0.) * 14.) * (.5 + fl * 1.5) + exp(-max(a - .07, 0.) * 3.) * .25;
          c += uSunC * cor * 2.2 * uR.x * step(.068, a);
          c = mix(c, vec3(.002), smoothstep(.072, .068, a) * uR.x);
        }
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
  u.uR.value.set(M.eclipse || 0, M.nebula || 0, 0, 0);
  const E = ENVS[envFor(M.name, M)];
  if (!E) { u.uEnv.value.set(0, 0, 0, 0); return; }
  u.tEnv.value = E.t;
  u.uEnvG.value.set(1 / (E.span || 1), E.band ? M.grade || 0 : 0, M.punch || 1.3, M.skyGain || 1); u.uBand.value.set(...(E.band || [1, 1, 1, 1]));
  const odd = M.eclipse || M.nebula, gain = envGain(E, M, odd ? 0 : E.name === 'day' ? 0.7 : E.sky ? 0.45 : 0.3);
  u.uEnvGain.value.copy(gain);
  const { up, dn } = domeMean(M), mean = E.sky ? up : up.add(dn).multiplyScalar(0.5);
  u.uEnvMean.value.set(mean.r, mean.g, mean.b);
  const seen = E.sky && !odd && M.cloud > 0 ? (M.skyK ?? 0.75) : 0;
  u.uEnv.value.set(0.5 - THREE.MathUtils.degToRad(M.az) / (Math.PI * 2), M.envK ?? (odd ? 0.6 : 0.85), seen, E.sky ? 1 : 0);
}
