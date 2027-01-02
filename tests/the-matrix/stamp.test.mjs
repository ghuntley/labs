import test from 'node:test';
import assert from 'node:assert/strict';
import { stamped } from './stamp.mjs';
import { STAMPS } from '../../games/the-matrix/app/stamps.js';

// Stamps are applied once, at integration.
test('scripts, styles and assets carry fresh cache stamps', { skip: !Object.keys(STAMPS).length && 'not stamped yet' }, () => {
  for (const [f, now, want] of stamped()) assert.ok(now === want, `${f} is stale: run node tests/the-matrix/stamp.mjs`);
});
