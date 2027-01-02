// Materials for solid fx geometry. They ride on MeshStandardMaterial so they pick up the renderer's lighting.
import * as THREE from '../vendor/three.module.min.js';
import { makeRng, unit } from './util.js';
import { boxHull, clip, hullMesh } from './fracture.js';
import { halfTexture } from './compat.js';

let envTex = null;
// Neutral studio-like surroundings for reflective bits when the scene has no environment map.
export function fallbackEnv() {
  if (envTex) return envTex;
  const w = 128, h = 64, d = new Float32Array(w * h * 4), r = makeRng(11);
  const boxes = Array.from({ length: 9 }, () => [r() * w, 8 + r() * 26, 3 + r() * 10, 2 + r() * 8, 1.5 + r() * 5]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = y / h; // DataTexture equirect: row 0 is the bottom
    let l = v > 0.5 ? 0.25 + (v - 0.5) * 1.1 : 0.06 + v * 0.2;
    l += Math.exp(-(((v - 0.52) / 0.03) ** 2)) * 0.5;
    for (const [bx, by, bw, bh, k] of boxes) { const dx = Math.min(Math.abs(x - bx), w - Math.abs(x - bx)); if (dx < bw && Math.abs(h - y - by) < bh) l += k; }
    const i = (y * w + x) * 4; d[i] = l * 0.92; d[i + 1] = l; d[i + 2] = l * 0.97; d[i + 3] = 1;
  }
  envTex = halfTexture(d, w, h);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  return envTex;
}

// Keep reflective fx materials usable with or without scene IBL.
export function reflective(ctx, m, k = 1) { m.userData.fxRefl = k; ctx.reflMats.add(m); syncRefl(ctx, m); return m; }
export function syncRefl(ctx, m) {
  // A renderer that manages lighting supplies reflections itself and would treat our own map as an override.
  // Prefiltering an environment map needs float render targets.
  const has = !!ctx.R.scene?.environment || !!ctx.R.fxLight || (ctx.caps && ctx.R.renderer && !ctx.caps.hdr), want = has ? null : fallbackEnv();
  if (m.envMap !== want) { m.envMap = want; m.needsUpdate = true; }
  if (!has) { const s = ctx.light.sky; m.envMapIntensity = m.userData.fxRefl * Math.min(1.5, 0.25 + (s[0] + s[1] + s[2]) * 0.9); }
  else m.envMapIntensity = m.userData.fxRefl;
}

// Private copy of a material owned by someone else, keeping its shader hooks.
export function adoptMaterial(ctx, m) {
  if (!m?.isMeshStandardMaterial) return null;
  const lib = m.userData?.mx && ctx.R.cloneMaterial;
  const c = lib ? ctx.R.cloneMaterial(m) : m.clone();
  if (lib) {
    const cfg = c.userData.mx; delete cfg.vbake; delete cfg.masks; delete c.userData.sunBaked; c.lightMap = null; c.vertexColors = false;
    cfg.world = false; cfg.keepUv = true;
  } else if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; }
  return c;
}

export function patch(m, key, fn) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); fn(sh); };
  const pk = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (pk ? pk() : '') + '|fx:' + key;
  return m;
}

// Irregular faceted rock, roughly unit radius.
export function rockGeo(seed = 1, detail = 0, squash = [1, 0.7, 0.85]) {
  const r = makeRng(seed); let g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position, map = new Map();
  const planes = Array.from({ length: 5 }, () => [r.dir(), 0.55 + r() * 0.3]);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let v = map.get(k);
    if (!v) {
      const s = 0.8 + r() * 0.35; v = [x * s, y * s, z * s];
      for (const [n, d] of planes) { const e = v[0] * n[0] + v[1] * n[1] + v[2] * n[2] - d; if (e > 0) { v[0] -= n[0] * e; v[1] -= n[1] * e; v[2] -= n[2] * e; } }
      map.set(k, v);
    }
    pos.setXYZ(i, v[0] * squash[0], v[1] * squash[1], v[2] * squash[2]);
  }
  g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}

function fromTris(tris) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); g.computeVertexNormals(); return g;
}
// Extruded 2D outline in XZ, thickness along Y.
export function prismGeo(pts, th, taper = 1) {
  const T = [], n = pts.length, top = pts.map(p => [p[0] * taper, th / 2, p[1] * taper]), bot = pts.map(p => [p[0], -th / 2, p[1]]);
  // ensure winding: viewed from +Y, counter-clockwise means x->-z
  let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area > 0) { top.reverse(); bot.reverse(); }
  for (let i = 1; i < n - 1; i++) { T.push([top[0], top[i], top[i + 1]]); T.push([bot[0], bot[i + 1], bot[i]]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; T.push([bot[i], bot[j], top[j]]); T.push([bot[i], top[j], top[i]]); }
  return fromTris(T);
}
export function splinterGeo(seed = 3) {
  const r = makeRng(seed), j = () => r.sym(0.08);
  // long axis X, pointed ends
  const ring = (x, s) => [[x, 0.5 * s, 0.5 * s], [x, 0.5 * s, -0.5 * s], [x, -0.5 * s, -0.5 * s], [x, -0.5 * s, 0.5 * s]];
  const A = ring(-0.25 + j(), 1), B = ring(0.2 + j(), 0.9), p0 = [-0.5, 0.1, j()], p1 = [0.5, -0.15, 0.2], T = [];
  for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; T.push([A[i], B[i], B[k]], [A[i], B[k], A[k]], [p0, A[i], A[k]], [p1, B[k], B[i]]); }
  const g = fromTris(T); fixWinding(g); return g;
}
// Make every face of a convex soup point away from the origin.
export function fixWinding(g) {
  const p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(b, a).cross(m.subVectors(c, a)); m.copy(a).add(b).add(c);
    if (n.dot(m) < 0) { p.setXYZ(i + 1, c.x, c.y, c.z); p.setXYZ(i + 2, b.x, b.y, b.z); }
  }
  g.computeVertexNormals(); return g;
}
export function latheZ(profile, seg = 10) {
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), seg); g.rotateX(Math.PI / 2); return g;
}
export function paperGeo() {
  const g = new THREE.PlaneGeometry(1, 1.35, 2, 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.18 + (p.getY(i) > 0.1 ? 0.05 : 0));
  g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return g;
}

// A broken piece of stone: a block sheared by oblique fracture planes into a wedge or slab.
// Vertex colour darkens the one face that kept its finished skin.
export function chipGeo(seed, shape = [1, 0.45, 0.8], cuts = 7, rough = false) {
  const r = makeRng(seed); let hull = boxHull(...shape);
  for (let i = 0; i < cuts; i++) {
    const a = (i / cuts) * 6.283 + r.sym(0.5), y = i % 3 === 2 ? -r.range(0.5, 0.9) : r.sym(0.45);
    const n = unit([Math.cos(a), y, Math.sin(a)]);
    const ext = Math.abs(n[0]) * shape[0] + Math.abs(n[1]) * shape[1] + Math.abs(n[2]) * shape[2];
    const c = clip(hull, n, ext * r.range(0.3, 0.6)); if (c) hull = c;
  }
  for (const f of hull) f.inner = f.n[1] < 0.99;
  const m = hullMesh(hull, rough ? r : null), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
  const col = []; for (let i = 0; i < m.inner.length; i += 3) { const v = m.inner[i] ? 0.8 + 0.35 * Math.abs(Math.sin(m.nor[i * 3] * 12.9 + m.nor[i * 3 + 1] * 78.2 + m.nor[i * 3 + 2] * 37.7)) : 0.6; for (let k = 0; k < 3; k++) col.push(v, v, v); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
