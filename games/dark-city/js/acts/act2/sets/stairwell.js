// Four flights winding down an open well to a basement storeroom, where John wishes a door into the brick.
import * as THREE from '../../../vendor/three.js';
import { scene } from '../lib/scene.js';
import { ph, mix, front } from '../lib/morph.js';
import { block, wall, room, hole, u as wu } from '../lib/plan.js';
import { roomPalette, gallery, outside, windowIn, windowLight, shutDoor, leaf, radiator, sconce, crate, shelves, wearRoom } from '../lib/room.js';
import { SEC, run, casing, shell, onWall, wainscot, pipe, valve, cable, jar, bottle, pendant, TAU, PI } from '../lib/parts.js';
import { loadFonts, fill, text, lin as grad, rad, disc, blotches, board } from '../lib/paint.js';
import { N, S as SOUTH, E, W, held } from '../../../sets/common.js';
import { rng, clamp } from '../../../core/util.js';

const RISE = 2.2, RUN = 4.4, NF = 4, FW = 1.8, WELL = 0.9, HX = WELL + FW, FX = WELL + FW / 2;
export const TOP = RISE * NF;
const SHAFT = [-HX, -RUN - 2.6, HX, 3.4], ROOF = TOP + 3.4;
const HALLW = [HX, 0.8, HX + 7, 3.0];           // the corridor off the top landing
const STORE = [-HX - 5.4, -0.6, -HX - 0.25, 3.4], SH = 3.0, DZ = 1.4;
export const DOORWAY = [STORE[0], 0, DZ];
// flight i climbs from i*RISE; even flights lie west and climb north
const flight = i => (i % 2 ? { x: FX, z0: -RUN, dir: 1, y: i * RISE } : { x: -FX, z0: 0, dir: -1, y: i * RISE });
const landing = i => ({ y: i * RISE, south: i % 2 === 0, z0: i % 2 ? SHAFT[1] : 0, z1: i % 2 ? -RUN : SHAFT[3] });
export const ROUTE = ['l3', 'l3b', 'l2', 'l2b', 'mid', 'mid2', 'bottom'];

export default base => ({
  ...base,
  mats: ['plaster', 'woodDark', 'wood', 'brick', 'concrete', 'carpet'],
  props: ['barrel', 'boxes', 'crate'],
  env: { ground: 0, probe: [0, TOP + 1.5, 1.5] },
  lookOpts: { lampCast: 0.5, lampCol: [1, 0.85, 0.6], haze: 0.6, vol: 0.9, fog: 0.015, exposure: 1.15, amb: [0.08, 0.09, 0.08] },
  build(k) {
    k.world.ground = null;
    for (let i = 0; i <= NF; i++) { const l = landing(i); k.floor(-HX, l.z0, HX, l.z1, null, { y: l.y }); }
    for (let i = 0; i < NF; i++) { const f = flight(i); k.stairs(f.x, f.y, f.z0, FW, RUN, RISE, f.dir > 0 ? SOUTH : N, null); }
    k.floor(-HX, -RUN, HX, 0, null, { y: 0 });
    // the well is fenced off
    k.block(0, 0, -RUN / 2, WELL * 2, ROOF, RUN, { walk: false });
    // outer walls
    wall(k, 'n', SHAFT[1], -HX, HX, ROOF); wall(k, 's', SHAFT[3], -HX, HX, ROOF);
    wall(k, 'w', -HX, SHAFT[1], SHAFT[3], ROOF, [[DZ, 1.5, 2.4]]);
    wall(k, 'e', HX, SHAFT[1], SHAFT[3], ROOF, [[1.9, 2.2, 2.8, TOP]]);
    block(k, 0, ROOF, (SHAFT[1] + SHAFT[3]) / 2, HX * 2, 0.3, 11, { cam: true, walk: false });
    room(k, HALLW, 3.0, { w: false }, { y: TOP });
    room(k, STORE, SH, { e: false }, { floor: true });
    k.floor(-HX - 0.4, DZ - 0.8, -HX + 0.1, DZ + 0.8, null);
    block(k, STORE[0] + 0.5, 0, STORE[1] + 0.45, 0.9, 1.4, 0.8); block(k, STORE[0] + 0.5, 0, STORE[3] - 0.45, 0.9, 1.0, 0.8);
    block(k, -5.4, 0, STORE[1] + 0.25, 1.8, 2.2, 0.5); block(k, -4.6, 0, STORE[3] - 0.4, 1.0, 0.9, 0.7); block(k, -3.5, 0, STORE[1] + 0.4, 0.6, 0.9, 0.6);
    k.bounds = [STORE[0] - 0.5, 0, SHAFT[1] - 0.3, HALLW[2] + 0.3, ROOF + 0.3, SHAFT[3] + 0.3];

    // `form` carries the making of the door; the old names still work on their own
    k.thing('form', { at: DOORWAY, v: 0 });
    k.thing('strain', { at: DOORWAY, v: 0 });
    k.thing('exitdoor', { at: [STORE[0] + 0.02, 0, DZ], yaw: E, show: false, lift: 1.1, size: 1 });
    k.thing('exitglow', { at: [STORE[0] + 0.01, 0, DZ], yaw: E, show: false });
    k.mark('wallspot', STORE[0] + 0.15, DZ, E);
    held(k, 'cardDrop', 'card', -6.4, 0.02, 1.8, 0.5, { show: false, s: 2 });

    k.mark('start', -1.4, 2.4, N, TOP); k.mark('top', FX, 0.9, N, TOP); k.mark('top2', -0.5, 1.8, 2.5, TOP); k.mark('top3', HX + 1.2, 1.9, W, TOP); k.mark('emmaTop', 0.6, 2.3, E, TOP);
    k.mark('l3', FX, -RUN - 1.2, W, 3 * RISE); k.mark('l3b', -FX, -RUN - 0.8, SOUTH, 3 * RISE);
    k.mark('l2', -FX, 1.2, E, 2 * RISE); k.mark('l2b', FX, 0.8, N, 2 * RISE);
    k.mark('mid', FX, -RUN - 1.2, W, RISE); k.mark('mid2', -FX, -RUN - 0.8, SOUTH, RISE);
    k.mark('bottom', -FX, DZ, W, 0); k.mark('store', -5.6, DZ, W, 0); k.mark('storeIn', -3.8, DZ, W, 0); k.mark('out', STORE[0] + 0.6, DZ, W, 0);
    k.shot('down', [0.3, TOP + 3.0, -0.6], [-0.2, 0, -2.6], { fov: 70, roll: 0.3 });
    k.shot('main', [HX + 5, TOP + 1.7, 1.9], [0, TOP + 1.3, 1.5], { fov: 50 });
    scene(k, S => draw(S));
  },
});

// An iron balustrade with a timber rail, from a to b.
function baluster(b, a, c, o = {}) {
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.max(2, Math.round(L / (b.level < 2 ? 0.3 : 0.16))), h = 0.95;
  const at = (t, y) => [mix(a[0], c[0], t), mix(a[1], c[1], t) + y, mix(a[2], c[2], t)];
  b.use('rail'); b.beam(at(0, h), at(1, h), 0.08, 0.06);
  b.use('iron'); b.beam(at(0, 0.12), at(1, 0.12), 0.03, 0.03, { bev: 0 });
  for (let i = 1; i < n; i++) { const p = at(i / n, 0); b.box(p[0], p[1], p[2], 0.02, h, 0.02, { bev: 0, skip: 'tb' }); if (b.level > 1 && i % 2) b.box(p[0], p[1] + 0.7, p[2], 0.05, 0.05, 0.05, { bev: 0, rz: 0.78, c: true }); }
}
function newel(b, x, y, z, lamp = false) {
  b.use('rail'); b.box(x, y - 0.3, z, 0.14, 1.4, 0.14); b.box(x, y + 1.1, z, 0.18, 0.05, 0.18);
  if (lamp) { b.use('brass'); b.cyl(x, y + 1.15, z, 0.03, 0.3, { n: 8 }); b.glow(0xffd8a0, 2.5); b.ball(x, y + 1.58, z, 0.13, { rows: 6 }); return [x, y + 1.58, z]; }
  b.lathe(x, y + 1.15, z, [[0.05, 0], [0.07, 0.06], [0.03, 0.14], [0, 0.16]], { n: 8 });
}
// A caged bulkhead lamp on a wall.
function cage(b, x, y) {
  b.use('iron'); b.box(x, y - 0.16, 0.02, 0.18, 0.32, 0.04);
  b.glow(0xffd8a0, 3); b.ball(x, y, 0.09, 0.07, { sy: 1.6, rows: 5 });
  b.use('iron'); for (const d of [-0.06, 0.06]) b.torus(x, y + d, 0.09, 0.075, 0.008, { n: 10, m: 4 }); b.box(x, y - 0.13, 0.165, 0.012, 0.26, 0.012, { bev: 0 });
  return b.world(x, y, 0.3);
}

async function draw(S) {
  const b = S.b;
  roomPalette(S, {
    wall: ['plaster', 0x5e5c4c, { grime: 2 }], dado: ['woodPainted', 0x3e4a40, { grime: 1.2 }], tread: ['wood', 0x5a3e2a, { grime: 1.2, wear: 1.5 }], rail: ['woodDark', { grime: 0.6 }],
    runner: ['carpet', 0x5a2a22, { grime: 1.3 }], under: ['plaster', 0x7a7466, { grime: 1.4 }], floor: ['floorboards', 0x5a4030, { grime: 1.2 }],
    brick: ['brick', 0x6a4a3c, { grime: 1.4 }], conc: ['concrete', 0x5a5850, { grime: 1.4, wet: 0.3 }], crate: ['wood', 0x6a5038, { grime: 1.3 }], stuff: ['matte', 0xffffff, { rough: 0.6 }],
    door: ['woodPainted', 0x2e4a44, { grime: 0.8 }], frost: ['glassFrosted', { emit: 0xffb070, emitK: 0.5 }],
  });
  await Promise.all([loadFonts(), outside(S, { k: 0.6, kind: 'pictures/window1.webp' })]);
  const num = s => [128, 64, (x, w, h) => { fill(x, '#2a2018', 0, 0, w, h); text(x, s, w / 2, h / 2 + 2, 44, { font: 'serif', color: '#d0b070' }); }];
  const A = await gallery(S, {
    d1: num('4C'), d2: num('4D'), d3: num('3A'), d4: num('3B'), d5: num('2A'),
    store: [256, 64, board('STORAGE', { bg: '#c8c0a0', fg: '#222', font: 'geo' })],
    sky: [256, 256, (x, w, h, q) => { fill(x, grad(x, 0, 0, w, h, '#8aa0a8', '#c8d0c0'), 0, 0, w, h); blotches(x, w, h, q, 30, '60,60,50', 0.4); for (let i = 0; i <= 4; i++) { fill(x, '#1a1a18', i * 64 - 4, 0, 8, h); fill(x, '#1a1a18', 0, i * 64 - 4, w, 8); } }],
    out: [256, 512, (x, w, h, q) => { fill(x, grad(x, 0, 0, 0, h, '#ffe8c0', '#ffc080', '#a06030'), 0, 0, w, h); fill(x, rad(x, w / 2, h * 0.4, 10, h * 0.6, 'rgba(255,255,240,1)', 'rgba(255,200,120,0)'), 0, 0, w, h); }],
    meter: [128, 128, (x, w) => { disc(x, 64, 64, 62, '#222'); disc(x, 64, 64, 54, '#c8c0a8'); fill(x, '#222', 30, 50, 68, 16); }],
  });
  S.def('lit', S.glowMat(0xffffff, 1.2, { map: A.tex, vertexColors: true }));
  S.def('beyond', S.glowMat(0xffffff, 1.6, { map: A.tex, vertexColors: true }));

  shaft(S, b, A);
  corridor(S, b, A);
  storeroom(S, b, A);
  S.faceLight({ i: 2.6, color: 0xffdcb8 });
}

function shaft(S, b, A) {
  const [, z0, , z1] = SHAFT;
  // walls: brick at the foot, plaster above
  const holes = { w: [hole(SHAFT, 'w', DZ, 1.5, 0, 2.4, 0)], e: [hole(SHAFT, 'e', 1.9, 2.2, TOP, TOP + 2.8, 0)], n: [1, 3].map(i => hole(SHAFT, 'n', 0, 1.2, i * RISE + 1.0, i * RISE + 2.8, 0)) };
  shell(b, SHAFT, ROOF, holes, { wall: 'wall', dado: ['brick', 3.0], depth: 0.25 });
  // roof and skylight
  b.use('under'); b.flat(0, ROOF, (z0 + z1) / 2, HX * 2, z1 - z0, { down: true });
  b.use('lit'); b.flat(0, ROOF - 0.02, -RUN / 2, WELL * 2 + 0.6, RUN, { down: true, uv: A.uv('sky') });
  b.use('rail'); for (const s of [-1, 1]) { b.box(s * (WELL + 0.35), ROOF - 0.2, -RUN / 2, 0.12, 0.2, RUN + 0.2); b.box(0, ROOF - 0.2, -RUN / 2 + s * (RUN / 2 + 0.05), WELL * 2 + 0.8, 0.2, 0.12); }
  for (const s of ['n', 's', 'e', 'w']) onWall(b, SHAFT, s, L => { b.use('under'); run(b, L, ROOF, SEC.cornice(0.3, 0.25)); });
  S.light(0, ROOF - 0.3, -RUN / 2, { target: [0, 0, -RUN / 2], color: 0x90b0c8, intensity: 160, range: 18, angle: 0.35, penumbra: 0.8, shadow: true, priority: 2, vol: 0.5 });
  S.shaft([0, ROOF - 0.1, -RUN / 2], { dir: [0, -1, 0], length: ROOF, size: [2, 4], shape: 'window', color: 0x90b0c8, intensity: 0.1 });
  S.emit('motes', 0, TOP, -RUN / 2, { size: 3, min: 1 });

  // flights
  const n = 12, rise = RISE / n, tr = RUN / n;
  for (let i = 0; i < NF; i++) {
    const f = flight(i), yaw = f.dir > 0 ? PI : 0; // local +x faces the well on both sides
    b.at(f.x, f.y, f.z0, yaw, () => {
      for (let j = 0; j < n; j++) {
        const y = (j + 1) * rise, z = -(j + 0.5) * tr;
        b.use('tread'); b.box(0, y - 0.04, z + 0.015, FW, 0.04, tr + 0.03); b.box(0, y - rise, z + tr / 2 - 0.01, FW, rise - 0.04, 0.02, { bev: 0, skip: 'tbk' });
        b.use('runner'); b.flat(0, y + 0.005, z + 0.01, 1.0, tr); b.face(0, y - rise / 2, z + tr / 2 + 0.005, 1.0, rise);
        if (b.level > 1) { b.use('brass'); b.box(0, y - rise + 0.01, z + tr / 2 + 0.015, 1.1, 0.015, 0.015, { bev: 0 }); }
      }
      // soffit and stringer
      b.use('under'); b.quad([-FW / 2, -0.3, 0], [FW / 2, -0.3, 0], [FW / 2, RISE - 0.3, -RUN], [-FW / 2, RISE - 0.3, -RUN]);
      b.use('rail'); b.at(FW / 2 - 0.03, 0, 0, PI / 2, () => b.extrude([[0, -0.32], [RUN, RISE - 0.32], [RUN, RISE + 0.12], [0, 0.12]], 0.06, -0.03));
      // dado and handrail up the wall
      b.use('dado'); b.at(-FW / 2 + 0.01, 0, 0, PI / 2, () => b.extrude([[0, 0], [RUN, RISE], [RUN, RISE + 1.1], [0, 1.1]], 0.02, 0, { back: false }));
      b.use('rail'); b.beam([-FW / 2 + 0.03, 1.1, 0], [-FW / 2 + 0.03, RISE + 1.1, -RUN], 0.05, 0.06); b.beam([-FW / 2 + 0.08, 0.92, -0.2], [-FW / 2 + 0.08, RISE + 0.82, -RUN + 0.2], 0.05, 0.05);
      baluster(b, [FW / 2 - 0.05, 0.1, 0], [FW / 2 - 0.05, RISE + 0.1, -RUN]);
      newel(b, FW / 2 - 0.05, 0, 0.05);
      if (i === NF - 1) { const q = newel(b, FW / 2 - 0.05, RISE, -RUN - 0.05, true); const w = b.world(...q); S.halo(w[0], w[1], w[2], 0.6, 0xffc080, 0.3); S.light(w[0], w[1] + 0.2, w[2], { color: 0xffc890, intensity: 8, range: 7 }); }
      else newel(b, FW / 2 - 0.05, RISE, -RUN - 0.05);
    });
  }
  // fill beneath the first east flight
  b.use('brick'); b.at(WELL, 0, 0, -PI / 2, () => b.extrude([[0, 0], [-RUN, 0], [0, RISE - 0.3]], 0.05, 0)); b.wallf(WELL, 0, HX, 0, 0, RISE - 0.3);
  b.use('conc'); b.flat(0, 0, (z0 + z1) / 2, HX * 2, z1 - z0);

  // landings
  for (let i = 0; i <= NF; i++) {
    const l = landing(i), cz = (l.z0 + l.z1) / 2, d = l.z1 - l.z0, edge = l.south ? 0 : -RUN;
    if (i > 0) {
      b.use('floor'); b.flat(0, l.y, cz, HX * 2, d, { uv: [-HX, -l.z1, HX, -l.z0] });
      b.use('under'); b.flat(0, l.y - 0.3, cz, HX * 2, d, { down: true });
      b.use('rail'); b.box(0, l.y - 0.32, edge, HX * 2, 0.32, 0.06);
      b.use('runner'); b.flat(0, l.y + 0.005, cz, HX * 2 - 1.2, 1.1);
      baluster(b, [-WELL + 0.05, l.y, edge + (l.south ? 0.05 : -0.05)], [WELL - 0.05, l.y, edge + (l.south ? 0.05 : -0.05)]);
      if (i === NF) baluster(b, [-HX, l.y, 0.05], [-WELL, l.y, 0.05]);
    }
    const R = [-HX, l.z0, HX, l.z1], side = l.south ? 's' : 'n';
    if (i >= 2) for (const s of [side, 'e', 'w']) onWall(b, R, s, L => {
      const gaps = i === NF && s === 'e' ? [[wu(R, 'e', 1.9), 2.2, 0, 2.8, 0.1]] : [];
      b.use('dado'); wainscot(b, L, 0, 1.1, gaps, { w: 0.9 }); b.use('rail'); run(b, L, 1.08, SEC.rail(0.07, 0.05), gaps); run(b, L, 0, SEC.skirt(0.16, 0.04), gaps);
    }, l.y);
    onWall(b, R, side, () => {
      if (l.south && i > 0) {
        for (const [x, key] of [[-1.4, i === NF ? 'd1' : 'd3'], [1.4, i === NF ? 'd2' : 'd4']]) {
          const u = wu(R, 's', x); shutDoor(b, u, 0.95, 2.15, { mat: 'rail', glass: i === NF ? 1.25 : false, pane: 'frost' });
          b.use(A.mat); b.face(u, 2.5, 0.02, 0.3, 0.15, { uv: A.uv(key) });
        }
        const p = sconce(b, 0, 2.0, { globe: true, k: 3 });
        S.halo(p[0], p[1], p[2], 0.6, 0xffc890, 0.3); S.light(p[0], p[1] + 0.1, p[2] - 1.2, { color: 0xffcc98, intensity: i === NF ? 10 : 16, range: 8 });
      } else if (!l.south) {
        const w = windowIn(b, 0, 1.2, 1.0, 2.8, { frame: 'rail', nx: 2, ny: 3 });
        b.use('rail'); casing(b, 0, 1.2, 1.0, 2.8, { depth: 0 });
        radiator(b, 0, 0.14, 0.9, 0.65);
        windowLight(S, w, { color: 0x88a8c8, intensity: 140, beam: 0.18, drop: 0.5, side: 0.2, shadow: false, len: 5 });
        const p = sconce(b, 1.6, 2.0, { globe: true, k: 3 });
        S.halo(p[0], p[1], p[2], 0.5, 0xffc890, 0.3); S.light(p[0] - 0.5, p[1], p[2] + 0.6, { color: 0xffcc98, intensity: 14, range: 8 });
      } else {
        const p = cage(b, 0.5, 2.3); S.light(p[0], p[1], p[2] - 0.5, { color: 0xffc890, intensity: 10, range: 8, flicker: 0.1 });
      }
    }, l.y);
    if (i > 1) wearRoom(S, R, 3, { y: l.y, floor: 2, walls: 3, sides: [side], a: 0.6 });
  }
  // pipes climbing a corner
  b.use('iron'); pipe(b, [[HX - 0.1, 0, z0 + 0.12], [HX - 0.1, ROOF, z0 + 0.12]], 0.05); pipe(b, [[HX - 0.25, 0, z0 + 0.1], [HX - 0.25, ROOF, z0 + 0.1]], 0.03);
  b.use('rubber'); cable(b, [-HX + 0.05, 2.8, z0 + 0.5], [-HX + 0.05, 2.8, -1], 0.3, 0.012);
  onWall(b, SHAFT, 'w', () => { const u = wu(SHAFT, 'w', DZ); b.use('rail'); casing(b, u, 1.5, 0, 2.4, { depth: 0, t: 0.12 }); b.use(A.mat); b.face(u, 2.75, 0.02, 0.8, 0.2, { uv: A.uv('store') }); });
  S.prop('trash', 2.2, 0, 2.9, 0.4, { min: 1 }); S.prop('boxes', 1.2, 0, 3.0, 0.1, { min: 1 });
  S.decal('puddle', 0, 0.005, -2, 2); S.decal('stain', -1.5, 0.005, 2, 1.5);
}

function corridor(S, b, A) {
  const R = HALLW, H = 3.0;
  shell(b, R, H, { w: false }, { y: TOP, wall: 'wall', floor: 'floor', ceil: 'under', dado: ['dado', 1.1], panels: 0.9, trim: 'rail', cornice: 0.2, corniceMat: 'under' });
  b.use('runner'); b.flat((R[0] + R[2]) / 2, TOP + 0.005, 1.9, R[2] - R[0] - 0.4, 1.1);
  onWall(b, R, 'e', () => shutDoor(b, 0, 1.0, 2.2, { mat: 'rail', glass: 1.2, pane: 'frost' }), TOP);
  for (const [s, x, key] of [['n', R[0] + 2.2, 'd5'], ['s', R[0] + 4.4, 'd3']]) onWall(b, R, s, () => { const u = wu(R, s, x); shutDoor(b, u, 0.95, 2.15, { mat: 'rail' }); b.use(A.mat); b.face(u, 1.7, 0.07, 0.2, 0.1, { uv: A.uv(key) }); }, TOP);
  for (const [s, x] of [['s', R[0] + 1.8], ['n', R[0] + 4.8]]) onWall(b, R, s, () => { const p = sconce(b, wu(R, s, x), 2.0, { globe: true, k: 3 }); S.halo(p[0], p[1], p[2], 0.5, 0xffc890, 0.3); S.light(p[0], p[1] + 0.1, 1.9, { color: 0xffcc98, intensity: 8, range: 6 }); }, TOP);
  onWall(b, SHAFT, 'e', () => { b.use('rail'); casing(b, wu(SHAFT, 'e', 1.9), 2.2, 0, 2.8, { depth: 0, t: 0.14, d: 0.05 }); }, TOP);
  wearRoom(S, R, H, { y: TOP, floor: 2, walls: 4, sides: ['n', 's'], a: 0.5 });
}

// ---------------------------------------------------------------- the dead end
function storeroom(S, b, A) {
  const r = S.r, R = STORE, u = wu(R, 'w', DZ), OW = 1.6, OH = 2.6; // the patch of wall that gives way
  shell(b, R, SH, { e: [hole(R, 'e', DZ, 1.5, 0, 2.4, 0)], w: [[u, OW, 0, OH, 0]] }, { wall: 'brick', floor: 'conc', ceil: 'conc', depth: 0.3 });
  b.use('conc'); b.flat(-HX - 0.12, 0.002, DZ, 0.4, 1.5);
  for (let i = 0; i < 4; i++) b.box(R[0] + 0.8 + i * 1.3, SH - 0.25, DZ, 0.2, 0.25, R[3] - R[1]);
  b.use('iron');
  pipe(b, [[R[0], 2.6, R[1] + 0.15], [R[2], 2.6, R[1] + 0.15]], 0.07); pipe(b, [[R[0], 2.45, R[1] + 0.3], [-4, 2.45, R[1] + 0.3], [-4, 2.45, R[3]]], 0.04);
  pipe(b, [[R[0] + 0.15, 0, R[3] - 1.2], [R[0] + 0.15, 2.7, R[3] - 1.2], [R[0] + 0.15, 2.7, R[3]]], 0.05);
  valve(b, R[0] + 0.2, 1.4, R[3] - 1.2, 0.12, E);
  b.use('rubber'); cable(b, [R[2] - 0.2, 2.7, R[3] - 0.05], [R[0] + 0.5, 2.6, R[3] - 0.05], 0.4, 0.015);
  // meters
  onWall(b, R, 's', () => { for (let i = 0; i < 3; i++) { const x = wu(R, 's', -6.6 + i * 0.4); b.use('iron'); b.box(x, 1.4, 0.08, 0.3, 0.4, 0.16); b.use(A.mat); b.face(x, 1.62, 0.165, 0.2, 0.2, { uv: A.uv('meter') }); b.use('iron'); b.cyl(x, 1.8, 0.06, 0.015, 1.2, { n: 5 }); } });
  // stores
  crate(b, R[0] + 0.5, 0, R[1] + 0.45, 0.8, 0.1, 'crate'); crate(b, R[0] + 0.5, 0.8, R[1] + 0.45, 0.6, 0.5, 'crate'); crate(b, R[0] + 0.5, 0, R[3] - 0.45, 0.8, -0.2, 'crate');
  onWall(b, R, 'n', () => shelves(b, wu(R, 'n', -5.4), 1.8, 2.2, 0.45, 4, (x, y, z, w, gap, i) => {
    for (let px = x - w / 2 + 0.15; px < x + w / 2 - 0.1; px += 0.18 + r() * 0.2) {
      b.use('stuff'); b.tint(r.pick([0x6a5a40, 0x4a5a50, 0x7a3a2a, 0x8a8070, 0x3a3a40]));
      const k = r(); if (k < 0.35) jar(b, px, y, z, 0.15 + r() * 0.15, 0.07); else if (k < 0.6) bottle(b, px, y, z, 0.3); else b.box(px, y, z, 0.22, 0.15 + r() * 0.2, 0.3, { yaw: r() * 0.4 });
    }
    b.grey(1);
  }, { mat: 'crate', back: false }));
  S.prop('boxes', -4.6, 0, R[3] - 0.4, 0.2); S.prop('barrel', -3.5, 0, R[1] + 0.4, 0, { variant: 'drum' });
  S.prop('chairDown', -6.3, 0, R[3] - 0.6, 1, { min: 1 }); S.prop('bucket', -3.4, 0, R[3] - 0.3, 0, { variant: 'mop', min: 1 });
  S.clutter('derelict', [R[0] + 0.3, R[1] + 0.3, R[2] - 0.3, R[3] - 0.3], { count: 10, edges: 0.9 });
  wearRoom(S, R, SH, { floor: 6, walls: 8, sides: ['n', 's'], kinds: ['stain', 'puddle', 'grime'], a: 0.8 });
  const lp = pendant(b, -5.3, SH, DZ, 0.5, { mat: 'iron', r: 0.2, glow: 0xffc890, k: 4 });
  const lamp = S.light(lp[0], lp[1] - 0.1, lp[2], { color: 0xffc890, intensity: 11, range: 8, shadow: true, priority: 1, flicker: 0.06 });
  S.halo(lp[0], lp[1], lp[2], 0.5, 0xffc080, 0.3);
  S.emit('motes', -5.5, 1.5, DZ, { size: 3, min: 1 }); S.emit('drips', -4.2, 2.4, R[1] + 0.3, { size: 0.5, min: 1 });

  conjured(S, b, A, OW, OH, lamp);
}

// The wall unbuilds itself brick by brick and a door grows in its place.
function conjured(S, b, A, OW, OH, lamp) {
  const [x, , z] = DOORWAY, DW = 1.0, DH = 2.15, q = rng(5);
  const form = S.thing('form'), strain = S.thing('strain'), door = S.thing('exitdoor'), glow = S.thing('exitglow');
  const root = S.group([x, 0, z], null, E); root.userData.dynamic = true;

  // beyond: a short passage full of light
  const beyond = S.part(p => {
    p.use('beyond'); p.face(0, 1.3, -2.5, 3, 4, { uv: A.uv('out') });
    p.glow(0xffb070, 0.6); p.flat(0, 0, -1.25, 2, 2.5); p.flat(0, 2.8, -1.25, 2, 2.5, { down: true }); p.wallf(-1, 0, -1, -2.5, 0, 2.8); p.wallf(1, -2.5, 1, 0, 0, 2.8);
  }, { parent: root, shadow: false });

  // loose bricks
  const rows = S.lo ? 13 : 26, bh = OH / rows, bw = S.lo ? 0.4 : 0.2, bricks = [];
  for (let j = 0; j < rows; j++) for (let px = -OW / 2 - (j % 2) * bw / 2; px < OW / 2 - 0.01; px += bw) {
    const a = Math.max(px, -OW / 2), c = Math.min(px + bw, OW / 2); if (c - a < 0.02) continue;
    const cx = (a + c) / 2, cy = (j + 0.5) * bh, d = Math.hypot(cx / 0.8, (cy - 1.2) / 1.3), ang = (Math.atan2(cy - 1.2, cx) / TAU + 1) % 1;
    bricks.push({ x: cx, y: cy, w: c - a, t: clamp(d * 0.55 + ang * 0.25 + q() * 0.1, 0, 0.75), s: q() - 0.5, keep: Math.abs(cx) > DW / 2 + bw / 2 + 0.02 || cy > DH + bh / 2 + 0.02 });
  }
  const meshes = S.many(p => { p.use('brick'); p.box(0, 0, -0.06, 1, 1, 0.12, { c: true, bev: 0.02 }); }, bricks.map(k => [k.x, k.y, 0, 0, [k.w, bh, 1]]), { parent: root, shadow: true, color: i => new THREE.Color().setScalar(0.8 + ((i * 7919) % 13) / 40) });
  // an unbroken face over the bricks until they stir; its texture runs on from the wall around it
  const u0 = wu(STORE, 'w', DZ) - OW / 2, off = (STORE[2] - STORE[0]) * 2 + (STORE[3] - STORE[1]);
  const back = S.part(p => { p.use('brick'); p.quad([-OW / 2, 0, 0], [OW / 2, 0, 0], [OW / 2, OH, 0], [-OW / 2, OH, 0], { uv: [u0 + off, 0, u0 + OW + off, OH], lim: 0.05 }); }, { parent: root, shadow: false });

  // frame and leaf grow outward from the middle
  const F = front(S, 'door', `vec2 d = vec2(P.z - ${z.toFixed(3)}, P.y - 1.1); float a = atan(d.y, d.x) / 6.2832; return clamp(length(d) / 1.5 * 0.8 + 0.2 * fract(a + length(d) * 0.8), 0.0, 1.0);`, { color: 0xffc080, glow: 3, width: 0.08, rough: 0.15, freq: 6 });
  F.grow('gFrame', 'rail'); F.grow('gDoor', 'door'); F.grow('gBrass', 'brass'); F.grow('gBrick', 'brick');
  const frame = S.part(p => { p.use('gFrame'); const t = OW / 2 - DW / 2, c = DH + 0.3; casing(p, 0, DW, 0, DH, { depth: 0.3, t: 0.14, d: 0.06 }); p.use('gBrick'); for (const s of [-1, 1]) p.box(s * (DW / 2 + t / 2), 0, -0.16, t, OH, 0.3, { bev: 0 }); p.box(0, DH, -0.16, DW, OH - DH, 0.3, { bev: 0 }); p.use('gFrame'); p.box(0, c - 0.1, 0.04, DW + 0.5, 0.12, 0.1); p.box(0, -0.02, -0.1, DW, 0.04, 0.4); }, { parent: root });
  const piv = S.group([-DW / 2, 0, -0.12], root);
  const lf = S.part(p => p.at(DW / 2, 0, 0, 0, () => leaf(p, DW - 0.02, DH - 0.01, { mat: 'gDoor', knob: 'gBrass' })), { parent: piv });

  const L = S.light(x + 1.2, 1.4, z, { color: 0xffc080, intensity: 22, range: 9 });
  const beam = S.shaft([x, 1.2, z], { dir: [1, -0.15, 0], length: 5, size: [1, 2.1], shape: 'box', spread: 0.3, color: 0xffc080, intensity: 0.3 });
  const pool = S.spill(x + 1.5, 0.01, z, 3.5, 2.2, 0xffb870, 0.3);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Eu = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
  let last = -1, lastS = -1, auto = 0;
  const apply = (v, s, t) => {
    for (const m of meshes) {
      bricks.forEach((k, i) => {
        const e = ph(v, k.t * 0.6, k.t * 0.6 + 0.4, 'inOut'), jit = s * (1 - e) * 0.012;
        let px = k.x + Math.sin(t * 40 + i) * jit, py = k.y + Math.cos(t * 37 + i * 3) * jit, pz = Math.sin(t * 23 + i) * jit * 2, sc = 1;
        if (k.keep) { pz += Math.sin(e * PI) * 0.25; Eu.set(Math.sin(e * PI) * k.s, Math.sin(e * PI) * 1.2 * k.s, 0); }
        else { const out = Math.sin(Math.min(1, e * 1.6) * PI * 0.5); pz += out * (0.3 + k.s * 0.4) - e * e * 1.2; px += k.x * e * 0.8; py += (k.y - 1.2) * e * 0.5; Eu.set(e * 5 * k.s, e * 4, e * 3 * k.s); sc = 1 - ph(e, 0.6, 1, 'in'); }
        Q.setFromEuler(Eu); m.setMatrixAt(i, M.compose(P.set(px, py, pz), Q, Sc.set(k.w * 0.97 * sc + 1e-4, bh * 0.94 * sc + 1e-4, sc + 1e-4)));
      });
      m.instanceMatrix.needsUpdate = true;
    }
    const still = v < 0.02 && s < 0.05; back.visible = still; beyond.visible = v >= 0.02; for (const m of meshes) m.visible = !still;
    const g = ph(v, 0.45, 1, 'lin'); F.set(g); frame.visible = lf.visible = g > 0;
  };
  for (const m of meshes) m.frustumCulled = false;
  S.on((dt, t) => {
    // driven the old way, by showing the door
    if (form.v === 0 && !form.used) auto = door.show ? Math.min(1, auto + dt * 1.5) : Math.max(0, auto - dt * 2); else { form.used = true; auto = form.v; }
    const v = auto, s = strain.v;
    if (v !== last || s > 0 || lastS > 0) { apply(v, s, t); last = v; lastS = s; }
    piv.rotation.y = door.v * 1.6;
    const open = (glow.show || form.used ? 1 : 0) * ph(v, 0.1, 0.6) * (0.25 + 0.75 * door.v) * (1 - ph(v, 0.8, 1) * 0.6 * (1 - door.v));
    L.k(open + s * 0.15); beam.k(open * door.v);
    if (pool) { pool.visible = open > 0.01; pool.material.color.set(0xffb870).multiplyScalar(0.3 * open); }
    lamp.k(1 - s * 0.5 * (0.5 + 0.5 * Math.sin(t * 30)) * S.flashK);
  });
}
