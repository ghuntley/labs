import test from 'node:test';
import assert from 'node:assert/strict';
import { stamped } from './tools/stamp.mjs';

test('scripts, styles and assets carry fresh cache stamps', () => {
  for (const [f, now, want] of stamped()) assert.ok(now === want, `${f} is stale: run node tests/children-of-me./tools/stamp.mjs`);
});
