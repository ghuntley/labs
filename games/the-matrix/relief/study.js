// Runs geometry analysis for one placed mesh against the rest of the set. Pure; runs in a worker
// or on the main thread.
import { analyze, NOCUT } from './geom.js';
import { Space } from './space.js';
import { TUNE } from './tuning.js';

// Frame of a column-major matrix: scale, rotation and translation.
export function frameFrom(e) {
  const s = [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])];
  if (!(s[0] > 1e-9 && s[1] > 1e-9 && s[2] > 1e-9)) return null;
  const R = [e[0] / s[0], e[1] / s[0], e[2] / s[0], e[4] / s[1], e[5] / s[1], e[6] / s[1], e[8] / s[2], e[9] / s[2], e[10] / s[2]];
  return { s, R, t: [e[12], e[13], e[14]], size: Math.cbrt(s[0] * s[1] * s[2]) };
}

export function occupyWith(space, P, I, e, owner) {
  const w = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; w[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; w[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; w[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
  space.add(w, I, owner);
}
export const makeSpace = box => new Space(1, box);

/**
 * Analyses local-space positions P0 and normals N0 placed by frame F.
 * o: {cut, depth, space, floor}
 */
export function studyArrays(P0, N0, I, F, o) {
  const P = new Float32Array(P0.length), s = F.s;
  for (let i = 0; i < P.length; i += 3) { P[i] = P0[i] * s[0]; P[i + 1] = P0[i + 1] * s[1]; P[i + 2] = P0[i + 2] * s[2]; }
  let N = null;
  if (N0) {
    N = new Float32Array(N0.length);
    for (let i = 0; i < N.length; i += 3) { const x = N0[i] / s[0], y = N0[i + 1] / s[1], z = N0[i + 2] / s[2], l = Math.sqrt(x * x + y * y + z * z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; }
  }
  const R = F.R, t = F.t, S = o.space;
  const opt = { cut: !!o.cut, depth: o.depth || 0.015, up: [R[1], R[4], R[7]], bevelCut: TUNE.bevelCut, reach: Math.max(0.3, (o.depth || 0) * 8) };
  if (S) {
    const X = (x, y, z) => R[0] * x + R[3] * y + R[6] * z, Y = (x, y, z) => R[1] * x + R[4] * y + R[7] * z, Z = (x, y, z) => R[2] * x + R[5] * y + R[8] * z;
    if (o.floor) opt.floor = (x, y, z) => S.floor(X(x, y, z) + t[0], Y(x, y, z) + t[1], Z(x, y, z) + t[2]) - t[1];
    if (o.cut) {
      let tests = 0, probes = 0; const d = opt.depth, r = Math.max(0.03, d * 2.5);
      opt.blocked = (ax, ay, az, bx, by, bz, ux, uy, uz, vx, vy, vz) => ++tests > TUNE.maxContactTests ||
        S.touches(X(ax, ay, az) + t[0], Y(ax, ay, az) + t[1], Z(ax, ay, az) + t[2], X(bx, by, bz) + t[0], Y(bx, by, bz) + t[1], Z(bx, by, bz) + t[2],
          X(ux, uy, uz), Y(ux, uy, uz), Z(ux, uy, uz), X(vx, vy, vz), Y(vx, vy, vz), Z(vx, vy, vz), d);
      // Curved surfaces: sample contacts on a coarse lattice so dense meshes stay cheap.
      const memo = new Map(), cell = Math.max(0.12, d * 6);
      opt.blockedAt = (x, y, z, nx, ny, nz, k, m) => {
        const wx = X(x, y, z) + t[0], wy = Y(x, y, z) + t[1], wz = Z(x, y, z) + t[2];
        const key = ((Math.round(wx / cell) & 1023) * 1048576 + (Math.round(wy / cell) & 1023) * 1024 + (Math.round(wz / cell) & 1023)) * 2 + (m ? 1 : 0);
        let hit = memo.get(key); if (hit !== undefined) return hit;
        if (++probes > 1200) return true;
        const a = X(nx, ny, nz), b = Y(nx, ny, nz), c = Z(nx, ny, nz), e = 0.001;
        hit = S.any(wx + a * e, wy + b * e, wz + c * e, a, b, c, r);
        if (!hit && m) {
          const p = X(m[0], m[1], m[2]), q = Y(m[0], m[1], m[2]), w = Z(m[0], m[1], m[2]);
          hit = S.any(wx - a * r * 0.5 + p * e, wy - b * r * 0.5 + q * e, wz - c * r * 0.5 + w * e, p, q, w, r) ||
            S.any(wx + a * r * 0.5 + p * r * 0.5, wy + b * r * 0.5 + q * r * 0.5, wz + c * r * 0.5 + w * r * 0.5, -p, -q, -w, r);
        }
        memo.set(key, hit); return hit;
      };
    }
  }
  return analyze(P, N, I, opt);
}

// One job: {P, N, I, F, others: [F], many, cut, depth}. Shared geometry is cut only where every
// placement checked allows it.
export function runJob(j, space) {
  const r = studyArrays(j.P, j.N, j.I, j.F, { cut: j.cut, depth: j.depth, space, floor: !j.many });
  if (!r) return null;
  let cut = !!j.cut && (r.stats.cut > 0 || r.stats.curvedCut > 0);
  if (cut && space) for (const F of j.others || []) {
    const q = studyArrays(j.P, j.N, j.I, F, { cut: true, depth: j.depth, space, floor: false });
    if (!q || q.count !== r.count) { cut = false; break; }
    if (r.S && q.S) for (let i = 0; i < r.S.length; i++) if (q.S[i] > 8) r.S[i] = NOCUT;
    if (r.K2) for (let i = 1; i < r.K2.length; i += 2) r.K2[i] = q.K2 ? Math.min(r.K2[i], q.K2[i]) : 0;
  }
  r.cut = cut;
  if (!cut) { r.S = r.K = r.K2 = null; }
  return r;
}
