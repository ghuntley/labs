// Destruction: shattering objects into rigid chunks, progressive chipping, restoring and loose bodies.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { Body } from './physics.js';
import { ChunkSet } from './chunks.js';
import { boxHull, cylHull, voronoi, planks, seedsIn, hullMesh, glassPattern, clip, area2 } from './fracture.js';
import { reflective, adoptMaterial } from './materials.js';
import { glassMaterial } from './debris.js';
import { canvas2d } from './compat.js';
import { SURF, surfaceOf, vec, unit, color, clamp, makeRng, hashStr, add, sub, len } from './util.js';

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const DENSITY = { concrete: 2200, stone: 2600, brick: 1900, plaster: 900, wood: 600, metal: 3000, glass: 2500, tile: 2000, dirt: 1500, paper: 300, fabric: 300, carpet: 400 };

const matOf = m => (Array.isArray(m.material) ? m.material[0] : m.material) || {};
// Solid meshes of a prop. Blob shadows, glows and other unlit dressing are left out when there is real geometry.
function meshesOf(obj) {
  const out = [];
  obj.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes?.position || o.name.startsWith('col_') || o.userData.fx === true || o.userData.noFracture) return;
    for (let q = o; q && q !== obj; q = q.parent) if (!q.visible && !/^(frag|shard|chunk|piece)[_.]/i.test(q.name)) return;
    out.push(o);
  });
  const lit = out.filter(o => { const m = matOf(o); return !m.isMeshBasicMaterial && !(m.isShaderMaterial && m.transparent) && m.blending !== THREE.AdditiveBlending && m.colorWrite !== false; });
  if (lit.length) return lit;
  const solid = out.filter(o => { const m = matOf(o); return m.blending !== THREE.AdditiveBlending && m.depthWrite !== false; });
  return solid.length ? solid : out;
}

// Oriented bounds of an object in its own rotated frame.
export function frameOf(obj) {
  obj.updateWorldMatrix(true, true);
  obj.matrixWorld.decompose(_p, _q, _s);
  const q = _q.clone(), origin = _p.clone();
  const F = new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1)); _inv.copy(F).invert();
  const box = new THREE.Box3(), b = new THREE.Box3(); let tris = 0, main = null, mainV = -1;
  for (const m of meshesOf(obj)) {
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
    _m.multiplyMatrices(_inv, m.matrixWorld); b.copy(g.boundingBox).applyMatrix4(_m); box.union(b);
    const s = b.getSize(new THREE.Vector3()), v = s.x * s.y * s.z + 1e-6 * (s.x + s.y + s.z); if (v > mainV) { mainV = v; main = m; }
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  }
  if (box.isEmpty()) return null;
  const c = box.getCenter(new THREE.Vector3()), he = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  // texture repeats per metre on the main mesh
  let uvScale = 1; const uv = main?.geometry.attributes.uv;
  if (uv && uv.count) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < uv.count; i += Math.max(1, uv.count >> 8)) { const u = uv.getX(i); lo = Math.min(lo, u); hi = Math.max(hi, u); } const ext = Math.max(he.x, he.y, he.z) * 2; if (hi > lo && ext > 0) uvScale = clamp((hi - lo) / ext, 0.05, 20); }
  return { q, c: c.applyMatrix4(F), he: [Math.max(he.x, 0.004), Math.max(he.y, 0.004), Math.max(he.z, 0.004)], main, tris, uvScale };
}

function guessSurface(obj, fr, given) {
  const u = obj.userData?.fx; if (u && u.surface) return surfaceOf(u.surface);
  if (given) return surfaceOf(given);
  const m = fr?.main ? matOf(fr.main) : {};
  if (m.transparent && m.opacity < 0.9 || m.transmission > 0) return 'glass';
  const kind = m.userData?.mx?.kind;
  if (kind === 'glass' || kind === 'mirror' || kind === 'screen') return 'glass';
  if (typeof m.userData?.surface === 'string' && kind !== 'emissive' && SURF[m.userData.surface]) return m.userData.surface;
  const name = [m.name, m.userData?.lib, m.userData?.id, fr?.main?.name, obj.name].filter(x => typeof x === 'string').join(' ');
  return surfaceOf(name, m.metalness > 0.5 ? 'metal' : 'concrete');
}

export function baseColor(m, surf) {
  const c = m.color ? [m.color.r, m.color.g, m.color.b] : [1, 1, 1];
  if (m.userData?.mx?.kind === 'emissive' && m.emissive) return [m.emissive.r, m.emissive.g, m.emissive.b];
  const tint = m.userData?.tint || m.userData?.avg || m.userData?.average;
  if (tint) return color(tint);
  const avg = m.map && averageOf(m.map); if (avg) return avg.map((v, i) => v * c[i]);
  // A white base under a texture or a procedural library shader says nothing about the look.
  if ((m.map || m.userData?.lib || /^lib_/.test(m.name || '')) && c[0] + c[1] + c[2] > 2.7) return SURF[surf].chip;
  return c;
}

const avgCache = new WeakMap(); let probe = null;
// Mean linear colour of a texture, so loose chips match the prop they came from.
export function averageOf(tex) {
  if (avgCache.has(tex)) return avgCache.get(tex);
  let out = null;
  try {
    const img = tex.image, s = [0, 0, 0];
    if (img?.data && img.width && img.height && !tex.isCompressedTexture) {
      const d = img.data, n = img.width * img.height, ch = Math.round(d.length / n), bytes = d instanceof Uint8Array || d instanceof Uint8ClampedArray;
      if (ch >= 3 && (bytes || d instanceof Float32Array)) {
        const step = Math.max(1, Math.floor(n / 256)), enc = bytes && tex.colorSpace !== THREE.NoColorSpace && tex.colorSpace !== THREE.LinearSRGBColorSpace; let c = 0;
        for (let i = 0; i < n; i += step, c++) for (let k = 0; k < 3; k++) { const v = bytes ? d[i * ch + k] / 255 : d[i * ch + k]; s[k] += enc ? v ** 2.2 : v; }
        out = s.map(v => v / c);
      }
    } else if (img && !img.data && !tex.isRenderTargetTexture && (img.width || img.videoWidth)) {
      probe ||= canvas2d(8, 8, { willReadFrequently: true });
      if (probe) {
        probe.clearRect(0, 0, 8, 8); probe.drawImage(img, 0, 0, 8, 8);
        const d = probe.getImageData(0, 0, 8, 8).data;
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += (d[i + k] / 255) ** 2.2 / 64;
        out = s;
      }
    }
  } catch (e) { out = null; probe = null; }
  avgCache.set(tex, out); return out;
}

export class Destruction {
  constructor(ctx) { this.ctx = ctx; this.sets = []; this.byObj = new Map(); this.loose = []; this.damage = new Map(); this.recent = []; }

  budget() { return Math.max(12, Math.round(TUNE.maxBodies * this.ctx.qd)); }

  // ------------------------------------------------------------ shatter
  shatter(obj, o = {}) {
    if (!obj?.isObject3D) return null;
    if (this.byObj.has(obj)) return this.byObj.get(obj).handle;
    const ctx = this.ctx, fr = frameOf(obj);
    const rec = { obj, visible: obj.visible, set: null, bodies: [], hidden: [], handle: null, age: 0 };
    rec.handle = { obj, restore: () => this.restore(obj), get bodies() { return rec.bodies; } };
    this.byObj.set(obj, rec); this.sets.push(rec);
    if (!fr) { obj.visible = false; return rec.handle; }
    const cfg = { ...(typeof obj.userData.fx === 'object' ? obj.userData.fx : {}), ...o };
    const surf = rec.surf = guessSurface(obj, fr, o.surface || o.mat);
    const center = fr.c.toArray(), size = fr.he.map(h => h * 2);
    const dir = o.dir ? unit(o.dir, null) : null;
    let point = vec(o.point) || vec(o.pos);
    if (!point) point = dir ? add(center, dir, -Math.min(...fr.he)) : [...center];
    const force = this.forceOf(o.force, surf);
    this.recent.push({ c: center, r: Math.hypot(...fr.he) + 0.5, t: ctx.realTime, frame: ctx.frame });

    const frags = [];
    const src = cfg.pieces || obj.userData.fractured || obj;
    src.traverse?.(n => { if (n !== obj && n.isMesh && /^(frag|shard|chunk|piece)[_.]/i.test(n.name)) frags.push(n); });
    if (!frags.length && cfg.pieces) frags.push(...meshesOf(cfg.pieces));

    if (ctx.on('debris')) {
      this.makeRoom(24);
      if (frags.length) this.fromPieces(rec, frags, surf, { point, dir, force, cfg });
      else if (surf === 'glass') this.glass(rec, fr, { point, dir, force, cfg });
      else if (this.isCompound(obj, fr)) this.compound(rec, obj, fr, surf, { point, dir, force, cfg });
      else this.solid(rec, fr, surf, { point, dir, force, cfg });
    }
    obj.visible = false;
    this.clearDamage(obj);
    if (o.fx !== false) ctx.burstFor(surf, { pos: center, point, size, dir, scale: clamp(Math.cbrt(size[0] * size[1] * size[2] + 0.05), 0.4, 3), he: fr.he, q: fr.q, shattered: true });
    return rec.handle;
  }
  // `force` arrives in unknown units from different callers; read small numbers as m/s and large ones as impulses.
  forceOf(f, surf) {
    const d = surf === 'glass' ? 2.5 : surf === 'wood' || surf === 'plaster' ? 4 : 3.5;
    if (f == null || !isFinite(f)) return d; if (f <= 0) return 0;
    return f <= 30 ? f : clamp(4 + Math.log10(f / 30) * 5, 4, 18);
  }

  isCompound(obj, fr) {
    const ms = meshesOf(obj); if (ms.length < 4) return false;
    // Many separate parts that fill little of the bounds (furniture, railings, frames) break along their parts.
    let v = 0; const b = new THREE.Box3(), s = new THREE.Vector3();
    for (const m of ms) { b.setFromObject(m); b.getSize(s); v += s.x * s.y * s.z; }
    return v < fr.he[0] * fr.he[1] * fr.he[2] * 8 * 0.45;
  }

  // Library materials carry their own shading; a copy keeps chunks looking like the prop.
  keeps(src) { const c = src?.userData?.mx; return !!c && !!this.ctx.R.cloneMaterial && (c.kind === 'std' || c.kind === 'emissive') && !src.transparent; }
  material(src, surf, textured) {
    if (textured === 'lib') { const c = adoptMaterial(this.ctx, src); c.userData.mx.glossy = false; c.userData.mx.P[12] *= 0.3; c.userData.mx.P[13] *= 0.5; c.userData.mx.P[34] = 0; return c; }
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: clamp(src.roughness ?? 0.85, 0.25, 1), metalness: surf === 'metal' ? 0.6 : 0 });
    if (textured && src.map) { m.map = src.map; if (src.emissiveMap && src.emissive) { m.emissiveMap = src.emissiveMap; m.emissive = src.emissive.clone(); m.emissiveIntensity = src.emissiveIntensity ?? 1; } }
    if (surf === 'metal') reflective(this.ctx, m, 0.8);
    return m;
  }

  launch(b, c, { point, dir, force }, rec, k = 1) {
    const r = this.ctx.rng; let out = sub(c, point); const d = len(out); out = d > 1e-4 ? out.map(v => v / d) : r.dir();
    const fall = 1 / (1 + d * 1.2), sp = force * k * (0.35 + 0.9 * fall) * r.range(0.6, 1.3);
    for (let i = 0; i < 3; i++) b.v[i] = out[i] * sp * 0.6 + (dir ? dir[i] * sp : 0) + r.sym(0.4) * Math.min(1, force);
    if (!dir) b.v[1] += sp * 0.25;
    const w = (1 + force) * 1.2 / (0.5 + b.r * 2); b.w = [r.sym(w), r.sym(w), r.sym(w)];
  }

  attach(rec, parts, mat, o) {
    rec.set = new ChunkSet(this.ctx, parts, mat, o);
    rec.bodies.forEach((b, i) => { b.user = rec; b.ci = i; rec.set.set(i, b.p, b.q, 1); this.ctx.phys.add(b); });
    return rec.set;
  }

  solid(rec, fr, surf, hit) {
    const ctx = this.ctx, { cfg, point } = hit, he = fr.he, r = makeRng(hashStr(rec.obj.name || 'x') ^ Math.floor(ctx.rng() * 1e9));
    const src = matOf(fr.main), vol = he[0] * he[1] * he[2] * 8;
    const thin = Math.min(...he), long = Math.max(...he);
    let n = cfg.chunks || Math.round(clamp(8 + Math.sqrt(vol) * 22 + (thin < 0.15 ? long * 10 : 0), 6, 48) * clamp(ctx.qd, 0.35, 1.3));
    n = clamp(Math.round(n), 4, 80);
    const qi = fr.q.clone().invert(), lf = new THREE.Vector3(...point).sub(fr.c).applyQuaternion(qi).toArray().map((v, i) => clamp(v, -he[i], he[i]));
    const round = cfg.round ?? ((fr.main.geometry.__mxSrc || fr.main.geometry).type === 'CylinderGeometry' || /pillar_round|column|cyl|barrel|vase|pot/i.test(rec.obj.name + fr.main.name));
    let hull = round ? cylHull(he[0], he[1], he[2], 14) : boxHull(...he);
    let stretch = [1, 1, 1];
    const longest = he.indexOf(long);
    if (surf === 'wood') { stretch = [1, 1, 1]; stretch[longest] = 5; }
    else if (surf === 'metal') { stretch = [1.5, 1.5, 1.5]; stretch[longest] = 2.5; n = Math.ceil(n * 0.5); }
    else if (surf === 'plaster' || surf === 'tile') n = Math.round(n * 1.2);
    // Crates, cabinets and doors come apart as boards; posts and beams splinter.
    const mid = [...he].sort((a, b) => a - b)[1];
    const boards = surf === 'wood' && !round && (cfg.hollow ?? (mid > 0.15 && long < mid * 5));
    const cells = boards ? planks(he, r, { max: Math.round(clamp(n * 1.8, 12, 48)), only: thin < 0.06 ? he.indexOf(thin) : null }) : voronoi(hull, seedsIn(he, n, r, lf, 0.45), stretch);
    const base = cfg.color ? color(cfg.color) : baseColor(src, surf);
    const textured = cfg.color ? false : this.keeps(src) ? 'lib' : !!src.map && src.map.repeat;
    const innerC = surf === 'wood' ? [1.25, 1.15, 1.0] : surf === 'stone' || surf === 'concrete' ? [1.15, 1.15, 1.12] : [1.05, 1.03, 1];
    const keep = cfg.keep ?? ((surf === 'stone' || surf === 'concrete' || surf === 'brick') && he[1] > 1.2 && he[1] > Math.max(he[0], he[2]) * 1.5 ? 0.18 : 0);
    const parts = [], q = fr.q.toArray();
    // The top of a pillar only stays put when there is something above to hang from.
    const topY = fr.c.y + he[1], hang = keep > 0 && he[1] > 1.2 && (cfg.keepTop ?? ctx.col.ceiling(fr.c.x, topY - 0.3, fr.c.z) < topY + 0.4);
    const meshes = cells.map(c => hullMesh(c, surf === 'metal' || boards ? null : r)).filter(m => m.vol > 1e-7);
    for (const m of meshes) {
      const shade = r.range(0.85, 1.08), t = textured === 'lib' ? [shade, shade, shade] : textured ? [shade, shade, shade].map((v, i) => v * (src.color ? [src.color.r, src.color.g, src.color.b][i] : 1)) : base.map(v => v * shade);
      if (textured) { const sc = cfg.uvScale || (textured === 'lib' ? 1 : fr.uvScale) || 1; if (sc !== 1) m.uv = m.uv.map(v => v * sc); }
      parts.push({ ...m, tint: t, innerTint: t.map((v, i) => v * innerC[i]) });
      const w = new THREE.Vector3(...m.c).applyQuaternion(fr.q).add(fr.c).toArray();
      const b = new Body().setup(m.he, Math.max(0.05, m.vol * (DENSITY[surf] || 1500)), m.pts); b.p = w; b.q = [...q];
      b.bounce = surf === 'wood' ? 0.3 : 0.18; b.fric = 0.7;
      const hgt = (m.c[1] + he[1]) / (2 * he[1]);
      if (keep > 0 && (hgt < keep || (hang && hgt > 1 - keep * 0.6 && m.c[1] + m.he[1] > he[1] - 0.05))) { b.fixed = true; b.breakable = true; }
      else {
        this.launch(b, w, hit, rec, clamp(1.2 - Math.cbrt(m.vol) * 1.5, 0.4, 1.2));
        const d = len(sub(w, point)); if (d > 0.8 && hit.force < 8) b.delay = Math.min(0.5, (d - 0.8) * 0.18 * r.range(0.5, 1.5)); // far pieces let go a moment later
        if (m.vol > 0.004) b.onHit = (bb, s) => { if (!bb.dusted && s > 3) { bb.dusted = true; ctx.thud(bb.p, surf, clamp(Math.cbrt(m.vol) * 3, 0.3, 1.5)); } };
      }
      rec.bodies.push(b);
    }
    this.attach(rec, parts, this.material(src, surf, textured), { grain: (surf === 'metal' ? 0.2 : 0.6) * (textured === 'lib' ? 0.6 : 1) });
  }

  glass(rec, fr, hit) {
    const { he } = fr, ax = he.indexOf(Math.min(...he));
    const [ua, va] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1];
    const qi = fr.q.clone().invert(), lf = new THREE.Vector3(...hit.point).sub(fr.c).applyQuaternion(qi).toArray();
    const src = matOf(fr.main), tint = hit.cfg.color ? color(hit.cfg.color) : src.color ? [src.color.r, src.color.g, src.color.b] : [0.6, 0.75, 0.75];
    const toL = (u, v, w) => { const p = [0, 0, 0]; p[ua] = u; p[va] = v; p[ax] = w; return p; };
    this.pane(rec, he[ua] * 2, he[va] * 2, Math.min(he[ax] * 2, 0.02), lf[ua], lf[va], (u, v, w) => new THREE.Vector3(...toL(u, v, w)).applyQuaternion(fr.q).add(fr.c).toArray(), fr.q, toL, hit, tint);
  }

  // Build shards for a pane. map(u,v,w) -> world; toL(u,v,w) -> local 3D in frame q.
  pane(rec, w, h, th, cu, cv, map, q, toL, hit, tint) {
    const ctx = this.ctx, r = ctx.rng, area = w * h;
    rec.surf = 'glass';
    if (ctx.phys.awake > this.budget() * 3) return; // saturated: the instanced shards carry this one
    // When many panes go at once, or the pane is far away, each gets fewer shards.
    const load = clamp(1 - ctx.phys.awake / (this.budget() * 2), 0.25, 1) * clamp(1.4 - ctx.camDist(hit.point) / 40, 0.5, 1);
    const k = clamp(ctx.qd, 0.4, 1.3) * load;
    const spokes = Math.max(6, Math.round(clamp(9 + area * 2, 8, 16) * (0.5 + 0.5 * k))), rings = Math.max(2, Math.round(clamp(3 + Math.sqrt(area) * 1.5, 3, 7) * (0.5 + 0.5 * k)));
    let polys = glassPattern(w, h, cu, cv, r, spokes, rings);
    // Large panes: subdivide big outer shards so none is enormous.
    const maxA = Math.max(0.08, area / (140 * k));
    polys = polys.flatMap(p => splitPoly(p, maxA, r, 0));
    const cap = Math.max(12, Math.round(180 * k * k + 10)); if (polys.length > cap) { polys.sort((a, b) => area2(b) - area2(a)); polys.length = cap; }
    const parts = [], qa = q.toArray(), keep = hit.cfg?.keep ?? 0.12;
    for (const poly of polys) {
      let cx = 0, cy = 0; for (const p of poly) { cx += p[0] / poly.length; cy += p[1] / poly.length; }
      const m = extrude(poly, cx, cy, Math.max(th, 0.01), toL);
      parts.push({ ...m, tint: [1, 1, 1] });
      const A = Math.abs(area2(poly)), wpos = map(cx, cy, 0);
      const b = new Body().setup(m.he, Math.max(0.02, A * th * 2500), m.pts); b.p = wpos; b.q = [...qa]; b.ghost = true; b.bounce = 0.15; b.fric = 0.5; b.drag = 0.4; b.adrag = 0.2;
      const d = Math.hypot(cx - cu, cy - cv), onEdge = poly.some(p => Math.abs(Math.abs(p[0]) - w / 2) < 1e-4 || Math.abs(Math.abs(p[1]) - h / 2) < 1e-4);
      if (keep > 0 && onEdge && d > Math.min(w, h) * 0.35 && A < area * 0.05 && r() < keep * 3 && rec.obj) { b.fixed = true; b.breakable = true; }
      else {
        this.launch(b, wpos, hit, rec, 1.1);
        b.delay = Math.min(0.35, d * d * 0.06) * r.range(0.6, 1.4) * (hit.force > 6 ? 0.2 : 1);
        for (let i = 0; i < 3; i++) b.w[i] *= 0.6;
      }
      rec.bodies.push(b);
    }
    const mat = glassMaterial(ctx, { color: new THREE.Color(...tint.map(v => 0.55 + v * 0.4)), opacity: 0.22 });
    this.attach(rec, parts, mat, { glass: true });
    rec.surf = 'glass';
  }

  // Standalone pane for glass_shatter without an object.
  shatterPane(center, normal, w, h, o = {}) {
    if (!this.ctx.on('debris')) return null;
    this.makeRoom(40);
    const n = new THREE.Vector3(...normal).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    if (Math.abs(n.y) < 0.9) { const x = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n).normalize(), y = new THREE.Vector3().crossVectors(n, x); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n)); }
    const c = new THREE.Vector3(...center), rec = { obj: null, set: null, bodies: [], age: 0, temp: true };
    const lf = o.point ? new THREE.Vector3(...o.point).sub(c).applyQuaternion(q.clone().invert()) : new THREE.Vector3();
    const hit = { point: o.point || center, dir: o.dir || null, force: this.forceOf(o.force, 'glass'), cfg: { keep: 0 } };
    this.sets.push(rec);
    this.pane(rec, w, h, 0.008, lf.x, lf.y, (u, v, ww) => new THREE.Vector3(u, v, ww).applyQuaternion(q).add(c).toArray(), q, (u, v, ww) => [u, v, ww], hit, o.color ? color(o.color) : [0.6, 0.75, 0.75]);
    return rec;
  }

  // Pre-fractured pieces or the separate parts of a compound prop.
  fromPieces(rec, meshes, surf, hit) {
    const parts = []; let src0 = null; const r = this.ctx.rng;
    const list = meshes.slice(0, 120);
    for (const m of list) {
      m.updateWorldMatrix(true, false);
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv;
      if (!g.boundingBox) g.computeBoundingBox();
      m.matrixWorld.decompose(_p, _q, _s); const q = _q.clone();
      const c = g.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld);
      const toLocal = new THREE.Matrix4().compose(c, q, new THREE.Vector3(1, 1, 1)).invert().multiply(m.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(toLocal);
      const pos = new Float32Array(P.count * 3), nor = new Float32Array(P.count * 3), uv = new Float32Array(P.count * 2), he = [0.01, 0.01, 0.01], pts = [];
      const stride = Math.max(1, Math.floor(P.count / 200));
      for (let i = 0; i < P.count; i++) {
        _v.fromBufferAttribute(P, i).applyMatrix4(toLocal); pos.set([_v.x, _v.y, _v.z], i * 3);
        he[0] = Math.max(he[0], Math.abs(_v.x)); he[1] = Math.max(he[1], Math.abs(_v.y)); he[2] = Math.max(he[2], Math.abs(_v.z));
        if (i % stride === 0) pts.push([_v.x, _v.y, _v.z]);
        if (N) { _v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.set([_v.x, _v.y, _v.z], i * 3); } else nor[i * 3 + 1] = 1;
        if (UV) { uv[i * 2] = UV.getX(i); uv[i * 2 + 1] = UV.getY(i); }
      }
      const src = matOf(m); src0 ||= src;
      const same = src0.map && src.map === src0.map;
      const tint = same ? (src.color ? [src.color.r, src.color.g, src.color.b] : [1, 1, 1]) : baseColor(src, surf);
      parts.push({ pos, nor, uv, tint, textured: !!src.map });
      const vol = he[0] * he[1] * he[2] * 8 * 0.6;
      const b = new Body().setup(he, Math.max(0.05, vol * (DENSITY[surf] || 1000) * 0.5)); b.p = c.toArray(); b.q = q.toArray();
      this.launch(b, b.p, hit, rec, r.range(0.7, 1.1)); rec.bodies.push(b);
      if (g !== m.geometry) g.dispose();
    }
    if (!parts.length) return;
    let textured = !!src0.map && list.every(m => matOf(m).map === src0.map);
    if (this.keeps(src0) && list.every(m => matOf(m).userData?.mx?.id === src0.userData.mx.id && this.keeps(matOf(m)))) {
      // Pieces sharing a library material differ only by tint.
      textured = 'lib';
      parts.forEach((p, i) => { const c = matOf(list[i]).color; p.tint = ['r', 'g', 'b'].map(k => clamp(c[k] / Math.max(src0.color[k], 1e-3), 0, 8)); });
    } else if (!textured) parts.forEach((p, i) => { p.tint = baseColor(matOf(list[i]), surf); });
    if (surf === 'glass') { for (const b of rec.bodies) b.ghost = true; this.attach(rec, parts, glassMaterial(this.ctx), { glass: true }); }
    else this.attach(rec, parts, this.material(src0, surf, textured), { grain: textured ? 0 : 0.3 });
  }
  compound(rec, obj, fr, surf, hit) {
    let ms = meshesOf(obj).filter(m => m.visible !== false);
    const tris = ms.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);
    if (tris > 60000) return this.solid(rec, fr, surf, hit);
    this.fromPieces(rec, ms, surf, hit);
  }

  // ------------------------------------------------------------ chipping
  // Accumulate damage on an object; every few hits a real chunk breaks away.
  chip(obj, o = {}) {
    if (!obj?.isObject3D || this.byObj.has(obj) || !this.ctx.on('chipping')) return 0;
    let d = this.damage.get(obj);
    if (!d) { const fr = frameOf(obj); if (!fr) return 0; d = { fr, hits: 0, n: 0, surf: guessSurface(obj, fr, o.surface), spots: [] }; d.col = baseColor(matOf(fr.main), d.surf); this.damage.set(obj, d); }
    const p = vec(o.point) || vec(o.pos) || d.fr.c.toArray(), n = unit(o.normal, [0, 0, 1]);
    d.hits += o.amount ?? 1;
    let spot = d.spots.find(s => len(sub(s.p, p)) < 0.35);
    if (!spot) { spot = { p, n, k: 0 }; d.spots.push(spot); if (d.spots.length > 24) d.spots.shift(); }
    spot.k += o.amount ?? 1;
    const hard = d.surf === 'stone' || d.surf === 'concrete' || d.surf === 'brick' || d.surf === 'plaster' || d.surf === 'tile';
    if (hard && (o.now || spot.k >= TUNE.chipEvery)) {
      spot.k = 0; d.n++;
      const size = clamp(0.07 + d.n * 0.012, 0.07, 0.2) * (o.scale || 1) * Math.min(1, Math.max(...d.fr.he) * 1.5);
      this.ctx.decals.add('spall', p, n, { size: size * 3.2, color: d.col.map(v => v * 1.1), owner: obj });
      this.chunk(add(p, n, size * 0.5), n, size, d.col, d.surf, o.dir);
      this.ctx.burstFor(d.surf, { pos: add(p, n, 0.05), point: p, size: [size * 2, size * 2, size * 2], dir: n, scale: 0.6 + size * 3, chip: true });
    }
    return d.hits;
  }
  // A single irregular rigid chunk.
  chunk(p, n, size, col, surf = 'stone', dir) {
    if (!this.ctx.on('debris')) return null;
    const r = this.ctx.rng; let hull = boxHull(size, size * r.range(0.6, 1.1), size * r.range(0.4, 0.7));
    for (let i = 0; i < 7; i++) { const c = clip(hull, r.dir(), size * r.range(0.45, 0.8)); if (c) hull = c; }
    const m = hullMesh(hull, r), rec = { obj: null, bodies: [], age: 0, temp: true };
    const b = new Body().setup(m.he, Math.max(0.1, m.vol * 2400), m.pts); b.p = [...p];
    const sp = r.range(1.5, 3.5); b.v = [n[0] * sp + r.sym(1), n[1] * sp + r.range(0.5, 2), n[2] * sp + r.sym(1)]; b.w = [r.sym(8), r.sym(8), r.sym(8)];
    b.onHit = (bb, s) => { if (!bb.dusted) { bb.dusted = true; this.ctx.thud(bb.p, surf, 0.4); } };
    rec.bodies.push(b); this.makeRoom(1); this.sets.push(rec);
    this.attach(rec, [{ ...m, tint: col, innerTint: col }], this.material({}, surf, false), { grain: 0.7 });
    return b;
  }
  // Several loose chunks at once in one draw call (debris bursts).
  chunks(p, n, count, size, col, surf, speed = 4, spread = 0.6, box) {
    if (!this.ctx.on('debris') || count < 1) return;
    const r = this.ctx.rng, rec = { obj: null, bodies: [], age: 0, temp: true }, parts = [];
    this.makeRoom(count);
    for (let i = 0; i < count; i++) {
      const s = size * r.range(0.4, 1.2); let hull = surf === 'wood' ? boxHull(s * 3, s * 0.35, s * 0.7) : boxHull(s, s * r.range(0.5, 1), s * r.range(0.5, 1));
      for (let k = 0; k < 6; k++) { const c = clip(hull, r.dir(), s * (surf === 'wood' ? r.range(0.5, 2.5) : r.range(0.45, 0.8))); if (c) hull = c; }
      const m = hullMesh(hull, null), sh = r.range(0.8, 1.1);
      parts.push({ ...m, tint: col.map(v => v * sh) });
      const b = new Body().setup(m.he, Math.max(0.05, m.vol * (DENSITY[surf] || 1500)), m.pts);
      b.p = box ? [p[0] + r.sym(box[0] / 2), p[1] + r.sym(box[1] / 2), p[2] + r.sym(box[2] / 2)] : [p[0] + r.sym(size), p[1] + r.sym(size), p[2] + r.sym(size)];
      const d = r.cone(n, spread), v = speed * r.range(0.4, 1.2); b.v = d.map(x => x * v); b.w = [r.sym(10), r.sym(10), r.sym(10)];
      _q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); b.q = _q.toArray();
      rec.bodies.push(b);
    }
    this.sets.push(rec); this.attach(rec, parts, this.material({}, surf, false), { grain: 0.6 });
  }
  clearDamage(obj) { if (this.damage.delete(obj)) this.ctx.decals.removeOwner(obj); }

  // ------------------------------------------------------------ restore & budget
  restore(obj) {
    this.clearDamage(obj);
    const rec = this.byObj.get(obj); if (!rec) return false;
    this.drop(rec); obj.visible = rec.visible !== false; return true;
  }
  drop(rec) {
    for (const b of rec.bodies) this.ctx.phys.remove(b);
    rec.set?.dispose(); rec.set = null; rec.bodies = [];
    const i = this.sets.indexOf(rec); if (i >= 0) this.sets.splice(i, 1);
    if (rec.obj) this.byObj.delete(rec.obj);
  }
  liveBodies() { let n = 0; for (const s of this.sets) n += s.bodies.length; return n; }
  makeRoom(k) {
    const max = this.budget() * 2.5; let n = this.liveBodies() + k, guard = 0;
    // Temporary bursts go first, then the oldest shattered props (which stay hidden until restored).
    while ((n > max || this.sets.length > 40) && this.sets.length && guard++ < 100) {
      const rec = this.sets.find(s => s.temp && !s.fading) || this.sets.find(s => !s.fading && s.age > (n > max * 1.6 ? 0.3 : 1));
      if (!rec) break;
      if (rec.obj) { this.retire(rec); } else this.drop(rec);
      n = this.liveBodies() + k;
    }
  }
  retire(rec) { for (const b of rec.bodies) this.ctx.phys.remove(b); rec.set?.dispose(); rec.set = null; rec.bodies = []; this.sets.splice(this.sets.indexOf(rec), 1); }

  // ------------------------------------------------------------ loose bodies
  body(obj, o = {}) {
    const fr = obj?.isObject3D ? frameOf(obj) : null;
    const b = new Body();
    const he = o.halfExtents || (o.size ? o.size.map(v => v / 2) : fr ? fr.he : [o.radius || 0.25, o.radius || 0.25, o.radius || 0.25]);
    b.setup(he, o.mass || Math.max(0.2, he[0] * he[1] * he[2] * 8 * 400));
    if (o.radius && !o.size) { b.pts = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(d => d.map(v => v * o.radius)); b.rc = o.radius; }
    const c = fr ? fr.c.clone() : new THREE.Vector3(...(vec(o.pos) || [0, 0, 0])), q = fr ? fr.q.clone() : new THREE.Quaternion();
    b.p = c.toArray(); b.q = q.toArray(); b.v = [...(vec(o.vel) || [0, 0, 0])]; b.w = [...(vec(o.spin || o.angVel) || [0, 0, 0])];
    if (o.bounce != null) b.bounce = o.bounce; if (o.friction != null) b.fric = o.friction; if (o.drag != null) b.drag = o.drag; if (o.gravity != null) b.grav = o.gravity;
    b.ghost = !!o.ghost; b.age = 0.2; if (o.onHit) b.onHit = (bb, s) => o.onHit(s, handle);
    // offset from body frame to object frame
    const inv = new THREE.Matrix4().compose(c, q, new THREE.Vector3(1, 1, 1)).invert(), off = obj?.isObject3D ? inv.multiply(obj.matrixWorld) : null;
    const L = { b, obj, off, persist: this.ctx.persisting(o), life: o.life ?? Infinity };
    const handle = L.handle = {
      obj, get vel() { return b.v; }, set vel(v) { b.v = [...v]; b.wake(); }, get pos() { return b.p; }, get sleeping() { return b.sleep; }, body: b,
      push(imp, at) { b.impulse(imp.map(v => v / b.invM), vec(at)); b.age = 0.2; return handle; },
      wake() { b.wake(); b.age = 0.2; return handle; },
      remove: () => { this.ctx.phys.remove(b); const i = this.loose.indexOf(L); if (i >= 0) this.loose.splice(i, 1); },
    };
    this.ctx.phys.add(b); this.loose.push(L);
    return handle;
  }

  update(dt) {
    for (let i = this.sets.length - 1; i >= 0; i--) {
      const rec = this.sets[i]; rec.age += dt; if (!rec.set) continue;
      let s = 1;
      if (rec.bodies.length && rec.bodies.every(b => b.fallen)) { if (rec.obj) this.retire(rec); else this.drop(rec); continue; }
      if (rec.temp) { const life = rec.surf === 'glass' ? TUNE.shardLifeSec : TUNE.debrisLifeSec * 1.5; if (rec.age > life) { s = 1 - (rec.age - life) / TUNE.debrisFadeSec; if (s <= 0) { this.drop(rec); continue; } } }
      for (const b of rec.bodies) {
        if (b.sleep && b.drawn === s || b.fixed && b.drawn === s) continue;
        rec.set.set(b.ci, b.p, b.q, b.fallen ? 0 : s); b.drawn = b.sleep || b.fixed ? s : -1;
      }
    }
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const L = this.loose[i], b = L.b; L.life -= dt;
      if (L.life <= 0 || b.fallen) { L.handle.remove(); continue; }
      if (!L.off || (b.sleep && L.drawn)) continue; L.drawn = b.sleep;
      _m.compose(_p.fromArray(b.p), _q.fromArray(b.q), _s.set(1, 1, 1)).multiply(L.off);
      if (L.obj.parent) { L.obj.parent.updateWorldMatrix(true, false); _m.premultiply(_inv.copy(L.obj.parent.matrixWorld).invert()); }
      _m.decompose(L.obj.position, L.obj.quaternion, L.obj.scale);
    }
    if (this.recent.length) this.recent = this.recent.filter(r => this.ctx.frame - r.frame < 3);
  }
  recentlyShattered(p) { return this.recent.some(r => len(sub(r.c, p)) < r.r); }

  clear(all) {
    // Shattered props stay recorded so the restore() that follows a checkpoint reset still finds them.
    for (const rec of [...this.sets]) { if (rec.temp || all) this.drop(rec); else this.retire(rec); }
    if (all) this.byObj.clear();
    for (const obj of [...this.damage.keys()]) this.clearDamage(obj);
    for (const L of [...this.loose]) if (all || !L.persist) L.handle.remove();
    this.recent.length = 0;
  }
}

function splitPoly(p, maxA, r, depth) {
  const A = Math.abs(area2(p)); if (A <= maxA || depth > 4) return [p];
  // cut across the longest edge
  let bi = 0, bl = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; bi = i; } }
  const a = p[bi], b = p[(bi + 1) % p.length]; let nx = (b[0] - a[0]) / bl, ny = (b[1] - a[1]) / bl; const t = r.range(0.35, 0.65), tw = r.sym(0.5);
  const mx = a[0] + (b[0] - a[0]) * t, my = a[1] + (b[1] - a[1]) * t; [nx, ny] = [nx * Math.cos(tw) - ny * Math.sin(tw), nx * Math.sin(tw) + ny * Math.cos(tw)];
  const d = nx * mx + ny * my, L = [], R = [];
  for (let i = 0; i < p.length; i++) {
    const u = p[i], v = p[(i + 1) % p.length], du = u[0] * nx + u[1] * ny - d, dv = v[0] * nx + v[1] * ny - d;
    (du < 0 ? L : R).push(u);
    if ((du < 0) !== (dv < 0)) { const k = du / (du - dv), m = [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k]; L.push(m); R.push(m); }
  }
  return [L, R].filter(q => q.length >= 3 && Math.abs(area2(q)) > 1e-6).flatMap(q => splitPoly(q, maxA, r, depth + 1));
}

function extrude(poly, cx, cy, th, toL) {
  const pos = [], nor = [], inner = [], h = th / 2, P = (p, w) => toL(p[0] - cx, p[1] - cy, w);
  const o = toL(0, 0, 0), nz = sub(toL(0, 0, 1), o);
  const tri = (a, b, c, n, f) => {
    const e1 = sub(b, a), e2 = sub(c, a), cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) [b, c] = [c, b];
    pos.push(...a, ...b, ...c); nor.push(...n, ...n, ...n); inner.push(f, f, f);
  };
  const nb = nz.map(v => -v);
  for (let i = 1; i < poly.length - 1; i++) { tri(P(poly[0], h), P(poly[i], h), P(poly[i + 1], h), nz, 0); tri(P(poly[0], -h), P(poly[i], -h), P(poly[i + 1], -h), nb, 0); }
  const he = [0.005, 0.005, 0.005], pts = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]; let n = toL((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy, 0); const ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
    let en = toL(ey / l, -ex / l, 0); if (en[0] * n[0] + en[1] * n[1] + en[2] * n[2] < 0) en = en.map(v => -v);
    tri(P(a, h), P(b, h), P(b, -h), en, 1); tri(P(a, h), P(b, -h), P(a, -h), en, 1);
    const q = P(a, 0); for (let k = 0; k < 3; k++) he[k] = Math.max(he[k], Math.abs(q[k])); he[0] = Math.max(he[0], Math.abs(nz[0]) * h); he[1] = Math.max(he[1], Math.abs(nz[1]) * h); he[2] = Math.max(he[2], Math.abs(nz[2]) * h);
    if (pts.length < 6) pts.push(q);
  }
  return { pos, nor, inner, he, pts };
}
