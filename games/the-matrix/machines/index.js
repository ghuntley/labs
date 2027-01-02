// Shared machines and vehicles. See README.md.
//
// models: name -> async () => (V, params) => Object3D. An entry replaces the act's model of that name;
// returning null or throwing falls back to it.
export const models = {};
// createMachines(V) -> hooks, all optional: preload(chapter, sets), apply(ctx, S) -> {update, dispose},
// event(e, g), update(dt, rdt, g), clear(), trim(), settle().
export async function createMachines() { return {}; }
