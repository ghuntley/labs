// Builds courses in R^n out of convex bodies. Planning happens on a lattice:
// ground cells of T.cellU and hidden stops T.stopU apart.
import { T } from './tuning.js';
import { body, Space } from './space.js';
import { Nav, centre } from './nav.js';
import { rng, hash } from './util.js';

const G = T.cellU, S = T.stopU;

export class Builder {
  constructor(n) {
    this.n = n; this.m = n - 2;
    this.items = []; // lattice-space records
    this.hazards = []; this.donuts = []; this.zones = []; this.snacks = []; this.lessons = [];
  }
  zero() { return new Array(this.m).fill(0); }
  // rect: [i, j, w, h]; at: stops; ext: {axisIndex: [lo, hi]} absolute ranges
  add(kind, rect, at, ext = {}, tag = {}) {
    const lo = at.slice(), hi = at.slice();
    for (const a in ext) { lo[a] = ext[a][0]; hi[a] = ext[a][1]; }
    const it = { kind, rect: rect.slice(), lo, hi, id: this.items.length, ...tag };
    this.items.push(it);
    return it;
  }
  ground(rect, at, ext, tag) { return this.add('ground', rect, at, ext, tag); }
  wall(rect, at, ext, tag) { return this.add('wall', rect, at, ext, tag); }

  clash(rect, lo, hi, ignore = [], margin = 1) {
    for (const o of this.items) {
      if (o.kind !== 'ground' || ignore.includes(o)) continue;
      let sep = false;
      for (let a = 0; a < this.m; a++) if (lo[a] > o.hi[a] || o.lo[a] > hi[a]) { sep = true; break; }
      if (sep) continue;
      const r = o.rect;
      if (rect[0] - margin < r[0] + r[2] && o.rect[0] - margin < rect[0] + rect[2] && rect[1] - margin < r[1] + r[3] && r[1] - margin < rect[1] + rect[3]) return true;
    }
    return false;
  }
  point(i, j, at) { return [centre(i), centre(j), ...at.map(v => v * S)]; }

  bodies() {
    const n = this.n;
    return this.items.map((it, idx) => {
      const [i, j, w, h] = it.rect, lo = [0, 0], hi = [0, 0];
      for (let a = 0; a < this.m; a++) { lo.push(it.lo[a] * S); hi.push(it.hi[a] * S); }
      const spans = [];
      for (let a = 0; a < this.m; a++) if (it.hi[a] > it.lo[a]) spans.push(a + 2);
      const inset = it.kind === 'wall' ? 0.08 : 0;
      return body(n, i * G + inset, j * G + inset, (i + w) * G - inset, (j + h) * G - inset, lo, hi, {
        kind: it.kind, r: it.kind === 'wall' ? 0.45 : (it.r ?? 0.8),
        extra: { idx, role: it.role || 'room', spans, axis: it.axis ?? -1, secret: !!it.secret, seed: hash(idx, i, j, w) },
      });
    });
  }
}

export function generate(spec) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const r = rng(hash(spec.seed, attempt, spec.n));
    const B = new Builder(spec.n);
    if (spec.build) spec.build(B, r);
    else if (!layout(B, spec, r, attempt)) continue;
    const lvl = finish(B, spec, r);
    if (lvl) return lvl;
    if (spec.build) throw new Error('authored level is not solvable: ' + spec.name);
  }
  if (!spec.fallback) return generate({ ...spec, pieces: ['room', 'gate', 'room'], fallback: true, arena: 14 });
  throw new Error('could not build level ' + spec.name);
}

// Maps a chamber's local frame (u along its length, v across) onto ground cells.
function frameAt(o, L, W) {
  const f = {
    o, L, W, i: 0, j: 0,
    // world rect of local rect
    rect(u, v, l, w) {
      switch (o) {
        case 0: return [f.i + u, f.j + v, l, w];
        case 1: return [f.i + v, f.j + u, w, l];
        case 2: return [f.i + L - u - l, f.j + W - v - w, l, w];
        default: return [f.i + W - v - w, f.j + L - u - l, w, l];
      }
    },
    get size() { return o % 2 ? [W, L] : [L, W]; },
  };
  return f;
}
const range = (a, b) => [Math.min(a, b), Math.max(a, b)];

// ---- chamber templates, in local coordinates with hidden offsets ----
// Each returns { L, W, parts:[{kind, r:[u,v,l,w], ext:{axis:[d0,d1]}, role, axis}], entry, exit (local rects),
//   out:{axis:delta}, spans:[axes] }. `ext` ranges are relative to the arrival coordinate; `dir(a)` picks a sign.
function template(kind, axes, r, spec, dir) {
  const parts = [];
  const g = (rc, ext = {}, role = 'room', axis = -1) => parts.push({ kind: 'ground', r: rc, ext, role, axis });
  const w = (rc, ext = {}, axis = -1) => parts.push({ kind: 'wall', r: rc, ext, role: 'wall', axis });
  const [smin, smax] = spec.room ?? [5, 7];
  if (kind === 'room') {
    const L = r.int(smin, smax + 1), W = r.int(smin, smax);
    g([0, 0, L, W]);
    return { L, W, parts, entry: [0, 0, L, W], exit: [0, 0, L, W], out: {}, spans: [] };
  }
  if (kind === 'gate') {
    // A wall right across the chamber that exists only in the arrival slice.
    const a = axes[0], s = dir(a, 1), A = r.int(3, 4), Z = r.int(3, 4), W = r.int(4, 5);
    const both = { [a]: range(0, s) };
    let gapW = 1;
    if (r.chance(spec.open ?? 0.5)) {
      g([0, 0, A + 1 + Z, W], both, 'deep', a);
      w([A, 0, 1, W], {}, a);
    } else {
      // a chasm, bridged one slice over
      gapW = r.int(2, 3);
      g([0, 0, A, W]); g([A + gapW, 0, Z, W]);
      const v1 = r.int(0, W - 2), v2 = r.int(0, W - 2), v0 = Math.min(v1, v2), vw = Math.abs(v1 - v2) + 2;
      g([A - 2, v1, 2, 2], both, 'shaft', a); g([A + gapW, v2, 2, 2], both, 'shaft', a);
      g([A - 2, v0, 4 + gapW, vw], { [a]: [s, s] }, 'bridge', a);
    }
    return { L: A + gapW + Z, W, parts, entry: [0, 0, A, W], exit: [A + gapW, 0, Z, W], out: {}, spans: [a], need: [a] };
  }
  if (kind === 'plaza' || kind === 'vault') {
    // Deep in one or two axes. Every dividing wall has a window on one of them.
    const n = axes.length, sl = spec.tight ? 2 : 3, W = r.int(5, 6);
    const ext = {}, out = {};
    for (const a of axes) { const depth = n > 1 ? r.int(1, 2) : 2; ext[a] = range(0, dir(a, depth) * depth); }
    const cur = {}; for (const a of axes) cur[a] = 0;
    const walls = kind === 'vault' ? [...axes, axes[0]] : axes;
    const L = (walls.length + 1) * sl + walls.length;
    g([0, 0, L, W], ext, 'deep', axes[0]);
    walls.forEach((a, i) => {
      const [l, h] = ext[a], opts = [];
      for (let v = l; v <= h; v++) if (v !== cur[a]) opts.push(v);
      // In a vault the last wall sends you home along the first axis.
      const v = kind === 'vault' && i === walls.length - 1 && cur[a] !== 0 ? 0 : r.pick(opts);
      const u = (i + 1) * sl + i, rest = { ...ext }; delete rest[a];
      if (v > l) w([u, 0, 1, W], { ...rest, [a]: [l, v - 1] }, a);
      if (v < h) w([u, 0, 1, W], { ...rest, [a]: [v + 1, h] }, a);
      if (W >= 5 && r.chance(0.7)) { const cw = r.int(2, W - 3 < 2 ? 2 : W - 3); w([u, r.chance(0.5) ? 0 : W - cw, 1, cw], { ...rest, [a]: [v, v] }, a); }
      cur[a] = v;
    });
    for (const a of axes) if (cur[a]) out[a] = cur[a];
    return { L, W, parts, entry: [0, 0, sl, W], exit: [L - sl, 0, sl, W], out, spans: axes.slice(), need: axes.slice() };
  }
  throw new Error(kind);
}

function layout(B, spec, r, attempt) {
  const m = B.m, R = (spec.arena ?? 10) + (attempt >> 3), H = spec.reach ?? 3;
  // Courses trend east so that B lies somewhere off to the right of A, folding
  // back on themselves now and then.
  const RX = Math.round(R * (spec.stretch ?? 1.7)) + Math.max(0, m - 4) * 2, RY = R;
  const inArena = rc => rc[0] >= -8 - (attempt >> 3) && rc[1] >= -RY && rc[0] + rc[2] <= RX * 1.6 && rc[1] + rc[3] <= RY;
  const all = [...Array(m).keys()];
  let bag = [];
  const unused = new Set(spec.order ?? r.shuffle(all));
  const refill = () => { bag = r.shuffle(all); };
  // Next axis to exercise, avoiding some.
  const pickAxis = (avoid = []) => {
    for (const a of unused) if (!avoid.includes(a)) return a;
    if (!bag.length) refill();
    let a = bag.find(x => !avoid.includes(x));
    if (a === undefined) { refill(); a = bag.find(x => !avoid.includes(x)); }
    if (a === undefined) a = r.pick(all);
    bag = bag.filter(x => x !== a);
    return a;
  };

  const at = B.zero();
  const dirFrom = base => (a, len) => {
    const v = base[a];
    if (v + len > H && v - len < -H) return v > 0 ? -1 : 1;
    if (v + len > H) return -1; if (v - len < -H) return 1;
    return r.chance(0.5 + v * 0.15) ? -1 : 1;
  };

  // Instantiate a template at frame f arriving at coordinate `arr`.
  const place = (tp, f, arr) => tp.parts.map(p => {
    const ext = {};
    for (const a in p.ext) ext[a] = [arr[a] + p.ext[a][0], arr[a] + p.ext[a][1]];
    return { kind: p.kind, rect: f.rect(...p.r), ext, role: p.role, axis: p.axis >= 0 ? p.axis + 2 : -1 };
  });
  const bounds = (q, arr) => { const lo = arr.slice(), hi = arr.slice(); for (const a in q.ext) [lo[a], hi[a]] = q.ext[a]; return [lo, hi]; };
  const clear = (qs, arr, ignore) => qs.every(q => {
    if (q.kind !== 'ground') return true;
    const [lo, hi] = bounds(q, arr);
    return inArena(q.rect) && !B.clash(q.rect, lo, hi, ignore, 2);
  });
  const commit = (tp, f, arr, kind) => {
    const items = place(tp, f, arr).map(q => B.add(q.kind, q.rect, arr, q.ext, { role: q.role, axis: q.axis, r: q.role === 'shaft' ? 0.7 : undefined }));
    const out = arr.slice(); for (const a in tp.out) out[a] += tp.out[a];
    for (const a of tp.need ?? []) unused.delete(a);
    const ch = { kind, items, f, at: arr.slice(), out, entry: f.rect(...tp.entry), exit: f.rect(...tp.exit), spans: tp.spans, box: f.rect(0, 0, tp.L, tp.W) };
    if (kind !== 'room') B.zones.push(ch);
    return ch;
  };

  // Plan the chambers.
  const kinds = spec.pieces ?? ['gate', 'room', 'plaza'];
  const chambers = [];
  {
    const tp = template('room', [], r, { ...spec, room: [5, 5] }, dirFrom(at));
    const f = frameAt(0, tp.L, tp.W); f.i = -4; f.j = r.int(-3, 0);
    const ch = commit(tp, f, at, 'room'); ch.items[0].role = 'start';
    ch.entryCell = [ch.box[0] + 1, ch.box[1] + (ch.box[3] >> 1)];
    chambers.push(ch);
    B.start = B.point(ch.entryCell[0], ch.entryCell[1], at);
  }

  // How well a new chamber sits beside the old one on screen.
  const overlapA = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
  let heading = r.range(-0.6, 0.6);
  const siteScore = (ch, bx) => {
    const dx = bx[0] + bx[2] / 2 - ch.box[0] - ch.box[2] / 2, dy = bx[1] + bx[3] / 2 - ch.box[1] - ch.box[3] / 2, l = Math.hypot(dx, dy) || 1;
    const hx = Math.cos(heading), hy = Math.sin(heading);
    let sc = (dx * hx + dy * hy) / l * 2 - overlapA(bx, ch.box) / Math.min(bx[2] * bx[3], ch.box[2] * ch.box[3]) * 5;
    sc -= Math.max(0, Math.abs(bx[1] + bx[3] / 2) - RY * 0.6) * 0.4;
    const prev = chambers[chambers.length - 2]; if (prev) sc -= overlapA(bx, prev.box) * 0.08;
    return sc + r() * 1.2;
  };
  const turn = () => { heading = Math.max(-1.9, Math.min(1.9, heading * 0.4 + r.range(-1.3, 1.3) * (spec.wind ?? 1))); };
  const cellsIn = (rc, pw = 2) => { const o = []; for (let i = rc[0]; i <= rc[0] + rc[2] - pw; i++) for (let j = rc[1]; j <= rc[1] + rc[3] - pw; j++) o.push([i, j]); return o; };

  function hopTo(ch, make, linkAxis) {
    const from = ch.out, a = linkAxis;
    if (ch.spans.includes(a)) return null; // never tunnel along a chamber's own depth
    const len = r.int(1, spec.hop ?? 2), s = dirFrom(from)(a, len);
    const hx = Math.cos(heading), hy = Math.sin(heading);
    const cands = cellsIn(ch.exit).map(c => {
      const dx = c[0] + 0.5 - ch.entryCell[0], dy = c[1] + 0.5 - ch.entryCell[1];
      return { c, s: Math.min(6, Math.hypot(dx, dy)) + (dx * hx + dy * hy) * 0.5 + r() * 2 };
    }).sort((x, y) => y.s - x.s).slice(0, 5);
    let best = null;
    for (const sg of [s, -s]) {
      if (Math.abs(from[a] + sg * len) > H + 1) continue;
      const to = from.slice(); to[a] += sg * len;
      const lo = from.slice(), hi = from.slice(); [lo[a], hi[a]] = range(from[a], to[a]);
      const tp = make(to, a, sg);
      if (!tp) continue;
      const lo2 = lo.slice(), hi2 = hi.slice(); if (sg > 0) hi2[a] -= 1; else lo2[a] += 1;
      for (const { c } of cands) {
        const pad = [c[0], c[1], 2, 2];
        if (B.clash(pad, lo, hi, ch.items, 1)) continue;
        for (let o = 0; o < 4; o++) {
          const f = frameAt(o, tp.L, tp.W), e = f.rect(...tp.entry);
          if (e[2] < 2 || e[3] < 2) continue;
          for (let t = 0; t < 4; t++) {
            // favour hanging the new chamber off one edge of the pad
            const ei = t === 0 ? 0 : t === 1 ? e[2] - 2 : r.int(0, e[2] - 2), ej = t < 2 ? r.int(0, e[3] - 2) : t === 2 ? 0 : e[3] - 2;
            f.i = pad[0] - (e[0] + ei); f.j = pad[1] - (e[1] + ej);
            const bx = f.rect(0, 0, tp.L, tp.W);
            if (!inArena(bx)) continue;
            const sc = siteScore(ch, bx) + (sg === s ? 0.5 : 0);
            if (best && sc <= best.sc) continue;
            const qs = place(tp, f, to);
            if (!clear(qs, to, [])) continue;
            // The shaft must not spear the new chamber anywhere but its arrival slice.
            if (qs.some(q => { if (q.kind !== 'ground') return false; const [l2, h2] = bounds(q, to); return !l2.some((v, k) => v > hi2[k] || h2[k] < lo2[k]); })) continue;
            const g = frameAt(o, tp.L, tp.W); g.i = f.i; g.j = f.j;
            best = { sc, tp, f: g, to, pad, ext: [lo[a], hi[a]] };
          }
        }
      }
      if (best) break;
    }
    if (!best) return null;
    B.ground(best.pad, from, { [a]: best.ext }, { role: 'shaft', axis: a + 2, r: 0.7 });
    unused.delete(a);
    return { tp: best.tp, f: best.f, to: best.to, cell: [best.pad[0], best.pad[1]] };
  }

  function walkTo(ch, make) {
    const from = ch.out, ex = ch.exit;
    const tp = make(from, -1, 0); if (!tp) return null;
    let best = null;
    for (let t = 0; t < 24; t++) {
      const o = t % 4, f = frameAt(o, tp.L, tp.W);
      // Only leave through an outer side of the chamber.
      const d = [[1, 0], [0, 1], [-1, 0], [0, -1]][o];
      const bx = ch.box;
      if ((o === 0 && ex[0] + ex[2] !== bx[0] + bx[2]) || (o === 2 && ex[0] !== bx[0]) || (o === 1 && ex[1] + ex[3] !== bx[1] + bx[3]) || (o === 3 && ex[1] !== bx[1])) continue;
      const len = r.int(2, 4), [fw, fh] = f.size;
      const across = o % 2 === 0 ? 1 : 0, ext0 = ex[across], extN = ex[across + 2], tN = across ? fh : fw;
      const off = r.int(ext0 - tN + 2, ext0 + extN - 2);
      const c0 = Math.max(ext0, off), c1 = Math.min(ext0 + extN, off + tN);
      if (c1 - c0 < 2) continue;
      const c = r.int(c0, c1 - 2);
      let neck, gap;
      if (o === 0) { f.i = ex[0] + ex[2] + len; f.j = off; neck = [f.i - len - 1, c, len + 2, 2]; gap = [f.i - len, c, len, 2]; }
      if (o === 2) { f.i = ex[0] - len - fw; f.j = off; neck = [ex[0] - len - 1, c, len + 2, 2]; gap = [ex[0] - len, c, len, 2]; }
      if (o === 1) { f.j = ex[1] + ex[3] + len; f.i = off; neck = [c, f.j - len - 1, 2, len + 2]; gap = [c, f.j - len, 2, len]; }
      if (o === 3) { f.j = ex[1] - len - fh; f.i = off; neck = [c, ex[1] - len - 1, 2, len + 2]; gap = [c, ex[1] - len, 2, len]; }
      const sc = siteScore(ch, f.rect(0, 0, tp.L, tp.W));
      if (best && sc <= best.sc) continue;
      const qs = place(tp, f, from);
      if (!clear(qs, from, []) || B.clash(gap, from, from, ch.items, 1)) continue;
      best = { sc, f, neck, cell: o === 0 ? [f.i, c] : o === 2 ? [f.i + fw - 1, c] : o === 1 ? [c, f.j] : [c, f.j + fh - 1] };
    }
    if (!best) return null;
    B.ground(best.neck, from, {}, { role: 'hall', r: 0.5 });
    return { tp, f: best.f, to: from.slice(), cell: best.cell };
  }

  const total = spec.length ?? 4;
  let guard = 0;
  while ((chambers.length < total || unused.size) && guard++ < 40) {
    const ch = chambers[chambers.length - 1];
    let kind = kinds[(chambers.length - 1) % kinds.length];
    if (spec.mix) kind = r.pick(kinds);
    const last = chambers.length === total - 1 && unused.size <= 1;
    if (last) kind = 'room';
    const viaWalk = kind !== 'room' ? r.chance(spec.walk ?? 0.35) : (ch.kind !== 'room' && r.chance(0.5)) || r.chance((spec.walk ?? 0.35) * 0.5);
    const link = pickAxis(ch.spans);
    const make = (to, la) => {
      const avoid = la >= 0 ? [la] : [];
      if (kind === 'room') return template('room', [], r, spec, dirFrom(to));
      const save = bag.slice();
      const a1 = pickAxis(avoid);
      let axes = [a1];
      if (kind !== 'gate' && m - avoid.length >= 2 && (unused.size > 1 || r.chance(0.6)) && spec.deep !== 1) {
        const un = [...unused].filter(x => x !== a1 && !avoid.includes(x));
        const a2 = un.length ? un[0] : r.pick(all.filter(x => x !== a1 && !avoid.includes(x)));
        axes = [a1, a2];
      }
      bag = save;
      return template(kind, axes, r, spec, dirFrom(to));
    };
    let res = viaWalk || ch.spans.includes(link) ? walkTo(ch, make) : null;
    if (!res) res = hopTo(ch, make, link);
    if (!res) for (const a of r.shuffle(all)) { if (a !== link && (res = hopTo(ch, make, a))) break; }
    if (!res && kind !== 'room') { kind = 'room'; res = hopTo(ch, make, link) ?? walkTo(ch, make); }
    if (!res) return false;
    const nc = commit(res.tp, res.f, res.to, kind);
    nc.entryCell = res.cell;
    chambers.push(nc); turn();
  }
  if (unused.size) return false;

  let end = chambers[chambers.length - 1];
  if (end.kind !== 'room') {
    const make = to => template('room', [], r, spec, dirFrom(to));
    const res = walkTo(end, make) ?? hopTo(end, make, pickAxis(end.spans));
    if (res) { end = commit(res.tp, res.f, res.to, 'room'); end.entryCell = res.cell; chambers.push(end); }
  }
  const rc = end.exit;
  let best = null, bs = -1e9;
  for (const [i, j] of cellsIn(rc, 1)) {
    const edge = Math.min(i - rc[0], rc[0] + rc[2] - 1 - i, j - rc[1], rc[1] + rc[3] - 1 - j);
    const sc = Math.hypot(i - end.entryCell[0] - 0.5, j - end.entryCell[1] - 0.5) + Math.min(edge, 1) * 2;
    if (sc > bs) { bs = sc; best = [i, j]; }
  }
  B.goal = B.point(best[0], best[1], end.out);
  if (end.kind === 'room') end.items[0].role = 'goal';

  // Golden donuts hide in pockets one or two slices off the route.
  const want = spec.donuts ?? 3;
  for (const h of r.shuffle(chambers.slice(0, -1))) {
    if (B.donuts.length >= want) break;
    if (h.kind !== 'room' || h === chambers[0] && chambers.length > 3) continue;
    for (let t = 0; t < 14; t++) {
      const a = r.int(0, m - 1), s = r.sign(), len = r.int(1, 2), hr = h.box;
      const p = [hr[0] + r.int(0, hr[2] - 2), hr[1] + r.int(0, hr[3] - 2), 2, 2];
      const to = h.at.slice(); to[a] += s * len;
      const lo = h.at.slice(), hi = h.at.slice(); [lo[a], hi[a]] = range(h.at[a], to[a]);
      if (B.clash(p, lo, hi, h.items, 1)) continue;
      const di = r.int(0, 1), dj = r.int(0, 1), pk = [p[0] - di, p[1] - dj, 3, 3];
      if (!inArena(pk) || B.clash(pk, to, to, [], 1)) continue;
      B.ground(p, h.at, { [a]: [lo[a], hi[a]] }, { role: 'shaft', axis: a + 2, secret: true, r: 0.7 });
      B.ground(pk, to, {}, { role: 'nook' });
      B.donuts.push(B.point(di ? pk[0] : pk[0] + 2, dj ? pk[1] : pk[1] + 2, to));
      break;
    }
  }
  return true;
}

function finish(B, spec, r) {
  const n = B.n, space = new Space(n, B.bodies());
  let nav;
  try { nav = new Nav(space, B.goal); } catch { return null; }
  const s = nav.nearest(B.start);
  if (s < 0 || nav.goal < 0 || nav.field.dist[s] === Infinity) return null;
  const path = nav.path(s);
  // Every axis has to matter: freeze any one and B is out of reach.
  const used = new Array(n).fill(0);
  for (let i = 1; i < path.length; i++) used[nav.stepAxis(path[i - 1], path[i])[0]]++;
  if (!spec.lax) for (let k = 2; k < n; k++) {
    if (!used[k]) return null;
    if (nav.flow([nav.goal], a => a === k).dist[s] !== Infinity) return null;
  }
  const pts = path.map(v => nav.at(v));

  // Snacks: little runs along the way, never on top of A or B.
  const snacks = [];
  if (!B.snacks.length) for (let i = 2; i < pts.length - 2; i++) {
    const [k] = nav.stepAxis(path[i - 1], path[i]);
    if (k < 2 && i % 9 < 4 && nav.stepAxis(path[i], path[i + 1])[0] < 2) snacks.push(pts[i].slice());
  }
  for (const sn of B.snacks) snacks.push(sn);

  const reach = v => v >= 0 && nav.field.dist[v] < Infinity;
  const donuts = B.donuts.filter(d => reach(nav.nearest(d)));
  // Top up with the reachable spots furthest off the beaten track.
  const wantD = spec.build ? 0 : spec.donuts ?? 3;
  if (donuts.length < wantD) {
    const off = nav.flow(path);
    const taken = donuts.map(d => nav.nearest(d));
    while (donuts.length < wantD) {
      let best = -1, bs = 0;
      const near = taken.length ? nav.flow(taken) : null;
      for (let v = 0; v < nav.count; v++) {
        if (!reach(v)) continue;
        const sc = Math.min(off.dist[v], 16) + (near ? Math.min(near.dist[v], 30) * 0.5 : 0) + r() * 3;
        if (off.dist[v] >= 4 && sc > bs) { bs = sc; best = v; }
      }
      if (best < 0) break;
      taken.push(best); donuts.push(nav.at(best));
    }
  }

  // Buzzkills guard the middle of the route.
  const hazards = B.hazards.slice();
  const want = spec.hazards ?? 0;
  const spots = [];
  for (let i = 8; i < pts.length - 6; i++) spots.push(i);
  let guard = 0;
  const chosen = [];
  const minGap = Math.max(5, Math.floor(spots.length / (want + 1) * 0.7));
  while (hazards.length < want && spots.length && guard++ < 200) {
    const i = r.pick(spots);
    if (chosen.some(c => Math.abs(c - i) < minGap)) continue;
    const h = makeHazard(nav, path, pts, i, r, spec);
    if (h) { hazards.push(h); chosen.push(i); }
  }

  // Par: a brisk walk plus time to think at each change of axis.
  let shifts = 0, changes = 0, prev = -1;
  for (let i = 1; i < path.length; i++) { const [k] = nav.stepAxis(path[i - 1], path[i]); if (k >= 2) { shifts++; if (k !== prev) changes++; } prev = k; }
  const walkU = (path.length - 1 - shifts) * G;
  const par = spec.par ?? Math.round((walkU / T.walkU * 1.5 + shifts * 0.5 + changes * (spec.think ?? 2.2) + 5 + hazards.length * 1.2) / 5) * 5;

  return { spec, n, name: spec.name, space, nav, start: B.start.slice(), goal: B.goal.slice(), path, pts, snacks, donuts, hazards, par, used, shifts, changes, zones: B.zones, items: B.items, lessons: B.lessons };
}

function makeHazard(nav, path, pts, i, r, spec) {
  const p = pts[i], n = nav.n;
  const [k] = nav.stepAxis(path[i - 1], path[i]);
  const speed = (spec.hazardSpeed ?? 1) * r.range(0.85, 1.15);
  const sl = nav.slices.get(nav.hiddenOf(p).join(','));
  const ci = nav.pos[path[i] * n], cj = nav.pos[path[i] * n + 1];
  const reach = (di, dj) => { let c = 0; while (c < 4 && nav.node(ci + di * (c + 1), cj + dj * (c + 1), sl) >= 0) c++; return c; };
  const base = { c: p.slice(), phase: r() * 6.283, r: 1.05, rh: 2.6, kind: 'slide', u: new Array(n).fill(0), v: new Array(n).fill(0) };
  const types = spec.hazardKinds ?? ['sweep', 'loom', 'orbit'];
  let type = r.pick(types);
  if (k >= 2) type = 'loom';
  if (type === 'loom') {
    // Bobs in and out of this slice along a hidden axis.
    let a = k >= 2 ? k : -1;
    if (a < 0) {
      const opts = []; for (let q = 2; q < n; q++) opts.push(q);
      // prefer an axis that is live here
      const liveAx = opts.filter(q => nav.space.hi[q] > nav.space.lo[q]);
      a = r.pick(liveAx.length ? liveAx : opts);
    }
    base.kind = 'loom'; base.u[a] = S * 1.25; base.rh = 3.0; base.r = 1.5;
    base.w = 1.5 * speed; base.axis = a;
    return base;
  }
  // Sweep across the direction of travel.
  const across = k === 0 ? 1 : 0;
  const pos = across === 0 ? reach(1, 0) : reach(0, 1), neg = across === 0 ? reach(-1, 0) : reach(0, -1);
  if (type === 'orbit') {
    const a = 2 + r.int(0, n - 3);
    const span = Math.min(pos, neg);
    if (span >= 1) {
      base.kind = 'orbit'; base.u[across] = Math.min(2, span) * G; base.v[a] = S * 0.9; base.w = 1.3 * speed; base.r = 1.25; base.rh = 3.0; base.axis = a;
      return base;
    }
  }
  if (pos + neg < 2) {
    // A corridor: patrol along it instead.
    const fw = k === 0 ? [reach(1, 0), reach(-1, 0)] : [reach(0, 1), reach(0, -1)];
    if (fw[0] + fw[1] < 3) return null;
    base.c[k] += (fw[0] - fw[1]) / 2 * G; base.u[k] = (fw[0] + fw[1]) / 2 * G; base.w = 4.2 * speed / (base.u[k] + 1.5); base.axis = k;
    return base;
  }
  base.c[across] += (pos - neg) / 2 * G; base.u[across] = (pos + neg) / 2 * G + 0.6;
  base.w = 5.0 * speed / (base.u[across] + 1.5); base.axis = across;
  return base;
}

// Where a buzzkill is at time t.
export function hazardAt(h, t, out) {
  const a = t * h.w + h.phase, s = Math.sin(a), c = Math.cos(a);
  for (let k = 0; k < h.c.length; k++) out[k] = h.c[k] + h.u[k] * s + h.v[k] * c;
  return out;
}
