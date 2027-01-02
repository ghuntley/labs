// Extra building and dressing for outdoor places. See sets.js.
// The builders load only when an outdoor place is first visited; the lowest tier keeps the plain ones in world.js.
const lazy = (file, name, skip) => async (W, L, R, B, K, was) => {
  if (!W.q.detail || skip?.(W, L)) return was();
  const [{ Out }, M] = await Promise.all([import('./out-kit.js'), file()]);
  const O = new Out(W, L, R, B, K); await M[name](O, was); O.done();
};
const camp = () => import('./out-camp.js');

export const SETS = {};
export const BUILD = {
  warcamp: lazy(camp, 'warcamp'),
  plains: lazy(() => import('./out-plains.js'), 'plains', (W, L) => L.seed === 99),
  wilds: lazy(() => import('./out-wild.js'), 'wilds'),
  chasm: lazy(() => import('./out-wild.js'), 'chasm'),
  village: lazy(() => import('./out-wild.js'), 'village'),
  battlefield: lazy(() => import('./out-war.js'), 'battlefield'),
};
