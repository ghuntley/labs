// Reads the shape of a mesh so that its surfaces can carry relief.
// For every vertex it finds the distance to the nearest outer edges, how sharply the
// surface curves, and how deep relief may be cut before it would pierce the solid.
// Pure arithmetic over typed arrays: no rendering here.

import { panelsAlong } from './surfaces.js';

export const FAR = 1000; // no edge this way

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const at3 = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];

// parts: [{ pos, nrm, uv, idx, want, seam, lumpy }] in one shared space. Parts with want=false only
// count as neighbours. Returns, for each wanted part, { src, idx, clip, form }:
// src[i] is the original vertex behind output vertex i,
// clip holds distances in metres to four outer edges,
// form holds curvature along u and v (1/m), the deepest safe relief (m) and which edges may be cut through (bits 0-3; 16 marks a chamfer, 32 a curved sheet).
// On a broad flat face of a part with `seam` [width, height], bit 64 is set and the first two
// numbers hold the position across the face counted in panels.
export function analyse(parts, { ground = true, reach = 0.4 } = {}) {
  let size = 0;
  for (const p of parts) for (let i = 0; i < p.pos.length; i++) size = Math.max(size, Math.abs(p.pos[i]));
  const q = 1 / Math.max(1e-4, size * 4e-5);
  const weld = new Map(), W = [];
  const T = []; // triangles
  parts.forEach((p, pi) => {
    const n = p.pos.length / 3, id = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2], k = `${Math.round(x * q)},${Math.round(y * q)},${Math.round(z * q)}`;
      let w = weld.get(k); if (w === undefined) { w = W.length; weld.set(k, w); W.push([x, y, z]); }
      id[i] = w;
    }
    for (let i = 0; i < p.idx.length; i += 3) {
      const v = [p.idx[i], p.idx[i + 1], p.idx[i + 2]], w = v.map(j => id[j]);
      const a = W[w[0]], b = W[w[1]], c = W[w[2]], cr = cross(sub(b, a), sub(c, a)), area = len(cr) / 2;
      const t = { i: T.length, pi, v, w, area, n: norm(cr), c: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], nb: [-1, -1, -1], dead: area < 1e-10 || w[0] === w[1] || w[1] === w[2] || w[0] === w[2] };
      if (!t.dead) {
        const vn = v.map(j => norm(at3(p.nrm, j)));
        t.vn = vn; t.smooth = dot(vn[0], vn[1]) < 0.99995 || dot(vn[1], vn[2]) < 0.99995 || dot(vn[0], vn[2]) < 0.99995;
        const uv = v.map(j => [p.uv[j * 2], p.uv[j * 2 + 1]]); t.uv = uv;
        // world directions of increasing u and v, in metres per unit
        const e1 = sub(b, a), e2 = sub(c, a), s1 = uv[1][0] - uv[0][0], t1 = uv[1][1] - uv[0][1], s2 = uv[2][0] - uv[0][0], t2 = uv[2][1] - uv[0][1];
        const det = s1 * t2 - s2 * t1;
        if (Math.abs(det) > 1e-12) {
          t.U = [0, 1, 2].map(k => (e1[k] * t2 - e2[k] * t1) / det); t.V = [0, 1, 2].map(k => (e2[k] * s1 - e1[k] * s2) / det);
        }
      }
      T.push(t);
    }
  });
  const E = new Map(), key = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  for (const t of T) if (!t.dead) for (let k = 0; k < 3; k++) {
    const e = key(t.w[k], t.w[(k + 1) % 3]), o = E.get(e);
    if (o === undefined) E.set(e, t.i * 4 + k);
    else if (o >= 0) { const u = T[o >> 2]; u.nb[o & 3] = t.i; t.nb[k] = u.i; E.set(e, -1); }
  }

  // A flat facet inside a curved sheet belongs to that sheet.
  for (let pass = 0; pass < 2; pass++) for (const t of T) if (!t.dead && !t.smooth && t.nb.filter(j => j >= 0 && T[j].smooth && T[j].pi === t.pi && smoothAcross(t, T[j])).length >= 2) t.smooth = true;
  // On something mostly rounded, such as a rock, the odd flat facet is treated as part of the round.
  const share = parts.map(() => [0, 0]);
  for (const t of T) if (!t.dead) { share[t.pi][1] += t.area; if (t.smooth) share[t.pi][0] += t.area; }
  const lumpy = share.map(([s, a], i) => !!parts[i].lumpy && a > 0 && s / a > 0.5);
  for (const t of T) if (!t.dead && lumpy[t.pi] && !t.smooth && t.U) t.smooth = true;
  // Islands: flat faces, and smoothly curved sheets.
  const isl = new Int32Array(T.length).fill(-1), islands = [];
  const joined = (t, u) => t.pi === u.pi && (t.smooth || u.smooth ? t.smooth && u.smooth && smoothAcross(t, u) : dot(t.n, u.n) > 0.9995);
  function smoothAcross(t, u) {
    for (let k = 0; k < 3; k++) { const j = u.w.indexOf(t.w[k]); if (j >= 0 && dot(t.vn[k], u.vn[j]) < 0.97) return false; }
    return true;
  }
  for (const t of T) {
    if (t.dead || isl[t.i] >= 0) continue;
    const I = { i: islands.length, tris: [t], smooth: t.smooth, n: t.n, area: 0, pi: t.pi }; isl[t.i] = I.i; islands.push(I);
    for (let h = 0; h < I.tris.length; h++) {
      const a = I.tris[h]; I.area += a.area;
      for (const j of a.nb) if (j >= 0 && isl[j] < 0 && joined(a, T[j])) { isl[j] = I.i; I.tris.push(T[j]); }
    }
  }
  // Boundary of each island, and its narrowest width.
  for (const I of islands) {
    I.edges = []; let per = 0;
    for (const t of I.tris) for (let k = 0; k < 3; k++) {
      const j = t.nb[k]; if (j >= 0 && isl[j] === I.i) continue;
      const a = W[t.w[k]], b = W[t.w[(k + 1) % 3]], d = sub(b, a), l = len(d); per += l;
      I.edges.push({ t, k, a, b, l, dir: norm(d), o: j >= 0 ? T[j] : null });
    }
    I.width = per > 0 ? 2 * I.area / per : Infinity; // exact for a long strip, half a side for a square
  }
  // How far a face runs away from one of its edges.
  const run = (I, e) => { const inward = cross(e.dir, e.o.n); let m = 0; for (const t of I.tris) for (const w of t.w) m = Math.max(m, Math.abs(dot(sub(W[w], e.a), inward))); return m; };
  const convex = e => e.o && dot(sub(e.o.c, e.a), e.t.n) < -1e-6 * (1 + e.l);
  const onGround = e => ground && e.a[1] < 0.03 && e.b[1] < 0.03;

  for (const I of islands) {
    if (I.smooth || !parts[I.pi].want) continue;
    I.lines = []; let thick = Infinity;
    for (const e of I.edges) {
      if (!e.o || !convex(e)) continue;
      const cs = dot(e.t.n, e.o.n); if (cs > 0.94) continue;
      const J = islands[isl[e.o.i]];
      let depth = run(J, e), out = 0, cut = cs < 0.5 && !onGround(e) && !J.smooth && J.pi === I.pi, chamfer = false;
      // a narrow strip leading on to a further face is a chamfer: measure to the corner it replaced
      if (!J.smooth && cs > 0.3 && depth < Math.max(0.12, I.width * 0.25) && depth < I.width) {
        let best = null;
        for (const f of J.edges) if (f.o && isl[f.o.i] !== I.i && convex(f) && Math.abs(dot(f.dir, e.dir)) > 0.98 && (!best || f.l > best.l)) best = f;
        if (best && dot(e.t.n, best.o.n) < 0.5) {
          const K = islands[isl[best.o.i]], inward = norm(cross(e.dir, e.t.n));
          out = Math.abs(dot(sub(best.a, e.a), inward)); chamfer = true;
          depth = run(K, best) + Math.abs(dot(sub(best.a, e.a), e.t.n));
          cut = false; // the chamfer strip itself would be left hanging
          J.chamfer = I;
        }
      }
      thick = Math.min(thick, depth);
      const inward = norm(cross(e.t.n, e.dir)); // inside lies to the left of a counter-clockwise edge
      I.lines.push({ n: inward, d: dot(inward, e.a), a: e.a, b: e.b, l: e.l, cut, out, chamfer });
    }
    I.thick = thick;
  }

  // Merge collinear pieces of one edge.
  for (const I of islands) {
    if (!I.lines) continue;
    const M = [];
    for (const L of I.lines.sort((a, b) => b.l - a.l)) {
      const m = M.find(m => dot(m.n, L.n) > 0.999 && Math.abs(m.d - L.d) < 2 / q + 1e-3);
      if (m) { m.segs.push(L); m.l += L.l; m.cut &&= L.cut; } else M.push({ ...L, segs: [L] });
    }
    // an edge only partly outer (the rest meets a neighbour) must not be cut through
    for (const m of M) {
      if (!m.cut) continue;
      for (const e of I.edges) {
        if (Math.abs(dot(m.n, e.a) - m.d) < 2 / q + 1e-3 && Math.abs(dot(m.n, e.b) - m.d) < 2 / q + 1e-3 && !m.segs.some(s => s.a === e.a && s.b === e.b)) { m.cut = false; break; }
      }
      // On a notched outline, cut only where nothing of the same face lies just beyond.
      if (m.cut && !whole(I, m)) m.cut = m.l > 0.15 && m.segs.every(s => [0.1, 0.5, 0.9].every(f => [0.04, 0.15, 0.3].every(o => !covers(I, [0, 1, 2].map(k => s.a[k] + (s.b[k] - s.a[k]) * f - m.n[k] * o)))));
    }
    I.lines = M;
  }

  function covers(I, p) {
    return I.tris.some(t => [0, 1, 2].every(k => { const a = W[t.w[k]], b = W[t.w[(k + 1) % 3]]; return dot(cross(sub(b, a), sub(p, a)), t.n) >= 0; }));
  }
  const segDist = (p, s) => { const d = sub(s.b, s.a), t = Math.max(0, Math.min(1, dot(sub(p, s.a), d) / (s.l * s.l))); return len([p[0] - s.a[0] - d[0] * t, p[1] - s.a[1] - d[1] * t, p[2] - s.a[2] - d[2] * t]); };

  const out = parts.map(p => (p.want ? { src: [], idx: [], clip: [], form: [], seen: new Map() } : null));
  const emit = (O, v, clip, form, tag) => {
    const k = v + ':' + tag; let i = O.seen.get(k);
    if (i === undefined) { i = O.src.length; O.seen.set(k, i); O.src.push(v); O.clip.push(clip[0], clip[1], clip[2], clip[3]); O.form.push(form[0], form[1], form[2], form[3]); }
    O.idx.push(i);
  };
  const NONE = [FAR, FAR, FAR, FAR];

  // Curvature of smooth sheets, gathered per welded vertex.
  const curv = new Map();
  for (const t of T) {
    if (t.dead || !t.smooth || !t.U || !parts[t.pi].want) continue;
    const U = norm(t.U), V = norm(cross(t.n, U)); const M = [0, 0, 0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3, e = sub(W[t.w[j]], W[t.w[k]]), dn = sub(t.vn[j], t.vn[k]);
      const x = dot(e, U), y = dot(e, V), dx = dot(dn, U), dy = dot(dn, V);
      M[0] += x * x; M[1] += x * y; M[2] += y * y; M[3] += x * dx; M[4] += y * dy;
    }
    for (const w of t.w) {
      const k = isl[t.i] * 4194304 + w; let c = curv.get(k); if (!c) curv.set(k, c = [0, 0, 0, 0, 0]);
      for (let i = 0; i < 5; i++) c[i] += M[i];
    }
  }
  // Solve each vertex's bend along u and v, then even it out with its neighbours.
  let bend = new Map();
  for (const [k, c] of curv) {
    const ku = c[0] > 1e-10 ? c[3] / c[0] : 0, kv = c[2] > 1e-10 ? c[4] / c[2] : 0;
    bend.set(k, [Math.max(0, Math.min(50, ku)), Math.max(0, Math.min(50, kv))]);
  }
  for (let pass = 0; pass < 4; pass++) {
    const acc = new Map();
    for (const t of T) {
      if (t.dead || !t.smooth || !t.U || !parts[t.pi].want) continue;
      const ks = t.w.map(w => isl[t.i] * 4194304 + w);
      for (const a of ks) { let s = acc.get(a); if (!s) acc.set(a, s = [0, 0, 0]); for (const b of ks) { const v = bend.get(b); s[0] += v[0]; s[1] += v[1]; s[2]++; } }
    }
    bend = new Map([...acc].map(([k, s]) => [k, [s[0] / s[2], s[1] / s[2]]]));
  }
  // Lumpy sheets such as rock are held near their overall bend, or the carved outline grows spikes.
  const mean = new Map();
  for (const [k, v] of bend) { const i = Math.floor(k / 4194304), s = mean.get(i) || [0, 0, 0]; s[0] += v[0]; s[1] += v[1]; s[2]++; mean.set(i, s); }
  // the bend of each rounded part as a whole, for facets that have none of their own
  const whole_ = parts.map(() => [0, 0]);
  for (const [i, s] of mean) { const w = whole_[islands[i].pi]; w[0] += (s[0] + s[1]) / 2; w[1] += s[2]; }
  for (const [k, v] of bend) {
    const I = islands[Math.floor(k / 4194304)], s = mean.get(I.i), mu = s[0] / s[2], mv = s[1] / s[2];
    if (lumpy[I.pi] && Math.min(mu, mv) > 0.25 * Math.max(mu, mv)) { const m = (mu + mv) / 2; bend.set(k, [0, 1].map(i => Math.min(m * 1.4, Math.max(m * 0.75, (v[i] + m) / 2)))); }
  }
  const rounded = parts.map((_, i) => { let both = 0, all = 0; for (const [j, s] of mean) if (islands[j].pi === i) { all += s[2]; if (Math.min(s[0], s[1]) > 0.25 * Math.max(s[0], s[1])) both += s[2]; } return lumpy[i] && both > all * 0.5 ? whole_[i][0] / Math.max(1, whole_[i][1]) : 0; });

  for (const t of T) {
    const O = out[t.pi]; if (!O) continue;
    if (t.dead || !t.U) { for (const v of t.v) emit(O, v, NONE, [0, 0, 0, 0], 'x'); continue; }
    const I = islands[isl[t.i]];
    if (I.smooth) {
      for (let k = 0; k < 3; k++) {
        let [ku, kv] = bend.get(I.i * 4194304 + t.w[k]) || [0, 0];
        const m = rounded[t.pi];
        if (m) { ku = Math.min(m * 1.6, Math.max(m * 0.7, ku)); kv = Math.min(m * 1.6, Math.max(m * 0.7, kv)); }
        const kmax = Math.max(ku, kv, 1e-3);
        emit(O, t.v[k], NONE, [ku, kv, Math.min(reach, 0.15 / kmax), 32], 's');
      }
      continue;
    }
    if (I.chamfer && I.width < 0.15) { for (const v of t.v) emit(O, v, [0, FAR, FAR, FAR], [0, 0, 0, 16], 'c'); continue; }
    const deep = Math.max(0, Math.min(reach, I.thick * 0.3, I.width * 0.25));
    let L = I.lines, tag = 'i' + I.i;
    if (L.length > 4 || L.some(m => !whole(I, m))) {
      // keep the four edges nearest this triangle
      const Q = [t.c, ...t.w.map(w => W[w]), ...t.w.map((w, k) => W[w].map((x, i) => (x + W[t.w[(k + 1) % 3]][i]) / 2))];
      const near = m => { let d = Infinity; for (const s of m.segs) for (const p of Q) d = Math.min(d, segDist(p, s)); return d + (m.cut ? 0 : 0.05); };
      L = L.filter(m => dot(m.n, t.c) - m.d > 0 && t.w.every(w => dot(m.n, W[w]) - m.d > -0.01)).map(m => [m, near(m)]).filter(x => x[1] < 0.5).sort((a, b) => a[1] - b[1]).slice(0, 4).map(x => x[0]);
      tag = 't' + t.i;
    }
    let mask = 0; L.forEach((m, i) => { if (m.cut) mask |= 1 << i; });
    const seam = parts[t.pi].seam;
    if (seam && I.grid === undefined) {
      I.grid = null;
      if (I.width > Math.min(seam[0], seam[1]) * 0.6) {
        const U = norm(t.U), V = norm(cross(t.n, U)), lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
        for (const q of I.tris) for (const w of q.w) [U, V].forEach((ax, i) => { const d = dot(ax, W[w]); lo[i] = Math.min(lo[i], d); hi[i] = Math.max(hi[i], d); });
        const ext = [hi[0] - lo[0], hi[1] - lo[1]], n = ext.map((l, i) => panelsAlong(l, seam[i]));
        // only faces that fill their outline, such as walls, decks and hull plates
        if (n[0] && n[1] && I.area > ext[0] * ext[1] * 0.8) I.grid = { ax: [U, V], lo, k: [n[0] / ext[0], n[1] / ext[1]] };
      }
    }
    const G = I.grid; if (G) mask |= 64;
    for (let k = 0; k < 3; k++) {
      const clip = [FAR, FAR, FAR, FAR];
      L.forEach((m, i) => { clip[i] = Math.max(0, dot(m.n, W[t.w[k]]) - m.d); });
      emit(O, t.v[k], clip, G ? [(dot(G.ax[0], W[t.w[k]]) - G.lo[0]) * G.k[0], (dot(G.ax[1], W[t.w[k]]) - G.lo[1]) * G.k[1], deep, mask] : [0, 0, deep, mask], tag);
    }
  }
  // whether an edge line bounds the whole face
  function whole(I, m) {
    if (m.whole === undefined) m.whole = I.tris.every(t => dot(m.n, t.c) - m.d > -1e-3);
    return m.whole;
  }
  return out.map(O => O && { src: Uint32Array.from(O.src), idx: O.src.length > 65535 ? Uint32Array.from(O.idx) : Uint16Array.from(O.idx), clip: Float32Array.from(O.clip), form: Float32Array.from(O.form) });
}

// A box centred on the origin with its edges chamfered by b. `open[f][i]` says whether edge i of
// face f (+u, -u, +v, -v) stands free to be carved. Faces run +x, -x, +y, -y, +z, -z.
export const FACES = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
export const along = (ax, h) => Math.abs(ax[0]) * h[0] + Math.abs(ax[1]) * h[1] + Math.abs(ax[2]) * h[2];

export function chamferBox(w, h, d, b, tile, off = [0, 0], open = null, seam = null) {
  const H = [w / 2, h / 2, d / 2], pos = [], nrm = [], uv = [], idx = [], clip = [], form = [];
  const vert = (p, n, t, c, f) => { pos.push(...p); nrm.push(...n); uv.push(...t); clip.push(...c); form.push(...f); return pos.length / 3 - 1; };
  const quad = (a, c, e, f) => idx.push(a, c, e, a, e, f);
  const P = (n, u, v, x, y, z) => [0, 1, 2].map(k => n[k] * z + u[k] * x + v[k] * y);
  FACES.forEach(([n, u, v], f) => {
    const hu = along(u, H), hv = along(v, H), hn = along(n, H), o = open ? open[f] : [1, 1, 1, 1];
    // floors and ceilings take square slabs
    const nu = seam ? panelsAlong(hu * 2, seam[0]) : 0, nv = seam ? panelsAlong(hv * 2, n[1] ? seam[0] : seam[1]) : 0, grid = nu && nv;
    const mask = o.reduce((m, x, i) => m | (x ? 1 << i : 0), grid ? 64 : 0), deep = Math.min(0.4, hn * 0.6, Math.min(hu, hv) * 0.5);
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const x = i * (hu - b), y = j * (hv - b);
      const c = [hu - b - x, hu - b + x, hv - b - y, hv - b + y];
      return vert(P(n, u, v, x, y, hn), n, [x / tile + off[0], y / tile + off[1]], c, grid ? [(x + hu) / (2 * hu) * nu, (y + hv) / (2 * hv) * nv, deep, mask] : [0, 0, deep, mask]);
    });
    quad(...q);
    if (b <= 0) return;
    // the strips toward +u and +v belong to this face, so each of the twelve edges is made once
    for (const [s, t] of [[u, v], [v, u]]) {
      const hs = along(s, H), ht = along(t, H), m = norm([0, 1, 2].map(k => n[k] + s[k])), C = [0, FAR, FAR, FAR], F = [0, 0, 0, 16];
      const a = [P(n, s, t, hs - b, -(ht - b), hn), P(n, s, t, hs, -(ht - b), hn - b), P(n, s, t, hs, ht - b, hn - b), P(n, s, t, hs - b, ht - b, hn)];
      const ids = a.map((p, i) => vert(p, m, [(i === 1 || i === 2 ? b * 1.4 : 0) / tile, (i > 1 ? 2 * ht : 0) / tile], C, F));
      if (dot(cross(s, t), n) > 0) quad(ids[0], ids[1], ids[2], ids[3]); else quad(ids[3], ids[2], ids[1], ids[0]);
    }
  });
  if (b > 0) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const m = norm([x, y, z]), C = [0, FAR, FAR, FAR], F = [0, 0, 0, 16];
    const a = vert([x * H[0], y * (H[1] - b), z * (H[2] - b)], m, [0, 0], C, F), c = vert([x * (H[0] - b), y * H[1], z * (H[2] - b)], m, [0, 0], C, F), e = vert([x * (H[0] - b), y * (H[1] - b), z * H[2]], m, [0, 0], C, F);
    if (x * y * z > 0) idx.push(a, c, e); else idx.push(a, e, c);
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), idx: Uint16Array.from(idx), clip: Float32Array.from(clip), form: Float32Array.from(form) };
}
