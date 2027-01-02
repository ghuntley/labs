// Wardrobe: garments fitted to a Body, plus hats and accessories fitted to a head.
import { clamp, lerp, ss, gauss, add, sub, mul, madd, dot, cross, len, norm, mix, dist, col, shade, tint, mat, M_, wmix, wsum, chainW, curve, curve1, spline, bez, rot, ap, frame, inF, PI, TAU, fbm, noise, rng } from './geo.js';
import { skull, springChain, alongW, lock } from './hair.js';

export const G = (m, kind = 'cloth') => (m == null ? null : m.k !== undefined ? m : Array.isArray(m) && typeof m[0] === 'string' ? mat(m[0], m[1], m[2] || {}) : mat(kind, m));
export const ang = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); // 0 front .. PI back

// ------------------------------------------------------------------ torso garments
// folds helper
const folds = (B, amp = 1, n = 9, seed = 0) => (u, a) => B.H * 0.0025 * amp * (Math.sin(a * n + u * 5 + seed) * 0.6 + noise(a * 2 + seed, u * 6, 0.5)) * ss(1.0, 0.6, u);

// Neckline: returns u1(a). kind: crew | v | scoop | square | high | open
export function neckline(kind = 'crew', depth) {
  const d = depth;
  switch (kind) {
    case 'v': return a => 1.13 - (d ?? 0.4) * Math.max(0, 1 - ang(a) / 0.75) ** 1.2 - 0.03 * ss(1, 0, ang(a));
    case 'scoop': return a => 1.1 - (d ?? 0.3) * ss(1.3, 0.2, ang(a)) - 0.08 * ss(2, 3, ang(a));
    case 'square': return a => lerp(1.1 - (d ?? 0.32), 1.06, ss(0.5, 0.95, ang(a)));
    case 'high': return a => 1.16;
    case 'low': return a => 1.02 - (d ?? 0.12) * ss(1.2, 0, ang(a));
    case 'strapless': return a => (d ?? 0.78) + 0.04 * Math.cos(a * 2) * 0 - 0.05 * gauss(ang(a), 0.2);
    case 'off': return a => 0.84 - (d ?? 0.06) * ss(1, 0, ang(a));
    default: return a => 1.12 - (d ?? 0.07) * ss(1.3, 0, ang(a));
  }
}

// Shirt / bodice / tunic body covering the torso.
export function top(B, m, o = {}) {
  m = G(m); const off = (o.off ?? 0.004) * B.H, nl = typeof o.neck === 'function' ? o.neck : neckline(o.neck, o.depth);
  const loose = (o.loose ?? 0) * B.H;
  B.shell(m, { u0: o.u0 ?? 0.0, u1: nl, off: (u, a) => off + loose * ss(0.9, 0.2, u) + (o.puff ? o.puff * B.H * Math.sin(clamp((u - (o.u0 ?? 0)) / 0.9) * PI) : 0), fold: o.smooth ? null : folds(B, o.folds ?? 1), hem1: o.hem ?? off + 0.004 * B.H, hem0: o.hem0, c: o.c, a0: o.a0, a1: o.a1, nv: o.nv, nu: o.nu || (o.neck === 'square' || o.neck === 'v' ? B.M.seg(40, 20) : undefined) });
  if (o.sleeves !== false && o.sleeve !== 0) sleeves(B, o.sm ? G(o.sm) : m, { len: o.sleeve ?? 2, ...(o.sl || {}) });
  if (o.trim) trimLine(B, G(o.trim, 'trim'), nl, { cord: o.cord ?? (o.neck === 'square' && B.B.fem), off: off + 0.002 * B.H, w: o.trimW, nu: o.neck === 'square' || o.neck === 'v' ? B.M.seg(56, 24) : undefined });
  return m;
}
export function sleeves(B, m, o = {}) {
  m = G(m); const L = o.len ?? 1.95, H = B.H, off = (o.off ?? 0.004) * H, puff = (o.puff ?? 0) * H, bell = (o.bell ?? 0) * H, loose = (o.loose ?? 0.1);
  B.both((s, k) => {
    if (o.only && o.only !== s) return;
    const t1 = o.t1 ?? L, droop = (p, t, a) => [p[0], p[1] - bell * 0.8 * ss(1, t1, t) * Math.max(0, -Math.sin(a) * 0.5 + 0.5), p[2]];
    B.limb('arm', s, o.alt && k < 0 ? G(o.alt) : m, { t0: o.t0 ?? -0.3, t1: o.cut ? a => t1 + o.cut(a) : t1, cap0: o.t0 === undefined, capK: 0.4,
      off: (t, a, v) => off + puff * Math.sin(clamp((t - (o.p0 ?? -0.1)) / (o.pl ?? 0.8)) * PI) ** 0.8 * (o.puff ? 1 : 0) + bell * ss(o.b0 ?? 1.0, t1, t) ** 1.5 + (o.gather ? o.gather * H * (0.5 + 0.5 * Math.sin(a * 10)) * Math.sin(clamp(t / (o.pl ?? 0.8)) * PI) : 0),
      rk: (t, a) => 1 + loose * ss(0, 0.5, t) * (o.tight ? 0 : 1) + (o.baggy ? o.baggy * Math.sin(clamp(t / t1) * PI) : 0),
      fold: o.smooth ? null : (t, a) => H * 0.002 * Math.sin(t * 16 + a * 2 + k) * gauss(t - 1, 0.35) + H * 0.0015 * noise(t * 5, a * 1.5, k),
      hem1: o.hem ?? 0.006 * H + bell * 0.1, hem0: o.t0 !== undefined ? 0.004 * H : 0, c: o.c, warp: bell ? droop : o.warp });
    if (o.cuff) B.limb('arm', s, G(o.cuff), { warp: bell ? droop : undefined, t0: t1 - (o.cuffL ?? 0.22), t1: t1 + 0.03, off: (t, a, v) => off + 0.004 * H + bell * ss(o.b0 ?? 1.0, t1, t) ** 1.5 + (o.cuffF ?? 0.004) * H * v, rk: 1 + loose * (o.tight ? 0 : 1), hem0: 0.005 * H, hem1: 0.006 * H, nv: 2 });
  });
}
// A band following a neckline or any u(a).
export function trimLine(B, m, fn, o = {}) {
  const w = (o.w ?? 0.035), off = o.off ?? 0.007 * B.H, dir = o.dir ?? -1;
  if (o.cord) { // piping that keeps its width on steep necklines
    const M = B.M; M.use(G(m, 'trim')); const r = w * B.T * 0.45;
    M.tube(t => { const a = lerp(-PI, PI, t); return B.torso(fn(a) - w * 0.3, a, off); }, [r, r * 0.7], { ell: true, nu: 6, nv: M.seg(72, 32), up: [0, 0, 1], w: (t, a, p) => B.torsoW(p) }); return;
  }
  B.shell(G(m, 'trim'), { u0: a => fn(a) + (dir < 0 ? -w : 0) + (o.shift || 0), u1: a => fn(a) + (dir < 0 ? 0 : w) + (o.shift || 0) + 0.004, off: (u, a, v) => off + (o.lift ? o.lift(u, a) : 0), nv: 1, nu: o.nu, a0: o.a0, a1: o.a1, uv: (u, a, v) => [a * B.radii(0.8)[0] * 1.0, v / 12 * 1.0 * (1)], hem1: 0.003 * B.H, hem0: 0.003 * B.H });
}
// Vertical strip down the torso at angle a.
export function strip(B, m, a, o = {}) {
  const w = o.w ?? 0.08, off = o.off ?? 0.008 * B.H, A = typeof a === 'function' ? a : () => a;
  const u0 = o.u0 ?? 0, u1 = o.u1 ?? 1.05;
  // shell's a0/a1 take v
  B.shell(G(m, 'trim'), { u0, u1, a0: v => A(lerp(u0, u1, v)) - w, a1: v => A(lerp(u0, u1, v)) + w, nu: o.nu || 2, off: (u, aa, v, s) => (typeof off === 'function' ? off(u, aa) : off) + 0.002 * B.H * Math.sin(s * PI), uv: (u, aa, v, s) => [u * B.T, s / 12], hemA: 0.004 * B.H });
}
export function belt(B, m, o = {}) {
  const u = o.u ?? 0.14, w = o.w ?? 0.07, H = B.H, off = (o.off ?? 0.012) * H, tilt = o.tilt ?? 0;
  const f = a => u + tilt * Math.cos(a) * -1 + (o.side || 0) * Math.sin(a);
  const S = o.over, tAt = uu => clamp((S.y0 - B.y(uu)) / S.L);
  // o.over: a skirt the belt is strapped around; it then rides on the cloth and moves with it
  const on = S ? { surf: (uu, a, d) => { const t = tAt(uu), q = S.S(t, a), p = B.torso(uu, a, d + 0.014 * H), zc = B.spineZ(S.y0); let r = 0;
    for (const dt of [-0.06, 0, 0.06]) { const s = S.S(clamp(t + dt), a); r = Math.max(r, Math.hypot(s[0], s[2] - zc)); } const k = (r + d) / Math.hypot(q[0], q[2] - zc);
    const out = [q[0] * k, p[1], zc + (q[2] - zc) * k]; return t > 0 && r + d > Math.hypot(p[0], p[2] - zc) ? out : p; }, w: (p, uu, a) => S.wf(p, tAt(uu), a) } : {};
  B.shell(G(m, 'leather'), { u0: a => f(a) - w / 2, u1: a => f(a) + w / 2, off: (uu, a, v) => off + (o.lift ? o.lift(uu, a) : 0), nv: S ? 2 : 1, hem0: off, hem1: off, nu: S ? S.nu : B.M.seg(28, 12), ...on });
  if (o.buckle !== false) { const a = o.ba ?? 0, p = B.torso(f(a), a, off + (o.lift ? o.lift(f(a), a) : 0)), s = (o.bs ?? 1) * w * B.T * 0.75; B.M.use(G(o.buckle || '#c8a040', 'metal'), B.torsoW(p)); const n = B.torsoN(f(a), a), F = frame(n); B.M.box(p, [s * 1.1, s, s * 0.3], { F, b: s * 0.2 }); if (B.M.detail > 0.6) { B.M.use(G(m, 'leather')); B.M.box(madd(p, n, s * 0.12), [s * 0.6, s * 0.5, s * 0.25], { F }); } }
}
export function buttons(B, m, o = {}) {
  const n = o.n ?? 5, r = (o.r ?? 0.007) * B.H; if (B.M.detail < 0.4) return;
  for (let i = 0; i < n; i++) for (const a of o.as || [o.a ?? 0]) { const u = lerp(o.u0 ?? 0.2, o.u1 ?? 0.9, n === 1 ? 0.5 : i / (n - 1)), p = B.torso(u, a, (o.off ?? 0.012) * B.H); B.M.use(G(m, 'metal'), B.torsoW(p)); B.M.ball(p, r, { nu: 6, nv: 4 }); }
}
// Vest / open jerkin / waistcoat over the torso.
export function vest(B, m, o = {}) {
  m = G(m); const H = B.H, off = (o.off ?? 0.011) * H, u0 = o.u0 ?? 0.05, open = o.open ?? 0.25, gapB = o.gap ?? 0.06, vtop = o.vtop ?? 1.1, vbot = o.vbot ?? 0.55;
  const edge = u => gapB + open * (o.straight ? clamp((u - vbot) / (vtop - vbot)) : ss(vbot, vtop, u)) * 1.6 + (o.flare ? o.flare * ss(vbot, u0, u) : 0);
  const U0 = typeof u0 === 'function' ? u0 : o.point ? a => u0 - o.point * ss(0.9, 0.1, ang(a)) : () => u0;
  const arm = o.arm ?? 0.68; // armhole: top edge dips at the sides
  const U1 = a => { const x = ang(a); return lerp(vtop, arm, ss(o.strap ?? 1.0, (o.strap ?? 1.0) + 0.4, x) * (1 - ss(1.75, 2.15, x))); };
  const base = typeof u0 === 'function' ? 0.1 : u0;
  const thick = (o.thick ?? 0.006) * H;
  const lift = o.lift || (() => 0);
  for (const k of [1, -1]) {
    // parameterize columns from the front edge round to the back centre; rows bottom->top
    const M = B.M; M.use(m); const nu = M.seg(14, 6), nv = M.seg(12, 5);
    const P = (s, v, inset = 0) => { let a = lerp(0.3, PI, s); for (let i = 0; i < 2; i++) { var u = lerp(U0(a * k), U1(a * k), v); a = lerp(edge(u), PI, s ** 0.9); } u = lerp(U0(a * k), U1(a * k), v); return { u, a: a * k, p: B.torso(u, a * k, off + lift(u, a * k) - inset + (o.fold ? o.fold(u, a) : 0)) }; };
    const cols = [-1, ...Array.from({ length: nu + 1 }, (_, i) => i / nu)], rows = [-1, ...Array.from({ length: nv + 1 }, (_, j) => j / nv), 2];
    M.grid(cols.length - 1, rows.length - 1, (_, __, i, j) => { const cs = cols[i], rv = rows[j], ins = cs < 0 || rv < 0 || rv > 1; const q = P(Math.max(0, cs), clamp(rv), ins ? thick + off * 0.5 : 0); return { p: q.p, w: B.torsoW(q.p, q.u), uv: [q.a * 0.2 * H / 1.8 * 1.5, q.u * B.T], c: o.c ? o.c(q.u, q.a, q.p) : m.c, ao: ins ? 0.6 : 1 }; }, { flip: k < 0 });
    if (o.band) { // flat facing along the front edge, `bandW` metres wide in fractions of H
      const bm = G(o.band, 'trim'), bw = (o.bandW ?? 0.02) * H, n = M.seg(16, 6); M.use(bm);
      M.grid(3, n, (_, v, i) => { const q = P(0, v), da = bw / Math.max(0.05, B.radii(q.u)[0]), f = [0, 0.08, 0.92, 1][i], a = q.a + k * da * f, ins = i === 0 || i === 3 ? 0.001 * H : -0.003 * H;
        return { p: B.torso(q.u, a, off + lift(q.u, a) - ins), w: B.torsoW(q.p, q.u), uv: [q.u * B.T, f / 12] }; }, { flip: k < 0 });
    }
    if (o.trim) { const tm = G(o.trim, 'trim'); M.use(tm); M.tube(t => { const q = P(0.0, t); return q.p; }, (o.trimR ?? 0.005) * H, { nu: 5, nv: M.seg(10, 4), w: (t, a, p) => B.torsoW(p) }); }
  }
  if (o.lace) laces(B, o.lace, { u0: Math.max(base, o.l0 ?? 0.3), u1: o.l1 ?? vbot + 0.1, w: gapB + 0.05, off: off + 0.002 * H });
  return m;
}
export function laces(B, m, o = {}) {
  if (B.M.detail < 0.5) return; const n = o.n ?? 4, w = o.w ?? 0.12, M = B.M; M.use(G(m, 'leather'));
  for (let i = 0; i < n; i++) { const ua = lerp(o.u0, o.u1, i / n), ub = lerp(o.u0, o.u1, (i + 1) / n), c = o.a ?? 0;
    for (const k of [1, -1]) { const p = B.torso(ua, c + k * w * (o.wk ? o.wk(ua) : 1), o.off), q = B.torso(ub, c - k * w * (o.wk ? o.wk(ub) : 1), o.off); M.curW = B.torsoW(p); M.tube([p, q], 0.0028 * B.H, { nu: 4, nv: 1 }); } }
}

// ------------------------------------------------------------------ skirts, coats, robes
// Draped skirt from waist u0 down to height y1. flare in metres added at the hem.
export function skirt(B, m, o = {}) {
  m = G(m); const M = B.M, H = B.H, u0 = o.u0 ?? 0.3, y0 = B.y(u0), y1 = o.y1 ?? 0.02 * H, L = y0 - y1;
  const off = (o.off ?? 0.008) * H, flare = (o.flare ?? 0.12) * H, nf = o.folds ?? 9, fa = (o.foldA ?? 0.012) * H;
  const a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI, open = o.open || 0;
  // envelope: radius never decreases going down (unless o.fit)
  const NS = 32, env = [];
  const hipU = Math.min(u0, 0.05);
  const ring = (u, a) => { const p = B.torso(u, a, off); return p; };
  const shape = o.shape || (t => t ** (o.pow ?? 0.8));
  const zc = B.spineZ(y0);
  const prof = [];
  const nvv = o.nv || Math.max(4, Math.round(M.seg(14, 5) * Math.min(1.3, L / (0.5 * H) + 0.3)));
  const full = !open && a0 === -PI && a1 === PI;
  const A0 = t => (open ? (typeof open === 'function' ? open(t) : open * (0.3 + t)) : a0), A1 = t => (open ? TAU - A0(t) : a1);
  const nu = o.nu || Math.max(8, Math.round(M.seg(o.folds ? nf * 4 : 36, 12) * (full ? 1 : (a1 - a0) / TAU)));
  // precompute max radius per column
  const memo = new Map();
  const colR = a => { const key = Math.round(a * 1000); let r = memo.get(key); if (r) return r; r = []; let mx = 0; for (let j = 0; j <= 24; j++) { const t = j / 24, y = y0 - L * t, u = B.u(y); let rr = 0; if (u > B.u0 + 0.02) { const p = ring(Math.max(u, B.u0 + 0.05), a); rr = Math.hypot(p[0], p[2] - zc); } if (u < 0.1) { const lx = Math.abs(Math.sin(a)) * (B.hipX * 1.0) + B.legR(0.2) * 1.15 + off; const ex = 1 / Math.hypot(Math.sin(a) / (B.hipX + B.legR(0.1) * 1.1 + off), Math.cos(a) / (B.legR(0.1) * 1.25 + off + (o.bellyFix || 0))); rr = Math.max(rr, ex * (o.legFit ?? 1)); } mx = o.fit ? rr || mx : Math.max(mx, rr); r.push(mx); } memo.set(key, r); return r; };
  const seed = o.seed || 1;
  const hemY = a => (o.hemY ? o.hemY(a) * H : 0) + (o.rag ? o.rag * H * (Math.abs(((a * 7 / TAU * 2) % 1 + 1) % 1 - 0.5) * 2) : 0);
  const P = (t, a, inset = 0) => {
    const r = colR(a), x = t * 24, i = Math.min(23, Math.floor(x)), base = lerp(r[i], r[i + 1], x - i);
    const ca = Math.cos(a), sa = Math.sin(a);
    let f = flare * shape(t) * (1 + (o.back ?? 0) * Math.max(0, -ca) + (o.front ?? 0) * Math.max(0, ca)) ;
    const sx = o.sx ?? 1;
    let rr = base + f + fa * t ** 0.7 * (Math.sin(a * nf + seed) + 0.5 * Math.sin(a * nf * 1.7 + 2 + seed + t * 2)) * (o.pleat ? 1 : 0.8) - inset;
    if (o.puff) rr += o.puff * H * Math.sin(Math.min(1, t * 1.1) * PI) ;
    const y = y0 - (L - hemY(a)) * t;
    let p = [sa * rr * lerp(1, sx, t), y, zc + ca * rr * lerp(1, o.sz ?? 1, t) - (o.train ? o.train * H * t * t * Math.max(0, -ca) : 0)];
    if (t < 0.02 && !o.noSnap) { const q = ring(u0, a); p = [q[0], y, q[2]]; }
    else if (B.u(y) > B.u0) { const q = ring(B.u(y), a); const k = ss(0.0, 0.25, t) ; const qq = [q[0] + sa * f, y, q[2] + ca * f]; if (!o.fit) p = mix(qq, p, Math.max(k, ss(0.1, -0.1, B.u(y)))); else p = qq; }
    return o.warp ? o.warp(p, t, a) : p;
  };
  // bones: 4 panels (or fewer) hanging from the hips
  const name = o.name || 'skirt'; let wf;
  const t0 = o.t0 ?? clamp((y0 - B.hipY) / L, 0.05, 0.6);
  if (o.rigid || L < 0.08 * H) wf = (p, t, a) => (t < t0 ? B.torsoW(p) : wmix(B.torsoW([p[0], B.y(0), p[2]], 0), [M.b('thigh' + (p[0] > 0 ? 'L' : 'R')), 1], 0.5 * ss(t0, 1, t) * ss(0, 0.3, Math.abs(Math.sin(a)) + 0.2)));
  else if (M.has(name + 'F1') && o.share !== false) wf = B._skirtW[name];
  else {
    const pans = o.pans || (full || open ? [['F', 0.0], ['L', PI / 2], ['B', PI], ['R', -PI / 2]] : [['B', (a0 + a1) / 2]]);
    const pp = (o.panels || pans).map(([n, a]) => { const aa = n === 'F' && open ? 0 : a; const at = t => { const q = P(t, aa === 0 && open ? A0(t) : aa); return n === 'F' && open ? [0, q[1], q[2]] : mix([0, q[1], zc], q, 0.8); };
      const pts = L > 0.3 * H ? [at(t0), at(lerp(t0, 1, 0.5)), at(1)] : [at(t0), at(1)];
      const ids = springChain(M, name + n, 'hips', pts, { k: o.k ?? 70, d: o.d ?? 9, g: 0.3, lim: o.lim ?? 0.9, x: { skirt: n, legK: o.legK ?? 1 } });
      return { a: aa, f: alongW(ids, pts, undefined), n }; });
    wf = (p, t, a) => {
      const top = B.torsoW(p, Math.max(B.u(p[1]), 0.0)); const tw = wmix(top, [M.b('hips'), 1], 0.6);
      if (t <= t0 * 0.6) return tw;
      const list = pp.map(q => { const d = ang(a - q.a); return [q.f(p), Math.max(0, 1 - d / (PI / 2 * (pp.length > 4 ? 0.75 : 1.05))) ** 1.5 + 1e-4]; });
      return wmix(tw, wsum(list), ss(t0 * 0.6, Math.min(1, t0 + 0.25), t));
    };
    (B._skirtW ||= {})[name] = wf;
  }
  if (o.follow) { const g = B._skirtW[o.follow]; wf = g; }
  M.use(m);
  const circ = TAU * (B.radii(0.05)[0] + flare * 0.5);
  const ta = o.ta ?? 0, tb = o.tb ?? 1, extra = o.extra ? o.extra * H : 0;
  const Q = (t, a, inset = 0) => P(t, a, inset - extra);
  const emit = (mm, tA, tB, nvr, ex = 0, inner = false) => {
    M.use(mm);
    M.grid(nu, nvr, (u, v) => { const t = lerp(tA, tB, inner ? lerp(1, 0.55, v) : v), a = lerp(A0(t), A1(t), u), p = Q(t, a, (inner ? 0.006 * H + 0.004 * H * v : 0) - ex);
      return { p, w: wf(p, t, Math.atan2(Math.sin(a), Math.cos(a))), c: inner ? shade(mm.c, 0.55) : o.c ? o.c(t, a, p) || mm.c : shade(mm.c, lerp(0.92, 1.05, t)), uv: ex ? [u * circ, v / 12] : [u * circ * (full ? 1 : 0.6), t * L], ao: inner ? 0.5 : lerp(0.85, 1, ss(0, 0.3, t)) }; }, { wrap: full, flip: !inner });
  };
  emit(m, ta, tb, nvv);
  if (!o.noInner && M.detail > 0.4) emit(m, ta, tb, 2, 0, true);
  if (o.trim) emit(G(o.trim, 'trim'), tb - (o.trimH ?? 0.07) * (0.5 * H / Math.max(L, 0.2 * H)) , tb, 1, 0.003 * H);
  if (o.band) for (const [t, h, bm] of o.band) emit(G(bm, 'trim'), t, t + h, 1, 0.003 * H);
  if (o.edge && !full) for (const s of [0, 1]) { M.use(G(o.edge, 'trim')); M.tube(t => Q(lerp(ta, tb, t), s ? A1(t) : A0(t)), 0.006 * H, { nu: 5, nv: nvv, w: (t, a, p) => { const tt = lerp(ta, tb, t), aa = s ? A1(tt) : A0(tt); return wf(p, tt, Math.atan2(Math.sin(aa), Math.cos(aa))); } }); }
  // Point on the tessellated surface itself, so overlays never sink between vertices.
  const S = (t, a, inset = 0) => {
    const A = A0(t), span = A1(t) - A; let x = ((a - A) % TAU + TAU) % TAU; if (x > span) x = x - span < TAU - x ? span : 0;
    const fu = x / span * nu, fv = clamp((t - ta) / (tb - ta)) * nvv, i = Math.min(nu - 1, Math.floor(fu)), j = Math.min(nvv - 1, Math.floor(fv)), u = fu - i, v = fv - j;
    const g = (ii, jj) => { const tt = lerp(ta, tb, jj / nvv); return Q(tt, lerp(A0(tt), A1(tt), ii / nu), inset); };
    return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v);
  };
  if (o.facing && !full) for (const s of [0, 1]) { // flat facing down each open edge
    M.use(G(o.facing, 'trim')); const fw = (o.facingW ?? 0.02) * H;
    M.grid(2, nvv, (u, v) => { const t = lerp(ta, tb, v), e = s ? A1(t) : A0(t), q = Q(t, e), da = fw / Math.max(0.1, Math.hypot(q[0], q[2] - zc)), a = e + (s ? -1 : 1) * da * (s ? 1 - u : u), p = S(t, a, -0.004 * H);
      return { p, w: wf(p, t, Math.atan2(Math.sin(a), Math.cos(a))), uv: [t * L, u / 12] }; }, { flip: true });
  }
  // remember how far back the cloth reaches so a cape added later hangs clear of it
  if ((full || open) && L > 0.1 * H) {
    const E = B._env ||= { zc, H, r: new Array(32).fill(0) };
    for (let j = 0; j <= 16; j++) for (const a of [PI, PI - 0.5, PI + 0.5, PI - 1, PI + 1]) { const p = Q(lerp(ta, tb, j / 16), a), i = clamp(Math.floor(p[1] / H * 32), 0, 31); E.r[i] = Math.max(E.r[i], Math.hypot(p[0], p[2] - E.zc)); }
  }
  return { P: Q, S, wf, L, y0, y1, A0, A1, nu, nv: nvv, full };
}

// Long coat / robe: fitted top + open or closed skirt.
export function coat(B, m, o = {}) {
  m = G(m);
  top(B, m, { neck: o.neck || 'v', depth: o.depth ?? 0.35, u0: o.waist ?? 0.2, off: o.off ?? 0.012, sleeve: o.sleeve ?? 1.95, sl: { off: 0.009, loose: 0.18, ...(o.sl || {}) }, sm: o.sm, trim: o.trim, folds: 0.6, c: o.c, trimW: o.trimW });
  return skirt(B, o.skirtM ? G(o.skirtM) : m, { c: o.c, u0: (o.waist ?? 0.2) + 0.08, y1: o.y1 ?? B.H * 0.25, off: 0.014, flare: o.flare ?? 0.07, open: o.open ?? 0.25, folds: o.folds ?? 7, foldA: o.foldA ?? 0.008, trim: o.trim, trimH: 0.04, edge: o.trim, name: o.name || 'coat', ...(o.sk || {}) });
}

// ------------------------------------------------------------------ legs and feet
export function pants(B, m, o = {}) {
  m = G(m); const H = B.H, off = (o.off ?? 0.004) * H, len_ = o.len ?? 1.95, bag = o.baggy ?? 0.08;
  B.shell(m, { u0: B.u0, u1: o.u1 ?? 0.22, off, fold: null });
  // close the crotch
  B.both((s, k) => B.limb('leg', s, o.alt && k < 0 ? G(o.alt) : m, { t0: -0.15, t1: len_, off: (t, a) => off + (o.puff ? o.puff * H * Math.sin(clamp(t / (o.pl ?? 0.9)) * PI) ** 0.7 : 0) + (o.flare ? o.flare * H * ss(1.1, len_, t) : 0),
    rk: t => 1 + bag * ss(0.1, 0.8, t) + (o.loose ? o.loose * ss(0.8, 1.8, t) : 0), fold: (t, a) => (o.gather ? o.gather * H * Math.sin(a * 12) * Math.sin(clamp(t / (o.pl ?? 0.9)) * PI) : 0) + H * 0.002 * Math.sin(t * 14 + a * 3 + k) * gauss(t - 1.05, 0.3) * (o.folds ?? 1), hem1: 0.006 * H, c: o.c }));
  return m;
}
export function boots(B, m, o = {}) {
  m = G(m, 'leather'); const H = B.H, t0 = o.t0 ?? 1.25, off = (o.off ?? 0.008) * H;
  B.both((s, k) => {
    if (o.only && o.only !== s) return;
    if (t0 < 1.95) B.limb('leg', s, m, { t0: o.cut ? a => t0 + o.cut(a) : t0, t1: 2.12, off: (t, a, v) => off + (o.flare || 0) * H * (1 - v) ** 2, rk: o.rk ?? 1.08, hem0: 0.006 * H, fold: (t, a) => H * 0.0015 * Math.sin(t * 30 + a) * gauss(t - 1.85, 0.15) });
    if (o.cuff) B.limb('leg', s, G(o.cuff, 'leather'), { t0: t0 - 0.04, t1: t0 + (o.cuffL ?? 0.25), off: (t, a, v) => off + (o.cuffF ?? 0.018) * H * (1 - v * 0.6) + 0.004 * H, rk: 1.1, hem0: 0.01 * H, hem1: 0.006 * H, nv: 3 });
    B.foot(s, m, { w: o.w ?? 0.4, h: o.h ?? 1.05, len: o.len, point: o.point, curl: o.curl, sole: o.sole ?? '#2a1c14', wide: o.wide });
  });
}
export function shoes(B, m, o = {}) { B.both(s => B.foot(s, G(m, 'leather'), { w: 0.38, h: 0.95, sole: '#2a1c14', ...o })); if (o.buckle && B.M.detail > 0.5) B.both(s => { const A = B.M.at('foot' + s); B.M.use(G(o.buckle, 'metal'), 'foot' + s); B.M.box([A[0], B.ankY * 0.95, A[2] + B.fl * 0.3], [B.fl * 0.1, B.fl * 0.03, B.fl * 0.08]); }); }
export function bareLegs(B, m, t0 = -0.15, t1 = 2.05) { B.both(s => B.limb('leg', s, m, { t0, t1 })); }
export function bareFeet(B, m, o = {}) {
  B.both((s, k) => { B.foot(s, m, { w: o.w ?? 0.4, h: 1.0, len: o.len, prof: [[0, 0.55, 0.7], [0.12, 0.78, 1.1], [0.3, 0.85, 1.1], [0.55, 1.0, 0.7], [0.8, 1.1, 0.5], [0.93, 1.0, 0.42], [1, 0.6, 0.3]] });
    if (B.M.detail > 0.5) { const A = B.M.at('foot' + s), fl = B.fl * (o.len ?? 1), w = (o.w ?? 0.4) * fl * (B.B.footW ?? 1); B.M.use(m, 'toe' + s); const n = o.toes || 4;
      for (let i = 0; i < n; i++) { const x = lerp(-0.36, 0.36, i / (n - 1)) * w * k, r = w * (i === 0 ? 0.17 : 0.13 - i * 0.012); B.M.ball([A[0] + x + 0.06 * fl * k, r * 0.9, A[2] + fl * (0.78 - i * 0.035)], [r, r * 0.9, r * 1.4], { nu: 7, nv: 5 }); } } });
}
export function gloves(B, m, o = {}) { m = G(m, 'leather'); B.both(s => { if (o.only && o.only !== s) return; B.hand(s, m, { thick: (B.B.thick ?? 1) * 1.12, ...o }); if (o.len !== 0) B.limb('arm', s, m, { t0: 2 - (o.len ?? 0.3), t1: 2.02, off: (t, a, v) => (0.004 + (o.flare ?? 0.006) * (1 - v)) * B.H, hem0: 0.005 * B.H, nv: 3 }); }); }

// ------------------------------------------------------------------ capes, collars, armour
export function cape(B, m, o = {}) {
  m = G(m, 'velvet'); const M = B.M, H = B.H, y0 = B.y(1.02), y1 = o.y1 ?? 0.12 * H, L = y0 - y1, span = o.span ?? 1.5, wid = (o.wide ?? 0.2) * H;
  const name = o.name || 'cape', back = B.torso(0.7, PI, 0.02 * H)[2], shx = B.shX + B.armR(0.2) * 1.3;
  let clear = null;
  if (B._env) {
    const r = B._env.r.slice(); let mx = 0;
    for (let i = 31; i >= 0; i--) { mx = Math.max(mx, B._env.r[i], B._env.r[Math.max(0, i - 1)], B._env.r[Math.max(0, i - 2)]); r[i] = mx; }
    // ease in above the waist so the cloth drapes without a kink
    for (let i = 0; i < 31; i++) if (r[i] > 0) r[i + 1] = Math.max(r[i + 1], r[i] - 0.035 * H);
    clear = { zc: B._env.zc, H, r: r.map(v => (v > 0.05 * H ? +(v + 0.045 * H).toFixed(4) : 0)) };
  }
  const envR = y => { const f = clamp(y / H * 32 - 0.5, 0, 30.99), i = Math.floor(f); return lerp(clear.r[i], clear.r[i + 1], f - i); };
  const P = (s, t) => { // s -1..1 across, t 0..1 down
    const a = PI + s * lerp(o.neckSpan ?? 1.9, span, ss(0, 0.3, t));
    const n0 = B.torso(1.06, a, 0.012 * H + (o.lift || 0));
    const sh = [Math.sin(a) * (shx + 0.01 * H), B.y(0.9), B.spineZ(B.shY) + Math.min(0, Math.cos(a)) * (Math.abs(back) + 0.03 * H) - 0.01 * H];
    const fold = Math.sin(s * (o.folds ?? 5) * PI + 1) * 0.018 * H * t;
    const hw = lerp(shx, shx + wid, t ** 0.8) ;
    const low = [s * hw * (o.flat ?? 0.95) , 0, Math.min(back, n0[2]) - 0.03 * H - (o.away ?? 0.08) * H * t + (Math.abs(s) ** 2) * (o.wrap ?? 0.08) * H + fold];
    low[0] = -low[0]; // s>0 => a>PI => x<0
    let p; const y = lerp(n0[1], y1 + (o.hemY ? o.hemY(s) * H : 0), t);
    if (t < 0.15) { const k = ss(0, 0.15, t); p = mix(n0, [lerp(sh[0], low[0], 0.3), y, Math.min(sh[2], lerp(n0[2], low[2], 0.5))], k); p[1] = y + 0.012 * H * Math.sin(k * PI); }
    else { const k = (t - 0.15) / 0.85, st = [lerp(sh[0], low[0], 0.3), 0, Math.min(sh[2], lerp(n0[2], low[2], 0.5))]; const e = Math.sqrt(k); p = [lerp(st[0], low[0], e), y, lerp(st[2], low[2], Math.min(1, k * 2.5) * 0.6 + k * 0.4)]; }
    if (clear) {
      const R = envR(p[1]) + 0.012 * H + fold * 0.4, dx = p[0], dz = p[2] - clear.zc, d = Math.hypot(dx, dz) || 1e-4;
      if (R > 0.05 * H && d < R && dz < 0) { const k = ss(0.12, 0.3, t), g = lerp(1, R / d, k); p[0] = dx * lerp(1, g, 0.5); p[2] = clear.zc - Math.sqrt(Math.max(0, (d * g) ** 2 - p[0] ** 2)); }
    }
    return p;
  };
  const chains = [-0.7, 0, 0.7].map((s, i) => { const pts = [0.12, 0.42, 0.72, 1].map(t => P(s, t)); const ids = springChain(M, name + 'LCR'[i], 'chest', pts, { k: o.k ?? 30, d: o.d ?? 5, g: 1, lim: 1.2, drag: 1.5, x: clear ? { cape: 1, env: clear } : { cape: 1 } }); return { s, f: alongW(ids, pts) }; });
  const wf = (p, s, t) => { const w = wsum(chains.map(c => [c.f(p), Math.max(0.001, 1 - Math.abs(s - c.s) / 0.75)])); return wmix([M.b('chest'), 1], w, ss(0.05, 0.25, t)); };
  const nu = M.seg(20, 8), nv = M.seg(14, 6), lin = G(o.lining || shade(m.c, 0.6), o.liningKind || 'satin');
  const lm = o.lining ? lin : mat(m.kind, shade(m.c, 0.55));
  for (const side of [0, 1]) { M.use(side ? lm : m); M.grid(nu, nv, (u, v) => { const s = u * 2 - 1, p = P(s, v); if (side) { p[2] += 0.004 * H; p[0] *= 0.99; } return { p, w: wf(p, s, v), uv: [u * wid * 4, v * L], c: side ? lm.c : (o.c ? o.c(s, v) : m.c), ao: side ? 0.7 : 1 }; }, { flip: !side }); }
  if (o.clasp) for (const k of [1, -1]) { const p = B.torso(0.98, k * 0.75, 0.02 * H); M.use(G(o.clasp, 'metal'), 'chest'); M.ball(p, [0.018 * H, 0.018 * H, 0.01 * H], { nu: 8, nv: 6 }); }
  if (o.mantle) B.shell(G(o.mantle, 'fur'), { u0: a => 0.86 - 0.05 * Math.cos(a), u1: 1.14, off: (u, a, v) => (0.02 + 0.022 * Math.sin(v * PI)) * H, hem0: 0.02 * H, nv: 4 });
  return { P, wf };
}
export function collar(B, m, o = {}) {
  m = G(m); const H = B.H, h = (o.h ?? 0.05) * H, fl = (o.flare ?? 0.02) * H, gap = o.gap ?? 0.3, M = B.M; M.use(m);
  const kind = o.kind || 'stand';
  if (kind === 'ruff') { const R = (o.r ?? 0.07) * H, n = o.n ?? 28, y = B.y(o.u ?? 1.08); const r0 = (o.r0 ? o.r0 * H : B.nr * 1.05), zc = B.torso(1.1, 0)[2] - B.radii(1.1)[1];
    // pleated disc: top surface out, rim, underside back
    const nn = Math.min(n, Math.round(40 * Math.max(0.5, M.detail))), th = (o.th ?? 0.018) * H, prof = [[0, 0.5], [0.5, 0.8], [0.97, 1], [1.02, 0.5], [1.02, -0.5], [0.97, -1], [0.5, -0.8], [0, -0.5]];
    M.grid(nn * 4, prof.length - 1, (u, v, i, j) => { const a = u * TAU, [f, s] = prof[j], w = Math.cos(a * nn), rr = lerp(r0, r0 + R, f) + (f > 0.9 ? w * th * 0.25 : 0);
      return { p: [Math.sin(a) * rr, y - (o.tilt || 0) * H * Math.cos(a) * f + s * th + w * th * (o.pleat ?? 0.35) * f - (o.droop || 0) * H * f, zc + Math.cos(a) * rr * (o.sz ?? 1)], w: [M.b('chest'), 0.7, M.b('neck'), 0.3], c: shade(m.c, 0.8 + 0.2 * (w * 0.5 + 0.5)), ao: (j > 4 ? 0.7 : 1) * (0.75 + 0.25 * f) * (0.8 + 0.2 * (w * 0.5 + 0.5)) }; }, { wrap: true, flip: true }); return; }
  if (kind === 'flat' || kind === 'sailor' || kind === 'fur') { const d = o.drop ?? 0.22; B.shell(m, { u0: a => 1.1 - d * (kind === 'sailor' ? lerp(0.6, 1.6, ss(1, 2.5, ang(a))) : 1) * (o.front ? lerp(o.front, 1, ss(0, 1.5, ang(a))) : 1) + (o.scallop ? o.scallop * Math.abs(Math.sin(a * (o.n || 8))) : 0), u1: 1.15, a0: gap || -PI, a1: gap ? TAU - gap : PI, off: (u, a, v) => ((o.off ?? 0.014) + (kind === 'fur' ? 0.02 * Math.sin(v * PI) + 0.005 : 0.006 * (1 - v))) * H, hem0: 0.008 * H, nv: 4, c: o.c }); return; }
  // standing collar
  const a0 = gap, a1 = TAU - gap, hi = o.kind === 'high';
  for (const side of [0, 1]) M.grid(M.seg(18, 8), 4, (u, v) => { const a = lerp(a0, a1, u), b0 = B.torso(1.08, a, (o.off ?? 0.01) * H), hh = h * (hi ? lerp(0.5, 1.3, ss(0.5, 2.8, ang(a))) : 1) * (o.peak ? 1 + o.peak * ss(0.25, 0, Math.min(u, 1 - u)) : 1);
    const d = norm([b0[0], 0, b0[2] - B.spineZ(b0[1])]), p = madd(add(b0, [0, hh * v - 0.01 * H, 0]), d, fl * v * v + (side ? -0.004 * H : 0) + (hi ? 0.03 * H * v : 0));
    return { p, w: wmix([M.b('chest'), 1], [M.b('neck'), 1], v * 0.5), c: side && o.inner ? col(o.inner) : m.c, ao: side ? 0.7 : 1 }; }, { flip: !!side });
}
export function hood(B, A, m, o = {}) { // hood down around the neck, or up over the head
  m = G(m); const M = B.M, H = B.H;
  if (!o.up) { M.use(m, 'chest'); const c = B.torso(1.05, PI, 0.0); M.grid(M.seg(16, 8), 6, (u, v) => { const a = lerp(0.5, TAU - 0.5, u), b = B.torso(1.08, a, 0.01 * H), k = Math.sin(v * PI), bulge = (0.02 + 0.05 * ss(1, 3, ang(a))) * H; const d = norm([b[0], 0, b[2]]); const p = add(madd(b, d, bulge * (0.3 + k * 0.7) * (0.4 + v)), [0, (0.02 - v * (0.04 + 0.1 * ss(1.5, 3.1, ang(a)))) * H + k * 0.01 * H, 0]); return { p, c: shade(m.c, 0.7 + 0.3 * k), w: B.torsoW(p, 1.0) }; }, { flip: true }); return; }
  const K = skull(A), S = A.S, vol = o.vol ?? 0.22; M.use(m, 'head');
  const open = o.open ?? 0.95;
  const P = (u, v, ins = 0) => { const b = lerp(1.57, -1.0, v), ap_ = open * ss(o.brow ?? 1.05, (o.brow ?? 1.05) - 0.5, b) * (1 - 0.35 * ss(-0.4, -1, b)), a = lerp(ap_, TAU - ap_, u); let off = vol + 0.1 * ss(0.5, -0.5, b) + (o.peak || 0) * gauss(ang(a) - PI, 0.6) * gauss(b - 0.6, 0.5) - ins; let p = K.at(a, Math.max(b, -0.5), off); if (b < -0.5) { const t = (-0.5 - b) / 0.5; p = [p[0] * (1 + t * t * (o.drape ?? 0.7)), p[1] - t * 1.3, p[2] * (1 + t * t * 0.3) - t * 0.1]; } if (Math.abs(u - 0.5) > 0.4) p = add(p, [0, 0, 0.12 * ss(0.4, 0.5, Math.abs(u - 0.5)) * ss(1.3, 0.5, b)]); return p; };
  const wf = p => wmix([M.b('head'), 1], [M.b('chest'), 1], ss(-0.6, -1.5, p[1]));
  for (const side of [0, 1]) M.grid(M.seg(20, 10), M.seg(12, 6), (u, v) => { const p = P(u, v, side ? 0.05 : 0); return { p: A.W(p), w: wf(p), c: side ? shade(m.c, 0.5) : m.c, ao: side ? 0.5 : 1, uv: [u * S * 5, v * S * 3] }; }, { flip: !side });
}
export function pauldrons(B, m, o = {}) {
  m = G(m, 'metal'); const M = B.M, H = B.H, s_ = (o.size ?? 1) * B.armR(0.2) * 1.55;
  B.both((s, k) => { if (o.only && o.only !== s) return; const F = B.armFrame(s), c = B.armC(s, 0.05), w = wmix(M.w('shoulder' + s), M.w('upperArm' + s), 0.6);
    const n = o.layers ?? 2;
    const ax = norm(mix(F.up, [0, 1, 0], 0.35)), Fr = (() => { const x = norm(cross(ax, [0, 0, 1])); return [x, ax, cross(x, ax)]; })();
    for (let i = n - 1; i >= 0; i--) { M.use(i && o.m2 ? G(o.m2, 'metal') : m, w); const cc = madd(madd(c, F.d, i * s_ * 0.42 + s_ * 0.05), ax, s_ * (0.05 - i * 0.02)); const r = s_ * (1 - i * 0.1);
      M.ball(cc, [r * 1.05, r * 0.95, r * 1.12], { F: Fr, v0: -0.25, v1: 1, nu: M.seg(16, 8), nv: M.seg(6, 3) });
      M.ball(cc, [r * 1.0, r * 0.9, r * 1.07], { F: Fr, v0: -0.25, v1: 0.4, nu: M.seg(16, 8), nv: 2, flip: true, c: shade(m.c, 0.4) });
      if (o.trim) { M.use(G(o.trim, 'metal'), w); M.torus(madd(cc, ax, -r * 0.23), r * 1.02, r * 0.07, { F: Fr, sz: 1.07, nu: M.seg(16, 8), nv: 4 }); }
      if (o.spike && !i) { M.use(m, w); M.tube([madd(cc, ax, r * 0.7), madd(madd(cc, ax, r * 1.7), F.d, r * 0.3)], t => r * 0.25 * (1 - t), { nu: 6, nv: 2 }); } } });
}
export function breastplate(B, m, o = {}) {
  m = G(m, 'metal'); const H = B.H, off = (o.off ?? 0.016) * H;
  const ridge = (u, a) => (o.ridge ?? 0.008) * H * gauss(ang(a), 0.25) * ss(0.1, 0.5, u) * ss(1.05, 0.8, u) + 0.008 * H * gauss(u - 0.68, 0.2) * Math.max(0, Math.cos(a));
  B.shell(m, { u0: o.u0 ?? 0.12, u1: a => lerp(1.08, 0.72, gauss(ang(a) - PI / 2, 0.4)), off: (u, a) => off + ridge(u, a), hem0: off, hem1: off * 0.7, w: (p, u) => wmix(B.torsoW(p, u), [B.M.b(u > 0.45 ? 'chest' : 'spine'), 1], 0.5) });
  if (o.trim) { trimLine(B, G(o.trim, 'metal'), a => lerp(1.08, 0.72, gauss(ang(a) - PI / 2, 0.4)), { off: off + 0.004 * H, w: 0.04, lift: (u, a) => ridge(u, a) }); trimLine(B, G(o.trim, 'metal'), () => o.u0 ?? 0.12, { off: off + 0.004 * H, w: 0.04, dir: 1 }); }
  if (o.faulds !== 0) for (let i = 0; i < (o.faulds ?? 2); i++) { const u = (o.u0 ?? 0.12) - i * 0.09; B.shell(m, { u0: u - 0.11, u1: u, off: (uu, a, v) => off + (0.012 - 0.008 * v) * H + i * 0.004 * H, nv: 1, hem0: 0.01 * H }); }
}
export function limbPlates(B, m, o = {}) {
  m = G(m, 'metal'); const H = B.H, M = B.M;
  B.both(s => {
    if (o.arms !== false) { B.limb('arm', s, m, { t0: 1.15, t1: 1.9, off: 0.009 * H, hem0: 0.006 * H, hem1: 0.006 * H, nv: 4 }); if (o.upper !== false) B.limb('arm', s, m, { t0: 0.35, t1: 0.85, off: 0.008 * H, hem0: 0.006 * H, hem1: 0.006 * H, nv: 3 }); M.use(m, B.armW(s, 1)); const F = B.armFrame(s); M.ball(madd(B.armC(s, 1), F.f, -B.armR(1) * 0.7), B.armR(1) * 0.95, { nu: 8, nv: 6 }); }
    if (o.legs !== false) { B.limb('leg', s, m, { t0: 1.12, t1: 1.9, off: 0.01 * H, hem0: 0.006 * H, nv: 4 }); if (o.thighs !== false) B.limb('leg', s, m, { t0: 0.3, t1: 0.88, off: 0.01 * H, a0: -2, a1: 2.2, hem0: 0.006 * H, hem1: 0.006 * H, nv: 3 }); M.use(m, B.legW(s, 1)); M.ball(add(B.legC(s, 1), [0, 0, B.legR(1) * 0.75]), [B.legR(1) * 1.05, B.legR(1) * 1.1, B.legR(1) * 0.8], { nu: 10, nv: 6 }); }
  });
}
// Sash across the chest from one shoulder to the opposite hip.
export function sash(B, m, o = {}) {
  const k = o.k ?? 1, w = o.w ?? 0.07, H = B.H; m = G(m, 'satin');
  B.shell(m, { u0: a => { const x = Math.sin(a) * k; return 0.55 + x * 0.42 - w; }, u1: a => { const x = Math.sin(a) * k; return 0.55 + x * 0.42 + w; }, off: (o.off ?? 0.016) * H, nv: 2, hem0: 0.006 * H, hem1: 0.006 * H });
}
export function apron(B, m, o = {}) {
  m = G(m, 'linen'); const H = B.H;
  if (o.bib !== false) B.shell(m, { u0: 0.25, u1: o.bibTop ?? 0.82, a0: v => -lerp(0.95, 0.5, v), a1: v => lerp(0.95, 0.5, v), off: 0.014 * H, hemA: 0.005 * H, hem1: 0.005 * H });
  if (o.bib !== false) for (const k of [1, -1]) { B.M.use(m); B.M.tube([B.torso(0.8, k * 0.45, 0.014 * H), B.torso(1.0, k * 0.8, 0.016 * H), B.torso(1.1, k * 1.7, 0.014 * H), B.torso(1.08, k * 2.9, 0.014 * H)], 0.006 * H, { nu: 4, nv: 8, w: (t, a, p) => B.torsoW(p) }); }
  belt(B, m, { u: 0.27, w: 0.04, off: 0.016, buckle: false });
  return skirt(B, m, { u0: 0.28, y1: o.y1 ?? 0.27 * H, a0: -(o.span ?? 1.0), a1: o.span ?? 1.0, off: 0.02, flare: o.flare ?? 0.05, folds: 5, foldA: 0.005, name: o.follow || 'apron', follow: o.follow, panels: [['F', 0], ['L', 1.2], ['R', -1.2]], extra: o.extra });
}
export function necklace(B, m, o = {}) {
  const M = B.M, H = B.H; if (M.detail < 0.4) return; m = G(m, 'metal'); M.use(m);
  const f = a => lerp(o.low ?? 0.86, 1.12, ss(0, 1.3, ang(a)) ** 0.8), off = (o.off ?? 0.005) * H;
  M.tube(t => { const a = lerp(-PI, PI, t); return B.torso(f(a), a, off); }, (o.r ?? 0.0025) * H, { nu: 4, nv: 28, w: (t, a, p) => B.torsoW(p) });
  if (o.gem !== false) { const p = B.torso((o.low ?? 0.86) - 0.03, 0, off + 0.004 * H); M.use(G(o.gem || '#20a060', 'gem'), B.torsoW(p)); const r = (o.gr ?? 0.011) * H; M.ball(p, [r * 0.8, r, r * 0.5], { nu: 8, nv: 6 }); }
}
export function bow(B, at, m, s = 1, o = {}) { // ribbon bow in model space
  const M = B.M, r = 0.03 * B.H * s; M.use(G(m, 'satin'), o.w || B.torsoW(at)); const F = o.F || frame(o.n || [0, 0, 1]);
  M.ball(at, r * 0.35, { nu: 6, nv: 4 });
  for (const k of [1, -1]) { M.ball(inF(F, at, [k * r * 0.8, 0, 0]), [r * 0.7, r * 0.5, r * 0.22], { F, nu: 8, nv: 6 }); if (o.tails !== false) M.tube([at, inF(F, at, [k * r * 0.5, -r * 1.2, 0.002]), inF(F, at, [k * r * 0.7, -r * (o.tl ?? 2), 0])], t => [r * 0.25, r * 0.06], { nu: 4, nv: 3, up: F[2] }); }
}
export function scarf(B, m, o = {}) {
  m = G(m, 'wool'); const M = B.M, H = B.H, c = B.torso(1.1, 0), zc = (B.torso(1.1, 0)[2] + B.torso(1.1, PI)[2]) / 2; M.use(m, wmix(M.w('chest'), M.w('neck'), 0.4));
  const r = B.nr + 0.012 * H; M.torus([0, B.y(1.1), zc], r, (o.r ?? 0.02) * H, { sy: 1.2, nu: M.seg(18, 10), nv: 8 });
  if (o.tail !== false) { const p0 = [r * 0.5, B.y(1.08), zc + r], pts = [p0, B.torso(0.85, 0.35, 0.03 * H), B.torso(0.55, 0.4, 0.035 * H)]; const ids = springChain(M, 'scarf', 'chest', pts, { k: 50, d: 6 }); const wf = alongW(ids, pts, M.b('chest'));
    M.tube(t => spline(pts, t), [0.022 * H, 0.006 * H], { ell: true, nu: 6, nv: 6, up: [0, 0, 1], w: (t, a, p) => wf(p) }); }
}
// Rope or chain wrapped around the torso / hanging.
export function chainLoop(B, pts, o = {}) {
  const M = B.M, r = (o.r ?? 0.012) * B.H; M.use(G(o.m || '#55585e', 'metal'));
  let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i], pts[i - 1]);
  const n = Math.max(2, Math.round(L / (r * 2.6) * (M.detail < 0.6 ? 0.5 : 1)));
  if (M.detail < 0.6 || o.rope) { if (o.rope) M.use(G(o.m || '#a08860', 'wool')); M.tube(t => spline(pts, t), r * (o.rope ? 1 : 0.9), { nu: 6, nv: Math.max(4, n), w: (t, a, p) => o.w ? o.w(p, t) : M.curW, shape: (a, t) => 1 + 0.15 * Math.sin(a * 2 + t * n * 3) }); return; }
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = spline(pts, t), d = norm(sub(spline(pts, Math.min(1, t + 0.01)), spline(pts, Math.max(0, t - 0.01)))); const F = frame(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
    const G2 = i % 2 ? [F[2], F[0], F[1]] : [F[2], F[1], mul(F[0], -1)]; const G3 = [G2[0], G2[1], cross(G2[0], G2[1])];
    M.curW = o.w ? o.w(p, t) : M.curW; M.torus(p, r, r * 0.38, { F: G3, sx: 1.5, nu: 8, nv: 4 }); }
}
export function shackle(B, kind, s, t, o = {}) { const m = G(o.m || '#4a4c52', 'metal'); B.limb(kind, s, m, { t0: t - 0.09, t1: t + 0.09, off: (o.off ?? 0.012) * B.H, hem0: 0.012 * B.H, hem1: 0.012 * B.H, nv: 1 }); }

// ------------------------------------------------------------------ headwear (head units)
function hatBase(A, o = {}) { const K = skull(A), b = o.b ?? 0.45; const ring = []; let rx = 0, rzf = 0, rzb = 0; const c = K.C; const f = K.at(0, b), bk = K.at(PI, b), sd = K.at(PI / 2, b); return { K, y: (f[1] + bk[1]) / 2 + (o.dy || 0), zc: (f[2] + bk[2]) / 2, rx: sd[0] + (o.pad ?? 0.12), rz: (f[2] - bk[2]) / 2 + (o.pad ?? 0.12), top: K.at(0, PI / 2)[1] }; }

export function hat(A, kind, o = {}) {
  const M = A.M, S = A.S; if (!kind) return;
  const hbn = o.bone === false ? 'head' : 'hat';
  const hb = hatBase(A, o);
  if (hbn === 'hat' && !M.has('hat')) M.bone('hat', 'head', A.W([0, hb.y, hb.zc]));
  const tilt = rot(o.tx ?? -0.08, o.ty ?? 0, o.tz ?? 0), org = [o.dx || 0, hb.y, hb.zc + (o.dz || 0)];
  const T = p => A.W(add(org, ap(tilt, p)));
  const m = G(o.m || o.col || '#5a3a2a', o.kindM || 'wool'), m2 = G(o.m2 || o.col2 || '#c8a040', o.kind2 || 'metal');
  const use = mm => M.use(mm, hbn);
  const sz = o.sz ?? hb.rz / hb.rx, R = hb.rx * (o.s ?? 1);
  // lathe in hat space (x radius = R units), elliptical
  const lathe = (prof, q = {}) => { const e = q.round ? 1 : sz; M.with(p => T(p), () => M.lathe(prof.map(([r, y]) => [r * R, y]), { nu: q.nu || M.seg(24, 10), sz: e, smooth: q.smooth, nv: q.nv, shape: q.shape, warp: q.warp, c: q.c, a0: q.a0, a1: q.a1, flip: q.flip })); };
  const under = (prof, q = {}) => lathe(prof.slice().reverse(), { ...q, c: () => shade(M.curC, 0.6) });
  const brim = (r1, droop = 0, q = {}) => { const th = 0.04; const pr = [[0.98, 0.02], [lerp(1, r1, 0.5), 0.03 + droop * 0.3 + (q.curve || 0)], [r1, droop]]; lathe(pr.slice().reverse().map(([r, y]) => [r, y + th]), { ...q, smooth: true, nv: 4 }); lathe(pr, { ...q, smooth: true, nv: 4, c: () => shade(M.curC, 0.55) }); lathe([[r1, droop], [r1 + 0.02, droop + th / 2], [r1, droop + th]], { ...q }); };
  use(m);
  const H_ = HATS[kind]; if (!H_) { console.warn('hat?', kind); return; }
  H_({ A, M, S, o, T, m, m2, use, R, sz, lathe, under, brim, hb, org, tilt });
  M.info.hat = kind;
}
export function feather(X, from, dir, L = 1.6, c = '#e8c040', o = {}) {
  const { A, M, T, S } = X, m = mat('feather', c, { scale: 20 }); X.use(m);
  const bend = o.bend || [0, -0.5, -0.3], pts = [0, 0.33, 0.66, 1].map(t => add(madd(from, dir, L * t), mul(bend, t * t * L)));
  const W = pts.map(T); let w = M.w(M.has('hat') ? 'hat' : 'head'), wf = () => w;
  if (!M.has('plume1') && o.spring !== false) { const ids = springChain(M, 'plume', M.has('hat') ? 'hat' : 'head', W, { k: 110, d: 16, g: 0.1, lim: 0.16, drag: 0.6 }); wf = alongW(ids, W, w[0], 0.5); }
  const wd = (o.w ?? 0.22);
  M.tube(t => spline(W, t), t => [Math.max(0.004, wd * Math.sin(Math.min(1, t * 0.9 + 0.08) * PI) ** 0.7 * (1 + 0.15 * Math.sin(t * 40))) * S, 0.025 * S], { nu: 6, nv: M.seg(14, 6), up: o.up || [1, 0.3, 0], w: (t, a, p) => wf(p), c: t => shade(m.c, 0.75 + 0.4 * t) });
}
export const HATS = {
  // cavalier / Puss hat
  cavalier(X) { const { o, lathe, brim, use, m, m2, R } = X; lathe([[1, 0], [1.0, 0.3], [0.9, 0.62], [0.55, 0.8], [0, 0.84]], { smooth: true, nv: 8 });
    brim(o.brim ?? 2.0, -0.05, { warp: (q, a) => { const up = gauss(ang(a - (o.pin ?? 1.6)), 0.9) * (o.upturn ?? 0.9), r = Math.hypot(q[0], q[2]) / R; const k = Math.max(0, r - 1); return [q[0] * (1 - up * k * 0.35), q[1] + up * k * k * 0.9 + 0.06 * Math.sin(a * 3) * k, q[2] * (1 - up * k * 0.35)]; } });
    use(G(o.band || '#3a2a1a', 'leather')); lathe([[1.02, 0.04], [1.03, 0.2], [1.0, 0.22]]);
    if (o.plume !== false) feather(X, [R * 0.95, 0.2, 0.1], norm([0.35, 0.75, -0.6]), o.pl ?? 2.0, o.plume || '#e8b830', { bend: [0.1, -0.45, -0.35], w: 0.3 }); },
  wizard(X) { const { o, lathe, brim, use, m2 } = X, h = o.h ?? 2.6, bend = o.bend ?? 0.7; const warp = (q, a, v) => { const t = clamp(q[1] / h); return [q[0] + (o.bx ?? 0.2) * t * t * h * 0.4, q[1] - t ** 3 * h * 0.25 * bend, q[2] - bend * t * t * h * 0.45]; };
    lathe([[1.02, 0], [0.85, h * 0.25], [0.55, h * 0.5], [0.28, h * 0.75], [0.02, h]], { smooth: true, nv: 12, warp, shape: (a, v) => 1 + 0.05 * Math.sin(v * 20 + a * 2) }); brim(o.brim ?? 1.75, o.droop ?? -0.15, { warp: (q, a) => [q[0], q[1] + 0.07 * Math.sin(a * 3 + 1) * Math.max(0, Math.hypot(q[0], q[2]) / X.R - 1), q[2]] });
    if (o.band !== false) { use(G(o.band || '#c8a040', o.kind2 || 'cloth')); lathe([[1.04, 0.03], [0.99, 0.28]], { warp }); } },
  witch(X) { HATS.wizard({ ...X, o: { h: 2.3, bend: 1.0, brim: 1.9, droop: -0.1, band: '#4a2a5a', ...X.o } }); },
  crown(X) { const { o, lathe, use, m, m2, M, T, R, S, sz } = X, n = o.n ?? 8, h = o.h ?? 0.4, sp = o.spike ?? 0.35; use(G(o.col || '#e0b040', 'metal'));
    const nu = n * 4; const r = o.r ?? 0.92;
    M.with(T, () => { M.grid(nu, 3, (u, v, i, j) => { const a = u * TAU, ph = (i % 4) / 4, tipk = i % 4 === 2 ? 1 : i % 4 === 0 ? 0 : 0.35, y = j === 0 ? 0 : j === 1 ? h : j === 2 ? h + sp * tipk * (o.alt && (i >> 2) % 2 ? 0.5 : 1) : h + sp * tipk * (o.alt && (i >> 2) % 2 ? 0.5 : 1); const rr = R * r * (1 + 0.12 * (y / (h + sp))) * (j === 3 ? 0.93 : 1); return [Math.sin(a) * rr, y, Math.cos(a) * rr * sz]; }, { wrap: true });
      M.grid(nu, 1, (u, v, i) => { const a = u * TAU, tipk = (i % 4 === 2 ? 1 : i % 4 === 0 ? 0 : 0.35) * (o.alt && (i >> 2) % 2 ? 0.5 : 1), y = v ? 0 : h + sp * tipk, rr = R * r * (1 + 0.12 * (y / (h + sp))) * 0.93; return { p: [Math.sin(a) * rr, y, Math.cos(a) * rr * sz], c: shade(M.curC, 0.5) }; }, { wrap: true });
      for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, k = o.alt && i % 2 ? 0.5 : 1, y = h + sp * k, rr = R * r * (1 + 0.12 * y / (h + sp)) * 0.97; if (o.orbs !== false) M.ball([Math.sin(a) * rr, y, Math.cos(a) * rr * sz], 0.06, { nu: 6, nv: 4 }); } });
    if (M.detail > 0.4) for (let i = 0; i < n; i++) { const a = i / n * TAU; use(mat('gem', (o.gems || ['#c01830', '#1848c0', '#189048'])[i % (o.gems || [1, 2, 3]).length])); M.ball(T([Math.sin(a) * R * r * 1.04, h * 0.5, Math.cos(a) * R * r * 1.04 * sz]), 0.075 * S, { nu: 6, nv: 4 }); }
    if (o.velvet) { use(G(o.velvet, 'velvet')); lathe([[r * 0.95, 0.05], [r * 0.9, h + 0.1], [r * 0.5, h + sp + 0.1], [0, h + sp + 0.15]], { smooth: true, nv: 6 }); } },
  tiara(X) { const { o, M, T, R, S, sz, use } = X; use(G(o.col || '#e8c050', 'metal')); const n = 5, h = o.h ?? 0.4;
    M.with(T, () => { M.tube(t => { const a = lerp(-1.3, 1.3, t); return [Math.sin(a) * R, 0.02 + 0.05 * Math.cos(a * 1.2), Math.cos(a) * R * sz]; }, 0.035, { nu: 5, nv: 16 });
      for (let i = 0; i < n; i++) { const a = (i - 2) * 0.36, hh = h * (1 - Math.abs(i - 2) * 0.28), b = [Math.sin(a) * R, 0.05, Math.cos(a) * R * sz], s = [Math.cos(a) * 0.13, 0, -Math.sin(a) * 0.13]; M.tube([add(b, s), add(madd(b, s, 0.6), [0, hh * 0.6, 0.02]), add(b, [0, hh, 0.03]), add(madd(b, s, -0.6), [0, hh * 0.6, 0.02]), sub(b, s)], 0.025, { nu: 4, nv: 10 }); M.ball(add(b, [0, hh, 0.03]), 0.045, { nu: 6, nv: 4 }); } });
    use(mat('gem', o.gem || '#d02040')); M.ball(T([0, h * 0.5, R * sz + 0.03]), 0.07 * S, { nu: 6, nv: 4 }); },
  circlet(X) { const { o, M, T, R, S, sz, use } = X; use(G(o.col || '#e0b040', 'metal')); M.with(T, () => M.torus([0, 0, 0], R, o.th ?? 0.04, { sz, nu: 28, nv: 5 })); if (o.gem) { use(mat('gem', o.gem)); M.ball(T([0, 0.02, R * sz + 0.03]), [0.07 * S, 0.1 * S, 0.05 * S], { nu: 6, nv: 4 }); } },
  flowers(X) { const { o, M, T, R, S, sz, use } = X, n = o.n ?? 11, r = rng(5), cs = o.cols || ['#e84a6a', '#f0f0f0', '#f0c030', '#c060c0', '#f08040'];
    use(mat('leaf', '#4a7a30')); M.with(T, () => M.torus([0, 0, 0], R, 0.06, { sz, nu: 24, nv: 5 }));
    for (let i = 0; i < n; i++) { const a = i / n * TAU, c = [Math.sin(a) * R * 1.05, 0.05 + (r() - 0.5) * 0.08, Math.cos(a) * R * sz * 1.05], F = frame([Math.sin(a), 0.5, Math.cos(a)]), s = (o.size ?? 0.17) * (0.8 + 0.4 * r());
      use(mat('cloth', cs[i % cs.length], { bump: 0.3 })); M.with(T, () => M.grid(10, 2, (u, v) => { const q = u * TAU, rr = s * v * (0.65 + 0.35 * Math.cos(q * 5)); return { p: inF(F, c, [Math.cos(q) * rr, Math.sin(q) * rr, 0.06 * (1 - v) + 0.03]), c: shade(M.curC, 0.7 + 0.4 * v) }; }, { wrap: true, flip: true }));
      use(mat('gloss', '#e8a020')); M.ball(T(inF(F, c, [0, 0, 0.09])), s * 0.3 * S, { nu: 6, nv: 4 }); } },
  helmet(X) { // rounded kettle / bascinet / great helm
    const { o, lathe, brim, use, M, T, R, S, m, m2 } = X; use(G(o.col || '#a8acb4', 'metal'));
    const st = o.style || 'kettle';
    if (st === 'kettle') { lathe([[1.05, -0.1], [1.08, 0.3], [0.85, 0.75], [0.4, 0.98], [0, 1.02]], { smooth: true, nv: 8 }); brim(1.6, -0.25); }
    else if (st === 'cone') { lathe([[1.05, -0.15], [1.05, 0.3], [0.7, 0.9], [0.05, 1.5]], { smooth: true, nv: 8 }); if (o.nasal !== false) M.with(T, () => M.box([0, -0.4, R * X.sz * 1.08], [0.07, 0.35, 0.03])); if (o.horns) for (const k of [1, -1]) { use(G(o.horns, 'horn')); M.with(T, () => M.tube([[k * R * 0.9, 0.2, 0], [k * (R + 0.6), 0.3, 0], [k * (R + 0.9), 0.9, 0.1], [k * (R + 0.8), 1.4, 0.2]], t => 0.22 * (1 - t) + 0.01, { nu: 8, nv: 8 })); } }
    else { // closed helm covering the face
      const h = o.h ?? 1;
      const pr = st === 'great' ? [[1.12, -1.75], [1.18, -1.0], [1.18, 0.2], [1.05, 0.6], [0.6, 0.8], [0, 0.82]] : st === 'sallet' ? [[1.25, -1.5], [1.15, -0.6], [1.15, 0.2], [0.9, 0.75], [0.4, 1.0], [0, 1.03]] : [[1.0, -1.7], [1.2, -1.0], [1.2, 0.1], [1.0, 0.65], [0.5, 0.98], [0, 1.05]];
      const warp = (q, a) => { const f = Math.max(0, Math.cos(a)); const snout = st === 'great' ? 0.12 : (o.snout ?? 0.4); return [q[0], q[1] * h, q[2] + snout * f ** 4 * gauss(q[1] + 0.9, 0.6) - (st === 'sallet' ? 0.6 * Math.max(0, -Math.cos(a)) * ss(-0.5, -1.5, q[1]) : 0)]; };
      lathe(pr, { smooth: st !== 'great', nv: 12, warp, nu: M.seg(24, 12) }); lathe([[0, -1.6], [pr[0][0], -1.75]], { warp, c: () => [0.02, 0.02, 0.02] });
      use(mat('gloss', o.eyes || '#080808', { rough: 0.9, emit: o.eyes ? 2.5 : 0 }));
      for (const k of [1, -1]) M.with(T, () => M.grid(6, 1, (u, v) => { const a = k * lerp(0.12, 0.95, u), y = -0.72 + v * 0.13 + (o.angry ? -0.12 * (1 - u) * (o.angry) + 0.05 : 0), rr = R * (st === 'sallet' ? 1.175 : 1.215); return warp([Math.sin(a) * rr, y, Math.cos(a) * rr * X.sz], a); }, { flip: k < 0 }));
      if (st !== 'sallet' && M.detail > 0.5) for (let i = 0; i < 4; i++) for (const k of [1, -1]) M.with(T, () => { const a = k * (0.3 + (i % 2) * 0.25), y = -1.1 - (i >> 1) * 0.2; M.ball(warp([Math.sin(a) * R * 1.2, y, Math.cos(a) * R * 1.2 * X.sz], a), 0.045, { nu: 5, nv: 3 }); });
      use(G(o.trim || o.col || '#a8acb4', 'metal')); M.with(T, () => M.tube([[0, -1.6, 1.25], [0, -0.9, 1.3], [0, 0.2, 1.25], [0, 0.9, 0.7], [0, 1.08, 0], [0, 0.8, -0.8], [0, 0.1, -1.22]].map(([x, y, z]) => { const a = z > 0 ? 0 : PI; const yy = st === 'great' ? Math.min(y, 0.84) : y; return warp([x, yy, z * R * X.sz * (st === 'great' && y > 0.7 ? 0.8 : 1)], a); }), [0.05, 0.07], { ell: true, nu: 5, nv: 16, up: [1, 0, 0] }));
      if (o.horns) for (const k of [1, -1]) { use(G(o.horns, 'horn')); M.with(T, () => M.tube([[k * R, 0.2, 0], [k * (R + 0.6), 0.4, 0], [k * (R + 0.9), 1.0, 0.1], [k * (R + 0.8), 1.5, 0.2]], t => 0.22 * (1 - t) + 0.01, { nu: 8, nv: 8 })); }
    }
    if (o.plume) { if (o.crest) { use(mat('feather', o.plume)); M.with(T, () => M.tube(t => { const a = lerp(-0.6, 2.0, t); return [0, 0.3 + Math.cos(a) * 0.95, -Math.sin(a) * 1.0 * X.sz + 0.2]; }, t => [0.1, 0.3 * Math.sin(t * PI) + 0.05], { nu: 6, nv: 12, up: [0, 1, 0], upFix: null })); }
      else for (let i = 0; i < (o.np || 3); i++) feather(X, [0, 0.95, 0], norm([(i - 1) * 0.35, 1, -0.3]), 1.7, Array.isArray(o.plume) ? o.plume[i % o.plume.length] : o.plume, { bend: [0, -0.5, -0.6], w: 0.28, spring: i === 0 }); } },
  cap(X) { const { o, lathe, use, brim } = X; lathe([[1.04, -0.1], [1.08, 0.25], [0.9, 0.6], [0.45, 0.8], [0, 0.83]], { smooth: true, nv: 7, warp: o.slouch ? (q => [q[0] + o.slouch * q[1] * q[1], q[1], q[2] - (o.back || 0) * q[1]]) : null }); if (o.brim) brim(o.brim, o.droop ?? -0.1); if (o.cuff !== false) { use(G(o.cuff || shade(X.m.c, 0.8), X.m.kind)); lathe([[1.06, -0.14], [1.13, -0.1], [1.13, 0.14], [1.07, 0.18]]); } if (o.pom) { use(G(o.pom, 'wool')); X.M.ball(X.T([o.slouch ? o.slouch * 0.7 : 0, 0.9, 0]), 0.2 * X.S); } },
  // floppy bycocket / robin hood / liripipe
  toque(X) { const { o, lathe, use } = X; const h = o.h ?? 1.5; lathe([[1.04, -0.05], [1.1, 0.4], [0.8, h * 0.65], [0.35, h * 0.9], [0.02, h]], { smooth: true, nv: 10, warp: q => { const t = clamp(q[1] / h); return [q[0] * (1 - 0.3 * t), q[1] - (o.flop ?? 0.35) * t * t, q[2] - (o.backz ?? 0.8) * t * t]; } }); use(G(o.cuff || shade(X.m.c, 0.75), X.m.kind)); const cw = (q, a) => [q[0], q[1] + (o.peak ?? 0.3) * Math.max(0, Math.cos(a)) ** 4 * (q[1] > 0.1 ? 1 : 0), q[2]]; lathe([[1.05, -0.1], [1.16, 0.0], [1.22, 0.3]], { warp: cw }); lathe([[1.22, 0.3], [1.08, 0.2]], { warp: cw }); if (o.plume) feather(X, [X.R, 0.2, -0.1], norm([0.2, 0.8, -0.6]), 1.6, o.plume, { w: 0.16, bend: [0, -0.2, -0.3] }); },
  beret(X) { const { o, lathe, use } = X; lathe([[1.02, -0.05], [1.05, 0.1], [1.6, 0.3], [1.5, 0.5], [0.8, 0.68], [0, 0.72]], { smooth: true, nv: 10, warp: q => [q[0] + 0.25 * q[1] * 1.5, q[1] - 0.25 * Math.max(0, q[0]) * 0.6, q[2]] }); if (o.plume) feather(X, [-X.R * 0.8, 0.4, 0], norm([-0.5, 0.6, -0.6]), 1.5, o.plume, { w: 0.25 }); },
  tricorn(X) { const { o, lathe, use, M, T, R, m } = X; lathe([[1.02, 0], [1.0, 0.4], [0.7, 0.75], [0, 0.85]], { smooth: true, nv: 7 });
    const n = o.n ?? 3, f = a => { const k = (Math.cos((a) * n) * 0.5 + 0.5); return k; }; // corners where k=1 (front at a=0)
    const P = (u, v, ins) => { const a = u * TAU, k = f(a + (o.rotA || 0)), r = lerp(1.0, lerp(1.25, o.size ?? 2.1, k ** 1.5), v), y = lerp(0, lerp(o.wall ?? 0.75, 0.25, k), v) ; const rr = (r - ins) * R; return [Math.sin(a) * rr, y + 0.1 * Math.sin(v * PI) * -1, Math.cos(a) * rr * X.sz]; };
    for (const s of [0, 1]) M.with(T, () => M.grid(M.seg(36, 18), 4, (u, v) => ({ p: P(u, v, s ? 0.04 : 0), c: s ? shade(m.c, 0.7) : m.c }), { wrap: true, flip: !!s }));
    if (o.trim !== false) { use(G(o.trim || '#d0a040', 'metal')); M.with(T, () => M.tube(t => P(t % 1, 1, 0.02), 0.045, { nu: 5, nv: M.seg(48, 18) })); }
    if (o.plume) feather(X, [R * 0.9, 0.5, -0.2], norm([0.5, 0.6, -0.6]), 1.8, o.plume, { w: 0.35 });
    if (o.skull) { use(mat('gloss', '#e8e0d0')); M.ball(T([0, 0.5, R * X.sz * 1.25]), [0.16 * X.S, 0.16 * X.S, 0.06 * X.S]); } },
  bandana(X) { const { o, lathe, use, M, T, R } = X; lathe([[1.06, -0.12], [1.08, 0.2], [0.9, 0.58], [0.45, 0.78], [0, 0.8]], { smooth: true, nv: 7 }); M.with(T, () => { M.ball([0, 0, -R * X.sz * 1.08], 0.16, { nu: 8, nv: 6 }); for (const k of [1, -1]) M.tube([[0, 0, -R * X.sz * 1.1], [k * 0.2, -0.4, -R * X.sz * 1.3], [k * 0.3, -0.8, -R * X.sz * 1.3]], t => [0.14 * (1 - t * 0.5), 0.03], { nu: 5, nv: 4, up: [0, 0, 1] }); }); },
  chef(X) { const { lathe } = X; lathe([[1.03, -0.05], [1.05, 0.5], [1.35, 0.9], [1.4, 1.4], [1.0, 1.75], [0, 1.8]], { smooth: true, nv: 10, shape: (a, v) => 1 + 0.06 * Math.sin(a * 10) * ss(0.3, 0.6, v) }); },
  mortar(X) { const { lathe, M, T, R, use, o } = X; lathe([[1.04, -0.1], [1.05, 0.45], [0, 0.5]]); M.with(T, () => M.box([0, 0.52, 0], [R * 1.4, 0.06, R * 1.4], { R: rot(0, PI / 4, 0), b: 0.03 })); use(G(o.tassel || '#e0b040', 'satin')); M.with(T, () => { M.ball([0, 0.58, 0], 0.08); M.tube([[0, 0.58, 0], [R * 1.0, 0.58, R * 0.6], [R * 1.25, 0.5, R * 0.75], [R * 1.27, -0.1, R * 0.76]], t => 0.025 + 0.06 * ss(0.7, 0.8, t), { nu: 5, nv: 10 }); }); },
  top(X) { const { lathe, brim, o, use } = X, h = o.h ?? 1.5; lathe([[1, 0], [0.95, h * 0.5], [1.08, h], [0, h]]); brim(1.5, 0.05, { curve: -0.05 }); use(G(o.band || '#802020', 'satin')); lathe([[1.02, 0.03], [1.0, 0.3]]); },
  straw(X) { const { lathe, brim, use, o } = X; use(G(o.col || '#d8b868', 'weave' in {} ? '' : 'knit')); lathe([[1.02, 0], [0.98, 0.5], [0.7, 0.8], [0, 0.85]], { smooth: true, nv: 6 }); brim(o.brim ?? 2.3, -0.2, { shape: a => 1 + 0.03 * Math.sin(a * 17) }); use(G(o.band || '#a03030')); lathe([[1.04, 0.04], [1.02, 0.22]]); },
  hennin(X) { HATS.wizard({ ...X, o: { h: 2.4, bend: 0.01, bx: 0, brim: 1.01, ...X.o } }); },
  veil(X) { const { A, o } = X; },
  bonnet(X) { const { A, M, m, o, use } = X, K = skull(A); // coif framing the face
    for (const s of [0, 1]) M.grid(M.seg(20, 10), M.seg(8, 5), (u, v) => { const a = lerp(-2.6, 2.6, u); const b = lerp(0.75, -0.2, 0); const th = lerp(0, 1, v); // param: around face opening
      const ang_ = lerp(-2.5, 2.5, u), d0 = [Math.sin(ang_) * 0.75, Math.cos(ang_) * 0.85 + 0.1, 0.75], d1 = [Math.sin(ang_) * 0.3, Math.cos(ang_) * 0.3 - 0.1, -1]; const d = norm(mix(norm(d0), norm(d1), th * 0.92)); const puff = (o.puff ?? 0.15) + 0.12 * Math.sin(th * PI) + (v < 0.15 && o.frill !== false ? 0.08 + 0.04 * Math.sin(u * 90) : 0) - s * 0.04;
      const aa = Math.atan2(d[0], d[2]), bb = Math.asin(clamp(d[1], -1, 1)); return { p: A.W(K.at(aa, bb, puff)), c: s ? shade(m.c, 0.6) : m.c }; }, { flip: !s }); },
  jester(X) { const { lathe, M, T, R, use, o } = X; lathe([[1.05, -0.1], [1.05, 0.3], [0.7, 0.7], [0, 0.8]], { smooth: true, nv: 6 }); const cs = o.cols || ['#b02030', '#e0b020', '#303090']; for (let i = 0; i < 3; i++) { const k = i - 1; use(G(cs[i])); const pts = [[k * 0.4, 0.4, 0], [k * 1.0, 1.2, 0], [k * 1.7, 1.2 - (k ? 0 : -0.6), k ? 0 : -0.6], [k * 2.0, 0.6 + (k ? 0 : 0.6), k ? 0 : -1.2]]; M.with(T, () => M.tube(pts, t => 0.4 * (1 - t) + 0.03, { nu: 8, nv: 8 })); use(G('#e0b040', 'metal')); M.ball(T(pts[3]), 0.13 * X.S, { nu: 6, nv: 4 }); } },
  headband(X) { const { lathe, o, M, T, R } = X; lathe([[1.0, -0.1], [1.05, -0.08], [1.05, 0.14], [1.0, 0.16]].map(([r, y]) => [r * (o.r ?? 1), y * (o.h ?? 1)])); if (o.tails) M.with(T, () => { for (const k of [1, -1]) M.tube([[0, 0, -R * X.sz], [k * 0.25, -0.3, -R * X.sz - 0.5], [k * 0.4, -0.7, -R * X.sz - 0.8]], t => [0.1, 0.02], { nu: 4, nv: 5, up: [1, 0, 0] }); }); },
  // broad pirate hat with a turned-up front
  buccaneer(X) { const { o, lathe, brim, use, M, T, R, sz } = X, br = o.brim ?? 2.2, up = o.up ?? 0.8;
    lathe([[1.03, -0.05], [1.02, 0.4], [0.8, 0.75], [0, 0.85]], { smooth: true, nv: 7 });
    const warp = (q, a) => { const r = Math.hypot(q[0], q[2] / sz) / R, k = Math.max(0, r - 1) / (br - 1), f = Math.max(0, Math.cos(a - (o.rotA || 0))) ** 1.5, lift = up * f * k * k * 0.75; const sh = 1 - 0.2 * f * k * up; return [q[0] * sh, q[1] + lift - 0.12 * k * (1 - f) + 0.05 * Math.sin(a * 3) * k, q[2] * sh]; };
    brim(br, -0.05, { warp, nu: M.seg(32, 14) });
    if (o.trim) { use(G(o.trim, 'metal')); M.with(T, () => M.tube(t => { const a = t * TAU; return warp([Math.sin(a) * br * R, -0.03, Math.cos(a) * br * R * sz], a); }, 0.04, { nu: 4, nv: M.seg(36, 16) })); }
    use(G(o.band || '#2a2020', 'leather')); lathe([[1.05, 0.03], [1.05, 0.22], [1.02, 0.24]]);
    if (o.plume) for (let i = 0; i < 2; i++) feather(X, [R * 0.9, 0.3, -0.1 - i * 0.2], norm([0.3, 0.8, -0.5 - i * 0.3]), 2.0 - i * 0.4, o.plume, { bend: [0.1, -0.5, -0.4], w: 0.35, spring: i === 0 }); },
  custom(X) { X.o.fn(X); },
};
// Glasses, eye patches, earrings.
export function glasses(A, o = {}) {
  const M = A.M; M.use(G(o.col || '#2a2a2a', 'metal'), 'head'); const r = (o.r ?? 1.25);
  const fw = o.fwd ?? 1.9;
  for (const e of A.eyes) { const c = madd(e.c, e.F[2], e.r * fw); const F = [e.F[0], e.F[2], mul(e.F[1], -1)];
    M.torus(A.W(c), e.r * r * A.S, 0.018 * A.S * (o.th || 1), { F: [e.F[0], cross(e.F[1], e.F[0]).map(x => x), e.F[1]].length ? frameY(e.F) : null, nu: 16, nv: 4 });
    if (o.dark) { M.use(mat('gloss', '#101014', { rough: 0.1 }), 'head'); M.ball(A.W(c), [e.r * r * A.S, e.r * r * A.S, 0.02 * A.S], { F: e.F, nu: 12, nv: 6 }); M.use(G(o.col || '#2a2a2a', 'metal'), 'head'); }
    M.tube([A.W(add(c, [e.k * e.r * r, 0, 0])), A.W(A.on([e.k, 0.15, 0.1], 0.04))], 0.015 * A.S, { nu: 4, nv: 1 }); }
  if (A.eyes.length === 2) { const a = madd(A.eyes[0].c, A.eyes[0].F[2], A.eyes[0].r * fw), b = madd(A.eyes[1].c, A.eyes[1].F[2], A.eyes[1].r * fw), d = A.eyes[0].r * r; M.tube([A.W(add(a, [-d, 0.02, 0])), A.W(add(mix(a, b, 0.5), [0, 0.06, 0.04])), A.W(add(b, [d, 0.02, 0]))], 0.016 * A.S, { nu: 4, nv: 4 }); }
}
const frameY = F => [F[0], F[2], cross(F[0], F[2])];
export function eyepatch(A, o = {}) {
  const M = A.M, e = A.eyes[o.side === 'L' ? 0 : 1] || A.eyes[0]; if (!e) return; M.use(mat('leather', '#1a1412'), 'head');
  M.ball(A.W(madd(e.c, e.F[2], e.r * 0.9)), [e.r * 1.6 * A.S, e.r * 1.4 * A.S, e.r * 0.7 * A.S], { F: e.F, nu: 10, nv: 6 });
  const K = skull(A); M.tube(t => { const a = lerp(-PI, PI, t); return A.W(K.at(a, 0.25 + 0.28 * Math.sin(a) * -e.k * 1 + 0.1, 0.03 + (o.pad || 0))); }, 0.02 * A.S, { nu: 4, nv: 24 });
}
