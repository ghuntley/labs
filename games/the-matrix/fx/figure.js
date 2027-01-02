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

// Bake the currently posed meshes under root into world-space triangles (decimated to about `max` triangles).
export function snapshot(root, max = 6000) {
  if (!root) return null;
  root.updateMatrixWorld(true);
  const meshes = []; let total = 0;
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position || o.userData.fx === true) return;
    for (let q = o; q && q !== root; q = q.parent) if (!q.visible) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.visible === false || (m.transparent && m.opacity < 0.3) || m.colorWrite === false) return;
    const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; if (n < 2) return;
    meshes.push([o, n, m]); total += n;
  });
  if (!total) return null;
  const out = { pos: [], col: [], n: 0 };
  const v = new THREE.Vector3();
  for (const [o, n, m] of meshes) {
    const g = o.geometry, P = g.attributes.position, I = g.index, step = Math.max(1, Math.floor(total / max));
    if (n < total * 0.01 && meshes.length > 6) continue;
    const c = m.color ? [m.color.r, m.color.g, m.color.b] : [0.5, 0.5, 0.5]; if (m.map && c[0] + c[1] + c[2] > 2.5) c.fill(0.25);
    if (o.isSkinnedMesh) o.skeleton?.update();
    const cache = new Map();
    const get = i => { let r = cache.get(i); if (r) return r; if (o.isSkinnedMesh || g.morphAttributes?.position) o.getVertexPosition(i, v); else v.fromBufferAttribute(P, i); v.applyMatrix4(o.matrixWorld); r = [v.x, v.y, v.z]; cache.set(i, r); return r; };
    for (let t = 0; t < n; t += step) {
      for (let k = 0; k < 3; k++) { const p = get(I ? I.getX(t * 3 + k) : t * 3 + k); out.pos.push(p[0], p[1], p[2]); }
      out.col.push(c[0], c[1], c[2]); out.n++;
    }
  }
  out.step = Math.max(1, Math.floor(total / max));
  return out.n ? out : null;
}
