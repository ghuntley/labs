import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const cwd = new URL('../../srv/agentic/counterexample-lab/', import.meta.url);
const run = (...args) => spawnSync(process.execPath, ['challenge.js', ...args], {cwd, encoding:'utf8'});

test('model reduces the original extra request to tab and newline', () => {
  const result = run();
  assert.equal(result.status, 0);
  assert.ok(result.stdout.includes('Witness: "\\t\\n" 090a'));
  assert.match(result.stdout, /PASS/);
});

test('the example adapter exposes a different one-byte failure', () => {
  const result = run('./evidence/reader.cjs');
  assert.equal(result.status, 1);
  assert.ok(result.stdout.includes('Reduced suffix: "\\n"'));
});

test('recorded requests, response identities and refusal effects agree', () => {
  const rows = JSON.parse(readFileSync(new URL('evidence/traces.json', cwd)));
  assert.deepEqual(rows.map(r => r.bytes), [57,130,58,59]);
  assert.equal(rows[3].request, rows[0].request + '\t\n');
  assert.equal(rows[2].request, rows[0].request + '\n');
  rows.forEach((r,i) => {
    assert.equal(Buffer.byteLength(r.request),r.bytes);
    assert.equal(createHash('sha256').update(r.request).digest('hex'),r.sha256);
    for (const [result,ok] of [[r.before,i !== 2],[r.after,i === 0]]) {
      assert.equal(result.exit,ok ? 0 : 1);
      assert.equal(result.complete,ok);
      assert.equal(result.answerSHA256,ok ? rows[0].before.answerSHA256 : null);
      assert.equal(result.stderr,ok ? '' : 'uncaught exception: invalid nested query\n');
    }
  });
});
