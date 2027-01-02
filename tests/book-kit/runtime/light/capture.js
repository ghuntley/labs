// Exports a host scene for the baker. Stub.
export async function captureScene(root, o = {}) {
  return { desc: { kind: 'light-scene', v: 1, id: o.id || 'capture', mode: 'relight', meshes: [], lights: o.lights || [] }, bytes: new Uint8Array(0), report: { taken: 0, skipped: [] } };
}
