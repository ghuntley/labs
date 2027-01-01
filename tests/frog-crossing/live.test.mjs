import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { packet } from '../../games/frog-crossing/js/live.js';
import { Game } from '../../games/frog-crossing/js/world.js';

const mode = registry.get('frog-crossing').liveModes['rally-v1'];

test('rally-v1 accepts closed bounded packets and rejects junk', () => {
  assert.equal(mode.max, 8);
  const start = packet(new Game({ seed: 1, ai: false }));
  assert.ok(mode.validate(start));
  assert.ok(Buffer.byteLength(JSON.stringify(start)) <= 256);
  const moved = { ...start, y: 200, s: 40, k: 0 };
  assert.ok(mode.validate(moved, start));
  for (const bad of [null, {}, { ...start, name: 'pip' }, { ...start, x: 99999 }, { ...start, l: 9 },
    { ...start, n: 0 }, { ...moved, k: -1 }]) {
    assert.equal(mode.validate(bad, start), false);
  }
});

test('a retry may reset score only when the attempt counter advances', () => {
  const a = packet(new Game({ seed: 1, ai: false }));
  const scored = { ...a, s: 120, k: 1 };
  assert.ok(mode.validate(scored, a));
  assert.equal(mode.validate({ ...a, s: 0, n: a.n }, scored), false);
  assert.ok(mode.validate({ ...a, s: 0, k: 0, n: a.n + 1 }, scored));
});
