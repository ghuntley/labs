// Ships, vehicles, grunts, the hull of Theseus and open space.
// Owned by `craft`. See tests/blindsight/CONTRACT.md.
import { addSystem } from '../core/hub.js';
import { CT } from './tuning.js';
import { buildEarth } from './earth.js';

export async function install(hub, reg) {
  // Extras are built synchronously; those that load their own content finish before the scene is shown.
  const later = [];
  const extra = (k, f) => { reg.extras[k] = { owner: 'craft', needs: () => ({}), build: (S, e, ctx) => { later.push(Promise.resolve(f(S, e, ctx))); } }; };
  extra('planet', buildEarth);
  addSystem({
    async built() { const jobs = later.splice(0); await Promise.all(jobs); },
    beforeRender() { const s = hub.R.sky; if (s.space && s.mat !== s.legacy) s.space.sync(); },
  });
  return { tune: CT };
}
