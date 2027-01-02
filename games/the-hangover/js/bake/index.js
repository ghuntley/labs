// Light traced offline for each place and applied through R.extend. See README.md.
export async function createBake(R) {
  return {
    // True while baked light is in use for the current place.
    active: false,
    // Called once a place is built, before R.end lights it.
    async prepare(def, root, g) {},
    trim() {},
  };
}
