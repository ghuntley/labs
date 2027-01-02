// Every fixed comparison shot can still be reached.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, reach } from './check.mjs';

test('every benchmark shot is reached', () => {
  const ids = new Set(), lost = [];
  for (const s of load()) {
    assert.ok(!ids.has(s.id), `twice: ${s.id}`); ids.add(s.id);
    try { if (!reach(s).ok) lost.push(s.id); } catch (e) { lost.push(`${s.id}: ${e.message}`); }
  }
  assert.deepEqual(lost, []);
});
