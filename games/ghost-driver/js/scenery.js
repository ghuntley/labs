// Chapter palettes and procedural roadside props.
import { Kit, THREE, rgb, mix3, mul3 } from './kit.js';
import { rng } from './rules.js';

const c = (h, k = 1) => mul3(rgb(h), k);
// Each palette keeps to ink, moonlight and one hot accent.
export const LOOKS = [
  { // Malibu: steel-blue night
    zenith: c(0x01030a), horizon: c(0x1a3a66), fog: c(0x10243f), fogGlow: c(0x3a5f98, 0.5), moon: c(0x8fb4f0, 1.25), sky: c(0x24406c, 0.6), ground: c(0x05080f, 1),
    moonDir: [-0.5, 0.24, -0.83], moonSize: 0.06, moonDisc: c(0xdfeaff, 2.2), fogD: 0.0024, mist: 0.1, cloud: 0.42, stars: 0.8,
    land: c(0x3b4658), rock: c(0x4a5468), sand: c(0x6a7690), sea: c(0x040e1e), lamp: c(0xbfd8ff, 1), lamps: 1, grade: [0.0, 0.002, 0.008], high: [0.96, 1.0, 1.06], city: 1,
  },
  { // Point Mugu: cold teal
    zenith: c(0x01060a), horizon: c(0x17505e), fog: c(0x0d303c), fogGlow: c(0x4a98a8, 0.5), moon: c(0x9cdcf0, 1.3), sky: c(0x245868, 0.6), ground: c(0x040c10, 1),
    moonDir: [-0.62, 0.2, -0.76], moonSize: 0.075, moonDisc: c(0xe0fbff, 2.2), fogD: 0.0026, mist: 0.2, cloud: 0.35, stars: 1,
    land: c(0x3a4c50), rock: c(0x55666c), sand: c(0x70888c), sea: c(0x031820), lamp: c(0xc0f0ff, 1), lamps: 0, grade: [0.0, 0.005, 0.008], high: [0.95, 1.03, 1.05], city: 0,
  },
  { // Big Sur: indigo
    zenith: c(0x03020e), horizon: c(0x34307a), fog: c(0x1c1c4c), fogGlow: c(0x6a60c0, 0.5), moon: c(0xa8a8ff, 1.3), sky: c(0x3a3a88, 0.6), ground: c(0x06061a, 1),
    moonDir: [-0.42, 0.27, -0.87], moonSize: 0.07, moonDisc: c(0xeae6ff, 2.2), fogD: 0.0019, mist: 0.45, cloud: 0.3, stars: 1.4,
    land: c(0x3c3e60), rock: c(0x58587c), sand: c(0x6a6a90), sea: c(0x070a24), lamp: c(0xc8c0ff, 1), lamps: 0, grade: [0.003, 0.001, 0.012], high: [1.0, 0.98, 1.08], city: 0,
  },
  { // Cypress fog: drowned grey-blue
    zenith: c(0x070b12), horizon: c(0x3c4c60), fog: c(0x2c3a4c), fogGlow: c(0x7088a8, 0.45), moon: c(0xa8b8d0, 0.9), sky: c(0x50647e, 0.75), ground: c(0x0c1018, 1),
    moonDir: [-0.3, 0.3, -0.9], moonSize: 0.09, moonDisc: c(0xd0dce8, 1.2), fogD: 0.0085, mist: 0.5, cloud: 0.7, stars: 0,
    land: c(0x3a444c), rock: c(0x4c565e), sand: c(0x68727a), sea: c(0x101a26), lamp: c(0xd8e8ff, 1), lamps: 0.5, grade: [0.002, 0.005, 0.01], high: [0.97, 1.0, 1.04], city: 0,
  },
  { // The last fence: blood moon over a black coast
    zenith: c(0x010208), horizon: c(0x1c1838), fog: c(0x0e0e22), fogGlow: c(0xa01828, 0.22), moon: c(0x9aa8e8, 1.15), sky: c(0x2c3a68, 0.7), ground: c(0x06060e, 1),
    moonDir: [-0.22, 0.2, -0.95], moonSize: 0.12, moonDisc: c(0xff2a1c, 1.8), fogD: 0.0026, mist: 0.2, cloud: 0.3, stars: 0.6,
    land: c(0x403c50), rock: c(0x56506a), sand: c(0x7a6878), sea: c(0x0a0a1c), lamp: c(0xe0e0ff, 1), lamps: 1, grade: [0.001, 0.0, 0.008], high: [1.02, 0.98, 1.02], city: 0.6,
  },
];
// The other side of the rift.
export const OTHER = {
  zenith: c(0x000000), horizon: c(0x7a0a16), fog: c(0x2a040a), fogGlow: c(0xff2030, 0.7), moon: c(0xff5040, 1.0), sky: c(0x401020, 0.6), ground: c(0x000000),
  moonDir: [0, 0.2, -1], moonSize: 0.16, moonDisc: c(0xffe0e0, 3), fogD: 0.004, mist: 0, cloud: 0.5, stars: 1.5,
  land: c(0x201018), rock: c(0x301820), sand: c(0x301820), sea: c(0x180006), lamp: c(0xff4040), lamps: 0, grade: [0.006, 0, 0.003], high: [1.08, 0.96, 0.96], city: 0,
};

export function mixLook(a, b, t, out = {}) {
  for (const k in a) {
    const x = a[k], y = b[k];
    if (Array.isArray(x)) { const o = out[k] || (out[k] = [0, 0, 0]); for (let i = 0; i < 3; i++) o[i] = x[i] + (y[i] - x[i]) * t; }
    else out[k] = x + (y - x) * t;
  }
  return out;
}

// Terrain shape per chapter: [beach width, cliff steepness, hill height, hill run]
export const SHAPES = [
  { shore: 46, drop: 0.25, hill: 70, run: 260, flat: 16, rough: 0.5 },
  { shore: 22, drop: 0.8, hill: 90, run: 150, flat: 5, rough: 1.0 },
  { shore: 60, drop: 0.75, hill: 170, run: 230, flat: 3, rough: 1.2 },
  { shore: 34, drop: 0.6, hill: 60, run: 220, flat: 8, rough: 0.6 },
  { shore: 30, drop: 0.5, hill: 80, run: 240, flat: 12, rough: 0.6 },
];

// ------------------------------------------------------------ props
const leaf = [0.05, 0.085, 0.09], bark = [0.09, 0.085, 0.09];

export function palmGeo(seed = 1, lod = 1) {
  const k = new Kit(), r = rng(seed), H = 11 + r() * 5, bend = 1 + r() * 1.5;
  const at = t => [bend * t * t, H * t, 0];
  k.mat(bark, 0.1);
  const N = lod ? 7 : 3;
  for (let i = 0; i < N; i++) k.rod(at(i / N), at((i + 1) / N), 0.32 - 0.14 * i / N, 0.32 - 0.14 * (i + 1) / N, lod ? 6 : 4);
  const top = at(1);
  k.mat(mul3(bark, 0.8)); k.blob(top[0], top[1] - 0.3, 0, 0.5, 0.7, 0.5, 6, 4);
  const F = lod ? 11 : 7;
  for (let i = 0; i < F; i++) {
    const a = i / F * Math.PI * 2 + r() * 0.4, up = i % 2 ? 0.9 : 0.35, len = 3.6 + r() * 1.4;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
    k.mat(mul3(leaf, 0.8 + r() * 0.5), 0.25);
    const S = lod ? 5 : 3; let prev = null;
    for (let j = 0; j <= S; j++) {
      const t = j / S, d = len * t, y = top[1] + up * 2.2 * t - 3.2 * t * t * (1.1 - up * 0.4);
      const w = 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.08)) + 0.03;
      const cx = top[0] + dx * d, cz = dz * d;
      const cur = [[cx + px * w, y - 0.35 * w, cz + pz * w], [cx, y, cz], [cx - px * w, y - 0.35 * w, cz - pz * w]];
      if (prev) {
        // serrated edge
        const m = lod && j < S ? 1.25 : 1;
        const e0 = [cur[0][0] + px * w * (m - 1) + dx * 0.3, cur[0][1] - 0.1, cur[0][2] + pz * w * (m - 1) + dz * 0.3];
        const e1 = [cur[2][0] - px * w * (m - 1) + dx * 0.3, cur[2][1] - 0.1, cur[2][2] - pz * w * (m - 1) + dz * 0.3];
        k.quad(prev[1], cur[1], e0, prev[0]); k.quad(prev[1], prev[2], e1, cur[1]);
      }
      prev = cur;
    }
  }
  return k.geometry();
}

// A clump of foliage: several soft lumps with darker undersides.
function clump(k, r, x, y, z, rx, ry, rz, n, col, lod) {
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = i ? 0.55 + r() * 0.3 : 0, q = i ? 0.5 + r() * 0.25 : 0.8;
    k.mat(mul3(col, 0.75 + r() * 0.5), 0.05);
    k.blob(x + Math.cos(a) * rx * d, y + (r() - 0.3) * ry * 0.6, z + Math.sin(a) * rz * d, rx * q, ry * q * 1.1, rz * q, lod ? 7 : 5, lod ? 5 : 3, 0.35, r, false);
  }
}
export function cypressGeo(seed = 2, lod = 1) {
  const k = new Kit(), r = rng(seed);
  const lean = 1.5 + r() * 1.5;
  k.mat(bark, 0.05);
  const j1 = [lean * 0.3, 3, 0.2], j2 = [lean, 5.5, -0.2];
  k.rod([0, -1, 0], j1, 0.55, 0.38, 6); k.rod(j1, j2, 0.38, 0.26, 5);
  const pads = lod ? 5 : 3;
  for (let i = 0; i < pads; i++) {
    const a = i / pads * 6.28 + r(), d = i ? 2.2 + r() * 1.8 : 0, x = lean + 0.8 + Math.cos(a) * d * 1.2, y = 6.2 + r() * 2.6 + (i ? 0 : 1.5), z = Math.sin(a) * d;
    k.mat(bark); k.rod(i % 2 ? j1 : j2, [x, y, z], 0.22, 0.1, 4);
    clump(k, r, x, y + 0.3, z, 3.0, 1.25, 2.5, lod ? 4 : 2, leaf, lod);
  }
  return k.geometry();
}

export function pineGeo(seed = 3, lod = 1) {
  const k = new Kit(), r = rng(seed), H = 16 + r() * 8;
  k.mat([0.1, 0.06, 0.05]); k.cyl(0, -1.5, 0, 0.55, 0.15, H * 0.85, 5, false);
  const N = lod ? 8 : 4, seg = lod ? 9 : 6;
  for (let i = 0; i < N; i++) {
    const t = i / N, y = H * (0.22 + 0.66 * t), rad = 3.3 * (1 - t * 0.82) * (0.85 + r() * 0.3), h = H * (lod ? 0.2 : 0.32);
    k.mat(mul3(leaf, 0.6 + t * 0.5 + r() * 0.2), 0.05);
    const tip = [0, y + h, 0], ring = [];
    for (let j = 0; j < seg; j++) { const a = (j + r() * 0.3) / seg * 6.283 + i, q = rad * (j % 2 ? 0.7 : 1.05); ring.push([Math.cos(a) * q, y - (j % 2 ? 0 : 0.6) + r() * 0.3, Math.sin(a) * q]); }
    for (let j = 0; j < seg; j++) { const A = ring[j], B = ring[(j + 1) % seg]; k.tri(A, tip, B); k.tri(A, B, [0, y + h * 0.25, 0]); }
  }
  return k.geometry();
}

export function bushGeo(seed = 4) {
  const k = new Kit(), r = rng(seed);
  for (let i = 0; i < 6; i++) { const q = 0.6 + r() * 0.5; k.mat(mul3([0.05, 0.07, 0.07], 0.6 + r() * 0.7)); k.blob((r() - 0.5) * 2.4, 0.2 + r() * 0.4, (r() - 0.5) * 2.4, q * 1.1, q * 0.8, q * 1.1, 6, 4, 0.5, r, false); }
  return k.geometry();
}

export function rockGeo(seed = 5, tall = 1, seg = 8) {
  const k = new Kit(), r = rng(seed);
  k.mat([0.06, 0.062, 0.07], 0.05);
  const rings = 9, rows = [], ph = r() * 9;
  const rad = Array.from({ length: seg }, () => 0.75 + r() * 0.5);
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, row = [];
    for (let i = 0; i < seg; i++) {
      const a = -i / seg * Math.PI * 2, q = rad[i] * (tall > 1.4 ? (1.15 - t * 0.75 - (j % 3 === 0 ? 0.08 : 0)) : Math.sqrt(Math.max(0, 1 - t * t * 0.95))) * (0.85 + r() * 0.3) * (j === rings ? 0.25 : 1);
      row.push([Math.cos(a) * q + Math.sin(ph + t * 2) * 0.1, t * tall * (tall > 1.4 ? 1 : 0.7) - 0.1 + (j === rings ? (r() - 0.5) * 0.2 * tall : 0), Math.sin(a) * q]);
    }
    rows.push(row);
  }
  k.grid(rows, { closed: true, flat: true, colorAt: (j, i) => mul3([0.035, 0.037, 0.042], 0.5 + ((i * 7 + j * 3) % 5) * 0.2 + j * 0.06) });
  const top = rows[rings]; for (let i = 1; i < seg - 1; i++) k.tri(top[0], top[i], top[i + 1]);
  return k.geometry();
}

export function lampGeo() {
  const k = new Kit();
  k.mat([0.12, 0.13, 0.15], 0.5);
  k.cyl(0, 0, 0, 0.14, 0.09, 8.5, 6, false);
  k.rod([0, 8.4, 0], [-1.2, 9.1, 0], 0.08, 0.07, 4); k.rod([-1.2, 9.1, 0], [-3, 9.2, 0], 0.07, 0.06, 4);
  k.box(-3.2, 9.2, 0, 1.1, 0.18, 0.45);
  k.mat([0.8, 0.9, 1], 0, 9); k.box(-3.2, 9.08, 0, 0.9, 0.06, 0.32);
  return k.geometry();
}
export function poleGeo() {
  const k = new Kit();
  k.mat([0.08, 0.07, 0.07]); k.cyl(0, -1, 0, 0.18, 0.13, 11, 5, false);
  k.box(0, 9.2, 0, 2.6, 0.14, 0.14); k.box(0, 8.3, 0, 1.8, 0.12, 0.12);
  return k.geometry();
}
export function postGeo() { // delineator
  const k = new Kit();
  k.mat([0.5, 0.52, 0.55], 0.2); k.box(0, 0.55, 0, 0.1, 1.1, 0.1);
  k.mat([1, 0.75, 0.4], 0, 3); k.box(0, 0.95, 0.055, 0.08, 0.16, 0.02);
  return k.geometry();
}
export function chevronGeo() {
  const k = new Kit();
  k.mat([0.2, 0.2, 0.22], 0.4); k.box(0, 0.8, 0, 0.08, 1.6, 0.08);
  k.mat([0.9, 0.6, 0.05], 0.1, 0.45); k.box(0, 1.9, 0, 0.8, 1.0, 0.05);
  k.mat([0.01, 0.01, 0.01]);
  k.push(0.02, 2.05, 0.035, 0, 0, 0.75); k.box(0, 0, 0, 0.5, 0.14, 0.02); k.pop();
  k.push(0.02, 1.75, 0.035, 0, 0, -0.75); k.box(0, 0, 0, 0.5, 0.14, 0.02); k.pop();
  return k.geometry();
}

export function houseGeo(seed = 6, stilt = true) {
  const k = new Kit(), r = rng(seed);
  const w = 9 + r() * 5, d = 8 + r() * 4, h = 3.2;
  const wall = mul3([0.16, 0.17, 0.2], 0.6 + r() * 0.6);
  const y0 = stilt ? 3 : 0;
  if (stilt) { k.mat([0.06, 0.06, 0.07]); for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) k.box(x * w * 0.45, -4, z * d * 0.45, 0.35, 14, 0.35); }
  else { k.mat([0.1, 0.1, 0.12]); k.box(0, -3, 0, w, 6, d); }
  k.mat(mul3(wall, 0.5)); k.box(0, y0, 0, w + 3, 0.3, d + 1);
  const floors = r() < 0.6 ? 2 : 1;
  for (let f = 0; f < floors; f++) {
    const fw = w * (f ? 0.7 : 1), ox = f ? (r() - 0.5) * 3 : 0, y = y0 + f * h;
    k.mat(wall, 0.1); k.box(ox, y + h / 2, 0, fw, h, d);
    k.mat([0.05, 0.055, 0.065], 0.3); k.box(ox, y + h + 0.12, 0, fw + 1.6, 0.25, d + 1.6);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const on = r();
      if (on < 0.35) k.mat(r() < 0.6 ? [1, 0.62, 0.32] : [0.5, 0.7, 1], 0, 0.5 + r() * 0.7); else k.mat([0.01, 0.015, 0.025], 1);
      const z = -d / 2 + (i + 0.5) * d / n;
      k.box(ox - fw / 2 - 0.02, y + 1.6, z, 0.05, 1.7, d / n - 0.9);
      k.box(ox + fw / 2 + 0.02, y + 1.6, z, 0.05, 1.7, d / n - 0.9);
    }
    if (r() < 0.5) k.mat([1, 0.62, 0.32], 0, 0.7); else k.mat([0.01, 0.015, 0.025], 1);
    k.box(ox - fw * 0.2, y + 1.6, d / 2 + 0.02, fw * 0.25, 1.5, 0.05); k.box(ox + fw * 0.2, y + 1.6, d / 2 + 0.02, fw * 0.25, 1.5, 0.05);
  }
  return k.geometry();
}

export function towerGeo() { // lifeguard tower
  const k = new Kit();
  k.mat([0.2, 0.2, 0.22]); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * 1.2, 1, z * 1.2, 0.2, 2.4, 0.2);
  k.mat([0.25, 0.4, 0.55], 0.2); k.box(0, 3.2, 0, 3, 2.2, 3);
  k.mat([0.02, 0.03, 0.05], 1); k.box(0, 3.5, 0, 3.05, 0.8, 2.4);
  k.mat([0.5, 0.5, 0.55]); k.box(0, 4.45, 0, 3.8, 0.25, 3.8);
  k.push(3, 1.1, 0, 0, 0, -0.5); k.box(0, 0, 0, 4.5, 0.15, 1.2); k.pop();
  return k.geometry();
}

// Neon sign textures drawn once on a canvas.
export function signAtlas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
  const g = cv.getContext('2d');
  const signs = [
    ['MOTEL', '#ff2a3a', 'VACANCY'], ['DINER', '#5ad8ff', 'OPEN ALL NIGHT'], ['SURF', '#ff4a6a', 'SHOP'], ['LIQUOR', '#6a9cff', '24 HRS'],
    ['PIER 86', '#ff3040', 'ARCADE'], ['GAS', '#e8f0ff', 'LAST CHANCE'], ['HOTEL', '#ff2a50', 'NO ROOMS'], ['EAT', '#58c8ff', 'PIE · COFFEE'],
  ];
  signs.forEach(([a, col, b], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 256;
    g.fillStyle = '#05070c'; g.fillRect(x, y, 512, 256);
    g.strokeStyle = col; g.lineWidth = 6; g.shadowColor = col; g.shadowBlur = 18;
    g.strokeRect(x + 18, y + 18, 476, 220);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `italic 900 ${a.length > 5 ? 96 : 120}px Impact, "Arial Narrow", sans-serif`;
    g.shadowBlur = 30; g.lineWidth = 8; g.strokeText(a, x + 256, y + 108); g.shadowBlur = 8; g.fillText(a, x + 256, y + 108);
    g.font = '700 40px "Courier New", monospace'; g.fillStyle = col; g.shadowBlur = 10; g.fillText(b, x + 256, y + 200);
    g.shadowBlur = 0;
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function roadSignAtlas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
  const g = cv.getContext('2d');
  const rows = [['Malibu', 'Pacific Coast Hwy'], ['Point Mugu', 'Oxnard  ·  Ventura'], ['Big Sur', 'Scenic Highway'], ['Monterey', '17 Mile Drive'], ['ROAD CLOSED', 'ALL TRAFFIC EXIT'], ['Santa Cruz', 'Next exit 2 mi'], ['Half Moon Bay', 'Coastal access'], ['DEAD END', 'NO OUTLET']];
  rows.forEach(([a, b], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 256, warn = i === 4 || i === 7;
    g.fillStyle = warn ? '#c8c8c8' : '#0d4a3a'; g.fillRect(x, y, 512, 256);
    g.strokeStyle = warn ? '#111' : '#e8eef0'; g.lineWidth = 7; g.strokeRect(x + 12, y + 12, 488, 232);
    g.fillStyle = warn ? '#111' : '#f0f4f4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!warn) { // route shield
      g.beginPath(); g.moveTo(x + 50, y + 60); g.quadraticCurveTo(x + 95, y + 75, x + 140, y + 60); g.quadraticCurveTo(x + 150, y + 160, x + 95, y + 195); g.quadraticCurveTo(x + 40, y + 160, x + 50, y + 60); g.fill();
      g.fillStyle = '#0d4a3a'; g.font = '900 84px Arial, sans-serif'; g.fillText('1', x + 95, y + 125); g.fillStyle = '#f0f4f4';
    }
    const cx = warn ? x + 256 : x + 320;
    g.font = `700 ${a.length > 10 ? 46 : 58}px Arial, sans-serif`; g.fillText(a, cx, y + 105);
    g.font = '500 32px Arial, sans-serif'; g.fillText(b, cx, y + 170);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------ landmarks
export function pierGeo() {
  // extends toward -x from origin; deck at y=0
  const k = new Kit(), r = rng(11), L = 260;
  k.mat([0.12, 0.11, 0.12], 0.1); k.box(-L / 2, 0, 0, L, 1, 22);
  k.box(-L + 30, 0, 0, 70, 1, 60);
  k.mat([0.05, 0.05, 0.06]);
  for (let x = -5; x > -L; x -= 10) for (const z of [-10, 0, 10]) k.box(x, -10, z, 0.8, 20, 0.8);
  for (let x = -L + 60; x > -L; x -= 12) for (const z of [-28, 28]) k.box(x, -10, z, 0.8, 20, 0.8);
  // string lights
  for (let x = -4; x > -L; x -= 6) for (const z of [-11, 11]) {
    k.mat(x % 12 ? [1, 0.8, 0.55] : [1, 0.25, 0.3], 0, 6); k.box(x, 4 + Math.sin(x * 0.5) * 0.4, z, 0.5, 0.5, 0.5);
    if (x % 24 === -4 || (x + 4) % 24 === 0) { k.mat([0.1, 0.1, 0.1]); k.box(x, 2, z, 0.2, 4, 0.2); }
  }
  // entrance arch
  k.mat([0.5, 0.52, 0.58], 0.2); for (const z of [-9, 9]) k.box(-6, 6, z, 1.5, 12, 1.5);
  k.box(-6, 12.5, 0, 1.5, 2.5, 21);
  k.mat([0.3, 0.7, 1], 0, 5); k.box(-5.2, 12.5, 0, 0.2, 1.2, 17);
  // stalls
  for (let i = 0; i < 9; i++) {
    const x = -30 - i * 18, z = i % 2 ? 7 : -7;
    k.mat([0.25, 0.27, 0.32]); k.box(x, 2.5, z, 8, 4, 6);
    k.mat(i % 3 ? [1, 0.7, 0.4] : [0.4, 0.8, 1], 0, 2.5); k.box(x, 2.6, z - Math.sign(z) * 3.05, 6, 1.6, 0.1);
    k.mat(i % 2 ? [0.6, 0.05, 0.08] : [0.1, 0.25, 0.6], 0.2); k.box(x, 5, z, 9, 1.2, 7, { tx: 0.6, tz: 0.5 });
  }
  // coaster
  k.mat([0.5, 0.5, 0.6], 0.3);
  let prev = null;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, a = t * Math.PI * 2, p = [-L + 30 + Math.cos(a) * 28, 6 + 10 * (0.5 + 0.5 * Math.sin(a * 3)) + 4 * Math.sin(a), 14 + Math.sin(a) * 10];
    if (prev) { k.mat([0.5, 0.5, 0.6], 0.3); k.rod(prev, p, 0.35, 0.35, 4); if (i % 3 === 0) k.rod([p[0], 0, p[2]], p, 0.2, 0.2, 3); k.mat([1, 0.2, 0.3], 0, 6); k.box(p[0], p[1] + 0.5, p[2], 0.5, 0.5, 0.5); }
    prev = p;
  }
  // ferris supports
  k.mat([0.4, 0.42, 0.5], 0.4);
  for (const z of [-16, -10]) for (const dx of [-10, 10]) k.rod([-L + 28 + dx, 0, z], [-L + 28, 30, z], 0.5, 0.4, 5);
  void r;
  return k.geometry();
}
export const WHEEL_AT = [-232, 30, -13];
export function ferrisGeo() {
  const k = new Kit(), R = 24, N = 32;
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2;
    for (const z of [-2, 2]) {
      k.mat([0.5, 0.52, 0.6], 0.4); k.rod([Math.cos(a) * R, Math.sin(a) * R, z], [Math.cos(b) * R, Math.sin(b) * R, z], 0.3, 0.3, 4);
      if (i % 2 === 0) k.rod([0, 0, z], [Math.cos(a) * R, Math.sin(a) * R, z], 0.15, 0.15, 3);
    }
    k.mat(i % 2 ? [1, 0.15, 0.25] : [0.35, 0.7, 1], 0, 7);
    k.box(Math.cos(a) * R, Math.sin(a) * R, 2.3, 0.9, 0.9, 0.9);
    if (i % 2 === 0) for (let j = 1; j < 5; j++) k.box(Math.cos(a) * R * j / 5, Math.sin(a) * R * j / 5, 2.3, 0.6, 0.6, 0.6);
    if (i % 2 === 0) { k.mat([0.7, 0.7, 0.75], 0.3, 0.3); k.box(Math.cos(a) * R, Math.sin(a) * R - 1.5, 0, 2.4, 2.4, 2.6); }
  }
  k.mat([1, 1, 1], 0, 6); k.blob(0, 0, 0, 2, 2, 3, 8, 6);
  return k.geometry();
}

export function lighthouseGeo() {
  const k = new Kit();
  k.mat([0.15, 0.16, 0.18]); k.blob(0, -4, 0, 26, 14, 22, 9, 5, 0.4, rng(3), true);
  for (let i = 0; i < 5; i++) { k.mat(i % 2 ? [0.5, 0.04, 0.05] : [0.7, 0.72, 0.75], 0.2); k.cyl(0, 6 + i * 6, 0, 5 - i * 0.45, 5 - (i + 1) * 0.45, 6, 14, false); }
  k.mat([0.05, 0.05, 0.06], 0.4); k.cyl(0, 36, 0, 4.2, 4.2, 0.8, 14);
  k.mat([1, 0.95, 0.85], 0, 14); k.cyl(0, 36.8, 0, 2.3, 2.3, 4, 10, false);
  k.mat([0.4, 0.03, 0.04], 0.4); k.cyl(0, 40.8, 0, 3, 0.2, 3.5, 12);
  k.mat([0.6, 0.6, 0.65]); k.box(9, 10, 4, 10, 6, 8); k.mat([0.3, 0.05, 0.05]); k.box(9, 14, 4, 11, 2.5, 9, { tz: 0.1 });
  k.mat([1, 0.75, 0.45], 0, 3); k.box(14.05, 10, 4, 0.1, 2, 3);
  return k.geometry();
}
