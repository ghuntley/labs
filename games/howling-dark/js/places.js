// Every location in the book, as a recipe over the shared kit.
import { Layout, fbm, smooth, lerp } from './world.js';
import { resolveLook } from './looks.js';
import { dress } from './dressing.js';

const P = {};
const PI = Math.PI, H = PI / 2;
const def = (names, look, music, fn) => { for (const n of names.split(' ')) P[n] = { look, music, fn }; };

// ------------------------------------------------------------------ shared dressings
const SPACE = { sky: 'space', neb1: [0.08, 0.12, 0.35], neb2: [0.3, 0.1, 0.2] };
const RUSTAM = { ...SPACE, bodySun: [-0.6, 0.3, 0.75], bodies: [[-1.57, 0.05, 0.32, 0xb08850, 1]] };

// Line a room's walls with a kit panel of the given width.
function panel(L, m, w = 4, o = {}) {
  const { w: W, d: D, cz } = L.roomSize, s = o.s || 1, step = w * s, put = (x, z, ry) => L.put(m, x, z, { ry, s, ghost: true, many: true, tint: o.tint, shadow: false });
  const nz = Math.floor(D / step + 0.01), nx = Math.floor(W / step + 0.01);
  for (let i = 0; i < nz; i++) { const z = cz + (i - (nz - 1) / 2) * step; put(-W / 2, z, H); put(W / 2, z, -H); }
  for (let i = 0; i < nx; i++) {
    const x = (i - (nx - 1) / 2) * step;
    if (o.back !== false) put(x, cz + D / 2, PI);
    if (o.front !== false && !(o.gap && Math.abs(x) < o.gap + step / 2)) put(x, cz - D / 2, 0);
  }
}
function strips(L, c = 0x8090a0, light = 0xdde8ff, every = 6, i = 16) {
  const { w, d, h, cz } = L.roomSize;
  for (let z = cz - d / 2 + 3; z < cz + d / 2 - 1; z += every) { L.box('glow', 0, h - 0.08, z, Math.min(w * 0.4, 6), 0.06, 0.35, { tint: c }); L.light(0, h - 1, z, light, i, 16); }
}
function furnish(L, list, inset = 1.2) {
  const { w, d, cz } = L.roomSize;
  list.forEach((m, i) => { const s = i % 2 ? 1 : -1, z = cz + lerp(-d / 2 + 2.5, d / 2 - 2.5, (Math.floor(i / 2) + 0.5) / Math.ceil(list.length / 2)); L.put(m, s * (w / 2 - inset), z, { ry: -s * H }); });
}
const SHIP = { wall: 'hull', wtint: 0x70767e, floor: 'deck', ftint: 0xb0b4bc, ceil: 'hull', ctint: 0x50555c, trim: false, ftile: 3 };
const IMP = { wall: 'onyx', floor: 'onyx', ceil: 'onyx', trim: 'steel', ttint: 0xb08a48, ftile: 4 };
function shipRoom(L, w, d, h, o = {}) {
  L.room(w, d, h, { ...SHIP, ...o });
  panel(L, 'bulkhead', 4, { s: Math.min(1.5, h / 4), front: !o.window, gap: o.gap, tint: o.ptint });
  L.area(-w / 2 + 0.9, w / 2 - 0.9, -d / 2 + 0.9, d / 2 - 0.9);
}
function impRoom(L, w, d, h, o = {}) {
  L.room(w, d, h, { ...IMP, ...o });
  panel(L, 'impwall', 4, { s: h / 6, front: !o.window, gap: o.gap });
  L.area(-w / 2 + 1, w / 2 - 1, -d / 2 + 1, d / 2 - 1);
}
// An open deck floating before a view of space.
function vista(L, r = 9) {
  L.disc(r, 'onyx'); L.vista = true;
  L.cyl('gloss', 0, -6, 0, r * 0.5, 5.5, { r2: r, tint: 0x121318, n: 40 });
  L.cyl('glow', 0, -0.25, 0, r + 0.04, 0.08, { open: true, n: 64, tint: 0x305080 });
  L.cyl('steel', 0, 1.05, 0, r - 0.1, 0.06, { open: true, n: 64, tint: 0xb08a48 });
  for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; L.box('steel', Math.cos(a) * (r - 0.1), 0, Math.sin(a) * (r - 0.1), 0.06, 1.05, 0.06, { tint: 0x806838 }); }
  // canopy ribs behind the viewer
  for (let i = 0; i < 7; i++) { const a = 0.5 + i * 0.36; L.box('gloss', Math.cos(a) * (r + 0.3), 0, Math.sin(a) * (r + 0.3), 0.5, 9, 0.5, { tint: 0x15161a, ry: -a }); }
  L.start(0, r * 0.55).stop(0, -r * 0.55, 3, -r * 0.3, -3, -r * 0.3).look(0, 4, -100);
}
const far = (L, m, x, y, z, o = {}) => L.put(m, x, z, { y, ghost: true, shadow: false, ...o });
function crowd(L, ids, n, [x0, x1, z0, z1], o = {}) {
  for (let i = 0, k = 0; i < n * 6 && k < n; i++) {
    const x = L.r.range(x0, x1), z = L.r.range(z0, z1);
    if (!o.free && !L.free(x, z, 1)) continue;
    if (L.extrasCast.some(e => Math.hypot(e.x - x, e.z - z) < 1.5)) continue;
    L.extraCast(L.r.pick(ids), x, z, o.face ? Math.atan2(o.face[0] - x, o.face[1] - z) : L.r() * 6.28, { roam: o.roam, idle: o.idle || L.r.pick(['idle', 'idle2', 'talk', 'crossed', 'listen']), opt: true }); k++;
  }
}
function ranks(L, id, x0, z0, nx, nz, dx, dz, yaw, o = {}) { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) L.extraCast(id, x0 + i * dx, z0 + j * dz, yaw, { idle: 'idle', opt: (i + j) % 2 === 1, ...o }); }
const meadowLand = (o = {}) => ({ amp: 14, freq: 0.008, rim: 120, rimAt: 120, bumps: 0.3, tex: { a: 'grass', b: 'dirt', rock: 'rock', tintA: 0xb0c890, ...o.tex }, grass: { color: 0x3a5a1c, tip: 0x98a850, tall: 0.4, density: 0.8, ...o.grass }, ...o.land });
function woods(L, models, n, keep, span = 160, o = {}) { L.scatter(models, n, [-span, span, -span, span * 0.7], { skip: keep, ghost: true, s0: 0.9, s1: 1.6, ...o }); }
// A thin ring set into the floor.
function inlay(L, r, w, m, tint) { L.extra('inlay', { x: 0, y: 0.015, z: 0, r, w, m, tint }); }
function dome(L, r, c = 0x4060a0) { L.extra('dome', { x: 0, y: -r * 0.1, z: 0, r }); }

// ------------------------------------------------------------------ dreams
def('vision', { base: 'dream', bodies: [[-1.57, 0.32, 0.16, 0x5070ff, 3]], hor: 0x22305a }, 'dread', L => {
  L.disc(18, 'onyx'); L.kind = 'open';
  L.water = { y: -0.15, color: 0x020408, shallow: 0x0a1428, wave: 0.05, chop: 0.15 };
  for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, d = 22 + L.r() * 20; far(L, i % 3 ? 'stump' : 'pillar', Math.cos(a) * d, -0.5, Math.sin(a) * d, { s: 1 + L.r(), ry: a }); }
  far(L, 'brokenarch', 0, -2, -70, { s: 1.3 });
  far(L, 'monolith', 34, 0, -50, { ry: -0.6 });
  far(L, 'ruinwall', -30, -0.5, -24, { ry: 0.9, s: 1.5 }); far(L, 'ruinwall', 28, -0.5, 14, { ry: -2, s: 1.3 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5; L.extra('pillar', { x: Math.cos(a) * 40, y: 0, z: Math.sin(a) * 40, r: 2.5, h: 120, color: i % 2 ? 0x4060ff : 0x8060ff }); }
  L.light(0, 6, 0, 0x8090ff, 40, 30);
  // rings of light inlaid in the floor and shards adrift above it
  for (const r of [5, 11, 17.6]) inlay(L, r, 0.06, 'glow', 0x121c48);
  for (let i = 0; i < 18; i++) L.mover('shard', { orbit: [0, 4 + (i % 6) * 2.2, 0, 8 + (i * 3.7) % 22], speed: (i % 2 ? 1 : -1) * (0.03 + (i % 4) * 0.015), s: 1.5 + (i % 5) * 0.8 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + 0.3; far(L, 'rock2', Math.cos(a) * 26, 6 + (i * 5) % 14, Math.sin(a) * 26, { s: 1 + (i % 3) * 0.7, ry: a, rx: i, tint: 0x8090c0 }); }
  L.start(0, 12).stop(-7, 5, 7, 1, -6, -5, 5, -9, 0, -13).look(0, 12, -70);
  L.arena = { x: 0, z: 0, r: 12 }; L.hazard = 'hands';
});
def('void', { base: 'dream', zen: 0x000000, hor: 0x080a18, fog: 0x05060e, dens: 0.02, weather: 'gossamer', exp: 1.7 }, 'elegy', L => {
  L.disc(16, 'onyx'); L.kind = 'open';
  L.water = { y: -0.1, color: 0x010103, shallow: 0x06081a, wave: 0.05, chop: 0.3 };
  L.extra('pillar', { x: 0, y: 0, z: -30, r: 3, h: 200, color: 0x8090ff });
  for (let i = 0; i < 40; i++) { const a = L.r() * 6.28, d = 20 + L.r() * 60; L.ball('glow', Math.cos(a) * d, L.r.range(1, 30), Math.sin(a) * d, L.r.range(0.05, 0.25), { tint: 0x6070c0 }); }
  L.light(0, 5, -8, 0x8090ff, 40, 30);
  L.start(0, 11).stop(0, -11, -8, 4, 8, 0, -6, -6, 7, -8).look(0, 6, -30);
  L.extraCast('other', 0, -14, 0, { armed: true, idle: 'idle' });
});

// ------------------------------------------------------------------ aboard ship
def('medica', { base: 'lab', exp: 1.35, hemi: 1.0, power: 1.8, amb: 1.4 }, 'elegy', L => {
  shipRoom(L, 14, 18, 4.5, { floor: 'tiles', ftint: 0xe0e8f0, wtint: 0xe0e8f0, ptint: [1.7, 1.8, 1.9] });
  strips(L, 0x8090a0, 0xdde8ff, 6, 30);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { L.put('medbed', s * 5, -5 + i * 4.5, { ry: s * H }); L.box('glow', s * 6.2, 2.2, -5 + i * 4.5, 0.05, 0.5, 0.8, { tint: 0x184a60 }); }
  L.put('creche', -2.5, -7.6); L.put('creche', 2.5, -7.6); L.put('console', 0, -7.8);
  L.start(0, 6).stop(0, 1, -2.5, -3, 2.5, -4).look(0, 1.5, -8);
});
def('ship', { base: 'works', sun: 0xd0dcff, dens: 0.012 }, 'tension', L => {
  shipRoom(L, 10, 44, 4.5, { gap: 2.5 });
  strips(L, 0x7088a0, 0xc8d8ff, 6, 14);
  for (let z = 18; z > -20; z -= 8) { L.box('hull', 0, 3.9, z, 10, 0.6, 0.5, { tint: 0x80868e }); for (const s of [-1, 1]) L.box('glow', s * 3.6, 0, z + 4, 0.08, 0.02, 5, { tint: 0x604020 }); }
  L.put('blastdoor', 0, -22, { ghost: true }); L.put('blastdoor', 0, 22, { ry: PI, ghost: true });
  L.put('console', -3.6, -14, H); L.put('console', 3.6, -14, -H); L.put('locker', -3.9, 8, H); L.put('cargo', 3.5, 4, H); L.put('cargo', 3.5, 5.8, H); L.put('rack', 3.9, -4, -H); L.put('monitors', -4.6, -5, { ry: H, ghost: true });
  L.put('holo', 0, -17); L.extra('holo', { x: 0, y: 1, z: -17, globe: true });
  L.start(0, 18).stop(0, -14, -1.5, 6, 1.5, -2, -1.5, -8, 1.5, 11).look(0, 1.5, -20);
  L.extraCast('merc', 3, 12, -H, { idle: 'crossed', opt: true }); L.extraCast('merc2', -3, 1, H, { idle: 'idle', opt: true });
});
def('orbit', { base: 'space', az: -0.5, el: 0.25, bodySun: [-0.8, 0.3, 0.5], bodies: [[-1.57, -0.12, 0.5, 0xb08850, 1]], neb1: [0.1, 0.1, 0.3], neb2: [0.35, 0.15, 0.08] }, 'elegy', L => {
  vista(L);
  far(L, 'pharaoh', -260, 60, -520, { ry: 1.1 }); far(L, 'mistral', 300, 20, -600, { ry: -1.0, s: 0.8 });
  for (let i = 0; i < 9; i++) far(L, 'asteroid', L.r.range(150, 500), L.r.range(-80, 120), L.r.range(-700, -250), { s: L.r.range(0.5, 2.5), ry: i });
  for (let i = 0; i < 3; i++) L.mover('lighter', { orbit: [0, 30 + i * 8, -200, 120 + i * 30], speed: 0.08, s: 1.5 });
  L.look(0, -5, -100);
});
def('orbit_dark', { base: 'space', az: -2.9, el: 0.3, bodySun: [0.7, 0.4, 0.6], power: 1.6, sun: 0xa0b0ff, bodies: [[-1.57, -0.35, 0.55, 0xc0c8e0, 0], [-1.25, 0.22, 0.06, 0xc04020, 3]], neb1: [0.08, 0.1, 0.25], neb2: [0.2, 0.06, 0.12], exp: 1.3 }, 'dread', L => {
  vista(L);
  far(L, 'tether', 160, 0, -1200, { s: 0.6 });
  far(L, 'mistral', -200, 30, -400, { ry: 0.8, s: 0.7 });
  L.look(60, 20, -400);
});
def('cubiculum', { base: 'lab', sun: 0x90b8ff, iblTint: [0.6, 0.8, 1.2], fog: 0x101c2c, dens: 0.022, hemiC: 0x80a0c8, exp: 1.4 }, 'dread', L => {
  shipRoom(L, 12, 36, 6, { wtint: 0x607080, floor: 'floor', ftint: 0x8090a8 });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { if (i === 5 && s > 0) continue; L.put('creche', s * 4.6, -13 + i * 5, { ry: -s * H }); }
  for (let z = -14; z < 16; z += 7) { L.light(0, 4.5, z, 0x6090ff, 18, 14); L.box('glow', 0, 5.92, z, 1, 0.06, 3, { tint: 0x304870 }); L.emit('mist', 0, 0.3, z, 1, 0x8098c0); }
  for (const s of [-1, 1]) L.put('pipes', s * 3, 0, { y: 5.2, ry: H, s: 3, ghost: true });
  L.put('console', 0, -16.8);
  L.start(0, 15).stop(-2.6, 7, 2.6, 2, -2.6, -3, 2.6, -8, 0, -13).look(0, 2, -16);
});
function imperial(L, alarm) {
  impRoom(L, 16, 48, 6, alarm ? { gap: 2.5 } : { window: [12, 0.8, 5.2], mullions: 4 });
  if (alarm) L.put('impdoor', 0, -24, { ghost: true, s: 1.05 }); else L.backdrop = RUSTAM;
  L.box('velvet', 0, 0, 0, 3.4, 0.02, 44, { tint: 0x701820, tile: 2 });
  for (let z = -18; z <= 18; z += 9) {
    for (const s of [-1, 1]) { L.put('blackpillar', s * 5.6, z, { s: 0.5 }); L.put('banner', s * 5.6, z + 4.5, { y: 1.6, ry: -s * H, ghost: true }); }
    L.light(0, 4.8, z, alarm ? 0xff5040 : 0xffc080, 34, 18, alarm);
    if (alarm) L.box('glow', 0, 5.9, z, 4, 0.08, 0.4, { tint: 0xc01008 });
  }
  if (alarm) { L.put('console', -3, -22.6); L.put('cargo', 4.5, 12); }
  else { L.put('sofa', -6.2, -13.5, H); L.put('sofa', 6.2, -13.5, -H); L.put('desk', 0, -19); L.put('bust', -6.3, 4.5, H); L.put('bust', 6.3, 4.5, -H); }
  L.start(0, 20).stop(0, -15, -2.5, 8, 2.5, 0, -2.5, -8, 2.5, 13).look(0, 2.5, -24);
  L.arena = { x: 0, z: -8, r: 6 };
}
def('imperial', { base: 'hall', dens: 0.01 }, 'empire', L => { imperial(L, false); L.extraCast('legion', -4, -21, 0); L.extraCast('legion', 4, -21, 0); });
def('imperial_alarm', 'alarm', 'tension', L => imperial(L, true));
function observatory(L, dark) {
  L.rotunda(13, 7, { floor: 'onyx', wall: 'onyx', ceil: 'onyx', domeH: 0.5, arc: PI * 1.3 });
  L.items[1].ry = -PI * 0.65; // opening toward -z
  L.backdrop = dark ? { ...SPACE, neb1: [0.06, 0.06, 0.2], neb2: [0.15, 0.05, 0.2] } : RUSTAM;
  for (let i = 0; i <= 6; i++) { const a = PI * 0.65 + i / 6 * PI * 0.7; L.box('steel', Math.sin(a) * 13, 0, Math.cos(a) * 13, 0.25, 7, 0.25, { tint: 0xb08a48 }); }
  L.cyl('steel', 0, 6.8, 0, 12.95, 0.3, { open: true, n: 48, tint: 0xb08a48 });
  L.cyl('steel', 0, 0, 0, 6, 0.012, { n: 64, tint: 0x907040 }); L.cyl('marble', 0, 0, 0, 5.85, 0.02, { n: 64, tint: dark ? 0x404858 : 0x706860 }); L.cyl('glow', 0, 0, 0, 3.1, 0.025, { n: 48, tint: dark ? 0x101c40 : 0x403018 }); L.cyl('onyx', 0, 0, 0, 3.02, 0.03, { n: 48 });
  L.put('holo', 0, 0); L.extra('holo', { x: 0, y: 1, z: 0, globe: true });
  L.put('seat', 2.2, 1.5, -2.2); L.put('sofa', -9, 4, 2); L.put('sofa', 9, 4, -2); L.put('console', -8.5, -6, 0.95); L.put('console', 8.5, -6, -0.95);
  L.light(0, 5, 0, dark ? 0x6070c0 : 0xffc080, 40, 22); L.light(0, 5, 8, dark ? 0x6070c0 : 0xffc890, 20, 14); L.light(0, 3, -9, 0x6080ff, 20, 14);
  L.start(0, 10).stop(0, -9, -4, -2, 4, -2, -4, 4, 4, 4).look(0, 3, -30); L.vista = true;
}
def('observatory', { base: 'hall', amb: 1.0, exp: 1.5 }, 'elegy', L => observatory(L, false));
def('observatory_dark', { base: 'gloom', dens: 0.01 }, 'elegy', L => observatory(L, true));
def('council', { base: 'hall', shadowR: 18 }, 'empire', L => {
  shipRoom(L, 18, 22, 6, { window: [12, 1, 5], floor: 'onyx', ftint: 0xffffff });
  L.backdrop = RUSTAM;
  L.put('council', 0, -1, H); L.extra('holo', { x: 0, y: 0.8, z: -1, globe: true });
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; L.put('chair', Math.sin(a) * 2.3, -1 + Math.cos(a) * 4.2, { ry: a + PI, ghost: true }); }
  for (const s of [-1, 1]) for (const z of [-6, 0, 6]) L.put('banner', s * 8.2, z, { y: 1.2, ry: -s * H, ghost: true });
  L.put('monitors', -8.4, 8, { ry: H, s: 0.8, ghost: true });
  L.light(0, 5, -1, 0xffd0a0, 40, 20); L.light(0, 2.5, -1, 0x4090ff, 12, 8); L.light(0, 5, 7, 0xffc890, 20, 14);
  L.start(0, 8).stop(0, 5, -4.5, 2, 4.5, 1, -4.5, -5, 4.5, -5).look(0, 1.5, -6);
  L.ring = { x: 0, z: -1, rx: 3.4, rz: 5.4 };
});
def('quarters', 'warm', 'elegy', L => {
  L.room(14, 16, 4.5, { wall: 'panelwood', floor: 'wood', ftint: 0xc0a080, ceil: 'hull', ctint: 0x504840, trim: 'steel', ttint: 0xb08a48, window: [5, 1.2, 3.4] });
  L.backdrop = SPACE;
  L.put('rug', 0, 0, { ghost: true });
  L.put('table', 0, -1, { s: 1.3 }); for (const x of [-0.7, 0.7]) { L.put('chair', x, -2.1, { ghost: true }); L.put('chair', x, 0.1, { ry: PI, ghost: true }); }
  L.put('bunk', -6, -4); L.put('shelf', 6.6, -4, -H); L.put('sofa', 6.2, 3, -H); L.put('desk', -5.8, 3.5, H); L.put('drape', -3.8, -7.8, { s: 0.62, ghost: true }); L.put('drape', 3.8, -7.8, { s: 0.62, ghost: true });
  L.put('lantern', 0, -1, { y: 3.5, ghost: true }); L.light(0, 3.2, -1, 0xffb070, 30, 16); L.light(-4, 3, 4, 0xffc890, 12, 10);
  L.start(0, 6).stop(0, 2, -4, -1, 4.5, -2, -3, -5.5, 3, -5.5).look(0, 1.5, -8);
  L.ring = { x: 0, z: -1, rx: 2.6, rz: 2.2 };
});
def('cabin', { base: 'works', dens: 0.02 }, 'tension', L => {
  shipRoom(L, 10, 18, 4, { window: [6, 1.2, 3.2], gap: 0 });
  L.backdrop = { sky: 'dusk', gain: 1.2 };
  for (const s of [-1, 1]) { L.put('masks', s * 4.6, -3, { ry: -s * H, ghost: true }); L.put('seat', s * 3.4, 3, -s * H); L.put('seat', s * 3.4, 5, -s * H); L.put('table', s * 3.6, -6.5, { ry: H, s: 0.7 }); }
  L.put('rock1', 3.6, -6.5, { y: 0.55, s: 0.15, ghost: true }); L.put('cargo', -3.4, 7.5);
  strips(L, 0x806040, 0xffc080, 6, 12);
  L.start(0, 6).stop(0, -5, -2, -5.5, 2, -5.5, -2, 0, 2, 1).look(0, 1.5, -9);
  L.hazard = 'fire';
});
function hangar(L, alarm) {
  L.room(40, 60, 18, { ...SHIP, floor: 'floor', ftint: 0x9098a0, ftile: 6, window: [30, 0, 14], mullions: 0 });
  L.backdrop = RUSTAM; L.field(0, 7, -30.3, 30, 14, 0, alarm ? 0xff3020 : 0x3070c0); L.extras.at(-1).a = 0.12;
  panel(L, 'gantry', 8, { front: false });
  L.area(-16.5, 16.5, -28, 26);
  for (let z = -24; z <= 24; z += 12) { L.put('truss', -10, z, { y: 16, ghost: true }); L.put('truss', 10, z, { y: 16, ghost: true }); L.light(0, 12, z, alarm ? 0xff6050 : 0xd0dcff, 120, 40, alarm); }
  for (const s of [-1, 1]) { L.box('plain', s * 6, 0, 0, 0.25, 0.01, 56, { tint: 0xa08020 }); for (let i = 0; i < 4; i++) L.put('lighter', s * 12, -20 + i * 13, { y: 11.5, ry: -s * H, ghost: true }); }
  L.put('shuttle', 0, -19, { ry: PI });
  L.put('container', -13, 10); L.put('container', 13, 2); L.put('cargostack', 12, 16); L.put('cargostack', -13, -8); L.put('cargostack', 13, -14); L.put('barrel', -11, 16); L.put('barrel', -11.8, 16.5);
  L.put('barrier', -8, 4, 0.2); L.put('barrier', 8, -4, -0.2); L.put('console', -9, -24);
  L.start(0, 22).stop(0, -8, -9, 8, 9, 6, -8, -6, 8, -12).look(0, 5, -30);
  L.arena = { x: 0, z: 4, r: 10 }; L.hazard = 'fire';
}
def('hangar', { base: 'works', dens: 0.008, shadowR: 34, sun: 0xd8e0ff }, 'empire', L => {
  hangar(L, false);
  for (let i = 0; i < 6; i++) L.put('banner', -12.5 + i * 5, 0, { y: 8, s: 1.8, ghost: true, tint: [0xffffff, 0x8080ff, 0x80ff90, 0xffe080, 0x606060, 0xff80ff][i] });
  crowd(L, ['merc', 'merc2', 'officer'], 6, [-14, 14, -10, 20]);
});
def('hangar_alarm', { base: 'alarm', dens: 0.01, shadowR: 34 }, 'battle', L => { hangar(L, true); L.emit('smoke', -12, 1, -8, 1); });
def('bridge', { base: 'works', sun: 0xa0c0ff, dens: 0.01 }, 'wonder', L => {
  shipRoom(L, 20, 22, 6, { window: [16, 0.8, 5.4], mullions: 5 });
  L.backdrop = { sky: 'space', bodies: [[-1.75, 0.12, 0.07, 0x80b0ff, 2], [-1.35, 0.05, 0.05, 0x8070a0, 1]], neb1: [0.1, 0.2, 0.5], neb2: [0.3, 0.1, 0.4] };
  far(L, 'ringcity', 200, 60, -1400, { s: 0.3, rx: 1.2, rz: 0.3 });
  for (let i = -2; i <= 2; i++) { L.put('console', i * 3.2, -8.5 + Math.abs(i) * 0.6, -i * 0.15); L.put('seat', i * 3.2, -7.3 + Math.abs(i) * 0.6, PI - i * 0.15); }
  L.put('holo', 0, 0); L.extra('holo', { x: 0, y: 1, z: 0, globe: true }); L.put('seat', 0, 3, { ry: PI, s: 1.2 });
  furnish(L, ['console', 'console', 'console', 'console'], 1.3);
  strips(L, 0x405880, 0x90b0ff, 7, 18); L.light(0, 3, 0, 0x4090ff, 15, 10);
  L.start(0, 8.5).stop(0, -5, -4.5, 1, 4.5, 1, -4, 5.5, 4, -4).look(0, 3, -20); L.vista = true;
  L.extraCast('merc2', -6.4, -5.6, PI, { idle: 'idle', opt: true });
});
def('cell', { base: 'alarm', sun: 0xff7060, dens: 0.02, exp: 1.5 }, 'dread', L => {
  shipRoom(L, 10, 12, 4.5);
  L.put('bunk', -3.6, -3); L.put('table', 3, -3.5, { ry: H, s: 0.8 }); L.put('chair', 2, -3.5, { ry: H, ghost: true });
  L.put('cellbars', -2.5, 5.5, { ghost: true }); L.area(-4, 4, -5, 5);
  L.box('glow', 0, 4.4, 0, 3, 0.06, 0.5, { tint: 0xc01008 }); L.light(0, 3.6, -1, 0xff3020, 30, 14);
  L.start(0, 3.8).stop(0, -1.5, -2, 0.5, 2, 0).look(0, 1.5, -5);
});
def('brig', { base: 'gloom', dens: 0.02 }, 'tension', L => {
  impRoom(L, 12, 14, 5, { gap: 2 });
  L.put('impdoor', 0, -7, { ghost: true, s: 0.85 });
  L.put('table', 0, -0.5, { s: 0.9, tint: 0x606060 }); L.put('chair', 0, -1.6, { ghost: true }); L.put('cot', -4.4, 3);
  L.put('cellbars', 4.2, -2, { ry: H, ghost: true }); L.solid(4.2, -2, [0.1, 2]);
  L.box('glow', 0, 4.9, -0.5, 1.5, 0.06, 0.3, { tint: 0x8090b0 }); L.light(0, 4, -0.5, 0xb0c0ff, 30, 14);
  L.shaft(0, 5, -0.5, 0, 0, -0.5, 1.2, 0xa0b0ff, 0.06);
  L.start(0, 4.5).stop(0, -3, -2.5, 0, 2.5, 1).look(0, 1.5, -6);
});
def('gym', { base: 'works', sun: 0xffe0c0, dens: 0.01 }, 'tension', L => {
  shipRoom(L, 22, 26, 6, { floor: 'wood', ftint: 0xc0a080 });
  strips(L, 0x908070, 0xffe0c0, 6, 24);
  L.put('mat', 0, -1, { s: 1.5, ghost: true });
  for (const s of [-1, 1]) { L.put('rack', s * 9.8, -6, -s * H); L.put('rack', s * 9.8, 5, -s * H); L.put('dummy', s * 9, -1); L.put('dummy', s * 9, 1.5); L.put('banner', s * 5, -12.4, { y: 1.2, ghost: true }); }
  L.start(0, 8).stop(0, -6, -5, 4, 5, 4).look(0, 1.5, -10);
  L.arena = { x: 0, z: -1, r: 8 };
  L.extraCast('merc', -8, 8, 2.4, { idle: 'crossed', opt: true }); L.extraCast('merc2', 8, 8.5, -2.4, { idle: 'idle', opt: true });
});
def('hold', { base: 'works', dens: 0.012, shadowR: 30 }, 'empire', L => {
  L.room(28, 40, 12, { ...IMP, floor: 'deck', ftint: 0x808088 });
  panel(L, 'impwall', 4, { s: 2 }); L.area(-12, 12, -18, 18);
  for (let z = -14; z <= 14; z += 9) { L.light(0, 9, z, 0xffc890, 80, 30); L.box('glow', 0, 11.9, z, 6, 0.08, 0.5, { tint: 0x907050 }); }
  L.put('cargostack', -10, -10); L.put('cargostack', 10, -4); L.put('cot', -9, 6, 0.2); L.put('cot', -10.5, 9); L.put('cargo', 10, 10); L.put('rack', 0, -18.5);
  for (const s of [-1, 1]) L.put('catwalk', s * 10.5, 0, { y: 6, ghost: true });
  L.start(0, 14).stop(0, -8, -4, 4, 4, 2, 0, -14).look(0, 2, -18);
  ranks(L, 'legion', -8, -15, 3, 4, 1.8, 2.2, 0.5); ranks(L, 'legion', 4.4, -15, 3, 4, 1.8, 2.2, -0.5);
});
def('office', 'warm', 'empire', L => {
  L.room(18, 20, 7, { wall: 'panelwood', floor: 'wood', ftint: 0xb09070, ceil: 'panelwood', trim: 'steel', ttint: 0xd4a64a });
  L.put('rug', 0, 0, { s: 1.6, ghost: true });
  L.put('desk', 0, -5, { s: 1.4 }); L.put('armchair', 0, -7); L.put('armchair', -2.5, -2.5, { ry: 2.6, ghost: true }); L.put('armchair', 2.5, -2.5, { ry: -2.6, ghost: true });
  for (const s of [-1, 1]) {
    for (const z of [-6, 6]) L.put('shelf', s * 8.6, z, { ry: -s * H, s: 1.3 });
    for (const z of [-2, 2]) L.put('trophy', s * 8.9, z, { y: 3, ry: -s * H, s: 1.6, ghost: true });
    for (let i = 0; i < 3; i++) L.put('standard', s * (4 + i * 1.2), -9.5, { y: 1.8, s: 1.5, ghost: true });
    L.put('banner', s * 8.8, 0, { y: 0.5, ry: -s * H, s: 0.6, ghost: true });
  }
  L.put('trophy', 0, -9.9, { y: 3.4, s: 2.4, ghost: true }); L.put('chandelier', 0, 0, { y: 7, ghost: true });
  L.light(0, 4.5, 0, 0xffc080, 50, 22); L.light(0, 4, -6, 0xffd0a0, 20, 12);
  L.start(0, 7.5).stop(0, -2.8, -6, 0, 6, -3, -5.5, -6.5, 5, 4).look(0, 2.5, -10);
});

// ------------------------------------------------------------------ Rustam
const DUST = { base: 'golden', az: -0.7, minEl: 0.5, tint: [1.15, 0.95, 0.75], dens: 0.004, fog: 0x8a6a48, weather: 'dust', sat: 0.95, exp: 1.25, amb: 1.6, hemi: 0.8, hemiC: 0xc0a080, bodies: [[-1.2, 0.3, 0.06, 0xd8c0a0, 0]] };
function arslanSky(L) {
  far(L, 'murakami', -60, -5, -330, { ry: 0.3 });
  far(L, 'grounded', 150, -2, -120, { ry: 1.2, s: 1.3 }); far(L, 'grounded', -170, -2, -40, { ry: -1.3 }); far(L, 'grounded', 120, -2, -300, { ry: 0.4, s: 1.6 });
  far(L, 'skyline', 0, -5, -520, { s: 1.2 });
}
def('arslan', DUST, 'city', L => {
  L.area(-11, 11, -60, 30).start(0, 24);
  L.land({ amp: 20, rim: 140, rimAt: 300, bumps: 0.1, tex: { a: 'dirt', b: 'gravel', rock: 'cliff', tintA: 0xd0b090, mask: (x, z) => smooth((Math.abs(x) - 6) / 4) } });
  L.box('flag', 0, -0.3, -15, 12, 0.36, 110, { tint: 0xd0b8a0, tile: 5 });
  L.stop(0, -50, -5, 8, 5, -6, -5, -22, 5, -36);
  L.row(['hulk1', 'hulk2'], 13, 30, -70, 1); L.row(['hulk2', 'hulk1'], -13, 26, -70, -1);
  arslanSky(L);
  L.put('shuttle', 0, 48, { ry: 0.6, ghost: true });
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = 16 - i * 13; L.put('stall', s * 9.5, z, { ry: -s * H, tint: L.r.pick([0xffffff, 0xc0d0ff, 0xffd0c0]) }); L.put('lamp', -s * 7, z, -s * H); L.emit('mist', s * 6, 0.5, z - 5, 0.8, 0xc0b0a0); }
  L.put('booth', -9, -30, H); L.put('scaffold', 11, -14, -H); L.put('cargostack', -9.5, 22); L.put('barrel', 9, 2); L.put('neon', 12.5, -40, { y: 4, ry: -H, ghost: true });
  for (let i = 0; i < 5; i++) L.mover('fish', { orbit: [-8, 3.5 + i * 0.3, -8, 2 + i * 0.7], speed: 0.8, s: 1.2 });
  crowd(L, ['civ', 'civ2', 'merc', 'cyborg'], 12, [-8, 8, -55, 20], { roam: true });
  L.look(-60, 80, -330);
});
def('den', { base: 'warm', sun: 0xffa070, iblTint: [1.2, 0.8, 0.7], fog: 0x180c0a, dens: 0.025 }, 'city', L => {
  L.room(16, 20, 6, { wall: 'rust', wtint: 0x907060, floor: 'wood', ftint: 0x806050, ceil: 'rust', ctint: 0x504040, trim: false });
  for (const [x, z] of [[-5, -5], [5, -4], [-5, 3], [5, 4]]) L.put('cushions', x, z, x);
  for (let i = 0; i < 10; i++) L.put('lantern', L.r.range(-6, 6), L.r.range(-8, 8), { y: 4 + L.r(), ghost: true });
  for (const x of [-5, 0, 5]) L.put('drape', x, -9.8, { s: 0.85, ghost: true });
  L.put('pipes', 0, 0, { y: 5.3, s: 1.3, ghost: true });
  L.put('rug', 0, 0, { s: 1.6, ghost: true });
  for (const s of [-1, 1]) { for (const z of [-6, 0, 6]) L.put('drape', s * 7.9, z, { ry: -s * H, s: 0.85, ghost: true, tint: 0xc0a0ff }); L.put('candle', s * 2.6, -8.5); L.put('barrel', s * 7, 8.5); }
  L.put('masks', 0, 9.95, { ry: PI, ghost: true });
  L.light(-4, 3.5, -4, 0xff8040, 25, 14); L.light(4, 3.5, 3, 0xff6040, 25, 14); L.light(0, 4, -7, 0xc040a0, 20, 12);
  L.emit('mist', 0, 1.5, 0, 1.2, 0x806060);
  L.start(0, 8).stop(0, -6, -2, 0, 2, 1).look(0, 1.5, -9);
  L.extraCast('civ', -6.5, -7, 0.8, { idle: 'crossed', opt: true }); L.extraCast('civ2', 6.5, 6, -2, { idle: 'idle', opt: true });
});
def('teahouse', { base: 'sunset', az: -2.0, dens: 0.0025, weather: 'petals' }, 'city', L => {
  L.kind = 'open'; L.area(-15, 15, -15, 15); L.walk = () => 0;
  L.box('wood', 0, -0.5, 0, 32, 0.5, 32, { tint: 0xc0a080, tile: 2 });
  L.box('hull', 0, -40, 0, 34, 39.5, 120, { tint: 0xa09890, tile: 10 });
  for (let i = -14; i <= 14; i += 4) { L.put('railing', i, -15.8, { ghost: true }); L.put('railing', i, 15.8, { ghost: true }); L.put('railing', -15.8, i, { ry: H, ghost: true }); L.put('railing', 15.8, i, { ry: H, ghost: true }); }
  L.put('teahut', 0, -24, { ghost: true }); L.put('teahut', 0, 24, { ry: PI, ghost: true });
  for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) { L.put('teatable', x, z); L.put('screen', x, z + (z < 0 ? -2 : 2), { ghost: true }); L.put('lantern', x, z, { y: 3.6, ghost: true }); L.light(x, 3, z, 0xff9040, 14, 12); L.cyl('wood', x * 1.15, 0, z * 1.15, 0.15, 5, { tint: 0xa03020, n: 8 }); }
  for (const s of [-1, 1]) { L.put('planter', s * 14, 0, H); L.put('brazier', s * 13.5, -6); L.put('olive', s * 13.5, 6, { s: 0.8 }); }
  L.terrain = { a: 'dirt', b: 'gravel', rock: 'cliff', cx: 0, cz: 0, inner: 100, innerZ: 100, tintA: 0xc0a080 };
  L.height = (x, z) => -40 + (fbm(x * 0.005, z * 0.005, 3) - 0.4) * 80 * smooth((Math.hypot(x, z) - 300) / 300);
  for (let i = 0; i < 40; i++) { const a = L.r() * 6.28, d = 50 + L.r() * 220; far(L, L.r.pick(['block1', 'block2', 'block3', 'hulk1']), Math.cos(a) * d, -40, Math.sin(a) * d, { ry: a, s: 1 + L.r() * 0.6 }); }
  far(L, 'murakami', -120, -40, -380, { ry: 0.4 }); far(L, 'grounded', 200, -40, -150, { ry: 1, s: 1.5 });
  L.start(0, 11).stop(0, -7, -6, 2, 6, 0, 0, 4).look(-120, 60, -380);
  L.arena = { x: 0, z: 0, r: 10 };
});
def('teahouse_low', { base: 'warm', shadowR: 20 }, 'tension', L => {
  L.room(22, 26, 7, { wall: 'panelwood', floor: 'wood', ftint: 0xc09070, ceil: 'wood', ctint: 0x604030, trim: 'gloss', ttint: 0x801810 });
  for (const s of [-1, 1]) for (let z = -9; z <= 9; z += 6) { L.cyl('gloss', s * 8.5, 0, z, 0.3, 7, { tint: 0x801810, solid: true, n: 12 }); L.put('screen', s * 10.5, z + 3, { ry: H, s: 1.5, ghost: true }); L.put('lantern', s * 5, z, { y: 5.5, s: 1.5, ghost: true }); }
  for (let z = -8; z <= 8; z += 8) L.light(0, 5, z, 0xff9050, 40, 20);
  L.put('impdoor', 0, -13, { s: 1.0, ghost: true }); for (const s of [-1, 1]) { L.put('screen', s * 4.6, -12.6, { s: 1.5, ghost: true }); L.put('banner', s * 8.5, -12.8, { y: 1.5, ghost: true, tint: 0xffc080 }); L.put('planter', s * 10, -9, -s * H); }
  for (let z = -9; z <= 9; z += 6) L.box('gloss', 0, 6.3, z, 22, 0.4, 0.4, { tint: 0x601010 });
  L.put('rug', 0, 0, { s: 1.5, ghost: true }); L.put('brazier', -6, -11); L.put('brazier', 6, -11); L.put('teatable', -6, 11); L.put('planter', 6, 11.5);
  L.start(0, 10).stop(0, -9, -4, 0, 4, -3).look(0, 2, -12);
  L.arena = { x: 0, z: 0, r: 7 };
});

// ------------------------------------------------------------------ March Station and the Enigma
const RAIN = { base: 'overcast', tint: [0.6, 0.7, 0.95], gain: 0.6, dens: 0.012, fall: 0.02, fog: 0x26303e, power: 1.0, sun: 0xa0b0e0, exp: 1.6, amb: 1.5, wet: 0.8, hemi: 0.9, hemiC: 0x7080b0, fill: 0.25, rim: 0.6, weather: 'rain', glowK: 1.3, bloom: 0.1, lamps: 1.5 };
def('station', RAIN, 'city', L => {
  L.area(-10, 10, -50, 24).start(0, 20);
  L.box('asphalt', 0, -0.5, -20, 200, 0.5, 300, { tile: 5, tint: 0x909098 });
  L.stop(0, -42, -5, 6, 5, -10, -4, -26);
  L.row(['block1', 'block2', 'block3'], 12, 40, -90, 1, { gap: 2 }); L.row(['block2', 'block3', 'block1'], -12, 36, -90, -1, { gap: 2 });
  far(L, 'skyline', 0, 0, -200); far(L, 'skyline', 0, 0, 160, { ry: PI });
  far(L, 'ringcity', 0, 1450, -300, { ry: 0.3 });
  far(L, 'tram', 0, 14, -60, { ry: H });
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = 14 - i * 11; L.put('lamp', s * 9, z, -s * H); L.put(i % 3 ? 'stall' : 'booth', -s * 9.5, z - 4, s * H); L.light(-s * 8, 5, z, i % 2 ? 0xff4088 : 0x40c0ff, 50, 22); L.put('neon', -s * 11.5, z - 4, { y: 5, ry: s * H, ghost: true }); }
  L.put('planter', 8.5, -46); L.emit('mist', 0, 0.5, -10, 1.5); L.emit('mist', 0, 0.5, -35, 1.5);
  crowd(L, ['civ', 'civ2', 'cyborg', 'merc'], 12, [-7, 7, -45, 15], { roam: true });
  L.look(0, 20, -100);
});
def('clinic', { base: 'lab', sun: 0xd0fff0, iblTint: [0.9, 1.05, 1.0], hemiC: 0xa0c0b8 }, 'tension', L => {
  L.room(16, 20, 5, { wall: 'white', wtint: 0xb8d0c8, floor: 'tiles', ftint: 0x90a098, ceil: 'concrete', ctint: 0x808888, trim: 'steel', ttint: 0x607070, wtile: 2.5 });
  for (const s of [-1, 1]) { L.box('tiles', s * 7.97, 0, 0, 0.06, 1.3, 20, { tint: 0x508878 }); L.box('glow', s * 7.93, 1.3, 0, 0.04, 0.03, 20, { tint: 0x205040 }); L.put('locker', s * 7.6, -1.5, { ry: -s * H, s: 0.9 }); }
  L.box('tiles', 0, 0, -9.97, 16, 1.3, 0.06, { tint: 0x508878 }); L.put('pipes', 4, 0, { y: 4.5, ry: H, s: 1.5, ghost: true }); L.put('creche', -4.5, -8.6, { s: 0.9 }); L.put('shelf', -7.7, 8, { ry: H, s: 0.9 });
  strips(L, 0x60a090, 0xb0ffe0, 6, 18);
  L.put('medbed', -4, -4, 0.3); L.put('medbed', 4, -5, -0.3);
  for (const s of [-1, 1]) for (const z of [1, 5]) L.put('tank', s * 6.5, z, { s: 0.8, tint: 0x60ffa0 });
  L.put('desk', 0, -8, { tint: 0x909090 }); L.put('monitors', 0, -9.95, { y: 0.8, ghost: true }); L.put('neon', -7.8, -7, { y: 0.5, ry: H, ghost: true }); L.put('machine', 6.5, -8.5, { s: 0.6 });
  L.start(0, 8).stop(0, -3, -3, 2, 3, 2).look(0, 1.5, -9);
});
def('docks', { ...RAIN, weather: null, wet: 0.6, dens: 0.008 }, 'city', L => {
  L.kind = 'open'; L.area(-7, 7, -40, 20); L.walk = () => 0;
  L.box('concrete', 0, -3, -10, 16, 3, 70, { tile: 5, tint: 0x909498 });
  L.water = { y: -4, color: 0x081418, shallow: 0x183038, wave: 0.15 };
  for (let z = -42; z <= 22; z += 4) for (const s of [-1, 1]) L.put('railing', s * 7.8, z, { ry: H, ghost: true });
  L.box('concrete', 0, -6, -60, 60, 6, 30, { tint: 0x808488 });
  L.put('lift', 0, -58, { ghost: true }); L.put('container', -14, -52, { ry: 1.4, ghost: true }); L.put('container', 15, -55, { ry: 1.7, ghost: true }); L.put('container', 15, -55, { ry: 1.6, y: 2.6, ghost: true });
  L.put('cargostack', -5.5, 0); L.put('cargostack', 5, -18); L.put('desk', 4.5, -34, { ry: -0.4, tint: 0x808080 });
  for (let z = -36; z <= 16; z += 13) { L.put('lamp', -7.3, z, H); }
  for (let i = 0; i < 8; i++) far(L, 'lift', (i % 2 ? 1 : -1) * (50 + i * 12), -5, -40 - i * 25, { s: 1.5 });
  far(L, 'skyline', 0, -5, -260); far(L, 'freighter', 80, 60, -250, { ry: 0.8 });
  for (let i = 0; i < 8; i++) L.mover('gull', { orbit: [0, 10 + i, -15, 12 + i * 3], speed: 0.3 + i * 0.03, s: 1.3 });
  L.start(0, 16).stop(2, -32, -2, -10, 2, 6).look(0, 15, -60);
});
def('aquarium', { base: 'gloom', sun: 0x60c0d0, iblTint: [0.5, 1, 1.1], hemiC: 0x50a0b0, fog: 0x041014, dens: 0.015 }, 'dread', L => {
  L.room(20, 22, 8, { wall: 'onyx', floor: 'onyx', ceil: 'onyx', trim: 'steel', ttint: 0xb08a48, window: [18, 0.5, 7.5], mullions: 4 });
  L.backdrop = { sky: 'grad', zen: 0x1a7088, hor: 0x083048, ground: 0x020810, stars: 1, glow: 0.6 };
  L.extra('aqua', { x: 0, y: 4, z: -11.6, w: 18, h: 7 });
  for (let i = 0; i < 16; i++) L.mover('fish', { orbit: [(i % 4 - 1.5) * 5, 1.5 + (i * 0.37) % 5, -20 - (i % 3) * 3, 3 + (i % 5)], speed: 0.25 + (i % 4) * 0.07, s: 1 + (i % 5) * 0.5 });
  L.put('armchair', 0, -6, { s: 1.3 }); L.put('perch', 2, -6.5);
  for (const [x, z] of [[-3, -6], [3.5, -4], [-5, -3], [6, -7], [-7, -7], [-6, 3], [6.5, 2], [-4, 6]]) L.put('books', x, z, x);
  for (const s of [-1, 1]) for (const z of [-4, 0, 4, 8]) L.put('shelf', s * 9.6, z, { ry: -s * H, s: 1.4 });
  L.light(0, 4, -9, 0x40b0d0, 60, 24); L.light(1, 4, -3, 0xffc080, 18, 12); L.light(0, 5, 6, 0x60a0c0, 20, 16);
  L.shaft(0, 7, -11, 0, 0, -2, 3, 0x40b0d0, 0.05);
  L.start(0, 8.5).stop(0, -4, -4, -1, 4, 0, -2, 3.5).look(0, 3, -20);
});
def('enigma', { base: 'works', dens: 0.0016, fog: 0x1c2436, shadowR: 40, sun: 0xc0d0ff, power: 1.8, exp: 1.4, bloom: 0.09, hemi: 1.0, hemiC: 0x90a0c8 }, 'wonder', L => {
  L.kind = 'open'; L.area(-14, 14, -50, 24); L.walk = () => 0; L.start(0, 20);
  L.box('deck', 0, -2, -15, 32, 2, 90, { tile: 4, tint: 0x70767e });
  for (let z = -56; z <= 28; z += 4) for (const s of [-1, 1]) L.put('railing', s * 15.8, z, { ry: H, ghost: true });
  // the cavernous hold
  L.cyl('hull', 0, 60, -200, 420, 2400, { rx: H, open: true, n: 32, tile: 60, tint: 0xa0a8c0 });
  for (let i = 0; i < 12; i++) { L.cyl('glow', 0, 60, 300 - i * 130, 415, 3, { rx: H, open: true, n: 32, tint: i % 2 ? 0x4060a0 : 0xa07040 }); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; L.box('glow', Math.cos(a) * 412, 60 + Math.sin(a) * 412, -200, 2, 2, 2000, { tint: 0x203050 }); }
  const ships = ['freighter', 'galleon', 'mistral', 'schiavona', 'freighter', 'pharaoh'];
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1; far(L, ships[i % 6], s * (110 + (i % 3) * 70), -60 + (i * 47) % 200, 60 - i * 90, { ry: s * 0.3 + i, s: 0.6 }); }
  far(L, 'galleon', 0, 30, -260, { ry: 1.2, s: 1.2 });
  L.stop(0, -44, -7, 6, 7, -8, -7, -22, 7, -32);
  for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = 14 - i * 8; L.put('stall', s * 12.5, z, { ry: -s * H, tint: L.r.pick([0xffffff, 0xa0c0ff, 0xffc0e0, 0xc0ffc0]) }); L.light(s * 10, 4, z, [0xffb060, 0x60c0ff, 0xff60a0][i % 3], 30, 18); L.put('neon', s * 15, z + 3, { y: 3, ry: -s * H, ghost: true }); }
  L.put('cage', -10, 12); L.put('books', 11, -12); L.put('books', 11.5, -13.5, 2);
  L.mover('sarcophagus', { orbit: [0, 3, -15, 6], speed: 0.15 });
  crowd(L, ['civ', 'civ2', 'cyborg', 'noble', 'merc2', 'warrior'], 14, [-9, 9, -45, 15], { roam: true });
  L.look(0, 30, -260);
});
def('oracle', { base: 'gloom', sun: 0x90a8ff, fog: 0x10102a, dens: 0.025, exp: 2.0, hemi: 1.0 }, 'dread', L => {
  L.rotunda(10, 8, { floor: 'flag', ftint: 0x9090a0, wall: 'concrete', wtint: 0x808090, domeH: 0.7 });
  L.cyl('glow', 0, 0, -3, 2.5, 0.02, { tint: 0x182860, n: 32 }); L.cyl('onyx', 0, 0, -3, 2.35, 0.03, { n: 32 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.4; L.put('candle', Math.cos(a) * 8, Math.sin(a) * 8); }
  for (let i = 0; i < 4; i++) L.put('cables', 0, -4, { ry: PI + (i - 1.5) * 0.7, s: 0.6, ghost: true });
  L.light(0, 3, -3, 0x5070ff, 40, 18); L.light(0, 4, 5, 0x9070d0, 30, 16); L.emit('mist', 0, 0.4, -2, 1, 0x6070a0);
  L.start(0, 7).stop(0, -3.5, -4, 1, 4, 1).look(0, 1.5, -5);
  L.hazard = 'hands';
});

// ------------------------------------------------------------------ Vorgossos
def('hightower', { base: 'gloom', sun: 0xc0c8ff, dens: 0.01, amb: 0.9, hemi: 0.8, hemiC: 0x9098c0 }, 'dread', L => {
  L.rotunda(24, 14, { floor: 'marble', ftint: 0x5c5c66, wall: 'onyx', ceil: 'onyx', domeH: 0.8 });
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; L.put('blackpillar', Math.cos(a) * 21, Math.sin(a) * 21, { s: 1.17 }); }
  for (let i = 0; i < 60; i++) { const a = L.r() * 6.28, e = 0.3 + L.r(); L.ball('glow', Math.cos(a) * Math.cos(e) * 23, 14 + Math.sin(e) * 18.5, Math.sin(a) * Math.cos(e) * 23, 0.12, { tint: 0x8090c0 }); }
  L.put('idol', 0, -15, { s: 1.4 }); L.put('idol', -7, -13, { s: 1.2, ry: 0.4 }); L.put('idol', 7, -13, { s: 1.2, ry: -0.4 });
  L.cyl('steel', 0, 0, 0, 4, 0.05, { tint: 0x806838, n: 40 }); L.cyl('onyx', 0, 0, 0, 3.7, 0.07, { n: 40 });
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * PI * 2; L.box('glow', Math.cos(a) * 23.8, 2, Math.sin(a) * 23.8, 0.25, 10, 0.1, { ry: -a - H, tint: 0x283868 }); }
  for (const r of [9, 15]) inlay(L, r, 0.25, 'steel', 0x806838);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.39; if (Math.abs(Math.sin(a)) > 0.9) continue; L.put('brazier', Math.cos(a) * 16.5, Math.sin(a) * 16.5, { fire: false }); L.emit('fire', Math.cos(a) * 16.5, 1.1, Math.sin(a) * 16.5, 0.9, 0x4060ff); }
  L.shaft(0, 30, 0, 0, 0, 0, 3.5, 0x8090ff, 0.06); L.light(0, 8, 0, 0x90a0ff, 120, 40); L.light(0, 6, -10, 0xc0c0ff, 50, 24);
  L.start(0, 17).stop(0, 0, -9, -6, 9, -6, 0, -10, 10, 6).look(0, 6, -15);
});
def('vorgossos', { base: 'dream', zen: 0x141a30, hor: 0x4a5070, ground: 0x101018, fog: 0x30344c, dens: 0.006, fall: 0.01, power: 2.0, sun: 0xb8c0f0, el: 0.7, az: 0.8, hemi: 1.0, hemiC: 0x9098c8, exp: 1.6, amb: 0.8, weather: 'motes', shadowR: 45, fogSky: 300, lamps: 1.6 }, 'dread', L => {
  L.area(-16, 16, -55, 25).start(0, 20);
  L.box('cobble', 0, -0.5, -20, 600, 0.5, 600, { tile: 3, tint: 0xc0c0d0 });
  L.stop(0, -46, -8, 8, 8, -4, -6, -24, 6, -34);
  L.put('fountain', 0, -12);
  L.row(['manor1', 'manor2'], 19, 40, -80, 1, { gap: 3 }); L.row(['manor2', 'manor1'], -19, 36, -80, -1, { gap: 3 });
  for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; L.put('lamp', s * 14, 18 - i * 11, { ry: -s * H, light: false }); L.light(s * 12, 5, 18 - i * 11, 0xffb070, 40, 22); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, d = 120 + L.r() * 200; far(L, 'darkspire', Math.cos(a) * d, 0, Math.sin(a) * d - 20, { s: 0.6 + L.r() * 0.8 }); }
  far(L, 'pyramid', 0, 70, -260, { s: 1.4, ry: 0.6 }); far(L, 'colonnade', 0, 0, -72, { s: 1.6 }); far(L, 'arcade', -40, 0, -95, { s: 1.5, ry: 0.5 }); far(L, 'arcade', 40, 0, -95, { s: 1.5, ry: -0.5 });
  far(L, 'obelisk', -22, 0, -80, { s: 2 }); far(L, 'obelisk', 22, 0, -80, { s: 2 });
  dome(L, 700, 0x3040a0);
  for (let i = 0; i < 6; i++) L.mover('gull', { orbit: [0, 30 + i * 4, -30, 25 + i * 6], speed: 0.12, s: 4 });
  L.extraCast('guard', -12, -50, 0.3); L.extraCast('guard', 12, -50, -0.3); L.extraCast('guard', -14, -30, H, { opt: true }); L.extraCast('guard', 14, -30, -H, { opt: true });
  L.look(0, 40, -110);
});
function grandHall(L, w, d, h, o = {}) {
  L.room(w, d, h, { wall: o.wall || 'marble', wtint: o.wtint ?? 0xa09890, floor: o.floor || 'marble', ftint: o.ftint ?? 0x908880, ceil: 'concrete', ctint: 0x504840, trim: 'steel', ttint: 0xd4a64a, wtile: 5, ftile: 5 });
  for (let z = -d / 2 + 5; z < d / 2 - 2; z += 8) {
    for (const s of [-1, 1]) { L.put(o.pillar || 'pillar', s * (w / 2 - 3), z, { s: h / (o.pillar ? 12 : 9) }); L.put('drape', s * (w / 2 - 0.1), z + 4, { ry: -s * H, s: Math.min(1.6, h / 7.5), ghost: true }); }
  }
  for (let z = -d / 2 + 9; z < d / 2 - 4; z += 12) { L.put('chandelier', 0, z, { y: h - 1, s: 1.6, ghost: true }); L.light(0, h - 5.5, z, 0xffc080, 70, 30); }
  L.box('velvet', 0, 0, 0, 4, 0.02, d - 2, { tint: 0x701820, tile: 2 });
}
def('supplicants', 'hall', 'elegy', L => {
  grandHall(L, 26, 44, 14);
  for (const s of [-1, 1]) { L.put('sofa', s * 7, -8, -s * H); L.put('sofa', s * 7, 6, -s * H); L.put('armchair', s * 6, -1, -s * H); L.put('books', s * 7.5, 12); L.put('angel', s * 6, -19); }
  L.put('teatable', 4.5, -1); L.put('impdoor', 0, -22, { s: 1.8, ghost: true });
  L.start(0, 18).stop(0, -12, -4.5, 6, 3, -1, -4.5, -8, 4.5, 7, 0, 2).look(0, 4, -22);
  crowd(L, ['noble', 'noble2'], 6, [-8, 8, -16, 14]);
});
def('bunker', { base: 'works', dens: 0.02, sun: 0xffc890 }, 'dread', L => {
  L.room(14, 60, 9, { wall: 'concrete', wtint: 0x808080, floor: 'floor', ftint: 0x909090, ceil: 'concrete', ctint: 0x505050, trim: false });
  panel(L, 'concwall', 4, { s: 1.5, gap: 3 }); L.area(-5.5, 5.5, -28, 28);
  L.put('blastdoor', 0, -30, { s: 1.8, ghost: true });
  for (let z = -24; z <= 24; z += 8) { L.light(0, 7, z, 0xffc890, 40, 20); L.box('concrete', 0, 8, z, 14, 1, 1, { tint: 0x707070 }); L.box('glow', 0, 7.92, z, 3, 0.08, 0.4, { tint: 0x907050 }); }
  for (const s of [-1, 1]) { L.box('steel', s * 1.2, 0, 0, 0.12, 0.08, 60, { tint: 0x808080 }); L.box('plain', s * 3.4, 0, 0, 0.15, 0.01, 60, { tint: 0xa08020 }); }
  L.put('cargostack', -4.3, 18, { s: 0.7 }); L.put('barrel', 4.6, -16); L.put('barrel', 4.2, -17); L.put('console', 4.6, -2, -H);
  L.put('pipes', -5.5, 0, { y: 7, ry: H, s: 2, ghost: true }); L.put('machine', 4.2, 10, { ry: -H, s: 0.8 }); L.put('machine', -4.2, -8, { ry: H, s: 0.8 });
  L.start(0, 25).stop(0, -24, -2, 8, 2, -6, 0, -15).look(0, 3, -30);
});
def('throne', { base: 'gloom', sun: 0xffc890, iblTint: [1, 0.9, 0.8], fog: 0x1a1410, dens: 0.012, hemiC: 0xa09080, hemi: 1.0, exp: 1.7, power: 1.4, shadowR: 30 }, 'dread', L => {
  L.room(36, 50, 24, { wall: 'concrete', wtint: 0x807870, floor: 'onyx', ceil: 'concrete', ctint: 0x403c38, trim: false, wtile: 8 });
  panel(L, 'concwall', 4, { s: 3 }); L.vista = true;
  L.box('velvet', 0, 0, 6, 3.6, 0.02, 34, { tint: 0x8a6020, tile: 2 });
  for (const s of [-1, 1]) { L.box('glow', s * 2, 0, 6, 0.06, 0.025, 34, { tint: 0x604018 }); L.put('drape', s * 9, -21.5, { s: 2.2, ghost: true, tint: 0xffd080 }); } L.area(-14, 14, -21, 21);
  L.put('throne', 0, -15, { solid: 3.6 });
  L.anchor('kharn', 0, -14.62, { y: 0.8, sit: true });
  L.shaft(0, 24, -12, 0, 0, -14, 3, 0xffc070, 0.1); L.light(0, 7, -10, 0xffc070, 90, 30); L.light(0, 4, -12, 0x4080ff, 25, 14); L.light(0, 8, 8, 0xa090c0, 80, 34); L.light(0, 6, -2, 0xffc890, 60, 24);
  for (const s of [-1, 1]) {
    for (let z = -12; z <= 16; z += 7) { L.put('blackpillar', s * 11, z, { s: 1.6 }); L.put('candle', s * 6, z); }
    L.put('vitrine', s * 8, 5); L.put('suitstand', s * 8, -2); L.put('painting', s * 13.6, 5.5, { y: 3, ry: -s * H, s: 2, ghost: true }); L.put('painting', s * 13.6, -8.5, { y: 3, ry: -s * H, s: 2, ghost: true }); L.put('brazier', s * 4.2, -9.5);
  }
  L.put('relief', -8, -20.5, { s: 1.1 }); L.put('bust', 8, -18); L.put('relic', -4.5, 12); L.put('relic', 4.5, 12);
  for (let i = 0; i < 14; i++) L.mover('eyedrone', { orbit: [0, 3 + (i % 5) * 1.3, -13, 4 + (i % 7)], speed: 0.2 + (i % 4) * 0.08, s: 1.3 });
  L.start(0, 18).stop(0, -9.5, -6, 5, 6, -2, -6, -16, 5, 10).look(0, 3, -15);
});
def('palace', { base: 'hall', shadowR: 22, exp: 1.6, hemi: 0.8, fill: 0.26 }, 'elegy', L => {
  L.room(20, 28, 8, { wall: 'concrete', wtint: 0x908880, floor: 'marble', ftint: 0x8a8480, ceil: 'concrete', ctint: 0x504c48, trim: 'steel', ttint: 0xd4a64a });
  panel(L, 'concwall', 4, { s: 1.33, gap: 2.5 }); L.area(-8.5, 8.5, -12.5, 12.5);
  L.put('blastdoor', 0, -14, { s: 1.3, ghost: true });
  L.put('rug', 0, 2, { s: 1.5, ghost: true }); L.put('table', 0, 0, { s: 1.3 }); L.put('sofa', -6.5, 6, H); L.put('armchair', 6.5, 6, -H); L.put('armchair', 6.5, 8.5, -H);
  for (const s of [-1, 1]) { L.put('suitstand', s * 7.5, -4, -s * H); L.put('vitrine', s * 7.5, -9); L.put('painting', s * 9.4, 1, { y: 2.5, ry: -s * H, s: 1.3, ghost: true }); L.put('shelf', s * 5, -13, 0); }
  L.put('chandelier', 0, 0, { y: 8, ghost: true }); L.light(0, 5.5, 0, 0xffc080, 50, 24); L.light(0, 5, -9, 0xffd0a0, 25, 16);
  L.start(0, 10.5).stop(0, -9, -5, -4, 5, -4, -5, -9, 5, 2, -3, 3).look(0, 2, -14);
  L.ring = { x: 0, z: 0, rx: 2.6, rz: 2.2 };
});
function orchard(L, night) {
  L.area(-14, 14, -40, 20).start(0, 16);
  const slope = z => smooth((z + 30) / 50) * 6;
  L.land({ amp: 10, rim: 50, rimAt: 60, bumps: 0.2, fn: (x, z, h) => { const w = Math.max(0, Math.abs(x) - 18); return h + slope(z) + (30 * (1 - Math.exp(-w / 80)) + 26 * smooth((-z - 45) / 40)) * (0.8 + 0.4 * fbm(x * 0.02, z * 0.02, 5, 3)); },
    tex: { a: 'grass', b: 'flag', rock: 'rock', tintA: 0x90b880, tintR: 0x8a9480, mask: (x, z) => (z < -44 ? 0 : 1 - smooth((Math.abs(x) - 2) / 1)) }, grass: { color: 0x2e5a20, tip: 0x80b050, tall: 0.35, mask: x => smooth((Math.abs(x) - 2.5) / 1) } });
  for (let i = 0; i < 6; i++) {
    const z = 10 - i * 8;
    if (i % 2) { L.put('torii', 0, z, { ghost: true, s: 1.1 }); L.solid(-2.6, z, 0.3); L.solid(2.6, z, 0.3); }
    for (const s of [-1, 1]) { L.put('stonelamp', s * 4.5, z - 4); if (night) L.light(s * 4.5, L.height(s * 4.5, z - 4) + 1.8, z - 4, 0xffa050, 14, 12); }
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) L.put('terrace', s * 17, 14 - i * 16, { ry: -s * H, ghost: true, dy: -0.5 });
  L.put('serpdoor', 0, -43);
  L.scatter(['olive', 'elm', 'oak'], 60, [-80, 80, -100, 60], { skip: (x, z) => Math.abs(x) < 22 && z > -50 && z < 26, ghost: true });
  L.scatter(['bush', 'fern', 'shrub'], 60, [-14, 14, -40, 20], { skip: x => Math.abs(x) < 5.5, ghost: true });
  for (const [x, z] of [[-10, 6], [10, -6], [-10, -18], [10, -28]]) L.put('olive', x, z);
  L.stop(0, -37, -7, 4, 7, -4, -7, -14, 7, -22, -6, -30).look(0, 4, -43);
}
def('garden', { base: 'day', az: 0.6, el: 0.7, dens: 0.003, weather: 'petals', bodies: [] }, 'wonder', L => orchard(L, false));
def('garden_night', { base: 'dusk', tint: [0.8, 0.85, 1.3], weather: 'fireflies', dens: 0.006 }, 'wonder', L => orchard(L, true));

// The Garden: hills, a river and the great tree.
function garden(L, o = {}) {
  L.area(-26, 26, -40, 26).start(0, 22);
  const river = x => -52 + Math.sin(x * 0.05) * 5;
  const path = (x, z) => 1 - smooth((Math.min(Math.abs(x + Math.sin(z * 0.1) * 2), o.pav ? Math.max(0, Math.hypot(x, z + 14) - 7) : 99) - 1.8) / 1.2);
  L.land(meadowLand({ land: { fn: (x, z, h) => h - 2.5 * (1 - smooth((Math.abs(z - river(x)) - 3) / 5)) },
    tex: { mask: (x, z) => (z > -45 ? path(x, z) * 0.9 : 0.3), tintA: o.burnt ? 0x908060 : 0xb0c890 }, grass: { mask: (x, z) => (Math.abs(z - river(x)) < 6 ? 0 : 1 - path(x, z)), color: o.burnt ? 0x4a3a18 : 0x3a5a1c, tip: o.burnt ? 0xa07030 : 0x98a850 } }));
  L.water = { y: -1.2, color: 0x0a2028, shallow: 0x1a4a50, wave: 0.03, flow: [1.5, 0], chop: 0.6, x: 0, z: -52, w: 1200, d: 30 };
  L.put('greattree', o.pav ? 4 : 0, o.pav ? -30 : -22, { s: 1.1 });
  if (o.pav) { L.put('pavilion', 0, -12, { ghost: true, dy: -0.03 }); for (let i = 0; i < 8; i++) { const a = (i * 45 + 22.5) * PI / 180; L.solid(Math.cos(a) * 7, -12 - Math.sin(a) * 7, 0.2); } }
  else { L.put('log', 14, 10, 0.6); L.put('stoneseat', -5, -17, 0.5); L.put('megalith', 9, -14); L.put('megalith', -12, -8, 1); }
  woods(L, o.burnt ? ['charred', 'deadtree', 'oak', 'pine'] : ['oak', 'elm', 'pine', 'oak'], 110, (x, z) => (Math.abs(x) < 30 && z > -46 && z < 32) || Math.abs(z - river(x)) < 8);
  L.scatter(['rock1', 'rock2', 'rock3'], 14, [-60, 60, -70, 40], { skip: (x, z) => Math.abs(x) < 27 && z > -42 && z < 28, ghost: true });
  L.scatter(['fern', 'bush', 'reeds'], 50, [-30, 30, -46, 28], { skip: (x, z) => path(x, z) > 0.1 || Math.hypot(x, z + 10) < 12, ghost: true });
  if (o.pav) L.stop(0, -14, -3.5, -11, 3.5, -11, 0, 2, -14, -4, 14, -6); else L.stop(0, -15, -6, -14, 5, -16, -10, 0, 12, -30);
  L.look(0, 10, -26); L.arena = { x: 0, z: 8, r: 12 };
  if (o.burnt) {
    for (const [x, z] of [[-24, -20], [22, -30], [-18, 14], [25, 10], [-30, -40], [10, -40]]) { L.fire(x, L.height(x, z), z, 2.5); L.emit('smoke', x, 4, z, 2); }
    for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1, x = s * (20 + (i % 3) * 2), z = -24 + i * 10; L.extraCast('legion', x, z + 1, PI, { duel: true, armed: true, opt: i > 2 }); L.extraCast('warrior', x, z - 1, 0, { duel: true, armed: true, opt: i > 2 }); }
    L.extra('barrage', {});
  }
}
def('meadow', { base: 'golden', az: -2.2, weather: 'motes', dens: 0.002 }, 'wonder', L => garden(L));
def('stream', { base: 'dream', zen: 0x1a2a50, hor: 0x8090b0, ground: 0x202838, fog: 0x60708c, dens: 0.01, power: 1.8, sun: 0xd0dcff, el: 0.5, exp: 1.1, weather: 'gossamer', hemiC: 0xa0b0d0 }, 'elegy', L => {
  L.area(-14, 14, -16, 14).start(0, 10);
  const sx = z => 6 + Math.sin(z * 0.15) * 2;
  L.land(meadowLand({ land: { fn: (x, z, h) => h - 1.2 * (1 - smooth((Math.abs(x - sx(z)) - 1.5) / 2.5)) }, tex: { b: 'gravel', mask: (x, z) => 1 - smooth((Math.abs(x - sx(z)) - 2) / 2) }, grass: { mask: (x, z) => smooth((Math.abs(x - sx(z)) - 3) / 1.5) } }));
  L.water = { y: -0.6, color: 0x102838, shallow: 0x30607a, wave: 0.02, flow: [0, 2], x: 6, z: 0, w: 16, d: 400 };
  L.put('greattree', -16, -26, { ghost: true }); L.put('stoneseat', -4, -10, 0.3);
  woods(L, ['oak', 'elm'], 60, (x, z) => (Math.abs(x) < 20 && Math.abs(z) < 22) || Math.abs(x - sx(z)) < 6, 100);
  L.scatter(['rock1', 'reeds'], 16, [0, 12, -30, 30], { ghost: true, s0: 0.4, s1: 0.8 });
  L.stop(-2, -7, -8, 0, 0, -12).look(-16, 10, -26);
});
def('menagerie', { base: 'works', sun: 0xffb070, dens: 0.015 }, 'dread', L => {
  L.room(22, 40, 10, { wall: 'concrete', wtint: 0x707070, floor: 'floor', ftint: 0x909090, ceil: 'concrete', ctint: 0x404040, trim: false });
  panel(L, 'concwall', 4, { s: 1.66 }); L.area(-9, 9, -18, 18);
  const tints = [0x403060, 0xffa040, 0x40c0a0, 0xc04040, 0x4080ff, 0xffa040];
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const t = tints[(i + (s > 0 ? 3 : 0)) % 6]; L.put('tank', s * 7.5, -14 + i * 5.5, { s: 1.3, tint: t }); if (i % 2 === (s > 0 ? 1 : 0)) L.light(s * 5, 3, -14 + i * 5.5, t, 30, 14); }
  L.put('idol', 0, -16); L.put('cage', 4, 14);
  L.start(0, 16).stop(-4.5, 8, 4.5, 2.5, -4.5, -3, 0, -12, 4.5, -8).look(0, 3, -18);
});
def('nursery', { base: 'works', sun: 0xffb080, fog: 0x24160e, dens: 0.012, shadowR: 30, hemiC: 0xc09070, hemi: 1.0, power: 1.5, exp: 1.6 }, 'dread', L => {
  L.rotunda(26, 26, { floor: 'deck', ftint: 0xa0a0a8, wall: 'concrete', wtint: 0x908880, dome: false });
  for (const y of [5, 11, 18]) L.cyl('glow', 0, y, 0, 25.8, 0.12, { open: true, n: 48, tint: 0x804020 });
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; L.box('hull', Math.cos(a) * 25.6, 0, Math.sin(a) * 25.6, 1.2, 26, 1.2, { ry: -a, tint: 0x909098 }); }
  L.cyl('concrete', 0, 26, 0, 26.5, 0.5, { tint: 0x404040 });
  L.put('podtree', 0, -19, { s: 0.95 });
  for (let i = 0; i < 40; i++) { const a = L.r() * 6.28, d = 6 + L.r() * 18, y = 12 + L.r() * 10; L.put('clonepod', Math.cos(a) * d, Math.sin(a) * d, { y, ghost: true, many: true, shadow: false }); L.cyl('steel', Math.cos(a) * d, y, Math.sin(a) * d, 0.04, 26 - y, { n: 4, tint: 0x222222 }); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.39; if (Math.sin(a) < -0.8) continue; L.put(i % 2 ? 'machine' : 'tank', Math.cos(a) * 22.5, Math.sin(a) * 22.5, { ry: -a - H }); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26; L.light(Math.cos(a) * 10, 8, Math.sin(a) * 10, 0xffa060, 70, 30); }
  L.emit('mist', 0, 0.5, 0, 2, 0xa08070);
  L.start(0, 19).stop(0, -10, -10, 4, 10, 2, -8, -8, 9, -9).look(0, 10, -19); L.vista = true;
  L.arena = { x: 0, z: 2, r: 13 };
});
def('sea', { base: 'dream', zen: 0x010103, hor: 0x182440, ground: 0x020306, fog: 0x0e1628, dens: 0.007, power: 1.2, sun: 0x90b0ff, el: 0.5, az: -1.9, weather: 'fireflies', exp: 1.7, shadowR: 40 }, 'dread', L => {
  // a strand of bone, then a long pier into the black
  L.kind = 'open'; L.area(-11.5, 11.5, -71, 14);
  L.height = (x, z) => (z > -6 ? 0 : Math.max(-12, (z + 6) * 0.5)) + (fbm(x * 0.1, z * 0.1, 2) - 0.5) * 0.2 + Math.max(0, z - 20) * (0.5 + fbm(x * 0.03, z * 0.03, 4) * 1.2);
  L.terrain = { a: 'sand', b: 'gravel', rock: 'rock', cx: 0, cz: 0, inner: 80, innerZ: 100, tintA: 0xb0b4c8, tintB: 0x808090, tintR: 0x404048 };
  L.walk = (x, z) => (z < -4 ? 0 : L.height(x, z));
  L.water = { y: -1.5, color: 0x010204, shallow: 0x08101c, wave: 0.12, chop: 0.35, sky: 0x20304c };
  for (let z = -10; z > -60; z -= 12) { L.put('stonepier', 0, z, { ghost: true, y: 0 }); L.light(0, 3, z, 0x5070ff, 16, 14); }
  L.solid(-8, -31, [5.5, 25]); L.solid(8, -31, [5.5, 25]);
  // a broad landing at the end of the pier
  L.box('granite', 0, -0.6, -64, 24, 0.6, 16, { tint: 0x909098, tile: 4 }); L.box('glow', 0, -0.2, -72.02, 24, 0.06, 0.05, { tint: 0x203880 });
  for (const s of [-1, 1]) for (const z of [-57, -71]) { L.put('candle', s * 11, z, { y: 0, s: 1.5, ghost: true }); L.box('granite', s * 10, -10, z, 1.2, 9.5, 1.2, { tint: 0x707078 }); }
  L.anchor('calvert', -7, -64, { yaw: 1.2, near: 40, alt: { x: 6, z: 2, yaw: -1.9 } }); L.light(0, 5, -64, 0x6080ff, 30, 20);
  L.put('brokenarch', 0, -6, { s: 0.75, ghost: true, y: 0 }); L.solid(-6.75, -6, 1.8); L.solid(6.75, -6, 1.8);
  L.scatter('bones', 10, [-30, 30, -4, 16], { skip: (x, z) => Math.abs(x) < 5 || Math.abs(Math.abs(x) - 7) < 3 && z < -2, ghost: true });
  L.scatter('crag', 8, [-200, 200, 60, 120], { ghost: true, s0: 1.5, s1: 3 });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) far(L, 'spire', s * (60 + i * 30), -5, -60 - i * 60, { s: 3 + i, tint: 0x505060 });
  L.anchor('brethren', 0, -100, { y: -5 });
  L.light(0, 14, -80, 0x8098ff, 400, 80); L.light(0, 8, 4, 0x7088e0, 50, 30); L.light(0, 10, -4, 0x8098ff, 60, 30);
  L.emit('mist', 0, -1, -40, 3, 0x506080); L.emit('mist', 0, -1, -75, 3, 0x506080);
  L.start(0, 11).stop(0, 0, -3, 4, 1, -66, 0, -30).look(0, 6, -98); L.vista = true;
  L.ordered = true;
});
def('prison', { base: 'gloom', sun: 0xb0c0d0, dens: 0.02, iblTint: [0.85, 0.9, 1.0], hemi: 1.2, hemiC: 0x909aa8, exp: 1.9, power: 1.2 }, 'elegy', L => {
  L.room(10, 12, 4.5, { wall: 'castle', wtint: 0xc0c0c8, floor: 'flag', ftint: 0xa0a0a8, ceil: 'concrete', ctint: 0x404044, trim: false });
  L.put('cot', -4.2, -3); L.put('cot', 4.2, -3); L.put('sink', 4.5, 2, -H); L.put('cargo', -4, 2.5, { s: 0.7, ry: H });
  L.put('blastdoor', 0, -6, { s: 0.9, ghost: true, tint: 0x808080 });
  L.box('glow', 0, 4.42, 0, 1.2, 0.06, 0.3, { tint: 0x708090 }); L.light(0, 3.8, 0, 0xa0b8d0, 36, 16);
  L.shaft(4.9, 4, -1, 0, 0, 0, 0.8, 0x90a0c0, 0.07);
  L.start(0, 4).stop(0, -2.5, -2.6, 2.5, 2.8, 2, -2.5, -1).look(0, 1.5, -6);
});

// ------------------------------------------------------------------ the Demiurge
function demHall(L, w, d, o = {}) {
  const h = o.h || 28;
  L.room(w, d, h, { wall: 'granite', wtint: 0x70707a, floor: 'onyx', ceil: 'granite', ctint: 0x303036, trim: false, wtile: 8, ftile: 6, window: o.window, mullions: 0 });
  panel(L, 'demwall', 6, { s: h / 14 > 1.5 ? 1.5 : h / 14, front: !o.window, gap: o.gap });
  L.area(-w / 2 + 3, w / 2 - 3, -d / 2 + 3, d / 2 - 3);
  for (let z = -d / 2 + 8; z < d / 2 - 4; z += 10) {
    for (const s of [-1, 1]) {
      if (!o.open) L.put('dempillar', s * (w / 2 - 6), z, { s: h / 22.5 });
      if (o.fire !== false) { L.put('brazier', s * (w / 2 - 9), z + 5, { fire: false }); L.emit('fire', s * (w / 2 - 9), 1.1, z + 5, 0.9, 0x3060ff); }
    }
    L.light(0, 6, z + 5, o.light || 0x7088ff, o.i || 50, 30, true);
  }
}
def('demiurge', { base: 'gloom', dens: 0.012, fog: 0x0c1020, hemi: 1.0, exp: 1.8 }, 'dread', L => {
  demHall(L, 30, 70, { window: [20, 2, 24] });
  L.backdrop = { ...SPACE, bodies: [[-1.57, 0.1, 0.2, 0x8890a8, 0]], neb1: [0.05, 0.06, 0.2] };
  far(L, 'demiurge', 300, 150, -1500, { ry: 1.2, s: 1.5 });
  L.put('angel', -6, -28); L.put('angel', 6, -28);
  L.start(0, 28).stop(0, -24, -4, 10, 4, -4, -3, -14).look(0, 10, -40); L.vista = true;
});
def('demiurge_dark', { base: 'gloom', dens: 0.02, fog: 0x140a0a, exp: 1.8, power: 0.9, hemi: 1.0, hemiC: 0x908090 }, 'tension', L => {
  demHall(L, 26, 80, { fire: false, light: 0xff6040, i: 45 });
  for (const [x, z] of [[-5.5, 14], [5.5, -6], [-5.5, -26]]) { L.fire(x, 0, z, 1.2); L.emit('smoke', x, 2, z, 0.8); }
  L.put('demarch', 0, -38, { ghost: true });
  for (let i = 0; i < 5; i++) L.put('stump', (i % 2 ? 1 : -1) * 4, 20 - i * 11, { tint: 0x606060 });
  L.start(0, 34).stop(0, -33, -3, 10, 3, -10).look(0, 6, -38); L.hazard = 'fire';
});
def('flames', { base: 'gloom', dens: 0.014, sun: 0x8098ff, hemi: 0.9 }, 'dread', L => {
  demHall(L, 30, 50, { fire: false });
  for (let z = -14; z <= 18; z += 4) for (const s of [-1, 1]) { L.put('candle', s * 4, z); L.put('candle', s * 6.5, z + 2, { s: 1.3 }); }
  L.put('throne', 0, -17, { solid: 3.6 }); L.anchor('kharn', 0, -16.62, { y: 0.8, sit: true });
  L.light(0, 6, -12, 0x6080ff, 80, 26); L.shaft(0, 26, -15, 0, 0, -16, 3, 0x5070ff, 0.08);
  L.start(0, 19).stop(0, -11, -2, 4, 2, -2).look(0, 3, -17);
});
def('warroom', { base: 'gloom', dens: 0.01, hemi: 1.3, hemiC: 0x8090c0, exp: 2.0, power: 1.3 }, 'tension', L => {
  L.rotunda(15, 12, { floor: 'onyx', wall: 'granite', wtint: 0x606068, ceil: 'onyx', domeH: 0.6 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; L.put('dempillar', Math.cos(a) * 13.5, Math.sin(a) * 13.5, { s: 0.55 }); }
  L.put('holo', 0, 0, { s: 1.8 }); L.extra('holo', { x: 0, y: 1.8, z: 0 });
  L.mover('worldship', { at: [0, 5.2, 0], s: 0.006, spin: 0.2 });
  L.light(0, 5, 0, 0x6080ff, 60, 24); L.light(0, 6, 9, 0xa0a0c0, 50, 20); L.light(0, 6, -9, 0xa0a0c0, 50, 20);
  L.start(0, 10).stop(0, 4.5, -4.5, 0, 4.5, 0, 0, -4.5).look(0, 4, 0);
  L.ring = { x: 0, z: 0, rx: 4.5, rz: 4.5 };
});
function bay(L, mode) {
  L.room(60, 80, 36, { wall: 'granite', wtint: 0x505058, floor: 'deck', ftint: 0x707078, ceil: 'granite', ctint: 0x303036, trim: false, wtile: 10, ftile: 6, window: [44, 0, 28], mullions: 0 });
  L.backdrop = { ...SPACE, bodies: [[-1.57, 0.15, 0.12, 0x8090c0, 0]] };
  L.field(0, 14, -40.3, 44, 28, 0, 0x3050c0); L.extras.at(-1).a = 0.2;
  panel(L, 'demwall', 6, { s: 2, front: false }); L.area(-24, 24, -36, 34);
  far(L, 'worldship', 0, 150, -1400, { s: 1.2 });
  for (let z = -28; z <= 28; z += 14) { L.light(0, 14, z, mode === 'dark' ? 0xff7050 : 0x8098ff, 200, 50, mode === 'dark'); for (const s of [-1, 1]) L.box('glow', s * 8, 0, z, 0.2, 0.02, 8, { tint: mode === 'dark' ? 0x801808 : 0x203870 }); }
  if (mode === 'lit') {
    L.put('cielcinship', 0, -26, { y: 7, s: 0.6, solid: 6 });
    L.box('velvet', 0, 0, 8, 5, 0.02, 50, { tint: 0x701820, tile: 2 });
    ranks(L, 'legion', -12, 0, 3, 6, 2, 3, H, { armed: true }); ranks(L, 'legion', 8, 0, 3, 6, 2, 3, -H, { armed: true });
    ranks(L, 'warrior', -7, -16, 8, 1, 2, 0, 0, { armed: true });
    L.start(0, 28).stop(0, -8, -3, 6, 3, 4).look(0, 8, -40); L.vista = true;
  } else {
    L.put('schiavona', -14, -6, { y: 5, s: 0.22, ry: 0.2, solid: [5, 30] });
    L.put('cargostack', 14, 10); L.put('cargostack', 16, -14); L.put('barrier', 8, -4, 0.4); L.put('barrier', 12, 20, -0.3); L.put('console', 4, 24, PI);
    if (mode === 'dark') { L.fire(18, 0, -28, 4); L.emit('smoke', 18, 6, -28, 3); L.fire(-20, 0, 30, 3); }
    else for (let i = 0; i < 8; i++) L.emit('mist', L.r.range(-5, 20), 1, L.r.range(-30, 30), 2.5, 0xd0d8e8);
    L.start(6, 28).stop(6, -16, 12, 4, 2, 14, 14, -22).look(0, 10, -40);
    L.arena = { x: 6, z: 6, r: 11 };
  }
}
def('bay', { base: 'gloom', dens: 0.006, fog: 0x0c1020, shadowR: 40, power: 1.6, sun: 0xc0c8ff, hemi: 1.1, hemiC: 0x8090c0, exp: 1.8 }, 'empire', L => bay(L, 'lit'));
def('bay_dark', { base: 'alarm', dens: 0.01, shadowR: 40 }, 'tension', L => bay(L, 'dark'));
def('frost', { base: 'lab', fog: 0x707888, dens: 0.03, fogMax: 0.97, sun: 0xe0e8ff, power: 1.4, exp: 1.0, shadowR: 30, weather: 'snow', hemi: 0.7 }, 'battle', L => { bay(L, 'frost'); L.backdrop = { ...L.backdrop, fogSky: 400 }; });
def('arsenal', { base: 'gloom', dens: 0.005, fog: 0x2a1a1c, amb: 1.1, sun: 0xffa080, shadowR: 30, hemi: 1.2, hemiC: 0x9088a0, exp: 1.9, power: 1.3 }, 'battle', L => {
  L.kind = 'room'; L.walk = () => 0; L.area(-14, 14, -24, 24); L.ceil = 60;
  L.box('deck', 0, -1, 0, 30, 1, 50, { tile: 4, tint: 0x808088 });
  for (let z = -22; z <= 22; z += 4) for (const s of [-1, 1]) L.put('railing', s * 14.8, z, { ry: H, ghost: true });
  for (let z = -30; z > -120; z -= 12) L.put('catwalk', 0, z, { ghost: true });
  for (let z = 30; z < 100; z += 12) L.put('catwalk', 0, z, { ghost: true });
  for (const [x, z] of [[-12, -20], [12, -20], [-12, 20], [12, 20]]) { L.cyl('iron', x, -200, z, 1.5, 200, { n: 8 }); L.box('glow', x, 0, z, 1, 0.1, 1, { tint: 0xc03010 }); L.light(x * 0.7, 6, z * 0.7, 0xff6040, 60, 30); }
  L.light(0, 10, 0, 0x8090ff, 120, 44); L.light(0, -30, -40, 0xff5020, 400, 120);
  for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1; far(L, 'engine', s * (45 + (i % 4) * 45), 60 + (i % 3) * 15, 120 - Math.floor(i / 2) * 40 - (i % 4) * 10, { s: i === 9 ? 2.2 : 1 + (i % 3) * 0.2, ry: i }); }
  L.box('granite', 0, 90, -100, 800, 5, 800, { tint: 0x303036, tile: 30 });
  L.box('glow', 0, -160, -100, 900, 1, 900, { tint: 0x501408 });
  L.start(0, 20).stop(0, -18, -6, 0, 6, -6).look(60, 20, -60);
  L.arena = { x: 0, z: 0, r: 12 }; L.camFree = true;
});
const STARS = [[-1.3, 0.45, 0.08, 0x8090c0, 0]];
def('pavilion', { base: 'golden', az: -2.3, bodies: STARS, weather: 'motes' }, 'empire', L => {
  garden(L, { pav: true });
  ranks(L, 'legion', -16, 4, 3, 4, 2, 2.5, 2.6, { armed: true }); ranks(L, 'warrior', 12, -26, 3, 4, 2.2, 2.5, -0.6, { armed: true });
});
def('pavilion_red', { base: 'red', bodies: [[-1.5, 0.3, 0.12, 0xff3010, 2]], dens: 0.005 }, 'battle', L => { garden(L, { pav: true, burnt: true }); L.hazard = 'fire'; });
function shore(L, burnt) {
  L.area(-22, 22, -16, 22).start(0, 18);
  const edge = x => -18 + Math.sin(x * 0.08) * 3;
  // low, broken hills on the far bank, so that the sky stays open above the water
  const bank = (x, z, d) => { const u = d - 230 + Math.sin(x * 0.011) * 50; return u <= 0 ? 0 : 10 * smooth(u / 30) + 110 * smooth(u / 600) * (0.25 + 1.3 * fbm(x * 0.006, z * 0.006, 9, 4)) * (0.55 + 0.45 * smooth(Math.abs(x) / 260)); };
  L.land(meadowLand({ land: { rim: 50, rimAt: 250, fn: (x, z, h) => { const d = edge(x) - z; return d > 0 ? Math.max(-8, -d * 0.25) + bank(x, z, d) : h; } },
    tex: { b: 'gravel', mask: (x, z) => 1 - smooth((z - edge(x) - 3) / 4), tintA: burnt ? 0x908060 : 0xa0b8a0 }, grass: { mask: (x, z) => smooth((z - edge(x) - 4) / 3), color: burnt ? 0x4a3a18 : 0x2e4a24 } }));
  L.water = { y: -0.8, color: 0x03080c, shallow: 0x0c1c24, wave: 0.05, chop: 0.5 };
  L.put('greattree', -34, 6, { ghost: true }); L.put('megalith', 14, -10); L.put('megalith', -15, -8, 2); L.put('rock3', 18, 8);
  woods(L, burnt ? ['charred', 'pine', 'deadtree'] : ['pine', 'oak', 'elm'], 90, (x, z) => z < edge(x) + 4 || (Math.abs(x) < 26 && z < 26));
  L.scatter('reeds', 30, [-40, 40, -20, -12], { ghost: true, skip: (x, z) => Math.abs(x) < 12 || z < edge(x) - 1 });
  if (burnt) for (const [x, z] of [[-26, 10], [27, 0], [24, 22], [-24, 24]]) { L.fire(x, L.height(x, z), z, 2.5); L.emit('smoke', x, 4, z, 2); }
  // a dark treeline across the water
  L.scatter(['pine', 'pine', burnt ? 'deadtree' : 'oak'], 90, [-340, 340, -380, -200], { skip: (x, z) => L.height(x, z) < 1, ghost: true, s0: 1.8, s1: 3, dy: -1.5, shadow: false });
  if (burnt) L.extra('barrage', {});
  L.stop(0, -12, -9, -10, 9, -11, -6, 4, 8, 6).look(0, 6, -100);
  L.arena = { x: 0, z: 2, r: 12 };
}
def('lakeshore', { base: 'night', az: -2.5, el: 0.2, minEl: 0.35, bodySun: [0.5, 0.4, 0.8], weather: 'fireflies', bodies: [[-1.75, 0.24, 0.08, 0xd0d8f0, 0]] }, 'elegy', L => { shore(L, false); for (const [x, z] of [[-6, -13], [6, -13], [-12, 2], [12, 0]]) { L.put('stonelamp', x, z); L.light(x, L.height(x, z) + 1.8, z, 0xffa050, 16, 14); } });
def('lakeshore_red', { base: 'red', bodies: [[-1.6, 0.25, 0.12, 0xff3010, 2]], dens: 0.004 }, 'battle', L => shore(L, true));

// ------------------------------------------------------------------ smaller rooms
def('shuttle', { base: 'works', sun: 0xc0d0ff, dens: 0.012, exp: 1.5 }, 'elegy', L => {
  shipRoom(L, 8, 16, 4, { window: [6, 1, 3.4], mullions: 2 });
  L.backdrop = RUSTAM; far(L, 'mistral', 60, 20, -500, { ry: -1.1 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) L.put('seat', s * 2.7, -3 + i * 2, -s * H);
    L.put('console', s * 1.4, -6.6); L.box('glow', s * 1.6, 0, 1, 0.06, 0.02, 11, { tint: 0x604020 });
    L.box('hull', s * 3, 3.3, 0, 1.4, 0.7, 16, { tint: 0x60666e });
  }
  strips(L, 0x607088, 0xc0d0ff, 5, 14);
  L.start(0, 5.5).stop(0, -3.5, -1, 1, 1, -1).look(0, 2, -20);
});
def('stateroom', { base: 'hall', shadowR: 18, exp: 1.5 }, 'empire', L => {
  impRoom(L, 16, 18, 6, { window: [10, 1, 5], mullions: 3 });
  L.backdrop = { ...SPACE, bodies: [[-1.4, 0.1, 0.1, 0x8090c0, 0]] }; far(L, 'demiurge', -200, 40, -1400, { ry: 1.2 });
  L.put('rug', 0, 1, { s: 1.4, ghost: true, tint: 0x908080 }); L.put('desk', 0, -5.5, { s: 1.3 }); L.put('armchair', 0, -7.2);
  L.put('sofa', -5.8, 2, H); L.put('sofa', 5.8, 2, -H); L.put('teatable', -4, 2); L.put('armchair', 4, 5, -2.2);
  for (const s of [-1, 1]) { L.put('shelf', s * 6.9, -5, -s * H); L.put('banner', s * 6.9, 2, { y: 1.4, ry: -s * H, s: 0.9, ghost: true }); L.put('bust', s * 5.5, -7.6); L.put('candle', s * 3, -7.5); }
  L.put('chandelier', 0, 1, { y: 6, s: 0.8, ghost: true });
  L.light(0, 4, 1, 0xffc080, 40, 20); L.light(0, 3.5, -5, 0xffd0a0, 22, 12);
  L.start(0, 6.5).stop(0, -3, -2.5, 2, 2.5, 1, 0, 1).look(0, 2, -9);
});
def('cabinroom', { base: 'warm', sun: 0xffc8a0, dens: 0.012, exp: 1.5 }, 'elegy', L => {
  shipRoom(L, 10, 12, 4, { window: [4, 1.2, 3], mullions: 1, floor: 'wood', ftint: 0xa08870 });
  L.backdrop = SPACE;
  L.put('bunk', -3.6, -3); L.put('desk', 3.4, -3, -H); L.put('chair', 2.5, -3, { ry: H, ghost: true }); L.put('locker', -3.9, 2.5, H); L.put('shelf', 3.9, 2.5, -H);
  L.put('rug', 0, 0, { s: 0.8, ghost: true }); L.put('books', 1.5, -5, { s: 0.7 }); L.put('rack', -1.8, -5.3, { s: 0.8 });
  L.put('lantern', 0, 0, { y: 3.2, ghost: true }); L.light(0, 3, 0, 0xffb070, 24, 14); L.light(3, 2, -3, 0xffd0a0, 8, 6);
  L.start(0, 4).stop(0, -2.5, -2, 0, 2, 0.5, -1.5, -3.5).look(0, 1.8, -6);
});
def('infirmary', { base: 'gloom', sun: 0xa0c0ff, dens: 0.012, hemi: 1.2, hemiC: 0x8090c0, exp: 1.9, power: 1.2 }, 'dread', L => {
  L.room(20, 24, 10, { wall: 'granite', wtint: 0x606068, floor: 'onyx', ceil: 'granite', ctint: 0x303036, trim: 'steel', ttint: 0xb08a48 });
  panel(L, 'demwall', 6, { s: 0.7, gap: 2 }); L.area(-8, 8, -10, 10);
  L.put('medbed', 0, -2, { s: 1.2 }); L.cyl('steel', 0, 0, -2, 2.6, 0.04, { tint: 0x806838, n: 40 }); L.cyl('onyx', 0, 0, -2, 2.45, 0.05, { n: 40 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { L.put('tank', s * 7, -7 + i * 6, { tint: 0x5080ff }); L.put('clonepod', s * 4, -6 + i * 5, { y: 6.5, ghost: true }); }
  L.put('console', -3.5, -8.5, 0.3); L.put('console', 3.5, -8.5, -0.3); L.put('angel', 0, -10.5, { s: 0.8, ghost: true });
  for (let i = 0; i < 8; i++) L.mover('eyedrone', { orbit: [0, 3 + (i % 3) * 0.6, -2, 2.5 + (i % 4) * 0.6], speed: 0.3 + i * 0.03 });
  L.shaft(0, 10, -2, 0, 0, -2, 2, 0x80a0ff, 0.08); L.light(0, 5, -2, 0x90b0ff, 60, 22); L.light(-5, 3, 4, 0x4060ff, 20, 14); L.light(5, 3, 4, 0x4060ff, 20, 14);
  L.start(0, 8).stop(0, 1.5, -3.5, -2, 3.5, -2, 0, -6, -3.5, 5).look(0, 2, -10);
});
def('booth', { base: 'gloom', dens: 0.01, hemi: 1.1, exp: 1.8 }, 'tension', L => {
  impRoom(L, 14, 14, 6, { window: [12, 1, 5.2], mullions: 3 });
  L.backdrop = { sky: 'grad', zen: 0x100808, hor: 0x502018, ground: 0x080404, glow: 0.5 };
  L.box('deck', 0, -12, -60, 120, 1, 100, { tint: 0x707078, tile: 6 });
  far(L, 'cielcinship', 10, -6, -70, { s: 0.6, ry: 0.6 }); far(L, 'dempillar', -30, -11, -50, { s: 1.6 }); far(L, 'dempillar', 30, -11, -50, { s: 1.6 });
  L.fire(-8, -11, -40, 4); L.emit('smoke', 14, -8, -45, 3);
  L.put('holo', 0, -1); L.extra('holo', { x: 0, y: 1, z: -1 });
  for (const s of [-1, 1]) { L.put('console', s * 3.5, -5.6); L.put('monitors', s * 6.4, 2, { ry: -s * H, s: 0.8, ghost: true }); }
  L.light(0, 3, -1, 0x9070ff, 24, 12); L.light(0, 4.5, 4, 0xa0a8c0, 20, 14);
  L.start(0, 5).stop(0, 2, -3, -1, 3, -1, -2.5, -3.8).look(0, 0, -40);
  L.ring = { x: 0, z: -1, rx: 3, rz: 3 };
});
def('impbridge', { base: 'alarm', dens: 0.01, exp: 1.6, hemi: 1.0 }, 'tension', L => {
  impRoom(L, 22, 24, 7, { window: [16, 1, 6], mullions: 4 });
  L.backdrop = { sky: 'grad', zen: 0x0c0606, hor: 0x401810, ground: 0x060303, glow: 0.5 };
  far(L, 'cielcinship', -20, 10, -160, { ry: 0.8 });
  for (let i = -2; i <= 2; i++) { L.put('console', i * 3.4, -9 + Math.abs(i) * 0.7, -i * 0.15); L.put('seat', i * 3.4, -7.8 + Math.abs(i) * 0.7, PI - i * 0.15); }
  L.put('holo', 0, -1, { s: 1.3 }); L.extra('holo', { x: 0, y: 1.3, z: -1, globe: true });
  L.box('velvet', 0, 0, 6, 3, 0.02, 10, { tint: 0x701820, tile: 2 });
  for (const s of [-1, 1]) { L.put('blackpillar', s * 8, 6, { s: 0.58 }); L.put('console', s * 9.4, -2, -s * H); L.put('banner', s * 9.9, 2, { y: 1.5, ry: -s * H, ghost: true }); }
  for (let z = -6; z <= 8; z += 7) { L.box('glow', 0, 6.9, z, 5, 0.08, 0.4, { tint: 0xc02010 }); L.light(0, 5.5, z, 0xff7050, 40, 20, true); }
  L.light(0, 3, -1, 0x4090ff, 16, 10);
  L.start(0, 9).stop(0, -5, -4.5, 0, 4.5, 0, -4, 5, 4, 5).look(0, 3, -20);
  L.extraCast('officer', -6.8, -5.8, PI, { idle: 'idle', opt: true }); L.extraCast('legion', 6.8, -5.8, PI, { idle: 'idle', opt: true });
});
// Devil's Rest as memory keeps it.
def('delos', { base: 'dusk', tint: [0.8, 0.85, 1.2], weather: 'motes', dens: 0.004, exp: 1.25, hemi: 0.7, hemiC: 0x8088c0, fill: 0.24, rim: 0.5, az: -1.9 }, 'elegy', L => {
  L.kind = 'open'; L.area(-13, 13, -16, 14); L.walk = () => 0;
  L.box('flag', 0, -0.6, -1, 30, 0.6, 34, { tint: 0x70707a, tile: 4 });
  L.box('castle', 0, -30, -1, 32, 29.4, 36, { tint: 0x606068, tile: 6 });
  L.water = { y: -24, color: 0x060c18, shallow: 0x18283c, wave: 0.3, chop: 0.8 };
  for (const s of [-1, 1]) {
    L.put('colonnade', s * 14, -1, { ry: H, ghost: true, s: 1.2, tint: 0x606068 });
    for (let z = -12; z <= 12; z += 8) { L.put('blackpillar', s * 10.5, z, { s: 0.7 }); L.put('banner', s * 10.5, z + 4, { y: 3, ry: -s * H, ghost: true }); }
    L.put('bust', s * 6, -14); L.put('brazier', s * 8, -15); L.put('stoneseat', s * 8, 4, -s * H);
  }
  for (let x = -12; x <= 12; x += 4) L.put('railing', x, -17.5, { ghost: true });
  L.box('velvet', 0, 0, -1, 3.4, 0.02, 30, { tint: 0x501018, tile: 2 });
  far(L, 'manor1', 0, 0, 24, { ry: PI, s: 1.6 }); far(L, 'darkspire', -40, -24, 30, { s: 0.5 }); far(L, 'darkspire', 45, -24, 20, { s: 0.4 });
  for (let i = 0; i < 6; i++) far(L, 'crag', -300 + i * 120, -30, -400 - (i % 2) * 150, { s: 3 });
  for (let i = 0; i < 5; i++) L.mover('gull', { orbit: [0, 12 + i * 2, -40, 20 + i * 5], speed: 0.2, s: 1.5 });
  L.light(0, 6, 0, 0xffc8a0, 40, 26);
  L.start(0, 11).stop(0, -11, -5, 0, 5, -3, -4, 7).look(0, 0, -100);
});

// The title backdrop: Kharn's ship before a dying sun.
def('title', { base: 'space', az: -1.72, el: 0.14, sun: 0xff7040, power: 3, flare: 0.3, bodies: [[-1.72, 0.14, 0.16, 0xff5020, 3]], neb1: [0.25, 0.05, 0.05], neb2: [0.1, 0.08, 0.3], shadowR: 20 }, 'theme', L => {
  vista(L, 8);
  far(L, 'demiurge', 250, -120, -1300, { ry: 1.25, s: 1.3, rz: 0.05 });
  far(L, 'schiavona', -500, 80, -900, { ry: -1.2 });
});

// The Pit of Memory: a ring of black stone adrift beneath a dying sun.
def('pit', { base: 'dream', zen: 0x06040a, hor: 0x3a1a24, fog: 0x24121c, dens: 0.008, az: -1.2, el: 0.5, power: 2.0, sun: 0xffb090, bodies: [[-1.57, 0.3, 0.17, 0xff5020, 3]],
  iblTint: [1.1, 0.8, 0.9], hemiC: 0xa088a8, hemi: 1.0, exp: 1.5, weather: 'embers', shadowR: 26 }, 'battle', L => {
  L.disc(20, 'onyx'); L.kind = 'open';
  L.water = { y: -0.4, color: 0x040204, shallow: 0x1a0a10, wave: 0.06, chop: 0.2 };
  for (const [r, w] of [[6, 0.08], [13, 0.12], [19.5, 0.1]]) inlay(L, r, w, 'glow', 0x48140c);
  inlay(L, 12.6, 0.2, 'steel', 0xb08a48);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * PI * 2 + 0.26, x = Math.cos(a) * 24, z = Math.sin(a) * 24;
    if (i % 3 === 0) { far(L, 'angel', x, -0.6, z, { ry: Math.atan2(-x, -z), s: 1.6 }); }
    else far(L, i % 2 ? 'blackpillar' : 'stump', x, -0.6, z, { s: i % 2 ? 1.1 : 1.8, ry: a });
    if (i % 2) { const bx = Math.cos(a) * 18.6, bz = Math.sin(a) * 18.6; L.put('brazier', bx, bz, { s: 1.3 }); }
  }
  far(L, 'brokenarch', -62, -3, -60, { s: 1.5, ry: 0.8 });
  for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.4; far(L, i % 2 ? 'monolith' : 'ruinwall', Math.cos(a) * 60, -1, Math.sin(a) * 60, { ry: -a, s: 1.6 }); }
  for (let i = 0; i < 14; i++) { const a = i * 2.4, d = 34 + (i * 7) % 30; far(L, 'rock2', Math.cos(a) * d, 10 + (i * 5) % 22, Math.sin(a) * d, { s: 1 + (i % 3) * 0.8, ry: a, rx: i, tint: 0x907080 }); }
  for (let i = 0; i < 10; i++) L.mover('shard', { orbit: [0, 8 + (i % 5) * 2, 0, 22 + (i * 3) % 12], speed: (i % 2 ? 1 : -1) * 0.04, s: 2 + (i % 3) });
  L.light(0, 12, 0, 0xffd0b0, 70, 44); L.light(-10, 6, 8, 0x7080ff, 40, 26); L.light(10, 6, -8, 0x7080ff, 40, 26);
  L.start(0, 8).look(0, 12, -80);
  L.arena = { x: 0, z: 0, r: 13 };
});

const DRESSED = {};
export const PLACES = Object.keys(P);
export function buildLayout(env, o = {}) {
  const d = P[env]; if (!d) throw new Error('Unknown place ' + env);
  const L = new Layout(env, o);
  d.fn(L, o);
  L.env = resolveLook(d.look, env); L.music = d.music;
  if (!L.arena) {
    const b = L.bounds, r = L.circle ? L.circle * 0.7 : Math.min(b.x1 - b.x0, b.z1 - b.z0) / 2 - 1;
    L.arena = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, r: Math.max(3, Math.min(12, r)) };
  }
  // clutter is the same on every visit, and the heavier pieces stand in the way
  if (!DRESSED[env]) DRESSED[env] = dress(L);
  L.dressing = DRESSED[env];
  for (const s of L.dressing.solids) L.solids.push(s);
  return L;
}
