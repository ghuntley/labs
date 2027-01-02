// Renderer. PLACEHOLDER: the gfx owner replaces this and keeps every member.
import * as THREE from '../vendor/three.module.min.js';
import { RoomEnvironment } from '../vendor/addons/environments/RoomEnvironment.js';

export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
const Q = (i, scale, maxPixels, shadows, tex, density) => ({ level: i, scale, maxPixels, shadows, tex, density, post: i, lights: [2, 4, 6, 8, 12][i], particles: density, cloth: i >= 2, physics: density });
export const QUALITY = { min: Q(0, 0.5, 3e5, 0, 256, 0.15), low: Q(1, 0.7, 8e5, 1024, 512, 0.4), medium: Q(2, 0.85, 1.4e6, 2048, 1024, 0.7), high: Q(3, 1, 2.4e6, 2048, 1024, 1), ultra: Q(4, 1, 4.2e6, 4096, 2048, 1.4) };

export function pickTier(want) {
  if (QUALITY[want]) return want;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'min';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software/i.test(name)) return 'min';
  } catch { return 'min'; }
  return matchMedia('(pointer: coarse)').matches ? 'medium' : 'high';
}

// [sky, sun colour, sun strength, ambient]
function lookOf(id) {
  if (/night|moonlit/.test(id)) return [0x1a2748, 0x9db8ff, 1.0, 0.6];
  if (/sunset|golden|gold|dusk|sunrise/.test(id)) return [0xe8a060, 0xffb070, 2.4, 0.8];
  if (/lava|volcano/.test(id)) return [0x4a1c10, 0xff7a40, 2.0, 0.7];
  if (/dungeon|keep_dark|lair/.test(id)) return [0x15110e, 0xffa860, 1.2, 0.5];
  if (/hearth|bedchamber|tower|cathedral/.test(id)) return [0x3a2c20, 0xffd8a0, 1.8, 0.8];
  if (/magic/.test(id)) return [0x6a4a90, 0xffe0a0, 2, 1];
  return [0x8fbde8, 0xfff2dc, 2.8, 1];
}
const COLORS = [[/grass|moss|foliage/, 0x5d8a32], [/mud|dirt|path|forest/, 0x6b4f35], [/bark|wood|wicker/, 0x7a5634], [/gold|brass/, 0xd4a640], [/iron|steel|chain/, 0x6d7075], [/basalt|scorched/, 0x2e2a28], [/white|plaster|marble/, 0xd8d2c4], [/roof_tile|brick|terracotta/, 0x9a4a32], [/thatch|straw|hay|sand|rope/, 0xc2a464], [/velvet|silk/, 0x8a2030]];

export async function createRenderer(canvas, o = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: o.tier !== 'min', preserveDrawingBuffer: !!o.capture, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 3000);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  const sun = new THREE.DirectionalLight(0xffffff, 2.5), hemi = new THREE.HemisphereLight(0xcfe4ff, 0x4a3c28, 0.8);
  Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 120 }); sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target, hemi); scene.fog = new THREE.FogExp2(0x8fbde8, 0.004);
  const mats = new Map(), owned = [], hooks = new Set(); let W = 1, H = 1, sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize();

  const R = {
    THREE, renderer, scene, camera, canvas, assets: o.assets, settings: o.settings || {}, capture: !!o.capture, tier: 'high', q: QUALITY.high, env: {}, sun, sunDir, time: 0, exposure: 1,
    setTier(t) { R.tier = pickTier(t); R.q = { ...QUALITY[R.tier], tier: R.tier }; sun.castShadow = R.q.shadows > 0; if (R.q.shadows) { sun.shadow.mapSize.set(R.q.shadows, R.q.shadows); sun.shadow.map?.dispose(); sun.shadow.map = null; } R.resize(W, H); },
    resize(w, h) { W = w; H = h; const k = Math.min(Math.min(devicePixelRatio || 1, 2) * R.q.scale, Math.sqrt(R.q.maxPixels / (w * h))); renderer.setPixelRatio(o.capture ? 1 : k); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    async loadMaterials(ids) {},
    // Shared PBR material. o: { color, rough, metal, scale, wet, moss, wear, emissive, glow }
    material(id, p = {}) {
      const key = id + JSON.stringify(p); if (mats.has(key)) return mats.get(key);
      const metal = /iron|steel|gold|brass|copper|chain/.test(id);
      const m = new THREE.MeshStandardMaterial({ color: p.color ?? COLORS.find(c => c[0].test(id))?.[1] ?? 0x8a8478, roughness: p.rough ?? (metal ? 0.4 : 0.85), metalness: p.metal ?? (metal ? 1 : 0) });
      if (/glass/.test(id)) Object.assign(m, { transparent: true, opacity: 0.35, roughness: 0.05 });
      if (id === 'emissive' || p.emissive) { m.emissive.set(p.emissive ?? p.color ?? 0xffffff); m.emissiveIntensity = p.glow ?? 2; }
      m.name = id; mats.set(key, m); return m;
    },
    // Prepare a custom standard material (relief, finish, shared lighting). Returns it.
    surface(mat, p = {}) { Object.assign(mat.userData, p); return mat; },
    // Load a .glb, swap lib_* materials, set shadows. Returns a new Object3D.
    async model(path, p = {}) {
      const gltf = await R.assets.gltf(path), root = gltf.scene.clone(true);
      const swap = m => { if (!m?.name?.startsWith('lib_')) return m; const u = m.userData || {}; return R.material(m.name.slice(4).split(/__|\./)[0], { ...(u.tint ? { color: u.tint } : {}), ...u }); };
      root.traverse(n => { if (!n.isMesh) return; if (n.name.startsWith('col_')) { n.visible = false; return; } n.castShadow = !n.userData.noshadow; n.receiveShadow = true; n.material = Array.isArray(n.material) ? n.material.map(swap) : swap(n.material); });
      root.userData.gltf = gltf; return root;
    },
    beginSet(def, variant) { R.env = def.env || {}; if (R.env.sun?.dir) sunDir.set(...R.env.sun.dir).normalize(); },
    async endSet(def, root) {},
    clearSet(root) { for (const l of owned.splice(0)) l.removeFromParent(); },
    // Lighting mood from LIGHTS, with env-style overrides, blended over `dur` seconds.
    setLight(id, over = {}, dur = 0) {
      const [sky, col, k, amb] = lookOf(id || ''); R.lightId = id;
      scene.background = new THREE.Color(over.background ?? sky); scene.fog.color.set(over.fog?.color ?? over.background ?? sky); scene.fog.density = over.fog?.density ?? 0.004;
      sun.color.set(over.sun?.color ?? col); sun.intensity = over.sun?.intensity ?? k; hemi.intensity = amb * 0.6; scene.environmentIntensity = amb * 0.5;
      if (over.sun?.dir) sunDir.set(...over.sun.dir).normalize();
    },
    // { type: 'point'|'spot', pos, target, color, intensity, range, angle, shadow, flicker, parent }
    addLight(d) {
      const l = d.type === 'spot' ? new THREE.SpotLight(d.color ?? 0xffc080, d.intensity ?? 30, d.range ?? 20, d.angle ?? 0.6, 0.5) : new THREE.PointLight(d.color ?? 0xffb060, d.intensity ?? 12, d.range ?? 12, 2);
      l.position.fromArray(d.pos || [0, 3, 0]); if (l.target && d.target) { l.target.position.fromArray(d.target); (d.parent || scene).add(l.target); owned.push(l.target); }
      (d.parent || scene).add(l); if (!d.parent) owned.push(l); return l;
    },
    flash(pos, color = 0xffa050, intensity = 30, dur = 0.2, range = 12) {},
    addShaft(d) { return { remove() {} }; },          // volumetric light shaft
    addReflection(mesh, d) { return mesh; },
    addProbe(d) {},
    beforeRender(fn) { hooks.add(fn); return () => hooks.delete(fn); },
    // f: { dt, rdt, time, post, focus, blur, cut, g, figures }
    render(f) {
      R.time = f.time; const p = f.post || {};
      for (const h of hooks) h(f);
      renderer.toneMappingExposure = Math.max(0, (1 - (p.fade || 0)) * (1 + (p.exposure || 0)) + (p.flash || 0) + (p.white || 0) * 3);
      const c = camera.position, fw = camera.getWorldDirection(new THREE.Vector3());
      sun.target.position.copy(c).addScaledVector(fw, 10); sun.position.copy(sun.target.position).addScaledVector(sunDir, 60);
      renderer.render(scene, camera);
    },
    async ready() {},
    trim() {},
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tier: R.tier }),
    dispose() { renderer.dispose(); },
  };
  R.setTier(o.tier); R.setLight('neutral');
  return R;
}
