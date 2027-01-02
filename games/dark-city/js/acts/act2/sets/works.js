// The memory works: assembly lines where keepsakes are made, and the rotunda where Dr. Schreber compounds lives.
import * as THREE from '../../../vendor/three.js';
import { scene, seg, lin, inOut, outBack } from '../lib/scene.js';
import { T } from '../lib/tuning.js';
import { block, span } from '../lib/plan.js';
import { underPalette, ranks, CYAN, PALE } from '../lib/under.js';
import { gallery } from '../lib/room.js';
import { SEC, girder, bar, blade, q3, c3, polar, gear, pipe, valve, truss, railing, chain, cable, studs, circle, cog, ringPath, arc2, archway, books, sheets, TAU, PI } from '../lib/parts.js';
import { loadFonts, fill, text, lin as grad, rad, disc, ring, blotches, aged, scrawl, columns, spiral, speckle, vignette } from '../lib/paint.js';
import { N, S as SOUTH, E, W, held } from '../../../sets/common.js';
import { rng, clamp, damp, lerp, smooth } from '../../../core/util.js';

// hall and rotunda
const HX = 10, HZ0 = -1, HZ1 = 24, HH = 9;
const LX = 6, LZ0 = 1, LZ1 = 22;      // the two lines
const RZ = -11, RR = 9;               // the rotunda
const BZ = -15.2, BT = 0.98;          // the doctor's bench
const BENCHES = [['albums', -3.1, 17], ['letters', 3.1, 11.5], ['wallets', -3.1, 6]];
const VIALS = [0x50e0a0, 0xe0b060, 0xd06070, 0x60a0e0];

export default base => ({
  ...base,
  mats: ['alienMetal', 'iron', 'brass', 'steel', 'leather'],
  props: ['glassware', 'vials', 'doctorBag', 'teddy'],
  env: { ground: 0, probe: [0, 2, -10], wear: 0.6 },
  lookOpts: { fog: 0.012, fogMax: 0.8, haze: 0.7, exposure: 1.15, lampCast: 0.85, fill: [0.03, 0.09, 0.09], rim: [0.05, 0.18, 0.18] },
  build(k, o) {
    k.world.ground = 0;
    k.area(-HX, RZ - RR, HX, HZ1);
    k.bounds = [-12, 0, RZ - RR - 3, 12, 16, HZ1 + 1];
    // the lines and their workers fill both flanks
    for (const s of [-1, 1]) { span(k, s * (LX - 1.9), 0, LZ0 - 1, s * (HX + 1), 1.2, LZ1 + 1, { cam: false }); span(k, s * HX, 0, HZ0, s * (HX + 1), HH, HZ1, { cam: true }); span(k, s * 2.6, 0, HZ0 - 2.5, s * HX, HH, HZ0 + 0.6, { cam: true }); }
    span(k, -HX, 0, HZ1, HX, HH, HZ1 + 1, { cam: true });
    for (const s of [-1, 1]) span(k, s * 2.6, 0, -4, s * 3.2, 5, HZ0, { cam: true });
    span(k, -HX, HH, HZ0, HX, HH + 1, HZ1, { cam: true, walk: false });
    for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.3) continue; const [x, , z] = polar(a, RR + 0.4, 0, 0, RZ); block(k, x, 0, z, 2.2, 8, 0.8, { yaw: a, cam: true }); }

    BENCHES.forEach(([n, x, z], i) => {
      const s = Math.sign(x);
      block(k, x, 0, z, 1.0, 0.95, 2.4);
      k.thing(n, { at: [x, 0.95, z], yaw: s < 0 ? E : W, lift: 0.15, size: 0.8 });
      k.mark(n + 'F', x - s * 1.2, z, s < 0 ? W : E);
    });
    for (let i = 0; i < 5; i++) k.mark('w' + i, (i % 2 ? 1 : -1) * (LX - 1.25), 3.5 + i * 4.2, i % 2 ? E : W);

    // the bench: a crescent open toward the south
    block(k, 0, 0, BZ, 4.4, BT, 1.1);
    for (const s of [-1, 1]) block(k, s * 2.6, 0, BZ + 0.9, 1.6, BT, 1.0, { yaw: -s * 0.9 });
    VIALS.forEach((c, i) => k.thing('vial' + i, { at: [vialX(i), BT, BZ + 0.25], lift: 0.15, size: 0.2 }));
    k.thing('mix', { at: [0, BT, BZ - 0.2], lift: 0.45, size: 0.4 });
    k.thing('lines', { at: [0, 0, 12], v: 1 });
    k.thing('hang', { at: [0, 0, RZ], v: 0 });
    held(k, 'secret', 'syringe', 1.75, BT + 0.04, BZ + 0.3, 1.2, { s: 1.6 });
    k.item('bag', 'doctorBag', -1.75, BT, BZ + 0.2, 0.3);

    k.mark('start', 0, 21.5, N); k.mark('line', -3.6, 13, W);
    k.mark('bench', 0, BZ + 1.15, N); k.mark('guard', 4.2, BZ + 3.2, -2.2);
    k.mark('bookIn', 0, 0, N); k.mark('confront', 0, RZ + 1.6, N); k.mark('docC', 0, RZ - 1.2, SOUTH);
    k.shot('wide', [1.5, 4.0, 23], [-1.5, 0.8, 6], { to: [1.0, 3.4, 18], dur: 8, fov: 60 });
    k.shot('bench', [1.5, 2.0, BZ + 2.3], [0, 1.35, BZ - 0.1], { fov: 45 });
    k.shot('main', [0, 3, RZ + 7], [0, 2, BZ], { fov: 55 });
    scene(k, draw);
  },
});
// Vials stand either side of the mixing vessel.
const vialX = i => [-1.15, -0.7, 0.7, 1.15][i];

async function draw(S) {
  const b = S.b, r = S.r, g = S.g;
  const [, , A] = await Promise.all([underPalette(S), loadFonts(), S.load({ grate_c: ['grate_c', { repeat: 1 }], grate_e: ['grate_e', { repeat: 1 }], grate_n: ['grate_n', { linear: 1, repeat: 1 }], web: ['web', { repeat: 1 }] })]);
  S.def('grate', S.paint(A.grate_c, { normal: A.grate_n, lit: 0.8, litMap: A.grate_e, litColor: CYAN, rough: 0.45, metal: 0.6, kind: 'metal' }));
  if (A.web) S.def('web', S.paint(A.web, { cut: 0.5, side: THREE.DoubleSide, rough: 0.5, metal: 0.7, kind: 'metal' })); else S.def('web', S.getMat('dark'));
  S.palette({ stuff: ['matte', 0xffffff, { rough: 0.6 }], hide: ['leather', 0x8a7060], glass: 'glass', rubber: 'rubber', chrome: 'chrome', top: ['steel', 0x2a3234, { seam: false, rough: 0.45, grime: 0.5 }] });

  const sep = { filter: 'sepia(.8) contrast(1.1)' };
  const defs = {};
  ['portrait#0', 'portrait#1', 'portrait#3', 'portrait#4', 'portrait#6', 'couple', 'pictures/slideFamily.webp', 'pictures/slideBoy.webp', 'pictures/slideMother.webp', 'pictures/slideBoat.webp', 'pictures/beach2.webp', 'portrait#7'].forEach((p, i) => {
    defs['p' + i] = [160, 200, [p, { ...sep, over: (x, w, h) => { x.strokeStyle = '#e8e0cc'; x.lineWidth = 12; x.strokeRect(0, 0, w, h); } }]];
  });
  for (let i = 0; i < 3; i++) defs['l' + i] = [160, 200, (x, w, h, r) => { aged(x, w, h, r, ['#e0d4b8', '#e4cfc8', '#d0d8d8'][i]); text(x, ['Dearest,', 'My darling,', 'Beloved,'][i], 16, 26, 18, { font: 'serif', italic: true, color: '#223', align: 'left', weight: '' }); scrawl(x, 16, 40, w - 32, h - 60, r, { gap: 13 }); }];
  defs.env = [200, 120, (x, w, h, r) => { aged(x, w, h, r, '#d8c8a0'); fill(x, '#8a2a20', w - 44, 10, 32, 38); scrawl(x, 50, 40, 110, 60, r, { gap: 16 }); ring(x, w - 60, 34, 18, 'rgba(30,30,30,.5)', 2); }];
  defs.id = [200, 128, (x, w, h, r) => { aged(x, w, h, r, '#c8d0c0'); fill(x, '#345', 0, 0, w, 26); text(x, 'IDENTIFICATION', w / 2, 14, 16, { color: '#eee' }); fill(x, '#666', 12, 38, 56, 74); disc(x, 40, 66, 14, '#bbb'); fill(x, '#bbb', 20, 84, 40, 28); columns(x, 80, 42, 110, 70, r, { n: 1, gap: 12 }); }];
  defs.cover = [160, 200, (x, w, h, r) => { fill(x, '#4a1c16', 0, 0, w, h); blotches(x, w, h, r, 20, '0,0,0', 0.3); x.strokeStyle = '#c8a050'; x.lineWidth = 3; x.strokeRect(12, 12, w - 24, h - 24); text(x, 'Memories', w / 2, h * 0.4, 28, { font: 'serif', italic: true, color: '#d8b060' }); x.lineWidth = 2; spiral(x, w / 2, h * 0.65, 22, 3); }];
  defs.page = [320, 220, (x, w, h, r) => { fill(x, '#1c1a18', 0, 0, w, h); fill(x, '#000', w / 2 - 3, 0, 6, h); for (const [px, py] of [[30, 30], [40, 120], [185, 40], [200, 125]]) { for (const [dx, dy] of [[0, 0], [100, 0], [0, 70], [100, 70]]) fill(x, '#ddd', px + dx - 4, py + dy - 4, 8, 8); } }];
  defs.label = [256, 64, (x, w, h, r) => { aged(x, w, h, r); text(x, 'GOODWIN, J.', w / 2, 24, 26, { font: 'type', color: '#222' }); text(x, 'No. 4471  ·  11.58', w / 2, 48, 16, { font: 'type', color: '#822' }); }];
  defs.list = [160, 220, (x, w, h, r) => { aged(x, w, h, r); text(x, 'ORDER', w / 2, 20, 20, { font: 'type', color: '#222' }); ['ALBUMS  12', 'DIARIES  9', 'LETTERS 17', 'WALLETS 26', 'LOCKETS  8', 'MEDALS   4'].forEach((s, i) => text(x, s, 16, 52 + i * 26, 16, { font: 'type', color: '#333', align: 'left' })); }];
  const P = await gallery(S, defs, { mat: { side: THREE.DoubleSide } });

  const drive = { k: 1, t: 0 };
  S.on(dt => { drive.k = damp(drive.k, g.things.lines.v, 1.5, dt); drive.t += dt * drive.k; });

  hall(S, b, P, drive);
  lines(S, b, P, drive);
  for (const [n] of BENCHES) inspect(S, b, P, n);
  rotunda(S, b, drive);
  bench(S, b, P, drive);

  // Mr. Book turns the doctor over in the air
  const hang = g.things.hang, hv = new THREE.Vector3();
  S.on(() => {
    const f = g.me && S.stage.figs.get(g.me.id)?.fig; if (!f) return;
    const a = hang.v * PI, c = 1.0, root = f.root;
    root.rotation.order = 'YXZ'; root.rotation.z = a;
    if (a > 0.001) { // pivot about the middle of the body
      const off = new THREE.Vector3(Math.sin(a) * c, c - Math.cos(a) * c, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.me.yaw);
      root.position.x += off.x; root.position.y += off.y; root.position.z += off.z;
      root.updateMatrixWorld(true); if (f.bone) { f.bone('head', hv); hang.head = [hv.x, hv.y, hv.z]; }
    } else hang.head = null;
  });
  S.faceLight({ color: 0x90f0f0, i: 2.5, range: 5 });
}

// ---------------------------------------------------------------- the hall
function hall(S, b, P, drive) {
  const r = S.r;
  b.use('plate'); b.grey(0.8); b.quad([-HX, 0, HZ1], [HX, 0, HZ1], [HX, 0, HZ0], [-HX, 0, HZ0], { uv: [0, 0, 20, 25] }); b.grey(1);
  b.use('grate'); b.quad([-1.1, 0.015, HZ1 - 1], [1.1, 0.015, HZ1 - 1], [1.1, 0.015, HZ0 - 2], [-1.1, 0.015, HZ0 - 2], { uv: [0, 0, 1.5, 18] });
  b.use('iron'); for (const s of [-1, 1]) b.box(s * 1.2, 0, (HZ0 + HZ1) / 2 - 1.5, 0.2, 0.04, HZ1 - HZ0 + 1, { skip: 'b' });
  // vaulted shell
  const vault = t => { const a = t * PI; return [Math.cos(a) * (HX + 0.5), 4 + Math.sin(a) * (HH - 3)]; };
  b.use('stone');
  b.grid(20, 8, (u, v) => { const [x, y] = vault(u); return [x, y, HZ0 - 1 + v * (HZ1 - HZ0 + 2), 0.6 + 0.4 * Math.sin(u * PI), u * 30, v * 27]; }, { flip: true });
  for (const s of [-1, 1]) b.wallf(s * (HX + 0.5), s > 0 ? HZ0 - 1 : HZ1 + 1, s * (HX + 0.5), s > 0 ? HZ1 + 1 : HZ0 - 1, 0, 4.1);
  // ribs
  for (let z = HZ0 + 1; z <= HZ1; z += 4) {
    b.use('iron');
    const path = [[HX + 0.2, 0, z], ...Array.from({ length: 17 }, (_, i) => { const [x, y] = vault(i / 16); return [x * 0.97, y - 0.15, z]; }), [-HX - 0.2, 0, z]];
    girder(b, path, 0.5, 0.7, { up: (i, p) => [-p[0], 3 - p[1], 0] });
    b.use('bronze'); for (const s of [-1, 1]) blade(b, q3([s * (HX - 0.2), 2.5, z], [s * (HX - 1), 6, z], [s * 5, 8.6, z], 8), 0.25, 0.6, { up: [-s, -0.5, 0], scale: [1.2, 0.3] });
    b.glow(CYAN, 1.6); for (const s of [-1, 1]) b.box(s * (HX - 0.25), 1.5, z, 0.08, 1.6, 0.2, { bev: 0 });
  }
  // end walls
  b.use('stone');
  const outline = [[-HX - 1, 0], [HX + 1, 0], [HX + 1, 12], [-HX - 1, 12]];
  b.at(0, 0, HZ0, 0, () => b.extrude(outline, 0.5, -0.5, { holes: [archway(5.2, 3.8, 1.4, 12, 0, 0.001)], back: false }));
  b.at(0, 0, HZ1, PI, () => b.extrude(outline, 0.5, -0.5, { back: false }));
  b.use('iron'); b.at(0, 0, HZ0 + 0.1, 0, () => bar(b, archway(5.6, 4.1, 1.6, 14).slice(1).concat([archway(5.6, 4.1, 1.6, 14)[0]]).map(p => [p[0], p[1], 0]), 0.5, 0.6, { up: [0, 0, 1] }));
  // passage to the rotunda
  b.use('plate'); b.flat(0, 0.005, HZ0 - 1.5, 6, 4);
  b.use('dark'); b.grid(20, 1, (u, v) => { const q = u < 0.15 ? [2.7, u / 0.15 * 2.45] : u > 0.85 ? [-2.7, (1 - u) / 0.15 * 2.45] : [Math.cos((u - 0.15) / 0.7 * PI) * 2.7, 2.45 + Math.sin((u - 0.15) / 0.7 * PI) * 1.45]; return [q[0], q[1], HZ0 - 3.5 + v * 3.5, 1, u * 12, v * 3.5]; }, { flip: true });
  // great doors at the south end
  b.at(0, 0, HZ1 - 0.05, PI, () => {
    b.use('dark'); b.extrude(archway(4, 5, 2, 12), 0.2, 0);
    b.use('bronze'); bar(b, archway(4.3, 5.2, 2.15, 12).slice(1).concat([[-2.15, 0]]).map(p => [p[0], p[1], 0.2]), 0.3, 0.4, { up: [0, 0, 1] });
    b.at(0, 2.6, 0.25, 0, () => gear(b, 1.2, 0.15));
    b.glow(CYAN, 2); b.box(0, 0, 0.22, 0.05, 4.9, 0.02, { bev: 0 });
  });
  // pipes and ducts along the crown
  b.use('copper'); for (const x of [-2.5, 2.5]) pipe(b, [[x, 8.6, HZ0], [x, 8.6, HZ1]], 0.18, { every: 3 });
  b.use('iron'); pipe(b, [[0, 9.3, HZ0], [0, 9.3, HZ1]], 0.4, { every: 4 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) pipe(b, [[s * (HX - 0.1 - i * 0.25), 3.2 + i * 0.3, HZ0], [s * (HX - 0.1 - i * 0.25), 3.2 + i * 0.3, HZ1]], 0.08, { every: 5 });

  // drying lines of photographs strung over the aisle
  for (let i = 0; i < 6; i++) {
    const z = 2.5 + i * 3.6, a = [-4.2, 4.6 + (i % 2) * 0.5, z], c = [4.2, 4.4 + (i % 2) * 0.5, z + 1.2];
    b.use('rubber'); cable(b, a, c, 0.6, 0.008);
    b.use(P.mat);
    for (let j = 1; j < 16; j++) { if (r() < 0.2) continue; const t = j / 16, x = lerp(a[0], c[0], t), y = lerp(a[1], c[1], t) - 2.4 * t * (1 - t), zz = lerp(a[2], c[2], t); b.at(x, y - 0.17, zz, (r() - 0.5) * 0.8, () => b.face(0, 0, 0, 0.24, 0.3, { uv: P.uv('p' + r.int(0, 11)) }), 0, (r() - 0.5) * 0.2); }
  }
  // shelving of finished lives along the walls
  for (const s of [-1, 1]) for (let z = HZ0 + 3; z < HZ1 - 1; z += 4) b.at(s * (HX + 0.3), 0, z, -s * PI / 2, () => {
    b.use('dark'); for (let j = 0; j < 5; j++) b.box(0, 0.4 + j * 0.55, 0.25, 3.2, 0.04, 0.5, { bev: 0 });
    for (const e of [-1.6, 1.6]) b.box(e, 0, 0.25, 0.06, 3, 0.5, { bev: 0 });
    if (S.lv > 0) { b.use('stuff'); for (let j = 0; j < 5; j++) books(b, 0, 0.44 + j * 0.55, 0.28, 3.0, r, { h: 0.36, d: 0.3, gaps: 0.1 }); }
  });
  // overhead carrier: trays of keepsakes circling under the vault
  const loop = t => { const L = 18, R = 3.2, per = 2 * L + TAU * R; let d = (((t % 1) + 1) % 1) * per; if (d < L) return [R, 3 + d, 0]; d -= L; if (d < PI * R) { const a = d / R; return [Math.cos(a) * R, 3 + L + Math.sin(a) * R, -a]; } d -= PI * R; if (d < L) return [-R, 3 + L - d, PI]; d -= L; const a = PI + d / R; return [Math.cos(a) * R, 3 + Math.sin(a) * R, -a]; };
  b.use('iron'); b.tube(Array.from({ length: 60 }, (_, i) => { const [x, z] = loop(i / 60); return [x, 6.6, z]; }), 0.06, { closed: true, n: 5 });
  for (let i = 0; i < 10; i++) { const [x, z] = loop(i / 10); b.cyl(x, 6.6, z, 0.02, 3.5, { n: 4, open: true }); }
  const nT = S.tier(6, 10, 16);
  const trays = S.many(q => { q.use('dark'); q.cyl(0, 0, 0, 0.015, 0.8, { n: 4, open: true }); q.box(0, -0.05, 0, 0.5, 0.05, 0.7, { bev: 0 }); q.use('hide'); q.box(0, 0, 0, 0.36, 0.2, 0.5, { bev: 0 }); q.box(0.03, 0.2, 0, 0.3, 0.1, 0.4, { bev: 0 }); }, Array.from({ length: nT }, () => [0, 0, 0]));
  const M = new THREE.Matrix4();
  for (const m of trays) m.frustumCulled = false;
  S.on(() => { for (let i = 0; i < nT; i++) { const [x, z, a] = loop(i / nT + drive.t * 0.012); M.makeRotationY(a).setPosition(x, 5.8, z); for (const m of trays) m.setMatrixAt(i, M); } for (const m of trays) m.instanceMatrix.needsUpdate = true; });

  for (let i = 0; i < 12; i++) S.decal(r.pick(['oil', 'grime', 'papers', 'stain']), r.range(-4, 4), 0.02, r.range(0, 23), r.range(1, 2.5));
  S.light(0, 6, 6, { color: CYAN, intensity: 60, range: 16 }); S.light(0, 6, 17, { color: CYAN, intensity: 60, range: 16 });
  S.light(0, 3, HZ0 - 1, { color: CYAN, intensity: 15, range: 8, min: 1 });
  for (const z of [5, 13, 20]) S.shaft([0, 9.5, z], { dir: [0.15, -1, 0.1], length: 10, radius: 2.2, radius0: 0.8, color: CYAN, intensity: 0.12 });
  S.emit('motes', 0, 4, 12, { size: [16, 7, 22], rate: 0.7 });
}

// ---------------------------------------------------------------- assembly lines
function worker(b) {
  const coat = [0.03, 0.035, 0.04], skin = [0.55, 0.6, 0.58];
  b.use('worker'); b.col = coat;
  b.grid(10, 6, (u, v) => { const a = u * TAU, K = [0.24, 0.22, 0.19, 0.2, 0.24, 0.22, 0.08][Math.round(v * 6)], lean = v * v * 0.22; return [Math.sin(a) * K, v * 1.45, Math.cos(a) * K * 0.65 + lean, 1, u, v]; }, { wrap: true });
  for (const s of [-1, 1]) { b.tube([[s * 0.22, 1.36, 0.18], [s * 0.27, 1.08, 0.3], [s * 0.14, 1.02, 0.58]], 0.05, { n: 5 }); }
  b.col = skin;
  for (const s of [-1, 1]) b.ball(s * 0.13, 1.01, 0.63, 0.04, { rows: 2, n: 5, sz: 1.4 });
  b.at(0, 1.42, 0.24, 0, () => b.lathe(0, 0, 0, [[0.05, 0, 0.6], [0.055, 0.05, 0.7], [0.085, 0.09], [0.1, 0.17], [0.1, 0.24], [0.075, 0.3], [0, 0.33]], { n: 8, sz: 1.18, crease: 1.5 }), 0.6);
  b.col = [0.04, 0.04, 0.04]; for (const s of [-1, 1]) b.at(s * 0.038, 1.53, 0.43, 0, () => b.face(0, 0, 0, 0.035, 0.022), 0.6);
}
function lines(S, b, P, drive) {
  const L = LZ1 - LZ0, zc = (LZ0 + LZ1) / 2, Y = 0.92;
  const beltT = S.tex(64, 128, (x, w, h) => { fill(x, '#15191a', 0, 0, w, h); for (let i = 0; i < 4; i++) { fill(x, '#2a3234', 0, i * 32, w, 4); fill(x, '#08090a', 0, i * 32 + 28, w, 4); } }, { repeat: true });
  S.def('belt', S.paint(beltT, { rough: 0.6, metal: 0.3 }));
  const crew = [];
  const real = [0, 1, 2, 3].map(i => S.k.marks['w' + i].p);
  for (const s of [-1, 1]) {
    const x = s * LX;
    // frame
    b.use('dark'); b.box(x, 0.55, zc, 1.0, 0.3, L);
    for (let z = LZ0 + 0.5; z < LZ1; z += 2.5) for (const e of [-0.45, 0.45]) b.box(x + e, 0, z, 0.1, 0.6, 0.1, { bev: 0 });
    b.use('belt'); b.quad([x - 0.4, Y, LZ1], [x + 0.4, Y, LZ1], [x + 0.4, Y, LZ0], [x - 0.4, Y, LZ0], { uv: [0, 0, 1, L] });
    b.use('iron'); for (const e of [-1, 1]) { b.box(x + e * 0.47, Y - 0.1, zc, 0.1, 0.16, L); b.box(x + e * 0.75, Y - 0.06, zc, 0.5, 0.05, L); }
    // lit channel down the middle, as in a light table
    b.glow(CYAN, 0.8); for (const e of [-1, 1]) b.box(x + e * 0.47, Y + 0.06, zc, 0.03, 0.01, L, { bev: 0 });
    b.use('grate'); for (const e of [-1, 1]) for (let z = LZ0 + 1; z < LZ1 - 1; z += 2.2) b.flat(x + e * 0.75, Y - 0.005, z, 0.36, 1.2, { uv: [0, 0, 0.5, 1.5] });
    // hoods swallowing each end
    for (const [z, d] of [[LZ0, -1], [LZ1, 1]]) {
      b.use('iron'); b.box(x, 0, z + d * 0.6, 2.2, 2.6, 1.6, { bev: 0.08 }); b.use('black'); b.box(x, Y - 0.05, z - d * 0.21, 1.1, 0.8, 0.02, { bev: 0 });
      b.use('bronze'); b.box(x, Y + 0.78, z - d * 0.22, 1.4, 0.12, 0.08);
      b.use('copper'); pipe(b, [[x, 2.6, z + d * 0.6], [x, 6, z + d * 0.6], [x + s * 3, 7.5, z + d * 0.6]], 0.2);
    }
    // overhead gantry with lamps
    b.use('iron'); b.box(x, 3.1, zc, 0.3, 0.3, L);
    for (let z = LZ0 + 1.5; z < LZ1; z += 3) {
      b.use('dark'); b.cyl(x, 2.5, z, 0.015, 0.6, { n: 4, open: true }); b.lathe(x, 2.3, z, [[0.3, 0], [0.1, 0.2], [0, 0.22]], { n: 12 });
      b.glow(PALE, 1.6); b.disc(x, 2.31, z, 0.22, 12, -1);
      S.halo(x, 2.25, z, 0.7, CYAN, 0.25);
    }
    for (let z = LZ0 + 3; z < LZ1; z += 5) S.light(x, 2.2, z, { color: 0x80f0f0, intensity: 9, range: 6, min: (z - LZ0) % 10 > 5 ? 2 : 0 });
    // presses that stamp each keepsake
    for (const z of [LZ0 + 6, LZ0 + 15]) {
      b.use('iron'); for (const e of [-1, 1]) { b.box(x + e * 0.62, 0, z, 0.16, 2.6, 0.3); } b.box(x, 2.4, z, 1.5, 0.4, 0.5, { bev: 0.05 });
      b.use('bronze'); b.cyl(x, 2.8, z, 0.2, 0.5, { n: 12 });
      const head = S.part(q => { q.use('steel'); q.cyl(0, 0.2, 0, 0.07, 1.4, { n: 8 }); q.use('bronze'); q.box(0, 0, 0, 0.6, 0.22, 0.45, { bev: 0.03 }); }, { at: [x, 1.6, z] });
      const ph = z * 0.37 + s; let was = 0;
      S.on(() => {
        const t = ((drive.t + ph) / T.pressEverySec) % 1, d = t < 0.12 ? (t / 0.12) ** 2 : t < 0.25 ? 1 : 1 - smooth((t - 0.25) / 0.5);
        head.position.y = 1.75 - d * 0.68;
        if (d >= 1 && was < 1 && drive.k > 0.5) { S.burst('steamPuff', [x, 1.3, z], { scale: 0.5 }); if (S.R.camera.position.distanceTo(head.position) < 14) S.sfx('thud', [x, 1, z], 0.25); }
        was = d;
      });
    }
    for (let z = LZ0 + 1.2; z < LZ1 - 0.8; z += 1.15) {
      if (Math.abs(z - LZ0 - 6) < 0.7 || Math.abs(z - LZ0 - 15) < 0.7) continue;
      crew.push([x + s * 1.3, 0, z, -s * PI / 2]);
      if (!real.some(p => Math.abs(p[0] - (x - s * 1.25)) < 0.5 && Math.abs(p[2] - z) < 1.3) && S.r() < 0.7) crew.push([x - s * 1.3, 0, z + 0.3, s * PI / 2]);
    }
  }
  // keepsakes riding the belts
  const kinds = [
    q => { q.use('hide'); q.box(0, 0, 0, 0.3, 0.07, 0.38, { bev: 0.01 }); q.use(P.mat); q.flat(0, 0.072, 0, 0.26, 0.33, { uv: P.uv('cover') }); },
    q => { q.use('stuff'); q.tint(0x8a8070); q.box(0, 0, 0, 0.26, 0.08, 0.16, { bev: 0 }); q.use(P.mat); q.flat(0, 0.082, 0, 0.26, 0.16, { uv: P.uv('env') }); },
    q => { q.use('dark'); q.box(0, 0, 0, 0.4, 0.03, 0.3, { bev: 0 }); q.use(P.mat); q.flat(-0.09, 0.032, 0, 0.16, 0.2, { uv: P.uv('p1') }); q.flat(0.1, 0.032, 0, 0.16, 0.2, { uv: P.uv('p5') }); },
    q => { q.use('hide'); for (let i = 0; i < 3; i++) q.box(-0.12 + i * 0.12, 0, 0, 0.1, 0.03, 0.13, { bev: 0 }); q.use('bronze'); q.cyl(0, 0.03, 0, 0.04, 0.015, { n: 10 }); },
    q => { q.use('stuff'); q.tint(0x6a4a2a); q.ball(0, 0.1, 0, 0.1, { rows: 4 }); q.ball(0, 0.24, 0, 0.07, { rows: 4 }); for (const e of [-1, 1]) q.ball(e * 0.05, 0.3, 0, 0.025, { rows: 2, n: 5 }); },
  ];
  const per = S.tier(3, 5, 8), M = new THREE.Matrix4();
  const fleets = kinds.map((k, i) => ({ i, ms: S.many(k, Array.from({ length: per * 2 }, () => [0, 0, 0])) }));
  for (const f of fleets) for (const m of f.ms) m.frustumCulled = false;
  S.on(() => {
    beltT.offset.y = -((drive.t * T.beltMps) % 1);
    for (const f of fleets) {
      for (let j = 0; j < per * 2; j++) {
        const s = j % 2 ? 1 : -1, n = Math.floor(j / 2), d = ((n * 5 + f.i) / (per * 5) * L + drive.t * T.beltMps) % L;
        M.makeRotationY((n * 7 + f.i) % 3 * 0.3 - 0.3).setPosition(s * LX, Y, LZ1 - d);
        for (const m of f.ms) m.setMatrixAt(j, M);
      }
      for (const m of f.ms) m.instanceMatrix.needsUpdate = true;
    }
  });

  // the workforce
  const u = { uW: { value: 0 }, uGlow: { value: new THREE.Color(CYAN).multiplyScalar(0.3) } };
  S.def('worker', S.ext(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, vertexColors: true }), 'worker', {
    u, vp: 'uniform float uW; varying float vSkin;',
    v: `{ vec3 ip = instanceMatrix[3].xyz; float ph = dot(ip, vec3(1.7, 0.3, 2.3)); vSkin = color.r;
      float arm = smoothstep(0.3, 0.6, position.z) * step(position.y, 1.3); float sd = sign(position.x);
      transformed.y += arm * (0.03 + 0.03 * sin(uW * 7.0 + ph + sd * 1.5)); transformed.x += arm * 0.04 * sin(uW * 3.1 + ph * 2.0 + sd);
      transformed.z += arm * 0.04 * cos(uW * 4.3 + ph + sd * 2.0);
      float hd = smoothstep(1.3, 1.7, position.y); transformed.x += hd * 0.03 * sin(uW * 0.8 + ph); transformed.y += hd * 0.015 * sin(uW * 1.7 + ph); }`,
    fp: 'uniform vec3 uGlow; varying float vSkin;',
    emit: 'totalEmissiveRadiance += uGlow * diffuseColor.rgb * (vSkin > 0.2 ? 0.35 : 0.6) * clamp(0.7 - gWN.y, 0.2, 1.0);',
  }, { own: true, shadow: false }));
  const keep = S.tier(0.3, 0.6, 1);
  const ms = S.many(worker, crew.filter((_, i) => (i * 0.618) % 1 < keep).map(c => [c[0], c[1], c[2], c[3] + (S.r() - 0.5) * 0.3, 0.95 + S.r() * 0.1]), { shadow: S.lv > 2 });
  for (const m of ms) m.userData.noBake = true;
  S.on(() => { u.uW.value = drive.t * S.motion; });
}

// ---------------------------------------------------------------- inspection benches
function inspect(S, b, P, n) {
  const th = S.thing(n), r = S.r, [x, y, z] = th.pos;
  b.at(x, 0, z, th.yaw, () => {
    b.use('top'); b.box(0, y - 0.06, 0, 2.4, 0.06, 1.0);
    b.use('iron'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 1.1, 0, sz * 0.42, 0.07, y - 0.06, 0.07);
    b.box(0, 0.25, 0, 2.2, 0.04, 0.8); b.box(0, y, -0.48, 2.4, 0.5, 0.04);
    b.use('hide'); for (let i = 0; i < 5; i++) b.box(-0.8 + i * 0.4, 0.29, 0, 0.32, 0.15 + r() * 0.2, 0.45, { yaw: r() - 0.5 });
    // lamp on an arm
    b.use('bronze'); b.tube([[0.9, y, -0.45], [0.9, y + 0.9, -0.45], [0.5, y + 1.15, -0.1]], 0.015, { bend: 0.1 });
    b.lathe(0.5, y + 1.0, -0.1, [[0.16, 0], [0.05, 0.14], [0, 0.15]], { n: 12 });
    b.glow(0xffe0b0, 4); b.disc(0.5, y + 1.01, -0.1, 0.13, 10, -1);
    b.use(P.mat); b.face(-0.7, y + 0.27, -0.455, 0.3, 0.4, { uv: P.uv('list') });
    b.push(0, y, 0);
    const flatPic = (k, px, py, pz, w, h, a) => { b.use(P.mat); b.at(px, py, pz, a, () => b.flat(0, 0, 0, w, h, { uv: P.uv(k) })); };
    if (n === 'albums') {
      for (let i = 0; i < 4; i++) { const px = -0.95 + (i % 2) * 0.4 + (i > 1 ? 1.5 : 0); let h = 0; for (let j = 0; j < 3 + (i % 3); j++) { b.use('stuff'); b.tint(r.pick([0x4a1a14, 0x1a3a2a, 0x1e2440, 0x4a3a20])); const t = 0.04 + r() * 0.03; b.box(px, h, -0.1, 0.3, t, 0.38, { yaw: (r() - 0.5) * 0.3 }); h += t; } b.grey(1); flatPic('cover', px, h + 0.002, -0.1, 0.28, 0.35, 0); }
      // one lies open
      b.use('hide'); b.box(0, 0, 0.08, 0.7, 0.02, 0.48);
      flatPic('page', 0, 0.022, 0.08, 0.66, 0.45, 0);
      [[-0.17, -0.03, 6], [-0.15, 0.17, 3], [0.16, -0.02, 8], [0.17, 0.18, 7]].forEach(([px, pz, k], i) => flatPic('p' + k, px, 0.025 + i * 0.001, pz, 0.2, 0.15, (i - 1.5) * 0.06));
    } else if (n === 'letters') {
      for (let i = 0; i < 7; i++) { const px = -1 + i * 0.33, pz = -0.25 + (i % 2) * 0.05, h = 0.06 + r() * 0.1; b.use('stuff'); b.tint(0xa89c80); b.box(px, 0, pz, 0.24, h, 0.14); b.tint(0x8a1a1a); b.box(px, -0.001, pz, 0.02, h + 0.004, 0.145, { bev: 0 }); b.grey(1); flatPic('env', px, h + 0.004, pz, 0.23, 0.135, 0); }
      for (let i = 0; i < 9; i++) flatPic('l' + (i % 3), -0.8 + i * 0.2 + r() * 0.05, 0.004 + i * 0.002, 0.15 + (r() - 0.5) * 0.15, 0.21, 0.27, (r() - 0.5) * 0.9);
      b.use('dark'); b.lathe(0.95, 0, 0.25, [[0.05, 0], [0.05, 0.05], [0.02, 0.07], [0, 0.07]], { n: 10 }); b.use('bronze'); b.rod([0.95, 0.05, 0.25], [1.02, 0.25, 0.2], 0.006);
    } else {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const px = -0.95 + i * 0.3, pz = -0.25 + j * 0.2; b.use('stuff'); b.tint(r.pick([0x7a4428, 0x4a3428, 0x9a6038]));
        for (let k = 0; k < 2 + ((i + j) % 3); k++) b.box(px, k * 0.025, pz, 0.2, 0.024, 0.12, { yaw: (r() - 0.5) * 0.2 });
      }
      b.grey(1);
      // an open wallet with its papers laid out
      b.use('hide'); b.box(0.55, 0, 0.1, 0.44, 0.012, 0.2);
      flatPic('id', 0.45, 0.014, 0.1, 0.18, 0.115, 0.03); flatPic('p2', 0.66, 0.014, 0.1, 0.12, 0.15, -0.05);
      for (let i = 0; i < 6; i++) flatPic(i % 2 ? 'id' : 'p' + (i + 1), -0.9 + i * 0.22, 0.004 + i * 0.001, 0.25, i % 2 ? 0.18 : 0.12, i % 2 ? 0.115 : 0.15, (r() - 0.5) * 0.6);
      b.use('bronze'); for (let i = 0; i < 10; i++) b.cyl(0.6 + r() * 0.4, 0, -0.3 + r() * 0.2, 0.015, 0.004 + (i % 3) * 0.004, { n: 8 });
      flatPic('p4', 1.0, 0.005, 0.2, 0.12, 0.15, 0.4);
    }
    b.pop();
  });
  const lp = [x + Math.cos(th.yaw) * 0.5 - Math.sin(th.yaw) * 0.1, y + 0.9, z - Math.sin(th.yaw) * 0.5 - Math.cos(th.yaw) * 0.1];
  S.light(lp[0], lp[1], lp[2], { color: 0xffd8a0, intensity: 3.5, range: 4, cast: false });
}

// ---------------------------------------------------------------- the rotunda
function rotunda(S, b, drive) {
  const r = S.r, gap = 0.36, a0 = gap, a1 = TAU - gap;
  const at = (a, rr, y, fn) => b.at(Math.sin(a) * rr, y, RZ + Math.cos(a) * rr, a + PI, fn);
  b.use('plate'); b.grey(0.45); b.disc(0, 0.004, RZ, RR + 1, 48); b.grey(1);
  // rings in the floor
  b.use('grate');
  for (let i = 0; i < 16; i++) { const s0 = i / 16 * TAU + 0.03, s1 = (i + 1) / 16 * TAU - 0.03; b.grid(4, 1, (u, v) => { const a = lerp(s0, s1, u), rr = lerp(7.6, 6.4, v); return [Math.sin(a) * rr, 0.015, RZ + Math.cos(a) * rr, 1, u * 2, v]; }, { flip: true }); }
  b.use('bronze'); for (const rr of [2.2, 4.2, 6.3, 7.7]) b.lathe(0, 0, RZ, [[rr + 0.06, 0], [rr + 0.04, 0.025], [rr - 0.04, 0.025], [rr - 0.06, 0]], { n: 64 });

  // three receding tiers of wall, each banded with louvred light
  const tiers = [[RR, 0, 4.2], [RR + 1.6, 4.2, 8.4], [RR + 3.2, 8.4, 13]];
  const n = 20;
  tiers.forEach(([R, y0, y1], ti) => {
    const s0 = ti ? 0 : a0, s1 = ti ? TAU : a1;
    b.use('dark'); b.lathe(0, 0, RZ, [[R + 0.3, y0], [R + 0.3, y1]], { a0: s0, a1: s1, n: 48, inside: true });
    if (ti) { b.use('iron'); b.lathe(0, 0, RZ, [[R - 1.6, y0 - 0.3], [R - 1.6, y0 + 0.1], [R + 0.3, y0 + 0.1]], { n: 48 }); b.lathe(0, 0, RZ, [[R - 1.6, y0 - 0.3], [R - 1.4, y0 - 0.3]].reverse(), { n: 48 }); railing(b, ringPath(R - 1.5, y0 + 0.1, 0, TAU, 48, 0, RZ), 1.0, { gap: 1.5 }); }
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * TAU, w = TAU * R / n;
      if (!ti && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < gap + 0.1) continue;
      at(a, R + 0.2, y0, () => {
        b.use('iron'); b.box(w / 2, 0, 0.1, 0.3, y1 - y0, 0.5);
        const back = !ti && Math.abs(a - PI) < 1.0; // behind the bench: the archive
        if (back) { archive(S, b, w - 0.4, 3.6, r); return; }
        // louvres
        const ly = ti ? 1.3 : 1.5, lh = 1.5, lw = w * 0.62;
        b.use('black'); b.box(0, ly - 0.1, 0.05, lw + 0.2, lh + 0.2, 0.1, { bev: 0 });
        b.glow(CYAN, (i * 7 + ti * 3) % 5 === 0 ? 0.3 : 1.0 + ((i * 13) % 4) * 0.15);
        for (let j = 0; j < 5; j++) b.box(0, ly + j * 0.3 + 0.05, 0.11, lw, 0.17, 0.02, { bev: 0 });
        b.use('steel'); for (let j = 0; j <= 5; j++) b.box(0, ly + j * 0.3, 0.16, lw + 0.1, 0.03, 0.14, { rx: 0.5, bev: 0 });
        if (!ti) { b.use('plate'); b.box(0, 0, 0.3, w - 0.4, 1.0, 0.6); b.glow(PALE, 1.2); for (let j = 0; j < 6; j++) b.box(-0.8 + j * 0.32, 1.0, 0.4, 0.12, 0.02, 0.12, { bev: 0 }); }
      });
    }
  });
  b.use('iron'); b.lathe(0, 0, RZ, [[RR - 0.1, 3.9], [RR - 0.1, 4.3], [RR + 0.4, 4.3]], { n: 48, inside: false });
  b.lathe(0, 0, RZ, [[RR + 0.4, 3.9], [RR - 0.1, 3.9]], { n: 48 });
  // ribs climbing to the oculus
  for (let i = 0; i < 10; i++) {
    const a = (i + 0.5) / 10 * TAU;
    b.use('iron');
    blade(b, c3(polar(a, RR + 3.2, 12, 0, RZ), polar(a, RR + 2, 17, 0, RZ), polar(a, 5, 18, 0, RZ), polar(a, 2.5, 17, 0, RZ), 12), 0.5, 1.0, { up: (j, p) => [-p[0], 8 - p[1], RZ - p[2]], scale: [1.2, 0.5] });
    if (i % 2) { b.use('rubber'); cable(b, polar(a, RR + 1.5, 8.4, 0, RZ), polar(a + 0.6, 2.5, 15, 0, RZ), 2.5, 0.05); }
  }
  b.use('stone'); b.lathe(0, 0, RZ, [[RR + 3.6, 12.5], [RR + 2, 17], [6, 19.5], [2.6, 19.5]], { n: 40, inside: true });
  b.glow(CYAN, 1.5); b.disc(0, 19.4, RZ, 2.6, 24, -1);
  // a slow carousel of specimen drums under the oculus
  const car = S.part(q => {
    q.use('bronze'); q.torus(0, 0, 0, 3.2, 0.12, { n: 40 }); q.torus(0, 1.2, 0, 2.4, 0.08, { n: 32 });
    for (let i = 0; i < 12; i++) q.ring(i / 12 * TAU, 3.2, 0, () => { q.use('iron'); q.cyl(0, -1.4, 0, 0.03, 1.4, { n: 4 }); q.cyl(0, -1.5, 0, 0.22, 0.1, { n: 10, bottom: true }); q.cyl(0, -2.5, 0, 0.22, 0.1, { n: 10, bottom: true }); q.glow(i % 4 ? CYAN : 0xffc070, 1.3); q.cyl(0, -2.4, 0, 0.16, 0.9, { n: 10, open: true }); q.use('iron'); q.rod([0, 0, 0], [0, 1.2, -0.8], 0.03); });
    q.use('iron'); q.cyl(0, 0, 0, 0.3, 8, { n: 10, bottom: true }); for (let i = 0; i < 6; i++) q.ring(i / 6 * TAU, 0, 0, () => q.rod([0, 1.5, 0], [0, 1.2, 2.4], 0.05));
  }, { at: [0, 11.5, RZ], shadow: false });
  S.spin(car, 'y', 0.08, () => 0.3 + drive.k);

  // watchers on the gallery
  const watch = []; for (let i = 0; i < 26; i++) { const a = 0.8 + i / 26 * 4.7 + r() * 0.1; if (r() < 0.4) continue; watch.push([...polar(a, RR + 0.6, 4.3, 0, RZ), a + PI, 1]); }
  ranks(S, watch.map(w => w.slice(0, 4)), { k: 0.6 });

  // light
  S.light(0, 14, RZ, { target: [0, 0, RZ], color: 0x90f0f0, intensity: 260, range: 24, angle: 0.32, penumbra: 0.7, shadow: true, priority: 2, vol: 0.3 });
  S.shaft([0, 19, RZ], { dir: [0, -1, 0], length: 19, radius: 3.5, radius0: 2.2, color: CYAN, intensity: 0.1 });
  for (let i = 0; i < 6; i++) { const a = 0.9 + i * 0.9; if (Math.abs(a - PI) < 0.8) continue; const p = polar(a, RR - 1.2, 2.3, 0, RZ); S.light(p[0], p[1], p[2], { color: CYAN, intensity: 12, range: 8, min: i % 2 ? 2 : 0 }); }
  for (const a of [1.6, 4.7]) { const p = polar(a, RR + 1, 6.5, 0, RZ); S.light(p[0], p[1], p[2], { color: CYAN, intensity: 60, range: 16, min: 1 }); }
  S.emit('mist', 0, 0.3, RZ, { size: [14, 0.6, 14], rate: 0.3, min: 1 });
  S.emit('steam', 6.5, 0, RZ + 3, { size: 1, rate: 0.4, min: 2 });
}

// Shelves of catalogued memories.
function archive(S, b, w, h, r) {
  b.use('black'); b.box(0, 0, 0.05, w, h + 0.3, 0.1, { bev: 0 });
  const rows = 14, cols = S.tier(10, 18, 28);
  const cols3 = [0x58e6e0, 0x58e6e0, 0x58e6e0, 0x70f0d0, 0x40b0e0, 0x58e6e0, 0x58e6e0, 0xe0b060];
  for (let j = 0; j < rows; j++) {
    const y = 0.4 + j * (h - 0.3) / rows;
    b.use('bronze'); b.box(0, y - 0.03, 0.2, w, 0.03, 0.25, { bev: 0 });
    for (let i = 0; i < cols; i++) {
      if (r() < 0.08) continue;
      b.glow(r.pick(cols3), 0.15 + r() ** 2 * 0.9);
      const x = -w / 2 + (i + 0.5) * w / cols, hh = 0.12 + r() * 0.03;
      b.box(x, y, 0.22, (w / cols) * 0.45, hh, 0.04, { bev: 0, skip: 'kb' });
    }
  }
  b.grey(1);
}

// ---------------------------------------------------------------- the doctor's bench
function bench(S, b, P, drive) {
  const r = S.r;
  // crescent top
  const arc = (R, a0, a1, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [Math.sin(a) * R, BZ + 3.2 - Math.cos(a) * R]; });
  const outer = arc(3.8, -1.05, 1.05), inner = arc(2.65, 1.05, -1.05);
  b.use('top'); b.prism([...outer, ...inner], BT - 0.07, 0.07, { back: true, bev: 0.02 });
  b.use('dark'); b.prism([...arc(3.7, -1.03, 1.03), ...arc(3.2, 1.03, -1.03)], 0, BT - 0.07);
  b.use('bronze'); b.tube(arc(2.65, -1.05, 1.05).map(p => [p[0], BT - 0.03, p[1]]), 0.025);
  // a band of round lamps along the back, as a backboard
  b.use('iron'); b.prism([...arc(3.85, -1.05, 1.05), ...arc(3.75, 1.05, -1.05)], BT, 0.75);
  for (let i = 0; i < 26; i++) { const a = lerp(-1.0, 1.0, i / 25); if (Math.abs(a) < 0.2) continue; b.at(Math.sin(a) * 3.74, BT + 0.5, BZ + 3.2 - Math.cos(a) * 3.74, -a, () => { b.glow(CYAN, 0.6 + (i % 3) * 0.2); b.medal(0, 0, 0.01, 0.06, 12); }); }
  // racks of test tubes
  const rack = (a, n) => b.at(Math.sin(a) * 3.3, BT, BZ + 3.2 - Math.cos(a) * 3.3, -a, () => {
    b.use('chrome'); b.box(0, 0, 0, n * 0.07 + 0.06, 0.02, 0.12); b.box(0, 0.14, 0, n * 0.07 + 0.06, 0.015, 0.12); for (const s of [-1, 1]) b.box(s * (n * 0.035 + 0.02), 0, 0, 0.015, 0.16, 0.1, { bev: 0 });
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.07; b.glow(r.pick([0x58e6e0, 0x70ffb0, 0x60c0ff, 0xffc060]), 1.6); b.cyl(x, 0.03, 0, 0.018, 0.06 + r() * 0.1, { n: 6 }); if (S.hi) { b.use('glass'); b.cyl(x, 0.03, 0, 0.022, 0.22, { n: 8, open: true }); } }
  });
  rack(-0.75, 8); rack(0.72, 8); rack(0.95, 5); rack(-0.42, 6);
  S.prop('glassware', -2.55, BT, BZ + 1.0, 0.9, { s: 1.1 }); S.prop('vials', 2.6, BT, BZ + 1.1, -0.9, { variant: 'case', s: 1.4 });
  b.use(P.mat); b.at(1.35, BT + 0.004, BZ + 0.35, -0.3, () => b.flat(0, 0, 0, 0.22, 0.3, { uv: P.uv('list') }));
  b.at(-1.3, BT + 0.004, BZ + 0.4, 0.2, () => b.flat(0, 0, 0, 0.2, 0.05, { uv: P.uv('label') }));
  // syringes laid in a row
  for (let i = 0; i < 4; i++) S.held('syringe', 1.0 + i * 0.09, BT + 0.02, BZ + 0.42, 0.1, { s: 1.2 });

  // the still: a glass retort in a brass cradle, fed by curling tubes
  const mz = BZ - 0.2, my = BT + 0.5;
  b.use('bronze'); b.lathe(0, BT, mz, [[0.3, 0], [0.3, 0.04], [0.1, 0.1], [0.06, 0.2], [0.2, 0.26], [0.22, 0.28]], { n: 20 });
  for (let i = 0; i < 4; i++) b.at(0, 0, mz, i / 4 * TAU + 0.78, () => b.tube(q3([0.2, BT + 0.27, 0], [0.42, my, 0], [0.08, my + 0.3, 0], 8), 0.012));
  b.torus(0, my + 0.3, mz, 0.08, 0.02, { n: 16 });
  b.use('glass'); b.ball(0, my, mz, 0.27, { rows: 12, n: 24 }); b.cyl(0, my + 0.24, mz, 0.06, 0.5, { n: 12, open: true });
  // condenser coil rising into the dark
  b.use('copper'); const coil = []; for (let i = 0; i <= 80; i++) { const t = i / 80; coil.push([Math.sin(t * 40) * 0.16, my + 0.8 + t * 1.2, mz + Math.cos(t * 40) * 0.16]); } b.tube(coil, 0.018, { n: 5 });
  pipe(b, [[0, my + 2, mz], [0, 6, mz], [0, 8, mz - 2], [0, 8.5, RZ - RR]], 0.05);
  b.use('rubber'); for (const s of [-1, 1]) { cable(b, [s * 0.1, my + 0.75, mz], [s * 2.2, BT + 0.75, BZ + 0.4], 0.5, 0.015); cable(b, [s * 0.15, my + 1.5, mz], [s * 3, 4.2, BZ - 3], 1.2, 0.03); }
  // gauges
  for (const s of [-1, 1]) b.at(s * 0.45, my + 0.9, mz, 0, () => { b.use('bronze'); b.rod([-s * 0.3, 0, 0], [0, 0, 0], 0.015); b.rod([0, 0, -0.03], [0, 0, 0.03], 0.1, { n: 16, bottom: true }); b.glow(PALE, 1); b.medal(0, 0, 0.032, 0.08, 16); b.use('black'); b.box(0, 0, 0.035, 0.01, 0.07, 0.004, { rz: s, bev: 0 }); });

  // the mixture itself
  const mixU = { uC: { value: new THREE.Color(0x204040) }, uC2: { value: new THREE.Color(0x406060) }, uK: { value: 0.3 }, uT: S.uT ||= { value: 0 } };
  const fluid = new THREE.ShaderMaterial({ uniforms: mixU,
    vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC, uC2; uniform float uK, uT; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vec3 p = vP * 9.0; float a = atan(p.z, p.x) + p.y * 1.5 - uT * 1.2; float s = sin(a * 3.0 + sin(p.y * 3.0 + uT) * 1.5) * 0.5 + 0.5; s = s * 0.7 + 0.3 * sin(p.x * 4.0 + p.z * 3.0 + uT * 2.0);
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(mix(uC, uC2, smoothstep(0.3, 0.8, s)) * uK * (0.6 + f), 1.0); }` });
  S.own.push(fluid);
  const core = S.mesh(new THREE.SphereGeometry(0.24, 24, 16), fluid, [0, my, mz]);
  const mixL = S.light(0, my + 0.1, mz + 0.5, { color: 0x60c0c0, intensity: 6, range: 6, cast: false, dynamic: true });
  const mixTh = S.thing('mix');
  let lvl = mixTh.v; const cA = new THREE.Color(), cB = new THREE.Color();
  const stops = [[0x1a5050, 0x2a8080], [VIALS[0], 0x208060], [VIALS[1], VIALS[0]], [VIALS[2], VIALS[1]]];
  S.on((dt, t) => {
    lvl = dt ? damp(lvl, mixTh.v, 2.5, dt) : mixTh.v;
    const i = lvl < 0.2 ? 0 : lvl < 0.55 ? 1 : lvl < 0.85 ? 2 : 3;
    cA.set(stops[i][0]); cB.set(stops[i][1]);
    mixU.uC.value.lerp(cA, dt ? Math.min(1, dt * 3) : 1); mixU.uC2.value.lerp(cB, dt ? Math.min(1, dt * 3) : 1);
    mixU.uK.value = 0.35 + lvl * 0.7 + Math.sin(t * 3) * 0.06 * lvl;
    core.scale.setScalar(0.45 + lvl * 0.55); core.position.y = my - (1 - core.scale.x) * 0.2;
    mixL.obj.color?.copy(mixU.uC.value); mixL.k(0.2 + lvl * 1.3);
  });

  // four measures, each lifted over the neck and poured
  VIALS.forEach((c, i) => {
    const x0 = vialX(i), z0 = BZ + 0.25;
    b.use('bronze'); b.lathe(x0, BT, z0, [[0.07, 0], [0.07, 0.03], [0.05, 0.04]], { n: 12 });
    const g = S.group([x0, BT + 0.03, z0]);
    const m = S.glowMat(c, 1.3);
    const liq = S.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 10).translate(0, 0.11, 0), m, null, g);
    S.part(q => { q.use('glass'); q.lathe(0, 0, 0, [[0.04, 0], [0.042, 0.24], [0.02, 0.28], [0.02, 0.32]], { n: 12 }); q.use('bronze'); q.cyl(0, 0.31, 0, 0.025, 0.04, { n: 8 }); q.cyl(0, 0, 0, 0.045, 0.015, { n: 10 }); }, { parent: g, shadow: false });
    const stream = S.mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.6, 6).translate(0, -0.3, 0), m, [0, my + 0.95, mz]); stream.visible = false;
    const side = Math.sign(x0);
    S.bind('vial' + i, v => {
      const go = inOut(lin(v, 0, 0.3)) * (1 - inOut(lin(v, 0.75, 1))), tip = inOut(lin(v, 0.25, 0.4)) * (1 - inOut(lin(v, 0.65, 0.78)));
      g.position.set(lerp(x0, side * 0.28, go), lerp(BT + 0.03, my + 0.85, go) + Math.sin(go * PI) * 0.2, lerp(z0, mz, go));
      g.rotation.z = side * tip * 2.0;
      liq.scale.y = Math.max(0.05, 1 - lin(v, 0.38, 0.68));
      stream.visible = v > 0.38 && v < 0.68;
    });
  });

  S.light(0.8, 4.5, BZ + 1.8, { target: [0, 1, BZ], color: 0xb0ffff, intensity: 40, range: 9, angle: 0.6, shadow: S.lv > 2, priority: 2 });
  S.light(0, 2.2, BZ - 2.2, { color: 0x80f0e0, intensity: 10, range: 8 });
  S.light(0, 1.6, BZ + 0.6, { color: CYAN, intensity: 2, range: 3, min: 1 });
  S.emit('bubbles', 0, my, mz, { size: 0.3, min: 2 });
}
