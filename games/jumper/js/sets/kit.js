// Shared pieces for building places.
import { fbm, noise, smooth, clamp } from '../util.js';
export { fbm, noise, smooth, clamp };

export const PI = Math.PI, L90 = PI / 2;
export const SETS = {};
export const def = (id, o, build) => { SETS[id] = { o, build }; };

// Rolling country behind the lane.
export const rolling = (amp = 20, seed = 1, scale = 0.006, rise = 0) => (x, d, base) => base + (fbm(x * scale + 7, d * scale, seed) - 0.35) * amp * Math.min(1, d / 150) + d * rise;
export const trees = (L, list, n, x0, x1, z0 = -12, z1 = -90, o) => L.scatter(list, n, x0, x1, z1, z0, { s0: 0.8, s1: 1.3, sink: 0.2, ...o });

// A row of buildings behind the pavement.
export function frontage(L, x0, x1, list, z = -11, gap = 0) {
  const W = { store1: 9, store2: 10, store3: 8, store4: 9, cinema: 14, tenement1: 12, tenement2: 14, tenement3: 10, tenement4: 13, brownstone: 19.5, apartments: 20, house1: 14, house2: 16, house3: 15, ranch: 18 };
  const D = { cinema: 6, brownstone: 5, house1: 4, house2: 4, house3: 4, ranch: 4.5 };
  let x = x0, i = 0;
  while (x < x1) {
    const m = list[i++ % list.length], w = W[m] || 10, d = D[m] || (m.startsWith('store') ? 5 : 6);
    L.put(m, x + w / 2, 0, z - d); x += w + gap;
  }
}
export function lamps(L, x0, x1, step = 16, z = 1.8, m = 'streetLamp') {
  for (let x = x0; x <= x1; x += step) {
    L.put(m, x, 0, z, { ry: m === 'streetLamp' ? -L90 : 0 });
    L.lights.push({ x, y: m === 'streetLamp' ? 4.2 : 3.4, z: m === 'streetLamp' ? z + 1.2 : z, c: 0xffb870, i: 14, range: 16, night: true });
  }
}
export function traffic(L, n = 4, z = 5.5, list = ['sedan', 'taxi', 'sedan2', 'van', 'sedan3', 'taxi']) {
  for (let i = 0; i < n; i++) L.mover(list[i % list.length], { x: i * 47, y: -0.15, z: i % 2 ? z + 3.6 : z, v: i % 2 ? -9 - i : 8 + i, span: 220, cx: (L.x0 + L.x1) / 2 });
}
export function parked(L, xs, z = 3.6, list = ['sedan', 'sedan2', 'wagon', 'sedan3']) { xs.forEach((x, i) => L.put(list[i % list.length], x, -0.15, z)); }
export function skyline(L, y = 0, z = -500, o = {}) {
  L.put('skyline', -120, y - 10, z); L.put('skyline2', 260, y - 10, z + 80); L.put('midrise', -380, y - 10, z + 150); L.put('skyline2', 40, y - 10, z - 250, { s: 1.3 });
  if (o.empire !== false) L.put('empire', o.ex ?? 150, y - 10, z - 120);
  if (o.spire !== false) L.put('spire', (o.ex ?? 150) - 260, y - 10, z - 60, { s: 0.9 });
  if (o.more) { L.put('midrise', 500, y - 10, z + 100); L.put('skyline', -500, y - 10, z - 100, { ry: 1 }); }
}
export function strollers(L, n, x0, x1, z = -2.5, y = 0) { for (let i = 0; i < n; i++) L.folk(L.r.range(x0, x1), y, z - L.r() * 1.5, { walk: [x0, x1] }); }
export function gather(L, n, x0, x1, y = 0, z = -2, o = {}) { for (let i = 0; i < n; i++) L.folk(x0 + (x1 - x0) * (i + L.r() * 0.8) / n, y, z - L.r() * 0.8, o); }

// Furnishing shorthands. Seats face the camera a little turned.
export const seat = (L, n, x, y, m = 'chair', face = 1, z = -0.9) => { L.put(m, x, y, z, { ry: face * 1.2 }); return L.mark(n, x, y, { seat: 0.45, z, face }); };
export const sofa = (L, n, x, y, m = 'sofa', z = -2.4) => { L.put(m, x, y, z); return L.mark(n, x, y, { seat: 0.42, z: z + 0.1, face: 0 }); };
export const bedAt = (L, n, x, y, m = 'bed', z = -1.9) => { L.put(m, x, y, z, { ry: L90 }); return L.mark(n, x, y, { bed: 0.55, z, face: -1 }); };
export const onTable = (L, x, y, z, items, m = 'sideTable', h = 0.55) => { L.put(m, x, y, z); items.forEach((it, i) => L.put(it, x + (i - (items.length - 1) / 2) * 0.25, y + h, z, { ry: 0.3 })); };
export const shelfRow = (L, x0, x1, y, z = -2.95, m = 'bookcase') => { for (let x = x0; x <= x1; x += 1.08) L.put(m, x, y, z); };
export const pics = (L, xs, y, z = -3.17) => xs.forEach((x, i) => L.put('frame', x, y + 1.4 + (i % 2) * 0.1, z, { s: 0.8 + (i % 3) * 0.2 }));
export const doorAt = (L, n, x, y, z = -3.15, m = 'door') => { L.put(m, x, y, z); return L.mark(n, x, y); };
// A solid block of building under or beside rooms.
export const mass = (L, x0, x1, y0, y1, m = 'brick', c) => { L.box(m, x0, y0, -9, x1, y1, -3.4, c); L.box('plain', x0, y0, -3.4, x1, y1, 1.3, 0x1c1a18); };
// Earth under a cutaway.
export const earth = (L, x0 = -200, x1 = 200, y = -0.3) => L.box('plain', x0, y - 40, -3.4, x1, y, 1.3, 0x141210);

// Layered rock wall behind the lane.
export function rockWall(L, x0, x1, y0, y1, z, o = {}) {
  const s = o.seed || 3, amp = o.amp ?? 2.5;
  L.rock(o.m || 'cliff', x0, x1, y0, y1, (x, y) => {
    const n = fbm(x * 0.08, y * 0.12, s, 4), band = Math.sin(y * 0.9 + n * 4) * 0.25;
    const top = o.top ? o.top(x) : y1, yy = Math.min(y, top);
    const lean = o.lean ? o.lean(x, yy) : 0;
    return [x, yy, z + (n - 0.5) * amp * 2 + band + lean - (y > top ? (y - top) * 3 : 0), 0.6 + n * 0.6];
  }, { step: o.step || 1.2, c: o.c ?? 0xe0c0a8 });
}
// A walkable ledge of rock jutting from the wall behind.
export function ledge(L, x0, x1, y, o = {}) {
  const d = o.d ?? 4, z0 = o.z0 ?? -8, z1 = o.z1 ?? 1.4, w = x1 - x0, dd = z1 - z0, cx = (x0 + x1) / 2;
  L.rock(o.m || 'cliff', 0, w + 2 * dd, y - d, y, (u, yy) => {
    const k = (y - yy) / d, n = fbm(u * 0.4 + x0, yy * 0.5, 4, 3) - 0.5, inn = k * k * Math.min(w * 0.4, 3) - n * 1.2 * Math.min(1, k * 4);
    let px, pz;
    if (u < dd) { px = x0 + inn; pz = z0 + u; } else if (u < dd + w) { px = cx + (x0 + u - dd - cx) * (1 - inn * 2 / w); pz = z1 - inn; } else { px = x1 - inn; pz = z1 - (u - dd - w); }
    return [px, yy, pz, 0.9 - k * 0.5];
  }, { step: 0.7, c: o.c ?? 0xe8c8b0 });
  L.box('desert', x0, y - 0.2, z0, x1, y, z1, 0xe0c8b0);
  L.put('boulderB', x0 + 0.8, y - 0.1, -2.5, { ry: x0, s: 0.9 });
  return L.floor(x0, x1, y, { thick: d * 0.7, surf: 'dirt', kind: 'ledge' });
}

// A platform standing out from a wall: fire escape, balcony or awning roof.
export function perch(L, x0, x1, y, o = {}) {
  const z0 = o.z0 ?? -4, z1 = o.z1 ?? 0.8, m = o.m || 'steel', c = o.c ?? 0x2a2c30;
  L.box(m, x0, y - 0.12, z0, x1, y, z1, c);
  if (o.rail !== false) {
    L.box('steel', x0, y + 1, z0, x1, y + 1.05, z0 + 0.05, 0x2a2c30);
    for (let x = x0; x <= x1 + 0.01; x += 0.5) L.box('steel', x - 0.015, y, z0, x + 0.015, y + 1, z0 + 0.03, 0x2a2c30);
    for (const x of [x0, x1]) L.box('steel', x - 0.02, y + 1, z0, x + 0.02, y + 1.05, z1, 0x2a2c30);
  }
  if (o.posts) for (const x of [x0 + 0.1, x1 - 0.1]) L.box(m, x - 0.08, o.base || 0, z0 + 0.2, x + 0.08, y, z0 + 0.36, c);
  L.perches.push({ x: (x0 + x1) / 2, y });
  return L.floor(x0, x1, y, { thick: 0.15, solid: !!o.solid, kind: 'perch', nospot: !o.spot });
}
// A rooftop the player can stand on, with the building behind.
export function rooftop(L, x0, x1, y, o = {}) {
  const y0 = o.y0 || 0, d = o.d ?? 14, z = 1.2;
  L.front(x0, x1, y - y0 - 0.3, o.m || 'brick', { z, y: y0, c: o.c, d, base: o.base ?? 1.2, lit: o.lit });
  L.box(o.top || 'slab', x0 - 0.1, y - 0.3, z - d, x1 + 0.1, y, z + 0.1, o.tc);
  L.box(o.m || 'brick', x0, y, -3.2, x1, y + 0.8, -2.9, o.c);
  if (y - y0 > 1 && o.wall !== false) { L.wall(x0, y0, y - 0.3); L.wall(x1, y0, y - 0.3); }
  return L.floor(x0, x1, y, { thick: y - y0, kind: 'roof', nospot: !o.spot });
}
// A broad rock mass whose top is walkable.
export function mesa(L, x0, x1, y, o = {}) {
  const b = o.base ?? -5, z0 = o.z0 ?? -14, z1 = o.z1 ?? 1.4, r = o.rough ?? 1.2, seed = Math.round(x0 * 3 + y * 7);
  const w = x1 - x0, d = z1 - z0, per = w + 2 * d, vis = Math.max(b, y - (o.depth ?? 60));
  // unwrap the left side, the front and the right side into one strip
  L.rock(o.m || 'cliff', 0, per, vis, y, (u, yy) => {
    const down = y - yy, n = fbm(u * 0.18 + seed, yy * 0.22, 3, 3) - 0.5, band = Math.sin(yy * 0.8 + n * 5) * 0.18 + (noise(seed, yy * 0.35, 8) - 0.5) * 0.8;
    const out = (n * 2.2 + band) * r * Math.min(1, down / 1.5) + Math.min(down, 40) * (o.flare ?? 0.06) * r;
    let px, pz;
    if (u < d) { px = x0 - out; pz = z0 + u; } else if (u < d + w) { px = x0 + u - d; pz = z1 + out * 0.7; } else { px = x1 + out; pz = z1 - (u - d - w); }
    return [px, yy, pz, 0.55 + (n + 0.5) * 0.6 - Math.min(0.25, down * 0.01)];
  }, { step: o.step || (r > 2 ? 2 : 1), uo: seed, c: o.c ?? 0xe8c8b0 });
  L.box(o.top || 'desert', x0, y - 0.3, z0, x1, y, z1, o.tc ?? 0xe0c8b0);
  if (o.dress !== false) for (let i = 0; i < Math.min(5, w / 3); i++) L.put(i % 2 ? 'boulderB' : 'stones', x0 + 0.8 + L.r() * (w - 1.6), y - 0.05, -2 - L.r() * Math.min(8, d - 4), { ry: L.r() * 6, s: 0.7 + L.r() * 0.6, many: true });
  if (o.wall !== false) { if (y - b > 1) { L.wall(x0 - 0.1, b, y - 0.2); L.wall(x1 + 0.1, b, y - 0.2); } }
  return L.floor(x0, x1, y, { thick: y - b, surf: 'dirt', kind: 'ledge', ...o.f });
}
// Sealed interior: darkness all round.
export function shell(L, x0, x1, y0, y1, d = 6) {
  L.sectioned = false;
  L.box('plain', x0 - 60, y0 - 40, -d - 1, x1 + 60, y0 - 0.3, 1.3, 0x100e0d);
  L.box('plain', x0 - 60, y0 - 0.3, -d - 1, x0 - 0.1, y1 + 40, 1.3, 0x100e0d); L.box('plain', x1 + 0.1, y0 - 0.3, -d - 1, x1 + 60, y1 + 40, 1.3, 0x100e0d);
  L.box('plain', x0 - 0.1, y1 + 0.3, -d - 1, x1 + 0.1, y1 + 40, 1.3, 0x100e0d);
  L.box('plain', x0 - 1, y0 - 1, -d - 1.2, x1 + 1, y1 + 1, -d - 1, 0x100e0d);
}
export const diners = (L, x, y, z = -2.6) => {
  L.put('cafeTable', x, y, z); L.put('chair3', x - 0.8, y, z, { ry: L90 }); L.put('chair3', x + 0.8, y, z, { ry: -L90 });
  if (L.r() < 0.7) L.folk(x - 0.75, y, z, { yaw: L90, clip: 'seated' });
  if (L.r() < 0.6) L.folk(x + 0.75, y, z, { yaw: -L90, clip: 'seated' });
};
export const desertGround = (L, o = {}) => L.terrain(L.x0, L.x1, { back: rolling(o.amp ?? 80, o.seed || 7, 0.004, o.rise ?? 0.04), flat: o.flat ?? 14, g: { a: 'desert', b: 'gravel', rock: 'cliff', ...o.g }, ...o.t });
export const scrubland = (L, n, x0, x1, z0 = -50, z1 = -3, o) => L.scatter(['agave', 'yucca', 'cactus', 'sage', 'ocotillo', 'dryGrass', 'dryGrass', 'boulderB', 'stones'], n, x0, x1, z0, z1, o);
