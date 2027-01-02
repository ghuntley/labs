// Campuses, forests, villages and the places between.
import { shader, fxMesh, ADD, PI, N, E, W, face, THREE, tree, pine, deadTree, tuft, terrain, fbm2, woods, undergrowth, basin, ribbon, block, works, skyline, streetlamp, motes, smoke, smooth, rng, damp, win, gap, frame, item, beams, crowd, CIV, eave, hall, hut, institute, column, rail, boulder, swarm, flock, FOG, curtain, flags } from './common.js';
import { Kit } from '../gfx/kit.js';
import { slicedShip } from './slices.js';

const WARM = 0xffc890;
const GUARDS = ['guardm', 'guard', 'soldier67', 'corpsf', 'magang', 'cadre'];
// A piece of scenery that moves as one.
function mover(S, build) {
  const k = new Kit({ chunk: 1000 }); k.dry = S.dry; k.lo = S.k.lo; build(k); for (const n of k.need) S.k.need.add(n);
  const g = new THREE.Group(); S.after(() => { k.build(g); S.group.add(g); }); return g;
}

// The sports ground at Tsinghua.
function ground(S, era) {
  const k = S.k, old = era === 'late', F = [];
  k.floor('dirt', old ? 0x9a9488 : 0xa89888, 0, 0, 0, 900, 900);
  k.floor('gravel', 0x9a6a58, 0, 0.01, 0, 70, 110); k.floor(old ? 'drygrass' : 'dirt', old ? 0x9a9a80 : 0xb0a090, 0, 0.02, 0, 56, 96);
  institute(S, 0, -75, 0, 80, 16, 4, { wc: 0xd8c0b0, solid: false }); institute(S, -62, 0, E, 70, 14, 3, { solid: false, roof: false }); institute(S, 62, -10, W, 60, 14, 3, { solid: false });
  institute(S, -20, 90, PI, 60, 14, 3, { solid: false }); institute(S, 45, 84, PI, 40, 12, 2, { solid: false, roof: false, wc: 0xb0a8a0 });
  woods(S, 60, -50, -64, 50, 70, { kind: 'tree', solid: false, avoid: (x, z) => Math.abs(x) < 38 && Math.abs(z) < 58, tint: old ? 0xd8b070 : 0xb8c0a0 });
  // a line of poplars closing off the far side
  if (!S.dry) { const R = rng(21); for (let i = 0; i < 16; i++) { const x = -52 + i * 7 + R.range(-1.5, 1.5); tree(k, R, x, 64 + R.range(-3, 3), R.range(1.1, 1.5), 0, old ? 0xd8b070 : 0xa8b090); } }
  woods(S, 70, -220, -220, 220, 220, { kind: 'tree', s: 1.5, solid: false, far: 0, seed: 8, avoid: (x, z) => Math.abs(x) < 75 && Math.abs(z) < 100, tint: old ? 0xd0b080 : 0xa0a890 });
  if (old) {
    for (const z of [-44, 44]) { for (const s of [-1, 1]) k.cyl('satin', 0xcccccc, s * 3.6, 0, z, 0.06, 2.4); k.rod('satin', 0xcccccc, [-3.6, 2.4, z], [3.6, 2.4, z], 0.06); }
    for (let i = 0; i < 5; i++) k.box('concrete', 0x999999, 38 + i * 1.2, 0, 0, 1.2, 0.5 + i * 0.5, 50);
    undergrowth(S, 300, -28, -48, 28, 48, { kinds: ['tuft'], tint: 0xc0b080, s: 0.6 });
    return F;
  }
  // the platform, knocked together from planks and hung with cloth
  k.box('planks', 0xcccccc, 0, 0, -14, 14, 1.2, 6);
  curtain(S, 0, 0.05, -10.9, 14, 1.12, 0x8a1410, { fold: 0.35, depth: 0.05 });
  for (const s of [-1, 1]) { k.box('wood', 0x998877, s * 6.8, 0, -16.8, 0.2, 7, 0.2); F.push([s * 8.5, 0, -12, 6, 0xb01810]); S.prop('loudspeaker', s * 11, -12, 0, undefined, { solid: false }); }
  k.box('wood', 0x998877, 0, 6.8, -16.8, 14, 0.2, 0.2, { skip: '' }); k.box('fabric', 0x5a5a52, 0, 1.2, -17.1, 13.6, 5.6, 0.05);
  curtain(S, 0, 1.2, -16.98, 13.6, 5.6, 0x6e1c18, { fold: 0.6, depth: 0.1 });
  S.pic('banner', 0, 6.1, -16.72, 12); S.pic('banner', 0, 6.1, -17.15, 12, PI, { v: 2 });
  for (const s of [-1, 1]) { S.pic('banner2', s * 5.8, 3.4, -16.74, 0.8, 0, { v: s + 2 }); S.stairs('planks', 0xcccccc, -15, s * 9.5, s * 7, 1.6, 0, 1.2, { axis: 'x', walk: false }); }
  // scaffolding behind the backdrop and a microphone at the front
  if (!S.dry) {
    for (let i = -2; i <= 2; i++) { k.box('wood', 0x887766, i * 2.6, 0, -17.3, 0.12, 6.9, 0.12); k.rod('wood', 0x887766, [i * 2.6, 5, -17.3], [i * 2.6, 0, -20], 0.05); }
    for (const y of [3, 5]) k.box('wood', 0x887766, 0, y, -17.4, 13.6, 0.1, 0.08, { skip: '' });
    k.cyl('metal', 0x333333, 0.75, 1.2, -11.9, 0.14, 0.03, { n: 10 }); k.cyl('metal', 0x777777, 0.75, 1.2, -11.9, 0.012, 1.45, { n: 5 }); k.rod('metal', 0x444444, [0.75, 2.65, -11.9], [0.68, 2.72, -12.05], 0.025);
  }
  S.solid(0, -14, 14, 6);
  for (let i = 0; i < 6; i++) { const x = (i % 2 ? 1 : -1) * 24, z = -20 + (i >> 1) * 16; k.box('planks', 0xbbbbbb, x, 0, z, 0.15, 2.6, 8); S.pic('dazibao', x - Math.sign(x) * 0.09, 1.5, z, 4, -Math.sign(x) * E, { v: i }); S.pic('dazibao', x - Math.sign(x) * 0.09, 1.5, z + 2.5, 3, -Math.sign(x) * E, { v: i + 7 }); }
  for (let i = 0; i < 5; i++) S.pic('banner2', -24 + i * 12, 8, -66.9, 1.6, 0, { v: i });
  return F;
}
const mob = (S, x0, z0, x1, z1, n, o = {}) => crowd(S, n, x0, z0, x1, z1, { at: [0, -14], bodies: GUARDS, cheer: 0.22, clips: ['idle', 'angry', 'crossed', 'listen'], stances: ['idle', 'crossed', 'angry', 'behind', 'listen', 'idle2'], raised: ['fist', 'fistL'], dye: 0.35, gap: 0.55, ...o });
const REDS = [0xb01810, 0xa01410, 0xc02018, 0x981410];

function compound(S, night) {
  S.setMood(night ? 'night' : 'overcast', night ? { wet: 0.5, fog: 0.008, stars: 0.8, cloud: 0.2 } : { fog: 0.004, wet: 0.1 });
  const k = S.k; k.floor('asphalt', 0x999999, 0, 0, 0, 600, 600); S.zone(-10, -8, 10, 10);
  institute(S, 0, -20, 0, 40, 14, 4, { wall: 'precast', wc: 0xb0aca0, lit: night ? 0.3 : 0, roof: false, solid: false });
  k.box('paving', 0x999999, 0, 0, -10.5, 44, 0.12, 5);
  for (const s of [-1, 1]) { k.box('concrete', 0x9a9a90, s * 24, 0, 20, 30, 2.6, 0.4); S.extra('trooper', s * 4, -9, 0, 'guard'); }
  S.prop('booth', -12, 18, 0, undefined, { solid: false });
  S.prop('santana', 6, 4, 2.8); S.prop('car', -7, 3, 0.3, 0x3a4430); S.prop('lorry', -14, -2, 1.4, undefined, { solid: false });
  streetlamp(S, -9, -7.5, 0.6, night); streetlamp(S, 9, -7.5, -0.6, night);
  flags(S, [[14, 0, -9, 9.6, 0xc01810]], { pole: 0x999999 });
  woods(S, 30, -60, -5, 60, 50, { kind: 'tree', solid: false, avoid: x => Math.abs(x) < 16 });
  skyline(S, 0, 0, 150, 400, 40, { h0: 20, h1: 80 });
  S.start(-0.8, 0, E); S.mark('a', 1, -0.3, W);
  S.L.amb = night ? 'night' : 'city'; S.cam('open', [-6, 2.2, 8], [1, 2, -4], 48);
}

function loess(S, felled) {
  S.setMood(felled ? 'dusk' : 'haze', felled ? { az: 200, el: 8, fog: 0.002, sunK: 1.8 } : { az: 140, el: 30, fog: 0.002, top: '#5a7a9a', hor: '#d8c8a8' });
  // terraced yellow hills; the grove stands on a rise to the north
  const g = (x, z) => {
    const up = smooth(10, -22, z) * 7, far = smooth(40, 300, Math.hypot(x, z)) * 160 * (0.3 + fbm2(x * 0.006, z * 0.006));
    const t = far / 8, terr = (Math.floor(t) + smooth(0.6, 1, t % 1)) * 8;
    return up + terr;
  };
  terrain(S.k, 'dirt', 0xe0c8a0, 0, 0, 2400, g, { n: 130, warp: 2.2, tint: (c, x, y, z) => { if (!felled && z < -14 && Math.abs(x) < 40 && z > -70) c.lerp(new THREE.Color(0x7a9a50), smooth(-14, -22, z) * (1 - smooth(30, 40, Math.abs(x)))); } });
  S.zone(-12, -40, 12, 26, 0, 0, 'z', { fn: g });
  ribbon(S, 'path', 0xdddddd, [[0, 40], [2, 20], [-3, 0], [1, -22]], 2.4, g, 0.05);
  // cave dwellings cut into a bank
  S.k.box('dirt', 0xe0c8a0, -24, -1, 16, 10, 8, 26);
  for (let i = 0; i < 4; i++) { const z = 7 + i * 6; S.k.panel('satin', 0x3a2a1a, -18.95, 0, z, 3, 2.4, E); S.k.geo('satin', 0x3a2a1a, new THREE.CircleGeometry(1.5, 12, 0, PI), -18.95, 2.4, z, { ry: E }); S.pic('lattice', -18.9, 1.6, z, 1.6, E, { c: 0x888888 }); }
  hut(S, 20, 14, -E, { wall: 'oldplaster', wc: 0xd8b888, rc: 0x8a7a68 }); S.prop('haystack', 16, 24, 0, undefined, { solid: false }); S.prop('cart', 9, 20, 0.5);
  const R = rng(12), clear = (x, z) => Math.hypot(x - 1, z + 26) < 5 || Math.hypot(x + 6, z + 32) < 5;
  if (!felled) {
    woods(S, 260, -40, -75, 40, -16, { kind: 'tree', s: 0.55, ground: g, avoid: clear, tint: 0xc8e0a0, cz: -25 });
    undergrowth(S, 300, -30, -60, 30, -16, { kinds: ['tuft', 'bush', 'fern'], ground: g, avoid: clear });
    for (let i = 0; i < 10; i++) { const x = -10 + i * 2.2, z = -14 - (i % 2) * 2; S.prop('sapling', x, z, i, undefined, { y: g(x, z), s: 0.8 }); }
    flock(S, 24, 10, 40, -80, { r: 14, s: 2.5, speed: 0.5 });
  } else {
    for (let i = 0; i < 110; i++) { const x = R.range(-35, 35), z = R.range(-70, -16), s = R.range(0.35, 0.6); if (clear(x, z)) continue; S.prop('stump', x, z, R() * 6, undefined, { y: g(x, z), s, solid: false }); }
    for (const [x, z, a] of [[-9, -24, 0.3], [9, -36, 1.2], [14, -24, 0]]) S.prop('logpile', x, z, a, undefined, { y: g(x, z), s: 0.6 });
    S.prop('stump', 2.5, -27.5, 0, undefined, { y: 7, s: 0.7 });
    for (let i = 0; i < 3; i++) S.extra(i % 2 ? 'civm' : 'civm2', -20 + i * 18, -50 - i * 3, i, 'idle', { y: g(-20 + i * 18, -50 - i * 3), chop: true });
    smoke(S, 20, 8, -50, { size: 2, rate: 3, col: 0x555555, life: 8, up: 2 });
  }
  hut(S, -8, -36, 0.6, { w: 5, d: 4, h: 2.6, wall: 'planks', wc: 0xffffff, roof: 'thatch', rc: 0xcccccc, y: 7, lit: felled ? 1 : 0 });
  S.prop('woodtable', -4.5, -31.5, 0.6, undefined, { y: 7 }); S.on('books', -4.6, 7.775, -31.5, 0.3); S.on('books', -4.2, 7.775, -31.7, 1); S.on('book', -4.4, 7.775, -31.2, 2, 0x6a2a24);
  S.prop('telescope', 4, -28, 2.8, undefined, { y: 7, solid: false });
  S.start(1, 22, N); S.mark('a', -0.8, 20);
  S.mark('b', 6, -36, 0, { to: 'bIn' }); S.mark('bIn', 2.4, -27.5);
  S.L.surface = 'soft'; S.L.amb = felled ? 'wind' : 'forest'; S.L.speed = 1.4;
  S.cam('open', [10, 4, 32], [-2, 6, -25], 50);

}

export const EXTERIORS = {
  campus(S) {
    S.setMood('haze', { az: 110, el: 28, fog: 0.0022, sat: 0.75, sunK: 2.8, top: '#5a6a80', hor: '#b8b0a4', exp: 0.9 }); const F = ground(S, 'then');
    S.zone(-14, 6, 14, 36); S.start(1.5, 30, N);
    // the mass of the crowd, thinning into stragglers toward the back
    const R = rng(4);
    mob(S, -20, -10, 20, 8, 600, { real: 12, near: [0, 8], avoid: (x, z) => (Math.abs(x) < 1.1 && z > 4.5) || Math.abs(x) > 21 - Math.max(0, z) * 1.3 + Math.sin(x) || (z > 3 && R() < (z - 3) * 0.12) });
    for (const [b, x, z, c] of [['guardm', -4.5, 15, 'crossed'], ['corpsf', -3.7, 14.4, 'listen'], ['soldier67', 5.5, 19, 'idle'], ['magang', 6.3, 18.2, 'angry'], ['cadre', -6, 22, 'idle2'], ['guard', 4.5, 12.5, 'idle'], ['soldier67', -2.6, 11.5, 'idle'], ['corpsf', 2.9, 11, 'crossed']]) S.extra(b, x, z, face(x, z, 0, -14), c);
    for (let i = 0; i < 10; i++) { const x = (i % 2 ? 1 : -1) * (3.5 + (i >> 1) * 3.6), z = -7 + (i * 5) % 11; F.push([x, 0, z, 4.2 + (i % 3) * 0.4, REDS[i % 4]]); }
    flags(S, F, { wind: 0.25 });
    S.extra('zhetai', 0, -13, 0, 'idle', { y: 1.2 }); S.extra('guardm', -1.2, -13, 0.5, 'angry', { y: 1.2 }); S.extra('guard', 1.2, -13, -0.5, 'angry', { y: 1.2 });
    smoke(S, -120, 10, -200, { size: 12, rate: 2, col: 0x333333, life: 14, up: 5, a: 0.4 }); smoke(S, 160, 10, -150, { size: 10, rate: 2, col: 0x444444, life: 14, up: 5, a: 0.4 });
    S.litter(90, -12, 8, 12, 36, 0.02); S.prop('bicycle', -7, 27, 1, 0x222222, { rz: 1.5, y: 0.1 }); S.prop('lorry', -11, 19, 0.3);
    for (let i = 0; i < 7; i++) S.prop('bicycle', 15.5 + (i % 2) * 0.2, 24 + i * 0.9, E + (i % 3 - 1) * 0.15, 0x222222, { solid: false });
    S.prop('cart', 10, 26, 2.4); S.prop('crate', -10, 15, 0.3); S.prop('crate', -10.6, 16.2, 1); S.prop('trestle', 10, 17, -1.2); S.on('papers', 10, 0.765, 17, 0.4);
    S.spot('crowd', 0, 8, 1.6, { r: 3 }); S.L.amb = 'crowd'; S.L.surface = 'soft';
    S.cam('open', [6, 3.4, 22], [-1, 2.6, -12], 45);
  },
  stage(S) {
    S.setMood('haze', { az: 110, el: 26, fog: 0.0025, sat: 0.7, sunK: 2.6, top: '#5a6a80', hor: '#b8b0a4', exp: 0.9 }); const F = ground(S, 'then');
    S.zone(-8, -9, 8, 6); S.start(0, 2, N);
    S.mark('mid', 0, -12.5, 0, { fy: 1.2, fixed: true }); S.mark('left', -1.3, -12.7, 0.6, { fy: 1.2 }); S.mark('right', 1.3, -12.7, -0.6, { fy: 1.2 });
    S.mark('wing', 6.5, -15, W, { fy: 1.2, to: 'wingIn' }); S.mark('wingIn', 3.2, -13, -0.3, { fy: 1.2, direct: true });
    S.extra('guard', -4, -14.5, 0.3, 'guard', { y: 1.2 }); S.extra('guard', 4.8, -14.8, -0.3, 'crossed', { y: 1.2 });
    // she can push only so far before the crowd closes
    mob(S, -15, -10, 15, 9, 640, { real: 14, near: [0, -1], avoid: (x, z) => Math.abs(x - Math.sin(z * 0.8) * 0.15) < 0.8 && z > -2 && z < 3.4 });
    S.L.keep = 11.5; S.solid(0, -6.5, 16, 9); S.solid(-5.2, 0, 7, 14); S.solid(5.2, 0, 7, 14); S.solid(0, 5.5, 16, 3);
    for (let i = 0; i < 8; i++) F.push([(i % 2 ? 1 : -1) * (6 + (i >> 1) * 3), 0, -7 + (i >> 1) * 4 + (i % 2) * 1.5, 4.2 + (i % 3) * 0.4, REDS[i % 4]]);
    flags(S, F, { wind: 0.25 });
    S.L.amb = 'crowd'; S.L.surface = 'soft'; S.cam('open', [3.2, 3.0, 6.5], [0, 2.6, -13], 45);
  },
  stageafter(S) {
    S.setMood('dusk', { az: 230, el: 8, fog: 0.006, sat: 0.6, stars: 0, sunK: 1.6 }); flags(S, ground(S, 'then'), { wind: 0.25, droop: 0.6 });
    S.zone(-10, -10.5, 10, 14); S.start(1, 8, N);
    S.mark('down', 0, -8.5, 1.2, { pose: 'lie', r: 1.8 }); S.spot('press', 0.3, -8.5, 0.3);
    S.cam('press', [2.6, 1.6, -5.6], [0.2, 0.5, -8.2], 40);
    S.litter(120, -14, -10, 14, 20, 0.02); S.prop('redflag', -6, -2, 1, 0x901810, { rz: 1.5, y: 0.1, s: 0.7, solid: false }); S.prop('stool', 5, 0, 1, undefined, { rx: 1.5, y: 0.18 });
    S.L.amb = 'wind'; S.L.surface = 'soft'; S.L.speed = 0.8; S.cam('open', [-8, 4, 6], [0, 0.5, -8], 45);
  },
  grounds(S) {
    S.setMood('overcast', { fog: 0.002, sat: 0.9, sunK: 2.4, el: 25, az: 120, sun: '#ffe8d0', cloud: 0.8, exp: 1.15, wet: 0.1 }); ground(S, 'late');
    S.zone(-14, -20, 14, 24); S.start(0, 20, N); S.spot('meet', 0, -6, 1.5, { r: 2, a: N });
    ['a', 'b', 'c'].forEach((n, i) => { S.mark(n, -3 + i * 3, -19, 0, { to: n + 'In', pace: 1.8 }); S.mark(n + 'In', -1.3 + i * 1.3, -9 - (i === 1 ? 0.4 : 0)); });
    S.mark('exitFor', 0, -19.5, N); S.prop('parkbench', -10, -4, E);
    S.L.amb = 'wind'; S.L.surface = 'soft'; S.cam('open', [10, 3, 10], [0, 1.5, -8], 45);
  },
  forest(S) {
    S.setMood('golden', { az: 220, el: 22, fog: 0.008, fall: 0.02, rays: 0.8 });
    const g = basin(30, 300, 120, 0.008);
    terrain(S.k, 'needles', 0xb0a090, 0, 0, 1600, g, { n: 80, warp: 2 });
    S.zone(-14, -16, 14, 14);
    const clear = (x, z) => Math.hypot(x, z) < 20;
    woods(S, 500, -160, -160, 160, 160, { kind: 'pine', s: 1.5, ground: g, avoid: clear, tint: 0xe0c890, far: 70 });
    undergrowth(S, 300, -30, -30, 30, 30, { kinds: ['fern', 'tuft', 'bush'], tint: 0xd0b080, avoid: (x, z) => Math.abs(x) < 4 && Math.abs(z) < 12 });
    // the larch that falls
    const T = mover(S, k => pine(k, rng(5), 0, 0, 1.5, 0, 0xe0c890)); T.position.set(-3, 0.6, -9);
    S.layer('fall', () => {}, { rate: 0.5 }); S.cam('fall', [12, 3, 12], [-3, 6, -2], 55);
    S.tick(() => { const v = S.lv('fall'); T.rotation.x = v * v * 1.5; });
    S.prop('stump', -3, -9, 0, undefined, { s: 1.2 }); S.solid(-3, 0, 0.8, 17);
    S.spot('b3', -3, -9, 0.8); S.spot('b1', -2.6, 0, 0.8); S.spot('b2', -2.6, 5, 0.6);
    const R = rng(4); for (let i = 0; i < 16; i++) { const x = R.range(-18, 18), z = R.range(-18, 18); if (Math.abs(x) < 6 || Math.hypot(x - 6, z + 4) < 4) continue; S.prop('stump', x, z, i, undefined, { s: R.range(0.7, 1.1) }); }
    S.prop('logpile', 10, 6, 0.4); S.prop('logpile', -11, 4, -0.2); S.prop('trunk', 12, -10, 1.2, undefined, { solid: false, s: 0.8 });
    S.prop('stump', 5, -3, 0, undefined, { s: 0.8 }); item(S, 'book', 'book', 5, 0.5, -3, 0.4);
    S.extra('civm2', 9, -6, 2, 'idle', { chop: true, tint: [0.8, 0.9, 0.7] }); S.extra('corpsf', -9, -4, 1, 'idleF', { chop: true });
    S.start(1, 10, N); S.mark('stump', 8, -12, 0, { to: 'stumpIn', pace: 2.2 }); S.mark('stumpIn', 3.6, -2); S.mark('side', 13, 0, W, { to: 'sideIn', pace: 2.2 }); S.mark('sideIn', 4.5, 0.5); S.mark('exitFor', 10, -14, N);
    motes(S, -12, 0, -12, 12, 6, 12, 0xffd8a0, 10, 0.02);
    S.L.surface = 'soft'; S.L.amb = 'forest'; S.cam('open', [8, 1.5, 14], [-3, 8, -8], 55);
  },
  compound(S) { compound(S, false); S.spot('car', 4.4, 4.6, 1.2, { r: 1.6 }); },
  compoundnight(S) {
    compound(S, true); S.spot('filter', 0.8, -0.2, 1.3, { r: 3 });
    frame(S, 'proj', 0, 2.2, -6, 2.4, 1.5); S.light(0, 3, 1, 0x90a8e0, 8, 1, { p: 10 });
  },
  city(S) {
    S.setMood('haze', { az: 100, el: 32, fog: 0.0009, fall: 0.004, top: '#4a6a90', hor: '#c0c4c4', sunK: 3, sat: 0.95, exp: 0.9, cloud: 0.5 });
    const k = S.k; k.floor('concrete', 0xa0a098, 0, 0, 0, 1500, 1500); S.zone(-6, -4, 6, 8);
    skyline(S, 0, -300, 120, 500, 70, { h0: 30, h1: 140, arc: [PI * 0.55, PI * 1.45] });
    // the looped tower
    const tx = -20, tz = -320;
    for (const s of [-1, 1]) k.box('fac1', 0x6a7480, tx + s * 45, 0, tz, 45, 200, 45, { rz: s * 0.1 });
    k.box('fac1', 0x6a7480, tx, 165, tz, 110, 40, 45); k.box('fac1', 0x6a7480, tx, 0, tz + 30, 130, 35, 50);
    S.spot('p2', tx, tz, 120, { fy: 0, far: 130, pad: 90 });
    // weeds in a broken slab
    k.box('concrete', 0x999999, -4, 0, -9, 5, 0.5, 3, { ry: 0.3 }); k.box('concrete', 0x8a8a8a, -2.5, 0.2, -9.5, 3, 0.4, 2.5, { rz: 0.2, ry: 0.5 });
    undergrowth(S, 40, -6.5, -10.5, -1.5, -7.5, { kinds: ['tuft', 'tuft', 'bush'], s: 1.1, ground: () => 0.4 });
    S.spot('p1', -4, -9, 1, { pad: 3 });
    // old wall and dead tree
    k.box('brick', 0xaaaaaa, 26, 0, -34, 30, 5, 1.2, { ry: -0.5 }); k.box('roof', 0x777777, 26, 5, -34, 30.5, 0.6, 1.8, { ry: -0.5 });
    if (!S.dry) deadTree(k, rng(3), 17, -28, 1.6);
    S.spot('p3', 17, -28, 6, { far: 10, pad: 7 });
    S.prop('bicycle', 3, 5, 0.8, 0x222222); S.prop('rubble', -14, -16, 1, undefined, { solid: false });
    for (let i = 0; i < 3; i++) { const x = [-190, 150, 260][i], z = -180 - i * 30; k.box('satin', 0xc8a020, x, 0, z, 3, 90, 3); k.box('satin', 0xc8a020, x + 15, 88, z, 70, 2.5, 2.5); }
    S.start(0, 4, N); S.cam('aim', [0, 1.7, 4], [0, 10, -50], 60); S.cam('open', [5, 1.2, 9], [10, 20, -100], 55); S.L.amb = 'city';
  },
  miyun(S) {
    S.setMood('dusk', { az: 160, el: 6, fog: 0.0015, fall: 0.004, sunK: 1.8, stars: 0.8 });
    const g = (x, z) => smooth(60, 500, Math.abs(x) + Math.max(0, -z - 400) + Math.max(0, z - 100)) * 150 * (0.3 + fbm2(x * 0.005, z * 0.005));
    terrain(S.k, 'drygrass', 0xa8a890, 0, -100, 3000, g, { n: 90, warp: 2 });
    S.zone(-6, -50, 6, 20); ribbon(S, 'gravel', 0xaaaaaa, [[0, 60], [0, 0], [0, -400]], 4);
    for (let i = 0; i < 28; i++) S.prop('midish', 14, 20 - i * 16, -1.9, undefined, { solid: false });
    S.k.floor('concrete', 0x888888, 14, 0.02, -200, 6, 460);
    block(S, -22, 24, 16, 10, 5, { mat: 'concrete', c: 0xb0b0a8, solid: false }); S.k.panel(1.4, 0xffd8a0, -13.95, 1.5, 24, 6, 1.5, E); S.light(-12, 2.5, 24, WARM, 12, 1, { p: 20 });
    for (let z = 10; z > -60; z -= 20) { S.k.cyl('metal', 0x444444, -3, 0, z, 0.06, 1); S.k.ball(3, 0xffd8a0, -3, 1.05, z, 0.1); S.light(-3, 1.2, z, WARM, 8, 0.8, { p: 8 }); }
    undergrowth(S, 300, -30, -70, 30, 30, { kinds: ['tuft'], tint: 0xc0b090, avoid: x => Math.abs(x) < 2.5 || Math.abs(x - 14) < 4 });
    S.start(0, 16, N); S.mark('a', 1.4, 14); S.L.lead = true; S.spot('dishes', 0, -40, 1.5, { r: 3 }); S.L.speed = 1.3;
    S.L.surface = 'soft'; S.L.amb = 'night'; S.cam('open', [-10, 3, 30], [14, 6, -60], 50);
  },
  planetarium(S) {
    S.setMood('night', { wet: 0.2, fog: 0.004, stars: 0.6, cloud: 0.1 }); S.L.sky = 'night'; S.skies = { night: { stars: 0.8, milky: 0.3, hor: '#2a2a3a', glow: '#ff8a40' } };
    const k = S.k; k.floor('paving', 0x999999, 0, 0, 0, 800, 800); S.zone(-10, -6, 10, 10);
    // the domed hall behind
    k.box('precast', 0xb8b0a0, 0, 0, 30, 60, 12, 24); k.cyl('precast', 0xb8b0a0, 0, 12, 30, 13, 4); k.ball('metal', 0x8a7a60, 0, 16, 30, 13, { half: true, n: 32 });
    for (let i = -3; i <= 3; i++) k.cyl('concrete', 0xc8c0b0, i * 3, 0, 16.5, 0.5, 10); k.box('concrete', 0xc8c0b0, 0, 10, 17, 22, 1.5, 3, { skip: '' });
    k.panel(1.2, 0xffc080, 0, 0, 17.95, 8, 5, PI); S.light(0, 3, 15, WARM, 14, 1, { p: 30 });
    for (const s of [-1, 1]) { streetlamp(S, s * 12, -4, -s * E); k.box('concrete', 0x888888, s * 16, 0, 4, 4, 0.6, 16); }
    woods(S, 30, -60, -40, 60, 10, { kind: 'tree', solid: false, avoid: x => Math.abs(x) < 18 });
    skyline(S, 0, 0, 200, 500, 50, { h0: 15, h1: 60, arc: [PI * 0.6, PI * 1.4] });
    S.prop('trestle', 2, 1, -0.5); S.on('goggles', 2, 0.76, 1, -0.5); S.spot('press', 2, 1, 0.9); S.extra('civm', 2.8, 0, -2, 'idle');
    S.start(0, 3, N); S.cam('code', [0, 1.6, 3], [0, 30, -40], 70); S.cam('sky', [0, 1.6, 3], [5, 25, -40], 65);
    S.L.amb = 'night'; S.cam('open', [-8, 2, -8], [2, 8, 25], 55);
  },
  church(S) {
    S.setMood('dawn', { az: 200, el: 8, fog: 0.003 });
    const k = S.k, c = 0x9a9a98; k.floor('paving', 0xa0a0a0, 0, 0, 0, 800, 800); S.zone(-10, -8, 10, 12);
    const z = -20;
    k.box('block', c, 0, 0, z - 15, 22, 16, 30); k.gable('roof', 0x666666, 0, 16, z - 15, 22, 6, 30, 'block', c, 0.3);
    for (const x of [-9, 0, 9]) {
      const h = x ? 24 : 28; k.box('block', c, x, 0, z, 6, h, 6); k.box('concrete', 0xb0b0b0, x, h, z, 6.6, 0.6, 6.6);
      k.cyl('block', c, x, h + 0.6, z, 2.6, 4, { n: 8 }); k.ball('roof', 0x666666, x, h + 4.6, z, 2.8, { half: true }); k.box('metal', 0x888888, x, h + 7.2, z, 0.2, 3, 0.2); k.box('metal', 0x888888, x, h + 9, z, 1.6, 0.2, 0.2, { skip: '' });
      k.panel('satin', 0x4a2a1a, x, 0.6, z + 3.02, 3, 5); k.geo('satin', 0x4a2a1a, new THREE.CircleGeometry(1.5, 16, 0, PI), x, 5.6, z + 3.02);
      for (const y of [10, 17]) S.pic('stained', x, y + 2, z + 3.03, 1.8);
      for (const y of [8, 16]) k.box('concrete', 0xb0b0b0, x, y, z, 6.4, 0.4, 6.4, { skip: '' });
    }
    S.stairs('concrete', 0xaaaaaa, 0, z + 6, z + 3.2, 26, 0, 0.6, { walk: false }); S.light(0, 4, z + 5, WARM, 14, 1, { p: 30 });
    for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) k.box('block', c, s * 14, 0, -10 + i * 4, 0.6, 2.5, 0.6); rail(S, s * 14, -10, s * 14, 10, 0, { c: 0x222222, h: 2 }); }
    woods(S, 20, -40, -20, 40, 30, { kind: 'tree', solid: false, avoid: x => Math.abs(x) < 16 });
    skyline(S, 0, 0, 150, 400, 40, { h0: 20, h1: 70 });
    S.prop('car', 8, 9, 2.6, 0x5a6068); S.start(5.5, 10, face(5.5, 10, 0, -6)); S.spot('steps', 0, -6.5, 1.5, { r: 2, a: N }); S.L.speed = 0.9; S.L.amb = 'city'; S.cam('open', [6, 1.5, 12], [0, 10, -20], 55);
  },
  moat(S) {
    S.setMood('sunset', { az: 230, el: 9, fog: 0.0012 });
    const k = S.k; S.water = { y: -2, amp: 0.08, deep: 0x1a2420, shallow: 0x2a3a30 };
    k.box('block', 0x999999, 0, -4, 40, 800, 4, 80, { top: 'paving', topC: 0xaaaaaa }); S.zone(-14, 1, 14, 12);
    rail(S, -60, 0.3, 60, 0.3, 0, { c: 0xc8c4b8, mat: 'concrete', h: 1.1 });
    // the palace wall and a corner tower
    k.box('block', 0x999999, 0, -4, -150, 900, 5, 200); k.box('plaster', 0x9a2a20, 0, 1, -56, 700, 10, 8); k.box('roof', 0xd8a040, 0, 11, -56, 700, 0.8, 9);
    for (let x = -340; x < 340; x += 4) k.box('plaster', 0x9a2a20, x, 11.8, -52.5, 2.2, 1.2, 0.8, { raw: true });
    k.box('plaster', 0x9a2a20, -30, 1, -58, 22, 11, 22);
    hall(S, -30, -58, 0.0, { w: 14, d: 10, h: 5, y: 12, base: 0.5, roof: 0xe0a840, trim: 0xb07a20, tiers: 2, solid: false });
    hall(S, -30, -58, E, { w: 14, d: 8, h: 5, y: 12, base: 0.5, roof: 0xe0a840, trim: 0xb07a20, solid: false });
    hall(S, 80, -110, 0, { w: 50, d: 24, h: 10, y: 1, base: 6, roof: 0xe0a840, trim: 0xb07a20, tiers: 2, solid: false });
    k.floor('asphalt', 0x999999, 0, 0.01, 18, 800, 10);
    for (let x = -60; x <= 60; x += 12) if (!S.dry) tree(k, rng(x + 100), x, 11.5, 1.2, 0, 0xc8c890);
    S.prop('car', 5, 9.5, E, 0x5a6068); S.prop('santana', -6, 9.5, E); S.prop('parkbench', -1, 6, PI);
    S.start(2, 4, N); S.mark('car', -5, 7.6, 0.8, { to: 'carIn' }); S.mark('carIn', 0.4, 3.6); S.mark('exitFor', -5, 7.8, 0);
    frame(S, 'proj', 1, 3.2, -6, 3, 1.9);
    S.L.amb = 'lake'; S.cam('open', [12, 2.5, 8], [-20, 10, -55], 50);
  },
  temple(S) {
    S.setMood('gloom', { top: '#1a2440', hor: '#6a6a88', glow: '#c08060', sun: '#b0b8e0', sunK: 1.4, cloud: 0.4, stars: 1, fog: 0.004, wet: 0.1, el: 25, az: 200 });
    const k = S.k, g = (x, z) => smooth(30, 300, Math.hypot(x, z + 10)) * 200 * (0.4 + fbm2(x * 0.006, z * 0.006)) * (z > 20 ? 0.2 : 1);
    terrain(k, 'forest', 0x7a8a70, 0, 0, 2000, (x, z) => g(x, z) - 0.05, { n: 90, warp: 2 });
    k.floor('paving', 0xa8a49c, 0, 0, -2, 30, 36); S.zone(-12, -14, 12, 14);
    // the main hall, open at the front
    const hz = -20; k.box('block', 0xa8a49c, 0, 0, hz, 20, 0.6, 11); S.stairs('block', 0xa8a49c, 0, -13.5, -14.5, 6, 0, 0.6, { walk: false });
    k.box('plaster', 0x8a2a20, 0, 0.6, hz - 4.5, 18, 6, 0.4); for (const s of [-1, 1]) { k.box('plaster', 0x8a2a20, s * 9, 0.6, hz, 0.4, 6, 9); k.box('plaster', 0x8a2a20, s * 6.5, 0.6, hz + 4.5, 5, 6, 0.4); }
    for (let i = -3; i <= 3; i++) column(S, i * 3, hz + 4.8, 6, 0.3, { y: 0.6, solid: false });
    k.box('satin', 0x1c4a50, 0, 6.2, hz, 19, 0.8, 10, { skip: '' }); eave(S, 0, 7, hz, 24, 15, 5, { lift: 1 });
    S.prop('buddha', 0, hz - 2, 0, undefined, { y: 0.6, s: 1.3, solid: false }); S.light(0, 3, hz + 1, 0xffa050, 12, 1.5, { p: 30, fl: 1 });
    for (const s of [-1, 1]) { S.prop('candles', s * 3, hz - 1, 0, undefined, { y: 0.6, solid: false }); S.prop('stonelantern', s * 5, -10); S.prop('stonelantern', s * 5, 4); S.light(s * 5, 1.5, -10, WARM, 7, 1, { p: 8 }); S.light(s * 5, 1.5, 4, WARM, 7, 1, { p: 8 }); }
    for (const s of [-1, 1]) { k.box('plaster', 0x8a2a20, s * 15, 0, -2, 0.6, 3.5, 36); k.box('roof', 0x666666, s * 15, 3.5, -2, 1.4, 0.4, 36.5); k.box('plaster', 0x8a2a20, s * 9, 0, 16, 12, 3.5, 0.6); k.box('roof', 0x666666, s * 9, 3.5, 16, 12.5, 0.4, 1.4); }
    for (const s of [-1, 1]) column(S, s * 3, 16, 4.5, 0.3, { solid: false }); eave(S, 0, 4.5, 16, 9, 4, 2);
    S.prop('censer', 0, -6); smoke(S, 0, 1.4, -6, { size: 0.3, rate: 4, col: 0xaaaaaa, a: 0.2 });
    if (!S.dry) { pine(k, rng(2), -10, -2, 1.1); pine(k, rng(8), 10.5, 8, 0.9); } S.solid(-10, -2, 0.8, 0.8); S.solid(10.5, 8, 0.8, 0.8);
    woods(S, 400, -200, -250, 200, 100, { kind: 'pine', s: 1.6, ground: g, solid: false, avoid: (x, z) => Math.abs(x) < 20 && z > -32 && z < 22, far: 60 });
    S.prop('lowtable', 6, -1); S.on('scroll', 6, 0.43, -1); S.litter(12, 5, -2, 8, 1);
    S.start(4, 1, N); S.mark('a', -4, -11); frame(S, 'orbit', 3, 4, -6, 3, 3);
    S.mark('gate', 0, 13.5, N, { to: 'gateIn', pace: 2.4 }); S.mark('gateIn', 2.4, 1.6); S.mark('pray', 0.5, -12.8, N, { pose: 'pray', pace: 2.6 });
    S.L.amb = 'night'; S.cam('open', [-3, 3, 12], [1, 3.5, -15], 50);
  },
  ambulance(S) {
    S.setMood('night', { wet: 0.6, fog: 0.01 });
    const k = S.k; k.floor('asphalt', 0x999999, 0, 0, 0, 800, 800); S.zone(-8, -6, 8, 8);
    block(S, 0, -24, 40, 20, 10, { mat: 'brick', c: 0x998888, solid: false }); works(S, 0, -14, 40, 10, 0, 7, 0.2);
    for (const [x, z] of [[-40, -40], [-30, -60], [40, -50]]) { k.cyl('brick', 0x998888, x, 0, z, 3, 50, { r2: 1.8 }); }
    S.prop('tank', 30, -20, 0, undefined, { s: 3, solid: false }); S.prop('tank', -32, -10, 1, undefined, { s: 2.5, solid: false });
    // an ambulance with its back open
    S.prop('ambulance', 0, -3.5, PI, 0xe8e8e8, { solid: false });
    k.panel(1.1, 0x8a9aa8, 0, 0.6, -0.68, 1.8, 1.6); for (const s of [-1, 1]) k.box('satin', 0xe8e8e8, s * 1.3, 0.5, -0.3, 0.06, 1.8, 1, { ry: s * 0.6, skip: '' });
    S.prop('gurney', 0, 0.6, 0, undefined, { solid: false }); S.mark('cot', 0, 0.9, 0, { fy: 0.42, pose: 'sit' });
    S.light(0, 2.4, 0.5, 0xd8e8ff, 8, 1.2, { p: 14 });
    const L = S.light(2, 3, -2, 0xff2020, 16, 1.2, { p: 40 }), L2 = S.light(-8, 3, 0, 0x2040ff, 16, 1.2, { p: 40 });
    S.tick((dt, t) => { const f = (t * 3 | 0) % 2; L.c.set(f ? 0xff2020 : 0x2040ff); L2.c.set(f ? 0x2040ff : 0xff2020); });
    S.prop('car', -8, 0, 0.6, 0xdddddd, { solid: false }); S.prop('lorry', 10, -6, 1.2, undefined, { solid: false }); S.prop('ambulance', 9, 4, 2, 0xe8e8e8, { solid: false });
    for (let i = 0; i < 5; i++) S.extra('trooper', -6 + i * 3 + (i === 2 ? 1.5 : 0), -8 + (i % 2) * 2, i, 'guard');
    crowd(S, 20, -14, -12, 14, -9, { real: 0, at: [0, 0] });
    k.box('satin', 0xd8b020, 0, 1, 2.4, 8, 0.08, 0.01, { skip: '' });
    S.start(0.8, 3.6, N); S.L.cast.expert = 'x'; S.mark('x', -1.8, 1.6);
    S.L.amb = 'city'; S.cam('open', [6, 2.5, 9], [0, 1.5, -2], 48);
  },
  gatehouse(S) {
    S.setMood('golden', { az: 200, el: 25, fog: 0.003 });
    const g = basin(25, 300, 160, 0.008); terrain(S.k, 'dirt', 0xb0a898, 0, 0, 1600, g, { n: 80, warp: 2 });
    S.zone(-8, -8, 8, 8); ribbon(S, 'gravel', 0xaaaaaa, [[-60, 4], [0, 3], [60, 6]], 5, g);
    hut(S, 0, -8, 0, { w: 7, d: 5, wall: 'brick', lit: 0 });
    S.prop('blackboard', 3.5, -3.5, -0.4); S.pic('chalk', 3.5 - Math.sin(0.4) * 0.03, 1.45, -3.5 + Math.cos(0.4) * 0.03, 2.35, -0.4);
    S.k.box('concrete', 0x888888, -8, 0, 0.2, 0.4, 1.2, 0.4); S.k.rod('satin', 0xdddddd, [-8, 1.1, 0.2], [-8, 2.4, 7], 0.06);
    S.prop('watchtower', -14, -12, 0, undefined, { solid: false }); S.prop('bigdish', 60, -260, -0.5, undefined, { y: g(60, -260) + 20, s: 1.5, solid: false });
    boulder(S, 60, -260, 60, { y: g(60, -260) - 30, sy: 1.2, solid: false });
    woods(S, 300, -150, -150, 150, 150, { kind: 'pine', s: 1.4, ground: g, solid: false, avoid: (x, z) => Math.hypot(x, z) < 18 || Math.abs(z - 4) < 6 });
    undergrowth(S, 150, -20, -20, 20, 20, { kinds: ['tuft', 'fern', 'rock'], avoid: (x, z) => Math.abs(z - 3.5) < 3 || Math.hypot(x, z + 2) < 5 });
    for (const [x, z] of [[-1, 0], [0.5, 0.6], [-2, -1]]) S.prop('stool', x, z, 0, undefined, { solid: false });
    S.start(2, -2.2, -0.8); S.mark('a', 0, -0.8); S.mark('b', 1.2, 0.2); 
    S.L.surface = 'soft'; S.L.amb = 'forest'; S.cam('open', [-3.5, 1.8, 5], [1.5, 1.4, -3], 48);
  },
  village(S) {
    S.setMood('golden', { az: 200, el: 20, fog: 0.003 }); S.L.sky = 'stable'; S.skies = { stable: { el: 20, fog: 0.003, cloud: 0.4 }, dusk: { fog: 0.003, sunK: 1.6 } }; S.skyAz = 200;
    const g = basin(40, 300, 140, 0.008); terrain(S.k, 'dirt', 0xb8a898, 0, 0, 1600, (x, z) => g(x, z) - 0.03, { n: 80, warp: 2 });
    // a farmhouse open to its yard
    const r = S.room(8, 6, 3.2, { cz: -8, wall: 'oldplaster', wc: 0xd8c8a8, floor: 'dirt', fc: 0xa89888, ceil: 'planks', cc: 0xcccccc, trim: null, holes: { s: [gap(5.5, 1.6, 2.3), win(2, 1.8, 1.1, 2.3)] } });
    S.zone(-10, -4.8, 10, 12); S.zone(0.8, -5.7, 2.2, -4.1, 0, 0, 'z', { h: 2.3, room: true });
    beams(S, r, 1.6); S.k.gable('thatch', 0xcccccc, 0, 3.25, -8, 8.4, 2.2, 6.4, 'oldplaster', 0xd8c8a8, 0.6);
    S.prop('kang', -2.3, -9.9); S.spot('stove', -2.3, -9.2, 0.9, { r: 2.4 }); S.on('oilamp', -1.4, 0.8, -10.4); S.light(-1.4, 1.4, -10, 0xffa050, 7, 1.4, { p: 10, fl: 1 });
    S.against(r, 'e', 1.5, 'chest'); S.on('thermos', 3.6, 0.65, -9.5); S.wallPic(r, 'n', 6, 1.8, 'art', 1, { frame: 0x8a1a14, v: 3 }); S.wallPic(r, 'e', 4, 1.7, 'lattice', 1.2);
    S.prop('woodtable', 2.6, -8.2, E); S.on('meal', 2.6, 0.775, -8.2, E); S.bulb(0.5, 3.2, -7.5, WARM, { r: 7, p: 8 });
    for (let i = 0; i < 6; i++) S.k.cyl('satin', i % 2 ? 0xc8a020 : 0xa01810, -3.5 + i * 0.25, 1.8, -4.75, 0.06, 0.7);
    // the yard
    for (const [x, z, w, d] of [[-11, 3, 0.4, 20], [11, 3, 0.4, 20], [-6.5, 13, 9, 0.4], [6.5, 13, 9, 0.4], [-7.5, -7, 7, 0.4], [7.5, -7, 7, 0.4]]) { S.k.box('oldplaster', 0xc8b898, x, 0, z, w, 1.8, d); S.k.box('roof', 0x777777, x, 1.8, z, w + 0.3, 0.2, d + 0.3); }
    S.prop('well', -6, 6); S.spot('yard', -6, 6, 1.3, { r: 2.6 }); S.prop('haystack', 8, 9); S.prop('cart', 7, 1, 2.6); S.prop('logpile', -9, -3, 0, undefined, { s: 0.6 });
    if (!S.dry) tree(S.k, rng(6), -7, 0, 1.1, 0, 0xd8c080); S.solid(-7, 0, 0.7, 0.7);
    hut(S, -24, 4, E, { wall: 'oldplaster', wc: 0xd0c0a0, roof: 'thatch', rc: 0xcccccc, lit: 1, solid: false }); hut(S, 24, -2, W, { wall: 'oldplaster', wc: 0xc8b8a0, lit: 1, solid: false }); hut(S, 6, 30, PI, { wall: 'oldplaster', wc: 0xd0c0a0, roof: 'thatch', rc: 0xcccccc, lit: 1, solid: false }); hut(S, -14, -24, 0.3, { wall: 'oldplaster', wc: 0xc8b8a0, lit: 1, solid: false });
    smoke(S, -24, 5.5, 6, { size: 0.8, rate: 2, life: 8, up: 1 }); smoke(S, 24, 5.5, 0, { size: 0.8, rate: 2, life: 8, up: 1 });
    woods(S, 300, -200, -200, 200, 200, { kind: 'mixed', s: 1.3, ground: g, solid: false, avoid: (x, z) => Math.hypot(x, z) < 40, tint: 0xd8c890 });
    S.start(1, 6, N); S.mark('a', -0.8, 4.6); S.mark('b', 0.6, -8.6);
    S.L.surface = 'soft'; S.L.amb = 'garden'; S.cam('open', [8, 3.5, 12], [-1, 1.5, -6], 50);
  },
  loess(S) {
    loess(S, false); S.spot('grove', 1, -25.5, 1.5, { r: 2.5, a: N }); S.spot('books', -4.5, -31.5, 1);
    frame(S, 'swallow', 8, 34, -62, 14, 9, face(2, -26, 8, -62), { fy: 0 }); S.cam('track', [2, 16, -26], [8, 34, -62], 30);
  },
  felled(S) { loess(S, true); S.spot('stump', 1, -25.5, 1, { r: 2.5, a: N }); },
  deck(S) {
    S.setMood('golden', { az: 150, el: 16, fog: 0.0006, fall: 0.002 });
    S.water = { y: -12, amp: 0.8, deep: 0x0a2030, shallow: 0x1a4050 };
    const k = S.k;
    // the foredeck of Judgment Day; the bow points to -z
    k.box('plate', 0x9a6a60, 0, -14, 0, 30, 14, 150, { top: 'plate', topC: 0xa88a80 });
    k.box('plate', 0x9a6a60, 0, -14, -85, 30, 14, 22, { ry: PI / 4, top: 'plate', topC: 0xa88a80 }); k.box('plate', 0x9a6a60, 0, -14, -78, 26, 14, 10, { top: 'plate', topC: 0xa88a80 });
    for (const s of [-1, 1]) { rail(S, s * 14.8, -75, s * 14.8, 75, 0, { c: 0xcccccc, every: 3 }); for (let z = -60; z < 60; z += 20) { k.cyl('satin', 0x5a6a60, s * 9, 0, z, 1.2, 0.6); k.cyl('satin', 0x333333, s * 13.5, 0, z + 8, 0.3, 0.7); } }
    for (const x of [-13, -12.2]) k.rod('satin', 0x8a8a80, [x, 0.5, -70], [x, 0.5, 70], 0.3, 8);
    S.prop('bigdish', 0, 40, PI, undefined, { s: 0.8, solid: false });
    for (let i = 0; i < 5; i++) { k.box('satin', 0xd8d8d0, 0, i * 3.4, 70, 24 - i * 2.5, 3.4, 14 - i); k.panel('glass', 0x303840, 0, i * 3.4 + 1.4, 70 - (14 - i) / 2 - 0.02, 20 - i * 2.5, 1.1, PI); }
    k.cyl('satin', 0xdddddd, 0, 0, -80, 0.5, 16, { r2: 0.25 });
    // dais
    k.box('steel', 0x777777, 0, 0, -30, 8, 0.9, 5); S.stairs('steel', 0x777777, 0, -25.5, -27.5, 3, 0, 0.9);
    S.zone(-1.5, -25.5, 1.5, 6); S.zone(-4, -32.5, 4, -27.5, 0.9); S.zone(-3, 0, 3, 8);
    S.pic('game', 0, 4, -32.4, 3.4, 0, { frame: 0x111111 }); for (const s of [-1, 1]) k.cyl('metal', 0x444444, s * 1.8, 0.9, -32.5, 0.06, 5.5);
    S.start(0, 6, N); S.mark('a', 1.5, 4);
    crowd(S, 500, -12, -24, 12, 20, { at: [0, -30], avoid: (x, z) => Math.abs(x) < 2, real: 8, cheer: 0.15, bodies: [...CIV, 'exec', 'writer'], raised: ['fist', 'cheer'], stances: ['idle', 'crossed', 'listen', 'behind', 'angry', 'idle2'] });
    S.spot('bow', 0, -29, 1.5, { r: 1.5, a: 0 }); S.L.arrive = { bow: [['evans', 'a2']] }; S.mark('a2', 2.2, -29.5, 0);
    S.L.surface = 'metal'; S.L.amb = 'sea'; S.L.speed = 1.3; S.cam('open', [40, 14, -70], [0, 4, 0], 50);
  },
  canal(S) {
    S.setMood('golden', { az: 62, el: 17, fog: 0.0007, fall: 0.003, sat: 1.05, cloud: 0.5 });
    S.water = { y: 0, amp: 0.1, deep: 0x1c2a20, shallow: 0x3a4a30 };
    // the cut runs along x; the watchers stand on the south bank
    const g = (x, z) => {
      const d = Math.abs(z) - 45; if (d < 0) return Math.max(-15, d * 1.5);
      const up = smooth(75, 450, d) * 180 * (0.5 + fbm2(x * 0.004, z * 0.004)), t = up / 14;
      return Math.min(d * 0.5, 3) + smooth(25, 52, d) * 11.8 + (Math.floor(t) + smooth(0.4, 1, t % 1)) * 14;
    };
    terrain(S.k, 'grass', 0x8aa870, 0, 0, 4000, g, { n: 160, warp: 2, tint: (c, x, y) => { if (y < 2) c.set(0xc0a080); } });
    woods(S, 1600, -600, -420, 700, 420, { kind: 'tree', s: 2.4, ground: g, solid: false, avoid: (x, z) => Math.abs(z) < 115 || (Math.abs(x) < 30 && z < 160), far: 150, tint: 0xa8c890 });
    woods(S, 160, -400, -110, 500, -62, { kind: 'palm', s: 1.6, ground: g, solid: false, avoid: x => Math.abs(x) < 25, seed: 8 });
    woods(S, 60, -120, 60, 120, 130, { kind: 'palm', ground: g, solid: false, avoid: (x, z) => x > -60 && x < 160 });
    undergrowth(S, 200, -40, 90, 40, 130, { kinds: ['broad', 'fern', 'bush'], ground: g, avoid: (x, z) => Math.hypot(x, z - 104) < 6 });
    const Y = 15; S.k.box('concrete', 0x999999, 0, Y - 6, 104, 14, 6, 10); S.zone(-6, 100, 6, 108, Y); S.fieldY = Y;
    S.prop('canopy', -3, 106, 0, undefined, { y: Y }); S.prop('trestle', -3, 106.5, 0, undefined, { y: Y }); S.on('radio', -3, Y + 0.83, 106.5); S.on('laptop', -3.6, Y + 0.76, 106.5, PI);
    S.prop('telescope', 3, 101, PI, undefined, { y: Y }); S.prop('fieldkit', 4.5, 106, 0.3, undefined, { y: Y });
    S.start(0.5, 102, N); S.mark('a', -1.3, 102.3);
    // the zither
    const P = [S.live('p1', 'pillar', 0, 2.5, 52, -E, undefined, 1.3), S.live('p2', 'pillar', 0, 2.5, -52, E, undefined, 1.3)];
    S.layer('zither', () => {}); S.layer('ship', () => {}); S.layer('cut', () => {}, { rate: 0.16 });
    const ship = S.live('ship', 'tanker', -700, 0, 0, E, undefined, 1, { shadow: false });
    let up = 0, sx = -700;
    // the sight rides on the foremast as it comes up to the wires and passes through
    frame(S, 'ship', 0, 18, 0, 110, 45, PI, { pan: true });
    S.cam('track', [150, 42, 95], [0, 18, 0], 34); S.cam('ship', [-60, 16, 40], [-230, 16, 0], 34);
    S.cam('zither', [-85, 20, 30], [0, 15, -2], 55); S.cam('cut', [10, 50, 95], [150, 6, -10], 52);
    let wires = null, cutShip = null, wake = null, shown = -1; const R = rng(5);
    S.after(() => {
      cutShip = slicedShip(S, ship.obj, S.dens < 0.7 ? 14 : 24); cutShip.root.visible = false; S.add(cutShip.root);
      // foam trailing from the hull
      const wm = shader(S, `uniform float uA; void main(){ vec2 p = vU * 2. - 1.; float w = mix(.25, 1., vU.y);
        float n = texture2D(tN, vec2(p.x * 1.5, vU.y * 3. - uTime * .08)).r, n2 = texture2D(tN, vec2(p.x * 5., vU.y * 9. - uTime * .15)).g;
        float body = smoothstep(w, w * .2, abs(p.x)) * (1. - vU.y) * smoothstep(0., .25, vU.y);
        gl_FragColor = vec4(vec3(.7, .66, .6), body * smoothstep(.62, .9, n * .6 + n2 * .6) * uA); }`, { uA: { value: 0.6 } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
      wake = S.add(fxMesh(new THREE.PlaneGeometry(90, 260).rotateX(-PI / 2).translate(0, 0, -150), wm, 2));
      const m = shader(S, `uniform vec3 uW; void main(){ float r = vU.y * 20., i = floor(r), d = abs(fract(r) - .5), fw = fwidth(r);
        float line = smoothstep(.03 + fw, .0, d) * clamp(.1 / (fw + .08), .2, 1.);
        float on = step(fract(i * .618), uW.x), glint = .55 + .45 * sin(vU.x * 9. - uTime * 1.5 + i * 1.7);
        gl_FragColor = vec4(vec3(1., .93, .8) * line * on * (glint * uW.y + uW.z * 2. * (.5 + .5 * sin(vU.x * 3.14))), 1.); }`, { uW: { value: new THREE.Vector3() } }, { ...ADD, side: THREE.DoubleSide });
      wires = S.add(fxMesh(new THREE.PlaneGeometry(102, 28).translate(0, 14, 0).rotateY(PI / 2), m)); wires.position.y = 4;
    });
    S.tick((dt, t, cam, fx, G) => {
      const B = G?.beat; let want = S.layers.zither.on ? 1 : 0;
      if (B?.k === 'zither') want = 1;
      up = damp(up, want, 2.5, dt); S.pluck = damp(S.pluck || 0, 0, 2.5, dt);
      for (const p of P) p.obj.rotation.x = -(1 - up) * 1.5;
      if (wires) { wires.visible = up > 0.9; wires.material.uniforms.uW.value.set(B?.k === 'zither' ? 0.2 + B.prog * 0.8 : 1, B?.k === 'zither' ? 1.5 : 0.35, S.pluck); }
      const on = S.layers.ship.on; ship.obj.visible = on; if (wake) wake.visible = on;
      if (!on) { sx = -700; if (cutShip) cutShip.root.visible = false; return; }
      const cut = S.lv('cut');
      let goal = -230; if (B?.k === 'track') goal = -85 + B.motes[0].x * 110; else if (S.passed || cut > 0) goal = 20;
      if (B?.k === 'track') S.passed = true; else if (G && !S.passed) S.passed = G.scene.beats.slice(0, G.index).some(b => b.k === 'track');
      if (cut > 0) sx = 110 + 30 * (1 - (1 - cut) ** 2);
      else sx = Math.abs(goal - sx) > 120 || (B?.k === 'track' && B.t < 0.3) ? goal : damp(sx, goal, B?.k === 'track' ? 8 : 0.5, dt);
      // the bow slews into the far bank, then the slices fan out behind it
      const slew = smooth(0, 0.4, cut), spread = smooth(0.12, 1, cut);
      const O = cut > 0 && cutShip ? cutShip.root : ship.obj;
      if (cutShip) { cutShip.root.visible = cut > 0; ship.obj.visible = cut <= 0; if (cut > 0 && cut !== shown) { shown = cut; cutShip.fan(spread); } }
      O.position.set(sx, 0, -slew * 26); O.rotation.y = E + slew * 0.12;
      if (wake) { wake.position.set(sx + spread * 30, 0.15, -slew * 12); wake.rotation.y = E; wake.scale.x = 1 + spread * 0.6; wake.material.uniforms.uA.value = 0.4 + (cut > 0 && cut < 1 ? 0.3 : 0); }
      if (fx && cut > 0.05 && cut < 0.95) {
        if (R() < dt * 14) fx.puff(sx + 60 + R() * 90, 1, -44 + R() * 30, 1, { col: 0xc8c0b4, size: 5, sp: 6, life: 2, a: 0.25, up: 7 });
        if (R() < dt * 20) for (let i = 0; i < 6; i++) fx.emit({ x: sx - 60 + R() * 150, y: 3 + R() * 8, z: -25 + R() * 40, vx: (R() - 0.3) * 30, vy: R() * 18, vz: (R() - 0.5) * 30, life: 0.5 + R() * 0.5, size: 0.7, col: 0xffa040, gain: 6, grav: 25, stretch: 0.04 });
      }
      if (fx && cut > 0.4 && R() < dt * 4) fx.puff(sx + 20 + R() * 80, 8, -20 + R() * 25, 1, { col: 0x3a3632, size: 7, sp: 2, life: 7, a: 0.22, up: 8, grow: 3.5 });
    });
    S.L.amb = 'forest'; S.cam('open', [120, 45, 80], [-100, 5, -10], 50);
  },
  highway(S) {
    S.setMood('golden', { az: 200, el: 14, fog: 0.0012 });
    const g = (x, z) => smooth(60, 600, Math.abs(x)) * 120 * fbm2(x * 0.003, z * 0.003) * smooth(-200, -800, z);
    terrain(S.k, 'drygrass', 0xc8b890, 0, -500, 3000, (x, z) => g(x, z) - 0.05, { n: 80, warp: 1.5 });
    S.k.floor('asphalt', 0xaaaaaa, 0, 0, -600, 16, 1600);
    for (let z = 100; z > -1300; z -= 12) for (const x of [-2, 2]) S.k.floor('matte', 0xcccccc, x, 0.01, z, 0.15, 5);
    for (const s of [-1, 1]) { S.k.floor('matte', 0xcccccc, s * 7.2, 0.01, -600, 0.2, 1600); S.k.box('metal', 0x999999, s * 9, 0.5, -600, 0.1, 0.3, 1600, { raw: true }); }
    S.zone(-8, -1300, 8, 20); S.L.track = { x: 0, z: 0, a: PI }; S.start(0, 0, N);
    woods(S, 500, -60, -1300, 60, 100, { kind: 'tree', s: 1.2, solid: false, avoid: x => Math.abs(x) < 13, far: 0, cz: -500 });
    skyline(S, 0, 150, 120, 450, 50, { h0: 30, h1: 120, arc: [-1.6, 1.6] });
    for (let z = -150; z > -1200; z -= 300) { for (const s of [-1, 1]) S.k.box('metal', 0x777777, s * 10, 0, z, 0.5, 8, 0.5); S.k.box('metal', 0x777777, 0, 7.5, z, 20, 0.5, 0.5, { skip: '' }); S.plate(z > -500 ? 'HEBEI  60' : 'HEBEI  20', 3, 7, z + 0.4, 7, 0, { bg: '#1a6a3a', fg: '#fff', wide: 3 }); }
    S.need.add('lorry'); S.need.add('veh');
    S.L.amb = 'wind'; S.cam('open', [8, 3, 12], [0, 1, -10], 50);
  },
  wheat(S) {
    S.setMood('golden', { az: 190, el: 16, fog: 0.0015, fall: 0.006 });
    const g = (x, z) => smooth(300, 1200, Math.hypot(x, z)) * 80 * fbm2(x * 0.003, z * 0.003);
    terrain(S.k, 'drygrass', 0xe0c080, 0, 0, 3000, g, { n: 60, warp: 2 });
    S.k.floor('asphalt', 0xaaaaaa, 0, 0.02, 14, 1200, 8); S.zone(-14, -30, 14, 10);
    S.prop('santana', -5, 11.5, E, undefined, { solid: false });
    const R = rng(3);
    if (!S.dry) {
      for (let i = 0; i < 2600 * S.dens; i++) { const x = R.range(-45, 45), z = R.range(-60, 8); if (Math.abs(x - Math.sin(z * 0.1) * 1.5) < 1.1 && z > -24) continue; if (Math.hypot(x, z - 5) < 3) continue; tuft(S.k, R, x, z, R.range(0.9, 1.3), 0, R.pick([0xffd890, 0xf0c880, 0xffe0a0])); }
      for (let i = 0; i < 500 * S.dens; i++) { const x = R.range(-16, 16), z = R.range(-32, 8); if (Math.abs(x - Math.sin(z * 0.1) * 1.5) < 1.3 || Math.hypot(x, z - 5) < 3) continue; S.prop('wheat', x, z, R() * 6, undefined, { s: R.range(0.9, 1.2), shadow: false }); }
    }
    ribbon(S, 'dirt', 0xc0a888, [[0, 10], [0.7, 5], [0, 0], [-1.3, -10], [-1.4, -20], [-1, -24]], 2);
    woods(S, 80, -400, -200, 400, 200, { kind: 'tree', s: 1.4, solid: false, avoid: (x, z) => Math.hypot(x, z) < 90 || Math.abs(z - 14) < 8, far: 0 });
    for (let x = -300; x < 300; x += 40) S.k.cyl('concrete', 0x888888, x, 0, 20, 0.15, 9);
    S.layer('swarm', () => {}, { rate: 0.3 });
    swarm(S, 12000, { c: 0x2e2210, size: 0.05, spread: [16, 5, 16], at: [0, 4.5, 0], speed: 3, layer: 'swarm', follow: true, clear: 1.8 });
    swarm(S, 14000, { c: 0x2a2012, size: 0.55, spread: [170, 34, 50], at: [-20, 45, -170], speed: 1, layer: 'swarm', bands: 0.85 });
    swarm(S, 5000, { c: 0x2e2210, size: 0.16, spread: [60, 16, 30], at: [-10, 18, -85], speed: 1.5, layer: 'swarm', bands: 0.6, clear: 20 });
    swarm(S, 600, { c: 0x3a2a14, size: 0.035, spread: [14, 1, 14], at: [0, 1, 0], speed: 2, follow: true, clear: 1.2 });
    S.start(0.5, 6, N); S.mark('a', -1, 4.6); S.mark('b', 1.8, 4.4);
    S.spot('field', -1, -22, 1.5, { r: 2.5, a: N });
    S.L.arrive = { field: [['shi', 'a2'], ['ding', 'b2']] }; S.cam('swarm', [1.0, 1.4, -15.5], [-10, 14, -80], 60); S.mark('a2', -2.6, -23); S.mark('b2', 0.8, -23.2);
    S.L.surface = 'soft'; S.L.amb = 'wind'; S.cam('open', [8, 2.5, 16], [-2, 1.5, -10], 50);
  },
};
