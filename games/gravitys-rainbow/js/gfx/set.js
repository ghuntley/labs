// Loads a baked set (or a grey stand-in built from its layout) and owns its lights.
import * as THREE from './three.js';
import * as A from './assets.js';
import { Probes, objectLight, shIrradiance, useBaked } from './light.js';
import { surface } from './materials.js';
import { layoutOf, setData, BUILT } from '../sets/index.js';

export async function loadSet(engine, id, onProgress = () => {}) {
  const meta = await setData(id), layout = layoutOf(id, meta);
  const set = meta ? await baked(engine, id, meta, layout, onProgress) : standIn(engine, id, layout);
  set.layout = layout; set.id = id;
  if (layout.ride) tile(set, layout.ride.tile || 60);
  const hook = BUILT[id]?.hook;
  if (hook) { try { set.hook = await (await hook()).default?.(engine, set); } catch (e) { console.error('set hook', id, e); } }
  return set;
}

// Repeats a length of tunnel end to end. scroll(m) slides it past the origin.
function tile(set, len) {
  const strip = new THREE.Group(); strip.add(...set.root.children); set.root.add(strip);
  for (const k of [-1, 1, 2, 3]) { const c = strip.clone(); c.position.z = -k * len; strip.parent.add(c); }
  set.scroll = m => { set.root.position.z = ((m % len) + len) % len; };
  set.scroll(0);
}

function base(engine, meta) {
  const root = new THREE.Group(), owned = [], tags = {};
  const set = {
    root, meta, tags, probes: null, env: null, sun: null, lights: [], look: meta.look || {}, shots: meta.shots || {},
    own: o => (owned.push(o), o),
    show(tag, on = true) { for (const o of tags[tag] || []) o.visible = on; },
    // Gives a moving object the baked light around it. Call the returned function each frame or after it moves.
    attach(obj, { offset = 1 } = {}) {
      const L = objectLight(), p = new THREE.Vector3(), s = { sh: new Float32Array(12), sun: 1 };
      obj.traverse(o => {
        if (!o.isMesh) return;
        const conv = src => {
          const c = src.isNodeMaterial ? src.clone() : engine.renderer.library.fromMaterial(src);
          if (set.probes && c.isMeshStandardNodeMaterial) useBaked(c, shIrradiance(L), engine.q.level > 0 ? set.env : null);
          return c;
        };
        o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
        o.castShadow = o.receiveShadow = !!engine.q.shadow;
      });
      const upd = () => { if (set.probes) { obj.getWorldPosition(p); p.y += offset; L.set(set.probes.sample(p, s)); } return s; };
      upd.update = upd; upd.light = L; upd();
      return upd;
    },
    update(dt, t) { set.hook?.update?.(dt, t); },
    event(name, ...a) { return set.hook?.event?.(name, ...a); },
    dispose() {
      set.hook?.dispose?.();
      root.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); });
      for (const o of owned) o.dispose?.();
      root.removeFromParent();
    },
  };
  return set;
}

function addSun(engine, set, sun, layout) {
  const c = new THREE.Color(...sun.color), k = Math.max(c.r, c.g, c.b, 1e-4);
  const L = new THREE.DirectionalLight(c.multiplyScalar(1 / k), k), d = new THREE.Vector3(...sun.dir).normalize();
  const box = new THREE.Box3(); for (const r of layout.walk) { box.expandByPoint(new THREE.Vector3(r[0], 0, r[1])); box.expandByPoint(new THREE.Vector3(r[2], 6, r[3])); }
  const mid = box.getCenter(new THREE.Vector3()), rad = Math.min(45, box.getSize(new THREE.Vector3()).length() / 2 + 4);
  L.position.copy(mid).addScaledVector(d, rad * 2); L.target.position.copy(mid);
  if (engine.q.shadow) {
    L.castShadow = true; L.shadow.mapSize.setScalar(engine.q.shadow);
    Object.assign(L.shadow.camera, { left: -rad, right: rad, top: rad, bottom: -rad, near: 1, far: rad * 4 });
    L.shadow.bias = -0.0005; L.shadow.normalBias = 0.03; L.shadow.radius = 2;
  }
  set.root.add(L, L.target); set.sun = L;
}

async function baked(engine, id, meta, layout, onProgress) {
  const set = base(engine, meta), q = engine.q, dir = `sets/${id}/`;
  const jobs = new Map(); let done = 0;
  const tex = (f, o) => { if (!f) return null; if (!jobs.has(f)) jobs.set(f, A.texture(dir + f, { max: q.tex, aniso: q.aniso, ...o }).then(t => { onProgress(++done / jobs.size); return set.own(t); })); return jobs.get(f); };
  const lmO = { repeat: false, mips: false, max: 0, aniso: 1 };
  const [g, pb, ib, env, sky, lm] = await Promise.all([
    A.gltf(dir + meta.geo), A.bytes(dir + meta.probes.file), meta.instances ? A.bytes(dir + meta.instances) : null,
    meta.reflections?.[0] ? A.hdr(dir + meta.reflections[0].file) : null,
    meta.sky ? A.hdr(dir + meta.sky, q.level < 2 ? 1024 : 0) : null,
    meta.lightmap ? Promise.all([tex(meta.lightmap.e, lmO), tex(meta.lightmap.dir, lmO), tex(meta.lightmap.aux, lmO)]).then(([e, d, aux]) => ({ e, dir: d, aux })) : null,
    ...meta.materials.map(d => Promise.all([tex(d.c, { srgb: true }), q.level ? tex(d.n) : 0, tex(d.orm), tex(d.e, { srgb: true })])),
  ]);
  set.probes = set.own(new Probes(meta.probes, pb));
  if (env) set.env = set.own(env);
  if (sky) set.sky = set.own(sky); else if (meta.skyColor) set.skyColor = new THREE.Color(...meta.skyColor);
  const sunShadow = !!(meta.sun && q.shadow);
  if (sunShadow) addSun(engine, set, meta.sun, layout);
  const maps = await Promise.all(meta.materials.map(async d => ({ c: await tex(d.c), n: q.level ? await tex(d.n) : null, orm: await tex(d.orm), e: await tex(d.e) })));
  const inst = ib && new Float32Array(ib), cache = new Map(), list = [];
  g.scene.traverse(o => { if (o.isMesh) list.push(o); });
  for (const o of list) {
    const x = o.userData.m !== undefined ? o.userData : o.parent.userData, d = meta.materials[x.m];
    if ((x.detail || 0) > q.detail) continue;
    const ctx = { mode: x.mode, geo: o.geometry, env: set.env, q, probes: set.probes, lm, sun: meta.sun, sunShadow, engine, set };
    let mesh;
    if (x.mode === 'inst') {
      const sh = new Float32Array(x.count * 16), M = new THREE.Matrix4();
      for (let i = 0; i < x.count; i++) { const r = (x.first + i) * 25; for (let s = 0; s < 4; s++) for (let k = 0; k < 3; k++) sh[i * 16 + s * 4 + k] = inst[r + 12 + s * 3 + k]; sh[i * 16 + 3] = inst[r + 24]; }
      const ib16 = new THREE.InstancedInterleavedBuffer(sh, 16), geo = o.geometry.clone();
      for (let s = 0; s < 4; s++) geo.setAttribute('_sh' + s, new THREE.InterleavedBufferAttribute(ib16, 4, s * 4));
      mesh = new THREE.InstancedMesh(geo, surface(d, maps[x.m], ctx), x.count);
      for (let i = 0; i < x.count; i++) { const r = (x.first + i) * 25; M.fromArray([...inst.subarray(r, r + 3), 0, ...inst.subarray(r + 3, r + 6), 0, ...inst.subarray(r + 6, r + 9), 0, ...inst.subarray(r + 9, r + 12), 1]); mesh.setMatrixAt(i, M); }
      mesh.computeBoundingSphere();
    } else {
      const key = `${x.m}|${x.mode}|${Object.keys(o.geometry.attributes).sort()}`;
      if (!cache.has(key)) cache.set(key, surface(d, maps[x.m], ctx));
      mesh = new THREE.Mesh(o.geometry, cache.get(key)); mesh.matrixAutoUpdate = false;
    }
    const solid = !['glass', 'decal', 'add', 'blend', 'water'].includes(d.kind) && !d.unlit;
    mesh.castShadow = sunShadow && solid; mesh.receiveShadow = sunShadow;
    mesh.userData = { ...x, kind: d.kind };
    if (x.tag) (set.tags[x.tag] ||= []).push(mesh);
    set.root.add(mesh);
  }
  for (const t of meta.hide || []) set.show(t, false);
  for (const l of (meta.lights || []).filter(l => l.bake === false).slice(0, q.lights)) {
    const c = new THREE.Color(...l.color), k = Math.max(c.r, c.g, c.b, 1e-4); c.multiplyScalar(1 / k);
    const L = l.type === 'spot' ? new THREE.SpotLight(c, k, l.range || 0, (l.cone || 60) * Math.PI / 360, 0.5, 2) : new THREE.PointLight(c, k, l.range || 0, 2);
    L.position.set(...(l.pos || l.a)); if (L.isSpotLight) { L.target.position.copy(L.position).add(new THREE.Vector3(...(l.dir || [0, -1, 0]))); set.root.add(L.target); }
    L.userData = l; set.root.add(L); set.lights.push(L);
  }
  return set;
}

// Grey boxes from the layout, so that gameplay runs before a set is built.
function standIn(engine, id, layout) {
  const set = base(engine, { id, stand: true, look: {} });
  const floor = new THREE.MeshStandardNodeMaterial({ color: 0x6d6a64, roughness: 0.9 }), wall = new THREE.MeshStandardNodeMaterial({ color: 0x8a7f72, roughness: 0.8 });
  const add = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; set.root.add(o); return o; };
  for (const [a, b, c, d] of layout.walk) add(c - a, 0.2, d - b, (a + c) / 2, -0.1, (b + d) / 2, floor);
  for (const [a, b, c, d, h] of layout.block) add(c - a, h, d - b, (a + c) / 2, h / 2, (b + d) / 2, wall);
  if (layout.ground) add(4000, 1, 4000, 0, layout.ground, 0, floor);
  set.root.add(new THREE.HemisphereLight(0xcfd8e8, 0x403830, 1.2));
  addSun(engine, set, { dir: [0.4, 0.8, 0.3], color: [2.2, 2.0, 1.8] }, layout);
  set.skyColor = new THREE.Color(0.35, 0.4, 0.48);
  return set;
}
