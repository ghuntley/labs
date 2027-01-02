// The Strangers' amphitheatre beneath the city.
import * as THREE from '../../../vendor/three.js';
import { scene, seg, lin, inOut, outCubic } from '../lib/scene.js';
import { T } from '../lib/tuning.js';
import { underPalette, ranks, greatClock, engine, drum, rib, CYAN, PALE } from '../lib/under.js';
import { SEC, girder, bar, blade, q3, c3, polar, gear, pipe, truss, railing, chain, cable, chunk, rubble, circle, cog, ringPath, arc2, archway, studs, TAU, PI } from '../lib/parts.js';
import { N, S as SOUTH, E, W, held } from '../../../sets/common.js';
import { solid } from '../../../core/world.js';
import { rng, damp, clamp, smooth } from '../../../core/util.js';

const CZ = -4;            // centre of the dais
const FZ = 1;             // centre of the arena floor
const FR = 18;            // radius of the arena floor
const CLOCK = [0, 15, -25], CR = 6.5;
const ENG = [-21, 0, -9];
const LEVER = [7, 0, -12];

// Bays of tiered seating around the arena: [from, to] in yaw about the floor centre.
const BAYS = [[0.16, 0.95], [1.08, 1.85], [1.98, 2.5], [-0.95, -0.16], [-1.62, -1.08]];
const TIERS = 7, TD = 1.15, TH = 0.62, T0 = 1.4;

export default base => ({
  ...base,
  mats: ['alienStone', 'alienMetal', 'iron', 'brass', 'steel', 'rock'],
  props: ['slab', 'podium'],
  env: { ground: 0, fogBase: -6, probe: [0, 4, 2], wear: 0.7 },
  lookOpts: { fog: 0.011, fogH: 0.02, fogCol: [0.003, 0.022, 0.022], fogMax: 0.9, haze: 0.6, vol: 0.8, exposure: 1.15, rim: [0.05, 0.2, 0.2], fill: [0.03, 0.09, 0.09] },
  build(k, o) {
    k.world.ground = 0;
    if (o.ruin) k.vary({ lookOpts: { fog: 0.014, fogH: 0.03, fogCol: [0.022, 0.024, 0.02], fogMax: 0.9, haze: 0.5, vol: 0.8, amb: [0.1, 0.12, 0.1], gnd: [0.07, 0.055, 0.035], envTint: [0.9, 1, 0.85], lampCast: 0.2, coolCast: 0.3, lampCol: [1, 0.75, 0.45], coolCol: [0.6, 0.9, 0.9],
      shadow: [0.9, 1.05, 1.0], mid: [1.08, 1.05, 0.92], high: [1.08, 1.02, 0.92], rim: [0.14, 0.13, 0.1], fill: [0.08, 0.075, 0.06], exposure: 1.2, meter: 0.014 } });

    // ---- collision
    k.area(-FR, FZ - FR, FR, FZ + FR);
    k.bounds = [-30, -4, -30, 30, 40, 30];
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, [x, , z] = polar(a, FR + 0.5, 0, 0, FZ); k.block(x, 0, z, 4.6, 6, 1, { yaw: a, cam: false }); }
    // the dais, a disc made of turned squares
    for (let i = 0; i < 4; i++) k.world.add(solid(0, 0, CZ, 9.6, 0.3, 4.2, { yaw: i * PI / 4, cam: false }));
    k.world.add(solid(0, 0, CZ, 7.4, 0.3, 7.4, { cam: false }));
    k.block(LEVER[0], 0, LEVER[2], 1.1, 1.2, 1.1); k.block(LEVER[0] + 0.43, 0, LEVER[2] - 0.79, 1.9, 3.2, 0.5, { yaw: -0.5 });

    // ---- things
    k.thing('clock', { at: CLOCK, v: o.open ? 1 : 0, size: 7 });
    k.thing('lever', { at: LEVER, yaw: -0.5, lift: 1.1, size: 0.8 });
    if (o.engine !== false) k.thing('engine', { at: ENG, v: o.still ? 0 : 0.6, lift: 6, size: 5, solid: [9, 30, 9] });
    k.thing('slab', { at: [0, 0.3, CZ], lift: 1, size: 1, show: !!o.slab, solid: o.slab ? [0.9, 0.9, 2.1] : undefined, solidWhen: 'off' });
    k.thing('podium', { at: [0, 0.3, -8], yaw: SOUTH, lift: 0.6, size: 0.6, show: !o.table && !o.ruin });
    k.thing('ranks', { at: [0, 0, 0], v: 0 });      // the assembly bows as one
    k.thing('dais', { at: [0, 0, CZ], v: o.ruin ? 0.25 : 1 }); // light under the floor
    if (o.table) { k.block(0, 0.3, -3, 4.4, 0.7, 4.4); k.thing('model', { at: [0, 1.0, -3], lift: 0.5, size: 2 }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.4; k.thing('col' + i, { at: [Math.sin(a) * 10, 0, 6 + Math.cos(a) * 6], solid: [1.2, 6, 1.2], lift: 3, size: 1.5, show: !!o.arena, turn: [0, 0, (i % 2 ? 1 : -1) * 1.4] }); }
    if (o.slab) held(k, 'dose', 'syringe', 0.9, 1.5, -4.6, 0.4, { s: 2, show: false });
    if (o.knife) held(k, 'blade', 'knife', 0, 1.5, 0, 0, { s: 2.5, show: false });

    // ---- marks
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 1.3 - PI * 0.65; k.mark('r' + i, Math.sin(a) * 7.5, CZ + Math.cos(a) * 7.5, a + PI); }
    k.mark('book', 0, -8.9, SOUTH, 0.3); k.mark('bookF', 0, -7, SOUTH, 0.3); k.mark('slabTop', 0, CZ, SOUTH, 1.25); k.mark('bySlab', 1.3, CZ, W, 0.3); k.mark('bySlab2', -1.3, -3.6, E, 0.3); k.mark('foot', 0, -1.8, N, 0.3);
    k.mark('start', 0, 12, N); k.mark('mid', 0, 5, N); k.mark('hand', 3, 1.5, N + 0.6); k.mark('wall', 4.6, 2.4, N + 0.7); k.mark('sleep', 2, 2.6, N + 0.4); k.mark('s1', -3, 1.5, N - 0.6); k.mark('s2', -4.5, 3, N - 0.8);
    k.mark('entry', 8, 14, N + 0.5); k.mark('leverF', 6.45, -11.0, N - 0.5); k.mark('t1', 3.6, -3, W); k.mark('t2', -3.6, -3, E); k.mark('t3', 0, 0.8, N); k.mark('t4', 2.6, 0, N + 0.7);
    k.mark('side', 9, 4, W); k.mark('far', 0, -14, SOUTH);
    k.mark('gate', 0, 17.5, N); k.mark('throne', 0, -15.5, SOUTH);

    // ---- shots
    const [cx, cy, cz] = CLOCK;
    k.shot('main', [8.5, 1.4, 12.5], [-1, 6.5, -10], { to: [7.5, 1.7, 10.8], dur: 8, fov: 60 });
    k.shot('clock', [0, cy - 2, cz + 24], [0, cy, cz], { to: [0, cy - 0.5, cz + 16], dur: 6, fov: 50 });
    k.shot('clockClose', [2.2, cy + 1.5, cz + 9], [0.4, cy + 3.2, cz], { fov: 42 });
    k.shot('vast', [15, 17, 20], [-2, 5, -8], { to: [10, 9, 17], at2: [-1, 5, -8], dur: 8, fov: 62 });
    k.shot('lever', [9.6, 1.2, -9.4], [6.9, 1.6, -11.8], { to: [9.2, 1.3, -9.8], dur: 3, fov: 48, ap: 0.4 });
    k.shot('engine', [-5, 1.5, 5], [ENG[0], 9, ENG[2]], { to: [-7, 7, 3], at2: [ENG[0], 26, ENG[2]], dur: 7, fov: 62 });
    k.shot('over', [0, 9, CZ + 0.1], [0, 0, CZ], { fov: 55 });
    k.shot('table', [3.2, 4.2, 1.8], [0, 1.2, -3], { fov: 50 });
    k.shot('ranks', [0, 3, -8], [0, 9, 20], { to: [0, 4, -4], dur: 8, fov: 60 });
    k.shot('throne', [0, 0.8, 6], [0, 7, -14], { to: [0, 1.2, 3], dur: 8, fov: 60 });

    if (o.ruin) {
      const r = rng(77);
      for (let i = 0; i < 12; i++) { const a = 0.5 + i * 0.52, d = 12.5 + r() * 3.5, x = Math.sin(a) * d, z = FZ + Math.cos(a) * d; if (Math.abs(x) < 4 && z > 0) continue; k.block(x, 0, z, 2, 1.2, 2, { yaw: a }); }
    }
    scene(k, S => draw(S, o));
  },
});

async function draw(S, o) {
  const b = S.b, r = S.r, ruin = !!o.ruin;
  const [, A] = await Promise.all([underPalette(S), S.load({ head: 'head.bin', head_c: 'head_c', head_n: ['head_n', { linear: 1 }], head_m: ['head_m', { linear: 1 }], head_e: 'head_e', dial: 'dial',
    grate_c: ['grate_c', { repeat: 1 }], grate_e: ['grate_e', { repeat: 1 }], grate_n: ['grate_n', { linear: 1, repeat: 1 }], web: ['web', { repeat: 1 }] })]);
  const glowC = ruin ? 0x7fb8b0 : CYAN;
  const grateMat = S.def('grate', S.paint(A.grate_c, { normal: A.grate_n, lit: 2.2, litMap: A.grate_e, litColor: glowC, rough: 0.45, metal: 0.6, kind: 'metal' }));
  const grate2 = S.def('grate2', S.paint(A.grate_c, { normal: A.grate_n, lit: ruin ? 0.2 : 1.3, litMap: A.grate_e, litColor: glowC, rough: 0.45, metal: 0.6, kind: 'metal' }));
  if (A.web) S.def('web', S.paint(A.web, { cut: 0.5, side: THREE.DoubleSide, rough: 0.5, metal: 0.7, kind: 'metal' })); else S.def('web', S.getMat('dark'));

  floor(S, b, o);
  const seats = tiers(S, b, o);
  cavern(S, b, o, seats);
  throne(S, b, o);

  // ---- clock
  const clock = greatClock(S, S.node('clock'), CR, A, { k: ruin ? 0.9 : 0.95 });
  const [cx, cy, cz] = CLOCK;
  const dialL = S.light(cx, cy, cz + 5, { color: 0x8ff5e8, intensity: 500, range: 60, haze: 0.6, priority: 2 });
  const dialS = S.shaft([cx, cy, cz + 1], { target: [0, 0, 4], radius: CR * 0.9, radius0: CR * 0.8, color: 0x8ff5e8, intensity: 0.18 });
  const faceL = S.light(cx - 10, cy - 8, cz + 13, { target: [cx, cy + 1, cz + 2], color: 0xc0d8c8, intensity: 1100, range: 45, angle: 0.5, cast: false, haze: 0, priority: 2 });
  S.light(cx + 11, cy + 8, cz + 8, { target: [cx, cy, cz + 2], color: CYAN, intensity: 500, range: 35, angle: 0.6, haze: 0, min: 1 });
  S.bind('clock', v => { clock.set(v); dialL.k(v); dialS.k(v); faceL.k(1 - v * 0.5); });
  S.cross('clock', 0.05, () => { S.burst('steamPuff', [cx, cy - 6, cz + 2], { scale: 5 }); S.burst('dust', [cx, cy + 6, cz + 2], { scale: 4 }); });

  // ---- engine
  let eng = null;
  if (S.thing('engine')) {
    eng = engine(S, S.node('engine'), 4.6, 46, { thing: S.thing('engine') });
    const [ex, , ez] = ENG;
    // collar of the pit
    b.use('iron'); b.lathe(ex, 0, ez, [[7.2, -0.5], [7.2, 0.6], [6.8, 1.0], [6.0, 1.0], [5.8, 0.6], [5.8, -12]], { n: 48 });
    b.use('bronze'); b.torus(ex, 1.02, ez, 6.4, 0.12, { n: 48 });
    b.glow(glowC, 1.5); b.disc(ex, -11, ez, 5.8, 32);
    const L = S.light(ex + 3, 3, ez + 3, { color: glowC, intensity: 350, range: 40, haze: 0.6 });
    const L2 = S.light(ex + 4, 30, ez + 4, { color: glowC, intensity: 700, range: 50, min: 2 });
    S.on(() => { const k = 0.15 + Math.min(1.8, eng.speed); L.k(k); L2.k(k); });
    S.emit('steam', ex + 5, 0.5, ez + 4, { size: 2, rate: 0.6, min: 2 });
  }
  const speed = () => (eng ? eng.speed : S.g.frozen ? 0 : 0.6);

  // the great drum overhead, to the south
  const D = drum(S, [2, 33, 42], 12, 22, [1.25, 0.45, 0.3], { k: ruin ? 0.3 : 1.6 });
  S.spin(D.body, 'y', 0.05, speed);
  const D2 = drum(S, [40, 30, -6], 9, 18, [0.4, 0, 1.2], { k: ruin ? 0.2 : 0.8 });
  S.spin(D2.body, 'y', -0.07, speed);
  // wheels on the walls
  [[1.45, 16, 5], [-1.3, 20, 4], [2.3, 24, 6], [0.6, 22, 4.5]].slice(0, S.tier(1, 2, 4)).forEach(([a, y, R], i) => {
    const p = polar(a, 31, y, 0, FZ), hold = S.group(p, null, a + PI);
    const w = S.part(q => { q.use(i % 2 ? 'bronze' : 'iron'); gear(q, R, 0.8, { spokes: 6 }); }, { parent: hold, shadow: false });
    S.spin(w, 'z', (i % 2 ? 1 : -1) * 0.6 / R * 2, speed);
    const w2 = S.part(q => { q.use('dark'); gear(q, R * 0.5, 0.7); }, { parent: hold, at: [R * 1.38, R * 0.4, 0.3], shadow: false });
    S.spin(w2, 'z', (i % 2 ? -1 : 1) * 1.2 / R * 2, speed);
  });

  lever(S);
  slab(S, o);
  S.into('podium', q => {
    q.use('iron'); q.lathe(0, 0, 0, [[0.45, 0], [0.42, 0.08], [0.16, 0.25], [0.1, 0.8], [0.3, 1.0], [0.42, 1.08]], { n: 12, sz: 0.7 });
    for (const s of [-1, 1]) blade(q, q3([s * 0.1, 0.1, 0], [s * 0.6, 0.6, 0], [s * 0.4, 1.35, -0.1], 8), 0.06, 0.14, { up: [s, 0, 0], scale: [1, 0.2] });
    q.use('bronze'); q.box(0, 1.08, 0, 0.8, 0.05, 0.5, { rx: -0.3 });
    q.glow(glowC, 1.5); q.at(0, 1.11, 0, 0, () => q.flat(0, 0.03, 0, 0.6, 0.34), -0.3);
  });
  if (o.table) table(S);
  if (o.arena) for (let i = 0; i < 6; i++) {
    S.into('col' + i, q => {
      q.use('stone'); q.lathe(0, 0, 0, [[0.85, 0], [0.85, 0.4], [0.65, 0.6], [0.6, 1], [0.5, 5.2], [0.7, 5.6], [0.75, 6], [0, 6]], { n: 8, crease: 0.3 });
      q.use('iron'); for (const y of [1.2, 3, 4.8]) q.cyl(0, y, 0, 0.64 - y * 0.02, 0.25, { n: 8, bottom: true });
      q.glow(glowC, 1.2); for (let j = 0; j < 4; j++) q.ring(j / 4 * TAU + 0.39, 0.53, 0, () => q.box(0, 1.6, 0, 0.08, 1.2, 0.04, { bev: 0 }));
    });
    S.cross('col' + i, 0.9, th => { S.burst('dust', [th.pos[0] + (i % 2 ? -4 : 4), 0.5, th.pos[2]], { scale: 3 }); S.sfx('crash', th.pos, 0.8); });
  }

  // ---- the assembly
  if (!ruin && !o.arena) {
    // a ring standing on the floor behind the principals
    {
      const rows = o.slab ? 3 : 2, gap = o.slab ? 0.3 : 0.75;
      for (let j = 0; j < rows; j++) {
        const R = (o.slab ? 9.3 : 12.5) + j * 1.1, n = Math.floor(R * 4.6 / 0.85);
        for (let i = 0; i <= n; i++) {
          const a = -2.3 + i / n * 4.6 + (j % 2) * 0.04, x = Math.sin(a) * R, z = CZ + Math.cos(a) * R;
          if (Math.abs(a) < gap || Math.hypot(x - LEVER[0], z - LEVER[2]) < 4.5 || (x > 6 && z < -7) || Math.hypot(x, z - FZ) > FR - 1) continue;
          if (Math.hypot(x - 8, z - 14) < 2.5 || Math.hypot(x - 9, z - 4) < 2 || Math.abs(a - 0.5) < 0.12) continue; // keep the ways in and the main view open
          seats.push([x, 0, z, a + PI]);
        }
      }
    }
    const crowd = ranks(S, seats, { k: 0.55 });
    S.bind('ranks', v => { crowd.u.value = v; });
  }

  // ---- light
  const key = S.light(0, 20, CZ + 3, { target: [0, 0, CZ], color: ruin ? 0xffd8a8 : 0x9ff0ea, intensity: 1400, range: 40, angle: 0.42, penumbra: 0.6, shadow: true, priority: 3, vol: 0.25 });
  S.shaft([0, 34, CZ], { dir: [0, -1, 0], length: 34, radius: 5, radius0: 2.5, color: ruin ? 0xffd8a8 : 0x8fe8e0, intensity: 0.12 });
  const under = S.light(0, 0.6, CZ + 3.5, { color: glowC, intensity: 30, range: 12, haze: 0.5 });
  const under2 = S.light(0, 0.8, 6, { color: glowC, intensity: 40, range: 14, haze: 0.5 });
  S.bind('dais', v => { grateMat.emissiveIntensity = 2.2 * v; under.k(v); under2.k(0.3 + 0.7 * v); });
  // uplight on the tiers
  BAYS.forEach(([a0, a1], i) => { const p = polar((a0 + a1) / 2, FR + 1.5, 2.2, 0, FZ); S.light(p[0], p[1], p[2], { color: glowC, intensity: ruin ? 60 : 160, range: 22, min: i % 2 ? 2 : 0, haze: 0.4 }); });
  S.light(-10, 20, 26, { color: glowC, intensity: 900, range: 50, haze: 0.2, min: 1 });
  S.light(6, 30, 58, { color: glowC, intensity: 3000, range: 60, haze: 0.5, min: 2 });
  S.light(24, 20, -4, { color: glowC, intensity: 800, range: 50, haze: 0.3, min: 2 });
  S.light(LEVER[0] + 2.5, 4.5, LEVER[2] + 1, { target: [LEVER[0], 1.2, LEVER[2]], color: 0xa0f0e8, intensity: 90, range: 10, angle: 0.6, min: 1 });
  S.faceLight({ color: ruin ? 0xffe0c0 : 0x9ff0ea, i: 2.5, up: -0.3, front: 1.6, side: 0.8 });

  S.emit('motes', 0, 6, 0, { size: [30, 12, 30] });
  S.emit('mist', 0, 0.4, 2, { size: [30, 1, 30], rate: 0.35 });
  if (!ruin) { S.emit('steam', -9, 0, -13, { size: 1.5, rate: 0.5, min: 2 }); S.emit('steam', 13, 0, -8, { size: 1.5, rate: 0.5, min: 2 }); }
  if (ruin) wreck(S, b);
  if (o.arena) {
    // the hall comes apart as the duel wears on
    let acc = 0;
    S.on(dt => { const k = S.g.task?.b.k; if (k !== 'duel' && k !== 'clash') return; acc += dt; if (acc > 3.5) { acc = 0; const a = Math.random() * TAU, p = polar(a, 10 + Math.random() * 6, 22, 0, FZ); S.fx.debris({ pos: p, count: 6, kind: 'stone', size: 0.5, spread: 2 }); S.burst('dust', [p[0], 14, p[2]], { scale: 3 }); } });
  }
}

// ---------------------------------------------------------------- floor and dais
function annulus(b, cx, y, cz, r0, r1, a0, a1, o = {}) {
  const n = Math.max(2, Math.ceil((a1 - a0) * r1 / (o.seg || 0.8))), k = o.k || 1, tile = o.tile || 1.5;
  b.grid(n, 1, (u, v) => { const a = a0 + (a1 - a0) * u, r = r1 + (r0 - r1) * v; return [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r, typeof k === 'function' ? k(u, v) : k, a * (r0 + r1) / 2 / tile, r / tile]; }, { flip: true });
}
function floor(S, b, o) {
  // bedrock
  b.use('plate'); b.grey(0.7);
  b.grid(48, 6, (u, v) => { const a = u * TAU, r = 5 + v * (FR + 3 - 5), x = Math.sin(a) * r, z = CZ + Math.cos(a) * r; return [x, -0.02, z, 1, x, z]; }); b.grey(1);
  // dais
  b.use('iron'); b.lathe(0, 0, CZ, [[5.9, -0.05], [5.9, 0.12], [5.7, 0.15], [5.7, 0.27], [5.6, 0.3], [5.2, 0.3]], { n: 64 });
  b.use('plate'); b.disc(0, 0.3, CZ, 1.9, 40);
  b.use('grate');
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; annulus(b, 0, 0.29, CZ, 2.0, 5.15, a + 0.03, a + TAU / 12 - 0.03, { tile: 1.2 }); }
  b.use('bronze'); b.lathe(0, 0.28, CZ, [[2.05, 0], [2.0, 0.04], [1.85, 0.04], [1.85, 0]], { n: 48 }); b.lathe(0, 0.28, CZ, [[5.25, 0], [5.2, 0.04], [5.1, 0.04], [5.1, 0]], { n: 64 });
  b.use('iron'); for (let i = 0; i < 12; i++) b.at(0, 0.26, CZ, i / 12 * TAU, () => b.box(0, 0, 3.6, 0.22, 0.06, 3.2, { skip: 'b' }));
  b.lathe(0, 0.28, CZ, [[3.65, 0], [3.62, 0.035], [3.5, 0.035], [3.47, 0]], { n: 48 });
  // spiral inlay at the heart
  b.use('bronze'); const sp = []; for (let i = 0; i <= 80; i++) { const t = i / 80; sp.push(polar(t * 16, 0.1 + t * 1.6, 0.305, 0, CZ)); }
  b.sweep(sp, [[-0.04, 0], [0.04, 0]].reverse(), { up: [0, 1, 0] });
  // rings of grating across the arena, broken into sectors
  const rings = [[6.3, 8.6, 16], [10.5, 12.5, 24]];
  for (const [r0, r1, n] of rings) {
    b.use('grate2');
    for (let i = 0; i < n; i++) {
      if (o.ruin && (i * 7) % 5 < 2) continue;
      const a = i / n * TAU; annulus(b, 0, 0.012, CZ, r0, r1, a + 0.025, a + TAU / n - 0.025, { k: 0.5 + ((i * 37) % 10) / 20 });
    }
    b.use('iron');
    for (const rr of [r0, r1]) b.lathe(0, -0.02, CZ, [[rr + 0.15, 0], [rr + 0.1, 0.06], [rr - 0.1, 0.06], [rr - 0.15, 0]], { n: 72 });
    for (let i = 0; i < n; i++) b.at(0, -0.02, CZ, i / n * TAU, () => b.box(0, 0, (r0 + r1) / 2, 0.4, 0.06, r1 - r0, { skip: 'b', bev: 0 }));
  }
  // the processional way from the south gate
  b.use('grate'); b.quad([-1.3, 0.02, 19], [1.3, 0.02, 19], [1.3, 0.02, 8.6], [-1.3, 0.02, 8.6], { uv: [0, 0, 2, 7] });
  b.use('iron'); for (const s of [-1, 1]) b.box(s * 1.45, -0.02, 13.8, 0.3, 0.08, 10.6, { skip: 'b' });
  b.use('plate'); b.quad([-1.6, 0.015, CZ - 5.8], [1.6, 0.015, CZ - 5.8], [1.6, 0.015, -18], [-1.6, 0.015, -18], { uv: [0, 0, 3.2, 8] });
  for (let i = 0; i < 14; i++) { const p = polar(S.r() * TAU, 9 + S.r() * 8, 0.03, 0, FZ); S.decal(S.r.pick(['grime', 'stain', 'crack', 'oil']), p[0], 0.03, p[2], 2 + S.r() * 3); }
}

// ---------------------------------------------------------------- tiers
function tiers(S, b, o) {
  const seats = [], r = S.r;
  BAYS.forEach(([a0, a1], bi) => {
    const n = Math.ceil((a1 - a0) * 12);
    // stepped section, from the arena outward
    const prof = [[FR + 0.2, -0.5], [FR + 0.2, T0 - 0.3], [FR, T0 - 0.2], [FR, T0 + 0.5], [FR + 0.25, T0 + 0.5], [FR + 0.3, T0]];
    for (let i = 0; i < TIERS; i++) { const rr = FR + 0.3 + i * TD, y = T0 + i * TH; prof.push([rr + TD, y], [rr + TD, y + TH]); }
    const rEnd = FR + 0.3 + TIERS * TD, yEnd = T0 + TIERS * TH;
    prof.push([rEnd + 1.5, yEnd], [rEnd + 1.5, yEnd + 6], [rEnd + 2.5, yEnd + 6], [rEnd + 2.5, -8]);
    b.use('stone');
    const broken = o.ruin && bi % 2 === 0;
    const spans = broken ? [[a0, a0 + (a1 - a0) * 0.35], [a0 + (a1 - a0) * 0.7, a1]] : [[a0, a1]];
    for (const [s0, s1] of spans) {
      b.lathe(0, 0, FZ, prof, { a0: s0, a1: s1, n: Math.max(3, Math.round(n * (s1 - s0) / (a1 - a0))), inside: true, crease: 0.4 });
      for (const [a, sg] of [[s0, -1], [s1, 1]]) b.at(0, 0, FZ, a - PI / 2, () => b.extrude([...prof, [FR + 0.2, -8]], 0.01, 0, { front: sg < 0, back: sg > 0 }));
    }
    if (broken) { const p = polar((a0 + a1) / 2, FR + 2, 0, 0, FZ); b.use('stone'); rubble(b, p[0], 0, p[2], 5, 30, r, 1.2); }
    else {
      // a line of light along the foot of each tier
      b.glow(o.ruin ? 0xff9040 : CYAN, o.ruin ? 0.4 : 1.3);
      for (let i = 0; i < TIERS; i += S.hi ? 1 : 2) { const rr = FR + 0.3 + (i + 1) * TD - 0.02, y = T0 + i * TH + 0.08; b.lathe(0, 0, FZ, [[rr, y], [rr, y + 0.07]], { a0: a0 + 0.01, a1: a1 - 0.01, n, inside: true }); }
      b.use('bronze'); b.tube(ringPath(FR + 0.12, T0 + 0.55, a0, a1, n, 0, FZ), 0.07, { n: 5 });
      for (let i = 0; i < TIERS; i++) {
        const rr = FR + 0.3 + (i + 0.5) * TD, y = T0 + i * TH, m = Math.floor((a1 - a0) * rr / 0.8);
        for (let j = 0; j < m; j++) { const a = a0 + (j + 0.5 + (i % 2) * 0.3) / (m + 0.3) * (a1 - a0); const p = polar(a, rr, y, 0, FZ); seats.push([p[0], y, p[2], a + PI, i > 2 || S.lo ? 1 : 0]); }
      }
    }
    // fins between bays
    for (const a of [a0 - 0.02, a1 + 0.02]) {
      b.use('iron');
      const P = (rr, y) => polar(a, rr, y, 0, FZ);
      blade(b, c3(P(FR - 0.3, -0.5), P(FR + 1, 6), P(FR + 6, 9), P(rEnd + 2, yEnd + 9), 10), 0.7, 2.2, { up: (i, p) => [-p[0], 0.6, FZ - p[2]], scale: [1.2, 0.5] });
    }
  });
  // the south gate
  b.at(0, 0, FZ + FR + 1, PI, () => {
    b.use('stone');
    b.extrude([[-4, -1], [4, -1], [4, 14], [-4, 14]], 6, -6, { holes: [archway(4, 6.5, 3, 8, 0, 0, true)] });
    b.use('iron');
    for (let i = 0; i < 3; i++) { const pts = archway(4.2 + i * 0.9, 6.7 + i * 0.7, 3.1 + i * 0.4, 8, 0, 0, true).slice(1).concat([[-(4.2 + i * 0.9) / 2, 0]]); bar(b, pts.map(p => [p[0], p[1], 0.2 + i * 0.25]), 0.35, 0.4); }
    b.glow(o.ruin ? 0xffc890 : CYAN, o.ruin ? 1.2 : 0.22); b.face(0, 3.5, -5.8, 5, 7);
  });
  S.light(0, 3, FZ + FR + 4, { color: o.ruin ? 0xffc890 : CYAN, intensity: 80, range: 16, min: 1 });
  return seats;
}

// ---------------------------------------------------------------- the cavern beyond
function cavern(S, b, o, seats) {
  const r = S.r, H = 80;
  // abyss and outer wall
  b.use('rock');
  b.grid(S.tier(24, 40, 64), S.tier(6, 10, 16), (u, v) => {
    const a = u * TAU, y = -30 + v * (H + 30), w = Math.sin(a * 5 + v * 7) * 3 + Math.sin(a * 11 - v * 13) * 1.5 + Math.sin(a * 23 + v * 31) * 0.6;
    const R = 52 + w - Math.max(0, v - 0.6) * 70 + (Math.abs(Math.sin(a / 2)) > 0.9 ? 8 : 0);
    return [Math.sin(a) * R, y, FZ + Math.cos(a) * R, 0.6 + 0.4 * Math.sin(a * 7 + v * 9) ** 2, a * 50, y];
  }, { flip: true, wrap: true });
  // the drum the arena stands on
  b.use('stone'); b.lathe(0, -30, FZ, [[FR + 6, 0], [FR + 3, 20], [FR + 1, 29.9]], { n: 40 });
  // glowing fissures in the far wall
  const fis = S.tier(4, 8, 14);
  for (let i = 0; i < fis; i++) {
    const a = i / fis * TAU + r() * 0.3, y0 = -10 + r() * 30, L = 6 + r() * 14, R = 47;
    b.glow(o.ruin ? 0xff8030 : CYAN, o.ruin ? 0.8 : 1.0);
    let off = 0; const J = Array.from({ length: 17 }, (_, j) => [(off += (r() - 0.5) * 0.012), Math.sin(j / 16 * PI) * (0.1 + r() * 0.5)]);
    b.grid(1, 16, (u, v, q, j) => { const aa = a + J[j][0] + (u - 0.5) * J[j][1] / 30; return [Math.sin(aa) * R, y0 + v * L, FZ + Math.cos(aa) * R]; }, { flip: true });
    const p = polar(a, R - 2, y0 + L / 2, 0, FZ); S.halo(p[0], p[1], p[2], 9, o.ruin ? 0xff8030 : CYAN, 0.12);
  }
  // ribs
  const n = S.tier(8, 10, 14);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * TAU; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 2.75) continue;
    const fallen = o.ruin && i % 3 === 0;
    b.use(i % 2 ? 'iron' : 'stone');
    const path = rib(b, a, 30, fallen ? 26 : 9, -10, fallen ? 22 : 62, 2.4, 5, { cz: FZ, belly: 5, twist: 0.25, taper: fallen ? 0.3 : 0.7 });
    if (S.hi && !fallen) { b.use('bronze'); b.tube(path.map(p => [p[0] * 0.95, p[1], FZ + (p[2] - FZ) * 0.95]), 0.18, { n: 5 }); }
    if (i % 2 === 0 && S.lv) { // conduits climbing beside
      b.use('dark'); for (let j = 0; j < 3; j++) pipe(b, [polar(a + 0.08 + j * 0.02, 31, -10, 0, FZ), polar(a + 0.08 + j * 0.02, 31, 14 + j * 2, 0, FZ), polar(a + 0.2 + j * 0.02, 36, 20 + j * 2, 0, FZ), polar(a + 0.2 + j * 0.02, 36, 50, 0, FZ)], 0.4 - j * 0.08, { every: 8 });
    }
  }
  // oculus overhead
  b.use('iron'); b.lathe(0, 60, FZ, [[14, 0], [10, 1], [9, 3], [10, 6], [16, 8]], { n: 40, inside: true });
  b.glow(o.ruin ? 0xffe0b0 : CYAN, o.ruin ? 2 : 0.5); b.disc(0, 70, FZ, 12, 32, -1);

  // galleries hung in the heights, each with its own ranks
  const G = [[0.55, 16, 30], [-0.55, 16, 30], [1.5, 13, 31], [2.35, 18, 30], [-1.35, 24, 33], [0, 22, 34]];
  G.forEach(([a, y, R], i) => {
    if (o.ruin && i % 2) return;
    const span = 0.32;
    b.use('iron');
    b.lathe(0, y, FZ, [[R + 4, -3], [R, -0.6], [R - 0.2, 0], [R + 4, 0]], { a0: a - span, a1: a + span, n: 10, inside: true });
    b.lathe(0, y, FZ, [[R + 1.2, 0], [R + 1.2, 0.7], [R + 2.4, 0.7], [R + 2.4, 1.4], [R + 4, 1.4]], { a0: a - span, a1: a + span, n: 10, inside: true });
    b.glow(o.ruin ? 0xff9040 : CYAN, 1.4); b.lathe(0, y, FZ, [[R - 0.22, -0.15], [R - 0.22, 0.05]], { a0: a - span, a1: a + span, n: 10, inside: true });
    b.use('dark'); railing(b, ringPath(R, y, a - span, a + span, 8, 0, FZ), 1, { r: 0.05, gap: 2 });
    for (const s of [-1, 1]) cable(b, polar(a + s * span * 0.8, R, y, 0, FZ), polar(a + s * span, R + 6, y + 30, 0, FZ), 0, 0.08);
    for (let j = 0; j < 3; j++) { const rr = R + 0.6 + j * 1.2, m = Math.floor(span * 2 * rr / 0.9); for (let q = 0; q < m; q++) { const aa = a - span + (q + 0.5) / m * span * 2, p = polar(aa, rr, y + j * 0.7, 0, FZ); seats.push([p[0], p[1], p[2], aa + PI, 1]); } }
    const p = polar(a, R - 1, y + 1, 0, FZ); S.halo(p[0], p[1], p[2], 8, CYAN, o.ruin ? 0 : 0.1);
  });
  // bridges and hanging chains
  if (S.lv) {
    b.use('dark');
    for (let i = 0; i < S.tier(0, 6, 14); i++) { const a = r() * TAU, p = polar(a, 14 + r() * 16, 55, 0, FZ); if (Math.hypot(p[0], p[2]) < 9) continue; chain(b, p, [p[0], 18 + r() * 15, p[2]], 0.12); }
    for (let i = 0; i < 6; i++) { const a = r() * TAU; cable(b, polar(a, 30, 25 + r() * 15, 0, FZ), polar(a + 1.5 + r(), 30, 25 + r() * 15, 0, FZ), 6 + r() * 6, 0.1); }
  }
}

// ---------------------------------------------------------------- the wall that holds the face
function throne(S, b, o) {
  const [cx, cy, cz] = CLOCK;
  b.at(cx, 0, cz, 0, () => {
    // backing mass with a round recess
    b.use('stone');
    b.extrude([[-16, -10], [16, -10], [16, 30], [8, 48], [0, 56], [-8, 48], [-16, 30]], 6, -9, { holes: [circle(CR * 1.3, 32, 0, cy)] });
    b.use('black'); b.medal(0, cy, -8, CR * 1.4, 32);
    // nested pointed arches
    for (let i = 0; i < 4; i++) {
      const w = 15 + i * 2.6, top = cy + 13 + i * 4, z = -2.5 + i * 1.3;
      b.use(i % 2 ? 'stone' : 'iron');
      for (const s of [-1, 1]) blade(b, c3([s * w, -6, z], [s * (w + 3), cy, z + 1], [s * w * 0.7, top - 6, z], [0, top, z - 1], 16), 1.6 + i * 0.3, 3 + i * 0.5, { up: [s, 0.3, 0.4], scale: [1.2, 0.35] });
    }
    // a cowl of overlapping shells cradles the head
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      b.use(i === 1 ? 'bronze' : 'plate');
      const k = 1 + i * 0.16;
      b.grid(14, 4, (u, v) => { const a = -1.9 + u * 3.3, R = CR * k * (1.05 + v * 0.5); return [s * Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 1.2, 1.5 - i * 1.2 - v * v * 3 + Math.sin(u * 40) * 0.08, 1 - v * 0.5, u * 20, v * 4]; }, { flip: s < 0 });
    }
    // rails the halves ride on
    b.use('dark');
    for (const y of [-0.55, 0.55]) { girder(b, [[-CR * 2.6, cy + y * CR, 0.2], [-CR * 1.2, cy + y * CR, 0.2]], 0.6, 1.0); girder(b, [[CR * 1.2, cy + y * CR, 0.2], [CR * 2.6, cy + y * CR, 0.2]], 0.6, 1.0); }
    // lattice fans either side
    b.use('web');
    for (const s of [-1, 1]) b.grid(10, 2, (u, v) => { const a = -1.2 + u * 2.4, R = CR * (1.3 + v * 0.75); return [s * Math.cos(a) * R, cy + Math.sin(a) * R, -1.5 - v, 1, u * 5, v * 1.5]; });
    b.glow(o.ruin ? 0xffa050 : CYAN, 0.35);
    for (const s of [-1, 1]) b.grid(10, 1, (u, v) => { const a = -1.1 + u * 2.2, R = CR * (1.45 + v * 0.5); return [s * Math.cos(a) * R, cy + Math.sin(a) * R, -2.9]; }, { flip: s < 0 });
    // radiating spikes
    b.use('bronze');
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, L = i % 2 ? 2.5 : 4.5; if (Math.sin(a) < -0.6) continue; const c = Math.cos(a), s = Math.sin(a); blade(b, [[c * CR * 1.45, cy + s * CR * 1.45, -2], [c * (CR * 1.45 + L), cy + s * (CR * 1.45 + L), -1.6]], 0.5, 0.5, { up: [0, 0, 1], scale: [1, 0.05] }); }
    // the gate beneath the chin, and its stair
    b.use('iron');
    for (let i = 0; i < 8; i++) b.box(0, 0, 6.5 - i * 0.6 - 4, 7 - i * 0.2, 0.3 * (i + 1), 8, { skip: 'bk' });
    b.use('stone'); b.extrude([[-5, 0], [5, 0], [5, 8], [-5, 8]], 3, -3, { holes: [archway(3.4, 6.5, 2.4, 8, 0, 2.4 > 0 ? 0.01 : 0, true)] });
    b.glow(o.ruin ? 0xffb070 : CYAN, o.ruin ? 0.4 : 0.5); b.extrude(archway(3.4, 6.5, 2.4, 8, 0, 0, true), 0.05, -2.8);
    b.use('dark'); for (let i = -3; i <= 3; i++) b.box(i * 0.45, 2.4, -2.6, 0.08, 4.2 - Math.abs(i) * 0.4, 0.08, { bev: 0 });
    // pylons
    for (const s of [-1, 1]) {
      b.use('iron'); b.lathe(s * 5.5, 0, 5, [[1.2, 0], [1.0, 0.8], [0.6, 1.5], [0.4, 4.5], [0.8, 5], [0.7, 5.2], [0, 5.2]], { n: 8, crease: 0.4 });
      b.glow(o.ruin ? 0xff9040 : CYAN, 2); b.ball(s * 5.5, 5.6, 5, 0.45, { rows: 6 });
    }
  });
  for (const s of [-1, 1]) { S.halo(s * 5.5, 5.6, cz + 5, 3, CYAN, o.ruin ? 0 : 0.3); }
  S.light(0, 3.5, cz + 1, { color: o.ruin ? 0xffb070 : CYAN, intensity: 150, range: 22, haze: 0.6 });
}

// ---------------------------------------------------------------- the switch
function lever(S) {
  const node = S.node('lever');
  S.part(b => {
    // a tall switch frame behind, with insulators and busbars
    b.use('plate'); b.box(0, 0, -0.9, 1.8, 3.2, 0.4, { bev: 0.05 });
    b.use('iron'); for (const s of [-1, 1]) blade(b, q3([s * 0.95, 0, -0.8], [s * 1.3, 2, -0.7], [s * 0.3, 4.2, -0.9], 8), 0.2, 0.4, { up: [s, 0, 0], scale: [1, 0.2] });
    b.use('bronze'); b.at(0, 2.3, -0.68, 0, () => { b.hoop(0, 0, 0, 0.5, 0.05); b.use('black'); b.medal(0, 0, -0.01, 0.48, 24); b.glow(CYAN, 1.5); for (let i = 0; i < 12; i++) b.at(0, 0, 0, 0, () => b.box(0, 0.34, 0, 0.03, 0.1, 0.02, { bev: 0 }), 0, i / 12 * TAU); });
    for (let i = -1; i <= 1; i++) { b.use('copper'); b.box(i * 0.5, 1.0, -0.66, 0.08, 0.7, 0.05); b.use('steel'); for (let j = 0; j < 4; j++) b.cyl(i * 0.5, 3.2 + j * 0.1, -0.9, 0.1, 0.06, { n: 8, bottom: true }); b.use('dark'); cable(b, [i * 0.5, 3.6, -0.9], [i * 2 - 3, 14, -8], 1.5, 0.04); }
    b.use('iron'); b.lathe(0, 0, 0, [[0.8, 0], [0.8, 0.15], [0.6, 0.25], [0.5, 0.7], [0.55, 0.75], [0.55, 0.85], [0, 0.85]], { n: 8, crease: 0.4 });
    // quadrant
    for (const s of [-1, 1]) b.at(s * 0.22, 0.85, 0, PI / 2, () => { b.use('bronze'); b.extrude([...arc2(0, 0, 0.6, 0.3, PI - 0.3, 12), ...arc2(0, 0, 0.45, PI - 0.3, 0.3, 12)], 0.05, -0.025); });
    b.use('copper'); for (const s of [-1, 1]) { b.box(s * 0.1, 0.85, -0.42, 0.04, 0.4, 0.12); b.box(s * 0.1, 0.85, 0.42, 0.04, 0.4, 0.12); }
    b.use('dark'); for (let i = 0; i < 4; i++) pipe(b, [polar(i * 1.57 + 0.78, 0.5, 0.5), polar(i * 1.57 + 0.78, 1.0, 0.1), polar(i * 1.57 + 0.78, 1.6, -0.05)], 0.06, { every: 0 });
    b.glow(CYAN, 2); b.torus(0, 0.5, 0, 0.56, 0.02, { n: 16, m: 4 });
  }, { parent: node });
  const arm = S.part(b => {
    b.use('steel'); for (const s of [-1, 1]) b.box(s * 0.1, 0, 0, 0.03, 1.0, 0.1);
    b.use('bronze'); b.rod([-0.3, 0, 0], [0.3, 0, 0], 0.09, { bottom: true });
    b.rod([-0.12, 0.7, 0], [0.12, 0.7, 0], 0.03);
    b.use('black'); b.rod([-0.32, 1.02, 0], [0.32, 1.02, 0], 0.045, { bottom: true });
    b.use('bronze'); for (const s of [-1, 1]) b.ball(s * 0.34, 1.02, 0, 0.06, { rows: 4 });
  }, { parent: node, at: [0, 0.95, 0] });
  S.bind('lever', v => { arm.rotation.x = -0.6 + v * 1.2; });
  S.cross('lever', 0.9, th => { S.burst('sparks', [th.pos[0], 1.3, th.pos[2]], { scale: 1.5 }); S.burst('arc', [th.pos[0], 1.2, th.pos[2]], { scale: 1 }); });
}

// ---------------------------------------------------------------- the slab and its halo of instruments
function slab(S, o) {
  if (!o.slab) return;
  const node = S.node('slab'), whole = S.group([0, 0, 0], node), bits = S.group([0, 0, 0], node);
  S.prop('slab', 0, 0, 0, 0, { parent: whole, dynamic: true });
  // a great hoop behind the head, carrying needles
  const hoop = S.part(b => {
    b.use('steel');
    b.tube(arc2(0, 1.2, 1.5, -0.5, PI + 0.5, 32).map(p => [p[0], p[1], 0]), 0.05, { n: 8 });
    b.tube(arc2(0, 1.2, 1.3, -0.3, PI + 0.3, 28).map(p => [p[0], p[1], -0.12]), 0.03, { n: 6 });
    b.use('iron');
    for (let i = 0; i <= 12; i++) { const a = -0.3 + i / 12 * (PI + 0.6); b.beam([Math.cos(a) * 1.3, 1.2 + Math.sin(a) * 1.3, -0.12], [Math.cos(a + 0.12) * 1.5, 1.2 + Math.sin(a + 0.12) * 1.5, 0], 0.03); }
    for (const s of [-1, 1]) { b.beam([s * 1.3, 0.5, 0], [s * 0.3, 0.4, 0.9], 0.08); b.beam([s * 1.3, 0.5, 0], [s * 1.2, 0, 0.2], 0.1); }
    b.use('web'); b.grid(16, 1, (u, v) => { const a = 0.2 + u * (PI - 0.4), R = 1.5 + v * 0.35; return [Math.cos(a) * R, 1.2 + Math.sin(a) * R, -0.05 - v * 0.1, 1, u * 4, v * 0.4]; });
  }, { parent: whole, at: [0, 0, -1.35] });
  const crown = S.part(b => {
    b.use('bronze'); b.torus(0, 0, 0, 0.32, 0.025, { n: 24 });
    b.use('steel'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.rod(polar(a, 0.32, 0), polar(a, 0.16, -0.22), 0.012, { r2: 0.002, n: 4 }); }
    b.rod([0, 0.3, -0.5], [0, 0.05, -0.3], 0.03);
  }, { parent: whole, at: [0, 1.75, -0.75] });
  S.on((dt, t) => { crown.rotation.y = Math.sin(t * 0.4) * 0.6 * S.motion; });
  // what is left when it bursts
  const r = rng(3);
  S.part(b => { b.use('iron'); for (let i = 0; i < 14; i++) chunk(b, (r() - 0.5) * 3, 0.05, (r() - 0.5) * 3.5, 0.15 + r() * 0.25, r, { h: 0.3 }); b.use('steel'); b.tube(arc2(0, 0, 1.4, 0, 2, 12).map(p => [p[0] - 0.5, 0.08, p[1] - 1.5]), 0.05); }, { parent: bits });
  S.bind('slab', v => { whole.visible = v < 0.5; bits.visible = v >= 0.5; whole.position.x = v > 0 && v < 0.5 ? Math.sin(v * 90) * 0.03 : 0; });
}

// ---------------------------------------------------------------- the table of the city
function table(S) {
  const b = S.b;
  b.use('iron'); b.lathe(0, 0.3, -3, [[1.6, 0], [1.5, 0.1], [1.0, 0.3], [1.2, 0.45], [2.6, 0.55], [2.75, 0.62], [2.75, 0.72], [2.6, 0.74], [2.55, 0.7]], { n: 56 });
  b.use('bronze'); b.torus(0, 0.97, -3, 2.76, 0.04, { n: 56 });
  for (let i = 0; i < 8; i++) b.at(0, 0.3, -3, i / 8 * TAU, () => blade(b, q3([0, 0, 1.0], [0, 0.2, 2.2], [0, 0.6, 2.7], 6), 0.12, 0.2, { up: [0, -1, 0.5] }));
  const map = S.tex(1024, 1024, (x, w, h, r) => {
    const c = w / 2; const g = x.createRadialGradient(c, c, 0, c, c, c); g.addColorStop(0, '#bff'); g.addColorStop(0.6, '#4cc'); g.addColorStop(1, '#166'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#012'; x.lineCap = 'butt';
    for (let i = 1; i < 9; i++) {
      const R = i / 9 * c; x.lineWidth = 12 - i * 0.6;
      let a = r() * 6; const end = a + TAU;
      while (a < end) { const L = 0.3 + r() * 1.2; x.beginPath(); x.arc(c, c, R, a, Math.min(end, a + L)); x.stroke(); if (r() < 0.7) { x.beginPath(); x.moveTo(c + Math.cos(a) * R, c + Math.sin(a) * R); x.lineTo(c + Math.cos(a) * (R + c / 9), c + Math.sin(a) * (R + c / 9)); x.stroke(); } a += L + 0.08 + r() * 0.15; }
    }
  });
  const node = S.node('model');
  const disc = S.mesh(new THREE.CircleGeometry(2.56, 56).rotateX(-PI / 2), S.glowMat(0xffffff, 1.1, { map }), [0, 0.01, 0], node);
  S.into('model', q => {
    const r = rng(9); q.use('dark');
    for (let i = 0; i < 60; i++) {
      const ring = 1 + Math.floor(r() * 7), a = r() * TAU, R = (ring + 0.5) / 9 * 2.56, h = (0.08 + r() ** 2 * 0.6) * (1.4 - ring / 8), w = 0.07 + r() * 0.1;
      q.at(Math.sin(a) * R, 0, Math.cos(a) * R, a, () => { q.box(0, 0, 0, w, h, w, { skip: 'b', bev: 0.005 }); if (r() < 0.5) q.box(0, h, 0, w * 0.6, h * 0.3, w * 0.6, { skip: 'b', bev: 0 }); if (r() < 0.2) q.cyl(0, h, 0, w * 0.2, h * 0.5, { r2: 0, n: 4 }); });
    }
  });
  S.light(0, 2.2, -3, { color: CYAN, intensity: 25, range: 9 });
  S.light(0, 7, -3, { target: [0, 1, -3], intensity: 120, range: 12, angle: 0.6, color: 0xc0f0ff });
}

// ---------------------------------------------------------------- after the battle
function wreck(S, b) {
  const r = rng(77);
  for (let i = 0; i < 12; i++) {
    const a = 0.5 + i * 0.52, d = 12.5 + r() * 3.5, x = Math.sin(a) * d, z = FZ + Math.cos(a) * d; if (Math.abs(x) < 4 && z > 0) continue;
    b.use('stone'); chunk(b, x, 0.5, z, 1.5, r, { h: 0.8, n: 6 }); rubble(b, x, 0, z, 2.6, 14, r, 0.45);
    if (i % 3 === 0) { b.use('iron'); girder(b, [[x - 3, 0.2, z + 1], [x + 2, 3.5, z - 2]], 0.5, 0.8); }
    if (i % 4 === 1) { b.use('dark'); b.at(x + 1, 0.4, z + 1, a, () => gear(b, 1.6, 0.3), 1.2); }
  }
  // a fallen rib across the west side
  b.use('stone'); blade(b, c3([-16, 0.5, 8], [-12, 2, 4], [-13, 5, -2], [-10, 9, -8]), 2, 3.5, { scale: [1, 0.5] });
  b.use('rock'); for (let i = 0; i < S.tier(10, 30, 70); i++) { const p = polar(r() * TAU, 6 + r() * 11, 0.03, 0, FZ); chunk(b, p[0], 0.03, p[2], 0.08 + r() * 0.2, r); }
  for (let i = 0; i < 10; i++) { const p = polar(r() * TAU, 4 + r() * 12, 0.04, 0, FZ); S.decal(i % 2 ? 'soot' : 'crack', p[0], 0.04, p[2], 3 + r() * 4); }
  const fires = [[-11, 0.3, 9], [11, 0.3, -7], [13, 0.3, 5], [-6, 0.3, -13]];
  fires.forEach((p, i) => {
    S.emit('fire', p[0], p[1], p[2], { size: 1.6 + (i % 2) * 0.8, min: i > 1 ? 2 : 0 });
    if (i < 3) S.emit('smoke', p[0], 2.5, p[2], { size: 2, rate: 0.5, min: 1 });
    S.light(p[0], 2, p[2], { color: 0xff8030, intensity: 120, range: 20, flicker: 'fire', cast: false, min: i > 1 ? 2 : 0 });
  });
  S.emit('embersRise', 0, 3, 4, { size: [20, 6, 20] });
  S.emit('ash', 0, 6, 4, { size: [24, 10, 24], min: 2 });
  S.emit('dustFall', 5, 12, -2, { size: 4, min: 2 });
  S.shaft([-8, 40, 10], { target: [2, 0, 4], radius: 6, radius0: 3, color: 0xffd8a0, intensity: 0.3 });
  // a work lamp left burning, as the survivors pick through
  b.push(-9, 0, -3); b.use('dark'); b.cyl(6, 0, 10, 0.04, 3.2, { n: 6 }); b.tube(q3([6, 3.2, 10], [6, 3.6, 10], [6.6, 3.4, 9.6], 5), 0.03);
  b.lathe(6.6, 3.2, 9.6, [[0.3, 0], [0.08, 0.2], [0, 0.22]], { n: 12 }); b.glow(0xffd090, 5); b.ball(6.6, 3.2, 9.6, 0.09); b.pop();
  S.light(-2.4, 3.0, 6.6, { color: 0xffc080, intensity: 40, range: 14, cast: false });
  S.halo(-2.4, 3.2, 6.6, 1.5, 0xffc080, 0.4);
}
