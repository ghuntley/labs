// Shared outfit pieces for the people roster.
import * as K from '../../beasts/build/kit.js';
const { M, W, lerp, ss, gauss, add, sub, mul, madd, mix, norm, col, shade, mat, wmix, spline, rot, frame, inF, PI, TAU, rng, ang, clamp } = K;

export const GOLD = M.trim('#a8822e', '#d8b860'), SILV = M.trim('#a8acb4', '#e0e4ea', { metal: 0.4 });
export const ERMINE = M.dots('#dcd8d0', '#3a3a3a', { scale: 34 });
export const WHITE = M.linen('#d8d2c4'), BLACK = M.cloth('#26242a');
export const EYES = { brown: ['#5b3b22', '#b08050'], blue: ['#3e6a96', '#a0c0d8'], green: ['#4a6a3a', '#b0b070'], grey: ['#6a7480', '#b8c0c8'], hazel: ['#6a5a2a', '#c0a060'], dark: ['#3a2416', '#8a6040'] };
export const eyes = k => ({ iris: EYES[k][0], iris2: EYES[k][1] });

// Scatter small emblems over the torso.
export function scatter(k, m, shape, s, pts, o = {}) { for (const [u, a] of pts) k.emblem(m, shape, u, a, s, o); }
// Emblem lying on a skirt.
export function skirtEmblem(k, S, m, shape, t, a, s) {
  const { B, M: Mo } = k, p = S.P(t, a, -0.004 * B.H), q = S.P(Math.min(1, t + 0.05), a, -0.004 * B.H), r = S.P(t, a + 0.05, -0.004 * B.H);
  const n = norm(K.cross(sub(q, p), sub(r, p))); const F = frame(n[0] * Math.sin(a) + n[2] * Math.cos(a) < 0 ? mul(n, -1) : n);
  Mo.use(K.G(m), S.wf(p, t, Math.atan2(Math.sin(a), Math.cos(a))));
  Mo.slab(K.SHAPES[shape].map(([x, y]) => [x * s * B.H, y * s * B.H]), 0.002 * B.H, { at: p, F, b: 0.0005 * B.H });
}
// Stiff pointed shoulder wings (doublets, tabards).
export function wings(k, m, o = {}) {
  const { B, M: Mo, H } = k, s = (o.s ?? 1) * H;
  B.both((sd, q) => { const c = B.armC(sd, -0.05), w = wmix(Mo.w('shoulder' + sd), Mo.w('upperArm' + sd), 0.5);
    const F = B.armFrame(sd), cc = madd(B.armC(sd, 0.08), F.up, 0.004 * H), r = B.armR(0.2) * 1.25 + 0.012 * s, Fr = [F.f, F.d, K.cross(F.f, F.d)];
    Mo.use(K.G(m), w); Mo.ball(cc, [r, 0.016 * s, r * 1.05], { F: Fr, nu: Mo.seg(14, 8), nv: 6 });
    if (o.trim) { Mo.use(K.G(o.trim, 'trim'), w); Mo.torus(cc, r * 0.99, 0.004 * H, { F: Fr, sz: 1.05, nu: Mo.seg(14, 8), nv: 4 }); } });
}
// Hose or stockings from t0 down.
export function hose(k, m, t0 = 0.8, o = {}) { k.B.both(s => k.B.limb('leg', s, K.G(m), { t0, t1: 2.05, off: (o.off ?? 0.003) * k.H, ...o })); k.cover.legs = 2; }
// Doublet: fitted body, short flared skirt, centre trim.
export function doublet(k, m, o = {}) {
  const tr = o.trim || GOLD, { B, H } = k;
  k.top(m, { neck: 'high', u0: 0.15, off: 0.007, sleeve: o.sleeve ?? 1.95, sm: o.sm, sl: { off: 0.006, loose: 0.08, cuff: o.cuff || tr, cuffL: 0.12, ...(o.sl || {}) }, smooth: true });
  const S = k.skirt(o.skirtM || m, { u0: 0.25, hem: o.hem ?? 0.38, flare: o.flare ?? 0.045, off: 0.01, folds: 10, foldA: 0.004, trim: tr, trimH: 0.05, open: o.open ?? 0.03, edge: tr });
  if (o.centre !== false) for (const a of o.centre || [-0.12, 0.12]) W.strip(B, tr, a, { u0: 0.25, u1: 1.12, w: 0.035, off: 0.01 * H });
  W.collar(B, o.collar || tr, { h: 0.028, flare: 0.003, gap: 0.1, off: 0.004 });
  if (o.wings !== false) wings(k, o.wingM || m, { trim: tr, s: o.ws });
  k.belt(o.belt || tr, { u: 0.25, w: 0.06, off: 0.018, buckle: o.buckle || '#d8a840' });
  return S;
}
// Worcestershire school tunic: maroon with a dark V trim and shields.
export function schoolTunic(k, o = {}) {
  const { B, H } = k, red = o.m || M.wool('#6a2e30', { wear: 0.35 }), sl = o.sm || M.quilt('#4e2a36', { scale: 16, vary: 0.25 }), tr = M.braid('#2e2a32', '#6a5c48'), nl = W.neckline('v', 0.42);
  k.top(M.linen('#5a5654'), { neck: 'v', depth: 0.22, u0: 0.5, sleeve: 0, off: 0.002 });
  k.top(red, { neck: 'v', depth: 0.42, u0: 0.1, off: 0.007, sm: sl, sleeve: 1.95, sl: { off: 0.005, cuff: tr, cuffL: 0.1 }, trim: tr, trimW: 0.06, folds: 0.8 });
  W.strip(B, tr, 0, { u0: 0.15, u1: nl(0) + 0.02, w: 0.07, off: 0.01 * H });
  const S = k.skirt(red, { u0: 0.22, hem: o.hem ?? 0.37, flare: 0.035, off: 0.01, folds: 8, foldA: 0.006, trim: tr, trimH: 0.05 });
  k.skirtPanel(S, tr, { w: 0.07 });
  const sh = o.shields ?? [[0.82, 0.55, '#2e3a54'], [0.55, -0.5, '#8a7434'], [0.42, 0.45, '#8a7434']];
  for (const [u, a, c] of sh) k.emblem(M.cloth(c), 'shield', u, a, 0.018, { off: 0.01 });
  if (o.hemShields !== false) { skirtEmblem(k, S, M.cloth('#8a7434'), 'shield', 0.5, -0.5, 0.02); }
  k.belt(M.leather('#3a2a22'), { u: 0.2, w: 0.06, off: 0.018, buckle: '#8a8a90' });
  k.hose(o.legs || M.knit('#4a4448', { bump: 0.4 }));
  k.boots(o.boots || '#3a2c24', { t0: 1.6 });
  return S;
}
export function schoolDress(k, o = {}) {
  const { B } = k, blue = o.m || M.wool('#3e4a6a', { wear: 0.3 }), sl = o.sm || M.plaid('#6a3a44', '#3a3a5a', { scale: 16 }), tr = M.braid('#7a2e34', '#b08a50');
  k.top(blue, { neck: 'square', depth: 0.28, u0: 0.2, sm: sl, sleeve: 1.95, trim: tr, trimW: 0.05, sl: { cuff: tr, cuffL: 0.1 } });
  for (const a of [-0.2, 0.2]) W.strip(B, tr, a, { u0: 0.3, u1: 0.8, w: 0.04 });
  k.skirt(blue, { u0: 0.3, hem: 0.03, flare: 0.09, folds: 9, foldA: 0.01, trim: tr, trimH: 0.04 });
  k.belt(tr, { u: 0.3, w: 0.05, off: 0.016, buckle: false });
  k.shoes('#3a2a24');
}
// Princess gown with an underskirt panel.
export function gown(k, m, o = {}) {
  const { B, H } = k, tr = o.trim || GOLD, neck = o.neck || 'square', depth = o.depth ?? 0.3;
  k.top(m, { neck, depth, u0: 0.2, trim: tr, trimW: o.trimW ?? 0.045, sleeve: o.sleeve ?? 1.95, sm: o.sm, sl: { cuff: o.cuff === undefined ? tr : o.cuff, cuffL: 0.1, ...(o.sl || {}) }, folds: 0.3 });
  const S = k.skirt(o.skirtM || m, { u0: 0.32, hem: o.hem ?? 0.015, flare: o.flare ?? 0.12, folds: 10, foldA: 0.011, trim: tr, trimH: 0.035, ...(o.sk || {}) });
  if (o.panel) {
    const nl = W.neckline(neck, depth)(0);
    k.panel(o.panel, { u0: 0.25, u1: nl - 0.04, w: u => lerp(0.22, 0.42, ss(0.3, nl, u)), edge: tr });
    k.skirtPanel(S, o.panel, { w: t => 0.25 + 0.2 * t, edge: tr });
  }
  if (o.lace) W.laces(B, o.lace, { u0: 0.38, u1: 0.72, w: 0.12, n: 5, off: 0.013 * H });
  if (o.belt !== false) k.belt(o.belt || tr, { u: 0.32, w: 0.045, off: 0.02, tilt: o.tilt ?? 0.08, buckle: o.buckle ?? '#d8a840' });
  if (o.gem !== false) W.necklace(B, o.chain || '#c8a040', { low: o.low ?? 0.88, gem: o.gem || '#b02040' });
  k.shoes(o.shoes || '#4a3428');
  return S;
}
// Long robe with wide sleeves.
export function robe(k, m, o = {}) {
  const { B, H } = k, tr = o.trim;
  k.top(m, { neck: o.neck || 'v', depth: o.depth ?? 0.25, u0: 0.1, off: 0.008, loose: 0.01, sleeve: 1.85, sl: { off: 0.008, loose: 0.2, bell: o.bell ?? 0.04, b0: 0.8, cuff: tr, cuffL: 0.1 }, trim: tr, trimW: 0.06, folds: 1.4 });
  const S = k.skirt(m, { u0: 0.3, hem: o.hem ?? 0.03, flare: o.flare ?? 0.08, off: 0.018, folds: 10, foldA: 0.013, trim: tr, trimH: 0.05, ...(o.sk || {}) });
  if (tr && o.front !== false) { W.strip(B, tr, 0, { u0: 0.3, u1: W.neckline(o.neck || 'v', o.depth ?? 0.25)(0) + 0.02, w: 0.09, off: u => (0.012 + 0.01 * ss(0.9, 0.2, u)) * H }); k.skirtPanel(S, tr, { w: 0.09 }); }
  if (o.belt !== false) k.belt(o.belt || M.wool('#a08a60'), { u: 0.3, w: 0.05, off: 0.028, buckle: o.buckle ?? false, tilt: 0.03 });
  k.shoes(o.shoes || '#3a2a20');
  return S;
}
// Peasant outfit.
export function peasant(k, o = {}) {
  const m = o.m || M.linen('#8a7458', { wear: 0.6 });
  k.tunic(m, { neck: o.neck || 'v', depth: o.depth ?? 0.2, sleeve: o.sleeve ?? 1.7, sm: o.sm, sl: { loose: 0.15, baggy: 0.1, ...(o.sl || {}) }, loose: 0.006, folds: 1.4, trim: o.trim, sk: { hem: o.hem ?? 0.37, rag: o.rag } });
  if (o.vest) k.vest(o.vest, { u0: 0.15, gap: 0.12, open: 0.25, off: 0.016, lift: u => 0.006 * k.H * ss(0.9, 0.2, u) });
  k.belt(o.belt || M.leather('#4a3020'), { u: 0.18, off: o.vest ? 0.028 : 0.02, buckle: o.buckle ?? '#8a8070' });
  k.pants(o.legs || M.wool('#5a4c40', { wear: 0.6 }), { len: o.len ?? 1.9, baggy: 0.1 });
  k.boots(o.boots || '#3e2c20', { t0: o.t0 ?? 1.5 });
  if (o.pouch) k.pouch(undefined, 1.3, 0.1);
}
// Common woman's dress with apron.
export function kirtle(k, o = {}) {
  const m = o.m || M.wool('#6a5a48', { wear: 0.5 }), bl = o.blouse || M.linen('#d8d0bc', { wear: 0.4 });
  k.top(bl, { neck: 'scoop', depth: 0.18, u0: 0.2, sleeve: o.sleeve ?? 1.3, sl: { loose: 0.2, baggy: 0.15 } });
  k.vest(m, { u0: 0.2, gap: 0.08, open: 0.3, vbot: 0.6, vtop: 1.08, lace: '#3a2a20', l0: 0.35, l1: 0.65 });
  const S = k.skirt(o.skirtM || m, { u0: 0.3, hem: o.hem ?? 0.04, flare: 0.1, off: 0.012, folds: 10, foldA: 0.012 });
  if (o.apron !== false) k.skirtPanel(S, o.apron || M.linen('#d8d0c0', { wear: 0.5 }), { w: t => 0.75 - 0.1 * t, t1: 0.85, off: 0.006 });
  k.belt(o.apron || '#cfc6b4', { u: 0.3, w: 0.04, off: 0.02, buckle: false });
  k.shoes('#3a2a20');
  return S;
}
// Mail coif around the face.
export function coif(k, m = M.mail()) {
  const { A, B, M: Mo } = k, S = K.skull(A); Mo.use(m, 'head');
  const P = (u, v) => { const b = lerp(1.57, -1.1, v), ap = 0.95 * ss(0.75, 0.45, b) * (1 - ss(-0.75, -1.05, b)); const a = lerp(ap, TAU - ap, u); let p = S.at(a, Math.max(b, -0.6), 0.07); if (b < -0.6) { const t = (-0.6 - b) / 0.5; p = [p[0] * (1 + t * 0.9), p[1] - t * 1.1, p[2] * (1 + t * 0.5)]; } return p; };
  Mo.grid(Mo.seg(20, 10), Mo.seg(12, 6), (u, v) => { const p = P(u, v); return { p: A.W(p), w: wmix(Mo.w('head'), Mo.w('chest'), ss(-0.7, -1.6, p[1])), uv: [u * A.S * 5, v * A.S * 3] }; }, { flip: true });
}
// Tabard over armour.
export function tabard(k, m, o = {}) {
  const { B, H } = k, off = o.off ?? 0.034;
  for (const a of [0, PI]) k.panel(m, { a, u0: 0.05, u1: 1.02, w: u => lerp(0.75, 0.6, ss(0.5, 1, u)), off, edge: o.trim });
  const S = k.skirt(m, { u0: 0.15, hem: o.hem ?? 0.3, flare: 0.04, off: off + 0.004, folds: 8, foldA: 0.005, trim: o.trim, trimH: 0.05 });
  k.belt(o.belt || M.leather('#3a2a20'), { u: 0.15, off: off + 0.012, w: 0.07 });
  return S;
}
// Face paint helpers.
export const warPaint = c => (p, n, o) => { const ax = Math.abs(p[0]); const s = ss(0.03, 0.015, Math.abs(p[1] + 0.22 + (ax - 0.3) * 0.1)) * ss(0.16, 0.2, ax) * ss(0.46, 0.42, ax) * ss(0.3, 0.5, p[2]); return mix(o, col(c), s * 0.9); };
// Crisp painted stroke on the face (war paint, scars, freckles). pts in head units [x, y].
export function faceStroke(A, c, pts, w = 0.03, o = {}) {
  const Mo = A.M, P = pts.map(([x, y]) => A.front(x, y, 0.1));
  Mo.use(mat('skin', c, { rough: 0.6, bump: 0.1, sss: 0.3 }), 'head');
  const flip = pts[pts.length - 1][0] < pts[0][0];
  Mo.grid(8, 2, (u, v) => { const q = spline(P, u), h = w * (0.4 + 0.6 * Math.sin(u * PI) ** 0.5), s = A.front(q[0], q[1] + (v - 0.5) * 2 * h, 0.1); return { p: A.W(madd(s, A.nrm(s), (o.off ?? 0.006) + (v === 0.5 ? 0.006 : 0))), w: A.faceW(s) }; }, { flip });
}
export function freckles(A, c = '#a86a48', n = 14) {
  if (A.M.detail < 0.5) return; const r = rng(21); A.M.use(mat('skin', c, { bump: 0 }), 'head');
  for (let i = 0; i < n; i++) { const k = i % 2 ? 1 : -1, x = k * (0.1 + r() * 0.32), y = -0.2 - r() * 0.14, s = A.front(x, y, 0.1); A.M.ball(A.W(s), 0.012 * A.S, { nu: 4, nv: 3, w: A.faceW(s) }); }
}
export function wart(A, x, y, r = 0.04, c) { const s = A.front(x, y, 0.1); A.M.use(c ? mat('skin', c) : A.H.skin, A.faceW(s)); A.M.ball(A.W(s), r * A.S, { nu: 6, nv: 4 }); }
// Decal lying on a limb (tattoos, patches).
export function limbDecal(k, kind, s, shape, t, a, size, m, off = 0.001) {
  const { B, M: Mo, H } = k, L = kind === 'arm' ? B.ua : B.th, R = kind === 'arm' ? B.armR(t) : B.legR(t), O = K.SHAPES[shape] || shape;
  const at = (x, y) => { const tt = t - y * size * H / L, aa = a + x * size * H / R; return kind === 'arm' ? B.arm(s, tt, aa, off * H) : B.leg(s, tt, aa, off * H); };
  Mo.use(K.G(m), kind === 'arm' ? B.armW(s, t) : B.legW(s, t));
  const n = O.length;
  for (const fl of [false, true]) Mo.grid(n, 2, (u, v, i) => { const [x, y] = O[i % n]; return at(x * v, y * v); }, { wrap: true, flip: fl });
}
// One sleeve torn off: call after k.top with that sleeve length.
export function tornSleeve(k, m, s, t1 = 0.3, o = {}) { W.sleeves(k.B, m, { only: s, len: t1, cut: a => 0.08 * Math.sin(a * 5) + 0.05 * Math.sin(a * 9), ...o }); k.cover['arm' + s] = t1 - 0.15; }
// Ribbon or rope hanging from the belt.
export function dangle(k, m, a, len = 0.2, o = {}) {
  const { B, M: Mo, H } = k, p0 = k.at(o.u ?? 0.25, a, o.off ?? 0.025), out = norm([Math.sin(a), 0, Math.cos(a)]);
  const pts = [p0, add(madd(p0, out, 0.015 * H), [0, -len * 0.5 * H, 0]), add(madd(p0, out, (o.away ?? 0.03) * H), [0, -len * H, 0])];
  const ids = K.springChain(Mo, o.name || 'dang' + Math.round(a * 10), 'hips', pts, { k: 40, d: 5, g: 0.8 }), wf = K.alongW(ids, pts, Mo.b('hips'));
  Mo.use(K.G(m), 'hips'); const w = (o.w ?? 0.012) * H;
  Mo.tube(t => spline(pts, t), t => (o.round ? w : [w * (1 - 0.2 * t), w * 0.25]), { nu: 6, nv: 6, up: out, w: (t, _, p) => wf(p), round1: o.round ? 1 : 0 });
  if (o.end) { Mo.use(K.G(o.end, 'metal'), wf(pts[2])); Mo.ball(pts[2], w * 1.4, { nu: 6, nv: 4 }); }
}
// Wrist wraps / bracers.
export function bracers(k, m, o = {}) { k.B.both(s => { if (o.only && o.only !== s) return; k.B.limb('arm', s, K.G(m, 'leather'), { t0: o.t0 ?? 1.45, t1: 1.95, off: (t, a, v) => ((o.off ?? 0.006) + 0.004 * (1 - v)) * k.H, hem0: 0.006 * k.H, hem1: 0.005 * k.H, nv: 3 }); }); }
// Strap over one shoulder.
export const strap = (k, m, o = {}) => W.sash(k.B, K.G(m, 'leather'), { w: 0.04, off: 0.018, ...o });
// Capelet / short shoulder cape covering the shoulders all round.
export function capelet(k, m, o = {}) {
  const { B, M: Mo, H } = k, mm = K.G(m), gap = o.gap ?? 0.15, drop = (o.drop ?? 0.16) * H, shx = B.shX + B.armR(0.2) * 1.5 + 0.01 * H;
  const zc = B.spineZ(B.shY), [, f, b] = B.radii(0.7);
  const P = (u, v, ins = 0) => { const a = lerp(gap, TAU - gap, u), n0 = B.torso(1.1, a, 0.012 * H), sa = Math.sin(a), ca = Math.cos(a);
    const rx = shx + (o.flare ?? 0.02) * H - ins, rz = (ca > 0 ? f : b) + 0.035 * H - ins, e = ss(0, 0.7, v), fold = 0.006 * H * Math.sin(a * 9) * v;
    const y = n0[1] - drop * v ** 1.3 * (o.frontK ? lerp(o.frontK, 1, ss(0.2, 1.6, ang(a))) : 1) + (o.scallop ? o.scallop * H * Math.abs(Math.sin(a * 6)) * v : 0);
    return [lerp(n0[0], sa * (rx + fold), e), y, lerp(n0[2], zc + ca * (rz + fold), e)]; };
  const wf = (p, v) => wmix(wmix(Mo.w('chest'), Mo.w('shoulder' + (p[0] > 0 ? 'L' : 'R')), 0.5 * ss(0.3, 1, Math.abs(p[0]) / B.shX)), Mo.w('upperArm' + (p[0] > 0 ? 'L' : 'R')), 0.45 * v * ss(0.6, 1.2, Math.abs(p[0]) / B.shX));
  Mo.use(mm, 'chest');
  for (const s of [0, 1]) Mo.grid(Mo.seg(28, 12), Mo.seg(6, 3), (u, v) => { const p = P(u, v, s * 0.004 * H); return { p, w: wf(p, v), c: s ? shade(mm.c, 0.55) : mm.c }; }, { flip: !s });
  if (o.trim) { Mo.use(K.G(o.trim, 'trim')); Mo.tube(t => P(t, 1), 0.006 * H, { nu: 5, nv: Mo.seg(28, 12), w: (t, _, p) => wf(p, 1) }); }
}
// Ruffled or pointed skirt overlay (peplum, overskirt).
export function overskirt(k, m, o = {}) { return k.skirt(m, { u0: 0.33, hem: 0.3, flare: 0.1, off: 0.016, folds: 10, foldA: 0.008, follow: 'skirt', hideLegs: false, ...o }); }
// Pointed dagged hem for overskirts.
export const dags = (n, h) => a => h * Math.abs(((a * n / TAU) % 1 + 1) % 1 - 0.5) * 2;
// Bow on the head.
export function headBow(k, dir, c, s = 1, off = 0.15) { const d = norm(dir), p = k.A.on(d, off); W.bow(k.B, k.A.W(p), c, s, { w: k.M.w('head'), n: d, tl: 1.3 }); }
// Skirt with stockings when shortened.
export function shortHem(k, legs = '#d8d0c0', t0 = 0.3) { hose(k, legs, t0); }
// Generic variation helpers for extras.
export const vary = (c, base, amt = 0.1) => { const o = { ...base }; for (const key of ['jw', 'jr', 'chw', 'chr', 'np', 'ntip', 'nw', 'mw', 'er', 'apple', 'ckw']) { const v = o[key] ?? K.HUMAN[key]; o[key] = v * (1 + (c.rnd() - 0.5) * 2 * amt); } o.chy = (o.chy ?? K.HUMAN.chy) + (c.rnd() - 0.5) * amt * 0.5; return o; };
export const EYE_KEYS = ['brown', 'blue', 'green', 'grey', 'hazel', 'dark'];
