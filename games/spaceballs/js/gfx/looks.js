// Lighting and grade presets, one for every id in core/vocab.js LOOKS, plus a few extras.
// Fields are described in README.md. Interiors follow the film: soft, frontal, faintly smoky, faces always readable.

// A soundstage interior. The key comes down through the ceiling; `counter` opens the shadow side.
const room = (ibl, o) => ({ sky: 'grad', zen: 0x000000, hor: 0x000000, noSky: true, ibl, iblGain: 1.2, iblSat: 0.5, amb: 1.05, az: -0.8, el: 0.95, power: 1.2, sun: 0xfff0e0, fog: 0x0c0c10, dens: 0.01, fall: 0, fogSun: 0,
  exp: 1.25, hemi: 0.6, hemiC: 0x9098a8, fill: 0.24, rim: 0.4, rays: 0, flare: 0, shadowR: 16, indoors: true, counter: 0.35, haze: 0.0028, sat: 0.98, con: 1.04, vig: 0.38, grain: 0.028, halation: 0.4,
  shade: [0.98, 1, 1.03], high: [1.02, 1, 0.98], lift: [0.008, 0.008, 0.01], corners: 0.4, ceilFall: 0.3, pools: 0.3, ...o });

// Hard single-source light on black, as on a miniature stage.
const vacuum = o => ({ sky: 'space', az: -0.7, el: 0.4, power: 3.6, sun: 0xfff6ee, fog: 0x05060a, dens: 0.00004, fall: 0, fogMax: 0.2, fogStart: 400, fogSky: 0, fogSun: 0, amb: 1.3, ibl: 'soundstage', iblGain: 0.9, iblSat: 0.3, iblTint: [0.85, 0.92, 1.08],
  hemi: 0.22, hemiC: 0x8090b0, bounce: 0x10141c, exp: 1.1, bloom: 0.085, streak: 0.5, flare: 0.7, rays: 0.25, shadowR: 60, fill: 0.15, rim: 0.45, aloft: true, counter: 0.08, counterC: 0x7090c0,
  sat: 1.02, con: 1.06, vig: 0.3, grain: 0.022, lift: [0, 0, 0.002], shade: [0.97, 1, 1.05], high: [1.02, 1, 0.98], halation: 0.25, ...o });

export const LOOKS = {
  space: vacuum({ neb1: [0.12, 0.2, 0.42], neb2: [0.26, 0.15, 0.24], neb: 0.8 }),
  spaceWarm: vacuum({ az: 2.2, el: 0.25, power: 3.4, sun: 0xffd8b0, neb1: [0.42, 0.2, 0.1], neb2: [0.3, 0.12, 0.3], band: [0.04, 0.032, 0.028], neb: 1.1, seed: 3, fog: 0x0c0808, iblTint: [1.08, 0.92, 0.85], hemiC: 0xb09888, counterC: 0x9080a0 }),

  // Spaceball One: cool grey, soft overhead banks, a little haze.
  bridge: room('hangar', { iblSat: 0.2, iblTint: [0.95, 1, 1.08], sun: 0xe4ecff, power: 1.25, amb: 1.2, fog: 0x10131a, dens: 0.012, hemiC: 0x8c98ac, hemi: 0.75, rim: 0.55, rimC: 0xb8c8ff, shadowR: 22, shade: [0.95, 0.99, 1.07], high: [1.01, 1, 1], sat: 0.92, haze: 0.0035, counter: 0.45 }),
  bridgeRed: room('hangar', { iblSat: 0.2, iblTint: [1.6, 0.45, 0.4], sun: 0xff7060, power: 1.2, fog: 0x1a0606, dens: 0.014, hemiC: 0xc05050, hemi: 0.9, exp: 1.5, fill: 0.32, fillC: 0xff8070, rim: 0.6, shadowR: 22, haze: 0.004, lampK: 0.8, lampTint: 0xff3020, glowK: 0.8, gainC: [1.08, 0.9, 0.88] }),
  // The motor home: tungsten, wood and beige.
  rv: room('bistro', { iblGain: 1.25, iblSat: 0.5, iblTint: [1.05, 1, 0.92], sun: 0xffdcb0, power: 1.0, amb: 1.15, fog: 0x16100a, dens: 0.006, hemiC: 0xc4a888, hemi: 0.7, bounce: 0x4a3420, fill: 0.28, shadowR: 8, el: 1.05, high: [1.03, 1, 0.95], shade: [1.01, 1, 0.97], sat: 0.92, pools: 0.15, counter: 0.45, haze: 0.0015, bounceK: 0.6 }),
  car: room('softbox', { iblSat: 0.3, iblGain: 0.9, sun: 0xfff4ec, power: 1.0, amb: 1.0, exp: 0.9, fog: 0x101014, dens: 0.004, hemiC: 0xc0bcc4, hemi: 0.55, fill: 0.26, shadowR: 6, pools: 0.1, counter: 0.4, lampK: 0.7, con: 1.07, vig: 0.45 }),
  // White, gold and daylight through tall windows.
  chapel: room('gallery', { iblGain: 1.3, iblSat: 0.5, iblTint: [1.03, 1, 0.97], sun: 0xfff0dc, power: 1.8, el: 0.75, amb: 1.15, fog: 0x221f1a, dens: 0.006, hemiC: 0xc8c0b4, hemi: 0.7, bounce: 0x50463a, shadowR: 26, vol: 0.003, exp: 1.25, fill: 0.26, sat: 1.03, con: 1.05, bloom: 0.075, halation: 0.45, ceilFall: 0.2, pools: 0.3, bounceK: 0.6, gi: 0.6 }),
  palace: room('ballroom', { iblGain: 1.3, iblSat: 0.4, iblTint: [1.06, 1, 0.92], sun: 0xfff0dc, power: 1.6, amb: 1.15, fog: 0x1a1612, dens: 0.006, hemiC: 0xc4b8a8, hemi: 0.7, bounce: 0x4a3c2c, exp: 1.25, shadowR: 20, fill: 0.26, sat: 1.04, ceilFall: 0.2, bounceK: 0.6, gi: 0.6 }),

  day: { sky: 'day', az: -2.3, dens: 0.0012, fall: 0.01, exp: 0.9, amb: 1.1, power: 3.2, shadowR: 30, sat: 1.04, grain: 0.02 },
  golden: { sky: 'afternoon', az: -2.1, dens: 0.0018, fall: 0.015, power: 3.3, sun: 0xffc890, fog: 0xc8a888, fogSun: 0.7, rays: 0.6, exp: 1.0, amb: 1.2, shadowR: 30, high: [1.06, 1, 0.92], shade: [0.96, 0.98, 1.06], grain: 0.022 },
  // Cloudless hard blue over pale sand.
  desert: { sky: 'noon', az: -2.0, el: 0.8, gain: 0.8, skySat: 1.15, polar: [[0.09, 0.24, 0.5], [0.19, 0.39, 0.68], 0.9], dens: 0.0007, fall: 0.012, fogSky: 250, exp: 0.85, amb: 0.95, power: 3.6, sun: 0xfff2e2, fog: 0x90a8c4, fogSun: 0.2, high: [1.03, 1, 0.96], shade: [0.97, 0.99, 1.05], sat: 1.0, con: 1.07, vig: 0.3, grain: 0.02, rays: 0.3, flare: 0.4, shadowR: 30, fill: 0.16, bounceK: 1.1 },
  desertHarsh: { sky: 'noon', az: -1.6, el: 1.15, gain: 0.9, skySat: 0.85, polar: [[0.08, 0.23, 0.5], [0.2, 0.4, 0.68], 0.9], dens: 0.001, fall: 0.012, fogSky: 250, exp: 0.92, amb: 1.0, power: 3.9, sun: 0xfff0d8, fog: 0xa0b0c4, fogSun: 0.25, high: [1.06, 1.01, 0.93], con: 1.1, sat: 0.98, vig: 0.4, grain: 0.024, shadowR: 30, fill: 0.16, heat: 0.6, bloom: 0.08 },
  dusk: { sky: 'dusk', az: -2.0, skySat: 0.75, dens: 0.003, fall: 0.02, power: 1.4, sun: 0xffb088, exp: 1.4, amb: 2.0, stars: 0.5, hemi: 0.55, hemiC: 0x7078a0, fill: 0.22, rim: 0.4, shadowR: 30, shade: [0.95, 0.98, 1.08], sat: 0.9, grain: 0.03 },
  // Moonlight: deep blue, dark ground, firelight carries the faces.
  night: { sky: 'night', az: -2.2, el: 0.6, gain: 0.35, tint: [0.6, 0.8, 1.4], horGlow: [0.012, 0.03, 0.08], horGlowFall: 7, disc: 0, glow: 0, dens: 0.004, fall: 0.02, fog: 0x05080f, power: 0.7, sun: 0x9cb0f0, exp: 1.6, amb: 3.5, stars: 1.3, neb: 0.25, neb1: [0.1, 0.14, 0.3], neb2: [0.1, 0.12, 0.25], hemi: 0.55, hemiC: 0x6070a0, fill: 0.26, fillC: 0xa0b0e0, rim: 0.7, rimC: 0x80a0ff, fogSun: 0, flare: 0, rays: 0, glowK: 1.2, shadowR: 26, shade: [0.93, 0.98, 1.1], high: [1.06, 1, 0.92], sat: 0.92, vig: 0.45, grain: 0.035, haze: 0.004, lampK: 1.3 },

  // Torchlit stone.
  temple: room('crypt', { iblGain: 1.2, iblSat: 0.5, iblTint: [1.2, 1, 0.8], sun: 0xffc088, power: 1.1, amb: 1.05, fog: 0x100b06, dens: 0.018, hemiC: 0xa08868, hemi: 0.6, bounce: 0x3a2a18, exp: 1.4, fill: 0.28, rim: 0.55, shadowR: 22, weather: 'motes', vol: 0.003, haze: 0.0035, ceilFall: 0.45, high: [1.03, 1, 0.95], sat: 0.92, vig: 0.45, lampK: 0.85 }),
  lair: room('bar', { iblSat: 0.7, iblTint: [1.2, 0.75, 0.65], sun: 0xffb090, power: 1.05, fog: 0x140806, hemiC: 0xa07868, exp: 1.4, shadowR: 10, fill: 0.28 }),
  // The presidential suite: sleek grey, black lacquer, cool strips of light.
  office: room('garage', { iblGain: 1.3, iblSat: 0.25, iblTint: [0.96, 1, 1.06], sun: 0xeef2ff, power: 1.25, amb: 1.2, fog: 0x0e1014, dens: 0.008, hemiC: 0x9aa0ac, hemi: 0.7, shadowR: 14, sat: 0.94, con: 1.06, rim: 0.5, rimC: 0xc0d0ff }),
  control: room('lab', { iblGain: 1.3, iblSat: 0.3, iblTint: [0.94, 1, 1.08], sun: 0xe0e8ff, power: 1.3, amb: 1.2, fog: 0x0c1016, hemiC: 0x98a4b8, hemi: 0.75, rim: 0.5, shadowR: 20, sat: 0.95, pools: 0.15 }),
  // Night in the capital: sodium haze, wet-looking grey.
  city: { sky: 'night', az: -2.2, el: 0.7, gain: 0.5, tint: [0.9, 0.9, 1.1], horGlow: [0.05, 0.035, 0.03], horGlowFall: 5, disc: 0, glow: 0, ibl: 'rooftop', iblGain: 1, iblSat: 0.5, dens: 0.008, fall: 0.02, fog: 0x14141a, power: 0.9, sun: 0xb0b8e0, exp: 1.5, amb: 1.0, stars: 0.25, hemi: 0.7, hemiC: 0x8088a0, fill: 0.3, rim: 0.6, fogSun: 0, flare: 0, rays: 0, glowK: 1.2, shadowR: 28, haze: 0.005, sat: 0.95, grain: 0.035, counter: 0.3 },
  prison: room('garage', { iblSat: 0.3, iblTint: [0.95, 1, 1.02], sun: 0xe0e6ee, power: 1.2, amb: 1.2, fog: 0x0c0d0e, dens: 0.016, hemiC: 0x8c9298, hemi: 0.8, exp: 1.4, shadowR: 18, sat: 0.9, haze: 0.004, pools: 0.4 }),
  alarm: room('hangar', { iblSat: 0.2, iblTint: [1.8, 0.35, 0.3], sun: 0xff5848, power: 1.3, fog: 0x1c0505, dens: 0.016, hemiC: 0xd04040, hemi: 0.95, exp: 1.55, fill: 0.34, fillC: 0xff7060, rim: 0.7, shadowR: 20, haze: 0.0045, pulse: 0.3, lampK: 0.8, lampTint: 0xff2010, glowK: 0.7, gainC: [1.12, 0.82, 0.8], shade: [1.05, 0.95, 0.95] }),
  canal: room('boiler', { iblSat: 0.4, iblTint: [1.15, 0.8, 0.78], sun: 0xffc8b8, power: 1.1, fog: 0x120a0a, dens: 0.012, hemiC: 0xa08888, hemi: 0.8, exp: 1.45, shadowR: 40, fill: 0.28, haze: 0.004 }),
  // Roadside diner: warm fluorescents, chrome and red neon.
  diner: room('bistro', { iblGain: 1.25, iblSat: 0.5, iblTint: [1.05, 1, 0.95], sun: 0xfff0e0, power: 1.15, amb: 1.1, fog: 0x141010, dens: 0.005, hemiC: 0xc4b4ac, hemi: 0.65, exp: 1.2, shadowR: 14, fill: 0.28, sat: 1.04, pools: 0.2, counter: 0.4, bounceK: 0.6, lampK: 0.8 }),
  // Late sun across the shore, so that shots up and down the beach are both lit from the side.
  beach: { sky: 'azure', az: -2.75, el: 0.55, gain: 0.8, polar: [[0.08, 0.22, 0.48], [0.3, 0.48, 0.68], 0.8], dens: 0.0008, fall: 0.012, fogSky: 300, fogSun: 0.25, glow: 0.15, power: 3.3, sun: 0xffeed8, exp: 0.9, amb: 1, fog: 0x98b0c8, shadowR: 40, sat: 1.05, grain: 0.02, high: [1.04, 1, 0.95] },
  studio: room('soundstage', { iblSat: 0.2, sun: 0xffffff, power: 1.5, el: 0.8, amb: 1.3, fog: 0x18181c, dens: 0.008, hemiC: 0xb0b0b8, hemi: 0.8, exp: 1.2, pools: 0.1 }),

  // Extras beyond the shared vocabulary.
  hangar: room('hangar', { iblSat: 0.3, sun: 0xe8eeff, power: 1.4, amb: 1.3, fog: 0x101216, dens: 0.012, hemiC: 0x909aa8, shadowR: 30, vol: 0.003, haze: 0.004, pools: 0.35 }),
  engine: room('boiler', { iblSat: 0.5, iblTint: [1.05, 0.98, 0.92], sun: 0xffe0c0, power: 1.1, fog: 0x100e0c, dens: 0.016, hemiC: 0x989088, exp: 1.45, fill: 0.28, rim: 0.55, shadowR: 20, haze: 0.0045, pools: 0.4 }),
  infrared: room('hangar', { iblSat: 0.1, iblTint: [1.8, 0.3, 0.25], sun: 0xff5040, power: 1.1, fog: 0x1c0404, dens: 0.01, hemiC: 0xd04040, hemi: 1, exp: 1.6, fill: 0.34, fillC: 0xff6050, rim: 0.6, shadowR: 10, lampK: 0.7, lampTint: 0xff2010, glowK: 0.7, gainC: [1.15, 0.75, 0.72] }),
  sunset: { sky: 'clear', az: -2.1, dens: 0.002, fall: 0.015, power: 2.8, sun: 0xffa868, fogSun: 0.8, rays: 0.7, exp: 1.05, amb: 1.3, shadowR: 30, fill: 0.18, rim: 0.5 },
  overcast: { sky: 'overcast', az: -2.0, dens: 0.003, fall: 0.015, power: 1.2, exp: 1.1, amb: 1.5, shadowR: 30, sat: 0.9, fill: 0.18 },
  nebula: vacuum({ neb: 3, neb1: [0.15, 0.3, 0.6], neb2: [0.5, 0.15, 0.35], band: [0.05, 0.05, 0.06], seed: 1.4 }),
  dark: room('hangar', { iblSat: 0.2, iblTint: [0.8, 0.9, 1.2], sun: 0xa0b8ff, power: 0.5, amb: 0.6, fog: 0x04060a, dens: 0.02, hemiC: 0x6070a0, hemi: 0.5, exp: 1.6, fill: 0.3, rim: 0.8, rimC: 0x80a0ff, lampK: 0.6, pools: 0.5 }),
};

// A look is an id, or { base, ...overrides }.
export function resolveLook(l, more) {
  const id = typeof l === 'string' ? l : l?.base;
  const o = typeof l === 'string' ? { ...(LOOKS[l] || LOOKS.studio) } : { ...(LOOKS[l?.base] || LOOKS.studio), ...l };
  o.id = LOOKS[id] ? id : 'studio';
  const r = more ? { ...o, ...more } : o;
  // which fields the set itself chose, so that a look authored afresh keeps them
  Object.defineProperty(r, 'own', { value: [...(l && typeof l === 'object' ? Object.keys(l) : []), ...(more ? Object.keys(more) : [])], configurable: true });
  return r;
}
