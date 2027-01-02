// Level of detail and culling for the busier finale sets: simplified index buffers, instanced
// scatter with near and far versions, and shadow-only stand-ins.
import * as THREE from '../../../vendor/three.module.min.js';

// Reduce a triangle list to about `target` triangles by collapsing edges onto surviving vertices
// (quadric error). Only indices change, so every per-vertex attribute stays valid.
// region(i) optionally labels vertices; collapsing across labels costs extra.
export function simplify(pos, index, target, region) {
  const nv = pos.count;
  // weld by position
  const key = new Map(), W = new Int32Array(nv), P = [];
  for (let i = 0; i < nv; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}`;
    let w = key.get(k); if (w === undefined) { w = P.length / 3; key.set(k, w); P.push(x, y, z); } W[i] = w;
  }
  const nw = P.length / 3, T = Array.from(index), nt = T.length / 3;
  const alive = new Uint8Array(nt).fill(1), faces = Array.from({ length: nw }, () => []), Q = new Float64Array(nw * 10), lab = new Int32Array(nw).fill(-1);
  let live = 0;
  const plane = (w, a, b, c, d, s) => { const o = w * 10; Q[o] += a * a * s; Q[o + 1] += a * b * s; Q[o + 2] += a * c * s; Q[o + 3] += a * d * s; Q[o + 4] += b * b * s; Q[o + 5] += b * c * s; Q[o + 6] += b * d * s; Q[o + 7] += c * c * s; Q[o + 8] += c * d * s; Q[o + 9] += d * d * s; };
  const nrm = (a, b, c, out) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx; const l = Math.hypot(out[0], out[1], out[2]);
    if (l > 1e-12) { out[0] /= l; out[1] /= l; out[2] /= l; } return l / 2;
  };
  const n0 = [0, 0, 0], n1 = [0, 0, 0], edges = new Map();
  for (let t = 0; t < nt; t++) {
    const a = W[T[t * 3]], b = W[T[t * 3 + 1]], c = W[T[t * 3 + 2]], area = nrm(a, b, c, n0);
    if (a === b || b === c || a === c || area < 1e-10) { alive[t] = 0; continue; }
    live++; const d = -(n0[0] * P[a * 3] + n0[1] * P[a * 3 + 1] + n0[2] * P[a * 3 + 2]);
    for (let j = 0; j < 3; j++) {
      const u = W[T[t * 3 + j]], v = W[T[t * 3 + (j + 1) % 3]]; faces[u].push(t); plane(u, n0[0], n0[1], n0[2], d, area * 100);
      if (region) lab[u] = region(T[t * 3 + j]);
      const e = u < v ? u * nw + v : v * nw + u, f = edges.get(e); if (f) f.n++; else edges.set(e, { n: 1, u, v, t, nx: n0[0], ny: n0[1], nz: n0[2] });
    }
  }
  // hold open borders in place
  for (const e of edges.values()) if (e.n === 1) {
    const ex = P[e.v * 3] - P[e.u * 3], ey = P[e.v * 3 + 1] - P[e.u * 3 + 1], ez = P[e.v * 3 + 2] - P[e.u * 3 + 2];
    let a = ey * e.nz - ez * e.ny, b = ez * e.nx - ex * e.nz, c = ex * e.ny - ey * e.nx; const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
    const d = -(a * P[e.u * 3] + b * P[e.u * 3 + 1] + c * P[e.u * 3 + 2]); plane(e.u, a, b, c, d, l * l * 300); plane(e.v, a, b, c, d, l * l * 300);
  }
  const cost = (u, v) => {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], o = u * 10, p = v * 10, q = i => Q[o + i] + Q[p + i];
    let e = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
    e = Math.max(0, e) + 0.05 * ((x - P[u * 3]) ** 2 + (y - P[u * 3 + 1]) ** 2 + (z - P[u * 3 + 2]) ** 2);
    return lab[u] !== lab[v] ? e * 3 + 0.002 : e;
  };
  // binary heap of candidate collapses
  const H = [], ver = new Int32Array(nw);
  const push = (c, u, v) => { let i = H.length; H.push({ c, u, v, a: ver[u], b: ver[v] }); while (i) { const p = (i - 1) >> 1; if (H[p].c <= H[i].c) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
  const pop = () => { const top = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (;;) { const a = i * 2 + 1, b = a + 1; let m = i; if (a < H.length && H[a].c < H[m].c) m = a; if (b < H.length && H[b].c < H[m].c) m = b; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return top; };
  const offer = (u, v) => { const a = cost(u, v), b = cost(v, u); if (a <= b) push(a, u, v); else push(b, v, u); };
  for (const e of edges.values()) offer(e.u, e.v);
  const corner = (t, w) => (W[T[t * 3]] === w ? 0 : W[T[t * 3 + 1]] === w ? 1 : W[T[t * 3 + 2]] === w ? 2 : -1);
  while (live > target && H.length) {
    const { u, v, a, b } = pop(); if (a !== ver[u] || b !== ver[v]) continue;
    // pick the attribute vertex at v that best matches each label at u
    const at = new Map(); let any = -1, ok = true;
    for (const t of faces[u]) {
      const j = corner(t, v); if (j >= 0) { const i = T[t * 3 + j]; any = i; if (region) at.set(region(i), i); continue; }
      const w0 = W[T[t * 3]], w1 = W[T[t * 3 + 1]], w2 = W[T[t * 3 + 2]];
      nrm(w0, w1, w2, n0); const ar = nrm(w0 === u ? v : w0, w1 === u ? v : w1, w2 === u ? v : w2, n1);
      if (ar > 1e-9 && n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0.2) { ok = false; break; }
    }
    if (!ok || any < 0) continue;
    if (region) for (const t of faces[v]) { const i = T[t * 3 + corner(t, v)]; if (!at.has(region(i))) at.set(region(i), i); }
    const keep = faces[v].filter(t => corner(t, u) < 0);
    for (const t of faces[u]) {
      if (corner(t, v) >= 0) { alive[t] = 0; live--; for (let j = 0; j < 3; j++) { const w = W[T[t * 3 + j]]; if (w !== u && w !== v) faces[w] = faces[w].filter(s => s !== t); } continue; }
      const j = t * 3 + corner(t, u); T[j] = region ? at.get(region(T[j])) ?? any : any; keep.push(t);
    }
    faces[v] = keep; faces[u] = []; ver[u]++; ver[v]++;
    for (let i = 0; i < 10; i++) Q[v * 10 + i] += Q[u * 10 + i];
    const seen = new Set([v]);
    for (const t of keep) for (let j = 0; j < 3; j++) { const w = W[T[t * 3 + j]]; if (!seen.has(w)) { seen.add(w); offer(v, w); } }
  }
  const out = []; for (let t = 0; t < nt; t++) if (alive[t]) out.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]);
  return nv > 65535 ? Uint32Array.from(out) : Uint16Array.from(out);
}

// Frustum test shared by everything culled this frame.
export function viewer(cam) {
  const F = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Sphere(), fwd = new THREE.Vector3();
  return {
    pos: cam.position, fwd, zoom: 1,
    update() { cam.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); cam.getWorldDirection(fwd); this.zoom = Math.min(1.5, Math.max(0.4, Math.tan(cam.fov * Math.PI / 360) / 0.466)); return this; },
    sees(x, y, z, r) { S.center.set(x, y, z); S.radius = r; return F.intersectsSphere(S); },
    // distance scaled by the lens, for choosing detail
    dist(x, y, z) { const p = cam.position; return Math.hypot(x - p.x, y - p.y, z - p.z) * this.zoom; },
  };
}

// Repeated props with a near and a far version. near/far: InstancedMesh[] holding the same placements.
// Only placements in view are drawn. o: {near: metres, far: metres, r: bounding radius, y: centre height}
export function scatter(near, far, o = {}) {
  const src = near[0], n = src.count, m = new THREE.Matrix4(), v = new THREE.Vector3();
  const mats = near.map(im => im.instanceMatrix.array.slice()), at = [], state = new Int8Array(n).fill(-1);
  for (let i = 0; i < n; i++) { src.getMatrixAt(i, m); v.set(0, o.y ?? 1, 0).applyMatrix4(m); at.push([v.x, v.y, v.z]); }
  const fm = far ? far.map(im => im.instanceMatrix.array.slice()) : null;
  // The shared surface finish keys its pattern to the instance slot, which shifts as placements are culled.
  for (const im of [...near, ...(far || [])]) { im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.userData.finish = false; }
  if (far) for (const im of far) { im.visible = false; im.userData.noGI = true; }
  const lim = o.near ?? 16, max = o.far ?? 1e9, r = o.r ?? 2.5;
  return {
    at,
    update(V, on = true) {
      let dirty = false;
      for (let i = 0; i < n; i++) {
        const [x, y, z] = at[i]; let s = 0;
        if (on && V.sees(x, y, z, r)) { const d = V.dist(x, y, z); if (d < max) s = !far || d < lim * (state[i] === 1 ? 1.1 : 1) ? 1 : 2; }
        if (s !== state[i]) { state[i] = s; dirty = true; }
      }
      if (!dirty) return;
      const fill = (list, M, want) => list.forEach((im, k) => {
        let c = 0; const A = im.instanceMatrix.array;
        for (let i = 0; i < n; i++) if (state[i] === want) { A.set(M[k].subarray(i * 16, i * 16 + 16), c * 16); c++; }
        im.count = c; im.visible = c > 0; if (c) im.instanceMatrix.needsUpdate = true;
      });
      fill(near, mats, 1); if (far) fill(far, fm, 2);
    },
  };
}

// Turn a mesh into one that only casts shadows. Front-sided like the geometry it replaces, so
// single-sided walls shade the same way.
let hidden = null;
export function asShadow(m) {
  if (!hidden) { hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }); hidden.userData.noMx = true; hidden.name = 'shade'; }
  m.material = hidden; m.castShadow = true; m.receiveShadow = false; m.userData.noGI = true; m.userData.noAO = true;
  m.userData.fxSurface = 'shade'; // keeps it out of the relief analysis, where it would pass for solid
  // nothing is submitted outside the shadow passes
  const g = m.geometry; g.setDrawRange(0, 0);
  m.onBeforeShadow = () => { g.drawRange.count = Infinity; }; m.onAfterShadow = () => { g.drawRange.count = 0; };
  return m;
}
export function shadowOnly(geo, count) {
  const m = asShadow(count ? new THREE.InstancedMesh(geo, undefined, count) : new THREE.Mesh(geo)); m.name = 'shadow'; m.matrixAutoUpdate = false; return m;
}

// Keep the cost of figures in check on lower tiers. Passers-by are not drawn far away or outside
// the space in play, only the nearest few cast shadows, and small parts and held props cast none.
// Call from a set's update, after the view has placed the figures.
export function trimFigures(V, q) {
  const [far, shade, near, most] = [[30, 0, 0, 0], [32, 12, 0, 0], [38, 16, 12, 3], [45, 20, 13, 4], [80, 40, 30, 99]][q.detail] || [38, 16, 12, 3];
  const cam = V.R.camera.position, lean = q.detail < 4, list = [];
  const set = (f, cast) => {
    const u = f.root.userData; if (u.finCast === cast) return; u.finCast = cast;
    f.root.traverse(m => {
      if (!m.isMesh) return; m.userData.finCast ??= m.castShadow;
      const small = lean && (!m.isSkinnedMesh || (m.name === 'hair' && f.fixedLod === 2));
      m.castShadow = cast && m.userData.finCast && !small;
    });
  };
  return (g, sees) => {
    list.length = 0;
    for (const a of g.actors.values()) {
      if (!a.visible) continue;
      const f = V.figure(a); if (!f) continue;
      if (a === g.player) { set(f, true); continue; }
      const d = Math.hypot(a.pos[0] - cam.x, a.pos[2] - cam.z);
      if ((sees && !sees(a.pos)) || (a.data.lod !== undefined && d > far)) { f.root.visible = false; continue; }
      if (a.data.lod !== undefined) { f.finD = d; list.push(f); } else set(f, d < shade);
    }
    list.sort((a, b) => a.finD - b.finD);
    list.forEach((f, i) => set(f, i < most && f.finD < near));
  };
}
