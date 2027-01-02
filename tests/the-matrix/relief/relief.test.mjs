// node --test tests/the-matrix/relief/relief.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pomOf, libPom, parse } from '../../../games/the-matrix/relief/config.js';
import { LIB } from '../../../games/the-matrix/relief/library.js';
import { MATLIB } from '../../../games/the-matrix/gfx/matlib.js';

test('pom settings', () => {
  assert.equal(pomOf(undefined), null);
  assert.equal(pomOf(false), null);
  assert.deepEqual([pomOf({ depth: 0.03 }).depth, pomOf({ depth: 0.03 }).cut], [0.03, true]);
  assert.equal(pomOf({ depth: 0.03, silhouette: false, shadow: 0.2 }).cut, false);
  assert.equal(pomOf('{"depth":0.01,"shadow":0}').shadow, 0);
  assert.equal(pomOf({ depth: 0 }), null);
  assert.equal(parse('false'), false);
  assert.ok(libPom('brick').depth > 0.005);
  assert.equal(libPom('brick', false), null);
  assert.equal(libPom('brick', 0), null);
  assert.equal(libPom('brick', 0.05).depth, 0.05);
  assert.equal(libPom('chrome'), null);
  assert.equal(libPom('chrome', 0.01).depth, 0.01);
});

test('library table names real materials', () => {
  for (const [id, e] of Object.entries(LIB)) { assert.ok(MATLIB[id], id); assert.ok(e.hi > e.lo && e.depth > 0 && e.depth < 0.1, id); }
});
