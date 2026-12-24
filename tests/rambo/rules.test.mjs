import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cast,
  move,
  points,
  range,
  snapshot,
  tier,
  trace,
  hitTuple,
  incomingHit,
  confirmedKill,
  spawns,
  spawnPoint,
} from '../../games/rambo/js/rules.js';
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
    death: { by: 2, shot: 13, cm: 1200, w: 0, head: true },
  });
  assert.equal(state.x, -1964);
  assert.equal(state.z, 1664);
  const rules = registry.get('rambo').liveModes['yard-v2'];
  assert.ok(rules.validate(state));
  assert.ok(rules.validate({ ...state, hp: 100 }, state));
  assert.ok(Buffer.byteLength(JSON.stringify(state)) <= 256);
});

test('one distinct start per seat; late joins and respawns avoid live rivals and NPCs', () => {
  assert.equal(spawns.length, 16);
  assert.equal(new Set(spawns.slice(0, 8).map((_, i) => spawnPoint(i + 1, 0, []))).size, 8);
  assert.equal(new Set(spawns.map((_, i) => spawnPoint(i + 1, 0, []))).size, 16);
  const threats = [
    { x: 0, z: 12 },
    { x: -17, z: 2 },
  ];
  for (const seat of [1, 9, 17]) assert.notEqual(spawnPoint(seat, 0, threats), spawns[0]);
  const nearest = ([x, z]) => Math.min(...threats.map(t => range({ x, z }, t)));
  assert.equal(nearest(spawnPoint(1, 1, threats)), Math.max(...spawns.map(nearest)));
});

test('shotgun carries each rival once, with life, damage cap, head and exact gore range', () => {
  const close = hitTuple({ id: 2, state: { d: 3 } }, { distance: 5.99, damage: 212, head: true });
  const mid = hitTuple({ id: 7, state: { d: 0 } }, { distance: 6, damage: 23, head: false });
  const event = { shot: 42, w: 1, hits: [close, mid] };
  assert.ok(registry.get('rambo').liveModes['yard-v2'].validateEvent(event));
  assert.equal(incomingHit(event, 1, 2, 4), null); // respawn
  assert.equal(incomingHit(event, 1, 8, 0), null); // new arrival
  const fatal = incomingHit(event, 1, 2, 3);
  assert.equal(fatal.damage, 100);
  assert.deepEqual(fatal.death, { by: 1, shot: 42, cm: 599, head: true, w: 1 });
  assert.equal(tier(fatal.death.cm / 100), 2);
  assert.equal(tier(incomingHit(event, 1, 7, 0).death.cm / 100), 1);
});

test('credit requires this shooter, the exact shot and victim life; never a nearby NPC or third-party kill', () => {
  const death = { by: 4, shot: 9, head: false, cm: 1360, w: 0 };
  const shots = [{ shot: 8 }, { ...death, targetLife: 2 }, { shot: 10 }];
  assert.equal(confirmedKill({ death, d: 3 }, 4, shots), shots[1]);
  assert.equal(confirmedKill({ death, d: 4 }, 4, shots), undefined);
  for (const patch of [{ by: 0, shot: 0 }, { by: 3 }, { shot: 7 }, { cm: 30 }, { head: true }]) {
    assert.equal(confirmedKill({ death: { ...death, ...patch }, d: 3 }, 4, shots), undefined);
  }
});
