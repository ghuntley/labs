// The office rig seen from the helicopter and the exposure of the lift shaft, run through the renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { createLights, fxShareOf } from '../../../games/the-matrix/gfx/lights.js';
import { createGlobals } from '../../../games/the-matrix/gfx/hook.js';
import { qualityFor } from '../../../games/the-matrix/gfx/tiers.js';
import { resolveLook, merge } from '../../../games/the-matrix/gfx/looks.js';
import { AIR_OFFICE, officePlace, rigLevels } from '../../../games/the-matrix/acts/rescue/rigs.js';
import { OFFICE as O } from '../../../games/the-matrix/acts/rescue/layout.js';
import { AIR_ENV, GUN_LOOK, GUN_DONE } from '../../../games/the-matrix/acts/rescue/looks.js';
import air from '../../../games/the-matrix/acts/rescue/sets/gov-air.js';
import shaft from '../../../games/the-matrix/acts/rescue/sets/gov-shaft.js';

const CAMS = { out: [[0, 1.5, -16], [0, 1.2, 0]], in: [[0, 1.6, 2], [0, 1.2, -6]], corr: [[6, 1.6, 0], [6, 1.4, 10]] };

test('cameras are placed outside, in the office or in the corridor', () => {
  for (const [place, [pos]] of Object.entries(CAMS)) assert.equal(officePlace(O, ...pos), place);
  assert.equal(officePlace(O, 0, 20, 0), 'out');
  assert.equal(officePlace(O, 0, 1.5, O.bay.z - 1), 'out');
});

test('every light of the office rig keeps its full range on phones', () => {
  for (const tier of ['low', 'medium']) for (const [place, [pos, look]] of Object.entries(CAMS)) {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 3000);
    camera.position.fromArray(pos); camera.lookAt(...look); camera.updateMatrixWorld();
    const q = qualityFor(tier), L = createLights({ scene, q, settings: {} }, createGlobals()), k = rigLevels(AIR_OFFICE, place, q.perCell);
    scene.add(L.group);
    let lit = 0;
    for (const [name, [d]] of Object.entries(AIR_OFFICE)) {
      const l = L.add({ name, ...d }); l.intensity = d.intensity * k[name];
      if (k[name] > 0) lit++;
      assert.equal(fxShareOf(l), 0, `${name} stays out of the estimate for effects`);
    }
    L.update(camera, 0.016, 0, new Map());
    assert.equal(L.active.length, lit);
    assert.equal(L.cut, 0, `${tier} ${place}: ranges are trimmed`);
    for (const i of L.active) assert.equal(i.r, i.r0, `${tier} ${place}: ${i.l.name}`);
    assert.ok(L.active.some(i => i.l.only === 'chars'), `${place} lights the characters`);
  }
});

test('the look after the minigun is the one before it', () => {
  const before = resolveLook(air.look, AIR_ENV), after = resolveLook(air.look, AIR_ENV, merge(merge({}, GUN_LOOK), GUN_DONE));
  assert.deepEqual({ ...after, charLimit: after.charLimit ?? 1 }, { ...before, charLimit: before.charLimit ?? 1 });
});

test('the lift shaft is exposed darker than the lobby it shares a look with', () => {
  const hall = resolveLook(shaft.look), own = resolveLook(shaft.look, shaft.env);
  assert.ok(own.key <= hall.key * 0.6);
  assert.ok(own.ev[1] < hall.ev[1]);
  assert.ok(own.gi < 1);
});
