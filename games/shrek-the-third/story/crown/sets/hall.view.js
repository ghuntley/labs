import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import { curtains, royal } from '../view/common.js';
import { DAIS as D, COLS } from './hall.js';
const PI = Math.PI;

const greatWindow = (x, w, h, r) => {
  Pt.stained({ n: 8, motif: false, pal: ['#d8402a', '#f0a030', '#4a78c8', '#f0d070', '#d86a90', '#4a9a60'] })(x, w, h, r);
  // sun, clouds and a castle in glass
  const lead = () => { x.strokeStyle = '#1a1410'; x.lineWidth = w / 110; x.stroke(); };
  Pt.circ(x, w * 0.62, h * 0.36, w * 0.2, '#f4a040'); lead();
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.beginPath(); x.moveTo(w * 0.62 + Math.cos(a) * w * 0.2, h * 0.36 + Math.sin(a) * w * 0.2); x.lineTo(w * 0.62 + Math.cos(a) * w * 0.3, h * 0.36 + Math.sin(a) * w * 0.3); lead(); }
  for (const [cx, cy, s] of [[0.3, 0.3, 1], [0.5, 0.48, 1.3], [0.75, 0.55, 0.9]]) for (let k = 0; k < 4; k++) { Pt.circ(x, w * cx + (k - 1.5) * w * 0.07 * s, h * cy - (k % 2) * w * 0.04, w * 0.07 * s, '#f0b8a0'); lead(); }
  x.fillStyle = '#e8d8b8'; x.fillRect(w * 0.3, h * 0.68, w * 0.4, h * 0.2); x.strokeRect(w * 0.3, h * 0.68, w * 0.4, h * 0.2);
  for (const [cx, t] of [[0.32, 0.6], [0.5, 0.54], [0.68, 0.6]]) { x.fillStyle = '#e8d8b8'; x.fillRect(w * cx - w * 0.04, h * t, w * 0.08, h * 0.2); x.strokeRect(w * cx - w * 0.04, h * t, w * 0.08, h * 0.2); Pt.poly(x, [[w * cx - w * 0.06, h * t], [w * cx, h * t - h * 0.09], [w * cx + w * 0.06, h * t]], '#c83a30'); lead(); }
  Pt.poly(x, [[0, h], [0, h * 0.88], [w * 0.5, h * 0.82], [w, h * 0.88], [w, h]], '#4a8a50'); lead();
};

export const build = stage(async S => {
  const G = S.G, ball = S.is('ball'), R = S.rand;
  const stone = 'castle_stone', trim = 'p#d8c8b0', gold = 'm#d0a040', carpet = ball ? 'c#2a3a8a' : 'c#8a1a24', ban = ball ? '#8a1a24' : '#9a2a1a';
  const X0 = -14, X1 = 14, Z0 = -26, Z1 = 24, H = 16;
  G.floor(ball ? 'parquet' : 'marble_check', X0, Z0, X1, Z1, 0);
  // carpet and dais
  G.box(carpet, 0, 0, 7.5, 4, 0.03, 33, { b: 0 }); for (const s of [-1, 1]) G.box(gold, s * 1.9, 0, 7.5, 0.1, 0.04, 33, { b: 0 });
  G.span(stone, X0, 0, Z0, X1, D, -14, { b: 0 }); G.floor(ball ? 'planks' : 'marble', X0, Z0, X1, -14, D + 0.005);
  G.stairs('p#cfc4b4', 0, 0, -9, 10, D, 5, 8);
  for (let i = 0; i < 8; i++) G.box(carpet, 0, (i + 1) * D / 8 - D / 8, -9 - (i + 0.5) * 5 / 8 + 0.01, 5, D / 8 + 0.02, 5 / 8 + 0.03, { b: 0 });
  G.box(carpet, 0, D, -18, 5, 0.03, 8, { b: 0 });
  for (const s of [-1, 1]) {
    A.balustrade(G, trim, s * 5.2, -14.2, s * 13.8, -14.2, D, 1);
    G.beam(trim, [s * 5.2, 0.9, -9], [s * 5.2, D + 0.9, -14], 0.35, 0.2); G.box(trim, s * 5.2, 0, -9, 0.6, 1.3, 0.6); G.ball(gold, s * 5.2, 1.5, -9, 0.25);
    for (let i = 0; i < 4; i++) G.box(trim, s * (6.5 + i * 2), 0.3, -13.97, 1.4, 0.9, 0.06);
  }

  const glass = S.painted(256, 512, Pt.stained({ n: 5 }), { glow: ball ? 0.35 : 1.3 });
  const big = S.painted(512, 768, greatWindow, { glow: ball ? 0.5 : 1.4 });
  A.walls(G, X0, Z0, X1, Z1, (s, w) => {
    const L = v => A.wallX(s, v, X0, Z0, X1, Z1);
    A.wall(G, stone, w, H + 4, [], 0.6);
    A.moulding(G, trim, w, 11.5, 0.5, 0.4); A.moulding(G, trim, w, 3.2, 0.25, 0.2);
    if (s === 'n') {
      A.archCard(G, big, 0, 5, 0.05, 7, 10.5, { kind: 'point' }); A.frame(G, trim, 0, 5, 7, 10.5, 0.5, 0.6, { kind: 'point' });
      for (const d of [-1.2, 1.2]) G.box(trim, d, 5, 0.12, 0.14, 9.6, 0.14, { b: 0 });
      for (const d of [-1, 1]) { A.archCard(G, glass, d * 7.5, 6, 0.05, 2.4, 6.5, { kind: 'point' }); A.frame(G, trim, d * 7.5, 6, 2.4, 6.5, 0.3, 0.4, { kind: 'point' }); A.hangBanner(S, G, d * 11.5, 5, 2, 6, Pt.banner({ bg: ban })); }
    } else if (s === 's') {
      A.door(G, 0, 5, 7.5, { wood: 'w#5a3420', trim, t: 0.5, z: 0.1 });
      A.archCard(G, glass, 0, 9, 0.05, 5, 5, { kind: 'circle' }); G.rot(0, 11.5, 0.15, PI / 2, 0, 0, () => G.ring(trim, 0, 0, 0, 2.6, 0.25, { seg: 28 }));
      for (const d of [-1, 1]) { A.door(G, d * 8, 2.6, 4.5, { trim, z: 0.1 }); A.picture(S, G, d * 8, 6, 2.4, 3, royal(d > 0 ? 0 : 1), { px: 256 }); }
    } else {
      for (let i = 0; i < 7; i++) {
        const x = L(-20.5 + i * 7);
        A.archCard(G, glass, x, 4.5, 0.05, 3, 6.5, { kind: 'point' }); A.frame(G, trim, x, 4.5, 3, 6.5, 0.3, 0.4, { kind: 'point' });
        G.box(trim, x, 4.5, 0.1, 0.12, 6, 0.12, { b: 0 });
        if (i < 6) { G.box(trim, x + 3.5, 0, 0.3, 1, 12, 0.6); A.sconce(G, S, x + 3.5 - 0.9, 2.4); }
        if (i > 1) A.panel(G, 'w#6a4a34', x, 0.2, 4, 2.6, 0.06, { z: 0.03, rise: 0.6 });
      }
    }
  });
  // colonnade and vaults
  for (const z of COLS) for (const s of [-1, 1]) {
    const x = s * 9.5;
    A.column(G, 'p#cfc2b0', x, z, 0.7, 10, { cap: trim, bands: [3.2] });
    for (let k = 0; k < 4; k++) G.cyl(trim, x + Math.sin(k * PI / 2 + 0.78) * 0.68, 0.8, z + Math.cos(k * PI / 2 + 0.78) * 0.68, 0.16, 8.4, { seg: 8, open: true });
    if (z < 18) G.at(x, 10, z + 3.5, PI / 2, () => { A.frame(G, trim, 0, 0, 6.2, 3.4, 0.5, 0.9, { rise: 3, z: 0 }); });
    G.at(s * 11.75, 10, z, 0, () => A.frame(G, trim, 0, 0, 4, 2.6, 0.4, 0.6, { rise: 2.2, z: 0 }));
    G.at(x - s * 0.75, 0, z, -s * PI / 2, () => A.hangBanner(S, G, 0, 3.6, 1.5, 5, Pt.banner({ bg: (z + 10) % 2 ? ban : '#b85a1a', text: (z + 10) % 14 === 0 ? 'F' : undefined })));
    if (ball) { A.candelabra(G, S, x - s * 1.3, 0, z + 1.2, 1.8); }
  }
  for (const s of [-1, 1]) G.box(stone, s * 9.5, 13.6, 4, 1, 3, 30, { b: 0 });
  // barrel vault
  G.surf('p#b8a8c0', 16, 1, (u, v) => [Math.cos(u * PI) * 9.5, 14 + Math.sin(u * PI) * 5, Z0 + v * 50], { flip: true, su: 30, sv: 50 });
  for (let z = Z0 + 2; z < Z1; z += 7) G.tube(trim, Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * PI) * 9.4, 14 + Math.sin(i / 12 * PI) * 4.9, z]), 0.25, { seg: 6, steps: 16 });
  G.tube(gold, [[0, 18.8, Z0], [0, 18.8, Z1]], 0.15, { seg: 6 });
  for (const s of [-1, 1]) G.ceil('p#b8a898', s > 0 ? 9.5 : -14, Z0, s > 0 ? 14 : -9.5, Z1, 13.5);
  for (let i = 0; i < 40; i++) { const a = R.range(0.5, 2.6); G.ball('e#e8c870', Math.cos(a) * 9.3, 14 + Math.sin(a) * 4.8, R.range(Z0, Z1), 0.08, 0.08, 0.08, { seg: 4 }); }

  const spots = [];
  if (!ball) {
    await S.glb('throne', -1.2, D, -22.5, 0, 1.15); await S.glb('throne', 1.2, D, -22.5, 0, 1.15);
    for (const s of [-1, 1]) { A.planter(G, s * 6.5, D, -16, 1.6); A.candelabra(G, S, s * 4, D, -22, 2); }
    G.box('c#7a1a24', 0, D, -19, 0.9, 0.15, 0.6, { b: 0.05 });
    for (let i = 0; i < 160; i++) { const s = i % 2 ? 1 : -1, x = s * R.range(3.2, 8.3), z = R.range(-7.5, 16); spots.push([x, 0, z, Math.atan2(-x, -14 - z)]); }
    S.crowd(110, 'nobles', spots, 'idle', { name: 'crowd' });
    S.shaft([0, 12, -25], [0, D, -15], 3, 4, '#ffd0a0', 0.14);
    for (let i = 1; i < 6; i += 1) S.shaft([13.5, 9, -20.5 + i * 7], [5, 0, -17 + i * 7], 1.2, 2.2, '#ffe0b0', 0.1);
    S.light([0, 8, -14], '#ffd8b0', 220, 30); S.light([0, 9, 4], '#ffe0c0', 200, 34); S.light([0, 8, 16], '#ffd0a0', 120, 26);
  } else {
    // curtain wall across the dais
    G.at(0, D, -19, 0, () => {
      const sh = [[-14, 0], [-4, 0], [-4, 8.5], [4, 8.5], [4, 0], [14, 0], [14, 6], [7, 7.5], [5.5, 11.5], [0, 13.5], [-5.5, 11.5], [-7, 7.5], [-14, 6]];
      G.extrude('d#7a2a30', sh, 0.4);
      G.tube(gold, sh.slice(6).map(p => [p[0], p[1], 0.2]), 0.18, { smooth: false, seg: 6 });
      for (const s of [-1, 1]) { A.column(G, 'p#e0d0b8', s * 4.5, 0.4, 0.35, 8.6, { cap: gold }); for (let k = 0; k < 3; k++) { A.panel(G, 'c#2a3a8a', s * (6.6 + k * 2.8), 0.8, 1.8, 4.6, 0.06, { z: 0.22 }); A.frame(G, gold, s * (6.6 + k * 2.8), 0.8, 1.8, 4.6, 0.12, 0.15, { z: 0.25 }); } }
      G.box(gold, 0, 8.5, 0.3, 9.8, 0.35, 0.6);
      for (let i = 0; i < 4; i++) G.surf('c#2a3a8a', 8, 3, (u, v) => [-4 + i * 2 + u * 2, 8.5 - v * (0.5 + Math.sin(u * PI) * 0.6), 0.45 + Math.sin(u * PI) * 0.1], { flip: true });
    });
    curtains(S, 'curtain', 8, 8.5, 'c#34448e');
    // backstage: heavy drapes and a tapestry along the rear wall
    G.drape('c#3a2a4a', 0, D, Z0 + 0.5, 28, 9, { depth: 0.15, folds: 60, back: false });
    G.at(0, D, Z0 + 0.75, 0, () => { A.picture(S, G, 0, 0.8, 5, 3.4, Pt.landscape({ sky: ['#8a6a50', '#c8a070'], hills: ['#6a6a4a', '#5a5a3a', '#4a4a2a'] }), { px: 384, frame: 'c#6a4a2a' }); for (const d of [-1, 1]) { A.sconce(G, S, d * 4, 2.6); A.sconce(G, S, d * 9, 2.6); } });
    for (const s of [-1, 1]) G.at(s * 13.6, D, -22.5, -s * PI / 2, () => G.drape('c#3a2a4a', 0, 0, 0, 7, 9, { depth: 0.15, back: false }));
    for (let i = 0; i < 6; i++) G.cyl('c#8a7a60', -12 + i * 0.3, D, -19.6, 0.02, 10, { seg: 4 });
    for (let i = 0; i < 3; i++) G.box('c#8a7a60', -11.6 + i * 0.6, D + 3 + i, -19.6, 0.3, 0.5, 0.3, { b: 0.08 });
    S.bake('c-rack', 9, D, -25, 0);
    G.at(0, D, -19.25, PI, () => { for (let i = -6; i <= 6; i++) if (Math.abs(i) > 2) G.box('w#4a3424', i * 2.2, 0, 0.05, 0.15, 5.5, 0.12, { b: 0 }); });
    A.crate(G, -11, D, -24.5, 1.2); A.crate(G, -12.4, D, -24.6, 1); A.crate(G, -11.6, D + 1.2, -24.5, 0.8, 0.4);
    G.at(-7, D, -25.3, 0, () => { A.table(G, 2.4, 0.8, 0.85); A.candle(G, -0.8, 0.85, 0, 0.25, S); A.candle(G, 0.8, 0.85, 0, 0.3, S); });
    G.at(12.5, D, -22, -PI / 2, () => { G.box('w#4a3424', 0, 0, 0, 2.5, 0.1, 0.6); G.box('w#4a3424', 0, 1.6, 0, 2.5, 0.1, 0.3); for (let i = 0; i < 6; i++) G.cyl('m#b0b0b8', -1 + i * 0.4, 0.1, 0, 0.03, 2.6, { seg: 5 }); });
    for (const z of [-4, 6, 16]) A.chandelier(G, S, 0, 9.5, z, 2, 9);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) A.garland(G, [s * 9.5, 8.5, COLS[i]], [s * 9.5, 8.5, COLS[i + 1]], 1.4, ['#e8c060', '#c83a3a', '#f0e8d8']);
    for (let i = 0; i < 200; i++) { const s = i % 2 ? 1 : -1, x = s * R.range(2.6, 8.6), z = R.range(-5, 20); if ([[-6.5, -6], [6.5, 2], [-6.5, 9], [6.5, 14]].some(([a, b]) => Math.abs(x - a) < 1.6 && Math.abs(z - b) < 2.6)) continue; if (Math.abs(x) < 5.8 && z < 6) continue; spots.push([x, 0, z, Math.atan2(-x, -16 - z)]); }
    S.crowd(120, 'nobles', spots, 'idle', { name: 'crowd' });
    const aisles = []; for (let i = 0; i < 160; i++) { const s = i % 2 ? 1 : -1, x = s * R.range(7.6, 13), z = R.range(-8, 22); if (COLS.some(c => Math.hypot(Math.abs(x) - 9.5, z - c) < 1.4)) continue; aisles.push([x, 0, z, -s * PI / 2 + R.range(-0.4, 0.4)]); }
    S.crowd(110, 'nobles', aisles, 'idle', { name: 'aisles', hidden: true });
    S.light([0, 8, -12], '#ffc890', 130, 28); S.light([0, 8.5, 6], '#ffc080', 150, 32); S.light([0, 5.5, -21.5], '#ffb070', 22, 14); S.light([0, 8.5, 16], '#ffb070', 100, 26); S.light([-8, 4.5, -23], '#ff9a50', 14, 12); S.light([8, 4.5, -23], '#ff9a50', 14, 12);
  }
});
