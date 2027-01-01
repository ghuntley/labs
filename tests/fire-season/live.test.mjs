import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { createGame, packet, startSeason } from '../../games/fire-season/js/rules.js';

test('shire-v1 accepts a live district packet and rejects junk', () => {
  const mode = registry.get('fire-season').liveModes['shire-v1'];
  const g = createGame({ seed: 1 });
  startSeason(g);
  const p = packet(g);
  p.n = 1;
  assert.equal(mode.max, 4);
  assert.equal(mode.validate(p), true);
  assert.equal(mode.validate({ ...p, hx: 801 }), false);
  assert.equal(mode.validate({ ...p, extra: 1 }), false);
  assert.equal(mode.validateEvent({ k: 'aid', n: 1 }), true);
  assert.equal(mode.validateEvent({ k: 'aid', n: 1 }, { k: 'aid', n: 1 }), false);
  assert.equal(mode.validateEvent({ k: 'nope', n: 2 }, { k: 'aid', n: 1 }), false);
});
