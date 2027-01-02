// Decides where the marks of use and the small litter of a place go. Purely visual: nothing here blocks the way.
import { rng, clamp, fbm } from '../../core/util.js';
import { MODELS } from '../../core/modelmeta.js';
import { bounds, pathGap } from '../../core/dress.js';
import { hit } from '../../core/setkit.js';

// Cells of decals.webp, in the order art/wear.py paints them.
export const DECALS = ['crack', 'crack2', 'stain', 'leak', 'soot', 'grime', 'scuff', 'oil', 'moss', 'spall', 'poster', 'manhole', 'drain', 'leaves', 'prints', 'tracks'];
// These only darken what lies beneath; the rest cover it.
export const COVER = new Set(['moss', 'spall', 'poster', 'manhole', 'drain', 'leaves']);

const nameOf = s => (Array.isArray(s) ? s[0] : typeof s === 'string' ? (s[0] === '#' ? 'plaster' : s[0] === '=' ? 'paint' : s) : 'plaster');
const HARD = /concrete|concwall|asphalt|pavement|plaster|block|brick|stone|sandstone|cobble/;
const PLASTER = /^(plaster|plasterworn|yellowplaster|plasterdmg)$/;
const SOFTG = /dirt|mud|sand|tracks|redrock|burnt|forest/;
const GREEN = /grass|forest/;
const NONE = new Set(['limbo', 'void', 'sky', 'pool', 'saucer', 'nursery', 'stadium', 'ballroom']);
const WILD = /^(canyon|flats|cave|forest|mountain|zoo)$/, KEPT = /^(cabin|bath|banquet|living|studio|wharf)$/;
const URBAN = /^(nyc|ilium|dresden|suburb)$/;

/** The topmost surface under a point: { y, mat }. */
export function floorFinder(set, H = (x, z) => (set.ground ? set.ground(x, z) : 0)) {
  const slabs = set.boxes.filter(b => !b.ry && b.w * b.d > 1 && b.y < 3);
  const t = set.terrain;
  return (x, z) => {
    let y = -1e9, mat = null;
    if (set.shell) { y = 0; mat = nameOf(set.shell.floor); }
    else if (t) { y = H(x, z); const m = t.mask ? t.mask(x, z, y) : [0, 0]; mat = m[1] > 0.5 ? t.tex[2] || t.tex[0] : m[0] > 0.5 ? t.tex[1] || t.tex[0] : t.tex[0]; }
    for (const b of slabs) if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && b.y + b.h > y && b.y + b.h < (set.shell ? 0.3 : y > -1e8 ? y + 1.5 : 3)) { y = b.y + b.h; mat = nameOf(b.mat); }
    return mat ? { y, mat } : null;
  };
}

function area(set, reach = 45) {
  const [x0, z0, x1, z1] = set.bounds, s = set.anchors.start;
  if (set.indoor) return [x0, z0, x1, z1];
  const R = Math.min(Math.max(reach, (set.reach || 40) * 1.2), 90);
  return [Math.max(x0 - 6, s.x - R), Math.max(z0 - 6, s.z - R), Math.min(x1 + 6, s.x + R), Math.min(z1 + 6, s.z + R)];
}
const wet = set => set.fx.filter(f => f.kind === 'water');
const inWater = (W, x, y, z) => W.some(f => Math.abs(x - f.x) < f.w / 2 && Math.abs(z - f.z) < f.d / 2 && y < f.y + 0.05);

/** Upright faces that can take a mark: [{ o:[x,y,z], u:[x,z], n:[x,z], len, h, mat, side }]. */
export function walls(set, holes = []) {
  const out = [], sh = set.shell;
  if (sh) {
    const x0 = sh.x - sh.w / 2, x1 = sh.x + sh.w / 2, z0 = sh.z - sh.d / 2, z1 = sh.z + sh.d / 2, base = sh.wains ? (sh.wh || 1) + 0.05 : 0.16;
    const S = { n: [[x0, z0], [1, 0], [0, 1], sh.w], s: [[x1, z1], [-1, 0], [0, -1], sh.w], w: [[x0, z1], [0, -1], [1, 0], sh.d], e: [[x1, z0], [0, 1], [-1, 0], sh.d] };
    for (const k in S) {
      if (sh.open.includes(k)) continue; const [o, u, n, len] = S[k];
      const spec = sh.wall && typeof sh.wall === 'object' && !Array.isArray(sh.wall) ? sh.wall[k] : sh.wall;
      out.push({ o, u, n, len, y0: 0, base, top: sh.h - (sh.trim && !sh.beams ? 0.2 : 0.05), mat: nameOf(spec), side: k, holes: holes.filter(h => h.side === k) });
    }
  }
  for (const b of set.boxes) {
    if (b.ry || b.h < 1.2 || b.y > 1) continue; const mat = nameOf(b.mat); if (mat === 'paint') continue;
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, y0 = Math.max(b.y, 0);
    const F = [['f', [x0, z1], [1, 0], [0, 1], b.w], ['b', [x1, z0], [-1, 0], [0, -1], b.w], ['r', [x1, z1], [0, -1], [1, 0], b.d], ['l', [x0, z0], [0, 1], [-1, 0], b.d]];
    for (const [k, o, u, n, len] of F) if (len > 1.5 && !(b.skip || '').includes(k)) out.push({ o, u, n, len, y0, base: y0 + 0.05, top: b.y + b.h - 0.05, mat, side: null, holes: [], box: b });
  }
  return out;
}

/**
 * Returns [{ k, x, y, z, w, h, ry, flat, a, side, flip }]. Flat marks lie on the ground turned by ry; upright ones face (sin ry, cos ry).
 */
export function placeDecals(set, { age = 0.5, holes = [], H, density = 1, snow = 0 } = {}) {
  if (NONE.has(set.name) || KEPT.test(set.name) || set.noBody || age <= 0.05) return [];
  const wild = WILD.test(set.name), urban = URBAN.test(set.name) || /^river:(dresden67|station)$/.test(set.id); let posters = 0, drains = 0;
  const r = rng(set.id + 'decals'), out = [], floor = floorFinder(set, H), W = wet(set);
  const taken = set.items.filter(i => !i.tree && i.m !== 'rug' && i.m !== 'litter' && i.m !== 'papers').map(bounds);
  for (const s of set.signs) taken.push([s.x - s.w / 2, s.y - s.h / 2, s.z - s.w / 2, s.x + s.w / 2, s.y + s.h / 2, s.z + s.w / 2]);
  const rugs = set.items.filter(i => i.m === 'rug').map(i => { const s = i.s ?? 1, w = 3 * (Array.isArray(s) ? s[0] : s), d = 2 * (Array.isArray(s) ? s[2] : s), e = Math.max(w, d) / 2; return [i.x - e, i.z - e, i.x + e, i.z + e]; });
  const blocked = (x0, y0, z0, x1, y1, z1) => taken.some(b => b[0] < x1 && b[3] > x0 && b[1] < y1 && b[4] > y0 && b[2] < z1 && b[5] > z0);
  const k = clamp(age, 0, 1), strength = 0.35 + 0.65 * k;

  // ---- walls
  for (const Wl of walls(set, holes)) {
    const at = (t, off = 0) => [Wl.o[0] + Wl.u[0] * t + Wl.n[0] * off, Wl.o[1] + Wl.u[1] * t + Wl.n[1] * off];
    const ry = Math.atan2(Wl.n[0], Wl.n[1]), span = Wl.top - Wl.base; if (span < 0.6) continue;
    const [mx, mz] = at(Wl.len / 2, 0.5);
    if (Wl.box) { const [x0, z0, x1, z1] = set.bounds, [fx, fz] = at(Wl.len / 2, 1.5); if (wild || mx < x0 - 8 || mx > x1 + 8 || mz < z0 - 8 || mz > z1 + 8) continue;
      if (set.indoor && (fx < x0 - 1.5 || fx > x1 + 1.5 || fz < z0 - 1.5 || fz > z1 + 1.5)) continue;
      if (set.boxes.some(b => b !== Wl.box && !b.ry && Math.abs(mx - b.x) < b.w / 2 && Math.abs(mz - b.z) < b.d / 2 && b.y < 1 && b.y + b.h > 1)) continue; }
    const along = h => (h.x - Wl.o[0]) * Wl.u[0] + (h.z - Wl.o[1]) * Wl.u[1];
    const free = (t, y, w, h, solidCheck = true) => {
      if (t - w / 2 < 0.05 || t + w / 2 > Wl.len - 0.05) return false;
      if (Wl.holes.some(o => Math.abs(along(o) - t) < (o.w + w) / 2 + 0.08 && o.y0 < y + h / 2 + 0.08 && o.y1 > y - h / 2 - 0.08)) return false;
      if (!solidCheck) return true;
      const [ax, az] = at(t - w / 2, 0.01), [bx, bz] = at(t + w / 2, 0.25);
      return !blocked(Math.min(ax, bx), y - h / 2, Math.min(az, bz), Math.max(ax, bx), y + h / 2, Math.max(az, bz));
    };
    const put = (kind, t, y, w, h, a, check = true) => { if (!free(t, y, w, h, check)) return false; const [x, z] = at(t); out.push({ k: kind, x, y, z, w, h, ry, a: a * strength, side: Wl.side, box: Wl.box, flip: r() < 0.5 }); return true; };
    const hard = HARD.test(Wl.mat), wood = /board|plank|wood|panel|siding/.test(Wl.mat), paper = /floral|damask|stripe/.test(Wl.mat);
    if (/wool|cloth|velvet|tiles|marble/.test(Wl.mat) && k < 0.6) continue;
    // water runs down from sills
    for (const h of Wl.holes) if (h.y0 - Wl.base > 0.5 && k > 0.4 && (hard || wood)) { const hh = Math.min(1.4, h.y0 - Wl.base - 0.05); put('leak', along(h), h.y0 - hh / 2 - 0.1, h.w * 1.1, hh, 0.7, false); }
    const n = Math.round(Wl.len * (0.15 + 0.6 * k) * density * (set.indoor ? 0.7 : 0.5));
    for (let i = 0; i < n; i++) {
      const t = r.range(0.5, Wl.len - 0.5), pick = r();
      if (pick < 0.3) { const w = r.range(1.5, 3), h = Math.min(span, r.range(0.6, 1.1)); if (Wl.base - Wl.y0 < 0.3) put('grime', t, Wl.y0 + h / 2, w, h, 0.8, false); }
      else if (pick < 0.5 && (hard || (wood && k > 0.7)) && k > 0.45) { const w = r.range(0.8, 1.8), h = Math.min(span, r.range(1.2, 2.4)); put('leak', t, Wl.top - h / 2, w, h, 0.75); }
      else if (pick < 0.68) { if (hard && k > 0.3) { const s = Math.min(span, r.range(0.8, 1.8)); put(r() < 0.5 ? 'crack' : 'crack2', t, r.range(Wl.base + s / 2, Wl.top - s / 2), s, s, 0.9); } else if (paper || wood) { const s = Math.min(span, r.range(0.6, 1.2)); if (k > 0.3) put('stain', t, Wl.top - s / 2 - r() * 0.3, s, s, 0.6); } }
      else if (pick < 0.8) { const s = Math.min(span, r.range(0.8, 1.6)); if (k > 0.3) put('stain', t, r.range(Wl.base + s / 2, Wl.top - s / 2), s, s, paper ? 0.5 : 0.7); }
      else if (pick < 0.88) { if (PLASTER.test(Wl.mat) && k > 0.55) { const s = Math.min(span, r.range(0.6, 1.2)); put('spall', t, r.range(Wl.base + s / 2, Math.min(Wl.top - s / 2, Wl.base + 1.6)), s, s, 1.4); } else if (!set.indoor && hard) put('moss', t, Wl.y0 + 0.4, 1.4, 0.9, 0.8); }
      else if (pick < 0.93) { if (k > 0.6 && (hard || wood) && /factory|barn|shed|mess|camp|locker|boxcar|ilium|stockyard/.test(set.name) && span > 1.8 && posters < 2 && put('poster', t, Wl.y0 + 1.6, 0.5, 0.65, 1.2)) posters++; }
      else if (Wl.base - Wl.y0 < 0.3 && set.indoor) put('scuff', t, Wl.y0 + 0.45, 0.9, 0.5, 0.5);
    }
  }
  // soot over every hearth
  for (const it of set.items) if ((it.m === 'hearthplace' || it.m === 'fireplace') && set.shell) {
    const s = it.s || 1, top = MODELS[it.m].b[4] * s, h = Math.min(1.2, set.shell.h - top - 0.2); if (h < 0.5) continue;
    for (const Wl of walls(set, holes)) {
      if (!Wl.side || Wl.n[0] * Math.sin(it.ry) + Wl.n[1] * Math.cos(it.ry) < 0.9) continue;
      const gap = (it.x - Wl.o[0]) * Wl.n[0] + (it.z - Wl.o[1]) * Wl.n[1]; if (gap > 1.2) continue;
      out.push({ k: 'soot', x: it.x - Wl.n[0] * gap, y: top + h / 2, z: it.z - Wl.n[1] * gap, w: 1.3 * s, h, ry: it.ry, a: 0.5, side: Wl.side, flip: false });
    }
  }

  // ---- floors and ground
  const A = area(set), size = (A[2] - A[0]) * (A[3] - A[1]);
  const n = Math.round(clamp(size * (set.indoor ? 0.1 : 0.012), 3, set.indoor ? 16 : 50) * (0.4 + 0.8 * k) * density);
  const flat = (kind, x, z, w, h, a, ry = r() * 6.28) => {
    const f = floor(x, z); if (!f || inWater(W, x, f.y, z)) return;
    const e = Math.max(w, h) * 0.4;
    for (const [dx, dz] of [[e, 0], [-e, 0], [0, e], [0, -e]]) { const g = floor(x + dx, z + dz); if (!g || Math.abs(g.y - f.y) > (set.terrain ? 0.5 : 0.03)) return; }
    if (rugs.some(q => x > q[0] - e && x < q[2] + e && z > q[1] - e && z < q[3] + e)) return;
    out.push({ k: kind, x, y: f.y, z, w, h, ry, flat: true, a: a * strength, flip: r() < 0.5 });
  };
  for (let i = 0; i < n; i++) {
    const x = r.range(A[0], A[2]), z = r.range(A[1], A[3]), f = floor(x, z); if (!f) continue; const m = f.mat, p = r();
    if (set.indoor) {
      if (/straw|dirt|rock/.test(m) || wild) continue;
      if (/carpet/.test(m)) { if (p < 0.4 && k > 0.4) flat('stain', x, z, 1.2, 1.2, 0.4); continue; }
      if (/concrete/.test(m)) { if (p < 0.35) flat(r() < 0.5 ? 'crack' : 'crack2', x, z, 2.2, 2.2, 0.7); else if (p < 0.6) flat('oil', x, z, 1.6, 1.6, 0.6); else if (p < 0.7) { if (drains++ < 1) flat('drain', x, z, 0.7, 0.7, 1.2); } else if (p < 0.8) flat('prints', x, z, 1.6, 2.4, 0.4); else flat('stain', x, z, 2, 2, 0.6); }
      else if (p < 0.6) flat('scuff', x, z, 1.1, 1.1, 0.45); else if (k > 0.4) flat('stain', x, z, 1.3, 1.3, 0.45);
    } else if (snow > 0.3 || /snow/.test(m)) { if (p < 0.3 && !/asphalt/.test(m)) flat('prints', x, z, 2, 3.2, 0.45); else if (p < 0.7 && /camp|field|march|railyard/.test(set.name)) flat('tracks', x, z, 3, 7, 0.4, r.range(-0.3, 0.3)); }
    else if (/asphalt/.test(m)) { if (p < 0.3) flat('crack2', x, z, 2.6, 2.6, 0.6); else if (p < 0.42) flat('crack', x, z, 2.2, 3, 0.55); else if (p < 0.7) flat('oil', x, z, 1.8, 2.2, 0.6); else if (p < 0.82) { if (urban) flat('manhole', x, z, 0.9, 0.9, 2); } else flat('tracks', x, z, 3, 8, 0.35, 0); }
    else if (wild) { if (SOFTG.test(m) && p < 0.3) flat('prints', x, z, 2, 3.2, 0.5); }
    else if (/concrete|pavement|brickroad|sandstone/.test(m)) { if (p < 0.45) flat(r() < 0.5 ? 'crack' : 'crack2', x, z, 2, 2, 0.8); else if (p < 0.7) flat('stain', x, z, 2, 2, 0.6); else if (p < 0.8) flat('oil', x, z, 1.4, 1.4, 0.5); else if (p < 0.9) flat('leaves', x, z, 2, 2, 1.5); else if (urban) flat('drain', x, z, 0.8, 0.8, 1.5, 0); }
    else if (/cobble/.test(m)) { if (p < 0.5) flat('stain', x, z, 2.5, 2.5, 0.6); else if (p < 0.75) flat('leaves', x, z, 2.2, 2.2, 1.5); else if (p < 0.85) flat('drain', x, z, 0.9, 0.9, 1.5, 0); }
    else if (SOFTG.test(m)) { if (p < 0.25) flat('prints', x, z, 2, 3.2, 0.5); else if (p > 0.5 && p < 0.65 && /field|stockyard|camp|ruins|flats/.test(set.name)) flat('tracks', x, z, 3.2, 8, 0.55, r.range(-0.4, 0.4)); else if (p < 0.85 && /forest|dirt/.test(m)) flat('leaves', x, z, 2.5, 2.5, 1.4); }
    else if (GREEN.test(m)) { if (p < 0.4 && set.id !== 'field:golf') flat('leaves', x, z, 2.4, 2.4, 1.3); }
    else if (/rubble|debris|gravel/.test(m)) { if (p < 0.2 && set.id !== 'field:garden') flat('oil', x, z, 3, 3, 0.4); else if (p < 0.6 && /rubble|debris/.test(m)) flat('crack2', x, z, 3, 3, 0.6); }
  }
  for (const d of out) d.a = Math.min(1, d.a);
  return out;
}

// ------------------------------------------------------------------ litter
const INDOOR_BITS = { workshop: ['shaving', 'shaving', 'chip'], factory: ['grit', 'scrap', 'paper'], barn: ['grit', 'straw', 'scrap'], shed: ['straw', 'scrap', 'paper'], 'inn:stable': ['straw', 'straw', 'straw'],
  infirmary: ['scrap', 'paper'], boxcar: ['straw', 'grit'], locker: ['grit', 'scrap'], mess: ['scrap', 'grit'], cottage: ['chip', 'straw'], newsroom: ['paper', 'paper'], bookshop: ['paper'], study: ['paper'], rumpus: ['paper'] };

function bitsFor(set, m, snow) {
  if (set.indoor) return INDOOR_BITS[set.id] || INDOOR_BITS[set.name] || null;
  if (snow > 0.3 || /snow/.test(m)) return /asphalt/.test(m) ? null : /forest/.test(set.name) ? ['twig', 'cone', 'twig'] : set.name === 'camp' ? ['scrap', 'twig', 'clod'] : set.id === 'mountain' ? ['scrap', 'twig'] : ['twig', 'clod'];
  if (/asphalt/.test(m)) return set.name === 'nyc' || set.name === 'ilium' || set.variant === 'alley' ? ['paper', 'grit', 'leaf'] : ['grit'];
  if (/pavement|concrete|cobble|brickroad|sandstone/.test(m)) return !URBAN.test(set.name) && set.id !== 'river:station' ? null : set.name === 'dresden' ? ['leaf', 'grit', 'leaf'] : ['leaf', 'grit', 'paper'];
  if (/rubble|debris|burnt/.test(m)) return ['brick', 'shard', 'shard', 'scrap', 'stone'];
  if (/moonrock/.test(m) || set.name === 'zoo') return ['shard', 'stone', 'crystal'];
  if (/gravel/.test(m)) return set.name === 'railyard' ? ['stone', 'stone', 'stone', 'scrap'] : ['pebble'];
  if (/forest/.test(m)) return ['twig', 'leaf', 'stone', 'cone'];
  if (/drygrass|sand|redrock/.test(m)) return ['stone', 'stone', 'pebble', 'twig'];
  if (/grass/.test(m)) return set.id === 'field:golf' ? null : ['tuft', 'leaf', 'pebble', 'twig', 'tuft'];
  if (/mud|dirt|tracks/.test(m)) return ['stone', 'pebble', 'clod', 'twig', ...(set.name === 'stockyard' ? ['straw', 'straw'] : [])];
  return ['stone', 'pebble'];
}

/** Small things strewn over the ground in drifts: [{ k, x, y, z, s, ry, mat }]. */
export function placeClutter(set, { H, density = 1, snow = 0 } = {}) {
  if (NONE.has(set.name) || set.noBody || density <= 0) return [];
  const r = rng(set.id + 'clutter'), floor = floorFinder(set, H), W = wet(set), out = [];
  const A = set.shell ? [set.shell.x - set.shell.w / 2 + 0.1, set.shell.z - set.shell.d / 2 + 0.1, set.shell.x + set.shell.w / 2 - 0.1, set.shell.z + set.shell.d / 2 - 0.1] : area(set, 32);
  if (!set.indoor) { const s = set.anchors.start, R = clamp(set.reach || 40, 30, 70); A[0] = Math.max(A[0], s.x - R); A[1] = Math.max(A[1], s.z - R); A[2] = Math.min(A[2], s.x + R); A[3] = Math.min(A[3], s.z + R); }
  if (set.indoor && !INDOOR_BITS[set.id] && !INDOOR_BITS[set.name]) return out;
  const size = (A[2] - A[0]) * (A[3] - A[1]);
  const tidy = /newsroom|bookshop|study|rumpus|mess|cottage|infirmary/.test(set.name);
  const n = Math.round((set.indoor ? Math.min(tidy ? 8 : 90, size * (tidy ? 0.15 : 0.6)) : Math.min(snow > 0.3 ? 350 : 800, size * (snow > 0.3 ? 0.1 : 0.28))) * density);
  const marks = Object.values(set.anchors), discs = (set.custom || []).filter(c => c.type === 'disc' || c.type === 'cyl');
  const avoid = set.grass?.[3];
  for (let i = 0; i < n * 3 && out.length < n; i++) {
    let x = r.range(A[0], A[2]), z = r.range(A[1], A[3]);
    if (set.indoor && r() < 0.6) { // litter collects along walls
      const e = r() * 0.7; const side = r.int(0, 3); if (side === 0) x = A[0] + e; else if (side === 1) x = A[2] - e; else if (side === 2) z = A[1] + e; else z = A[3] - e;
    }
    if (!set.indoor && fbm(x * 0.12 + 3.1, z * 0.12) < -0.12 + r() * 0.2) continue;
    const f = floor(x, z); if (!f || inWater(W, x, f.y, z)) continue;
    const kinds = bitsFor(set, f.mat, snow); if (!kinds) continue;
    if (discs.some(c => Math.hypot(x - (c.x || 0), z - (c.z || 0)) < c.r + 0.5)) continue;
    if (!set.indoor && set.cols.some(c => Math.abs(c.x - x) < 30 && Math.abs(c.z - z) < 30 && hit(c, x, z, 0.1))) continue;
    let k = r.pick(kinds);
    if (k === 'tuft' && avoid?.(x, z)) k = 'pebble';
    if (/asphalt/.test(f.mat) && r() < 0.8) continue;
    if (!set.indoor && /pavement|concrete|cobble|brickroad/.test(f.mat) && r() < 0.75) continue;
    if (k === 'paper' && !set.indoor && r() < 0.6) continue;
    if (k === 'twig' && snow > 0.3 && (r() < 0.5 || pathGap(set, x, z) < 1.5)) continue;
    if (marks.some(a => Math.abs(a.x - x) < 0.6 && Math.abs(a.z - z) < 0.6)) continue;
    if (!set.indoor && (k === 'brick' || k === 'stone') && pathGap(set, x, z) < 1) k = 'pebble';
    out.push({ k, x, y: f.y, z, s: r.range(0.6, 1.5), ry: r() * 6.283, v: r(), mat: f.mat });
  }
  return out;
}
