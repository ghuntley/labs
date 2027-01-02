// Runtime GI for scenes without a bake: voxelise, light the voxels, gather into a coarse irradiance volume.
import * as THREE from '../three.js';
import { luminance } from '../core/lighting.js';
import { describe, hostLights, skipReason, readAttr, readIndex } from './capture.js';
import { Field } from './volume.js';

const tick = () => new Promise(r => setTimeout(r, 0));

export function voxelise(root, b, res, filter) {
  const ext = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], cs = Math.max(...ext) / res;
  const [nx, ny, nz] = ext.map(e => Math.max(2, Math.ceil(e / cs))), n = nx * ny * nz;
  const alb = new Float32Array(n * 3), nrm = new Float32Array(n * 3), emi = new Float32Array(n * 3), cnt = new Float32Array(n);
  const M = new THREE.Matrix4(), cache = new Map();
  root.updateMatrixWorld(true);
  const splat = (g, mw, d, colors) => {
    const P = readAttr(g.attributes.position, 3), I = readIndex(g), e = mw.elements, C = colors && g.attributes.color ? readAttr(g.attributes.color, 3) : null;
    const W = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; W[i] = (e[0] * x + e[4] * y + e[8] * z + e[12] - b[0]) / cs; W[i + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13] - b[1]) / cs; W[i + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14] - b[2]) / cs; }
    const A = d.avg.map(v => Math.min(0.9, v)), E = d.emissive || [0, 0, 0];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, c = I[t + 1] * 3, f = I[t + 2] * 3;
      const ux = W[c] - W[a], uy = W[c + 1] - W[a + 1], uz = W[c + 2] - W[a + 2], vx = W[f] - W[a], vy = W[f + 1] - W[a + 1], vz = W[f + 2] - W[a + 2];
      if (Math.max(W[a], W[c], W[f]) < 0 || Math.min(W[a], W[c], W[f]) > nx || Math.max(W[a + 1], W[c + 1], W[f + 1]) < 0 || Math.min(W[a + 1], W[c + 1], W[f + 1]) > ny || Math.max(W[a + 2], W[c + 2], W[f + 2]) < 0 || Math.min(W[a + 2], W[c + 2], W[f + 2]) > nz) continue;
      let qx = uy * vz - uz * vy, qy = uz * vx - ux * vz, qz = ux * vy - uy * vx; const l = Math.hypot(qx, qy, qz); if (l < 1e-9) continue; qx /= l; qy /= l; qz /= l;
      const s = Math.min(256, Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) * 1.5)));
      const cr = C ? C[a] : 1, cg = C ? C[a + 1] : 1, cb = C ? C[a + 2] : 1;
      for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) {
        const p = i / s, q = j / s, x = Math.floor(W[a] + ux * p + vx * q), y = Math.floor(W[a + 1] + uy * p + vy * q), z = Math.floor(W[a + 2] + uz * p + vz * q);
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
        const k = x + nx * (y + ny * z); cnt[k]++;
        alb[k * 3] += A[0] * cr; alb[k * 3 + 1] += A[1] * cg; alb[k * 3 + 2] += A[2] * cb;
        nrm[k * 3] += qx; nrm[k * 3 + 1] += qy; nrm[k * 3 + 2] += qz;
        emi[k * 3] += E[0]; emi[k * 3 + 1] += E[1]; emi[k * 3 + 2] += E[2];
      }
    }
  };
  root.traverseVisible(o => {
    if (!o.isMesh || skipReason(o) || filter?.(o) === false) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!cache.has(m)) cache.set(m, describe(m));
    const d = cache.get(m); if (!d || d.kind === 'glass' || d.kind === 'decal') return;
    if (o.isInstancedMesh) for (let i = 0; i < Math.min(o.count, 500); i++) { o.getMatrixAt(i, M); splat(o.geometry, M.premultiply(o.matrixWorld), d, m.vertexColors); }
    else splat(o.geometry, o.matrixWorld, d, m.vertexColors);
  });
  for (let k = 0; k < n; k++) if (cnt[k]) { for (let c = 0; c < 3; c++) { alb[k * 3 + c] /= cnt[k]; emi[k * 3 + c] /= cnt[k]; } const l = Math.hypot(nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]) || 1; for (let c = 0; c < 3; c++) nrm[k * 3 + c] /= l; }
  return { b, cs, nx, ny, nz, n, alb, nrm, emi, cnt };
}

// Marches in voxel units. Returns the hit voxel or -1; `dist.t` receives the distance.
function march(G, x, y, z, dx, dy, dz, max, dist) {
  const st = 0.7; let t = 0;
  for (; t < max; t += st) {
    const i = Math.floor(x + dx * t), j = Math.floor(y + dy * t), k = Math.floor(z + dz * t);
    if (i < 0 || j < 0 || k < 0 || i >= G.nx || j >= G.ny || k >= G.nz) { dist.t = t; return -1; }
    const v = i + G.nx * (j + G.ny * k); if (G.cnt[v]) { dist.t = t; return v; }
  }
  dist.t = t; return -1;
}

export async function solveVolume(root, o = {}) {
  const H = hostLights(o.lightRoot || root);
  let b = o.bounds;
  if (!b) { const B = new THREE.Box3().setFromObject(root); b = [...B.min.toArray(), ...B.max.toArray()]; }
  else if (b.isBox3) b = [...b.min.toArray(), ...b.max.toArray()];
  const G = voxelise(root, b, o.res || 64, o.filter);
  const lights = (o.lights || H.lights).slice(0, 64), sun = o.sun === undefined ? H.sun : o.sun;
  const skyUp = o.sky?.up || o.skyUp || (H.sky ? H.sky.zenith.map(v => v * Math.PI) : [0.6, 0.7, 0.9]), skyDn = o.sky?.down || o.skyDown || (H.sky ? H.sky.ground.map(v => v * Math.PI) : [0.2, 0.18, 0.16]);
  const sd = sun ? new THREE.Vector3(...sun.dir).normalize() : null, sc = sun ? (sun.color || [1, 1, 1]).map(v => v * sun.intensity) : [0, 0, 0];
  const D = { t: 0 }, far = G.nx + G.ny + G.nz, rad = new Float32Array(G.n * 3);
  const toV = p => [(p[0] - b[0]) / G.cs, (p[1] - b[1]) / G.cs, (p[2] - b[2]) / G.cs];
  const LV = lights.map(l => ({ v: toV(l.pos), c: (l.color || [1, 1, 1]).map(x => x * l.intensity), r: l.range || Math.sqrt(l.intensity / 0.02), l }));
  const lightAt = (L, x, y, z, out) => {
    let dx = L.v[0] - x, dy = L.v[1] - y, dz = L.v[2] - z; const dv = Math.hypot(dx, dy, dz) || 1e-3, d = dv * G.cs;
    if (d > L.r) return 0; dx /= dv; dy /= dv; dz /= dv;
    let w = 1 - (d / L.r) ** 4; w *= w;
    if (L.l.type === 'spot' && L.l.dir) { const c = -(dx * L.l.dir[0] + dy * L.l.dir[1] + dz * L.l.dir[2]), co = Math.cos(L.l.angle || 0.6), ci = Math.cos((L.l.angle || 0.6) * (1 - (L.l.penumbra ?? 0.4))); w *= Math.min(1, Math.max(0, (c - co) / Math.max(ci - co, 1e-3))); }
    if (w <= 0 || (dv > 2 && march(G, x, y, z, dx, dy, dz, dv - 1.5, D) >= 0)) return 0;
    out[0] = dx; out[1] = dy; out[2] = dz; return w / (d * d + 0.1);
  };
  const tmp = [0, 0, 0];
  // direct light leaving each solid voxel
  let work = 0;
  for (let k = 0; k < G.n; k++) {
    if (!G.cnt[k]) continue;
    const x = k % G.nx + 0.5, y = Math.floor(k / G.nx) % G.ny + 0.5, z = Math.floor(k / (G.nx * G.ny)) + 0.5;
    const nx = G.nrm[k * 3], ny = G.nrm[k * 3 + 1], nz = G.nrm[k * 3 + 2], ox = x + nx * 1.5, oy = y + ny * 1.5, oz = z + nz * 1.5;
    let r = 0, g = 0, bl = 0;
    if (sd) { const c = nx * sd.x + ny * sd.y + nz * sd.z; if (c > 0 && march(G, ox, oy, oz, sd.x, sd.y, sd.z, far, D) < 0) { r += sc[0] * c; g += sc[1] * c; bl += sc[2] * c; } }
    for (const L of LV) { const c = Math.max(0.15, (nx * (L.v[0] - x) + ny * (L.v[1] - y) + nz * (L.v[2] - z)) / (Math.hypot(L.v[0] - x, L.v[1] - y, L.v[2] - z) || 1)); const f = lightAt(L, ox, oy, oz, tmp) * c; if (f) { r += L.c[0] * f; g += L.c[1] * f; bl += L.c[2] * f; } }
    const amb = (o.bounce ?? 1) * 0.5;
    rad[k * 3] = G.alb[k * 3] * (r + skyUp[0] * amb) / Math.PI + G.emi[k * 3];
    rad[k * 3 + 1] = G.alb[k * 3 + 1] * (g + skyUp[1] * amb) / Math.PI + G.emi[k * 3 + 1];
    rad[k * 3 + 2] = G.alb[k * 3 + 2] * (bl + skyUp[2] * amb) / Math.PI + G.emi[k * 3 + 2];
    if (++work % 4000 === 0 && o.yield !== false) await tick();
  }
  // probes
  const ext = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
  let cell = o.cell || Math.max(...ext) / 16; const cap = o.max || 2048;
  while (ext.reduce((s, e) => s * Math.max(2, Math.round(e / cell)), 1) > cap) cell *= 1.15;
  const dims = ext.map(e => Math.max(2, Math.round(e / cell))), step = ext.map((e, i) => e / dims[i]), n = dims[0] * dims[1] * dims[2];
  const V = { min: [0, 1, 2].map(i => b[i] + step[i] / 2), step, dims, n, sh: new Float32Array(n * 12), ind: new Float32Array(n * 12), dir: new Float32Array(n * 12), sky: new Float32Array(n), sun: new Float32Array(n), occ: new Uint8Array(n * 6), K: 3, kid: new Uint16Array(n * 3).fill(65535), kval: new Float32Array(n * 3), hasDir: true };
  const R = o.rays || 48, dirs = [];
  for (let i = 0; i < R; i++) { const y = 1 - 2 * (i + 0.5) / R, r = Math.sqrt(1 - y * y), a = i * 2.399963; dirs.push([r * Math.cos(a), y, r * Math.sin(a)]); }
  const add = (A, k, d, c, w) => { for (let i = 0; i < 3; i++) { const e = c[i] * w; A[k * 12 + i] += e * 0.25; A[k * 12 + 3 + i] += e * 0.5 * d[0]; A[k * 12 + 6 + i] += e * 0.5 * d[1]; A[k * 12 + 9 + i] += e * 0.5 * d[2]; } };
  const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], col = [0, 0, 0], valid = new Uint8Array(n);
  const gain = o.bounce ?? 1;
  for (let k = 0; k < n; k++) {
    const i = k % dims[0], j = Math.floor(k / dims[0]) % dims[1], l = Math.floor(k / (dims[0] * dims[1]));
    const [x, y, z] = toV([V.min[0] + i * step[0], V.min[1] + j * step[1], V.min[2] + l * step[2]]);
    if (march(G, x, y, z, 0, 0, 0, 0.1, D) >= 0) continue;
    valid[k] = 1; let open = 0; const w = 4 * Math.PI / R;
    for (const d of dirs) {
      const hit = march(G, x, y, z, d[0], d[1], d[2], far, D);
      if (hit < 0) { open++; const t = 0.5 + 0.5 * d[1]; for (let c = 0; c < 3; c++) col[c] = (skyDn[c] + (skyUp[c] - skyDn[c]) * t) / Math.PI; add(V.ind, k, d, col, w); }
      else { for (let c = 0; c < 3; c++) col[c] = rad[hit * 3 + c] * gain; add(V.ind, k, d, col, w); }
    }
    V.sky[k] = open / R;
    V.sun[k] = sd ? (march(G, x, y, z, sd.x, sd.y, sd.z, far, D) < 0 ? 1 : 0) : 1;
    const cand = [];
    LV.forEach((L, li) => { const f = lightAt(L, x, y, z, tmp); if (f > 0) { add(V.dir, k, tmp, L.c, f); cand.push([li, f * luminance(...L.c)]); } });
    cand.sort((p, q) => q[1] - p[1]).slice(0, 3).forEach(([li, e], s) => { V.kid[k * 3 + s] = li; V.kval[k * 3 + s] = e; });
    AX.forEach((a, s) => { const cs = step[s >> 1] / G.cs; const hit = march(G, x, y, z, a[0], a[1], a[2], cs * 2, D); V.occ[k * 6 + s] = hit < 0 ? 254 : Math.min(254, (D.t + 0.5) / cs * 127); });
    if (k % 128 === 127 && o.yield !== false) await tick();
  }
  // fill probes buried in geometry from their neighbours
  for (let pass = 0; pass < 4; pass++) {
    const was = valid.slice();
    for (let k = 0; k < n; k++) {
      if (was[k]) continue;
      const i = k % dims[0], j = Math.floor(k / dims[0]) % dims[1], l = Math.floor(k / (dims[0] * dims[1])); let c = 0;
      for (const a of AX) {
        const p = i + a[0], q = j + a[1], r = l + a[2]; if (p < 0 || q < 0 || r < 0 || p >= dims[0] || q >= dims[1] || r >= dims[2]) continue;
        const m = p + dims[0] * (q + dims[1] * r); if (!was[m]) continue; c++;
        for (let s = 0; s < 12; s++) { V.ind[k * 12 + s] += V.ind[m * 12 + s]; V.dir[k * 12 + s] += V.dir[m * 12 + s]; }
        V.sky[k] += V.sky[m]; V.sun[k] += V.sun[m];
      }
      if (c) { for (let s = 0; s < 12; s++) { V.ind[k * 12 + s] /= c; V.dir[k * 12 + s] /= c; } V.sky[k] /= c; V.sun[k] /= c; valid[k] = 1; for (let s = 0; s < 6; s++) V.occ[k * 6 + s] = 60; }
    }
  }
  let avg = 0;
  for (let s = 0; s < n * 12; s++) V.sh[s] = V.ind[s] + V.dir[s];
  for (let k = 0; k < n; k++) avg += luminance(V.sh[k * 12], V.sh[k * 12 + 1], V.sh[k * 12 + 2]);
  const keys = LV.map((L, i) => { const m = luminance(...L.c) || 1; return { id: L.l.id || 'l' + i, type: L.l.type || 'point', pos: L.l.pos, color: L.c.map(c => c / m) }; });
  return { volume: V, keys, avg: Math.max(avg / n, 1e-3), bounds: b, sun, lights };
}

export async function solve(api, root, o = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const S = await solveVolume(root, { res: api.tier.dir ? 64 : 40, ...o });
  const field = new Field({ volumes: [S.volume], keys: S.keys, avg: S.avg, ref: o.ref || 1, hasSun: !!S.sun });
  const b = S.bounds, engine = api.engine, V = field.volumes[0];
  // live lights keep their direct term; the solve adds bounce and sky
  const h = { id: 'solve', variant: 'default', variants: ['default'], root, moved: false, L: { field, meta: { sun: S.sun ? { ...S.sun, color: S.sun.color || [1, 1, 1] } : null, avg: S.avg }, hasSun: !!S.sun },
    bounds: new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])), marks: {}, lights: S.lights, colliders: [], cameras: {}, portals: [], data: {}, exposure: 1, ms: 0 };
  const direct = o.direct === 'replace';
  if (api.own && api.gl) {
    h.shading = new api.gl.Shading(engine, api.tier, { direct: direct ? 0 : 1, localSpec: direct ? 0 : 1, volumeDirect: direct ? 1 : 0, chunks: o.three?.ShaderChunk, sun: o.sunMask || 'auto' });
    h.shading.setField(field, V, { sun: S.sun?.dir, level: S.avg });
    if (o.apply !== false) root.traverse(m => { if (m.isMesh && !skipReason(m)) for (const x of [].concat(m.material)) if (api.gl.patchable(x) && !api.gl.isPatched(x)) h.shading.bind(x, null); });
  } else engine.impl?.setIrradiance?.({ min: V.min, step: V.step, dims: V.dims, sh: direct ? V.sh : V.ind, vis: V.sky, sun: V.sun, occ: V.occ, intensity: 1, fade: 2 });
  h.ms = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
  Object.assign(h, {
    sample: (p, out, opts) => api.sampleIn(h, p, out, opts), mark: () => null, object: () => null, show() {}, async setVariant() { return h; }, setGroup() {},
    setIntensity(k) { field.gain = k; h.shading?.setGain(k); },
    stats: () => ({ calls: 0, tris: 0, texMB: +(V.n * 40 / 1048576).toFixed(2), probes: V.n, ms: Math.round(h.ms) }),
    dispose() { if (h.dead) return; h.dead = true; if (h.shading) h.shading.dispose(); else engine.impl?.setIrradiance?.(null); api.drop(h); },
  });
  return api.adopt(h);
}
