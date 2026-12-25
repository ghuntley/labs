import * as T from '../../skyspine/vendor/three.module.min.js';
import { Batch, group, mesh, paint, surface, windowPool } from '../../skyspine/js/geometry.js';
import { block, sector, random, height, LENGTH, HEIGHT, RAMP, LIP, RUN, KICK_HEIGHT } from './course.js';
import { asphalt, crop, grasses, tree } from './paint.js';

function quad(b, color, a, c, d, e, u = 1, v = 1) {
  const put = (p, x, y) => b.vertex(new T.Vector3(...p), color, x, y);
  b.quad(put(a, 0, 0), put(c, u, 0), put(d, u, v), put(e, 0, v));
}
function card(b, color, x, y, z, w, h, angle = 0) {
  const u = Math.cos(angle) * w / 2, v = Math.sin(angle) * w / 2;
  quad(b, color, [x - u, y, z - v], [x + u, y, z + v], [x + u, y + h, z + v], [x - u, y + h, z - v]);
}
function ramp(b, x, y, z, width, h, run, side, line) {
  const blue = 0x035aff, edge = 0x02baff, ink = 0x042375;
  const tilt = Math.atan(h / run) * side, len = Math.hypot(run, h);
  function deck(c, dx, t, w, l, rot = 0, lift = 0.008) {
    b.box(c, x + dx, y + t * h + lift, z + (1 - t) * run * side, w, 0.016, l, [tilt, rot, 0]);
  }
  deck(blue, 0, 0.5, width, len, 0, -0.005);
  b.box(ink, x, y + h / 2, z, width, h, 0.13);
  for (const d of [-1, 1]) {
    const u = (width / 2 - 0.05) * d;
    if (line) deck(0xffca0a, line * d, 0.5, 0.046, len, 0, 0.022);
    deck(edge, u, 0.5, 0.09, len);
    for (let j = 0; j < 8; j++) {
      const t = (j + 0.5) / 8;
      b.box(ink, x + u, y + h * t / 2 - 0.08, z + side * (1 - t) * run, 0.08, h * t, run / 8);
      if (!(j % 2)) deck(0xe4f6ff, u, t, 0.096, 0.62, 0, 0.014);
    }
    for (let j = 0; j < 3; j++) deck(0xdff9ff, 0.19 * width * d, 0.58 + j * 0.12, width * 0.438, 0.22, d * -0.5);
  }
  for (const t of [0.25, 0.5, 0.75]) deck(0x103fbe, 0, t, width, 0.024);
}
function hay(b, x, y, z, size, dir = 1) {
  const p = d => [x + size * d * dir, y + size * 0.6, z];
  b.tube(0xe0a334, p(-0.75), p(0.75), size * 0.63, size * 0.63, 15);
  for (const d of [-1, 1]) {
    b.tube(0x9f6c26, p(d * 0.42), p(d * 0.46), size * 0.637, size * 0.637, 15);
    for (let i = 1; i <= 5; i++) b.tube(i % 2 ? 0xc88a31 : 0xdfa746, p(d * 0.75), p(d * (0.75 + 0.005 * i)), size * (0.65 - i * 0.11));
  }
}
function farm(b, x, y, z) {
  b.box(0xb04325, x, y + 2.1, z, 12, 4.2, 8);
  for (const d of [-1, 1]) {
    b.box(0x3e3836, x, y + 5.4, z + d * 2.21, 13, 0.28, 5.3, [d * 0.56, 0, 0]);
    b.box(0xf2dcb1, x + d * 5.85, y + 2.07, z + 4, 0.26, 4.1, 0.26);
    b.box(0x6b2e21, x + d * 1.54, y + 1.7, z + 4.02, 3, 3.4, 0.1);
    b.box(0xffe7c7, x + d * 1.55, y + 1.72, z + 4.12, 0.14, 4.45, 0.12, [0, 0, d * 0.72]);
    b.box(0xffe7c7, x + d * 3, y + 1.73, z + 4.12, 0.19, 3.56, 0.14);
  }
  b.box(0xffe7c7, x, y + 3.5, z + 4.12, 6.35, 0.2, 0.15);
  b.tube(0xbbb5aa, [x + 8, y - 1, z], [x + 8, y + 7, z], 1.8, 1.8, 14);
  b.tube(0x7e8080, [x + 8, y + 7, z], [x + 8, y + 8, z], 2, 0.21);
}
export function roads(scene) {
  const hard = paint(), tar = paint(asphalt()), meadow = paint(crop(false)), dirt = paint(crop(true));
  const plants = [tree(false, 0), tree(false, 1), tree(true, 0), grasses()].map(map =>
    new T.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.39, side: T.DoubleSide }));
  const tiles = windowPool(1, 1, () => {
    const root = group(scene);
    const mats = [hard, tar, meadow, dirt, ...plants];
    const strips = mats.map((mat, i) => {
      const m = surface(root, mat, i === 0 || i >= 4 && i < 7);
      m.receiveShadow = i < 4;
      return m;
    });
    return {
      fill(id) {
        const model = block(id), rng = random(id, 2307), start = id * LENGTH + 66;
        const parts = mats.map(() => new Batch(true));
        const [b, road, grass, soil, birch, lime, pine, verge] = parts;
        const nearRoad = s => model.gates.some(g => Math.abs(g.s - s) < 6);
        // Separate indices at the gravel strip preserve sharp edges without
        // a floating decal. Repeat the grain in metres, not per section.
        for (let i = 0; i < LENGTH; i += 2) {
          const lo = start + i, y = height(lo), v = height(lo + 2);
          const strip = (batch, left, right, color, rise, repeat, scale) => {
            const p = (x, dz) => new T.Vector3(x, (dz ? v : y) + rise, -i - dz);
            const n = batch.vertex(p(left, 0), color, 0, i / scale);
            batch.vertex(p(right, 0), color, repeat, i / scale);
            batch.vertex(p(right, 2), color, repeat, (i + 2) / scale);
            batch.vertex(p(left, 2), color, 0, (i + 2) / scale);
            batch.quad(n, n + 1, n + 2, n + 3);
          };
          strip(road, -3.42, 3.42, 0xffffff, 0, 1, 13.6);
          strip(grass, -235, 235, 0xc7ce86, -0.17, 34, 12);
          for (const d of [-1, 1]) {
            const plough = (d > 0) !== !!(id & 1);
            const band = (a, z, ...args) => strip(plough && a === 7 ? soil : grass, d > 0 ? a : -z, d > 0 ? z : -a, ...args);
            band(3.41, 7, 0xfff1ba, -0.045, 0.8, 5);
            band(7, 72, plough ? 0xffecdb : 0xffd56d, -0.09, 8, 10);
          }
        }
        for (const g of model.gates) {
          const y = height(g.s), z = start - g.s;
          quad(road, 0xbfc6cf, [-185, y + 0.018, z + 4.35], [185, y + 0.018, z + 4.35], [185, y + 0.018, z - 4.35], [-185, y + 0.018, z - 4.35], 32, 1);
          for (let i = -25; i < 26; i++) b.box(0xeee9d8, i * 6, y + 0.03, z, 3.5, 0.012, 0.1);
          for (const d of [-1, 1]) {
            b.box(0xf4eedb, 0, y + 0.04, z + 3.72 * d, 310, 0.01, 0.12);
            ramp(b, g.x, y, z + d * LIP, RAMP * 2, HEIGHT, RUN, d, g.radius);
          }
        }
        if (model.kicker) ramp(b, 0, 0, start - model.kicker, 3.5, KICK_HEIGHT, 6, 1);
        for (const a of model.bales) hay(b, a.x, height(a.s), start - a.s, 1);
        for (const d of [-1, 1]) {
          for (let i = 0; i < LENGTH; i += 1) {
            const s = start + i, y = height(s);
            if (nearRoad(s)) continue;
            if (!(i % 13)) {
              const x = d * 3.91;
              b.box(0xf9f3e5, x, y + 0.38, -i, 0.11, 0.92, 0.08);
              b.box(0x212734, x, y + 0.65, -i, 0.114, 0.22, 0.092);
              b.box(d > 0 ? 0xfe3722 : 0xffde87, x, y + 0.66, -i + 0.05, 0.07, 0.09, 0.012);
            }
            if (!(i % 4) && i % 112 < 70 && !nearRoad(s + 4)) {
              const x = d * 6.1;
              b.box(0x7a5534, x, y + 0.48, -i, 0.16, 1.17, 0.16, [0, 0, rng() * 0.06]);
              for (const h of [0.4, 0.84]) b.tube(0xab8050, [x, y + h, -i], [x, height(s + 4) + h, -i - 4], 0.058, 0.058, 4);
            }
            for (let n = 0; n < 3; n++) {
              const x = d * (3.87 + n * 1.06 + rng() * 0.46);
              card(verge, n ? 0xedda86 : 0xe3efad, x, y - 0.09, -i, 1.9, 0.34 + rng() * 0.53, d * (0.58 + rng() * 0.9));
            }
            if (rng() < 0.042) hay(b, d * (9 + rng() * 34), y - 0.09, -i, rng() * 0.75 + 1.18, d);
          }
          for (let i = 0; i < 204; i++) {
            const far = i < 154, t = rng() * LENGTH, s = t + start, y = height(s);
            if (nearRoad(s)) continue;
            const cluster = (t >= 53 && t < 102) || (t > 173 && t < 210 && d < 0) || t < 9;
            if (!far && !cluster && rng() > 0.12) continue;
            const x = d * (far ? 54 + rng() * 42 : 5.4 + rng() * (cluster ? 11 : 27));
            const h = 6.8 + rng() * 9.1, type = rng() < (far ? 0.66 : 0.32) ? pine : rng() > 0.5 ? birch : lime;
            const a = rng() * 1.6 - 0.85, tone = far ? 0xa8bfbe : [0xfbffe0, 0xe6edd9, 0xf2fbc7][i % 3];
            card(type, tone, x, y - 0.3, -t, h * 0.72, h, a);
            if (!far) card(type, tone, x, y - 0.31, -t, h * 0.69, h * 0.96, a + Math.PI / 2);
          }
        }
        farm(b, id % 2 ? -29 : 29, 0, -22);
        farm(b, 36, 1, -162);
        strips.forEach((m, i) => m.fill(parts[i]));
      },
      update(id, origin) { root.position.z = origin - (id * LENGTH + 66); },
    };
  });
  return s => tiles(sector(s), s);
}
