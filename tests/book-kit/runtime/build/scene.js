// Loads a scene written by py/build (scene.bin), with its preview bake when it has one.
import * as THREE from '../three.js';
import { loadGeometry } from '../core/geo.js';
import { makeLights, makeFx } from './fixtures.js';
import { color } from './materials.js';

const dec = v => (Math.pow(2, (v / 255) * 14) - 1) / 256;

export async function loadScene(api, path, o = {}) {
  const { engine } = api, assets = engine.assets;
  if (!/\.bin$/.test(path)) path = path.replace(/\/?$/, '/') + 'scene.bin';
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  const pack = await assets.pack(path), S = pack.meta, A = pack.arrays;
  const root = new THREE.Group(); root.name = S.id || 'scene';
  const owned = [], B = o.bake === false ? null : S.baked;
  const kitLit = !!engine.impl?.setIrradiance && o.own !== true;
  let env = null, sky = null;
  const hdr = (name, m) => { const a = A[name], f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f[i] = dec(a[i]) * (m.scale || 1); return f; };
  if (B?.probe && api.backend && !kitLit) env = api.backend.environment(engine, hdr('probe', B.probe), B.probe.w, B.probe.h);
  if (B?.sky && api.backend && !kitLit) sky = api.backend.environment(engine, hdr('sky', B.sky), B.sky.w, B.sky.h);

  let lm = null;
  if (B?.lightmap) {
    const max = engine.q.level < 2 ? 1024 : 4096;
    const [map, dirMap] = await Promise.all([assets.texture(dir + B.lightmap.map, { srgb: false, repeat: false, mips: false, max }),
      B.lightmap.dir && engine.q.level > 0 ? assets.texture(dir + B.lightmap.dir, { srgb: false, repeat: false, mips: false, max }) : null]);
    lm = { map, dirMap, encoding: 'log', scale: B.lightmap.scale || 1, channel: 1, hasSun: false, ao: 0.6, probe: B.probe };
  }
  const vb = B ? { vertex: true, hasSun: false, ao: 0.8, probe: B.probe } : null;
  const more = B && !kitLit ? { own: true, envMap: env?.texture, gain: B.emitGain ?? 1 } : {};

  // Tiled surfaces carried by the scene itself, used when the surface module cannot draw them lit by this bake.
  const useOwn = S.surfaces && (!engine.services.surface || (B && !kitLit) || o.ownSurfaces);
  const cache = new Map();
  const fallback = useOwn ? async (id, p) => {
    const s = S.surfaces[id]; if (!s) return null;
    if (!cache.has(id)) cache.set(id, api._textures({ map: s.map, normalMap: s.normalMap, ormMap: s.ormMap }, dir, true));
    const t = await cache.get(id), k = 1 / s.sizeM, rep = x => { if (!x) return x; const c = x.clone(); c.repeat.set(k, k); c.needsUpdate = true; owned.push(c); return c; };
    let c = color(p.tint);
    if (p.recolor) { const r = color(p.recolor); c = c.multiply(new THREE.Color(r.r / Math.max(s.avg[0], 0.02), r.g / Math.max(s.avg[1], 0.02), r.b / Math.max(s.avg[2], 0.02))); }
    const out = { map: rep(t.map), normalMap: rep(t.normalMap), ormMap: rep(t.ormMap), color: [c.r, c.g, c.b], roughness: 1, metalness: 1, avg: s.avg, normalScale: p.normal ?? 1 };
    if (p.rough != null) out.roughness = Math.min(1, p.rough / Math.max(s.rough, 0.05));
    if (p.metal != null && s.metal > 0) out.metalness = p.metal;
    if (s.cut) Object.assign(out, { alphaTest: 0.5, doubleSide: true });
    if (p.side === 'double') out.doubleSide = true;
    return out;
  } : null;

  const sun = B ? B.sun : S.sun || S.env?.sun;
  const meshes = await Promise.all((S.meshes || []).map(async m => {
    if ((m.detail || 0) > engine.q.level || m.hidden) return null;
    const g = loadGeometry(m.geo ? pack : await assets.pack(dir + m.file), { mesh: m.geo, lod: engine.q.level === 0 ? 2 : engine.q.level === 1 ? 1 : 0 });
    const bake = !B ? null : m.lit === 'lightmap' ? lm : g.attributes.bakeLight ? vb : null;
    const mats = await api._materials(g, m.geo ? dir : dir + m.file.slice(0, m.file.lastIndexOf('/') + 1), { bake, fallback, more });
    const mesh = new THREE.Mesh(g, mats.length === 1 ? mats[0] : mats); mesh.name = m.id || '';
    if (m.matrix) new THREE.Matrix4().fromArray(m.matrix).decompose(mesh.position, mesh.quaternion, mesh.scale);
    const kinds = g.userData.groups.map(x => x.params?.kind);
    mesh.castShadow = m.cast !== false && !kinds.every(k => k === 'glass' || k === 'unlit' || k === 'decal'); mesh.receiveShadow = true;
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
      const e = { ...(S.env || {}), indoor: !!S.indoor, bounds: S.bounds, sun: sun ? { ...sun } : false };
      if (B?.sky) e.sky = { data: { width: B.sky.w, height: B.sky.h, rgb: hdr('sky', B.sky) } };
      engine.setEnvironment?.(e); if (S.look) engine.setLook?.(S.look);
      if (B?.probe) { const p = engine.addProbe?.({ pos: B.probe.pos, box: B.probe.box, data: { width: B.probe.w, height: B.probe.h, rgb: hdr('probe', B.probe) } }); if (p) undo.push(() => p.remove?.()); }
      lights = makeLights(engine, (S.lights || []).map(l => (B ? { ...l, baked: true, shadow: false, intensity: l.intensity * (B.gain || 1) } : l)), { parent: root });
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
      lights = makeLights(engine, S.lights || [], { parent: root });
    }
  }
  const fx = o.fx === false ? { dispose() {} } : makeFx(engine, S.fx || [], root);
  return {
    id: S.id, root, desc: S, marks: S.marks || {}, lights: lights.list, colliders: [...(S.colliders || []), ...(pop?.colliders || [])], cameras: S.cameras || {}, layout: S.layout || S.data?.layout,
    object: n => root.getObjectByName(n),
    dispose() { pop?.dispose(); lights.dispose(); fx.dispose(); undo.forEach(f => f()); owned.forEach(x => x.dispose()); env?.dispose(); sky?.dispose(); root.removeFromParent(); },
  };
}
