// Where small things gather and where wear marks a place. Pure planning, no rendering:
// dressing.js draws what this returns. Nothing here touches the simulation.

import { rng, hashStr, clamp } from '../util.js';

// cells of assets/tex/decals.webp
export const DECAL = { crack: 0, crack2: 1, damp: 2, soot: 3, drip: 4, moss: 5, steps: 6, ruts: 7, wet: 8, frost: 9, grit: 10, straw: 11, sigil: 12, tally: 13, rust: 14, worn: 15 };
const D = DECAL;

// low: lies underfoot. tall: stands against walls or beyond where anyone walks.
const KINDS = {
  town: { low: ['pebble', 'pebble', 'straw', 'chip'], tall: ['pot', 'bucket', 'box', 'sack', 'basket', 'logs'], ground: [D.damp, D.grit, D.straw, D.crack, D.worn, D.wet], wall: [D.drip, D.crack2, D.damp, D.moss, D.sigil, D.drip] },
  city: { low: ['paper', 'pebble', 'scrap'], tall: ['bin', 'drum', 'box', 'pipe'], ground: [D.crack, D.crack2, D.damp, D.wet, D.grit, D.worn], wall: [D.drip, D.drip, D.crack, D.tally, D.rust, D.damp] },
  works: { low: ['chip', 'scrap', 'pebble'], tall: ['drum', 'box', 'pipe', 'logs'], ground: [D.damp, D.soot, D.grit, D.ruts, D.steps], wall: [D.rust, D.drip, D.tally, D.soot] },
  farm: { low: ['pebble', 'twig', 'straw', 'tuft'], tall: ['pot', 'bucket', 'logs', 'basket', 'sack'], ground: [D.straw, D.grit, D.damp, D.worn, D.ruts], wall: [D.moss, D.drip, D.crack2, D.damp] },
  wood: { low: ['twig', 'twig', 'cone', 'pebble', 'tuft'], tall: ['stump', 'branch', 'stone'], ground: [D.moss, D.grit, D.damp], wall: [D.moss, D.damp] },
  field: { low: ['pebble', 'tuft', 'twig', 'straw'], tall: ['stone', 'branch'], ground: [D.grit, D.damp, D.worn], wall: [D.moss, D.crack2] },
  snowtown: { low: ['lump', 'lump', 'chip', 'shard'], tall: ['logs', 'bucket', 'box', 'bank'], ground: [D.steps, D.ruts, D.grit, D.steps], wall: [D.frost, D.drip, D.crack2] },
  snowwood: { low: ['lump', 'twig', 'cone', 'lump'], tall: ['bank', 'branch', 'stump'], ground: [D.steps, D.grit], wall: [D.frost] },
  ice: { low: ['lump', 'shard', 'lump'], tall: ['bank', 'slab'], ground: [D.crack2, D.steps], wall: [] },
  scree: { low: ['pebble', 'pebble', 'shard', 'lump'], tall: ['stone', 'slab', 'bank'], ground: [D.grit, D.crack, D.steps], wall: [] },
  ash: { low: ['cinder', 'cinder', 'char'], tall: ['char', 'stone'], ground: [D.soot, D.soot, D.grit], wall: [D.soot, D.crack] },
  // indoors
  home: { low: ['chip', 'paper'], tall: ['pot', 'basket', 'books', 'logs', 'jug'], ground: [D.worn, D.damp, D.grit], wall: [D.damp, D.crack2], n: 5 },
  hall: { low: [], tall: ['urn', 'urn', 'pot'], n: 6, ground: [D.worn, D.crack2], wall: [D.damp, D.crack] },
  rough: { n: 6, low: ['straw', 'chip', 'pebble'], tall: ['sack', 'bucket', 'logs', 'pot', 'box'], ground: [D.straw, D.grit, D.damp, D.worn], wall: [D.damp, D.drip, D.crack] },
  clean: { n: 4, low: ['paper'], tall: ['books', 'pot', 'case'], ground: [D.worn], wall: [] },
  plant: { n: 8, low: ['scrap', 'paper'], tall: ['drum', 'box', 'pipe', 'bin'], ground: [D.damp, D.crack, D.grit, D.worn, D.wet], wall: [D.rust, D.drip, D.tally, D.crack] },
  bare: { n: 0, low: [], tall: [], ground: [D.damp, D.grit, D.crack2], wall: [D.damp, D.drip, D.crack] },
};
const SET = {
  street: 'town', port: 'town', palace: 'town', harbor: 'town', rer: 'town', mishnory: 'city', city: 'city', farm: 'works',
  village: 'farm', plains: 'farm', coast: 'field', fastness: 'wood', heartwood: 'wood', domain: 'snowtown', estre: 'snowtown', sassinoth: 'snowtown',
  thore: 'snowwood', camp: 'ice', ice: 'ice', lake: 'ice', moraine: 'scree', firehills: 'scree', cliffs: 'ice', abyss: 'ice', fen: 'ice',
  hearth: 'home', island: 'home', tower: 'home', garret: 'home', inn: 'home', anteroom: 'hall', redhall: 'hall', circle: 'hall', estrehall: 'hall',
  hut: 'rough', cellar: 'rough', barracks: 'rough', salon: 'clean', suite: 'clean', banquet: 'clean', council: 'clean', ward: 'clean',
  factory: 'plant', cell: 'bare', truck: 'bare',
};
const BUILDING = /^(house\d|cottage2?|lodge\d|hutOut|hallOut|keep|barn|rerHouse|redHouse|block\d|warehouse|barracksOut|checkpoint|kiosk|tower\d|gatehouse|borderGate|ruin|sawmill)$/;

export function kindOf(L) {
  if (L.void || L.room?.tent) return null;
  const K = L.course;
  if (K) {
    const C = K.C;
    if (C.sea || C.flags || K.id === 'escape' || K.id === 'haharath') return null;
    if (C.town) return 'town';
    if (C.burn) return 'ash';
    if (C.green) return C.woods ? 'wood' : 'field';
    if (K.id === 'sembensyen' || C.volcano === 1) return 'scree';
    return C.woods ? 'snowwood' : 'ice';
  }
  let k = SET[L.id] || null;
  if (k && L.snowy && !L.indoor && (k === 'town' || k === 'farm') && /snow|trodden|drift/.test(L.ground?.a || '')) k = 'snowtown';
  return k;
}

// A coarse map of what stands on a room's floor, read from its triangles.
export function occupancy(parts, hw, hd, cell = 0.25) {
  const W = Math.ceil(hw * 2 / cell), H = Math.ceil(hd * 2 / cell), G = new Uint8Array(W * H);
  const mark = (x, z) => { const i = Math.floor((x + hw) / cell), j = Math.floor((z + hd) / cell); if (i >= 0 && j >= 0 && i < W && j < H) G[j * W + i] = 1; };
  for (const { pos, idx } of parts) for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const lo = Math.min(pos[a + 1], pos[b + 1], pos[c + 1]), hi = Math.max(pos[a + 1], pos[b + 1], pos[c + 1]);
    if (hi < 0.012 || lo > 1.6) continue;
    const len = Math.max(Math.hypot(pos[a] - pos[b], pos[a + 2] - pos[b + 2]), Math.hypot(pos[a] - pos[c], pos[a + 2] - pos[c + 2]), Math.hypot(pos[c] - pos[b], pos[c + 2] - pos[b + 2]));
    const n = Math.min(40, Math.ceil(len / (cell * 0.7)));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = n ? i / n : 0, v = n ? j / n : 0, w = 1 - u - v, y = pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v;
      if (y > 0.012 && y < 1.6) mark(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v);
    }
  }
  return (x, z, r = 0) => {
    for (let j = Math.floor((z - r + hd) / cell); j <= Math.floor((z + r + hd) / cell); j++) for (let i = Math.floor((x - r + hw) / cell); i <= Math.floor((x + r + hw) / cell); i++) if (i < 0 || j < 0 || i >= W || j >= H || G[j * W + i]) return true;
    return false;
  };
}

const toWorld = (it, x, z) => { const c = Math.cos(it.ry), s = Math.sin(it.ry); return [it.x + (x * c + z * s) * it.s, it.z + (-x * s + z * c) * it.s]; };

// lib: name -> { box: {min, max}, faces }. hits(name) -> probe for that model. density 0..1.5.
// Returns { props: [{k,x,y,z,ry,s,v}], decals: [{c,x,y,z,w,h,ry,a,wall?}], shades: [{x,y,z,w,d,ry,a}] }.
export function plan(L, lib, { density = 1, hits = () => null, busy = null } = {}) {
  const out = { props: [], decals: [], shades: [] };
  const kind = kindOf(L); if (!kind || density <= 0) return out;
  const S = KINDS[kind], r = rng(hashStr('dress' + L.id + (L.course?.id || ''))), K = L.course;
  const marks = Object.values(L.marks);
  const nearMark = (x, z, d) => marks.some(m => Math.hypot(m.x - x, m.z - z) < d);
  const N = n => Math.round(n * density);
  const prop = (k, x, y, z, s = 1, ry = r() * 6.283) => out.props.push({ k, x, y, z, ry, s, v: r() });
  const flat = (c, x, z, w, h = w, a = 1, ry = r() * 6.283) => out.decals.push({ c, x, y: 0, z, w, h, ry, a });
  const taken = [];
  const free = (x, z, d) => !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < d + t[2]);

  // marks on upright faces of one placed model
  const walls = (it, md, n, inside) => {
    if (!S.wall.length || !md.faces?.length) return;
    const probe = hits(it.m); if (!probe) return;
    const F = md.faces.filter(f => f.w > 1.6 && f.h > 1.4 && f.y - f.h / 2 < 3);
    if (!F.length) return;
    for (let i = 0, got = 0; i < n * 10 && got < n; i++) {
      const f = r.pick(F), c = r.pick(S.wall), tall = c === D.drip || c === D.rust;
      const w = Math.min(f.w * 0.6, r.range(1, 2.2) * (inside ? 0.65 : 1.3)), h = Math.min(f.h * 0.8, tall ? w * 1.6 : w);
      const along = r.range(-1, 1) * (f.w - w) / 2, tx = -f.nz, tz = f.nx;
      const base = Math.max(f.y - f.h / 2, 0), top = Math.min(f.y + f.h / 2, inside ? 4 : 7);
      if (top - base < h) continue;
      const y = c === D.moss || c === D.damp ? base + h / 2 : tall ? top - h / 2 - r() * 0.5 * (top - base - h) : r.range(base + h / 2, Math.min(top - h / 2, base + h / 2 + 2.5));
      const lean = (f.lean || 0) * (y - f.y), x = f.x + tx * along - f.nx * lean, z = f.z + tz * along - f.nz * lean;
      if (inside && (f.nx * -x + f.nz * -z) <= 0) continue;
      if (!inside && (f.nx * x + f.nz * z) < 0) continue;
      // only on clear, unbroken wall
      let ok = true;
      for (const [u, v] of [[0, 0], [-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
        const l2 = (f.lean || 0) * v * h, px = x + tx * u * w - f.nx * l2, py = y + v * h, pz = z + tz * u * w - f.nz * l2;
        if (probe(px + f.nx * 0.6, py, pz + f.nz * 0.6, px + f.nx * 0.015, py, pz + f.nz * 0.015) || !probe(px + f.nx * 0.1, py, pz + f.nz * 0.1, px - f.nx * 0.25, py, pz - f.nz * 0.25)) { ok = false; break; }
      }
      if (!ok) continue;
      const [wx, wz] = toWorld(it, x + f.nx * 0.02, z + f.nz * 0.02), wy = it.y + y * it.s;
      if (out.decals.some(d => d.wall && Math.hypot(d.x - wx, d.y - wy, d.z - wz) < (d.w + w) * 0.5)) continue;
      out.decals.push({ c, x: wx, y: wy, z: wz, w: w * it.s, h: h * it.s, ry: it.ry + Math.atan2(f.nx, f.nz), a: c === D.sigil || c === D.tally ? 0.7 : r.range(0.6, 1), wall: true, lean: f.lean || 0 });
      got++;
    }
  };

  if (L.indoor) {
    const [hw, hd] = L.room.room, it = L.items[0], md = lib[it.m], area = hw * hd * 4;
    const open = (x, z, d) => !(busy && busy(x, z, d));
    // things set down along the walls
    for (let i = 0, got = 0, n = S.tall.length ? Math.max(1, N(Math.min(S.n, area / 8))) : 0; i < n * 40 && got < n; i++) {
      const side = r.int(0, 3), t = r.range(-0.95, 0.95), off = r.range(0.4, 0.55);
      let x = side < 2 ? (side ? 1 : -1) * (hw - off) : t * hw, z = side < 2 ? t * hd : (side === 2 ? 1 : -1) * (hd - off);
      // or tucked beside furniture
      if (i % 2 && L.solids.length) { const s = r.pick(L.solids), e = r() < 0.5 ? -1 : 1; if (r() < 0.5) { x = s.x + e * (s.hw + 0.45); z = s.z + r.range(-1, 1) * s.hd; } else { x = s.x + r.range(-1, 1) * s.hw; z = s.z + e * (s.hd + 0.45); } }
      if (Math.abs(x) < hw * 0.45 && Math.abs(z) < hd * 0.6) continue;
      if (!open(x, z, 0.26) || nearMark(x, z, 1.0) || !free(x, z, 0.6) || Math.hypot(x - L.cx, z - L.cz) < 2) continue;
      const k = r.pick(S.tall); prop(k, x, 0, z, r.range(0.8, 1.1)); taken.push([x, z, 0.3]); got++;
      out.shades.push({ x, y: 0, z, w: 0.9, d: 0.9, ry: 0, a: 0.5 });
      if (r() < 0.5) { const x2 = side < 2 ? x : x + 0.55, z2 = side < 2 ? z + 0.55 : z; if (open(x2, z2, 0.25) && !nearMark(x2, z2, 1.2) && free(x2, z2, 0.15)) { prop(r.pick(S.tall), x2, 0, z2, r.range(0.6, 0.85)); taken.push([x2, z2, 0.25]); } }
    }
    for (let i = 0, n = S.low.length ? N(clamp(area / 8, 3, 14)) : 0; i < n; i++) {
      const e = r() < 0.7, x = (e ? Math.sign(r() - 0.5) * r.range(0.7, 0.95) : r.range(-0.9, 0.9)) * hw, z = r.range(-0.9, 0.9) * hd;
      if (open(x, z, 0.1) && !nearMark(x, z, 0.6)) prop(r.pick(S.low), x, 0, z, r.range(0.6, 1));
    }
    for (let i = 0, got = 0, n = N(clamp(area / 12, 3, 14)); i < n * 8 && got < n; i++) {
      const x = r.range(-0.85, 0.85) * hw, z = r.range(-0.85, 0.85) * hd, s = r.range(1, 2.2);
      if (!open(x, z, s * 0.2)) continue;
      flat(r.pick(S.ground), x, z, s, s, kind === 'clean' || kind === 'hall' ? 0.5 : 0.8); got++;
    }
    for (const e of L.fx) if (e.kind === 'hearth' && e.y < 1) {
      // ash trodden out in front of the fire
      const l = Math.hypot(e.x, e.z) || 1; flat(D.soot, e.x - e.x / l * 1.9, e.z - e.z / l * 1.9, 2.4 * Math.min(1.4, e.s), 2.4 * Math.min(1.4, e.s), 0.45);
    }
    if (md) walls(it, md, N(clamp((hw + hd) / 2.5, 2, 10)), true);
    return out;
  }

  const H = L.surface || L.height, b = L.bounds;
  const dry = (x, z) => { const y = H(x, z); return (!L.water || y > (L.water.y ?? 0) + 0.3) && Math.abs(H(x + 0.7, z) - y) < 0.35 && Math.abs(H(x, z + 0.7) - y) < 0.35; };
  const inSolid = (x, z, pad) => L.solids.some(s => { const dx = x - s.x, dz = z - s.z; return s.r !== undefined ? Math.hypot(dx, dz) < s.r + pad : Math.abs(dx * s.c - dz * s.s) < s.hw + pad && Math.abs(dx * s.s + dz * s.c) < s.hd + pad; });
  const inside = (x, z, m = 0) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
  const crev = (x, z) => K?.crev.length && K.crev.some(c => Math.abs(-z - (c.d + (x - K.cx(c.d)) * c.tilt)) < c.half * 1.6 + 3);
  const icy = (x, z) => L.ground?.b === 'ice' && L.ground.mask && L.ground.mask(x, z) > 0.5;

  // a point somewhere people look
  const spot = (spread = 1) => {
    if (K) { const d = r.range(-15, K.len + 20); return [K.cx(clamp(d, 0, K.len)) + r.range(-1, 1) * (K.w + 6) * spread, -d]; }
    if (r() < 0.55) { const a = r() * 6.283, d = 3 + r() ** 0.8 * 22 * spread; return [L.cx + Math.cos(a) * d, L.cz + Math.sin(a) * d]; }
    return [r.range(b.x0 - 6, b.x1 + 6), r.range(b.z0 - 6, b.z1 + 6)];
  };
  const scale = K ? clamp(K.len / 150, 1, 3) : 1;

  // footprints of what stands here
  const near = L.items.filter(it => !it.prim && !it.tag && lib[it.m] && (K ? Math.abs(it.x - K.cx(clamp(-it.z, 0, K.len))) < K.w + 25 : inside(it.x, it.z, 25)));
  for (const it of near) {
    const md = lib[it.m], bx = md.box, w = (bx.max.x - bx.min.x) * it.s, d = (bx.max.z - bx.min.z) * it.s, h = bx.max.y * it.s;
    if (h < 0.4 || w > 60 || d > 60 || /drift|sastruga|fern|tuft|grass|scrub|grain|bunting|pier|quay|launch|rowboat|wire|fence|tunnel|greatArch|bridge|dais|pool/.test(it.m)) continue;
    if (Math.abs(it.y - H(it.x, it.z)) > 1.5) continue;
    const tree = /hemmen|thore|vate|serem|bare|Tree|Pine/.test(it.m), [cx, cz] = toWorld(it, (bx.min.x + bx.max.x) / 2, (bx.min.z + bx.max.z) / 2);
    if (tree) out.shades.push({ x: it.x, y: it.y, z: it.z, w: Math.min(w, 6) * 0.8, d: Math.min(w, 6) * 0.8, ry: 0, a: 0.35 });
    else out.shades.push({ x: cx, y: it.y, z: cz, w: w * 1.25 + 0.5, d: d * 1.25 + 0.5, ry: it.ry, a: 0.5, box: !/rock|basalt|serac|ice|well|tower|haystack|cairn|vat|tent/.test(it.m) });
  }

  // clutter gathered against buildings
  const houses = near.filter(it => BUILDING.test(it.m) && (!K || Math.abs(-it.z) < K.len + 40));
  let budget = N(K ? 40 : 46), marksLeft = N(K ? 24 : 30);
  houses.sort((p, q) => Math.hypot(p.x - L.cx, p.z - L.cz) - Math.hypot(q.x - L.cx, q.z - L.cz));
  for (const it of houses) {
    const md = lib[it.m];
    if (marksLeft > 0) { const n0 = out.decals.length; walls(it, md, Math.min(marksLeft, K ? 1 : 3), false); marksLeft -= out.decals.length - n0; }
    if (budget <= 0 || !S.tall.length) continue;
    // the foot of the walls, from the broad faces that reach the ground
    const feet = (md.faces || []).filter(f => f.y - f.h / 2 < 1.3 && f.w > 2.5 && f.nx * f.x + f.nz * f.z > 0);
    if (!feet.length) continue;
    const probe = hits(it.m);
    for (let g = 0; g < 2 && budget > 0; g++) {
      const f = r.pick(feet), tx = -f.nz, tz = f.nx, at = r.range(-0.42, 0.42) * f.w;
      for (let i = 0, n = r.int(2, 4); i < n; i++) {
        const al = clamp(at + (i - n / 2) * 0.75 + r.range(-0.1, 0.1), -f.w / 2 + 0.4, f.w / 2 - 0.4), off = r.range(0.55, 0.85);
        const o2 = off + (f.lean || 0) * f.y, lx = f.x + tx * al + f.nx * o2, lz = f.z + tz * al + f.nz * o2;
        if (probe && (probe(lx, 1.6, lz, lx, 0.08, lz) || probe(lx, 0.4, lz, lx - f.nx * 0.3, 0.4, lz - f.nz * 0.3) || probe(lx + tx * 0.3, 0.3, lz + tz * 0.3, lx - tx * 0.3, 0.3, lz - tz * 0.3))) continue;
        const [x, z] = toWorld(it, lx, lz);
        if (nearMark(x, z, 2.5) || !dry(x, z) || !free(x, z, 0.3) || Math.hypot(x - L.cx, z - L.cz) < 5) continue;
        if (K && Math.abs(x - K.cx(clamp(-z, 0, K.len))) < K.w + 1.5) continue;
        if (L.cover?.some(c => Math.hypot(c[0] - x, c[1] - z) < 3)) continue;
        prop(r.pick(S.tall), x, H(x, z) - 0.02, z, r.range(0.85, 1.25)); taken.push([x, z, 0.3]); budget--;
        out.shades.push({ x, y: H(x, z), z, w: 1.1, d: 1.1, ry: 0, a: 0.45 });
      }
      const o3 = 1.2 + (f.lean || 0) * f.y, [x, z] = toWorld(it, f.x + tx * at + f.nx * o3, f.z + tz * at + f.nz * o3);
      if (g === 0 && dry(x, z)) flat(r.pick(S.ground), x, z, r.range(2, 3.5), undefined, 0.8);
    }
  }

  // in open country, larger pieces keep outside the way or beside rocks and trees
  if (!houses.length || kind === 'wood' || kind === 'field' || kind === 'snowwood') {
    for (let i = 0, got = 0, n = S.tall.length ? N(16 * scale) : 0; i < n * 6 && got < n; i++) {
      let x, z;
      if (K) { const d = r.range(0, K.len + 20); x = K.cx(clamp(d, 0, K.len)) + (r() < 0.5 ? -1 : 1) * (K.w + r.range(2.5, 14)); z = -d; }
      else {
        const host = near.length && r() < 0.6 ? r.pick(near) : null;
        if (host) { const bx = lib[host.m].box, a = r() * 6.283, d = Math.min(4, (bx.max.x - bx.min.x) * host.s * (/hemmen|thore|vate|serem/.test(host.m) ? 0.15 : 0.5)) + 0.6; x = host.x + Math.cos(a) * d; z = host.z + Math.sin(a) * d; }
        else { [x, z] = spot(1.6); if (inside(x, z, 1)) continue; }
      }
      if (nearMark(x, z, 4) || Math.hypot(x - L.cx, z - L.cz) < 7 || !dry(x, z) || !free(x, z, 1) || crev(x, z) || inSolid(x, z, 0.2)) continue;
      const k = r.pick(S.tall); if (/pot|bucket|box|sack|basket|logs|bin|drum|pipe/.test(k)) break;
      prop(k, x, H(x, z) - 0.04, z, r.range(0.8, 1.4)); taken.push([x, z, 0.6]); got++;
    }
  }

  // small debris in drifts and clusters
  const wild = kind === 'ice' ? 0.5 : 1;
  for (let i = 0, n = N(40 * scale * wild); i < n; i++) {
    const [x0, z0] = spot(), k = r.pick(S.low);
    for (let j = 0, m = r.int(1, 4); j < m; j++) {
      const x = x0 + r.range(-1.2, 1.2), z = z0 + r.range(-1.2, 1.2);
      if (nearMark(x, z, 1.2) || !dry(x, z) || crev(x, z) || (!K && inSolid(x, z, 0))) continue;
      prop(icy(x, z) ? 'shard' : r() < 0.75 ? k : r.pick(S.low), x, H(x, z) - 0.01, z, r.range(0.6, 1.5));
    }
  }

  // wear on the ground
  for (let i = 0, got = 0, n = N(18 * scale * wild); i < n * 4 && got < n; i++) {
    const [x, z] = spot(); if (!dry(x, z) || crev(x, z)) continue;
    let c = r.pick(S.ground); if (icy(x, z)) c = r() < 0.6 ? D.crack : D.frost; else if (kind === 'ice' && c === D.crack2) c = D.steps;
    const long = c === D.steps || c === D.ruts, s = r.range(1.8, 4);
    const ry = long ? (K ? Math.atan2(K.cx(-z + 5) - K.cx(-z), -5) + r.range(-0.2, 0.2) : (b.z1 - b.z0) > (b.x1 - b.x0) * 2 ? r.range(-0.25, 0.25) : r() * 6.283) : r() * 6.283;
    if (long) flat(c, x, z, c === D.ruts ? 3.2 : 2.6, c === D.ruts ? 7 : 3.4, 0.8, ry); else flat(c, x, z, s, s, r.range(0.5, 0.9), ry);
    got++;
  }
  // trodden ways between the places people stand
  if (S.ground.includes(D.steps) && !K) {
    const from = L.marks.start || { x: L.cx, z: L.cz };
    for (const m of [L.marks.a, L.marks.end, L.marks.s1].filter(Boolean)) {
      const dx = m.x - from.x, dz = m.z - from.z, l = Math.min(30, Math.hypot(dx, dz)), full = Math.hypot(dx, dz); if (l < 5) continue;
      for (let t = 2; t < l - 1; t += 3.2) { const x = from.x + dx * t / full, z = from.z + dz * t / full; if (dry(x, z)) flat(D.steps, x, z, 2.6, 3.6, 0.6, Math.atan2(dx, dz)); }
    }
  }
  for (const e of L.fx) if (e.kind === 'fire' && e.s < 4 && e.y - H(e.x, e.z) < 2.5) flat(D.soot, e.x, e.z, 2.5 + e.s * 2, 2.5 + e.s * 2, 0.7);
  return out;
}
