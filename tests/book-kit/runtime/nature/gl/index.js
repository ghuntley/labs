import { createBridge } from './bridge.js';
export { createSkyView } from './sky.js';
export { terrainMaterial } from './terrain.js';
export { leafMaterial, barkMaterial, rockMaterial, impostorMaterial } from './foliage.js';
export { grassMaterial } from './grass.js';
export { waterMaterial, underwaterMesh } from './water.js';

export const createGfx = engine => createBridge(engine);
