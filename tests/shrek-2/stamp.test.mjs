import test from 'node:test';
import assert from 'node:assert/strict';
import { stamped } from './stamp.mjs';

// Workers change their own folders freely; the lead stamps before publishing.
test('scripts, styles and assets carry fresh cache stamps', { skip: !!process.env.S2_ONLY }, () => {
  for (const [f, now, want] of stamped()) assert.ok(now === want, `${f} is stale: run node tests/shrek-2/stamp.mjs`);
});
