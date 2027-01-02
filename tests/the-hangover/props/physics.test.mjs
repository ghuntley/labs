// node --test tests/the-hangover/props/physics.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../games/the-hangover/vendor/three.js';
import { Physics } from '../../../games/the-hangover/js/props/physics.js';
import { World } from '../../../games/the-hangover/js/core/world.js';

function stage(solids = []) {
  const R = { scene: new T.Scene(), q: { detail: 2 } }, P = new Physics(R), g = { world: new World({ solids }), actors: new Map(), things: new Map() };
  P.setPlace({}, g);
  const add = (geo, p, o = {}) => { const m = new T.Mesh(geo); m.position.set(...p); R.scene.add(m); return P.add(m, o); };
  const run = s => { for (let i = 0; i < s * 30; i++) P.update(1 / 30); };
  return { R, P, g, add, run };
}

test('a dropped box comes to rest on the floor', () => {
  const { add, run } = stage();
  const b = add(new T.BoxGeometry(0.4, 0.2, 0.3), [0, 2, 0], { vel: [2, 1, 0], spin: [4, 2, 1] });
  run(5); assert.ok(b.asleep); assert.ok(b.pos.y > 0.08 && b.pos.y < 0.22, `rests at ${b.pos.y}`);
});
test('things land on tables and stop at walls', () => {
  const { add, run } = stage([{ box: [0, 0.4, 0, 1, 0.8, 1] }, { box: [5, 1, 0, 0.2, 2, 6] }]);
  const a = add(new T.BoxGeometry(0.2, 0.2, 0.2), [0, 2, 0]);
  const b = add(new T.SphereGeometry(0.1), [3, 0.5, 0], { shape: 'ball', vel: [8, 0, 0] });
  run(3); assert.ok(Math.abs(a.pos.y - 0.9) < 0.03, `on table at ${a.pos.y}`); assert.ok(b.pos.x < 4.95, `past wall at ${b.pos.x}`);
});
test('a bottle tips over and rolls', () => {
  const { add, run } = stage();
  const b = add(new T.CylinderGeometry(0.04, 0.04, 0.3), [0, 0.16, 0], { shape: 'cyl', sleep: true });
  run(0.5); assert.ok(b.asleep);
  b.push([2, 0, 0], [0, 0.3, 0]); run(6);
  assert.ok(b.pos.y < 0.08, `lying at ${b.pos.y}`); assert.ok(b.pos.x > 0.2);
});
test('walkers knock things over, hard falls break them, and clearing tidies up', () => {
  const { P, g, add, run } = stage();
  const k = add(new T.BoxGeometry(0.3, 0.6, 0.3), [0, 0.3, 0], { sleep: true, knock: true, restore: true });
  g.actors.set('a', { visible: true, pos: [-0.3, 0, 0], speed: 3, radius: 0.3, height: 1.8 });
  run(0.2); assert.ok(!k.asleep); g.actors.clear();
  let broke = 0; add(new T.BoxGeometry(0.1, 0.1, 0.1), [3, 3, 0], { breakAt: 4, onBreak: () => broke++ });
  run(2); assert.equal(broke, 1);
  P.clear(); assert.equal(P.bodies.length, 0); assert.equal(k.obj.position.x, 0);
});
