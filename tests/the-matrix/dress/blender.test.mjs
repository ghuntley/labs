// Runs the Blender helper's self-test.
//   MX_BLENDER=1 node --test tests/the-matrix/dress/blender.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

test('dresskit builds bevels, panels, seams, trim and greebles in Blender', { skip: !process.env.MX_BLENDER && 'set MX_BLENDER=1' }, () => {
  const out = execFileSync(process.env.BLENDER || 'blender', ['-b', '--factory-startup', '--python-exit-code', '1', '-P', join(import.meta.dirname, 'check_dresskit.py')], { encoding: 'utf8' });
  assert.match(out, /dresskit ok/);
});
