// Biome palettes, lighting and the props that dress each verge.
import { G, blend, shade } from './kit.js';

export const LOOKS = [
  { // meadow
    grass: [0x86c95a, 0x7cc152], edge: 0x5c9e48, dirt: 0x8a5e40, road: 0x62667a, line: 0xf4f1e8, kerb: 0xe2dccb,
    water: 0x4cc6d8, deep: 0x1f86c0, foam: 0xf0fdff, sand: 0xe6d6a0, bed: 0x9a8c80,
    sky: 0x4aa8f0, fog: 0xcfeaf5, sun: 0xfff0d8, sunI: 2.7, hemi: [0xcfe6ff, 0x7a8a6a], hemiI: 1.35, rim: [0.2, 0.22, 0.2],
    sunDir: [-0.6, 1, 0.5], glow: 0.5, night: 0, flowers: [0xffffff, 0xffd21f, 0xff7ab0, 0xb48aff],
  },
  { // autumn
    grass: [0xa8b85a, 0x9fb052], edge: 0x7f9448, dirt: 0x6e4630, road: 0x5f5a66, line: 0xf8e8c8, kerb: 0xcfc0a8,
    water: 0x4aa0a0, deep: 0x24607e, foam: 0xfff4e0, sand: 0xb89a78, bed: 0x85705f,
    sky: 0x8ab8e8, fog: 0xf4d8b8, sun: 0xffe0b8, sunI: 2.7, hemi: [0xd8e4ff, 0x8a7058], hemiI: 1.6, rim: [0.34, 0.2, 0.1],
    sunDir: [0.75, 0.8, 0.4], glow: 0.6, night: 0, flowers: [0xe8542a, 0xff9a2a, 0xb8322a, 0xffc23a],
  },
  { // city
    grass: [0x7a7aa6, 0x73739e], edge: 0x55557e, dirt: 0x3a3a60, road: 0x3a3c58, line: 0xd8dcff, kerb: 0xa8acd0,
    water: 0x2a7ab0, deep: 0x1a2a6a, foam: 0x8ae8ff, sand: 0x555a88, bed: 0x44445e,
    sky: 0x0c0a28, fog: 0x3a2a68, sun: 0xc0c8ff, sunI: 1.7, hemi: [0xb0a8ff, 0x6a4a78], hemiI: 2.0, rim: [0.35, 0.3, 0.7],
    sunDir: [-0.45, 1, 0.5], glow: 1.5, night: 1, flowers: [0xff3d9a, 0x22e0ff, 0xffe23d, 0x9a5cff],
  },
  { // snow
    grass: [0xe6eef8, 0xdde7f4], edge: 0xb4c8e4, dirt: 0x6a7a9a, road: 0x56607a, line: 0xffe08a, kerb: 0xf4f8ff,
    water: 0x3f9ccc, deep: 0x1c5494, foam: 0xffffff, sand: 0xa8c4e4, bed: 0x70788e,
    sky: 0x6a9ae0, fog: 0xd4e2f6, sun: 0xffe8d8, sunI: 2.1, hemi: [0xb8ccff, 0x7080b8], hemiI: 1.35, rim: [0.2, 0.26, 0.4],
    sunDir: [0.7, 0.8, 0.45], glow: 0.7, night: 0, flowers: [0xff4a5a, 0x4aa8ff, 0xffffff, 0xffc23a],
  },
  { // dunes
    grass: [0xf0d09a, 0xeac892], edge: 0xd8a870, dirt: 0xa85a3a, road: 0x6a6070, line: 0xfff0c8, kerb: 0xf8e4c0,
    water: 0x3cd0c0, deep: 0x14909e, foam: 0xf0fff8, sand: 0xf8e6c0, bed: 0xa07a60,
    sky: 0x5ab0e8, fog: 0xf8dcc0, sun: 0xfff0dc, sunI: 2.5, hemi: [0xc8e0ff, 0xc08a68], hemiI: 1.35, rim: [0.3, 0.22, 0.14],
    sunDir: [-0.75, 0.85, 0.4], glow: 0.5, night: 0, flowers: [0xff5a7a, 0xffe23d, 0xff8a2a, 0xffffff],
  },
];

const P = Math.PI;

function roundTree(k, r, leaf, trunk = 0x7a4e2e, s = 1) {
  k.cyl([shade(trunk, 0.7), trunk], 0, 0.6 * s, 0, 0.16 * s, 1.2 * s, 0.7, 7);
  k.limb(trunk, 0, 0.8 * s, 0, 0.35 * s, 1.3 * s, 0.1, 0.08 * s, 0.05 * s, 5);
  k.fx(0, 0.025);
  const c = [shade(leaf, 0.62), blend(leaf, 0xfff2a0, 0.18)];
  const v = r.int(0, 3);
  k.add(G.blob(v), c, 0, 1.75 * s, 0, 0.85 * s, 0.75 * s, 0.85 * s, 0, r() * 6, 0);
  k.add(G.blob(v + 1), c, 0.5 * s, 1.45 * s, 0.2 * s, 0.55 * s, 0.5 * s, 0.55 * s);
  k.add(G.blob(v + 2), c, -0.48 * s, 1.5 * s, -0.1 * s, 0.55 * s, 0.5 * s, 0.55 * s);
  k.add(G.blob(v + 3), c, 0.05 * s, 2.3 * s, -0.1 * s, 0.55 * s, 0.5 * s, 0.55 * s);
  k.fx(0, 0);
}
function pine(k, r, leaf, snow, s = 1) {
  k.cyl(0x6a4430, 0, 0.3 * s, 0, 0.14 * s, 0.6 * s, 0.8, 6);
  k.fx(0, 0.018);
  for (let i = 0; i < 3; i++) {
    const y = (0.95 + i * 0.62) * s, rad = (0.85 - i * 0.2) * s;
    k.cone([shade(leaf, 0.6), leaf], 0, y, 0, rad, 1.1 * s, 8, 0, i, 0);
    if (snow) k.cone(0xffffff, 0, y + 0.2 * s, 0, rad * 0.72, 0.78 * s, 8, 0, i, 0);
  }
  k.fx(0, 0);
}
function cactus(k, r, s = 1) {
  const c = [0x2f7a4a, 0x5fb86a];
  k.add(G.capsule(0.2, 1.0), c, 0, 0.7 * s, 0, s, s, s);
  for (const d of r.chance(0.5) ? [-1, 1] : [1]) {
    const y = r.range(0.5, 0.8) * s;
    k.limb(0x3f9a5a, 0, y, 0, d * 0.42 * s, y, 0, 0.12 * s, 0.12 * s);
    k.add(G.capsule(0.12, 0.35), c, d * 0.42 * s, y + 0.25 * s, 0, s, s, s);
  }
  k.ball(0xff5a8a, 0, 1.42 * s, 0, 0.1 * s, 0.07 * s, 0.1 * s, 0, 0, 0, 0);
}
function palm(k, r, s = 1) {
  let x = 0, y = 0;
  const lean = r.range(-0.3, 0.3);
  for (let i = 0; i < 6; i++) {
    const nx = x + lean * 0.12 * i * s * 0.5, ny = y + 0.42 * s;
    k.limb(i % 2 ? 0xa87a4a : 0x94683c, x, y, 0, nx, ny, 0, 0.15 * s, 0.13 * s, 7);
    x = nx; y = ny;
  }
  k.fx(0, 0.03);
  for (let i = 0; i < 7; i++) {
    k.push(x, y, 0, (i / 7) * P * 2 + r() * 0.3);
    k.ball(0x3fae5a, 0.5 * s, 0.05, 0, 0.6 * s, 0.05, 0.2 * s, 0, 0, -0.25 + (i % 2) * 0.3, 0);
    k.ball(0x2f9a50, 1.05 * s, -0.22 * s, 0, 0.4 * s, 0.04, 0.15 * s, 0, 0, -0.8, 0);
    k.pop();
  }
  k.fx(0, 0);
  for (let i = 0; i < 3; i++) k.ball(0x6a4426, x + Math.cos(i * 2) * 0.15, y - 0.15, Math.sin(i * 2) * 0.15, 0.11, 0.11, 0.11, 0, 0, 0, 0);
}
function rock(k, r, c, s = 1) {
  k.add(G.rock(r.int(1, 5)), [shade(c, 0.7), blend(c, 0xffffff, 0.15)], 0, 0.22 * s, 0, 0.45 * s, 0.36 * s, 0.4 * s, 0, r() * 6, 0);
  k.add(G.rock(r.int(1, 5)), [shade(c, 0.7), c], 0.32 * s, 0.1 * s, 0.18 * s, 0.2 * s, 0.17 * s, 0.2 * s);
}
function bush(k, r, c, s = 1, berries) {
  const g = [shade(c, 0.6), blend(c, 0xffffa0, 0.15)];
  k.add(G.blob(r.int(0, 3)), g, 0, 0.3 * s, 0, 0.42 * s, 0.36 * s, 0.4 * s);
  k.add(G.blob(r.int(0, 3)), g, 0.25 * s, 0.22 * s, 0.12, 0.28 * s, 0.25 * s, 0.28 * s);
  k.add(G.blob(r.int(0, 3)), g, -0.26 * s, 0.2 * s, 0.05, 0.26 * s, 0.23 * s, 0.26 * s);
  if (berries) for (let i = 0; i < 6; i++) { const a = i * 2.4; k.ball(berries, Math.cos(a) * 0.33 * s, (0.3 + (i % 3) * 0.12) * s, Math.sin(a) * 0.3 * s + 0.05, 0.05, 0.05, 0.05, 0, 0, 0, 0); }
}
function lamp(k, h, c, glowC = 0xffd98a) {
  k.cyl(0x2c2f48, 0, h / 2, 0, 0.05, h, 0.8, 6);
  k.cyl(0x2c2f48, 0, 0.1, 0, 0.12, 0.2, 0.8, 8);
  k.box(0x2c2f48, 0, h, 0, 0.5, 0.05, 0.05);
  k.fx(2.2).ball(glowC, 0.25, h - 0.08, 0, 0.11, 0.09, 0.11, 0, 0, 0, 0).fx(0);
}
function building(k, r, w, d, h) {
  const base = r.pick([0x3a3f70, 0x4a3a6a, 0x2f4a6a, 0x54406a, 0x35385a]);
  k.box([shade(base, 0.6), base], 0, h / 2, 0, w, h, d);
  k.box(shade(base, 1.3), 0, h + 0.06, 0, w + 0.12, 0.14, d + 0.12);
  k.box(shade(base, 0.8), w * 0.15, h + 0.35, 0, w * 0.3, 0.5, d * 0.4);
  const neon = r.pick(LOOKS[2].flowers);
  const cols = Math.max(2, Math.floor(w / 0.6)), rows = Math.floor((h - 0.8) / 0.7);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const lit = r.chance(0.55);
    k.fx(lit ? 1.1 : 0);
    const c = lit ? r.pick([0xffd98a, 0xffe9b8, 0x9ae8ff, 0xffb0d8]) : 0x23264a;
    k.box(c, -w / 2 + (i + 0.5) * (w / cols), 1.0 + j * 0.7, d / 2 + 0.01, 0.32, 0.4, 0.02);
    if (i < 3) for (const s of [-1, 1]) k.box(c, s * (w / 2 + 0.01), 1.0 + j * 0.7, -d / 2 + (i + 0.5) * (d / 3), 0.02, 0.4, 0.3);
  }
  k.fx(2);
  k.box(neon, 0, h - 0.12, d / 2 + 0.03, w * 0.9, 0.08, 0.05);
  if (r.chance(0.5)) k.box(neon, (r.chance(0.5) ? 1 : -1) * (w / 2 + 0.08), h * 0.55, d / 2 - 0.2, 0.12, h * 0.4, 0.4);
  // Shopfront.
  k.fx(0.9).box(blend(neon, 0xffffff, 0.5), 0, 0.4, d / 2 + 0.02, w * 0.7, 0.5, 0.03);
  k.fx(0);
  for (let i = 0; i < 5; i++) k.box(i % 2 ? 0xffffff : neon, -w * 0.32 + i * w * 0.16, 0.78, d / 2 + 0.2, w * 0.16, 0.06, 0.45, 0.35);
  return neon;
}
function mushroom(k, s, c = 0xe8402f) {
  k.cyl(0xfff0d8, 0, 0.15 * s, 0, 0.08 * s, 0.3 * s, 0.8, 7);
  k.add(G.hemi(10, 4), c, 0, 0.27 * s, 0, 0.24 * s, 0.2 * s, 0.24 * s);
  for (let i = 0; i < 4; i++) k.ball(0xffffff, Math.cos(i * 1.7) * 0.14 * s, 0.42 * s, Math.sin(i * 1.7) * 0.14 * s, 0.035 * s, 0.02 * s, 0.035 * s, 0, 0, 0, 0);
}
function pumpkin(k, s) {
  for (let i = 0; i < 6; i++) k.ball([0xc85a10, 0xff9a2a], Math.cos(i * 1.047) * 0.13 * s, 0.22 * s, Math.sin(i * 1.047) * 0.13 * s, 0.2 * s, 0.22 * s, 0.2 * s, 0, 0, 0, 0);
  k.cyl(0x5a6a2a, 0, 0.47 * s, 0, 0.04 * s, 0.14 * s, 0.7, 5);
}
function snowman(k) {
  k.ball(0xffffff, 0, 0.28, 0, 0.32); k.ball(0xffffff, 0, 0.68, 0, 0.23); k.ball(0xffffff, 0, 0.98, 0, 0.17);
  k.cone(0xff7a1a, 0, 0.98, 0.22, 0.035, 0.18, 6, P / 2);
  for (const s of [-1, 1]) k.ball(0x222222, s * 0.06, 1.04, 0.15, 0.025, 0.025, 0.025, 0, 0, 0, 0);
  k.add(G.torus(0.3, 5, 12), 0xe8402f, 0, 0.84, 0, 0.17, 0.17, 0.17, P / 2);
  k.cyl(0x2a2a3a, 0, 1.13, 0, 0.2, 0.03); k.cyl(0x2a2a3a, 0, 1.24, 0, 0.12, 0.22);
}

// Obstacles inside the lanes stay below ~1.3 so they never hide a frog for long.
export function obstacle(k, b, r) {
  const q = r();
  k.push(0, 0, 0, r.range(-0.5, 0.5));
  switch (b) {
    case 0:
      if (q < 0.35) bush(k, r, 0x3fae4a, 1.05, r.chance(0.5) ? 0xff4a6a : 0xffffff);
      else if (q < 0.6) rock(k, r, 0xa8a8b0, 1);
      else if (q < 0.8) { k.cyl([0x6a4430, 0x8a5a3a], 0, 0.25, 0, 0.34, 0.5, 0.85, 9); k.cyl(0xe8c08a, 0, 0.505, 0, 0.28, 0.02, 1, 9); k.push(0.3, 0, 0.25); mushroom(k, 0.8); k.pop(); }
      else roundTree(k, r, 0x4fbf4a, 0x7a4e2e, 0.55);
      break;
    case 1:
      if (q < 0.3) { pumpkin(k, 1.15); k.push(0.3, 0, 0.28); pumpkin(k, 0.55); k.pop(); }
      else if (q < 0.55) { k.rbox([0xc8962a, 0xf2cc5a], 0, 0.3, 0, 0.8, 0.6, 0.6, 0.1); for (const s of [-0.2, 0.2]) k.box(0x9a5a2a, s, 0.3, 0, 0.05, 0.62, 0.62); }
      else if (q < 0.75) { mushroom(k, 1.7, 0xd8642a); k.push(0.28, 0, 0.2); mushroom(k, 0.9); k.pop(); }
      else bush(k, r, 0xd8642a, 1.05);
      break;
    case 2:
      if (q < 0.3) { // hydrant
        k.cyl(0xe8402f, 0, 0.3, 0, 0.17, 0.6, 0.9, 10); k.add(G.hemi(10, 4), 0xe8402f, 0, 0.6, 0, 0.17, 0.15, 0.17);
        k.cyl(0xffc21f, 0, 0.4, 0, 0.08, 0.5, 1, 8, 0, 0, P / 2); k.cyl(0xb0b0c0, 0, 0.05, 0, 0.22, 0.1);
      } else if (q < 0.6) { // planter
        k.rbox(0x8a8fb8, 0, 0.22, 0, 0.8, 0.44, 0.8, 0.06, 0, 0, 0, 1);
        k.push(0, 0.35, 0); bush(k, r, 0x2fa88a, 0.85); k.pop();
        k.fx(1.5).box(r.pick(LOOKS[2].flowers), 0, 0.3, 0.405, 0.6, 0.05, 0.02).fx(0);
      } else if (q < 0.8) { // bin
        k.cyl(0x3a8a7a, 0, 0.35, 0, 0.28, 0.7, 1.15, 10); k.cyl(0x2a6a5a, 0, 0.73, 0, 0.35, 0.08, 1, 10);
      } else { // cones pair + crate
        k.rbox(0xc8935a, 0, 0.35, 0, 0.7, 0.7, 0.7, 0.04, 0, 0, 0, 1);
        for (const s of [-1, 1]) k.box(0x8a5a32, 0, 0.35, s * 0.355, 0.8, 0.1, 0.02, 0, 0, 0.78);
      }
      break;
    case 3:
      if (q < 0.3) snowman(k);
      else if (q < 0.6) { rock(k, r, 0x7a8aa8, 1); k.add(G.blob(1), 0xffffff, 0, 0.48, 0, 0.36, 0.14, 0.32); }
      else if (q < 0.8) pine(k, r, 0x2f7a6a, true, 0.55);
      else { k.fx(0.25); for (let i = 0; i < 3; i++) k.cone([0x6ac8f0, 0xd8f8ff], (i - 1) * 0.2, 0.4 - Math.abs(i - 1) * 0.12, (i % 2) * 0.1, 0.18, 0.9 - Math.abs(i - 1) * 0.3, 5, 0, i, (1 - i) * 0.35); k.fx(0); }
      break;
    default:
      if (q < 0.45) cactus(k, r, 0.8);
      else if (q < 0.8) rock(k, r, 0xc8703a, 1.05);
      else { k.ball([0xa8502a, 0xd8784a], 0, 0.3, 0, 0.32, 0.32, 0.32); k.cyl(0xc8683a, 0, 0.65, 0, 0.14, 0.2, 1.3, 10); k.add(G.torus(0.15, 4, 12), 0x3ac0b0, 0, 0.32, 0, 0.32, 0.32, 0.32, P / 2); }
  }
  k.pop();
}

// Bigger dressing outside the field. `far` 0 near the edge .. 1 deep.
export function scenery(k, b, r, far) {
  const q = r();
  let light = 0;
  k.push(0, 0, 0, b === 2 ? 0 : r() * 6.28);
  switch (b) {
    case 0:
      if (far < 0.15 && q < 0.6) bush(k, r, r.pick([0x3fae4a, 0x4cbf5a, 0x36a060]), r.range(0.9, 1.4), r.chance(0.4) ? r.pick(LOOKS[0].flowers) : 0);
      else if (q < 0.62) roundTree(k, r, r.pick([0x3f9e50, 0x5cb04a, 0x2f8a5e, 0x86bf48]), 0x7a4e2e, r.range(0.9, 1.5));
      else if (q < 0.74) roundTree(k, r, 0xffa8c8, 0x7a4e4e, r.range(0.9, 1.2));
      else if (q < 0.9) pine(k, r, 0x2f8f5a, false, r.range(0.9, 1.4));
      else rock(k, r, 0xa8a8b0, r.range(1.2, 2.2));
      break;
    case 1:
      if (far < 0.15 && q < 0.5) { if (r.chance(0.5)) { pumpkin(k, 1); k.push(0.5, 0, 0.2); pumpkin(k, 0.7); k.pop(); } else bush(k, r, 0xc8502a, 1.2); }
      else if (q < 0.75) roundTree(k, r, r.pick([0xe8642a, 0xd8402a, 0xf2a02a, 0xc8323a, 0xe8c03a]), 0x5a3a2a, r.range(0.9, 1.5));
      else pine(k, r, 0x4a7a4a, false, r.range(1, 1.5));
      break;
    case 2:
      if (far < 0.2) {
        if (q < 0.5) { light = r.pick([0xffc870, 0xffc870, 0x9ae8ff]); lamp(k, 2.4, 0, light); }
        else if (q < 0.7) { k.rbox(0x8a8fb8, 0, 0.25, 0, 0.9, 0.5, 0.9, 0.06, 0, 0, 0, 1); k.push(0, 0.4, 0); roundTree(k, r, 0x2fa88a, 0x5a4a5a, 0.7); k.pop(); }
        else { // vending machine
          const c = (light = r.pick(LOOKS[2].flowers));
          k.rbox(c, 0, 0.8, 0, 0.9, 1.6, 0.7, 0.06, 0, 0, 0, 1);
          k.fx(1.2).box(0xdff8ff, -0.08, 0.95, 0.36, 0.55, 0.9, 0.02).fx(0);
          for (let i = 0; i < 6; i++) k.box(LOOKS[2].flowers[i % 4], -0.25 + (i % 3) * 0.17, 0.75 + Math.floor(i / 3) * 0.35, 0.375, 0.1, 0.2, 0.02);
        }
      } else light = building(k, r, r.range(2.2, 3.4), r.range(2, 3), r.range(3, 6) + far * 8);
      break;
    case 3:
      if (far < 0.15 && q < 0.5) { if (r.chance(0.3)) snowman(k); else { k.add(G.blob(r.int(0, 3)), [0xc8dcf0, 0xffffff], 0, 0.1, 0, 0.8, 0.4, 0.6); } }
      else if (q < 0.85) pine(k, r, r.pick([0x2f7a6a, 0x2a6a6a, 0x3a8a6a]), true, r.range(0.9, 1.7));
      else { rock(k, r, 0x7a8aa8, 2.2); k.add(G.blob(2), 0xffffff, 0, 1.0, 0, 0.8, 0.3, 0.7); }
      break;
    default:
      if (far < 0.15 && q < 0.6) { if (r.chance(0.5)) cactus(k, r, 0.8); else rock(k, r, 0xc8703a, 1.1); }
      else if (q < 0.4) cactus(k, r, r.range(1.1, 1.8));
      else if (q < 0.62) palm(k, r, r.range(0.9, 1.3));
      else if (q < 0.8 || far < 0.4) rock(k, r, r.pick([0xc8703a, 0xd8884a]), r.range(1.5, 3));
      else { // mesa
        const h = r.range(3, 7), w = r.range(1.8, 3.2);
        for (let i = 0; i < 4; i++) k.cyl(i % 2 ? 0xd8784a : 0xb85a3a, 0, (i + 0.5) * h / 4, 0, w * (1 - i * 0.1), h / 4, 0.93, 7);
        k.cyl(0xe8a060, 0, h + 0.1, 0, w * 0.68, 0.25, 0.95, 7);
      }
  }
  k.pop();
  return light;
}

// Low ground cover scattered on verges.
export function tuft(k, b, r, x, z) {
  const L = LOOKS[b];
  const q = r();
  if (b === 2) {
    if (q < 0.12) { k.cyl(0x4a4a6a, x, 0.004, z, 0.24, 0.01, 1, 10); k.cyl(0x5e5e80, x, 0.008, z, 0.17, 0.01, 1, 10); }
    else if (q < 0.3) k.add(G.cyl(1, 9), 0x8a90c8, x, 0.004, z, 0.4, 0.006, 0.22, 0, r() * 3, 0);
    return;
  }
  if (b === 3) {
    if (q < 0.6) k.add(G.hemi(7, 3), 0xffffff, x, -0.02, z, r.range(0.15, 0.35), 0.08, r.range(0.12, 0.25));
    return;
  }
  if (q < 0.55) {
    const c = b === 4 ? [0xa89a4a, 0xd8c86a] : b === 1 ? [0x8a7a2a, 0xd8c04a] : [0x3f9a3a, 0x8ad85a];
    k.fx(0, 0.5);
    for (let i = 0; i < 3; i++) k.add(G.cone(3), c, x + (i - 1) * 0.06, 0.09, z + (i % 2) * 0.05, 0.035, 0.2 + (i % 2) * 0.08, 0.035, 0, i, (i - 1) * -0.35);
    k.fx(0, 0);
  } else if (b === 1) {
    for (let i = 0; i < 3; i++) k.add(G.cyl(1, 5), r.pick(L.flowers), x + r.range(-0.2, 0.2), 0.012, z + r.range(-0.2, 0.2), 0.07, 0.01, 0.05, 0, r() * 3, 0);
  } else if (b === 4) {
    k.add(G.rock(r.int(1, 4)), 0xc8885a, x, 0.03, z, 0.09, 0.06, 0.08);
  } else {
    const c = r.pick(L.flowers);
    for (let i = 0; i < 3; i++) {
      const fx = x + r.range(-0.18, 0.18), fz = z + r.range(-0.18, 0.18);
      k.fx(0, 0.4);
      k.add(G.cyl(1, 5), c, fx, 0.13, fz, 0.065, 0.03, 0.065);
      k.add(G.cyl(1, 4), 0xffb000, fx, 0.15, fz, 0.028, 0.02, 0.028);
      k.fx(0, 0);
      k.add(G.cone(3), 0x3f9a3a, fx, 0.06, fz, 0.015, 0.12, 0.015);
    }
  }
}

export function reeds(k, b, r, x, z) {
  if (b === 2 || b === 3) { k.add(G.rock(r.int(1, 4)), b === 3 ? 0xe8f4ff : 0x555a88, x, -0.1, z, 0.25, 0.18, 0.2); return; }
  k.fx(0, 0.12);
  k.swayBase = -0.2;
  for (let i = 0; i < 5; i++) {
    const h = r.range(0.4, 0.8), ox = x + r.range(-0.25, 0.25), oz = z + r.range(-0.1, 0.1);
    k.limb(0x4a8a3a, ox, -0.2, oz, ox + 0.05, h - 0.2, oz, 0.025, 0.015, 4);
    if (i < 2) k.add(G.capsule(0.04, 0.12, 5), 0x7a4a2a, ox + 0.05, h - 0.22, oz, 1, 1, 1);
  }
  k.fx(0, 0);
  k.swayBase = 0;
}
