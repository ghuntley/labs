import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('standalone challenge detects the fault and verifies the repair', () => {
  const file = fileURLToPath(new URL('../../srv/agentic/counterexample-lab/challenge.js', import.meta.url));
  const output = execFileSync(process.execPath, [file], {encoding:'utf8'});
  assert.match(output, /Failing pairs: mutant 18 repair 0 out of 81/);
  assert.match(output, /PASS: detected the mutation and checked the repair/);
});
