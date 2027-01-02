// Finds the outer edges of every flat face in a mesh. Each vertex learns how far it lies, in metres,
// from up to four convex edges of its face. The surface shader uses that to round and wear edges
// and to let relief break the silhouette. Curved surfaces are marked so that relief can curve with them.

export const FAR = 500, CURVED = 900;

// P, N: Float32Array(3n); I: index array. Returns Float32Array(4n).
export function edgeField(P, N, I) {
  const nv = P.length / 3, nt = I.length / 3, out = new Float32Array(nv * 4).fill(FAR);
  if (!nt) return out;
  // weld by position
  const weld = new Int32Array(nv), seen = new Map();
  let ext = 0; for (let i = 0; i < P.length; i += 3) ext = Math.max(ext, Math.abs(P[i]), Math.abs(P[i + 1]), Math.abs(P[i + 2]));
  const q = 1 / Math.max(2e-4, ext * 1e-4);
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(P[i * 3] * q)},${Math.round(P[i * 3 + 1] * q)},${Math.round(P[i * 3 + 2] * q)}`;
    let w = seen.get(k); if (w === undefined) seen.set(k, w = seen.size); weld[i] = w;
  }
  const nw = seen.size;
  const fn = new Float32Array(nt * 3), area = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1e-12;
    fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l; area[t] = l / 2;
  }
  // components joined through shared indices must agree on their four edges
  const par = Int32Array.from({ length: nv }, (_, i) => i);
  const find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let t = 0; t < nt; t++) { const a = find(I[t * 3]); par[find(I[t * 3 + 1])] = a; par[find(I[t * 3 + 2])] = a; }
  const comps = new Map();
  for (let t = 0; t < nt; t++) { const r = find(I[t * 3]); let c = comps.get(r); if (!c) comps.set(r, c = []); c.push(t); }

  const edges = new Map(), key = (a, b) => (a < b ? a * nw + b : b * nw + a);
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = weld[I[t * 3 + e]], b = weld[I[t * 3 + (e + 1) % 3]]; if (a === b) continue;
    const k = key(a, b), l = edges.get(k); if (l) l.push(t); else edges.set(k, [t]);
  }
  const dot = (s, t) => fn[s * 3] * fn[t * 3] + fn[s * 3 + 1] * fn[t * 3 + 1] + fn[s * 3 + 2] * fn[t * 3 + 2];

  for (const tris of comps.values()) {
    let big = tris[0]; for (const t of tris) if (area[t] > area[big]) big = t;
    let flat = true;
    for (const t of tris) if (area[t] > area[big] * 0.02 && dot(t, big) < 0.995) { flat = false; break; }
    if (flat) { // smooth shading across a hard edge also counts as curved
      for (const t of tris) for (let e = 0; e < 3 && flat; e++) { const v = I[t * 3 + e] * 3; if (N[v] * fn[big * 3] + N[v + 1] * fn[big * 3 + 1] + N[v + 2] * fn[big * 3 + 2] < 0.97) flat = false; }
    }
    const verts = new Set(); for (const t of tris) for (let e = 0; e < 3; e++) verts.add(I[t * 3 + e]);
    if (!flat) { for (const v of verts) out.fill(CURVED, v * 4, v * 4 + 4); continue; }
    const nx = fn[big * 3], ny = fn[big * 3 + 1], nz = fn[big * 3 + 2], inC = new Set(tris), lines = [];
    for (const t of tris) for (let e = 0; e < 3; e++) {
      const ia = I[t * 3 + e], ib = I[t * 3 + (e + 1) % 3], l = edges.get(key(weld[ia], weld[ib])); if (!l) continue;
      let other = -1, inner = false;
      for (const o of l) if (o !== t) { if (inC.has(o)) inner = true; else other = o; }
      if (inner) continue;
      const a = ia * 3, b = ib * 3;
      let ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2]; const len = Math.hypot(ex, ey, ez); if (len < 1e-5) continue;
      ex /= len; ey /= len; ez /= len;
      // inward direction within the face
      const ix = ny * ez - nz * ey, iy = nz * ex - nx * ez, iz = nx * ey - ny * ex;
      if (other >= 0) {
        if (dot(t, other) > 0.95) continue; // the surface carries on
        let h = 0; for (let k = 0; k < 3; k++) { const o = I[other * 3 + k] * 3; h += (P[o] - P[a]) * nx + (P[o + 1] - P[a + 1]) * ny + (P[o + 2] - P[a + 2]) * nz; }
        if (h > -1e-4) continue; // an inside corner
      } else continue; // an open border
      const d0 = -(ix * P[a] + iy * P[a + 1] + iz * P[a + 2]);
      const same = lines.find(L => L.x * ix + L.y * iy + L.z * iz > 0.995 && Math.abs(L.d - d0) < 0.004 + ext * 2e-4);
      if (same) same.len += len; else lines.push({ x: ix, y: iy, z: iz, d: d0, len });
    }
    if (!lines.length) continue;
    // keep only lines that bound the whole face
    const ok = lines.filter(L => { for (const v of verts) if (L.x * P[v * 3] + L.y * P[v * 3 + 1] + L.z * P[v * 3 + 2] + L.d < -0.01 - ext * 5e-4) return false; return true; });
    ok.sort((p, r) => r.len - p.len);
    // opposite edges sit side by side so that their sum measures the face
    const use = [];
    while (ok.length && use.length < 4) {
      const L = ok.shift(); let j = ok.findIndex(o => o.x * L.x + o.y * L.y + o.z * L.z < -0.9);
      use.push(L, j >= 0 ? ok.splice(j, 1)[0] : null);
    }
    for (const v of verts) for (let i = 0; i < use.length; i++) { const L = use[i]; if (L) out[v * 4 + i] = Math.min(FAR, Math.max(0, L.x * P[v * 3] + L.y * P[v * 3 + 1] + L.z * P[v * 3 + 2] + L.d)); }
  }
  return out;
}
