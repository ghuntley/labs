// Where each place is weathered, marked and cluttered. Pure placement; js/dress.js draws it.
import { rng, clamp } from './util.js';
import { inside, free } from './layout.js';

export const DECAL = { crack: 0, crack2: 1, stain: 2, drips: 3, scorch: 4, moss: 5, crem: 6, puddle: 7, glyph: 8, glyph2: 9, sigil: 10, steps: 11, litter: 12, gouge: 13, chip: 14, soot: 15 };
// tint, opacity, roughness, size range in metres
export const DECAL_LOOK = {
  crack: ['#2a2420', 0.85, 0.9, [1.2, 3]], crack2: ['#2a2420', 0.8, 0.9, [1, 2.6]], stain: ['#3a2e24', 0.45, 0.8, [1.5, 4]], drips: ['#3a3028', 0.6, 0.7, [1.2, 2.4]],
  scorch: ['#141010', 0.85, 0.95, [2, 4.5]], moss: ['#4a5028', 0.7, 0.95, [1, 2.6]], crem: ['#7a6248', 0.45, 0.9, [1.5, 3.5]], puddle: ['#1c1a18', 0.75, 0.05, [1.5, 3.5]],
  glyph: ['#d8ccb0', 0.7, 0.85, [0.9, 1.5]], glyph2: ['#7a2018', 0.7, 0.85, [0.9, 1.5]], sigil: ['#2a2420', 0.7, 0.8, [2.5, 4]], steps: ['#2e261e', 0.5, 0.9, [2.2, 3]],
  litter: ['#7a6038', 0.75, 0.9, [1, 2.2]], gouge: ['#2a2420', 0.75, 0.9, [0.8, 1.8]], chip: ['#6a5a4a', 0.7, 0.95, [0.8, 1.8]], soot: ['#100c0a', 0.75, 0.95, [1.4, 2.4]],
};

// age: [grime, dust, growth, overall]; floor and wall decals; clutter for the open floor (flat) and for edges (piled).
const OUT = { grime: '#4a3a2a', dust: '#a08a70', grow: '#4a5028' };
export const DRESS = {
  plains: { ...OUT, age: [0.6, 0.6, 0.15, 0.8], floor: ['crack', 'crack2', 'crem', 'crem', 'stain', 'gouge'], n: 34, flat: ['pebble', 'pebble', 'shard', 'bud'], pile: ['rubble', 'pebble', 'bud'], ground: 'ground' },
  chasm: { ...OUT, grime: '#2e2a20', age: [0.8, 0.2, 0.9, 0.9], floor: ['moss', 'puddle', 'puddle', 'litter', 'stain', 'crem'], n: 40, flat: ['pebble', 'bone', 'shard', 'twig'], pile: ['rubble', 'bone', 'plank', 'spear', 'shield'], ground: 'mud' },
  warcamp: { ...OUT, age: [0.8, 0.6, 0.05, 0.8], floor: ['stain', 'steps', 'steps', 'crem', 'scorch', 'litter', 'glyph2'], n: 40, flat: ['pebble', 'straw', 'chipwood', 'straw'], pile: ['sack', 'keg', 'box', 'rope', 'pot', 'spear'], ground: 'dirt' },
  battlefield: { ...OUT, grime: '#2a2420', dust: '#6a6058', age: [0.9, 0.7, 0, 1], floor: ['scorch', 'scorch', 'crack', 'gouge', 'stain', 'steps'], n: 50, flat: ['pebble', 'shard', 'arrow', 'chipwood'], pile: ['rubble', 'spear', 'shield', 'plank', 'arrow'], ground: 'ash' },
  village: { ...OUT, age: [0.6, 0.4, 0.5, 0.7], floor: ['steps', 'litter', 'crem', 'stain', 'moss', 'puddle'], n: 34, flat: ['pebble', 'straw', 'twig', 'bud'], pile: ['sack', 'pot', 'keg', 'logs', 'box', 'stool'], ground: 'dirt' },
  wilds: { ...OUT, age: [0.5, 0.3, 0.7, 0.8], floor: ['moss', 'litter', 'crem', 'crack', 'litter'], n: 34, flat: ['pebble', 'twig', 'bud', 'bud'], pile: ['rubble', 'logs', 'bud'], ground: 'ground' },
  city: { ...OUT, age: [0.6, 0.4, 0.15, 0.7], floor: ['crack', 'stain', 'crem', 'litter', 'sigil', 'crack2'], n: 34, flat: ['pebble', 'straw', 'paper'], pile: ['pot', 'sack', 'keg', 'box', 'urn', 'stool'], ground: 'paving' },
  market: { ...OUT, age: [0.6, 0.4, 0.15, 0.7], floor: ['stain', 'litter', 'litter', 'crack', 'crem', 'steps'], n: 40, flat: ['straw', 'fruit', 'paper', 'straw'], pile: ['sack', 'basket', 'pot', 'box', 'keg', 'fruitpile'], ground: 'paving' },
  shore: { ...OUT, grime: '#4a4438', dust: '#b0a088', age: [0.5, 0.5, 0.4, 0.8], floor: ['steps', 'litter', 'puddle', 'steps', 'crem'], n: 22, flat: ['shellbit', 'pebble', 'twig', 'shellbit'], pile: ['logs', 'rope', 'keg', 'rubble'], ground: 'sand' },
  ship: { ...OUT, grime: '#3a3028', dust: '#a8a090', age: [0.6, 0.2, 0.1, 0.7], floor: ['stain', 'gouge', 'puddle', 'stain'], n: 14, flat: ['chipwood'], pile: ['rope', 'sack', 'keg', 'box', 'rope'], ground: 'planks' },
  sky: { ...OUT, age: [0.3, 0.3, 0, 0.5], floor: [], n: 0, flat: [], pile: [], ground: 'ground' },
  shadesmar: { grime: '#1a1828', dust: '#4a4860', grow: '#3a4a80', age: [0.3, 0.3, 0, 0.5], floor: ['crack', 'sigil', 'crack2'], n: 18, flat: ['bead', 'bead', 'shard'], pile: ['shard', 'bead'], ground: 'obsidian' },
  vision: { ...OUT, age: [0.4, 0.4, 0.1, 0.6], floor: ['crack', 'crack2', 'sigil', 'glyph'], n: 18, flat: ['pebble', 'shard'], pile: ['rubble'], ground: 'marble' },
  palace: { ...OUT, grime: '#5a4a3a', age: [0.25, 0.2, 0, 0.5], floor: ['crack2', 'stain', 'sigil'], wall: ['glyph', 'sigil', 'crack2'], n: 12, flat: [], pile: ['urn', 'candelabra', 'cushion', 'stool'], ground: 'marble' },
  library: { ...OUT, grime: '#4a3a2a', age: [0.35, 0.5, 0, 0.6], floor: ['stain', 'gouge', 'sigil'], wall: [], n: 12, flat: ['paper', 'paper'], pile: ['books', 'books', 'scrolls', 'stool', 'candles', 'box'], ground: 'planks' },
  chamber: { ...OUT, age: [0.45, 0.4, 0, 0.6], floor: ['stain', 'gouge', 'crack2'], wall: ['chip', 'crack', 'glyph', 'drips', 'chip'], n: 12, flat: ['paper'], pile: ['books', 'pot', 'candles', 'basket', 'stool', 'box', 'sack'], ground: 'planks' },
  tavern: { ...OUT, grime: '#3a2a1c', age: [0.7, 0.4, 0, 0.8], floor: ['stain', 'gouge', 'litter', 'stain', 'gouge', 'puddle'], wall: ['drips', 'crack', 'glyph2', 'soot', 'gouge'], n: 16, flat: ['straw', 'straw', 'mug'], pile: ['keg', 'sack', 'stool', 'pot', 'logs', 'box'], ground: 'planks' },
  prison: { ...OUT, grime: '#24221e', dust: '#5a5650', age: [1, 0.6, 0.35, 1], floor: ['stain', 'puddle', 'crack', 'moss', 'gouge', 'glyph2'], wall: ['drips', 'drips', 'crack', 'moss', 'gouge', 'glyph2', 'soot'], n: 26, flat: ['straw', 'bone', 'pebble', 'straw'], pile: ['rubble', 'pot', 'bone', 'mug', 'sack'], ground: 'blocks' },
  tower: { ...OUT, grime: '#5a4636', age: [0.3, 0.5, 0, 0.6], floor: ['crack2', 'stain', 'sigil', 'crack'], wall: ['glyph', 'sigil', 'crack2', 'drips'], n: 16, flat: ['pebble'], pile: ['urn', 'box', 'sack', 'candelabra', 'rubble'], ground: 'marble' },
  depths: { grime: '#1c1a20', dust: '#4a4650', grow: '#2e4a44', age: [0.7, 0.4, 0.4, 0.9], floor: ['crack', 'puddle', 'crack2', 'sigil', 'stain'], n: 30, flat: ['pebble', 'shard', 'bone'], pile: ['rubble', 'shard', 'bone'], ground: 'ground' },
};

/** Height of each kind of clutter in metres; anything on the open floor stays below the ankle. */
export const CLUTTER_H = { pebble: 0.08, shard: 0.07, bud: 0.12, bone: 0.06, twig: 0.04, straw: 0.02, chipwood: 0.04, arrow: 0.1, paper: 0.01, fruit: 0.09, shellbit: 0.04, bead: 0.05, mug: 0.13,
  rubble: 0.35, plank: 0.12, spear: 1.5, shield: 0.6, sack: 0.5, keg: 0.6, box: 0.45, rope: 0.15, pot: 0.45, logs: 0.45, stool: 0.45, urn: 0.8, basket: 0.4, fruitpile: 0.5, candelabra: 1.4, cushion: 0.15, books: 0.35, scrolls: 0.2, candles: 0.25 };

/**
 * Lays out decals and clutter for a level. `room` is { X, Z, h, open } for walled interiors.
 * Returns { floor: [{kind,x,z,s,ry}], wall: [{kind,x,y,z,s,nx,nz}], clutter: [{kind,x,z,ry,s,seed}] }.
 */
export function dressPlan(L, amount = 1, room = null, D = DRESS[L.env] || DRESS.plains) {
  const R = rng(`dress:${L.env}:${L.seed}`), out = { floor: [], wall: [], clutter: [] };
  if (!D.n) return out;
  const edgePt = (inset) => {
    if (L.round) { const a = R() * 6.2832, k = 1 - inset / Math.min(L.hx, L.hz); return [Math.cos(a) * L.hx * k, Math.sin(a) * L.hz * k]; }
    const hx = (room ? room.X : L.hx) - inset, hz = (room ? room.Z : L.hz) - inset, s = R.int(0, room?.open ? 2 : 3);
    return s === 0 ? [-hx, R.range(-hz, hz)] : s === 1 ? [hx, R.range(-hz, hz)] : s === 2 ? [R.range(-hx, hx), hz] : [R.range(-hx, hx), -hz];
  };
  const anyPt = k => { for (let i = 0; i < 20; i++) { const x = R.range(-1, 1) * L.hx * k, z = R.range(-1, 1) * L.hz * k; if (inside(L, x, z, 0.5)) return [x, z]; } return [0, 0]; };
  const clearStart = (x, z, r) => Math.hypot(x - L.start.x, z - L.start.z) > r;

  // floor decals, a third of them gathered around obstacles
  let sigils = 0;
  for (let i = 0, n = Math.round(D.n * amount); i < n; i++) {
    let kind = R.pick(D.floor); if (kind === 'sigil' && sigils++) kind = D.floor[0];
    let [x, z] = anyPt(1);
    if (kind === 'sigil') { x = 0; z = -L.hz * 0.35; }
    else if (i % 3 === 0 && L.solids.length) { const o = R.pick(L.solids), a = R() * 6.28; x = o.x + Math.cos(a) * o.r; z = o.z + Math.sin(a) * o.r; }
    const [a, b] = DECAL_LOOK[kind][3];
    out.floor.push({ kind, x, z, s: R.range(a, b), ry: kind === 'steps' ? Math.atan2(x, z) + R.range(-0.4, 0.4) : R() * 6.28 });
  }
  if (room && D.wall?.length) {
    for (let i = 0, n = Math.round((room.X + room.Z) * 0.7 * amount); i < n; i++) {
      const kind = R.pick(D.wall), side = R.int(0, room.open ? 2 : 3), [a, b] = DECAL_LOOK[kind][3], s = Math.min(R.range(a, b), room.h * 0.6);
      const along = R.range(-1, 1), tall = kind === 'drips' || kind === 'soot' ? 1.6 : 1;
      let y = kind === 'drips' ? room.h - s * tall * 0.5 - 0.5 : kind === 'moss' ? s * 0.5 + 0.3 : kind.startsWith('glyph') || kind === 'sigil' ? Math.min(room.h * 0.5, 1.5 + s * 0.5) : R.range(s * 0.5 + 0.5, Math.max(s * 0.5 + 0.6, Math.min(room.h - s, 5)));
      y = clamp(y, s * tall * 0.5, room.h - s * tall * 0.5);
      const [x, z, nx, nz] = side === 0 ? [-room.X, along * (room.Z - s), 1, 0] : side === 1 ? [room.X, along * (room.Z - s), -1, 0] : side === 2 ? [along * (room.X - s), room.Z, 0, -1] : [along * (room.X - s), -room.Z, 0, 1];
      out.wall.push({ kind, x, y, z, s, tall, nx, nz });
    }
  }

  const add = (kind, x, z, s = 1) => out.clutter.push({ kind, x, z, ry: R() * 6.28, s: s * R.range(0.75, 1.3), seed: Math.floor(R() * 1e6) });
  const area = L.hx * L.hz * (L.round ? 3.14 : 4);
  // flat scatter in loose drifts
  if (D.flat.length) for (let i = 0, n = Math.round(Math.min(60, area / (room ? 90 : 40)) * amount); i < n; i++) {
    const [cx, cz] = anyPt(1), kind = R.pick(D.flat), m = kind === 'paper' ? R.int(1, 2) : R.int(2, 6);
    for (let k = 0; k < m; k++) { const x = cx + R.range(-1.5, 1.5), z = cz + R.range(-1.5, 1.5); if (free(L, x, z, 0.2) && clearStart(x, z, 1.5)) add(kind === 'arrow' || kind === 'mug' ? (k ? D.flat[0] : kind) : kind, x, z); }
  }
  // piles against walls and beside obstacles
  if (D.pile.length) {
    const taken = [];
    const pile = (cx, cz) => {
      if (taken.some(t => Math.hypot(t[0] - cx, t[1] - cz) < 2.5) || !clearStart(cx, cz, 4)) return; taken.push([cx, cz]);
      const kind = R.pick(D.pile), m = CLUTTER_H[kind] > 0.7 ? 1 : R.int(2, 4);
      for (let k = 0; k < m; k++) {
        const x = cx + (k ? R.range(-0.8, 0.8) : 0), z = cz + (k ? R.range(-0.8, 0.8) : 0);
        if (room && (Math.abs(x) > room.X - 0.4 || Math.abs(z) > room.Z - 0.4)) continue;
        if (L.solids.some(o => Math.hypot(o.x - x, o.z - z) < o.r * 0.8)) continue;
        add(k && R() < 0.4 ? R.pick(D.pile.filter(p => CLUTTER_H[p] <= 0.7).concat(kind)) : kind, x, z);
      }
    };
    const per = 2 * (L.hx + L.hz) * 1.6;
    for (let i = 0, n = Math.round(Math.min(28, per / 7) * amount); i < n; i++) { const [x, z] = edgePt(room ? R.range(0.6, 1.1) : R.range(-1.5, 1)); pile(x, z); }
    for (const o of L.solids) {
      if (R() > 0.6 * amount || /mast|pillar|column|statue|brazier/.test(o.model)) continue;
      // tuck piles on the side away from the middle of the floor
      const a = Math.atan2(o.z, o.x) + R.range(-1.2, 1.2); pile(o.x + Math.cos(a) * (o.r + 0.3), o.z + Math.sin(a) * (o.r + 0.3));
    }
  }
  return out;
}

/**
 * Bakes a top-down field over a square of `size` metres: contact occlusion in alpha and spilled light in rgb.
 * feet: [{x, z, hx, hz, ry, k}] footprints; glows: [{x, z, r, c:[r,g,b]}].
 */
export function bakeField(size, N, feet, glows, walls = null) {
  const occ = new Float32Array(N * N), col = new Float32Array(N * N * 3), px = size / N, toI = v => (v / size + 0.5) * N, toW = i => ((i + 0.5) / N - 0.5) * size;
  const span = (c, r) => [Math.max(0, Math.floor(toI(c - r))), Math.min(N - 1, Math.ceil(toI(c + r)))];
  for (const f of feet) {
    const soft = f.soft ?? clamp(Math.min(f.hx, f.hz) * 0.8, 0.35, 1.4), R = Math.hypot(f.hx, f.hz) + soft, c = Math.cos(f.ry || 0), s = Math.sin(f.ry || 0);
    const [i0, i1] = span(f.x, R), [j0, j1] = span(f.z, R);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = toW(i) - f.x, dz = toW(j) - f.z, lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c);
      let d; if (f.round) d = (Math.hypot(lx / f.hx, lz / f.hz) - 1) * Math.min(f.hx, f.hz); else { const qx = lx - f.hx, qz = lz - f.hz; d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0); }
      const t = clamp(1 - (d + px * 0.5) / soft, 0, 1), v = t * t * (f.k ?? 0.6), o = j * N + i; occ[o] = 1 - (1 - occ[o]) * (1 - v);
    }
  }
  if (walls) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = toW(i), z = toW(j), d = Math.min(walls.X - Math.abs(x), walls.open ? walls.Z - z : walls.Z - Math.abs(z)), t = clamp(1 - d / 1.8, 0, 1), o = j * N + i;
    occ[o] = 1 - (1 - occ[o]) * (1 - t * t * 0.5);
  }
  for (const g of glows) {
    const [i0, i1] = span(g.x, g.r), [j0, j1] = span(g.z, g.r);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const t = clamp(1 - Math.hypot(toW(i) - g.x, toW(j) - g.z) / g.r, 0, 1), w = t * t; for (let k = 0; k < 3; k++) col[(j * N + i) * 3 + k] += g.c[k] * w; }
  }
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(clamp(col[i * 3 + k], 0, 1) * 255); data[i * 4 + 3] = Math.round(clamp(occ[i], 0, 0.85) * 255); }
  return data;
}
