// Draws a City.
import * as THREE from '../vendor/three.js';
import { useTextures, releaseTextures } from './textures.js';
import { signAtlas } from './signs.js';
import { cityUniforms, refreshUniforms } from './material.js';
import { Buildings } from './buildings.js';
import { TUNE } from './tuning.js';

export async function createCityView(R, city, o = {}) {
  const T = await useTextures(R), signs = signAtlas(T, R.q.level);
  const root = new THREE.Group(); root.name = 'city';
  (o.parent || R.world).add(root);
  const U = cityUniforms(R), S = { time: 0, day: 0, wet: TUNE.wetDefault, ground: city.ground || 0 };
  refreshUniforms(R, U, S);
  const bld = new Buildings(R, city, root, T, U, signs, o);
  const view = {
    root, bld, S,
    update(dt = 0, camera = R.camera) { S.time += dt; refreshUniforms(R, U, S); bld.update(dt, camera); },
    set(p) { if (p.daylight !== undefined) S.day = +p.daylight; },
    dispose() { bld.dispose(); root.removeFromParent(); releaseTextures(R); },
  };
  view.update(0, R.camera);
  return view;
}
export async function vehicle(R, kind = 'sedan') {
  const g = new R.THREE.Group(), size = { bus: [2.5, 3, 10], train: [3, 3.6, 16], boat: [1.4, 0.6, 3.6], ferry: [10, 8, 40] }[kind] || [1.9, 1.6, 4.8];
  const m = R.box(...size, R.material('painted', { color: kind === 'cab' ? 0xc8a020 : 0x202428 })); m.position.y = size[1] / 2; g.add(m);
  g.userData.seats = [[0.4, 0.5, 0.2], [-0.4, 0.5, 0.2], [0.4, 0.5, -0.8], [-0.4, 0.5, -0.8]];
  g.userData.update = () => {};
  return g;
}
export async function streetProp(R, kind) { return R.box(0.3, kind === 'lamp' ? 4.5 : 1, 0.3, 'iron').translateY(kind === 'lamp' ? 2.25 : 0.5); }
export async function createVista(R, kind, o = {}) { const root = new R.THREE.Group(); (o.parent || R.world).add(root); return { root, set() {}, update() {}, dispose() { root.removeFromParent(); } }; }
