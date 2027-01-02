// Dresses each place with the small things people leave about and the marks wear leaves behind.
// Pure placement: gfx/dressing.js turns the result into meshes. Nothing here blocks movement.
import { rng, hashStr, clamp } from './util.js';

// Cell order of assets/tex/decals.webp, painted by tests/feed/art/decals.py.
export const DECALS = ['crack', 'oil', 'stain', 'spill', 'manhole', 'grate', 'scuff', 'arrow', 'hazard', 'pad', 'leaves', 'drips', 'moss', 'vent',
  'poster1', 'poster2', 'poster3', 'tag', 'gum', 'patch', 'dirt', 'prints', 'stickers', 'notice', 'cross', 'star'];
export const DECAL_GRID = [6, 5];

// Footprint radius of each piece of clutter. Anything marked tall is kept to the edges of a space.
export const PIECES = {
  litter: 0.5, litter2: 0.4, flyer: 0.45, confetti: 0.6, leaves: 0.7, pebbles: 0.5, twigs: 0.45, seaweed: 0.6, bottle: 0.3, towel: 0.9, cable: 0.8, laundry: 0.5, paperPile: 0.5, scrap: 0.7,
  snowLump: [0.9], trashBin: [0.35], wheelieBin: [0.45], bags: [0.6], cone: [0.25], bollard: [0.2], hydrant: [0.25], crates: [0.8], pallet: [0.8], cartons: [0.6], shopBags: [0.4],
  bookPile: [0.25], backpack: [0.25], shoes: [0.2], toys: [0.4], suitcase: [0.3], wetSign: [0.25], iceBox: [0.4], tyre: [0.4], logPile: [0.7], kiosk: [0.5], plantPot: [0.35], gnome: [0.15], hoseReel: [0.3],
};
// How many of one kind a place can stand.
const MOST = { wetSign: 1, kiosk: 2, hydrant: 1, gnome: 1, hoseReel: 1, iceBox: 1, tyre: 2, trashBin: 2, wheelieBin: 3, towel: 2, cable: 3, laundry: 2, logPile: 2, pallet: 2, suitcase: 4, shoes: 2, toys: 2, bags: 3, scrap: 4,
  manhole: 2, grate: 3, arrow: 3, hazard: 3, cross: 1, star: 4, patch: 3, tag: 2, poster1: 2, poster2: 2, poster3: 2, notice: 2, stickers: 2, vent: 3, prints: 6, spill: 4 };
const most = (k, dflt = 99) => MOST[k] ?? dflt;
const radius = m => (Array.isArray(PIECES[m]) ? PIECES[m][0] : PIECES[m] || 0.3);
const POSTERS = ['poster1', 'poster2', 'poster3'];
// size in metres of each kind of decal
const SIZE = { crack: 3, oil: 1.8, stain: 1.6, spill: 0.8, manhole: 0.9, grate: 0.7, scuff: 1.6, arrow: 1.6, hazard: 2.4, pad: 4.5, leaves: 2.4, drips: 2.2, moss: 1.8, vent: 0.9,
  poster1: 1.1, poster2: 1.1, poster3: 1.1, tag: 2.2, gum: 2, patch: 3.5, dirt: 3, prints: 2.6, stickers: 0.5, notice: 0.5, cross: 1.2, star: 1.8 };

// small: scattered anywhere. edge: tucked against walls and obstacles. top: set on tables.
// floor, wall: decals. n scales the amount.
const THEMES = {
  strip: { small: ['litter', 'litter', 'litter2', 'flyer', 'confetti'], edge: ['trashBin', 'kiosk', 'shopBags', 'cartons', 'bags', 'suitcase'], floor: ['gum', 'scuff', 'grate', 'star', 'star', 'stain', 'manhole', 'hazard', 'crack'], wall: [...POSTERS, 'tag', 'vent', 'drips', 'drips', 'stickers'], n: 1.3 },
  dealer: { small: ['flyer', 'leaves'], edge: ['cone', 'cone', 'bollard', 'trashBin', 'plantPot'], floor: ['oil', 'oil', 'crack', 'patch', 'arrow', 'grate', 'stain'], wall: [], n: 0.6, pads: true },
  creville: { small: ['leaves', 'leaves', 'twigs', 'pebbles', 'litter', 'flyer'], edge: ['wheelieBin', 'wheelieBin', 'gnome', 'hoseReel', 'bags', 'hydrant', 'plantPot'], floor: ['leaves', 'dirt'], road: ['crack', 'crack', 'patch', 'manhole', 'oil', 'grate'], wall: ['drips', 'moss', 'crack'], n: 1.2, age: 1.5 },
  farm: { small: ['pebbles', 'twigs', 'leaves', 'litter'], edge: ['crates', 'pallet', 'crates', 'hoseReel', 'iceBox'], floor: ['dirt', 'stain'], wall: ['moss', 'drips'], n: 0.7 },
  shore: { small: ['seaweed', 'seaweed', 'bottle', 'litter', 'pebbles', 'twigs', 'scrap'], edge: ['tyre', 'scrap', 'iceBox', 'bags'], floor: ['stain', 'dirt'], wall: [], n: 0.9, age: 1.4 },
  plaza: { small: ['leaves', 'leaves', 'flyer', 'litter', 'litter2'], edge: ['trashBin', 'backpack', 'bollard', 'cone', 'plantPot'], floor: ['leaves', 'crack', 'gum', 'grate', 'stain', 'scuff'], road: ['crack', 'patch', 'oil'], wall: ['drips', 'moss', 'crack', 'stickers', 'poster2'], n: 1 },
  pool: { small: ['leaves', 'towel', 'confetti'], edge: ['iceBox', 'plantPot', 'hoseReel'], floor: ['leaves'], wall: [], n: 0.5, age: 0.6 },
  mountain: { small: ['twigs', 'pebbles'], edge: ['snowLump', 'snowLump', 'logPile', 'crates', 'trashBin'], floor: ['prints', 'prints'], road: ['dirt'], wall: [], n: 0.9 },
  dream: { small: ['leaves', 'flyer'], edge: [], floor: ['crack', 'leaves'], wall: POSTERS, n: 0.6 },
  porch: { small: ['confetti'], edge: [], floor: ['spill', 'scuff'], wall: [], n: 0.6 },
  tower: { small: [], edge: [], floor: ['stain', 'scuff'], wall: [], n: 0.5 },
  // indoors
  terminal: { small: ['litter', 'flyer', 'litter2'], edge: ['suitcase', 'suitcase', 'trashBin', 'wetSign', 'kiosk', 'cartons'], floor: ['scuff', 'gum', 'arrow', 'hazard', 'grate', 'stain'], wall: ['vent', 'drips', 'hazard', ...POSTERS], n: 1, age: 1.2 },
  hotel: { small: ['litter', 'laundry'], edge: ['suitcase', 'shoes', 'backpack'], top: ['snackStuff'], floor: ['stain'], wall: ['stain', 'crack', 'notice'], n: 1, age: 1.3 },
  lounge: { small: [], edge: [], floor: ['scuff', 'scuff', 'star'], wall: ['scuff', 'hazard', 'vent'], n: 1.2, age: 1.4 },
  snack: { small: ['litter', 'litter2'], edge: ['trashBin'], top: ['snackStuff'], floor: ['spill', 'scuff'], wall: [], n: 0.8 },
  club: { small: ['confetti', 'litter2', 'cable'], edge: ['crates', 'cable'], floor: ['scuff', 'spill', 'hazard'], wall: ['tag', 'poster1', 'poster3', 'vent', 'drips'], n: 0.9, age: 1.2 },
  ward: { small: [], edge: ['wetSign'], top: ['medStuff'], floor: ['scuff', 'cross'], wall: ['notice', 'vent'], n: 0.6, age: 0.4 },
  icu: { small: [], edge: [], top: ['medStuff'], floor: ['scuff'], wall: ['notice'], n: 0.5, age: 0.3 },
  waiting: { small: ['flyer'], edge: ['wetSign', 'trashBin'], top: ['medStuff', 'deskStuff'], floor: ['scuff', 'cross', 'arrow'], wall: ['notice', 'vent'], n: 0.7, age: 0.4 },
  garden: { small: ['leaves', 'twigs'], edge: [], floor: ['crack', 'leaves', 'dirt'], wall: ['crack', 'drips', 'moss'], n: 0.8, age: 1.5 },
  bedroom: { small: ['laundry', 'flyer'], edge: ['shoes', 'backpack', 'toys'], top: ['deskStuff', 'mug'], floor: ['stain'], wall: ['poster2', 'poster3', 'stickers'], n: 1 },
  home: { small: [], edge: ['toys', 'shoes', 'backpack'], top: ['mug', 'snackStuff', 'deskStuff'], floor: ['scuff'], wall: [], n: 0.7, age: 0.5 },
  party: { small: ['confetti', 'confetti', 'litter2'], edge: ['shoes', 'iceBox'], top: ['snackStuff'], floor: ['spill', 'scuff'], wall: [], n: 1.2 },
  mall: { small: ['flyer', 'litter'], edge: ['shopBags', 'shopBags', 'trashBin', 'wetSign'], top: ['snackStuff'], floor: ['star', 'scuff', 'arrow'], wall: [...POSTERS, 'vent'], n: 0.8, age: 0.4 },
  school: { small: ['flyer'], edge: ['backpack', 'backpack', 'trashBin'], top: ['deskStuff'], floor: ['scuff', 'gum'], wall: ['notice', 'poster1', 'poster2'], n: 1 },
  durn: { small: ['paperPile', 'flyer', 'cable'], edge: ['bookPile', 'bookPile', 'cartons'], top: ['deskStuff', 'mug'], floor: ['stain', 'scuff'], wall: ['crack', 'stain', 'notice'], n: 1.3, age: 1.5 },
  vroom: { small: ['flyer'], edge: ['bookPile', 'shoes'], top: ['mug'], floor: ['stain'], wall: ['notice'], n: 0.6, age: 1 },
  attic: { small: ['paperPile'], edge: ['cartons', 'bookPile', 'suitcase'], top: [], floor: ['dirt', 'stain'], wall: ['crack', 'stain'], n: 1, age: 1.6 },
  lodge: { small: [], edge: ['suitcase', 'logPile', 'shoes'], top: ['mug'], floor: ['scuff'], wall: ['stain'], n: 0.8, age: 1.2 },
};
export const themeOf = L => (L.course || L.fixed ? null : THEMES[L.id] || null);
export const clutterModels = L => { const t = themeOf(L); return t ? [...new Set([...t.small, ...t.edge, ...(t.top || [])])] : []; };

const BARE = new Set(['glow', 'lit', 'pulse', 'floorfx', 'screen', 'monitor', 'pane', 'stars', 'glass', 'clear', 'pool', 'art', 'leaf', 'vine', 'banner', 'cloth', 'wool', 'goods', 'books', 'leather', 'chrome', 'meat']);
const SOFT = new Set(['carpet']);
const WALLS = /^(plaster|stucco|concrete|ribbed|wallpaper|hullp|brick|siding|oldsiding|stone|panel|raw|facade|tile|white|gloss)$/;

// What stands where, read off the triangles of the scenery.
export class Survey {
  constructor(x0, z0, x1, z1, cell = 0.25) {
    while (((x1 - x0) / cell) * ((z1 - z0) / cell) > 90000) cell *= 1.25;
    Object.assign(this, { x0, z0, cell, W: Math.ceil((x1 - x0) / cell), H: Math.ceil((z1 - z0) / cell) });
    const n = this.W * this.H;
    this.top = new Float32Array(n).fill(-1e9); this.kind = new Uint8Array(n); this.light = new Float32Array(n * 3); this.walls = new Map(); this.lit = false;
  }
  // Adds triangles. m is an optional column-major 4x4. kind: material name. B: baked light per vertex.
  add(P, I, kind, m, B, ceiling = 2.3, walls = true) {
    const c = this.cell, flag = BARE.has(kind) ? 2 : SOFT.has(kind) ? 3 : 1, wally = walls && WALLS.test(kind);
    if (B) this.lit = true;
    const v = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let t = 0; t < I.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const i = I[t + k] * 3, x = P[i], y = P[i + 1], z = P[i + 2];
        if (m) { v[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; v[k * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; v[k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
        else { v[k * 3] = x; v[k * 3 + 1] = y; v[k * 3 + 2] = z; }
      }
      const ax = v[0], ay = v[1], az = v[2], ux = v[3] - ax, uy = v[4] - ay, uz = v[5] - az, wx = v[6] - ax, wy = v[7] - ay, wz = v[8] - az;
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) continue;
      nx /= l; ny /= l; nz /= l;
      const lo = Math.min(ay, v[4], v[7]), hi = Math.max(ay, v[4], v[7]);
      if (Math.abs(ny) < 0.05 && walls) this.wall(v, nx, nz, l / 2, wally, B, I[t]);
      if (lo > ceiling) continue;
      const minx = Math.min(ax, v[3], v[6]), maxx = Math.max(ax, v[3], v[6]), minz = Math.min(az, v[5], v[8]), maxz = Math.max(az, v[5], v[8]);
      const i0 = Math.max(0, Math.floor((minx - this.x0) / c)), i1 = Math.min(this.W - 1, Math.floor((maxx - this.x0) / c));
      const j0 = Math.max(0, Math.floor((minz - this.z0) / c)), j1 = Math.min(this.H - 1, Math.floor((maxz - this.z0) / c));
      if (i0 > i1 || j0 > j1) continue;
      if (Math.abs(ny) < 0.3) {
        // upright faces occupy the cells they pass through
        const steps = Math.min(400, Math.ceil(Math.max(maxx - minx, maxz - minz) / (c * 0.7)) + 1), y = Math.min(hi, ceiling);
        const far = Math.hypot(ux, uz) > Math.hypot(wx, wz) ? 3 : 6;
        for (let s = 0; s <= steps; s++) {
          const f = s / steps, q = this.at(ax + (v[far] - ax) * f, az + (v[far + 2] - az) * f);
          if (q >= 0 && y > this.top[q] + 0.03) { this.top[q] = y; this.kind[q] = 4; }
        }
        continue;
      }
      if (ny < 0) continue;
      const det = ux * wz - wx * uz;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = this.x0 + (i + 0.5) * c - ax, pz = this.z0 + (j + 0.5) * c - az;
        const a = (px * wz - wx * pz) / det, b = (ux * pz - px * uz) / det;
        if (a < -0.01 || b < -0.01 || a + b > 1.01) continue;
        const y = ay + uy * a + wy * b, q = j * this.W + i;
        if (y > ceiling || y < this.top[q] - (this.kind[q] === 4 ? 0.05 : 0.001)) continue;
        this.top[q] = y; this.kind[q] = Math.abs(ny) < 0.97 ? 4 : flag;
        if (B) for (let k = 0; k < 3; k++) this.light[q * 3 + k] = B[I[t] * 3 + k] * (1 - a - b) + B[I[t + 1] * 3 + k] * a + B[I[t + 2] * 3 + k] * b;
      }
    }
  }
  // Gathers upright triangles into the planes they lie in.
  wall(v, nx, nz, area, ok, B, i) {
    const ang = Math.round(Math.atan2(nx, nz) / (Math.PI / 36)), d = nx * v[0] + nz * v[2], key = ang * 100000 + Math.round(d * 20);
    let w = this.walls.get(key);
    if (!w) { const a = ang * Math.PI / 36; this.walls.set(key, w = { nx: Math.sin(a), nz: Math.cos(a), d, area: 0, tris: [] }); }
    const tx = w.nz, tz = -w.nx, s = [0, 1, 2].map(k => v[k * 3] * tx + v[k * 3 + 2] * tz);
    w.tris.push([s[0], v[1], s[1], v[4], s[2], v[7], ok ? 1 : 0, B ? B[i * 3] : 0, B ? B[i * 3 + 1] : 0, B ? B[i * 3 + 2] : 0]);
    if (ok) w.area += area;
  }
  at(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); return i < 0 || j < 0 || i >= this.W || j >= this.H ? -1 : j * this.W + i; }
  // The height of a level patch of radius r, or null if anything stands in it.
  level(x, z, r, tol = 0.04) {
    const q = this.at(x, z); if (q < 0) return null;
    const y = this.top[q], k = this.kind[q];
    if (k === 4) return null;
    for (let a = 0; a < 8; a++) {
      const p = this.at(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r);
      if (p < 0 || this.kind[p] === 4 || Math.abs(this.top[p] - y) > tol || (this.kind[p] === 2) !== (k === 2)) return null;
    }
    return { y, kind: k, light: this.lit ? [this.light[q * 3], this.light[q * 3 + 1], this.light[q * 3 + 2]] : null };
  }
  // The nearest direction in which something rises beside this spot.
  beside(x, z, y, reach) {
    for (let d = 0.3; d <= reach; d += 0.2) for (let a = 0; a < 12; a++) {
      const ang = a * 0.5236, p = this.at(x + Math.sin(ang) * d, z + Math.cos(ang) * d);
      if (p < 0 || this.top[p] > y + 0.4) return ang;
    }
    return null;
  }
  // Broad, bare stretches of wall.
  faces(min = 1.5) {
    const out = [...this.walls.values()].filter(w => w.area >= min).sort((a, b) => b.area - a.area).slice(0, 60);
    const all = [...this.walls.values()];
    for (const w of out) {
      let s0 = 1e9, s1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const t of w.tris) if (t[6]) for (let k = 0; k < 6; k += 2) { s0 = Math.min(s0, t[k]); s1 = Math.max(s1, t[k]); y0 = Math.min(y0, t[k + 1]); y1 = Math.max(y1, t[k + 1]); }
      // whatever hangs just in front of this plane covers it
      const cover = all.filter(o => o !== w && o.nx * w.nx + o.nz * w.nz > 0.99 && o.d > w.d + 0.005 && o.d < w.d + 0.6).flatMap(o => o.tris);
      Object.assign(w, { s0, s1, y0, y1, cover });
    }
    return out;
  }
}

function inTri(t, s, y) {
  const d = (t[3] - t[5]) * (t[0] - t[4]) + (t[4] - t[2]) * (t[1] - t[5]); if (Math.abs(d) < 1e-12) return false;
  const a = ((t[3] - t[5]) * (s - t[4]) + (t[4] - t[2]) * (y - t[5])) / d, b = ((t[5] - t[1]) * (s - t[4]) + (t[0] - t[4]) * (y - t[5])) / d;
  return a >= -1e-3 && b >= -1e-3 && a + b <= 1.001;
}
const overlaps = (t, s0, s1, y0, y1) => Math.max(t[0], t[2], t[4]) > s0 && Math.min(t[0], t[2], t[4]) < s1 && Math.max(t[1], t[3], t[5]) > y0 && Math.min(t[1], t[3], t[5]) < y1;
export function bare(w, s, y, h) {
  const hit = w.tris.find(t => t[6] && inTri(t, s, y)); if (!hit) return null;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (!w.tris.some(t => t[6] && inTri(t, s + a * h, y + b * h))) return null;
  if (w.cover.some(t => overlaps(t, s - h, s + h, y - h, y + h)) || w.tris.some(t => !t[6] && overlaps(t, s - h, s + h, y - h, y + h))) return null;
  return hit;
}

function nearPath(path, x, z, r) {
  if (!path) return false;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) return true;
  }
  return false;
}

// The stretch of ground worth dressing.
export function region(L) {
  const b = L.bounds, pad = L.indoor ? 0.3 : !L.ground || L.id === 'tower' ? 0.5 : 8;
  return [b.x0 - pad, b.z0 - pad, b.x1 + pad, b.z1 + pad];
}

// Returns { items: [{ m, x, y, z, ry, s }], decals: [{ k, x, y, z, size, ry, nx, nz, light }] }.
export function dress(L, survey, density = 1) {
  const T = themeOf(L), out = { items: [], decals: [] };
  if (!T) return out;
  const r = rng(hashStr('dress' + L.id)), [x0, z0, x1, z1] = region(L), area = (x1 - x0) * (z1 - z0), k = T.n * density;
  const inside = !!L.indoor, ground = !inside && L.ground && L.id !== 'tower' ? L.ground : null;
  const keep = [...Object.values(L.marks), ...Object.values(L.seats), ...Object.values(L.table || {}), ...Object.values(L.ring || {}), ...L.crowd.filter(c => c.keep)];
  for (const [x, z] of L.room?.kiosks || []) keep.push({ x: x + (x < 0 ? 1.7 : -1.7), z });
  const lanes = [L.path, L.room?.lane, ...L.movers.filter(m => m.k === 'glide').map(m => [[m.x, m.z0], [m.x, m.z1]])];
  const clearOf = (x, z, d) => keep.every(p => Math.hypot(p.x - x, p.z - z) > d) && !lanes.some(p => nearPath(p, x, z, d));
  const taken = (x, z, d) => out.items.some(i => Math.hypot(i.x - x, i.z - z) < d + radius(i.m));
  const base = L.floors.length && !ground ? L.floors[0][4] : 0;

  // Where the floor is at (x, z), if a patch of radius rad is free.
  const spot = (x, z, rad) => {
    if (L.maze && x > L.maze.x0 - 1 && x < L.maze.x1 + 1 && z > L.maze.z0 - 1 && z < L.maze.z1 + 1) return null;
    const s = survey ? survey.level(x, z, rad) : { y: -1e9, kind: 0 };
    if (!s || s.kind === 2) return null;
    if (ground) {
      const y = (L.surface || L.height)(x, z);
      if (L.water && y < (L.water.y || 0) + 0.15) return null;
      if (L.collide({ x, z }, Math.min(rad, 0.5))) return null;
      if (s.kind && s.y > y + 0.12) return null;
      if (Math.abs(L.height(x + rad, z) - L.height(x - rad, z)) + Math.abs(L.height(x, z + rad) - L.height(x, z - rad)) > rad * 0.5) return null;
      const road = ground.mask ? ground.mask(x, z) > 0.5 : false;
      return { y: Math.max(y, s.kind ? s.y : -1e9), road, on: s.kind ? 'deck' : 'ground' };
    }
    if (!s.kind || Math.abs(s.y - base) > 0.06) return null;
    return { ...s, on: 'floor' };
  };
  const any = () => [r.range(x0 + 0.3, x1 - 0.3), r.range(z0 + 0.3, z1 - 0.3)];
  const scale = inside ? Math.sqrt(area) / 8 : Math.sqrt(area) / 30;

  // litter gathers in drifts
  if (T.small.length) {
    const n = Math.round(clamp((inside ? 4 : 12) * scale * k, 1, 44)), count = {};
    let cx = 0, cz = 0, left = 0;
    for (let i = 0, got = 0; i < n * 12 && got < n; i++) {
      if (left-- <= 0) { [cx, cz] = any(); left = 3; }
      const x = cx + r.range(-1.5, 1.5), z = cz + r.range(-1.5, 1.5), m = r.pick(T.small), s = spot(x, z, 0.25);
      if (!s || !clearOf(x, z, 0.7) || taken(x, z, 0.3)) continue;
      if ((inside && L.collide({ x, z }, 0.2)) || (count[m] || 0) >= most(m)) continue;
      count[m] = (count[m] || 0) + 1;
      out.items.push({ m, x, y: s.y, z, ry: r() * 6.283, s: r.range(0.85, 1.2) }); got++;
    }
  }
  // bigger things lean against whatever is solid
  if (T.edge.length) {
    const n = Math.round(clamp((inside ? 3.5 : 7) * scale * Math.max(0.5, k), 1, 18)), count = {};
    for (let i = 0, got = 0; i < n * 80 && got < n; i++) {
      const [x, z] = any(), m = r.pick(T.edge), rad = radius(m);
      if ((count[m] || 0) >= most(m, 5)) continue;
      if (!clearOf(x, z, rad + (inside ? 0.7 : 1.1)) || taken(x, z, rad + 1.2) || Math.hypot(x - L.cx, z - L.cz) < (inside ? 1.8 : 5)) continue;
      const s = spot(x, z, rad); if (!s) continue;
      if (L.collide({ x, z }, rad)) continue;
      let face = survey ? survey.beside(x, z, s.y, rad + 0.6) : null;
      if (face === null && !inside) {
        const b = L.bounds, rim = Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z);
        if (rim > 2.5 || rim < -5) continue;
        face = Math.atan2(x - L.cx, z - L.cz);
      }
      if (face === null) continue;
      count[m] = (count[m] || 0) + 1;
      out.items.push({ m, x, y: s.y, z, ry: face + Math.PI + r.range(-0.4, 0.4), s: 1 }); got++;
    }
  }
  // odds and ends on tabletops
  if (T.top?.length && survey) {
    const n = Math.round(clamp(4 * scale * Math.max(0.6, k), 1, 14));
    for (let i = 0, got = 0; i < 1500 && got < n; i++) {
      const [x, z] = any(), s = survey.level(x, z, 0.22, 0.02);
      if (!s || s.kind !== 1 || s.y < 0.6 || s.y > 1.25 || taken(x, z, 0.6)) continue;
      if (Object.values(L.table || {}).some(p => Math.hypot(p.x - x, p.z - z) < 1.1)) continue;
      out.items.push({ m: r.pick(T.top), x, y: s.y, z, ry: r() * 6.283, s: 1 }); got++;
    }
  }

  // marks underfoot
  const lay = (kind, x, z, s, size, ry) => out.decals.push({ k: DECALS.indexOf(kind), x, y: s.y, z, size, ry, light: s.light || null, drape: s.on === 'ground' });
  if (T.pads) for (const it of L.items) if (/Car|gryphon|swarp/.test(it.m) && !it.out) lay('pad', it.x, it.z, { y: L.height(it.x, it.z), on: 'ground' }, SIZE.pad, it.ry);
  if (T.floor.length) {
    const n = Math.round(clamp((inside ? 5 : 12) * scale * Math.max(0.5, k), 2, 40)), count = {};
    for (let i = 0, got = 0; i < n * 15 && got < n; i++) {
      const [x, z] = any(), probe = spot(x, z, 0.2); if (!probe) continue;
      let kind = r.pick(probe.road && T.road ? T.road : T.floor);
      if (probe.kind === 3) kind = 'stain';
      if ((count[kind] || 0) >= most(kind, probe.kind === 3 ? 3 : 8)) continue;
      const size = SIZE[kind] * r.range(0.75, 1.3) * (inside ? 0.8 : 1.2), s = spot(x, z, size * 0.4);
      if (!s || out.decals.some(d => Math.hypot(d.x - x, d.z - z) < (d.size + size) * 0.45)) continue;
      const square = /arrow|hazard|grate|cross|patch/.test(kind);
      lay(kind, x, z, s, size, square ? Math.round(r() * 4) * Math.PI / 2 : r() * 6.283); got++; count[kind] = (count[kind] || 0) + 1;
    }
  }
  // and on the walls
  if (T.wall.length && survey) {
    const faces = survey.faces(inside ? 2 : 1.5), n = Math.round(clamp((inside ? 4 : 7) * scale * Math.max(0.5, k), 1, 18)), used = [], count = {}, far = inside ? 0 : 8;
    const total = faces.reduce((a, w) => a + w.area, 0);
    for (let i = 0, got = 0; faces.length && i < n * 25 && got < n; i++) {
      let pick = r() * total, w = faces[0];
      for (const f of faces) { pick -= f.area; if (pick <= 0) { w = f; break; } }
      const kind = r.pick(T.wall); if ((count[kind] || 0) >= most(kind, 6)) continue;
      const full = inside && kind === 'crack' ? 1.5 : SIZE[kind]; // a road-sized crack would swallow a room
      const size = Math.min(full * r.range(0.85, 1.2) * (inside ? 0.85 : 1.3), Math.min(w.s1 - w.s0, w.y1 - Math.max(w.y0, base)) * 1.1), h = size * 0.42;
      if (size < full * 0.5) continue;
      const foot = Math.max(w.y0, base);
      const y = kind === 'moss' ? foot + h : kind === 'drips' ? Math.min(w.y1, foot + 6) - h - 0.05 : kind === 'vent' ? foot + (r() < 0.5 ? 0.6 : 2.4) : Math.min(foot + r.range(1.2, 1.9), Math.max(foot + h, w.y1 - h - 0.05));
      const s = r.range(w.s0 + h, w.s1 - h);
      if (w.s1 - w.s0 < h * 2 || y - h < w.y0 - 0.01 || y + h > w.y1) continue;
      if (used.some(u => u.w === w && Math.hypot(u.s - s, u.y - y) < (u.size + size) * 0.6)) continue;
      const t = bare(w, s, y, h); if (!t) continue;
      const x = w.nx * w.d + w.nz * s, z = w.nz * w.d - w.nx * s;
      // only walls that face the place people stand
      const fx = x + w.nx * 1.5, fz = z + w.nz * 1.5;
      if (fx < x0 - far || fx > x1 + far || fz < z0 - far || fz > z1 + far) continue;
      if (!inside) { const b = L.bounds, px = clamp(x, b.x0, b.x1) - x, pz = clamp(z, b.z0, b.z1) - z; if (px * w.nx + pz * w.nz < -0.5 || L.collide({ x: fx, z: fz }, 0.2)) continue; }
      if (L.signs.some(g => Math.hypot(g.x - x, g.z - z) < g.w / 2 + h && Math.abs(g.y - y) < g.h / 2 + h)) continue;
      used.push({ w, s, y, size }); count[kind] = (count[kind] || 0) + 1;
      out.decals.push({ k: DECALS.indexOf(kind), x, y, z, size, ry: 0, nx: w.nx, nz: w.nz, light: survey.lit ? [t[7], t[8], t[9]] : null }); got++;
    }
  }
  return out;
}
