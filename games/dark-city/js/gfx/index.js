// Renderer. Placeholder implementation of the interface in the contract.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';
import { tier } from '../core/quality.js';

const TINT = { brick: 0x6a3a2c, brickDark: 0x3e2a26, stone: 0x77736a, limestone: 0x9a9282, concrete: 0x6c6c68, plaster: 0x8a8474, wood: 0x6a4a30, woodDark: 0x3a2618,
  floorboards: 0x5a3e28, tileGreen: 0x4a6a58, tileWhite: 0xb8b8b0, asphalt: 0x2a2a2c, cobble: 0x44423e, iron: 0x2a2a2c, brass: 0xa08040, velvet: 0x6a1a20, sand: 0xc8b088, grass: 0x4a6a30, foliage: 0x3a5a2a };

export async function createRenderer(canvas, { quality = 'medium', capture = false, settings = {} } = {}) {
  const q = tier(quality);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.level > 1, preserveDrawingBuffer: capture, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = q.shadows > 0;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 3000);
  const hemi = new THREE.HemisphereLight(0x8090a0, 0x201810, 1.2), key = new THREE.DirectionalLight(0xc0d0e0, 1.5);
  key.position.set(20, 40, 10); key.castShadow = q.shadows > 0;
  if (q.shadows) { key.shadow.mapSize.set(q.shadows, q.shadows); Object.assign(key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 150 }); }
  const world = new THREE.Group(); scene.add(hemi, key, key.target, world);
  const mats = new Map();

  const R = {
    THREE, renderer, scene, camera, world, q, settings, capture, assets,
    shared: { uTime: { value: 0 } },
    resize(w, h) {
      const k = Math.min(q.scale, Math.sqrt(q.maxPixels / (w * h)));
      renderer.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    },
    async preload() {},
    material(id, o = {}) {
      const k = id + JSON.stringify(o);
      if (!mats.has(k)) {
        const metal = /iron|steel|brass|copper|chrome|Metal/.test(id);
        const m = new THREE.MeshStandardMaterial({ color: o.color ?? TINT[id] ?? 0x777777, roughness: o.rough ?? (metal ? 0.4 : 0.8), metalness: o.metal ?? (metal ? 1 : 0) });
        if (/glass/.test(id)) Object.assign(m, { transparent: true, opacity: 0.2, roughness: 0.05 });
        if (o.emit) { m.emissive.set(o.emit); m.emissiveIntensity = o.emitK ?? 1; }
        mats.set(k, m);
      }
      return mats.get(k);
    },
    glow(color, k = 2) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }); },
    adopt(obj) { obj.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = q.shadows > 0; } }); return obj; },
    async model(path) { return R.adopt((await assets.gltf(path)).scene.clone(true)); },
    extend(m, key, fn) { m.onBeforeCompile = fn; m.customProgramCacheKey = () => key; return m; },
    box(w, h, d, mat) { const g = new THREE.BoxGeometry(w, h, d); return new THREE.Mesh(g, typeof mat === 'string' ? R.material(mat) : mat); },
    beginSet(def = {}) { R.set = def; },
    async endSet() {},
    clearSet() { world.clear(); },
    setLook(id, o = {}) {
      const day = id === 'day' || id === 'dawn' || id === 'memory';
      scene.background = new THREE.Color(day ? 0x88aacc : 0x070a0c);
      scene.fog = new THREE.FogExp2(day ? 0xaabbcc : 0x0a1012, o.fog ?? (day ? 0.002 : 0.012));
      key.intensity = day ? 3 : 1.2; hemi.intensity = day ? 1.5 : 0.9;
    },
    light(o) {
      const l = o.type === 'spot' ? new THREE.SpotLight(o.color ?? 0xffc890, o.intensity ?? 20, o.range ?? 15, o.angle ?? 0.6, 0.5) : new THREE.PointLight(o.color ?? 0xffc890, o.intensity ?? 10, o.range ?? 10);
      l.position.set(...o.pos); if (o.target && l.target) { l.target.position.set(...o.target); (o.parent || world).add(l.target); }
      (o.parent || world).add(l);
      return { obj: l, set(p) { if (p.intensity !== undefined) l.intensity = p.intensity; if (p.pos) l.position.set(...p.pos); if (p.color) l.color.set(p.color); }, remove() { l.removeFromParent(); } };
    },
    flash(pos, color = 0xffffff, intensity = 20, dur = 0.2) { const l = R.light({ pos, color, intensity }); setTimeout(() => l.remove(), dur * 1000); },
    shaft() { return { set() {}, remove() {} }; },
    decal() { return null; },
    reflector() { return null; },
    render(f) {
      R.shared.uTime.value = f.time;
      key.target.position.copy(camera.position); key.position.copy(camera.position).add(new THREE.Vector3(20, 40, 10));
      renderer.render(scene, camera);
    },
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    dispose() { renderer.dispose(); },
  };
  R.setLook('night');
  return R;
}
