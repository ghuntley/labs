// Parametric biped body. Torso, arms and legs are continuous surfaces that garments sample with an offset,
// so every costume fits every build. Units are metres; the figure faces +Z, its left is +X.
import { clamp, lerp, ss, gauss, add, sub, mul, madd, dot, cross, len, norm, mix, dist, col, shade, tint, mat, M_, wmix, wsum, chainW, curve, curve1, spline, rot, ap, frame, inF, PI, TAU, fbm, noise } from './geo.js';

export const BUILD = {
  H: 1.8, heads: 7,            // height, heads per height (stylised ~5.5-6.5)
  leg: 0.5,                    // hip joint height / H
  sh: 0.115, hipW: 0.055,      // shoulder half width, hip joint half spacing (/H)
  chestW: 0.088, chestD: 0.062, waistW: 0.075, waistD: 0.055, pelW: 0.088, pelD: 0.062,
  belly: 0, bellyY: 0.3, bust: 0, pec: 0, butt: 0.15, trap: 0.5, hunch: 0,
  neck: 0.03, neckLen: 0.045, arm: 1, armR: 0.027, foreR: 0.022, wristR: 0.016, legR: 0.047, kneeR: 0.03, calfR: 0.031, ankR: 0.02,
  hand: 1, foot: 1, fingers: 4, aPose: 1.0, shDrop: 0, stance: 1, fem: 0,
};

export class Body {
  constructor(M, o = {}) {
    const B = this.B = { ...BUILD, ...o }, H = B.H; this.M = M; this.H = H;
    const hh = this.hh = H / B.heads;               // head height
    this.S = hh / 2;
    const chinY = H - hh * (B.chinK ?? 1.0);
    this.chinY = chinY;
    const shY = this.shY = chinY - B.neckLen * H - (B.shDrop) * H - 0.012 * H;
    const hipY = this.hipY = B.leg * H;
    const ankY = this.ankY = (B.ank ?? 0.045) * H * (B.ankK ?? 1);
    const T = this.T = shY - hipY;                  // torso length
    this.crotchY = hipY - T * (B.crotch ?? 0.16);
    const hz = (B.hunch || 0) * H;
    this.neckY = shY + 0.01 * H;
    // landmarks
    const shX = this.shX = B.sh * H, hipX = this.hipX = B.hipW * H;
    const spineZ = y => hz * ss(hipY, shY, y) * 0.6 - 0.0;
    this.spineZ = spineZ;
    M.bone('hips', null, [0, hipY + T * 0.06, 0]);
    M.bone('spine', 'hips', [0, hipY + T * 0.3, spineZ(hipY + T * 0.3)]);
    M.bone('chest', 'spine', [0, hipY + T * 0.62, spineZ(hipY + T * 0.62)]);
    const neckZ = hz + (B.neckZ || 0) * H;
    M.bone('neck', 'chest', [0, shY + T * 0.04, neckZ - 0.005 * H]);
    this.headO = [0, H - this.S * (B.crown ?? 1.0), neckZ + (B.headZ ?? 0.012) * H];
    M.bone('head', 'neck', [0, this.headO[1] - this.S * (B.pivot ?? 0.55), neckZ + (B.headZ ?? 0.012) * H * 0.5]);

    // torso profile: t from 0 (crotch) .. ; keyed on u = (y-hipY)/T
    const cw = B.chestW * H, cd = B.chestD * H, ww = B.waistW * H, wd = B.waistD * H, pw = B.pelW * H, pd = B.pelD * H, nr = B.neck * H;
    this.nr = nr;
    const c0 = -(B.crotch ?? 0.16);
    const top = B.top ?? 0.1;
    // [u, halfWidth, front, back]
    const keys = B.profile ? B.profile.map(k => [k[0], k[1] * H, k[2] * H, k[3] * H]) : [
      [c0, pw * 0.45, pd * 0.4, pd * 0.45],
      [c0 * 0.55, pw * 0.86, pd * 0.85, pd * 0.92],
      [0.04, pw, pd, pd * 1.02],
      [0.36, ww, wd, wd * 0.92],
      [0.68, cw, cd, cd * 0.95],
      [0.86, Math.max(cw, shX * 1.0 + B.armR * H * 0.1), cd * 0.9, cd * 0.92],
      [0.97, Math.max(lerp(cw, shX, 0.6) * (B.yoke ?? 0.86), shX * (B.yoke ?? 0.93)), cd * 0.66, cd * 0.74],
      [1 + top * 0.6, lerp(nr, shX, 0.25 + 0.3 * B.trap) , Math.max(nr * 1.15, cd * 0.42), Math.max(nr * 1.2, cd * 0.5)],
      [1 + top + 0.06, nr * 1.02, nr * 1.0, nr * 1.02],
    ];
    this.u0 = keys[0][0]; this.u1 = keys[keys.length - 1][0];
    this.prof = curve(keys);
    this.top = top;

    // arms
    const ua = this.ua = (B.ua ?? 0.165) * H * B.arm, fa = this.fa = (B.fa ?? 0.145) * H * B.arm;
    this.hl = (B.hl ?? 0.105) * H * B.hand;
    const A = B.aPose;
    this.armDir = [Math.cos(A), -Math.sin(A), 0];
    this.armUp = [Math.sin(A), Math.cos(A), 0];   // back of the hand side
    const th = this.th = (hipY - ankY) * 0.52, sn = this.sn = (hipY - ankY) * 0.48;
    this.fl = (B.fl ?? 0.14) * H * B.foot;
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const sz = spineZ(shY) + (B.shZ || 0) * H;
      const S0 = [shX * k, shY - (B.shY ?? 0.002 + B.armR * 0.6) * H, sz];
      const d = [this.armDir[0] * k, this.armDir[1], 0];
      const E0 = madd(S0, d, ua); E0[2] -= 0.004 * H; const W0 = madd(E0, d, fa); W0[2] += 0.004 * H;
      M.bone('shoulder' + s, 'chest', [shX * 0.25 * k, shY - 0.01 * H, sz]);
      M.bone('upperArm' + s, 'shoulder' + s, S0); M.bone('foreArm' + s, 'upperArm' + s, E0); M.bone('hand' + s, 'foreArm' + s, W0);
      const up = [this.armUp[0] * k, this.armUp[1], 0];
      M.bone('fingers' + s, 'hand' + s, madd(W0, d, this.hl * 0.5));
      M.bone('fingers2' + s, 'fingers' + s, madd(W0, d, this.hl * 0.74));
      M.bone('index' + s, 'hand' + s, add(madd(W0, d, this.hl * 0.5), [0, 0, this.hl * 0.17]));
      M.bone('thumb' + s, 'hand' + s, add(madd(madd(W0, d, this.hl * 0.12), up, -this.hl * 0.04), [0, 0, this.hl * 0.16]));
      const lx = hipX * k, fx = hipX * k * B.stance;
      M.bone('thigh' + s, 'hips', [lx, hipY, 0]);
      M.bone('shin' + s, 'thigh' + s, [lerp(lx, fx, 0.52), hipY - th, 0.008 * H]);
      M.bone('foot' + s, 'shin' + s, [fx, ankY, -0.005 * H]);
      M.bone('toe' + s, 'foot' + s, [fx, ankY * 0.35, this.fl * 0.5]);
    }
    if (B.belly > 0.01 || B.jiggle) { M.bone('belly', 'spine', [0, hipY + T * B.bellyY, this.prof(B.bellyY)[1] * 0.3]); M.springs.push({ bone: 'belly', jiggle: (B.jiggle ?? 0.012) * H * (0.5 + B.belly * 8), k: 140, d: 10 }); }
    this.bi = n => M.b(n);
  }
  y(u) { return this.hipY + u * this.T; }
  u(y) { return (y - this.hipY) / this.T; }

  // ---------------------------------------------------------------- torso surface
  // a: angle, 0 front, +PI/2 = left side. off: outward offset in metres.
  radii(u) { return this.prof(clamp(u, this.u0, this.u1)); }
  torso(u, a, off = 0) {
    const B = this.B, H = this.H; let [w, f, b] = this.radii(u);
    const sa = Math.sin(a), ca = Math.cos(a), e = B.sq ?? 2.3, ex = 2 / lerp(e, 2, ss(0.9, 1.15, u));
    let x = Math.sign(sa) * Math.abs(sa) ** ex, z = Math.sign(ca) * Math.abs(ca) ** ex;
    let d = ca > 0 ? f : b;
    // shape features as radial additions
    let add_ = 0; const front = Math.max(0, ca), back = Math.max(0, -ca), ax = Math.abs(sa);
    if (B.belly) { const g = gauss(u - B.bellyY, B.bellyS ?? 0.3); add_ += B.belly * H * g * (front ** 1.2 * 1.0 + 0.35 * ax * ax * (B.bellySide ?? 1)); }
    if (B.bust) { const g = gauss(u - 0.66, 0.11) * gauss(Math.abs(Math.atan2(sa, ca)) - 0.42, 0.3); add_ += B.bust * H * g * (ca > 0 ? 1 : 0); }
    if (B.pec) add_ += B.pec * H * gauss(u - 0.74, 0.1) * gauss(Math.abs(Math.atan2(sa, ca)) - 0.45, 0.4);
    if (B.butt) add_ += B.butt * 0.1 * H * gauss(u - 0.0, 0.13) * back * (0.6 + 0.4 * gauss(Math.abs(Math.abs(Math.atan2(sa, ca)) - PI) - 0.5, 0.5));
    if (B.lats) add_ += B.lats * H * gauss(u - 0.7, 0.18) * ax ** 3;
    if (B.shape) add_ += B.shape(u, a) * H;
    const y = this.y(u);
    let zc = this.spineZ(y) + (B.neckZ || 0) * H * ss(0.8, 1.15, u);
    const px = x * (w + add_ * (ca > 0 ? 0.6 : 1) + off), pz = z * (d + add_ + off);
    return [px, y, zc + pz];
  }
  torsoN(u, a) { const e = 0.01, p = this.torso(u, a), pa = this.torso(u, a + e), pu = this.torso(u + e, a); return norm(cross(sub(pa, p), sub(pu, p))); }
  // Torso skin weights.
  torsoW(p, u = this.u(p[1])) {
    const M = this.M, b = n => M.bi[n];
    let w;
    const s1 = ss(0.12, 0.42, u), s2 = ss(0.42, 0.72, u);
    w = wmix(wmix([b('hips'), 1], [b('spine'), 1], s1), [b('chest'), 1], s2);
    const nk = ss(1.0, 1.2, u); if (nk > 0) w = wmix(w, [b('neck'), 1], nk * 0.8);
    const side = p[0] >= 0 ? 'L' : 'R', ax = Math.abs(p[0]) / this.shX;
    const shw = ss(0.35, 1.0, ax) * ss(0.6, 0.92, u);
    if (shw > 0.01) { w = wmix(w, [b('shoulder' + side), 1], shw * 0.6); const aw = ss(0.8, 1.15, ax) * ss(0.72, 0.95, u) * (this.B.armPull ?? 0.35); if (aw > 0.01) w = wmix(w, [b('upperArm' + side), 1], aw); }
    if (u < 0.12) { const lw = ss(0.12, -0.16, u) * ss(0.0, 0.5, Math.abs(p[0]) / (this.hipX * 1.6)) * 0.6; if (lw > 0.01) w = wmix(w, [b('thigh' + side), 1], lw); }
    if (M.has('belly') && p[2] > 0) { const bw = gauss(u - this.B.bellyY, 0.25) * ss(0, this.radii(u)[1], p[2]) * 0.8; if (bw > 0.02) w = wmix(w, [b('belly'), 1], bw); }
    return w;
  }

  // Emit a torso patch. o: {u0,u1 | u0(a),u1(a), a0,a1, off | off(u,a), nu,nv, c(u,a,p), w, hem0, hem1 (thickness), fold}
  shell(m, o = {}) {
    const M = this.M; M.use(m);
    const f = (v, d) => (typeof v === 'function' ? v : () => v ?? d);
    const U0 = f(o.u0, this.u0), U1 = f(o.u1, this.u1), OFF = f(o.off, 0);
    const a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI, A0 = f(a0), A1 = f(a1), full = typeof a0 === 'number' && typeof a1 === 'number' && a1 - a0 > TAU - 1e-3;
    const span = Math.abs(A1(0.5) - A0(0.5)), hspan = Math.abs(U1(0) - U0(0));
    const nu = o.nu || Math.max(3, Math.round(M.seg(28, 10) * span / TAU)), nv = o.nv || Math.max(1, Math.round(M.seg(18, 6) * hspan / 1.2));
    const rows = [];
    if (o.hem0) rows.push({ v: 0, inset: o.hem0 }); 
    for (let j = 0; j <= nv; j++) rows.push({ v: j / nv, inset: 0 });
    if (o.hem1) rows.push({ v: 1, inset: o.hem1 });
    const cols = []; if (o.hemA && !full) cols.push({ s: 0, inset: o.hemA }); for (let i = 0; i <= nu; i++) cols.push({ s: i / nu, inset: 0 }); if (o.hemA && !full) cols.push({ s: 1, inset: o.hemA });
    const circ = TAU * this.radii(0.5)[0] * 0.85;
    return M.grid(cols.length - 1, rows.length - 1, (_, __, i, j) => {
      const R = rows[j], C = cols[i], v = R.v;
      let a = lerp(A0(v), A1(v), C.s); const u = lerp(U0(a), U1(a), v);
      let off = OFF(u, a, v, C.s) - Math.max(R.inset, C.inset);
      if (o.fold) off += o.fold(u, a, v);
      let p = o.surf ? o.surf(u, a, off, v) : this.torso(u, a, off);
      if (o.warp) p = o.warp(p, u, a, v);
      const w = o.w ? o.w(p, u, a, v) : this.torsoW(p, u);
      const c = o.c ? o.c(u, a, p, v) : undefined;
      return { p, w, c: c || M.curC, uv: o.uv ? o.uv(u, a, v, C.s) : [a / TAU * circ, u * this.T], ao: (R.inset || C.inset) ? 0.6 : o.ao ? o.ao(u, a, v) : 1 };
    }, { wrap: full, flip: o.flip });
  }

  // ---------------------------------------------------------------- limbs
  // Arm parameter t: 0 shoulder, 1 elbow, 2 wrist. a: 0 = front (+Z), PI/2 = top (back of hand).
  armC(s, t) {
    const M = this.M, S0 = M.at('upperArm' + s), E0 = M.at('foreArm' + s), W0 = M.at('hand' + s);
    if (t < 0) { // root runs back into the torso rather than up past the shoulder
      const k = s === 'L' ? 1 : -1; return [S0[0] + k * t * this.ua * 0.9, S0[1] - t * this.ua * 0.3, S0[2]]; }
    return t < 1 ? madd(S0, sub(E0, S0), t) : madd(E0, sub(W0, E0), t - 1);
  }
  armR(t) {
    const B = this.B, H = this.H;
    this._ar ||= curve1([[-0.4, B.armR * 0.7], [-0.15, B.armR * 0.92], [0.02, B.armR * 1.05], [0.22, B.armR * (B.delt ?? 1.1)], [0.55, B.armR], [1, B.foreR * 1.02], [1.25, B.foreR * 1.08], [1.7, lerp(B.foreR, B.wristR, 0.6)], [2, B.wristR], [2.3, B.wristR]]);
    return this._ar(t) * H;
  }
  armFrame(s) { const k = s === 'L' ? 1 : -1; return { k, d: [this.armDir[0] * k, this.armDir[1], 0], up: [this.armUp[0] * k, this.armUp[1], 0], f: [0, 0, 1] }; }
  arm(s, t, a, off = 0, rk = 1) {
    const F = this.armFrame(s), r = this.armR(t) * rk + off, c = this.armC(s, t);
    const flat = lerp(1, 0.72, ss(1.3, 2, t)), sa = Math.sin(a);
    // flatten the deltoid crown so lowered arms don't hump above the shoulder line
    const crown = sa > 0 ? 1 - (this.B.delFlat ?? 0.2) * ss(0.3, -0.1, t) : 1;
    const up = t < 0.15 ? norm(mix(F.up, [0.3 * F.k, 1, 0], ss(0.15, -0.25, t))) : F.up;
    return madd(madd(c, F.f, Math.cos(a) * r), up, sa * r * flat * crown);
  }
  armW(s, t) {
    const b = n => this.M.bi[n + s];
    if (t < 0.3) { const k = ss(-0.3, 0.28, t); return wmix(wmix([this.M.bi.chest, 1], [b('shoulder'), 1], 0.6), [b('upperArm'), 1], 0.1 + 0.9 * k); }
    if (t < 1.6) return wmix([b('upperArm'), 1], [b('foreArm'), 1], ss(0.78, 1.22, t));
    return wmix([b('foreArm'), 1], [b('hand'), 1], ss(1.85, 2.1, t));
  }
  // Leg t: 0 hip, 1 knee, 2 ankle. a: 0 front, PI/2 = outward.
  legC(s, t) {
    const M = this.M, A = M.at('thigh' + s), K = M.at('shin' + s), F = M.at('foot' + s);
    return t < 1 ? madd(A, sub(K, A), t) : madd(K, sub(F, K), t - 1);
  }
  legR(t) {
    const B = this.B, H = this.H;
    this._lr ||= curve1([[-0.3, B.legR * 0.8], [0, B.legR], [0.3, B.legR * 0.97], [0.8, lerp(B.legR, B.kneeR, 0.8)], [1, B.kneeR], [1.3, B.calfR], [1.75, lerp(B.calfR, B.ankR, 0.75)], [2, B.ankR], [2.4, B.ankR]]);
    return this._lr(t) * H;
  }
  leg(s, t, a, off = 0, rk = 1) {
    const k = s === 'L' ? 1 : -1, r = this.legR(t) * rk + off, c = this.legC(s, t), ca = Math.cos(a);
    const calf = gauss(t - 1.3, 0.22) * 0.18 * Math.max(0, -ca);
    return [c[0] + Math.sin(a) * k * r * 0.95, c[1], c[2] + ca * r * (1.05 + calf)];
  }
  legW(s, t) {
    const b = n => this.M.bi[n + s];
    if (t < 0.3) return wmix([this.M.bi.hips, 1], [b('thigh'), 1], ss(-0.25, 0.25, t) * 0.75 + 0.25);
    if (t < 1.7) return wmix([b('thigh'), 1], [b('shin'), 1], ss(0.82, 1.18, t));
    return wmix([b('shin'), 1], [b('foot'), 1], ss(1.88, 2.15, t));
  }
  // Limb sleeve. kind 'arm' | 'leg'. o: {t0,t1,off,rk,nu,nv,hem0,hem1,cap0,cap1,c,a0,a1}
  limb(kind, s, m, o = {}) {
    const M = this.M; M.use(m);
    const f = (v, d) => (typeof v === 'function' ? v : () => v ?? d);
    const OFF = f(o.off, 0), RK = f(o.rk, 1), T0 = f(o.t0, 0), T1 = f(o.t1, 2);
    const P = kind === 'arm' ? (t, a, off, rk) => this.arm(s, t, a, off, rk) : (t, a, off, rk) => this.leg(s, t, a, off, rk);
    const Wf = kind === 'arm' ? t => this.armW(s, t) : t => this.legW(s, t);
    const L = kind === 'arm' ? this.ua : this.th, R0 = kind === 'arm' ? this.armR(0.5) : this.legR(0.5);
    const a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI, full = a1 - a0 > TAU - 1e-3;
    const nu = o.nu || Math.max(3, Math.round(M.seg(kind === 'arm' ? 12 : 14, 6) * (a1 - a0) / TAU)), nv = o.nv || Math.max(1, Math.round(M.seg(14, 5) * (T1(0) - T0(0)) / 2));
    const rows = [];
    if (o.cap0) for (let i = 3; i > 0; i--) rows.push({ v: 0, cap: -i / 3 });
    if (o.hem0) rows.push({ v: 0, inset: o.hem0 });
    { // extra rows around the elbow or knee keep the joint round when it bends
      const ta = T0(0), tb = T1(0), vs = []; for (let j = 0; j <= nv; j++) vs.push(j / nv);
      if (!o.nv && ta < 0.8 && tb > 1.2) { const gap = 0.5 / nv; for (const t of M.detail > 0.6 ? [0.86, 0.93, 1, 1.07, 1.14] : [0.9, 1, 1.1]) { const v = (t - ta) / (tb - ta); if (!vs.some(x => Math.abs(x - v) < Math.min(gap, 0.05 / (tb - ta)))) vs.push(v); } vs.sort((x, y) => x - y); }
      for (const v of vs) rows.push({ v }); }
    if (o.hem1) rows.push({ v: 1, inset: o.hem1 });
    if (o.cap1) for (let i = 1; i <= 3; i++) rows.push({ v: 1, cap: i / 3 });
    // winding: arm (left): +a goes from f to up; d x ... compute below
    const k = s === 'L' ? 1 : -1;
    // arm L: p = c + f*cos + up*sin. d(a) at a=0 is +up; along t is d. cross(up, d): up=(sinA,cosA,0), d=(cosA,-sinA,0) -> z = -sin^2-cos^2 = -1 => inward => flip for L.
    // leg L: p = c + (k sin a, 0, cos a). d(a) at 0 = +x*k; along t = -y. cross(+x, -y) = -z => inward => flip for L.
    return M.grid(nu, rows.length - 1, (uu, _, i, j) => {
      const R = rows[j], a = lerp(a0, a1, full && i === nu ? 0 : uu), t = lerp(T0(a), T1(a), R.v);
      let off = OFF(t, a, R.v) - (R.inset || 0), rk = RK(t, a, R.v), p;
      if (o.fold) off += o.fold(t, a, R.v);
      if (R.cap) { const an = Math.abs(R.cap) * PI / 2, r = (kind === 'arm' ? this.armR(t) : this.legR(t)) * rk + off; const ext = Math.sin(an) * r * (o.capK ?? 0.8) / L * Math.sign(R.cap);
        const c = kind === 'arm' ? this.armC(s, t + ext) : this.legC(s, t + ext), q = P(t, a, off, rk), c0 = kind === 'arm' ? this.armC(s, t) : this.legC(s, t); p = madd(c, sub(q, c0), Math.cos(an)); }
      else p = P(t, a, off, rk);
      if (o.warp) p = o.warp(p, t, a, R.v);
      return { p, w: o.w ? o.w(p, t, a) : Wf(t), c: o.c ? o.c(t, a, p, R.v) : M.curC, uv: [(a0 + (a1 - a0) * (i / nu)) * R0, t * L], ao: R.inset ? 0.6 : o.ao ? o.ao(t, a, R.v) : 1 };
    }, { wrap: full, flip: (k > 0) !== !!o.flip });
  }
  both(fn) { fn('L', 1); fn('R', -1); return this; }

  // ---------------------------------------------------------------- hands
  // Local hand frame: x along the fingers, y out of the back of the hand, z toward the thumb.
  handP(s, x, y, z) { const F = this.armFrame(s), W0 = this.M.at('hand' + s), l = this.hl; return [W0[0] + (F.d[0] * x + F.up[0] * y) * l, W0[1] + (F.d[1] * x + F.up[1] * y) * l, W0[2] + z * l]; }
  hand(s, m, o = {}) {
    const M = this.M, B = this.B, l = this.hl, k = s === 'L' ? 1 : -1, th = o.thick ?? B.thick ?? 1, nf = o.fingers ?? B.fingers;
    const P = (x, y, z) => this.handP(s, x, y, z), hb = M.b('hand' + s), fb = M.b('fingers' + s), f2 = M.b('fingers2' + s), ib = M.b('index' + s), tb = M.b('thumb' + s);
    M.use(m, [hb, 1]);
    const F = this.armFrame(s), pw = (o.width ?? 0.25) * (B.handW ?? 1), pt = 0.085 * th;
    const lo = M.detail < 0.45 || o.mitten;
    // palm
    const wr = this.armR(2) / l;
    M.tube(t => P(lerp(-0.08, 0.54, t), 0, 0), t => { const w = lerp(Math.min(wr, pw), pw, ss(0, 0.6, t)) * (1 - 0.12 * ss(0.8, 1, t)); const h = lerp(Math.min(wr * 0.72, pt * 1.3), pt, ss(0, 0.5, t)); return [w * l, h * l]; },
      { nu: M.seg(10, 6), nv: M.seg(5, 2), up: F.up, upFix: F.up, round1: 0.5, sq: 2.6, w: t => wmix(wmix([M.b('foreArm' + s), 1], [hb, 1], ss(-0.1, 0.25, t)), [fb, 1], ss(0.8, 1.1, t) * 0.5), c: o.c });
    const fr = (pw * 2 / nf) * 0.5 * (o.fr ?? 1.02) * Math.min(1.25, 0.6 + 0.4 * th);
    if (lo) {
      M.tube(t => P(lerp(0.45, 0.98, t), -0.03 * t * t, 0), t => [pw * l * (1 - 0.25 * t * t), pt * l * 0.8], { nu: 6, nv: 3, up: F.up, upFix: F.up, round1: 0.6, w: t => wmix([fb, 1], [f2, 1], ss(0.3, 0.7, t)) });
    } else for (let i = 0; i < nf; i++) {
      const z = lerp(pw - fr, -pw + fr, nf === 1 ? 0.5 : i / (nf - 1)), ln = (o.flen ?? 0.5) * [0.95, 1.05, 1.0, 0.82, 0.7][nf === 3 ? i + 1 : i] * (B.flen ?? 1);
      const spread = (0.5 - i / (nf - 1)) * 0.12;
      const path = t => P(0.47 + ln * t, -0.05 * t * t - 0.0, z + spread * t);
      const b1 = i === 0 ? ib : fb, b2 = i === 0 ? ib : f2;
      M.tube(path, t => fr * l * lerp(1.05, 0.82, t) * (1 + 0.06 * gauss(t - 0.5, 0.1)), { nu: M.seg(7, 5), nv: M.seg(6, 3), up: F.up, round1: 0.9, ncap: 2,
        w: t => (t < 0.2 ? wmix([hb, 1], [b1, 1], ss(-0.05, 0.15, t)) : wmix([b1, 1], [b2, 1], ss(0.38, 0.58, t))), c: o.c });
      if (o.nails && M.detail > 0.7) { M.use(o.nails, [b2, 1]); const c = path(0.86); M.ball(madd(c, F.up, fr * l * 0.72), [fr * l * 0.9, fr * l * 0.3, fr * l * 0.62], { nu: 6, nv: 4, F: [F.d, F.up, F.f], flip: k < 0 }); M.use(m, [hb, 1]); }
    }
    // thumb
    const tp = t => P(0.1 + 0.36 * t * (o.tl ?? 1), -0.03 - 0.1 * t, pw * 0.55 + 0.2 * Math.sin(t * 1.4) );
    M.tube(tp, t => fr * l * lerp(1.5, 0.95, ss(0, 0.6, t)), { nu: M.seg(7, 5), nv: M.seg(5, 2), up: F.up, round1: 0.9, ncap: 2, w: t => wmix([hb, 1], [tb, 1], ss(0.1, 0.45, t)), c: o.c });
  }

  // ---------------------------------------------------------------- feet
  // o: {kind:'bare'|'shoe'|'boot'|'point'|'curl', w, h, len, toe}
  foot(s, m, o = {}) {
    const M = this.M, k = s === 'L' ? 1 : -1, A = M.at('foot' + s), fl = this.fl * (o.len ?? 1), ay = this.ankY;
    const fb = M.b('foot' + s), tb = M.b('toe' + s), sb = M.b('shin' + s);
    const w = (o.w ?? 0.36) * fl * (this.B.footW ?? 1), h = (o.h ?? 1) * ay, heel = -0.28 * fl, toe = 0.78 * fl;
    M.use(m, [fb, 1]);
    const out = o.out ?? 0.08;
    const nu = M.seg(12, 6), nv = M.seg(10, 5);
    const prof = curve(o.prof || [[0, 0.55, 0.75], [0.12, 0.8, 1.15], [0.3, 0.88, 1.2], [0.55, 1.0, 0.78], [0.8, 1.02, 0.58], [0.93, 0.8, 0.48], [1, 0.3, 0.3]]);
    const W = z => { const t = ss(fl * 0.38, fl * 0.62, z); return wmix([fb, 1], [tb, 1], t); };
    const g = M.grid(nu, nv, (u, v) => {
      const z = lerp(heel, toe, v), [pw, ph] = prof(v), a = u * TAU;
      let x = Math.sin(a) * pw * w * 0.5 * (o.point ? 1 - o.point * ss(0.5, 1, v) * 0.8 : 1), y = (0.5 - 0.5 * Math.cos(a));
      const top = ph * h; let yy = y * top; if (yy < top * 0.5) { yy = top * 0.5 - (top * 0.5 - yy) * 1.0; }
      yy = Math.max(0, (Math.cos(a) > 0 ? 0.5 - 0.5 * Math.cos(a) ** 0.6 : 0.5 - 0.5 * Math.cos(a)) * top);
      if (o.curl) yy += o.curl * fl * ss(0.6, 1, v) ** 2;
      x += (o.wide ? o.wide * w * gauss(v - 0.75, 0.2) * Math.sin(a) : 0);
      const p = [A[0] + x + Math.sin(out) * k * z, yy + (o.lift || 0), A[2] + z];
      let wt = W(z); if (yy > ay * 0.8 && v < 0.5) wt = wmix(wt, [sb, 1], ss(ay * 0.8, ay * 1.3, yy) * 0.5);
      return { p, w: wt, c: o.c ? o.c(v, a, p) : (o.sole && y < 0.12 ? col(o.sole) : M.curC), uv: [u * w * 3, z], ao: lerp(0.7, 1, ss(0, 0.5, y)) };
    }, { wrap: true, cap0: true, cap1: true });
    return g;
  }
}
