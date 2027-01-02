// gl backend of the kit engine. See README.md.
import * as THREE from '../three.gl.js';
import { Engine, registerMaterial, hasMaterial } from '../core/engine.js';
import { normalizeTier } from '../core/quality.js';
import { probeGpu, readDevice, autoTier, fitDevice, readCeiling } from '../core/device.js';
import { createBackend } from './gl/backend.js';
import { litWith, fogWith, toColor, makeStandard } from './gl/lighting.js';

export { LOOKS, ENVIRONMENTS, SKIES } from '../core/descriptors.js';
export { TUNE, FEATURES } from './tuning.js';

function unlit(p, engine, emissive) {
  const c = toColor(p.emissive ?? p.color ?? [1, 1, 1]), k = emissive ? p.intensity ?? p.emissiveIntensity ?? 4 : p.intensity ?? 1;
  const m = new THREE.MeshBasicMaterial({ map: p.map || null, transparent: !!p.transparent || (p.opacity ?? 1) < 1, opacity: p.opacity ?? 1, side: p.side ?? (p.double ? THREE.DoubleSide : THREE.FrontSide),
    vertexColors: !!p.vertexColors, fog: p.fog ?? true, toneMapped: p.toneMapped ?? true, depthWrite: p.depthWrite ?? true, alphaTest: p.alphaTest || 0 });
  if (p.blending !== undefined) m.blending = p.blending;
  const base = c.clone(); let gain = k; m.color.copy(base).multiplyScalar(gain);
  if (emissive) m.userData.emit = [base.r * k * 0.5, base.g * k * 0.5, base.b * k * 0.5];
  const ctx = engine.impl?.kitContext; if (ctx) fogWith(ctx, m);
  const kit = { set(n, v) { if (n === 'color' || n === 'emissive') base.copy(toColor(v)); else if (n === 'intensity' || n === 'emissiveIntensity') gain = v; else if (n in m) m[n] = v; m.color.copy(base).multiplyScalar(gain); return kit; },
    get: n => (n === 'intensity' ? gain : m[n]), setLight() { return kit; }, setBake() { return kit; } };
  Object.defineProperty(m.userData, 'kit', { value: kit, enumerable: false, configurable: true });
  return m;
}
export function registerDefaults() {
  registerMaterial('gl', 'standard', (p, e) => (e.impl?.kitContext ? litWith(e.impl.kitContext, p) : makeStandard(p)));
  if (!hasMaterial('gl', 'unlit')) registerMaterial('gl', 'unlit', (p, e) => unlit(p, e, false));
  if (!hasMaterial('gl', 'emissive')) registerMaterial('gl', 'emissive', (p, e) => unlit(p, e, true));
}
registerDefaults();

function capsOf(renderer, o) {
  const caps = probeGpu(renderer.getContext(), { nohdr: o.hdr === false });
  const dev = fitDevice(readDevice(), caps);
  return { ...caps, device: dev, handheld: o.handheld ?? dev.mobile };
}

// Synchronous constructor for hosts that cannot await. Always uses WebGL2.
export function createEngineSync(o = {}) {
  const renderer = o.renderer || new THREE.WebGLRenderer({ canvas: o.canvas, antialias: o.antialias ?? false, alpha: !!o.alpha, stencil: false, depth: true,
    powerPreference: o.powerPreference || 'high-performance', preserveDrawingBuffer: o.preserveDrawingBuffer ?? !!o.fixedStep });
  const caps = capsOf(renderer, o), named = normalizeTier(o.tier);
  const tier = named || autoTier(caps, caps.device, o.fixedStep ? null : readCeiling());
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = false; renderer.shadowMap.type = THREE.PCFShadowMap;
  const opts = { ...o, tier, autoTier: !named, canvas: renderer.domElement };
  const engine = new Engine({ ...opts, backend: 'gl', renderer });
  engine.impl = createBackend(engine, opts, caps, { lighting: 'kit', post: true, embedded: false });
  engine.services.render = engine.impl;
  const c = renderer.domElement;
  engine.resize(o.width || c.clientWidth || c.width || 1280, o.height || c.clientHeight || c.height || 720, o.dpr || 1);
  return engine;
}
export const create = async o => createEngineSync(o);
export { createEngineSync as createSync };

// Embeds kit modules in a host's WebGLRenderer.
export function attachSync(o) {
  const caps = capsOf(o.renderer, o), tier = normalizeTier(o.tier) || autoTier(caps, caps.device);
  const engine = new Engine({ ...o, tier, backend: 'gl', embedded: true });
  const lighting = o.lighting === 'kit' || o.lighting === true ? 'kit' : 'host';
  engine.impl = createBackend(engine, { ...o, tier }, caps, { lighting, post: !!o.post, embedded: true });
  engine.services.render = engine.impl;
  const s = o.renderer.getSize(new THREE.Vector2());
  engine.width = s.x; engine.height = s.y; engine.dpr = o.renderer.getPixelRatio();
  engine.impl.resize(s.x, s.y, engine.dpr);
  return engine;
}
export const attach = async o => attachSync(o);
export async function install(engine) { return (engine.services.render = engine.impl); }
