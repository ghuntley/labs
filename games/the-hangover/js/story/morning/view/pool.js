// Poolside café at the Palace. Terrace x -13..13, z -3..12; loungers, cabanas and the pool lie to the north.
import { place } from '../arch/kit.js';
import * as F from '../arch/furn.js';
import * as G from '../arch/green.js';
import * as D from '../arch/dress.js';
import { tower } from '../arch/city.js';
import { SERIF } from '../arch/art.js';
import { CAFE, DECK } from '../places.js';

const PI = Math.PI;
const TOWELS = ['#2a7ab0', '#e0a020', '#d04a4a', '#3aa080', '#e07aa0', '#f4f0e6', '#f4f0e6'];

export const build = place(async k => {
  const r = k.rand, white = k.m('plaster', '#f0ece2'), stone = k.m('limestone', '#e2d8c4'), marble = k.m('marble', '#eeeae2');
  const deck = k.m('pavers', '#cfc2ac', { scale: 1.4, recolor: 0.9, dirt: 0.6 });
  const Y = -0.15; // the pool deck sits one step down

  // terrace and deck around the pool (x -16..16, z -30..-13)
  k.floor(k.m('terrazzo', '#c4b8a4', { dirt: 0.7, scale: 1.3 }), -14, -3.4, 14, 13, 0);
  for (const [a, b, c, d] of [[-60, -13, 60, -3.4], [-60, -60, 60, -30], [-60, -30, -16, -13], [16, -30, 60, -13], [-60, -3.4, -14, 20], [14, -3.4, 60, 20]]) k.floor(deck, a, b, c, d, Y);
  k.span(stone, -14, Y, -3.6, 14, 0, -3.4, 0);
  const inlay = k.c('#8a6a50', 'matte');
  for (const z of [-2.9, 8.6]) k.floor(inlay, -13, z, 13, z + 0.15, 0.004);
  for (const x of [-12.8, 8.9]) k.floor(inlay, x, -2.9, x + 0.15, 8.75, 0.004);
  for (let i = 0; i < 14; i++) k.decal(i % 3 ? 'stain' : 'spill', [r.range(-12, 12), 0.004, r.range(-3, 11)], [0, 1, 0], { size: r.range(0.6, 1.4), opacity: 0.3, turn: r() * 6 });

  const tile = k.m('tile_pool');
  k.floor(tile, -16, -30, 16, -13, -1.7);
  k.room(tile, -16, -30, 16, -13, 1.55, { y: -1.7, t: 0.1 });
  k.floor(k.m('pool_water', '#30b0c8'), -16, -30, 16, -13, -0.3);
  for (const [x, z, w, d] of [[0, -12.8, 32.8, 0.4], [0, -30.2, 32.8, 0.4], [-16.2, -21.5, 0.4, 17], [16.2, -21.5, 0.4, 17]]) k.box(white, w, 0.08, d, x, Y - 0.02, z, 0.02);
  for (const x of [-10, 10]) for (const s of [-0.3, 0.3]) k.tube(k.m('chrome'), [[x + s, Y, -12.5], [x + s, Y + 0.9, -12.6], [x + s, Y + 0.9, -13.2], [x + s, -1, -13.3]], 0.025, { smooth: 8 });
  // a fountain island mid-pool
  k.lathe(marble, [[2.6, -1], [2.6, 0.1], [1.0, 0.2], [0.6, 1.3], [1.5, 1.7], [1.5, 1.85], [0.4, 1.85], [0.3, 2.7], [0.8, 3.0], [0, 3.1]], 0, -0.3, -21.5, { seg: 24 });
  F.put(k, 'muse', 0, -21.5, 0.3, { stone: marble }, 1.2, 2.8);
  for (let i = 0; i < 6; i++) { const a = i * 1.047; G.tree(k, 'fern', Math.sin(a) * 1.9, -21.5 + Math.cos(a) * 1.9, 1.3, { y: -0.6 }); }
  if (!k.lite) for (let i = 0; i < 6; i++) {
    const col = ['#f06a8a', '#f0c030', '#40c0a0', '#f08a40', '#8a7ae0', '#f4f4f4'][i];
    const f = k.object(() => i % 2 ? k.soft(k.c(col, 'gloss'), 0.8, 0.16, 1.8, 0, -0.06, 0, 0.07) : k.torus(k.c(col, 'gloss'), 0.45, 0.16, 0, 0, 0));
    f.position.set(-12 + i * 4.7 + (i === 3 ? 3 : 0), -0.26, -16 - (i * 5) % 11); f.rotation.y = i; k.add(f); const x0 = f.position.x;
    k.tick((dt, t) => { f.position.x = x0 + Math.sin(t * 0.1 + i) * 1.2; f.position.y = -0.26 + Math.sin(t * 1.3 + i) * 0.02; f.rotation.y = i + t * 0.05; });
  }

  // low balustrade, open in the middle where steps lead down to the loungers
  for (const s of [-1, 1]) F.balustrade(k, s * 2.4, -3.4, s * 13, -3.4, 0, { m: white, h: 0.8, gap: 0.6 });
  k.box(stone, 4.8, 0.08, 0.5, 0, Y, -3.85, 0);
  for (const x of [-13, -7.7, -2.4, 2.4, 7.7, 13]) { F.put(k, 'urn', x, -3.4, 0, { stone: marble }, 0.6, 0.84); G.blooms(k, Array.from({ length: 8 }, () => [x + r.range(-0.25, 0.25), 1.5 + r() * 0.2, -3.4 + r.range(-0.25, 0.25)]), r.pick(['#f0d040', '#ffffff', '#f08a60']), 0.15); }

  // ---- café tables
  const iron = k.c('#2a2622', 'metal'), cush = ['#e8e0c8', '#d8c8a0', '#8aa8b0'];
  const pole = k.c('#8a6a48', 'matte'), umb = { cloth: k.c('#d8d040', 'cloth'), cloth2: k.c('#c4b42c', 'cloth'), wood2: pole, iron }, umb2 = { cloth: k.c('#f4f0e0', 'cloth'), cloth2: k.c('#d8c840', 'cloth'), wood2: pole, iron };
  const top = k.m('marble', '#e8e4dc');
  const chair = (x, z, a, i = 0, cheap) => {
    if (!cheap || k.lite) return F.put(k, 'cchair', x, z, a, { iron, cloth: k.c(cush[i % 3], 'cloth'), cloth2: iron });
    k.copy('ch' + (i % 3), () => { for (const s of [-0.2, 0.2]) { k.box(iron, 0.025, 0.44, 0.025, s, 0, 0.19, 0); k.box(iron, 0.025, 0.9, 0.025, s, 0, -0.21, 0); k.box(iron, 0.02, 0.02, 0.4, s * 1.1, 0.64, -0.02, 0); } k.box(k.c(cush[i % 3], 'cloth'), 0.44, 0.05, 0.42, 0, 0.42, 0, 0); for (let j = 0; j < 4; j++) k.box(iron, 0.4, 0.06, 0.02, 0, 0.58 + j * 0.085, -0.22, 0); }, x, 0, z, a);
  };
  const spots = [], walkers = [], bathers = [];
  // the heroes' breakfast
  F.put(k, 'rtable', 0, 2, 0, { stone: top });
  for (const a of [-PI / 2, PI / 2, PI]) chair(Math.sin(a) * 1.1, 2 + Math.cos(a) * 1.1, a + PI);
  k.at(0, 0.76, 2, 0, () => {
    D.meal(k, 0.02, 0, -0.44); D.drink(k, 0.44, 0, 0.2, '#f0a020', { fruit: true }); D.drink(k, -0.46, 0, -0.1, '#c8e0e8', { straw: false });
    D.budVase(k, 0.02, 0, -0.04, '#f0b020'); D.condiments(k, 0.2, 0, 0.04); D.carafe(k, -0.14, 0, 0.2, '#d8e8ec');
    F.mug(k, 0.22, 0, -0.4); D.basket(k, -0.2, 0, 0.44, 0.09, 0.06, '#d8a060');
    k.box(k.c('#f4f0e8', 'cloth'), 0.14, 0.01, 0.14, -0.4, 0, 0.3, { ry: 0.5, b: 0 }); k.box(k.c('#3a2a20'), 0.16, 0.012, 0.22, 0.3, 0, 0.42, { ry: -0.6, b: 0 });
    for (const [x, z, a] of [[0.3, 0.26, 0.6], [-0.48, 0.14, 1.6], [0.05, 0.52, 1.5]]) k.box(k.c('#c8ccd0', 'metal'), 0.014, 0.004, 0.17, x, 0, z, { ry: a, b: 0 });
  });
  D.tote(k, -1.5, 0, 2.65, 0.6, '#e8e0d0');

  CAFE.forEach(([x, z, seats, actors = 0], i) => {
    const near = Math.hypot(x, z - 3) < 6.2;
    F.put(k, 'rtable', x, z, 0, { stone: top }, [0.92, 1, 0.92]);
    if (i !== 4 && i !== 2 && i !== 15 && i !== 16) F.put(k, 'umbrella', x, z, r() * 3, i % 5 === 4 ? umb2 : umb, 1.08);
    seats.forEach((a, j) => {
      const sx = Math.sin(a), sz = Math.cos(a), taken = j < actors || r() < (near ? 0.92 : 0.75), d = taken ? 1.05 : 1.2;
      chair(x + sx * d, z + sz * d, a + PI + (taken ? 0 : r.range(-0.5, 0.5)), i, !near);
      if (taken && j >= actors) spots.push([x + sx * 1.0, 0, z + sz * 1.0, a + PI, r.pick(['sit_table', 'sit_eat', 'sit_talk', 'sit_talk']), 0.47]);
      if (k.lite) return;
      if (near) D.meal(k, x + sx * 0.36, 0.76, z + sz * 0.36, a); else F.plate(k, x + sx * 0.36, 0.76, z + sz * 0.36, r.pick(['#e8c060', '#c87a40', '#80a040']));
      D.drink(k, x + Math.sin(a + 0.75) * 0.38, 0.76, z + Math.cos(a + 0.75) * 0.38, null, near ? {} : { straw: false });
      if (!taken && r() < 0.6) k.box(k.c(r.pick(TOWELS), 'cloth'), 0.4, 0.5, 0.04, x + sx * 1.45, 0.45, z + sz * 1.45, { ry: a, b: 0 });
    });
    if (!k.lite) { D.budVase(k, x + 0.1, 0.76, z + 0.08); if (near) { D.condiments(k, x - 0.12, 0.76, z - 0.06); if (i % 2) D.carafe(k, x - 0.08, 0.76, z + 0.14, '#f0a020'); else F.mug(k, x + 0.14, 0.76, z - 0.14); } }
    if (r() < 0.6) D.tote(k, x + 0.55, 0, z + 0.6, r() * 3);
  });

  // ---- loungers, each dressed differently
  // a light lounger: head toward -z
  const plain = (tilt = 0.75) => {
    const fr = k.c('#e8e4dc'), pad = k.c('#f4f0e8', 'cloth');
    for (const s of [-0.32, 0.32]) { k.box(fr, 0.04, 0.05, 1.85, s, 0.27, 0.02, 0); for (const z of [-0.7, 0.8]) k.box(fr, 0.04, 0.28, 0.04, s, 0, z, 0); }
    k.box(pad, 0.64, 0.1, 1.3, 0, 0.3, 0.3, 0); k.at(0, 0.35 + Math.sin(tilt) * 0.3, -0.65, 0, () => k.box(pad, 0.64, 0.09, 0.7, 0, -0.045, 0, 0), 1, tilt);
  };
  const lounger = v => () => {
    plain();
    const col = TOWELS[v % TOWELS.length], t = k.c(col, 'cloth'), st = k.c(v > 4 ? '#2a7ab0' : '#f4f0e6', 'cloth');
    if (v % 3 === 2) { D.folded(k, 0, 0.4, 0.7, 2, [col, '#f4f0e6'], 0.4, 0.3); return; }
    k.box(t, 0.56, 0.015, 1.25, 0, 0.4, 0.32, 0);
    k.at(0, 0.56, -0.58, 0, () => { k.box(t, 0.56, 0.015, 0.66, 0, 0, 0, 0); for (const z of [-0.2, 0.1]) k.box(st, 0.565, 0.018, 0.07, 0, 0, z, 0); }, 1, 0.75);
    for (const z of [0.1, 0.4, 0.7]) k.box(st, 0.565, 0.018, 0.08, 0, 0.4, z, 0);
    k.box(t, 0.56, 0.25, 0.015, 0, 0.17, 0.96, 0);
    if (v % 2) { k.cyl(k.c('#e0cc98', 'matte'), 0.2, 0.01, 0.05, 0.42, 0.6, { seg: 10 }); k.cyl(k.c('#e0cc98', 'matte'), 0.1, 0.1, 0.05, 0.42, 0.6, { seg: 8 }); }
    else { k.box(k.c('#c8202a'), 0.2, 0.02, 0.27, 0.05, 0.42, 0.55, { ry: 0.4, b: 0 }); for (const s of [-0.06, 0.06]) k.box(k.c(col), 0.09, 0.02, 0.25, 0.48 + s, 0, 0.5, { ry: s * 3, b: 0 }); }
  };
  const side = () => { k.cyl(k.c('#e8e4dc'), 0.24, 0.03, 0, 0.45, 0, { seg: 12 }); k.cyl(iron, 0.025, 0.45, 0, 0, 0, { seg: 6 }); k.cyl(iron, 0.16, 0.02, 0, 0, 0, { seg: 8 }); D.drink(k, 0.08, 0.48, 0.05, '#f0a020', { straw: false }); D.drink(k, -0.1, 0.48, -0.04, '#d83a3a', { straw: false }); k.cyl(k.c('#f08a30', 'gloss'), 0.025, 0.14, -0.02, 0.48, 0.14, { seg: 6 }); };
  let n = 0;
  const lie = (x, y, z, a, p = 0.5) => {
    const v = n++ % 7;
    if (r() < p) { k.copy('lflat', () => plain(0.12), x, y, z, a); bathers.push([x + Math.sin(a) * 0.1, y, z + Math.cos(a) * 0.1, a, 'lie', 0.4]); }
    else k.copy('l' + v, lounger(v), x, y, z, a);
  };
  const shade = (x, y, z, alt) => k.copy(alt ? 'umb1' : 'umb', () => F.put(k, 'umbrella', 0, 0, 0, alt ? umb : umb2, 1.1), x, y, z);
  // on the terrace
  DECK.forEach((z, i) => { lie(10.6, 0, z, -PI / 2, 0.6); if (i % 3 === 1) k.copy('side', side, 11.3, 0, z + 0.6); });
  for (const z of [-0.4, 4.2, 8.2]) shade(12.0, 0, z);
  D.cooler(k, 10.4, 1.9, 0.3); D.tote(k, 10.4, 0, 6.5, 1);
  // two deep rows between the rail and the water
  for (let i = 0; i < 22; i++) {
    const x = -11 + i * 1.05;
    if (Math.abs(x - 2.6) < 0.7 || Math.abs(x + 8.9) < 0.7 || Math.abs(x - 8.9) < 0.7) continue;
    lie(x, Y, -5.7, PI, Math.abs(x) < 7 ? 0.5 : 0.25);
    if (!(Math.abs(x + 3.2) < 0.9)) lie(x + 0.3, Y, -9.8, PI, Math.abs(x) < 7 ? 0.35 : 0.15);
    if (i % 2) k.copy('side', side, x + 0.52, Y, -4.7);
    if (i % 4 === 1 && Math.abs(x) > 3) shade(x + 0.5, Y, -7.0, i % 8 === 1);
    if (i % 4 === 3) shade(x + 0.8, Y, -8.5, false);
  }
  for (let x = -15; x <= 15; x += 1.8) lie(x, Y, -32.3, 0, 0.1);
  for (let z = -28; z <= -15; z += 2.4) for (const s of [-1, 1]) lie(s * 18.6, Y, z, -s * PI / 2, 0);
  for (let x = -13; x <= 13; x += 5.2) shade(x, Y, -33.6);

  // ---- cabanas
  const cabana = (x, z, ry, i) => k.at(x, Y, z, ry, () => {
    const cl = k.c('#f6f2ea', 'cloth'), acc = k.c(['#a02a30', '#2a6a8a', '#c8902a'][i % 3], 'cloth');
    k.box(k.c('#a88a68', 'matte'), 3.6, 0.15, 3.2, 0, 0, 0, 0);
    for (const a of [-1.6, 1.6]) for (const b of [-1.4, 1.4]) { k.box(white, 0.18, 2.8, 0.18, a, 0, b, 0); k.box(white, 0.28, 0.2, 0.28, a, 2.45, b, 0); }
    k.box(white, 3.7, 0.3, 3.3, 0, 2.8, 0, 0.02); k.box(acc, 3.74, 0.2, 3.34, 0, 2.62, 0, 0);
    k.cyl(cl, 2.55, 1.0, 0, 3.1, 0, { r2: 0.1, seg: 4, ry: PI / 4 }); k.ball(k.c('#c8a050', 'metal'), 0.1, 0, 4.15, 0, null, 6);
    k.box(acc, 3.2, 2.6, 0.05, 0, 0.15, -1.4, 0);
    for (const s of [-1, 1]) { k.drape(cl, 0.9, 2.5, s * 1.15, 0.15, 1.42, { tie: 0.6, side: s, folds: 3 }); k.drape(cl, 2.8, 2.5, s * 1.6, 0.15, 0, { ry: PI / 2, folds: 6 }); }
    k.box(k.c('#e8e0d0', 'cloth'), 2.4, 0.45, 1.8, 0, 0.15, -0.4, 0.08);
    for (let j = 0; j < 4; j++) k.box(j % 2 ? acc : cl, 0.5, 0.4, 0.14, -0.85 + j * 0.57, 0.58, -1.15, { rx: -0.3, b: 0 });
    k.box(k.c('#3a2a20'), 0.9, 0.4, 0.5, 0, 0.15, 1.0, 0);
    if (!k.lite && z > -20) { D.drink(k, -0.2, 0.55, 1.0); D.drink(k, 0.1, 0.55, 1.05); }
    k.box(k.c('#151515', 'gloss'), 0.9, 0.5, 0.05, 0, 1.6, -1.36, 0);
    if (z > -20 || i % 4 === 0) for (const s of [-0.5, 0.6]) { const p = k.world(s, 0.15, 0.3); bathers.push([p[0], p[1], p[2], ry - s * 0.5, 'sit_talk', 0.45]); }
  });
  for (let i = 0; i < 8; i++) cabana(-17.5 + i * 5, -37, 0, i);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) cabana(s * 22.5, -28 + i * 6, -s * PI / 2, i + (s > 0 ? 1 : 0));
  // a nearer pair flanking the deck, so that cabanas sit in the middle ground
  cabana(-14.6, -7.6, PI / 2 + 0.5, 0); cabana(15.2, -7.8, -PI / 2 - 0.5, 2);

  // ---- people on foot and in the water
  for (const [x, z, a, c] of [[2.6, -4.8, 2.9, 'walk'], [2.5, -9.6, 0.3, 'walk'], [-4.5, -7.7, 1.6, 'walk'], [-5.3, -7.5, 1.5, 'walk'], [6.5, -7.7, -1.6, 'walk'], [-0.8, -11.8, 0.6, 'talk'], [-0.3, -11.3, -2.5, 'listen'], [7.5, -11.8, 2.5, 'hands_hips'], [-8.9, -6.2, 0.2, 'phone'], [-11, -11.7, 1.2, 'walk'], [11.5, -11.6, -1.4, 'walk'], [4.5, -12, 3, 'look_out']]) walkers.push([x, Y, z, a, c]);
  for (const [x, z, a, c] of [[-3.0, -2.7, 1.9, 'walk'], [-2.4, -2.9, 1.8, 'walk'], [5.3, -2.5, -2.0, 'talk'], [5.65, -3.0, 1.0, 'listen'], [8.8, 3.6, 1.4, 'arms_crossed'], [-7.3, 3.4, 0.8, 'walk'], [5.0, 10.8, 2.8, 'walk'], [-4.6, 10.6, -0.4, 'phone'], [9.0, -1.4, 1.2, 'talk'], [-10.7, 4.6, -1.57, 'idle'], [-10.7, 6.6, -1.4, 'idle']]) walkers.push([x, 0, z, a, c]);
  for (let i = 0; i < 6; i++) { const x = -12 + i * 4.8 + r(); walkers.push([x, -1.6, Math.abs(x) < 4 ? -15.5 : -14.5 - r() * 12, r() * 6, i % 3 ? 'idle' : 'cheer']); }
  const close = s => Math.hypot(s[0], s[2] - 3) < 6.5;
  k.crowd(spots.length, { kind: 'tourist', dress: 'pool', seed: 12 }, spots.filter(close)); k.crowd(spots.length, { kind: 'tourist', dress: 'pool', seed: 16, far: true }, spots.filter(s => !close(s)));
  k.crowd(bathers.length, { kind: 'tourist', dress: 'pool', seed: 13, far: true }, bathers);
  k.crowd(walkers.length, { kind: 'tourist', dress: 'pool', seed: 14 }, walkers);
  k.crowd(4, { kind: 'tourist', dress: 'staff', seed: 15 }, [[-5.1, 0, -0.6, 1.2, 'carry'], [6.2, 0, 4.4, -1.2, 'write'], [-7.4, 0, 10.4, 0.4, 'idle'], [0.5, Y, -7.7, 1.57, 'walk']]);
  k.crowd(6, { kind: 'tourist', dress: 'pool', area: [-15, -31.2, 15, -30.6], y: Y, seed: 4, far: true });

  // ---- buffet and service
  k.at(-11.8, 0, 5.5, PI / 2, () => {
    k.box(k.m('linen', '#f4f0e8'), 4, 1.0, 1.1, 0, 0, 0, 0.02); k.box(marble, 4.1, 0.05, 1.2, 0, 1.0, 0, 0.01); k.drape(k.c('#d8c840', 'cloth'), 4, 0.3, 0, 0.72, 0.58, { amp: 0.02 });
    for (let i = 0; i < 4; i++) { const x = -1.5 + i; if (i % 2) { k.box(k.m('steel'), 0.7, 0.12, 0.45, x, 1.1, -0.1); k.lathe(k.m('chrome'), [[0.3, 0], [0.28, 0.1], [0.15, 0.2], [0, 0.22]], x, 1.22, -0.1, { s: [1.1, 1, 0.7], key: 'chafer' }); } else { k.cyl(k.c('#f4f4f0', 'gloss'), 0.35, 0.03, x, 1.05, -0.1); for (let j = 0; j < 9; j++) k.ball(k.c(r.pick(['#e08a20', '#c02a2a', '#e8d040', '#70a030'])), 0.06, x + r.range(-0.2, 0.2), 1.13 + (j > 6 ? 0.08 : 0), -0.1 + r.range(-0.2, 0.2), null, 8); } }
    for (let i = 0; i < 6; i++) F.plate(k, 1.8, 1.05 + i * 0.015, 0.4);
    for (let i = 0; i < 5; i++) D.carafe(k, -1.8 + i * 0.2, 1.05, 0.4, ['#f0a020', '#e85a4a', '#f0e080'][i % 3]);
    k.quad(k.glass(), 4, 0.4, 0, 1.4, 0.4, 0, -0.5);
  });
  k.at(-8.6, 0, 10.8, PI, () => { // towel hut
    k.box(white, 1.4, 2.3, 0.5, 0, 0, -0.15, 0.02); k.box(k.c('#5a4a3a', 'matte'), 1.2, 1.9, 0.02, 0, 0.2, 0.105, 0);
    for (let j = 0; j < 4; j++) { k.box(white, 1.2, 0.03, 0.3, 0, 0.3 + j * 0.45, 0.25, 0); for (let i = 0; i < 3; i++) D.folded(k, -0.4 + i * 0.4, 0.33 + j * 0.45, 0.26, 4, [TOWELS[(i + j) % 5], '#f4f0e6'], 0.34, 0.26); }
    F.sign(k, 'TOWELS', 1.2, 0.26, 0, 2.5, 0.1, { bg: '#2a6a8a', fg: '#ffffff', f: SERIF, px: [256, 56] });
  });
  D.aFrame(k, -2.0, 11.2, PI + 0.4, 'CAFÉ\nAUGUSTA\nBREAKFAST', { bg: '#f6f0e0', fg: '#6a4a20' });
  D.aFrame(k, 8.9, 6.6, -1.2, 'POOL\nRULES\nNO DIVING', { bg: '#2a6a8a', fg: '#ffffff', border: '#ffffff' });
  k.at(5.2, 0, 11.4, PI, () => { k.box(k.m('wood_dark'), 0.6, 1.1, 0.45, 0, 0, 0, 0.02); for (let i = 0; i < 4; i++) k.box(k.c('#6a2a20'), 0.24, 0.015, 0.32, 0, 1.1 + i * 0.016, 0, { ry: i * 0.1, b: 0 }); });
  k.at(-10.8, 0, 2.4, 0.3, () => { const g = k.c('#6a6e72'); for (const y of [0.2, 0.55, 0.9]) k.box(g, 0.9, 0.04, 0.5, 0, y, 0, 0); for (const a of [-0.43, 0.43]) for (const b of [-0.23, 0.23]) k.box(g, 0.04, 0.95, 0.04, a, 0, b, 0); for (let i = 0; i < 5; i++) F.plate(k, -0.2, 0.94 + i * 0.02, 0); D.top(k, 'bar', 0.2, 0.94, 0, 0.4, 0.3, { gap: 0.2 }); });

  // ---- planting on the terrace
  for (const [x, z] of [[-11.8, -1.8], [12.2, -2.4], [8.2, 10.8], [-10.4, 9.4]]) { k.box(white, 1.0, 0.7, 1.0, x, 0, z, 0.03); G.tree(k, 'fern', x, z, 2.0, { y: 0.1 }); G.blooms(k, Array.from({ length: 10 }, () => [x + r.range(-0.4, 0.4), 0.85 + r() * 0.2, z + r.range(-0.4, 0.4)]), '#f0a040', 0.16); }
  for (const [x, z] of [[6.2, -2.7], [-4.2, 4.3], [7.2, 4.2], [-8.4, -2.7]]) D.pot(k, x, z, 1.0, { col: '#e8e0d0', kind: 'fern', ps: 1.2 });

  // ---- colonnade and hotel front to the south
  for (const x of [-3.5, 3.5, -10.5, 10.5]) F.put(k, 'column', x, 9.5, 0, { stone: marble }, [0.8, 0.6, 0.8]);
  k.box(white, 30, 0.7, 4.2, 0, 4.8, 11.2, 0.03); k.box(stone, 30.4, 0.3, 4.6, 0, 5.5, 11.2, 0.03);
  k.span(stone, -40, -0.3, 13, 40, 12, 16, 0);
  const bar = k.atlas.cell('barwin', 256, 256, (c, w, h, q) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5a4030'); g.addColorStop(1, '#2a1e18'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let j = 0; j < 3; j++) for (let i = 0; i < 24; i++) { c.fillStyle = ['#c8a050', '#6a8a4a', '#a04a30', '#d8d0c0'][q() * 4 | 0]; c.fillRect(20 + i * 9, 90 + j * 30, 6, 20); } c.fillStyle = '#8a6a48'; c.fillRect(0, 190, w, 66); for (let i = 0; i < 4; i++) { c.fillStyle = '#ffd890'; c.beginPath(); c.arc(40 + i * 60, 60, 10, 0, 7); c.fill(); } });
  k.at(0, 0, 13, PI, () => {
    for (let x = -36; x <= 36; x += 6) { F.archway(k, white, 3.4, 4.2, x, 0, { t: 0.35, d: 0.3, fill: k.c('#3a4048', 'gloss') }); if (Math.abs(x) < 13) { k.pic(bar, 3.3, 2.6, x, 1.3, 0.04, 0, { glow: 0.5 }); k.glazing(3.3, 2.6, x, 0, 0.08, { n: 3, frame: k.m('brass'), glass: false }); } }
    F.sign(k, 'CAFÉ AUGUSTA', 5, 0.5, 0, 5.15, 4.12, { bg: null, fg: '#a8803a', f: SERIF });
    for (let x = -36; x <= 36; x += 4) { k.quad(k.c('#3a4650', 'gloss'), 1.8, 2.4, x, 7.5, 0.03); k.box(white, 2.2, 0.15, 0.3, x, 7.35, 0.15, 0); }
    for (const x of [-3, 3, -9, 9]) { F.sconce(k, x, 2.6); D.pot(k, x, 0.6, 1.3, { m: marble, kind: 'ball' }); }
    for (const x of [-7, 0, 7]) D.swag(k, k.c('#f4f0e0', 'cloth'), [x - 3.3, 4.75, 3.5], [x + 3.3, 4.75, 3.5], 0.5, 0.4);
  });
  for (const s of [-1, 1]) { F.hedge(k, s * 13.8, -3, s * 13.8, 9, 1.3, 0.8); k.span(stone, s * 13.3, -0.3, -3.4, s * 14.3, 0.3, 9, 0.02); }

  // ---- a white pool house with red awnings behind the far cabanas, and a pergola
  k.at(-14, Y, -46, 0.25, () => {
    k.box(white, 26, 5, 8, 0, 0, -4, 0); k.box(stone, 27, 0.5, 9, 0, 5, -4, 0.03);
    for (let x = -10; x <= 10; x += 5) { F.archway(k, stone, 3, 3.8, x, 0, { t: 0.3, d: 0.3, fill: k.c('#3a4048', 'gloss') }); k.box(k.c('#b02a2a', 'cloth'), 3.6, 0.1, 1.8, x, 3.6, 0.9, { rx: 0.35, b: 0 }); k.box(k.c('#b02a2a', 'cloth'), 3.6, 0.35, 0.04, x, 2.95, 1.75, 0); }
    k.box(white, 14, 1.4, 0.4, 0, 5.5, -0.8, 0); F.sign(k, 'BATHS OF AUGUSTA', 12, 1.0, 0, 6.2, -0.58, { bg: null, fg: '#a8803a', f: SERIF, px: [768, 64] });
  });
  k.at(16, Y, -45, -0.3, () => {
    for (let i = 0; i < 7; i++) for (const z of [0, -4]) k.cyl(white, 0.3, 4.2, -12 + i * 4, 0, z, { seg: 10 });
    for (const z of [0, -4]) k.box(white, 26, 0.5, 0.6, 0, 4.2, z, 0);
    for (let x = -12; x <= 12; x += 1.5) k.box(white, 0.2, 0.3, 5.4, x, 4.7, -2, 0);
    G.vines(k, -12, 12, 4.6, 0.35, 1.6);
  });

  // ---- palms close in and all around
  for (const [x, z, s] of [[-8.9, -7.6, 0.7], [8.9, -7.7, 0.75], [-3.0, -9.8, 0.85], [-17, -4.6, 0.9], [17.5, -4.8, 1.0], [-17, 3, 1.1], [17, 4, 1.0], [-16, 9, 0.9], [16.5, 10, 1.1], [5, -34.6, 0.9], [-10, -34.6, 1.0]]) {
    k.cyl(white, 0.7, 0.45, x, Y, z, { seg: 14 }); G.tree(k, 'palm', x, z, s, { y: Y });
    if (z > -13) G.tree(k, 'fern', x + 0.3, z + 0.3, 1.4, { y: Y });
  }
  for (let i = 0; i < 26; i++) { const a = -2.0 + i / 25 * 4.0, d = 29 + r() * 9; G.many(k, i % 3 ? 'palm' : 'palm2', Math.sin(a) * d, Y, -14 - Math.cos(a) * d, r.range(0.8, 1.3)); }
  for (let x = -20; x <= 20; x += 5) G.many(k, 'palm', x, Y, -40.2 - r() * 1.5, r.range(0.8, 1.2));
  F.hedge(k, -30, -42, 30, -42, 2.2, 1.5);
  for (let x = -28; x <= 28; x += 4) G.many(k, 'bush', x, Y, -40.5, 1.8);
  for (const s of [-1, 1]) { F.hedge(k, s * 26, -40, s * 26, 10, 2, 1.2); for (let z = -36; z < 10; z += 4) G.many(k, 'bush', s * 25, Y, z, 1.5); }
  // the hotel's own towers wrap the garden
  tower(k, 0, -120, 160, 26, 100, 'cream', { shape: 'curve', ry: PI });
  tower(k, -110, -20, 100, 24, 80, 'white', { ry: PI / 2 + 0.2 }); tower(k, 115, -30, 100, 24, 90, 'sand', { ry: -PI / 2 - 0.2 });
  tower(k, 0, 70, 120, 24, 90, 'cream');
  return { env: { sun: { az: 300, el: 44 }, shadowRange: 40, mirror: false, looks: { vegas_day: { sky: 'clear', skySat: 1.2, sat: 1.02, contrast: 1.12, exposure: -0.2, fog: { density: 0.0005 } } } } };
});
