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
