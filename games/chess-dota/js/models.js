// The cast: turned chess pieces brought to life. Models face +X with +Y up.
import { Kit, curve, lathe, rng } from './kit.js';

export const PAL = [
  { body: '#e2d3b4', body2: '#c4b08c', trim: '#e0a93a', dark: '#6b4a2a', cloth: '#2a5cb4', cloth2: '#1a3c80', gem: '#4fc3ff', steel: '#dfe6ee', wood: '#8a5a34', stone: '#d8cdb8', stone2: '#a89c88' },
  { body: '#463e56', body2: '#2e2838', trim: '#c9a27a', dark: '#15121b', cloth: '#b3203a', cloth2: '#6e1228', gem: '#ff4a5e', steel: '#9a94a8', wood: '#4a3030', stone: '#5a5266', stone2: '#3a3444' },
];
const TAU = Math.PI * 2;

// Classic turned foot.
function foot(k, P, r = 0.42, h = 0.3) {
  k.mat(0.1).cyl(r * 0.98, r, 0.04, 0, 0, 0, P.cloth2, 20);
  k.mat(0.7);
  k.lathe([[r, 0.03], [r * 1.02, h * 0.3], ...curve([[r, h * 0.42], [r * 0.9, h * 0.62], [r * 0.86, h * 0.78], [r * 0.74, h]], 2)], P.body, 22);
  k.mat(0.8, 1).torus(r * 0.93, r * 0.05, 0, h * 0.6, 0, P.trim, Math.PI / 2, 0, 0, 22);
  k.mat(0.7);
}
function stem(k, P, r0, r1, y0, y1, waist = 0.8) {
  k.mat(0.7).lathe(curve([[r0, y0], [r0 * 0.72, y0 + (y1 - y0) * 0.18], [r1 * waist * 1.15, y0 + (y1 - y0) * 0.6], [r1, y1]], 3), P.body, 20);
}
function collar(k, P, r, y, th = 0.07) {
  k.mat(0.7).lathe([[r * 0.5, y - th], [r * 0.92, y - th * 0.6], [r, y], [r * 0.92, y + th * 0.6], [r * 0.55, y + th]], P.body, 20);
  k.mat(0.8, 1).torus(r * 0.99, th * 0.32, 0, y, 0, P.trim, Math.PI / 2, 0, 0, 20);
  k.mat(0.7);
}
function eyes(k, P, x, y, sep, r = 0.035) {
  k.glow(2.4);
  for (const s of [1, -1]) k.ball(r, x, y, s * sep, P.gem, 0.6, 0.75, 1.3, 8, s * 0.35);
  k.mat(0.7);
}
function visor(k, P, r, y, h = 0.09, arc = 1.7) {
  // a shadowed almond-shaped opening
  const p = [], n = [], i = [], N = 10;
  for (let s = 0; s <= N; s++) {
    const u = s / N, a = (u - 0.5) * arc, e = Math.sin(u * Math.PI) ** 0.6 * h * 0.62, c = Math.cos(a), z = Math.sin(a);
    p.push(c * r, y - e, z * r, c * r, y + e * 0.8, z * r); n.push(c, 0, z, c, 0, z);
    if (s < N) { const v = s * 2; i.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  k.mat(0.05).add({ p, n, i }, '#120c14');
  k.mat(0.7);
}
// Floating gauntlet
function hand(k, P, x, y, z, r = 0.085) {
  k.mat(0.8, 0.8).ball(r, x, y, z, P.trim, 1, 1, 1, 10);
  k.mat(0.7).cyl(r * 0.8, r * 1.05, r * 1.1, x - r * 1.5, y - r * 0.2, z, P.body2, 10, 0, 0, -Math.PI / 2 + 0.2);
}
function sword(k, P, len = 0.8, w = 0.07) {
  // held at origin, blade along +Y
  k.mat(0.3).cyl(0.025, 0.025, 0.18, 0, -0.1, 0, P.dark, 6);
  k.mat(0.8, 1).ball(0.04, 0, -0.12, 0, P.trim, 1, 1, 1, 8).box(0.05, 0.05, w * 4, 0, 0.1, 0, P.trim, 0.015);
  k.mat(0.9, 1).extrude([[-w / 2, 0.12], [w / 2, 0.12], [w / 2, len * 0.85], [0, len], [-w / 2, len * 0.85]], 0.02, P.steel, 0, 0, 0, 0.012, 0, Math.PI / 2);
  k.glow(1.6).box(0.05, len * 0.6, 0.014, 0, len * 0.48, 0, P.gem);
  k.mat(0.7);
}
function crownSpikes(k, P, r, y, n, h, col = P.trim, balls = true) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a);
    k.push(c * r, y, s * r, -a, 0, -0.28);
    k.mat(0.85, 1).cyl(0.012, r * 1.9 / n * 1.3, h, 0, 0, 0, col, 6);
    if (balls) k.ball(0.035, 0, h, 0, col, 1, 1, 1, 8);
    k.pop();
  }
  k.mat(0.7);
}

const HERO = {
  pawn(k, P) {
    foot(k, P, 0.36, 0.26);
    stem(k, P, 0.27, 0.14, 0.25, 0.72);
    collar(k, P, 0.25, 0.74);
    // tabard
    k.mat(0.15).add(lathe(curve([[0.285, 0.3], [0.215, 0.42], [0.165, 0.66]], 2), 8, -0.7, 0.7), P.cloth);
    k.mat(0.8, 1).gem(0.05, 0.2, 0.5, 0, P.trim, 1.3);
    // scarf
    k.mat(0.15).torus(0.15, 0.055, 0, 0.83, 0, P.cloth, Math.PI / 2, 0, 0, 14);
    k.anim('cloth', -0.12, 0.84, 0).box(0.42, 0.03, 0.12, -0.34, 0.8, 0.06, P.cloth, 0, 0.2, 0, 0.25).box(0.3, 0.03, 0.1, -0.28, 0.76, -0.07, P.cloth2, 0, -0.3, 0, 0.4).anim(0);
    k.mat(0.7).ball(0.25, 0, 1.06, 0, P.body, 1, 1, 1, 18);
    visor(k, P, 0.252, 1.04, 0.1, 1.5); eyes(k, P, 0.245, 1.04, 0.085, 0.04);
    // kettle helm
    k.mat(0.85, 1).torus(0.238, 0.03, 0, 1.15, 0, P.trim, Math.PI / 2, 0, 0.12, 20);
    k.glow(2).gem(0.05, 0.25, 1.19, 0, P.gem, 1.3);
    k.mat(0.85, 1).ball(0.05, -0.02, 1.31, 0, P.trim);
    k.anim('cloth', 0, 1.32, 0).mat(0.2).sweep([[0, 1.32, 0.04], [-0.1, 1.45, 0.07, 0.04], [-0.28, 1.43, 0.06, 0.03], [-0.4, 1.28, 0.01]], P.cloth, 8).anim(0);
    // spear and buckler
    k.anim('thrust', 0.05, 0.62, 0.42);
    hand(k, P, 0.08, 0.62, 0.42);
    k.push(0.08, 0.62, 0.42, 0, 0, -1.15);
    k.mat(0.3).cyl(0.025, 0.025, 1.3, 0, -0.5, 0, P.wood, 6);
    k.mat(0.9, 1).gem(0.07, 0, 0.92, 0, P.steel, 2.6);
    k.mat(0.8, 1).cyl(0.04, 0.04, 0.06, 0, 0.74, 0, P.trim, 8);
    k.mat(0.2).extrude([[0, 0.72], [0, 0.56], [-0.24, 0.62]], 0.015, P.cloth, 0, 0, 0, 0);
    k.pop();
    k.anim('armL', 0.1, 0.6, -0.4);
    k.push(0.16, 0.6, -0.42, 0.5, -Math.PI / 2 + 0.0, 0);
    k.push(0, 0, 0, 0, 0, 0);
    k.mat(0.5, 0.3).lathe([[0, -0.03], [0.24, -0.03], [0.25, 0.01], [0.18, 0.06], [0, 0.09]], P.cloth, 16);
    k.mat(0.85, 1).torus(0.245, 0.025, 0, 0.01, 0, P.trim).ball(0.07, 0, 0.09, 0, P.trim, 1, 0.7, 1);
    k.pop().pop().anim(0);
  },
  rook(k, P) {
    foot(k, P, 0.5, 0.32);
    k.mat(0.7).lathe(curve([[0.4, 0.3], [0.33, 0.5], [0.3, 0.9], [0.31, 1.12]], 3), P.body, 20);
    // masonry bands
    k.mat(0.5).torus(0.325, 0.02, 0, 0.55, 0, P.body2).torus(0.305, 0.02, 0, 0.85, 0, P.body2);
    k.mat(0.7).lathe([[0.3, 1.08], [0.42, 1.22], [0.43, 1.26], [0.43, 1.42], [0.3, 1.42], [0.3, 1.34], [0, 1.34]], P.body, 20);
    k.mat(0.85, 1).torus(0.43, 0.03, 0, 1.25, 0, P.trim, Math.PI / 2, 0, 0, 22);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.mat(0.7).box(0.15, 0.2, 0.24, Math.cos(a) * 0.36, 1.51, Math.sin(a) * 0.36, P.body, 0.025, -a); k.mat(0.85, 1).box(0.17, 0.04, 0.26, Math.cos(a) * 0.36, 1.62, Math.sin(a) * 0.36, P.trim, 0.01, -a); }
    k.anim('bob', 0, 1.6, 0).glow(2.2).gem(0.13, 0, 1.68, 0, P.gem, 1.5).anim(0);
    // gate and arrow slits
    k.mat(0.2).extrude([[-0.13, 0], [0.13, 0], [0.13, 0.2], [0.07, 0.3], [0, 0.33], [-0.07, 0.3], [-0.13, 0.2]], 0.08, P.dark, 0.31, 0.36, 0, 0.01, 0, Math.PI / 2);
    k.mat(0.8, 1); for (const z of [-0.06, 0, 0.06]) k.box(0.03, 0.28, 0.02, 0.365, 0.5, z, P.trim);
    visor(k, P, 0.312, 0.96, 0.13, 1.5); eyes(k, P, 0.305, 0.96, 0.11, 0.05);
    // pauldrons
    for (const s of [1, -1]) { k.mat(0.85, 0.9).ball(0.17, 0, 1.08, s * 0.36, P.steel, 1.1, 0.75, 1); k.mat(0.85, 1).cyl(0, 0.05, 0.16, 0, 1.18, s * 0.4, P.trim, 6, s * 0.4); }
    k.anim('cloth', -0.25, 1.1, 0).mat(0.15).cape(0.33, 0.52, 1.12, 0.36, 1.7, P.cloth, 6, 10, Math.PI, 0.035, P.trim).anim(0);
    // hammer
    k.anim('armR', 0.1, 0.8, 0.62);
    hand(k, P, 0.15, 0.75, 0.62, 0.12);
    k.push(0.15, 0.75, 0.62, 0, 0, -0.55);
    k.mat(0.3).cyl(0.035, 0.035, 1.0, 0, -0.3, 0, P.wood, 8);
    k.mat(0.8, 0.8).box(0.46, 0.28, 0.28, 0, 0.78, 0, P.steel, 0.04);
    k.mat(0.85, 1).box(0.08, 0.32, 0.32, 0.16, 0.78, 0, P.trim, 0.02).box(0.08, 0.32, 0.32, -0.16, 0.78, 0, P.trim, 0.02);
    k.glow(2).box(0.1, 0.12, 0.3, 0, 0.78, 0, P.gem);
    k.pop();
    // tower shield
    k.anim('armL', 0.2, 0.75, -0.55);
    k.push(0.3, 0.72, -0.56, Math.PI / 2 + 0.75);
    const sh = [[-0.26, 0.4], [0.26, 0.4], [0.26, -0.1], [0.14, -0.32], [0, -0.42], [-0.14, -0.32], [-0.26, -0.1]];
    k.mat(0.85, 1).extrude(sh, 0.05, P.trim, 0, 0, 0, 0.02);
    k.mat(0.4).extrude(sh, 0.05, P.cloth, 0, 0.01, 0.03, 0.01, 0, 0, 0, 0.84);
    k.mat(0.85, 1).box(0.07, 0.56, 0.04, 0, 0.02, 0.08, P.trim).box(0.4, 0.07, 0.04, 0, 0.1, 0.08, P.trim);
    k.glow(2).gem(0.06, 0, 0.1, 0.11, P.gem);
    k.pop().anim(0);
  },
  knight(k, P) {
    foot(k, P, 0.42, 0.3);
    k.mat(0.7).lathe([[0.32, 0.29], [0.3, 0.36], [0.24, 0.42], [0, 0.44]], P.body, 20);
    // neck and head, swept
    k.mat(0.7).sweep(curve4([[-0.04, 0.36, 0.27, 0.2], [-0.06, 0.6, 0.27, 0.19], [-0.08, 0.85, 0.23, 0.17], [-0.05, 1.08, 0.2, 0.16], [0.04, 1.26, 0.19, 0.16], [0.2, 1.24, 0.16, 0.135], [0.36, 1.12, 0.12, 0.105], [0.47, 1.03, 0.1, 0.09], [0.52, 0.99, 0.07, 0.07]]), P.body, 14);
    k.ball(0.15, 0.1, 1.14, 0, P.body, 1.1, 1, 1.02, 12); // jaw
    k.sweep([[0.15, 1.08, 0.07, 0.09], [0.3, 1.0, 0.06, 0.075], [0.42, 0.95, 0.04, 0.06]], P.body2, 8);
    for (const s of [1, -1]) {
      k.mat(0.7).cyl(0, 0.06, 0.22, -0.02, 1.38, s * 0.09, P.body, 6, s * 0.2, 0, -0.25);
      k.glow(2.6).ball(0.04, 0.2, 1.27, s * 0.125, P.gem, 1.4, 0.7, 0.6, 8, 0, 0, -0.5);
      k.mat(0.2).ball(0.025, 0.5, 1.05, s * 0.07, P.dark, 1, 1, 0.6, 6);
    }
    // chanfron and bridle
    k.mat(0.85, 1).sweep([[0.02, 1.43, 0.03, 0.1], [0.2, 1.39, 0.035, 0.11], [0.36, 1.25, 0.03, 0.08], [0.46, 1.15, 0.02, 0.05]], P.trim, 8);
    k.glow(2.2).gem(0.045, 0.24, 1.42, 0, P.gem, 1.2, 0, 0, -0.5);
      k.push(0.38, 1.1, 0, 0, 0, -0.7).mat(0.8, 1).add(lathe([[0.118, -0.02], [0.118, 0.02]], 12), P.trim).pop();
    // mane
    k.anim('cloth', -0.1, 1.3, 0).mat(0.25);
    for (let i = 0; i < 7; i++) {
      const t = i / 6, x = -0.06 - Math.sin(t * 2.2) * 0.24 - t * 0.06, y = 1.46 - t * 0.85;
      k.push(x, y, 0, 0, 0, 0.5 + t * 0.9).extrude([[0.05, -0.09], [0.05, 0.09], [-0.12, 0.06], [-0.26 + t * 0.06, -0.06]], 0.07, i % 2 ? P.cloth : P.cloth2, 0, 0, 0, 0.02).pop();
    }
    k.anim(0);
    // barding
    k.mat(0.85, 0.9).sweep([[0.17, 0.42, 0.06, 0.2], [0.2, 0.58, 0.07, 0.2], [0.16, 0.76, 0.05, 0.16], [0.12, 0.86, 0.02, 0.1]], P.steel, 10);
    k.glow(2).gem(0.06, 0.27, 0.6, 0, P.gem);
    k.mat(0.85, 1).torus(0.25, 0.03, -0.04, 0.44, 0, P.trim);
    // lance
    k.anim('thrust', 0.0, 0.8, 0.42);
    hand(k, P, 0.05, 0.78, 0.42, 0.09);
    k.push(0.05, 0.78, 0.42, 0, 0, -1.2);
    k.mat(0.6, 0.3).cyl(0.012, 0.065, 1.0, 0, 0.12, 0, P.body, 10);
    k.mat(0.5).cyl(0.03, 0.075, 0.25, 0, 0.12, 0, P.cloth, 10);
    for (let i = 0; i < 3; i++) k.mat(0.5).cyl(0.052 - i * 0.012, 0.058 - i * 0.012, 0.08, 0, 0.45 + i * 0.2, 0, P.cloth, 8);
    k.mat(0.85, 1).cyl(0.06, 0.14, 0.16, 0, 0.02, 0, P.trim, 12).cyl(0.03, 0.03, 0.4, 0, -0.38, 0, P.dark, 6);
    k.glow(2).gem(0.04, 0, 1.13, 0, P.gem, 3);
    k.pop();
    k.anim('armL', 0.05, 0.75, -0.42);
    hand(k, P, 0.1, 0.72, -0.42, 0.08);
    k.push(0.1, 0.72, -0.42, 0, -0.3, -0.9); sword(k, P, 0.62, 0.08); k.pop().anim(0);
  },
  bishop(k, P) {
    foot(k, P, 0.4, 0.3);
    stem(k, P, 0.3, 0.14, 0.29, 1.0);
    // stole
    for (const s of [1, -1]) k.mat(0.2).add(lathe(curve([[0.315, 0.32], [0.235, 0.43], [0.17, 0.7], [0.155, 0.98]], 3), 4, s * 0.32 - 0.16, s * 0.32 + 0.16), P.cloth);
    collar(k, P, 0.29, 1.02, 0.07); collar(k, P, 0.21, 1.12, 0.05);
    // mitre
    k.mat(0.7).lathe(curve([[0.12, 1.14], [0.2, 1.24], [0.25, 1.4], [0.22, 1.56], [0.13, 1.72], [0.03, 1.84]], 3), P.body, 20);
    k.mat(0.85, 1).ball(0.065, 0, 1.89, 0, P.trim).torus(0.215, 0.025, 0, 1.27, 0, P.trim);
    // the slit, glowing
    // the mitre's diagonal cut, inlaid and glowing
    const mitre = y => { const pr = [[1.24, 0.2], [1.4, 0.25], [1.56, 0.22], [1.72, 0.13], [1.84, 0.03]]; for (let i = 1; i < pr.length; i++) if (y <= pr[i][0]) { const t = (y - pr[i - 1][0]) / (pr[i][0] - pr[i - 1][0]); return pr[i - 1][1] + (pr[i][1] - pr[i - 1][1]) * t; } return 0.03; };
    const cut = (w, lift, a0, a1) => {
      const p = [], n = [], idx = [], N = 16;
      for (let s = 0; s <= N; s++) {
        const a = a0 + (a1 - a0) * s / N, c = Math.cos(a), z = Math.sin(a), taper = Math.min(1, Math.sin(s / N * Math.PI) * 3);
        const y = 1.56 + c * 0.13;
        for (const e of [-1, 1]) { const yy = y + e * w * taper, r = mitre(yy) + lift; p.push(c * r, yy, z * r); n.push(c, 0.3, z); }
        if (s < N) { const v = s * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
      }
      return { p, n, i: idx };
    };
    k.mat(0.1).add(cut(0.05, 0.012, -2.3, 2.3), '#120c14');
    k.glow(2.2).add(cut(0.02, 0.02, -2.1, 2.1), P.gem);
    visor(k, P, 0.252, 1.4, 0.08, 1.5); eyes(k, P, 0.25, 1.4, 0.09, 0.035);
    k.anim('cloth', -0.15, 1.05, 0).mat(0.15).cape(0.2, 0.44, 1.06, 0.34, 1.8, P.cloth, 6, 10, Math.PI, 0.035, P.trim).anim(0);
    // halo
    k.anim('spin', 0, 1.62, 0).glow(1.8).torus(0.36, 0.018, 0, 1.62, 0, P.gem, Math.PI / 2 - 0.25, 0, 0, 28);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78; k.gem(0.04, Math.cos(a) * 0.36, 1.62 + Math.sin(a) * 0.09, Math.sin(a) * 0.35, P.trim, 1.6); }
    k.anim(0);
    // crozier
    k.anim('armR', 0.1, 0.85, 0.45);
    hand(k, P, 0.14, 0.85, 0.45);
    k.push(0.14, 0.85, 0.45, 0, 0, -0.12);
    k.mat(0.85, 1).cyl(0.028, 0.028, 1.5, 0, -0.7, 0, P.trim, 8);
    k.sweep([[0, 0.78, 0.03], [0, 0.9, 0.035], [0.08, 1.02, 0.035], [0.2, 1.0, 0.03], [0.24, 0.9, 0.028], [0.17, 0.84, 0.02]], P.trim, 8);
    k.glow(2.6).ball(0.075, 0.12, 0.92, 0, P.gem);
    k.pop();
    k.anim('armL', 0.15, 0.85, -0.42);
    hand(k, P, 0.18, 0.8, -0.42, 0.075);
    k.glow(2.2).gem(0.09, 0.22, 1.02, -0.44, P.gem, 1.5);
    k.anim(0);
  },
  queen(k, P) {
    foot(k, P, 0.44, 0.32);
    stem(k, P, 0.33, 0.14, 0.31, 1.22);
    // gown panels
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.mat(0.25).add(lathe(curve([[0.35, 0.34], [0.26, 0.48], [0.18, 0.8], [0.15, 1.05]], 3), 3, a - 0.22, a + 0.22), P.cloth); }
    k.mat(0.85, 1).torus(0.15, 0.03, 0, 1.0, 0, P.trim);
    k.glow(2.2).gem(0.06, 0.17, 1.08, 0, P.gem);
    collar(k, P, 0.3, 1.24, 0.07); collar(k, P, 0.22, 1.35, 0.05);
    k.mat(0.7).lathe(curve([[0.13, 1.37], [0.17, 1.5], [0.2, 1.62], [0.27, 1.8]], 3), P.body, 20);
    visor(k, P, 0.19, 1.56, 0.08, 1.6); eyes(k, P, 0.185, 1.565, 0.075, 0.035);
    k.mat(0.85, 1).lathe([[0.25, 1.74], [0.29, 1.8], [0.29, 1.86], [0.2, 1.86]], P.trim, 20);
    crownSpikes(k, P, 0.26, 1.84, 8, 0.2);
    k.mat(0.4).ball(0.2, 0, 1.86, 0, P.cloth, 1, 0.8, 1, 14);
    k.mat(0.85, 1).ball(0.07, 0, 2.06, 0, P.trim);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.glow(2).ball(0.025, Math.cos(a) * 0.295, 1.81, Math.sin(a) * 0.295, P.gem, 1, 1, 1, 6); }
    // mantle and high collar
    k.mat(0.3).add(lathe([[0.16, 1.3], [0.3, 1.42], [0.4, 1.62]], 12, Math.PI - 1.3, Math.PI + 1.3), P.cloth);
    k.add(lathe([[0.39, 1.62], [0.29, 1.42], [0.15, 1.3]], 12, Math.PI - 1.3, Math.PI + 1.3), P.cloth2);
    k.anim('cloth', -0.15, 1.25, 0).mat(0.2).cape(0.22, 0.5, 1.26, 0.2, 1.9, P.cloth, 6, 12, Math.PI, 0.04, P.trim).anim(0);
    // orbiting shards
    k.anim('orbit', 0, 1.2, 0);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; k.glow(2.2).gem(0.06, Math.cos(a) * 0.62, 1.25 + i * 0.12, Math.sin(a) * 0.62, P.gem, 2.2); }
    k.anim('armR', 0.1, 1.0, 0.48);
    hand(k, P, 0.16, 0.98, 0.48, 0.08);
    k.push(0.16, 0.98, 0.48, 0, 0, -0.2);
    k.mat(0.85, 1).cyl(0.025, 0.02, 1.1, 0, -0.45, 0, P.trim, 8).torus(0.12, 0.02, 0, 0.78, 0, P.trim, 0, 0, 0, 16);
    k.glow(2.8).gem(0.08, 0, 0.78, 0, P.gem, 1.5);
    k.pop();
    k.anim('armL', 0.1, 1.0, -0.46);
    hand(k, P, 0.18, 0.95, -0.46, 0.075);
    k.push(0.18, 0.95, -0.46, 0, -0.2, -0.7); sword(k, P, 0.85, 0.05); k.pop().anim(0);
  },
  king(k, P) {
    foot(k, P, 0.5, 0.36);
    stem(k, P, 0.38, 0.17, 0.35, 1.35);
    const robe = curve([[0.4, 0.38], [0.3, 0.55], [0.215, 0.95], [0.19, 1.3]], 3);
    k.mat(0.2).add(lathe(robe, 4, -0.32, 0.32), P.cloth);
    for (const a of [-0.36, 0.36, 1.5, -1.5, 2.4, -2.4]) k.mat(0.85, 1).add(lathe(robe.map(([r, y]) => [r + 0.008, y]), 2, a - 0.07, a + 0.07), P.trim);
    k.glow(2).gem(0.07, 0.27, 0.8, 0, P.gem, 1.4);
    collar(k, P, 0.36, 1.38, 0.09); collar(k, P, 0.27, 1.52, 0.06);
    // ermine
    k.mat(0.1).torus(0.3, 0.09, 0, 1.3, 0, '#f4f1ea', Math.PI / 2, 0, 0, 18);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; k.box(0.03, 0.05, 0.03, Math.cos(a) * 0.385, 1.3, Math.sin(a) * 0.385, '#1a1a1a'); }
    k.mat(0.7).lathe(curve([[0.16, 1.55], [0.2, 1.7], [0.24, 1.88], [0.31, 2.08]], 3), P.body, 20);
    visor(k, P, 0.222, 1.78, 0.1, 1.6); eyes(k, P, 0.215, 1.79, 0.09, 0.042);
    k.mat(0.85, 1).lathe([[0.29, 2.02], [0.34, 2.08], [0.34, 2.18], [0.26, 2.2]], P.trim, 20);
    crownSpikes(k, P, 0.31, 2.17, 8, 0.13);
    k.mat(0.3).ball(0.27, 0, 2.18, 0, P.cloth, 1, 0.75, 1, 14);
    k.mat(0.85, 1).torus(0.27, 0.025, 0, 2.18, 0, P.trim, 0, 0, 0, 16, Math.PI).torus(0.27, 0.025, 0, 2.18, 0, P.trim, 0, Math.PI / 2, 0, 16, Math.PI);
    k.ball(0.08, 0, 2.48, 0, P.trim);
    k.box(0.08, 0.36, 0.09, 0, 2.7, 0, P.trim, 0.02).box(0.08, 0.09, 0.28, 0, 2.74, 0, P.trim, 0.02);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.glow(2.2).gem(0.04, Math.cos(a) * 0.345, 2.12, Math.sin(a) * 0.345, P.gem); }
    k.anim('cloth', -0.2, 1.35, 0).mat(0.2).cape(0.3, 0.58, 1.3, 0.22, 2.1, P.cloth2, 6, 12, Math.PI, 0.045, P.trim).anim(0);
    k.anim('armR', 0.2, 1.05, 0.55);
    hand(k, P, 0.3, 1.05, 0.55, 0.11);
    k.push(0.3, 1.05, 0.55, 0, 0, -0.1); sword(k, P, 1.3, 0.13); k.pop();
    k.anim('armL', 0.2, 1.05, -0.55);
    hand(k, P, 0.32, 1.0, -0.55, 0.1);
    k.mat(0.85, 1).ball(0.13, 0.34, 1.2, -0.55, P.trim); k.glow(2.4).gem(0.06, 0.34, 1.38, -0.55, P.gem);
    k.anim(0);
  },
};
function curve4(pts) {
  const a = curve(pts.map(p => [p[0] + 10, p[1]]), 2), b = curve(pts.map(p => [p[2], p[3]]), 2);
  return a.map((p, i) => [p[0] - 10, p[1], b[i][0], b[i][1]]);
}

// ---------------------------------------------------------------- lesser pieces
function mini(k, P) {
  k.mat(0.6).lathe([[0.26, 0], [0.27, 0.08], [0.22, 0.14], [0.2, 0.18], [0.13, 0.3], [0.1, 0.5], [0.18, 0.53], [0.18, 0.57], [0.1, 0.6]], P.body, 12);
  k.ball(0.17, 0, 0.74, 0, P.body, 1, 1, 1, 10);
  k.mat(0.3).torus(0.235, 0.03, 0, 0.13, 0, P.cloth, Math.PI / 2, 0, 0, 12);
  k.glow(2.2); for (const z of [1, -1]) k.box(0.04, 0.04, 0.06, 0.155, 0.75, z * 0.06, P.gem);
  k.mat(0.6);
}
const UNIT = {
  footman(k, P) {
    mini(k, P);
    k.mat(0.8, 0.8).lathe([[0.2, 0.8], [0.19, 0.84], [0.13, 0.93], [0, 0.97]], P.steel, 10);
    k.mat(0.3).box(0.2, 0.08, 0.04, -0.02, 0.99, 0, P.cloth);
    k.anim('armR', 0.05, 0.42, 0.27).mat(0.9, 1).box(0.03, 0.46, 0.07, 0.18, 0.62, 0.28, P.steel, 0, 0, 0, -0.6).mat(0.8, 1).box(0.05, 0.04, 0.16, 0.06, 0.44, 0.28, P.trim, 0, 0, 0, -0.6);
    k.anim('armL', 0.1, 0.4, -0.25).mat(0.4).cyl(0.17, 0.17, 0.05, 0.14, 0.4, -0.24, P.cloth, 10, -Math.PI / 2 + 0.0, 0.6).mat(0.8, 1).ball(0.05, 0.17, 0.4, -0.29, P.trim, 1, 1, 1, 6).anim(0);
  },
  squire(k, P) { k.push(0, 0, 0, 0, 0, 0, 0.85); UNIT.footman(k, P); k.glow(2).torus(0.14, 0.02, 0, 1.12, 0, '#8fe388', Math.PI / 2, 0, 0, 12); k.pop(); },
  archer(k, P) {
    mini(k, P);
    k.mat(0.2).lathe([[0.2, 0.66], [0.21, 0.78], [0.14, 0.92], [0, 1.08]], P.cloth, 10);
    k.mat(0.2).add(lathe([[0.24, 0.2], [0.15, 0.5]], 8, Math.PI - 1.4, Math.PI + 1.4), P.cloth2);
    k.anim('thrust', 0.1, 0.5, 0.22);
    k.push(0.28, 0.52, 0.16, 0, 0, -Math.PI / 2);
    k.mat(0.4).torus(0.3, 0.022, 0, -0.12, 0, P.wood, 0, 0, Math.PI / 2 - 1.2, 10, 2.4);
    k.glow(2).box(0.025, 0.5, 0.025, 0, 0.1, 0, P.gem);
    k.pop().anim(0);
  },
  siege(k, P) {
    k.mat(0.3).box(0.9, 0.14, 0.56, 0, 0.3, 0, P.wood, 0.03);
    k.mat(0.8, 1).box(0.94, 0.05, 0.6, 0, 0.38, 0, P.trim);
    for (const x of [-0.3, 0.3]) for (const z of [-0.32, 0.32]) { k.anim('wheel', x, 0.2, z).mat(0.6).cyl(0.2, 0.2, 0.08, x, 0.2, z - 0.04, P.body, 12, Math.PI / 2).mat(0.8, 1).box(0.3, 0.05, 0.1, x, 0.2, z, P.trim); }
    k.anim(0);
    for (const z of [-0.2, 0.2]) k.mat(0.6).box(0.12, 0.5, 0.08, 0.05, 0.62, z, P.body, 0.02);
    k.mat(0.3).box(0.5, 0.04, 0.5, -0.1, 0.42, 0, P.cloth);
    k.anim('armR', 0.05, 0.6, 0).mat(0.4).box(0.8, 0.08, 0.08, -0.2, 0.72, 0, P.wood, 0, 0, 0, -0.45);
    k.mat(0.8, 1).cyl(0.14, 0.08, 0.1, -0.55, 0.86, 0, P.trim, 8);
    k.glow(2.2).ball(0.12, -0.55, 1.02, 0, P.gem, 1, 1, 1, 8).anim(0);
  },
  imp(k) {
    k.mat(0.2).blob(0.3, 0, 0.42, 0, '#5d7a3a', 1, 1, 1.05, 1);
    k.blob(0.2, -0.05, 0.72, 0, '#7a9a44', 2);
    for (const s of [1, -1]) {
      k.mat(0.3).cyl(0, 0.05, 0.3, 0, 0.82, s * 0.12, '#d8c8a0', 5, s * 0.6);
      k.glow(2.6).ball(0.05, 0.27, 0.5, s * 0.11, '#ffcf40', 0.6, 1, 1, 6);
      k.anim(s > 0 ? 'armR' : 'armL', 0, 0.45, s * 0.3).mat(0.2).cyl(0.03, 0.06, 0.4, 0, 0.45, s * 0.3, '#6b4a2a', 5, 0, 0, -1.9).anim(0);
      k.mat(0.2).cyl(0.06, 0.08, 0.2, 0, 0, s * 0.14, '#4a3520', 6);
    }
  },
  golem(k) {
    const st = '#b9b2a6', st2 = '#8d877e';
    k.mat(0.3);
    for (const s of [1, -1]) k.rock(0.22, 0, 0.25, s * 0.25, st2, s + 2, 1, 1.3, 1);
    k.rock(0.5, 0, 0.9, 0, st, 3, 0.85, 0.9, 1.15);
    k.rock(0.24, 0.12, 1.45, 0, st, 4, 1, 0.9, 1.1);
    k.mat(0.1).blob(0.3, -0.1, 1.25, 0.3, '#6f8f4a', 1, 1, 0.5, 1);
    k.glow(2.4).box(0.06, 0.06, 0.26, 0.34, 1.47, 0, '#ffb84a').gem(0.12, 0.42, 0.92, 0, '#ffb84a');
    for (const s of [1, -1]) { k.anim(s > 0 ? 'armR' : 'armL', 0, 1.15, s * 0.6).mat(0.3).rock(0.24, 0, 1.1, s * 0.62, st2, 5).rock(0.22, 0.12, 0.62, s * 0.7, st, 1, 1, 1.3, 1); }
    k.anim(0);
  },
  wisp(k) {
    k.anim('bob', 0, 0.8, 0);
    k.glow(2.6).gem(0.2, 0, 0.85, 0, '#ffd36a', 1.5);
    k.mat(0.85, 1).torus(0.3, 0.025, 0, 0.85, 0, '#d9a441', 0.4, 0, 0, 16).torus(0.3, 0.025, 0, 0.85, 0, '#d9a441', -0.4, 1.5, 0, 16);
    k.anim('orbit', 0, 0.85, 0).glow(2);
    for (let i = 0; i < 3; i++) k.gem(0.06, Math.cos(i * 2.1) * 0.45, 0.85 + (i - 1) * 0.15, Math.sin(i * 2.1) * 0.45, '#fff0b0');
    k.anim(0);
  },
  boss(k) {
    // The Automaton: a brass chess engine rising from its cabinet.
    const brass = '#c8923c', bronze = '#7a5230', wood = '#5a3424', iron = '#3b3a40';
    k.mat(0.35).slab(1.5, 1.0, 2.0, 0, 0.15, 0, wood, 0.06);
    k.mat(0.85, 1).slab(1.6, 0.1, 2.1, 0, 1.12, 0, brass, 0.03).slab(1.6, 0.12, 2.1, 0, 0.1, 0, brass, 0.03);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) k.mat(0.6).box(0.3, 0.03, 0.3, -0.45 + i * 0.3 + 0.1, 1.235, -0.75 + j * 0.3, (i + j) % 2 ? '#2a2020' : '#e8dcc0');
    for (const z of [-0.5, 0.5]) { k.mat(0.3).box(0.05, 0.7, 0.7, 0.76, 0.65, z, '#3e2218', 0.02); k.glow(2).gem(0.1, 0.8, 0.65, z, '#ff9a3a'); }
    for (const x of [-0.6, 0.6]) for (const z of [-0.85, 0.85]) k.mat(0.8, 1).ball(0.14, x, 0.1, z, bronze);
    // gears
    for (const s of [1, -1]) {
      k.anim('wheel', -0.1, 0.65, s * 1.03).mat(0.85, 1).cyl(0.32, 0.32, 0.06, -0.1, 0.65, s * 1.03 - 0.03, brass, 14, Math.PI / 2);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; k.box(0.1, 0.1, 0.06, -0.1 + Math.cos(a) * 0.35, 0.65 + Math.sin(a) * 0.35, s * 1.03, brass, 0, 0, 0, a); }
      k.anim(0);
    }
    k.push(-0.35, 1.2, 0);
    k.mat(0.8, 0.9).lathe(curve([[0.45, 0], [0.35, 0.4], [0.5, 0.9], [0.62, 1.3], [0.4, 1.55], [0.2, 1.62]], 2), brass, 18);
    k.mat(0.3).add(lathe(curve([[0.5, 0.02], [0.42, 0.4], [0.56, 0.9], [0.67, 1.3], [0.45, 1.56]], 2), 12, Math.PI - 1.9, Math.PI + 1.9), '#6a1f4a');
    k.glow(2.8).ball(0.2, 0.5, 1.05, 0, '#ffae42');
    k.mat(0.8, 1).torus(0.22, 0.04, 0.55, 1.05, 0, bronze, 0, Math.PI / 2, 0, 16);
    k.anim('head', 0, 1.6, 0);
    k.mat(0.8, 0.9).ball(0.36, 0.05, 1.95, 0, '#d9b48a', 1, 1.1, 0.95, 14);
    k.mat(0.3).box(0.1, 0.12, 0.5, 0.36, 2.0, 0, iron);
    k.glow(3); for (const s of [1, -1]) k.ball(0.07, 0.41, 2.0, s * 0.13, '#ffcf60', 0.5, 0.8, 1.2, 8);
    k.mat(0.2).ball(0.46, 0, 2.3, 0, '#e9e0cc', 1, 0.62, 1, 14).torus(0.4, 0.1, 0, 2.2, 0, '#d8ccb0');
    k.glow(2.6).gem(0.1, 0.48, 2.32, 0, '#ff5a4a');
    k.mat(0.85, 1).cyl(0, 0.08, 0.4, 0, 2.5, 0, brass, 8);
    k.mat(0.4).sweep([[0.3, 1.8, 0.1, 0.2], [0.36, 1.6, 0.08, 0.14], [0.36, 1.45, 0.02, 0.04]], iron, 8);
    for (const s of [1, -1]) {
      k.anim(s > 0 ? 'armR' : 'armL', 0, 1.35, s * 0.7);
      k.mat(0.85, 1).ball(0.28, 0, 1.35, s * 0.72, bronze);
      k.mat(0.3).sweep([[0, 1.3, 0.2], [0.2, 0.8, 0.18], [0.7, 0.75, 0.15]], '#6a1f4a', 8, 0, 0, s * 0.85);
      k.mat(0.85, 1).ball(0.22, 0.85, 0.75, s * 0.85, brass);
      if (s > 0) { k.push(0.9, 0.75, 0.85, 0, 0, -0.5).mat(0.8, 1).cyl(0.05, 0.05, 1.6, 0, -0.5, 0, iron, 8).box(0.6, 0.4, 0.4, 0, 1.2, 0, brass, 0.05).glow(2.4).box(0.64, 0.12, 0.2, 0, 1.2, 0, '#ffae42').pop(); }
    }
    k.anim(0).pop();
  },
  tower(k, P) {
    k.mat(0.3).lathe([[0.95, -0.2], [0.95, 0.25], [0.82, 0.35], [0.8, 0.55], [0, 0.56]], P.stone2, 8);
    k.mat(0.6).lathe([[0.72, 0.5], [0.74, 0.68], [0.6, 0.85], ...curve([[0.56, 0.9], [0.44, 1.5], [0.4, 2.3], [0.44, 2.7]], 3)], P.body, 18);
    k.mat(0.85, 1).torus(0.6, 0.05, 0, 0.86, 0, P.trim).torus(0.43, 0.04, 0, 1.9, 0, P.trim);
    k.mat(0.6).lathe([[0.44, 2.68], [0.68, 2.95], [0.7, 3.05], [0.7, 3.3], [0.5, 3.3], [0.5, 3.15], [0, 3.15]], P.body, 18);
    k.mat(0.85, 1).torus(0.7, 0.045, 0, 3.02, 0, P.trim);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.mat(0.6).box(0.2, 0.3, 0.3, Math.cos(a) * 0.6, 3.44, Math.sin(a) * 0.6, P.body, 0.03, -a); }
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + Math.PI / 4;
      k.push(0, 0, 0, -a);
      k.glow(2).box(0.06, 0.4, 0.09, 0.44, 2.3, 0, P.gem);
      k.anim('cloth', 0.7, 2.95, 0).mat(0.2).extrude([[-0.16, 0], [0.16, 0], [0.16, -0.8], [0, -0.98], [-0.16, -0.8]], 0.03, P.cloth, 0.66, 2.92, 0, 0, 0, Math.PI / 2, 0);
      k.mat(0.85, 1).gem(0.08, 0.69, 2.55, 0, P.trim);
      k.anim(0).pop();
      k.mat(0.3).box(0.3, 0.9, 0.3, Math.cos(a) * 0.72, 0.75, Math.sin(a) * 0.72, P.stone, 0.05, -a);
    }
    k.anim('spin', 0, 4.1, 0);
    k.glow(2.6).gem(0.34, 0, 4.15, 0, P.gem, 1.6);
    k.mat(0.85, 1).torus(0.52, 0.03, 0, 4.15, 0, P.trim, 1.1, 0, 0, 24).torus(0.46, 0.025, 0, 4.15, 0, P.trim, -1.1, 1.2, 0, 24);
    k.anim(0);
  },
  rubble(k, P) {
    const R = rng(4);
    k.mat(0.3).lathe([[0.95, -0.2], [0.95, 0.25], [0.82, 0.35], [0.8, 0.5], [0, 0.5]], P.stone2, 8);
    k.mat(0.5).lathe([[0.72, 0.45], [0.74, 0.68], [0.6, 0.85], [0.5, 1.0], [0.2, 0.9]], P.body2, 12);
    for (let i = 0; i < 9; i++) { const a = R() * TAU, d = 0.3 + R() * 0.9; k.rock(0.15 + R() * 0.2, Math.cos(a) * d, d > 0.8 ? 0.1 : 0.8, Math.sin(a) * d, i % 2 ? P.body2 : P.stone, i, 1, 0.8, 1, a, 0); }
    k.push(0.9, 0.3, 0.5, 0.6, 0, 1.3).mat(0.5).lathe([[0.4, 0], [0.6, 0.25], [0.6, 0.5], [0, 0.5]], P.body2, 10).pop();
  },
};

const geos = new Map();
export function model(key, team = 0, detail = 1) {
  const id = `${key}:${team}:${detail}`;
  let g = geos.get(id);
  if (g) return g;
  const k = new Kit(detail);
  k.shade = (x, y) => 0.72 + 0.28 * Math.min(1, Math.max(0, y / 0.5));
  (HERO[key] || UNIT[key])(k, PAL[team] || PAL[0]);
  g = k.build(); geos.set(id, g);
  return g;
}
export const HEIGHT = { pawn: 1.5, rook: 1.85, knight: 1.65, bishop: 2.0, queen: 2.15, king: 2.9, footman: 1.05, squire: 1.0, archer: 1.1, siege: 1.15, imp: 1.0, golem: 1.7, wisp: 1.3, boss: 4.2, tower: 4.8 };
