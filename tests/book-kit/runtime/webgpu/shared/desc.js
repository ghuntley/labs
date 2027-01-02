// Backend-neutral descriptor normalisation and presets, following render's API v1.
// Stands in for core/descriptors.js until that module is merged.
import * as THREE from '../../three.js';

const _c = new THREE.Color();
export const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v) && !v.isColor && !v.isVector3 && !v.isVector2 && !v.isTexture && !v.isObject3D && !v.isBox3 && !v.isMatrix4;

export function kelvin(k) {
  const t = Math.min(40000, Math.max(1000, k)) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const s = x => { x = Math.min(255, Math.max(0, x)) / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const c = [s(r), s(g), s(b)], m = Math.max(...c);
  return c.map(x => x / m);
}

// -> linear [r,g,b]
export function rgb(v, d = [1, 1, 1]) {
  if (v === undefined || v === null) return d ? [...d] : null;
  if (v.isColor) return [v.r, v.g, v.b];
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return [v[0], v[1], v[2]];
  if (v.isVector3) return [v.x, v.y, v.z];
  if (typeof v === 'object') return v.kelvin || v.temp ? kelvin(v.kelvin || v.temp) : d ? [...d] : null;
  _c.set(v); return [_c.r, _c.g, _c.b];
}
export const color = (v, d) => new THREE.Color().setRGB(...rgb(v, d));
export const isColorLike = v => typeof v === 'number' || (typeof v === 'string' && (v[0] === '#' || v.startsWith('rgb') || v.startsWith('hsl'))) || Array.isArray(v) || !!v?.isColor || !!v?.kelvin;

export function vec(v, d = [0, 0, 0]) {
  if (v === undefined || v === null) return d ? [...d] : null;
  if (typeof v === 'number') return [v, v, v];
  if (v.isVector3) return [v.x, v.y, v.z];
  if (v.isObject3D) return v.getWorldPosition(new THREE.Vector3()).toArray();
  if (v.azimuthDeg !== undefined || v.elevationDeg !== undefined) { const a = (v.azimuthDeg || 0) * Math.PI / 180, e = (v.elevationDeg ?? 45) * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; }
  if (v.x !== undefined) return [v.x, v.y, v.z];
  return [v[0], v[1], v[2]];
}
export const v3 = (v, d) => new THREE.Vector3(...vec(v, d));
export const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export function box(b) {
  if (!b) return null;
  if (b.isBox3) return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
  if (b.min && b.max) return [...vec(b.min), ...vec(b.max)];
  return Array.from(b).slice(0, 6);
}

export function merge(a, b) {
  if (b === undefined) return a;
  if (!isObj(a) || !isObj(b)) return b;
  const o = { ...a };
  for (const k in b) if (b[k] !== undefined) o[k] = isObj(a[k]) && isObj(b[k]) ? merge(a[k], b[k]) : b[k];
  return o;
}

// ---------- skies and environments ----------
// Radiance values. Sun intensity is irradiance.
export const SKIES = {
  clear:    { zenith: [0.16, 0.30, 0.62], horizon: [0.62, 0.72, 0.86], ground: [0.16, 0.14, 0.12], glow: 0.5, clouds: 0.25 },
  hazy:     { zenith: [0.36, 0.46, 0.62], horizon: [0.85, 0.86, 0.88], ground: [0.18, 0.16, 0.14], glow: 0.9, clouds: 0.3 },
  overcast: { zenith: [0.95, 0.98, 1.04], horizon: [0.62, 0.64, 0.67], ground: [0.14, 0.14, 0.13], glow: 0.1, clouds: 1 },
  golden:   { zenith: [0.14, 0.22, 0.42], horizon: [1.05, 0.66, 0.40], ground: [0.14, 0.10, 0.07], glow: 1.4, clouds: 0.3 },
  dusk:     { zenith: [0.05, 0.08, 0.20], horizon: [0.55, 0.28, 0.22], ground: [0.04, 0.035, 0.04], glow: 1.2, clouds: 0.3, stars: 0.2 },
  night:    { zenith: [0.012, 0.018, 0.04], horizon: [0.04, 0.05, 0.08], ground: [0.008, 0.008, 0.01], glow: 0.3, clouds: 0.1, stars: 1 },
  studio:   { zenith: [0.55, 0.55, 0.56], horizon: [0.42, 0.42, 0.42], ground: [0.12, 0.12, 0.12], glow: 0, clouds: 0, sunDisc: false },
  none:     { zenith: [0, 0, 0], horizon: [0, 0, 0], ground: [0, 0, 0], glow: 0, clouds: 0, sunDisc: false },
};
SKIES.dawn = SKIES.golden; SKIES.moonlit = SKIES.night; SKIES.storm = { ...SKIES.overcast, zenith: [0.4, 0.43, 0.48], horizon: [0.3, 0.32, 0.35] };

export const ENVS = {
  default:  { sun: { dir: [0.4, 0.8, 0.45], color: [1, 1, 1], intensity: 3 }, sky: 'clear', ambient: { sky: [1.2, 1.4, 1.8], ground: [0.4, 0.35, 0.3] }, background: null },
  day:      { sun: { dir: [0.45, 0.75, 0.4], temp: 5800, intensity: 4 }, sky: 'clear', fog: { density: 0.0006, falloff: 0.01 } },
  golden:   { sun: { dir: [0.8, 0.2, 0.4], temp: 3200, intensity: 3.5 }, sky: 'golden', fog: { density: 0.0015, falloff: 0.02 }, volumetric: { density: 0.004 } },
  dusk:     { sun: { dir: [0.9, 0.08, 0.3], temp: 2400, intensity: 1.2 }, sky: 'dusk', fog: { density: 0.002, falloff: 0.02 } },
  overcast: { sun: { dir: [0.3, 0.9, 0.3], temp: 6500, intensity: 0.6, softness: 4 }, sky: 'overcast', fog: { density: 0.003, falloff: 0.015 } },
  night:    { sun: { dir: [-0.4, 0.6, 0.5], color: [0.6, 0.72, 1], intensity: 0.25 }, sky: 'night', fog: { density: 0.002, falloff: 0.02 } },
  studio:   { sun: { dir: [0.5, 0.8, 0.6], color: [1, 0.98, 0.95], intensity: 2.5, softness: 3 }, sky: 'studio', background: [0.18, 0.18, 0.19] },
  interior: { indoor: true, sun: { dir: [0.6, 0.55, 0.35], temp: 5200, intensity: 4 }, sky: 'clear', volumetric: { density: 0.006, distance: 30, ambient: 0.5, lights: 0.6 } },
  space:    { sun: { dir: [0.7, 0.3, 0.5], color: [1, 0.98, 0.96], intensity: 4 }, sky: { type: 'none', stars: 1 }, ambient: { sky: [0.02, 0.022, 0.03], ground: [0.01, 0.01, 0.012] }, gi: false },
};

function skyOf(s) {
  if (s === undefined) s = 'clear';
  if (s === false || s === null) s = 'none';
  if (isColorLike(s)) { const c = rgb(s); return { ...SKIES.none, type: 'color', zenith: c, horizon: c, ground: c.map(x => x * 0.4), intensity: 1, rotation: 0 }; }
  const o = typeof s === 'string' ? { type: s } : s, type = o.type || o.preset || 'clear', b = SKIES[type] || SKIES.clear;
  const out = { type, sunDisc: true, stars: 0, intensity: 1, rotation: 0, ...b, ...o };
  for (const k of ['zenith', 'horizon', 'ground']) out[k] = rgb(out[k]);
  if (o.top && !o.zenith) out.zenith = rgb(o.top);
  if (o.tint) { const t = rgb(o.tint); for (const k of ['zenith', 'horizon', 'ground']) out[k] = out[k].map((x, i) => x * t[i]); }
  return out;
}

export function fogOf(f) {
  if (!f) return { color: null, density: 0, height: 0, falloff: 0.02, start: 0, max: 0.95, sun: 1, aerial: 1 };
  const o = typeof f === 'number' ? { density: f } : f;
  return { density: 0.002, height: o.heightM ?? 0, falloff: 0.02, start: 0, max: 0.95, sun: 1, aerial: o.color ? 0.3 : 1, ...o, color: o.color ? rgb(o.color) : null };
}
export function volOf(v) {
  if (!v) return { density: 0, anisotropy: 0.6, sun: 1, lights: 1, ambient: 1, color: [1, 1, 1], noise: 0.3, distance: 60, height: 0, falloff: 0 };
  const o = v === true ? {} : typeof v === 'number' ? { density: v } : v;
  return { density: 0.01, anisotropy: 0.6, sun: 1, lights: 1, ambient: 1, noise: 0.3, distance: 60, height: 0, falloff: 0, ...o, color: rgb(o.color) };
}
function sunOf(s, d = {}) {
  if (s === false || s === null) return { dir: [0, 1, 0], color: [0, 0, 0], intensity: 0, shadow: false, softness: 1, strength: 1, range: 80, angularRadius: 0.0047, off: true };
  const o = { ...d, ...s };
  const c = s?.color !== undefined ? rgb(s.color) : s?.temp ? kelvin(s.temp) : o.color !== undefined ? rgb(o.color) : o.temp ? kelvin(o.temp) : [1, 1, 1];
  return { intensity: 3, shadow: true, softness: 1, strength: 1, range: 80, angularRadius: 0.0047, ...o, dir: norm(vec(o.dir, [0.4, 0.8, 0.45])), color: c };
}

// Accepts the looser shapes nature and build emit.
function adaptEnv(d) {
  if (d.sunDir || d.envMap || d.sunIntensity !== undefined) {
    d = { ...d };
    if (!d.sun && (d.sunDir || d.sunIntensity !== undefined)) d.sun = { dir: d.sunDir, color: d.sunColor, intensity: d.sunIntensity };
    if (Array.isArray(d.sky)) { d.ambient = { sky: d.sky, ground: d.ground }; d.sky = d.envMap ? { texture: d.envMap, sh: d.sh, intensity: d.envIntensity ?? 1 } : 'clear'; }
    else if (d.envMap && !d.sky) d.sky = { texture: d.envMap, sh: d.sh, intensity: d.envIntensity ?? 1 };
    if (d.source === 'nature') { d.background ??= null; delete d.exposure; }
  }
  return d;
}

export function rawEnv(d) {
  if (d === undefined || d === null) d = 'default';
  if (typeof d === 'string') d = { preset: d };
  d = adaptEnv(d);
  const name = d.preset || (Object.keys(d).length ? 'day' : 'default'), base = ENVS[name] || ENVS.day;
  const out = merge({ ...base, preset: name }, d);
  if (d.sun && (d.sun.color !== undefined) && base.sun?.temp) { out.sun = { ...out.sun }; delete out.sun.temp; }
  if (d.sky !== undefined && !d.ambient) delete out.ambient;
  if (d.sky !== undefined && d.background === undefined && name === 'default') delete out.background;
  if (isObj(d.sky) && (d.sky.texture || d.sky.data)) out.sky = d.sky;
  return out;
}

export function resolveEnv(raw) {
  const e = { ...raw };
  e.indoor = !!raw.indoor; e.bounds = box(raw.bounds); e.groundY = raw.groundY ?? (e.bounds ? e.bounds[1] : 0);
  e.sun = sunOf(raw.sun); e.sun2 = raw.sun2 ? sunOf(raw.sun2) : null;
  e.sky = skyOf(raw.sky);
  if (raw.hdri) { const h = typeof raw.hdri === 'string' ? { src: raw.hdri } : raw.hdri; e.hdri = { rotation: 'auto', intensity: 1, background: true, extractSun: true, normalize: true, ...h }; }
  e.background = raw.background === undefined ? 'sky' : raw.background === 'sky' || raw.background === null ? raw.background : rgb(raw.background);
  e.ambient = raw.ambient ? { intensity: 1, fill: 0, ...raw.ambient, sky: rgb(raw.ambient.sky, null), ground: rgb(raw.ambient.ground, null) } : { intensity: 1, fill: 0, sky: null, ground: null };
  e.reflections = { intensity: 1, auto: true, normalize: 1, ...(raw.reflections || {}) };
  e.gi = raw.gi === undefined || raw.gi === 'auto' || raw.gi === true ? { auto: true, intensity: 1, bounce: 1 } : raw.gi === false ? null : raw.gi.sh ? { volume: raw.gi, intensity: 1 } : { auto: true, intensity: 1, bounce: 1, ...raw.gi };
  e.fog = fogOf(raw.fog); e.volumetric = volOf(raw.volumetric);
  e.wind = vec(raw.wind, [1, 0, 0.3]); e.wet = raw.wet || 0; e.snow = raw.snow || 0; e.rain = raw.rain || 0; e.exposure = raw.exposure || 0;
  for (const k of ['lights', 'probes', 'volumes', 'reflectors']) e[k] = raw[k] || [];
  return e;
}

// ---------- lights ----------
export function resolveLight(d = {}) {
  let type = d.type || (d.angle !== undefined && (d.dir || d.target) ? 'spot' : 'point');
  if (type === 'rect') type = 'area';
  const pos = vec(d.pos ?? d.position, [0, 2, 0]);
  let dir = d.target ? vec(d.target).map((x, i) => x - pos[i]) : vec(d.dir ?? d.direction, [0, -1, 0]);
  dir = norm(dir);
  const intensity = d.intensity ?? 10;
  const c = d.color !== undefined ? rgb(d.color) : d.temp || d.kelvin ? kelvin(d.temp || d.kelvin) : [1, 1, 1];
  let length = d.length ?? 1, axis = norm(vec(d.axis, [1, 0, 0]));
  if (d.to) { const t = vec(d.to), a = t.map((x, i) => x - pos[i]); length = Math.hypot(...a); axis = norm(a); for (let i = 0; i < 3; i++) pos[i] += a[i] / 2; type = 'tube'; }
  const size = d.size ? [d.size[0] ?? d.size.x, d.size[1] ?? d.size.y] : [1, 0.5];
  const power = type === 'area' ? intensity * size[0] * size[1] : intensity;
  const range = d.range ?? d.distance ?? Math.min(80, Math.max(1.5, Math.sqrt(Math.max(power, 0.01) / 0.03)));
  return {
    specular: 1, diffuse: 1, volumetric: 1, bounce: 1, priority: 1, only: null, flicker: null, follow: null, id: '',
    radius: 0.05, angle: 0.6, penumbra: 0.4, decay: 2, shadow: false, baked: d.mode === 'baked', enabled: true, ...d,
    type, pos, dir, color: c, intensity, range, length, axis, size, offset: vec(d.offset), up: d.up ? vec(d.up) : null,
  };
}

// ---------- looks ----------
const LOOK = {
  exposure: { auto: true, bias: 0, key: 0.18, min: -3, max: 3, speedUp: 3, speedDown: 1.5, adapt: 0.85, subject: 0.6, fixed: 1 },
  grade: { contrast: 1, saturation: 1, temperature: 0, tint: 0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadows: [1, 1, 1], highlights: [1, 1, 1], vibrance: 0, skinProtect: 0.5, bleach: 0, mono: null, monoAmount: 0, lut: null, strength: 1 },
  bloom: { strength: 0.04, threshold: 1, radius: 0.7 }, dof: { enabled: true, strength: 1 },
  motionBlur: 0, vignette: 0.15, grain: 0.02, sharpen: 0.3, aberration: 0, ao: 1, contact: 1, ssr: 1, ssgi: 0, bounce: 1,
  character: { rim: 0.3, fill: 0.15, limit: 1 },
};
const G = (grade, rest = {}) => ({ grade, ...rest });
export const LOOKS = {
  neutral: {},
  reference: { exposure: { auto: false, fixed: 1 }, vignette: 0, grain: 0, bloom: { strength: 0 } },
  filmic: G({ contrast: 1.08, saturation: 0.95, shadows: [0.96, 1.0, 1.05], highlights: [1.04, 1.0, 0.96] }),
  warm: G({ temperature: 0.25, contrast: 1.04, saturation: 1.03 }),
  cold: G({ temperature: -0.3, contrast: 1.05, saturation: 0.9 }),
  golden: G({ temperature: 0.35, contrast: 1.06, saturation: 1.08, highlights: [1.06, 1.0, 0.92] }, { bloom: { strength: 0.06 } }),
  overcast: G({ contrast: 0.95, saturation: 0.85, temperature: -0.08 }),
  night: G({ temperature: -0.2, saturation: 0.85, contrast: 1.08, shadows: [0.92, 0.98, 1.1] }, { exposure: { bias: -1 } }),
  neon: G({ contrast: 1.12, saturation: 1.15, vibrance: 0.2, shadows: [0.95, 0.95, 1.1] }, { bloom: { strength: 0.08 }, exposure: { bias: -0.5 } }),
  bleach: G({ bleach: 0.6, contrast: 1.15, saturation: 0.7 }),
  horror: G({ contrast: 1.15, saturation: 0.65, tint: -0.1, shadows: [0.92, 1.02, 1.0] }, { vignette: 0.35, grain: 0.05, exposure: { bias: -0.7 } }),
  vintage: G({ contrast: 0.95, saturation: 0.8, temperature: 0.3, lift: [0.03, 0.025, 0.02] }, { grain: 0.05, vignette: 0.3 }),
  vivid: G({ contrast: 1.08, saturation: 1.2, vibrance: 0.25 }),
  moonlit: G({ temperature: -0.45, saturation: 0.6, shadows: [0.9, 0.97, 1.12] }, { exposure: { bias: -1.2 } }),
  desert: G({ temperature: 0.3, contrast: 1.1, saturation: 0.95, highlights: [1.05, 1.0, 0.9] }),
  arctic: G({ temperature: -0.25, contrast: 1.02, saturation: 0.85, highlights: [0.98, 1.0, 1.03] }),
};
export function rawLook(d) {
  if (!d) d = 'neutral';
  if (typeof d === 'string') d = { preset: d };
  const name = LOOKS[d.preset] ? d.preset : 'neutral';
  return merge(merge(LOOK, LOOKS[name]), { ...d, preset: name });
}
