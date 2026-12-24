import test from 'node:test';
import assert from 'node:assert/strict';
import { cast, move, points, range, snapshot, tier, trace } from '../../games/rambo/js/rules.js';
import { registry } from '../../services/realtime/registry.mjs';

const north = { x: 0, y: 0, z: -1 };
const wall = { x: 0, z: -5, w: 4, d: 1, h: 3, bottom: 0 };
const origin = { x: 0, y: 1.45, z: 0 };

test('unrounded distances use the close and medium thresholds, with additive bonuses', () => {
  assert.equal(range({ x: 1, z: 4 }, { x: 4, z: 8 }), 5);
  assert.deepEqual([5.999, 6, 12, 12.001].map(tier), [2, 1, 1, 0]);
  assert.equal(points(13, false, false), 100);
  assert.equal(points(7, true, false), 200);
  assert.equal(points(2, true, true), 450);
});

test('camera sweep stops before surfaces, bullets see over low cover, movement slides', () => {
  assert.equal(trace([wall], origin, north).t, 4.5);
  assert.equal(trace([wall], origin, north, 10, 0.2).t, 4.3);
  assert.equal(trace([{ ...wall, h: 1 }], origin, north, 10).t, 10);
  const p = { x: 0, z: -4 };
  move(p, 0.3, -0.4, [wall], 0.4);
  assert.deepEqual(p, { x: 0.3, z: -4.1 });
  move(p, 100, 100, [], 0.4);
  assert.deepEqual(p, { x: 19.6, z: 16.6 });
});

test('reticle picks nearest living target, respects both camera and muzzle occlusion', () => {
  const near = { hp: 50, x: 0, z: -3 },
    far = { hp: 50, x: 0, z: -7 };
  assert.equal(cast([wall], origin, north, origin, [far, near], 0).actor, near);
  near.hp = 0;
  assert.equal(cast([wall], origin, north, origin, [near, far], 0).obstacle, wall);
  const high = { ...origin, y: 1.81 };
  assert.equal(cast([], high, north, origin, [far], 0).head, true);
  const slit = { ...wall, z: -1, x: 0.8, w: 0.75 };
  assert.equal(cast([slit], origin, north, { ...origin, x: 1 }, [far], 0).obstacle, slit);
});

test('real wire encoder wraps yaw and stays inside registry bounds', () => {
  const state = snapshot({
    x: -19.64,
    z: 16.64,
    yaw: Math.PI * 5,
    w: 1,
    hp: 0,
    k: 2,
    d: 1,
    score: 400,
    f: 10,
    p: 1,
    hs: 1,
    ht: 'b'.repeat(32),
    hd: 100,
    hr: 120,
  });
  assert.equal(state.x, -1964);
  assert.equal(state.z, 1664);
  assert.ok(registry.get('rambo').modes['deathmatch-v1'].validate(state));
  assert.ok(Buffer.byteLength(JSON.stringify(state)) <= 256);
});
