// Standalone eyes with lids for creatures whose heads are not built by head.js. Same bones and info as head.js.
import { clamp, lerp, ss, add, madd, mul, sub, norm, cross, col, shade, mix, mat, frame, inF, wmix, PI, TAU } from './geo.js';

// o: {c, r, dir, side, k, skin, iris, iris2, au, al, aw, tilt, lid, lashes, parent, lidCol}
export function addEye(M, info, o) {
  const s = o.side || 'L', k = o.k ?? (s === 'L' ? 1 : -1), r = o.r, c = o.c, F = frame(o.dir || [0, 0, 1], o.upv || [0, 1, 0]), par = o.parent || 'head';
  const au = o.au ?? 0.6, al = o.al ?? 0.45, tilt = o.tilt ?? 0, lr = r * (o.lid ?? 1.12);
  M.bone('eye' + s, par, c); const bU = M.bone('lidU' + s, par, c), bD = M.bone('lidD' + s, par, c);
  const em = mat('eye', o.iris || '#4a3020', { c2: o.iris2 || '#c8a060' });
  M.use(em, 'eye' + s);
  const sq = o.squash || [1, 1, 1];
  M.grid(M.seg(18, 8), M.seg(10, 5), (u, v) => { const tt = (1 - v) ** 1.3 * (o.back ?? 2.2), a = u * TAU, d = [Math.cos(a) * Math.sin(tt), Math.sin(a) * Math.sin(tt), Math.cos(tt)], rr = tt > PI / 2 ? 1 + tt - PI / 2 : Math.sin(tt);
    return { p: inF(F, c, [d[0] * r * sq[0], d[1] * r * sq[1], d[2] * r * (1 + 0.05 * ss(0.6, 0, tt)) * sq[2]]), uv: [Math.cos(a) * rr, Math.sin(a) * rr] }; }, { wrap: true });
  // lids: spherical caps hinged on the eye's x axis
  const skin = o.skin, lc = o.lidCol ? col(o.lidCol) : skin.c, lash = col(o.lash || '#1c120e');
  const lid = (up, b, open) => {
    M.use(skin, [b, 1]); const sg = up ? 1 : -1, n = M.seg(12, 6), m = M.seg(6, 3);
    M.grid(n, m, (u, v, i, j) => {
      const lon = lerp(-PI / 2, PI / 2, u) * 0.999; // along the hinge axis
      const edge = open + tilt * Math.sin(lon) * k * sg;
      const tuck = j === 0, lat = lerp(edge, PI * 0.95, Math.max(0, (j - 1) / (m - 1)) ** 1.2 ) ;
      const ang = (tuck ? edge - 0.03 : lat) * sg, rad = tuck ? r * 0.97 : lr * (1 + 0.04 * Math.sin(Math.min(1, v * 3) * PI));
      const cl = Math.cos(lon), q = [Math.sin(lon) * rad * sq[0], Math.sin(ang) * cl * rad * sq[1], Math.cos(ang) * cl * rad * sq[2]];
      return { p: inF(F, c, q), c: j <= 1 ? mix(lc, lash, up ? (o.lashK ?? 0.8) : 0.3) : lc, ao: j === 0 ? 0.5 : 0.95 };
    }, { flip: !up });
  };
  if (o.lids !== false) { lid(true, bU, au); lid(false, bD, al); }
  if (o.lashes) { M.use(mat('gloss', o.lash || '#1a100c', { rough: 0.6 }), [bU, 1]);
    for (let i = 0; i < (o.nl || 5); i++) { const lon = lerp(-0.5, 1.0, i / ((o.nl || 5) - 1)) * k, ang = au + tilt * Math.sin(lon) * k, cl = Math.cos(lon), d = [Math.sin(lon), Math.sin(ang) * cl, Math.cos(ang) * cl];
      const p0 = inF(F, c, mul(d, lr)), p1 = inF(F, c, add(mul(d, lr * (1 + o.lashes * 0.6)), [lon * r * 0.2, r * o.lashes * 0.5, 0])), p2 = inF(F, c, add(mul(d, lr * (1 + o.lashes * 0.8)), [lon * r * 0.4, r * o.lashes * 1.1, 0]));
      M.tube([p0, p1, p2], t => r * 0.07 * (1 - t * 0.9), { nu: 4, nv: 4 }); } }
  const close = (au + al) * 0.8;
  (info.eyes ||= []).push({ side: s, c, r, axis: F[0], fwd: F[2], up: F[1], close, closeD: au + al - close, k });
  return { c, r, F, k, side: s };
}
