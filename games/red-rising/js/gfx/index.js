// Chooses what draws this game. The view imports its rendering from here alone.
import './legacy.js';
import { select, backend, prepare } from './seam.js';
import { provideMaterials, legacyMaterial } from './materials.js';

export * from './seam.js';

// ?backend=<name> picks a registered backend. Resolves once that backend can build its renderer.
export async function boot(canvas, level, opts = {}) {
  select(new URLSearchParams(location.search).get('backend') || 'legacy');
  const get = backend().materials.get;
  provideMaterials(get === legacyMaterial ? null : get);
  await prepare(canvas, level, opts);
}
