// Shared outfit pieces for the people roster.
import * as K from '../../beasts/build/kit.js';
const { M, W, lerp, ss, add, sub, mul, madd, mix, norm, shade, mat, wmix, spline, frame, PI, TAU, rng, ang} = K;

export const GOLD = M.trim('#a8822e', '#d8b860');
export const ERMINE = M.dots('#dcd8d0', '#3a3a3a', { scale: 34 });
export const WHITE = M.linen('#d8d2c4');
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
  k.top(M.linen('#cfc8b8'), { neck: 'scoop', depth: 0.1, u0: 0.7, sleeve: 0, off: 0.002 });
  k.top(blue, { neck: 'scoop', depth: 0.2, u0: 0.2, off: 0.006, sm: sl, sleeve: 1.95, trim: tr, trimW: 0.05, sl: { cuff: tr, cuffL: 0.1 } });
  for (const a of [-0.2, 0.2]) W.strip(B, tr, a, { u0: 0.3, u1: 0.87, w: 0.04, off: 0.01 * k.H });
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
  k.top(bl, { neck: 'scoop', depth: 0.14, u0: 0.5, sleeve: o.sleeve ?? 1.3, sl: { loose: 0.2, baggy: 0.15 } });
  W.top(k.B, m, { neck: 'scoop', depth: 0.3, u0: 0.2, sleeve: 0, off: 0.01, folds: 0.5 });
  if (k.M.detail >= 0.45) { const d = k.M.detail; k.M.detail = Math.max(d, 0.5); W.laces(k.B, '#3a2a20', { u0: 0.38, u1: 0.74, w: 0.12, n: 4, off: 0.014 * k.H }); k.M.detail = d; }
  const S = k.skirt(o.skirtM || m, { u0: 0.3, hem: o.hem ?? 0.04, flare: 0.1, off: 0.012, folds: 10, foldA: 0.012 });
  if (o.apron !== false) k.skirtPanel(S, o.apron || M.linen('#d8d0c0', { wear: 0.5 }), { w: t => 0.75 - 0.1 * t, t1: 0.85, off: 0.007 });
  k.belt(o.apron || '#cfc6b4', { u: 0.3, w: 0.04, off: 0.02, buckle: false });
  k.shoes('#3a2a20');
  return S;
}
// Tabard over armour.
export function tabard(k, m, o = {}) {
  const { B, H } = k, off = o.off ?? 0.034;
  for (const a of [0, PI]) k.panel(m, { a, u0: 0.05, u1: 1.02, w: u => lerp(0.95, 0.65, ss(0.5, 1, u)), off, edge: o.trim });
  const S = k.skirt(m, { u0: 0.15, hem: o.hem ?? 0.3, flare: 0.035, off: off - 0.006, folds: 8, foldA: 0.006, trim: o.trim, trimH: 0.05, open: 0.06 });
  k.belt(o.belt || M.leather('#3a2a20'), { u: 0.15, off: off + 0.008, w: 0.07 });
  return S;
}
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
  const { B, M: Mo, H } = k, mm = K.G(m), gap = o.gap ?? 0.15, drop = (o.drop ?? 0.16) * H, shx = B.shX + B.armR(0.2) * 1.9 + 0.01 * H;
  const zc = B.spineZ(B.shY), [, f, b] = B.radii(0.7);
  const P = (u, v, ins = 0) => { const a = lerp(gap, TAU - gap, u), n0 = B.torso(1.1, a, 0.012 * H), sa = Math.sin(a), ca = Math.cos(a);
    const rx = shx + (o.flare ?? 0.02) * H - ins, rz = (ca > 0 ? f : b) + (o.depth ?? 0.04) * H - ins, e = Math.sin(Math.min(1, v * 1.25) * PI / 2), fold = 0.006 * H * Math.sin(a * 9) * v;
    const y = n0[1] - drop * v ** 1.6 * (o.frontK ? lerp(o.frontK, 1, ss(0.2, 1.6, ang(a))) : 1) + (o.scallop ? o.scallop * H * Math.abs(Math.sin(a * 6)) * v : 0);
    return [lerp(n0[0], sa * (rx + fold), e), y, lerp(n0[2], zc + ca * (rz + fold), e)]; };
  const wf = (p, v) => wmix(wmix(Mo.w('chest'), Mo.w('shoulder' + (p[0] > 0 ? 'L' : 'R')), 0.5 * ss(0.3, 1, Math.abs(p[0]) / B.shX)), Mo.w('upperArm' + (p[0] > 0 ? 'L' : 'R')), 0.45 * v * ss(0.6, 1.2, Math.abs(p[0]) / B.shX));
  Mo.use(mm, 'chest');
  for (const s of [0, 1]) Mo.grid(Mo.seg(28, 12), Mo.seg(6, 3), (u, v) => { const p = P(u, v, s * 0.004 * H); return { p, w: wf(p, v), c: s ? shade(mm.c, 0.55) : mm.c }; }, { flip: !s });
  if (o.trim) { Mo.use(K.G(o.trim, 'trim')); Mo.tube(t => P(t, 1), 0.006 * H, { nu: 5, nv: Mo.seg(28, 12), w: (t, _, p) => wf(p, 1) }); }
}
// Skirt overlay (peplum, overskirt).
export function overskirt(k, m, o = {}) { return k.skirt(m, { u0: 0.33, hem: 0.3, flare: 0.1, off: 0.016, folds: 10, foldA: 0.008, follow: 'skirt', hideLegs: false, ...o }); }
// Bow on the head.
export function headBow(k, dir, c, s = 1, off = 0.15) { const d = norm(dir), p = k.A.on(d, off); W.bow(k.B, k.A.W(p), c, s, { w: k.M.w('head'), n: d, tl: 1.3 }); }
// Generic variation helpers for extras.
export const vary = (c, base, amt = 0.1) => { const o = { ...base }; for (const key of ['jw', 'jr', 'chw', 'chr', 'np', 'ntip', 'nw', 'mw', 'er', 'apple', 'ckw']) { const v = o[key] ?? K.HUMAN[key]; o[key] = v * (1 + (c.rnd() - 0.5) * 2 * amt); } o.chy = (o.chy ?? K.HUMAN.chy) + (c.rnd() - 0.5) * amt * 0.5; return o; };
export const EYE_KEYS = ['brown', 'blue', 'green', 'grey', 'hazel', 'dark'];
// Open-fronted coat: fitted body with lapels, sleeves and hanging tails.
export function frock(k, m, o = {}) {
  const { B, H } = k, off = o.off ?? 0.012, gap = o.gap ?? 0.18, open = o.open ?? 0.3, tr = o.trim;
  k.vest(m, { u0: 0.15, gap, open, vbot: o.vbot ?? 0.45, vtop: 1.12, off, trim: tr, trimR: 0.006, arm: 0.95, strap: 1.3, thick: 0.008 });
  k.sleeves(o.sm || m, { len: o.sleeve ?? 1.9, off: 0.01, loose: 0.2, cuff: o.cuff || tr, cuffL: o.cuffL ?? 0.3, cuffF: o.cuffF ?? 0.012, ...(o.sl || {}) });
  const S = k.skirt(o.skirtM || m, { u0: 0.25, hem: o.hem ?? 0.24, flare: o.flare ?? 0.07, off: off + 0.004, open: t => gap + 0.05 + t * (o.spread ?? 0.35), folds: 8, foldA: 0.008, trim: tr, trimH: 0.04, edge: tr, name: 'coat', hideLegs: false, ...(o.sk || {}) });
  if (o.buttons) W.buttons(B, o.buttons, { as: [gap + 0.14, -gap - 0.14], u0: 0.3, u1: 0.75, n: 4, off: off + 0.004 });
  if (o.collar) W.collar(B, o.collar, { h: 0.04, flare: 0.015, gap: 0.7, off: off + 0.004 });
  return S;
}
// Ruffled shirt front.
export function jabot(k, m = WHITE, o = {}) {
  const { B, M: Mo, H } = k, mm = K.G(m, 'linen'), u1 = o.u1 ?? 1.08, u0 = o.u0 ?? 0.72;
  Mo.use(mm, 'chest');
  Mo.grid(Mo.seg(12, 6), Mo.seg(8, 4), (u, v) => { const uu = lerp(u0, u1, v), w = lerp(0.12, o.w ?? 0.3, Math.sin(v * PI * 0.8 + 0.3)), a = (u * 2 - 1) * w, r = 0.006 * H * Math.sin(u * 25 + v * 8) + 0.004 * H * Math.sin(v * 20);
    const p = B.torso(uu, a, (o.off ?? 0.012) * H + r * (1 - Math.abs(u * 2 - 1) * 0.6)); return { p, w: B.torsoW(p, uu), c: shade(mm.c, 0.85 + 0.15 * Math.sin(u * 25 + v * 8)) }; });
}
// Simple animated face for costume heads and masks. surf(x, y) -> model point. Units in metres.
export function maskFace(C, surf, o = {}) {
  const Mo = C.M, S = o.S || C.B.S, info = Mo.info.face = { S, eyes: [], k: { jaw: 0, mouth: 1, brow: 1.2, big: 0.3 } };
  const ex = o.ex ?? 0.35 * S, ey = o.ey ?? 0.1 * S, er = o.er ?? 0.18 * S;
  if (o.eyes !== false) for (const [s, q] of [['L', 1], ['R', -1]]) {
    const p = surf(q * ex, ey, -er * 0.3);
    K.addEye(Mo, info, { c: p, r: er, dir: [q * (o.out ?? 0.1), 0, 1], side: s, skin: o.skin, iris: o.iris || '#3a2010', iris2: o.iris2 || '#a08040', au: o.au ?? 0.8, al: o.al ?? 0.6, tilt: o.tilt ?? 0, lashK: 0.5 });
    if (o.brow) { const bi = surf(q * (ex - er), ey + er * 1.5, 0.02 * S), bo = surf(q * (ex + er * 1.2), ey + er * 1.5, 0.02 * S), bI = Mo.bone('browI' + s, 'head', bi), bO = Mo.bone('browO' + s, 'head', bo);
      Mo.use(K.G(o.brow), [bI, 1]); Mo.tube(t => surf(q * lerp(ex - er * 1.1, ex + er * 1.3, t), ey + er * (1.45 + 0.3 * Math.sin(t * PI)), 0.03 * S), t => er * 0.28 * (1 - t * 0.5), { nu: 6, nv: 6, round0: 1, round1: 1, w: t => wmix([bI, 1], [bO, 1], t) }); }
  }
  const my = o.my ?? -0.45 * S, mw = o.mw ?? 0.4 * S, mh = o.mh ?? 0.05 * S, mc = surf(0, my, 0), jp = o.hinge || mc;
  const jb = Mo.bone('jaw', 'head', jp); info.jaw = jp; info.mouth = { c: mc, w: mw, open: o.open ?? 0.3 };
  if (o.hinge) { info.k.jaw = 1; return { info, jb }; }
  const mL = Mo.bone('mouthL', 'head', surf(mw, my, 0)), mR = Mo.bone('mouthR', 'head', surf(-mw, my, 0));
  const ring = (a, g = 1) => { const x = Math.cos(a) * mw * g; return [x, my + Math.sin(a) * mh * g + (o.smile ?? 0.1) * S * (x / mw) ** 2]; };
  const w8 = a => { const x = Math.cos(a), y = Math.sin(a); const w = y < 0 ? wmix(Mo.w('head'), [jb, 1], ss(0.1, -0.5, y)) : Mo.w('head'); return wmix(w, [x > 0 ? mL : mR, 1], ss(0.5, 1, Math.abs(x)) * 0.8); };
  Mo.use(mat('mouth', o.inner || '#2a0e0c', { rough: 0.7 }));
  Mo.grid(20, 2, (u, v) => { const a = u * TAU, [x, y] = ring(a, v); return { p: surf(x, y, 0.02 * S + (1 - v) * 0.01 * S), w: v ? w8(a) : wmix(Mo.w('head'), [jb, 1], 0.5), ao: 0.6 }; }, { wrap: true, flip: true });
  if (o.lip) { Mo.use(K.G(o.lip)); Mo.tube(t => { const [x, y] = ring(t * TAU); return surf(x, y, 0.03 * S); }, (o.lipR ?? 0.04) * S, { nu: 5, nv: 20, w: t => w8(t * TAU) }); }
  if (o.teeth) { Mo.use(mat('gloss', '#ece4d0', { rough: 0.4 })); for (let i = 0; i < o.teeth; i++) { const x = lerp(-0.7, 0.7, i / (o.teeth - 1)) * mw, y = my + mh + (o.smile ?? 0.1) * S * (x / mw) ** 2, p = surf(x, y, 0.04 * S); Mo.curW = w8(Math.acos(x / mw)); Mo.tube([p, add(p, [0, -(o.toothL ?? 0.12) * S, 0])], t => 0.05 * S * (1 - t) + 1e-4, { nu: 5, nv: 1 }); } }
  const drop = (o.drop ?? 0.3) * S;
  (C.D.info ||= {}).extra = [...(C.D.info.extra || []), (rig, Sk, P, fig) => { Sk.p[jb].y -= drop * (fig.face?.jawNow || 0); }];
  return { info, jb };
}
// Stand-in head handle around an ellipsoid, with a surface probe.
export function blobHead(C, at, r, k = 1) {
  const A = K.fakeHead(C.M, at.O, at.S * k, r);
  A.probe = (x, y, off = 0) => { const q = A.L([at.O[0] + x, at.O[1] + y, at.O[2]]); const t = A.sc.cast([q[0], q[1], 0], [0, 0, 1], 4); return A.W([q[0], q[1], t + off / A.S]); };
  return A;
}
// Feathered wings on the back.
export function backWings(k, m, o = {}) {
  const { B, M: Mo, H } = k, s = (o.s ?? 0.2) * H, mm = K.G(m, 'feather');
  for (const q of [1, -1]) {
    const root = B.torso(0.75, PI - q * 0.4, 0), tip = add(root, [q * s, s * 0.6, -s * 0.5]);
    const ids = K.springChain(Mo, 'wing' + (q > 0 ? 'L' : 'R'), 'chest', [root, tip], { k: 90, d: 6, g: 0, lim: 0.4 }), w = [ids[0], 1];
    Mo.use(mm, w); const n = o.n ?? 6;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), d = norm([q * lerp(1, 0.5, t), lerp(0.8, -0.9, t), -0.45]), L = s * lerp(1.1, 0.6, t), b = mix(root, tip, 0.5 * (1 - t));
      Mo.tube([root, b, madd(b, d, L * 0.6)], u => [s * 0.16 * Math.sin(Math.min(1, u * 0.9 + 0.1) * PI) + 0.002, s * 0.03], { nu: 6, nv: 6, up: [0, 0, 1], c: u => shade(mm.c, 0.8 + 0.25 * u), w: u => wmix(Mo.w('chest'), w, ss(0, 0.3, u)) }); }
  }
}
// Base values so `vary` jitters around the feminine defaults.
export const FEM = { jw: 0.37, jr: 0.19, chw: 0.14, chr: 0.145, np: 0.13, ntip: 0.085, nw: 0.055, mw: 0.215, er: 0.162, apple: 0.15, ckw: 0.39, chy: -0.82 };
// Waist apron hanging clear of a tunic or belly.
export function apron(k, m, o = {}) {
  const u = o.u ?? 0.24, off = o.off ?? 0.024, sp = o.span ?? 1.15;
  const S = k.skirt(m, { u0: u, hem: o.hem ?? 0.2, a0: -sp, a1: sp, off, flare: o.flare ?? 0.05, folds: 5, foldA: 0.005, name: 'apron', panels: [['F', 0], ['L', 1.2], ['R', -1.2]], hideLegs: false, noSnap: true });
  k.belt(m, { u, w: 0.045, off: off + 0.002, buckle: false });
  if (o.bib) { k.panel(m, { u0: u, u1: 0.85, w: v => lerp(0.9, 0.5, ss(u, 0.85, v)), off: 0.016 });
    for (const q of [1, -1]) k.line(m, [[0.83, q * 0.42], [1.0, q * 0.8], [1.1, q * 1.7], [1.08, q * 2.9]], 0.007, 0.016); }
  return S;
}
// Knitted shawl lying over the shoulders, crossed in front.
export function shawl(k, m, o = {}) {
  const { B, H } = k, d = o.drop ?? 0.3;
  const lo = a => { const x = ang(a); return 1.1 - d * (0.55 + 0.6 * ss(1.6, 0.2, x) + 0.7 * ss(1.8, PI, x)); };
  B.shell(K.G(m, 'wool'), { u0: lo, u1: 1.16, a0: v => lerp(0.05, 0.3, v), a1: v => TAU - lerp(0.05, 0.3, v), off: (u, a, v) => (0.014 + 0.008 * (1 - v)) * H, hem0: 0.01 * H, hemA: 0.008 * H, nv: 5, fold: (u, a) => 0.003 * H * Math.sin(a * 14) });
}
// Headscarf tied over the hair.
export function headscarf(k, m, o = {}) {
  const { A, M: Mo } = k, mm = K.G(m, 'linen'), S = K.skull(A), vol = o.vol ?? 0.17;
  Mo.use(mm, 'head');
  const line = K.hairline({ front: o.front ?? 0.5, side: 0.0, back: -0.8, temple: 0 });
  K.cap(A, { line, vol: (a, b, t) => vol * (0.8 + 0.4 * ss(1.5, 3, Math.abs(a))) * (0.6 + 0.4 * ss(0, 0.2, t)) + 0.012 * Math.sin(a * 9 + t * 6) * (1 - t), clump: 0, noPaint: true, c: (a, t) => shade(mm.c, 0.92 + 0.08 * Math.sin(a * 9 + t * 6) * (1 - t)) });
  Mo.tube(t => { const a = lerp(-PI, PI, t); return A.W(S.at(a, line(a) + 0.06, vol * 0.75)); }, 0.06 * A.S, { nu: 5, nv: Mo.seg(28, 14) });
  const p = S.at(PI, -0.6, vol + 0.05); Mo.ball(A.W(p), 0.18 * A.S, { nu: 8, nv: 6 });
  for (const q of [1, -1]) Mo.tube([p, add(p, [q * 0.2, -0.5, -0.15]), add(p, [q * 0.3, -1.0, -0.15])].map(A.W), t => [0.16 * (1 - t * 0.6) * A.S, 0.03 * A.S], { nu: 5, nv: 4, up: [0, 0, 1] });
}
