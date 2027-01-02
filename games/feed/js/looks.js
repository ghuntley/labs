// Lighting, weather and grade for each mood named in the script.
const EARTH = (az = -1.2, el = 0.3, r = 0.09) => [az, el, r, [1, 1, 1], 1];
const LUNA = (az = -0.4, el = 0.05, r = 0.3) => [az, el, r, [1, 1, 1], 0];
const OUT = { az: 2.2, dens: 0.0012, fall: 0.004, fogSky: 3000, exp: 1, amb: 1.2, shadowR: 40, ground: [0.28, 0.28, 0.26], hemi: 0.4, bounce: 0x403830, sat: 1.08 };
const NIGHT = { ...OUT, sky: 'night', power: 0.7, sun: 0x90a8ff, exp: 1.5, amb: 1.8, stars: 1.2, hemi: 0.6, hemiC: 0x6070a0, disc: 0, glow: 0, fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0, rays: 0, dens: 0.002, night: 1, glowK: 1.2, bloom: 0.1, ground: [0.03, 0.035, 0.05] };
const GREY = { ...OUT, sky: 'overcast', power: 1.1, sun: 0xdde4ee, minEl: 0.7, exp: 1.4, amb: 1.9, hemi: 0.9, hemiC: 0xc0c8d4, bounce: 0x504838, fogSun: 0.05, fogK: 1.5, rays: 0, flare: 0, sat: 0.9, dens: 0.002, fill: 0.2 };
const SPACE = { sky: 'space', az: 2.4, el: 0.45, power: 3.2, sun: 0xfff6ec, neb1: [0.03, 0.04, 0.1], neb2: [0.06, 0.03, 0.07], dens: 0, amb: 1.5, exp: 1.05, hemi: 0.5, hemiC: 0x8090b0, bounce: 0x404048, fill: 0.2, rim: 0.5, rays: 0, flare: 0.4, bloom: 0.09, phase: 0.75, shadowR: 40, bodies: [EARTH()] };
const DREAM = { sky: 'grad', stars: 1, power: 1.6, el: 0.7, az: 2, glow: 0.5, dens: 0.012, fall: 0, fogSun: 0.2, fogMax: 1, white: 1, amb: 1.4, exp: 1, hemi: 1, bloom: 0.14, rays: 0, flare: 0, fill: 0.3, rim: 0.7, weather: 'motes', noShadow: true, vig: 0.5 };

export const LOOKS = {
  day: { ...OUT, sky: 'day', power: 3.2, exp: 0.9, fogK: 0.7 },
  summer: { ...OUT, sky: 'clear', power: 3.3, exp: 0.85, fogK: 0.7, dens: 0.0012, high: [1.06, 1, 0.94], sat: 1.15 },
  golden: { ...OUT, sky: 'golden', minEl: 0.28, power: 3.2, sun: 0xffc088, exp: 1.2, amb: 1.7, hemi: 0.7, hemiC: 0xa0a8c0, fill: 0.18, dens: 0.0014, fogSun: 0.7, rays: 0.8, high: [1.06, 1, 0.92] },
  sunset: { ...OUT, sky: 'sunset', minEl: 0.22, power: 2.8, sun: 0xffa868, exp: 1.15, amb: 1.6, hemi: 0.7, hemiC: 0xa0a0c8, fill: 0.2, dens: 0.0012, fogSun: 0.8, rays: 0.8, night: 0.4 },
  dusk: { ...OUT, sky: 'dusk', power: 1.0, sun: 0x9aa8e0, exp: 1.6, amb: 2.1, stars: 0.6, hemi: 0.85, hemiC: 0x7080b0, fill: 0.22, rim: 0.4, dens: 0.0018, night: 0.8, glowK: 1.2, ground: [0.06, 0.06, 0.08] },
  night: { ...NIGHT },
  overcast: { ...GREY },
  low: { ...GREY, sky: 'broken', power: 1.6, sun: 0xfff0d8, exp: 1.25, amb: 1.6, dome: 1, desat: 0.35, tint: [1, 0.97, 0.9], sat: 0.85, bodies: [[-1.9, 0.6, 0.05, [1, 0.9, 0.7], 2]], disc: 0, fogK: 1.1 },
  rain: { ...GREY, sky: 'storm', tint: [0.85, 0.95, 1.1], power: 0.9, sun: 0xc0cce0, exp: 1.6, amb: 2.2, wet: 0.9, weather: 'rain', wind: 1.6, dens: 0.004, night: 0.5 },
  storm: { ...GREY, sky: 'storm', tint: [0.75, 0.82, 1.0], gain: 0.8, power: 0.9, sun: 0xa0a8e0, exp: 1.6, amb: 2.3, wet: 0.8, weather: 'rain', wind: 2.4, dens: 0.004, night: 0.6, lightning: 1 },
  toxic: { ...GREY, sky: 'overcast', tint: [1.05, 1.0, 0.75], power: 1.8, sun: 0xffe8b0, exp: 1.4, fog: 0x8a8a70, fogK: 0.9, dens: 0.0012, sat: 1.1, hemiC: 0xc8c8a8 },
  ash: { ...GREY, sky: 'storm', tint: [0.7, 1.15, 0.75], gain: 0.8, power: 1.0, sun: 0xb0e0a0, exp: 1.6, amb: 2.2, hemiC: 0x80a080, fog: 0x3a4a38, fogK: 1, dens: 0.004, weather: 'ash', wlight: 1, night: 0.8, sat: 0.9, high: [0.95, 1.08, 0.95] },
  space: { ...SPACE, ibl: 'studio', iblGain: 0.35 },
  moon: { ...SPACE, ibl: 'studio', iblGain: 0.3, iblTint: [0.8, 0.85, 1.1], power: 1.2, sun: 0xc0c8ff, exp: 1.4, hemi: 0.7, fill: 0.25, night: 1 },
  neon: { ...SPACE, ibl: 'neon', iblGain: 0.8, power: 0.9, sun: 0xa0a0ff, exp: 1.8, hemi: 1.3, hemiC: 0x9070c0, bounce: 0x402040, fill: 0.25, rim: 0.7, night: 1, bloom: 0.12, fog: 0x1a1030, dens: 0.004, fall: 0.05, fogSun: 0, wet: 0.5, sat: 1.15, noShadow: true },
  feed: { sky: 'feed', ibl: 'neon', iblGain: 1.2, hor: [0.5, 0.08, 0.4], zen: [0.03, 0.02, 0.12], neb1: [0.1, 0.8, 1], neb2: [1, 0.7, 0.1], stars: 0.6, power: 1.5, sun: 0xffc0f0, el: 0.8, dens: 0, amb: 1.6, exp: 1.0, bloom: 0.14, hemi: 1.2, hemiC: 0xc080ff, bounce: 0x402060, noShadow: true, weather: 'bits', rays: 0, flare: 0, fill: 0.3, rim: 0.8, sat: 1.15 },
  dream: { ...DREAM, hor: [0.75, 0.35, 0.7], zen: [0.12, 0.12, 0.6], ground: [0.3, 0.15, 0.5], sun: 0xffe0f0, fog: 0xa060b8, fogK: 0.9, dens: 0.008, hemiC: 0xffd0f0, bounce: 0x8060a0, weather: 'stars', sat: 1.15, ibl: 'sunset', iblGain: 1.2, iblTint: [1.1, 0.7, 1.3] },
  nightmare: { ...DREAM, hor: [0.35, 0.06, 0.04], zen: [0.04, 0.01, 0.02], ground: [0.08, 0.02, 0.02], sun: 0xff6040, fog: 0x401008, fogK: 1.2, dens: 0.02, hemiC: 0xc06050, bounce: 0x301010, weather: 'embers', exp: 1.5, glitch: 0.15, ibl: 'dusk', iblGain: 1.5, iblTint: [1.6, 0.4, 0.3] },
  memory: { ...DREAM, hor: [0.85, 0.7, 0.5], zen: [0.4, 0.45, 0.55], ground: [0.5, 0.4, 0.3], sun: 0xffe0b0, fog: 0xd8c0a0, fogK: 1.05, hemiC: 0xffe8c8, bounce: 0x806850, sat: 0.7, shift: 0.45, noShadow: false, ibl: 'golden', iblGain: 1 },
};

// A heavier, darker storm for the flight past the smokestacks.
export const SQUALL = { exp: 1.25, amb: 1.6, hemi: 0.6, night: 1, glowK: 1.8, tint: [0.62, 0.72, 1.1], gain: 0.7, con: 1.12, bloom: 0.11, sat: 1.1, fogK: 1.0, face: 0.6, rim: 0.6 };

const IN = { sky: 'grad', noSky: true, noShadow: true, ibl: 'hall', iblGain: 1, amb: 0.7, az: 0.8, el: 0.9, power: 0.7, sun: 0xfff0e0, fog: 0x08080a, dens: 0.004, fall: 0, fogSun: 0, exp: 1.2, hemi: 0.4, hemiC: 0xc0c0c8, bounce: 0x302c28, fill: 0.16, rim: 0.3, rays: 0, flare: 0, bloom: 0.08, vig: 0.4, lightK: 1, pane: 0xb8d0f0 };
const DARK = { ...IN, ibl: 'hearth', iblTint: [0.6, 0.7, 1.1], sun: 0x90a8ff, hemiC: 0x6070a0, power: 0.5, amb: 0.45, exp: 1.25, bake: 0.55, pane: 0x182848, paneK: 1.5, gainC: [0.92, 0.97, 1.1], fill: 0.2, rim: 0.5, vig: 0.55, night: 1 };
export const INSIDE = {
  day: { ...IN, power: 0.8, amb: 0.8, exp: 1.05 },
  clinic: { ...IN, ibl: 'works', sun: 0xe8f0ff, hemiC: 0xb0c0c8, power: 0.8, amb: 0.7, exp: 0.95, sat: 0.85, shade: [0.95, 1.02, 1.04] },
  mall: { ...IN, ibl: 'shop', sun: 0xfff4e8, hemiC: 0xd8d0d8, power: 1.0, amb: 0.9, exp: 1.05, vig: 0.3, sat: 1.12 },
  evening: { ...IN, ibl: 'hearth', sun: 0xffc890, hemiC: 0xb09070, power: 0.6, amb: 0.6, exp: 1.25, bake: 0.9, pane: 0xe08850, high: [1.05, 1, 0.94] },
  dim: { ...IN, ibl: 'hearth', sun: 0xffc890, hemiC: 0xa08870, power: 0.55, amb: 0.55, exp: 1.35, bake: 0.9, pane: 0x8090b0, paneK: 0.6, vig: 0.5, sat: 0.95 },
  night: { ...DARK },
  dark: { ...DARK, bake: 0.4, exp: 1.3, lightK: 0.7, sat: 0.75, vig: 0.65, face: 0.45 },
  neon: { ...IN, ibl: 'neon', sun: 0xe0d0ff, hemiC: 0xa090d0, power: 0.8, exp: 1.15, bloom: 0.11, sat: 1.15, rim: 0.5 },
  club: { ...IN, ibl: 'neon', sun: 0xd0a0ff, hemiC: 0x9070d0, power: 0.8, exp: 1.4, bloom: 0.13, sat: 1.2, rim: 0.8, dens: 0.012, fog: 0x100820, beat: 1, weather: 'bits', face: 0.7 },
  party: { ...IN, ibl: 'neon', sun: 0xffc0e0, hemiC: 0xb090c0, power: 0.7, amb: 0.6, exp: 1.3, bake: 0.85, bloom: 0.11, sat: 1.15, pane: 0x203060, paneK: 1.5, beat: 0.6, rim: 0.6 },
  alarm: { ...IN, ibl: 'neon', iblTint: [1.2, 0.5, 0.5], sun: 0xff8070, hemiC: 0xc06060, power: 0.7, exp: 1.35, gainC: [1.15, 0.85, 0.85], pane: 0x402030, vig: 0.6, con: 1.1, flick: 1, rim: 0.7 },
  mal: { ...IN, ibl: 'neon', sun: 0xffa0ff, hemiC: 0x80e0c0, power: 0.9, exp: 1.1, bloom: 0.16, sat: 1.4, scramble: 0.8, weather: 'confetti', beat: 1 },
};

export function lookFor(mood, L) {
  let o;
  if (L.indoor && L.room?.open) {
    // a lit interior with the real world outside its windows
    const base = LOOKS[mood] || LOOKS.day;
    o = { ...base, inside: true, ibl: base.sky === 'space' ? 'studio' : undefined, amb: base.sky === 'space' ? 0.5 : base.amb, lightK: 1.2, key: mood };
    if (base.sky === 'space') { o.face = 0.6; o.iblGain = 1; delete o.iblTint; }
  } else if (L.indoor) {
    const k = INSIDE[mood] ? mood : 'day'; o = { ...INSIDE[k], key: k };
  } else {
    const k = LOOKS[mood] ? mood : 'day'; o = { ...LOOKS[k], key: k };
  }
  Object.assign(o, L.grade || {});
  if (L.grades?.[mood]) Object.assign(o, L.grades[mood]);
  return o;
}
