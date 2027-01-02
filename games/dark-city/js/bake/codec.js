// Decodes the files written by tests/dark-city/bake/pack.py. Free of three.js so that it runs in Node.

export const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

// Undoes differences along x and interleaves planar channels.
export function undelta(src, nx, C, N) {
  const out = new Uint8Array(N * C);
  for (let c = 0; c < C; c++) {
    let acc = 0; const o = c * N;
    for (let i = 0; i < N; i++) { acc = i % nx ? (acc + src[o + i]) & 255 : src[o + i]; out[i * C + c] = acc; }
  }
  return out;
}
const SQ = new Float32Array(256).map((_, i) => (i / 255) ** 2);

// Trilinear upsampling of a halved grid.
export function upsample(h, C, n) {
  const [nx, ny, nz] = n, hx = (nx + 1) >> 1, hy = (ny + 1) >> 1, hz = (nz + 1) >> 1, out = new Float32Array(nx * ny * nz * C);
  const at = (i, m) => { const f = Math.min(m - 1, Math.max(0, (i + 0.5) / 2 - 0.5)), a = Math.floor(f); return [a, Math.min(m - 1, a + 1), f - a]; };
  const X = Array.from({ length: nx }, (_, i) => at(i, hx));
  let o = 0;
  for (let z = 0; z < nz; z++) { const [z0, z1, fz] = at(z, hz);
    for (let y = 0; y < ny; y++) { const [y0, y1, fy] = at(y, hy);
      for (let x = 0; x < nx; x++, o += C) { const [x0, x1, fx] = X[x];
        for (let c = 0; c < C; c++) {
          const g = (a, b, d) => h[((d * hy + b) * hx + a) * C + c];
          const p = (g(x0, y0, z0) * (1 - fx) + g(x1, y0, z0) * fx) * (1 - fy) + (g(x0, y1, z0) * (1 - fx) + g(x1, y1, z0) * fx) * fy;
          const q = (g(x0, y0, z1) * (1 - fx) + g(x1, y0, z1) * fx) * (1 - fy) + (g(x0, y1, z1) * (1 - fx) + g(x1, y1, z1) * fx) * fy;
          out[o + c] = p * (1 - fz) + q * fz;
        } } } }
  return out;
}

// One baked state of a set, as plain arrays.
export function decodeState(pk, i) {
  const st = pk.states[i], n = pk.grid.n, [nx, ny, nz] = n, N = nx * ny * nz, V = pk.v, p = i + '.';
  const hx = (nx + 1) >> 1, H = hx * ((ny + 1) >> 1) * ((nz + 1) >> 1);
  const e8 = undelta(V[p + 'e'], nx, 3, N), d8 = undelta(V[p + 'd'], nx, 3, N), o8 = undelta(V[p + 'o'], nx, 1, N);
  const E = new Float32Array(N * 3), D = new Float32Array(N * 3), O = new Float32Array(N);
  for (let k = 0; k < N * 3; k++) { E[k] = SQ[e8[k]] * st.max; D[k] = (d8[k] / 255 - 0.5) * 3.2; }
  for (let k = 0; k < N; k++) O[k] = o8[k] / 255;
  let sky = null;
  if (V[p + 's']) { const s8 = undelta(V[p + 's'], nx, 1, N); sky = new Float32Array(N); for (let k = 0; k < N; k++) sky[k] = s8[k] / 255; }
  let B = null;
  if (V[p + 'b']) { const b8 = undelta(V[p + 'b'], hx, 3, H); B = upsample(Float32Array.from(b8, v => v / 127.5 - 1), 3, n); }
  const groups = (st.g || []).map((g, j) => ({ tint: g.tint, max: g.max, L: upsample(Float32Array.from(undelta(V[p + 'g' + (j + 1)], hx, 1, H), v => SQ[v] * g.max), 1, n) }));
  const vis = st.ch ? undelta(V[p + 'v'], nx, st.ch, N) : null;
  const pool = V[p + 'p'] ? undelta(V[p + 'p'], nx, 1, N) : null;
  return { ...st, N, E, D, O, sky, B, groups, vis, pool, sig: V[p + 'sig'] || null, ref: st.ref || [1] };
}

// Sums the groups of a state. w[g] = [r, g, b] weights.
export function compose(S, w, out = new Float32Array(S.N * 3)) {
  const w0 = w[0], E = S.E, N = S.N;
  for (let k = 0; k < N * 3; k += 3) { out[k] = E[k] * w0[0]; out[k + 1] = E[k + 1] * w0[1]; out[k + 2] = E[k + 2] * w0[2]; }
  S.groups.forEach((g, j) => {
    const q = w[j + 1]; if (!q) return;
    const r = g.tint[0] * q[0], gg = g.tint[1] * q[1], b = g.tint[2] * q[2];
    if (r + gg + b < 1e-5) return;
    for (let k = 0, o = 0; k < N; k++, o += 3) { const l = g.L[k]; out[o] += l * r; out[o + 1] += l * gg; out[o + 2] += l * b; }
  });
  return out;
}

// ---------------------------------------------------------------- choosing and matching
export const variantKey = opts => Object.keys(opts || {}).filter(k => opts[k] !== undefined && opts[k] !== false && opts[k] !== null).sort().map(k => `${k}=${JSON.stringify(opts[k])}`).join('&');

// Candidates for a set, best first.
export function candidates(index, info) {
  const list = index?.sets?.[info.id]; if (!list) return [];
  const key = variantKey(info.opts), scene = `${info.chapter}/${info.scene}`;
  const opts = info.opts || {};
  return list.map(e => {
    let s = 1; // any bake of the set may serve; geometry and lamps decide later
    if (e.scenes?.includes(scene)) s += 8;
    if (e.key === key || e.keys?.includes(key)) s += 6;
    else { const o = e.opts || {}; for (const k of new Set([...Object.keys(o), ...Object.keys(opts)])) if (!!o[k] !== !!opts[k] || (o[k] && opts[k] && o[k] !== opts[k])) s -= 1.5; }
    if (info.look && e.look === info.look) s += 1;
    return { e, s };
  }).sort((a, b) => b.s - a.s).map(c => c.e);
}

// Pairs baked lamps with live ones by position. live: [{ p, spot, c }]
export function matchLamps(baked, live, tol = 0.6) {
  const pairs = [];
  baked.forEach((b, i) => live.forEach((l, j) => {
    if (!!b.s !== !!l.spot) return;
    const d = Math.hypot(b.p[0] - l.p[0], b.p[1] - l.p[1], b.p[2] - l.p[2]);
    if (d <= (b.tol || tol)) pairs.push([d + Math.abs(Math.log((l.r || b.r || 1) / (b.r || 1))) * 0.3, i, j]);
  }));
  pairs.sort((a, b) => a[0] - b[0]);
  const of = new Array(baked.length).fill(-1), taken = new Set();
  for (const [, i, j] of pairs) if (of[i] < 0 && !taken.has(j)) { of[i] = j; taken.add(j); }
  return of;
}

// Weight of each group: how the live lamps of that group compare with the baked ones.
// now[i] is null for a lamp that was never found; such lamps are left out of the comparison.
export function groupWeights(S, now, out = []) {
  const G = 1 + S.groups.length;
  for (let g = 0; g < G; g++) {
    let r = 0, gg = 0, b = 0, R0 = 0, G0 = 0, B0 = 0;
    S.lamps.forEach((l, i) => {
      if ((l.g || 0) !== g || !now[i]) return;
      const k = (l.w ?? 0.05) / Math.max(1e-4, lum(l.c[0], l.c[1], l.c[2])), c = now[i];
      R0 += l.c[0] * k; G0 += l.c[1] * k; B0 += l.c[2] * k;
      r += c[0] * k; gg += c[1] * k; b += c[2] * k;
    });
    const w = out[g] ||= [1, 1, 1], L0 = lum(R0, G0, B0);
    if (L0 < 1e-6) { w[0] = w[1] = w[2] = g ? (S.ref?.[g] ?? 1) : 1; continue; }
    const fixed = S.fixed?.[g] || 0; // share owed to glowing surfaces and the sun
    const s = lum(r, gg, b) / L0, eps = L0 * 0.05;
    const f = (a, a0) => Math.min(3, fixed + (1 - fixed) * (0.5 * s + 0.5 * (a + eps * s) / (a0 + eps)));
    w[0] = f(r, R0); w[1] = f(gg, G0); w[2] = f(b, B0);
  }
  return out;
}
