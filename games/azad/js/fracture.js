// How a destroyed piece comes apart: its own mesh is cut into chunks along the
// planes between scattered seeds, the cut faces are closed, and each chunk is
// thrown, tumbles, bounces and settles. Pure arithmetic, so it can be tested.

function lcg(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

/**
 * Cuts a mesh into about `count` chunks.
 * mesh: { P, N, C, X, I } positions, normals, colour+occlusion, surface, indices.
 * Returns unrolled triangles with a chunk index per vertex (`K`, and `cut` 1 on
 * the faces the cut exposed) and chunks [{ c: [x,y,z], r, area, col, srf }].
 */
export function fracture({ P, N, C, X, I }, count = 14, seed = 1) {
  const rnd = lcg(seed * 2654435761), nt = I.length / 3;
  const cen = new Float32Array(nt * 3), area = new Float32Array(nt);
  let total = 0;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    area[t] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; total += area[t];
    for (let k = 0; k < 3; k++) cen[t * 3 + k] = (P[a + k] + P[b + k] + P[c + k]) / 3;
  }
  // The separate parts the model was built from.
  const nv0 = P.length / 3, up = new Int32Array(nv0).map((_, i) => i), weld = new Map();
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < nv0; i++) { const k = `${Math.round(P[i * 3] * 2000)},${Math.round(P[i * 3 + 1] * 2000)},${Math.round(P[i * 3 + 2] * 2000)}`, o = weld.get(k); if (o === undefined) weld.set(k, i); else up[i] = o; }
  for (let t = 0; t < nt; t++) { const a = find(I[t * 3]); up[find(I[t * 3 + 1])] = a; up[find(I[t * 3 + 2])] = a; }
  const parts = new Map(), partOf = new Int32Array(nt);
  for (let t = 0; t < nt; t++) {
    const r = partOf[t] = find(I[t * 3]); let q = parts.get(r);
    if (!q) parts.set(r, q = { a: 0, c: [0, 0, 0], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
    q.a += area[t];
    for (let k = 0; k < 3; k++) { q.c[k] += cen[t * 3 + k] * area[t]; for (let j = 0; j < 3; j++) { const v = P[I[t * 3 + j] * 3 + k]; if (v < q.lo[k]) q.lo[k] = v; if (v > q.hi[k]) q.hi[k] = v; } }
  }
  // Seeds: candidates drawn by area, each the farthest of a few tries from those
  // already placed, so that chunks differ in size without slivers.
  const cum = new Float32Array(nt); let acc = 0;
  for (let t = 0; t < nt; t++) cum[t] = acc += area[t];
  const draw = () => { const x = rnd() * total; let lo = 0, hi = nt - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; } return lo; };
  const S = [];
  for (let i = 0; i < count; i++) {
    let best = draw(), bd = -1;
    for (let k = 0; k < 4 && S.length; k++) {
      const t = k ? draw() : best; let d = Infinity;
      for (const s of S) d = Math.min(d, (s[0] - cen[t * 3]) ** 2 + (s[1] - cen[t * 3 + 1]) ** 2 + (s[2] - cen[t * 3 + 2]) ** 2);
      if (d > bd) { bd = d; best = t; }
    }
    // a little inside the surface, so that cuts cross the body
    const v = I[best * 3] * 3;
    S.push([cen[best * 3] - N[v] * 0.06, cen[best * 3 + 1] - N[v + 1] * 0.06, cen[best * 3 + 2] - N[v + 2] * 0.06 + i * 1e-4]);
  }
  const near = (x, y, z) => { let b = 0, bd = Infinity; for (let i = 0; i < S.length; i++) { const s = S[i], d = (s[0] - x) ** 2 + (s[1] - y) ** 2 + (s[2] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  // planes[i][j]: side(p) < 0 belongs to i
  const planes = S.map(a => S.map(b => { const n = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) n[k] /= l; return [n[0], n[1], n[2], (n[0] * (a[0] + b[0]) + n[1] * (a[1] + b[1]) + n[2] * (a[2] + b[2])) / 2]; }));

  const out = S.map(() => ({ v: [], cuts: new Map() }));
  const vert = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], C[i * 4], C[i * 4 + 1], C[i * 4 + 2], C[i * 4 + 3], X[i * 4], X[i * 4 + 1], X[i * 4 + 2], X[i * 4 + 3], -1];
  const emit = (o, a, b, c) => { for (const v of [a, b, c]) for (let k = 0; k < 14; k++) o.v.push(v[k]); };
  const keep = (o, t) => { for (let j = 0; j < 3; j++) { const i = I[t * 3 + j]; o.v.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], C[i * 4], C[i * 4 + 1], C[i * 4 + 2], C[i * 4 + 3], X[i * 4], X[i * 4 + 1], X[i * 4 + 2], X[i * 4 + 3]); } };

  // Small parts come away whole; only the large ones are cut.
  const reach = Math.sqrt(total / count) * 0.75;
  for (const q of parts.values()) q.whole = Math.hypot(q.hi[0] - q.lo[0], q.hi[1] - q.lo[1], q.hi[2] - q.lo[2]) < reach && q.a > 0 ? near(q.c[0] / q.a, q.c[1] / q.a, q.c[2] / q.a) : -1;

  for (let t = 0; t < nt; t++) {
    if (area[t] < 1e-9) continue;
    const whole = parts.get(partOf[t]).whole;
    if (whole >= 0) { keep(out[whole], t); continue; }
    const ia = I[t * 3], ib = I[t * 3 + 1], ic = I[t * 3 + 2];
    const home = near(cen[t * 3], cen[t * 3 + 1], cen[t * 3 + 2]), cand = [home];
    for (let j = 0; j < S.length; j++) {
      if (j === home) continue; const p = planes[home][j];
      for (let q = 0; q < 3; q++) { const v = I[t * 3 + q] * 3; if (p[0] * P[v] + p[1] * P[v + 1] + p[2] * P[v + 2] > p[3]) { cand.push(j); break; } }
    }
    if (cand.length === 1) { keep(out[home], t); continue; }
    const tri = [vert(ia), vert(ib), vert(ic)];
    for (const i of cand) {
      let poly = tri.map(v => { const w = v.slice(); w[14] = -1; return w; });
      for (const j of cand) {
        if (j === i || poly.length < 3) continue;
        const p = planes[i][j], next = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k], b = poly[(k + 1) % poly.length];
          const da = p[0] * a[0] + p[1] * a[1] + p[2] * a[2] - p[3], db = p[0] * b[0] + p[1] * b[1] + p[2] * b[2] - p[3];
          if (da <= 0) next.push(a);
          if ((da <= 0) !== (db <= 0)) {
            const u = da / (da - db), m = a.map((x, q) => x + (b[q] - x) * u);
            m[14] = da <= 0 ? j : a[14]; // the edge leaving m runs along this plane
            next.push(m);
          }
        }
        poly = next;
      }
      if (poly.length < 3) continue;
      const o = out[i];
      for (let k = 1; k < poly.length - 1; k++) emit(o, poly[0], poly[k], poly[k + 1]);
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], j = a[14]; if (j < 0) continue;
        const key = j * nv0 + partOf[t];
        if (!o.cuts.has(key)) o.cuts.set(key, []);
        o.cuts.get(key).push([a, poly[(k + 1) % poly.length]]);
      }
    }
  }

  const chunks = [], data = [], ids = [], cut = [];
  out.forEach((o, i) => {
    const n = o.v.length / 14; if (!n) return;
    const c = [0, 0, 0], col = [0, 0, 0], srf = [0, 0, 0, 0]; let A = 0;
    for (let t = 0; t < n; t += 3) {
      const a = t * 14, b = a + 14, d = a + 28, v = o.v;
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[d] - v[a], wy = v[d + 1] - v[a + 1], wz = v[d + 2] - v[a + 2];
      const w = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2 + 1e-9; A += w;
      for (let k = 0; k < 3; k++) { c[k] += ((v[a + k] + v[b + k] + v[d + k]) / 3) * w; col[k] += v[a + 6 + k] * w; }
      for (let k = 0; k < 4; k++) srf[k] += v[a + 10 + k] * w;
    }
    for (let k = 0; k < 3; k++) { c[k] /= A; col[k] /= A; }
    for (let k = 0; k < 4; k++) srf[k] /= A;
    let r = 0, r2 = 0; for (let t = 0; t < n; t++) { const d = Math.hypot(o.v[t * 14] - c[0], o.v[t * 14 + 1] - c[1], o.v[t * 14 + 2] - c[2]); r = Math.max(r, d); r2 += d * d; }
    const id = chunks.length;
    // the outermost points in a spread of directions, for resting on the floor
    const hull = [];
    for (const d of DIRS) { let b = 0, bd = -1e9; for (let t = 0; t < n; t++) { const s = o.v[t * 14] * d[0] + o.v[t * 14 + 1] * d[1] + o.v[t * 14 + 2] * d[2]; if (s > bd) { bd = s; b = t * 14; } } if (!hull.includes(b)) hull.push(b); }
    chunks.push({ c, r, core: Math.sqrt(r2 / n), area: A, col, srf, hull: hull.map(b => [o.v[b] - c[0], o.v[b + 1] - c[1], o.v[b + 2] - c[2]]) });
    for (let k = 0; k < o.v.length; k++) data.push(o.v[k]);
    for (let t = 0; t < n; t++) { ids.push(id); cut.push(0); }
    // Close each opening the cut left with a fan from its middle.
    for (const [key, segs] of o.cuts) {
      const p = planes[i][Math.floor(key / nv0)];
      for (const loop of loops(segs)) {
        const m = [0, 0, 0], gap = [0, 0, 0]; let L = 0;
        for (const [a, b] of loop) { const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + 1e-9; L += l; for (let k = 0; k < 3; k++) { m[k] += ((a[k] + b[k]) / 2) * l; gap[k] += b[k] - a[k]; } }
        for (let k = 0; k < 3; k++) m[k] /= L;
        // Where the outline stops at another cut, close it through the middle of the chunk's side.
        if (Math.hypot(...gap) > L * 0.05) {
          const s = S[i], d = p[0] * s[0] + p[1] * s[1] + p[2] * s[2] - p[3];
          const q = [s[0] - p[0] * d, s[1] - p[1] * d, s[2] - p[2] * d];
          for (let k = 0; k < 3; k++) m[k] += (q[k] - m[k]) * 0.5;
        }
        // Deeply hollow outlines are left open; the inside of the shell shows instead.
        let wrong = 0;
        for (const [a, b] of loop) { const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = m[0] - b[0], vy = m[1] - b[1], vz = m[2] - b[2]; if ((uy * vz - uz * vy) * p[0] + (uz * vx - ux * vz) * p[1] + (ux * vy - uy * vx) * p[2] < 0) wrong += Math.hypot(ux, uy, uz); }
        if (wrong > L * 0.2) continue;
        for (const [a, b] of loop) {
          // the broken inside is rougher and darker than the skin
          const f = (q, occ) => { data.push(q[0], q[1], q[2], p[0], p[1], p[2], a[6] * 0.4, a[7] * 0.4, a[8] * 0.4, occ, 0.9, a[11] * 0.3, a[12] * 0.3, 0); ids.push(id); cut.push(occ < 0.5 ? 2 : 1); };
          f(b, 0.8); f(a, 0.8); f(m, 0.4);
        }
      }
    }
  });
  const nv = ids.length, res = { P: new Float32Array(nv * 3), N: new Float32Array(nv * 3), C: new Float32Array(nv * 4), X: new Float32Array(nv * 4), K: new Float32Array(nv * 2), chunks };
  for (let i = 0; i < nv; i++) {
    const o = i * 14;
    for (let k = 0; k < 3; k++) { res.P[i * 3 + k] = data[o + k]; res.N[i * 3 + k] = data[o + 3 + k]; }
    for (let k = 0; k < 4; k++) { res.C[i * 4 + k] = data[o + 6 + k]; res.X[i * 4 + k] = data[o + 10 + k]; }
    res.K[i * 2] = ids[i]; res.K[i * 2 + 1] = cut[i];
  }
  return res;
}

const DIRS = [];
for (let i = 0; i < 14; i++) { const y = 1 - (2 * (i + 0.5)) / 14, r = Math.sqrt(1 - y * y), a = i * 2.39996; DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
DIRS.push([0, -1, 0], [0, 1, 0]);

// Groups cut segments that touch end to end.
function loops(segs) {
  const key = v => `${Math.round(v[0] * 500)},${Math.round(v[1] * 500)},${Math.round(v[2] * 500)}`;
  const up = segs.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map();
  segs.forEach((s, i) => { for (const v of s) { const k = key(v), o = at.get(k); if (o === undefined) at.set(k, i); else up[find(i)] = find(o); } });
  const g = new Map(); segs.forEach((s, i) => { const r = find(i); if (!g.has(r)) g.set(r, []); g.get(r).push(s); });
  return [...g.values()].filter(l => l.length > 1);
}

// ---------------------------------------------------------------- tumbling
const qmul = (a, b, o) => { const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; };

/**
 * Throws chunks from `at` (the piece's foot, in metres).
 * chunks: [{ c, r, core }] in model units; yaw and scale place the model.
 * o: { dir: [x,z] of the blow or null, lift, power, life, rnd }
 */
export function scatter(chunks, at, yaw, scale, { dir = null, lift = 1, power = 3, life = 2, rnd = Math.random } = {}) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw), q0 = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  let top = 0.1; for (const k of chunks) top = Math.max(top, k.c[1] * scale);
  const R = a => (rnd() - 0.5) * 2 * a;
  return chunks.map(k => {
    const x = (k.c[0] * cs + k.c[2] * sn) * scale, y = k.c[1] * scale, z = (-k.c[0] * sn + k.c[2] * cs) * scale;
    let ox = x + R(0.15), oz = z + R(0.15); const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l;
    const h = y / top, heavy = Math.min(1.4, Math.max(0.55, 0.28 / Math.max(0.08, k.core * scale)));
    const sp = power * (0.35 + rnd() * 0.65) * heavy * (0.45 + 0.75 * h);
    let vx = ox * sp * 0.6, vz = oz * sp * 0.6;
    if (dir) { const f = sp * (0.5 + rnd() * 0.7); vx = vx * 0.7 + dir[0] * f; vz = vz * 0.7 + dir[1] * f; }
    const spin = (3 + rnd() * 7) * heavy;
    // tumble away from the middle, with some disorder
    const ax = oz + R(0.6), ay = R(0.7), az = -ox + R(0.6), al = Math.hypot(ax, ay, az) || 1;
    return { x: at[0] + x, y: at[1] + y, z: at[2] + z, vx, vy: power * lift * (0.25 + rnd() * 0.6) * (0.5 + 0.7 * h) * heavy, vz,
      q: q0.slice(), w: [(ax / al) * spin, (ay / al) * spin, (az / al) * spin], hull: k.hull, k: scale, rest: Math.max(0.02, k.core * scale * 0.5), c: k.c,
      t: 0, life: life * (0.8 + rnd() * 0.4), s: 1, still: false, hits: 0 };
  });
}

const dq = [0, 0, 0, 1];
/** How far below its middle a chunk now reaches. */
export function drop(b) {
  if (!b.hull) return b.rest;
  const [x, y, z, w] = b.q, m0 = 2 * (x * y + w * z), m1 = 1 - 2 * (x * x + z * z), m2 = 2 * (y * z - w * x);
  let lo = 0; for (const h of b.hull) { const v = m0 * h[0] + m1 * h[1] + m2 * h[2]; if (v < lo) lo = v; }
  return Math.max(0.01, -lo * b.k * 0.85);
}
/** Advances one chunk. `ground(x, z)` is the height of the floor. Returns the speed of any hard landing. */
export function tumble(b, dt, ground, { g = 13, bounce = 0.32, sink = 0.5 } = {}) {
  b.t += dt;
  const left = b.life - b.t; b.s = left >= sink ? 1 : Math.max(0, left / sink);
  if (b.still || dt <= 0) return 0;
  let hit = 0;
  b.vy -= g * dt;
  const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
  if (ground(nx, nz) > b.y + 0.05) { b.vx *= -0.3; b.vz *= -0.3; } // a terrace wall turns it back
  else { b.x = nx; b.z = nz; }
  b.y += b.vy * dt;
  const w = Math.hypot(b.w[0], b.w[1], b.w[2]);
  if (w > 1e-4) {
    const a = (w * dt) / 2, s = Math.sin(a) / w; dq[0] = b.w[0] * s; dq[1] = b.w[1] * s; dq[2] = b.w[2] * s; dq[3] = Math.cos(a);
    qmul(dq, b.q, b.q); const l = Math.hypot(b.q[0], b.q[1], b.q[2], b.q[3]); for (let k = 0; k < 4; k++) b.q[k] /= l;
  }
  const floor = ground(b.x, b.z) + drop(b);
  if (b.y < floor) {
    b.y = floor;
    if (b.vy < 0) {
      const v = -b.vy; if (v > 2) hit = v;
      b.hits++;
      b.vy = v > 1.6 && b.hits < 5 ? v * bounce : 0;
      b.vx *= 0.55; b.vz *= 0.55;
      for (let k = 0; k < 3; k++) b.w[k] *= 0.5;
      if (b.vy === 0) { b.vx = b.vz = 0; b.w[0] = b.w[1] = b.w[2] = 0; b.still = true; }
    }
  }
  return hit;
}
