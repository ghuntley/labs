// Gathers the geometry of a built set, has core/bake.js trace its light, and hands
// the result to every lit surface.
import * as THREE from './three.js';
import { lib } from './models.js';
import { LIGHT, NO_PROBES, HOLES } from './light.js';
import { voxels, addMesh, settle, trace, level, meanOf, sample, openField, evalField, skyOver } from '../core/bake.js';
import { clamp } from '../core/util.js';

const tmp = new THREE.Color(), m4 = new THREE.Matrix4();
const lin = c => tmp.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).toArray();

/** The average colour a material reflects, before vertex colours. */
function albedoOf(mat) {
  if (mat.userData.albedo) return mat.userData.albedo;
  const o = mat.userData.o || {}, c = mat.color || tmp.setRGB(1, 1, 1);
  let a = [0.4, 0.4, 0.4];
  const tex = mat.userData.tex || o.tex;
  if (tex && lib.avg[tex]) a = lin(lib.avg[tex]);
  else if (o.cards) a = [0.08, 0.12, 0.03];
  else if (o.grain) a = [o.grain * 0.9, o.grain * 0.9, o.grain * 0.9];
  else if (o.detail) a = [0.55, 0.55, 0.55];
  const k = o.metal > 0.5 ? 0.5 : 1;
  return (mat.userData.albedo = [a[0] * c.r * k, a[1] * c.g * k, a[2] * c.b * k]);
}

function gather(G, root, skip, wide) {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || !o.visible || skip?.(o)) return;
    const mat = o.material, g = o.geometry; if (!mat || Array.isArray(mat) || mat.isMeshBasicMaterial || mat.isShaderMaterial || mat.transparent || !g.attributes.position) return;
    const pos = g.attributes.position.array, idx = g.index?.array || null, col = g.attributes.color, opt = mat.userData.o || {};
    const leafy = opt.cards || opt.sway || mat.userData.leafy;
    const A = { tint: albedoOf(mat), col: col?.array, stride: col?.itemSize, weight: opt.cards ? 0.5 : 1 };
    if (wide) { A.most = 96; if (leafy) { A.thru = 0.6; A.weight = 0.6; } if (col?.normalized || (col && !(col.array instanceof Float32Array))) A.col = null; if (!(pos instanceof Float32Array)) return; }
    if (o.isInstancedMesh) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (wide && g.boundingSphere.radius < 1.2) return;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); const e = m4.elements;
        if (g.boundingSphere.radius * Math.hypot(e[0], e[1], e[2]) < G.cell * (wide ? 1.2 : 0.6)) continue;
        if (e[12] < G.min[0] - 5 || e[14] < G.min[2] - 5 || e[12] > G.min[0] + G.nx * G.cell + 5 || e[14] > G.min[2] + G.nz * G.cell + 5) continue;
        addMesh(G, pos, idx, { ...A, m: e });
      }
    } else addMesh(G, pos, idx, { ...A, m: o.matrixWorld.elements });
  });
}

/** Where an opening lies in the world. side: 0 west, 1 east, 2 south, 3 north. */
export function opening(room, o) {
  const axis = o.side < 2 ? 0 : 2, s = o.side === 0 || o.side === 3 ? -1 : 1, at = s * (axis === 0 ? room.X : room.Z);
  return { ...o, axis, s, at, cy: o.y + o.h / 2, x: axis === 0 ? at : o.a, z: axis === 0 ? o.a : at };
}

/** Chooses the wall the sun comes through and the direction it comes from. */
export function sunFor(W, want) {
  const R = W.room; if (!R) return null;
  if (R.open) return { axis: 2, at: -R.Z, dir: want.toArray(), holes: [[0, R.h / 2, R.X, R.h / 2]], leak: 0, open: true };
  const O = (W.openings || []).map(o => opening(R, o)); if (!O.length) return { axis: 0, at: R.X, dir: want.toArray(), holes: [], leak: 0 };
  const area = [0, 0, 0, 0]; for (const o of O) area[o.side] += o.w * o.h;
  // prefer the wall the designer lit from, if it has windows
  const pref = Math.abs(want.x) > Math.abs(want.z) ? (want.x > 0 ? 1 : 0) : want.z > 0 ? 2 : 3;
  const side = area[pref] > 0 ? pref : area.indexOf(Math.max(...area)), mine = O.filter(o => o.side === side).slice(0, HOLES), f = mine[0];
  // low enough to throw light well into the room
  const reach = (f.axis === 0 ? R.X : R.Z) * 0.9, top = Math.max(...mine.map(o => o.cy)), el = clamp(Math.atan2(top, reach), 0.6, 0.9), skew = 0.18;
  const h = Math.cos(el), d = f.axis === 0 ? [f.s * h * Math.cos(skew), Math.sin(el), h * Math.sin(skew)] : [h * Math.sin(skew), Math.sin(el), f.s * h * Math.cos(skew)];
  return { axis: f.axis, at: f.at, dir: d, holes: mine.map(o => [o.a, o.cy, (o.w / 2) * ROOM_LIGHT.wide, (o.h / 2) * ROOM_LIGHT.wide]), leak: 0, bars: [f.nv, f.nh, f.round ? 1 : 0] };
}

function roomGrid(W, fine) {
  const R = W.room, top = R.h + (R.vault ? R.X * 0.45 : 0), cell = clamp(Math.cbrt((R.X * 2 * R.Z * 2 * top) / (fine ? 60000 : 24000)), 0.4, 1.2);
  const G = voxels([-R.X - cell, -cell, -R.Z - cell], [R.X + cell, top + cell, R.Z + cell], cell);
  gather(G, W.root);
  // close the shell wherever the walls left a gap
  const { nx, ny, nz } = G, alb = (W.albedo || tmp.setRGB(0.3, 0.3, 0.3)).toArray(), A = cell * cell * 2;
  let sum = [0, 0, 0], n = 0;
  for (let o = 0; o < G.N; o++) if (G.area[o] > cell * cell * 0.5) { const w = Math.min(G.area[o], A) / G.area[o]; for (let c = 0; c < 3; c++) sum[c] += G.alb[o * 3 + c] * w; n += w * G.area[o]; }
  const wall = n ? sum.map(v => v / n) : alb;
  const roof = x => R.h + (R.vault ? R.X * 0.45 * Math.sqrt(Math.max(0, 1 - (x / R.X) ** 2)) : 0);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = G.min[0] + (i + 0.5) * cell, y = G.min[1] + (j + 0.5) * cell, z = G.min[2] + (k + 0.5) * cell, o = (k * ny + j) * nx + i;
    let N = null;
    if (y < 0) N = [0, 1, 0]; else if (Math.abs(x) > R.X) N = [-Math.sign(x), 0, 0]; else if (z > R.Z || (z < -R.Z && !R.open)) N = [0, 0, -Math.sign(z)]; else if (y > roof(x)) N = [0, -1, 0];
    if (!N) continue;
    const c = G.area[o] > 1e-4 ? [0, 1, 2].map(q => G.alb[o * 3 + q] / G.area[o]) : y < 0 ? alb : wall;
    G.area[o] = A; for (let q = 0; q < 3; q++) { G.alb[o * 3 + q] = c[q] * A; G.nor[o * 3 + q] = N[q] * A; }
  }
  G.top = top; G.mean = 0.2126 * wall[0] + 0.7152 * wall[1] + 0.0722 * wall[2]; return settle(G);
}

function upload(P) {
  const [nx, ny, nz] = P.n, N = nx * ny * nz, d = new Uint16Array(N * 12), h = THREE.DataUtils.toHalfFloat;
  for (let p = 0; p < N; p++) for (let c = 0; c < 3; c++) for (let i = 0; i < 4; i++) d[(c * N + p) * 4 + i] = h(P.sh[p * 12 + c * 4 + i]);
  const t = new THREE.Data3DTexture(d, nx, ny, nz * 3); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

export function unbind() {
  LIGHT.uBodyK.value = 1;
  LIGHT.uProbeN.value.w = 0; LIGHT.tProbe.value = NO_PROBES; LIGHT.uMask.value.w = -1; LIGHT.uReflC.value.w = 0;
}
function bind(P, tex, mode, gain, off, keep, mean) {
  const size = [0, 1, 2].map(i => P.hi[i] - P.lo[i]);
  LIGHT.tProbe.value = tex; LIGHT.uProbeLo.value.fromArray(P.lo); LIGHT.uProbeK.value.set(1 / size[0], 1 / size[1], 1 / size[2]);
  LIGHT.uProbeN.value.set(P.n[0], P.n[1], P.n[2], mode); LIGHT.uProbeG.value.set(gain, off, keep, mean);
}
export function bindMask(S) {
  if (!S) { LIGHT.uMask.value.w = -1; return; }
  LIGHT.uMask.value.set(S.axis === 0 ? 0 : 1, S.at, S.leak, S.holes.length);
  S.holes.forEach((h, i) => LIGHT.uHole.value[i].set(...h));
  LIGHT.uBars.value.set(...(S.bars || [-1, -1, 0]), 0);
}

/** Tuning for traced interior light. */
export const ROOM_LIGHT = { target: 1.35, contrast: 0.72, sat: 0.5, floor: 0.12, sky: 14, direct: 0.45, lamp: 0.6, sun: 5, gain: 1.6, wide: 1.5, body: 0.6 };

/**
 * Traces the light of a walled room. `L` describes it: sun colour*intensity, mask,
 * sky radiance through windows, lamps, and the brightness wanted.
 */
export function bakeRoom(g, W, L) {
  const R = W.room, fine = g.q.bake > 1, K = ROOM_LIGHT, t0 = performance.now();
  const G = (W.vox ||= roomGrid(W, fine)), top = G.top;
  const sp = fine ? clamp(Math.cbrt((R.X * 2 * R.Z * 2 * top) / 900), 1.3, 3.2) : clamp(Math.cbrt((R.X * 2 * R.Z * 2 * top) / 360), 1.8, 4.5);
  const n = [R.X * 2, top, R.Z * 2].map(v => clamp(Math.round(v / sp), 3, 24));
  const O = (W.openings || []).map(o => opening(R, o)), pad = G.cell * 0.5;
  const glow = (x, y, z) => {
    for (const o of O) {
      const p = o.axis === 0 ? x : z, a = o.axis === 0 ? z : x;
      if (p * o.s > Math.abs(o.at) - pad && Math.abs(a - o.a) < o.w / 2 + pad * 0.5 && Math.abs(y - o.cy) < o.h / 2 + pad * 0.5) { const c = o.tint ||= new THREE.Color(o.color).lerp(new THREE.Color(1, 1, 1), 0.5); return [L.sky[0] * c.r * K.sky, L.sky[1] * c.g * K.sky, L.sky[2] * c.b * K.sky]; }
    }
    return null;
  };
  const P = trace(G, {
    sun: L.mask?.holes.length ? { dir: L.mask.dir, c: L.sun } : null, mask: L.mask, lamps: L.lamps, glow, probes: n, lo: [-R.X, 0, -R.Z], hi: [R.X, top, R.Z],
    rays: fine ? 48 : 32, bounces: 2, direct: K.direct, gain: K.gain, sky: R.open ? (x, y, z, out) => { const k = y > 0 ? 1 : 0.3; out[0] = L.sky[0] * k; out[1] = L.sky[1] * k; out[2] = L.sky[2] * k; } : null,
  });
  // darker rooms are given more light, as an eye would adapt to them
  const raw = meanOf(P, 0, 3.5), adapt = clamp((0.2 / Math.max(G.mean, 0.03)) ** 0.6, 0.85, 1.7), target = K.target * (L.want ?? 1) * adapt;
  level(P, { target: target * (1 - K.floor), contrast: K.contrast, sat: K.sat, floor: L.fill.map(v => v * target * K.floor), y1: 3.5, most: 40 });
  W.probes?.tex.dispose();
  W.mask = L.mask && !L.mask.open ? L.mask : null;
  W.probes = { P, tex: upload(P), raw, adapt, target, alb: G.mean, ms: Math.round(performance.now() - t0), at: (x, y, z, nx = 0, ny = 0, nz = 0) => sample(P, x, y, z, nx, ny, nz) };
  bind(P, W.probes.tex, 1, 1, Math.min(0.8, sp * 0.4), 0, target);
  // people keep their own tones in dark rooms
  LIGHT.uBodyK.value = adapt ** -K.body;
  return W.probes;
}

/** Captures what the room looks like from its middle, for reflections. */
export function captureRoom(g, W, hide = []) {
  const R = W.room, c = new THREE.Vector3(0, Math.min(2.2, R.h * 0.45), 0), was = hide.map(o => o.visible);
  hide.forEach(o => { o.visible = false; });
  LIGHT.uReflC.value.w = 0; g.followSun(c);
  let rt = null;
  g.cascades.around = true; g.cascades.once = true;
  try { rt = g.pmrem.fromScene(g.scene, 0, 0.3, 400, { size: 256, position: c }); } finally { g.cascades.around = false; hide.forEach((o, i) => { o.visible = was[i]; }); g.r.setRenderTarget(null); }
  W.refl?.dispose(); W.refl = rt;
  g.scene.environment = rt.texture; g.scene.environmentIntensity = 1; g.scene.environmentRotation.set(0, 0, 0);
  const top = R.h + (R.vault ? R.X * 0.3 : 0);
  LIGHT.uReflC.value.set(c.x, c.y, c.z, 1); LIGHT.uReflLo.value.set(-R.X, 0, -R.Z); LIGHT.uReflHi.value.set(R.X, top, R.Z);
  const e = W.probes.at(c.x, c.y, c.z); LIGHT.uProbeG.value.w = 0.2126 * e[0] + 0.7152 * e[1] + 0.0722 * e[2];
}

const DAY = { night: 0.12, festive: 0.12, gloom: 0.4, highstorm: 0.25, everstorm: 0.35, rain: 0.5, overcast: 0.7, fire: 0.5, dusk: 0.8, dawn: 0.8 };
const OUTSIDE = { night: '#5870b0', festive: '#5870b0', gloom: '#a8b4c8', highstorm: '#8090b0', everstorm: '#e08070', fire: '#ff9050', dusk: '#ffc8a0', dawn: '#ffd0b8', rain: '#a0b0c8' };
const SUNLIT = { night: 0.25, festive: 0.2, gloom: 0.3, highstorm: 0.15, everstorm: 0.5, rain: 0.2, overcast: 0.35, fire: 0.7 };

/** Relights a walled room from its windows and lamps. Called once the mood is set. */
export function relight(g, W, mood) {
  unbind(); W.lampShare = 1; W.traced = false; g.world = W; W.mask = null;
  shadeFor(g, W, mood);
  if (W.pane) { const d = DAY[mood] ?? 1, c = OUTSIDE[mood]; W.pane.color.set(c || '#ffffff').multiplyScalar(3.5 * (0.1 + 0.9 * d ** 1.5)); }
  const S = W.style, R = W.room;
  splitLight(g, W, mood);
  if (g.q.bake && !R && W.L.env !== 'sky' && !S.noBake) { bakeOpen(g, W); return; }
  if (!g.q.bake || !R || !S.indoor) return;
  const K = ROOM_LIGHT, G = g.grade, day = DAY[mood] ?? 1, sunK = SUNLIT[mood] ?? 1, L = S.light || {};
  const mask = sunFor(W, g.lightDir.clone());
  const base = g.sun.color.clone();
  // daylight through the windows takes the colour of the hour
  const skyC = new THREE.Color(OUTSIDE[mood] || '#d8e4ff');
  if (L.sun === '#b8c4ff') skyC.set('#b8c4ff');
  if (mood === 'night' || mood === 'festive') g.sun.color.set('#8aa0e0'); else if (mood === 'dusk' || mood === 'dawn') g.sun.color.lerp(new THREE.Color('#ffb070'), 0.6);
  else if (mood === 'gloom' || mood === 'overcast' || mood === 'rain') g.sun.color.lerp(skyC, 0.6);
  const I0 = L.I ?? 1.6;
  if (mask.open) { g.sun.intensity = I0 * 1.5 * Math.max(0.45, sunK); mask.leak = 0; }
  else g.sun.intensity = mask.holes.length ? I0 * K.sun * sunK : 0;
  g.lightDir = new THREE.Vector3(...mask.dir).normalize(); LIGHT.uSunW.value.copy(g.lightDir); W.baseI = g.sun.intensity;
  bindMask(mask.open ? null : mask);
  const lampK = 0.45 + 0.75 * (1 - day);
  const lamps = W.lamps.map(l => ({ x: l.x, y: l.y, z: l.z, d: l.d, c: [l.color.r, l.color.g, l.color.b].map(v => v * l.I * lampK) }));
  const fill = new THREE.Color(L.sky || '#c8b8a8').lerp(base, 0.3);
  const sun = g.sun.color.clone().multiplyScalar(g.sun.intensity);
  bakeRoom(g, W, { sun: sun.toArray(), mask, sky: skyC.toArray().map(v => v * day * (mask.open ? 0.9 : 1)), lamps, fill: fill.toArray(), want: (0.62 + 0.38 * day) * (L.want ?? clamp(0.55 + (L.env ?? 0.7) * 0.65, 0.7, 1.1)) * (W.L.env === 'prison' ? 0.75 : 1) });
  g.sun.intensity *= Math.sqrt(W.probes.adapt); W.baseI = g.sun.intensity;
  W.traced = true; W.lampShare = K.lamp * lampK; W.dayK = day;
  g.hemi.intensity = 0.25;
  Object.assign(G, { exposure: (L.exp ?? 1.25) * 1.05, gi: 0.3, volLamp: 0.0004, shaft: 0, vol: mask.holes.length ? 0.012 : 0.004, volSun: mask.open ? 1.2 : 0.9 * Math.min(1, 2.5 / Math.max(g.sun.intensity, 0.1)) + 0.25, volFar: 50, volH: 30, indoor: true, bloom: 0.5, vignette: 0.35 });
  if (mask.open) Object.assign(G, { indoor: false, vol: 0.004, volH: 14, volSun: 1.2 });
  g.shafts = [];
  if (g.q.bake > 1) captureRoom(g, W, g.hideForCapture || []);
  else g.scene.environmentIntensity = 0.3;
}

/** Tuning for traced light under the open sky. */
export const OPEN_LIGHT = { shape: 1.6, least: 0.25, gain: 1.6, direct: 0.5, lamp: 1, ground: 0.6 };

function openGrid(W, fine) {
  const L = W.L, chasm = L.env === 'chasm', cave = !!W.style.indoor;
  const pad = chasm ? 8 : L.env === 'ship' ? 6 : 18, X = Math.min(L.hx + pad, 52), Z = Math.min(L.hz + pad, 56);
  const top = chasm ? 44 : cave ? 20 : 18, cell = clamp(Math.cbrt((X * 2 * Z * 2 * top) / (fine ? 110000 : 50000)), 0.6, 2);
  const G = voxels([-X, -cell * 2, -Z], [X, top, Z], cell); G.thru = new Float32Array(G.N);
  gather(G, W.root, o => o.userData.noBake || o.material.userData.noBake, true);
  // fill in beneath the ground so that no ray slips under it
  const alb = (W.albedo || tmp.setRGB(0.25, 0.2, 0.16)).toArray().map(v => clamp(v, 0.04, 0.7)), A = cell * cell * 2, { nx, ny, nz } = G;
  if (L.env !== 'ship') for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = G.min[0] + (i + 0.5) * cell, z = G.min[2] + (k + 0.5) * cell, h = Math.min(top, W.h(x, z) || 0);
    for (let j = 0; j < ny && G.min[1] + (j + 0.5) * cell < h; j++) {
      const o = (k * ny + j) * nx + i; if (G.area[o] >= A * 0.3) continue;
      G.area[o] = A; G.thru[o] = 0; for (let q = 0; q < 3; q++) { G.alb[o * 3 + q] = alb[q] * A; G.nor[o * 3 + q] = q === 1 ? A : 0; }
    }
  }
  // the mean colour of what lies underfoot
  const sum = [0, 0, 0]; let n = 0;
  for (let o = 0; o < G.N; o++) if (G.area[o] > cell * cell * 0.4 && G.nor[o * 3 + 1] > G.area[o] * 0.6 && ((o / nx) | 0) % ny < 5) { for (let q = 0; q < 3; q++) sum[q] += G.alb[o * 3 + q] / G.area[o]; n++; }
  Object.assign(G, { X, Z, top, ground: n ? sum.map(v => clamp(v / n, 0.03, 0.8)) : alb, chasm });
  return settle(G, 0.4);
}

/** Traces sky visibility, bounced sunlight and lamplight over an open place. */
export function bakeOpen(g, W) {
  const fine = g.q.bake > 1, K = OPEN_LIGHT, t0 = performance.now(), S = W.style;
  const G = (W.vox ||= openGrid(W, fine));
  const mean = g.scene.environment?.userData.mean || { up: [0.4, 0.4, 0.45], down: [0.2, 0.2, 0.2] }, eI = g.scene.environmentIntensity;
  const hemi = g.hemi.color.toArray().map(v => (v * g.hemi.intensity) / Math.PI);
  const sky = mean.up.map((v, i) => Math.max(0.01, v * eI + hemi[i]));
  const sun = g.sun.color.toArray().map(v => v * g.sun.intensity), dir = g.lightDir.toArray();
  const below = G.ground.map((a, i) => (a * (sun[i] * Math.max(0, dir[1]) * K.gain + sky[i] * Math.PI)) / Math.PI);
  const env = (x, y, z, out) => { const c = y > 0 ? sky : below; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; };
  const ref = openField(env);
  const sp = fine ? 2.6 : 4, inset = 2, X = G.X - inset, Z = G.Z - inset, H = G.chasm ? 30 : 12;
  const n = [clamp(Math.round((X * 2) / sp), 4, 36), G.chasm ? 8 : fine ? 5 : 4, clamp(Math.round((Z * 2) / sp), 4, 40)];
  const lamps = W.lamps.filter(l => (l.always || W.lampK > 0.3) && Math.abs(l.x) < G.X && Math.abs(l.z) < G.Z).map(l => ({ x: l.x, y: l.y, z: l.z, d: l.d, c: l.color.toArray().map(v => v * l.I * (l.always ? 1 : W.lampK) * K.lamp * W.lampShare) }));
  const P = trace(G, { sun: { dir, c: sun }, sky: env, lamps, probes: n, lo: [-X, 0, -Z], hi: [X, H, Z], rays: fine ? 40 : 28, bounces: 2, gain: K.gain, direct: lamps.length ? K.direct : 0, hits: W.hits, reach: 40 / G.cell, thru: sky.map((v, i) => v + sun[i] * 0.05) });
  W.hits = P.hits;
  // Places shut in on every side were already lit for that; measure them against their own middle.
  let A = [ref[0], ref[4], ref[8]], B = [ref[2], ref[6], ref[10]];
  const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], seen = [];
  for (let k = 0; k < n[2]; k++) for (let i = 0; i < n[0]; i++) { const p = k * n[1] * n[0] + i; if (P.live[p] && Math.abs(i / n[0] - 0.5) < 0.35 && Math.abs(k / n[2] - 0.5) < 0.35) seen.push(lum([P.sh[p * 12], P.sh[p * 12 + 4], P.sh[p * 12 + 8]])); }
  seen.sort((a, b) => a - b);
  const here = seen.length ? seen[(seen.length * 0.8) | 0] / Math.max(lum(A), 1e-4) : 1;
  const norm = G.chasm || S.indoor ? clamp(here * 1.1, 0.2, 1.2) : clamp(here * 1.08, 0.8, 1.1);
  A = A.map(v => v * norm); B = B.map(v => v * norm);
  W.probes?.tex.dispose();
  W.probes = { P, tex: upload(P), here, norm, ms: Math.round(performance.now() - t0), at: (x, y, z, nx = 0, ny = 0, nz = 0) => sample(P, x, y, z, nx, ny, nz), ref: (nx, ny, nz) => evalField(ref, nx, ny, nz) };
  LIGHT.uOpenA.value.fromArray(A); LIGHT.uOpenB.value.fromArray(B);
  bind(P, W.probes.tex, 2, 1, Math.min(1.4, sp * 0.5), S.least ?? K.least, S.shape ?? K.shape);
  g.grade.gi *= 0.6;
  if (W.field && !G.shaded) { G.shaded = true; shadeGround(W, G); }
  return W.probes;
}

/** Lays the finer shade that walls, rocks and canopies cast on the ground into the contact field. */
function shadeGround(W, G) {
  const F = W.field, d = F.t.image.data, N = F.t.image.width, floor = (x, z) => W.h(x, z) || 0;
  const { n: [nx, nz], v } = skyOver(G, floor, 20, 14 / G.cell);
  const sorted = Array.from(v).sort((a, b) => a - b), top = Math.max(0.2, sorted[(sorted.length * 0.9) | 0]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N - 0.5) * F.size, z = ((j + 0.5) / N - 0.5) * F.size, fx = (x - G.min[0]) / G.cell - 0.5, fz = (z - G.min[2]) / G.cell - 0.5;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) continue;
    const a = fx | 0, b = fz | 0, u = fx - a, w = fz - b, o = b * nx + a;
    const s = (v[o] * (1 - u) + v[o + 1] * u) * (1 - w) + (v[o + nx] * (1 - u) + v[o + nx + 1] * u) * w;
    const occ = clamp(1 - s / top, 0, 1) * OPEN_LIGHT.ground, q = (j * N + i) * 4 + 3;
    d[q] = Math.round(255 * Math.min(0.85, 1 - (1 - d[q] / 255) * (1 - occ)));
  }
  F.t.needsUpdate = true;
}

// Per mood: how much stronger the sun and how much weaker the sky, so that lit and unlit read apart.
const SPLIT = { day: [1.45, 0.68], dawn: [1.35, 0.78], dusk: [1.5, 0.7], night: [1.15, 0.9], festive: [1.1, 0.9], overcast: [1.5, 0.78], rain: [1.4, 0.85], highstorm: [1.3, 0.9], everstorm: [1.35, 0.8], fire: [1.3, 0.8], gloom: [1.4, 0.85], radiant: [1.3, 0.78] };
export function splitLight(g, W, mood) {
  const S = W.style; if (S.indoor || S.mode || !g.q.post) return;
  const [a, b] = SPLIT[mood] || SPLIT.day, k = W.L.env === 'sky' ? 0.5 : 1;
  g.sun.intensity *= 1 + (a - 1) * k; g.scene.environmentIntensity *= 1 + (b - 1) * k; g.hemi.intensity *= 0.6;
  LIGHT.uFill.value.multiplyScalar(0.6);
  W.baseI = g.sun.intensity; g.grade.volSun /= 1 + (a - 1) * k * 0.8;
  // firelight counts for less under a bright sky
  W.lampShare = clamp(1.15 - (W.lampK < 0.5 ? 0.7 : W.lampK < 0.9 ? 0.4 : 0), 0.4, 1.15);
}

// Per mood: softness of shadows, then strength, threshold, size and drift of passing cloud shadows.
const SHADE = { day: [1, 0.6, 0.6, 45, 2.5], dawn: [1.2, 0.5, 0.62, 50, 2], dusk: [1.2, 0.5, 0.62, 50, 2], radiant: [1, 0.35, 0.64, 50, 2], overcast: [4, 0.55, 0.52, 40, 3], rain: [4, 0.45, 0.52, 40, 5], gloom: [3, 0.45, 0.54, 40, 2],
  highstorm: [3.5, 0.65, 0.5, 35, 14], everstorm: [2.5, 0.65, 0.5, 35, 12], fire: [2.5, 0.55, 0.54, 35, 4], night: [2, 0.4, 0.6, 50, 2], festive: [2, 0.35, 0.6, 50, 2] };
/** Fits shadows to the place and the weather. */
function shadeFor(g, W, mood) {
  const C = g.cascades, S = W.style, [soft, k, cover, size, speed] = SHADE[mood] || SHADE.day;
  C.fit(W.room && S.indoor ? W.room : null);
  C.soft = S.indoor ? 1.3 : S.mode ? 1 : soft;
  // tufts of grass are too fine to cast shadows worth their cost
  if (!S.indoor && !W.castersSet) {
    W.castersSet = true;
    W.root.traverse(o => {
      if (!o.isInstancedMesh || !o.castShadow || !o.count || o.material.name !== 'cards' || !o.geometry.boundingSphere) return;
      const e = o.instanceMatrix.array; if (o.geometry.boundingSphere.radius * Math.hypot(e[0], e[1], e[2]) < 0.9) o.castShadow = false;
    });
  }
  const open = g.q.soft > 0 && !S.indoor && !S.mode && W.L.env !== 'chasm';
  C.clouds(open ? (S.clouds ?? k) : 0, cover, W.L.env === 'sky' ? size * 4 : size, W.L.env === 'sky' ? speed * 3 : speed);
}

/** Window glass that follows the light outside. */
export function paneFor(W) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3.5, 3.5, 3.5) }); m.name = 'pane';
  return (W.pane = m);
}
