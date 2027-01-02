// How open coats part around the legs. `read` finds kicks, deep lunges and the reclined bullet-time
// dodge in the pose. `plan` and `carry` take each front panel round behind its leg inside the drape
// solver (drape.js). The reclined dodge has a shape of its own.
import { TUNING as T } from './tuning.js';

const PI = Math.PI;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Cross-section of the reclined drape for a 1.8 m body, in metres from the middle of the hips:
// [out, forward] of the front edge, of the bend beside the hip, and forward of the middle of the back.
const HIPS = [0.22, -0.02, 0.24, -0.2, -0.2], HEM = [0.32, -0.1, 0.38, -0.78, -0.72];
const NQ = 16;

export class Parting {
  constructor(D) {
    this.D = D; const { R, C, r0 } = D; this.s = D.s; this.R = R; this.C = C; this.r0 = r0;
    // side of each leg and column: +1 on +x
    this.sg = [D.rest[0].hip[0] > D.rest[1].hip[0] ? 1 : -1, 0]; this.sg[1] = -this.sg[0];
    const first = D.th[2] > 0 ? 1 : -1;
    this.leg = new Uint8Array(C); this.v = new Float32Array(C); this.a0 = new Float32Array(C); this.e0 = [0, 0];
    for (let c = 0; c < C; c++) {
      const head = c < C / 2, sg = head ? first : -first, g = sg === this.sg[0] ? 0 : 1, e = Math.abs(D.th[head ? 0 : C - 1]);
      let a = D.th[c] * sg; if (a < -PI / 2) a += 2 * PI;
      this.leg[c] = g; this.e0[g] = e; this.a0[c] = a; this.v[c] = clamp((a - e) / (PI - e), 0, 1);
    }
    this.G = [new Float32Array(9), new Float32Array(9)]; this.G0 = new Float32Array(6);
    this.w = new Float32Array(2); this.wt = new Float32Array(2); this.lift = new Float32Array(2);
    this.wg = [0, 0]; this.E = [0, 0]; this.Eh = [0, 0]; this.un = [0, 0]; this.crowd = [0, 0];
    this.rec = 0; this.amt = 0; this.on = 0; this.force = 0; this.air = 0; this.floor = -1e9;
    this.F = new Float32Array(7); this.dn = [0, -1, 0];
    this.sh = new Float32Array(C); this.shE = new Float32Array(C); this.cw = new Float32Array(C); this.flare = new Float32Array(C);
    this.esc = new Float32Array(6);
    this.O = new Float32Array(R * C * 3); this.Tm = new Float32Array(R * C * 3); this.Q = new Float32Array(NQ * 3);
    this.P = [0, 0, 0]; this.tmp = [0, 0, 0];
  }

  loc(v, o, i) { const F = this.F, x = v[0] - F[0], y = v[1] - F[1], z = v[2] - F[2]; o[i] = x * F[3] + z * F[4]; o[i + 1] = y; o[i + 2] = x * F[5] + z * F[6]; }

  /** Read the pose in a level frame. ctl: {force, hold, floor, base, dt (negative snaps), speed}. */
  read(M, legs, ctl) {
    const s = this.s, A = legs[0].hip, B = legs[1].hip;
    const ox = (A[0] + B[0]) / 2, oy = (A[1] + B[1]) / 2, oz = (A[2] + B[2]) / 2;
    let ux = M[4], uy = M[5], uz = M[6]; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    // a heading that holds when the body leans back or rolls sideways
    let fx = M[8] - ux - M[2], fz = M[10] - uz + M[0]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const F = this.F; F[0] = ox; F[1] = oy; F[2] = oz; F[3] = fz; F[4] = -fx; F[5] = fx; F[6] = fz;
    this.dn[0] = -(ux * fz - uz * fx); this.dn[1] = -uy; this.dn[2] = -(ux * fx + uz * fz);
    const G = this.G, lift = this.lift; let moved = 0;
    for (let g = 0; g < 2; g++) {
      const q = G[g]; this.loc(legs[g].hip, q, 0); this.loc(legs[g].knee, q, 3); this.loc(legs[g].ankle, q, 6);
      const dx = q[3] - q[0], dy = q[4] - q[1], dz = q[5] - q[2]; lift[g] = Math.acos(clamp(-dy / (Math.hypot(dx, dy, dz) || 1), -1, 1));
      const o = g * 3; moved = Math.max(moved, Math.hypot(q[3] - this.G0[o], q[4] - this.G0[o + 1], q[5] - this.G0[o + 2]) / s);
      this.G0[o] = q[3]; this.G0[o + 1] = q[4]; this.G0[o + 2] = q[5];
    }
    const kg = Math.hypot(G[0][3] - G[1][3], G[0][4] - G[1][4], G[0][5] - G[1][5]) / s, ag = Math.hypot(G[0][6] - G[1][6], G[0][7] - G[1][7], G[0][8] - G[1][8]) / s;
    let gnd = ctl.floor;
    // hips resting at the actor's own origin lie on something the world may not know, such as a vehicle floor
    if (ctl.base !== undefined && (oy - ctl.base) / s < 0.25 && oy >= ctl.base - 0.05 * s) gnd = Math.max(gnd, ctl.base);
    const hasFloor = gnd > -1e8, hgt = hasFloor ? (oy - gnd) / s : 9;
    this.floor = hasFloor ? gnd - oy : -1e9;
    const back = this.dn[2], drop = Math.min(G[0][4] - G[0][7], G[1][4] - G[1][7]) / s, lo = Math.min(lift[0], lift[1]);
    const auto = T.coatPart * (this.D.p.d.part ?? 1) * (1 - (ctl.hold || 0)), force = this.force = ctl.force || 0;

    // braced on bent, spread legs with the hips clear of the floor; leaning far back in it is the dodge
    const brace = auto * sstep(0.52, 0.68, kg) * sstep(0.2, 0.32, drop) * sstep(0.25, 0.4, hgt) * sstep(0.15, 0.35, uy) * sstep(0.8, 1.05, lo);
    const lean = sstep(0.28, 0.6, back);
    let rec = brace * lean;
    if (force > 0) rec = Math.max(rec, force * lean * sstep(0.1, 0.3, uy));
    const early = brace * sstep(0.08, 0.3, back);

    const up = sstep(0.4, 0.68, uy) * sstep(0.2, 0.32, hgt), air = this.air = sstep(1.08, 1.25, hgt);
    // legs raised side by side belong to seats and crouches
    const together = sstep(0.9, 1.3, lo) * (1 - sstep(0.5, 0.64, kg)) * (1 - sstep(0.75, 1.0, ag)) * (1 - air);
    const gait = 1 - T.coatPartGait * sstep(2.5, 4.5, (ctl.speed || 0) / s);
    for (let g = 0; g < 2; g++) {
      const q = G[g], o = G[1 - g];
      const tx = (q[3] - q[0]) * this.sg[g], tz = q[5] - q[2], reach = Math.hypot(tx, tz) || 1e-4;
      const fwd = sstep(-0.85, -0.45, tz / reach) * sstep(-0.75, -0.35, tx / reach);
      const kick = sstep(T.coatKickFrom, T.coatKickFull, lift[g]) * sstep(0.2, 0.55, lift[g] - lift[1 - g]);
      const high = sstep(1.6, 1.95, lift[g]);
      const lunge = sstep(T.coatLungeFrom, T.coatLungeFull, lift[g]) * sstep(0.74, 0.95, ag) * sstep(0.3, 0.6, (q[8] - o[8]) / s);
      const wide = sstep(1.0, 1.3, lift[g]) * sstep(0.68, 0.8, kg);
      const w = Math.max(Math.max(kick, lunge) * mix(gait, 1, high), high, wide) * fwd * up * (1 - together) * auto;
      this.wt[g] = Math.min(1, Math.max(w, force, rec, early));
    }
    rec = Math.min(1, rec);
    // open quickly, close gently; a cut to another pose snaps
    const dt = ctl.dt;
    if (!(dt >= 0) || moved > 0.6) { this.w.set(this.wt); this.rec = rec; }
    else {
      // poses driven faster than the clock (slow motion) still bring the coat along
      const e = Math.max(dt, moved * 0.25), kin = 1 - Math.exp(-e * T.coatPartIn), kout = 1 - Math.exp(-e * T.coatPartOut);
      for (let g = 0; g < 2; g++) { const d = this.wt[g] - this.w[g]; this.w[g] = Math.abs(d) < 0.003 ? this.wt[g] : this.w[g] + d * (d > 0 ? kin : kout); }
      const d = rec - this.rec; this.rec = Math.abs(d) < 0.003 ? rec : this.rec + d * (d > 0 ? kin : kout);
    }
    return (this.amt = Math.max(this.w[0], this.w[1], this.rec));
  }

  /** How far each column turns about the body. L: legs in the drape frame. calm: 0 on a chair. */
  plan(L, calm) {
    const { C, s, w, wg, crowd, un, D } = this;
    for (let g = 0; g < 2; g++) wg[g] = Math.max(w[g] * calm, Math.min(w[g], Math.max(this.force, this.rec)));
    this.on = Math.max(wg[0], wg[1]);
    if (this.on <= 0.001) return (this.on = 0);
    for (let g = 0; g < 2; g++) {
      const q = L[g], sg = this.sg[g], e0 = this.e0[g], G = this.G[g];
      let px = (q[3] - q[0] * 0.5) * sg, pz = q[5] - q[2] * 0.5;
      // an extended shin carries the leg further round
      const ext = 0.5 * sstep(0.55, 0.8, Math.hypot(q[6] - q[0], q[7] - q[1], q[8] - q[2]) / s) * sstep(-0.35, -0.12, (q[7] - q[4]) / s);
      px = mix(px, (q[6] - q[0] * 0.5) * sg * 0.55, ext); pz = mix(pz, (q[8] - q[2] * 0.5) * 0.55, ext);
      // a leg hanging straight down has no bearing of its own
      const phi = mix(0.3, clamp(Math.atan2(px, pz), -0.3, 2.3), sstep(0.05, 0.2, Math.hypot(px, pz) / s));
      const hi = sstep(1.3, 1.9, this.lift[g]);
      const E = Math.max(e0, clamp(phi + mix(1.0, 0.55, sstep(0.2, 1.6, phi)), T.coatPartMin, T.coatPartMax));
      // beside a leg kicked high out to the side, the cloth drops beneath it
      const raised = sstep(-0.75, -0.5, G[7] / s) * sstep(0.3, 0.6, (G[7] - this.G[1 - g][7]) / s + 0.3 * this.air);
      const u = un[g] = 0.85 * raised * sstep(1.35, 1.85, this.lift[g]) * sstep(0.7, 1.3, phi) * (1 - this.rec);
      const k = wg[g] * (1 - u);
      this.E[g] = mix(e0, E, k);
      this.Eh[g] = Math.max(e0, this.E[g] + k * (0.1 * (1 - hi) - hi * 0.6 * sstep(0.5, 1.5, phi)));
      crowd[g] = (this.E[g] - e0) / (PI - e0);
      // the way out from under this leg: across it toward the back, or down and in
      const b = phi + PI / 2;
      this.esc[g * 3] = sg * (Math.sin(b) * (1 - u) - Math.sin(phi) * u * 0.6);
      this.esc[g * 3 + 1] = -0.3 - hi * 0.8 - u;
      this.esc[g * 3 + 2] = Math.cos(b) * (1 - u) - Math.cos(phi) * u * 0.6;
    }
    // a crowded half borrows room across the back
    const borrow = (crowd[0] - crowd[1]) * 0.6 * this.sg[0];
    for (let c = 0; c < C; c++) {
      const g = this.leg[c], sg = this.sg[g], v = this.v[c], back = PI + sg * borrow, base = mix(this.e0[g], PI, v);
      this.sh[c] = sg * (mix(this.E[g], back, v) - base); this.shE[c] = sg * (mix(this.Eh[g], back, v) - base);
      const cw = this.cw[c] = Math.max(wg[g], wg[1 - g] * sstep(0.6, 1, v));
      // gathered cloth stands off the body in a few broad folds
      const th = D.th[c], fold = Math.sin(th * 7 + 0.7) * 0.65 + Math.sin(th * 11.3 + 2.1) * 0.35;
      this.flare[c] = cw * (T.coatPartFlare + 0.25 * crowd[g] + fold * (0.04 + 0.2 * crowd[g]));
    }
    return this.on;
  }

  /** Turn the solved columns (drape frame) about the body and keep them off the freed legs. */
  carry(G, an, L) {
    const { R, C, r0, s, D, P, Tm } = this;
    for (let c = 0; c < C; c++) {
      let acc = 0, px = an[c * 3], py = an[c * 3 + 1], pz = an[c * 3 + 2];
      const wrapL = (0.3 + Math.abs(this.sh[c]) * 0.08) * s;
      for (let r = r0 + 1; r < R; r++) {
        const i = r * C + c, k = i * 3, l = D.seg[i]; acc += l;
        const turn = mix(this.sh[c], this.shE[c], sstep(wrapL, D.len[c], acc)) * sstep(0, wrapL, acc), co = Math.cos(turn), si = Math.sin(turn);
        const x = G[k], z = G[k + 2], cost = turn * 0.08 * s; // the way round the hip costs some length
        P[0] = x * co + z * si; P[1] = G[k + 1] + cost * cost / (2 * Math.max(acc, 0.2 * s)); P[2] = z * co - x * si;
        this.clear(P, L, sstep(0.1 * s, 0.35 * s, acc));
        const ex = P[0] - px, ey = P[1] - py, ez = P[2] - pz, el = Math.hypot(ex, ey, ez) || 1, mx = l * (1.25 + 2 * (1 - this.on));
        if (el > mx) { P[0] = px + ex / el * mx; P[1] = py + ey / el * mx; P[2] = pz + ez / el * mx; }
        G[k] = px = P[0]; G[k + 1] = py = P[1]; G[k + 2] = pz = P[2];
      }
    }
    for (let it = 0; it < 2; it++) {
      Tm.set(G);
      for (let r = r0 + 1; r < R; r++) for (let c = 0; c < C; c++) {
        const w = Math.max(this.cw[c], this.on * 0.5), i = (r * C + c) * 3, a = c > 0 ? i - 3 : i, b = c < C - 1 ? i + 3 : i;
        for (let e = 0; e < 3; e++) G[i + e] += ((Tm[a + e] + 2 * Tm[i + e] + Tm[b + e]) / 4 - Tm[i + e]) * w;
      }
    }
  }

  clear(P, L, depth) {
    const { D, wg } = this;
    for (let g = 0; g < 2; g++) {
      const w = wg[g]; if (w < 0.01) continue;
      const q = L[g], ra = D.rest[g].r0, rb = D.rest[g].r1;
      const ex = this.esc[g * 3], ey = mix(mix(0.6, -1, this.un[g]), this.esc[g * 3 + 1], depth), ez = this.esc[g * 3 + 2];
      for (let j = 0; j < 2; j++) {
        const o = j * 3, bx = q[o + 3] - q[o], by = q[o + 4] - q[o + 1], bz = q[o + 5] - q[o + 2], bb = bx * bx + by * by + bz * bz || 1e-6;
        const t = clamp(((P[0] - q[o]) * bx + (P[1] - q[o + 1]) * by + (P[2] - q[o + 2]) * bz) / bb, 0, 1);
        const rr = (j ? rb : ra) * (1.15 - 0.3 * t) + D.pad;
        const cx = q[o] + bx * t, cy = q[o + 1] + by * t, cz = q[o + 2] + bz * t;
        let dx = P[0] - cx, dy = P[1] - cy, dz = P[2] - cz; const d = Math.hypot(dx, dy, dz);
        if (d >= rr) continue;
        // the deeper inside, the more the preferred way out decides
        const il = 1 / (d || 1), bias = 0.15 + 0.6 * sstep(0, 0.5, 1 - d / rr);
        dx = dx * il * (1 - bias) + ex * bias; dy = dy * il * (1 - bias) + ey * bias; dz = dz * il * (1 - bias) + ez * bias;
        const dl = Math.hypot(dx, dy, dz) || 1;
        P[0] = mix(P[0], cx + dx / dl * rr, w); P[1] = mix(P[1], cy + dy / dl * rr, w); P[2] = mix(P[2], cz + dz / dl * rr, w);
      }
    }
  }

  /**
   * Reclined on spread, bent legs: both fronts fall off the hips and the coat hangs behind the legs,
   * billowing down and back under the body. Blended into `out` (world) by this.rec.
   */
  reclined(anchor, out) {
    const { R, C, r0, s, D, O, F, G, Q, P, tmp, rec } = this;
    const H = clamp(-this.floor / s, 0.4, 0.8), floor = this.floor + 0.02, spread = T.coatDodgeSpread;
    for (let c = 0; c < C; c++) {
      const g = this.leg[c], sg = this.sg[g], v = this.v[c], iv = 1 - v, q = G[g];
      anchor(r0 * C + c, tmp); this.loc(tmp, P, 0);
      const ax = P[0], ay = P[1], az = P[2], ring = sg > 0 ? v : 2 - v;
      const asym = sg * (1 - sstep(0.4, 1, v)); // the two fronts never fall alike
      // the edge stays behind this knee
      const lim = Math.min(0.05, q[5] / s - 0.3);
      const ex1 = HEM[0] * spread + asym * 0.14, ez1 = Math.min(lim, HEM[1] + asym * 0.1), kx1 = HEM[2] * spread + asym * 0.05, kz1 = HEM[3] * spread, bz1 = HEM[4] * spread;
      const ez0 = Math.min(HIPS[1], lim);
      // leave the waist along the body, so the seam there stays smooth
      const lead = 0.06 * s, sx = ax + this.dn[0] * lead, sy = ay + this.dn[1] * lead, sz = az + this.dn[2] * lead;
      const y0 = mix(0.05, -0.15, sstep(0, 0.8, v));
      Q[0] = ax; Q[1] = ay; Q[2] = az;
      for (let m = 1; m < NQ; m++) {
        const t = (m - 1) / (NQ - 5), tt = Math.min(t, 1), over = Math.max(0, t - 1);
        // swell off the hips, hang, then spread over the floor
        const grow = 0.4 * Math.sin(Math.min(1, tt / 0.55) * PI / 2) + 0.6 * tt * tt + over * 0.6;
        const p0x = mix(HIPS[0], ex1, grow), p0z = mix(ez0, ez1, grow), p1x = mix(HIPS[2], kx1, grow), p1z = mix(HIPS[3], kz1, grow), p2z = mix(HIPS[4], bz1, grow);
        let x = iv * iv * p0x + 2 * iv * v * p1x, z = iv * iv * p0z + 2 * iv * v * p1z + v * v * p2z;
        const tx = iv * (p1x - p0x) - v * p1x, tz = iv * (p1z - p0z) + v * (p2z - p1z), tl = Math.hypot(tx, tz) || 1;
        const fp = ring * 4 * PI + tt + 0.8, fold = Math.sin(fp) * 0.8 + Math.sin(fp * 2.1 + 1.3) * 0.2, fo = 0.1 * fold * sstep(0, 0.55, tt) / tl;
        x -= tz * fo; z += tx * fo;
        // swept to one side, which leaves daylight under the other leg
        x -= sg * T.coatDodgeSweep * spread * Math.pow(tt, 0.7);
        const y = y0 - (H + y0) * Math.pow(tt, 1.15) - over * 0.1 + 0.03 * fold * sstep(0.5, 1, tt);
        const e = sstep(-0.08, 0.25, t);
        Q[m * 3] = mix(sx, sg * x * s, e); Q[m * 3 + 1] = mix(sy, y * s, e); Q[m * 3 + 2] = mix(sz, z * s, e);
      }
      let j = 0, px = ax, py = ay, pz = az;
      for (let r = r0 + 1; r < R; r++) {
        const i = r * C + c; let rem = D.seg[i] * 1.1;
        while (j < NQ - 1) {
          const tx = Q[j * 3 + 3], ty = Q[j * 3 + 4], tz = Q[j * 3 + 5], d = Math.hypot(tx - px, ty - py, tz - pz);
          if (d > rem) { const f = rem / d; px += (tx - px) * f; py += (ty - py) * f; pz += (tz - pz) * f; rem = 0; break; }
          rem -= d; px = tx; py = ty; pz = tz; j++;
        }
        py -= rem;
        O[i * 3] = px; O[i * 3 + 1] = Math.max(py, floor); O[i * 3 + 2] = pz;
      }
    }
    for (let c = 0; c < C; c++) {
      const sg = this.sg[this.leg[c]], ref = this.a0[c];
      for (let r = r0 + 1; r < R; r++) {
        const i = (r * C + c) * 3; let X = O[i], Y = O[i + 1], Z = O[i + 2];
        if (rec < 1) { // travel round the body, not through it
          tmp[0] = out[i]; tmp[1] = out[i + 1]; tmp[2] = out[i + 2]; this.loc(tmp, P, 0);
          let a1 = Math.atan2(P[0] * sg, P[2]), a2 = Math.atan2(X * sg, Z);
          if (a1 < ref - PI) a1 += 2 * PI; else if (a1 > ref + PI) a1 -= 2 * PI;
          if (a2 < ref - PI) a2 += 2 * PI; else if (a2 > ref + PI) a2 -= 2 * PI;
          const a = mix(a1, a2, rec), rr = mix(Math.hypot(P[0], P[2]), Math.hypot(X, Z), rec);
          X = sg * Math.sin(a) * rr; Z = Math.cos(a) * rr; Y = mix(P[1], Y, rec);
        }
        out[i] = F[0] + F[3] * X + F[5] * Z; out[i + 1] = F[1] + Y; out[i + 2] = F[2] + F[4] * X + F[6] * Z;
      }
    }
  }
}
