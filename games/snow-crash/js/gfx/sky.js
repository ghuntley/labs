// Sky dome, the photographed HDR environments that light each set, and moods.
import * as THREE from './three.js';
import { COMMON } from './glsl.js';
import { U, HDRI } from './mats.js';

const C = h => new THREE.Color(h);

// top, horizon, ground, sun colour, sun strength, sun elevation/azimuth (deg), fog density, exposure
export const MOODS = {
  night: { top: '#060a16', hor: '#2c2434', gnd: '#0c0a0c', glow: '#ff7a30', glowK: 0.12, sun: '#8fa8e0', sunK: 0.9, el: 38, az: 140, cloud: 0.55, cloudC: '#2a2430', stars: 0.3, fog: 0.0042, fall: 0.012, exp: 1.6, env: 1.4, wet: 0.8, field: 5, bloom: 0.09, amb: 0.5, tint: [[0.85, 0.95, 1.15], [1.08, 1.0, 0.92]], sat: 1.1, rim: [0.25, 0.3, 0.45] },
  dusk: { top: '#1c2c55', hor: '#e0703a', gnd: '#1a1210', glow: '#ff5020', glowK: 0.5, sun: '#ff8a48', sunK: 2.6, el: 7, az: 200, cloud: 0.55, cloudC: '#c06048', stars: 0.1, fog: 0.0028, fall: 0.01, exp: 1.15, env: 1.1, wet: 0.3, field: 2.5, bloom: 0.07, amb: 0.4, tint: [[0.9, 0.92, 1.12], [1.1, 0.98, 0.88]], sat: 1.1, rim: [0.5, 0.25, 0.15], rays: 0.6, night: 0.8 },
  day: { top: '#2f5f9e', hor: '#c4cfd6', gnd: '#4a443c', glow: '#fff0d8', glowK: 0.2, sun: '#fff0dc', sunK: 3.4, el: 48, az: 150, cloud: 0.4, cloudC: '#ffffff', stars: 0, fog: 0.0016, fall: 0.006, exp: 0.85, env: 0.9, wet: 0, field: 0.6, bloom: 0.04, amb: 0.3, tint: [[0.95, 1.0, 1.06], [1.04, 1.0, 0.95]], sat: 1.05, rim: [0.1, 0.1, 0.12], rays: 0.3, night: 0.1 },
  golden: { top: '#3a5a88', hor: '#e8b888', gnd: '#3a3028', glow: '#ffb060', glowK: 0.4, sun: '#ffc890', sunK: 3.2, el: 16, az: 210, cloud: 0.45, cloudC: '#ffd8b0', stars: 0, fog: 0.002, fall: 0.008, exp: 0.95, env: 1, wet: 0, field: 1, bloom: 0.05, amb: 0.3, tint: [[0.92, 0.98, 1.08], [1.08, 1.0, 0.9]], sat: 1.08, rim: [0.3, 0.2, 0.1], rays: 0.6, night: 0.3 },
  dawn: { top: '#3c5070', hor: '#c8a8a0', gnd: '#2a2c30', glow: '#ffb090', glowK: 0.3, sun: '#ffc8a8', sunK: 2.2, el: 10, az: 60, cloud: 0.6, cloudC: '#b0a0a8', stars: 0, fog: 0.0035, fall: 0.012, exp: 1.05, env: 1.1, wet: 0.2, field: 1.5, bloom: 0.06, amb: 0.4, tint: [[0.9, 0.98, 1.1], [1.06, 1.0, 0.96]], sat: 0.95, rim: [0.25, 0.22, 0.25], rays: 0.5, night: 0.5 },
  overcast: { top: '#5c6670', hor: '#a0a8ae', gnd: '#2c2e30', glow: '#ffffff', glowK: 0.05, sun: '#dfe6ee', sunK: 1.3, el: 50, az: 120, cloud: 0.95, cloudC: '#9aa2aa', stars: 0, fog: 0.0045, fall: 0.01, exp: 1.0, env: 1.2, wet: 0.35, field: 1.2, bloom: 0.05, amb: 0.4, tint: [[0.92, 1.0, 1.06], [1.02, 1.0, 0.98]], sat: 0.85, rim: [0.15, 0.17, 0.2], night: 0.4, disc: 0 },
  gloom: { top: '#1a2230', hor: '#5a5a66', gnd: '#14161a', glow: '#c07050', glowK: 0.25, sun: '#c0a8b0', sunK: 1.2, el: 9, az: 200, cloud: 0.85, cloudC: '#4a4c58', stars: 0, fog: 0.005, fall: 0.012, exp: 1.35, env: 1.4, wet: 0.5, field: 3.5, bloom: 0.08, amb: 0.5, tint: [[0.88, 0.98, 1.1], [1.08, 0.98, 0.92]], sat: 0.9, rim: [0.25, 0.28, 0.35], night: 0.9, disc: 0.3 },
  seanight: { top: '#03060c', hor: '#18222e', gnd: '#05080c', glow: '#ff9040', glowK: 0.06, sun: '#90a8d8', sunK: 0.9, el: 30, az: 200, cloud: 0.6, cloudC: '#1c2430', stars: 0.6, fog: 0.0035, fall: 0.015, exp: 1.6, env: 1.5, wet: 0.6, field: 5, bloom: 0.1, amb: 0.6, tint: [[0.85, 0.97, 1.15], [1.08, 1.0, 0.92]], sat: 1.0, rim: [0.25, 0.32, 0.5] },
  meta: { top: '#000000', hor: '#0a0614', gnd: '#000000', glow: '#6020ff', glowK: 0.08, sun: '#b0c0ff', sunK: 1.1, el: 55, az: 30, cloud: 0, cloudC: '#000000', stars: 1.6, fog: 0.0012, fall: 0.002, exp: 1.3, env: 1.4, wet: 0.9, field: 5, bloom: 0.11, amb: 0.5, tint: [[0.95, 0.92, 1.12], [1.05, 1.0, 1.02]], sat: 1.2, rim: [0.35, 0.3, 0.7], neon: 1, disc: 0 },
  void: { top: '#000000', hor: '#030308', gnd: '#000000', glow: '#ffb040', glowK: 0.02, sun: '#c0c8ff', sunK: 1.3, el: 50, az: 30, cloud: 0, cloudC: '#000000', stars: 2, fog: 0.0015, fall: 0.002, exp: 1.4, env: 1.5, wet: 0.7, field: 5, bloom: 0.12, amb: 0.5, tint: [[0.95, 0.95, 1.1], [1.05, 1.0, 0.98]], sat: 1.1, rim: [0.4, 0.4, 0.7], neon: 0.3, disc: 0 },
  // interiors: the dome is only seen through windows and in reflections
  club: { top: '#020203', hor: '#0c0a10', gnd: '#020202', glow: '#ff4020', glowK: 0.1, sun: '#c8c0ff', sunK: 1.0, el: 65, az: 40, cloud: 0, cloudC: '#000000', stars: 0, fog: 0.012, fall: 0.05, exp: 1.5, env: 1.6, wet: 1, field: 5, bloom: 0.11, amb: 0.6, tint: [[0.95, 0.92, 1.1], [1.08, 1.0, 0.95]], sat: 1.15, rim: [0.5, 0.35, 0.6], neon: 0.8, disc: 0, inside: 1 },
  warm: { top: '#2a2018', hor: '#4a3828', gnd: '#1a140e', glow: '#ffb070', glowK: 0.2, sun: '#ffd8b0', sunK: 1.6, el: 60, az: 40, cloud: 0, cloudC: '#000000', stars: 0, fog: 0.006, fall: 0.05, exp: 1.3, env: 1.6, wet: 0, field: 3, bloom: 0.07, amb: 0.8, tint: [[0.95, 0.97, 1.05], [1.06, 1.0, 0.93]], sat: 1.05, rim: [0.3, 0.22, 0.15], disc: 0, inside: 1, panels: 1 },
  cold: { top: '#1c2228', hor: '#30383e', gnd: '#121416', glow: '#a0c0ff', glowK: 0.1, sun: '#d8e8ff', sunK: 1.5, el: 65, az: 40, cloud: 0, cloudC: '#000000', stars: 0, fog: 0.01, fall: 0.05, exp: 1.35, env: 1.6, wet: 0.15, field: 3.5, bloom: 0.07, amb: 0.8, tint: [[0.9, 1.0, 1.08], [1.0, 1.02, 1.0]], sat: 0.9, rim: [0.2, 0.26, 0.32], disc: 0, inside: 1, panels: 1 },
  dim: { top: '#08090c', hor: '#14161a', gnd: '#080808', glow: '#ff8030', glowK: 0.1, sun: '#c0c8d8', sunK: 1.0, el: 65, az: 40, cloud: 0, cloudC: '#000000', stars: 0, fog: 0.02, fall: 0.05, exp: 1.6, env: 1.8, wet: 0.3, field: 5, bloom: 0.09, amb: 0.9, tint: [[0.9, 0.98, 1.1], [1.08, 1.0, 0.92]], sat: 0.95, rim: [0.3, 0.32, 0.4], disc: 0, inside: 1, panels: 0.4 },
  bright: { top: '#6a7078', hor: '#8a9098', gnd: '#40444a', glow: '#ffffff', glowK: 0.1, sun: '#f4f8ff', sunK: 1.8, el: 70, az: 40, cloud: 0, cloudC: '#000000', stars: 0, fog: 0.004, fall: 0.05, exp: 1.0, env: 1.2, wet: 0.2, field: 1.5, bloom: 0.05, amb: 0.6, tint: [[0.95, 1.0, 1.05], [1.02, 1.0, 0.98]], sat: 0.95, rim: [0.12, 0.14, 0.16], disc: 0, inside: 1, panels: 1 },
  dog: { top: '#101010', hor: '#606060', gnd: '#202020', glow: '#ffffff', glowK: 0.2, sun: '#ffffff', sunK: 2.5, el: 50, az: 40, cloud: 0.3, cloudC: '#a0a0a0', stars: 0.5, fog: 0.006, fall: 0.01, exp: 1.2, env: 1.2, wet: 0, field: 2, bloom: 0.08, amb: 0.6, tint: [[1, 1, 1], [1, 1, 1]], sat: 0, rim: [0.5, 0.5, 0.5], mono: 1 },
};

// mood: [HDRI, share of the environment light it provides, share of its own colour kept]
export const SKIES = {
  night: ['city', 0.75, 0.5], dusk: ['dusk', 0.8, 0.4], day: ['day', 0.8, 0.5], golden: ['golden', 0.8, 0.4], dawn: ['dawn', 0.8, 0.4], overcast: ['overcast', 0.85, 0.4],
  gloom: ['overcast', 0.8, 0.2], seanight: ['night', 0.8, 0.3], meta: ['neon', 0.7, 0.8], void: ['neon', 0.4, 0.6], club: ['club', 0.8, 0.7],
  warm: ['warm', 0.85, 0.6], cold: ['cold', 0.85, 0.4], dim: ['dim', 0.85, 0.4], bright: ['bright', 0.85, 0.4], dog: ['overcast', 0.8, 0],
};

export function makeSky() {
  const u = {
    tNoise: U.tCloud, uTime: U.uTime, uSunDir: U.uSunDir,
    uTop: { value: C(0) }, uHor: { value: C(0) }, uGnd: { value: C(0) }, uGlow: { value: C(0) }, uSunC: { value: C(0) }, uCloudC: { value: C(0) },
    uP: { value: new THREE.Vector4() }, // cloud, stars, neon, disc
    uQ: { value: new THREE.Vector4() }, // capture, panels, gain, 0
    tHdri: { value: null }, uH: { value: new THREE.Vector4() }, uHC: { value: C(0) }, // share, own colour, turn, gain
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: COMMON + `
      varying vec3 vD; uniform sampler2D tNoise; uniform float uTime; uniform vec3 uSunDir, uTop, uHor, uGnd, uGlow, uSunC, uCloudC; uniform vec4 uP, uQ, uH; uniform sampler2D tHdri; uniform vec3 uHC;
      float cl(vec2 p){ return texture2D(tNoise, p).r * .62 + texture2D(tNoise, p * 3.1 + .3).r * .26 + texture2D(tNoise, p * 9.3).g * .12 + (texture2D(tNoise, p * .23).b - .5) * .5; }
      void main(){
        vec3 d = normalize(vD); float y = d.y;
        float sd = max(dot(d, uSunDir), 0.);
        vec3 c = mix(uHor, uTop, pow(sat(y), .45));
        c += uGlow * exp(-max(y, 0.) * 7.) * (.6 + .4 * sd);
        c += uSunC * (pow(sd, 8.) * .12 + pow(sd, 64.) * .3) * uP.w;
        if (uP.y > 0. && y > 0. && uQ.x < .5) {
          vec3 q = d * 220.; vec3 id = floor(q); float h = hash13(id);
          vec3 o = fract(q) - .5 - (hash33(id) - .5) * .5;
          float s = step(.985, h) * smoothstep(.22, 0., length(o)) * (h - .985) * 60.;
          c += vec3(.8, .9, 1.) * s * uP.y * smoothstep(0., .2, y) * (.7 + .3 * sin(uTime * 2. + h * 900.));
        }
        if (uP.x > 0. && y > 0.) {
          vec2 p = d.xz / (y + .1) * .22 + uTime * .002;
          float n = cl(p); float th = .64 - uP.x * .36; float cov = smoothstep(th - .04, th + .22, n);
          float n2 = cl(p + uSunDir.xz * .02);
          float sh = sat(.7 + (n - n2) * 3. - (n - th) * .8);
          vec3 cc = uCloudC * (.6 + .55 * sh) + uSunC * pow(sd, 6.) * .25 * uP.w + uGlow * .8;
          c = mix(c, cc, cov * smoothstep(0., .2, y) * .85);
        }
        if (uQ.x < .5) c += uSunC * smoothstep(.9993, .9997, sd) * 30. * uP.w;
        if (y < 0.) c = mix(uHor + uGlow * .6, uGnd, smoothstep(0., .12, -y));
        if (uQ.x > .5) {
          float az = atan(d.z, d.x);
          // photographed light, turned so its sun sits where ours does and graded to the mood
          if (uH.x > 0.) {
            vec2 huv = vec2(fract((az - uH.z) / 6.28318 + .5), acos(clamp(y, -1., 1.)) / PI);
            vec3 h = (exp2(textureLod(tHdri, huv, 0.).rgb * 10.) - 1.) / 16.;
            vec3 graded = mix(luma(h) * uHC, h * luma(uHC), uH.y) * uH.w;
            c = mix(c, graded, uH.x);
          }
          float keep = 1. - uH.x * .6;
          // reflections of signage and ceiling panels that the dome itself doesn't show
          if (uP.z > 0.) {
            float k = floor(az * 9.); float h = hash12(vec2(k, 3.));
            float band = step(abs(y - (.08 + h * .25)), .05 + h * .08) * step(.35, hash12(vec2(k, 9.))) * step(.15, fract(az * 9.));
            vec3 nc = .5 + .5 * cos(6.283 * (h * 3. + vec3(0., .33, .67)));
            c += nc * band * uP.z * 1.5 * keep;
          }
          if (uQ.y > 0.) {
            vec2 g = d.xz / max(y, .05); vec2 f = abs(fract(g * .8) - .5);
            c += uSunC * step(f.x, .12) * step(f.y, .3) * step(.2, y) * uQ.y * 2. * keep;
            c += uSunC * .25 * keep * uQ.y * smoothstep(.1, .0, abs(y - .15)) * step(.5, fract(az * 1.3));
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
  u.uP.value.set(M.cloud, M.stars, M.neon ?? (M.wet > 0.5 && !M.inside ? 0.35 : 0), M.disc ?? 1);
  u.uQ.value.set(0, M.panels || 0, 1, 0);
  const [name, share, own] = SKIES[M.hdri || M.name] || SKIES.day, tex = HDRI[name];
  u.tHdri.value = tex || null;
  // the average radiance the dome alone would give, so exposure holds
  const avg = u.uTop.value.clone().lerp(u.uHor.value, 0.55).multiplyScalar(0.6).add(u.uGnd.value.clone().multiplyScalar(0.4)).add(u.uGlow.value.clone().multiplyScalar(0.1));
  if (M.cloud) avg.lerp(u.uCloudC.value.clone().multiplyScalar(0.5).add(u.uGnd.value.clone().multiplyScalar(0.4)), M.cloud * 0.6);
  avg.add(u.uSunC.value.clone().multiplyScalar((M.panels || 0) * 0.1));
  avg.addScalar(u.uP.value.z * 0.04);
  const sd = U.uSunDir.value;
  u.uHC.value.copy(avg); u.uH.value.set(tex ? share : 0, own, Math.atan2(sd.z, sd.x), 1);
}
