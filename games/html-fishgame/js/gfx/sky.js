// Sky dome, drifting clouds, lighting moods and image-based light.
import * as THREE from 'three';
import { G } from './mat.js';

const C = h => new THREE.Color(h);
// Sun azimuth measured like yaw (0 = +z, out to sea from the home cove).
export const MOODS = {
  day: { az: -1.05, el: 0.72, sun: C('#fff0d8'), sunI: 3.6, top: C('#1764c8'), hor: C('#a8dcf2'), gnd: C('#c9b48c'), fogSun: C('#fff0d0'), cloud: C('#ffffff'), cloudD: C('#9fb4d0'), cover: 0.5, hemi: 0.8, env: 0.5, exp: 0.95, glow: 0.6, fog: 0.0016, stars: 0, deep: C('#0a4a8c'), shallow: C('#18c4c0') },
  golden: { az: -0.8, el: 0.36, sun: C('#ffd49a'), sunI: 3.8, top: C('#2f6cc0'), hor: C('#ffd9a8'), gnd: C('#b08a68'), fogSun: C('#ffc27a'), cloud: C('#fff0dc'), cloudD: C('#a08aa8'), cover: 0.52, hemi: 0.9, env: 0.55, exp: 1.0, glow: 1.0, fog: 0.0026, stars: 0, deep: C('#124a86'), shallow: C('#3fd0b8') },
  dusk: { az: 0.55, el: 0.1, sun: C('#ff9a5a'), sunI: 3.0, top: C('#2a3a80'), hor: C('#ff9e6e'), gnd: C('#6a5068'), fogSun: C('#ff8a4a'), cloud: C('#ffb48a'), cloudD: C('#5a4a80'), cover: 0.55, hemi: 1.0, env: 0.7, exp: 1.25, glow: 2.2, fog: 0.003, stars: 0.25, deep: C('#1a2f66'), shallow: C('#3aa0a8') },
  storm: { az: 0.6, el: 0.35, sun: C('#c8d4ff'), sunI: 1.5, top: C('#1c2238'), hor: C('#6a6f8c'), gnd: C('#3a3a48'), fogSun: C('#a0a0c0'), cloud: C('#7a8098'), cloudD: C('#262a3c'), cover: 0.85, hemi: 1.2, env: 0.9, exp: 1.25, glow: 2.6, fog: 0.006, stars: 0, deep: C('#0e2238'), shallow: C('#2a7a80') },
};

const SKY_GLSL = /* glsl */`
uniform vec3 uTop, uHor, uGnd, uSunC, uSunD, uCloud, uCloudD, uFogS; uniform float uCover, uT, uStars; uniform sampler2D uN;
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.0);
  vec3 c = mix(uHor, uTop, pow(smoothstep(0.0, 0.6, h), 0.55));
  float s = max(dot(d, uSunD), 0.0);
  c = mix(c, uFogS, pow(s, 6.0) * 0.75 * (1.0 - smoothstep(0.0, 0.6, h) * 0.6));
  c += uSunC * (pow(s, 48.0) * 0.35 + pow(s, 8.0) * 0.08);
  return mix(c, uGnd, smoothstep(0.0, -0.25, d.y));
}
float cl(vec2 p){ return texture2D(uN, p).r * 0.62 + texture2D(uN, p * 2.7 + 0.3).g * 0.28 + texture2D(uN, p * 7.1).a * 0.10; }
`;

export class Sky {
  constructor(renderer) {
    this.r = renderer;
    this.U = { uTop: { value: C(0) }, uHor: { value: C(0) }, uGnd: { value: C(0) }, uSunC: { value: C(0) }, uSunD: G.uSunDir, uCloud: { value: C(0) }, uCloudD: { value: C(0) }, uFogS: G.uFogSun, uCover: { value: 0.5 }, uT: G.uTime, uStars: { value: 0 }, uN: G.uNoise, uFlashL: { value: 0 } };
    const mat = env => new THREE.ShaderMaterial({
      uniforms: this.U, side: THREE.BackSide, depthWrite: false, depthTest: !env, fog: false,
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: SKY_GLSL + `uniform float uFlashL; varying vec3 vD;
      float hs(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vD); vec3 c = skyBase(d);
        float s = max(dot(d, uSunD), 0.0);
        ${env ? 'c += uSunC * pow(s, 200.0) * 6.0;' : `
        if (uStars > 0.0 && d.y > 0.0) { vec3 q = floor(d * 220.0); float st = step(0.9975, hs(q)); c += st * uStars * smoothstep(0.1, 0.5, d.y) * 2.0; }
        c += uSunC * smoothstep(0.9993, 0.9996, s) * 18.0;`}
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.22) * 0.2 + vec2(uT * 0.004, uT * 0.0015);
          float n = cl(p), th = 1.0 - uCover * 0.95;
          float a = smoothstep(th + 0.04, th + 0.2, n + 0.1);
          float n2 = cl(p + uSunD.xz * 0.03 + vec2(0.0, 0.01));
          float lit = clamp(0.62 + (n - n2) * 4.0 - (n - th - 0.2) * 0.8, 0.0, 1.0);
          vec3 cc = mix(uCloudD, uCloud, lit) + uSunC * pow(s, 10.0) * 0.5 * (1.0 - a * 0.5);
          cc += uFlashL * vec3(0.7, 0.75, 1.0) * a;
          float fade = smoothstep(0.02, 0.2, d.y);
          // far haze band of cumulus on the horizon
          float hz = texture2D(uN, vec2(atan(d.z, d.x) * 0.9549 + uT * 0.0008, 0.37)).r;
          float hb = smoothstep(0.0, 0.02, d.y) * (1.0 - smoothstep(hz * 0.10, hz * 0.16 + 0.01, d.y + (texture2D(uN, d.xz * 3.0 + d.y * 4.0).g - 0.5) * 0.05));
          c = mix(c, mix(uCloudD, uCloud, 0.55 + d.y * 4.0) * 0.5 + uHor * 0.5, hb * 0.55 * uCover * 1.6);
          c = mix(c, cc, a * fade * 0.95);
        }
        c += uFlashL * 0.15;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const geo = new THREE.SphereGeometry(10, 32, 16);
    this.mesh = new THREE.Mesh(geo, mat(false)); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.envScene = new THREE.Scene(); const em = new THREE.Mesh(geo, mat(true)); em.frustumCulled = false; this.envScene.add(em);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.cur = null; this.envRT = null; this.envKey = '';
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.hemi = new THREE.HemisphereLight(0xbfdfff, 0x806040, 0.6);
  }
  // Blend between two moods.
  set(a, b = a, t = 0) {
    const A = MOODS[a], B = MOODS[b], m = {};
    for (const k in A) m[k] = A[k].isColor ? A[k].clone().lerp(B[k], t) : A[k] + (B[k] - A[k]) * t;
    this.cur = m;
    const d = G.uSunDir.value.set(Math.sin(m.az) * Math.cos(m.el), Math.sin(m.el), Math.cos(m.az) * Math.cos(m.el)).normalize();
    this.U.uTop.value.copy(m.top); this.U.uHor.value.copy(m.hor); this.U.uGnd.value.copy(m.gnd).multiplyScalar(0.6);
    this.U.uSunC.value.copy(m.sun); this.U.uCloud.value.copy(m.cloud); this.U.uCloudD.value.copy(m.cloudD); this.U.uCover.value = m.cover; this.U.uStars.value = m.stars;
    G.uSunCol.value.copy(m.sun).multiplyScalar(m.sunI * 0.5);
    G.uFogCol.value.copy(m.hor); G.uFogSun.value.copy(m.fogSun); G.uFog.value.x = m.fog;
    G.uGlow.value = m.glow;
    this.sun.color.copy(m.sun); this.sun.intensity = m.sunI;
    this.hemi.color.copy(m.top).lerp(C('#ffffff'), 0.45); this.hemi.groundColor.copy(m.gnd); this.hemi.intensity = 0.55 * m.hemi;
    this.lightDir = d.clone(); if (this.lightDir.y < 0.22) { this.lightDir.y = 0.22; this.lightDir.normalize(); }
    return m;
  }
  bakeEnv(scene, key) {
    if (key === this.envKey && this.envRT) { scene.environment = this.envRT.texture; return; }
    this.envKey = key;
    const old = this.envRT;
    this.envRT = this.pmrem.fromScene(this.envScene, 0.02, 0.1, 100);
    scene.environment = this.envRT.texture;
    if (old) old.dispose();
  }
}
export { SKY_GLSL };
