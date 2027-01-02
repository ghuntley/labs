// Fills the bare walls, corners and tabletops of a room with the things such a room would hold.
// Runs after staging and keeps clear of every mark the story uses.
import { MODELS } from './modelmeta.js';
import { rng } from './util.js';

// Surfaces that can carry small things: [height, usable width, usable depth, z offset].
const TOPS = {
  wdesk: [0.775, 1.4, 0.6], desk: [0.79, 1.8, 0.7], wtable: [0.775, 1.2, 0.65], kitchentable: [0.785, 1.0, 0.6], sidetable: [0.615, 0.3, 0.3], nightstand: [0.7, 0.4, 0.28],
  dresser: [0.9, 1.15, 0.35], coffee: [0.39, 0.4, 1.0], console: [0.95, 1.3, 0.35], sideboard: [0.68, 2.2, 0.35], cupboard: [1.18, 1.0, 0.4], commode: [1.2, 1.0, 0.4],
  hearthplace: [1.31, 1.5, 0.4, 0.04], fireplace: [1.8, 2.3, 0.5, 0.05], filing: [1.3, 0.3, 0.4], crate2: [0.6, 0.6, 0.4], counter: [0.915, 1.0, 0.4, 0, -0.6], tallside: [0.76, 0.2, 0.2],
  sideboard2: [0.52, 1.3, 0.7], hifi: [0.8, 1.2, 0.3], consoletv: [0.875, 0.7, 0.3], piano: [1.3, 1.3, 0.3], roundtable: [0.78, 0.7, 0.7], steamer: [0.51, 0.7, 0.35], workbench: [0.9, 1.8, 0.6],
};
// Things hung on walls: height of their origin.
const HUNG = { wallframe: 1.65, wallshelf: 1.45, noticeboard: 1.6, mirror: 1.6, diploma: 1.65, tools: 1.5, pipes: 2.6, pegs: 0, wallclock: 1.95, acoustic: 1.0, sconce: 1.8, towelrail: 1.3, cross: 1.8 };

const STYLES = {
  study: { floor: ['drawers', 'coatrack', 'plantpot', 'bookshelf', 'tallside', 'wastebin'], wall: ['wallframe', 'wallshelf', 'wallframe', 'noticeboard'], top: ['stack', 'cup', 'ashtray', 'files', 'globe', 'mantel', 'vase2', 'books2'], n: 5 },
  home: { floor: ['sideboard', 'plantpot', 'tallside', 'greenchair', 'commode', 'ottoman', 'rocker', 'bookshelf'], wall: ['wallframe', 'mirror', 'wallframe', 'sconce', 'wallshelf'], top: ['flowers', 'vase', 'mantel', 'stack', 'cup', 'candelabra', 'bowl', 'radio2', 'books2'], n: 6 },
  bed: { floor: ['plantpot', 'tallside', 'basket', 'suitcase2', 'ottoman'], wall: ['wallframe', 'mirror', 'wallframe', 'wallshelf'], top: ['flowers', 'vase2', 'alarm', 'stack', 'glass', 'bowl'], n: 4 },
  kid: { floor: ['toys', 'cupboard', 'plantpot', 'basket'], wall: ['wallshelf', 'wallframe', 'noticeboard'], top: ['stack', 'vase2', 'alarm', 'radio2'], n: 4 },
  kitchen: { floor: ['cupboard', 'plantpot', 'wastebin', 'basket'], wall: ['wallclock', 'wallshelf', 'wallframe', 'towelrail'], top: ['canisters', 'kettle', 'fruit', 'cup', 'plate', 'jug', 'radio2'], n: 4 },
  office: { floor: ['filing', 'watercooler', 'coatrack', 'wastebin', 'fan', 'plantpot', 'drawers'], wall: ['noticeboard', 'wallclock', 'diploma', 'wallframe'], top: ['files', 'cup', 'ashtray', 'desklamp', 'stack', 'newspaper'], n: 7 },
  clinic: { floor: ['medcab', 'plantpot', 'filing', 'wastebin', 'wchair'], wall: ['diploma', 'wallframe', 'wallclock', 'diploma'], top: ['files', 'flowers', 'desklamp', 'stack'], n: 5 },
  ward: { floor: ['medcab', 'trolley', 'ivstand', 'plantpot', 'crutches', 'wchair', 'radiator', 'gurney'], wall: ['wallframe', 'wallclock', 'noticeboard', 'wallframe'], top: ['flowers', 'jug', 'glass', 'cup', 'stack', 'fruit'], n: 6 },
  hall: { floor: ['plantpot', 'console', 'commode', 'dchair'], wall: ['sconce', 'wallframe', 'sconce', 'mirror'], top: ['flowers', 'candelabra', 'vase', 'bust'], n: 10 },
  grand: { floor: ['commode', 'plantpot', 'hutch', 'sideboard', 'greenchair', 'tallside', 'sideboard2'], wall: ['wallframe', 'sconce', 'mirror', 'wallframe'], top: ['flowers', 'vase', 'candelabra', 'mantel', 'fruit', 'bowl', 'stack', 'teaset'], n: 8 },
  den: { floor: ['dryer', 'shelves', 'steamer', 'box', 'fan', 'wastebin'], wall: ['wallframe', 'noticeboard', 'wallshelf', 'pipes'], top: ['files', 'ashtray', 'cup', 'bottle', 'stack'], n: 6 },
  camp: { floor: ['kitbag', 'crate', 'duffel', 'bucket', 'jerrycan', 'helmet', 'stool'], wall: ['pegs', 'wallshelf', 'pegs'], top: ['messkit', 'jug', 'lantern', 'helmet', 'cans'], n: 9 },
  feast: { floor: ['crate', 'kitbag', 'barrel', 'duffel', 'woodpile'], wall: ['pegs', 'wallshelf', 'noticeboard'], top: ['jug', 'messkit'], n: 8 },
  infirmary: { floor: ['kitbag', 'bucket', 'crutches', 'duffel', 'stool'], wall: ['pegs', 'wallshelf', 'pegs'], top: ['messkit', 'jug', 'enamel'], n: 5 },
  rustic: { floor: ['woodpile', 'barrel', 'sacks', 'bucket', 'basket', 'stove'], wall: ['pegs', 'tools', 'wallshelf'], top: ['jug', 'bowl', 'lantern', 'pot'], n: 6 },
  inn: { floor: ['hutch', 'barrel', 'woodpile', 'commode', 'cupboard'], wall: ['wallframe', 'pegs', 'wallshelf', 'wallframe'], top: ['jug', 'plate', 'bowl', 'bottle', 'candelabra'], n: 7 },
  mess: { floor: ['sacks', 'crate3', 'soupcan', 'bucket', 'shelfunit'], wall: ['wallshelf', 'pipes', 'noticeboard', 'pegs'], top: ['enamel', 'messkit', 'jug', 'pot', 'cans'], n: 7 },
  works: { floor: ['drum', 'pallet', 'sacks', 'crate3', 'ladder', 'barrel', 'workbench', 'crate2'], wall: ['pipes', 'tools', 'noticeboard', 'wallclock'], top: ['files', 'cup', 'enamel'], n: 12 },
  stable: { floor: ['haybale', 'bucket', 'sacks', 'ladder'], wall: ['tools', 'pegs'], top: [], n: 6 },
  shop: { floor: ['lumber', 'sacks', 'woodpile', 'bucket', 'basket', 'stool'], wall: ['tools', 'wallshelf', 'tools'], top: ['jug', 'bowl'], n: 7 },
  books: { floor: ['newsbundle', 'box', 'newsrack', 'chalk', 'steamer', 'wastebin'], wall: ['wallclock', 'noticeboard'], top: ['stack', 'paperbacks', 'ashtray'], n: 6 },
  studio: { floor: ['tapereel', 'drawers', 'wastebin', 'plantpot'], wall: ['acoustic', 'acoustic', 'wallclock', 'acoustic'], top: ['files', 'cup', 'stack'], n: 6 },
  bath: { floor: ['basket', 'wastebin'], wall: ['towelrail', 'wallframe'], top: [], n: 2 },
  passage: { floor: ['tallside'], wall: ['wallframe', 'mirror', 'wallframe'], top: ['vase2', 'flowers'], n: 6 },
  showers: { floor: ['bucket', 'kitbag', 'duffel'], wall: ['pipes', 'pegs', 'pipes'], top: [], n: 6 },
  nursery: { floor: ['rocker', 'basket', 'plantpot'], wall: ['wallframe', 'wallshelf'], top: ['flowers', 'vase2', 'jug'], n: 4 },
};
const OF = { study: 'study', kitchen: 'kitchen', parlor: 'home', newsroom: 'office', motel: 'bed', rumpus: 'den', living: 'grand', bedroom: 'bed', 'bedroom:kid': 'kid', 'bedroom:child': 'kid', hall: 'passage', bath: 'bath',
  ward: 'ward', 'ward:wait': 'clinic', banquet: 'hall', cottage: 'rustic', office: 'clinic', nursery: 'nursery', shed: 'feast', 'shed:cold': 'camp', infirmary: 'infirmary', wharf: 'bed', barn: 'camp', mess: 'mess', factory: 'works',
  inn: 'inn', 'inn:stable': 'stable', bookshop: 'books', studio: 'studio', workshop: 'shop', showers: 'showers' };

const ONCE = new Set(['wallclock', 'mirror', 'watercooler', 'coatrack', 'fan', 'dryer', 'rocker', 'hutch', 'workbench', 'ladder', 'wastebin', 'noticeboard', 'tools', 'crutches', 'medcab', 'gurney', 'chalk', 'stove', 'bookshelf']);
const scale = s => (Array.isArray(s) ? s : [s ?? 1, s ?? 1, s ?? 1]);
/** Axis-aligned bounds of a placed item. */
export function bounds(it) {
  const b = MODELS[it.m].b, [sx, sy, sz] = scale(it.s), c = Math.abs(Math.cos(it.ry || 0)), s = Math.abs(Math.sin(it.ry || 0));
  const cx = (b[0] + b[3]) / 2 * sx, cz = (b[2] + b[5]) / 2 * sz, co = Math.cos(it.ry || 0), sn = Math.sin(it.ry || 0);
  const x = it.x + cx * co + cz * sn, z = it.z - cx * sn + cz * co, hw = (b[3] - b[0]) / 2 * sx, hd = (b[5] - b[2]) / 2 * sz;
  const ex = hw * c + hd * s, ez = hw * s + hd * c;
  return [x - ex, it.y + b[1] * sy, z - ez, x + ex, it.y + b[4] * sy, z + ez];
}
const overlap = (a, b, m = 0) => a[0] < b[3] + m && a[3] > b[0] - m && a[1] < b[4] + m && a[4] > b[1] - m && a[2] < b[5] + m && a[5] > b[2] - m;

export function dress(k) {
  if (OUT[k.name]) { OUT[k.name](k, k.variant); return; }
  const st = STYLES[k.dress ?? OF[k.id] ?? OF[k.name]];
  if (!st || !k.shell) return;
  const r = rng(k.id + 'dress'), R = k.roomDim, x0 = R.x - R.w / 2, x1 = R.x + R.w / 2, z0 = R.z - R.d / 2, z1 = R.z + R.d / 2;
  const taken = k.items.filter(i => i.m !== 'rug' && i.m !== 'wallpaper').map(bounds);
  for (const b of k.boxes) taken.push([b.x - b.w / 2, b.y, b.z - b.d / 2, b.x + b.w / 2, b.y + b.h, b.z + b.d / 2]);
  for (const h of k.holes || []) { const e = h.side === 'n' || h.side === 's'; taken.push([h.x - (e ? h.w / 2 : 0.3), h.y0, h.z - (e ? 0.3 : h.w / 2), h.x + (e ? h.w / 2 : 0.3), h.y1, h.z + (e ? 0.3 : h.w / 2)]); }
  for (const s of k.signs) { const e = Math.abs(Math.cos(s.ry || 0)) > 0.5; taken.push([s.x - (e ? s.w / 2 : 0.2), s.y - s.h / 2, s.z - (e ? 0.2 : s.w / 2), s.x + (e ? s.w / 2 : 0.2), s.y + s.h / 2, s.z + (e ? 0.2 : s.w / 2)]); }
  for (const i of k.items) if (i.m === 'door') { const b = bounds(i); taken.push([b[0] - 0.9 * Math.abs(Math.sin(i.ry)), 0, b[2] - 0.9 * Math.abs(Math.cos(i.ry)), b[3] + 0.9 * Math.abs(Math.sin(i.ry)), 2.3, b[5] + 0.9 * Math.abs(Math.cos(i.ry))]); }
  for (const c of k.keep || []) taken.push(c);
  // floor openings and the way through them stay clear
  for (const h of k.holes || []) if (h.y0 < 0.3) { const e = h.side === 'n' || h.side === 's'; taken.push([h.x - (e ? h.w / 2 : 1.2), 0, h.z - (e ? 1.2 : h.w / 2), h.x + (e ? h.w / 2 : 1.2), 2.3, h.z + (e ? 1.2 : h.w / 2)]); }
  for (const i of k.items) if (i.m === 'barndoor') { const b = bounds(i); taken.push([b[0] - 1.2 * Math.abs(Math.sin(i.ry)), 0, b[2] - 1.2 * Math.abs(Math.cos(i.ry)), b[3] + 1.2 * Math.abs(Math.sin(i.ry)), 3, b[5] + 1.2 * Math.abs(Math.cos(i.ry))]); }
  const marks = [...Object.values(k.anchors), ...k.extras];
  const used = {};
  const nearMark = (b, m) => marks.some(a => a.x > b[0] - m && a.x < b[3] + m && a.z > b[2] - m && a.z < b[5] + m);
  const sides = [...'nsew'].filter(s => !k.shell.open.includes(s));
  const len = s => (s === 'n' || s === 's' ? R.w : R.d);
  const base = k.items.slice();

  const tryPlace = (m, hung) => {
    if (ONCE.has(m) && (used[m] || base.some(i => i.m === m))) return null;
    const b = MODELS[m].b, turn = m === 'lumber' || m === 'gurney' ? Math.PI / 2 : 0, w = turn ? b[5] - b[2] : b[3] - b[0];
    const s = m === 'wallframe' ? r.range(0.8, 1.25) : m === 'wallclock' ? 1.2 : 1;
    for (let i = 0; i < 14; i++) {
      const side = r.pick(sides), L = len(side) / 2 - w * s / 2 - 0.15; if (L <= 0) continue;
      // floor things favour corners
      let t = r.range(-L, L); if (!hung && r() < 0.4) t = Math.sign(t) * L;
      const y = hung ? Math.min(HUNG[m] ?? 1.5, R.h - 0.2 - b[4] * s) : 0;
      const inset = hung ? (m === 'wallframe' ? 0.03 : -b[2] * s + 0.01) : -(turn ? b[0] : b[2]) * s + 0.06;
      const [x, z, ry] = k.onWall(side, t, inset);
      const it = { m, x, y, z, ry: ry + turn, s }, bb = bounds(it);
      if (m === 'plantpot') bb[4] = 1.3;
      if (taken.some(o => overlap(bb, o, hung ? 0.12 : 0.15))) continue;
      if (!hung && nearMark(bb, 0.55)) continue;
      // keep tall things out of the foreground of whoever lies or sits nearby
      if (!hung && bb[4] > 1 && marks.some(a => a.seat && Math.hypot(a.x - x, a.z - z) < 2.2)) continue;
      if (hung && marks.some(a => a.use && Math.hypot(a.x - x, a.z - z) < 0.8)) continue;
      if (!hung && k.plats.some(p => x > p.x0 - 0.5 && x < p.x1 + 0.5 && z > p.z0 - 0.5 && z < p.z1 + 0.5)) continue;
      taken.push(bb); used[m] = 1;
      const o = { y, s, lod: 1, dressed: true };
      if (m === 'pallet') { o.solid = 0.8; k.p('sacks', x, z, it.ry, { y: 0.14, s: 0.8, solid: false, lod: 1 }); }
      if (hung) Object.assign(o, { solid: false, side, cast: false });
      else if ((bb[4] < 0.6 && m !== 'pallet') || Math.max(w, b[5] - b[2]) < 0.5) o.solid = false;
      if (m === 'plantpot') o.plant = r.range(1.1, 1.5);
      if (!hung && ['stack', 'kitbag', 'duffel', 'crate3', 'box', 'sacks', 'toys', 'suitcase2', 'helmet', 'bucket'].includes(m)) it.ry += r.range(-0.4, 0.4);
      const placed = k.p(m, x, z, it.ry, o);
      if (m === 'sconce' && !k.dark) { const [lx, lz] = k.onWall(side, t, 0.4); k.light(lx, y + 0.1, lz, '#ffc888', 1.6, 5); }
      return placed;
    }
    return null;
  };
  const added = [];
  const nF = Math.round(st.n * (k.dressK ?? 1)), nW = Math.round(st.n * 0.9 * (k.dressK ?? 1));
  for (let i = 0, got = 0; i < nF * 2 && got < nF; i++) { const p = tryPlace(st.floor[i % st.floor.length], false); if (p) { added.push(p); got++; } }
  for (let i = 0, got = 0; i < nW * 2 && got < nW; i++) if (tryPlace(st.wall[i % st.wall.length], true)) got++;

  // small things on every surface
  if (!st.top.length) return;
  const small = k.items.filter(i => i.y > 0.3 && i.m !== 'windowframe' && i.m !== 'drapes').map(bounds);
  for (const it of [...base, ...added]) {
    const T = TOPS[it.m]; if (!T || it.id || it.bare || (it.s && it.s !== 1)) continue;
    const [h, w, d, oz = 0, ox = 0] = T, c = Math.cos(it.ry), s = Math.sin(it.ry);
    const n = Math.max(1, Math.min(4, Math.round(w * d * 5)));
    for (let i = 0, got = 0; i < n * 4 && got < n; i++) {
      if (r() < 0.2) { got++; continue; }
      const m = r.pick(st.top), b = MODELS[m].b, bw = b[3] - b[0], bd = b[5] - b[2], rad = Math.max(bw, bd) / 2, turn = w < d;
      const ex = (turn ? bd : bw) / 2, ez = (turn ? bw : bd) / 2;
      if (ex * 2 > w + 0.08 || ez * 2 > d + 0.08) continue;
      if (h + b[4] > R.h - 0.1) continue;
      const lx = ox + r.range(-1, 1) * Math.max(0, w / 2 - ex), lz = oz + r.range(-1, 1) * Math.max(0, d / 2 - ez);
      const x = it.x + lx * c + lz * s, z = it.z - lx * s + lz * c, y = it.y + h;
      const bb = [x - rad, y + 0.02, z - rad, x + rad, y + b[4], z + rad];
      if (small.some(o => overlap(bb, o, 0.05))) continue;
      if (marks.some(a => a.use && Math.hypot(a.x - x, a.z - z) < 0.3)) continue;
      if (b[4] > 0.3 && marks.some(a => a.seat && Math.hypot(a.x - x, a.z - z) < 1.1)) continue;
      small.push(bb); got++;
      k.p(m, x, z, it.ry + (turn ? Math.PI / 2 : 0) + r.range(-0.35, 0.35), { y, abs: true, solid: false, cast: false, lod: 1 });
    }
  }
}

/** Distance from a point to the nearest path of a set. */
export function pathGap(k, x, z) {
  let best = 1e9;
  for (const n in k.paths) { const p = k.paths[n]; for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  } }
  return best;
}

/**
 * Strews small things over open ground, clear of marks and paths.
 * kinds: names or [name, minScale, maxScale]. o: { gap, solid, tint, y, avoid, lod }
 */
export function strew(k, n, area, kinds, o = {}) {
  const r = rng(k.id + 'strew' + k.items.length), marks = [...Object.values(k.anchors), ...k.extras], gap = o.gap ?? 2.5;
  let got = 0;
  for (let i = 0; i < n * 8 && got < n; i++) {
    const x = r.range(area[0], area[2]), z = r.range(area[1], area[3]);
    if (o.avoid?.(x, z) || pathGap(k, x, z) < gap || marks.some(a => Math.hypot(a.x - x, a.z - z) < gap)) continue;
    if (k.crowds.some(c => x > c.area[0] - 0.5 && x < c.area[2] + 0.5 && z > c.area[1] - 0.5 && z < c.area[3] + 0.5) && !o.inCrowd) continue;
    const [m, s0 = 1, s1 = s0] = [].concat(r.pick(kinds)), s = r.range(s0, s1);
    if (m === 'shrub') { k.shrub(x, z, s, o.tint || '#ffffff', o.cell); got++; continue; }
    if (k.cols.some(c => Math.hypot(c.x - x, c.z - z) < (c.r ?? Math.max(c.hw, c.hd)) + 0.6)) continue;
    k.p(m, x, z, o.ry ?? r() * 6.28, { s, y: o.y || 0, solid: o.solid ?? false, lod: o.lod ?? 1, ...(o.tint ? { tint: o.tint } : {}), ...(o.cast === false ? { cast: false } : {}) });
    got++;
  }
}

const ROCKS = [['rock2', 0.5, 1.3], ['rock2', 0.4, 0.9], ['boulder', 0.3, 0.6]];
const WOODS = [['log', 0.8, 1.4], ['stump', 0.5, 0.8], ['rock2', 0.6, 1.4], ['rock2', 0.4, 0.8]];
const KIT = ['jerrycan', 'crate', 'crate3', 'kitbag', 'duffel', 'helmet'];
const JUNK = ['trashcan', ['trashbag', 0.8], 'drum', 'crate3', 'litter', 'pallet'];
const OUT = {
  forest(k, v) {
    const X = v ? z => Math.sin(z * 0.05) * 6 : z => Math.sin(z * 0.08) * 5;
    strew(k, 40, [-30, -60, 30, 50], WOODS, { y: -0.08, avoid: (x, z) => Math.abs(x - X(z)) < 3 || (!v && Math.abs(z + 10) < 3.5) });
    strew(k, 30, [-30, -60, 30, 50], [['shrub', 0.7, 1.3]], { cell: 7, tint: '#b0a8a0', avoid: (x, z) => Math.abs(x - X(z)) < 4 });
    if (v) strew(k, 40, [-10, -50, 10, 30], [['rock2', 0.3, 0.8]], { y: -0.1, gap: 1.2, inCrowd: true, avoid: (x, z) => Math.abs(x - X(z)) > 4.5 || Math.abs(x - X(z)) < 1.5 });
    else { strew(k, 8, [10, 14, 24, 28], KIT, { gap: 2 }); k.p('sandbags', 13, 25, 2.2, { solid: false }); }
    if (v === 'shell') strew(k, 10, [-6, -14, 6, 14], ['helmet', 'kitbag', 'crate3', 'jerrycan'], { gap: 1.5, inCrowd: true });
  },
  march(k) {
    strew(k, 50, [-20, -120, 20, 80], [...WOODS, 'kitbag', 'helmet', 'jerrycan'], { y: -0.05, avoid: x => Math.abs(x) < 6.5 });
    strew(k, 40, [-24, -130, 24, 90], [['shrub', 0.7, 1.3]], { cell: 7, tint: '#908880', avoid: x => Math.abs(x) < 8 });
    for (let z = 40; z > -110; z -= 4.1) if (Math.abs(z - 10) > 8 && Math.abs(z + 25) > 6 && (z | 0) % 3) k.p('penfence', -9.5, z, Math.PI / 2, { s: [1, 0.75, 1], solid: false, inst: true, lod: 1 });
  },
  railyard(k, v) {
    for (const [x, z, r] of [[9, 34, 0.2], [-2.5, -40, 1], [10, 8, 0.1]]) if (!(v === 'dresden' && z === 8)) k.p('sleepers', x, z, r, { lod: 1 });
    strew(k, 14, [-4, -44, 12, 40], ['drum', 'crate3', 'barrel', 'jerrycan', 'bucket', 'kitbag'], { gap: 3, inCrowd: true, avoid: x => x > -2.5 && x < 9 });
    k.p('watertower', -34, -70, 0, { solid: false }); if (v !== 'dresden') k.p('signal', 13.5, -48, 0, { solid: false }); k.p('signal', -9, 60, Math.PI, { solid: false });
    k.poles(Array.from({ length: 12 }, (_, i) => [v === 'camp' || v === 'noon' ? 31 : 31, 120 - i * 30]));
    if (v !== 'dresden') k.grass = [500, [-30, -60, 30, 50], '#c8b8a0', (x) => Math.abs(x - 3) < 5, 5, 0.9];
  },
  camp(k, v) {
    strew(k, 16, [-11, -36, 11, 48], ['drum', 'bucket', 'crate3', 'woodpile', 'jerrycan', 'kitbag'], { gap: 3, avoid: x => Math.abs(x) < 6 });
    k.poles(Array.from({ length: 6 }, (_, i) => [-15, 75 - i * 30]));
    for (let i = 0; i < 4; i++) k.p('snowdrift', (i % 2 ? 1 : -1) * 10.5, -28 + i * 17, 1.5, { s: v ? 0.4 : 0.7, y: -0.1, solid: false });
  },
  dresden(k) {
    for (const [x, z] of [[-8.6, 40], [8.6, 28], [-8.6, 4], [8.6, -30], [-8.6, -44], [8.6, -66]]) k.p('planter', x, z, Math.PI / 2, { s: 1.6, solid: false, lod: 1 });
    k.p('oldcar', -4.3, 30, 0, { tint: '#707888' }); k.p('oldcar', -4.3, -40, 0, { tint: '#a08070' }); k.p('bicycle', 8.8, 14, 0.1, { solid: false, lod: 1 }); k.p('cart', -8, -26, 0.2, { solid: false, lod: 1 }); k.p('motorcycle', -4.6, -2, 0.1); k.p('chalk', 8.6, 36, -1.2, { solid: false, lod: 1 });
    for (let z = 50; z > -100; z -= 30) k.p('wires', 0, z, Math.PI / 2, { y: 6.2, s: [0.01, 0.3, 0.63], cast: false, lod: 1 });
    k.p('wires', 0, -20, 0, { y: 5.6, s: [0.01, 0.05, 9], cast: false, lod: 1 });
  },
  stockyard(k, v) {
    if (!v) {
      for (const s of [-1, 1]) { k.p('trough', s * 12, -2, Math.PI / 2); k.p('trough', s * 12, 10, Math.PI / 2); k.p('haybale', s * 10, 1, 0.3); k.p('haybale', s * 14, 13, 1); k.p('haybale', s * 10.3, 1.2, 0.5, { y: 0.45 }); }
      strew(k, 22, [-38, -45, 38, 44], ['barrel', 'crate3', 'bucket', 'haybale', 'sacks', 'wheelbarrow', 'drum'], { gap: 4, solid: 0.7, avoid: (x, z) => Math.abs(x) < 6 || (Math.abs(x) < 17 && z > -9 && z < 17) });
      k.p('watertower', 22, -48, 2.5, { solid: false }); k.poles([[-60, -60], [-30, -60], [0, -60], [30, -60], [60, -60]]);
      k.grass = [700, [-40, -50, 40, 45], '#b0a890', x => Math.abs(x) < 5, 5, 0.8];
      for (let i = 0; i < 30; i++) k.tree('tree_bare', -200 + i * 14 + k.r() * 8, -120 - k.r() * 40, 1.6, { solid: false, thin: true, cast: false });
    } else {
      strew(k, 50, [-40, -50, 40, 45], ['bricks', ['bricks', 0.6, 1.2], ['rock2', 0.5, 1.2], 'drum'], { gap: 2, avoid: (x, z) => Math.hypot(x - 14, z - 5) < 4 || Math.hypot(x - 4, z - 7) < 6 });
      if (v === 'may') { k.grass = [1400, [-30, -35, 30, 35], '#b8c8a0', null, [2, 4], 0.7]; strew(k, 25, [-40, -50, 40, 45], [['shrub', 0.6, 1.2]], { gap: 6, tint: '#c0c8a8' }); }
    }
  },
  ruins(k, v) {
    const lane = z => Math.sin(z * 0.04) * 8;
    strew(k, 30, [-30, -95, 30, 75], [['log', 1, 1.8], ['rock2', 0.8, 1.8], 'drum'], { tint: v === 'may' ? '#a09890' : '#807870', gap: 4, avoid: (x, z) => Math.abs(x - lane(z)) < 4 });
    if (v === 'may') k.grass = [800, [-25, -90, 25, 70], '#c8e0a0', (x, z) => Math.abs(x - lane(z)) < 3.5, [2, 4], 0.9];
    if (v === 'dig') { strew(k, 10, [-16, -18, 16, 18], ['bucket', 'lumber', 'crate3', 'drum', 'spade'], { gap: 3 }); k.p('sandbags', -8, 14, 0.6); k.p('pick', 3.2, 3.2, 0.4, { rx: 1.5, y: 0.05, solid: false }); k.p('stretcher', -4, 6, 0.5, { solid: false }); k.p('truck', lane(30) + 3, 30, 0.2); }
  },
  field(k, v) {
    if (v === 'golf') {
      k.p('golfbag', 5, -5.5, 2.4, { solid: false }); k.p('golfbag', -4.5, -6.5, 1, { solid: false }); k.p('bench', -10, 6, 2, {});
      strew(k, 40, [-60, -60, 60, 60], [['shrub', 1, 2]], { avoid: (x, z) => Math.hypot(x, z) < 24 });
      k.grass = [1200, [-40, -40, 40, 40], '#e0f0c0', (x, z) => Math.hypot(x, z) < 14 || Math.hypot(x - 14, z + 8) < 4, [2, 4], 0.9];
    } else if (v === 'garden') {
      const pth = z => Math.sin(z * 0.08) * 8;
      for (let z = 36; z > -40; z -= 4.2) for (const s of [-1, 1]) if (Math.abs(((z + 40) % 16) - 8) > 4) k.p('hedge', pth(z) + s * 16, z, Math.PI / 2, { solid: false, inst: true });
      strew(k, 30, [-28, -40, 28, 40], [['shrub', 0.6, 1]], { cell: 4, avoid: (x, z) => Math.abs(x - pth(z)) < 2.6 });
    } else if (v === 'hill') {
      strew(k, 14, [-30, 10, -6, 30], KIT, { gap: 2 }); k.p('truck', -4, 22, 0.4); k.p('sandbags', 18, 12, 0.5); k.p('sandbags', 20, -14, 2);
      strew(k, 30, [-45, -45, 45, 45], WOODS, { gap: 4, y: -0.1 }); strew(k, 30, [-50, -50, 50, 50], [['shrub', 0.8, 1.5]], { gap: 4, avoid: (x, z) => Math.hypot(x, z + 3) < 16 });
    } else {
      strew(k, 14, [10, -24, 30, 26], [...KIT, 'drum', 'sacks'], { gap: 3 });
      for (let i = 0; i < 5; i++) k.p('haybale', -30 + i * 13, 34 + (i % 2) * 3, i, { lod: 1 });
      k.p('farmhouse', -70, -90, 0.4, { solid: false }); k.p('stonehouse', 20, -130, 0, { solid: false }); k.p('shed', 60, -100, -0.3, { solid: false, tint: '#a08870' }); k.p('cottage', 90, 30, -1.5, { solid: false });
      k.poles(Array.from({ length: 10 }, (_, i) => [-150 + i * 30, -60]));
      k.grass = [900, [-40, -45, 40, 45], '#90a080', (x, z) => Math.abs(x - 6) < 5, [2, 5], 0.6];
      strew(k, 40, [-80, -80, 80, 80], [['shrub', 1, 2]], { tint: '#a0a890', avoid: (x, z) => Math.hypot(x, z) < 42 });
    }
  },
  spring(k, v) {
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = -12 - (i >> 1) * 22 - (s > 0 ? 8 : 0); for (const o of [-4.2, 4.2]) k.p('picket', s * 9.5, z + o, Math.PI / 2, { lod: 1 }); }
    strew(k, 40, [-14, -65, 14, 45], [['shrub', 0.7, 1.4]], { avoid: x => Math.abs(x) < 5, gap: 3 });
    k.p('trough', 7.5, 27, Math.PI / 2); k.p('woodpile', -9, 17, Math.PI / 2); k.p('barrel', -9.2, 4.5); k.p('barrel', -9.6, 3.7, 1); k.p('haybale', 7.8, 16.5, 0.4); k.p('bench', -8.6, 14.5, Math.PI / 2, { lod: 1 });
    if (!v) { k.p('bicycle', 8.8, -18, 0.2, { solid: false, lod: 1 }); k.p('cart', -7, -30, 1); }
  },
  suburb(k, v) {
    if (v === 'night') {
      strew(k, 30, [-22, -31, 22, 14], [['shrub', 0.7, 1.3]], { avoid: (x, z) => Math.abs(x) < 19 && z > -28 });
      for (let i = 0; i < 6; i++) k.shrub(-9 + i * 3.6 + (i > 2 ? 2 : -2), 15, 0.9);
      k.p('bench', 12, -8, -1.5); k.p('planter', 6, 13.5, 0, { s: 1.5 }); k.p('planter', -6, 13.5, 0, { s: 1.5 });
      for (let i = 0; i < 5; i++) k.p('dchair', -9 + (i % 2) * 0.8, -10 + i * 2, i * 1.3, { solid: false, lod: 1 });
      k.p('garland', -11, -1, 0, { y: 2.6, s: [1.2, 1, 1], cast: false }); k.p('garland', -6, -6, Math.PI / 2, { y: 2.6, s: [1.2, 1, 1], cast: false });
      k.grass = [900, [-22, -31, 22, 14], '#c0d0c0', null, 2, 0.6];
    } else if (v === 'alley') {
      strew(k, 14, [-5, -30, 5, 25], JUNK, { gap: 2.5, avoid: x => Math.abs(x) < 4.3 });
      k.p('dumpster', -4.4, -20, Math.PI / 2); k.p('newsbundle', 1.2, -13, 0.3, { solid: false }); k.p('newsbundle', -1.4, -12.8, 1, { solid: false }); k.p('newsbundle', 0.4, -13.8, 2, { solid: false });
      strew(k, 8, [-3, -14, 3, 0], ['litter'], { gap: 0.5, inCrowd: true, cast: false });
    } else {
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = 40 - i * 20;
        for (let j = 0; j < 4; j++) k.shrub(s * 16.2, z - s * (1.5 + j * 1.7), 0.8 + (j % 2) * 0.2);
        if ((i + (s > 0)) % 2) k.p('hedge', s * 12, z - s * 8.5, 0, { s: 0.8 }); else k.p('picket', s * 9, z - s * 5.5, Math.PI / 2, { lod: 1 });
        if (i % 3 === 1) k.p('hydrant', s * 5.6, z + 3, 0, { solid: false }); }
      k.poles(Array.from({ length: 8 }, (_, i) => [8.6, 80 - i * 30]));
      k.p('bicycle', 10, 12, 1, { solid: false, lod: 1 }); k.p('trashcan', 9.5, -9, 0, { solid: false, lod: 1 });
      k.grass = [1200, [-16, -70, 16, 50], '#d0f0b0', x => Math.abs(x) < 8.2, 2, 0.5];
    }
  },
  ilium(k, v) {
    if (v === 'highway') { k.poles(Array.from({ length: 16 }, (_, i) => [-13, 40 - i * 30])); for (let z = 30; z > -420; z -= 8) for (const s of [-1, 1]) k.box('= #555555 0.6', s * 10.1, 0, z, 0.15, 0.7, 0.15, { solid: false, seg: 10 }); }
    else if (!v) {
      strew(k, 40, [-11, -230, 11, 20], JUNK, { gap: 3, avoid: x => Math.abs(x) < 9.5 });
      strew(k, 30, [-40, -400, 40, -230], ['bricks', 'drum', 'tyre', ['rock2', 1, 2]], { avoid: x => Math.abs(x) < 12 });
      for (let z = 10; z > -90; z -= 26) k.p('hydrant', 8, z, 0, { solid: false, lod: 1 });
    }
  },
  nyc(k) {
    for (let z = 30; z > -60; z -= 15) for (const s of [-1, 1]) { k.p(z % 2 ? 'trashcan' : 'hydrant', s * 7.9, z + s * 3, 0, { solid: false, lod: 1 }); if ((z + 60) % 30 === 0) k.p('lamppole', s * 7.8, z, -s * Math.PI / 2, { solid: false }); }
    k.p('newsrack', -12, 6, Math.PI / 2, { solid: false }); k.p('chalk', 12, 8, -Math.PI / 2, { solid: false, lod: 1 }); k.p('newsbundle', 12, -25, 1.5, { solid: false });
  },
  river(k, v) {
    if (v === 'fair') {
      for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, z = 26 - (i >> 1) * 9; k.p('planter', s * 12, z, Math.PI / 2, { s: 2.2 }); k.shrub(s * 12, z, 0.9); k.p('bench', s * 14.5, z + 4, -s * Math.PI / 2); }
      for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = 28 - (i >> 1) * 12; k.box('= #dddddd 0.4 0.8', s * 24, 0, z, 0.15, 9, 0.15, { solid: false }); k.p('velvet', s * 24 + 0.7, z, 0, { y: 5.5, s: [0.55, 0.8, 0.5], tint: ['#e04030', '#f0b020', '#3070c0', '#30a060'][i % 4], solid: false }); }
      for (let i = 0; i < 40; i++) { const a = i / 40 * 6.28; k.tree(i % 2 ? 'tree_a' : 'tree_b', Math.cos(a) * 110, -20 + Math.sin(a) * 100, 2, { solid: false, thin: true }); }
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; k.shrub(Math.cos(a) * 21.5, -30 + Math.sin(a) * 21.5, 1.2, '#ffffff', i % 2 ? 4 : 1); }
    } else if (v === 'dresden67') {
      for (const s of [-1, 1]) { k.box('pavement', s * 6.2, 0, -10, 2, 0.1, 120, { solid: false }); for (let z = 30; z > -50; z -= 20) k.p('lamppole', s * 5.6, z + s * 5, -s * Math.PI / 2, { solid: false }); }
      strew(k, 30, [-30, -45, 30, 35], [['shrub', 0.8, 1.5]], { avoid: x => Math.abs(x) < 8 }); strew(k, 16, [-25, -45, 25, -15], ['bricks', ['heap_b', 0.4, 0.7]], { avoid: x => Math.abs(x) < 8 });
      for (let x = -30; x <= 30; x += 4) if (Math.abs(x) > 5) k.p('penfence', x, -44, 0, { solid: false, inst: true });
      k.grass = [1200, [-30, -45, 30, 35], '#c0d0b0', x => Math.abs(x) < 7.5, [2, 5], 0.8];
      k.p('sedan', -3.5, -20, 0, { tint: '#8090a0' }); k.p('bench', 8.5, 0, -Math.PI / 2);
    } else if (!v) {
      strew(k, 30, [-12, -45, -6, 45], [...ROCKS, ['rock1', 0.4, 0.7]], { y: -0.2, gap: 2.5 });
      strew(k, 30, [-6, -45, 30, 45], [['shrub', 0.8, 1.5]], { tint: '#ffd090', gap: 4, avoid: x => Math.abs(x - 16) < 6 });
      strew(k, 10, [-5, -40, 10, 40], WOODS, { gap: 4, y: -0.1 });
      k.poles(Array.from({ length: 8 }, (_, i) => [22, 100 - i * 30]));
    }
  },
  canyon(k) {
    strew(k, 40, [-30, -1, 30, 30], [...ROCKS, ['mesa', 0.6, 1.4]], { tint: '#e0a888', y: -0.1, gap: 3, avoid: (x, z) => Math.abs(x) < 4 && z < 8 });
    strew(k, 70, [-35, -1, 35, 35], [['shrub', 0.4, 0.9]], { tint: '#e0c890', gap: 3, avoid: (x, z) => Math.abs(x) < 4 && z < 8 });
    k.grass = [1600, [-25, -2, 25, 25], '#e0c8a0', (x, z) => Math.abs(x - 1) < 2 && z < 6, 5, 0.8];
  },
  mountain(k, v) {
    if (v === 'run') { for (let z = -10; z > -300; z -= 25) for (const s of [-1, 1]) k.p('golfflag', s * 14, z, 0, { solid: false, inst: true }); strew(k, 30, [-30, -300, 30, 10], [['snowdrift', 0.8, 1.5], ['boulder', 0.8, 1.6]], { avoid: x => Math.abs(x) < 13, y: -0.3 }); }
    else { strew(k, 12, [-14, -14, 14, 14], ['suitcase2', 'suitcase', 'box', 'duffel'], { gap: 3 }); strew(k, 20, [-30, -30, 30, 30], [['boulder', 0.6, 1.5], ['log', 1, 1.5]], { y: -0.2, gap: 5 }); }
  },
};
