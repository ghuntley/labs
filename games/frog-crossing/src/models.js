// Vehicles, floats, pickups and scenery. Vehicles drive toward +X.
import * as THREE from 'three';
import { Kit, G, shade } from './kit.js';
import { VEHICLES } from './course.js';

const store = new Map();
export function model(key, make) {
  let g = store.get(key);
  if (!g) { const k = new Kit(); make(k); g = k.build(); store.set(key, g); }
  return g;
}

export const PAINTS = [0xff4b3e, 0x2f8cff, 0xffc21f, 0x19c2a0, 0xff7a1a, 0xa45cf0, 0xff6fae, 0xf4f1e8];
const GLASS = [0x1d3557, 0x6fb7e8];
const TYRE = 0x24222b, HUB = 0xd8dde6, CHROME = 0xe6e9ef, DARK = 0x33313d;
const HALF_PI = Math.PI / 2;

function wheels(k, xs, r = 0.17, w = 0.4, width = 0.14) {
  for (const x of xs) for (const s of [-1, 1]) {
    k.cyl(TYRE, x, r, s * w, r, width, 1, 12, HALF_PI);
    k.cyl(HUB, x, r, s * (w + 0.01), r * 0.55, width, 1, 8, HALF_PI);
  }
}
function lamps(k, L, y, w = 0.26, back = true) {
  for (const s of [-1, 1]) {
    k.fx(1.2).ball(0xfff3c4, L / 2 - 0.02, y, s * w, 0.05, 0.075, 0.09, 0, 0, 0, 0);
    if (back) k.fx(0.9).box(0xff2a2a, -L / 2 + 0.01, y, s * w, 0.05, 0.08, 0.16);
  }
  k.fx(0);
}
function bumpers(k, L, y = 0.2, w = 0.8) {
  k.rbox(CHROME, L / 2 - 0.03, y, 0, 0.12, 0.1, w, 0.04, 0, 0, 0, 1);
  k.rbox(CHROME, -L / 2 + 0.03, y, 0, 0.12, 0.1, w, 0.04, 0, 0, 0, 1);
}
function driver(k, x, y, z, c = 0xffcfa0, hatC = 0x553322) {
  k.ball(c, x, y, z, 0.11, 0.11, 0.11, 0, 0, 0, 0);
  k.add(G.hemi(8, 3), hatC, x - 0.01, y + 0.02, z, 0.12, 0.12, 0.12);
}

const BUILD = {
  bug(k, c, L) {
    k.ball([shade(c, 0.7), c], 0, 0.36, 0, L / 2, 0.27, 0.42, 0, 0, 0, 2);
    k.ball(GLASS, -0.06, 0.55, 0, 0.42, 0.3, 0.35, 0, 0, 0, 2);
    k.ball(c, -0.08, 0.66, 0, 0.33, 0.21, 0.31, 0, 0, 0, 2);
    wheels(k, [-0.4, 0.4], 0.17, 0.36);
    lamps(k, L - 0.12, 0.42, 0.22);
    bumpers(k, L - 0.04, 0.22, 0.6);
  },
  sedan(k, c, L, taxi) {
    k.rbox([shade(c, 0.72), c], 0, 0.36, 0, L, 0.36, 0.82, 0.14);
    k.rbox(GLASS, -0.08, 0.66, 0, 0.92, 0.34, 0.7, 0.12);
    k.rbox(c, -0.1, 0.83, 0, 0.72, 0.08, 0.66, 0.04, 0, 0, 0, 1);
    for (const s of [-1, 1]) k.box(c, -0.1, 0.67, s * 0.345, 0.07, 0.28, 0.03);
    wheels(k, [-0.52, 0.52]);
    lamps(k, L, 0.4);
    bumpers(k, L + 0.04);
    if (taxi) {
      k.fx(0.8).rbox(0xfff6d0, -0.1, 0.94, 0, 0.16, 0.13, 0.36, 0.03, 0, 0, 0, 1).fx(0);
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) k.box(i % 2 ? 0x222222 : 0xffffff, -0.6 + i * 0.17, 0.4, s * 0.412, 0.17, 0.07, 0.01);
    }
  },
  taxi(k, c, L) { BUILD.sedan(k, 0xffc21f, L, true); },
  pickup(k, c, L, v) {
    k.rbox([shade(c, 0.72), c], 0, 0.38, 0, L, 0.34, 0.84, 0.1);
    k.rbox(GLASS, 0.22, 0.72, 0, 0.62, 0.4, 0.74, 0.1);
    k.rbox(c, 0.2, 0.92, 0, 0.56, 0.08, 0.74, 0.04, 0, 0, 0, 1);
    k.box(shade(c, 0.45), -0.52, 0.555, 0, 0.74, 0.02, 0.66);
    const load = v % 3;
    if (load === 0) { k.rbox(0xf2c14e, -0.52, 0.72, 0, 0.6, 0.36, 0.56, 0.08, 0, 0.1); k.box(0xb5762a, -0.52, 0.72, 0, 0.06, 0.38, 0.6, 0, 0.1); }
    else if (load === 1) for (let i = 0; i < 5; i++) k.ball(0xff7a1a, -0.72 + (i % 3) * 0.22, 0.68 + (i > 2 ? 0.14 : 0), i % 2 ? 0.14 : -0.14, 0.15, 0.12, 0.15, 0, 0, 0, 0);
    else { k.rbox(0xc8935a, -0.6, 0.72, 0.1, 0.36, 0.34, 0.36, 0.03, 0, 0.3, 0, 1); k.rbox(0xd9a86a, -0.42, 0.68, -0.18, 0.28, 0.26, 0.26, 0.03, 0, -0.2, 0, 1); }
    wheels(k, [-0.6, 0.6], 0.2);
    lamps(k, L, 0.42);
    bumpers(k, L + 0.04, 0.24);
  },
  racer(k, c, L) {
    k.rbox([shade(c, 0.7), c], 0, 0.28, 0, L, 0.26, 0.84, 0.12);
    k.ball(c, 0.45, 0.36, 0, 0.45, 0.13, 0.38);
    k.ball(GLASS, -0.12, 0.44, 0, 0.46, 0.2, 0.32, 0, 0, 0, 2);
    for (const s of [-1, 1]) k.box(0xffffff, 0.1, 0.415, s * 0.09, L * 0.86, 0.012, 0.08);
    k.box(0xffffff, -0.12, 0.638, 0, 0.4, 0.012, 0.1);
    k.rbox(DARK, -L / 2 + 0.1, 0.62, 0, 0.2, 0.05, 0.9, 0.02, 0, 0, 0, 1);
    for (const s of [-1, 1]) k.box(DARK, -L / 2 + 0.12, 0.5, s * 0.28, 0.08, 0.22, 0.04);
    wheels(k, [-0.52, 0.52], 0.18, 0.4, 0.18);
    lamps(k, L - 0.04, 0.3, 0.28);
  },
  scooter(k, c, L) {
    wheels(k, [-0.32, 0.34], 0.14, 0, 0.1);
    k.rbox(c, -0.12, 0.32, 0, 0.6, 0.2, 0.28, 0.08);
    k.rbox(c, 0.28, 0.48, 0, 0.12, 0.5, 0.3, 0.05, 0, 0, 0.25);
    k.box(DARK, 0.24, 0.76, 0, 0.05, 0.05, 0.5);
    k.rbox(0x3b4a6b, -0.08, 0.62, 0, 0.24, 0.36, 0.3, 0.1);
    driver(k, -0.04, 0.92, 0, 0xffcfa0, c);
    k.rbox(0xfff4e0, -0.42, 0.66, 0, 0.34, 0.3, 0.38, 0.04, 0, 0, 0, 1);
    k.box(0xff4b3e, -0.42, 0.815, 0, 0.2, 0.02, 0.2);
    k.fx(1.2).ball(0xfff3c4, 0.36, 0.62, 0, 0.05, 0.07, 0.07, 0, 0, 0, 0).fx(0);
  },
  kart(k, c, L) {
    wheels(k, [-0.34, 0.34], 0.19, 0.34, 0.2);
    k.rbox(c, 0, 0.36, 0, L, 0.2, 0.5, 0.08);
    k.rbox(DARK, -0.1, 0.5, 0, 0.4, 0.1, 0.3, 0.04, 0, 0, 0, 1);
    k.rbox(0x37474f, -0.08, 0.72, 0, 0.26, 0.36, 0.32, 0.1, 0, 0, -0.2);
    k.ball(0xffffff, 0, 1.0, 0, 0.15);
    k.box(0x222233, 0.12, 1.0, 0, 0.08, 0.08, 0.2);
    k.box(DARK, 0.24, 0.66, 0, 0.05, 0.05, 0.56);
    lamps(k, L, 0.38, 0.14, false);
  },
  tractor(k, c, L, v) {
    const body = [0x3fae49, 0xe23b2e, 0x2f7fe0][v % 3];
    for (const s of [-1, 1]) {
      k.cyl(TYRE, -0.38, 0.36, s * 0.36, 0.36, 0.22, 1, 14, HALF_PI);
      k.cyl(0xffc21f, -0.38, 0.36, s * 0.37, 0.2, 0.22, 1, 10, HALF_PI);
      k.cyl(TYRE, 0.52, 0.2, s * 0.32, 0.2, 0.16, 1, 12, HALF_PI);
      k.cyl(0xffc21f, 0.52, 0.2, s * 0.33, 0.1, 0.16, 1, 8, HALF_PI);
      k.rbox(body, -0.38, 0.74, s * 0.36, 0.6, 0.07, 0.26, 0.03, 0, 0, 0, 1);
    }
    k.rbox(body, 0.3, 0.52, 0, 0.95, 0.38, 0.46, 0.1);
    k.box(DARK, 0.78, 0.5, 0, 0.03, 0.26, 0.34);
    k.rbox(body, -0.35, 0.5, 0, 0.6, 0.4, 0.5, 0.06);
    k.cyl(DARK, 0.5, 0.92, 0.14, 0.04, 0.45);
    driver(k, -0.36, 1.08, 0, 0xffcfa0, 0xf2c14e);
    k.cyl(0xf2c14e, -0.36, 1.13, 0, 0.2, 0.02, 1, 10);
    k.rbox(0x3d5a99, -0.38, 0.84, 0, 0.22, 0.3, 0.3, 0.08);
    lamps(k, L, 0.6, 0.15, false);
  },
  van(k, c, L, v) {
    const [a, b] = [[0xfff4f8, 0xff7ab0], [0xf0fbff, 0x4ac0f0], [0xfffbe0, 0xffa62a]][v % 3];
    k.rbox(b, 0, 0.42, 0, L, 0.5, 0.9, 0.14);
    k.rbox(a, -0.12, 0.98, 0, L - 0.26, 0.86, 0.88, 0.2);
    k.rbox(GLASS, L / 2 - 0.3, 0.92, 0, 0.2, 0.4, 0.74, 0.08);
    for (const s of [-1, 1]) {
      k.box(0x4a3550, -0.3, 0.98, s * 0.44, 0.9, 0.36, 0.02);
      for (let i = 0; i < 5; i++) k.box(i % 2 ? 0xffffff : b, -0.66 + i * 0.18, 1.22, s * 0.5, 0.18, 0.05, 0.2, s * 0.4);
    }
    // Giant cone on the roof says "too tall" from any angle.
    k.cone(0xe0a458, -0.3, 1.62, 0, 0.2, 0.46, 10, Math.PI);
    k.ball(0xff9ac8, -0.3, 1.92, 0, 0.23, 0.2, 0.23);
    k.ball(0xfff4f8, -0.3, 2.08, 0, 0.15, 0.13, 0.15);
    k.ball(0xe0102a, -0.3, 2.22, 0, 0.06, 0.06, 0.06, 0, 0, 0, 0);
    wheels(k, [-0.68, 0.68], 0.2, 0.42);
    lamps(k, L, 0.45, 0.3);
    bumpers(k, L + 0.04, 0.24, 0.9);
  },
  bus(k, c, L, v) {
    const col = [0xffb81f, 0xe8402f, 0x2fa86a, 0x3a7bf0][v % 4];
    k.rbox([shade(col, 0.75), col], 0, 0.92, 0, L, 1.4, 0.94, 0.2);
    k.rbox(0xf6f3ea, -0.05, 1.64, 0, L - 0.4, 0.1, 0.74, 0.05, 0, 0, 0, 1);
    k.rbox(0xd8d4c8, -0.6, 1.72, 0, 0.7, 0.12, 0.44, 0.04, 0, 0, 0, 1);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) k.fx(0.18).box(i === 5 ? 0x35506e : 0x2b4a70, -1.35 + i * 0.52, 1.18, s * 0.468, 0.42, 0.42, 0.02);
      k.fx(0).box(0xfff6e0, 0, 0.78, s * 0.472, L - 0.3, 0.09, 0.01);
    }
    k.box(0x2b4a70, L / 2, 1.12, 0, 0.02, 0.56, 0.76);
    k.fx(1).box(0xffa020, L / 2 + 0.005, 1.5, 0, 0.02, 0.12, 0.56).fx(0);
    k.box(0x2b4a70, -L / 2, 1.2, 0, 0.02, 0.36, 0.7);
    wheels(k, [-1.1, 1.1], 0.24, 0.42, 0.16);
    lamps(k, L + 0.02, 0.5, 0.32);
    bumpers(k, L + 0.04, 0.28, 0.94);
  },
  truck(k, c, L, v) {
    const cab = [0xe8402f, 0x2f6bdf, 0x18a888, 0xff8a1a][v % 4];
    k.box(DARK, 0, 0.36, 0, L - 0.2, 0.16, 0.7);
    k.rbox([shade(cab, 0.75), cab], L / 2 - 0.5, 0.88, 0, 1.0, 1.15, 0.92, 0.16);
    k.box(0x2b4a70, L / 2, 1.12, 0, 0.02, 0.4, 0.74);
    for (const s of [-1, 1]) { k.box(0x2b4a70, L / 2 - 0.36, 1.12, s * 0.462, 0.4, 0.34, 0.02); k.cyl(CHROME, L / 2 - 1.02, 1.3, s * 0.4, 0.04, 0.9); }
    const boxC = [0xf4f1e8, 0xffe9b0, 0xdfeeff, 0xf4f1e8][v % 4];
    k.rbox([shade(boxC, 0.82), boxC], -0.55, 1.14, 0, L - 1.15, 1.42, 0.98, 0.08);
    for (const s of [-1, 1]) {
      k.box(cab, -0.55, 0.78, s * 0.492, L - 1.3, 0.22, 0.01);
      // A big friendly fish / leaf logo.
      k.ball(cab, -0.6, 1.3, s * 0.49, 0.5, 0.24, 0.02);
      k.cone(cab, -1.18, 1.3, s * 0.495, 0.2, 0.3, 3, 0, 0, -HALF_PI);
    }
    for (let i = 0; i < 6; i++) k.box(shade(boxC, 0.86), -1.8 + i * 0.5, 1.855, 0, 0.06, 0.02, 0.86);
    wheels(k, [-1.6, -1.05, L / 2 - 0.55], 0.25, 0.42, 0.18);
    lamps(k, L + 0.02, 0.55, 0.32);
  },
  plow(k, c, L) {
    k.rbox(0xff8a1a, -0.2, 0.6, 0, 2.0, 0.6, 0.9, 0.12);
    k.rbox(0xff8a1a, 0.25, 1.2, 0, 0.9, 0.8, 0.84, 0.12);
    k.box(0x2b4a70, 0.25, 1.28, 0, 0.92, 0.36, 0.7);
    k.box(0x2b4a70, 0.3, 1.28, 0, 0.6, 0.36, 0.86);
    k.rbox(0x6b7a8f, -0.72, 1.15, 0, 0.95, 0.7, 0.9, 0.08);
    k.add(G.blob(2), 0xffffff, -0.72, 1.52, 0, 0.45, 0.2, 0.4);
    k.fx(1.5).ball(0xffb000, 0.25, 1.68, 0, 0.12, 0.1, 0.12).fx(0);
    k.rbox(0xffc21f, 1.18, 0.42, 0, 0.14, 0.7, 1.1, 0.05, 0, 0.12, -0.2);
    for (let i = 0; i < 4; i++) k.box(DARK, 1.26, 0.42, -0.4 + i * 0.27, 0.02, 0.6, 0.1, 0.5, 0.12, -0.2);
    wheels(k, [-0.8, 0.45], 0.28, 0.42, 0.2);
  },
  tram(k, c, L, v) {
    const col = [0x18c2c0, 0xff4b8a, 0x8a5cf0][v % 3];
    k.rbox([0x2a2f55, 0x4a5290], 0, 0.9, 0, L, 1.3, 0.92, 0.3, 0, 0, 0, 3);
    k.fx(0.9).rbox(0xffe9a8, 0, 1.12, 0, L - 0.5, 0.4, 0.94, 0.05, 0, 0, 0, 1).fx(0);
    for (let i = 0; i < 7; i++) k.box(0x2a2f55, -1.8 + i * 0.6, 1.12, 0, 0.08, 0.44, 0.96);
    k.fx(1.4);
    for (const s of [-1, 1]) k.box(col, 0, 0.62, s * 0.465, L - 0.5, 0.08, 0.02);
    k.box(col, 0, 1.56, 0, L - 1.2, 0.04, 0.12);
    k.fx(0);
    k.limb(DARK, -0.3, 1.55, 0, 0.1, 2.0, 0, 0.03); k.limb(DARK, 0.1, 2.0, 0, -0.2, 2.3, 0, 0.03);
    k.box(DARK, -0.2, 2.3, 0, 0.06, 0.04, 0.7);
    wheels(k, [-1.4, 1.4], 0.2, 0.4);
    lamps(k, L, 0.6, 0.28);
  },
};

export function vehicleGeo(kind, tint) {
  const v = kind === 'taxi' || kind === 'plow' ? 0 : ['tractor', 'van', 'tram'].includes(kind) ? tint % 3 : ['bus', 'truck'].includes(kind) ? tint % 4 : tint % 8;
  return model(`v:${kind}:${v}`, k => {
    k.ao = [0, 0.5, 0.72];
    BUILD[kind](k, PAINTS[v], VEHICLES[kind].len, v);
  });
}

// ---------------------------------------------------------------- trains
export function trainGeo(biome, head, i) {
  const schemes = [[0xd8402f, 0xffd27a], [0x2f6a4a, 0xe8b04a], [0xdfe6f5, 0x18c2ff], [0x2f5fb0, 0xffffff], [0xc8642a, 0x3a2a2a]];
  const [a, b] = schemes[biome];
  const variant = head ? 'h' : i % 3;
  return model(`train${biome}${variant}`, k => {
    const L = 3.05;
    k.ao = [0, 0.6, 0.7];
    k.box(DARK, 0, 0.32, 0, L, 0.2, 0.7);
    for (const x of [-1, 1]) for (const s of [-1, 1]) for (const o of [-0.2, 0.2]) k.cyl(0x1c1a20, x + o, 0.2, s * 0.36, 0.17, 0.08, 1, 10, HALF_PI);
    if (head) {
      if (biome === 2 || biome === 3) {
        k.rbox(a, -0.3, 0.98, 0, L - 0.6, 1.2, 0.96, 0.25, 0, 0, 0, 3);
        k.ball(a, L / 2 - 0.75, 0.86, 0, 0.85, 0.62, 0.48, 0, 0, 0, 2);
        k.ball(0x1d2b4a, L / 2 - 0.55, 1.12, 0, 0.5, 0.3, 0.4);
        k.fx(biome === 2 ? 1.5 : 0.2).box(b, -0.2, 0.72, 0, L - 0.5, 0.12, 0.99).fx(0);
        k.fx(1.6).ball(0xffffff, L / 2 + 0.05, 0.7, 0, 0.08, 0.08, 0.2).fx(0);
      } else {
        k.cyl([shade(a, 0.7), a], 0.35, 0.98, 0, 0.44, 1.9, 1, 14, 0, 0, HALF_PI);
        for (const x of [-0.2, 0.4, 1.0]) k.cyl(b, x, 0.98, 0, 0.455, 0.07, 1, 14, 0, 0, HALF_PI);
        k.cyl(DARK, 1.32, 0.98, 0, 0.4, 0.1, 1, 14, 0, 0, HALF_PI);
        k.cyl(DARK, 0.95, 1.6, 0, 0.13, 0.6, 1.7, 10);
        k.ball(b, 0.2, 1.42, 0, 0.2, 0.2, 0.2);
        k.rbox(a, -0.95, 1.15, 0, 1.05, 1.5, 0.98, 0.08);
        k.rbox(DARK, -0.95, 1.95, 0, 1.25, 0.14, 1.1, 0.05);
        k.fx(0.5).box(0xffd98a, -0.95, 1.45, 0, 0.5, 0.4, 1.0).fx(0);
        k.cone(b, 1.5, 0.3, 0, 0.5, 0.5, 4, 0, Math.PI / 4, -HALF_PI);
        k.fx(1.6).ball(0xfff0b0, 1.38, 1.42, 0, 0.1, 0.13, 0.13).fx(0);
      }
      return;
    }
    const cc = [a, [0x3a7bd0, 0xb5532a, 0x8a5cf0, 0xc8402f, 0x7a8a3a][biome], [0xe8a02a, 0x7a4a8a, 0xff4b8a, 0x3a9a8a, 0xd8b04a]][variant];
    if (variant === 1 && biome !== 2) {
      k.rbox(cc, 0, 0.75, 0, L, 0.7, 0.96, 0.06);
      if (biome === 1 || biome === 4) for (let j = 0; j < 3; j++) k.cyl(0x8a5a32, 0, 1.2 + (j === 2 ? 0.26 : 0), j === 2 ? 0 : (j - 0.5) * 0.42, 0.2, L - 0.2, 1, 8, 0, 0, HALF_PI);
      else for (let j = 0; j < 4; j++) k.add(G.blob(j), biome === 3 ? 0xffffff : 0x55505a, -1.05 + j * 0.7, 1.12, 0, 0.45, 0.3, 0.42);
    } else if (variant === 2 && biome !== 2) {
      k.cyl([shade(cc, 0.7), cc], 0, 1.0, 0, 0.5, L - 0.5, 1, 14, 0, 0, HALF_PI);
      for (const s of [-1, 1]) k.ball(cc, s * (L - 0.5) / 2, 1.0, 0, 0.22, 0.5, 0.5);
      k.cyl(DARK, 0, 1.52, 0, 0.2, 0.16);
    } else {
      k.rbox([shade(cc, 0.75), cc], 0, 1.0, 0, L, 1.2, 0.96, 0.14);
      k.rbox(biome === 2 ? 0xbfc8dc : 0x5a5560, 0, 1.64, 0, L - 0.1, 0.16, 0.86, 0.07);
      k.fx(biome === 2 ? 1.1 : 0.35);
      for (let j = 0; j < 5; j++) k.box(biome === 2 ? 0xbff4ff : 0xffe2a0, -1.1 + j * 0.55, 1.18, 0, 0.38, 0.36, 0.98);
      k.fx(biome === 2 ? 1.4 : 0).box(b, 0, 0.74, 0, L - 0.1, 0.1, 0.98).fx(0);
    }
  });
}

// ---------------------------------------------------------------- floats
export function floatGeo(kind, len, tint, biome) {
  return model(`f:${kind}:${len}:${tint % 2}:${biome}`, k => {
    if (kind === 'log') {
      const bark = biome === 1 ? [0x6a3d22, 0x9a5a30] : [0x6e4426, 0xa06a3a];
      const r = 0.34;
      k.add(G.custom('logc', () => {
        const g = new THREE.CylinderGeometry(1, 1, 1, 12, 4);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
          const w = 1 + 0.05 * Math.sin(a * 5) + 0.03 * Math.sin(y * 9 + a * 2);
          if (Math.hypot(x, z) > 0.5) p.setXYZ(i, x * w, y, z * w);
        }
        g.computeVertexNormals();
        return g;
      }), (x, y, z, o) => o.set(bark[0]).lerp(new THREE.Color(bark[1]), 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 6)), 0, 0, 0, r, len - 0.1, r * 1.05, 0, 0, HALF_PI);
      for (const s of [-1, 1]) {
        k.cyl(0xe8c08a, s * (len / 2 - 0.05), 0, 0, r * 0.93, 0.04, 1, 12, 0, 0, HALF_PI);
        k.add(G.torus(0.12, 4, 14), 0xb98450, s * (len / 2 - 0.025), 0, 0, 0.18, 0.18, 0.1, 0, HALF_PI, 0);
      }
      const moss = biome === 1 ? 0xd9822b : 0x6fae3a;
      k.add(G.blob(tint), moss, -len * 0.2, r * 0.9, 0.08, Math.min(0.5, len * 0.14), 0.06, 0.16);
      k.add(G.blob(tint + 1), moss, len * 0.12, r * 0.86, -0.14, 0.22, 0.05, 0.12);
      for (let i = 0; i < len; i++) k.box(shade(bark[0], 0.8), -len / 2 + 0.5 + i + (i % 2) * 0.2, r * 0.97, (i % 2 ? 0.1 : -0.08), 0.4, 0.03, 0.04);
      k.limb(bark[0], len * 0.22, 0.2, -0.2, len * 0.28, 0.42, -0.42, 0.08, 0.05, 6);
      if (tint % 2) { k.cyl(0xfff0d8, len * 0.3, 0.38, 0.12, 0.03, 0.12); k.add(G.hemi(8, 4), 0xe8402f, len * 0.3, 0.43, 0.12, 0.1, 0.08, 0.1); }
    } else if (kind === 'floe') {
      // One long slab with chipped corners.
      k.add(G.custom(`floe${len}${tint % 2}`, () => {
        const sh = new THREE.Shape(), hx = len / 2 - 0.08, hz = 0.36, j = i => (((i * 37 + tint * 11) % 7) / 7) * 0.08;
        const pts = [[-hx + 0.2, -hz], [-hx * 0.3, -hz - 0.03], [hx * 0.4, -hz], [hx - 0.15, -hz + 0.02], [hx, -hz + 0.2], [hx - 0.03, hz - 0.22], [hx - 0.25, hz], [hx * 0.2, hz + 0.03], [-hx * 0.5, hz], [-hx + 0.18, hz - 0.03], [-hx, hz - 0.2], [-hx + 0.02, -hz + 0.18]];
        pts.forEach(([x, y], i) => (i ? sh.lineTo(x + j(i) - 0.04, y) : sh.moveTo(x, y)));
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 });
        return g.rotateX(-HALF_PI).translate(0, -0.16, 0);
      }), (_x, y, _z, o, ny) => o.set(ny > 0.7 ? 0xf4fbff : 0x8fd0f0));
      for (let i = 0; i < len; i++) k.box(0xc4e4f8, -len / 2 + 0.6 + i * 0.9, 0.113, (i % 2 - 0.5) * 0.2, 0.4, 0.005, 0.03, 0, 0.5 + i, 0);
      if (tint % 2) k.add(G.hemi(8, 4), 0xffffff, len / 2 - 0.4, 0.1, -0.18, 0.22, 0.1, 0.14);
    } else {
      // Raft: lashed planks, or a neon pontoon in the city.
      const city = biome === 2;
      const n = Math.round(len * 3);
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + (i + 0.5) * (len / n);
        const c = city ? (i % 2 ? 0x4a5488 : 0x56609a) : (i % 2 ? 0xc8935a : 0xb57f48);
        k.box(c, x, 0.08, 0, len / n - 0.03, 0.1, 0.78 + ((i * 7) % 3) * 0.03);
      }
      for (const s of [-1, 1]) {
        if (city) { k.rbox(0x2c3260, 0, -0.02, s * 0.3, len, 0.2, 0.24, 0.08, 0, 0, 0, 1); k.fx(1.6).box(tint % 2 ? 0xff3d9a : 0x22e0ff, 0, 0.1, s * 0.42, len - 0.1, 0.05, 0.04).fx(0); }
        else k.cyl(0x8a5a32, 0, 0.0, s * 0.28, 0.13, len, 1, 8, 0, 0, HALF_PI);
      }
      if (!city) for (const s of [-1, 1]) k.box(0xf0dcae, s * (len / 2 - 0.25), 0.135, 0, 0.06, 0.02, 0.84);
    }
  });
}

export function turtleGeo() {
  return model('turtle', k => {
    k.ball(0x7fc86a, 0, 0.02, 0, 0.36, 0.14, 0.32);
    k.add(G.hemi(10, 5), [0x2f6a4a, 0x4f9a5a], 0, 0.04, 0, 0.38, 0.26, 0.35);
    k.add(G.cyl(1, 6), 0x9ac86a, 0, 0.29, 0, 0.15, 0.03, 0.15);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.add(G.cyl(1, 6), 0x86b860, Math.cos(a) * 0.25, 0.2, Math.sin(a) * 0.23, 0.08, 0.03, 0.08, Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); }
    k.ball(0x8fd67a, 0.46, 0.1, 0, 0.14, 0.12, 0.12);
    for (const s of [-1, 1]) {
      k.ball(0x111111, 0.55, 0.14, s * 0.07, 0.025, 0.03, 0.02, 0, 0, 0, 0);
      for (const f of [-1, 1]) k.ball(0x7fc86a, f * 0.24, 0, s * 0.34, 0.13, 0.04, 0.08, 0, f * s * 0.6, 0, 0);
    }
  });
}

function padShape() {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.absarc(0, 0, 1, 0.28, Math.PI * 2 - 0.28, false);
  sh.lineTo(0, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 14 });
  g.rotateX(-HALF_PI);
  return g;
}
export function padGeo(biome, sink, tint) {
  return model(`pad${biome}${sink}${tint % 2}`, k => {
    const top = sink ? [0xb07a2a, 0xd8a83a] : biome === 2 ? [0x1f9a8a, 0x2fc8a0] : biome === 4 ? [0x4aa86a, 0x6cc47a] : [0x3f9f3a, 0x62c048];
    if (biome === 3) {
      // Ice floes; the cracked, bluer ones won't hold for long.
      k.add(G.cyl(0.9, 7), sink ? [0x4a90c8, 0x9ad4f4] : [0x7ab8e0, 0xffffff], 0, 0, 0, 0.5, 0.16, 0.5, 0, tint, 0);
      if (sink) {
        for (let i = 0; i < 4; i++) k.box(0x1c4a80, Math.cos(i * 1.7) * 0.14, 0.085, Math.sin(i * 1.7) * 0.14, 0.36, 0.01, 0.045, 0, -i * 1.7 + 0.4, 0);
        k.cyl(0x1c4a80, 0, 0.085, 0, 0.07, 0.01, 1, 5);
      } else k.add(G.hemi(8, 3), 0xffffff, 0.12, 0.07, -0.1, 0.2, 0.07, 0.16);
      return;
    }
    k.add(G.custom('padg', padShape), top, 0, -0.04, 0, 0.44, 0.5, 0.44, 0, tint * 2.1, 0);
    const vein = shade(top[0], 0.8);
    for (let i = 1; i < 6; i++) { const a = tint * 2.1 + i * 1.05; k.box(vein, Math.cos(a) * 0.2, 0.05, -Math.sin(a) * 0.2, 0.3, 0.01, 0.025, 0, a, 0); }
    if (sink) {
      // Wilting: brown blotches, holes and a curled rim read without colour.
      for (let i = 0; i < 4; i++) { const a = tint * 2.1 + 1.2 + i * 1.3; k.cyl(i % 2 ? 0x5a3418 : 0x8a5a22, Math.cos(a) * 0.24, 0.052, -Math.sin(a) * 0.24, i % 2 ? 0.06 : 0.1, 0.012, 1, 7); }
      for (let i = 0; i < 5; i++) { const a = tint * 2.1 + 0.9 + i * 1.1; k.ball(0x9a6a2a, Math.cos(a) * 0.4, 0.07, -Math.sin(a) * 0.4, 0.07, 0.06, 0.13, 0, a, 0, 0); }
    } else if (tint % 2) {
      const pc = biome === 2 ? 0xff5ad0 : 0xffa8d0;
      if (biome === 2) k.fx(1);
      for (let i = 0; i < 6; i++) { const a = i * 1.047; k.ball(pc, -0.2 + Math.cos(a) * 0.07, 0.1, -0.18 + Math.sin(a) * 0.07, 0.07, 0.035, 0.04, 0, -a, 0.5, 0); }
      k.ball(0xffd21f, -0.2, 0.12, -0.18, 0.045, 0.04, 0.045, 0, 0, 0, 0);
      k.fx(0);
    }
  });
}

// ---------------------------------------------------------------- pickups
export function flyGeo(kind) {
  return model(`fly:${kind}`, k => {
    if (kind === 'fly') {
      k.ball(0x2a2440, 0, 0, 0, 0.11, 0.1, 0.13);
      k.fx(0.9).ball(0xc8ff3a, 0, -0.02, -0.1, 0.085, 0.08, 0.08).fx(0);
      for (const s of [-1, 1]) k.ball(0xff3a3a, s * 0.065, 0.04, 0.08, 0.055, 0.055, 0.055, 0, 0, 0, 0);
    } else if (kind === 'gold') {
      k.fx(0.7);
      k.limb(0xffc21f, 0, 0, -0.4, 0, 0, 0.15, 0.035, 0.07);
      k.ball(0xffd84a, 0, 0, 0.12, 0.1, 0.1, 0.13);
      k.ball(0xfff0a0, 0, 0.02, 0.27, 0.09);
      for (const s of [-1, 1]) k.ball(0x22c8ff, s * 0.06, 0.05, 0.31, 0.05, 0.05, 0.05, 0, 0, 0, 0);
      k.fx(0);
    } else if (kind === 'frenzy') {
      k.fx(0.6, 0);
      k.ball([0xff2a6a, 0xffb02a], 0, 0, 0, 0.24, 0.19, 0.28, 0, 0, 0, 2);
      k.fx(0).box(0x3a0a2a, 0, 0.185, -0.02, 0.025, 0.02, 0.46);
      k.ball(0x2a1030, 0, 0, 0.27, 0.13, 0.11, 0.1);
      k.cone(0xffe23d, 0, 0.12, 0.38, 0.05, 0.22, 6, 1.0);
      k.fx(1.2);
      for (const s of [-1, 1]) { k.ball(0xffffff, s * 0.07, 0.05, 0.34, 0.035, 0.035, 0.03, 0, 0, 0, 0); k.ball(0xfff04a, s * 0.12, 0.15, -0.05, 0.05, 0.03, 0.05, 0, 0, 0, 0); }
      k.fx(0);
    } else if (kind === 'bubble') {
      k.fx(0.5).ball(0x7ad8ff, 0, 0, 0, 0.13).fx(0);
      for (const s of [-1, 1]) k.ball(0x10305a, s * 0.05, 0.03, 0.115, 0.025, 0.03, 0.02, 0, 0, 0, 0);
    }
  });
}
export function wingGeo(kind) {
  return model(`wing:${kind}`, k => {
    const gold = kind === 'gold';
    k.fx(gold ? 0.8 : 0.4);
    const c = gold ? 0xfff0a0 : 0xe8f8ff;
    if (gold) { k.ball(c, 0.26, 0, 0.08, 0.26, 0.012, 0.07, 0, 0.15); k.ball(c, 0.22, 0, -0.08, 0.22, 0.012, 0.06, 0, -0.2); }
    else k.ball(c, 0.13, 0, 0, 0.13, 0.012, 0.08, 0, 0, 0, 0);
  });
}

// Grapple bloom: a tall curled stem holding a bright ring over the landing spot.
export function anchorGeo(biome) {
  return model(`anchor${biome}`, k => {
    const stem = biome === 2 ? 0x8a90b8 : biome === 3 ? 0x5a7a9a : 0x3f8f3a;
    // Ring on the ground marks the landing cell.
    k.fx(0.5).add(G.torus(0.1, 4, 24), 0xffe23d, 0, 0.03, 0, 0.4, 0.4, 0.4, HALF_PI).fx(0);
    let px = 0.42, py = 0, pz = -0.36;
    const pts = [[0.42, 0, -0.36], [0.5, 0.6, -0.4], [0.46, 1.2, -0.38], [0.3, 1.65, -0.3], [0.08, 1.85, -0.2]];
    for (let i = 1; i < pts.length; i++) { k.limb(stem, px, py, pz, ...pts[i], 0.07 - i * 0.008, 0.062 - i * 0.008, 6); k.add(G.ball(7, 5), stem, ...pts[i], 0.062 - i * 0.008); [px, py, pz] = pts[i]; }
    if (biome !== 2) for (const s of [0, 1]) k.ball(0x62c048, 0.5 + (s ? 0.14 : -0.14), 0.5 + s * 0.5, -0.38, 0.18, 0.04, 0.09, 0, 0, s ? 0.5 : -0.5, 0);
  });
}
export function anchorRingGeo() {
  return model('anchorRing', k => {
    k.fx(0.9).add(G.torus(0.24, 8, 20), 0xffd21f, 0, 0, 0, 0.24, 0.24, 0.24);
    k.fx(0.5);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.ball(i % 2 ? 0xff3d8a : 0xff7ab0, Math.cos(a) * 0.36, Math.sin(a) * 0.36, -0.03, 0.13, 0.09, 0.05, 0, 0, a, 0); }
    k.fx(0);
  });
}

// ---------------------------------------------------------------- the heron
// Gertrude, a very large and very peckish heron. Faces -Z (up the course).
export function heronGeos() {
  const grey = [0xe8edf5, 0x8496b8], dark = 0x39445f;
  return {
    body: model('heronBody', k => {
      k.ball(grey, 0, 0, 0, 0.75, 0.7, 1.45, 0, 0, 0, 2);
      for (let i = -2; i <= 2; i++) k.ball(dark, i * 0.16, 0.05, 1.6, 0.16, 0.06, 0.6, 0.1, i * 0.18, 0, 0);
      for (const s of [-1, 1]) { k.limb(0xd8a040, s * 0.25, -0.5, 0.6, s * 0.25, -0.6, 2.6, 0.05, 0.04, 5); k.ball(0xd8a040, s * 0.25, -0.6, 2.7, 0.14, 0.04, 0.18, 0, 0, 0, 0); }
    }),
    neck: model('heronNeck', k => { k.add(G.ball(10, 8), [0xdfe5ef, 0xf6f8fb], 0, 0, 0, 1, 1, 1); }),
    head: model('heronHead', k => {
      k.ball(0xf6f8fb, 0, 0, 0, 0.4, 0.38, 0.55, 0, 0, 0, 2);
      for (const s of [-1, 1]) k.ball(0x232a40, s * 0.2, 0.24, 0.12, 0.2, 0.14, 0.5);
      for (let i = 0; i < 2; i++) k.cone(0x232a40, (i - 0.5) * 0.16, 0.3, 0.95, 0.06, 1.0, 5, HALF_PI - 0.2);
      k.add(G.cone(8), [0xf08a10, 0xffd21f], 0, -0.04, -1.3, 0.17, 1.8, 0.13, -HALF_PI);
      for (const s of [-1, 1]) {
        k.ball(0xffe23d, s * 0.3, 0.1, -0.22, 0.15, 0.16, 0.16);
        k.ball(0x111111, s * 0.38, 0.13, -0.31, 0.08, 0.1, 0.08, 0, 0, 0, 0);
        k.box(0x1a1a2a, s * 0.33, 0.3, -0.27, 0.12, 0.07, 0.38, -0.5, 0, 0);
      }
    }),
    wing: model('heronWing', k => {
      k.ball([0x7083aa, 0xa9b9d6], 1.2, 0, -0.1, 1.4, 0.13, 0.7, 0, 0, 0, 2);
      k.ball([0x5d6f98, 0x8496b8], 2.5, 0, 0.05, 0.9, 0.1, 0.55, 0, -0.25, 0);
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        k.ball(i % 2 ? dark : 0x4a587e, 0.5 + u * 2.9, -0.04, 0.55 + u * 0.05 - Math.max(0, u - 0.7), 0.22, 0.05, 0.62 + u * 0.2, 0, u * 1.1, 0, 0);
      }
    }),
  };
}
