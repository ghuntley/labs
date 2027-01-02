// Reading character bodies: joint positions, surface samples and frozen snapshots of the posed mesh.
import * as THREE from '../vendor/three.module.min.js';
import { REST } from '../core/rig.js';

// [from, to, radius]
export const LIMBS = [['hips', 'spine', 0.16], ['spine', 'chest', 0.16], ['chest', 'upperChest', 0.18], ['upperChest', 'neck', 0.17], ['neck', 'head', 0.07], ['head', 'headTop', 0.11],
  ['upperArmL', 'foreArmL', 0.06], ['foreArmL', 'handL', 0.05], ['upperArmR', 'foreArmR', 0.06], ['foreArmR', 'handR', 0.05],
  ['upperChest', 'upperArmL', 0.08], ['upperChest', 'upperArmR', 0.08],
  ['thighL', 'shinL', 0.09], ['shinL', 'footL', 0.065], ['thighR', 'shinR', 0.09], ['shinR', 'footR', 0.065]];
const W = LIMBS.map(([a, b, r]) => { const A = REST[a], B = REST[b] || [A[0], A[1] + 0.2, A[2]]; return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) * r * r + 0.002; });
const WT = W.reduce((a, b) => a + b, 0);
const _v = new THREE.Vector3();

// A uniform handle over {figure?, actor?, pos}.
export class BodyRef {
  constructor(ctx, e) {
    this.ctx = ctx; this.actor = e.actor || null; this.fig = e.figure || null; this.obj = e.o?.obj?.isObject3D ? e.o.obj : null;
    this.base = [...(e.feet || e.pos)]; this.h = this.fig?.height || this.actor?.height || 1.8 * (e.o?.bodyScale || 1); this.yaw = this.actor?.yaw || 0;
    this.cache = {}; this.stamp = -1;
  }
  get figure() { if ((!this.fig || !this.fig.root?.parent) && this.actor) { const f = this.ctx.figureOf(this.actor); if (f) { this.fig = f; this.h = f.height || this.h; } } return this.fig; }
  feet() { if (this.actor?.pos) return this.actor.pos; const f = this.figure; if (f?.root) return f.root.getWorldPosition(_v).toArray(); return this.base; }
  refresh() { if (this.stamp === this.ctx.frame) return; this.stamp = this.ctx.frame; this.cache = {}; const f = this.figure; if (f?.root) f.root.updateMatrixWorld(true); }
  joint(n) {
    this.refresh(); if (this.cache[n]) return this.cache[n];
    let p; const f = this.fig, b = f?.bones?.[n === 'headTop' ? 'head' : n];
    if (b) { const m = b.matrixWorld.elements; p = [m[12], m[13], m[14]]; if (n === 'headTop') { const s = 0.2 * (f.scale || 1); p = [p[0] + m[4] * s, p[1] + m[5] * s, p[2] + m[6] * s]; } }
    else {
      const r = n === 'headTop' ? [0, 1.81, 0] : REST[n] || REST.chest, k = this.h / 1.8, o = this.feet(), y = this.actor?.yaw ?? this.yaw, c = Math.cos(y), s = Math.sin(y);
      let x = r[0], yy = r[1]; if (/Arm|hand/.test(n) && n !== 'upperArmL' && n !== 'upperArmR') { const sg = Math.sign(x); yy = 1.46 - (Math.abs(x) - 0.19); x = sg * 0.24; } // arms down
      p = [o[0] + (x * c + r[2] * s) * k, o[1] + yy * k, o[2] + (-x * s + r[2] * c) * k];
    }
    return (this.cache[n] = p);
  }
  chest() { const a = this.joint('chest'), b = this.joint('upperChest'); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
  // Random point on (or in) the body.
  sample(shell = 1) {
    const R = this.ctx.rng; let t = R() * WT, i = 0; while (i < W.length - 1 && (t -= W[i]) > 0) i++;
    const [a, b, r] = LIMBS[i], A = this.joint(a), B = this.joint(b), u = R(), d = R.dir(), rr = r * (this.h / 1.8) * (shell ? 0.8 + 0.3 * R() : R());
    return [A[0] + (B[0] - A[0]) * u + d[0] * rr, A[1] + (B[1] - A[1]) * u + d[1] * rr, A[2] + (B[2] - A[2]) * u + d[2] * rr];
  }
  effect(name, v) { const f = this.figure; if (!f?.setEffect) return; try { f.setEffect(name, Math.max(v, this.actor?.fx?.[name] || 0)); } catch (e) { /* optional */ } }
  get root() { return this.figure?.root || this.obj; }
}

// Bake the currently posed meshes under root into world-space triangles, simplified to about `max` triangles.
// `fig` optionally supplies the skin tone and coarser index sets.
export function snapshot(root, max = 6000, fig = null) {
  if (!root) return null;
  root.updateMatrixWorld(true);
  const coarse = new Map();
  for (const l of [fig?.headPart, ...(Array.isArray(fig?.lods) ? fig.lods : [])]) if (l?.geo && Array.isArray(l.idx) && l.idx.length) coarse.set(l.geo, l.idx);
  const meshes = []; let total = 0;
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position || o.userData.fx === true) return;
    for (let q = o; q && q !== root; q = q.parent) if (!q.visible && !(q.userData.hidden && !q.userData.glasses && !q.userData.fxHide)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.visible === false || (m.transparent && m.opacity < 0.3) || m.colorWrite === false) return;
    if (fig && /^(mouth|eyes|teeth|tongue)$/.test(o.name)) return;
    const g = o.geometry, n = Math.min(g.drawRange.count, g.index ? g.index.count : g.attributes.position.count) / 3 | 0; if (n < 2) return;
    meshes.push({ o, n, m, I: g.index }); total += n;
  });
  if (!total) return null;
  if (total > max) for (const M of meshes) { const L = coarse.get(M.o.geometry); if (!L) continue; for (const ix of L) if (ix?.isBufferAttribute && ix.count < M.I.count && total > max) { total -= M.n - ix.count / 3; M.I = ix; M.n = ix.count / 3 | 0; } }

  const v = new THREE.Vector3(), parts = []; let area = 0;
  for (const M of meshes) {
    const { o, n, m, I } = M, g = o.geometry, P = g.attributes.position;
    if (n < total * 0.01 && meshes.length > 6) continue;
    const src = fig?.tone?.isColor && o === fig.headMesh ? fig.tone : m.color;
    const c = src ? [src.r, src.g, src.b] : [0.5, 0.5, 0.5]; if (m.map && c[0] + c[1] + c[2] > 2.5) c.fill(0.25);
    const A = g.attributes, vc = A.color && m.vertexColors ? A.color : A.aCol && A.aCol.itemSize >= 3 ? A.aCol : null, gam = vc && A.aCol2 ? 2.2 : 1, mulc = vc && vc === A.color;
    const skinned = o.isSkinnedMesh || g.morphAttributes?.position;
    const map = new Int32Array(P.count).fill(-1), pos = [], col = [], idx = new Int32Array(n * 3), s0 = I === g.index ? g.drawRange.start : 0;
    let nv = 0;
    for (let k = 0; k < n * 3; k++) {
      const i = I ? I.getX(s0 + k) : s0 + k; let j = map[i];
      if (j < 0) {
        j = map[i] = nv++;
        if (skinned) o.getVertexPosition(i, v); else v.fromBufferAttribute(P, i);
        v.applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z);
        if (vc) col.push(vc.getX(i) ** gam * (mulc ? c[0] : 1), vc.getY(i) ** gam * (mulc ? c[1] : 1), vc.getZ(i) ** gam * (mulc ? c[2] : 1));
      }
      idx[k] = j;
    }
    for (let t = 0; t < n; t++) {
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[d] - pos[a], wy = pos[d + 1] - pos[a + 1], wz = pos[d + 2] - pos[a + 2];
      area += 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
    }
    parts.push({ pos, col: vc ? col : null, c, idx, n, nv });
  }

  // Merge vertices that share a grid cell, which keeps the surface closed.
  const cell = total > max * 1.3 ? Math.sqrt((2 * area) / max) * 0.9 : 0;
  const out = { pos: [], col: [], n: 0, step: 1 };
  for (const { pos, col, c, idx, n, nv } of parts) {
    let P = pos, C = col, map = null;
    if (cell > 0 && n > 200) {
      const cells = new Map(), acc = [], cnt = []; map = new Int32Array(nv); P = []; C = col ? [] : null;
      for (let i = 0; i < nv; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        const key = ((Math.floor(x / cell) & 4095) * 4096 + (Math.floor(y / cell) & 4095)) * 4096 + (Math.floor(z / cell) & 4095);
        let j = cells.get(key); if (j === undefined) { j = cnt.length; cells.set(key, j); cnt.push(0); acc.push(0, 0, 0); if (C) C.push(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]); }
        map[i] = j; cnt[j]++; acc[j * 3] += x; acc[j * 3 + 1] += y; acc[j * 3 + 2] += z;
      }
      for (let j = 0; j < cnt.length; j++) P.push(acc[j * 3] / cnt[j], acc[j * 3 + 1] / cnt[j], acc[j * 3 + 2] / cnt[j]);
    }
    const seen = map ? new Set() : null, N = P.length / 3;
    for (let t = 0; t < n; t++) {
      let a = idx[t * 3], b = idx[t * 3 + 1], d = idx[t * 3 + 2];
      if (map) {
        a = map[a]; b = map[b]; d = map[d]; if (a === b || b === d || a === d) continue;
        const lo = Math.min(a, b, d), hi = Math.max(a, b, d), key = (lo * N + (a + b + d - lo - hi)) * N + hi;
        if (seen.has(key)) continue; seen.add(key);
      }
      out.pos.push(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[d * 3], P[d * 3 + 1], P[d * 3 + 2]);
      if (C) out.col.push(C[a * 3], C[a * 3 + 1], C[a * 3 + 2]); else out.col.push(c[0], c[1], c[2]);
      out.n++;
    }
  }
  return out.n ? out : null;
}
