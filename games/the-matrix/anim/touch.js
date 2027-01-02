// Arms and faces fitted to the other body in two-person moments: an embrace that wraps around the
// partner's back, hands that meet when one partner sits or kneels, a kiss that lands, and a choke
// from behind that holds the throat. Mixed into Animator. Runs after look-at and foot placement.
import { clamp, lerp, smooth, qmul, qinvmul, qrot, qirot, qaxis, qexp, qslerp, qnlerp, qalign, qnorm, qcopy, qfromto, qscale } from './math.js';
import { B, HC, SPINE, CHEST, UCHEST, NECK, HEAD } from './skeleton.js';
import { HAND_POSES } from './hands.js';
import { TUNE as T } from './tuning.js';
import { isLow, postureOf } from './context.js';

const V3 = () => new Float64Array(3), Q4 = () => new Float64Array(4);
const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _f = V3(), _n = V3(), _p = V3(), _t = V3(), _g = V3(), _o = V3(), _x = V3(), _y = V3(), _z = V3(), _s = V3();
const _q = Q4(), _q2 = Q4(), _q3 = Q4(), _hq = Q4();
const _keep = new Float64Array(16), _feet = [new Float64Array(7), new Float64Array(7)];
const set = (v, x, y, z) => { v[0] = x; v[1] = y; v[2] = z; return v; };
const cp = (o, v) => set(o, v[0], v[1], v[2]);
const len = v => Math.hypot(v[0], v[1], v[2]);
const norm = v => { const l = len(v) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const madd = (o, a, b, k) => set(o, a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k);
const sub = (o, a, b) => set(o, a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (o, a, b, k) => set(o, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
const cross = (o, a, b) => set(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
const flat = (v, n) => madd(v, v, n, -dot(v, n));
const joint = (o, sk, b) => set(o, sk.wp[b * 3], sk.wp[b * 3 + 1], sk.wp[b * 3 + 2]);

// A point or direction in another body's frame, brought into this one's.
function there(me, O, b, x, y, z, o) { O.sk.point(o, 0, b, x, y, z); O.toWorld(o[0], o[1], o[2], o, 0); return me.toModel(o[0], o[1], o[2], o, 0); }
function thereDir(me, O, b, x, y, z, o) { qrot(o, 0, O.sk.wq, b * 4, x, y, z); qrot(o, 0, O.rootQ, 0, o[0], o[1], o[2]); return qirot(o, 0, me.rootQ, 0, o[0], o[1], o[2]); }
// Half the breadth of a chest, from the shoulders.
const breadth = O => Math.abs(O.sk.off[B.shoulderL * 3] + O.sk.off[B.upperArmL * 3]) || 0.19 * O.k;
const reachOf = (N, i) => { const L = N.sk.limbs[i]; return L.la + L.lb + Math.abs((i ? N.gripR : N.gripL)[0]); };

function turn(sk, P, b, x, y, z, to = 14) { qexp(_q, 0, x, y, z); sk.addWorld(P, b, _q); sk.fk(P, b, to); }
function fingers(P, i, pose, w) { const h = HAND_POSES[pose]; for (let j = 0; j < HC; j++) P.c[i * HC + j] += (h[j] - P.c[i * HC + j]) * w; }

// Where two hands meet. Shared by both partners so they agree.
const meets = new WeakMap();
const SWAP = { give: 'take', take: 'give', handshake: 'handshake' };

export const touch = {
  // Lay the palm of arm i on point g, facing along n, fingers running on from the forearm and leaning
  // toward `hint` by `bias`. The elbow goes toward pole. `w` blends from the animated arm.
  layHand(P, i, g, n, hint, bias, pole, w, bend = T.wristMaxRad, at = null) {
    const sk = this.sk, L = sk.limbs[i], G = at || (i ? this.gripR : this.gripL), s = L.s, b0 = L.u * 4;
    for (let j = 0; j < 12; j++) _keep[j] = P.q[b0 + j];
    joint(_s, sk, L.u);
    norm(mix(_f, norm(sub(_f, g, _s)), hint, bias));
    for (let it = 0; it < 3; it++) {
      qalign(_hq, 0, s, 0, 0, 0, -1, 0, _f[0], _f[1], _f[2], n[0], n[1], n[2]);
      qrot(_o, 0, _hq, 0, G[0], G[1], G[2]);
      sk.ik(P, i, g[0] - _o[0], g[1] - _o[1], g[2] - _o[2], pole[0], pole[1], pole[2], false, 1, 0.03);
      norm(sub(_d, joint(_a, sk, L.e), joint(_b, sk, L.l)));
      mix(_f, _d, hint, bias); norm(_f);
      // keep the hand within what a wrist allows of the forearm's line
      const c = dot(_f, _d), lim = Math.cos(bend);
      if (c < lim) { flat(_f, _d); if (len(_f) < 1e-4) cp(_f, _d); else { norm(_f); const sn = Math.sqrt(1 - lim * lim); set(_f, _d[0] * lim + _f[0] * sn, _d[1] * lim + _f[1] * sn, _d[2] * lim + _f[2] * sn); } }
    }
    qalign(_hq, 0, s, 0, 0, 0, -1, 0, _f[0], _f[1], _f[2], n[0], n[1], n[2]);
    // share the roll with the forearm
    qnorm(qinvmul(_q3, 0, sk.wq, L.l * 4, _hq, 0), 0);
    let tw = 2 * Math.atan2(_q3[0], _q3[3]); if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI;
    qaxis(_q3, 0, 1, 0, 0, clamp(tw, -2.4, 2.4) * 0.65); qmul(P.q, L.l * 4, P.q, L.l * 4, _q3, 0); sk.fkLimb(P, L);
    sk.setWorld(P, L.e, _hq);
    if (w < 1) for (let j = 0; j < 12; j += 4) qslerp(P.q, b0 + j, _keep, j, P.q, b0 + j, w);
    sk.fkLimb(P, L);
  },

  touch(dt, a, P) {
    const c = this.actClip, M = c?.m.meet;
    let S = this.touchS;
    if (this.fresh && S) { S.w = 0; S.act = null; S.kind = ''; }
    let kind = '', w = 0, o = null;
    if (T.touch && T.meet && M && c && this.layerW > 0.01 && this.lod < 2 && !this.dead) {
      o = this.partner;
      const O = o && !o.removed && this.lib.live.get(o);
      if (c.name === 'embrace') { if (O && !O.fresh && O.eyeW && this.actW > 0.5 && !isLow(O.posture)) { kind = 'embrace'; w = smooth((this.actT - 0.4) / 0.45) * (1 - smooth((this.actT - M[3]) / 0.4)); } }
      else if (c.name === 'kiss_over') { if (O && !O.fresh && O.eyeW && this.actW > 0.5) { kind = 'kiss'; w = smooth((this.actT - 0.5) / 0.5) * (1 - smooth((this.actT - M[3]) / 0.4)); } }
      else if (M[5] && SWAP[c.name]) {
        if (this.swaps(a)) {
          S = this.touchS; kind = 'swap'; o = S.pair ? S.o : null;
          w = smooth((this.actT - 0.05) / (M[2] - 0.05)) * (1 - smooth((this.actT - M[3]) / (Math.max(M[4], c.dur - 0.05) - M[3]))) * this.layerW;
        }
      }
    }
    if (kind) {
      S = this.touchS ||= { w: 0, kind: '', at: V3(), o: null };
      if (S.act !== this.act) { S.act = this.act; S.solo = false; S.pair = null; }
      S.kind = kind; S.o = o; S.side = this.actFlip ? 0 : 1;
      // ease in when joined partway through
      S.w = this.fresh || w <= S.w ? w : Math.min(w, S.w + dt / 0.15);
    } else if (S && S.w > 0) S.w = Math.max(0, S.w - dt / T.touchOutSec);
    if (!S || S.w <= 0.001) return;
    if (S.kind === 'swap') { this.swapHands(P, S); return; }
    const O = S.o && !S.o.removed && this.lib.live.get(S.o);
    if (!O || O.fresh || !O.eyeW) { S.w = 0; return; }
    if (S.kind === 'embrace') this.embrace(P, O, S.w);
    else if (S.kind === 'kiss') this.kissDown(P, O, S.w);
  },

  // ------------------------------------------------------------ exchanges
  swaps(a) {
    const c = this.actClip; if (!T.touch || !T.meet || !c?.m.meet?.[5] || !SWAP[c.name] || this.lod > 1 || this.dead) return false;
    let S = this.touchS;
    if (!S || S.act !== this.act) { S = this.touchS ||= { w: 0, kind: '', at: V3(), o: null }; S.act = this.act; S.solo = false; S.pair = null; S.w = 0; this.planSwap(a, c, this.partner, S); }
    return !!(S.solo || S.pair);
  },
  // Decide whether this exchange needs fitting: one of the two is low, or the thing taken lies where the gaze rests.
  planSwap(a, c, o, S) {
    if (o) {
      const O = this.lib.live.get(o); if (!O || !O.eyeW) return;
      const low = isLow(this.posture) || isLow(O.posture || postureOf(this.clip(o.base)));
      if (!low) return;
      let pr = meets.get(o.act);
      if (!pr || pr.b !== a) { pr = { a, b: o, at: V3(), sh: [V3(), V3()], r: [0, 0], k: [1, 1], low: [false, false], seen: [false, false], ready: false }; if (this.act) meets.set(this.act, pr); }
      S.pair = pr; S.me = pr.a === a ? 0 : 1; S.o = o;
      return;
    }
    const t = a.lookAt; if (!Array.isArray(t) || c.name === 'handshake') return;
    this.toModel(t[0], t[1], t[2], _a, 0);
    const k = this.k, sh = this.sk.wp[UCHEST * 3 + 1] + 0.18 * k, d = Math.hypot(_a[0], _a[2]);
    if (d < 0.25 * k || d > T.takeRangeM * k || _a[2] / d < 0.6 || _a[1] > sh || _a[1] < sh - 1.1 * k) return;
    S.solo = true; S.o = null; set(S.at, t[0], t[1] + 0.04, t[2]);
  },

  // One foot after the other when stepping in to hand something over.
  stepFeet(P, I) {
    const sk = this.sk, body = I.back ? 1 - smooth(I.u) : smooth(I.u), lead = this.actFlip ? 0 : 1;
    for (let i = 0; i < 2; i++) {
      const L = sk.limbs[2 + i], first = (i === lead) !== I.back, u = clamp((I.u - (first ? 0 : 0.4)) / 0.6, 0, 1);
      const e = (I.back ? 1 - smooth(u) : smooth(u)) - body, lift = Math.sin(Math.PI * u) * T.stepLiftM * this.k;
      joint(_a, sk, L.e);
      sk.ikSwing(P, 2 + i, _a[0] + I.x * e, _a[1] + lift, _a[2] + I.z * e);
    }
  },

  swapHands(P, S) {
    const sk = this.sk, k = this.k, i = S.side, L = sk.limbs[i], w = S.w, R = reachOf(this, i);
    if (S.pair) {
      const pr = S.pair, me = S.me, you = 1 - me, O = this.lib.live.get(S.o);
      joint(_a, sk, L.u); this.toWorld(_a[0], _a[1], _a[2], pr.sh[me], 0);
      pr.r[me] = R; pr.k[me] = k; pr.low[me] = isLow(this.posture); pr.seen[me] = true;
      if (!pr.seen[you] && O) { const j = O.actFlip ? 0 : 1; joint(_a, O.sk, O.sk.limbs[j].u); O.toWorld(_a[0], _a[1], _a[2], pr.sh[you], 0); pr.r[you] = reachOf(O, j); pr.k[you] = O.k; pr.low[you] = isLow(O.posture); }
      if ((this.act === S.act && this.actT < 0.6) || !pr.ready) {
        const A = pr.sh[0], C = pr.sh[1], lo = A[1] < C[1] ? 0 : 1, hi = 1 - lo;
        // nearer the lower, shorter partner, a little under their shoulder
        const y = lerp(pr.sh[lo][1], pr.sh[hi][1], 0.3) - 0.14 * pr.k[lo];
        const dx = C[0] - A[0], dz = C[2] - A[2], d = Math.hypot(dx, dz) || 1;
        const span = n => { const r = pr.r[n] * 0.95 + T.swapLeanM * pr.k[n] * (pr.low[n] ? 1 : 1.3), v = pr.sh[n][1] - y; return Math.sqrt(Math.max(0.01, r * r - v * v)); };
        const r0 = span(0), r1 = span(1);
        let u = r0 / (r0 + r1);
        if (r0 + r1 > d) u = clamp(u, 1 - r1 / d, r0 / d);
        set(_b, A[0] + dx * u, y, A[2] + dz * u);
        if (pr.ready) mix(pr.at, pr.at, _b, 0.3); else { cp(pr.at, _b); pr.ready = true; }
      }
      cp(S.at, pr.at);
    }
    this.toModel(S.at[0], S.at[1], S.at[2], _t, 0);
    // lean in for what the arm cannot cover
    joint(_s, sk, L.u);
    const far = len(sub(_d, _t, _s)) - R * 0.93;
    if (far > 0) {
      const cap = T.swapLeanRad * (isLow(this.posture) ? 1 : S.solo ? 1.6 : 1.1);
      const ang = Math.min(cap, (far / (0.42 * k)) * 1.1) * w;
      const hx = _t[0] - sk.wp[SPINE * 3], hz = _t[2] - sk.wp[SPINE * 3 + 2], hl = Math.hypot(hx, hz) || 1;
      qcopy(_q2, 0, sk.wq, HEAD * 4);
      const free = sk.limbs[1 - i]; qcopy(_fq, 0, sk.wq, free.u * 4); joint(_fh, sk, free.e);
      for (let b = SPINE; b <= UCHEST; b++) turn(sk, P, b, (hz / hl) * ang / 3, 0, (-hx / hl) * ang / 3);
      // the other arm stays where it rested, or keeps hanging
      if (isLow(this.posture)) sk.ikSwing(P, 1 - i, _fh[0], _fh[1], _fh[2]);
      else { qnlerp(_q3, 0, sk.wq, free.u * 4, _fq, 0, 0.8); sk.setWorld(P, free.u, _q3); sk.fkLimb(P, free); }
      // the head keeps most of its bearing
      qnlerp(_q3, 0, sk.wq, HEAD * 4, _q2, 0, 0.75); sk.setWorld(P, HEAD, _q3); sk.fk(P, HEAD, 6);
    }
    joint(_s, sk, L.u);
    norm(sub(_c, _t, _s));
    // palm up and inward, as the clip offers it; down onto something lying below
    const down = S.solo ? smooth((-_c[1] - 0.3) / 0.4) : 0;
    norm(set(_n, -L.s * lerp(0.6, 0.2, down), lerp(0.8, -1, down), 0));
    norm(set(_p, 0.6 * L.s, -1, -0.3));
    this.layHand(P, i, cp(_g, _t), _n, _c, 0.3, _p, w);
  },

  // ------------------------------------------------------------ embrace
  embrace(P, O, w) {
    const sk = this.sk, k = this.k, ok = O.k, hw = breadth(O), deep = hw * 0.62 + 0.005, flip = this.touchS.side === 0;
    // the partner's frame: x to their left, y up their spine, z out of their chest
    thereDir(this, O, UCHEST, 1, 0, 0, _x); thereDir(this, O, UCHEST, 0, 1, 0, _y); thereDir(this, O, UCHEST, 0, 0, 1, _z);
    const X = _X, Y = _Y, Z = _Z; cp(X, _x); cp(Y, _y); cp(Z, _z);
    const top = O.sk.off[B.shoulderL * 3 + 1];
    for (let i = 0; i < 2; i++) {
      const L = sk.limbs[i], over = (i === 1) !== flip;
      // my left arm goes round their right side
      const side = -L.s, R = reachOf(this, i);
      const h = over ? top * 0.5 : -0.1 * ok;
      // draw the shoulder forward to help the arm round
      joint(_s, sk, L.u);
      there(this, O, UCHEST, side * hw * 0.4, h, -deep, _t);
      const need = clamp((len(sub(_d, _t, _s)) - R * 0.8) / (0.15 * k), 0, 1) * T.hugShoulderRad * w;
      if (need > 0.01) { qaxis(_q, 0, 0, 1, 0, -L.s * need); qmul(P.q, (L.u - 1) * 4, P.q, (L.u - 1) * 4, _q, 0); sk.fk(P, L.u - 1, L.e + 1); joint(_s, sk, L.u); }
      // as far across the back as the arm reaches
      const on = ang => len(sub(_d, there(this, O, UCHEST, side * Math.sin(ang) * hw * 0.85, h, -Math.cos(ang) * deep, _g), _s)) - R * 0.96;
      let lo = over ? 0.15 : 0, hi = 1.25; // 0 = middle of the back
      if (on(lo) <= 0) hi = lo; else if (on(hi) > 0) lo = hi;
      else for (let n = 0; n < 6; n++) { const mid = (lo + hi) / 2; if (on(mid) > 0) lo = mid; else hi = mid; }
      const pick = hi; on(pick);
      // palm into the back
      const nx = -side * Math.sin(pick) * 0.8, nz = Math.cos(pick);
      set(_n, X[0] * nx + Z[0] * nz, X[1] * nx + Z[1] * nz, X[2] * nx + Z[2] * nz); norm(_n);
      const fy = over ? -0.25 : 0.2;
      norm(set(_c, -side * X[0] + Y[0] * fy, -side * X[1] + Y[1] * fy, -side * X[2] + Y[2] * fy));
      // elbow outside the partner's flank: over the shoulder for the upper arm, under theirs for the lower
      const ey = over ? 0.3 : -0.9, ez = over ? 0.1 : 0.2;
      norm(set(_p, side * X[0] + Y[0] * ey + Z[0] * ez, side * X[1] + Y[1] * ey + Z[1] * ez, side * X[2] + Y[2] * ey + Z[2] * ez));
      this.layHand(P, i, _g, _n, _c, 0.35, _p, w);
      fingers(P, i, 'cup', w * 0.7);
    }
  },

  // ------------------------------------------------------------ kiss
  kissDown(P, O, w) {
    const sk = this.sk, k = this.k, m = this.marks.mouth, om = O.marks.mouth;
    there(this, O, HEAD, om[0], om[1], om[2], _t);
    sk.point(_c, 0, HEAD, m[0], m[1], m[2]);
    const gap = len(sub(_d, _t, _c));
    const fade = 1 - smooth((gap - T.kissReachM * 1.5) / (T.kissReachM * 1.5));
    const W = w * fade; if (W <= 0.001) return;
    // faces meeting at an angle stop a little short of touching lips
    const cap = Math.min(Math.max(0, gap - T.kissGapM), T.kissReachM * k) / (gap || 1);
    set(_g, _d[0] * cap * W, _d[1] * cap * W, _d[2] * cap * W);
    // remember where the hands and feet rest
    const keepH = _kh;
    for (let i = 0; i < 2; i++) { const L = sk.limbs[i]; joint(keepH[i], sk, L.e); }
    for (let i = 0; i < 2; i++) { const e = sk.limbs[2 + i].e, f = _feet[i]; f[0] = sk.wp[e * 3]; f[1] = sk.wp[e * 3 + 1]; f[2] = sk.wp[e * 3 + 2]; qcopy(f, 3, sk.wq, e * 4); }
    // the hips carry the level part, the spine the rest
    P.p[0] += _g[0] * 0.6; P.p[2] += _g[2] * 0.6; P.p[1] += Math.min(0, _g[1]) * 0.4; sk.fk(P);
    set(_g, _c[0] + _g[0], _c[1] + _g[1], _c[2] + _g[2]);
    for (let it = 0; it < 2; it++) for (let b = SPINE; b <= CHEST; b++) {
      sk.point(_c, 0, HEAD, m[0], m[1], m[2]); joint(_s, sk, b);
      const r = norm(sub(_a, _c, _s)), l0 = len(sub(_b, _g, _s)); norm(_b);
      qfromto(_q2, 0, r[0], r[1], r[2], _b[0], _b[1], _b[2]);
      if (l0 > 0.05) { qscale(_q2, 0, _q2, 0, 0.6); sk.addWorld(P, b, _q2); sk.fk(P, b, 14); }
    }
    for (let i = 0; i < 2; i++) { const L = sk.limbs[2 + i], f = _feet[i]; sk.setWorld(P, L.e, f, 3); sk.ikSwing(P, 2 + i, f[0], f[1], f[2]); }
    for (let i = 0; i < 2; i++) sk.ikSwing(P, i, keepH[i][0], keepH[i][1], keepH[i][2]);
    // the hand on the side of the body rests on the chest
    const hw = breadth(O), ok = O.k;
    there(this, O, UCHEST, 0, 0.05 * ok, hw * 0.75, _t);
    there(this, O, HEAD, 0, 0.06 * ok, 0, _c);
    const i = _t[0] > _c[0] ? 0 : 1, L = sk.limbs[i], on = W * (1 - smooth((len(sub(_d, keepH[i], _t)) - 0.3 * k) / (0.2 * k)));
    if (on > 0.001) {
      // on the near half of the chest
      thereDir(this, O, UCHEST, 1, 0, 0, _x); joint(_s, sk, L.u);
      const sd = dot(_x, sub(_d, _s, _t)) > 0 ? 1 : -1;
      there(this, O, UCHEST, sd * hw * 0.35, 0.04 * ok, hw * 0.78, _g);
      norm(thereDir(this, O, UCHEST, 0, 0, -1, _n));
      norm(thereDir(this, O, UCHEST, -sd, -0.3, 0, _c));
      norm(set(_p, L.s, -0.3, -0.4));
      this.layHand(P, i, _g, _n, _c, 0.3, _p, on);
    }
  },

  // ------------------------------------------------------------ glasses
  // Thumb and forefinger of each hand close on the outer corners of the frame.
  fitGlasses(dt, a, P) {
    const c = this.actClip, on = c?.name === 'glasses_on', off = c?.name === 'glasses_off';
    let w = 0, away = this.glassAway || 0;
    if (T.fitProps && (on || off) && this.lod < 2 && !this.dead && this.actMode !== 'loose') {
      const t = this.actT;
      if (on) { w = smooth((t - 0.15) / 0.28) * (1 - smooth((t - 0.7) / 0.22)); away = 1 - smooth((t - 0.36) / 0.24); }
      else { w = smooth((t - 0.12) / 0.26) * (1 - smooth((t - 0.68) / 0.2)); away = smooth((t - 0.56) / 0.16); }
      w *= this.layerW;
      const f = (on ? smooth((t - 0.1) / 0.15) * (1 - smooth((t - 0.7) / 0.15)) : smooth((t - 0.1) / 0.2) * (1 - smooth((t - 0.85) / 0.15))) * this.layerW;
      fingers(P, 0, 'nip', f); fingers(P, 1, 'nip', f);
    }
    this.glassW = w = this.fresh || w >= (this.glassW || 0) ? w : Math.max(w, this.glassW - dt / 0.2);
    this.glassAway = away;
    if (w <= 0.001) return;
    const sk = this.sk, k = this.k, E = this.marks.ear, ey = this.eyeAt[0], ez = this.eyeAt[1], hq = HEAD * 4;
    const half = Math.max(0.05 * k, E[0] * 0.72), fwd = ez + 0.018 * k + away * 0.07 * k, up = ey + away * 0.005 * k;
    sk.point(this.glassAt ||= V3(), 0, HEAD, 0, up, fwd - 0.018 * k);
    for (let i = 0; i < 2; i++) {
      const L = sk.limbs[i], s = L.s, hs = Math.abs((i ? this.gripR : this.gripL)[0]) / 0.078;
      set(_nip, NIP[0] * s * hs, NIP[1] * hs, NIP[2] * hs);
      sk.point(_g, 0, HEAD, s * half, up, fwd);
      // knuckles outside the cheek, palm toward the face, fingers rising to the frame
      norm(qrot(_n, 0, sk.wq, hq, -s, -0.1, -0.35));
      norm(qrot(_c, 0, sk.wq, hq, -0.45 * s, 0.8, -0.35));
      norm(qrot(_p, 0, sk.wq, UCHEST * 4, 0.7 * s, -1, 0.3));
      this.layHand(P, i, _g, _n, _c, 0.6, _p, w, 0.9, _nip);
    }
  },

  // ------------------------------------------------------------ choke from behind
  // The right forearm lies across the throat and the left hand locks onto its wrist.
  rearHold(P, O, w) {
    const ok = O.k;
    there(this, O, NECK, 0, 0.05 * ok, 0.01 * ok, _c);
    // level frame of the victim
    thereDir(this, O, UCHEST, 1, 0, 0, _x); _x[1] = 0; norm(_x); set(_y, 0, 1, 0); cross(_z, _x, _y);
    const C = cp(_X, _c), X = cp(_Y, _x), Z = cp(_Z, _z);
    // wrist beside the far side of the neck, elbow in front of the near side
    // the shoulder comes forward so the forearm can lie across the throat
    const sk = this.sk, sh = B.shoulderR * 4;
    qaxis(_q, 0, 0, 1, 0, T.hugShoulderRad * w); qmul(P.q, sh, P.q, sh, _q, 0); sk.fk(P, B.shoulderR, B.handR + 1);
    set(_g, C[0], C[1], C[2]); madd(_g, _g, X, 0.08 * ok); madd(_g, _g, Z, 0.12 * ok);
    norm(set(_p, -X[0] * 0.3 + Z[0], -0.1, -X[2] * 0.3 + Z[2]));
    // the hand curls back round the neck, palm inward
    norm(set(_n, -X[0] - Z[0] * 0.5, 0, -X[2] - Z[2] * 0.5));
    norm(set(_c, X[0] * 0.7 - Z[0], 0.1, X[2] * 0.7 - Z[2]));
    // aim the wrist, then let the hand follow
    madd(_g, _g, _c, Math.abs(this.gripR[0]) * 0.8);
    this.layHand(P, 1, _g, _n, _c, 0.5, _p, w, 0.8);
    // the left hand comes over the shoulder and locks onto the right wrist
    joint(_g, sk, B.handR); madd(_g, _g, Z, 0.035 * ok); madd(_g, _g, X, 0.02 * ok); _g[1] += 0.01 * ok;
    norm(set(_n, -Z[0] - X[0] * 0.4, -0.2, -Z[2] - X[2] * 0.4));
    norm(set(_c, -X[0] * 0.8 + Z[0] * 0.5, -0.2, -X[2] * 0.8 + Z[2] * 0.5));
    norm(set(_p, X[0] + Z[0] * 0.3, 0.1, X[2] + Z[2] * 0.3));
    this.layHand(P, 0, _g, _n, _c, 0.4, _p, w);
    fingers(P, 0, 'grip', w);
  },
};
// Where thumb and forefinger meet in the `nip` pose, in the left hand's frame.
const NIP = [0.115, -0.066, 0.03], _nip = V3();
const _X = V3(), _Y = V3(), _Z = V3(), _kh = [V3(), V3()], _fq = Q4(), _fh = V3();
