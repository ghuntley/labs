// glTF loading: swaps in library materials, shades custom ones, and prepares meshes for the surface shader.
import * as THREE from '../vendor/three.module.min.js';
import { clone } from '../vendor/addons/utils/SkeletonUtils.js';
import { analyze, needsMetricUv, metricUv, boxUv } from './geometry.js';
import { resolveId } from './materials.js';
import { swayDepth, canopyDepth } from './surface.js';

const S = new THREE.Vector3();
const libId = name => (name && /^lib_/i.test(name) ? name.slice(4).split(/__|\./)[0] : null);
const under = (n, re) => { for (let o = n; o; o = o.parent) if (re.test(o.name)) return o; return null; };
const flag = (n, k) => { for (let o = n; o; o = o.parent) if (o.userData?.[k] !== undefined) return o.userData[k]; return undefined; };

let adopt = null;
export const setAdopter = fn => { adopt = fn; };

// Brings one mesh in line with what its material expects.
export function prepare(mesh, q, budget) {
  const g = mesh.geometry; if (!g || !g.attributes.position || mesh.userData.gfx) return;
  const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  let lib = false, form = false;
  for (const m of ms) { if (m && !m.s2 && m.userData?.lib && m.userData.params && adopt) adopt(m); const f = m?.s2?.f; if (!f) continue; if (f.lib) lib = true; if (f.form) form = true; if (f.sway && ms.length === 1 && !mesh.customDepthMaterial && !mesh.isSkinnedMesh) mesh.customDepthMaterial = swayDepth(m);
    if (ms.length === 1 && mesh.castShadow && !mesh.isSkinnedMesh && !f.char && m.userData.gaps !== false && (m.userData.kind === 'foliage' ? f.lib || m.alphaTest > 0 : !m.userData.kind && m.alphaTest > 0 && m.side === THREE.DoubleSide && f.sss)) canopyDepth(mesh, m); }
  if (!lib && !form) return;
  if (mesh.isSkinnedMesh || mesh.isBatchedMesh) { if (lib && needsMetricUv(g) && !g.attributes.uv) mesh.geometry = metricUv(g); return; }
  mesh.getWorldScale(S);
  if (mesh.isInstancedMesh && mesh.count) { const e = mesh.instanceMatrix.array, k = Math.hypot(e[0], e[1], e[2]) || 1; S.multiplyScalar(k); }
  if (!(S.x > 1e-6)) S.set(1, 1, 1);
  if (lib && needsMetricUv(g) && !mesh.userData.keepUv) {
    const r = v => Math.round(Math.abs(v) * 100) / 100 || 0.01;
    mesh.geometry = metricUv(g, new THREE.Vector3(r(S.x), r(S.y), r(S.z)));
  }
  const G = mesh.geometry;
  if (form && q.detail > 0 && G.userData.s2Form === undefined && !mesh.userData.noEdges) {
    const tris = (G.index ? G.index.count : G.attributes.position.count) / 3;
    if (budget) { if (budget.left <= 0) { budget.later.push(mesh); return; } budget.left -= tris; }
    if (G.attributes.position.usage === THREE.DynamicDrawUsage) { G.userData.s2Form = false; return; }
    try { analyze(G, (Math.abs(S.x) + Math.abs(S.y) + Math.abs(S.z)) / 3); } catch (e) { console.warn('gfx: could not read mesh edges', e); }
  }
}

const fixedUv = new WeakMap();
function restored(geo, s) {
  let g = fixedUv.get(geo);
  if (!g) { g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of ['position', 'normal']) { const a = g.attributes[k]; if (a && (a.normalized || a.isInterleavedBufferAttribute)) { const f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } g.setAttribute(k, new THREE.BufferAttribute(f, 3)); } } g = boxUv(g, s.clone()); fixedUv.set(geo, g); }
  return g;
}
// Quantised files fold a scale into mesh nodes. Props are moved by the game, so give them a clean parent.
function unwrapProps(root) {
  const list = []; root.traverse(n => { if (n.isMesh && n.name.startsWith('prop_') && n.geometry.attributes.position.normalized) list.push(n); });
  for (const n of list) {
    n.geometry.computeBoundingBox(); const b = n.geometry.boundingBox.clone().applyMatrix4(n.matrix);
    const holder = new THREE.Group(); holder.name = n.name; holder.userData = { ...n.userData }; n.name += '_mesh';
    holder.position.set((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
    n.parent.add(holder); holder.add(n); n.position.sub(holder.position);
  }
}

export async function loadModel(path, p, ctx) {
  const { assets, mats, q } = ctx;
  const gltf = typeof path === 'string' ? await assets.gltf(path) : path;
  const src = gltf.scene || gltf;
  // swap on the cached original once, so every copy shares materials and prepared geometry
  src.updateMatrixWorld(true);
  const swaps = p.materials || p.swap || {};
  const convert = (m, node) => {
    if (!m) return m;
    const over = swaps[m.name] ?? swaps[libId(m.name)];
    if (over?.isMaterial) return over;
    const id = typeof over === 'string' ? over : libId(m.name) || (m.userData?.lib && !m.s2 ? m.userData.lib : null);
    if (id) {
      const { name, ...extras } = m.userData || {};
      for (const k in extras) if (typeof extras[k] === 'string' && extras[k][0] === '{') try { extras[k] = JSON.parse(extras[k]); } catch { /* plain text */ }
      const o = { ...extras, ...(p.params || {}), ...(over && typeof over === 'object' ? over : {}) };
      if (p.tint && o.tint === undefined && resolveId(id)) o.tint = p.tint;
      if (o.vertexColors && !node.geometry.attributes.color) delete o.vertexColors;
      return mats.material(id, o);
    }
    if (p.shade === false) return m;
    if (node.isSkinnedMesh && !m.userData.kind && m.userData.pom === undefined) return mats.shade(m, { character: true, ...p.params });
    return mats.shade(m, p.params && !m.s2 ? { ...p.params } : {});
  };
  const root = clone(src);
  unwrapProps(root); root.updateMatrixWorld(true);
  const jobs = [];
  root.traverse(n => {
    if (n.isLight) { if (!p.lights) n.visible = false; else jobs.push(n); return; }
    if (/^col_/i.test(n.name) || n.userData.col) { n.visible = false; n.userData.collider = true; }
    if (!n.isMesh) return;
    if (under(n, /^col_/i)) { n.visible = false; return; }
    const ns = flag(n, 'noshadow') || p.shadow === false || p.castShadow === false;
    n.material = Array.isArray(n.material) ? n.material.map(m => convert(m, n)) : convert(n.material, n);
    const m0 = [].concat(n.material)[0];
    n.castShadow = !ns && !(m0?.transparent && m0.opacity < 0.6) && m0?.userData?.lib !== 'glow';
    n.receiveShadow = p.receiveShadow ?? !flag(n, 'noreceive');
    // exporters drop UVs from untextured materials; put metric ones back
    const isLib = [].concat(n.material).some(m => m?.s2?.f.lib);
    if (isLib && !n.geometry.attributes.uv) { n.getWorldScale(S); n.geometry = restored(n.geometry, S); }
    prepare(n, q);
  });
  for (const l of jobs) {
    const w = l.getWorldPosition(new THREE.Vector3());
    const lamp = ctx.addLight({ type: l.isSpotLight ? 'spot' : 'point', pos: [w.x, w.y, w.z], color: l.color, intensity: l.userData.intensity ?? Math.min(60, l.intensity / 50), range: l.distance || 12, angle: l.angle, flicker: l.userData.flicker, parent: root, target: l.isSpotLight ? [w.x, w.y - 5, w.z] : undefined });
    (root.userData.lights ||= []).push(lamp); l.removeFromParent();
  }
  root.userData.animations = gltf.animations || [];
  if (p.scale) root.scale.multiplyScalar(p.scale);
  if (p.pos) root.position.fromArray(p.pos);
  if (p.yaw) root.rotation.y = p.yaw;
  return root;
}
