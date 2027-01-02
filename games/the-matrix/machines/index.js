// Shared machines and vehicles. See README.md.
//
// models: name -> async () => (V, params) => Object3D. An entry replaces the act's model of that name;
// returning null or throwing falls back to it.
export const models = {
  sentinel: () => import('./sentinel.js').then(m => m.sentinel),
  neb: () => import('./neb.js').then(m => m.neb),
  swarm: () => import('./swarm.js').then(m => m.swarmModel),
};
// createMachines(V) -> hooks, all optional: preload(chapter, sets), apply(ctx, S) -> {update, dispose},
// event(e, g), update(dt, rdt, g), clear(), trim(), settle().
export async function createMachines(V) {
  const sys = await import('./system.js');
  return sys.create(V);
}
