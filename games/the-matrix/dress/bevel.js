// Automatic chamfering of hard convex edges on arbitrary triangle meshes. Pure.
// Input and output: {pos, nor, uv, col, colSize, idx} as flat arrays.

// Each flat region is pulled in from its sharp convex edges; strips bridge the gaps and small
// fans close the corners. Returns null when the mesh is unsuitable or has nothing to bevel.
export function chamfer(src, o = {}) {
  const width = o.width ?? 0.005, cosSharp = Math.cos((o.angle ?? 40) * Math.PI / 180);
  const P = src.pos, nv = P.length / 3, I = src.idx || Array.from({ length: nv }, (_, i) => i);
  const nt = Math.floor(I.length / 3);
  if (nt < 2 || nt > (o.maxTris ?? 6000)) return null;

  // bounds and weld
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv * 3; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); if (!(size > 0)) return null;
  const q = 1 / Math.max(size * 1e-5, 1e-6);
  const weld = new Int32Array(nv), map = new Map(), V = [];
  for (let i = 0; i < nv; i++) {
    const k = Math.round(P[i * 3] * q) + ',' + Math.round(P[i * 3 + 1] * q) + ',' + Math.round(P[i * 3 + 2] * q);
    let w = map.get(k); if (w === undefined) { w = V.length; map.set(k, w); V.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); }
    weld[i] = w;
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  const T = [];
  for (let t = 0; t < nt; t++) {
    const c = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]], w = c.map(i => weld[i]);
    if (w[0] === w[1] || w[1] === w[2] || w[0] === w[2]) continue;
    const n = cross(sub(V[w[1]], V[w[0]]), sub(V[w[2]], V[w[0]])), l = Math.hypot(...n);
    if (l < 1e-12) continue;
    T.push({ c, w, n: [n[0] / l, n[1] / l, n[2] / l], area: l / 2, r: -1 });
  }
  const NV = V.length, ek = (a, b) => (a < b ? a * NV + b : b * NV + a);
  const E = new Map();
  T.forEach((t, ti) => { for (let k = 0; k < 3; k++) { const a = t.w[k], b = t.w[(k + 1) % 3], key = ek(a, b); let e = E.get(key); if (!e) E.set(key, e = { a, b, t: [], bad: false }); else if (e.t.length > 1 || e.a === a) e.bad = true; e.t.push(ti); } });
  let bad = 0; for (const e of E.values()) if (e.bad) bad++;
  if (bad > E.size * 0.05) return null;

  // classify edges
  const other = (t, e) => t.w.find(w => w !== e.a && w !== e.b);
  let sharp = 0;
  for (const e of E.values()) {
    e.kind = 0; // 0 open, 1 flat, 2 smooth, 3 sharp convex, 4 sharp concave
    if (e.t.length !== 2 || e.bad) continue;
    const A = T[e.t[0]], B = T[e.t[1]], d = dot(A.n, B.n);
    if (d > 0.9995) e.kind = 1;
    else if (d > cosSharp) e.kind = 2;
    else { const convex = dot(sub(V[other(B, e)], V[e.a]), A.n) < 0; e.kind = convex ? 3 : 4; if (convex) sharp++; }
  }
  if (!sharp) return null;

  // regions: flat groups
  const R = [];
  for (let i = 0; i < T.length; i++) {
    if (T[i].r >= 0) continue;
    const reg = { id: R.length, t: [i], n: T[i].n, area: 0, per: 0 }; R.push(reg); T[i].r = reg.id;
    for (let h = 0; h < reg.t.length; h++) {
      const t = T[reg.t[h]]; reg.area += t.area;
      for (let k = 0; k < 3; k++) {
        const a = t.w[k], b = t.w[(k + 1) % 3], e = E.get(ek(a, b));
        if (e.kind === 1) { const u = e.t[0] === reg.t[h] ? e.t[1] : e.t[0]; if (T[u].r < 0 && dot(T[u].n, reg.n) > 0.999) { T[u].r = reg.id; reg.t.push(u); } }
        else reg.per += Math.hypot(...sub(V[a], V[b]));
      }
    }
    // never eat more than a share of a thin region
    reg.w = Math.min(width, 0.6 * reg.area / Math.max(reg.per, 1e-6));
  }

  // per region, per vertex: constraints from boundary edges
  // cons[r] : Map v -> [{dir (inward), sharp, along}]
  for (const reg of R) reg.cons = new Map();
  for (const e of E.values()) {
    if (e.kind === 1 && T[e.t[0]].r === T[e.t[1]].r) continue;
    if (e.kind === 3) e.w = Math.min(R[T[e.t[0]].r].w, R[T[e.t[1]].r].w);
  }
  // one width per connected run keeps strips even
  for (const t of T) {
    const reg = R[t.r];
    for (let k = 0; k < 3; k++) {
      const a = t.w[k], b = t.w[(k + 1) % 3], e = E.get(ek(a, b));
      if (e.kind === 1 && T[e.t[0]].r === T[e.t[1]].r) continue;
      const along = norm(sub(V[b], V[a])), inward = cross(t.n, along);
      for (const [v, s] of [[a, 1], [b, -1]]) {
        let c = reg.cons.get(v); if (!c) reg.cons.set(v, c = []);
        c.push({ inward, along: [along[0] * s, along[1] * s, along[2] * s], e, w: e.kind === 3 ? e.w : 0 });
      }
    }
  }
  for (const reg of R) {
    reg.moved = new Map();
    for (const [v, cs] of reg.cons) {
      const S = cs.filter(c => c.w > 0); if (!S.length) continue;
      let d;
      if (S.length === 1) {
        const s = S[0], f = cs.find(c => c !== s);
        if (f) {
          // slide along the neighbouring free edge
          const k = dot(f.along, s.inward);
          if (k < 0.3) continue;
          const L = Math.hypot(...sub(V[f.e.a], V[f.e.b])), m = Math.min(s.w / k, L * 0.4);
          d = f.along.map(x => x * m);
        } else d = s.inward.map(x => x * s.w);
      } else {
        const [s, u] = S, k = dot(s.inward, u.inward);
        if (k > 0.999) d = s.inward.map(x => x * s.w);
        else if (k < -0.95) continue;
        else {
          // solve d.s = s.w, d.u = u.w
          const det = 1 - k * k, A = (s.w - k * u.w) / det, B = (u.w - k * s.w) / det;
          d = [0, 1, 2].map(i => s.inward[i] * A + u.inward[i] * B);
          const l = Math.hypot(...d), cap = 2.5 * Math.max(s.w, u.w); if (l > cap) d = d.map(x => x * cap / l);
        }
      }
      reg.moved.set(v, [V[v][0] + d[0], V[v][1] + d[1], V[v][2] + d[2]]);
    }
  }
  // Vertices shared across a non-sharp edge must agree, or a crack opens.
  for (let pass = 0; pass < 2; pass++) for (const e of E.values()) {
    if (e.t.length !== 2 || e.kind === 3 || e.bad) continue;
    const A = R[T[e.t[0]].r], B = R[T[e.t[1]].r]; if (A === B) continue;
    for (const v of [e.a, e.b]) {
      const a = A.moved.get(v), b = B.moved.get(v);
      if (a && !b) B.moved.set(v, a); else if (b && !a) A.moved.set(v, b);
      else if (a && b && a !== b) { const m = [0, 1, 2].map(i => (a[i] + b[i]) / 2); A.moved.set(v, m); B.moved.set(v, m); }
    }
  }
  // Drop displacement that would flip a triangle.
  for (const reg of R) for (const ti of reg.t) {
    const t = T[ti], p = t.w.map(v => reg.moved.get(v) || V[v]);
    const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
    if (dot(n, t.n) <= 0) return null;
  }

  // ------------------------------------------------------------ emit
  const cs = src.col ? src.colSize || 3 : 0;
  const out = { pos: [], nor: [], uv: src.uv ? [] : null, col: src.col ? [] : null, colSize: cs, idx: [] };
  const emit = (p, n, uv, col) => { out.pos.push(p[0], p[1], p[2]); out.nor.push(n[0], n[1], n[2]); if (out.uv) out.uv.push(uv[0], uv[1]); if (cs) for (let i = 0; i < cs; i++) out.col.push(col[i]); return out.pos.length / 3 - 1; };
  const uvOf = i => (src.uv ? [src.uv[i * 2], src.uv[i * 2 + 1]] : [0, 0]);
  const colOf = i => (cs ? Array.from({ length: cs }, (_, k) => src.col[i * cs + k]) : null);
  const norOf = (i, t) => (src.nor ? [src.nor[i * 3], src.nor[i * 3 + 1], src.nor[i * 3 + 2]] : t.n);
  // uv at a moved point, extrapolated through the triangle
  const uvAt = (t, p) => {
    if (!src.uv) return [0, 0];
    const a = V[t.w[0]], e1 = sub(V[t.w[1]], a), e2 = sub(V[t.w[2]], a), d = sub(p, a);
    const d11 = dot(e1, e1), d12 = dot(e1, e2), d22 = dot(e2, e2), d1 = dot(d, e1), d2 = dot(d, e2), det = d11 * d22 - d12 * d12 || 1;
    const u = (d22 * d1 - d12 * d2) / det, v = (d11 * d2 - d12 * d1) / det, A = uvOf(t.c[0]), B = uvOf(t.c[1]), C = uvOf(t.c[2]);
    return [A[0] + (B[0] - A[0]) * u + (C[0] - A[0]) * v, A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * v];
  };
  const corner = new Map(); // region*NV+v -> {p, n, uv, col}
  const reuse = new Map();
  for (const t of T) {
    const reg = R[t.r];
    for (let k = 0; k < 3; k++) {
      const v = t.w[k], i = t.c[k], mv = reg.moved.get(v), p = mv || V[v];
      const key = reg.id * (nv + 1) + i;
      let id = reuse.get(key);
      const n = norOf(i, t);
      if (id === undefined || !corner.has(reg.id * NV + v)) {
        const uv = mv ? uvAt(t, p) : uvOf(i), col = colOf(i);
        if (id === undefined) { id = emit(p, n, uv, col); reuse.set(key, id); }
        if (!corner.has(reg.id * NV + v)) corner.set(reg.id * NV + v, { p, n, uv, col, moved: !!mv });
      }
      out.idx.push(id);
    }
  }
  const tri = (a, b, c, ref) => {
    const g = i => [out.pos[i * 3], out.pos[i * 3 + 1], out.pos[i * 3 + 2]], A = g(a), n = cross(sub(g(b), A), sub(g(c), A));
    if (Math.hypot(...n) < 1e-12) return;
    if (dot(n, ref) < 0) out.idx.push(a, c, b); else out.idx.push(a, b, c);
  };
  const touched = new Map();
  for (const e of E.values()) {
    if (e.kind !== 3) continue;
    const ra = T[e.t[0]].r, rb = T[e.t[1]].r;
    const C = [corner.get(ra * NV + e.a), corner.get(ra * NV + e.b), corner.get(rb * NV + e.b), corner.get(rb * NV + e.a)];
    const ref = norm([0, 1, 2].map(i => R[ra].n[i] + R[rb].n[i]));
    // carry the first side's mapping across the strip
    const ids = C.map((c, i) => emit(c.p, o.hard ? ref : c.n, i < 2 ? c.uv : uvAt(T[e.t[0]], [0, 1, 2].map(k => V[i === 2 ? e.b : e.a][k] * 2 - C[i === 2 ? 1 : 0].p[k])), c.col));
    tri(ids[0], ids[1], ids[2], ref); tri(ids[0], ids[2], ids[3], ref);
    for (const v of [e.a, e.b]) { let s = touched.get(v); if (!s) touched.set(v, s = new Set()); s.add(ra); s.add(rb); }
  }
  // corners
  const around = new Map();
  for (const t of T) for (const v of t.w) if (touched.has(v)) { let s = around.get(v); if (!s) around.set(v, s = new Set()); s.add(t.r); }
  for (const [v, regs] of around) {
    const pts = [];
    for (const r of regs) { const c = corner.get(r * NV + v); if (c && !pts.some(p => Math.hypot(...sub(p.p, c.p)) < 1e-7)) pts.push(c); }
    if (pts.length < 3) continue;
    const ctr = [0, 1, 2].map(i => pts.reduce((s, p) => s + p.p[i], 0) / pts.length);
    const ref = norm([0, 1, 2].map(i => pts.reduce((s, p) => s + p.n[i], 0)));
    const X = norm(sub(pts[0].p, ctr)), Y = cross(ref, X);
    pts.sort((a, b) => Math.atan2(dot(sub(a.p, ctr), Y), dot(sub(a.p, ctr), X)) - Math.atan2(dot(sub(b.p, ctr), Y), dot(sub(b.p, ctr), X)));
    const ids = pts.map(p => emit(p.p, o.hard ? ref : p.n, pts[0].uv, p.col));
    for (let i = 1; i + 1 < ids.length; i++) tri(ids[0], ids[i], ids[i + 1], ref);
  }
  out.edges = sharp;
  return out;
}
