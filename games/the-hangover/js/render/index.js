// Renderer. PLACEHOLDER: the render owner replaces this file and keeps its interface.
import * as THREE from '../../vendor/three.js';

export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
const Q = {
  min: { scale: 0.5, maxPixels: 3e5, shadows: 0, tex: 256, lights: 2, particles: 0.2, detail: 0, post: false },
  low: { scale: 0.75, maxPixels: 8e5, shadows: 1024, tex: 512, lights: 4, particles: 0.4, detail: 1, post: true },
  medium: { scale: 1, maxPixels: 1.5e6, shadows: 2048, tex: 1024, lights: 8, particles: 0.7, detail: 2, post: true },
  high: { scale: 1, maxPixels: 2.4e6, shadows: 2048, tex: 1024, lights: 12, particles: 1, detail: 3, post: true },
  ultra: { scale: 1, maxPixels: 4e6, shadows: 4096, tex: 2048, lights: 16, particles: 1.3, detail: 4, post: true },
};
const SKY = { night: 0x0b1020, dawn: 0xd9a48a, dusk: 0xc98a6a, golden: 0xe8c090, day: 0x9cc4e8 };
const TINT = { asphalt: 0x3a3a3c, sand: 0xc8a878, dirt: 0x9a8060, dry_lake: 0xcbb89a, grass: 0x5d7a3a, marble: 0xd8d0c4, wood: 0x6a4a32, carpet: 0x7a3a34, gold: 0xc8a040, stucco: 0xd8c8a8 };

export function pickTier() { return matchMedia?.('(pointer: coarse)').matches ? 'low' : 'medium'; }

// o: { tier, capture (deterministic output), assets, settings: { shake, flash, motion, dof, brightness } }
export async function createRenderer(canvas, o = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: o.tier !== 'min', preserveDrawingBuffer: !!o.capture });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 3000);
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x504030, 1.6), sun = new THREE.DirectionalLight(0xfff0dd, 2.2);
  sun.position.set(20, 40, 15); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, far: 120 });
  scene.add(hemi, sun, sun.target);
  const mats = new Map(), owned = [];
  let w = 1, h = 1;

  const R = {
    THREE, renderer, scene, camera, assets: o.assets, settings: o.settings || {}, capture: !!o.capture, tier: 'medium', q: Q.medium,
    setTier(t) { R.tier = Q[t] ? t : 'medium'; R.q = { ...Q[R.tier], tier: R.tier }; sun.castShadow = !!R.q.shadows; R.resize(w, h); },
    resize(cw, ch) { w = cw; h = ch; const pr = Math.min(devicePixelRatio || 1, 2) * R.q.scale, k = Math.min(pr, Math.sqrt(R.q.maxPixels / (cw * ch))); renderer.setPixelRatio(R.capture ? (o.pixelRatio || 1) : k); renderer.setSize(cw, ch, false); camera.aspect = cw / ch; camera.updateProjectionMatrix(); },

    // ---- surfaces
    async loadSurfaces(ids) {},
    // A shared physically based material. o: { color, rough, metal, scale, wear, dirt, relief (metres | false), glow, glowK, opacity }
    surface(id, p = {}) {
      const key = id + JSON.stringify(p); if (mats.has(key)) return mats.get(key);
      const base = TINT[id] ?? TINT[Object.keys(TINT).find(k => id.startsWith(k))] ?? 0x9a948c;
      const metal = /gold|brass|chrome|steel|metal|iron/.test(id) && id !== 'painted_metal';
      const m = new THREE.MeshStandardMaterial({ color: p.color ?? base, roughness: p.rough ?? (metal || /marble|glass|mirror/.test(id) ? 0.25 : 0.8), metalness: p.metal ?? (metal ? 1 : 0) });
      if (p.glow || id === 'emissive' || id === 'screen') { m.emissive.set(p.glow ?? p.color ?? 0xffffff); m.emissiveIntensity = p.glowK ?? 2; }
      if (id === 'glass' || p.opacity !== undefined) { m.transparent = true; m.opacity = p.opacity ?? 0.3; }
      m.name = id; m.userData.shared = true; mats.set(key, m); return m;
    },
    // Give a custom MeshStandardMaterial the shared treatment (relief, wear, bounce, rim).
    // o: { relief: metres, kind, wear, dirt, scatter }
    treat(material, p = {}) { material.userData.treat = p; return material; },
    // Load a glb, swapping materials named `srf_<surface>[__tag]` for library surfaces.
    async model(path, p = {}) {
      const g = await R.assets.gltf(path), root = p.skinned ? THREE.SkeletonUtils.clone(g.scene) : g.scene.clone(true);
      root.traverse(n => { if (!n.isMesh) return; n.castShadow = n.receiveShadow = true; const m = /^srf_([a-z_0-9]+?)(?:__.*)?$/.exec(n.material?.name || ''); if (m) n.material = R.surface(m[1], n.material.userData || {}); });
      root.userData.animations = g.animations; return root;
    },

    // ---- building a place
    begin(def, root) { R.root = root; scene.add(root); },
    // { type: 'point'|'spot'|'sun', pos, at, color, power, range, angle, shadow }
    light(d) {
      const l = d.type === 'spot' ? new THREE.SpotLight(d.color ?? 0xffffff, d.power ?? 20, d.range ?? 15, d.angle ?? 0.6, 0.5) : new THREE.PointLight(d.color ?? 0xffffff, d.power ?? 10, d.range ?? 12);
      l.position.set(...d.pos); if (l.target && d.at) { l.target.position.set(...d.at); R.root.add(l.target); }
      (R.root || scene).add(l); return { obj: l, set(p) { if (p.power !== undefined) l.intensity = p.power; if (p.color) l.color.set(p.color); if (p.pos) l.position.set(...p.pos); }, remove() { l.removeFromParent(); } };
    },
    flash(pos, color = 0xffffff, power = 20, sec = 0.2, range = 10) { const l = R.light({ pos, color, power, range }); owned.push({ l, t: sec }); },
    shaft(d) { return { remove() {} }; },          // volumetric beam { from, to, radius, color, power }
    mirror(mesh, p = {}) { return mesh; },         // planar reflection on a floor or mirror
    decal(kind, pos, normal, p = {}) { return null; }, // { size, turn, opacity }
    clutter(theme, area, p = {}) { return null; }, // area [x0,z0,x1,z1]; p { density, avoid, seed, y }
    async end(def, root) {},                       // after the place is built: probes, bounce light, shader warm-up
    clear(root) { root.removeFromParent(); for (const f of owned.splice(0)) f.l.remove(); },
    setLook(id, over = {}, sec = 0) {
      const k = Object.keys(SKY).find(k => id.includes(k)) || 'day', night = k === 'night' || /casino|villa_night|mansion/.test(id);
      scene.background = new THREE.Color(R.root?.userData.indoor ? 0x15120f : SKY[night ? 'night' : k]);
      sun.intensity = night ? 0.5 : 2.4; hemi.intensity = night ? 0.7 : 1.5;
    },
    // frame: { dt, time, fx, focus, blur, cut, g }
    render(f) {
      for (let i = owned.length - 1; i >= 0; i--) if ((owned[i].t -= f.dt) <= 0) { owned[i].l.remove(); owned.splice(i, 1); }
      renderer.toneMappingExposure = 2 ** (f.fx?.exposure || 0);
      renderer.render(scene, camera);
    },
    before(fn) { return () => {}; },               // hook run before each frame
    trim() {},                                     // release what recent places no longer use
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures }),
    dispose() { renderer.dispose(); },
  };
  R.setTier(o.tier || pickTier());
  return R;
}
