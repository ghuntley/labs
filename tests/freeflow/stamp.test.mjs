import test from 'node:test';
import assert from 'node:assert/strict';
import { stamped } from './stamp.mjs';

test('scripts and styles carry fresh cache stamps', () => {
  for (const [f, now, want] of stamped()) {
    assert.match(want, /type="importmap"[\s\S]*choreo\.js\?v=/);
    assert.ok(now === want, `${f} is stale: run node tests/freeflow/stamp.mjs`);
  }
});
