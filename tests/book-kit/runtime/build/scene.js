// Loads a scene written by py/build (scene.bin), with its preview bake when it has one.
import * as THREE from '../three.js';
import { loadGeometry } from '../core/geo.js';
import { makeLights, makeFx, flamesCovered } from './fixtures.js';
import { color } from './materials.js';
import { TUNING, tier } from './tuning.js';

// Per-texture size caps that bring a scene's textures ({ path: [w, h] }) within `mb`, halving the largest first.
// Colour keeps its resolution longer than normal and roughness maps.
export function fitTextures(sizes, mb, max = 4096, skipNormals = false) {
  const T = Object.entries(sizes || {}).filter(([f]) => !(skipNormals && /_n\.webp$/.test(f))).map(([f, [w, h]]) => {
    const big = Math.max(w, h), cap = Math.min(big, max);
    return { f, cap, aspect: Math.min(w, h) / big, w: /_[no]\.webp$/.test(f) ? 1.6 : 1 };
  });
  const bytes = t => t.cap * t.cap * t.aspect * 5.33;
  let total = T.reduce((s, t) => s + bytes(t), 0);
  while (total > mb * 1048576) {
    let t = null; for (const c of T) if (c.cap > 64 && (!t || c.cap * c.w > t.cap * t.w)) t = c;
    if (!t) break;
    total -= bytes(t) * 0.75; t.cap = Math.floor(t.cap / 2);
  }
  return new Map(T.map(t => [t.f, t.cap]));
}

const dec = v => (Math.pow(2, (v / 255) * 14) - 1) / 256;

export async function loadScene(api, path, o = {}) {
  const { engine } = api, assets = engine.assets;
  if (!/\.bin$/.test(path)) path = path.replace(/\/?$/, '/') + 'scene.bin';
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  const pack = await assets.pack(path), S = pack.meta, A = pack.arrays;
  const root = new THREE.Group(); root.name = S.id || 'scene';
  const owned = [], B = o.bake === false ? null : S.baked;
  const kitLit = !!engine.impl?.setIrradiance && engine.impl.mode?.lighting !== 'host' && o.own !== true;
  let env = null, sky = null;
  const hdr = (name, m) => { const a = A[name], f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f[i] = dec(a[i]) * (m.scale || 1); return f; };
  if (B?.probe && api.backend && !kitLit) env = api.backend.environment(engine, hdr('probe', B.probe), B.probe.w, B.probe.h);
  if (B?.sky && api.backend && !kitLit) sky = api.backend.environment(engine, hdr('sky', B.sky), B.sky.w, B.sky.h);

  let lm = null;
  if (B?.lightmap) {
    const max = engine.q.level < 2 ? 1024 : 4096;
    const [map, dirMap] = await Promise.all([assets.texture(dir + B.lightmap.map, { srgb: false, repeat: false, mips: false, max }),
      B.lightmap.dir && (engine.q.level > 0 || B.sunVis) ? assets.texture(dir + B.lightmap.dir, { srgb: false, repeat: false, mips: false, max }) : null]);
    lm = { map, dirMap, encoding: 'log', scale: B.lightmap.scale || 1, channel: 1, hasSun: !!B.sunVis && !!dirMap && !engine.q.shadow, ao: 0.6, probe: B.probe };
  }
  const vb = B ? { vertex: true, hasSun: !!B.sunVis && !engine.q.shadow, ao: 0.8, probe: B.probe } : null;
  const more = !B ? {} : !kitLit ? { own: true, envMap: env?.texture, gain: B.emitGain ?? 1, viewGain: B.viewGain ?? 1 } : { gain: B.emitGain ?? 1, viewGain: B.viewGain ?? 1 };

  // Tiled surfaces carried by the scene itself, used when the surface module cannot draw them lit by this bake.
  const useOwn = !engine.services.surface || o.ownSurfaces || (B && o.ownSurfaces !== false);
  const cache = new Map();
  const caps = B?.textures ? fitTextures(B.textures, o.texMB ?? tier(TUNING.sceneTexMB, engine.q), tier(TUNING.texMaxPx, engine.q), engine.q.level === 0) : null;
  const fallback = S.surfaces ? async (id, p) => {
    const s = S.surfaces[id]; if (!s || !(useOwn || s.custom)) return null;
    if (!cache.has(id)) cache.set(id, api._textures({ map: s.map, normalMap: s.normalMap, ormMap: s.ormMap }, dir, true, caps));
    const t = await cache.get(id), k = 1 / s.sizeM, rep = x => { if (!x) return x; const c = x.clone(); c.repeat.set(k, k); c.needsUpdate = true; owned.push(c); return c; };
    let c = color(p.tint);
    if (p.recolor) { const r = color(p.recolor); c = c.multiply(new THREE.Color(r.r / Math.max(s.avg[0], 0.02), r.g / Math.max(s.avg[1], 0.02), r.b / Math.max(s.avg[2], 0.02))); }
    const avg = s.avg.map((v, i) => Math.min(1, v * [c.r, c.g, c.b][i]));
    const out = { map: rep(t.map), normalMap: rep(t.normalMap), ormMap: rep(t.ormMap), color: [c.r, c.g, c.b], roughness: 1, metalness: 1, avg, normalScale: p.normal ?? 1, name: id };
    const shift = p.rough != null ? p.rough - s.rough : 0;
    if (kitLit) out.tiled = { shift, metal: p.metal ?? -1, wear: p.wear ?? 0.2, dirt: p.dirt ?? 0.2, macro: p.macro ?? 0.5, ground: S.bounds?.[1] ?? 0, kind: s.kind, specular: p.specular ?? (s.kind === 'wood' ? 0.7 : 1) };
    else if (p.rough != null) out.roughness = Math.min(1, p.rough / Math.max(s.rough, 0.05));
    if (p.metal != null && s.metal > 0) out.metalness = p.metal;
    if (s.kind === 'fabric') { out.kind = 'cloth'; if (/velvet|velour/.test(id)) out.velvet = 0.6; if (p.velvet != null) out.velvet = p.velvet; }
    if (p.scatter) out.transmission = p.scatter * 0.6;
    if (p.sheer) Object.assign(out, { opacity: p.sheer, cast: false, transmission: 1 });
    if (s.cut) Object.assign(out, { alphaTest: 0.5, doubleSide: true });
    if (p.side === 'double') out.doubleSide = true;
    return out;
  } : null;

  const sun = B ? B.sun : S.sun || S.env?.sun;
  const meshes = await Promise.all((S.meshes || []).map(async m => {
    if ((m.detail || 0) > engine.q.level || m.hidden) return null;
    const g = loadGeometry(m.geo ? pack : await assets.pack(dir + m.file), { mesh: m.geo, lod: o.lod ?? tier(TUNING.sceneLod, engine.q) });
    const bake = !B ? null : m.lit === 'lightmap' ? lm : g.attributes.bakeLight ? vb : null;
    const mats = await api._materials(g, m.geo ? dir : dir + m.file.slice(0, m.file.lastIndexOf('/') + 1), { bake, fallback, more, caps, own: id => !!S.surfaces?.[id] && (useOwn || S.surfaces[id].custom) });
    const mesh = new THREE.Mesh(g, mats.length === 1 ? mats[0] : mats); mesh.name = m.id || '';
    if (m.matrix) new THREE.Matrix4().fromArray(m.matrix).decompose(mesh.position, mesh.quaternion, mesh.scale);
    const kinds = g.userData.groups.map(x => x.params?.kind);
    mesh.castShadow = m.cast !== false && (m.blocker || !(B && m.lit === 'none') && !kinds.every(k => ['glass', 'unlit', 'backdrop', 'decal', 'additive', 'emissive'].includes(k))); mesh.receiveShadow = true;
    if (mesh.castShadow && B) mesh.userData.kit = { static: true };
    owned.push(g, ...mats.filter(x => x.userData.prop)); root.add(mesh); return mesh;
  }));

  let pop = null;
  const inst = (S.instances || []).filter(i => !i.merged);
  if (inst.length) {
    for (const i of inst) if (i.file && !api.has(i.prop)) api.register(i.prop, dir + i.file);
    pop = await api.populate(inst.map(i => ({ ...i, id: i.prop })), root, { lights: false, fx: false, contact: !B });
  }
  const parent = o.parent === undefined ? engine.scene : o.parent; parent?.add(root); root.updateMatrixWorld(true);

  const undo = [];
  let lights = { list: [], dispose() {} };
  if (o.env !== false) {
    if (kitLit) {
      const e = { indoor: !!S.indoor, bounds: S.bounds, sun: sun ? { ...sun } : false, ...(S.indoor ? { fog: { aerial: 0 } } : {}), ...(S.env || {}), ...(o.env || {}) };
      e.exposure = (e.exposure || 0) + Math.log2(o.exposure || 1);
      if (B) {
        e.sky = B.sky ? { data: { width: B.sky.w, height: B.sky.h, rgb: hdr('sky', B.sky) } } : 'none';
        if (B.volume) e.gi = { min: B.volume.min, step: B.volume.step, dims: B.volume.dims, sh: Float32Array.from(A.volSH), sun: A.volSun ? Float32Array.from(A.volSun) : undefined, fade: 1 };
      } else {
        e.sky = S.sky || 'none'; if (e.sky.hdri && !/\.bin$/.test(e.sky.hdri)) { e.sky = { ...e.sky }; delete e.sky.hdri; }
        e.gi ??= 'auto';
        if (S.probes?.length) e.probes = S.probes;
      }
      if (S.fogVolumes) e.volumes = S.fogVolumes;
      else if (sun && S.indoor && S.bake?.shafts && S.portals?.length) {
        // one sun shaft per window that faces the sun
        const d = new THREE.Vector3(...sun.dir).normalize();
        e.volumes = S.portals.filter(p => !p.stained && d.dot(new THREE.Vector3(...p.normal)) < -0.1).map(p => ({ type: 'shaft', sun: true, pos: p.pos, size: p.size, length: Math.min(12, p.pos[1] / Math.max(d.y, 0.2) + 1), intensity: S.bake.shafts, softness: 0.6 }));
      }
      const look = o.look || S.look || (B ? { preset: 'filmic', exposure: { auto: false, fixed: B.exposure || 1 } } : null);
      engine.setEnvironment(e); if (look) engine.setLook(look);
      if (B?.probe) { const p = engine.addProbe({ pos: B.probe.pos, box: B.probe.box, data: { width: B.probe.w, height: B.probe.h, rgb: hdr('probe', B.probe) } }); undo.push(() => p.remove?.()); }
      if (B?.volume) undo.push(() => engine.setIrradiance(null));
      lights = makeLights(engine, (S.lights || []).filter(l => !l.bakeOnly).map(l => (B && l.mode !== 'dynamic' ? { ...l, baked: true, shadow: false, intensity: l.intensity * (B.gain || 1) } : l)), { parent: root });
    } else if (B) {
      const E = engine.env, prev = { bg: engine.scene.background, env: engine.scene.environment, x: E.exposure, si: E.sunIntensity, sky: E.sky, gr: E.ground };
      const hidden = []; engine.scene.traverse(l => { if ((l.isDirectionalLight || l.isHemisphereLight || l.isAmbientLight) && l.visible) { l.visible = false; hidden.push(l); } });
      engine.scene.background = sky ? sky.source || sky.texture : new THREE.Color(0, 0, 0);
      if (env) engine.scene.environment = env.texture;
      E.exposure = (B.exposure || 1) * (o.exposure || 1); if (engine.renderer) engine.renderer.toneMappingExposure = E.exposure;
      if (sun && engine.q.shadow) {
        const L = new THREE.DirectionalLight(color(sun.color), sun.intensity), b = new THREE.Box3(new THREE.Vector3(...S.bounds.slice(0, 3)), new THREE.Vector3(...S.bounds.slice(3)));
        const c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2;
        L.position.copy(c).addScaledVector(new THREE.Vector3(...sun.dir).normalize(), r * 2); L.target.position.copy(c);
        L.castShadow = true; const sc = L.shadow.camera; sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = r * 0.5; sc.far = r * 3.5; sc.updateProjectionMatrix();
        const ms = Math.min(4096, engine.q.shadow * (engine.q.level >= 3 ? 2 : 1)); L.shadow.mapSize.set(ms, ms); L.shadow.bias = -0.0004; L.shadow.normalBias = (r * 2 / ms) * 1.5; L.shadow.radius = 2;
        root.add(L, L.target); undo.push(() => L.dispose());
        for (const m of meshes) if (m) for (const mt of [].concat(m.material)) mt.shadowSide = THREE.DoubleSide;
      }
      undo.push(() => { hidden.forEach(l => (l.visible = true)); engine.scene.background = prev.bg; engine.scene.environment = prev.env; Object.assign(E, { exposure: prev.x, sunIntensity: prev.si, sky: prev.sky, ground: prev.gr }); });
    } else {
      if (sun) { engine.env.sunDir.set(...sun.dir).normalize(); engine.env.sunColor.copy(color(sun.color)); engine.env.sunIntensity = sun.intensity ?? 3; }
      lights = makeLights(engine, (S.lights || []).filter(l => !l.bakeOnly), { parent: root });
    }
  }
  const handOver = o.fx !== false && engine.services.fx && S.fx?.length && meshes.every(m => !m || flamesCovered(m.geometry, S.fx, m.matrix));
  const fx = handOver ? makeFx(engine, S.fx, root) : { list: [], dispose() {} };
  if (fx.list.length) for (const m of meshes) if (m) for (const mt of [].concat(m.material)) if (mt.userData.prop?.flame) mt.visible = false;
  if (o.cutaway !== undefined) root.userData.kit = { cutaway: o.cutaway };
  return {
    id: S.id, root, desc: S, marks: S.marks || {}, lights: lights.list, colliders: [...(S.colliders || []), ...(pop?.colliders || [])], cameras: S.cameras || {}, layout: S.layout || S.data?.layout,
    object: n => root.getObjectByName(n),
    dispose() { pop?.dispose(); lights.dispose(); fx.dispose(); undo.forEach(f => f()); owned.forEach(x => x.dispose()); env?.dispose(); sky?.dispose(); root.removeFromParent(); },
  };
}
