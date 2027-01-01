import assert from 'node:assert/strict';
import test from 'node:test';
import { registry } from '../../services/realtime/registry.mjs';
import { createDesk, stamp, step } from '../../games/tax-advisor/js/desk.js';
import { packet } from '../../games/tax-advisor/js/live.js';
import { T } from '../../games/tax-advisor/js/tuning.js';

const mode = registry.get('tax-advisor').liveModes['desk-v1'];

test('desk-v1 accepts closed monotone advisor samples and rejects extras', () => {
  assert.equal(mode.max, 6);
  const desk = createDesk(1);
  const start = packet(desk, 1);
  assert.equal(mode.validate(start), true);
  step(desk, T.enterSec, 0);
  stamp(desk, 'catch', 1);
  const next = packet(desk, 1);
  assert.equal(mode.validate(next, start), true);
  assert.equal(mode.validate(packet(createDesk(2), 2), next), true);
  assert.equal(mode.validate({ ...next, name: 'advisor' }, next), false);
  assert.equal(mode.validate({ ...next, n: 13 }, next), false);
  assert.equal(mode.validate({ ...next, health: 4 }, next), false);
  assert.equal(mode.validate({ ...next, last: 9 }, next), false);
  assert.equal(mode.validate({ ...next, score: next.score - 1 }, next), false);
  assert.equal(mode.validate({ ...next, n: 0 }, next), false);
  assert.equal(mode.validate(null, next), false);
});
