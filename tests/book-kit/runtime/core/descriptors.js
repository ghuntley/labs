// Backend-neutral descriptors for environments, looks, lights, probes and volumes.
// Both backends normalise their input here so the same descriptor means the same thing.
import * as THREE from '../three.js';
import { clamp } from './util.js';

// ------------------------------------------------------------------ values
const _c = new THREE.Color();

// Blackbody colour in linear RGB (Planckian locus, Kim et al.), brightest channel 1, 6500 K near white.
export function blackbody(k) {
  const T = clamp(k, 1667, 25000), t = 1e3 / T;
  const x = T <= 4000 ? -0.2661239 * t ** 3 - 0.2343589 * t ** 2 + 0.8776956 * t + 0.17991 : -3.0258469 * t ** 3 + 2.1070379 * t ** 2 + 0.2226347 * t + 0.24039;
  const y = T <= 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683 : T <= 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867 : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
  const X = x / y, Z = (1 - x - y) / y;
  // divided by the locus at 6500 K so that daylight is neutral
  const c = [(3.2406 * X - 1.5372 - 0.4986 * Z) / 1.0425, (-0.9689 * X + 1.8758 + 0.0415 * Z) / 0.9839, (0.0557 * X - 0.204 + 1.057 * Z) / 1.0352].map(v => Math.max(v, 0));
  const m = Math.max(...c); return c.map(v => v / m);
}
// Light colour for a colour temperature as an adapted eye sees it: warm sources keep their hue
// but lose part of the cast a raw blackbody has. `adapt` 0 gives the physical colour.
export function kelvin(k, adapt = 0.35) {
  if (adapt <= 0) return blackbody(k);
  const w = 1e6 / 6500, m = 1e6 / clamp(k, 1000, 25000); // shift along the locus, in mireds
  return blackbody(1e6 / (w + (m - w) * (1 - adapt))).map(v => Math.max(v, 0.03));
}

// Arrays and Color objects are linear. Numbers and strings are sRGB, as in three.js.
export function rgb(v, fallback = [1, 1, 1]) {
  if (v === undefined || v === null || v === false) return fallback && [...fallback];
  if (v.isColor) return [v.r, v.g, v.b];
  if (v.isVector3) return [v.x, v.y, v.z];
  if (typeof v === 'number' || typeof v === 'string') { _c.set(v); return [_c.r, _c.g, _c.b]; }
  if (v.kelvin || v.temp) return kelvin(v.kelvin || v.temp);
  if (v.hex !== undefined) return rgb(v.hex, fallback);
  if (v.length >= 3) return [+v[0], +v[1], +v[2]];
  if (v.r !== undefined) return [v.r, v.g, v.b];
  return fallback && [...fallback];
}
export const colorOf = (d, fallback) => (d.color !== undefined && d.color !== null ? rgb(d.color, fallback) : d.temp ? kelvin(d.temp) : [...fallback]);
export function vec(v, fallback = [0, 0, 0]) {
  if (!v) return fallback && [...fallback];
  if (v.azimuthDeg !== undefined || v.elevationDeg !== undefined) { const a = ((v.azimuthDeg || 0) * Math.PI) / 180, e = ((v.elevationDeg ?? 45) * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; }
  if (v.dir && !v.isVector3) return vec(v.dir, fallback);
  if (v.isVector3 || (v.x !== undefined && v.length === undefined)) return [v.x, v.y, v.z];
  return [+v[0], +v[1], +v[2]];
}
export function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
export function box(v) {
  if (!v) return null;
  if (v.isBox3) return [v.min.x, v.min.y, v.min.z, v.max.x, v.max.y, v.max.z];
  if (v.min && v.max) return [...vec(v.min), ...vec(v.max)];
  return Array.from(v).slice(0, 6);
}
export const isColorLike = v => typeof v === 'number' || Array.isArray(v) || ArrayBuffer.isView(v) || !!v?.isColor || (typeof v === 'string' && (v[0] === '#' || v in THREE.Color.NAMES));

const plain = v => v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
// Deep merge of plain objects. Arrays, textures and class instances are replaced whole.
export function merge(a, b) {
  const o = { ...a };
  if (!b) return o;
  for (const k in b) {
    if (b[k] === undefined) continue;
    o[k] = plain(o[k]) && plain(b[k]) ? merge(o[k], b[k]) : b[k];
  }
  return o;
}
// Blend two resolved descriptors. Numbers and numeric arrays interpolate; the rest switches midway.
export function mix(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && typeof a[0] === 'number' && typeof b[0] === 'number') return a.map((v, i) => v + (b[i] - v) * t);
  if (plain(a) && plain(b)) { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = k in a && k in b ? mix(a[k], b[k], t) : t < 0.5 ? a[k] : b[k]; return o; }
  return t < 0.5 ? a : b;
}

// ------------------------------------------------------------------ environment
// Sky colours are radiance. `sun` is the matching direct light.
export const SKIES = {
  clear:    { zenith: [0.2, 0.34, 0.7], horizon: [0.66, 0.74, 0.84], ground: [0.24, 0.2, 0.15], clouds: 0.3, glow: 1 },
  hazy:     { zenith: [0.36, 0.48, 0.72], horizon: [0.85, 0.86, 0.88], ground: [0.24, 0.22, 0.2], clouds: 0.15, glow: 1.4 },
  overcast: { zenith: [0.78, 0.82, 0.88], horizon: [0.6, 0.62, 0.65], ground: [0.16, 0.16, 0.15], clouds: 1, glow: 0.2 },
  golden:   { zenith: [0.2, 0.3, 0.52], horizon: [1.05, 0.78, 0.56], ground: [0.24, 0.19, 0.14], clouds: 0.35, glow: 1.6 },
  dusk:     { zenith: [0.05, 0.08, 0.2], horizon: [0.5, 0.28, 0.22], ground: [0.04, 0.035, 0.04], clouds: 0.3, glow: 1.2, stars: 0.2 },
  night:    { zenith: [0.012, 0.018, 0.04], horizon: [0.035, 0.045, 0.075], ground: [0.01, 0.01, 0.012], clouds: 0.15, glow: 0.4, stars: 1 },
  studio:   { zenith: [0.5, 0.5, 0.52], horizon: [0.32, 0.32, 0.33], ground: [0.12, 0.12, 0.12], clouds: 0, glow: 0, studio: true },
  space:    { zenith: [0.004, 0.005, 0.008], horizon: [0.004, 0.005, 0.008], ground: [0.004, 0.005, 0.008], clouds: 0, glow: 0, stars: 1 },
  storm:    { zenith: [0.3, 0.32, 0.36], horizon: [0.36, 0.38, 0.41], ground: [0.1, 0.1, 0.1], clouds: 1, glow: 0.1 },
  dawn:     { zenith: [0.16, 0.24, 0.48], horizon: [0.9, 0.62, 0.55], ground: [0.12, 0.1, 0.1], clouds: 0.3, glow: 1.3 },
  moonlit:  { zenith: [0.02, 0.03, 0.065], horizon: [0.06, 0.08, 0.13], ground: [0.015, 0.016, 0.02], clouds: 0.15, glow: 0.5, stars: 1 },
  none:     { zenith: [0, 0, 0], horizon: [0, 0, 0], ground: [0, 0, 0], clouds: 0, glow: 0 },
};

export const ENV_DEFAULT = {
  indoor: false, bounds: null, groundY: 0,
  sun: { dir: norm([0.4, 0.8, 0.45]), color: [1, 1, 1], intensity: 3, shadow: true, softness: 1, strength: 1, range: 80, cascades: 0, angularRadius: 0.0047 },
  sun2: null,
  sky: { type: 'clear' },
  hdri: null,
  background: 'sky',
  ambient: { sky: null, ground: null, intensity: 1, fill: 0 },
  reflections: { intensity: 1, auto: true, normalize: 1 },
  gi: { mode: 'off', intensity: 1, bounce: 1, bounds: null, probes: 0 },
  fog: { color: null, density: 0, height: 0, falloff: 0, start: 0, max: 0.95, sun: 1, aerial: 1 },
  volumetric: { density: 0, anisotropy: 0.6, sun: 1, lights: 1, ambient: 0.25, color: [1, 1, 1], noise: 0.3, distance: 60, height: 0, falloff: 0 },
  wind: [1, 0, 0.3], wet: 0, snow: 0, rain: 0, dust: 0, exposure: 0, look: null,
  glow: 1,                  // gain on emission of every lit material
  lights: [], probes: [], volumes: [], reflectors: [],
};

export const ENVIRONMENTS = {
  // Matches the values core/engine.js starts with, so demos written against the skeleton look the same.
  default: { ambient: { sky: [1.2, 1.4, 1.8], ground: [0.4, 0.35, 0.3] }, background: null },
  day: { sun: { dir: [0.45, 0.7, 0.4], temp: 5000, intensity: 5 }, sky: 'clear', fog: { density: 0.0015, falloff: 0.02 }, gi: 'auto' },
  golden: { sun: { dir: [-0.8, 0.2, -0.35], temp: 3600, intensity: 5 }, sky: 'golden', fog: { density: 0.002, falloff: 0.04, start: 10 }, volumetric: { density: 0.004 }, gi: 'auto', look: 'golden' },
  dusk: { sun: { dir: [-0.9, 0.08, -0.3], temp: 2400, intensity: 1.6 }, sky: 'dusk', fog: { density: 0.004, falloff: 0.04 }, gi: 'auto' },
  overcast: { sun: { dir: [0.3, 0.9, 0.2], color: [0.95, 0.97, 1], intensity: 0.8, softness: 4 }, sky: 'overcast', fog: { density: 0.004, falloff: 0.02 }, gi: 'auto', look: 'overcast' },
  night: { sun: { dir: [-0.4, 0.6, 0.3], color: [0.6, 0.72, 1], intensity: 0.25 }, sky: 'night', fog: { density: 0.004, falloff: 0.03 }, gi: 'auto', look: 'night' },
  studio: { sun: { dir: [0.6, 0.7, 0.6], temp: 5600, intensity: 2.6, softness: 2.5, range: 12 }, sky: 'studio', look: 'reference' },
  interior: { indoor: true, sun: false, sky: 'clear', ambient: { sky: [0.35, 0.33, 0.3], ground: [0.18, 0.16, 0.14] }, fog: { density: 0.006, aerial: 0 }, gi: 'auto' },
  space: { sun: { dir: [0.8, 0.3, 0.4], color: [1, 0.98, 0.95], intensity: 4, softness: 0.5 }, sky: 'space' },
};

const sub = (v, on, off = {}) => (v === undefined ? undefined : v === false || v === null || v === 0 ? off : v === true ? on : v);

// Accepts the flat sky state that nature publishes.
function fromSkyState(d) {
  if (!d || typeof d !== 'object' || !(d.source === 'nature' || d.sunDir || d.envMap)) return d;
  const o = { ...d };
  for (const k of ['source', 'sunDir', 'sunColor', 'sunIntensity', 'sunSizeDeg', 'suns', 'sky', 'ground', 'sh', 'envMap', 'envIntensity', 'exposure', 'ev', 'night', 'cloudCover', 'cloudShadow', 'version', 'fog']) delete o[k];
  if (d.sunDir || d.sunIntensity !== undefined) o.sun = { dir: d.sunDir, color: d.sunColor, intensity: d.sunIntensity, ...(d.sunSizeDeg ? { angularRadius: (d.sunSizeDeg * Math.PI) / 360 } : {}) };
  if (d.suns?.[1]) o.sun2 = d.suns[1];
  if (d.envMap || d.sh) o.sky = { texture: d.envMap || null, sh: d.sh, intensity: d.envIntensity ?? 1, external: true, clouds: d.cloudCover ?? 0, object: d.object || d.root };
  else if (Array.isArray(d.sky)) o.ambient = { sky: d.sky, ground: d.ground };
  if (d.fog) o.fog = { ...d.fog };
  if (typeof d.exposure === 'number') o.suggestedExposure = d.exposure;
  if (d.cloudShadow !== undefined) o.sunMask = d.cloudShadow;
  if (d.cloudCover !== undefined) o.cloud = d.cloudCover;
  return o;
}
export const isSkyState = d => !!d && typeof d === 'object' && (d.source === 'nature' || !!d.sunDir || !!d.envMap);

function canonEnv(d) {
  if (typeof d === 'string') d = { preset: d };
  d = { ...(fromSkyState(d) || {}) };
  if (d.interior !== undefined && d.indoor === undefined) d.indoor = d.interior;
  if (d.sun !== undefined) {
    if (!d.sun) d.sun = { intensity: 0 };
    else { d.sun = { ...d.sun }; if (d.sun.temp && d.sun.color === undefined) d.sun.color = kelvin(d.sun.temp); else if (d.sun.color !== undefined) d.sun.color = rgb(d.sun.color); if (d.sun.dir) d.sun.dir = norm(vec(d.sun.dir)); delete d.sun.temp; }
  }
  if (d.sun2) d.sun2 = { dir: norm(vec(d.sun2.dir, [0, 1, 0])), color: colorOf(d.sun2, [1, 1, 1]), intensity: d.sun2.intensity ?? 1 };
  if (d.sky !== undefined) {
    if (d.sky === false || d.sky === null) d.sky = { type: 'none' };
    else if (typeof d.sky === 'string' && SKIES[d.sky]) d.sky = { type: d.sky, reset: true };
    else if (isColorLike(d.sky)) { const c = rgb(d.sky); d.sky = { type: 'flat', zenith: c, horizon: c, ground: c, clouds: 0, glow: 0, reset: true }; }
    else if (d.sky.isTexture) d.sky = { texture: d.sky };
    else if (typeof d.sky === 'string') d.sky = { type: 'clear', reset: true };
    else { d.sky = { ...d.sky };
      if (d.sky.top && !d.sky.zenith) d.sky.zenith = d.sky.top;
      if (d.sky.preset && !d.sky.type) d.sky.type = SKIES[d.sky.preset] ? d.sky.preset : 'clear';
      if (d.sky.hdri && d.hdri === undefined) d.hdri = d.sky.hdri;
      if (d.sky.visible === false && d.background === undefined) d.background = null;
      delete d.sky.top; delete d.sky.preset; delete d.sky.hdri; for (const k of ['zenith', 'horizon', 'ground']) if (d.sky[k] !== undefined) d.sky[k] = rgb(d.sky[k]); if (d.sky.type) d.sky.reset = true; }
  }
  if (d.hdri !== undefined) d.hdri = !d.hdri ? null : typeof d.hdri === 'string' ? { src: d.hdri } : d.hdri.isTexture ? { texture: d.hdri } : d.hdri.rgb || d.hdri.width ? { data: d.hdri } : { ...d.hdri };
  if (d.background !== undefined && d.background !== 'sky' && d.background !== null && !d.background?.isTexture) d.background = rgb(d.background);
  if (typeof d.ambient === 'number') d.ambient = { intensity: d.ambient };
  else if (d.ambient === false) d.ambient = { intensity: 0 };
  else if (d.ambient) { d.ambient = { ...d.ambient }; for (const k of ['sky', 'ground']) if (d.ambient[k]) d.ambient[k] = rgb(d.ambient[k]); }
  if (typeof d.reflections === 'number') d.reflections = { intensity: d.reflections };
  else if (d.reflections === false) d.reflections = { intensity: 0, auto: false };
  if (d.gi !== undefined) {
    const g = d.gi;
    d.gi = !g || g === 'off' ? { mode: 'off' } : g === true || g === 'auto' ? { mode: 'auto' } : typeof g === 'number' ? { mode: 'auto', intensity: g }
      : g.sh ? { mode: 'volume', volume: g } : { mode: g.volume ? 'volume' : 'auto', ...g, bounds: box(g.bounds) };
  }
  if (d.fog !== undefined) {
    let f = sub(d.fog, { density: 0.004 }, { density: 0 });
    if (typeof f === 'number') f = { density: f };
    else if (isColorLike(f)) f = { color: rgb(f), density: 0.004 };
    else { f = { ...f }; if (f.color) f.color = rgb(f.color); if (f.heightM !== undefined) f.height = f.heightM; if (f.sunScatter !== undefined) f.sun = f.sunScatter; if (f.sunColor) f.sunColor = rgb(f.sunColor); }
    d.fog = f;
  }
  if (d.vol !== undefined && d.volumetric === undefined) d.volumetric = d.vol;
  delete d.vol;
  if (d.volumetric !== undefined) {
    let v = sub(d.volumetric, { density: 0.01 }, { density: 0 });
    if (typeof v === 'number') v = { density: v }; else { v = { ...v }; if (v.color) v.color = rgb(v.color); }
    d.volumetric = v;
  }
  if (d.bounds !== undefined) d.bounds = box(d.bounds);
  if (d.exposure === 'auto' || d.exposure === undefined && 'exposure' in d) delete d.exposure;
  if (typeof d.exposure === 'object' && d.exposure) { d.look = merge(canonLook(d.look || {}), { exposure: d.exposure }); delete d.exposure; }
  if (d.wind !== undefined) d.wind = typeof d.wind === 'number' ? [d.wind, 0, d.wind * 0.3] : vec(d.wind);
  return d;
}

function mergeEnv(a, b) {
  const o = merge(a, b);
  if (b.sky && (b.sky.reset || b.sky.texture || b.sky.data || b.sky.external)) o.sky = { ...(b.sky.external && a.sky?.external ? a.sky : {}), ...b.sky };
  if ('sunMask' in b) o.sunMask = b.sunMask;
  if (b.gi) o.gi = { ...ENV_DEFAULT.gi, ...(a.gi.mode === b.gi.mode ? a.gi : {}), ...b.gi };
  if ('hdri' in b) o.hdri = b.hdri;
  if ('look' in b) o.look = b.look;
  if (b.sun2 !== undefined) o.sun2 = b.sun2;
  // A new sky brings its own ambient unless the same descriptor fixes one.
  if (b.sky && (b.sky.reset || b.sky.texture || b.sky.data || b.sky.sh) && !b.ambient?.sky) o.ambient = { ...o.ambient, sky: null, ground: null };
  if (b.hdri && !b.ambient?.sky) o.ambient = { ...o.ambient, sky: null, ground: null };
  if (b.hdri && b.background === undefined) o.background = 'sky';
  if (b.sky && (b.sky.reset || b.sky.texture || b.sky.data || b.sky.object) && b.background === undefined) o.background = 'sky';
  return o;
}

export function resolveEnvironment(desc, base = null) {
  const d = canonEnv(desc);
  let o = base || merge({}, ENV_DEFAULT);
  if (!base) {
    const name = d.preset || (d.indoor && !d.sky && !d.hdri ? null : 'default');
    if (name) o = mergeEnv(o, canonEnv(ENVIRONMENTS[name] || ENVIRONMENTS.default));
    if (!name && d.indoor) o = mergeEnv(o, canonEnv({ fog: { aerial: 0 } }));
    o.preset = name || 'custom';
  } else if (d.preset) { o = mergeEnv(o, canonEnv(ENVIRONMENTS[d.preset] || {})); o.preset = d.preset; }
  o = mergeEnv(o, d);
  if (d.preset === undefined && base) o.preset = base.preset;
  const s = o.sky, t = SKIES[s.type] || SKIES.clear;
  o.sky = { type: 'clear', intensity: 1, rotation: 0, sunDisc: !t.studio && s.type !== 'none' && s.type !== 'flat', stars: 0, ...t, ...s };
  delete o.sky.reset;
  if (o.hdri) o.hdri = { rotation: 'auto', intensity: 1, background: !o.indoor, extractSun: true, normalize: true, ...o.hdri };
  o.sunGiven = !!(d.sun || (base && base.sunGiven) || (d.preset && ENVIRONMENTS[d.preset]?.sun));
  // Which sun fields were authored; the rest may come from an HDRI.
  const keys = d.sun ? Object.keys(d.sun).filter(k => d.sun[k] !== undefined) : [];
  o.sunKeys = d.preset && ENVIRONMENTS[d.preset]?.sun ? ['dir', 'color', 'intensity'] : [...new Set([...(base?.sunKeys || []), ...keys])];
  if (o.indoor && !base && !d.sun?.range) o.sun = { ...o.sun, range: 40 };
  if (o.indoor && !base && d.volumetric && d.volumetric.distance === undefined) o.volumetric = { ...o.volumetric, distance: 30 };
  return o;
}

// ------------------------------------------------------------------ looks
export const LOOK_DEFAULT = {
  exposure: { auto: true, bias: 0, key: 0.125, min: -2.5, max: 2.5, speedUp: 3, speedDown: 1.5, adapt: 0.75, subject: 0.6, fixed: 1, anchor: null,
    dim: 1, local: 0.7, levels: 0.8, balance: 0.3 },
  grade: { contrast: 1, toe: 0.8, shoulder: 0.25, saturation: 1, temperature: 0, tint: 0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadows: [1, 1, 1], highlights: [1, 1, 1],
    vibrance: 0, skinProtect: 0.5, bleach: 0, mono: null, monoAmount: 0, lut: null, strength: 1 },
  bloom: { strength: 0.05, threshold: 1, radius: 0.7 },
  dof: { enabled: true, strength: 1, near: 1, far: 1 },
  motionBlur: 0, vignette: 0.12, grain: 0.012, sharpen: 0.35, aberration: 0,
  ao: 1, contact: 1, ssr: 1, ssgi: 0, bounce: 1,
  character: { rim: 0.3, fill: 0.15, limit: 1, closeUp: 0.5 },
};

export const LOOKS = {
  neutral: {},
  reference: { exposure: { auto: false, local: 0, levels: 0, balance: 0 }, grade: { toe: 0, shoulder: 0 }, vignette: 0, grain: 0, bloom: { strength: 0.03 }, character: { rim: 0, fill: 0, limit: 0 } },
  // Matched to photographers' renderings of measured scenes: brighter, open shadows, gentler contrast.
  photo: { exposure: { key: 0.16, dim: 0.5, local: 1, levels: 0.3, balance: 0.5 }, grade: { contrast: 0.92, saturation: 0.95, toe: 1, skinProtect: 0.7 }, vignette: 0.08, grain: 0.008 },
  filmic: { grade: { contrast: 1.06, saturation: 0.97, vibrance: 0.1, shadows: [0.98, 1.0, 1.03], highlights: [1.03, 1.0, 0.96], bleach: 0.1 }, vignette: 0.18 },
  warm: { exposure: { key: 0.115, balance: 0.2 }, grade: { contrast: 1.05, temperature: 0.15, saturation: 0.98, shadows: [1.02, 0.99, 0.97], highlights: [1.04, 1.0, 0.94] }, vignette: 0.18 },
  cold: { exposure: { balance: 0.15 }, grade: { contrast: 1.06, temperature: -0.3, saturation: 0.85, shadows: [0.92, 0.99, 1.1] } },
  golden: { exposure: { balance: 0.1 }, grade: { contrast: 1.06, temperature: 0.12, vibrance: 0.15, shadows: [0.97, 0.97, 1.06], highlights: [1.06, 1.0, 0.92] }, bloom: { strength: 0.07 } },
  overcast: { exposure: { key: 0.145, levels: 0.5 }, grade: { contrast: 1.04, saturation: 0.82, temperature: -0.1, shadows: [0.97, 1.0, 1.03] } },
  night: { exposure: { key: 0.065, dim: 0.5, min: -2, max: 3, balance: 0.15 }, grade: { contrast: 1.05, saturation: 0.88, temperature: -0.2, shadows: [0.9, 0.98, 1.14] }, bloom: { strength: 0.08 }, vignette: 0.2 },
  moonlit: { exposure: { key: 0.055, dim: 0.5, min: -2, max: 3.5, balance: 0 }, grade: { saturation: 0.6, temperature: -0.45, shadows: [0.88, 0.97, 1.18], skinProtect: 0.2 } },
  neon: { exposure: { key: 0.075, dim: 0.5, min: -2, max: 3, balance: 0 }, grade: { contrast: 1.1, saturation: 1.12, shadows: [0.92, 0.98, 1.14], highlights: [1.05, 0.97, 1.03] }, bloom: { strength: 0.1, threshold: 0.8 } },
  bleach: { grade: { contrast: 1.18, saturation: 0.6, bleach: 0.4 }, grain: 0.025 },
  horror: { exposure: { key: 0.07, dim: 0.5, min: -2, max: 2.5, balance: 0.1 }, grade: { contrast: 1.12, toe: 0.3, saturation: 0.7, tint: -0.1, shadows: [0.93, 1.03, 1.02] }, vignette: 0.3, grain: 0.03 },
  vintage: { exposure: { levels: 0.4 }, grade: { contrast: 0.94, saturation: 0.85, temperature: 0.2, lift: [0.02, 0.018, 0.012], shadows: [1.0, 1.02, 0.96], highlights: [1.05, 1.0, 0.9] }, grain: 0.035, vignette: 0.25 },
  vivid: { grade: { contrast: 1.08, saturation: 1.12, vibrance: 0.25 } },
  desert: { exposure: { key: 0.155, balance: 0.15 }, grade: { contrast: 1.06, temperature: 0.2, saturation: 0.95, highlights: [1.04, 1.0, 0.94], bleach: 0.2 } },
  arctic: { exposure: { key: 0.18, levels: 0.4 }, grade: { contrast: 1.03, temperature: -0.2, saturation: 0.9, shadows: [0.93, 0.99, 1.1] } },
};

const tri = v => (typeof v === 'number' ? [v, v, v] : rgb(v));
function canonLook(d) {
  if (typeof d === 'string') return { preset: d };
  d = { ...(d || {}) };
  if (typeof d.exposure === 'number') d.exposure = { bias: d.exposure };
  else if (d.exposure === false) d.exposure = { auto: false };
  if (typeof d.grade === 'string') d.grade = { ...(LOOKS[d.grade]?.grade || {}) };
  if (d.grade) {
    const g = (d.grade = { ...d.grade });
    if (g.sat !== undefined) { g.saturation = g.sat; delete g.sat; }
    for (const k of ['lift', 'gamma', 'gain', 'shadows', 'highlights']) if (g[k] !== undefined) g[k] = tri(g[k]);
    if (g.mono) { g.mono = rgb(g.mono); g.monoAmount ??= 1; }
  }
  for (const k of ['contrast', 'saturation']) if (d[k] !== undefined) { d.grade = { ...d.grade, [k]: d[k] }; delete d[k]; }
  if (typeof d.bloom === 'number') d.bloom = { strength: d.bloom }; else if (d.bloom === false) d.bloom = { strength: 0 };
  if (typeof d.dof === 'number') d.dof = { enabled: d.dof > 0, strength: d.dof }; else if (typeof d.dof === 'boolean') d.dof = { enabled: d.dof };
  if (d.motionBlur === true) d.motionBlur = 0.5; if (d.motionBlur === false) d.motionBlur = 0;
  if (d.ssgi === true) d.ssgi = 1;
  for (const k of ['ao', 'contact', 'ssr', 'ssgi', 'bounce']) if (d[k] === false) d[k] = 0;
  if (d.character === false) d.character = { rim: 0, fill: 0, limit: 0 };
  return d;
}
export function resolveLook(desc, base = null) {
  const d = canonLook(desc);
  let o = base || merge({}, LOOK_DEFAULT);
  if (!base || d.preset) { const name = LOOKS[d.preset] ? d.preset : 'neutral'; o = merge(merge({}, LOOK_DEFAULT), canonLook(LOOKS[name])); o.preset = name; }
  const lut = d.grade && 'lut' in d.grade ? d.grade.lut : o.grade.lut;
  o = merge(o, d); o.preset = LOOKS[d.preset] ? d.preset : o.preset || 'neutral';
  o.grade = { ...o.grade, lut };
  return o;
}

// ------------------------------------------------------------------ lights
export const LIGHT_TYPES = { point: 1, spot: 2, tube: 3, area: 3, rect: 3 };

export function resolveLight(d = {}) {
  let type = d.type || (d.target || d.angle ? 'spot' : d.size ? 'area' : d.length || d.to ? 'tube' : 'point');
  if (type === 'rect') type = 'area';
  if (!LIGHT_TYPES[type]) type = 'point';
  let pos = vec(d.pos || d.position), length = d.length ?? 1, axis = norm(vec(d.axis, [1, 0, 0]));
  if (d.to && type === 'tube') { const t = vec(d.to), a = t.map((v, i) => v - pos[i]); length = Math.hypot(...a); axis = norm(a); pos = pos.map((v, i) => (v + t[i]) / 2); }
  let dir = d.target ? norm(vec(d.target).map((v, i) => v - pos[i])) : norm(vec(d.dir || d.direction, [0, -1, 0]));
  const size = d.size ? (typeof d.size === 'number' ? [d.size, d.size] : [d.size[0], d.size[1] ?? d.size[0]]) : [1, 1];
  const intensity = d.intensity ?? (type === 'area' ? 5 : 10);
  // Area intensity is radiance, as with THREE.RectAreaLight; `power` converts it to on-axis intensity.
  const power = type === 'area' && d.units !== 'candela' ? size[0] * size[1] : 1;
  const range = d.range || d.distance || clamp(Math.sqrt(Math.max(intensity * power, 0.01) / 0.08), 2, 40);
  const angle = clamp(d.angle ?? 0.6, 0.02, 1.55);
  return {
    id: d.id || '', type, pos, dir, color: colorOf(d, [1, 1, 1]), intensity, range, power, fx: !!d.fx,
    radius: d.radius ?? (type === 'area' ? Math.sqrt(size[0] * size[1]) * 0.4 : 0.05),
    angle, penumbra: clamp(d.penumbra ?? 0.4), length, axis, size, units: d.units,
    decay: d.decay ?? 2, shadow: d.shadow ?? d.castShadow ?? false, baked: d.baked ?? d.mode === 'baked',
    specular: d.specular ?? 1, diffuse: d.diffuse ?? 1, volumetric: d.volumetric === false ? 0 : d.volumetric === true ? 1 : d.volumetric ?? 1, bounce: d.bounce ?? 1,
    priority: d.priority ?? 1, only: d.only || null, flicker: d.flicker || null, rate: d.rate ?? 1,
    follow: d.follow || d.attach || null, offset: vec(d.offset), enabled: d.enabled ?? d.visible ?? true, near: d.near ?? 0,
  };
}

// ------------------------------------------------------------------ probes, reflectors, volumes
function boxFrom(d) {
  if (d.box || d.bounds) return box(d.box || d.bounds);
  if (d.size && d.pos) { const p = vec(d.pos), s = typeof d.size === 'number' ? [d.size, d.size, d.size] : vec(d.size); return [p[0] - s[0] / 2, p[1] - s[1] / 2, p[2] - s[2] / 2, p[0] + s[0] / 2, p[1] + s[1] / 2, p[2] + s[2] / 2]; }
  return null;
}
const centre = b => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];

export function resolveProbe(d = {}) {
  const b = boxFrom(d);
  return { pos: d.pos ? vec(d.pos) : b ? centre(b) : [0, 1.6, 0], box: b, blend: d.blend ?? 0.5, intensity: d.intensity ?? 1, priority: d.priority ?? 0,
    radius: d.radius ?? 20, data: d.data || null, texture: d.texture || null, project: d.project ?? !!b };
}

export function resolveReflector(d = {}) {
  if (d.isObject3D) d = { mesh: d };
  const n = norm(vec(d.normal, [0, 1, 0]));
  return { mesh: d.mesh || null, pos: d.pos ? vec(d.pos) : [0, d.y ?? 0, 0], normal: n, size: d.size || null, strength: d.strength ?? 1,
    distortion: d.distortion ?? 1, stretch: d.stretch ?? 1, blur: d.blur ?? 1, tolerance: d.tolerance ?? 0.15, priority: d.priority ?? 0, fixed: !!(d.pos || d.y !== undefined) };
}

export function resolveVolume(d = {}) {
  const type = d.type === 'shaft' || d.type === 'cone' || d.type === 'beam' ? 'shaft' : 'fog';
  if (type === 'shaft') {
    const pos = vec(d.pos), t = d.target ? vec(d.target).map((v, i) => v - pos[i]) : null;
    const size = d.size ? (typeof d.size === 'number' ? [d.size, d.size] : [d.size[0], d.size[1] ?? d.size[0]]) : [(d.radius ?? 0.5) * 2, (d.radius ?? 0.5) * 2];
    return { type, pos, dir: t ? norm(t) : norm(vec(d.dir, [0, -1, 0])), length: d.length ?? (t ? Math.hypot(...t) : 6), size, round: d.round ?? (!d.size || d.type === 'cone'),
      spread: d.spread ?? (d.type === 'cone' ? 0.3 : 0), color: colorOf(d, [1, 0.95, 0.85]), intensity: d.intensity ?? 1, softness: d.softness ?? 0.5, sun: !!d.sun, noise: d.noise ?? 0.3 };
  }
  let b = boxFrom(d); const sphere = !b || d.shape === 'sphere' || d.type === 'sphere';
  const pos = d.pos ? vec(d.pos) : b ? centre(b) : [0, 0, 0], r = d.radius ?? 3;
  if (!b) b = [pos[0] - r, pos[1] - r, pos[2] - r, pos[0] + r, pos[1] + r, pos[2] + r];
  return { type, sphere, pos: centre(b), box: b, density: d.density ?? 0.1, color: colorOf(d, [1, 1, 1]), emissive: rgb(d.emissive, [0, 0, 0]),
    noise: d.noise ?? 0.4, falloff: d.falloff ?? 0.4, wind: d.wind ? vec(d.wind) : null };
}

// ------------------------------------------------------------------ bake
export const BAKE_ENCODINGS = { linear: 0, sqrt: 1, log: 2, rgbm: 3 };
export function resolveBake(b) {
  if (!b) return null;
  if (b === true) b = { vertex: true };
  if (b.isTexture) b = { map: b };
  return { map: b.map || null, dirMap: b.dirMap || null, encoding: BAKE_ENCODINGS[b.encoding || 'linear'] ?? 0, scale: b.scale ?? 1, channel: b.channel ?? 1,
    vertex: !!b.vertex || !b.map, hasDir: b.vertex || !b.map ? b.hasDir ?? true : !!b.dirMap, hasSun: !!b.hasSun || !!b.sunMap, sunMap: b.sunMap || null, ao: b.ao ?? 0.5, intensity: b.intensity ?? 1 };
}
export function decodeBake(c, encoding, scale = 1, a = 1) {
  const e = typeof encoding === 'string' ? BAKE_ENCODINGS[encoding] : encoding;
  return (e === 1 ? c * c : e === 2 ? (Math.pow(2, c * 14) - 1) / 256 : e === 3 ? c * a : c) * scale;
}
