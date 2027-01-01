// Sky dome, moods across the long day of the games, and image-based light baked from them.
import * as THREE from 'three';

const C = h => new THREE.Color(h);
// sun: [azimuth deg, elevation deg]
export const MOODS = {
  gold: { sun: [128, 30], sunCol: C('#ffc890'), sunI: 4.0, zenith: C('#2a4f8c'), horizon: C('#e8b88a'), cloud: C('#ffe2c0'), cloudDark: C('#7a7090'), cover: 0.5, fog: C('#b89a88'), fogD: 0.0028, ground: C('#5a4030'), env: 0.7, exp: 0.95, stars: 0, torch: 0.6, tint: [1.02, 1, 0.98], rim: [0.5, 0.6, 0.9] },
  noon: { sun: [150, 40], sunCol: C('#ffe6c4'), sunI: 3.5, zenith: C('#2458a8'), horizon: C('#c8c4c0'), cloud: C('#ffffff'), cloudDark: C('#8890a8'), cover: 0.45, fog: C('#a8a8b0'), fogD: 0.0022, ground: C('#6a5040'), env: 0.75, exp: 0.88, stars: 0, torch: 0.4, tint: [1, 1, 1], rim: [0.5, 0.6, 0.8] },
  dusk: { sun: [235, 22], sunCol: C('#ffa868'), sunI: 3.8, zenith: C('#27346a'), horizon: C('#f0a070'), cloud: C('#ffb088'), cloudDark: C('#4a4470'), cover: 0.55, fog: C('#7a6880'), fogD: 0.0032, ground: C('#3a2c30'), env: 1.0, exp: 1.05, stars: 0.15, torch: 1.2, tint: [1.02, 0.99, 1.0], rim: [0.6, 0.6, 1.1] },
  night: { sun: [140, 40], sunCol: C('#90b0ff'), sunI: 2.0, zenith: C('#070c22'), horizon: C('#2c3a64'), cloud: C('#6070a0'), cloudDark: C('#121830'), cover: 0.45, fog: C('#1e2844'), fogD: 0.004, ground: C('#2a1c18'), env: 1.6, exp: 1.4, stars: 1, torch: 2.2, tint: [0.98, 1, 1.04], rim: [0.5, 0.7, 1.3], moon: 1 },
  ember: { sun: [215, 30], sunCol: C('#ffb48a'), sunI: 2.8, zenith: C('#1c1a30'), horizon: C('#b8583a'), cloud: C('#e88a60'), cloudDark: C('#2a2030'), cover: 0.65, fog: C('#5a3a40'), fogD: 0.004, ground: C('#3a2018'), env: 1.3, exp: 1.15, stars: 0, torch: 1.6, tint: [1.0, 1, 1.02], rim: [1.1, 0.6, 0.4] },
  dawn: { sun: [110, 20], sunCol: C('#ffd0b0'), sunI: 3.8, zenith: C('#3a64a8'), horizon: C('#ffc8b0'), cloud: C('#fff0e8'), cloudDark: C('#8078a0'), cover: 0.45, fog: C('#c0b0c0'), fogD: 0.003, ground: C('#4a3a34'), env: 0.9, exp: 1.0, stars: 0, torch: 0.5, tint: [1.01, 1, 1], rim: [0.6, 0.7, 1.0] },
};
export const moodForWave = w => w < 3 ? 'gold' : w < 5 ? 'noon' : w < 8 ? 'dusk' : w === 8 ? 'ember' : w < 11 ? 'night' : 'ember';

export function sunVector(m, out = new THREE.Vector3()) {
  const a = m.sun[0] * Math.PI / 180, e = m.sun[1] * Math.PI / 180;
  return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}

export function makeSky(noise) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { tNoise: { value: noise }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: C(1) }, uZen: { value: C(1) }, uHor: { value: C(1) }, uCloud: { value: C(1) }, uCloudD: { value: C(1) }, uGround: { value: C(1) }, uCover: { value: 0.5 }, uStars: { value: 0 }, uTime: { value: 0 }, uMoon: { value: 0 }, uEnv: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `precision highp float; varying vec3 vD;
uniform sampler2D tNoise; uniform vec3 uSun, uSunCol, uZen, uHor, uCloud, uCloudD, uGround; uniform float uCover, uStars, uTime, uMoon, uEnv, uFlash;
float h1(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cl(vec2 uv){ return texture2D(tNoise, uv).r * 0.62 + texture2D(tNoise, uv * 2.7 + 0.3).g * 0.28 + texture2D(tNoise, uv * 7.1 + 0.7).b * 0.10; }
void main(){
  vec3 d = normalize(vD); float y = max(d.y, 0.0);
  float s = max(dot(d, uSun), 0.0);
  vec3 col = mix(uHor, uZen, pow(y, 0.45));
  col += uSunCol * (pow(s, 5.0) * 0.25 + pow(s, 40.0) * 0.5) * (1.0 - uMoon * 0.7);
  col = mix(col, uHor * 1.1 + uSunCol * 0.25 * pow(s, 3.0), exp(-y * 9.0) * 0.6);
  if (uStars > 0.0 && d.y > 0.0) { vec3 g = floor(d * 260.0); float h = h1(g); col += vec3(0.9, 0.95, 1.0) * step(0.9975, h) * uStars * (0.5 + 2.0 * fract(h * 911.0)) * smoothstep(0.05, 0.4, y); }
  float disc = smoothstep(0.9993 - uMoon * 0.0012, 0.9996 - uMoon * 0.0012, s);
  vec3 sunC = uSunCol * disc * (uMoon > 0.5 ? 3.0 * (0.7 + 0.5 * texture2D(tNoise, d.xy * 3.0).g) : 30.0) * (1.0 - uEnv * 0.9);
  col += sunC;
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.12) * 0.22 + vec2(uTime * 0.004, uTime * 0.0015);
    float n = cl(uv), th = 0.5 + (0.5 - uCover) * 0.5, cov = smoothstep(th - 0.06, th + 0.16, n);
    float n2 = cl(uv + uSun.xz * 0.03);
    float lit = clamp(0.55 + (n - n2) * 9.0, 0.0, 1.0);
    vec3 cc = mix(uCloudD, uCloud, lit) + uSunCol * pow(s, 8.0) * (1.0 - cov) * 1.5;
    cc += uFlash * vec3(0.6, 0.7, 1.0);
    col = mix(col, cc, cov * smoothstep(0.0, 0.18, d.y) * 0.92);
  }
  col = mix(col, uGround, smoothstep(0.0, -0.08, d.y));
  if (uEnv > 0.5) { // warm bounce and a few hot spots so metal has something to mirror
    float az = atan(d.z, d.x);
    col += vec3(1.0, 0.5, 0.2) * 0.5 * exp(-abs(d.y - 0.05) * 10.0) * (0.5 + 0.5 * sin(az * 7.0));
    col = mix(col, uGround * 1.6 + uSunCol * 0.08, smoothstep(0.25, 0.1, d.y) * step(0.0, d.y) * 0.5);
  }
  gl_FragColor = vec4(col, 1.0);
}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

export function applySky(sky, m) {
  const u = sky.material.uniforms;
  sunVector(m, u.uSun.value);
  u.uSunCol.value.copy(m.sunCol); u.uZen.value.copy(m.zenith); u.uHor.value.copy(m.horizon);
  u.uCloud.value.copy(m.cloud); u.uCloudD.value.copy(m.cloudDark); u.uGround.value.copy(m.ground);
  u.uCover.value = m.cover; u.uStars.value = m.stars; u.uMoon.value = m.moon || 0;
}

export function lerpMood(a, b, t, out = {}) {
  for (const k in a) {
    const x = a[k], y = b[k] ?? x;
    if (x?.isColor) (out[k] ||= new THREE.Color()).lerpColors(x, y, t);
    else if (Array.isArray(x)) out[k] = x.map((v, i) => v + (y[i] - v) * t);
    else out[k] = x + (y - x) * t;
  }
  out.moon = t < 0.5 ? a.moon || 0 : b.moon || 0;
  return out;
}
