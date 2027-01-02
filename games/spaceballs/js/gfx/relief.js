// Measures a mesh so its shader can round and wear its edges, cut panel seams into it and trace
// silhouette parallax occlusion mapping. Pure geometry, no renderer.
//
// For every vertex:
//   edge[4]  distance in metres to up to four outward corners bounding its flat face (FAR when absent)
//   surf[4]  curvature along u and v in radians per metre, the room for relief in metres, and the size of the flat face in metres

export const FAR = 1000;

export function measure(pos, nrm, uv, idx) {
  const nv = pos.length / 3, nt = idx.length / 3;
  const edge = new Float32Array(nv * 4).fill(FAR), surf = new Float32Array(nv * 4);
  if (!nt) return { edge, surf };

  // weld by position
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv * 3; i++) { const v = pos[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const q = Math.max(1e-4, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 16000);
  const weld = new Int32Array(nv), seen = new Map();
  for (let i = 0; i < nv; i++) {
    const key = (Math.round((pos[i * 3] - lo[0]) / q) * 32768 + Math.round((pos[i * 3 + 1] - lo[1]) / q)) * 32768 + Math.round((pos[i * 3 + 2] - lo[2]) / q);
    let w = seen.get(key); if (w === undefined) seen.set(key, (w = seen.size)); weld[i] = w;
  }
  const nw = seen.size;
  const N = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i += 3) { const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1; N[i] = nrm[i] / l; N[i + 1] = nrm[i + 1] / l; N[i + 2] = nrm[i + 2] / l; }

  // face normals and areas
  const fn = new Float32Array(nt * 3), area = new Float32Array(nt), flat = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const x1 = pos[b] - pos[a], y1 = pos[b + 1] - pos[a + 1], z1 = pos[b + 2] - pos[a + 2], x2 = pos[c] - pos[a], y2 = pos[c + 1] - pos[a + 1], z2 = pos[c + 2] - pos[a + 2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) continue;
    nx /= l; ny /= l; nz /= l; area[t] = l / 2;
    // face the way the shading normals do
    if (nx * N[a] + ny * N[a + 1] + nz * N[a + 2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
    fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz;
    let f = 1;
    for (const i of [a, b, c]) if (N[i] * nx + N[i + 1] * ny + N[i + 2] * nz < 0.998) f = 0;
    flat[t] = f;
  }

  const sides = new Map();
  for (let t = 0; t < nt; t++) {
    if (!area[t]) continue;
    for (let k = 0; k < 3; k++) {
      const a = weld[idx[t * 3 + k]], b = weld[idx[t * 3 + (k + 1) % 3]]; if (a === b) continue;
      const key = a < b ? a * nw + b : b * nw + a, s = sides.get(key);
      if (s) s.push(t * 3 + k); else sides.set(key, [t * 3 + k]);
    }
  }
  const dot = (s, t) => fn[s * 3] * fn[t * 3] + fn[s * 3 + 1] * fn[t * 3 + 1] + fn[s * 3 + 2] * fn[t * 3 + 2];
  const next = x => idx[x - (x % 3) + (x + 1) % 3], third = x => idx[x - (x % 3) + (x + 2) % 3];
  const par = Int32Array.from({ length: nt }, (_, i) => i);
  const find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const creases = [];
  for (const s of sides.values()) {
    if (s.length !== 2) continue;
    const x = s[0], y = s[1], t = (x / 3) | 0, o = (y / 3) | 0, cs = dot(t, o);
    if (flat[t] && flat[o] && cs > 0.9995) par[find(t)] = find(o);
    else if (cs < 0.8 && cs > -0.6 && (flat[t] || flat[o])) creases.push(x, y, y, x);
  }

  // curvature of smooth surfaces
  const ku = new Float32Array(nv), kv = new Float32Array(nv), wu = new Float32Array(nv), wv = new Float32Array(nv);
  for (let t = 0; t < nt; t++) {
    if (!area[t] || flat[t]) continue;
    for (let k = 0; k < 3; k++) {
      const i = idx[t * 3 + k], j = idx[t * 3 + (k + 1) % 3], a = i * 3, b = j * 3;
      const ex = pos[b] - pos[a], ey = pos[b + 1] - pos[a + 1], ez = pos[b + 2] - pos[a + 2], l2 = ex * ex + ey * ey + ez * ez;
      if (l2 < 1e-10) continue;
      const turn = ((N[b] - N[a]) * ex + (N[b + 1] - N[a + 1]) * ey + (N[b + 2] - N[a + 2]) * ez) / l2;
      const du = uv[j * 2] - uv[i * 2], dv = uv[j * 2 + 1] - uv[i * 2 + 1], s2 = du * du + dv * dv;
      const pu = s2 > 1e-12 ? (du * du) / s2 : 0.5, gu = s2 > 1e-12 ? pu ** 4 : 1, gv = s2 > 1e-12 ? (1 - pu) ** 4 : 1;
      ku[i] += turn * gu; ku[j] += turn * gu; wu[i] += gu; wu[j] += gu;
      kv[i] += turn * gv; kv[j] += turn * gv; wv[i] += gv; wv[j] += gv;
    }
  }
  for (let i = 0; i < nv; i++) {
    let a = wu[i] > 1e-3 ? ku[i] / wu[i] : NaN, b = wv[i] > 1e-3 ? kv[i] / wv[i] : NaN;
    if (a !== a) a = b === b ? b : 0; if (b !== b) b = a;
    a = Math.max(0, a); b = Math.max(0, b); const m = Math.max(a, b);
    surf[i * 4] = a; surf[i * 4 + 1] = b; surf[i * 4 + 2] = m > 1e-3 ? Math.min(FAR, 0.1 / m) : FAR;
  }

  // flat faces
  const charts = new Map();
  for (let t = 0; t < nt; t++) if (flat[t]) {
    const r = find(t); let c = charts.get(r);
    if (!c) {
      const nx = fn[t * 3], ny = fn[t * 3 + 1], nz = fn[t * 3 + 2];
      let tx = ny, ty = -nx, tz = 0; if (Math.abs(nz) < 0.9) { tx = -ny; ty = nx; tz = 0; } else { tx = nz; ty = 0; tz = -nx; }
      const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      charts.set(r, (c = { vs: new Set(), area: 0, lines: [], T: [tx, ty, tz], B: [ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx], n: [nx, ny, nz] }));
    }
    c.area += area[t]; for (let k = 0; k < 3; k++) c.vs.add(idx[t * 3 + k]);
  }
  const P = (c, i) => { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; return [x * c.T[0] + y * c.T[1] + z * c.T[2], x * c.B[0] + y * c.B[1] + z * c.B[2]]; };
  for (let e = 0; e < creases.length; e += 2) {
    const x = creases[e], y = creases[e + 1], t = (x / 3) | 0, o = (y / 3) | 0; if (!flat[t]) continue;
    const a = idx[x], b = next(x), f = third(y), c = charts.get(find(t));
    const drop = -((pos[f * 3] - pos[a * 3]) * c.n[0] + (pos[f * 3 + 1] - pos[a * 3 + 1]) * c.n[1] + (pos[f * 3 + 2] - pos[a * 3 + 2]) * c.n[2]);
    if (drop <= q) continue; // an inside corner
    const A = P(c, a), B = P(c, b), I = P(c, third(x));
    let nx = B[1] - A[1], ny = A[0] - B[0]; const l = Math.hypot(nx, ny); if (l < 1e-5) continue;
    nx /= l; ny /= l; let w = -(nx * A[0] + ny * A[1]);
    if (nx * I[0] + ny * I[1] + w < 0) { nx = -nx; ny = -ny; w = -w; }
    const L = c.lines.find(L => L.nx * nx + L.ny * ny > 0.999 && Math.abs(L.w - w) < q * 4 + 0.005);
    if (L) { L.len += l; L.thick = Math.max(L.thick, drop); } else c.lines.push({ nx, ny, w, len: l, thick: drop });
  }
  for (const c of charts.values()) {
    const vs = [...c.vs], pts = vs.map(i => P(c, i));
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [u, v] of pts) { if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    let size = Math.min(u1 - u0, v1 - v0, Math.sqrt(c.area)), lim = size * 0.1;
    const use = [];
    c.lines.sort((p, r) => r.len - p.len);
    for (const L of c.lines.slice(0, 8)) {
      if (use.length === 4) break;
      let reach = 0, ok = true, s0 = Infinity, s1 = -Infinity;
      for (const [u, v] of pts) {
        const d = L.nx * u + L.ny * v + L.w; if (d < -0.01 - q * 2) { ok = false; break; } if (d > reach) reach = d;
        const s = -L.ny * u + L.nx * v; if (s < s0) s0 = s; if (s > s1) s1 = s;
      }
      if (!ok || L.len < (s1 - s0) * 0.7) continue; // only corners that run the width of the face
      size = Math.min(size, reach); lim = Math.min(lim, reach * 0.1, L.thick * 0.4);
      use.push(L);
    }
    vs.forEach((i, n) => {
      const [u, v] = pts[n];
      surf[i * 4] = surf[i * 4 + 1] = 0; surf[i * 4 + 2] = lim; surf[i * 4 + 3] = size;
      use.forEach((L, k) => { edge[i * 4 + k] = Math.max(0, L.nx * u + L.ny * v + L.w); });
    });
  }
  return { edge, surf };
}

// A box with chamfered edges, centred on the origin. `tile` is metres per texture repeat.
export function chamferBox(w, h, d, r, tile = 3, off = [0, 0]) {
  const H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0] * 0.45, H[1] * 0.45, H[2] * 0.45);
  const pos = [], nrm = [], uv = [], edge = [], surf = [], idx = [];
  const vert = (p, n, t, e, size) => { pos.push(...p); nrm.push(...n); uv.push(t[0] / tile + off[0], t[1] / tile + off[1]); edge.push(...e); surf.push(0, 0, size * 0.1, size); return pos.length / 3 - 1; };
  const quad = (a, b, c, e, n) => { // wind to face along n
    const A = pos.slice(a * 3, a * 3 + 3), B = pos.slice(b * 3, b * 3 + 3), C = pos.slice(c * 3, c * 3 + 3);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const s = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
    if (s > 0) idx.push(a, b, c, a, c, e); else idx.push(a, c, b, a, e, c);
  };
  const axes = [[2, 1], [0, 2], [0, 1]];
  const none = [FAR, FAR, FAR, FAR];
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const [i, j] = axes[k], n = [0, 0, 0]; n[k] = s;
    const hi = H[i] - r, hj = H[j] - r, size = 2 * Math.min(hi, hj);
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p = [0, 0, 0]; p[k] = s * H[k]; p[i] = a * hi; p[j] = b * hj;
      return vert(p, n, [p[i] * (k === 0 ? -s : k === 2 ? s : 1), k === 1 ? -p[j] * s : p[j]], [p[i] + hi, hi - p[i], p[j] + hj, hj - p[j]], size);
    });
    quad(...c, n);
  }
  if (r > 0) {
    // chamfers carry the normals of the faces they join, so they shade round
    for (let k = 0; k < 3; k++) {
      const i = (k + 1) % 3, j = (k + 2) % 3;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const mk = (e, side) => {
          const p = [0, 0, 0], n = [0, 0, 0]; p[k] = e * (H[k] - r);
          if (side) { p[i] = a * H[i]; p[j] = b * (H[j] - r); n[i] = a; } else { p[i] = a * (H[i] - r); p[j] = b * H[j]; n[j] = b; }
          return vert(p, n, [p[k], side ? r : 0], [0, 0, 0, 0], 0);
        };
        const n = [0, 0, 0]; n[i] = a; n[j] = b;
        quad(mk(-1, 1), mk(1, 1), mk(1, 0), mk(-1, 0), n);
      }
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
      const S = [a, b, c], ids = [0, 1, 2].map(k => { const p = S.map((s, m) => s * (H[m] - (m === k ? 0 : r))), n = [0, 0, 0]; n[k] = S[k]; return vert(p, n, [p[0] + p[2], p[1]], none, 0); });
      const [A, B, C] = ids.map(m => pos.slice(m * 3, m * 3 + 3));
      const u = B.map((v, m) => v - A[m]), v = C.map((w, m) => w - A[m]);
      const s = (u[1] * v[2] - u[2] * v[1]) * a + (u[2] * v[0] - u[0] * v[2]) * b + (u[0] * v[1] - u[1] * v[0]) * c;
      if (s > 0) idx.push(...ids); else idx.push(ids[0], ids[2], ids[1]);
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), edge: new Float32Array(edge), surf: new Float32Array(surf), idx: new Uint16Array(idx) };
}
