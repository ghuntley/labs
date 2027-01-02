// Backdrops and set pieces: the far skyline, the city adrift in space, the Strangers' table model.
import { createSkyline } from './skyline.js';
import { createOrbit, ORBIT_RADIUS } from './orbit.js';
import { lookState } from './host.js';

export const VISTAS = ['skyline', 'orbit', 'model'];
export { ORBIT_RADIUS };

export async function createVista(R, kind = 'skyline', o = {}) {
  if (kind === 'orbit' || kind === 'space') return createOrbit(R, o);
  if (kind === 'model' || kind === 'table') return (await import('./tablemodel.js')).createTableModel(R, o);
  const sky = createSkyline(R, o);
  (o.parent || R.world).add(sky.root);
  let fixed = o.daylight !== undefined; if (fixed) sky.set({ daylight: o.daylight });
  const api = {
    root: sky.root, kind: 'skyline', state: sky.state,
    set(p = {}) { if (p.daylight !== undefined) fixed = true; sky.set(p.dawn !== undefined && p.daylight === undefined ? { ...p, daylight: p.dawn } : p); if (p.dawn !== undefined) fixed = true; return api; },
    update(dt = 0, camera = R.camera) { if (!fixed) { const L = lookState(R); if (L) sky.set({ daylight: 1 - L.night }); } sky.update(dt, camera); },
    dispose() { sky.dispose(); },
  };
  if (o.init) api.set(o.init);
  api.update(0);
  return api;
}
