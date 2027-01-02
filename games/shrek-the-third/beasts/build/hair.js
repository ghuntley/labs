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
  const c0 = o.c0 || shade(M.curC, 0.8), c1 = o.c1 || shade(M.curC, 1.1);
  const taper = o.taper || (t => (0.55 + 0.45 * ss(0, 0.25, t)) * (1 - ss(o.hold ?? 0.45, 1.0, t) * 0.92));
  const mid = path(0.5), out = o.out || norm(sub(mid, o.ctr || C));
  const W8 = o.wf || (p => M.curW);
  const cw = A.W(o.ctr || C), soft = o.soft ?? 0.6;
  return M.tube(t => A.W(path(t)), t => { const k = taper(t) * (o.wave ? 1 + o.wave * Math.sin(t * 18) : 1); return [w * k * A.S, th * Math.max(k, 0.3) * A.S]; },
    { nu: o.nu || M.seg(6, 4), nv: n, up: out, nrm: soft ? (p, nn) => { const r = sub(p, cw); if (r[1] < -0.3 * A.S) r[1] = -0.3 * A.S * 0.5; return norm(mix(nn, norm(r), soft)); } : null, w: (t, a, p) => W8(path(t), t), c: (t, a) => { const c = mix(c0, c1, ss(0, 0.8, t)); return Math.sin(a) < 0 ? shade(c, 0.85) : c; }, ao: t => lerp(o.ao0 ?? 0.82, 1, ss(0, 0.4, t)), uvs: 2.5, cap0: o.cap0 });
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
  const nu = o.nu || M.seg(32, 14), nv = o.nv || M.seg(11, 6), a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI, full = a1 - a0 > 6.28;
  const base = M.curC, bMax = o.bMax ?? PI / 2;
  const at = (a, t, extra = 0) => { const b = lerp(line(a), typeof bMax === 'function' ? bMax(a) : bMax, t); let off = V(a, b, t) + extra; if (o.clump !== 0) off *= 1 + (o.clump ?? 0.2) * noise(Math.sin(a) * 3 + 3, b * 3, Math.cos(a) * 3) * ss(0, 0.4, t); if (!o.noTuck) off = lerp(-0.01, Math.max(off, 0.035), ss(0, 0.12, t)); return K.at(a, b, off); };
  M.grid(nu, nv, (u, v) => {
    const a = lerp(a0, a1, u), t = v ** 1.4, p = at(a, t);
    const sw = o.swirl ?? 0.3;
    return { p: A.W(p), w: o.wf ? o.wf(p, a, t) : M.curW, c: o.c ? o.c(a, t, p) : shade(base, lerp(0.8, 1.05, ss(0, 0.7, t)) * (1 + 0.1 * noise(a * 9, t * 2, 4))), uv: [(a + t * sw) * A.S * 1.6, t * A.S * 1.6], ao: lerp(0.85, 1, ss(0, 0.3, t)) };
  }, { wrap: full });
  // tint the scalp beneath so gaps never show skin
  if (full && !o.noPaint) { const cc = shade(base, 0.8); for (let i = A.base; i < A.base + A.count; i++) { const q = sub(A.L(M.pos(i)), K.C), a = Math.atan2(q[0], q[2]), b = Math.atan2(q[1], Math.hypot(q[0], q[2])); const k = ss(line(a) - 0.03, line(a) + 0.06, b); if (k > 0) for (let j = 0; j < 3; j++) M.C[i * 3 + j] = lerp(M.C[i * 3 + j], cc[j], k); } }
  return { at, line, K };
}
// Hairline elevation by azimuth.
export function hairline(o = {}) {
  const f = o.front ?? 0.52, s = o.side ?? 0.1, b = o.back ?? -0.55, temple = o.temple ?? 0.08, burn = o.burn ?? 0;
  return a => { const x = Math.abs(a); let v = lerp(f, s, ss(0.35, 1.45, x)); v += temple * gauss(x - 0.6, 0.25); v -= burn * gauss(x - 1.25, 0.12); v = lerp(v, b, ss(1.7, 2.6, x)); if (o.peak) v -= o.peak * gauss(x, 0.15); return v; };
}

// ---------------------------------------------------------------- hair styles
export function hair(A, st = {}) {
  const M = A.M; if (!st || st.style === 'none' || st.style === 'bald') return;
  const m = st.mat || mat('hair', st.col || '#4a3020', { scale: st.scale ?? 9, wear: 0, fur: 0.5 }); M.use(m, 'head');
  const K = skull(A), R = rng(st.seed || 7), style = st.style || 'short', c = m.c;
  const hb = M.b('head'), vol = st.vol ?? 0.09;
  const lc = (k = 1) => ({ c0: shade(c, 0.8 * k), c1: shade(st.col2 ? col(st.col2) : c, 1.1 * k) });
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
    lock(A, pts, { w: wd * (0.85 + 0.3 * R()), th, wf: p => wf(p, aa), ...lc(0.93 + 0.14 * R()), hold: o.hold ?? 0.6, out: [Math.sin(aa), 0.2, Math.cos(aa)], n: M.seg(10, 5), wave: o.ripple });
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
      lock(A, pts, { w: (o.w ?? 0.2) * 1.15 * (0.8 + 0.4 * R()), th: (o.th ?? 0.07) * 0.8, ...lc(0.93 + 0.14 * R()), hold: 0.6, n: M.seg(7, 4) });
    }
  }
}
function fringe(X, o = {}) {
  const { A, M, K, R, lc, vol } = X, n = o.n || M.seg(7, 3), sweep = o.sweep ?? 0.3;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), a = lerp(-(o.span ?? 0.8), o.span ?? 0.8, t) + (R() - 0.5) * 0.1, bE = (o.low ?? 0.3) + (R() - 0.5) * (o.jit ?? 0.12) - (o.sideDrop ?? 0) * Math.abs(t - 0.5) * 2;
    const sw = (o.center ? Math.sign(t - 0.5) * sweep : sweep);
    const pts = [K.at(a * 0.6 - sw * 0.5, 1.25, vol * 0.8), K.at(a * 0.9 - sw * 0.2, 0.85, vol + (o.puff ?? 0.06)), K.at(a + sw * 0.5, lerp(0.85, bE, 0.6), vol + (o.puff ?? 0.06) * 0.8), K.at(a + sw, bE, (o.out ?? 0.05))];
    lock(A, pts, { w: (o.w ?? 0.17) * 1.2 * (0.8 + 0.4 * R()), th: (o.th ?? 0.06) * 0.75, ...lc(0.95 + 0.12 * R()), hold: o.hold ?? 0.45, n: M.seg(7, 4) });
  }
}
function crop(X, o = {}) { // short tousled locks all over
  const { A, M, K, R, lc, vol } = X, n = Math.round((o.n || 22) * Math.max(0.4, M.detail)), line = o.line || hairline(X.st);
  for (let i = 0; i < n; i++) {
    const a = -PI + TAU * ((i * 0.618) % 1), t = 0.25 + 0.7 * ((i * 0.371) % 1), b = lerp(line(a), 1.45, t), da = (o.flow ?? 0.3) * (a > 0 ? 1 : -1) * (o.sym === false ? Math.sign(a) : 1) + (R() - 0.5) * 0.3;
    const L = o.len ?? 0.45, b2 = Math.max(line(a + da) - (o.over ?? 0.05), b - L);
    const pf = (o.puff ?? 0.04) * 0.6;
    const pts = [K.at(a - da * 0.5, Math.min(1.55, b + 0.25), vol * 0.8), K.at(a, b, vol + 0.03 + pf), K.at(a + da, lerp(b, b2, 0.6), vol * 0.8 + 0.02 + pf), K.at(a + da * 1.4, b2, vol * 0.4 + (o.flick ?? 0.02))];
    lock(A, pts, { w: (o.w ?? 0.16) * 1.25 * (0.8 + 0.4 * R()), th: (o.th ?? 0.06) * 0.7, ...lc(0.92 + 0.16 * R()), n: M.seg(5, 3) });
  }
}
function braid(X, pts, o = {}) {
  const { A, M, c, hb } = X, r = o.r ?? 0.13, n = o.n || 9;
  const W = pts.map(A.W), ids = o.ids || springChain(M, o.name || 'braid', o.parent || 'head', W, { k: o.k ?? 40, d: 6, g: 0.8, lim: 0.7 });
  const wf = alongW(ids, W, M.b(o.parent || 'head'), 0.4);
  const seg = Math.max(4, Math.round(n * Math.min(1, M.detail + 0.2)));
  let total = 0; for (let i = 1; i < pts.length; i++) total += dist(pts[i], pts[i - 1]);
  const N = o.n || Math.max(4, Math.round(total / (r * 0.95)));
  M.tube(t => spline(W, t), t => r * 0.6 * lerp(1, o.end ?? 0.6, t) * A.S, { nu: 6, nv: 8, w: (t, a, p) => wf(p), c: shade(c, 0.7) });
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, p = spline(pts, t), d = norm(sub(spline(pts, Math.min(1, t + 0.02)), spline(pts, Math.max(0, t - 0.02))));
    const F = frame(d, Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), s = i % 2 ? 1 : -1, rr = r * lerp(1, o.end ?? 0.6, t), hl = total / N * 0.85;
    const ax = norm(madd(F[2], F[0], s * 0.8)), G = frame(ax, F[1]);
    const cc = madd(p, F[0], s * rr * 0.3), w = wf(A.W(p));
    M.ball(A.W(cc), [rr * 0.72 * A.S, rr * 0.68 * A.S, Math.max(hl * 1.5, rr * 0.9) * A.S], { F: G, nu: M.seg(8, 5), nv: M.seg(6, 3), w, c: (q, dd) => shade(c, 0.75 + 0.4 * (dd[1] * 0.5 + 0.5)) });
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

// o: {len (hang below the ears), vol, part, swoop (front lift), flick, wave, a0, front, side, back, n, gather, sweepBack, fringe, mass}
function mane(X, o = {}) {
  const { A, K, M, R, lc, c, hb } = X;
  const L = o.len ?? 0.6, vol = o.vol ?? 0.12, part = o.part ?? 0, swoop = o.swoop ?? 0.08, a0 = o.a0 ?? 1.15, flick = o.flick ?? 0.05, wave = o.wave ?? 0.03;
  const line = o.line || hairline({ front: o.front ?? 0.55, side: o.side ?? 0.0, back: o.back ?? -0.6, temple: o.temple ?? 0.05, peak: o.peak });
  const V = (a, b) => { const x = Math.abs(a); return vol * (0.75 + 0.35 * ss(0.2, 1.2, x) * gauss(b - 0.3, 0.7)) + swoop * gauss(Math.abs(a - part) - 0.35, 0.45) * gauss(b - 0.8, 0.35) + (o.top || 0) * ss(0.6, 1.5, b) - 0.012 * gauss(a - part, 0.12) * ss(0.4, 0.8, b) * (o.sweepBack ? 0 : 1); };
  cap(A, { line, vol: (a, b, t) => Math.max(0.03, V(a, b)) * (0.55 + 0.45 * ss(0, 0.3, t)), clump: 0.06 });
  // hanging path for azimuth a
  const push = o.push;
  const hang = (a, len_, lift = 0, j = 0) => {
    const e = K.at(a, -0.15, V(a, -0.15) + lift), r0 = Math.hypot(e[0], e[2] - K.C[2]), dx = e[0] / r0, dz = (e[2] - K.C[2]) / r0, pts = [];
    const N = len_ > 1.2 ? 5 : 3;
    for (let i = 1; i <= N; i++) { const t = i / N, rr = r0 * (1 + (o.flare ?? 0.04) * t - 0.06 * Math.sin(t * PI) * (len_ < 1.3 ? 1 : 0.5)) * lerp(1, o.gather ?? 1, t) + flick * ss(0.65, 1, t) * (o.tuck ? -1 : 1) + wave * Math.sin(t * (4 + len_ * 4) + j * 6) * t;
      let q = [dx * rr, e[1] - len_ * t, K.C[2] + dz * rr - (o.back_ ?? 0.05) * t]; if (push && len_ > 0.8) q = push(q, t, a); pts.push(q); }
    return pts;
  };
  const lenAt = a => L * lerp(o.sideLen ?? 0.85, 1, ss(1.2, 2.6, Math.abs(a)));
  let wf = () => [hb, 1];
  if (L > 0.9) {
    const chains = [['hairB', PI], ['hairL', 1.7], ['hairR', -1.7]].map(([n, a]) => { const h = hang(a, lenAt(a)), pts = [K.at(a, -0.15, 0.1), h[Math.floor(h.length / 2)], h[h.length - 1]].map(A.W); const ids = springChain(M, n, 'head', pts, { k: 50, d: 6, g: 0.6, lim: 0.6 }); return { a, f: alongW(ids, pts, hb, 0.6) }; });
    const y0 = K.at(PI, -0.15, 0)[1];
    wf = (p, a) => { if (p[1] > y0 + 0.1) return [hb, 1]; const w = wsum(chains.map(ch => { const d = Math.abs(((a - ch.a) % TAU + TAU + PI) % TAU - PI); return [ch.f(A.W(p)), Math.exp(-d * d * 2.5) + 1e-3]; })); return wmix([hb, 1], w, ss(y0 + 0.1, y0 - 0.4, p[1])); };
  }
  // solid under-mass
  if (L > 0.1) {
    const nu = M.seg(20, 10), cols = [];
    for (let i = 0; i <= nu; i++) { const a = a0 + (TAU - 2 * a0) * i / nu, aa = a > PI ? a - TAU : a, edge = ss(0, 0.12, Math.min(i, nu - i) / nu); cols.push({ a: aa, pts: [K.at(aa, 0.5, V(aa, 0.5) * 0.6), K.at(aa, -0.1, V(aa, -0.1) * 0.8), ...hang(aa, lenAt(aa) * 0.92 * (0.5 + 0.5 * edge), -0.04 - (1 - edge) * 0.05)] }); }
    for (const side of [1, -1]) M.grid(nu, M.seg(8, 4), (u, v, i) => { const cl = cols[i], p = spline(cl.pts, v), q = side > 0 ? p : [p[0] * 0.93, p[1], K.C[2] + (p[2] - K.C[2]) * 0.93]; return { p: A.W(q), w: wf(p, cl.a), c: shade(c, side > 0 ? lerp(0.75, 0.95, v) * (1 + 0.08 * Math.sin(u * 60)) : 0.5), uv: [u * A.S * 5, v * (L + 0.6) * A.S], ao: side > 0 ? 0.85 : 0.5 }; }, { flip: side > 0 });
  }
  // combed locks
  const n = o.n || M.seg(9, 4), w = o.w ?? 0.24;
  for (const k of [1, -1]) for (let i = 0; i < n; i++) {
    const t = i / (n - 1), j = R(), lift = 0.015 + 0.02 * (i % 2);
    const aE = k * lerp(a0 + 0.05, PI - 0.12, t);
    let pts;
    const at = (a, b, e = lift) => K.at(a, b, Math.max(0.03, V(a, b)) + e);
    if (o.sweepBack) { const aS = k * lerp(0.05, 1.2, t) + part, bS = lerp(line(aS) + 0.05, 0.15, t);
      pts = [at(aS, bS, -0.03), at(aS + k * 0.1, bS + 0.25, lift + swoop * (1 - t)), at(k * lerp(1.0, 1.6, t), lerp(1.3, 0.4, t)), at(k * lerp(2.2, 1.9, t), lerp(0.8, 0.1, t)), at(k * lerp(3.0, 1.9, t), -0.15)];
      if (L > 0.1) pts.push(...hang(k * lerp(3.0, 1.9, t), lenAt(k * lerp(3.0, 1.9, t)) * (0.9 + 0.2 * j), lift, j));
      const aa = k * lerp(3.0, 1.9, t);
      lock(A, pts, { w: w * (0.85 + 0.3 * R()), th: 0.08, ...lc(0.93 + 0.14 * R()), hold: 0.75, n: M.seg(12, 6), soft: 0.75, wf: p => wf(p, aa), wave: o.ripple });
      continue; }
    // start along the parting from front hairline over the crown
    const s = t * 1.6, aS = s < 1 ? part - k * 0.02 : k * (PI - 0.04), bS = s < 1 ? lerp((o.front ?? 0.55) + 0.08, 1.52, s) : lerp(1.52, 0.9, (s - 1) / 0.6);
    const aM = lerp(aS, aE, 0.55);
    pts = [at(aS, bS, -0.06), at(lerp(aS, aE, 0.22), Math.min(1.5, bS + 0.08 * (1 - t)), lift + swoop * 0.15 * (1 - t)), at(aM, lerp(bS, 0.1, 0.4)), at(lerp(aS, aE, 0.88), 0.2)];
    if (L > 0.1) { pts.push(at(aE, -0.15)); pts.push(...hang(aE, lenAt(aE) * (0.9 + 0.2 * j), lift, j)); } else pts.push(at(aE, line(aE) + 0.02, -0.01));
    lock(A, pts, { w: w * (0.85 + 0.3 * R()), th: 0.065, taper: t => (0.3 + 0.7 * ss(0, 0.3, t)) * (1 - ss(0.7, 1.0, t) * 0.92), ...lc(0.94 + 0.12 * R()), n: M.seg(L > 1.2 ? 14 : 10, 6), soft: 0.75, wf: p => wf(p, aE), wave: o.ripple });
  }
  if (o.fr) fringe(X, { puff: 0.06, ...o.fr });
  for (const f of o.strands || []) lock(A, f.map(([a, b, e]) => K.at(a, b, e)), { w: o.sw ?? 0.1, th: 0.045, ...lc(1.05), hold: 0.5 });
  return { wf, V, hang };
}

// Hair combed smoothly from the hairline toward a gathering point (bun, ponytail, braid).
function combed(X, o = {}) {
  const { A, K, M, R, lc } = X, vol = o.vol ?? 0.08, to = o.to ?? [PI, 0.3], line = o.line || hairline({ front: o.front ?? 0.55, side: o.side ?? 0.12, back: o.back ?? -0.75, temple: o.temple ?? 0.04, peak: o.peak });
  const V = (a, b) => vol * (0.8 + 0.3 * ss(0.3, 1.2, b)) + (o.lift || 0) * gauss(Math.abs(a) - 0.4, 0.6) * gauss(b - 0.8, 0.35) + (o.sides || 0) * gauss(Math.abs(a) - 1.5, 0.6) * gauss(b - 0.3, 0.5);
  cap(A, { line, vol: (a, b, t) => V(a, b) * (0.5 + 0.5 * ss(0, 0.3, t)), clump: 0.06, swirl: 0 });
  const n = o.n || M.seg(8, 4);
  for (const k of [1, -1]) for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = k * lerp(0.1, 2.6, t), pts = [];
    const b0 = line(a) + 0.07, bM = Math.min(1.35, lerp(1.3, Math.max(b0, to[1]), t ** 0.6));
    for (let j = 0; j <= 5; j++) { const u = j / 5, aa = lerp(a, k * (PI - 0.12), u), bb = lerp(lerp(b0, to[1], u), bM, Math.sin(u * PI) * 0.9); pts.push(K.at(aa, bb, V(aa, bb) + (j === 0 ? -0.04 : 0.012 + 0.015 * (i % 2)))); }
    lock(A, pts, { w: (o.w ?? 0.2) * (0.9 + 0.2 * R()), th: 0.05, ...lc(0.95 + 0.1 * R()), taper: t => (0.35 + 0.65 * ss(0, 0.3, t)) * (1 - ss(0.7, 1, t) * 0.7), n: M.seg(9, 5), soft: 0.8 });
  }
  return V;
}

const STYLES = {
  short(X) { const { A, st, vol } = X; cap(A, { ...st, vol }); if (X.det > 0.4) crop(X, { n: st.n || 18, len: 0.4, ...st.crop }); if (st.fringe !== false) fringe(X, { n: 7, low: (st.front ?? 0.52) - 0.08, sweep: st.sweep ?? 0.35, puff: 0.02, w: 0.2, hold: 0.6, jit: 0.07, out: 0.03, ...(st.fr || {}) }); },
  crop(X) { cap(X.A, { vol: 0.04, ...X.st }); },
  messy(X) { const { A, st } = X; cap(A, { front: 0.48, side: 0.0, back: -0.6, ...st, vol: st.vol ?? 0.12 }); crop(X, { n: 30, len: 0.55, puff: 0.08, over: 0.15, flick: 0.07, w: 0.17, flow: 0.4, line: hairline({ front: 0.48, side: 0.0, back: -0.6, ...st }), ...st.crop }); fringe(X, { n: 8, low: 0.22, sweep: st.sweep ?? 0.3, puff: 0.1, w: 0.17, jit: 0.2, span: 1.0, out: 0.1, ...(st.fr || {}) }); },
  // Smooth layered hair: a solid mass with broad locks combed from a parting. Covers most human styles.
  mane(X) { mane(X, X.st); },
  // Prince Charming: two rolls lifting off a centre parting, swept back to a flicked, jaw-length mane
  charming(X) {
    const { A, K, st, M, R, lc, c, hb } = X, vol = st.vol ?? 1, roll = st.roll ?? 0.18, L = st.len ?? 0.9, a0 = st.a0 ?? 1.35;
    const line = a => { const x = Math.abs(a); return lerp(lerp(0.5, 0.05, ss(0.4, 1.4, x)) + 0.04 * gauss(x - 0.5, 0.25), -0.6, ss(1.6, 2.6, x)); };
    const V = (a, b) => { const x = Math.abs(a);
      return vol * (0.12 + 0.06 * ss(0.6, 1.4, x) * gauss(b - 0.2, 0.6) + roll * gauss(x - 0.45, 0.4) * gauss(b - 0.8, 0.4) - 0.05 * gauss(x, 0.12) * ss(0.45, 0.7, b)); };
    cap(A, { line, vol: (a, b, t) => Math.max(0.04, V(a, b)) * (0.5 + 0.5 * ss(0, 0.3, t)), clump: 0.05, c: (a, t) => shade(c, lerp(0.85, 1.0, ss(0, 0.6, t)) * (1 - 0.25 * gauss(a, 0.08))) });
    // falls to the jaw, tucks in and flicks out at the ends
    const hang = (a, l, lift = 0, j = 0) => {
      const e = K.at(a, -0.1, V(a, -0.1) + lift), r0 = Math.hypot(e[0], e[2] - K.C[2]), dx = e[0] / r0, dz = (e[2] - K.C[2]) / r0, pts = [];
      for (let i = 1; i <= 4; i++) { const t = i / 4, rr = r0 * (1 + 0.05 * Math.sin(t * PI)) - 0.06 * gauss(t - 0.62, 0.2) + (st.flick ?? 0.2) * ss(0.62, 1, t) + 0.03 * Math.sin(t * 7 + j * 6) * t;
        let q = [dx * rr, e[1] - l * t, K.C[2] + dz * rr - 0.1 * t]; if (st.push) q = st.push(q, t, a); pts.push(q); }
      return pts;
    };
    const lenAt = a => L * lerp(0.85, 1, ss(1.3, 2.6, Math.abs(a)));
    const chains = [['hairB', PI], ['hairL', 1.7], ['hairR', -1.7]].map(([n, a]) => { const h = hang(a, lenAt(a)), pts = [K.at(a, -0.1, 0.1), h[1], h[3]].map(A.W); const ids = springChain(M, n, 'head', pts, { k: 50, d: 6, g: 0.6, lim: 0.6 }); return { a, f: alongW(ids, pts, hb, 0.6) }; });
    const y0 = K.at(PI, -0.1, 0)[1];
    const wf = (p, a) => { if (p[1] > y0 + 0.1) return [hb, 1]; const w = wsum(chains.map(ch => { const d = Math.abs(((a - ch.a) % TAU + TAU + PI) % TAU - PI); return [ch.f(A.W(p)), Math.exp(-d * d * 2.5) + 1e-3]; })); return wmix([hb, 1], w, ss(y0 + 0.1, y0 - 0.4, p[1])); };
    // solid under-mass
    const nu = M.seg(20, 10), cols = [];
    for (let i = 0; i <= nu; i++) { const a = a0 + (TAU - 2 * a0) * i / nu, aa = a > PI ? a - TAU : a, edge = ss(0, 0.12, Math.min(i, nu - i) / nu); cols.push({ a: aa, pts: [K.at(aa, 0.5, V(aa, 0.5) * 0.6), K.at(aa, -0.05, V(aa, -0.05) * 0.8), ...hang(aa, lenAt(aa) * 0.9 * (0.6 + 0.4 * edge), -0.04 - (1 - edge) * 0.05)] }); }
    for (const side of [1, -1]) M.grid(nu, M.seg(8, 4), (u, v, i) => { const cl = cols[i], p = spline(cl.pts, v), q = side > 0 ? p : [p[0] * 0.93, p[1], K.C[2] + (p[2] - K.C[2]) * 0.93]; return { p: A.W(q), w: wf(p, cl.a), c: shade(c, side > 0 ? lerp(0.8, 0.95, v) : 0.6), uv: [u * A.S * 5, v * (L + 0.6) * A.S], ao: side > 0 ? 0.85 : 0.6 }; }, { flip: side > 0 });
    const n = M.seg(8, 5);
    for (const k of [1, -1]) for (let i = 0; i < n; i++) {
      const t = i / (n - 1), j = R(), lift = 0.02 + 0.025 * (i % 2);
      const q = (a, b, e = lift) => K.at(k * a, b, Math.max(0.04, V(k * a, b)) + e);
      // front locks rise from the parting in a roll and fall over the ears; later ones comb back over the crown
      const aE = lerp(a0 + 0.08, PI - 0.08, t), s = t * 1.5;
      const aS = s < 1 ? lerp(0.03, 0.5, ss(0.6, 1, s)) : lerp(0.5, 2.9, (s - 1) * 2), bS = s < 1 ? lerp(0.55, 1.45, s) : lerp(1.45, 1.15, (s - 1) * 2);
      const f = 1 - ss(0, 0.55, t), pts = [q(aS, bS, -0.04)];
      for (let m = 1; m <= 5; m++) { const u = m / 5, a = lerp(aS, aE, u ** 0.9), b = lerp(bS, -0.1, u ** 1.6) + 0.14 * f * Math.sin(Math.min(1, u * 1.6) * PI);
        pts.push(q(a, Math.min(1.5, b), lift * Math.min(1, vol) + 0.35 * roll * f * Math.sin(u * PI))); }
      pts.push(...hang(k * aE, lenAt(aE) * (0.93 + 0.12 * j), lift, j));
      lock(A, pts, { w: 0.3 * (0.9 + 0.2 * R()), th: (0.1 + 0.04 * f) * Math.min(1, vol), taper: u => (0.45 + 0.55 * ss(0, 0.18, u)) * (1 - ss(0.75, 1.0, u) * 0.88), ...lc(0.94 + 0.12 * R()), n: M.seg(13, 8), soft: 0.7, wf: p => wf(p, k * aE) });
    }
    // lower layer combed straight back from the temples
    const n2 = M.seg(3, 2);
    for (const k of [1, -1]) for (let i = 0; i < n2; i++) {
      const t = i / Math.max(1, n2 - 1), aS = lerp(0.75, 1.2, t), bS = line(aS) + 0.06, aE = lerp(2.3, 1.75, t);
      const q = (a, b, e) => K.at(k * a, b, Math.max(0.04, V(k * a, b)) + e);
      lock(A, [q(aS, bS, -0.03), q(aS + 0.3, bS + 0.1, 0.04), q(lerp(aS, aE, 0.7), 0.1, 0.03), q(aE, -0.1, 0.03), ...hang(k * aE, lenAt(aE) * 0.95, 0.03, t)], { w: 0.24, th: 0.08 * Math.min(1, vol), ...lc(0.92 + 0.1 * R()), hold: 0.75, n: M.seg(10, 6), soft: 0.7, wf: p => wf(p, k * aE) });
    }
  },
  long(X) { const { A, st } = X; cap(A, { front: 0.52, side: 0.05, back: -0.5, vol: 0.1, peak: 0, ...st }); swept(X, { lift: 0.1, part: st.part ?? 0.0, b0: 0.1, b1: -0.3, ...(st.sw || {}) }); if (st.fr) fringe(X, st.fr); X.wf = curtain(A, X, { len: st.len ?? 1.8, a0: st.a0 ?? 1.05, ...(st.cur || {}), ...pick(st) }); },
  bob(X) { const { A, st } = X; cap(A, { front: 0.5, side: 0.0, back: -0.5, vol: 0.13, ...st }); swept(X, { lift: 0.13, part: st.part ?? 0.3 }); fringe(X, { n: 7, low: 0.3, sweep: 0.4, puff: 0.08, span: 0.9, ...(st.fr || {}) }); curtain(A, X, { len: st.len ?? 0.55, a0: 1.0, vol: 0.14, flare: 0.12, w: 0.28, th: 0.12, hold: 0.7, ...pick(st) }); },
  wavy(X) { STYLES.long({ ...X, st: { wave: 0.07, ripple: 0.15, curl: 0.12, flare: 0.3, ...X.st } }); },
  // Fiona: voluminous rounded bob swept back into a braid
  fiona(X) {
    const { A, K, M, st, R, lc, c } = X;
    const line = a => { const x = Math.abs(a); return lerp(lerp(0.5, -0.25, ss(0.15, 1.25, x)), -0.7, ss(1.5, 2.6, x)); };
    const V = (a, b) => 0.1 + 0.13 * ss(0.2, 1.3, Math.abs(a)) * gauss(b - 0.0, 0.65) + 0.05 * gauss(Math.abs(a) - 0.45, 0.3) * gauss(b - 0.55, 0.3) - 0.06 * gauss(a, 0.08) * ss(0.4, 0.8, b);
    cap(A, { line, vol: (a, b, t) => V(a, b) * (0.5 + 0.5 * ss(0, 0.3, t)), clump: 0.1 });
    // rounded bob mass under the locks
    M.ball(A.W([0, -0.05, -0.3]), [0.9 * A.S, 0.8 * A.S, 0.72 * A.S], { nu: M.seg(20, 10), nv: M.seg(14, 8), c: (p, d) => shade(c, 0.95 + 0.2 * (d[1] * 0.5 + 0.5)), k: d => 1 + 0.025 * Math.sin(Math.atan2(d[0], d[1]) * 16) - 0.12 * ss(0.3, 1, d[2]) });
    const n = M.seg(11, 6);
    // keep locks on the outside of the bob mass
    const out = (p, e) => { const d = [p[0] / 0.9, (p[1] + 0.05) / 0.8, (p[2] + 0.3) / 0.72], l = len(d), m = 1 + e; return l < m && d[2] < 0.6 ? [d[0] / l * m * 0.9, d[1] / l * m * 0.8 - 0.05, d[2] / l * m * 0.72 - 0.3] : p; };
    for (const k of [1, -1]) for (let i = 0; i < n; i++) {
      const t = i / (n - 1), b = ss(0.4, 1, t), e = 0.04 + 0.03 * (i % 2);
      const q = (a, b, e = 0.03) => K.at(k * a, b, V(k * a, b) + e);
      // the last locks run over the crown and down the back, so the whole head is covered
      const pts = [q(0.03 + 2.4 * ss(0.7, 1, t), lerp(0.55, 1.45, Math.min(1, t * 1.3)), -0.02), q(lerp(0.4, 1.0, t) + 1.7 * b * b, lerp(0.62, 1.3, t), 0.06), out(q(lerp(0.95, 1.6, t) + 1.3 * b, lerp(0.3, 0.95, t), 0.07), e),
        out(q(lerp(1.35, 2.0, t) + 1.0 * b, lerp(-0.25, 0.5, t), 0.1), e), out(q(lerp(1.9, 2.5, t) + 0.55 * b, lerp(-0.55, 0.0, t), 0.16), e), q(3.0, -0.6, 0.12)];
      lock(A, pts, { w: 0.28, th: 0.1, ...lc(0.94 + 0.12 * R()), hold: 0.85, n: M.seg(11, 6), soft: 0.75 });
    }
    // loose strands framing the face
    for (const k of [1, -1]) lock(A, [K.at(k * 0.5, 0.5, 0.12), K.at(k * 0.9, 0.2, 0.16), K.at(k * 1.08, -0.2, 0.14), K.at(k * 1.1, -0.45, 0.1)], { w: 0.1, th: 0.05, ...lc(1.05) });
    const b0 = K.at(PI, -0.6, 0.15);
    if (st.braid !== false) braid(X, [b0, add(b0, [0, -0.5, -0.35]), add(b0, [0, -1.3, -0.6]), add(b0, [0, -2.1, -0.65]), add(b0, [0, -2.7, -0.65])], { r: 0.24, tie: '#3d6a3a' });
  },
  bun(X) { const { K, st } = X, b = st.bunB ?? 0.5, r = st.bunR ?? 0.36; combed(X, { ...st, vol: st.vol ?? 0.08, to: [PI, b] }); bun(X, K.at(PI, b, r * 0.55), r, { sy: st.sy }); if (st.fr) fringe(X, st.fr); },
  updo(X) { // tall regal updo
    const { A, K, st, M, c, R, lc } = X; cap(A, { front: 0.54, side: 0.1, back: -0.5, vol: (a, b, t) => 0.1 * ss(0, 0.3, t) + 0.12 * ss(0.3, 1.2, b), ...st });
    const h = st.tall ?? 0.5; bun(X, add(K.at(PI, 1.2, 0.1), [0, h * 0.4, -0.1]), 0.55, { sy: 0.8 + h * 0.5 }); bun(X, K.at(PI, 0.2, 0.15), 0.36);
    for (const k of [1, -1]) for (let i = 0; i < 5; i++) { const t = i / 4; lock(A, [K.at(k * lerp(0.1, 1.3, t), lerp(0.62, 0.15, t), 0.03), K.at(k * lerp(0.4, 1.5, t), lerp(0.95, 0.5, t), 0.24), K.at(k * lerp(1.6, 2.2, t), lerp(1.2, 0.8, t), 0.3), add(K.at(PI, 1.2, 0.1), [k * 0.3, h * 0.4, 0])], { w: 0.24, th: 0.1, ...lc(1 + 0.1 * R()), hold: 0.7 }); }
  },
  pony(X) { const { A, K, st, M, hb } = X; combed(X, { ...st, vol: st.vol ?? 0.08, to: [PI, st.pb ?? 0.35] }); if (st.fr) fringe(X, st.fr);
    const b0 = K.at(PI, st.pb ?? 0.35, 0.08), L = st.len ?? 1.6, pts = [b0, add(b0, [0, 0.05, -0.35]), add(b0, [0, -L * 0.45, -0.55]), add(b0, [0, -L, -0.5])];
    const W = pts.map(A.W), ids = springChain(M, 'pony', 'head', W, { k: 40, d: 5, g: 0.8 }), wf = alongW(ids, W, hb, 0.4);
    M.ball(A.W(b0), 0.16 * A.S, { nu: 8, nv: 6 });
    if (st.tie) { const cur = M.mats[M.cur]; M.use(mat('cloth', st.tie), 'head'); M.tube([A.W(mix(pts[0], pts[1], 0.2)), A.W(mix(pts[0], pts[1], 0.6))], 0.15 * A.S, { nu: 8, nv: 1, cap0: true, cap1: true }); M.use(cur, 'head'); }
    for (let i = 0; i < 5; i++) { const o = [(R1(i) - 0.5) * 0.25, 0, (R1(i + 9) - 0.5) * 0.2]; lock(A, pts.map((p, j) => add(p, mul(o, j / 2))), { w: 0.17, th: 0.12, wf: p => wf(A.W(p)), ...X.lc(0.9 + i * 0.05), taper: t => (0.5 + 0.7 * Math.sin(Math.min(1, t * 1.3) * PI * 0.6)) * (1 - ss(0.6, 1, t) * 0.9) }); } },
  pigtails(X) { const { A, K, st, M, hb } = X; cap(A, { front: 0.5, side: 0.05, back: -0.7, vol: 0.09, clump: 0.08, ...st }); fringe(X, { n: 7, low: 0.36, sweep: 0.15, center: true, hold: 0.6, jit: 0.06, ...(st.fr || {}) });
    for (const k of [1, -1]) { const b0 = K.at(k * 1.9, st.pb ?? -0.1, 0.05), L = st.len ?? 1.0, pts = [b0, add(b0, [k * 0.25, -0.15, -0.05]), add(b0, [k * 0.35, -L * 0.55, -0.05]), add(b0, [k * 0.35, -L, 0.0])];
      M.ball(A.W(b0), 0.16 * A.S, { nu: 8, nv: 6 });
      if (st.braids) braid(X, pts, { r: 0.15, name: 'pig' + (k > 0 ? 'L' : 'R'), tie: st.tie }); else { const W = pts.map(A.W), ids = springChain(M, 'pig' + (k > 0 ? 'L' : 'R'), 'head', W, { k: 50, d: 5, g: 0.8 }), wf = alongW(ids, W, hb, 0.4); lock(A, pts, { w: 0.18, th: 0.16, wf: p => wf(A.W(p)), ...X.lc(), taper: t => (0.5 + 0.6 * Math.sin(t * PI * 0.8)) * (1 - ss(0.7, 1, t) * 0.8) }); } } },
  braid(X) { const { K, st } = X; combed(X, { ...st, vol: st.vol ?? 0.1, to: [PI, -0.4] }); if (st.fr) fringe(X, st.fr);
    const b0 = K.at(PI, -0.4, 0.1), L = st.len ?? 2.5, n = Math.max(3, Math.round(L / 0.9)), pts = [b0];
    for (let i = 1; i <= n; i++) { const t = i / n; let p = add(b0, [0, -L * t, -0.3 * Math.sin(Math.min(1, t * 3) * PI / 2) - (st.away ?? 0.1) * t]); if (st.path) p = st.path(p, t, b0); pts.push(p); }
    braid(X, pts, { r: st.r ?? 0.17, tie: st.tie, k: 35, n: st.n, end: st.end }); },
  // Rapunzel-length braid is `braid` with a long len.
  curly(X) { // one lumpy mass of curls, optionally hanging below the ears
    const { A, K, st, M, c } = X, line = hairline({ front: 0.55, side: -0.05, back: -0.7, ...st }), puff = st.puff ?? 0.16, r = st.r ?? 0.17, L = st.len || 0;
    const f = 0.55 / r, lump = p => { const q = [p[0] * f, p[1] * f, p[2] * f]; return Math.abs(Math.sin(q[0] * 2.1 + Math.sin(q[1] * 1.7)) * Math.sin(q[1] * 2.3 + Math.sin(q[2] * 1.9)) * Math.sin(q[2] * 2.0 + Math.sin(q[0] * 1.5))); };
    const nu = M.seg(56, 24), nv = M.seg(L ? 28 : 20, 10);
    M.grid(nu, nv, (u, v) => {
      const a = lerp(-PI, PI, u), x = Math.abs(a), hang = L ? ss(0.9, 1.4, x) : 0, b0 = lerp(line(a), -0.25, hang), split = L ? 0.35 : 0;
      let p, edge;
      if (v < split) { const t = 1 - v / split, e = K.at(a, b0, puff), rr = 1 + 0.08 * Math.sin(t * PI) - 0.25 * ss(0.7, 1, t); p = [e[0] * rr, e[1] - L * hang * t, K.C[2] + (e[2] - K.C[2]) * rr]; edge = 1 - ss(0.8, 1, t) * 0.5; if (hang < 0.5) { p = K.at(a, b0, puff * 0.3 * (1 - t)); edge = 0.3 * (1 - t); } }
      else { const t = (v - split) / (1 - split), b = lerp(b0, PI / 2, t); edge = Math.max(hang, ss(0, 0.25, t)); p = K.at(a, b, puff * (0.3 + 0.7 * edge) * (1 + (st.top || 0) * ss(0.6, 1.5, b))); }
      const l = lump(p) ** 0.6, d = norm(sub(p, [0, Math.min(p[1], K.C[1]), K.C[2]]));
      p = madd(p, d, (l - 0.3) * r * 0.7 * edge - (v === 0 ? 0.06 : 0));
      return { p: A.W(p), c: shade(c, 0.6 + 0.6 * l), ao: 0.7 + 0.3 * l, uv: [a * A.S * 2, v * A.S * 3] };
    }, { wrap: true });
    const cc = shade(c, 0.7); for (let i = A.base; i < A.base + A.count; i++) { const q = sub(A.L(M.pos(i)), K.C), a = Math.atan2(q[0], q[2]), b = Math.atan2(q[1], Math.hypot(q[0], q[2])); const k = ss(line(a) - 0.03, line(a) + 0.06, b); if (k > 0) for (let j = 0; j < 3; j++) M.C[i * 3 + j] = lerp(M.C[i * 3 + j], cc[j], k); }
  },
  // bald on top with a fringe around the back (Merlin, monks, old men)
  fringe(X) { const { A, K, st, M, R, lc } = X; const a0 = st.a0 ?? 1.3, hi = st.high ?? 0.3, wrapA = a => (a > PI ? a - TAU : a);
    const edge = a => ss(a0, a0 + 0.35, Math.abs(wrapA(a)));
    const lo = a => lerp(-0.35, -0.8, ss(1.5, 2.6, Math.abs(wrapA(a)))), top = a => lerp(lo(a) + 0.25, hi, edge(a));
    cap(A, { a0, a1: TAU - a0, line: lo, bMax: top, vol: (a, b, t) => 0.13 * Math.sin(t * PI) * (0.3 + 0.7 * edge(a)) - 0.01, noTuck: true, clump: 0.1 });
    if (st.len) curtain(A, X, { len: st.len, a0: a0 + 0.1, top: -0.1, vol: 0.1, w: 0.2, th: 0.08, flare: 0.25, wave: 0.05, n: M.seg(12, 6) });
    else { const n = M.seg(14, 8); for (let i = 0; i < n; i++) { const a = lerp(a0 + 0.2, TAU - a0 - 0.2, i / (n - 1)), aa = wrapA(a), k = Math.sign(aa); lock(A, [K.at(aa, top(aa) - 0.05, 0.0), K.at(aa + k * 0.1, lerp(top(aa), lo(aa), 0.4), 0.14), K.at(aa + k * 0.2, lo(aa) + 0.05, 0.05)], { w: 0.22, th: 0.07, ...lc(0.92 + 0.16 * R()), hold: 0.6, n: 5 }); } } },
  // powdered barrister wig / royal wig with rolls
  wig(X) { const { A, K, st, M, c } = X; cap(A, { front: 0.52, side: 0.0, back: -0.6, vol: (a, b, t) => 0.12 + 0.12 * ss(0.5, 1.3, b) * ss(0, 0.5, t) + 0.1 * gauss(Math.abs(a) - 0.4, 0.3) * ss(0.6, 1, b) });
    const rows = st.rows ?? 4;
    for (const k of [1, -1]) for (let i = 0; i < rows; i++) { const y = 0.25 - i * 0.27, r = 0.15; const p = K.at(k * 1.75, 0.0, 0.16 + i * 0.03); const c0 = [p[0], y - (st.drop || 0), p[2]];
      M.tube([A.W(add(c0, [k * -0.05, 0, 0.5])), A.W(add(c0, [k * 0.08, 0, -0.55]))], r * A.S, { nu: M.seg(10, 6), nv: 3, round0: 0.4, round1: 0.4, c: (t, a) => shade(c, 0.8 + 0.25 * Math.sin(a * 3 + t * 8)) }); }
    for (let i = 0; i < rows + 1; i++) { const y = 0.3 - i * 0.27, p = K.at(PI, 0, 0.15 + i * 0.02); M.tube([A.W([-0.6, y, p[2] + 0.2]), A.W([0, y, p[2] - 0.05]), A.W([0.6, y, p[2] + 0.2])], 0.15 * A.S, { nu: M.seg(8, 6), nv: 6, round0: 0.4, round1: 0.4 }); } },
  // tall 18th century pouf
  pouf(X) { const { A, K, st, M, c } = X; cap(A, { front: 0.52, vol: 0.12 }); const h = st.tall ?? 1.6;
    M.grid(M.seg(20, 10), M.seg(14, 7), (u, v) => { const a = u * TAU, y = lerp(0.1, 1 + h, v), r = (0.95 * Math.sin(Math.min(1, 0.25 + v * 0.95) * PI) ** 0.5 + 0.05) * (1 + 0.06 * Math.sin(v * 30 + a * 2)) * (v > 0.97 ? 0.3 : 1); const zc = -0.15 - 0.1 * v; return { p: A.W([Math.sin(a) * r * 0.95, y, zc + Math.cos(a) * r * (Math.cos(a) > 0 ? lerp(0.75, 0.9, v) : 1.05)]), c: shade(c, 0.8 + 0.25 * Math.sin(v * 30 + a * 2) * 0.5 + 0.2 * v) }; }, { wrap: true });
    for (const k of [1, -1]) for (let i = 0; i < 2; i++) M.tube([A.W([k * 0.85, 0.1 - i * 0.28, 0.2]), A.W([k * 0.9, 0.1 - i * 0.28, -0.6])], 0.15 * A.S, { nu: 8, nv: 2, round0: 0.4, round1: 0.4 }); },
  spiky(X) { const { A, K, st, M, R, lc } = X; cap(A, { vol: 0.08, ...st }); const n = Math.round(18 * Math.max(0.6, M.detail)); for (let i = 0; i < n; i++) { const a = -PI + TAU * ((i * 0.618) % 1), b = lerp(0.55, 1.5, (i * 0.755) % 1), p = K.at(a, b, 0.0), d = norm(add(dirAB(a, b), [0, 0.6, -0.2])), L = (st.len ?? 0.4) * (0.75 + 0.4 * R()); lock(A, [p, madd(p, d, L * 0.5), madd(p, d, L)], { w: 0.22, th: 0.17, ...lc(0.9 + 0.2 * R()), taper: t => 1 - t * 0.95, n: 4, soft: 0.3 }); } },
  slick(X) { // combed straight back, strands running front to nape
    const { A, K, st, M, c } = X, ln = hairline({ front: 0.56, side: 0.12, back: -0.7, temple: 0.1, ...st }), q = st.quiff ?? 1, vol = st.vol ?? 0.07;
    const V = (a, b) => vol + 0.1 * q * gauss(b - 0.9, 0.32) * ss(1.3, 0, Math.abs(a)) + 0.02 * ss(0.5, 1.4, b);
    const nu = M.seg(48, 24), nv = M.seg(14, 8);
    M.grid(nu, nv, (u, v, i) => { const a = lerp(-PI, PI, u), t = v ** 1.3, b = lerp(ln(a), PI / 2, t), off = lerp(-0.01, V(a, b), ss(0, 0.15, t));
      const p = K.at(a, b, off), d = norm(sub(p, K.C)), along = Math.atan2(d[1], d[2]), s = Math.sin(d[0] * 60);
      const pp = madd(p, d, 0.008 * s * ss(0.1, 0.3, t));
      return { p: A.W(pp), c: shade(c, (0.85 + 0.2 * ss(0, 0.6, t)) * (1 + 0.12 * s)), uv: [d[0] * A.S * 2.5, (along < 0 && d[2] < 0 ? along + TAU : along) * A.S * 1.5] }; }, { wrap: true });
    const cc = shade(c, 0.8); for (let i = A.base; i < A.base + A.count; i++) { const r = sub(A.L(M.pos(i)), K.C), a = Math.atan2(r[0], r[2]), b = Math.atan2(r[1], Math.hypot(r[0], r[2])); const k = ss(ln(a) - 0.03, ln(a) + 0.06, b); if (k > 0) for (let j = 0; j < 3; j++) M.C[i * 3 + j] = lerp(M.C[i * 3 + j], cc[j], k); }
  },
  // Farquaad bowl / pageboy
  bowl(X) { const { A, K, st, M, c } = X; const low = st.low ?? -0.55, fr = st.front ?? 0.32, vol = st.vol ?? 0.12, a0 = st.a0 ?? 0.85, bulge = st.bulge ?? 0.06;
    const nu = Math.round(M.seg(40, 20) / 4) * 4, nd = M.seg(8, 4), nh = M.seg(5, 3), nv = nd + nh + 2;
    const cols = [];
    for (let i = 0; i <= nu; i++) {
      const a = lerp(-PI, PI, i / nu), x = Math.abs(a), hang = ss(a0 - 0.08, a0 + 0.08, x), bE = lerp(fr + 0.1, 0.05, hang);
      const e = K.at(a, bE, vol * 1.15), r0 = Math.hypot(e[0], e[2] - K.C[2]), dx = e[0] / r0, dz = (e[2] - K.C[2]) / r0;
      const yEnd = lerp(e[1] - 0.13, low, hang), pts = [];
      for (let j = 0; j <= nd; j++) { const s = j / nd; pts.push([K.at(a, lerp(PI / 2, bE, s), vol * (0.85 + 0.3 * s)), 0.9 + 0.15 * Math.sin(s * PI)]); }
      for (let j = 1; j <= nh; j++) { const q = j / nh, rr = r0 * (1 + bulge * hang * Math.sin(q * PI * 0.85) + (st.flare || 0) * hang * q) - 0.03 * ss(0.7, 1, q); pts.push([[dx * rr, lerp(e[1], yEnd, q), K.C[2] + dz * rr], 1.0 - 0.12 * q]); }
      const last = pts[pts.length - 1][0], rl = Math.hypot(last[0], last[2] - K.C[2]);
      pts.push([[dx * (rl - vol * 0.7), yEnd + 0.02, K.C[2] + dz * (rl - vol * 0.7)], 0.55]);
      pts.push([[dx * (rl - vol * 1.6), yEnd + 0.2, K.C[2] + dz * (rl - vol * 1.6)], 0.4]);
      cols.push({ a, pts });
    }
    M.grid(nu, nv, (u, v, i, j) => { const { a, pts } = cols[i], [p, k] = pts[j]; return { p: A.W(p), c: shade(c, k * (i % 2 ? 0.9 : 1.05)), ao: j > nd + nh ? 0.6 : 1, uv: [a * A.S * 1.5, v * A.S * 2] }; }, { wrap: true, flip: true });
    const cc = shade(c, 0.7), ln = hairline({ front: fr + 0.05, side: -0.3, back: -0.8, temple: 0 });
    for (let i = A.base; i < A.base + A.count; i++) { const q = sub(A.L(M.pos(i)), K.C), a = Math.atan2(q[0], q[2]), b = Math.atan2(q[1], Math.hypot(q[0], q[2])); const k = ss(ln(a) - 0.03, ln(a) + 0.06, b); if (k > 0) for (let j = 0; j < 3; j++) M.C[i * 3 + j] = lerp(M.C[i * 3 + j], cc[j], k); } },
  tuft(X) { const { A, K, st, lc } = X; for (let i = 0; i < (st.n || 5); i++) { const a = (i - 2) * 0.5, p = K.at(a, 1.2, 0); lock(A, [p, add(p, [a * 0.1, 0.25, 0.1]), add(p, [a * 0.25, 0.3, 0.35]), add(p, [a * 0.3, 0.12, 0.45])], { w: 0.09, th: 0.05, ...lc() }); } },
  custom(X) { X.st.fn(X, LIB); },
};
const R1 = i => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
const pick = st => { const o = {}; for (const k of ['len', 'a0', 'flare', 'wave', 'ripple', 'curl', 'w', 'th', 'sideLen', 'gather', 'back', 'hold', 'n', 'push']) if (st[k] !== undefined) o[k] = st[k]; return o; };
export const LIB = { mane, combed, curtain, swept, fringe, crop, braid, bun, cap, lock, hairline, skull };

// ---------------------------------------------------------------- facial hair
export function beard(A, st = {}) {
  const M = A.M, P = A.H.P, m = st.mat || mat('hair', st.col || '#4a3020', { scale: 12, wear: 0, fur: 0.5 }); M.use(m, 'head');
  const c = m.c, R = rng(st.seed || 3), Mo = A.H.mouth, my = Mo ? Mo.c[1] : -0.55, mw = Mo ? Mo.w : 0.25, mz = Mo ? Mo.c[2] : 0.8;
  const style = st.style || 'full', lc = (k = 1) => ({ c0: shade(c, 0.85 * k), c1: shade(c, 1.08 * k) });
  const jaw = M.b('jaw'), hb = M.b('head');
  const wf = p => A.faceW(p);
  const onF = (x, y, off = 0) => { const p = A.front(x, y, -0.1); return off ? madd(p, A.nrm(p), off) : p; };
  // moustache
  if (style !== 'goatee' && style !== 'chin' && st.stache !== false) {
    const big = st.stache ?? (style === 'stache' ? 1 : 1), droop = st.droop ?? 0.12, curl = st.curl ?? 0, L = (st.slen ?? 1.25) * mw;
    for (const k of [1, -1]) {
      const y0 = my + (st.sy ?? (Mo?.lipU ?? 0.05) + (st.mass ? 0.02 : 0.045)), pts = [onF(k * (st.mass ? -0.03 : 0.01), y0 + 0.01, 0.02), onF(k * L * 0.45, y0, 0.05 * big), onF(k * L * 0.9, y0 - droop * 0.5, 0.05 * big)];
      const e = onF(k * L * 1.05, y0 - droop, 0.05);
      if (curl) { pts.push(add(e, [k * 0.1, -0.02, 0.02])); pts.push(add(e, [k * (0.16 + curl * 0.1), 0.06 + curl * 0.05, 0])); pts.push(add(e, [k * (0.12 + curl * 0.1), 0.12 + curl * 0.08, 0])); }
      else if (st.mass) { pts[2] = onF(k * L * 0.85, y0 - droop * 0.35, 0.06 * big); pts.push(onF(k * L * 1.05, y0 - droop, 0.08 * big)); pts.push(add(onF(k * L * 1.0, y0 - droop - 0.1, 0.1), [0, -0.25, 0.08])); }
      else pts.push(add(e, [k * 0.04, -droop * 0.6, -0.01]));
      lock(A, pts, { w: 0.075 * big, th: 0.05 * big, out: [k * 0.3, 0.3, 1], soft: 0.4, wf: p => wmix([hb, 1], wf(p), 0.5), ...lc(), taper: t => (0.6 + 0.5 * Math.sin(Math.min(1, t * 1.5) * PI * 0.5)) * (1 - ss(0.5, 1, t) * 0.9), n: M.seg(8, 4) });
    }
  }
  if (style === 'stache') return;
  const L = st.len ?? (style === 'long' ? 1.6 : style === 'short' ? 0.15 : style === 'goatee' ? 0.4 : 0.5), full = style !== 'goatee' && style !== 'chin';
  const chin = onF(0, (P.chy ?? -0.85), 0);
  // shell over the jaw, sampled on the face surface
  const C = [0, my + 0.1, 0.05];
  const span = full ? (st.span ?? 1.5) : (st.span ?? 0.42);
  const chinY = P.chy ?? -0.85;
  // top edge height by azimuth: under the lower lip in front, rising to the sideburn
  const lipY = my - (Mo?.lipD ?? 0.06) - (st.gap ?? 0.05);
  const topY = a => { const x = Math.abs(a); return full ? lerp(lipY, st.cheekY ?? (my + 0.4), ss(mw * 1.4, 1.4, x) ** 1.5) : lipY - 0.02 - x * 0.1; };
  const thick = st.thick ?? (style === 'short' ? 0.045 : full ? 0.09 : 0.05);
  const nu = M.seg(full ? 24 : 8, 6), nv = M.seg(9, 5);
  const sAt = (a, b, off) => { const d = dirAB(a, b); return madd(C, d, Math.min(1.4, A.sc.cast(C, d, 2)) + off); };
  const bFor = (a, y) => { let b = 0; for (let i = 0; i < 4; i++) { const p = sAt(a, b, 0), r = Math.hypot(p[0] - C[0], p[2] - C[2]); b = Math.atan2(y - C[1], r); } return b; };
  const bw = p => { const w = wf(p); return p[1] < my - 0.08 && Math.abs(p[0]) < 0.55 ? wmix(w, [jaw, 1], 0.75 * ss(my - 0.08, my - 0.2, p[1])) : w; };
  const cols = []; for (let i = 0; i <= nu; i++) { const a = lerp(-span, span, i / nu); cols.push([a, bFor(a, topY(a))]); }
  M.grid(nu, nv, (u, v, i) => { const [a, b0] = cols[i], b1 = -1.3, b = lerp(b0, b1, v); const edge = Math.min(ss(0, 0.3, v), ss(1, 0.8, Math.abs(u * 2 - 1)), ss(1, 0.8, v));
    const p = sAt(a, b, thick * edge * (1 + 0.25 * noise(a * 8, b * 4, 2)) * (0.7 + 0.7 * v) - 0.015 * (1 - edge) + 0.004); return { p: A.W(p), w: bw(p), c: shade(c, 0.85 + 0.2 * v + 0.08 * noise(a * 20, b * 3, 1)), uv: [a * A.S * 1.5, v * A.S] }; }, { flip: true });
  if (L > 0.2 && st.mass) { // one broad sculpted mass hanging from the jawline
    const wid = st.width ?? 0.5, deep = st.deep ?? 0.24, y0 = my - 0.1, y1 = chin[1] - L;
    const zAt = t => { const y = lerp(y0, y1, t); let p = [0, y, chin[2] - deep * 0.9 + (st.fwd ?? 0.1) * ss(0, 0.3, t)]; if (st.push && t > 0.1) p = st.push(p, t); return p[2]; };
    const zs = []; for (let i = 0; i <= 12; i++) zs.push(Math.max(zAt(i / 12), i ? zs[i - 1] - 0.08 : -9));
    const ctr = t => [0, lerp(y0, y1, t), lerp(zs[Math.min(11, Math.floor(t * 12))], zs[Math.min(11, Math.floor(t * 12)) + 1], t * 12 - Math.min(11, Math.floor(t * 12)))];
    const n = Math.max(2, Math.min(4, Math.round(L / 1.2))), pts = Array.from({ length: n + 1 }, (_, i) => A.W(ctr(lerp(0.15, 1, i / n))));
    const ids = springChain(M, 'beard', 'jaw', pts, { k: 50, d: 6, g: 0.6, lim: 0.4 }), f = alongW(ids, pts, jaw, 0.5), ch = M.has('chest') ? M.w('chest') : [jaw, 1];
    const w8 = t => wmix(t < 0.15 ? [jaw, 1] : f(A.W(ctr(t))), ch, (st.rest ?? 0.8) * ss(0.15, 0.5, t));
    const prof = t => (0.8 + 0.2 * ss(0, 0.2, t)) * (1 - (st.taper ?? 0.85) * ss(st.hold ?? 0.4, 1.02, t) ** 1.3);
    const surf = (t, a, e = 0) => { const k = prof(t), q = ctr(t), g = 1 + 0.07 * Math.sin(a * 11 + t * 5) + 0.05 * noise(a * 3, t * 6, 1); return [Math.sin(a) * (wid * k * g + e), q[1], q[2] + Math.cos(a) * (deep * Math.max(k, 0.3) * g + e)]; };
    const nu2 = M.seg(24, 12), roots = [];
    for (let i = 0; i <= nu2; i++) { const a = lerp(-PI, PI, i / nu2), aa = clamp(a, -1.45, 1.45), s = sAt(aa, lerp(bFor(aa, topY(aa)), -1.3, 0.25), thick * 0.6); roots.push(Math.abs(a) > 1.45 ? mix(s, [0, chin[1], chin[2] - 0.55], ss(1.45, PI, Math.abs(a))) : s); }
    M.grid(nu2, M.seg(16, 8), (u, v, i) => { const a = lerp(-PI, PI, u), t = v; let p = surf(t, a); if (v < 0.25) p = mix(roots[i], p, ss(0, 0.25, v));
      return { p: A.W(p), w: v < 0.12 ? wmix(bw(p), [jaw, 1], ss(0, 0.12, v)) : w8(t), c: shade(c, 0.82 + 0.15 * Math.sin(a * 11 + t * 5) + 0.1 * t), uv: [a * A.S * 1.5, t * L * A.S] }; }, { wrap: true, flip: true, cap1: true });
    const cnt = M.seg(st.n ?? 12, 5);
    for (let i = 0; i < cnt; i++) { const a = lerp(-1.7, 1.7, (i + 0.5) / cnt), t0 = 0.08 + R() * 0.3, t1 = Math.min(1, t0 + 0.4 + R() * 0.5), sw = (R() - 0.5) * 0.3;
      lock(A, [0, 0.33, 0.66, 1].map(u => surf(lerp(t0, t1, u), a + sw * u, u === 0 ? -0.03 : 0.02)), { w: 0.13, th: 0.05, out: [Math.sin(a), 0, Math.cos(a)], ctr: [0, lerp(y0, y1, 0.5), ctr(0.5)[2] - 0.2], soft: 0.6, wf: p => w8(clamp((y0 - p[1]) / (y0 - y1))), ...lc(0.95 + 0.15 * R()), hold: 0.5, wave: st.wave ?? 0.1 }); }
    return;
  }
  if (L > 0.2) {
    const root = [0, chin[1] - 0.02, chin[2] - 0.2], n = Math.max(2, Math.round(L / 0.6) + 1), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; let p = [0, root[1] - L * t, root[2] + (st.fwd ?? 0.12) * Math.min(1, L) * Math.sin(t * PI * 0.6)]; if (st.push && i) p = st.push(p, t); pts.push(p); }
    let w8 = () => [jaw, 1];
    if (L > 0.6) { const W = pts.map(A.W), ids = springChain(M, 'beard', 'jaw', W, { k: 50, d: 6, g: 0.6, lim: 0.5 }); w8 = alongW(ids, W, jaw, 0.5);
      // very long beards rest on the chest instead of swinging with the jaw
      if (st.rest && M.has('chest')) { const f = w8, ch = M.w('chest'), y0 = W[0][1]; w8 = p => wmix(f(p), ch, st.rest * ss(0.3, 1.6, (y0 - p[1]) / A.S)); } }
    const wid = (st.width ?? (full ? 0.42 : 0.12)), cnt = full ? M.seg(st.n ?? 11, 5) : 3;
    // core
    const tp = st.taper ?? 0.8;
    M.tube(t => A.W(spline(pts, t)), t => [wid * A.S * (1 - t ** (st.tp ?? 1) * tp) * (0.85 + 0.15 * ss(0, 0.15, t)), (full ? 0.12 + thick * 0.8 : 0.08) * (st.deep ?? 1) * A.S * (1 - t * 0.7)], { nu: M.seg(12, 6), nv: M.seg(L > 2 ? 14 : 8, 4), up: [0, 0, 1], w: (t, a, p) => w8(p), c: t => shade(c, 0.85 + 0.15 * t), round1: 0.5, round0: 0.6, shape: (a, t) => 1 + 0.08 * Math.sin(a * 9 + t * 3) });
    for (let i = 0; i < cnt; i++) {
      const s = cnt === 1 ? 0 : i / (cnt - 1) * 2 - 1, a = s * span * 0.8, p0 = sAt(a, lerp(bFor(a, topY(a)), -1.3, 0.55), thick * 0.9), ln = L * (1 - Math.abs(s) * (st.square ?? 0.45)) * (0.85 + 0.3 * R());
      const q = [1, 2, 3].map(j => { const t = j / 3, cp = spline(pts, Math.min(1, t * ln / L)); return [lerp(p0[0], s * wid * (st.spread ?? 0.5) + (st.fork ? Math.sign(s) * st.fork * t : 0), t), lerp(p0[1], root[1] - ln, t), lerp(p0[2], cp[2] + (full ? 0.12 + thick * 0.6 : 0.07) * (st.deep ?? 1) - Math.abs(s) * (full ? 0.12 : 0.03), Math.min(1, t * 1.5))]; });
      lock(A, [p0, ...q], { w: full ? 0.19 : 0.1, th: 0.08, out: [s * 0.6, 0, 1], ctr: [0, root[1] - L * 0.4, root[2] - 0.3], soft: 0.5, wf: p => (p[1] > root[1] - 0.05 ? bw(p) : w8(A.W(p))), ...lc(0.9 + 0.2 * R()), hold: 0.5, wave: st.wave ?? 0.1, n: L > 2 ? M.seg(14, 6) : undefined });
    }
  }
}
