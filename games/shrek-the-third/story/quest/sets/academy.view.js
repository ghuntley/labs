import { Scene, THREE, loadModels, model } from '../kit/scene.js';
import { P } from '../kit/props.js';
import * as A from '../kit/arch.js';
import { terrain, range, island } from '../kit/land.js';
import { tree, forest, cover, flowers, farTrees, hedge, PAL } from '../kit/flora.js';
import { sign, notice, banner, crest, fonts, text, planksBg, frame, stain } from '../kit/paint.js';
import { fbm2, smooth } from '../../../core/math.js';
import { LAYOUT, FIELD, TILT, TREES, GATE } from './academy.js';

const PI = Math.PI, STONE = '#b8a88e', ROOF = '#4e5a58';
const RED = '#9a2a24', GOLD = '#e0b040', BLUE = '#2a4a8a';

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 26, kit: { grime: 0.45, moss: 0.15 } }), g = S.geo, r = S.r;
  await Promise.all([loadModels(ctx.R, 'academy'), fonts()]);
  const hallO = { wcol: STONE, rcol: ROOF, roof: 'slate', kind: 'pointed', floors: 3, fh: 4.2 };

  // ------------------------------------------------------------ ground
  const paved = (x, z) => {
    if (x > 41) return 0; if (z > 26) return Math.abs(x) < 5 || z < 34 ? 1 : 0;
    const n = fbm2(x * 0.2, z * 0.2, 2, 1) * 2;
    return Math.max(1 - smooth((Math.abs(x) - 4 + n) / 1.5), 1 - smooth((Math.abs(z) - 3.5 + n) / 1.5), 1 - smooth((Math.hypot(x, z - 2) - 9 + n) / 2), smooth((Math.max(Math.abs(x) - 25, -z - 23, z - 23)) / 2));
  };
  const dirt = (x, z) => { const n = fbm2(x * 0.2, z * 0.2, 2, 5) * 2; if (x > 41) return Math.max(1 - smooth((Math.abs(x - FIELD[0]) - 6 + n) / 2) * (1 - smooth((Math.abs(z) - 40) / 4)), (1 - smooth((Math.abs(z) - 3 + n) / 2)) * (x < FIELD[0] ? 1 : 0)); return x < -14 && z > -5 && z < 19 ? 0.8 : 0; };
  const layers = [{ id: 'grass', tint: '#6e8a3a' }, { id: 'cobble', tint: '#b0a088', scale: 0.8 }, { id: 'dirt', tint: '#a88c68' }];
  const splat = (x, z) => { const p = paved(x, z), d = dirt(x, z) * (1 - p); return [Math.max(0, 1 - p - d), p, d]; };
  terrain(S, { bounds: [-60, -70, 140, 34.5], res: 120, height: () => 0, layers, splat });
  terrain(S, { bounds: [-200, 45.5, 200, 200], res: 80, height: (x, z) => Math.max(0, Math.abs(x) - 20) * 0.05 * smooth((z - 46) / 20) + fbm2(x * 0.02, z * 0.02, 2, 3) * 4 * smooth((Math.abs(x) - 12) / 30), layers, splat: (x, z) => { const p = 1 - smooth((Math.abs(x) - 4) / 1.5); return [1 - p, p, 0]; } });
  terrain(S, { bounds: [-400, -400, 400, 34.5], res: 50, height: (x, z) => (x > -58 && x < 138 && z > -68 ? -3 : Math.max(0, fbm2(x * 0.01, z * 0.01, 3, 8) * 30 + 8) * smooth((Math.max(-60 - x, x - 140, -70 - z)) / 60) - 0.2), layers: [{ id: 'grass', tint: '#5e7a36', scale: 5 }] });
  // moat
  g.use('rubble', '#8a8070'); g.span(-200, -6, 33.5, 60, 0, 34.5); g.span(-200, -6, 45.5, 60, 0, 46.5); g.span(59, -6, 34, 61, 0.05, 46); g.span(60, -0.5, 34, 200, 0, 46, { bev: 0 });
  g.use('mud').span(-200, -6, 34, 60, -5, 46, { bev: 0 });
  S.R.addWater({ kind: 'pond', pos: [-70, -2.2, 40], size: [260, 12], color: '#3a5a50' });

  // ------------------------------------------------------------ gatehouse
  const name = S.art('name', 1024, 200, (c, w, h, rr) => { planksBg(c, w, h, rr, '#5a3420', 3); frame(c, w, h, 12, '#c89a40', 8); frame(c, w, h, 26, '#c89a40', 3); text(c, 'Worcestershire', w / 2, h / 2 + 4, w * 0.86, 130, { fill: '#e8bc58', shadow: 'rgba(0,0,0,.8)', stroke: '#3a2008', sw: 0.06 }); });
  const crestW = S.art('crestW', 256, 300, crest(RED, GOLD, 'W', { quarter: BLUE }));
  const crestS = S.art('crestS', 256, 300, crest(BLUE, GOLD, 'swords'));
  const ban1 = S.art('ban1', 200, 500, banner(RED, GOLD, 'W', { text: 'PRIDE' })), ban2 = S.art('ban2', 200, 500, banner(BLUE, GOLD, 'swords', { text: 'VALOUR' }));
  g.at(0, 0, GATE, () => {
    g.use('stone', STONE).extrude(A.archWall(16, 17, 6.4, 9, 'pointed'), 7, 0, 0, 0, { bev: 0.05 });
    g.use('trim'); A.mould(g, A.PROF.cornice, 16, 7, 16.6); A.mould(g, A.PROF.band, 16, 7, 13.5);
    g.use('stone', STONE).box(16, 0.3, 7, 0, 17, 0); for (const z of [-3.3, 3.3]) A.crenels(g, -8, z, 8, z, 17.2);
    for (const s of [1, -1]) g.at(0, 0, s * 3.5, s > 0 ? 0 : PI, () => {
      g.use('trim').extrude(A.archBand(6.4, 9, 0.5, 'pointed'), 0.5, 0, 0, 0.2); g.extrude(A.archBand(7.4, 9.5, 0.3, 'pointed'), 0.7, 0, 0, 0.3);
      // portcullis
      g.use('iron'); for (let i = -4; i <= 4; i++) g.box(0.1, 3.4 - Math.abs(i) * 0.45, 0.1, i * 0.55, 5.6, -1, { bev: 0 }); for (let y = 5.9; y < 8; y += 0.6) g.box(5.6 - (y - 5.9) * 1.8, 0.1, 0.1, 0, y, -1, { bev: 0 });
      if (s > 0) { g.use('carved', '#5a3420').box(11, 2.4, 0.3, 0, 13.6, 0.15); S.atlas.on(g, name, 0, 14.8, 0.32, 10.6, 2.07); S.atlas.on(g, crestW, 0, 11.8, 0.1, 1.8, 2.1); for (const x of [-5.5, 5.5]) A.win(g, x, 10.6, 1, 2); A.ivy(g, -6, 0, 4, 9); }
      else { S.atlas.on(g, crestW, 0, 12, 0.1, 2.4, 2.8); for (const x of [-5.5, 5.5]) S.atlas.hang(g, x < 0 ? ban1 : ban2, x, 15, 0.2, 1.8, 4.5); }
    });
    for (const s of [-1, 1]) A.tower(g, s * 9.5, 1.5, 3.6, 21, { col: STONE, rcol: ROOF, spire: 11, rows: 2 });
  });
  // curtain walls
  for (const s of [-1, 1]) {
    g.use('stone', STONE).box(30, 10, 5, s * 27, 0, 30.5, { skip: 'b', lo: 0.75 }); A.crenels(g, s * 12, 32.8, s * 42, 32.8, 10); A.crenels(g, s * 12, 28.2, s * 42, 28.2, 10);
    g.use('trim').sweep(A.PROF.band, s > 0 ? [[12, 33], [42, 33]] : [[-42, 33], [-12, 33]], 9.4);
    A.tower(g, s * 42, 31, 4.5, 16, { col: STONE, rcol: ROOF, spire: 10 });
    g.at(s * 26, 0, 33, () => { A.ivy(g, -6, 0, 6, 7); A.ivy(g, 7, 0, 5, 5); S.atlas.hang(g, s > 0 ? ban2 : ban1, 0, 9, 0.2, 2, 5); });
  }
  g.use('stone', STONE).span(-200, -1, 29, -44, 9, 33); A.crenels(g, -120, 32.8, -44, 32.8, 9);

  // drawbridge, hinged at the gate side
  const bridge = S.make(b => {
    b.use('plank', '#7a5a3a').box(6.6, 0.35, 12.4, 0, -0.35, 6.1);
    b.use('wood', '#4a3020'); for (const x of [-3.2, 0, 3.2]) b.box(0.3, 0.3, 12.4, x, -0.6, 6.1);
    b.use('iron'); for (let z = 1; z < 12; z += 2.5) b.box(6.7, 0.04, 0.15, 0, 0, z, { bev: 0 });
    for (const x of [-3.3, 3.3]) { b.use('wood', '#4a3020'); for (let z = 0.5; z < 12.4; z += 2.8) b.box(0.18, 1.1, 0.18, x, 0, z); b.box(0.14, 0.14, 12, x, 1.05, 6.1); }
  });
  const bp = new THREE.Group(); bp.add(bridge); S.prop('drawbridge', bp);
  bp.userData.set = s => { bridge.rotation.x = -s * 1.3; };

  // ------------------------------------------------------------ courtyard ranges
  g.at(-37, 0, 0, PI / 2, () => A.hall(g, 54, 14, { ...hallO, arcade: true, kind: 'round', chimneys: 4, dormers: 2, pots: 2.4 }));
  g.at(0, 0, -36, 0, () => A.hall(g, 60, 16, { ...hallO, floors: 3, fh: 5, door: true, buttress: true, chimneys: 4, ww: 2, wh: 3.4, rh: 10, pots: 2.6, dcol: '#5a2a20' }));
  // great hall frontispiece
  g.at(0, 0, -28, () => {
    g.use('stone', STONE).box(12, 20, 3, 0, 0, -1.2, { skip: 'b' });
    g.at(0, 0, 0.3, () => { A.doorway(g, 0, 4, 6.5, { grand: true, t: 0.45, col: '#5a2a20' }); A.rose(g, 0, 12.5, 3, { glow: 0.15 }); for (const x of [-3.3, 3.3]) S.atlas.hang(g, ban1, x, 10, 0.25, 1.6, 4.5, { ph: x }); g.use('trim').poly([[-6.3, 20], [6.3, 20], [0, 27]], 0, 0, 0.05); g.use('stone', STONE).extrude([[-6, 20], [6, 20], [0, 26.5]], 3, 0, 0, -1.5); S.atlas.on(g, crestW, 0, 22, 0.1, 2, 2.3); });
    for (const s of [-1, 1]) A.tower(g, s * 6.8, -0.5, 1.6, 23, { col: STONE, rcol: ROOF, spire: 9, windows: 1, rows: 2, seg: 12 });
    g.at(0, 0, 1.5, () => A.stairs(g, 8, 0.3, 1.2, { n: 2 }));
  });
  for (const s of [-1, 1]) {
    const len = s < 0 ? 24 : 23, zc = s < 0 ? -16 : 15.5;
    g.at(35, 0, zc, -PI / 2, () => A.hall(g, len, 10, { ...hallO, floors: 2, fh: 4.5, chimneys: 2, back: true, dormers: 2, pots: 2 }));
  }
  // passage to the field
  g.at(35, 0, 0, PI / 2, () => {
    g.use('stone', STONE).extrude(A.archWall(8.4, 12, 6.5, 7.5, 'pointed'), 10, 0, 0, 0);
    for (const s of [1, -1]) g.at(0, 0, s * 5, s > 0 ? 0 : PI, () => { g.use('trim').extrude(A.archBand(6.5, 7.5, 0.4, 'pointed'), 0.4, 0, 0, 0.15); A.win(g, -1.8, 8.8, 1, 2); A.win(g, 1.8, 8.8, 1, 2); });
    A.hip(g, 8.4, 10, 7, 12, { col: ROOF });
  });
  // skyline behind
  A.tower(g, -30, -48, 6, 34, { col: STONE, rcol: ROOF, spire: 18, rows: 3 }); A.tower(g, 26, -50, 5, 30, { col: STONE, rcol: ROOF, spire: 15, rows: 3 }); A.tower(g, 0, -60, 7, 44, { col: STONE, rcol: ROOF, spire: 24, rows: 3, seg: 8 });
  g.at(-60, 0, -30, 0.5, () => A.hall(g, 30, 14, { ...hallO, floors: 4, chimneys: 3, sides: false }));
  for (const s of [-1, 1]) { g.use('stone', STONE).span(39, 0, s < 0 ? -60 : 27, 41, 5, s < 0 ? -28 : 46); A.crenels(g, 40, s < 0 ? -60 : 34, 40, s < 0 ? -28 : 46, 5); }

  // ------------------------------------------------------------ furniture
  const notes = S.art('notes', 512, 300, (c, w, h, rr) => { planksBg(c, w, h, rr, '#6a4a2a', 4); [['PEP RALLY', 'Today in\nthe gym!'], ['LUTE CLUB', 'New members\nwanted'], ['LOST', 'One newt.\nAnswers to Sir Reginald']].forEach(([t, b], i) => { c.save(); c.translate(20 + i * 165, 30 + (i % 2) * 20); c.rotate((i - 1) * 0.05); notice(t, b, { size: 0.14, bsize: 0.1 })(c, 145, 210, rr); c.restore(); }); });
  const oaks = [];
  for (const it of LAYOUT.items) {
    if (it.kind === 'oak') { oaks.push([it.x, 0, it.z, it.yaw, 1]); g.use('trim').lathe([[1.6, 0], [1.6, 0.45], [1.3, 0.45], [1.3, 0.3]], it.x, 0, it.z, { seg: 16 }); continue; }
    if (/coach|statue|gametable|bleacher/.test(it.kind)) { g.put(model(it.kind), it.x, 0, it.z, it.yaw); continue; }
    g.at(it.x, 0, it.z, it.yaw, () => {
      switch (it.kind) {
        case 'bench': P.bench(g); break;
        case 'hedge': hedge(g, it.l, 1, 0.9); break;
        case 'lamp': P.lamppost(g, { light: false }); break;
        case 'board': g.use('wood'); for (const x of [-1.3, 1.3]) g.box(0.14, 2.6, 0.14, x, 0, 0); g.box(2.7, 1.6, 0.08, 0, 0.9, 0); S.atlas.on(g, notes, 0, 1.7, 0.05, 2.5, 1.46); break;
        case 'well': g.use('trim').lathe([[1.7, 0], [1.7, 0.8], [1.4, 0.8], [1.4, 0.2]], 0, 0, 0, { seg: 20 }); g.use('water').cyl(1.4, 0.05, 0, 0.55, 0, { seg: 20 }); A.column(g, 0, 0.3, 0, 0.2, 1.6); g.use('trim').lathe([[0.2, 1.9], [0.8, 2.2], [0.75, 2.3], [0, 2.2]], 0, 0, 0, { seg: 16 }); break;
        case 'tent': P.tent(g, { r: 2.6, h: 2.4, col: it.c }); break;
        case 'rack': P.weaponRack(g); break;
        case 'hay': P.hay(g); break;
        case 'archway': g.use('wood', '#5a4030'); for (const s of [-1, 1]) { g.box(0.7, 6.5, 0.7, s * 5, 0, 0); g.beam([s * 5, 4.5, 0], [s * 3, 6.3, 0], 0.3); g.at(s * 5, 6.8, 0, () => P.flag(g, { h: 3, col: s > 0 ? RED : BLUE, pennant: true })); } g.box(12, 0.6, 0.8, 0, 6.2, 0); break;
        case 'stand': // judges' tower
          g.use('stone', STONE).box(10, 4, 6); g.use('wood'); for (const x of [-4.8, -1.6, 1.6, 4.8]) for (const z of [-2.8, 2.8]) g.box(0.3, 4, 0.3, x, 4, z);
          g.box(10.4, 0.3, 6.4, 0, 4, 0); A.balustrade(g, -5, 3, 5, 3, 4.3, { mat: 'wood', plain: true }); A.hip(g, 10.4, 6.4, 5, 8, { col: ROOF });
          for (let i = 0; i < 4; i++) S.atlas.on(g, i % 2 ? crestS : crestW, -3.6 + i * 2.4, 2.4, 3.05, 1.3, 1.5);
          g.at(0, 13, 0, () => P.flag(g, { h: 3, col: GOLD })); break;
      }
    });
  }
  forest(S, [tree(S, 'oak', { seed: 2, h: 10 }), tree(S, 'oak', { seed: 7, h: 9 })], oaks);
  
  P.bunting(g, [-12, 8, 27.8], [-28, 8, 14], { cols: [RED, GOLD, BLUE], sag: 1.5 }); P.bunting(g, [12, 8, 27.8], [29.8, 8, 14], { cols: [RED, GOLD, BLUE], sag: 1.5 }); P.bunting(g, [-8, 9, -27.5], [-29.8, 8, -12], { cols: [RED, GOLD, BLUE], sag: 1.5 });
  for (const [x, z] of [[-28, 20], [-28, -12], [28, 22], [20, -26.5]]) g.at(x, 0, z, x, () => P.clutter(g));
  for (let i = 0; i < 3; i++) g.at(-21 + i * 0.4, 0, -3.5 + i * 9, i, () => P.bucket(g));
  const scuff = S.art('scuff', 128, 128, stain('60,40,20', 0.35));
  for (let i = 0; i < 20; i++) S.stain(scuff, r.range(-4, 4), 0, r.range(-20, 70), r.range(1.5, 3.5), r() * 6);

  // ------------------------------------------------------------ the lists
  g.at(FIELD[0], 0, 0, () => {
    for (let z = -TILT; z <= TILT; z += 2.6) { g.use('wood').box(0.2, 1.6, 0.2, 0, 0, z); g.use('gold').ball(0.13, 0, 1.7, z, { rows: 4 }); }
    g.use('wood').box(0.14, 0.14, TILT * 2, 0, 1.35, 0);
    for (let i = 0; i < 20; i++) { const z = -TILT + i * 2.6; g.use('cloth', i % 2 ? RED : '#e8dcc0').grid(4, 2, (u, v) => [Math.sin(u * 12) * 0.03, 1.35 - v * 0.9, z + u * 2.6]); }
  });
  for (let z = -30; z < 30; z += 6) g.at(FIELD[0] + 9, 0, z + 3, PI / 2, () => P.fence(g, 6, { h: 1 }));
  for (let z = -30; z <= 30; z += 6) if (Math.abs(z) > 6) g.at(FIELD[0] - 7, 0, z, () => P.flag(g, { h: 3.5, col: z % 12 ? RED : GOLD, pennant: true }));
  for (let i = 0; i < 8; i++) { const z = -28 + i * 8; g.at(FIELD[0] + 11, 0, z, () => P.flag(g, { h: 6, col: [RED, BLUE, GOLD][i % 3], pennant: true })); }
  g.use('stone', STONE).box(1, 4.5, 32, 100.5, 0, 0); for (let i = 0; i < 8; i++) g.at(99.95, 0, -14 + i * 4, -PI / 2, () => S.atlas.on(g, i % 2 ? crestS : crestW, 0, 3.6, 0.02, 1.1, 1.3));
  for (const z of [-34, 34]) for (const s of [-1, 1]) g.at(FIELD[0] + s * 7, 0, z, () => P.flag(g, { h: 5, col: z < 0 ? BLUE : RED }));
  g.at(45, 0, -20, 1.2, () => P.target(g)); g.at(45, 0, -14, 1.4, () => P.target(g)); g.at(45, 0, 18, 1.8, () => P.dummy(g)); g.at(45.5, 0, 13, 1.6, () => P.dummy(g));
  g.at(88, 0, 36, 0.4, () => P.cart(g)); g.at(52, 0, -36, () => P.clutter(g, { k: 0 }));

  forest(S, [tree(S, 'oak', { seed: 4, h: 11 }), tree(S, 'pine', { seed: 5, h: 13 }), tree(S, 'oak', { seed: 8, h: 10, pal: PAL.deep[0] })], TREES.map(([x, z, a, s]) => [x, -0.2, z, a, s]));
  const road = []; for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1, x = s * r.range(14, 90), z = r.range(54, 140); road.push([x, Math.max(0, Math.abs(x) - 20) * 0.05 * smooth((z - 46) / 20) - 0.5, z, i, r.range(1, 1.5)]); }
  forest(S, [tree(S, 'oak', { seed: 9, h: 10 }), tree(S, 'cypress', { seed: 3, h: 9 })], road);
  const far = []; for (let i = 0; i < 180; i++) { const a = r() * 6.28, d = r.range(180, 330), x = 40 + Math.sin(a) * d, z = Math.cos(a) * d; if (z > 30 && z < 60) continue; far.push([x, z > 45 ? 3 : Math.max(0, fbm2(x * 0.01, z * 0.01, 3, 8) * 30 + 8) - 2, z, i, r.range(1.8, 3)]); }
  farTrees(S, far, undefined, { r: 4.5, sy: 0.8, y: 8 });
  const lawn = (x, z) => (paved(x, z) < 0.2 && dirt(x, z) < 0.2 && !(x > 94 && x < 112 && Math.abs(z) < 16) ? 1 : 0);
  cover(S, { bounds: [-28, -26, 28, 26], n: 3500, mask: lawn, size: 0.3, col: '#5a8a30', col2: '#7a9a3a' });
  cover(S, { bounds: [42, -45, 118, 45], n: 8000, mask: lawn, size: 0.4, col: '#5e8a30', col2: '#8a9a3a', seed: 3 });
  const fl = []; for (let i = 0; i < 250 * S.lod; i++) { const x = r.range(-27, 27), z = r.range(-25, 25); if (lawn(x, z) && (Math.abs(x) > 20 || z < -19)) fl.push([x, 0, z, i, 1.2]); } flowers(S, fl);
  S.root.add(S.make(f => { range(f, { x: 40, r: 480, depth: 250, h: 130, seed: 21, col: '#5a7a48', col2: '#8a8a90', peaks: 0.4 }); island(f, 300, -300, 120, 60, { seed: 2 }); }, { shadow: false }));

  // ------------------------------------------------------------ students about the grounds
  const spots = (cx, cz, n, rad, face) => Array.from({ length: n }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * rad, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d; return [x, 0, z, face ?? Math.atan2(cx - x, cz - z)]; });
  const yard = S.crowd('students', [...spots(-10, 8, 6, 2.5), ...spots(10, -8, 6, 2.5), ...spots(-22, -14, 5, 2), ...spots(20, -12, 5, 2), ...spots(-10, 17, 4, 2), ...spots(-5, -20, 5, 2)], 'idle');
  const seats = []; for (let b = 0; b < 4; b++) for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) if (r() < 0.6) seats.push([96 + i * 0.8, 0.05 + i * 0.45, -12 + b * 8 - 2.4 + k * 1.2, -PI / 2]);
  const fans = S.crowd('students', seats, 'sit', { seed: 5 });
  S.wear(['crack', 'leaves', 'stain', 'moss'], [-28, -26, 28, 26], 30, { y: 0, size: [1.5, 3], ok: (x, z) => paved(x, z) > 0.8 }); S.wear(['crack', 'stain'], [-3.5, 48, 3.5, 75], 8, { y: 0 }); S.wear(['straw', 'mud', 'ruts'], [70, -30, 86, 30], 16, { y: 0, size: [2, 3.5] }); S.wear(['straw', 'mud'], [-27, -4, -16, 18], 8, { y: 0 });
  return S.done({ ao: { bounds: [-50, -1, -50, 115, 30, 40], cell: 0.6 }, chunk: 60, update() { const c = S.ctl; yard.go?.(c.yard || 'idle'); fans.go?.(c.fans || 'sit'); if (yard.object) yard.object.visible = !c.empty; } });
}
