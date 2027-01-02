// Renderer. PLACEHOLDER implementation of the contract; the gfx owner replaces it.
import * as THREE from '../vendor/three.module.min.js';

export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
const Q = {
  min: { scale: 0.5, maxPixels: 3e5, shadows: 0, texSize: 256, lights: 2, particles: 0.2, debris: 0.2, cloth: 0, crowd: 0.3, post: 0, detail: 0 },
  low: { scale: 0.7, maxPixels: 8e5, shadows: 1024, texSize: 512, lights: 4, particles: 0.4, debris: 0.4, cloth: 0, crowd: 0.5, post: 1, detail: 1 },
  medium: { scale: 0.85, maxPixels: 1.5e6, shadows: 2048, texSize: 1024, lights: 6, particles: 0.7, debris: 0.7, cloth: 1, crowd: 0.75, post: 2, detail: 2 },
  high: { scale: 1, maxPixels: 2.4e6, shadows: 2048, texSize: 1024, lights: 8, particles: 1, debris: 1, cloth: 1, crowd: 1, post: 3, detail: 3 },
  ultra: { scale: 1, maxPixels: 4.2e6, shadows: 4096, texSize: 2048, lights: 12, particles: 1.4, debris: 1.4, cloth: 2, crowd: 1, post: 4, detail: 4 },
};
export function pickTier(want) {
  if (Q[want]) return want;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'min';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software/i.test(r)) return 'min';
  } catch { return 'min'; }
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
}
const LOOK = { 'matrix-night': [0x0a1410, 0x88bbaa, 1.2], 'matrix-noir': [0x070a08, 0x99bb99, 1], 'matrix-day': [0x9fb5a8, 0xffffff, 2.5], construct: [0xf4f4f4, 0xffffff, 2], 'real-world': [0x05080c, 0x88aadd, 1.2], code: [0x000000, 0x33ff66, 1], alarm: [0x100404, 0xff5544, 1.2], dojo: [0x2a2018, 0xffe8c8, 1.8] };

export async function createRenderer(canvas, o = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: o.tier !== 'min', preserveDrawingBuffer: !!o.capture, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.05, 2000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x303030, 1.2), sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(5, 12, 7); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, far: 60 });
  scene.add(hemi, sun, sun.target);
  const mats = new Map(); let w = 1, h = 1;
  const R = {
    THREE, renderer, scene, camera, canvas, tier: 'high', q: Q.high, assets: o.assets, settings: o.settings || {},
    setTier(t) { R.tier = pickTier(t); R.q = { ...Q[R.tier], tier: R.tier }; sun.castShadow = R.q.shadows > 0; if (R.q.shadows) { sun.shadow.mapSize.set(R.q.shadows, R.q.shadows); sun.shadow.map?.dispose(); sun.shadow.map = null; } R.resize(w, h); },
    resize(W, H) { w = W; h = H; const dpr = Math.min(devicePixelRatio || 1, 2) * R.q.scale, k = Math.min(dpr, Math.sqrt(R.q.maxPixels / (W * H))); renderer.setPixelRatio(o.capture ? 1 : k); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); },
    // Shared PBR material. o: {color, rough, metal, repeat, wet, emissive}
    async loadMaterials(ids) {},
    material(id, p = {}) {
      const key = id + JSON.stringify(p); if (mats.has(key)) return mats.get(key);
      let hsh = 0; for (const c of id) hsh = (hsh * 31 + c.charCodeAt(0)) >>> 0;
      const m = new THREE.MeshStandardMaterial({ color: p.color ?? new THREE.Color().setHSL((hsh % 100) / 100, 0.08, 0.45), roughness: p.rough ?? 0.7, metalness: p.metal ?? (/metal|chrome|brass/.test(id) ? 0.8 : 0) });
      if (id === 'glass') Object.assign(m, { transparent: true, opacity: 0.3, roughness: 0.05 });
      if (p.emissive || id === 'emissive') { m.emissive = new THREE.Color(p.emissive ?? p.color ?? 0xffffff); m.emissiveIntensity = p.intensity ?? 2; }
      mats.set(key, m); return m;
    },
    // Load a glb, swap `lib_<id>` materials, apply lightmaps and shadow flags. Returns a fresh Object3D.
    async loadModel(path, p = {}) {
      const g = await R.assets.gltf(path); const root = g.scene.clone(true);
      const fix = m => { if (!m.name?.startsWith('lib_')) return m; const u = m.userData || {}; return R.material(m.name.slice(4).split(/__|\./)[0], u.tint ? { color: u.tint } : {}); };
      root.traverse(n => { if (!n.isMesh) return; if (n.name.startsWith('col_')) { n.visible = false; return; } n.castShadow = !n.userData.noshadow; n.receiveShadow = true; n.material = Array.isArray(n.material) ? n.material.map(fix) : fix(n.material); });
      root.userData.gltf = g; return root;
    },
    // Called when a set is entered, before and after its view is built.
    beginSet(def, variant) { R.env = def.env || {}; },
    async endSet(def, root) {},
    clearSet() {},
    setLook(id, over = {}, dur = 0) { const [bg, key, i] = LOOK[id] || [0x202428, 0xffffff, 2]; scene.background = new THREE.Color(over.background ?? bg); sun.color.set(key); sun.intensity = i; scene.environmentIntensity = 1; },
    // Hooks for sets and effects.
    addLight(desc) { const l = desc.type === 'spot' ? new THREE.SpotLight(desc.color ?? 0xffffff, desc.intensity ?? 20, desc.range ?? 20, desc.angle ?? 0.6, 0.5) : new THREE.PointLight(desc.color ?? 0xffffff, desc.intensity ?? 10, desc.range ?? 12); l.position.fromArray(desc.pos || [0, 3, 0]); if (l.target && desc.target) { l.target.position.fromArray(desc.target); scene.add(l.target); } l.castShadow = !!desc.shadow && R.q.shadows > 0; (desc.parent || scene).add(l); return l; },
    flashLight(pos, color = 0xffaa66, intensity = 20, dur = 0.08, range = 10) {},
    addReflector(mesh, p) { return mesh; },
    addVolume(desc) { return { remove() {} }; },
    addProbe(desc) {},
    // Per-frame extension point: fn(renderer, scene, camera) ; returns unsubscribe.
    onBeforeRender(fn) { return () => {}; },
    // frame: {dt, rdt, time, post, focus, aperture, cut}
    render(f) { const p = f.post || {}; renderer.toneMappingExposure = Math.max(0, (1 - (p.fade || 0)) * (1 + (p.exposure || 0)) + (p.flash || 0)); sun.target.position.copy(camera.position); sun.position.set(camera.position.x + 5, camera.position.y + 12, camera.position.z + 7); renderer.render(scene, camera); },
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tier: R.tier }),
    dispose() { renderer.dispose(); },
  };
  R.setTier(o.tier); return R;
}
