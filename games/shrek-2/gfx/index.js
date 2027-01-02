// Renderer. PLACEHOLDER: the gfx owner replaces it, keeping this interface.
import * as THREE from '../vendor/three.module.min.js';
import { RoomEnvironment } from '../vendor/addons/environments/RoomEnvironment.js';
import { clone } from '../vendor/addons/utils/SkeletonUtils.js';

export const TIERS = {
  min: { tier: 'min', level: 0, scale: 0.5, maxPixels: 3e5, shadows: 0, texSize: 256, lights: 2, particles: 0.25, density: 0.3, crowd: 0.25, post: false },
  low: { tier: 'low', level: 1, scale: 0.75, maxPixels: 9e5, shadows: 1024, texSize: 512, lights: 4, particles: 0.5, density: 0.5, crowd: 0.5, post: true },
  medium: { tier: 'medium', level: 2, scale: 1, maxPixels: 1.6e6, shadows: 2048, texSize: 1024, lights: 6, particles: 0.75, density: 0.75, crowd: 0.75, post: true },
  high: { tier: 'high', level: 3, scale: 1, maxPixels: 2.6e6, shadows: 2048, texSize: 1024, lights: 8, particles: 1, density: 1, crowd: 1, post: true },
  ultra: { tier: 'ultra', level: 4, scale: 1.25, maxPixels: 4.5e6, shadows: 4096, texSize: 2048, lights: 12, particles: 1.3, density: 1.2, crowd: 1.2, post: true },
};
const COLORS = [[/grass|foliage|moss/, 0x5d8a32], [/dirt|mud|forest/, 0x6b4e33], [/sand/, 0xc9a870], [/snow|ice|icing/, 0xe8eef4], [/wood|bark|wicker/, 0x7a5232], [/gold|brass/, 0xd4a640], [/iron|steel|silver/, 0x8a8e94], [/carpet|velvet|curtain|rug/, 0x8a2a30], [/marble|plaster|stucco/, 0xd8d0c0], [/roof_tile|brick/, 0x9a4a34], [/water/, 0x2a5a70], [/lava|glow/, 0xff7020], [/ginger/, 0xa8683a], [/fabric|linen|silk/, 0xb0a080]];
const NIGHT = /night|moonlit|ball|party|storm|dusk|tv/, INSIDE = /storybook|keep|cottage|palace|bedroom|tavern|factory|alarm|magic|dungeon|barn|forge/;

export async function createRenderer(canvas, o = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !!o.capture });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 3000);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xcfe0ff, 0x504030, 1); scene.add(sun, sun.target, hemi);
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 200 }); sun.shadow.bias = -0.0005;
  const mats = new Map(), lights = new THREE.Group(), flashes = [], before = new Set(); scene.add(lights);
  let size = [innerWidth, innerHeight], env = {}, sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize(), exposure = 1;
  const R = {
    THREE, renderer, scene, camera, sun, assets: o.assets, settings: o.settings || {}, capture: !!o.capture, q: TIERS.high, tier: 'high',
    setTier(t) { R.tier = TIERS[t] ? t : 'high'; R.q = { ...TIERS[R.tier] }; sun.castShadow = R.q.shadows > 0; R.resize(...size); },
    resize(w, h) { size = [w, h]; const s = Math.min(devicePixelRatio * R.q.scale, Math.sqrt(R.q.maxPixels / (w * h))); renderer.setPixelRatio(s); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    async loadMaterials(ids) {},
    // Library material. o: { tint, rough, metal, scale, wet, wear, grime, moss, emissive, glow, pom, sss }
    material(id, p = {}) {
      const k = id + JSON.stringify(p); if (mats.has(k)) return mats.get(k);
      const metal = /gold|brass|iron|steel|silver|copper|mirror/.test(id), glass = /glass|ice/.test(id), glow = /lava|glow/.test(id);
      const c = new THREE.Color(p.tint || p.color || COLORS.find(([r]) => r.test(id))?.[1] || 0x8c8478);
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: p.rough ?? (metal || glass || id === 'water' ? 0.25 : 0.8), metalness: p.metal ?? (metal ? 1 : 0), transparent: glass, opacity: glass ? 0.3 : 1 });
      if (glow || p.emissive) { m.emissive.set(p.emissive || c); m.emissiveIntensity = p.glow ?? 2; }
      m.name = 'lib_' + id; m.userData.lib = id; mats.set(k, m); return m;
    },
    // Adds the renderer's surface treatment (relief, wear, weathering, scattering, rim) to a custom standard material.
    shade(m, p = {}) { Object.assign(m.userData, p); return m; },
    async model(path, p = {}) {
      const g = await o.assets.gltf(path), root = clone(g.scene);
      root.traverse(n => { if (!n.isMesh) return; if (n.name.startsWith('col_')) { n.visible = false; return; } n.castShadow = !n.userData.noshadow; n.receiveShadow = true;
        const sw = m => (m.name?.startsWith('lib_') ? R.material(m.name.slice(4).split(/__|\./)[0], { ...m.userData }) : R.shade(m)); n.material = Array.isArray(n.material) ? n.material.map(sw) : sw(n.material); });
      root.userData.animations = g.animations; return root;
    },
    beginStage(def, variant) { env = def.env || {}; lights.clear(); },
    async endStage(def, root) {},
    clearStage(root) { lights.clear(); root?.removeFromParent(); },
    setLighting(id, over = {}, dur = 0) {
      const e = { ...env, ...over }, night = NIGHT.test(id), inside = e.interior ?? INSIDE.test(id);
      const sky = new THREE.Color(e.sky?.color || (inside ? 0x1a1410 : night ? 0x14203c : /golden|sunset/.test(id) ? 0xe0a070 : /rain|overcast|snow/.test(id) ? 0x9aa4ae : id === 'lava' ? 0x401810 : 0x8ab4e0));
      scene.background = sky; scene.fog = new THREE.FogExp2(e.fog?.color || sky, e.fog?.density ?? (inside ? 0.004 : 0.002));
      sun.color.set(e.sun?.color || (night ? 0x90a8ff : inside ? 0xffd8a8 : 0xfff0dc)); sun.intensity = e.sun?.intensity ?? (inside ? 1.2 : night ? 0.8 : 3);
      if (e.sun?.dir) sunDir.fromArray(e.sun.dir).normalize(); hemi.intensity = night ? 0.5 : 1; exposure = 1; R.lighting = id;
    },
    // { type:'point'|'spot', pos, target, color, intensity, range, angle, flicker, shadow }
    addLight(d) { const l = d.type === 'spot' ? new THREE.SpotLight(d.color || 0xffd8a0, d.intensity ?? 20, d.range || 20, d.angle || 0.6, 0.5) : new THREE.PointLight(d.color || 0xffd8a0, d.intensity ?? 20, d.range || 15); l.position.fromArray(d.pos); if (l.target && d.target) { l.target.position.fromArray(d.target); lights.add(l.target); } lights.add(l); return l; },
    flash(pos, color = 0xffffff, intensity = 30, dur = 0.3, range = 15) { const l = new THREE.PointLight(color, intensity, range); l.position.fromArray(pos); scene.add(l); flashes.push({ l, t: 0, dur, i: intensity }); },
    // Volumetric shaft or fog bank: { kind:'shaft'|'cone'|'fog', pos, dir, size, color, density }
    addVolume(d) { return { remove() {} }; },
    // Planar reflection on a mesh (mirror, polished floor).
    addMirror(mesh, p = {}) { return mesh; },
    // Water surface: { kind:'sea'|'lake'|'swamp'|'moat'|'river'|'lava'|'potion'|'milk', pos, size:[x,z], color }
    water(d) { const m = new THREE.Mesh(new THREE.PlaneGeometry(...(d.size || [100, 100])).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: d.color || { swamp: 0x3a4a20, lava: 0xff5010, potion: 0x60e080, milk: 0xf4f0e8 }[d.kind] || 0x2a6080, roughness: 0.15, emissive: d.kind === 'lava' ? 0xff4000 : 0 })); m.position.fromArray(d.pos || [0, 0, 0]); return m; },
    // Terrain mesh from height(x,z): { bounds:[x0,z0,x1,z1], height, material, layers, res }
    terrain(d) { const [x0, z0, x1, z1] = d.bounds, n = d.res || 96, g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, n, n).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, d.height(p.getX(i), p.getZ(i))); g.computeVertexNormals(); const m = new THREE.Mesh(g, R.material(d.material || 'grass')); m.receiveShadow = true; return m; },
    // Instanced ground cover: { kind:'grass'|'flowers'|'reeds'|'ferns', area:[x0,z0,x1,z1], height, density, avoid }
    scatter(d) { return new THREE.Group(); },
    // Decal projected on surfaces: { kind, pos, normal, size, rot }
    decal(d) { return new THREE.Group(); },
    onBeforeRender(fn) { before.add(fn); return () => before.delete(fn); },
    render(f) {
      for (const fn of before) fn(f);
      for (let i = flashes.length - 1; i >= 0; i--) { const F = flashes[i]; F.t += f.dt; F.l.intensity = F.i * Math.max(0, 1 - F.t / F.dur); if (F.t >= F.dur) { F.l.removeFromParent(); flashes.splice(i, 1); } }
      const c = f.g?.player?.pos || [camera.position.x, 0, camera.position.z]; sun.target.position.fromArray(c); sun.position.copy(sun.target.position).addScaledVector(sunDir, 80);
      renderer.toneMappingExposure = exposure * 2 ** (f.post?.exposure || 0) * (1 - (f.post?.fade || 0) * 0.98);
      renderer.render(scene, camera);
    },
    stats: () => ({ tier: R.tier, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures }),
    async settle() {}, trim() {},
  };
  R.setTier(o.tier); R.setLighting('neutral');
  return R;
}
