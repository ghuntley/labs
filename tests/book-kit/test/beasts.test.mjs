import test from 'node:test'; import assert from 'node:assert/strict';
import { Engine } from '../runtime/core/engine.js';
import { install } from '../runtime/beasts/index.js';
test('contract surface', async () => {
  const e = new Engine(); const s = await install(e); const b = await s.create('quadruped');
  for (const k of ['play', 'move', 'lookAt', 'update', 'hit', 'dispose']) assert.equal(typeof b[k], 'function');
  b.move(2); const a = b.play('attack'); for (let i = 0; i < 90; i++) e.update(1 / 60);
  assert.equal(await a.done, true); assert.ok(b.state.speed > 1.5); b.dispose(); assert.equal(s.stats().live, 0);
});
