// Renderer: physically based lighting, the shared material library, skies, water and post. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneSkinned } from '../vendor/addons/utils/SkeletonUtils.js';
import { TIERS, LEVELS, pickTier, Governor } from './quality.js';
import { resolveLook, applyEnv, blendLook, rgb, LOOK_DEFS } from './looks.js';
import { G, Q, setShadeQuality, refreshAll, patch, lateHook, MAX_LIGHTS } from './shade.js';
import * as Mat from './materials.js';
import { LIB, resolveId } from './library.js';
import { cfg, texture, track, settled, trimTextures } from './tex.js';
import { Sky } from './sky.js';
import { Post, VOL_LIGHTS } from './post.js';
import { createWater, createReflector, createVolume } from './water.js';
import { analyse } from './shape.js';
import { createShotLight } from './shotlight.js';
import { FOG, COMMON } from './glsl.js';
import { createVelocity } from './velocity.js';
import { TAA, shutterFor, splitSize } from './tuning.js';
import { EXPOSE, meterFor, limitsFor, gradeFor, held, fitHaze, hazeKept } from './exposure.js';

export { TIERS };
export const LOOKS = Object.keys(LOOK_DEFS);

const col = c => new THREE.Color().setRGB(...rgb(c));
const v3 = (a, out = new THREE.Vector3()) => (a?.isVector3 ? out.copy(a) : a?.isObject3D ? a.getWorldPosition(out) : Array.isArray(a) ? out.set(a[0], a[1], a[2] ?? 0) : a?.pos ? v3(a.pos, out) : out.set(0, 0, 0));
const smooth = t => t * t * (3 - 2 * t);

// Flicker in roughly 1 ± amount, deterministic in t.
export function flicker(t, seed, kind = 1) {
  if (kind === 'pulse') return 0.75 + 0.25 * Math.sin(t * 3 + seed);
  if (kind === 'magic') return 0.8 + 0.2 * Math.sin(t * 5 + seed) * Math.sin(t * 2.3 + seed * 2);
  const k = typeof kind === 'number' ? Math.min(2.5, kind * 1.8) : kind === 'candle' ? 0.6 : kind === 'fire' ? 1.3 : 1;
  const n = Math.sin(t * 11 + seed) * Math.sin(t * 7.3 + seed * 1.7) * 0.6 + Math.sin(t * 23 + seed * 3.1) * 0.25 + Math.sin(t * 2.1 + seed) * 0.3;
  return 1 + n * 0.22 * k;
}

export async function createRenderer(canvas, o = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, preserveDrawingBuffer: !!o.capture, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.autoClear = false; renderer.info.autoReset = false; renderer.setPixelRatio(1);
  const gl = renderer.getContext();
  let gpu = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  const handheld = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const autoTier = pickTier(gpu, handheld, navigator.deviceMemory || 8, navigator.hardwareConcurrency || 8);
  const floatOK = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  cfg.assets = o.assets || null;
  // ?gfx=noshot,notaa switches features off for comparison
  const flags = {}; try { for (const t of (new URLSearchParams(location.search).get('gfx') || '').split(',')) if (t) { const [k, v] = t.split(/[=:]/); flags[k] = v === undefined ? true : isNaN(+v) ? v : +v; } } catch { /* no location */ }

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 2500);
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.name = 'gfx:sun'; scene.add(sun, sun.target);
  const sky = new Sky(renderer); scene.add(sky.group);
  const home = new THREE.Group(); home.name = 'gfx:set'; scene.add(home);
  const setHooks = new Set(), before = new Set(), lights = new Set(), things = new Set(), flashes = [], tierHooks = new Set();
  const gov = new Governor();
  let post, w = 1, h = 1, env = {}, cur = null, from = null, to = null, blendT = 1, blendDur = 0, auto = false, lastNow = 0, frameN = 0;
  let stats = { calls: 0, tris: 0 }, groundY = 0, bolt = 0;
  const focus = new THREE.Vector3(), tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), shadowM = new THREE.Matrix4(), shadowInv = new THREE.Matrix4();
  const active = [];

  await Promise.all([track(texture('assets/gfx/tex/noise.webp', { keep: true, cap: 256 }).then(t => { G.tNoise.value = t; })), track(texture('assets/gfx/tex/wear.webp', { keep: true, cap: 512 }).then(t => { G.tWear.value = t; })), track(sky.ready)]);

  // ------------------------------------------------------------ looks
  const ambOf = L => { const k = L.ambient * (0.5 + 0.2 * L.interior); return [L.amb.map(v => v * k), L.ambGround.map(v => v * k)]; };
  function apply(L) {
    cur = L; R.look = Object.assign(R.look && R.look.id === L.id ? R.look : {}, L, { env: R.lookEnv });
    R.sunDir.set(...L.dir).normalize();
    // keep shadow-casting light a little above the horizon
    const sd = lightDir.copy(R.sunDir); if (sd.y < 0.12) { sd.y = 0.12; sd.normalize(); }
    G.uSunD.value.copy(sd);
    sun.color.setRGB(...L.sun); sun.intensity = L.power; sunBase = L.power;
    G.uSunC.value.setRGB(...L.sun).multiplyScalar(L.power);
    sun.castShadow = R.q.shadows > 0; sun.shadow.intensity = L.power > 0.02 ? L.shadow : 0;
    const [amb, gnd] = ambOf(L);
    // part of the ambient comes from the probe, the rest from an analytic hemisphere
    const share = 0.55;
    G.uEnvK.value.set(1, groundY, L.cloudShadow * (L.interior ? 0 : 1), L.windows);
    G.uAmb.value.setRGB(...amb).multiplyScalar(Math.PI * (1 - share) * 1.6);
    G.uAmbG.value.setRGB(...gnd).multiplyScalar(Math.PI * (1 - share) * 1.6);
    scene.environmentIntensity = share;
    const sunOnGround = Math.max(0.15, sd.y) * Math.min(L.power, 3.5);
    G.uBounce.value.setRGB(...L.ambGround).multiply(tmpC.setRGB(...L.sun)).multiplyScalar(sunOnGround * L.bounce * 1.6);
    const ex = 1 / Math.sqrt(L.exposure);
    G.uRimC.value.setRGB(...L.rim).multiplyScalar(L.rimK * 0.55 * ex);
    G.uFill.value.setRGB(L.sun[0] * 0.5 + 0.5, L.sun[1] * 0.5 + 0.5, L.sun[2] * 0.5 + 0.5).lerp(tmpC.setRGB(...L.amb).multiplyScalar(1 / Math.max(0.2, ...L.amb)), 0.35).multiplyScalar(L.fill * 0.55 * ex);
    const fk = L.flat || L.interior > 0.5 ? 1 : L.skyK * 0.95;
    const kept = flags.nohaze ? 1 : hazeKept(L, R.lookEnv);
    haze = fitHaze({ ...L, fog: L.fog.map(v => v * fk) }, kept); haze.kept = kept; R.haze = haze; G.uMist.value.set(haze.mist, haze.mistLevel, haze.air);
    G.uFogC.value.setRGB(...L.fog).multiplyScalar(fk * haze.gain);
    G.uFogS.value.setRGB(...L.glow).multiplyScalar(L.fogSun * 0.4 * Math.min(1, L.power / 2.5) * haze.glow);
    G.uFogP.value.set(haze.density, Math.max(1e-4, L.fogFall), L.fogY + groundY * (1 - (L.fogAbs || 0)), haze.max); G.uFogStart.value = haze.start;
    G.uAge.value.set(L.age, L.moss, L.dust, L.soot); G.uWet.value = L.interior > 0.5 && !R.lookEnv?.wet ? L.wet * 0.5 : L.wet;
    G.uWind.value.set(L.windDir[0], L.windDir[1], L.wind, 0); G.uLeaf.value.setRGB(...L.leaf); G.uAutumn.value = L.autumn || 0;
    R.wind = G.uWind.value; R.exposure = L.exposure;
    sky.apply(L);
    const g = post.g;
    g.uBloom.value = L.bloom; g.uLook.value.set(L.sat * L.fitSat, L.con, L.vig, L.grain);
    g.uShade.value.set(...L.shade); g.uHigh.value.set(...L.high); g.uLift.value.set(...L.lift); g.uGain.value.set(L.gain[0] * L.fitBal[0], L.gain[1] * L.fitBal[1], L.gain[2] * L.fitBal[2]);
    post.ao.uniforms.uK.value = L.ao; post.gi.uniforms.uGain.value = 0.9 * L.gi;
    const far = L.far || 2500, near = L.near || 0.1;
    if (camera.far !== far || camera.near !== near) { camera.far = far; camera.near = near; camera.updateProjectionMatrix(); }
  }
  const lightDir = new THREE.Vector3(0, 1, 0), tmpC = new THREE.Color(); let sunBase = 1, probeKey = '', haze = { vol: 1, lamps: 1, air: 1, mist: 1, kept: 1 };
  function bakeProbe(L) {
    const key = [L.id, L.probe, L.ambient, L.amb, L.ambGround, L.dir.map(v => v.toFixed(2)), L.zenith, L.backdrop].join('|');
    if (key === probeKey && scene.environment) return Promise.resolve();
    probeKey = key; const [amb, gnd] = ambOf(L);
    return track(sky.capture(L, amb.map(v => v * 1.6), gnd.map(v => v * 1.6)).then(t => { if (t) scene.environment = t; }));
  }

  // ------------------------------------------------------------ lights
  function addLight(d = {}) {
    const spot = d.type === 'spot' || d.type === 'spotlight' || (!d.type && !!(d.target || d.to) && d.angle !== undefined);
    const L = {
      isLight: true, isSpotLight: spot, isPointLight: !spot, type: spot ? 'SpotLight' : 'PointLight',
      position: v3(d.pos || d.position || [0, 3, 0]), color: col(d.color || '#ffc890'), intensity: d.intensity ?? (spot ? 20 : 15), distance: d.range ?? d.distance ?? (spot ? 15 : 12),
      angle: d.angle ?? 0.6, penumbra: d.penumbra ?? 0.5, decay: d.decay ?? 2, flicker: d.flicker ?? (d.fire ? 'fire' : 0), visible: true, priority: d.priority || 0, glow: d.glow ?? 1, follow: d.follow || d.attach || null, offset: d.offset ? v3(d.offset) : null,
      seed: lights.size * 1.37 + (d.pos?.[0] || 0), userData: {}, target: { position: v3(d.target || d.to || [0, 0, 0]) }, beam: null, fixed: !!d.fixed, name: d.name || d.id || '', keep: !!d.keep,
      get range() { return L.distance; }, set range(v) { L.distance = v; },
      set(p = {}) {
        if (p.pos || p.position) v3(p.pos || p.position, L.position); if (p.color !== undefined) L.color.copy(col(p.color));
        if (p.target || p.to) v3(p.target || p.to, L.target.position);
        for (const k of ['intensity', 'angle', 'penumbra', 'decay', 'flicker', 'visible', 'priority', 'glow', 'follow', 'name', 'keep']) if (p[k] !== undefined) L[k] = p[k];
        if (p.range ?? p.distance) L.distance = p.range ?? p.distance;
        syncBeam(); return L;
      },
      remove() { lights.delete(L); L.beam?.remove(); L.beam = null; return L; }, removeFromParent() { return L.remove(); },
    };
    const syncBeam = () => { if (L.beam) { L.beam.object.position.copy(L.position); L.beam.set({ to: L.target.position.toArray(), color: L.color, visible: L.visible && L.intensity > 0 }); } };
    L.syncBeam = syncBeam;
    if (spot && (d.beam ?? d.volumetric ?? false)) L.beam = own(createVolume(R, { type: 'spot', pos: L.position.toArray(), to: L.target.position.toArray(), angle: L.angle * 0.8, color: L.color, intensity: typeof d.beam === 'number' ? d.beam : 0.8 }, home));
    if (d.parent?.isObject3D && !L.follow) { L.follow = d.parent; L.offset = L.position.clone(); }
    lights.add(L); return L;
  }
  const own = t => { things.add(t); return t; };

  function updateLights(dt, t) {
    const max = Math.min(R.q.lights, MAX_LIGHTS); active.length = 0;
    for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t += dt; if (f.t >= f.life) flashes.splice(i, 1); else active.push(f); }
    const gain = 1 + ((cur?.lamps ?? 1) - 1) * 0.5;
    for (const L of lights) {
      if (L.follow) { v3(L.follow, L.position); if (L.offset) L.position.add(L.offset); }
      if (L.beam && (L.follow || L.beam.moved !== L.position.x + L.target.position.x + L.target.position.z)) { L.beam.moved = L.position.x + L.target.position.x + L.target.position.z; L.syncBeam(); }
      if (!L.visible || L.intensity <= 0) continue;
      const d = L.position.distanceTo(focus) - L.distance * 0.5;
      if (d > 70) continue;
      L.score = d - L.priority * 20 - (L.isSpotLight ? 10 : 0) - (L.was ? 2 : 0);
      L.k = (L.flicker ? flicker(t, L.seed, L.flicker) : 1) * (L.fixed ? 1 : gain);
      active.push(L);
    }
    active.sort((a, b) => a.score - b.score);
    for (const L of lights) L.was = false;
    const n = Math.min(max, active.length), next = active[max];
    active.length = n; active.forEach((L, i) => { L.rank = i; });
    // flashes and lights marked `keep` lead, so the shot rig can leave them alone
    let ex = 0; for (const L of active) { L.exempt = !!(L.flash || L.keep); if (L.exempt) ex++; }
    if (ex) active.sort((a, b) => b.exempt - a.exempt);
    for (let i = 0; i < n; i++) {
      const L = active[i]; L.was = true;
      let k = L.flash ? (1 - L.t / L.life) ** 1.5 : L.k;
      // fade the last slot out as the next candidate approaches, to hide popping
      if (!L.flash && next && L.rank >= max - 2) k *= Math.min(1, Math.max(0, (next.score - L.score) / 4));
      const I = L.intensity * k;
      G.uLP.value[i].set(L.position.x, L.position.y, L.position.z, L.distance);
      G.uLC.value[i].set(L.color.r * I, L.color.g * I, L.color.b * I, L.decay);
      if (L.isSpotLight) { tmp.subVectors(L.target.position, L.position).normalize(); G.uLD.value[i].set(tmp.x, tmp.y, tmp.z, Math.cos(Math.min(1.5, L.angle))); } else G.uLD.value[i].set(0, -1, 0, -2);
    }
    G.uLN.value = n;
  }

  // ------------------------------------------------------------ geometry and adoption
  // The view's draw list is gathered before shadows are drawn, so objects on their own layer can join just that pass.
  const drawShadows = renderer.shadowMap.render; let rig = null;
  renderer.shadowMap.render = function (lights, sc, cam) {
    const mask = cam.layers.mask; cam.layers.enable(SHADE_LAYER);
    try { drawShadows.call(this, lights, sc, cam); } finally { cam.layers.mask = mask; }
    if (cam === camera && sc === scene) rig?.drawShadow(cam);
  };
  // Draws of the main pass are watched for motion and for the first effect drawn over the scene.
  const drawDirect = renderer.renderBufferDirect, velocity = createVelocity(renderer, drawDirect);
  let watch = null;
  renderer.renderBufferDirect = function (cam, sc, geometry, material, object, group) {
    if (material.userData.s3) lateHook(material);
    if (watch === null || cam !== camera || sc !== scene) return drawDirect.call(this, cam, sc, geometry, material, object, group);
    if (material.transparent) { if (!watch.opaque && watch.reacts(material, object)) watch.grabOpaque(post.scene); return drawDirect.call(this, cam, sc, geometry, material, object, group); }
    drawDirect.call(this, cam, sc, geometry, material, object, group);
    if (watch.tracking) velocity.note(geometry, material, object, group);
  };

  const prepared = new WeakMap();
  function prepare(mesh) {
    const g = mesh.geometry, m = mesh.material;
    if (!g?.attributes?.position || g.attributes.s3s || mesh.isSkinnedMesh || !m?.userData?.lib) return;
    const L = LIB[m.userData.lib]; if (!L || Q.lite) return;
    if (!(m.userData.relief >= 0.015 || L.w > 0)) return;
    // glTF quantisation and scaled nodes: analyse in metres
    mesh.updateWorldMatrix(true, false); const s = mesh.getWorldScale(tmp).x;
    if (g.attributes.position.count > 80000) return;
    let key = prepared.get(g);
    if (key && Math.abs(key - s) / s > 0.05) return;
    prepared.set(g, s);
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, pos = new Float32Array(n * 3), nrm = N ? new Float32Array(n * 3) : null;
    for (let i = 0; i < n; i++) { pos[i * 3] = P.getX(i) * s; pos[i * 3 + 1] = P.getY(i) * s; pos[i * 3 + 2] = P.getZ(i) * s; if (N) { nrm[i * 3] = N.getX(i); nrm[i * 3 + 1] = N.getY(i); nrm[i * 3 + 2] = N.getZ(i); } }
    const wy = mesh.matrixWorld.elements[13], upright = Math.abs(mesh.matrixWorld.elements[5] / s - 1) < 0.01;
    const r = analyse(pos, nrm, g.index ? g.index.array : null, { floorY: upright && !mesh.isInstancedMesh ? groundY - wy : undefined });
    if (!r) return;
    g.setAttribute('s3e', new THREE.BufferAttribute(r.e, 4)); g.setAttribute('s3s', new THREE.BufferAttribute(r.s, 4));
  }
  function fixUV(mesh) {
    // quantized glTF UVs carry their scale in the texture transform
    const m = mesh.material, g = mesh.geometry, t = m?.map || m?.normalMap || m?.emissiveMap || m?.aoMap;
    if (!t || !g.attributes.uv || g.userData.s3uv) return false;
    t.updateMatrix(); const e = t.matrix.elements;
    if (Math.abs(e[0] - 1) < 1e-6 && Math.abs(e[4] - 1) < 1e-6 && !e[6] && !e[7]) return false;
    const A = g.attributes.uv, out = new Float32Array(A.count * 2), v = new THREE.Vector2();
    for (let i = 0; i < A.count; i++) { v.set(A.getX(i), A.getY(i)).applyMatrix3(t.matrix); out[i * 2] = v.x; out[i * 2 + 1] = v.y; }
    g.setAttribute('uv', new THREE.BufferAttribute(out, 2)); g.userData.s3uv = true; return true;
  }
  function adopt(root, kind) {
    root.traverse(n => {
      if (!n.isMesh || n.userData.s3skip) return;
      const one = m => { if (!m?.isMeshStandardMaterial) return; if (!m.userData.s3 && !m.userData.noShade) Mat.shade(m, kind && !m.userData.kind ? { kind } : {}); if (kind) { Mat.asCharacter(m); lateHook(m); } };
      if (Array.isArray(n.material)) n.material.forEach(one); else { one(n.material); if (!kind) prepare(n); }
    });
  }

  // ------------------------------------------------------------ the renderer object
  const R = {
    THREE, renderer, scene, camera, assets: o.assets, settings: o.settings || {}, capture: !!o.capture, tier: 'high', q: {}, exposure: 1, time: 0,
    floatOK, sun, sunDir: new THREE.Vector3(0.5, 0.8, 0.35).normalize(), uniforms: G, look: null, lookEnv: {}, def: null, gpu, wind: G.uWind.value,
    handlesFade: true, flags, noRig: !!flags.noshot,

    setTier(t) {
      auto = !TIERS[t];
      const tier = auto ? autoTier : t, first = !post;
      if (!first && tier === R.tier) return;
      R.tier = tier; R.q = { ...TIERS[tier], tier, handheld, auto };
      const q = R.q;
      cfg.cap = q.texSize; cfg.aniso = Math.min(q.aniso, renderer.capabilities.getMaxAnisotropy());
      const taa = !!q.taa && floatOK && !flags.notaa && R.taaOn !== false;
      if (!taa) q.taa = q.mblur = 0;
      setShadeQuality({ ...q, taa }); Mat.setupKit(q, renderer, scene); rig?.dispose(); if (!first) { Mat.touchAll(); refreshAll(); }
      post?.dispose(); post = new Post(renderer, q, floatOK, { taa, blur: !flags.noblur, meter: !flags.nometer }); R.post = post;
      velocity.dispose(); G.uTaa.value.set(0, 0, 0, 0);
      if (post.taa) { post.taa.velocity = velocity; velocity.skinOnly = q.taa < 2; velocity.budget = q.taa < 2 ? 24 : TAA.velDraws; }
      sky.setQuality(q);
      renderer.shadowMap.enabled = q.shadows > 0; sun.castShadow = q.shadows > 0;
      if (sun.shadow.map) { sun.shadow.map.depthTexture?.dispose(); sun.shadow.map.dispose(); sun.shadow.map = null; }
      sun.shadow.mapSize.set(q.shadows || 512, q.shadows || 512);
      gov.reset();
      if (cur) apply(cur);
      R.resize(w, h);
      for (const f of tierHooks) f(q);
    },
    // onSet((phase, def, root) => ...) hears 'built' and 'clear'.
    onSet(f) { setHooks.add(f); return () => setHooks.delete(f); },
    onTier(f) { tierHooks.add(f); return () => tierHooks.delete(f); },
    resize(W, H) {
      w = Math.max(1, W); h = Math.max(1, H);
      let k = Math.min((devicePixelRatio || 1) * R.q.scale, Math.sqrt(R.q.maxPixels / (w * h)));
      if (R.capture) k = Math.min(R.q.scale < 1 && R.tier === 'min' ? R.q.scale : Math.max(1, Math.min(R.q.scale, 1.15)) * (devicePixelRatio || 1), Math.sqrt(Math.max(R.q.maxPixels, R.tier === 'min' ? 0 : w * h) / (w * h)));
      const scale = typeof flags.scale === 'number' ? flags.scale : R.capture ? 1 : gov.scale;
      const { out: [pw, ph], inner: [iw, ih] } = splitSize(w, h, k, scale, !!post.taa);
      if (!R.size || R.size[0] !== pw || R.size[1] !== ph || canvas.width !== pw || canvas.height !== ph) renderer.setSize(pw, ph, false);
      post.setSize(iw, ih, pw, ph); R.size = [pw, ph];
      camera.aspect = w / h; camera.updateProjectionMatrix();
    },

    loadMaterials: ids => Mat.loadMaterials(ids || []),
    material: (id, p) => Mat.material(id, p),
    hasMaterial: id => !!resolveId(id),
    materials: Object.keys(LIB),
    shade: (mat, p) => Mat.shade(mat, p),
    // Lower-level hook for custom surfaces (used by world/ and fx/).
    patch, glsl: { FOG, COMMON },
    fogUniforms: () => ({ uFogC: G.uFogC, uFogS: G.uFogS, uSunD: G.uSunD, uFogP: G.uFogP, uFogStart: G.uFogStart }),
    kit: { material: o2 => Mat.kitMaterial(o2), index: Mat.kitIndex, use: Mat.kitUse, ids: Mat.KIT_IDS, depth: () => Mat.kitDepthMaterial(), trim: () => Mat.kitTrim(), keep: obj => Mat.kitKeep(obj || scene), stats: () => Mat.kitStats(), get slots() { return Mat.kitSlots(); } },
    maps: id => Mat.materialMaps(id),
    texture: (path, p) => texture(path, p),
    track, ready: () => settled(),
    prepare: obj => { adopt(obj); return obj; },

    async loadModel(path, p = {}) {
      const g = await o.assets.gltf(path), root = cloneSkinned(g.scene), used = new Set();
      root.traverse(n => {
        if (n.name.startsWith('col_') && !n.isMesh) { n.visible = false; return; }
        if (!n.isMesh) return;
        if (n.name.startsWith('col_') || n.parent?.name?.startsWith('col_')) { n.visible = false; return; }
        n.castShadow = p.shadow !== false && !n.userData.noshadow && !n.parent?.userData?.noshadow; n.receiveShadow = !n.userData.noreceive;
        const sw = m => {
          if (!m) return m;
          if (m.name.startsWith('lib_')) {
            const id = m.name.slice(4).split(/__|\./)[0], opts = { ...(m.userData || {}), ...(p.materials?.[m.name] || p.materials?.[id] || {}) };
            fixUV(n);
            if (m.side === THREE.DoubleSide && opts.double === undefined) opts.double = true;
            if (p.tint && opts.tintable) opts.tint = p.tint;
            used.add(id);
            const out = R.material(id, opts);
            if (n.geometry.attributes.color && opts.vcol !== false && opts.vcol !== 0) return R.material(id, { ...opts, vcol: true });
            return out;
          }
          return Mat.shade(m, { ...(p.shade || {}), ...(m.userData || {}) });
        };
        n.material = Array.isArray(n.material) ? n.material.map(sw) : sw(n.material);
      });
      // glTF stores v downward; the library expects +v up the wall
      root.traverse(n => { if (n.isMesh && n.material?.userData?.lib && !n.geometry.userData.s3flip && n.geometry.attributes.uv) flipV(n.geometry); });
      root.userData.animations = g.animations;
      if (p.prepare !== false) adopt(root);
      await Mat.loadMaterials([...used]);
      return root;
    },

    beginSet(def, variant) {
      env = def?.env || {}; R.def = def; R.variant = variant; R.building = true; R.game = null;
      Mat.kitPhase(true);
      groundY = typeof def?.floor === 'number' ? def.floor : def?.terrain ? (def.terrain(def.marks?.start?.[0] || 0, def.marks?.start?.[def.marks.start.length > 2 ? 2 : 1] || 0) ?? 0) : 0;
      if (env.groundY !== undefined) groundY = env.groundY;
      for (const l of env.lights || []) addLight(l);
      for (const v of env.volumes || []) R.addVolume(v);
    },
    async endSet(def, root) {
      R.building = false; for (const f of setHooks) f('built', def, root);
      Mat.kitPhase(false);
      if (root) { root.updateMatrixWorld(true); adopt(root); }
      await settled();
      if (to) await bakeProbe(to);
      await settled();
      if (!R.capture && R.q.detail > 0 && renderer.compileAsync) { scene.traverse(n => { if (n.material) for (const m of [].concat(n.material)) if (m?.userData?.s3) lateHook(m); }); try { await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 4000))]); } catch { /* compiled on first draw instead */ } }
      gov.grace = Math.max(gov.grace, 1.5);
    },
    clearSet(root) {
      R.building = false; Mat.kitPhase(false, true); rig.clear(); velocity.clear(); post.taa?.reset(); if (post.meter) post.meter.fresh = true; cineNew = true; for (const f of setHooks) f('clear', R.def, root);
      root?.removeFromParent();
      for (const L of [...lights]) L.remove();
      for (const t of [...things]) t.remove();
      things.clear(); home.clear(); flashes.length = 0;
      for (const o of unmirrored) { let p = o; while (p.parent) p = p.parent; if (p !== scene) unmirrored.delete(o); }
      G.uSee.value.w = 0; G.uPush.value.w = 0;
    },
    _drop(t) { things.delete(t); },
    // Fine ground detail (grass, decals) is left out of water and floor reflections.
    noReflect(obj) { unmirrored.add(obj); return obj; },
    // An object drawn only into the shadow map.
    shadowOnly(obj) { obj.layers.set(SHADE_LAYER); return obj; },

    setLook(id, over = {}, dur = 0) {
      if (id && typeof id === 'object') { dur = typeof over === 'number' ? over : 0; over = id; id = to?.id || 'neutral'; }
      over = over || {};
      const L = resolveLook(id, env); if (Object.keys(over).length) applyEnv(L, over);
      R.lookEnv = { ...env, ...over }; R.lookId = id;
      const instant = !(dur > 0) || !cur;
      if (!instant && to && to.id === L.id && JSON.stringify(to) === JSON.stringify(L)) return;
      from = cur; to = L;
      if (instant) { if (cur && cur.id !== L.id) { post.taa?.reset(); if (post.meter) post.meter.fresh = true; } blendT = 1; blendDur = 0; R.look = null; apply(L); } else { blendT = 0; blendDur = dur; R.look = null; }
      return bakeProbe(L);
    },

    addLight,
    // shotLight(desc) lights the subjects of staged shots for the rest of the beat; null clears. See README.md.
    shotLight: d => rig.set(d),
    get shotInfo() { return rig.info; },
    // What the exposure meter chose: { ev, level, high }. Stalls the GPU, so only for tools.
    meterInfo: () => (post.meter ? { settings: { ...mf.m }, lim: [...mf.lim], ...post.meter.read(renderer) } : null),
    // flashLight(pos, color, intensity, range, life) or flashLight({pos, color, intensity, range, life|dur})
    flashLight(pos, color = '#ffd9a0', intensity = 30, range = 14, life = 0.25) {
      if (pos && !Array.isArray(pos) && !pos.isVector3 && !pos.isObject3D) ({ pos, color = '#ffd9a0', intensity = 30, range = 14, life = pos.dur ?? 0.25 } = pos);
      const k = 0.35 + 0.65 * (R.settings.flash ?? 1);
      if (flashes.length >= 4) flashes.shift();
      const f = { flash: true, position: v3(pos), color: col(color), intensity: intensity * k, distance: range, decay: 2, t: 0, life: Math.max(0.02, life), score: -1e3, glow: 1 };
      flashes.push(f); return f;
    },
    addVolume: (d = {}) => own(createVolume(R, { ...d }, home)),
    addWater: (d = {}) => own(createWater(R, d, home)),
    addReflector: (d = {}) => own(createReflector(R, d, home)),
    // Height of the first water surface under (x, z), or null.
    waterAt(x, z) { for (const t of things) if (t.heightAt && t.object.visible) { const c = t.uniforms.uC.value; if (!t.object.frustumCulled || (Math.abs(x - c.x) <= c.z && Math.abs(z - c.y) <= c.w)) return t.heightAt(x, z); } return null; },
    onBeforeRender(fn) { before.add(fn); return () => before.delete(fn); },
    get lights() { return [...lights]; },

    render(f = {}) {
      const dt = f.dt ?? 0.016, rdt = f.rdt ?? dt;
      R.time = f.time ?? R.time + dt; G.uTime.value = R.time; frameN++;
      // dynamic resolution
      if (!R.capture) {
        const now = performance.now(), el = (now - lastNow) / 1000; lastNow = now;
        if (R.tier !== 'min' || auto) { const a = gov.sample(el); if (a === 'resize') R.resize(w, h); else if (a === 'lower' && auto) { const i = LEVELS.indexOf(R.tier); if (i > 1) { R.setTier(LEVELS[i - 1]); auto = true; R.q.auto = true; } } }
      }
      if (blendT < 1 && to) { blendT = Math.min(1, blendT + (R.capture ? Math.max(dt, sinceLook(f)) : dt) / blendDur); apply(blendT < 1 ? blendLook(from, to, smooth(blendT)) : to); }
      lastT = R.time;
      const L = cur; camera.updateMatrixWorld();

      // where the action is
      const g = f.g, pl = g?.player; if (g) { R.game = g; R.figs = f.figs; }
      camera.getWorldDirection(fwd);
      if (g?.cam) { const c = g.cam; if (pl && c.mode === 'follow') focus.fromArray(pl.pos); else { focus.fromArray(c.look); if (focus.distanceTo(camera.position) > 40) focus.copy(camera.position).addScaledVector(fwd, 20); } }
      else focus.copy(camera.position).addScaledVector(fwd, 8);
      if (pl && pl.visible !== false) { G.uPush.value.set(pl.pos[0], pl.pos[1], pl.pos[2], 1.1 + (pl.radius || 0.4)); const see = g.cam?.mode === 'follow' && !g.cine; G.uSee.value.set(pl.pos[0], pl.pos[1] + (pl.height || 1.8) * 0.6, pl.pos[2], see ? 1 : 0); }
      else { G.uPush.value.w = 0; G.uSee.value.w = 0; }

      // lightning
      bolt = 0;
      if (L.lightning > 0) {
        const per = 7, i = Math.floor(R.time / per), ph = R.time - i * per, hsh = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, t0 = 1 + hsh * 4, x = ph - t0;
        if (hsh < 0.75 * L.lightning && x > 0 && x < 0.6) bolt = (Math.exp(-x * 14) + (x > 0.18 ? Math.exp(-(x - 0.18) * 9) * 0.7 : 0)) * (R.settings.flash ?? 1);
      }
      bolt = Math.max(bolt, R.lightning || 0);
      sky.u.uFlash.value = bolt * 1.5; sun.intensity = sunBase + bolt * 2.5;
      sky.update(dt);

      // adopt late arrivals now and then
      if (f.figs && (frameN % 20 === 1 || f.cut)) for (const e of f.figs.values()) { const r = e.fig?.root; if (r && (!r.userData.s3seen || frameN - r.userData.s3seen > 120)) { r.userData.s3seen = frameN; adopt(r, 'character'); r.traverse(n => { if (n.isMesh && !n.userData.s3r) { n.userData.s3r = 1; n.receiveShadow = true; } }); } }
      if (frameN % 30 === 5 || (f.cut && frameN > 1)) { for (const c of scene.children) if (c !== sky.group && c !== home) adoptLoose(c); if (!R.building) Mat.kitKeep(scene, true); }

      fitShadow(L);
      updateLights(dt, R.time);
      rig.update({ g, figs: f.figs, shot: f.shot, cine: f.cine ?? !!g?.cine, focus: f.focus, focusAt: focus, dt: rdt, cut: f.cut, L, env: R.lookEnv, time: R.time, capture: R.capture });
      for (const t of things) t.update?.(L);
      for (const fn of before) fn(renderer, scene, camera);

      renderer.info.reset();
      if (!(post.taa?.still > 0)) drawMirrors();
      const taa = post.taa;
      if (taa) {
        if (taa.still > 0 && (rdt > 0 || f.cut)) taa.endStill();
        const lost = taa.begin(camera, !!f.cut);
        // tools that capture without settling still get a smoothed first frame
        if (lost && R.capture && taa.still < 0 && !flags.nowarm && R.warm !== false) {
          feed(L, f); pf.shutter = 0;
          taa.settle(TAA.warmFrames + 1, true);
          for (let i = 0; i < TAA.warmFrames; i++) { if (i) taa.begin(camera, false); drawScene(taa); post.render(camera, pf); }
          taa.endStill(); renderer.info.reset(); taa.begin(camera, false);
        }
      }
      drawScene(taa);
      stats = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      feed(L, f);
      if (taa) {
        // displays faster than the simulation draw some frames in which nothing moved
        idle = rdt > 0 ? 0 : idle + 1; taa.hold = !R.capture && idle > 0 && idle < 6;
        pf.shutter = shutterFor(rdt, (R.settings.motion ?? 1) * (R.settings.motionBlur ?? 1));
      }
      post.render(camera, pf);
    },
    // Temporal antialiasing. `taa` says whether it runs; setTAA(false) falls back to the older path.
    get taa() { return !!post.taa; },
    taaFrame: 0, // 0..63, steps with every frame gathered; for shaders that dither by themselves
    setTAA(on) { if ((R.taaOn !== false) === !!on) return; R.taaOn = !!on; const t = R.tier, a = auto; R.tier = ''; R.setTier(t); auto = a; R.q.auto = a; },
    // For stills: call settle(), then draw settleFrames times with dt 0.
    get settleFrames() { return post.taa ? (flags.settle ?? TAA.settleFrames) : 0; },
    settle() { if (post.taa && R.settleFrames > 0) post.taa.settle(R.settleFrames); },
    grab(c, redraw) {
      const taa = post.taa;
      if (!taa || taa.still < taa.stillN || taa.still <= 0) {
        if (taa && taa.still < 0 && R.settleFrames > 0) { taa.settle(R.settleFrames, true); for (let i = 0; i < R.settleFrames; i++) redraw(); }
        else redraw();
      }
      c.getContext('2d').drawImage(canvas, 0, 0);
    },
    stats: () => ({ calls: stats.calls, tris: stats.tris, tier: R.tier, size: R.size, scale: gov.scale, ...(post.taa ? { taa: true, inner: [post.w, post.h], moving: velocity.count } : {}), lights: G.uLN.value, programs: renderer.info.programs?.length, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }),
    trim() { o.assets?.trim(1); trimTextures(1); Mat.kitTrim(); },
  };
  function drawScene(taa) {
    renderer.setRenderTarget(post.scene); renderer.setClearColor(0x000000, 1); renderer.clear(true, true, false);
    if (!taa) { renderer.render(scene, camera); return; }
    const ph = taa.phase % 64;
    G.uTaa.value.set(ph * 5.588238, (ph * 0.61803398875) % 1, 1, (flags.bias ?? TAA.lodBias) - Math.log2(Math.max(1, taa.ratio))); R.taaFrame = ph;
    taa.apply(camera); watch = taa;
    const sm = renderer.shadowMap, au = sm.autoUpdate; if (taa.still > 0) sm.autoUpdate = false;
    try { renderer.render(scene, camera); } finally { sm.autoUpdate = au; watch = null; taa.restore(camera); G.uTaa.value.set(0, 0, 0, 0); }
  }
  let lastT = 0, idle = 0; const sinceLook = f => { const d = (f.time ?? 0) - lastT; return d > 0 && d < 600 ? d : 0; };

  function adoptLoose(c) {
    if (c.userData.s3skip) return;
    c.traverse(n => { if (n.isMesh && !n.userData.s3skip) { const m = n.material; if (m && !Array.isArray(m) && m.isMeshStandardMaterial && !m.userData.s3 && !m.userData.noShade) Mat.shade(m, {}); else if (Array.isArray(m)) for (const x of m) if (x?.isMeshStandardMaterial && !x.userData.s3 && !x.userData.noShade) Mat.shade(x, {}); } });
  }

  function fitShadow(L) {
    let r = L.shadowR || R.q.shadowR * 1.25;
    const b = R.def?.bounds;
    if (!L.shadowR && b && L.interior > 0.5) r = Math.max(8, Math.min(r, Math.hypot(b[3] - b[0], b[5] - b[2]) / 2));
    const sc = sun.shadow.camera;
    if (sun.castShadow) {
      if (sc.right !== r) { sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 1; sc.far = r * 2 + 160; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = (r * 2 / R.q.shadows) * 2.5; sun.shadow.radius = 2; }
      tmp.copy(focus); fwd.y = 0; if (fwd.lengthSq() > 1e-4) tmp.addScaledVector(fwd.normalize(), r * 0.35);
      // snap in light space so edges hold still
      shadowM.lookAt(lightDir, ORIGIN, Math.abs(lightDir.y) > 0.99 ? ZAX : YAX); shadowInv.copy(shadowM).invert();
      const tx = (r * 2) / R.q.shadows; tmp.applyMatrix4(shadowInv); tmp.x = Math.round(tmp.x / tx) * tx; tmp.y = Math.round(tmp.y / tx) * tx; tmp.applyMatrix4(shadowM);
      sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(lightDir, r + 80);
    } else { sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(lightDir, 50); }
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  }

  let mirrorI = 0;
  const frustum = new THREE.Frustum(), fm = new THREE.Matrix4(), mbox = new THREE.Box3(), unmirrored = new Set();
  function mirrorReach(t) {
    if (t.reach) return t.reach(frustum, camera.position);
    t.frame(); const g = t.object.geometry;
    if (!g) return t.p.distanceTo(camera.position);
    if (!g.boundingBox) g.computeBoundingBox();
    mbox.copy(g.boundingBox).applyMatrix4(t.object.matrixWorld).expandByScalar(0.2);
    return frustum.intersectsBox(mbox) ? mbox.distanceToPoint(camera.position) : Infinity;
  }
  function drawMirrors() {
    const list = []; for (const t of things) if (t.mirror && t.object.visible && t.object.parent) list.push(t);
    if (!list.length) return;
    const hide = list.map(t => t.hide || t.object);
    // one or two mirrors a frame, nearest first; surfaces out of view cost nothing
    frustum.setFromProjectionMatrix(fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const t of list) t.d = mirrorReach(t);
    list.sort((a, b) => a.d - b.d);
    let plain = null;
    const budget = R.capture ? 4 : R.q.detail >= 4 ? 2 : 1;
    list.forEach((t, i) => {
      const on = i < budget + (R.capture ? 0 : 1) && t.d < 80;
      const draw = on && (R.capture || i === mirrorI % Math.min(list.length, budget + 1) || budget > 1 && i < budget);
      if (!on) t.ok = false; else if (!t.ok && !draw && i === 0) t.stale = true;
      if (draw || t.stale) {
        t.stale = false;
        if (!t.frame || t.n.y > 0.9) plain ||= [...hide, ...[...unmirrored].filter(o => o.parent)];
        const ok = t.frame ? t.mirror.render(t.p, t.n, t.n.y > 0.9 ? plain : hide) : t.mirror.render(tmp.set(camera.position.x, t.object.getWorldPosition(tmp).y, camera.position.z), YAX, plain);
        t.ok = ok;
      }
      const live = on && t.ok;
      if (t.uniforms) t.uniforms.uRefl.value = live ? (t.kind === 'sea' ? 0.8 : 1) : 0; else if (t.hide !== t.object) t.hide.visible = !!live;
    });
    mirrorI++;
  }

  const pf = { focus: 6, aperture: 0, rays: [0, 0, 0] };
  const mf = { m: {}, lim: [0, 0], exposure: 1, dt: 0, jump: 0, subject: null, aspect: 1, hold: 1, around: false }, subj = [0, 0, 0, 0], camWas = new THREE.Vector3(1e9, 0, 0), gr = {};
  let cineK = 0, cineNew = true, seenT = -1, settleT = 0;
  function meterFeed(L, f, g) {
    const dt = Math.max(0, f.rdt ?? f.dt ?? 0), cut = !!f.cut || camWas.distanceTo(camera.position) > TAA.jumpM, script = f.post?.exposure || 0;
    camWas.copy(camera.position);
    // captures take the metered value outright at cuts, after seeks and for stills, so they repeat exactly
    const still = post.taa ? post.taa.still : -1;
    if (R.capture) { const gap = R.time - seenT - dt; settleT = cut || cineNew || gap > 0.1 || gap < -0.1 ? EXPOSE.settleSec : Math.max(0, settleT - dt); seenT = R.time; }
    const snap = R.capture && (cut || still === 0 || (still < 0 && (dt === 0 || settleT > 0)) || !!f.snap);
    const cine = (f.cine ?? !!f.g?.cine) ? 1 : 0;
    cineK = cut || snap || cineNew ? cine : cineK + (cine - cineK) * (1 - Math.exp(-dt / EXPOSE.cineSec)); cineNew = false;
    gradeFor(L, cineK, script, gr);
    g.uCurve.value.set(gr.pivot, gr.gain, gr.reach, gr.calm);
    if (!post.meter) return;
    meterFor(L, undefined, mf.m); limitsFor(mf.m, cineK, mf.lim);
    mf.exposure = L.exposure * 2 ** L.fitEv; mf.dt = dt; mf.jump = snap ? 1 : cut ? EXPOSE.cutShare : 0; mf.aspect = camera.aspect;
    mf.hold = held(script); mf.around = gr.gain > 0;
    mf.subject = null;
    const at = rig.info.on && rig.state.subs[0];
    if (at) {
      tmp.copy(at.p).project(camera);
      if (tmp.z < 1 && Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1) {
        const r = (0.3 * at.size) / Math.max(0.3, at.p.distanceTo(camera.position)) / (2 * Math.tan((camera.fov * Math.PI) / 360));
        subj[0] = tmp.x * 0.5 + 0.5; subj[1] = tmp.y * 0.5 + 0.5; subj[2] = Math.min(0.6, Math.max(0.08, r * 1.5)); subj[3] = EXPOSE.subject * rig.info.strength; mf.subject = subj;
      }
    }
    pf.meter = mf;
  }
  function feed(L, f) {
    const g = post.g, P = f.post || {}, S = R.settings, mo = S.motion ?? 1;
    const lit = sun.castShadow && sun.shadow.intensity > 0 && sunBase > 0.05;
    g.uExp.value = L.exposure * 2 ** (L.fitEv + (P.exposure || 0)) * (1 + bolt * 0.3);
    g.uTime.value = f.realTime ?? R.time; g.uMotion.value = mo;
    g.uA.value.set(P.fade || 0, P.flash || 0, P.whiteout || 0, P.desat || 0);
    g.uB.value.set(P.blur || 0, P.hurt || 0, P.vignette || 0, Math.max(P.dream || 0, L.dream));
    g.uC.value.set((P.dizzy || 0) * (0.4 + 0.6 * mo), (P.speed || 0) * mo, Math.max(P.sepia || 0, L.sepia), P.iris || 0);
    g.uD.value.set(P.glow || 0, P.bars || 0, L.soft, 0);
    setV(g.uFadeC.value, P.fadeColor, 0); setV(g.uFlashC.value, P.flashColor, 1);
    pf.focus = f.focus || 6; pf.aperture = Math.max(0, f.aperture || 0);
    meterFeed(L, f, g);
    if (post.aoRT) { tmp.copy(lightDir).transformDirection(camera.matrixWorldInverse); post.ao.uniforms.uL.value.set(tmp.x, tmp.y, tmp.z, lit ? L.contact * Math.min(1, sunBase / 1.5) : 0); }
    if (post.volRT) {
      const u = post.vol.uniforms, map = lit && sun.shadow.map?.depthTexture;
      const inside = L.interior > 0.5;
      u.uVol.value.set(map ? L.vol * haze.vol * (inside ? 0.003 : 0.0012 + Math.min(0.003, L.fogD * 0.2)) : 0, Math.min(70, sun.shadow.camera.right * 2.2), groundY, inside ? 0.02 : 0.06);
      u.uCap.value = L.exposure * 2 ** L.fitEv * (1 - haze.kept); u.tShadow.value = map || null; if (map) u.uShadowM.value.copy(sun.shadow.matrix);
      u.uSunW.value.copy(lightDir); u.uVolC.value.copy(sun.color).multiplyScalar(Math.min(3.5, sun.intensity));
      for (let i = 0; i < VOL_LIGHTS; i++) {
        const l = active[i];
        if (l && !l.isSpotLight) { u.uLP.value[i].set(l.position.x, l.position.y, l.position.z, l.distance); const c = G.uLC.value[i]; u.uLC.value[i].setRGB(Math.min(c.x, 80), Math.min(c.y, 80), Math.min(c.z, 80)).multiplyScalar(0.0006 * L.lampGlow * haze.lamps * (l.glow ?? 1)); }
        else u.uLP.value[i].w = 0;
      }
    }
    const sd = sky.u.uSkySun.value;
    tmp.copy(sd).multiplyScalar(1000).add(camera.position).project(camera);
    const facing = camera.getWorldDirection(fwd).dot(sd), edge = Math.max(Math.abs(tmp.x), Math.abs(tmp.y));
    const vis = L.backdrop < 0.5 && !L.flat && L.disc > 0.05 && facing > 0 && L.rays > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5) : 0;
    pf.rays[0] = tmp.x * 0.5 + 0.5; pf.rays[1] = tmp.y * 0.5 + 0.5; pf.rays[2] = vis * L.rays * 0.35;
  }

  rig = createShotLight(R, { lights, active, sun, lightDir, flicker, drawShadows: (l, s, c) => drawShadows.call(renderer.shadowMap, l, s, c) });
  R.setTier(o.tier); R.setLook('day');
  await settled();
  return R;
}

const SHADE_LAYER = 30;
const ORIGIN = new THREE.Vector3(), YAX = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1);
function setV(v, c, d) { if (Array.isArray(c)) v.set(c[0], c[1], c[2]); else if (c !== undefined && c !== null) { const k = new THREE.Color(c); v.set(k.r, k.g, k.b); } else v.set(d, d, d); }
function flipV(g) {
  const A = g.attributes.uv, out = new Float32Array(A.count * 2);
  for (let i = 0; i < A.count; i++) { out[i * 2] = A.getX(i); out[i * 2 + 1] = -A.getY(i); }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2)); g.userData.s3flip = true;
}
