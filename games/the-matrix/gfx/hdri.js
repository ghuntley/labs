// Photographed environments (HDRIs). Each is fitted to the look in use: the look keeps its
// brightness and overall colour, the photograph supplies structure, direction and local colour.
import * as THREE from '../vendor/three.module.min.js';
import { HDRIS, HDRI_GRID } from './hdrimanifest.js';
import { TUNE } from './tuning.js';
import { forget } from './residency.js';
import { trimmedMean } from './exposure.js';

export { HDRIS };
const [GW, GH] = HDRI_GRID;
const TAU = Math.PI * 2;
export const BANDS = 6; // elevation bands a sky is fitted in
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Sky type -> the panorama that stands for it.
export const SKY_HDRI = { overcast: 'overcast', day: 'overcast', cloudy: 'overcast', haze: 'haze', clear: 'clear', dusk: 'dusk', night: 'night', rain: 'rain', storm: 'storm' };
const ALIAS = { day: 'overcast', cloudy: 'overcast', city: 'overcast', sunset: 'dusk', dawn: 'dusk', room: 'home', interior: 'home', ship: 'industrial', factory: 'industrial', restaurant: 'warm', white: 'studio' };
export const hdriId = id => (HDRIS[id] && HDRIS[id].kind !== 'city' ? id : ALIAS[id] || null);
export const HDRI_IDS = Object.keys(HDRIS).filter(k => HDRIS[k].kind !== 'city');

// ---------------------------------------------------------------- choosing
// `spec` is env.hdri or the look's default. Returns null or {id, sky, rot, intensity, background, match, mix, chosen}.
// `sky` is the panorama behind the windows and in the open: the same one outdoors, the sky type's indoors.
export function chooseHdri(L, def = {}) {
  const spec = L.hdri;
  if (!spec || spec === 'none' || spec === 'off') return null;
  const o = typeof spec === 'string' ? { id: spec } : spec === true ? { byDefault: true } : spec;
  const chosen = !!L.hdriChosen && !o.byDefault && o.id !== undefined;
  const type = L.background ?? L.sky, skyFor = SKY_HDRI[type] || null;
  let id = o.id !== undefined ? hdriId(o.id) : L.interior ? 'home' : skyFor;
  if (!id) return null;
  let veiled = false;
  if (!chosen) {
    // defaults follow what the set made of the look
    if (L.interior) { if (HDRIS[id].kind === 'sky') id = 'industrial'; }
    else if (id === 'studio' && type === def.sky) { /* a white void keeps its studio */ }
    else if (!skyFor && HDRIS[id].kind === 'sky' && (typeof type === 'number' || /^#|^rgb/.test(String(type)))) veiled = true; // a plain colour stays plain; the panorama only lights
    else if (!skyFor) return null;
    else if (HDRIS[id].kind !== 'sky' || type !== def.sky) id = skyFor;
  }
  const kind = HDRIS[id].kind;
  // a sky whose colours the set chose itself is followed more closely
  const tuned = veiled || (!chosen && !!L.skyParams && (L.skyParams.zenith !== undefined || L.skyParams.horizon !== undefined));
  const bg = o.background;
  const background = bg === undefined || bg === null ? (veiled ? 0 : kind === 'sky' || (L.interior && skyFor) ? 1 : 0) : clamp(+bg || 0, 0, 1);
  const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== undefined ? +v : d);
  return {
    id, kind, chosen, veiled,
    sky: kind === 'sky' || (bg !== undefined && bg !== null && background > 0) ? id : skyFor,
    rot: o.rot === undefined || o.rot === null ? null : num(o.rot, 0),
    intensity: Math.max(0, num(o.intensity, 1)),
    background,
    match: clamp(num(o.match, tuned ? Math.max(TUNE.hdriMatch, 0.95) : TUNE.hdriMatch), 0, 1),
    contrast: clamp(num(o.contrast, tuned ? TUNE.hdriTunedContrast : 1), 0, 2),
    mix: o.mix === undefined ? null : clamp(num(o.mix, 0), 0, 1),
  };
}

// ---------------------------------------------------------------- coarse radiance
const grids = new Map();
export function gridOf(id) {
  let g = grids.get(id); if (g) return g;
  const m = HDRIS[id], s = atob(m.grid); g = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) g[i] = m.C * (Math.pow(2, (s.charCodeAt(i) / 255) * m.R) - 1);
  grids.set(id, g); return g;
}
// Panorama coordinates. u grows to the right as seen from inside; v = 1 at the zenith.
export const uOf = (x, z, rot = 0) => { const u = 0.5 - (Math.atan2(x, z) - rot) / TAU; return u - Math.floor(u); };
export const azOf = u => (0.5 - u) * TAU;
const vOf = y => 0.5 + Math.asin(clamp(y, -1, 1)) / Math.PI;
function dirOf(i, j, rot, out) {
  const az = azOf((i + 0.5) / GW) + rot, el = (0.5 - (j + 0.5) / GH) * Math.PI, c = Math.cos(el);
  out[0] = Math.sin(az) * c; out[1] = Math.sin(el); out[2] = Math.cos(az) * c; return out;
}
function sampleGrid(g, u, v, out) {
  const fx = u * GW - 0.5, fy = clamp((1 - v) * GH - 0.5, 0, GH - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, y1 = Math.min(GH - 1, y0 + 1);
  const a = ((x0 % GW) + GW) % GW, b = (a + 1) % GW;
  for (let c = 0; c < 3; c++) {
    const p = g[(y0 * GW + a) * 3 + c], q = g[(y0 * GW + b) * 3 + c], r = g[(y1 * GW + a) * 3 + c], s = g[(y1 * GW + b) * 3 + c];
    out[c] = (p + (q - p) * tx) * (1 - ty) + (r + (s - r) * tx) * ty;
  }
  return out;
}
// Rotation that brings the panorama's brightest region round to the sun's azimuth.
export function alignRot(id, sunDir) {
  const s = HDRIS[id]?.sun; if (!s || !sunDir) return 0;
  return Math.atan2(sunDir.x, sunDir.z) - azOf(s[0]);
}

// Elevation bands: t in 0..1 over the upper hemisphere, denser near the horizon.
const bandT = y => Math.sqrt(clamp(y, 0, 1));

// Fit a sky panorama to a reference sky. ref(x, y, z, out) gives the radiance the look had.
// Returns {id, rot, gains: Float32Array(BANDS*3), at(x,y,z,out)}.
export function fitSky(id, ref, { rot = 0, match = 1, intensity = 1, contrast = 1 } = {}) {
  const g = gridOf(id), B = HDRIS[id].bands, gains = new Float32Array(BANDS * 3), tmp = [0, 0, 0];
  const H = [], P = [], W = [];
  for (let b = 0; b < BANDS; b++) {
    const p = [0, 0, 0], y0 = (b / BANDS) ** 2, y1 = ((b + 1) / BANDS) ** 2;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) {
      const y = y0 + ((y1 - y0) * (j + 0.5)) / 3, c = Math.sqrt(1 - y * y), az = ((i + j / 3) / 12) * TAU;
      ref(Math.sin(az) * c, y, Math.cos(az) * c, tmp); for (let k = 0; k < 3; k++) p[k] += tmp[k] / 36;
    }
    H.push([B[b * 3], B[b * 3 + 1], B[b * 3 + 2]]); P.push(p); W.push(y1 - y0);
  }
  const total = A => { const t = [0, 0, 0]; for (let b = 0; b < BANDS; b++) for (let k = 0; k < 3; k++) t[k] += A[b][k] * W[b]; return t; };
  const hm = total(H), pm = total(P), pl = Math.max(lum(...pm), 1e-9), hl = Math.max(lum(...hm), 1e-6), level = pl / hl;
  const G = [];
  for (let b = 0; b < BANDS; b++) {
    const hb = Math.max(lum(...H[b]), 1e-6), pb = Math.max(lum(...P[b]), 1e-9);
    // part of the photograph's own gradient and hue survives
    const lv = level + (clamp(pb / hb, level * 0.4, level * 2.5) - level) * match * TUNE.hdriGradient;
    G.push([0, 1, 2].map(k => lv * Math.pow(clamp((P[b][k] / pb) / Math.max(H[b][k] / hb, 0.05), 0.1, 10), match)));
  }
  // whatever the blend, the whole sky keeps the look's level
  const got = lum(...total(G.map((q, b) => q.map((v, k) => v * H[b][k]))));
  const norm = (got > 0 ? pl / got : 1) * intensity;
  for (let b = 0; b < BANDS; b++) for (let k = 0; k < 3; k++) gains[b * 3 + k] = G[b][k] * norm;
  const means = new Float32Array(H.map(h => Math.max(lum(...h), 1e-4)));
  const at = (x, y, z, out = [0, 0, 0]) => {
    sampleGrid(g, uOf(x, z, rot), vOf(Math.max(y, 0.01)), out);
    const f = clamp(bandT(y) * BANDS - 0.5, 0, BANDS - 1), i = Math.min(BANDS - 2, Math.floor(f)), t = f - i;
    const k0 = contrast === 1 ? 1 : Math.pow(Math.max(lum(out[0], out[1], out[2]), 1e-4) / (means[i] + (means[i + 1] - means[i]) * t), contrast - 1);
    for (let k = 0; k < 3; k++) out[k] *= k0 * (gains[i * 3 + k] + (gains[i * 3 + 3 + k] - gains[i * 3 + k]) * t);
    return out;
  };
  return { id, rot, gains, means, contrast, at, level };
}

// Gain that brings a whole panorama to a mean colour, keeping `1 - match` of its own hue.
export function fitTint(id, target, match = 1) {
  const a = HDRIS[id].avg, al = Math.max(lum(...a), 1e-6), tl = lum(...target);
  return [0, 1, 2].map(k => (tl / al) * Math.pow(clamp((target[k] / Math.max(tl, 1e-6)) / Math.max(a[k] / al, 0.05), 0.1, 10), match));
}

// What the probe meter (post.measureCube) would read off a panorama, so blends keep their level.
export function meterOf(at) {
  const logs = [], o = [0, 0, 0];
  for (let j = 0; j < 8; j++) for (let i = 0; i < 32; i++) {
    const az = ((i + 0.5) / 32) * TAU, el = -0.45 + (0.9 * (j + 0.5)) / 8, c = Math.cos(el);
    at(Math.cos(az) * c, Math.sin(el), Math.sin(az) * c, o);
    logs.push(Math.log2(clamp(lum(o[0], o[1], o[2]), 0.0005, 30)));
  }
  return Math.pow(2, trimmedMean(logs) + TUNE.meterBias);
}
export const panorama = (id, rot = 0, tint = [1, 1, 1]) => { const g = gridOf(id); return (x, y, z, out = [0, 0, 0]) => { sampleGrid(g, uOf(x, z, rot), vOf(y), out); out[0] *= tint[0]; out[1] *= tint[1]; out[2] *= tint[2]; return out; }; };

// Cosine-weighted L1 of a panorama: per channel [c, x, y, z], E(n)/pi = c + dot(xyz, n).
export function shOf(id, rot = 0, lower = null) {
  const g = gridOf(id), sh = new Float32Array(12), d = [0, 0, 0]; let W = 0;
  for (let j = 0; j < GH; j++) {
    const w = Math.cos((0.5 - (j + 0.5) / GH) * Math.PI);
    for (let i = 0; i < GW; i++) {
      dirOf(i, j, rot, d); W += w;
      for (let k = 0; k < 3; k++) {
        const v = (lower && d[1] < 0 ? lower[k] : g[(j * GW + i) * 3 + k]) * w, o = k * 4;
        sh[o] += v; sh[o + 1] += 2 * v * d[0]; sh[o + 2] += 2 * v * d[1]; sh[o + 3] += 2 * v * d[2];
      }
    }
  }
  for (let i = 0; i < 12; i++) sh[i] /= W;
  return sh;
}

// Multiplier on the hemisphere ambient: amb * (w + dot(xyz, n)) per channel. Its mean over all
// directions is 1, so the fill gains direction and local colour and keeps its level.
export function ambientShape(id, rot = 0, amount = 1, sky = false) {
  const sh = shOf(id, rot, sky ? [0.35, 0.35, 0.35] : null), out = new Float32Array(12);
  const c = lum(sh[0], sh[4], sh[8]) || 1;
  const D = [0, 1, 2].map(k => lum(sh[1 + k], sh[5 + k], sh[9 + k]) / c);
  // the hemisphere already models up against down; keep a little of that difference
  D[1] *= 0.35;
  // where a photographed room's windows lie says nothing about the set's, so rooms lean less
  const most = sky ? 0.35 : TUNE.hdriRoomLean;
  const len = Math.hypot(...D), lim = len > most ? most / len : 1;
  for (let k = 0; k < 3; k++) {
    const ck = Math.max(sh[k * 4], 1e-6);
    for (let a = 0; a < 3; a++) {
      const own = (sh[k * 4 + 1 + a] / ck) * (a === 1 ? 0.35 : 1) * lim, base = D[a] * lim;
      out[k * 4 + a] = (base + clamp(own - base, -0.15, 0.15) * 0.6) * amount;
    }
    out[k * 4 + 3] = 1;
  }
  return out;
}

// ---------------------------------------------------------------- GLSL
export const HDRI_GLSL = /* glsl */`
uniform sampler2D hdriTex;
uniform vec4 hdriP;   // rotation (turns), C, R, half sphere
uniform vec4 hdriK;   // tint rgb, weight
uniform vec4 hdriB[${BANDS}]; // gain rgb, mean of the band
uniform float hdriCon;
vec2 hdriUv(vec3 d){
  float u = fract(0.5 - atan(d.x, d.z + 1e-7) / 6.2831853 + hdriP.x);
  float v = 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265;
  return vec2(u, hdriP.w > 0.5 ? clamp(v * 2.0 - 1.0, 0.004, 0.998) : v);
}
vec3 hdriDecode(vec3 e){ return hdriP.y * (exp2(e * hdriP.z) - 1.0); }
vec3 hdriAt(vec3 d, float lod){ return hdriDecode(textureLod(hdriTex, hdriUv(d), lod).rgb); }
vec3 hdriFit(vec3 c, float y){
  float f = clamp(sqrt(clamp(y, 0.0, 1.0)) * ${BANDS}.0 - 0.5, 0.0, ${BANDS - 1}.0);
  int i = min(int(f), ${BANDS - 2});
  vec4 b = mix(hdriB[i], hdriB[i + 1], f - float(i));
  float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  return c * b.rgb * pow(l / b.a, hdriCon - 1.0);
}
`;
export function hdriUniforms() {
  return { hdriTex: { value: null }, hdriP: { value: new THREE.Vector4(0, 0.1, 8, 0) }, hdriK: { value: new THREE.Vector4(1, 1, 1, 0) }, hdriB: { value: Array.from({ length: BANDS }, () => new THREE.Vector4(1, 1, 1, 1)) }, hdriCon: { value: 1 } };
}
export function bindHdri(U, id, tex, rot, tint, weight, fit) {
  const m = HDRIS[id];
  if (!m || !tex) { U.hdriK.value.w = 0; return false; }
  U.hdriTex.value = tex;
  U.hdriP.value.set(rot / TAU, m.C, m.R, m.kind === 'sky' ? 1 : 0);
  U.hdriK.value.set(tint[0], tint[1], tint[2], weight);
  const g = fit?.gains;
  for (let b = 0; b < BANDS; b++) g ? U.hdriB.value[b].set(g[b * 3], g[b * 3 + 1], g[b * 3 + 2], fit.means[b]) : U.hdriB.value[b].set(1, 1, 1, 1);
  U.hdriCon.value = g ? fit.contrast ?? 1 : 1;
  return true;
}

// ---------------------------------------------------------------- loading
function shrink(img, w, h) {
  let c = null;
  try { c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); } catch { return null; }
  const x = c.getContext('2d', { willReadFrequently: true }); if (!x) return null;
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
  const src = x.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h * 4), row = w * 4;
  for (let y = 0; y < h; y++) out.set(src.subarray(y * row, y * row + row), (h - 1 - y) * row);
  c.width = c.height = 1;
  const t = new THREE.DataTexture(out, w, h); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}

export function createHdri(R) {
  const cache = new Map(); let epoch = 0;
  const H = {
    current: null,
    get(id) { const e = cache.get(id); if (e) e.used = epoch; return e?.tex || null; },
    has(id) { return !id || !!cache.get(id)?.done; },
    load(id) {
      if (!id || !HDRIS[id] || !R.assets || !(R.q.hdri > 0)) return Promise.resolve(null);
      let e = cache.get(id);
      if (e) { e.used = epoch; return e.p; }
      const path = `assets/gfx/hdri/${id}.webp`;
      e = { tex: null, done: false, used: epoch };
      e.p = Promise.resolve().then(() => R.assets.texture(path, { srgb: false, repeat: true, aniso: 1 })).then(t => {
        forget(R.assets, 't', path);
        const img = t.image, max = R.q.hdri || 512;
        if (img && img.width > max && !img.data) { let s = null; try { s = shrink(img, max, Math.round((img.height * max) / img.width)); } catch { s = null; } if (s) { t.dispose(); t = s; } }
        t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 1; t.needsUpdate = true;
        if (cache.get(id) !== e) { t.dispose(); return null; }
        e.tex = t; return t;
      }).catch(err => { console.warn('gfx: hdri', id, err?.message || err); return null; }).finally(() => { e.done = true; });
      cache.set(id, e);
      return e.p;
    },
    // Everything a choice needs.
    needs(ch) { if (!ch) return []; const s = new Set([ch.id]); if (ch.sky && ch.background > 0) s.add(ch.sky); if (HDRIS[ch.id].city) s.add(HDRIS[ch.id].city); return [...s]; },
    ready(ch) { return !(R.q.hdri > 0) || !R.assets || H.needs(ch).every(H.has); },
    prepare(ch) { return Promise.all(H.needs(ch).map(H.load)); },
    trim(keep = 1, live = []) {
      epoch++;
      for (const ch of live) for (const id of H.needs(ch)) { const e = cache.get(id); if (e) e.used = epoch; }
      for (const [id, e] of cache) if (e.done && epoch - e.used > keep) { e.tex?.dispose(); cache.delete(id); }
    },
    info: () => (H.current ? { id: H.current.id, sky: H.current.sky, rot: +(H.current.rotNow || 0).toFixed(3), background: H.current.background } : null),
    stats: () => ({ hdris: cache.size }),
    dispose() { for (const e of cache.values()) e.tex?.dispose(); cache.clear(); },
  };
  return H;
}
