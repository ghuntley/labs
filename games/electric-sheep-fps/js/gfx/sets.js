// Dresses each level: light, surfaces, furniture and the world beyond.
import * as THREE from './three.js';
import { Kit, N, S, E, W } from './kit.js';
import { loadModels, MODELS, instance } from './models.js';
import { loadTex } from './assets.js';
import { signMat } from './materials.js';
import { PAINTINGS } from './paintings.js';
import { clutter, ITEM } from './clutter.js';
import { smooth } from '../../core/util.js';

// ------------------------------------------------------------------ light
const OUT = {
  morning: { sky: { top: '#6e6a64', hor: '#b8a890', bot: '#4a443c', sun: '#ffd8a8', sunK: 1.2, dir: [0.6, 0.25, -0.7], p: [0.65, 0.3, 0.7, 0] },
    look: { env: 'overcast', envI: 0.75, fog: ['#a89a86', 0.007], sun: ['#ffe0b8', 1.9, [0.6, 0.45, -0.7]], win: 0.3, glow: 0.7, bake: 1.2, rim: ['#ffe0c0', 0.25], fill: ['#e0d8d0', 0.14], ambI: 0.8, grade: { sat: 0.78, contrast: 1.05, bloom: 0.05, gain: [1.04, 1, 0.95] } } },
  day: { sky: { top: '#74726c', hor: '#aaa498', bot: '#4a4844', sun: '#fff0d8', sunK: 1, dir: [-0.4, 0.6, -0.6], p: [0.75, 0.3, 0.7, 0] },
    look: { env: 'overcast', envI: 0.8, fog: ['#9c968a', 0.007], sun: ['#fff0dc', 1.8, [-0.4, 0.8, -0.5]], win: 0.25, glow: 0.7, bake: 1, rim: ['#ffffff', 0.2], fill: ['#e0e0e0', 0.14], ambI: 0.85, grade: { sat: 0.75, contrast: 1.05, bloom: 0.04 } } },
  dawn: { sky: { top: '#4e5058', hor: '#b08a78', bot: '#3a3434', sun: '#ffa070', sunK: 1.6, dir: [0.3, 0.08, -1], p: [0.6, 0.3, 0.6, 0] },
    look: { env: 'dawn', envI: 0.7, fog: ['#8e7a74', 0.008], sun: ['#ffb088', 1.6, [0.3, 0.25, -1]], win: 0.5, bake: 1.5, rim: ['#ffb090', 0.4], fill: ['#c0b0c0', 0.16], ambI: 0.7, grade: { sat: 0.75, contrast: 1.04, bloom: 0.07 } } },
  dusk: { sky: { top: '#2c2a34', hor: '#a0603c', bot: '#1e1a1a', sun: '#ff8040', sunK: 1.8, dir: [-0.7, 0.08, -0.7], p: [0.6, 0.3, 0.6, 0.2] },
    look: { env: 'dusk', envI: 0.5, fog: ['#6a4a40', 0.007], sun: ['#ff9058', 1.6, [-0.7, 0.25, -0.7]], win: 0.8, bake: 2, rim: ['#ff9a60', 0.5], fill: ['#c0a0b0', 0.18], ambI: 0.55, grade: { sat: 0.9, contrast: 1.06, bloom: 0.08 } } },
  night: { sky: { top: '#0a0b10', hor: '#3a2e28', bot: '#0a0a0c', sun: '#ff9a50', sunK: 0.5, dir: [0, -0.3, -1], p: [0.7, 0.3, 0.5, 0.8] },
    look: { env: 'night', envI: 0.22, fog: ['#2a2422', 0.008], sun: ['#8090c0', 0.45, [0.4, 0.8, 0.3]], wet: 0.3, win: 1.2, air: 0.03, airSun: 0.5, airLamp: 1.6, bake: 2.6, rim: ['#90a0d0', 0.55], fill: ['#a0a8c8', 0.2], amb: '#707890', ambI: 0.45, grade: { sat: 0.85, contrast: 1.06, bloom: 0.09, vig: 0.42, streak: 0.3 } } },
  nightfield: { sky: { top: '#0a0c14', hor: '#3a2e2a', bot: '#08080a', sun: '#ff9a50', sunK: 0.5, dir: [0, -0.3, -1], p: [0.6, 0.3, 0.5, 0.8] },
    look: { env: 'night', envI: 0.2, fog: ['#1c1a1c', 0.007], sun: ['#8090c0', 0.5, [-0.4, 0.7, 0.5]], bake: 3, air: 0.03, airLamp: 1.5, rim: ['#90a0d0', 0.6], fill: ['#a0a8c8', 0.22], amb: '#707890', ambI: 0.45, grade: { sat: 0.7, contrast: 1.05, bloom: 0.09, vig: 0.5 } } },
  seattle: { sky: { top: '#5e6a78', hor: '#a8b0b8', bot: '#40464c', sun: '#f0f4ff', sunK: 1, dir: [0.5, 0.5, -0.6], p: [0.7, 0.3, 0.5, 0] },
    look: { env: 'overcast', envI: 0.85, fog: ['#98a2ac', 0.005], sun: ['#f0f4ff', 2, [0.5, 0.7, -0.6]], win: 0.3, bake: 1, rim: ['#e0f0ff', 0.3], fill: ['#d0e0f0', 0.14], ambI: 0.85, grade: { sat: 0.8, contrast: 1.05, bloom: 0.05 } } },
  memory: { sky: { top: '#5a5048', hor: '#c0a080', bot: '#3a3028', sun: '#ffc080', sunK: 1.6, dir: [-0.5, 0.2, -0.8], p: [0.6, 0.3, 0.6, 0] },
    look: { env: 'dusk', envI: 0.6, fog: ['#a08870', 0.009], sun: ['#ffc890', 2.8, [-0.6, 0.45, -0.5]], bake: 1.2, air: 0.012, rim: ['#ffc890', 0.5], fill: ['#e0c8b0', 0.16], ambI: 0.8, grade: { sat: 0.68, contrast: 1.12, bloom: 0.08, vig: 0.55, grain: 0.04, gain: [1.08, 1, 0.9] } } },
  fusion: { kind: 'painted', sky: { top: '#6a5a48', hor: '#b89c78', bot: '#5a4834', sun: '#e8dcc0', k: 1, p: [0.25, 0, 0, 0] },
    look: { env: 'overcast', envI: 0.8, fog: ['#a08868', 0.012], sun: ['#ffe8c8', 1.5, [0.3, 0.8, 0.4]], air: 0.016, rim: ['#ffd8a0', 0.5], fill: ['#f0d8b8', 0.16], ambI: 0.8, grade: { sat: 0.8, contrast: 1.02, bloom: 0.1, vig: 0.55, grain: 0.04 } } },
  desert: { kind: 'painted', sky: { top: '#7a6a58', hor: '#d0b088', bot: '#6a5440', sun: '#f0e4c8', k: 1.05, p: [0.3, 0, 0, 0] },
    look: { env: 'overcast', envI: 0.85, fog: ['#b89c7c', 0.014], sun: ['#fff0d8', 1.8, [-0.3, 0.8, 0.5]], air: 0.016, rim: ['#ffe0b0', 0.5], fill: ['#f0dcc0', 0.16], ambI: 0.85, grade: { sat: 0.75, contrast: 1.02, bloom: 0.1, vig: 0.55, grain: 0.04 } } },
  tomb: { sky: { top: '#1a1512', hor: '#5a4a3e', bot: '#1e1814', sun: '#a08060', sunK: 0.8, dir: [0, 0.3, -1], p: [0.8, 0.4, 0.8, 0] },
    look: { env: 'dusk', envI: 0.6, fog: ['#3e332c', 0.024], sun: ['#d0b498', 1.5, [0.2, 0.8, -0.5]], bake: 3, air: 0.03, airLamp: 2, rim: ['#c0a080', 0.6], fill: ['#c0b0a0', 0.2], amb: '#908070', ambI: 0.6, grade: { exposure: 1.25, sat: 0.55, contrast: 1.06, bloom: 0.08, vig: 0.5, grain: 0.045 } } },
};
const room = (o = {}) => ({ env: 'hotel', envI: 0.3, bg: '#0a0908', fog: ['#1c1712', 0.014], air: 0.03, airLamp: 1.5, bake: 2.6, rim: ['#ffd0a0', 0.35], fill: ['#ffe8d0', 0.16], amb: '#b0a090', ambI: 0.5, grade: { bloom: 0.07, contrast: 1.05, vig: 0.42, sat: 0.88 }, ...o });
const IN = {
  morning: { look: room({ env: 'overcast', envI: 0.45, fog: ['#3a3228', 0.012], ambI: 0.65, rim: ['#fff0e0', 0.3] }), view: 'morning', lamp: 0.6 },
  day: { look: room({ env: 'overcast', envI: 0.4, fog: ['#34322e', 0.012], ambI: 0.6, rim: ['#e0e0e0', 0.3], fill: ['#e8e8e8', 0.16], grade: { bloom: 0.06, contrast: 1.05, vig: 0.45, sat: 0.75 } }), view: 'day', lamp: 0.6 },
  dusk: { look: room({ env: 'dusk', envI: 0.3, fog: ['#2e1e16', 0.014], rim: ['#ff9a60', 0.45] }), view: 'dusk', lamp: 0.9 },
  night: { look: room({ envI: 0.22 }), view: 'night', lamp: 1 },
  blackout: { look: room({ env: 'night', envI: 0.12, bake: 2.6, fog: ['#0c0e16', 0.025], air: 0.05, airLamp: 2.5, rim: ['#8090c0', 0.6], fill: ['#90a0c8', 0.16], amb: '#6070a0', ambI: 0.35, grade: { exposure: 1.25, bloom: 0.1, contrast: 1.05, vig: 0.45, sat: 0.7 } }), view: 'night', lamp: 0.3, torch: 1 },
  dark: { look: room({ env: 'night', envI: 0.08, bake: 2.4, fog: ['#0c0c0e', 0.04], air: 0.05, airLamp: 2.5, rim: ['#a0a8c0', 0.5], fill: ['#a0a8c0', 0.16], amb: '#707888', ambI: 0.3, grade: { bloom: 0.1, contrast: 1.08, vig: 0.55, sat: 0.7 } }), view: 'night', lamp: 1, torch: 1 },
  office: { look: room({ env: 'hall', envI: 0.4, fog: ['#2c322e', 0.01], rim: ['#e0f0e8', 0.3], fill: ['#f0fff8', 0.16], ambI: 0.6, refl: 0, reflK: 0.35 }), view: 'day', lamp: 1 },
  lounge: { look: room({ env: 'hotel', envI: 0.5, fog: ['#3a3e44', 0.008], air: 0.02, rim: ['#e0ecff', 0.35], fill: ['#f0f4ff', 0.16], ambI: 0.7, refl: 0, reflK: 0.45, grade: { bloom: 0.06, contrast: 1.05, vig: 0.35, sat: 0.9 } }), view: 'seattle', lamp: 1 },
  proving: { look: room({ env: 'hall', envI: 0.4, fog: ['#18202a', 0.014], air: 0.04, rim: ['#80c0ff', 0.5], fill: ['#c0d8ff', 0.18], ambI: 0.55, refl: 0, reflK: 0.6 }), view: 'night', lamp: 1 },
  shop: { look: room({ env: 'hall', envI: 0.4, fog: ['#30342e', 0.01], ambI: 0.6, fill: ['#f0f8f0', 0.16] }), view: 'day', lamp: 1 },
  opera: { look: room({ env: 'bar', envI: 0.3, fog: ['#20140c', 0.012], air: 0.04, rim: ['#ffc080', 0.5], fill: ['#ffd8b0', 0.18], grade: { bloom: 0.09, contrast: 1.06, vig: 0.45, sat: 1 } }), view: 'night', lamp: 1 },
  dressing: { look: room({ env: 'bar', envI: 0.3, fog: ['#2a1c14', 0.012], rim: ['#ffc890', 0.45] }), view: 'night', lamp: 1 },
  mission: { look: room({ env: 'hotel', envI: 0.35, fog: ['#1e201a', 0.013], air: 0.04, rim: ['#d0e0c0', 0.35], fill: ['#e8f0e0', 0.17], ambI: 0.55, refl: 0, reflK: 0.45, grade: { bloom: 0.07, contrast: 1.07, vig: 0.45, sat: 0.8, gain: [0.97, 1.02, 0.98] } }), view: 'day', lamp: 1 },
  museum: { look: room({ env: 'hotel', envI: 0.45, fog: ['#3a3630', 0.008], air: 0.02, rim: ['#fff0e0', 0.3], fill: ['#fff8f0', 0.16], ambI: 0.65, refl: 0, reflK: 0.4, grade: { bloom: 0.05, contrast: 1.04, vig: 0.35, sat: 1 } }), view: 'day', lamp: 1 },
  lift: { look: room({ envI: 0.3, fog: ['#1c1712', 0.02], realK: 0.3, grade: { bloom: 0.08, contrast: 1.1, vig: 0.55, sat: 0.8 } }), view: 'night', lamp: 1 },
  hotel: { look: room({ envI: 0.28, fog: ['#1c140e', 0.015], air: 0.035, rim: ['#ffb070', 0.5], grade: { bloom: 0.09, contrast: 1.08, vig: 0.5, sat: 0.9 } }), view: 'night', lamp: 1 },
};

// ------------------------------------------------------------------ surfaces
const STYLES = {
  plain: { floor: ['cfloor', '#808080'], wall: ['plaster', '#a0a0a0'] },
  home: { floor: ['carpet', '#6a5a48'], wall: ['plaster', '#a89a80'], ceil: ['plaster', '#b0a898'], trim: '#4a3828', light: ['#ffd0a0', 3, 5, 'dome'], deco: 'home' },
  bedroom: { floor: ['carpet', '#5a5048'], wall: ['plaster', '#8e9488'], ceil: ['plaster', '#b0a898'], trim: '#4a3828', light: ['#ffc890', 2.6, 5, 'dome'], deco: 'home' },
  kitchen: { floor: ['lino', '#8a7c68'], wall: ['plaster', '#b0a888'], wains: ['tiles', '#c8c0b0', 1.4], ceil: ['plaster', '#b0a898'], trim: '#5a4a38', light: ['#fff0d8', 3, 5, 'panel'] },
  flat: { floor: ['boards', '#a89888'], wall: ['paper', '#c0b8a8'], ceil: ['plaster', '#8a8478'], trim: '#3a3028', light: ['#ffc080', 3, 5, 'bulb'], deco: 'home' },
  flatk: { floor: ['dtiles', '#a09890'], wall: ['peel', '#b0a898'], wains: ['tiles', '#a8a090', 1.3], ceil: ['plaster', '#807a70'], light: ['#ffd8a8', 2.6, 5, 'bulb'] },
  hall: { floor: ['carpet', '#4e4038'], wall: ['peel', '#a09888'], wains: ['plaster', '#5a5044', 1.1], ceil: ['ceil', '#6a665e'], trim: '#2e2822', light: ['#ffd8a0', 2.4, 6, 'panel', 0.55], deco: 'hall' },
  ruin: { floor: ['boards', '#807468'], wall: ['peel', '#989080'], ceil: ['plaster', '#6a645a'], light: ['#c0c8d8', 1.2, 8, 'none'], deco: 'ruin' },
  ruin2: { floor: ['carpet', '#4a443c'], wall: ['paper', '#a09888'], ceil: ['plaster', '#6e685e'], light: ['#ffc890', 2, 8, 'bulb'], deco: 'ruin' },
  ruin3: { floor: ['boards', '#706860'], wall: ['damage', '#8a847a'], ceil: ['plaster', '#5e5a54'], light: ['#ffb070', 1.6, 9, 'bulb', 0.5], deco: 'ruin' },
  lobby: { floor: ['dtiles', '#8a847c'], wall: ['grime', '#a09890'], wains: ['panels', '#a09080', 1.3], ceil: ['ceil', '#5a5854'], trim: '#2a2420', light: ['#ffc890', 3, 7, 'panel', 0.6], deco: 'hall' },
  office: { floor: ['lino', '#6e6e66'], wall: ['plaster', '#8e9a8c'], wains: ['plaster', '#5e6a60', 1.1], ceil: ['ceil', '#a0a098'], trim: '#3a3e3a', light: ['#e8f4ec', 3, 4, 'panel'], deco: 'office' },
  chief: { floor: ['carpet', '#4a3a30'], wall: ['plaster', '#9a907c'], wains: ['panels', '#c0a890', 1.2], ceil: ['ceil', '#a09890'], trim: '#3a2a20', light: ['#ffe8c8', 3.2, 5, 'panel'], deco: 'office' },
  rosen: { floor: ['marble', '#b4b2ac'], wall: ['plaster', '#d8d6d0'], ceil: ['plaster', '#e0e0dc'], trim: '#8a8c90', light: ['#f0f4ff', 3, 5, 'panel'] },
  rosen2: { floor: ['parquet', '#a89888'], wall: ['walnut', '#a09088'], ceil: ['plaster', '#c8c8c4'], trim: '#2a2420', light: ['#fff0e0', 3, 5, 'dome'] },
  proving: { floor: ['polish', '#5a5e64'], wall: ['concrete', '#8a8e94'], wains: ['metal', '#4a5058', 1.5], ceil: ['concrete', '#4a4e54'], light: ['#c8e0ff', 9, 9, 'panel'], lightH: 6 },
  vet: { floor: ['lino', '#6e7a6c'], wall: ['plaster', '#a8b8a8'], wains: ['tiles', '#d0d8d0', 1.4], ceil: ['ceil', '#b0b0a8'], trim: '#4a5a50', light: ['#f0fff4', 3, 4.5, 'panel'], deco: 'vet' },
  shop: { floor: ['cfloor', '#6a6a66'], wall: ['block', '#7a7e78'], ceil: ['concrete', '#5a5a58'], light: ['#e8f0ff', 3, 5, 'hang'] },
  opera: { floor: ['carpet', '#5a1a1a'], wall: ['jacquard', '#7a2a24'], wains: ['panels', '#c0a080', 1.4], ceil: ['plaster', '#8a7458'], trim: '#a8843c' },
  stage: { floor: ['boards', '#6a5a50'], wall: ['fabric', '#1a1818'], ceil: ['plaster', '#141414'] },
  back: { floor: ['boards', '#5e544c'], wall: ['brick', '#6a6460'], ceil: ['concrete', '#3a3a3a'], light: ['#ffc890', 2.6, 6, 'bulb'] },
  dressing: { floor: ['carpet', '#5a4048'], wall: ['plaster', '#a08880'], ceil: ['plaster', '#b0a098'], trim: '#5a4038', light: ['#ffd0a0', 2.4, 6, 'dome'], deco: 'home' },
  mission: { floor: ['marble', '#8a8478'], wall: ['stone', '#a89c88'], wains: ['marble', '#6a645a', 1.6], ceil: ['plaster', '#8a8070'], trim: '#6a5a40', light: ['#ffe0b0', 8, 8, 'none'], lightH: 6 },
  mission2: { floor: ['terrazzo', '#a09888'], wall: ['plaster', '#8a8a78'], wains: ['panels', '#b0a090', 1.3], ceil: ['ceil', '#8a8a80'], trim: '#3a3028', light: ['#f0f0d8', 3.2, 5, 'panel'], deco: 'office' },
  chief2: { floor: ['parquet', '#8a7a6a'], wall: ['jacquard', '#3e4a3e'], wains: ['panels', '#c0a890', 1.3], ceil: ['plaster', '#8a8478'], trim: '#2e241c', light: ['#ffd8a8', 3.2, 5, 'dome'], deco: 'office' },
  freight: { floor: ['cfloor', '#5e5e5a'], wall: ['block', '#6e6e68'], ceil: ['concrete', '#4a4a48'], light: ['#ffd0a0', 3, 6, 'hang'] },
  museum: { floor: ['parquet', '#b0a090'], wall: ['plaster', '#c8c0b4'], ceil: ['plaster', '#d0ccc4'], trim: '#5a5048', light: ['#fff0dc', 5, 7, 'none'] },
  giftshop: { floor: ['parquet', '#b0a090'], wall: ['plaster', '#8a6a5a'], ceil: ['plaster', '#d0ccc4'], trim: '#3a2a20', light: ['#ffe8c8', 4, 7, 'none'] },
  lift: { floor: ['grate', '#5a5a5a'], wall: ['walnut', '#a09080'], wains: ['metal', '#8a8478', 1], ceil: ['metal', '#6a6a6a'], trim: '#8a7040', light: ['#ffe8c8', 3, 5, 'panel'] },
  hotel: { floor: ['carpet', '#5a2e28'], wall: ['jacquard', '#8a7458'], wains: ['panels', '#c0a890', 1], ceil: ['plaster', '#a89c88'], trim: '#4a3424', light: ['#ffc890', 3, 6, 'dome'], deco: 'home' },
  hcorr: { floor: ['carpet', '#5a2420'], wall: ['jacquard', '#6e5a44'], wains: ['panels', '#b09880', 1.1], ceil: ['plaster', '#9a8e7c'], trim: '#3e2c20', light: ['#ffc080', 2.6, 6, 'dome'], deco: 'hcorr' },
  roof: { floor: ['roof', '#5e5a56'], edge: ['concrete', '#8a847c'] }, roof2: { floor: ['roof', '#4e4a48'], edge: ['brick', '#a09890'] }, roof3: { floor: ['roof', '#5a5654'], edge: ['stone', '#a89c88'] },
  rosenroof: { floor: ['paving', '#d0d0cc'], edge: ['marble', '#c8c8c4'], cap: '#b0b4b8' },
  garden: { floor: ['dust', '#7a7064'], edge: ['brick', '#8a8078'] }, street: { floor: ['asphalt', '#5a5a5c'] }, lot: { floor: ['asphalt', '#55534f'] },
  yard: { floor: ['dust', '#6a6258'], edge: ['rcorr', '#a09890'] }, road: { floor: ['dust', '#7a7064'], edge: ['concrete', '#8a8680'] },
};

// ------------------------------------------------------------------ building blocks
function drawSolid(k, s) {
  const g = k.g, { x0, z0, x1, z1, y0, y1 } = s, w = x1 - x0, d = z1 - z0, h = y1 - y0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = k.r;
  const mat = () => (s.mat === 'plain' || !s.mat ? g.plain(s.c || '#808080', 0.4) : g.set(s.mat, s.c || '#ffffff'));
  switch (s.kind) {
    case 'counter':
      mat().box(x0 + 0.04, y0, z0 + 0.04, x1 - 0.04, y1 - 0.05, z1 - 0.04, 'yY', { ao: 0.4 }); g.plain(s.top || '#888', 0.3).box(x0, y1 - 0.05, z0, x1, y1, z1, '');
      g.plain('#1a1612', 0.6); if (w > d) for (let x = x0 + 0.6; x < x1 - 0.2; x += 0.6) { g.box(x, y0 + 0.1, z0 + 0.03, x + 0.015, y1 - 0.1, z1 - 0.03, 'yY'); } else for (let z = z0 + 0.6; z < z1 - 0.2; z += 0.6) g.box(x0 + 0.03, y0 + 0.1, z, x1 - 0.03, y1 - 0.1, z + 0.015, 'yY');
      break;
    case 'desk':
      if (s.mat === 'plain') { // a slab of dark stone on a steel frame
        g.set('marble', '#4a4a4c', { size: 6 }).box(x0, y1 - 0.05, z0, x1, y1, z1, ''); g.chrome('#a0a4a8', 0.3).box(x0 + 0.08, y1 - 0.09, z0 + 0.08, x1 - 0.08, y1 - 0.05, z1 - 0.08, 'Y');
        for (const x of [x0 + 0.15, x1 - 0.15]) { g.cbox(x, y0, cz, 0.05, h - 0.09, d - 0.3); g.cbox(x, y0, cz, 0.08, 0.03, d - 0.1); }
        g.plain('#2a2c30', 0.5, 0.5).box(x0 + 0.15, y0 + 0.3, cz - 0.01, x1 - 0.15, y1 - 0.09, cz + 0.01, 'Y');
      } else { mat().box(x0, y1 - 0.06, z0, x1, y1, z1, ''); g.box(x0 + 0.05, y0, z0 + 0.05, x0 + 0.6, y1 - 0.06, z1 - 0.05, 'yY').box(x1 - 0.6, y0, z0 + 0.05, x1 - 0.05, y1 - 0.06, z1 - 0.05, 'yY').box(x0 + 0.6, y0 + 0.25, z1 - 0.12, x1 - 0.6, y1 - 0.06, z1 - 0.08, 'Y'); g.set('leather', '#2a3a2e').box(cx - 0.5, y1, cz - 0.3, cx + 0.5, y1 + 0.005, cz + 0.3, 'y'); }
      break;
    case 'fence': {
      const alongX = w > d, len = alongX ? w : d, n = Math.max(1, Math.round(len / 1.6)); g.set('planks', k.L.meta.dead ? '#6a6460' : '#b0a090');
      for (let i = 0; i <= n; i++) { const t = i / n; g.cbox(alongX ? x0 + w * t : cx, y0, alongX ? cz : z0 + d * t, 0.09, h, 0.09); }
      for (const y of [0.35, 0.7, 1.02]) g.box(alongX ? x0 : cx - 0.02, y0 + y, alongX ? cz - 0.02 : z0, alongX ? x1 : cx + 0.02, y0 + y + 0.09, alongX ? cz + 0.02 : z1, '');
      break;
    }
    case 'cage': {
      const c = s.fine ? '#c8ccd0' : '#3a3c3e'; g.set(s.fine ? 'grass' : 'straw', s.fine ? '#56643e' : '#c8b890').box(x0, y0, z0, x1, y0 + 0.08, z1, 'y');
      g.plain(c, 0.35, 0.8);
      for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) g.cbox(x, y0, z, 0.06, h, 0.06);
      for (const y of [0.1, h]) { g.box(x0, y0 + y - 0.03, z0 - 0.03, x1, y0 + y + 0.03, z0 + 0.03, '').box(x0, y0 + y - 0.03, z1 - 0.03, x1, y0 + y + 0.03, z1 + 0.03, '').box(x0 - 0.03, y0 + y - 0.03, z0, x0 + 0.03, y0 + y + 0.03, z1, '').box(x1 - 0.03, y0 + y - 0.03, z0, x1 + 0.03, y0 + y + 0.03, z1, ''); }
      if (s.fine) { g.set('glass', '#a0b0c0').box(x0, y0 + 0.1, z0, x1, y1, z1, 'yY'); g.glow('#f0f8ff', 3).box(x0 + 0.3, y1 - 0.06, cz - 0.05, x1 - 0.3, y1 - 0.02, cz + 0.05, ''); }
      else { const st = k.d ? 0.14 : 0.3; for (let x = x0 + st; x < x1; x += st) g.rod([x, y0 + 0.1, z0], [x, y1, z0], 0.01, 4).rod([x, y0 + 0.1, z1], [x, y1, z1], 0.01, 4); for (let z = z0 + st; z < z1; z += st) g.rod([x0, y0 + 0.1, z], [x0, y1, z], 0.01, 4).rod([x1, y0 + 0.1, z], [x1, y1, z], 0.01, 4); g.box(x0, y1, z0, x1, y1 + 0.04, z1, ''); }
      k.lamp(cx, y1 - 0.3, cz, '#ffe8c8', 2.5, 5);
      break;
    }
    case 'hut': case 'shed':
      mat().box(x0, y0, z0, x1, y1, z1, 'y', { ao: 0.3 }); g.plain(s.fine ? '#b0b4b8' : '#4a4844', 0.6, s.fine ? 0.8 : 0).box(x0 - 0.15, y1, z0 - 0.15, x1 + 0.15, y1 + 0.2, z1 + 0.15, '');
      if (!s.fine && k.d) { // rooftop plant and conduit
        g.plain('#5a5c5c', 0.5, 0.6).cbox(cx - w * 0.2, y1 + 0.2, cz, 1, 0.6, 0.8).cyl(cx + w * 0.25, y1 + 0.2, cz + d * 0.2, 0.15, 1.1, 10).cyl(cx + w * 0.25, y1 + 1.3, cz + d * 0.2, 0.25, 0.15, 10, 0.02);
        g.plain('#3a3a3a', 0.5, 0.7).rod([x0 - 0.05, y0, z0 + 0.3], [x0 - 0.05, y1, z0 + 0.3], 0.04).rod([x0 - 0.05, y0 + 2, z0 + 0.3], [x0 - 0.05, y0 + 2, z1 - 0.3], 0.03);
        g.plain('#5a5e58', 0.5, 0.6).box(x0 - 0.2, y0 + 1.2, cz - 0.3, x0, y0 + 2.05, cz + 0.3, 'X');
        k.smudge(k.atlas.stain(0), x0 - 0.01, y1 - 0.9, z0 + 1.2, 1.2, 1.8, W); k.smudge(k.atlas.crack(1), x1 + 0.01, y0 + 1.6, cz, 1.6, 1.6, E);
      } else if (s.fine) { g.plain('#8a9098', 0.35, 0.8); for (let x = x0; x <= x1 + 0.01; x += w / 8) if (Math.abs(x - cx) > 1.4) g.box(x - 0.04, y0, z1, x + 0.04, y1, z1 + 0.12, 'zy'); }
      if (s.kind === 'shed') { g.set('shutter', '#6a6a60').box(x1, y0, z0 + 5, x1 + 0.05, y0 + 2.6, z1 - 0.5, 'xy'); break; }
      if (s.fine || z1 < 0) { k.door(cx, z1, S, { w: s.fine ? 2.4 : 1.2, h: s.fine ? 3 : 2.2, double: !!s.fine, c: s.fine ? '#c0c4c8' : '#5a5e60', light: '#60ff90' }); k.lamp(cx, 3.2, z1 + 1, '#ffe8c8', 3, 7); }
      else { k.door(cx, z0, N, { c: '#5a5e60' }); g.glow('#ffd8a0', 5).cbox(cx, 2.5, z0 - 0.1, 0.3, 0.12, 0.15); k.lamp(cx, 2.4, z0 - 0.8, '#ffd8a0', 4, 9); }
      break;
    case 'planter': g.set('marble', '#c4c4c0').box(x0, y0, z0, x1, y1, z1, 'y'); g.set('grass', '#4c5a38').floor(x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1, y1 + 0.01); k.m('fern', cx, y1, cz, r() * 6, 1.4); k.m('fern', cx + 0.3, y1, cz + 0.2, r() * 6, 1.1); break;
    case 'pedestal': g.set('marble', '#b8b4ac').box(x0, y0, z0, x1, y1, z1, 'y', { ao: 0.3 }).box(x0 - 0.04, y1 - 0.08, z0 - 0.04, x1 + 0.04, y1, z1 + 0.04, ''); g.plain('#3a3a3a', 0.4).box(x0 - 0.03, y0, z0 - 0.03, x1 + 0.03, y0 + 0.08, z1 + 0.03, 'y'); break;
    case 'pillar': mat().box(x0, y0, z0, x1, y1, z1, 'yY', { ao: 0.4 }); g.set('panels', '#a09080').box(x0 - 0.02, y0, z0 - 0.02, x1 + 0.02, y0 + 1.3, z1 + 0.02, 'y'); g.plain('#2a2420', 0.5).box(x0 - 0.05, y0 + 1.3, z0 - 0.05, x1 + 0.05, y0 + 1.38, z1 + 0.05, '').box(x0 - 0.1, y1 - 0.3, z0 - 0.1, x1 + 0.1, y1, z1 + 0.1, 'Y'); break;
    case 'column': { const R = w / 2; g.set('marble', '#a8a294').lathe(cx, y0, cz, [[R * 1.25, 0], [R * 1.25, 0.3], [R * 1.05, 0.4], [R, 0.5]], 20).lathe(cx, y0, cz, [[R * 0.9, h - 0.7], [R * 1.1, h - 0.5], [R * 1.3, h - 0.3], [R * 1.3, h]], 20);
      // fluted shaft
      const fl = k.d ? 16 : 8, n = fl * (k.d ? 4 : 2);
      g.surf(n, 4, (u, v) => { const a = -u * Math.PI * 2, q = R * (1 - 0.1 * v) * (1 - 0.05 * Math.abs(Math.cos(a * fl / 2))); return [cx + Math.cos(a) * q, y0 + 0.5 + v * (h - 1.2), cz + Math.sin(a) * q]; }, { su: R * 6.28, sv: h - 1.2, shade: u => 1 - 0.18 * Math.abs(Math.cos(u * Math.PI * fl)) });
      g.cbox(cx, y0, cz, R * 2.7, 0.18, R * 2.7).box(cx - R * 1.4, y1 - 0.2, cz - R * 1.4, cx + R * 1.4, y1, cz + R * 1.4, 'Y'); break; }
    case 'cover': g.plain(s.c, 0.35, 0.2).box(x0, y0, z0, x1, y1, z1, 'y', { ao: 0.3 }); g.plain('#2a2e34', 0.4, 0.6).box(x0 - 0.02, y0, z0 - 0.02, x1 + 0.02, y0 + 0.15, z1 + 0.02, 'y').box(x0 - 0.02, y1 - 0.1, z0 - 0.02, x1 + 0.02, y1 + 0.01, z1 + 0.02, '');
      g.glow('#50b8ff', 3).box(x0 - 0.025, y1 - 0.2, z0 - 0.025, x1 + 0.025, y1 - 0.16, z1 + 0.025, 'yY');
      g.plain('#2a2e34', 0.4, 0.6); for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) g.cbox(x, y0, z, 0.1, h, 0.1);
      { const t = k.atlas.stencil('N6-' + String(10 + ((cx * 7 + cz * 3 + 100) | 0) % 90 % 6), '#3a4048'); if (w >= d) { k.smudge(t, cx, y0 + 0.6, z1 + 0.01, 0.9, 0.22, S); k.smudge(t, cx, y0 + 0.6, z0 - 0.01, 0.9, 0.22, N); } else { k.smudge(t, x1 + 0.01, y0 + 0.6, cz, 0.9, 0.22, E); k.smudge(t, x0 - 0.01, y0 + 0.6, cz, 0.9, 0.22, W); } }
      if (h > 3) for (let y = 1.5; y < h - 0.5; y += 0.8) g.plain('#3a3e44', 0.5, 0.5).box(x0 - 0.03, y0 + y, z0 + 0.3, x1 + 0.03, y0 + y + 0.3, z1 - 0.3, '');
      break;
    case 'flat': g.set('planks', '#6a5a48').box(x0, y0, z0, x1, y1, z1, 'y'); k.sign(k.atlas.scenery(s.i), cx, y0 + h / 2, z1 + 0.01, w, h, S, 0.12); k.sign(k.atlas.scenery(s.i + 1), cx, y0 + h / 2, z0 - 0.01, w, h, N, 0.12); break;
    case 'altar': g.set('stone', '#b0a080').box(x0, y0, z0, x1, y1, z1, 'y'); g.glow('#ff9030', 6).sphere(cx, y1 + 0.15, cz, 0.15, 8, 1.4); k.lamp(cx, y1 + 0.6, cz, '#ff9030', 3, 6); break;
    case 'gwall': g.set('plaster', '#b8b0a4').box(x0, y0, z0, x1, y1, z1, 'y', { ao: 0.3 }); g.plain('#5a5048').box(x0 - 0.02, y0, z0 - 0.02, x1 + 0.02, y0 + 0.14, z1 + 0.02, 'y');
      (k.gwalls ||= []).push(...(w > d ? [{ x: cx, y: y0, z: z1, ry: S, len: w }, { x: cx, y: y0, z: z0, ry: N, len: w }] : [{ x: x1, y: y0, z: cz, ry: E, len: d }, { x: x0, y: y0, z: cz, ry: W, len: d }])); break;
    default:
      if (s.ruin) { // broken top
        const alongX = w > d, len = alongX ? w : d, n = Math.ceil(len / 0.8);
        for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, hh = h * (0.75 + 0.25 * Math.sin(i * 1.7 + x0) * r()); mat(); if (alongX) g.box(x0 + w * a, y0 - 1, z0, x0 + w * b, y0 + hh, z1, 'y', { flat: 1 }); else g.box(x0, y0 - 1, z0 + d * a, x1, y0 + hh, z0 + d * b, 'y', { flat: 1 });
          if (k.d) { const px = alongX ? x0 + w * (a + b) / 2 : cx, pz = alongX ? cz : z0 + d * (a + b) / 2; // loose bricks and rebar
            g.push(px, y0 + hh, pz, r() * 3, 1, r.range(-0.2, 0.2)); g.set('brick', '#a09890').box(-0.15, -0.03, -0.1, 0.15, 0.1, 0.1, 'y', { flat: 1 }); g.pop();
            if (i % 3 === 1) g.plain('#4a3024', 0.7, 0.5).tube([[px, y0 + hh - 0.1, pz], [px + 0.03, y0 + hh + 0.4, pz], [px + 0.2, y0 + hh + 0.6, pz + 0.1]], 0.012, 4);
            for (let j = 0; j < 3; j++) { const o = (j % 2 ? 1 : -1) * r.range(0.4, 1.1), qx = alongX ? px + r.range(-0.3, 0.3) : px + o, qz = alongX ? pz + o : pz + r.range(-0.3, 0.3), q = r.range(0.06, 0.18); g.push(qx, k.L.floorAt(qx, qz), qz, r() * 6, 1, r.range(-0.3, 0.3)); g.set(j ? 'concrete' : 'brick', j ? '#8a8074' : '#c0a898', { size: 1 }).box(-q, -0.05, -q * 0.6, q, q * 0.6, q * 0.6, 'y', { flat: 1 }); g.pop(); } } }
      } else mat().box(x0, y0, z0, x1, y1, z1, 'y', { ao: 0.3 });
  }
}

const SCREEN = { consoletv: [0.68, 0.5], ebox: [0.36, 0.24], vidphone: [0.24, 0.15], terminal: [0.31, 0.23] };
function drawProp(k, p) {
  const md = MODELS[p.kind]; if (!md) return;
  if (p.tag) { const o = k.obj(p.kind, p.x, p.y, p.z, p.ry, p.s); (k.tagged[p.tag] ||= []).push(o); if (p.kind === 'toadbox') { const t = instance('toad', { wear: 0.2 }); t.position.y = 0.05; t.scale.setScalar(1.1); o.add(t); k.own.push(t.userData.mat); k.toad = t; } return; }
  k.m(p.kind, p.x, p.y, p.z, p.ry, p.s, { tint: p.tint, rx: p.rx, e: k.lampK < 0.5 ? 0.15 : 1 });
  const sc = SCREEN[p.kind];
  if (sc && md.marks.screen) {
    const [mx, my, mz] = md.marks.screen, c = Math.cos(p.ry), s = Math.sin(p.ry), x = p.x + (mx * c + mz * s) * p.s, y = p.y + my * p.s, z = p.z + (-mx * s + mz * c) * p.s;
    const uv = p.kind === 'consoletv' ? k.atlas.tv(k.L.base === 'conapt' ? 1 : 0) : p.kind === 'ebox' ? k.atlas.view('dusk') : k.atlas.data(p.kind === 'terminal' ? (k.r() * 4) | 0 : 0, p.kind === 'terminal' ? '#60e090' : '#80c0b0');
    k.sign(uv, x, y, z, sc[0] * p.s, sc[1] * p.s, p.ry, k.lampK < 0.5 ? 0.1 : 1.3);
    if (p.kind === 'consoletv' || p.kind === 'ebox') {
      const S = { kind: p.kind, x, y, z, ry: p.ry }; k.screens.push(S);
      if (k.lampK > 0.5) S.lamp = k.lamp(x + s * 0.8, y + 0.2, z + c * 0.8, p.kind === 'ebox' ? '#ffb070' : '#8090ff', 1.5, 4.5);
      if (p.kind === 'consoletv') { S.cover = k.add(new THREE.Mesh(new THREE.PlaneGeometry(sc[0] * p.s, sc[1] * p.s), new THREE.MeshBasicMaterial({ color: 0x0a0b0c, transparent: true, opacity: 0, depthWrite: false })), x + s * 0.006, y, z + c * 0.006); S.cover.rotation.y = p.ry; S.cover.userData.noRefl = true; }
    }
  }
  if (p.kind === 'flamp' && k.lampK > 0.5) k.lamp(p.x, p.y + 1.5, p.z, '#ffc080', 3, 6);
  if (p.kind === 'slamp') { k.lamp(p.x, p.y + 3.4, p.z, '#ffc080', 7, 13); if (k.night) k.cone(p.x, p.y + 3.5, p.z, '#ffc080', 2.2, 3.5, 0.035, 0.2); }
  if (p.kind === 'floodlight') { const fx = Math.sin(p.ry), fz = Math.cos(p.ry); k.lamp(p.x + fx * 6, p.y + 5, p.z + fz * 6, '#fff0d8', 9, 22); if (k.night || k.mood === 'dusk') k.cone(p.x + fx * 0.5, p.y + 6, p.z + fz * 0.5, '#fff0d8', 3.5, 6, 0.03, 0.5); }
  if (p.kind === 'vanity') k.lamp(p.x + Math.sin(p.ry) * 0.8, p.y + 1.6, p.z + Math.cos(p.ry) * 0.8, '#ffd8a0', 3, 6);
  if (p.kind === 'booth') k.lamp(p.x, 3.2, p.z, '#ffd8a0', 5, 10);
  if (p.kind === 'console') k.lamp(p.x + Math.sin(p.ry), p.y + 1.5, p.z + Math.cos(p.ry), '#80c0a0', 1.5, 4);
}

// Scatter fittings along the walls of each room.
function decorate(k) {
  const r = k.r, g = k.g, A = k.atlas;
  for (const f of k.faces) {
    const st = f.room.st, kind = st.deco; if (!kind || f.len < 1.2) continue;
    const tx = Math.cos(f.ry), tz = -Math.sin(f.ry), nx = Math.sin(f.ry), nz = Math.cos(f.ry);
    const at = u => [f.x + tx * u, f.z + tz * u];
    const step = kind === 'hall' ? 4.5 : kind === 'hcorr' ? 5 : kind === 'office' ? 3.5 : 2.6, n = Math.floor(f.len / step) || (f.len > 1.8 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const u = -f.len / 2 + (i + 0.5) * f.len / n, [x, z] = at(u);
      if (!k.isFree(x + nx * 0.4, z + nz * 0.4, 0.45)) continue;
      const q = r();
      if (kind === 'hall') {
        if (f.room.style === 'lobby') { if (q < 0.5) k.sign(A.poster(r.int(0, 3)), x + nx * 0.02, f.y + 2.1, z + nz * 0.02, 0.8, 1.13, f.ry, 0.05); continue; }
        k.door(x, z, f.ry, { mat: 'wood', c: r.pick(['#8a7060', '#7a6a60', '#6a6058']), frame: '#2e2822', y: f.y, w: 1.0, h: 2.1 });
        k.sign(A.box(String(100 + r.int(1, 60)), '#d8c8a0', '#2a2420', { w: 96, h: 48 }), x + nx * 0.09, f.y + 1.7, z + nz * 0.09, 0.2, 0.1, f.ry, 0.1);
        if (q < 0.4) k.spill(A.litter(i % 2), x + nx * 0.8, f.y + 0.01, z + nz * 0.8, 1.4, 1.4, r() * 6, 0.9, '#b0a898');
        if (q > 0.75 && f.len / n > 3) { const [a, b] = at(u + 1.6); k.sign(A.poster(r.int(0, 3)), a + nx * 0.02, f.y + 1.7, b + nz * 0.02, 0.6, 0.85, f.ry, 0.05); }
      } else if (kind === 'hcorr') {
        if (f.room.name === 'lifts') continue;
        k.door(x, z, f.ry, { mat: 'walnut', c: '#c0a890', frame: '#3e2c20', y: f.y, w: 1.05, h: 2.2 });
        k.sign(A.box(String(800 + r.int(1, 40)), '#e8c880', '#2a1c14', { w: 96, h: 48 }), x + nx * 0.09, f.y + 1.7, z + nz * 0.09, 0.2, 0.1, f.ry, 0.3);
        const [a, b] = at(u + 1.5); if (Math.abs(u + 1.5) < f.len / 2 - 0.2) k.sconce(a, f.y + 1.9, b, f.ry, '#ffc080', 1.5, 5);
      } else if (kind === 'office') {
        if (q < 0.3) k.frame(A.board(i % 2), x, f.y + 1.75, z, 1.5, 1, f.ry, '#4a3a2a'); else if (q < 0.45) k.sign(A.clock(), x + nx * 0.03, f.y + 2.3, z + nz * 0.03, 0.4, 0.4, f.ry, 0.1, { cut: 1 });
        else if (q < 0.65) k.sign(A.poster(r.pick([0, 3, 1])), x + nx * 0.02, f.y + 1.75, z + nz * 0.02, 0.55, 0.78, f.ry, 0.05);
      } else if (kind === 'vet') { if (q < 0.6) k.frame(q < 0.3 ? A.poster(5) : A.photo(i), x, f.y + 2, z, 0.5, q < 0.3 ? 0.7 : 0.38, f.ry, '#6a5a48'); }
      else if (kind === 'home') { if (q < 0.5) k.frame(A.photo(r.int(0, 3)), x, f.y + 1.65, z, 0.6, 0.45, f.ry, '#3a2a1c'); }
      else if (kind === 'ruin') {
        if (q < 0.3) { g.push(x, f.y + 1.6, z, f.ry, 1, 0, r.range(-0.15, 0.15)); k.frame(A.photo(r.int(0, 3)), 0, 0, 0, 0.5, 0.38, 0, '#3a2a1c'); g.pop(); }
        else if (q < 0.6) k.smudge(A.stain(i % 2), x + nx * 0.015, f.y + f.h - 1.05, z + nz * 0.015, 1.4, 2.1, f.ry);
        else if (q < 0.75) k.smudge(A.crack(i % 3), x + nx * 0.015, f.y + 1.5, z + nz * 0.015, 1.5, 1.5, f.ry);
      }
    }
  }
  for (const rm of k.L.rooms) {
    const kind = rm.st?.deco;
    if ((kind === 'ruin' || kind === 'hall') && !rm.ramp && k.d) {
      const n = Math.round((rm.x1 - rm.x0) * (rm.z1 - rm.z0) / (kind === 'ruin' ? 8 : 14));
      for (let i = 0; i < n; i++) { const x = r.range(rm.x0 + 0.7, rm.x1 - 0.7), z = r.range(rm.z0 + 0.7, rm.z1 - 0.7); k.spill(A.litter(i % 2), x, rm.y + 0.01, z, 1.3, 1.3, r() * 6, 0.9, '#b0a898'); }
      if (kind === 'ruin' && r() < 0.7) { const x = r() < 0.5 ? rm.x0 + 0.5 : rm.x1 - 0.5, z = rm.z0 + 0.5; if (k.isFree(x, z, 0.3)) k.m(r() < 0.5 ? 'box' : 'bag', x, rm.y, z, r() * 6, r.range(0.9, 1.2)); }
    }
  }
}

// ------------------------------------------------------------------ beyond
function city(k, cx, cz, y, o = {}) {
  const g = k.g, r = k.r, night = k.night, n = Math.round((o.n || 70) * (k.d ? 1 : 0.45));
  g.plain(night ? '#121214' : '#5a5650', 0.9).floor(cx - 900, cz - 900, cx + 900, cz + 900, y - 1, { seg: 1e9 });
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = (o.r0 || 60) + Math.pow(r(), 0.8) * (o.r1 || 380), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const w = r.range(16, 40), h = r.range(o.h0 || 25, o.h1 || 110) * (0.7 + d / 600);
    const c = r.pick(o.cols || ['#6a665e', '#5e5a56', '#746c62', '#585a5c', '#6e6458']);
    k.tower(x, z, w, w * r.range(0.7, 1.3), h, { y, c, mat: d < 120 ? 'facade' : 'concrete', on: o.on ?? 0.12, e: 1.4, fl: 4, beacon: h > 80, crown: !k.d ? 0 : d < (k.d > 1 ? 150 : 100) ? 2 : 1 });
  }
  // a few drifting hovercars
  if (k.d) for (let i = 0; i < 6; i++) {
    const c = k.obj(i % 3 ? 'hover' : 'hover2', 0, 0, 0, 0, 1.2, { shadow: false }), R = r.range(70, 160), H = y + (o.drop || 0) + r.range(10, 50), sp = r.range(0.04, 0.09) * (i % 2 ? 1 : -1), ph = r() * 6;
    k.tick(t => { const a = ph + t * sp; c.position.set(cx + Math.cos(a) * R, H, cz + Math.sin(a) * R); c.rotation.y = -a + (sp > 0 ? 0 : Math.PI); });
  }
}
function hills(k, cx, cz, c = '#6e665c', tall = 1) {
  const g = k.g, n = k.d ? 96 : 32, B = k.L.bounds;
  g.set('dust', c, { size: 14 }).grid(cx - 600, cz - 600, cx + 600, cz + 600, n, n, (x, z) => {
    const qx = Math.max(B[0], Math.min(B[2], x)), qz = Math.max(B[1], Math.min(B[3], z)), d = Math.hypot(x - qx, z - qz), base = k.L.terrain ? k.L.terrain(qx, qz) : 0;
    const r = 0.5 + 0.25 * Math.sin(x * 0.011 + z * 0.006 + 1) + 0.15 * Math.sin(z * 0.019 - x * 0.013) + 0.07 * Math.sin(x * 0.043 + z * 0.037) + 0.03 * Math.sin(z * 0.09 - x * 0.07);
    return base * (1 - smooth(d / 200) * 0.6) - 1.5 + smooth((d - 40) / 380) * (10 + 75 * r * r) * tall;
  });
}
// A weathered crag of stacked boulders.
function outcrop(k, x, y, z, s, c) {
  const g = k.g, r = k.r; g.set('cliff', c);
  for (let i = 0; i < 4; i++) { const a = r() * 6, d = i ? s * 0.8 : 0, q = s * (i ? r.range(0.4, 0.7) : 1), ph = r() * 9, tall = r.range(0.6, 1.0);
    g.push(x + Math.cos(a) * d, y, z + Math.sin(a) * d, a);
    g.surf(k.d ? 20 : 8, k.d ? 10 : 4, (u, v) => { const t = -u * Math.PI * 2, e = v * 1.5, n = 1 + 0.22 * Math.sin(t * 3 + ph) + 0.14 * Math.sin(t * 5 + v * 7 + ph) + 0.1 * Math.sin(v * 17 + t * 2 + ph), R = Math.cos(e) ** 0.7 * q * n; return [Math.cos(t) * R, Math.sin(e) * q * tall * n - 0.5, Math.sin(t) * R * 0.8]; }, { su: q * 4, sv: q * 1.5, shade: (u, v) => 0.7 + 0.3 * v });
    g.pop(); }
}
function terrain(k, mat, c, size = 5, rim = 1e9) {
  const [x0, z0, x1, z1] = k.L.bounds, pad = 30, res = k.d > 1 ? 1.5 : k.d ? 2.5 : 5;
  const nx = Math.round((x1 - x0 + pad * 2) / res), nz = Math.round((z1 - z0 + pad * 2) / res);
  k.g.set(mat, c, { size }).grid(x0 - pad, z0 - pad, x1 + pad, z1 + pad, nx, nz, (x, z) => { const qx = Math.max(x0, Math.min(x1, x)), qz = Math.max(z0, Math.min(z1, z)), d = Math.hypot(x - qx, z - qz);
    // beyond the playable ground a steep rim rolls over and sinks into the far hills
    const y = d > 0 && rim < 1e9 ? k.L.terrain(qx, qz) + Math.min(k.L.terrain(x, z) - k.L.terrain(qx, qz), rim * (1 - Math.exp(-d / 8)) + Math.sin(x * 0.3 + z * 0.23) * Math.min(1, d / 6)) - smooth((d - 14) / 14) * (rim + 3) : k.L.terrain(x, z);
    return y - (x < x0 - pad + 1 || x > x1 + pad - 1 || z < z0 - pad + 1 || z > z1 + pad - 1 ? 3 : 0); }, (x, y, z) => 0.85 + 0.15 * Math.sin(x * 0.2 + z * 0.13));
}
function frontage(k, x, z0, z1, ry, o = {}) {
  const r = k.r; let z = z0, i = 0;
  const names = o.names || ['PAWN', 'HOTEL', 'LIQUOR', 'DINER', 'REPAIRS', 'PHARMACY', 'LAUNDRY', 'BAR', 'ROOMS', 'SUPPLY'];
  while (z < z1 - 2) {
    const w = Math.min(z1 - z, r.range(7, 11)), cz = z + w / 2, mat = r.pick(['brick', 'ybrick', 'concrete', 'grime', 'stone', 'facade']);
    const c = ['brick', 'ybrick', 'grime'].includes(mat) ? '#a8a098' : r.pick(['#7a746c', '#6e6a66', '#857a6c', '#66686a']);
    const special = o.special?.(cz, w);
    const kind = special ? 'shop' : r() < (o.open ?? 0.4) ? 'shop' : r.pick(['shutter', 'shutter', 'door', 'blank']);
    const h = r.range(10, 24), ni = r.int(0, names.length - 1), sign = special || (r() < 0.6 ? [names[ni], '#e8dcc0', ['#5a2a20', '#2a3a4a', '#2e4a36', '#6a5020'][ni % 4]] : null); // one look per name keeps the atlas small
    const nn = r.int(0, 3), neon = !special && kind === 'shop' && r() < 0.5 ? (o.neon || ['OPEN', 'BAR', 'EAT', 'OPEN'])[nn] : null;
    k.front(x, cz, ry, w, h, { kind, mat, c, i: i++, lit: kind === 'shop' ? (k.night ? 1.2 : 0.6) : 0.5, occ: 0.12, sign, neon, nc: ['#ff5a3a', '#ffb040', '#50c8c0', '#ffb040'][nn], awning: kind === 'shop' && r() < 0.5 ? r.pick(['#6a2a20', '#2a4a3a', '#3a3a5a']) : null });
    z += w;
  }
}

// ------------------------------------------------------------------ per level
const DRESS = {
  waste(k) {
    const v = k.v; k.amb = 'wind';
    terrain(k, v === 'field' ? 'cracked' : 'dust', v === 'memory' ? '#8a7a68' : '#7e776e');
    hills(k, 0, -20, '#6e665c');
    k.tufts(-40, -60, 40, 20, 260, 0.7, '#a89878', 'grass0'); k.tufts(-40, -60, 40, 20, 50, 1.1, '#8a7c68', 'bush0');
    k.weather('ash', 900, '#c8b8a0', 30);
    if (v === 'field') { for (let i = 0; i < 34; i++) k.tower(k.r.range(-260, 260), -200 - k.r() * 160, k.r.range(16, 30), 24, k.r.range(30, 120), { c: '#2a2a30', on: 0.12, e: 2.5, y: -6, fl: 5, crown: k.d ? 1 : 0 });
      k.lamp(-1.5, 1.2, 5.8, '#ffe8c0', 6, 14); k.lamp(-3.5, 2.5, 3, '#ffb070', 3, 8); k.lamp(2.5, 2.2, 0.5, '#ffd8b0', 2.5, 8, { noAir: 1 }); }
    if (v === 'memory') { k.g.set('planks', '#8a7a68'); for (let x = -28; x < 28; x += 3) { const y = k.L.floorAt(x, -46); k.g.cbox(x, y - 0.2, -46, 0.12, 1.4, 0.12); } k.m('watertower', -24, k.L.floorAt(-24, -40) - 0.3, -40, 0.3); }
    if (!v) for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28, x = Math.cos(a) * 62, z = -25 + Math.sin(a) * 68; outcrop(k, x, k.L.terrain(x, z) - 2, z, 5 + (i % 4) * 2, '#5e5850'); }
    k.litter = { n: 160, kinds: ['pebble', 'pebble', 'stick', 'parts', 'tin'] };
  },
  hill(k) {
    const v = k.v; k.amb = v === 'tomb' ? 'tomb' : 'wind';
    terrain(k, v === 'tomb' ? 'burnt' : v === 'desert' ? 'cracked' : 'dust', v === 'tomb' ? '#a89888' : v === 'desert' ? '#a88c6c' : '#8a7258', 5, v === 'tomb' ? 3 : 1e9);
    hills(k, 0, -30, v === 'tomb' ? '#3a3430' : '#8a7058', v === 'desert' ? 0.3 : 1);
    if (v !== 'tomb') k.tufts(-25, -70, 25, 20, 160, 0.6, '#a08a68');
    k.weather('motes', 700, v === 'tomb' ? '#a09080' : '#ffd8a0', 24);
    k.litter = { n: 120, kinds: ['pebble', 'pebble', 'stick'] };
    if (v === 'tomb') { k.lamp(2, 4, -13, '#c8b098', 5, 16); k.lamp(0, 4, 6, '#a09080', 4, 14); k.lamp(1, 5, -3, '#b0a090', 3, 14); k.cone(2, 16, -13, '#e0c8a8', 4, 16, 0.035, 1.2); k.cone(-8, 16, -24, '#c8b098', 3, 16, 0.025, 1); k.cone(10, 16, -4, '#c8b098', 3, 16, 0.025, 1);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28, x = Math.cos(a) * 30, z = -13 + Math.sin(a) * 30; k.m('bones', x, k.L.terrain(x, z) - 0.5, z, a, 6); } }
  },
  home(k) {
    k.amb = 'room'; const V = k.view;
    k.window(-2.3, 1.6, -3, 1.8, 1.3, S, V, { curtain: '#7a5a40' }); k.window(-8.5, 1.6, 0, 1.0, 1.1, E, V, { blinds: 0.4 }); k.window(5.9, 1.8, -3, 1.4, 0.8, S, V, { blinds: 0.3 });
    k.decal(k.atlas.rug(0), 0, 0.01, 0.3, 3, 2.2); k.m('mug', 0.2, 0.39, 0.2); k.g.push(-0.3, 0.39, 0.25, 1.3); ITEM.books(k.g, k.r); k.g.pop();
    { const g = k.g; g.set('walnut', '#c0b0a0').box(7.12, 1.5, -2.4, 7.5, 2.3, 0.1, 'X');
      for (let i = 0; i < 5; i++) { const z = -2.4 + i * 0.5; g.set('walnut', '#d0c0b0').box(7.1, 1.53, z + 0.02, 7.12, 2.27, z + 0.48, 'X'); g.chrome().box(7.08, 1.58, z + (i % 2 ? 0.06 : 0.42), 7.1, 1.7, z + (i % 2 ? 0.08 : 0.44), 'X'); }
      for (const [z0, z1] of [[-2.4, -1.53], [-0.87, 0.1]]) for (let i = 0; i < 2; i++) { const z = z0 + (z1 - z0) * (i + 0.5) / 2; g.chrome().box(6.92, 0.74, z - 0.07, 6.945, 0.76, z + 0.07, 'X'); }
      g.chrome('#b0b0b0', 0.3).cbox(6.2, 0.92, -2.7, 0.64, 0.015, 0.44); g.plain('#3a3c3e', 0.3, 0.8).cbox(6.2, 0.93, -2.7, 0.54, 0.008, 0.34); g.chrome().tube([[6.2, 0.93, -2.95], [6.2, 1.15, -2.95], [6.2, 1.2, -2.88], [6.2, 1.15, -2.8]], 0.014, 6); }
    k.m('pot', 7.0, 0.92, -1.05); k.busy = [[6.2, -2.7, 0.5], [0.2, 0.2, 0.3], [-0.3, 0.25, 0.4]];
  },
  roof(k) { roofSet(k); },
  'tenderloin:roof'(k) { roofSet(k); },
  'opera:roof'(k) { roofSet(k); k.g.set('stone', '#a89c88').lathe(-40, -30, -40, [[14, 0], [14, 34], [12, 36], [8, 42], [2, 45], [0, 46]], 24); },
  conapt(k) {
    k.amb = 'empty'; const V = k.view;
    k.window(0.6, 1.6, -6, 1.6, 1.3, S, V, { curtain: '#6a6450' }); k.window(-7.5, 1.6, -3, 1.2, 1.1, E, V, { blinds: 0.5 }); k.window(-16, 1.6, 1.5, 1.6, 1.3, E, V);
    k.window(37.5, -2, -7, 1.8, 1.3, S, V); k.window(30, -2, -6, 1.4, 1.2, S, V); k.window(36.5, -2, 9, 1.4, 1.2, N, V); k.window(47, -2, 9, 1.4, 1.2, N, V); k.window(-11.5, 1.6, 9, 1.4, 1.2, N, V);
    k.decal(k.atlas.rug(2), -0.5, 0.01, -3, 3, 2.2); k.g.chrome().cbox(6.7, 0.92, -4.6, 0.4, 0.02, 0.6); k.m('mug', 5.1, 0.59, -3.3); k.m('pot', 6.7, 0.92, -3.2); k.busy = [[6.7, -4.6, 0.5], [6.7, -3.2, 0.3], [5.1, -3.3, 0.3]];
    k.sign(k.atlas.poster(2), -3.98, 1.7, -1.2, 0.6, 0.85, E, 0.05);
    // outside
    const y = -7.2, g = k.g;
    g.set('facade', '#6a665e').box(40, y, -40, 63.9, y + 70, -1.1, 'y', { seg: 1e9 }).box(40, y, 5.1, 63.9, y + 70, 40, 'y', { seg: 1e9 }).box(40, y + 2.9, -1.1, 63.9, y + 70, 5.1, '', { seg: 1e9 });
    g.set('win', '#ffc890', { e: 1.3, r: 0.03, w: 3 }).panel(63.95, y + 38, 0, 78, 60, E, [0, 0, 26, 18]);
    k.sign(k.atlas.box('3967-C', '#d8d0c0', '#2a2826'), 64, y + 3.6, 2, 2.4, 0.6, E, 0.6);
    k.lamp(65, y + 3, 2, '#ffc890', 3, 9); k.lamp(74, y + 12, 2, k.night ? '#8090c0' : '#e0d8c8', k.night ? 9 : 12, 40, { f: 0.01, box: [63.5, -12, 90, 16], noAir: 1 });
    if (k.night) { k.lamp(74, y + 2, 2, '#8090c0', 0.12, 1e3, { amb: 1, noReal: true, box: [63.9, -12, 90, 16], yr: [y - 1, y + 30] }); k.m('slamp', 73, y, 3.6, N); k.lamp(73, y + 3.4, 3.2, '#ffc080', 5, 12); k.cone(73, y + 3.5, 3.6, '#ffc080', 2.2, 3.5, 0.035, 0.2); }
    k.litter = { box: [64, -10, 84, 14], n: 50, kinds: ['pebble', 'stick', 'tin', 'rubble', 'wad'] };
    g.set('paving', '#6a665e').floor(64, 1, 84, 3, y + 0.01);
    k.tufts(64.5, -9.5, 83.5, 13.5, 500, 0.8, '#a89c80'); k.tufts(75, -5, 77, -3, 30, 0.7, '#8aa070'); k.tufts(65, -9, 83, 13, 25, 1.2, '#a09480', 'bush0');
    city(k, 74, 2, y, { r0: 70, n: 40, h1: 90, on: 0.04 });
  },
  'conapt:hunt'(k) {
    k.amb = 'empty';
    k.window(62.6, 10.6, -21, 1.6, 1.3, S, 'night'); k.window(54.5, 10.6, -18, 1.2, 1.1, E, 'night');
    k.door(0, 8, N, { w: 2.6, h: 2.8, double: true, c: '#4a4e50' });
    k.sign(k.atlas.box('CONAPT 3967-C', '#d8d0c0', '#2a2826'), 0, 3, -7.98, 3.2, 0.8, S, 0.3);
    // Baty's warning lights
    for (const [x, y, z] of [[-9, 3, -7], [9, 3, -7], [26, 7, 0], [40, 7, 0], [52, 7, 0], [48, 11.5, -13.5], [66, 11.5, -13.5]]) { k.g.glow('#ff3020', 5, k.r()).cbox(x, y, z, 0.2, 0.12, 0.2); k.lamp(x, y - 0.3, z, '#ff3a28', 2.2, 8); }
    for (const [x, y, z, c] of [[-6, 3.6, 3, '#8098c8'], [6, 3.6, -3, '#8098c8'], [0, 3.6, -2, '#c8a080'], [30, 7, 0, '#8098c8'], [42, 7, 0, '#c8a080'], [52, 9.5, -7, '#8098c8'], [62, 11.4, -18, '#8098c8'], [56, 11.4, -18, '#c8a080'], [67, 11.4, -18.5, '#8098c8']]) k.lamp(x, y, z, c, 1.6, 11, { f: 0.15, noAir: 1, real: 0.8 });
    for (const x of [30, 42, 58]) k.m('sensor', x, x > 50 ? 9 : 4.5, x > 50 ? -12.2 : -1.8, 0);
  },
  row(k) {
    k.amb = 'street'; const g = k.g;
    g.set('asphalt', '#5a5a5c').floor(-7, -110, 7, -50, 0, { seg: 4 }).floor(-7, 14, 7, 60, 0, { seg: 4 });
    for (const s of [-1, 1]) g.set('paving', '#8a8680').box(s < 0 ? -7 : 4.6, 0, -110, s < 0 ? -4.6 : 7, 0.03, 60, 'y');
    for (let z = -100; z < 50; z += 6) k.spill(k.atlas.paint('#b8a060'), 0, 0.012, z + 1.5, 0.18, 3);
    for (const [x, z] of [[2, 4], [-2.2, -14], [1.5, -36]]) k.spill(k.atlas.manhole(), x, 0.012, z, 0.9, 0.9, 0, 0.5);
    for (let x = -4; x <= 4; x += 1) k.spill(k.atlas.paint('#b8b4a8'), x, 0.012, 12.5, 0.6, 2.4);
    k.litter = { n: 70, edge: 1, kinds: ['paper', 'wad', 'tin', 'bottle', 'bag', 'crate', 'box', 'rubble'], lift: x => (Math.abs(x) > 4.6 ? 0.03 : 0), skip: (x, z) => x > 4 && z > -14 && z < -2 };
    const names = ['ANIMAL ROW', 'LIVE STOCK', 'FEED & TACK', 'RARE BIRDS', 'KENNELS', 'AQUARIA', 'SIDNEY\'S'];
    frontage(k, 7, -110, -14, W, { names, open: 0.6, neon: ['OPEN', 'LIVE', 'PETS', 'OPEN'] }); k.front(7, -8, W, 12, 16, { kind: 'shop', mat: 'brick', c: '#b0a090', i: 2, lit: k.night ? 1.3 : 0.8, sign: ['HAPPY DOG PET SHOP', '#fff0d0', '#7a2a1a'], awning: '#7a2a1a', occ: 0.2 }); frontage(k, 7, -2, 60, W, { names, open: 0.6, neon: ['OPEN', 'LIVE', 'PETS', 'OPEN'] });
    frontage(k, -7, -110, 60, E, { names, open: 0.6, neon: ['OPEN', 'LIVE', 'PETS', 'OPEN'] });
    for (const z of [-50.5, 14.5]) for (let x = -6; x <= 6; x += 1.6) k.m('barrier', x, 0, z, 0);
    const P = { cage: ['OSTRICH', '$30,000'], cage2: ['NUBIAN GOAT', 'PRICE ON REQUEST'], cage3: ['RABBITS', 'FROM $900'], cage4: ['SOLD', ''], cage5: ['RESERVED', ''] };
    for (const [n, [a, b]] of Object.entries(P)) { const m = k.L.marks[n], s = Math.sign(m.ax); k.sign(k.atlas.price(a, b || '—'), m.ax - s * (n === 'cage' ? 1.34 : n === 'cage2' ? 1.14 : n === 'cage3' ? 0.84 : 0.94), 2.0 + (n === 'cage' ? 0.6 : n === 'cage2' ? 0 : -0.5), m.az + 0.5, 0.7, 0.3, s > 0 ? W : E, 0.5); }
    k.m('cat', 5.8, 0.08, -26, -1.2, 1.5);
    for (let z = 10; z > -50; z -= 9) { g.plain('#111').cable([-7, 7, z], [7, 7.5, z - 2], 1, 0.02); }
    city(k, 0, -20, 0, { r0: 90, n: 40, h0: 50, h1: 160 });
    k.weather('ash', 600, '#b0a898', 26);
  },
  'row:side'(k) {
    k.amb = 'street'; frontage(k, 12, -16, 12, W, { open: 0.1 }); frontage(k, -12, -16, 12, E, { open: 0.1 });
    for (const [z, ry] of [[-16, S], [12, N]]) for (let x = -8; x <= 8; x += 8) k.front(x, z, ry, 8, 14 + k.r() * 8, { kind: 'shutter', mat: 'brick', c: '#a09890', lit: 0.4 });
    k.trash(-10, 8, 4); k.trash(10, -14, 3); k.m('tyre', 9, 0, 9, 1); k.m('tyre', -10, 0, -4, 2);
    city(k, 0, 0, 0, { r0: 60, n: 30, h0: 40 }); k.weather('ash', 500, '#b0a898', 24);
    for (let x = -9; x <= 9; x += 3) k.spill(k.atlas.paint('#b8b4a8'), x, 0.012, -13, 0.14, 5);
    k.smudge(k.atlas.stencil('NO PARKING', '#c8b070'), -4, 3.05, -15.9, 2.4, 0.6, S);
    k.litter = { n: 60, edge: 1, kinds: ['paper', 'wad', 'tin', 'bottle', 'bag', 'rubble', 'plank', 'tyre', 'parts'] };
  },
  hall(k) {
    k.amb = 'office';
    for (const z of [-1, 3]) { k.window(-8, 1.9, z, 2.2, 1.3, E, 'day', { blinds: 0.5 }); k.window(8, 1.9, z, 2.2, 1.3, W, 'day', { blinds: 0.5 }); }
    k.window(0, 1.9, -24, 4, 1.4, S, 'day', { blinds: 0.6 }); k.window(5, 1.9, -20, 2, 1.3, W, 'day', { blinds: 0.6 });
    k.door(0, 8, N, { w: 2, double: true, c: '#6a6e70' }); k.reserve(0, 8, 1.5);
    k.sign(k.atlas.seal('S.F.P.D.'), -4.5, 2.1, -5.97, 1.1, 1.1, S, 0.1, { cut: 1 }); k.reserve(-4.5, -6, 1);
    k.sign(k.atlas.box('INSP. H. BRYANT', '#e8dcc0', '#2a2420'), 0, 2.7, -15.88, 1.2, 0.3, S, 0.2);
    k.frame(k.atlas.board(1), 3, 1.9, -16.02, 1.8, 1.2, N, '#4a3a2a'); k.reserve(3, -16, 1.2);
    k.m('fan', 0, 2.68, 1, 0, 1);
  },
  yard(k) {
    k.amb = 'yard'; const g = k.g, r = k.r;
    for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; k.m('scrap', s * r.range(29, 40), 0, -50 + i * 4.5, r() * 3, r.range(1.2, 2)); }
    for (let i = 0; i < 10; i++) k.m(r.pick(['tyre', 'barrel', 'jerry']), r.range(-25, 25), 0, r.pick([13, -49]), r() * 6, 1.2);
    // gantry
    g.set('rust', '#c0a080'); for (const x of [-25, 25]) { g.cbox(x, 0, -25.5, 0.7, 13, 0.7).cbox(x, 0, -22.5, 0.7, 13, 0.7); for (let y = 0; y < 12; y += 4) g.rod([x, y, -25.5], [x, y + 4, -22.5], 0.12, 4).rod([x, y, -22.5], [x, y + 4, -25.5], 0.12, 4); }
    g.box(-25.5, 12.6, -25, 25.5, 13.1, -23, ''); g.box(-25.5, 14.8, -24.8, 25.5, 15.1, -23.2, '');
    for (let x = -25; x < 25; x += 2.5) for (const z of [-24.7, -23.3]) g.rod([x, 13.1, z], [x + 1.25, 14.8, z], 0.09, 4).rod([x + 1.25, 14.8, z], [x + 2.5, 13.1, z], 0.09, 4);
    g.plain('#8a6a20', 0.5, 0.5).box(4.8, 11.6, -25, 7.2, 12.6, -23, '');
    g.plain('#222').rod([5.7, 11.6, -24], [5.9, 7.1, -24], 0.04).rod([6.3, 11.6, -24], [6.1, 7.1, -24], 0.04); g.plain('#3a3a3a', 0.5, 0.8).cyl(6, 6.6, -24, 1.2, 0.5, 16, 1.2, 2);
    // heaps of spoil and stacked containers beyond the fence
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, x = Math.cos(a) * 66, z = -18 + Math.sin(a) * 62; g.set('rubble', '#a09890').lathe(x, -1, z, [[14, 0], [9, 5], [4, 9], [0.5, 10.5]], 10); }
    for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, z = -48 + (i >> 1) * 11; for (let j = 0; j < 1 + (i * 7) % 3; j++) g.set('corr', ['#6a3a2a', '#3a4a5a', '#5a5a3a', '#7a5a2a'][(i + j) % 4]).box(s * 44 - 1.3, j * 2.6, z, s * 44 + 1.3, j * 2.6 + 2.6, z + 6.5, 'y', { flat: 1 }); }
    for (let z = -44; z < 12; z += 8) for (const s of [-1, 1]) { g.plain('#3a3430', 0.6, 0.6).cbox(s * 25.9, 0, z, 0.2, 4.3, 0.25); }
    for (let x = -24; x <= 24; x += 8) g.plain('#3a3430', 0.6, 0.6).cbox(x, 0, -49.9, 0.25, 4.3, 0.2);
    k.smudge(k.atlas.stencil('KEEP CLEAR', '#c8a020'), -13.98, 2.9, 4.5, 2.2, 0.55, E); k.smudge(k.atlas.stencil('BAY 4', '#c8c0a8'), 25.98, 2.2, -8, 3, 0.75, W); k.smudge(k.atlas.stencil('SCRAP ONLY', '#c8c0a8'), -25.98, 2.2, -20, 3.4, 0.85, E);
    g.set('gravel', '#5a5650').floor(-4, -38, 4, 14, 0.01, { seg: 4 });
    k.litter = { n: 130, edge: 1, kinds: ['parts', 'parts', 'rubble', 'drum', 'tyre', 'jerry', 'plank', 'cable'] };
    k.boxSign('BAY AREA SCAVENGERS', '#f0e0b0', '#3a4a3a', -13.8, 4.2, 2, 1.1, E, { e: 0.6 }); g.plain('#333').rod([-14, 3.4, 0.5], [-14, 3.7, 0.5], 0.05).rod([-14, 3.4, 3.5], [-14, 3.7, 3.5], 0.05);
    for (let x = -3; x < 3; x += 3) k.decal(k.atlas.hazard(), x + 1.5, 0.02, -38, 3, 0.4);
    k.steam.push([-10, 0.5, -40], [15, 0.5, -8]);
    city(k, 0, -20, 0, { r0: 100, n: 40 }); k.weather('ash', 700, '#b0a898', 30);
  },
  'yard:wedge'(k) {
    k.amb = 'wind'; const g = k.g;
    g.set('asphalt', '#55555a').floor(-8, -300, 8, 200, 0.02, { seg: 6 }); for (let z = -120; z < 60; z += 8) k.spill(k.atlas.paint('#c8c0a0'), 0, 0.032, z + 2, 0.24, 4);
    for (const x of [-7.4, 7.4]) for (let z = -100; z < 40; z += 6) k.spill(k.atlas.paint('#b8b4a8'), x, 0.032, z, 0.18, 6);
    k.spill(k.atlas.stencil('STOP', '#d8d0b8'), 3.5, 0.034, -1, 4, 1.4);
    for (let i = 0; i < 12; i++) k.spill(i % 2 ? k.atlas.crack(i % 3) : k.atlas.spill(i % 2), k.r.range(-6, 6), 0.033, k.r.range(-48, 12), 2.5, 2.5, i, 0.6);
    for (const s of [-1, 1]) for (let z = -60; z > -200; z -= 30) { g.plain('#3a3028', 0.9).cyl(s * 14, 0, z, 0.18, 9, 6); g.box(s * 14 - 1.2, 8.2, z - 0.08, s * 14 + 1.2, 8.4, z + 0.08, ''); g.plain('#111').cable([s * 14 + 1, 8.4, z], [s * 14 + 1, 8.4, z - 30], 1.2, 0.03, 6); }
    k.litter = { n: 90, kinds: ['pebble', 'stick', 'parts', 'rubble', 'tin'], skip: x => Math.abs(x) < 8.5 };
    g.set('metal', '#5a5e64').cbox(-10, 0, -4, 0.5, 7, 0.5).cbox(10, 0, -4, 0.5, 7, 0.5).box(-10.5, 6.5, -4.4, 10.5, 7.3, -3.6, '');
    k.boxSign('POLICE CHECKPOINT · STOP', '#ffffff', '#8a1a14', 0, 6.9, -3.4, 1.1, S, { e: 1.5, w: 768 });
    for (const x of [-9, 9]) { g.glow('#ff3020', 8, x).cbox(x, 7.3, -4, 0.4, 0.3, 0.4); }
    k.lamp(-6, 2, 6, '#ff3020', 3, 8); k.lamp(9, 2, -6, '#3060ff', 3, 8);
    k.m('billboard', -40, 0, -70, 0.5); g.push(-40, 0, -70, 0.5); k.sign(k.atlas.box('EMIGRATE', '#f0dcb0', '#a8402a', { sub: 'A NEW LIFE ON MARS', w: 512, h: 208 }), 0, 8, -0.03, 10, 4, 0, 0.5); g.pop();
    hills(k, 0, -20); k.tufts(-24, -50, -9, 14, 200, 0.7, '#a89878'); k.tufts(9, -50, 24, 14, 200, 0.7, '#a89878'); k.weather('ash', 700, '#c0b0a0', 30);
  },
  rosen(k) {
    roofSet(k, { cols: ['#8a9098', '#7a8088', '#9aa0a8'], on: 0.3, h1: 160 });
    k.sign(k.atlas.box('ROSEN ASSOCIATION', '#20304a', '#e8ecf0', { w: 512 }), 0, 4, -16.97, 5, 0.94, S, 0.6);
    k.m('rabbits', 8.3, 0.08, -1, 1); k.m('goat', -8.5, 0.08, -11, 1.2); k.m('goat_h', -8.5 + Math.sin(1.2) * 0.47, 0.94, -11 + Math.cos(1.2) * 0.47, 1.2);
  },
  'rosen:inside'(k) {
    k.amb = 'office';
    k.window(-8, 2.3, 2, 10, 3.6, E, 'seattle', { frame: '#8a8c90', i: 6, r: 12 }); k.window(8, 2.3, 3, 8, 3.6, W, 'seattle', { frame: '#8a8c90', i: 6, r: 12 });
    k.window(-5, 1.9, -9, 5, 2.2, E, 'seattle', { blinds: 0.5, frame: '#2a2420' });
    k.sign(k.atlas.box('ROSEN', '#20304a', '#e8ecf0'), -6.5, 2.6, -3.97, 2, 0.5, S, 0.5);
    k.g.plain('#b8bcc0', 0.35, 0.8); for (const x of [-7.7, -5.3]) k.g.box(x - 0.03, 0, -4, x + 0.03, 4.5, -3.94, 'zy'); for (let x = 5.4; x < 8; x += 0.4) k.g.set('walnut', '#a09088').box(x, 0, -4, x + 0.12, 4.5, -3.92, 'zy');
    k.decal(k.atlas.rug(1), -3, 0.01, 3.3, 4, 3, 0, { tint: '#c0c8d0' });
    k.strip(-5, 3.55, -4, 5, -4, '#e0ecff', 3); k.frame(k.atlas.poster(7), 4.98, 1.8, -8, 1, 1.4, W, '#8a8c90');
  },
  'rosen:proving'(k) {
    k.amb = 'lab'; const g = k.g;
    for (let x = -16; x <= 16; x += 8) { k.strip(x, 0.02, -21, x, 17, '#3a90e0', 1.5, 0.05); }
    for (let z = -20; z <= 16; z += 6) { g.set('metal', '#5a6068').box(-18, 8.2, z - 0.3, 18, 9, z + 0.3, 'Y').box(-18, 0, z - 0.4, -17.5, 8.2, z + 0.4, 'xy').box(17.5, 0, z - 0.4, 18, 8.2, z + 0.4, 'Xy'); }
    k.pipes([-17.3, 6.5, -21], [-17.3, 6.5, 17], 3, '#5a5e64', 0.1); k.pipes([16.7, 6.5, -21], [16.7, 6.5, 17], 3, '#5a5e64', 0.1);
    for (const [x, z, t] of [[-8, 12, 'ZONE A'], [8, 0, 'ZONE B'], [-8, -14, 'ZONE C']]) k.spill(k.atlas.stencil(t, '#c8d8e8'), x, 0.012, z, 5, 1.25);
    for (let x = -16; x < 16; x += 2) k.decal(k.atlas.hazard(), x + 1, 0.012, -18.8, 2, 0.25);
    for (let x = -16; x < 16; x += 4) k.sign(k.atlas.hazard(), x + 2, 0.75, 17.98, 4, 0.5, N, 0.1);
    g.plain('#1a1e24', 0.1, 0.8).box(-6, 4.5, 17.9, 6, 7, 18, 'Z'); g.glow('#a0c8ff', 0.8).box(-5.8, 4.7, 17.88, 5.8, 6.8, 17.9, 'Z');
    k.sign(k.atlas.box('PROVING FLOOR 6', '#c8e0ff', '#1a2430', { w: 512 }), 0, 5.5, -21.97, 8, 1.5, S, 1);
    for (const x of [-17.97, 17.97]) for (let z = -18; z < 18; z += 12) k.sign(k.atlas.data((z + 18) / 12, '#50b8ff'), x, 4, z, 3, 2, x < 0 ? E : W, 1.5);
  },
  vet(k) {
    k.amb = 'office';
    k.window(-3.2, 1.7, 5, 2.6, 1.6, N, 'day'); k.door(-1, 5, N, { c: '#8a9a90', w: 1.2 }); k.reserve(-1, 5, 1);
    k.sign(k.atlas.box('VAN NESS PET HOSPITAL', '#ffffff', '#2e6a5a', { w: 512 }), -1.5, 2.4, -3.97, 3.4, 0.64, S, 0.5); k.reserve(-1.5, -4, 2);
    k.pipes([-4.8, 3.3, -11.8], [4.8, 3.3, -11.8], 3); k.m('carrier', 3.6, 0, -11.5, 0.3); k.m('toolbox', 1, 0, -11.6, 0.2);
    k.m('cat', 0.1, 1.05, -0.85, 0.3);
  },
  tenderloin(k) {
    k.amb = 'empty'; k.door(0, 4, N, { w: 1.8, double: true, c: '#5a5e60', light: '#ff4020' }); k.lamp(0, 2.4, 3, '#ffb070', 1.5, 6);
    for (const z of [-3, -8, -16, -25]) k.door(z % 2 ? 1.4 : -1.4, z, z % 2 ? W : E, { mat: 'wood', c: '#6a5a50', frame: '#2a2420' });
    k.lamp(0, 2.3, -34, '#8090c0', 1.5, 7); k.window(0, 1.7, -38, 1.4, 1.1, S, 'night', { blinds: 0.7 });
  },
  opera(k) {
    k.amb = 'hall'; const g = k.g;
    // proscenium and curtains
    g.set('plaster', '#8a7048').box(-9.4, 0, -14.6, -8.6, 13, -13.6, 'y').box(8.6, 0, -14.6, 9.4, 13, -13.6, 'y').box(-9.4, 9.5, -14.6, 9.4, 13, -13.6, 'Y');
    g.plain('#c8a048', 0.3, 1).box(-8.7, 0, -13.62, -8.55, 9.6, -13.5, 'y').box(8.55, 0, -13.62, 8.7, 9.6, -13.5, 'y').box(-8.7, 9.45, -13.62, 8.7, 9.65, -13.5, '');
    g.set('velvet', '#7a1418');
    const drape = (x0, x1, y0, y1, z) => g.surf(40, 2, (u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z + Math.sin(u * 60) * 0.12]);
    drape(-8.7, -6.3, 0, 9.6, -14.8); drape(6.3, 8.7, 0, 9.6, -14.8); drape(-8.7, 8.7, 8.2, 9.6, -14.7);
    k.sign(k.atlas.scenery(9), 0, 5, -25.95, 18, 10, S, 0.35);
    g.glow('#ffd8a0', 4); for (let x = -8; x <= 8; x += 1) g.cbox(x, 0, -14.9, 0.3, 0.08, 0.1);
    for (const x of [-5, 0, 5]) { k.lamp(x, 6, -16.5, '#ffd8b0', 9, 14, { f: 0.08, noAir: 1 }); k.shaft(x * 0.6, 11, -18.5, '#ffd8b0', 2.5, 11, 0.08, 0.3); }
    k.lamp(0, 4, -23, '#6070ff', 8, 14, { f: 0.08 });
    // balconies and boxes
    for (const s of [-1, 1]) for (const y of [3.6, 7.2]) {
      const x = s * 11, xi = s * 9.3; g.set('plaster', '#a08860').box(Math.min(x, xi), y, -13, Math.max(x, xi), y + 1.1, 12, ''); g.plain('#c8a048', 0.3, 1).box(xi - 0.05, y + 1.05, -13, xi + 0.05, y + 1.18, 12, '').box(xi - 0.04, y + 0.1, -13, xi + 0.04, y + 0.2, 12, '');
      for (let z = -11; z < 12; z += 4) { g.glow('#ffc080', 4).sphere(xi - s * 0.1, y + 0.6, z, 0.1, 8); g.set('velvet', '#6a1418').box(Math.min(x, xi) + 0.8 * (s < 0 ? 0 : 1), y + 1.1, z + 1.9, Math.max(x, xi) - 0.8 * (s < 0 ? 1 : 0), y + 3.6, z + 2.1, 'y'); }
      k.lamp(s * 8, y + 1, -2, '#ffc080', 5, 14, { f: 0.1 });
    }
    g.set('plaster', '#a08860').box(-11, 3.6, 10.3, 11, 4.7, 12, '');
    for (const [x, z] of [[0, -4], [0, 5]]) { k.m('chand', x, 9.5, z, 0, 3); g.plain('#222').rod([x, 11.8, z], [x, 13, z], 0.03); k.lamp(x, 9, z, '#ffc890', 8, 18, { f: 0.06 }); }
    k.door(0, 12, N, { w: 2.4, h: 2.8, double: true, mat: 'wood', c: '#a08060' });
    k.pipes([11.2, 3, -24], [11.2, 3, -44], 2); k.sign(k.atlas.label('MISS LUFT'), 12.5, 2.55, -43.95, 0.8, 0.2, S, 0.3);
  },
  'opera:room'(k) { k.amb = 'room'; k.door(0.5, 3, N, { mat: 'wood', c: '#a08068' }); k.reserve(0.5, 3, 1); k.sign(k.atlas.poster(4), -2.98, 1.8, -1.4, 0.7, 1, E, 0.1); k.reserve(-3, -1.4, 0.6); k.sign(k.atlas.poster(4), 1.4, 1.7, -2.98, 0.7, 1, S, 0.1); k.reserve(1.4, -3, 0.6); },
  mission(k) {
    k.amb = 'hall'; const g = k.g;
    for (const s of [-1, 1]) for (const z of [-0.5, 6]) k.window(s * 12, 5, z, 2.4, 4.5, s < 0 ? E : W, 'day', { frame: '#4a4034', i: 6, r: 14, rays: 0.22 });
    for (const [x, z] of [[0, 6], [0, 0], [-9.5, 2], [9.5, 2]]) { k.m('chand', x, 6, z, 0, 2.2); g.plain('#222').rod([x, 7.7, z], [x, 9, z], 0.03); }
    for (let z = -4; z < 12; z += 6.5) g.set('stone', '#988c78').box(-12, 8.3, z - 0.4, 12, 9, z + 0.4, 'Y');
    k.sign(k.atlas.seal('POLICE'), 0, 6, -7.97, 2.6, 2.6, S, 0.15, { cut: 1 }); k.sign(k.atlas.label('HALL OF JUSTICE', '#e0c070', '#2a2420'), 0, 4.4, -7.9, 4.4, 0.7, S, 0.3);
    k.door(0, 12, N, { w: 3, h: 3.6, double: true, mat: 'wood', c: '#8a7058' });
    k.sign(k.atlas.box('INSP. GARLAND', '#e8dcc0', '#2a2420'), 0, 3.1, -31.88, 1.4, 0.35, S, 0.2);
    k.window(5, 2, -35.5, 1.8, 1.4, W, 'day', { blinds: 0.7 }); k.window(-2.8, 2, -41, 1.8, 1.4, S, 'day', { blinds: 0.7 }); k.window(2.8, 2, -41, 1.8, 1.4, S, 'day', { blinds: 0.7 });
    k.decal(k.atlas.rug(2), 0, 0.01, -36, 4, 3);
    k.door(24, -23, W, { w: 3, h: 3, double: true, c: '#6a6e70', light: '#ffb040' }); k.sign(k.atlas.hazard(), 23.97, 3.4, -23, 3.4, 0.3, W, 0.2); k.sign(k.atlas.box('FREIGHT', '#111', '#c8a020'), 23.97, 3.75, -23, 1.2, 0.3, W, 0.5);
  },
  museum(k) {
    k.amb = 'hall'; const g = k.g;
    g.custom.paint = k.paintMat;
    const hang = (i, x, y, z, ry, h = 1.5) => {
      const uv = PAINTINGS[i % PAINTINGS.length], w = h * (uv[2] - uv[0]) / (uv[3] - uv[1]);
      g.push(x, y, z, ry); g.plain(i % 3 ? '#2a2018' : '#8a6a38', 0.4, i % 3 ? 0 : 0.7).box(-w / 2 - 0.07, -h / 2 - 0.07, 0, w / 2 + 0.07, h / 2 + 0.07, 0.06, 'z');
      g.set('paint', '#ffffff', { e: 0.35, r: 0.6 }).panel(0, 0, 0.065, w, h, 0, uv); g.plain('#e8e4dc').box(w / 2 + 0.2, -0.5, 0, w / 2 + 0.36, -0.4, 0.01, 'z'); g.pop();
      k.lamp(x + Math.sin(ry) * 1.3, y + 1.6, z + Math.cos(ry) * 1.3, '#fff0dc', 2.2, 4.5, { noReal: true });
      if (i % 3 === 0) k.cone(x + Math.sin(ry) * 0.9, 5.2, z + Math.cos(ry) * 0.9, '#fff0dc', 1.1, 4.2, 0.018, 0.08);
    };
    const [sx, sz, sr] = k.L.meta.scream, [ex, ez, er] = k.L.meta.sea;
    hang(0, sx, 1.9, sz, sr, 1.7); hang(1, ex, 1.9, ez, er, 1.5); k.reserve(sx, sz, 2); k.reserve(ex, ez, 2.2);
    let i = 2;
    for (const f of [...k.faces, ...k.gwalls]) {
      if (f.room?.style === 'giftshop' || f.len < 2.5) continue;
      const n = Math.floor(f.len / 3.6) || 1, tx = Math.cos(f.ry), tz = -Math.sin(f.ry);
      for (let j = 0; j < n; j++) { const u = -f.len / 2 + (j + 0.5) * f.len / n, x = f.x + tx * u, z = f.z + tz * u; if (k.used.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + 0.8)) continue; if (f.room?.name === 'entry' && f.ry === N) continue; hang(2 + (i++ % 14), x, 1.9, z, f.ry, 1.2 + (i % 3) * 0.2); }
    }
    for (const rm of k.L.rooms) { const cx = (rm.x0 + rm.x1) / 2, cz = (rm.z0 + rm.z1) / 2, w = (rm.x1 - rm.x0) * 0.5, d = (rm.z1 - rm.z0) * 0.5; g.glow('#fff4e4', 1.6).box(cx - w / 2, rm.h - 0.03, cz - d / 2, cx + w / 2, rm.h - 0.01, cz + d / 2, 'Y'); g.plain('#8a8478').box(cx - 0.05, rm.h - 0.06, cz - d / 2, cx + 0.05, rm.h, cz + d / 2, 'Y').box(cx - w / 2, rm.h - 0.06, cz - 0.05, cx + w / 2, rm.h, cz + 0.05, 'Y'); }
    k.sign(k.atlas.poster(6), -5.97, 2.2, 5, 1.6, 2.27, E, 0.2); k.door(0, 10, N, { w: 2.6, h: 3, double: true, c: '#6a6a6a' });
    k.sign(k.atlas.books(0), 13.97, 1.6, 5.5, 5, 2.6, W, 0.15); k.sign(k.atlas.books(1), 10, 1.6, 2.03, 3, 2.6, S, 0.15);
  },
  'museum:lift'(k) { k.amb = 'lift'; k.door(0, -1.8, S, { w: 1.8, h: 2.3, double: true, c: '#8a8478' }); k.g.chrome('#b08a48').rod([-1.7, 1, -1.5], [-1.7, 1, 1.5], 0.025).rod([1.7, 1, -1.5], [1.7, 1, 1.5], 0.025); k.sign(k.atlas.screen(['▲ 4'], '#ffa040', { w: 128, h: 64, key: 'bare' }), 0, 2.52, -1.72, 0.44, 0.22, S, 1.5); },
  hotel(k) {
    k.amb = 'room';
    k.window(-2.5, 1.8, -5, 2.6, 2, S, 'night', { curtain: '#6a2a24' }); k.window(1.5, 1.8, -5, 2.2, 2, S, 'night', { curtain: '#6a2a24' });
    k.window(-12.5, 1.8, 17, 2, 1.6, N, 'night'); k.window(12.5, 1.8, 0, 2, 1.6, S, 'night');
    k.decal(k.atlas.rug(3), 0, 0.01, -1, 3.6, 3); k.m('chand', 0, 2.5, -1, 0, 1.1);
    for (const z of [6.5, 11.5]) k.door(30, z, W, { w: 1.6, h: 2.4, double: true, mat: 'metal', c: '#b09050', frame: '#3e2c20', light: '#ffc060' });
    k.sign(k.atlas.label('ST. FRANCIS'), 26, 3, 4.03, 2.4, 0.6, S, 0.4);
    k.sign(k.atlas.box('EXIT', '#fff', '#a01818', { w: 128, h: 64 }), -21.97, 2.7, 8.75, 0.6, 0.3, E, 2); k.door(-22, 8.75, E, { c: '#5a5a5a' });
  },
};
function roofSet(k, o = {}) {
  k.amb = 'roof'; const g = k.g, [x0, z0, x1, z1] = k.L.bounds, drop = k.L.meta.drop || 50;
  g.set('facade', '#6a665e').box(x0 - 0.3, -drop, z0 - 0.3, x1 + 0.3, -0.4, z1 + 0.3, 'yY', { seg: 1e9 });
  for (const [a, b, c, d] of k.L.meta.pens || []) g.set(k.L.meta.dead ? 'dust' : 'grass', k.L.meta.dead ? '#5a5248' : '#56603c').box(a, 0, b, c, 0.04, d, 'y');
  for (const [a, b, c, d] of k.L.meta.sheds || []) { g.set('planks', '#a08870').box(a, 0, b, c, 2.4, b + 0.08, 'y').box(a, 0, b, a + 0.08, 2.4, d, 'y').box(c - 0.08, 0, b, c, 2.4, d, 'y'); g.set('corr', '#6a5048').box(a - 0.2, 2.4, b - 0.1, c + 0.2, 2.5, d + 0.3, ''); }
  for (const [x, z] of k.L.meta.pads || []) k.spill(k.atlas.pad(), x, 0.015, z, 7, 7, 0, 0.8);
  if (k.L.base !== 'rosen') {
    const pens = k.L.meta.pens || [], pads = k.L.meta.pads || [];
    k.litter = { n: 50, edge: 1, kinds: ['rubble', 'parts', 'wad', 'tin', 'drum', 'cable', 'bucket', 'crate'], skip: (x, z) => pens.some(([a, b, c, d]) => x > a - 0.5 && x < c + 0.5 && z > b - 0.5 && z < d + 0.5) || pads.some(([a, b]) => Math.hypot(x - a, z - b) < 4.5) };
    if (k.d) { // pipework and vent stacks along the parapet
      k.pipes([x0 + 0.3, 0.25, z0 + 2], [x0 + 0.3, 0.25, z1 - 2], 2, '#5a5650', 0.06);
      for (let z = z0 + 3; z < z1 - 2; z += 7) { g.plain('#5e5a56', 0.6, 0.6).cyl(x1 - 0.4, 0, z, 0.12, 1.6, 10).cyl(x1 - 0.4, 1.6, z, 0.22, 0.14, 10, 0.02); }
    }
    if (!k.L.meta.dead) for (const [a, b, c, d] of pens) k.tufts(a + 0.3, b + 0.3, c - 0.3, d - 0.3, 60, 0.35, '#8a9a68');
  }
  if (k.night) for (const [x, z] of [[x0 + 1, z0 + 1], [x1 - 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1], [0, z0 + 0.5]]) { g.plain('#222', 0.5, 0.7).rod([x, 0, z], [x, 3.5, z], 0.05); g.glow('#ffd8a8', 6).cbox(x, 3.5, z, 0.4, 0.15, 0.4); k.lamp(x * 0.85, 3.6, z * 0.85, '#ffd0a0', 6, 16); k.cone(x, 3.5, z, '#ffd0a0', 2.2, 3.5, 0.03, 0.2); }
  if (k.night) k.lamp(0, 6, 0, '#8090c0', 3, 20, { f: 0.05, noAir: 1 });
  city(k, 0, 0, -drop, { r0: 55, drop, ...o });
  k.weather('ash', 500, '#a8a098', 30);
}

// How far each place has gone to seed.
const AGES = { home: 0.4, conapt: 0.85, 'conapt:hunt': 1, tenderloin: 1, hall: 0.45, rosen: 0.1, 'rosen:inside': 0.08, 'rosen:proving': 0.3, vet: 0.4, opera: 0.4, 'opera:room': 0.35, mission: 0.45, museum: 0.12, 'museum:lift': 0.3, hotel: 0.3, yard: 1, row: 0.8, 'row:side': 1, roof: 0.7, waste: 0.8, hill: 0.6 };

export async function buildSet(L, mood, q) {
  await loadModels();
  const k = new Kit(L, mood, q);
  const outdoor = !!L.terrain || L.rooms.every(r => r.open);
  k.outdoor = outdoor; k.night = mood === 'night' || mood === 'nightfield' || mood === 'blackout';
  if (outdoor) {
    const O = OUT[mood] || OUT.day; k.look = { shadowR: 22, bg: O.sky.hor, ...O.look }; k.sky(O.kind || 'dust', O.sky); k.view = 'day';
    if (k.night && !L.terrain) { k.look.refl = 0; k.look.reflK = 0.3; k.look.realK = 0.6; }
  } else {
    const I = IN[mood] || IN.night; k.look = { ...I.look }; k.view = I.view; k.lampK = I.lamp; k.torch = !!I.torch;
    if (L.base === 'conapt' && !L.variant) { const O = OUT[mood === 'blackout' ? 'night' : mood] || OUT.day; k.sky('dust', O.sky); k.look.fog = [O.look.fog[0], 0.004]; if (k.night) k.look.fog = ['#1a1818', 0.006]; else k.look.fog = [O.look.fog[0], 0.003]; if (!k.night) k.look.envI = 0.5; }
  }
  if (L.base === 'museum' && !L.variant) { k.paintMat = signMat(await loadTex('models/paintings.webp')); k.own.push(k.paintMat); }
  k.age = k.look.age = AGES[L.id] ?? AGES[L.base] ?? 0.6;
  k.rooms(STYLES);
  for (const s of L.solids) if (s.kind !== 'prop' && s.kind !== 'door') drawSolid(k, s);
  for (const p of L.props) drawProp(k, p);
  (DRESS[L.id] || DRESS[L.base])?.(k);
  decorate(k);
  clutter(k);
  if (!outdoor && k.d && k.age > 0.4) k.weather('motes', Math.round(160 * k.age), '#8a7c68', 10);
  await k.finish();
  if (k.toad) k.toad.userData.mat.userData.u.uLoc.value.copy(k.toad.parent.userData.mat.userData.u.uLoc.value);
  return k;
}
export { OUT };
