// Everything on the track that isn't a racer. Models face -Z (down the
// track) unless noted; origin at the base centre.
import * as THREE from 'three';
import { Kit, G, prism, starShape, lathe, shade, toon } from './kit.js';

const geos = new Map();
export function geo(key, fn) { let g = geos.get(key); if (!g) { const k = new Kit(); fn(k); g = k.build(); geos.set(key, g); } return g; }
export const mesh = (key, fn, mat) => new THREE.Mesh(geo(key, fn), mat ?? toon());
const INK = '#2a1840', PI = Math.PI;
const HALF = PI / 2;

function eyes(k, x, y, z, s = 1, gap = 0.3, worry = false, dir = 1) {
  for (const d of [-1, 1]) {
    k.ball('#ffffff', x + d * gap * s, y, z, 0.34 * s, 0.42 * s, 0.2 * s, 0, 0, 0, '#e8e8f0');
    k.lo(INK, x + d * gap * s * 0.92, y - 0.03 * s, z + dir * 0.08 * s, 0.18 * s, 0.24 * s, 0.1 * s);
    if (worry) k.box(INK, x + d * gap * s, y + 0.3 * s, z + dir * 0.05 * s, 0.34 * s, 0.07 * s, 0.06 * s, 0, 0, -d * 0.4);
  }
}

// ------------------------------------------------------------------ pickups
export const BOLT = [[0.12, 0.5], [-0.3, -0.06], [-0.04, -0.06], [-0.14, -0.5], [0.3, 0.1], [0.04, 0.1]];
export const sparkGeo = () => geo('spark', k => {
  k.add(prism(BOLT, 0.16, 0.05), '#fff27a', 0, 0, 0, 1.15, 1.15, 1, 0, 0, 0, '#ffab00');
});
export const crownGeo = () => geo('crown', k => {
  k.cyl('#ffc21a', 0, 0, 0, 1.5, 0.5, 1.5, 1.15, 16, 0, 0, 0, '#e08a00');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    k.cone('#ffd84a', Math.cos(a) * 0.74, 0.55, Math.sin(a) * 0.74, 0.5, 0.8, 0.5, 6, 0, 0, 0, '#f0a000');
    k.lo('#ffffff', Math.cos(a) * 0.74, 1.0, Math.sin(a) * 0.74, 0.2);
    k.lo(i % 2 ? '#ff3d6e' : '#27c4f5', Math.cos(a + 0.5) * 0.82, 0.02, Math.sin(a + 0.5) * 0.82, 0.24);
  }
});

// ------------------------------------------------------------------ helpers (the universe lends a hand)
// Built around the origin; the racer's feet touch y = 0.
const face = (k, x, y, z, s = 1) => { // a happy face looking back at the camera (+Z)
  eyes(k, x, y, z, s, 0.32);
  k.add(G.torus(0.08, PI, 6, 10), INK, x, y - 0.32 * s, z + 0.02, 0.4 * s, 0.4 * s, 0.4 * s, 0, 0, PI);
};
export const HELPER_MODELS = {
  trampoline(k) {
    k.cyl('#2f80ff', 0, -0.12, 0, 4.2, 0.2, 4.2, 1, 20);
    k.add(G.torus(0.06, PI * 2, 8, 24), '#ff4b6e', 0, -0.08, 0, 4.2, 4.2, 4, HALF);
    k.add(prism(starShape(5, 0.5, 0.24), 0.1), '#ffd23f', 0, 0, 0, 2, 2, 0.5, -HALF);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; k.cyl('#dddddd', Math.cos(a) * 1.9, -0.8, Math.sin(a) * 1.9, 0.14, 1.4); }
  },
  mattress(k) {
    k.rbox('#ffffff', 0, -0.4, 0, 3.6, 0.8, 5, 0, 0, 0, '#cfd8ff');
    for (let i = -2; i <= 2; i++) k.box('#7aa8ff', i * 0.65, 0.005, 0, 0.25, 0.03, 4.7);
    k.rbox('#ffe9f1', 0, 0.15, -1.8, 2, 0.4, 0.9);
    k.rbox('#ffb000', 0, -1.6, 0.2, 3.8, 1.6, 5.6); // truck below
    k.rbox('#ff5a36', 0, -1.9, -3.6, 3.4, 2, 1.8);
    k.box('#9fe8ff', 0, -1.5, -4.52, 2.8, 0.8, 0.05);
    for (const x of [-1.8, 1.8]) for (const z of [-3.4, 1.8]) k.cyl(INK, x, -2.6, z, 1.3, 0.5, 1.3, 1, 12, 0, 0, HALF);
  },
  flamingo(k) {
    k.add(G.torus(0.2, PI * 2, 10, 22), '#ff6fae', 0, -0.6, 0, 3.2, 3.2, 3.4, HALF, 0, 0, '#ff3d8e');
    k.cyl('#ff8fc0', 0, -0.5, 0, 2.6, 0.3);
    for (let i = 0; i <= 10; i++) { const u = i / 10; k.ball('#ff6fae', 0, -0.4 + u * 2.9, -1.7 - Math.sin(u * PI * 1.2) * 0.7 - u * 0.3, 0.75 - u * 0.2); }
    k.ball('#ff6fae', 0, 2.6, -1.9, 1.2, 1.1, 1.3);
    k.cone('#ffffff', 0, 2.45, -2.75, 0.5, 0.8, 0.5, 8, -HALF - 0.3);
    k.cone(INK, 0, 2.25, -3.2, 0.3, 0.5, 0.3, 8, -HALF - 0.6);
    for (const s of [-1, 1]) { k.lo(INK, s * 0.52, 2.8, -2.1, 0.2); k.ball('#ff8fc0', s * 1.9, -0.2, 0.2, 0.7, 0.5, 2.2, 0, 0, s * 0.4); }
  },
  balloons(k) {
    const cs = ['#ff4b6e', '#ffd23f', '#27c4f5', '#7c5cff', '#3ecf5a', '#ff8a3d', '#ff6fae'];
    cs.forEach((c, i) => {
      // Fanned out ahead of the racer so the chase camera still sees them.
      const a = ((i - 3) / 3) * 1.25, x = Math.sin(a) * 3.1, y = 2.6 + Math.cos(a) * 2.2 + (i % 2) * 0.5, z = -1.4 - (i % 2) * 0.7;
      k.ball(c, x, y, z, 1.5, 1.8, 1.5, 0, 0, 0, shade(c, 0.7));
      k.lo('#ffffff', x - 0.35, y + 0.4, z + 0.6, 0.25, 0.4, 0.1);
      k.rod('#ffffff', [0, 1.6, -0.3], [x, y - 0.8, z], 0.05, 4);
    });
  },
  chair(k) {
    k.rbox('#e8433a', 0, -0.3, 0, 2.6, 0.6, 2.6);
    k.rbox('#e8433a', 0, 1.3, 1.4, 2.6, 3, 0.5, 0.12, 0, 0, '#a8231c');
    for (const s of [-1, 1]) { k.rbox(INK, s * 1.45, 0.5, 0, 0.35, 0.25, 1.8); k.box(INK, s * 1.45, 0.1, 0.3, 0.2, 0.8, 0.3); }
    k.cyl('#888899', 0, -1.1, 0, 0.35, 1.2);
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.box('#555566', Math.cos(a) * 0.8, -1.7, Math.sin(a) * 0.8, 1.7, 0.2, 0.25, 0, -a); k.lo(INK, Math.cos(a) * 1.6, -1.95, Math.sin(a) * 1.6, 0.45); }
    k.cone('#ffb000', 0, -2.7, 0, 1.3, 1.8, 1.3, 10, 0, 0, PI, '#ff4b3e');
  },
  copier(k) {
    k.rbox('#e9e6dc', 0, -1.3, 0, 3.4, 2.6, 2.6, 0, 0, 0, '#b9b4a6');
    k.rbox('#555a6e', 0, -0.05, 0, 3.5, 0.25, 2.7);
    for (let i = 0; i < 3; i++) { k.box('#cfcabd', 0, -1.2 - i * 0.45, 1.31, 2.8, 0.36, 0.05); k.box('#555a6e', 0, -1.2 - i * 0.45, 1.35, 0.8, 0.08, 0.05); }
    k.box('#7CF5c8', 1, -0.5, 1.32, 0.8, 0.35, 0.05);
    for (const s of [-1, 1]) { k.box('#ffffff', s * 2.6, -0.8, 0, 2.2, 0.08, 1.5, 0, 0, s * 0.35); k.box('#f4f4ff', s * 2.4, -1.3, 0.3, 1.8, 0.08, 1.2, 0, 0, s * 0.1); }
    face(k, -0.5, -0.55, 1.33, 0.8);
  },
  airplane(k) {
    const w = [[0, -3.4], [2.8, 2.2], [0, 1.4]];
    for (const s of [-1, 1]) {
      k.add(prism(w.map(([x, y]) => [x * s, y]), 0.06), '#ffffff', 0, -0.15, 0, 1, 1, 1, HALF, 0, 0, '#dfe8ff');
    }
    k.add(prism([[-3.2, 0], [1.6, 0], [1.8, -1.1]], 0.08), '#b8c8f5', 0, -0.15, 0, 1, 1, 1, 0, -HALF);
    k.box('#ff4b6e', 0.9, -0.1, 1.2, 1.6, 0.04, 0.25, 0, 0.1);
    k.box('#ff4b6e', -0.9, -0.1, 1.2, 1.6, 0.04, 0.25, 0, -0.1);
  },
  whale(k) {
    k.ball('#3d7bff', 0, -1.9, 0, 5, 4, 9, 0, 0, 0, '#2a4fc0');
    k.ball('#e8f1ff', 0, -2.7, -0.6, 4.3, 2.8, 7.6);
    k.cone('#3d7bff', 0, -1.4, 5.2, 2.6, 4, 2, 10, HALF - 0.25);
    for (const s of [-1, 1]) {
      k.ball('#3d7bff', s * 1.3, -0.8, 7.2, 2.8, 0.4, 1.5, 0, s * -0.4, s * 0.25);
      k.ball('#2f66e0', s * 2.6, -2.6, -0.5, 2.2, 0.35, 1.2, 0, 0, s * -0.5);
      k.ball('#ffffff', s * 2.15, -1.7, -2.4, 0.5, 0.9, 0.9); k.ball(INK, s * 2.35, -1.75, -2.5, 0.3, 0.55, 0.55);
    }
    for (let i = 0; i < 7; i++) { const a = i * 0.9; k.lo('#bff0ff', Math.cos(a) * 0.9, 1.2 + (i % 3) * 0.5, -3 + Math.sin(a) * 0.9, 0.5); }
    k.cyl('#bff0ff', 0, 0.5, -3, 0.4, 1.6, 0.4, 1.8, 8);
  },
  pelican(k) {
    k.ball('#ffffff', 0, -1.1, 0, 2.6, 2.2, 4.4, 0, 0, 0, '#cfd6e6');
    k.ball('#ffffff', 0, 0.2, -2.4, 1, 2.4, 1, -0.3);
    k.ball('#ffffff', 0, 1.4, -2.8, 1.3, 1.2, 1.4);
    k.box('#ffb000', 0, 1.35, -4.4, 0.6, 0.25, 2.6);
    k.ball('#ff8a3d', 0, 0.95, -4.1, 0.7, 0.8, 2.0);
    for (const s of [-1, 1]) {
      k.lo(INK, s * 0.55, 1.6, -3.1, 0.22);
      k.ball('#f4f6ff', s * 2.8, -0.6, 0.2, 4.4, 0.4, 2, 0, 0, s * 0.25, '#cfd6e6');
      k.ball('#555a6e', s * 4.9, -0.05, 0.4, 1.6, 0.3, 1.5, 0, 0, s * 0.25);
    }
    k.cone('#cfd6e6', 0, -1, 2.6, 1.4, 1.4, 0.4, 6, HALF);
  },
  floatie(k) {
    for (let i = 0; i < 8; i++) k.add(G.torus(0.17, PI / 4 + 0.02, 10, 6), i % 2 ? '#ffffff' : '#ff4b3e', 0, -0.55, 0, 3.4, 3.4, 3.4, HALF, 0, (i * PI) / 4, i % 2 ? '#dddddd' : '#d02a2a');
    k.ball('#ffd23f', 0, 0.6, -2.1, 1.5, 1.4, 1.4); // duck head on the ring
    k.ball('#ff8a00', 0, 0.45, -2.9, 0.8, 0.3, 0.7);
    for (const s of [-1, 1]) k.lo(INK, s * 0.4, 0.85, -2.68, 0.2);
  },
  kite(k) {
    const cs = ['#ff4b6e', '#ffd23f', '#27c4f5', '#7c5cff'];
    for (let i = 0; i < 6; i++) {
      const a = (i - 2.5) * 0.32;
      k.box(cs[i % 4], Math.sin(a) * 5, 3.2 + Math.cos(a) * 2.4, -0.5, 1.75, 0.15, 2.6, 0.2, 0, -a);
    }
    for (const s of [-1, 1]) for (const j of [0.3, 0.75]) k.rod('#ffffff', [s * 0.4, 2.2, -0.2], [s * Math.sin(j) * 5, 3.2 + Math.cos(j) * 2.4, -0.5], 0.05, 4);
    k.rbox('#ff8a3d', 0, -0.15, 0, 1.4, 0.25, 3.6);
  },
  ufo(k) {
    k.add(lathe('ufo', [[0, -1.2], [1.6, -1.1], [3.4, -0.5], [3.5, -0.3], [1.8, 0.05], [0, 0.05]], 24), '#c9d2e8', 0, 0, 0, 1, 1, 1, 0, 0, 0, '#6a6f9a');
    for (let i = 0; i < 10; i++) { const a = i * 0.628; k.lo(i % 2 ? '#7CF5c8' : '#ffe14d', Math.cos(a) * 3.45, -0.4, Math.sin(a) * 3.45, 0.4); }
    k.ball('#7CF5c8', 0, -1.2, 0, 2, 0.6, 2);
    // a small passenger waving from the rim
    k.ball('#7be36a', 2.3, 0.5, 0.8, 0.9, 1, 0.9);
    for (const s of [-1, 1]) k.lo(INK, 2.3 + s * 0.2, 0.6, 1.22, 0.22, 0.32, 0.1);
  },
  eagle(k) {
    k.ball('#8a5530', 0, -1.1, 0, 2.4, 2.1, 4.6, 0, 0, 0, '#5a3520');
    k.ball('#ffffff', 0, -0.5, -2.6, 1.7, 1.6, 1.8);
    k.cone('#ffc21a', 0, -0.7, -3.8, 0.7, 1.1, 0.7, 8, -HALF - 0.2);
    for (const s of [-1, 1]) {
      k.lo(INK, s * 0.7, -0.3, -3.0, 0.25);
      k.box(INK, s * 0.72, -0.08, -3.05, 0.1, 0.1, 0.5, 0.4);
      for (let i = 0; i < 5; i++) k.rbox(i > 2 ? '#5a3520' : '#8a5530', s * (1.8 + i * 0.95), -0.6 + i * 0.28, 0.1 + i * 0.12, 1.5, 0.3, 2.4 - i * 0.25, 0, 0, s * 0.28);
    }
    k.box('#ffffff', 0, -1, 2.9, 1.8, 0.25, 1.8);
  },
  rocketpig(k) {
    k.ball('#ffa8c5', 0, -1.5, 0, 3.4, 3.1, 4.6, 0, 0, 0, '#f0809f');
    k.cyl('#ff8fb0', 0, -1.5, -2.4, 1.3, 0.6, 1.0, 1, 14, HALF);
    for (const s of [-1, 1]) {
      k.lo(INK, s * 0.25, -1.5, -2.72, 0.2, 0.3, 0.1); k.lo(INK, s * 0.75, -0.8, -1.95, 0.3);
      k.cone('#ff8fb0', s * 0.9, -0.1, -1.4, 0.8, 0.9, 0.5, 6, -0.4, 0, -s * 0.4);
      for (const z of [-1.1, 1.1]) k.cyl('#f0809f', s * 0.9, -3, z, 0.7, 1, 0.7);
      k.cyl('#e8e8f0', s * 1.9, -1.5, 0.4, 1, 3.4, 1, 1, 12, HALF);
      k.cone('#ff4b3e', s * 1.9, -1.5, -1.8, 1, 1.1, 1, 12, -HALF);
      k.cone('#ffd23f', s * 1.9, -1.5, 3.0, 0.9, 2, 0.9, 10, HALF, 0, 0, '#ff5a1a');
    }
    k.add(G.torus(0.12, PI * 1.6, 6, 10), '#f0809f', 0, -1.2, 2.35, 0.6, 0.6, 0.6);
  },
  satellite(k) {
    k.rbox('#ffc21a', 0, -1.1, 0, 2.4, 2.2, 2.4, 0, 0, 0, '#c98200');
    for (const s of [-1, 1]) {
      k.box('#aaaabb', s * 1.7, -1.1, 0, 1.2, 0.15, 0.15);
      k.box('#2f55c8', s * 4.2, -1.1, 0, 4, 0.12, 2.4, 0.3);
      for (let i = 0; i < 4; i++) k.box('#9fc0ff', s * (2.7 + i), -1.03, 0, 0.05, 0.14, 2.42, 0.3);
    }
    k.add(G.dome(14, 5), '#ffffff', 0, -2.3, 0, 2, 1.4, 2, PI);
    face(k, 0, -0.9, 1.22, 1.1);
  },
  pigeon(k) {
    k.ball('#9aa3b8', 0, 2.9, 0, 0.9, 0.9, 1.4);
    k.ball('#7d86a0', 0, 3.4, -0.6, 0.65);
    k.ball('#58b89a', 0, 3.1, -0.45, 0.75, 0.5, 0.7);
    k.cone('#ffb000', 0, 3.35, -1.05, 0.18, 0.35, 0.18, 6, -HALF);
    for (const s of [-1, 1]) { k.lo('#ffffff', s * 0.27, 3.5, -0.75, 0.2); k.ball('#b8c0d2', s * 0.9, 3.2, 0, 1.5, 0.15, 0.8, 0, 0, s * 0.5); k.add(G.cyl(1, 4), '#ff8a7a', s * 0.2, 2.3, 0, 0.06, 0.7, 0.06); }
  },
};
// Where the helper holds the racer: offset and whether it sits above.
export const helperMesh = kind => mesh('h:' + kind, HELPER_MODELS[kind]);

// ------------------------------------------------------------------ rides (racer sits at y≈0.6)
export const RIDES = {
  mower(k) {
    k.rbox('#e8433a', 0, 0.55, 0, 1.5, 0.6, 2.4);
    k.rbox('#e8433a', 0, 1.0, -0.8, 1.1, 0.6, 1.0);
    k.rbox('#3ecf5a', 0, 0.3, 0, 1.9, 0.25, 1.6);
    k.rbox(INK, 0, 0.95, 0.5, 0.9, 0.25, 0.8); k.rbox(INK, 0, 1.4, 0.95, 0.9, 0.9, 0.2);
    k.cyl(INK, 0, 1.4, -0.3, 0.08, 0.8, 0.08, 1, 6, 0.5);
    k.add(G.torus(0.08), INK, 0, 1.75, -0.12, 0.6, 0.6, 0.6, 1.0);
    for (const s of [-1, 1]) { k.cyl(INK, s * 0.85, 0.42, 0.7, 0.85, 0.35, 0.85, 1, 12, 0, 0, HALF); k.cyl(INK, s * 0.75, 0.28, -0.9, 0.56, 0.3, 0.56, 1, 12, 0, 0, HALF); k.cyl('#ffd23f', s * 1.03, 0.42, 0.7, 0.4, 0.05, 0.4, 1, 8, 0, 0, HALF); }
  },
  chairride(k) {
    k.rbox('#2f80ff', 0, 0.75, 0, 1.3, 0.3, 1.3);
    k.rbox('#2f80ff', 0, 1.55, 0.65, 1.3, 1.5, 0.25, 0.1);
    k.cyl('#888899', 0, 0.45, 0, 0.18, 0.6);
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.box('#555566', Math.cos(a) * 0.4, 0.2, Math.sin(a) * 0.4, 0.9, 0.1, 0.14, 0, -a); k.lo(INK, Math.cos(a) * 0.8, 0.12, Math.sin(a) * 0.8, 0.25); }
    // strapped-on fire extinguisher rocket
    k.cyl('#ff3b30', 0, 1.2, 1.05, 0.5, 1.3, 0.5, 1, 12, HALF);
    k.cone('#ffffff', 0, 1.2, 2.1, 0.7, 1.0, 0.7, 10, -HALF);
  },
  jetski(k) {
    k.ball('#ffcc00', 0, 0.5, 0, 1.5, 0.9, 3.6, 0, 0, 0, '#ff7a00');
    k.ball('#ffffff', 0, 0.35, 0.1, 1.56, 0.5, 3.5);
    k.rbox('#7c5cff', 0, 1.0, -0.7, 0.8, 0.6, 1.0, 0.4);
    k.rbox(INK, 0, 0.95, 0.4, 0.7, 0.3, 1.4);
    k.box(INK, 0, 1.45, -0.45, 1.4, 0.1, 0.1);
    k.box('#ff4b6e', 0, 0.62, 0, 1.53, 0.12, 2);
  },
  rocketcar(k) {
    k.cyl('#f4f4ff', 0, 0.75, 0, 1.4, 3.0, 1.2, 1, 14, HALF, 0, 0, '#c9c9e0');
    k.cone('#ff4b3e', 0, 0.75, -2.2, 1.4, 1.5, 1.2, 14, -HALF);
    for (const s of [-1, 1]) k.box('#ff4b3e', s * 0.95, 0.6, 1.0, 0.9, 0.1, 1.0, 0, s * 0.3, 0);
    k.box('#ff4b3e', 0, 1.6, 1.1, 0.1, 0.9, 0.9);
    k.cyl('#555566', 0, 0.75, 1.65, 0.9, 0.5, 0.9, 1.3, 12, HALF);
    for (const s of [-1, 1]) for (const z of [-0.9, 0.9]) k.cyl(INK, s * 0.7, 0.3, z, 0.6, 0.3, 0.6, 1, 10, 0, 0, HALF);
  },
};

// ------------------------------------------------------------------ hazards. Cold purples and slate mean "avoid".
const HAZ = '#5b4a8a', HAZ2 = '#3a2d63', WARN = '#ff3d6e';
export const BLOCKS = {
  bins(k) {
    for (const [x, z, c, h] of [[-0.7, 0, '#4a5a8a', 2.3], [0.75, 0.2, '#5b4a8a', 2.6]]) {
      k.add(G.cyl(1.18, 4), c, x, h / 2, z, 1.6, h, 1.6, 0, PI / 4, 0, HAZ2);
      k.rbox(HAZ2, x, h + 0.08, z, 1.55, 0.25, 1.6);
      k.box(WARN, x, h * 0.62, z + 0.66, 1.0, 0.3, 0.05);
      for (const s of [-1, 1]) k.cyl(INK, x + s * 0.6, 0.25, z + 0.5, 0.5, 0.2, 0.5, 1, 10, 0, 0, HALF);
    }
    k.ball('#2c2540', 0, 2.9, 0, 1.3, 1.0, 1.1); k.cone('#2c2540', 0, 3.5, 0, 0.4, 0.5);
  },
  cabinet(k) {
    for (const [x, h, z] of [[-0.72, 3.4, 0], [0.72, 2.7, 0.15]]) {
      k.rbox('#7a76a8', x, h / 2, z, 1.4, h, 1.3, 0, 0, 0, HAZ2);
      for (let i = 0; i < Math.floor(h / 0.8); i++) { k.box('#9a96c8', x, 0.5 + i * 0.82, z + 0.66, 1.15, 0.66, 0.06); k.box(INK, x, 0.55 + i * 0.82, z + 0.72, 0.5, 0.1, 0.08); k.box('#ffffff', x, 0.72 + i * 0.82, z + 0.7, 0.36, 0.14, 0.03); }
    }
    k.box('#9a96c8', -0.72, 2.14, 1.0, 1.1, 0.6, 0.8); k.box('#fff7d6', -0.72, 2.5, 1.0, 0.9, 0.3, 0.6);
    k.box(WARN, 0.72, 2.85, 0.15, 1.0, 0.3, 0.9, 0, 0.3);
  },
  kiosk(k) { // stacked rental lockers
    k.rbox(HAZ, 0, 1.5, 0, 2.8, 3, 1.6, 0, 0, 0, HAZ2);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { k.box(j === 1 && i === 1 ? WARN : '#8478b8', (i - 1) * 0.88, 0.55 + j * 0.95, 0.81, 0.76, 0.82, 0.06); k.box(INK, (i - 1) * 0.88 + 0.25, 0.55 + j * 0.95, 0.86, 0.08, 0.2, 0.05); }
    for (let i = 0; i < 6; i++) k.box(i % 2 ? '#ffffff' : HAZ2, -1.25 + i * 0.5, 3.15, 0.3, 0.5, 0.2, 2.2, 0.2);
  },
  mesaRock(k) {
    k.add(G.cyl(0.7, 7), '#7a4a6a', 0, 1.3, 0, 3, 2.6, 2.4, 0, 0.3, 0, '#4a2a4a');
    k.add(G.cyl(0.6, 6), '#8f5a78', 0.2, 3.0, 0, 2, 1.2, 1.7, 0, 1, 0.08, '#6a3a5a');
    k.add(G.ico(0), '#6a3a5a', -1.1, 0.5, 0.7, 1.3, 1.1, 1.2);
    k.box(WARN, 0, 1.5, 1.12, 1.6, 0.35, 0.1, -0.15, 0, 0.5); k.box(WARN, 0, 1.5, 1.14, 1.6, 0.35, 0.1, -0.15, 0, -0.5);
  },
};

export const CROSSERS = {
  sprinkler(k) { // a runaway garden sprinkler bot
    k.rbox(HAZ, 0, 0.6, 0, 1.8, 0.8, 1.4, 0, 0, 0, HAZ2);
    for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) k.cyl(INK, s * 0.9, 0.35, z, 0.7, 0.3, 0.7, 1, 10, 0, 0, HALF);
    k.cyl('#aab', 0, 1.3, 0, 0.25, 0.8); k.box(WARN, 0, 1.75, 0, 1.8, 0.2, 0.25);
    for (let i = 0; i < 8; i++) { const a = i * 0.785; k.lo('#8fdcff', Math.cos(a) * 1.1, 2.1 + (i % 2) * 0.4, Math.sin(a) * 1.1, 0.28); }
    eyes(k, 0, 0.68, 0.72, 0.9, 0.4, true);
  },
  cart(k) { // mail trolley
    k.box('#c9c2e8', 0, 1.0, 0, 2.0, 1.0, 1.2, 0, 0, 0, HAZ);
    for (let i = 0; i < 9; i++) k.box(i % 3 ? '#ffffff' : '#ffe9a8', -0.7 + (i % 5) * 0.35, 1.65 + (i % 2) * 0.2 + (i > 4 ? 0.3 : 0), (i % 3 - 1) * 0.25, 0.6, 0.5, 0.06, 0.2 * (i % 3), i, 0.3 * (i % 2));
    for (const s of [-1, 1]) { k.box('#555566', s * 1.05, 1.0, 0, 0.1, 1.6, 0.1); for (const z of [-0.45, 0.45]) k.lo(INK, s * 0.8, 0.22, z, 0.44); }
    k.box(WARN, 0, 1.0, 0.61, 2.0, 0.25, 0.04);
    eyes(k, 0, 1.05, 0.66, 0.9, 0.45, true);
  },
  crab(k) {
    k.ball('#ff5a4a', 0, 0.95, 0, 2.2, 1.3, 1.5, 0, 0, 0, '#c02a3a');
    for (const s of [-1, 1]) {
      k.cyl('#ff5a4a', s * 0.4, 1.75, 0.3, 0.15, 0.6);
      k.ball('#ffffff', s * 0.4, 2.1, 0.35, 0.5); k.lo(INK, s * 0.4, 2.1, 0.58, 0.25);
      k.ball('#ff5a4a', s * 1.5, 1.6, 0.3, 0.9, 1.0, 0.6, 0, 0, s * 0.4, '#c02a3a');
      k.cone('#ff5a4a', s * 1.55, 2.3, 0.3, 0.5, 0.7, 0.4);
      k.box('#c02a3a', s * 1.15, 1.15, 0.2, 0.7, 0.25, 0.25, 0, 0, s * 0.7);
      for (let i = 0; i < 3; i++) k.box('#c02a3a', s * 1.05, 0.4, -0.4 + i * 0.4, 0.18, 0.9, 0.18, 0, 0, s * 0.6);
    }
    k.box(INK, 0, 0.8, 0.74, 0.6, 0.1, 0.05);
  },
  tumble(k) { // a tumbleweed of red tape
    for (let i = 0; i < 9; i++) k.add(G.torus(0.035, PI * 2, 4, 18), i % 3 ? '#c9a36a' : '#e8323a', 0, 1.15, 0, 2.2 - (i % 3) * 0.3, 2.2 - (i % 2) * 0.3, 2, i * 0.7, i * 1.3, i * 0.4);
    k.add(G.ico(1), '#a8824a', 0, 1.15, 0, 1.1);
    for (let i = 0; i < 4; i++) k.box('#ffffff', Math.cos(i * 1.6) * 0.9, 1.15 + Math.sin(i * 1.6) * 0.9, 0.3, 0.5, 0.6, 0.04, i, i * 2, 0);
  },
};

export const ROLLERS = { // centred on origin so they can spin
  alarm(k) { // a rolling alarm clock the size of a car
    k.cyl('#e8323a', 0, 0, 0, 2.2, 1.0, 2.2, 1, 18, 0, 0, HALF);
    for (const s of [-1, 1]) { k.cyl('#fff7e6', s * 0.51, 0, 0, 1.8, 0.04, 1.8, 1, 18, 0, 0, HALF); k.box(INK, s * 0.55, 0.25, 0, 0.04, 0.6, 0.1); k.box(INK, s * 0.55, 0, 0.2, 0.04, 0.1, 0.45); }
    for (const d of [-1, 1]) { k.ball('#ffc21a', 0, 1.15, d * 0.6, 0.8, 0.7, 0.8); k.box(INK, 0, -1.15, d * 0.5, 0.3, 0.4, 0.2); }
  },
  emails(k) {
    k.add(G.ico(1), '#d8d4f0', 0, 0, 0, 2.1, 2.1, 2.1, 0, 0, 0, '#9a96c8');
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, y = 1 - (i / 11) * 2, r = Math.sqrt(1 - y * y);
      k.at(Math.cos(a) * r, y, Math.sin(a) * r, -a + HALF, 1, -Math.asin(y));
      k.box('#ffffff', 0, 0, 0, 0.95, 0.65, 0.08); k.box(WARN, 0.3, 0.2, 0.05, 0.25, 0.25, 0.06);
      k.box('#9a96c8', 0, 0.08, 0.05, 0.7, 0.05, 0.04, 0, 0, 0.5); k.box('#9a96c8', 0, 0.08, 0.05, 0.7, 0.05, 0.04, 0, 0, -0.5);
      k.end();
    }
  },
  beachball(k) {
    const cs = ['#ff4b3e', '#ffffff', '#2f80ff', '#ffffff', '#ffc21a', '#ffffff'];
    cs.forEach((c, i) => k.add(G.custom('seg' + i, () => new THREE.SphereGeometry(0.5, 4, 10, (i * PI) / 3, PI / 3)), c, 0, 0, 0, 2.4, 2.4, 2.4, 0, 0, 0, shade(c, 0.8)));
  },
  boulder(k) {
    k.add(G.custom('dodec', () => { const g = new THREE.DodecahedronGeometry(0.5, 1); g.computeVertexNormals(); return g; }), '#9a6a7a', 0, 0, 0, 2.5, 2.4, 2.5, 0, 0, 0, '#5a3a5a');
    k.add(G.torus(0.05, PI * 2, 4, 16), WARN, 0, 0, 0, 2.45, 2.45, 3, 0.4, 0.3, 0);
    k.add(G.torus(0.05, PI * 2, 4, 16), '#ffd23f', 0, 0, 0, 2.45, 2.45, 3, 1.9, 0.8, 0);
  },
};

// Hurdles span `w` metres.
export function hurdleGeo(kind, w) {
  return geo(`hurdle:${kind}:${w}`, k => {
    const n = Math.max(2, Math.round(w / 3.2));
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + (i * w) / n;
      if (kind === 'hose' || kind === 'net') { k.cone('#ff7a1a', x, 0.5, 0, 0.7, 1.0, 0.7, 10); k.cyl('#ffffff', x, 0.55, 0, 0.42, 0.18, 0.42, 0.85, 10); k.box('#ff7a1a', x, 0.05, 0, 0.8, 0.1, 0.8); }
      else { k.rbox(HAZ2, x, 0.5, 0, 0.3, 1.0, 0.4); k.box(HAZ2, x, 0.05, 0, 0.5, 0.1, 1.0); }
    }
    const segs = Math.round(w / 0.8);
    for (let i = 0; i < segs; i++) {
      const x = -w / 2 + (i + 0.5) * (w / segs);
      const c = kind === 'hose' ? (i % 2 ? '#3ecf5a' : '#2aa84a') : kind === 'net' ? '#ffffff' : kind === 'cable' ? (i % 2 ? '#ffcc00' : INK) : (i % 2 ? '#ff5a36' : '#ffffff');
      if (kind === 'net') { k.box(c, x, 0.95, 0, w / segs, 0.14, 0.1); k.box('#3a2d63', x, 0.6, 0, w / segs, 0.05, 0.05); k.box('#3a2d63', x, 0.35, 0, w / segs, 0.05, 0.05); k.box('#3a2d63', x, 0.62, 0, 0.05, 0.65, 0.05); }
      else if (kind === 'pipe') k.cyl(c, x, 0.7, 0, 0.5, w / segs, 0.5, 1, 10, 0, 0, HALF);
      else k.box(c, x, 0.78, 0, w / segs + 0.01, kind === 'cable' ? 0.36 : 0.26, 0.22);
    }
  });
}

// A dithering clerk: a worried stack of paperwork on legs. Faces +Z.
export const clerkGeo = v => geo('clerk' + v, k => {
  const ties = ['#e8323a', '#2f80ff', '#18b5a4'];
  for (const s of [-1, 1]) { k.box(INK, s * 0.2, 0.25, 0, 0.12, 0.5, 0.12); k.rbox(INK, s * 0.22, 0.07, 0.08, 0.26, 0.14, 0.4); k.box(INK, s * 0.55, 1.15, 0.1, 0.1, 0.6, 0.1, 0, 0, s * 0.5); k.lo('#ffffff', s * 0.68, 1.42, 0.12, 0.2); }
  if (v === 1) { // clipboard
    k.rbox('#c98a4a', 0, 1.2, 0, 1.0, 1.4, 0.16); k.box('#ffffff', 0, 1.15, 0.09, 0.82, 1.15, 0.03); k.rbox('#aab0c0', 0, 1.85, 0.1, 0.45, 0.2, 0.12);
    for (let i = 0; i < 3; i++) k.box('#9a96c8', 0.05, 0.75 + i * 0.14, 0.11, 0.55, 0.04, 0.02);
    eyes(k, 0, 1.42, 0.14, 0.75, 0.3, true);
  } else {
    for (let i = 0; i < 7; i++) k.box(i === 3 ? '#ffe14d' : i === 5 ? '#ffb3cf' : '#fbf8ee', ((i * 7) % 3 - 1) * 0.04, 0.58 + i * 0.17, 0, 0.95, 0.16, 0.7, 0, ((i * 5) % 3 - 1) * 0.08, 0, '#d8d2c0');
    k.box(v === 2 ? '#7c5cff' : '#e8e2d0', 0, 1.78, 0, 1.0, 0.1, 0.74);
    eyes(k, 0, 1.35, 0.38, 0.8, 0.3, true);
    k.add(prism([[-0.08, 0], [0.08, 0], [0.12, -0.4], [0, -0.52], [-0.12, -0.4]], 0.04), ties[v], 0, 1.08, 0.38);
    k.add(G.torus(0.1, PI, 4, 8), INK, 0, 1.08, 0.38, 0.2, 0.14, 0.3);
  }
});

export const stampGeo = () => geo('stamp', k => {
  k.rbox('#e8323a', 0, 0.25, 0, 3.6, 0.5, 3.6, 0, 0, 0, '#a81828');
  k.rbox('#b9783a', 0, 0.95, 0, 3.8, 1.0, 3.8, 0, 0, 0, '#8a5228');
  k.cyl('#8a5228', 0, 2.4, 0, 1.3, 2.2, 1.3, 0.7, 12);
  k.ball('#5b4a8a', 0, 4.0, 0, 2.4, 1.9, 2.4, 0, 0, 0, HAZ2);
  eyes(k, 0, 4.1, 1.12, 1.5, 0.32, false);
  for (const s of [-1, 1]) k.box(INK, s * 0.5, 4.6, 1.1, 0.7, 0.14, 0.1, 0, 0, s * 0.45);
});

export const buttonGeo = () => geo('buttonbase', k => {
  k.cyl('#ffcc00', 0, 0.3, 0, 3.0, 0.6, 3.0, 0.9, 20, 0, 0, 0, '#d89a00');
  for (let i = 0; i < 10; i++) { const a = i * 0.628; k.box(INK, Math.cos(a) * 1.43, 0.3, Math.sin(a) * 1.43, 0.4, 0.5, 0.1, 0, -a + HALF, 0.5); }
  k.cyl('#888899', 0, 0.65, 0, 2.3, 0.15, 2.3, 1, 20);
});
export const buttonTopGeo = () => geo('buttontop', k => { k.cyl('#ff2a3a', 0, 0.15, 0, 1.9, 0.4, 1.9, 1, 20); k.add(G.dome(20, 8), '#ff5a5a', 0, 0.33, 0, 1.9, 1.1, 1.9, 0, 0, 0, '#e8102a'); k.lo('#ffd0d0', -0.4, 0.72, 0.35, 0.4, 0.15, 0.25); });

// ------------------------------------------------------------------ Iffy, the cloud of second thoughts
export function iffyParts() {
  const body = geo('iffy', k => {
    const puff = (x, y, z, r) => k.add(G.ball(14, 10), '#c4c8e8', x, y, z, r, r * 0.92, r * 0.9, 0, 0, 0, '#7d7fb0');
    puff(0, 0, 0, 2.0); puff(-1.05, -0.2, 0, 1.5); puff(1.05, -0.2, 0, 1.5); puff(-0.5, 0.65, -0.1, 1.4); puff(0.55, 0.6, 0, 1.3); puff(0, -0.5, 0.1, 1.6);
    puff(-1.6, -0.5, 0.1, 0.9); puff(1.6, -0.5, 0.1, 0.9);
    // necktie
    k.add(prism([[-0.16, 0], [0.16, 0], [0.1, -0.15], [0.24, -0.85], [0, -1.1], [-0.24, -0.85], [-0.1, -0.15]], 0.08), '#e8323a', 0, -0.95, 0.62, 1, 1, 1, 0.1);
    for (const s of [-1, 1]) {
      k.ball('#ffffff', s * 0.4, 0.12, 0.82, 0.62, 0.7, 0.3, 0, 0, 0, '#e0e0f0');
      k.add(G.torus(0.045, PI * 2, 6, 20), INK, s * 0.4, 0.12, 0.98, 0.78, 0.78, 1);
    }
    k.box(INK, 0, 0.16, 0.98, 0.2, 0.06, 0.06);
  });
  const pupils = geo('iffyP', k => { for (const s of [-1, 1]) { k.ball(INK, s * 0.4, 0.1, 0.97, 0.26, 0.32, 0.12); k.lo('#ffffff', s * 0.4 + 0.05, 0.18, 1.03, 0.09); } });
  const brow = geo('iffyB', k => k.rbox(INK, 0, 0, 0, 0.6, 0.13, 0.12));
  const mouth = geo('iffyM', k => k.add(G.torus(0.09, PI, 6, 12), INK, 0, -0.2, 0, 0.6, 0.5, 0.6));
  const oh = geo('iffyO', k => k.ball('#4a1838', 0, 0, 0, 0.42, 0.5, 0.2));
  return { body, pupils, brow, mouth, oh };
}

export class Iffy {
  constructor() {
    const P = iffyParts(), m = g => new THREE.Mesh(g, toon());
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    this.pupils = m(P.pupils); this.bl = m(P.brow); this.br = m(P.brow); this.mouth = m(P.mouth); this.oh = m(P.oh);
    this.bl.position.set(-0.42, 0.66, 0.9); this.br.position.set(0.42, 0.66, 0.9);
    this.mouth.position.set(0, -0.42, 0.93); this.oh.position.set(0, -0.5, 0.9);
    this.sweat = m(geo('sweat', k => { k.ball('#7fd8ff', 0, 0, 0, 0.3, 0.36, 0.3); k.cone('#7fd8ff', 0, 0.25, 0, 0.24, 0.3); }));
    this.inner.add(m(P.body), this.pupils, this.bl, this.br, this.mouth, this.oh, this.sweat);
    this.mood = 'worry'; this.t = 0; this.talk = 0;
  }
  update(dt, lookX = 0) {
    const t = this.t += dt, M = this.mood;
    this.talk = Math.max(0, this.talk - dt);
    const shake = M === 'shock' || M === 'angry' ? Math.sin(t * 50) * 0.04 : 0;
    this.inner.position.set(shake, Math.sin(t * 2.2) * 0.12, 0);
    const br = 1 + Math.sin(t * 3) * 0.025 + (this.talk > 0 ? Math.sin(t * 22) * 0.03 : 0);
    this.inner.scale.set(br, 2 - br, 1);
    const tilt = { worry: 0.4, shock: 0.15, smug: -0.15, angry: -0.5, happy: 0.2 }[M] ?? 0.3;
    const lift = M === 'shock' ? 0.18 : 0;
    this.bl.rotation.z = tilt; this.br.rotation.z = -tilt + (M === 'smug' ? 0.5 : 0);
    this.bl.position.y = this.br.position.y = 0.66 + lift - (M === 'angry' ? 0.1 : 0);
    const open = M === 'shock' || (this.talk > 0 && Math.sin(t * 20) > -0.2);
    this.oh.visible = open; this.mouth.visible = !open;
    this.oh.scale.setScalar(M === 'shock' ? 1.4 : 0.7 + Math.sin(t * 31) * 0.2);
    const smile = M === 'happy' || M === 'smug';
    this.mouth.rotation.z = smile ? PI : 0; this.mouth.position.y = smile ? -0.62 : -0.45;
    this.pupils.position.x = clampN(lookX, 0.1) + (M === 'worry' ? Math.sin(t * 5) * 0.05 : 0);
    this.sweat.visible = M === 'worry' || M === 'shock';
    const f = (t * 0.9) % 1; this.sweat.position.set(1.15, 0.7 - f * 0.7, 0.75); this.sweat.scale.setScalar(1 - f * 0.5);
  }
}
const clampN = (v, m) => Math.max(-m, Math.min(m, v));
