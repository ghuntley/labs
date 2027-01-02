// Headless stand-in for the renderer, enough to drive every fx code path in node.
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { createFx } from '../../../games/the-matrix/fx/index.js';
import { World } from '../../../games/the-matrix/core/world.js';

export const DEF = { id: 'test', look: 'lobby', bounds: [-30, -5, -30, 30, 20, 30], floor: 0, floorMat: 'concrete', env: { wind: [1, 0, 0.5] },
  colliders: [{ box: [0, 2, -4, 10, 4, 0.4], mat: 'stone' }, { cyl: [3, 0, 0, 0.5, 4], mat: 'concrete' }, { box: [-3, 1, 0, 0.1, 2, 2], mat: 'glass' }] };

export async function makeFx(o = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 500);
  camera.position.set(0, 1.6, 5); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x202020, 1), new THREE.DirectionalLight(0xffffff, 2));
  const flashes = [];
  const R = { THREE, renderer: null, scene, camera, tier: 'high', q: { particles: 1, debris: 1, cloth: 1, detail: 3, shadows: 0, ...(o.q || {}) }, settings: { shake: 1, flash: 1, motion: 1, ...(o.settings || {}) },
    flashLight: (...a) => flashes.push(a), material: () => new THREE.MeshStandardMaterial() };
  const fx = await createFx(R); fx.ctx.strict = true;
  const world = new World(o.def || DEF); fx.setWorld(world, o.def || DEF);
  const run = (sec, dt = 1 / 60, scale = 1) => { for (let t = 0; t < sec - 1e-9; t += dt) fx.update(dt * scale, dt, camera); };
  run(1 / 60);
  return { fx, R, run, world, flashes, THREE, camera };
}
