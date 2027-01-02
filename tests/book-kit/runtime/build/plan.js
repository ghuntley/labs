// Rule-based furnishing. Pure and deterministic: (description, catalogue) -> placements.
// The same code runs in the browser and, through tools/build/plan.mjs, for offline sets.
import { rng } from '../core/util.js';
import { TUNING as T } from './tuning.js';
import { Catalog, matches } from './catalog.js';
import { RECIPES, CLUTTER, THEME_RECIPE } from './recipes.js';
export { RECIPES, CLUTTER };

const TAU = Math.PI * 2;
const DISTINCT = new Set(['art', 'mirror', 'clutter', 'statue', 'device']);   // roles that should rarely repeat in one room
const shelved = e => !!e.tags?.includes('books');   // upright rows belong on shelves
const arr = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
const xz = p => (p.length >= 3 ? [p[0], p[2]] : [p[0], p[1]]);
const rot = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };
const r3 = v => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------ footprints
export function polygon(fp) {
  if (!fp) return [[-3, -3], [3, -3], [3, 3], [-3, 3]];
  let P;
  if (typeof fp[0] === 'number') { const [a, b, c, d] = fp; P = [[a, b], [c, b], [c, d], [a, d]]; }
  else if (fp[0].length === 4) P = unionOutline(fp);
  else P = fp.map(xz);
  let s = 0; for (let i = 0; i < P.length; i++) { const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length]; s += x0 * z1 - x1 * z0; }
  return s < 0 ? P.reverse() : P;
}
function unionOutline(R) {
  const xs = [...new Set(R.flatMap(r => [r[0], r[2]]))].sort((a, b) => a - b), zs = [...new Set(R.flatMap(r => [r[1], r[3]]))].sort((a, b) => a - b);
  const on = (i, j) => i >= 0 && j >= 0 && i < xs.length - 1 && j < zs.length - 1 && R.some(r => { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2; return x > r[0] && x < r[2] && z > r[1] && z < r[3]; });
  const next = new Map(), key = (i, j) => i + ',' + j;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    if (!on(i, j)) continue;
    if (!on(i, j - 1)) next.set(key(i, j), [i + 1, j]); if (!on(i + 1, j)) next.set(key(i + 1, j), [i + 1, j + 1]);
    if (!on(i, j + 1)) next.set(key(i + 1, j + 1), [i, j + 1]); if (!on(i - 1, j)) next.set(key(i, j + 1), [i, j]);
  }
  const start = next.keys().next().value; if (!start) return polygon(R[0]);
  const out = []; let k = start;
  do { const [i, j] = k.split(',').map(Number); out.push([xs[i], zs[j]]); const n = next.get(k); if (!n) break; k = key(...n); } while (k !== start && out.length < 1000);
  return out.filter((p, i) => { const a = out[(i + out.length - 1) % out.length], b = out[(i + 1) % out.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9; });
}
export function inside(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; }
  return c;
}
const segDist = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };

// oriented boxes { x, z, hw, hd, yaw }
function overlap(a, b, pad = 0) {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const o of [a, b]) for (const [ux, uz] of [[Math.cos(o.yaw), -Math.sin(o.yaw)], [Math.sin(o.yaw), Math.cos(o.yaw)]]) {
    const ra = a.hw * Math.abs(Math.cos(a.yaw) * ux - Math.sin(a.yaw) * uz) + a.hd * Math.abs(Math.sin(a.yaw) * ux + Math.cos(a.yaw) * uz);
    const rb = b.hw * Math.abs(Math.cos(b.yaw) * ux - Math.sin(b.yaw) * uz) + b.hd * Math.abs(Math.sin(b.yaw) * ux + Math.cos(b.yaw) * uz);
    if (Math.abs(dx * ux + dz * uz) >= ra + rb + pad) return false;
  }
  return true;
}
const corners = (b, pad = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const [x, z] = rot(i * (b.hw + pad), j * (b.hd + pad), b.yaw); return [b.x + x, b.z + z]; });
const inBox = (b, x, z, pad = 0) => { const [u, v] = rot(x - b.x, z - b.z, -b.yaw); return Math.abs(u) < b.hw + pad && Math.abs(v) < b.hd + pad; };

// ------------------------------------------------------------------ solver
export function plan(desc, catalog) {
  if (!(catalog instanceof Catalog)) catalog = new Catalog(catalog);
  const rname = typeof desc.recipe === 'string' ? desc.recipe : THEME_RECIPE[arr(desc.theme)[0]] || 'living_room';
  const base = RECIPES[rname] || RECIPES.living_room;
  const R = typeof desc.recipe === 'object' ? { ...(RECIPES[desc.recipe.from] || {}), ...desc.recipe } : base;
  const rand = rng(desc.seed ?? rname), U = (a, b) => a + (b - a) * rand(), pickOne = l => l[Math.floor(rand() * l.length)];
  const count = n => (Array.isArray(n) ? n[0] + Math.floor(rand() * (n[1] - n[0] + 1)) : n ?? 1);
  const density = desc.density ?? 1, layers = { furniture: 1, clutter: 1, wall: 1, ceiling: 1, floor: 1, wear: 1, ...(desc.layers || {}) };
  const L = k => (layers[k] === false ? 0 : layers[k] === true ? 1 : layers[k] ?? 1) * density;
  const P = polygon(desc.footprint), y0 = desc.y || 0, H = desc.height || 3;
  const theme = arr(desc.theme || R.theme), era = arr(desc.era || R.era);
  const avoid = arr(desc.avoid), only = desc.only;
  const pool = catalog.list().filter(e => e.size && !avoid.some(a => matches(e, a)) && (!only || matches(e, only)) && !e.manual);

  // ---- choosing props
  const memo = new Map(), used = new Map();
  function cands(q, fit) {
    let l = memo.get(q);
    if (!l) {
      l = [];
      const th = e => !theme.length || theme.some(t => e.theme === t || e.themes?.includes(t));
      const er = e => !era.length || !e.era?.length || e.era.includes('any') || e.era.some(t => era.includes(t));
      const alls = arr(q).map(one => [one, pool.filter(e => matches(e, one))]);
      for (const [one, all] of alls) { l = typeof one === 'string' && catalog.has(one) ? all : all.filter(e => th(e) && er(e)); if (l.length) break; }
      if (!l.length && desc.strict !== true) for (const [, all] of alls) { l = all.filter(e => er(e) && !e.only); if (l.length) break; }
      memo.set(q, l);
    }
    return fit ? l.filter(fit) : l;
  }
  function choose(q, fit, same) {
    const l = cands(q, fit); if (!l.length) return null;
    if (same && same.has(q) && l.includes(same.get(q))) return same.get(q);
    const w = l.map(e => { const n = used.get(e.id) || 0; return (e.weight ?? 1) / (1 + n * (DISTINCT.has(e.role) ? 40 : 1.5)); }); let t = rand() * w.reduce((a, b) => a + b, 0), e = l[l.length - 1];
    for (let i = 0; i < l.length; i++) { t -= w[i]; if (t <= 0) { e = l[i]; break; } }
    same?.set(q, e); return e;
  }
  const sticky = new Map();

  // ---- room geometry
  let area = 0, cx = 0, cz = 0;
  for (let i = 0; i < P.length; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % P.length], k = a * d - c * b; area += k; cx += (a + c) * k; cz += (b + d) * k; }
  area /= 2; cx /= 6 * area; cz /= 6 * area;
  const xs = P.map(p => p[0]), zs = P.map(p => p[1]), bb = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const walls = P.map((a, i) => {
    const b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    const nx = -dz, nz = dx;   // inward for counter-clockwise in (x, z)
    return { i, a, b, len, dx, dz, nx, nz, yaw: Math.atan2(nx, nz), open: [], taken: [], high: [], skip: arr(desc.skipWalls).includes(i) };
  }).filter(w => w.len > 0.05);
  const wpt = (w, s, off = 0) => [w.a[0] + w.dx * s + w.nx * off, w.a[1] + w.dz * s + w.nz * off];
  const nearestWall = (x, z) => { let best = null, bd = 1e9; for (const w of walls) { const d = segDist(x, z, ...w.a, ...w.b); if (d < bd) { bd = d; best = w; } } return best; };
  const along = (w, x, z) => (x - w.a[0]) * w.dx + (z - w.a[1]) * w.dz;

  // ---- occupancy
  const solid = [], clear = [], flat = [], items = [], marks = {}, named = new Map();
  const pts = {};
  for (const [k, v] of Object.entries(desc.marks || {})) pts[k] = xz(v.pos || v);
  const at = p => (typeof p === 'string' ? pts[p] : xz(p));
  const doors = [];
  (desc.openings || []).forEach((o, i) => {
    const [x, z] = xz(o.at || o.pos), w = nearestWall(x, z); if (!w) return;
    const s = along(w, x, z), hw = (o.w || 1) / 2, win = o.kind === 'window' || o.kind === 'niche';
    const rec = { ...o, w, s, hw, win, sill: o.sill ?? (win ? 0.9 : 0), id: o.id || `${win ? 'window' : 'door'}${i}` };
    w.open.push(rec); pts[rec.id] = wpt(w, s, 0.6); if (!win && !pts['door' + doors.length]) pts['door' + doors.length] = pts[rec.id];
    if (!win) { doors.push(rec); const [px, pz] = wpt(w, s, T.doorClearM / 2); clear.push({ x: px, z: pz, hw: hw + 0.15, hd: T.doorClearM / 2 + 0.1, yaw: w.yaw }); }
  });
  const zone = (z, list, defR) => {
    if (typeof z === 'string') z = { at: z, r: defR };
    if (Array.isArray(z)) { const b = z.length === 6 ? [z[0], z[2], z[3], z[5]] : z; list.push({ x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2, hw: (b[2] - b[0]) / 2, hd: (b[3] - b[1]) / 2, yaw: 0 }); return; }
    if (z.points || z.path) { addPath(z.points || z.path, (z.r || 0.5) * 2, false); return; }
    const p = at(z.at || z.pos); if (!p) return;
    if (z.size) list.push({ x: p[0], z: p[1], hw: z.size[0] / 2, hd: z.size[z.size.length - 1] / 2, yaw: z.yaw || 0 });
    else { const r = z.r || defR; list.push({ x: p[0], z: p[1], hw: r * 0.85, hd: r * 0.85, yaw: 0, r }); }
  };
  const paths = [];
  function addPath(points, width = T.pathWidthM, wear = true) {
    const q = points.map(at).filter(Boolean); if (q.length < 2) return;
    for (let i = 0; i + 1 < q.length; i++) { const [ax, az] = q[i], [bx, bz] = q[i + 1], l = Math.hypot(bx - ax, bz - az); clear.push({ x: (ax + bx) / 2, z: (az + bz) / 2, hw: width / 2, hd: l / 2 + width * 0.3, yaw: Math.atan2(bx - ax, bz - az) }); }
    if (wear) paths.push({ points: q.map(p => p.map(r3)), width, y: y0 });
  }
  for (const b of desc.blocks || []) zone(b, solid, 0.5);
  for (const k of [...(desc.keepClear || []), ...(desc.keep_clear || [])]) zone(k, clear, 1);
  for (const k of Object.keys(desc.marks || {})) zone({ at: k, r: desc.markClear ?? T.markClearM }, clear);
  for (const p of desc.paths || []) Array.isArray(p) ? addPath(p) : addPath(p.points || p.path, p.width);
  if (desc.autoPaths !== false) {
    const hubs = [...doors.map(d => pts[d.id]), ...Object.keys(desc.marks || {}).map(k => pts[k])];
    if (!(desc.paths || []).length) {
      if (hubs.length === 1 && desc.wearToCentre !== false) { const [hx, hz] = hubs[0]; if (Math.hypot(cx - hx, cz - hz) > 1.5) paths.push({ points: [[r3(hx), r3(hz)], [r3(hx + (cx - hx) * 0.7), r3(hz + (cz - hz) * 0.7)]], width: T.pathWidthM, y: y0 }); }
      // join every door and mark to the nearest one already connected
      const done = hubs.slice(0, 1), rest = hubs.slice(1);
      while (rest.length) {
        let bi = 0, bj = 0, bd = 1e9; rest.forEach((p, i) => done.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; bi = i; bj = j; } }));
        addPath([done[bj], rest[bi]], Math.min(T.pathWidthM, Math.sqrt(area) / 4)); done.push(rest.splice(bi, 1)[0]);
      }
    }
  }

  // ---- placing
  let tris = 0; const maxTris = desc.budget?.tris || 1e9, maxItems = desc.budget?.items || 2000;
  const boxOf = (e, x, z, yaw, s = 1) => {
    const b = e.bounds || [-e.size[0] / 2, 0, -e.size[2] / 2, e.size[0] / 2, e.size[1], e.size[2] / 2];
    const [ox, oz] = rot(((b[0] + b[3]) / 2) * s, ((b[2] + b[5]) / 2) * s, yaw);
    return { x: x + ox, z: z + oz, hw: ((b[3] - b[0]) / 2) * s, hd: ((b[5] - b[2]) / 2) * s, yaw };
  };
  const isFlat = e => e.solid === false || e.role === 'rug';
  function fits(b, o = {}) {
    for (const [x, z] of corners(b, -0.01)) if (!inside(P, x, z)) return false;
    if (o.flat) return !flat.some(f => overlap(b, f, 0.1));
    for (const s of solid) if (s !== o.ignore && overlap(b, s, o.pad ?? 0.02)) return false;
    if (!o.force) for (const c of clear) if (overlap(b, c)) return false;
    return true;
  }
  function put(e, x, y, z, yaw, layer, o = {}) {
    const s = o.scale || 1, cost = e.tris?.[0] || 500;
    if (!o.force && (items.length >= maxItems || (tris + cost > maxTris && layer !== 'furniture'))) return null;
    tris += cost; used.set(e.id, (used.get(e.id) || 0) + 1);
    const it = { id: e.id, pos: [r3(x), r3(y0 + y), r3(z)], yaw: r3(Math.atan2(Math.sin(yaw), Math.cos(yaw))), scale: r3(s), layer, detail: o.detail || 0 };
    if (o.on != null) it.on = o.on; if (o.group) it.group = o.group; if (o.roll) it.roll = r3(o.roll); if (o.pitch) it.pitch = r3(o.pitch);
    const rec = { e, it, i: items.length, x, y, z, yaw, s, box: boxOf(e, x, z, yaw, s), clutter: o.clutter, wall: o.wall, tops: [] };
    items.push(rec);
    if (layer === 'furniture' || layer === 'floor') (isFlat(e) ? flat : solid).push(rec.box);
    if (o.wall) { const w = o.wall, c = along(w, rec.box.x, rec.box.z), hw = rec.box.hw; (layer === 'wall' ? w.high : w.taken).push([c - hw, c + hw, y + (e.mount === 'wall' ? e.size[1] / 2 : e.size[1]) * s, layer === 'wall' ? y - (e.size[1] / 2) * s : 0]); }
    return rec;
  }
  const local = (r, u, v) => { const [x, z] = rot(u, v, r.yaw); return [r.box.x + x, r.box.z + z]; };
  const tryPut = (e, x, z, yaw, layer, o = {}) => {
    const b = boxOf(e, x, z, yaw, o.scale || 1);
    if (!fits(b, { flat: isFlat(e), ...o })) return null;
    if (o.wall && !isFlat(e)) {
      const w = o.wall, c = along(w, b.x, b.z);
      for (const op of w.open) if (Math.abs(c - op.s) < op.hw + b.hw + 0.05 && (!op.win || e.size[1] > op.sill + 0.05) && !o.underWindow) return null;
      if (e.clearance && !o.noClear) { const [fx, fz] = rot(0, b.hd + e.clearance / 2, yaw); const f = { x: b.x + fx, z: b.z + fz, hw: b.hw * 0.8, hd: e.clearance / 2, yaw }; if (solid.some(s => overlap(f, s))) return null; }
    }
    return put(e, x, 0, z, yaw, layer, o);
  };
  const backOff = (e, gap = 0) => (e.bounds ? -e.bounds[2] : e.size[2] / 2) + T.wallGapM + gap;
  const onWall = (e, w, s, layer, o = {}) => { const [x, z] = wpt(w, s, backOff(e, o.gap || 0)); return tryPut(e, x, z, w.yaw, layer, { ...o, wall: w }); };
  const free = (x, z) => inside(P, x, z) && !solid.some(b => inBox(b, x, z));

  // candidate spots along walls, best first
  function wallSpots(e, pref) {
    const out = [], hw = e.size[0] / 2;
    for (const w of walls) {
      if (w.skip || w.len < e.size[0] + 0.1) continue;
      const n = Math.max(1, Math.floor((w.len - e.size[0]) / 0.25));
      for (let i = 0; i <= n; i++) {
        const s = hw + 0.05 + ((w.len - e.size[0] - 0.1) * i) / n, mid = 1 - Math.abs(s / w.len - 0.5) * 2;
        let sc = rand() * 0.6 + Math.min(w.len, 8) * 0.08;
        const doorD = Math.min(9, ...doors.map(d => Math.hypot(...wpt(w, s).map((v, k) => v - pts[d.id][k]))));
        sc += Math.min(doorD, 5) * 0.15;
        if (pref === 'center' || pref === 'end') sc += mid * (pref === 'end' ? 3 : 1.2);
        if (pref === 'end') sc -= w.len * 0.3;
        if (pref === 'edge') sc += (1 - mid) * 1.2;
        const win = w.open.find(o => o.win && Math.abs(o.s - s) < o.hw + hw);
        if (pref === 'window') sc += win ? 4 - Math.abs(win.s - s) : 0;
        out.push({ w, s, sc });
      }
    }
    return out.sort((a, b) => b.sc - a.sc);
  }
  const cornerSpots = () => walls.map((w, i) => { const v = walls[(i + 1) % walls.length]; return { w, v, p: w.b, convex: w.dx * v.dz - w.dz * v.dx > 0 }; }).filter(c => c.convex);
  const shuffled = l => l.map(v => [rand(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const randPt = () => { for (let i = 0; i < 20; i++) { const x = U(bb[0], bb[2]), z = U(bb[1], bb[3]); if (inside(P, x, z)) return [x, z]; } return [cx, cz]; };
  const mainAxis = () => { const w = walls.reduce((a, b) => (b.len > a.len ? b : a)); return w.yaw; };

  function placeMain(g, e, o) {
    const opt = { group: g.id, clutter: g.clutter, gap: g.gap || 0, ...o };
    if (g.pos) return put(e, g.pos[0], 0, g.pos[1], g.yaw ?? 0, 'furniture', { ...opt, force: true, wall: g.at === 'wall' || g.at === 'end' ? nearestWall(...g.pos) : undefined });
    switch (g.at) {
      case 'wall': case 'end': case 'window': case 'along': {
        const pref = g.at === 'end' ? 'end' : g.at === 'window' ? 'window' : g.need ? 'center' : 'any';
        const spots = wallSpots(e, pref);
        for (const sp of spots.slice(0, 400)) { const r = onWall(e, sp.w, sp.s, 'furniture', { ...opt, underWindow: g.at === 'window' && e.size[1] < 1.2 }); if (r) return r; }
        return null;
      }
      case 'corner':
        for (const c of shuffled(cornerSpots())) {
          const d = Math.max(e.size[0], e.size[2]) * 0.62 + 0.1, yaw = Math.atan2(c.w.nx + c.v.nx, c.w.nz + c.v.nz);
          const r = tryPut(e, c.p[0] + (c.w.nx + c.v.nx) * d * 0.8, c.p[1] + (c.w.nz + c.v.nz) * d * 0.8, yaw + U(-0.15, 0.15), 'furniture', opt); if (r) return r;
        }
        return null;
      case 'center': {
        const ax = mainAxis();
        for (let i = 0; i < 40; i++) { const k = i * 0.12, a = i * 2.4; const r = tryPut(e, cx + Math.cos(a) * k, cz + Math.sin(a) * k, ax + (i % 2 && i > 20 ? Math.PI / 2 : 0), 'furniture', { ...opt, pad: 0.5 }); if (r) return r; }
        return null;
      }
      default:
        for (let i = 0; i < 40; i++) { const [x, z] = randPt(); const r = tryPut(e, x, z, mainAxis() + (rand() < 0.5 ? 0 : Math.PI / 2) + U(-0.1, 0.1), 'furniture', { ...opt, pad: 0.7 }); if (r) return r; }
        return null;
    }
  }

  // ---- things on top of other things
  function topsOf(r) {
    return (r.e.tops || []).map(t => ({ y: r.y + t.y * r.s, x0: t.rect[0] * r.s, z0: t.rect[1] * r.s, x1: t.rect[2] * r.s, z1: t.rect[3] * r.s, clear: (t.clear ?? 9) * r.s, used: [] }));
  }
  const toWorld = (r, u, v) => { const [x, z] = rot(u, v, r.yaw); return [r.x + x, r.z + z]; };
  function onTop(r, t, e, u, v, yaw, o = {}) {
    const rad = Math.max(e.size[0], e.size[2]) / 2, hw = Math.abs(Math.cos(yaw)) * e.size[0] / 2 + Math.abs(Math.sin(yaw)) * e.size[2] / 2, hd = Math.abs(Math.sin(yaw)) * e.size[0] / 2 + Math.abs(Math.cos(yaw)) * e.size[2] / 2;
    if (e.size[1] > t.clear - 0.02) return null;
    if (u - hw < t.x0 - 0.01 || u + hw > t.x1 + 0.01 || v - hd < t.z0 - 0.01 || v + hd > t.z1 + 0.01) return null;
    if (t.used.some(q => Math.abs(q[0] - u) < q[2] + hw + T.clutterGapM * 0.5 && Math.abs(q[1] - v) < q[3] + hd + T.clutterGapM * 0.5)) return null;
    const [x, z] = toWorld(r, u, v);
    const c = put(e, x, t.y, z, r.yaw + yaw, 'clutter', { on: r.i, group: r.it.group, detail: o.detail ?? (rad > 0.15 ? 1 : 2) });
    if (c) t.used.push([u, v, hw, hd]); return c;
  }
  function feature(r, q, where) {
    const t = r.tops[0]; if (!t) return;
    const w = t.x1 - t.x0, d = t.z1 - t.z0, e = choose(q, e => e.mount !== 'floor' && e.mount !== 'wall' && e.mount !== 'ceiling' && e.size[0] < w * 0.7 && e.size[2] < d * 0.95 && e.size[1] < t.clear); if (!e) return;
    const mx = (t.x0 + t.x1) / 2, mz = (t.z0 + t.z1) / 2, ex = w / 2 - e.size[0] / 2 - 0.04, ez = d / 2 - e.size[2] / 2 - 0.03, sg = rand() < 0.5 ? -1 : 1;
    const spots = where === 'center' ? [[0, 0]] : where === 'ends' ? [[-ex, 0], [ex, 0]] : where === 'back' ? [[sg * ex, -ez], [-sg * ex, -ez], [0, -ez]] : [[sg * ex, 0], [-sg * ex, 0]];
    for (const [u, v] of spots) if (onTop(r, t, e, mx + u, mz + v, U(-0.2, 0.2), { detail: 0 }) && where !== 'ends') break;
  }
  function clutter(r) {
    const k = L('clutter'); if (!k || r.clutter === false) return;
    const set = CLUTTER[r.clutter || R.clutter] || arr(r.clutter || R.clutter); if (!set.length) return;
    for (const t of r.tops) {
      const w = t.x1 - t.x0, d = t.z1 - t.z0, A = w * d; if (A < 0.03) continue;
      const fit = e => (e.mount || 'surface') !== 'wall' && e.mount !== 'ceiling' && e.mount !== 'floor' || (e.mount === 'floor' && Math.max(...e.size) < 0.5);
      const fitsTop = e => fit(e) && e.size[1] < t.clear - 0.03 && Math.min(e.size[0], e.size[2]) < Math.min(w, d) && Math.max(e.size[0], e.size[2]) < Math.max(w, d) * 0.8 && e.size[1] < 0.7;
      const fresh = e => fitsTop(e) && !(DISTINCT.has(e.role) && used.get(e.id));
      if (t.clear < 1.5 && w > 0.4) {
        // a shelf: runs of the leading kind, broken now and then by something else
        const ok = e => fitsTop(e) && e.size[2] <= d + 0.01;
        const fillK = Math.min(1, 0.9 * k); let u = t.x0 + U(0.002, 0.02), guard = 0, other = false;
        const front = e => t.z1 - e.size[2] / 2 - Math.min(0.02, Math.max(0, d - e.size[2]));
        const runs = cands(set[0], ok), least = runs.length ? Math.min(...runs.map(e => e.size[0])) : 1, books = runs.some(shelved);
        while (u < t.x1 - 0.06 && guard++ < 40) {
          const room = t.x1 - u - 0.002, lead = other || rand() < 0.8;
          // prefer a run that leaves either nothing or room for another
          const fitsHere = e => ok(e) && e.size[0] <= room, neat = e => fitsHere(e) && (room - e.size[0] < 0.07 || room - e.size[0] > least + 0.02);
          // between books only ornaments and stacks belong
          const alt = e => fitsHere(e) && fresh(e) && !shelved(e) && e.size[0] < 0.4 && (!books || (e.size[1] > 0.08 && (e.role === 'book' || e.tags?.some(t => t === 'ornament' || t === 'plant_small'))));
          const main = e => fitsHere(e) && (room < 0.25 || e.size[0] > 0.15 || !books);
          let e = (lead ? null : choose(pickOne(set), alt)) || choose(set[0], e => neat(e) && main(e)) || choose(set[0], fitsHere) || (books ? null : set.map(q => choose(q, e => fitsHere(e) && fresh(e))).find(Boolean));
          if (!e) break;
          if (fillK < 0.95 && rand() > fillK) { u += U(0.05, 0.15) + (1 - fillK) * 0.5; continue; }
          const row = shelved(e), c = onTop(r, t, e, u + e.size[0] / 2, row ? Math.max(t.z0 + e.size[2] / 2, front(e) - U(0, 0.01)) : t.z0 + d / 2, 0, { detail: row ? 0 : 1 });
          if (!c) { u += 0.03; continue; }
          other = !row;
          u += e.size[0] + T.clutterGapM * 0.5 + (row ? 0.001 : U(0.015, 0.045));
        }
        continue;
      }
      if (t.y > 1.9) { if (rand() < 0.5 * k) { const e = choose(pickOne(set), e => fresh(e) && !shelved(e) && e.size[1] > 0.15); if (e) onTop(r, t, e, U(t.x0 + w * 0.25, t.x1 - w * 0.25), (t.z0 + t.z1) / 2, 0); } continue; }
      const low = r.e.role === 'desk' || r.e.role === 'coffee_table', ok = e => fresh(e) && !shelved(e) && e.size[1] < (low ? 0.3 : Math.max(0.28, Math.sqrt(A) * 0.6));
      const kinds = set.filter(q => cands(q, ok).length); if (!kinds.length) continue;
      // open tops: one to three loose clusters, never an even spread
      const nC = Math.max(1, Math.round(A / 0.6)), per = Math.max(1, Math.round((2 + Math.min(A, 1.5) * 2.5) * k));
      for (let c = 0; c < nC; c++) {
        if (c && rand() > 0.8 * Math.min(1, k + 0.2)) continue;
        const cu = t.x0 + w * ((c + U(0.25, 0.75)) / nC), cv = U(t.z0 + d * 0.3, t.z1 - d * 0.35);
        const chosen = []; for (let i = 0; i < per; i++) { const e = choose(pickOne(kinds), ok); if (e && (!chosen.includes(e) || (!DISTINCT.has(e.role) && kinds.length < 4 && chosen.filter(x => x === e).length < 2))) chosen.push(e); }
        chosen.sort((a, b) => b.size[1] * b.size[0] - a.size[1] * a.size[0]);
        for (const e of chosen) if (fresh(e)) for (let i = 0; i < 16; i++) {
          const flatish = e.size[1] < 0.08, yaw = flatish ? U(-0.35, 0.35) * (i < 8 ? 1 : 0.3) + (e.size[2] > d * 0.9 ? Math.PI / 2 : 0) : U(-0.8, 0.8);
          const hw = (Math.abs(Math.cos(yaw)) * e.size[0] + Math.abs(Math.sin(yaw)) * e.size[2]) / 2, hd = (Math.abs(Math.sin(yaw)) * e.size[0] + Math.abs(Math.cos(yaw)) * e.size[2]) / 2;
          if (hw * 2 > w || hd * 2 > d) continue;
          const a = U(0, TAU), rr = i ? U(0.08, 0.25 + i * 0.03) : 0;
          const u = Math.max(t.x0 + hw, Math.min(t.x1 - hw, cu + Math.cos(a) * rr)), v = Math.max(t.z0 + hd, Math.min(t.z1 - hd, cv + Math.sin(a) * rr - (e.size[1] > 0.2 ? d * 0.25 : 0)));
          if (onTop(r, t, e, u, v, yaw)) break;
        }
      }
    }
  }

  // ---- wall and ceiling
  function hang(e, w, s, y, o = {}) {
    const hw = e.size[0] / 2, hh = e.size[1] / 2; y = Math.min(y, H - hh - 0.1);
    if (s - hw < 0.1 || s + hw > w.len - 0.1 || y - hh < 0.2) return null;
    for (const op of w.open) if (Math.abs(s - op.s) < op.hw + hw + 0.15 && y - hh < op.sill + (op.h || 2)) return null;
    for (const [a, b, top] of w.taken) if (s + hw > a - 0.05 && s - hw < b + 0.05 && y - hh < top + 0.12) return null;
    for (const [a, b, top, bot] of w.high) if (s + hw > a - 0.2 && s - hw < b + 0.2 && y - hh < top + 0.1 && y + hh > bot - 0.1) return null;
    const [x, z] = wpt(w, s, 0.005);
    return put(e, x, y, z, w.yaw, 'wall', o);
  }
  const ceilAt = [];
  function ceiling(e, x, z, o = {}) {
    if (H - e.size[1] < T.headroomM - 0.2 || !inside(P, x, z) || ceilAt.some(c => Math.hypot(c[0] - x, c[1] - z) < Math.max(1.5, e.size[0] * 1.5))) return null;
    ceilAt.push([x, z]); return put(e, x, H, z, o.yaw ?? mainAxis(), 'ceiling', o);
  }
  const isWall = e => e.mount === 'wall', isCeil = e => e.mount === 'ceiling', isFloor = e => (e.mount || 'floor') === 'floor';

  function companions(g, r) {
    let side = rand() < 0.5 ? -1 : 1, front = null;
    for (const c of g.with || []) {
      if (c.chance != null && rand() > c.chance) continue;
      const n = count(c.n), gap = c.gap ?? 0.08, o = { group: g.id, clutter: c.clutter ?? g.clutter };
      const B = r.box;
      switch (c.rel) {
        case 'on': feature(r, c.q, c.at); break;
        case 'under': { const e = choose(c.q, e => isFlat(e) && e.size[0] < B.hw * 2 + 1.6 && e.size[0] > B.hw); if (e) { const [x, z] = local(r, 0, B.hd + e.size[2] / 2 - 0.35); tryPut(e, x, z, r.yaw, 'floor', { ...o, clutter: false }); } break; }
        case 'above': if (r.wall) { const e = choose(c.q, e => isWall(e) && !used.get(e.id) && e.size[0] < B.hw * 2.1 && e.size[0] > Math.min(0.4, B.hw * 0.6)); if (e) hang(e, r.wall, along(r.wall, B.x, B.z), Math.max(T.eyeHeightM, r.e.size[1] + 0.25 + e.size[1] / 2), o); } break;
        case 'over': { const e = L('ceiling') && choose(c.q, isCeil); if (e) ceiling(e, B.x, B.z, o); break; }
        case 'front': {
          const e = choose(c.q, isFloor, sticky); if (!e) break;
          for (let i = 0; i < n; i++) {
            const u = (i - (n - 1) / 2) * Math.max(e.size[0] + 0.15, (B.hw * 1.6) / n), [x, z] = local(r, u + U(-0.03, 0.03), B.hd + gap + e.size[2] / 2);
            const p = tryPut(e, x, z, r.yaw + (c.face === 'in' ? Math.PI + U(-0.2, 0.2) : 0), isFlat(e) ? 'floor' : 'furniture', { ...o, pad: -0.05, clutter: isFlat(e) ? false : o.clutter });
            if (p && !isFlat(e)) front ||= p;
          }
          break;
        }
        case 'flank': {
          const e = choose(c.q, isFloor, sticky); if (!e) break;
          for (let i = 0; i < n; i++) for (const sg of n > 1 ? [i ? -side : side] : [side, -side]) {
            const [x, z] = local(r, sg * (B.hw + gap + e.size[0] / 2), r.wall ? -B.hd + e.size[2] / 2 : 0);
            const p = tryPut(e, x, z, r.yaw, 'furniture', { ...o, wall: r.wall });
            if (p) { p.tops = topsOf(p); if (c.lamp) feature(p, '#lamp', 'center'); if (n === 1) side = -sg; break; }
          }
          break;
        }
        case 'side': {
          let ext = [B.hw, B.hw];
          for (let i = 0; i < n; i++) {
            const e = choose(c.q, isFloor); if (!e) break;
            for (const k of [i % 2, 1 - (i % 2)]) {
              const sg = k ? -side : side, [x, z] = local(r, sg * (ext[k] + gap + e.size[0] / 2), r.wall ? -B.hd + e.size[2] / 2 + U(0, 0.06) : U(-0.2, 0.2));
              if (tryPut(e, x, z, r.yaw + (c.gap === 0 ? 0 : U(-0.25, 0.25)), 'furniture', { ...o, wall: r.wall, noClear: true })) { ext[k] += gap + e.size[0]; break; }
            }
          }
          break;
        }
        case 'beside': {
          const e = choose(c.q, isFloor, sticky); if (!e) break; const f = front || r;
          for (let i = 0; i < n; i++) for (const sg of [i ? -side : side, i ? side : -side]) {
            const [x, z] = local(f, sg * (f.box.hw + gap + e.size[2] / 2), front ? 0.1 : f.box.hd * 0.5);
            if (tryPut(e, x, z, r.yaw - sg * (Math.PI / 2 - 0.35) + U(-0.1, 0.1), 'furniture', o)) break;
          }
          break;
        }
        case 'around': {
          const e = choose(c.q, isFloor, sticky); if (!e) break;
          const round = Math.abs(B.hw - B.hd) < 0.1 && r.e.colliders?.[0]?.type === 'cyl';
          const spots = [];
          if (round) { const m = Math.max(2, Math.min(6, Math.floor((TAU * B.hw) / (e.size[0] + 0.25)))); for (let i = 0; i < m; i++) { const a = (i / m) * TAU; spots.push([Math.sin(a) * (B.hw + gap + e.size[2] / 2), Math.cos(a) * (B.hw + gap + e.size[2] / 2), a + Math.PI]); } }
          else for (const [len, dep, ax] of [[B.hw, B.hd, 0], [B.hd, B.hw, 1]]) {
            const m = Math.floor((len * 2 + 0.1) / (e.size[0] + 0.2));
            for (const sg of [1, -1]) for (let i = 0; i < m; i++) { const u = ((i + 0.5) / m - 0.5) * len * 2, v = sg * (dep + gap + e.size[2] / 2 - 0.08); spots.push(ax ? [v, u, sg > 0 ? -Math.PI / 2 : Math.PI / 2] : [u, v, sg > 0 ? Math.PI : 0]); }
          }
          for (const [u, v, a] of spots) { const [x, z] = local(r, u, v); tryPut(e, x, z, r.yaw + a + U(-0.12, 0.12), 'furniture', { ...o, pad: -0.1 }); }
          break;
        }
      }
    }
  }

  // ---- run
  for (const x of desc.existing || []) {
    if (x.id) used.set(x.id, (used.get(x.id) || 0) + 1);
    const known = x.id && catalog.get(x.id);
    if (known && (known.mount === 'wall' || known.mount === 'surface' || known.mount === 'ceiling')) {
      const [px, pz] = xz(x.pos), py = x.pos[1] - y0;
      if (known.mount === 'wall') { const w = nearestWall(px, pz), c = along(w, px, pz), hw = known.size[0] / 2, hh = known.size[1] / 2; w.high.push([c - hw, c + hw, py + hh, py - hh]); }
      else if (known.mount === 'ceiling') ceilAt.push([px, pz]);
      else for (const g of items) for (const t of g.tops) if (Math.abs(t.y - py) < 0.05) { const [u, v] = rot(px - g.x, pz - g.z, -g.yaw), rr = Math.max(known.size[0], known.size[2]) / 2; if (u > t.x0 - rr && u < t.x1 + rr && v > t.z0 - rr && v < t.z1 + rr) t.used.push([u, v, rr, rr]); }
      continue;
    }
    const e = x.id && catalog.get(x.id) || { id: '_existing', size: x.size, tops: x.top ? [{ y: x.top, rect: [-x.size[0] / 2 + 0.03, -x.size[2] / 2 + 0.03, x.size[0] / 2 - 0.03, x.size[2] / 2 - 0.03], clear: 9 }] : [] };
    const [px, pz] = xz(x.pos), r = { e, it: {}, i: -1, x: px, y: (x.pos[1] || 0) - y0, z: pz, yaw: x.yaw || 0, s: x.scale || 1, clutter: x.clutter };
    r.box = boxOf(e, px, pz, r.yaw, r.s); r.tops = topsOf(r); if (!isFlat(e)) solid.push(r.box); else flat.push(r.box);
    const w = nearestWall(px, pz); if (w && segDist(px, pz, ...w.a, ...w.b) < r.box.hd + 0.4) { const c = along(w, px, pz); w.taken.push([c - r.box.hw, c + r.box.hw, e.size[1], 0]); }
    items.push(Object.assign(r, { ghost: true }));
  }
  const ghosts = items.splice(0);
  const runGroup = g => {
    const e = g.prop ? catalog.get(g.prop) || choose(g.prop) : choose(g.main, e => isFloor(e) && e.size[1] < H - 0.1 && Math.max(e.size[0], e.size[2]) < Math.sqrt(area) * 0.75, g.vary ? null : sticky);
    if (!e) return null;
    const r = placeMain(g, e); if (!r) return null;
    r.tops = topsOf(r); named.set(g.id, named.get(g.id) || r);
    const [mx, mz] = local(r, 0, r.box.hd + 0.5); marks[g.id] ||= { pos: [r3(mx), y0, r3(mz)], yaw: r3(r.yaw + Math.PI) };
    companions(g, r); return r;
  };
  for (const a of desc.anchors || []) {
    const g = a.group ? { ...((R.groups || []).find(g => g.id === a.group) || Object.values(RECIPES).flatMap(r => r.groups).find(g => g.id === a.group) || { id: a.group }) } : { id: a.name || a.prop, at: 'free' };
    runGroup({ ...g, ...(a.prop ? { prop: a.prop } : {}), ...(a.with ? { with: a.with } : {}), pos: a.at && xz(a.at), yaw: a.yaw, clutter: a.clutter ?? g.clutter });
  }
  const anchored = new Set((desc.anchors || []).map(a => a.group));
  if (L('furniture') > 0) for (const g of R.groups || []) {
    if (anchored.has(g.id) || (g.chance != null && rand() > g.chance)) continue;
    let n = g.per ? Math.round((area / g.per) * L('furniture') + (rand() - 0.5) * 0.6) : count(g.n);
    if (g.need) n = Math.max(1, n); else if (!g.per && L('furniture') < 1) n = Math.round(n * L('furniture'));
    n = Math.min(n, g.max ?? 24);
    if (g.at === 'along') { runAlong(g, n); continue; }
    if (g.at === 'rows') { runRows(g, n); continue; }
    for (let i = 0; i < n; i++) if (!runGroup(g)) break;
  }
  function runAlong(g, n) {
    const e = choose(g.main, isFloor, sticky); if (!e || n < 1) return;
    const ws = walls.filter(w => !w.skip && w.len > e.size[0] * 2).sort((a, b) => b.len - a.len).slice(0, R.symmetric ? 2 : 4), tot = ws.reduce((a, w) => a + w.len, 0);
    for (const w of ws) {
      const m = Math.max(1, Math.min(Math.floor(w.len / (e.size[0] + 0.6)), Math.round((n * w.len) / tot)));
      for (let i = 0; i < m; i++) for (const d of [0, 0.4, -0.4, 0.8, -0.8]) {
        const r = onWall(e, w, ((i + 0.5) / m) * w.len + d, 'furniture', { group: g.id, clutter: g.clutter, gap: g.gap ?? 0.15 });
        if (r) { r.tops = topsOf(r); companions(g, r); break; }
      }
    }
  }
  function runRows(g, n) {
    const tgt = named.get(g.face), e = choose(g.main, isFloor, sticky); if (!e || !tgt) return;
    let placed = 0;
    for (let row = 0; row < 12 && placed < n; row++) for (const sg of [-1, 1]) {
      const [x, z] = local(tgt, sg * (e.size[0] / 2 + 0.8), tgt.box.hd + 2.2 + row * (e.size[2] + 0.55));
      if (tryPut(e, x, z, tgt.yaw + Math.PI, 'furniture', { group: g.id, clutter: false })) placed++;
    }
  }

  const amount = (s, k) => (k <= 0 ? 0 : s.per ? Math.floor((area / s.per) * k + rand()) : Math.round(count(s.n) * Math.min(1.5, k)));
  for (const s of R.corner || []) for (let i = amount(s, L('floor')); i > 0; i--) {
    const e = choose(s.q, isFloor); if (!e) break;
    for (const c of shuffled(cornerSpots())) { const d = Math.max(e.size[0], e.size[2]) / 2 + 0.08; if (tryPut(e, c.p[0] + (c.w.nx + c.v.nx) * d, c.p[1] + (c.w.nz + c.v.nz) * d, U(0, TAU), 'floor', { clutter: false, detail: 1 })) break; }
  }
  for (const s of R.floor || []) for (let i = amount(s, L('floor')); i > 0; i--) {
    const e = choose(s.mix ? pickOne(arr(s.q)) : s.q, isFloor) || choose(s.q, e => e.mount === 'surface'); if (!e) break;
    // floor clutter gathers against walls and beside furniture
    for (let t = 0; t < 12; t++) {
      const w = pickOne(walls); if (w.skip) continue; const near = solid.length && rand() < 0.4 ? pickOne(solid) : null;
      let x, z;
      if (near) { const a = U(0, TAU), [u, v] = rot(Math.cos(a) * (near.hw + e.size[0] * 0.6 + 0.05), Math.sin(a) * (near.hd + e.size[2] * 0.6 + 0.05), near.yaw); x = near.x + u; z = near.z + v; }
      else [x, z] = wpt(w, U(0.2, w.len - 0.2), Math.max(e.size[0], e.size[2]) / 2 + U(0.03, R.outdoor ? 1.5 : 0.3));
      if (tryPut(e, x, z, U(0, TAU), 'floor', { clutter: false, detail: e.size[1] < 0.3 ? 2 : 1 })) break;
    }
  }
  if (!R.outdoor || desc.walls !== false) for (const s of R.wall || []) for (let i = amount(s, L('wall')); i > 0; i--) {
    const pickW = e => isWall(e) && !(DISTINCT.has(e.role) && used.get(e.id));
    const e = (s.mix && choose(pickOne(arr(s.q)), pickW)) || choose(s.q, pickW); if (!e) break;
    for (let t = 0; t < 16; t++) { const w = pickOne(walls); if (w.skip || w.len < e.size[0] + 0.4) continue; if (hang(e, w, U(e.size[0] / 2 + 0.2, w.len - e.size[0] / 2 - 0.2), s.y ?? e.hangY ?? T.eyeHeightM, { detail: e.lights?.length ? 0 : 1 })) break; }
  }
  if (!R.outdoor) for (const s of R.ceiling || []) {
    const n = Math.max(L('ceiling') > 0 ? 1 : 0, amount(s, L('ceiling')) - ceilAt.length), e = choose(s.q, isCeil, sticky); if (!e || !n) continue;
    const W_ = bb[2] - bb[0], D_ = bb[3] - bb[1], nx = Math.max(1, Math.round(Math.sqrt((n * W_) / D_))), nz = Math.max(1, Math.round(n / nx));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) ceiling(e, bb[0] + ((i + 0.5) / nx) * W_, bb[1] + ((j + 0.5) / nz) * D_);
  }
  for (const r of [...ghosts, ...items.filter(r => r.it.layer === 'furniture')]) { if (!r.tops.length) r.tops = topsOf(r); if (!['seat', 'sofa', 'bench', 'bed'].includes(r.e.role)) clutter(r); }
  return { items: items.map(r => r.it), marks, paths: L('wear') > 0 ? paths : [], tris };
}
