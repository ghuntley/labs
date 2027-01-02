import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stamped, modules } from './stamp.mjs';

test('scripts, styles and assets carry fresh cache stamps', () => {
  for (const [f, now, want] of stamped()) assert.ok(now === want, `${f} is stale: run node tests/templeos/stamp.mjs`);
});
test('every module is in the import map, ahead of the first module script', () => {
  const html = readFileSync(new URL('../../games/templeos/index.html', import.meta.url), 'utf8');
  const at = html.indexOf('type="importmap"');
  assert.ok(at > 0 && at < html.indexOf('type="module"'));
  const map = JSON.parse(/type="importmap">([\s\S]*?)<\/script>/.exec(html)[1]).imports;
  assert.deepEqual(Object.keys(map).sort(), modules().map(f => './' + f).sort());
});
