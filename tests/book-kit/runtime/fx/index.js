// fx: visual effects for the book kit. See README.md.
import { FX, warn } from './system.js';
export { CATALOG } from './catalog.js';
export { TUNE, TIER } from './tuning.js';
export { FX };

async function backendFor(fx) {
  const engine = fx.engine;
  if (!engine.renderer || fx.o.headless) return null;
  if (engine.backend !== 'gpu') return (await import('./gl/index.js')).create(fx);
  let b = null;
  try { b = (await import('./gpu/index.js')).create(fx); } catch { /* reported below */ }
  if (!b) warn('the gpu backend for fx is not installed; effects run without drawing');
  return b;
}

export async function install(engine, options = {}) {
  if (engine.services.fx) return engine.services.fx;
  const fx = new FX(engine, options);
  fx.makeBackend = () => backendFor(fx);
  fx.backend = await fx.makeBackend();
  engine.services.fx = fx;
  // With `manual: true` the host calls fx.update(dt) itself.
  fx.system = options.manual ? { beforeRender: () => fx.beforeRender(), setTier: q => fx.setTier(q), rebuild: (n, o) => fx.rebuild(n, o), dispose: () => fx.dispose() } : fx;
  engine.add(fx.system);
  fx.light.ensurePool();
  if (fx.backend) await fx.load(options.load || []);
  return fx;
}
