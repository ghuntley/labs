// Every location in the book, as a recipe over the shared kit.
import { Layout, fbm, noise, smooth, clamp, lerp } from './world.js';
import { resolveLook } from './looks.js';

const P = {};
const PI = Math.PI, H = PI / 2;
const def = (names, look, music, fn) => { for (const n of names.split(' ')) P[n] = { look, music, fn }; };

// ------------------------------------------------------------------ shared dressings
function tombsValley(L, z0 = -60, glow = false) {
  L.put('sphinx', -62, z0 - 40, { ry: 1.15, s: 0.8, y: -0.5 });
  L.put('jadetomb', 62, z0 - 120, { ry: -0.9, y: -0.5 });
  L.put('obelisk', -55, z0 - 190, { y: -0.5 });
  L.put('monolith', 50, z0 - 270, { ry: -0.5, y: -0.5 });
  L.put('cavetombs', -95, z0 - 300, { ry: 1.2, y: 4 });
  L.put('palace', 0, z0 - 420, { s: 1.3, y: -0.5 });
  if (glow) for (const [x, z, c] of [[-62, -40, 0xffa040], [62, -120, 0x30ff90], [-55, -190, 0x80a0ff], [50, -270, 0xb080ff], [0, -420, 0xff3020]]) {
    L.extras.push({ k: 'pillar', x, y: 0, z: z0 + z, r: 10, h: 300, color: c });
    L.light(x * 0.5, 12, z0 + z, c, 400, 120);
  }
}
const dunes = (o = {}) => ({ amp: 10, freq: 0.006, rim: 160, rimAt: 250, bumps: 0.5, tex: { a: 'sand', b: 'gravel', rock: 'cliff', tintA: 0xe8c8a0, tintB: 0xd8b090, tintR: 0xd0a888, scale: 1.3 }, ...o });
function city(L, { x = 0, z = -200, n = 30, spread = 300, y = 0, s = 1, models = ['tower1', 'tower2', 'tower3'], arc = PI * 2, dir = -H } = {}) {
  for (let i = 0; i < n; i++) {
    const a = dir + (L.r() - 0.5) * arc, d = spread * (0.6 + L.r() * 0.8);
    L.put(L.r.pick(models), x + Math.cos(a) * d, z + Math.sin(a) * d, { y: y - L.r() * 20, s: s * (0.7 + L.r() * 0.8), ry: L.r() * 3, ghost: true, shadow: false });
  }
}
function hallDress(L, w, d, h, o = {}) {
  const cz = o.cz || 0, step = o.step || 8, px = w / 2 - (o.inset ?? 3);
  for (let z = cz + d / 2 - 5; z > cz - d / 2 + 2; z -= step) for (const s of [-1, 1]) {
    L.put(o.pillar || 'gothicpillar', s * px, z, { s: (o.pillar === 'pillar' ? h / 8 : h / 15.2) * (o.pk || 1) });
    if (o.banners) L.put('banner', s * (px - 1.6), z - step / 2, { y: h * 0.25, s: 1.6, ry: -s * H, tint: o.banners });
    if (o.windows) { L.box('glow', s * (w / 2 - 0.05), h * 0.35, z - step / 2, 0.1, h * 0.4, 1.8, { tint: o.windows }); if (s > 0 || o.both) L.shaft(s * (w / 2), h * 0.6, z - step / 2, s * w * 0.05, 0, z - step / 2 + 4, 1.6, o.shaftC || 0xffd8a0, 0.07); }
    if (o.fire) L.put('brazier', s * (px - 2.2), z - step / 2);
  }
  if (o.chandeliers) for (let z = cz + d / 2 - 10; z > cz - d / 2 + 4; z -= 14) { L.put('chandelier', 0, z, { y: h * 0.62, s: 1.5 }); L.light(0, h * 0.55, z, 0xffb870, 60, 30); }
  if (o.rug) L.box('cloth', 0, 0, cz, 3.2, 0.02, d - 4, { tint: o.rug, tile: 1.5 });
}
function lamps(L, pts, c = 0xffc890, i = 25, range = 18) { for (const [x, y, z] of pts) { L.light(x, y, z, c, i, range); } }
function strips(L, w, d, h, c = 0x8090a0, cz = 0) { for (let z = cz - d / 2 + 3; z < cz + d / 2 - 1; z += 5) { L.box('glow', 0, h - 0.08, z, w * 0.5, 0.06, 0.4, { tint: c }); L.light(0, h - 1, z, 0xdde8ff, 14, 14); } }
function furnish(L, w, d, list) { // props against the side walls
  list.forEach((m, i) => { const s = i % 2 ? 1 : -1, z = lerp(-d / 2 + 2.5, d / 2 - 2.5, (Math.floor(i / 2) + 0.5) / Math.ceil(list.length / 2)); L.put(m, s * (w / 2 - 1.1), z, { ry: -s * H }); });
}
function deck(L, w, len, o = {}) {
  // walkable deck of a large vessel, centred on the origin
  L.kind = 'room'; L.area(-w / 2 + 0.4, w / 2 - 0.4, -len / 2 + 0.4, len / 2 - 0.4); L.height = () => 0; L.ceil = 0;
  const hullM = o.hull || 'wood', t = o.tint ?? 0xc09070;
  L.box('deck', 0, -0.4, 0, w, 0.4, len, { tile: 2.5 });
  L.box(hullM, 0, -(o.depth || 4), 0, w + 0.3, (o.depth || 4) - 0.4, len + 0.3, { tint: t });
  for (const s of [-1, 1]) {
    L.box(hullM, s * w / 2, 0, 0, 0.25, o.rail ?? 0.5, len, { tint: t });
    L.box(o.railM || 'steel', s * w / 2, 1.05, 0, 0.12, 0.1, len, { tint: o.railC ?? 0xd4a64a });
    for (let z = -len / 2; z <= len / 2; z += 2) L.box(hullM, s * w / 2, 0, z, 0.14, 1.05, 0.14, { tint: t });
    L.box(hullM, 0, 0, s * len / 2, w, 0.5, 0.25, { tint: t }); L.box(o.railM || 'steel', 0, 1.05, s * len / 2, w, 0.1, 0.12, { tint: o.railC ?? 0xd4a64a });
  }
  // prow
  for (let i = 0; i < 6; i++) L.box(hullM, 0, -(o.depth || 4) + i * 0.3, -len / 2 - 1 - i * 1.6, w * (1 - i / 6.5), (o.depth || 4) - i * 0.2, 1.8, { tint: t });
}

// ------------------------------------------------------------------ prologue and treeship
def('swamp', { base: 'storm', tint: [0.75, 0.7, 1.15], fog: 0x1c1a30, dens: 0.006, hemiC: 0x7070c0, hemi: 0.9 }, 'storm', L => {
  L.disc(7, 'metal', 0x404048);
  L.cyl('gloss', 0, -40, 0, 7.2, 39.5, { tint: 0x15161a, r2: 7.4 });
  L.cyl('steel', 0, 1.05, 0, 7.1, 0.06, { open: true, n: 48, tint: 0x888890 });
  for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; L.box('steel', Math.cos(a) * 7.1, 0, Math.sin(a) * 7.1, 0.05, 1.05, 0.05, { tint: 0x666670 }); }
  L.cyl('gloss', 0, -40, 16, 11, 75, { tint: 0x121318, r2: 6, n: 40 });
  for (let i = 0; i < 5; i++) L.box('glow', -4 + i * 2, 6 + (i % 2) * 5, 5.6 + Math.abs(i - 2) * 0.5, 0.8, 0.25, 0.3, { tint: 0x806040 });
  L.put('piano', 0, 0, { ry: 0.5 });
  L.light(1.5, 3.5, 2, 0xffc890, 30, 14); L.light(-4, 4, -3, 0x7080ff, 30, 16);
  L.start(0.9, 1.6, PI + 0.5); L.stage = { x: 0, z: 0, seat: true };
  L.water = { y: -32, color: 0x05080c, shallow: 0x101c20, wave: 0.1 };
  L.terrain = { a: 'mud', b: 'grass', rock: 'rock', cx: 0, cz: 0, inner: 100, innerZ: 100, tintB: 0x607060 };
  L.height = (x, z) => -36 + (fbm(x * 0.01, z * 0.01, 4) - 0.45) * 30 * smooth((Math.hypot(x, z) - 40) / 100);
  L.scatter('redwood', 46, [-400, 400, -450, 100], { s0: 1.6, s1: 3, skip: (x, z) => Math.hypot(x, z) < 70, ghost: true });
  L.put('saurian', -45, -70, { y: -33, ry: 0.9, s: 1.6, ghost: true }); L.put('saurian', 60, -110, { y: -33, ry: -0.6, s: 2, ghost: true });
  L.walk = () => 0; L.look(0, 0, -100);
});
def('shipcabin', { base: 'lab', ibl: 'bar', fog: 0x08080c, sun: 0xffe0c0 }, 'calm', L => {
  L.rotunda(9, 4, { floor: 'wood', wall: 'gloss', wtint: 0x1c1d22, ctint: 0x15161a, domeH: 0.45, ftint: 0x806860 });
  L.cyl('glow', 0, 3.9, 0, 8.95, 0.06, { open: true, n: 48, tint: 0x604830 }); L.cyl('glow', 0, 0.05, 0, 8.95, 0.05, { open: true, n: 48, tint: 0x203848 });
  L.put('holopit', 0, -2.5, { ry: PI }); L.light(0, 1.5, -2.5, 0x50c0ff, 20, 10);
  L.put('piano', -5.5, 2.5, { ry: 2.2 }); L.put('sofa', 6, 2, { ry: -1.9 }); L.put('console', 5.5, -4.5, { ry: -0.9 }); L.put('shelf', -5.8, -4.5, { ry: 0.9 }); L.put('console', -2.5, -7.6, { ry: 0.3 });
  L.light(0, 5, 3, 0xffd0a0, 30, 18);
  L.extras.push({ k: 'holo', x: 0, y: 0.2, z: -2.5 });
  L.start(0, 6.5).stop(2.2, 3.5, 3.8, -2.8, -3.6, 0.5, 0, 0.2).look(0, 1.5, -2.5);
});
def('space', { base: 'space', bodies: [[-2.2, -0.25, 0.55, 0x4a78c0, 1]], neb1: [0.08, 0.12, 0.35], neb2: [0.3, 0.1, 0.25] }, 'wonder', L => {
  L.flight = { w: 60, h: 40, speed: 60 };
  L.scatter(['asteroid', 'asteroid2'], 60, [-500, 500, -1800, 100], { s0: 0.5, s1: 3, ghost: true });
  for (const it of L.items) { it.y = L.r.range(-250, 250); if (Math.abs(it.x) < 90 && Math.abs(it.y) < 70) it.x += 200; }
  L.put('treeship', 150, -(L.o.len || 900) - 900, { y: -150, s: 1, rz: 0.25, ghost: true, shadow: false });
  L.put('warship', -420, -700, { y: 120, ry: 0.3, ghost: true, shadow: false });
});
def('swarm', { base: 'space', neb1: [0.1, 0.3, 0.25], neb2: [0.35, 0.2, 0.1], seed: 0.4, bodies: [[-1.0, 0.3, 0.04, 0xffe0c0, 2]] }, 'wonder', L => {
  L.flight = { w: 60, h: 40, speed: 60 };
  for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; L.put('swarmcity', s * L.r.range(180, 500), -200 - i * 220, { y: L.r.range(-200, 200), s: L.r.range(0.6, 1.6), ry: L.r() * 3, ghost: true, shadow: false }); }
  L.put('swarmcity', 0, -(L.o.len || 1100) - 700, { y: 0, s: 3, ghost: true, shadow: false });
  for (let i = 0; i < 40; i++) L.put('asteroid2', L.r.range(-400, 400) * (i % 2 ? 1 : -1) + (i % 2 ? 120 : -120), -L.r() * 1800, { y: L.r.range(-200, 200), s: L.r.range(0.4, 1.5), ghost: true, many: true, tint: 0xa0c0ff });
});
function treeWorld(L) {
  L.cyl('bark', -34, -300, -20, 26, 600, { r2: 20, n: 32, tile: 10, tint: 0xb09880 });
  for (let i = 0; i < 16; i++) {
    const a = -1.4 + (i % 8) * 0.4 + L.r() * 0.2, y = -60 + i * 11 + L.r() * 10, d = 60 + L.r() * 80;
    if (Math.abs(y) < 22 && Math.abs(a) < 0.6) continue;
    const x = -34 + Math.cos(a) * d, z = -20 + Math.sin(a) * d;
    L.box('bark', -34 + Math.cos(a) * d / 2, y - 3, -20 + Math.sin(a) * d / 2, d, 4, 4, { ry: -a, tint: 0xa08870, tile: 6 });
    L.put('oak', x, z, { y: y - 12, s: 3.2, ry: L.r() * 6, ghost: true, many: true, shadow: false });
    if (i % 3 === 0) L.ball('glow', x * 0.8, y - 10, z, 3, { sy: 1.3, tint: 0x806030 });
  }
  for (let i = 0; i < 70; i++) L.ball('glow', L.r.range(-10, 90), L.r.range(-40, 60), L.r.range(-120, 60), L.r.range(0.15, 0.5), { tint: L.r.pick([0xc08030, 0x60c070, 0x6080c0]) });
}
const treeLook = { base: 'space', az: -0.4, el: 0.5, power: 2.6, bodies: [[-0.5, 0.05, 0.12, 0x50a0b0, 1]], hemi: 0.7, amb: 2, shadowR: 30, weather: 'fireflies', fill: 0.22, exp: 1.2, keep: true };
def('treeship', treeLook, 'wonder', L => {
  L.kind = 'room'; L.area(-5, 5, -34, 14); L.height = () => 0;
  L.box('deck', 0, -0.5, -10, 11, 0.5, 50, { tint: 0xd0a880 });
  L.cyl('bark', 0, -6.3, -10, 6, 120, { rx: H, n: 16, tile: 6, tint: 0xa08870 });
  for (let z = 12; z > -34; z -= 6) for (const s of [-1, 1]) { L.box('glow', s * 5.3, 0, z, 0.15, 0.12, 1.5, { tint: 0xa07030 }); }
  for (let z = 8; z > -34; z -= 12) L.light(0, 4, z, 0xffc080, 25, 18);
  L.put('pod', 0, 18, { y: 0, ghost: true }); L.put('pod', 16, -30, { y: 6, ghost: true }); L.put('pod', 20, 0, { y: -8, ghost: true });
  L.box('deck', 9, 5.5, -30, 12, 0.3, 2); L.cyl('steel', 0, 0, -36, 0.08, 200, { tint: 0x222222 });
  L.cyl('planks', 0, 0, -37, 2, 1.2, { tint: 0xc0a070 });
  treeWorld(L);
  L.start(0, 11).stop(-2, 2, 2.5, -8, -2.5, -18, 2, -26, 0, -32).look(40, 10, -60);
});
def('table', treeLook, 'calm', L => {
  L.disc(11, 'deck', 0xd0a880);
  L.cyl('bark', 0, -6, 0, 3, 5.5, { r2: 11, tint: 0xa08870 });
  L.put('banquet', 0, 0, { ry: H });
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; L.ball('glow', Math.cos(a) * 10, 3 + (i % 2), Math.sin(a) * 10, 0.3, { sy: 1.3, tint: 0xc08040 }); }
  L.light(0, 4, 0, 0xffc080, 40, 20); L.light(5, 3, 4, 0x80a0ff, 15, 16);
  for (let i = 0; i < 6; i++) L.put('oak', Math.cos(i) * 22, Math.sin(i * 1.7) * 22 - 10, { y: 8 + i * 2, s: 2.2, ry: i, ghost: true });
  treeWorld(L);
  L.stage = { x: 0, z: 0, r: 2.6, oval: 1.9 }; L.start(0, 5);
});
def('pod', { ...treeLook, bodies: [[-1.4, 0.25, 0.4, 0x40a0a0, 1]], sun: 0x90d0d0, az: -1.3, weather: 'motes' }, 'sorrow', L => {
  L.disc(8, 'grass');
  L.put('pod', 0, 0, { s: 1.8, y: 0.3, ghost: true });
  L.put('bed', -4.5, -3, { ry: 0.9 }); L.put('crate', 5, -3); L.light(0, 4, 0, 0x80c0c0, 25, 16); L.light(3, 2, 4, 0xffc090, 12, 12);
  L.stage = { x: 0, z: 0, r: 2.6 };
});
def('spinship', 'lab', 'mystery', L => {
  L.room(12, 16, 4.5, { wall: 'metal', wtint: 0x9098a0, floor: 'floor', trim: 'steel', ttint: 0x333333, window: [7, 1.2, 3.4] });
  L.backdrop = { sky: 'space', bodies: [[-1.57, 0.12, 0.1, 0x5080c0, 1]] };
  strips(L, 12, 16, 4.5); furnish(L, 12, 16, ['console', 'sofa', 'cargo', 'rack', 'sofa', 'console']);
  L.put('table', 0, -1); L.stage = { x: 0, z: 0.5, r: 2.2 };
});

// ------------------------------------------------------------------ the priest's tale
def('keats', { base: 'lapis', az: -1.75, minEl: 0.75, hemi: 0.6, amb: 1.25, exp: 1.1 }, 'journey', L => {
  L.area(-13, 13, -48, 22).start(0, 18);
  L.land({ amp: 30, rim: 220, rimAt: 300, margin: 120, bumps: 0, tex: { a: 'cobble', b: 'dirt', rock: 'cliff', tintA: 0xe8d8c8, scale: 0.8, mask: (x, z) => smooth((Math.max(Math.abs(x) - 30, Math.abs(z + 20) - 70)) / 10) } });
  L.stop(-6, 8, 7, -4, -7, -18, 6, -30, 0, -42);
  L.row(['house1', 'house2', 'house1'], 14, 26, -50, 1); L.row(['house2', 'house1', 'house4'], -14, 26, -50, -1);
  L.put('cathedral', 0, -66, { ghost: true }); L.put('fountain', 0, -10); L.put('obelisk2', 0, -30, { s: 0.6 });
  for (let z = 16; z > -46; z -= 12) for (const s of [-1, 1]) L.put('lamp', s * 12, z, { light: false });
  L.put('stall', -11, 0, { ry: H, tint: 0xc08060 }); L.put('stall', 11, -16, { ry: -H, tint: 0x6080a0 }); L.put('stall', -11, -34, { ry: H, tint: 0x90a060 });
  L.put('cart', 10, 10, 0.3); L.put('barrel', 12, 4); L.put('barrel', 12.3, 5); L.put('crate', -12, -8, 0.4);
  for (let i = 0; i < 40; i++) L.put(L.r.pick(['house1', 'house2', 'house4']), (i % 2 ? 1 : -1) * L.r.range(35, 120), L.r.range(-160, 60), { ry: L.r() * 3, ghost: true, many: true, s: 1.3 });
  L.crowd = 8; L.look(0, 14, -60);
});
def('airship', { base: 'sunset', az: -1.2, dens: 0.0007, fall: 0.004, shadowR: 80 }, 'journey', L => {
  L.flight = { w: 70, h: 30, speed: 45, alt: 90 };
  L.water = { y: 0, color: 0x06202a, shallow: 0x0c4a48, wave: 0.6 };
  L.height = (x, z) => { const isl = fbm(x * 0.004, z * 0.003, 11, 4); const lane = smooth((Math.abs(x) - 60) / 200); return -30 + Math.max(0, isl - 0.48) * 500 * (0.25 + lane) + (x < -300 ? (-300 - x) * 0.5 : 0); };
  L.terrain = { a: 'grass', b: 'sand', rock: 'cliff', cx: 0, cz: -600, inner: 500, innerZ: 900, size: 3000, tintA: 0xc0b070, scale: 4, n: 200 };
});
def('romance', { base: 'overcast', tint: [1.1, 1.05, 0.8], dens: 0.008, weather: 'rain', wet: 0.25, leaf: 0xe0d060 }, 'mystery', L => {
  L.area(-12, 12, -36, 14).start(0, 12); L.height = () => 0;
  L.box('deck', 0, -0.4, -11, 26, 0.4, 54, { tint: 0x6a5c48, tile: 3 });
  for (let x = -12; x <= 12; x += 6) for (let z = -36; z <= 14; z += 8) L.cyl('planks', x, -6, z, 0.25, 5.7, { n: 6 });
  L.water = { y: -4, color: 0x1a1810, shallow: 0x3a3420, wave: 0.1 };
  L.stop(-6, 4, 6, -8, -5, -20, 3, -31);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) L.put('stilt', s * 17.5, 12 - i * 10 + (s > 0 ? 4 : 0), { y: 0, ry: -s * H, ghost: true });
  for (let i = 0; i < 14; i++) L.put('stilt', L.r.range(-80, 80), L.r.range(-120, -50), { y: L.r() * 2, ry: L.r() * 3, ghost: true, many: true });
  L.put('table', -8, 2, H); L.put('crate', 9, 6); L.put('crate', 10, 7.2, 0.5); L.put('cargo', 9.5, -18); L.put('barrel', -10, -10); L.put('barrel', -10.5, -11); L.put('barrel', 10, -28);
  for (let z = 8; z > -36; z -= 14) { L.put('lamp', -12, z); L.put('lamp', 12, z - 6); }
  L.put('barge', 34, -20, { y: -4, ry: 0.1, ghost: true });
  L.cyl('rust', -30, -4, -60, 2, 60, { r2: 1 }); L.put('airship', -30, -110, { y: 56, ghost: true, shadow: false });
  const h0 = L.height; L.height = () => -3;
  L.scatter('jungle', 40, [-300, 300, -400, -130], { s0: 1.5, s1: 2.5, ghost: true }); L.scatter('jungle', 20, [-300, -90, -130, 100], { s0: 1.5, s1: 2.5, ghost: true });
  L.height = h0; L.look(0, 5, -40);
});
const riverX = z => Math.sin(z * 0.006) * 30;
def('jungle', { base: 'golden', tint: [1.2, 1.1, 0.7], dens: 0.006, fall: 0.02, fog: 0x8a7030, leaf: 0xffd040, weather: 'fireflies', rays: 1, sun: 0xffd890 }, 'journey', L => {
  const len = L.o.len || 700;
  L.flight = { w: 14, h: 0, speed: 26, alt: 0, path: riverX, surface: true };
  L.water = { y: 0, color: 0x2a1c0c, shallow: 0x5a4020, wave: 0.08, flow: [0, 3], chop: 0.6 };
  L.height = (x, z) => { const d = Math.abs(x - riverX(z)) - 24; return d < 0 ? -4 : Math.min(d * 0.25, 6) - 1 + fbm(x * 0.02, z * 0.02, 3) * 14 * smooth(d / 80) + (d < 8 ? d * 0.2 : 1.6); };
  L.terrain = { a: 'mud', b: 'dirt', rock: 'rock', cx: 0, cz: -len / 2, inner: 150, innerZ: len / 2 + 200, tintB: 0xc0a060, scale: 1.5 };
  L.scatter('jungle', 150, [-130, 130, -len - 250, 80], { s0: 1, s1: 1.9, ghost: true, skip: (x, z) => Math.abs(x - riverX(z)) < 36 });
  L.scatter(['palm', 'shrub', 'fern', 'reeds'], 260, [-70, 70, -len - 150, 60], { s0: 1, s1: 2.2, ghost: true, skip: (x, z) => { const d = Math.abs(x - riverX(z)); return d < 27 || d > 50; } });
});
def('flameforest', { base: 'dusk', tint: [1.3, 0.8, 0.7], dens: 0.012, fall: 0.03, fog: 0x2a1410, weather: 'embers', sun: 0xff8050, power: 1.6, hemi: 0.8, hemiC: 0xa06050 }, 'tension', L => {
  const len = L.o.len || 260; L.trail(len, 7, 10);
  L.land({ amp: 14, bumps: 0.8, tex: { a: 'ash', b: 'cracked', rock: 'rock', tintA: 0xb0a0a0, tintB: 0x806860, mask: (x, z) => smooth((Math.abs(x - L.path.x(z)) - 4) / 6) * 0.8 } });
  const off = d => (x, z) => Math.abs(x - L.path.x(z)) < d;
  L.scatter('tesla', 26, [-70, 70, -len - 60, 20], { s0: 0.8, s1: 1.5, skip: off(16), ghost: true });
  L.scatter(['charred', 'deadtree', 'bestos'], 110, [-60, 60, -len - 40, 20], { s0: 0.8, s1: 1.6, skip: off(9), ghost: true });
  L.scatter(['flameplant', 'rock1'], 160, [-30, 30, -len - 20, 10], { s0: 0.6, s1: 1.4, skip: off(7.5), ghost: true });
  for (let z = -20; z > -len; z -= 45) { const x = L.path.x(z) + 9; L.fire(x, L.height(x, z), z, 2); L.put('bestos', L.path.x(z) - 11, z - 15, { ghost: true, s: 1.4 }); }
  L.teslas = L.items.filter(i => i.m === 'tesla');
});
function cleftLand(L, edge = 22) {
  L.land({ amp: 8, bumps: 0.7, rim: 0, fn: (x, z, h) => { const e = edge + Math.sin(z * 0.05) * 3 + noise(z * 0.2, 1, 3) * 2; const far = 260 + Math.sin(z * 0.01) * 30;
    if (x > e && x < far) return Math.max(-220, h - (x - e) * 25) + fbm(x * 0.05, z * 0.05, 2) * 16 * smooth((x - e) / 8);
    if (x >= far) return 20 + (x - far) * 0.3 + fbm(x * 0.01, z * 0.01, 5) * 60;
    return h; }, tex: { a: 'gravel', b: 'grass', rock: 'cliff', tintA: 0xc8b0a0, tintB: 0xb0a070, tintR: 0xc8a898, n: 220, inner: 200 } });
}
def('cleft', { base: 'lapis', az: -0.5, dens: 0.0012 }, 'wonder', (L, o) => {
  L.area(-22, 14, -40, 20).start(-6, 16); cleftLand(L, 24);
  L.stop(8, 8, 10, -6, -8, -10, 6, -22, -10, -28, 8, -34, -2, -36);
  L.water = { y: -205, color: 0x203038, shallow: 0x405860, x: 140, w: 260, d: 3000 };
  for (let z = -300; z < 200; z += 55) { L.put('crag', 275, z, { y: -10, ry: -H, s: 2.2, ghost: true }); }
  for (let z = -60; z < 160; z += 70) L.emit('mist', 60, -30, z - 100, 8, 0xc0c8e0);
  L.extras.push({ k: 'falls', x: 262, y: 20, z: -120, w: 30, h: 220 });
  if (o.chapel) { L.put('chapel', -2, -46, { ry: 0.3 }); L.put('campfire', 4, -30); }
  else { L.put('tent', -14, -4, { ry: 0.6 }); L.put('campfire', -10, 2); L.put('grave', -15, 10, 0.4); L.put('cargo', -16, -8); }
  if (o.cast?.includes('beta')) L.put('wreckage', -40, -60, { ry: 0.5, ghost: true });
  L.scatter(['rock1', 'rock2', 'rock3'], 40, [-80, 18, -100, 60], { s0: 0.5, s1: 1.6 });
  L.scatter(['pine', 'deadtree', 'bush'], 70, [-140, -26, -160, 80], { s0: 0.8, s1: 1.5 });
  L.look(120, -20, -60);
});
def('village', { base: 'overcast', dens: 0.006, tint: [1.05, 1, 0.95] }, 'mystery', L => {
  L.area(-20, 16, -26, 20).start(0, 17); cleftLand(L, 26);
  L.stop(-6, 8, 6, 4, -10, -4, 2, -6, 10, -12, -6, -16, 4, -21, -13, 12);
  for (const [x, z] of [[-16, 2], [-17, -12], [-12, -26], [0, -29], [12, -27], [14, -2], [-18, 16], [13, 14]]) L.put('hut', x, z, { ry: Math.atan2(-x, -z), s: 0.9 + L.r() * 0.3 });
  L.scatter(['rock1', 'rock3', 'bush', 'fern'], 50, [-60, 20, -70, 50], { s0: 0.5, s1: 1.2 });
  L.scatter('pine', 40, [-120, -30, -120, 60]);
  for (let z = -300; z < 200; z += 55) L.put('crag', 275, z, { y: -10, ry: -H, s: 2.2, ghost: true });
  if (L.o.mood === 'dusk') L.put('campfire', 0, -1, { s: 1.5 });
  L.crowd = 8; L.crowdOf = ['bikura', 'bikura2']; L.stage = { x: 0, z: 6, r: 3.2 };
});
def('descent', { base: 'sunset', az: 0.2, dens: 0.0025, fall: 0.006, fogY: -60, fogSun: 0.25, weather: 'dust', wind: 2 }, 'tension', L => {
  // a ledge path cut along the cliff, falling as it goes
  const len = L.o.len || 150; L.trail(len, 3.2, 5);
  const drop = z => z * 0.22;
  L.height = (x, z) => { const d = x - L.path.x(z); const y = drop(z); return d < -4.5 ? y + Math.min(120, (-d - 4.5) * 6) + noise(z * 0.1, x * 0.1, 1) * 3 : d > 4.5 ? y - Math.min(200, (d - 4.5) * 8) + smooth((d - 170) / 40) * (260 + fbm(z * 0.01, x * 0.01, 4) * 80) : y; };
  L.terrain = { a: 'gravel', b: 'dirt', rock: 'cliff', cx: 0, cz: -len / 2, inner: 60, innerZ: len / 2 + 60, tintR: 0xc0a090, n: 200 };
  for (let z = 150, i = 0; z > -len - 500; z -= 70, i++) { L.put('crag', 190 + (i % 3) * 15, z, { y: drop(z) - 60, ry: -H + (i % 3 - 1) * 0.25, s: 3.2, ghost: true, shadow: false, tint: 0xb09888 }); L.put('crag', 215, z - 30, { y: drop(z) - 10, ry: -H, s: 3.5, ghost: true, shadow: false, tint: 0xa08878 }); }
  for (let z = 0; z > -len; z -= 6) { const x = L.path.x(z) - 4.6; L.cyl('bark', x, drop(z) - 2, z, 0.12, 30, { n: 5, tint: 0x807050, rz: 0.1 }); if (z % 12 === 0) L.put('fern', x + 0.8, z, { ghost: true, s: 1.3 }); }
  for (let z = -30; z > -len; z -= 40) L.emit('mist', 40, drop(z) - 25, z, 6, 0xd0b0a0);
});
def('basilica', { base: 'hall', fog: 0x140c10, dens: 0.01, sun: 0xffb070, power: 2.2, az: -1.3, el: 0.5, weather: 'motes', shadowR: 40 }, 'sacred', L => {
  L.room(34, 80, 26, { wall: 'pale', wtint: 0x9a8a88, floor: 'flag', ftint: 0x8a8088, ceil: 'pale', ctint: 0x6a5a60, trim: false, wtile: 8 });
  hallDress(L, 34, 80, 26, { step: 10, inset: 5 });
  const cols = [0xc02040, 0x2040c0, 0xc08020, 0x20a060, 0x8030c0];
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = 30 - i * 10, c = cols[(i + (s > 0 ? 2 : 0)) % 5]; L.box('glow', s * 16.9, 6, z, 0.1, 14, 4, { tint: c }); L.shaft(s * 16, 16, z, s * 3, 0, z + 3, 2.4, c, 0.1); if (i % 2 === 0) L.light(s * 10, 6, z, c, 80, 26); }
  L.cyl('glow', 0, 17, -39.9, 7, 0.1, { rx: H, tint: 0xa06020, n: 32 });
  L.put('altar', 0, -30, { s: 1.5 }); L.put('cross', 0, -33, { y: 5, s: 2.2 }); L.light(0, 8, -27, 0xffc080, 150, 40); L.shaft(0, 20, -39, 0, 0, -18, 4, 0xffb060, 0.1);
  L.start(0, 34).stop(-5, 18, 6, 0, 0, -22).look(0, 9, -32);
});
def('labyrinth', { base: 'hall', ibl: 'works', iblTint: [1.2, 0.6, 0.6], fog: 0x1a0608, dens: 0.014, sun: 0xff9080, power: 1.4, hemiC: 0xc07070, hemi: 1.1, exp: 1.7, fill: 0.35, weather: 'motes' }, 'dread', L => {
  L.room(22, 90, 22, { wall: 'pale', wtint: 0x5a5058, floor: 'pale', ftint: 0x4a4048, trim: false, wtile: 10, ftile: 8 });
  for (let i = 0; i < 260; i++) { const z = L.r.range(-44, 10), s = L.r() < 0.5 ? -1 : 1, y = L.r.range(0.5, 20); if (L.r() < 0.25) L.put('cruciform', L.r.range(-10, 10), z, { y: 21.8, rx: H, s: 3 + L.r() * 3, many: true, shadow: false }); else L.put('cruciform', s * 10.9, z, { y, ry: -s * H, rz: L.r.range(-0.3, 0.3), s: 2.5 + L.r() * 4, many: true, shadow: false }); }
  for (let z = 5; z > -45; z -= 12) L.light(0, 6, z, 0xff5040, 70, 30);
  for (let z = 40; z > 12; z -= 9) for (const s of [-1, 1]) L.put('torch', s * 6, z);
  L.start(0, 40).stop(-3, 28, 3, 16, -2, 4, 2, -8, 0, -18, 0, -27); L.shrikeAt = { x: 0, z: -36 }; L.look(0, 4, -36);
});

// ------------------------------------------------------------------ Keats in wartime
def('spaceport', 'rain', 'tension', L => {
  L.area(-24, 24, -30, 22).start(0, 16);
  L.land({ amp: 20, rim: 150, rimAt: 300, bumps: 0, tex: { a: 'floor', b: 'mud', rock: 'rock', scale: 2, mask: (x, z) => smooth((Math.max(Math.abs(x) - 40, Math.abs(z) - 50)) / 6) } });
  L.stop(-8, 6, 8, 0, -10, -12, 6, -18, 0, -26);
  L.put('landingpad', -48, 10, { y: -0.1, ghost: true }); L.put('ship', -48, 10, { y: 5, ry: 0.6, ghost: true });
  L.put('dropship', 45, -20, { ry: -0.5, ghost: true }); L.put('dropship', 50, 25, { ry: -1, ghost: true }); L.put('hangar', -50, -60, { ry: 0.5, ghost: true }); L.put('hangar', 55, -70, { ry: -0.5, ghost: true });
  for (let i = 0; i < 6; i++) L.put(i % 2 ? 'ship' : 'dropship', -150 + i * 60, -160 - (i % 3) * 40, { y: i % 2 ? 5 : 0, ry: i, ghost: true, s: 1.5 });
  L.put('skimmer', 14, -24, { y: 0.9, ry: -0.7, solid: [2.5, 4.5] });
  for (let x = -30; x <= 30; x += 6.5) if (Math.abs(x) > 4) L.put('barrier', x, -32, { s: 1.2 });
  L.field(0, 4, -36, 120, 8, 0, 0x8040ff);
  L.scatter(['shack', 'tent'], 90, [-150, 150, -150, -45], { ghost: true });
  for (const [x, z] of [[-18, -4], [-19, -1], [18, 10], [-16, -22], [17, -8]]) { L.put('cargo', x, z, 0.3); L.put('container', x * 1.45, z, { ry: 0.1, tint: L.r.pick([0x806040, 0x405870, 0x704040]) }); }
  for (const [x, z] of [[-22, 18], [22, 18], [-22, -28], [22, -28]]) { L.cyl('steel', x, 0, z, 0.2, 12, { tint: 0x333333 }); L.box('glow', x, 12, z, 2, 0.6, 0.6, { tint: 0xc0c8d0 }); L.light(x * 0.8, 10, z * 0.8, 0xc0d0ff, 120, 40); }
  L.crowd = 10; L.crowdAt = [0, -42, 40, 6];
});
def('keatsair', { base: 'rain', dens: 0.0022, fall: 0.006, shadowR: 80 }, 'tension', L => {
  const len = L.o.len || 900; L.flight = { w: 50, h: 25, speed: 50, alt: 55 };
  L.height = (x, z) => (fbm(x * 0.004, z * 0.004, 8, 4) - 0.5) * 50 - (Math.abs(x - 120 - Math.sin(z * 0.004) * 40) < 30 ? 12 : 0) ;
  L.terrain = { a: 'grass', b: 'mud', rock: 'rock', cx: 0, cz: -len / 2, inner: 400, innerZ: len / 2 + 300, size: 2500, scale: 4, tintA: 0x90a080, n: 180 };
  L.water = { y: -9, color: 0x10181c, shallow: 0x20303a, wave: 0.2 };
  L.scatter(['shack', 'tent'], 500, [-300, 300, -len * 0.6, 100], { s0: 1.5, s1: 2.5, ghost: true, shadow: false });
  L.scatter(['house1', 'house2', 'house4'], 160, [-350, 350, -len - 500, -len * 0.6], { s0: 1.5, s1: 2.6, ghost: true, shadow: false });
  for (let i = 0; i < 8; i++) { const x = L.r.range(-200, 200), z = -L.r() * len; L.emit('smoke', x, L.height(x, z), z, 6); }
  L.put('spiretemple', 60, -len - 350, { ghost: true, s: 1.2 });
  for (let i = 0; i < 3; i++) { const z = -300 - i * 300; L.put('bridge', 120 + Math.sin(z * 0.004) * 40, z, { y: -8, s: 2.2, ghost: true }); }
});
def('ruins', { base: 'rain', fog: 0x24262c }, 'sorrow', L => {
  L.area(-20, 20, -26, 20).start(0, 17);
  L.land({ amp: 10, bumps: 0.5, tex: { a: 'ash', b: 'flag', rock: 'rock', tintB: 0x707070 } });
  L.stop(-7, 8, 7, 0, -6, -10, 4, -20);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = Math.cos(a) * 26, z = Math.sin(a) * 30 - 4; L.put(i % 3 ? 'ruinwall' : 'gothicpillar', x, z, { ry: -a + H, s: i % 3 ? 1.6 : 1.2, tint: 0x55504e, ghost: true }); }
  L.scatter(['rubble', 'pillar2'], 22, [-24, 24, -30, 22], { s0: 0.6, s1: 1.3, pad: 3 });
  L.cyl('castle', 10, -2, -60, 12, 40, { r2: 8, n: 8, tint: 0x403a40, rz: 0.25 });
  for (let i = 0; i < 7; i++) L.box('steel', -30 + i * 10, -2, -48 - (i % 3) * 8, 2, 25 + (i * 7) % 20, 2, { rz: (i - 3) * 0.2, rx: 0.3 * ((i % 2) - 0.5), tint: 0x2a2628 });
  for (const [x, z] of [[-14, -18], [15, 6], [12, -24]]) { L.fire(x, 0, z, 2.2); L.emit('smoke', x, 3, z, 2.5); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; L.put('house4', Math.cos(a) * 70, Math.sin(a) * 70, { ry: -a - H, ghost: true, many: true, tint: 0x777777, s: 1.4 }); }
  L.mover('skimmer', { orbit: [0, 30, -20, 50], speed: 0.1 });
});
def('bar', 'warm', 'tavern', L => {
  L.room(22, 18, 5, { wall: 'brick', wtint: 0x9a8070, floor: 'planks', ftint: 0x9a8070, ceil: 'wood', ctint: 0x604030, window: [12, 1, 3.6] });
  L.backdrop = { sky: 'night', gain: 1.5 };
  for (let x = -9; x <= 9; x += 4.5) L.box('wood', x, 4.5, 0, 0.4, 0.5, 18, { tint: 0x604030 });
  L.put('bar', -8.5, 0, { ry: H });
  for (const [x, z] of [[8.5, -6], [8.5, 6], [-3, 7.5], [4, 7.5]]) { L.put('table', x, z, { ry: x > 8 ? H : 0 }); L.put('chair', x - 1.2, z + (x > 8 ? 0 : -1), 1); }
  L.put('barrel', 10, 0); L.put('barrel', 10, 1); L.put('barrel', -10, 7.5);
  for (const [x, z] of [[-4, -3], [4, -3], [0, 3]]) { L.put('chandelier', x, z, { y: 3.6, s: 0.6 }); L.light(x, 3.3, z, 0xffa860, 30, 16, true); }
  L.start(0, 5); L.arena = { x: 0, z: -1, r: 7 };
});
def('barge', { base: 'golden', az: -2.4, dens: 0.0018 }, 'journey', L => {
  deck(L, 10, 34, { depth: 3 });
  L.water = { y: -2.5, color: 0x0c2028, shallow: 0x2a4a48, wave: 0.12, flow: [0, 4] };
  L.walk = L.height;
  L.height = (x, z) => { const d = Math.abs(x) - 110 - Math.sin(z * 0.01) * 20; return d < 0 ? -8 : d * 0.08 + fbm(x * 0.006, z * 0.006, 3) * 60 * smooth(d / 200); };
  L.terrain = { a: 'grass', b: 'dirt', rock: 'rock', cx: 0, cz: 0, inner: 300, innerZ: 400, tintA: 0xd0b070 };
  L.scroll = 3;
  // awning and cabin
  for (const s of [-1, 1]) for (const z of [-6, 2, 10]) L.cyl('steel', s * 4.4, 0, z, 0.08, 4.2, { tint: 0xd4a64a, n: 8, solid: true });
  for (let i = 0; i < 9; i++) L.box('cloth', -4 + i, 4.2 + 0.5 * Math.cos((i - 4) / 4 * 1.5), 2, 1, 0.05, 17, { tint: i % 2 ? 0xd8a040 : 0xa01818, tile: 1 });
  L.put('table', 0, 3, H); L.put('table', -2.5, 8); L.put('chair', 1.2, 3, -H); L.put('chair', -1.2, 2.6, H);
  L.box('wood', 0, 0, 15, 8, 3.2, 4, { tint: 0xc08868, solid: true }); L.box('steel', 0, 3.2, 15, 8.6, 0.25, 4.6, { tint: 0xd4a64a }); L.ball('gloss', 0, 3.4, 15, 3, { half: true, tint: 0x901818, sz: 0.7 });
  for (let i = 0; i < 3; i++) L.box('glow', -2.5 + i * 2.5, 1.2, 12.98, 1.2, 1.3, 0.05, { tint: 0x805020 });
  L.bounds.z1 = 12.6;
  L.mover('manta', { at: [-7, -2.3, -42], bob: 1 }); L.mover('manta', { at: [7, -2.3, -46], bob: 1.3 });
  L.extras.push({ k: 'rope', a: [-2, 1, -24], b: [-7, -2, -38] }, { k: 'rope', a: [2, 1, -24], b: [7, -2, -42] });
  L.banks = { models: ['oak', 'elm', 'reeds', 'anthill'], x: 125 };
  L.start(0, -14, 0).stop(-2.5, -9, 2.5, -4, 2.8, 4, -2.8, 1, 0, 10.5); L.stage = { x: 0, z: -9, r: 2.8 }; L.look(0, 3, 10);
});

// ------------------------------------------------------------------ the soldier's tale
def('agincourt', { base: 'overcast', dens: 0.007, fall: 0.03, tint: [0.95, 1, 1.05], power: 1.6, minEl: 0.45, sat: 0.85, wet: 0.3 }, 'battle', L => {
  L.area(-22, 22, -24, 20).start(0, 12);
  L.land({ amp: 16, bumps: 0.5, tex: { a: 'mud', b: 'grass', rock: 'rock', tintB: 0x9a9a70, mask: (x, z) => smooth((Math.hypot(x, z) - 18) / 25) + (fbm(x * 0.1, z * 0.1, 1) - 0.5) * 0.8 }, grass: { color: 0x3a4a20, tip: 0x8a8a50, tall: 0.4, density: 0.6, mask: (x, z) => smooth((Math.hypot(x, z) - 16) / 10) } });
  L.arena = { x: 0, z: 0, r: 16 };
  for (let x = -40; x <= 40; x += 6.5) if (Math.abs(x) > 8) L.put('stakes', x, 4 + Math.abs(x) * 0.1, { ry: PI, ghost: Math.abs(x) > 22 });
  for (let i = 0; i < 26; i++) { const far = i % 2; L.put('banner', L.r.range(-60, 60), far ? -L.r.range(30, 60) : L.r.range(24, 40), { tint: far ? L.r.pick([0x2a40a0, 0xc0a030, 0xa02020]) : L.r.pick([0xb02020, 0xe0e0e0]), ghost: true, ry: L.r() }); }
  L.scatter(['oak', 'elm', 'deadtree'], 120, [-200, 200, -200, 150], { skip: (x, z) => Math.abs(x) < 55, s0: 1, s1: 1.6, ghost: true });
  L.put('tent', -30, 34, { ghost: true, tint: 0xc08080 }); L.put('tent', 28, 36, { ghost: true }); L.put('cart', -26, 14, { ry: 1, ghost: true });
  L.keepClear = (x, z) => Math.hypot(x, z) < 18;
  L.extras.push({ k: 'arrows' });
  L.battle = { a: 'bowman', b: 'soldier', n: 10 };
});
def('woods', { base: 'golden', az: -2.0, dens: 0.012, fall: 0.05, leaf: 0xd8a060, rays: 1.2, weather: 'motes', fogSun: 1 }, 'battle', L => {
  L.area(-14, 14, -14, 14).start(0, 8); L.arena = { x: 0, z: 0, r: 11 };
  L.land({ amp: 10, bumps: 0.4, tex: { a: 'dirt', b: 'mud', rock: 'rock' } });
  L.keepClear = (x, z) => Math.hypot(x, z) < 15;
  L.scatter(['deadtree', 'oak', 'deadtree', 'elm'], 160, [-90, 90, -90, 90], { s0: 0.9, s1: 1.5, ghost: true });
  L.scatter(['fern', 'bush', 'rock1', 'log'], 60, [-40, 40, -40, 40], { ghost: true });
  L.put('log', -9, -9, { ry: 0.7 });
  for (let i = 0; i < 5; i++) L.shaft(-20 + i * 3, 30, -25 + i * 6, -4 + i * 3, 0, -8 + i * 5, 2.5, 0xffc080, 0.06);
});
def('olympus', { base: 'clear', tint: [1.3, 0.85, 0.7], fog: 0x8a5a48, dens: 0.0015, bodies: [[-1.2, 0.4, 0.03, 0xc0b0a0, 0]] }, 'mystery', L => {
  L.area(-18, 18, -24, 18).start(0, 15); L.height = () => 0; L.walk = L.height;
  L.box('floor', 0, -1, -3, 40, 1, 46, { tile: 6, tint: 0xa09890 });
  L.box('concrete', 0, -30, -3, 38, 29, 44, { tint: 0x807068 });
  for (const s of [-1, 1]) { L.box('concrete', s * 19.5, 0, -3, 0.6, 1.1, 46, { tint: 0x908880 }); L.box('glow', s * 19.1, 0.9, -3, 0.05, 0.08, 44, { tint: 0x803020 }); }
  L.box('concrete', 0, 0, -25.5, 40, 1.1, 0.6, { tint: 0x908880 });
  L.height = (x, z) => -60 + fbm(x * 0.004, z * 0.004, 6, 5) * 120 - (1 - smooth((Math.hypot(x, z + 500) - 200) / 300)) * 80 + smooth((z - 100) / 400) * 200;
  L.terrain = { a: 'gravel', b: 'sand', rock: 'cliff', cx: 0, cz: -200, inner: 300, innerZ: 400, size: 2500, tintA: 0xd08060, tintB: 0xc07050, tintR: 0xc07858, scale: 5 };
  L.stop(-8, 6, 8, -2, -6, -12, 4, -20);
  L.box('concrete', -26, 0, 0, 12, 16, 50, { tint: 0x8a8078, tile: 6 }); L.box('concrete', 0, 0, 28, 60, 22, 14, { tint: 0x8a8078, tile: 6 });
  for (let i = 0; i < 8; i++) L.box('glow', -19.95, 5 + (i % 2) * 5, -20 + i * 5, 0.1, 1.2, 3.5, { tint: 0x806040 });
  for (const z of [8, -4, -16]) { L.put('console', -16.5, z, H); L.put('banner', -16, z + 5, { tint: 0x802020, ry: H }); }
  L.put('holopit', 12, 8, { ry: -H }); L.extras.push({ k: 'holo', x: 12, y: 0.2, z: 8, globe: true });
  L.put('statue', 0, -6, { tint: 0xc0a090 }); L.put('cargo', 15, -14); L.put('cargo', 15.5, -12, 0.4);
  L.mover('dropship', { orbit: [60, 10, -150, 120], speed: 0.05 });
  L.look(20, -10, -200);
});
def('qom', { base: 'clear', az: -2.4, dens: 0.002, weather: 'dust' }, 'battle', L => {
  L.area(-24, 24, -24, 24).start(0, 10); L.arena = { x: 0, z: 0, r: 18 };
  L.land({ amp: 10, rim: 120, rimAt: 300, margin: 80, bumps: 0, tex: { a: 'tiles', b: 'sand', rock: 'cliff', tintA: 0xd8c8b0, scale: 1.2, mask: (x, z) => smooth((Math.max(Math.abs(x), Math.abs(z)) - 40) / 5) } });
  L.put('mosque', 0, -62, { ghost: true, s: 1.3 });
  for (const s of [-1, 1]) for (let z = -30; z <= 30; z += 21) L.put('arcade', s * 32, z, { ry: H, s: 1.2, ghost: true });
  L.put('dropship', 0, -6, { ry: 0.4, s: 0.6, solid: 3.5 });
  L.extras.push({ k: 'dome', x: 0, y: 0, z: -4, r: 11, color: 0x50a0ff }); L.core = { x: 0, z: -4, r: 11 };
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; L.put(i % 2 ? 'barrier' : 'sandbags', Math.cos(a) * 15, Math.sin(a) * 15, -a + H); }
  for (const [x, z] of [[-27, -27], [27, -27], [-27, 27], [27, 27]]) L.put('palm', x, z, { ghost: true, s: 1.3 });
});
def('bressia', { base: 'storm', tint: [1.1, 0.95, 0.85], dens: 0.008, weather: 'ash', power: 1.5, sun: 0xffc8a0, minEl: 0.5, wet: 0.4 }, 'battle', L => {
  L.area(-26, 26, -28, 22).start(0, 16); L.arena = { x: 0, z: -2, r: 20 };
  L.land({ amp: 25, rim: 150, rimAt: 200, bumps: 1, fn: (x, z, h) => h - 1.2 * Math.exp(-((x - 8) ** 2 + (z + 6) ** 2) / 20) - Math.exp(-((x + 10) ** 2 + (z - 2) ** 2) / 14), tex: { a: 'mud', b: 'ash', rock: 'rock' } });
  L.gate(0, 21, PI, 0x4080ff);
  for (const [m, x, z, r] of [['sandbags', -8, 8, 0.2], ['sandbags', 9, 10, -0.3], ['barrier', -14, -6, 0.6], ['barrier', 14, -4, -0.5], ['tank', -4, -14, 2.6], ['rock2', 16, -18, 0], ['cargo', 2, 2, 0.5], ['barrier', -18, 12, 1.2], ['sandbags', 10, -20, 0]]) L.put(m, x, z, r);
  L.put('bunker', -34, -30, { ry: 0.6, ghost: true });
  for (const [x, z, r] of [[-45, -10, 1], [40, -40, -0.6], [30, 40, 2], [-20, -70, 0.3]]) { L.put('dropship', x, z, { ry: r, rz: 0.25, dy: -1.5, ghost: true, tint: 0x555555 }); L.fire(x, L.height(x, z) + 3, z, 5); L.emit('smoke', x, 8, z, 5); }
  L.scatter(['charred', 'rock1', 'rock2', 'rubble'], 60, [-90, 90, -90, 70], { skip: (x, z) => Math.abs(x) < 28 && Math.abs(z) < 30, ghost: true, s0: 1, s1: 2 });
  L.extras.push({ k: 'barrage' });
});
def('wreck', { base: 'works', fog: 0x140606, dens: 0.02, sun: 0xff9080, hemiC: 0xc08080, weather: 'embers' }, 'tension', (L, o) => {
  const shell = { wall: 'metal', wtint: 0x8a9098, floor: 'floor', ftint: 0x9098a0, ceil: 'metal', ctint: 0x60666e, trim: 'steel', ttint: 0x222222 };
  if (o.arena) {
    L.room(30, 30, 7, shell); L.start(0, 10); L.arena = { x: 0, z: 0, r: 11 };
    for (const [x, z] of [[-7, -5], [7, -6], [-8, 5], [8, 6]]) { L.put('bed', x, z, 0.3 * x / 8); L.cyl('glow', x, 5, z, 1, 0.15, { tint: 0x60a0c0 }); L.light(x, 4.5, z, 0x80c0ff, 25, 14); }
    for (let i = 0; i < 5; i++) { L.put(i % 2 ? 'console' : 'rack', -13.8, -10 + i * 5, H); L.put(i % 2 ? 'machine' : 'console', 13.6, -10 + i * 5, -H); }
    L.light(0, 5, -12, 0xff3020, 40, 25, true); L.put('cargo', 0, -2); strips(L, 20, 30, 7, 0x806060); L.lookOver = { exp: 1.9, hemi: 1.3, hemiC: 0xa0a8c0, power: 1.6, sun: 0xffc0b0, fill: 0.35, amb: 1.5 };
    return;
  }
  const len = o.len || 180; L.corridor(len, 9, 5, shell); const cz = -len / 2;
  for (let z = 6; z > -len - 6; z -= 6) {
    for (const s of [-1, 1]) L.box('steel', s * 4.3, 0, z, 0.5, 5, 0.6, { tint: 0x33363a });
    L.box('steel', 0, 4.6, z, 9, 0.4, 0.6, { tint: 0x33363a });
    const red = (z / 6) % 2 === 0; L.box('glow', 0, 4.55, z - 3, 2, 0.05, 0.3, { tint: red ? 0xc01810 : 0x6080a0 });
    if (z % 12 === 0) L.light(0, 3.8, z - 3, red ? 0xff3020 : 0x90b0ff, 22, 16, red);
    const k = L.r(); if (k < 0.3) L.put('pipes', 4.2, z - 3, { ry: -H, s: 0.55, y: 0.5 }); else if (k < 0.5) L.put('bed', -3.6, z - 3, { ry: 0.1 }); else if (k < 0.65) L.emit('smoke', 3.5, 0.5, z, 0.6, 0x303030); else if (k < 0.75) L.fire(-3.8, 0, z - 2, 1);
  }
  L.box('glow', 0, 0.5, cz - len / 2 - 7.9, 4, 3.5, 0.1, { tint: 0x305080 });
});
def('reentry', { base: 'space', bodies: [[-1.57, -1.25, 1.15, 0x3a70b0, 1]], az: -0.3, el: 0.3, war: 1, neb1: [0.1, 0.1, 0.3] }, 'battle', L => {
  L.flight = { w: 50, h: 30, speed: 70, reentry: true };
  L.put('warship', 250, -300, { y: 80, ry: 2.5, ghost: true, shadow: false }); L.put('warship', -350, -900, { y: 150, ry: 1, ghost: true, shadow: false });
});
function poetsCity(L, alive, len = 40) {
  const r = L.r, white = alive ? [1, 0.97, 0.92] : [0.85, 0.78, 0.7];
  for (let z = 20; z > -len - 20; z -= 16) for (const s of [-1, 1]) {
    const k = r();
    const m = alive ? r.pick(['colonnade', 'arcade', 'house2', 'temple']) : r.pick(['colonnade', 'ruinwall', 'arcade', 'ruinwall']);
    if (m === 'temple') L.put(m, s * 36, z, { ry: -s * H, ghost: true, tint: white });
    else L.put(m, s * (m === 'house2' ? 24 : 20), z, { ry: -s * H, ghost: true, tint: white, s: m === 'ruinwall' ? 1.3 : 1 });
    if (alive) { L.put(k < 0.5 ? 'statue' : 'lamp', s * 15.5, z - 8, { ry: -s * H }); if (k > 0.6) L.put('banner', s * 17, z, { tint: r.pick([0xa03050, 0x305090, 0xc09030]), ry: -s * H }); }
    else if (k < 0.6) L.put(k < 0.3 ? 'pillar2' : 'pillar', s * 16, z - 8, { ry: r() * 3, ghost: true });
  }
  for (let i = 0; i < 30; i++) L.put(r.pick(['temple', 'dome', 'obelisk2', 'house2']), (i % 2 ? 1 : -1) * r.range(50, 160), r.range(-len - 150, 60), { ry: r() * 3, s: r.range(1, 1.8), ghost: true, many: true, tint: white });
}
def('poets', { base: 'golden', az: -2.3, dens: 0.002, weather: 'dust' }, 'sorrow', (L, o, mode) => {
  const alive = !!o.alive;
  if (mode === 'trek') {
    const len = o.len || 200; L.trail(len, 9, 0.01);
    L.land(dunes({ margin: 150, bumps: 0.1, tex: { a: 'flag', b: 'sand', rock: 'cliff', tintA: 0xc8b8a8, tintB: 0xd8c0a0, scale: 1.2, mask: (x, z) => smooth((Math.abs(x) - 10) / 8) + (fbm(x * 0.08, z * 0.08, 2) - 0.5) } }));
    poetsCity(L, false, len); L.put('dome', 0, -len - 40, { ghost: true, s: 1.4 });
    return;
  }
  L.area(-16, 16, -44, 20).start(0, 17);
  L.land(dunes({ margin: 150, bumps: alive ? 0 : 0.15, tex: { a: alive ? 'tiles' : 'flag', b: alive ? 'flag' : 'sand', rock: 'cliff', tintA: 0xd8ccb8, tintB: alive ? 0xc0b0a0 : 0xe0c8a8, scale: 1.2, mask: (x, z) => smooth((Math.abs(x) - 14) / 10) + (alive ? 0 : (fbm(x * 0.07, z * 0.07, 2) - 0.45) * 1.5) } }));
  poetsCity(L, alive);
  L.stop(-6, 8, 6, 0, -7, -10, 7, -18, -5, -27, 5, -34, 0, -40);
  L.put('fountain', 0, -14, { s: 0.8 }); if (alive) { L.put('statue', 0, -14, { y: 2.6, s: 0.7, ghost: true }); L.crowd = 10; }
  L.put('dome', 0, -72, { ghost: true, s: 1.3 });
  if (o.tree) { L.put('thornTree', 120, -420, { ghost: true, s: 1.3, shadow: false }); L.put('obelisk', -90, -300, { ghost: true, s: 1.5 }); L.put('monolith', 30, -380, { ghost: true, s: 1.4 }); }
  if (!alive) L.scatter(['rock3', 'rubble'], 8, [-15, 15, -40, 15], { s0: 0.4, s1: 0.7, tint: 0xd0c0b0 });
  L.look(0, 12, -70);
});
def('moor', { base: 'sunset', az: -2.2, dens: 0.0025, weather: 'dust' }, 'battle', (L, o) => {
  L.area(-26, 26, -28, 22).start(0, 16); L.arena = { x: 0, z: -2, r: 20 }; L.stage = { x: 0, z: 0, r: 2.2 };
  L.land(dunes({ bumps: 0.6, valley: [90, 60, 0.5] }));
  tombsValley(L, -80);
  if (!o.shrike) {
    for (const [m, x, z, r] of [['sandbags', -10, -8, 0.3], ['sandbags', 10, -10, -0.3], ['barrier', 0, -16, 0], ['tank', -16, -20, 2.8], ['tank', 17, -2, -2], ['cargo', 6, 4, 0.2], ['rock2', -12, 8, 0], ['barrier', 14, 10, 0.8]]) L.put(m, x, z, r);
    L.put('dropship', -30, -50, { ry: 0.5, ghost: true }); L.put('dropship', 32, -48, { ry: -0.5, ghost: true });
    L.put('dome', 70, 30, { ghost: true, s: 1.5 });
  } else { L.put('thornTree', -60, -260, { ghost: true, shadow: false }); L.shrikeAt = { x: 1.5, z: -3 }; }
  L.scatter(['rock1', 'rock2', 'rock3'], 40, [-90, 90, -120, 60], { skip: (x, z) => Math.hypot(x, z) < 30, ghost: true, s0: 0.8, s1: 2.5 });
});

// ------------------------------------------------------------------ the poet's tale
def('hoolie', { base: 'dusk', az: -1.9, dens: 0.002, weather: 'gossamer', stars: 1 }, 'sorrow', L => {
  const len = L.o.len || 800, px = z => Math.sin(z * 0.004) * 40;
  L.flight = { w: 26, h: 0, speed: 30, alt: 0, path: px, surface: true };
  L.water = { y: 0, color: 0x0a1420, shallow: 0x1c3040, wave: 0.1, flow: [0, 3], chop: 0.7 };
  L.height = (x, z) => { const d = Math.abs(x - px(z)) - 48; return d < 0 ? -6 : 1 + d * 0.05 + fbm(x * 0.006, z * 0.006, 9) * 50 * smooth(d / 250); };
  L.terrain = { a: 'grass', b: 'dirt', rock: 'rock', cx: 0, cz: -len / 2, inner: 250, innerZ: len / 2 + 250, tintA: 0xe0a060, scale: 2.5 };
  for (let i = 0; i < 26; i++) { const z = -80 - L.r() * 220, x = px(z) + 62 + L.r() * 80; L.put(L.r.pick(['house1', 'house4', 'ruinwall']), x, z, { ry: L.r() * 3, tint: 0x4a4440, ghost: true, many: true, s: 1.3 }); if (i % 4 === 0) { L.fire(x, L.height(x, z) + 4, z, 6); L.emit('smoke', x, 10, z, 5); } }
  L.scatter('anthill', 50, [-250, 250, -len - 200, -300], { s0: 0.8, s1: 1.6, ghost: true, skip: (x, z) => Math.abs(x - px(z)) < 60 });
  L.scatter(['oak', 'deadtree'], 80, [-250, 250, -len - 200, 50], { s0: 1.2, s1: 2, ghost: true, skip: (x, z) => Math.abs(x - px(z)) < 58 });
});
def('oldearth', { base: 'day', az: -2.4, dens: 0.0015, weather: 'petals', sat: 1.1, tint: [1.05, 1.02, 1.05] }, 'elegy', L => {
  L.area(-22, 22, -30, 22).start(0, 19);
  L.land({ amp: 25, rim: 120, rimAt: 300, margin: 40, bumps: 0.2, tex: { a: 'grass', b: 'gravel', rock: 'rock', tintA: 0xa0c080, tintB: 0xe0d8c8, mask: (x, z) => 1 - smooth((Math.min(Math.abs(x), Math.abs(Math.hypot(x, z + 6) - 9)) - 1.8) / 1.5) },
    grass: { color: 0x2e5a18, tip: 0x80a040, tall: 0.35, mask: (x, z) => smooth((Math.min(Math.abs(x), Math.abs(Math.hypot(x, z + 6) - 9)) - 2.5) / 1.5) * (Math.hypot(x, z + 6) < 6 ? 0 : 1) } });
  L.stop(-5, 10, 10, 2, -11, -4, 10, -14, -8, -20, 4, -25);
  L.put('manor', 4, -46, { ghost: true, s: 1.2 }); L.put('fountain', 0, -6);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { L.put('oak', s * 19, 16 - i * 13, { ry: i * 2, s: 1.2 }); if (i % 2 === 0) L.put('statue', s * 3.6, 14 - i * 16, { ry: -s * H }); }
  L.put('table', -11, 8); L.put('chair', -11, 9.2, PI); L.put('chair', -12.6, 8, H); L.put('shelf', 13, -22, -0.6);
  L.scatter(['oak', 'elm', 'redwood'], 90, [-200, 200, -220, 120], { skip: (x, z) => Math.abs(x) < 40 && z > -70 && z < 40, s0: 1, s1: 1.8, ghost: true });
  L.scatter('bush', 40, [-30, 30, -34, 26], { skip: (x, z) => Math.abs(x) < 14 });
  L.look(0, 8, -46);
});
def('gate', { base: 'overcast', tint: [1.25, 1.0, 0.6], fog: 0x4a3c22, dens: 0.012, fall: 0.03, sun: 0xffb070, power: 1.4, bodies: [[-1.6, 0.35, 0.12, 0xff4010, 2]], weather: 'ash', wet: 0.25, exp: 1.3 }, 'tension', L => {
  L.area(-16, 16, -16, 16).start(0, 9); L.arena = { x: 0, z: 0, r: 12 }; L.stage = { x: 0, z: 0 };
  L.land({ amp: 10, bumps: 0.5, tex: { a: 'mud', b: 'cracked', rock: 'rock', tintA: 0xb0a080, tintB: 0xc0b070 } });
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; L.put(L.r.pick(['shack', 'machine', 'container', 'pipes']), Math.cos(a) * 22, Math.sin(a) * 22, { ry: -a - H, ghost: true, tint: 0xa09080 }); }
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, x = Math.cos(a) * 90, z = Math.sin(a) * 90; L.cyl('concrete', x, -5, z, 22, 110, { r2: 13, tint: 0x807868, tile: 12 }); L.cyl('glow', x, 104, z, 13.2, 2, { tint: 0xa04010 }); L.emit('smoke', x, 106, z, 14, 0x4a4030); }
  for (let i = 0; i < 5; i++) { L.cyl('rust', -60 + i * 30, 6 + (i % 2) * 5, -40 - (i % 2) * 8, 2.5, 31, { rz: H, tint: 0x908070 }); L.box('steel', -60 + i * 30, 0, -40 - (i % 2) * 8, 1, 8, 1, { tint: 0x333333 }); }
  for (const [x, z] of [[-13, -8], [13, -6], [-12, 9], [12, 10]]) { L.put('barrel', x, z, { tint: 0x554433 }); L.fire(x, 1, z, 0.8); }
});
def('webhouse', { base: 'lab', ibl: 'hall', fog: 0x101018, power: 1.2 }, 'mystery', L => {
  L.room(26, 40, 7, { wall: 'plaster', wtint: 0xd8d4cc, floor: 'marble', ftint: 0xc8c8c8, trim: 'steel', ttint: 0x888888 });
  const views = [[0x60b0ff, 'snow'], [0xff9040, 'sand'], [0x50e090, 'grass'], [0xc070ff, 'tiles'], [0x40e0e0, 'marble'], [0xffe080, 'deck']];
  views.forEach(([c, f], i) => { const s = i % 2 ? 1 : -1, z = 12 - Math.floor(i / 2) * 13; L.gate(s * 11.5, z, -s * H, c); L.box(f, s * 8, 0, z, 7, 0.03, 9, { tile: 3 }); L.light(s * 9, 3, z, c, 30, 14); });
  L.put('sofa', -7, 9, H); L.put('sofa', 7, -4, -H); L.put('piano', -7, -16, 0.8); L.put('table', 7, 14); L.put('statue', 0, -17); L.put('shelf', -4, -19.6); L.put('shelf', 4, -19.6); L.put('rug', 0, 2);
  L.put('desk', 8, -15, -H); L.put('olive', -9, -1, { s: 0.6 });
  strips(L, 10, 40, 7, 0x605850);
  L.start(0, 17).stop(-6, 12, 6, 10, -6, -1, 6, -1, -5, -12, 5, -13);
});
def('transline', { base: 'dusk', az: -2, dens: 0.0012, fall: 0.002, fogY: -300, keep: true }, 'mystery', L => {
  L.disc(10, 'gloss', 0x24262c); L.cyl('glow', 0, -0.3, 0, 10.05, 0.1, { open: true, n: 48, tint: 0x208060 });
  L.cyl('steel', 0, -400, 0, 3, 399.5, { tint: 0x333338 });
  L.put('desk', 0, -3, { s: 1.3 }); L.put('chair', 0, -4.3); L.gate(0, 8, PI, 0x40ff90);
  city(L, { x: 0, z: 0, n: 70, spread: 260, y: -330, s: 2.4 });
  L.light(0, 5, 2, 0xffe0d0, 30, 18); L.stage = { x: 0, z: 0.5, r: 2 };
});
def('palace', { base: 'hall', weather: 'motes', sun: 0xffd0a0 }, 'elegy', L => {
  L.room(24, 36, 14, { wall: 'marble', wtint: 0xc8b8a8, floor: 'tiles', ftint: 0xb0a090, trim: 'marble' });
  hallDress(L, 24, 36, 14, { pillar: 'pillar', banners: 0x701828, windows: 0x806040, chandeliers: true, rug: 0x701820, step: 7 });
  L.box('marble', 0, 0, -14, 8, 0.6, 5); L.put('throne', 0, -14, { y: 0.6, s: 1.3 });
  for (const s of [-1, 1]) { L.put('statue', s * 6, -15); L.put('shelf', s * 11.6, 10, -s * H); }
  L.extras.push({ k: 'holo', x: 0, y: 0, z: -6, globe: true });
  L.stage = { x: 0, z: -3, r: 2.2 };
});
def('courtyard', { base: 'night', exp: 1.9, weather: 'embers', bodies: [[-1.3, 0.4, 0.06, 0xd0c8c0, 0]] }, 'dread', L => {
  L.area(-15, 15, -15, 15).start(0, 13);
  L.land(dunes({ margin: 100, bumps: 0, tex: { a: 'flag', b: 'sand', rock: 'cliff', tintA: 0xb0a8a0, mask: (x, z) => smooth((Math.max(Math.abs(x), Math.abs(z)) - 16) / 4) } }));
  for (let i = 0; i < 4; i++) { const a = i * H; for (const k of [-10.5, 10.5]) { const x = Math.cos(a) * k + Math.sin(a) * 18, z = -Math.sin(a) * k + Math.cos(a) * 18; L.put(i === 2 && k > 0 ? 'ruinwall' : 'arcade', x, z, { ry: a, ghost: true }); } }
  L.put('fountain', 0, -9, { s: 0.9 }); L.put('statue', 0, -9, { y: 2.8, s: 1.1, ghost: true });
  L.put('pyre', 0, 0, { s: 1.3 }); L.light(0, 3, 0, 0xff7020, 80, 30, true);
  L.put('dome', -30, -60, { ghost: true, s: 1.6 });
  for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) L.put('brazier', x, z);
  L.stop(-6, 8, 6, 5, -5, 1, 4, -2, -3, -4, 0, 3.2); L.shrikeAt = { x: 2.5, z: -4.5 };
});

// ------------------------------------------------------------------ the Sea of Grass
const sea = { a: 'grass', b: 'grass', rock: 'rock', tintA: 0x90b890, tintB: 0x70a8a0, scale: 3 };
def('edge', { base: 'sunset', az: -1.3, dens: 0.0012, fall: 0.01 }, 'journey', L => {
  L.area(-20, 20, -18, 18).start(0, 15);
  L.land({ amp: 0, bumps: 0.3, fn: (x, z, h) => h - 14 * smooth((-z - 22) / 14) - 10 * smooth((z - 30) / 20) + (fbm(x * 0.01, z * 0.01, 3) - 0.5) * 3 * smooth((-z - 40) / 50) + smooth((-z - 900) / 500) * fbm(x * 0.004, 1, 2) * 300,
    tex: { ...sea, b: 'dirt', scale: 1.5, mask: (x, z) => (z > -20 ? 0.55 + (fbm(x * 0.1, z * 0.1, 1) - 0.5) : 0) }, grass: { color: 0x2a5a40, tip: 0x80c0a0, tall: 0.9, span: 160, spanZ: 200, cz: -50, wind: 1.5, mask: (x, z) => (z < 28 ? 1 : 0) } });
  L.water = { y: -8, z: 1600, w: 4000, d: 3120, color: 0x10202a, shallow: 0x304850, wave: 0.1 };
  L.stop(-8, 6, 8, 2, -10, -8, 6, -10, 0, -15, 12, -15);
  L.put('ruinwall', -26, 0, { ry: H, tint: 0x504840, ghost: true }); L.put('ruinwall', -30, 12, { tint: 0x504840, ghost: true }); L.put('rubble', -24, 8, { ghost: true }); L.emit('smoke', -27, 2, 6, 2);
  L.put('cube', 4, -4, 0.3); L.put('gate', -2, 30, { ghost: true, ry: PI, tint: 0x807870 }); L.put('cargo', 10, 8); L.put('cargo', 11, 9.5, 0.5); L.put('crate', -12, 10); L.put('crate', 9, -6, 0.2);
  L.cyl('wood', 16, 0, -16, 0.3, 12, { solid: true }); L.put('pier', 0, 44, { y: -7, ghost: true });
  L.put('windwagon', 30, -190, { y: -14, ry: 0.5, s: 1.3, ghost: true });
  L.look(20, 0, -190);
});
def('wagon', { base: 'golden', az: -2.5, dens: 0.0012, wind: 2 }, 'journey', (L, o) => {
  deck(L, 10, 32, { hull: 'planks', tint: 0xb08860, depth: 5, rail: 0.9, railM: 'wood', railC: 0x806040 });
  L.walk = () => 0; L.height = (x, z) => -14 + (fbm(x * 0.004, z * 0.004, 3) - 0.5) * 8 * smooth((Math.abs(x) - 30) / 200) + smooth((-z - 1200) / 400) * fbm(x * 0.003, 2, 5) * 500;
  L.terrain = { ...sea, cx: 0, cz: 0, inner: 200, innerZ: 200, size: 2400 };
  L.grass = { cx: 0, cz: -40, span: 200, spanZ: 300, color: 0x2a5a40, tip: 0x90c0a0, tall: 2.2, wind: 2, radius: 70, density: 0.8 };
  L.scroll = 9; L.banks = { models: ['bush', 'rock3', 'reeds'], x: 30, spread: 80 };
  for (const [z, h] of [[-9, 26], [5, 30]]) {
    L.cyl('wood', 0, 0, z, 0.45, h, { r2: 0.25, n: 10, solid: true, tint: 0x806048 });
    for (let k = 0; k < 3; k++) L.extras.push({ k: 'sail', x: 0, y: 6 + k * h * 0.26, z: z - 0.8, w: 15 - k * 3.5, h: h * 0.23 });
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) L.extras.push({ k: 'rope', a: [0, h * 0.85, z], b: [s * 5, 1, z + j * 1.5] });
  }
  L.box('planks', 0, 0, 14, 9, 3.4, 4, { tint: 0x906848, solid: true }); L.box('deck', 0, 3.4, 14, 9.6, 0.3, 4.6);
  L.box('wood', 0, 0, 11.97, 1.4, 2.3, 0.06, { tint: 0x503020 });
  for (const s of [-1, 1]) { L.box('glow', s * 2.8, 1.4, 11.97, 1, 0.9, 0.05, { tint: 0x805020 }); L.light(s * 2.8, 2.5, 10.5, 0xffa050, 14, 12); L.put('lamp', s * 4.5, -14, { s: 0.7 }); }
  L.bounds.z1 = 11.6;
  L.put('crate', -3.5, 9); L.put('crate', -3.6, 7.8, 0.3); L.put('barrel', 3.8, 9.5); L.put('barrel', 3.9, 8.6); L.put('cube', 3.3, 0, 0.2); L.put('cargo', -3.6, -3, H);
  L.start(1.5, 9).stop(-2, 6, 2.5, 2.5, -2.5, -1, 2.5, -6, -2.5, -11, 1, -14, -1.8, 2.8);
  if (o.skywar) L.mover('ember', { at: [-300, 420, -900] });
  L.look(0, 6, -40);
});

// ------------------------------------------------------------------ the scholar's tale
const barnard = [[-1.75, 0.1, 0.075, 0xff4a20, 2]];
def('crawford', { base: 'clear', az: -1.75, bodies: barnard, disc: 0, tint: [1.15, 0.9, 0.85], dens: 0.002, sun: 0xffa070 }, 'elegy', (L, o, mode) => {
  const trek = mode === 'trek', len = trek ? o.len || 150 : 40;
  if (trek) L.trail(len, 8, 0.01); else { L.area(-18, 18, -34, 20).start(0, 17); L.stop(-7, 8, 8, 2, -9, -8, 8, -14, -6, -22, 3, -28, 10, -26); }
  const road = x => Math.abs(x);
  L.land({ amp: 8, freq: 0.004, margin: 120, bumps: 0.1, tex: { a: 'grass', b: 'gravel', rock: 'rock', tintA: 0xb0b080, tintB: 0xa09890, mask: (x, z) => 1 - smooth((road(x) - (trek ? 7 : 2.5)) / 1.5) },
    grass: { color: 0x3e5220, tip: 0xa0a050, tall: 0.35, density: 0.8, mask: (x, z) => smooth((road(x) - (trek ? 8 : 3.5)) / 1.5) } });
  for (let z = 14; z > -len - 10; z -= 20) for (const s of [-1, 1]) {
    const hx = trek ? 22 : 28;
    L.put('farmhouse', s * hx, z + (s > 0 ? 8 : 0), { ry: -s * H, ghost: true, tint: L.r.pick([0xffffff, 0xe8e0d0, 0xd0d8e0]) });
    L.put(L.r() < 0.5 ? 'elm' : 'oak', s * (trek ? 12 : 14.5), z - 2 + (s > 0 ? 8 : 0), { ry: L.r() * 6, s: 1.1, ghost: trek });
    L.put('fence', s * (hx - 8), z + 6 + (s > 0 ? 8 : 0), { ry: H, ghost: true });
    L.put('lamp', s * (trek ? 9 : 4), z - 8, { light: !!o.mood, ghost: true });
  }
  L.put('college', 0, -len - (trek ? 30 : 14), { ghost: true, s: 1.2 });
  if (!trek) { L.put('table', 11, 10, 0.4); L.put('chair', 11, 11.3, PI + 0.4); L.put('pew', -11, -16, { ry: H, s: 0.6 }); L.put('shelf', 12, -20, -0.8); L.stage = { x: 6, z: -4, r: 2.2 }; }
  L.scatter('corn', 500, [-160, 160, -len - 160, 100], { skip: (x, z) => Math.abs(x) < 45 && z > -len - 40, s0: 1, s1: 1.5, ghost: true, shadow: false });
  L.scatter(['oak', 'elm'], 50, [-250, 250, -len - 250, 150], { skip: (x, z) => Math.abs(x) < 60, s0: 1.2, s1: 2, ghost: true });
});
def('dream', { sky: 'grad', zen: 0x020102, hor: 0x2a0806, ground: 0x050202, stars: 0.6, glow: 0.2, az: -H, el: 0.5, power: 0.8, sun: 0xff6040, fog: 0x1a0504, dens: 0.012, fall: 0, fogSun: 0.3, ibl: 'works', iblTint: [1.2, 0.5, 0.4], amb: 0.8, hemi: 0.6, hemiC: 0xa04030, exp: 1.5, fill: 0.25, rim: 0.6, weather: 'embers', keep: true, rays: 0, flare: 0 }, 'dread', (L, o, mode) => {
  const len = mode === 'trek' ? o.len || 140 : 30;
  if (mode === 'trek') L.trail(len, 8, 6); else { L.area(-12, 12, -12, 12); L.stage = { x: 0, z: 0, r: 3 }; }
  L.height = () => 0; L.box('pale', 0, -1, -len / 2, 400, 1, len + 400, { tint: 0x3a3034, tile: 8 });
  const px = z => (L.path ? L.path.x(z) : 0);
  for (let z = 10; z > -len - 60; z -= 18) for (const s of [-1, 1]) { L.cyl('castle', px(z) + s * 16, 0, z, 4, 120, { r2: 3, tint: 0x4a4044, tile: 8, n: 12 }); L.box('glow', px(z) + s * 12.1, 0, z, 0.1, 30, 0.3, { tint: 0x601008 }); if ((z / 18 | 0) % 2 === 0) L.light(px(z), 6, z, 0xff4020, 60, 30); }
  const ez = -len - 70;
  L.extras.push({ k: 'eyes', x: px(-len), y: mode === 'trek' ? 22 : 14, z: mode === 'trek' ? ez : -70, s: mode === 'trek' ? 5 : 3 });
  L.mover('monolith', { at: [0, 90, -len / 2 - 20], spin: 0.1, s: 0.6, tilt: 1.2 });
  for (let i = 0; i < 12; i++) L.emit('fire', L.r.range(-150, 150), 0, 60 + L.r() * 40, 10);
});
def('sphinx', { base: 'works', ibl: 'hall', iblTint: [0.6, 0.8, 1.3], fog: 0x04060c, dens: 0.03, sun: 0x6080ff, power: 0.5, hemiC: 0x405080, weather: 'motes' }, 'dread', (L, o) => {
  const len = o.len || 170; L.corridor(len, 7, 6, { wall: 'pale', wtint: 0x8a8078, floor: 'flag', ftint: 0x707078, trim: false, wtile: 5 });
  for (let z = 4, i = 0; z > -len - 6; z -= 7, i++) {
    const k = i % 3;
    for (const s of [-1, 1]) { L.box('blocks', s * 3.2, 0, z, 0.8, 6, 1, { tint: 0x8a8078, rz: k === 1 ? s * -0.12 : 0 }); if (k === 0) L.box('plain', s * 3.48, 0, z - 3.5, 0.05, 3.4, 2, { tint: 0x000000 }); if (k === 2) L.box('plain', s * 3.48, 0.5, z - 3.5, 0.05, 2.4, 2.4, { tint: 0x000000, rx: PI / 4 }); }
    L.box('blocks', 0, 5.2, z, 7, 0.8, 1, { tint: 0x8a8078 });
    if (i % 2 === 0 && z > -len * 0.8) { L.ball('glow', (i % 4 ? 1 : -1) * 2.6, 3.2, z - 2, 0.22, { tint: 0x2050c0 }); L.light(0, 3.4, z - 2, 0x4070ff, 26, 16); }
  }
  L.box('glow', 2.8, 1, -len / 2, 0.02, 0.02, len, { tint: 0x504020 });
  L.put('table', -2.4, -30, H); L.put('chair', -1.6, -28, 2);
  L.light(0, 3, -len - 4, 0xff2010, 60, 30); L.extras.push({ k: 'eyes', x: 0, y: 2.8, z: -len - 7.5, s: 0.25 });
});
def('clinic', { base: 'day', keep: true, ibl: 'lab', power: 2, az: -1.9, el: 0.5, dens: 0.0008, shadowR: 16, hemi: 0.8 }, 'sorrow', L => {
  L.room(14, 14, 4.5, { wall: 'plaster', floor: 'tiles', ftint: 0xd0d8e0, trim: 'steel', ttint: 0x8899aa, window: [11, 0.8, 3.8] });
  L.water = { y: -60, color: 0x0a3050, shallow: 0x1a6080, wave: 0.3 };
  strips(L, 14, 14, 4.5); L.put('bed', -3.5, -3.5, 0.2); L.put('console', 5.8, -2, -H); L.put('sofa', -6, 3, H); L.put('rack', 6.2, 3, -H);
  L.stage = { x: 0.5, z: 0, r: 2.4 };
});
def('sanctum', { base: 'hall', iblTint: [1.3, 0.5, 0.5], fog: 0x12040a, dens: 0.016, sun: 0xff7060, power: 1.2, hemiC: 0xa04040, weather: 'ash', rim: 0.6 }, 'sacred', L => {
  L.rotunda(20, 24, { floor: 'marble', ftint: 0x3a3438, wall: 'castle', wtint: 0x4a4048, ctint: 0x2a2028, domeH: 0.8 });
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; L.put('gothicpillar', Math.cos(a) * 17, Math.sin(a) * 17, { s: 1.55, tint: 0x6a6070 }); L.box('glow', Math.cos(a + 0.26) * 19.8, 4, Math.sin(a + 0.26) * 19.8, 1.2, 14, 0.2, { ry: -a - 0.26 + H, tint: 0x700808 }); if (i % 2) L.put('brazier', Math.cos(a) * 12, Math.sin(a) * 12, { s: 1.4 }); }
  L.mover('sculpture', { at: [0, 17, -6], spin: 0.15, s: 0.8 });
  L.box('cloth', 0, 0, 4, 4, 0.02, 26, { tint: 0x600c10 }); L.put('throne', 0, -9, { s: 1.4 }); L.put('desk', 3.5, -8, -0.4);
  L.light(0, 8, -4, 0xff3020, 120, 40); L.light(0, 6, 6, 0xffc0a0, 30, 20); L.shaft(0, 36, -6, 0, 0, -6, 5, 0xff4030, 0.08);
  L.stage = { x: 0, z: -3, r: 3 };
});
def('hebron', { base: 'golden', az: -2.2, dens: 0.0018, bodies: [[-1.0, 0.45, 0.05, 0xe0d0c0, 0], [-1.25, 0.3, 0.03, 0xd0b0a0, 0]] }, 'elegy', L => {
  L.area(-20, 20, -26, 20).start(0, 17);
  L.land({ amp: 30, rim: 200, rimAt: 200, bumps: 0.4, tex: { a: 'gravel', b: 'sand', rock: 'cliff', tintA: 0xe0b898, tintB: 0xe8c0a0, tintR: 0xd8a088 } });
  L.stop(-6, 9, 7, 5, -8, -3, 6, -8, -3, -15, 9, -19, -10, -20);
  L.put('adobe', -4, -32, { s: 1.4 }); L.put('adobe', 26, -14, { ry: -H, s: 1.2, ghost: true }); L.put('adobe', -27, -6, { ry: H, s: 1.1, ghost: true }); L.put('adobe', 27, 12, { ry: -H, ghost: true }); L.put('adobe', -26, 16, { ry: 2, ghost: true }); L.put('adobe', 16, -36, { ry: -0.4, ghost: true });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) L.put('olive', -15 + i * 10 + (j % 2) * 3, 12 - j * 14 - (i % 2) * 5, { ry: i + j, s: 0.9 });
  L.items = L.items.filter(it => !(it.m === 'olive' && L.stops.some(s => Math.hypot(s.x - it.x, s.z - it.z) < 4)));
  L.solids = L.solids.filter(so => !(so.r < 0.5 && L.stops.some(s => Math.hypot(s.x - so.x, s.z - so.z) < 4)));
  for (let i = 0; i < 6; i++) L.box('old', -18 + i * 7.2, -0.2, 22, 6.5, 1.1, 0.7, { tint: 0xd0b098 });
  L.put('table', 12, 0); L.put('barrel', 13.5, 1.5); L.put('cart', -14, 4, 0.8);
  L.scatter('olive', 60, [-100, 100, -100, 80], { skip: (x, z) => Math.abs(x) < 34 && Math.abs(z) < 42, ghost: true, s0: 1, s1: 1.5 });
  L.scatter(['rock1', 'rock3'], 20, [-80, 80, -80, 60], { skip: (x, z) => Math.abs(x) < 24 && Math.abs(z) < 30, ghost: true });
});
def('desert', { base: 'day', tint: [1.2, 1.05, 0.9], dens: 0.0016, power: 3.6, sun: 0xfff0d8, exp: 0.95, weather: 'dust' }, 'sorrow', (L, o) => {
  const len = o.len || 160; L.trail(len, 8, 12);
  L.land({ amp: 30, freq: 0.012, flat: 12, rim: 250, rimAt: 150, bumps: 0.8, tex: { a: 'cracked', b: 'gravel', rock: 'cliff', tintA: 0xd8b090, tintB: 0xc89878, tintR: 0xc89880, scale: 1.3 } });
  const near = d => (x, z) => Math.abs(x - L.path.x(z)) < d;
  L.scatter(['rock1', 'rock2', 'rock3'], 90, [-50, 50, -len - 30, 20], { skip: near(10), ghost: true, s0: 0.6, s1: 2.5 });
  L.scatter(['spire', 'deadtree'], 22, [-120, 120, -len - 100, 20], { skip: near(30), ghost: true, s0: 0.8, s1: 1.8 });
});

// ------------------------------------------------------------------ the Bridle Range
def('tram', { base: 'dawn', az: -1.0, dens: 0.00025, fogSky: 300, fall: 0.003, fogY: 0, fogSun: 0.2, shadowR: 60, weather: 'snow', hemi: 1, amb: 2 }, 'wonder', (L, o) => {
  const len = o.len || 1100;
  L.flight = { w: 30, h: 18, speed: 50, alt: 160, climb: 0.12 };
  L.height = (x, z) => { const r = 1 - Math.abs(fbm(x * 0.0025, z * 0.0025, 21, 5) * 2 - 1); const side = smooth((Math.abs(x) - 40) / 400); return -z * 0.12 + 40 + r * r * (60 + 500 * side) - 20; };
  L.terrain = { a: 'snow', b: 'gravel', rock: 'cliff', cx: 0, cz: -len / 2, inner: 500, innerZ: len / 2 + 400, size: 3000, scale: 6, n: 220, snow: 1, tintR: 0x9098a8 };
  for (let z = -100; z > -len - 300; z -= 220) L.put('pylon', 75, z, { y: -z * 0.12 + 160 - 110, s: 1.6, ghost: true });
  L.extras.push({ k: 'clouds', y: 40, n: 40, len });
});

// ------------------------------------------------------------------ the detective's tale
def('office', { base: 'works', fog: 0x0a0c10, sun: 0x90a0c0, power: 0.8, keep: true }, 'noir', L => {
  L.room(10, 10, 3.6, { wall: 'concrete', wtint: 0x70747a, floor: 'planks', ftint: 0x706050, trim: 'steel', ttint: 0x222222, window: [6, 1, 3] });
  L.backdrop = { sky: 'night', gain: 1.2 };
  for (let i = 0; i < 9; i++) L.box('steel', 0, 1.1 + i * 0.22, -5.1, 6, 0.04, 0.12, { tint: 0x333333, rx: 0.5 });
  for (let i = 0; i < 5; i++) L.put('hive', -120 + i * 60, -90 - (i % 2) * 30, { y: -60, ghost: true, shadow: false });
  L.put('desk', 0, -2); L.put('chair', 0, -3); L.put('chair', 0.6, -0.6, PI - 0.3); L.put('shelf', -4.7, 0, H); L.put('rack', 4.4, 2.5, -H); L.put('sofa', 4.3, -1.5, -H);
  L.light(0.6, 1.6, -2.2, 0xffc080, 8, 8); L.light(0, 2.5, -4.5, 0xff3080, 10, 10); L.light(-3, 3, 2, 0x6080c0, 8, 10);
  L.shaft(0, 2.6, -5, 0, 0, 1, 2, 0x8090c0, 0.05);
  L.stage = { x: -1, z: 1.2, r: 1.7 };
});
def('madhya', { base: 'overcast', tint: [1.3, 1.1, 0.6], fog: 0x5a4c2c, dens: 0.004, sun: 0xffe0a0, power: 1.8, minEl: 0.5, weather: 'dust', sat: 0.8 }, 'noir', L => {
  L.area(-20, 20, -22, 18).start(0, 14);
  L.land({ amp: 0, bumps: 0.5, fn: (x, z, h, out) => h - smooth((out - 15) / 20) * 150 + smooth((out - 300) / 300) * fbm(x * 0.005, z * 0.005, 4) * 400, tex: { a: 'pale', b: 'cracked', rock: 'rock', tintA: 0x8a8a88, tintB: 0x7a7468, tintR: 0x707070, scale: 1.5 } });
  L.stop(-5, 6, 6, 2, -8, -6, 3, -8, 9, -14, -2, -16);
  L.gate(0, 17.5, PI, 0xc08040);
  L.extras.push({ k: 'scorch', x: 0, z: -4, r: 3 });
  L.scatter(['rock1', 'rock2', 'rock3'], 26, [-30, 30, -32, 28], { s0: 0.4, s1: 1.4, tint: 0x888888, pad: 3 });
  for (let i = 0; i < 8; i++) { const a = i * 0.8; L.put('spire', Math.cos(a) * 220, Math.sin(a) * 220, { y: -150, s: 6, ghost: true, tint: 0x888888 }); }
});
def('tail', { base: 'dusk', tint: [1.2, 1.1, 0.8], dens: 0.006, weather: 'petals' }, 'noir', (L, o) => {
  const len = o.len || 170; L.trail(len, 8, 6);
  L.land({ amp: 20, rim: 200, rimAt: 200, margin: 60, bumps: 0, tex: { a: 'cobble', b: 'dirt', rock: 'rock', mask: (x, z) => smooth((Math.abs(x - L.path.x(z)) - 10) / 4) } });
  for (let z = 0, i = 0; z > -len - 10; z -= 9, i++) {
    const c = L.path.x(z);
    for (const s of [-1, 1]) {
      if (i % 3 === 0) L.put('pagoda', c + s * 20, z, { ry: -s * H, ghost: true, s: 0.9 }); else L.put(i % 2 ? 'house4' : 'stall', c + s * (i % 2 ? 16 : 10.5), z, { ry: -s * H, ghost: true, tint: i % 2 ? 0xd8c0a0 : L.r.pick([0xc04030, 0xd0a040, 0x408060]) });
    }
    if (i % 2 === 0) { L.put('lanterns', c, z, { y: 1.5, s: 1.5 }); L.light(c, 5, z, 0xff8040, 40, 20); }
    if (i % 2 === 1 && z < -10) { const s = i % 4 === 1 ? 1 : -1, x = c + s * 3.5; L.put(i % 3 ? 'crate' : 'cart', x, z, { ry: 0.3, s: i % 3 ? 1.5 : 1.2 }); L.put('barrel', x + s * 1.6, z + 0.5); (L.cover ||= []).push({ x, z }); }
  }
  L.gate(L.path.x(-len - 4), -len - 4, 0, 0xffc040, false);
  L.crowd = 0;
});
def('cubicle', 'lab', 'noir', L => {
  L.room(16, 14, 3.6, { wall: 'plaster', wtint: 0xa8b0b0, floor: 'floor', ftint: 0x8090a0, trim: 'steel' });
  strips(L, 16, 14, 3.6, 0x707878);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = -4.5 + i * 4.5; L.box('cloth', s * 5.5, 0, z + 2, 4.5, 1.5, 0.08, { tint: 0x607080 }); L.put('console', s * 6.5, z, -s * H); L.put('chair', s * 5.4, z, s * H); }
  for (let i = 0; i < 6; i++) L.put('rack', -5 + i * 2, -6.4);
  L.stage = { x: 0, z: 0, r: 1.9 };
});
def('cyber', { sky: 'cyber', zen: 0x020208, hor: 0x1a0830, neb1: [0.5, 0.2, 1.0], neb2: [0.1, 0.5, 0.8], az: -1, el: 0.8, power: 1.5, sun: 0xa0c0ff, fog: 0x0c0620, dens: 0.0016, fall: 0, fogSun: 0, fogSky: 0, ibl: 'works', iblTint: [0.6, 0.6, 1.4], amb: 1.2, bloom: 0.12, exp: 1.1, rays: 0, flare: 0, streak: 1, weather: 'data', keep: true, hemi: 0.5 }, 'cyber', (L, o) => {
  const len = o.len || 900, core = o.mood === 'core';
  L.flight = { w: 40, h: 25, speed: core ? 75 : 60, alt: 0 };
  if (core) L.lookOver = { hor: 0x200404, neb1: [1, 0.15, 0.1], neb2: [0.8, 0.6, 0.1], fog: 0x100202, sat: 0.55 };
  L.extras.push({ k: 'grid', y: -45, len, color: core ? 0xff3020 : 0x20a0ff });
  for (let i = 0; i < 90; i++) { const s = i % 2 ? 1 : -1; L.put('datatower', s * L.r.range(60, 400), 100 - L.r() * (len + 600), { y: -45, s: L.r.range(0.6, 1.8), ghost: true, many: true, shadow: false, tint: core ? 0xffffff : L.r.pick([0xffffff, 0x8080ff, 0xffc080]) }); }
  for (let i = 0; i < 8; i++) L.put('datapyramid', (i % 2 ? 1 : -1) * L.r.range(150, 400), -i * 220 - 100, { y: -45, s: L.r.range(1, 2.5), ghost: true, shadow: false });
  for (let i = 0; i < 6; i++) L.box('glow', (i - 2.5) * 50, -30 - (i % 3) * 6, -len / 2, 3, 0.3, len + 1500, { tint: i % 2 ? 0x806010 : 0x604008 });
});
def('dive', { base: 'warm', fog: 0x0a0808, exp: 1.7, hemi: 1, power: 1.4, fill: 0.3 }, 'noir', L => {
  L.room(20, 26, 4.5, { wall: 'brick', wtint: 0x6a5a58, floor: 'floor', ftint: 0x6a6460, ceil: 'concrete', ctint: 0x403c3c, trim: 'wood' });
  L.box('brick', -5.5, 0, -2, 9, 4.5, 0.4, { solid: true, tint: 0x807878 }); L.box('brick', 6.5, 0, -2, 7, 4.5, 0.4, { solid: true, tint: 0x807878 });
  L.put('bar', -7.6, 6, H); L.put('table', 7, 9); L.put('table', 7.5, 3, 0.3); L.put('chair', 6, 10, 1); L.put('barrel', 9, 0); L.put('table', -2, 11);
  L.box('glow', 9.9, 2.6, 6, 0.05, 0.5, 4, { tint: 0xc01850 }); L.box('glow', 0, 3.2, 12.9, 5, 0.3, 0.05, { tint: 0x1060c0 });
  L.light(-5, 3.2, 6, 0xffa050, 22, 14); L.light(8, 2.8, 6, 0xff3070, 18, 12); L.light(0, 3, 10, 0x4080ff, 12, 12);
  L.put('bed', -7, -9, 0.2); L.put('sofa', 8.6, -7, -H); L.put('shelf', 3, -12.6); L.put('rug', 2, -8); L.put('desk', -2, -12); L.put('rack', 9.3, -11.5, -H);
  L.box('glow', 9.9, 1.2, -10, 0.05, 2.4, 3, { tint: 0x301848 }); L.light(0, 3.4, -8, 0xc0c8ff, 20, 14); L.light(8, 2.5, -10, 0xa040ff, 14, 10);
  L.start(1, 11).stop(-4.5, 7, 4.5, 7, 4, 2, -4, 2.5, 0.5, -5, -5, -8, 5.5, -8);
});
def('chase', { base: 'lapis', az: -1.6, minEl: 0.9, dens: 0.003, hemi: 0.6, amb: 1.3, exp: 1.05 }, 'battle', (L, o) => {
  // four preserved worlds strung along one path, joined by portals
  const len = o.len || 240; L.trail(len, 8, 5);
  const seg = len / 4, zone = z => clamp(Math.floor(-z / seg), 0, 3);
  L.land({ amp: 25, flat: 15, bumps: 0.3, tex: { a: 'grass', b: 'snow', rock: 'rock', scale: 1.2, mask: (x, z) => (zone(z) === 2 ? 1 : zone(z) === 1 ? 0.0 : zone(z) === 3 ? 0.0 : 0.15) }, fn: (x, z, h) => { const d = Math.abs(x - L.path.x(z)); return zone(z) === 1 && d > 10 ? lerp(h, -6, smooth((d - 10) / 6)) : h; } });
  L.zones = [{ leaf: 0xffffff }, { leaf: 0xffe060, tint: [1.1, 0.9, 1.2] }, { leaf: 0xc0d0ff, tint: [0.85, 0.95, 1.2] }, { leaf: 0xfff0a0 }];
  const sets = [[['redwood', 'oak'], ['fern', 'bush']], [['palm', 'jungle'], ['reeds', 'shrub']], [['pine', 'deadtree'], ['rock1', 'rock2']], [['olive', 'palm'], ['bush', 'rock3']]];
  sets.forEach(([big, small], i) => {
    const z1 = -i * seg + (i ? -4 : 30), z0 = -(i + 1) * seg - (i === 3 ? 60 : -4), near = d => (x, z) => Math.abs(x - L.path.x(z)) < d;
    L.scatter(big, 40, [-70, 70, z0, z1], { skip: near(i === 1 ? 30 : i === 0 ? 20 : 13), ghost: true, s0: 0.8, s1: i === 0 ? 0.9 : 1.4, tint: i === 1 ? 0xe0d080 : undefined });
    L.scatter(small, 50, [-30, 30, z0, z1], { skip: near(9), ghost: true, s0: 0.7, s1: 1.5 });
    if (i) { const z = -i * seg; L.put('portal', L.path.x(z), z, { s: 3.6, ghost: true }); L.field(L.path.x(z), 8.4, z, 11.8, 14.4, 0, [0, 0xc080ff, 0x80c0ff, 0xffe080][i]); }
  });
  L.water = { y: -3, z: -seg * 1.5, w: 600, d: seg, color: 0x2a1040, shallow: 0x6a40a0, wave: 0.1 };
  L.box('deck', 0, -0.3, -seg * 1.5, 30, 0.32, seg, { tile: 3 });
});
def('isle', { base: 'golden', az: -2.0, dens: 0.0012, bodies: [[-1.2, 0.3, 0.05, 0xe0e0f0, 0]] }, 'battle', L => {
  L.disc(15, 'grass', 0xc8b080); L.kind = 'open'; L.arena = { x: 0, z: 0, r: 12 }; L.start(0, 8);
  L.ball('dirt', 0, -1.5, 0, 19, { sy: 0.12, tint: 0xa08060 }); L.ball('grass', 0, -0.9, 0, 17.5, { sy: 0.06, tint: 0xc8b080 });
  L.water = { y: -2.5, color: 0x06284a, shallow: 0x10808a, wave: 0.4 };
  for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; if (Math.sin(a) > 0.75) continue; const x = Math.cos(a) * 16.5, z = Math.sin(a) * 16.5; L.cyl('bark', x, -1, z, 0.7, 18 + (i % 3) * 4, { r2: 0.25, n: 8 }); L.extras.push({ k: 'sail', x, y: 6, z, w: 8, h: 11, ry: -a, tri: true, color: i % 2 ? 0xe8dcc0 : 0xd8b890 }); }
  for (let i = 0; i < 4; i++) L.put('mat', 10 + (i % 2) * 2, -6 - i * 1.5, { y: 0.05, ry: 0.4 });
  L.gate(-9, -11, 0.7, 0x60c0ff);
  for (let i = 0; i < 7; i++) L.put('isle', Math.cos(i * 0.9) * (120 + i * 40), Math.sin(i * 0.9) * (120 + i * 40) - 60, { y: -2.5, ry: i, s: 1 + (i % 3) * 0.5, ghost: true });
  L.scatter(['shrub', 'fern'], 24, [-16, 16, -16, 16], { skip: (x, z) => { const d = Math.hypot(x, z); return d < 13.5 || d > 16; }, ghost: true });
});
def('maui', { base: 'day', az: -2.2, dens: 0.0006, fall: 0.004, bodies: [[-1.1, 0.35, 0.06, 0xe8e8f0, 0]], sat: 1.12 }, 'wonder', (L, o) => {
  const len = o.len || 900; L.flight = { w: 60, h: 30, speed: 55, alt: 45 };
  L.water = { y: 0, color: 0x04204a, shallow: 0x0c7a90, wave: 0.7 };
  for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1; L.put('isle', s * L.r.range(90, 600), 100 - L.r() * (len + 700), { y: 0, ry: L.r() * 6, s: L.r.range(0.8, 2.2), ghost: true, many: true, shadow: false }); }
  if (o.mood === 'night') { for (let i = 0; i < 40; i++) L.put('whitehouse', L.r.range(-150, 150), -len - 250 - L.r() * 80, { y: L.r() * 30, s: 2.5, ghost: true, many: true }); for (let i = 0; i < 10; i++) L.emit('fire', L.r.range(-150, 150), 5, -len - 230, 8); L.lookOver = { weather: 'gossamer' }; }
  if (o.nova) L.novaAt = { x: 0, y: 420, z: -len - 900 };
  L.put('farcaster', 0, -len - 900, { y: 420, s: 0.8, ghost: true, shadow: false });
  if (o.nova) L.lookOver = { base: 'sunset', bodies: [[-1.57, 0.4, 0.02, 0xffffff, 2]] };
  for (let i = 0; i < 4; i++) L.mover('hawk', { orbit: [L.r.range(-80, 80), 70 + i * 8, -200 - i * 220, 40], speed: 0.2, s: 3 });
});
def('rome', { base: 'golden', az: -2.4, dens: 0.0018, weather: 'motes' }, 'elegy', (L, o, mode) => {
  const fight = mode === 'brawl';
  if (fight) { L.area(-14, 14, -14, 14).start(0, 8); L.arena = { x: 0, z: 0, r: 11 }; } else { L.area(-15, 15, -46, 20).start(0, 17); L.stop(-6, 9, 6, 2, -7, -7, 7, -14, -6, -22, 6, -29, -5, -36, 2, -42); }
  const z0 = fight ? -16 : -50;
  L.land({ amp: 20, margin: 120, bumps: 0, tex: { a: 'cobble', b: 'flag', rock: 'rock', tintA: 0xc8b8a8, scale: 0.8, mask: (x, z) => smooth((Math.abs(x) - 16) / 6) } });
  const tints = [[1, 0.9, 0.8], [1, 0.8, 0.65], [0.95, 0.75, 0.7], [1, 0.95, 0.85]];
  L.row(['house3', 'house3', 'house1'], 16.5, 26, z0, 1, { tints, gap: 0.2 }); L.row(['house3', 'house2', 'house3'], -16.5, 26, z0, -1, { tints, gap: 0.2 });
  L.put('steps', 0, z0 - 2, { ghost: true, s: 1.2 }); L.put('obelisk2', 0, z0 - 30, { y: 10.8, ghost: true });
  L.put('fountain', 0, fight ? -11 : -38, { s: fight ? 0.5 : 0.8 });
  for (let z = 14; z > z0; z -= 13) for (const s of [-1, 1]) L.put('lamp', s * 14.5, z, { light: false });
  if (!fight) { L.put('stall', 12.5, -10, { ry: -H, tint: 0xd08060 }); L.put('cart', -12.5, -16, 0.2); L.put('table', 12, 8); L.put('chair', 12, 9.2, PI); L.put('statue', -12, -30, H); }
  else { L.put('table', -10, -6, 0.5); L.put('barrel', 11, 4); L.put('crate', -11, 6, 0.3); L.put('cart', 10, -8, 1); }
  for (let i = 0; i < 30; i++) L.put(L.r.pick(['house3', 'dome', 'temple']), (i % 2 ? 1 : -1) * L.r.range(45, 150), L.r.range(-200, 60), { ry: L.r() * 3, s: 1.5, ghost: true, many: true });
  for (let i = 0; i < 6; i++) L.mover('hawk', { orbit: [0, 16 + i, z0 + 10, 8 + i * 2], speed: 0.4 + i * 0.05, s: 0.35, tint: 0xaaaaaa });
  L.look(0, 10, z0 - 20);
});
def('savanna', { base: 'clear', az: -2.0, dens: 0.0015, bodies: [[-1.2, 0.3, 0.16, 0xc8a080, 1]] }, 'mystery', L => {
  L.area(-15, 15, -15, 15); L.stage = { x: 0, z: 0, r: 2 };
  L.land({ amp: 14, freq: 0.004, rim: 80, rimAt: 500, bumps: 0.2, tex: { a: 'grass', b: 'dirt', rock: 'rock', tintA: 0xe8c070, tintB: 0xc8a070 }, grass: { color: 0x7a6020, tip: 0xe0c070, tall: 0.7, span: 120, spanZ: 120 } });
  L.scatter('acacia', 40, [-200, 200, -250, 60], { skip: (x, z) => Math.hypot(x, z) < 18, ghost: true, s0: 1, s1: 1.8 });
  L.put('acacia', -12, -14, { s: 1.6, ghost: true }); L.gate(5, 7, PI + 0.6, 0x4080ff);
  L.scatter('rock3', 10, [-60, 60, -80, 20], { skip: (x, z) => Math.hypot(x, z) < 15, ghost: true });
});
def('dregs', { base: 'works', iblTint: [1.3, 0.5, 0.4], fog: 0x140404, dens: 0.03, sun: 0xff8060, power: 1.3, hemiC: 0xc07060, hemi: 1.1, exp: 1.8, fill: 0.35 }, 'noir', L => {
  L.room(12, 16, 5, { wall: 'rust', wtint: 0x6a5a58, floor: 'floor', ftint: 0x5a5050, ceil: 'concrete', ctint: 0x403838, trim: false });
  L.put('pipes', -5.6, -2, H); L.put('pipes', 5.6, 3, -H); L.put('machine', 3.5, -6.5); L.put('cargo', -4, 4, 0.3); L.put('cargo', -4.2, 5.4); L.put('barrel', 4.5, -2);
  L.box('cloth', -3.5, 0, -5, 1.2, 0.15, 2.2, { tint: 0x504840 });
  for (const z of [-5, 1, 6]) { L.box('glow', 0, 4.9, z, 1.5, 0.08, 0.3, { tint: 0xc01008 }); L.light(0, 4, z, 0xff2a18, 22, 14, z === 1); }
  L.light(2, 1.5, 3, 0xffa060, 8, 8); L.emit('mist', 0, 0.5, -4, 1, 0x602020);
  L.water = { y: 0.01, w: 5, d: 4, x: 2, z: -3, color: 0x100404, shallow: 0x200808, wave: 0, chop: 0.3 };
  L.stage = { x: 0, z: 1, r: 1.9 };
});
def('concourse', { base: 'night', tint: [1.2, 0.8, 1.1], fog: 0x1a1020, dens: 0.006, weather: 'rain', wet: 1, hemi: 1, hemiC: 0x8060a0, power: 1.2, sun: 0xc0a0ff, exp: 1.8 }, 'battle', L => {
  L.area(-18, 18, -30, 22).start(0, 18); L.arena = { x: 0, z: -4, r: 17 };
  L.land({ amp: 0, bumps: 0, tex: { a: 'floor', b: 'tiles', rock: 'rock', tintA: 0x707078, tintB: 0x605868, scale: 1.5, mask: (x, z) => (Math.abs(x) < 6 ? 1 : 0) } });
  for (const s of [-1, 1]) for (let z = 40; z > -120; z -= 60) L.put('hive', s * 26, z, { ry: -s * H, y: -5, ghost: true });
  L.put('spiretemple', 0, -85, { ghost: true, s: 0.9 });
  for (let i = 0; i < 8; i++) L.box('castle', 0, 0, -36 - i * 1.2, 30, 0.4 * (i + 1), 1.2, { tint: 0x5a5058 });
  L.box('castle', 0, 0, -60, 40, 3.2, 30, { tint: 0x5a5058 });
  for (const [m, x, z, r] of [['barrier', -8, 8, 0.1], ['barrier', 8, 4, -0.2], ['container', -13, -8, 0.3], ['cargo', 3, -6, 0.4], ['barrier', 10, -14, 0.3], ['barrier', -5, -18, -0.1], ['machine', 14, -4, -H], ['cargo', -10, 14, 1], ['container', 12, -24, 1.3]]) L.put(m, x, z, { ry: r, tint: m === 'container' ? 0x604858 : undefined });
  const neon = [0xff2070, 0x20c0ff, 0xff9020, 0xa040ff];
  for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, z = 20 - i * 5.5, c = neon[i % 4]; L.box('glow', s * 19, 4 + (i % 3) * 2, z, 0.2, 3, 0.8, { tint: c }); if (i % 2 === (i >> 1) % 2) L.light(s * 15, 5, z, c, 90, 30); }
  L.light(0, 10, -34, 0xff2010, 200, 50);
  L.put('skimmer', -14, -26, { y: 0.6, rz: 0.4, ry: 1, tint: 0x444444, solid: 3 }); L.fire(-14, 1.5, -26, 3);
});

// ------------------------------------------------------------------ the Consul's tale
def('keep', { base: 'hall', fog: 0x0a0a10, dens: 0.014, sun: 0xc0c8ff, power: 1.3, weather: 'motes', iblTint: [0.9, 0.9, 1.1] }, 'dread', (L, o, mode) => {
  if (o.outside) {
    L.lookOver = { base: o.mood === 'predawn' ? 'predawn' : 'night', reset: true, dens: 0.0015, shadowR: 25 };
    L.kind = 'stage'; L.area(-9, 9, -6, 6); L.walk = () => 0;
    L.box('flag', 0, -1, 0, 20, 1, 14, { tint: 0x8a8490 }); L.box('castle', 0, -80, 2, 18, 79, 12, { tint: 0x6a6470, tile: 8 });
    L.box('castle', 0, 0, -7, 20, 1, 0.6, { tint: 0x7a7480 }); for (const s of [-1, 1]) L.box('castle', s * 10, 0, 0, 0.6, 1, 14, { tint: 0x7a7480 });
    for (let x = -9.5; x <= 9.5; x += 1.9) L.box('castle', x, 1, -7, 1, 0.5, 0.6, { tint: 0x7a7480 });
    L.box('castle', 0, -80, 12, 80, 160, 10, { tint: 0x6a6470, tile: 8 });
    for (const s of [-1, 1]) { L.cyl('castle', s * 30, -80, 6, 9, 150, { tint: 0x6a6470, tile: 8 }); L.cyl('slate', s * 30, 70, 6, 10, 30, { r2: 0.2 }); L.put('brazier', s * 8, -5.5); }
    L.box('wood', 0, 0, 6.9, 4, 6, 0.2, { tint: 0x503828 }); L.box('glow', 0, 6.4, 6.9, 1.2, 0.5, 0.2, { tint: 0x805020 }); L.light(0, 5, 5, 0xffa060, 30, 16);
    L.height = (x, z) => -90 + (fbm(x * 0.004, z * 0.004, 5) - 0.5) * 40 + (Math.abs(x) > 60 ? 0 : -10) * smooth((-z - 200) / 200) + smooth((Math.abs(x) - 150) / 300) * 80 + smooth((z + 20) / 100) * 100;
    L.terrain = { a: 'sand', b: 'gravel', rock: 'cliff', cx: 0, cz: -300, inner: 300, innerZ: 400, size: 2400, scale: 5, tintA: 0xa098a0 };
    const n0 = L.items.length; tombsValley(L, -250, true); for (const it of L.items.slice(n0)) { it.y = -95; it.x *= 1.6; it.s *= 1.5; it.ghost = true; }
    for (const e of L.extras) if (e.k === 'pillar') { e.y = -95; e.x *= 1.6; }
    L.lights = L.lights.filter(l => l.range < 100);
    L.stage = { x: 0, z: -1.5, r: 3 }; L.start(0, 2); L.look(0, 30, -200); L.vista = true;
    return;
  }
  const small = mode === 'talk';
  if (small) {
    L.room(14, 14, 6, { wall: 'castle', wtint: 0x8a8490, floor: 'flag', ftint: 0x807880, trim: false, window: [5, 1.5, 4.5] });
    L.backdrop = { sky: 'night', war: 2 };
    L.put('campfire', 0, 0, { s: 0.9 }); L.put('crate', -5.5, -5); L.put('crate', -5.6, -3.8, 0.4); L.put('barrel', 5.8, -5.5); L.put('cargo', 5.5, 4, 1.4); L.put('table', -5.5, 3, H);
    L.light(0, 3, -6, 0x8090ff, 25, 16, true); L.stage = { x: 0, z: 0, r: 2.8 };
    return;
  }
  L.room(28, 60, 20, { wall: 'castle', wtint: 0x8a8088, floor: 'flag', ftint: 0x7a7078, ceil: 'castle', ctint: 0x4a444c, trim: false, wtile: 5 });
  hallDress(L, 28, 60, 20, { step: 9, inset: 4, windows: 0x40306a, shaftC: 0x9080ff, banners: 0x501018, chandeliers: true, fire: true });
  L.put('banquet', -4.5, 10, H); L.put('banquet', 4.5, -4, H); L.put('altar', 0, -24, { s: 1.3, tint: 0x803030 });
  L.box('cloth', 0, 2.4, -24, 4.6, 0.05, 1.9, { tint: 0x801018 });
  for (let i = 0; i < 10; i++) L.box('castle', 8, i * 0.6, 22 - i, 2.4, 0.6, 1.1, { tint: 0x8a8088 }); // a stair to nowhere
  L.put('rubble', -9, -16, { s: 0.8 }); L.put('chair', 1, 14, { rz: 1.4, y: 0.25 }); L.put('statue', -7, -26); L.put('statue', 7, -26);
  L.solid(8, 17.5, [1.2, 5]);
  L.start(0, 26).stop(-1, 18, 3, 11, -1, 2, -1, -9, -5, -16, 3, -19);
});
def('firstsite', { base: 'day', az: -2.3, dens: 0.0009, bodies: [[-1.0, 0.4, 0.05, 0xf0f0ff, 0]], sat: 1.1 }, 'sorrow', (L, o) => {
  if (o.inside) {
    L.lookOver = { base: 'lab', reset: true, sun: 0xfff4e8, power: 1.6 };
    L.room(10, 12, 5, { wall: 'marble', floor: 'marble', ftint: 0xd0d0d0, trim: 'marble' });
    for (const s of [-1, 1]) for (const z of [-4, 0, 4]) L.put('pillar', s * 4.2, z, { s: 0.62 });
    L.box('marble', 0, 0, -3.5, 2, 0.9, 1, { solid: true }); L.box('steel', 0, 0.9, -3.5, 0.9, 0.4, 0.5, { tint: 0x888890 });
    L.ball('glow', 0, 4.2, 0, 0.15, { tint: 0xffffff }); L.light(0, 4, 0, 0xfff4e8, 25, 16);
    L.stage = { x: 0, z: 0.5, r: 2 };
    return;
  }
  L.area(-16, 16, -30, 24).start(0, 21);
  const hill = (x, z) => -z * 0.18 + 6;
  L.land({ amp: 0, bumps: 0.3, fn: (x, z, h) => { const y = hill(x, z) + h; const shore = smooth((Math.max(Math.abs(x) - 30, z - 40, -z - 70)) / 60); return lerp(y + fbm(x * 0.02, z * 0.02, 3) * 6 * smooth((Math.abs(x) - 16) / 20), -12, shore); },
    tex: { a: 'grass', b: 'gravel', rock: 'rock', tintA: 0xd8a070, tintB: 0xd8d0c0, mask: (x, z) => 1 - smooth((Math.abs(x - Math.sin(z * 0.1) * 3) - 1.5) / 1.5) }, grass: { color: 0x6a3a18, tip: 0xc88040, tall: 0.6, wind: 1.4, mask: (x, z) => smooth((Math.abs(x - Math.sin(z * 0.1) * 3) - 2.5) / 1.5) } });
  L.water = { y: -4, color: 0x06285a, shallow: 0x1090a0, wave: 0.5 };
  L.stop(-5, 12, 6, 0, -3, -14, 2, -24);
  L.put('tomb', 0, -38, { s: 1.2, dy: -0.6 });
  for (let z = 16; z > -28; z -= 8) for (const s of [-1, 1]) L.put('banner', Math.sin(z * 0.1) * 3 + s * 8, z, { s: 0.7, tint: L.r.pick([0xd08080, 0x80a0d0, 0xe0c080]), ghost: true });
  for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1, x = s * L.r.range(24, 60), z = L.r.range(-10, 60); if (L.height(x, z) > -3) L.put('whitehouse', x, z, { ry: s * -H + L.r.range(-0.4, 0.4), ghost: true, many: true, dy: -0.5 }); }
  L.scatter('palm', 30, [-50, 50, -60, 40], { skip: (x, z) => (Math.abs(x) < 12) || L.height(x, z) < -3, s0: 0.9, s1: 1.4 });
  for (let i = 0; i < 8; i++) L.put('catamaran', L.r.range(90, 200) * (i % 2 ? 1 : -1), L.r.range(-100, 150), { y: -4, ry: L.r() * 6, ghost: true, s: 1.5 });
  for (let i = 0; i < 6; i++) L.put('isle', L.r.range(-500, 500), -350 - L.r() * 300, { y: -4, s: 2 + L.r() * 2, ry: i, ghost: true });
  L.mover('hawk', { orbit: [30, 40, -60, 30], speed: 0.25, s: 2.5 });
  L.look(0, 16, -40);
});
def('deep', { sky: 'grad', zen: 0x2a90b0, hor: 0x0a3a60, ground: 0x0a0830, stars: 1, glow: 0.8, az: -1.2, el: 1.2, power: 2.2, sun: 0x90e0ff, fog: 0x0a3a60, dens: 0.012, fall: 0, fogSun: 0.2, fogSky: 0, amb: 1.2, hemi: 1, hemiC: 0x60c0e0, bounce: 0x201040, weather: 'bubbles', rays: 1, flare: 0, exp: 1.3, keep: true, fill: 0.3 }, 'deep', (L, o) => {
  const len = o.len || 500; L.flight = { w: 30, h: 20, speed: 22, alt: 0 };
  for (let i = 0; i < 6; i++) L.put('isle', (i % 2 ? 1 : -1) * L.r.range(50, 90), -i * 130 - 40, { y: 75, s: 1.8, ry: i, ghost: true });
  for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1, x = s * L.r.range(40, 120), z = 50 - L.r() * (len + 200); L.cyl('plain', x, -150, z, L.r.range(0.2, 0.8), 200, { n: 6, tint: L.r.pick([0x2a2450, 0x1e3a50, 0x3a2a50]), rz: L.r.range(-0.05, 0.05) }); if (i % 3 === 0) L.ball('glow', x, L.r.range(-20, 20), z, 0.8, { tint: 0x206080 }); }
  for (let i = 0; i < 14; i++) { const x = L.r.range(-50, 50), z = -L.r() * len; L.shaft(x, 50, z, x + 15, -40, z + 10, 5, 0x60c0ff, 0.05); }
  for (let i = 0; i < 12; i++) L.mover('dolphin', { escort: [L.r.range(-14, 14), L.r.range(-6, 8), -L.r.range(8, 40)], s: 1.3, ph: i });
  L.height = (x, z) => -90 + fbm(x * 0.01, z * 0.01, 3) * 40; L.terrain = { a: 'sand', b: 'rock', rock: 'rock', cx: 0, cz: -len / 2, inner: 200, innerZ: len / 2 + 200, tintA: 0x6070a0, scale: 4 };
});
def('festival', { base: 'predawn', tint: [1.1, 0.85, 1.1], weather: 'fireflies', hemi: 0.9 }, 'tavern', L => {
  L.area(-15, 15, -15, 15).start(0, 9); L.arena = { x: 0, z: 0, r: 12 };
  L.land({ amp: 0, bumps: 0, fn: (x, z, h) => h - smooth((z - 22) / 10) * 8 + smooth((-z - 30) / 60) * 30, tex: { a: 'flag', b: 'sand', rock: 'rock', tintA: 0xd8d0c8, mask: (x, z) => smooth((Math.max(Math.abs(x), Math.abs(z)) - 17) / 3) } });
  L.water = { y: -3, color: 0x081830, shallow: 0x184060, wave: 0.3 };
  for (let i = 0; i < 22; i++) { const a = PI + (i / 21) * PI, d = 24 + (i % 3) * 9; L.put('whitehouse', Math.cos(a) * d * 1.1, Math.sin(a) * d - (i % 2) * 4, { ry: Math.atan2(-Math.cos(a), -Math.sin(a)), ghost: true, s: 1.2 }); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.5; L.put('torch', Math.cos(a) * 15.5, Math.sin(a) * 15.5, { s: 1.4 }); }
  for (let i = 0; i < 4; i++) { L.put('lanterns', 0, -12 + i * 8, { y: 2.5, s: 2.2, ry: (i % 2 ? 0.2 : -0.2) }); L.light((i % 2 ? 5 : -5), 6, -12 + i * 8, 0xff9040, 60, 24); }
  L.put('campfire', -17, 4, { s: 2, ghost: true }); L.put('stall', 18, -2, { ry: -H, tint: 0x4060c0, ghost: true }); L.put('stall', -17, -8, { ry: H, tint: 0xc04040, ghost: true });
  for (let i = 0; i < 5; i++) L.put('catamaran', -40 + i * 20, 45 + (i % 2) * 15, { y: -3, ry: i, ghost: true });
  L.crowd = 10; L.crowdRing = 17.5;
});
def('storm', { base: 'storm', dens: 0.004, fall: 0.01, shadowR: 40 }, 'storm', L => {
  L.flight = { w: 40, h: 0, speed: 34, alt: 0, surface: true, swell: 2.5 };
  L.water = { y: 0, color: 0x081418, shallow: 0x1c3a40, wave: 2.5, chop: 1.1 };
});
def('burned', { base: 'overcast', tint: [1.1, 0.95, 0.85], fog: 0x4a4440, dens: 0.007, weather: 'ash', sat: 0.7, sun: 0xffc0a0, power: 1.5 }, 'sorrow', (L, o) => {
  const len = o.len || 200; L.trail(len, 8, 8);
  L.land({ amp: 0, bumps: 0.4, fn: (x, z, h) => { const d = Math.abs(x - L.path.x(z)); return h + 0.6 - smooth((d - 11) / 10) * 5 + Math.max(0, fbm(x * 0.01, z * 0.01, 4) - 0.6) * 60; }, tex: { a: 'ash', b: 'sand', rock: 'rock', tintB: 0x807870, tintR: 0x606060 } });
  L.water = { y: -0.8, color: 0x14161a, shallow: 0x2a2c2c, wave: 0.15 };
  for (let i = 0; i < 6; i++) L.put('oilrig', (i % 2 ? 1 : -1) * L.r.range(90, 220), -i * 70 - 20, { y: -1, ry: i, ghost: true });
  L.scatter(['charred', 'rubble', 'rock2', 'ruinwall'], 30, [-60, 60, -len - 40, 20], { skip: (x, z) => Math.abs(x - L.path.x(z)) < 13, ghost: true, tint: 0x555555, dy: -0.5 });
  for (let i = 0; i < 8; i++) { const z = -i * 28 - 10, x = L.path.x(z) + (i % 2 ? 14 : -14); L.fire(x, 0, z, 3); L.emit('smoke', x, 3, z, 3); }
  city(L, { x: 0, z: -len - 500, n: 20, spread: 200, y: 0, s: 1.5, arc: 2 });
});
def('tombs', { base: 'golden', az: -2.0, dens: 0.0018 }, 'sacred', (L, o, mode) => {
  if (mode === 'trek') {
    const len = o.len || 220; L.trail(len, 9, 4);
    L.land(dunes({ valley: [75, 70, 0.7], bumps: 0.3, fn: (x, z, h) => h + Math.max(0, z + 60) * 0.08 }));
    tombsValley(L, -90, !!o.glow);
    for (let i = 0; i < 8; i++) L.put(L.r.pick(['dome', 'ruinwall', 'colonnade', 'pillar2']), -40 - L.r() * 25, -10 - i * 9, { ry: 1 + i, ghost: true, s: i ? 1 : 0.8 });
    L.scatter(['rock1', 'rock3'], 30, [-70, 70, -len - 50, 20], { skip: (x, z) => Math.abs(x - L.path.x(z)) < 13, ghost: true });
    L.put('keep', 0, 260, { y: 20, ry: PI, ghost: true, s: 1.2 });
    return;
  }
  L.area(-20, 20, -22, 20).start(0, 17);
  L.land(dunes({ valley: [80, 70, 0.7], bumps: 0.4 }));
  tombsValley(L, -30, false);
  L.stop(-7, 8, 6, 2, -5, -8, 5, -15);
  L.put('device', 0, -4); L.put('cargo', -3, -6, 0.3); L.put('cargo', 3.5, -7, -0.4); L.put('cargo', -2.6, -7.3, 0.1); L.put('tent', 12, -6, { ry: -1.2, tint: 0x8090a0 }); L.put('console', -10, -2, 1.2);
  for (let i = 0; i < 8; i++) L.put('banner', -18 + i * 5, -24, { s: 0.5, tint: [0xc04040, 0x40a0c0, 0xe0c040][i % 3], ghost: true });
  L.scatter(['rock1', 'rock2'], 20, [-70, 70, -80, 50], { skip: (x, z) => Math.abs(x) < 24 && Math.abs(z) < 26, ghost: true });
  L.look(-50, 20, -70);
});

export const PLACES = Object.keys(P);
export function buildLayout(env, o = {}, mode = 'explore') {
  const d = P[env]; if (!d) throw new Error('Unknown place ' + env);
  const L = new Layout(env, o);
  d.fn(L, o, mode);
  let look = resolveLook(d.look, o);
  if (L.lookOver) { const { reset, ...ov } = L.lookOver; look = reset ? resolveLook(ov, { skywar: o.skywar }) : ov.base ? { ...resolveLook(ov, {}), ...ov } : { ...look, ...ov }; }
  L.env = look; L.music = d.music;
  if (L.flight) L.kind = 'flight';
  return L;
}
