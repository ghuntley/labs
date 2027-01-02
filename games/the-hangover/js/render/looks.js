// Looks: light, sky and grade for each mood of the film. Pure data; `env` on a place and `over` in g.look override any field.
//
// Colours are sRGB hex or [r,g,b] linear multipliers. Angles in `sun` are degrees:
//   az  compass bearing the light comes FROM (0 north = -Z, 90 east = +X, 180 south, 270 west)
//   el  height above the horizon
// Alternatively sun.dir = [x,y,z] pointing toward the sun.

import { GRADE_FIT } from './gradefit.js';

export const BASE = {
  indoor: false,
  sky: 'clear',            // visible sky (outdoor HDRI) or null
  hdri: null,              // light probe; defaults to `sky`
  skyTurn: 0,              // extra rotation in degrees when there is no sun to align to
  skyK: 1,                 // brightness of the visible sky
  skyTint: [1, 1, 1],
  skySat: 1,
  skyGlow: 0,              // city glow on the horizon
  skyGlowColor: '#ff9a60',
  ground: '#6a5e50',       // colour of the ground below the horizon, for reflections and bounce
  sun: { az: 215, el: 45, color: '#fff1e0', power: 3.2, soft: 1, shadow: true },
  ambient: 1.0,            // strength of image-based diffuse light
  ambientTint: [1, 1, 1],
  reflect: 1.0,            // strength of reflections
  fill: [0, 0, 0],         // flat extra light
  bounce: 1.0,             // bounced light
  exposure: 0,             // stops
  autoExposure: 0.5,       // 0..1 how far exposure adapts to the frame
  key: 0.16,               // target mid luminance for adaptation
  fog: { color: null, density: 0.0012, height: 0, falloff: 0.01, start: 0, max: 1, sun: 0.5 },
  haze: 0.004,             // density of volumetric air
  shafts: 1,               // strength of sun shafts in that air
  glow: 0.5,               // halo of practical lights in the air
  rays: 0.3,               // screen-space sun rays
  bloom: 0.06, bloomAt: 1.0,
  ao: 1, contact: 0.6, gi: 0.5,
  rim: { color: '#ffe8d0', power: 0.5 },
  charFill: 0.15,
  rig: {},                 // defaults of the shot lighting rig for this look (see shotlight.js)
  // calibration: scales whatever the look and the place asked for, fitted to measured frames
  cal: { amb: 1, bounce: 1, lamps: 1, sun: 1, ev: 0, wb: [1, 1, 1], sat: 1, con: 0, haze: 1, sky: 1, fit: 1 },
  ambSat: 1,               // colour kept in ambient light
  lampSat: 1,              // colour kept in warm practical light
  sunSat: 1,               // colour kept in sunlight
  lampFall: 0,             // 0..1 how tightly practical light pools
  balance: 0,              // 0..1 automatic white balance
  black: 0,                // crushes the darkest values
  toe: 0,                  // deepens shadows below mid grey
  shoulder: 0,             // eases highlights toward white
  slope: 1,                // contrast in scene light about the look's mid grey
  adapt: [1.5, 1.5],       // stops auto exposure may darken and brighten
  skyDepth: 0,             // darkens the sky toward the zenith
  skyGrad: 0,              // 0..1 replaces the sky with a clean gradient between skyLow and skyHigh
  skyLow: [0.02, 0.04, 0.08], skyHigh: [0.002, 0.005, 0.014],
  // grade
  tint: [1, 1, 1], sat: 1, contrast: 1.05, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1],
  shadows: [0, 0, 0], highlights: [0, 0, 0],   // split toning offsets
  vignette: 0.35, grain: 0.025, fringe: 0.0, sharpen: 0.15,
  mono: 0, cctv: 0, glare: 0, daze: 0, warm: 0, flashbulb: 0, halation: 0,
  dof: 1,
  wet: 0, wear: 1, wind: 1,
  lamps: { color: '#ffe6cc', power: 1 },       // automatic practicals
  night: 0,                // 0 day .. 1 night, read by emissive windows and vehicle lights
};

const L = (o, from = {}) => merge(merge(BASE, from), o);
export function merge(a, b) {
  const o = { ...a };
  for (const k in b || {}) {
    const v = b[k];
    if (v === undefined) continue;
    o[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? { ...a[k], ...v } : v;
  }
  return o;
}

// The film's stock: muted colour, cool green-cyan in the upper mids, warm skin, dense blacks.
const FILM = { sat: 0.86, contrast: 1.08, shadows: [-0.004, 0.004, 0.004], highlights: [0.0, 0.01, 0.0], vignette: 0.4, grain: 0.03,
  cal: { amb: 0.7, bounce: 0.75, haze: 0.7 }, ambSat: 0.6, lampSat: 0.6, sunSat: 0.65, lampFall: 0.35, balance: 0.3, black: 0.008, toe: 0.12, shoulder: 0.35, adapt: [1.5, 0.8] };
const DAY = { ...FILM, sky: 'clear', sun: { az: 220, el: 48, color: '#fff4e8', power: 3.4 }, ambient: 0.9, fog: { density: 0.0009, falloff: 0.004, sun: 0.6 }, skyDepth: 0.25, cal: { amb: 0.75, bounce: 0.85, sun: 1.15, haze: 0.6 }, black: 0.004, charFill: 0.2 };
const ROOM = { ...FILM, indoor: true, sky: 'clear', hdri: 'room_day', sun: { az: 20, el: 35, color: '#fff4e8', power: 3.0 }, ambient: 0.45, cal: { amb: 0.65, bounce: 0.8, lamps: 1.0, haze: 0.7 }, reflect: 0.9,
  fog: { density: 0.002, falloff: 0.05, sun: 0.2, max: 0.3 }, haze: 0.012, shafts: 1, glow: 0.5, rays: 0, bloom: 0.05, ao: 1.1, gi: 0.6, rim: { color: '#ffe6cc', power: 0.45 }, charFill: 0.2, key: 0.1, autoExposure: 0.6, contrast: 1.12 };
const NIGHT = { ...FILM, night: 1, sky: 'night', hdri: 'city_night', skyK: 0.05, skyTint: [0.6, 0.85, 1.15], skyGlow: 0.02, skyGlowColor: '#5a88a8', skyGrad: 0.9, skyLow: [0.012, 0.026, 0.045], skyHigh: [0.001, 0.003, 0.008],
  cal: { amb: 0.65, bounce: 0.75, lamps: 1.0, haze: 0.6 }, ambSat: 0.5, lampSat: 0.55, lampFall: 0.4, adapt: [1.5, 0.9], black: 0.005, toe: 0.08, sun: { az: 200, el: 50, color: '#a8d0f0', power: 0.35 },
  ambient: 0.22, ambientTint: [0.75, 0.95, 1.15], reflect: 0.5, fog: { color: '#0e1820', density: 0.002, falloff: 0.01, sun: 0 }, haze: 0.01, shafts: 0.3, glow: 1, rays: 0,
  bloom: 0.1, bloomAt: 0.8, sat: 1.05, contrast: 1.1, shadows: [-0.008, 0.004, 0.012], highlights: [0.0, 0.01, 0.01], rim: { color: '#80d8ff', power: 0.9 }, charFill: 0.2, rig: { key: 0.85, fill: 0.16, rim: 1.5 }, key: 0.06, autoExposure: 0.5, vignette: 0.5, grain: 0.04, ground: '#2a2a30' };
const ROOM_NIGHT = { ...ROOM, night: 1, sky: 'night', skyK: 0.05, skyTint: [0.6, 0.85, 1.15], skyGlow: 0.02, skyGlowColor: '#5a88a8', skyGrad: 0.9, cal: { amb: 0.65, bounce: 0.75, lamps: 0.95, haze: 0.7 }, lampSat: 0.5, lampFall: 0.45, ambSat: 0.45, adapt: [1.5, 0.6],
  hdri: 'room_night', sun: { power: 0, shadow: false }, ambient: 0.22, ambientTint: [1.0, 0.98, 0.98],
  bloom: 0.08, bloomAt: 0.9, glow: 0.8, key: 0.055, sat: 0.95, rim: { color: '#ffc890', power: 0.7 }, charFill: 0.25, rig: { key: 0.95, fill: 0.17, rim: 1.2 }, vignette: 0.5, grain: 0.04, lamps: { color: '#ffd0a0', power: 1 } };

export const LOOK = {
  neutral: L({ sky: 'clear', sat: 1, contrast: 1.03, grain: 0.01, vignette: 0.25 }),

  // smoggy, golden Los Angeles
  la_day: L({ sky: 'golden', skyTint: [1.04, 1.02, 0.96], skySat: 0.7, skyK: 1.05, sun: { az: 235, el: 32, color: '#fff0dc', power: 3.3 }, ambient: 0.95, ambientTint: [0.98, 1.02, 1.0],
    fog: { color: '#c8c8bc', density: 0.0018, falloff: 0.006, sun: 0.8 }, haze: 0.005, rays: 0.4, ground: '#6a6858',
    highlights: [0.006, 0.01, -0.004], shadows: [-0.006, 0.006, 0.004], bloom: 0.07 }, DAY),
  la_interior: L({ hdri: 'room_home', sun: { az: 250, el: 30, color: '#fff0dc', power: 3.2 }, ambient: 0.5, ambientTint: [0.96, 1.0, 1.04], lamps: { color: '#ffdcb4', power: 0.8 } }, ROOM),

  // sun-bleached desert
  desert_day: L({ sky: 'desert', skySat: 0.9, skyTint: [1.0, 1.02, 1.0], skyK: 1.1, skyDepth: 0.4, sun: { az: 200, el: 58, color: '#fff8f0', power: 4.0, soft: 0.7 }, ambient: 0.75, ambientTint: [1.0, 1.02, 1.0],
    ground: '#a09888', bounce: 1.3, fog: { color: '#c9c6bc', density: 0.0007, falloff: 0.003, sun: 0.7 }, haze: 0.0015, rays: 0.25,
    exposure: 0.1, sat: 0.85, contrast: 1.12, highlights: [0.0, 0.012, 0.004], shadows: [-0.006, 0.004, 0.004], bloom: 0.07, glare: 0.08, key: 0.2 }, DAY),
  desert_dawn: L({ sky: 'dawn', skySat: 0.8, skyTint: [1.0, 1.02, 1.02], skyK: 1.0, skyDepth: 0.45, sun: { az: 75, el: 10, color: '#ffe0c4', power: 3.0, soft: 1.3 }, ambient: 1.0, ambientTint: [0.98, 1.03, 1.02],
    ground: '#9a9080', fog: { color: '#a9b0b0', density: 0.0016, falloff: 0.006, sun: 1.2 }, haze: 0.004, rays: 0.5,
    sat: 0.8, contrast: 1.04, shadows: [-0.01, 0.006, 0.01], highlights: [0.012, 0.012, -0.006], bloom: 0.09, key: 0.17 }, DAY),
  desert_dusk: L({ sky: 'dusk', skySat: 0.85, skyK: 0.9, sun: { az: 285, el: 7, color: '#ffb888', power: 2.2, soft: 1.3 }, ambient: 0.9, ambientTint: [0.95, 1.0, 1.08],
    ground: '#6e6458', fog: { color: '#8a8a90', density: 0.0016, falloff: 0.006, sun: 1.4 }, haze: 0.005, rays: 0.6, night: 0.3,
    sat: 0.9, shadows: [-0.008, 0.004, 0.012], highlights: [0.012, 0.008, -0.006], bloom: 0.1, rim: { color: '#ffb080', power: 0.8 }, key: 0.12 }, DAY),

  vegas_day: L({ sky: 'clouds', hdri: 'city_day', skySat: 0.8, sun: { az: 210, el: 52, color: '#fff6ee', power: 3.6 }, ambient: 0.95, ground: '#77706a',
    fog: { color: '#c4ccd0', density: 0.0011, falloff: 0.004, sun: 0.6 }, sat: 0.85, contrast: 1.1, highlights: [0.0, 0.015, 0.012], key: 0.18 }, DAY),
  vegas_dusk: L({ sky: 'dusk', hdri: 'city_night', skyK: 0.85, skySat: 0.8, skyGlow: 0.02, skyGlowColor: '#7090a8', skyGrad: 0.85, skyLow: [0.09, 0.13, 0.17], skyHigh: [0.012, 0.028, 0.06], skyDepth: 0,
    sun: { az: 280, el: 6, color: '#ffd0b0', power: 1.6 }, ambient: 0.7, ambientTint: [0.85, 1.0, 1.15], reflect: 0.8,
    fog: { color: '#4a5c6c', density: 0.0012, falloff: 0.006, sun: 0.5 }, night: 0.6, glow: 1, bloom: 0.1, sat: 1.0, shadows: [-0.008, 0.004, 0.012], highlights: [0.008, 0.008, 0.0],
    rim: { color: '#a0d0f0', power: 0.8 }, key: 0.08, ground: '#44484c', adapt: [1.5, 0.5], cal: { amb: 0.5, bounce: 0.6, sun: 1.0, lamps: 1.3, ev: -0.3 } }, DAY),
  vegas_night: L({ skyGlow: 0.025, skyGlowColor: '#5a90b0' }, NIGHT),

  // the villa
  villa_day: L({ hdri: 'room_day', sun: { az: 15, el: 38, color: '#fff6ec', power: 3.6 }, ambient: 0.45, ambientTint: [0.98, 1.0, 1.02], sat: 0.9, lamps: { color: '#ffe4c4', power: 0.8 } }, ROOM),
  villa_wreck: L({ hdri: 'room_day', sun: { az: 340, el: 28, color: '#fff6ea', power: 5.0, soft: 0.8 }, ambient: 0.4, ambientTint: [0.95, 1.03, 1.02], skyK: 1.8,
    exposure: 0.35, key: 0.12, haze: 0.02, shafts: 1.4, bloom: 0.09, bloomAt: 0.8, glare: 0.06, halation: 0.15,
    sat: 0.74, contrast: 1.14, shadows: [-0.006, 0.008, 0.006], highlights: [-0.005, 0.02, 0.015], vignette: 0.5, grain: 0.04, wear: 1.4, lamps: { color: '#ffe8cc', power: 0.6 } }, ROOM),
  villa_night: L({ ambient: 0.22, lamps: { color: '#ffd0a0', power: 1.1 } }, ROOM_NIGHT),

  lobby: L({ hdri: 'room_warm', sun: { az: 180, el: 40, color: '#fff4e8', power: 2.5 }, ambient: 0.7, ambientTint: [1.0, 1.0, 0.98], reflect: 1.1, sat: 0.95,
    highlights: [0.006, 0.01, -0.004], bloom: 0.08, lamps: { color: '#ffe2c0', power: 1.2 }, key: 0.15 }, ROOM),
  casino: L({ hdri: 'room_night', ambient: 0.42, ambientTint: [1.1, 1.0, 0.85], reflect: 1.0, sat: 1.05, contrast: 1.1,
    shadows: [-0.004, 0.004, 0.0], highlights: [0.012, 0.012, -0.01], bloom: 0.11, glow: 0.8, haze: 0.012, lamps: { color: '#ffc890', power: 1.3 }, rim: { color: '#ffc890', power: 0.8 }, key: 0.1,
    cal: { amb: 1.3, bounce: 1.2, lamps: 1.3, ev: 0.3 }, lampFall: 0.15, lampSat: 0.4, ambSat: 0.35, balance: 0.45, black: 0, toe: 0.05, adapt: [1.5, 1.2] }, ROOM_NIGHT),

  clinical: L({ hdri: 'room_cool', sun: { power: 0, shadow: false }, ambient: 0.85, ambientTint: [0.86, 1.02, 1.12], tint: [0.92, 1.02, 1.08], sat: 0.8, contrast: 1.04,
    shadows: [-0.012, 0.006, 0.016], highlights: [-0.01, 0.012, 0.016], lamps: { color: '#d8f0ff', power: 1.2 }, rim: { color: '#c8ecff', power: 0.4 }, rig: { key: 0.8, fill: 0.3, soft: 1.4 }, key: 0.2, haze: 0.008, cal: { amb: 0.9, bounce: 0.95, lamps: 1.1, ev: 0.3 }, balance: 0.1 }, ROOM),
  office: L({ hdri: 'room_cool', sun: { az: 200, el: 40, color: '#f4f8ff', power: 2.0 }, ambient: 0.75, ambientTint: [0.9, 1.03, 1.05], tint: [0.95, 1.03, 1.03], sat: 0.75,
    shadows: [-0.01, 0.008, 0.01], highlights: [-0.008, 0.015, 0.01], lamps: { color: '#e4f4f0', power: 1.1 }, rim: { color: '#d0f0f0', power: 0.4 }, rig: { key: 0.9, fill: 0.28 }, key: 0.18, haze: 0.01, cal: { amb: 0.55, lamps: 0.9, ev: -0.3 }, balance: 0.1 }, ROOM),
  chapel_day: L({ hdri: 'room_home', sun: { az: 160, el: 40, color: '#fff0e0', power: 2.6 }, ambient: 0.7, ambientTint: [1.02, 1.0, 0.98], sat: 0.88, contrast: 1.0,
    lamps: { color: '#ffe4d0', power: 1 }, key: 0.15 }, ROOM),
  home_day: L({ hdri: 'room_home', sun: { az: 260, el: 25, color: '#fff2e4', power: 3.8 }, ambient: 0.4, ambientTint: [1.0, 1.0, 1.0], skyK: 1.5, sat: 0.95,
    shadows: [-0.004, 0.004, 0.002], bloom: 0.09, lamps: { color: '#ffd8b0', power: 0.9 }, key: 0.1 }, ROOM),
  mansion_night: L({ ambient: 0.22, ambientTint: [1.0, 0.95, 1.05], lamps: { color: '#ffc890', power: 1 }, rim: { color: '#a8c8ff', power: 0.8 }, shadows: [0, 0.002, 0.012] }, ROOM_NIGHT),

  golden: L({ sky: 'golden', skyTint: [1.04, 1.0, 0.96], sun: { az: 260, el: 14, color: '#ffdcb8', power: 3.4, soft: 1.2 }, ambient: 0.95, ground: '#66604e',
    fog: { color: '#c8b8a8', density: 0.0014, falloff: 0.006, sun: 1.2 }, haze: 0.005, rays: 0.5, bloom: 0.09, sat: 0.95,
    highlights: [0.012, 0.01, -0.006], shadows: [0.0, 0.004, 0.006], rim: { color: '#ffc080', power: 0.9 }, key: 0.15,
    cal: { amb: 1.1, bounce: 1.1, sun: 1.2, ev: 0.5 }, black: 0.005, toe: 0.06, adapt: [1.5, 1.4] }, DAY),
  wedding_night: L({ sky: 'dusk', hdri: 'room_night', skyK: 0.22, skyTint: [0.55, 0.8, 1.2], skySat: 0.6, skyGlow: 0.01, sun: { az: 250, el: 40, color: '#90c0f0', power: 0.45 },
    ambient: 0.3, ambientTint: [0.8, 0.95, 1.15], fog: { color: '#14202c', density: 0.003 }, lamps: { color: '#ffc890', power: 1.3 }, rim: { color: '#ffd0a0', power: 0.8 },
    sat: 0.95, bloom: 0.11, key: 0.07, highlights: [0.01, 0.008, -0.006] }, NIGHT),

  // Treatments. These keep the light of the place they are used in (see `keep`).
  flashback: L({ keep: true, mono: 1, sat: 0, contrast: 1.3, grain: 0.11, vignette: 0.75, bloom: 0.14, halation: 0.5, lift: [0.02, 0.02, 0.02], fringe: 0 }),
  cctv: L({ keep: true, cctv: 1, sat: 0.25, contrast: 1.15, grain: 0.08, vignette: 0.6, dof: 0, bloom: 0.08, exposure: 0.3, key: 0.14, autoExposure: 0.9, fringe: 0.004 }),
  snapshot: L({ keep: true, flashbulb: 1, sat: 1.15, contrast: 1.18, grain: 0.05, vignette: 0.7, bloom: 0.1, fringe: 0.003, dof: 0.3, autoExposure: 0, tint: [1.02, 1.0, 1.04], sharpen: 0.4 }),
};

// Fields a treatment look takes over; everything else stays as the place had it.
export const TREATMENT = ['mono', 'cctv', 'flashbulb', 'sat', 'contrast', 'grain', 'vignette', 'bloom', 'halation', 'lift', 'fringe', 'dof', 'sharpen'];

// Folds a look's calibration into the values the renderer uses. `cal: false` in env or over opts out;
// `cal: { fit: 0 }` drops only the fitted grade.
export function calibrate(L, id) {
  const c = L.cal; if (L.calibrated) return L;
  if (!c) { const o = { ...L, calibrated: true, lampGain: 1 }; for (const n of ['ambSat', 'lampSat', 'sunSat', 'lampFall', 'balance', 'black', 'toe', 'shoulder', 'slope', 'adapt']) o[n] = BASE[n]; return o; }
  const k = { ...BASE.cal, ...c }, mul = (a, b) => (Array.isArray(a) ? a.map((v, i) => v * b[i]) : a);
  const o = { ...L, calibrated: true };
  // looks without a fit of their own borrow part of the one shared by day or room looks
  const own = GRADE_FIT[id], F = own || (L.toe > 0 && L.night < 0.5 ? GRADE_FIT[L.indoor ? 'room' : 'day'] : null), w = F ? Math.max(0, k.fit ?? 1) * (own ? 1 : 0.6) : 0;
  if (w > 0) {
    const g = [2 ** (F.r * w), 1, 2 ** (F.b * w)], y = 0.2126 * g[0] + 0.7152 + 0.0722 * g[2];
    k.wb = k.wb.map((v, i) => v * g[i] / y); k.ev += F.ev * w; k.sat *= 1 + (F.sat - 1) * w;
    o.slope = (L.slope || 1) * (1 + (F.slope - 1) * w); o.toe = Math.max(0.002, (L.toe || 0) + F.toe * w);
  }
  o.ambient = L.ambient * k.amb; o.bounce = L.bounce * k.bounce; o.exposure = (L.exposure || 0) + k.ev;
  o.sun = { ...L.sun, power: (L.sun.power || 0) * k.sun };
  o.tint = mul(L.tint, k.wb); o.wb = Array.isArray(L.tint) ? [1, 1, 1] : k.wb; o.sat = L.sat * k.sat; o.contrast = L.contrast + k.con; o.haze = L.haze * k.haze; o.skyK = L.skyK * k.sky;
  o.lampGain = k.lamps;
  return o;
}

export function resolveLook(id, env = {}, over = {}, under = null) {
  let base = LOOK[id] || LOOK.neutral;
  if (base.keep) {
    const u = under || LOOK.neutral, t = {};
    for (const k of TREATMENT) t[k] = base[k];
    if (id === 'cctv') { t.autoExposure = base.autoExposure; t.key = Math.max(u.key, base.key); t.adapt = [1.5, 1.5]; t.slope = 1; }
    if (id === 'snapshot') { t.autoExposure = 0; t.tint = base.tint; t.wb = [1, 1, 1]; t.balance = 0; t.slope = 1; }
    if (id === 'flashback') { t.shadows = [0, 0, 0]; t.highlights = [0, 0, 0]; t.tint = [1, 1, 1]; t.wb = [1, 1, 1]; }
    return merge(merge(merge(u, normalise(env)), t), normalise(over));
  }
  const e = normalise(env), byLook = env?.looks || {}, per = byLook[id] || (base.night > 0.5 ? byLook.night : byLook.day);
  return merge(per ? merge(merge(base, e), normalise(per)) : merge(base, e), normalise(over));
}

// Accepts the friendlier spellings allowed in `env`.
export function normalise(e) {
  if (!e) return {};
  const o = { ...e };
  if (o.interior !== undefined) { o.indoor = o.interior; delete o.interior; }
  if (o.wetness !== undefined) { o.wet = o.wetness; delete o.wetness; }
  if (Array.isArray(o.sun)) o.sun = { dir: o.sun };
  else if (o.sun === false || o.sun === null) o.sun = { power: 0, shadow: false };
  else if (o.sun && (o.sun.az !== undefined || o.sun.el !== undefined) && !o.sun.dir) o.sun = { ...o.sun, dir: null };
  if (typeof o.fog === 'number') o.fog = { density: o.fog };
  else if (o.fog === false) o.fog = { density: 0 };
  if (Array.isArray(o.shafts)) delete o.shafts;
  if (o.sunShafts !== undefined) { o.shafts = o.sunShafts; delete o.sunShafts; }
  for (const k of ['lights', 'probes', 'probe', 'windows', 'decals', 'clutter', 'baked', 'looks', 'box']) delete o[k];
  if (typeof o.rim === 'number') o.rim = { power: o.rim };
  if (typeof o.saturation === 'number') { o.sat = o.saturation; delete o.saturation; }
  if (o.hdri && o.sky === undefined && !/^(room|city)/.test(o.hdri) && !o.indoor) o.sky = o.hdri;
  return o;
}

export function sunDir(sun) {
  if (sun.dir) { const l = Math.hypot(...sun.dir) || 1; return sun.dir.map(v => v / l); }
  const az = (sun.az ?? 220) * Math.PI / 180, el = (sun.el ?? 45) * Math.PI / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
}
