// Hand props. Models are built in a natural frame (origin at the grip, +Y up, +Z forward);
// `hold` says how each sits in a hand when attached through figure.attach().
import * as THREE from '../vendor/three.module.min.js';
import { Model, surface } from './geom.js';
import { castMaterial, makeFx } from './shaders.js';
import { glassesGeometry } from './glasses.js';
import { marksLayer } from './textures.js';
import { finishLevel } from './surface.js';
import { TUNING as T } from './tuning.js';

const PI = Math.PI, H = PI / 2;
const M = {
  black: ['#141416', 0.45], rubber: ['#101010', 0.8], plastic: ['#1c1e22', 0.35, 0, 0, 0.4], grey: ['#3a3e44', 0.4, 0, 0, 0.3],
  steel: ['#b8bcc0', 0.28, 1], chrome: ['#d8dadc', 0.12, 1], dark: ['#2c2e30', 0.4, 1], brass: ['#b08a40', 0.3, 1], copper: ['#c88a58', 0.38, 0.9],
  paper: ['#e4e0d4', 0.9], white: ['#d8d8d4', 0.3, 0, 0, 0.6], wood: ['#5a3a22', 0.6], leather: ['#1a1512', 0.5, 0, 0, 0.2],
};
const Z = [H, 0, 0], X = [0, 0, H]; // lay a Y-axis cylinder along Z / X

// grip modes (right hand): 'fist' model +Y along the thumb side; 'point' model +Z along the fingers;
// 'palm' model lies in the palm, face (+X) outward, long axis +Y along the fingers; 'pinch' between thumb and index;
// 'hang' dangles under gravity; 'upright' stays level; 'smoke' between two fingers;
// 'show' is pinched between the tips of thumb and index; the figure poses those fingers itself.
const PROPS = {
  cellphone: ['palm', m => {
    // late-90s candybar phone with a sliding cover
    m.box(0.022, 0.14, 0.048, M.grey, [0, 0.02, 0], 0, 0.008);
    m.box(0.006, 0.07, 0.046, ['#2a2d33', 0.3, 0.3, 0, 0.5], [0.011, -0.012, 0], 0, 0.003);
    m.box(0.002, 0.03, 0.034, ['#0a0c0a', 0.2], [0.0112, 0.052, 0]);
    m.box(0.002, 0.024, 0.028, ['#7fae5a', 0.3, 0, 0.35], [0.0118, 0.052, 0]);
    for (let i = 0; i < 4; i++) m.box(0.002, 0.0018, 0.012, M.black, [0.0112, 0.076 + i * 0.003, 0]);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) m.box(0.002, 0.006, 0.009, ['#55585e', 0.5], [0.0145, 0.005 - r * 0.011, (c - 1) * 0.012]);
    m.box(0.002, 0.006, 0.012, ['#8a8c90', 0.4], [0.012, 0.03, 0]);
    m.cyl(0.004, 0.005, 0.012, M.rubber, [0, 0.094, 0.014], 0, 8);
  }],
  handset: ['fist', m => {
    const k = ['#121212', 0.25, 0, 0, 0.8];
    m.tube([[0.03, -0.085, 0], [0.005, -0.05, 0], [0, 0, 0], [0.005, 0.05, 0], [0.03, 0.085, 0]], 0.014, k, 16, 10);
    for (const s of [-1, 1]) {
      m.lathe([[0, -0.012], [0.026, -0.012], [0.03, -0.004], [0.028, 0.01], [0.016, 0.022], [0, 0.024]], k, [0.04, s * 0.09, 0], [0, 0, H + s * 0.25]);
      m.cyl(0.02, 0.02, 0.002, ['#050505', 0.7], [0.0525, s * 0.087, 0], [0, 0, H + s * 0.25]);
    }
    m.cyl(0.006, 0.005, 0.02, M.rubber, [0.03, -0.118, 0], 0, 8);
  }],
  pill_red: ['pinch', m => pill(m, '#c00c10')],
  pill_blue: ['pinch', m => pill(m, '#1038d0')],
  glasses: ['pinch', null],
  knife: ['point', m => {
    m.box(0.018, 0.028, 0.11, M.wood, [0, 0, 0], 0, 0.006);
    for (const z of [-0.03, 0, 0.03]) m.cyl(0.004, 0.004, 0.02, M.brass, [0, 0, z], X, 8);
    m.box(0.012, 0.04, 0.012, M.steel, [0, -0.004, 0.06], 0, 0.003);
    m.ext([[0, 0.012], [0.14, 0.01], [0.2, -0.004], [0.15, -0.024], [0.06, -0.03], [0, -0.026]], 0.0015, M.chrome, [0, 0, 0.064], [0, -H, 0], 0.0008);
  }],
  spoon: ['pinch', m => {
    m.push([0, 0, 0], [0, 0, 0]);
    m.add(surface(12, 2, (u, v) => { const w = 0.004 + 0.004 * (1 - u) ** 2; return [(v - 0.5) * 2 * w, Math.sin(u * PI) * 0.006 + (v - 0.5) ** 2 * 0.004, -0.04 + u * 0.11]; }), M.chrome);
    m.add(surface(12, 2, (u, v) => { const w = 0.004 + 0.004 * (1 - u) ** 2; return [(0.5 - v) * 2 * w, Math.sin(u * PI) * 0.006 - 0.0018, -0.04 + u * 0.11]; }), M.chrome);
    const bowl = (k, flip) => surface(16, 6, (u, v) => { const a = (flip ? 1 - u : u) * 2 * PI; return [Math.cos(a) * 0.019 * v, -0.009 * (1 - v * v) - k, 0.098 + Math.sin(a) * 0.03 * v]; });
    m.add(bowl(0, false), M.chrome); m.add(bowl(0.0015, true), M.chrome);
    m.pop();
  }],
  cookie: ['pinch', m => {
    m.push([0, 0, 0.03], [0, 0, H]);
    m.lathe([[0, -0.006], [0.03, -0.006], [0.036, -0.002], [0.035, 0.003], [0.026, 0.007], [0, 0.008]], ['#a8743c', 0.9]);
    for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.006 + (i / 11) * 0.024; m.ball(0.0045, ['#2e1a10', 0.5], [Math.cos(a) * r, 0.0075 - r * 0.08, Math.sin(a) * r], [1, 0.6, 1], 6); }
    m.pop();
  }],
  cigarette: ['smoke', m => {
    m.cyl(0.004, 0.004, 0.024, ['#c08a50', 0.8], [0, 0, 0], Z, 10);
    m.cyl(0.004, 0.004, 0.05, ['#e8e6e0', 0.9], [0, 0, 0.037], Z, 10);
    m.cyl(0.0038, 0.004, 0.006, ['#6a6a68', 1], [0, 0, 0.065], Z, 10);
    m.ball(0.0038, ['#ff5a18', 1, 0, 1.5], [0, 0, 0.068], [1, 1, 0.6], 8);
  }],
  glass_drink: ['upright', (m, g) => {
    g.lathe([[0, -0.045], [0.032, -0.045], [0.034, -0.04], [0.038, 0.05], [0.036, 0.05], [0.031, -0.03], [0, -0.03]], ['#c8d8d8', 0.05, 0, 0, 1], [0, 0, 0], 0, 24);
    m.lathe([[0, -0.03], [0.0305, -0.03], [0.0335, 0.015], [0, 0.015]], ['#8a4a12', 0.1, 0, 0.05, 1], [0, 0, 0], 0, 24);
    for (let i = 0; i < 3; i++) m.box(0.02, 0.02, 0.02, ['#c8b8a0', 0.1, 0, 0, 1], [Math.cos(i * 2.1) * 0.013, 0.014, Math.sin(i * 2.1) * 0.013], [i, i * 2, 0.5], 0.004);
  }],
  bottle: ['upright', m => {
    const gl = ['#16301c', 0.08, 0, 0, 1];
    m.lathe([[0, -0.1], [0.034, -0.1], [0.038, -0.094], [0.038, 0.07], [0.034, 0.095], [0.016, 0.13], [0.014, 0.19], [0.016, 0.195], [0.016, 0.205], [0.011, 0.205], [0.011, 0.19]], gl, [0, 0, 0], 0, 24);
    m.cyl(0.0385, 0.0385, 0.08, ['#d8ccb0', 0.8], [0, -0.01, 0], 0, 24, true);
    m.cyl(0.0388, 0.0388, 0.012, ['#6a1414', 0.7], [0, 0.0, 0], 0, 24, true);
    m.cyl(0.0165, 0.0155, 0.04, ['#5a1010', 0.35, 0.6], [0, 0.187, 0], 0, 16);
  }],
  mug: ['upright', m => {
    m.push([0.07, 0, 0]);
    m.lathe([[0, -0.048], [0.036, -0.048], [0.041, -0.042], [0.042, 0.048], [0.039, 0.05], [0.037, 0.046], [0.036, -0.04], [0, -0.04]], ['#c8c4b8', 0.25, 0, 0, 0.7], [0, 0, 0], 0, 24);
    m.cyl(0.0365, 0.0365, 0.002, ['#1c0e06', 0.1, 0, 0, 1], [0, 0.034, 0], 0, 20);
    m.cyl(0.0425, 0.0425, 0.006, ['#2a3a5a', 0.3], [0, 0.044, 0], 0, 24, true);
    m.torus(0.026, 0.006, ['#c8c4b8', 0.25, 0, 0, 0.7], [-0.042, 0, 0], [0, 0, H], PI, 16);
    m.pop();
  }],
  flashlight: ['point', m => {
    const k = ['#1a1a1c', 0.4, 0.8];
    m.lathe([[0, -0.1], [0.017, -0.1], [0.018, -0.095], [0.016, -0.085], [0.016, 0.07], [0.026, 0.1], [0.027, 0.14], [0.024, 0.14], [0.022, 0.13]], k, [0, 0, 0], Z, 20);
    for (let i = 0; i < 8; i++) m.torus(0.0162, 0.0012, k, [0, 0, -0.07 + i * 0.012], 0, 2 * PI, 16);
    m.cyl(0.023, 0.023, 0.002, ['#fff4dc', 0.2, 0, 2.5], [0, 0, 0.134], Z, 20);
    m.box(0.01, 0.006, 0.016, M.rubber, [0, 0.018, 0.05], 0, 0.002);
  }],
  baton: ['point', m => {
    m.lathe([[0, -0.1], [0.017, -0.1], [0.018, -0.09], [0.015, -0.08], [0.015, 0.45], [0.012, 0.47], [0, 0.475]], ['#111112', 0.4, 0, 0, 0.3], [0, 0, 0], Z, 16);
    m.cyl(0.0165, 0.0165, 0.13, M.rubber, [0, 0, -0.01], Z, 16);
    m.cyl(0.013, 0.014, 0.11, ['#111112', 0.4], [0, -0.065, 0.07], 0, 12); m.ball(0.017, ['#111112', 0.4], [0, -0.12, 0.07], 1, 12);
  }],
  cuffs: ['fist', m => {
    for (const s of [-1, 1]) {
      m.push([0, s * 0.07 - 0.02, 0.0], [0, H, 0]);
      m.torus(0.036, 0.004, M.steel, [0, 0, 0], 0, PI * 1.75, 28);
      m.box(0.03, 0.022, 0.012, M.steel, [0.012, -s * 0.036, 0], 0, 0.003);
      m.pop();
    }
    for (let i = 0; i < 3; i++) m.torus(0.007, 0.002, M.steel, [0, -0.032 + i * 0.012, 0], [0, i % 2 ? H : 0, 0], 2 * PI, 10);
  }],
  briefcase: ['hang', m => {
    const k = ['#1b1714', 0.45, 0, 0, 0.3];
    m.tube([[0, -0.035, -0.06], [0, -0.005, -0.05], [0, 0, 0], [0, -0.005, 0.05], [0, -0.035, 0.06]], 0.011, M.leather, 16, 8);
    m.box(0.1, 0.32, 0.44, k, [0, -0.2, 0], 0, 0.015);
    m.box(0.102, 0.004, 0.43, ['#0a0908', 0.6], [0, -0.2, 0]); m.box(0.004, 0.322, 0.43, ['#0a0908', 0.6], [0, -0.2, 0]);
    for (const s of [-1, 1]) { m.box(0.03, 0.012, 0.04, M.brass, [0, -0.038, s * 0.14], 0, 0.003); m.box(0.02, 0.012, 0.025, M.brass, [0, -0.038, s * 0.06], 0, 0.003); }
    for (const s of [-1, 1]) for (const y of [-0.05, -0.35]) m.box(0.104, 0.03, 0.03, ['#2a221c', 0.5], [0, y, s * 0.208], 0, 0.01);
  }],
  duffel: ['hang', m => {
    const k = ['#1e201c', 0.85];
    const body = surface(28, 16, (u, v) => {
      const a = u * 2 * PI, e = Math.sin(v * PI), r = 0.15 * Math.min(1, 0.55 + e * 2.2) * (1 + 0.03 * Math.sin(a * 5 + v * 9));
      const y = Math.sin(a) * r * (Math.sin(a) < 0 ? 0.85 : 1); return [Math.cos(a) * r, -0.27 + y, (v - 0.5) * 0.7];
    });
    m.add(body, k);
    for (const s of [-1, 1]) {
      m.cyl(0.083, 0.083, 0.004, k, [0, -0.27, s * 0.35], Z, 20);
      for (const x of [-1, 1]) { m.tube([[x * 0.14, -0.3, s * 0.12], [x * 0.12, -0.16, s * 0.11], [x * 0.03, -0.03, s * 0.06], [0, 0, s * 0.04]], 0.008, M.black, 12, 5); }
      m.torus(0.152, 0.008, M.black, [0, -0.27, s * 0.12], 0, 2 * PI, 28);
    }
    m.cyl(0.018, 0.018, 0.1, M.leather, [0, 0, 0], Z, 10);
    m.box(0.012, 0.006, 0.5, M.dark, [0, -0.119, 0]);
  }],
  envelope: ['pinch', m => {
    m.push([0, 0, 0.1], [0, H, 0]);
    m.box(0.24, 0.12, 0.012, ['#e8e6e0', 0.7], [0, 0, 0], 0, 0.004);
    m.box(0.06, 0.12, 0.013, ['#3a2a6a', 0.6], [-0.09, 0, 0]); m.box(0.05, 0.02, 0.0135, ['#d06a20', 0.6], [-0.09, 0.02, 0]);
    m.box(0.1, 0.06, 0.013, ['#f4f4f0', 0.8], [0.04, -0.01, 0]);
    for (let i = 0; i < 4; i++) m.box(0.07, 0.003, 0.0136, ['#333333', 0.8], [0.04, 0.008 - i * 0.011, 0]);
    m.pop();
  }],
  disk: ['pinch', m => {
    m.push([0, 0, 0.03], [0, H, 0]);
    m.box(0.07, 0.068, 0.005, ['#1a1a1c', 0.4, 0, 0, 0.3], [0, 0, 0], 0, 0.0015);
    m.box(0.026, 0.022, 0.0056, M.steel, [0.015, 0.022, 0]); m.box(0.04, 0.025, 0.0056, M.paper, [0, -0.015, 0]);
    m.pop();
  }],
  book: ['palm', m => {
    const c = ['#2c3a2c', 0.7];
    m.box(0.03, 0.21, 0.14, c, [0, 0.05, 0], 0, 0.003);
    m.box(0.024, 0.2, 0.134, ['#cfc6ae', 0.9], [0, 0.05, -0.005]);
    m.box(0.032, 0.21, 0.008, ['#22301f', 0.6], [0, 0.05, 0.068], 0, 0.003);
    m.box(0.002, 0.012, 0.08, ['#b8a878', 0.5, 0.5], [0.0155, 0.1, 0]); m.box(0.002, 0.006, 0.05, ['#b8a878', 0.5, 0.5], [0.0155, 0.08, 0]);
  }],
  remote: ['palm', m => {
    m.box(0.022, 0.18, 0.05, M.plastic, [0, 0.03, 0], 0, 0.008);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) m.box(0.004, 0.008, 0.009, ['#6a6c70', 0.6], [0.012, 0.07 - r * 0.016, (c - 1) * 0.014], 0, 0.0015);
    m.box(0.004, 0.008, 0.01, ['#a01818', 0.5], [0.012, 0.1, 0.012], 0, 0.002);
  }],
  battery: ['show', m => {
    m.cyl(0.017, 0.017, 0.044, ['#0e0e10', 0.5, 0, 0, 0.15], [0, -0.008, 0], 0, 20);
    m.cyl(0.0171, 0.0171, 0.017, M.copper, [0, 0.022, 0], 0, 20);
    m.cyl(0.005, 0.005, 0.003, M.steel, [0, 0.032, 0], 0, 12); m.cyl(0.015, 0.015, 0.001, M.steel, [0, -0.0305, 0], 0, 16);
  }],
  syringe: ['fist', (m, g) => {
    g.cyl(0.009, 0.009, 0.09, ['#d0e0e0', 0.1, 0, 0, 1], [0, 0.02, 0], 0, 16);
    m.cyl(0.0078, 0.0078, 0.05, ['#b8c860', 0.2, 0, 0.15], [0, 0.038, 0], 0, 14);
    m.cyl(0.008, 0.008, 0.006, M.rubber, [0, 0.01, 0]); m.box(0.012, 0.05, 0.003, M.white, [0, -0.015, 0]); m.box(0.003, 0.05, 0.012, M.white, [0, -0.015, 0]);
    m.cyl(0.011, 0.011, 0.003, M.white, [0, -0.042, 0]); m.box(0.034, 0.003, 0.018, M.white, [0, -0.025, 0]);
    m.cyl(0.002, 0.005, 0.012, M.white, [0, 0.071, 0], 0, 10); m.cyl(0.0006, 0.0006, 0.04, M.steel, [0, 0.097, 0], 0, 6);
    for (let i = 0; i < 6; i++) m.box(0.001, 0.0008, 0.006, M.black, [0.0092, i * 0.01, 0]);
  }],
  clipboard: ['palm', m => {
    m.push([0.01, 0.1, 0]);
    m.box(0.005, 0.32, 0.23, ['#6a4a2c', 0.6], [0, 0, 0], 0, 0.002);
    m.box(0.003, 0.28, 0.21, M.paper, [0.004, -0.012, 0]);
    for (let i = 0; i < 14; i++) m.box(0.0006, 0.0025, i % 5 ? 0.16 : 0.1, ['#55585c', 0.9], [0.0058, 0.09 - i * 0.016, i % 5 ? 0 : 0.03]);
    m.box(0.014, 0.03, 0.1, M.steel, [0.008, 0.14, 0], 0, 0.004);
    m.pop();
  }],
  tray: ['upright', m => {
    const k = ['#8c9094', 0.35, 1];
    m.push([0, 0.012, 0.14]);
    m.box(0.4, 0.004, 0.3, k, [0, 0, 0], 0, 0.002);
    for (const s of [-1, 1]) { m.box(0.4, 0.02, 0.006, k, [0, 0.01, s * 0.15], 0, 0.002); m.box(0.006, 0.02, 0.3, k, [s * 0.2, 0.01, 0], 0, 0.002); }
    m.lathe([[0, 0.003], [0.04, 0.003], [0.07, 0.03], [0.072, 0.05], [0.068, 0.05], [0.064, 0.03], [0, 0.01]], k, [-0.08, 0, 0]);
    m.cyl(0.064, 0.06, 0.004, ['#c8c0a0', 0.5], [-0.08, 0.038, 0], 0, 20);
    m.lathe([[0, 0.003], [0.03, 0.003], [0.036, 0.1], [0.033, 0.1], [0.028, 0.01], [0, 0.01]], k, [0.1, 0, 0.05]);
    m.box(0.012, 0.003, 0.15, M.steel, [0.06, 0.005, -0.04], [0, 0.3, 0]);
    m.pop();
  }],
  wand: ['point', m => {
    m.box(0.035, 0.04, 0.16, M.rubber, [0, 0, 0], 0, 0.012);
    m.box(0.02, 0.085, 0.24, ['#1a1a1a', 0.5], [0, 0, 0.2], 0, 0.01);
    m.box(0.022, 0.05, 0.16, ['#2a2a2a', 0.6], [0, 0, 0.21], 0, 0.006);
    m.box(0.037, 0.042, 0.012, ['#c8a020', 0.5], [0, 0, 0.075], 0, 0.004);
    m.ball(0.005, ['#30ff50', 0.3, 0, 1.2], [0, 0.021, 0.05], 1, 8);
  }],
};

function pill(m, c) {
  const k = [c, 0.12, 0, 0.12, 1];
  m.add(new THREE.CapsuleGeometry(0.0045, 0.012, 6, 14), k, [0, 0, 0.008], Z);
}

// Orientation of the model inside the right-hand socket, whose +X leaves the palm, +Y is the thumb side, +Z runs along the fingers.
const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
const HOLD = {
  fist: { q: basis([1, 0, 0], [0, 1, 0], [0, 0, 1]), p: [0.005, 0, -0.005] },
  point: { q: basis([1, 0, 0], [0, 0, -1], [0, 1, 0]), p: [0.005, 0, -0.005] },       // sticks out of the thumb side
  palm: { q: basis([1, 0, 0], [0, 0, 1], [0, -1, 0]), p: [-0.004, 0, 0] },
  pinch: { q: basis([1, 0, 0], [0, 1, 0], [0, 0, 1]), p: [0.03, 0.02, 0.05] },
  smoke: { q: basis([0, 1, 0], [0, 0, 1], [-1, 0, 0]), p: [-0.005, 0.012, 0.06] },
  hang: { p: [0.005, 0, 0] },
  upright: { p: [0.02, 0, 0] },
};
// Flashlights and wands are aimed along the forearm.
const AIM = { flashlight: 1, wand: 1 };

// How much handling each prop shows. Food, drink and medicine show none.
const WEAR = { pill_red: 0, pill_blue: 0, cookie: 0, cigarette: 0, glass_drink: 0, syringe: 0.3, spoon: 0.5, envelope: 0.4, bottle: 0.5, mug: 0.6, glasses: 0.5, tray: 0.8, disk: 0.6 };

const cache = new Map();
let shared = null;
function materials(C) {
  if (shared && shared.C === C) return shared;
  const fx = makeFx(1.8, 1, C?.tex ? C.tex.get('fx/noise.png').value : null);
  const detail = C?.detail ?? 3, phys = detail > 0, finish = C?.tex ? finishLevel(detail, !!C.q?.handheld) : 0;
  shared = {
    C, finish,
    solid: castMaterial('plain', { fx, physical: phys, finish, uniforms: finish ? { tMarks: marksLayer(C.tex, detail), uProp: { value: new THREE.Vector2(1, 9) } } : {} }),
    glass: castMaterial('plain', { fx, physical: phys, defines: { C_GLASS: 1 }, params: { transparent: true, depthWrite: false, side: THREE.DoubleSide } }),
    lens: castMaterial('lens', { fx, physical: false, uniforms: { uLensC: { value: new THREE.Color('#15181a') }, uLensP: { value: new THREE.Vector4(0.75, 1, 0.04, 0) } }, params: { side: THREE.DoubleSide } }),
  };
  return shared;
}

function build(id, finish) {
  const key = id + (finish ? '' : ':0');
  if (cache.has(key)) return cache.get(key);
  const [mode, fn] = PROPS[id]; let parts;
  if (id === 'glasses') {
    const v = (x, y, z) => new THREE.Vector3(x, y, z);
    const G = glassesGeometry('neo', { eye: v(0.031, 0, 0), nasion: v(0, 0.004, 0.022), temple: v(0.068, 0.004, -0.03), ear: v(0.072, 0, -0.075) });
    for (const g of [G.frame, G.lens]) g.translate(0.06, 0, 0.02);
    parts = [[G.frame, 'solid'], [G.lens, 'lens']];
  } else {
    const wear = WEAR[id] ?? 1, m = new Model({ bevel: finish && wear > 0 ? T.propBevel : 0, wear }), g = new Model({ wear: 0 }); fn(m, g); parts = [];
    if (!m.empty) parts.push([m.geometry(), 'solid']);
    if (!g.empty) parts.push([g.geometry(), 'glass']);
  }
  const e = { mode, parts }; cache.set(key, e); return e;
}

/** A standalone prop: origin at the grip, +Y up, +Z forward. */
export function makeProp(id, C) {
  if (!PROPS[id]) return null;
  const mats = materials(C), e = build(id, mats.finish), root = new THREE.Group(), inner = new THREE.Group();
  root.name = 'prop:' + id; root.add(inner);
  for (const [g, k] of e.parts) { const me = new THREE.Mesh(g, mats[k]); me.castShadow = k === 'solid'; me.receiveShadow = true; inner.add(me); }
  root.userData.prop = id; root.userData.hold = e.mode; root.userData.inner = inner;
  if (id === 'handset') root.userData.cord = makeCord(inner, mats.solid);
  return root;
}

// ---------------------------------------------------------------- coiled telephone cord
const CORD = { n: 9, len: 0.5, turns: 26, per: 6, sides: 4, coil: 0.008, wire: 0.0032 };

/** A cord that leaves the mouthpiece and falls under gravity. `userData.cordEnd` (Vector3, world) may anchor its far end. */
function makeCord(inner, mat) {
  const { n, len, turns, per, sides, coil, wire } = CORD, rings = turns * per + 1, nv = rings * sides;
  const g = new THREE.BufferGeometry(), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 4), Mt = new Float32Array(nv * 4), I = [];
  for (let i = 0; i < nv; i++) { C.set([0.006, 0.006, 0.006, 0], i * 4); Mt.set([0.5, 0, 0, 0.2], i * 4); }
  for (let r = 0; r < rings - 1; r++) for (let s = 0; s < sides; s++) { const a = r * sides + s, b = r * sides + (s + 1) % sides; I.push(a, a + sides, b, b, a + sides, b + sides); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aCol', new THREE.BufferAttribute(C, 4)); g.setAttribute('aMat', new THREE.BufferAttribute(Mt, 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2));
  g.setIndex(I);
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'cord'; mesh.frustumCulled = false; mesh.castShadow = false; inner.add(mesh);
  const pts = Array.from({ length: n }, () => new THREE.Vector3()), vel = Array.from({ length: n }, () => new THREE.Vector3()), loc = Array.from({ length: n }, () => new THREE.Vector3());
  const start = new THREE.Vector3(0.03, -0.125, 0), seg = len / (n - 1);
  const a = new THREE.Vector3(), out = new THREE.Vector3(), d = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Vector3(), r = new THREE.Vector3(), inv = new THREE.Matrix4(), body = new THREE.Vector3();
  let live = false;
  function shape() { // coil around the polyline `loc`, in the model's frame
    u.set(1, 0, 0);
    for (let i = 0; i < rings; i++) {
      const f = (i / (rings - 1)) * (n - 1), k = Math.min(n - 2, Math.floor(f)), w = f - k;
      const p0 = loc[Math.max(0, k - 1)], p1 = loc[k], p2 = loc[k + 1], p3 = loc[Math.min(n - 1, k + 2)];
      for (let ax = 0; ax < 3; ax++) { // Catmull-Rom
        const A = p0.getComponent(ax), B = p1.getComponent(ax), Cc = p2.getComponent(ax), D = p3.getComponent(ax);
        const b1 = 0.5 * (Cc - A), b2 = A - 2.5 * B + 2 * Cc - 0.5 * D, b3 = 1.5 * (B - Cc) + 0.5 * (D - A);
        c.setComponent(ax, B + w * (b1 + w * (b2 + w * b3))); t.setComponent(ax, b1 + w * (2 * b2 + w * 3 * b3));
      }
      if (t.lengthSq() < 1e-12) t.set(0, -1, 0); t.normalize();
      u.addScaledVector(t, -u.dot(t)); if (u.lengthSq() < 1e-6) u.set(t.y, -t.x, 0.3).addScaledVector(t, -(t.z * 0.3)); u.normalize(); v.crossVectors(t, u);
      const s = i / (rings - 1), ang = s * turns * PI * 2, cr = coil * Math.min(1, s * 12);
      r.copy(u).multiplyScalar(Math.cos(ang)).addScaledVector(v, Math.sin(ang)); c.addScaledVector(r, cr);
      for (let j = 0; j < sides; j++) {
        const q = (j / sides) * PI * 2, o = (i * sides + j) * 3, cq = Math.cos(q), sq = Math.sin(q);
        N[o] = r.x * cq + t.x * sq; N[o + 1] = r.y * cq + t.y * sq; N[o + 2] = r.z * cq + t.z * sq;
        P[o] = c.x + N[o] * wire; P[o + 1] = c.y + N[o + 1] * wire; P[o + 2] = c.z + N[o + 2] * wire;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  for (let i = 0; i < n; i++) loc[i].set(start.x, start.y - i * seg, -0.04 * (i / n));
  shape();
  return {
    mesh,
    update(dt, fig, end) {
      inner.updateWorldMatrix(true, false);
      a.copy(start).applyMatrix4(inner.matrixWorld); out.set(0, -1, 0).transformDirection(inner.matrixWorld);
      if (!live || pts[0].distanceTo(a) > 1) { for (let i = 0; i < n; i++) { pts[i].copy(a).addScaledVector(out, seg * Math.min(i, 1)); pts[i].y -= seg * Math.max(0, i - 1); vel[i].set(0, 0, 0); } live = true; }
      pts[0].copy(a);
      const h = Math.min(dt, 1 / 30);
      if (fig) fig.bones.chest.getWorldPosition(body);
      for (let i = 1; i < n; i++) {
        vel[i].y -= 9.8 * h; vel[i].multiplyScalar(Math.exp(-4 * h));
        loc[i].copy(pts[i]); pts[i].addScaledVector(vel[i], h);
      }
      // the first stretch keeps the direction it leaves the receiver in
      pts[1].lerp(d.copy(a).addScaledVector(out, seg), 0.35);
      const L = end ? Math.max(seg, (a.distanceTo(end) * 1.15) / (n - 1)) : seg;
      for (let it = 0; it < 4; it++) {
        if (end) pts[n - 1].copy(end);
        for (let i = 1; i < n; i++) {
          d.subVectors(pts[i], pts[i - 1]); const l = d.length() || 1e-6; pts[i].copy(pts[i - 1]).addScaledVector(d, L / l);
          if (fig && i > 1) { // stay off the chest
            const dx = pts[i].x - body.x, dz = pts[i].z - body.z, rr = Math.hypot(dx, dz), R = 0.17 * (fig.scale || 1);
            if (rr < R && rr > 1e-4 && pts[i].y < body.y + 0.2 && pts[i].y > body.y - 0.6) { pts[i].x = body.x + (dx / rr) * R; pts[i].z = body.z + (dz / rr) * R; }
          }
        }
      }
      if (end) pts[n - 1].copy(end);
      if (h > 0) for (let i = 1; i < n; i++) vel[i].subVectors(pts[i], loc[i]).divideScalar(h).clampLength(0, 4);
      inv.copy(inner.matrixWorld).invert();
      for (let i = 0; i < n; i++) loc[i].copy(pts[i]).applyMatrix4(inv);
      shape();
    },
  };
}

// A small object held up for inspection, pinched end to end between thumb and index.
// Channels: curl of each digit, swing of the thumb, opposition of the thumb. Joint conventions match the animator's.
const SHOW = [0.5, 0.45, 0.8, 0.85, 0.9, -1, 0.5];
const DIGITS = ['thumb', 'index', 'middle', 'ring', 'pinky'], CURL = [1.45, 1.75, 1.15], FAN = [0, 0.22, 0.04, -0.12, -0.3];
const expQ = (x, y, z) => { const a = Math.hypot(x, y, z); return a < 1e-9 ? new THREE.Quaternion() : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x / a, y / a, z / a), a); };
function fingerQuats(c, s) {
  const tc = c[0], spread = c[5], opp = c[6], fan = 0.1;
  const down = 0.15 + opp * 0.75 + tc * 0.35, fwd = (spread - 0.3) * 0.5 - opp * 0.55 - tc * 0.25, roll = 0.3 + opp * 0.9;
  const out = [new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -fwd * s, -down * s, 'XYZ')).multiply(expQ(0.8 * roll, -0.1 * roll * s, 0.6 * roll * s))];
  for (const a of [tc * 0.7, tc]) out.push(expQ(0.55 * a, 0.25 * a * s, -0.8 * a * s));
  for (let f = 1; f < 5; f++) {
    const k = c[f];
    out.push(expQ(0, -FAN[f] * (fan - 0.15) * (1 - k * 0.8) * s, 0).multiply(expQ(0, 0, -CURL[0] * k * (0.55 + 0.45 * k) * s)), expQ(0, 0, -CURL[1] * Math.min(1, k * (1.25 - 0.25 * k)) * s), expQ(0, 0, -CURL[2] * k * s));
  }
  return out;
}

function showGrip(obj, socket, side, fig) {
  const S = side[4], B = fig.bones, bones = DIGITS.flatMap(d => [1, 2, 3].map(i => B[d + i + S])), inner = obj.userData.inner;
  if (bones.some(b => !b)) return null;
  const pose = fingerQuats(SHOW, S === 'L' ? 1 : -1), was = bones.map(b => b.quaternion.clone()), out = bones.map(b => b.quaternion.clone());
  const inv = new THREE.Matrix4().compose(socket.position, socket.quaternion, new THREE.Vector3(1, 1, 1)).invert(), m = new THREE.Matrix4(), m2 = new THREE.Matrix4();
  const tip = (d, o) => { // fingertip in the socket's frame
    m.copy(inv); for (let i = 0; i < 3; i++) { const b = bones[d * 3 + i]; m.multiply(m2.compose(b.position, b.quaternion, b.scale)); }
    return o.copy(bones[d * 3 + 2].position).multiplyScalar(0.7).applyMatrix4(m);
  };
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const up = () => {
    bones.forEach((bn, i) => { const q = bn.quaternion; if (!q.equals(out[i])) was[i].copy(q); q.copy(pose[i]); out[i].copy(q); });
    tip(0, a); tip(1, b);
    inner.position.addVectors(a, b).multiplyScalar(0.5);
    inner.quaternion.setFromUnitVectors(UP, b.sub(a).normalize());
  };
  up.end = () => bones.forEach((bn, i) => { if (bn.quaternion.equals(out[i])) bn.quaternion.copy(was[i]); });
  return up;
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3();

/** Seat a prop in a hand socket. Returns a per-frame updater or null. */
export function seatProp(obj, socket, side, fig) {
  const inner = obj.userData.inner, mode = obj.userData.hold; if (!inner) return null;
  if (mode === 'show') { const up = showGrip(obj, socket, side, fig); if (up) return up; }
  const h = HOLD[mode] || HOLD.fist, mir = side === 'handL' ? -1 : 1, k = fig.scale;
  inner.position.set(h.p[0] * mir * k, h.p[1] * k, h.p[2] * k);
  inner.scale.set(mir, 1, 1);
  if (h.q) {
    const q = AIM[obj.userData.prop] ? HOLD.fist.q : h.q;
    inner.quaternion.copy(q); if (mir < 0) { inner.quaternion.y *= -1; inner.quaternion.z *= -1; }
    const cord = obj.userData.cord;
    return cord ? dt => cord.update(dt || 1 / 60, fig, obj.userData.cordEnd) : null;
  }
  return () => {
    socket.updateWorldMatrix(true, false); socket.getWorldQuaternion(_q);
    // forward follows the thumb side (bags) or the fingers (trays, cups), flattened
    _f.set(0, mode === 'hang' ? 1 : 0, mode === 'hang' ? 0 : 1).applyQuaternion(_q); _f.y = 0;
    if (_f.lengthSq() < 1e-4) _f.set(0, 0, 1).applyQuaternion(fig.root.quaternion); _f.normalize();
    _x.crossVectors(UP, _f); _q2.setFromRotationMatrix(_m.makeBasis(_x, UP, _f));
    if (mode === 'upright' && obj.userData.prop !== 'tray') { // tilt a little with the hand so drinking reads
      _q2.slerp(_q, 0.2);
    }
    inner.quaternion.copy(_q.invert()).multiply(_q2);
  };
}
export const PROP_IDS = Object.keys(PROPS);
