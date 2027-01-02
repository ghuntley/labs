// Open-air sets.
import { THREE, plain, smooth, clamp, instanced, grove, density } from './setkit.js';
import { cliffs, falls, gorgeBack } from './gorge.js';
import { shaftMat } from './dress.js';

const PI = Math.PI;
const flatGround = (S, mat, size = 400, o = {}) => { S.b.box(mat, size, 0.2, size, 0, -0.2, 0, o); };
const kerbs = (S, half, len, mat = 'concrete') => { for (const s of [-1, 1]) S.b.box(mat, 4, 0.15, len, s * (half + 2), 0, 0); };
const lampsAlong = (S, half, z0, z1, step, lit) => { let i = 0; for (let z = z0; z <= z1; z += step, i++) { const x = (i % 2 ? 1 : -1) * half; S.put('lamppost', x, z); if (lit) S.lamp(x, 4, z, 0xffb870, 30, 16); } };
const cover = (S, kinds, n = 10) => { // scattered cover for combat arenas
  const B = S.bounds;
  for (let i = 0, t = 0; i < n && t < 200; t++) {
    const x = S.r.range(B.x0 + 3, B.x1 - 3), z = S.r.range(B.z0 + 3, B.z1 - 6);
    if (!S.free(x, z, 2.5)) continue;
    S.put(S.r.pick(kinds), x, z, S.r() * PI); i++;
  }
};

// battens around a packing case
export function frame(S, x, y, z, w, h, ry) {
  if (!S.ornate) return;
  S.b.at(x, y, z, ry, b => {
    const m = ['pine', { desat: 0.5, alb: 0.1 }], e = w / 2 - 0.04;
    for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(m, 0.16, h + 0.02, 0.16, i * e, 0, j * e);
    for (const t of [0.02, h - 0.16]) for (const s of [-1, 1]) { b.box(m, w + 0.06, 0.14, 0.08, 0, t, s * (w / 2)); b.box(m, 0.08, 0.14, w + 0.06, s * (w / 2), t, 0); }
  });
}

function cityStreet(S, style) {
  const half = S.arena ? 11 : 7, len = S.arena ? 34 : 24, r = S.r, lit = S.v.night ? 0.45 : 0;
  flatGround(S, style.road, 500); kerbs(S, half, 300, style.walk || 'concrete');
  S.area(-half - 3.5, half + 3.5, -len, len); S.spawn = { x: 0, z: len - 4, yaw: PI };
  S.street(half + 4, -110, 90, rr => ({ ...style.pick(rr), lit }));
  S.house(0, -112, 0, 40, 12, 5, { ...style.pick(r), lit, far: true, detail: true }); S.house(0, 92, PI, 40, 12, 4, { ...style.pick(r), lit, far: true, detail: true });
  lampsAlong(S, half + 0.4, -60, 40, 14, lit);
  // close the playable street with parked vehicles and barriers
  for (const z of [-len - 3, len + 3]) for (let x = -half + 1; x < half; x += 3.2) S.put(style.block || 'sandbags', x, z, style.blockRy || 0, { solid: false });
  return { half, len };
}

export const OUT = {
  shanghai(S) {
    S.look = 'golden'; S.lookX = { fog: 0.005, az: 28, sunEl: 20 }; S.amb = 'city'; S.weather = 'notes';
    const { half } = cityStreet(S, { road: 'cobble', block: 'moneybox', pick: r => ({ wall: r.pick(['stone', 'stucco', 'brick', 'plaster']), color: r.pick([0xd8ccb4, 0xc8b8a0, 0xb0a898, 0xe0d0b0]), floors: r.int(3, 6), cols: r() < 0.4, shop: true, balcony: r() < 0.5, awning: [0x7a2a20, 0x2a4a3a, 0x8a6a30] }) });
    // hanging shop signs
    for (let z = -70; z < 30; z += 7) { const s = S.r() < 0.5 ? -1 : 1, c = S.r.pick([0x8a1a14, 0x1a1a1a, 0xa87a20, 0x1e3a5a]); S.b.box(plain(c, 0.6), 0.9, 3, 0.1, s * (half + 3.2), 4.5, z); S.b.box(plain(0xd8b050, 0.4, 0.8), 0.5, 2.4, 0.12, s * (half + 3.2), 4.8, z); }
    S.put('truck', -3, 6, 0.15); S.put('car40', 4, -12, PI); S.put('moneybox', 3, 2, 0.4); S.put('moneybox', -4, -6, 1.2); S.put('cart', 5, 12, 0.3);
    S.put('antenna', -20, -30, 0, { y: 20, far: true });
    S.extras = ['porter', 'porter', 'marine', 'porter'];
  },
  london(S) {
    S.look = 'overcast'; S.lookX = { fog: 0.014, wet: 0.7 }; S.amb = 'city'; S.weather = 'rain';
    cityStreet(S, { road: 'asphalt', pick: r => ({ wall: r.pick(['brick', 'stone', 'brick']), color: r.pick([0xb0a090, 0xc8c0b0, 0x9a8a80]), floors: r.int(3, 5), roof: 'slate', cols: r() < 0.2 }) });
    S.put('car40', -4.5, -8, 0); S.put('sandbags', 5, 4, PI / 2); S.put('sandbags', 5.5, -14, 0.2); S.put('truck', 4, 14, PI);
    S.extras = ['civ40', 'woman40', 'soldier'];
  },
  manila(S) {
    const night = S.v.night; S.look = night ? 'night' : 'golden'; S.lookX = { az: -30, sunEl: night ? 35 : 22 }; S.amb = night ? 'night' : 'city';
    const { half } = cityStreet(S, { road: 'cobble', block: 'cart', blockRy: PI / 2, pick: r => ({ wall: r.pick(['stucco', 'fort', 'plaster']), color: r.pick([0xe8d8b8, 0xd8c0a0, 0xc8b090, 0xe0c8b0]), floors: 2, fh: 3.8, roof: 'roof', balcony: true, shutters: 0x4a3020, ww: 1.8, shop: r() < 0.4 }) });
    for (let z = -50; z < 30; z += 16) S.add(grove('palm', [{ x: half + 1.5, z, s: 0.9 }, { x: -half - 1.5, z: z + 8, s: 1 }]));
    S.put('car40', 4, -10, PI); S.put('cart', -4.5, 0, 0.2);
    // cathedral dome at the end of the street
    S.far.cyl('stone', 9, 22, 0, 0, -140, { n: 20 }); const dome = new THREE.SphereGeometry(9.5, 20, 10, 0, PI * 2, 0, PI / 2); dome.translate(0, 22, -140); S.far.add(dome, plain(0x4a7a68, 0.6, 0.4));
    if (night) { S.look = 'night'; for (let i = 0; i < 3; i++) searchlight(S, -60 + i * 60, -150); }
    S.extras = ['local', 'filipina', 'local'];
  },
  intramuros(S) {
    S.look = 'tropic'; S.lookX = { az: 120 }; S.amb = 'city';
    S.ground({ layers: ['grass', 'dirt', 'fort'], hills: 2, bump: 0.1, splat: (x, z) => [Math.abs(x) < 3 || z < -14 ? 1 : 0.1, 0] });
    S.area(-18, 18, -16, 16); S.spawn = { x: 0, z: 12, yaw: PI };
    // rampart with a gate
    const W = ['fort', { color: 0xc8b898, desat: 0.5 }];
    for (const s of [-1, 1]) { S.b.prism(W, [[0, 0], [8, 0], [8, 7], [2, 7]], 60, s * 34, 0, -24, { ry: -PI / 2 }); S.box(W, 60, 1, 0.8, s * 34, 7, -21.6, { solid: false }); }
    S.b.prism(W, [[-5, 0], [5, 0], [5, 11], [2, 13], [-2, 13], [-5, 11]], 6, 0, 0, -22, { holes: [[[-2.2, 0.01], [2.2, 0.01], [2.2, 3.5], [1.2, 4.8], [-1.2, 4.8], [-2.2, 3.5]]] });
    S.b.box(plain(0x2a1c12, 0.8), 4.4, 5, 0.3, 0, 0, -23);
    if (S.ornate) {
      for (const s of [-1, 1]) for (let x = 6; x < 60; x += 2.6) S.b.box(W, 1.4, 0.9, 0.8, s * x, 8, -21.6);
      S.b.box(W, 10.6, 0.4, 6.6, 0, 10.8, -22); for (let x = -4.5; x <= 4.5; x += 1.8) S.b.box(W, 1, 0.8, 0.6, x, 11.2, -19.1);
      for (const s of [-1, 1]) S.b.box(W, 0.8, 4, 0.5, s * 2.7, 0, -18.9);
      S.b.box(W, 6.4, 0.5, 0.5, 0, 5.2, -18.9);
    }
    for (const x of [-12, 12]) { S.put('cannon', x, -15, PI * 0.9); S.put('rubblepile', x * 1.3, -8, x); }
    S.trees('broad', 14, 20, 60, { ok: (x, z) => z > -14 }); S.trees('palm', 10, 19, 40, { ok: (x, z) => z > -16 });
    S.trees('broad', 4, 9, 17, { ok: x => Math.abs(x) > 8, post: 0.4 }); S.trees('grass', 250, 3, 25, { shadow: false, ok: (x, z) => Math.abs(x) > 3.5 && z > -14 }); S.put('bench', -5, 2, PI / 2); S.put('bench', 5, -4, -PI / 2); S.put('cart', 9, 8, 0.5);
    S.skyline(16, 160, 260, { f0: 8, f1: 20, a0: 0.2, a1: 2.9 });
    S.extras = ['local90', 'local90'];
  },
  modern(S) { // 1990s streets: Kinakuta, Akihabara, Los Altos
    const k = S.v.kind || 'asia', night = k !== 'suburb';
    S.v.night = night; S.look = night ? 'night' : 'overcast'; S.amb = 'city'; if (k === 'tokyo') { S.weather = 'rain'; S.lookX = { wet: 1 }; }
    const { half } = cityStreet(S, { road: 'asphalt', block: 'car90', blockRy: PI / 2, pick: r => k === 'suburb' ? { wall: r.pick(['stucco', 'concrete', 'brick']), color: r.pick([0xe0d8c8, 0xc8b8a8, 0xd0c8c0]), floors: r.int(1, 2), shop: true, awning: [0x8a2020, 0x204060, 0x306040] }
      : { wall: 'concrete', color: r.pick([0x8a8a90, 0xa09890, 0x707880]), floors: r.int(4, 9), shop: true, ww: 2, bay: 2.6, bands: false } });
    if (night) {
      const neon = [0xff3060, 0x30c0ff, 0xffc030, 0x40ff90, 0xc060ff];
      for (let z = -90; z < 40; z += k === 'tokyo' ? 3.5 : 8) {
        const s = S.r() < 0.5 ? -1 : 1, c = S.r.pick(neon), y = S.r.range(4, 12);
        const nh = S.r.range(2, 5); S.b.box(plain(0x15151a, 0.5), 0.9, nh, 0.25, s * (half + 3.3), y, z); for (let q = 0.2; q < nh - 0.4; q += 0.7) S.b.box(plain(c, 0.5, 0, 2.2), 0.5, 0.45, 0.28, s * (half + 3.3), y + q, z);
        S.b.box(plain(S.r.pick(neon), 0.5, 0, 1.1), 0.2, 0.5, 5, s * (half + 3.8), 3.4, z + 1);
        if (Math.abs(z) < 25 && S.r() < 0.5) S.lamp(s * (half + 2), 4, z, c, 25, 14);
      }
    }
    if (k === 'asia') { for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = -18 + i * 7; S.put('stall', s * (half - 1), z, -s * PI / 2); S.lamp(s * (half - 2), 2.2, z, 0xffa050, 10, 8); S.put('monobloc', s * (half - 3), z + 1.5, i); } S.emit('steam', half - 1, 1.3, -11, 0.4); }
    else for (let i = 0; i < 6; i++) S.put('car90', (i % 2 ? 1 : -1) * (half - 1.3), -20 + i * 8, i % 2 ? PI : 0, { tint: S.r.pick([0xffffff, 0x6080ff, 0x888888, 0x80c080]) });
    if (k === 'suburb') { for (let z = -40; z < 30; z += 12) S.add(grove('broad', [{ x: half + 1.5, z, s: 0.8 }, { x: -half - 1.5, z: z + 6, s: 0.8 }])); S.lamp(-half, 3, -6, 0xff2020, 20, 12, { flicker: 0.8 }); S.lamp(-half, 3, 4, 0x2040ff, 20, 12, { flicker: 0.9 }); }
    S.skyline(20, 150, 300, { f0: 10, f1: 30, lit: night ? 0.3 : 0 });
    S.extras = k === 'tokyo' ? ['local90', 'local90', 'suit'] : ['hacker', 'local90'];
  },
  ruins(S) {
    S.look = 'fire'; S.amb = 'battle'; S.weather = 'ash';
    const half = S.arena ? 12 : 8, len = S.arena ? 30 : 20;
    S.ground({ layers: ['rubble', 'burnt', 'cobble'], hills: 3, flat: 40, bump: 0.2, splat: (x, z) => [smooth((S.n(x * 0.1, z * 0.1) - 0.4) * 3), Math.abs(x) < 4 ? 0.8 : 0] });
    S.area(-half, half, -len, len); S.spawn = { x: 0, z: len - 3, yaw: PI };
    for (const s of [-1, 1]) for (let z = -80; z < 60; z += 11) ruin(S, s * (half + 5), z, -s * PI / 2, 10, Math.abs(z) > len + 10);
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = -50 + i * 11; S.emit('fire', s * (half + 3), 0.5, z, 2.2); S.emit('column', s * (half + 6), 4, z, 3); if (Math.abs(z) < len + 5) S.lamp(s * (half + 1), 2.5, z, 0xff7020, 60, 20, { flicker: 0.25 }); }
    for (let i = 0; i < 10; i++) S.put('rubblepile', (i % 2 ? 1 : -1) * S.r.range(half - 2, half + 1), S.r.range(-len, len), i, { s: S.r.range(1, 1.8) });
    S.put('truck', -4, -10, 0.5, { tint: 0x403830 }); S.put('fountain', 0, -len - 8, 0, { solid: false });
    if (S.arena) cover(S, ['sandbags', 'rubblepile', 'crate'], 12);
    // church towers in the smoke
    for (const x of [-14, 14]) S.far.box('stone', 8, 30, 8, x, 0, -110, { k: 0.7 });
    S.far.box('stone', 36, 18, 30, 0, 0, -125, { k: 0.7 });
    if (S.ornate) {
      for (const x of [-14, 14]) { S.far.box('stone', 9, 1, 9, x, 22, -110, { k: 0.6 }); S.far.box('stone', 6, 6, 6, x, 30, -110, { k: 0.7 }); S.far.cyl('stone', 4.4, 9, x, 36, -110, { r2: 0.3, n: 4, k: 0.6 }); S.far.box(plain(0x100c0a, 1), 2, 5, 0.3, x, 24, -105.95); }
      S.far.prism('stone', [[-10, 0], [10, 0], [0, 9]], 2, 0, 18, -111, { k: 0.7 }); S.far.box('stone', 0.8, 6, 0.8, 0, 26, -111, { k: 0.6 }); S.far.box('stone', 3.4, 0.8, 0.8, 0, 29.5, -111, { k: 0.6 });
    }
    S.extras = ['huk', 'huk'];
  },
  beach(S) {
    const cold = S.v.cold; S.look = cold ? 'storm' : S.v.look || 'tropic'; S.lookX = { az: 70, ...(cold ? { wet: 0.3 } : {}) }; S.amb = 'surf';
    const R = S.arena ? 26 : 16;
    // sea toward -z
    S.ground({ albedo: cold ? { sand: [0.22, 0.2, 0.17] } : {}, layers: ['sand', cold ? 'grass' : 'forest', 'rock'], hills: 25, flat: R + 6, shape: (x, z, y, k) => { const shore = z + R * 0.6 + Math.sin(x * 0.05) * 4; const land = shore * 0.06; return shore < 0 ? Math.max(land * 1.5, -8) : Math.min(land, 1.2) + y * smooth((shore - 15) / 40) + (Math.abs(x) > 60 ? smooth((Math.abs(x) - 60) / 80) * 20 * smooth((z + 80) / 60) : 0); },
      splat: (x, z, h) => [smooth((h - 1.3) / 1), 0], shade: (x, z, h) => 0.6 + 0.4 * smooth(h / 0.6) });
    S.sea({ y: 0, shore: true, w: 240, d: 240, z: -100, amp: cold ? 0.6 : 0.25, color: cold ? 0x1a2a30 : 0x0a4a5a, shallow: cold ? 0x3a4a48 : 0x40b0a0 });
    S.sea({ y: -0.05, size: 3000, amp: 0, color: cold ? 0x1a2a30 : 0x0a4a5a, opacity: 1 });
    S.area(-R, R, -R * 0.6 + 1, R); S.spawn = { x: 0, z: R - 4, yaw: PI };
    const land = (x, z) => S.height(x, z) > 1.25;
    if (cold) { S.trees('pine', 10, R + 10, 80, { ok: land }); S.trees('bush', 30, R, 60, { ok: land }); }
    else { S.trees('palm', 60, R * 0.5, 70, { ok: (x, z) => S.height(x, z) > 0.8 && (Math.abs(x) > R * 0.6 || z > R * 0.8), post: 0.3, clear: 3 }); S.trees('jungle', 25, R + 15, 110, { ok: land }); S.trees('farjungle', 120, 90, 300, { ok: land, s0: 1.2, s1: 2 }); S.trees('bush', 40, R, 50, { ok: land }); }
    S.props('rock', 14, R, 60, { s0: 1, s1: 4, sink: 0.3, ok: (x, z) => Math.abs(x) > R * 0.8 });
    if (S.v.kind === 'citadel') { S.put('pamboat', 6, -R * 0.6 - 6, 1.2, { y: 0, abs: true, solid: false }); S.put('goldcrate', 3, -2, 0.3); S.put('goldcrate', 3.8, -1.5, 1); S.put('humvee', -8, R - 2, 2.5); }
    else if (S.era === 40 && !cold) { S.put('sandbags', -6, 4, 0.3); S.put('mcrate', 6, 6, 0.5); S.put('mcrate', 6.3, 6.8, 0.2); S.put('liferaft', -9, -R * 0.6 + 1, 0.4, { tint: 0x6a6a58 }); S.put('warship', 80, -400, 1.2, { y: 0, abs: true, far: true }); }
    if (S.arena) cover(S, S.era === 40 && !cold ? ['rock', 'sandbags', 'mcrate', 'stump'] : ['rock', 'stump'], 12);
    S.extras = S.era === 40 ? ['marine', 'marine'] : [];
  },
  jungle(S) {
    const k = S.v.kind || 'jungle', night = S.v.night;
    S.look = night ? 'night' : k === 'swamp' ? 'mist' : 'jungle'; S.amb = night ? 'night' : 'jungle';
    if (k === 'swamp' && !night) S.lookX = { fog: 0.025, fogCol: [0.2, 0.26, 0.19], light: 0.9, sun: 1.8 };
    S.lookX.az = 40;
    if (!night) S.weather = 'motes';
    const R = S.arena ? 26 : 15, open = k === 'camp' || k === 'mission' || k === 'range';
    const river = k === 'swamp' || k === 'camp';
    const rx = z => R + 8 + Math.sin(z * 0.05) * 6, px = z => Math.sin(z * 0.1) * 3;
    S.ground({ layers: k === 'swamp' ? ['mud', 'forest', 'mossrock'] : ['forest', 'dirt', 'mossrock'], hills: 30, flat: R + 4, bump: 0.4, albedo: { dirt: [0.13, 0.095, 0.065] },
      shape: river ? (x, z, y) => y - 2.2 * (1 - smooth((Math.abs(x - rx(z)) - 3) / 5)) : k === 'ridge' ? (x, z, y) => y - Math.max(0, Math.abs(x) - R) * 0.8 : null,
      splat: (x, z) => [Math.max(1 - smooth((Math.abs(x - px(z)) - 0.8) / 1.6), open ? 1 - smooth((Math.hypot(x, z) - 6) / 6) * 1 - (S.n(x * 0.2, z * 0.2) - 0.5) : 0), smooth((S.n.fbm(x * 0.05, z * 0.05) - 0.55) * 4)] });
    if (river) S.sea({ y: -1.1, w: 40, d: 400, x: R + 8, color: 0x2a2a18, shallow: 0x4a4028, amp: 0.02, chop: 0.4, flow: [0, 0.05] });
    if (k === 'ridge') { S.look = 'mist'; S.lookX = { fog: 0.022, az: 40 }; }
    S.area(-R, R, -R, R); S.spawn = { x: px(R - 3), z: R - 3, yaw: PI };
    const ok = (x, z) => !river || Math.abs(x - rx(z)) > 7;
    const path = (x, z) => Math.abs(x - px(z)) > 2.5 && ok(x, z) && Math.hypot(x - px(R - 3), z - R) > 6;
    const edge = (x, z) => path(x, z) && (!open || Math.hypot(x, z) > R * 0.95);
    const inner = open ? R * 0.95 : R * (S.arena ? 0.45 : 0.5), thin = S.arena ? 0.6 : 1;
    S.trees('jungle', 110, inner, 80, { ok: (x, z) => edge(x, z) && Math.abs(x - px(z)) > 4, post: 0.8, clear: 4 });
    S.trees('under', 90 * thin, inner * 0.8, 50, { ok: edge, post: 0.2, clear: 2.5 });
    S.trees('palm', 25, inner, 50, { ok: edge, post: 0.3, clear: 2 });
    S.trees('banana', 40 * thin, inner * (S.arena ? 1.4 : 0.8), 40, { ok: edge, clear: 1.5 });
    S.trees('bush', 160 * thin, open ? R * 0.8 : R * (S.arena ? 0.6 : 0.3), 45, { ok: path }); S.trees('fern', 260 * thin, 2, 32, { ok: (x, z) => path(x, z) && (!open || Math.hypot(x, z) > 8), shadow: false, s0: 1, s1: S.arena ? 1.5 : 2.2 });
    S.trees('grass', 300, 2, 28, { ok: path, shadow: false });
    S.trees('farjungle', 220, 60, 320, { s0: 1.5, s1: 2.6, ok });
    S.props('rock', 10, 6, 40, { s0: 0.6, s1: 1.5, sink: 0.3, ok: edge, post: 0.8, clear: 2, low: true });
    if (!night && !['ridge', 'range', 'mission', 'swamp'].includes(k) && !S.v.burnt) shafts(S, 6, 0xfff0c0, { h: 22, r0: 0.6, r1: 2.2, tilt: -0.5, k: 0.035, at: [[-6, 9, -8], [5, 9, -14], [-2, 9, 2], [9, 9, -2], [-11, 9, -18], [3, 9, -24]] });
    if (k === 'swamp') { S.hut(-R - 4, -6, PI / 2); S.hut(-R - 2, 8, PI / 2 + 0.4); S.put('campfire', -4, -2); S.emit('fire', -4, S.height(-4, -2), -2, 0.8); S.lamp(-4, 1, -2, 0xff8030, 15, 10, { flicker: 0.3 }); }
    if (S.v.burnt) { S.emit('column', 10, 0, -30, 3); S.emit('smoke', -6, 0, 0, 1.2); S.put('rubblepile', 6, -2); S.put('rubblepile', -2, -9, 2); }
    if (k === 'camp') {
      if (S.v.burnt) S.look = 'smoke';
      S.put('tent', -8, -8, 0.6); S.put('tent', 8, -10, -0.5); S.put('tent', -10, 5, PI / 2); S.put('tower', 12, 8, 0.3); S.put('truck', 9, 11, 2.8);
      S.put('compressor', -3, -12, 1); S.put('generator', 10, -2, 0.4); S.put('mcrate', -5, -3, 0.2); S.put('barrel', -5.5, -1.8); S.put('barrel', 9, 0);
      for (let i = -4; i <= 4; i++) S.put('wire', i * 3.2, -R - 1, 0, { solid: false });
      S.put('table', 2, -5, 0.3); S.on('papers', 'table', 2, -5, 0.3); S.on('lantern', 'table', 2, -5, 0.3, 0.4);
      if (night) for (const [x, z] of [[-6, -5], [6, -7], [2, -5], [-7, 5]]) S.lamp(x, 2.2, z, 0xffa050, 18, 12, { flicker: 0.1 });
      S.extras = ['jsoldier', 'jsoldier', 'worker'];
    }
    if (k === 'mission') {
      S.look = 'dawn'; S.shed(-10, -8, 0.5, 6, 9, 3.2, ['planks', { desat: 0.7, alb: 0.3 }], 'iron', { color: 0xd8d0c0 }); S.shed(11, -6, -0.6, 6, 8, 3.2, 'plaster', 'iron');
      S.b.box('wood', 0.2, 2, 0.2, -10, 6.5, -8); S.b.box('wood', 1.2, 0.2, 0.2, -10, 7.6, -8);
      S.put('table', 3, 2, 0.2); S.put('monobloc', 3, 3.2, PI); S.put('monobloc', 4.2, 1.5, -1.5); S.put('bench', -4, 3, 1.2);
      if (S.era === 90) S.put('humvee', 8, 10, 2.6, { tint: 0xc0c0c0 });
    }
    if (k === 'hoard') { S.put('goldpile', 0, -8); S.put('goldstack', 2, -9, 0.3); S.put('goldcrate', -2, -8.5, 0.5); S.lamp(0, 3, -6, 0xffe0b0, 30, 14); }
    if (k === 'range') { S.look = 'night'; S.box('concrete', 14, 7, 8, 0, 0, -R - 6); for (let i = -2; i <= 2; i++) S.b.box(plain(0xffd090, 0.5, 0, 1.5), 1.2, 1.5, 0.1, i * 2.6, 3.5, -R - 1.95);
      if (S.ornate) { const z = -R - 2, dk = plain(0x2a2c2e, 0.6, 0.4);
        S.b.box('concrete', 14.6, 0.4, 8.6, 0, 7, -R - 6, { k: 0.8 }); S.b.box('concrete', 14.2, 0.3, 8.2, 0, 3, -R - 6, { k: 0.8 });
        for (let i = -2; i <= 2; i++) { S.b.box(dk, 0.06, 1.5, 0.16, i * 2.6, 3.5, z + 0.05); S.b.box(dk, 1.2, 0.06, 0.16, i * 2.6, 4.3, z + 0.05); S.b.box('concrete', 1.5, 0.12, 0.3, i * 2.6, 3.38, z + 0.1); }
        S.b.box(dk, 1.6, 2.4, 0.1, 0, 0, z + 0.03); S.b.box('concrete', 3, 0.2, 1.4, 0, 2.6, z + 0.7); S.b.box('concrete', 3, 1.6, 3, -3, 7.4, -R - 6, { k: 0.8 });
        S.b.cyl(dk, 0.08, 6, 4, 7.4, -R - 6, { n: 5, r2: 0.03 }); S.b.cyl(plain(0x8a8c8c, 0.6, 0.4), 0.9, 1.8, 1.5, 7.4, -R - 7, { n: 12 }); } S.put('humvee', 8, 4, 2.4); S.put('table', -3, -3); S.on('laptop', 'table', -3, -3, 0, 0, 0, { s: 0.7 }); S.lamp(0, 6, -4, 0xd0e0ff, 80, 25); S.lamp(-6, 4, 6, 0xffc080, 30, 15); }
    if (S.arena) cover(S, ['rock', 'stump', 'sandbags', 'mcrate'], 10);
  },
  gorge(S) {
    const gold = S.v.gold; S.look = gold ? 'golden' : 'jungle'; S.lookX = gold ? { fog: 0.006, fogCol: [0.16, 0.09, 0.05], sunEl: 48, az: 165, sun: 2.2, light: 0.55, sky: 0.6, exposure: 1.05, bloom: 0.35, thresh: 1.0, vignette: 0.5 } : { fog: 0.006, az: 165, sunEl: 62 }; S.amb = 'river';
    const wall = z => 13 + Math.sin(z * 0.07) * 3;
    S.ground({ albedo: { cliff: [0.12, 0.11, 0.1], pebbles: [0.16, 0.15, 0.13] }, layers: ['pebbles', 'mossrock', 'cliff'], hills: 10, flat: 30, bump: 0.3, inner: 45,
      shape: (x, z, y) => { const e = Math.abs(x) - wall(z), end = -z - 30; const up = smooth((Math.max(e, end) - gorgeBack) / 5); return y * 0.5 - 0.7 * (1 - smooth((Math.abs(x + Math.sin(z * 0.1) * 2) - 3) / 4)) + up * (24 + S.n.fbm(x * 0.1, z * 0.1) * 4); },
      splat: (x, z, h) => [smooth((h - 0.3) * 2) , smooth((h - 3) / 4) * (h > 24 ? 0.3 : 1)] });
    S.sea({ y: -0.25, w: 30, d: 120, z: 20, shore: true, amp: 0.03, flow: [0, -0.12], chop: 0.6, color: gold ? 0xffb030 : 0x2a4a40, shallow: 0x6a8a70, gold, opacity: 0.85, foam: 0.15 });
    S.area(-10, 10, -22, 18); S.spawn = { x: 6, z: 14, yaw: PI };
    const F = cliffs(S, gold);
    falls(S, 0, F.z + (gold ? -0.5 : 0.6), F.w, F.lip + 0.6, gold, gold ? 4 : 5);
    if (!gold) { S.emit('spray', 0, 0, -25, 1.8); S.emit('spray', -3, 1, -26, 1.2); S.emit('spray', 3, 1, -26, 1.2); }
    if (gold) {
      for (let z = -20; z <= 20; z += 10) { S.emit('embers', 0, 0, z, 2); if (z % 20) S.emit('steam', -2, 0.5, z, 0.5); S.lamp(0, 1.5, z, 0xff8020, 30, 16, { flicker: 0.1 }); }
      S.lamp(0, 6, -24, 0xff9030, 120, 30, { flicker: 0.1 }); S.lamp(0, 14, -25, 0xff9030, 80, 24, { flicker: 0.1 }); S.emit('embers', 0, 0.5, -26, 3); S.emit('fire', 0, -0.3, -26.5, 2);
      S.put('pump', -9, -14, 0.8);
    }
    S.props('rock', 26, 4, 30, { s0: 0.5, s1: 1.6, sink: 0.3, ok: (x, z) => Math.abs(x) > 4 && S.height(x, z) < 3 && Math.hypot(x - 6, z - 14) > 6, post: 0.7, low: true });
    S.trees('fern', 80, 6, 30, { ok: (x, z) => Math.abs(x) > 7 && S.height(x, z) < 4, s0: 1.2, s1: 2.4, shadow: false });
    S.trees('jungle', 40, 20, 90, { ok: (x, z) => S.height(x, z) > 20 }); S.trees('banana', 16, 8, 30, { ok: (x, z) => Math.abs(x) > 9 && S.height(x, z) < 3 });
    S.weather = 'motes';
  },
  lake(S) {
    S.look = S.v.night ? 'night' : S.v.look || 'dawn'; S.lookX = S.v.night ? { az: 50, exposure: 1.9 } : { az: 60, sunEl: 30, fog: 0.003, light: 1.0, bounce: 1.5 }; S.amb = S.v.night ? 'night' : 'jungle';
    S.ground({ albedo: { sand: [0.3, 0.26, 0.19], forest: [0.13, 0.14, 0.07], rock: [0.12, 0.13, 0.1] }, layers: ['sand', 'forest', 'rock'], hills: 40, flat: 20, shape: (x, z, y, k) => { const d = Math.hypot(x, (z + 70) * 1.1); const basin = smooth((d - 50) / 20); return -4 + 5 * basin + y * smooth((d - 75) / 40) + smooth((d - 150) / 150) * 60 * S.n.fbm(x * 0.01, z * 0.01); }, splat: (x, z, h) => [smooth((h - 0.85) * 3 + (S.n(x * 0.15, z * 0.15) - 0.5) * 1.5), 0] });
    S.sea({ y: 0, size: 400, z: -70, amp: 0.04, chop: 0.35, color: 0x10282a, opacity: 1 });
    S.area(-14, 14, -6, 12); S.spawn = { x: 0, z: 9, yaw: PI };
    const land = (x, z) => S.height(x, z) > 0.9;
    S.trees('jungle', 60, 16, 200, { ok: land, cz: -40 }); S.trees('jungle', 30, 15, 45, { ok: land, post: 0.8 }); S.trees('fern', 80, 4, 25, { ok: (x, z) => S.height(x, z) > 0.95 && Math.abs(x) > 5, shadow: false, s0: 1, s1: 2 }); S.trees('palm', 30, 14, 40, { ok: land }); S.trees('farjungle', 350, 80, 350, { ok: land, cz: -60, s0: 1.8, s1: 3 }); S.trees('bush', 50, 12, 40, { ok: land });
    S.put('pamboat', -8, -14, 1.3, { y: 0, abs: true, s: 0.6, solid: false });
    S.props('rock', 8, 10, 30, { s0: 0.8, s1: 2, sink: 0.3 });
  },
  forest(S) {
    const k = S.v.kind || 'pine', R = S.arena ? 26 : 15;
    const cfg = { pine: ['dusk', ['forest', 'sand', 'rock'], 'pine', 'farpine'], autumn: ['golden', ['forest', 'grass', 'rock'], 'autumn', 'far'], snow: ['snow', ['snow', 'snow', 'rock'], 'snowpine', 'farpine'], night: ['night', ['forest', 'dirt', 'mossrock'], 'pine', 'farpine'] }[k];
    S.look = cfg[0]; S.amb = k === 'snow' ? 'wind' : k === 'night' ? 'night' : 'forest';
    if (k === 'snow') S.weather = 'snow'; if (k === 'autumn') { S.weather = 'leaves'; S.lookX = { sunEl: 24, fog: 0.008, az: 40 }; }
    S.ground({ layers: cfg[1], hills: k === 'snow' ? 60 : 10, flat: R + 5, bump: 0.4, splat: (x, z) => [1 - smooth((Math.abs(x - Math.sin(z * 0.08) * 4) - 1.2) / 1.5), 0] });
    S.area(-R, R, -R, R); S.spawn = { x: 0, z: R - 3, yaw: PI };
    const ok = (x, z) => Math.abs(x - Math.sin(z * 0.08) * 4) > 4.5 && Math.hypot(x, z - R) > 9;
    S.trees(cfg[2], 130, R * 0.5, 70, { ok, post: 0.4, clear: 3 });
    S.trees(cfg[3], 250, 60, 300, { s0: 1, s1: 1.8, tint: k === 'autumn' ? 0xffa060 : k === 'snow' ? 0xc0d0e0 : undefined });
    if (k !== 'snow') { S.trees('fern', 80, 3, 30, { ok, shadow: false }); S.trees('grass', 300, 2, 30, { shadow: false }); }
    S.props('rock', 10, 5, 40, { s0: 0.5, s1: 1.3, sink: 0.3, ok, post: 0.8, clear: 2, low: true }); S.props('stump', 5, 5, 20, { ok, s0: 0.6, s1: 0.9 });
    if (k === 'pine') { S.put('campfire', 4, -3); S.emit('fire', 4, 0, -3, 0.7); S.lamp(4, 1, -3, 0xff8030, 20, 12, { flicker: 0.3 }); S.put('bicycle', -4, 2, 0.5); S.put('bicycle', -4.8, 2.4, 0.7); S.put('huffduff', 10, -30, 0, { s: 3, far: true }); S.emit('column', 40, 10, -140, 8); S.emit('fire', 40, 4, -135, 14); S.emit('fire', 25, 2, -130, 10); }
    if (k === 'night') { S.shed(-R - 3, -4, PI / 2, 5, 7, 3, 'planks', 'planks', { lit: true, color: 0x8a4a3a }); S.lamp(-R + 1, 2, -4, 0xffa050, 25, 14); S.emit('smoke', 8, 0, -12, 1.5); S.emit('embers', 8, 0, -12, 2); S.lamp(8, 1, -12, 0xff6020, 15, 10, { flicker: 0.3 }); S.put('zero', 10, -14, 0.7, { y: -0.2, rz: 0.4, rx: 0.2, tint: 0x504840 }); }
    if (S.arena) cover(S, ['rock', 'stump', 'sandbags'], 8);
  },
  baltic(S) {
    S.look = S.v.look || 'overcast'; S.amb = 'surf'; S.lookX = { fog: 0.008 };
    const R = S.arena ? 24 : 15;
    S.ground({ layers: ['pebbles', 'grass', 'rock'], hills: 15, flat: R + 5, shape: (x, z, y) => clamp((z + R * 0.7) * 0.08, -6, 1.5) + y * smooth((z - R) / 40), splat: (x, z, h) => [smooth((h - 1.2) * 2), 0] });
    S.sea({ y: 0, w: 300, d: 200, z: -100, shore: true, amp: 0.2, color: 0x1c2c30, shallow: 0x40504a }); S.sea({ y: -0.05, size: 3000, amp: 0, color: 0x1c2c30, opacity: 1 });
    S.area(-R, R, -R * 0.7 + 2, R); S.spawn = { x: 0, z: R - 3, yaw: PI };
    const land = (x, z) => S.height(x, z) > 1.3;
    S.trees('pine', 120, R * 0.8, 90, { ok: (x, z) => land(x, z) && (Math.abs(x) > R * 0.75 || z > R + 4), post: 0.4, clear: 3 }); S.trees('grass', 200, 3, 25, { ok: land, shadow: false }); S.trees('farpine', 250, 80, 350, { ok: land, s0: 1, s1: 1.8 });
    for (let i = 0; i < 4; i++) S.shed(-30 + i * 9 - (i > 1 ? -40 : 0), R + 2 + (i % 2) * 4, PI + S.r.range(-0.2, 0.2), 5, 7, 3, 'planks', 'slate', { color: 0xa04a38 });
    S.shed(8, 6, -2.6, 5, 6, 2.8, 'planks', 'slate', { color: 0xa04a38, lit: true });
    S.b.box('planks', 2.5, 0.2, 30, -6, 0.8, -R - 8); for (let z = -R - 22; z < -R + 6; z += 4) for (const s of [-1, 1]) S.b.cyl('pine', 0.15, 4, -6 + s * 1.2, -2.5, z, { n: 6 });
    S.put('vmillion', 30, -90, 1.3, { y: 0, abs: true, far: true }); S.put('wbarrel', -9, 0); S.put('crate', -8, 1, 0.4); S.put('wbarrel', -9.5, 1.2);
    S.props('rock', 16, R, 50, { s0: 0.8, s1: 2.5, sink: 0.4 });
    if (S.arena) cover(S, ['rock', 'crate', 'wbarrel', 'sandbags'], 12);
  },
  estate(S) { // Bletchley, Princeton, country houses
    const k = S.v.kind || 'bletchley';
    S.look = S.v.look || (k === 'campus' ? 'golden' : 'overcast'); S.amb = 'forest'; S.lookX = { az: 125 };
    S.ground({ layers: ['grass', 'gravel', 'rock'], hills: 8, flat: 50, bump: 0.05, splat: (x, z) => [Math.abs(x) < 2.5 || (Math.abs(z + 12) < 2.5) ? 1 : 0, 0] });
    S.area(-18, 18, -15, 15); S.spawn = { x: 0, z: 12, yaw: PI };
    const wall = k === 'campus' ? 'stone' : 'brick';
    S.house(0, -20, 0, 34, 12, 3, { wall, floors: 3, roof: 'slate', roofH: 5, fh: 4, color: k === 'campus' ? 0xb0a898 : 0xd0b0a0, trim: 0xe0d8c8, cols: k !== 'campus', y: 0 });
    for (const s of [-1, 1]) { S.house(s * 20, -18, 0, 8, 10, 4, { wall, fh: 4, y: 0, color: 0xc0a898 }); S.b.cyl('slate', 6, 7, s * 20, 16, -23, { r2: 0.2, n: 4 }); }
    const dome = new THREE.SphereGeometry(4, 16, 8, 0, PI * 2, 0, PI / 2); dome.translate(0, 17, -26); S.b.cyl(wall, 4, 6, 0, 11, -26); S.b.add(dome, plain(0x5a8a78, 0.6, 0.4));
    if (k === 'bletchley') { for (const s of [-1, 1]) for (let i = 0; i < 2; i++) S.shed(s * 26, -4 + i * 16, PI / 2 * -s, 6, 14, 2.8, 'planks', 'slate', { color: 0x8a7a60 }); S.put('truck', 9, 6, 2.8); S.put('antenna', -30, -40, 0, { s: 2.5 }); S.extras = ['wren', 'soldier', 'civ40']; }
    else { S.put('bench', -6, 0, PI / 2); S.put('bench', 6, -6, -PI / 2); S.put('bicycle', 4, 6, 0.8); S.put('bicycle', 4.6, 6.5, 1); S.extras = ['student', 'student']; }
    S.trees(k === 'campus' ? 'autumn' : 'broad', 40, 24, 90, { ok: (x, z) => Math.abs(x) > 34 || z > 20 || z < -40 });
    S.trees('bush', 30, 16, 30, { ok: (x, z) => z < -15 && Math.abs(x) > 4 }); S.trees('far', 150, 90, 300, { s0: 1, s1: 1.6 });
    for (const s of [-1, 1]) S.put('lamppost', s * 3.5, -8);
    S.add(grove(k === 'campus' ? 'autumn' : 'broad', [[-13, -6], [14, -2], [-15, 9], [13, 14], [-22, 20], [22, -12]].map(([x, z]) => ({ x, z, y: 0, s: 1.2 })))); for (const [x, z] of [[-13, -6], [14, -2], [-15, 9], [13, 14]]) S.post(x, z, 0.45);
    S.trees('grass', 300, 3, 25, { shadow: false, ok: (x, z) => Math.abs(x) > 3 && Math.abs(z + 12) > 3 });
  },
  med(S) {
    const desert = S.v.kind === 'desert', R = S.arena ? 26 : 15;
    S.look = 'tropic'; S.lookX = { fog: 0.0025, az: 115 }; S.amb = 'wind';
    S.ground({ layers: desert ? ['sand', 'dirt', 'cliff'] : ['dirt', 'grass', 'cliff'], hills: 30, flat: R + 8, bump: 0.3, albedo: desert ? { sand: [0.36, 0.27, 0.17], dirt: [0.28, 0.2, 0.13] } : { dirt: [0.22, 0.17, 0.11], grass: [0.13, 0.14, 0.05] }, splat: (x, z) => [desert ? smooth((S.n.fbm(x * 0.05, z * 0.05) - 0.5) * 4) : smooth((Math.abs(x - Math.sin(z * 0.1) * 4) - 2) / 3) * (0.4 + S.n(x * 0.1, z * 0.1)), 0] });
    S.area(-R, R, -R, R); S.spawn = { x: 0, z: R - 3, yaw: PI };
    const wc = desert ? 0xf0e8d8 : 0xe8d0a8;
    S.house(-8, -R - 2, 0.2, 12, 8, 2, { wall: 'stucco', color: wc, roof: desert ? null : 'roof', shutters: desert ? 0x2a5a8a : 0x4a5a3a });
    S.house(10, -R - 4, -0.3, 10, 8, desert ? 3 : 1, { wall: 'stone', color: wc, roof: desert ? null : 'roof', fh: 4 });
    for (let i = 0; i < 6; i++) S.house(S.r.range(-80, 80), -60 - S.r() * 40, S.r(), 10, 8, S.r.int(1, 3), { wall: 'stucco', color: wc, far: true, detail: true, roof: desert ? null : 'roof' });
    for (let i = 0; i < 5; i++) S.box('stone', 6, 1, 0.6, -R + 3 + i * 7, S.height(-R + 3 + i * 7, -R + 6) - 0.2, -R + 6 + (i % 2), { ry: 0.1 * i });
    S.trees(desert ? 'palm' : 'olive', desert ? 50 : 90, R * 0.5, 80, { post: 0.4, clear: 3.5 }); S.trees('bush', 40, R, 60); S.trees('grass', 200, 3, 30, { shadow: false, tint: 0xd0b070 });
    S.put('truck', 7, 4, 2.6); S.put('wbarrel', -6, -6); S.put('wbarrel', -6.8, -5.4); S.put('cart', -9, 3, 0.6);
    if (S.arena) { cover(S, ['sandbags', 'rock', 'crate', 'wbarrel'], 12); S.put('jeep', -8, 12, 0.4); }
  },
  moor(S) { // Qwghlm
    S.look = 'storm'; S.lookX = { fog: 0.012, wet: 0.5 }; S.amb = 'wind'; S.weather = 'rain';
    S.ground({ layers: ['grass', 'mud', 'rock'], hills: 30, flat: 20, bump: 0.5, tint: [0.8, 0.85, 0.7], shape: (x, z, y) => y - smooth((-x - 30) / 30) * 30 });
    S.sea({ y: -12, size: 3000, amp: 0.8, color: 0x1a2428, opacity: 1 });
    for (let i = 0; i < 3; i++) { const g = new THREE.CylinderGeometry(7, 16 - i * 2, 60 - i * 10, 14, 8), q = g.attributes.position; for (let j = 0; j < q.count; j++) { const n = 0.7 + S.n.fbm(q.getX(j) * 0.12 + i * 9, q.getY(j) * 0.08 + q.getZ(j) * 0.1, 3) * 0.7; q.setXYZ(j, q.getX(j) * n, q.getY(j) + (n - 1) * 8, q.getZ(j) * n); } g.computeVertexNormals(); g.translate(-170 - i * 50, 12 - i * 5, -170 + i * 70); S.far.add(g, 'rock', { scale: 14 }); }
    S.area(-15, 15, -15, 15); S.spawn = { x: 0, z: 12, yaw: PI };
    // the castle
    S.box('stone', 16, 12, 12, 6, -1, -26, { k: 0.8 }); for (const [x, z] of [[-2, -20], [14, -20], [-2, -32], [14, -32]]) { S.b.cyl('stone', 3, 17, x, -1, z, { k: 0.8 }); for (let i = 0; i < 8; i++) S.b.box('stone', 1, 1.2, 1, x + Math.cos(i * 0.785) * 2.6, 16, z + Math.sin(i * 0.785) * 2.6, { ry: -i * 0.785 }); }
    for (let x = 0; x < 13; x += 2) S.b.box('stone', 1, 1.2, 0.8, x, 11, -20.4);
    S.b.box(plain(0x120e0a, 1), 3, 4.5, 0.2, 6, 0, -19.95); S.b.box(plain(0xffa050, 0.5, 0, 2), 0.8, 1.6, 0.2, 9, 6, -19.95);
    S.put('huffduff', 6, -26, 0, { y: 11, abs: true, solid: false });
    S.shed(-14, -8, 1.2, 5, 7, 2.6, 'stone', 'slate', { lit: true }); S.shed(-16, 6, 1.6, 5, 6, 2.6, 'stone', 'thatch');
    for (let i = 0; i < 8; i++) S.box('stone', 4, 1.1, 0.7, 16, S.height(16, -14 + i * 4) - 0.3, -14 + i * 4, { ry: PI / 2 });
    S.props('rock', 20, 8, 60, { s0: 0.5, s1: 2.5, sink: 0.3, post: 0.8, clear: 3 }); S.trees('grass', 300, 2, 30, { shadow: false, tint: 0xa0a070 });
  },
  docks(S) {
    const R = S.arena ? 24 : 15; S.look = S.v.night ? 'night' : S.v.look || 'golden'; S.lookX = { az: 110, vol: 0.003, dust: 0.4 }; S.amb = S.v.burn ? 'battle' : 'harbor';
    S.b.box(['concrete', { desat: 0.8, alb: 0.17, macro: 0.35, seam: 4 }], 300, 4, 200, 0, -4, 100 - R);
    for (const z of [-R + 4, -R + 5.5]) S.b.box(plain(0x555555, 0.4, 0.8), 300, 0.06, 0.1, 0, 0, z);
    S.sea({ y: -2.5, size: 3000, amp: 0.15, color: 0x14303a, opacity: 1 });
    S.area(-R - 4, R + 4, -R + 0.5, R); S.spawn = { x: 0, z: R - 3, yaw: PI };
    for (let x = -60; x <= 60; x += 8) S.put('bollard', x, -R + 0.8);
    S.put('warship', -30, -R - 40, PI / 2 + 0.15, { y: -2.5, abs: true, solid: false }); S.put('warship', 150, -300, 0.8, { y: -2.5, abs: true, far: true });
    if (S.v.burn) { S.look = 'smoke'; for (const [x, z] of [[-70, -R - 40], [10, -R - 40], [150, -300], [-200, -250]]) { S.emit('column', x, 8, z, 6); S.emit('fire', x, 6, z, 6); } S.weather = 'ash'; }
    for (let i = -3; i <= 3; i++) S.shed(i * 26, R + 14, 0, 20, 16, 7, i % 2 ? 'iron' : 'brick', 'iron', { color: 0xa09888 });
    for (let i = 0; i < 6; i++) { const x = (i % 2 ? 1 : -1) * (R - 1 + (i % 3)), z = -R + 9 + i * 5; S.box('planks', 2.4, 2 + (i % 3) * 0.8, 2.4, x, 0, z, { ry: i * 0.3 }); S.b.box('planks', 1.6, 1.4, 1.6, x, 2 + (i % 3) * 0.8, z, { ry: i });
      frame(S, x, 0, z, 2.4, 2 + (i % 3) * 0.8, i * 0.3); frame(S, x, 2 + (i % 3) * 0.8, z, 1.6, 1.4, i); }
    for (let i = 0; i < 24; i++) { const x = S.r.range(-R, R), z = S.r.range(-R + 7, R - 6); if (!S.free(x, z, 3) || Math.abs(x) < 3) continue; const n = S.r.pick(['crate', 'mcrate', 'mcrate', 'crate', 'wbarrel']); S.put(n, x, z, S.r() * 3, { s: 1.4 }); S.put(n, x + 1.3, z + 0.3, S.r() * 3, { s: 1.4 }); S.put(n, x + 0.5, z, S.r() * 3, { s: 1.4, y: n === 'wbarrel' ? 1.23 : n === 'sack' ? 0.25 : 0.45 }); }
    // gantry crane
    for (const s of [-1, 1]) { S.b.box('paint', 0.8, 16, 0.8, 40 + s * 5, 0, -R + 6); S.b.box('paint', 0.8, 16, 0.8, 40 + s * 5, 0, -R + 14); }
    S.b.box('paint', 12, 3, 10, 40, 16, -R + 10); S.b.box('paint', 1.5, 1.5, 40, 40, 22, -R - 8, { rx: 0.3 });
    if (S.ornate) {
      for (const s of [-1, 1]) { S.b.box('paint', 0.5, 0.5, 8, 40 + s * 5, 8, -R + 10); S.b.box('paint', 0.4, 11, 0.4, 40 + s * 5, 4, -R + 6.2, { rx: 0.75 }); S.b.box('paint', 1, 1, 14, 40 + s * 2.5, 19, -R + 8); S.b.box('paint', 0.6, 10, 0.6, 40 + s * 2, 19, -R + 10); }
      S.b.box('paint', 10, 0.5, 0.5, 40, 10, -R + 6); S.b.box('paint', 10, 0.5, 0.5, 40, 10, -R + 14); S.b.box('paint', 5, 0.8, 1, 40, 29, -R + 10);
      S.b.box('paint', 6, 4, 5, 40, 19, -R + 16); S.b.box(plain(0x151c22, 0.1, 0.6), 3, 1.2, 0.1, 40, 17, -R + 4.97);
      S.b.box(plain(0x222222, 0.6), 0.08, 14, 0.08, 40, 13, -R - 24); S.b.box('paint', 1, 0.8, 1, 40, 12.5, -R - 24);
      for (const s of [-1, 1]) S.b.cyl(plain(0x222222, 0.6), 0.06, 30, 40 + s * 2, 29, -R + 10, { rx: -1.62, n: 4 });
      S.b.box('concrete', 300, 0.3, 0.5, 0, -0.1, -R + 0.2, { k: 0.8 });
    }
    S.put('truck', -R + 2, R - 4, 1.4);
    if (S.v.night) for (let x = -20; x <= 20; x += 13) { S.put('lamppost', x, R - 1); S.lamp(x, 4, R - 1, 0xffc080, 50, 22); }
    S.extras = ['sailor', 'sailor', 'worker'];
  },
  deck(S) {
    const k = S.v.kind || 'ship'; S.look = S.v.look || 'tropic'; S.lookX = { az: 110 }; S.amb = 'sea';
    const storm = S.look === 'storm';
    S.sea({ y: -6, size: 4000, amp: storm ? 1.2 : 0.5, chop: storm ? 1.6 : 1, color: storm ? 0x1a2a30 : 0x0a3550, opacity: 1 });
    if (k === 'uboat') {
      S.look = 'tropic'; S.root.children[0].position.y = -2.05;
      S.b.put('vmillion', 0, -2.05, 14); S.area(-1.6, 1.6, -8, 5); S.spawn = { x: 0, z: 4, yaw: PI }; S.camMax = 5;
      island(S, 0, -160, 120, 40); island(S, -150, -60, 60, 25);
      S.put('workboat', 30, -40, 0.8, { y: -2, abs: true, far: true, tint: 0x8a7050 });
      S.spots = [{ x: -0.6, z: -1 }, { x: 0.7, z: -4 }, { x: 0, z: -6.5 }];
      return;
    }
    const hull = k === 'cargo' ? ['rust', { color: 0x8a8078, desat: 0.6, alb: 0.15 }] : ['concrete', { color: 0xa8b4c0, desat: 1, alb: 0.2, seam: 2, metal: 0.25, rough: 0.6 }];
    const deckM = k === 'cargo' ? ['rust', { color: 0x9a8a80, desat: 0.6, alb: 0.14 }] : ['floor', { color: 0xd8c8b0, desat: 0.6, alb: 0.17, macro: 0.15 }];
    const outline = [[-9, -40], [9, -40], [9, 30], [6, 52], [0, 66], [-6, 52], [-9, 30]];
    S.b.prism(hull, outline, 8, 0, -4.3, 0, { rx: -PI / 2 }); S.b.prism(deckM, outline, 0.3, 0, -0.15, 0, { rx: -PI / 2 });
    S.area(-8.3, 8.3, -22, 14); S.spawn = { x: 0, z: 11, yaw: PI };
    const rail = plain(0x8a9096, 0.5, 0.5);
    for (const s of [-1, 1]) { for (let z = -30; z <= 40; z += 2.5) S.b.box(rail, 0.05, 1.1, 0.05, s * 8.9, 0, z); for (const y of [0.55, 1.1]) S.b.box(rail, 0.04, 0.04, 70, s * 8.9, y, 5); }
    // superstructure aft
    S.box(hull, 12, 4, 14, 0, 0, 22); S.b.box(hull, 9, 4, 10, 0, 4, 23); S.b.box(hull, 14, 0.4, 4, 0, 8, 20); S.b.box(hull, 6, 4, 6, 0, 8, 23); S.b.box(plain(0x101820, 0.1, 0.6), 6.1, 0.8, 6.1, 0, 10.5, 23);
    S.b.cyl(hull, 2.5, 10, 0, 4, 32); S.b.cyl(plain(0x151515, 0.8), 2.55, 1.5, 0, 13, 32); S.b.cyl(hull, 0.3, 16, 0, 12, 24, { r2: 0.15 }); S.b.box(hull, 10, 0.3, 0.3, 0, 22, 24);
    S.emit('smoke', 0, 15, 32, 3);
    if (S.ornate) {
      const dk = plain(0x2a3036, 0.6, 0.4);
      for (let i = -2; i <= 2; i++) { S.b.box(plain(0x101820, 0.1, 0.6), 1.1, 0.8, 0.1, i * 1.7, 6, 17.98); S.b.box(hull, 1.3, 0.08, 0.25, i * 1.7, 6.85, 17.9); }
      for (const s of [-1, 1]) { S.b.box(dk, 1, 2, 0.1, s * 3.5, 0.2, 14.98); S.b.box(hull, 1.3, 0.1, 0.2, s * 3.5, 2.2, 14.95); for (const t of [-1, 1]) S.b.box(hull, 0.1, 2.1, 0.2, s * 3.5 + t * 0.58, 0.15, 14.95);
        for (let i = 0; i < 4; i++) S.b.cyl(plain(0x101820, 0.1, 0.6), 0.25, 0.1, s * (i < 2 ? 1 + i * 1.2 : 4.8 + (i - 2) * 0.7), 2.6, 14.93, { rx: PI / 2, n: 10 });
        S.b.cyl(dk, 0.08, 4, s * 5.9, 0, 14.9, { n: 6 }); S.b.box(hull, 0.3, 0.3, 14.2, s * 6, 3.9, 22); }
      for (let x = -6; x <= 6; x += 1.5) S.b.box(rail, 0.04, 1, 0.04, x, 4, 15.05); S.b.box(rail, 12, 0.04, 0.04, 0, 5, 15.05);
      for (let x = -7; x <= 7; x += 1.75) S.b.box(rail, 0.04, 1, 0.04, x, 8.4, 18.05); S.b.box(rail, 14, 0.04, 0.04, 0, 9.4, 18.05);
      S.b.box(hull, 0.25, 0.25, 6, 0, 25, 24); S.b.box(hull, 2, 0.2, 2, 0, 18, 24); S.b.box(dk, 3, 0.8, 0.15, 0, 26.5, 24);
      for (const s of [-1, 1]) S.b.cyl(dk, 0.02, 16, s * 5, 8.4, 20, { n: 4, rz: s * 0.3, rx: 0.25 });
      for (const y of [7, 10]) S.b.cyl(hull, 2.6, 0.2, 0, y, 32, { n: 16 });
      for (const s of [-1, 1]) S.b.box(hull, 0.15, 0.25, 60, s * 8.95, 0, 0);
    }
    if (k === 'cargo') { S.box(hull, 7, 1, 9, 0, 0, -8); S.b.box('cloth', 6.6, 0.2, 8.6, 0, 1, -8); S.b.cyl(hull, 0.4, 16, 0, 0, -26); S.post(0, -26, 0.5); for (const s of [-1, 1]) S.b.cyl(hull, 0.15, 14, s * 1, 2, -25, { rx: 0.9 }); for (let i = 0; i < 8; i++) S.put(S.r.pick(['crate', 'wbarrel', 'mcrate']), (i % 2 ? 1 : -1) * 6.5, -18 + i * 4, i, { s: 1.3 }); }
    else { S.put('turret', 0, -30, PI, { s: 0.9, tint: 0x8890a0 }); S.b.cyl(hull, 3.6, 4.2, 0, 0, -44, { n: 24 }); S.put('turret', 0, -44, PI, { y: 4.2, s: 0.8, tint: 0x8890a0 }); for (const s of [-1, 1]) { S.b.box(plain(0x222222, 0.6, 0.6), 0.3, 0.2, 30, s * 2.5, 0, -38); S.box(hull, 1.6, 1.2, 2.4, s * 5.5, 0, -4); S.put('liferaft', s * 6.8, -18, 0, { tint: 0x707880, s: 0.7 }); }  for (const s of [-1, 1]) { S.put('vent', s * 6.5, 8, s); S.put('bollard', s * 7.5, -12, PI / 2); S.put('bollard', s * 7.5, 4, PI / 2); S.put('mcrate', s * 4, 13.8, 0, { s: 1.3 }); } }
    S.put('warship', -220, -350, 0.3, { y: -6, abs: true, far: true }); S.put('warship', 260, -200, -0.2, { y: -6, abs: true, far: true });
    if (S.v.burn) { S.emit('column', -220, 10, -350, 8); S.emit('fire', -220, 8, -350, 8); }
    S.extras = k === 'cargo' ? ['jsoldier', 'jsoldier'] : ['sailor', 'sailor', 'sailor'];
  },
  boat(S) {
    const k = S.v.kind || 'work'; S.look = S.v.look || 'tropic'; S.lookX = { az: 100 };
    const teak = ['floor', { color: 0xc8b8a0, desat: 0.5, alb: 0.16 }]; S.amb = 'sea';
    S.sea({ y: -1.3, size: 4000, amp: 0.25, color: 0x0a4058, opacity: 1 });
    const white = plain(k === 'pamboat' ? 0x6a4a30 : 0xb8b8b0, 0.45), hullc = plain(k === 'yacht' ? 0x101820 : 0x1f3f6a, 0.35);
    const w = k === 'pamboat' ? 3.2 : k === 'yacht' ? 9 : 6.5, L = k === 'yacht' ? 30 : 18;
    S.b.box(teak, w, 0.2, L, 0, -0.2, 0); S.b.box(k === 'pamboat' ? 'planks' : hullc, w + 0.2, 2.5, L + 0.2, 0, -2.7, 0);
    S.b.prism(k === 'pamboat' ? 'planks' : hullc, [[-w / 2 - 0.1, 0], [w / 2 + 0.1, 0], [0, w * 1.1]], 2.7, 0, -1.35, -L / 2, { rx: -PI / 2 });
    S.b.prism(teak, [[-w / 2, 0], [w / 2, 0], [0, w * 1.05]], 0.05, 0, 0.02, -L / 2, { rx: -PI / 2 });
    for (const s of [-1, 1]) { S.b.box(white, 0.15, k === 'yacht' ? 0.1 : 0.9, L, s * w / 2, k === 'yacht' ? 1 : 0, 0); if (k === 'yacht') for (let z = -L / 2; z <= L / 2; z += 2) S.b.box(white, 0.05, 1, 0.05, s * w / 2, 0, z); }
    S.b.box(white, w, 0.9, 0.15, 0, 0, L / 2);
    if (k === 'pamboat') {
      for (const s of [-1, 1]) { S.b.cyl('bamboo', 0.15, 14, s * 5, -1.2, -7, { rx: PI / 2 }); for (const z of [-5, 0, 5]) S.b.cyl('bamboo', 0.07, 10, 5, 0.6, z, { rz: PI / 2 }); }
      for (const s of [-1, 1]) for (const z of [-6, 0]) S.b.cyl('bamboo', 0.06, 2.3, s * 1.5, 0, z, { n: 6 });
      S.b.roof('thatch', 3.4, 0.8, 7, 0, 2.3, -3, { over: 0.2 });
      S.area(-1.3, 1.3, -8, 8); S.spots = [{ x: -0.5, z: 2 }, { x: 0.5, z: -1 }, { x: 0, z: -4 }];
    } else {
      const cz = -L / 2 + 4; S.box(white, w - 1.6, 2.6, 6, 0, 0, cz); S.b.box(plain(0x101820, 0.08, 0.7), w - 1.5, 0.9, 5, 0, 1.4, cz - 0.3); S.b.box(white, w - 1.2, 0.2, 8, 0, 2.6, cz + 0.8);
      S.b.cyl(white, 0.1, 5, 0, 2.8, cz); S.b.box(white, 2.5, 0.1, 0.1, 0, 6.5, cz);
      S.area(-w / 2 + 0.3, w / 2 - 0.3, cz + 3.2, L / 2 - 0.3);
      if (k === 'yacht') { S.box(white, w - 3, 2.4, 8, 0, 2.8, cz + 2, { solid: false }); for (let i = 0; i < 4; i++) S.put('roundtable', (i % 2 ? 2.6 : -2.6), -2 + i * 4); S.extras = ['suit', 'woman90', 'suit']; S.look = 'golden'; S.lookX = { az: 130 }; }
      else { const y = plain(0xd0a020, 0.5, 0.3); for (const s of [-1, 1]) S.b.box(y, 0.2, 4, 0.2, s * 2.8, 0, L / 2 - 1, { rx: 0.3 }); S.b.box(y, 5.8, 0.2, 0.2, 0, 3.8, L / 2 + 0.2); S.put('rov', 1.8, 5, 0.5); S.put('crate', -2.2, 0, 0.2); S.put('case', -2.3, 3, 1.4); for (let i = 0; i < 4; i++) S.b.cyl(plain(0xd8c020, 0.4, 0.5), 0.1, 0.7, -2.9, 0, -1 + i * 0.25 - 1); }
    }
    S.spawn = { x: 0, z: S.bounds.z1 - 1.5, yaw: PI }; S.camMax = 5;
    island(S, -250, -400, 220, 70); island(S, 300, -500, 260, 110); island(S, 100, 500, 200, 50);
    if (S.look === 'fire') { S.emit('column', -250, 20, -300, 12); S.emit('column', -150, 10, -280, 10); S.emit('fire', -200, 5, -260, 15); S.lamp(-100, 30, -150, 0xff6020, 20000, 400); }
  },
  open(S) { // adrift
    S.look = S.v.look || 'tropic'; S.amb = 'sea'; S.lookX = { az: 40 };
    S.sea({ y: -0.25, size: 4000, amp: 0.12, color: 0x08304a, opacity: 1 });
    S.b.box('planks', 5, 0.3, 6, 0, -0.3, 0); for (const [x, z] of [[-2, -2.5], [2, -2.5], [-2, 2.5], [2, 2.5]]) S.b.put('wbarrel', x, -0.4, z, 0, 1, { rx: PI / 2 });
    S.put('liferaft', 6, -4, 0.5, { y: -0.3, abs: true, solid: false, tint: 0x6a6a58 });
    for (let i = 0; i < 12; i++) S.b.put(i % 3 ? 'crate' : 'wbarrel', S.r.range(-25, 25), -0.4, S.r.range(-30, -8), i, 1, { rx: 0.3 * i });
    S.emit('column', 100, 0, -400, 10);
    S.area(-2.2, 2.2, -2.7, 2.7); S.spawn = { x: 0, z: 2, yaw: PI }; S.spots = [{ x: -1, z: -0.5 }, { x: 1, z: -1.2 }, { x: 0, z: -2 }];
  },
  road(S) {
    const k = S.v.kind || 'tropic', tropic = k === 'tropic' || k === 'airfield';
    S.look = k === 'highway' ? 'golden' : k === 'quake' ? 'overcast' : 'tropic'; S.lookX = { az: k === 'highway' ? 60 : 110 }; S.amb = 'wind';
    const wide = k === 'airfield' ? 14 : 4.5;
    S.ground({ layers: tropic ? ['grass', 'dirt', 'rock'] : k === 'palouse' ? ['grass', 'dirt', 'rock'] : ['grass', 'dirt', 'cliff'], hills: k === 'palouse' ? 25 : 50, flat: 30, freq: k === 'palouse' ? 0.006 : 0.01, albedo: k === 'palouse' ? { grass: [0.3, 0.22, 0.08] } : k === 'highway' ? { grass: [0.2, 0.17, 0.07], cliff: [0.17, 0.15, 0.13] } : {},
      shape: (x, z, y, kk) => y * smooth((Math.abs(x) - wide - 4) / 30), splat: (x, z, h) => [Math.max(1 - smooth((Math.abs(x) - wide) / 3), k === 'tropic' || k === 'palouse' ? 0 : smooth((S.n.fbm(x * 0.03, z * 0.03, 3) - 0.5) * 4) * 0.8), k === 'highway' || k === 'quake' ? smooth((S.n.fbm(x * 0.02 + 9, z * 0.02, 3) - 0.52) * 5) * smooth((h - 8) / 10) : 0] });
    if (k !== 'tropic') S.b.box('asphalt', wide * 2, 0.06, 900, 0, -0.02, 0);
    if (k !== 'tropic') for (let z = -300; z < 200; z += 9) S.b.box(plain(k === 'airfield' ? 0xdddddd : 0xd8b040, 0.7), 0.15 * (k === 'airfield' ? 5 : 1), 0.02, 4, 0, 0.04, z);
    S.area(-14, 14, -18, 16); S.spawn = { x: 6, z: 12, yaw: PI };
    const off = (x, z) => Math.abs(x) > (k === 'airfield' ? 40 : 9);
    if (tropic) { S.trees('palm', 70, 10, 90, { ok: off, post: 0.3 }); S.trees('jungle', 80, 24, 120, { ok: off }); S.trees('banana', 50, 10, 40, { ok: off }); S.trees('bush', 100, 9, 50, { ok: off }); S.trees('farjungle', 350, 90, 350, { ok: off, s0: 1.8, s1: 3 }); }
    else if (k !== 'palouse') { S.trees('pine', 80, 20, 120, { ok: off }); S.trees('farpine', 200, 100, 350, { ok: off, s0: 1.2, s1: 2 }); S.trees('bush', 40, 8, 50, { ok: off }); }
    S.trees('grass', 400, 6, 35, { ok: (x, z) => Math.abs(x) > (k === 'palouse' ? 21 : wide + 1), shadow: false, tint: tropic ? undefined : 0xd8c080 });
    if (k === 'tropic') { S.put(S.era === 40 ? 'truck' : 'humvee', -2, -4, 0.1); S.put(S.era === 40 ? 'jeep' : 'truck', 2, -16, PI); S.hut(-16, -10, PI / 2); S.hut(18, 4, -PI / 2); }
    if (k === 'highway') { S.put('car90', 6.5, 2, PI, { tint: 0x7090ff }); S.put('car90', 6.5, -6, PI); S.put('truck', 7, -15, PI, { tint: 0xa0a0b0 }); for (let z = -200; z < 100; z += 40) { S.b.cyl('pine', 0.15, 9, -10, 0, z, { n: 6 }); S.b.box('pine', 2.4, 0.15, 0.15, -10, 8.4, z); } }
    if (k === 'quake') { ruin(S, 16, -4, -PI / 2, 10); S.put('rubblepile', 9, -8, 0, { s: 1.5 }); S.put('rubblepile', 10, 3, 1, { s: 1.3 }); S.put('sofa', 8, -2, -1.2); S.put('case', 7, 0, 0.4); S.put('car90', -2, 6, 0.2); S.put('shelf', 9.5, 6, 2); }
    if (k === 'palouse') {
      S.look = 'day'; S.b.box('asphalt', 40, 0.07, 30, 0, -0.02, 0); S.area(-18, 18, -13, 13);
      const ln = plain(0xe8e8e8, 0.7); S.b.box(ln, 30, 0.02, 0.12, 0, 0.05, 0); S.b.box(ln, 0.12, 0.02, 22, 0, 0.05, 0);
      S.house(0, -20, 0, 16, 10, 2, { wall: ['planks', { desat: 0.8, alb: 0.4 }], color: 0xe0d8c8, roof: 'slate', y: 0, shutters: 0x304030 });
      [['armchair', -8, -5], ['clock', 9, -7], ['sofa', -10, 5], ['desk40', 8, 6], ['trunk', 4, -4], ['rtable', -5, 8], ['globe', 12, 1], ['shelf', -13, -8]].forEach(([n, x, z], i) => S.put(n, x, z, i));
      S.trees('broad', 8, 24, 50, { ok: (x, z) => z < -15 || Math.abs(x) > 24 });
    }
    if (k === 'airfield') {
      S.look = S.v.night ? 'night' : 'smoke'; S.amb = S.v.night ? 'night' : 'battle'; S.area(-22, 22, -28, 24); S.spawn = { x: 0, z: 20, yaw: PI };
      S.put('dakota', -30, -10, 0.4, { y: 2.2, rx: -0.15, solid: false }); S.solid(-30, -10, 6, 18, 0.4); S.put('p38', 26, 10, -0.6, { y: 1.6, solid: false }); S.put('dakota', 40, -60, -0.5, { y: 2.2, rx: -0.15, far: true });
      S.put('jeep', 5, 6, 2.8); S.put('tent', 20, -14, -1.4); S.put('tower', -20, 18);
      if (S.v.night) for (let z = -28; z <= 24; z += 13) { S.lamp(-14, 3, z, 0xffd090, 40, 20); S.b.box(plain(0xffd090, 0.5, 0, 4), 0.3, 0.3, 0.3, -14, 0, z); }
      else { S.emit('column', 60, 0, -80, 6); S.emit('column', -70, 0, -120, 6); }
      cover(S, ['sandbags', 'mcrate', 'sandbags'], 12);
    }
  },
  garden(S) {
    S.look = 'golden'; S.lookX = { sunEl: 20, az: 60 }; S.amb = 'forest';
    S.ground({ layers: ['grass', 'gravel', 'mossrock'], hills: 30, flat: 30, bump: 0.1, splat: (x, z) => [Math.abs(x) < 2 || Math.hypot(x, z + 6) < 7 ? 1 : 0, 0] });
    S.area(-14, 14, -14, 14); S.spawn = { x: 0, z: 11, yaw: PI };
    S.put('obelisk', 0, -9); S.put('torii', 0, 4, 0, { solid: false }); S.post(-1.8, 4, 0.3); S.post(1.8, 4, 0.3);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { S.b.box('stone', 0.4, 1.2, 0.4, s * 3, 0, 10 - i * 2.5 + (i > 2 ? -6 : 0)); S.b.box(plain(0xffc070, 0.5, 0, 1.2), 0.3, 0.3, 0.3, s * 3, 1.2, 10 - i * 2.5 + (i > 2 ? -6 : 0)); S.b.box('stone', 0.7, 0.15, 0.7, s * 3, 1.5, 10 - i * 2.5 + (i > 2 ? -6 : 0));
      if (S.ornate) { const z = 10 - i * 2.5 + (i > 2 ? -6 : 0), x = s * 3; S.b.box('stone', 0.65, 0.25, 0.65, x, -0.05, z); S.b.box('stone', 0.55, 0.12, 0.55, x, 1.1, z); for (const a of [-1, 1]) for (const c of [-1, 1]) S.b.box('stone', 0.07, 0.3, 0.07, x + a * 0.16, 1.2, z + c * 0.16); S.b.add(new THREE.ConeGeometry(0.52, 0.3, 4).rotateY(PI / 4).translate(x, 1.8, z), 'stone'); S.b.cyl('stone', 0.07, 0.15, x, 1.9, z, { r2: 0.02, n: 6 }); } }
    S.trees('broad', 40, 16, 70); S.trees('bush', 50, 9, 30, { ok: x => Math.abs(x) > 5 }); S.trees('far', 150, 70, 300, { s0: 1.2, s1: 2 });
    S.props('rock', 8, 8, 20, { s0: 0.6, s1: 1.4, sink: 0.3, ok: x => Math.abs(x) > 6, post: 0.8 });
  },
  cemetery(S) {
    S.look = 'day'; S.lookX = { sat: 0.95, fog: 0.003, az: 120 }; S.amb = 'wind';
    S.ground({ layers: ['grass', 'gravel', 'rock'], hills: 10, flat: 60, bump: 0.1, splat: x => [Math.abs(x) < 1.8 ? 1 : 0, 0] });
    S.area(-14, 14, -14, 14); S.spawn = { x: 0, z: 12, yaw: PI };
    const l = []; for (let i = -20; i <= 20; i++) for (let j = -16; j < 8; j++) { const x = i * 2.6 + (i < 0 ? -1.5 : 1.5), z = j * 3; if (i === 0 || (Math.abs(x) < 6 && Math.abs(z + 3) < 4)) continue; l.push({ x, z, y: S.height(x, z) - 0.05 }); }
    S.add(instanced('headstone', l));
    S.b.box('dirt', 1.4, 0.05, 2.6, 4, 0, -3); S.solid(4, -3, 1.2, 2.4); S.put('coffin', 4, -3, 0, { y: 0.1, tint: 0x8a6a50 }); S.b.box(plain(0x8a2020, 0.9), 0.72, 0.02, 1.2, 4, 0.63, -3);
    S.put('headstone', 4, -4.6); S.trees('broad', 30, 30, 90, { ok: (x, z) => Math.abs(x) > 56 || z < -52 || z > 28 }); S.trees('palm', 12, 20, 60, { ok: x => Math.abs(x) > 55 }); S.trees('far', 120, 100, 300, { s0: 1, s1: 1.6 });
    S.extras = ['soldier', 'soldier', 'soldier'];
  },
  bluff(S) {
    S.look = 'golden'; S.lookX = { sunEl: 12, az: 45 }; S.amb = 'surf';
    S.ground({ layers: ['grass', 'sand', 'cliff'], hills: 10, flat: 30, bump: 0.1, shape: (x, z, y) => y - 25 * smooth((-z - 14) / 10) - Math.max(0, -z - 60) * 0.1, splat: (x, z, h) => [h < -20 ? 1 : Math.abs(z + 10) < 1.5 ? 1 : 0, 0] });
    S.sea({ y: -24, size: 4000, amp: 0.3, color: 0x10384a, opacity: 1 });
    S.area(-16, 16, -12, 10); S.spawn = { x: 0, z: 8, yaw: PI };
    for (let x = -40; x <= 40; x += 3) S.b.box('wood', 0.1, 1, 0.1, x, 0, -12.8); S.b.box('wood', 80, 0.08, 0.1, 0, 1, -12.8);
    S.far.box('planks', 14, 1, 300, 60, -18, -200); for (let z = -60; z > -340; z -= 12) for (const s of [-6, 6]) S.far.box('wood', 0.6, 8, 0.6, 60 + s, -26, z);
    const wheel = new THREE.TorusGeometry(14, 0.5, 6, 32); wheel.translate(60, 0, -260); S.far.add(wheel, plain(0xd8d0c0, 0.6));
    if (S.ornate) { const wm = plain(0xd8d0c0, 0.6);
      S.far.add(new THREE.TorusGeometry(10, 0.25, 4, 32).translate(60, 0, -260), wm);
      for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; S.far.box(wm, 0.2, 14, 0.2, 60, 0, -260, { rz: a }); S.far.box(plain([0xa03030, 0x305080, 0xc09030][i % 3], 0.6), 1.8, 1.8, 1.6, 60 - Math.sin(a) * 14, Math.cos(a) * 14 - 1.8, -260); }
      for (const s of [-1, 1]) for (const t of [-1, 1]) S.far.box(wm, 0.6, 19, 0.6, 60 + s * 7, -17, -260 + t * 2, { rz: s * 0.38 });
      S.b.box('wood', 80, 0.08, 0.08, 0, 0.5, -12.8); }
    const l = []; for (let x = -60; x < 60; x += 9) l.push({ x: x + S.r(), z: -6 + (x % 2) * 14 + 8, s: 1.3 }); S.add(grove('palm', l.filter(t => Math.abs(t.x) > 6)));
    for (const t of l) if (Math.abs(t.x) > 6) S.post(t.x, t.z, 0.4);
    S.put('bench', -4, -9, PI); S.put('bench', 8, -9, PI);
  },
  fortress(S) {
    S.look = 'smoke'; S.amb = 'battle'; S.lookX = { az: 120, vol: 0.0025, dust: 0.5 };
    S.sea({ y: -12, size: 4000, amp: 0.4, color: 0x14303a, opacity: 1 });
    const FORT = ['concrete', { desat: 0.8, alb: 0.14, macro: 0.6, seam: 4 }];
    S.b.prism(FORT, [[-16, -50], [16, -50], [18, 20], [0, 60], [-18, 20]], 16, 0, -8, 0, { rx: -PI / 2 });
    S.area(-13, 13, -30, 18); S.spawn = { x: 0, z: 14, yaw: PI };
    S.put('turret', 0, -38, PI, { tint: 0x706860 }); S.put('turret', 0, 30, 0, { tint: 0x706860 });
    for (let i = 0; i < 14; i++) { const x = S.r.range(-12, 12), z = S.r.range(-28, 10); if (Math.abs(x) < 3) continue; const len = S.r.range(3, 9), rx = S.r.range(-0.8, 0.8), rz = S.r.range(-0.8, 0.8);
      if (!S.ornate) S.b.cyl('rust', 0.08, len, x, 0, z, { rx, rz, n: 5 });
      else { // a twisted girder rooted in broken concrete
        const bar = ['rust', { color: 0x6a5040, desat: 0.5, alb: 0.08 }];
        S.b.push(x, -0.2, z, 0, rx * 0.8, rz * 0.8); S.b.box(bar, 0.3, len * 0.7, 0.04); for (const s of [-1, 1]) S.b.box(bar, 0.04, len * 0.7, 0.26, s * 0.15, 0, 0);
        S.b.push(0, len * 0.7 - 0.05, 0, 0, 0.5, 0.3); S.b.box(bar, 0.28, len * 0.3, 0.04); S.b.box(bar, 0.04, len * 0.3, 0.24, 0.14, 0, 0); S.b.pop(); S.b.pop();
        for (let j = 0; j < 5; j++) { const s = S.dr.range(0.3, 0.8); S.b.box(FORT, s * 1.3, s * 0.7, s, x + S.dr.range(-0.7, 0.7), -0.1, z + S.dr.range(-0.7, 0.7), { ry: S.dr() * 3, rx: S.dr.range(-0.4, 0.4), rz: S.dr.range(-0.4, 0.4) }); }
        for (let j = 0; j < 4; j++) S.b.cyl(bar, 0.02, S.dr.range(0.8, 1.8), x + S.dr.range(-0.5, 0.5), 0, z + S.dr.range(-0.5, 0.5), { rx: S.dr.range(-0.9, 0.9), rz: S.dr.range(-0.9, 0.9), n: 4 });
      }
      S.post(x, z, 0.3); }
    if (S.ornate) { // broken parapet around the rim
      const rim = [[-16, 50], [16, 50], [18, -20], [0, -60], [-18, -20]];
      rim.forEach(([x0, z0], i) => { const [x1, z1] = rim[(i + 1) % rim.length], L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
        for (let t = 0; t < L - 1; t += 3) { if (S.dr() < 0.3) continue; const k = (t + 1.5) / L, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k; S.b.box(FORT, 3, S.dr.range(0.4, 1.3), 0.7, x * 0.97, 0, z * 0.985, { ry }); } });
      S.b.cyl(FORT, 1.2, 0.25, 3, 0, -10, { n: 14, open: true });
    }
    for (let i = 0; i < 6; i++) S.put('rubblepile', S.r.range(-11, 11), S.r.range(-28, 5), i);
    S.b.cyl(plain(0x050505, 1), 0.8, 0.05, 3, 0, -10); S.emit('smoke', 3, 0, -10, 1.5); S.emit('column', -8, 0, -25, 4);
    S.put('warship', -200, -150, 0.5, { y: -12, abs: true, far: true }); S.put('warship', 220, -60, -0.3, { y: -12, abs: true, far: true });
    island(S, -500, -600, 300, 120);
  },
  command(S) { // MacArthur's hilltop house
    S.look = 'golden'; S.lookX = { az: 120 }; S.amb = 'jungle';
    S.ground({ layers: ['grass', 'dirt', 'rock'], hills: 5, flat: 20, shape: (x, z, y) => y - smooth((Math.hypot(x, z) - 25) / 80) * 50 });
    S.sea({ y: -45, size: 4000, amp: 0, color: 0x10384a, opacity: 1 });
    S.area(-14, 14, -10, 14); S.spawn = { x: 0, z: 11, yaw: PI };
    S.shed(0, -18, 0, 16, 8, 3.5, ['planks', { desat: 0.5, alb: 0.22 }], 'thatch', { color: 0xc8b898 }); S.b.box('floor', 18, 0.4, 4, 0, 0, -12.5);
    for (let x = -8; x <= 8; x += 4) S.b.cyl('wood', 0.12, 3.4, x, 0, -10.8); S.b.box('thatch', 18, 0.2, 4.5, 0, 3.4, -12.5);
    S.put('jeep', 9, 6, 2.5); S.put('table', -5, -6); S.on('papers', 'table', -5, -6); S.put('mapboard', 5, -8, -0.3); S.b.cyl(plain(0xdddddd, 0.4, 0.5), 0.06, 9, -10, 0, 4); S.b.box(plain(0xa02020, 0.9), 1.8, 1.1, 0.03, -9.05, 7.8, 4);
    S.trees('palm', 40, 15, 45, { post: 0.3 }); S.trees('jungle', 60, 28, 90); S.trees('bush', 40, 12, 25, { ok: x => Math.abs(x) > 10 });
    for (let i = 0; i < 5; i++) S.put('warship', -300 + i * 150, -500 - (i % 2) * 150, i, { y: -45, abs: true, far: true });
  },
  dig(S) { // the co-op excavation below Golgotha
    S.look = 'golden'; S.lookX = { az: 130, sunEl: 28, fog: 0.003, shadowR: 36, exposure: 0.9, contrast: 1.16 }; S.amb = 'jungle'; S.weather = 'motes';
    S.ground({ layers: ['forest', 'dirt', 'mossrock'], hills: 45, flat: 40, bump: 0.3, albedo: { dirt: [0.16, 0.12, 0.08], forest: [0.085, 0.09, 0.045], mossrock: [0.07, 0.1, 0.045] }, splat: (x, z) => [Math.max(1 - smooth((Math.hypot(x, z - 26) - 5) / 4), smooth((S.n.fbm(x * 0.06, z * 0.06) - 0.5) * 5)), 0] });
    S.area(-34, 34, -34, 32); S.spawn = { x: 0, z: 24, yaw: PI };
    const keep = [[-24, 14], [24, 12], [0, -6], [0, 26]], clear = (x, z) => keep.every(([a, b]) => Math.hypot(x - a, z - b) > 6);
    S.trees('jungle', 90, 40, 110, { post: 0.8 }); S.trees('under', 60, 36, 70); S.trees('palm', 30, 35, 60);
    S.trees('bush', 120, 30, 60, { ok: clear }); S.trees('fern', 260, 4, 40, { ok: clear, shadow: false, s0: 0.8, s1: 1.8 }); S.trees('grass', 400, 3, 36, { ok: clear, shadow: false });
    S.trees('farjungle', 260, 90, 320, { s0: 1.8, s1: 3 });
    if (S.ornate) { const l = []; for (let i = 0; i < density(160); i++) { const a = S.dr() * 6.283, d = S.dr.range(55, 130), x = Math.cos(a) * d, z = Math.sin(a) * d; l.push({ x, z, y: S.height(x, z) - 0.5, s: S.dr.range(1.4, 2.4) }); } S.add(grove('farjungle', l, { shadow: false })); }
    // the drop
    S.put('tent', -8, 31, 2.6); S.put('tent', 9, 31, -2.6); S.put('humvee', 13, 25, 2.2); S.put('generator', -5, 28, 0.5);
    S.b.box('planks', 4, 0.15, 3, 0, 0, 28.5); S.put('goldcrate', -1.2, 29, 0.2); S.put('goldcrate', 1.3, 29.2, -0.3);
    for (const [x, z] of keep.slice(0, 3)) { S.put('radiopost', x, z - 1.6, 0); S.put('table', x + 1.4, z - 1.6, 0); S.on('laptop', 'table', x + 1.4, z - 1.6, 0, 0, 0, { s: 0.65 }); S.lamp(x, 3, z, 0xffd090, 12, 10); }
    // mine entrance in the hillside
    if (S.ornate) { // a crag around the adit
      const g = new THREE.SphereGeometry(1, 40, 20, 0, PI * 2, 0, PI * 0.6), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 0.75 + S.n.fbm(x * 2.2 + 5, y * 2.5 + z * 1.7, 4) * 0.6; p.setXYZ(i, x * 20 * n, y * 17 * n, z * 9 * n - (z > 0 ? 3 * (1 - smooth((Math.abs(x * 20) - 4) / 6)) * (1 - smooth((y * 17 - 5) / 4)) : 0)); }
      g.computeVertexNormals(); g.translate(0, -1, -53); S.b.add(g, ['cliff', { color: 0xb0b0a0, desat: 0.7, alb: 0.13 }], { scale: 8 });
      S.b.box(['cliff', { color: 0xb0b0a0, desat: 0.7, alb: 0.13 }], 8, 7.5, 8, 0, -1, -47);
      for (const [x, y, s] of [[-5.5, -0.3, 3], [5.8, -0.3, 2.8], [-4.5, 4.5, 2.2], [4.3, 4.8, 2.4], [0, 6, 2.4], [-10, -0.5, 4], [11, -0.5, 4.5]]) S.b.put('rock', x, y, Math.abs(x) > 8 ? -45 : -44, x, s, { tint: 0x9a9a90 });
      for (const s of [-0.6, 0.6]) S.b.box(plain(0x4a4440, 0.5, 0.7), 0.08, 0.1, 9, s, 0.1, -38.5); for (let z = -42.5; z < -34; z += 0.9) S.b.box('pine', 1.8, 0.1, 0.25, 0, 0, z);
    } else S.b.box('rock', 30, 16, 10, 0, -2, -48);
    S.b.box(plain(0x050403, 1), 5, 4.5, 0.5, 0, 0, -42.9);
    for (const s of [-1, 1]) S.b.box('pine', 0.5, 5, 0.5, s * 2.7, 0, -42.6); S.b.box('pine', 6.4, 0.5, 0.6, 0, 4.6, -42.6);
    S.put('minecart', 3, -38, 0.3); S.put('tower', -22, -38, 0.4);
    S.props('rock', 30, 36, 60, { s0: 1, s1: 3.5, sink: 0.4 });
  },
  dive(S) {
    S.look = 'under'; S.amb = 'under'; S.weather = 'bubbles'; S.swim = true;
    S.ground({ layers: ['sand', 'coral', 'rock'], hills: 8, flat: 30, bump: 1, size: 300 });
    S.area(-30, 30, -30, 30); S.spawn = { x: 0, z: 24, yaw: PI };
    S.b.put('vmillion', 0, 2.5, -6, 1.2, 0.8, { rz: 0.35, rx: 0.08, tint: 0x8a9a80 }); S.solid(0, -6, 6, 50, 1.2);
    S.props('rock', 50, 8, 70, { s0: 1, s1: 4, sink: 0.5, ok: (x, z) => Math.hypot(x, z - 24) > 10 });
    const cc = [0x8a5a48, 0x9a7a50, 0x6a5a70, 0x8a8060];
    for (let i = 0; i < density(120); i++) { const a = S.r() * 6.28, d = S.r.range(6, 45), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x, z - 24) < 8) continue; const g = new THREE.IcosahedronGeometry(S.r.range(0.2, 0.7), 1); g.scale(1, S.r.range(0.5, 1.4), 1); g.translate(x, S.height(x, z), z); S.b.add(g, plain(cc[i % 4], 0.9), { cls: 5 }); }
    S.b.cyl(plain(0xd8d0a0, 0.8), 0.03, 60, 8, 0, 10, { n: 4 });
    shafts(S, 10, 0x80d0ff);
  },
};

function ruin(S, x, z, ry, w, far) {
  const r = S.r, b = far ? S.far : S.b, mat = r.pick(['stone', 'brick', 'stucco', 'fort']), k = r.range(0.45, 0.75);
  b.at(x, 0, z, ry, () => {
    const pts = [[-w / 2, -1]]; let h = r.range(4, 10);
    for (let i = 0; i <= 8; i++) { h = clamp(h + r.range(-2.5, 2.5), 1.5, 11); pts.push([-w / 2 + i * w / 8, h]); }
    pts.push([w / 2, -1]);
    const holes = []; for (let i = 0; i < 3; i++) for (let f = 0; f < 2; f++) { const cx = -w / 2 + (i + 0.5) * w / 3, y = 1 + f * 3.6, top = Math.min(...pts.slice(1 + i * 2 + 1, 4 + i * 2 + 1).map(p => p[1])); if (top > y + 2.6) holes.push([[cx - 0.7, y], [cx + 0.7, y], [cx + 0.7, y + 2], [cx - 0.7, y + 2]]); }
    b.prism(mat, pts, 0.6, 0, 0, 0, { holes, k });
    b.prism(mat, [[0, -1], [0, pts[1][1]], [3, pts[1][1] * 0.7], [6, 2], [8, -1]], 0.5, -w / 2, 0, 0, { ry: PI / 2, k: k * 0.8 });
    b.box('burnt', w, 1.5, 8, 0, -0.5, -4.5);
    for (let i = 0; i < 3; i++) b.box('burnt', 0.25, 0.25, 6, r.range(-3, 3), r.range(1, 4), -3, { rx: r.range(-0.6, 0.6), ry: r.range(-1, 1) });
    if (!far && S.ornate) for (let i = 1; i < 9; i++) { // loose courses along the broken top
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      for (let j = 0; j < 3; j++) { const t = (j + S.dr()) / 3, s = S.dr.range(0.25, 0.6); b.box(mat, s * 1.4, s, 0.62, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - s * 0.6, 0, { k, rz: S.dr.range(-0.3, 0.3), bevel: 0 }); }
      for (const hl of holes) if (i === 1) b.box(mat, 1.7, 0.2, 0.75, (hl[0][0] + hl[1][0]) / 2, hl[0][1] - 0.2, 0.05, { k });
    }
  });
  if (!far) S.solid(x - Math.sin(ry) * 4, z - Math.cos(ry) * 4, w, 8, ry);
}
function island(S, x, z, R, H) {
  const g = new THREE.SphereGeometry(1, 64, 20, 0, PI * 2, 0, PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), n = S.n.fbm(px * 3 + x, pz * 3 + z, 5); p.setXYZ(i, px * R * (0.8 + n * 0.5), py * py * H * (0.1 + n * 2.2) - 8, pz * R * 0.7 * (0.8 + n * 0.5)); }
  g.computeVertexNormals(); g.translate(x, 0, z); S.far.add(g, ['forest', { color: 0x6a9a48, desat: 1, alb: 0.16 }], { scale: 30, shade: p => 0.6 + 0.8 * S.n.fbm(p.x * 0.03, p.z * 0.03 + p.y * 0.05, 3) });
}
function searchlight(S, x, z) {
  const g = new THREE.CylinderGeometry(12, 1, 400, 16, 1, true); g.translate(0, 200, 0);
  const m = S.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x8090b0, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })));
  m.position.set(x, 0, z); m.userData.own = true; S.ticks.push(t => { m.rotation.z = Math.sin(t * 0.3 + x) * 0.5; m.rotation.x = Math.cos(t * 0.23 + x) * 0.3; });
}
export function shafts(S, n, color = 0xfff0d0, o = {}) {
  const mat = shaftMat(color, o.k || 0.06); S.shafted = true;
  for (let i = 0; i < n; i++) {
    const h = o.h || 40, m = S.add(new THREE.Mesh(new THREE.CylinderGeometry(o.r0 || 1, o.r1 || 4, h, 12, 1, true), mat));
    const p = o.at?.[i] || [S.r.range(-25, 25), h / 2, S.r.range(-25, 25)]; m.position.set(...p); m.rotation.z = o.tilt ?? 0.2; m.userData.own = i === 0; m.renderOrder = 5;
  }
}
