// Light traced ahead of time for the built sets.
// The stage creates one baker and hands it to the renderer as R.baker.
export async function createBaker(R) {
  return {
    // Called by the stage before a set is built. info: { id, opts, chapter, scene, look, game }
    async load(info) {},
    // Called by R.endSet() once the set stands and its textures are in.
    async prepare(def) {},
    // Called where the renderer would solve bounce light itself.
    // input: { def, env, interior, bounds, grid, meshes, lights, sun, opts, albedoOf, look, world }
    // Return null to keep the live solve, or { g: { lo, cell, nx, ny, nz, N }, res: { E: Float32Array(N*3), ao: Float32Array(N) }, gain, ao }.
    supply(input) { return null; },
    update(dt, g) {},
    clear() {},
    dispose() {},
  };
}
