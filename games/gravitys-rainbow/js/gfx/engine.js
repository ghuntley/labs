// The frame: renderer, scene, camera, post chain and the currently loaded set.
import * as THREE from './three.js';
import { pass, mrt, output, normalView, velocity, vec3, vec4, float, uniform, mix, saturation, renderOutput, screenUV, fog, densityFogFactor, packNormalToRGB, unpackRGBToNormal, sample, smoothstep, length, Fn } from '../vendor/three.tsl.js';
import { tier as tierOf } from './quality.js';
import { loadSet } from './set.js';

export async function createEngine({ canvas, tier = 'high', gfx = 'auto', fixed = false, onLost } = {}) {
  const make = async force => {
    const r = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: force, powerPreference: 'high-performance' });
    await r.init(); return r;
  };
  let renderer;
  try { renderer = await make(gfx === 'webgl'); } catch (e) { if (gfx === 'webgl') throw e; console.warn('WebGPU failed, using WebGL 2', e); renderer = await make(true); }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.onDeviceLost = info => { console.error('device lost', info); onLost?.(info); };

  const E = {
    THREE, renderer, backend: renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl',
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(62, 16 / 9, 0.05, 4000),
    q: tierOf(tier), fixed, time: 0, set: null, systems: new Set(), services: {},
    comfort: { shake: 1, flash: 1, motion: 1 },
    // Per-frame look controls the game drives.
    fx: { suspect: uniform(0), paranoia: uniform(0), fade: uniform(0), flash: uniform(0), hurt: uniform(0), focus: uniform(6), aperture: uniform(0), exposure: uniform(1) },
    look: {},
  };
  const U = { sat: uniform(1), tint: uniform(new THREE.Vector3(1, 1, 1)), contrast: uniform(1), vig: uniform(0.25), fogC: uniform(new THREE.Color()), fogD: uniform(0) };
  E.uniforms = U;
  renderer.shadowMap.enabled = E.q.shadow > 0; renderer.shadowMap.type = THREE.PCFShadowMap;

  let pipe = null, nodes = [];
  async function build() {
    for (const n of nodes) n.dispose?.(); nodes = []; pipe?.dispose?.(); pipe = null;
    const q = E.q;
    if (q.level === 0) return;
    const [{ bloom }, { traa }, { ao }, { dof }, { fxaa }] = await Promise.all(['BloomNode', 'TRAANode', 'GTAONode', 'DepthOfFieldNode', 'FXAANode'].map(n => import(`../vendor/addons/tsl/display/${n}.js`)));
    pipe = new THREE.RenderPipeline(renderer); pipe.outputColorTransform = false;
    const sp = pass(E.scene, E.camera); nodes.push(sp);
    if (q.taa || q.ao) sp.setMRT(mrt({ output, normal: packNormalToRGB(normalView), velocity }));
    let col = sp.getTextureNode('output'); const depth = sp.getTextureNode('depth');
    if (q.ao) {
      const nt = sp.getTextureNode('normal'), a = ao(depth, sample(u => unpackRGBToNormal(nt.sample(u).rgb)), E.camera);
      a.resolutionScale = 0.5; a.radius.value = 0.5; a.useTemporalFiltering = !!q.taa; nodes.push(a);
      col = vec4(col.rgb.mul(mix(float(1), a.getTextureNode().r, 0.8)), 1);
    }
    if (q.taa) { const t = traa(col, depth, sp.getTextureNode('velocity'), E.camera); nodes.push(t); col = t; }
    if (q.dof) { const d = dof(col, sp.getViewZNode(), E.fx.focus, E.fx.aperture.mul(20).add(0.01), E.fx.aperture.mul(3)); nodes.push(d); col = d; }
    let c = col.rgb.mul(E.fx.exposure);
    if (q.bloom) { const b = bloom(vec4(c, 1), 0.18, 0.5, 1.0); nodes.push(b); E.bloom = b; c = c.add(b.rgb); }
    c = saturation(c.mul(U.tint), U.sat.mul(float(1).sub(E.fx.suspect.mul(0.75))));
    let o = renderOutput(vec4(c, 1), THREE.ACESFilmicToneMapping).rgb;
    o = o.sub(0.5).mul(U.contrast).add(0.5).max(0);
    const v = length(screenUV.sub(0.5));
    o = o.mul(float(1).sub(smoothstep(0.35, 0.95, v).mul(U.vig.add(E.fx.paranoia.mul(0.4)).add(E.fx.suspect.mul(0.3)))));
    o = mix(o, vec3(0.5, 0.03, 0.02), E.fx.hurt.mul(smoothstep(0.3, 0.8, v)));
    o = o.add(E.fx.flash).mul(float(1).sub(E.fx.fade));
    pipe.outputNode = q.taa ? vec4(o, 1) : fxaa(vec4(o, 1));
  }
  await build();

  E.resize = (w, h, dpr = globalThis.devicePixelRatio || 1) => {
    let k = Math.min(dpr, 2) * E.q.scale * (E.dyn || 1);
    if (w * h * k * k > E.q.maxPx) k = Math.sqrt(E.q.maxPx / (w * h));
    E.size = [w, h, dpr]; renderer.setPixelRatio(k); renderer.setSize(w, h, false);
    E.camera.aspect = w / h; E.camera.updateProjectionMatrix();
  };
  E.setTier = async name => { E.q = tierOf(name); renderer.shadowMap.enabled = E.q.shadow > 0; await build(); if (E.size) E.resize(...E.size); };
  E.add = s => (E.systems.add(s), s);
  E.remove = s => E.systems.delete(s);

  // look: { exposure, fog: {color, density}, saturation, tint, contrast, vignette, bloom, background, near, far }
  E.setLook = (look = {}) => {
    E.look = look; E.fx.exposure.value = look.exposure ?? 1; renderer.toneMappingExposure = E.q.level ? 1 : (look.exposure ?? 1);
    U.sat.value = look.saturation ?? 1; U.tint.value.set(...(look.tint || [1, 1, 1])); U.contrast.value = look.contrast ?? 1; U.vig.value = look.vignette ?? 0.25;
    if (E.bloom) E.bloom.strength.value = look.bloom ?? 0.18;
    const f = look.fog;
    if (f) { U.fogC.value.setRGB(...f.color); U.fogD.value = f.density; E.scene.fogNode = fog(U.fogC, densityFogFactor(U.fogD)); } else E.scene.fogNode = null;
    E.camera.near = look.near ?? 0.05; E.camera.far = look.far ?? 4000; E.camera.updateProjectionMatrix();
  };
  E.useSet = set => {
    if (E.set && E.set !== set) E.set.dispose();
    E.set = set;
    if (!set) { E.scene.background = null; E.scene.environment = null; return; }
    E.scene.add(set.root);
    E.scene.background = set.sky || (set.look.background ? new THREE.Color(...set.look.background) : set.skyColor) || new THREE.Color(0, 0, 0);
    E.scene.backgroundIntensity = set.look.skyGain ?? 1;
    E.scene.environment = set.env || null;
    E.setLook(set.look);
  };
  E.loadSet = async (id, onProgress) => { const s = await loadSet(E, id, onProgress); E.useSet(s); return s; };
  E.frame = dt => {
    E.time += dt; E.set?.update(dt, E.time);
    for (const s of E.systems) s.update?.(dt, E.time);
    if (pipe) pipe.render(); else renderer.render(E.scene, E.camera);
  };
  // Renders and returns the frame as a data URL, on either backend.
  E.capture = async (type = 'image/jpeg', quality = 0.92) => {
    if (E.backend === 'webgl') { E.frame(0); return renderer.domElement.toDataURL(type, quality); }
    const c = renderer.domElement, w = c.width, h = c.height, rt = new THREE.RenderTarget(w, h);
    renderer.setRenderTarget(rt); E.frame(0); renderer.setRenderTarget(null);
    const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h); rt.dispose();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const img = new ImageData(w, h), stride = px.length / h;
    for (let y = 0; y < h; y++) img.data.set(px.subarray(y * stride, y * stride + w * 4), y * w * 4);
    cv.getContext('2d').putImageData(img, 0, 0); return cv.toDataURL(type, quality);
  };
  E.stats = () => ({ backend: E.backend, tier: E.q.name, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries });
  E.dispose = () => { E.useSet(null); for (const n of nodes) n.dispose?.(); renderer.dispose(); };
  return E;
}
