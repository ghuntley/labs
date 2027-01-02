// Dresses a place with the small things that gather in it and the marks that use and weather leave.
// Pure data: the same place is always dressed the same way. Nothing here blocks the way.
import { rng, hashStr } from './util.js';

// clutter: [model, weight]. wall / floor / ceil: [decal, size in metres, strength].
const STYLES = {
  ship: { n: 4, clutter: [['case', 3], ['duffel', 2], ['cablecoil', 2], ['medkit', 1]], many: 1.5,
    wall: [['vent', 0.8, 0.9], ['access', 0.8, 0.9], ['streak', 1.6, 0.4], ['n07', 0.8, 0.7]], floor: [['grate', 1, 0.9], ['scuff', 1.6, 0.5], ['hazard', 1.3, 0.6], ['access', 0.9, 0.8]], ceil: [['vent', 0.9, 0.8]] },
  crypt: { n: 4, clutter: [['medkit', 3], ['canisters', 2], ['case', 1]], many: 1.5,
    wall: [['frost', 1.4, 0.6], ['vent', 0.8, 0.9], ['n12', 0.9, 0.7], ['drip', 1.6, 0.4]], floor: [['frost', 1.8, 0.5], ['grate', 1, 0.9], ['scuff', 1.6, 0.4]], ceil: [['frost', 1.8, 0.4]] },
  works: { n: 12, clutter: [['toolbox', 3], ['pcrate', 3], ['container', 2], ['jerrycan', 2], ['gastank', 2], ['cart', 1], ['chest', 1], ['cablecoil', 3], ['canisters', 2], ['scrap', 2]], many: 2.2, around: /fab|machine|rack/,
    wall: [['vent', 1.2, 1], ['drip', 2.4, 0.6], ['streak', 2.6, 0.6], ['hazard', 1.4, 0.8], ['access', 1, 0.9], ['burn', 1.4, 0.5]], floor: [['grate', 1.3, 1], ['spill', 1.6, 0.6], ['hazard', 1.8, 0.8], ['scuff', 2.4, 0.5], ['burn', 1.4, 0.4], ['chevron', 1.4, 0.6]], ceil: [['vent', 1.4, 0.8]] },
  clinic: { n: 6, clutter: [['medkit', 3], ['cart', 2], ['wastebin', 2], ['canisters', 1]], many: 1.5,
    wall: [['vent', 0.8, 0.8], ['access', 0.7, 0.7]], floor: [['scuff', 1.8, 0.3], ['grate', 0.9, 0.7], ['chevron', 1.4, 0.35]], ceil: [['vent', 1.1, 0.7]] },
  flat: { n: 5, clutter: [['bookpile', 4], ['smallplant', 1], ['wastebin', 1], ['duffel', 1]],
    wall: [['crack', 0.9, 0.35], ['vent', 0.5, 0.7]], floor: [['scuff', 1.3, 0.4]], ceil: [['stain', 1.4, 0.3]] },
  lounge: { n: 4, clutter: [['smallplant', 2], ['boxes', 1]],
    wall: [['vent', 0.8, 0.7], ['stain', 1.2, 0.3]], floor: [['scuff', 1.8, 0.4], ['spill', 1, 0.3]], ceil: [['vent', 1.2, 0.6]] },
  studio: { n: 5, clutter: [['smallplant', 2], ['bookpile', 3]],
    wall: [['crack', 0.8, 0.25]], floor: [['scuff', 1.2, 0.3]], ceil: [['vent', 0.6, 0.6]] },
  kitchen: { n: 4, clutter: [['boxes', 1], ['wastebin', 1], ['smallplant', 1], ['bookpile', 1]],
    wall: [['stain', 0.9, 0.4], ['crack', 0.8, 0.4], ['damp', 1.2, 0.3]], floor: [['scuff', 1.3, 0.5], ['spill', 0.7, 0.3]], ceil: [['stain', 1.4, 0.4]] },
  cell: { n: 1, clutter: [['boxes', 1]], many: 2,
    wall: [['drip', 2, 0.8], ['drip2', 1.8, 0.7], ['damp', 2, 0.8], ['crack', 1.4, 0.8], ['vent', 0.7, 0.9], ['stain', 1.2, 0.6]], floor: [['grate', 0.8, 0.9], ['stain', 1.4, 0.6], ['crack', 1.6, 0.7]], ceil: [['stain', 1.8, 0.7]] },
};

// Out in the open. around: models that things gather near.
const OPEN = {
  yard: { n: 36, clutter: [['pebbles', 1]], floor: [['litter', 2, 0.8], ['moss', 1.8, 0.4], ['stain', 2, 0.3]], decals: 22, around: /fence|swings|climber|slide|bench|boulder/,
    fixed: [['trashcan', -15, 12.5, 0.3], ['utility', 15.5, -15, 0.2]] },
  street: { n: 0, clutter: [], floor: [['stain', 2.5, 0.4], ['crack', 2.5, 0.6], ['scuff', 2.5, 0.4]], decals: 16, flat: 0.006, box: [-30, 30, -9, 13],
    fixed: [['trashcan', -20, 8, 0], ['utility', 20.5, 10, 3.14], ['trashcan', 18, -8, 0.2], ['barrier', -24, -12, 1.57], ['barrier', -24, -14, 1.57], ['barrier', 24, -18, 1.57]] },
};
// How much floor each thing takes, as a radius in metres.
export const SIZE = { toolbox: 0.3, medkit: 0.3, pcrate: 0.35, container: 0.3, jerrycan: 0.25, gastank: 0.25, cart: 0.55, chest: 0.4, boxes: 0.35, utility: 0.35, trashcan: 0.8, cablecoil: 0.55, canisters: 0.35,
  case: 0.35, duffel: 0.45, bulbs: 0.15, bookpile: 0.25, smallplant: 0.35, wastebin: 0.2, bollard: 0.15, pebbles: 0.45, scrap: 0.45, barrier: 0.8 };
const LOW = new Set(['cablecoil', 'pebbles', 'scrap', 'bulbs', 'bookpile', 'medkit']);
const CAP = { vent: 6, hazard: 4, grate: 6, manhole: 3, access: 4, chevron: 2, n07: 1, n12: 1 };
const AGAINST = new Set(['cart', 'chest', 'boxes', 'pcrate']);

export const dressingModels = L => {
  const s = new Set(L.clutter.map(c => c.m)), add = st => { for (const [m] of st.clutter || []) s.add(m); for (const [m] of st.fixed || []) s.add(m); };
  for (const r of L.rooms) if (STYLES[r.dress]) add(STYLES[r.dress]);
  if (OPEN[L.id]) add(OPEN[L.id]);
  return [...s];
};

const pick = (r, list) => { let t = r() * list.reduce((a, [, w]) => a + w, 0); for (const [m, w] of list) if ((t -= w) <= 0) return m; return list[0][0]; };

// boxOf(model) -> { lo: [x,y,z], hi: [x,y,z] } or null. density scales how much is placed.
// Returns { props: [{ m, x, y, z, ry, s }], decals: [{ k, x, y, z, n: [x,y,z], up: [x,y,z], size, a, spin, ground }] }.
export function dress(L, boxOf = () => null, density = 1) {
  const r = rng(hashStr(L.id + ':dress')), props = L.clutter.map(c => ({ ...c })), decals = L.decals.map(d => ({ ...d }));
  const people = [...Object.values(L.marks), ...L.crowd];
  const clearOf = (x, z, pad) => people.every(p => Math.hypot(p.x - x, p.z - z) > pad) && Object.values(L.marks).every(m => !m.out || Math.hypot(m.out[0] - x, m.out[1] - z) > pad);
  // footprints of what already stands here
  const taken = [];
  for (const it of L.items) {
    if ((it.many && !L.indoor) || it.q) continue;
    if (it.prim) {
      if (it.prim === 'box' && !it.rx && !it.rz && it.y - it.h / 2 < 2.2 && it.y + it.h / 2 > 0.005) taken.push({ x: it.x, z: it.z, hw: it.w / 2, hd: it.d / 2, c: Math.cos(it.ry || 0), s: Math.sin(it.ry || 0), y0: it.y - it.h / 2, y1: it.y + it.h / 2, wall: it.wall, thin: it.h < 0.03 });
      else if (it.prim === 'cyl' && !it.open && it.y + it.h / 2 > 0.05 && it.y - it.h / 2 < 1) taken.push({ x: it.x, z: it.z, r: it.r, y0: it.y - it.h / 2, y1: it.y + it.h / 2 });
      continue;
    }
    const b = boxOf(it.m); if (!b || it.m === 'rug') continue;
    if (it.m === 'drapes') { taken.push({ m: it.m, x: it.x, z: it.z, hw: 1, hd: 0.25, c: Math.cos(it.ry), s: Math.sin(it.ry), y0: it.y, y1: it.y + 1.7 }); continue; }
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
  const free = (x, z, rad) => props.every(p => Math.hypot(p.x - x, p.z - z) > rad + (SIZE[p.m] || 0.3) * p.s);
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
      if (kind === 'hazard' || kind === 'access' || kind[0] === 'n') y = 1.4;
      if (y + size * 0.3 > H + 0.01 || (q.f.dado && y - size * 0.3 < q.f.dado)) return false;
      const [px, pz] = q.at(0.1);
      if (bare(x, z) || hits(px, pz, size * 0.35, y - size * 0.4, y + size * 0.4, true) || !spaced(x, y, z, size)) return false;
      decals.push({ k: kind, x, y, z, n: q.n, up: [0, 1, 0], size, a, spin: kind.startsWith('crack') || kind === 'stain' ? r() * 6.28 : 0 }); return true;
    });
    const spot = (list, n, y, up) => lay(list, n, (kind, size, a) => {
      const m = size * 0.4, x = r.range(R.x0 + m, R.x1 - m), z = r.range(R.z0 + m, R.z1 - m);
      if (up > 0 && (onRug(x, z, size * 0.3) || hits(x, z, size * 0.3, 0.001, 0.3) || taken.some(t => t.thin && Math.abs(x - t.x) < t.hw + size * 0.4 && Math.abs(z - t.z) < t.hd + size * 0.4))) return false;
      if (bare(x, z) || !spaced(x, y, z, size)) return false;
      const square = /grate|hazard|manhole|access|vent|chevron/.test(kind);
      decals.push({ k: kind, x, y, z, n: [0, up, 0], up: [0, 0, -1], size, a, spin: square ? r.int(0, 3) * Math.PI / 2 : r() * 6.28 }); return true;
    });
    spot(st.floor, count(4 * k), 0.006, 1);
    if (R.ceil) spot(st.ceil, count(1.5 * k), R.h - 0.006, -1);
  }

  // ---------------------------------------------------------------- open ground
  const O = OPEN[L.id];
  if (O) {
    const b = L.bounds, ground = (x, z) => (O.flat !== undefined ? O.flat : L.height(x, z));
    const anchors = O.around ? L.items.filter(i => !i.prim && O.around.test(i.m) && i.x > b.x0 - 8 && i.x < b.x1 + 8 && i.z > b.z0 - 8 && i.z < b.z1 + 8) : [];
    const where = () => {
      if (O.box) return [r.range(O.box[0], O.box[1]), r.range(O.box[2], O.box[3])];
      if (anchors.length && r() < 0.6) { const i = r.pick(anchors), a = r() * 6.283, d = r.range(1.2, 3.5); return [i.x + Math.cos(a) * d, i.z + Math.sin(a) * d]; }
      const z = r.range(b.z0, b.z1);
      return [r.range(b.x0, b.x1), z];
    };
    const ok = (x, z) => !(L.keepClear?.some(([cx, cz, cr]) => Math.hypot(cx - x, cz - z) < cr)) && !(L.noDress?.(x, z));
    for (const [m, x, z, ry] of O.fixed || []) props.push({ m, x, y: ground(x, z), z, ry, s: 1 });
    const scatter = (list, n, at, valid) => {
      for (let i = 0, done = 0; i < n * 15 && done < n; i++) {
        const m = pick(r, list), s = r.range(0.8, 1.3), rad = SIZE[m] * s, [x, z] = at(), ry = r() * 6.283;
        if (!valid(x, z) || !clearOf(x, z, rad + (LOW.has(m) ? 0.6 : 1.5)) || L.blocked(x, z, rad * 0.6) || hits(x, z, rad * 0.6) || !free(x, z, rad)) continue;
        props.push({ m, x, y: O.flat !== undefined ? 0 : L.height(x, z) - 0.01, z, ry, s }); done++;
      }
    };
    scatter(O.clutter, count(O.n), where, ok);
    for (let i = 0, done = 0, n = count(O.decals); i < n * 10 && done < n; i++) {
      const [kind, size0, a] = r.pick(O.floor), size = size0 * r.range(0.7, 1.3);
      const [x, z] = where();
      const y = ground(x, z);
      if (!ok(x, z) || !spaced(x, y, z, size)) continue;
      decals.push({ k: kind, x, y, z, n: [0, 1, 0], up: [0, 0, -1], size, a, spin: r() * 6.28, ground: O.flat === undefined }); done++;
    }
  }

  if (L.id === 'street') { // wear on the road
    const flat = (k, x, z, size, a = 1, spin = 0) => decals.push({ k, x, y: -0.012, z, n: [0, 1, 0], up: [0, 0, -1], size, a, spin });
    for (let i = 0; i < 14; i++) {
      const x = -50 + i * 7.5 + r();
      if (i % 3 === 0) flat('manhole', x, -13.5, 1.6); else if (i % 3 === 1) flat('patch', x, -18.5, 2.6, 0.6, i); else flat(r() < 0.5 ? 'crack' : 'spill', x, -14 - r() * 4, 2.6, 0.6, i);
      if (i % 2) flat('grate', x + 2, i % 4 === 1 ? -10.6 : -21.4, 1.1);
    }
    for (let z = -11; z > -21.5; z -= 1.6) flat('line', 0, z, 3.2, 0.6, Math.PI / 2);
  }
  if (L.id === 'theseus' && L.lookName === 'alarm') for (let i = 0; i < 10; i++) { // scorch marks of the attack
    const x = r.range(-1.2, 1.2), z = r.pick([-27, -22, -18, -8, 0, 5, 10, 17, 28, 38]) + r();
    decals.push({ k: i % 3 ? 'burn' : 'spill', x, y: 0.012, z, n: [0, 1, 0], up: [0, 0, -1], size: r.range(1.2, 2.2), a: 0.8, spin: r() * 6.28 });
  }
  return { props, decals };
}
