import test from 'node:test';
import assert from 'node:assert/strict';
import { floorY, move, places, roomAt, route, stride, tuning } from '../../srv/house/walk.js';

const start = place => ({ x: place.x, z: place.z, storey: Number(place.level === 1) });

test('walking and fast diagonals accelerate and stop consistently at 30, 60 and 144 Hz', () => {
  for (const fps of [30, 60, 144]) for (const fast of [false, true]) {
    const v = { right: 0, forward: 0 };
    const speed = fast ? tuning.briskMps : tuning.walkMps;
    let distance = 0;
    for (let i = 0; i < 2 * fps; i++) {
      const held = i < fps ? 1 : 0;
      const d = stride(v, held, held, fast, 1 / fps);
      assert.equal(d.forward, d.right);
      distance += Math.hypot(d.right, d.forward);
      if (!i) assert.ok(d.forward > 0 && Math.hypot(v.right, v.forward) < speed);
      if (i === fps - 1) assert.ok(Math.abs(Math.hypot(v.right, v.forward) - speed) < 1e-9);
      if (i + 1 >= fps * (1 + tuning.brakeSeconds)) assert.equal(v.forward, 0);
    }
    const expected = speed * (1 - tuning.accelerateSeconds / 2 + tuning.brakeSeconds / 2);
    assert.ok(Math.abs(distance - expected) < 1e-9);
  }
});

test('release and reversal brake faster than starting, without lingering motion', () => {
  const v = { right: 0, forward: 0 };
  const { walkMps, accelerateSeconds, brakeSeconds, reverseSeconds } = tuning;
  stride(v, 0, 1, false, accelerateSeconds - .001);
  assert.ok(v.forward < walkMps);
  stride(v, 0, 1, false, .002);
  assert.equal(v.forward, walkMps);
  stride(v, 0, 0, false, brakeSeconds - .001);
  assert.ok(v.forward > 0);
  stride(v, 0, 0, false, .002);
  assert.equal(stride(v, 0, 0, false, 1).forward, 0);
  stride(v, 0, 1, false, accelerateSeconds);
  stride(v, 0, -1, false, reverseSeconds - .001);
  assert.ok(v.forward > 0);
  stride(v, 0, -1, false, .002);
  assert.ok(v.forward < 0);
});

test('every place starts in its named room and clear of obstacles', () => {
  for (const place of places) {
    const p = start(place);
    assert.equal(roomAt(p.x, p.z, p.storey), place);
    move(p, .001, 0);
    assert.ok(Math.abs(p.x - place.x - .001) < 1e-6 && p.z === place.z, place.name);
  }
});

test('both stair flights connect in both directions without an abrupt height change', () => {
  for (const [x, bottom, top] of [[9.53, -.4, 5.2], [-.6, 5.28, .52]]) {
    const p = { x, z: bottom, storey: 0 };
    for (const dir of [1, -1]) {
      for (let i = 0; i < 100; i++) {
        const y = floorY(x, p.z, p.storey);
        move(p, 0, (top - bottom) * dir / 100);
        const dy = (floorY(x, p.z, p.storey) - y) * dir;
        assert.ok(dy >= 0 && dy < .19);
      }
      assert.equal(p.storey, Number(dir > 0));
      assert.ok(Math.abs(p.z - (dir > 0 ? top : bottom)) < .001);
    }
  }
});

test('fast steps slide along a wall instead of crossing it', () => {
  const p = { x: -18, z: 0, storey: 0 };
  move(p, -5, 3);
  assert.ok(p.x > -19.86 && p.x < -19.6);
  assert.ok(Math.abs(p.z - 3) < .001);
});

test('routes through doorways and around furniture reach the selected point', () => {
  const byName = name => places.find(p => p.name === name);
  for (const [from, to] of [
    ['Living', 'Multipurpose'], ['Living', 'Kitchen'], ['Living', 'Porch'],
    ['Hallway', 'Guest room'], ['Hallway', 'Bath'], ['Hallway', 'Main bedroom'],
    ['Hallway', 'Workshop'], ['Hallway', 'Pantry'], ['Main bedroom', 'Ensuite'],
    ['Workshop', 'Laundry'], ['Workshop', 'Utility'], ['Workshop', 'WC'],
    ['Office', 'Gym'], ['Office', 'Media room'],
  ]) {
    const p = start(byName(from));
    const target = byName(to);
    for (const end of route(p, target)) move(p, end.x - p.x, end.z - p.z);
    assert.ok(Math.hypot(p.x - target.x, p.z - target.z) < .03, `${from} → ${to}`);
  }
});
