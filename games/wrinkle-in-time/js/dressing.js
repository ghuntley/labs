// Dresses a place with the small things that gather in it and the marks that use and weather leave.
// Pure data: the same place is always dressed the same way. Nothing here blocks the way.
import { rng, hashStr } from './util.js';

// clutter: [model, weight]. wall / floor / ceil: [decal, size in metres, strength].
const STYLES = {
  attic: { n: 9, clutter: [['bookpile', 3], ['boxes', 3], ['toyblocks', 2], ['basket', 1], ['papers', 1], ['shoes', 1], ['satchel', 1]],
    wall: [['stain', 1.3, 0.7], ['crack', 1.2, 0.7], ['chips', 0.8, 0.8]], floor: [['scuff', 1.4, 0.6], ['stain', 0.9, 0.5]], webs: 4 },
  kitchen: { n: 6, clutter: [['basket', 2], ['broom', 2], ['sack', 2], ['shoes', 1], ['umbrella', 1], ['houseplant', 1]],
    wall: [['stain', 0.9, 0.4], ['crack2', 0.8, 0.4]], floor: [['scuff', 1.3, 0.5], ['spill', 0.7, 0.35]], ceil: [['stain', 1.4, 0.4]] },
  parlour: { n: 6, clutter: [['bookpile', 4], ['houseplant', 2], ['basket', 1], ['papers', 1]], radiator: 1,
    wall: [['crack', 0.9, 0.4]], floor: [['scuff', 1.3, 0.45]], ceil: [['stain', 1.5, 0.45], ['crack2', 1.6, 0.4]] },
  lab: { n: 8, clutter: [['bottles', 4], ['boxes', 2], ['papers', 2], ['sack', 1], ['bookpile', 1], ['toolbox', 1]],
    wall: [['damp', 2, 0.7], ['drip', 1.6, 0.6]], floor: [['spill', 1, 0.6], ['stain', 1.1, 0.6], ['crack', 1.4, 0.7]] },
  school: { n: 8, clutter: [['satchel', 4], ['bookpile', 3], ['wastebin', 2], ['papers', 2], ['houseplant', 1]], radiator: 1,
    wall: [['crack', 1.2, 0.5], ['stain', 1.2, 0.5], ['vent', 0.7, 1]], floor: [['scuff', 1.6, 0.6]], ceil: [['stain', 1.8, 0.6], ['crack2', 1.8, 0.5]] },
  office: { n: 4, clutter: [['bookpile', 2], ['wastebin', 2], ['boxes', 1], ['houseplant', 1]],
    wall: [['crack2', 1, 0.4]], floor: [['scuff', 1.2, 0.4]], ceil: [['stain', 1.4, 0.5]] },
  haunt: { n: 10, clutter: [['debris', 4], ['bottles', 2], ['candles', 2], ['sack', 1], ['bookpile', 1], ['papers', 1]], many: 2.2,
    wall: [['drip', 2.2, 0.9], ['drip2', 2, 0.9], ['damp', 2.4, 0.9], ['chips', 1.3, 1], ['crack', 1.6, 0.9], ['streak', 1.8, 0.8]],
    floor: [['litter', 1.4, 1], ['stain', 1.4, 0.8], ['scuff', 1.5, 0.7]], ceil: [['stain', 2, 0.8]], webs: 4 },
  hall: { n: 3, clutter: [['wastebin', 1], ['cardboxes', 1]],
    wall: [['vent', 1.4, 1], ['streak', 3, 0.4]], floor: [['scuff', 2.5, 0.4], ['grate', 1, 1]] },
  works: { n: 22, clutter: [['reels', 3], ['cardboxes', 3], ['cablecoil', 3], ['trolley', 2], ['canister', 2], ['toolbox', 2], ['printout', 2]], many: 3, around: /mainframe|pylon/,
    wall: [['vent', 1.6, 1], ['drip', 3, 0.6], ['streak', 3.5, 0.6], ['hazard', 1.6, 0.8]], floor: [['grate', 1.3, 1], ['spill', 1.8, 0.6], ['hazard', 2, 0.8], ['scuff', 2.5, 0.5], ['manhole', 1.6, 1]] },
  corridor: { n: 6, clutter: [['trolley', 1], ['canister', 1], ['wastebin', 1], ['cardboxes', 1]], many: 3,
    wall: [['vent', 0.8, 1]], high: 2.7, floor: [['grate', 0.8, 1], ['scuff', 1.6, 0.35], ['hazard', 1.2, 0.7]] },
  cell: { n: 0, clutter: [], wall: [['vent', 0.7, 0.8]], high: 2.6, sides: true, floor: [['grate', 0.8, 0.8]] },
};

// Out in the open. around: models that things gather near. ring: the band they lie in.
const OPEN = {
  woods: { n: 60, clutter: [['twigs', 4], ['stones', 2], ['mushrooms', 2], ['branch', 0.4]], floor: [['litter', 2.2, 0.8], ['moss', 2, 0.45]], decals: 40, around: /pine|maple|elm|stump|log/ },
  yard: { n: 50, clutter: [['twigs', 2], ['stones', 2], ['branch', 0.5]], floor: [['litter', 2, 0.8], ['moss', 1.8, 0.5]], decals: 24, around: /stonewall|fence|maple|oak|treefort/,
    under: [['appletree', 'apples', 1]], fixed: [['haybale', 24, 8, 0.4], ['haybale', 24.6, 9.2, 1.2], ['haybale', 23.4, 9.6, 2.2]] },
  uriel: { n: 30, clutter: [['stones', 3], ['twigs', 1], ['mushrooms', 1]], floor: [['moss', 2.4, 0.5]], decals: 14, around: /rock|oak|blossom/ },
  summit: { n: 16, clutter: [['stones', 1]], floor: [['crack', 3, 0.55], ['crack2', 2.5, 0.55], ['moss', 1.6, 0.3]], decals: 12, ring: [5, 10.5] },
  cave: { n: 50, clutter: [['stones', 3], ['shards', 3]], floor: [['crack', 3, 0.45], ['stain', 3, 0.4]], decals: 14, around: /rock|stalag/,
    inner: { c: [0, -62], r: [7.5, 9.6], n: 12, clutter: [['candles', 3], ['urn', 2], ['bottles', 2], ['bookpile', 2], ['pelts', 1], ['shards', 1]] } },
  ixchel: { n: 40, clutter: [['stones', 4], ['pods', 2], ['twigs', 1], ['branch', 0.5]], floor: [['stain', 3.5, 0.25]], decals: 10, around: /rock|tree|ixplant/ },
  den: { ring: [4.6, 5.6], n: 10, clutter: [['pelts', 3], ['urn', 2], ['pods', 3], ['basket', 1]], floor: [], decals: 0 },
  council: { ring: [13, 17.5], n: 14, clutter: [['rubble', 2], ['urn', 2], ['pods', 2], ['stones', 1]], floor: [['crack', 3.5, 0.7], ['crack2', 3, 0.7], ['moss', 2.5, 0.5], ['stain', 3, 0.5]], decals: 22, flat: 0.016 },
  dome: { ring: [16.5, 19], n: 10, clutter: [['canister', 1], ['cablecoil', 2]], floor: [['grate', 1.6, 0.9], ['crack', 4, 0.6], ['scuff', 3, 0.5]], decals: 18, flat: 0.004 },
};
// How much floor each thing takes, as a radius in metres.
export const SIZE = { bookpile: 0.3, papers: 0.35, shoes: 0.2, basket: 0.28, toyblocks: 0.4, boxes: 0.5, broom: 0.2, sack: 0.3, bottles: 0.35, satchel: 0.25, wastebin: 0.2, candles: 0.2, debris: 0.55,
  umbrella: 0.18, houseplant: 0.3, radiator: 0.5, reels: 0.4, cardboxes: 0.4, cablecoil: 0.6, trolley: 0.5, canister: 0.4, toolbox: 0.35, printout: 0.7, twigs: 0.6, stones: 0.5, mushrooms: 0.3,
  branch: 1.2, rubble: 1.1, urn: 0.45, pelts: 0.55, pods: 0.5, apples: 0.6, haybale: 0.6, shards: 0.5, hydrant: 0.2, litterbin: 0.3, bollard: 0.15, postbox: 0.3, streetbench: 1 };
const LOW = new Set(['papers', 'shoes', 'toyblocks', 'printout', 'cablecoil', 'twigs', 'stones', 'mushrooms', 'apples', 'pods', 'debris', 'branch']);
const CAP = { vent: 8, hazard: 4, grate: 8, manhole: 3, chips: 3 };
const AGAINST = new Set(['broom', 'trolley', 'boxes', 'canister', 'satchel']);

export const dressingModels = L => {
  const s = new Set(), add = st => { for (const [m] of st.clutter || []) s.add(m); for (const [, m] of st.under || []) s.add(m); for (const [m] of st.fixed || []) s.add(m); if (st.radiator) s.add('radiator'); if (st.inner) add(st.inner); };
  for (const r of L.rooms) if (STYLES[r.dress]) add(STYLES[r.dress]);
  if (OPEN[L.id]) add(OPEN[L.id]);
  if (L.id === 'camazotz') for (const m of ['hydrant', 'litterbin', 'bollard', 'postbox', 'streetbench']) s.add(m);
  return [...s];
};

const pick = (r, list) => { let t = r() * list.reduce((a, [, w]) => a + w, 0); for (const [m, w] of list) if ((t -= w) <= 0) return m; return list[0][0]; };

// boxOf(model) -> { lo: [x,y,z], hi: [x,y,z] } or null. density scales how much is placed.
// Returns { props: [{ m, x, y, z, ry, s }], decals: [{ k, x, y, z, n: [x,y,z], up: [x,y,z], size, a, spin, ground }] }.
export function dress(L, boxOf = () => null, density = 1) {
  const r = rng(hashStr(L.id + ':dress')), props = [], decals = [];
  const people = [...Object.values(L.marks), ...L.crowd];
  const clearOf = (x, z, pad) => people.every(p => Math.hypot(p.x - x, p.z - z) > pad) && Object.values(L.marks).every(m => !m.out || Math.hypot(m.out[0] - x, m.out[1] - z) > pad);
  // footprints of what already stands here
  const taken = [];
  for (const it of L.items) {
    if (it.many && !L.indoor) continue;
    if (it.prim) {
      if (it.prim === 'box' && !it.rx && !it.rz && it.y - it.h / 2 < 2.2 && it.y + it.h / 2 > 0.005) taken.push({ x: it.x, z: it.z, hw: it.w / 2, hd: it.d / 2, c: Math.cos(it.ry || 0), s: Math.sin(it.ry || 0), y0: it.y - it.h / 2, y1: it.y + it.h / 2, wall: it.wall, thin: it.h < 0.03 });
      else if (it.prim === 'cyl' && !it.open && it.y + it.h / 2 > 0.05 && it.y - it.h / 2 < 1) taken.push({ x: it.x, z: it.z, r: it.r, y0: it.y - it.h / 2, y1: it.y + it.h / 2 });
      continue;
    }
    const b = boxOf(it.m); if (!b || it.m === 'rug') continue;
    if (it.m === 'drapes' || it.m === 'curtains') { taken.push({ m: it.m, x: it.x, z: it.z, hw: 1, hd: 0.25, c: Math.cos(it.ry), s: Math.sin(it.ry), y0: it.y, y1: it.y + 1.7 }); continue; }
    const s = it.s || 1, c = Math.cos(it.ry || 0), sn = Math.sin(it.ry || 0), cx = (b.lo[0] + b.hi[0]) / 2 * s, cz = (b.lo[2] + b.hi[2]) / 2 * s;
    taken.push({ m: it.m, x: it.x + cx * c + cz * sn, z: it.z - cx * sn + cz * c, hw: (b.hi[0] - b.lo[0]) / 2 * s, hd: (b.hi[2] - b.lo[2]) / 2 * s, c, s: sn, y0: it.y + b.lo[1] * s, y1: it.y + b.hi[1] * s });
  }
  const hits = (x, z, rad, y0 = 0.02, y1 = 1, skipWalls = false) => taken.some(t => {
    if (t.thin || t.y1 < y0 || t.y0 > y1) return false;
    if (skipWalls && t.wall) return false;
    const dx = x - t.x, dz = z - t.z;
    return t.r !== undefined ? Math.hypot(dx, dz) < t.r + rad : Math.abs(dx * t.c - dz * t.s) < t.hw + rad && Math.abs(dx * t.s + dz * t.c) < t.hd + rad;
  });
  const rugs = L.items.filter(i => i.m === 'rug');
  const onRug = (x, z, pad) => rugs.some(g => Math.hypot(g.x - x, g.z - z) < 1.2 * (g.s || 1) + pad);
  const free = (x, z, rad) => props.every(p => Math.hypot(p.x - x, p.z - z) > rad + SIZE[p.m] * p.s);
  const spaced = (x, y, z, size) => decals.every(d => Math.hypot(d.x - x, d.y - y, d.z - z) > (d.size + size) * 0.4);
  const count = n => Math.round(n * density);

  // ---------------------------------------------------------------- rooms
  for (const R of L.rooms) {
    const st = STYLES[R.dress]; if (!st) continue;
    const area = (R.x1 - R.x0) * (R.z1 - R.z0), inRoom = (x, z, m = 0) => x > R.x0 + m && x < R.x1 - m && z > R.z0 + m && z < R.z1 - m;
    // the inward faces of this room's walls
    const faces = [], bare = (x, z) => !!L.noDress?.(x, z);
    for (const w of L.walls) {
      const [lo, hi, e0, e1] = w.alongX ? [R.x0, R.x1, R.z0, R.z1] : [R.z0, R.z1, R.x0, R.x1];
      const side = Math.abs(w.at - e0) < 0.05 ? 1 : Math.abs(w.at - e1) < 0.05 ? -1 : 0; if (!side) continue;
      const a = Math.max(w.a, lo + w.t / 2), b = Math.min(w.b, hi - w.t / 2); if (b - a < 0.4) continue;
      if (st.sides && !w.alongX) continue;
      faces.push({ ...w, a, b, side, plane: w.at + side * w.t / 2, open0: w.a > lo + 0.2, open1: w.b < hi - 0.2 });
    }
    if (!faces.length) continue;
    const total = faces.reduce((s, f) => s + f.b - f.a, 0);
    const along = pad => {
      let t = r() * total, f = faces[0]; for (const g of faces) { f = g; if ((t -= g.b - g.a) <= 0) break; }
      const a = f.a + pad + (f.open0 ? 0.5 : 0), b = f.b - pad - (f.open1 ? 0.5 : 0); if (b <= a) return null;
      const u = r.range(a, b);
      return { f, u, at: off => (f.alongX ? [u, f.plane + f.side * off] : [f.plane + f.side * off, u]), n: f.alongX ? [0, 0, f.side] : [f.side, 0, 0] };
    };
    const top = (x, z) => Math.min(R.h, L.ceilAt ? L.ceilAt(x, z) : R.h);

    if (st.radiator) for (const it of L.items) if (it.m === 'window' && inRoom(it.x, it.z, -0.3) && it.y > 0.85) {
      const x = it.x + Math.sin(it.ry) * 0.16, z = it.z + Math.cos(it.ry) * 0.16;
      if (!hits(x, z, 0.3, 0.1, 0.7, true) && clearOf(x, z, 0.6)) props.push({ m: 'radiator', x, y: 0, z, ry: it.ry, s: 1 });
    }
    let placed = 0; const want = count(st.n), hosts = st.around ? taken.filter(t => t.m && st.around.test(t.m) && inRoom(t.x, t.z)) : [];
    for (let i = 0; i < want * 30 && placed < want; i++) {
      const m = pick(r, st.clutter), s = r.range(0.9, 1.1), rad = SIZE[m] * s, q = along(rad); if (!q) continue;
      let [x, z] = q.at(rad * (AGAINST.has(m) ? 0.6 : 0.85) + r() * (LOW.has(m) ? 0.5 : 0.12)); const spin = r() * 6.283;
      if (hosts.length && r() < 0.7) { // low things in front of the machines, tall ones behind
        const h = r.pick(hosts), lx = r.range(-h.hw, h.hw), lz = (LOW.has(m) ? 1 : -1) * (h.hd + rad + 0.1);
        x = h.x + lx * h.c + lz * h.s; z = h.z - lx * h.s + lz * h.c;
      }
      if (!inRoom(x, z, rad * 0.5) || hits(x, z, rad * 0.8, 0.02, 1.2, true) || (L.blocked(x, z, rad * 0.5) && !hits(x, z, rad, 0, 3)) || !free(x, z, rad)) continue;
      if (!clearOf(x, z, rad + (LOW.has(m) ? 0.4 : 0.7)) || (!LOW.has(m) && onRug(x, z, 0))) continue;
      if (L.pads?.some(p => Math.hypot(p.x - x, p.z - z) < (p.r || 3) + rad + 1)) continue;
      if (L.keepClear?.some(([cx, cz, cr]) => Math.hypot(cx - x, cz - z) < cr) || bare(x, z)) continue;
      props.push({ m, x, y: 0, z, ry: AGAINST.has(m) ? Math.atan2(q.n[0], q.n[2]) + (spin - 3.14) * 0.05 : spin, s }); placed++;
    }
    const k = (st.many || 1) * Math.min(2.5, Math.max(0.7, area / 60));
    const used = {};
    const lay = (list, n, f) => { if (!list?.length) return; for (let i = 0, done = 0; i < n * 12 && done < n; i++) { const d = r.pick(list); if ((used[d[0]] || 0) >= (CAP[d[0]] || 99)) continue; if (f(...d)) { done++; used[d[0]] = (used[d[0]] || 0) + 1; } } };
    lay(st.wall, count(4 * k), (kind, size, a) => {
      const q = along(size * 0.4); if (!q) return false;
      const [x, z] = q.at(0.006), H = top(x, z), lo = q.f.dado + size * 0.35;
      let y = kind === 'damp' ? size * 0.36 : kind.startsWith('drip') || kind === 'streak' ? H - size * 0.5 - 0.01 : st.high ?? r.range(Math.max(lo, size * 0.5), Math.max(lo, H - size * 0.5));
      if (kind === 'vent' && !st.high) y = Math.min(H - 0.6, Math.max(2.3, H * 0.6));
      if (kind === 'hazard') y = 1.4;
      if (y + size * 0.3 > H + 0.01 || (q.f.dado && y - size * 0.3 < q.f.dado)) return false;
      const [px, pz] = q.at(0.1);
      if (bare(x, z) || hits(px, pz, size * 0.35, y - size * 0.4, y + size * 0.4, true) || !spaced(x, y, z, size)) return false;
      decals.push({ k: kind, x, y, z, n: q.n, up: [0, 1, 0], size, a, spin: kind.startsWith('crack') || kind === 'stain' ? r() * 6.28 : 0 }); return true;
    });
    const spot = (list, n, y, up) => lay(list, n, (kind, size, a) => {
      const m = size * 0.4, x = r.range(R.x0 + m, R.x1 - m), z = r.range(R.z0 + m, R.z1 - m);
      if (up > 0 && (onRug(x, z, size * 0.3) || hits(x, z, size * 0.3, 0.001, 0.3) || taken.some(t => t.thin && Math.abs(x - t.x) < t.hw + size * 0.4 && Math.abs(z - t.z) < t.hd + size * 0.4))) return false;
      if (bare(x, z) || !spaced(x, y, z, size)) return false;
      const square = kind === 'grate' || kind === 'hazard' || kind === 'manhole';
      decals.push({ k: kind, x, y, z, n: [0, up, 0], up: [0, 0, -1], size, a, spin: square ? r.int(0, 3) * Math.PI / 2 : r() * 6.28 }); return true;
    });
    spot(st.floor, count(4 * k), 0.006, 1);
    if (R.ceil) spot(st.ceil, count(1.5 * k), R.h - 0.006, -1);
    // cobwebs in the upper corners
    for (const [cx, cz, sx, sz] of [[R.x0, R.z0, 1, 1], [R.x1, R.z0, -1, 1], [R.x0, R.z1, 1, -1], [R.x1, R.z1, -1, -1]].slice(0, count(st.webs || 0))) {
      const size = 0.9, x = cx + sx * 0.11, z = cz + sz * 0.11, y = top(x, z) - size / 2 - 0.02;
      // the web's corner is at the top left of its picture
      decals.push({ k: 'web', x: x + sx * size / 2, y, z: z + sz * 0.004, n: [0, 0, sz], up: [0, 1, 0], size, a: 0.7, spin: 0, flip: sx * sz < 0 });
    }
  }
  // soot over every hearth
  for (const it of L.items) {
    const f = { hearth: [1.75, 0.1, 1.5], inglenook: [2.35, 0.51, 2.2] }[it.m]; if (!f) continue;
    const n = [Math.sin(it.ry), 0, Math.cos(it.ry)];
    decals.push({ k: 'soot', x: it.x + n[0] * f[1], y: it.y + f[0], z: it.z + n[2] * f[1], n, up: [0, 1, 0], size: f[2], a: 0.75, spin: 0 });
  }

  // ---------------------------------------------------------------- open ground
  const O = OPEN[L.id];
  if (O) {
    const b = L.bounds, ground = (x, z) => (O.flat !== undefined ? O.flat : L.height(x, z));
    const anchors = O.around ? L.items.filter(i => !i.prim && O.around.test(i.m) && i.x > b.x0 - 8 && i.x < b.x1 + 8 && i.z > b.z0 - 8 && i.z < b.z1 + 8 && !(L.caveAt !== undefined && i.z < L.caveAt + 2)) : [];
    const where = () => {
      if (O.ring) { const a = r() * 6.283, d = r.range(...O.ring); return [Math.sin(a) * d, Math.cos(a) * d]; }
      if (anchors.length && r() < 0.6) { const i = r.pick(anchors), a = r() * 6.283, d = r.range(1.2, 3.5); return [i.x + Math.cos(a) * d, i.z + Math.sin(a) * d]; }
      const z = r.range(b.z0, b.z1);
      return [L.path ? L.path.x(z) + r.range(-1, 1) * (L.path.w(z) + 3) : r.range(b.x0, b.x1), z];
    };
    const ok = (x, z) => !(L.water && L.height(x, z) < L.water.y + 0.2) && !(L.caveAt !== undefined && z < L.caveAt + 3) && !(L.keepClear?.some(([cx, cz, cr]) => Math.hypot(cx - x, cz - z) < cr)) && !(L.noDress?.(x, z));
    for (const [m, x, z, ry] of O.fixed || []) props.push({ m, x, y: ground(x, z), z, ry, s: 1 });
    for (const [host, m, n] of O.under || []) for (const it of L.items) if (it.m === host) for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = r.range(0.8, 1.8), x = it.x + Math.cos(a) * d, z = it.z + Math.sin(a) * d;
      if (r() <= density && clearOf(x, z, 0.8)) props.push({ m, x, y: ground(x, z), z, ry: a, s: 1 });
    }
    const scatter = (list, n, at, valid) => {
      for (let i = 0, done = 0; i < n * 15 && done < n; i++) {
        const m = pick(r, list), s = r.range(0.8, 1.3), rad = SIZE[m] * s, [x, z] = at(), ry = r() * 6.283;
        if (!valid(x, z) || !clearOf(x, z, rad + (LOW.has(m) ? 0.6 : 1.5)) || L.blocked(x, z, rad * 0.6) || hits(x, z, rad * 0.6) || !free(x, z, rad)) continue;
        if (L.arena && !LOW.has(m) && Math.hypot(x - L.arena.x, z - L.arena.z) < 11) continue;
        props.push({ m, x, y: O.flat !== undefined ? 0 : L.height(x, z) - 0.01, z, ry, s }); done++;
      }
    };
    scatter(O.clutter, count(O.n), where, ok);
    if (O.inner) { const I = O.inner; scatter(I.clutter, count(I.n), () => { const a = r.range(0.7, 5.58), d = r.range(...I.r); return [I.c[0] + Math.sin(a) * d, I.c[1] + Math.cos(a) * d]; }, (x, z) => !onRug(x, z, 0.3)); }
    for (let i = 0, done = 0, n = count(O.decals); i < n * 10 && done < n; i++) {
      const [kind, size0, a] = r.pick(O.floor), size = size0 * r.range(0.7, 1.3);
      const [x, z] = O.ring ? (() => { const t = r() * 6.283, d = Math.sqrt(r()) * O.ring[1]; return [Math.sin(t) * d, Math.cos(t) * d]; })() : where();
      const y = ground(x, z);
      if (!ok(x, z) || !spaced(x, y, z, size)) continue;
      decals.push({ k: kind, x, y, z, n: [0, 1, 0], up: [0, 0, -1], size, a, spin: r() * 6.28, ground: O.flat === undefined }); done++;
    }
  }

  // ---------------------------------------------------------------- Camazotz: everything in its appointed place
  if (L.id === 'camazotz') {
    const flat = (k, x, y, z, size, a = 1, spin = 0) => decals.push({ k, x, y: y + 0.006, z, n: [0, 1, 0], up: [0, 0, -1], size, a, spin });
    const put = (m, x, y, z, ry = 0) => { if (clearOf(x, z, 1.2)) props.push({ m, x, y, z, ry, s: 1 }); };
    for (let z = 4; z > -124; z -= 6) flat('line', 0, 0.03, z, 2.2, 0.45);
    for (let x = 36; x < 128; x += 6) flat('line', x, 0.06, -150, 2.2, 0.45, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const z = -8 - i * 12;
      if (i % 2) flat('manhole', 1.8, 0.03, z - 3, 1.5); else flat('patch', -1.9, 0.03, z + 2, 2.2, 0.6, i);
      for (const s of [-1, 1]) {
        flat('grate', s * 3.6, 0.03, z - 4, 0.9, 1, Math.PI / 2);
        flat('crack', s * 4.8, 0.1, z + 3, 1.3, 0.5, i + s);
        if (i % 2 === 0) put('hydrant', s * 5.3, 0.1, z + 4.5, s > 0 ? -Math.PI / 2 : Math.PI / 2); else put('litterbin', s * 5.3, 0.1, z + 4.5);
        put('litterbin', s * 11.5, 0, z - 4.2 * s);
      }
    }
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      const z = -90 - i * 22;
      put('postbox', s * 5.3, 0.1, z + 5, s > 0 ? -Math.PI / 2 : Math.PI / 2); put('litterbin', s * 5.3, 0.1, z - 5);
      flat('manhole', s * 2, 0.03, z + 6 * s, 1.6); flat('grate', s * 3.6, 0.03, z - 8, 0.9, 1, Math.PI / 2); flat('spill', s * 1.5, 0.03, z - 2, 2, 0.5, i);
      for (const o of [-6.5, 6.5]) decals.push({ k: 'drip', x: s * 8.84, y: 2.2, z: z + o, n: [-s, 0, 0], up: [0, 1, 0], size: 1.5, a: 0.6, spin: 0 });
    }
    for (let i = -2; i <= 2; i++) for (let j = 0; j < 4; j++) {
      const x = i * 11, z = -132 - j * 13;
      if ((i + j) % 2 === 0) flat(i === 0 ? 'manhole' : 'grate', i ? x : 4, 0.05, z, 1.8, 0.9);
      else flat(j % 2 ? 'crack' : 'stain', x, 0.05, z, 4, 0.5, i * 2 + j);
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) put('bollard', s * (8 + i * 3.5), 0.05, -127);
      for (let i = 0; i < 3; i++) { put('streetbench', s * 27.5, 0.05, -134 - i * 14 - (s > 0 && i === 1 ? 6 : 0), s > 0 ? -Math.PI / 2 : Math.PI / 2); put('litterbin', s * 27.5, 0.05, -131.5 - i * 14 - (s > 0 && i === 1 ? 6 : 0)); }
      for (let i = 0; i < 5; i++) { put('bollard', 60 + i * 16, 0, -150 + s * 8); flat(i % 2 ? 'manhole' : 'patch', 64 + i * 16, 0.06, -150 + s * 3.5, i % 2 ? 1.6 : 2.6, i % 2 ? 1 : 0.6, i); }
    }
  }
  return { props, decals };
}
