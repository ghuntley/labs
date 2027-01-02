// The second pass over every hall: mouldings, framed panels and cresting that break up
// plain outlines, decals of age and use, clusters of clutter, and the light and wear
// particular to each place.
import * as THREE from './three.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Per place: look overrides, clutter kits, floor and wall decals, and trim.
const LOOK = {
  ship: { age: [0.25, 0.7, 0, 0], grime: 0x70767e, bounce: 0x6a7488, rim: 0x80b0ff, rimK: 0.9, air: 0.00042, kits: [['pod', 'pod', 'case'], ['rack', 'pod'], ['crate', 'case', 'pod'], ['kiosk']], tint: [0x4a6a8a, 0x8a6a4a, 0x5a7a6a],
    floor: ['grime', 'steps', 'stain', 'hazard'], ring: [5.5, 9.5], n: 9 },
  palace: { age: [0.2, 0.5, 0, 0], grime: 0x9a8a78, bounce: 0xb09070, bounceK: 0.35, rim: 0xffd0a0, air: 0.00035, kits: [['urn', 'urn'], ['goblets', 'cushion'], ['candelabra', 'urn'], ['case', 'books', 'scrolls'], ['standard']], tint: [0x8a1a24, 0x1f3a6a, 0x2a5a4a],
    floor: ['grime', 'steps', 'crack2'], walls: ['drip', 'crack2'], ring: [6, 11], n: 10, trim: { mat: ['marble', 0xd8ccb8], accent: ['metal', 0xd8b060, { r: 0.6 }], base: 1.4, crest: 0xd8b060 } },
  hall: { age: [0.5, 0.7, 0, 0], grime: 0x8a7864, bounce: 0xa07850, bounceK: 0.4, rim: 0xc8d8ff, air: 0.00056, kits: [['books', 'scrolls', 'case'], ['chest', 'barrel'], ['goblets'], ['case', 'case', 'books'], ['amphora', 'sack']], tint: [0x4a5a6a, 0x6a3a2a, 0x3a5a4a],
    floor: ['grime', 'stain', 'steps', 'steps'], walls: ['drip', 'crack', 'crack2', 'stain'], ring: [5.8, 9.5], n: 10, trim: { mat: 'walnut', base: 2.4, panels: true } },
  marquee: { age: [0.45, 0.7, 0.25, 0], grime: 0x8a7a60, bounce: 0x8a8a50, rim: 0xfff0d0, air: 0.00028, halo: 0, kits: [['barrel', 'sack', 'chest'], ['cushion', 'cushion', 'goblets'], ['standard'], ['amphora', 'amphora', 'case'], ['bush', 'bush']], tint: [0x8a2a2a, 0x2a5a8a, 0xc8a040],
    floor: ['leaves', 'grime', 'steps', 'stain'], ring: [6, 12], n: 12 },
  complex: { age: [0.4, 0.8, 0, 0], grime: 0x6a6a78, bounce: 0x504868, rim: 0xff60a0, rimK: 1.1, air: 0.00052, halo: 0.012, kits: [['kiosk', 'kiosk'], ['rack', 'case'], ['rope'], ['case', 'pod']], tint: [0x40c0ff, 0xff4080, 0xffb040],
    floor: ['grime', 'stain', 'crack', 'steps', 'puddle'], ring: [5.6, 7.2], n: 10 },
  conference: { age: [0.3, 0.6, 0, 0], grime: 0x807870, bounce: 0x707888, rim: 0xffb080, air: 0.00049, kits: [['kiosk'], ['case', 'books'], ['goblets', 'case'], ['rope'], ['standard']], tint: [0x3a4a5a, 0x7a5a3a, 0x80b0e0],
    floor: ['grime', 'steps'], walls: ['drip', 'crack2'], ring: [5.8, 9], n: 9, trim: { mat: ['concrete', 0x9a968f], accent: ['metal', 0xb09060, { r: 0.6 }], base: 0 } },
  castle: { age: [0.8, 0.9, 0.1, 0.3], grime: 0x6e6254, bounce: 0x8a7058, rim: 0xffb070, rimK: 0.9, air: 0.00063, halo: 0.012, kits: [['barrel', 'barrel', 'sack'], ['chest', 'scrolls', 'books'], ['amphora', 'amphora', 'sack'], ['candelabra', 'chest'], ['standard']], tint: [0x7a1a1a, 0x2a2a34, 0x6a5a2a],
    floor: ['grime', 'crack', 'crack2', 'stain', 'moss', 'steps'], walls: ['drip', 'drip', 'crack', 'crack2', 'grime'], ring: [6, 10], n: 11, trim: { mat: ['blocks', 0xb0aaa0], base: 0, heavy: true } },
  prow: { age: [0.6, 0.8, 0.12, 0.15], grime: 0x7a7066, bounce: 0x9a8a78, rim: 0xffd8a8, air: 0.00056, halo: 0.0096, kits: [['urn', 'candelabra'], ['chest', 'case'], ['standard'], ['amphora', 'scrolls'], ['goblets']], tint: [0x6a1418, 0x2a2a30, 0x8a6a3a],
    floor: ['grime', 'crack', 'crack2', 'stain', 'steps'], ring: [5.3, 6.4], n: 8 },
  inferno: { age: [0.8, 0.9, 0, 0.7], grime: 0x4a3a30, bounce: 0xc06030, bounceK: 0.6, rim: 0xff7030, rimK: 0.9, air: 0.0005, halo: 0.008, kits: [['broken'], ['chest'], ['urn']], tint: [0x4a1410],
    floor: ['scorch', 'scorch', 'ash', 'crack', 'grime'], ring: [5.3, 6.4], n: 6 },
  ashes: { age: [1, 1, 0, 0.8], grime: 0x504a46, bounce: 0x707070, rim: 0xb0b0b8, air: 0.00035, kits: [['broken'], ['beam'], ['beam', 'broken'], ['amphora']], tint: [0x404040],
    floor: ['scorch', 'ash', 'ash', 'crack', 'crack2'], ring: [5.5, 14], n: 14 },
  tower: { age: [0.9, 0.9, 0.5, 0.2], grime: 0x6a645c, bounce: 0x806050, rim: 0x8098ff, rimK: 1.1, air: 0.00021, halo: 0.012, kits: [['barrel', 'sack'], ['chest', 'scrolls'], ['amphora', 'amphora']], tint: [0x5a1a1a],
    floor: ['moss', 'crack', 'grime', 'puddle', 'crack2'], ring: [0, 0], n: 4 },
};

// Profiles for mouldings: [out, up]
const CORNICE = (y, k = 1) => [[0, 0], [0.12, 0], [0.14, 0.03], [0.14, 0.12], [0.22, 0.16], [0.3, 0.3], [0.42, 0.38], [0.46, 0.42], [0.46, 0.55], [0.5, 0.58], [0.5, 0.7], [0, 0.7]].map(([o, h]) => [o * k, y + h * k]);
const SKIRT = (k = 1) => [[0.16, 0], [0.16, 0.3], [0.13, 0.34], [0.1, 0.34], [0.1, 0.42], [0.04, 0.5], [0, 0.52]].map(([o, h]) => [o * k, h * k]);
const COURSE = (y, k = 1) => [[0, 0], [0.1, 0.04], [0.16, 0.1], [0.18, 0.14], [0.18, 0.24], [0.15, 0.28], [0, 0.36]].map(([o, h]) => [o * k, y + h * k]);

/** Stretches of a wall between x0 and x1 that no opening crosses in the band y0..y1. */
function runs(R, y0, y1, pad = 0.5) {
  const cuts = R.holes.filter(([, hy, , hh]) => hy < y1 && hy + hh > y0).map(([c, , hw]) => [c - hw / 2 - pad, c + hw / 2 + pad]).sort((a, b) => a[0] - b[0]);
  const out = []; let x = -R.w / 2;
  for (const [a, b] of cuts) { if (a - x > 0.5) out.push([x, a]); x = Math.max(x, b); }
  if (R.w / 2 - x > 0.5) out.push([x, R.w / 2]);
  return out;
}
const onWall = (R, lx, lz = 0) => { const c = Math.cos(R.ry), s = Math.sin(R.ry); return [R.x + lx * c + lz * s, R.z - lx * s + lz * c]; };

function trim(S, T, rich) {
  const A = S.A, k = T.heavy ? 1.5 : 1;
  for (const R of S.rooms) {
    A.push(R.x, 0, R.z, R.ry);
    if (!T.base) for (const [a, b] of runs(R, 0, 1)) A.mould(T.mat, a, b, SKIRT(k * 1.3));
    else A.mould(T.accent || T.mat, -R.w / 2, R.w / 2, COURSE(T.base, 0.8).map(([o, y]) => [o + (T.panels ? 0.2 : 0.4) * (o > 0 ? 1 : 0), y]), false);
    for (const [a, b] of runs(R, R.H - 2.2, R.H - 1)) A.mould(T.mat, a, b, CORNICE(R.H - 1.2 - 0.7 * k * 1.4, k * 1.4));
    if (rich) for (const [a, b] of runs(R, R.H - 2.6, R.H - 2)) for (let x = a + 0.4; x < b - 0.3; x += T.heavy ? 1.6 : 0.6) { // dentils or corbels under the cornice
      if (T.heavy) A.box(T.mat, x, R.H - 1.2 - 0.7 * k * 1.4 - 0.5, 0.2, 0.4, 0.5, 0.4, 'nt', { bev: 0.04 });
      else A.box(T.mat, x, R.H - 1.2 - 0.7 * k * 1.4 - 0.16, 0.1, 0.25, 0.16, 0.2, 'ntB', { bev: 0.02 });
    }
    for (const [a, b] of runs(R, 4.2, 4.8)) if (T.heavy || !T.base) A.mould(T.mat, a, b, COURSE(4.2, k));
    if (T.panels && rich) A.panels(['walnut', 0xc0a890], -R.w / 2 + 0.5, R.w / 2 - 0.5, 0.25, T.base - 0.1, Math.round(R.w / 1.8), { z: 0.2, out: 0.05 });
    if (!T.panels && !T.heavy && rich) for (const [a, b] of runs(R, T.base + 0.6, T.base + 3.4, 0.8)) { const n = Math.floor((b - a) / 3.2); if (n > 0) A.panels(T.mat, a + 0.3, b - 0.3, T.base + 0.7, T.base + 3.3, n, { frame: 0.12, out: 0.08 }); }
    // surrounds, sills and keystones for every opening
    for (const [c, y, w, h] of R.holes) {
      const f = T.heavy ? 0.45 : 0.28, o = T.heavy ? 0.3 : 0.16, bv = { bev: 0.03 };
      for (const sx of [-1, 1]) A.box(T.mat, c + sx * (w / 2 + f / 2), y, o / 2, f, h, o, 'n', bv);
      A.box(T.mat, c, y + h, o / 2, w + f * 2, f * 1.2, o, 'nB', bv);
      A.box(T.mat, c, y + h + f * 1.2, o * 0.8, w + f * 2 + 0.4, 0.16, o * 1.6, 'nB', bv);
      A.box(T.mat, c, y - 0.22, o, w + f * 2 + 0.5, 0.22, o * 2, 'nB', bv);
      A.box(T.accent || T.mat, c, y + h - 0.1, o * 0.8, f * 1.5, f * 1.2 + 0.45, o * 1.6, 'nB', bv);
      if (rich) for (const sx of [-1, 1]) { const [x, z] = onWall(R, c + sx * (w / 2), 0); S.put('corbel', x, y - 0.22, z, R.ry, T.heavy ? 0.8 : 0.45, T.heavy ? 0x8a8680 : T.panels ? 0x5a3824 : 0xc8c0b4); }
      if (T.crest) { const [x, z] = onWall(R, c, 0.15); S.put('finial', x, y + h + f * 1.2 + 0.35, z, 0, 0.8, T.crest); }
    }
    A.pop();
  }
}

function scatter(S, L, r0, r1, n, arc = [0, Math.PI * 2]) {
  const r = S.cr; let placed = 0;
  for (let tries = 0; tries < n * 8 && placed < n; tries++) {
    const a = arc[0] + r() * (arc[1] - arc[0]), d = r0 + r() * (r1 - r0), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (S.id !== 'tower' && Math.abs(x) < 6 && z > S.R && z < S.R + 11) continue; // where conversations are staged
    if (!S.clear(x, z, 1)) continue;
    const kit = r.pick(L.kits), tint = r.pick(L.tint); placed++;
    kit.forEach((k, i) => {
      const b = r() * 6.283, o = i ? 0.9 + r() * 0.6 : 0, px = x + Math.cos(b) * o, pz = z + Math.sin(b) * o;
      if (i && !S.clear(px, pz, 0.3)) return;
      const facing = /^(kiosk|rack|rope|chest|standard)$/.test(k);
      S.put(k, px, 0, pz, facing ? S.face(px, pz) + (r() - 0.5) * 0.5 : r() * 6.283, k === 'crate' ? 0.7 : 0.9 + r() * 0.25, tint);
    });
    if (r() < 0.5) S.put('cards', x - Math.cos(a) * 1.3, 0, z - Math.sin(a) * 1.3, r() * 6.283, 1.6);
  }
}

export function dress(S, id) {
  const L = LOOK[id] || LOOK.hall, r = S.cr, A = S.A, D = S.D, R = S.R, amt = S.q.clutter ?? 1, rich = !!S.q.detail;
  const { kits, tint, floor, walls, ring, n, trim: T, ...look } = L;

  if (T) trim(S, T, rich);

  // ---- particular business of each hall
  if (id === 'ship') {
    const W = R + 11;
    A.shell(['metal', 0x6a7078], [[W - 0.5, 0], [W - 0.5, 0.5], [W - 0.45, 0.55], [W - 0.2, 0.6], [W - 0.2, 0.75], [W, 0.8]], { seg: 64 });
    A.shell(['metal', 0x6a7078], [[W, 2.62], [W - 0.45, 2.66], [W - 0.5, 2.72], [W - 0.5, 2.84], [W, 2.86]], { seg: 64 });
    for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; if (Math.abs(Math.atan2(Math.sin(a - Math.PI * 1.5), Math.cos(a - Math.PI * 1.5))) < 0.9) continue; A.push(Math.cos(a) * (W - 0.1), 0, Math.sin(a) * (W - 0.1), S.face(Math.cos(a), Math.sin(a))); A.box(['metal', 0x808890], 0, 0.9, 0.05, 2.6, 1.5, 0.1, 'nB'); A.box(['metal', 0xa0a8b0], 0, 1.1, 0.12, 2.2, 1.1, 0.06, 'nB'); A.pop(); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.2; D.floor('grate', Math.cos(a) * (R + 6.5), Math.sin(a) * (R + 6.5), 2.4, -a); D.floor('sigil', Math.cos(a + 0.4) * (R + 4.6), Math.sin(a + 0.4) * (R + 4.6), 1.6, -a, { a: 0.5, tint: 0x90c0ff }); }
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; S.shaft(V3(Math.cos(a) * R * 0.8, 14, Math.sin(a) * R * 0.8), V3(Math.cos(a) * R * 0.4, 0, Math.sin(a) * R * 0.4), 1.5, 4, 0xcfe0ff, 0.035, 1); }
  }
  if (id === 'palace') {
    const W = R + 14, Dp = R + 18;
    for (let z = -Dp + 10; z <= Dp - 6; z += 16) for (const sx of [-1, 1]) if (S.clear(sx * (W - 2), z, 0.8)) S.put('statue', sx * (W - 2), 0, z, -sx * Math.PI / 2, 1.3);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; if (Math.abs(Math.cos(a)) > 0.5) D.floor('rosette', Math.cos(a) * (R + 4), Math.sin(a) * (R + 4), 3.4, a); }
    for (const z of [-Dp + 4, Dp - 4]) for (let x = -W + 6; x <= W - 6; x += 8) if (Math.abs(x) > 6 && S.clear(x, z, 0.8)) S.put('urn', x, 0, z, 0, 1.8, 0x2a4a7a);
    for (const Rm of S.rooms) if (Rm.i === 3) for (const [c, y, w, h] of Rm.holes) { const [x, z] = onWall(Rm, c, 0.5); S.shaft(V3(x, y + h / 2, z), V3(x + 16, 0, z - 6), w / 2, w, 0xffd9a0, 0.06); }
    for (const sx of [-1, 1]) A.box(['metal', 0xd8b060, { r: 0.6 }], sx * 3.05, 0, (R + 2 + Dp) / 2, 0.1, 0.03, Dp - R - 2);
  }
  if (id === 'hall' || id === 'castle') {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.5; D.floor(id === 'hall' ? 'sigil' : 'rosette', Math.cos(a) * (R + 3.6), Math.sin(a) * (R + 3.6), 2.6, a, { a: 0.55 }); }
  }
  if (id === 'castle') {
    // buttress plinths, a crenellated gallery line and hanging lanterns
    for (const [k, list] of Object.entries(S.sets)) if (k === 'pillar') for (const p of list) { A.box('blocks', p.x, 0, p.z, 2.5, 0.35, 2.5); A.box('blocks', p.x, 10.4, p.z, 2.3, 0.4, 2.3, 'B'); S.put('finial', p.x, 10.8, p.z, 0, 1.6, 0x7a7670); }
    for (const Rm of S.rooms) { A.push(Rm.x, 0, Rm.z, Rm.ry); for (let x = -Rm.w / 2 + 1; x < Rm.w / 2 - 1; x += 2) A.box('blocks', x, Rm.H - 0.2, 0.3, 1.1, 0.9, 0.6, 'n'); A.pop(); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; S.put('lantern', Math.cos(a) * (R + 2), 13, Math.sin(a) * (R + 2), a, 1.8); }
  }
  if (id === 'marquee') {
    const W = R + 14;
    for (const p of (S.sets.lamp || [])) { const x = p.x / 1.04, z = p.z / 1.04; A.box('walnut', x, 0, z, 0.9, 0.5, 0.9); A.box('walnut', x, 3, z, 0.7, 0.2, 0.7, 'B'); A.box(['metal', 0xc8a050], x, 6, z, 0.62, 0.15, 0.62, 'B'); S.put('lantern', x * 0.93, 6.5, z * 0.93, 0, 1.5); }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, x = Math.cos(a) * W, z = Math.sin(a) * W; A.box('blocks', x, 0, z, 0.7, 0.4, 0.7); S.put('finial', x, 6.2, z, 0, 1, 0xc8a040); }
    // scalloped valance
    if (rich) for (let i = 0; i < 96; i++) { const a = (i / 96) * 6.283; A.push(Math.cos(a) * (W + 1), 5.2, Math.sin(a) * (W + 1), S.face(Math.cos(a), Math.sin(a))); const w = (6.283 * (W + 1)) / 96; A.quad(['linen', (i / 6 | 0) % 2 ? 0x8a2a2a : 0xf0e6d0, { side: THREE.DoubleSide }], [-0.02, -0.5, 0], [0.02, -0.5, 0], [w / 2, 0, 0], [-w / 2, 0, 0], [[0.5, 0], [0.52, 0], [1, 0.3], [0, 0.3]]); A.pop(); }
    for (let i = 0; i < 160 * amt; i++) { const a = r() * 6.283, d = W + 1.5 + r() * r() * 40; S.put(r() < 0.15 ? 'bush' : 'tuft', Math.cos(a) * d, -0.05, Math.sin(a) * d, r() * 6, 1 + r()); }
    for (let i = 0; i < 30 * amt; i++) { const a = r() * 6.283, d = W + 3 + r() * 30; S.put('crag', Math.cos(a) * d, -0.05, Math.sin(a) * d, r() * 6, 2 + r() * 3, 0x8a8478); }
    for (let i = 0; i < 5; i++) { const a = 0.2 + i * 0.3; S.shaft(V3(Math.cos(a) * W, 5, Math.sin(a) * W), V3(Math.cos(a) * W - 9, 0, Math.sin(a) * W - 7), 2.5, 3.5, 0xfff0d0, 0.04, 1); }
  }
  if (id === 'conference') {
    const W = R + 12;
    for (const sx of [-1, 1]) {
      A.box(['metal', 0xb09060, { r: 0.6 }], sx * (W - 6.03), 4.15, 0, 0.06, 0.2, W * 2, 'B');
      for (let z = -W + 6; z < W; z += 12) { A.box(['concrete', 0x8a8680], sx * (W - 5.6), 0, z, 1, 0.4, 1); A.box(['concrete', 0x8a8680], sx * (W - 5.6), 3.7, z, 1, 0.3, 1, 'B'); }
    }
    const Rm = S.rooms[0]; for (const [c, y, w, h] of Rm.holes) { const [x, z] = onWall(Rm, c, 0.5); S.shaft(V3(x, y + h * 0.6, z), V3(x + 8, 0, z + 16), w / 2, w * 0.8, 0xffb080, 0.05); }
  }
  // cresting and a plinth course around tiered bowls
  for (const b of S.bowls) {
    const stone = id !== 'complex';
    A.shell(b.mat, [[b.r0 - 0.25, 0], [b.r0 - 0.25, 0.22], [b.r0 - 0.2, 0.27], [b.r0, 0.3]], { seg: b.seg, a0: b.a0, a1: b.a1 });
    A.shell(b.mat, [[b.r, b.h + 1.2], [b.r - 0.3, b.h + 1.35], [b.r - 0.4, b.h + 1.45], [b.r - 0.4, b.h + 1.7], [b.r, b.h + 1.8]], { seg: b.seg, a0: b.a0, a1: b.a1 });
    const cnt = Math.floor(((b.a1 - b.a0) * b.r) / (rich ? 2.2 : 4.4));
    for (let i = 0; i < cnt; i++) {
      const a = b.a0 + ((i + 0.5) / cnt) * (b.a1 - b.a0), x = Math.cos(a) * (b.r - 0.25), z = Math.sin(a) * (b.r - 0.25);
      if (id === 'ashes' && r() < 0.5) continue;
      if (stone) { A.push(x, b.h + 1.75, z, -a); A.box(b.mat, 0, 0, 0, 0.4, 0.7, 1.1); A.pop(); if (i % 4 === 0) S.put('finial', x, b.h + 2.45, z, 0, 1.2, id === 'ashes' ? 0x3a3836 : 0x9a968e); }
      else { A.push(x, b.h + 1.8, z, -a); A.box(['metal', 0x50545c], 0, 0, 0, 0.3, 3 + (i % 3), 0.5, 'e'); A.pop(); }
      if (i % 3 === 1) D.wall(r.pick(id === 'ashes' || id === 'inferno' ? ['scorch', 'drip', 'crack'] : ['drip', 'crack', 'grime', 'crack2']), Math.cos(a) * (b.r - 0.05), b.h + 5 + r() * 4, Math.sin(a) * (b.r - 0.05), S.face(x, z), 3, 5, { a: 0.7 });
    }
    if (id === 'prow' || id === 'inferno') for (let i = 0; i < 6; i++) { const a = b.a0 + 0.3 + (i / 5) * (b.a1 - b.a0 - 0.6), x = Math.cos(a) * (b.r - 2), z = Math.sin(a) * (b.r - 2), ry = S.face(x, z); for (const o of [-3, 0, 3]) S.put('corbel', x + Math.cos(ry) * o - Math.sin(ry) * 2, 13, z - Math.sin(ry) * o - Math.cos(ry) * 2, ry, 2.2, 0x8a8a8e); }
    for (let i = 0; i < 10; i++) { const a = b.a0 + r() * (b.a1 - b.a0); D.wall('grime', Math.cos(a) * (b.r0 - 0.27), 0.3, Math.sin(a) * (b.r0 - 0.27), S.face(Math.cos(a), Math.sin(a)), 2.5, 0.6, { a: 0.6 }); }
  }
  if (id === 'prow' || id === 'inferno') for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; D.floor(i % 2 ? 'rosette' : 'sigil', Math.cos(a) * (R + 2.8), Math.sin(a) * (R + 2.8), 2.4, -a, { a: 0.6 }); }
  if (id === 'complex') for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; D.floor(i % 2 ? 'grate' : 'sigil', Math.cos(a) * (R + 3.4), Math.sin(a) * (R + 3.4), 2.2, -a, { a: 0.7, tint: i % 2 ? 0xffffff : 0x80c0ff }); }
  if (id === 'ashes') {
    // broken teeth along the ruined wall head and fallen masonry
    const W = S.bowls[0].r;
    for (let i = 0; i < 70 * Math.max(0.5, amt); i++) { const a = r() * 6.283, h = 1 + r() * 5; A.push(Math.cos(a) * W, 0, Math.sin(a) * W, -a + (r() - 0.5) * 0.3); A.box(['blocks', 0x403c3a], -r() * 2, 0, 0, 1 + r() * 1.5, h, 1 + r() * 2); A.pop(); }
  }
  if (id === 'tower') {
    A.shell('blocks', [[8.8, 0], [8.8, 0.2], [9, 0.3]], { seg: 40 });
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; A.push(Math.cos(a) * 9.3, 2, Math.sin(a) * 9.3, -a); A.box('blocks', 0, 0, 0, 0.75, 0.15, 1.65, 'B', { bev: 0.03 }); A.pop(); }
    A.push(5, 0, 6);
    A.shell('blocks', [[3.6, 11], [3.8, 11.1], [3.8, 11.4], [3.5, 11.5], [3, 11.5]], { seg: 20, out: true });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; A.push(Math.cos(a) * 3.4, 11.5, Math.sin(a) * 3.4, -a); A.box('blocks', 0, 0, 0, 0.5, 1, 1.1); A.pop(); }
    A.pop();
    for (let i = 0; i < 14; i++) { const a = r() * 6.283, d = 2 + r() * 6; D.floor(r.pick(floor), Math.cos(a) * d, Math.sin(a) * d, 1.5 + r() * 2.5, r() * 6, { a: 0.8 }); }
    D.floor('scorch', -5, 3, 3, 0, { a: 0.8 });
    for (let i = 0; i < 24 * amt; i++) { const a = r() * 6.283; S.put('tuft', Math.cos(a) * 8.6, 0, Math.sin(a) * 8.6, r() * 6, 0.8 + r() * 0.6); }
    scatter(S, L, 6.5, 7.8, n, [2.2, 4.4]);
    return look;
  }

  // the Adjudicator's lectern
  if (!['ship', 'palace', 'ashes', 'inferno'].includes(id)) for (const a of [0.3, 2.8, 3.6, 5.8, 1.0]) { const x = Math.cos(a) * (R + 4.6), z = Math.sin(a) * (R + 4.6); if (S.clear(x, z, 0.8)) { S.put('lectern', x, 0, z, S.face(x, z) + Math.PI, 1.1, L.tint[0]); break; } }

  // ---- clutter in the margin beyond where players walk
  const lim = S.rooms.length ? Math.min(...S.rooms.map(m => Math.hypot(m.x, m.z))) - 1.5 : 1e9;
  scatter(S, L, R + ring[0], Math.max(R + ring[0] + 0.5, Math.min(R + ring[1], lim)), Math.round(n * (0.5 + amt * 0.5) * (R / 14 + 0.3)));

  // ---- wear on floors and walls
  const reach = S.bowls[0] ? S.bowls[0].r0 - 0.5 : Math.min(R + 10, lim);
  for (let i = 0; i < 34 * (0.4 + amt * 0.6); i++) {
    const a = r() * 6.283, d = R + 1.2 + r() * Math.max(1, reach - R - 1.2), k = r.pick(floor);
    D.floor(k, Math.cos(a) * d, Math.sin(a) * d, 1.5 + r() * 3, k === 'steps' ? -a : r() * 6.283, { a: (0.35 + 0.5 * L.age[0]) * (0.6 + r() * 0.4), y: 0.02 });
  }
  for (const p of S.sets.brazier || []) D.floor('scorch', p.x, p.z, 3.2, r() * 6, { a: 0.7, y: 0.022 });
  if (walls) for (const Rm of S.rooms) {
    for (const [c, y, w] of Rm.holes) if (y > 2) { const [x, z] = onWall(Rm, c + (r() - 0.5) * w * 0.4); D.wall('drip', x, y - 1.6, z, Rm.ry, w * 1.1, 3, { a: 0.3 + 0.6 * L.age[0] }); }
    for (let i = 0; i < (Rm.w / 9) * (0.4 + amt * 0.6); i++) {
      const lx = (r() - 0.5) * (Rm.w - 4), y = (T?.base || 0) + 1.5 + r() * (Rm.H - 5), s = 2 + r() * 3;
      if (Rm.holes.some(([c, hy, hw, hh]) => Math.abs(lx - c) < hw / 2 + s / 2 && y > hy - s / 2 && y < hy + hh + s / 2)) continue;
      const [x, z] = onWall(Rm, lx, 0.1 * (T && !T.heavy && !T.panels ? 1 : 0)); D.wall(r.pick(walls), x, y, z, Rm.ry, s, s, { a: 0.2 + 0.5 * L.age[0] });
    }
  }
  return look;
}
