// Looks: lighting defaults, atmosphere, grade and lens per LOOKS id. Pure data.
// Colours are sRGB hex. Intensities use three.js units (a sun of ~3 is daylight).
//
// sun.dir points TOWARD the light. key: target scene luminance for auto exposure (linear, 0.18 = mid grey).
// ev: [min, max] stops auto exposure may move. exposure: fixed compensation in stops.

const BASE = {
  interior: false,
  sky: 'overcast',
  sun: { dir: [0.45, 0.75, 0.35], color: '#ffffff', intensity: 2.5, soft: 1, shadow: 1 },
  ambient: { sky: '#b8c4c8', ground: '#4a4640', intensity: 0.6 },
  envI: 1,                       // reflection probe strength
  fog: { color: '#8a9490', density: 0.002, height: 0, falloff: 0.05, start: 0, max: 1, sun: 0.3 },
  vol: { density: 0, aniso: 0.6, ambient: 0.1, sun: 1, lights: 1, noise: 0.4, dist: 60 },
  exposure: 0, key: 0.13, ev: [-2, 2.5],
  grade: { from: null, strength: 0.6, contrast: 1, sat: 1 },
  bloom: 0.05, bloomThreshold: 1.4, halation: 0.12, halationColor: '#ff5a30',
  vignette: 0.3, grain: 0.028, aberration: 0.25, distortion: 0.02, sharpen: 0.25,
  ao: 1, gi: 1, bounce: 1,
  fill: { key: 0.35, rim: 0.5, color: '#ffffff', rimColor: '#cfe8ff' },
  wet: 0, rain: 0, windows: 0.15, windowGlow: 1, practical: 1, lightmap: 1,
  autoLight: { color: '#fff1dc', intensity: 1, spacing: 6 },
  code: 0, pulse: 0, lightning: 0, refl: 1, ssr: 1,
  hdri: false,                   // photographed environment (hdri.js)
};

const L = (o) => o;
const NIGHT = { windows: 0.3, windowGlow: 1.6, key: 0.06, ev: [-2, 2], bloom: 0.09, halation: 0.2, vignette: 0.42, grain: 0.04 };
const INSIDE = { interior: true, sun: { intensity: 0 }, fog: { density: 0.003, falloff: 0, color: '#30342f' }, vol: { dist: 30 } };
const mx = (from, o = {}) => ({ from, strength: 0.6, contrast: 1.08, sat: 0.85, teal: 0.6, skin: 0.45, warm: -0.1, ...o });

export const LOOK_DEFS = {
  neutral: L({ hdri: 'clear', sky: 'clear', key: 0.16, grade: { from: null, contrast: 1, sat: 1 }, grain: 0.01, aberration: 0, distortion: 0, vignette: 0.15, halation: 0 }),

  'matrix-day': L({
    hdri: 'overcast', sky: 'overcast', sun: { dir: [-0.4, 0.8, 0.45], color: '#f2f6ee', intensity: 2.8, soft: 2.2 },
    ambient: { sky: '#c4d2cc', ground: '#55564e', intensity: 0.9 },
    fog: { color: '#a9b8b0', density: 0.0012, falloff: 0.012, sun: 0.2 },
    key: 0.12, grade: mx('matrix-day', { strength: 0.75, sat: 0.82, contrast: 1.1 }),
    fill: { key: 0.25, rim: 0.3, color: '#f4f0e8', rimColor: '#e0f0ea' }, windows: 0.05,
  }),
  rooftop: L({
    hdri: 'haze', sky: 'haze', sun: { dir: [0.5, 0.62, -0.6], color: '#fff8e6', intensity: 4.5, soft: 1.2 },
    ambient: { sky: '#bfe0dc', ground: '#6a706a', intensity: 0.9 },
    fog: { color: '#cfe6dc', density: 0.001, falloff: 0.006, height: -60, sun: 0.5 },
    key: 0.2, ev: [-1.5, 2], bloom: 0.07, halation: 0.2, halationColor: '#ffe0a0', vignette: 0.22,
    grade: mx('rooftop', { strength: 0.7, sat: 0.95, contrast: 1.12, cool: 0.25, teal: 0.8 }),
    fill: { key: 0.3, rim: 0.6, color: '#fff4e4', rimColor: '#e8fff4' }, windows: 0.03,
  }),
  'matrix-night': L({
    hdri: 'night', ...NIGHT, sky: 'night', sun: { dir: [-0.5, 0.7, -0.4], color: '#9cc8b8', intensity: 0.35, soft: 1.5 },
    ambient: { sky: '#5a7a68', ground: '#2a2a20', intensity: 0.35 },
    fog: { color: '#1c2a22', density: 0.004, falloff: 0.03, sun: 0.1 },
    vol: { density: 0.012, aniso: 0.5, ambient: 0.15, sun: 0.2, lights: 1.2 },
    grade: mx('matrix-night', { strength: 0.55, sat: 0.85 }),
    fill: { key: 0.5, rim: 0.9, color: '#d8e8d0', rimColor: '#8fe0c8' },
    autoLight: { color: '#ffd9a0', intensity: 1.2, spacing: 14 }, wet: 0.25,
  }),
  'matrix-rain': L({
    hdri: 'rain', ...NIGHT, sky: 'rain', sun: { dir: [-0.3, 0.9, 0.3], color: '#80c0b0', intensity: 0.25, soft: 2 },
    ambient: { sky: '#4a7a70', ground: '#1a2420', intensity: 0.4 },
    fog: { color: '#16302a', density: 0.008, falloff: 0.04, sun: 0 },
    vol: { density: 0.018, aniso: 0.55, ambient: 0.2, sun: 0.2, lights: 1.4 },
    grade: mx('matrix-rain', { strength: 0.55, sat: 0.9, teal: 0.8 }),
    fill: { key: 0.5, rim: 1.0, color: '#c8e8dc', rimColor: '#70e8c8' },
    wet: 1, rain: 1, bloom: 0.13, lightning: 0.25, autoLight: { color: '#c8ffe8', intensity: 1.2, spacing: 14 },
  }),
  'matrix-noir': L({
    hdri: 'home', ...INSIDE, ...NIGHT, sky: 'night', key: 0.05,
    ambient: { sky: '#6a8070', ground: '#2a2a22', intensity: 0.22 },
    fog: { color: '#141c16', density: 0.006, falloff: 0 },
    vol: { density: 0.022, aniso: 0.6, ambient: 0.08, lights: 1.5, noise: 0.6 },
    grade: mx('matrix-noir', { strength: 0.6, contrast: 1.15, sat: 0.85, warm: 0.05 }),
    fill: { key: 0.55, rim: 1.0, color: '#e0e8d0', rimColor: '#80e0c0' },
    autoLight: { color: '#ffe2b0', intensity: 0.7, spacing: 7 }, vignette: 0.5,
  }),
  'matrix-interior': L({
    hdri: 'home', ...INSIDE, sky: 'overcast',
    ambient: { sky: '#b0b8a0', ground: '#4a4436', intensity: 0.45 },
    fog: { color: '#3a3c30', density: 0.004, falloff: 0 },
    vol: { density: 0.01, aniso: 0.6, ambient: 0.1, lights: 1.2, noise: 0.6 },
    key: 0.09, grade: mx('matrix-interior', { strength: 0.5, sat: 0.85, balance: [0.95, 1.03, 0.95] }),
    fill: { key: 0.4, rim: 0.6, color: '#f0ecd8', rimColor: '#c0e0c8' },
    autoLight: { color: '#fff0d0', intensity: 1, spacing: 6 }, vignette: 0.38,
  }),
  club: L({
    hdri: 'club', ...INSIDE, ...NIGHT, sky: 'night', key: 0.05,
    ambient: { sky: '#4a7a5a', ground: '#201a14', intensity: 0.25 },
    fog: { color: '#10241a', density: 0.01, falloff: 0 },
    vol: { density: 0.03, aniso: 0.5, ambient: 0.1, lights: 1.0, noise: 0.6 },
    grade: mx('club', { strength: 0.6, contrast: 1.15, sat: 0.95, warm: 0.25, cool: 0.2, skin: 0.6 }),
    fill: { key: 0.6, rim: 1.1, color: '#f0dcc0', rimColor: '#60e0b0' },
    autoLight: { color: '#70ffb0', intensity: 0.8, spacing: 6 }, bloom: 0.14, grain: 0.045, vignette: 0.5,
  }),
  office: L({
    hdri: 'office', ...INSIDE, sky: 'overcast',
    ambient: { sky: '#b4d4cc', ground: '#3a4c48', intensity: 0.5 },
    fog: { color: '#2a4a46', density: 0.002, falloff: 0 },
    vol: { density: 0.004, aniso: 0.5, ambient: 0.05, lights: 0.6 },
    key: 0.1, grade: mx('office', { strength: 0.42, sat: 0.9, teal: 0.8, skin: 0.6 }),
    fill: { key: 0.35, rim: 0.5, color: '#e8f4f0', rimColor: '#90f0e0' },
    autoLight: { color: '#e4fff6', intensity: 1.1, spacing: 4.5 },
  }),
  interrogation: L({
    hdri: 'office', ...INSIDE, sky: 'overcast',
    ambient: { sky: '#e0e8d4', ground: '#707868', intensity: 0.9 },
    fog: { color: '#80907a', density: 0.002, falloff: 0 },
    key: 0.26, ev: [-1.5, 1.5], grade: mx('interrogation', { strength: 0.5, sat: 0.8, contrast: 1.1 }),
    fill: { key: 0.3, rim: 0.3, color: '#f4f8e8', rimColor: '#e0ffd0' },
    autoLight: { color: '#f6fff0', intensity: 1.6, spacing: 4 }, vignette: 0.25, ao: 0.8,
  }),
  lobby: L({
    hdri: 'lobby', ...INSIDE, sky: 'overcast',
    ambient: { sky: '#b8ccc8', ground: '#50585a', intensity: 0.6 },
    fog: { color: '#4a5a58', density: 0.003, falloff: 0 },
    vol: { density: 0.008, aniso: 0.5, ambient: 0.1, lights: 0.8 },
    key: 0.12, grade: mx('lobby', { strength: 0.75, sat: 0.8, contrast: 1.1 }),
    fill: { key: 0.4, rim: 0.7, color: '#f0f4f0', rimColor: '#c0f0e8' },
    autoLight: { color: '#e8fff8', intensity: 1.3, spacing: 6 },
  }),
  subway: L({
    hdri: 'subway', ...INSIDE, sky: 'overcast',
    ambient: { sky: '#80a898', ground: '#3a3a30', intensity: 0.35 },
    fog: { color: '#1c2c26', density: 0.006, falloff: 0 },
    vol: { density: 0.02, aniso: 0.6, ambient: 0.1, lights: 1.2, noise: 0.5, dist: 45 },
    key: 0.075, ev: [-2, 2], grade: mx('subway', { strength: 0.5, sat: 0.9, contrast: 1.12, skin: 0.6 }),
    fill: { key: 0.5, rim: 0.9, color: '#f0e8d8', rimColor: '#70e8d8' },
    autoLight: { color: '#d0fff0', intensity: 1, spacing: 7 }, bloom: 0.1, vignette: 0.42,
  }),
  'real-world': L({
    hdri: 'industrial', ...INSIDE, sky: 'storm',
    ambient: { sky: '#7090b0', ground: '#2a3038', intensity: 0.35 },
    fog: { color: '#142030', density: 0.005, falloff: 0 },
    vol: { density: 0.02, aniso: 0.6, ambient: 0.1, lights: 1.3, noise: 0.5 },
    key: 0.07, ev: [-2, 2],
    grade: { from: 'real-world', strength: 0.8, balance: [0.86, 0.98, 1.16], contrast: 1.12, sat: 0.8, skin: 0.5, warm: -0.15 },
    fill: { key: 0.5, rim: 1.0, color: '#d8e4f4', rimColor: '#80b8ff' },
    autoLight: { color: '#b8d4ff', intensity: 1, spacing: 5 }, bloom: 0.1, halationColor: '#6080ff', vignette: 0.42, grain: 0.04,
  }),
  pod: L({
    hdri: 'storm', sky: 'storm', sun: { dir: [0.2, 0.9, -0.3], color: '#80c8ff', intensity: 0.8, soft: 1.5 },
    ambient: { sky: '#3a7090', ground: '#301820', intensity: 0.45 },
    fog: { color: '#0e2a3a', density: 0.006, falloff: 0.01, sun: 0.2 },
    vol: { density: 0.012, aniso: 0.6, ambient: 0.12, sun: 0.6, lights: 0.8, dist: 80 },
    key: 0.065, ev: [-2, 2], lightning: 1, wet: 0.6,
    grade: { from: 'pod', strength: 0.55, contrast: 1.12, sat: 1.0, skin: 0.3, warm: 0.3 },
    fill: { key: 0.5, rim: 1.2, color: '#c0e0ff', rimColor: '#60c8ff' },
    autoLight: { color: '#80c8ff', intensity: 1, spacing: 10 }, bloom: 0.12, halationColor: '#ff4060', vignette: 0.45, grain: 0.04,
  }),
  wasteland: L({
    hdri: 'storm', sky: 'storm', sun: { dir: [-0.4, 0.5, -0.75], color: '#a0c0d8', intensity: 1.0, soft: 2 },
    ambient: { sky: '#587080', ground: '#2a2c2c', intensity: 0.6 },
    fog: { color: '#26343a', density: 0.003, falloff: 0.015, sun: 0.4 },
    vol: { density: 0.008, aniso: 0.7, ambient: 0.15, sun: 0.5, lights: 1, dist: 100 },
    key: 0.07, ev: [-2, 1.5], lightning: 1,
    grade: { from: 'wasteland', strength: 0.6, contrast: 1.1, sat: 0.75, skin: 0.5, warm: 0.1 },
    fill: { key: 0.5, rim: 0.9, color: '#d0dce8', rimColor: '#90c8ff' }, vignette: 0.4, grain: 0.035,
  }),
  construct: L({
    hdri: 'studio', sky: 'white', sun: { dir: [0.3, 0.9, 0.4], color: '#ffffff', intensity: 2.2, soft: 3, shadow: 0.85 },
    ambient: { sky: '#ffffff', ground: '#d8d8d8', intensity: 1.5 },
    fog: { color: '#ffffff', density: 0.02, falloff: 0, start: 15, sun: 0 },
    key: 0.18, ev: [0, 0], exposure: 0, levels: 0,
    grade: { from: 'construct', strength: 0.5, contrast: 1.1, sat: 1.0, skin: 0.5 },
    fill: { key: 0.3, rim: 0.4, color: '#fff8f0', rimColor: '#ffffff' },
    bloom: 0, bloomThreshold: 20, halation: 0, vignette: 0.06, grain: 0.012, aberration: 0.05, ao: 0.7, gi: 0, ssr: 0,
  }),
  dojo: L({
    hdri: 'dojo', ...INSIDE, sky: 'overcast',
    ambient: { sky: '#e8d8b8', ground: '#6a5a40', intensity: 0.7 },
    fog: { color: '#6a5c48', density: 0.002, falloff: 0 },
    vol: { density: 0.01, aniso: 0.5, ambient: 0.08, lights: 0.5 },
    key: 0.14, grade: { from: 'dojo', strength: 0.55, contrast: 1.05, sat: 0.9, skin: 0.5 },
    fill: { key: 0.35, rim: 0.6, color: '#fff0dc', rimColor: '#ffe8c8' },
    autoLight: { color: '#ffecd0', intensity: 1.2, spacing: 5 }, bloom: 0.08,
  }),
  'warm-interior': L({
    hdri: 'warm', ...INSIDE, sky: 'night',
    ambient: { sky: '#a08060', ground: '#3a2a1c', intensity: 0.3 },
    fog: { color: '#2a1c12', density: 0.004, falloff: 0 },
    vol: { density: 0.012, aniso: 0.5, ambient: 0.1, lights: 1 },
    key: 0.065, ev: [-2, 2], grade: { from: 'warm-interior', strength: 0.45, contrast: 1.1, sat: 1.0, skin: 0.4, balance: [1.08, 1, 0.9] },
    fill: { key: 0.6, rim: 0.8, color: '#ffd8b0', rimColor: '#ffc890' },
    autoLight: { color: '#ffc890', intensity: 0.8, spacing: 5 }, bloom: 0.12, halation: 0.3, vignette: 0.48,
  }),
  oracle: L({
    hdri: 'kitchen', ...INSIDE, sky: 'overcast',
    ambient: { sky: '#e0c898', ground: '#5a4430', intensity: 0.55 },
    fog: { color: '#5a4a30', density: 0.003, falloff: 0 },
    vol: { density: 0.015, aniso: 0.65, ambient: 0.1, lights: 1.2, noise: 0.5 },
    key: 0.115, grade: { from: 'oracle', strength: 0.6, contrast: 1.05, sat: 1.0, skin: 0.4, balance: [1.08, 1.0, 0.86] },
    fill: { key: 0.4, rim: 0.7, color: '#ffe8c8', rimColor: '#ffd8a0' },
    autoLight: { color: '#ffdcaa', intensity: 1.1, spacing: 4.5 }, bloom: 0.09, halation: 0.25,
  }),
  alarm: L({
    hdri: 'industrial', ...INSIDE, sky: 'storm',
    ambient: { sky: '#c03028', ground: '#300808', intensity: 0.45 },
    fog: { color: '#300808', density: 0.006, falloff: 0 },
    vol: { density: 0.03, aniso: 0.5, ambient: 0.2, lights: 1.5 },
    key: 0.07, ev: [-2, 2], pulse: 1,
    grade: { fit: 'alarm', bands: [[1.5, 0.8], [1.5, 0.75], [1.45, 0.7], [1.3, 0.75], [1.1, 0.9]], strength: 0.7, contrast: 1.12, sat: 1.05, skin: 0.2 },
    fill: { key: 0.5, rim: 1.1, color: '#ffb0a0', rimColor: '#ff4030' },
    autoLight: { color: '#ff3020', intensity: 1.2, spacing: 6 }, bloom: 0.14, vignette: 0.5, practical: 0.6,
  }),
  code: L({
    hdri: false, sky: 'black', sun: { dir: [0.3, 0.9, 0.3], color: '#ffffff', intensity: 1.2 },
    ambient: { sky: '#a0a0a0', ground: '#404040', intensity: 0.6 },
    fog: { color: '#000000', density: 0.02, falloff: 0, sun: 0, exact: true },
    key: 0.12, ev: [-1, 1.5], code: 1, levels: 0,
    grade: { from: null, fit: 'code', contrast: 1.1, sat: 1.1 },
    bloom: 0.16, bloomThreshold: 0.6, halation: 0.2, halationColor: '#20ff60', vignette: 0.4, grain: 0.03, ao: 0.6,
  }),
};

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
export function merge(a, b) {
  const o = { ...a };
  for (const k in b) {
    const v = b[k];
    if (v === undefined) continue;
    o[k] = isObj(v) && isObj(a[k]) ? merge(a[k], v) : v;
  }
  return o;
}

// Accept loose forms used by set authors and normalise them to the full schema.
export function normalizeEnv(e = {}) {
  const o = {};
  for (const k in e) {
    const v = e[k];
    if (v === undefined || v === null && k !== 'sun') continue;
    switch (k) {
      case 'fog': o.fog = v === false ? { density: 0 } : typeof v === 'number' ? { density: v, authored: true } : typeof v === 'string' ? { color: v } : v.density === undefined ? v : { ...(v.exp2 && v.falloff === undefined ? { falloff: 0 } : {}), ...v, authored: true }; break;
      case 'sun': o.sun = !v ? { intensity: 0 } : typeof v === 'number' ? { intensity: v } : v; break;
      case 'ambient': o.ambient = typeof v === 'number' ? { intensity: v } : typeof v === 'string' ? { sky: v } : v; break;
      case 'vol': case 'volumetric': o.vol = v === false ? { density: 0 } : typeof v === 'number' ? { density: v } : v === true ? { density: 0.02 } : v; break;
      case 'fill': o.fill = v === false ? { key: 0, rim: 0 } : typeof v === 'number' ? { key: 0.4 * v, rim: 0.6 * v } : v; break;
      case 'autoLight': o.autoLight = v === false ? { intensity: 0 } : typeof v === 'number' ? { intensity: v } : v === true ? { force: true } : v; break;
      case 'sky': if (isObj(v)) { const { type, ...rest } = v; if (type) o.sky = type; o.skyParams = rest; } else o.sky = v === false ? 'none' : v; break;
      case 'background': o.background = v; break;
      case 'contactShadows': case 'contact': o.contact = v; break;
      case 'hdri': o.hdri = typeof v === 'string' ? { id: v } : v === true ? {} : v; o.hdriChosen = true; break;
      case 'wet': case 'rain': case 'lightning': o[k] = v === true ? 1 : +v || 0; break;
      case 'reflect': case 'reflections': o.reflections = v; break;
      case 'levels': o.levels = v === false ? 0 : v === true ? 1 : v; break;
      case 'autoExposure': if (v === false) o.ev = [0, 0]; else if (Array.isArray(v)) o.ev = v; break;
      case 'saturation': case 'contrast': (o.grade ||= {}).sat = k === 'saturation' ? v : o.grade.sat; if (k === 'contrast') o.grade.contrast = v; if (o.grade.sat === undefined) delete o.grade.sat; break;
      case 'grade': o.grade = { ...(o.grade || {}), ...v }; break;
      default: o[k] = v;
    }
  }
  return o;
}

const HOME_KEEPS = ['exposure', 'key', 'grade', 'ev', 'levels', 'range', 'adapt'];
export function resolveLook(id, env = {}, over = {}) {
  const def = LOOK_DEFS[id] || LOOK_DEFS.neutral;
  let l = merge(BASE, def);
  const e = normalizeEnv(env), ov = normalizeEnv(over || {});
  // A set's sun/sky/fog describe its home look; looks that replace the world ignore them.
  // A set built for that look keeps the settings it chose for it.
  if (id === 'code' || id === 'construct') for (const k of ['hdri', 'hdriChosen', 'sun', 'fog', 'ambient', 'sky', 'skyParams', 'vol', 'exposure', 'key', 'grade', 'ev', 'levels', 'range', 'adapt']) {
    if (env.look === id && (k === 'sun' || k === 'hdri' || k === 'hdriChosen' ? id === 'construct' : HOME_KEEPS.includes(k))) continue;
    delete e[k];
  }
  if (id === 'alarm') for (const k of ['ambient', 'grade', 'autoLight']) delete e[k];
  if (id === 'alarm' && e.fog) e.fog = { density: e.fog.density, authored: e.fog.authored, exp2: e.fog.exp2, exact: e.fog.exact };
  if (isObj(e.hdri) || isObj(ov.hdri)) l.hdri = { id: l.hdri || undefined, byDefault: true };
  if (e.hdri?.id !== undefined || ov.hdri?.id !== undefined) delete l.hdri.byDefault;
  l = merge(merge(l, e), ov);
  if (l.dim !== undefined) l.dimK = l.dim; else l.dimK = 1;
  l.id = LOOK_DEFS[id] ? id : 'neutral';
  return l;
}
