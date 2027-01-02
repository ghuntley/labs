// Decides where lamps, signals and the rest of the street furniture stand. Pure geometry.
import { rng, clamp } from '../core/util.js';
import { TUNE } from './tuning.js';
import { footprint } from './streetplan.js';
import { signalled } from './roads.js';

// Half extents [across the front, depth] used to keep pieces apart.
export const FOOT = { lamp: [0.3, 0.3], signal: [0.3, 0.3], hydrant: [0.25, 0.25], mailbox: [0.3, 0.3], trash: [0.32, 0.32], ashcan: [0.32, 0.32], bench: [0.95, 0.35],
  phoneBooth: [0.55, 0.55], newsstand: [1.4, 0.9], subwayEntrance: [1.25, 2.2], callbox: [0.2, 0.2], bollard: [0.15, 0.15], crates: [1.2, 0.6], barrel: [0.32, 0.32], cart: [1.1, 0.7], clock: [0.3, 0.3], hoarding: [1.5, 0.1], fence: [1, 0.1] };
// How far in front of a facade each kind of ground floor reaches, and over what share of its width.
const REACH = { stoop: [2.8, 1], marquee: [3.6, 0.8], lobby: [3.0, 0.45], grand: [3.8, 0.6], portal: [1.3, 0.45], dock: [1.9, 1], entry: [0.9, 0.6], shops: [0.5, 1] };
const FACES = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const GRITTY = new Set(['warehouse', 'industrial']);

// buildings: [{ x, z, w, d, h, yaw, style, base, front, portico }]
// Returns [{ kind, x, z, yaw, seed, node? }].
export function placeFurniture(plan, buildings = [], o = {}) {
  const r = rng((o.seed ?? 5) * 31 + 7), dens = o.density ?? 1, out = [];
  const avoid = o.avoid || [], only = o.only ? new Set(o.only) : null, skip = new Set(o.skip || []);
  const cell = 8, grid = new Map();
  const key = (i, j) => i * 73856093 ^ j * 19349663;
  const blds = buildings.filter(b => (b.h ?? 10) > 0.5 || b.keep).map(b => {
    const f = footprint({ x: b.x, z: b.z, w: b.w, d: b.d, yaw: b.yaw });
    let reach = null; const R = b.portico ? REACH.grand : REACH[b.base];
    if (R) {
      const [nx, nz] = FACES[b.front || 0], c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0);
      const wx = nx * c + nz * s, wz = -nx * s + nz * c, half = (nx ? b.w : b.d) / 2, width = nx ? b.d : b.w;
      reach = { x: b.x + wx * half, z: b.z + wz * half, nx: wx, nz: wz, d: R[0], w: Math.min(width * R[1], b.base === 'marquee' ? 15 : b.base === 'lobby' ? 7 : b.base === 'grand' || b.portico ? 17 : 1e3) / 2 + 0.5 };
    }
    return { ...b, f, reach, c: Math.cos(b.yaw || 0), s: Math.sin(b.yaw || 0) };
  });
  const bgrid = new Map(), BC = 32;
  for (const b of blds) for (let i = Math.floor((b.f[0] - 8) / BC); i <= Math.floor((b.f[2] + 8) / BC); i++) for (let j = Math.floor((b.f[1] - 8) / BC); j <= Math.floor((b.f[3] + 8) / BC); j++) {
    const k = key(i, j); if (!bgrid.has(k)) bgrid.set(k, []); bgrid.get(k).push(b);
  }
  const nearB = (x, z) => bgrid.get(key(Math.floor(x / BC), Math.floor(z / BC))) || [];
  const wallDist = (x, z) => { let best = 1e9, who = null; for (const b of nearB(x, z)) { const dx = x - b.x, dz = z - b.z, lx = Math.abs(dx * b.c - dz * b.s) - b.w / 2, lz = Math.abs(dx * b.s + dz * b.c) - b.d / 2, d = Math.max(lx, lz) < 0 ? Math.max(lx, lz) : Math.hypot(Math.max(lx, 0), Math.max(lz, 0)); if (d < best) { best = d; who = b; } } return [best, who]; };
  const inReach = (x, z, rad) => nearB(x, z).some(b => { const q = b.reach; if (!q) return false;
    const dx = x - q.x, dz = z - q.z, d = dx * q.nx + dz * q.nz, u = Math.abs(dx * q.nz - dz * q.nx); return d > -0.5 && d < q.d + rad && u < q.w + rad; });
  const crowded = (x, z, rad) => { const i0 = Math.floor(x / cell), j0 = Math.floor(z / cell);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const p of grid.get(key(i, j)) || []) if (Math.hypot(p.x - x, p.z - z) < p.rad + rad) return true; return false; };
  const onRoad = (x, z, pad = 0) => plan.roads.some(q => { const al = q.axis === 'x' ? x : z, ac = q.axis === 'x' ? z : x; return al > q.from && al < q.to && Math.abs(ac - q.at) < q.width / 2 + pad; });

  const put = (kind, x, z, yaw, extra, gap = 0.5) => {
    if ((only && !only.has(kind)) || skip.has(kind)) return null;
    const [hw, hd] = FOOT[kind] || [0.4, 0.4], rad = Math.max(hw, hd) * 0.8 + gap * 0.5;
    if (avoid.some(a => x > a[0] - rad && x < a[2] + rad && z > a[1] - rad && z < a[3] + rad)) return null;
    if (crowded(x, z, rad)) return null;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [u, v] of [[0, 0], [hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd]]) {
      const px = x + u * c + v * s, pz = z - u * s + v * c;
      if (wallDist(px, pz)[0] < 0.25 || inReach(px, pz, 0.2) || onRoad(px, pz, 0.1)) return null;
    }
    const p = { kind, x, z, yaw, seed: r(), ...extra };
    const k = key(Math.floor(x / cell), Math.floor(z / cell)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ x, z, rad });
    out.push(p); return p;
  };
  for (const p of o.extra || []) { // placed by hand: kept wherever it is
    const q = { yaw: 0, seed: r(), ...p }, k = key(Math.floor(q.x / cell), Math.floor(q.z / cell));
    if (!grid.has(k)) grid.set(k, []); grid.get(k).push({ x: q.x, z: q.z, rad: Math.max(...(FOOT[q.kind] || [0.5])) }); out.push(q);
  }

  const spacing = o.spacing ?? TUNE.lampSpacingM;
  const lampStyle = o.lamp ?? r.int(0, 2);
  let subways = 0, clocks = 0;

  // edges of every pavement: start, direction along, outward normal
  const edges = [];
  plan.blocks.forEach((b, bi) => {
    const [x0, z0, x1, z1] = b;
    for (const [ax, az, dx, dz, nx, nz, len] of [[x0, z1, 1, 0, 0, 1, x1 - x0], [x1, z1, 0, -1, 1, 0, z1 - z0], [x1, z0, -1, 0, 0, -1, x1 - x0], [x0, z0, 0, 1, -1, 0, z1 - z0]]) {
      if (len < 6) continue;
      const road = onRoad(ax + dx * len / 2 + nx * 2, az + dz * len / 2 + nz * 2);
      edges.push({ bi, len, nx, nz, road, yaw: Math.atan2(nx, nz), at: (u, inset) => [ax + dx * u - nx * inset, az + dz * u - nz * inset] });
    }
  });

  // signals first, on two opposite corners of each junction
  if (o.signals !== false) for (const q of plan.roads) if (q.axis === 'x') for (const c of q.cross || []) {
    const cx = c.at, cz = q.at, hx = c.half, hz = q.width / 2;
    if (!signalled(cx, cz, o.signalShare)) continue;
    for (const s of [1, -1]) {
      const x = cx + s * (hx + 0.7), z = cz + s * (hz + 0.7);
      if (plan.blocks.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3])) put('signal', x, z, 0, { node: [cx, cz] }, 0.6);
    }
  }

  // lamps, staggered from one side of the street to the other
  for (const e of edges) {
    if (!e.road && plan.roads.length && !o.everywhere) continue;
    const n = Math.max(1, Math.round(e.len / spacing)), step = e.len / n, sh = (e.nx + e.nz > 0 ? 0.25 : 0.75);
    for (let i = 0; i < n; i++) {
      const u = clamp((i + sh) * step, 3, e.len - 3);
      for (const du of [0, 3, -3, 6, -6]) {
        if (u + du < 1.5 || u + du > e.len - 1.5) continue;
        const [x, z] = e.at(u + du, 0.55);
        if (put('lamp', x, z, e.yaw, { variant: (lampStyle + (e.nx ? 0 : lampStyle === 2 ? 1 : 0)) % 3 }, 1)) break;
      }
    }
  }
  if (dens <= 0) return out;

  for (const e of edges) {
    if (!e.road && plan.roads.length && !o.everywhere) continue;
    const depth = u => { const [x, z] = e.at(u, 0); return Math.min(8, wallDist(x, z)[0]); };
    const [mx, mz] = e.at(e.len / 2, 2), who = wallDist(mx, mz)[1], gritty = who && GRITTY.has(who.style);
    const chance = p => r() < p * dens;
    const tryAt = (kind, u, inset, yaw = e.yaw, extra) => { for (const du of [0, 1.5, -1.5, 3, -3, 5]) { const uu = u + du; if (uu < 1.5 || uu > e.len - 1.5) continue; const [x, z] = e.at(uu, inset); const p = put(kind, x, z, yaw, extra); if (p) return p; } return null; };
    const end = () => (r() < 0.5 ? r.range(4, 8) : e.len - r.range(4, 8)), any = () => r.range(6, Math.max(6, e.len - 6));
    const inward = e.yaw + Math.PI;

    if (chance(0.35)) tryAt('hydrant', end(), 0.6);
    // the outer rim of the city, with nothing across the road, stays plainer
    const [ox, oz] = e.at(e.len / 2, -22);
    if (plan.grid && !plan.blocks.some(b => ox > b[0] && ox < b[2] && oz > b[1] && oz < b[3])) continue;
    if (chance(0.4)) tryAt('trash', end(), 0.65, r() * 6);
    if (gritty) {
      for (let i = 0; i < 3; i++) if (chance(0.6)) { const u = any(), d = depth(u), k = r.pick(['crates', 'barrel', 'ashcan', 'barrel']); if (d > 2.2) tryAt(k, u, d - FOOT[k][1] - 0.4, e.yaw + r.range(-0.2, 0.2)); }
      if (chance(0.3)) tryAt('callbox', end(), 0.6, inward);
      continue;
    }
    if (chance(0.25)) tryAt('mailbox', end(), 0.7, inward);
    if (chance(0.07)) tryAt('callbox', end(), 0.6, inward);
    if (chance(0.2)) { const u = any(), d = depth(u); if (d >= 2.6) tryAt('phoneBooth', u, d >= 4 ? d - 1.0 : 0.95, d >= 4 ? e.yaw : inward); }
    if (chance(0.16)) { const u = end(), d = depth(u); if (d >= 3) tryAt('newsstand', u, 1.25, inward); }
    if (subways < 4 && e.len > 30 && chance(0.12)) { const u = r.range(10, e.len - 10), d = depth(u); if (d >= 3.1 && tryAt('subwayEntrance', u, 1.5, e.yaw + (r() < 0.5 ? 1 : -1) * Math.PI / 2)) subways++; }
    if (chance(0.22)) { const u = any(), d = depth(u); if (d >= 2.8) tryAt('bench', u, 0.8, inward); }
    if (chance(0.05)) { const u = any(); if (depth(u) >= 3) tryAt('cart', u, 1.1, inward); }
    if (clocks < 2 && chance(0.04)) { if (tryAt('clock', end(), 0.8, e.yaw + Math.PI / 2)) clocks++; }
    if (who?.style === 'tenement' && chance(0.3)) { const u = any(), d = depth(u); if (d > 2.4) for (let i = 0; i < 2; i++) { const [x, z] = e.at(u + i * 0.75, d - 0.75); put('ashcan', x, z, r() * 6, null, 0.02); } }
  }
  return out;
}
