// The whole placement pipeline over a triangle soup, free of rendering. Pure.
import { analyse } from './layout.js';
import { themeOf, editTheme } from './config.js';
import { Safety, markThings } from './safety.js';
import { Placer, manualDecal, manualProp, manualScatter, manualRun } from './place.js';
import { pickDecal, pickProp } from './catalog.js';
import { areaBox, inBox, vec, rng, hash, clamp, propBox } from './util.js';

const arr = v => (v == null ? [] : Array.isArray(v) && !(v.length && typeof v[0] === 'number') ? v : [v]);
export const areas = v => arr(v).map(areaBox).filter(Boolean);

export function resolvePos(p, anchors = {}) {
  if (typeof p === 'string') return vec(anchors[p]);
  return vec(p);
}

// Points play happens at, thinned for seeding the flood fill.
export function seedsFor(def, trace, cfg) {
  const out = [];
  for (const s of arr(cfg.seeds)) { const p = resolvePos(s, def.anchors); if (p) out.push(p); }
  if (cfg.onlySeeds && out.length) return out;
  for (const a of Object.values(def.anchors || {})) { const p = vec(a); if (p) out.push(p); }
  if (trace) {
    const seen = new Set(out.map(p => p.map(v => Math.round(v / 3)).join()));
    for (const p of [...trace.walk, ...(trace.fought?.length ? trace.fought : trace.fight)]) { const k = p.map(v => Math.round(v / 3)).join(); if (!seen.has(k)) { seen.add(k); out.push(p); } }
  }
  if (!out.length) { const b = def.bounds || [-10, 0, -10, 10, 5, 10]; out.push([(b[0] + b[3]) / 2, def.floor ?? b[1], (b[2] + b[5]) / 2]); }
  return out;
}

// Region of the set worth analysing.
export function regionFor(def, seeds, cfg, lv, manual = []) {
  const A = [...areas(cfg.area), ...(cfg.zones || []).flatMap(z => areas(z.area || z.box))];
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const grow = (p, r, down, up) => { b[0] = Math.min(b[0], p[0] - r); b[1] = Math.min(b[1], p[1] - down); b[2] = Math.min(b[2], p[2] - r); b[3] = Math.max(b[3], p[0] + r); b[4] = Math.max(b[4], p[1] + up); b[5] = Math.max(b[5], p[2] + r); };
  const reach = cfg.reach ?? lv.reachM ?? 20;
  const auto = cfg.k && (cfg.k.clutter > 0 || cfg.k.decals > 0) || cfg.zones?.length;
  if (auto) {
    if (A.length && (areas(cfg.area).length || !cfg.recipe)) for (const a of A) { const y0 = a[1] < -9e3 ? Math.min(...seeds.map(s => s[1])) - 2 : a[1], y1 = a[4] > 9e3 ? Math.max(...seeds.map(s => s[1])) + 10 : a[4]; grow([a[0], y0, a[2]], 1, 1, 0); grow([a[3], y1, a[5]], 1, 0, 1); }
    if (!areas(cfg.area).length) {
      // ignore far outliers such as a street far below a rooftop
      let S = seeds;
      if (S.length > 3) { const ys = S.map(s => s[1]).sort((x, y) => x - y), med = ys[ys.length >> 1]; const near = S.filter(s => Math.abs(s[1] - med) < 45); if (near.length) S = near; }
      for (const s of S) grow(s, reach, 3, 12);
      const B = def.bounds;
      if (B && cfg.clip !== false) for (const k of [0, 2]) { const lo = Math.max(b[k], B[k] - 2), hi = Math.min(b[k + 3], B[k + 3] + 2); if (hi - lo > 2) { b[k] = lo; b[k + 3] = hi; } }
      // cap runaway extents around the first seed
      const cap = cfg.span ?? 160;
      for (const k of [0, 2]) if (b[k + 3] - b[k] > cap) { const c = clamp(S[0][k], b[k] + cap / 2, b[k + 3] - cap / 2); b[k] = c - cap / 2; b[k + 3] = c + cap / 2; }
    }
  }
  for (const m of manual) for (const p of manualPoints(m, def.anchors)) grow(p, 4, 4, 6);
  if (!(b[3] > b[0])) return null;
  return b;
}
function manualPoints(m, anchors) {
  const out = [];
  const s = m.scatter || (m.type === 'scatter' ? m : null);
  if (s) { const a = areaBox(s.area || s.box || (s.at || s.pos ? { at: resolvePos(s.at || s.pos, anchors), r: s.r ?? s.radius ?? 2 } : s)); if (a) { const fy = s.y ?? vec(Object.values(anchors || {})[0])?.[1] ?? 0, y0 = a[1] < -9e3 ? fy - 2 : a[1], y1 = a[4] > 9e3 ? fy + 4 : a[4]; out.push([a[0], y0, a[2]], [a[3], y1, a[5]]); } return out; }
  const r = m.cable || m.pipe;
  const src = r && typeof r === 'object' ? (Array.isArray(r) ? { path: r } : r) : m;
  for (const p of [src.pos, src.at, src.to, src.from, src.a, src.b, ...(src.path || src.points || [])]) { const v = resolvePos(p, anchors); if (v) out.push(v); }
  return out;
}

// One hand-placed entry -> the items it made.
export function placeManual(P, e, anchors, r, warn = () => {}) {
  if (!e || typeof e !== 'object') return [];
  const type = e.type || (e.decal ? 'decal' : e.prop ? 'prop' : e.scatter ? 'scatter' : e.cable ? 'cable' : e.pipe ? 'pipe' : null);
  const pos = resolvePos(e.pos ?? e.at, anchors);
  if (type === 'decal') {
    const name = e.decal === true ? e.name || e.id : e.decal || e.name || e.id, d = pickDecal(name, r);
    if (!d) { warn(`unknown decal "${name}"`); return []; }
    if (!pos) { warn(`decal "${name}" needs a position`); return []; }
    const made = manualDecal(P, d, pos, { ...e, to: e.to ? resolvePos(e.to, anchors) : undefined }, r);
    if (e.count > 1 && made[0]) for (let i = 1; i < e.count; i++) {
      const sp = e.spread ?? 1, q = [pos[0] + r.jit(sp), pos[1] + (Math.abs(made[0].n[1]) > 0.7 ? 0 : r.jit(sp * 0.5)), pos[2] + r.jit(sp)];
      made.push(...manualDecal(P, pickDecal(name, r), q, { ...e, normal: made[0].n, rot: (e.rot || 0) + (d.spin === 0 ? 0 : r() * 6.28), snap: true }, r));
    }
    return made;
  }
  if (type === 'prop') {
    const name = e.prop === true ? e.name || e.id : e.prop || e.name || e.id, p = pickProp(name, r);
    if (!p) { warn(`unknown prop "${name}"`); return []; }
    if (!pos) { warn(`prop "${name}" needs a position`); return []; }
    const raw = typeof (e.pos ?? e.at) === 'string' ? anchors[e.pos ?? e.at] : e.pos ?? e.at;
    return [manualProp(P, p, pos, { ...e, yaw: e.yaw ?? (Array.isArray(raw) && raw.length > 3 ? raw[3] : undefined) }, r)];
  }
  if (type === 'scatter') {
    const s = { ...(e.scatter && typeof e.scatter === 'object' ? e.scatter : e) };
    if (typeof s.at === 'string') s.at = resolvePos(s.at, anchors);
    return manualScatter(P, s, r);
  }
  if (type === 'cable' || type === 'pipe') {
    const v = e[type], s = Array.isArray(v) ? { ...e, path: v } : v && typeof v === 'object' ? { ...e, ...v } : e;
    const fix = p => resolvePos(p, anchors);
    const it = manualRun(P, type, { ...s, path: (s.path || s.points || [s.from || s.a, s.to || s.b]).map(fix) }, r);
    return it ? [it] : [];
  }
  warn('placement needs one of decal, prop, scatter, cable, pipe');
  return [];
}

// src: {soup, def, cfg, level, trace, world, colliders, props, warn}
export function plan(src) {
  const { soup, def, cfg, level: lv, trace } = src;
  const t0 = now(), times = {};
  const auto = (cfg.recipe && (cfg.k.clutter > 0 || cfg.k.decals > 0)) || cfg.zones.length > 0;
  const seeds = src.seeds || seedsFor(def, trace, cfg);
  const things = auto && cfg.collide !== false ? markThings(soup, src.colliders || src.world?.cols) : [];
  const L = auto ? analyse(soup, { box: src.box, seeds, reach: cfg.reach ?? lv.reachM, maxCells: lv.cells, cell: cfg.cell, world: cfg.collide === false ? null : src.world })
    : analyse(soup, { box: src.box, seeds: [], maxCells: 1 });
  times.analyse = now() - t0;
  const safe = new Safety(L, { tune: cfg.tune, clearance: cfg.clearance });
  // what sheds debris: breakable props of the set, and any spots the configuration names
  const broken = new Set(), sources = [];
  for (const [id, p] of Object.entries(def.props || {})) if (p && p.breakable && p.pos && p.size) { broken.add(id); sources.push(propBox(p)); }
  for (const s of arr(cfg.sources)) { const p = resolvePos(s, def.anchors); if (p) sources.push([p[0] - 0.3, p[1], p[2] - 0.3, p[0] + 0.3, p[1] + 2, p[2] + 0.3]); }
  if (auto) safe.gather({ aftermath: cfg.aftermath, broken, things,  anchors: def.anchors, colliders: src.colliders || src.world?.cols || [], props: src.props || [], trace: cfg.traces === false ? null : trace, keepOut: cfg.keepOut, emitters: def.emitters, routes: cfg.routes, adapt: cfg.adapt, people: src.people, lanes: cfg.lanes, arenas: cfg.arenas, wide: cfg.corridor, paths: pathsOf(def) });
  safe.things = things;
  times.safety = now() - t0 - times.analyse;
  const P = new Placer({ L, safety: safe, level: lv, seed: cfg.seed, cfg, wet: src.wet || 0, budget: cfg.budget ? Math.min(cfg.budget, lv.tris * 1.5) : lv.tris, maxDecals: cfg.maxDecals ?? lv.decals });
  P.sources = sources;
  P.floorY = def.floor ?? seeds[0]?.[1] ?? vec(Object.values(def.anchors || {})[0])?.[1] ?? 0;
  const r = rng(hash(cfg.seed) ^ 0x51ed);
  const made = (cfg.place || []).map(e => { try { return placeManual(P, e, def.anchors || {}, r, src.warn); } catch (err) { src.warn?.('placement failed: ' + err.message); return []; } });
  if (auto) {
    const A = areas(cfg.area);
    const zs = cfg.zones.map(z => ({ z, boxes: areas(z.area || z.box) })).filter(z => z.boxes.length);
    const inAny = (bs, x, y, zz) => bs.some(b => inBox([x, y, zz], b));
    const scale = k => ({ clutter: k.clutter * lv.density, decals: k.decals * lv.decalDensity });
    const parts = zs.length + (cfg.recipe ? 1 : 0);
    const part = (avoid, ...a) => {
      const keep = [P.avoidP, P.avoidD];
      if (avoid) { const Q = new Placer({ L, safety: safe, level: lv, cfg: { avoid: [...arr(cfg.avoid), ...arr(avoid)] } }); P.avoidP = Q.avoidP; P.avoidD = Q.avoidD; }
      P.dress(...a);
      [P.avoidP, P.avoidD] = keep;
    };
    zs.forEach(({ z, boxes }, i) => part(z.avoid, z.recipe, { ...scale(z.k), share: z.share ?? 1 / (parts - i) }, (x, y, zz) => inAny(boxes, x, y, zz), 'zone' + i));
    if (cfg.recipe && (cfg.k.clutter > 0 || cfg.k.decals > 0)) {
      let zone = A.length || zs.length ? (x, y, zz) => (!A.length || inAny(A, x, y, zz)) && !zs.some(z => inAny(z.boxes, x, y, zz)) : null;
      // open ground outside an indoor set gets an outdoor theme of its own
      const out = outsideOf(L, cfg);
      if (out) {
        const inner = zone || (() => true);
        const isOut = (x, y, zz) => { const n = L.find(x, y, zz, 0.3) || L.under(x, y, zz); return !!n && out.has(n.region); };
        if (out.recipe) {
          const o = typeof cfg.outside === 'object' ? cfg.outside : {};
          const d = o.density ?? 0.7;
          part(o.avoid, out.recipe, { ...scale({ clutter: cfg.k.clutter > 0 ? d * (o.clutter ?? 1) : 0, decals: cfg.k.decals > 0 ? d * (o.decals ?? 1) : 0 }), share: clamp(out.share, 0.2, 0.6) }, (x, y, zz) => inner(x, y, zz) && isOut(x, y, zz), 'outside');
        }
        zone = (x, y, zz) => inner(x, y, zz) && !isOut(x, y, zz);
      }
      P.dress(cfg.recipe, scale(cfg.k), zone, 'main');
    }
  }
  // an atlas page costs megabytes; skip pages that only a handful of automatic decals need
  if (auto && lv.pageMin) {
    const per = {}, keep = new Set([0]);
    for (const d of P.decals) { per[d.d.page] = (per[d.d.page] || 0) + 1; if (d.manual) keep.add(d.d.page); }
    P.decals = P.decals.filter(d => keep.has(d.d.page) || per[d.d.page] >= lv.pageMin);
  }
  times.place = now() - t0 - times.analyse - times.safety;
  return { L, safe, P, made, times };
}
// Chase and climb lines a set declares, as one list of points or several named ones.
export function pathsOf(def) {
  const out = [];
  for (const r of [def.route, def.routes, def.climb]) {
    if (!r || typeof r !== 'object') continue;
    for (const p of Array.isArray(r) ? (Array.isArray(r[0]?.[0]) ? r : [r]) : Object.values(r)) if (Array.isArray(p) && p.length > 1) out.push(p);
  }
  return out;
}
const INDOOR = new Set(['office', 'home', 'hotel']), OPEN = /asphalt|paving|roof|ground/;
function outsideOf(L, cfg) {
  const o = cfg.outside;
  if (o === false || (o === undefined && !INDOOR.has(cfg.recipe.family))) return null;
  const has = new Set(); let n = 0, roof = 0;
  for (const R of L.regions) {
    if (R.area < 6) continue;
    let open = 0, kind = 0, st = Math.max(1, Math.floor(R.nodes.length / 60)), tot = 0;
    for (let i = 0; i < R.nodes.length; i += st) { const q = R.nodes[i]; tot++; if (q.ceil - q.y > 12) open++; if (OPEN.test(q.s.kind)) kind++; }
    if (open > tot * 0.6 && (kind > tot * 0.5 || (o && o !== true))) { has.add(R.id); n += R.nodes.length; if (R.kind === 'roof') roof += R.nodes.length; }
  }
  if (n * L.cell * L.cell < 12) return null;
  // covered strips beside open ground, such as under a fire escape, belong outside too
  for (const R of L.regions) if (!has.has(R.id) && R.area < 30 && R.nodes.some(q => q.nb.some(m => m && has.has(m.region))) && !/carpet|lino|wood|tile/.test(R.kind)) has.add(R.id);
  const name = o === 'none' ? null : typeof o === 'string' ? o : o?.theme || (roof > n / 2 ? 'roof' : 'alley');
  const recipe = name && editTheme(themeOf(name), typeof o === 'object' ? o : {});
  return { has: id => has.has(id), share: n / L.nodes.length, recipe };
}
const now = () => (globalThis.performance ? performance.now() : Date.now());
