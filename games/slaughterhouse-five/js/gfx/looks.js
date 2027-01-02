// Lighting and grade for each kind of place.
// sun: [azimuth deg, elevation deg]; az 0 shines from +z, 90 from +x.
const out = o => ({ env: 1, exposure: 1, fogD: 0.004, haze: 0.6, shadow: 28, ...o });
const inn = o => ({ indoor: true, sky: 'room', env: 0.35, exposure: 1.15, fogD: 0.012, fog: '#1a1410', amb: [0.10, 0.09, 0.08], win: '#cfe0ff', winK: 1.6, shadow: 12, bloom: 0.09, ...o });

export const LOOKS = {
  day: out({ sky: 'day', sun: [40, 45], sunC: '#fff1dc', sunI: 3.2, fog: '#a9b8cc', fogK: 0.9, ground: '#5a5a48', sat: 1.05, rays: 0.25, vol: 0.004 }),
  summer: out({ sky: 'clear', sun: [-50, 55], sunC: '#fff0d0', sunI: 3.6, fog: '#b4c4d8', fogD: 0.002, ground: '#6a6040', gain: [1.04, 1.0, 0.95], sat: 1.1 }),
  spring: out({ sky: 'day', sun: [150, 38], sunC: '#fff0d8', sunI: 3.2, fog: '#b8c4c8', fogD: 0.006, ground: '#4a5a38', gain: [1.03, 1.02, 0.96], lift: [0.01, 0.012, 0.008], sat: 1.08, rays: 0.5, fogH: [0, 0.01, 0.15], vol: 0.012 }),
  dream: out({ sky: 'golden', sun: [200, 14], sunC: '#ffd0a0', sunI: 3, gain_: 1.2, fog: '#e8b8a0', fogK: 1.1, fogD: 0.008, ground: '#6a5a40', bloom: 0.16, sat: 1.15, lift: [0.03, 0.015, 0.03], rays: 0.6, vig: 0.5, vol: 0.014 }),
  golden: out({ sky: 'golden', sun: [200, 12], sunC: '#ffc890', sunI: 3.4, gain_: 1.1, fog: '#c8a890', fogK: 1.0, fogD: 0.0035, ground: '#5a5048', gain: [1.05, 1.0, 0.93], lift: [0.012, 0.01, 0.018], rays: 0.5, sat: 1.05, fogH: [0, 0.004, 0.05], vol: 0.01 }),
  winter: out({ sky: 'winter', sun: [30, 30], sunC: '#dfe8ff', sunI: 1.3, env: 1.1, fog: '#aab4c0', fogK: 0.85, fogD: 0.018, ground: '#c8d0d8', sat: 0.7, gain: [0.95, 1.0, 1.08], lift: [0.01, 0.015, 0.025], snow: 0.8, exposure: 0.95, contrast: 1.08, vol: 0.012 }),
  wintersun: out({ sky: 'overcast', sun: [-120, 14], sunC: '#ffd8b0', sunI: 2.6, env: 0.9, fog: '#b0b4bc', fogK: 0.8, fogD: 0.007, ground: '#b8c0c8', sat: 0.8, snow: 0.7, rays: 0.5, gain: [1.0, 1.0, 1.04], vol: 0.01 }),
  overcast: out({ sky: 'overcast', sun: [60, 40], sunC: '#e0e6f0', sunI: 1.0, env: 1.2, fog: '#8e969e', fogK: 0.8, fogD: 0.012, ground: '#4a4438', sat: 0.75, wet: 0.8, contrast: 1.08, ssr: 0.8 }),
  fog: out({ sky: 'overcast', sun: [60, 40], sunC: '#e0e6f0', sunI: 0.6, env: 1.1, fog: '#a0a6ac', fogK: 0.9, fogD: 0.05, haze: 1, ground: '#555555', sat: 0.6 }),
  dusk: out({ sky: 'dusk', sun: [180, 6], sunC: '#ff9a70', sunI: 1.6, env: 0.9, gain_: 0.8, fog: '#6a5a70', fogK: 0.6, fogD: 0.006, ground: '#3a3438', exposure: 1.2, lift: [0.01, 0.01, 0.025], rays: 0.4, lit: 0.0 }),
  night: out({ sky: 'night', gain_: 0.12, tint: '#8098d0', sun: [-40, 38], sunC: '#8aa8ff', sunI: 0.9, env: 1.6, fog: '#1a2438', fogK: 0.5, fogD: 0.008, ground: '#202830', stars: 1, sunK: 0.25, exposure: 1.5, lit: 2.2, glow: 4, bloom: 0.12, lift: [0.005, 0.01, 0.025], sat: 0.9, vol: 0.012 }),
  citynight: out({ mode: 'grad', hdri: 'night', hdriK: 0.6, mist: 0.022, zen: '#05070e', hor: '#2a2434', k: 0.6, sun: [30, 50], sunC: '#8090c0', sunI: 0.35, env: 1.5, fog: '#1c1a26', fogK: 0.6, fogD: 0.006, ground: '#302830', exposure: 1.5, lit: 2.5, glow: 5, bloom: 0.14, wet: 0.7, sat: 1.1, ssr: 1 }),
  ash: out({ mode: 'grad', hdri: 'overcast', hdriK: 0.5, gi: 0.1, bounce: 0.3, zen: '#2a2420', hor: '#7a5a44', tint: '#3a302a', k: 0.9, smoke: 1, sun: [200, 35], sunC: '#ff7a40', sunI: 1.1, sunK: 0.8, env: 1.3, fog: '#5a4a40', fogK: 0.75, fogD: 0.011, ground: '#3a3430', sat: 0.55, contrast: 1.1, exposure: 1.25, gain: [1.05, 0.98, 0.92], grain: 0.04 }),
  may: out({ sky: 'clear', sun: [60, 50], sunC: '#fff0d8', sunI: 3.4, fog: '#b8bcc0', fogD: 0.004, ground: '#6a645c', sat: 0.85, gain: [1.04, 1.0, 0.95] }),
  alien: out({ mode: 'alien', hdri: 'dusk', hdriK: 0.5, zen: '#0c0820', hor: '#5a3a78', tint: '#3a8a70', k: 0.8, stars: 1.5, sun: [40, 50], sunC: '#e0d0ff', sunI: 2.2, env: 1.6, fog: '#3a2a58', fogK: 0.7, fogD: 0.006, haze: 0.5, ground: '#40304a', glow: 4, bloom: 0.14, sat: 1.15, exposure: 1.3 }),
  alieneve: out({ mode: 'alien', hdri: 'night', hdriK: 0.5, zen: '#05040c', hor: '#1a1838', tint: '#2a3a70', k: 0.5, stars: 1, sun: [40, 50], sunC: '#8090ff', sunI: 0.5, env: 1.2, fog: '#141430', fogK: 0.6, fogD: 0.008, ground: '#201830', glow: 4, bloom: 0.14, exposure: 1.6 }),
  violet: out({ mode: 'void', hdri: 'dusk', hdriK: 0.4, zen: '#3a1080', hor: '#7a30c0', k: 1.2, sun: [0, 60], sunC: '#c090ff', sunI: 1, env: 1, fog: '#5a20a0', fogD: 0.03, bloom: 0.2, vig: 0.6 }),
  red: out({ mode: 'void', hdri: 'fire', hdriK: 0.4, zen: '#500808', hor: '#b02010', k: 1.2, sun: [0, 60], sunC: '#ff8060', sunI: 1, env: 1, fog: '#801008', fogD: 0.04, bloom: 0.2, vig: 0.7 }),
  film: out({ sky: 'day', sun: [70, 32], sunC: '#fff4e4', sunI: 3.2, fog: '#a8b4c4', fogK: 0.9, fogD: 0.0007, mono: 1, contrast: 1.2, grain: 0.07, vig: 0.6, ground: '#555555', shadow: 60, bloom: 0.12 }),
  desert: out({ sky: 'clear', sun: [-60, 30], sunC: '#ffe0b8', sunI: 3.6, fog: '#c8b8b0', fogD: 0.0012, ground: '#8a5a40', sat: 1.1, gain: [1.05, 1, 0.95], shadow: 30 }),
  // interiors. day: sunlight through the windows [colour, strength]; view: what lies outside [panorama, tint, brightness]
  warm: inn({ amb: [0.07, 0.062, 0.055], env: 0.3, day: ['#ffe6c4', 5], view: ['garden', '#ffffff', 1.7], vol: 0.022 }),
  lamplit: inn({ env: 0.14, amb: [0.035, 0.032, 0.036], win: '#30406a', winK: 0.8, exposure: 1.6, gain: [1.05, 1, 0.95], vig: 0.55, day: ['#7088d0', 1.2], view: ['garden', '#2c3c66', 0.5], vol: 0.04, night: 1 }),
  moonlit: inn({ env: 0.1, amb: [0.025, 0.032, 0.055], win: '#7090e0', winK: 1.4, exposure: 1.9, fog: '#080c18', sat: 0.7, gain: [0.9, 0.97, 1.12], vig: 0.55, day: ['#7898ff', 3.2], view: ['garden', '#3a50a0', 0.7], vol: 0.07, night: 1 }),
  bright: inn({ sky: 'ward', env: 0.4, amb: [0.17, 0.17, 0.165], win: '#e8f0ff', winK: 2.5, exposure: 1.15, fog: '#403c38', fogD: 0.006, day: ['#fff0dc', 6], view: ['garden', '#ffffff', 2.0], vol: 0.016 }),
  office: inn({ sky: 'ward', env: 0.36, amb: [0.14, 0.14, 0.135], win: '#e0ecff', winK: 2.2, exposure: 1.15, fog: '#303030', fogD: 0.006, day: ['#fff2e0', 5], view: ['town', '#ffffff', 1.8], vol: 0.016 }),
  cold: inn({ env: 0.2, amb: [0.06, 0.068, 0.085], win: '#a0b8d8', winK: 1.5, exposure: 1.6, fog: '#10141a', sat: 0.7, gain: [0.94, 1, 1.08], day: ['#b0c4e8', 3], view: ['snowview', '#c0cce0', 1.2], vol: 0.04 }),
  candle: inn({ sky: 'fire', env: 0.1, amb: [0.04, 0.028, 0.02], win: '#405080', winK: 0.6, exposure: 1.8, fog: '#120a06', fogD: 0.02, bloom: 0.14, glow: 6, vig: 0.6, gain: [1.06, 1, 0.92], day: ['#6078c0', 1.0], view: ['snowview', '#26345c', 0.4], vol: 0.04, night: 1 }),
  hearth: inn({ sky: 'shed', env: 0.16, amb: [0.055, 0.045, 0.038], win: '#8098c0', winK: 1, exposure: 1.7, fog: '#140e0a', fogD: 0.025, bloom: 0.12, glow: 5, sat: 0.85, shade: 1, day: ['#a8bce0', 3], view: ['snowview', '#a8b8d0', 1.0], vol: 0.045 }),
  gloom: inn({ sky: 'shed', env: 0.22, amb: [0.075, 0.08, 0.092], win: '#90a8c8', winK: 1.6, exposure: 1.8, fog: '#0c0e12', fogD: 0.03, sat: 0.65, vig: 0.6, shade: 1, day: ['#a0b8e0', 3.5], view: ['snowview', '#90a4c4', 0.9], vol: 0.06 }),
  hall: inn({ sky: 'hall', env: 0.45, amb: [0.17, 0.135, 0.1], win: '#ffe8c0', winK: 1.5, exposure: 1.25, bloom: 0.12, fog: '#2a2018', fogD: 0.01, glow: 4, view: ['garden', '#2c3c66', 0.5], night: 1 }),
  sterile: inn({ sky: 'ward', env: 0.6, amb: [0.3, 0.32, 0.34], exposure: 1.3, fog: '#a0a8b0', fogD: 0.04, sat: 0.6, bloom: 0.15 }),
  saucer: inn({ sky: 'ward', env: 0.5, amb: [0.22, 0.2, 0.32], exposure: 1.2, fog: '#2a2040', fogD: 0.02, bloom: 0.14, glow: 4 }),
  cave: inn({ sky: 'fire', env: 0.08, amb: [0.03, 0.025, 0.02], exposure: 1.8, fog: '#050403', fogD: 0.04, bloom: 0.12, vig: 0.6 }),
  rosy: inn({ env: 0.6, amb: [0.32, 0.22, 0.2], win: '#fff0e0', winK: 3, exposure: 1.3, bloom: 0.2, fog: '#806060', fogD: 0.03, gain: [1.06, 0.98, 0.98], day: ['#ffe0c0', 5], view: ['garden', '#ffe8e0', 2.4], vol: 0.045 }),
  under: inn({ mode: 'void', hdri: 'clear', hdriK: 0.5, zen: '#2a90b0', hor: '#0a3040', k: 1, env: 1, amb: [0.1, 0.3, 0.35], exposure: 1.3, fog: '#1a6a80', fogK: 0.6, fogD: 0.07, bloom: 0.15, sun: [20, 70], sunC: '#a0e8ff', sunI: 2 }),
  cabin: inn({ sky: 'ward', env: 0.4, amb: [0.15, 0.15, 0.165], win: '#d8e8ff', winK: 2.5, exposure: 1.2, fog: '#303438', day: ['#fff4e4', 5], view: ['lake', '#e8f0ff', 2.2], vol: 0.022 }),
};
