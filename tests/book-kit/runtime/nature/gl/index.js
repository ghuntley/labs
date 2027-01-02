import { createBridge } from './bridge.js';
export { createSkyView } from './sky.js';
export { terrainMaterial } from './terrain.js';
export { leafMaterial, barkMaterial, rockMaterial, impostorMaterial } from './foliage.js';
export { grassMaterial } from './grass.js';

export async function createGfx(engine, options = {}) {
  const bridge = createBridge(engine);
  if (bridge.fb && options.standalone && engine.renderer) {
    const { installStandalone } = await import('./standalone.js');
    installStandalone(engine, bridge.fb, typeof options.standalone === 'object' ? options.standalone : {});
  }
  return bridge;
}
