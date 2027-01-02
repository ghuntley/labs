// Guide shape for skirts and coat tails: each column hangs from its anchor and is laid over the legs
// like a string over pegs, so cloth stays outside the body in kicks, crouches and seats.
// Open coats also part around the legs (parting.js).

import { Parting } from './parting.js';

const TAU = Math.PI * 2;
const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Drape {
  /** p: cloth piece. legs: [{hip, knee, ankle, r0, r1}] in bind space (same space as p.rest). */
  constructor(p, legs, scale) {
    const { R, C, rest: P, d } = p; this.p = p; this.R = R; this.C = C; this.s = scale;
    this.closed = !!d.closed;
    // anchor row: last pinned row
    let r0 = 0; while (r0 < R - 2 && p.free[(r0 + 1) * C] === 0) r0++;
    this.r0 = r0;
    let cx = 0, cy = 0, cz = 0;
    for (let c = 0; c < C; c++) { const k = (r0 * C + c) * 3; cx += P[k]; cy += P[k + 1]; cz += P[k + 2]; }
    cx /= C; cy /= C; cz /= C;
    if (!this.closed) { // an open arc's centroid is biased; use the body axis
      cx = 0; cz = (legs[0].hip[2] + legs[1].hip[2]) / 2;
      let z0 = 1e9, z1 = -1e9; for (let c = 0; c < C; c++) { const z = P[(r0 * C + c) * 3 + 2]; z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      if (d.arc === undefined) cz = (z0 + z1) / 2;
    }
    this.O = [cx, cy, cz];
    this.th = new Float32Array(C); this.seg = new Float32Array(R * C); this.alpha = new Float32Array(R * C); this.len = new Float32Array(C);
    this.lat = new Float32Array(R * C); // sideways offset of each rest point from its column plane
    for (let c = 0; c < C; c++) {
      const a = (r0 * C + c) * 3, b = ((R - 1) * C + c) * 3;
      const th = this.th[c] = Math.atan2((P[a] + P[b]) / 2 - cx, (P[a + 2] + P[b + 2]) / 2 - cz);
      const ox = Math.sin(th), oz = Math.cos(th);
      let acc = 0;
      for (let r = 0; r < R; r++) {
        const i = r * C + c, k = i * 3; this.lat[i] = (P[k] - cx) * oz - (P[k + 2] - cz) * ox;
        if (r <= r0) continue;
        const q = k - C * 3, dx = P[k] - P[q], dy = P[k + 1] - P[q + 1], dz = P[k + 2] - P[q + 2], ds = dx * ox + dz * oz;
        const l = Math.hypot(ds, dy) || 1e-4; this.seg[i] = l; this.alpha[i] = Math.atan2(ds, -dy); acc += l;
      }
      this.len[c] = acc;
    }
    this.rest = legs;
    this.N = 9; // samples per leg
    this.S = new Float32Array(64 * 4); this.nS = 0;
    this.obs = new Float32Array(64 * 3);
    this.shift = new Float32Array(C); this.A = new Float32Array(R * C); this.B = new Float32Array(R * C);
    this.slide = d.slide ?? (this.closed ? 0 : 0.7);
    this.bridge = d.bridge ?? (this.closed ? 1 : 0.6);
    this.pad = (d.pad ?? 0.03) * scale;
    this.spread = (d.spread ?? 0.12) * scale;
    this.G = new Float32Array(R * C * 3);
    // which way round the columns run
    this.dir = Math.sign(wrap(this.th[1] - this.th[0])) || 1;
    this.edge = new Float32Array(C); // signed distance in angle from the nearer free edge, 0 at the edge
    this.arc = !this.closed && Math.abs(wrap(this.th[C - 1] - this.th[0])) > 1.6;
    this.seat = new Float32Array(R * C * 3); this.path = new Float32Array(16 * 3);
    for (let c = 0; c < C; c++) this.edge[c] = this.closed ? 9 : Math.min(Math.abs(wrap(this.th[c] - this.th[0])), Math.abs(wrap(this.th[c] - this.th[C - 1])));
    this.parter = !this.closed && !this.arc && d.arc === undefined && (d.part ?? 1) > 0 && C >= 8 ? new Parting(this) : null;
    this.ctl = { force: 0, hold: 0, floor: -1e9, dt: -1, speed: 0 };
  }

  /**
   * M: skin matrix elements of the pelvis. legs: current [{hip,knee,ankle}] in world (arrays).
   * anchor(i, out): world position of pinned particle i. lean: [x,z] world trailing offset per metre.
   * out: world positions.
   */
  solve(M, legs, anchor, out, lean, open) {
    const { R, C, r0, O, p } = this, s = this.s;
    const ox = M[0] * O[0] + M[4] * O[1] + M[8] * O[2] + M[12], oy = M[1] * O[0] + M[5] * O[1] + M[9] * O[2] + M[13], oz = M[2] * O[0] + M[6] * O[1] + M[10] * O[2] + M[14];
    let ux = M[4], uy = M[5], uz = M[6], l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    // upright bodies hang with gravity; tilted ones follow the pelvis
    let up = sstep(0.3, 0.75, uy) * (p.d.hang ?? 0.9);
    const PT = this.parter;
    // a coat parting around a kicking leg keeps hanging plumb even when the hips roll over
    if (PT && PT.read(M, legs, this.ctl) > 0) up += (Math.max(up, 0.9) - up) * Math.max(PT.w[0], PT.w[1]) * sstep(0.2, 0.45, uy);
    this.upright = up;
    ux *= 1 - up; uz *= 1 - up; uy = uy * (1 - up) + up; l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    // right axis from the pelvis, orthogonalised
    let rx = M[0], ry = M[1], rz = M[2], dd = rx * ux + ry * uy + rz * uz; rx -= ux * dd; ry -= uy * dd; rz -= uz * dd; l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l;
    const fx = ry * uz - rz * uy, fy = rz * ux - rx * uz, fz = rx * uy - ry * ux;
    const F = this.F ||= new Float32Array(12); F.set([ox, oy, oz, rx, ry, rz, ux, uy, uz, fx, fy, fz]);
    const loc = (v, o, k) => { const x = v[0] - ox, y = v[1] - oy, z = v[2] - oz; o[k] = x * rx + y * ry + z * rz; o[k + 1] = x * ux + y * uy + z * uz; o[k + 2] = x * fx + y * fy + z * fz; };

    // ---- leg samples in the hang frame
    const S = this.S, N = this.N; let n = 0;
    const L = this.L ||= [new Float32Array(9), new Float32Array(9)];
    for (let g = 0; g < 2; g++) {
      loc(legs[g].hip, L[g], 0); loc(legs[g].knee, L[g], 3); loc(legs[g].ankle, L[g], 6);
      const { r0: ra, r1: rb } = this.rest[g];
      for (let i = 0; i < N; i++) {
        const t = (i + 0.5) / N * 2, j = t < 1 ? 0 : 3, u = t < 1 ? t : t - 1, q = L[g];
        for (let a = 0; a < 3; a++) S[n * 4 + a] = q[j + a] + (q[j + 3 + a] - q[j + a]) * u;
        S[n * 4 + 3] = (t < 1 ? ra * (1.1 - 0.3 * t) * (0.55 + 0.45 * sstep(0.1, 0.5, t)) : rb * (1.1 - 0.4 * (t - 1))) + this.pad; n++;
      }
    }
    // how far each leg is raised
    const lift = [0, 1].map(g => { const q = L[g], dx = q[3] - q[0], dy = q[4] - q[1], dz = q[5] - q[2]; return Math.acos(Math.max(-1, Math.min(1, -dy / (Math.hypot(dx, dy, dz) || 1)))); });
    let seated = sstep(0.7, 1.2, Math.min(lift[0], lift[1])) * sstep(0.1, 0.25, Math.min(L[0][5] - L[0][2], L[1][5] - L[1][2]) / s);
    // On a chair the shins hang below the knees; crouching tucks them back under the body.
    let chair = 1;
    for (let g = 0; g < 2; g++) { const q = L[g]; chair = Math.min(chair, sstep(-0.2, -0.06, (q[8] - q[5]) / s) * sstep(0.15, 0.3, (q[4] - q[7]) / s) * sstep(0.3, 0.12, (q[4] - q[1]) / s)); }
    this.chair = (p.d.chair ?? 1) * seated * chair * sstep(0.4, 0.8, up) * (this.arc ? 0 : 1);
    let parted = 0;
    if (PT) {
      parted = PT.plan(L, 1 - sstep(0.3, 0.8, this.chair) * (1 - PT.air));
      if (parted > 0) { this.chair *= 1 - parted; seated *= 1 - parted; }
    }
    this.seated = seated;
    const kick = sstep(0.7, 1.25, Math.max(lift[0], lift[1])) * (1 - seated);
    // span between the legs
    const br = Math.max(this.bridge * (this.closed ? 1 : 0.5), seated) * (1 - parted);
    if (br > 0.05) {
      const gap = Math.hypot(L[0][3] - L[1][3], L[0][4] - L[1][4], L[0][5] - L[1][5]);
      const k = br * (1 - sstep(0.55 * s, 0.9 * s, gap));
      if (k > 0.05) for (let i = 0; i < N - 1; i++) for (const w of [0.33, 0.67]) {
        const a = i * 4, b = (N + i) * 4;
        for (let c = 0; c < 3; c++) S[n * 4 + c] = S[a + c] + (S[b + c] - S[a + c]) * w;
        S[n * 4 + 1] -= (1 - k) * 0.05 * s; S[n * 4 + 3] = S[a + 3] * (0.55 + 0.4 * k); n++;
      }
    }
    this.nS = n;

    // ---- open fronts slide off a raised leg
    this.shift.fill(0);
    if (this.slide > 0 && !this.closed) {
      for (let g = 0; g < 2; g++) {
        const q = L[g];
        // use whichever of knee and ankle reaches furthest
        const reachK = Math.hypot(q[3], q[5]), reachA = Math.hypot(q[6], q[8]);
        const j = reachA > reachK * 1.2 ? 6 : 3, reach = Math.max(reachK, reachA);
        const amt = sstep(0.2 * s, 0.5 * s, reach) * this.slide * (1 - 0.8 * seated) * (0.5 + 0.5 * kick);
        if (amt <= 0.01) continue;
        const phi = Math.atan2(q[j], q[j + 2]);
        const half = Math.atan2(this.rest[g].r0 + this.pad, Math.max(reach, 0.2 * s)) + 0.12;
        for (const e of [0, C - 1]) {
          const inward = e === 0 ? this.dir : -this.dir; // direction from this edge into the cloth
          const rel = wrap(phi - this.th[e]) * inward;   // >0: leg is under the cloth
          if (rel < -half || rel > 1.1) continue;
          const push = Math.min(0.6, (rel + half) * amt * (1 - sstep(0.6, 1.1, rel)));
          for (let c = 0; c < C; c++) {
            const dist = Math.abs(wrap(this.th[c] - this.th[e]));
            const w = 1 - sstep(0, 2.0, dist);
            this.shift[c] += inward * push * w;
          }
        }
      }
    }
    if (parted > 0) for (let c = 0; c < C; c++) this.shift[c] *= 1 - PT.cw[c];
    if (open > 0 && !this.closed) for (let c = 0; c < C; c++) {
      const d0 = Math.abs(wrap(this.th[c] - this.th[0])), d1 = Math.abs(wrap(this.th[c] - this.th[C - 1]));
      this.shift[c] += (d0 < d1 ? 1 : -1) * this.dir * open * 0.9 * (1 - sstep(0, 1.8, Math.min(d0, d1)));
    }

    // trailing lean in the hang frame
    const lx = lean ? lean[0] * rx + lean[2] * rz : 0, lz = lean ? lean[0] * fx + lean[2] * fz : 0;
    const A = this.A, obs = this.obs, tmp = this.tmp ||= [0, 0, 0], an = this.an ||= new Float32Array(C * 3);
    for (let c = 0; c < C; c++) { anchor(r0 * C + c, tmp); loc(tmp, an, c * 3); }

    // ---- first pass: deflection angle per segment
    const maxA = p.d.maxLift ?? 1.75;
    for (let c = 0; c < C; c++) {
      const th = this.th[c] + this.shift[c] + (parted > 0 ? PT.sh[c] : 0), dx = Math.sin(th), dz = Math.cos(th);
      let no = 0;
      // cloth near a free edge slips off a kicking leg instead of riding on it
      const hold = this.closed ? 1 : 1 - (1 - 0.6 * sstep(0.3, 1.6, this.edge[c])) * kick * (p.d.slip ?? 0.8);
      for (let i = 0; i < n; i++) {
        const x = S[i * 4], y = S[i * 4 + 1], z = S[i * 4 + 2], r = S[i * 4 + 3];
        const sd = x * dx + z * dz; if (sd < -r * 0.5) continue;
        const leg = i < N ? 0 : i < 2 * N ? 1 : 2;
        const lat = Math.abs(x * dz - z * dx), lim = r + this.spread; if (lat > lim) continue;
        // inside the leg radius keep the full disc; beyond it fade the influence out
        let k = (lat <= r * 0.6 ? 1 : 1 - sstep(r * 0.6, lim, lat)) * (leg < 2 ? 1 - (1 - hold) * sstep(0.6, 1.1, lift[leg]) : hold);
        if (parted > 0 && leg < 2) { k *= 1 - sstep(0, 0.6, PT.wg[leg]); if (k <= 0.001) continue; }
        obs[no * 3] = sd; obs[no * 3 + 1] = y; obs[no * 3 + 2] = r; this.W ||= new Float32Array(64); this.W[no] = k; no++;
      }
      let cs = an[c * 3] * dx + an[c * 3 + 2] * dz, ch = an[c * 3 + 1], rem = this.len[c];
      let extra = 0;
      if (parted > 0) { cs += (Math.hypot(an[c * 3], an[c * 3 + 2]) - cs) * PT.cw[c]; extra = PT.flare[c]; }
      let trail = Math.atan(lx * dx + lz * dz); if (trail < 0) trail *= 0.25; // windward cloth presses on the legs
      for (let r = r0 + 1; r < R; r++) {
        const i = r * C + c, base = this.alpha[i] + (trail + extra) * Math.min(1, (r - r0) / 3);
        let a = base;
        for (let o = 0; o < no; o++) {
          const ds = obs[o * 3] - cs, dh = obs[o * 3 + 1] - ch, rad = obs[o * 3 + 2], dist = Math.hypot(ds, dh);
          if (dist - rad > rem || ds + rad < 0) continue;
          if (dh > rad * 0.5 && ds < rad) continue; // already passed above
          let t;
          if (dist <= rad * 1.02) t = Math.atan2(ds, -dh) + 1.3;
          else t = Math.atan2(ds, -dh) + Math.asin(rad / dist);
          if (t > maxA) t = maxA;
          if (t > base) { const v = base + (t - base) * this.W[o]; if (v > a) a = v; }
        }
        A[i] = a - this.alpha[i];
        const l = this.seg[i]; cs += Math.sin(a) * l; ch -= Math.cos(a) * l; rem -= l;
      }
    }
    // ---- smooth deflection across columns without sinking into the legs
    const B = this.B;
    for (let it = 0; it < 2; it++) {
      B.set(A);
      for (let r = r0 + 1; r < R; r++) for (let c = 0; c < C; c++) {
        const i = r * C + c, a = c > 0 ? i - 1 : this.closed ? i + C - 1 : i, b = c < C - 1 ? i + 1 : this.closed ? i - C + 1 : i;
        const m = (B[a] + 2 * B[i] + B[b]) / 4; A[i] = Math.max(m, B[i] - 0.08);
      }
    }
    if (this.chair > 0.001) this.sit(an, open);
    const cw = this.chair, ST = this.seat;
    // ---- integrate
    const G = this.G;
    for (let c = 0; c < C; c++) {
      for (let r = 0; r <= r0; r++) { anchor(r * C + c, tmp); out.set(tmp, (r * C + c) * 3); }
      let x = an[c * 3], y = an[c * 3 + 1], z = an[c * 3 + 2];
      for (let r = r0 + 1; r < R; r++) {
        const i = r * C + c, th = this.th[c] + this.shift[c] * Math.min(1, (r - r0) / 2.5), a = this.alpha[i] + A[i], l = this.seg[i];
        const dx = Math.sin(th), dz = Math.cos(th), ds = Math.sin(a) * l, dl = this.lat[i] - this.lat[i - C];
        x += dx * ds + dz * dl; z += dz * ds - dx * dl; y -= Math.cos(a) * l;
        const k = i * 3;
        let X = x, Y = y, Z = z;
        if (cw > 0.001) { X += (ST[k] - x) * cw; Y += (ST[k + 1] - y) * cw; Z += (ST[k + 2] - z) * cw; }
        G[k] = X; G[k + 1] = Y; G[k + 2] = Z;
      }
    }
    if (parted > 0) PT.carry(G, an, L);
    for (let r = r0 + 1; r < R; r++) for (let c = 0; c < C; c++) {
      const k = (r * C + c) * 3, X = G[k], Y = G[k + 1], Z = G[k + 2];
      out[k] = ox + rx * X + ux * Y + fx * Z; out[k + 1] = oy + ry * X + uy * Y + fy * Z; out[k + 2] = oz + rz * X + uz * Y + fz * Z;
    }
    if (PT && PT.rec > 0.001) PT.reclined(anchor, out);
    return out;
  }

  /**
   * Seated on a chair: the skirt wraps both thighs like a flattened tube. Front panels lie over the lap and
   * drop at the knees, side panels run along the outside of the thighs, and the back is sat on.
   */
  sit(an, open) {
    const { R, C, r0, L, path: Q, seat: O, s } = this;
    const ra = this.rest[0].r0, rb = this.rest[0].r1, pad = this.pad;
    const li = L[0][0] > L[1][0] ? 0 : 1;
    const mid = j => (L[0][j] + L[1][j]) / 2;
    const hy = mid(1), hz = mid(2), mx = mid(0);
    const seatY = hy - ra - 0.015 * s;
    const part = this.closed ? 0 : (this.p.d.seatPart ?? 0.1) + (open || 0) * 0.5;
    const a0 = this.closed ? 0 : Math.min(Math.abs(this.th[0]), Math.abs(this.th[C - 1])) * 0.7;
    for (let c = 0; c < C; c++) {
      const th = this.th[c], sg = th >= 0 ? 1 : -1, q = L[sg > 0 ? li : 1 - li];
      // u runs from the front centre (0) over the side (0.5) to the back centre (1)
      const u0 = Math.max(0, (Math.abs(th) - a0) / (Math.PI - a0)), u1 = u0 + part * Math.max(0, 1 - u0 / 0.6);
      let n = 0; const put = (x, y, z) => { Q[n * 3] = x; Q[n * 3 + 1] = y; Q[n * 3 + 2] = z; n++; };
      const ax = an[c * 3], ay = an[c * 3 + 1], az = an[c * 3 + 2];
      put(ax, ay, az);
      // cross-section of the cloth around both thighs at t (0 hip, 1 knee): flat top, rounded corners, flat underside
      const ring = (t, u, grow) => {
        const lx = q[0] + (q[3] - q[0]) * t, ly = q[1] + (q[4] - q[1]) * t, lz = q[2] + (q[5] - q[2]) * t;
        const cx = mid(0) + (mid(3) - mid(0)) * t, cy = mid(1) + (mid(4) - mid(1)) * t, cz = mid(2) + (mid(5) - mid(2)) * t;
        const r = ra * (1.3 - 0.3 * t) + pad, half = Math.abs(lx - cx), W = half + r + grow;
        const top = Math.max(ly, cy) + r, bot = Math.min(seatY, ly - r);
        let x, y;
        if (u < 0.5) { // across the lap and down the outside
          const w = u / 0.5, flat = 0.62;
          if (w < flat) { const f = w / flat; x = f * (half + r * 0.3); y = top - (1 - f) * (1 - f) * 0.03 * s; }
          else { const f = (w - flat) / (1 - flat) * 1.5708; x = half + r * 0.3 + (W - half - r * 0.3) * Math.sin(f); y = top - (top - (ly - r * 0.3)) * (1 - Math.cos(f)); }
        } else {
          const w = (u - 0.5) / 0.5;
          if (w < 0.3) { const f = w / 0.3 * 1.5708; x = W - r * 0.5 * (1 - Math.cos(f)); y = ly - r * 0.3 + (bot - (ly - r * 0.3)) * Math.sin(f); }
          else { x = (W - r * 0.5) * (1 - (w - 0.3) / 0.7); y = bot; }
        }
        const e = Math.min(1, x / Math.max(half, 1e-3));
        return [cx + sg * x, y + (cy - ly) * (1 - e) * 0.5, cz + (lz - cz) * e];
      };
      const back = sstep(0.38, 0.68, u0);
      const W0 = Math.max(Math.abs(q[0] - mx) + ra + pad, Math.abs(ax - mx) + 0.01 * s);
      const ang = u0 * Math.PI, bx = mx + sg * W0 * Math.pow(Math.sin(ang), 0.6), depth = (0.19 * s + pad) * Math.pow(Math.max(0, -Math.cos(ang)), 0.7);
      const f1 = ring(0.15, u0 + (u1 - u0) * 0.3, 0.01 * s), f2 = ring(0.36, u0 + (u1 - u0) * 0.7, 0.015 * s);
      // never fold back behind the anchor when the body leans forward
      f1[2] = Math.max(f1[2], az + 0.03 * s); f2[2] = Math.max(f2[2], f1[2] + 0.06 * s);
      const mix = (f, x, y, z) => put(f[0] + (x - f[0]) * back, f[1] + (y - f[1]) * back, f[2] + (z - f[2]) * back);
      mix(f1, bx, hy + 0.04 * s, Math.min(az - 0.02 * s, hz - depth));
      mix(f2, bx, seatY + 0.01 * s, hz - depth * 0.8);
      for (const t of [0.56, 0.78, 0.95]) { const v = ring(t, u1, 0.02 * s); put(v[0], v[1], Math.max(v[2], Q[n * 3 - 1] + 0.02 * s)); }
      // over the knee and down
      const k = ring(1, u1, 0.025 * s), kr = rb * 1.2 + pad, front = sstep(0.62, 0.36, u1), side = 1 - Math.abs(u1 - 0.5) * 2;
      const kx = k[0] + sg * 0.015 * s * side;
      // front cloth clears the kneecap; the underside leaves from the front edge of the seat
      const kz = Math.max(Q[n * 3 - 1] - 0.1 * s * (1 - front), k[2] + kr * 1.3 * front - 0.1 * s * (1 - front)), ky = k[1] - kr * 0.7 * front;
      put(kx, ky, kz);
      const lean = Math.max(0, q[8] - q[5]) * front;
      put(kx + sg * 0.03 * s * (0.3 + side), ky - 0.3 * s, kz + lean * 0.6 + 0.03 * s);
      put(kx + sg * 0.07 * s * (0.3 + side), ky - 1.2 * s, kz + lean + 0.08 * s);
      // walk the path with the rest lengths
      let j = 0, px = Q[0], py = Q[1], pz = Q[2];
      for (let r = r0 + 1; r < R; r++) {
        const i = r * C + c; let rem = this.seg[i];
        while (j < n - 1) {
          const tx = Q[j * 3 + 3], ty = Q[j * 3 + 4], tz = Q[j * 3 + 5], d = Math.hypot(tx - px, ty - py, tz - pz);
          if (d > rem) { const f = rem / d; px += (tx - px) * f; py += (ty - py) * f; pz += (tz - pz) * f; rem = 0; break; }
          rem -= d; px = tx; py = ty; pz = tz; j++;
        }
        py -= rem;
        O[i * 3] = px; O[i * 3 + 1] = py; O[i * 3 + 2] = pz;
      }
    }
    // relax across columns
    const T = this.seatT ||= new Float32Array(O.length);
    for (let it = 0; it < 2; it++) {
      T.set(O);
      for (let r = r0 + 1; r < R; r++) for (let c = 0; c < C; c++) {
        const i = (r * C + c) * 3, a = c > 0 ? i - 3 : this.closed ? i + (C - 1) * 3 : i, b = c < C - 1 ? i + 3 : this.closed ? i - (C - 1) * 3 : i;
        for (let e = 0; e < 3; e++) O[i + e] = (T[a + e] + 2 * T[i + e] + T[b + e]) / 4;
      }
    }
  }
}
