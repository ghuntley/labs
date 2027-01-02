// Lighting and grading presets for each authored mood.
import * as THREE from './three.js';
import { G } from './materials.js';
import { SKY } from './manifest.js';
import { loadSky, skyRot, skyElev } from './sky.js';

// sky, gain (sky multiplier), sun colour, sun power, elevation override, fog density, lamp colour, exposure, grade
export const MOODS = {
  day: { sky: 'day', gain: [1, 1, 1], sun: [1, 0.95, 0.86], pow: 3.2, fog: 0.004, lamp: 0xffd8a0, exp: 0.95, amb: 0.25, sat: 1.0, sh: [0.95, 1, 1.08], hi: [1.04, 1, 0.95], glow: 0xffc070 },
  gold: { sky: 'dusk', gain: [1.1, 0.95, 0.75], sun: [1, 0.72, 0.42], pow: 3.2, el: 0.32, fog: 0.006, lamp: 0xffb060, exp: 1.05, amb: 0.3, sat: 1.08, sh: [0.95, 0.95, 1.08], hi: [1.1, 1, 0.86], glow: 0xffb050 },
  dusk: { sky: 'dusk', gain: [1, 0.85, 0.85], sun: [1, 0.6, 0.35], pow: 2.8, el: 0.22, fog: 0.007, lamp: 0xffa860, exp: 1.15, amb: 0.35, sat: 1.05, sh: [0.9, 0.95, 1.15], hi: [1.1, 0.97, 0.85], glow: 0xff9040 },
  dawn: { sky: 'dawn', gain: [1.2, 1.1, 1.1], sun: [1, 0.75, 0.6], pow: 2.4, el: 0.25, fog: 0.009, lamp: 0xffc890, exp: 1.2, amb: 0.45, sat: 0.95, sh: [0.9, 0.97, 1.15], hi: [1.08, 1, 0.92], glow: 0xffb080 },
  night: { sky: 'night', gain: [0.16, 0.2, 0.32], sun: [0.5, 0.65, 1], pow: 1.3, el: 0.6, fog: 0.01, lamp: 0xffa850, exp: 1.5, amb: 0.5, sat: 0.85, sh: [0.85, 0.95, 1.25], hi: [1.05, 1, 0.95], glow: 0xffa850, dark: 1 },
  dim: { sky: 'overcast', gain: [0.45, 0.47, 0.52], sun: [0.8, 0.85, 0.95], pow: 1.3, fog: 0.012, lamp: 0xffb870, exp: 1.35, amb: 0.5, sat: 0.85, sh: [0.92, 0.98, 1.1], hi: [1.05, 1, 0.93], glow: 0xffb060, dark: 0.6 },
  cold: { sky: 'overcast', gain: [0.6, 0.72, 0.95], sun: [0.75, 0.85, 1], pow: 1.8, fog: 0.012, lamp: 0x90c8ff, exp: 1.2, amb: 0.5, sat: 0.8, sh: [0.85, 0.97, 1.2], hi: [0.95, 1.02, 1.1], glow: 0x70c0ff },
  storm: { sky: 'storm', gain: [0.4, 0.44, 0.52], sun: [0.75, 0.82, 1], pow: 1.3, fog: 0.016, lamp: 0xffb060, exp: 1.35, amb: 0.55, sat: 0.75, sh: [0.88, 0.97, 1.15], hi: [1, 1, 1], glow: 0x90b0ff, dark: 0.6 },
  fire: { sky: 'dusk', gain: [0.8, 0.45, 0.32], sun: [1, 0.58, 0.32], pow: 2.8, el: 0.4, fog: 0.01, lamp: 0xff7a30, exp: 1.15, amb: 0.3, sat: 0.98, sh: [0.95, 0.92, 1.02], hi: [1.1, 0.99, 0.86], glow: 0xff6a20, dark: 0.5, haze: 0.55 },
  red: { sky: 'dusk', gain: [0.8, 0.25, 0.22], sun: [1, 0.35, 0.25], pow: 2.2, el: 0.4, fog: 0.012, lamp: 0xff4030, exp: 1.3, amb: 0.45, sat: 1.0, sh: [1.1, 0.88, 0.95], hi: [1.1, 0.95, 0.9], glow: 0xff3020, dark: 0.6, haze: 0.65 },
  green: { sky: 'overcast', gain: [0.35, 0.6, 0.42], sun: [0.6, 1, 0.7], pow: 1.7, fog: 0.014, lamp: 0x60ff90, exp: 1.3, amb: 0.5, sat: 0.95, sh: [0.85, 1.08, 1], hi: [1, 1.05, 0.92], glow: 0x50ff90, dark: 0.5 },
  warp: { sky: 'storm', gain: [0.7, 0.35, 0.9], sun: [0.85, 0.55, 1], pow: 2.0, el: 0.5, fog: 0.012, lamp: 0xc060ff, exp: 1.3, amb: 0.5, sat: 1.1, sh: [1.05, 0.88, 1.2], hi: [1.08, 0.95, 1.05], glow: 0xc050ff, dark: 0.5 },
  sepia: { sky: 'overcast', gain: [0.8, 0.7, 0.6], sun: [1, 0.9, 0.75], pow: 2.2, fog: 0.012, lamp: 0xffd8a0, exp: 1.2, amb: 0.5, sat: 0.6, sh: [1, 1, 1], hi: [1, 1, 1], glow: 0xffd8a0 },
};

const v3 = (c, a, k = 1) => c.setRGB(a[0] * k, a[1] * k, a[2] * k);
const soft = (a, k) => { const l = a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11, m = Math.max(...a, 1e-3); return a.map(c => (c + (l + (m - l) * 0.5 - c) * k)); };
const lum = a => a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11;

async function probe(u, name, k) {
  u.tSky.value = await loadSky(name); const S = SKY[name];
  u.uProbe.value.set(k, Math.max(0.2, (lum(S.hor) + lum(S.zen)) / 2));
}

// o: { mode: 'out'|'in'|'space'|'warp', az, fogK, probe, lamp, planet, misc, key, warpCols }
export async function applyMood(R, name, o = {}) {
  const M = MOODS[name] || MOODS.dim, u = R.sky.material.uniforms, mode = o.mode || 'out';
  const az = o.az ?? -2.2;
  const lamp = new THREE.Color(o.lamp ?? M.lamp), raw = [lamp.r, lamp.g, lamp.b], lc = soft(raw, 0.45), sun = soft(M.sun, 0.35); lamp.setRGB(...lc);
  u.uMisc.value.set(0.85, 0, 0, 0); u.uProbe.value.set(0, 1); u.uPlanet.value.w = 0; u.uSunC.value.setRGB(0, 0, 0); u.uRot.value = 0;
  let el = M.el ?? 0.6, envI = 1;
  const setDir = e => G.uSunD.value.set(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)).normalize();

  if (mode === 'out') {
    const sky = o.sky || M.sky, S = SKY[sky];
    u.tSky.value = await loadSky(sky); u.uMode.value = 0; u.uRot.value = skyRot(sky, az);
    const gain = o.gain || soft(M.gain, 0.4); u.uGain.value.set(...gain);
    el = Math.max(0.2, o.el ?? M.el ?? skyElev(sky)); setDir(el);
    let hor = S.hor.map((c, i) => c * gain[i]); const hl = lum(hor); if (hl > 0.7) hor = hor.map(c => c * 0.7 / hl);
    let zen = S.zen.map((c, i) => c * gain[i]);
    v3(G.uFogC.value, o.fogC || hor, o.fogC ? 1 : o.haze ?? M.haze ?? 0.8);
    v3(G.uFogS.value, M.sun, M.dark ? 0.05 : 0.25);
    G.uFogP.value.set((M.fog) * (o.fogK ?? 1), o.fogH ?? 0.04, 0, 0.97);
    v3(R.sun.color, sun); R.sun.intensity = M.pow * (o.powK ?? 1);
    v3(G.uAmb.value, zen.map(c => Math.min(c, 1.2)), M.amb * (M.dark ? 3 : 1) * (o.ambK ?? 1));
    v3(G.uGround.value, hor, 0.15);
    if (!M.dark && (sky === 'day' || sky === 'dusk' || sky === 'dawn')) v3(u.uSunC.value, M.sun, 0.6);
    envI = o.envI ?? (M.dark ? 1.6 : 1.1);
    R.rays = M.dark ? 0.15 : 0.35;
    if (o.misc) u.uMisc.value.w = o.misc;
  } else if (mode === 'in') {
    setDir(o.el ?? 0.95);
    const base = o.base || lc.map(c => c * 0.3 + 0.4);
    if (o.probe) { u.tSky.value = await loadSky(o.probe); u.uMode.value = 0; u.uMisc.value.x = 0; u.uGain.value.set(base[0] * 0.8, base[1] * 0.8, base[2] * 0.8); }
    else { u.uMode.value = 3; v3(u.uA.value, base, 0.5); v3(u.uB.value, base, 0.12); v3(u.uC.value, lc, 2.5); await probe(u, o.hdri || 'crypt', 0.6); }
    v3(G.uFogC.value, base, 0.06); G.uFogS.value.setRGB(0, 0, 0);
    G.uFogP.value.set(0.012 * (o.fogK ?? 1), 0.02, 0, 0.9);
    const key = o.key || sun.map((c, i) => c * 0.7 + lc[i] * 0.3);
    v3(R.sun.color, key); R.sun.intensity = (o.pow ?? 1.6) * 1.25;
    v3(G.uAmb.value, base, 0.5); v3(G.uGround.value, base, 0.18);
    envI = 1.2; R.rays = 0;
  } else if (mode === 'space') {
    u.uMode.value = 1; setDir(o.el ?? 0.35); await probe(u, 'night', 0.35);
    v3(u.uA.value, o.nebA || lc.map(c => c * 0.5)); v3(u.uB.value, o.nebB || [0.15, 0.25, 0.6]);
    if (o.planet) { u.uPlanet.value.set(...o.planet); u.uPlanetC.value.set(o.planetC ?? 0x6080a0); }
    if (o.rings) u.uMisc.value.y = 1; if (o.city) u.uMisc.value.z = 1; if (o.misc) u.uMisc.value.w = o.misc;
    const sc = M.sun.map(c => 0.5 + c * 0.5);
    v3(u.uSunC.value, sc, 1); v3(R.sun.color, sc); R.sun.intensity = 3.5;
    G.uFogC.value.setRGB(0, 0, 0); G.uFogS.value.setRGB(0, 0, 0); G.uFogP.value.set(0.0001, 0.01, 0, 0.5);
    G.uAmb.value.setRGB(0.12, 0.14, 0.2); G.uGround.value.setRGB(0.05, 0.05, 0.08);
    envI = 1.5; R.rays = 0.3;
  } else {
    u.uMode.value = 2; setDir(0.7); await probe(u, 'storm', 0.4);
    const [a, b, c] = o.warpCols || [raw.map(x => x * 0.05), lc.map(x => x * 0.4), raw.map(x => x * 0.4)];
    v3(u.uA.value, a); v3(u.uB.value, b); v3(u.uC.value, c);
    v3(G.uFogC.value, b, 0.35); G.uFogS.value.setRGB(0, 0, 0); G.uFogP.value.set(0.02 * (o.fogK ?? 1), 0.03, 0, 0.95);
    v3(R.sun.color, soft(M.sun, 0.5)); R.sun.intensity = 2.2;
    v3(G.uAmb.value, soft(b, 0.5).map(v => v + 0.15), 1.2); v3(G.uGround.value, b, 0.5);
    if (o.misc) u.uMisc.value.w = o.misc;
    envI = 1.6; R.rays = 0;
  }
  G.uBake.value.copy(lamp).multiplyScalar(mode === 'in' ? 1.6 : M.dark ? 1.6 : 0.3);
  const fill = mode === 'in' ? 0.6 : M.dark || mode === 'warp' ? 0.6 : 0.3;
  G.uFill.value.setRGB(fill * (0.8 + lc[0] * 0.2), fill * (0.8 + lc[1] * 0.2), fill * (0.8 + lc[2] * 0.2));
  v3(G.uRimC.value, M.sun.map((c, i) => c * 0.5 + lc[i] * 0.5), M.dark || mode !== 'out' ? 0.8 : 0.3);
  G.uSnow.value = o.snow || 0; G.uWet.value = o.wet || 0;
  // key light for scattering, and the light the ground throws back
  G.uKey.value.copy(R.sun.color).multiplyScalar(R.sun.intensity * (mode === 'in' ? 0.5 : 0.6));
  const fl = o.floor || [0.2, 0.18, 0.16], sunUp = Math.max(0.2, G.uSunD.value.y), sc = R.sun.color.toArray(), am = G.uAmb.value.toArray();
  const bk = mode === 'out' ? 1 : 0.6;
  G.uBounce.value.setRGB(...fl.map((f, i) => bk * f * (sc[i] * R.sun.intensity * sunUp * 0.35 + am[i] * 0.8)));
  G.uAge.value.set(...(o.age || [0.5, 0, 0, 0]));
  R.vol = o.vol ?? (mode === 'out' ? (M.dark ? 0.5 : 1) : mode === 'in' ? 0.6 : mode === 'warp' ? 0.5 : 0);
  R.indoor = mode === 'in';
  R.captureEnv(envI);
  if (o.after) o.after(u);
  R.look = { exp: (o.exp ?? (mode === 'in' ? 1.5 : mode === 'space' ? 1.1 : M.exp)), sat: M.sat, sh: M.sh, hi: M.hi, sepia: name === 'sepia' ? 0.9 : 0, warp: name === 'warp' ? 0.25 : 0, bloom: M.dark || mode !== 'out' ? 0.09 : 0.06, flare: mode === 'in' || mode === 'warp' ? 0 : 0.6,
    // comfortable band of log2 luminance, strength and reach in stops of the correction outside it
    eye: mode === 'space' ? [-4.2, -1.5, 0.5, 0.6] : [M.dark ? -3.2 : -2.9, -1.4, 0.8, 1.0] };
  applyLook(R);
  return M;
}

export function applyLook(R) {
  const L = R.look, g = R.post.grade; if (!L) return;
  g.uExp.value = L.exp; g.uBloom.value = L.bloom;
  R.post.adapt.uniforms.uEye.value.set(...L.eye); R.post.settle = 3;
  g.uShadowTint.value.set(...L.sh); g.uHighTint.value.set(...L.hi);
  g.uLook.value.set(L.sat, 1.06, 0.45, 0.025);
  g.uLift.value.set(0.008, 0.008, 0.012);
  g.uFx2.value.w = L.flare; g.uSunCol.value.copy(R.sun.color);
  g.uPsi.value.set(0, L.warp, L.sepia, 0);
}
