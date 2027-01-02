// Hair, beards and headwear, built in head units on top of a built head (A = buildHead result).
import { clamp, lerp, ss, gauss, add, sub, mul, madd, dot, cross, len, norm, mix, dist, col, shade, tint, mat, M_, wmix, wsum, chainW, curve, curve1, spline, bez, rot, ap, frame, inF, PI, TAU, fbm, noise, rng } from './geo.js';

const dirAB = (a, b) => [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];

// Cached radial map of the skull so hair shells are cheap and smooth.
export function skull(A) {
  if (A._skull) return A._skull;
  const C = A.H.hairC || [0, 0.1, -0.08], NA = 48, NB = 24, R = new Float32Array((NA + 1) * (NB + 1));
  for (let j = 0; j <= NB; j++) for (let i = 0; i <= NA; i++) { const a = -PI + TAU * i / NA, b = lerp(-1.2, PI / 2, j / NB); R[j * (NA + 1) + i] = Math.min(A.H.hairMax || 1.6, A.sc.cast(C, dirAB(a, b), 2.5)); }
  const r = (a, b) => {
    a = ((a + PI) % TAU + TAU) % TAU / TAU * NA; const y = clamp((b + 1.2) / (PI / 2 + 1.2)) * NB;
    const i = Math.min(NA - 1, Math.floor(a)), j = Math.min(NB - 1, Math.floor(y)), u = a - i, v = y - j, o = j * (NA + 1) + i;
    return lerp(lerp(R[o], R[o + 1], u), lerp(R[o + NA + 1], R[o + NA + 2], u), v);
  };
  return (A._skull = { C, r, at: (a, b, off = 0) => madd(C, dirAB(a, b), r(a, b) + off) });
}

// A tapered lock of hair through points (head units). o: {w, th, up, w8 (weights fn), c0, c1, n}
export function lock(A, pts, o = {}) {
  const M = A.M, w = o.w ?? 0.12, th = o.th ?? w * 0.45, n = o.n || M.seg(8, 3), C = skull(A).C;
  const path = t => spline(pts, t);
  const c0 = o.c0 || shade(M.curC, 0.7), c1 = o.c1 || shade(M.curC, 1.15);
  const taper = o.taper || (t => (0.55 + 0.45 * ss(0, 0.25, t)) * (1 - ss(o.hold ?? 0.45, 1.0, t) * 0.92));
  const mid = path(0.5), out = o.out || norm(sub(mid, o.ctr || C));
  const W8 = o.wf || (p => M.curW);
  return M.tube(t => A.W(path(t)), t => { const k = taper(t) * (o.wave ? 1 + o.wave * Math.sin(t * 18) : 1); return [w * k * A.S, th * Math.max(k, 0.3) * A.S]; },
    { nu: o.nu || M.seg(6, 4), nv: n, up: out, w: (t, a, p) => W8(path(t), t), c: (t, a) => { const c = mix(c0, c1, ss(0, 0.8, t)); return Math.sin(a) < 0 ? shade(c, 0.8) : c; }, ao: t => lerp(o.ao0 ?? 0.7, 1, ss(0, 0.4, t)), uvs: 1.5, cap0: o.cap0 });
}

// Chain of spring bones for dangling hair, cloth, tails. Points in model space.
export function springChain(M, name, parent, pts, o = {}) {
  const ids = [];
  for (let i = 0; i < pts.length - 1; i++) { const n = `${name}${i + 1}`; ids.push(M.bone(n, i ? `${name}${i}` : parent, pts[i])); M.springs.push({ bone: n, tip: pts[i + 1], k: o.k ?? 60, d: o.d ?? 7, g: o.g ?? 0.5, lim: o.lim ?? 0.8, drag: o.drag ?? 1, ...(o.x || {}) }); }
  return ids;
}
// weights along a polyline chain
export function alongW(ids, pts, root, rootK = 0.5) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]));
  return p => {
    let best = 1e9, bt = 0;
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], ab = sub(pts[i + 1], a), l2 = dot(ab, ab) || 1e-9, t = clamp(dot(sub(p, a), ab) / l2), d = dist(p, madd(a, ab, t)); if (d < best) { best = d; bt = i + t; } }
    const w = chainW(ids, bt, 0.5);
    return root !== undefined && bt < rootK ? wmix([root, 1], w, ss(0, rootK, bt) * 0.7 + 0.3) : w;
  };
}

// Scalp shell. line(a) -> elevation of the hairline. vol(a,b,t) -> thickness.
export function cap(A, o = {}) {
  const M = A.M, K = skull(A), line = o.line || hairline(o), vol = o.vol ?? 0.08;
  const V = typeof vol === 'function' ? vol : (a, b, t) => vol * (0.35 + 0.65 * ss(0, 0.5, t)) * (1 + (o.top ?? 0.3) * ss(0.5, 1.5, b));
  const nu = o.nu || M.seg(28, 12), nv = o.nv || M.seg(10, 5), a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI, full = a1 - a0 > 6.28;
  const base = M.curC, bMax = o.bMax ?? PI / 2;
  const at = (a, t, extra = 0) => { const b = lerp(line(a), typeof bMax === 'function' ? bMax(a) : bMax, t); let off = V(a, b, t) + extra; if (o.clump !== 0) off *= 1 + (o.clump ?? 0.25) * noise(a * 5 + 3, b * 3, 1.7) ; if (t === 0 && !o.noTuck) off = Math.min(off, 0.0) - 0.01; return K.at(a, b, off); };
  M.grid(nu, nv, (u, v) => {
    const a = lerp(a0, a1, u), t = v ** 1.2, p = at(a, t);
    const sw = o.swirl ?? 0.3;
    return { p: A.W(p), w: o.wf ? o.wf(p, a, t) : M.curW, c: o.c ? o.c(a, t, p) : shade(base, lerp(0.72, 1.08, ss(0, 0.7, t)) * (1 + 0.12 * noise(a * 9, t * 2, 4))), uv: [(a + t * sw) * 0.25 * A.S * 4, t * A.S * 1.2], ao: lerp(0.75, 1, ss(0, 0.3, t)) };
  }, { wrap: full });
  return { at, line, K };
}
// Hairline elevation by azimuth.
export function hairline(o = {}) {
  const f = o.front ?? 0.62, s = o.side ?? 0.12, b = o.back ?? -0.55, temple = o.temple ?? 0.12, burn = o.burn ?? 0;
  return a => { const x = Math.abs(a); let v = lerp(f, s, ss(0.35, 1.45, x)); v += temple * gauss(x - 0.6, 0.25); v -= burn * gauss(x - 1.25, 0.12); v = lerp(v, b, ss(1.7, 2.6, x)); if (o.peak) v -= o.peak * gauss(x, 0.15); return v; };
}

// ---------------------------------------------------------------- hair styles
export function hair(A, st = {}) {
  const M = A.M; if (!st || st.style === 'none' || st.style === 'bald') return;
  const m = st.mat || mat('hair', st.col || '#4a3020', { scale: st.scale ?? 9 }); M.use(m, 'head');
  const K = skull(A), R = rng(st.seed || 7), style = st.style || 'short', c = m.c;
  const hb = M.b('head'), vol = st.vol ?? 0.09;
  const lc = (k = 1) => ({ c0: shade(c, 0.7 * k), c1: shade(st.col2 ? col(st.col2) : c, 1.12 * k) });
  const det = M.detail;
  const S = STYLES[style] || STYLES.short;
  S({ A, M, K, R, st, c, hb, vol, lc, det, m });
}

// Hanging curtain of hair from the cap edge. Returns weight fn.
function curtain(A, X, o) {
  const { M, K, R, st, c, hb, lc } = X;
  const L = o.len ?? 1.6, a0 = o.a0 ?? 1.0, n = o.n || M.seg(14, 6), wd = o.w ?? 0.26, th = o.th ?? 0.1;
  const top = o.top ?? 0.3, flare = o.flare ?? 0.15, back = o.back ?? 0.1;
  // spring chains: back centre and two sides
  const chains = [];
  const mk = (name, a, len_) => {
    const p0 = K.at(a, top, 0.1), p1 = K.at(a, -0.2, 0.12 + flare * 0.5);
    const dn = [p1[0] * (1 + flare * 0.3), p1[1] - len_ * 0.5, p1[2] - back * (Math.cos(a) < 0 ? 1 : -0.3)];
    const end = [dn[0] * (1 + flare * 0.3) * (o.gather ?? 1), p1[1] - len_, dn[2] - back * 0.5];
    const pts = [p1, dn, end].map(A.W);
    const ids = springChain(M, name, 'head', pts, { k: o.k ?? 50, d: 6, g: 0.6, lim: 0.6 });
    chains.push({ a, f: alongW(ids, pts, hb, 0.6), p1 });
  };
  if (o.chains !== false) { mk('hairB', PI, L); if (a0 < 1.8) { mk('hairL', Math.max(a0 + 0.3, 1.5), L * (o.sideLen ?? 1)); mk('hairR', -Math.max(a0 + 0.3, 1.5), L * (o.sideLen ?? 1)); } }
  const wf = (p, a) => {
    if (!chains.length) return [hb, 1];
    const list = chains.map(ch => { let d = Math.abs(((a - ch.a) % TAU + TAU + PI) % TAU - PI); return [ch.f(A.W(p)), Math.exp(-d * d * 2.5) + 1e-3]; });
    const w = wsum(list); return p[1] > chains[0].p1[1] ? wmix(w, [hb, 1], ss(chains[0].p1[1], chains[0].p1[1] + 0.4, p[1])) : w;
  };
  const pathFor = (a, len_, jit = 0, lift = 0) => {
    const p0 = K.at(a, top + 0.5, 0.04 + lift), p1 = K.at(a, 0.05, (o.vol ?? 0.1) + lift), p2 = K.at(a, -0.3, (o.vol ?? 0.1) + 0.04 + lift);
    const rad = Math.hypot(p2[0], p2[2] - K.C[2]) ;
    const dirx = Math.sin(a), dirz = Math.cos(a), pts = [p0, p1];
    const N = 4; let r = Math.max(rad, Math.hypot(p1[0], p1[2] - K.C[2]));
    for (let i = 0; i <= N; i++) { const t = i / N, y = lerp(p2[1], p2[1] - len_, t); let rr = r * (1 + flare * t) + (o.wave || 0) * Math.sin(t * 9 + jit * 6) ; rr = lerp(rr, rr * (o.gather ?? 1), t);
      let q = [dirx * rr, y, K.C[2] + dirz * rr - back * t];
      if (o.push) q = o.push(q, t, a); else if (X.st.push) q = X.st.push(q, t, a);
      pts.push(q); }
    return pts;
  };
  // underlayer sheet for coverage
  if (o.sheet !== false) {
    const span = TAU - 2 * a0, nu = M.seg(18, 8);
    const cols = []; for (let i = 0; i <= nu; i++) { const a = a0 + span * i / nu, aa = a > PI ? a - TAU : a; cols.push({ a: aa, pts: pathFor(aa, L * lenK(aa) * 0.93, i, -0.05) }); }
    for (const side of [1, -1]) M.grid(nu, M.seg(8, 4), (u, v, i) => { const cl = cols[i], p = spline(cl.pts, v), q = side > 0 ? p : [p[0] * 0.95, p[1], K.C[2] + (p[2] - K.C[2]) * 0.95]; return { p: A.W(q), w: wf(p, cl.a), c: shade(c, side > 0 ? lerp(0.7, 0.95, v) : 0.5), uv: [u * 1.5 * A.S * 3, v * L * A.S], ao: side > 0 ? 0.8 : 0.5 }; }, { flip: side > 0 });
  }
  function lenK(a) { return lerp(o.sideLen ?? 1, 1, ss(1.2, 2.6, Math.abs(a))); }
  for (let i = 0; i < n; i++) {
    const a = a0 + (TAU - 2 * a0) * (i + 0.5) / n, aa = a > PI ? a - TAU : a, j = R();
    const len_ = L * lenK(aa) * (0.9 + 0.2 * j) ;
    const pts = pathFor(aa + (R() - 0.5) * 0.1, len_, j, 0.02 + 0.03 * (i % 2));
    if (o.curl) { const e = pts[pts.length - 1], d = norm([e[0], 0, e[2] - K.C[2]]); pts.push(add(madd(e, d, o.curl), [0, -0.05, 0])); pts.push(add(madd(e, d, o.curl * 1.5), [0, o.curl * 0.6, 0])); }
    lock(A, pts, { w: wd * (0.8 + 0.4 * R()), th, wf: p => wf(p, aa), ...lc(0.9 + 0.2 * R()), hold: o.hold ?? 0.6, out: [Math.sin(aa), 0.2, Math.cos(aa)], n: M.seg(10, 5), wave: o.ripple });
  }
  return wf;
}

// Locks swept over the scalp from a parting.
function swept(X, o = {}) {
  const { A, M, K, R, lc, vol } = X, n = o.n || M.seg(12, 5), part = o.part ?? 0.35;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    for (const k of [1, -1]) {
      // from the part line (running front to back at azimuth `part`) down to the side
      const b0 = lerp(0.75, 1.45, t), aS = k > 0 ? part : part, aE = k * lerp(o.a0 ?? 0.9, o.a1 ?? 2.6, t), bE = lerp(o.b0 ?? 0.25, o.b1 ?? -0.2, t);
      const pts = []; const lift = (o.lift ?? vol) ;
      for (let s = 0; s <= 4; s++) { const u = s / 4; let a = lerp(s === 0 ? aS * 0.3 + (t > 0.5 ? k * 2.5 * (t - 0.5) : k * 0.2) : aS, aE, u); if (s === 0) a = t < 0.5 ? part + k * 0.05 : k * (PI - 0.3) ; const aa = lerp(t < 0.6 ? part * (1 - t) + k * 0.08 : k * lerp(1.6, 2.9, (t - 0.6) / 0.4), aE, u);
        const b = lerp(Math.min(1.5, b0 + 0.25), bE, u ** 1.2); pts.push(K.at(aa, b, lift * (0.6 + 0.6 * Math.sin(u * PI * 0.8)) + 0.02)); }
      lock(A, pts, { w: (o.w ?? 0.2) * (0.8 + 0.4 * R()), th: o.th ?? 0.07, ...lc(0.9 + 0.2 * R()), hold: 0.6, n: M.seg(7, 4) });
    }
  }
}
function fringe(X, o = {}) {
  const { A, M, K, R, lc, vol } = X, n = o.n || M.seg(7, 3), sweep = o.sweep ?? 0.3;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), a = lerp(-(o.span ?? 0.8), o.span ?? 0.8, t) + (R() - 0.5) * 0.1, bE = (o.low ?? 0.3) + (R() - 0.5) * (o.jit ?? 0.12) - (o.sideDrop ?? 0) * Math.abs(t - 0.5) * 2;
    const sw = (o.center ? Math.sign(t - 0.5) * sweep : sweep);
    const pts = [K.at(a * 0.6 - sw * 0.5, 1.25, vol * 0.8), K.at(a * 0.9 - sw * 0.2, 0.85, vol + (o.puff ?? 0.06)), K.at(a + sw * 0.5, lerp(0.85, bE, 0.6), vol + (o.puff ?? 0.06) * 0.8), K.at(a + sw, bE, (o.out ?? 0.05))];
    lock(A, pts, { w: (o.w ?? 0.17) * (0.8 + 0.4 * R()), th: o.th ?? 0.06, ...lc(0.95 + 0.2 * R()), hold: o.hold ?? 0.4, n: M.seg(7, 4) });
  }
}
function crop(X, o = {}) { // short tousled locks all over
  const { A, M, K, R, lc, vol } = X, n = Math.round((o.n || 22) * Math.max(0.4, M.detail)), line = o.line || hairline(X.st);
  for (let i = 0; i < n; i++) {
    const a = -PI + TAU * ((i * 0.618) % 1), t = 0.25 + 0.7 * ((i * 0.371) % 1), b = lerp(line(a), 1.45, t), da = (o.flow ?? 0.3) * (a > 0 ? 1 : -1) * (o.sym === false ? Math.sign(a) : 1) + (R() - 0.5) * 0.3;
    const L = o.len ?? 0.45, b2 = Math.max(line(a + da) - (o.over ?? 0.05), b - L);
    const pts = [K.at(a - da * 0.5, Math.min(1.55, b + 0.2), vol * 0.7), K.at(a, b, vol + (o.puff ?? 0.04)), K.at(a + da, lerp(b, b2, 0.6), vol + (o.puff ?? 0.04)), K.at(a + da * 1.4, b2, vol * 0.6 + (o.flick ?? 0.02))];
    lock(A, pts, { w: (o.w ?? 0.16) * (0.8 + 0.4 * R()), th: o.th ?? 0.06, ...lc(0.9 + 0.25 * R()), n: M.seg(5, 3) });
  }
}
function braid(X, pts, o = {}) {
  const { A, M, c, hb } = X, r = o.r ?? 0.13, n = o.n || 9;
  const W = pts.map(A.W), ids = o.ids || springChain(M, o.name || 'braid', o.parent || 'head', W, { k: o.k ?? 40, d: 6, g: 0.8, lim: 0.7 });
  const wf = alongW(ids, W, M.b(o.parent || 'head'), 0.4);
  const seg = Math.max(4, Math.round(n * Math.min(1, M.detail + 0.2)));
  let total = 0; for (let i = 1; i < pts.length; i++) total += dist(pts[i], pts[i - 1]);
  const N = o.n || Math.max(4, Math.round(total / (r * 1.5)));
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, p = spline(pts, t), d = norm(sub(spline(pts, Math.min(1, t + 0.02)), spline(pts, Math.max(0, t - 0.02))));
    const F = frame(d, Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), s = i % 2 ? 1 : -1, rr = r * lerp(1, o.end ?? 0.6, t), hl = total / N * 0.85;
    const ax = norm(madd(F[2], F[0], s * 0.6)), G = frame(ax, F[1]);
    const cc = madd(p, F[0], s * rr * 0.25), w = wf(A.W(p));
    M.ball(A.W(cc), [rr * 0.75 * A.S, rr * 0.7 * A.S, hl * A.S * 1.1], { F: G, nu: M.seg(8, 5), nv: M.seg(6, 3), w, c: (q, dd) => shade(c, 0.75 + 0.4 * (dd[1] * 0.5 + 0.5)) });
  }
  const e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2]));
  if (o.tie !== false) { const cur = M.mats[M.cur]; M.use(mat('cloth', o.tie || '#7a2020'), wf(A.W(e))); M.tube([A.W(madd(e, d, -r * 0.5)), A.W(madd(e, d, -r * 0.1))], r * 0.6 * A.S, { nu: 8, nv: 1 }); M.use(cur, 'head'); }
  lock(A, [madd(e, d, -r * 0.3), madd(e, d, r * 1.2), madd(e, d, r * 2.6)], { w: r * 0.7, th: r * 0.6, wf: p => wf(A.W(p)), taper: t => Math.sin(Math.min(1, t * 0.8 + 0.25) * PI) * 1.1 + 0.05, ...X.lc() });
  return wf;
}
function bun(X, at, r, o = {}) {
  const { A, M, c } = X;
  M.ball(A.W(at), [r * A.S, r * (o.sy ?? 0.9) * A.S, r * A.S], { nu: M.seg(14, 8), nv: M.seg(10, 6), k: d => 1 + 0.06 * Math.sin(Math.atan2(d[0], d[2]) * 7 + d[1] * 5), c: (p, d) => shade(c, 0.8 + 0.3 * (d[1] * 0.5 + 0.5) + 0.08 * Math.sin(Math.atan2(d[0], d[2]) * 7 + d[1] * 5)) });
}

const STYLES = {
  short(X) { const { A, st, vol } = X; cap(A, { ...st, vol }); if (X.det > 0.4) crop(X, { n: st.n || 18, len: 0.4, ...st.crop }); if (st.fringe !== false) fringe(X, { n: 5, low: (st.front ?? 0.62) - 0.12, sweep: st.sweep ?? 0.35, puff: 0.03, w: 0.16, ...(st.fr || {}) }); },
  crop(X) { cap(X.A, { vol: 0.04, ...X.st }); },
  messy(X) { const { A, st } = X; cap(A, { front: 0.55, side: 0.0, back: -0.6, ...st, vol: st.vol ?? 0.12 }); crop(X, { n: 30, len: 0.55, puff: 0.08, over: 0.15, flick: 0.07, w: 0.17, flow: 0.4, line: hairline({ front: 0.55, side: 0.0, back: -0.6, ...st }), ...st.crop }); fringe(X, { n: 8, low: 0.22, sweep: st.sweep ?? 0.3, puff: 0.1, w: 0.17, jit: 0.2, span: 1.0, out: 0.1, ...(st.fr || {}) }); },
  // Prince Charming: big swept golden mane
  charming(X) {
    const { A, K, st, M, R, lc } = X;
    cap(A, { front: 0.6, side: -0.05, back: -0.6, vol: (a, b, t) => 0.16 * ss(0, 0.4, t) + 0.06 * ss(0.6, 1.4, b) + 0.02, temple: 0.05 });
    // swept-back layers
    const n = M.seg(9, 5);
    for (const k of [1, -1]) for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a0 = k * lerp(0.05, 1.1, t) + 0.12, b0 = lerp(0.68, 0.2, t);
      const pts = [K.at(a0, b0, 0.04), K.at(a0 + k * 0.15, b0 + 0.28, 0.2 + 0.1 * (1 - t)), K.at(k * lerp(0.9, 1.5, t), lerp(1.15, 0.35, t), 0.27 - 0.05 * t), K.at(k * lerp(2.0, 1.9, t), lerp(0.75, 0.0, t), 0.24), K.at(k * lerp(2.7, 2.2, t), lerp(0.0, -0.45, t), 0.24)];
      const e = pts[4], d = norm([e[0], 0, e[2]]); pts.push(add(madd(e, d, 0.06), [0, -0.3, 0])); pts.push(add(madd(e, d, 0.2), [0, -0.42, 0]));
      lock(A, pts, { w: 0.24, th: 0.1, ...lc(0.95 + 0.15 * R()), hold: 0.7, n: M.seg(12, 6), wave: 0.08 });
    }
    // forelock swoop
    for (let i = 0; i < 4; i++) { const o = i * 0.12; lock(A, [K.at(0.5 - o, 0.62, 0.05), K.at(0.3 - o, 0.85, 0.3), K.at(-0.1 - o, 0.9, 0.36), K.at(-0.6 - o * 0.5, 0.72 - o * 0.3, 0.3), K.at(-1.0 - o * 0.3, 0.45 - o, 0.24)], { w: 0.2, th: 0.1, ...lc(1.1), hold: 0.6, n: M.seg(10, 5) }); }
  },
  long(X) { const { A, st } = X; cap(A, { front: 0.6, side: 0.05, back: -0.5, vol: 0.1, peak: 0, ...st }); swept(X, { lift: 0.1, part: st.part ?? 0.0, b0: 0.1, b1: -0.3, ...(st.sw || {}) }); if (st.fr) fringe(X, st.fr); X.wf = curtain(A, X, { len: st.len ?? 1.8, a0: st.a0 ?? 1.05, ...(st.cur || {}), ...pick(st) }); },
  bob(X) { const { A, st } = X; cap(A, { front: 0.55, side: 0.0, back: -0.5, vol: 0.13, ...st }); swept(X, { lift: 0.13, part: st.part ?? 0.3 }); fringe(X, { n: 7, low: 0.3, sweep: 0.4, puff: 0.08, span: 0.9, ...(st.fr || {}) }); curtain(A, X, { len: st.len ?? 0.55, a0: 1.0, vol: 0.14, flare: 0.12, w: 0.28, th: 0.12, hold: 0.7, ...pick(st) }); },
  wavy(X) { STYLES.long({ ...X, st: { wave: 0.07, ripple: 0.15, curl: 0.12, flare: 0.3, ...X.st } }); },
  // Fiona: voluminous rounded bob swept back into a braid
  fiona(X) {
    const { A, K, M, st, R, lc, c } = X;
    const line = hairline({ front: 0.6, side: 0.05, back: -0.6, temple: -0.02 });
    cap(A, { line, vol: (a, b, t) => (0.1 + 0.2 * ss(0.3, 1.3, Math.abs(a)) * (1 - ss(0.9, 1.5, b)) + 0.08 * gauss(Math.abs(a) - 0.5, 0.4)) * ss(0, 0.35, t) + 0.03, clump: 0.12 });
    const n = M.seg(8, 4);
    for (const k of [1, -1]) for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const pts = [K.at(k * 0.04, lerp(0.62, 1.4, t), 0.06), K.at(k * lerp(0.45, 0.9, t), lerp(0.72, 1.25, t), 0.24), K.at(k * lerp(1.05, 1.5, t), lerp(0.42, 0.95, t), 0.36 - t * 0.08), K.at(k * lerp(1.5, 1.9, t), lerp(0.0, 0.5, t), 0.36 - t * 0.1), K.at(k * 2.3, lerp(-0.35, 0.0, t), 0.24), K.at(k * 3.0, -0.5, 0.12)];
      lock(A, pts, { w: 0.27, th: 0.13, ...lc(0.92 + 0.16 * R()), hold: 0.75, n: M.seg(12, 6) });
    }
    // side volume masses
    for (const k of [1, -1]) M.ball(A.W(K.at(k * 1.75, -0.12, 0.08)), [0.3 * A.S, 0.42 * A.S, 0.42 * A.S], { c: (p, d) => shade(c, 0.75 + 0.3 * (d[1] * 0.5 + 0.5)), k: d => 1 + 0.05 * Math.sin(d[1] * 14 + d[2] * 4) });
    const b0 = K.at(PI, -0.5, 0.1);
    if (st.braid !== false) braid(X, [b0, add(b0, [0, -0.5, -0.25]), add(b0, [0, -1.2, -0.4]), add(b0, [0, -1.9, -0.42])], { r: 0.2, tie: '#3d6a3a' });
  },
  bun(X) { const { A, K, st } = X; cap(A, { front: 0.6, vol: 0.08, ...st }); swept(X, { lift: 0.08, part: st.part ?? 0, b1: 0.0, a1: 2.9 }); bun(X, K.at(PI, st.bunB ?? 0.5, 0.18), st.bunR ?? 0.36); if (st.fr) fringe(X, st.fr); },
  updo(X) { // tall regal updo
    const { A, K, st, M, c, R, lc } = X; cap(A, { front: 0.62, side: 0.1, back: -0.5, vol: (a, b, t) => 0.1 * ss(0, 0.3, t) + 0.12 * ss(0.3, 1.2, b), ...st });
    const h = st.tall ?? 0.5; bun(X, add(K.at(PI, 1.2, 0.1), [0, h * 0.4, -0.1]), 0.55, { sy: 0.8 + h * 0.5 }); bun(X, K.at(PI, 0.2, 0.15), 0.36);
    for (const k of [1, -1]) for (let i = 0; i < 5; i++) { const t = i / 4; lock(A, [K.at(k * lerp(0.1, 1.3, t), lerp(0.62, 0.15, t), 0.03), K.at(k * lerp(0.4, 1.5, t), lerp(0.95, 0.5, t), 0.24), K.at(k * lerp(1.6, 2.2, t), lerp(1.2, 0.8, t), 0.3), add(K.at(PI, 1.2, 0.1), [k * 0.3, h * 0.4, 0])], { w: 0.24, th: 0.1, ...lc(1 + 0.1 * R()), hold: 0.7 }); }
  },
  pony(X) { const { A, K, st, M, hb } = X; cap(A, { front: 0.6, vol: 0.08, ...st }); swept(X, { lift: 0.08, part: st.part ?? 0.2, a1: 3.0, b1: 0.1 }); if (st.fr) fringe(X, st.fr);
    const b0 = K.at(PI, st.pb ?? 0.35, 0.08), L = st.len ?? 1.6, pts = [b0, add(b0, [0, 0.05, -0.35]), add(b0, [0, -L * 0.45, -0.55]), add(b0, [0, -L, -0.5])];
    const W = pts.map(A.W), ids = springChain(M, 'pony', 'head', W, { k: 40, d: 5, g: 0.8 }), wf = alongW(ids, W, hb, 0.4);
    for (let i = 0; i < 5; i++) { const o = [(R1(i) - 0.5) * 0.25, 0, (R1(i + 9) - 0.5) * 0.2]; lock(A, pts.map((p, j) => add(p, mul(o, j / 2))), { w: 0.17, th: 0.12, wf: p => wf(A.W(p)), ...X.lc(0.9 + i * 0.05), taper: t => (0.5 + 0.7 * Math.sin(Math.min(1, t * 1.3) * PI * 0.6)) * (1 - ss(0.6, 1, t) * 0.9) }); } },
  pigtails(X) { const { A, K, st, M, hb } = X; cap(A, { front: 0.55, vol: 0.09, ...st }); fringe(X, { n: 7, low: 0.32, sweep: 0.1, center: true, ...(st.fr || {}) });
    for (const k of [1, -1]) { const b0 = K.at(k * 1.9, st.pb ?? 0.1, 0.08), L = st.len ?? 1.0, pts = [b0, add(b0, [k * 0.3, -0.1, 0]), add(b0, [k * 0.42, -L * 0.55, 0]), add(b0, [k * 0.4, -L, 0.05])];
      if (st.braids) braid(X, pts, { r: 0.13, name: 'pig' + (k > 0 ? 'L' : 'R'), tie: st.tie }); else { const W = pts.map(A.W), ids = springChain(M, 'pig' + (k > 0 ? 'L' : 'R'), 'head', W, { k: 50, d: 5, g: 0.8 }), wf = alongW(ids, W, hb, 0.4); lock(A, pts, { w: 0.18, th: 0.16, wf: p => wf(A.W(p)), ...X.lc(), taper: t => (0.5 + 0.6 * Math.sin(t * PI * 0.8)) * (1 - ss(0.7, 1, t) * 0.8) }); } } },
  braid(X) { const { A, K, st } = X; cap(A, { front: 0.6, side: 0.05, vol: 0.1, ...st }); swept(X, { lift: 0.1, part: st.part ?? 0, a1: 3.0, b1: -0.4 }); if (st.fr) fringe(X, st.fr);
    const b0 = K.at(PI, -0.4, 0.1), L = st.len ?? 2.5, n = Math.max(3, Math.round(L / 0.9)), pts = [b0];
    for (let i = 1; i <= n; i++) { const t = i / n; let p = add(b0, [0, -L * t, -0.3 * Math.sin(Math.min(1, t * 3) * PI / 2) - (st.away ?? 0.1) * t]); if (st.path) p = st.path(p, t, b0); pts.push(p); }
    braid(X, pts, { r: st.r ?? 0.17, tie: st.tie, k: 35 }); },
  // Rapunzel-length braid is `braid` with a long len.
  curly(X) { const { A, K, st, M, R, c } = X; const line = hairline({ front: 0.55, side: -0.1, back: -0.6, ...st }); cap(A, { line, vol: 0.14 });
    const n = Math.round((st.n || 46) * Math.max(0.35, M.detail)), r = st.r ?? 0.17;
    for (let i = 0; i < n; i++) { const a = -PI + TAU * ((i * 0.618034) % 1), t = ((i * 0.7548) % 1), b = lerp(line(a) + 0.05, 1.5, t ** 0.8); let p = K.at(a, b, (st.puff ?? 0.16) + R() * 0.06);
      const rr = r * (0.75 + 0.5 * R()) * A.S; M.ball(A.W(p), rr, { nu: M.seg(8, 5), nv: M.seg(6, 4), c: (q, d) => shade(c, 0.7 + 0.45 * (d[1] * 0.5 + 0.5) * (0.8 + 0.4 * ((i * 7) % 3) / 3)), k: d => 1 + 0.12 * Math.sin(d[0] * 6 + d[1] * 5 + i) }); }
    if (st.len) for (let i = 0; i < n / 2; i++) { const a = lerp(1.1, TAU - 1.1, (i * 0.618) % 1), aa = a > PI ? a - TAU : a, y = R() * st.len, p0 = K.at(aa, -0.2, 0.2); M.ball(A.W([p0[0] * 1.05, p0[1] - y, p0[2] - 0.05]), r * A.S * (0.8 + 0.4 * R()), { nu: M.seg(8, 5), nv: M.seg(6, 4), c: (q, d) => shade(c, 0.7 + 0.4 * (d[1] * 0.5 + 0.5)) }); } },
  // bald on top with a fringe around the back (Merlin, monks, old men)
  fringe(X) { const { A, K, st, M, R, lc } = X; const a0 = st.a0 ?? 1.25;
    cap(A, { a0, a1: TAU - a0, line: a => -0.6 + 0.3 * ss(2.2, 1.3, Math.abs(a > PI ? a - TAU : a)), bMax: a => (st.high ?? 0.35), vol: (a, b, t) => 0.1 * Math.sin(t * PI) + 0.01, noTuck: true });
    if (st.len) curtain(A, X, { len: st.len, a0: a0 + 0.1, top: -0.1, vol: 0.1, w: 0.2, th: 0.08, flare: 0.25, wave: 0.05, n: M.seg(12, 6) });
    else for (let i = 0; i < 12; i++) { const a = lerp(a0 + 0.1, TAU - a0 - 0.1, i / 11), aa = a > PI ? a - TAU : a; lock(A, [K.at(aa, 0.3, 0.05), K.at(aa, 0.0, 0.16), K.at(aa + 0.1, -0.4, 0.14)], { w: 0.2, th: 0.09, ...lc(0.9 + 0.2 * R()) }); } },
  // powdered barrister wig / royal wig with rolls
  wig(X) { const { A, K, st, M, c } = X; cap(A, { front: 0.6, side: 0.0, back: -0.6, vol: (a, b, t) => 0.12 + 0.12 * ss(0.5, 1.3, b) * ss(0, 0.5, t) + 0.1 * gauss(Math.abs(a) - 0.4, 0.3) * ss(0.6, 1, b) });
    const rows = st.rows ?? 4;
    for (const k of [1, -1]) for (let i = 0; i < rows; i++) { const y = 0.25 - i * 0.27, r = 0.15; const p = K.at(k * 1.75, 0.0, 0.16 + i * 0.03); const c0 = [p[0], y - (st.drop || 0), p[2]];
      M.tube([A.W(add(c0, [k * -0.05, 0, 0.5])), A.W(add(c0, [k * 0.08, 0, -0.55]))], r * A.S, { nu: M.seg(10, 6), nv: 3, round0: 0.4, round1: 0.4, c: (t, a) => shade(c, 0.8 + 0.25 * Math.sin(a * 3 + t * 8)) }); }
    for (let i = 0; i < rows + 1; i++) { const y = 0.3 - i * 0.27, p = K.at(PI, 0, 0.15 + i * 0.02); M.tube([A.W([-0.6, y, p[2] + 0.2]), A.W([0, y, p[2] - 0.05]), A.W([0.6, y, p[2] + 0.2])], 0.15 * A.S, { nu: M.seg(8, 6), nv: 6, round0: 0.4, round1: 0.4 }); } },
  // tall 18th century pouf
  pouf(X) { const { A, K, st, M, c } = X; cap(A, { front: 0.6, vol: 0.12 }); const h = st.tall ?? 1.6;
    M.grid(M.seg(20, 10), M.seg(14, 7), (u, v) => { const a = u * TAU, y = lerp(0.1, 1 + h, v), r = (0.95 * Math.sin(Math.min(1, 0.25 + v * 0.95) * PI) ** 0.5 + 0.05) * (1 + 0.06 * Math.sin(v * 30 + a * 2)) * (v > 0.97 ? 0.3 : 1); const zc = -0.15 - 0.1 * v; return { p: A.W([Math.sin(a) * r * 0.95, y, zc + Math.cos(a) * r * (Math.cos(a) > 0 ? lerp(0.75, 0.9, v) : 1.05)]), c: shade(c, 0.8 + 0.25 * Math.sin(v * 30 + a * 2) * 0.5 + 0.2 * v) }; }, { wrap: true });
    for (const k of [1, -1]) for (let i = 0; i < 2; i++) M.tube([A.W([k * 0.85, 0.1 - i * 0.28, 0.2]), A.W([k * 0.9, 0.1 - i * 0.28, -0.6])], 0.15 * A.S, { nu: 8, nv: 2, round0: 0.4, round1: 0.4 }); },
  spiky(X) { const { A, K, st, M, R, lc } = X; cap(A, { vol: 0.08, ...st }); const n = Math.round(16 * Math.max(0.5, M.detail)); for (let i = 0; i < n; i++) { const a = -PI + TAU * ((i * 0.618) % 1), b = lerp(0.5, 1.5, (i * 0.755) % 1), p = K.at(a, b, 0.03), d = norm(add(dirAB(a, b), [0, 0.5, -0.4])); lock(A, [p, madd(p, d, 0.25), madd(p, d, (st.len ?? 0.5) * (0.7 + 0.5 * R()))], { w: 0.17, th: 0.12, ...lc(), taper: t => 1 - t * 0.95, n: 4 }); } },
  slick(X) { const { A, K, st, M, lc, R } = X; cap(A, { front: 0.62, vol: (a, b, t) => 0.07 * ss(0, 0.3, t) + 0.08 * gauss(b - 0.95, 0.3) * ss(1.5, 0, Math.abs(a)), clump: 0.08, ...st });
    for (let i = 0; i < 9; i++) { const a = lerp(-1, 1, i / 8); lock(A, [K.at(a, 0.62 - Math.abs(a) * 0.25, 0.03), K.at(a * 0.9, 1.0, 0.17), K.at(a > 0 ? 1.57 + (1 - a) : -1.57 - (1 + a), 1.35 - Math.abs(a) * 0.5, 0.12), K.at(PI - a * 0.6 > PI ? PI - a * 0.6 - TAU : PI - a * 0.6, 0.5, 0.1), K.at(((PI - a * 0.4 + PI) % TAU) - PI, -0.3, 0.06)], { w: 0.17, th: 0.05, ...lc(1), hold: 0.7, n: 9 }); } },
  // Farquaad bowl / pageboy
  bowl(X) { const { A, K, st, M, c } = X; const low = st.low ?? -0.55;
    M.grid(M.seg(28, 12), M.seg(12, 6), (u, v) => { const a = lerp(-PI, PI, u), x = Math.abs(a), cut = lerp(st.front ?? 0.32, 0, ss(0.7, 1.1, x));
      let p; const t = v; if (x < 0.9 || t > 0.4) { }
      const bEdge = lerp(cut, -0.1, ss(0.75, 1.05, x)); const hang = ss(0.75, 1.05, x);
      const s = clamp(t / 0.6), b = lerp(PI / 2, Math.max(bEdge, 0.0), s); p = K.at(a, b, 0.1 + 0.03 * s);
      if (t > 0.6) { const q = (t - 0.6) / 0.4, e = K.at(a, Math.max(bEdge, 0), 0.13); const dn = lerp(0.02, -low + 0.0, hang) ; const rr = 1 + 0.12 * Math.sin(q * PI * 0.8) - 0.1 * ss(0.8, 1, q); p = [e[0] * rr, e[1] - dn * q - (1 - hang) * 0.0, K.C[2] + (e[2] - K.C[2]) * rr]; if (q > 0.99) p = [p[0] * 0.85, p[1] + 0.03, K.C[2] + (p[2] - K.C[2]) * 0.85]; }
      return { p: A.W(p), c: shade(c, (0.85 + 0.2 * Math.sin(a * 40)) * (t > 0.97 ? 0.5 : 1)), uv: [a * A.S, t * A.S * 2] }; }, { wrap: true, flip: true }); },
  tuft(X) { const { A, K, st, lc } = X; for (let i = 0; i < (st.n || 5); i++) { const a = (i - 2) * 0.5, p = K.at(a, 1.2, 0); lock(A, [p, add(p, [a * 0.1, 0.25, 0.1]), add(p, [a * 0.25, 0.3, 0.35]), add(p, [a * 0.3, 0.12, 0.45])], { w: 0.09, th: 0.05, ...lc() }); } },
  custom(X) { X.st.fn(X, LIB); },
};
const R1 = i => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
const pick = st => { const o = {}; for (const k of ['len', 'a0', 'flare', 'wave', 'ripple', 'curl', 'w', 'th', 'sideLen', 'gather', 'back', 'hold', 'n', 'push']) if (st[k] !== undefined) o[k] = st[k]; return o; };
export const LIB = { curtain, swept, fringe, crop, braid, bun, cap, lock, hairline, skull };

// ---------------------------------------------------------------- facial hair
export function beard(A, st = {}) {
  const M = A.M, P = A.H.P, m = st.mat || mat('hair', st.col || '#4a3020', { scale: 12 }); M.use(m, 'head');
  const c = m.c, R = rng(st.seed || 3), Mo = A.H.mouth, my = Mo ? Mo.c[1] : -0.55, mw = Mo ? Mo.w : 0.25, mz = Mo ? Mo.c[2] : 0.8;
  const style = st.style || 'full', lc = (k = 1) => ({ c0: shade(c, 0.72 * k), c1: shade(c, 1.1 * k) });
  const jaw = M.b('jaw'), hb = M.b('head');
  const wf = p => A.faceW(p);
  const onF = (x, y, off = 0) => { const p = A.front(x, y, -0.1); return off ? madd(p, A.nrm(p), off) : p; };
  // moustache
  if (style !== 'goatee' && style !== 'chin' && st.stache !== false) {
    const big = st.stache ?? (style === 'stache' ? 1 : 1), droop = st.droop ?? 0.12, curl = st.curl ?? 0, L = (st.slen ?? 1.25) * mw;
    for (const k of [1, -1]) {
      const y0 = my + (st.sy ?? 0.1), pts = [onF(k * 0.01, y0 + 0.01, 0.02), onF(k * L * 0.45, y0, 0.05 * big), onF(k * L * 0.9, y0 - droop * 0.5, 0.05 * big)];
      const e = onF(k * L * 1.05, y0 - droop, 0.05);
      if (curl) { pts.push(add(e, [k * 0.1, -0.02, 0.02])); pts.push(add(e, [k * (0.16 + curl * 0.1), 0.06 + curl * 0.05, 0])); pts.push(add(e, [k * (0.12 + curl * 0.1), 0.12 + curl * 0.08, 0])); }
      else pts.push(add(e, [k * 0.04, -droop * 0.6, -0.01]));
      lock(A, pts, { w: 0.075 * big, th: 0.05 * big, out: [k * 0.3, 0.3, 1], wf: p => wmix([hb, 1], wf(p), 0.5), ...lc(), taper: t => (0.6 + 0.5 * Math.sin(Math.min(1, t * 1.5) * PI * 0.5)) * (1 - ss(0.5, 1, t) * 0.9), n: M.seg(8, 4) });
    }
  }
  if (style === 'stache') return;
  const L = st.len ?? (style === 'long' ? 1.6 : style === 'short' ? 0.15 : style === 'goatee' ? 0.4 : 0.5), full = style !== 'goatee' && style !== 'chin';
  const chin = onF(0, (P.chy ?? -0.85), 0);
  // shell over the jaw
  const C = [0, my + 0.05, 0.1];
  const span = full ? (st.span ?? 1.55) : 0.4;
  const topB = a => { const x = Math.abs(a); return full ? lerp(-0.32, st.cheek ?? 0.25, ss(0.25, 1.3, x) ** 1.3) - 0.0 : -0.3; };
  const thick = st.thick ?? (style === 'short' ? 0.05 : 0.1);
  const nu = M.seg(full ? 20 : 8, 6), nv = M.seg(7, 4);
  const sAt = (a, b, off) => { const d = dirAB(a, b); return madd(C, d, Math.min(1.5, A.sc.cast(C, d, 2)) + off); };
  const bw = p => { const w = wf(p); return p[1] < my - 0.1 && Math.abs(p[0]) < 0.5 ? wmix(w, [jaw, 1], 0.7) : w; };
  M.grid(nu, nv, (u, v) => { const a = lerp(-span, span, u), b = lerp(topB(a) + (full ? 0 : 0), -1.35, v); const edge = Math.min(ss(0, 0.25, v), ss(1, 0.85, Math.abs(u * 2 - 1)) );
    const p = sAt(a, b, thick * edge * (1 + 0.3 * noise(a * 8, b * 4, 2)) * (0.6 + 0.8 * v) - 0.012); return { p: A.W(p), w: bw(p), c: shade(c, 0.75 + 0.3 * v + 0.1 * noise(a * 20, b * 3, 1)), uv: [a * A.S, v * A.S * 0.6] }; }, { flip: true });
  if (L > 0.2) {
    const root = [0, chin[1] + 0.02, chin[2] - 0.12], n = Math.max(2, Math.round(L / 0.6) + 1), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([0, root[1] - L * t, root[2] + (st.fwd ?? 0.25) * Math.sin(t * PI * 0.6) + 0.05]); }
    let w8 = () => [jaw, 1];
    if (L > 0.6) { const W = pts.map(A.W), ids = springChain(M, 'beard', 'jaw', W, { k: 50, d: 6, g: 0.6, lim: 0.5 }); w8 = alongW(ids, W, jaw, 0.5); }
    const wid = (st.width ?? (full ? 0.55 : 0.2)), cnt = full ? M.seg(11, 5) : 3;
    // core
    M.tube(t => A.W(spline(pts, t)), t => [wid * A.S * (1 - t * 0.75) * (st.fork ? 1 : 1), (0.2 + thick) * A.S * (1 - t * 0.7)], { nu: M.seg(10, 6), nv: M.seg(8, 4), up: [0, 0, 1], w: (t, a, p) => w8(p), c: t => shade(c, 0.7 + 0.2 * t), round1: 0.5 });
    for (let i = 0; i < cnt; i++) {
      const s = cnt === 1 ? 0 : i / (cnt - 1) * 2 - 1, a = s * span * 0.8, p0 = sAt(a, lerp(-0.75, -0.35, Math.abs(s)), thick * 0.8), ln = L * (1 - Math.abs(s) * (st.square ?? 0.45)) * (0.85 + 0.3 * R());
      const q = [1, 2, 3].map(j => { const t = j / 3, cp = spline(pts, Math.min(1, t * ln / L)); return [lerp(p0[0], s * wid * 0.5 + (st.fork ? Math.sign(s) * st.fork * t : 0), t), lerp(p0[1], root[1] - ln, t), lerp(p0[2], cp[2] + 0.18 - Math.abs(s) * 0.15, Math.min(1, t * 1.5))]; });
      lock(A, [p0, ...q], { w: full ? 0.17 : 0.1, th: 0.09, out: [s * 0.6, 0, 1], wf: p => (p[1] > root[1] - 0.05 ? bw(p) : w8(A.W(p))), ...lc(0.9 + 0.2 * R()), hold: 0.5, wave: st.wave ?? 0.1 });
    }
  }
}
