// Renderer: PBR library, lighting, sky, ground, water and the post chain. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { TIERS, LEVELS, GFX_TUNE, Governor, pickTier } from './tiers.js';
import { U, GLSL_UNIFORMS, GLSL_COMMON, GLSL_FOG, Textures, loadShared, patchChunks, toColor, toVec3, SHADOW_U } from './shared.js';
import { Materials, resolveId } from './materials.js';
import { LIBRARY } from './library.js';
import { PRESETS } from './presets.js';
import { resolve, blend, sceneLevel, luma } from './look.js';
import { Sky } from './sky.js';
import { SunShadows, LightPool } from './lights.js';
import { chooseFocus } from './focus.js';
import { Post } from './post.js';
import { Contacts } from './contacts.js';
import { makeVolume, Mirrors, VOLUME_LAYER, volumeView } from './effects.js';
import { makeTerrain } from './terrain.js';
import { makeWater, WATERS } from './water.js';
import { makeScatter, SCATTER } from './scatter.js';
import { Decals, DECALS } from './decals.js';
import { loadModel, prepare, setAdopter } from './models.js';
import { boxUv } from './geometry.js';
import { extend, setRigTaps, setBakeMode, setLampMode } from './surface.js';
import { LampShadows } from './lampshadow.js';
import { Probes, handLit } from './probes.js';
import { ShotRig } from './rig.js';
import { SHOT_LIGHTS } from './shotlight.js';
import { FX_U, FX_LAYER, GLSL_FX, GLSL_FX_DEPTH, fxUpdate, toFxLayer, fromFxLayer } from './fxhooks.js';

export { TIERS, GFX_TUNE };

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const hash1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// Lights that go with the stage's own fire emitters when nothing else supplies them.
const EMIT_LIGHT = { fire: 'fire', torch: 'torch', candle: 'candle', embers: 'candle', cauldron: 'magic', magic_aura: { color: '#e080ff', intensity: 8, range: 8, flicker: 0.15 }, alarm_light: { color: '#ff3020', intensity: 20, range: 14 }, lava_bubbles: { color: '#ff6020', intensity: 20, range: 14 } };

function gpuName(gl) { try { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return ''; } }

export async function createRenderer(canvas, o = {}) {
  const capture = !!o.capture, settings = o.settings || {};
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: capture });
  const gl = renderer.getContext();
  const hdr = !o.noFloat && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  const mobile = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  const autoTier = o.tier && TIERS[o.tier] ? null : pickTier(gpuName(gl), { mobile, memory: navigator.deviceMemory || 8, cores: navigator.hardwareConcurrency || 8 });
  let tier = TIERS[o.tier] ? o.tier : capture && !o.tier ? 'high' : autoTier || 'high';
  let auto = !TIERS[o.tier] && !capture;
  const tierOf = t => { const q = { ...TIERS[t] }; if (!hdr) Object.assign(q, { post: false, mirror: 0, clouds: 0, msaa: 0, taa: 0, bake: 0 }); if ((settings.taa === false || o.taa === false) && q.taa) { q.taa = 0; if (q.level >= 3) q.msaa = 4; } return q; };
  let q = tierOf(tier);

  // Plain depth maps: shared.js filters them itself, and post and effects read them too.
  renderer.shadowMap.type = THREE.BasicShadowMap; renderer.info.autoReset = false;
  patchChunks(q.level >= 3 ? 12 : 8, !mobile || q.level >= 2);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 3000);
  const T = new Textures(o.assets, { aniso: Math.min(q.aniso, renderer.capabilities.getMaxAnisotropy()), max: Math.max(q.texSize, 256) });
  const mats = new Materials(T, q); setAdopter(m => mats.shade(m));
  const shared = loadShared(T);
  const sky = new Sky(renderer, T, q, hdr); scene.add(sky.mesh);
  const shadows = new SunShadows(scene), sun = shadows.sun;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); hemi.name = 'gfx:hemi'; scene.add(hemi);
  const pool = new LightPool(scene), lampSh = new LampShadows(renderer, scene), contacts = new Contacts(); scene.add(contacts.mesh);
  const mirrors = new Mirrors(renderer, scene, mats); mirrors.hide.push(contacts.mesh);
  const decals = new Decals(T, mats), rig = new ShotRig(renderer), probes = new Probes(T);
  rig.amb = p => probes.ambientAt(p, look); probes.fixed = capture;
  const gov = new Governor();
  const ripples = { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) };

  const stats = { calls: 0, tris: 0 }, stashed = new Map();
  let post = null, size = [canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight], W = 0, H = 0;
  let last = null;
  let lost = false, time = 0, lastNow = 0, frame = 0, snap = true, game = null, lastClock = null;
  const before = new Set();
  const newStage = (def = {}, variant = '') => ({ def, variant, env: def.env || {}, root: null, group: new THREE.Group(), owned: [], volumes: [], scatters: [], waters: [], terrain: null, lamps: [], mirrors: [], contacts: [], floor: 0 });
  let stage = newStage(); scene.add(stage.group); stage.group.name = 'gfx:stage';

  // lighting state
  let look = resolve('neutral'), from = null, to = look, fade = 1, fadeDur = 0, fadeStart = null, sinceBake = 9, lightArgs = ['neutral', {}];
  const focusPt = new THREE.Vector3(), fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), tmpC = new THREE.Color();
  const subs = [];
  let building = 0, announced = null, announcedOver = null;
  let focusD = 5, dofK = 0, bolt = 0, envMoved = false;

  const groundAt = (x, z) => (stage.terrain ? stage.terrain.userData.heightAt(x, z) : stage.def.terrain ? stage.def.terrain(x, z) : stage.def.floor ?? 0);
  const ctx = () => ({ mats, q, camera, def: stage.def, mirrors, ripples, terrain: stage.terrain, groundAt: stage.terrain?.userData.heightAt || stage.def.terrain || null, groundBounds: stage.terrain?.userData.bounds, time: () => time, addLight: d => R.addLight(d), assets: o.assets });
  const own = obj => { stage.owned.push(obj); return obj; };

  // ------------------------------------------------------------ applying a look
  const setC = (c, a, k = 1) => c.setRGB(a[0] * k, a[1] * k, a[2] * k);
  const setV = (v, a, k = 1) => v.set(a[0] * k, a[1] * k, a[2] * k);
  function apply(L) {
    look = L; R.look = L;
    U.s2SunDir.value.fromArray(L.dir);
    const I = Math.max(L.sun[0], L.sun[1], L.sun[2], 1e-4);
    setC(sun.color, L.sun, 1 / I); sun.intensity = I; sun.userData.base = sun.userData.set = I;
    setC(U.s2SunColor.value, L.sun); setC(U.s2Ambient.value, L.amb); setC(U.s2Bounce.value, L.bounce); setC(U.s2Rim.value, L.rim); setC(U.s2Fill.value, L.fill);
    const fl = stage.floor;
    U.s2Fog.value.set(L.fogC[0], L.fogC[1], L.fogC[2], L.fogD); U.s2FogP.value.set(fl + L.fogH, L.fogFall, L.fogMax, L.fogStart); setC(U.s2FogSun.value, L.fogSun);
    const ws = Math.hypot(L.windX, L.windZ); U.s2Wind.value.set(ws > 1e-4 ? L.windX / ws : 1, ws > 1e-4 ? L.windZ / ws : 0, ws, 0);
    U.s2Env.value.set(fl, L.wet, L.snow, L.age); U.s2Misc.value.y = L.glowK; U.s2Air.value.set(L.dapple, L.interior ? 1 : 0, L.gaps, 0);
    pool.gain = L.lamps; pool.reach = L.lampReach; if (L.interior) stage.indoors = true;
    sky.set(L);
    if (hdr) { hemi.intensity = 0; scene.environmentIntensity = 1; }
    else { setC(hemi.color, L.amb); setC(hemi.groundColor, L.groundLit); hemi.intensity = Math.PI * 1.1; }
    contacts.mesh.material.uniforms.uK.value = L.contact * (q.shadows ? 0.8 : 1);
    if (post) {
      scene.fog = null; scene.background = L.skyOff ? setC(new THREE.Color(), L.fogC) : null;
      const g = post.g;
      g.uLook.value.set(L.sat, L.con, L.vig, L.grain); setV(g.uShade.value, L.shade); setV(g.uHigh.value, L.high); setV(g.uGain.value, L.gain); g.uLift.value = L.lift;
      g.uBloom.value = L.bloom; g.uThr.value.set(L.thr, 0.6);
      g.uAdapt.value.x = sceneLevel(L.target * 255); g.uAdapt.value.y = L.adapt; g.uChroma.value = L.adapt > 0 ? L.chroma : 0;
      g.uFar.value.set(L.farC[0], L.farC[1], L.farC[2], L.skyOff ? 0 : L.indoors);
      setV(g.uSunL.value, L.sun);
      // Indoors, light that ignores the roof would only fog the room; true window light gets the full effect.
      const air = (L.interior ? (L.shadow >= 0.99 ? 0.014 : 0.006) : 0.0016 + Math.min(L.fogD, 0.02) * 0.22) * L.vol;
      g.uAir.value.set(air, L.interior ? 16 : 70, fl, L.interior ? 0.01 : 0.06);
      g.uDapple.value = L.dapple;
      g.uOcc.value.set(1, q.shadows ? clamp(luma(L.sun) / 3) * 0.5 * L.shadow : 0, L.gi, 0.0013 * L.haze);
    } else {
      const fc = setC(new THREE.Color(), L.fogC);
      if (L.fogD > 0) { if (!scene.fog) scene.fog = new THREE.FogExp2(fc, 0); scene.fog.color.copy(fc); scene.fog.density = Math.sqrt(L.fogD * 0.012) * 0.9 + L.fogD * 0.3; } else scene.fog = null;
      scene.background = L.skyOff ? fc : null;
    }
  }
  function bake() { sky.bake(); if (hdr) scene.environment = sky.env; sinceBake = 0; }

  // ------------------------------------------------------------ scene upkeep
  let seen = new WeakSet(); const later = [];
  function scan(root, budget) {
    root.updateMatrixWorld(true);
    const b = { left: budget, later };
    root.traverse(n => {
      if (!n.isMesh || seen.has(n)) return;
      seen.add(n); prepare(n, q, b);
      if (n.userData.mirror === true || (n.userData.mirror && !n.userData.mirror.mesh)) mirrors.add(n, typeof n.userData.mirror === 'object' ? n.userData.mirror : {});
    });
  }
  const figSeen = new WeakMap();
  function dressFigure(fig) {
    const k = figSeen.get(fig);
    if (k !== undefined && frame - k < 90) return;
    figSeen.set(fig, frame + (fig.root.id % 30));
    if (fig.root.userData.noshade) return;
    fig.root.traverse(n => {
      if (!n.isMesh) return;
      for (const m of [].concat(n.material)) {
        if (!m) continue;
        mats.character(m);
        if (m.s2?.f.lib && !seen.has(n)) { seen.add(n); prepare(n, q); }
      }
      if (q.shadows && !n.receiveShadow && !n.userData.noreceive && n.material?.isMeshStandardMaterial) n.receiveShadow = true;
    });
  }

  function setSize() {
    const [w, h] = size, dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    let s = Math.min(dpr * q.scale, Math.sqrt(q.maxPixels / (w * h)));
    if (capture) s = q.scale;
    s *= gov.scale;
    const nw = Math.max(16, Math.round(w * s)), nh = Math.max(16, Math.round(h * s));
    camera.aspect = w / h; camera.updateProjectionMatrix();
    U.s2Misc.value.z = gov.scale < 0.95 ? Math.max(0.5, gov.scale - 0.1) : 1; U.s2Misc.value.w = gov.scale < 0.8 ? 0.6 : 1;
    if (post) post.eased = gov.scale < 0.8;
    if (nw === W && nh === H) return;
    W = nw; H = nh; renderer.setPixelRatio(1); renderer.setSize(W, H, false); post?.setSize(W, H);
  }

  function configure() {
    post?.dispose(); post = q.post && hdr ? new Post(renderer, q) : null;
    post?.taa?.attach(scene, camera);
    renderer.toneMapping = post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = q.shadows > 0;
    shadows.setTier(q); pool.setTier(q); mirrors.setTier(q, hdr);
    probes.setTier(q); setBakeMode(q.bake || 0);
    lampSh.setTier(q); lampSh.cam = camera;
    // leave room for the environment, the sun's maps and the lamp atlas
    setLampMode({ n: lampSh.n, taps: lampSh.taps, body: lampSh.body, room: Math.min(renderer.capabilities.maxTextures, 32) - 2 - (q.cascades || 0) });
    rig.setTier(q); setRigTaps(q.faceShadow ? (q.level >= 3 ? 12 : 8) : 0);
    T.aniso = Math.min(q.aniso, renderer.capabilities.getMaxAnisotropy()); T.max = Math.max(q.texSize, 256); mats.setTier(q); seen = new WeakSet(); later.length = 0;
    W = H = 0; setSize();
    scene.traverse(n => { if (n.material) for (const m of [].concat(n.material)) m.needsUpdate = true; });
  }

  canvas.addEventListener?.('webglcontextlost', e => { e.preventDefault(); lost = true; }, false);
  canvas.addEventListener?.('webglcontextrestored', () => {
    lost = false; scene.environment = null; sky.reset(); sky.setTier(q); configure(); apply(look); bake(); snap = true; gov.hold = 3;
      if (stage.root) scan(stage.root, 100000);
  }, false);

  function release(S) {
    probes.drop(S);
    for (const obj of S.owned) { try { obj.userData.dispose?.(); } catch (e) { console.warn(e); } }
    for (const v of S.volumes) if (!v.dead) v.remove();
    for (const l of S.lamps) l.dead = true;
    for (const e of S.mirrors) e.mat?.dispose();
    S.group.removeFromParent(); S.group.clear();
    // geometry is uploaded again if anything still uses it
    S.root?.traverse(n => { if (n.geometry && !n.isInstancedMesh) n.geometry.dispose(); else if (n.isInstancedMesh) n.dispose(); });
  }
  function park() {
    last = null; rig.reset(); lampSh.reset(); rig.over = undefined; probes.use(null);
    for (const l of autoLamps.values()) l.remove(); autoLamps.clear();
    stage.lamps = pool.take(); stage.mirrors = mirrors.list; mirrors.list = []; stage.contacts = contacts.fixed; contacts.fixed = [];
    stage.group.removeFromParent(); return stage;
  }
  function enter(S) { stage = S; scene.add(S.group); pool.give(S.lamps); pool.warm = false; mirrors.list = S.mirrors; contacts.fixed = S.contacts; S.lamps = []; S.mirrors = []; S.contacts = []; snap = true; probes.use(S); }

  const drawLayer = layer => {
    const bg = scene.background, mask = camera.layers.mask, sm = renderer.shadowMap.autoUpdate, mu = scene.matrixWorldAutoUpdate;
    scene.background = null; camera.layers.set(layer); renderer.shadowMap.autoUpdate = false; scene.matrixWorldAutoUpdate = false;
    renderer.render(scene, camera);
    scene.background = bg; camera.layers.mask = mask; renderer.shadowMap.autoUpdate = sm; scene.matrixWorldAutoUpdate = mu;
  };
  const drawVolumes = rt => { volumeView.tDepth.value = post.scene.depthTexture; volumeView.uView.value.set(1 / rt.width, 1 / rt.height, camera.near, camera.far); drawLayer(VOLUME_LAYER); };
  const fxRoots = new Set(), jit = new THREE.Matrix4();
  const drawFx = rt => {
    FX_U.s2Depth.value = post.scene.depthTexture; FX_U.s2View.value.set(1 / rt.width, 1 / rt.height, camera.near, camera.far); FX_U.s2Fx.value.w = 1;
    const T = post.taa;
    if (T) { jit.copy(camera.projectionMatrix); camera.projectionMatrix.copy(T.saved); }
    drawLayer(FX_LAYER);
    if (T) camera.projectionMatrix.copy(jit);
    FX_U.s2Depth.value = null; FX_U.s2View.value.w = 0; FX_U.s2Fx.value.w = 0;
  };
  const attached = o => { while (o.parent) { if (!o.visible) return false; o = o.parent; } return o === scene; };

  // Fire and magic emitters carry a light unless the stage or the effects module supplies one nearby.
  const autoLamps = new Map();
  function syncEmitters(g) {
    const live = g?.emitters;
    for (const [id, l] of autoLamps) if (!live?.has(id) || l.game !== g) { l.remove(); autoLamps.delete(id); }
    if (!live || stage.env.autoLights === false) return;
    for (const [id, e] of live) {
      const k = EMIT_LIGHT[e.name], o = e.o; if (!k || !o || o.light === false) continue;
      const src = o.actor?.pos || o.pos; if (!src) continue;
      if (Array.isArray(o.size) && Math.max(...o.size) > 8) continue; // a field of sparks is not a lamp
      const p = toVec3(src, tmp), s = clamp(typeof o.size === 'number' ? o.size : o.scale || o.radius || 1, 0.4, 3);
      const taken = pool.lamps.some(l => !l.def.auto && !l.dead && (l.parent || l.follow ? l.world : l.position).distanceTo(p) < 2.5 + s * 0.5);
      let l = autoLamps.get(id);
      if (!l) {
        if (taken) continue;
        l = pool.add({ ...(typeof k === 'string' ? { kind: k } : k), pos: [p.x, p.y, p.z], auto: true, priority: 0.9 });
        l.game = g; l.intensity *= s; l.distance *= Math.sqrt(s); autoLamps.set(id, l);
      }
      if (o.color) toColor(o.color, l.color);
      l.visible = !taken && o.actor?.visible !== false;
      l.position.set(p.x, p.y + (o.actor ? (o.actor.height || 1.8) * 0.7 : 0.5 * s), p.z);
    }
  }

  const R = {
    THREE, renderer, scene, camera, sun, hemi, assets: o.assets, settings, capture, q, tier, lighting: 'neutral', look, hdr,
    // Shared inputs for custom shaders. See README "Hooks".
    uniforms: U,
    glsl: { uniforms: GLSL_UNIFORMS, common: GLSL_COMMON, fog: GLSL_FOG, fx: GLSL_FX, depth: GLSL_FX_DEPTH },
    // For effect shaders. `uniforms` and `glsl` light, shadow and fog them; `layer(obj)` draws an object after the
    // scene with depth to read. Without post-processing `layer` leaves the object where it is and returns false.
    fx: {
      uniforms: FX_U, glsl: GLSL_FX + GLSL_FX_DEPTH,
      get layered() { return !!post; },
      layer(obj) { if (!post || !obj) return false; toFxLayer(obj); fxRoots.add(obj); return true; },
      unlayer(obj) { if (fxRoots.delete(obj)) fromFxLayer(obj); },
    },
    ids: { materials: Object.keys(LIBRARY), lighting: Object.keys(PRESETS), water: Object.keys(WATERS), scatter: SCATTER, decals: DECALS, shotLight: Object.keys(SHOT_LIGHTS) },
    // Lights the subject of shots from the view side, between `env.shotLight` and a shot's own `light`. undefined clears it.
    shotLight(v) { rig.over = v ?? undefined; return rig; },

    setTier(t) {
      auto = !TIERS[t] && !capture;
      const next = TIERS[t] ? t : autoTier || pickTier(gpuName(gl), { mobile, memory: navigator.deviceMemory || 8, cores: navigator.hardwareConcurrency || 8 });
      gov.reset();
      if (next === tier && (post || !q.post)) { setSize(); return; }
      tier = R.tier = next; q = R.q = tierOf(next);
      sky.setTier(q); configure(); apply(look); bake(); snap = true;
      if (stage.root && !stage.probes && stage.bakeFit === undefined) probes.attach(stage);
    },
    resize(w, h) { if (w > 0 && h > 0) { size = [w, h]; setSize(); } },

    async loadMaterials(ids) { await mats.load(ids); },
    material(id, p = {}) { return mats.material(id, p); },
    hasMaterial: id => !!resolveId(id),
    shade(m, p = {}) { return mats.shade(m, p); },
    // An independent copy of a material, keeping its treatment.
    clone(m) { return mats.clone(m); },
    // Adds GLSL to a shaded material: extend(m, { fpars, vbegin, color, rough, normal, emit, light, out }, uniforms)
    extend(m, code, uniforms = {}) { if (!m) return m; if (!m.s2) mats.shade(m, { lite: true }); return extend(m, code, uniforms); },
    // Gives a geometry UVs in metres.
    boxUv(geo, scale = 1) { return boxUv(geo, new THREE.Vector3(scale, scale, scale)); },
    // Prepares meshes added after the stage was built.
    prepare(obj) { scan(obj, 1e9); return obj; },
    model(path, p = {}) { return loadModel(path, p || {}, ctx()); },

    beginStage(def = {}, variant = '') {
      building = 1;
      if (stage.root || stage.owned.length || pool.lamps.length) release(park()); else park().group.removeFromParent();
      enter(newStage(def, variant)); probes.prefetch(def, variant);
      const m = def.marks && Object.values(def.marks)[0];
      stage.floor = def.env?.floor ?? (typeof def.floor === 'number' ? def.floor : m && m.length >= 3 ? m[1] : 0);
      for (const l of def.env?.lights || []) R.addLight(l);
      for (const v of def.env?.volumes || []) R.addVolume(v);
    },
    async endStage(def, root) {
      building = building === 3 ? 4 : 0;
      stage.root = root; def = def || stage.def;
      if (root) scan(root, 400000);
      // things made but never attached are dropped
      stage.owned = stage.owned.filter(obj => { if (obj.parent) return true; obj.userData.dispose?.(); return false; });
      stage.scatters = stage.scatters.filter(s => s.parent); stage.waters = stage.waters.filter(w => w.parent);
      const S0 = stage; await probes.attach(S0);
      if (S0 !== stage) probes.drop(S0);
      await R.settle();
      if (!lost) {
        try { renderer.setRenderTarget(post ? post.scene : null); if (renderer.compileAsync && !capture) await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 4000))]); else renderer.compile(scene, camera); } catch (e) { console.warn('gfx: precompile', e); }
        renderer.setRenderTarget(null);
      }
      snap = true; gov.hold = 2;
    },
    stashStage(root) { stage.root = root || stage.root; const S = park(); stashed.set(S.root, S); stage = newStage(); scene.add(stage.group); return S; },
    async unstashStage(S, def, root) {
      if (!S) { R.beginStage(def); return R.endStage(def, root); }
      stashed.delete(S.root); release(park()); enter(S); if (def) { S.def = def; S.env = def.env || {}; }
    },
    clearStage(root) {
      const S = root && stashed.get(root);
      if (S) { stashed.delete(root); release(S); return; }
      if (root && stage.root && root !== stage.root) return;
      stage.root = root || stage.root; release(park()); stage = newStage(); scene.add(stage.group);
    },

    setLighting(id, over = {}, dur = 0) {
      // The game announces a stage's lighting once before the view is built and again after.
      // What the view itself chose in between stands.
      if (building === 4) { building = 0; if (!dur && id === announced && over === announcedOver) return look; }
      else if (building === 1) { building = 2; announced = id; announcedOver = over; }
      else if (building === 2) building = 3;
      if (id && typeof id === 'object') { dur = typeof over === 'number' ? over : 0; over = id; id = R.lighting; }
      if (!PRESETS[id]) { if (id !== undefined) console.warn(`gfx: unknown lighting "${id}"`); id = PRESETS[R.lighting] && id === undefined ? R.lighting : 'day'; }
      lightArgs = [id, over || {}]; R.lighting = id;
      const next = resolve(id, stage.env, over || {}, stage.def.lighting);
      sky.probe(next.hdri);
      if (dur > 0) { from = look; to = next; fade = 0; fadeDur = dur; fadeStart = game ? game.clock : null; }
      else { from = null; to = next; fade = 1; apply(next); snap = true; }
      return next;
    },

    addLight(d) { return pool.add(d); },
    flash(pos, color = 0xffffff, intensity = 30, dur = 0.3, range = 15) { if (pos?.pos && pos.x === undefined) ({ pos, color = color, intensity = intensity, dur = dur, range = range } = pos); if (pos) pool.flash(pos, color, intensity, dur, range, settings.flash ?? 1); },
    addVolume(d = {}) { const v = makeVolume(d, q); (d.parent || stage.group).add(v.object); stage.volumes.push(v); return v; },
    addMirror(mesh, p = {}) { return mirrors.add(mesh, p); },
    addContact(d) { return contacts.place(d); },
    water(d = {}) { const w = own(makeWater(d, ctx())); stage.waters.push(w); return w; },
    terrain(d = {}) { const t = own(makeTerrain(d, ctx())); if (!stage.terrain || d.main) stage.terrain = t; return t; },
    scatter(d = {}) { const s = own(makeScatter(d, ctx())); stage.scatters.push(s); return s; },
    decal(d = {}) { return own(decals.make(d, ctx())); },
    onBeforeRender(fn) { before.add(fn); return () => before.delete(fn); },

    render(f = {}) {
      if (lost) return;
      const now = performance.now(), real = lastNow ? (now - lastNow) / 1000 : 0; lastNow = now;
      const g = f.g || null; if (g) game = g;
      if (building === 4) building = 0;
      // frames may be skipped; measure elapsed time on the game clock when there is one
      let rdt = f.rdt ?? f.dt ?? 0, dt = f.dt ?? rdt;
      if (f.clock !== undefined) { if (lastClock !== null && f.clock >= lastClock) { const el = f.clock - lastClock; if (el > rdt + 1e-3) { dt = Math.max(dt, el * (g?.timeScale ?? 1)); rdt = el; } } lastClock = f.clock; }
      time = f.time ?? time + dt; U.s2Time.value = time % 3600;
      frame++;
      const cut = !!f.cut || snap; snap = false;

      if (!capture && settings.governor !== false && q.level > 0) {
        const r = gov.sample(real, auto && q.level > 1);
        if (r === 'scale') setSize(); else if (r === 'drop') { const n = LEVELS[q.level - 1]; R.setTier(n); auto = true; }
      }
      for (const fn of before) fn(f);

      // lighting transition
      if (from) {
        fade = fadeStart !== null && f.clock !== undefined ? (f.clock - fadeStart) / fadeDur : fade + rdt / fadeDur;
        if (fade >= 1) { from = null; fade = 1; apply(to); } else apply(blend(from, to, smooth(clamp(fade))));
      }
      sinceBake += rdt;
      if (sky.dirty && (!from || sinceBake > GFX_TUNE.envRebakeSec * (capture ? 0 : 2) || !sky.env)) bake();

      // where the interest lies
      camera.updateMatrixWorld(); camera.getWorldDirection(fwd);
      const fd = f.focus > 0 ? f.focus : 8, pl = g?.player;
      const heroK = pl ? clamp((pl.height || 1.8) / 1.8, 0.5, 12) : 1, k = heroK > 1.6 ? heroK / 1.2 : 1;
      focusPt.copy(camera.position).addScaledVector(fwd, Math.min(fd, 60 * k));
      if (pl && g.cam?.mode === 'follow') focusPt.fromArray(pl.pos);

      // weather and moods that move
      const calm = settings.flash ?? 1, motion = settings.motion ?? 1;
      let pulse = 1; bolt = 0;
      if (look.lightning > 0 && calm > 0) {
        const slot = Math.floor(time / GFX_TUNE.lightningGapSec), t0 = slot * GFX_TUNE.lightningGapSec + hash1(slot) * 4, e = time - t0;
        if (e > 0 && e < 0.9 && hash1(slot + 7) < 0.75 * look.lightning) bolt = (Math.exp(-e * 9) + (e > 0.25 ? 0.7 * Math.exp(-(e - 0.25) * 7) : 0)) * calm;
      }
      if (look.pulse > 0) pulse = 1 + look.pulse * 0.35 * Math.sin(time * 5) * (0.3 + 0.7 * calm);
      if (sun.userData.set !== undefined && sun.intensity !== sun.userData.set) sun.userData.base = sun.intensity; // edited from outside
      sun.intensity = sun.userData.set = sun.userData.base * pulse * (1 + bolt * 3);
      if (look.cycle > 0) { const I = Math.max(...look.sun, 1e-4); tmpC.setHSL((time * 0.08 * (0.3 + 0.7 * motion)) % 1, 0.7, 0.6); setC(sun.color, look.sun, 1 / I).lerp(tmpC, 0.6 * look.cycle); setC(U.s2Rim.value, look.rim).lerp(tmpC.setHSL((time * 0.08 + 0.5) % 1, 0.9, 0.55).multiplyScalar(luma(look.rim) * 2), look.cycle); }
      sky.u.uFlash.value = bolt * 0.5;
      if (hdr && (look.pulse > 0 || bolt > 0 || envMoved)) { scene.environmentIntensity = (look.pulse > 0 ? 0.6 + 0.4 * pulse + (pulse - 1) : 1) * (1 + bolt * 1.5); envMoved = look.pulse > 0 || bolt > 0; }

      const world = g?.world || null;
      let room = null;
      if (look.interior) {
        if (cut || frame % 15 === 0 || !stage.room) {
          const x = focusPt.x, z = focusPt.z, y = focusPt.y + 0.3;
          let fl = world ? world.ground(x, y, z, 0.2)?.y : groundAt(x, z);
          if (fl === undefined || fl === null || y - fl > 8) fl = stage.floor;
          // stand on the floor, not on a table under the focus
          if (world && !(pl && g.cam?.mode === 'follow')) { const b = world.base(x, z); if (b !== null && b !== undefined && fl - b < 1.3) fl = b; }
          const up = world?.ray([x, fl + 1, z], [0, 1, 0], 40, 'cam');
          stage.room = { floor: fl, ceiling: up && up.t > 0.8 ? up.t + 1 : undefined };
        }
        room = stage.room;
      }
      shadows.firm = lampSh.n > 0 && !handLit(stage) ? GFX_TUNE.shadowIndoorFirm : 0;
      if (!f.still) shadows.update(camera, U.s2SunDir.value, look, focusPt, k, cut || capture, room);
      pool.world = world && (look.interior || stage.indoors) ? world : null;
      if (pool.world) { pool.eye = (pool.eye || new THREE.Vector3()).copy(focusPt); if (pl && g.cam?.mode === 'follow') pool.eye.y += (pl.height || 1.8) * 0.7; }
      if (g?.emitters) syncEmitters(g); else if (stage.def.emitters && !autoLamps.size) syncEmitters(stage.fake ||= { emitters: new Map(stage.def.emitters.map((e, i) => [i, { name: e.fx, o: e }])) });
      probes.update(look, pool.lamps, rdt, cut); pool.share = probes.live;
      pool.update(rdt, time, camera, focusPt, cut, 0.4 + 0.6 * calm);
      fxUpdate(shadows, pool, look);

      // figures
      let np = 0, nr = 0;
      if (f.figs) {
        const near = [];
        for (const [a, e] of f.figs) { const fig = e.fig || e; if (!fig?.root) continue; dressFigure(fig); if (fig.root.visible && !a.mount) near.push(a); }
        if (near.length) {
          near.sort((a, b) => Math.hypot(a.pos[0] - focusPt.x, a.pos[2] - focusPt.z) - Math.hypot(b.pos[0] - focusPt.x, b.pos[2] - focusPt.z));
          for (const a of near) {
            const r = Math.max(0.35, (a.radius || 0.3) * 1.3);
            if (np < 4) U.s2Push.value[np++].set(a.pos[0], a.pos[1], a.pos[2], r);
            if (nr < 4) for (const w of stage.waters) { const y = w.userData.level; if (a.pos[1] < y + 0.1 && a.pos[1] > y - (a.height || 1.8) * 1.2 && w.userData.contains(a.pos[0], a.pos[2])) { ripples.value[nr++].set(a.pos[0], a.pos[2], r, 0.4 + Math.min(1, (a.speed || 0) / 3)); break; } }
          }
        }
      }
      for (let i = np; i < 4; i++) U.s2Push.value[i].w = 0;
      for (let i = nr; i < 4; i++) ripples.value[i].w = 0;
      contacts.update(f.figs, g?.world, camera, groundAt, q.level >= 1);
      if (cut || frame % 10 === 0) {
        for (const s of stage.scatters) s.userData.cull(camera);
        if (stage.root && (cut || frame % 60 === 0)) scan(stage.root, 20000);
      }
      for (let n = 30000; later.length && n > 0;) { const m = later.pop(), b = { left: n, later: [] }; prepare(m, q, b); n = b.left; }

      let layered = false;
      for (const v of stage.volumes) if (!v.dead && v.layer(!!post) && v.object.visible) layered = true;
      if (post) { post.drawVolumes = layered ? drawVolumes : null; let any = false; for (const o of fxRoots) if (attached(o)) { any = true; break; } post.drawFx = any ? drawFx : null; }
      else { volumeView.uView.value.w = 0; volumeView.tDepth.value = null; if (fxRoots.size) { for (const o of fxRoots) fromFxLayer(o); fxRoots.clear(); } }

      renderer.info.reset();
      if (!f.still) {
        rig.update(f, camera, { L: look, pool, shadows, dt: rdt, time, cut: cut || (capture && rdt > 0.2), calm });
        if (lampSh.n) {
          const at = rig.cur && rig.w > 0.2 ? tmp.fromArray(rig.cur.at) : tmp.copy(focusPt);
          // in play under a fixed camera, the hero is still who matters
          if (!(rig.cur && rig.w > 0.2) && pl && !g.cine && pl.visible !== false && Math.hypot(pl.pos[0] - at.x, pl.pos[2] - at.z) < 15 * k) at.set(pl.pos[0], pl.pos[1] + (pl.height || 1.8) * 0.6, pl.pos[2]);
          let fl = room ? room.floor : null;
          if (fl === null) { const gr = world?.ground(at.x, at.y + 0.3, at.z, 0.2)?.y; fl = gr ?? groundAt(at.x, at.z); if (at.y - fl > 8 * k) fl = null; }
          lampSh.lead = rig.cur?.lamp;
          lampSh.update({ pool, L: look, cam: camera, focus: at, floor: fl, dt: rdt, snap: cut || (capture && rdt > 0.2), every: capture, figs: f.figs, scale: k, own: handLit(stage) });
        }
        mirrors.update(camera, camera.aspect);
      } else lampSh.share(pool);
      if (lampSh.n) sun.intensity = sun.userData.set = sun.intensity * lampSh.keyK;
      const P = f.post || {}, exposure = look.exposure * 2 ** (P.exposure || 0);
      U.s2Misc.value.x = exposure;

      if (!post) {
        renderer.toneMappingExposure = exposure * (1 + 0.3 * look.indoors) * (1 - (P.fade || 0) * 0.98) * (1 + (P.flash || 0) * calm + (P.whiteout || 0) * 4);
        renderer.setRenderTarget(null); renderer.render(scene, camera);
        stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; return;
      }
      const G = post.g;
      G.uExp.value = exposure; G.uClock.value = (f.clock ?? time) % 1000; G.uMotion.value = motion; G.uScale.value = k;
      G.uLook.value.z = look.vig + (P.vignette || 0) * 0.7;
      G.uFxA.value.set(clamp(P.desat || 0), clamp(P.blur || 0), clamp(P.hurt || 0) * calm * 0.6, clamp(P.dream || 0));
      G.uFxB.value.set(clamp(P.magic || 0), clamp(Math.max(P.tv || 0, look.tv)), clamp(P.sepia || 0), clamp(P.dizzy || 0) * motion);
      G.uFxC.value.set(Math.min(P.flash || 0, 1.5) * GFX_TUNE.flashMax * calm, clamp(P.whiteout || 0), clamp(P.fade || 0), clamp(P.slow || 0));
      if (P.flashColor) G.uFlashC.value.fromArray(P.flashColor); if (P.fadeColor) G.uFadeC.value.fromArray(P.fadeColor);

      // depth of field
      const want = f.blur > 0 ? f.blur : g && !g.cine && g.cam?.mode === 'follow' ? GFX_TUNE.gameplayDof * (settings.dof ?? 1) : 0;
      const rate = cut ? 1 : 1 - Math.exp(-GFX_TUNE.focusRate * rdt);
      subs.length = 0;
      let F = null;
      if (f.blur > 0) {
        // find who the shot is about, so faces never fall out of focus
        if (f.figs) for (const [a, e] of f.figs) {
          const fig = e.fig || e; if (!fig?.root?.visible) continue;
          const h = a.height || fig.height || 1.8; tmp.fromArray(a.eye || a.pos); if (!a.eye) tmp.y += h * 0.85;
          tmp.applyMatrix4(camera.matrixWorldInverse); const z = -tmp.z; if (z < 0.1) continue;
          tmp.applyMatrix4(camera.projectionMatrix); const off = Math.max(Math.abs(tmp.x), Math.abs(tmp.y) * 0.8); if (off > 0.95) continue;
          subs.push({ z, h, off, w: h / z * (1.2 - off) });
        }
        F = chooseFocus(subs, fd, { fixed: g?.cam?.focusAt !== undefined, blur: g?.cam?.blur || f.blur, k });
      }
      const aim = F ? F.aim : fd, size = F ? F.size : k;
      focusD += (aim - focusD) * rate; dofK += (want * (F ? F.ease : 1) - dofK) * rate;
      // long lenses and near subjects blur more
      const lens = clamp(40 / camera.fov, 0.6, 1.8) * clamp(1.25 - Math.log2(Math.max(focusD / size, 0.5)) * 0.18, 0.45, 1.3);
      G.uDof.value.set(Math.max(focusD, 0.1), dofK * lens, GFX_TUNE.maxCocFrac, f.blur > 0 ? 0 : 1);
      if (F) G.uSlab.value.set(F.front, F.behind); else G.uSlab.value.set(Math.min(0.5 * size, focusD * 0.6), 0.7 * size);

      // air
      const sv = tmp.copy(U.s2SunDir.value).transformDirection(camera.matrixWorldInverse); G.uSunV.value.copy(sv);
      const s0 = sun.castShadow && sun.shadow.map, s1 = shadows.far.castShadow && shadows.far.parent && shadows.far.shadow.map;
      G.tShadow.value = s0 ? sun.shadow.map.depthTexture : null; G.tShadow2.value = s1 ? shadows.far.shadow.map.depthTexture : null; G.uHasShadow.value.set(s0 ? 1 : 0, s1 ? 1 : 0);
      if (s0) G.uShadowM.value.copy(sun.shadow.matrix); if (s1) G.uShadowM2.value.copy(shadows.far.shadow.matrix);
      const body = look.moon > 0 && look.disc <= 0 ? sky.u.uMoonD.value : sky.u.uDiscD.value, facing = fwd.dot(body);
      let rays = 0;
      if (look.rays > 0 && facing > 0.2 && !look.skyOff) { tmp.copy(camera.position).addScaledVector(body, 1000).project(camera); rays = look.rays * smooth(clamp((facing - 0.3) / 0.4)) * (1 - look.clouds * 0.5); G.uSunS.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, 1, rays); }
      if (!rays) G.uSunS.value.w = 0;
      let li = 0;
      for (const s of pool.slots) { if (li >= post.NL) break; if (s.spot || s.l.intensity <= 0) continue; const hz = s.lamp ? s.lamp.haze : 1; G.uLamp.value[li].set(s.l.position.x, s.l.position.y, s.l.position.z, Math.min(s.l.distance, 14)); G.uLampC.value[li].copy(s.l.color).multiplyScalar((s.lamp ? s.lamp.out : s.l.intensity) * hz); li++; }
      for (; li < post.NL; li++) G.uLamp.value[li].w = 0;
      G.uUnder.value.w = 0;
      for (const w of stage.waters) { const d = w.userData; if (d.kind !== 'lava' && w.parent && camera.position.y < d.level && camera.position.y > d.level - 30 && d.contains(camera.position.x, camera.position.z) && groundAt(camera.position.x, camera.position.z) < d.level) { tmpC.copy(d.color).multiply(U.s2Ambient.value).multiplyScalar(2); G.uUnder.value.set(tmpC.r, tmpC.g, tmpC.b, 0.12); } }

      const gap = cut || (capture && rdt > 0.2);
      if (post.taa) { post.taa.begin(camera, { cut: gap, still: !!f.still, dt: rdt, motion: clamp(motion) * (settings.motionBlur ?? 1) }); U.s2Frame.value.set(post.taa.frame, post.taa.age || f.still ? 1 : 0, 0, 0); SHADOW_U.value.x = post.taa.frame; }
      renderer.setRenderTarget(post.scene); renderer.clear(); renderer.render(scene, camera);
      U.s2Frame.value.y = 0;
      stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
      // shadow maps exist only after the first draw
      if (!s0 && sun.castShadow && sun.shadow.map) { G.tShadow.value = sun.shadow.map.depthTexture; G.uShadowM.value.copy(sun.shadow.matrix); G.uHasShadow.value.x = 1; if (shadows.far.shadow.map && shadows.far.parent) { G.tShadow2.value = shadows.far.shadow.map.depthTexture; G.uShadowM2.value.copy(shadows.far.shadow.matrix); G.uHasShadow.value.y = 1; } }
      if (!s0 && sun.shadow.map) fxUpdate(shadows, pool, look);
      post.render(camera, rdt, gap);
      post.taa?.end(camera);
      last = f;
    },
    // Capture draws one fresh frame through the view before it calls grab.
    settleFrames: 1,
    // Draws the last frame again until temporal effects have converged, and copies it to a 2D canvas.
    grab(out) {
      const src = renderer.domElement;
      if (post?.taa && last && !lost) {
        const f = { ...last, dt: 0, rdt: 0, cut: false, still: true };
        post.taa.restart();
        for (let i = 0; i < GFX_TUNE.taaSettleFrames; i++) R.render(f);
        last = { ...f, still: false };
      } else if (last && !capture && !lost) R.render({ ...last, dt: 0, rdt: 0, cut: false });
      if (out) out.getContext('2d').drawImage(src, 0, 0, out.width, out.height);
      return out || src;
    },
    stats: () => ({ tier, calls: stats.calls, tris: stats.tris, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length || 0, geometries: renderer.info.memory.geometries, scale: +gov.scale.toFixed(2), size: [W, H], lights: pool.lamps.length, lighting: R.lighting }),
    async settle() {
      await shared; await T.settle(); await sky.probe(to.hdri); await T.settle();
      if (sky.dirty && !lost) bake();
      if (stage.root) scan(stage.root, 1e9);
      while (later.length) prepare(later.pop(), q);
    },
    trim() {
      // keep what the live stage uses
      const live = new Set();
      scene.traverse(n => { if (n.material) for (const m of [].concat(n.material)) live.add(m); });
      for (const S of mats.sets.values()) for (const fn of S.users) if (live.has(fn.owner)) { for (const f of S.files) T.touch(f); break; }
      T.touch(`hdri/${look.hdri}.webp`);
      T.trim(1);
      for (const S of stashed.values()) S.root?.traverse(n => { if (n.material) for (const m of [].concat(n.material)) live.add(m); });
      mats.forget(live);
      renderer.renderLists.dispose();
      for (const o of fxRoots) if (!o.parent) { fromFxLayer(o); fxRoots.delete(o); }
    },
    get exposure() { return U.s2Misc.value.x; },
    get debug() { return { post, sky, pool, shadows, mirrors, mats, stage, contacts, lightArgs, rig, probes, lampSh }; },
  };

  configure();
  await shared;
  apply(look);
  return R;
}
