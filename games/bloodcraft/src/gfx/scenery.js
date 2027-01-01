// Buildings, trees and landmarks of the Vale.
import * as THREE from 'three';
import { Kit, lathe, tube, blob, sphere, box, bevel, slab, cyl, cone, torus, octa, sheet, mix, shade } from './kit.js';
import { rng, ARENA } from '../realm.js';

const PI = Math.PI;
const col0 = (c) => shade(c, 1);
const STONE = 0x6e6470, STONE_D = 0x3a3340, STONE_L = 0x9a8c94, WOOD = 0x4a2e26, WOOD_D = 0x2a1a18, ROOF = 0x5a1c2a, ROOF_L = 0x8e2c38;
const GOLD = 0xd8a048, IRON = 0x2c2a33, GLOW = 0xffa040, BLOOD = 0xff2040;

// pointed gothic arch
function arch(w, h, d = 0.2) {
  const spring = h - w * 0.8, pts = [[-w / 2, 0], [w / 2, 0], [w / 2, spring]];
  for (let i = 1; i <= 5; i++) { const t = i / 5; pts.push([(w / 2) * (1 - t * t * 0.9 - t * 0.1), spring + w * 0.8 * Math.sin(t * PI / 2)]); }
  pts[pts.length - 1][0] = 0;
  for (let i = 4; i >= 0; i--) { const t = i / 5; pts.push([-(w / 2) * (1 - t * t * 0.9 - t * 0.1), spring + w * 0.8 * Math.sin(t * PI / 2)]); }
  return slab(pts, d);
}
const B = (k, w, h, d, x, y, z, c, o = {}) => k.add(o.bevel ? bevel(w, h, d, o.bevel, o.taper) : box(), c, { at: [x, y, z], s: o.bevel ? 1 : [w, h, d], ...o });

function spire(k, x, y, z, r, h, c = ROOF, c2 = ROOF_L, seg = 8) {
  k.add(lathe([[r * 1.15, 0], [r * 0.8, h * 0.18], [r * 0.42, h * 0.5], [r * 0.12, h * 0.85], [0, h]], seg, { flat: true }), c, { at: [x, y, z], c2 });
  k.add(cone(r * 0.07, h * 0.22, 4), GOLD, { at: [x, y + h * 0.93, z] });
  k.add(octa(), GOLD, { at: [x, y + h * 0.98, z], s: r * 0.13 });
}
function windowAt(k, x, y, z, ry, w = 0.9, h = 1.7, c = GLOW) {
  k.push(x, y, z, ry);
  k.add(arch(w + 0.35, h + 0.3, 0.2), WOOD_D, { at: [0, -0.12, 0] });
  k.add(arch(w, h, 0.2), c, { at: [0, 0, 0.06], glow: 1.5, c2: 0xff5a20 });
  B(k, 0.08, h * 0.9, 0.1, 0, h * 0.45, 0.18, WOOD_D); B(k, w, 0.08, 0.1, 0, h * 0.45, 0.18, WOOD_D);
  B(k, w + 0.6, 0.16, 0.45, 0, -0.15, 0.1, STONE_L);
  k.pop();
}
// steep gabled roof, ridge along x
function gable(k, w, d, h, y, c = ROOF, c2 = ROOF_L, wall = 0x8a7078) {
  const o = 0.6, hw = d / 2 + o;
  const prof = [[-hw, -0.3], [-hw * 0.55, h * 0.36], [0, h], [hw * 0.55, h * 0.36], [hw, -0.3], [hw - 0.3, -0.45], [0, h - 0.6], [-hw + 0.3, -0.45]];
  k.add(slab(prof, w + 1.0), c, { at: [0, y, 0], rot: [0, PI / 2, 0], c2, jit: 0.12 });
  k.add(slab([[-d / 2, -0.1], [d / 2, -0.1], [0, h - 0.4]], w - 0.1), wall, { at: [0, y, 0], rot: [0, PI / 2, 0], c2: shade(wall, 0.7) });
  B(k, w + 1.3, 0.3, 0.3, 0, y + h, 0, WOOD_D);
  for (const s of [-1, 1]) k.add(cone(0.16, 1.5, 4), IRON, { at: [s * (w / 2 + 0.6), y + h - 0.1, 0] });
  // shingle rows
  for (let i = 1; i < 4; i++) for (const s of [-1, 1]) {
    const t = i / 4; B(k, w + 1.05, 0.12, 0.5, 0, y + h * t * 0.92 - 0.05, s * hw * (1 - t) * 0.93, shade(c, 0.75), { rot: [s * 0.9, 0, 0] });
  }
}

function house(v) {
  const k = new Kit(), R = rng(v * 31 + 5);
  const w = 7 + (v % 3), d = 6, h1 = 3.4, h2 = 3.2 + (v % 2) * 1.2;
  const plaster = [0xb09a90, 0xa08c98, 0xb8a088, 0x9c8490][v % 4], roof = [ROOF, 0x3c2a48, 0x6a2020, 0x40243a][v % 4];
  B(k, w + 0.4, 1.6, d + 0.4, 0, 0.2, 0, STONE_D, { c2: STONE, bevel: 0.12 });
  B(k, w, h1, d, 0, h1 / 2 + 0.6, 0, STONE_D, { c2: STONE_L, jit: 0.1 });
  for (let i = 0; i < 9; i++) B(k, 0.9 + R() * 0.6, 0.45, 0.2, (R() - 0.5) * (w - 1), 1 + R() * 2.6, d / 2 + 0.02, shade(STONE, 0.8 + R() * 0.5));
  const y2 = h1 + 0.6;
  B(k, w + 0.8, h2, d + 0.8, 0, y2 + h2 / 2, 0, shade(plaster, 0.62), { c2: plaster });
  // timber frame
  for (const sz of [-1, 1]) {
    for (let i = 0; i <= 4; i++) B(k, 0.28, h2, 0.2, -w / 2 - 0.3 + (i * (w + 0.6)) / 4, y2 + h2 / 2, sz * (d / 2 + 0.42), WOOD_D);
    B(k, w + 1.1, 0.35, 0.3, 0, y2, sz * (d / 2 + 0.42), WOOD); B(k, w + 1.1, 0.3, 0.3, 0, y2 + h2, sz * (d / 2 + 0.42), WOOD);
    for (const s of [-1, 1]) B(k, 0.2, 2.2, 0.16, s * (w / 2 - 0.5), y2 + 1, sz * (d / 2 + 0.44), WOOD_D, { rot: [0, 0, s * 0.7] });
  }
  for (const sx of [-1, 1]) { B(k, 0.3, 0.35, d + 1.1, sx * (w / 2 + 0.42), y2, 0, WOOD); for (const sz of [-1, 1]) B(k, 0.4, h2 + 0.2, 0.4, sx * (w / 2 + 0.4), y2 + h2 / 2, sz * (d / 2 + 0.4), WOOD_D); }
  gable(k, w + 0.8, d + 0.8, 4.6, y2 + h2, roof, mix(roof, 0xc05060, 0.45), plaster);
  // door
  k.add(arch(2.0, 3.0, 0.3), STONE_L, { at: [0, 0.5, d / 2] });
  k.add(arch(1.5, 2.6, 0.3), WOOD, { at: [0, 0.5, d / 2 + 0.08], c2: 0x6a4030 });
  B(k, 2.6, 0.5, 1.2, 0, 0.25, d / 2 + 0.6, STONE);
  k.add(sphere(6, 4), GLOW, { at: [1.5, 2.9, d / 2 + 0.4], s: 0.2, glow: 3 });
  B(k, 0.08, 0.5, 0.5, 1.5, 3.25, d / 2 + 0.25, IRON);
  for (const s of [-1, 1]) { windowAt(k, s * w * 0.3, 1.7, d / 2 + 0.02, 0); windowAt(k, s * w * 0.25, y2 + 0.8, d / 2 + 0.42, 0, 1, 1.9); windowAt(k, s * w * 0.25, y2 + 0.8, -d / 2 - 0.42, PI, 1, 1.9); }
  windowAt(k, w / 2 + 0.42, y2 + 0.8, 0, PI / 2); windowAt(k, -w / 2 - 0.42, y2 + 0.8, 0, -PI / 2);
  // dormer or turret
  if (v % 2 === 0) {
    const tx = w / 2 + 0.2, tz = d / 2;
    k.add(cyl(1.5, 1.3, h2 + 3, 8), shade(plaster, 0.6), { at: [tx, y2 + h2 / 2 + 1, tz], c2: plaster });
    k.add(cone(1.5, 2, 8), STONE_D, { at: [tx, y2 - 0.5, tz], rot: [PI, 0, 0] });
    k.add(cyl(1.65, 1.65, 0.35, 8), WOOD_D, { at: [tx, y2 + h2 + 2.4, tz] });
    spire(k, tx, y2 + h2 + 2.5, tz, 1.9, 5.5, roof, mix(roof, 0xc05060, 0.5));
    windowAt(k, tx, y2 + h2 + 0.2, tz + 1.42, 0, 0.6, 1.4);
  } else {
    k.push(0, y2 + h2 + 0.6, d / 2 - 0.6, PI / 2);
    B(k, 2.4, 2, 2.4, 0, 1, 0, plaster); gable(k, 2.6, 2.4, 1.8, 2, roof, mix(roof, 0xc05060, 0.45), plaster);
    k.pop();
    windowAt(k, 0, y2 + h2 + 0.9, d / 2 + 0.62, 0, 0.8, 1.4);
  }
  B(k, 1, 5, 1, -w * 0.28, y2 + h2 + 3, -1.2, STONE_D, { c2: STONE }); B(k, 1.3, 0.4, 1.3, -w * 0.28, y2 + h2 + 5.5, -1.2, STONE_L);
  return k;
}

function chapel() {
  const k = new Kit(), c = 0x5c5262, c2 = 0x8c7c8c;
  B(k, 12, 14, 16, 0, 6, -6, STONE_D, { c2 });
  k.push(0, 0, -6, PI / 2); gable(k, 16, 12, 8, 13, 0x3a2238, 0x7a3050, c); k.pop();
  for (const s of [-1, 1]) {
    B(k, 4.5, 22, 4.5, s * 7, 10, 1, STONE_D, { c2, bevel: 0.2 });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; spire(k, s * 7 + Math.cos(a) * 2.6, 21, 1 + Math.sin(a) * 2.6, 0.6, 4, c, c2, 4); }
    spire(k, s * 7, 21, 1, 2.8, 13, 0x3a2238, 0x8a3050);
    windowAt(k, s * 7, 13, 3.27, 0, 1.2, 4, 0xff4060); windowAt(k, s * 7, 6, 3.27, 0, 1, 3);
    for (let i = 0; i < 3; i++) { B(k, 1.2, 9, 1.6, s * 6.8, 4.5, -3 - i * 4.5, STONE_D, { c2: c, bevel: 0.1, taper: 0.6 }); }
  }
  k.add(arch(5, 8, 0.6), c2, { at: [0, 0, 2.1] }); k.add(arch(3.8, 7, 0.6), 0x3a1418, { at: [0, 0, 2.3], c2: 0x701c28 });
  // rose window
  k.add(cyl(3, 3, 0.4, 20), 0xff3050, { at: [0, 12.5, 2.1], rot: [PI / 2, 0, 0], glow: 1.6 });
  k.add(torus(3.1, 0.35, PI * 2, 6, 24), c2, { at: [0, 12.5, 2.3] });
  k.add(torus(1.2, 0.15, PI * 2, 4, 16), STONE_D, { at: [0, 12.5, 2.35] });
  for (let i = 0; i < 8; i++) B(k, 0.18, 6, 0.2, 0, 12.5, 2.35, STONE_D, { rot: [0, 0, (i * PI) / 8] });
  k.add(slab([[-6, 0], [6, 0], [0, 8]], 1), c, { at: [0, 13, 1.6], c2 });
  return k;
}

function fountain() {
  const k = new Kit();
  k.add(lathe([[3.4, -0.5], [3.4, 0.3], [3.1, 0.4], [3.1, 0.9], [3.3, 1.0], [3.2, 1.2], [2.8, 1.2], [2.7, 0.7]], 8, { flat: true }), STONE_D, { c2: STONE_L });
  k.add(cyl(2.8, 2.8, 0.1, 8), 0xc01030, { at: [0, 0.95, 0], glow: 0.5 });
  k.add(lathe([[0.9, 0.8], [0.5, 1.6], [0.4, 2.4], [1.7, 2.9], [1.8, 3.2], [1.5, 3.2], [0.4, 3.0]], 10), STONE, { c2: STONE_L });
  k.add(cyl(1.55, 1.55, 0.1, 10), 0xe01838, { at: [0, 3.15, 0], glow: 1.1 });
  k.add(lathe([[0.4, 3], [0.25, 4], [0.5, 4.3], [0.2, 4.6]], 8), STONE_L);
  k.add(lathe([[0, 0], [0.45, 0.35], [0.5, 0.7], [0.25, 1.2], [0, 1.7]], 10), BLOOD, { at: [0, 4.9, 0], glow: 1.6, c2: 0xff8090 });
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, x = Math.sin(a), z = Math.cos(a);
    k.add(tube([[x * 1.6, 3.1, z * 1.6, 0.09], [x * 2.1, 2.6, z * 2.1, 0.08], [x * 2.3, 1, z * 2.3, 0.12]], 5, { smooth: 3 }), 0xe01838, { glow: 1.2 }); }
  return k;
}
function lamp() {
  const k = new Kit();
  k.add(lathe([[0.3, 0], [0.25, 0.4], [0.1, 0.7], [0.07, 3.6], [0.14, 3.7]], 6), IRON);
  k.add(tube([[0, 3.5, 0, 0.06], [0.3, 4.0, 0, 0.05], [0.8, 3.9, 0, 0.04]], 4, { smooth: 3 }), IRON);
  k.add(cone(0.3, 0.35, 6), IRON, { at: [0.8, 3.55, 0] });
  k.add(cyl(0.2, 0.13, 0.45, 6), GLOW, { at: [0.8, 3.33, 0], glow: 3.2 });
  return k;
}
function gate() {
  const k = new Kit();
  for (const s of [-1, 1]) {
    B(k, 2.4, 9, 2.4, s * 4.85, 4, 0, STONE_D, { c2: STONE_L, bevel: 0.15, taper: 0.85 });
    spire(k, s * 4.85, 8.5, 0, 1.6, 5, ROOF, ROOF_L, 4);
    k.add(sheet(1.3, 1.3, 3.6, 2, 4, 0, 0.5), 0x8a1024, { at: [s * 4.85, 7, 1.3], c2: 0xc02038, two: true, sway: 0.3 });
    k.add(octa(), GOLD, { at: [s * 4.85, 5.6, 1.36], s: [0.3, 0.45, 0.05] });
    for (let i = 0; i < 4; i++) B(k, 3, 4.5 - i * 0.5, 1.4, s * (7.5 + i * 2.9), 1.8 - i * 0.2, -i * 0.8 - 0.6, STONE_D, { c2: STONE, rot: [0, s * 0.3, 0], jit: 0.15 });
  }
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10, x = -4.5 + 9 * t; pts.push([x, 6.5 + 3.2 * (1 - Math.abs(2 * t - 1) ** 1.6), 0, 0.55]); }
  k.add(tube(pts, 4, { flat: true }), STONE, { c2: STONE_L });
  k.add(octa(), BLOOD, { at: [0, 9.6, 0.5], s: [0.5, 0.8, 0.3], glow: 2.5 });
  return k;
}
function forge() {
  const k = new Kit();
  B(k, 2.6, 1.2, 2, 0, 0.6, -0.6, STONE_D, { c2: STONE, bevel: 0.1 });
  B(k, 1.8, 0.2, 1.3, 0, 1.22, -0.6, 0xff4010, { glow: 3 });
  k.add(cyl(0.5, 1.5, 1.6, 4), STONE_D, { at: [0, 3.6, -0.6], rot: [0, PI / 4, 0], c2: STONE });
  B(k, 0.8, 4, 0.8, 0, 6, -0.6, STONE_D, { c2: STONE });
  for (const s of [-1, 1]) B(k, 0.3, 2, 0.3, s * 1.1, 2, -1.4, IRON);
  // anvil
  k.add(cyl(0.4, 0.5, 0.6, 8), WOOD, { at: [1.6, 0.3, 1.2] });
  B(k, 0.4, 0.3, 0.3, 1.6, 0.75, 1.2, IRON); B(k, 1.0, 0.28, 0.42, 1.6, 1.0, 1.2, 0x4a4856, { bevel: 0.05 });
  k.add(cone(0.18, 0.5, 6), 0x4a4856, { at: [2.1, 1.02, 1.2], rot: [0, 0, -PI / 2] });
  B(k, 0.7, 0.05, 0.1, 1.6, 1.17, 1.2, BLOOD, { glow: 3 });
  // cauldron of ichor
  k.add(lathe([[0.2, 0], [0.6, 0.2], [0.7, 0.6], [0.6, 0.9], [0.65, 1.0]], 10), IRON, { at: [-1.8, 0, 0.8] });
  k.add(cyl(0.58, 0.58, 0.05, 10), BLOOD, { at: [-1.8, 0.95, 0.8], glow: 2 });
  return k;
}
function crate(v) {
  const k = new Kit();
  if (v === 1) { k.add(lathe([[0.4, 0], [0.52, 0.6], [0.4, 1.2], [0, 1.2]], 10), WOOD, { c2: 0x7a5038 }); for (const y of [0.25, 0.95]) k.add(cyl(0.5, 0.5, 0.08, 10), IRON, { at: [0, y, 0] }); }
  else if (v === 2) { for (let i = 0; i < 3; i++) k.add(blob(1, 0.15, i), 0x8a7050, { at: [i * 0.5 - 0.5, 0.35 + (i === 1 ? 0.4 : 0), (i % 2) * 0.3], s: [0.45, 0.4, 0.4], c2: 0xb09870 }); }
  else { B(k, 1.1, 1.1, 1.1, 0, 0.55, 0, 0x6a4630, { bevel: 0.06, c2: 0x8a6040 }); B(k, 1.16, 0.14, 1.16, 0, 0.55, 0, WOOD_D); B(k, 0.7, 0.7, 0.7, 0.1, 1.45, 0, 0x6a4630, { bevel: 0.05, rot: [0, 0.5, 0], c2: 0x8a6040 }); }
  return k;
}
function stall(v) {
  const k = new Kit(), c = v ? 0x4a2a6a : 0x9a1830;
  B(k, 3.4, 1, 1.4, 0, 0.5, 0, WOOD, { c2: 0x7a5038, bevel: 0.05 });
  for (const x of [-1.7, 1.7]) for (const z of [-0.8, 0.8]) B(k, 0.14, 3, 0.14, x, 1.5, z, WOOD_D);
  for (let i = 0; i < 6; i++) B(k, 0.66, 0.08, 2.6, -1.65 + i * 0.66, 3.05, 0.1, i % 2 ? 0xd8c8b0 : c, { rot: [0.25, 0, 0] });
  for (let i = 0; i < 6; i++) k.add(cone(0.33, 0.4, 4), i % 2 ? 0xd8c8b0 : c, { at: [-1.65 + i * 0.66, 2.75, 1.36], rot: [PI, PI / 4, 0], s: [1, 1, 0.2] });
  const R = rng(v + 3);
  for (let i = 0; i < 9; i++) {
    if (v) k.add(lathe([[0.1, 0], [0.14, 0.12], [0.05, 0.25], [0.05, 0.35]], 6), [0xff3050, 0x40e0a0, 0x60a0ff][i % 3], { at: [-1.3 + i * 0.32, 1, (R() - 0.5) * 0.6], glow: 1.2 });
    else k.add(sphere(6, 5), [0xc01828, 0xe06020, 0x801838][i % 3], { at: [-1.3 + (i % 5) * 0.6 + R() * 0.1, 1.15, (i < 5 ? -0.25 : 0.25)], s: 0.18 });
  }
  return k;
}
function waystone() {
  const k = new Kit();
  k.add(cyl(1.3, 1.6, 0.6, 6), STONE_D, { at: [0, 0.1, 0], c2: STONE });
  k.add(lathe([[0.7, 0.3], [0.55, 2.2], [0.3, 3.2], [0, 3.7]], 5, { flat: true }), STONE_D, { c2: STONE_L });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + PI / 5; B(k, 0.12, 1.3, 0.1, Math.sin(a) * 0.52, 1.5, Math.cos(a) * 0.52, 0xff3050, { rot: [0, a, 0], glow: 2.5 }); }
  k.add(octa(), 0xff4060, { at: [0, 4.4, 0], s: [0.3, 0.55, 0.3], glow: 3 });
  k.add(torus(0.75, 0.04, PI * 2, 4, 20), GOLD, { at: [0, 4.4, 0], rot: [PI / 2.4, 0, 0], glow: 0.8 });
  return k;
}
function campfire() {
  const k = new Kit();
  for (let i = 0; i < 8; i++) { const a = i * PI / 4; k.add(blob(0, 0.2, i, 1.5, true), STONE, { at: [Math.cos(a) * 0.8, 0.12, Math.sin(a) * 0.8], s: 0.24 }); }
  for (let i = 0; i < 4; i++) k.add(cyl(0.08, 0.1, 1.1, 5), WOOD_D, { at: [0, 0.3, 0], rot: [1.1, i * 1.57, 0], order: 'YXZ' });
  k.add(cyl(0.5, 0.5, 0.1, 8), 0xff5010, { at: [0, 0.1, 0], glow: 3 });
  return k;
}
function tent(v) {
  const k = new Kit(), c = [0, 0x7a3020, 0x2a5a58, 0x4a3a6a, 0x6a1424][v] || 0x7a3020;
  k.add(lathe([[2.7, 0], [2.3, 1.2], [1.2, 2.4], [0.1, 3.8]], 8, { flat: true, wob: (s) => (s % 2 ? -0.08 : 0) }), shade(c, 0.55), { c2: mix(c, 0xffe0c0, 0.25) });
  k.add(lathe([[2.76, 0.9], [2.5, 1.25]], 8, { flat: true }), 0xc8b090, {});
  k.add(slab([[-0.8, 0], [0.8, 0], [0, 2.1]], 0.3), 0x140c0c, { at: [0, 0, 2.25], rot: [-0.3, 0, 0] });
  k.add(cyl(0.06, 0.06, 1.4, 4), WOOD_D, { at: [0, 4.2, 0] });
  k.add(slab([[0, 0], [1.1, -0.25], [0, -0.5]], 0.03), 0xc02038, { at: [0, 4.9, 0] });
  return k;
}
function banner() {
  const k = new Kit();
  k.add(cyl(0.07, 0.1, 5.5, 5), WOOD_D, { at: [0, 2.75, 0] }); B(k, 1.8, 0.1, 0.1, 0, 5, 0, GOLD);
  k.add(sheet(1.5, 1.4, 2.8, 4, 5, 0.05, 0.5), 0x5a0c1c, { at: [0, 4.95, 0.08], c2: 0xb01c34, two: true, sway: 0.0 });
  k.add(lathe([[0, 0], [0.28, 0.25], [0.25, 0.5], [0, 0.95]], 8), GOLD, { at: [0, 3.3, 0.2], s: [1, 1, 0.2], glow: 0.4 });
  k.add(octa(), GOLD, { at: [0, 5.65, 0], s: 0.18 });
  return k;
}

// ------------------------------------------------------------ nature
const CANOPY = [[0x4a0c1c, 0xc8283a], [0x5a1410, 0xe0562a], [0x3a0c28, 0xa82050], [0x551a14, 0xd88a2a]];
function redTree(v, lo) {
  const k = new Kit(), R = rng(v * 7 + 1), [c1, c2] = CANOPY[v % 4];
  const lean = (R() - 0.5) * 1.6;
  k.add(tube([[0, -0.5, 0, 0.75], [0.1, 1, 0, 0.48], [lean * 0.4, 3, 0.2, 0.38], [lean, 5.2, 0, 0.26]], lo ? 5 : 7, { smooth: lo ? 0 : 2 }), 0x1e1214, { c2: 0x5a3a36, along: true });
  if (!lo) for (let i = 0; i < 4; i++) { const a = i * 1.57 + R(); k.add(tube([[Math.cos(a) * 0.2, 0.9, Math.sin(a) * 0.2, 0.3], [Math.cos(a) * 0.9, 0.2, Math.sin(a) * 0.9, 0.2], [Math.cos(a) * 1.5, -0.3, Math.sin(a) * 1.5, 0.05]], 4), 0x1e1214, { c2: 0x3a2426 }); }
  const n = lo ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + R(), d = i === 0 ? 0 : 1.7 + R() * 1.0, y = i === 0 ? 7.4 : 5.4 + R() * 1.6;
    const x = lean + Math.cos(a) * d, z = Math.sin(a) * d, s = i === 0 ? 2.5 : 1.6 + R() * 0.8;
    if (!lo && i) k.add(tube([[lean * 0.6, 3.6, 0.1, 0.22], [(x + lean) / 2, 4.6, z / 2, 0.15], [x, y - 0.4, z, 0.06]], 4), 0x2a1a1a, { c2: 0x4a3030 });
    k.add(blob(lo ? 1 : 1, 0.28, (i + v) % 5, 1.4), c1, { at: [x, y, z], s: [s * 1.15, s * 0.8, s * 1.15], c2: mix(c2, 0xffb060, R() * 0.25), jit: 0.25, sway: 0.5, radial: [lean, 5.2, 0, 0.55], grad: [4.2, 9.2], rot: [0, R() * 3, 0] });
  }
  if (!lo) for (let i = 0; i < 9; i++) { // leafy tufts break the silhouette
    const a = R() * 6.28, d = 2.8 + R() * 0.8;
    k.add(blob(0, 0.3, i % 4, 1.5, true), c1, { at: [lean + Math.cos(a) * d, 5 + R() * 2.6, Math.sin(a) * d], s: [0.9, 0.6, 0.9], c2, jit: 0.3, sway: 0.8, grad: [4.2, 8.5], radial: [lean, 5, 0, 0.6] });
  }
  return k;
}
function heartTree() {
  const k = new Kit(), R = rng(99);
  for (let i = 0; i < 5; i++) {
    const a = (i * PI * 2) / 5, pts = [];
    for (let j = 0; j <= 8; j++) { const t = j / 8, aa = a + t * 1.8, r = 4.5 * (1 - t) ** 5 + 1.0 + 2.3 * Math.sin(Math.min(1, t / 0.85) * PI); pts.push([Math.cos(aa) * r, t * 13 - 0.5, Math.sin(aa) * r, 1.1 - t * 0.5 - 0.25 * Math.sin(t * PI)]); }
    k.add(tube(pts, 7, { smooth: 2 }), 0x2a1820, { c2: 0x7a5058, along: true });
    k.add(tube(pts.slice(1, 7).map(([x, y, z, r]) => [x * 1.0 + (x / Math.hypot(x, z)) * r * 0.95, y, z + (z / Math.hypot(x, z)) * r * 0.95, 0.12]), 4, { smooth: 2 }), 0xff3050, { glow: 1.6 });
  }
  k.add(blob(2, 0.12, 3), 0xd01030, { at: [0, 5.2, 0], s: [1.9, 2.4, 1.9], glow: 1.5, c2: 0xff5068 });
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.3, d = 8 + R() * 4, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 15 + R() * 4;
    k.add(tube([[0, 11, 0, 1.1], [x * 0.5, 14.5, z * 0.5, 0.7], [x, y, z, 0.25]], 6, { smooth: 3 }), 0x3a2228, { c2: 0x6a4048 });
    for (let j = 0; j < 3; j++) k.add(blob(1, 0.3, j + i, 1.3), 0x50081c, { at: [x + (R() - 0.5) * 5, y + 1 + R() * 2, z + (R() - 0.5) * 5], s: [4.6, 3, 4.6], c2: j ? 0xe02848 : 0xff6040, jit: 0.25, sway: 0.5, radial: [0, 12, 0, 0.5] });
    for (let j = 0; j < 3; j++) { const lx = x * (0.6 + j * 0.2), lz = z * (0.6 + j * 0.2), L = 2 + R() * 3;
      k.add(cyl(0.03, 0.03, L, 3), 0x2a1a1a, { at: [lx, 14 - L / 2, lz] }); k.add(octa(), 0xffa040, { at: [lx, 14 - L, lz], s: [0.25, 0.4, 0.25], glow: 3 }); }
  }
  k.add(blob(2, 0.25, 9, 1.3), 0x50081c, { at: [0, 20, 0], s: [8, 4.5, 8], c2: 0xf03048, jit: 0.2, sway: 0.4 });
  return k;
}
function bush(v) {
  const k = new Kit(), R = rng(v * 5 + 3), [c1, c2] = [[0x3a1420, 0xa83040], [0x2e3020, 0x7a7034], [0x401a14, 0xc06028], [0x1e2e2c, 0x4a6a58]][v % 4];
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + R(), d = i ? 0.6 : 0, s = i ? 0.55 : 0.8; k.add(blob(1, 0.35, i + v, 1.8), c1, { at: [Math.cos(a) * d, 0.35 + (i ? 0 : 0.15), Math.sin(a) * d], s: [s, s * 0.8, s], c2, jit: 0.3, sway: 0.4, grad: [0, 1.2], radial: [0, -0.3, 0, 0.6] }); }
  if (v % 2 === 0) for (let i = 0; i < 6; i++) { const a = i * 1.1; k.add(octa(), v ? 0xffd070 : 0xff8090, { at: [Math.cos(a) * 0.85, 0.6 + (i % 3) * 0.15, Math.sin(a) * 0.85], s: 0.09, glow: 0.8 }); }
  return k;
}
function fern(v) {
  const k = new Kit(), [c1, c2] = [[0x2a2414, 0xa0602a], [0x1e2a18, 0x6a7a34], [0x30141a, 0xa03a3a], [0x16282a, 0x3e7a68]][v % 4];
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + v, L = 0.9 + (i % 3) * 0.2, c = Math.cos(a), s = Math.sin(a);
    k.add(tube([[0, 0, 0, 0.06], [c * L * 0.4, 0.55, s * L * 0.4, 0.2], [c * L * 0.8, 0.6, s * L * 0.8, 0.16], [c * L * 1.15, 0.3, s * L * 1.15, 0.01]], 3, { sx: 0.25, flat: true }), c1, { c2, along: true, sway: 0.6, up: 0.6 }); }
  return k;
}
function pine(v, lo) {
  const k = new Kit(), c2 = [0x4a5a6a, 0x5a4a6a, 0x3e5a5c, 0x6a4a5a][v % 4];
  k.add(cyl(0.15, 0.45, 5, 5), 0x1e1418, { at: [0, 2, 0], c2: 0x4a3438 });
  const n = lo ? 3 : 5;
  for (let i = 0; i < n; i++) {
    const t = i / n, r = 2.7 * (1 - t * 0.75), y = 2.2 + t * 7;
    k.add(lathe([[r * 0.3, 0.3], [r, 0], [r * 0.55, 1.3], [0, lo ? 4.2 : 3.2]], 8, { flat: true, a0: i, jag: (s, j) => (j === 1 ? (s % 2 ? -0.5 : 0.1) : 0), wob: (s, j) => (j === 1 && s % 2 ? 0.15 : 0) }), 0x141420, { at: [0, y, 0], c2, jit: 0.2, sway: 0.25 });
  }
  return k;
}
function deadTree(v) {
  const k = new Kit(), R = rng(v * 13 + 2);
  const branch = (p, dir, len, r, depth) => {
    const pts = [[...p, r]]; let q = p.slice(), d = dir.clone();
    for (let i = 0; i < 3; i++) { d.add(new THREE.Vector3(R() - 0.5, (R() - 0.4) * 0.6, R() - 0.5).multiplyScalar(0.9)).normalize(); q = [q[0] + d.x * len / 3, q[1] + d.y * len / 3, q[2] + d.z * len / 3]; pts.push([...q, r * (1 - (i + 1) / 3.6)]); }
    k.add(tube(pts, depth ? 4 : 6), 0x1a1c1c, { c2: 0x5c6460, along: true });
    if (depth < 2) for (let i = 0; i < (depth ? 2 : 4); i++) { const s = pts[1 + (i % 3)]; branch(s.slice(0, 3), new THREE.Vector3(R() - 0.5, 0.5 + R() * 0.4, R() - 0.5).normalize(), len * 0.6, r * 0.5, depth + 1); }
    if (depth === 1 && R() < 0.7) k.add(cone(0.25, 1.8, 4), 0x4a6a50, { at: [q[0], q[1], q[2]], rot: [PI, 0, 0], c2: 0x1e2a24, sway: 0 });
  };
  branch([0, -0.5, 0], new THREE.Vector3(0.1, 1, 0).normalize(), 6.5, 0.5, 0);
  for (let i = 0; i < 4; i++) { const a = i * 1.6; k.add(tube([[0, 1, 0, 0.3], [Math.cos(a) * 1, 0.4, Math.sin(a) * 1, 0.2], [Math.cos(a) * 1.7, -0.6, Math.sin(a) * 1.7, 0.05]], 4), 0x1a1c1c); }
  if (v % 2) k.add(sphere(6, 4), 0x60ffc0, { at: [0.45, 2.2, 0.2], s: [0.12, 0.2, 0.12], glow: 2.5 });
  return k;
}
function shroom(v) {
  const k = new Kit(), R = rng(v + 40), c = [0xff4060, 0xffa040, 0xd060ff, 0xff6050][v];
  for (let i = 0; i < 4; i++) {
    const x = (R() - 0.5) * 1.2, z = (R() - 0.5) * 1.2, h = 0.3 + R() * 0.7;
    k.add(cyl(0.05, 0.08, h, 5), 0xc8b8a8, { at: [x, h / 2, z] });
    k.add(lathe([[0.05, 0], [h * 0.5, 0.02], [h * 0.35, h * 0.25], [0, h * 0.36]], 7), shade(c, 0.5), { at: [x, h, z], c2: c, glow: 0.45 });
  }
  return k;
}
function grave(v) {
  const k = new Kit(), c = 0x4a5058, c2 = 0x8a9098;
  k.push(0, 0, 0, 0, 1, (v - 1.5) * 0.08, (v % 2 ? 0.1 : -0.06));
  if (v === 0) { B(k, 0.3, 2, 0.25, 0, 0.9, 0, c, { c2 }); B(k, 1.1, 0.28, 0.25, 0, 1.4, 0, c, { c2 }); k.add(torus(0.35, 0.07, PI * 2, 4, 10), c2, { at: [0, 1.4, 0] }); }
  else if (v === 3) { k.add(lathe([[0.4, -0.2], [0.3, 1.8], [0, 2.4]], 4, { flat: true, a0: PI / 4 }), c, { c2 }); }
  else k.add(arch(1, 1.5, 0.28), c, { at: [0, -0.2, 0], c2, jit: 0.2 });
  k.pop();
  k.add(blob(1, 0.2, v), 0x2a2a24, { at: [0, -0.05, 0.9], s: [0.6, 0.25, 0.9], c2: 0x4a5040 });
  return k;
}
function pillar(v) {
  const k = new Kit(), h = 2 + v * 1.3;
  B(k, 1.8, 0.8, 1.8, 0, 0.2, 0, 0x3a4044, { c2: 0x6a7478, bevel: 0.1 });
  k.add(lathe([[0.65, 0.5], [0.58, h]], 10, { flat: false, wob: (s) => (s % 2) * 0.08, jag: (s, j) => (j ? ((s * 7) % 5) * 0.18 : 0) }), 0x3a4044, { c2: 0x8a949a, jit: 0.15 });
  k.add(cyl(0.6, 0.6, 0.1, 8), 0x5a646a, { at: [0, h + 0.1, 0] });
  if (v === 3) B(k, 1.7, 0.6, 1.7, 0, h + 0.6, 0, 0x6a7478, { bevel: 0.1 });
  k.add(blob(1, 0.3, v), 0x2a4a38, { at: [0.3, 0.6, 0.4], s: [0.8, 0.4, 0.7], c2: 0x4a7a58 });
  return k;
}
function ruinTower() {
  const k = new Kit(), c = 0x2e3438, c2 = 0x7a868c;
  k.add(lathe([[5.2, -2], [4.6, 3], [4.2, 10], [4.4, 15]], 12, { flat: true, jag: (s, j) => (j === 3 ? Math.sin(s * 1.3) * 3 + (s % 3) * 1.2 - (s > 6 && s < 10 ? 5 : 0) : 0) }), c, { c2, jit: 0.2, two: true });
  for (const y of [3, 9]) k.add(cyl(4.75 - y * 0.04, 4.85 - y * 0.04, 0.6, 12), c, { at: [0, y, 0], c2 });
  for (let i = 0; i < 6; i++) { const a = i * PI / 3; k.push(Math.sin(a) * 4.35, 0, Math.cos(a) * 4.35, a); windowAt(k, 0, 5 + (i % 2) * 5, 0, 0, 1, 2.6, 0x40ffb0);
    B(k, 1.2, 8, 2, 2.2, 2.5, 0.2, c, { c2, bevel: 0.1, taper: 0.5 }); k.pop(); }
  // floating sigil ring
  k.add(torus(3, 0.12, PI * 2, 4, 32), 0x50ffc0, { at: [0, 21, 0], rot: [PI / 2, 0, 0], glow: 2.5 });
  k.add(torus(2, 0.1, PI * 2, 4, 6), 0x50ffc0, { at: [0, 21, 0], glow: 2.5 });
  k.add(octa(), 0x80ffd0, { at: [0, 21, 0], s: [0.8, 1.6, 0.8], glow: 2.5 });
  return k;
}
function crystal(v) {
  const k = new Kit(), R = rng(v * 3 + 8), c = [0xff2050, 0xc040ff, 0xff3060, 0x8060ff][v];
  k.add(blob(0, 0.3, v, 1.5, true), 0x24202c, { s: [1.3, 0.7, 1.3], c2: 0x4a4458 });
  for (let i = 0; i < 5; i++) {
    const h = i ? 1 + R() * 1.6 : 3.2, r = h * 0.2;
    k.add(lathe([[r, -0.3], [r, h * 0.7], [0, h]], 5, { flat: true }), shade(c, 0.25), { at: [(R() - 0.5) * 0.9 * (i ? 1 : 0), 0, (R() - 0.5) * 0.9 * (i ? 1 : 0)], rot: i ? [(R() - 0.5) * 1.3, R() * 3, (R() - 0.5) * 1.3] : [0.1, 0, 0.1], c2: c, glow: 0.7 });
  }
  return k;
}
function rock(v) {
  const k = new Kit();
  k.add(blob(1, 0.35, v + 20, 1.2, true), 0x2a2430, { at: [0, 0.5, 0], s: [1.6, 1.3, 1.3], c2: 0x7a6c80, jit: 0.2 });
  k.add(blob(0, 0.3, v + 30, 1.2, true), 0x2a2430, { at: [1.2, 0.2, 0.5], s: [0.8, 0.7, 0.8], c2: 0x6a5c70 });
  return k;
}
function twinSpire() {
  const k = new Kit();
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([s * (7 + Math.sin(t * PI) * 3.5 - t * 5), t * 34 - 2, 0, 4.2 * (1 - t) + 0.2]); }
    k.add(tube(pts, 7, { flat: true }), 0x1c1824, { c2: 0x6a5c80, along: true, jit: 0.25 });
    const vein = pts.map(([x, y, z, r], i) => [x + Math.cos(i * 1.5) * r * 0.95, y, Math.sin(i * 1.5) * r * 0.95, 0.35]);
    k.add(tube(vein, 4, { smooth: 3 }), s < 0 ? 0xff2050 : 0xb050ff, { glow: 2.5 });
    for (let i = 0; i < 4; i++) k.add(lathe([[1.2, 0], [0, 7 + i]], 5, { flat: true }), 0x1c1824, { at: [s * (8 + i), -1, (i - 1.5) * 3], rot: [(i - 1.5) * 0.3, 0, -s * 0.4], c2: 0x5a4c70 });
  }
  k.add(octa(), 0xff3070, { at: [0, 24, 0], s: [2.2, 4, 2.2], glow: 2.4, c2: 0xd080ff });
  for (let i = 0; i < 3; i++) k.add(torus(5 + i * 1.2, 0.12, PI * 2, 4, 40), i % 2 ? 0xc060ff : 0xff4070, { at: [0, 24, 0], rot: [i * 1.1, i * 0.7, 0], glow: 2 });
  return k;
}
function ouroboros() {
  const k = new Kit();
  k.add(cyl(5, 5.6, 1.2, 10), STONE_D, { at: [0, 0, 0], c2: STONE });
  k.add(cyl(3.5, 4, 1, 10), STONE, { at: [0, 1, 0], c2: STONE_L });
  const pts = [], N = 96, A0 = PI / 2 + 0.05, SPAN = PI * 2 - 0.5, RR = 4.6, CY = 6.6;
  const rad = (t) => 0.1 + 0.72 * Math.sin(Math.min(1, t * 1.1) * PI * 0.6);
  for (let i = 0; i <= N; i++) { const t = i / N, a = A0 + t * SPAN; pts.push([Math.cos(a) * RR, CY + Math.sin(a) * RR, 0, rad(t)]); }
  const belly = col0(0xc8b878);
  k.add(tube(pts, 10), 0x1c5a44, { c2: 0x3aa878, fn: (c, x, y, z, n) => { const a = Math.atan2(y - CY, x), out = (n.x * Math.cos(a) + n.y * Math.sin(a)); if (out < -0.45) c.lerp(belly, 0.75); else if (Math.sin(a * 46 + z * 3) > 0.4) c.multiplyScalar(0.6); } });
  for (let i = 14; i < N - 2; i += 3) { const t = i / N, a = A0 + t * SPAN, r = rad(t); k.add(cone(r * 0.3, r * 0.9, 4), GOLD, { at: [Math.cos(a) * (RR + r * 0.8), CY + Math.sin(a) * (RR + r * 0.8), 0], rot: [0, 0, a - PI / 2 + 0.5] }); }
  // head, built facing +x and laid along the ring
  const ah = A0 + SPAN; k.push(Math.cos(ah) * RR, CY + Math.sin(ah) * RR, 0, 0, 1.25, 0, ah + PI / 2 - 0.12);
  k.add(tube([[-0.4, 0, 0, 0.62], [0.3, 0.15, 0, 0.85], [1.0, 0.25, 0, 0.7], [1.8, 0.25, 0, 0.45], [2.3, 0.2, 0, 0.25]], 8, { sx: 0.75, sy: 1.15, smooth: 2 }), 0x1c5a44, { c2: 0x5ac890 });
  k.add(tube([[0.2, -0.35, 0, 0.5], [1.0, -0.6, 0, 0.42], [2.0, -0.55, 0, 0.2]], 6, { sx: 0.5, sy: 1.1 }), 0x8a7a50, { c2: 0x1c5a44 });
  k.add(sphere(8, 6), 0x600818, { at: [1.1, -0.2, 0], s: [0.9, 0.25, 0.45], glow: 0.6 });
  for (const s of [-1, 1]) {
    k.add(sphere(8, 6), 0xff4020, { at: [0.95, 0.42, s * 0.72], s: [0.24, 0.15, 0.12], glow: 4 });
    k.add(bevel(0.7, 0.18, 0.3, 0.05), 0x14402e, { at: [0.95, 0.62, s * 0.68], rot: [0, 0, -0.25] });
    k.add(tube([[0.4, 0.6, s * 0.5, 0.2], [-0.4, 1.2, s * 0.8, 0.14], [-1.3, 1.3, s * 0.9, 0.02]], 5, { smooth: 3 }), GOLD, { c2: 0xfff0c0, along: true });
    k.add(cone(0.09, 0.55, 5), 0xfff8e8, { at: [1.9, 0.05, s * 0.36], rot: [PI, 0, 0] });
    k.add(cone(0.07, 0.35, 5), 0xfff8e8, { at: [1.4, 0.0, s * 0.5], rot: [PI, 0, 0] });
  }
  k.pop();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * PI * 2; k.push(Math.cos(a) * 3.0, CY + Math.sin(a) * 3.0, 0, 0, 1, 0, a); const o = { glow: 2.2 };
    B(k, 0.5, 0.09, 0.09, 0, 0, 0, 0x60ffb0, o); B(k, 0.09, 0.3, 0.09, i % 2 ? 0.2 : -0.1, 0.1, 0, 0x60ffb0, o); if (i % 3) B(k, 0.09, 0.25, 0.09, -0.2 + (i % 4) * 0.08, -0.1, 0, 0x60ffb0, { ...o, rot: [0, 0, 0.6] }); k.pop(); }
  k.add(octa(), BLOOD, { at: [0, 6.6, 0], s: [0.7, 1.1, 0.7], glow: 3 });
  return k;
}

function cathedral() {
  const k = new Kit(), R = ARENA.r, c = 0x2a2230, c2 = 0x7a6880, r = rng(5);
  // floor
  k.add(lathe([[R + 6, -6], [R + 4, -0.4], [R + 3.4, 0.06], [0, 0.06]], 48), 0x24222e, { c2: 0x55546a });
  const ring = (r0, r1, cc, glow = 0, y = 0.09, seg = 64) => k.add(lathe([[r1, y], [r0, y]], seg), cc, { glow });
  ring(R - 1, R + 3.4, 0x2c2432); ring(15, 15.5, GOLD, 0.15); ring(8, 8.4, GOLD, 0.15); ring(R - 1.2, R - 1.0, 0xc02040, 0.5, 0.1);
  ring(0.1, 3, 0x4a1020, 0.1); ring(3, 3.2, GOLD, 0.2, 0.1);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; k.push(0, 0, 0, a);
    B(k, 0.18, 0.04, i % 2 ? 7 : 14, 0, 0.09, i % 2 ? 11.7 : 15, i % 4 ? 0x5a4c60 : 0x8a1830, { glow: i % 4 ? 0 : 0.25 });
    k.add(octa(), GOLD, { at: [0, 0.1, 15.25], s: [0.7, 0.05, 0.7] });
    for (let j = 0; j < 3; j++) B(k, 2.6 + r() * 0.4, 0.05, 1.6, (j - 1) * 0.2, 0.075, 5 + j * 6.3 + 5.5 * (i % 2) * 0.3, shade(0x55546a, 0.7 + r() * 0.5));
    k.pop(); }
  // colonnade
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2 + PI / 14, x = Math.sin(a) * (R + 1.5), z = Math.cos(a) * (R + 1.5);
    const front = Math.cos(a), broken = front > 0.3 && i % 2 === 0, h = broken ? 6 + r() * 5 : 17;
    k.push(x, 0, z, a + PI);
    B(k, 3.4, 1.6, 3.4, 0, 0.8, 0, c, { c2, bevel: 0.2 });
    k.add(lathe([[1.35, 1.5], [1.15, h]], 8, { flat: true, jag: (s, j) => (broken && j ? (s % 3) * 0.8 : 0) }), c, { c2, jit: 0.15 });
    for (let q = 0; q < 4; q++) k.add(cyl(0.35, 0.4, h - 1.5, 5), c, { at: [Math.cos(q * PI / 2) * 1.25, h / 2 + 0.7, Math.sin(q * PI / 2) * 1.25], c2 });
    if (!broken) { B(k, 3.4, 1.2, 3.4, 0, h, 0, c, { c2, bevel: 0.2 }); spire(k, 0, h + 0.5, 0, 1.5, 8, c, c2, 4); }
    // brazier
    k.add(cyl(0.7, 0.3, 0.6, 6), IRON, { at: [0, 3.2, 2.0] }); k.add(octa(), 0xff4030, { at: [0, 3.8, 2.0], s: [0.45, 0.7, 0.45], glow: 4 });
    if (!broken && i % 2) { k.add(sheet(2, 2, 8, 2, 6, 0.1, 1.2), 0x4a0818, { at: [0, 15.5, 1.75], c2: 0xa01830, two: true }); k.add(octa(), GOLD, { at: [0, 12, 1.95], s: [0.5, 0.9, 0.1], glow: 0.5 }); }
    k.pop();
    // arch to next pillar, walls behind on the back half
    const a2 = a + (PI * 2) / 14, mid = (a + a2) / 2;
    const nb = Math.cos(a2) > 0.3 && (i + 1) % 14 % 2 === 0;
    if (!broken && !nb && Math.cos(mid) < 0.9) {
      const x2 = Math.sin(a2) * (R + 1.5), z2 = Math.cos(a2) * (R + 1.5), pts = [];
      for (let s = 0; s <= 8; s++) { const t = s / 8; pts.push([x + (x2 - x) * t, 13 + 6 * (1 - Math.abs(2 * t - 1) ** 1.5), z + (z2 - z) * t, 0.6]); }
      k.add(tube(pts, 4, { flat: true }), c, { c2 });
    }
    if (Math.cos(mid) < 0.2) {
      const wr = R + 7; k.push(Math.sin(mid) * wr, 0, Math.cos(mid) * wr, mid + PI);
      B(k, 14, 30, 2, 0, 11, 0, 0x18121c, { c2: 0x4a3c52 });
      k.add(arch(6, 15, 0.4), 0x120c14, { at: [0, 6, 1] });
      const gc = [0xff2848, 0xff8040, 0x9040ff][i % 3];
      k.add(arch(5, 14, 0.4), shade(gc, 0.25), { at: [0, 6.5, 1.1], c2: gc, glow: 0.9 });
      for (const mx of [-1.2, 0, 1.2]) B(k, 0.25, 12.5, 0.3, mx, 12.5, 1.35, 0x120c14);
      for (const my of [10, 13.5]) B(k, 5, 0.25, 0.3, 0, my, 1.35, 0x120c14);
      k.add(torus(1.3, 0.15, PI * 2, 4, 12), 0x120c14, { at: [0, 17, 1.4] });
      k.add(slab([[-7, 0], [7, 0], [0, 9]], 2), 0x3a2e42, { at: [0, 26, 0], c2: 0x5a4a62 });
      spire(k, 7, 24, 0, 1.6, 14, c, c2, 4);
      k.pop();
    }
  }
  // throne
  k.push(0, 0, -R + 1.5);
  for (let i = 0; i < 3; i++) B(k, 9 - i * 2, 0.5, 5 - i, 0, 0.25 + i * 0.5, -i * 0.4, c, { c2 });
  B(k, 3, 1.4, 2, 0, 2.2, -1, 0x1a1018, { c2: 0x4a2030, bevel: 0.1 });
  k.add(slab([[-1.8, 0], [1.8, 0], [2.2, 6], [1, 5], [0, 9], [-1, 5], [-2.2, 6]], 0.6, 0.1), 0x1a1018, { at: [0, 1.5, -2], c2: 0x6a1830 });
  k.add(octa(), BLOOD, { at: [0, 6.5, -1.6], s: [0.5, 0.9, 0.2], glow: 3 });
  k.pop();
  // great facade behind, the landmark seen from everywhere
  k.push(0, -6, -R - 26, 0, 1.35);
  B(k, 34, 44, 14, 0, 20, 0, 0x1c1420, { c2: 0x5a4862 });
  k.add(slab([[-17, 0], [17, 0], [0, 22]], 14), 0x3a2c42, { at: [0, 42, 0], c2: 0x6a5470 });
  k.add(cyl(11, 11, 1, 32), 0xff1838, { at: [0, 33, 7], rot: [PI / 2, 0, 0], glow: 2.2, c2: 0xff7040 });
  k.add(torus(11.2, 1.1, PI * 2, 6, 40), 0x4a3c52, { at: [0, 33, 7.4] });
  k.add(torus(4.5, 0.5, PI * 2, 4, 24), 0x1c1420, { at: [0, 33, 7.7] });
  for (let i = 0; i < 12; i++) { B(k, 0.6, 22, 0.5, 0, 33, 7.7, 0x1c1420, { rot: [0, 0, (i * PI) / 12] }); const a = i * PI / 6; k.add(torus(1.7, 0.3, PI * 2, 4, 10), 0x1c1420, { at: [Math.cos(a) * 8, 33 + Math.sin(a) * 8, 7.7] }); }
  for (const s of [-1, 1]) {
    B(k, 12, 62, 12, s * 23, 28, 0, 0x1c1420, { c2: 0x5e4c66, bevel: 0.5, taper: 0.85 });
    spire(k, s * 23, 59, 0, 7, 38, 0x2a1428, 0x8a2848);
    for (let q = 0; q < 4; q++) spire(k, s * 23 + (q % 2 ? 5 : -5), 58, q < 2 ? 5 : -5, 1.5, 12, c, c2, 4);
    for (let j = 0; j < 3; j++) { k.add(arch(3, 10, 0.5), 0xff3050, { at: [s * 23, 14 + j * 14, 6.05 - j * 0.3 + 0.2], glow: 1.8, c2: 0xff8040 }); }
    // flying buttress
    k.add(tube([[s * 44, 0, 6, 2.5], [s * 42, 22, 6, 2], [s * 36, 34, 4, 1.4], [s * 28, 40, 2, 1.2]], 5, { smooth: 3, flat: true }), 0x1c1420, { c2: 0x5a4862 });
  }
  spire(k, 0, 50, -4, 6, 50, 0x2a1428, 0x9a2848);
  k.pop();
  // entry steps and pylons
  for (const s of [-1, 1]) { k.push(s * 12, -1, R + 9);
    B(k, 2.6, 10, 2.6, 0, 4, 0, c, { c2, bevel: 0.2, taper: 0.7 }); k.add(octa(), BLOOD, { at: [0, 10.5, 0], s: [0.9, 1.6, 0.9], glow: 3 }); k.pop(); }
  return k;
}

const MAKERS = { bush, fern, house, chapel, fountain, lamp, gate, forge, crate, stall, waystone, campfire, tent, banner, redTree, heartTree, pine, deadTree, shroom, grave, pillar, ruinTower, crystal, rock, twinSpire, ouroboros, cathedral };
const built = new Map();
export function model(type, v = 0, lo = false) {
  const key = `${type}${v}${lo}`;
  if (!built.has(key)) built.set(key, MAKERS[type](v, lo));
  return built.get(key);
}
