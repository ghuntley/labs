// Adapted from games/electric-sheep/js/gfx/smooth.js.
// Rounds off the silhouettes of the cast. Each edge of the head and body is split once and the
// new point is pushed out along the curve the normals imply. Done at load, so nothing extra is downloaded.

export function smooth(d, kinds = ['head', 'body', 'chest']) {
  const { m, nv, pos, nrm, uv } = d;
  // weld vertices that share a position across uv seams
  const weld = new Int32Array(nv), seen = new Map();
  for (let i = 0; i < nv; i++) { const k = (m.pos[i * 3] * 65536 + m.pos[i * 3 + 1]) * 65536 + m.pos[i * 3 + 2]; let w = seen.get(k); if (w === undefined) seen.set(k, w = i); weld[i] = w; }

  const cap = nv * 5, P = new Float32Array(cap * 3), N = new Float32Array(cap * 3), T = new Float32Array(cap * 2);
  const BI = new Uint8Array(cap * 4), BW = new Uint8Array(cap * 4), MK = new Uint8Array(cap * 2), from = new Int32Array(cap * 2);
  P.set(pos); N.set(nrm); T.set(uv); BI.set(m.bi); BW.set(m.bw); MK.set(m.mask);
  let n = nv;
  const mids = new Map(), curve = new Map(), idx = [], parts = [];

  const bent = (a, b) => {
    let i = weld[a], j = weld[b]; if (i > j) [i, j] = [j, i];
    const k = i * 65536 + j; let c = curve.get(k); if (c) return c;
    i *= 3; j *= 3;
    const dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2], len = Math.hypot(dx, dy, dz) || 1;
    const s = (dx * nrm[i] + dy * nrm[i + 1] + dz * nrm[i + 2]) / 8, t = -(dx * nrm[j] + dy * nrm[j + 1] + dz * nrm[j + 2]) / 8;
    let ox = -(s * nrm[i] + t * nrm[j]), oy = -(s * nrm[i + 1] + t * nrm[j + 1]), oz = -(s * nrm[i + 2] + t * nrm[j + 2]);
    const o = Math.hypot(ox, oy, oz), lim = Math.min(len * 0.12, 0.008);
    if (o > lim) { ox *= lim / o; oy *= lim / o; oz *= lim / o; }
    c = [ox, oy, oz]; curve.set(k, c); return c;
  };
  const mid = (a, b) => {
    if (a > b) [a, b] = [b, a];
    const k = a * 65536 + b; let v = mids.get(k); if (v !== undefined) return v;
    v = n++; mids.set(k, v); from[v * 2] = a; from[v * 2 + 1] = b;
    const c = bent(a, b);
    let l = 0; for (let q = 0; q < 3; q++) { P[v * 3 + q] = (pos[a * 3 + q] + pos[b * 3 + q]) / 2 + c[q]; l += (N[v * 3 + q] = nrm[a * 3 + q] + nrm[b * 3 + q]) ** 2; }
    l = Math.sqrt(l) || 1; for (let q = 0; q < 3; q++) N[v * 3 + q] /= l;
    for (let q = 0; q < 2; q++) { T[v * 2 + q] = (uv[a * 2 + q] + uv[b * 2 + q]) / 2; MK[v * 2 + q] = (m.mask[a * 2 + q] + m.mask[b * 2 + q] + 1) >> 1; }
    const acc = new Map();
    for (const s of [a, b]) for (let q = 0; q < 4; q++) { const w = m.bw[s * 4 + q]; if (w) acc.set(m.bi[s * 4 + q], (acc.get(m.bi[s * 4 + q]) || 0) + w); }
    const top = [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0) || 1;
    top.forEach(([bi, w], q) => { BI[v * 4 + q] = bi; BW[v * 4 + q] = Math.round(w / sum * 255); });
    return v;
  };

  for (const [k, s, c] of m.parts) {
    const st = idx.length;
    for (let i = s; i < s + c; i += 3) {
      const a = m.idx[i], b = m.idx[i + 1], e = m.idx[i + 2];
      if (!kinds.includes(k)) { idx.push(a, b, e); continue; }
      const ab = mid(a, b), be = mid(b, e), ea = mid(e, a);
      idx.push(a, ab, ea, ab, b, be, ea, be, e, ab, be, ea);
    }
    parts.push([k, st, idx.length - st]);
  }

  // carry each expression over to the new points
  const kids = new Map();
  for (let v = nv; v < n; v++) for (const p of [from[v * 2], from[v * 2 + 1]]) { let l = kids.get(p); if (!l) kids.set(p, l = []); l.push(v); }
  const mi = [], md = [], mn = [], shape = {};
  for (const [name, s, c] of m.shapes) {
    const st = mi.length, add = new Map();
    for (let j = s; j < s + c; j++) {
      const v = m.mi[j]; mi.push(v);
      for (let q = 0; q < 3; q++) { md.push(m.md[j * 3 + q]); mn.push(m.mn[j * 3 + q]); }
      for (const w of kids.get(v) || []) {
        let e = add.get(w); if (!e) add.set(w, e = [0, 0, 0, 0, 0, 0]);
        for (let q = 0; q < 3; q++) { e[q] += m.md[j * 3 + q] / 2; e[q + 3] += m.mn[j * 3 + q] / 2; }
      }
    }
    for (const [w, e] of add) { mi.push(w); md.push(e[0], e[1], e[2]); mn.push(e[3], e[4], e[5]); }
    shape[name] = [st, mi.length - st];
  }
  return { ...d, nv: n, pos: P.slice(0, n * 3), nrm: N.slice(0, n * 3), uv: T.slice(0, n * 2), shape,
    m: { ...m, parts, idx: n > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), bi: BI.slice(0, n * 4), bw: BW.slice(0, n * 4), mask: MK.slice(0, n * 2),
      mi: Uint32Array.from(mi), md: Float32Array.from(md), mn: Float32Array.from(mn) } };
}

// Finds where the lids cross each eyeball, in units of the eye's radius.
// Returns [{ up: [a,b,c], dn: [a,b,c], x0, x1 }] with y = a + b*x + c*x*x.
export function lids(d) {
  const { m, pos } = d, head = m.parts.find(p => p[0] === 'head');
  return m.eyes.map(e => {
    const r = e[3], W = 48, H = 32, X = 1.2, Y = 0.8, vis = new Uint8Array(W * H);
    const sx = i => (i + 0.5) / W * 2 * X - X, sy = j => (j + 0.5) / H * 2 * Y - Y;
    const ball = (x, y) => { const q = 1 - x * x - y * y; return q > 0 ? Math.sqrt(q) : -9; };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) vis[j * W + i] = ball(sx(i), sy(j)) > 0 ? 1 : 0;
    const near = [];
    const q = v => [(pos[v * 3] - e[0]) / r, (pos[v * 3 + 1] - e[1]) / r, (pos[v * 3 + 2] - e[2]) / r];
    for (let t = head[1]; t < head[1] + head[2]; t += 3) {
      const v0 = m.idx[t] * 3; if (Math.abs(pos[v0] - e[0]) > r * 2.5 || Math.abs(pos[v0 + 1] - e[1]) > r * 2.5) continue;
      const [a, b, c] = [q(m.idx[t]), q(m.idx[t + 1]), q(m.idx[t + 2])];
      if (a[2] < 0 && b[2] < 0 && c[2] < 0) continue;
      near.push(m.idx[t], m.idx[t + 1], m.idx[t + 2]);
      const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-9) continue;
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0], c[0]) + X) / (2 * X) * W)), i1 = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0], c[0]) + X) / (2 * X) * W));
      const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1], c[1]) + Y) / (2 * Y) * H)), j1 = Math.min(H - 1, Math.ceil((Math.max(a[1], b[1], c[1]) + Y) / (2 * Y) * H));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!vis[j * W + i]) continue;
        const x = sx(i), y = sy(j), w0 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, w1 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, w2 = 1 - w0 - w1;
        if (w0 >= 0 && w1 >= 0 && w2 >= 0 && w0 * a[2] + w1 * b[2] + w2 * c[2] > ball(x, y)) vis[j * W + i] = 0;
      }
    }
    const cols = [];
    for (let i = 0; i < W; i++) { let lo = -1, hi = -1; for (let j = 0; j < H; j++) if (vis[j * W + i]) { if (lo < 0) lo = j; hi = j; } if (lo >= 0 && hi > lo) cols.push([sx(i), sy(hi) + Y / H, sy(lo) - Y / H]); }
    if (cols.length < 8) return { up: [0.22, 0, -0.4], dn: [-0.25, 0, 0.35], x0: -0.75, x1: 0.75, near };
    const fit = k => {
      const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      for (const c of cols) { const f = [1, c[0], c[0] * c[0]]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += f[i] * f[j]; A[i][3] += f[i] * c[k]; } }
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const s = A[j][i] / A[i][i]; for (let l = i; l < 4; l++) A[j][l] -= s * A[i][l]; }
      const o = [0, 0, 0]; for (let i = 2; i >= 0; i--) { let s = A[i][3]; for (let j = i + 1; j < 3; j++) s -= A[i][j] * o[j]; o[i] = s / A[i][i]; }
      return o;
    };
    return { up: fit(1), dn: fit(2), x0: cols[0][0] - X / W, x1: cols[cols.length - 1][0] + X / W, near };
  });
}

// Grows a fringe of lashes along the upper lid for cast members modelled without any.
// Each root borrows the skinning and expressions of the nearest point on the lid.
export function lashes(d) {
  const { m, nv, pos, nrm, uv } = d;
  const hair = m.parts.find(p => p[0] === 'hair');
  const e0 = m.eyes[0];
  if (hair) for (let t = hair[1]; t < hair[1] + hair[2]; t++) { const v = m.idx[t] * 3; if (Math.hypot(pos[v] - e0[0], pos[v + 1] - e0[1], pos[v + 2] - e0[2]) < e0[3] * 1.5 && pos[v + 2] > e0[2] + e0[3] * 0.5) return d; }
  const S = 12, add = 2 * (S + 1) * 2, n = nv + add;
  const grow = (a, k) => { const o = new a.constructor(n * k); o.set(a); return o; };
  const P = grow(pos, 3), N = grow(nrm, 3), T = grow(uv, 2), BI = grow(m.bi, 4), BW = grow(m.bw, 4), MK = grow(m.mask, 2);
  const src = new Map(), idx = []; let v = nv;
  const fem = m.sex === 'f';
  d.lids.forEach((L, s) => {
    const e = m.eyes[s], r = e[3], out = Math.sign(e[0]) || 1, base = v;
    const cand = [...new Set(L.near)].filter(c => (pos[c * 3 + 2] - e[2]) / r > 0.3);
    for (let i = 0; i <= S; i++) {
      const u = i / S, x = L.x0 + (L.x1 - L.x0) * (0.08 + 0.9 * (out > 0 ? u : 1 - u));
      const y = L.up[0] + L.up[1] * x + L.up[2] * x * x - 0.01, z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y)) + 0.08;
      let best = cand[0], bd = 1e9;
      for (const c of cand) { const dd = Math.hypot((pos[c * 3] - e[0]) / r - x, ((pos[c * 3 + 1] - e[1]) / r - y - 0.08) * 1.5, ((pos[c * 3 + 2] - e[2]) / r - z) * 0.5); if (dd < bd) { bd = dd; best = c; } }
      const len = (fem ? 0.5 : 0.36) * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.1)));
      for (let k = 0; k < 2; k++, v++) {
        P.set([e[0] + (x + k * x * len * 0.5) * r, e[1] + (y + k * len * 0.5) * r, e[2] + (z + k * len) * r], v * 3);
        N.set([0, 0.6, 0.8], v * 3); T.set([u, k], v * 2);
        for (let q = 0; q < 4; q++) { BI[v * 4 + q] = m.bi[best * 4 + q]; BW[v * 4 + q] = m.bw[best * 4 + q]; }
        MK[v * 2 + 1] = 255;
        if (!src.has(best)) src.set(best, []); src.get(best).push(v);
      }
      if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  });
  const mi = [], md = [], mn = [], shape = {};
  for (const [name, [s, c]] of Object.entries(d.shape)) {
    const st = mi.length;
    const put = (w, j) => { mi.push(w); const fold = w >= nv && name === 'blink' && T[w * 2 + 1] > 0 ? -2.2 * (P[w * 3 + 1] - P[w * 3 - 2]) * 400000 : 0; md.push(m.md[j * 3], m.md[j * 3 + 1] + fold, m.md[j * 3 + 2]); mn.push(w < nv ? m.mn[j * 3] : 0, w < nv ? m.mn[j * 3 + 1] : 0, w < nv ? m.mn[j * 3 + 2] : 0); };
    for (let j = s; j < s + c; j++) { put(m.mi[j], j); for (const w of src.get(m.mi[j]) || []) put(w, j); }
    shape[name] = [st, mi.length - st];
  }
  const I = new (n > 65535 ? Uint32Array : Uint16Array)(m.idx.length + idx.length); I.set(m.idx); I.set(idx, m.idx.length);
  return { ...d, nv: n, pos: P, nrm: N, uv: T, shape, m: { ...m, parts: [...m.parts, ['lash', m.idx.length, idx.length]], idx: I, bi: BI, bw: BW, mask: MK, mi: Uint32Array.from(mi), md: Float32Array.from(md), mn: Float32Array.from(mn) } };
}

// Closes the right hand around a grip. The rig has no finger bones, so the fingers past the
// knuckles are wound round a cylinder lying across the palm.
// Returns the hand's frame in rest space (f along the fingers, n out of the palm, w toward the thumb),
// the centre of the grip relative to the wrist, and offsets for the vertices that move.
export function grip(d, bone = 13) {
  const { m, nv, pos, nrm } = d, o = m.rest[bone];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const hand = [], c = [0, 0, 0];
  for (let v = 0; v < nv; v++) {
    let k = 0; for (let q = 0; q < 4; q++) if (m.bi[v * 4 + q] === bone) k += m.bw[v * 4 + q];
    if (k < 128) continue;
    const p = [pos[v * 3] - o[0], pos[v * 3 + 1] - o[1], pos[v * 3 + 2] - o[2]];
    hand.push([v, p]); for (let i = 0; i < 3; i++) c[i] += p[i];
  }
  const f = unit(c);
  // every avatar shares one bind pose, palms turned in and down
  const n0 = [0.9, -0.42, 0.05], k0 = dot(n0, f), n = unit(n0.map((x, i) => x - f[i] * k0)), w = cross(f, n);
  let L = 0; for (const [, p] of hand) L = Math.max(L, dot(p, f));
  const s0 = L * 0.5, R = 0.03, idx = [], dp = [], dn = [];
  for (const [v, p] of hand) {
    const s = dot(p, f) - s0; if (s <= 0) continue;
    const h = dot(p, n), t = dot(p, w), a = Math.min(s / R, 3.6), r = Math.max(R - h, 0.012), ca = Math.cos(a), sa = Math.sin(a);
    const s2 = s0 + r * sa, h2 = R - r * ca;
    idx.push(v);
    for (let i = 0; i < 3; i++) dp.push(f[i] * s2 + n[i] * h2 + w[i] * t - p[i]);
    const q = [nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]], qs = dot(q, f), qh = dot(q, n), qt = dot(q, w);
    for (let i = 0; i < 3; i++) dn.push(f[i] * (qs * ca - qh * sa) + n[i] * (qs * sa + qh * ca) + w[i] * qt - q[i]);
  }
  return { f, n, w, at: f.map((x, i) => x * s0 + n[i] * R), idx: Uint32Array.from(idx), dp: Float32Array.from(dp), dn: Float32Array.from(dn) };
}
