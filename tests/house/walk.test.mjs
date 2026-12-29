import test from 'node:test';
import assert from 'node:assert/strict';
import { floorY, move, places, roomAt, route } from '../../srv/house/walk.js';

const start = place => ({ x: place.x, z: place.z, storey: Number(place.level === 1) });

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
