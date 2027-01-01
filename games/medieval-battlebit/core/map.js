// The Wend valley: terrain, river, banners and every breakable piece.
// Built once, identically, in the browser and on the hub.
import { clamp, lerp, smooth, rng, noise2, hash2 } from './util.js';

export const BX = 176, BZ = 128;          // playable half extents
export const WATER = 0;                   // river surface height
export const CELL = 2;                    // nav cell size
export const GX = 192, GZ = 144;          // nav grid dims
export const OX = -GX * CELL / 2, OZ = -GZ * CELL / 2;

export const MAT = { wood: 0, plaster: 1, stone: 2, thatch: 3, cloth: 4, hay: 5, tile: 6, rock: 7, dark: 8 };
export const MAT_HP = [110, 150, 340, 70, 40, 60, 110, Infinity, 420];

export const BASES = [
  { x: -156, z: 0, y: 5, name: 'Valemere camp', yaw: -Math.PI / 2 },
  { x: 156, z: 0, y: 5, name: 'Emberhold camp', yaw: Math.PI / 2 },
];
export const POINTS = [
  { id: 'A', name: 'Millbrook', x: -98, z: -62, y: 7, r: 15 },
  { id: 'B', name: 'Thornwick', x: -84, z: 58, y: 4, r: 16 },
  { id: 'C', name: 'Greyspire Keep', x: 0, z: 0, y: 4, r: 17 },
  { id: 'D', name: "St Alder's Abbey", x: 84, z: -58, y: 6, r: 16 },
  { id: 'E', name: 'Cinder Quarry', x: 98, z: 62, y: 5, r: 15 },
];

// The Wend runs north to south and parts around the keep's island.
const riverC = z => 7 * Math.sin(z * 0.035) * smooth(70, 130, Math.abs(z));
const split = z => 38 * (1 - smooth(44, 96, Math.abs(z)));
export function riverDist(x, z) {
  const c = riverC(z), s = split(z);
  // measure across the flow, not along x, so diagonal reaches keep their width
  const dc = (riverC(z + 1) - riverC(z - 1)) / 2, ds = (split(z + 1) - split(z - 1)) / 2;
  return Math.min(Math.abs(x - (c - s)) / Math.hypot(1, dc - ds), Math.abs(x - (c + s)) / Math.hypot(1, dc + ds));
}
const riverHalf = z => lerp(8, 6, smooth(0, 30, split(z)));

// Crossings: [x, z, alongX, halfLen, halfWidth]
export const BRIDGES = [];
export const FORDS = [];
function crossings() {
  const at = (z, side) => riverC(z) + side * split(z);
  // 0,1 stone bridges to the keep; 2,3 timber bridges; 4,5 far timber bridges
  for (const side of [-1, 1]) BRIDGES.push({ x: at(0, side), z: 0, len: 13, w: 4.5, y: 3.2 });
  for (const side of [-1, 1]) {
    BRIDGES.push({ x: at(side * 42, side), z: side * 42, len: 13, w: 3.5, y: 2.6, wood: true });
    FORDS.push({ x: at(-side * 40, side), z: -side * 40, r: 11 });
  }
  BRIDGES.push({ x: at(-100, 1), z: -100, len: 15, w: 3.5, y: 2.6, wood: true });
  BRIDGES.push({ x: at(100, 1), z: 100, len: 15, w: 3.5, y: 2.6, wood: true });
}
crossings();

// Roads as polylines, used for paint and to keep trees off them.
const P = i => [POINTS[i].x, POINTS[i].z], H0 = [BASES[0].x, 0], H1 = [BASES[1].x, 0];
const bw = BRIDGES[0], be = BRIDGES[1];
export const ROADS = [
  [H0, [-120, -8], [-80, -4], [bw.x - 12, 0], [bw.x, 0], [0, 0], [be.x, 0], [be.x + 12, 0], [80, 4], [120, 8], H1],
  [H0, [-130, -36], P(0), [-70, -52], [BRIDGES[2].x, BRIDGES[2].z], [-10, -40], [0, -28], [0, -20]],
  [H1, [130, 36], P(4), [70, 52], [BRIDGES[3].x, BRIDGES[3].z], [10, 40], [0, 28], [0, 20]],
  [H0, [-128, 34], P(1), [-56, 46], [FORDS[0].x, FORDS[0].z], [-10, 38], [0, 28]],
  [H1, [128, -34], P(3), [56, -46], [FORDS[1].x, FORDS[1].z], [10, -38], [0, -28]],
  [P(0), [-112, 0], P(1)],
  [P(4), [112, 0], P(3)],
  [P(0), [-50, -98], [BRIDGES[4].x, -100], [50, -92], P(3)],
  [P(4), [50, 98], [BRIDGES[5].x, 100], [-50, 92], P(1)],
];
function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function roadDist(x, z) {
  let d = 1e9;
  for (const r of ROADS) for (let i = 1; i < r.length; i++) d = Math.min(d, segDist(x, z, r[i - 1], r[i]));
  return d;
}

// Wheat and crop fields [x0,z0,x1,z1,kind]
export const FIELDS = [[-140, -112, -112, -84, 0], [-86, -112, -70, -96, 0], [-150, 70, -122, 100, 1], [118, -112, 146, -84, 1], [70, 96, 86, 112, 0], [-160, -62, -146, -44, 1]];

function rawHeight(x, z) {
  // rotationally symmetric large forms, asymmetric detail
  const sym = (noise2(x / 70 + 3.1, z / 70 + 7.7, 11) + noise2(-x / 70 + 3.1, -z / 70 + 7.7, 11)) * 0.5;
  let h = 4.0 + (sym - 0.5) * 14 + (noise2(x / 23, z / 23, 5) - 0.5) * 2.2;
  // a few deliberate knolls for rangers
  for (const [kx, kz, kr, kh] of KNOLLS) { const d = Math.hypot(x - kx, z - kz) / kr; if (d < 1) h += kh * (1 - d * d) ** 2; }
  h = Math.max(h, 1.6 + (h - 1.6) * 0.3);
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r1) h = lerp(h, p.y, 1 - smooth(p.r0, p.r1, d));
  }
  // valley walls
  const e = Math.max(Math.abs(x) - BX + 6, Math.abs(z) - BZ + 6);
  if (e > 0) h += e * e / (e + 30) * 0.42 + (e > 8 ? noise2(x / 30, z / 30, 3) * Math.min(30, e - 8) * 0.35 : 0);
  // river bed
  const rd = riverDist(x, z), hw = riverHalf(z);
  // the valley floor settles toward the water
  if (e < 30) h = lerp(h, Math.min(h, 2.3 + Math.max(0, rd - hw - 4) * 0.16), 1 - smooth(0, 30, e));
  if (rd < hw + 16) {
    let bed = -1.25;
    for (const f of FORDS) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r + 8) bed = lerp(bed, -0.45, 1 - smooth(f.r * 0.6, f.r + 8, d)); }
    const bank = Math.max(0.6, Math.min(h, 1.1 + Math.max(0, rd - hw) * 0.3));
    const t = smooth(hw - 5, hw + 5, rd);
    let v = lerp(bed, bank, t);
    v = lerp(v, h, smooth(hw + 3, hw + 16, rd));
    if (e > 30) v = lerp(v, h, smooth(30, 70, e));
    h = v;
  }
  return h;
}
const KNOLLS = [[-128, -88, 26, 5], [128, 88, 26, 5], [-60, -18, 14, 3], [60, 18, 14, 3], [-120, 96, 22, 5], [120, -96, 22, 5], [-62, 100, 16, 3], [62, -100, 16, 3]];
const PADS = [
  ...POINTS.map((p, i) => ({ x: p.x, z: p.z, y: p.y, r0: i === 2 ? 26 : 26, r1: i === 2 ? 33 : 44 })),
  ...BASES.map(b => ({ x: b.x, z: b.z, y: b.y, r0: 22, r1: 40 })),
];

// Sampled heightfield; collision and rendering read the same triangles.
export const HS = 2, HX0 = -256, HZ0 = -208, HW = 256, HD = 208;
let HF = null;
function field() {
  if (HF) return HF;
  HF = new Float32Array((HW + 1) * (HD + 1));
  for (let j = 0; j <= HD; j++) for (let i = 0; i <= HW; i++) HF[j * (HW + 1) + i] = rawHeight(HX0 + i * HS, HZ0 + j * HS);
  return HF;
}
export const heightField = field;
export function terrain(x, z) {
  const f = HF || field();
  let u = (x - HX0) / HS, v = (z - HZ0) / HS;
  u = u < 0 ? 0 : u > HW - 0.001 ? HW - 0.001 : u; v = v < 0 ? 0 : v > HD - 0.001 ? HD - 0.001 : v;
  const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (HW + 1) + i;
  const h00 = f[k], h10 = f[k + 1], h01 = f[k + HW + 1], h11 = f[k + HW + 2];
  // split along whichever diagonal follows the contour
  if (Math.abs(h00 - h11) < Math.abs(h10 - h01)) return a >= b ? h00 + (h10 - h00) * a + (h11 - h10) * b : h00 + (h11 - h01) * a + (h01 - h00) * b;
  return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
}
export const outerHeight = rawHeight;

// Bridge deck height at x,z or -Infinity.
export function deck(x, z) {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i], dx = Math.abs(x - b.x), dz = Math.abs(z - b.z);
    if (dx < b.len && dz < b.w) return deckAt(b, x);
  }
  return -Infinity;
}
export function deckAt(b, x) { const u = (x - b.x) / b.len; return lerp(b.ya, b.yb, u * 0.5 + 0.5) + b.arch * (1 - u * u); }
export function ground(x, z) { const t = terrain(x, z), d = deck(x, z); return d > t ? d : t; }
export const inWater = (x, z) => ground(x, z) < WATER - 0.3;

// ------------------------------------------------------------------ structures
function build() {
  field();
  // settle bridge ends onto their banks
  for (const b of BRIDGES) { b.ya = terrain(b.x - b.len, b.z); b.yb = terrain(b.x + b.len, b.z); b.y = (b.ya + b.yb) / 2; b.arch = Math.max(b.wood ? 0.5 : 0.8, 2.4 - b.y); }
  const R = rng(1207);
  const pieces = [], groups = [], trees = [], props = [], rocks = [];
  let G = null;
  const group = (kind, x, z, extra = {}) => { G = { id: groups.length, kind, x, z, y: terrain(x, z), first: pieces.length, n: 0, ...extra }; groups.push(G); return G; };
  const add = (x0, y0, z0, x1, y1, z1, mat, kind = 'wall', o = {}) => {
    const p = { id: pieces.length, g: G.id, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0, y1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), mat, kind, hp: MAT_HP[mat], ...o };
    p.cx = (p.x0 + p.x1) / 2; p.cy = (p.y0 + p.y1) / 2; p.cz = (p.z0 + p.z1) / 2;
    pieces.push(p); G.n++;
    return p;
  };

  // A wall run split into panels. axis 'x' runs along x at fixed z=c.
  // holes: list of [from,to,sill,lintel] in absolute coords along the run, heights above y.
  function wall(axis, c, a, b, y, h, mat, { t = 0.4, seg = 2.5, rows = 1, holes = [], kind = 'wall', sink = 1.2, o = {} } = {}) {
    const cuts = [a, b];
    for (const [f, e] of holes) cuts.push(clamp(f, a, b), clamp(e, a, b));
    cuts.sort((m, n) => m - n);
    const spans = [];
    for (let i = 1; i < cuts.length; i++) {
      const f = cuts[i - 1], e = cuts[i]; if (e - f < 0.05) continue;
      const mid = (f + e) / 2, hole = holes.find(q => mid > q[0] && mid < q[1]);
      const n = Math.max(1, Math.round((e - f) / seg));
      for (let k = 0; k < n; k++) spans.push([f + (e - f) * k / n, f + (e - f) * (k + 1) / n, hole]);
    }
    const put = (f, e, lo, hi, k = kind, extra) => {
      const y0 = lo <= 0.001 ? y - sink : y + lo;
      return axis === 'x' ? add(f, y0, c - t / 2, e, y + hi, c + t / 2, mat, k, { ax: 0, base: y, ...o, ...extra }) : add(c - t / 2, y0, f, c + t / 2, y + hi, e, mat, k, { ax: 1, base: y, ...o, ...extra });
    };
    for (const [f, e, hole] of spans) {
      if (hole) {
        if (hole[2] > 0) put(f, e, 0, hole[2]);
        if (hole[3] < h) put(f, e, hole[3], h, kind, { lintel: 1 });
        continue;
      }
      for (let r = 0; r < rows; r++) put(f, e, h * r / rows, h * (r + 1) / rows, kind, hole === undefined && o.win && r === 0 ? { win: 1 } : undefined);
    }
  }

  // Gabled house. w along x, d along z. door sides: string of nsew.
  function house(x, z, w, d, { h = 3.2, mat = MAT.plaster, roof = MAT.thatch, doors = 'ns', rise = 2.4, tint = R.int(4), floors = 1 } = {}) {
    const g = group('house', x, z, { w, d, h: h * floors, tint, roof });
    const y = g.y, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, H = h * floors;
    const door = (s, m) => doors.includes(s) ? [[m - 1.1, m + 1.1, 0, 2.5]] : [];
    const rows = floors;
    const o = { win: 1, tint };
    wall('x', z0, x0, x1, y, H, mat, { holes: door('n', x), rows, o, seg: 2.6 });
    wall('x', z1, x0, x1, y, H, mat, { holes: door('s', x), rows, o, seg: 2.6 });
    wall('z', x0, z0 + 0.2, z1 - 0.2, y, H, mat, { holes: door('w', z), rows, o, seg: 2.6 });
    wall('z', x1, z0 + 0.2, z1 - 0.2, y, H, mat, { holes: door('e', z), rows, o, seg: 2.6 });
    // roof in slices along the ridge
    const alongX = w >= d, L = alongX ? w : d, n = Math.max(2, Math.round(L / 3));
    for (let i = 0; i < n; i++) {
      const f = -L / 2 + L * i / n - (i === 0 ? 0.5 : 0), e = -L / 2 + L * (i + 1) / n + (i === n - 1 ? 0.5 : 0);
      const ro = { ax: alongX ? 0 : 1, end: (i === 0 ? 1 : 0) | (i === n - 1 ? 2 : 0), tint, gm: mat, roof: 1 };
      if (alongX) add(x + f, y + H, z0 - 0.5, x + e, y + H + rise, z1 + 0.5, roof, 'roof', ro);
      else add(x0 - 0.5, y + H, z + f, x1 + 0.5, y + H + rise, z + e, roof, 'roof', ro);
    }
    return g;
  }

  function tower(x, z, s, h, { mat = MAT.stone, roof = MAT.tile, tint = 0, cap = true, broken = false } = {}) {
    const g = group('tower', x, z, { w: s, d: s, h });
    const y = g.y, n = Math.max(2, Math.round(h / 3)), q = s / 2;
    for (let i = 0; i < n; i++) {
      const y0 = i === 0 ? y - 1.5 : y + h * i / n, y1 = y + h * (i + 1) / n;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (broken && i === n - 1 && sx > 0 && sz > 0) continue;
        add(x, y0, z, x + sx * q, y1, z + sz * q, mat, 'tower', { lvl: i, top: i === n - 1 ? 1 : 0, sx, sz, tint, base: y });
      }
    }
    if (cap) add(x - q - 0.4, y + h, z - q - 0.4, x + q + 0.4, y + h + s * 0.9, z + q + 0.4, roof, 'spire', { tint, roof: 1 });
    return g;
  }

  function lowWall(x0, z0, x1, z1, { h = 1.15, mat = MAT.stone, t = 0.6, kind = 'low', seg = 3 } = {}) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const a = alongX ? Math.min(x0, x1) : Math.min(z0, z1), b = alongX ? Math.max(x0, x1) : Math.max(z0, z1), c = alongX ? z0 : x0;
    group(kind, (x0 + x1) / 2, (z0 + z1) / 2);
    const n = Math.max(1, Math.round((b - a) / seg));
    for (let i = 0; i < n; i++) {
      const f = a + (b - a) * i / n, e = a + (b - a) * (i + 1) / n, m = (f + e) / 2;
      const y = alongX ? terrain(m, c) : terrain(c, m);
      if (alongX) add(f, y - 1, c - t / 2, e, y + h, c + t / 2, mat, kind, { ax: 0, base: y });
      else add(c - t / 2, y - 1, f, c + t / 2, y + h, e, mat, kind, { ax: 1, base: y });
    }
  }
  const fence = (x0, z0, x1, z1) => lowWall(x0, z0, x1, z1, { h: 1.1, mat: MAT.wood, t: 0.25, kind: 'fence' });
  const palisade = (x0, z0, x1, z1, h = 3.4) => lowWall(x0, z0, x1, z1, { h, mat: MAT.wood, t: 0.6, kind: 'palisade', seg: 3 });
  function thing(kind, x, z, w, h, d, mat, o = {}) {
    if (!G || G.kind !== 'scatter' || Math.hypot(G.x - x, G.z - z) > 30) group('scatter', x, z);
    const y = ground(x, z);
    return add(x - w / 2, y - 0.3, z - d / 2, x + w / 2, y + h, z + d / 2, mat, kind, { base: y, loose: 1, ...o });
  }
  const crate = (x, z, s = 1.2) => thing('crate', x, z, s, s, s, MAT.wood);
  const hay = (x, z) => thing('hay', x, z, 1.8, 1.5, 1.8, MAT.hay);
  const barrel = (x, z) => thing('barrel', x, z, 0.9, 1.2, 0.9, MAT.wood);
  const cart = (x, z, ax = 0) => thing('cart', x, z, ax ? 1.8 : 3.2, 1.5, ax ? 3.2 : 1.8, MAT.wood, { ax });
  const stall = (x, z, ax, tint) => thing('stall', x, z, ax ? 1.6 : 3.4, 2.6, ax ? 3.4 : 1.6, MAT.cloth, { ax, tint });

  // ---------------- A: Millbrook
  {
    const { x, z, y } = POINTS[0];
    const g = group('mill', x - 9, z - 9, { w: 6, d: 6, h: 11 });
    for (let i = 0; i < 4; i++) add(x - 12 + i * 0.35, i ? y + i * 2.8 : y - 1, z - 12 + i * 0.35, x - 6 - i * 0.35, y + (i + 1) * 2.8, z - 6 - i * 0.35, i ? MAT.plaster : MAT.stone, 'mill', { lvl: i, base: y });
    add(x - 11.4, y + 11.2, z - 11.4, x - 6.6, y + 14, z - 6.6, MAT.thatch, 'millcap', { roof: 1 });
    g.sails = pieces.length - 1;
    house(x + 12, z - 10, 10, 7, { doors: 'sw', roof: MAT.thatch });
    house(x + 11, z + 12, 12, 8, { doors: 'nwe', mat: MAT.wood, roof: MAT.wood, h: 3.8, rise: 3 });
    house(x - 14, z + 10, 6, 6, { doors: 'e', mat: MAT.wood, roof: MAT.thatch, h: 2.8, rise: 2 });
    fence(x - 22, z - 2, x - 22, z - 19.8); fence(x - 22, z - 20, x - 4, z - 20);
    fence(x + 2, z + 22, x + 22, z + 22); fence(x - 4, z + 4, x - 4, z + 10);
    lowWall(x + 20, z - 2, x + 20, z + 6);
    hay(x + 3, z - 6); hay(x + 5, z - 7.5); hay(x - 6, z + 3); hay(x + 1, z + 8); hay(x - 18, z - 2);
    cart(x + 6, z + 3, 0); crate(x - 3, z - 12); barrel(x + 18, z + 6);
    for (let i = 0; i < 7; i++) hay(-136 + (i % 4) * 7 + R() * 2, -108 + ((i / 4) | 0) * 14 + R() * 3);
  }
  // ---------------- B: Thornwick
  {
    const { x, z, y } = POINTS[1];
    house(x - 13, z - 13, 10, 7, { doors: 'se', roof: MAT.tile, floors: 2, h: 3 });
    house(x + 13, z - 14, 8, 7, { doors: 'sw', roof: MAT.thatch });
    house(x - 15, z + 12, 7, 10, { doors: 'en', roof: MAT.thatch });
    house(x + 13, z + 13, 11, 7, { doors: 'nw', roof: MAT.tile, floors: 2, h: 3 });
    house(x + 1, z + 24, 8, 6, { doors: 'n', roof: MAT.thatch, mat: MAT.stone });
    house(x - 28, z - 1, 7, 9, { doors: 'e', roof: MAT.tile });
    thing('well', x, z + 0.01, 2.4, 1.1, 2.4, MAT.stone, { hp: 500 });
    stall(x - 6, z - 5, 0, 0); stall(x + 7, z + 4, 1, 1); stall(x - 5, z + 7, 0, 2);
    crate(x + 5, z - 7); crate(x + 6.3, z - 7.4, 1); barrel(x - 9, z + 2); barrel(x - 9.5, z + 3.2); cart(x + 9, z - 4, 1);
    lowWall(x + 22, z - 6, x + 22, z + 4); lowWall(x - 6, z - 22, x + 4, z - 22);
    fence(x - 24, z + 22, x - 10, z + 22);
  }
  // ---------------- C: Greyspire Keep, a broken ringwall around a donjon stump
  {
    const y = POINTS[2].y, S = 19, H = 6;
    const side = (axis, c, gate) => {
      group('curtain', axis === 'x' ? 0 : c, axis === 'x' ? c : 0);
      const holes = [[-gate, gate, 0, 4.6]];
      wall(axis, c, -S + 3, S - 3, y, H, MAT.stone, { t: 1.6, seg: 3.2, rows: 2, holes, kind: 'curtain', o: { crenel: 1 } });
    };
    side('x', -S, 4); side('x', S, 4); side('z', -S, 4.5); side('z', S, 4.5);
    // pre-ruined breaches so the ring is porous
    const breach = (px, pz, r) => { for (const p of pieces) if (p.kind === 'curtain' && Math.hypot(p.cx - px, p.cz - pz) < r) p.gone = p.y0 > y + 1 || Math.hypot(p.cx - px, p.cz - pz) < r * 0.6; };
    breach(-10, -S, 4); breach(10, S, 4); breach(-S, 10, 3.5); breach(S, -10, 3.5);
    tower(-S, -S, 6, 12, { tint: 0 }); tower(S, S, 6, 12, { tint: 1 });
    tower(S, -S, 6, 9, { cap: false, broken: true }); tower(-S, S, 6, 9, { cap: false, broken: true });
    // inner sanctum: four permanent pillars and broken screens
    group('sanctum', 0, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(sx * 7 - 1, y - 1, sz * 7 - 1, sx * 7 + 1, y + 10, sz * 7 + 1, MAT.rock, 'pillar', { base: y });
    // the Greyspire itself rides on the four pillars, high over the banner
    add(-8.5, y + 10, -8.5, 8.5, y + 12, 8.5, MAT.rock, 'crown', { base: y });
    add(-4, y + 12, -4, 4, y + 30, 4, MAT.rock, 'greyspire', { base: y });
    wall('x', -7, -6, -2.5, y, 3, MAT.stone, { t: 1, seg: 3.5, kind: 'curtain' });
    wall('x', 7, 2.5, 6, y, 3, MAT.stone, { t: 1, seg: 3.5, kind: 'curtain' });
    wall('z', -7, 2.5, 6, y, 3, MAT.stone, { t: 1, seg: 3.5, kind: 'curtain' });
    wall('z', 7, -6, -2.5, y, 3, MAT.stone, { t: 1, seg: 3.5, kind: 'curtain' });
    thing('dais', 0, 0, 3, 0.5, 3, MAT.rock);
    lowWall(-13, -8, -13, -3, { h: 1.2 }); lowWall(13, 3, 13, 8, { h: 1.2 });
    lowWall(4, -13, 10, -13, { h: 1.2 }); lowWall(-10, 13, -4, 13, { h: 1.2 });
    crate(-12, 13); crate(-13.4, 12.6, 1); crate(12, -13); barrel(13.5, -12); cart(-4, -14.5, 0); cart(4, 14.5, 0);
  }
  // ---------------- D: Abbey
  {
    const { x, z, y } = POINTS[3];
    // nave north of the garth, open arches to the south
    const g = group('abbey', x, z - 15, { w: 24, d: 9, h: 7 });
    const x0 = x - 12, x1 = x + 12, z0 = z - 20, z1 = z - 11;
    const arches = [-8, -3, 3, 8].map(o => [x + o - 1.4, x + o + 1.4, 0, 4]);
    wall('x', z1, x0, x1, y, 7, MAT.stone, { t: 0.8, seg: 3, rows: 2, holes: arches, kind: 'chapel' });
    wall('x', z0, x0, x1, y, 7, MAT.stone, { t: 0.8, seg: 3, rows: 2, holes: [[x - 1.5, x + 1.5, 0, 3.5]], kind: 'chapel', o: { lancet: 1 } });
    wall('z', x0, z0 + 0.4, z1 - 0.4, y, 7, MAT.stone, { t: 0.8, seg: 3, rows: 2, holes: [[z - 17, z - 14, 0, 4]], kind: 'chapel' });
    wall('z', x1, z0 + 0.4, z1 - 0.4, y, 7, MAT.stone, { t: 0.8, seg: 3, rows: 2, kind: 'chapel', o: { lancet: 1 } });
    for (let i = 0; i < 6; i++) if (i !== 2) add(x0 + i * 4 - (i ? 0 : 0.4), y + 7, z0 - 0.6, x0 + i * 4 + 4 + (i === 5 ? 0.4 : 0), y + 11, z1 + 0.6, MAT.dark, 'roof', { ax: 0, end: (i === 0 ? 1 : 0) | (i === 5 ? 2 : 0), gm: MAT.stone, roof: 1, hp: 200 });
    g.bell = true;
    tower(x + 16, z - 16, 6.5, 18, { roof: MAT.dark, tint: 2 });
    // cloister
    group('cloister', x, z);
    for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) {
      if (i !== 0) add(x + s * 10 - 0.4, y - 0.5, z + i * 4 + 2 - 0.4, x + s * 10 + 0.4, y + 3.6, z + i * 4 + 2 + 0.4, MAT.stone, 'column', { base: y });
      if (i !== 0 && Math.abs(i) < 3 && i !== 2 && i !== -2) add(x + i * 5 - 0.4, y - 0.5, z + 12 - 0.4, x + i * 5 + 0.4, y + 3.6, z + 12 + 0.4, MAT.stone, 'column', { base: y });
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(x + s * 10 - 1.6, y + 3.6, z - 6 + i * 4, x + s * 10 + 1.6, y + 4.3, z - 2 + i * 4, MAT.tile, 'slab', { roof: 1 });
    house(x - 22, z + 6, 7, 11, { doors: 'es', mat: MAT.stone, roof: MAT.dark });
    house(x + 21, z + 10, 8, 7, { doors: 'wn', mat: MAT.plaster, roof: MAT.tile });
    lowWall(x - 12, z + 20, x - 3, z + 20); lowWall(x + 3, z + 20, x + 12, z + 20);
    thing('well', x, z, 2.4, 1.1, 2.4, MAT.stone, { hp: 500 });
    for (let i = 0; i < 8; i++) thing('grave', x - 8 + (i % 4) * 2.4 + (i > 3 ? 12 : 0) - 6, z + 15.5 + (i % 2), 0.8, 1.1, 0.3, MAT.stone, { hp: 80 });
    crate(x + 5, z - 5); barrel(x - 6, z + 5); lowWall(x - 6, z - 4, x - 3, z - 4, { h: 1 }); lowWall(x + 3, z + 6, x + 6, z + 6, { h: 1 });
  }
  // ---------------- E: Cinder Quarry
  {
    const { x, z, y } = POINTS[4];
    // timber headframe / watchtower
    const g = group('watch', x + 10, z + 10, { w: 5, d: 5, h: 8 });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let i = 0; i < 2; i++)
      add(x + 10 + sx * 2 - 0.3, i ? y + 3.5 : y - 0.5, z + 10 + sz * 2 - 0.3, x + 10 + sx * 2 + 0.3, y + 3.5 * (i + 1), z + 10 + sz * 2 + 0.3, MAT.wood, 'post', { base: y });
    add(x + 7, y + 7, z + 7, x + 13, y + 7.5, z + 13, MAT.wood, 'slab', { roof: 1 });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(x + 10 + sx * 2.6 - 0.2, y + 7.5, z + 10 + sz * 2.6 - 0.2, x + 10 + sx * 2.6 + 0.2, y + 10, z + 10 + sz * 2.6 + 0.2, MAT.wood, 'post', { base: y });
    add(x + 6.6, y + 10, z + 6.6, x + 13.4, y + 12.5, z + 13.4, MAT.thatch, 'spire', { roof: 1 });
    g.watch = 1;
    house(x - 13, z + 11, 10, 7, { doors: 'ne', mat: MAT.wood, roof: MAT.wood });
    house(x - 12, z - 13, 8, 7, { doors: 'se', mat: MAT.stone, roof: MAT.dark });
    // forge chimney, permanent
    group('forge', x + 13, z - 11);
    add(x + 12, y - 1, z - 12, x + 15, y + 9, z - 9, MAT.rock, 'chimney', { base: y });
    thing('anvil', x + 9, z - 8, 1.4, 1, 0.8, MAT.rock);
    const block = (bx, bz, s, h = s) => thing('block', x + bx, z + bz, s, h, s, MAT.stone, { hp: 380 });
    block(-5, -5, 2, 1.6); block(-3, -6.5, 1.6, 2.6); block(6, 3, 2.2, 1.5); block(-7, 3, 1.8, 1.4); block(2, 9, 2, 2.2); block(16, 0, 2.5, 2.5); block(18, 3, 2, 1.5); block(-20, -2, 2.4, 2); block(4, -16, 2.6, 2.4);
    cart(x + 1, z - 9, 0); cart(x - 2, z + 14, 1); crate(x + 8, z - 3); barrel(x - 9, z - 6); barrel(x + 14, z + 4);
    palisade(x + 24, z - 14, x + 24, z + 2, 2.6); palisade(x - 6, z + 23, x + 10, z + 23, 2.6);
    thing('logs', x - 20, z + 6, 2, 1.4, 4, MAT.wood, { ax: 1 });
  }

  // ---------------- forward camps and fieldworks between the banners
  const outpost = (x, z, flip) => {
    const s = flip ? -1 : 1;
    palisade(x - 8, z + s * 6, x - 2, z + s * 6, 2.4); palisade(x + 3, z + s * 6, x + 8, z + s * 6, 2.4);
    lowWall(x + s * 9, z - 4, x + s * 9, z + 3, { h: 1.2, mat: MAT.wood, kind: 'barricade', t: 0.5 });
    tent(x - s * 3, z, flip ? 1 : 0); crate(x + s * 4, z - s * 2); barrel(x + s * 5, z + s * 2.5);
  };
  function tent(x, z, tint, ax = 0) {
    group('tent', x, z);
    const y = terrain(x, z), w = ax ? 4 : 5, d = ax ? 5 : 4;
    add(x - w / 2, y - 0.4, z - d / 2, x + w / 2, y + 3, z + d / 2, MAT.cloth, 'tent', { ax, tint, base: y, loose: 1, hp: 80 });
  }
  outpost(-62, 14, 0); outpost(62, -14, 1);
  outpost(-112, -30, 0); outpost(112, 30, 1);
  // ruined farmsteads on the flanks
  house(-62, -80, 8, 6, { doors: 'nsew', mat: MAT.stone, roof: MAT.thatch });
  house(62, 84, 8, 6, { doors: 'nsew', mat: MAT.stone, roof: MAT.thatch });
  house(-132, 84, 9, 7, { doors: 'ne', mat: MAT.wood, roof: MAT.thatch });
  house(132, -84, 9, 7, { doors: 'sw', mat: MAT.wood, roof: MAT.thatch });
  // island pickets
  for (const s of [-1, 1]) {
    lowWall(-12, s * 30, -6, s * 30, { h: 1.2, mat: MAT.wood, kind: 'barricade', t: 0.5 });
    lowWall(6, s * 30, 12, s * 30, { h: 1.2, mat: MAT.wood, kind: 'barricade', t: 0.5 });
    lowWall(s * 52, -12, s * 52, -6, { h: 1.2 }); lowWall(s * 52, 6, s * 52, 12, { h: 1.2 });
    lowWall(s * 72, s * 8, s * 72, s * 14, { h: 1.2, mat: MAT.wood, kind: 'barricade', t: 0.5 });
    fence(s * 100, s * 14, s * 100, s * 26); fence(-s * 116, s * 10, -s * 104, s * 10);
    lowWall(s * 36, s * 106, s * 44, s * 106); cart(s * 28, s * 104, 0);
    hay(s * 66, s * 30); hay(s * 68, s * 31);
    lowWall(-s * 60, s * 66, -s * 60, s * 74);
  }

  // ---------------- home camps: permanent halls, tents, open toward the field
  for (const [t, b] of BASES.entries()) {
    const s = t ? -1 : 1, X = d => b.x + s * d;
    group('hall', X(-14), 0, { team: t });
    add(X(-20), b.y - 2, -9, X(-11), b.y + 9, 9, MAT.rock, 'hall', { team: t, base: b.y });
    for (const k of [-1, 1]) {
      add(X(-13), b.y - 2, k * 12 - 3, X(-7), b.y + 14, k * 12 + 3, MAT.rock, 'keepTower', { team: t, base: b.y });
      add(X(-20), b.y - 2, k * 26 - 1, X(4), b.y + 4, k * 26 + 1, MAT.rock, 'rampart', { team: t, base: b.y, ax: 0 });
      tent(X(-4), k * 19, t, 0);
    }
    props.push({ kind: 'campfire', x: X(-4), z: 9 });
  }

  // drop pre-ruined pieces and reindex
  const kept = pieces.filter(p => !p.gone);
  const remap = new Map();
  kept.forEach((p, i) => { remap.set(p.id, i); p.id = i; });
  for (const g of groups) { g.n = 0; g.first = -1; if (g.sails !== undefined) g.sails = remap.get(g.sails); }
  for (const p of kept) { const g = groups[p.g]; if (g.first < 0) g.first = p.id; g.n++; }

  // support graph
  for (const g of groups) {
    const list = kept.slice(g.first, g.first + g.n);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = -1e9;
    for (const p of list) {
      x0 = Math.min(x0, p.x0); x1 = Math.max(x1, p.x1); z0 = Math.min(z0, p.z0); z1 = Math.max(z1, p.z1); y1 = Math.max(y1, p.y1);
      p.rooted = p.loose || p.y0 <= terrain(p.cx, p.cz) + 0.35 || !isFinite(p.hp);
      p.below = []; p.beside = [];
    }
    Object.assign(g, { x0, x1, z0, z1, y1 });
    if (g.kind === 'scatter') continue;
    for (const p of list) for (const q of list) {
      if (p === q) continue;
      const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), oz = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0), oy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
      if (Math.abs(q.y1 - p.y0) < 0.15 && ox > 0.05 && oz > 0.05) p.below.push(q.id);
      else if (oy > 0.3 && ox > -0.15 && oz > -0.15) p.beside.push(q.id);
    }
  }

  // ---------------- trees and rocks
  const clearOf = (x, z, m) => {
    for (const g of groups) if (g.n && x > g.x0 - m && x < g.x1 + m && z > g.z0 - m && z < g.z1 + m) {
      if (g.kind !== 'scatter' && g.kind !== 'low' && g.kind !== 'fence') return false;
      for (let i = g.first; i < g.first + g.n; i++) { const p = kept[i]; if (x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m) return false; }
    }
    return true;
  };
  const inField = (x, z) => FIELDS.some(f => x > f[0] - 2 && x < f[2] + 2 && z > f[1] - 2 && z < f[3] + 2);
  const groves = [[-140, -100, 0], [-40, -116, 16], [40, 116, 16], [-150, 108, 20], [150, -108, 20], [-118, 30, 12], [118, -30, 12], [-64, 84, 14], [64, -84, 0], [-30, -112, 14], [30, 112, 14], [-160, -50, 14], [160, 50, 14], [-160, 52, 14], [160, -52, 14], [56, 100, 0], [-100, 104, 16], [100, -106, 16], [-70, -30, 9], [70, 30, 9]];
  const tryTree = (x, z, type) => {
    if (Math.abs(x) > BX + 4 || Math.abs(z) > BZ + 4) return;
    if (riverDist(x, z) < 13 || roadDist(x, z) < 6 || inField(x, z)) return;
    if (POINTS.some(p => Math.hypot(p.x - x, p.z - z) < 27) || BASES.some(b => Math.hypot(b.x - x, b.z - z) < 32)) return;
    if (trees.some(t => Math.hypot(t.x - x, t.z - z) < 4.5) || !clearOf(x, z, 3)) return;
    trees.push({ x, z, y: terrain(x, z), s: R.range(0.8, 1.35), type: type ?? (R() < 0.5 ? 0 : 1), r: R() * 6.28, v: R() });
  };
  for (const [gx, gz, gr] of groves) for (let i = 0; i < gr * 1.6; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * gr; tryTree(gx + Math.cos(a) * d, gz + Math.sin(a) * d, hash2(gx, gz) < 0.5 ? (R() < 0.8 ? 1 : 0) : (R() < 0.8 ? 0 : 2)); }
  for (let i = 0; i < 160; i++) tryTree(R.range(-BX, BX), R.range(-BZ, BZ), R() < 0.15 ? 2 : undefined);
  // orchard rows near the abbey and farm
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { tryTree(118 + i * 7, -70 + j * 7, 2); }
  const tryRock = (x, z, s) => {
    if (riverDist(x, z) < 10 || roadDist(x, z) < 6 || !clearOf(x, z, s + 2)) return;
    if (POINTS.some(p => Math.hypot(p.x - x, p.z - z) < 24) || BASES.some(b => Math.hypot(b.x - x, b.z - z) < 32)) return;
    rocks.push({ x, z, y: terrain(x, z), s, r: R() * 6.28 });
  };
  for (let i = 0; i < 26; i++) { const x = R.range(50, 170), z = R.range(-120, 120), s = R.range(1.2, 2.8); tryRock(x, z, s); tryRock(-x + R.range(-6, 6), -z + R.range(-6, 6), s); }
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; tryRock(POINTS[4].x + Math.cos(a) * 31, POINTS[4].z + Math.sin(a) * 31, R.range(2.2, 3.6)); }

  // static colliders for trunks and boulders share the collision grid
  const solids = [];
  for (const t of trees) solids.push({ x0: t.x - 0.35, x1: t.x + 0.35, z0: t.z - 0.35, z1: t.z + 0.35, y0: t.y - 1, y1: t.y + 5, tree: 1 });
  for (const r of rocks) { const k = r.s * 0.75; solids.push({ x0: r.x - k, x1: r.x + k, z0: r.z - k, z1: r.z + k, y0: r.y - 1, y1: r.y + r.s * 0.8, rock: 1 }); }

  // vehicle parks
  const parks = BASES.map((b, t) => {
    const s = t ? -1 : 1;
    return [[10, -8], [10, 8], [16, -13], [18, 0], [16, 14], [4, 0]].map(([dx, dz], i) => ({ x: b.x + s * dx, z: dz * s, yaw: b.yaw }));
  });
  return { pieces: kept, groups, trees, rocks, solids, props, parks };
}

let MAP = null;
export function getMap() { return MAP || (MAP = build()); }
