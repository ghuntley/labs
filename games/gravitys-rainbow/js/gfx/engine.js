// The frame: renderer, scene, camera, post chain and the currently loaded set.
import * as THREE from './three.js';
import { uniform } from '../vendor/three.tsl.js';
import { tier as tierOf } from './quality.js';
import { loadSet } from './set.js';
import { U1, U3, pack, sharedTextures, clamp, num, rgb } from './common.js';
import { LightPool, makeHandle } from './light.js';
import { createFog } from './atmos.js';

export async function createEngine({ canvas, tier = 'high', gfx = 'auto', fixed = false, onLost, debug, offscreen } = {}) {
  const make = async force => {
    const r = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: force, powerPreference: 'high-performance' });
    await r.init(); return r;
  };
  let renderer;
  if (gfx !== 'webgl' && !globalThis.navigator?.gpu) gfx = gfx === 'webgpu' ? 'webgpu' : 'webgl';
  try { renderer = await make(gfx === 'webgl'); } catch (e) { if (gfx === 'webgl') throw e; console.warn('WebGPU failed, using WebGL 2', e); renderer = await make(true); }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.frameAutoUpdate = false; renderer.info.autoReset = false;
  renderer.onDeviceLost = info => { console.error('device lost', info); E.lost = true; onLost?.(info); };

  const E = {
    THREE, renderer, backend: renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl',
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(62, 16 / 9, 0.05, 4000),
    q: tierOf(tier), fixed, time: 0, set: null, systems: new Set(), services: {},
    comfort: { shake: 1, flash: 1, motion: 1 },
    // Per-frame look controls the game drives.
    fx: { suspect: uniform(0), paranoia: uniform(0), fade: uniform(0), flash: uniform(0), hurt: uniform(0), focus: uniform(6), aperture: uniform(0), exposure: uniform(1) },
    look: {}, dyn: 1, governor: false, lost: false,
  };
  const U = { sat: uniform(1), tint: uniform(new THREE.Vector3(1, 1, 1)), contrast: uniform(1), vig: uniform(0.25), fogC: uniform(new THREE.Color()), fogD: uniform(0) };
  E.uniforms = U;

  // State shared by every shader.
  const G = E.gfx = {
    renderer, backend: E.backend, camera: E.camera, fixed, debug: debug || null,
    time: U1(0), frame: U1(0), sunDir: U3(0, 1, 0), sunCol: U3(0, 0, 0), wind: U3(0.8, 0.6, 1), wet: U1(1), rain: U1(1), flicker: U1(1), motion: U1(1),
    baseExposure: 1,
  };
  G.fog = createFog(G);
  const setupShared = async () => {
    const q = E.q, old = G.lights;
    G.lights = new LightPool(q.lights, q.keyShadows);
    if (old) for (const l of old.list) if (l.fx) G.lights.list.add(l);
    G.occ = null;
    if (q.occluders) { const [A, B] = pack([q.occluders, q.occluders]); G.occ = { max: q.occluders, A, B, count: uniform(0, 'int') }; }
    G.tex?.dispose(); G.tex = sharedTextures(q);
    if (q.level > 0) await G.tex.load();
  };
  await setupShared(); E.sharedLevel = E.q.level;
  renderer.shadowMap.enabled = E.q.shadow > 0; renderer.shadowMap.type = THREE.PCFShadowMap;

  let post = null, frames = 0;
  const stats = { calls: 0, tris: 0 };
  async function build() {
    post?.dispose(); post = null; E.post = null;
    if (E.q.level === 0) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return; }
    const { Post } = await import('./post.js');
    post = E.post = new Post(E, G, await Post.load(E.q));
    E.bloom = { strength: post.u.bloom };
    post.setLook(E.look, E.set?.world?.night || 0); post.setWorld(E.set?.world || null); applyVol();
  }

  E.resize = (w, h, dpr = globalThis.devicePixelRatio || 1) => {
    let k = Math.min(dpr, 2) * E.q.scale * (E.dyn || 1);
    if (w * h * k * k > E.q.maxPx) k = Math.sqrt(E.q.maxPx / (w * h));
    E.size = [w, h, dpr]; renderer.setPixelRatio(k); renderer.setSize(w, h, false);
    E.camera.aspect = w / h; E.camera.updateProjectionMatrix();
    post?.setSize(canvas.width, canvas.height);
  };
  E.setTier = async name => {
    // The post chain changes at once; materials of a loaded set follow on the next loadSet.
    E.q = tierOf(name); E.dyn = 1;
    if (!E.set) { renderer.shadowMap.enabled = E.q.shadow > 0; await setupShared(); E.sharedLevel = E.q.level; }
    else if (E.q.level > 0) await G.tex.load();
    await build(); if (E.size) E.resize(...E.size);
  };
  E.add = s => (E.systems.add(s), s);
  E.remove = s => E.systems.delete(s);

  // A short-lived or moving light, for effects. power is irradiance at one metre.
  E.light = o => { const pool = G.lights, h = makeHandle(pool, o || {}); const stop = h.stop; h.stop = () => { stop(); G.lights.remove(h.light); }; return h; };

  function applyVol() {
    if (!post) return;
    const W = E.set?.world, look = E.look || {}, u = post.u;
    let v = look.vol ?? look.volumetric ?? look.haze;
    if (v === undefined) v = W?.volDefault || 0;
    if (v === true) v = {}; if (typeof v === 'number') v = { density: v };
    if (!v || !W) { u.vol.value.x = 0; return; }
    const f = look.fog || {};
    const hgt = num(v.height ?? f.height, 0), open = W.open || 0, mixk = (a, b) => a + (b - a) * open;
    // Outdoors the same density is seen through far more air, so it is thinned to keep the view clear.
    const dens = num(v.density ?? v.d, 0.015) * mixk(0.8, 0.45);
    u.vol.value.set(dens, hgt > 0 ? 1 / hgt : num(v.falloff, 0), num(v.base ?? f.base, W.ground || 0), num(v.far ?? v.distance, mixk(36, 60)));
    u.vol2.value.set(num(v.g ?? v.anisotropy, mixk(0.55, 0.7)), num(v.noise, 0.5), num(v.ambient ?? v.amb, 0.12), num(v.lights, 1) * 0.9);
    const sc = G.sunCol.value, sk = num(v.sun, 1) * mixk(2.0, 0.6), t = rgb(v.color ?? v.tint, [1, 1, 1]);
    u.volSun.value.set(sc.x * sk * t[0], sc.y * sk * t[1], sc.z * sk * t[2]);
    const amb = f.color ? rgb(f.color) : W.skyAvgV || [0, 0, 0];
    u.volAmb.value.set(amb[0] * t[0], amb[1] * t[1], amb[2] * t[2]).multiplyScalar(W.outdoor ? 0.6 : 0.2);
  }

  // look: see tests/gravitys-rainbow/art/README.md
  E.setLook = (look = {}) => {
    look = look || {}; E.look = look; E.fx.exposure.value = look.exposure ?? 1;
    renderer.toneMappingExposure = E.q.level ? 1 : (look.exposure ?? 1) * G.baseExposure;
    U.sat.value = look.saturation ?? 1; U.tint.value.set(...rgb(look.tint, [1, 1, 1])); U.contrast.value = look.contrast ?? 1; U.vig.value = look.vignette ?? 0.25;
    const F = G.fog, f = look.fog, W = E.set?.world;
    let dens = f ? num(f.density, 0) : 0;
    if (f && dens > 0) {
      const c = rgb(f.color, W?.skyAvgV || [0.5, 0.5, 0.5]);
      F.color.value.set(...c); U.fogC.value.setRGB(...c); U.fogD.value = dens;
      const hgt = num(f.height, 0);
      F.k.value.set(dens, hgt > 0 ? 1 / hgt : 0, num(f.base, W?.ground || 0), num(f.max, 1));
      F.k2.value.set(num(f.start, 0), W?.hasSun ? num(f.sun ?? f.scatter, 1) : 0, num(f.g, 0.7), num(f.sky, hgt > 0 ? 1 : 0.6));
      const sc = rgb(f.sunColor, [G.sunCol.value.x, G.sunCol.value.y, G.sunCol.value.z]);
      F.sun.value.set(sc[0] * 0.12, sc[1] * 0.12, sc[2] * 0.12);
    } else { F.k.value.x = 0; U.fogD.value = 0; }
    F.on = dens > 0 || !!W?.fogAlways;
    E.scene.fogNode = F.on ? F.node : null;
    const wd = look.windDir || [0.8, 0.6]; G.wind.value.set(wd[0], wd[1], num(look.windStrength, 1));
    W?.setLook?.(look);
    post?.setLook(look, W?.night || 0); applyVol();
    E.camera.near = look.near ?? 0.05; E.camera.far = look.far ?? 4000; E.camera.updateProjectionMatrix();
  };
  E.useSet = set => {
    if (E.set && E.set !== set) E.set.dispose();
    E.set = set;
    G.baseExposure = 1;
    if (!set) { E.scene.background = null; E.scene.backgroundNode = null; E.scene.environment = null; G.sunCol.value.set(0, 0, 0); post?.setWorld(null); return; }
    E.scene.add(set.root);
    const W = set.world;
    if (W) { G.sunDir.value.copy(W.sunDir); G.sunCol.value.set(...W.sunCol); G.baseExposure = W.exposure; }
    else G.sunCol.value.set(0, 0, 0);
    E.scene.backgroundNode = null;
    E.scene.background = set.sky || (set.look.background ? new THREE.Color(...rgb(set.look.background)) : set.skyColor) || new THREE.Color(0, 0, 0);
    E.scene.backgroundIntensity = set.look.skyGain ?? 1;
    E.scene.environment = set.env || null;
    E.setLook(set.look);
    if (W?.sky) { E.scene.backgroundNode = W.sky.node; E.scene.backgroundIntensity = 1; }
    post?.setWorld(W || null); applyVol();
    frames = 0;
  };
  E.loadSet = async (id, onProgress) => {
    if (E.sharedLevel !== E.q.level) { E.useSet(null); renderer.shadowMap.enabled = E.q.shadow > 0; await setupShared(); E.sharedLevel = E.q.level; await build(); if (E.size) E.resize(...E.size); }
    const s = await loadSet(E, id, onProgress); E.useSet(s); return s;
  };

  // Dynamic resolution: hold the frame rate by trading pixels. Off unless `engine.governor` is set,
  // because the game runs its own.
  const gov = { acc: 0, n: 0, cool: 2, good: 0 };
  function govern(dt) {
    if (fixed || !E.governor || !E.size || dt <= 0 || dt > 0.25) return;
    gov.acc += dt; gov.n++; gov.cool -= dt;
    if (gov.acc < 1) return;
    const ms = gov.acc / gov.n * 1000; gov.acc = 0; gov.n = 0;
    if (gov.cool > 0) return;
    const target = 1000 / (E.fps || (E.q.level >= 3 ? 50 : 30));
    let d = E.dyn;
    if (ms > target * 1.25) { d = Math.max(0.6, d - 0.1); gov.good = 0; }
    else if (ms < target * 1.05 && d < 1) { if (++gov.good > 4) { d = Math.min(1, d + 0.05); gov.good = 0; } }
    if (d !== E.dyn) { E.dyn = d; gov.cool = 2; E.resize(...E.size); }
  }

  // Software WebGPU can lose its device when frames are presented to a canvas. Stepped capture there
  // draws into a target of its own, which capture() reads back.
  let off = null;
  if (E.backend === 'webgpu') {
    const info = renderer.backend.device?.adapterInfo || renderer.backend.parameters?.adapter?.info || {};
    const soft = info.isFallbackAdapter || /swiftshader|llvmpipe/i.test(`${info.architecture} ${info.device} ${info.description} ${info.vendor}`);
    if (offscreen ?? (fixed && soft)) off = new THREE.RenderTarget(4, 4, { depthBuffer: true });
  }
  E.offscreen = !!off;

  function draw(dt, target) {
    if (!target && off) { if (off.width !== canvas.width || off.height !== canvas.height) off.setSize(canvas.width, canvas.height); target = off; }
    renderer.updateFrame(dt);
    renderer.info.reset();
    G.time.value = E.time; G.frame.value = E.q.taa ? frames % 64 : 0;
    G.flicker.value = clamp(E.comfort.flash ?? 1, 0, 1); G.motion.value = clamp(E.comfort.motion ?? 1, 0, 1);
    E.camera.updateMatrixWorld(); E.scene.updateMatrixWorld();
    E.set?.prepare?.(dt);
    G.lights.update(E.camera);
    E.set?.shadows?.();
    if (post) { if (post.w !== canvas.width || post.h !== canvas.height) post.setSize(canvas.width, canvas.height); post.render(E.scene, dt, target); }
    else {
      renderer.toneMappingExposure = Math.max(0, E.fx.exposure.value) * G.baseExposure * (1 - clamp(E.fx.fade.value, 0, 1));
      if (target) renderer.setOutputRenderTarget(target);
      renderer.render(E.scene, E.camera);
      if (target) renderer.setOutputRenderTarget(null);
    }
    stats.calls = renderer.info.render.drawCalls; stats.tris = renderer.info.render.triangles;
    frames++;
  }
  E.frame = dt => {
    if (E.lost) return;
    E.time += dt; E.set?.update(dt, E.time);
    for (const s of E.systems) s.update?.(dt, E.time);
    govern(dt);
    draw(dt, null);
  };

  // Compiles every shader the loaded set needs, including what is out of view.
  E.warm = async () => {
    if (E.lost) return;
    const hidden = [], culled = [];
    E.scene.traverse(o => { if (o.frustumCulled && o.isMesh) { o.frustumCulled = false; culled.push(o); } });
    for (const t of Object.values(E.set?.tags || {})) for (const o of t) if (!o.visible) { o.visible = true; hidden.push(o); }
    try {
      E.camera.updateMatrixWorld(); E.scene.updateMatrixWorld(); E.set?.prepare?.(0); G.lights.update(E.camera);
      if (post) {
        post.setSize(canvas.width, canvas.height);
        renderer.setRenderTarget(post.rt); renderer.setMRT(post.mrt || null);
        const p = renderer.compileAsync(E.scene, E.camera);
        renderer.setRenderTarget(null); renderer.setMRT(null);
        await p;
      } else await renderer.compileAsync(E.scene, E.camera);
      const fade = E.fx.fade.value, ap = E.fx.aperture.value;
      if (!fixed) E.fx.fade.value = 1;
      if (post?.dofPre) { E.fx.aperture.value = Math.max(ap, 0.5); draw(0, null); E.fx.aperture.value = ap; }
      draw(0, null);
      E.fx.fade.value = fade;
      if (post) post.reset = true;
      await renderer.backend.device?.queue.onSubmittedWorkDone();
    } catch (e) { console.warn('warm-up', e); }
    finally { for (const o of culled) o.frustumCulled = true; for (const o of hidden) o.visible = false; renderer.setRenderTarget(null); renderer.setMRT(null); }
  };

  // Renders and returns the frame as a data URL, on either backend.
  E.capture = async (type = 'image/jpeg', quality = 0.92) => {
    if (E.backend === 'webgl') { E.frame(0); return renderer.domElement.toDataURL(type, quality); }
    const c = renderer.domElement, w = c.width, h = c.height, rt = off || new THREE.RenderTarget(w, h, { depthBuffer: !post });
    if (frames === 0) E.frame(0);
    draw(0, rt);
    const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h); if (rt !== off) rt.dispose();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const img = new ImageData(w, h), stride = px.length / h;
    for (let y = 0; y < h; y++) { img.data.set(px.subarray(y * stride, y * stride + w * 4), y * w * 4); }
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    cv.getContext('2d').putImageData(img, 0, 0); return cv.toDataURL(type, quality);
  };
  E.stats = () => ({ backend: E.backend, tier: E.q.name, calls: stats.calls, tris: Math.round(stats.tris), textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries,
    programs: renderer.info.memory.programs, texMB: Math.round((renderer.info.memory.texturesSize || 0) / 1048576) });
  E.dispose = () => { E.useSet(null); off?.dispose(); post?.dispose(); post = null; G.tex.dispose(); renderer.dispose(); };
  await build();
  return E;
}
