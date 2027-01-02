import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { TABLES } from './tavern.js';
const PI = Math.PI;

const wanted = (i) => (x, w, h, r) => {
  Pt.parchment('WANTED', '', { bg: '#c8b088' })(x, w, h, r);
  x.save(); x.translate(w * 0.2, h * 0.25); x.beginPath(); x.rect(0, 0, w * 0.6, h * 0.45); x.clip(); Pt.portrait([{ hair: '#111', long: true, cloth: '#2a4a9a' }, { hair: '#e8c050', updo: true, cloth: '#6a9ad8' }, { hair: '#6a4020', cloth: '#a02020' }][i % 3])(x, w * 0.6, h * 0.45, r); x.restore();
  Pt.fit(x, ['For trespassing', 'Lost slipper', 'Reward: 3 beans'][i % 3], w / 2, h * 0.82, w * 0.8, h * 0.08, { color: '#3a2010', font: Pt.BODY });
};

export const build = stage(async S => {
  const G = S.G, R = S.rand, X0 = -13, X1 = 13, Z0 = -10, Z1 = 10, H = 6.5;
  const beam = 'timber*#4a3020', wood = 'w#5a3a24', dark = 'w#3a2416';
  G.floor('planks_worn|~old', X0, Z0, X1, Z1);
  G.ceil('planks*#4a3424', X0, Z0, X1, Z1, H);
  for (let x = -12; x <= 12; x += 3) G.box(beam, x, H - 0.5, 0, 0.4, 0.5, 20);
  for (const z of [-4, 1.5, 6]) G.box(beam, 0, H - 0.9, z, 26, 0.4, 0.4);
  for (const x of [-4.5, 4.5]) { G.box(beam, x, 0, 1.5, 0.5, H, 0.5); for (const s of [-1, 1]) { G.beam(beam, [x, H - 2.2, 1.5], [x + s * 1.4, H - 0.8, 1.5], 0.25); } G.at(x, 0, 1.75, 0, () => lantern(G, S, 0, 3)); }

  A.walls(G, X0, Z0, X1, Z1, (s, w) => {
    const L = v => A.wallX(s, v, X0, Z0, X1, Z1);
    A.wall(G, 'stone_rough|~old*#4e4640', w, H);
    A.wainscot(G, 'w#4a3020', dark, w, 1.3);
    for (let x = -w / 2 + 2; x < w / 2; x += 4.5) { G.box(beam, x, 0, 0.15, 0.4, H, 0.3); if (G.detail >= 1) G.beam(beam, [x, 3.8, 0.12], [x + 1.8, H - 0.6, 0.12], 0.22); }
    for (let i = 0; i < 4; i++) Nt.wallDecal(S, i % 2 ? 'drip' : 'crack', R.range(-w / 2 + 2, w / 2 - 2), R.range(1.5, 4), 2.5);
    if (s === 's') {
      A.door(G, 0, 2.4, 3.4, { wood: 'w#4a2c1a', trim: 's#6a6058', z: 0.08 });
      for (const d of [-6, 6]) { A.panel(G, 'o#3a4a8a', d, 2, 1.6, 2, 0.05, { z: 0.05 }); A.frame(G, dark, d, 2, 1.6, 2, 0.15, 0.2); G.box(dark, d, 2, 0.1, 0.08, 2, 0.08, { b: 0 }); G.box(dark, d, 3, 0.1, 1.6, 0.08, 0.08, { b: 0 }); }
      for (let i = 0; i < 3; i++) S.pic([-3.2, 3.2, 9][i], 1.8, 0.08, 0.7, 1, wanted(i), { px: 160 });
    }
    if (s === 'e') { for (const z of [0, 6]) { G.at(L(z), 0, 0.1, 0, () => { G.rot(0, 3, 0, PI / 2, 0, 0, () => { G.cyl('w#7a5a3a', 0, 0, 0, 0.6, 0.08, { seg: 16 }); G.cyl('c#a02a20', 0, 0.08, 0, 0.4, 0.01, { seg: 16 }); G.cyl('c#e8dcc0', 0, 0.09, 0, 0.22, 0.01, { seg: 12 }); G.cyl('c#a02a20', 0, 0.1, 0, 0.08, 0.01, { seg: 8 }); }); }); } A.sconce(G, S, L(3), 3); }
    if (s === 'w') {
      G.at(L(3), 0, 0, 0, () => A.fireplace(G, S, 3.6, 2.6, 'stone_rough*#7a6e64', { breast: 3.8, mantel: dark }));
      for (const z of [-5, 8]) { A.sconce(G, S, L(z), 3); }
      // crossed axes and shields
      for (const z of [-2, -7.5]) G.at(L(z), 3.2, 0.15, 0, () => { for (const d of [-1, 1]) G.rot(0, 0, 0, 0, 0, d * 0.7, () => { G.box(wood, 0, -0.9, 0, 0.07, 1.8, 0.07, { b: 0 }); G.extrude('m#8a8a90', [[0, 0.5], [0.4, 0.35], [0.45, 0.7], [0.4, 1.0], [0, 0.85]], 0.03); }); G.rot(0, 0, 0.08, PI / 2, 0, 0, () => { G.cyl('m#5a5a60', 0, 0, 0, 0.5, 0.06, { seg: 16 }); G.dome('m#8a7a50', 0, 0.06, 0, 0.15, 0.1); }); });
    }
    if (s === 'n') {
      // back bar
      G.box('w#3a2416', 0, 0, 0.2, 10, 4.2, 0.3, { b: 0 });
      for (const d of [-3.2, 3.2]) G.at(d, 1.1, 0.55, 0, () => A.shelf(G, 3, 2.4, 0.4, dark, 'bottles', d > 0 ? 3 : 8));
      G.box(wood, 0, 0, 0.6, 10, 1.05, 0.7);
      G.at(0, 0, 0.36, 0, () => A.picture(S, G, 0, 1.5, 1.8, 2.3, Pt.portrait({ hair: '#e8c050', long: true, cloth: '#3a6a3a', bg: ['#8a6a40', '#4a3020'] }), { px: 256, frame: dark }));
      for (let i = 0; i < 3; i++) G.rot(-1.6 + i * 1.6, 4.9, 0.6, PI / 2, 0, 0, () => A.barrel(G, 0, -0.6, 0, 1.3));
      G.box(beam, 0, 4.3, 0.6, 10.4, 0.2, 1.2);
      for (const d of [-1, 1]) A.sconce(G, S, d * 5.6, 3);
      G.drape('c#5a1418', L(10), 0.4, 0.3, 6, 5, { back: false, depth: 0.12 });
      S.pic(L(10), 3.6, 0.5, 3.2, 0.8, Pt.sign('Live Hexes Nightly', { bg: '#1a1014', fg: '#e0a040' }), { px: 320 });
    }
  });
  function lantern(G, S, x, y) { G.rod('m#2a2a2e', [x, y + 0.5, 0], [x, y + 0.5, 0.4], 0.02, { seg: 4 }); G.box('E#ff8a30', x, y, 0.4, 0.2, 0.3, 0.2, { b: 0 }); G.cone('m#2a2a2e', x, y + 0.3, 0.4, 0.18, 0.15, { seg: 4 }); G.box('m#2a2a2e', x, y - 0.04, 0.4, 0.26, 0.04, 0.26, { b: 0 }); S.glow(G.w(x, y + 0.15, 0.4), 2.2, '#ff8030', 0.45); }

  // bar counter
  G.box('w#4a2c1a', 0, 0, -6.8, 10, 1.05, 0.9); G.box('w#6a4428', 0, 1.05, -6.8, 10.4, 0.1, 1.2, { b: 0.03 });
  for (let i = 0; i < 8; i++) G.box('w#5a3822', -4.4 + i * 1.26, 0.2, -6.33, 1.0, 0.7, 0.05);
  G.rod('m#b08a40', [-5, 0.25, -6.1], [5, 0.25, -6.1], 0.03);
  for (const x of [-3.8, -2.2, 2.2, 3.8]) { G.at(x, 0, -5.7, 0, () => A.stool(G, wood, 0.75, 0.24)); A.mug(G, x + 0.2, 1.15, -6.7); }
  for (let i = 0; i < 5; i++) A.bottle(G, -4.5 + i * 0.15 + (i > 2 ? 8.5 : 0), 1.15, -7, R.pick(['#2a5a2a', '#6a2a1a', '#3a2a5a']), 1.2);
  await S.glb('skull', 1.4, 1.15, -6.9, -0.3, 1.2); S.glow([1.4, 1.6, -6.9], 0.8, '#ffa040', 0.4);

  // stage
  G.span('planks*#5a3a24', 7, 0, -10, 13, 0.4, -6); G.box(dark, 10, 0.3, -6, 6, 0.12, 0.1);
  await S.glb('piano', 11, 0.4, -9.2, 0); S.glow([10.4, 2.15, -9.3], 0.8, '#ffa040', 0.4);
  G.cyl('m#2a2a2e', 8.6, 0.4, -6.7, 0.015, 1.4, { seg: 5 }); G.cyl('m#2a2a2e', 8.6, 0.4, -6.7, 0.18, 0.03, { seg: 10 }); G.ball('m#a0a0a8', 8.6, 1.85, -6.7, 0.06, 0.08, 0.06);
  for (let i = 0; i < 6; i++) A.candle(G, 7.4 + i, 0.4, -6.2, 0.12, i % 2 ? S : null);

  await S.glb('pooltable', -8, 0, -3, 0);
  G.cyl('m#2a2a2e', -8, 3, -3, 0.02, 3.5, { seg: 4 }); G.box('g#2a5a3a', -8, 2.7, -3, 2.2, 0.35, 0.6, { top: [0.8, 0.5] }); G.box('E#ffc070', -8, 2.68, -3, 2, 0.02, 0.45, { b: 0 });
  // bull base
  G.cyl('c#7a5a3a', 8.5, 0, 1, 2.2, 0.12, { seg: 20 }); G.cyl('m#3a3a3e', 8.5, 0.1, 1, 0.25, 0.7, { seg: 10 });
  // tables
  TABLES.forEach(([x, z], i) => {
    G.at(x, 0, z, i, () => { A.roundTable(G, 0.9, 0.85, wood); for (let k = 0; k < 5; k++) A.mug(G, Math.sin(k * 1.3) * 0.55, 0.85, Math.cos(k * 1.3) * 0.55, k % 2 ? 'm#8a8a90' : 'w#8a5a30'); G.box('E#ff7a20', 0, 0.85, 0, 0.14, 0.2, 0.14, { b: 0 }); G.cone('m#2a2a2e', 0, 1.05, 0, 0.13, 0.12, { seg: 4 }); });
    S.glow([x, 1, z], 1.8, '#ff7020', 0.4); S.blob(x, z, 1.4);
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + i; G.at(x + Math.sin(a) * 1.35, 0, z + Math.cos(a) * 1.35, 0, () => A.stool(G, wood)); }
  });
  // wheel chandeliers
  for (const [x, z] of [[0, -2], [-6, 4], [6, 4]]) { G.ring(dark, x, 4.3, z, 1.1, 0.07, { seg: 18 }); for (let i = 0; i < 6; i++) { const a = i * 1.047; A.candle(G, x + Math.sin(a) * 1.1, 4.36, z + Math.cos(a) * 1.1, 0.2); G.rod(dark, [x, 4.3, z], [x + Math.sin(a) * 1.1, 4.3, z + Math.cos(a) * 1.1], 0.03, { seg: 4 }); if (i % 2) G.rod('m#2a2a2e', [x + Math.sin(a) * 1.1, 4.3, z + Math.cos(a) * 1.1], [x, 5.6, z], 0.015, { seg: 3 }); } G.cyl('m#2a2a2e', x, 5.6, z, 0.02, 1, { seg: 4 }); S.glow([x, 4.6, z], 4, '#ff9040', 0.3); }
  // clutter
  for (const [x, z] of [[-12, -9], [-11, -9.2], [-12.1, -8], [12.2, 9], [11.2, 9.2], [-12, 9], [6, -9.3]]) A.barrel(G, x, 0, z, 1.2);
  A.barrel(G, -11.8, 1.2, -8.8); A.crate(G, 12, 0, 7.5, 1, 0.3); A.crate(G, -9.5, 0, -9.2, 1, 0.1);
  S.bake('c-pot', -11, 0, 6.5, 0, 1.2, { color: '#60c040' }); S.glow([-11, 1.2, 6.5], 2.5, '#60ff40', 0.35);
  for (let i = 0; i < 12; i++) Nt.decal(S, 'stain', R.range(-11, 11), 0, R.range(-5, 9), R.range(1.5, 3));
  // patrons in the corners
  const spots = []; for (let i = 0; i < 60; i++) { const x = R.range(-12, 12), z = R.range(-5, 9.3); if (Math.abs(x) < 5 || (Math.abs(x) < 10.5 && z > -5.5 && z < 8.5)) continue; if (Math.hypot(x + 12, z - 3) < 3) continue; spots.push([x, 0, z, Math.atan2(-x, -z)]); }
  S.crowd(16, 'villains', spots, 'idle', { name: 'crowd' });

  S.light([0, 3.6, -3.6], '#ffb070', 40, 16); S.light([-10.5, 1.5, 3], '#ff7020', 30, 14, { flicker: 'fire' }); S.light([-8, 2.5, -3], '#ffc070', 16, 8);
  S.light([9, 5, -4], '#ff90a0', 60, 14, { type: 'spot', target: [9, 1, -7.2], angle: 0.4, beam: 0.6 });
  S.light([6, 4, 4], '#ff9040', 18, 14); S.light([-6, 4, 4], '#ff9040', 18, 14); S.light([0, 4, 6], '#ff9a50', 14, 14);
});
