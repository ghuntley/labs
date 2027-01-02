// Finds where the streets run. Pure geometry.
// Returns { bounds:[x0,z0,x1,z1], blocks:[[x0,z0,x1,z1]] raised pavements,
//           roads:[{ axis:'x'|'z', at, from, to, width, cross:[...] }], kerb }.
// A road with axis 'x' runs along x at z = at.
import { TUNE } from './tuning.js';

export function footprint(b) {
  const h = b.home || b, c = Math.abs(Math.cos(h.yaw || 0)), s = Math.abs(Math.sin(h.yaw || 0));
  const ex = (h.w * c + h.d * s) / 2, ez = (h.w * s + h.d * c) / 2;
  return [h.x - ex, h.z - ez, h.x + ex, h.z + ez];
}
const overlap = (a, b, pad = 0) => a[0] < b[2] + pad && a[2] > b[0] - pad && a[1] < b[3] + pad && a[3] > b[1] - pad;
const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

export function boundsOf(list) {
  let r = null; for (const b of list) { const f = footprint(b); r = r ? union(r, f) : f; }
  return r || [-50, -50, 50, 50];
}

function crossings(roads) {
  for (const a of roads) a.cross = roads.filter(b => b.axis !== a.axis && b.at > a.from - 1 && b.at < a.to + 1 && a.at > b.from - 1 && a.at < b.to + 1).map(b => ({ at: b.at, half: b.width / 2, road: b })).sort((p, q) => p.at - q.at);
  return roads;
}

export function planStreets(city, o = {}) {
  const opt = typeof o === 'object' && o ? o : {};
  const def = city.def || {}, list = (city.list || []).filter(b => b.solid !== false || def.grid);
  const kerb = opt.kerb ?? TUNE.kerbM;
  let bounds = boundsOf(city.list || []);
  const out = { bounds, blocks: [], roads: [], kerb, walk: opt.walk ?? TUNE.walkM };

  if (opt.roads || opt.blocks) {
    out.blocks = (opt.blocks || []).map(b => b.slice(0, 4));
    if (opt.plazas) out.plazas = opt.plazas.map(b => b.slice(0, 4));
    out.roads = (opt.roads || []).map(r => {
      if (r.axis) return { width: 10, ...r };
      const [ax, az] = r.from.length === 3 ? [r.from[0], r.from[2]] : r.from, [bx, bz] = r.to.length === 3 ? [r.to[0], r.to[2]] : r.to;
      return Math.abs(bx - ax) > Math.abs(bz - az) ? { ...r, axis: 'x', at: (az + bz) / 2, from: Math.min(ax, bx), to: Math.max(ax, bx), width: r.width || 10 }
        : { ...r, axis: 'z', at: (ax + bx) / 2, from: Math.min(az, bz), to: Math.max(az, bz), width: r.width || 10 };
    });
    for (const b of out.blocks) bounds = union(bounds, b);
    for (const r of out.roads) bounds = union(bounds, r.axis === 'x' ? [r.from, r.at - r.width, r.to, r.at + r.width] : [r.at - r.width, r.from, r.at + r.width, r.to]);
    out.bounds = bounds; crossings(out.roads); return out;
  }

  const g = def.grid;
  if (g) {
    const { cols = 5, rows = 5, block = 44, street = 14, cx = 0, cz = 0, clear = [] } = g, pitch = block + street;
    const walk = Math.min(out.walk, street * 0.24); out.walk = walk;
    const X = i => cx + (i - (cols - 1) / 2) * pitch, Z = j => cz + (j - (rows - 1) / 2) * pitch, hb = block / 2 + walk, rw = street - 2 * walk;
    const extra = (city.list || []).filter(b => !/^g\d+_\d+_/.test(String(b.id)));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const r = [X(i) - hb, Z(j) - hb, X(i) + hb, Z(j) + hb];
      // a block cleared for a set keeps its pavement only if something stands on it or the caller asks
      const cleared = clear.some(c => overlap(c, [X(i) - block / 4, Z(j) - block / 4, X(i) + block / 4, Z(j) + block / 4]));
      if (cleared && !opt.keepClear && !extra.some(b => overlap(footprint(b), r))) { (out.plazas ||= []).push(r); continue; }
      out.blocks.push(r);
    }
    const ext = opt.extend ?? 60;
    const x0 = X(0) - pitch / 2, x1 = X(cols - 1) + pitch / 2, z0 = Z(0) - pitch / 2, z1 = Z(rows - 1) + pitch / 2;
    for (let i = 0; i <= cols; i++) out.roads.push({ axis: 'z', at: x0 + i * pitch, from: z0 - ext, to: z1 + ext, width: rw, i });
    for (let j = 0; j <= rows; j++) out.roads.push({ axis: 'x', at: z0 + j * pitch, from: x0 - ext, to: x1 + ext, width: rw, i: j });
    // buildings standing in a road cut it short
    if (extra.length) out.roads = out.roads.flatMap(r => cutRoad(r, extra.map(footprint)));
    out.bounds = [x0 - rw, z0 - rw, x1 + rw, z1 + rw]; out.grid = { pitch, x0, z0, cols, rows, width: rw };
    crossings(out.roads); return out;
  }

  // Hand-placed buildings: gather neighbours into blocks and look for clear corridors between them.
  const fps = list.filter(b => (b.home?.h ?? b.h) > 1 || b.max > 1).filter(b => Math.abs((b.home?.y ?? b.y ?? 0) - (city.ground ?? 0)) < 1.5).map(footprint);
  if (!fps.length) return out;
  let groups = fps.map(f => f.slice());
  for (let again = true; again;) {
    again = false;
    outer: for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) if (overlap(groups[i], groups[j], 5)) { groups[i] = union(groups[i], groups[j]); groups.splice(j, 1); again = true; break outer; }
  }
  const walk = out.walk;
  out.blocks = groups.map((a, i) => {
    const e = [walk, walk, walk, walk];
    groups.forEach((b, j) => {
      if (i === j) return;
      const zo = a[1] < b[3] + walk && a[3] > b[1] - walk, xo = a[0] < b[2] + walk && a[2] > b[0] - walk;
      const lim = gap => Math.max(0.3, Math.min(walk, gap < 9 ? gap * 0.2 : (gap - 6) / 2));
      if (zo && b[2] <= a[0]) e[0] = Math.min(e[0], lim(a[0] - b[2])); if (zo && b[0] >= a[2]) e[2] = Math.min(e[2], lim(b[0] - a[2]));
      if (xo && b[3] <= a[1]) e[1] = Math.min(e[1], lim(a[1] - b[3])); if (xo && b[1] >= a[3]) e[3] = Math.min(e[3], lim(b[1] - a[3]));
    });
    return [a[0] - e[0], a[1] - e[1], a[2] + e[2], a[3] + e[3]];
  });
  const B = out.blocks.reduce(union);
  for (const ax of [0, 1]) {
    // corridors: gaps in the projection of all blocks on one axis
    const iv = out.blocks.map(b => [b[ax], b[ax + 2]]).sort((p, q) => p[0] - q[0]);
    let end = iv[0][1];
    for (const [s, e] of iv.slice(1)) {
      const gap = s - end;
      if (gap >= 5.5) { const width = Math.min(gap, 16); out.roads.push({ axis: ax === 0 ? 'z' : 'x', at: (s + end) / 2, from: B[1 - ax] - 40, to: B[3 - ax] + 40, width }); }
      end = Math.max(end, e);
    }
  }
  out.bounds = union(bounds, B);
  crossings(out.roads);
  return out;
}

function cutRoad(r, fps) {
  const ax = r.axis === 'x' ? 0 : 1, cuts = fps.filter(f => f[1 - ax] < r.at + r.width / 2 - 0.5 && f[3 - ax] > r.at - r.width / 2 + 0.5).map(f => [f[ax] - 2, f[ax + 2]]).sort((a, b) => a[0] - b[0]);
  if (!cuts.length) return [r];
  const res = []; let s = r.from;
  for (const [a, b] of cuts) { if (a - s > 20) res.push({ ...r, from: s, to: a }); s = Math.max(s, b); }
  if (r.to - s > 20) res.push({ ...r, from: s, to: r.to });
  return res;
}

// Stretches of a road between crossings.
export function stretches(r) {
  const out = []; let s = r.from, open0 = true;
  for (const c of r.cross || []) { if (c.at - c.half - s > 1) out.push({ from: s, to: c.at - c.half, x0: !open0, x1: true }); s = c.at + c.half; open0 = false; }
  if (r.to - s > 1) out.push({ from: s, to: r.to, x0: !open0, x1: false });
  return out;
}
export const roadPoint = (r, along, across = 0) => (r.axis === 'x' ? [along, r.at + across] : [r.at + across, along]);
