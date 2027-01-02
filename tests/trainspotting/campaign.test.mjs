import test from 'node:test';
import assert from 'node:assert/strict';
import { mod } from './harness.mjs';
import { check } from './check.mjs';
const { CHAPTERS } = await mod('campaign.js');

test('the running order covers the film', () => {
  assert.equal(CHAPTERS.length, 20); assert.equal(new Set(CHAPTERS.map(c => c.id)).size, 20);
  for (const c of CHAPTERS) assert.ok(c.title && c.blurb && c.kind);
});
for (const C of CHAPTERS) test(`${C.id} plays from start to finish`, async () => {
  const r = await check(C);
  assert.deepEqual(r.errors, []);
});
