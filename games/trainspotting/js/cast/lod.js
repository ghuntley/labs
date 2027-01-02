// A lighter copy of a character for when it stands far off or in a crowd: one simplified mesh, drawn in one call,
// wearing the same textures and moved by the same skeleton. Built on demand from the full mesh.

// Half-edge collapse by quadric error. Vertices only ever merge into a neighbour, so every survivor keeps its
// own texture coordinates and skin weights. Returns a new index list over the same vertices.
// `keep` (optional, per vertex) makes an area dearer to simplify.
export function simplify(...a) { const it = simplifying(...a); for (;;) { const r = it.next(); if (r.done) return r.value; } }
// The same, pausing now and then so that the work can be spread over several frames.
function* simplifying(pos, idx, target, keep = null) {
  const nv = pos.length / 3, nt = (idx.length / 3) | 0;
  if (nt <= target) return idx;
  // weld vertices split along texture seams
  const weld = new Int32Array(nv), map = new Map(), P = [];
  for (let i = 0; i < nv; i++) {
    const x = Math.round(pos[i * 3] * 4000), y = Math.round(pos[i * 3 + 1] * 4000), z = Math.round(pos[i * 3 + 2] * 4000);
    const key = (x + 8192) * 268435456 + (y + 8192) * 16384 + (z + 8192);
    let w = map.get(key); if (w === undefined) { w = P.length / 3; map.set(key, w); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); }
    weld[i] = w;
  }
  const nw = P.length / 3, W = new Int32Array(nt * 3), C = Int32Array.from(idx), alive = new Uint8Array(nt).fill(1);
  const faces = Array.from({ length: nw }, () => []), Q = new Float64Array(nw * 10), wt = new Float32Array(nw).fill(1);
  if (keep) for (let i = 0; i < nv; i++) wt[weld[i]] = Math.max(wt[weld[i]], keep[i]);
  const addQ = (v, a, b, c, d, k) => { const o = v * 10; Q[o] += a * a * k; Q[o + 1] += a * b * k; Q[o + 2] += a * c * k; Q[o + 3] += a * d * k; Q[o + 4] += b * b * k; Q[o + 5] += b * c * k; Q[o + 6] += b * d * k; Q[o + 7] += c * c * k; Q[o + 8] += c * d * k; Q[o + 9] += d * d * k; };
  const N = new Float64Array(3);
  const normal = (a, b, c) => {
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
    N[0] = uy * vz - uz * vy; N[1] = uz * vx - ux * vz; N[2] = ux * vy - uy * vx; return Math.hypot(N[0], N[1], N[2]);
  };
  const edges = new Map(); let count = 0;
  const ek = (a, b) => (a < b ? a * nw + b : b * nw + a);
  for (let t = 0; t < nt; t++) {
    const a = W[t * 3] = weld[idx[t * 3]], b = W[t * 3 + 1] = weld[idx[t * 3 + 1]], c = W[t * 3 + 2] = weld[idx[t * 3 + 2]];
    if (a === b || b === c || a === c) { alive[t] = 0; continue; }
    count++; faces[a].push(t); faces[b].push(t); faces[c].push(t);
    const l = normal(a, b, c); if (l > 1e-12) { const x = N[0] / l, y = N[1] / l, z = N[2] / l, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]); for (const v of [a, b, c]) addQ(v, x, y, z, d, l * 50 * wt[v]); }
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = ek(u, v), e = edges.get(k); if (e) e.n++; else edges.set(k, { u, v, t, n: 1 }); }
  }
  if (count <= target) return idx;
  // hold open borders in place
  for (const e of edges.values()) {
    if (e.n !== 1) continue;
    const t = e.t, l = normal(W[t * 3], W[t * 3 + 1], W[t * 3 + 2]) || 1, ex = P[e.v * 3] - P[e.u * 3], ey = P[e.v * 3 + 1] - P[e.u * 3 + 1], ez = P[e.v * 3 + 2] - P[e.u * 3 + 2];
    let x = ey * N[2] - ez * N[1], y = ez * N[0] - ex * N[2], z = ex * N[1] - ey * N[0]; const m = Math.hypot(x, y, z) || 1; x /= m; y /= m; z /= m;
    const d = -(x * P[e.u * 3] + y * P[e.u * 3 + 1] + z * P[e.u * 3 + 2]), k = (ex * ex + ey * ey + ez * ez) * 400 + l;
    addQ(e.u, x, y, z, d, k); addQ(e.v, x, y, z, d, k);
  }
  const cost = (a, b) => {
    const x = P[b * 3], y = P[b * 3 + 1], z = P[b * 3 + 2], i = a * 10, j = b * 10, q = k => Q[i + k] + Q[j + k];
    const e = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
    const dx = P[a * 3] - x, dy = P[a * 3 + 1] - y, dz = P[a * 3 + 2] - z;
    return Math.max(0, e) + (dx * dx + dy * dy + dz * dz) * 0.002 * wt[a];
  };
  // binary heap of [cost, from, to, stamp]
  const H = [], stamp = new Int32Array(nw);
  const push = e => { let i = H.length; H.push(e); while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= e[0]) break; H[i] = H[p]; i = p; } H[i] = e; };
  const pop = () => { const top = H[0], e = H.pop(), n = H.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return top; };
  const offer = (a, b) => { const c1 = cost(a, b), c2 = cost(b, a); if (c1 <= c2) push([c1, a, b, stamp[a] + stamp[b]]); else push([c2, b, a, stamp[a] + stamp[b]]); };
  for (const e of edges.values()) offer(e.u, e.v);

  const has = (t, v) => W[t * 3] === v || W[t * 3 + 1] === v || W[t * 3 + 2] === v;
  yield; let tick = 0;
  while (count > target && H.length) {
    if (++tick % 400 === 0) yield;
    const [, a, b, s] = pop();
    if (s !== stamp[a] + stamp[b] || !faces[a].length) continue;
    // refuse collapses that fold a face over
    let ok = true, shared = 0;
    for (const t of faces[a]) {
      if (!alive[t]) continue;
      if (has(t, b)) { shared++; continue; }
      const i0 = W[t * 3], i1 = W[t * 3 + 1], i2 = W[t * 3 + 2], l0 = normal(i0, i1, i2), x = N[0], y = N[1], z = N[2];
      const l1 = normal(i0 === a ? b : i0, i1 === a ? b : i1, i2 === a ? b : i2);
      if (l1 < 1e-12 || (x * N[0] + y * N[1] + z * N[2]) < 0.3 * l0 * l1) { ok = false; break; }
    }
    if (!ok || !shared) continue;
    // each side of a seam takes the corner of `b` that lies on its own side
    const side = new Map(); let any = -1;
    for (const t of faces[a]) {
      if (!alive[t] || !has(t, b)) continue;
      let ca = -1, cb = -1; for (let k = 0; k < 3; k++) { if (W[t * 3 + k] === a) ca = C[t * 3 + k]; else if (W[t * 3 + k] === b) cb = C[t * 3 + k]; }
      side.set(ca, cb); any = cb; alive[t] = 0; count--;
    }
    for (const t of faces[a]) {
      if (!alive[t]) continue;
      for (let k = 0; k < 3; k++) if (W[t * 3 + k] === a) { W[t * 3 + k] = b; C[t * 3 + k] = side.get(C[t * 3 + k]) ?? any; }
      faces[b].push(t);
    }
    faces[a] = []; faces[b] = faces[b].filter(t => alive[t]);
    for (let k = 0; k < 10; k++) Q[b * 10 + k] += Q[a * 10 + k];
    stamp[a] += 100000; stamp[b]++;
    const seen = new Set();
    for (const t of faces[b]) for (let k = 0; k < 3; k++) { const v = W[t * 3 + k]; if (v !== b && !seen.has(v)) { seen.add(v); offer(v, b); } }
  }
  const out = new Uint32Array(count * 3); let o = 0;
  for (let t = 0; t < nt; t++) if (alive[t]) { out[o++] = C[t * 3]; out[o++] = C[t * 3 + 1]; out[o++] = C[t * 3 + 2]; }
  return out;
}

// Splits triangles into connected pieces and keeps every `step`th piece, for thinning loose hair.
export function thin(idx, nv, step) {
  const up = new Int32Array(nv); for (let i = 0; i < nv; i++) up[i] = i;
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < idx.length; t += 3) { up[find(idx[t + 1])] = find(idx[t]); up[find(idx[t + 2])] = find(idx[t]); }
  const order = new Map(), out = [];
  for (let t = 0; t < idx.length; t += 3) {
    const r = find(idx[t]); let n = order.get(r); if (n === undefined) order.set(r, n = order.size);
    if (n % step === 0) out.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  return out;
}

// Share of triangles kept for each kind of part.
const SHARE = { body: 0.3, head: 0.2, cloth: 0.35, kit: 0.3, extra: 0.3 };

// Merges the parts of a loaded character into one lighter geometry. Each vertex names the texture it wears
// in `slot`: 0 body, 1 head, 2 hair, 3 plain colour. Returns null when the parts do not fit that scheme.
export function* merge(THREE, parts) {
  const maps = [null, null, null], list = [];
  for (const p of parts) {
    const g = p.g, A = g.attributes, pos = A.position.array, n = pos.length / 3;
    let idx = g.index.array, slot = 3;
    if (p.kind === 'body' || p.kind === 'head' || p.kind === 'hair') {
      slot = p.kind === 'body' ? 0 : p.kind === 'head' ? 1 : 2;
      if (maps[slot] || !p.m.map) return null;
      maps[slot] = p.m.map;
    } else if (p.kind !== 'cloth' && p.kind !== 'kit') continue; // small extras such as a stethoscope go unseen at this range
    if (A.hollow) { // nothing inside the mouth shows from afar
      const h = A.hollow, keep = []; for (let t = 0; t < idx.length; t += 3) if (!h.getX(idx[t])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
      idx = keep;
    }
    if (p.keep) { /* already as light as it gets */ }
    else if (slot === 2) { const k = Math.ceil(idx.length / 3 / 700); if (k > 1) idx = thin(idx, n, k); }
    else idx = yield* simplifying(pos, idx, Math.max(60, Math.round(idx.length / 3 * (SHARE[p.kind] || 0.3))));
    list.push({ p, A, idx, slot, n });
  }
  if (!maps[0] || !maps[1]) return null;
  let nv = 0, ni = 0;
  for (const L of list) { L.re = new Int32Array(L.n).fill(-1); L.used = []; for (const i of L.idx) if (L.re[i] < 0) { L.re[i] = nv + L.used.length; L.used.push(i); } nv += L.used.length; ni += L.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3).fill(1), skin = new Float32Array(nv), slot = new Float32Array(nv);
  const ji = new Uint8Array(nv * 4), jw = new Uint8Array(nv * 4), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let o = 0;
  for (const { p, A, idx, slot: s, re, used } of list) {
    // plain cloth wears the mean of its weave
    const gain = p.gain || 1;
    for (const i of used) {
      const j = re[i];
      for (let k = 0; k < 3; k++) { pos[j * 3 + k] = A.position.array[i * 3 + k]; nor[j * 3 + k] = A.normal.array[i * 3 + k] / 127; if (A.color) col[j * 3 + k] = Math.min(1, A.color.array[i * 3 + k] * gain); }
      uv[j * 2] = A.uv.array[i * 2]; uv[j * 2 + 1] = A.uv.array[i * 2 + 1];
      for (let k = 0; k < 4; k++) { ji[j * 4 + k] = A.skinIndex.array[i * 4 + k]; jw[j * 4 + k] = A.skinWeight.array[i * 4 + k]; }
      if (A.skin && s < 2) skin[j] = A.skin.array[i] / 255;
      slot[j] = s;
    }
    for (const i of idx) index[o++] = re[i];
  }
  const g = new THREE.BufferGeometry(), at = (k, a, n, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, n, !!norm));
  at('position', pos, 3); at('normal', nor, 3); at('uv', uv, 2); at('color', col, 3); at('skin', skin, 1); at('slot', slot, 1); at('skinIndex', ji, 4); at('skinWeight', jw, 4, true);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  return { g, maps };
}
