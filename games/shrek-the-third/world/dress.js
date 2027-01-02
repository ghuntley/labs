// Themed clutter and automatic set dressing.
import * as THREE from '../vendor/three.module.min.js';
import { MANIFEST } from './manifest.js';
import { getModel } from './kit.js';
import { SIZES } from './sizes.js';
import { CLUTTER as T, DRESS as D } from './tuning.js';
import { THEMES, themeOf } from './themes.js';
import { lists, planClutter, planDecals, corridors, segDist } from './place.js';
import { rectOf, heightFn, keepOutFn } from './layout.js';
import { Scan, SURF, surfClass } from './scan.js';
import { resolveId } from '../gfx/library.js';
import { loadDecals } from './decals.js';
import { clamp, hash } from '../core/math.js';

const canon = k => (MANIFEST[k] ? k : MANIFEST['c_' + k] ? 'c_' + k : null);

export function createDressing(R, P, W) {
  const sizeOf = (kind, v) => {
    const k = canon(kind); if (!k) return null;
    const e = MANIFEST[k], vi = typeof v === 'number' ? v % (e.r || e.v.length) : P.variantOf(k, { variant: v });
    const m = getModel(k, vi, k.startsWith('c_') ? 0 : 1); if (!m) return null;
    if (!m.box) {
      let tris = 0; for (const L of m.geos) for (const g of L) tris += g.index.count / 3;
      m.box = { w: m.hi[0] - m.lo[0], h: m.hi[1], d: m.hi[2] - m.lo[2], cx: (m.lo[0] + m.hi[0]) / 2, cz: (m.lo[2] + m.hi[2]) / 2, tris };
    }
    return { ...m.box, vi };
  };
  const kindsOf = o => { const L = lists(o); return [...new Set([...L.wall, ...L.edge, ...L.floor].map(e => canon(e.kind)).filter(Boolean))]; };
  const isAutumn = o => o.autumn ?? ((R.look?.autumn || 0) > 0.4);
  const emit = (items, name) => P.batch(items.map(i => ({ ...i, kind: canon(i.kind) })), { name, cell: T.batchCellM });

  // clutter({ theme, bounds, height, y, density, keepOut, seed, items, count, walls })
  function clutter(o = {}) {
    if (typeof o === 'string') o = { theme: o };
    o = { ...o, level: R.q.detail ?? 3, autumn: isAutumn(o) };
    const g = new THREE.Group(); g.name = 'clutter:' + themeOf(o.theme);
    const kinds = kindsOf(o), ready = P.need(kinds);
    const run = () => {
      if (g.userData.gone) return;
      const ground = o.on || (o.height?.isObject3D ? o.height : null);
      const b = rectOf(o, ground?.userData.bounds || [-10, -10, 10, 10]), hf = ground ? ground.userData.heightAt : heightFn(o);
      const circ = (o.radius || o.r) && !o.bounds ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, o.radius || o.r] : null;
      const out = keepOutFn(o.keepOut || o.avoid || o.exclude, T.keepOutM), water = o.water ?? (typeof R.def?.water === 'number' ? R.def.water : null);
      const edges = o.edges ?? o.walls ?? !circ;
      const E = {
        b, size: sizeOf, area: circ ? Math.PI * circ[2] ** 2 : undefined,
        ground(x, z) { if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return null; if (circ && Math.hypot(x - circ[0], z - circ[1]) > circ[2]) return null; const y = hf(x, z); return y == null || (water != null && y < water) ? null : y; },
        out: (x, z, pad) => out(x, z, pad),
        wall: edges ? (x, z, max) => {
          const c = [[x - b[0], 1, 0, b[0], z], [b[2] - x, -1, 0, b[2], z], [z - b[1], 0, 1, x, b[1]], [b[3] - z, 0, -1, x, b[3]]].sort((p, q) => p[0] - q[0])[0];
          return c[0] <= max ? { d: c[0], nx: c[1], nz: c[2], x: c[3], z: c[4] } : null;
        } : null,
      };
      // small patches and explicit lists fill their middle too
      if (o.anywhere === undefined && (!edges || (b[2] - b[0]) * (b[3] - b[1]) < 60)) o.anywhere = true;
      const items = planClutter(o, E);
      const inner = emit(items, 'clutter'); g.add(inner); g.userData.items = items; g.userData.count = items.length; g.userData.inner = inner;
      if (o.decals) { const dl = planDecals(o, E).map(d => ({ ...d, height: hf.flat === undefined ? hf : undefined })); if (dl.length) g.add(W.decals(dl)); }
    };
    if (kinds.every(k => getModel(k))) run(); else { g.userData.ready = ready.then(run); R.track?.(g.userData.ready); }
    g.userData.dispose = () => { g.userData.gone = true; for (const c of [...g.children]) c.userData.dispose?.(); g.removeFromParent(); };
    return g;
  }

  // dress(ctx, S): driven by def.env.dress = { theme, density, keepOut, ... } or a list of those.
  async function dress(ctx, S = {}) {
    const def = ctx.def || {}, spec = def.env?.dress ?? S?.dress;
    const none = { update() {}, dispose() {} };
    if (!spec || spec.enabled === false) return none;
    const specs = (Array.isArray(spec) ? spec : [spec]).map(s => (typeof s === 'string' ? { theme: s } : s)).filter(s => s && s.enabled !== false && s.density !== 0);
    if (!specs.length) return none;
    const lvl = R.q.detail ?? 3;
    const root = new THREE.Group(); root.name = 'dressing'; root.userData.noScan = true;
    const owned = [], fx = [];
    const world = ctx.g?.world;
    await Promise.all([P.need(specs.flatMap(s => kindsOf(s))), lvl > 0 ? loadDecals(R) : null, R.ready?.()]);
    for (const [si, s] of specs.entries()) {
      const o = { density: D.density, seed: hash(def.id || 'set') + si, ...s, level: lvl, autumn: isAutumn(s) };
      const th = THEMES[themeOf(o.theme)];
      const E = survey(ctx, def, world, o, th);
      if (!E) continue;
      const items = o.clutter === false ? [] : planClutter({ ...o, density: o.density * 1.6, maxHeight: o.maxHeight ?? (th.wild ? 2.5 : 2.3) }, E);
      if (items.length) { const c = emit(items, 'dress:clutter'); root.add(c); owned.push(c); }
      root.userData.items = (root.userData.items || []).concat(items);
      if (lvl > 0 && o.decals !== false) {
        const dl = planDecals({ ...o, wallDecalKinds: o.wallDecals === false ? [] : o.wallDecalKinds, decalKinds: Array.isArray(o.decals) || typeof o.decals === 'string' ? o.decals : undefined }, E)
          .filter(d => d.normal[1] < 0.5 || E.surfAt(d.pos[0], d.pos[2]) !== SURF.soft || /petals|confetti/.test(d.kind))
          .filter(d => d.normal[1] < 0.5 || E.surfAt(d.pos[0], d.pos[2]) !== SURF.green || /leaves|autumn|petals|blossom|dirt|mud/.test(d.kind))
          .map(d => (d.normal[1] > 0.5 && E.uneven ? { ...d, height: (x, z) => E.ground(x, z) ?? d.pos[1] } : d));
        if (dl.length) { const m = W.decals(dl); root.add(m); owned.push(m); }
      }
      // ground cover
      const gk = o.grass === undefined ? th.grass : o.grass === true ? th.grass || 'grass' : o.grass?.kind || o.grass;
      if (gk && lvl > 0 && (o.grass || !W.hasGrass())) {
        const go = typeof o.grass === 'object' ? o.grass : {};
        const c = W.grass({ bounds: E.b, height: (x, z) => E.coverAt(x, z), kind: gk, density: D.grassK * clamp(o.density * 1.6, 0.4, 1.4), seed: o.seed, autumn: o.autumn || undefined, mask: (x, z) => E.coverMask(x, z), water: null, ...go });
        root.add(c); owned.push(c);
      }
      if (th.shore && o.grass !== false && lvl > 0 && E.shore) {
        const c = W.grass({ bounds: E.b, height: (x, z) => E.shore(x, z), kind: th.shore, density: 0.8, seed: o.seed + 1, water: -1e9, mask: (x, z) => (E.shore(x, z) == null ? 0 : 1) });
        root.add(c); owned.push(c);
      }
      const air = o.air === true ? th.air : typeof o.air === 'string' ? o.air : null;
      if (air && R.fx) { const b = E.b, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2; fx.push(R.fx.emit(air, { pos: [cx, E.y0 + 1.5, cz], size: [Math.min(40, b[2] - b[0]), 3, Math.min(40, b[3] - b[1])], keep: true })); }
    }
    ctx.root.add(root);
    return { object: root, items: root.userData.items || [], update() {}, dispose() { for (const c of owned) c.userData.dispose?.(); for (const f of fx) f.remove?.(); root.removeFromParent(); } };
  }

  // Builds the placement environment for one dressing spec.
  function survey(ctx, def, world, o, th) {
    if (!world) return null;
    const marks = Object.values(def.marks || {}).filter(Array.isArray).map(m => (m.length === 2 ? [m[0], world.height(m[0], m[1]), m[1]] : m));
    const start = def.marks?.start ? (def.marks.start.length === 2 ? [def.marks.start[0], world.height(...def.marks.start), def.marks.start[1]] : def.marks.start) : marks[0] || [0, 0, 0];
    const wb = world.bounds;
    let b;
    if (o.bounds || o.area || o.radius) b = rectOf(o);
    else {
      b = [wb[0], wb[2], wb[3], wb[5]];
      if (marks.length) {
        const xs = marks.map(m => m[0]), zs = marks.map(m => m[2]), pad = th.indoor || def.env?.interior ? 14 : 22;
        b = [Math.max(b[0], Math.min(...xs) - pad), Math.max(b[1], Math.min(...zs) - pad), Math.min(b[2], Math.max(...xs) + pad), Math.min(b[3], Math.max(...zs) + pad)];
      }
      const cx = clamp(start[0], b[0], b[2]), cz = clamp(start[2], b[1], b[3]);
      b = [Math.max(b[0], cx - D.maxAreaM), Math.max(b[1], cz - D.maxAreaM), Math.min(b[2], cx + D.maxAreaM), Math.min(b[3], cz + D.maxAreaM)];
    }
    if (b[2] - b[0] < 1 || b[3] - b[1] < 1) return null;
    const cell = Math.max(D.scanCellM, Math.max(b[2] - b[0], b[3] - b[1]) / D.maxScan);
    const y0 = o.y ?? start[1];
    // expected floor: the walkable level nearest the marks
    const levels = [...new Set(marks.map(m => Math.round(m[1] * 2) / 2))]; if (!levels.length) levels.push(y0);
    const refAt = (x, z) => {
      if (typeof o.height === 'function') return o.height(x, z);
      if (world.terrain) { const t = world.terrain(x, z); if (t == null) return null; const g = world.ground(x, t + 0.3, z, 0.3, 0); return g ? g.y : t; }
      let best = null;
      for (const L of levels) { const g = world.ground(x, L + 0.2, z, 0.3, 0); if (g && Math.abs(g.y - L) < 1.2 && (best == null || Math.abs(g.y - L) < Math.abs(best - L))) best = g.y; }
      return best;
    };
    const scan = new Scan(b, cell, refAt);
    const useScan = o.scan !== false && ctx.root;
    if (useScan) scan.add(ctx.root, R.kit.ids);
    const seen = useScan && scan.tris > 0;
    const N = scan.nx * scan.nz, { nx, nz } = scan;
    const H = new Float32Array(N).fill(NaN), block = new Uint8Array(N), cls = new Uint8Array(N);
    const water = typeof world.water === 'number' ? world.water : null;
    const waterAt = (x, z) => { const w = R.waterAt?.(x, z); return w ?? water; };
    const wet = new Float32Array(N).fill(NaN);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = b[0] + (i + 0.5) * cell, z = b[1] + (j + 0.5) * cell, r = scan.ref[k];
      const w = waterAt(x, z); if (w != null) wet[k] = w;
      if (r !== r) { block[k] = 2; continue; }
      // solid colliders standing here
      let solid = 0;
      for (const c of world.near(x, z, cell * 0.5)) {
        if (!c.walk || c.y0 > r + 1.5 || c.y1 < r + 0.35) continue;
        const dx = x - c.x, dz = z - c.z, pad = cell * 0.5;
        if (c.type === 'cyl' ? dx * dx + dz * dz < c.r * c.r : Math.abs(dx * c.cos - dz * c.sin) < Math.max(c.hx, pad) && Math.abs(dx * c.sin + dz * c.cos) < Math.max(c.hz, pad)) {
          if (c.src?.clip) { solid ||= 3; continue; }
          solid = 1;
          if (c.type === 'box' && c.y1 > r + 2.2 && Math.max(c.hx, c.hz) > 1.5) scan.tall[k] = 3;
          else if (c.type === 'box' && c.y1 > r + 1 && Math.max(c.hx, c.hz) > 2.5) scan.tall[k] |= 1;
          break;
        }
      }
      if (solid) { block[k] = solid; continue; }
      let y = r;
      if (seen) {
        if (scan.occ[k]) { block[k] = 1; continue; }
        if (scan.vis[k] === scan.vis[k]) { y = scan.vis[k]; cls[k] = scan.surf[k]; }
        else { block[k] = 2; continue; }
      } else cls[k] = surfClass(resolveId(world.baseMat(x, z)));
      if (w != null && w > y - 0.02) { block[k] = 4; H[k] = y; continue; }
      H[k] = y;
    }
    // keep to ground reachable from the marks (plus a margin past invisible fences)
    const reach = new Uint8Array(N), queue = [];
    const seedCell = (x, z) => { const k = scan.idx(x, z); if (k < 0) return; for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const q = k + dj * nx + di; if (q >= 0 && q < N && !block[q] && !reach[q]) { reach[q] = 1; queue.push(q); } } };
    for (const m of marks) seedCell(m[0], m[2]);
    if (!queue.length || o.bounds) for (let k = 0; k < N; k++) if (!block[k]) reach[k] = 1;
    const nb = (k, f) => { const i = k % nx; if (i > 0) f(k - 1); if (i < nx - 1) f(k + 1); if (k >= nx) f(k - nx); if (k < N - nx) f(k + nx); };
    const stepMax = Math.max(0.45, cell * 1.1);
    for (let h = 0; h < queue.length; h++) { const k = queue[h]; nb(k, q => { if (!reach[q] && !block[q] && Math.abs(H[q] - H[k]) < stepMax) { reach[q] = 1; queue.push(q); } }); }
    for (let k = 0; k < N; k++) if (!block[k] && !reach[k]) block[k] = 2;

    // distance to the nearest obstacle, carrying its cell
    const dist = new Float32Array(N).fill(1e9), src = new Int32Array(N).fill(-1);
    // only real walls (and long barriers outdoors) attract the bigger pieces; loose furniture does not
    const outdoors = !(th.indoor || def.env?.interior);
    for (let k = 0; k < N; k++) if ((block[k] === 1 && (scan.tall[k] === 3 || (outdoors && scan.tall[k] & 1) || o.hug === 'all')) || (block[k] === 2 && o.edges)) { dist[k] = 0; src[k] = k; }
    const relax = (k, q, c) => { if (dist[q] + c < dist[k]) { dist[k] = dist[q] + c; src[k] = src[q]; } };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (i) relax(k, k - 1, 1); if (j) { relax(k, k - nx, 1); if (i) relax(k, k - nx - 1, 1.414); if (i < nx - 1) relax(k, k - nx + 1, 1.414); } }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (i < nx - 1) relax(k, k + 1, 1); if (j < nz - 1) { relax(k, k + nx, 1); if (i < nx - 1) relax(k, k + nx + 1, 1.414); if (i) relax(k, k + nx - 1, 1.414); } }

    // keep-outs: given shapes, marks, the routes between them, props and emitters
    const given = keepOutFn(o.keepOut || o.avoid, T.keepOutM), paths = keepOutFn((o.paths || []).map(p => (Array.isArray(p) ? { path: p, width: D.pathClearM * 2 } : p)));
    const mr = o.markClear ?? D.markClearM, pr = o.pathClear ?? D.pathClearM;
    const pts = marks.filter(m => m[0] > b[0] - 10 && m[0] < b[2] + 10 && m[2] > b[1] - 10 && m[2] < b[3] + 10).map(m => [m[0], m[2]]);
    const segs = o.routes === false ? [] : corridors(pts.slice(0, 80));
    const things = [];
    for (const p of ctx.g?.props?.values?.() || []) { if (p.invisible || !p.pos) continue; const s = p.size || SIZES[p.kind] || [1, 1, 1]; things.push([p.pos[0], p.pos[2], Math.min(8, Math.max(s[0], s[2]) / 2) + D.propClearM]); }
    for (const e of def.emitters || []) if (e.pos && !e.size) things.push([e.pos[0], e.pos[2], 1.2]);
    const clearM = new Uint8Array(N); // 1 route, 2 mark or given
    let area = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (block[k]) continue; area += cell * cell;
      const x = b[0] + (i + 0.5) * cell, z = b[1] + (j + 0.5) * cell;
      if (given(x, z) || paths(x, z) || pts.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < mr * mr) || things.some(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 < t[2] * t[2])) clearM[k] = 2;
      else if (segs.some(([p, q]) => segDist(x, z, p, q) < pr)) clearM[k] = 1;
    }
    if (area < 4) return null;
    const at = (x, z) => scan.idx(x, z);
    const ground = (x, z) => { const k = at(x, z); return k < 0 || block[k] ? null : H[k]; };
    const uneven = !!world.terrain || typeof o.height === 'function';
    const exact = uneven && world.terrain ? (x, z) => { const k = at(x, z); if (k < 0 || block[k]) return null; const t = world.terrain(x, z); return t != null && Math.abs(t - H[k]) < 0.5 ? t : H[k]; } : ground;
    const around = (x, z, r, f) => { const n = Math.ceil(r / cell); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { if ((i * i + j * j) * cell * cell > r * r + 1e-6) continue; if (!f(at(x + i * cell, z + j * cell))) return false; } return true; };
    const cxOf = k => b[0] + ((k % nx) + 0.5) * cell, czOf = k => b[1] + (Math.floor(k / nx) + 0.5) * cell;

    const wall = (x, z, max) => {
      const k = at(x, z); if (k < 0 || src[k] < 0) return null;
      const d = dist[k] * cell; if (d > max) return null;
      // gradient of the distance field gives a steadier normal than one cell
      const i = k % nx, j = Math.floor(k / nx), g = (a, c) => Math.min(dist[clamp(c, 0, nz - 1) * nx + clamp(a, 0, nx - 1)], 50);
      let gx = g(i + 1, j) - g(i - 1, j), gz = g(i, j + 1) - g(i, j - 1); const l = Math.hypot(gx, gz); if (l < 1e-3) return null; gx /= l; gz /= l;
      // snap to the axes when close, walls are usually square
      if (Math.abs(gx) > 0.92) { gx = Math.sign(gx); gz = 0; } else if (Math.abs(gz) > 0.92) { gz = Math.sign(gz); gx = 0; }
      let t = 0; while (t < max + 1) { const q = at(x - gx * t, z - gz * t); if (q < 0 || block[q]) break; t += cell * 0.5; }
      return { d: t, nx: gx, nz: gz, x: x - gx * t, z: z - gz * t };
    };
    // A flat stretch of real wall geometry facing back along (dx, dz).
    const buckets = new Map(), BK = 4;
    for (const w of scan.walls) {
      const i0 = Math.floor(Math.min(w[0], w[3], w[6]) / BK), i1 = Math.floor(Math.max(w[0], w[3], w[6]) / BK), j0 = Math.floor(Math.min(w[2], w[5], w[8]) / BK), j1 = Math.floor(Math.max(w[2], w[5], w[8]) / BK);
      if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) continue;
      for (let i = Math.max(i0, Math.floor(b[0] / BK) - 1); i <= Math.min(i1, Math.floor(b[2] / BK) + 1); i++) for (let j = Math.max(j0, Math.floor(b[1] / BK) - 1); j <= Math.min(j1, Math.floor(b[3] / BK) + 1); j++) { const key = i * 4096 + j; let l = buckets.get(key); if (!l) buckets.set(key, l = []); l.push(w); }
    }
    const ray = (x, y, z, dx, dz, max) => {
      let best = null; const cand = new Set();
      for (let t = 0; t <= max + BK / 2; t += BK / 2) { const l = buckets.get(Math.floor((x + dx * t) / BK) * 4096 + Math.floor((z + dz * t) / BK)); if (l) for (const w of l) cand.add(w); }
      for (const w of cand) {
        if (Math.abs(w[9] * dx + w[10] * dz) < 0.95) continue;
        const den = w[9] * dx + w[10] * dz, t = ((w[0] - x) * w[9] + (w[2] - z) * w[10]) / den; if (t < 0 || t > max || (best && t > best.t)) continue;
        const px = x + dx * t, pz = z + dz * t, useX = Math.abs(w[10]) > Math.abs(w[9]);
        const A = useX ? w[0] : w[2], B = useX ? w[3] : w[5], C = useX ? w[6] : w[8], Q = useX ? px : pz;
        const s1 = (B - A) * (y - w[1]) - (w[4] - w[1]) * (Q - A), s2 = (C - B) * (y - w[4]) - (w[7] - w[4]) * (Q - B), s3 = (A - C) * (y - w[7]) - (w[1] - w[7]) * (Q - C);
        if ((s1 < 0 || s2 < 0 || s3 < 0) && (s1 > 0 || s2 > 0 || s3 > 0)) continue;
        const sg = den > 0 ? -1 : 1; best = { t, pos: [px, y, pz], normal: [w[9] * sg, 0, w[10] * sg] };
      }
      return best;
    };
    const wallAt = seen && scan.walls.length ? (x, y, z, dx, dz, max, half) => {
      const h = ray(x, y, z, dx, dz, max); if (!h) return null;
      for (const [u, v] of [[half, 0], [-half, 0], [0, half * 0.7], [0, -half * 0.6]]) {
        const q = ray(x - dz * u, y + v, z + dx * u, dx, dz, max + 0.5); if (!q || Math.abs(q.t - h.t) > 0.06) return null;
        // nothing standing in front
        const k = at(q.pos[0] - dx * 1.0, q.pos[2] - dz * 1.0); if (k < 0 || block[k]) return null;
      }
      return h;
    } : null;

    const near = []; for (let k = 0; k < N; k++) if (!block[k] && !clearM[k] && dist[k] * cell > 0.5 && dist[k] * cell < 2) near.push(k);
    const soft = c => c === SURF.green || (c === SURF.earth && (th.wild || !!o.grass)) || (c === SURF.sand && th.grass === 'dune');
    let shore = null;
    if (th.shore) {
      let anyWet = false; for (let k = 0; k < N; k++) if (wet[k] === wet[k]) { anyWet = true; break; }
      if (anyWet) shore = (x, z) => {
        const k = at(x, z); if (k < 0 || wet[k] !== wet[k] || block[k] === 1) return null;
        const w = wet[k]; let near = false;
        for (const [a, c] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const q = at(x + a, z + c); if (q >= 0 && !block[q] && H[q] > w) { near = true; break; } }
        if (!near) return null;
        if (block[k] === 4) return H[k] > w - 0.6 ? H[k] : null;
        if (block[k] === 2 && (scan.under[k] || world.base(x, z) == null)) return given(x, z) ? null : w - 0.2;
        return null;
      };
    }
    return {
      nearWall: r => { if (!near.length) return null; const k = near[Math.floor(r() * near.length)]; return [cxOf(k), czOf(k)]; },
      b, area, y0, uneven, size: sizeOf, ground: exact, wall, wallAt, shore,
      surfAt: (x, z) => { const k = at(x, z); return k < 0 ? 0 : cls[k]; },
      out: (x, z, pad, flat) => { const k = at(x, z); if (k < 0) return true; if (flat) return clearM[k] === 2; return !around(x, z, Math.max(0, pad), q => q < 0 || !clearM[q]); },
      free: (x, z, r, y) => around(x, z, r, q => q >= 0 && !block[q] && Math.abs(H[q] - y) < 0.5),
      flat: (x, z, r, y) => around(x, z, r * 0.7, q => q >= 0 && !block[q] && Math.abs(H[q] - y) < (uneven ? 0.6 : 0.04)),
      coverAt: (x, z) => { const k = at(x, z); return k < 0 || block[k] ? null : exact(x, z); },
      coverMask: (x, z) => { const k = at(x, z); if (k < 0 || block[k] || !soft(cls[k])) return 0; const base = cls[k] === SURF.green ? 1 : 0.55; return clearM[k] === 2 ? base * 0.25 : clearM[k] ? base * 0.5 : base; },
    };
  }
  return { clutter, dress };
}
