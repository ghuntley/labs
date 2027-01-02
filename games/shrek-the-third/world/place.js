// Chooses where clutter and decals go. Pure logic over a small description of the ground.
import { clamp } from '../core/math.js';
import { CLUTTER as T, DRESS as D } from './tuning.js';
import { THEMES, themeOf, parseList, parseDecals, pickWeighted, LEANING, FACING, RARE } from './themes.js';
import { rand, n01, seedOf } from './layout.js';

// E: { b, ground(x, z) -> y|null, free(x, z, r) -> bool, wall(x, z, max) -> { d, nx, nz, x, z }|null, out(x, z, pad) -> bool,
//      size(kind, variant) -> { w, h, d, cx, cz, back, tris, vi } | null, area }
export function lists(o) {
  const th = THEMES[themeOf(o.theme)];
  const L = { th, wall: parseList(th.wall), edge: parseList(th.edge), floor: parseList(th.floor), decals: parseDecals(th.decals), wallDecals: parseDecals(th.wallDecals) };
  if (o.items || o.kinds) { const all = parseList(o.items || o.kinds); L.custom = all; L.wall = []; L.edge = all; L.floor = all; }
  if (o.add) L.edge = L.edge.concat(parseList(o.add));
  if (o.skip) { const s = new Set([].concat(o.skip)); for (const k of ['wall', 'edge', 'floor']) L[k] = L[k].filter(e => !s.has(e.kind) && !s.has(e.kind.replace(/^c_/, ''))); }
  if (o.autumn) { L.floor = L.floor.map(e => (e.kind === 'c_leafpile' ? { ...e, variant: 'autumn', w: e.w * 2 } : e)); L.decals = L.decals.map(e => (e.kind === 'leaves' ? { ...e, kind: 'autumn', w: e.w * 2 } : e)); }
  return L;
}

export function planClutter(o, E) {
  const L = lists(o), th = L.th, r = rand(o.seed, 11), lvl = o.level ?? 3, [x0, z0, x1, z1] = E.b;
  const area = E.area ?? (x1 - x0) * (z1 - z0), dens = o.density ?? 1;
  const want = Math.min(o.max ?? T.maxGroups[lvl], Math.round(o.count ?? Math.max(o.min || 0, area * T.perM2 * dens * (L.custom ? 1 : th.k))));
  const budget = o.maxTris ?? T.maxTris[lvl] * (o.trisK || 1);
  const items = [], taken = []; let tris = 0, groups = 0;
  const wild = !!th.wild && !L.custom, seed = seedOf(o.seed, 11);
  const maxH = o.maxHeight ?? 99;
  const clear = (x, z, rad) => { for (const t of taken) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + rad) ** 2) return false; return true; };
  const used = {}, heads = [], gap = o.spacing ?? (th.neat ? T.neatGapM : 0);
  const limit = e => (L.custom || wild ? Infinity : RARE.has(e.kind) ? Math.max(1, Math.round(want / 12)) : Math.max(3, Math.ceil(want * 0.3)));

  const choose = (list, x, z) => {
    for (let i = 0; i < 5 && list.length; i++) {
      const e = pickWeighted(list, r);
      if ((used[e.kind] || 0) >= limit(e)) continue;
      if (E.suits && !L.custom && !E.suits(e.kind, x, z)) continue;
      const S = E.size(e.kind, e.variant ?? Math.floor(r() * 997));
      if (S && S.h <= maxH && tris + S.tris <= budget) return { e, S };
    }
    return null;
  };
  const put = (c, x, z, yaw, s, mode) => {
    const { e, S } = c, rad = Math.max(S.w, S.d) * 0.5 * s, flat = S.h * s < T.flatM;
    const y = E.ground(x, z); if (y == null) return false;
    if (E.suits && !L.custom && !E.suits(e.kind, x, z)) return false;
    if (flat ? E.out(x, z, 0, true) : E.out(x, z, rad * 0.8)) return false;
    if (!clear(x, z, flat ? rad * 0.4 : rad * 0.85)) return false;
    if (E.free && !E.free(x, z, flat ? rad * 0.3 : Math.min(rad, Math.min(S.w, S.d) * 0.5 * s + 0.1) * 0.9, y, flat)) return false;
    // sit on the lowest corner so nothing floats on slopes
    let lo = y, hi = y; const q = rad * 0.6;
    for (const [a, b] of [[q, 0], [-q, 0], [0, q], [0, -q]]) { const g = E.ground(x + a, z + b); if (g == null) return false; if (g < lo) lo = g; if (g > hi) hi = g; }
    if (hi - lo > Math.max(T.maxStepM, rad * 0.8)) return false;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    // centre the footprint on the chosen spot
    const ox = (S.cx * cs + S.cz * sn) * s, oz = (-S.cx * sn + S.cz * cs) * s;
    items.push({ kind: e.kind, variant: S.vi, x: x - ox, y: (flat ? (lo + y) / 2 : lo + (y - lo) * 0.3) - (wild ? 0.02 : 0), z: z - oz, yaw, s, shadow: !flat && S.h > 0.3, lod: e.kind.startsWith('c_') ? 0 : 1, mode });
    taken.push([x, z, flat ? rad * 0.5 : rad * 0.85]); tris += S.tris; used[e.kind] = (used[e.kind] || 0) + 1;
    return true;
  };
  const scale = e => e.s ?? (wild || L.custom ? r.range(0.8, 1.25) : r.range(0.92, 1.08));

  for (let tries = 0; tries < want * (E.nearWall ? 30 : 12) && groups < want && tris < budget; tries++) {
    let x = r.range(x0, x1), z = r.range(z0, z1);
    if (!wild && E.nearWall && r() < 0.8) { const p = E.nearWall(r); if (p) [x, z] = p; }
    if (E.ground(x, z) == null) continue;
    if (o.mask && r() > (+o.mask(x, z) || 0)) continue;
    if (gap && heads.some(h => (h[0] - x) ** 2 + (h[1] - z) ** 2 < gap * gap)) continue;
    const W = E.wall ? E.wall(x, z, 4) : null;
    let mode;
    if (wild) { if (r() > 0.35 + n01(x * 0.15, z * 0.15, seed, 2)) continue; mode = r() < 0.5 ? 'edge' : 'floor'; }
    else if (W && W.d < 2.5) mode = L.wall.length && r() < (th.neat ? 0.7 : 0.4) ? 'wall' : r() < 0.75 ? 'edge' : 'floor';
    else if (L.custom || o.anywhere) mode = 'edge';
    else { if (!L.floor.length || r() > (th.neat ? 0.1 : th.lawn ? 0.8 : E.nearWall ? 0.6 : 0.3) * (o.openK ?? 1)) continue; mode = 'floor'; }
    const c = choose(L[mode].length ? L[mode] : L.edge, x, z); if (!c) continue;
    const s = scale(c.e), { S } = c, k = c.e.kind;
    let px = x, pz = z, yaw = r() * 6.283;
    if (!wild && W && mode !== 'floor') {
      const face = Math.atan2(W.nx, W.nz), aligned = FACING.has(k) || mode === 'wall' || th.neat;
      yaw = aligned ? face + (th.neat || LEANING.has(k) ? 0 : r.range(-0.12, 0.12)) : r() * 6.283;
      if (k === 'c_handcart') yaw = face + Math.PI / 2;
      const depth = (aligned ? S.d : Math.max(S.w, S.d)) * 0.5 * s + T.wallGapM + (mode === 'edge' && !aligned ? r() * 0.5 : 0);
      px = W.x + W.nx * depth; pz = W.z + W.nz * depth;
      if (W.ok === false) continue;
    } else if (LEANING.has(k)) continue;
    else if (!wild && !L.custom && !o.anywhere && S.h * s > (th.lawn ? 0.8 : T.flatM + 0.15)) continue;
    if (!put(c, px, pz, yaw, s, mode)) continue;
    groups++; heads.push([px, pz]);
    // companions
    const n = th.neat ? 0 : r.int(0, wild ? 3 : mode === 'floor' && o.openK ? 1 : 2), rad = Math.max(S.w, S.d) * 0.5 * s;
    for (let i = 0; i < n; i++) {
      const c2 = choose(mode === 'floor' ? L.floor : r() < 0.7 ? L.edge : L.floor.length ? L.floor : L.edge, px, pz); if (!c2 || LEANING.has(c2.e.kind) || (!wild && !L.custom && RARE.has(c2.e.kind))) continue;
      const s2 = scale(c2.e), r2 = Math.max(c2.S.w, c2.S.d) * 0.5 * s2, gap = rad + r2 + r.range(0, 0.25);
      let qx, qz, qy = r() * 6.283;
      if (!wild && W && mode !== 'floor') {
        const side = r() < 0.5 ? -1 : 1, al = FACING.has(c2.e.kind), dep = (al ? c2.S.d : Math.max(c2.S.w, c2.S.d)) * 0.5 * s2 + T.wallGapM + r() * 0.3;
        qx = W.x + W.nz * gap * side + W.nx * dep; qz = W.z - W.nx * gap * side + W.nz * dep; if (al) qy = Math.atan2(W.nx, W.nz) + r.range(-0.2, 0.2);
      } else { const a = r() * 6.283; qx = px + Math.cos(a) * gap; qz = pz + Math.sin(a) * gap; if (!wild && !L.custom && !o.anywhere && c2.S.h * s2 > (th.lawn ? 0.8 : T.flatM + 0.15)) continue; }
      put(c2, qx, qz, qy, s2, mode);
    }
  }
  items.tris = tris;
  return items;
}

export function planDecals(o, E) {
  const L = lists(o), r = rand(seedOf(o.seed, 11) + 101), [x0, z0, x1, z1] = E.b, out = [];
  const area = E.area ?? (x1 - x0) * (z1 - z0), dens = o.density ?? 1;
  const floor = o.decalKinds ? parseDecals(o.decalKinds) : L.decals, walls = o.wallDecalKinds ? parseDecals(o.wallDecalKinds) : L.wallDecals;
  const n = Math.min(o.maxDecals ?? D.maxDecals, Math.round(area * D.decalsPerM2 * dens * 1.5 * (L.th.k || 1)));
  const far = (x, z, d) => out.every(q => Math.hypot(q.pos[0] - x, q.pos[2] - z) > d);
  if (floor.length) for (let i = 0; i < n * 8 && out.length < n; i++) {
    const x = r.range(x0, x1), z = r.range(z0, z1), y = E.ground(x, z); if (y == null || !far(x, z, 2.5)) continue;
    const kind = pickWeighted(floor, r).kind, k = r.range(0.7, 1.3);
    if (E.flat && !E.flat(x, z, 1.2 * k, y, kind)) continue;
    out.push({ kind, pos: [x, y, z], normal: [0, 1, 0], scale: k, opacity: 0.85 });
  }
  if (walls.length && E.wallAt) {
    const m = Math.min(o.maxDecals ? 8 : 14, Math.ceil(n * 0.6)); let made = 0;
    for (let i = 0; i < m * 10 && made < m; i++) {
      const [x, z] = (E.nearWall && E.nearWall(r)) || [r.range(x0, x1), r.range(z0, z1)], y = E.ground(x, z); if (y == null) continue;
      const W = E.wall(x, z, 3); if (!W) continue;
      const kind = pickWeighted(walls, r).kind, low = kind === 'grime' || kind === 'moss';
      const h = low ? 1.1 : kind === 'drip' ? 2.0 : kind === 'ivy' ? 1.5 : D.wallDecalY + r.range(-0.15, 0.25);
      const hit = E.wallAt(x, y + h, z, -W.nx, -W.nz, 3.5, kind === 'ivy' || kind === 'grime' ? 1.2 : 0.6); if (!hit) continue;
      if (!far(hit.pos[0], hit.pos[2], 3)) continue;
      out.push({ kind, pos: hit.pos, normal: hit.normal, scale: low || kind === 'ivy' ? 0.8 : r.range(0.85, 1.15), opacity: 0.95 }); made++;
    }
  }
  return out;
}

// Corridors joining the marks: a minimum spanning tree plus each mark's nearest neighbours.
export function corridors(pts, extra = 1) {
  const n = pts.length, segs = [], seen = new Set(); if (n < 2) return segs;
  const d = (i, j) => Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
  const add = (i, j) => { const k = i < j ? i * 9999 + j : j * 9999 + i; if (i !== j && !seen.has(k)) { seen.add(k); segs.push([pts[i], pts[j]]); } };
  const inT = new Uint8Array(n), best = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1); best[0] = 0;
  for (let s = 0; s < n; s++) {
    let u = -1; for (let i = 0; i < n; i++) if (!inT[i] && (u < 0 || best[i] < best[u])) u = i;
    inT[u] = 1; if (from[u] >= 0) add(from[u], u);
    for (let v = 0; v < n; v++) if (!inT[v]) { const w = d(u, v); if (w < best[v]) { best[v] = w; from[v] = u; } }
  }
  for (let i = 0; i < n; i++) { const o = [...Array(n).keys()].filter(j => j !== i).sort((a, b) => d(i, a) - d(i, b)); for (let k = 0; k < Math.min(extra + 1, o.length); k++) add(i, o[k]); }
  return segs;
}
export function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
