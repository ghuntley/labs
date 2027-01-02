// Reads the shape of a model so its surfaces can carry relief, wear and weathering.
// Every flat, four-sided face learns how far each of its sides lies from a point on it and which of
// those sides are outer corners. Every rounded surface learns how sharply it curves. The parallax
// march in materials.js drops the pixels whose ray leaves the surface before it meets the relief.

export const FAR = 1e3;
// Depth of the relief in metres for each surface that has a height map (assets/tex/<name>_h.webp).
export const DEPTH = {
  castle: 0.06, red: 0.035, rubble: 0.07, pale: 0.035, ashlar: 0.04, slate: 0.03, rock: 0.09, basalt: 0.08, cliff: 0.2,
  cobble: 0.05, flag: 0.035, paving: 0.015, scree: 0.07, mud: 0.04, forest: 0.04, needles: 0.03, grass: 0.03, stubble: 0.03, chips: 0.03,
  planks: 0.018, timber: 0.012, boards: 0.008, panel: 0.025, wood: 0.003, raw: 0.015, bark: 0.04,
  concrete: 0.02, ribbed: 0.04, floor: 0.012, metal: 0.01, iron: 0.025, snow: 0.05, drift: 0.07, trodden: 0.04, ice: 0.03,
};

function welder(pos) {
  const nv = pos.length / 3, weld = new Int32Array(nv), next = new Int32Array(nv), q = new Int32Array(nv * 3), seen = new Map();
  for (let i = 0; i < nv * 3; i++) q[i] = Math.round(pos[i] * 400);
  for (let i = 0; i < nv; i++) {
    const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2], h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
    const head = seen.get(h); let w = head === undefined ? -1 : head;
    while (w >= 0 && (q[w * 3] !== x || q[w * 3 + 1] !== y || q[w * 3 + 2] !== z)) w = next[w];
    if (w < 0) { w = i; next[i] = head === undefined ? -1 : head; seen.set(h, i); }
    weld[i] = w;
  }
  return weld;
}

// The triangles of a whole model in a grid, so that a corner buried against a neighbouring piece is left alone.
// parts: [{ pos, idx }]. Returns hits(ax, ay, az, bx, by, bz) -> whether the segment crosses any triangle.
export function solids(parts) {
  let n = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const { pos, idx } of parts) { n += idx.length; for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < lo[k]) lo[k] = pos[i]; if (pos[i] > hi[k]) hi[k] = pos[i]; } }
  if (!n) return () => false;
  const T = new Float32Array(n * 3); let o = 0;
  for (const { pos, idx } of parts) for (let i = 0; i < idx.length; i++) { const j = idx[i] * 3; T[o++] = pos[j]; T[o++] = pos[j + 1]; T[o++] = pos[j + 2]; }
  const ext = [0, 1, 2].map(k => Math.max(hi[k] - lo[k], 0.01)), cell = Math.max(0.25, Math.max(...ext) / 28);
  const G = ext.map(e => Math.max(1, Math.ceil(e / cell))), at = (v, k) => Math.max(0, Math.min(G[k] - 1, Math.floor((v - lo[k]) / cell)));
  const cells = new Array(G[0] * G[1] * G[2]), r = [0, 0, 0, 0, 0, 0];
  for (let t = 0; t < n / 3; t++) {
    const b = t * 9;
    for (let k = 0; k < 3; k++) { r[k * 2] = at(Math.min(T[b + k], T[b + 3 + k], T[b + 6 + k]), k); r[k * 2 + 1] = at(Math.max(T[b + k], T[b + 3 + k], T[b + 6 + k]), k); }
    for (let z = r[4]; z <= r[5]; z++) for (let y = r[2]; y <= r[3]; y++) for (let x = r[0]; x <= r[1]; x++) { const c = (z * G[1] + y) * G[0] + x; (cells[c] ||= []).push(b); }
  }
  return (ax, ay, az, bx, by, bz) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const x0 = at(Math.min(ax, bx), 0), x1 = at(Math.max(ax, bx), 0), y0 = at(Math.min(ay, by), 1), y1 = at(Math.max(ay, by), 1), z0 = at(Math.min(az, bz), 2), z1 = at(Math.max(az, bz), 2);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const L = cells[(z * G[1] + y) * G[0] + x]; if (!L) continue;
      for (let i = 0; i < L.length; i++) {
        const b = L[i], px = T[b], py = T[b + 1], pz = T[b + 2];
        const e1x = T[b + 3] - px, e1y = T[b + 4] - py, e1z = T[b + 5] - pz, e2x = T[b + 6] - px, e2y = T[b + 7] - py, e2z = T[b + 8] - pz;
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
        if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1 / det, sx = ax - px, sy = ay - py, sz = az - pz, u = (sx * hx + sy * hy + sz * hz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const s = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (s > 0 && s < 1) return true;
      }
    }
    return false;
  };
}

// pos, nrm, uv, idx of one part. `depth` is the relief in metres (0 for surfaces without relief).
// Returns { edge: Float32Array(n*4), shell: Float32Array(n*4) } and may turn the mapping of skewed faces in `uv`.
//   edge:  distance in uv to the side toward -u, +u, -v, +v (FAR off four-sided faces)
//   shell: x depth in uv this face holds, w height above the model's foot in metres.
//          Flat faces: y bits 0-3 mark outer corners, bits 4-7 mark sides the relief may cut; z is -1.
//          Rounded surfaces: y and z curvature along u and v (per uv unit).
export function relief(pos, nrm, uv, idx, depth, { ground = true, hits = null, align = true, foot = 0, faces = null } = {}) {
  const nv = pos.length / 3, nt = idx.length / 3;
  const edge = new Float32Array(nv * 4).fill(FAR), shell = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) { shell[i * 4 + 2] = -1; shell[i * 4 + 3] = pos[i * 3 + 1] - foot; }
  const weld = welder(pos);
  const fn = new Float32Array(nt * 3), area = new Float32Array(nt), smooth = new Uint8Array(nt), uarea = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1e-12;
    fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l; area[t] = l / 2;
    uarea[t] = Math.abs((uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1])) / 2;
    for (let k = 0; k < 3; k++) {
      const i = idx[t * 3 + k] * 3;
      const d = (nrm[i] * x + nrm[i + 1] * y + nrm[i + 2] * z) / l / (Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1);
      if (d < 0.9985) { smooth[t] = 1; break; }
    }
  }
  // neighbours across each edge
  const half = new Map(), nb = new Int32Array(nt * 3).fill(-1);
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = weld[idx[t * 3 + e]], b = weld[idx[t * 3 + (e + 1) % 3]];
    if (a === b) continue;
    const o = half.get(b * nv + a);
    if (o !== undefined && nb[o] < 0) { nb[o] = t; nb[t * 3 + e] = o / 3 | 0; half.delete(b * nv + a); } else half.set(a * nv + b, t * 3 + e);
  }
  const dot = (s, t) => fn[s * 3] * fn[t * 3] + fn[s * 3 + 1] * fn[t * 3 + 1] + fn[s * 3 + 2] * fn[t * 3 + 2];
  const opp = (t, e) => { // the far corner of the neighbour
    const o = nb[t * 3 + e], a = weld[idx[t * 3 + e]];
    for (let k = 0; k < 3; k++) if (weld[idx[o * 3 + (k + 1) % 3]] === a) return idx[o * 3 + (k + 2) % 3];
    return idx[o * 3];
  };
  const sameUv = (t, e) => {
    const o = nb[t * 3 + e];
    for (let s = 0; s < 2; s++) {
      const a = idx[t * 3 + (e + s) % 3]; let ok = false;
      for (let k = 0; k < 3; k++) { const i = idx[o * 3 + k]; if (weld[i] === weld[a]) { ok = Math.abs(uv[i * 2] - uv[a * 2]) < 0.01 && Math.abs(uv[i * 2 + 1] - uv[a * 2 + 1]) < 0.01; break; } }
      if (!ok) return false;
    }
    return true;
  };

  // charts: runs of triangles that share one plane and one mapping
  const chart = new Int32Array(nt).fill(-1), charts = [];
  for (let s = 0; s < nt; s++) {
    if (chart[s] >= 0) continue;
    const id = charts.length, list = [s]; chart[s] = id; charts.push(list);
    for (let q = 0; q < list.length; q++) {
      const t = list[q];
      for (let e = 0; e < 3; e++) {
        const o = nb[t * 3 + e]; if (o < 0 || chart[o] >= 0) continue;
        const d = dot(t, o);
        const join = smooth[t] && smooth[o] ? d > 0.6 && sameUv(t, e) : d > 0.998 && dot(s, o) > 0.997 && sameUv(t, e);
        if (join) { chart[o] = id; list.push(o); }
      }
    }
  }
  const owner = new Int32Array(nv).fill(-1);
  charts.forEach((list, id) => { for (const t of list) for (let k = 0; k < 3; k++) { const i = idx[t * 3 + k]; owner[i] = owner[i] < 0 || owner[i] === id ? id : -2; } });

  const bounds = (list, C) => {
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const t of list) for (let k = 0; k < 3; k++) { const i = idx[t * 3 + k] * 2; u0 = Math.min(u0, uv[i]); u1 = Math.max(u1, uv[i]); v0 = Math.min(v0, uv[i + 1]); v1 = Math.max(v1, uv[i + 1]); }
    Object.assign(C, { u0, u1, v0, v1, min: Math.min(u1 - u0, v1 - v0) });
    C.rect = C.ua > (u1 - u0) * (v1 - v0) * 0.97 && C.min > 1e-5;
  };
  const info = charts.map((list, id) => {
    let A = 0, sm = 0, ua = 0, own = true;
    for (const t of list) { A += area[t]; ua += uarea[t]; if (smooth[t]) sm += area[t]; for (let k = 0; k < 3; k++) if (owner[idx[t * 3 + k]] !== id) own = false; }
    const C = { A, ua, own, sc: ua > 1e-10 ? Math.sqrt(A / ua) : 0, round: sm > A * 0.5 };
    bounds(list, C);
    return C;
  });

  // Turn the mapping of a skewed four-sided face to run along its sides.
  if (align) charts.forEach((list, id) => {
    const C = info[id];
    if (C.round || C.rect || !C.own || !C.sc || C.A < 1e-4) return;
    let best = 0, ang = 0;
    for (const t of list) for (let e = 0; e < 3; e++) {
      const o = nb[t * 3 + e]; if (o >= 0 && chart[o] === id) continue;
      const a = idx[t * 3 + e] * 2, b = idx[t * 3 + (e + 1) % 3] * 2, du = uv[b] - uv[a], dv = uv[b + 1] - uv[a + 1], l = du * du + dv * dv;
      if (l > best) { best = l; ang = Math.atan2(dv, du); }
    }
    ang -= Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(ang) < 0.01) return;
    const c = Math.cos(-ang), s = Math.sin(-ang), cu = (C.u0 + C.u1) / 2, cv = (C.v0 + C.v1) / 2;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; const vs = new Set();
    for (const t of list) for (let k = 0; k < 3; k++) vs.add(idx[t * 3 + k]);
    for (const i of vs) { const u = uv[i * 2] - cu, v = uv[i * 2 + 1] - cv, x = u * c - v * s, y = u * s + v * c; u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, y); v1 = Math.max(v1, y); }
    if (C.ua < (u1 - u0) * (v1 - v0) * 0.97) return;
    for (const i of vs) { const u = uv[i * 2] - cu, v = uv[i * 2 + 1] - cv; uv[i * 2] = cu + u * c - v * s; uv[i * 2 + 1] = cv + u * s + v * c; }
    bounds(list, C);
  });

  charts.forEach((list, id) => {
    const C = info[id];
    if (!C.sc) return;
    if (C.round) return round(list, C);
    const D = depth / C.sc;
    let hold = Math.min(D, C.min * 0.25), mask = 0;
    // broad upright faces, where marks may be laid
    if (faces && (C.rect || C.ua > (C.u1 - C.u0) * (C.v1 - C.v0) * 0.8) && C.A > 3 && Math.abs(fn[list[0] * 3 + 1]) < 0.2) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const t of list) for (let k = 0; k < 3; k++) { const i = idx[t * 3 + k] * 3; x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); z0 = Math.min(z0, pos[i + 2]); z1 = Math.max(z1, pos[i + 2]); }
      const t = list[0] * 3, l = Math.hypot(fn[t], fn[t + 2]) || 1;
      faces.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, nx: fn[t] / l, nz: fn[t + 2] / l, lean: fn[t + 1] / l, w: Math.hypot(x1 - x0, z1 - z0) * (C.rect ? 1 : 0.85), h: y1 - y0 });
    }
    if (C.rect) {
      const tol = Math.max(0.005, C.min * 0.01), corner = [0, 0, 0, 0], open = [0, 0, 0, 0], shut = [0, 0, 0, 0];
      let lim = hold;
      for (const t of list) for (let e = 0; e < 3; e++) {
        const o = nb[t * 3 + e]; if (o < 0 || chart[o] === id) continue;
        const a = idx[t * 3 + e], b = idx[t * 3 + (e + 1) % 3], c3 = idx[t * 3 + (e + 2) % 3] * 3;
        const au = uv[a * 2], av = uv[a * 2 + 1], bu = uv[b * 2], bv = uv[b * 2 + 1], len = Math.hypot(bu - au, bv - av);
        const side = Math.abs(au - C.u0) < tol && Math.abs(bu - C.u0) < tol ? 0 : Math.abs(au - C.u1) < tol && Math.abs(bu - C.u1) < tol ? 1
          : Math.abs(av - C.v0) < tol && Math.abs(bv - C.v0) < tol ? 2 : Math.abs(av - C.v1) < tol && Math.abs(bv - C.v1) < tol ? 3 : -1;
        if (side < 0) continue;
        const d = dot(t, o); if (d > 0.95) continue;
        const nx = fn[t * 3], ny = fn[t * 3 + 1], nz = fn[t * 3 + 2], A = a * 3, B = b * 3, f = opp(t, e) * 3;
        const below = (pos[f] - pos[A]) * nx + (pos[f + 1] - pos[A + 1]) * ny + (pos[f + 2] - pos[A + 2]) * nz;
        if (below > -1e-5) continue;
        if (ground && fn[o * 3 + 1] < -0.7 && Math.max(pos[A + 1], pos[B + 1]) < 0.05) continue;
        // outward along the face
        if (shut[side]) continue;
        const ex = pos[B] - pos[A], ey = pos[B + 1] - pos[A + 1], ez = pos[B + 2] - pos[A + 2];
        let ox = ey * nz - ez * ny, oy = ez * nx - ex * nz, oz = ex * ny - ey * nx; const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
        if (ox * (pos[c3] - pos[A]) + oy * (pos[c3 + 1] - pos[A + 1]) + oz * (pos[c3 + 2] - pos[A + 2]) > 0) { ox = -ox; oy = -oy; oz = -oz; }
        const O = info[chart[o]], thick = O.min * O.sc;
        let buried = false;
        if (hits) {
          const r = Math.max(0.015, Math.min(0.06, depth || 0.02));
          for (const s of len * C.sc > 1 ? [0.27, 0.71] : [0.43]) {
            const mx = pos[A] + ex * s, my = pos[A + 1] + ey * s, mz = pos[A + 2] + ez * s;
            // something stands in front of the corner, or carries on beyond it
            const ux = mx - ox * r + nx * 0.01, uy = my - oy * r + ny * 0.01, uz = mz - oz * r + nz * 0.01;
            if (hits(ux, uy, uz, ux + ox * r * 2, uy + oy * r * 2, uz + oz * r * 2)) { buried = true; break; }
            const wx = mx + ox * r + nx * 0.01, wy = my + oy * r + ny * 0.01, wz = mz + oz * r + nz * 0.01;
            if (hits(wx, wy, wz, wx - nx * (r + 0.01), wy - ny * (r + 0.01), wz - nz * (r + 0.01))) { buried = true; break; }
          }
        }
        if (buried) { shut[side] = 1; continue; }
        corner[side] += len;
        // the face beyond must be deep enough to hold the same relief
        if (D > 0 && d < 0.6 && !O.round && thick > depth * 0.7) { open[side] += len; lim = Math.min(lim, thick / C.sc * 0.3); }
      }
      const span = [C.v1 - C.v0, C.v1 - C.v0, C.u1 - C.u0, C.u1 - C.u0];
      for (let s = 0; s < 4; s++) { if (shut[s]) continue; if (corner[s] > span[s] * 0.9) mask |= 1 << s; if (open[s] > span[s] * 0.97) mask |= 16 << s; }
      if (mask >> 4) hold = lim;
    }
    for (const t of list) for (let k = 0; k < 3; k++) {
      const i = idx[t * 3 + k], u = uv[i * 2], v = uv[i * 2 + 1], q = i * 4;
      shell[q] = hold; shell[q + 1] = mask; shell[q + 2] = -1;
      if (C.rect) { edge[q] = u - C.u0; edge[q + 1] = C.u1 - u; edge[q + 2] = v - C.v0; edge[q + 3] = C.v1 - v; }
    }
  });

  // Curvature of a rounded surface along its two texture axes, from how the normal turns across each triangle.
  function round(list, C) {
    const D = depth / C.sc, acc = new Map();
    for (const t of list) {
      const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
      const s1 = uv[b * 2] - uv[a * 2], t1 = uv[b * 2 + 1] - uv[a * 2 + 1], s2 = uv[c * 2] - uv[a * 2], t2 = uv[c * 2 + 1] - uv[a * 2 + 1];
      const det = s1 * t2 - s2 * t1; if (Math.abs(det) < 1e-9) continue;
      let ku = 0, kv = 0, lu = 0, lv = 0; const T = [0, 0, 0], S = [0, 0, 0], M = [0, 0, 0], N = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const p1 = pos[b * 3 + k] - pos[a * 3 + k], p2 = pos[c * 3 + k] - pos[a * 3 + k], n1 = nrm[b * 3 + k] - nrm[a * 3 + k], n2 = nrm[c * 3 + k] - nrm[a * 3 + k];
        T[k] = (p1 * t2 - p2 * t1) / det; S[k] = (p2 * s1 - p1 * s2) / det; M[k] = (n1 * t2 - n2 * t1) / det; N[k] = (n2 * s1 - n1 * s2) / det;
        lu += T[k] * T[k]; lv += S[k] * S[k]; ku += T[k] * M[k]; kv += S[k] * N[k];
      }
      ku /= Math.sqrt(lu) || 1; kv /= Math.sqrt(lv) || 1; const w = area[t];
      for (const i of [a, b, c]) { let r = acc.get(i); if (!r) acc.set(i, r = [0, 0, 0]); r[0] += ku * w; r[1] += kv * w; r[2] += w; }
    }
    for (const t of list) for (let k = 0; k < 3; k++) { const q = idx[t * 3 + k] * 4; shell[q] = Math.min(D, C.min * 0.25); shell[q + 1] = 0; shell[q + 2] = 0; }
    for (const [i, r] of acc) {
      const ku = Math.max(0, r[0] / (r[2] || 1)), kv = Math.max(0, r[1] / (r[2] || 1)), k = Math.max(ku, kv, 1e-4);
      shell[i * 4] = Math.min(D, 0.2 / k, C.min * 0.25);
      shell[i * 4 + 1] = ku; shell[i * 4 + 2] = kv;
    }
  }
  return { edge, shell };
}

// A box with its edges chamfered, centred on the origin. Returns flat-shaded triangles with one
// shared set of corners per face: { pos, nrm, idx }. The chamfer strips take blended normals so they read round.
export function chamferBox(w, h, d, b) {
  const H = [w / 2, h / 2, d / 2]; b = Math.min(b, Math.min(...H) * 0.8);
  const pos = [], nrm = [], idx = [];
  const vert = (sx, sy, sz, ax) => { // corner (sx,sy,sz) pulled in on every axis but `ax`
    const s = [sx, sy, sz], p = s.map((v, k) => v * (k === ax ? H[k] : H[k] - b));
    return p;
  };
  const quad = (P, N) => {
    const o = pos.length / 3;
    const u = [0, 1, 2].map(k => P[1][k] - P[0][k]), v = [0, 1, 2].map(k => P[2][k] - P[0][k]);
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const flip = c[0] * P[0][0] + c[1] * P[0][1] + c[2] * P[0][2] < 0;
    P.forEach((p, i) => { pos.push(...p); nrm.push(...N[i]); });
    const t = P.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    for (let i = 0; i < t.length; i += 3) idx.push(o + t[i], o + t[i + (flip ? 2 : 1)], o + t[i + (flip ? 1 : 2)]);
  };
  const axis = (k, s) => { const n = [0, 0, 0]; n[k] = s; return n; };
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => { const q = [0, 0, 0]; q[k] = s; q[(k + 1) % 3] = a; q[(k + 2) % 3] = c; return vert(...q, k); });
    quad(P, P.map(() => axis(k, s)));
  }
  for (let k = 0; k < 3; k++) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    const i = (k + 1) % 3, j = (k + 2) % 3, at = (e, ax) => { const q = [0, 0, 0]; q[k] = e; q[i] = s1; q[j] = s2; return vert(...q, ax); };
    quad([at(-1, i), at(1, i), at(1, j), at(-1, j)], [axis(i, s1), axis(i, s1), axis(j, s2), axis(j, s2)]);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) quad([0, 1, 2].map(k => vert(x, y, z, k)), [axis(0, x), axis(1, y), axis(2, z)]);
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint16Array(idx) };
}
