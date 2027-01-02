import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import * as Nt from '../view/nature.js';
import { curtains } from '../view/common.js';
const PI = Math.PI;

const outside = (mode) => (x, w, h, r) => {
  const day = mode === 'day';
  Pt.grad(x, w, h, day ? ['#c8d8a0', '#e8dca0', '#8a8a50'] : mode === 'dream' ? ['#2a1a30', '#5a3a40', '#3a2a20'] : ['#0e1830', '#2a3458', '#1a2030']);
  for (let i = 0; i < 14; i++) { const px = r() * w, tw = w * (0.02 + r() * 0.05); x.fillStyle = day ? `rgba(90,80,50,${0.3 + r() * 0.4})` : 'rgba(10,10,20,0.6)'; x.fillRect(px, 0, tw, h * 0.7); }
  for (let i = 0; i < 90; i++) Pt.circ(x, r() * w, r() * h * 0.45, w * (0.03 + r() * 0.06), day ? r.pick(['rgba(80,110,40,0.8)', 'rgba(110,130,50,0.7)', 'rgba(60,90,40,0.8)']) : 'rgba(15,20,30,0.8)');
  x.fillStyle = day ? '#c0a878' : mode === 'dream' ? '#4a3a30' : '#2a3048'; x.fillRect(0, h * 0.68, w, h * 0.32);
  for (let i = 0; i < 60; i++) Pt.ell(x, r() * w, h * (0.68 + r() * 0.05), w * 0.05, h * 0.03, day ? '#5a7a30' : '#1a2028');
};
const scribble = i => (x, w, h, r) => {
  x.fillStyle = '#ece4cc'; x.fillRect(0, 0, w, h); x.lineWidth = 6; x.lineCap = 'round';
  for (let k = 0; k < 4; k++) { x.strokeStyle = ['#a8a030', '#6a8a30', '#c87a30'][(k + i) % 3]; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let j = 0; j < 8; j++) x.lineTo(px = Math.max(10, Math.min(w - 10, px + r.range(-50, 50))), py = Math.max(10, Math.min(h - 10, py + r.range(-50, 50)))); x.stroke(); }
  Pt.circ(x, w / 2, h / 2, w * 0.18, '#8aa040'); for (const s of [-1, 1]) Pt.circ(x, w / 2 + s * w * 0.2, h * 0.4, w * 0.05, '#8aa040');
};

export const build = stage(async S => {
  const G = S.G, R = S.rand, dream = S.is('dream'), night = S.is('night'), mode = dream ? 'dream' : night ? 'night' : 'day', day = mode === 'day';
  const bark = 'bark*#6e5a48', bark2 = 'bark*#5e4a3a', wood = 'w#6a4a30', dark = 'w#44301e', wallM = 'planks_worn*#7a6450';
  const X0 = -8, X1 = 8, Z0 = -6, Z1 = 6, H = 5.5;
  G.floor('planks_worn*#8a7058', X0, Z0, X1, Z1); G.floor('planks_worn*#8a7058', X1, -3.6, 14.5, 3.6);
  G.ceil('bark*#4a3a2e', X0 - 1, Z0 - 1, 15, Z1 + 1, H + 0.6);
  const view = S.painted(512, 512, outside(mode), { glow: day ? 1.1 : 0.6 });

  // gnarled root ribs that round off the room
  const rib = (x, z, ix, iz, top = H) => { G.tube(bark, [[x + ix * 0.5, -0.2, z + iz * 0.5], [x + ix * 0.1, 1.2, z + iz * 0.1], [x + ix * 0.15 + R.range(-0.2, 0.2), 3, z + iz * 0.15 + R.range(-0.2, 0.2)], [x + ix * 1.2, top - 0.6, z + iz * 1.2], [x + ix * 4, top + 0.3, z + iz * 4]], u => 0.55 - u * 0.3 + 0.08 * Math.sin(u * 9 + x), { seg: 9, steps: 14 }); };
  for (const x of [-6.5, -3.4, 3.4]) rib(x, Z0, 0, 1);
  for (const x of [-6, -2.4, 2.4, 6.6]) rib(x, Z1, 0, -1);
  for (const z of [-5, -0.9, 4.6]) rib(X0, z, 1, 0);
  for (const z of [-3.2, 3.2]) rib(X1, z, -1, 0);
  for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) G.ball(bark2, x, 2.5, z, 1.8, 4, 1.8, { lump: 0.15, seed: x + z });
  // earthen bulges soften the walls
  for (const [x, y, z, a, b, c] of [[-7.9, 1, -5.2, 0.8, 2, 1.2], [-7.9, 4, -3, 0.7, 1, 2.5], [-7.9, 0.5, 3.8, 0.6, 1.2, 1], [-5, 0.3, -5.9, 1.4, 1.2, 0.6], [-1.5 + 9.4, 0.5, -4.2, 0.6, 1.5, 1.2], [7.9, 1, 4.6, 0.7, 2.2, 1.3], [-6, 0.4, 5.9, 1.2, 1.2, 0.5], [7, 3.8, 5.9, 1.5, 1, 0.6], [-5, 4.2, -5.9, 1.6, 0.8, 0.6]]) G.ball('dirt*#6a5440', x, y, z, a, b, c, { lump: 0.2, seed: x * 3 + z, seg: 12 });
  for (let i = 0; i < 18; i++) { const x = R.range(-7, 7), z = (i % 2 ? 1 : -1) * R.range(4.2, 5.2); Nt.moss(S, G, x, H - 0.6, z, 1, R.range(0.6, 1.3), '#6a7a40', R()); }
  // vaulted shoulders
  for (const [x, z, ry, L] of [[0, Z0, 0, 16], [0, Z1, PI, 16], [X0, 0, PI / 2, 12], [X1, 0, -PI / 2, 12]]) G.at(x, 0, z, ry, () => G.surf(bark2, 24, 6, (u, v) => { const a = v * PI / 2; return [(u - 0.5) * L, H - 1.6 + Math.sin(a) * 2.2, 2.2 - Math.cos(a) * 2.2 + Math.sin(u * 40) * 0.1]; }, { su: L, sv: 4 }));
  for (let i = 0; i < 6; i++) { const x = -6 + i * 2.4; G.tube(bark, [[x, H + 0.4, -4], [x + 0.5, H - 0.1, 0], [x, H + 0.4, 4]], 0.25, { seg: 7 }); }
  for (let i = 0; i < 16; i++) { const x = R.range(-6, 6), z = R.range(-4, 4); if (Math.hypot(x, z) < 2) continue; G.tube(bark2, [[x, H + 0.5, z], [x + 0.1, H - 0.2, z], [x + R.range(-0.2, 0.2), H - R.range(0.5, 1.1), z + 0.1]], u => 0.06 * (1 - u) + 0.01, { seg: 4, steps: 4 }); }

  const win = (x, y, w = 1.6, h = 1.8) => { A.window_(G, x, y, w, h, { glass: view, trim: 'w#4a3424', bar: dark, t: 0.2 }); };
  A.walls(G, X0, Z0, X1, Z1, (s, w) => {
    const L = v => A.wallX(s, v, X0, Z0, X1, Z1);
    if (s === 'n') {
      A.wall(G, wallM, w, H);
      // hearth of piled river stones
      G.at(0, 0, 0, 0, () => {
        A.wall(G, 'stone_rough*#7a7066', 4.2, 3, [{ x: 0, w: 2.4, h: 2.1, kind: 'round', rise: 0.9 }], 1.0, 0, 1.0);
        G.box('f#140e0c', 0, 0, 0.1, 2.6, 2.2, 0.2, { b: 0 });
        for (let i = 0; i < 46; i++) { const a = (i / 45) * PI, rr = 1.35 + (i % 2) * 0.4; const px = Math.cos(a) * rr * 1.05, py = 1.1 + Math.sin(a) * rr * 0.85; G.ball(i % 3 ? 'r#7a7066' : 'r#6a625a', px, py, 1.0, 0.3, 0.22, 0.2, { seg: 8, lump: 0.2, seed: i }); }
        for (const d of [-1, 1]) for (let k = 0; k < 6; k++) G.ball('r#746a60', d * (1.5 + (k % 2) * 0.4), 0.2 + (k >> 1) * 0.4, 1.0, 0.3, 0.22, 0.2, { seg: 8, lump: 0.2, seed: k + d });
        G.box('stone_rough*#6e665c', 0, 3, 0.4, 3, 3, 0.8, { top: [0.7, 0.8] });
        G.rod('b#5a4434', [-2.4, 3.05, 1.05], [2.4, 3.05, 1.05], 0.18, { seg: 8 });
        G.box('stone_rough*#6e665c', 0, 0, 1.2, 4.4, 0.1, 0.8);
        for (let i = 0; i < 3; i++) G.rod('w#2a1a10', [-0.6, 0.15 + i * 0.08, 0.5 + (i % 2) * 0.2], [0.6, 0.15 + i * 0.08, 0.7 - (i % 2) * 0.2], 0.1);
        G.box(dream ? 'o#802a10' : 'e#ff5010', 0, 0.02, 0.6, 1.4, 0.08, 0.5, { b: 0 });
        if (!S.fx || S.mats.placeholder) for (let i = 0; i < 6; i++) G.cone('E#ff8a20', (i - 2.5) * 0.2, 0.2, 0.6, 0.13, 0.4 + (i % 3) * 0.2, { seg: 6 });
        S.glow(G.w(0, 0.8, 1.2), 5, '#ff7020', dream ? 0.2 : 0.4);
        for (const d of [-1.8, -1.5, 1.7]) A.candle(G, d, 3.2, 1.05, 0.25 + (d > 0 ? 0.1 : 0), S);
        S.bake('c-gourd', 1.1, 3.2, Z0 + 1.05, 0, 1.4);
        G.at(-5, 0, 0.05, 0, () => A.picture(S, G, 0, 2.0, 1.3, 1.6, Pt.portrait({ ogre: true, skin: '#8aa040', hair: '#b04a20', long: true, cloth: '#c8a050', bg: ['#6a7a4a', '#3a4a2a'] }), { frame: dark }));
      });
    }
    if (s === 's') {
      A.wall(G, wallM, w, H, [{ x: 0, w: 2.6, h: 3.4, kind: 'round', rise: 1.0 }, { x: L(-4.2), y: 1.6, w: 1.6, h: 1.8 }], 0.5);
      A.frame(G, 'b#5a4434', 0, 0, 2.6, 3.4, 0.3, 0.5, { rise: 1.0, z: 0.1 });
      win(L(-4.2), 1.6);
    }
    if (s === 'w') {
      A.wall(G, wallM, w, H, [{ x: L(1.4), y: 1.6, w: 2, h: 2 }], 0.5);
      win(L(1.4), 1.6, 2, 2);
      for (const d of [-1, 1]) G.drape('c#8a7a50', L(1.4) + d * 1.25, 1.2, 0.25, 0.6, 2.7, { gather: 0.5, side: d });
      G.rod(dark, [L(1.4) - 1.7, 3.95, 0.25], [L(1.4) + 1.7, 3.95, 0.25], 0.04);
    }
    if (s === 'e') {
      A.wall(G, wallM, w, H, [{ x: 0, w: 4.4, h: 3.6, kind: 'round', rise: 1.2 }], 0.4);
      A.frame(G, 'b#5a4434', 0, 0, 4.4, 3.6, 0.3, 0.6, { rise: 1.2, z: 0 });
      G.rod(dark, [-2.2, 3.3, 0.1], [2.2, 3.3, 0.1], 0.05);
    }
    for (let i = 0; i < 3; i++) Nt.wallDecal(S, i % 2 ? 'moss' : 'drip', R.range(-w / 2 + 2, w / 2 - 2), i % 2 ? 0.1 : 2, 1.8);
  });
  // beyond the door
  G.floor('dirt*#b8a078', -8, 6.4, 8, 16, -0.01); for (let i = 0; i < 6; i++) G.box(wood, 0, -0.05, 6.6 + i * 0.4, 3.4, 0.1, 0.36);
  G.at(0, -3, 16, PI, () => G.card(view, 0, 0, 0, 24, 14));
  for (const d of [-1, 1]) G.at(d * 7, 0, 11, -d * PI / 2, () => G.card(view, 0, -2, 0, 12, 12));
  G.ceil('l#4a6a2e', -8, 6.4, 8, 16, 9);
  for (const d of [-1, 1]) { Nt.bush(S, G, d * 3.6, 0, 12, 1.4, '#4e6e2e'); Nt.reeds(S, G, d * 2.6, 0, 10.5, 8, 1.6, 7 + d); }

  // front door
  const door = S.make(g => {
    const pts = A.archPts(2.6, 3.4, { rise: 1.0 }).map(([x, y]) => [x + 1.3, y]); g.extrude('w#5e402a', pts, 0.14, 0, 0, 0, { b: 0.02 });
    for (const f of [-1, 1]) { for (let i = 1; i < 7; i++) g.box('f#2a1a10', i * 0.37, 0.05, f * 0.075, 0.025, 2.6 + (i > 1 && i < 6 ? 0.4 : 0), 0.01, { b: 0 }); for (const y of [0.6, 2.1]) g.box('m#2a2a2e', 1.2, y, f * 0.09, 2.3, 0.14, 0.04, { b: 0 }); g.tube('w#3a2414', [[2.2, 1.1, f * 0.08], [2.25, 1.3, f * 0.25], [2.2, 1.7, f * 0.25], [2.2, 1.9, f * 0.08]], 0.05); }
  });
  const dg = new S.THREE.Group(); dg.add(door); dg.userData.set = v => { door.rotation.y = v * 1.7; }; S.prop('door', dg);
  curtains(S, 'curtain', 4.4, 3.3, 'c#b8a888', { depth: 0.1 });

  // hearth chairs and rug
  await S.glb('ogrechair', -2.9, 0, -3.6, 0.6, 1.15); await S.glb('ogrechair', 2.9, 0, -3.6, -0.6, 1.15);
  S.blob(-2.9, -3.6, 1.1); S.blob(2.9, -3.6, 1.1);
  const rug = S.painted(256, 256, (x, w, h, r) => { for (let i = 24; i > 0; i--) Pt.circ(x, w / 2, h / 2, i * w / 49, ['#6e5a40', '#7e6a4a', '#665a40', '#74604a'][i % 4]); Pt.grime(x, w, h, r, 20, 0.15); });
  G.rot(0, 0.015, -1.2, -PI / 2, 0, 0, () => A.archCard(G, rug, 0, -2.2, 0, 4.4, 4.4, { kind: 'circle' }));
  // side table with lamp
  G.cyl('b#6a5040', -4.4, 0, -4.4, 0.4, 0.7, { seg: 10 }); lamp(G, -4.4, 0.7, -4.4);
  function lamp(G, x, y, z) { G.lathe('g#8a6a40', x, y, z, [[0.12, 0], [0.16, 0.15], [0.05, 0.35], [0.03, 0.45]], { seg: 10 }); G.lathe(dream || night ? 'e#e8b060' : 'o#e8c080', x, y + 0.4, z, [[0.26, 0], [0.18, 0.4], [0.17, 0.4]], { seg: 12 }); for (let i = 0; i < 6; i++) G.ball('f#6a4a20', x + Math.sin(i) * 0.22, y + 0.55 + (i % 2) * 0.1, z + Math.cos(i) * 0.22, 0.04, 0.05, 0.04, { seg: 5 }); S.glow([x, y + 0.6, z], 2, '#ffb060', day ? 0.15 : 0.4); }

  // kitchen
  G.at(-5.2, 0, 1.2, PI / 2, () => {
    G.box('w#6a4a30', 0, 0.82, 0, 3.1, 0.12, 1.5, { b: 0.04 });
    for (const i of [-1, 1]) for (const j of [-1, 1]) G.tube('b#5a4434', [[i * 1.35, 0, j * 0.6], [i * 1.25, 0.4, j * 0.55], [i * 1.3, 0.85, j * 0.55]], 0.1, { seg: 7, steps: 4 });
    const cloth = S.painted(256, 128, Pt.checker('#5a6a30', '#a8a060', 10));
    G.floor(cloth, -1.6, -0.8, 1.6, 0.8, 0.95, [0, 0, 1, 1]);
    for (const d of [0, PI]) G.at(0, 0, 0, d, () => G.card(cloth, 0, 0.6, 0.8, 3.2, 0.35, [0, 0, 1, 0.2]));
    for (const d of [-1, 1]) G.at(0, 0, 0, d * PI / 2, () => G.card(cloth, 0, 0.6, 1.6, 1.6, 0.35, [0, 0, 0.5, 0.2]));
  });
  S.bake('c-bowl', -5.3, 0.95, 0.3, 0, 1.1); for (let i = 0; i < 6; i++) S.bake('c-onion', -5.3 + Math.sin(i) * 0.18, 1.15, 0.3 + Math.cos(i) * 0.18, i, 0.8);
  A.candle(G, -5.4, 0.95, 1.3, 0.3, S); G.cyl('w#5a3a24', -5.4, 0.95, 1.3, 0.1, 0.05, { seg: 8 });
  for (const z of [0.4, 2]) G.cyl('b#6a5040', -6.6, 0, z, 0.35, 0.55, { seg: 10 });
  S.blob(-5.2, 1.2, 1.3, 2);
  // counter
  G.at(-7.5, 0, -3, PI / 2, () => {
    G.box(wood, 0, 0, 0, 3.4, 0.95, 0.9); G.box('w#7a5a3a', 0, 0.95, 0.03, 3.6, 0.1, 1.0);
    for (let i = 0; i < 3; i++) { G.box(dark, -1.1 + i * 1.1, 0.15, 0.46, 0.9, 0.65, 0.04); G.ball('m#8a7a50', -0.8 + i * 1.1, 0.5, 0.5, 0.04); }
    for (const y of [1.8, 2.6]) { G.box(wood, 0, y, -0.25, 3.2, 0.08, 0.45); for (let i = 0; i < 9; i++) { const x = -1.4 + i * 0.35, s = R.range(0.09, 0.14); if (i % 3 === 0) G.lathe('k#c8b060', x, y + 0.08, -0.25, [[0.05, 0], [0.12, 0.1], [0.08, 0.22], [0.06, 0.3], [0.03, 0.4]], { seg: 8 }); else G.lathe('g' + R.pick(['#a85a38', '#c8b898', '#6a7a4a', '#7a8a90']), x, y + 0.08, -0.25, [[s * 0.6, 0], [s, s], [s * 0.6, s * 2], [s * 0.7, s * 2.3], [0, s * 2.3]], { seg: 8 }); } }
  });
  S.bake('c-pot', -7.5, 1.05, -4, 0, 0.6); for (let i = 0; i < 4; i++) S.bake('c-gourd', -7.6, 1.05, -2.6 + i * 0.3, i, 1.1);
  // hanging onions and herbs
  G.rod(dark, [-5.2, 3.9, -0.4], [-5.2, 3.9, 2.8], 0.06); for (const z of [-0.2, 2.6]) G.cyl('c#a08860', -5.2, 3.9, z, 0.015, 2, { seg: 3 });
  for (let i = 0; i < 7; i++) { const z = 0 + i * 0.4; G.cyl('c#a08860', -5.2, 3.3, z, 0.01, 0.6, { seg: 3 }); if (i % 2) for (let k = 0; k < 3; k++) G.onion('k#d8c090', -5.2 + (k % 2) * 0.08, 3.0 + k * 0.14, z, 0.09, 0.16, { seg: 7 }); else G.rot(-5.2, 3.4, z, PI, 0, 0, () => G.cone('l#6a7a3a', 0, 0, 0, 0.12, 0.45, { seg: 6 })); }

  // shelf
  G.at(5.5, 0, -5.6, 0, () => A.shelf(G, 2.4, 2.6, 0.6, wood, 'jars', 5));
  // tub
  G.lathe('m#3a3836', 5.6, 0, 3.6, [[0, 0.05], [0.5, 0.08], [0.78, 0.45], [0.72, 0.85], [0.78, 0.92], [0.68, 0.92], [0.68, 0.6]], { seg: 20 });
  G.disc(dream ? 'g#6a8a40' : 'g#6a90a0', 5.6, 0.75, 3.6, 0.7);
  if (!dream) for (let i = 0; i < 14; i++) G.ball('g#f0f4f8', 5.6 + Math.sin(i * 2.4) * 0.5 * (i % 3) / 2, 0.77, 3.6 + Math.cos(i * 2.4) * 0.5 * (i % 3) / 2, 0.1 + (i % 3) * 0.04, undefined, undefined, { seg: 7 });
  // chandelier of branches
  G.ring('b#5a4434', 0, 4.2, 0.5, 1.1, 0.08, { seg: 16 });
  for (let i = 0; i < 6; i++) { const a = i * 1.047; A.candle(G, Math.sin(a) * 1.1, 4.26, 0.5 + Math.cos(a) * 1.1, 0.22); if (i % 2) G.rod('c#a08860', [Math.sin(a) * 1.1, 4.2, 0.5 + Math.cos(a) * 1.1], [0, 5.6, 0.5], 0.015, { seg: 3 }); }
  S.glow([0, 4.5, 0.5], 4, '#ffb060', day ? 0.12 : 0.3);
  // clutter by the door
  G.at(7.6, 0, -3.9, -PI / 2, () => { G.box(wood, 0, 0, 0, 1.2, 0.9, 0.6); G.box('w#7a5a3a', 0, 0.9, 0, 1.3, 0.07, 0.7); });
  S.bake('c-chest', -6.8, 0, 3.9, 1.2, 1.1);
  for (let i = 0; i < 6; i++) G.rod('b#6a5040', [2.3 + (i % 3) * 0.25, 0.12 + (i > 2 ? 0.22 : 0), -5.6], [2.3 + (i % 3) * 0.25, 0.12 + (i > 2 ? 0.22 : 0), -4.9], 0.12, { seg: 6 });
  G.at(-7.95, 0, 3.6, PI / 2, () => A.picture(S, G, 0, 1.8, 1.1, 1.3, Pt.portrait({ ogre: true, skin: '#8aa040', bald: true, cloth: '#6a4a30', bg: ['#7a6a4a', '#3a3020'] }), { frame: dark }));
  G.at(7.95, 0, 4.4, -PI / 2, () => { for (let i = 0; i < 3; i++) { G.cyl('c#a08860', -0.5 + i * 0.5, 2.2, 0.3, 0.01, 0.6, { seg: 3 }); G.lathe('m#4a4440', -0.5 + i * 0.5, 1.9, 0.3, [[0, 0], [0.18, 0], [0.2, 0.2], [0, 0.2]], { seg: 10 }); } G.box(dark, 0, 2.8, 0.3, 1.6, 0.08, 0.1); });
  G.at(-2.6, 0, 5.5, PI, () => { A.table(G, 1.0, 0.6, 0.8, wood); });
  G.ball('k#d8782a', -2.6, 0.98, 5.5, 0.24, 0.18, 0.24, { seg: 10 }); G.cyl('w#4a5a20', -2.6, 1.14, 5.5, 0.03, 0.1, { seg: 5 });
  A.barrel(G, -7.2, 0, 5.1, 1.1); A.vase(G, 2.5, 0, 5.5, 1.4, 'g#a85a38');
  for (let i = 0; i < 6; i++) Nt.decal(S, 'stain', R.range(-4, 6), 0, R.range(-2, 5), R.range(1.2, 2.2));

  // bedroom
  A.walls(G, 8.4, -3.6, 14.5, 3.6, (s, w) => { if (s === 'w') return; A.wall(G, wallM, w, 5); if (s === 's') { A.panel(G, 'f#000000', 0, 1.8, 1.4, 1.6, 0.02); A.archCard(G, view, 0, 1.8, 0.03, 1.4, 1.6); A.frame(G, dark, 0, 1.8, 1.4, 1.6, 0.18, 0.25); G.box(dark, 0, 1.8, 0.06, 0.07, 1.6, 0.06, { b: 0 }); G.box(dark, 0, 2.6, 0.06, 1.4, 0.07, 0.06, { b: 0 }); } });
  G.ceil('bark*#4a3a2e', 8.3, -3.6, 14.5, 3.6, 4.6);
  for (const x of [9.5, 11.5, 13.5]) G.tube(bark, [[x, 0, -3.5], [x, 3.4, -3.4], [x + 0.2, 4.4, 0], [x, 3.4, 3.4], [x, 0, 3.5]], 0.22, { seg: 7 });
  await S.glb('ogrebed', 12.7, 0, 0, -PI / 2, 1.05);
  for (const z of [-2.5, 2.5]) { if (z > 0) continue; G.cyl('b#6a5040', 13.8, 0, z, 0.4, 0.8, { seg: 10 }); lamp(G, 13.8, 0.8, z); }
  G.at(14.45, 0, 0, -PI / 2, () => A.picture(S, G, 0, 2.5, 1.6, 1.1, Pt.landscape({ castle: true }), { frame: dark }));

  if (!dream) {
    // nursery things
    G.at(10, 0, -2.9, 0, () => { const w = 'w#8a6a44'; G.box(w, 0, 0.35, 0, 2.6, 0.1, 1.0); G.box('c#e0d8b8', 0, 0.45, 0, 2.5, 0.12, 0.9); for (const i of [-1, 1]) for (const j of [-1, 1]) G.cyl('b#6a5040', i * 1.3, 0, j * 0.5, 0.07, 1.2, { seg: 7 }); for (const j of [-1, 1]) { G.rod(w, [-1.3, 1.1, j * 0.5], [1.3, 1.1, j * 0.5], 0.04); for (let k = 1; k < 13; k++) G.cyl(w, -1.3 + k * 0.2, 0.45, j * 0.5, 0.02, 0.65, { seg: 4 }); } for (const i of [-1, 1]) { G.rod(w, [i * 1.3, 1.1, -0.5], [i * 1.3, 1.1, 0.5], 0.04); for (let k = 1; k < 5; k++) G.cyl(w, i * 1.3, 0.45, -0.5 + k * 0.2, 0.02, 0.65, { seg: 4 }); } });
    // mobile
    G.cyl('c#a08860', 10, 2.6, -2.9, 0.01, 2, { seg: 3 }); G.ring(wood, 10, 2.6, -2.9, 0.5, 0.02, { seg: 12 });
    for (let i = 0; i < 5; i++) { const x = 10 + Math.sin(i * 1.26) * 0.5, z = -2.9 + Math.cos(i * 1.26) * 0.5; G.cyl('c#a08860', x, 2.2, z, 0.005, 0.4, { seg: 3 }); if (i % 2) G.extrude('k#f0c040', A.starPts(0.1), 0.03, x, 2.15, z); else G.onion('k#d8c090', x, 2.05, z, 0.08, 0.16, { seg: 7 }); }
    // changing table
    G.at(4.6, 0, 5.4, PI, () => { A.table(G, 2, 0.9, 0.9, wood); G.box('c#e8e0c8', 0, 0.9, 0, 1.8, 0.08, 0.8, { b: 0.03 }); G.box(wood, 0, 0.25, 0, 1.8, 0.05, 0.8); for (let i = 0; i < 8; i++) G.box('c#f4f0e4', -0.6 + (i % 4) * 0.4, 0.3 + (i >> 2) * 0.1, 0, 0.34, 0.09, 0.4); });
    for (let i = 0; i < 4; i++) G.at(3.6 + i * 0.7, 1.7 + (i % 2) * 0.3, 5.95, PI, () => G.rot(0, 0, 0, 0, 0, (i - 1.5) * 0.08, () => S.pic(0, 0, 0.02, 0.55, 0.45, scribble(i), { px: 128, seed: i + 3 })));
    A.bunting(G, [-7.8, 4.9, -3.5], [7.8, 4.9, -3.5], 0.6, ['#a8c070', '#e8c870', '#c8a0c0']);
    // toys
    for (let i = 0; i < 8; i++) G.box('w' + ['#c85a4a', '#5a8ac8', '#e8c050', '#7ab050'][i % 4], 2 + R.range(-0.6, 0.6), i > 5 ? 0.18 : 0, 2.2 + R.range(-0.5, 0.5), 0.18, 0.18, 0.18, { ry: i });
    G.lathe('c#b08a50', 6.9, 0, 5, [[0.3, 0], [0.4, 0.6], [0.36, 0.6], [0.3, 0.1]], { seg: 12 }); for (let i = 0; i < 5; i++) G.ball('c#f4f0e4', 6.9 + Math.sin(i * 1.3) * 0.18, 0.6, 5 + Math.cos(i * 1.3) * 0.18, 0.16, 0.1, 0.14, { seg: 7 });
  } else {
    for (let i = 0; i < 10; i++) Nt.decal(S, 'crack', R.range(-5, 6), 0, R.range(-3, 5), 2);
  }

  if (dream) {
    S.light([0, 1.2, -4.2], '#ff6a20', 14, 10, { flicker: 'fire' }); S.light([0, 4, 1], '#c0b0c8', 24, 16); S.light([-6.5, 2.8, 1.4], '#a0b0ff', 22, 12); S.light([12.8, 2, -2], '#ffb060', 16, 9, { flicker: 'candle' }); S.light([0, 3, 5], '#e0b060', 14, 10);
  } else {
    S.light([0, 1.3, -4.2], '#ff7a28', night ? 40 : 28, 14, { flicker: 'fire' });
    S.light([12.8, 2, -2], '#ffb060', night ? 18 : 12, 9, { flicker: 'candle' });
    S.light([0, 4, 0.5], '#ffc080', night ? 22 : 18, 16);
    if (day) { S.light([-6.5, 3, 1.4], '#ffe0a0', 30, 14); S.light([0, 2.5, 5], '#ffe0a0', 22, 12); S.shaft([-8, 3, 1.4], [-3, 0, 0.5], 1.6, 2.6, '#ffd890', 0.25); S.shaft([-4.2, 2.8, 6], [-3, 0, 2], 1.2, 2, '#ffd890', 0.2); }
    else S.light([-4.4, 1.8, -4], '#ffb060', 12, 8, { flicker: 'candle' });
  }
});
