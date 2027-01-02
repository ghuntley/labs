// Light and grade for each place of the friday and morning acts, laid over what its view returns.
// The aim is the film's: less ambient, keys from windows and practicals, dense blacks and a neutral balance.
//
// LIGHT[place] or LIGHT['place@look'] (the narrower entry wins):
//   env     fields for R.setEnv, merged over the view's own
//   lamps   multiplier on the power of the lamps the view declared
//   cool    0..1 pulls those lamps toward white
//   keys    extra lamps [pos, at, color, power, range, { angle, shadow, pri, glow }]
//   zones   [{ box: [x0, z0, x1, z1], env }] a different grade while the lens is inside (rooms within outdoor sets)
//   rich    env laid over the rest when the view built its authored version and placed its own lamps (k.ownLight)

const crush = (b, r = 0, g = 0, bl = 0) => [-b + r, -b + g, -b + bl];
const cool = (k = 1) => [1 - 0.1 * k, 1, 1 + 0.1 * k];
// Shared character of the stock: cool shadows, clean highlights, little frontal fill.
const STOCK = { contrast: 1.24, shadows: crush(0.012, -0.006, 0.002, 0.006), highlights: [0, 0.008, 0.004], charFill: 0.08, rim: { power: 0.35 }, ao: 1.3, contact: 0.8 };
const DAY = { ...STOCK, ambient: 0.62, bounce: 0.8, haze: 0.0015, rays: 0.2, autoExposure: 0.4, sun: { power: 4.2, soft: 0.8 }, vignette: 0.42 };
const ROOM = { ...STOCK, ambient: 0.3, bounce: 0.75, haze: 0.006, autoExposure: 0.45, vignette: 0.5, fog: { density: 0.001 } };
// Los Angeles: soft, slightly hazy, close to neutral.
const LA = { ...DAY, sky: 'clear', skyTint: [1.02, 1.0, 0.98], skySat: 0.75, ambientTint: [0.98, 1.0, 1.02], sun: { power: 4.0, soft: 1.0, color: '#fff0de' }, fog: { color: '#c8ccc8', density: 0.0012, sun: 0.6 }, tint: [0.98, 1.0, 1.0], highlights: [0.006, 0.008, 0] };
// Las Vegas by day: hard sun, deep shade, a little cyan in the whites.
const VEGAS = { ...DAY, sky: 'clear', skySat: 1.15, skyTint: [0.86, 1.0, 1.12], sun: { power: 4.6, soft: 0.7, color: '#fff6ea' }, fog: { density: 0.0005 }, tint: [0.95, 1.01, 1.0], sat: 1.05, contrast: 1.28, highlights: [-0.008, 0.012, 0.012] };
const DESERT = { ...DAY, ambient: 0.6, ambientTint: [1.0, 1.0, 0.98], sun: { power: 4.6, soft: 0.7, color: '#fff4e2' }, tint: [0.97, 1.01, 0.96], sat: 1.15, contrast: 1.26, glare: 0, skySat: 1.15, highlights: [0, 0.012, 0.004] };
// Blue hour turning to night: no violet.
const DUSK = { ...STOCK, sky: 'dusk', skyTint: [0.62, 0.86, 1.25], skySat: 0.55, skyK: 0.32, skyGlow: 0.03, skyGlowColor: '#ffb070', sun: { power: 0.5, color: '#ffc8a0' }, ambient: 0.4, ambientTint: [0.78, 0.95, 1.15], fog: { color: '#1c2a34', density: 0.0008, sun: 0.2 }, tint: [0.92, 1.01, 1.04], shadows: crush(0.015, -0.012, 0.004, 0.01), highlights: [0.01, 0.008, -0.004], rim: { color: '#9cc8e8', power: 0.6 }, night: 0.85, key: 0.07, exposure: -0.3, sat: 1.05, bloom: 0.12 };
const NIGHT = { ...STOCK, skyK: 0.016, skyTint: [0.5, 0.85, 1.25], skyGlow: 0.016, skyGlowColor: '#3a88a8', sun: { power: 0.35, color: '#8cc8ff' }, ambient: 0.17, ambientTint: [0.68, 0.95, 1.18], fog: { color: '#0a161e', density: 0.0005 }, tint: [0.9, 1.03, 1.04], shadows: crush(0.004, -0.01, 0.005, 0.008), highlights: [0, 0.01, 0.008], rim: { color: '#58c8ff', power: 1.0 }, charFill: 0.16, key: 0.05, exposure: 0.1, sat: 1.05, bloom: 0.13, bloomAt: 0.7, vignette: 0.55, haze: 0.004 };

export const LIGHT = {
  // ------------------------------------------------------------ friday
  'fri-garden': { env: { ...LA, exposure: 0.2, sat: 0.88, ambient: 0.8, tint: [1.05, 0.99, 1.04], sun: { power: 3.8, soft: 1.2, color: '#fff2e4' }, contrast: 1.18, shotLight: { fill: 0.3 } } },
  'driveway@la_day': { env: { ...LA, exposure: -0.6, sat: 1.0, ambient: 0.6, ambientTint: [0.9, 1.01, 1.06], tint: [0.9, 1.02, 1.02], sun: { az: 150, el: 38, power: 4.4, soft: 0.9, color: '#fff4e6' }, contrast: 1.28, key: 0.12, shotLight: { fill: 0.25 } } },
  'fri-study': {
    env: { ...ROOM, hdri: 'room_day', ambient: 0.26, ambientTint: [0.82, 1.03, 1.12], sun: { power: 3.6, color: '#f4f6ff' }, tint: [0.84, 1.02, 1.14], exposure: -0.15, key: 0.09, contrast: 1.22, sat: 1.0, charFill: 0.14, vignette: 0.55, shadows: crush(0.006, -0.012, 0.006, 0.01), autoLight: false, shotLight: { preset: 'side', fill: 0.18, from: [-2.6, 2, -3.6] } },
    lamps: 0.8, cool: 0.45,
    keys: [[[-2.6, 2.5, -3.5], [0, 1.2, -0.3], '#e4eeff', 16, 9, { angle: 0.75, shadow: true, pri: 40 }], [[4.4, 2.4, -1.4], [0, 1.3, -0.2], '#e8f0ff', 16, 9, { angle: 0.7, shadow: true, pri: 38 }], [[2.2, 2.6, 2.6], [0, 1.4, -0.3], '#fff0e0', 6, 8, { angle: 0.7, pri: 30, motivate: false }]],
  },
  'fri-school': {
    env: { ...LA, exposure: -0.2, sat: 0.95, tint: [0.95, 1.01, 1.02], shotLight: { zones: [{ box: [-5, 0, -14, 5, 3.2, -6], light: { preset: 'side', fill: 0.25 } }] } },
    lamps: 0.6, cool: 0.5,
    zones: [{ box: [-5.2, -14.2, 5.2, -6], env: { exposure: -0.9, contrast: 1.28, tint: [0.9, 1.02, 1.0], sat: 1.0, vignette: 0.55, shadows: crush(0.02, -0.01, 0.006, 0.004) } }],
  },
  'fri-home': {
    env: { ...ROOM, hdri: 'room_day', ambient: 0.3, ambientTint: [0.92, 1.0, 1.08], sun: { power: 4.2, color: '#fff6ec' }, tint: [0.9, 1.0, 1.1], exposure: -0.3, key: 0.1, sat: 1.0, contrast: 1.24, vignette: 0.45, shadows: crush(0.015, -0.008, 0.002, 0.008), autoLight: false, shotLight: { preset: 'side', fill: 0.25, soft: 1.3, from: [-1.8, 1.8, 3.8] } },
    lamps: 0.6, cool: 0.6,
    keys: [[[-0.6, 2.2, 3.7], [-2.2, 1.0, 1.6], '#eef4ff', 10, 8, { angle: 0.9, shadow: true, pri: 40 }], [[-3.6, 2.3, 0.2], [-1.8, 1.1, 2.4], '#fff4e8', 7, 7, { angle: 0.7, pri: 30, motivate: false }]],
  },
  'highway@desert_day': { env: { ...DESERT, exposure: -0.25, ambient: 0.7, tint: [0.99, 1.01, 0.95], sun: { az: 290, el: 36, power: 4.6, soft: 0.7, color: '#fff2e0' }, shadows: crush(0.022, -0.006, 0.002, 0.004), shotLight: { fill: 0.3 } } },
  'highway@vegas_dusk': { env: { ...DUSK, skyK: 0.6, sun: { power: 1.6, color: '#ffc090', az: 285, el: 8 }, ambient: 0.6, exposure: 0, key: 0.1, night: 0.6 } },
  'highway@desert_dawn': { env: { ...STOCK } },
  'fri-gas': {
    env: { ...DESERT, exposure: -0.1, tint: [0.95, 1.02, 0.96], sat: 1.25, shotLight: { zones: [{ box: [-7, 0, -18, 7, 3.4, -10], light: { preset: 'side', fill: 0.25, from: [0, 1.8, -10] } }] } },
    lamps: 0.55,
    keys: [[[1.0, 2.2, -10.4], [3.0, 1.3, -13.5], '#fff6ea', 18, 9, { angle: 0.8, shadow: true, pri: 30 }]],
    zones: [{ box: [-7.2, -18.2, 7.2, -10], env: { exposure: -0.9, contrast: 1.3, tint: [0.97, 1.0, 0.98], sat: 1.08, vignette: 0.55, shadows: crush(0.025, -0.006, 0.004, 0.006) } }],
  },
  'fri-service': { env: { ...ROOM, ambient: 0.28, exposure: -0.2, vignette: 0.55, haze: 0.01 }, lamps: 0.9 },
  lobby: {
    env: { ...ROOM, hdri: 'room_day', ambient: 0.36, ambientTint: [0.98, 1.0, 1.0], tint: [0.9, 1.02, 1.04], exposure: -0.3, key: 0.12, sat: 0.92, contrast: 1.26, shadows: crush(0.022, -0.008, 0.006, 0.004), highlights: [0.004, 0.012, -0.004], vignette: 0.5, bloom: 0.08, shotLight: { fill: 0.25 } },
    lamps: 0.7, cool: 0.5,
    keys: [[[3.5, 5.5, -4.5], [0, 1.2, -7.5], '#fff0dc', 70, 14, { angle: 0.6, shadow: true, pri: 60 }], [[-3, 6.5, 6], [0, 1.5, 3], '#fff0dc', 80, 14, { angle: 0.55, shadow: true, pri: 50 }]],
  },
  'roof@vegas_night': { env: { ...NIGHT, ambient: 0.24, exposure: 0.4, key: 0.06, charFill: 0.22, shotLight: { fill: 0.16, rim: 1.6, rimColor: '#58c8ff' } }, rich: { fog: { density: 0.00035 } } },
  'roof@vegas_day': { env: { ...VEGAS, exposure: -0.4, ambient: 0.55, shotLight: { fill: 0.3 } }, rich: { ambient: 0.42, exposure: -0.35, sun: { az: 105, el: 36, power: 4.8 }, fog: { density: 0.00022, color: '#a8bccc' }, haze: 0.0006 } },

  // ------------------------------------------------------------ morning
  'villa@villa_night': {
    env: { ...ROOM, hdri: 'room_cool', ambient: 0.16, ambientTint: [0.8, 1.0, 1.12], tint: [0.84, 1.04, 1.08], exposure: 0.1, key: 0.065, sat: 1.15, contrast: 1.26, shadows: crush(0.012, -0.012, 0.006, 0.008), highlights: [-0.004, 0.01, 0.006], rim: { color: '#a8d0e8', power: 0.6 }, bloom: 0.1, shotLight: { fill: 0.2 } },
    rich: { tint: [0.8, 1.04, 1.14], exposure: 0.25 },
    lamps: 0.6, cool: 0.6,
    keys: [[[-3, 3.0, -4.4], [0.5, 1.2, 1.5], '#8cc4e8', 30, 14, { angle: 0.8, shadow: true, pri: 40 }], [[-8.2, 2.8, -1.4], [-10.5, 1.0, 1.5], '#ffe8d0', 12, 8, { angle: 0.8, pri: 20 }]],
  },
  'villa@villa_wreck': {
    env: { ...ROOM, ambient: 0.24, ambientTint: [0.96, 1.02, 1.02], sun: { power: 5.5, color: '#fff6ec' }, tint: [0.96, 1.01, 1.01], exposure: -0.6, key: 0.1, charFill: 0.12, sat: 1.05, contrast: 1.28, glare: 0, halation: 0.1, haze: 0.008, shafts: 0.8, bloom: 0.07, shadows: crush(0.012, -0.006, 0.004, 0.006), vignette: 0.5, shotLight: { preset: 'side', fill: 0.2 } },
    rich: { ambient: 0.3, exposure: -0.45, key: 0.1, bounce: 1.0, tint: [0.92, 1.01, 1.05], sun: { az: 335, el: 26, power: 5 }, wear: 0.8 },
    lamps: 0.75, cool: 0.5,
    keys: [[[-2.5, 2.9, -4.4], [0.5, 1.0, 0.5], '#eef4ff', 34, 14, { angle: 0.85, shadow: true, pri: 40 }], [[11.6, 2.4, -3.4], [8.8, 1.0, -2.4], '#f0f4ff', 18, 7, { angle: 0.8, shadow: true, pri: 30 }]],
  },
  'villa@villa_day': { env: { ...ROOM, ambient: 0.3, exposure: -0.4, sat: 1.0, tint: cool(0.5) }, lamps: 0.7 },
  corridor: { env: { ...ROOM, ambient: 0.35, ambientTint: [0.92, 1.0, 1.08], tint: [0.9, 1.0, 1.1], sat: 0.8, exposure: 0.2 }, cool: 0.5 },
  elevator: {
    env: { ...ROOM, hdri: 'room_day', ambient: 0.4, ambientTint: [0.92, 1.02, 1.06], tint: [0.84, 1.02, 1.14], sat: 0.72, exposure: 0.35, key: 0.15, contrast: 1.2, shotLight: { fill: 0.3, soft: 1.3 } },
    cool: 0.8,
  },
  'forecourt@vegas_day': { env: { ...VEGAS, skySat: 1.2, skyK: 0.95, skyTint: [0.8, 1.0, 1.1], exposure: -0.3, sat: 1.05, tint: [0.94, 1.02, 0.98], shadows: crush(0.025, -0.008, 0.004, 0.006), glare: 0, shotLight: { fill: 0.3 } }, lamps: 0.4 },
  'forecourt@vegas_dusk': { env: { ...DUSK, exposure: 0.1, charFill: 0.14, shotLight: { fill: 0.2 } }, lamps: 0.6, cool: 0.5, keys: [[[3.5, 5.5, -4], [0.3, 1.2, 1.2], '#fff0e0', 60, 14, { angle: 0.6, shadow: true, pri: 60 }], [[-5, 4, 7], [0, 1.3, 1.5], '#80b8e8', 40, 14, { angle: 0.7, pri: 40 }]] },
  'forecourt@vegas_night': { env: { ...NIGHT, exposure: 0 }, lamps: 0.6, cool: 0.4 },
  'strip@vegas_day': { env: { ...VEGAS, exposure: -0.15, sat: 1.2, tint: [0.98, 1.01, 0.95], shadows: crush(0.035, -0.006, 0.004, 0.006), sun: { az: 120, el: 40, power: 4.6, soft: 0.7, color: '#fff6ea' } } },
  'strip@vegas_night': { env: { ...NIGHT, ambient: 0.25, exposure: 0.1, key: 0.06 } },
  'mor-pool': { env: { ...VEGAS, exposure: -0.35, sat: 0.95, tint: [0.99, 1.0, 1.06], shadows: crush(0.035, -0.006, 0.002, 0.008), sun: { az: 320, el: 40, power: 4.6, soft: 0.8, color: '#fff6ec' }, shotLight: { fill: 0.3 } } },
  'mor-lot': { env: { ...VEGAS, sky: 'hazy', skyK: 1.4, skySat: 0.8, skyTint: [0.95, 1.02, 1.05], exposure: 0.1, sat: 1.1, contrast: 1.32, ambient: 0.5, tint: [0.97, 1.02, 0.97], shadows: crush(0.06, -0.006, 0.004, 0.006), sun: { az: 200, el: 45, power: 5, soft: 0.7, color: '#fff8f0' } } },
  'mor-hospital': {
    env: { ...ROOM, ambient: 0.36, ambientTint: [0.78, 1.02, 1.12], tint: [0.84, 1.03, 1.08], exposure: -0.55, key: 0.1, autoExposure: 0.35, sat: 0.95, contrast: 1.24, shadows: crush(0.015, -0.02, 0.006, 0.016), highlights: [-0.012, 0.012, 0.016], charFill: 0.15, haze: 0.008, vignette: 0.55, shotLight: { fill: 0.28, soft: 1.3 } },
    zones: [{ box: [-3.2, -3.2, 3.2, 3.1], env: { exposure: 0.15, tint: [0.9, 1.02, 1.07], sat: 0.95, contrast: 1.18, shadows: crush(0, -0.012, 0.006, 0.014), vignette: 0.45 } }],
  },
  'mor-chapel': {
    env: { ...ROOM, hdri: 'room_day', ambient: 0.3, ambientTint: [1.0, 1.0, 0.98], tint: [0.9, 1.02, 1.02], exposure: -0.4, key: 0.12, sat: 0.92, contrast: 1.26, lift: [0, 0, 0], shadows: crush(0.025, -0.004, 0.004, 0.004), vignette: 0.55, autoLight: false, shotLight: { preset: 'side', fill: 0.22 } },
    lamps: 0.75, cool: 0.5,
    keys: [[[3.8, 3.2, -2.5], [-0.5, 1.3, -4.2], '#fff0e0', 30, 12, { angle: 0.7, shadow: true, pri: 40 }]],
  },
};

const plain = v => v && typeof v === 'object' && !Array.isArray(v);
export function join(a, b) {
  const o = { ...a };
  for (const k in b || {}) o[k] = plain(b[k]) && plain(a[k]) ? join(a[k], b[k]) : b[k];
  return o;
}
export const lightFor = (id, look) => LIGHT[`${id}@${look}`] || LIGHT[id] || null;

// Applies the table to a kit that has finished building. Returns the env to hand the renderer.
export function relight(k, env) {
  const L = lightFor(k.def.id, k.look);
  if (!L || k.lite) return env;
  if (!k.ownLight) {
    for (const l of k.lights) {
      if (L.lamps !== undefined) l.power *= L.lamps;
      if (L.cool) { const c = new k.THREE.Color(l.color), m = Math.max(c.r, c.g, c.b); c.lerp(new k.THREE.Color(m, m, m), L.cool); l.color = '#' + c.getHexString(); }
    }
    for (const [pos, at, color, power, range, o = {}] of L.keys || []) k.light(pos, color, power, range, { at, angle: 0.8, penumbra: 0.8, glow: 0, ...o });
  }
  const E = k.ownLight && L.rich ? join(L.env || {}, L.rich) : L.env;
  const out = join(env, E);
  // the view's per-look overrides would otherwise win over the table
  if (out.looks?.[k.look]) out.looks = { ...out.looks, [k.look]: join(out.looks[k.look], E) };
  if (L.zones?.length && k.real) {
    const base = {};
    for (const z of L.zones) for (const f in z.env) base[f] = out.looks?.[k.look]?.[f] ?? out[f] ?? k.R.look?.[f];
    let now = null;
    k.tick((dt, t, g) => {
      const p = g?.cam?.pos; if (!p) return;
      const z = L.zones.find(({ box: b }) => p[0] > b[0] && p[2] > b[1] && p[0] < b[2] && p[2] < b[3]) || null;
      if (z === now) return;
      const jump = !g.control || g.cine || t < 0.5; now = z;
      const over = join(g.lookOver || {}, z ? z.env : base);
      k.R.setLook(g.lookId || k.look, over, jump ? 0 : 0.8);
    });
  }
  return out;
}
