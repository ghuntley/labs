// Four-legged creatures: one smooth sculpted body (torso, neck, legs) on the QUAD skeleton.
import { Model, clamp, lerp, ss, gauss, add, sub, mul, madd, mix, norm, cross, dot, len, dist, col, shade, tint, mat, wmix, wsum, chainW, curve, spline, rot, ap, frame, inF, PI, TAU, fbm, noise, rng } from './geo.js';
import { Sculpt } from './sdf.js';
import { sculptMesh } from './skin.js';
import { alongW } from './hair.js';

// Leaf-shaped or tubular ear on bone earL/earR.
export function ear(M, s, base, dir, o = {}) {
  const k = s === 'L' ? 1 : -1, L = o.len, w = o.w ?? L * 0.25, th = o.th ?? w * 0.35, d = norm(dir);
  const b = M.has('ear' + s) ? M.b('ear' + s) : M.bone('ear' + s, o.parent || 'head', base);
  const face = norm(o.face || [0.3 * k, 0, 1]); const side = norm(cross(face, d)), fw = cross(d, side);
  const bendv = o.bend || [0, 0, 0];
  const at = t => add(madd(base, d, L * t), mul(bendv, t * t * L));
  const shape = o.shape || (t => Math.sin(clamp(t * 0.85 + 0.15) * PI) ** 0.7 * (1 - t * 0.3) + 0.02);
  M.use(o.mat, [b, 1]); M.X ||= [];
  const b0 = M.nv, inner = col(o.inner || '#c89890'), cup = o.cup ?? 0.5;
  M.grid(M.seg(10, 6), M.seg(8, 4), (u, v) => {
    const a = u * TAU, r = shape(v), cx = Math.cos(a), sy = Math.sin(a);
    // front side (sy>0) is hollowed
    const y = sy > 0 ? lerp(th * sy, -w * 0.45 * Math.sin(sy * PI / 2) * (1 - Math.abs(cx) ** 4) + th * 0.2, cup) * (0.3 + 0.7 * r) : sy * (th + w * 0.3 * cup) * (0.3 + 0.7 * r);
    const p = madd(madd(at(v), side, cx * w * r), fw, y);
    const isIn = sy > 0.25 && Math.abs(cx) < 0.8 && v > 0.08 && v < 0.93;
    const outer = o.col ? o.col(v, a) : o.mat.c;
    return { p, w: wmix(M.w(o.parent || 'head'), [b, 1], ss(0, 0.25, v)), c: isIn ? mix(outer, inner, ss(0.25, 0.7, sy) * (o.innerK ?? 0.85)) : outer, ao: isIn ? 0.7 : 1 };
  }, { wrap: true, flip: false });
  for (let i = b0; i < M.nv; i++) M.X[i] = 0.8;
  if (o.spring !== false) M.springs.push({ bone: 'ear' + s, tip: at(1), k: o.k ?? 120, d: 9, g: 0.05, lim: 0.4 });
  return b;
}

// Tail along points with bones tail1..n.
export function tail(M, pts, rad, m, o = {}) {
  const n = o.n || 3, ids = [], P = []; for (let i = 0; i <= n; i++) P.push(spline(pts, i / n));
  const pre = o.prefix || 'tail';
  for (let i = 0; i < n; i++) { ids.push(M.bone(pre + (i + 1), i ? pre + i : o.parent || 'hips', P[i])); if (o.spring !== false) M.springs.push({ bone: pre + (i + 1), tip: P[i + 1], k: o.k ?? 50, d: o.d ?? 6, g: o.g ?? 0.15, lim: o.lim ?? 0.7 }); }
  const wf = alongW(ids, P, M.b(o.parent || 'hips'), 0.3);
  if (m) { M.use(m); const R = typeof rad === 'function' ? rad : t => spline(rad.map(r => [r]), t)[0];
    M.tube(t => spline(pts, t * (o.upto ?? 1)), t => R(t * (o.upto ?? 1)), { nu: o.nu || M.seg(8, 5), nv: o.nv || M.seg(n * 5, 5), w: (t, a, p) => wf(p), c: o.c, round1: o.round ?? true, shape: o.shape, up: o.up || [1, 0, 0] }); }
  return { ids, wf, P, at: t => spline(pts, t) };
}

// Tuft / clump cluster of tapered locks (manes, tail tufts, fur ruffs).
export function tuft(M, at, dir, L, w, o = {}) {
  const r = o.rnd || rng(Math.floor(at[0] * 1e3 + at[1] * 7e3 + at[2] * 13e3) & 0xffff), n = o.n || 5, d = norm(dir), F = frame(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
  for (let i = 0; i < n; i++) { const a = i / n * TAU + r(), sp = (o.spread ?? 0.35) * (0.4 + 0.6 * r()), l = L * (0.7 + 0.5 * r());
    const dd = norm(add(d, add(mul(F[0], Math.cos(a) * sp), mul(F[1], Math.sin(a) * sp)))), g = o.grav || [0, -0.3, 0];
    const p0 = madd(at, dd, -L * 0.1), p1 = madd(at, dd, l * 0.5), p2 = add(madd(at, dd, l), mul(g, l));
    const c = shade(o.c || M.curC, 0.8 + 0.4 * r());
    M.tube([p0, p1, p2], t => { const q = w * (1 - t) ** 0.8 * (0.6 + 0.4 * ss(0, 0.2, t)) + w * 0.03; return [q, q * (o.flat ?? 0.6)]; }, { nu: o.nu || 5, nv: o.nv || 4, w: o.w, c: t => shade(c, 0.7 + 0.4 * t), up: F[0] }); }
}

/* Quadruped description (metres):
 { len (hip->shoulder), h (shoulder height), w (half width), d (half depth), hipH, legR, neck: {len, ang, r0, r1}, ... } */
export function quad(D, detail = 1) {
  const M = new Model(detail), sc = new Sculpt();
  const L = D.len, hs = D.h, hh = D.hipH ?? D.h, w = D.w, d = D.d ?? D.w * 1.15;
  const zH = -L * (D.back ?? 0.5), zC = zH + L;
  const hip = [0, hh, zH], chest = [0, hs, zC], mid = [0, lerp(hh, hs, 0.5) + (D.sag ? -D.sag : 0), lerp(zH, zC, 0.45)];
  M.bone('hips', null, hip); M.bone('spine', 'hips', mid); M.bone('chest', 'spine', [0, hs, lerp(zH, zC, 0.85)]);
  // neck
  const N = D.neck || {}, na = N.ang ?? 0.9, nl = N.len ?? L * 0.5, n0 = add(chest, N.at || [0, d * 0.3, d * 0.45]);
  const nd = [0, Math.sin(na), Math.cos(na)], n2 = N.mid || madd(madd(n0, nd, nl * 0.5), [0, -nd[2], nd[1]], (N.curve || 0) * nl), n1 = N.end || madd(n0, nd, nl);
  M.bone('neck', 'chest', n0); M.bone('neck2', 'neck', n2); M.bone('head', 'neck2', n1);
  const k = D.k ?? w * 0.5;
  // torso masses
  const cw = w * (D.chestW ?? 1), cd = d * (D.chestD ?? 1.05), pw = w * (D.rumpW ?? 1), pd = d * (D.rumpD ?? 1), bw = w * (D.bellyW ?? 1), bd = d * (D.bellyD ?? 1);
  sc.ell(add(chest, [0, -cd * 0.15, -L * 0.08]), [cw, cd, L * (D.chestL ?? 0.36)], { bone: 'chest', k });
  sc.ell(add(mid, [0, -bd * 0.15 - (D.bellyDrop || 0), 0]), [bw, bd, L * 0.36], { bone: 'spine', k: k * 1.3 });
  sc.ell(add(hip, [0, -pd * 0.1, L * 0.06]), [pw, pd, L * (D.rumpL ?? 0.32)], { bone: 'hips', k: k * 1.3 });
  const nr0 = N.r0 ?? w * 0.62, nr1 = N.r1 ?? nr0 * 0.7, nfl = N.flat ? [N.flat, 1, 1] : null;
  if (nl > 0.001) { sc.cap(add(chest, [0, 0, 0]), n0, nr0 * 1.05, nr0, { bone: 'chest', k }); sc.cap(n0, n2, nr0, lerp(nr0, nr1, 0.55), { bone: 'neck', k, flat: nfl }); sc.cap(n2, n1, lerp(nr0, nr1, 0.55), nr1, { bone: 'neck2', k: k * 0.6, flat: nfl }); }
  // legs
  const lr = D.legR ?? w * 0.3, fx = D.legX ?? w * 0.58, legs = {};
  const fr = D.footH ?? lr * 0.9;
  for (const [s, q] of [['L', 1], ['R', -1]]) {
    const F = D.front || {}, B = D.hind || {};
    const f0 = [fx * q, hs - cd * (F.drop ?? 0.25), zC + (F.z ?? 0)], f2 = [fx * q * (F.splay ?? 1), F.ankle ?? fr, zC + (F.z ?? 0) + (F.fz ?? 0.0)], f1 = F.knee ? [f0[0], F.knee[0], zC + F.knee[1]] : [lerp(f0[0], f2[0], 0.5), lerp(f0[1], f2[1], F.kneeT ?? 0.52), lerp(f0[2], f2[2], 0.5) + (F.bend ?? -0.01) * hs];
    const b0 = [fx * q * 1.02, hh - pd * (B.drop ?? 0.15), zH + (B.z ?? 0)], b2 = [fx * q * (B.splay ?? 1), B.ankle ?? fr, zH + (B.fz ?? -0.04 * hs)], b1 = B.knee ? [b0[0], B.knee[0], zH + B.knee[1]] : [lerp(b0[0], b2[0], 0.5), lerp(b0[1], b2[1], B.kneeT ?? 0.55), lerp(b0[2], b2[2], 0.5) + (B.bend ?? -0.12) * hs];
    M.bone('frontUpper' + s, 'chest', f0); M.bone('frontLower' + s, 'frontUpper' + s, f1); M.bone('frontFoot' + s, 'frontLower' + s, f2);
    M.bone('backUpper' + s, 'hips', b0); M.bone('backLower' + s, 'backUpper' + s, b1); M.bone('backFoot' + s, 'backLower' + s, b2);
    legs['F' + s] = [f0, f1, f2]; legs['B' + s] = [b0, b1, b2];
    const r = lr * (F.r ?? 1), rb = lr * (B.r ?? 1.1), lo = D.lowR ?? 0.55, kn = D.kneeR ?? 0.72;
    const top = add(f0, [-q * r * 0.3, cd * 0.35, 0]);
    sc.cap(top, f1, r * 1.25, r * kn, { bone: 'frontUpper' + s, k: k * 0.8 });
    sc.cap(f1, f2, r * kn * 0.95, r * lo, { bone: 'frontLower' + s, k: r * 0.5 });
    if (D.knobs) sc.ell(f1, r * kn * 1.12, { bone: 'frontLower' + s, k: r * 0.4 });
    const bt = add(b0, [-q * rb * 0.2, pd * 0.3, 0]), thigh = mix(b0, b1, 0.4);
    sc.limb(add(bt, [0, 0, -rb * 0.2]), add(mix(b0, b1, 0.75), [0, 0, rb * 0.3]), rb * (B.thick ?? 1.25), rb * (B.deep ?? 1.9), { bone: 'backUpper' + s, k: k * 0.8, ext: rb * 0.5 });
    sc.cap(thigh, b1, rb * 1.05, rb * kn, { bone: 'backUpper' + s, k: rb * 0.6 });
    sc.cap(b1, b2, rb * kn * 0.95, rb * lo, { bone: 'backLower' + s, k: rb * 0.5 });
    if (D.knobs) sc.ell(b1, rb * kn * 1.1, { bone: 'backLower' + s, k: rb * 0.4 });
  }
  D.sculpt?.(sc, { M, hip, chest, mid, n0, n1, n2, legs });
  const C = { M, sc, D, hip, chest, mid, n0, n1, n2, nd, legs, L, w, d, zH, zC, lr, fx };
  // tail bones must exist before meshing if the tail is part of the sculpt
  if (D.tail?.sculpt) { const T = D.tail; C.tail = tail(M, T.pts, T.r, null, T); const n = 8; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, R = t => (typeof T.r === 'function' ? T.r(t) : spline(T.r.map(r => [r]), t)[0]); sc.cap(C.tail.at(t0), C.tail.at(t1), R(t0), R(t1), { bone: C.tail.ids[Math.min(C.tail.ids.length - 1, Math.floor(t0 * C.tail.ids.length))], k: i ? R(t0) * 0.5 : k }); } }
  const cell = D.cell || Math.min(lr * (D.lowR ?? 0.55) * 0.75, w / 6);
  C.mesh = sculptMesh(M, sc, { cell, tris: D.tris || 5000, mat: D.skin, paint: D.paint, soft: D.soft ?? lr * 0.7, smooth: D.smoothW ?? 4, aoR: w * 0.8, aux: D.aux, uv: D.uv || (p => [p[2] + p[0] * 0.5, -p[1] + p[0] * 0.2]), post: D.postW });
  // feet
  for (const key in legs) { const [a, b, c] = legs[key], s = key[1], front = key[0] === 'F', bone = (front ? 'frontFoot' : 'backFoot') + s; foot(M, D, c, bone, lr * (front ? (D.front?.r ?? 1) : (D.hind?.r ?? 1.1)), s === 'L' ? 1 : -1, front); }
  if (D.tail && !D.tail.sculpt) C.tail = tail(M, D.tail.pts, D.tail.r, D.tail.mat || D.skin, D.tail);
  else if (!D.tail) { for (let i = 1; i <= 3; i++) M.bone('tail' + i, i > 1 ? 'tail' + (i - 1) : 'hips', [0, hh, zH - L * 0.1 * i]); }
  const H = D.head(C); C.H = H;
  D.dress?.(C);
  // sockets & info
  const top = sc.cast([0, hs, lerp(zH, zC, 0.55)], [0, 1, 0], d * 3) + hs;
  const mo = M.info.face?.mouth?.c || add(n1, [0, 0, 0.2]);
  const eye = M.info.face?.eyes?.[0]?.c || n1;
  for (const n of ['handR', 'handL', 'mouth']) M.socket(n, 'head', mo);
  M.socket('head', 'head', H?.top || add(n1, [0, (D.headR || 0.15), 0]));
  M.socket('seat', D.seatBone || 'spine', D.seat || [0, top - d * 0.05, lerp(zH, zC, 0.55)]); M.socket('carry', 'spine', D.seat || [0, top, lerp(zH, zC, 0.55)]);
  M.socket('back', 'chest', [0, top, lerp(zH, zC, 0.7)]); M.socket('chest', 'chest', [0, hs - cd * 0.2, zC + L * 0.3]);
  const height = D.H || eye[1] / 0.88;
  Object.assign(M.info, { rig: 'quad', height, legLen: (legs.FL[0][1] + legs.BL[0][1]) / 2, bodyLen: L, girth: w, girthC: mid, depth: d, headR: D.headR || w, eyeY: eye[1], eyeZ: eye[2], faceC: H?.faceC || [0, eye[1], eye[2]], faceSize: D.faceSize, extent: Math.max(height, (mo[2] - zH + L * 0.3) * 1.05), backY: top, ...(D.info || {}) });
  if (D.style) M.info.style = D.style;
  return M;
}

export function foot(M, D, c, bone, r, k, front) {
  const F = (front ? D.frontFoot : D.hindFoot) || D.foot || { type: 'hoof' }, lo = r * (D.lowR ?? 0.55);
  if (F.type === 'none') return;
  if (F.type === 'hoof') { const m = F.mat || mat('horn', F.col || '#3a302a', { rough: 0.45 }); M.use(m, bone); const R = (F.r ?? lo * 1.35), h = c[1] * 1.05;
    M.lathe([[R * 1.12, 0], [R * 1.1, h * 0.15], [R * 0.85, h * 0.85], [R * 0.7, h]], { at: [c[0], 0, c[2] + R * 0.15], nu: M.seg(12, 6), sz: 1.1, cap0: false });
    M.grid(M.seg(12, 6), 1, (u, v) => { const a = u * TAU; return [c[0] + Math.sin(a) * R * 1.12 * v, 0.001, c[2] + R * 0.15 + Math.cos(a) * R * 1.23 * v]; }, { wrap: true });
    M.use(D.skin, bone); M.ball([c[0], c[1], c[2]], [lo * 1.15, lo * 1.1, lo * 1.2], { nu: 8, nv: 6, c: F.fetlock ? col(F.fetlock) : D.paint ? D.paint(c, [0, 0, 1], D.skin.c) : D.skin.c });
    if (F.feather) { M.use(mat('hair', F.feather), bone); tuft(M, [c[0], h * 1.1, c[2]], [0, -1, -0.2], h * 1.3, R * 0.5, { n: 7, spread: 0.9, rnd: rng(3), grav: [0, 0, 0] }); }
    return; }
  // paw
  const m = F.mat || D.skin, R = F.r ?? r * 0.95, L = F.len ?? R * 1.5; M.use(m, bone);
  const pc = F.col ? col(F.col) : D.paint ? D.paint(c, [0, 1, 0], m.c) || m.c : m.c;
  const ctr = [c[0], Math.max(R * 0.6, c[1] * 0.55), c[2] + L * 0.35];
  M.ball(ctr, [R, Math.max(R * 0.62, c[1] * 0.6), L * 0.75], { nu: M.seg(12, 6), nv: M.seg(8, 5), c: pc });
  M.ball([c[0], c[1], c[2]], lo * 1.25, { nu: 8, nv: 6, c: pc });
  const n = F.toes ?? 3; if (M.detail > 0.4) for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) / n * 1.9, p = [ctr[0] + Math.sin(a) * R * 0.85, R * 0.42, ctr[2] + Math.cos(a) * L * 0.62];
    M.use(m, bone); M.ball(p, [R * 0.4, R * 0.42, R * 0.5], { nu: 7, nv: 5, c: pc });
    if (F.claw) { M.use(mat('horn', F.claw), bone); M.tube([add(p, [0, R * 0.1, R * 0.3]), add(p, [Math.sin(a) * R * 0.3, -R * 0.35, R * (0.5 + (F.clawL ?? 0.6))])], t => R * 0.2 * (1 - t) + 0.001, { nu: 5, nv: 3 }); } }
}
