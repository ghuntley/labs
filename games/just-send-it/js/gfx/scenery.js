// Districts: palettes, skies and the buildings and plants beside the road.
import * as THREE from 'three';
import { G, prism, shade, mix } from './kit.js';

const PI = Math.PI, HALF = PI / 2;

export const THEMES = {
  suburb: {
    sky: ['#2f8cff', '#8fd4ff', '#fff0d8'], fog: '#cdeeff', sun: '#fff1d0', sunI: 2.3, hemi: ['#dff1ff', '#8a9a6a', 1.5], sunDir: [-0.5, 0.62, -0.6],
    road: ['#6f7fa8', '#7a8ab2'], edge: '#ffffff', line: '#ffe9a0', kerb: ['#ff6b5a', '#ffffff'], side: '#c98f5a', under: '#7acb5a',
    floor: 4, ground: ['#79cf5c', '#68c152'], water: '#27c0f0', cliff: ['#7fd8f0', '#3aa0d8'], cloud: '#ffffff', solid: true,
  },
  office: {
    sky: ['#3a5cff', '#86b8ff', '#ffe0f0'], fog: '#cfdcff', sun: '#ffffff', sunI: 2.2, hemi: ['#e4ecff', '#8a78a8', 1.55], sunDir: [0.5, 0.7, -0.5],
    road: ['#5d6bb0', '#6876bc'], edge: '#7cf5ff', line: '#ffffff', kerb: ['#27c4f5', '#f4f4ff'], side: '#4a4f8a', under: '#8a90c0',
    floor: 46, ground: ['#8f94c4', '#858abd'], water: null, cliff: ['#6a70a8', '#4a4f8a'], cloud: '#ffffff', solid: false,
  },
  beach: {
    sky: ['#0a84e8', '#5fd0ff', '#e8fff4'], fog: '#bff0ff', sun: '#fff6dc', sunI: 2.4, hemi: ['#e0fbff', '#d8b888', 1.5], sunDir: [0.45, 0.75, -0.5],
    road: ['#d99a5a', '#cf8f50'], edge: '#fff3d6', line: '#b87a40', kerb: ['#18c5c0', '#ffffff'], side: '#9a6238', under: '#20c0d8',
    floor: 6, ground: ['#ffe2a0', '#f8d48a'], water: '#18c4dc', cliff: ['#b87a48', '#8a5a34'], cloud: '#ffffff', solid: false,
  },
  mesa: {
    sky: ['#3a2a9a', '#e8608a', '#ffc070'], fog: '#f4a088', sun: '#ffd0a0', sunI: 2.4, hemi: ['#ffd8e8', '#7a4a8a', 1.6], sunDir: [0.25, 0.22, -0.94],
    road: ['#8a5a8a', '#94648f'], edge: '#ffd23f', line: '#ffcf9a', kerb: ['#ffb000', '#5a2a6a'], side: '#b85a4a', under: '#c8684a',
    floor: 40, ground: ['#e88a5a', '#dc7c50'], water: null, cliff: ['#d8704a', '#8a3a4a'], cloud: '#ffc8c0', solid: true,
  },
};

// ------------------------------------------------------------------ suburb
const WALLS = ['#ffd9a0', '#a8e0ff', '#ffb8c8', '#c8f0b0', '#fff0b0', '#d8c8ff'];
const ROOFS = ['#e8604a', '#4a78c8', '#8a5ac8', '#3aa88a', '#f09a3a'];
const gable = [[-0.5, 0], [0.5, 0], [0, 0.5]];

export function tree(k, r, s = 1, cols = ['#4cbf5a', '#3aa850', '#7ad85a']) {
  k.cyl('#9a6a48', 0, 1.4 * s, 0, 0.7 * s, 2.8 * s, 0.7 * s, 0.7, 7, 0, 0, 0, '#6a4630');
  const c = r.pick(cols), d = shade(c, 0.62);
  k.add(G.ball(9, 7), c, 0, 4.2 * s, 0, 4.4 * s, 4 * s, 4.4 * s, 0, 0, 0, d);
  k.add(G.ball(8, 6), c, 1.5 * s, 3.5 * s, 0.5 * s, 2.8 * s, 2.6 * s, 2.8 * s, 0, 0, 0, d);
  k.add(G.ball(8, 6), mix(c, '#e8ff9a', 0.25), -1.0 * s, 5.4 * s, 0.3 * s, 2.8 * s, 2.5 * s, 2.8 * s, 0, 0, 0, d);
}
function pine(k, r, s = 1) {
  k.cyl('#8a5a3a', 0, 1 * s, 0, 0.6 * s, 2 * s, 0.6 * s, 0.8, 6);
  for (let i = 0; i < 3; i++) k.cone('#3aa878', 0, (3 + i * 1.7) * s, 0, (4.2 - i * 1.1) * s, 3.2 * s, (4.2 - i * 1.1) * s, 8, 0, i, 0, '#1f7a68');
}
function house(k, r) { // front faces +Z
  const w = r.range(8, 11), d = r.range(7, 9), h = r.chance(0.4) ? 7 : 4.6, wall = r.pick(WALLS), roof = r.pick(ROOFS);
  k.box(wall, 0, h / 2, 0, w, h, d, 0, 0, 0, shade(wall, 0.8));
  k.add(prism(gable, 1), roof, 0, h, 0, w + 1.4, 7, d + 1.2, 0, 0, 0, shade(roof, 0.7));
  k.box('#c86a5a', w * 0.25, h + 2.4, -1, 1.1, 3, 1.1);
  k.box('#ffffff', 0, 1.4, d / 2 + 0.03, 1.9, 2.8, 0.1); k.box(shade(roof, 0.9), 0, 1.3, d / 2 + 0.08, 1.5, 2.6, 0.1);
  k.lo('#ffd23f', 0.45, 1.3, d / 2 + 0.18, 0.2);
  for (let f = 0; f < (h > 5 ? 2 : 1); f++) for (const s of [-1, 1]) {
    const x = s * w * 0.3, y = 2.4 + f * 3;
    k.box('#ffffff', x, y, d / 2 + 0.04, 2.1, 1.9, 0.1); k.box('#7ac8f0', x, y, d / 2 + 0.08, 1.7, 1.5, 0.1, 0, 0, 0, '#3a78c0');
    k.box('#ffffff', x, y, d / 2 + 0.14, 0.12, 1.5, 0.05);
    for (const e of [-1, 1]) k.box(roof, x + e * 1.35, y, d / 2 + 0.06, 0.5, 1.9, 0.1);
  }
  if (h > 5) { k.box('#ffffff', 0, 5.4, d / 2 + 0.04, 1.8, 1.8, 0.1); k.box('#7ac8f0', 0, 5.4, d / 2 + 0.08, 1.4, 1.4, 0.1, 0, 0, 0, '#3a78c0'); }
  k.box('#e8e0d8', 0, 0.15, d / 2 + 1, 3, 0.3, 2);
  for (const s of [-1, 1]) k.add(G.ball(7, 5), '#4cbf5a', s * w * 0.3, 0.6, d / 2 + 0.8, 2.6, 1.5, 1.5, 0, 0, 0, '#2a8a48');
}
function fence(k, len, c = '#ffffff') {
  k.box(c, 0, 0.75, 0, 0.1, 0.14, len); k.box(c, 0, 0.35, 0, 0.1, 0.14, len);
  for (let z = -len / 2; z <= len / 2; z += 0.9) k.box(c, 0, 0.55, z, 0.14, 1.1, 0.4, 0, 0, 0, '#d8d8e8');
}
function lamp(k, c = '#4a4f7a', h = 6) {
  k.cyl(c, 0, h / 2, 0, 0.25, h, 0.25, 0.7, 6);
  k.box(c, 0.7, h, 0, 1.6, 0.18, 0.18);
  k.ball('#fff3b0', 1.4, h - 0.25, 0, 0.7, 0.5, 0.7, 0, 0, 0, '#ffd870');
}
function flowers(k, r) {
  for (let i = 0; i < 6; i++) k.add(G.ball(5, 3), r.pick(['#ff6b8a', '#ffe14d', '#ffffff', '#c88aff']), r.range(-1.5, 1.5), 0.25, r.range(-1.5, 1.5), 0.45, 0.35, 0.45);
}

// ------------------------------------------------------------------ office
const TOWERS = ['#7a8ae0', '#e88aa8', '#6ac0d8', '#f0b070', '#a890e0', '#70c8a8', '#f08a7a'];
function tower(k, r, h, w = r.range(14, 22)) {
  const c = r.pick(TOWERS), d = r.range(14, 20), glass = mix(c, '#2a3a8a', 0.55);
  k.box(c, 0, h / 2, 0, w, h, d, 0, 0, 0, shade(c, 0.55));
  const band = r.chance(0.5);
  const top = h - 3, rows = Math.min(16, Math.floor(h / 5));
  for (let i = 0; i < rows; i++) {
    const y = top - i * 5;
    if (y < 2) break;
    if (band) k.box(mix(glass, '#bfe8ff', (i % 3) * 0.12), 0, y, 0, w + 0.2, 2.6, d + 0.2, 0, 0, 0, shade(glass, 0.8));
    else for (let j = 0; j < 4; j++) {
      const lit = r.chance(0.18) ? '#fff0a0' : glass, o = (j - 1.5) * (w / 4.4), o2 = (j - 1.5) * (d / 4.4);
      k.box(lit, o, y, 0, w / 6.5, 3, d + 0.2); k.box(lit, 0, y, o2, w + 0.2, 3, d / 6.5);
    }
  }
  k.box(shade(c, 1.1), 0, h + 0.5, 0, w + 1, 1.2, d + 1);
  const roof = r.int(0, 3);
  if (roof === 0) { k.box(shade(c, 0.9), 0, h + 4, 0, w * 0.55, 7, d * 0.55); k.cyl('#e8e8f0', 0, h + 12, 0, 0.5, 10, 0.5, 0.4, 6); k.lo('#ff4b6e', 0, h + 17, 0, 1.4); }
  if (roof === 1) { k.cyl('#b9783a', w * 0.2, h + 6, 0, 5, 5, 5, 1, 10); k.cone('#6a5a7a', w * 0.2, h + 9.7, 0, 5.6, 2.6); for (const s of [-1, 1]) k.box('#555', w * 0.2 + s * 1.6, h + 2.2, 0, 0.4, 3, 0.4); }
  if (roof === 2) k.add(G.dome(12, 6), '#bfe8ff', 0, h + 1, 0, w * 0.7, w * 0.5, w * 0.7, 0, 0, 0, '#6a8ad8');
  if (roof === 3) { k.box('#c8c8d8', -w * 0.2, h + 2, 2, 4, 2.5, 4); k.box('#c8c8d8', w * 0.15, h + 2, -3, 5, 2.5, 3); }
}
function planter(k, r) {
  k.rbox('#f4f0ff', 0, 0.5, 0, 1.6, 1, 3);
  for (let i = -1; i <= 1; i++) k.add(G.ball(7, 5), '#48c890', 0, 1.5, i * 0.9, 1.5, 1.5, 1.4, 0, 0, 0, '#1f8a78');
}

// ------------------------------------------------------------------ beach
function palm(k, r, s = 1) {
  const lean = r.range(0.6, 1.8) * s, h = r.range(7, 10) * s, n = 6;
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n, nx = lean * t * t * 1.6, ny = h * t;
    k.cyl(i % 2 ? '#c89868' : '#b08058', (x + nx) / 2, (y + ny) / 2, 0, (0.95 - t * 0.4) * s, h / n + 0.15, (0.95 - t * 0.4) * s, 0.85, 7, 0, 0, -Math.atan2(nx - x, ny - y));
    x = nx; y = ny;
  }
  const fr = r.int(6, 8);
  for (let i = 0; i < fr; i++) {
    k.at(x, y, 0, (i / fr) * PI * 2 + r() * 0.4, s);
    const c = i % 2 ? '#3ec878' : '#2ab868';
    k.add(G.ball(6, 4), c, 1.5, 0.35, 0, 3.4, 0.3, 1.3, 0, 0, 0.25, '#1a8a68');
    k.add(G.ball(6, 4), c, 3.7, -0.35, 0, 3.0, 0.26, 1.1, 0, 0, -0.65, '#1a8a68');
    k.end();
  }
  for (let i = 0; i < 3; i++) k.lo('#7a4a2a', x + Math.cos(i * 2.1) * 0.5 * s, y - 0.5 * s, Math.sin(i * 2.1) * 0.5 * s, 0.7 * s);
}
const BRIGHT = ['#ff5a6a', '#ffc21a', '#27c4f5', '#ff8a3d', '#b46aff', '#3ed88a'];
function umbrella(k, r) {
  const c = r.pick(BRIGHT);
  k.cyl('#ffffff', 0, 1.5, 0, 0.12, 3, 0.12, 1, 5);
  for (let i = 0; i < 8; i++) k.add(G.custom('umb' + i, () => new THREE.ConeGeometry(0.5, 1, 2, 1, true, (i * PI) / 4, PI / 4)), i % 2 ? '#ffffff' : c, 0, 3.2, 0, 4.4, 1.3, 4.4);
  k.add(G.custom('umbU', () => new THREE.CircleGeometry(0.5, 8).rotateX(PI / 2)), shade(c, 0.7), 0, 2.56, 0, 4.4, 1, 4.4);
  k.box(r.pick(BRIGHT), 1.2, 0.05, 0.8, 1.1, 0.08, 2.2, 0, 0.3);
}
function hut(k, r) {
  const c = r.pick(BRIGHT);
  for (const x of [-2, 2]) for (const z of [-2, 2]) k.cyl('#a8784a', x, -2, z, 0.4, 8, 0.4, 1, 6);
  k.box('#e8b878', 0, 2, 0, 6, 0.4, 6);
  k.box(c, 0, 3.8, 0, 4.4, 3.4, 4.4, 0, 0, 0, shade(c, 0.8));
  for (let i = -1; i <= 1; i++) k.box('#ffffff', i * 1.4, 3.8, 0, 0.5, 3.42, 4.46);
  k.box('#7a4a3a', 0, 3.4, 2.25, 1.3, 2.4, 0.1);
  k.cone('#f0d080', 0, 6.8, 0, 8, 3.2, 8, 8, 0, 0.4, 0, '#c89848');
}
function sailboat(k, r, s = 1) {
  const c = r.pick(BRIGHT);
  k.at(0, 0, 0, 0, s);
  k.ball('#ffffff', 0, 0.5, 0, 3, 1.8, 9, 0, 0, 0, '#c8d8e8'); k.box(c, 0, 0.9, 0, 2.9, 0.3, 6);
  k.cyl('#a8784a', 0, 6, 0, 0.25, 11, 0.25, 1, 5);
  k.add(prism([[0, 0], [4, 0], [0, 9]], 0.1), '#ffffff', 0, 2, 0.2, 1, 1, 1, 0, -HALF, 0, '#e0e8f8');
  k.add(prism([[0, 0], [-3, 0], [0, 7]], 0.1), c, 0, 2, -0.3, 1, 1, 1, 0, -HALF);
  k.end();
}
function lighthouse(k) {
  k.add(G.ico(1), '#c8b8a8', 0, 0, 0, 26, 12, 26, 0, 0, 0, '#8a7a78');
  for (let i = 0; i < 5; i++) k.cyl(i % 2 ? '#ffffff' : '#ff4b4b', 0, 7 + i * 5, 0, 9 - i * 0.8, 5, 9 - i * 0.8, 0.91, 14);
  k.cyl('#3a3a5a', 0, 30, 0, 8, 1, 8, 1, 14); k.cyl('#fff3a0', 0, 32.5, 0, 4.5, 4, 4.5, 1, 10); k.cone('#ff4b4b', 0, 36, 0, 6.5, 4, 6.5, 12);
}

// ------------------------------------------------------------------ mesa
const ROCK = ['#e8804a', '#d0603e', '#f0a060', '#b84a48', '#f4b878'];
function spire(k, r, h, w) {
  const n = r.int(3, 5); let y = 0, cw = w;
  const seg = r.int(6, 8), rot = r() * 3;
  for (let i = 0; i < n; i++) {
    const sh = h / n, c = ROCK[(i + Math.floor(rot * 3)) % ROCK.length], top = i === n - 1 ? 0.9 : r.pick([0.8, 0.9, 0.9]);
    k.add(G.cyl(top, seg), c, 0, y + sh / 2, 0, cw, sh * 1.02, cw, 0, rot, 0, shade(c, 0.62));
    cw *= top * (r.chance(0.4) ? 0.8 : 1.02); y += sh;
  }
  k.add(G.cyl(0.96, seg), '#f8c890', 0, y, 0, cw * 1.12, h * 0.04 + 0.6, cw * 1.12, 0, rot, 0, '#d88858');
}
function cactus(k, r, s = 1) {
  k.at(0, 0, 0, r() * 3, s);
  const c = '#48b878', d = '#2a8870';
  k.add(G.capsule(3, 8), c, 0, 2.2, 0, 1.1, 1.1, 1.1, 0, 0, 0, d);
  for (const e of [-1, 1]) { const y = 1.8 + (e > 0 ? 0.7 : 0); k.add(G.capsule(1, 8), c, e * 0.9, y, 0, 0.7, 0.6, 0.7, 0, 0, HALF, d); k.add(G.capsule(1.4, 8), c, e * 1.4, y + 0.7, 0, 0.7, 0.7, 0.7, 0, 0, 0, d); }
  k.lo('#ff6ba8', 0, 4.5, 0, 0.6);
  k.end();
}
export function gantry(k, h, c = '#ff5a4a') {
  for (const x of [-3, 3]) for (const z of [-3, 3]) k.box(c, x, h / 2, z, 0.8, h, 0.8);
  for (let y = 6; y < h; y += 8) {
    for (const s of [-3, 3]) { k.box('#f4f0ff', 0, y, s, 6.4, 0.5, 0.5); k.box('#f4f0ff', s, y, 0, 0.5, 0.5, 6.4); k.box(c, 0, y - 4, s, 0.35, 9.6, 0.35, 0, 0, 0.64); k.box(c, s, y - 4, 0, 0.35, 9.6, 0.35, 0.64); }
  }
  k.box('#f4f0ff', 0, h, 0, 8, 1.5, 8); k.lo('#ffe14d', 0, h + 2, 0, 2);
}
export function rocket(k, s = 1) {
  k.at(0, 0, 0, 0, s);
  k.cyl('#ffffff', 0, 16, 0, 9, 24, 9, 1, 18, 0, 0, 0, '#c8c0e0');
  k.add(G.custom('nose', () => new THREE.SphereGeometry(0.5, 18, 8, 0, PI * 2, 0, HALF)), '#ff4b4b', 0, 28, 0, 9, 20, 9, 0, 0, 0, '#c82a3a');
  k.cyl('#ff4b4b', 0, 8, 0, 9.2, 2.5, 9.2, 1, 18);
  k.cyl('#3a3a6a', 0, 2.5, 0, 7, 3, 7, 0.7, 14);
  k.cyl('#ffc21a', 0, 20, 4.3, 4.4, 0.8, 4.4, 1, 16, HALF); k.cyl('#5ad0ff', 0, 20, 4.6, 3.4, 0.6, 3.4, 1, 16, HALF, 0, 0, '#2a6ad8');
  for (let i = 0; i < 4; i++) { k.at(0, 0, 0, i * HALF + 0.78); k.add(prism([[0, 0], [5, -3], [5, 3], [0, 10]], 0.8), '#ff4b4b', 4, 4, 0, 1, 1, 1, 0, 0, 0, '#b82a3a'); k.end(); }
  k.end();
}
function balloonFar(k, r, s) { // hot-air balloon
  const a = r.pick(BRIGHT), b = r.pick(['#ffffff', '#fff0a0']);
  for (let i = 0; i < 8; i++) k.add(G.custom('hab' + i, () => new THREE.SphereGeometry(0.5, 3, 8, (i * PI) / 4, PI / 4)), i % 2 ? a : b, 0, 0, 0, 10 * s, 11 * s, 10 * s, 0, 0, 0, shade(i % 2 ? a : b, 0.7));
  k.cyl(a, 0, -5.4 * s, 0, 2.4 * s, 3 * s, 2.4 * s, 1, 8);
  k.box('#a8703a', 0, -8.4 * s, 0, 1.8 * s, 1.4 * s, 1.8 * s);
}

// ------------------------------------------------------------------ dressing one slice of roadside
// at(offset, along, draw, {down | up, face, ry}) stands a model beside the road.
export function dress(theme, env) {
  const { r, at, len, dens, drop } = env;
  const some = p => r() < p * dens;
  switch (theme) {
    case 'suburb': {
      at(10.5, 0, k => fence(k, len - 0.5));
      for (let d = -len / 2 + 8; d < len / 2; d += 17) {
        at(r.range(21, 25), d + r.range(-2, 2), k => house(k, r), { face: true });
        if (some(0.9)) at(r.range(13, 15), d + 8, k => (r.chance(0.25) ? pine : tree)(k, r, r.range(0.8, 1.2)));
        if (some(0.7)) at(12, d, k => flowers(k, r));
        if (some(0.8)) at(r.range(36, 60), d, k => (r.chance(0.4) ? pine : tree)(k, r, r.range(1.3, 2)));
      }
      at(9, r.range(-10, 10), k => { k.box('#8a5a3a', 0, 0.6, 0, 0.18, 1.2, 0.18); k.rbox(r.pick(ROOFS), 0, 1.35, 0, 0.5, 0.45, 0.8); k.box('#ff3b30', 0.28, 1.6, 0, 0.05, 0.4, 0.1); });
      if (some(0.5)) at(r.range(90, 150), 0, k => k.add(G.ball(10, 6), '#8ad88a', 0, -8, 0, 120, 60, 120, 0, 0, 0, '#58b878'));
      if (some(0.12)) at(r.range(50, 110), 0, k => balloonFar(k, r, 1.6), { up: r.range(35, 60) });
      break;
    }
    case 'office': {
      for (let d = -len / 2 + 6; d < len / 2; d += 24) {
        const h = drop + (env.early ? r.range(-30, -8) : r.range(-14, 46));
        at(r.range(30, 40), d + r.range(-3, 3), k => tower(k, r, h), { down: 0, face: true });
        if (env.early) continue;
        if (some(0.9)) at(r.range(62, 90), d + 10, k => tower(k, r, drop + r.range(10, 90), r.range(18, 28)), { down: 0 });
        if (some(0.5)) at(r.range(120, 170), d, k => tower(k, r, drop + r.range(40, 130), 30), { down: 0 });
      }
      for (let d = -len / 2 + 5; d < len / 2; d += 20) { at(8.6, d, k => planter(k, r)); at(8.8, d + 10, k => lamp(k), { face: 'in' }); }
      if (some(0.5)) at(8.6, 0, k => { k.cyl('#f4f0ff', 0, 0.6, 0, 0.8, 1.2, 0.8, 1, 8); k.cyl('#8fd8ff', 0, 1.6, 0, 0.7, 0.8, 0.7, 1, 8); }); // water cooler
      break;
    }
    case 'beach': {
      // One shore is sand and palms; the mix swaps along the way.
      const sandy = env.sandy;
      if (sandy) {
        for (let d = -len / 2 + 4; d < len / 2; d += 9) {
          if (some(0.85)) at(r.range(15, 30), d + r.range(-3, 3), k => palm(k, r, r.range(0.9, 1.4)), { down: 1.2, ry: r() * 6 });
          if (some(0.6)) at(r.range(12, 20), d + 4, k => umbrella(k, r), { down: 1.2 });
        }
        if (some(0.5)) at(r.range(34, 44), r.range(-10, 10), k => hut(k, r), { down: -0.6, face: true });
      } else {
        if (some(0.55)) at(r.range(16, 24), r.range(-12, 12), k => hut(k, r), { down: -1.5, face: true });
        for (let i = 0; i < 2; i++) if (some(0.6)) at(r.range(40, 130), r.range(-20, 20), k => sailboat(k, r, r.range(1, 1.8)), { down: -0.3, ry: r() * 6 });
        if (some(0.5)) at(r.range(13, 30), r.range(-20, 20), k => { k.ball('#ff5a4a', 0, 0.3, 0, 1.6, 1.6, 1.6); k.cyl('#ffffff', 0, 0.4, 0, 1.62, 0.4); }, { down: 0 });
      }
      if (some(0.1)) at(r.range(150, 220), 0, k => lighthouse(k), { down: 0 });
      else if (some(0.25)) at(r.range(140, 240), 0, k => { k.add(G.ball(10, 6), '#ffe2a0', 0, 0, 0, 90, 14, 70); k.add(G.ball(9, 6), '#48c888', 5, 6, 0, 55, 34, 45, 0, 0, 0, '#2a9a78'); }, { down: 0 });
      break;
    }
    case 'mesa': {
      for (let d = -len / 2 + 6; d < len / 2; d += 13) {
        if (some(0.6)) at(r.range(11, 17), d, k => cactus(k, r, r.range(0.7, 1.3)));
        if (some(0.7)) at(r.range(10, 18), d + 5, k => k.add(G.ico(0), r.pick(ROCK), 0, 0.4, 0, r.range(1.5, 3.5), r.range(1, 2.4), r.range(1.5, 3), r(), r(), 0, '#8a3a4a'));
      }
      for (let i = 0; i < 2; i++) if (some(0.85)) { const w = r.range(14, 34); at(r.range(48, 90) + w / 2, r.range(-20, 20), k => spire(k, r, drop + r.range(-5, 45), w), { down: 0 }); }
      if (some(0.6)) at(r.range(150, 230), 0, k => spire(k, r, drop + r.range(30, 90), r.range(60, 110)), { down: 0 });
      if (some(0.14)) at(r.range(40, 60), 0, k => { gantry(k, drop + 30); k.at(11, drop - 4, 0); rocket(k, 1.1); k.end(); k.box('#8a6a9a', 6, (drop - 4) / 2, 0, 30, drop - 4, 24); }, { down: 0, face: true });
      if (some(0.12)) at(r.range(50, 120), 0, k => balloonFar(k, r, 1.8), { up: r.range(30, 60) });
      break;
    }
  }
}

// A spectator for the verges: a round cheering blob.
export function fan(k, r, x, y, z) {
  const c = r.pick(BRIGHT);
  k.ball(c, x, y + 0.75, z, 1.0, 1.3, 0.9, 0, 0, 0, shade(c, 0.7));
  for (const s of [-1, 1]) { k.lo('#ffffff', x + s * 0.18, y + 1.0, z + 0.4, 0.24, 0.28, 0.1); k.lo('#2a1840', x + s * 0.18, y + 1.0, z + 0.46, 0.12, 0.15, 0.06); k.box(c, x + s * 0.6, y + 1.3, z, 0.18, 0.7, 0.18, 0, 0, -s * 0.5); }
}
