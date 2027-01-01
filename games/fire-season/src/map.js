import { T } from './tuning.js';
import { rng, fbm, noise, clamp } from './rng.js';

export const G = { GRASS: 0, SCRUB: 1, FOREST: 2, WATER: 3, ROCK: 4, ROAD: 5, TRAIL: 6, TOWN: 7, BREAK: 8, FIELD: 9 };
export const W = T.cols, H = T.rows, N = W * H;
export const X0 = T.flankCols, X1 = W - T.flankCols; // player district is [X0, X1)
export const idx = (x, y) => y * W + x;
export const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const owned = (x, y) => x >= X0 && x < X1 && y >= 0 && y < H;
export const sideOf = x => (x < X0 ? 0 : x >= X1 ? 1 : -1);
export const flammable = g => g === G.GRASS || g === G.SCRUB || g === G.FOREST || g === G.TOWN;

// Per-terrain fire behaviour. speed multiplies spread, burn is seconds alight, power is intensity.
export const FUEL = {
  [G.GRASS]: { name: 'Paddock', speed: 1.5, burn: 8, power: 0.6 },
  [G.SCRUB]: { name: 'Scrub', speed: 1.15, burn: 12, power: 0.9 },
  [G.FOREST]: { name: 'Gum forest', speed: 0.9, burn: 18, power: 1.35 },
  [G.TOWN]: { name: 'Town edge', speed: 0.5, burn: 10, power: 0.6 },
};
export const GROUND_NAMES = ['Golden paddock', 'Scrub', 'Gum forest', 'Water', 'Granite', 'Bitumen', 'Fire trail', 'Township', 'Fire break', 'Cleared ground'];

function catmull(pts, step = 0.25) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// 4-connected rasterisation so nothing leaks diagonally through a line.
export function lineCells(pts) {
  const cells = [];
  let px = null, py = null;
  const push = (x, y) => {
    if (inside(x, y) && (x !== px || y !== py)) cells.push(idx(x, y));
    px = x; py = y;
  };
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 4));
    for (let k = i ? 1 : n; k <= n; k++) {
      const x = Math.floor(ax + ((bx - ax) * k) / n), y = Math.floor(ay + ((by - ay) * k) / n);
      if (px !== null && x !== px && y !== py) push(x, py);
      push(x, y);
    }
  }
  return cells;
}

export function makeMap(seed) {
  const r = rng(seed ^ 0x5eed);
  const s = (seed % 9973) | 0;
  const j = (v, a = 1) => v + r.range(-a, a);
  const ground = new Uint8Array(N);
  const height = new Float32Array(N);
  const trailOf = new Int8Array(N).fill(-1);

  // Forest masses: [cx, cy, rx, ry]
  const woods = [
    [j(23), j(5.5, 0.6), 14, 9], [j(50), j(7, 0.6), 12, 10.5], [j(34), j(5, 0.5), 7, 8],
    [j(33), j(37.5, 0.6), 7.5, 6.5], [j(55), j(36), 6, 8], [j(13), j(15.5), 4.5, 4.5], [j(55), 17, 4, 5],
    [3, 9, 7, 10], [4, 36, 6, 7], [64, 11, 7, 11], [64, 35, 6, 8], [j(44), j(9, 0.5), 3, 3],
  ];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let m = -9;
    for (const [cx, cy, rx, ry] of woods) m = Math.max(m, 1 - Math.hypot((x - cx) / rx, (y - cy) / ry));
    const n = fbm(x / 7, y / 7, s) - 0.5;
    const v = m + n * 0.9;
    ground[idx(x, y)] = v > 0.15 ? G.FOREST : v > -0.12 ? G.SCRUB : G.GRASS;
    height[idx(x, y)] = clamp(0.25 + (1 - y / H) * 0.45 + n * 0.8 + Math.max(0, m) * 0.3, 0, 1);
  }
  const disc = (cx, cy, rx, ry, fn, wob = 0) => {
    for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
      if (!inside(x, y)) continue;
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry) + (wob ? (noise(x / 3, y / 3, s + 3) - 0.5) * wob : 0);
      if (d < 1) fn(idx(x, y), d);
    }
  };

  // Granite tors in the ranges.
  const tors = [[j(31), j(8, 0.5)], [j(55, 0.5), j(4, 0.5)]];
  for (const [cx, cy] of tors) disc(cx, cy, 2.2, 1.6, i => { ground[i] = G.ROCK; height[i] = 1; }, 0.5);

  // Muddle Creek feeds Pelican Dam and runs out south.
  const dam = { x: j(40, 0.7), y: j(15.5, 0.5), rx: 4.6, ry: 3.1 };
  const creek = catmull([[j(36), -1], [j(38.5, 0.6), 4], [j(36.8, 0.5), 8.5], [dam.x - 1, dam.y - 2], [dam.x, dam.y + 2], [j(37.6, 0.4), 21.5], [38.6, 25], [j(40.8, 0.5), 29.5], [j(39.3, 0.4), 34.5], [j(41.5, 0.5), 38.5], [j(41), H + 1]]);
  for (const i of lineCells(creek)) ground[i] = G.WATER;
  disc(dam.x, dam.y, dam.rx, dam.ry, i => { ground[i] = G.WATER; height[i] = 0.2; }, 0.35);
  const billabong = { x: j(22, 0.6), y: j(35, 0.5), rx: 2.3, ry: 1.5 };

  // Towns
  const towns = [
    { id: 0, name: 'Muddle Flat', x: 27, y: 25.5, rx: 6.5, ry: 4.2 },
    { id: 1, name: 'Galah Ridge', x: Math.round(j(19.5, 0.8)), y: 10.5, rx: 4.2, ry: 3.2 },
    { id: 2, name: 'Wombat Hollow', x: Math.round(j(50, 0.8)), y: 12, rx: 4, ry: 3.2 },
    { id: 3, name: 'Tin Kettle', x: Math.round(j(48, 0.8)), y: 33, rx: 4.4, ry: 3.2 },
  ];
  for (const t of towns) disc(t.x, t.y, t.rx + 1.6, t.ry + 1.4, i => { if (ground[i] === G.FOREST) ground[i] = G.SCRUB; }, 0.3);
  for (const t of towns) disc(t.x, t.y, t.rx, t.ry, i => { if (ground[i] !== G.WATER) ground[i] = G.TOWN; }, 0.25);

  // Airfield and oval are cleared ground.
  const airfield = { x: 16.5, y: 31.5 };
  for (let y = 30; y < 33; y++) for (let x = 12; x < 22; x++) ground[idx(x, y)] = G.FIELD;
  disc(billabong.x + 3, billabong.y + 2.5, billabong.rx, billabong.ry, i => { ground[i] = G.WATER; }, 0.3);
  billabong.x += 3; billabong.y += 2.5;
  const oval = { x: 34.2, y: 29.6 };
  disc(oval.x, oval.y, 2.4, 1.7, i => { ground[i] = G.FIELD; });

  // Roads
  const hy = 25.5;
  const [main, galah, wombat, kettle] = towns;
  const roads = [
    catmull([[-1, hy + 1], [8, hy + 0.5], [16, hy], [27, hy], [38, hy - 0.5], [46, hy + 0.5], [56, hy - 1], [W + 1, hy]]),
    catmull([[22.5, hy], [22.8, 21.5], [20.5, 17], [21, 13.5], [galah.x + 0.5, galah.y + 0.5]]),
    catmull([[45.5, hy + 0.4], [46, 21.5], [48.8, 18], [48.6, 15], [wombat.x, wombat.y + 0.5]]),
    catmull([[43, hy], [44, 28.5], [46.5, 30.5], [kettle.x, kettle.y + 0.5]]),
    catmull([[16.5, hy + 0.2], [16.2, 28], [16.5, 30.8]]),
  ];
  const roadAt = x => roads[0].reduce((b, p) => (Math.abs(p[0] - x) < Math.abs(b[0] - x) ? p : b));
  const bridges = [];
  for (const road of roads) for (const i of lineCells(road)) {
    if (ground[i] === G.WATER) bridges.push(i);
    ground[i] = G.ROAD;
  }

  // Fire trails. cond: 2 graded, 1 rough, 0 overgrown.
  const defs = [
    ['Stringybark Track', 1, [[galah.x + 1, galah.y], [25, 8.5], [28.5, 12], [dam.x - 7.6, 14], [dam.x - 6.6, 19.5], [33, hy]]],
    ['Ridge Line Trail', 0, [[galah.x - 1, galah.y], [14, 8], [13.5, 3.5], [20, 3], [27, 3.5], [28.5, 12]]],
    ['Lyrebird Track', 1, [[wombat.x, wombat.y], [47, 6.5], [43.5, 4], [42.5, 10.5]]],
    ['Old Coach Road', 0, [[wombat.x + 1, wombat.y], [55, 9], [55.5, 3.5], [50, 3], [47, 6.5]]],
    ['Possum Gully Trail', 2, [[29, hy], [29.5, 32], [33, 35.5], [35.5, 40]]],
    ['Kettle Spur', 1, [[kettle.x + 1, kettle.y], [54, 31], [55.5, 37], [51, 39.5], [45, 38.5]]],
    ['Back Paddock Track', 1, [[kettle.x - 1, kettle.y], [43, 36], [39, 37.5], [33, 35.5]]],
    ['Ironbark Fire Trail', 0, [[roadAt(53)[0], roadAt(53)[1]], [54.5, 19], [wombat.x + 1, wombat.y + 1]]],
  ];
  const trails = defs.map(([name, cond, pts], id) => {
    const path = catmull(pts.map((p, k) => (k && k < pts.length - 1 ? [p[0] + r.range(-0.5, 0.5), p[1] + r.range(-0.4, 0.4)] : p)));
    const cells = [];
    for (const i of lineCells(path)) {
      if (ground[i] === G.ROAD || trailOf[i] >= 0) continue;
      if (ground[i] === G.WATER) bridges.push(i);
      ground[i] = G.TRAIL;
      trailOf[i] = id;
      cells.push(i);
    }
    const mid = path[Math.floor(path.length / 2)];
    return { id, name, cond, start: cond, path, cells, x: mid[0], y: mid[1] };
  });

  // Buildings
  const homes = [];
  const taken = (x, y, d) => homes.some(h => Math.hypot(h.x - x, (h.y - y) * 1.25) < d);
  const add = (x, y, kind, town, name) => {
    const h = { id: homes.length, x, y, kind, town, name: name || '', v: r.int(0, 5), side: sideOf(Math.floor(x)) };
    homes.push(h);
    return h;
  };
  const shed = { x: 25.5, y: 23.6 };
  const clearOf = (x, y) => {
    const i = idx(Math.floor(x), Math.floor(y));
    return ground[i] !== G.ROAD && ground[i] !== G.WATER && ground[i] !== G.TRAIL && (Math.abs(x - shed.x) > 3.6 || Math.abs(y - shed.y) > 2.6);
  };
  const place = (t, kind, name, ox, oy) => {
    for (let k = 0; k < 400; k++) {
      const spread = 1 + k / 150;
      const x = ox !== undefined ? t.x + ox + (k ? r.range(-1, 1) * spread : 0) : t.x + r.range(-1, 1) * t.rx * 0.95;
      const y = oy !== undefined ? t.y + oy + (k ? r.range(-1, 1) * spread : 0) : t.y + r.range(-1, 1) * t.ry * 0.95;
      if (!clearOf(x, y) || taken(x, y, k > 250 ? 1.7 : 2.15)) continue;
      if (ground[idx(Math.floor(x), Math.floor(y))] === G.FIELD) continue;
      return add(x, y, kind, t.id, name);
    }
  };
  place(main, 'pub', 'The Thirsty Galah Hotel', 3.2, -2.1);
  place(main, 'hall', 'Mechanics Institute Hall', 0.6, 2.2);
  place(main, 'shop', 'Muddle Flat Milk Bar', -3.6, 2.1);
  for (let k = 0; k < 7; k++) place(main, 'house');
  place(galah, 'shop', 'Galah Ridge General Store', 1.8, -1.2);
  for (let k = 0; k < 5; k++) place(galah, 'house');
  place(wombat, 'hall', 'Wombat Hollow CWA Hall', -1.8, -1);
  for (let k = 0; k < 5; k++) place(wombat, 'house');
  place(kettle, 'silo', 'Tin Kettle Silos', 2.2, -1.4);
  for (let k = 0; k < 5; k++) place(kettle, 'house');

  const lone = (x, y, kind, name) => {
    disc(x, y, 1.7, 1.5, i => { if (flammable(ground[i])) ground[i] = G.TOWN; });
    return add(x, y, kind, -1, name);
  };
  lone(13.6, 21.6, 'big', 'The Big Lamington');
  lone(31.8, 17.2, 'farm', 'Drenchworth Farm');
  lone(43.6, 21.4, 'farm', 'Sunny Brae Apiary');
  lone(13.8, 38, 'farm', 'Emu Downs Station');
  lone(51.6, 21.6, 'farm', 'Hilltop Kennels');

  // A few roofs over each border so the neighbours have something to lose.
  for (const [x, y] of [[4, 22.5], [6.5, 29], [3, 29.5], [63, 22], [61.5, 28.5], [65, 28.5]]) {
    disc(x, y, 1.8, 1.6, i => { if (flammable(ground[i])) ground[i] = G.TOWN; });
    if (ground[idx(Math.floor(x), Math.floor(y))] !== G.ROAD) add(x, y, 'house', -1);
  }

  // Where trouble tends to start. Shown in the forecast.
  const hotspots = [
    { name: 'Stringybark Range', x: 27, y: 5 },
    { name: 'West Paddocks', x: 15, y: 16.5 },
    { name: 'Lyrebird Scrub', x: 45, y: 5 },
    { name: 'Ironbark Slope', x: 55.5, y: 17 },
    { name: 'Possum Gully', x: 32, y: 38.5 },
    { name: 'Southern Flats', x: 19, y: 38 },
    { name: 'Kettle Bush', x: 54, y: 38 },
    { name: 'Saddle Scrub', x: 26.5, y: 15.5 },
  ];

  return { seed, ground, orig: ground.slice(), height, trailOf, trails, roads, creek, dam, billabong, towns, homes, shed, airfield, oval, tors, bridges, hotspots };
}
