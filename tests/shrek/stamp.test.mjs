import test from 'node:test';
import assert from 'node:assert/strict';
import { stamped } from './stamp.mjs';
import { STAMPS } from '../../games/shrek/app/stamps.js';

test('scripts, styles and assets carry fresh cache stamps', { skip: !Object.keys(STAMPS).length && 'not stamped before release' }, () => {
  for (const [f, now, want] of stamped()) assert.ok(now === want, `${f} is stale: run node tests/shrek/stamp.mjs`);
});
