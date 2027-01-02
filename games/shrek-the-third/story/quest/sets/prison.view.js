import { Scene, THREE } from '../kit/scene.js';
import { P } from '../kit/props.js';
import * as A from '../kit/arch.js';
import { farCastle, island, range } from '../kit/land.js';
import { tree, forest, farTrees, cover } from '../kit/flora.js';
import { stain } from '../kit/paint.js';
import { tally } from '../kit/art.js';
import { motes, halos } from '../kit/glow.js';
import { CELL, PASS, CORR, OGRE, HOLE, LAYOUT } from './prison.js';

const PI = Math.PI, ST = '#7c7a80', T = 0.6;
const W = { wall: 'stone', wcol: ST, thick: true, t: T, crown: false, skirt: false };

function bars(g, w, h, y = 0, z = -0.3) {
  g.use('iron', '#3a3634');
  for (let x = -w / 2 + 0.25; x < w / 2 - 0.1; x += 0.4) g.box(0.07, h, 0.07, x, y, z, { bev: 0.01 });
  for (let k = y + 0.4; k < y + h - 0.1; k += 0.6) g.box(w, 0.07, 0.09, 0, k, z, { bev: 0.01 });
}
// Jagged outline of a smashed opening.
const jag = (seed, grow = 0) => { const pts = [[HOLE.w / 2 + grow, 0]]; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI, j = 0.85 + ((i * 7 + seed * 3) % 5) * 0.07; pts.push([Math.cos(a) * (HOLE.w / 2) * j + Math.sign(Math.cos(a)) * grow, 0.6 + Math.sin(a) * (HOLE.h - 0.6) * j + grow]); } pts.push([-HOLE.w / 2 - grow, 0]); return pts; };

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 65, kit: { grime: 0.7, moss: 0.25, wet: 0.2 } }), g = S.geo, r = S.r;
  const glow = [];
  const torch = (x, y, z, a, k = 12) => { g.at(x, y, z, a, () => P.torch(g, { light: k, range: 12 })); glow.push([x + Math.sin(a) * 0.33, y + 0.45, z + Math.cos(a) * 0.33, 1.3]); };
  const floor = (x0, z0, x1, z1, h = 5) => { g.use('flag', '#6e6a68').quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]); g.use('stone', '#5e5c62').span(x0 - T, h, z0 - T, x1 + T, h + 0.4, z1 + T, { bev: 0 }); };
  const windowWall = (x, z, len, h, ww = 2.4, wh = 2.2, y = 1.2) => g.at(x, 0, z, () => {
    A.wallWith(g, len, h, [{ lx: 0, w: ww, h: y + wh, y }], W); bars(g, ww, wh, y);
    g.use('trim', '#8a868a').box(ww + 0.6, 0.2, 0.9, 0, y - 0.2, -0.25); g.box(ww + 0.6, 0.35, 0.8, 0, y + wh, -0.25);
  });
  const holeWall = (x, len, h, seed, a = -PI / 2) => g.at(x, 0, 0, a, () => {
    g.use('stone', ST).extrude(A.rect(len, h), T, 0, 0, -T / 2, { holes: [jag(seed).map(([px, py]) => [px, Math.max(0.01, py)])], bev: 0 });
  });

  // ------------------------------------------------------------ the cell
  const [x0, z0, x1, z1] = CELL;
  floor(x0, z0, x1, z1);
  windowWall(0, z0, 15.2, 5);
  g.at(x0, 0, 0, PI / 2, () => A.wallWith(g, 12, 5, [], W));
  g.at(0, 0, z1, PI, () => { A.wallWith(g, 15.2, 5, [{ lx: 0, w: 2.6, h: 3.4, kind: 'round' }], W); g.use('trim', '#8a868a').extrude(A.archBand(2.6, 3.4, 0.3, 'round'), 0.8, 0, 0, -0.25); });
  holeWall(x1, 12, 5, 1);
  // ribs and beams
  g.use('wood', '#3e2e24'); for (let x = -5; x <= 5; x += 2.5) g.box(0.3, 0.35, 12, x, 4.65, 0);
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) g.use('stone', '#6a6870').box(1, 5, 1, x, 0, z);
  // shackles on the walls
  for (const x of [-4.5, -3.5, 2.8]) { g.use('iron').box(0.2, 0.2, 0.05, x, 2.4, z0 + 0.03); P.chain(g, [x, 2.45, z0 + 0.08], [x + 0.3, 1.2, z0 + 0.15], 0.1, { s: 0.07 }); }
  const marks = S.art('tally', 256, 240, tally);
  S.atlas.rect(marks, -5.5, 2.2, z1 - 0.02, 1.6, 1.5, PI, { decal: true }); S.atlas.rect(marks, 4.5, 2, z1 - 0.02, 1.4, 1.3, PI, { decal: true }); S.atlas.rect(marks, x1 - 0.02, 2.2, 3.8, 1.4, 1.3, -PI / 2, { decal: true });
  const damp = S.art('damp', 128, 128, stain('15,15,20', 0.5)); for (let i = 0; i < 10; i++) S.stain(damp, r.range(-6, 6), 0, r.range(-5, 5), r.range(1.5, 3.5), r() * 6);
  for (let i = 0; i < 6; i++) S.atlas.rect(damp, r.range(-6, 6), r.range(0.5, 4), z0 + 0.02, 2.5, 3, 0, { decal: true });
  // light through the window, with the bars' shadow painted on the floor
  const patch = S.art('patch', 256, 256, (c, w, h) => { c.fillStyle = 'rgba(255,170,120,.16)'; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) c.fillRect(8 + i * 41, 8 + j * 61, 33, 52); });
  S.atlas.quad(patch, [-1.6, 0.02, -1.2], [2.2, 0.02, -1.2], [1.4, 0.02, -4.8], [-1.2, 0.02, -4.8], { decal: true });
  S.volume({ type: 'shaft', pos: [0, 2.4, -6], to: [0.3, 0, -2.5], radius: 1.2, intensity: 0.8, color: '#ffb090' });
  S.light([0, 2.6, -4.5], { color: '#ffb0a0', intensity: 14, range: 12, priority: 2 });
  S.light([0, 4, 1], { color: '#a0b0e0', intensity: 10, range: 14, priority: 1 });
  torch(-3.2, 2.4, z1, PI, 10); torch(x1, 2.4, -3.8, -PI / 2, 10);

  // odds and ends of a long captivity
  g.at(-5, 0, 5.3, () => { P.barrel(g, { h: 0.8, r: 0.3 }); g.at(0, 0.8, 0, () => P.candles(g, { light: 4 })); });
  g.at(6.4, 0, -2.8, () => P.sack(g, { col: '#8a7a60' })); g.at(-1.5, 0, 0.5, 0.3, () => P.bedroll(g, { col: '#6a5a7a' }));
  g.at(3.5, 0, 5.4, () => { P.crate(g, { s: 0.6 }); g.at(0, 0.6, 0, () => { P.mug(g); g.at(0.15, 0, 0.1, () => P.mug(g)); }); });
  for (const [x, z, a] of [[-6.9, -5.9, 0.8], [6.9, 5.9, -2.3], [6.9, -5.9, -0.8]]) g.at(x, 4.6, z, a, () => { g.use('cloth1', '#b8b8c0'); for (let i = 0; i < 6; i++) { const t = i / 5 * PI / 2; g.tube([[0, 0, 0.6], [Math.cos(t) * 1.2 - 0.6, -Math.sin(t) * 1.2, 0.6]], 0.006, { seg: 3 }); } });
  // door
  const door = S.make(d => { d.at(1.3, 0, 0, () => bars(d, 2.6, 3.1, 0, 0)); d.use('iron', '#3a3634'); d.box(2.6, 0.1, 0.12, 1.3, 0, 0); d.box(2.6, 0.1, 0.12, 1.3, 3, 0); d.box(0.1, 3.1, 0.12, 0.05, 0, 0); d.box(0.1, 3.1, 0.12, 2.55, 0, 0); d.box(0.3, 0.3, 0.16, 2.3, 1.1, 0); });
  const dp = new THREE.Group(); dp.add(door); S.prop('celldoor', dp); dp.userData.set = s => { door.rotation.y = s * 1.7; };

  // corridor
  floor(...CORR, 4); A.shell(g, ...CORR, 4, { ...W, floor: false, ceil: false, skip: 'n' });
  torch(3, 2.2, 10, -PI / 2, 12); torch(-3, 2.2, 13, PI / 2, 8);
  for (const z of [9, 13.5]) g.at(-3, 0, z + (z < 10 ? -0.5 : -2.5), PI / 2, () => { g.use('dark').poly(A.arch(1.8, 2.8, 'round'), 0, 0, 0.02); bars(g, 1.8, 2.4, 0, 0.08); });

  // ------------------------------------------------------------ passage and outside
  floor(...PASS, 4.5);
  g.at(11.3, 0, -3, () => A.wallWith(g, 8, 4.5, [], { ...W, wall: 'rubble' })); g.at(11.3, 0, 3, PI, () => A.wallWith(g, 8, 4.5, [], { ...W, wall: 'rubble' }));
  for (let x = 9; x < 15; x += 2.5) g.use('wood', '#3e2e24').box(0.25, 0.3, 6, x, 4.2, 0);
  torch(11, 2.3, -3, 0, 10);
  holeWall(15, 30, 9, 2);
  // breakable infill
  for (const [id, seed] of [['wall1', 1], ['wall2', 2]]) {
    const ob = S.make(b => {
      b.use('stone', '#847e80').extrude(jag(seed, 0.25), 0.56, 0, 0, 0, { bev: 0 });
      for (let i = 0; i < 18; i++) { const y = (i % 6) * 0.45 + 0.1, x = (((i * 0.618) % 1) - 0.5) * 2.4 * (1 - y / 4); b.use('stone', i % 2 ? '#8a8484' : '#74727a').box(0.6, 0.3, 0.6, x, y, 0, { bev: 0.03 }); }
      b.use('dark'); for (let i = 0; i < 5; i++) b.beam([(i - 2) * 0.1, 1.5, 0.32], [Math.sin(i * 1.3) * 1.1, 1.5 + Math.cos(i * 1.3) * 1.1, 0.32], 0.03, 0.02, { bev: 0 });
    });
    const grp = new THREE.Group(); grp.add(ob); S.prop(id, grp);
    grp.userData.set = s => { ob.position.z = -s * 0.08; ob.rotation.z = Math.sin(s * 40) * 0.01 * s; };
    const rub = S.add(S.make(b => { const J = jag(seed); for (let i = 1; i < J.length - 1; i++) b.use('rubble', '#8a8480').box(0.5, 0.35, 0.75, J[i][0] * 1.06, J[i][1] - 0.1, 0, { rz: i, jit: 0.08 });
      for (let i = 0; i < 22; i++) b.use(i % 2 ? 'brick' : 'rubble', '#7a6a64').box(0.3 + b.r() * 0.4, 0.2 + b.r() * 0.2, 0.3, (b.r() - 0.5) * 4, 0, -b.r() * 3 + 0.8, { ry: b.r() * 3, rz: b.r() * 0.5 }); }), id === 'wall1' ? 7.3 : 15.3, 0, 0, -PI / 2);
    S.tick(() => { rub.visible = !!S.get(id)?.broken; });
  }
  // outer face of the prison and the hillside
  g.use('stone', ST).span(-45, -20, -7.2, 15.6, 0, 20, { bev: 0 }); g.span(-45, 5.4, -7.2, 15.6, 14, 20, { bev: 0 }); g.span(-45, 0, -7.2, -41, 5.4, 20); g.span(-29.4, 0, -7.2, -7.6, 5.4, 20); g.at(-35, 0, -5.6, () => A.wallWith(g, 11.6, 5.4, [{ lx: 0, w: 2, h: 3.6, y: 1.8 }], { ...W, t: 1.6 })); g.at(0, 0, -6.6, () => A.wallWith(g, 15.2, 5.4, [{ lx: 0, w: 2.4, h: 3.4, y: 1.2 }], { ...W, t: 0.6 }));
  A.crenels(g, -45, -7, 15.6, -7, 14); A.crenels(g, 15.3, -15, 15.3, 15, 9);
  A.tower(g, 14, -16, 4, 30, { y: -14, col: ST, roof: 'flat' }); A.tower(g, 14, 16, 4, 28, { y: -14, col: ST, roof: 'flat' });
  g.use('grass', '#4e6a34').with({ uvK: 2 }, () => g.grid(20, 20, (u, v) => { const x = 15 + u * 80, z = -60 + v * 120, d = Math.max(0, x - 30) + Math.max(0, Math.abs(z) - 9); return [x, -d * 0.5 - Math.max(0, d - 2) * 0.2, z]; }, { flip: true }));
  const pines = []; for (let i = 0; i < 26; i++) { const x = r.range(18, 60), z = r.range(-40, 40); if (x < 34 && Math.abs(z) < 10) continue; const d = Math.max(0, x - 30) + Math.max(0, Math.abs(z) - 9); pines.push([x, -d * 0.5 - Math.max(0, d - 2) * 0.2 - 0.5, z, i, r.range(0.9, 1.5)]); }
  forest(S, [tree(S, 'pine', { seed: 3, h: 12 }), tree(S, 'pine', { seed: 8, h: 10 })], pines);
  cover(S, { bounds: [16, -9, 32, 9], n: 1500, size: 0.4, col: '#4a6a2a', col2: '#7a8a3a' });
  for (const [x, z, s] of [[24, -6, 1], [27, 5, 1.4], [19, 6.5, 0.8]]) g.at(x, 0, z, () => P.rock(g, s));
  S.root.add(S.make(f => {
    f.use('matte', '#3e4a3a').with({ flags: 8 }, () => f.quad([-600, -30, 600], [600, -30, 600], [600, -30, -600], [-600, -30, -600]));
    island(f, 5, -130, 60, 40, { y: -30, col: '#4a5a48', col2: '#6a6070' }); farCastle(f, 5, 0, -130, 0.9, { wall: '#e8d0c8', roof: '#5a5a9a' });
    island(f, 150, 0, 60, 40, { y: -30, col: '#4a5a48', col2: '#6a6070', seed: 4 }); farCastle(f, 150, 0, 0, 0.9, { wall: '#e8d0c8', roof: '#5a5a9a', ry: -PI / 2 });
    range(f, { r: 380, depth: 200, h: 110, y: -30, seed: 9, col: '#4a4a68', col2: '#7a6a88' });
  }, { shadow: false }));
  const far = []; for (let i = 0; i < 120; i++) { const a = r() * 6.28, d = r.range(90, 200); far.push([Math.sin(a) * d, -31, Math.cos(a) * d, i, r.range(2, 3.5)]); }
  farTrees(S, far, ['#2e4034', '#3a4a3a', '#34443a'], { r: 3, sy: 1.6, y: 8 });

  // ------------------------------------------------------------ Shrek's cell
  floor(...OGRE); windowWall(-35, -5, 11.2, 5, 2, 1.8, 1.8);
  A.shell(g, ...OGRE, 5, { ...W, floor: false, ceil: false, skip: 'n' });
  g.at(-35, 0, 5, PI, () => A.doorway(g, 0, 2.2, 3, { kind: 'round', mat: 'iron', col: '#4a4444' }));
  for (const x of [-38, -32]) { g.use('iron').box(0.3, 0.3, 0.08, x, 1.5, -4.95); P.chain(g, [x, 1.6, -4.9], [x + (x < -35 ? 1.5 : -1.5), 0.05, -2.5], 0.3, { s: 0.1 }); }
  S.atlas.quad(patch, [-36.4, 0.02, -0.5], [-33, 0.02, -0.5], [-33.8, 0.02, -3.6], [-36, 0.02, -3.6], { decal: true });
  S.volume({ type: 'shaft', pos: [-35, 2.8, -5], to: [-34.7, 0, -1.8], radius: 1, intensity: 0.8, color: '#ffb090' });
  S.light([-35, 3, -3.5], { color: '#ffb0a0', intensity: 14, range: 11, priority: 2 }); S.light([-33, 3.5, 2], { color: '#90a0d0', intensity: 6, range: 10 });

  for (const it of LAYOUT.items) g.at(it.x, 0, it.z, it.yaw, () => {
    switch (it.kind) {
      case 'bunk': g.use('wood', '#4a3a2c'); for (const x of [-1.05, 1.05]) for (const z of [-0.5, 0.5]) g.box(0.1, 2.1, 0.1, x, 0, z); for (const y of [0.4, 1.5]) { g.use('worn').box(2.2, 0.08, 1.05, 0, y, 0); g.use('canvas', '#6a6a50').box(2, 0.14, 0.9, 0, y + 0.08, 0, { bev: 0.05 }); g.use('cloth1', '#a89a80').box(0.4, 0.1, 0.6, -0.75, y + 0.2, 0, { bev: 0.04 }); } break;
      case 'slab': g.use('stone', '#8a868a').box(2.6, 0.6, 1.1); g.use('velvet', '#5a3a6a').box(2.4, 0.1, 1, 0, 0.6, 0, { bev: 0.04 }); break;
      case 'stool': P.stool(g); break;
      case 'bucket': P.bucket(g); break;
      case 'crate': P.crate(g); break;
      case 'straw': g.use('hay').blob(1.1, 0, 0, 0, { sy: 0.25, det: 2, amp: 0.4 }); break;
      case 'rubble': for (let i = 0; i < 6; i++) g.at(Math.sin(i * 2) * 0.5, 0, Math.cos(i * 2) * 0.4, () => P.rock(g, 0.3, { det: 1 })); break;
    }
  });
  halos(S, glow, { k: 0.4 });
  motes(S, { center: [0, 2.5, -2], size: [10, 5, 8], n: 90, col: '#ffd0b0', vel: [0.03, -0.02, 0.02], r: 0.018, sway: 0.5, k: 0.8 });
  S.emit('drip', { pos: [5.5, 4.6, 4.5] });
  S.light([22, 5, 2], { color: '#ffc0a0', intensity: 30, range: 18, priority: 1 });
  S.wear(['straw', 'crack', 'stain', 'puddle', 'moss', 'grime'], [-6, -5, 6, 5], 14); S.wear(['crack', 'cobweb', 'moss', 'dust'], [8.5, -2, 14, 2], 6); S.wear(['straw', 'crack', 'stain'], [-39, -4, -31, 4], 7); S.wear(['stain', 'crack'], [-2, 8, 2, 15], 4);
  for (const [x, z, yaw] of [[-3, -5.98, 0], [-5, 5.98, Math.PI], [4, 5.98, Math.PI], [11, 2.98, Math.PI], [-32, -4.98, 0]]) S.decal(x === -3 || x === -32 ? 'tally' : 'drip', [x, 2.2, z], { normal: [Math.sin(yaw), 0, Math.cos(yaw)], size: 1.4 });
  return S.done({ ao: { bounds: [-42, -1, -8, 17, 7, 17], cell: 0.4 } });
}
