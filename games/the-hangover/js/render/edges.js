// Prepares arbitrary meshes for library surfaces: metre UVs where they are missing, and per-vertex
// distances to exposed edges, which drive silhouette clipping and edge wear.
//
// hgEdge  distances in metres to the exposed edge toward -u, +u, -v, +v (FAR when there is none)
// hgAux   x: deepest relief allowed (negative: do not clip), y: radius of a round surface,
//         z: 1 when analysed, w: wear on narrow bevel strips
import * as THREE from '../../vendor/three.js';

export const FAR = 100;
const BUILTIN = /^(Box|Plane|Cylinder|Sphere|Cone|Torus|Capsule|Circle|Ring|Lathe|Extrude|Shape|Tube|RoundedBox|Dodeca|Icosa|Octa|Tetra|Polyhedron)/;

function read(attr, n) {
  const out = new Float32Array(attr.count * n);
  if (!attr.isInterleavedBufferAttribute && !attr.normalized && attr.itemSize === n && attr.array instanceof Float32Array) { out.set(attr.array.subarray(0, out.length)); return out; }
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = attr.getComponent(i, k);
  return out;
}
function indices(g) {
  if (g.index) return g.index.array;
  const n = g.attributes.position.count, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; return a;
}

// How many UV units one metre spans, and whether UVs stay inside 0..1.
function measure(P, UV, I, s) {
  let wa = 0, ua = 0, inside = true; const step = Math.max(3, Math.floor(I.length / 3 / 400) * 3);
  for (let i = 0; i < UV.length; i += 2 * Math.max(1, (UV.length / 2000) | 0)) if (UV[i] < -0.01 || UV[i] > 1.01 || UV[i + 1] < -0.01 || UV[i + 1] > 1.01) { inside = false; break; }
  for (let t = 0; t + 2 < I.length; t += step) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const e1 = [(P[b * 3] - P[a * 3]) * s[0], (P[b * 3 + 1] - P[a * 3 + 1]) * s[1], (P[b * 3 + 2] - P[a * 3 + 2]) * s[2]];
    const e2 = [(P[c * 3] - P[a * 3]) * s[0], (P[c * 3 + 1] - P[a * 3 + 1]) * s[1], (P[c * 3 + 2] - P[a * 3 + 2]) * s[2]];
    wa += Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]);
    ua += Math.abs((UV[b * 2] - UV[a * 2]) * (UV[c * 2 + 1] - UV[a * 2 + 1]) - (UV[c * 2] - UV[a * 2]) * (UV[b * 2 + 1] - UV[a * 2 + 1]));
  }
  return { inside, density: wa > 0 ? Math.sqrt(ua / wa) : 0 };
}

export function needsUV(g, mode, s, trusted) {
  if (mode === 'uv') return !g.attributes.uv;
  if (mode === 'box' || mode === 'world') return true;
  if (!g.attributes.uv) return true;
  if (mode === 'fit') return false;
  if (trusted || g.userData.metres) return false;
  if (BUILTIN.test(g.type)) return true;
  const P = read(g.attributes.position, 3), UV = read(g.attributes.uv, 2);
  const m = measure(P, UV, indices(g), s);
  return m.density === 0 || (m.inside && (m.density < 0.7 || m.density > 1.4));
}

// Box projection in metres. Walls keep v pointing up.
function boxUV(g, P, N, s, off) {
  const n = P.length / 3, uv = new Float32Array(n * 2);
  const round = /^(Cylinder|Sphere|Cone|Capsule|Lathe)/.test(g.type) && g.attributes.uv;
  if (round) {
    const src = read(g.attributes.uv, 2), p = g.parameters || {};
    g.computeBoundingBox(); const b = g.boundingBox;
    const r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.5 * s[0], h = (b.max.y - b.min.y) * s[1];
    const circ = 2 * Math.PI * r * ((p.thetaLength ?? p.phiLength ?? Math.PI * 2) / (Math.PI * 2));
    for (let i = 0; i < n; i++) {
      if (Math.abs(N[i * 3 + 1]) > 0.95 && !/Sphere/.test(g.type)) { uv[i * 2] = P[i * 3] * s[0]; uv[i * 2 + 1] = -P[i * 3 + 2] * s[2]; }
      else { uv[i * 2] = src[i * 2] * circ; uv[i * 2 + 1] = src[i * 2 + 1] * (/Sphere/.test(g.type) ? Math.PI * r : h); }
    }
    return uv;
  }
  for (let i = 0; i < n; i++) {
    const x = P[i * 3] * s[0] + off[0], y = P[i * 3 + 1] * s[1] + off[1], z = P[i * 3 + 2] * s[2] + off[2];
    const ax = Math.abs(N[i * 3]), ay = Math.abs(N[i * 3 + 1]), az = Math.abs(N[i * 3 + 2]);
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = N[i * 3 + 1] > 0 ? -z : z; }
    else if (ax >= az) { u = N[i * 3] > 0 ? -z : z; v = y; }
    else { u = N[i * 3 + 2] > 0 ? x : -x; v = y; }
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  return uv;
}

// Stretches 0..1 across the bounds of each projection, for rugs and screens modelled with metre UVs.
function fitUV(P, N) {
  const n = P.length / 3, uv = boxUV({ type: '', attributes: {} }, P, N, [1, 1, 1], [0, 0, 0]);
  const lo = [[1e9, 1e9], [1e9, 1e9], [1e9, 1e9]], hi = [[-1e9, -1e9], [-1e9, -1e9], [-1e9, -1e9]], ax = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = Math.abs(N[i * 3]), y = Math.abs(N[i * 3 + 1]), z = Math.abs(N[i * 3 + 2]), a = ax[i] = y >= x && y >= z ? 1 : x >= z ? 0 : 2;
    for (let k = 0; k < 2; k++) { lo[a][k] = Math.min(lo[a][k], uv[i * 2 + k]); hi[a][k] = Math.max(hi[a][k], uv[i * 2 + k]); }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) uv[i * 2 + k] = (uv[i * 2 + k] - lo[ax[i]][k]) / Math.max(1e-6, hi[ax[i]][k] - lo[ax[i]][k]);
  return uv;
}

// Finds flat faces and their exposed edges.
export function analyse(P, N, UV, I, s = [1, 1, 1]) {
  const nv = P.length / 3, nt = (I.length / 3) | 0;
  const edge = new Float32Array(nv * 4).fill(FAR), aux = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) { aux[i * 4] = -0.1; aux[i * 4 + 2] = 1; }
  const X = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) X[i] = P[i] * s[i % 3];

  // weld
  const weld = new Int32Array(nv), map = new Map(); let nw = 0;
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(X[i * 3] * 2000)},${Math.round(X[i * 3 + 1] * 2000)},${Math.round(X[i * 3 + 2] * 2000)}`;
    let w = map.get(k); if (w === undefined) map.set(k, w = nw++); weld[i] = w;
  }
  const fn = new Float32Array(nt * 3), area = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const e1x = X[b] - X[a], e1y = X[b + 1] - X[a + 1], e1z = X[b + 2] - X[a + 2], e2x = X[c] - X[a], e2y = X[c + 1] - X[a + 1], e2z = X[c + 2] - X[a + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, l = Math.hypot(nx, ny, nz);
    area[t] = l / 2; if (l > 1e-12) { fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l; }
  }
  // adjacency: nb[t*3+k] is the triangle across edge k
  const nb = new Int32Array(nt * 3).fill(-1), open = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = weld[I[t * 3 + k]], b = weld[I[t * 3 + (k + 1) % 3]]; if (a === b) continue;
    const key = a < b ? a * nw + b : b * nw + a, o = open.get(key);
    if (o === undefined) open.set(key, t * 3 + k);
    else if (o >= 0) { nb[t * 3 + k] = (o / 3) | 0; nb[o] = t; open.set(key, -1); }
  }
  const dotN = (a, b) => fn[a * 3] * fn[b * 3] + fn[a * 3 + 1] * fn[b * 3 + 1] + fn[a * 3 + 2] * fn[b * 3 + 2];
  // >0 when neighbour o falls away behind triangle t
  const convex = (t, o) => {
    const a = I[t * 3] * 3; let d = 0;
    for (let k = 0; k < 3; k++) { const c = I[o * 3 + k] * 3; const h = (X[c] - X[a]) * fn[t * 3] + (X[c + 1] - X[a + 1]) * fn[t * 3 + 1] + (X[c + 2] - X[a + 2]) * fn[t * 3 + 2]; if (Math.abs(h) > Math.abs(d)) d = h; }
    return -d;
  };
  const smooth = (t, k, o) => { // shared smooth normals across the edge
    const a = I[t * 3 + k];
    for (let j = 0; j < 3; j++) { const b = I[o * 3 + j]; if (weld[b] === weld[a]) return b === a || N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2] > 0.999; }
    return false;
  };

  const reg = new Int32Array(nt).fill(-1), regions = [], stack = [];
  for (let t0 = 0; t0 < nt; t0++) {
    if (reg[t0] >= 0 || area[t0] <= 1e-10) continue;
    const id = regions.length, list = []; let A = 0; reg[t0] = id; stack.push(t0);
    while (stack.length) {
      const t = stack.pop(); list.push(t); A += area[t];
      for (let k = 0; k < 3; k++) { const o = nb[t * 3 + k]; if (o >= 0 && reg[o] < 0 && dotN(t0, o) > 0.9995) { reg[o] = id; stack.push(o); } }
    }
    regions.push({ list, A, t0 });
  }
  // extent of each region, roughly, to tell bevel strips from faces
  for (const r of regions) {
    let per = 0;
    for (const t of r.list) for (let k = 0; k < 3; k++) {
      const o = nb[t * 3 + k]; if (o >= 0 && reg[o] === reg[t]) continue;
      const a = I[t * 3 + k] * 3, b = I[t * 3 + (k + 1) % 3] * 3; per += Math.hypot(X[b] - X[a], X[b + 1] - X[a + 1], X[b + 2] - X[a + 2]);
    }
    r.width = per > 0 ? 2 * r.A / per : 0;
  }

  const done = new Uint8Array(nv);
  // round surfaces: gather smoothly joined small facets
  const curved = new Int32Array(regions.length).fill(-1);
  for (let i = 0; i < regions.length; i++) {
    if (curved[i] >= 0) continue;
    const r = regions[i]; let soft = false;
    for (const t of r.list) { for (let k = 0; k < 3; k++) { const o = nb[t * 3 + k]; if (o >= 0 && reg[o] !== i && reg[o] >= 0 && dotN(t, o) > 0.8 && smooth(t, k, o) && regions[reg[o]].width < 0.5 && r.width < 0.5) { soft = true; break; } } if (soft) break; }
    if (!soft) continue;
    const group = [i]; curved[i] = i; let cs = 0, cw = 0;
    for (let gi = 0; gi < group.length; gi++) {
      const R = regions[group[gi]];
      for (const t of R.list) for (let k = 0; k < 3; k++) {
        const o = nb[t * 3 + k]; if (o < 0 || reg[o] < 0 || reg[o] === group[gi]) continue;
        const d = dotN(t, o); if (d < 0.8 || !smooth(t, k, o)) continue;
        const Q = regions[reg[o]]; if (Q.width > 0.5 && Q.A > R.A * 4) continue;
        if (curved[reg[o]] < 0) { curved[reg[o]] = i; group.push(reg[o]); }
      }
      for (const t of R.list) for (let k = 0; k < 3; k++) { // curvature from the shading normals
        const a = I[t * 3 + k] * 3, b = I[t * 3 + (k + 1) % 3] * 3;
        const px = X[b] - X[a], py = X[b + 1] - X[a + 1], pz = X[b + 2] - X[a + 2], mx = N[b] - N[a], my = N[b + 1] - N[a + 1], mz = N[b + 2] - N[a + 2];
        const mm = mx * mx + my * my + mz * mz; if (mm < 1e-6) continue;
        cs += (px * mx + py * my + pz * mz); cw += mm;
      }
    }
    const rad = cw > 0 && cs / cw > 0 && cs / cw < 50 ? cs / cw : 0;
    const strip = rad > 0 && rad < 0.05;
    for (const gi of group) for (const t of regions[gi].list) for (let k = 0; k < 3; k++) {
      const v = I[t * 3 + k]; done[v] = 1;
      if (strip) { aux[v * 4] = -0.002; aux[v * 4 + 3] = 1; }
      else if (rad > 0) { aux[v * 4] = Math.min(0.1, rad * 0.15); aux[v * 4 + 1] = rad; }
      else aux[v * 4] = -0.03;
    }
  }

  for (let i = 0; i < regions.length; i++) {
    if (curved[i] >= 0) continue;
    const r = regions[i]; let big = r.t0; for (const t of r.list) if (area[t] > area[big]) big = t;
    const a = I[big * 3], b = I[big * 3 + 1], c = I[big * 3 + 2];
    const e1 = [X[b * 3] - X[a * 3], X[b * 3 + 1] - X[a * 3 + 1], X[b * 3 + 2] - X[a * 3 + 2]], e2 = [X[c * 3] - X[a * 3], X[c * 3 + 1] - X[a * 3 + 1], X[c * 3 + 2] - X[a * 3 + 2]];
    const du1 = UV[b * 2] - UV[a * 2], dv1 = UV[b * 2 + 1] - UV[a * 2 + 1], du2 = UV[c * 2] - UV[a * 2], dv2 = UV[c * 2 + 1] - UV[a * 2 + 1];
    const det = du1 * dv2 - du2 * dv1; if (Math.abs(det) < 1e-12) continue;
    let T = [0, 1, 2].map(k => (e1[k] * dv2 - e2[k] * dv1) / det), B = [0, 1, 2].map(k => (e2[k] * du1 - e1[k] * du2) / det);
    const lt = Math.hypot(...T), lb = Math.hypot(...B); if (lt < 1e-9 || lb < 1e-9) continue;
    T = T.map(v => v / lt); B = B.map(v => v / lb);
    const verts = new Set(); for (const t of r.list) for (let k = 0; k < 3; k++) verts.add(I[t * 3 + k]);
    const S = v => X[v * 3] * T[0] + X[v * 3 + 1] * T[1] + X[v * 3 + 2] * T[2], Q = v => X[v * 3] * B[0] + X[v * 3 + 1] * B[1] + X[v * 3 + 2] * B[2];
    let s0 = 1e9, s1 = -1e9, q0 = 1e9, q1 = -1e9;
    for (const v of verts) { const p = S(v), q = Q(v); if (p < s0) s0 = p; if (p > s1) s1 = p; if (q < q0) q0 = q; if (q > q1) q1 = q; }
    const w = s1 - s0, h = q1 - q0, fill = r.A / Math.max(w * h, 1e-12);

    // classify the boundary along each side
    const len = [0, 0, 0, 0], sharp = [0, 0, 0, 0], bev = [0, 0, 0, 0]; let thick = 1, bevCount = 0, sides = 0;
    const tol = Math.max(0.002, Math.min(w, h) * 0.01);
    for (const t of r.list) for (let k = 0; k < 3; k++) {
      const o = nb[t * 3 + k]; if (o >= 0 && reg[o] === i) continue;
      const va = I[t * 3 + k], vb = I[t * 3 + (k + 1) % 3];
      const sa = S(va), sb = S(vb), qa = Q(va), qb = Q(vb), L = Math.hypot(sb - sa, qb - qa);
      let kind = 0, depth = 1;
      if (o >= 0) {
        const d = dotN(t, o), cv = convex(t, o);
        if (cv > 1e-6 && (d < 0.97 || curved[reg[o]] >= 0)) {
          const O = regions[reg[o]];
          kind = d < 0.5 && !(curved[reg[o]] >= 0) ? 1 : 2; depth = cv;
          if (kind === 1 && O) depth = Math.max(cv, Math.min(O.width, 1));
        }
      }
      sides++; if (kind === 2) bevCount++;
      const side = Math.abs(sa - s0) < tol && Math.abs(sb - s0) < tol ? 0 : Math.abs(sa - s1) < tol && Math.abs(sb - s1) < tol ? 1 : Math.abs(qa - q0) < tol && Math.abs(qb - q0) < tol ? 2 : Math.abs(qa - q1) < tol && Math.abs(qb - q1) < tol ? 3 : -1;
      if (side < 0) continue;
      len[side] += L; if (kind === 1) { sharp[side] += L; thick = Math.min(thick, depth); } else if (kind === 2) bev[side] += L;
    }
    const thin = Math.min(w, h);
    if (thin < 0.035 && bevCount > 0 && Math.max(w, h) > thin * 3) { // a chamfer strip
      for (const v of verts) if (!done[v]) { aux[v * 4] = -0.002; aux[v * 4 + 3] = 0.8; done[v] = 1; }
      continue;
    }
    const full = [h, h, w, w], on = [0, 1, 2, 3].map(k => fill > 0.9 && len[k] > full[k] * 0.8 && sharp[k] + bev[k] > len[k] * 0.9);
    const clip = on.some((o, k) => o) && [0, 1, 2, 3].every(k => !on[k] || sharp[k] > len[k] * 0.9);
    let lim = Math.min(0.12, thin * 0.3, thick * 0.45);
    lim = Math.max(lim, 0.0005);
    for (const v of verts) {
      if (done[v]) continue; done[v] = 1;
      const p = S(v), q = Q(v);
      if (on[0]) edge[v * 4] = p - s0; if (on[1]) edge[v * 4 + 1] = s1 - p; if (on[2]) edge[v * 4 + 2] = q - q0; if (on[3]) edge[v * 4 + 3] = q1 - q;
      aux[v * 4] = clip ? lim : -lim;
    }
  }
  return { edge, aux };
}

// A view of `g` that shares its buffers and adds ours.
function derive(g) {
  const d = new THREE.BufferGeometry();
  for (const k in g.attributes) d.setAttribute(k, g.attributes[k]);
  d.setIndex(g.index); d.groups = g.groups; d.morphAttributes = g.morphAttributes; d.morphTargetsRelative = g.morphTargetsRelative;
  d.drawRange = g.drawRange; d.boundingBox = g.boundingBox; d.boundingSphere = g.boundingSphere; d.userData = { ...g.userData, derived: g };
  if (!d.boundingSphere) d.computeBoundingSphere();
  return d;
}

const cache = new WeakMap();
const _s = new THREE.Vector3(), _p = new THREE.Vector3();
export const LIMIT = { tris: 250000 };

// Returns the geometry to draw for this mesh.
export function prepare(mesh, g, info) {
  if (!g.attributes.position || g.attributes.hgAux || mesh.isSkinnedMesh || g.isInstancedBufferGeometry || g.morphAttributes.position) return g;
  if (g.attributes.position.usage === THREE.DynamicDrawUsage) return g;
  let per = cache.get(g);
  if (!per) { per = { byMesh: new WeakMap(), byKey: new Map() }; cache.set(g, per); g.addEventListener('dispose', () => { for (const d of per.byKey.values()) if (d !== g) { for (const k in g.attributes) if (d.attributes[k] === g.attributes[k]) d.deleteAttribute(k); if (d.index === g.index) d.setIndex(null); d.dispose(); } cache.delete(g); }); }
  const hit = per.byMesh.get(mesh); if (hit && hit.info === info.prep) return hit.g;
  _s.setFromMatrixScale(mesh.matrixWorld);
  const s = [_s.x, _s.y, _s.z].map(v => Math.round(Math.abs(v) * 100) / 100 || 1);
  const mode = info.mapping, trusted = !!g.userData.metres;
  const sk = s.join();
  let gen = needsUV(g, mode, s, trusted);
  if (mode === 'fit' && g.attributes.uv && trusted) {
    const m = measure(read(g.attributes.position, 3), read(g.attributes.uv, 2), indices(g), s); gen = !m.inside;
  }
  const world = mode === 'world'; if (world) _p.setFromMatrixPosition(mesh.matrixWorld);
  const key = `${gen ? (mode === 'fit' ? 'fit' : 'box') : 'uv'}|${sk}|${info.edges ? 1 : 0}${world ? '|' + _p.toArray().map(v => v.toFixed(2)) : ''}`;
  let d = per.byKey.get(key);
  if (!d) {
    const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const edges = info.edges && tris <= LIMIT.tris;
    if (!gen && !edges) d = g;
    else {
      d = derive(g);
      if (!g.attributes.normal) { d.computeVertexNormals(); }
      const P = read(g.attributes.position, 3), N = read(d.attributes.normal, 3);
      let UV;
      if (gen) { UV = mode === 'fit' ? fitUV(P, N) : boxUV(g, P, N, s, world ? _p.toArray() : [0, 0, 0]); d.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); d.deleteAttribute('tangent'); }
      if (edges) {
        UV ||= read(g.attributes.uv, 2);
        const { edge, aux } = analyse(P, N, UV, indices(g), s);
        d.setAttribute('hgEdge', new THREE.BufferAttribute(edge, 4)); d.setAttribute('hgAux', new THREE.BufferAttribute(aux, 4));
      }
    }
    per.byKey.set(key, d);
  }
  per.byMesh.set(mesh, { g: d, info: info.prep });
  return d;
}
