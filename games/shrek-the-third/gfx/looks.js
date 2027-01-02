// Lighting and grade for every look in core/vocab.js. Pure data and blending, no three.js.
// Colours are sRGB hex; resolve() turns them into linear [r, g, b].
import { fitFor, applyFit } from './exposure.js';

export const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function rgb(c) {
  if (Array.isArray(c)) return [c[0], c[1], c[2]];
  if (c && c.isColor) return [c.r, c.g, c.b];
  let n = c;
  if (typeof c === 'string') {
    let h = c.trim().replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    n = /^[0-9a-f]{6}$/i.test(h) ? parseInt(h, 16) : NAMED[c.toLowerCase()] ?? 0xffffff;
  }
  return [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
}
const NAMED = { white: 0xffffff, black: 0, red: 0xff0000, green: 0x008000, blue: 0x0000ff, yellow: 0xffff00, orange: 0xffa500, purple: 0x800080, pink: 0xffc0cb, gold: 0xffd700, gray: 0x808080, grey: 0x808080, brown: 0x8b4513, cyan: 0x00ffff, magenta: 0xff00ff };

// Direction toward the sun from elevation and azimuth in degrees. Azimuth 0 is +Z, 90 is +X.
export const sunDir = (el, az) => { const e = el * Math.PI / 180, a = az * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };

const BASE = {
  interior: 0, probe: 'day', probeMix: 0.55,
  el: 42, az: 40, sun: '#fff0d8', power: 3.2, shadow: 1,
  zenith: '#3f78c8', horizon: '#b8d4ec', ground: '#5a5040', glow: '#ffd8a0', glowK: 0.5, skyK: 1.25, disc: 1, discSize: 1, moon: 0, stars: 0,
  clouds: 0.4, cloudLit: '#fffaf0', cloudDark: '#8494bc', cloudK: 1.3, swirl: 0,
  amb: '#a8c0e8', ambGround: '#6a5840', ambient: 1, bounce: 0.5, rim: '#ffe8c8', rimK: 0.5, fill: 0.25,
  fog: '#b8cce0', fogD: 0.0016, fogFall: 0.012, fogY: 0, fogMax: 0.85, fogSun: 0.5, fogStart: 0,
  vol: 0.5, rays: 0.4, lamps: 1, lampGlow: 1, windows: 0,
  exposure: 1, bloom: 0.06, sat: 1.12, con: 1.06, vig: 0.32, grain: 0.008,
  shade: [0.97, 0.99, 1.05], high: [1.04, 1.0, 0.96], lift: [0.004, 0.004, 0.008], gain: [1, 1, 1],
  wind: 1, wet: 0, age: 0.5, moss: 0, dust: 0, soot: 0, leaf: [1, 1, 1], autumn: 0, cloudShadow: 0.25,
  dream: 0, sepia: 0, soft: 0, lightning: 0, gale: 0, waves: 1, ao: 1, gi: 1, contact: 0.5, backdrop: 0,
};
const IN = { interior: 1, shadow: 0.6, probe: 'hall', probeMix: 0.7, el: 50, az: 35, sun: '#ffd9a8', power: 1.6, zenith: '#2a2018', horizon: '#3a2c20', ground: '#201810', glowK: 0, skyK: 0.6, disc: 0, clouds: 0,
  amb: '#c8a888', ambGround: '#6a4a30', ambient: 0.9, bounce: 0.6, rim: '#ffc890', rimK: 0.6, fill: 0.45, fog: '#2a2018', fogD: 0.005, fogFall: 0.02, fogMax: 0.8, fogSun: 0.2, vol: 0.6, rays: 0, bloom: 0.08, vig: 0.4, wind: 0.15, cloudShadow: 0, exposure: 1.15, backdrop: 1 };
const NIGHT = { probe: 'night', el: 38, az: -50, sun: '#9cb0e4', power: 1.1, zenith: '#101832', horizon: '#323f62', ground: '#12151c', glow: '#7e94c8', glowK: 0.35, skyK: 1.1, disc: 1, discSize: 2.2, moon: 1, stars: 1,
  clouds: 0.35, cloudLit: '#627094', cloudDark: '#181e32', cloudK: 1, amb: '#6874a0', ambGround: '#2c2a36', ambient: 1.1, bounce: 0.3, rim: '#9cb4f0', rimK: 0.9, fill: 0.5,
  fog: '#283452', fogD: 0.0025, fogMax: 0.7, fogSun: 0.3, vol: 0.6, rays: 0.2, lampGlow: 1.4, windows: 1, exposure: 1.3, bloom: 0.1, sat: 0.95, shade: [0.97, 1.0, 1.05], high: [1.02, 1.0, 1.0], cloudShadow: 0, vig: 0.36 };

const L = (o, b) => ({ ...BASE, ...(b || {}), ...o });
export const LOOK_DEFS = {
  neutral: L({ probe: 'studio', probeMix: 0.5, el: 45, az: 35, sun: '#fff6ec', power: 2.6, zenith: '#7c8ea8', horizon: '#c4c8cc', amb: '#c0c8d4', ambGround: '#706860', fog: '#c0c4c8', fogD: 0.0015, clouds: 0.2, sat: 1.02, con: 1.02, shade: [1, 1, 1], high: [1, 1, 1], vol: 0.2, rays: 0.1, cloudShadow: 0, vig: 0.2, fill: 0.35 }),
  morning: L({ probe: 'dawn', el: 20, az: 70, sun: '#ffd6a0', power: 3.2, zenith: '#5a8ccc', horizon: '#f0d2b0', glow: '#ffc080', glowK: 0.9, clouds: 0.35, cloudLit: '#ffe6c8', cloudDark: '#9a90b0', amb: '#a8b8e0', ambGround: '#7a6448', fog: '#d8c8b8', fogD: 0.004, fogFall: 0.03, fogSun: 0.9, vol: 1.0, rays: 0.7, rim: '#ffd8a8', rimK: 0.7, high: [1.06, 1.0, 0.93], shade: [1.02, 1.0, 0.97] }),
  day: L({ el: 45, az: 40, sun: '#ffeed2', power: 3.4, zenith: '#2f66c4', horizon: '#a8c8ec', fog: '#a8c4e4', clouds: 0.42, sat: 1.14 }),
  golden: L({ probe: 'golden', el: 13, az: -60, sun: '#ffb468', power: 3.4, zenith: '#4c6cb0', horizon: '#f0b880', glow: '#ff9a48', glowK: 1.2, clouds: 0.4, cloudLit: '#ffc890', cloudDark: '#8a6c90', amb: '#a0a0c8', ambGround: '#8a5c38', ambient: 1.0, bounce: 0.7, rim: '#ffb870', rimK: 0.9, fill: 0.35, fog: '#d0a890', fogD: 0.003, fogFall: 0.02, fogSun: 1.2, vol: 1.1, rays: 0.8, sat: 1.12, shade: [1.01, 0.99, 0.98], high: [1.06, 1.0, 0.92], windows: 0.3 }),
  dusk: L({ probe: 'golden', el: 7, az: -80, sun: '#ff9a60', power: 2.6, zenith: '#3c4a8c', horizon: '#e89a78', glow: '#ff8048', glowK: 1.3, clouds: 0.45, cloudLit: '#ffac84', cloudDark: '#625c84', amb: '#8c90c0', ambGround: '#6a4a40', ambient: 1.15, rim: '#ff9a70', rimK: 0.9, fill: 0.45, fog: '#a89290', fogD: 0.004, fogSun: 1.0, vol: 0.9, rays: 0.6, stars: 0.15, windows: 0.8, exposure: 1.15, bloom: 0.08, shade: [0.96, 0.99, 1.06], high: [1.04, 1.0, 0.94], cloudShadow: 0 }),
  night: L({}, NIGHT),
  overcast: L({ probe: 'overcast', el: 55, az: 30, sun: '#d0d8e4', power: 1.1, shadow: 0.6, zenith: '#6c7686', horizon: '#a4acb6', glowK: 0.1, skyK: 1.0, disc: 0, clouds: 0.95, cloudLit: '#b4bac4', cloudDark: '#5c6472', cloudK: 1.0, amb: '#a8b4c8', ambGround: '#50504c', ambient: 1.5, bounce: 0.3, rim: '#c0c8d8', rimK: 0.4, fill: 0.35, fog: '#98a0ac', fogD: 0.007, fogFall: 0.015, fogSun: 0.1, vol: 0.3, rays: 0, sat: 0.78, con: 1.0, shade: [0.95, 0.99, 1.06], high: [0.98, 1.0, 1.03], wet: 0.35, wind: 1.3, cloudShadow: 0, contact: 0.2, vig: 0.4 }),
  storm: L({ probe: 'storm', el: 32, az: -50, sun: '#b4c4dc', power: 1.5, shadow: 0.75, zenith: '#1c222c', horizon: '#5a6470', ground: '#1a2026', glow: '#a8b4c4', glowK: 0.3, skyK: 1.0, disc: 0, clouds: 1, cloudLit: '#6c7684', cloudDark: '#1e242e', cloudK: 1.0, amb: '#7c8a9c', ambGround: '#2c3034', ambient: 1.05, bounce: 0.25, rim: '#b0c4e0', rimK: 0.9, fill: 0.5, fog: '#4a5460', fogD: 0.0065, fogFall: 0.012, fogMax: 0.9, fogSun: 0.2, vol: 0.3, rays: 0, sat: 0.85, con: 1.14, shade: [0.93, 0.99, 1.06], high: [1, 1.01, 1.02], wet: 1, wind: 3, waves: 2.6, lightning: 1, gale: 1, exposure: 1.1, cloudShadow: 0, windows: 0.7, vig: 0.48, contact: 0.2, lamps: 1.2, lampGlow: 1.3 }),
  forest: L({ el: 32, az: 50, sun: '#ffdca8', power: 3.2, zenith: '#5a84c0', horizon: '#d8c8b0', glow: '#ffc890', glowK: 0.7, clouds: 0.35, amb: '#a0b0c0', ambGround: '#6a5a30', ambient: 1.1, bounce: 0.7, rim: '#ffd090', rimK: 0.8, fill: 0.35, fog: '#b8b098', fogD: 0.007, fogFall: 0.04, fogSun: 1.0, vol: 1.6, rays: 0.9, moss: 0.35, age: 0.7, leaf: [1.25, 0.95, 0.6], sat: 1.1 }),
  'forest-night': L({ fog: '#242e3a', fogD: 0.01, fogFall: 0.05, amb: '#66788c', ambGround: '#1e2a24', vol: 1.2, moss: 0.45, age: 0.7, fill: 0.6 }, NIGHT),
  campfire: L({ sun: '#8494c0', power: 0.7, zenith: '#10162a', horizon: '#262e44', amb: '#5c6890', ambGround: '#4a2c1c', ambient: 1.0, bounce: 0.6, rim: '#ff9a50', rimK: 0.7, fill: 0.4, fog: '#1a2030', fogD: 0.012, fogFall: 0.06, lamps: 1.3, lampGlow: 1.6, exposure: 1.4, bloom: 0.11, high: [1.05, 1.0, 0.93], vig: 0.42, clouds: 0.15 }, NIGHT),
  swamp: L({ probe: 'golden', el: 28, az: 60, sun: '#ffd890', power: 2.8, zenith: '#6a8a90', horizon: '#c8c090', glow: '#ffc070', glowK: 0.8, clouds: 0.3, amb: '#98a890', ambGround: '#5a4a28', ambient: 1.15, bounce: 0.7, rim: '#ffd890', rimK: 0.8, fill: 0.4, fog: '#a8a078', fogD: 0.014, fogFall: 0.06, fogSun: 1.1, vol: 1.8, rays: 1.0, moss: 0.5, age: 0.9, wet: 0.25, sat: 1.05, shade: [0.96, 1.02, 0.96], high: [1.06, 1.01, 0.9], leaf: [1.05, 1.0, 0.75], wind: 0.6 }),
  'swamp-night': L({ sun: '#a4b4dc', power: 1.2, zenith: '#141c2c', horizon: '#3c465c', fog: '#303848', fogD: 0.016, fogFall: 0.08, amb: '#6c7898', ambGround: '#2a2c30', vol: 1.4, moss: 0.5, age: 0.9, wet: 0.3, fill: 0.6, wind: 0.5 }, NIGHT),
  sea: L({ el: 40, az: 50, sun: '#fff2dc', power: 3.3, zenith: '#2f6cc8', horizon: '#b0d0ec', ground: '#2a4a68', clouds: 0.38, amb: '#a0c0f0', ambGround: '#4a6078', fog: '#a8c4e0', fogD: 0.0012, fogFall: 0.004, wind: 1.6, sat: 1.1 }),
  'sea-dusk': L({ probe: 'golden', el: 6, az: 150, sun: '#ffa868', power: 3.0, zenith: '#4a5ca4', horizon: '#f0a878', ground: '#3a3a50', glow: '#ff9850', glowK: 1.1, clouds: 0.4, cloudLit: '#ffb890', cloudDark: '#7a6898', amb: '#9aa0c8', ambGround: '#6a5448', ambient: 1.15, rim: '#ffb078', rimK: 1.0, fill: 0.45, fog: '#d0a090', fogD: 0.0018, fogFall: 0.03, fogSun: 0.9, vol: 0.9, rays: 0.8, wind: 1.2, waves: 0.8, exposure: 1.1, bloom: 0.08, high: [1.04, 1.0, 0.94], shade: [0.97, 0.99, 1.06], cloudShadow: 0, windows: 0.5 }),
  'sea-dawn': L({ probe: 'dawn', el: 9, az: 120, sun: '#ffc8a0', power: 2.6, zenith: '#4a60b4', horizon: '#e8b0b0', ground: '#3a4460', glow: '#ffb090', glowK: 1.0, clouds: 0.35, cloudLit: '#ffc8c0', cloudDark: '#8080b8', amb: '#98a8e0', ambGround: '#5a5468', ambient: 1.2, rim: '#ffc8b0', rimK: 0.9, fill: 0.45, fog: '#b0a8c8', fogD: 0.0018, fogFall: 0.03, fogSun: 0.7, vol: 0.8, rays: 0.6, wind: 1.1, waves: 0.8, exposure: 1.1, shade: [0.96, 0.97, 1.08], high: [1.05, 1.0, 0.97], cloudShadow: 0 }),

  palace: L({ probe: 'hall', sun: '#ffe0b0', power: 2.4, el: 40, amb: '#d8c0b0', ambGround: '#7a5a48', ambient: 1.0, zenith: '#4a3c40', horizon: '#5a4840', fog: '#5a4638', fogD: 0.005, vol: 1.0, rim: '#ffd8a0', age: 0.25, sat: 1.08, exposure: 1.1 }, IN),
  'palace-night': L({ probe: 'hall', sun: '#ffc080', power: 1.5, amb: '#a08898', ambGround: '#6a4430', ambient: 0.85, zenith: '#1c1828', horizon: '#2c2028', fog: '#2c2028', fogD: 0.008, rim: '#ffb878', rimK: 0.8, fill: 0.55, lamps: 1.2, lampGlow: 1.3, exposure: 1.3, bloom: 0.1, age: 0.25, shade: [0.97, 0.96, 1.08], high: [1.06, 1.0, 0.92], windows: 1 }, IN),
  candlelit: L({ probe: 'hearth', sun: '#ffa860', power: 1.0, amb: '#a08078', ambGround: '#5a3824', ambient: 0.8, zenith: '#140e10', horizon: '#20160f', fog: '#241810', fogD: 0.012, rim: '#ffa860', rimK: 0.8, fill: 0.55, lamps: 1.3, lampGlow: 1.5, exposure: 1.4, bloom: 0.11, vig: 0.42, high: [1.08, 1.0, 0.9], windows: 1 }, IN),
  cottage: L({ probe: 'hearth', sun: '#ffc888', power: 1.8, el: 35, amb: '#b8a080', ambGround: '#5a4028', ambient: 0.95, fog: '#3a2c1c', fogD: 0.012, vol: 1.2, age: 0.8, moss: 0.15, dust: 0.3, exposure: 1.25, fill: 0.5 }, IN),
  tavern: L({ probe: 'tavern', probeMix: 0.5, sun: '#ff9a50', power: 1.1, amb: '#a07868', ambGround: '#4a2c1c', ambient: 0.85, zenith: '#140c08', horizon: '#24160c', fog: '#2e1c10', fogD: 0.022, fogFall: 0.01, vol: 1.4, rim: '#ff9a58', rimK: 0.9, fill: 0.6, lamps: 1.3, lampGlow: 1.8, exposure: 1.4, bloom: 0.11, age: 1, soot: 0.4, dust: 0.3, vig: 0.42, high: [1.04, 1.0, 0.93], windows: 1 }, IN),
  theatre: L({ probe: 'theatre', probeMix: 0.5, sun: '#ffd8a0', power: 2.0, el: 55, az: 20, amb: '#a08890', ambGround: '#5a3a2c', ambient: 0.85, zenith: '#120c10', horizon: '#20141a', fog: '#1c1418', fogD: 0.006, vol: 1.0, rim: '#ffc890', rimK: 0.9, fill: 0.5, lampGlow: 1.5, exposure: 1.15, bloom: 0.07, vig: 0.42, sat: 1.05 }, IN),
  'stage-night': L({ sun: '#ffd8a8', power: 1.9, el: 50, az: 25, disc: 0.8, zenith: '#0e1636', horizon: '#2c3868', glow: '#6070b0', glowK: 0.2, amb: '#6878b8', ambGround: '#5a4030', ambient: 1.05, rim: '#ffc890', rimK: 0.9, fill: 0.55, fog: '#1e2644', fogD: 0.005, fogSun: 0.1, vol: 0.8, rays: 0, lamps: 1.2, lampGlow: 1.6, exposure: 1.3, bloom: 0.11, sat: 1.12, high: [1.06, 1.0, 0.93], moonLight: 1 }, NIGHT),
  dungeon: L({ probe: 'crypt', probeMix: 0.5, sun: '#90a8e8', power: 1.3, el: 45, amb: '#7080a8', ambGround: '#3a3438', ambient: 0.95, zenith: '#0c0e16', horizon: '#141824', fog: '#141a28', fogD: 0.02, vol: 1.6, rim: '#90b0ff', rimK: 0.9, fill: 0.6, lamps: 1.2, lampGlow: 1.5, exposure: 1.4, sat: 0.92, age: 1, moss: 0.3, wet: 0.2, shade: [0.93, 0.98, 1.1], high: [1.03, 1.0, 0.97], vig: 0.42 }, IN),
  catacomb: L({ probe: 'crypt', probeMix: 0.5, sun: '#ff9a50', power: 0.9, amb: '#907868', ambGround: '#40302a', ambient: 0.85, zenith: '#0e0a08', horizon: '#1a120c', fog: '#1c140e', fogD: 0.028, vol: 1.4, rim: '#ffa060', rimK: 0.9, fill: 0.6, lamps: 1.3, lampGlow: 1.7, exposure: 1.45, age: 1, moss: 0.35, dust: 0.5, vig: 0.44 }, IN),
  school: L({ probe: 'chapel', probeMix: 0.5, sun: '#ffd8a0', power: 2.4, el: 38, amb: '#c0a890', ambGround: '#6a4c34', ambient: 1.0, fog: '#4a3a2a', fogD: 0.008, vol: 1.4, age: 0.6, dust: 0.2, exposure: 1.15 }, IN),

  occupied: L({ probe: 'golden', el: 18, az: -50, sun: '#ffb070', power: 2.8, zenith: '#6a7090', horizon: '#d8a880', glow: '#ff9048', glowK: 0.9, clouds: 0.55, cloudLit: '#e8b088', cloudDark: '#6a5c68', amb: '#a098b0', ambGround: '#7a5a40', ambient: 1.05, rim: '#ffb070', rimK: 0.8, fill: 0.4, fog: '#b89880', fogD: 0.007, fogFall: 0.025, fogSun: 0.9, vol: 1.2, rays: 0.6, sat: 0.98, con: 1.07, age: 1, soot: 0.45, dust: 0.5, high: [1.07, 1.0, 0.9], vig: 0.42 }),
  dream: L({ probe: 'dawn', el: 30, sun: '#fff0e0', power: 2.4, zenith: '#8a90e0', horizon: '#f8d0e0', glow: '#ffd0f0', glowK: 0.8, clouds: 0.5, cloudLit: '#fff0f8', cloudDark: '#b0a0e0', amb: '#c8c0f0', ambGround: '#a08890', ambient: 1.4, rim: '#ffd8ff', rimK: 1, fill: 0.45, fog: '#e0c8e8', fogD: 0.012, fogFall: 0.03, vol: 1, rays: 0.8, bloom: 0.14, sat: 1.1, con: 0.96, dream: 0.3, soft: 0.35, vig: 0.25, lift: [0.02, 0.015, 0.03] }),
  nightmare: L({ probe: 'night', el: 35, az: -40, sun: '#e0b060', power: 1.6, zenith: '#1a0c20', horizon: '#5a2a40', ground: '#140c10', glow: '#c08040', glowK: 0.6, skyK: 1.0, disc: 0.6, discSize: 3, moon: 1, clouds: 0.6, cloudLit: '#8a5a60', cloudDark: '#1c1020', cloudK: 1, swirl: 1, amb: '#806888', ambGround: '#4a3820', ambient: 1.05, rim: '#e8c060', rimK: 1.0, fill: 0.6, fog: '#2e1c2a', fogD: 0.02, fogFall: 0.04, fogSun: 0.5, vol: 1.2, rays: 0.3, exposure: 1.35, bloom: 0.1, sat: 1.05, con: 1.1, vig: 0.6, shade: [1.02, 0.94, 1.08], high: [1.08, 1.02, 0.82], dream: 0.2, cloudShadow: 0, wind: 1.5 }),
  memory: L({ probe: 'day', el: 35, sun: '#fff0c8', power: 3.0, zenith: '#4a90d8', horizon: '#e0e8e0', amb: '#c0d0e8', ambGround: '#8a7858', ambient: 1.3, fog: '#f0e4c8', fogD: 0.008, fogFall: 0.03, fogSun: 0.8, rim: '#fff0c0', rimK: 0.9, fill: 0.4, bloom: 0.14, sat: 1.15, con: 0.97, soft: 0.35, sepia: 0.1, vig: 0.35, lift: [0.025, 0.02, 0.012], high: [1.06, 1.01, 0.92], exposure: 1.1 }),
  magic: L({ probe: 'dawn', el: 30, az: 30, sun: '#c8b0ff', power: 2.0, zenith: '#2a1c68', horizon: '#a070d0', ground: '#201838', glow: '#80e0ff', glowK: 0.9, clouds: 0.5, cloudLit: '#d0a0ff', cloudDark: '#3a2a80', stars: 0.7, swirl: 0.6, amb: '#9888e0', ambGround: '#4a3870', ambient: 1.3, rim: '#80e8ff', rimK: 1.2, fill: 0.55, fog: '#6a50a8', fogD: 0.01, fogFall: 0.03, vol: 1.2, rays: 0.6, bloom: 0.14, sat: 1.2, exposure: 1.2, soft: 0.25, cloudShadow: 0 }),
};

const COLORS = ['sun', 'zenith', 'horizon', 'ground', 'glow', 'cloudLit', 'cloudDark', 'amb', 'ambGround', 'rim', 'fog'];
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const isCol = v => (typeof v === 'string' && (v[0] === '#' || v.toLowerCase() in NAMED)) || typeof v === 'number' || (Array.isArray(v) && v.length >= 3) || !!v?.isColor;
const scale3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Flat keys accepted directly in env or in the override object.
const ALIAS = { exposure: 'exposure', bloom: 'bloom', saturation: 'sat', sat: 'sat', contrast: 'con', vignette: 'vig', grain: 'grain', wet: 'wet', age: 'age', weathering: 'age', moss: 'moss', dust: 'dust', soot: 'soot',
  volumetrics: 'vol', vol: 'vol', rays: 'rays', bounce: 'bounce', fill: 'fill', lamps: 'lamps', lampGlow: 'lampGlow', windows: 'windows', stars: 'stars', lightning: 'lightning', gale: 'gale', waves: 'waves', dream: 'dream', sepia: 'sepia', soft: 'soft', ao: 'ao', gi: 'gi', contact: 'contact', cloudShadow: 'cloudShadow', swirl: 'swirl' };

// Resolve a look id plus env overrides into a flat, blendable record.
export function resolveLook(id, env = {}) {
  const d = LOOK_DEFS[id] || LOOK_DEFS.neutral, o = { ...d, id: LOOK_DEFS[id] ? id : 'neutral' };
  Object.assign(o, fitFor(o.id));
  for (const k of COLORS) o[k] = rgb(d[k]);
  o.dir = sunDir(d.el, d.az); o.windDir = [0.8, 0.6]; o.shadowR = 0; o.flat = 0; o.fogAbs = 0; o.moonLight = d.moonLight || 0; o.far = 0; o.near = 0;
  for (const k of ['shade', 'high', 'lift', 'gain', 'leaf']) o[k] = [...d[k]];
  applyEnv(o, env || {});
  return o;
}

export function applyEnv(o, e) {
  // An outdoor look inside a set marked interior keeps its sky: the scene has stepped outside.
  if (e.interior === false && o.interior) { o.interior = 0; o.backdrop = 0; }
  const s = e.sun;
  if (s === false || s === null) { o.power = 0; o.disc = 0; o.vol = 0; o.rays = 0; }
  else if (s && typeof s === 'object') {
    if (Array.isArray(s.dir)) { const l = Math.hypot(...s.dir) || 1; o.dir = s.dir.map(v => v / l); }
    else if (s.el !== undefined || s.az !== undefined || s.elevation !== undefined || s.azimuth !== undefined) o.dir = sunDir(num(s.el ?? s.elevation, Math.asin(o.dir[1]) * 180 / Math.PI), num(s.az ?? s.azimuth, Math.atan2(o.dir[0], o.dir[2]) * 180 / Math.PI));
    if (isCol(s.color)) o.sun = rgb(s.color);
    o.power = num(s.intensity, o.power);
    if (s.shadow !== undefined) o.shadow = s.shadow === false ? 0 : num(s.shadow, 1);
    o.shadowR = num(s.shadowRange ?? s.range, o.shadowR);
    if (s.disc !== undefined) o.disc = +s.disc;
  }
  const k = e.sky;
  if (k === false) { o.backdrop = 1; o.flat = 1; o.zenith = o.horizon = o.ground = [0, 0, 0]; }
  else if (isCol(k)) { const c = rgb(k); o.zenith = o.horizon = o.ground = c; o.flat = 1; o.backdrop = 1; o.clouds = 0; o.disc = 0; o.stars = 0; o.glowK = 0; if (!e.fog?.color) o.fog = c; }
  else if (typeof k === 'string' && PROBES.includes(k)) o.probe = k;
  else if (k && typeof k === 'object') {
    if (isCol(k.color)) { const c = rgb(k.color); o.zenith = o.horizon = o.ground = c; o.flat = 1; o.backdrop = 1; }
    for (const [a, b] of [['zenith', 'zenith'], ['top', 'zenith'], ['horizon', 'horizon'], ['ground', 'ground'], ['glow', 'glow'], ['cloudLit', 'cloudLit'], ['cloudDark', 'cloudDark']]) if (isCol(k[a])) o[b] = rgb(k[a]);
    if (k.zenith || k.top || k.horizon) { o.backdrop = 0; o.flat = 0; if (!e.fog?.color && isCol(k.horizon)) o.fog = o.horizon; }
    o.skyK = num(k.intensity, o.skyK); o.clouds = num(k.clouds, o.clouds); o.stars = num(k.stars, o.stars); o.glowK = num(k.glowK, o.glowK);
    if (k.moon !== undefined) o.moon = +k.moon; if (k.disc !== undefined) o.disc = +k.disc; o.discSize = num(k.discSize, o.discSize);
    if (PROBES.includes(k.probe)) o.probe = k.probe;
    if (k.visible) { o.backdrop = 0; o.flat = 0; }
  }
  if (PROBES.includes(e.probe)) o.probe = e.probe;
  const f = e.fog;
  if (f === false || f === null) o.fogD = 0;
  else if (typeof f === 'number') o.fogD = f;
  else if (f && typeof f === 'object') {
    if (isCol(f.color)) o.fog = rgb(f.color);
    o.fogD = num(f.density, o.fogD); o.fogFall = num(f.falloff, o.fogFall); if (Number.isFinite(f.height ?? f.y)) { o.fogY = f.height ?? f.y; o.fogAbs = 1; } o.fogMax = num(f.max, o.fogMax); o.fogSun = num(f.sun, o.fogSun); o.fogStart = num(f.start, o.fogStart);
  }
  const a = e.ambient;
  if (typeof a === 'number') o.ambient = a;
  else if (a && typeof a === 'object') { o.ambient = num(a.intensity, o.ambient); if (isCol(a.color ?? a.sky)) o.amb = rgb(a.color ?? a.sky); if (isCol(a.ground)) o.ambGround = rgb(a.ground); }
  const w = e.wind;
  if (typeof w === 'number') o.wind = w;
  else if (w === false) o.wind = 0;
  else if (Array.isArray(w)) { const x = w[0], z = w[w.length - 1], l = Math.hypot(x, z); o.wind = l; if (l > 1e-4) o.windDir = [x / l, z / l]; }
  else if (w && typeof w === 'object') { o.wind = num(w.strength ?? w.intensity, o.wind); if (Array.isArray(w.dir)) { const x = w.dir[0], z = w.dir[w.dir.length - 1], l = Math.hypot(x, z) || 1; o.windDir = [x / l, z / l]; } }
  if (typeof e.rim === 'number') o.rimK = e.rim; else if (e.rim && typeof e.rim === 'object') { o.rimK = num(e.rim.intensity, o.rimK); if (isCol(e.rim.color)) o.rim = rgb(e.rim.color); }
  for (const src of [e, e.grade || {}]) {
    for (const key in ALIAS) if (typeof src[key] === 'number') o[ALIAS[key]] = src[key]; else if (typeof src[key] === 'boolean') o[ALIAS[key]] = +src[key];
    for (const [key, to] of [['shadows', 'shade'], ['shade', 'shade'], ['highlights', 'high'], ['high', 'high'], ['lift', 'lift'], ['gain', 'gain']]) if (Array.isArray(src[key])) o[to] = [...src[key]];
  }
  if (typeof e.clouds === 'number') o.clouds = e.clouds;
  if (e.autumn !== undefined) o.autumn = Math.max(0, Math.min(1, num(e.autumn, 1)));
  if (e.leaf !== undefined || e.autumn !== undefined) o.leaf = Array.isArray(e.leaf) ? [...e.leaf] : isCol(e.leaf) ? rgb(e.leaf) : mix3([1, 1, 1], [2.2, 0.75, 0.35], num(e.autumn, 1));
  applyFit(o, e);
  o.shadowR = num(e.shadowRange, o.shadowR); o.far = num(e.far, o.far); o.near = num(e.near, o.near);
  return o;
}
export const PROBES = ['day', 'golden', 'dawn', 'overcast', 'night', 'storm', 'hall', 'chapel', 'hearth', 'tavern', 'crypt', 'theatre', 'studio'];

export function blendLook(a, b, t) {
  if (t <= 0) return { ...a }; if (t >= 1) return { ...b };
  const o = {};
  for (const k in b) {
    const x = a[k], y = b[k];
    if (typeof y === 'number' && typeof x === 'number') o[k] = x + (y - x) * t;
    else if (Array.isArray(y) && Array.isArray(x)) o[k] = y.map((v, i) => x[i] + (v - x[i]) * t);
    else o[k] = t < 0.5 ? x : y;
  }
  const l = Math.hypot(...o.dir) || 1; o.dir = scale3(o.dir, 1 / l);
  o.id = b.id;
  return o;
}
