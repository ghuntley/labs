import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import arena, { STANDS, seats, inStand, EDGE, MODEL, MODEL_LO, COVER } from '../../../games/shrek-the-third/play/arena.js';
import { Collide } from '../../../games/shrek-the-third/core/collide.js';

test('the stands match the Blender build and seat the crowd', () => {
  const src = readFileSync(new URL('./build.py', import.meta.url), 'utf8');
  assert.match(src, /EDGE, R0, ROWS, STEP, RISE, BASE, HALF = 22\.5, 26\.0, 5, 1\.05, 0\.5, 0\.9, 0\.36/);
  assert.equal(EDGE, 22.5);
  for (const f of [MODEL, MODEL_LO]) assert.ok(existsSync(new URL('../../../games/shrek-the-third/' + f, import.meta.url)));
  for (const s of STANDS) { const L = seats(s); assert.ok(L.length > 20); for (const [x, , z] of L) assert.ok(inStand(x, z)); }
});
test('the fighting floor stays clear and the camera stays out of the stands', () => {
  const w = new Collide(arena);
  for (const m of Object.values(arena.marks)) assert.ok(w.clear([m[0], 1.5, m[2]], [m[0], 6, m[2]], 'cam'));
  assert.ok(w.clear([0, 3, 0], [0, 4, -30], 'cam'));
  const s = STANDS[0]; assert.ok(!w.clear([0, 3, 0], [Math.sin(s.a) * 30, 3, Math.cos(s.a) * 30], 'cam'));
  assert.equal(COVER.length, 4);
});

test('course furniture is chosen to suit the course and stops before a lap repeats', async () => {
  const { themeOf, COURSE_MODEL } = await import('../../../games/shrek-the-third/play/course.js');
  const { track, reachOf } = await import('../../../games/shrek-the-third/play/games.js');
  assert.equal(themeOf({ course: 'fly', W: 10, obstacle: 'balloons' }), 'sky');
  assert.equal(themeOf({ course: 'ride', W: 3, obstacle: 'c-rock' }), 'wild');
  assert.equal(themeOf({ course: 'ride', W: 3, obstacle: 'haybale' }), 'lists');
  assert.equal(themeOf({ course: 'ride', W: 1.3, obstacle: 'barrel' }), 'bare');
  assert.equal(themeOf({ course: 'ride', W: 3, obstacle: 'barrel', theme: 'wild' }), 'wild');
  const b = readFileSync(new URL('../../../games/shrek-the-third/' + COURSE_MODEL, import.meta.url)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  for (const n of ['post', 'waymark', 'ring', 'wreath', 'hoop', 'hurdle']) assert.ok(j.nodes.some(x => x.name === n), n);
  assert.equal(reachOf(track([[0, 0, 0], [0, 0, 100], [0, 0, 200]]), 10), Infinity);
  const lap = track(Array.from({ length: 25 }, (_, i) => [Math.sin(i / 12 * 6.283) * 17, 0, Math.cos(i / 12 * 6.283) * 17]));
  assert.ok(reachOf(lap, 10) < 107 && reachOf(lap, 10) > 40);
});
