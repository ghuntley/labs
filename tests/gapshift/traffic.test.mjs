import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../../games/skyspine/vendor/three.module.min.js';
import { block, door, LANE, OPEN, truckX } from '../../games/gapshift/js/course.js';
import { traffic } from '../../games/gapshift/js/traffic.js';

test('title, approach and successive crossings reuse exactly two opposed semi rigs, including hidden nodes', () => {
  // Only the decals need a canvas; use the real Three scene and vehicle meshes.
  const ctx = { fillText() {}, fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }) };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const scene = new Scene();
  let update;
  try { update = traffic(scene); } finally { delete globalThis.document; }
  const semis = () => scene.getObjectsByProperty('name', 'semi');
  const rigs = semis();
  assert.equal(rigs.length, 2);
  for (const id of [0, 1, 2, 3, 0]) for (const g of block(id).gates) {
    for (const [d, dt, title] of [[24, -13.61 / g.speed, true], [112, -4], [20, -1], [0, 0], [-12, 1]]) {
      const clock = g.offset + dt;
      update({ gate:g, s:g.s - d, carX:-2 }, clock, title);
      const pair = semis();
      assert.equal(pair.length, 2);
      for (const [i, lane] of [-1, 1].entries()) {
        const truck = pair[i], dir = lane * g.direction, x = truckX(g, clock, lane);
        assert.equal(truck, rigs[i]);
        assert.ok(truck.visible);
        assert.equal(truck.position.x, x);
        assert.equal(truck.position.z, -d - lane * LANE);
        assert.equal(Math.cos(truck.rotation.y), dir);
        for (const side of [-1, 1]) {
          const panel = truck.getObjectByName(`door${side}`);
          assert.equal(panel.position.x, door(g, x, dir, side));
          assert.equal(panel.scale.x, OPEN / 2 - side * panel.position.x);
        }
      }
    }
  }
});
