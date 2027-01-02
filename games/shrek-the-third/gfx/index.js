// Renderer. PLACEHOLDER implementation of the contract; the gfx owner replaces it.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneSkinned } from '../vendor/addons/utils/SkeletonUtils.js';
import { hash } from '../core/math.js';

export const TIERS = {
  min: { scale: 0.5, maxPixels: 3e5, shadows: 0, texSize: 256, lights: 2, particles: 0.2, debris: 0.2, cloth: 0, crowd: 0.2, foliage: 0.1, post: 0, detail: 0 },
  low: { scale: 0.7, maxPixels: 8e5, shadows: 1024, texSize: 512, lights: 4, particles: 0.4, debris: 0.4, cloth: 0, crowd: 0.4, foliage: 0.35, post: 1, detail: 1 },
  medium: { scale: 0.85, maxPixels: 1.6e6, shadows: 2048, texSize: 1024, lights: 8, particles: 0.7, debris: 0.7, cloth: 1, crowd: 0.7, foliage: 0.65, post: 2, detail: 2 },
  high: { scale: 1, maxPixels: 3.7e6, shadows: 2048, texSize: 1024, lights: 12, particles: 1, debris: 1, cloth: 1, crowd: 1, foliage: 1, post: 3, detail: 3 },
  ultra: { scale: 1, maxPixels: 8.3e6, shadows: 4096, texSize: 2048, lights: 16, particles: 1.3, debris: 1.3, cloth: 1, crowd: 1.2, foliage: 1.3, post: 4, detail: 4 },
};
// [sky, sun colour, sun power, ambient, fog density, interior]
const DAY = ['#8fc4ee', '#fff1d8', 3, 1.2, 0.002], NIGHT = ['#101a33', '#8fa8ff', 0.6, 0.5, 0.004], IN = ['#2a2018', '#ffd9a8', 0.8, 1.3, 0.004, 1];
const LOOK = { morning: ['#f2c9a0', '#ffd2a0', 2.6, 1.1, 0.004], golden: ['#e8b070', '#ffb860', 3, 1, 0.003], dusk: ['#c87a6a', '#ff9060', 1.8, 0.8, 0.004], 'sea-dusk': ['#c87a6a', '#ff9060', 1.8, 0.8, 0.003], 'sea-dawn': ['#e8b8b0', '#ffc8a0', 2, 1, 0.003],
  night: NIGHT, 'forest-night': NIGHT, 'swamp-night': NIGHT, campfire: ['#101a33', '#ff9a50', 0.8, 0.5, 0.006], 'stage-night': ['#101a33', '#ffe0b0', 1.5, 0.8, 0.002], overcast: ['#a8b0b8', '#e0e4e8', 1.2, 1.4, 0.005], storm: ['#50585f', '#b0c0d0', 0.8, 1, 0.01], occupied: ['#b08870', '#ffb080', 2, 0.9, 0.006],
  swamp: ['#a8b890', '#fff0c0', 2.4, 1.1, 0.012], forest: ['#90b890', '#fff0c8', 2.6, 1.1, 0.008], nightmare: ['#401830', '#ff6080', 1.5, 0.8, 0.02], dream: ['#c8b0f0', '#ffe0ff', 2, 1.4, 0.01], memory: ['#e8d0a0', '#ffe0a0', 2.4, 1.3, 0.008], magic: ['#6040a0', '#c0a0ff', 2, 1.2, 0.01] };
for (const k of ['palace', 'palace-night', 'candlelit', 'cottage', 'tavern', 'theatre', 'dungeon', 'catacomb', 'school']) LOOK[k] = IN;
const COL = [[/grass|meadow|leaves|moss/, 0x5d8a3a], [/cobble|flag|stone|castle|rock|cliff|gravel/, 0x8d877c], [/marble|icing/, 0xd8d2c4], [/brick|roof_tile/, 0x9a4a38], [/plaster|stucco/, 0xd8c8a8], [/wood|timber|plank|deck|parquet|bark|shingle/, 0x7a5534], [/thatch|hay|sand|rope|wicker/, 0xc8a868], [/dirt|mud|forest/, 0x5a4030], [/slate/, 0x4a5060], [/gold|brass/, 0xd0a040], [/iron|steel|chain/, 0x70747a], [/copper/, 0xb06a40], [/velvet|carpet|brocade|tapestry/, 0x8a2030], [/linen|canvas|sail|parchment|wax/, 0xd8ccb0], [/water/, 0x2a6080], [/ginger/, 0xa0602a]];

export async function createRenderer(canvas, o = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: o.tier !== 'min', preserveDrawingBuffer: !!o.capture, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1500);
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xcfe4ff, 0x4a4030, 1.2); scene.add(sun, sun.target, hemi);
  const mats = new Map(), before = new Set(); let lights = new THREE.Group(), w = 1, h = 1, env = {}; scene.add(lights);
  const pick = t => (TIERS[t] ? t : matchMedia('(pointer: coarse)').matches ? 'medium' : 'high');
  const R = {
    THREE, renderer, scene, camera, assets: o.assets, settings: o.settings || {}, capture: !!o.capture, tier: 'high', q: {}, exposure: 1, time: 0,
    setTier(t) { R.tier = pick(t); R.q = { ...TIERS[R.tier], tier: R.tier, handheld: matchMedia('(pointer: coarse)').matches }; sun.castShadow = R.q.shadows > 0; if (R.q.shadows) { sun.shadow.mapSize.set(R.q.shadows, R.q.shadows); sun.shadow.map?.dispose(); sun.shadow.map = null; } R.resize(w, h); },
    resize(W, H) { w = W; h = H; const k = Math.min((devicePixelRatio || 1) * R.q.scale, Math.sqrt(R.q.maxPixels / (W * H))); renderer.setPixelRatio(k); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); },
    async loadMaterials() {},
    // Shared PBR material. o: {tint, rough, metal, scale, wear, grime, wet, moss, pom, sss, emit, emitK, double, opacity}
    material(id, p = {}) {
      const key = id + JSON.stringify(p); if (mats.has(key) && !p.unique) return mats.get(key);
      const c = p.tint ?? p.color ?? COL.find(([r]) => r.test(id))?.[1] ?? new THREE.Color().setHSL((hash(id) % 100) / 100, 0.2, 0.45);
      const metal = /iron|steel|gold|brass|copper|chain|mirror/.test(id);
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: p.rough ?? (metal ? 0.35 : /water|glass/.test(id) ? 0.1 : 0.8), metalness: p.metal ?? (metal ? 1 : 0), side: p.double ? THREE.DoubleSide : THREE.FrontSide });
      if (p.emit || id === 'emissive') { m.emissive.set(p.emit || c); m.emissiveIntensity = p.emitK ?? 2; }
      if (p.opacity !== undefined || /glass/.test(id)) { m.transparent = true; m.opacity = p.opacity ?? 0.3; }
      m.name = id; m.userData.lib = id; if (!p.unique) mats.set(key, m); return m;
    },
    // Runs a custom MeshStandardMaterial/MeshPhysicalMaterial through the shared shading (bounce, rim, fog, wear, sss, pom).
    // p: {kind:'stone'|'wood'|'metal'|'cloth'|'skin'|'fur'|'foliage'|'ground'|'food'|'hair', sss, rim, wear, grime, moss, wet, pom, wind}
    shade(mat, p = {}) { return mat; },
    async loadModel(path, p = {}) {
      const g = await o.assets.gltf(path), root = cloneSkinned(g.scene);
      root.traverse(n => { if (!n.isMesh) return; if (n.name.startsWith('col_')) { n.visible = false; return; } n.castShadow = p.shadow !== false && !n.userData.noshadow; n.receiveShadow = true; const sw = m => (m.name.startsWith('lib_') ? R.material(m.name.slice(4).split(/__|\./)[0], m.userData || {}) : m); n.material = Array.isArray(n.material) ? n.material.map(sw) : sw(n.material); });
      root.userData.animations = g.animations; return root;
    },
    beginSet(def) { env = def.env || {}; R.def = def; },
    async endSet() {},
    clearSet(root) { root?.removeFromParent(); lights.clear(); },
    setLook(id, over = {}) {
      const e = { ...env, ...over }, [sky, sc, si, amb, fog] = LOOK[id] || DAY, bg = new THREE.Color(typeof e.sky === 'string' && e.sky[0] === '#' ? e.sky : sky);
      scene.background = bg; scene.fog = new THREE.FogExp2(e.fog?.color || bg, typeof e.fog === 'number' ? e.fog : e.fog === false ? 0 : e.fog?.density ?? fog);
      sun.color.set(e.sun?.color || sc); sun.intensity = e.sun === false ? 0 : e.sun?.intensity ?? si; R.sunDir = new THREE.Vector3(...(e.sun?.dir || [0.5, 0.8, 0.35])).normalize(); hemi.intensity = typeof e.ambient === 'number' ? e.ambient : e.ambient?.intensity ?? amb;
      R.look = { id, ...e };
    },
    addLight(d) { const l = d.type === 'spot' ? new THREE.SpotLight(d.color || '#ffd9a0', d.intensity ?? 20, d.range ?? 15, d.angle ?? 0.6, 0.5) : new THREE.PointLight(d.color || '#ffd9a0', d.intensity ?? 15, d.range ?? 12); l.position.fromArray(d.pos || [0, 3, 0]); if (l.target) { l.target.position.fromArray(d.target || [0, 0, 0]); lights.add(l.target); } if (lights.children.length < R.q.lights) lights.add(l); l.remove = () => { l.removeFromParent(); return l; }; return l; },
    flashLight() {},
    addVolume() { return { remove() {}, set() {}, intensity: 1 }; },
    // Water surface. {kind:'sea'|'pond'|'swamp'|'river'|'fountain', y, size, pos, waves, color}
    addWater(d = {}) { const s = d.size || [2000, 2000], m = new THREE.Mesh(new THREE.PlaneGeometry(s[0], s[1]), new THREE.MeshStandardMaterial({ color: d.color || (d.kind === 'swamp' ? '#3a4a20' : '#1f5a78'), roughness: 0.15 })); m.rotation.x = -Math.PI / 2; m.position.set(d.pos?.[0] || 0, d.y ?? d.pos?.[1] ?? 0, d.pos?.[2] || 0); (d.parent || lights).add(m); return { object: m, heightAt: () => m.position.y, remove: () => m.removeFromParent(), set() {} }; },
    addReflector() { return { remove() {} }; },
    onBeforeRender(fn) { before.add(fn); return () => before.delete(fn); },
    render(f) {
      R.time = f.time; const c = f.g?.player?.pos || f.g?.cam.look || [0, 0, 0];
      sun.target.position.set(c[0], c[1], c[2]); sun.position.copy(sun.target.position).addScaledVector(R.sunDir || new THREE.Vector3(0, 1, 0), 40);
      for (const fn of before) fn(renderer, scene, camera);
      renderer.toneMappingExposure = 2 ** (f.post?.exposure || 0);
      renderer.render(scene, camera);
    },
    // The placeholder leaves fades to the shell's veil.
    handlesFade: false,
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tier: R.tier }),
    trim() { o.assets?.trim(1); },
  };
  const sc = sun.shadow.camera; sc.left = sc.bottom = -25; sc.right = sc.top = 25; sc.far = 100; sun.shadow.bias = -0.0005;
  R.setTier(o.tier); R.setLook('day');
  return R;
}
