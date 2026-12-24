import * as T from '../vendor/three-0.170.0.module.min.js';
import { Kit, texture, surface, iron, dull, bright, randomStream } from './kit.js';
import { aggregate } from './shaders.js';

const steel = 0x3c4343,
  black = 0x202526,
  cement = 0xb8b4a7,
  yellow = 0xe9ae36,
  red = 0xb42f1c;
const rot = [0, Math.PI / 2, 0];

export function compound(scene) {
  const rand = randomStream(17),
    walls = [],
    k = new Kit();
  const map = aggregate(false);
  const concrete = surface({ map, bumpMap: map, bumpScale: 0.4 });
  concrete.userData.tile = 0.21;
  const paint = surface({ map, metalness: 0.23, roughness: 0.51 });
  paint.userData.tile = 0.56;
  const glass = surface({ color: 0x88b1b9, roughness: 0.14, transparent: true, opacity: 0.39 });
  const chain = surface({
    map: texture(256, 256, c => {
      c.strokeStyle = '#535757';
      c.lineWidth = 2;
      for (let i = -256; i <= 256; i += 16) {
        c.beginPath();
        c.moveTo(i, 0);
        c.lineTo(i + 256, 256);
        c.moveTo(i, 256);
        c.lineTo(i + 256, 0);
        c.stroke();
      }
    }),
    side: T.DoubleSide,
    alphaTest: 0.39,
  });
  chain.userData.tile = 0.46;
  const collider = (x, z, w, h, d, bottom = 0) => walls.push({ x, z, w, h, d, bottom });
  function block(x, z, w, h, d, color = cement, mat = concrete, bottom = 0) {
    k.box(color, x, (h + bottom) / 2, z, w, h - bottom, d, mat);
    collider(x, z, w, h, d, bottom);
  }
  function sign(x, y, z, w, h, label, bg = '#222929', color = '#eee4c8', side = false) {
    const tex = texture(512, 172, (c, a, b) => {
      c.fillStyle = bg;
      c.fillRect(0, 0, a, b);
      c.fillStyle = c.strokeStyle = color;
      c.lineWidth = 4;
      c.strokeRect(7, 7, a - 14, b - 14);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 130px Barlow, sans-serif';
      c.fillText(label, a / 2, 79, a - 54);
      for (let j = 0; j < 950; j++) {
        c.fillStyle = '#27211c47';
        c.fillRect(rand() * a, rand() * b, 1 + rand() * 7, rand() * 3);
      }
    });
    k.box(0xffffff, x, y, z, w, h, 0.024, surface({ map: tex }), side ? rot : undefined);
  }
  function crate(x, z, level = 1) {
    collider(x, z, 1.43, 1.28 * level, 1.43);
    for (let l = 0; l < level; l++) {
      const y = 0.64 + l * 1.28;
      k.box(0xce995b, x, y, z, 1.33, 1.24, 1.33, concrete);
      for (const s of [-1, 1]) {
        k.box(0xf6c988, x + s * 0.62, y, z, 0.15, 1.28, 1.43, concrete);
        k.box(0x46453c, x + s * 0.46, y, z, 0.044, 1.26, 1.38, iron);
        k.box(0xf6c988, x, y + s * 0.53, z, 1.4, 0.16, 1.41, concrete);
        k.box(0xf6c988, x + s * 0.68, y, z, 0.06, 0.12, 1.48, concrete, [0.69, 0, 0]);
        for (const u of [-1, 1]) k.box(steel, x + s * 0.63, y + u * 0.56, z, 0.15, 0.11, 1.45, iron);
      }
      k.box(0xeec38a, x, y, z + 0.67, 1.33, 0.13, 0.067, concrete, [0, 0, 0.73]);
    }
  }
  function freight(x, z, color, floor = 0) {
    const y = floor + 1.38;
    block(x, z, 6.46, floor + 2.76, 2.64, color, paint, floor);
    for (const side of [-1, 1]) {
      for (let i = -3; i < 3.1; i += 0.25) k.box(color, x + i, y, z + 1.33 * side, 0.13, 2.54, 0.09, paint);
      for (let i = -1; i <= 1; i += 0.64)
        k.rod(0x96958b, [x + side * 3.31, floor + 0.08, z + i], [x + side * 3.31, floor + 2.67, z + i], 0.04, iron);
      for (let j = -0.9; j <= 0.9; j += 0.45) k.box(color, x + side * 3.24, y + j, z, 0.07, 0.3, 2.41, paint);
      for (const s of [-1, 1]) {
        k.box(color, x, y + side * 1.3, z + s * 1.34, 6.52, 0.15, 0.14, paint);
        k.box(color, x + side * 3.2, y, z + s * 1.32, 0.17, 2.76, 0.17, paint);
        k.box(0xaaa69b, x + side * 3.34, y - 0.53, z + s * 0.62, 0.09, 0.054, 0.47, iron);
      }
    }
    k.box(0xe0d9c1, x + 2.43, y + 0.58, z + 1.39, 0.52, 0.32, 0.02);
    k.box(0xefb129, x - 2.57, y + 0.46, z + 1.39, 0.36, 0.36, 0.024, dull, [0, 0, 0.785]);
    for (let l = 0; l < 4; l++)
      k.box(black, x + 2.46, y + 0.66 - 0.042 * l, z + 1.405, 0.26 + rand() * 0.19, 0.022, 0.01);
  }
  function barrier(x, z) {
    block(x, z, 3.65, 0.4, 0.75);
    k.box(cement, x, 0.61, z, 3.65, 0.73, 0.35, concrete);
    for (const s of [-1, 1]) {
      k.box(cement, x, 0.46, z + s * 0.233, 3.65, 0.38, 0.16, concrete, [-0.56 * s, 0, 0]);
      k.box(black, x, 0.83, z + s * 0.183, 3.56, 0.23, 0.015);
      for (let i = -4; i <= 4; i++)
        k.box(yellow, x + i * 0.395, 0.83, z + s * 0.195, 0.18, 0.269, 0.018, dull, [0, 0, 0.56]);
    }
    walls[walls.length - 1].h = 0.98;
  }
  // Armory: two open roll-up bays, a side exit, trussed roof and stores.
  block(-3, -16.65, 22, 5.9, 0.5);
  block(-13.8, -12.5, 0.4, 5.9, 8);
  block(7.8, -14.6, 0.4, 5.9, 4);
  block(7.8, -8.6, 0.4, 5.9, 2);
  for (const [x, width] of [
    [-11.7, 4.6],
    [-4, 1.5],
    [6.6, 2.8],
  ])
    block(x, -8, width, 5.9, 0.54);
  block(-3, -8, 22, 5.9, 0.56, cement, concrete, 3.88);
  block(-3, -12.2, 22.7, 5.94, 9.7, steel, paint, 5.64);
  for (let x = -14; x < 8.2; x += 0.24) k.box(0x757b79, x, 5.01, -7.66, 0.115, 1.59, 0.14, paint);
  for (const y of [4.16, 5.84]) k.box(steel, -3, y, -7.54, 22.5, 0.17, 0.23, iron);
  sign(0.95, 5, -7.47, 6.35, 1.24, 'ARMORY   //   07');
  sign(-11.45, 2.45, -7.69, 2.3, 0.87, 'DANGER', '#9c251a');
  sign(6.47, 2.12, -7.69, 1.68, 0.78, 'NO ENTRY', '#9c251a');
  for (const x of [-9.31, -4.83, -3.16, 5.15]) {
    k.box(steel, x, 2.06, -7.67, 0.18, 4.12, 0.31, iron);
    k.rod(yellow, [x, 0, -7.15], [x, 1.1, -7.15], 0.105);
    k.rod(black, [x, 0.68, -7.15], [x, 0.86, -7.15], 0.108);
  }
  for (const x of [-12, -7, -2, 3, 6]) {
    k.box(steel, x, 5.47, -12, 0.24, 0.6, 8, iron);
    for (const z of [-9.4, -13.6]) {
      k.box(steel, x, 4.55, z, 2.38, 0.16, 0.59, iron);
      for (const s of [-1, 1]) {
        k.rod(0xffffff, [x - 1.1, 4.41, z + 0.13 * s], [x + 1.1, 4.41, z + 0.13 * s], 0.052, bright);
        k.rod(black, [x + s, 4.51, z], [x + s, 5.72, z], 0.018);
      }
    }
  }
  for (const x of [-7, 2]) {
    const bulb = new T.PointLight(0xd2f6fa, 29, 9);
    bulb.position.set(x, 3.9, -12);
    scene.add(bulb);
  }
  for (const x of [-10, -4, 3]) {
    collider(x, -15.48, 4.5, 3.04, 1);
    for (const u of [-2.2, 0, 2.2]) for (const z of [-15.92, -15]) k.box(steel, x + u, 1.52, z, 0.09, 3.05, 0.09, iron);
    for (let y = 0.24; y < 3.1; y += 0.9) {
      k.box(0x425970, x, y, -15.45, 4.55, 0.11, 1.09, iron);
      for (let j = -2; j < 2; j++) {
        if (rand() > 0.74) continue;
        k.box(rand() > 0.5 ? 0x54562f : 0x9f845e, x + j + 0.5, y + 0.34, -15.45, 0.91, 0.59, 0.74);
        k.box(black, x + j + 0.5, y + 0.44, -15.064, 0.19, 0.06, 0.03);
      }
    }
  }
  k.rod(steel, [-13, 4.68, -11], [7.7, 4.68, -11], 0.23, iron);
  for (let x = -13; x < 8; x += 2) k.rod(black, [x, 4.68, -11], [x + 0.1, 4.68, -11], 0.242);
  for (const p of [
    [-11, -10],
    [-4, -12, 2],
    [-2.5, -12],
    [4, -10],
    [6, -12, 2],
    [-6, 2, 2],
    [-4.5, 2],
    [-6, 3.55],
    [-14, 8, 2],
    [-14, 6.45],
    [9, 10],
    [10.5, 10, 2],
    [12, -5, 2],
    [13.5, -5],
    [17, -13],
  ])
    crate(...p);
  freight(-11, -2.6, 0x356f74);
  freight(-11, -2.6, 0xa84d33, 2.76);
  freight(-9.7, 10.6, 0x698580);
  freight(13.8, -8.7, 0x9c523d);
  freight(14.4, 6.8, 0x32636b);
  freight(14.4, 6.8, 0x566d57, 2.76);
  sign(-11.45, 1.63, -1.17, 3.54, 0.84, 'PACIFIC', '#29484d');
  barrier(-3.18, 6.73);
  barrier(4.65, -4);
  barrier(4.44, 14.36);
  barrier(-16.75, 12.3);
  barrier(14, 1);
  // Gatehouse, boom, warning beacon and cones.
  block(9.68, -0.3, 3.24, 1.22, 3.2);
  block(9.68, -0.3, 3.74, 3.6, 3.7, steel, paint, 3.24);
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) k.box(steel, 9.68 + 1.5 * s, 2.2, -0.3 + 1.53 * q, 0.14, 2.1, 0.14, iron);
    k.box(0xffffff, 9.68 + 1.52 * s, 2.22, -0.3, 0.02, 2, 3, glass);
    k.box(0xffffff, 9.68, 2.22, -0.3 + 1.52 * s, 3, 2, 0.02, glass);
    k.box(steel, 9.68, 2.22, -0.3 + 1.54 * s, 0.08, 2, 0.08, iron);
  }
  walls[walls.length - 2].h = 3.25;
  k.box(black, 9.7, 1.59, -0.38, 0.86, 0.67, 0.31);
  sign(9.68, 0.72, 1.33, 2.65, 0.72, 'CHECKPOINT');
  k.rod(0xda220a, [9.7, 3.61, 0], [9.7, 3.86, 0], 0.14, bright);
  for (const [x, z] of [
    [7.7, 1.4],
    [11.5, 1.6],
    [7.5, 2.5],
    [-9.13, -6.22],
    [-1.14, 6.37],
    [5.48, 13.6],
  ]) {
    k.box(black, x, 0.035, z, 0.49, 0.07, 0.49);
    k.add(new T.CylinderGeometry(0.042, 0.19, 0.65, 10), 0xe84d17, x, 0.38, z, 1, 1, 1);
    k.rod(0xe9e3d3, [x, 0.43, z], [x, 0.54, z], 0.113);
  }
  // Stencilled parking lines with gaps and worn edges.
  for (const x of [-7.35, -2.55, 2.54, 7.34])
    for (let z = -14; z <= 14; z++) {
      if (rand() > 0.82) continue;
      k.box(0xffc456, x, 0.005, z, 0.105, 0.008, 0.65 + 0.35 * rand(), concrete);
    }
  for (let x = -2; x <= 2; x += 0.5) k.box(0xffcf76, x, 0.006, -7, 0.22, 0.01, 1.19, paint, [0, -0.55, 0]);
  jeep(k, 5.42, 5.67);
  collider(5.42, 5.67, 2.58, 2.19, 4.76);
  k.finish(scene);
  // Compound perimeter and distant silhouettes.
  for (const s of [-1, 1]) {
    block(s * 20, 0, 0.04, 3.83, 34, 0xffffff, chain);
    block(0, s * 17, 40, 3.83, 0.04, 0xffffff, chain);
    for (let i = -20; i <= 20; i += 2.5) {
      for (const [x, z] of [
        [i, s * 17],
        [s * 20, i * 0.85],
      ]) {
        k.rod(steel, [x, 0, z], [x, 4.33, z], 0.058, iron);
        if (i % 10 === 0) {
          k.rod(black, [x, 0, z], [x, 8, z], 0.09);
          k.box(steel, x, 7.5, z, 1.4, 0.15, 0.2);
          for (const t of [-0.5, 0.5]) {
            k.box(black, x + t, 7.64, z, 0.63, 0.44, 0.4);
            k.box(0xffefbf, x + t, 7.64, z + 0.21, 0.55, 0.37, 0.04, bright);
          }
        }
      }
    }
    for (const y of [0.22, 3.77, 4.1, 4.28]) {
      k.rod(steel, [-20, y, 17 * s], [20, y, 17 * s], y < 4 ? 0.048 : 0.012);
      k.rod(steel, [20 * s, y, -17], [20 * s, y, 17], y < 4 ? 0.048 : 0.012);
    }
    for (let i = -20; i < 20; i += 10)
      for (let j = 0; j < 12; j++) {
        const at = t => [i + t * 10, 7.88 - 3 * t * (1 - t), 17 * s];
        k.rod(black, at(j / 12), at((j + 1) / 12), 0.022);
      }
  }
  for (const [x, z] of [
    [-16, -14],
    [13, -15],
    [-16, 22],
    [25, 6],
  ]) {
    if (z < 17 && x < 20) collider(x, z, 3.55, 9.7, 3.55);
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        k.rod(steel, [x + s * 1.6, 0, z + t * 1.6], [x + s * 1.6, 9, z + t * 1.6], 0.125);
        k.rod(steel, [x + s * 1.6, 0, z + t * 1.6], [x - s * 1.6, 6.12, z + t * 1.6], 0.07);
      }
    k.box(steel, x, 6.12, z, 4.4, 0.32, 4.4);
    k.box(0x767759, x, 6.75, z, 3.6, 1.21, 3.6, paint);
    k.box(0x263636, x, 8, z, 3.12, 1.4, 3.12);
    k.box(black, x, 8.92, z, 4.6, 0.31, 4.6);
    k.rod(steel, [x, 9, z], [x, 13, z], 0.04);
    k.rod(0xff3d14, [x, 13, z], [x, 13.18, z], 0.089, bright);
  }
  const leaves = surface({
    side: T.DoubleSide,
    alphaTest: 0.34,
    map: texture(512, 128, c => {
      // A silhouette of individual leaflets on a curved frond, not flat fans.
      c.fillStyle = '#b3c390';
      c.fillRect(0, 62, 499, 4);
      for (let x = 31; x <= 485; x += 6)
        for (const s of [-1, 1]) {
          const reach = (0.55 + rand() * 0.45) * Math.sin((x / 512) ** 0.72 * Math.PI);
          c.fillStyle = rand() > 0.5 ? '#dfe4cf' : '#a4af8f';
          c.beginPath();
          c.moveTo(x, 64);
          c.quadraticCurveTo(x + 4, 64 + s * 26 * reach, x + 19 + 28 * rand(), 64 + s * 61 * reach);
          c.lineTo(x + 7, 64);
          c.fill();
        }
    }),
  });
  const frond = new T.PlaneGeometry(1, 1, 9, 1),
    positions = frond.attributes.position;
  for (let j = 0; j < positions.count; j++) {
    const u = positions.getX(j) + 0.5,
      v = positions.getY(j);
    positions.setXYZ(j, u, 1.08 * u - 1.46 * u * u + v * 0.2, v * 0.37);
  }
  frond.computeVertexNormals();
  for (let i = 0; i < 65; i++) {
    const a = rand() * 6.28,
      r = 26 + rand() * 16,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      h = 5 + rand() * 11;
    k.rock(0x556059, x * 1.7, -5, z * 1.7, 14, 10 + rand() * 12, 14);
    const lean = rand() * 3.5 - 1.75;
    k.rod(0x4b4638, [x, 0, z], [x + lean, h, z], 0.156);
    for (let j = 0; j < 13; j++) {
      const size = 2.56 + rand() * 2.2;
      k.add(frond, j % 2 ? 0x475334 : 0x68794b, x + lean, h, z, size, size, size, leaves, [
        0,
        j * 2.4,
        rand() * 0.82 - 0.32,
      ]);
    }
  }
  for (const s of [-1, 1])
    for (const z of [-7, 9]) {
      const x = s * 19.5;
      k.rod(0x3c372e, [x, 0, z], [x, 10, z], 0.145);
      k.box(steel, x, 9.2, z, 1.85, 0.179, 0.162);
      for (const u of [-0.7, 0.7]) {
        k.rod(steel, [x + u, 9.25, z], [x + u, 9.54, z], 0.056);
        const point = t => [x + u - (x + u - 3 * s) * t, 9.5 - 6.5 * t * (1 - t) - 2.23 * t, z - (z < 0 ? 10 : -8) * t];
        for (let j = 0; j < 18; j++) k.rod(black, point(j / 18), point((j + 1) / 18), 0.029);
      }
      k.rod(steel, [3 * s, 0, Math.sign(z) * 17], [3 * s, 7.28, Math.sign(z) * 17], 0.091);
    }
  k.finish(scene, false);
  return walls;
}

function jeep(k, x, z) {
  const camo = surface({
    map: texture(256, 256, c => {
      c.fillStyle = '#717356';
      c.fillRect(0, 0, 256, 256);
      const rand = randomStream(231);
      for (let i = 0; i < 60; i++) {
        c.fillStyle = ['#373e31', '#95916b', '#555e44', '#232e2a'][i % 4];
        const u = rand() * 256,
          v = rand() * 256;
        for (let j = 0; j < 8; j++) {
          c.beginPath();
          c.ellipse(u + rand() * 44, v + rand() * 29, rand() * 27, rand() * 18, rand(), 0, 7);
          c.fill();
        }
      }
    }),
  });
  camo.userData.tile = 0.45;
  const b = (color, u, h, v, w, d, l, m, rot) => k.box(color, x + u, h, z + v, w, d, l, m, rot);
  const rubber = 0x181c1e;
  b(rubber, 0, 0.57, 0, 2.15, 0.43, 4.1);
  b(0xffffff, 0, 0.98, 0, 2.19, 0.74, 4.22, camo);
  b(0xffffff, 0, 1.33, 1.28, 2.24, 0.14, 1.54, camo);
  b(0x253537, 0, 1.7, -0.7, 2.03, 0.94, 2.51, iron);
  b(0xffffff, 0, 2.18, -0.79, 2.23, 0.16, 2.73, camo);
  b(steel, 0, 0.65, 2.21, 2.45, 0.23, 0.23, iron);
  for (let i = -4; i <= 4; i++) b(rubber, i * 0.145, 1.07, 2.12, 0.083, 0.36, 0.04);
  for (const s of [-1, 1]) {
    b(0xffffff, s * 0.99, 1.72, 0.44, 0.12, 0.93, 0.16, camo, [-0.22, 0, 0]);
    b(black, s * 1.22, 1.67, 0.51, 0.15, 0.22, 0.28, iron);
    b(0xffffff, s * 1.03, 1.75, -0.52, 0.1, 0.84, 0.15, camo);
    b(black, s * 0.43, 0.75, 2.32, 0.12, 0.66, 0.12, iron);
    k.rod(0xffe9b2, [x + s * 0.88, 1.05, z + 2.11], [x + s * 0.88, 1.05, z + 2.16], 0.139, bright);
    for (const t of [-1, 1]) {
      const u = x + s * 1.08,
        v = z + t * 1.36;
      b(0xffffff, s, 1.2, t * 1.36, 0.6, 0.16, 1.46, camo);
      k.rod(rubber, [u - 0.21, 0.55, v], [u + 0.21, 0.55, v], 0.53);
      k.rod(steel, [u, 0.55, v], [u + s * 0.24, 0.55, v], 0.33, iron);
      for (let j = 0; j < 18; j++) {
        const a = (j * Math.PI) / 9;
        k.box(rubber, u, 0.55 + 0.537 * Math.cos(a), v + 0.537 * Math.sin(a), 0.47, 0.07, 0.105, dull, [a, 0, 0]);
        if (j % 3 === 0)
          k.rod(
            cement,
            [u + s * 0.23, 0.55 + 0.21 * Math.cos(a), v + 0.21 * Math.sin(a)],
            [u + s * 0.26, 0.55 + 0.21 * Math.cos(a), v + 0.21 * Math.sin(a)],
            0.03,
            iron
          );
      }
    }
  }
  k.rod(rubber, [x, 1.27, z - 2.08], [x, 1.27, z - 2.46], 0.51);
  k.rod(steel, [x, 1.27, z - 2.45], [x, 1.27, z - 2.51], 0.29, iron);
}
