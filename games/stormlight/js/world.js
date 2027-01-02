// Builds each environment around its walkable layout and lights it for the mood.
import * as THREE from './three.js';
import { Batch, groundMat, instanced, lib, loadTex, variant } from './models.js';
import { LIGHT } from './light.js';
import { dressWorld, Decals, onlookers } from './dress.js';
import { DRESS } from '../core/dress.js';
import * as A from './arch.js';
import * as Fu from './furnish.js';
import * as Sets from './sets.js';
import { relight, paneFor } from './bake.js';
import { gradeFor } from './grading.js';
import { rng, clamp } from '../core/util.js';
import { fracture, weather, edgeOf } from '../core/fracture.js';

// ------------------------------------------------------------------ noise
const perm = new Uint8Array(512); { const r = rng(99); const p = Array.from({ length: 256 }, (_, i) => i).sort(() => r() - 0.5); for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
function vn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (a, b) => perm[(perm[(xi + a) & 255] + yi + b) & 511] / 255;
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += vn(x * f + i * 17.3, y * f + i * 9.1) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; };
const ridge = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += (1 - Math.abs(vn(x * f + i * 31, y * f) * 2 - 1)) ** 2 * a; a *= 0.5; f *= 2.1; } return s; };
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ moods
const C = (r, g, b) => new THREE.Color(r, g, b);
export const MOODS = {
  day: { vol: 0.003, sky: 'day', sun: [1, 0.94, 0.84], I: 3.2, env: 0.9, exp: 0.95, fog: 0.0016, elev: 32, sat: 1.05, con: 1.06 },
  dawn: { vol: 0.004, sky: 'dawn', sun: [1, 0.7, 0.5], I: 2.4, env: 0.7, exp: 1.0, fog: 0.0024, elev: 14, sat: 1.05, con: 1.08, skyExp: 0.6, envTint: [1.08, 0.96, 0.9], rays: 0.12, hold: 0.8, warm: 0.35 },
  dusk: { vol: 0.0035, sky: 'dusk', sun: [1, 0.64, 0.4], I: 3.0, env: 0.8, exp: 1.0, fog: 0.0018, elev: 15, sat: 1.06, con: 1.1, tint: [1.0, 0.9, 0.88], envTint: [1.15, 0.92, 0.8], skyExp: 0.68, rays: 0.12, hold: 0.8, warm: 0.85, fogC: [0.55, 0.37, 0.3] },
  night: { vol: 0.006, sky: 'night', sun: [0.55, 0.68, 1], I: 0.9, env: 0.35, exp: 1.25, fog: 0.004, elev: 35, sat: 0.85, con: 1.08, tint: [0.35, 0.45, 0.8], skyExp: 0.16, lamps: 1, rays: 0.1 },
  overcast: { vol: 0.002, sky: 'overcast', sun: [0.9, 0.93, 1], I: 1.3, env: 1.3, exp: 1.05, fog: 0.004, elev: 50, sat: 0.9, con: 1.05, skyExp: 1.6, rays: 0 },
  rain: { vol: 0.003, sky: 'storm', sun: [0.75, 0.82, 0.95], I: 0.9, env: 1.1, exp: 1.1, fog: 0.009, elev: 50, sat: 0.8, con: 1.05, skyExp: 1.3, tint: [0.8, 0.88, 1], rain: 1, wet: 0.8, rays: 0 },
  highstorm: { vol: 0.004, sky: 'storm', sun: [0.6, 0.72, 1], I: 0.9, env: 0.8, exp: 1.15, fog: 0.008, elev: 40, sat: 0.8, con: 1.12, skyExp: 0.9, tint: [0.6, 0.7, 0.95], rain: 1.6, wet: 1, storm: 1, bolt: [0.6, 0.75, 1], rays: 0, lamps: 0.6 },
  everstorm: { vol: 0.006, sky: 'storm', sun: [1, 0.62, 0.55], I: 1.7, env: 0.8, exp: 1.15, fog: 0.005, elev: 28, sat: 0.95, con: 1.1, skyExp: 0.9, tint: [1.0, 0.6, 0.62], rain: 0.6, wet: 0.5, storm: 1, bolt: [1, 0.15, 0.12], rays: 0.1, hor: [0.3, 0.11, 0.11], zen: [0.07, 0.03, 0.05] },
  fire: { vol: 0.005, sky: 'dusk', sun: [1, 0.5, 0.25], I: 1.8, env: 0.5, exp: 1.05, fog: 0.006, elev: 15, sat: 1.05, con: 1.1, tint: [1, 0.55, 0.35], skyExp: 0.45, embers: 1, lamps: 1, storm: 0.5, hor: [0.5, 0.2, 0.08], zen: [0.1, 0.05, 0.04] },
  gloom: { vol: 0.005, sky: 'overcast', sun: [0.7, 0.78, 0.95], I: 0.9, env: 0.8, exp: 1.0, fog: 0.007, elev: 30, sat: 0.7, con: 1.08, skyExp: 0.9, tint: [0.7, 0.78, 0.95], rays: 0, lamps: 0.7 },
  radiant: { vol: 0.005, sky: 'dawn', sun: [1, 0.88, 0.68], I: 3.0, env: 0.85, exp: 1.0, fog: 0.0022, elev: 20, sat: 1.1, con: 1.06, tint: [1.1, 1.0, 0.85], skyExp: 0.75, rays: 0.3, hold: 0.5, bloom: 0.7, motes: 1 },
  festive: { vol: 0.006, sky: 'night', sun: [0.6, 0.65, 1], I: 0.8, env: 0.45, exp: 1.25, fog: 0.003, elev: 35, sat: 1.1, con: 1.06, tint: [0.45, 0.45, 0.8], skyExp: 0.2, lamps: 1.4, rays: 0 },
};

export async function applyMood(g, W, mood) {
  const M = MOODS[mood] || MOODS.day, U = g.skyU, meta = g.skies[M.sky], S = W.style;
  const az = W.sunAz ?? 0.8, el = THREE.MathUtils.degToRad(Math.max(M.elev, S.elev || 0));
  const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), -Math.sin(az) * Math.cos(el));
  const tint = M.tint || [1, 1, 1], se = M.skyExp ?? 1;
  const [sky, env] = await Promise.all([g.skyTex(M.sky), S.indoor ? g.envTex(S.envTex || 'hall', S.envTint || [1, 1, 1]) : S.mode ? g.envTex('night', S.envTint || [0.6, 0.6, 1]) : g.envTex(M.sky, M.envTint || tint)]);
  if (W.dead) return;
  W.mood = mood; W.M = M;
  const hor = M.hor ? C(...M.hor) : C(...meta.hor).multiply(C(...tint)).multiplyScalar(se), zen = M.zen ? C(...M.zen) : C(...meta.zen).multiply(C(...tint)).multiplyScalar(se);
  U.tSky.value = sky; U.uRot.value = az; U.uExp.value = se; U.uTint.value.setRGB(...tint); U.uSun.value.copy(dir); U.uMode.value = S.mode || 0; U.uStorm.value = S.mode ? 0 : M.storm || 0; U.uMix.value = M.hor ? 0.5 : 0; U.uCloud.value = M.hold || 0; U.uWarm.value = M.warm || 0;
  // keep the visible sun near the photographed one
  if (!S.mode) { const e2 = THREE.MathUtils.degToRad(clamp(meta.elev, 4, 60)); U.uSun.value.set(Math.cos(az) * Math.cos(e2), Math.sin(e2), -Math.sin(az) * Math.cos(e2)); }
  g.lightDir = dir.clone();
  const sunC = C(...(M.bolt && M.storm ? M.bolt : M.sun));
  U.uSunCol.value.copy(sunC); U.uHor.value.copy(hor); U.uZen.value.copy(zen); U.uGround.value.copy(hor).multiplyScalar(0.5);
  g.scene.environment = env; g.scene.environmentRotation.set(0, az, 0);
  const G = g.grade; Object.assign(G, { exposure: M.exp, sat: M.sat, contrast: M.con, bloom: M.bloom || 0.55, rays: M.rays ?? 0.25, vignette: 0.3 }); G.tint.setRGB(1, 1, 1); G.lift.setRGB(0, 0, 0);
  g.sun.color.setRGB(...M.sun); g.sun.intensity = M.I; g.scene.environmentIntensity = M.env * (S.amb || 1);
  g.hemi.color.copy(zen).lerp(C(1, 1, 1), 0.5); g.hemi.groundColor.setRGB(0.25, 0.2, 0.16); g.hemi.intensity = 0.35 * (S.amb || 1) ** 2;
  const fogC = M.fogC ? C(...M.fogC) : hor.clone().lerp(zen, 0.25).multiplyScalar(0.85); { const l = fogC.r * 0.3 + fogC.g * 0.6 + fogC.b * 0.1; if (l > 0.6) fogC.multiplyScalar(0.6 / l); } g.scene.fog.color.copy(fogC).multiplyScalar(S.fogK ?? 1); g.scene.fog.density = M.fog * (S.fog ?? 1); G.rays *= S.rays ?? 1;
  lib.wet.value = S.indoor ? 0 : M.wet || 0; lib.wind.value = M.storm ? 3 : 1;
  g.sky.visible = !S.indoor || !!S.openSky;
  let lamps = M.lamps || 0.25;
  if (S.indoor) {
    const dark = { night: 0.55, gloom: 0.6, highstorm: 0.6, everstorm: 0.6, rain: 0.8, overcast: 0.85, fire: 0.8 }[mood] ?? 1;
    const L = S.light || {}; g.sun.color.set(L.sun || '#ffd9a8'); g.sun.intensity = (L.I ?? 1.6) * dark; if (mood === 'everstorm' || mood === 'fire') g.sun.color.set('#ff9070');
    g.lightDir = new THREE.Vector3(...(L.dir || [0.5, 0.8, 0.3])).normalize();
    g.scene.environmentIntensity = (L.env ?? 0.7) * dark; g.hemi.color.set(L.sky || '#c8b8a8'); g.hemi.groundColor.set('#302820'); g.hemi.intensity = (L.hemi ?? 0.5) * dark;
    g.scene.fog.color.set(L.fog || '#1a1410'); g.scene.fog.density = L.fogD ?? 0.012; g.scene.background = g.scene.fog.color;
    G.exposure = (L.exp ?? 1.25); G.sat = mood === 'gloom' ? 0.8 : 1.05; G.contrast = 1.08; G.rays = 0; G.bloom = 0.7; G.vignette = 0.5; lamps = 1.3 - dark * 0.4;
    if (S.openSky) { g.scene.fog.color.copy(fogC); }
  } else g.scene.background = null;
  if (S.mode === 1) { // Shadesmar
    U.uHor.value.setRGB(0.16, 0.15, 0.26); U.uZen.value.setRGB(0.005, 0.005, 0.015); U.uGround.value.setRGB(0.02, 0.02, 0.04); U.uSunCol.value.setRGB(0.8, 0.85, 1); U.uSun.value.set(Math.cos(az), 0.16, -Math.sin(az)).normalize();
    g.sun.color.set('#c4c8f0'); g.sun.intensity = 1.4; g.scene.environmentIntensity = 0.8; g.hemi.color.set('#8078b0'); g.hemi.intensity = 0.6; g.scene.fog.color.setRGB(0.07, 0.065, 0.12); g.scene.fog.density = 0.006;
    Object.assign(G, { exposure: 1.3, sat: 0.95, bloom: 0.7, rays: 0.12 }); lamps = 1;
  }
  if (S.mode === 2) { // vision
    const pal = { everstorm: [[0.4, 0.07, 0.05], [0.04, 0.0, 0.02], [1, 0.4, 0.2]], fire: [[0.36, 0.14, 0.05], [0.05, 0.02, 0.02], [1, 0.55, 0.25]], gloom: [[0.12, 0.13, 0.18], [0.01, 0.01, 0.02], [0.5, 0.55, 0.8]], night: [[0.08, 0.1, 0.25], [0.0, 0.0, 0.03], [0.5, 0.6, 1]], highstorm: [[0.2, 0.25, 0.35], [0.02, 0.03, 0.06], [0.6, 0.75, 1]] }[mood] || [[0.42, 0.27, 0.17], [0.04, 0.07, 0.2], [1, 0.8, 0.55]];
    U.uHor.value.setRGB(...pal[0]); U.uZen.value.setRGB(...pal[1]); U.uSunCol.value.setRGB(...pal[2]);
    g.sun.color.setRGB(...pal[2]); g.sun.intensity = 2.0; g.scene.environmentIntensity = 0.8; g.hemi.color.setRGB(...pal[0]).lerp(C(1, 1, 1), 0.3); g.hemi.intensity = 0.8; g.scene.fog.color.setRGB(...pal[0]).multiplyScalar(0.8); g.scene.fog.density = 0.006;
    Object.assign(G, { exposure: 1.05, sat: 1.05, bloom: 0.7, rays: 0.15 }); lamps = 1;
  }
  U.uHaze.value.w = S.mode === 1 || S.indoor ? 0 : S.haze ?? 0.85;
  W.lampK = lamps; W.baseI = g.sun.intensity;
  lightScene(g, W, M, mood);
  relight(g, W, mood); gradeFor(g, W, mood);
  for (const w of W.water || []) { w.uniforms.uSky.value.copy(g.scene.fog.color); w.uniforms.uSunC.value.copy(g.sun.color).multiplyScalar(g.sun.intensity * 0.5); w.uniforms.uSunD.value.copy(g.lightDir); w.uniforms.uFogD.value = g.scene.fog.density; }
  for (const f of W.fogs || []) f.color.copy(g.scene.fog.color).multiplyScalar(f.k ?? 1.1);
  // windows and lamps shine out at night and rest by day
  if (lib.mats.crystal) { lib.mats.crystal.color.set(S.mode === 1 ? '#4a5070' : '#8a8a9a'); lib.mats.crystal.userData.u.uGlow.value = S.mode === 1 ? 0.35 : 0.22; }
  if (lib.mats.glow) lib.mats.glow.color.setScalar(S.indoor || S.mode ? 3.5 : 0.4 + 3.1 * clamp((lamps - 0.25) / 0.75, 0, 1));
  W.onMood?.(g, mood);
}

/** Bounce, rim, weathering and haze for the place and mood. */
function lightScene(g, W, M, mood) {
  const S = W.style, G = g.grade, D = W.dress, sun = g.sun.color.clone().multiplyScalar(g.sun.intensity), alb = W.albedo || C(0.2, 0.16, 0.12);
  LIGHT.uSunW.value.copy(g.lightDir); LIGHT.uShut.value = S.shut || 0;
  // sunlight returned by the ground, and a cooler fill from the sky opposite the sun
  const lit = Math.max(0.25, g.lightDir.y);
  LIGHT.uBounce.value.copy(alb).multiply(sun).multiplyScalar(lit * (S.indoor ? 1.6 : 1.3));
  const sky = g.hemi.color.clone();
  LIGHT.uFill.value.copy(S.indoor ? sky.clone().lerp(alb.clone().multiplyScalar(3), 0.4) : sky).multiplyScalar(S.indoor ? 0.25 : 0.18 * g.scene.environmentIntensity);
  LIGHT.uFillW.value.set(-g.lightDir.x, 0.25, -g.lightDir.z).normalize();
  g.hemi.groundColor.copy(alb).multiplyScalar(0.8);
  const rimC = g.sun.color.clone().lerp(sky, 0.45); LIGHT.uRimC.value.copy(rimC).multiplyScalar(S.indoor ? 0.55 : clamp(0.35 + g.sun.intensity * 0.15, 0.4, 0.8));
  if (D) {
    const [gr, du, gw, ag] = D.age, wet = S.indoor ? 0 : M.wet || 0;
    LIGHT.uAge.value.set(gr, du * (1 - wet), gw, ag); LIGHT.uGrimeC.value.set(D.grime); LIGHT.uDustC.value.set(D.dust); LIGHT.uGrowC.value.set(D.grow);
  }
  if (W.field) { LIGHT.tField.value = W.field.t; LIGHT.uField.value.set(0, 0, 1 / W.field.size, S.indoor ? 0.9 : 0.25 + 0.6 * Math.min(1, W.lampK)); } else LIGHT.uField.value.set(0, 0, 0, 0);
  if (W.room) LIGHT.uRoom.value.set(W.room.X, W.room.h, W.room.Z, 0.45); else LIGHT.uRoom.value.set(0, 0, 0, 0);
  const dark = { night: 0.3, gloom: 0.4, highstorm: 0.3, everstorm: 0.4, rain: 0.5, overcast: 0.6 }[mood] ?? 1;
  Object.assign(G, { indoor: !!S.indoor && !S.openSky, vol: (M.vol || 0.004) * (S.vol ?? 1), volSun: 1, volShade: 0.6, volBase: 0, volFar: 70, volH: S.volH || 14, volLamp: 0.0006, shaft: 1, gi: S.indoor ? 0.45 : 0.35 });
  if (S.indoor) Object.assign(G, { vol: S.openSky ? 0.003 : 0.006, volSun: S.openSky ? 1.5 : 1.0, volFar: 45, volH: 10, volLamp: 0.0005, shaft: dark });
  if (S.mode) Object.assign(G, { vol: 0.002, volLamp: 0.0003, gi: 0.25 });
  // cloud scatters the light, and lightning should not throw shafts through the air
  if (!S.indoor && !S.mode && (M.storm || M.rays === 0)) Object.assign(G, { volSun: 0.7, volShade: 0.2, volBase: g.sun.intensity });
  if (!S.indoor) { G.shaft = clamp((g.sun.intensity - 0.8) / 2, 0, 1.2); for (const b of W.beams) b.color.copy(g.sun.color); }
  g.shafts = W.beams || [];
  (W.shaftMeshes || []).forEach((m, i) => m.material.uniforms.uC.value.copy(W.beams[i].color).multiplyScalar(W.beams[i].k * G.shaft));
}

// ------------------------------------------------------------------ geometry helpers
function terrain(size, seg, hFn, { tile = 4, splat, color, cx = 0, cz = 0, warp = 1 } = {}) {
  const g = new THREE.PlaneGeometry(2, 2, seg, seg); g.rotateX(-Math.PI / 2);
  const P = g.attributes.position, uv = g.attributes.uv, n = P.count, sp = new Float32Array(n), col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let u = P.getX(i), v = P.getZ(i); if (warp !== 1) { u = Math.sign(u) * Math.abs(u) ** warp; v = Math.sign(v) * Math.abs(v) ** warp; }
    const x = cx + u * size / 2, z = cz + v * size / 2, y = hFn(x, z); P.setXYZ(i, x, y, z); uv.setXY(i, x / tile, z / tile);
    sp[i] = splat ? splat(x, z, y) : 0; c.setRGB(1, 1, 1); if (color) color(c, x, z, y); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('splat', new THREE.BufferAttribute(sp, 1)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
/** Lets a ground surface take silhouette relief: curvature along u and v, per vertex or constant. */
function curved(g, ku, kv, limit) {
  const n = g.attributes.position.count, e = new Float32Array(n * 4).fill(1000), f = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { f[i * 4] = typeof ku === 'function' ? ku(i) : ku; f[i * 4 + 1] = typeof kv === 'function' ? kv(i) : kv; f[i * 4 + 2] = limit; }
  g.setAttribute('aEdge', new THREE.BufferAttribute(e, 4)); g.setAttribute('aForm', new THREE.BufferAttribute(f, 4)); return g;
}
function mesh(g, m, cast = false) { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = cast; return o; }

/** A plateau: irregular top with stratified cliffs. */
function plateau(cx, cz, R, top, depth, seed, { seg = 48, rings = 10, sx = 1, sz = 1, rough = 0.18, tile = 10 } = {}) {
  const pos = [], uv = [], col = [], idx = [], rad = a => R * (1 + rough * (fbm(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5 + seed * 0.7, 3) - 0.5) * 2.4 + rough * 0.5 * (vn(Math.cos(a) * 6 + seed, Math.sin(a) * 6) - 0.5));
  // skirt
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, t = j / rings, y = top - t ** 1.3 * depth;
    const ca = Math.cos(a), sa = Math.sin(a), flute = fbm(ca * 5 + seed, sa * 5 + y * 0.03, 3), band = Math.floor((y + 200) / 7) % 3;
    const jag = vn(ca * 14 + seed, sa * 14 + y * 0.4) - 0.5;
    const ledge = 1 + (band === 0 ? 0.03 : 0) + (flute - 0.5) * 0.22 * Math.min(1, j / 2) + jag * 0.05 * Math.min(1, j) + t * t * 0.25;
    const r = rad(a) * (j === 0 ? 0.985 : ledge);
    pos.push(cx + ca * r * sx, y - (j === 0 ? 0.15 : 0), cz + sa * r * sz); uv.push((a * R) / tile, -y / tile);
    const k = (1 - t * 0.8) * (0.6 + 0.8 * flute) * (band === 1 ? 0.85 : 1); col.push(k, k * 0.97, k * 0.94);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const skirt = new THREE.BufferGeometry(); skirt.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); skirt.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); skirt.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); skirt.setIndex(idx); skirt.computeVertexNormals(); curved(skirt, 1 / R, 0, 1);
  const p2 = [cx, top, cz], u2 = [cx / 4, cz / 4], c2 = [1, 1, 1], s2 = [0.3], i2 = [], K = 6;
  for (let k = 1; k <= K; k++) for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, r = rad(a) * (k / K) * (k === K ? 0.985 : 1), x = cx + Math.cos(a) * r * sx, z = cz + Math.sin(a) * r * sz;
    p2.push(x, top - (k === K ? 0.15 : 0) + (k < K ? (vn(x * 0.2, z * 0.2) - 0.5) * 0.12 : 0), z); u2.push(x / 5, z / 5); const s = fbm(x * 0.06 + seed, z * 0.06); s2.push(ss(0.4, 0.65, s) + (k === K ? 0.3 : 0)); const d = k === K ? 0.8 : 1; c2.push(d, d, d);
  }
  for (let i = 0; i < seg; i++) { const n = (i + 1) % seg; i2.push(0, 1 + n, 1 + i); for (let k = 1; k < K; k++) { const a = 1 + (k - 1) * seg + i, b = 1 + (k - 1) * seg + n; i2.push(a, b, a + seg, b, b + seg, a + seg); } }
  const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); cap.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); cap.setAttribute('color', new THREE.Float32BufferAttribute(c2, 3)); cap.setAttribute('splat', new THREE.Float32BufferAttribute(s2, 1)); cap.setIndex(i2); cap.computeVertexNormals();
  return { skirt, cap, rad };
}
/** One plate of the Shattered Plains: a weathered outline with stratified cliffs falling into the dark. */
function plate(P, top, depth, { step = 4, rings = 8, K = 3, tile = 14, wobble = 1.6, round = 7, flat = false, tint = 1 } = {}) {
  const O = weather(P.poly, step, round), n = O.length, N = [], S = [0];
  for (let i = 0; i < n; i++) { const a = O[(i + n - 1) % n], b = O[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); }
  // Both sides of a chasm follow the same wandering line, so the break reads as one fracture.
  const E = O.map(([x, z], i) => {
    const w = (fbm(x * 0.035 + 40, z * 0.035, 3) - 0.5) * 2 * wobble * 2.2, v = (fbm(x * 0.035, z * 0.035 + 70, 3) - 0.5) * 2 * wobble * 2.2;
    const chip = (vn(x * 0.3, z * 0.3) - 0.5) * wobble * 0.8;
    return [x + w + N[i][0] * chip, z + v + N[i][1] * chip];
  });
  for (let i = 0; i < n; i++) { const a = E[i], b = E[(i + 1) % n]; S.push(S[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const us = Math.max(1, Math.round(S[n] / tile)) / S[n];
  const pos = [], uv = [], col = [], idx = [], W = n + 1;
  const flute = E.map(([x, z]) => fbm(x * 0.12 + 3, z * 0.12, 3));
  for (let j = 0; j <= rings; j++) {
    const t = (j / rings) ** 1.5, y = top - t * depth - (j === 0 ? 0.35 : 0);
    // strata run level through every plate
    const band = Math.floor((y - top + 400) / 5.5), ledge = (perm[band & 255] / 255 - 0.5) * 1.3;
    for (let i = 0; i <= n; i++) {
      const k = i % n, [x, z] = E[k], f = flute[k];
      const o = j === 0 ? 0.25 : 0.3 + (f - 0.5) * 5 * Math.min(1, t * 12) + ledge * Math.min(1, t * 10) + (vn(x * 0.5, y * 0.5 + z * 0.3) - 0.5) * 0.7 + t * t * 3;
      pos.push(x + N[k][0] * o, y, z + N[k][1] * o); uv.push(S[i] * us, -y / tile);
      const c = (0.65 + 0.7 * f) * tint; col.push(c, c, c);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) { const a = j * W + i, b = a + W; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const skirt = new THREE.BufferGeometry(); skirt.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); skirt.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); skirt.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); skirt.setIndex(idx); skirt.computeVertexNormals();
  const sn = skirt.attributes.normal; for (let j = 0; j <= rings; j++) { const a = j * W, b = a + n; sn.setXYZ(b, sn.getX(a), sn.getY(a), sn.getZ(a)); }
  curved(skirt, 1 / 30, 0, 1);

  const p2 = [P.x, top, P.z], u2 = [P.x / 5, P.z / 5], c2 = [tint, tint, tint], s2 = [0.3], i2 = [];
  for (let k = 1; k <= K; k++) for (let i = 0; i < n; i++) {
    const [ex, ez] = E[i], dx = ex - P.x, dz = ez - P.z, l = Math.hypot(dx, dz) || 1, f = k === K ? 1 : k === K - 1 && K > 1 ? 1 - 1.2 / l : (k / Math.max(1, K - 1)) * (1 - 1.2 / l);
    const x = P.x + dx * f, z = P.z + dz * f;
    p2.push(x, k === K ? top - 0.35 : top + (flat ? 0 : (vn(x * 0.2, z * 0.2) - 0.5) * 0.1), z); u2.push(x / 5, z / 5);
    s2.push(ss(0.4, 0.65, fbm(x * 0.05 + 9, z * 0.05)) + (k >= K - 1 ? 0.25 : 0)); const d = (k === K ? 0.8 : 1) * tint; c2.push(d, d, d);
  }
  for (let i = 0; i < n; i++) { const m = (i + 1) % n; i2.push(0, 1 + m, 1 + i); for (let k = 1; k < K; k++) { const a = 1 + (k - 1) * n + i, b = 1 + (k - 1) * n + m; i2.push(a, b, a + n, b, b + n, a + n); } }
  const cap = new THREE.BufferGeometry(); cap.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); cap.setAttribute('uv', new THREE.Float32BufferAttribute(u2, 2)); cap.setAttribute('color', new THREE.Float32BufferAttribute(c2, 3)); cap.setAttribute('splat', new THREE.Float32BufferAttribute(s2, 1)); cap.setIndex(i2); cap.computeVertexNormals();
  return { skirt, cap, outline: E };
}
function merge(gs) {
  const out = new THREE.BufferGeometry(); let n = 0; const idx = [];
  for (const k of Object.keys(gs[0].attributes)) { const sz = gs[0].attributes[k].itemSize, arr = new Float32Array(gs.reduce((s, g) => s + g.attributes[k].array.length, 0)); let o = 0; for (const g of gs) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(arr, sz)); }
  for (const g of gs) { for (const i of g.index.array) idx.push(i + n); n += g.attributes.position.count; g.dispose(); }
  out.setIndex(idx); return out;
}

function water(W, y, { deep = [0.02, 0.07, 0.09], size = 3000, amp = 1, beads = false, x = 0, z = 0, sx = 1 } = {}) {
  const m = new THREE.ShaderMaterial({ uniforms: { tN: { value: lib.waterN }, uTime: lib.time, uSky: { value: C(0.5, 0.6, 0.7) }, uSunC: { value: C(1, 1, 1) }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uDeep: { value: C(...deep) }, uFogD: { value: 0.002 }, uAmp: { value: amp } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform sampler2D tN; uniform float uTime, uFogD, uAmp; uniform vec3 uSky, uSunC, uSunD, uDeep; varying vec3 vW;
    void main(){ vec3 V = cameraPosition - vW; float d = length(V); V /= d;
      ${beads ? `vec2 g = vW.xz*6.0; g.x += mod(floor(g.y),2.0)*0.5; vec2 c = fract(g)-0.5; float r = length(c); float fade = 1.0-smoothstep(8.0,40.0,d);
        vec3 n = normalize(vec3(c.x*1.6*fade, 1.0, c.y*1.6*fade) + (texture2D(tN, vW.xz*0.02+uTime*0.01).xzy-0.5)*0.5);
        float h = fract(sin(dot(floor(g), vec2(12.9898,78.233)))*43758.5453);` :
      `mat2 t1 = mat2(0.8, 0.6, -0.6, 0.8), t2 = mat2(0.28, -0.96, 0.96, 0.28);
        vec3 a = texture2D(tN, vW.xz*0.045+uTime*vec2(0.012,0.008)).xzy-0.5, b = texture2D(tN, t1*vW.xz*0.11-uTime*vec2(0.01,0.017)).xzy-0.5, e = texture2D(tN, t2*vW.xz*0.008+uTime*0.004).xzy-0.5;
        float near = 1.0 - smoothstep(20.0, 160.0, d);
        vec3 n = normalize(vec3(0.0,1.0,0.0) + (a*(0.2+0.4*near)+b*0.45*near+e*0.55)*vec3(1.0,0.0,1.0)*uAmp*(1.0-smoothstep(100.0,900.0,d)*0.6));`}
      float f = 0.03 + 0.9*pow(1.0-max(dot(n,V),0.0), 5.0); vec3 R = reflect(-V, n);
      ${beads ? 'vec3 col = mix(uDeep*(0.4+uSky*1.5), uSky*1.15, f)' : 'f = 0.04 + 0.75*pow(1.0-max(dot(n,V),0.0), 4.0); vec3 col = mix(uDeep*(0.5+uSky*2.0), mix(uSky*1.1, uSky*vec3(0.6,0.7,0.9), clamp(R.y*2.0,0.0,1.0)), f)'} + uSunC*pow(max(dot(R,uSunD),0.0), 300.0)*6.0 + uSunC*pow(max(dot(R,uSunD),0.0), 20.0)*0.08;
      ${beads ? 'col += vec3(0.5,0.6,1.0)*step(0.985,h)*fade*(0.5+0.5*sin(uTime*2.0+h*90.0))*smoothstep(0.5,0.1,r); col *= mix(1.0, smoothstep(0.55,0.3,r)*0.8+0.2, fade);' : ''}
      col = mix(col, uSky, 1.0-exp(-pow(d*uFogD, 2.0)));
      gl_FragColor = vec4(col,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const g = new THREE.PlaneGeometry(size * sx, size); g.rotateX(-Math.PI / 2); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); W.add(o); (W.water ||= []).push(m); return o;
}
function mist(W, y, size, opacity = 0.6, scale = 0.004, k = 1.1) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tN: { value: lib.noise }, uTime: lib.time, uCol: { value: C(1, 1, 1) }, uOp: { value: opacity }, uS: { value: scale } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform sampler2D tN; uniform float uTime,uOp,uS; uniform vec3 uCol; varying vec3 vW; void main(){ float n = texture2D(tN, vW.xz*uS+uTime*0.004).r*0.6+texture2D(tN, vW.xz*uS*3.1-uTime*0.006).g*0.4;
      gl_FragColor = vec4(uCol*(0.8+0.5*n), uOp*smoothstep(0.25,0.7,n));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  m.color = m.uniforms.uCol.value; m.k = k; const g = new THREE.PlaneGeometry(size, size); g.rotateX(-Math.PI / 2); const o = new THREE.Mesh(g, m); o.position.y = y; o.renderOrder = 2; W.add(o); (W.fogs ||= []).push(m); return o;
}

// ------------------------------------------------------------------ builders
const lamp = (W, x, y, z, color = '#ffb070', I = 30, d = 18, always = false) => W.lamps.push({ x, y, z, color: new THREE.Color(color), I, d, always, fl: Math.random() * 9 });
const GLOW = { lamp: [2.7, '#a8d0ff', 22], brazier: [1.6, '#ff8030', 30, 'fire'], fire: [0.8, '#ff7020', 26, 'fire'], hearth: [0.9, '#ff8030', 30, 'fire'], cauldron: [0.5, '#ff7020', 14, 'fire'], crystals: [1, '#80a0ff', 8] };

function dress(W, B, L, R, o = {}) {
  const put = (name, x, z, ry, s = 1, y = 0) => {
    const gl = GLOW[name]; B.add(name, x, y, z, ry, s, o.tint);
    if (gl) { lamp(W, x, y + gl[0] * s + 0.3, z, gl[1], gl[2], 16, !!gl[3]); if (gl[3]) W.fires.push({ x, y: y + (name === 'brazier' ? 1.2 : name === 'hearth' ? 0.4 : 0.15), z, s: name === 'hearth' ? 1.3 : 1 }); }
  };
  W.put = put;
  for (const s of L.solids) if (s.model !== 'none') {
    const n = o.swap?.[s.model] || s.model; let { x, z } = s; if (n === 'none') continue;
    // furniture stands with its back to the wall
    if (W.flush && W.room && lib.P.models[n]) { const back = -lib.P.models[n][6] + 0.08; if (Math.abs(s.ry) < 0.1) z = -W.room.Z + back; else x = Math.sign(x) * (W.room.X - back); }
    put(n, x, z, s.ry, 1, W.h(x, z));
  }
  const groups = {}; const n = Math.floor(L.decor.length * Math.min(1, W.q.decor));
  for (let d of L.decor.slice(0, n)) {
    if (o.swap?.[d.model]) { if (o.swap[d.model] === 'none') continue; d = { ...d, model: o.swap[d.model] }; }
    const big = ['banner', 'lamp', 'fire', 'weapon', 'statue', 'barrels', 'crates', 'fence'].includes(d.model);
    if (big && Math.hypot(d.x / L.hx, d.z / L.hz) < 0.75 && L.def.out) continue; // keep the fighting floor readable
    if (GLOW[d.model] || !L.def.out) put(d.model, d.x, d.z, d.ry, 1, W.h(d.x, d.z)); else (groups[d.model] ||= []).push({ ...d, y: W.h(d.x, d.z) - 0.03, s: big ? 1 : d.s });
  }
  for (const k in groups) { W.add(instanced(k, groups[k], k !== 'grass')); feetOf(W, k, groups[k]); }
}
function feetOf(W, name, list) {
  const M = lib.P.models[name]; if (!M || /grass|vine|bush|frillbloom/.test(name)) return;
  const r = Math.min(M[7], M[9]) * (/tree/.test(name) ? 0.08 : 0.4);
  for (const o of list) if (Math.abs(o.x) < 70 && Math.abs(o.z) < 70) W.feet.push({ x: o.x, z: o.z, hx: r * o.s, hz: r * o.s, round: true, k: 0.5 });
}
function scatter(W, R, name, n, rmin, rmax, smin, smax, o = {}) {
  const list = []; n = Math.floor(n * W.q.decor);
  for (let i = 0; i < n; i++) { const a = R() * 6.283, d = rmin + (rmax - rmin) * Math.sqrt(R()); const x = (o.cx || 0) + Math.cos(a) * d * (o.sx || 1), z = (o.cz || 0) + Math.sin(a) * d * (o.sz || 1); if (o.skip?.(x, z)) continue; list.push({ x, z, y: (o.y ?? W.h(x, z)) - (o.sink || 0.05), ry: R() * 6.28, s: R.range(smin, smax) }); }
  W.add(instanced(name, list, o.shadow ?? smax > 1.5)); feetOf(W, name, list); return list;
}
function mountains(W, mat, { r0 = 250, h = 160, seed = 0, color, size = 2400, seg = 128, flat = 0, base = -10 } = {}) {
  const g = terrain(size, W.q.decor < 0.5 ? 64 : seg, (x, z) => { const d = Math.hypot(x, z); return base + ss(r0, r0 * 2.2, d) * h * (0.25 + ridge(x * 0.004 + seed, z * 0.004, 5) * 1.3) * (0.6 + 0.8 * fbm(x * 0.002 + seed, z * 0.002)); }, { tile: 40, warp: 1.6, color: (c, x, z, y) => { c.set(color || '#b0a8a0'); if (y > h * 0.75 + flat) c.lerp(C(1.6, 1.6, 1.7), ss(h * 0.75, h * 1.1, y + vn(x * 0.05, z * 0.05) * 30)); } });
  const m = mesh(g, mat); m.receiveShadow = false; W.add(m); return m;
}
const edgeH = (L, amp, start = 1.05, f = 0.03, seed = 0, span = 1.6) => (x, z) => { const d = L.round ? Math.hypot(x / L.hx, z / L.hz) : Math.max(Math.abs(x) / L.hx, Math.abs(z) / L.hz); return (vn(x * 0.15, z * 0.15) - 0.5) * 0.08 + ss(start, start + span, d) * amp * (0.3 + fbm(x * f + seed, z * f + seed) * 1.4); };

async function outdoor(W, L, R, a, b, o = {}) {
  const [gm, far] = await Promise.all([groundMat(a, b, { rough: o.rough ?? 1.15, tile: o.tile || 5, ...(o.splatC ? { splatC: o.splatC } : {}) }), groundMat(o.far || 'cliff', null, { far: true })]); W.groundTex = a;
  W.h = o.h || edgeH(L, o.amp ?? 14, o.start || 1.08, 0.025, L.seed * 7, o.span || 1.6);
  const tint = new THREE.Color(o.tint || '#ffffff');
  W.add(mesh(terrain(o.size || 700, W.q.decor < 0.5 ? 96 : 180, W.h, { tile: o.tile || 5, warp: 1.8, splat: o.splat || ((x, z) => ss(0.42, 0.62, fbm(x * 0.05 + 3, z * 0.05))), color: (c, x, z, y) => { c.copy(tint).multiplyScalar(0.85 + 0.3 * vn(x * 0.1, z * 0.1)); o.color?.(c, x, z, y); } }), gm));
  if (o.mount !== false) mountains(W, far, { seed: L.seed * 3 + 1, ...(o.mount || {}) });
  return gm;
}

async function shattered(W, L, R, { top = 0, main = true, reach = 700 } = {}) {
  const [gm, cm, fm] = await Promise.all([groundMat('ground', 'cracked', { color: '#e8e0d8', rough: 1.3, splatC: [0.62, 0.6, 0.6] }),
    groundMat('cliff', null, { color: '#d0d0d8', tile: 14, form: true, depth: 0.5, ground: false, age: 0.3, chasm: [top, 12, 60] }),
    groundMat('ground', 'cracked', { color: '#e0d8d0', rough: 1.3, far: true, patches: true, splatC: [0.62, 0.6, 0.6] })]);
  const low = W.q.decor < 0.5, mid = W.q.detail < 2;
  const F = fracture(L.seed + (main ? 0 : 50), main ? { home: L.hx + 3, size: 78, reach: low ? 450 : reach, gap: 10 } : { size: 95, reach: low ? 600 : 1000, gap: 14, grow: 1 });
  const caps = [], farCaps = [], skirts = [], heights = [];
  for (const P of F.plates) {
    const near = P.d < (main ? 160 : 260), y = P.home ? 0 : top + R.range(-1.2, 1.2) + (P.d > 300 ? R.range(-2, 4) : 0); heights.push(y);
    const q = low ? 2.5 : mid ? 1.6 : 1, tint = P.home ? 1 : R.range(0.88, 1.06);
    const g = P.home ? plate(P, 0, 75, { step: 2.2 * q, rings: low ? 6 : 14, K: 10, wobble: 1.0, round: 10, flat: true })
      : plate(P, y, 75, { step: (near ? 3.5 : 9 + P.d / 60) * q, rings: near ? (low ? 5 : 10) : 4, K: near ? 4 : 2, tint, round: near ? 9 : 14, wobble: 3.2 });
    (P.home ? caps : farCaps).push(g.cap); skirts.push(g.skirt);
    if (P.home) W.edge = edgeOf(0, 0, g.outline);
  }
  if (caps.length) W.add(mesh(merge(caps), gm));
  W.add(mesh(merge(farCaps), fm)); W.add(mesh(merge(skirts), cm));
  // a breath of mist deep in the chasms, and darkness below it
  mist(W, top - 40, 2400, 0.3, 0.006, 0.3); mist(W, top - 58, 2400, 0.6, 0.004, 0.18);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(1600, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c0a09 })); fl.position.y = top - 70; W.add(fl);
  // Beyond the last plates the land runs on and rises gently to the horizon.
  const rimR = (low ? (main ? 450 : 600) : main ? reach : 1000) - (main ? 90 : 140), far = new THREE.RingGeometry(rimR, 2300, 96, 8).rotateX(-Math.PI / 2);
  const P = far.attributes.position, col = [], sp = [];
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), d = Math.hypot(x, z), k = ss(rimR + 150, 1900, d);
    P.setY(i, top - 4 + k * (6 + 45 * fbm(x * 0.0025 + 7, z * 0.0025, 3)));
    far.attributes.uv.setXY(i, x / 5, z / 5); const c = 0.8 + 0.3 * vn(x * 0.01, z * 0.01); col.push(c, c, c); sp.push(0.3);
  }
  far.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); far.setAttribute('splat', new THREE.Float32BufferAttribute(sp, 1)); far.computeVertexNormals();
  const fmsh = mesh(far, fm); fmsh.receiveShadow = false; W.add(fmsh);
  F.plates.forEach((p, i) => { p.y = heights[i]; });
  return F;
}

/** Hanging growth on the two walls of a chasm. `wall(side, y, z)` gives the x of the rock. */
function creepers(R, n, wall) {
  const pos = [], nor = [], uv = [], col = [], idx = [], c = new THREE.Color();
  const card = (s, x, y, z, r, k, tilt) => {
    const a = R() * 6.283, ca = Math.cos(a) * r, sa = Math.sin(a) * r, b = pos.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const dz = u * ca - v * sa, dy = u * sa + v * ca;
      pos.push(x - s * (tilt * dz + 0.3 * tilt * dy), y + dy, z + dz); nor.push(-s * 0.9, 0.3, (dz / r) * 0.35); uv.push(u > 0 ? 0.5 : 0, v > 0 ? 1 : 0); col.push(c.r * k, c.g * k, c.b * k, 1);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, y0 = R.range(5, 22), z0 = R.range(-62, 62), wide = R.range(1.2, 3.5), strands = Math.round(wide * 1.8);
    c.set(R.pick(['#8a9a60', '#789060', '#9a9860', '#708a68']));
    for (let j = 0; j < strands; j++) {
      const o = R.range(-1, 1), len = R.range(2, 8) * (1 - 0.6 * Math.abs(o)), ph = R() * 9; let out = 1e9;
      for (let d = 0; d < len; d += 0.5) {
        const t = d / len, y = y0 - d, z = z0 + o * wide + Math.sin(d * 0.9 + ph) * 0.25;
        // strands hang plumb below an overhang and lie on the rock elsewhere
        out = Math.min(s * wall(s, y, z), out + 0.12);
        card(s, s * (out - 0.4 - R() * 0.25), y, z, (0.7 - 0.4 * t) * R.range(0.7, 1.2), (0.8 + 0.3 * t) * R.range(0.75, 1.1), R.range(-0.6, 0.6));
      }
    }
    for (let j = 0; j < strands * 0.7; j++) { const z = z0 + R.range(-1, 1) * wide, y = y0 + R.range(-0.4, 0.5); card(s, wall(s, y, z) - s * R.range(0.3, 0.7), y, z, R.range(0.6, 1.0), R.range(0.7, 1.0), R.range(-0.8, 0.8)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.normalizeNormals();
  return mesh(g, lib.mats.cards);
}

/** Bridges left lying across a few chasms, and rockbuds and outcrops on the plates around. */
function strew(W, R, B, F, reach, k) {
  let laid = 0;
  for (const c of F.chasms) {
    const home = F.plates[c.a].home;
    if (c.len < 14 || Math.hypot(c.x, c.z) > reach * 0.85 || R() > (home ? 0.55 : 0.2) || (home && laid++ > 3)) continue;
    B.add('bridge', c.x, Math.max(F.plates[c.a].y, F.plates[c.b].y) + 0.1, c.z, Math.atan2(c.nx, c.nz) + R.range(-0.15, 0.15), [1.2 * k, 1.2 * k, (c.gap + 9) / 12]);
  }
  const buds = [], crags = [];
  for (const P of F.plates) {
    if (P.home || P.d > reach) continue;
    for (let i = 0; i < 9 * W.q.decor; i++) { const v = R.pick(P.poly), q = R.range(0.2, 0.85); buds.push({ x: P.x + (v[0] - P.x) * q + R.range(-4, 4), y: P.y - 0.05, z: P.z + (v[1] - P.z) * q + R.range(-4, 4), ry: R() * 6.28, s: R.range(1, 2.2) * k }); }
    if (R() < 0.6) { const v = R.pick(P.poly), q = R.range(0.1, 0.6); crags.push({ x: P.x + (v[0] - P.x) * q, y: P.y - 0.4, z: P.z + (v[1] - P.z) * q, ry: R() * 6.28, s: R.range(1.2, 3) * k }); }
  }
  W.add(instanced('rockbud', buds, false)); W.add(instanced('boulder2', crags, false));
}
const turned = (pts, n = 10) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
/** A round floor inlaid with ten spokes of gold, low enough to walk over. */
function dais(B, stone, col, glow) {
  B.geo(stone, turned([[9.4, -0.3], [9.2, 0.03], [0.01, 0.03]], 40), col);
  B.geo('gold', turned([[8.45, 0.036], [8.33, 0.038]], 48), '#b0a088'); B.geo('gold', turned([[6.18, 0.036], [6.1, 0.038]], 48), '#b0a088');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283, x = Math.cos(a), z = Math.sin(a);
    B.box('gold', 2.15, 0.008, 0.06, x * 7.25, 0.03, z * 7.25, '#b0a088', -a);
    B.geo('glow', turned([[0.2, 0.03], [0.16, 0.05], [0.01, 0.07]], 8).translate(x * 8.8, 0, z * 8.8), glow);
  }
}
/** The Oathgate that travellers defend together: a dais with a plinth at its heart, ringed by the ruins of an old court. */
function oathfield(W, L, R, B) {
  const stone = variant('marble', { matte: 0.4, rough: 2 }), lathe = turned; stone.color.setScalar(0.8);
  dais(B, stone, '#8a847e', '#60b0ff');
  B.geo(stone, lathe([[2.3, 0], [2.3, 0.2], [1.95, 0.24], [1.95, 0.42], [1.5, 0.46], [1.15, 0.6], [0.95, 1.0], [1.2, 1.15], [1.2, 1.32], [0.6, 1.36], [0.01, 1.36]]), '#c8c0b8');
  B.geo('gold', lathe([[1.22, 1.18], [1.24, 1.235], [1.22, 1.29]]));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; B.box('gold', 0.1, 0.6, 0.1, Math.cos(a) * 1.05, 1.32, Math.sin(a) * 1.05, '#ffffff', -a); }
  lamp(W, 0, 4, 0, '#80c0ff', 60, 30, true); W.heart = W.lamps[W.lamps.length - 1]; W.noDecor = true;
  const blue = new THREE.Color('#2c4c9a');
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283 + 0.2, d = Math.min(W.edge(a) - 2.2, 36), x = Math.cos(a) * d, z = Math.sin(a) * d, face = Math.atan2(-x, -z), k = Math.max(0.93, (L.hx + 1) / d);
    if (i % 4 === 0) { B.add('brazier', x * k, 0, z * k, 0, 1.6); W.fires.push({ x: x * k, y: 1.9, z: z * k, s: 1.6 }); lamp(W, x * 0.9, 3, z * 0.9, '#ff8030', 40, 22, true); }
    else if (i % 4 === 1) B.add('banner', x * k, 0, z * k, face, 1.5, blue);
    else if (i % 4 === 2) B.add('ruin', x, -0.1, z, R() * 6, R.range(1.4, 2));
    else B.add('ruinwall', x, -0.3, z, face + R.range(-0.2, 0.2), 1.1);
  }
  W.motes = { color: '#9fd0ff', n: 60, y: [0.5, 8], r: 30 };
}

function room(W, _b, L, { h = 6, wall = 'stone', floor = 'stone', ceil = 'stone', wc = '#ffffff', fc = '#ffffff', open = false, vault = false, trim = wall, tc = '#c0b8a8' }) {
  const B = W.shell = new Batch(); B.shell = true; const X = L.hx + 1.5, Z = L.hz + 1.5; W.box = { x: X - 0.4, z: Z - 0.4, h: h - 0.4 };
  W.room = { X, Z, h, open, vault }; W.groundTex = lib.mats[floor].userData.tex;
  const dull = m => (['stone', 'planks', 'wood', 'ashlar', 'plaster'].includes(m) ? variant(m, { matte: 0.4, rough: 1.25 }) : m);
  // Polished floors keep a soft sheen; timber ceilings are laid in panels with recessed seams.
  B.box(floor === 'marble' ? variant('marble', { matte: 0.4, rough: 1.8 }) : dull(floor), X * 2 + 2, 1, Z * 2 + 2, 0, -1, 0, fc);
  const wm = dull(wall), cm = ceil === 'wood' && W.q.detail > 0 ? variant('wood', { seam: [1.2, 2.4, 0.02, 0], cut: false, matte: 0.3, rough: 1.3 }) : dull(ceil);
  B.box(wm, 1, h, Z * 2 + 2, -X - 0.5, 0, 0, wc); B.box(wm, 1, h, Z * 2 + 2, X + 0.5, 0, 0, wc); B.box(wm, X * 2, h, 1, 0, 0, Z + 0.5, wc);
  if (!open) B.box(wm, X * 2, h, 1, 0, 0, -Z - 0.5, wc);
  if (vault) {
    const g = new THREE.CylinderGeometry(X, X, Z * 2 + 2, 20, 1, true, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2); g.scale(1, 0.45, 1); g.translate(0, h, 0); flip(g); B.geo(cm, g, wc);
    for (const s of [-1, 1]) { const c = new THREE.CircleGeometry(X, 20, 0, Math.PI); c.scale(1, 0.45, 1); if (s > 0) c.rotateY(Math.PI); c.translate(0, h, s * Z); B.geo(wm, c, wc); }
    // ribs across the vault
    for (let z = -Z + 4; z < Z - 2; z += W.q.detail ? 6 : 12) { const r = new THREE.TorusGeometry(X - 0.1, 0.22, 4, 20, Math.PI); r.scale(1, 0.45, 1.6); r.translate(0, h, z); B.geo(trim, r, tc); }
  } else B.box(cm, X * 2 + 2, 1, Z * 2 + 2, 0, h, 0, wc);
  B.shell = false; A.mouldings(B, W.room, trim, tc, { fine: W.q.detail > 1 && h > 8 }); B.shell = true;
  return { X, Z };
}
function flip(g) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); return g; }
function windows(W, B, X, Z, y, n, color = '#ffe2b0', w = 1.6, h = 3.5, o = {}) {
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    let z = (i / Math.max(n - 1, 1) - 0.5) * Z * 1.5;
    if (o.dodge) { const free = q => Math.abs(q) < Z - 2 && !o.dodge(s, q); const q = [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6].map(d => z + d).find(free); if (q === undefined) continue; z = q; }
    A.windowBay(B, W.room, s < 0 ? 0 : 1, z, y, w, h, color, o); (W.bays ||= []).push([s, z, w]);
    if (i % 2 === 0 || n <= 2) beamOf(W, [s * (X - 0.3), y + h / 2, z], [s * (X - 0.3) - s * (y + h / 2) * 1.25, 0, z + 1], Math.min(w, h) * 0.6, Math.max(w, h) * 0.75, color, 0.05);
  }
}
function beamOf(W, a, b, r0, r1, color, k = 0.05) { (W.beams ||= []).push({ a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), r0, r1, color: new THREE.Color(color), k }); }
function shaftMesh(s) {
  const d = s.b.clone().sub(s.a), L = d.length(), g = new THREE.CylinderGeometry(s.r0, s.r1, L, 12, 1, true); g.translate(0, -L / 2, 0);
  const c = s.color.clone().multiplyScalar(s.k);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: c.clone() }, uL: { value: L } },
    vertexShader: 'uniform float uL; varying float vY; varying vec3 vN, vV; void main(){ vY = -position.y/uL; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalMatrix*normal; vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; varying float vY; varying vec3 vN, vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC*f*f*(1.0-vY)*smoothstep(0.0,0.1,vY), 1.0); }' });
  const o = new THREE.Mesh(g, m); o.position.copy(s.a); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()); return o;
}
function house(W, B, R, name, x, y, z, ry, s) { B.add(name, x, y, z, ry, s); if (W.q.detail > 0) A.houseDetail(B, name, x, y, z, ry, s, rng(Math.round(x * 31 + z * 17)), W.tint); }
/** Pennants hung on a sagging line. */
function bunting(B, x0, x1, y, z, tint) {
  const pos = [], col = [], n = 28, cs = [new THREE.Color(tint || '#34508a'), new THREE.Color('#c8a860'), new THREE.Color('#8a2a2a')], at = t => [x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * 1.8];
  for (let i = 0; i < n; i++) { const [ax, ay] = at(i / n), [bx, by] = at((i + 0.8) / n), [cx, cy] = at((i + 1) / n), c = cs[i % 3];
    pos.push(ax, ay, z, bx, by, z, (ax + bx) / 2, (ay + by) / 2 - 0.7, z + 0.1); for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
    pos.push(ax, ay + 0.03, z, cx, cy + 0.03, z, cx, cy - 0.03, z, ax, ay + 0.03, z, cx, cy - 0.03, z, ax, ay - 0.03, z); for (let k = 0; k < 6; k++) col.push(0.2, 0.16, 0.12); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); B.geo('cloth', g);
}
const rug = (W, B, x, z, sx, sz, tint) => { B.add('rug', x, 0, z, 0, [sx, 1, sz], tint); (W.rugs ||= []).push([x, z, 2 * sx, 3 * sz]); };

/** Markets that are not in an ordinary city: Celebrant in Shadesmar, and the Breakaway inside Urithiru. */
async function oddMarket(W, L, R, B, kind) {
  const X = L.hx + 6, Z = L.hz + 6;
  if (kind === 'shadesmar') {
    W.style = { mode: 1 }; W.tint = new THREE.Color('#5a4a8a');
    const gm = await groundMat('obsidian', 'flag', { rough: 1.5, matte: 0.35, splatC: [0.36, 0.35, 0.4] });
    W.add(mesh(terrain(400, 20, () => 0, { tile: 5, splat: (x, z) => ss(0.4, 0.6, fbm(x * 0.06, z * 0.06)) }), gm));
    const dark = Object.assign(new THREE.Color('#6a6a90'), { all: true });
    for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283, x = Math.cos(a) * (X + 8), z = Math.sin(a) * (Z + 8); B.add(R.pick(['house2', 'house3', 'house4', 'tower']), x, 0, z, Math.atan2(-x, -z), R.range(0.9, 1.3), dark); if (i % 3 === 0) lamp(W, x * 0.8, 4, z * 0.8, R.pick(['#ffb070', '#80c0ff', '#c080ff']), 40, 22, true); }
    scatter(W, R, 'glasstree', 14, 30, 40, 1, 1.6); scatter(W, R, 'crystals', 20, 29, 36, 0.8, 1.6);
    for (let i = 0; i < 12; i++) { const a = R() * 6.283, d = R.range(80, 180); B.add(i % 2 ? 'obelisk' : 'tower', Math.cos(a) * d, 0, Math.sin(a) * d, 0, R.range(2, 5), dark); }
    W.motes = { color: '#ffd9a0', n: 160, y: [3, 14], r: 60, flame: true };
  } else {
    W.style = { indoor: true, light: { I: 1.1, env: 0.7, hemi: 0.6, sun: '#ffd8a8', sky: '#c0a890', fog: '#1c1612', fogD: 0.008, exp: 1.25 } }; W.tint = new THREE.Color('#8a5a2a');
    const [gm, cm] = await Promise.all([groundMat('flag', 'paving', { tile: 4 }), groundMat('bands', null, { side: THREE.BackSide, tile: 20, far: true })]);
    W.add(mesh(terrain(200, 10, () => 0, { tile: 4, splat: (x, z) => ss(0.45, 0.6, fbm(x * 0.08, z * 0.08)) }), gm));
    const g = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), uv = g.attributes.uv, col = []; g.scale(85, 55, 85);
    for (let i = 0; i < uv.count; i++) { uv.setXY(i, uv.getX(i) * 24, uv.getY(i) * 5); col.push(0.8, 0.78, 0.76); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); W.add(mesh(g, cm));
    // galleries climbing the cavern wall
    for (let t = 0; t < 3; t++) { const r = 78 - t * 9, y = 10 + t * 11; const ring = new THREE.CylinderGeometry(r, r, 1.2, 48, 1, true).translate(0, y, 0); flip(ring); B.geo('bands', ring, '#b0a090'); for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283 + t; B.box('glow', 2, 3, 0.3, Math.cos(a) * (r + 1), y + 2, Math.sin(a) * (r + 1), i % 3 ? '#6a4a28' : '#2a4a60', -a + Math.PI / 2); } }
    const cols = ['#8a3a2a', '#2c4c7a', '#8a6a2a', '#3a6a4a', '#6a3a5a'];
    for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, x = Math.cos(a) * (X + 6 + (i % 2) * 6), z = Math.sin(a) * (Z + 6 + (i % 2) * 6); B.add(i % 3 ? 'tent' : 'pavilion', x, 0, z, Math.atan2(-x, -z), R.range(1, 1.3), new THREE.Color(cols[i % 5])); if (i % 4 === 0) { lamp(W, x * 0.82, 3.5, z * 0.82, '#ffb070', 40, 24, true); B.add('lamp', x * 0.85, 0, z * 0.85, 0, 1.1); } }
    for (let i = 0; i < 4; i++) { const x = (i % 2 ? 1 : -1) * 10, z = (i < 2 ? 1 : -1) * 10; lamp(W, x, 6, z, '#ffc890', 40, 30, true); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.4; B.add('column', Math.cos(a) * 62, 0, Math.sin(a) * 62, 0, [2.5, 5, 2.5]); }
  }
  if (W.q.detail > 0) for (let i = 0; i < 4; i++) bunting(B, -L.hx - 2, L.hx + 2, 8 + (i % 2), -L.hz * 0.6 + i * (L.hz * 1.2) / 3, W.tint);
  W.box = { x: L.hx + 4, z: L.hz + 4, h: 30 };
}

/** A sea of cloud seen from above. */
function cloudSea(W, y) {
  const m = new THREE.ShaderMaterial({ uniforms: { tN: { value: lib.noise }, uTime: lib.time, uSky: { value: C(0.5, 0.6, 0.7) }, uSunC: { value: C(1, 1, 1) }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uFogD: { value: 0.002 } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform sampler2D tN; uniform float uTime, uFogD; uniform vec3 uSky, uSunC, uSunD; varying vec3 vW;
    float hgt(vec2 p){ vec2 o = vec2(uTime*0.003, uTime*0.001); return texture2D(tN, p*0.0011 + o).r*0.6 + texture2D(tN, p*0.0031 - o).g*0.3 + texture2D(tN, p*0.008 + o*2.0).b*0.1; }
    void main(){ vec3 V = vW - cameraPosition; float d = length(V); V /= d; vec2 q = vW.xz;
      float h = hgt(q), e = 14.0; vec2 s = normalize(uSunD.xz + 1e-4);
      float sh = clamp(0.55 + (h - hgt(q + s*e))*7.0 + (h - hgt(q + s*e*3.0))*3.5, 0.0, 1.0);
      float top = smoothstep(0.3, 0.7, h);
      vec3 col = uSky*(0.3 + 0.45*top) + uSunC*sh*(0.15 + 0.85*top)*0.7;
      col = mix(col, uSky, 1.0 - exp(-pow(d*uFogD*1.6, 2.0)));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400).rotateX(-Math.PI / 2), m); o.position.y = y; W.add(o); (W.water ||= []).push(m);
}

/** The country far below someone in flight. */
async function below(W, L, R, B, kind, y) {
  const seg = W.q.decor < 0.5 ? 72 : 150;
  if (kind === 'atrium') {
    // the great shaft at the heart of Urithiru, ringed with galleries
    W.style = { indoor: true, light: { I: 1.2, env: 0.7, hemi: 0.6, sun: '#ffe0b8', sky: '#b0a8a0', fog: '#1a1614', fogD: 0.004, exp: 1.25, dir: [0.3, 0.9, 0.2] } };
    const cm = await groundMat('bands', null, { side: THREE.BackSide, tile: 20, far: true }), rad = 110;
    const g = new THREE.CylinderGeometry(rad, rad, 400, 64, 1, true).translate(0, 40, 0), uv = g.attributes.uv, col = [];
    for (let i = 0; i < uv.count; i++) { uv.setXY(i, uv.getX(i) * 34, uv.getY(i) * 20); col.push(0.8, 0.78, 0.76); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); W.add(mesh(g, cm));
    const n = W.q.detail ? 48 : 24;
    for (let f = -6; f < 12; f++) {
      const fy = f * 14, ring = new THREE.RingGeometry(rad - 8, rad, n, 1).rotateX(-Math.PI / 2).translate(0, fy, 0); B.geo('marble', ring, '#a89888');
      const under = new THREE.RingGeometry(rad - 8, rad, n, 1).rotateX(Math.PI / 2).translate(0, fy - 1, 0); B.geo('bands', under, '#807068');
      B.geo('bands', flip(new THREE.CylinderGeometry(rad - 8, rad - 8, 2.2, n, 1, true).translate(0, fy + 0.1, 0)), '#b0a090');
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; if (R() < 0.3) continue; B.box('glow', 3, 4, 0.4, Math.cos(a) * (rad - 0.5), fy + 3, Math.sin(a) * (rad - 0.5), R() < 0.7 ? '#6a4a28' : '#2a4a60', -a + Math.PI / 2); }
    }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; B.add('column', Math.cos(a) * (rad - 6), -90, Math.sin(a) * (rad - 6), 0, [2.5, 32, 2.5]); }
    B.geo('marble', new THREE.CircleGeometry(rad, 32).rotateX(-Math.PI / 2).translate(0, -90, 0), '#807060');
    B.geo('glow', new THREE.CircleGeometry(rad, 32).rotateX(Math.PI / 2).translate(0, 200, 0), '#4a5a70');
    for (let i = 0; i < 3; i++) beamOf(W, [(i - 1) * 30, 190, -20], [(i - 1) * 40, -90, 20], 6, 14, '#c8dcff', 0.002);
    W.motes = { color: '#ffd9a0', n: 60, y: [0, 30], r: 50 };
    return;
  }
  if (kind === 'clouds') { cloudSea(W, y); mist(W, y + 14, 3000, 0.35, 0.002, 1.3); return; }
  if (kind === 'sea') {
    water(W, y, { deep: [0.01, 0.07, 0.1], amp: 0.5, size: 4400 });
    const fm = await groundMat('ground', 'sand', { far: true, tile: 20 });
    const h = (x, z) => y - 20 + ss(-300, -900, z + (fbm(x * 0.004, 3.3) - 0.5) * 400) * (50 + 200 * fbm(x * 0.004 + 5, z * 0.004));
    W.add(mesh(terrain(3600, seg, h, { tile: 20, splat: (x, z, v) => 1 - ss(y + 2, y + 14, v) }), fm));
    for (let i = 0; i < 7; i++) { const a = R() * 6.283, d = R.range(250, 700); B.add(i % 2 ? 'spire' : 'crag', Math.cos(a) * d, y - 6, Math.abs(Math.sin(a)) * d * 0.8 - 100, R() * 6, R.range(2, 4)); }
    for (let i = 0; i < 3; i++) B.add('ship', R.range(-200, 200), y, R.range(-150, 150), R() * 6, 1.2);
    return;
  }
  if (kind === 'urithiru') {
    const fm = await groundMat('ground', null, { far: true });
    const tx = 90, tz = -480;
    const h = (x, z) => { const d = Math.hypot(x, z), t = Math.hypot(x - tx, z - tz); return y - 160 + ss(150, 700, d) * 420 * (0.3 + ridge(x * 0.0022 + 4, z * 0.0022, 5) * 1.2) * ss(120, 320, t) + ss(260, 90, t) * 110; };
    const g = terrain(3600, seg, h, { tile: 40, color: (c, x, z, v) => { c.setRGB(0.7, 0.8, 1.05); c.lerp(C(2.6, 3.2, 4.2), ss(y - 20, y + 160, v + vn(x * 0.02, z * 0.02) * 80)); } });
    const m = mesh(g, fm); m.receiveShadow = false; W.add(m);
    B.add('urithiru', tx, y - 60, tz, -0.15, 1.5, Object.assign(new THREE.Color(0.8, 0.8, 0.82), { all: true }));
    cloudSea(W, y - 110);
    return;
  }
  // rolling country with a river and a town
  const fm = await groundMat('ground', 'grass', { far: true, tile: 16, splatC: [0.75, 0.8, 0.75] });
  const river = z => 120 + Math.sin(z * 0.004) * 90 + Math.sin(z * 0.011) * 20;
  const h = (x, z) => { const r = Math.abs(x - river(z)), d = Math.hypot(x, z); return y - 8 + ss(10, 60, r) * (10 + 30 * fbm(x * 0.006, z * 0.006) * ss(80, 220, Math.hypot(x + 150, z + 100))) + ss(500, 1300, d) * 260 * (0.3 + ridge(x * 0.003, z * 0.003, 4)); };
  W.add(mesh(terrain(3600, seg, h, { tile: 16, warp: 1.5, splat: (x, z) => 0.8 * ss(0.4, 0.65, fbm(x * 0.008 + 2, z * 0.008)) }), fm));
  water(W, y - 4, { deep: [0.03, 0.1, 0.12], size: 3600, amp: 0.4 });
  const town = []; for (let i = 0; i < 70 * Math.max(0.4, W.q.decor); i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 110, x = -150 + Math.cos(a) * d, z = -100 + Math.sin(a) * d; town.push({ x, y: h(x, z) - 1, z, ry: R() * 6, s: R.range(1.2, 2) }); }
  W.add(instanced('house2', town.slice(0, town.length >> 1), false)); W.add(instanced('house3', town.slice(town.length >> 1), false));
  if (W.site.city) B.add('kholinar', -260, y - 10, -520, 0.3, 1.4);
  const trees = []; for (let i = 0; i < 200 * W.q.decor; i++) { const x = R.range(-600, 600), z = R.range(-600, 600); if (fbm(x * 0.006 + 9, z * 0.006) < 0.5 || Math.abs(x - river(z)) < 40 || Math.hypot(x + 150, z + 100) < 130) continue; trees.push({ x, y: h(x, z) - 1, z, ry: R() * 6, s: R.range(1.5, 2.6) }); }
  W.add(instanced('tree', trees, false));
}

/** Tiers of seats around a duelling ground, filled for the bout. */
function arena(W, B, R, r) {
  const seats = W.site.crowd ? [] : null; Fu.stands(B, r, { gaps: [Math.PI / 2, -Math.PI / 2], tint: W.tint, segs: W.q.detail ? 44 : 28, tiers: W.q.detail ? 6 : 4, seats });
  const crowd = seats && onlookers(seats, R, [0.2, 0.45, 0.9][W.q.detail] ?? 0.9, W.tint); if (crowd) W.add(crowd);
}

const BUILD = {
  async plains(W, L, R, B) {
    W.style = { fog: 0.8 }; const F = await shattered(W, L, R);
    strew(W, R, B, F, 260, 1);
    if (L.seed === 99) oathfield(W, L, R, B);
    scatter(W, R, 'rocks', 30, L.hx - 2, L.hx + 2, 0.8, 1.8); scatter(W, R, 'rockbud', 26, 12, L.hx + 2, 0.6, 1.3);
    A.rimStones(B, R, W.edge, Math.round(36 * W.q.decor));
  },
  async chasm(W, L, R, B) {
    W.style = { fog: 1.5, vol: 1.0, volH: 30, shut: 0.5, fogK: 0.55, rays: 0.3, elev: 58, amb: 1.5 };
    const [gm, cm] = await Promise.all([groundMat('mud', 'moss', { tile: 4, splatC: [0.8, 0.85, 0.75] }), groundMat('cliff', 'moss', { color: '#c8c0b8', tile: 9, depth: 0.35, ground: false, grow: 0.6, splatC: [0.75, 0.8, 0.7], chasm: [62, 60, 400] })]);
    // beyond the walkable stretch the chasm bends out of sight
    const cx = z => { const e = Math.max(0, Math.abs(z) - 46); return Math.sign(z) * (e * e * 0.012 + Math.sin(e * 0.08) * 2); };
    W.h = (x, z) => (vn(x * 0.3, z * 0.3) - 0.5) * 0.1 + ss(8.5, 13, Math.abs(x - cx(z))) * 2;
    W.add(mesh(terrain(260, W.q.decor < 0.5 ? 80 : 160, W.h, { tile: 4, warp: 1.5, splat: (x, z) => ss(0.45, 0.65, fbm(x * 0.1, z * 0.1)) * 0.8 + ss(5, 10, Math.abs(x - cx(z))) * 0.5 }), gm));
    const wallAt = (s, y, z) => {
      const az = Math.abs(z), pinch = az > 44 ? -Math.min(6.5, (az - 44) * 0.3) : 0;
      const strata = Math.floor((y + z * 0.04) / 4.5), step = (vn(strata * 3.1 + s, 7.7) - 0.5) * 1.8 * ss(3, 9, y);
      const flute = (fbm(z * 0.16 + s * 5, y * 0.03, 3) - 0.5) * 3.5 * ss(0, 8, y);
      const off = 10.6 + pinch + step + flute + (fbm(z * 0.05 + s * 9, y * 0.08, 4) - 0.5) * 6 * ss(0, 6, y + 2) + Math.sin(y * 0.8 + z * 0.05) * 0.3 + y * 0.05;
      return Math.max(off, az < 44 ? 10 : 2.5);
    };
    const low = W.q.decor < 0.5;
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(240, 64, low ? 100 : 220, low ? 24 : 44), P = g.attributes.position, n = P.count, col = [], sp = [], uv = g.attributes.uv;
      for (let i = 0; i < n; i++) {
        let z = P.getX(i) / 120, t = (P.getY(i) + 32) / 64; z = Math.sign(z) * Math.abs(z) ** 1.25 * 120; const y = t ** 1.4 * 64 - 1;
        const off = wallAt(s, y, z); P.setXYZ(i, cx(z) + s * off, y, z); uv.setXY(i, z / 9, -y / 9);
        const k = (0.5 + 0.5 * ss(0, 30, y)) * (1.15 - clamp((off - 11) * 0.08, 0, 0.4)); col.push(k, k, k); sp.push(ss(14, 0, y) * 0.75 + (fbm(z * 0.2, y * 0.1) - 0.5));
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('splat', new THREE.Float32BufferAttribute(sp, 1)); g.computeVertexNormals();
      if (g.attributes.normal.getX(0) * s > 0) flip(g);
      W.add(mesh(g, cm, true));
    }
    for (let i = 0; i < 3; i++) { const z = -50 + i * 45 + R.range(-8, 8), w = wallAt(-1, 58, z) + wallAt(1, 58, z); B.add('bridge', cx(z) + (wallAt(1, 58, z) - wallAt(-1, 58, z)) / 2, 60, z, Math.PI / 2 + R.range(-0.2, 0.2), [1.5, 1.5, (w + 8) / 12]); }
    // creepers spill from cracks and cling to the rock
    W.add(creepers(R, Math.round(34 * Math.max(0.4, W.q.decor)), (s, y, z) => cx(z) + s * wallAt(s, y, z)));
    for (const [nme, k] of [['frillbloom', 44], ['shalebark', 28], ['rocks', 24]]) { const l = []; for (let i = 0; i < k * W.q.decor; i++) { const z = R.range(-70, 70), x = cx(z) + (R() < 0.5 ? -1 : 1) * R.range(8, 10.5) * (Math.abs(z) > 44 ? 0.7 : 1); l.push({ x, z, y: W.h(x, z) - 0.1, ry: R() * 6, s: R.range(0.8, 1.8) }); } W.add(instanced(nme, l, false)); }
    for (let i = 0; i < 7; i++) { const x = R.range(-5, 5), z = -40 + i * 13, a = R.range(1, 2.2), b = R.range(2, 4.5); W.decals.add('puddle', new THREE.Vector3(x, 0.03, z), new THREE.Vector3(a * 1.5, 0, 0), new THREE.Vector3(0, 0, -b * 1.3), { tint: '#1a1c16', alpha: 0.85, rough: 0.12, h: W.h, seg: 6 }); }
    for (let i = 0; i < 16 * W.q.decor; i++) { const s = i % 2 ? 1 : -1, y = R.range(8, 40), z = R.range(-60, 60); B.add(i % 3 ? 'boulder2' : 'boulder', cx(z) + s * (wallAt(s, y, z) + 0.6), y, z, Math.PI / 2 + R.range(-0.5, 0.5), R.range(0.8, 1.8)); }
    for (let i = 0; i < 5; i++) { const z = -36 + i * 18 + R.range(-4, 4), x = R.range(-4, 4); beamOf(W, [x + 4, 45, z - 14], [x, 0, z], 1.5, 3.5, '#fff0d0', 0.004); }
    W.box = { x: 9.5, z: 60, h: 50 }; W.sunAz = Math.PI / 2 + 0.22;
    for (let i = 0; i < 6; i++) lamp(W, (i % 2 ? 1 : -1) * 8, 2, -35 + i * 14, '#70ffa0', 4, 10);
    W.motes = { color: '#80ffa0', n: 50, y: [0.3, 4], r: 14 };
  },
  async warcamp(W, L, R, B) {
    const kind = W.site.kind || 'camp', camp = kind === 'camp' || kind === 'lumber';
    W.style = {}; W.tint = new THREE.Color(W.site.tint || (kind === 'caravan' ? '#8a6a48' : ['#2c4c9a', '#2f6a3a', '#8a2a2a'][L.seed % 3]));
    await outdoor(W, L, R, kind === 'arena' ? 'sand' : 'dirt', 'ground', { amp: camp ? 10 : 14, start: 1.6, span: 3, tint: kind === 'arena' ? '#e0d0b8' : '#e8e0d8', mount: { h: 90, r0: 300 }, splat: kind === 'arena' ? (x, z) => ss(30, 40, Math.hypot(x, z)) : undefined });
    const ring = (n, r0, r1, fn, jit = 0.2) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R() * jit, d = R.range(r0, r1), x = Math.cos(a) * d, z = Math.sin(a) * d; fn(x, W.h(x, z), z, a, i); } };
    const face = (x, z) => Math.atan2(-x, -z);
    if (camp) {
      // ranks of Soulcast barracks, with the highprince's pavilions and watchtowers among them
      ring(14, 46, 54, (x, y, z, a, i) => { if (i % 5 === 0) B.add('tower', x, y - 0.3, z, face(x, z), 0.7, W.tint); else if (i % 4 === 2) B.add('pavilion', x, y - 0.2, z, face(x, z), 1.2, W.tint); else B.add('barrack', x, y - 0.3, z, face(x, z) + (i % 2 ? 0.25 : -0.25), 1.1, W.tint); }, 0.1);
      ring(Math.round(22 * Math.max(0.5, W.q.decor)), 68, 110, (x, y, z, a, i) => B.add(i % 6 ? 'barrack' : 'tower', x, y - 0.5, z, face(x, z) + R.range(-0.4, 0.4), i % 6 ? 1.2 : 0.8, W.tint));
      for (let i = 0; i < 10; i++) { const a = i * 0.63 + 0.3, d = 40; if (i % 3 === 0) continue; for (let k = -1; k <= 1; k++) { const b = a + k * 0.14, x = Math.cos(b) * d, z = Math.sin(b) * d; B.add('palisade', x, W.h(x, z) - 0.2, z, -b + Math.PI / 2, 1.3); } }
      if (kind === 'lumber') { ring(10, 33, 38, (x, y, z, a) => B.add('lumber', x, y - 0.1, z, -a, R.range(1, 1.5))); ring(4, 35, 37, (x, y, z, a) => B.add('bridge', x, y + 0.6, z, -a + 0.3, 1), 1); }
    } else if (kind === 'arena') {
      arena(W, B, R, 36);
      ring(8, 33, 34, (x, y, z, a, i) => B.add(i % 2 ? 'dummy' : 'weapon', x, y, z, face(x, z), 1.1), 0.3);
    } else if (kind === 'caravan') {
      ring(9, 34, 40, (x, y, z, a, i) => Fu.wagon(B, x, y, z, -a + R.range(-0.3, 0.3), R.pick(['#b8a888', '#a89878', '#988870']), i % 3 === 0));
      ring(W.q.detail ? 4 : 2, 36, 42, (x, y, z) => B.add('chull', x, y - 0.05, z, R() * 6, 1), 1.1);
      ring(6, 42, 50, (x, y, z) => B.add('tent', x, y - 0.1, z, face(x, z), 1, W.tint), 0.8);
      scatter(W, R, 'crag', 8, 70, 160, 1, 2.2, { sink: 2 });
    } else {
      ring(16, 36, 60, (x, y, z, a, i) => B.add(i % 4 ? 'tent' : 'pavilion', x, y - 0.15, z, face(x, z) + R.range(-0.3, 0.3), i % 4 ? 1.2 : 1.1, W.tint));
      ring(Math.round(30 * W.q.decor), 60, 110, (x, y, z, a, i) => B.add(i % 5 ? 'tent' : 'pavilion', x, y - 0.2, z, R() * 6, 1.2, W.tint));
      ring(5, 34, 37, (x, y, z, a) => Fu.wagon(B, x, y, z, -a), 0.9);
    }
    if (kind !== 'arena') {
      if (kind !== 'caravan') for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; B.add('banner', Math.cos(a) * 31.5, 0, Math.sin(a) * 31.5, -a, 1.2, W.tint); }
      if (camp) scatter(W, R, 'tent', 16, 33, 42, 1, 1.2, { shadow: true });
      ring(Math.round(8 * Math.max(0.5, W.q.decor)), 32, 35, (x, y, z) => Fu.supplies(B, R, x, y, z, 3), 0.7);
      ring(4, 33, 36, (x, y, z, a) => { B.add('fire', x, y, z, 0, 1.3); W.fires.push({ x, y: y + 0.2, z, s: 1.3 }); lamp(W, x, y + 1.5, z, '#ff7020', 26, 16, true); B.add('bench', x + 2, y, z, 1.57, 1); }, 1.2);
      scatter(W, R, 'rocks', 30, 30, 60, 1, 2.5);
    }
  },
  async battlefield(W, L, R, B) {
    const kind = W.site.kind || 'field';
    if (kind === 'arena') {
      W.style = {}; W.tint = new THREE.Color(W.site.tint || '#2c4c9a');
      W.dressAs = { ...DRESS.warcamp, floor: ['steps', 'steps', 'gouge', 'stain'], flat: ['pebble'], pile: ['pebble'], age: [0.4, 0.5, 0, 0.6], ground: 'sand' };
      await outdoor(W, L, R, 'sand', 'ground', { amp: 6, start: 1.6, tint: '#e0d0b8', mount: { h: 90, r0: 300 }, splat: (x, z) => ss(32, 40, Math.hypot(x, z)) });
      arena(W, B, R, 37);
      return;
    }
    W.style = { fog: 1.3, vol: 1.4 };
    if (kind === 'plains') { await shattered(W, L, R); W.flat = true; A.rimStones(B, R, W.edge, Math.round(30 * W.q.decor)); }
    else {
      const walled = kind === 'siege' || kind === 'thaylen';
      await outdoor(W, L, R, 'ash', kind === 'thaylen' ? 'ground' : 'cracked', { rough: 1.6, amp: 18, ...(walled ? { start: 2.4, span: 2.5 } : {}), tint: '#d0c0b0', splatC: [0.5, 0.48, 0.46], mount: { h: 200, r0: 220 } });
      if (kind === 'siege' || kind === 'thaylen') {
        // the broken wall of the city under attack
        for (let i = -8; i <= 8; i++) { const x = i * 16, z = -62 + Math.abs(i) * Math.abs(i) * 0.5; if (i === 1 || i === -4) { B.add('ruinwall', x, W.h(x, z) - 0.5, z, 0.2, 2); B.add('boulder2', x + 3, W.h(x, z), z + 6, 1, 2); continue; } B.add(i % 4 === 0 ? 'tower' : 'wall', x, W.h(x, z) - 3, z, -Math.atan(i / 16), i % 4 === 0 ? 1.3 : 2.05); }
        for (let i = 0; i < 24 * Math.max(0.5, W.q.decor); i++) { const x = R.range(-130, 130), z = R.range(-150, -85); B.add(R.pick(['house3', 'house4', 'house2', 'tower']), x, W.h(x, z) - 2, z, R() * 6, R.range(1.4, 2.4)); }
        scatter(W, R, 'ruinwall', 8, 38, 55, 1.2, 1.8);
      } else { scatter(W, R, 'spire', 14, 60, 200, 1, 3, { sink: 3 }); scatter(W, R, 'ruinwall', 10, 38, 70, 1.2, 2); scatter(W, R, 'crag', 10, 60, 160, 1.5, 3, { sink: 2 }); }
      for (let i = 0; i < 9; i++) { const a = R() * 6.283, d = R.range(38, 70), x = Math.cos(a) * d, z = Math.sin(a) * d; W.fires.push({ x, y: W.h(x, z), z, s: 3, smoke: true }); if (i < 4) lamp(W, x, W.h(x, z) + 3, z, '#ff6020', 80, 40, true); }
    }
    const far = kind === 'plains' ? 34 : 50;
    scatter(W, R, 'banner', 10, 31, far, 1.2, 1.5); scatter(W, R, 'bones', 8, 20, Math.min(45, far), 1, 3);
  },
  async village(W, L, R, B) {
    const kind = W.site.kind || 'village', alien = kind === 'listener';
    W.style = {}; await outdoor(W, L, R, alien ? 'ground' : 'dirt', alien ? 'cracked' : 'grass', { amp: 16, start: 1.7, span: 3, mount: { h: 120 }, splatC: alien ? [0.62, 0.6, 0.6] : undefined });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283 + R() * 0.2, d = R.range(34, 54), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (alien) B.add('hut', x, W.h(x, z) - 0.3, z, Math.atan2(-x, -z), R.range(1, 1.6));
      else if (kind === 'ruin') B.add(R.pick(['ruinwall', 'ruin', 'house']), x, W.h(x, z) - 0.4, z, R() * 6, R.range(1, 1.5));
      else house(W, B, R, R.pick(['house', 'house', 'house2']), x, W.h(x, z) - 0.4, z, -Math.PI / 2 + R.range(-0.3, 0.3), R.range(0.9, 1.2));
    }
    if (alien) { scatter(W, R, 'crag', 10, 70, 160, 1.2, 2.5, { sink: 2 }); scatter(W, R, 'rockbud', 60, 26, 70, 0.8, 1.8); scatter(W, R, 'shalebark', 20, 28, 50, 1, 2); return; }
    const rows = []; for (let f = 0; f < 5; f++) { const a = f * 1.3 + 0.4, cx = Math.cos(a) * 70, cz = Math.sin(a) * 70; for (let i = 0; i < 18 * W.q.decor; i++) { const x = cx + (i % 6) * 2.4, z = cz + Math.floor(i / 6) * 2.6; rows.push({ x, z, y: W.h(x, z), s: 1.1, ry: i }); } } W.add(instanced('rockbud', rows, false));
    for (let i = 0; i < 10; i++) { const a = i * 0.63 + 0.2; for (let k = 0; k < 3; k++) { const b = a + k * 0.105, x = Math.cos(b) * 30.5, z = Math.sin(b) * 30.5; B.add('fence', x, W.h(x, z) - 0.05, z, -b + Math.PI / 2, 1); } }
    scatter(W, R, 'tree', 40, 40, 140, 0.9, 1.7); scatter(W, R, 'bush', 50, 28, 80, 0.8, 1.6); scatter(W, R, 'grass', 900 * W.q.grass, 4, 50, 0.7, 1.5);
  },
  async wilds(W, L, R, B) {
    const kind = W.site.kind || 'wilds';
    const K = {
      wilds: { a: 'ground', b: 'grass', amp: 18, trees: 70, bush: 90, grass: 1600, crag: 12 },
      barren: { a: 'ground', b: 'cracked', splatC: [0.62, 0.6, 0.6], amp: 18, trees: 8, bush: 20, grass: 300, crag: 22, spires: 12 },
      snow: { a: 'ground', b: 'sand', splatC: [2.4, 2.8, 3.6], tint: '#c8d0e0', amp: 14, trees: 0, bush: 0, grass: 0, crag: 14, spires: 0, snow: true, mount: { h: 300, r0: 420, color: '#b8c0d0', flat: -150 } },
      forest: { a: 'dirt', b: 'grass', amp: 14, trees: 120, bush: 140, grass: 1400, crag: 4 },
      jungle: { a: 'grass', b: 'moss', splatC: [0.7, 0.9, 0.6], amp: 18, trees: 110, bush: 160, grass: 1800, crag: 6, bloom: 120, fog: 2.2 },
      meadow: { a: 'grass', b: 'dirt', amp: 14, trees: 50, bush: 50, grass: 3200, crag: 0, spires: 0, splat: (x, z) => ss(0.6, 0.75, fbm(x * 0.05 + 3, z * 0.05)) },
    }[kind];
    W.style = { vol: 1.4, fog: K.fog || 1 };
    await outdoor(W, L, R, K.a, K.b, { amp: K.amp, tint: K.tint, splatC: K.splatC, span: 2.6, start: 1.15, splat: K.snow ? (x, z) => 0.6 + ss(0.3, 0.5, fbm(x * 0.06 + 3, z * 0.06)) : K.splat, mount: K.mount || { h: 220, r0: 260 } });
    if (K.snow) { B.add('urithiru', -150, -10, -330, 0.45, 1.1); W.style.fog = 0.6; W.dressAs = { ...DRESS.wilds, floor: ['steps', 'crack'], flat: ['pebble'], pile: ['rubble'], age: [0.3, 0.8, 0, 0.5], dust: '#d8e0f0' }; }
    scatter(W, R, 'tree', K.trees, 36, 170, 1, 2.2); scatter(W, R, 'tree2', K.trees * 0.7, 35, 120, 0.9, 1.8); scatter(W, R, 'bush', K.bush, 30, 90, 0.8, 2); scatter(W, R, 'crag', Math.min(K.crag, 14), 60, 180, 1, 3, { sink: 2 }); scatter(W, R, 'spire2', K.spires ?? 6, 80, 200, 1.5, 3, { sink: 3 });
    scatter(W, R, 'grass', K.grass * W.q.grass, 2, 55, 0.7, 1.6); if (kind !== 'meadow' && !K.snow) scatter(W, R, 'rockbud', 40, 20, 70, 0.8, 2); scatter(W, R, 'boulder', 16, 35, 70, 1, 2.5, { sink: 0.4 });
    if (K.bloom) { scatter(W, R, 'frillbloom', K.bloom, 26, 70, 1, 2.5); scatter(W, R, 'shalebark', 50, 28, 70, 1, 2.5); W.motes = { color: '#a0ffa0', n: 80, y: [0.5, 6], r: 24 }; }
  },
  async city(W, L, R, B, market) {
    const kind = W.site.kind || '';
    if (kind === 'shadesmar' || kind === 'tower') return oddMarket(W, L, R, B, kind);
    W.style = { fog: 1.2 }; W.tint = new THREE.Color(W.site.tint || ['#34508a', '#a06a20', '#6a2a50'][L.seed % 3]);
    const ruin = kind === 'ruin';
    const [gm, far] = await Promise.all([groundMat(ruin ? 'flag' : 'paving', ruin ? 'sand' : 'flag', { tile: 4 }), groundMat('cliff', null, { far: true })]);
    W.add(mesh(terrain(500, 40, (x, z) => ss(90, 200, Math.hypot(x, z)) * 30 * fbm(x * 0.02, z * 0.02), { tile: 4, splat: (x, z) => ruin ? ss(0.4, 0.6, fbm(x * 0.08, z * 0.08)) : (Math.abs(x) < 5 || Math.abs(z) < 4 ? 1 : 0.1) + (vn(x * 0.2, z * 0.2) - 0.5) * 0.5 }), gm));
    if (ruin) {
      for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, d = R.range(1.15, 1.6), x = Math.cos(a) * L.hx * d * 1.2, z = Math.sin(a) * L.hz * d * 1.2; B.add(R.pick(['ruinwall', 'ruin', 'pillar', 'ruinwall', 'archway']), x, -0.2, z, R() * 6, R.range(1.2, 2.4)); }
      scatter(W, R, 'spire', 16, 70, 260, 1.5, 4, { sink: 3 }); scatter(W, R, 'rocks', 40, 24, 60, 1, 3); scatter(W, R, 'crag', 8, 90, 220, 2, 4, { sink: 3 });
      mountains(W, far, { r0: 380, h: 160, seed: 4 }); return;
    }
    const X = L.hx + 6, Z = L.hz + 6, kinds = kind === 'azir' ? ['house3', 'house3', 'house2', 'house4'] : kind === 'kharbranth' ? ['house4', 'house2', 'house4', 'house3'] : market ? ['house', 'house2', 'house3'] : ['house2', 'house3', 'house4', 'house2'];
    for (let z = -Z; z <= Z; z += 9) for (const s of [-1, 1]) { if (Math.abs(z) < 5) continue; house(W, B, R, R.pick(kinds), s * (X + R.range(0, 2)), 0, z, -s * Math.PI / 2, R.range(1, 1.25)); }
    for (let x = -X + 8; x <= X - 8; x += 10) { if (Math.abs(x) > 8) house(W, B, R, R.pick(kinds), x, 0, -Z - 2, 0, 1.2); house(W, B, R, R.pick(kinds), x, 0, Z + 3, Math.PI, 1.2); }
    // kerbs of separate stones edging the square, and bunting strung across it
    for (const s of [-1, 1]) for (let z = -L.hz; z < L.hz; z += 1.5) if (Math.abs(z) > 5) B.box('ashlar', 0.4, 0.16, 1.46, s * (L.hx + 1.2), 0, z, '#b0a898', 0, { bevel: W.q.detail > 1 ? 0.02 : 0 });
    if (W.q.detail > 0) for (let i = 0; i < (market ? 4 : 2); i++) bunting(B, -L.hx - 2, L.hx + 2, 8 + (i % 2), -L.hz * 0.6 + i * (L.hz * 1.2) / (market ? 3 : 1), W.tint);
    B.add('gate', 0, 0, -Z - 2, 0, 1.2); for (const s of [-1, 1]) { B.add('tower', s * 12, 0, -Z - 6, 0, 1.1); for (let i = 0; i < 6; i++) B.add('wall', s * (20 + i * 12), 0, -Z - 8, 0, 1.5); }
    for (let i = 0; i < 40 * Math.max(W.q.decor, 0.5); i++) { const a = R() * 6.283, d = R.range(50, 110); B.add(R.pick(['house3', 'house4', 'house2', 'tower']), Math.cos(a) * d, -1, Math.sin(a) * d, R() * 6, R.range(1.3, 2.4)); }
    if (kind === 'kholinar' || !L.site) B.add('kholinar', 120, -10, -420, 0.4, 1.6);
    else if (kind === 'azir') { for (let i = 0; i < 5; i++) B.add('house3', (i - 2) * 60, 0, -230 - Math.abs(i - 2) * 30, 0, i === 2 ? 9 : 5.5); }
    else if (kind === 'kharbranth') { // the city climbs the cliff behind the harbour
      for (let i = 0; i < 60 * Math.max(0.5, W.q.decor); i++) { const t = R(), x = R.range(-220, 220), z = -120 - t * 160; B.add(R.pick(['house2', 'house3', 'house4', 'tower']), x, t * 90 - 4, z, R.range(-0.3, 0.3), R.range(2, 3.5)); }
      const g = terrain(700, 48, (x, z) => ss(-100, -300, z) * 110 * (0.8 + 0.4 * fbm(x * 0.01, z * 0.01)) - 6, { tile: 30 }); W.add(mesh(g, far));
    } else if (kind === 'thaylen') for (let i = 0; i < 7; i++) B.add(i % 2 ? 'tower' : 'house3', (i - 3) * 55, -5 + Math.abs(i - 3) * 8, -260 + Math.abs(i - 3) * 20, 0, i % 2 ? 3.5 : 5);
    else for (let i = 0; i < 4; i++) B.add('tower', (i - 1.5) * 70, -5, -220 - (i % 2) * 50, 0, 3);
    mountains(W, far, { r0: 380, h: 200, seed: 4 });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = -L.hz + 4 + i * ((L.hz * 2 - 8) / 5); W.pre.push(['lamp', s * (L.hx + 0.5), z]); }
    W.box = { x: L.hx + 2.5, z: L.hz + 3, h: 40 };
  },
  market(W, L, R, B) { return BUILD.city(W, L, R, B, true); },
  async shore(W, L, R, B) {
    const kind = W.site.kind || '', lake = kind === 'lake', bare = kind === 'barren' || kind === 'akinah';
    W.style = { fog: 0.7 }; const base = edgeH(L, lake ? 8 : 20, 1.1, 0.03, L.seed);
    const h = (x, z) => { const sea = ss(-L.hz + 2, -L.hz - 30, z + Math.sin(x * 0.05) * 6); return base(x, Math.max(z, 0)) * (1 - sea) - sea * (lake ? 2.2 : 8); };
    await outdoor(W, L, R, 'sand', bare ? 'ground' : 'grass', { h, splat: (x, z, y) => ss(1, 5, y) + ss(10, 30, z) * 0.6 * fbm(x * 0.1, z * 0.1), mount: false, color: (c, x, z, y) => c.multiplyScalar(0.6 + 0.4 * ss(-1.5, -0.3, y)) });
    water(W, -1.2, lake ? { deep: [0.08, 0.2, 0.2], amp: 0.35 } : { deep: [0.02, 0.12, 0.13] }); W.sunAz = Math.PI / 2 + 0.5;
    if (kind !== 'akinah') B.add('dock', 14, 0.1, -L.hz - 12, 0, 1.5);
    if (lake) { for (let i = 0; i < 8; i++) B.add('skiff', R.range(-80, 80), -1.3, R.range(-140, -50), R() * 6, 1.4); for (let i = 0; i < 6; i++) { const x = -60 + i * 13 + R.range(-3, 3), z = -62 - R.range(0, 25); B.add('house', x, 0.5, z, R() * 6, 0.9); for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) B.box('wood', 0.3, 3, 0.3, x + a, -2.4, z + b, '#806048'); } }
    else { B.add('ship', -50, -1.5, -110, 1.1, 1.2); if (kind !== 'akinah') B.add('ship', 90, -1.5, -220, 2, 1.2); }
    if (kind === 'akinah') { scatter(W, R, 'ruinwall', 10, 36, 80, 1.5, 2.5, { skip: (x, z) => z < 0 }); scatter(W, R, 'spire', 14, 60, 200, 1.5, 3.5, { skip: (x, z) => z < -20, sink: 3 }); }
    scatter(W, R, 'tree', bare ? 4 : 40, 36, 120, 1, 1.8, { skip: (x, z) => z < 0 }); scatter(W, R, 'crag', 10, 60, 160, 1.5, 3, { skip: (x, z) => z < -60, sink: 2 }); scatter(W, R, bare ? 'rocks' : 'frillbloom', 50, 28, 60, 1, 2, { skip: (x, z) => z < -10 });
    if (!lake) for (let i = 0; i < (kind === 'akinah' ? 16 : 6); i++) B.add(i % 2 ? 'spire' : 'spire2', R.range(-300, 300), -4, R.range(-400, -160), R() * 6, R.range(2, 4.5));
  },
  async ship(W, L, R, B) {
    const kind = W.site.kind || '';
    if (kind === 'shadesmar') { W.style = { mode: 1 }; water(W, -4, { deep: [0.01, 0.01, 0.02], beads: true }); W.motes = { color: '#ffd9a0', n: 120, y: [2, 16], r: 60, flame: true }; }
    else if (kind === 'airship') { W.style = { fog: 0.4, vol: 0.5 }; await below(W, L, R, B, 'land', -90); }
    else { W.style = { fog: 0.6 }; water(W, -4, { deep: [0.01, 0.06, 0.09], amp: 1.3 }); }
    const X = L.hx + 0.8, Z = L.hz + 2;
    // hull
    const sh = new THREE.Shape(); sh.moveTo(-X, -Z - 4); sh.lineTo(X, -Z - 4); sh.lineTo(X, Z * 0.6); sh.quadraticCurveTo(X * 0.8, Z + 8, 0, Z + 14); sh.quadraticCurveTo(-X * 0.8, Z + 8, -X, Z * 0.6); sh.closePath();
    const deck = new THREE.ShapeGeometry(sh, 12); deck.rotateX(-Math.PI / 2); B.geo(variant('planks', { matte: 0.35, rough: 1.3, ground: true, macro: true, keep: true, cut: false }), deck, '#d8c0a0', 3);
    // gunwale cap, waterways, hatches and cabin joinery
    for (const s of [-1, 1]) { B.box('wood', 0.35, 0.1, Z * 1.6 + 4, s * (X + 0.12), 1.08, (Z + 4 - Z * 0.6) / 2, '#a08060'); B.box('wood', 0.3, 0.08, Z - 1.5 + Z * 0.6, s * (X - 0.2), 0, (Z - 1.5 - Z * 0.6) / 2, '#806048');
      for (let z = -Z * 0.6; z < Z - 2; z += 2.5) B.box('wood', 0.16, 1.1, 0.2, s * (X - 0.08), 0, z, '#806048'); }
    for (const z of [-14, -1]) { B.box('wood', 3, 0.03, 3.4, 0, 0, z, '#907050', 0, { bevel: 0.01 }); B.box('plain', 2.6, 0.034, 3, 0, 0, z, '#120c08'); for (let i = 0; i < 8; i++) { B.box('wood', 0.08, 0.045, 3, -1.2 + i * 0.343, 0, z, '#b09070', 0, { bevel: 0 }); B.box('wood', 2.6, 0.042, 0.08, 0, 0, z - 1.4 + i * 0.4, '#b09070', 0, { bevel: 0 }); } (W.rugs ||= []).push([0, z, 1.6, 1.8]); }
    for (const x of [-5, -2.6, 2.6, 5]) { B.box('glow', 1, 0.9, 0.05, x, 1.2, Z - 1.52, '#6a4a28'); B.box('wood', 1.3, 0.12, 0.16, x, 1.08, Z - 1.56, '#c0a080'); B.box('wood', 1.3, 0.12, 0.16, x, 2.1, Z - 1.56, '#c0a080'); for (const k of [-0.56, 0, 0.56]) B.box('wood', k ? 0.12 : 0.05, 0.9, 0.12, x + k, 1.2, Z - 1.55, '#c0a080'); }
    for (const x of [-X + 0.2, -3.8, -1.6, 1.6, 3.8, X - 0.2]) B.box('wood', 0.25, 3, 0.2, x, 0, Z - 1.58, '#806048');
    B.box('gold', X * 2 + 0.44, 0.06, 0.06, 0, 3.12, Z - 1.72);
    const pts = sh.getPoints(10), pos = [], idx = [];
    pts.forEach((p, i) => { for (const [y, k] of [[1.1, 1.02], [0, 1], [-3, 0.93], [-6, 0.7]]) pos.push(p.x * k, y, -p.y * (k < 1 ? 0.97 + k * 0.03 : 1)); if (i) for (let j = 0; j < 3; j++) { const a = (i - 1) * 4 + j, b = i * 4 + j; idx.push(a, b, a + 1, b, b + 1, a + 1); } });
    const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setIndex(idx); hull.computeVertexNormals();
    const hm = variant('planks', { side: THREE.DoubleSide, cut: false, base: kind === 'airship' ? -6 : -4 }); B.geo(hm, hull, '#c0a080', 3);
    for (let z = -Z + 2; z < Z * 0.6; z += 4) for (const s of [-1, 1]) B.add('rail', s * X, 1.05, -z, Math.PI / 2, [1, 0.5, 1]);
    B.box('planks', X * 2, 3, 6, 0, 0, Z + 1.5, '#a08060'); B.box(variant('wood', { matte: 0.3, rough: 1.3 }), X * 2 + 0.4, 0.3, 6.4, 0, 3, Z + 1.5, '#b09880'); B.add('door', 0, 0, Z - 1.55, Math.PI, 0.8); B.add('wheel', 0, 3.3, Z, Math.PI, 1.3);
    for (const s of [-1, 1]) { W.pre.push(['lamp', s * (X - 0.6), Z - 3]); B.add('rail', s * 4, 3.3, Z - 1.4, 0, 1.5); }
    const bow = new THREE.CylinderGeometry(0.15, 0.35, 14, 8); bow.rotateX(Math.PI / 2 - 0.35); bow.translate(0, 3, -Z - 17); B.geo('wood', bow);
    if (kind === 'shadesmar') for (let i = 0; i < 10; i++) B.add(i % 3 ? 'glasstree' : 'crystals', R.range(-400, 400), -6, R.range(-500, -150), R() * 6, R.range(8, 16));
    else if (kind === 'airship') { for (const s of [-1, 1]) for (const z of [-12, 0, 12]) { B.box('wood', 4, 0.4, 0.6, s * (X + 2), -0.6, z, '#806048'); B.add('crystals', s * (X + 4), -1.0, z, z, 0.9, new THREE.Color('#60b0ff')); } }
    else { B.add('ship', 160, -4.5, -260, 0.8, 1.3); for (let i = 0; i < 6; i++) B.add('crag', R.range(-700, 700), -10, R.range(-900, -500), R() * 6, R.range(8, 16)); if (kind === 'akinah') for (let i = 0; i < 18; i++) { const a = R() * 6.283, d = R.range(90, 400); B.add('spire', Math.cos(a) * d, -8, Math.sin(a) * d, R() * 6, R.range(1.5, 4)); } }
    W.skipDress = (x, z) => z > Z - 2 || Math.abs(x) > X - 0.4;
    W.rock = kind !== 'airship'; W.blocks = [{ x: 0, z: Z + 1.5, hx: X + 0.3, hz: 3.3, top: 3.4 }];
  },
  async sky(W, L, R, B) { W.style = { fog: 0.4, vol: 0.5 }; const kind = W.site.kind || 'plains'; if (kind === 'plains') strew(W, R, B, await shattered(W, L, R, { top: -60, main: false }), 420, 1.6); else await below(W, L, R, B, kind, -70); W.h = () => -60; W.noDecor = true; },
  async shadesmar(W, L, R, B) {
    W.style = { mode: 1 }; const [gm, cm] = await Promise.all([groundMat('obsidian', 'flag', { rough: 1.5, matte: 0.35, splatC: [0.36, 0.35, 0.4] }), groundMat('obsidian', null, { far: true, rough: 1.5, matte: 0.35 })]);
    const p = plateau(0, 0, 36, 0, 12, L.seed + 11, { seg: 80, rings: 5, rough: 0.12, sz: 1.08 }); W.add(mesh(p.cap, gm)); W.add(mesh(p.skirt, cm));
    water(W, -2.5, { deep: [0.01, 0.01, 0.02], beads: true });
    const caps = [], sk = []; for (let i = 0; i < 18; i++) { const a = R() * 6.283, d = R.range(80, 400), q = plateau(Math.cos(a) * d, Math.sin(a) * d, R.range(8, 40), R.range(0, 25), 40, i * 3.1, { seg: 20, rings: 5, rough: 0.3 }); caps.push(q.cap); sk.push(q.skirt); if (i < 8) B.add(i % 2 ? 'obelisk' : 'glasstree', Math.cos(a) * d, 0, Math.sin(a) * d, 0, R.range(3, 7)); }
    W.add(mesh(merge(caps), cm)); W.add(mesh(merge(sk), cm));
    scatter(W, R, 'glasstree', 16, 26, 34, 1, 2, { sz: 1.08 }); W.motes = { color: '#ffd9a0', n: 160, y: [3, 14], r: 60, flame: true };
  },
  async vision(W, L, R, B) {
    W.style = { mode: 2 }; const [gm, cm] = await Promise.all([groundMat('marble', 'ground', { color: '#8a847e', depth: 0.03, rough: 2.2, matte: 0.3, splatC: [0.7, 0.68, 0.66] }), groundMat('cliff', null, { far: true })]); W.skipDress = (x, z) => Math.hypot(x, z) < 10;
    const p = plateau(0, 0, 32, 0, 40, 5, { seg: 72, rings: 8, rough: 0.08 }); W.add(mesh(p.cap, gm)); W.add(mesh(p.skirt, cm));
    for (let i = 0; i < 26 * Math.max(0.5, W.q.decor); i++) { const a = R() * 6.283, d = R.range(45, 220); B.add(R.pick(['boulder', 'boulder2', 'ruin', 'obelisk', 'crag']), Math.cos(a) * d, R.range(-30, 50), Math.sin(a) * d, R() * 6, R.range(1.5, 4)); }
    { // the floor of an Oathgate, with its ten pillars standing out at the rim so that the middle stays open
      const stone = variant('marble', { matte: 0.3, rough: 2.4 }); stone.color.setScalar(0.7); dais(B, stone, '#6a6258', '#80c0ff'); B.geo('glow', turned([[5.9, 0.036], [5.75, 0.038]], 48), '#80c0ff');
      for (let i = 0; i < 10; i++) {
        const a = (i / 10 + 0.05) * 6.283, x = Math.cos(a) * 27.3, z = Math.sin(a) * 27.3;
        B.geo(stone, turned([[0.75, -0.5], [0.75, 0.5], [0.5, 0.7], [0.4, 7], [0.7, 7.3], [0.5, 7.5], [0.01, 7.5]], 10).translate(x, 0, z), '#a09890');
        B.geo('glow', turned([[0.01, 7.8], [0.45, 8.5], [0.01, 9.4]], 6).translate(x, 0, z), '#80c0ff');
      }
    } mist(W, -25, 2000, 0.6, 0.003, 0.9); W.motes = { color: '#ffe8b0', n: 200, y: [0, 20], r: 40 };
  },
  // ---------------- interiors
  async palace(W, L, R, B) {
    const kind = W.site.kind || '', wall = kind === 'tower' ? 'bands' : kind === 'spren' ? 'marble' : 'ashlar';
    W.style = { indoor: true, light: { I: 1.6, env: 0.6, hemi: 0.4, exp: 1.1, dir: [0.7, 0.7, 0.2], ...(kind === 'spren' ? { sun: '#b8c4ff', sky: '#8090c0' } : {}) } }; W.tint = new THREE.Color(W.site.tint || ['#27408a', '#7a1f2a', '#1f5a4a'][L.seed % 3]);
    if (W.inner) return;
    const { X, Z } = room(W, B, L, { h: 11, wall, floor: 'marble', ceil: wall, vault: true, fc: '#a89c90', wc: kind === 'azir' ? '#e0b888' : kind === 'spren' ? '#a0a8c8' : '#d8ccb8' });
    windows(W, B, X, Z, 4, 5, '#ffe2b0', 1.6, 3.5, { mat: 'marble', col: '#e0d8c8', bars: 'gold', arch: true }); for (const s of L.solids) if (s.model === 'pillar') { B.add('pillar', s.x, 8, s.z, 0, [1, 0.4, 1]); }
    for (let z = -Z + 6; z < Z; z += 6.5) B.add('archway', 0, 6.5, z, 0, [X / 3.3 * 0.62, 1.0, 1]);
    B.add('throne', 0, 0, -Z + 2.5, 0, 1.4); for (let z = -Z + 8; z < Z - 2; z += 9) rug(W, B, 0, z, 0.8, 1.5, W.tint);
    for (let i = 0; i < 3; i++) { const z = (i - 1) * 13; B.add('chandelier', 0, 8.5, z, 0, 1.3); lamp(W, 0, 8, z, '#ffd8a0', 60, 30, true); }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) B.add('banner', s * (X - 0.4), 1.2, ((i + 0.5) / 4 - 0.5) * Z * 1.5 + 2.2, -s * Math.PI / 2, 1.1, W.tint);
    for (const s of [-1, 1]) {
      if (W.q.detail > 0) A.slabs(B, 'marble', s * 5 - 1.5, -Z, s * 5 + 1.5, Z, 1.5, '#8a6a50', R); else B.box('marble', 3, 0.02, Z * 2, s * 5, 0, 0, '#8a6a50');
      (W.rugs ||= []).push([s * 5, 0, 1.5, Z]); B.box('gold', 0.08, 0.03, Z * 2, s * 3.5, 0, 0); B.box('gold', 0.08, 0.03, Z * 2, s * 6.5, 0, 0);
    }
    for (let i = 0; i < 4; i++) for (const s of [0, 1]) A.pilaster(B, W.room, s, ((i + 0.5) / 4 - 0.5) * Z * 1.5, 'ashlar', '#c0b4a0', { w: 1.1, d: 0.6, cap: 'marble' });
    A.wainscot(B, W.room, 'marble', '#b8a890', { h: 1.3, pitch: 1.6, trim: 'gold' });
    for (const s of [2, 3]) A.bays(B, W.room, s, 'marble', '#d8ccb8', 2, 8.5, 5, { inset: ['ashlar', '#b0a088'], skip: (a, sd) => sd === 3 && Math.abs(a) < 4 });
    for (const a of [-4.5, 4.5]) A.pilaster(B, W.room, 3, a, 'marble', '#d8ccb8', { w: 1, d: 0.5, cap: 'gold' });
    W.skipWall = w => w.nz !== 0 || w.y < 2.5 || W.bays.some(b => Math.abs(b[1] - w.z) < 2.5);
    B.box('stone', 8, 0.4, 4, 0, 0, -Z + 2, '#b0a898'); B.box('marble', 8.6, 0.2, 4.6, 0, 0, -Z + 2.3, '#c8bca8'); B.box('gold', 8.04, 0.05, 4.04, 0, 0.33, -Z + 2);
    if (kind === 'feast' || (!L.site && L.seed % 3 === 1)) for (const s of [-1, 1]) { B.add('feast', s * 5.5, 0, -Z + 5, 0, 1); if (kind === 'feast') for (const z of [-8, 0, 8]) B.add('feast', s * (X - 1.6), 0, z, Math.PI / 2, 1); }
    if (W.q.detail > 0) for (const a of [-10, 10]) Fu.tapestry(B, W.room, 3, a, 3, 3.2, 5.5, W.tint);
  },
  async library(W, L, R, B) {
    W.style = { indoor: true, light: { I: 1.3, env: 0.7, sun: '#ffcf90' } };
    if (W.inner) return;
    const tw = W.site.kind === 'tower'; const { X, Z } = room(W, B, L, { h: 9, wall: tw ? 'bands' : 'stone', floor: tw ? 'ashlar' : 'planks', ceil: tw ? 'bands' : 'wood', vault: true, fc: tw ? '#a89888' : '#c8a888' });
    for (let z = -Z + 1.5; z < Z - 1; z += 2.5) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) if (W.q.decor > 0.4 || (k === 0)) B.add('shelf', s * (X - 0.3), k * 4.2, z, -s * Math.PI / 2, 1);
    for (let x = -X + 2; x < X - 1; x += 2.5) { if (Math.abs(x) > 3) B.add('shelf', x, 0, -Z + 0.3, 0, 1); B.add('shelf', x, 4.2, -Z + 0.3, 0, 1); }
    for (const s of [-1, 1]) { B.box('wood', 1.6, 0.25, Z * 2, s * (X - 0.8), 3.95, 0); for (let z = -Z; z < Z; z += 4) B.add('rail', s * (X - 1.6), 4.2, z + 2, Math.PI / 2); }
    B.box('wood', X * 2, 0.25, 1.6, 0, 3.95, -Z + 0.8);
    A.windowBay(B, W.room, 3, 0, 0.8, 4, 2.6, '#a8c0e0', { mat: 'wood', col: '#c0a080', bars: 'wood' }); beamOf(W, [0, 2.2, -Z + 0.4], [1, 0, -Z + 8], 1.4, 2.6, '#c8d8ff', 0.04);
    for (const s of [-1, 1]) { B.box('wood', 0.12, 0.4, Z * 2, s * (X - 1.62), 3.8, 0, '#a08060'); for (let z = -Z + 2.75; z < Z - 1; z += 5) { B.box('wood', 1.4, 0.2, 0.2, s * (X - 0.7), 3.75, z, '#907050'); B.box('wood', 0.9, 0.2, 0.18, s * (X - 0.45), 3.55, z, '#907050'); B.box('wood', 0.45, 0.25, 0.16, s * (X - 0.22), 3.3, z, '#907050'); } }
    A.wainscot(B, W.room, 'wood', '#b08868', { h: 1.4, only: [2] }); A.bays(B, W.room, 2, 'wood', '#b08868', 2, 7, 4.5);
    for (let i = 0; i < 3; i++) { B.add('chandelier', 0, 6.5, (i - 1) * 10, 0, 0.9); lamp(W, 0, 6, (i - 1) * 10, '#ffd0a0', 40, 24, true); }
    rug(W, B, 0, 0, 1.3, 1.3, new THREE.Color('#6a2a20'));
  },
  async chamber(W, L, R, B) {
    const kind = W.site.kind || ['manor', 'tower', 'barrack'][L.seed % 3], tower = kind === 'tower' || (kind !== 'manor' && W.site.tower);
    const K = {
      manor: { wall: 'plaster', floor: 'planks', ceil: 'wood', wc: '#e0d0b8', fc: '#d8c0a8', rug: '#7a3030', cloth: '#6a2a2a' },
      tower: { wall: 'bands', floor: 'ashlar', ceil: 'bands', fc: '#a89888', rug: '#30507a', cloth: '#2c4470' },
      barrack: { wall: 'stone', floor: 'stone', ceil: 'wood', wc: '#c8c0b8', fc: '#a8a098', rug: '#5a5040', cloth: '#4a4a40' },
      infirmary: { wall: 'plaster', floor: 'planks', ceil: 'wood', wc: '#d8dce0', fc: '#c8c0b8', rug: '#6a6a58', cloth: '#c8c0ac' },
      cabin: { wall: 'planks', floor: 'planks', ceil: 'wood', wc: '#c0a080', fc: '#b09878', rug: '#2a4a5a', cloth: '#2a4a5a', h: 3.8 },
      tent: { wall: 'cloth', floor: 'planks', ceil: 'cloth', wc: '#8a7c68', fc: '#a08868', rug: '#7a4a2a', cloth: '#8a6a40', h: 4.2 },
      spren: { wall: 'marble', floor: 'marble', ceil: 'marble', wc: '#a8b0c8', fc: '#707890', rug: '#3a3a6a', cloth: '#4a4a8a' },
    }[kind] || {};
    if (tower && kind !== 'tower') Object.assign(K, { wall: 'bands', ceil: 'bands', wc: '#d8d0c8', floor: 'ashlar', fc: '#a89888' });
    const tint = W.site.tint || K.cloth, h = K.h || 4.6, plain = kind === 'barrack' || kind === 'infirmary' || kind === 'tent' || kind === 'cabin';
    W.tint = new THREE.Color(tint);
    W.style = { indoor: true, envTex: plain ? 'warm' : 'hall', envTint: plain ? [0.5, 0.68, 1.1] : undefined, light: kind === 'spren' ? { I: 1.2, env: 0.8, hemi: 0.7, sun: '#b8c4ff', sky: '#8090c0', dir: [-0.6, 0.6, -0.4], exp: 1.2 } : { I: 1.3, env: 0.7, hemi: 0.6, dir: [-0.6, 0.6, -0.4], exp: 1.15 } };
    if (W.inner) return;
    const { X, Z } = room(W, B, L, { h, wall: K.wall, floor: K.floor, ceil: K.ceil, fc: K.fc, wc: K.wc || '#ffffff', trim: kind === 'cabin' || kind === 'tent' ? 'wood' : tower ? 'bands' : K.wall, tc: kind === 'cabin' || kind === 'tent' ? '#806048' : '#c0b8a8' });
    const avoid = [[2, 3.5, 1.8]], pz = Z / 3;
    W.swap = { barrack: { bed: 'cot', shelf: 'weapon', chair: 'bench', furniture: 'crate', desk: 'map' }, infirmary: { bed: 'cot', furniture: 'cot' }, tent: { bed: 'cot', hearth: 'brazier', shelf: 'crates', furniture: 'crate' }, cabin: { hearth: 'shelf', furniture: 'barrel' }, spren: { hearth: 'crystals' } }[kind];
    // ceiling
    if (tower) for (let i = -1; i <= 1; i++) for (const s of [0, 1]) { A.pilaster(B, W.room, s, i * pz, 'bands', '#d8c8c0', { w: 0.6, d: 0.25 }); avoid.push([s, i * pz, 0.5]); }
    else if (kind === 'spren') for (let i = -1; i <= 1; i++) for (const s of [0, 1]) { A.pilaster(B, W.room, s, i * pz, 'marble', '#c0c8e0', { w: 0.7, d: 0.3, cap: 'gold' }); avoid.push([s, i * pz, 0.5]); }
    else if (kind === 'tent') { for (const x of [-X + 0.2, 0, X - 0.2]) for (const z of [-Z + 0.2, Z - 0.2]) B.box('wood', 0.2, h, 0.2, x, 0, z, '#806048'); B.box('wood', 0.2, 0.2, Z * 2, 0, h - 0.2, 0, '#806048'); for (let z = -Z + 3; z < Z; z += 4.5) B.box('wood', X * 2, 0.14, 0.14, 0, h - 0.3, z, '#806048'); }
    else { for (let z = -Z + 2; z < Z - 1; z += kind === 'cabin' ? 2 : 3.5) A.beam(B, W.room, z, '#a08060'); for (const x of [-X / 2, 0, X / 2]) B.box('wood', 0.16, 0.16, Z * 2, x, h - 0.16, 0, '#907050'); }
    // windows
    if (kind === 'cabin') { for (const s of [0, 1]) for (let z = -7; z <= 7; z += 3.5) { if (L.solids.some(o => Math.hypot(o.x - (s ? X : -X), o.z - z) < 3.5)) continue; Fu.porthole(B, W.room, s, z, 2.2); avoid.push([s, z, 0.6]); if (W.beams.length < 2) beamOf(W, [(s ? 1 : -1) * (X - 0.3), 2.2, z], [(s ? 1 : -1) * (X - 4), 0, z + 1], 0.4, 1.2, '#c8d8ff', 0.05); } }
    else if (kind !== 'tent') {
      const o = tower ? { mat: 'bands' } : kind === 'barrack' ? {} : kind === 'spren' ? { mat: 'marble', col: '#c0c8e0', bars: 'gold', arch: true } : { mat: 'wood', col: '#b09070', bars: 'wood' };
      o.dodge = (s, q) => L.solids.some(b => Math.sign(b.x) === s && Math.abs(b.x) > X - 4 && Math.abs(b.z - q) < b.r + 1.6) || avoid.some(v => v[0] === (s < 0 ? 0 : 1) && Math.abs(v[1] - q) < 1.8) || W.bays?.some(b => b[0] === s && Math.abs(b[1] - q) < 5);
      windows(W, B, X, Z, kind === 'barrack' ? 2.4 : 1.5, 2, kind === 'spren' ? '#90a8ff' : '#ffe8c8', kind === 'barrack' ? 1.2 : 1.4, kind === 'barrack' ? 1.1 : 2, o);
      for (const [s, z] of W.bays || []) { const side = s < 0 ? 0 : 1; avoid.push([side, z, kind === 'manor' || kind === 'tower' ? 1.9 : 1.3]); if ((kind === 'manor' || kind === 'tower') && W.q.detail > 0) Fu.curtains(B, W.room, side, z, 1.5, 1.4, 2, tint); }
    }
    B.add('door', 3.5, 0, Z - 0.2, Math.PI, Math.min(1, (h - 0.4) / 4));
    rug(W, B, 0, -0.5, 1.15, 1.0, new THREE.Color(W.site.tint || K.rug));
    // light
    for (const s of [-1, 1]) for (const z of [-3, 3]) { if (tower || kind === 'spren') continue; if (avoid.some(v => v[0] === (s < 0 ? 0 : 1) && Math.abs(v[1] - z) < v[2] + 0.3) || L.solids.some(b => Math.hypot(b.x - s * X, b.z - z) < 3.2)) { lamp(W, s * (X - 2), 2.9, z, '#ffc080', 14, 16, true); continue; } B.add('sconce', s * (X - 0.05), 2.5, z, -s * Math.PI / 2, 1.5); lamp(W, s * (X - 1), 2.9, z, '#ffc080', 20, 18, true); avoid.push([s < 0 ? 0 : 1, z, 0.4]); }
    if (tower || kind === 'spren') for (const s of [-1, 1]) for (const z of [-pz, pz]) { B.box('glow', 0.2, 0.5, 0.3, s * (X - 0.35), 2.4, z, kind === 'spren' ? '#4050a0' : '#806040'); lamp(W, s * (X - 1.2), 2.8, z, kind === 'spren' ? '#90a8ff' : '#ffc080', 20, 18, true); }
    if (kind === 'manor' || kind === 'tower' || kind === 'spren') { B.add('chandelier', 0, h - 1.8, 0, 0, 0.45); lamp(W, 0, h - 1.9, 0, '#ffd0a0', 16, 18, true); }
    else { B.box('iron', 0.03, 0.9, 0.03, 0, h - 0.9, 2); B.box('iron', 0.34, 0.05, 0.34, 0, h - 0.95, 2); B.box('glow', 0.2, 0.28, 0.2, 0, h - 1.23, 2, '#806040'); B.box('iron', 0.3, 0.05, 0.3, 0, h - 1.28, 2); lamp(W, 0, h - 1.4, 2, '#ffc890', 14, 16, true); }
    // walls
    if (kind === 'manor' || kind === 'tower' || kind === 'spren') {
      A.wainscot(B, W.room, kind === 'manor' ? 'wood' : 'marble', kind === 'manor' ? '#c0a080' : '#a89888', { h: 1.15, only: [0, 1, 3], trim: kind === 'manor' ? null : 'gold' });
      if (kind === 'manor') for (const s of [-1, 1]) for (let z = -Z; z <= Z; z += Z / 2) { if (avoid.some(v => v[0] === (s < 0 ? 0 : 1) && Math.abs(v[1] - z) < v[2])) continue; B.box('wood', 0.4, h, 0.4, s * (X - 0.15), 0, z, '#a08060'); B.box('wood', 0.5, 0.3, 0.5, s * (X - 0.2), 0, z, '#806048'); }
      const fill = [(s, a) => Fu.tapestry(B, W.room, s, a, 1.5, 1.8, 2.4, tint), (s, a) => { Fu.settle(B, W.room, s, a, tint); Fu.painting(B, W.room, s, a, 2.0, 1.8, 1.2, R); }, (s, a) => Fu.cupboard(B, W.room, s, a), (s, a) => { Fu.painting(B, W.room, s, a - 0.7, 1.9, 1.0, 1.3, R); Fu.painting(B, W.room, s, a + 0.7, 2.0, 1.0, 1.0, R); const [x, z] = A.wallRun(B, W.room, s).at(a, 0.7); B.add('planter', x, 0, z, 0, 0.9); }, (s, a, w) => { const [x, z] = w.at(a, 0.35); B.add('shelf', x, 0, z, w.ry, 1); }];
      let n = R.int(0, 4); for (const s of [3, 0, 1, 2]) Fu.slots(W, L, s, 4.2, 1.3, (a, i, w) => fill[n++ % fill.length](s, a, w), avoid);
    } else if (kind === 'barrack') {
      const fill = [(s, a) => Fu.bunk(B, W.room, s, a, R), (s, a) => Fu.bunk(B, W.room, s, a, R), (s, a, w) => { const [x, z] = w.at(a, 0.4); B.add('weapon', x, 0, z, w.ry, 1); Fu.trophy(B, W.room, s, a, 3.1, tint); }, (s, a, w) => { const [x, z] = w.at(a, 0.8); B.add('crates', x, 0, z, w.ry, 0.9); }, (s, a, w) => { const [x, z] = w.at(a, 0.5); B.add('bench', x, 0, z, w.ry, 1); Fu.tapestry(B, W.room, s, a, 1.6, 1.4, 2, tint, '#8a8070'); }];
      let n = 0; for (const s of [0, 1, 3, 2]) Fu.slots(W, L, s, 3.6, 1.3, (a, i, w) => fill[n++ % fill.length](s, a, w), avoid);
    } else if (kind === 'infirmary') {
      const fill = [(s, a) => { Fu.cot(B, W.room, s, a - 0.3); Fu.screen(B, W.room, s, a + 1.2); }, (s, a) => { Fu.worktable(B, W.room, s, a, R); Fu.jars(B, W.room, s, a, 1.6, 2.2, R); }, (s, a) => Fu.cupboard(B, W.room, s, a, 1.4, 2.1, '#b09878')];
      let n = 0; for (const s of [0, 1, 3, 2]) Fu.slots(W, L, s, 3.4, 1.3, (a, i, w) => fill[[0, 0, 1, 0, 2][n++ % 5]](s, a, w), avoid);
    } else if (kind === 'cabin') {
      for (const s of [0, 1]) for (let z = -Z + 2; z < Z - 1; z += 2) B.box('wood', 0.25, h, 0.25, (s ? 1 : -1) * (X - 0.1), 0, z, '#806048');
      const fill = [(s, a, w) => { const [x, z] = w.at(a, 0.9); B.add(R() < 0.5 ? 'barrels' : 'crates', x, 0, z, w.ry, 0.9); }, (s, a) => Fu.cupboard(B, W.room, s, a, 1.5, 2.1, '#907050'), (s, a, w) => { const [x, z] = w.at(a, 0.6); B.add('map', x, 0, z, w.ry, 1.1); }, (s, a) => Fu.jars(B, W.room, s, a, 1.1, 1.8, R, 2)];
      let n = 0; for (const s of [3, 0, 1, 2]) Fu.slots(W, L, s, 3.4, 1.1, (a, i, w) => fill[n++ % 4](s, a, w), avoid);
    } else {
      const fill = [(s, a, w) => { const [x, z] = w.at(a, 0.9); B.add('crates', x, 0, z, w.ry, 0.9); }, (s, a) => Fu.tapestry(B, W.room, s, a, 1.2, 1.8, 2.2, tint), (s, a, w) => { const [x, z] = w.at(a, 1.1); B.add('bedroll', x, 0, z, w.ry, 1); }, (s, a, w) => { const [x, z] = w.at(a, 0.5); B.add('weapon', x, 0, z, w.ry, 1); }];
      let n = 0; for (const s of [3, 0, 1, 2]) Fu.slots(W, L, s, 3.6, 1.2, (a, i, w) => fill[n++ % 4](s, a, w), avoid);
    }
    W.skipWall = w => kind === 'tent' || kind === 'cabin' || kind === 'spren' || (w.nx && W.bays?.some(b => Math.abs(b[1] - w.z) < 1.8)) || (!plain && (w.y - w.s * w.tall / 2 < 1.3 || w.kind === 'chip')) || (w.nz < 0 && Math.abs(w.x - 3.5) < 2.2);
    W.flush = true; W.skipDress = (x, z) => Math.abs(x) > X - 1.6 || Math.abs(z) > Z - 1.6;
  },
  async tavern(W, L, R, B) {
    W.style = { indoor: true, envTex: 'warm', envTint: [0.7, 0.8, 1.0], light: { I: 1.0, env: 0.6, hemi: 0.6, sun: '#ffc088', sky: '#f0d0b0' } };
    if (W.inner) return;
    const { X, Z } = room(W, B, L, { h: 5.5, wall: W.site.kind === 'tower' ? 'bands' : 'stone', floor: 'planks', ceil: 'wood', wc: '#c8b098', fc: '#b89878' });
    for (let z = -Z + 2; z < Z; z += 3) A.beam(B, W.room, z, '#a08060', 0.4);
    for (const x of [-6, 0, 6]) B.box('wood', 0.3, 0.3, Z * 2, x, 5.2, 0, '#907050');
    A.wainscot(B, W.room, 'wood', '#a08060', { h: 1.2, only: [0, 1, 3] });
    for (let i = 0; i < 4; i++) { const x = (i % 2 ? 5 : -5), z = i < 2 ? -6 : 6; B.add('chandelier', x, 4, z, 0, 0.6); lamp(W, x, 3.8, z, '#ffa860', 35, 20, true); }
    for (let i = 0; i < 6; i++) B.add('barrel', -X + 1 + (i % 3), 0, Z - 1 - Math.floor(i / 3), i);
    windows(W, B, X, Z, 2, 2, '#ffb060', 1.2, 1.4, { mat: 'wood', col: '#a08060', bars: 'wood' });
    W.skipWall = w => w.y - w.s * w.tall / 2 < 1.3 || (w.nx && (Math.abs(w.z) < 5 || W.bays.some(b => Math.abs(b[1] - w.z) < 1.6)));
    for (const s of [-1, 1]) { for (let z = -Z + 2; z < Z; z += 6) B.box('wood', 0.45, 5.5, 0.45, s * (X - 0.2), 0, z, '#907050'); B.box('wood', 0.5, 0.1, 8, s * (X - 0.3), 2.2, 0); for (const z of [-3.5, -1.2, 1.2, 3.5]) { B.box('iron', 0.45, 0.05, 0.05, s * (X - 0.25), 2.15, z); B.box('iron', 0.05, 0.4, 0.05, s * (X - 0.05), 1.8, z); B.box('iron', 0.22, 0.05, 0.04, s * (X - 0.15), 2.0, z); } for (let i = 0; i < 8; i++) B.add(i % 3 ? 'barrel' : 'crate', s * (X - 0.35), 2.3, -3.5 + i, i, 0.4); }
    rug(W, B, 0, 0, 1.2, 1.2, new THREE.Color('#6a3020'));
  },
  async prison(W, L, R, B) {
    W.style = { indoor: true, light: { I: 0.7, env: 0.45, hemi: 0.5, sun: '#90a8d0', sky: '#8090b0', fog: '#0a0c10', fogD: 0.03, exp: 1.5 } };
    if (W.inner) return;
    const pw = W.site.kind === 'tower' ? 'bands' : 'stone'; const { X, Z } = room(W, B, L, { h: 5, wall: pw, floor: 'stone', ceil: pw, wc: '#8a8480', fc: '#807870', vault: true });
    for (let z = -Z + 3; z < Z - 2; z += 5) for (const s of [-1, 1]) { B.add('bars', s * (X - 1.6), 0, z, Math.PI / 2, [1.2, 1.5, 1]); B.box('stone', 1.8, 5, 0.5, s * (X - 0.8), 0, z + 2.5, '#8a8480'); A.quoins(B, s * (X - 1.75), z + 2.5, 4.6, 'stone', '#9a948e', 0, 0.5); B.box('stone', 0.5, 0.5, 5, s * (X - 1.6), 4.6, z, '#8a8480');
        if (Math.round((z + Z - 3) / 5) % 2 === (s > 0 ? 1 : 0)) { B.box('glow', 0.05, 0.5, 0.9, s * (X - 0.03), 3.6, z, '#3a4a66'); for (let k = -1; k <= 1; k++) B.box('iron', 0.08, 0.5, 0.04, s * (X - 0.06), 3.6, z + k * 0.25); (B.openings ||= []).push({ side: s < 0 ? 0 : 1, a: z, y: 3.6, w: 0.9, h: 0.5, color: '#90a8e0', nv: 2, nh: 0 }); beamOf(W, [s * (X - 0.2), 3.85, z], [s * (X - 5), 0, z + 0.8], 0.4, 1.3, '#90a8e0', 0.06); } }
    for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1, z = -14 + i * 7; B.add('brazier', s * (X - 2.4), 0, z, 0, 0.9); W.fires.push({ x: s * (X - 2.4), y: 1.1, z, s: 0.8 }); lamp(W, s * (X - 3), 2.2, z, '#ff8030', 26, 16, true); }
    for (const f of W.fires) W.decals.wall('soot', Math.sign(f.x) * X, 2.6, f.z, -Math.sign(f.x), 0, 1.6, 1.6);
    W.swapScale = 0.62; W.box.x = X - 1.9;
  },
  async tower(W, L, R, B) {
    // A gallery of Urithiru opening onto the mountains.
    W.style = { indoor: true, openSky: true, light: { I: 1.7, env: 0.7, hemi: 0.45, exp: 1.05, sun: '#ffe0b8', dir: [0.3, 0.55, -0.8], fogD: 0.003 } };
    if (W.inner) return;
    const { X, Z } = room(W, B, L, { h: 12, wall: 'bands', floor: 'marble', ceil: 'bands', vault: true, open: true, fc: '#8a7a6c', wc: '#c8b8b0' });
    for (let x = -X; x <= X; x += X / 3) B.add('column', x, 0, -Z, 0, [1.2, 1.5, 1.2]);
    B.box('bands', X * 2, 0.3, 0.7, 0, 0, -Z); B.box('marble', X * 2, 0.16, 0.6, 0, 1.0, -Z, '#c8b8a8');
    { const bal = new THREE.LatheGeometry([[0.12, 0], [0.12, 0.08], [0.07, 0.15], [0.13, 0.35], [0.06, 0.6], [0.11, 0.7]].map(p => new THREE.Vector2(...p)), 8); for (let x = -X + 0.3; x < X; x += W.q.detail ? 0.45 : 0.9) B.geo('marble', bal.clone().translate(x, 0.3, -Z), '#c8b8a8'); }
    W.shell.box('bands', X * 2 + 2, 6, 2, 0, 12, -Z); B.box('bands', X * 2, 0.5, 0.6, 0, 11.5, -Z + 0.9, '#b0a090'); B.box('gold', X * 2, 0.08, 0.1, 0, 11.7, -Z + 1.22);
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 9; beamOf(W, [x + 3, 10, -Z], [x - 1, 0, -Z + 16], 2.2, 4, '#ffe0b8', 0.008); }
    for (const s of L.solids) if (s.model === 'column') B.add('column', s.x, 7.9, s.z, 0, [1, 0.75, 1]);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = -Z + 5 + i * 10; B.box('glow', 0.1, 5, 0.5, s * (X - 0.03), 3, z, '#3a6a80'); A.pilaster(B, W.room, s < 0 ? 0 : 1, z + 5, 'bands', '#b0a090', { w: 1.4, d: 1.1, cap: 'marble' }); B.box('bands', 1.6, 0.6, 10, s * (X - 0.7), 9, z, '#b0a090'); B.box('bands', 1.3, 0.25, 10, s * (X - 0.6), 8.75, z, '#a09080'); B.box('gold', 0.06, 0.1, 10, s * (X - 1.52), 9.25, z);
      for (const k of [-1, 1]) B.box('marble', 0.3, 5.4, 0.2, s * (X - 0.15), 2.8, z + k * 0.38, '#c8b8a8'); B.box('marble', 0.4, 0.2, 1.2, s * (X - 0.2), 2.7, z, '#c8b8a8'); B.box('marble', 0.4, 0.25, 1.2, s * (X - 0.2), 8.1, z, '#c8b8a8'); if (i % 2) lamp(W, s * (X - 2), 5, z, '#90d8ff', 40, 26, true); }
    A.wainscot(B, W.room, 'marble', '#a89888', { h: 1.2, pitch: 2, trim: 'gold' }); A.bays(B, W.room, 2, 'marble', '#c8b8a8', 2.2, 9, 6, { inset: ['bands', '#e0d0c8'] });
    W.skipWall = w => { const o = Math.abs((((w.z + Z - 5) % 10) + 10) % 10 - 5); return w.nz !== 0 || w.y < 2.2 || w.y > 8 || o > 3.6 || o < 2; };
    const far = await groundMat('cliff', null, { far: true }); mountains(W, far, { r0: 150, h: 260, seed: 8, base: -160, color: '#a8a8b8' }); mist(W, -60, 3000, 0.9, 0.002);
    const ring = new THREE.RingGeometry(5, 5.4, 48).rotateX(-Math.PI / 2); ring.translate(0, 0.02, 0); B.geo('gold', ring);
    for (const s of [-1, 1]) { B.box('gold', 0.1, 0.02, Z * 2, s * 8, 0, 0); if (W.q.detail > 0) { A.slabs(B, 'bands', s > 0 ? 8.1 : -10.1, -Z, s > 0 ? 10.1 : -8.1, Z, 2, '#c8b8b0', R); (W.rugs ||= []).push([s * 9.1, 0, 1, Z]); } }
  },
  async depths(W, L, R, B) {
    W.style = { indoor: true, light: { I: 0.8, env: 0.6, hemi: 0.7, sun: '#a0b0ff', sky: '#7080c0', fog: '#07080e', fogD: 0.022, exp: 1.5 } };
    const [gm, cm] = await Promise.all([groundMat('ground', 'obsidian'), groundMat('cliff', 'obsidian', { side: THREE.BackSide, tile: 10, depth: 0.4 })]);
    W.add(mesh(terrain(120, 60, edgeH(L, 6, 1.0, 0.08), { tile: 5, splat: (x, z) => ss(0.4, 0.6, fbm(x * 0.08, z * 0.08)) }), gm));
    const g = new THREE.SphereGeometry(1, 64, 32), P = g.attributes.position, uv = g.attributes.uv, col = [], sp = [];
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = fbm(x * 2 + 5 + y, z * 2 + y * 1.3, 4), k = 0.8 + n * 0.6; P.setXYZ(i, x * 44 * k, y * 24 * k - 2, z * 46 * k); uv.setXY(i, uv.getX(i) * 24, uv.getY(i) * 8); col.push(0.8, 0.8, 0.85); sp.push(ss(0.45, 0.6, n)); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('splat', new THREE.Float32BufferAttribute(sp, 1)); g.computeVertexNormals(); W.add(mesh(g, cm));
    const hue = W.hue = W.site.kind === 'pillar' ? '#ff5070' : W.site.kind === 'tower' ? '#50c0ff' : ['#ff5070', '#50c0ff', '#b070ff'][L.seed % 3];
    for (let i = 0; i < 3; i++) { const x = R.range(-12, 12), z = R.range(-14, 14); beamOf(W, [x + 4, 20, z - 3], [x, 0, z], 0.8, 3, hue, 0.02); }
    if (W.site.kind ? W.site.kind === 'pillar' : L.seed % 3 === 0) { B.add('crystalpillar', 0, 0, -L.hz - 6, 0, 1.3); lamp(W, 0, 6, -L.hz - 1, '#ff80c0', 120, 50, true); }
    for (let i = 0; i < 16; i++) { const a = R() * 6.283, d = R.range(1.05, 1.4), x = Math.cos(a) * L.hx * d, z = Math.sin(a) * L.hz * d; B.add("crystals", x, W.h(x, z) - 0.3, z, R() * 6, R.range(1.5, 4), new THREE.Color(hue)); if (i % 3 === 0) lamp(W, x * 0.9, 3, z * 0.9, hue, 40, 24, true); }
    for (let i = 0; i < 30; i++) { const r = R.range(0.8, 2.5), h = R.range(4, 10), x = R.range(-30, 30), z = R.range(-30, 30);
      const prof = [[0.01, -h / 2], [r * 0.25, -h * 0.25], [r * 0.4, -h * 0.1], [r * 0.5, 0], [r * 0.75, h * 0.15], [r * 0.8, h * 0.3], [r * 1.2, h / 2], [r * 1.3, h / 2 + 8]].map(p => new THREE.Vector2(p[0], p[1]));
      const m = new THREE.LatheGeometry(prof, 9), P = m.attributes.position; for (let k = 0; k < P.count; k++) { const q = 0.8 + 0.4 * vn(P.getX(k) * 1.3 + i * 9 + P.getY(k), P.getZ(k) * 1.3); P.setXYZ(k, P.getX(k) * q, P.getY(k), P.getZ(k) * q); } m.computeVertexNormals(); m.translate(x, 17, z); B.geo('rock', m, '#807880'); }
    W.box = { x: 34, z: 36, h: 14 }; W.motes = { color: hue, n: 80, y: [0, 8], r: 26 };
  },
};

/** Helpers shared with the builders in sets.js. */
const KIT = { vn, fbm, ridge, ss, C, terrain, curved, mesh, plateau, plate, merge, water, mist, lamp, GLOW, scatter, feetOf, mountains, edgeH, outdoor, shattered, creepers, strew, turned, dais, room, flip, windows, beamOf, house, bunting, rug, cloudSea, below, arena, BUILD };

export async function buildWorld(g, L) {
  if (!lib.waterN) lib.waterN = await loadTex('water_n');
  const root = new THREE.Group(), R = rng(L.env + L.seed * 101);
  const W = { root, L, site: L.site || {}, q: g.q, lamps: [], fires: [], beams: [], pre: [], decals: new Decals(), feet: [], style: {}, h: () => 0, add: o => (root.add(o), o), sunAz: [0.7, 2.3, 4.0][L.seed % 3] + R.range(-0.3, 0.3) };
  const B = new Batch(); B.pane = paneFor(W);
  if (Sets.BUILD[L.env]) await Sets.BUILD[L.env](W, L, R, B, KIT, () => BUILD[L.env](W, L, R, B)); else await BUILD[L.env](W, L, R, B);
  await Sets.SETS[L.env]?.(W, L, rng(`sets:${L.env}:${L.seed}`), B, KIT);
  const flat = W.h; if (!L.def.out || W.flat || ['plains', 'shadesmar', 'vision', 'ship', 'city', 'market', 'chasm'].includes(L.env)) W.floor = () => 0; else W.floor = (x, z) => Math.max(-0.05, Math.min(0.05, flat(x, z)));
  if (!W.noDecor) {
    const LL = W.swapScale ? { ...L, solids: L.solids.filter(s => s.model !== 'pillar') } : L;
    if (W.swapScale) for (const s of L.solids) if (s.model === 'pillar') B.add('pillar', s.x, 0, s.z, 0, [1, W.swapScale, 1]);
    dress(W, B, LL, R, { tint: W.tint, swap: W.swap });
  } else W.put = (n, x, z, ry, s = 1) => B.add(n, x, 0, z, ry, s);
  for (const [n, x, z] of W.pre) W.put(n, x, z, 0);
  await dressWorld(W, B);
  W.openings = B.openings || [];
  const stat = B.build(true); root.add(stat);
  // Indoors the key light stands in for window light, so the shell itself casts no shadow.
  if (W.shell) root.add(W.shell.build(false));
  if (g.q.post && !g.q.vol) W.shaftMeshes = W.beams.map(s => W.add(shaftMesh(s)));
  W.dispose = () => { W.dead = true; W.field?.t.dispose(); W.probes?.tex.dispose(); W.refl?.dispose(); if (g.shafts === W.beams) g.shafts = []; root.removeFromParent(); root.traverse(o => { if (o.isMesh && !o.userData.shared) { o.geometry.dispose(); if (lib.mats[o.material.name] !== o.material) o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); }); };
  return W;
}
