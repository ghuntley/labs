// fx: visual effects for the book kit. See README.md.
import { FX, warn } from './system.js';
export { CATALOG } from './catalog.js';
export { TUNE, TIER } from './tuning.js';
export { FX };

export async function install(engine, options = {}) {
  if (engine.services.fx) return engine.services.fx;
  const fx = new FX(engine, options);
  if (engine.renderer && !options.headless) {
    if (engine.backend === 'gpu') {
      try { fx.backend = (await import('./gpu/index.js')).create(fx); } catch { warn('the gpu backend for fx is not installed; effects run without drawing'); }
    } else fx.backend = (await import('./gl/index.js')).create(fx);
  }
  engine.services.fx = fx;
  // With `manual: true` the host calls fx.update(dt) itself.
  fx.system = options.manual ? { beforeRender: () => fx.beforeRender(), setTier: q => fx.setTier(q), dispose: () => fx.dispose() } : fx;
  engine.add(fx.system);
  fx.light.ensurePool();
  if (fx.backend) await fx.load(options.load || []);
  return fx;
}
