// The catalogue of coal: grades, lump shapes and the integer codes that name
// a lump on the wire. Pure data and maths, shared with the realtime hub.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(...ns) {
  let h = 0x811c9dc5;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x01000193);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

// kg per cell, scrip per kg, toughness multiplies the work to hew a cell free.
export const GRADES = [
  { id: 'house', name: 'House coal', kg: 2.4, price: 1.2, tough: 1.0, note: 'Ordinary. Burns, eventually.' },
  { id: 'steam', name: 'Steam coal', kg: 2.8, price: 3.0, tough: 1.15, note: 'Dense. The railway wants it.' },
  { id: 'cannel', name: 'Cannel coal', kg: 1.9, price: 4.4, tough: 1.05, note: 'Light and waxy. Cuts clean.' },
  { id: 'brassy', name: 'Brassy coal', kg: 3.0, price: 5.0, tough: 1.3, note: 'Shot through with pyrite.' },
  { id: 'anthracite', name: 'Anthracite', kg: 3.2, price: 7.0, tough: 1.5, note: 'Hard as a landlord.' },
  { id: 'jet', name: 'Whitby jet', kg: 2.0, price: 16, tough: 1.5, note: 'Somebody will make a brooch of it.' },
];
export const DIRT_KG = 0.35; // extra weight ratio while shale clings to a lump
export const FOSSIL_BONUS = 60;

// '#' is coal. Drawn upright, as they sit in the face.
const RAW = [
  // small
  ['Cobble', ['##', '#.']],
  ['Nut', ['##']],
  ['Brick', ['##', '##']],
  ['Finger', ['###']],
  // middling
  ['Elbow', ['#.', '#.', '##']],
  ['Wedge', ['###', '.#.']],
  ['Stair', ['.##', '##.']],
  ['Kink', ['#.', '##', '.#']],
  ['Shin', ['####']],
  ['Hob', ['##', '##', '#.']],
  ['Boot', ['#..', '#..', '###']],
  ['Crutch', ['###', '.#.', '.#.']],
  ['Hook', ['##.', '#..', '##.']],
  ['Crook', ['.#.', '###', '.#.']],
  ['Stile', ['#..', '###', '..#']],
  ['Dogleg', ['##..', '.###']],
  ['Kneeler', ['#.', '##', '##']],
  ['Tongs', ['#.#', '###']],
  // heavy
  ['Anvil', ['####', '.##.']],
  ['Settle', ['#..', '###', '###']],
  ['Slab', ['###', '###']],
  ['Gallows', ['###', '#..', '#..', '#..']],
  ['Barrow', ['.##.', '####', '.#..']],
  ['Pulpit', ['##.', '###', '.##']],
  ['Yoke', ['#..#', '####']],
  ['Chimney', ['.#.', '.#.', '###', '###']],
  ['Ox', ['####', '####']],
  ['Altar', ['.###', '####', '##..']],
  ['Coffin lid', ['.#.', '###', '###', '.#.']],
  ['Grandmother', ['##..', '###.', '.###', '..#.']],
];

export function normalise(cells) {
  let mx = Infinity, my = Infinity;
  for (const [x, y] of cells) {
    if (x < mx) mx = x;
    if (y < my) my = y;
  }
  return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
export function bounds(cells) {
  let w = 0, h = 0;
  for (const [x, y] of cells) {
    if (x >= w) w = x + 1;
    if (y >= h) h = y + 1;
  }
  return { w, h };
}

export const SHAPES = RAW.map(([name, rows], id) => {
  const cells = [];
  rows.forEach((r, y) => [...r].forEach((c, x) => c === '#' && cells.push([x, y])));
  const n = normalise(cells);
  const size = n.length <= 3 ? 0 : n.length <= 5 ? 1 : 2;
  return { id, name, cells: n, size, n: n.length, ...bounds(n) };
});
// The 2x2 brick reads as small enough to be a starter; keep classes by count.
export const BY_SIZE = [0, 1, 2].map((s) => SHAPES.filter((sh) => sh.size === s).map((sh) => sh.id));

// Orientation 0..7: low two bits quarter turns clockwise, bit 2 mirrors first.
const turned = new Map();
export function orient(shape, o) {
  const key = shape * 8 + o;
  let r = turned.get(key);
  if (r) return r;
  let cells = SHAPES[shape].cells.map(([x, y]) => [o & 4 ? -x : x, y]);
  for (let i = 0; i < (o & 3); i++) cells = cells.map(([x, y]) => [-y, x]);
  cells = normalise(cells);
  r = { cells, ...bounds(cells) };
  turned.set(key, r);
  return r;
}
export const rotate = (o, dir = 1) => (o & 4) | (((o & 3) + dir + 4) & 3);
// Mirroring after rotation equals mirroring first and reversing the turn.
export const flip = (o) => ((o ^ 4) & 4) | ((4 - (o & 3)) & 3);

// code = shape (6 bits) | grade (3) | dirt (1) | fossil (1) | variant (4)
export const MAX_CODE = (1 << 15) - 1;
export const encode = ({ shape, grade, dirt = 0, fossil = 0, v = 0 }) =>
  shape | (grade << 6) | ((dirt ? 1 : 0) << 9) | ((fossil ? 1 : 0) << 10) | ((v & 15) << 11);
export function decode(code) {
  return { shape: code & 63, grade: (code >> 6) & 7, dirt: (code >> 9) & 1, fossil: (code >> 10) & 1, v: (code >> 11) & 15 };
}
export function validCode(code) {
  if (!Number.isSafeInteger(code) || code < 0 || code > MAX_CODE) return false;
  const d = decode(code);
  return d.shape < SHAPES.length && d.grade < GRADES.length;
}
export function lumpKg(code) {
  const d = decode(code);
  const kg = SHAPES[d.shape].n * GRADES[d.grade].kg * (d.dirt ? 1 + DIRT_KG : 1);
  return Math.round(kg * 10) / 10;
}
export function lumpValue(code) {
  const d = decode(code), g = GRADES[d.grade];
  return Math.round(SHAPES[d.shape].n * g.kg * g.price * (d.dirt ? 0.8 : 1)) + (d.fossil ? FOSSIL_BONUS : 0);
}
export function lumpName(code) {
  const d = decode(code);
  return `${d.dirt ? 'Dirty ' : ''}${d.dirt ? GRADES[d.grade].name.toLowerCase() : GRADES[d.grade].name} ${SHAPES[d.shape].name.toLowerCase()}`;
}
export const clean = (code) => code & ~(1 << 9);
export const WORK_PER_CELL = 48;
export function lumpWork(code) {
  const d = decode(code);
  return Math.round(30 + SHAPES[d.shape].n * WORK_PER_CELL * GRADES[d.grade].tough);
}

// Splitting a lump on the floor yields two smaller catalogue lumps holding
// one cell less in total: the price of impatience is slack and dust.
export function halves(code) {
  const d = decode(code), n = SHAPES[d.shape].n;
  if (n < 5) return null;
  const keep = n - 1, a = Math.ceil(keep / 2), b = keep - a;
  const pick = (count, salt) => {
    const opts = SHAPES.filter((s) => s.n === count);
    return opts[hash(code, salt) % opts.length].id;
  };
  return [
    encode({ ...d, shape: pick(a, 1), v: d.v + 5 }),
    encode({ ...d, shape: pick(b, 2), fossil: 0, v: d.v + 11 }),
  ];
}
