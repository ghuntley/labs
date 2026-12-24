import * as T from '../vendor/three-0.170.0.module.min.js';
import { batch, canvasTexture, cylinder, group, mesh, sphere, v } from './kit.js';
import { landscape, palette } from './terrain.js';
import { random } from './rules.js';

export const spawns = [
  [0, 18, 62.95, 0, -0.1546],
  [51, 24, -109, -2.73, -0.12],
  [-67, 17, -33, 1.55, -0.055],
  [69, 6, 14, -1.12, 0.005],
  [-54, 24, -110, 2.71, -0.11],
  [58, 6, -56, -2.3, 0.02],
  [-58, 6, 28, 0.92, 0.015],
  [23, 18, 68, -0.37, -0.13],
].map(([x, y, z, yaw, pitch]) => ({ x, y, z, yaw, pitch }));

// One respawning soldier per row. Keep the roster independent of repeated
// scenery: a roof, watchtower or fuel cache need not have its own guard.
export const posts = [
  [-29, 16, 25], // west rooftop
  [48, 13, -2.5, 3.3], // east rooftop
  [24, 27.2, -6], // clock tower
  [-55, 6, 17, 3.6], // west lane, clear of the fuel drum
  [57, 16, -23], // east watchtower
  [-27, 17, -34, 5.7], // viaduct
  [9, 17, -34, 5.7],
  [0, 11, 16], // opening sightline; keep the delayed first volley
  [-30, 24, -107], // spillway
].map(([x, y, z, patrol = 0]) => ({ x, y, z, patrol, sniper: !patrol }));

export function walk(map, p, dx, dz) {
  // Slide along edges instead of falling through the viaduct or climbing walls.
  for (const axis of ['x', 'z']) {
    const x = p.x + (axis === 'x' ? dx : 0),
      z = p.z + (axis === 'z' ? dz : 0);
    let y = -Infinity;
    for (const f of map.floors)
      if (x >= f.x1 && x <= f.x2 && z >= f.z1 && z <= f.z2) {
        const h = f.y + f.slope * (z - f.z1);
        if (h <= p.y + 0.52) y = Math.max(y, h);
      }
    if (
      y < p.y - 0.64 ||
      map.solids.some(
        (s) =>
          x > s.x1 - 0.29 &&
          x < s.x2 + 0.29 &&
          z > s.z1 - 0.29 &&
          z < s.z2 + 0.29 &&
          s.y1 < y + (p.crouch ? 1.28 : 1.82) &&
          s.y2 > y + (s.stair ? 0.56 : 0.38)
      )
    )
      continue;
    p.x = x;
    p.z = z;
    p.y = y;
  }
}

export function build(scene) {
  const rng = random(416),
    mats = palette(),
    kit = batch(scene, mats),
    { box, add, beam } = kit;
  const sky = landscape(scene, mats, kit);
  const solids = [],
    floors = [],
    barrels = [];
  const white = 0xffffff,
    iron = 0x343b3d,
    red = 0xbf2218,
    oak = 0xcca37e;
  const triangle = new T.Shape().moveTo(-0.5, 0).lineTo(0.5, 0).lineTo(0, 0.29).closePath();
  const gable = new T.ExtrudeGeometry(triangle, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  const tree = new T.PlaneGeometry();
  function block(x, y, z, w, h, d) {
    solids.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, y1: y - h / 2, y2: y + h / 2 });
  }
  function solid(type, x, y, z, w, h, d, tint = white) {
    box(type, tint, x, y, z, w, h, d);
    block(x, y, z, w, h, d);
  }
  function landing(x, y, z, w, d) {
    floors.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2, y, slope: 0 });
  }
  function deck(x, y, z, w, d, type = 'cobble', depth = 28) {
    landing(x, y, z, w, d);
    solid('stone', x, y - depth / 2 - 0.1, z, w, depth, d);
    box(type, white, x, y - 0.1, z, w, 0.2, d);
  }
  function ramp(x, w, z1, z2, y1, y2) {
    const slope = (y2 - y1) / (z2 - z1);
    floors.push({ x1: x - w / 2, x2: x + w / 2, z1, z2, y: y1, slope });
    const n = Math.ceil(Math.abs(y2 - y1) * 3),
      d = (z2 - z1) / n;
    for (let i = 0; i < n; i++) {
      const top = y1 + (i + 0.5) * d * slope,
        y = (top + Math.min(y1, y2)) / 2;
      solid('stone', x, y - 0.12, z1 + (i + 0.5) * d, w, 2 * (top - y) + 0.24, d);
      solids.at(-1).stair = true; // clear the next riser inside the player's radius
    }
    for (const s of [-1, 1]) {
      const px = x + s * (w / 2 - 0.09);
      beam('solid', iron, v(px, y1 + 0.85, z1), v(px, y2 + 0.85, z2), 0.078);
      for (let i = 0; i < 10; i++)
        box('solid', iron, px, y1 + 0.4 + ((y2 - y1) * i) / 10, z1 + ((z2 - z1) * i) / 10, 0.08, 1.1, 0.08);
    }
  }
  function flag(x, y, z, k = 1) {
    box('solid', red, x, y, z, 2 * k, 5.5 * k, 0.07);
    box('solid', 0xedb579, x, y - 2.35 * k, z + 0.05, 2 * k, 0.075 * k, 0.04);
    add('solid', cylinder, 0xe6debd, x, y + 0.48 * k, z + 0.05, 0.73 * k, 0.06, 0.73 * k, Math.PI / 2);
    for (const a of [-1, 1])
      box('solid', iron, x + a * 0.18 * k, y + 0.49 * k, z + 0.1, 0.25 * k, 0.9 * k, 0.05, 0, 0, a * 0.49);
  }
  function parapet(x, y, z, w, d, h = 0.95) {
    solid('stone', x, y + (h + 0.21) / 2, z, w, h + 0.21, d);
    const n = Math.ceil(Math.max(w, d) / 1.18);
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n - 0.5;
      box(
        'stone',
        rng() > 0.48 ? 0xe2d8c2 : white,
        x + (w > d ? w * a : 0),
        y + h + 0.1,
        z + (d >= w ? d * a : 0),
        w > d ? w / n - 0.02 : w + 0.12,
        0.23,
        d >= w ? d / n - 0.02 : d + 0.12,
        0,
        0.04 * rng()
      );
    }
  }
  function bags(x, y, z, n = 4) {
    block(x, y + 0.46, z, n * 0.77, 0.92, 0.63);
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < n; i++)
        add(
          'burlap',
          sphere,
          white,
          x + (i - (n - 1) / 2) * 0.76 + (row % 2) * 0.17,
          y + 0.14 + row * 0.221,
          z + rng() * 0.12,
          0.49,
          0.168,
          0.34,
          rng() * 0.18,
          rng() * 0.19,
          rng() * 0.11
        );
  }
  function crate(x, y, z, k = 1) {
    solid('timber', x, y + 0.57 * k, z, 1.38 * k, 1.14 * k, 1.3 * k, oak);
    for (const s of [-1, 1]) {
      box('timber', white, x + s * 0.48 * k, y + 0.57 * k, z, 0.14 * k, 1.19 * k, 1.38 * k);
      box('timber', white, x, y + 0.58 * k, z + s * 0.66 * k, 1.58 * k, 0.14 * k, 0.05 * k, 0, 0, 0.65);
    }
  }
  function drum(x, y, z) {
    const root = group(scene);
    root.position.set(x, y, z);
    const k = batch(root, mats);
    k.add('solid', cylinder, red, 0, 0.6, 0, 0.425, 1.2, 0.425);
    for (const h of [0.04, 0.4, 0.83, 1.19]) k.add('solid', cylinder, iron, 0, h, 0, 0.44, 0.055, 0.44);
    k.add('solid', cylinder, 0xf3cca0, 0, 0.62, 0, 0.427, 0.18, 0.427);
    k.finish();
    barrels.push({ x, y, z, barrel: true, root, hp: 1, timer: 0 });
  }
  function arch(x, y, z, r, depth) {
    for (let i = 0; i < 22; i++) {
      const a = (Math.PI * (i + 0.5)) / 22;
      const px = x + r * Math.cos(a),
        py = y + r * Math.sin(a);
      box('stone', i % 3 ? white : 0xe7d6bd, px, py, z, r * 0.147, r * 0.19, depth, 0, 0, a - Math.PI / 2);
      block(px, py, z, r * 0.154, r * 0.154, depth);
    }
  }
  function roof(x, y, z, w, d) {
    add('stone', gable, white, x, y, z, w, w, d);
    box('slate', white, x, y + w * 0.315, z, 0.38, 0.29, d + 1.15);
    for (const side of [-1, 1]) {
      box('slate', white, x + side * w * 0.256, y + w * 0.165, z, w * 0.63, 0.27, d + 0.9, 0, 0, -side * 0.54);
      box('timber', oak, x + side * w * 0.529, y + w * 0.006, z, 0.17, 0.23, d + 1.01);
      box('solid', iron, x, y + w * 0.113, z + side * (d * 0.5 + 0.055), 1.12, 1.45, 0.12);
      box('timber', oak, x, y + w * 0.113, z + side * (d * 0.5 + 0.116), 0.126, 1.45, 0.08);
      block(x + side * w * 0.414, y + w * 0.048, z, w * 0.17, w * 0.1, d);
    }
    block(x, y + w * 0.095, z, w * 0.68, w * 0.19, d);
    block(x, y + w * 0.234, z, w * 0.35, w * 0.092, d);
    box('stone', white, x + w * 0.26, y + 2.1, z + d * 0.25, 0.93, 4.2, 0.9);
    box('solid', iron, x + w * 0.26, y + 4.2, z + d * 0.25, 1.07, 0.17, 1.05);
  }
  function house(x, z, w, d, h, flat = false) {
    const top = 6 + h;
    solid('stone', x, 6 + h / 2, z, w, h, d, rng() > 0.5 ? 0xffe7c2 : 0xe1dfda);
    for (let s of [-1, 1]) {
      const front = z + s * (d / 2 + 0.08),
        side = x + s * (w / 2 + 0.08);
      for (let level = 0; level < h - 2.6; level += 3.45) {
        const y = level + 8.1;
        for (let i = 1; i <= 3; i++) {
          const a = x + w * (i - 2) * 0.32,
            b = z + d * (i - 2) * 0.32;
          box('solid', 0x22282c, a, y, front, 1.27, 1.87, 0.13);
          box('solid', 0x22282c, side, y, b, 0.13, 1.87, 1.27);
          box('stone', white, a, y - 1, front, 1.7, 0.16, 0.37);
          box('solid', 0x978b75, a, y, front, 0.08, 1.85, 0.18);
          for (const t of [-1, 1]) box('timber', 0x688681, a + 0.95 * t, y, front, 0.52, 1.88, 0.12);
        }
      }
      box('timber', 0x745a4e, x, 7.46, front + s * 0.12, 1.72, 2.92, 0.14);
      box('stone', white, x, 8.97, front + s * 0.19, 2.17, 0.21, 0.53);
      box('timber', oak, side, top - 2, z, 0.17, 0.18, d);
      box('solid', iron, x + s * (w * 0.5 - 0.18), top - h / 2, z + d * 0.5 + 0.26, 0.12, h, 0.13);
      box('stone', white, side, top - 0.4, z, 0.29, 0.32, d + 0.64);
    }
    if (flat) {
      landing(x, top, z, w, d);
      box('cobble', white, x, top, z, w, 0.12, d);
      bags(x, top, z + d / 2 - 0.65);
      drum(x + 2, top, z);
      crate(x - w * 0.34, top, z - 1);
    } else roof(x, top, z, w, d);
  }
  function watch(x, z, h, access = 0) {
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const a = x + s * 1.75,
          b = z + t * 1.75;
        solid('timber', a, (h + 2) / 2, b, 0.29, h + 4, 0.29);
        beam('timber', oak, v(a, 5, b), v(x - s * 1.75, h, b), 0.23);
        box('timber', white, a, h + 0.85, z, 0.14, 0.15, 3.6);
      }
    solid('timber', x, h - 0.24, z, 4.7, 0.48, 4.7);
    for (let s of [-1, 1]) box('timber', oak, x + s * 1.13, h + 3.6, z, 2.67, 0.19, 5, 0, 0, -s * 0.32);
    if (access) {
      landing(x, h, z, 4.7, 4.7);
      const edge = z + 2.35 * Math.sign(access);
      if (access < 0) ramp(x, 2.3, edge + access, edge, 6, h);
      else ramp(x, 2.3, edge, edge + access, h, 6);
    }
    bags(x, h, z + (access > 0 ? -1.53 : 1.53));
    flag(x + 1.78, h - 1.9, z + 2.41, 0.56);
  }
  function emplacement(x, y, z) {
    const green = 0x505644;
    block(x, y + 0.88, z, 2.3, 1.76, 2.2);
    add('solid', cylinder, iron, x, y + 0.19, z, 1.1, 0.38, 1.1);
    add('solid', cylinder, green, x, y + 0.78, z, 0.58, 1.22, 0.58);
    box('solid', green, x, y + 1.45, z, 1.64, 0.53, 1.31);
    for (const s of [-1, 1]) {
      box('solid', green, x + s * 0.94, y + 1.69, z, 0.79, 1.57, 0.12, 0.14, s * 0.32);
      add('solid', cylinder, iron, x + s * 0.74, y + 1.62, z + 0.45, 0.45, 0.26, 0.45, 0, 0, Math.PI / 2);
      for (const b of [0, 0.33]) {
        const base = v(x + s * 0.29, y + 1.28 + b, z + 0.83);
        const muzzle = v(x + s * 0.29, y + 3.65 + b, z - 2.6);
        beam('solid', iron, base, muzzle, 0.069, 0.069, cylinder);
        beam('solid', green, base, base.clone().lerp(muzzle, 0.43), 0.143, 0.143, cylinder);
        beam('solid', iron, muzzle, muzzle.clone().lerp(base, 0.067), 0.106, 0.106, cylinder);
      }
    }
  }
  // Southern citadel, two staircases to the village and the outer paths.
  deck(0, 18, 68, 64, 16);
  deck(0, 6, 23, 154, 74);
  for (let s of [-1, 1]) {
    ramp(15 * s, 6, 31, 60, 6, 18);
    parapet(s * 7.5, 18, 60.4, 6, 0.72);
    parapet(s * 25, 18, 60.4, 11, 0.72);
    parapet(s * 31.6, 18, 68, 0.68, 16, 1.24);
    parapet(s * 17, 18, 75, 29, 0.72);
    bags(s * 3.88, 18, 62.5, 4);
    crate(8 * s, 18, 68, 1.16);
    crate(9.6 * s, 18, 67.8);
    parapet(8 * s, 18, 71.2, 2, 2, 4.8);
    for (let i = 0; i < 8; i++)
      box('stone', white, s * (6.7 + rng() * 3), 18.2, 69 + rng(), 0.55, 0.4, 0.63, 0.12, i, 0.28);
  }
  arch(0, 21.8, 71.2, 7.8, 1.7);
  parapet(0, 18, 60.4, 6.6, 0.67, 0.72);
  crate(-22, 18, 64);
  drum(-23.5, 18, 63);
  drum(10, 18, 66);
  emplacement(27, 18, 64);
  emplacement(-27, 18, 65);
  // Church square and two lines of houses.
  for (const params of [
    [24, 25, 10, 12, 7],
    [-29, 25, 13, 14, 10, true],
    [-20, 4, 11, 9, 6],
    [-40, -6, 10, 9, 10],
    [43, 21, 12, 13, 10],
    [48, -4, 11, 10, 7, true],
    [-48, 31, 9, 12, 6],
    [35, 47, 12, 11, 7],
    [-42, 48, 13, 12, 10],
    [26, 6, 10, 12, 7],
    [60, 37, 11, 13, 7],
    [-59, 5, 11, 13, 7],
    [-29, 49, 9, 10, 6],
    [4, 43, 9, 8, 5, true],
  ])
    house(...params);
  // Stone stair runs meet the unguarded edges of the three flat roofs.
  ramp(-24.1, 2.6, 32, 45, 16, 6);
  ramp(49.5, 2.6, 1, 11.5, 13, 6);
  ramp(6.7, 2.6, 31, 39, 6, 11);
  const cx = 24,
    cz = -6;
  solid('stone', cx, 16.5, cz, 7, 21, 7);
  for (const s of [-1, 1]) for (const t of [-1, 1]) solid('stone', cx + s * 3, 29, cz + t * 3, 1.07, 4.1, 1.07);
  box('stone', white, cx, 31.2, cz, 7.8, 0.64, 7.8);
  add('slate', new T.ConeGeometry(5.9, 10, 4), white, cx, 36.45, cz, 1, 1, 1, 0, Math.PI / 4);
  box('solid', iron, cx, 42, cz, 0.13, 3, 0.13);
  box('solid', iron, cx, 42.5, cz, 1.75, 0.15, 0.15);
  const face = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#312822';
    c.fillRect(0, 0, 256, 256);
    c.translate(128, 128);
    c.fillStyle = '#f1d8a2';
    c.beginPath();
    c.arc(0, 0, 118, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#132028';
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      c.fillRect(-4, 90, 8, 20);
    }
    c.fillRect(-5, -77, 10, 88);
    c.rotate(2.2);
    c.fillRect(-6, -58, 12, 71);
  });
  mesh(scene, new T.CircleGeometry(1.92, 32), new T.MeshLambertMaterial({ map: face }), cx, 24, cz + 3.53);
  for (let y of [21.5, 27]) box('stone', white, cx, y, cz, 7.6, 0.38, 7.6);
  flag(cx, 16, cz + 3.62, 1.58);
  bags(cx, 27.2, cz + 2.2);
  watch(0, 16, 11, -8);
  watch(-42, 10, 16, 12.5);
  watch(57, -23, 16, 13);
  watch(-58, -60, 15, -13);
  for (let x of [-55, -31, -10, 12, 34, 55]) {
    const z = x % 2 ? 16 : 1;
    bags(x, 6, z + 2.3);
    drum(x + 2.5, 6, z);
    crate(x - 2.8, 6, z - 2);
  }
  drum(-4, 6, 37);
  bags(-6, 6, 39);
  // Rail viaduct, abutments and maintenance road to the spillway.
  deck(0, 17, -34, 138, 9, 'cobble', 1.85);
  for (let s of [-1, 1]) {
    deck(s * 65, 6, -48, 24, 68);
    ramp(s * 63, 9, -105, -82, 24, 6);
    ramp(s * 65, 7, -29.5, -8, 17, 6);
    ramp(s * 66, 7, -60, -38.5, 6, 17);
    for (let x = -54; x <= 54; x += 18) parapet(x, 17, -34 + s * 4.35, 10, 0.39, 0.61);
    box('solid', iron, 0, 17.16, -34 + s * 0.93, 133, 0.15, 0.12);
    for (let i = 0; i < 3; i++) drum(s * (12 + i * 18), 17, -32);
  }
  for (let x = -58; x <= 58; x += 1.1) box('timber', oak, x, 17.06, -34, 0.27, 0.09, 3);
  for (let x = -54; x <= 54; x += 18) {
    solid('stone', x, 1, -34, 4, 29, 8.4);
    if (x < 54) arch(x + 9, 6.3, -34, 8.65, 8.49);
    box('stone', white, x, 14.7, -34, 4.7, 0.57, 9.15);
  }
  deck(0, 24, -111, 155, 12, 'concrete', 1);
  emplacement(-15, 24, -107.6);
  emplacement(16, 24, -107.6);
  solid('concrete', 0, 3.5, -112, 154, 39, 7);
  for (let i = -7; i <= 7; i++) {
    const x = i * 10;
    box('concrete', 0xddd5c8, x, 4, -106.6, 1.62, 40, 4, -0.085);
    if (i % 3 === 0) {
      box('concrete', white, x, 19, -103.9, 4.35, 9.8, 3);
      flag(x, 19, -102.36, 1.5);
      bags(x, 24, -105.3);
    } else {
      parapet(x, 24, -105.4, 7, 0.6, 0.74);
      drum(x + 3, 24, -108);
    }
    if (i % 4 === 0) {
      crate(x - 4, 24, -111, 2);
      add('solid', cylinder, iron, x, 2, -101, 1.22, 36, 1.22, -0.28);
    }
  }
  for (const x of [-48, 18, 44]) {
    solid('concrete', x, 27, -115, 7.6, 6, 4);
    box('solid', iron, x, 28, -112.91, 6.7, 1.5, 0.2);
    box('concrete', white, x, 30, -115, 8.8, 0.55, 4.8);
  }
  for (let x = -75; x <= 75; x += 5) box('solid', iron, x, 24.7, -116, 0.1, 1.4, 0.1);
  // Freight line telegraph poles and sagging paired wires.
  for (let i = 0; i <= 5; i++) {
    const x = -60 + 24 * i;
    solid('timber', x, 19.85, -37.3, 0.19, 6.1, 0.19);
    for (let k of [-1, 1]) {
      box('solid', iron, x, 22.28, -37.3, 0.13, 0.14, 2.1);
      box('solid', 0xe2dbc1, x, 22.48, -37.3 + k * 0.88, 0.16, 0.37, 0.15);
      if (i === 5) continue;
      const wire = (u) => v(x + 24 * u, 22.62 - 1.26 * Math.sin(u * Math.PI), -37.3 + k * 0.88);
      for (let j = 0; j < 8; j++) beam('solid', iron, wire(j / 8), wire((j + 1) / 8), 0.034);
    }
  }
  box('solid', iron, 0, 25.3, -116, 152, 0.1, 0.1);
  // Pine groves, cover and weathered courtyard arches.
  for (let i = 0; i < 190; i++) {
    const x = (i % 2 ? -1 : 1) * (33 + 43 * rng()),
      z = -13 + 70 * rng(),
      h = 7 + 12 * rng();
    if ((Math.abs(x) < 58 && (Math.abs(z - 25) < 10 || Math.abs(z - 1) < 9)) || Math.abs(Math.abs(x) - 58) < 6)
      continue;
    if (solids.some((s) => x > s.x1 - 1 && x < s.x2 + 1 && z > s.z1 - 1 && z < s.z2 + 1 && s.y2 > 6)) continue;
    add('timber', cylinder, oak, x, 9, z, 0.21, 7, 0.21);
    block(x, 9, z, 0.45, 7, 0.45);
    for (let j = 0; j < 3; j++) add('pines', tree, white, x, 5.7 + h / 2, z, h * 0.56, h, 1, 0, (j * Math.PI) / 3);
  }
  for (const x of [-9, 8]) {
    for (const side of [-1, 1]) solid('stone', x + side * 3, 7.8, -10, 1, 3.6, 1);
    arch(x, 9.5, -10, 3, 1);
  }
  for (let s of [-1, 1]) {
    // Broken gate pillars and loose masonry left from the bombardment.
    for (let j = 0; j < 3; j++) {
      parapet(s * (13 + j * 1.25), 6, 12, 1.22, 1.04, 1.1 + j * 0.82);
      for (let i = 0; i < 9; i++)
        box('stone', 0xdbc8a7, s * (12 + rng() * 5), 6.16, 12 + rng() * 3, 0.69, 0.39, 0.55, 0.26, i, 0.2);
    }
    crate(s * 6, 6, 27);
    bags(s * 7, 6, 28, 5);
    drum(s * 7.5, 6, 26.2);
    for (let i = 0; i < 3; i++) {
      const x = s * (4.2 + rng() * 2),
        z = 4 + rng() * 12;
      for (let j = 0; j < 2; j++) add('pines', tree, 0xe1ebba, x, 9.7, z, 4, 9, 1, 0, i * 0.58 + j * 1.57);
    }
  }
  for (let i = 0; i < 100; i++) {
    const x = (rng() - 0.5) * 60,
      z = 61 + rng() * 12;
    box('stone', 0xbca991, x, 18.04, z, 0.06 + rng() * 0.26, 0.08, 0.1 + rng() * 0.22, 0.1, i, 0.11);
  }
  kit.finish();
  const water = mesh(
    scene,
    new T.PlaneGeometry(920, 920),
    new T.MeshPhongMaterial({ color: 0x367482, shininess: 75 }),
    0,
    -12,
    -15
  );
  water.rotation.x = -Math.PI / 2;
  return { sky, mats, floors, solids, barrels, posts };
}
