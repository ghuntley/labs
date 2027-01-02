// glTF loading: library material swap, lightmaps, vertex bakes and authored markers.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneSkinned } from '../vendor/addons/utils/SkeletonUtils.js';
import { resolveMaterial } from './matlib.js';

const MAT_KEYS = ['tint', 'color', 'rough', 'metal', 'scale', 'wet', 'grime', 'emit', 'emit_k', 'wear', 'macro', 'glow', 'bump', 'rot', 'double', 'opacity', 'dirt', 'lit', 'glowK', 'mode', 'scroll', 'sss', 'sheen', 'puddles', 'uv', 'reflect', 'seed', 'depth', 'anti', 'keepHue', 'mul', 'wettable', 'fit'];
const parse = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } };
const dirOf = p => p.slice(0, p.lastIndexOf('/') + 1);
const beside = (path, f) => (f.startsWith('assets/') ? f : dirOf(path) + f);

// Inherited node flags: multi-material glTF nodes keep extras on the parent group.
function flagsOf(n, root) {
  const f = { ...n.userData };
  for (let p = n.parent; p && p !== root; p = p.parent) for (const k in p.userData) if (!(k in f)) f[k] = p.userData[k];
  return f;
}

export function libParams(src) {
  const u = src.userData || {}, p = {};
  for (const k of MAT_KEYS) if (u[k] !== undefined) p[k] = u[k];
  for (const k of ['bay', 'window', 'offset']) if (u[k] !== undefined) p[k] = parse(u[k]);
  if (u.glow_k !== undefined) p.glowK = u.glow_k;
  if (src.side === THREE.DoubleSide && p.double === undefined) p.double = true;
  p.flipV = true;
  return p;
}

export function createModelLoader(R, lib) {
  const lmCache = new Map(), baked = new Map();

  async function lightmap(path) {
    if (!lmCache.has(path)) lmCache.set(path, R.assets.texture(path, { srgb: true, flipY: false, aniso: 1 }).then(t => {
      t.flipY = false; t.channel = 1; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
    }).catch(e => { console.warn('gfx: lightmap missing', path); lmCache.delete(path); return null; }));
    return lmCache.get(path);
  }
  function withLightmap(m, tex, k, sun) {
    const key = `${m.uuid}|${tex.uuid}|${k}|${sun}`;
    let b = baked.get(key);
    if (!b) {
      b = lib.clone(m); b.lightMap = tex; b.lightMapIntensity = k * Math.PI;
      if (sun) b.userData.sunBaked = true;
      b.userData.mxBaked = true; baked.set(key, b);
    }
    return b;
  }
  // Move COLOR_0 into our own attribute so three.js does not tint with it.
  function adoptColors(g, decode) {
    if (g.attributes.mxCol) return true;
    const c = g.attributes._mxcol || g.attributes._mx_col || g.attributes.color; if (!c) return false;
    const a = new Float32Array(c.count * 4);
    for (let i = 0; i < c.count; i++) {
      a[i * 4] = decode(c.getX(i)); a[i * 4 + 1] = decode(c.getY(i)); a[i * 4 + 2] = decode(c.getZ(i)); a[i * 4 + 3] = c.itemSize > 3 ? c.getW(i) : 1;
    }
    g.setAttribute('mxCol', new THREE.BufferAttribute(a, 4));
    return true;
  }

  return async function loadModel(path, o = {}) {
    o = o || {};
    const g = await R.assets.gltf(path);
    let skinned = false; g.scene.traverse(n => { if (n.isSkinnedMesh) skinned = true; });
    const root = skinned ? cloneSkinned(g.scene) : g.scene.clone(true);
    const ex = { ...(g.parser?.json?.scenes?.[g.parser.json.scene || 0]?.extras || {}), ...g.scene.userData };
    const lmName = o.lightmap === false ? null : (typeof o.lightmap === 'string' ? o.lightmap : ex.lm);
    const lm = lmName ? await lightmap(beside(path, lmName)) : null;
    const lmK = (o.lmRange ?? ex.lm_range ?? 4) * (o.lightmapIntensity ?? 1);
    const lmSun = !!(o.sunBaked ?? ex.lm_sun);
    const vb = o.vbake ?? ex.vbake ?? 0;
    const ids = new Set(), meshes = [], marks = [], own = {}, info = { baked: 0, meshes: 0, lights: [], volumes: [], probes: [], colliders: [] };
    root.traverse(n => {
      if (n.isMesh) { meshes.push(n); for (const m of [].concat(n.material)) if (m?.name?.startsWith('lib_')) ids.add(m.name); }
      else if (n.userData && (n.userData.mx_light || n.userData.mx_volume || n.userData.mx_probe)) marks.push(n);
    });
    if (o.wait !== false) await lib.load([...ids]);

    const swap = (m, n, f) => {
      if (!m) return m;
      const useLm = lm && f.lm && n.geometry.attributes.uv1;
      const custom = o.materials?.[m.name] ?? o.materials?.[m.name?.split('.')[0]];
      if (custom?.isMaterial) return custom;
      if (m.name?.startsWith('lib_')) {
        const id = m.name.slice(4).split(/__|\./)[0];
        if (!resolveMaterial(id)) console.warn(`gfx: unknown library material ${m.name} in ${path}`);
        const p = { ...libParams(m), ...(o.params || {}), ...(typeof custom === 'string' ? {} : custom || {}) };
        const mid = typeof custom === 'string' ? custom : id;
        const u = m.userData || {};
        const vrange = f.vbake ?? (vb && !useLm && f.vbake !== 0 && u.vbake !== 0 ? vb : 0);
        if (vrange && adoptColors(n.geometry, x => x * x)) { p.vbake = vrange === true || vrange === 1 && vb ? vb || 4 : vrange; if (lmSun) p.sunBaked = true; info.baked++; }
        else if ((f.masks || u.masks || ex.masks) && adoptColors(n.geometry, x => x)) p.masks = true;
        else if (u.vcol && n.geometry.attributes.color) p.vertexColors = true;
        if (!n.geometry.attributes.uv) p.uv = 'world';
        let out;
        if (u.own || o.own?.includes?.(m.name)) out = own[m.name] ||= lib.material(mid, { ...p, unique: true });
        else out = lib.material(mid, p);
        const kind = out.userData.mx.kind;
        if (useLm && (kind === 'std' || kind === 'facade')) { info.baked++; return withLightmap(out, lm, lmK, lmSun); }
        return out;
      }
      if (useLm && m.isMeshStandardMaterial) { info.baked++; return withLightmap(m, lm, lmK, lmSun); }
      return m;
    };

    const q = R.q;
    for (const n of meshes) {
      const f = flagsOf(n, root);
      const isCol = n.name.startsWith('col_') || (n.parent !== root && n.parent?.name.startsWith('col_'));
      if (isCol) { n.visible = false; n.userData.noGI = true; info.colliders.push(n); continue; }
      if (f.mx_detail && q.detail < f.mx_detail) { n.visible = false; continue; }
      info.meshes++;
      n.material = Array.isArray(n.material) ? n.material.map(m => swap(m, n, f)) : swap(n.material, n, f);
      const m0 = [].concat(n.material)[0], cfg = m0?.userData?.mx;
      const glassy = cfg ? cfg.noShadow : m0 && (m0.transparent || m0.transmission > 0.5);
      n.castShadow = o.shadow !== false && !f.noshadow && !glassy;
      n.receiveShadow = !f.norecv;
      if (f.nogi || f.noGI) n.userData.noGI = true;
      if (f.fixed) n.userData.fixed = true;
      if (cfg && !n.userData.surface) n.userData.surface = cfg.surf;
      if (f.refl && o.markers !== false) info.refl = (info.refl || []).concat([[n, f.refl]]);
      if (f.shadow2 && m0 && m0.shadowSide == null) m0.shadowSide = THREE.DoubleSide;
    }

    // Optional auto instancing of repeated nodes tagged mx_inst.
    if (o.instance !== false) instanceTagged(root);

    root.updateMatrixWorld(true);
    if (o.markers !== false) {
      const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
      const place = (d, n) => {
        n.getWorldPosition(wp); n.getWorldQuaternion(wq);
        const out = { ...d, pos: d.pos || wp.toArray() };
        if (!d.target && !d.dir && (d.type === 'spot' || d.type === 'area' || d.kind === 'shaft' || /cone|shaft|beam|blinds|holes/.test(d.type || ''))) out.dir = new THREE.Vector3(0, 0, -1).applyQuaternion(wq).toArray();
        return out;
      };
      for (const n of marks) {
        const u = n.userData;
        if (u.mx_light) info.lights.push(place(parse(u.mx_light) || {}, n));
        if (u.mx_volume) info.volumes.push(place(parse(u.mx_volume) || {}, n));
        if (u.mx_probe) info.probes.push(place(parse(u.mx_probe) || {}, n));
      }
      for (const [k, list] of [['mx_lights', info.lights], ['mx_volumes', info.volumes], ['mx_probes', info.probes]]) { const a = parse(ex[k]); if (Array.isArray(a)) list.push(...a); }
      if (info.lights.length || info.volumes.length || info.probes.length || info.refl) R._adopt?.(root, info, { baked: info.baked > 0, ...o });
    }
    if (ex.gi && o.gi !== false) {
      try { R._giFile?.(await R.assets.buffer(beside(path, ex.gi)), root); } catch (e) { console.warn('gfx: probe grid missing', ex.gi); }
    }
    if (info.baked) R._baked?.(root, info.baked / Math.max(1, info.meshes), lmSun);

    Object.defineProperty(root.userData, 'gltf', { value: g, enumerable: false, configurable: true, writable: true });
    Object.defineProperty(root.userData, 'mx', { value: { ...info, own, animations: g.animations, extras: ex, node: name => root.getObjectByName(name) }, enumerable: false, configurable: true, writable: true });
    return root;
  };
}

function instanceTagged(root) {
  const groups = new Map();
  root.traverse(n => { if (n.userData?.mx_inst && n.parent) { const k = n.parent.uuid + '|' + n.userData.mx_inst; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); } });
  if (!groups.size) return;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4(), mm = new THREE.Matrix4();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const first = list[0], parent = first.parent;
    inv.copy(parent.matrixWorld).invert();
    const parts = []; first.traverse(c => { if (c.isMesh) parts.push(c); });
    for (const c of parts) {
      const local = new THREE.Matrix4().copy(first.matrixWorld).invert().multiply(c.matrixWorld);
      const im = new THREE.InstancedMesh(c.geometry, c.material, list.length);
      list.forEach((n, j) => im.setMatrixAt(j, mm.multiplyMatrices(inv, n.matrixWorld).multiply(local)));
      im.castShadow = c.castShadow; im.receiveShadow = c.receiveShadow; im.name = 'inst_' + first.userData.mx_inst; im.userData = { ...c.userData };
      im.computeBoundingSphere(); im.computeBoundingBox(); parent.add(im);
    }
    for (const n of list) n.removeFromParent();
  }
}
