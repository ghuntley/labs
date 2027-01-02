// gpu backend entry. core/engine.js calls supported() and create().
import { choose, decide, rememberFailure, withTimeout, lastDecision, swapCanvas } from './select.js';
import { prepareHandover } from './handover.js';
import { TUNE } from './tuning.js';
export { lastDecision, forgetFailure, rememberedFailure, unreadyModules, READY_MODULES } from './select.js';

const FEATURES = ['core-features-and-limits', 'depth-clip-control', 'depth32float-stencil8', 'texture-compression-bc', 'texture-compression-etc2', 'texture-compression-astc', 'timestamp-query', 'indirect-first-instance', 'shader-f16', 'rg11b10ufloat-renderable', 'float32-filterable', 'float32-blendable', 'clip-distances'];
let pending = null;

export async function supported(o = {}, forced = false) {
  pending = await choose(o, forced);
  if (pending.backend === 'gpu' && !pending.forced && !normalize(o.tier)) {
    const t = pending.tier = await pickTier(pending.adapter), order = ['min', 'low', 'medium', 'high', 'ultra'];
    if (order.indexOf(t) < order.indexOf(o.gpu?.minTier || 'medium')) { decide('gl', 'low-tier', pending.adapter, t); pending = null; return false; }
  }
  return pending.backend === 'gpu';
}
const normalize = t => t && t !== 'auto';

class GpuFail extends Error { constructor(reason, detail) { super(`kit webgpu ${reason}: ${detail}`); this.reason = reason; this.detail = String(detail); } }

// Test hook: ?gpuFail=init|validation|health|lost|error simulates a failure.
const simulated = o => o.gpu?.simulate || (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('gpuFail') : null);

export async function create(o = {}) {
  const pick = pending?.handle ? pending : await choose(o, true); pending = null;
  if (!pick.handle) throw new GpuFail(pick.reason, pick.detail || '');
  const g = { ...(o.gpu || {}) }, sim = simulated(o), timeout = g.timeoutMs || TUNE.initTimeoutMs;
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('gpuKeep')) g.health = false;   // keep running through errors, for tools
  let device = null, owner = null, renderer = null;
  const remember = (reason, detail) => { if (g.remember !== false && !pick.adapter.software) rememberFailure(reason, detail, pick.adapter); else if (g.remember === true) rememberFailure(reason, detail, pick.adapter); };
  try {
    if (sim === 'init') throw new GpuFail('init-failed', 'simulated');
    const lim = pick.handle.limits, requiredLimits = {};
    for (const k of ['maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage', 'maxStorageBuffersPerShaderStage', 'maxColorAttachmentBytesPerSample', 'maxStorageBufferBindingSize', 'maxBufferSize']) if (lim[k]) requiredLimits[k] = lim[k];
    try { device = await withTimeout(pick.handle.requestDevice({ requiredFeatures: FEATURES.filter(f => pick.handle.features.has(f)), requiredLimits }), timeout, 'requestDevice'); }
    catch (e) { throw new GpuFail(/timed out/.test(e.message) ? 'init-timeout' : 'init-failed', e.message); }

    const [core, THREE, mod] = await Promise.all([import('../core/engine.js'), import('../three.gpu.js'), import('./engine.js')]);
    const { normalizeTier } = await import('../core/quality.js');
    const named = normalizeTier(o.tier), tier = named || pick.tier || await pickTier(pick.adapter);
    o = { ...o, autoTier: !named };

    const offscreen = g.offscreen ?? pick.adapter.software;
    const canvas = o.canvas || document.createElement('canvas');
    // The renderer draws into a private canvas until startup has been proven.
    const gpuCanvas = offscreen ? (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(4, 4) : document.createElement('canvas')) : canvas;
    renderer = new THREE.WebGPURenderer({ canvas: gpuCanvas, device, antialias: false, alpha: !!o.alpha, powerPreference: o.powerPreference || 'high-performance' });
    const errors = []; let lost = null, onErr = null, onLost = null;
    const report = msg => { errors.push(String(msg)); onErr?.(String(msg)); };
    renderer.onError = e => report(e.message);
    device.lost.then(info => { lost = info; if (!owner?.disposed) onLost?.(info); });
    // three swallows pipeline errors in its own scopes; watch them.
    const pop = device.popErrorScope.bind(device);
    device.popErrorScope = () => pop().then(err => { if (err) report(err.message); return err; });
    const prevConsole = THREE.getConsoleFunction?.();
    THREE.setConsoleFunction?.((type, msg, ...rest) => {
      if (type === 'error' && /TSL|pipeline|Shader|NodeBuilder/i.test(String(msg))) report(msg);
      if (prevConsole) prevConsole(type, msg, ...rest); else (console[type] || console.log)(msg, ...rest);
    });
    const unhook = () => THREE.setConsoleFunction?.(prevConsole || null);

    try { await withTimeout(renderer.init(), timeout, 'renderer.init'); } catch (e) { unhook(); throw new GpuFail('init-failed', e.message); }
    if (!renderer.backend.isWebGPUBackend) { unhook(); throw new GpuFail('init-failed', 'no WebGPU backend'); }

    const engine = new core.Engine({ ...o, tier, backend: 'gpu', renderer, canvas,
      replaceCanvas: old => { const c = swapCanvas(old, o.replaceCanvas); if (c !== old && old.isConnected && !c.isConnected) old.replaceWith(c); return c; },
      onFallback: async (reason, next, old) => { owner.handover?.before(); try { await o.onFallback?.(reason, next, old); } finally { owner.handover?.after(); } } });
    try { owner = new mod.GpuEngine(engine, renderer, o); } catch (e) { unhook(); throw new GpuFail('init-failed', e.stack || e.message); }
    owner.disposers = [unhook]; owner.onDisposed = () => device.destroy();
    engine.services.render = owner.impl;
    owner.impl.gpuInfo = { ...pick.adapter, features: [...device.features], limits: requiredLimits, forced: !!pick.forced, offscreen };
    owner.impl.canvas = canvas; owner.impl.errors = errors;

    // Prove the pipeline offscreen before the caller's canvas is touched.
    if (g.health !== false) {
      try { await withTimeout(selfTest(owner, THREE, errors, sim), Math.max(timeout, TUNE.healthTimeoutMs), 'self test'); }
      catch (e) { throw e instanceof GpuFail ? e : new GpuFail(/timed out/.test(e.message) ? 'init-timeout' : 'validation', e.message); }
      if (lost) throw new GpuFail('device-lost', lost.message);
    }

    owner.offscreen = offscreen;
    if (offscreen) {
      attachPresenter(owner, canvas, o);
      // Hosts bind input to renderer.domElement; give them the canvas on the page.
      if (canvas.getContext) Object.defineProperty(renderer, 'domElement', { value: canvas, configurable: true, writable: true });
    }

    // Runtime failure handling.
    let failing = null;
    owner.fail = (reason, detail) => {
      if (failing || owner.disposed) return failing;
      owner.dead = true; remember(reason, detail); decide('gl', reason, pick.adapter, detail);
      console.warn(`kit: WebGPU ${reason}, falling back to WebGL2.`, detail || '');
      failing = fallback(core, engine, owner, reason);
      return failing;
    };
    let late = 0;
    onErr = msg => { if (g.health === false) return; if (owner.frames <= TUNE.healthFrames + 2) owner.fail('validation', msg); else if (++late > TUNE.maxLateErrors) owner.fail('render-error', msg); };
    onLost = info => { engine.emit?.('contextlost', info); o.onContextLost?.(info); owner.fail('device-lost', info.message || info.reason); };
    const draw = engine.impl.render; let checked = g.health === false, seen = 0;
    engine.impl.render = dt => {
      if (owner.dead) return;
      try {
        if (sim === 'error' && seen === 1) throw new Error('simulated');
        draw(dt);
      } catch (e) { console.error(e); owner.fail('render-error', e.message); return; }
      seen++;
      if (sim === 'lost' && seen === 2) device.destroy();
      if (!checked && seen >= TUNE.healthFrames) { checked = true; healthCheck(owner, sim).then(bad => { if (bad) owner.fail('health', bad); }, e => owner.fail('health', e.message)); }
    };
    decide('gpu', pick.reason, pick.adapter);
    return engine;
  } catch (e) {
    const reason = e.reason || 'init-failed';
    remember(reason, e.detail || e.message); decide('gl', reason, pick.adapter, e.detail || e.message);
    try { if (owner) owner.dispose(); else device?.destroy(); } catch { /* already gone */ }
    throw e;
  }
}

// Tier for a WebGPU adapter when the caller asks for 'auto'.
export async function pickTier(adapter) {
  const dev = await import('../core/device.js'), { TIERS } = await import('../core/quality.js');
  if (adapter.software) return 'medium';
  const v = `${adapter.vendor} ${adapter.architecture} ${adapter.description}`.toLowerCase(), d = dev.readDevice();
  let t = 'high';
  if (adapter.description) t = dev.autoTier({ gpu: adapter.description, hdr: true }, d);
  else if (/intel/.test(v)) t = /hpg|xe-2|xe2|xe-3/.test(v) ? 'high' : /gen-?[0-9]\b|gen-1[01]/.test(v) ? 'low' : 'medium';
  else if (/qualcomm|arm|img|mali/.test(v)) t = 'medium';
  else if ((d.cores && d.cores <= 2) || (d.memory && d.memory <= 2)) t = 'low';
  const c = dev.readCeiling();
  return TIERS.includes(c) && TIERS.indexOf(c) < TIERS.indexOf(t) ? c : t;
}

// Renders a tiny lit scene through the real pipeline and checks the result.
async function selfTest(owner, THREE, errors, sim) {
  const e = owner.engine, scene = e.scene, cam = e.camera, fixed = e.fixedStep;
  const test = new THREE.Scene(), tc = new THREE.PerspectiveCamera(50, 1, 0.1, 50); tc.position.set(0, 1, 4); tc.lookAt(0, 0, 0);
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), e.material('standard', { color: [0.8, 0.2, 0.1] })); m.castShadow = m.receiveShadow = true; test.add(m);
  const sky = owner.sky.mesh, hadSky = !!sky.parent; if (hadSky) test.add(sky);
  const keep = { items: owner.lights.items, probes: owner.probes, volumes: owner.volumes, reflectors: owner.reflectors, giDirty: owner.giDirty, autoPending: owner.autoPending, volume: owner.volume, autoProbe: owner.autoProbe, gov: owner.gov };
  Object.assign(owner, { probes: [], volumes: [], reflectors: [], giDirty: false, autoPending: false, autoProbe: null, gov: null, testing: true }); owner.lights.items = []; owner.bindVolume(null);
  owner.lights.add({ pos: [1, 2, 3], intensity: 10, shadow: true });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), e.material('unlit', { color: [1, 1, 1] })); glow.position.set(0, 0.3, 1.2); glow.lookAt(tc.position); test.add(glow);
  e.scene = test; e.camera = tc; owner.offscreen = true;
  const dev = owner.r.backend.device; dev.pushErrorScope('validation');
  let img, err;
  try {
    owner.resize(64, 64, 1);
    if (sim === 'validation') dev.createBuffer({ size: -1 >>> 0, usage: 0 });
    owner.render(0); img = await owner.readPixels({ settle: 0 });
  } finally {
    err = await dev.popErrorScope();
    e.scene = scene; e.camera = cam; if (hadSky) scene.add(sky);
    const { items, volume, ...rest } = keep; Object.assign(owner, rest, { testing: false }); owner.lights.items = items; owner.lights.active = []; owner.bindVolume(volume);
    owner.G.shadows.assignLocals([]); owner.G.shadows.invalidate(); owner.shadowsDone = false;
    for (const x of [m, glow]) { x.geometry.dispose(); x.material.dispose(); }
    owner.frames = 0; owner.outW = 0; owner.needCut = true; owner.expo.reset(); owner.lastT = 0; owner.stat.cpuMs = 0; e.fixedStep = fixed;
    owner.outRT?.dispose(); owner.outRT = null; owner.offscreen = false;
  }
  await new Promise(r => setTimeout(r, 0));
  if (err || errors.length) throw new GpuFail('validation', (err?.message || errors[0]).slice(0, 2000));
  const i = (32 * 64 + 32) * 4, d = img.data;
  if (d[i] + d[i + 1] + d[i + 2] < 6) throw new GpuFail('health', 'self test rendered black');
}

// After the first real frames: the metered image must be finite.
async function healthCheck(owner, sim) {
  if (sim === 'health') return 'simulated';
  const d = await withTimeout(owner.frame.readMeter(), TUNE.healthTimeoutMs, 'health readback');
  let bad = 0; for (const v of d) if (!Number.isFinite(v)) bad++;
  return bad > d.length / 4 ? 'non-finite pixels' : null;
}

// Software adapters cannot reliably present a WebGPU canvas, so frames are copied into a 2D canvas.
function attachPresenter(owner, canvas, o) {
  if (o.fixedStep && !o.gpu?.present) return;
  const ctx = canvas.getContext?.('2d'); if (!ctx) return;
  let busy = false;
  owner.present = () => {
    if (busy) return; busy = true;
    const w = owner.outW, h = owner.outH;
    owner.r.readRenderTargetPixelsAsync(owner.outRT, 0, 0, w, h).then(px => {
      if (owner.disposed || owner.dead) return;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, px.byteLength), w, h), 0, 0);
    }).catch(() => {}).finally(() => { busy = false; });
  };
}

async function fallback(core, engine, owner, reason) {
  // WebGL expects its own clip convention on the shared camera.
  owner.releaseCamera();
  owner.handover = prepareHandover(owner, engine, reason);
  try { return await core.fallbackToGL(engine, reason); } finally { owner.dispose(); }
}

export async function install(engine) { return (engine.services.webgpu = { decision: lastDecision(), info: engine.impl?.gpuInfo || null }); }
