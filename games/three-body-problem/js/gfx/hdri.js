// Photographed high dynamic range panoramas that light each set. See tests/three-body-problem/art/hdri.py.
import * as THREE from './three.js';
import { loadTex, texOpts } from './assets.js';
import { ENV } from './envindex.js';

export const ENV_OF = {
  day: 'day', tropic: 'day', golden: 'golden', dawn: 'dawn', reddawn: 'dusk', overcast: 'overcast', rain: 'overcast', gloom: 'storm', crater: 'storm',
  night: 'night', ruin: 'dusk', void: 'dim', ideatic: 'stars', starry: 'stars', frost: 'dawn', scorch: 'dusk', inferno: 'dusk', ash: 'storm', dusk: 'dusk', cmb: 'dim', sunset: 'golden', haze: 'overcast',
  warm: 'warm', memory: 'warm', cold: 'cold', bright: 'cold', dim: 'dim', dark: 'dim', alarm: 'dim', office: 'office', ember: 'dim', alien: 'cold',
};
export const ENVS = {};
export const envFor = (mood, over) => over?.hdri || ENV_OF[mood] || 'cold';

export function loadEnv(name) {
  if (ENVS[name]) return Promise.resolve(ENVS[name]);
  return loadTex(`env/${name}.webp`, { srgb: false, max: texOpts.detail ? 2048 : 1024 }).then(t => {
    t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 1;
    return ENVS[name] = { t, name, sky: !['night', 'warm', 'cold', 'dim', 'office'].includes(name), ...ENV[name] };
  }).catch(() => null); // the procedural dome still lights the set
}

export const HDRI_GLSL = `
uniform sampler2D tEnv; uniform vec4 uEnv, uBand, uEnvG; uniform vec3 uEnvGain, uEnvMean;
vec3 envAt(vec3 d, float lod){
  float u = atan(d.x, d.z) / 6.2831853 + uEnv.x;
  float v = .5 - asin(clamp(d.y, -1., 1.)) / 3.14159265;
  vec3 e = textureLod(tEnv, vec2(u, v * uEnvG.x), lod).rgb;
  return (exp2(e * 9.0028) - 1.) / 16.;
}
// typical brightness of the photograph at this elevation
float bandAt(float y){
  float t = degrees(asin(clamp(y, 0., 1.)));
  return t < 14. ? mix(uBand.x, uBand.y, sat((t - 4.) / 10.)) : t < 30. ? mix(uBand.y, uBand.z, (t - 14.) / 16.) : mix(uBand.z, uBand.w, sat((t - 30.) / 35.));
}`;

const lum = c => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
// Mean radiance of the procedural dome above and below the horizon, so a panorama can stand in for it at the same exposure.
export function domeMean(M) {
  const top = new THREE.Color(M.top), hor = new THREE.Color(M.hor), gnd = new THREE.Color(M.gnd), glow = new THREE.Color(M.glow).multiplyScalar(M.glowK);
  const sun = new THREE.Color(M.sun).multiplyScalar(Math.min(M.sunK, 2.5) * 0.6), cl = new THREE.Color(M.cloudC).multiplyScalar(M.sunK > 2 ? 1.1 : 1);
  const up = new THREE.Color(0, 0, 0), dn = new THREE.Color(0, 0, 0), c = new THREE.Color(); let wu = 0, wd = 0;
  const add = (o, s, k, w) => { o.r += s.r * k * w; o.g += s.g * k * w; o.b += s.b * k * w; };
  for (let i = 0; i < 32; i++) {
    const y = (i + 0.5) / 32; // equal solid angle
    if (M.nebula) { c.copy(gnd).lerp(top, y * 0.5 + 0.5); add(up, c, 1, 1); add(up, glow, 0.4, 1); add(up, new THREE.Color(0.03, 0.02, 0.04), M.nebula, 1); wu++; c.copy(gnd).lerp(top, 0.5 - y * 0.5); add(dn, c, 1, 1); add(dn, glow, 0.4, 1); wd++; continue; }
    c.copy(hor).lerp(top, y ** 0.45); add(c, glow, Math.exp(-y * 7) * 0.7, 1);
    const cov = Math.min(1, M.cloud * 1.1) * 0.85 * Math.min(1, y / 0.2) * 0.8;
    if (cov > 0) { const cc = cl.clone().multiplyScalar(0.9); add(cc, glow, 0.8, 1); c.lerp(cc, cov); }
    add(up, c, 1, 1); wu++;
    if (M.panels && y > 0.2) add(up, sun, 0.24 * 0.6 * M.panels * 2, 1);
    if (M.panels && Math.abs(y - 0.15) < 0.1) add(up, sun, 0.25 * M.panels * (1 - Math.abs(y - 0.15) / 0.1) * 0.5, 1);
    const t = Math.min(1, y / 0.12), s = t * t * (3 - 2 * t); c.copy(hor); add(c, glow, 0.6, 1); c.lerp(gnd, s); add(dn, c, 1, 1); wd++;
  }
  up.multiplyScalar(1 / wu); dn.multiplyScalar(1 / wd);
  add(up, sun, (M.disc ?? 1) * (0.12 / 9 + 0.3 / 65 + 0.5 / 21) * 0.5, 1);
  return { up, dn };
}

// Gain that brings a panorama to the dome's brightness and most of the way to its hue.
export function envGain(env, M, keep = 0.35) {
  const { up, dn } = domeMean(M), sky = env.sky;
  const want = sky ? up : up.clone().add(dn).multiplyScalar(0.5), L = Math.max(lum(want), 1e-4);
  const mean = env.mean, mL = mean[0] * 0.2126 + mean[1] * 0.7152 + mean[2] * 0.0722;
  return new THREE.Vector3(...['r', 'g', 'b'].map((k, i) => (want[k] / mean[i]) * (1 - keep) + (L / mL) * keep));
}
