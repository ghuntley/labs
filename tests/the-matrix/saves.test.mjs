// Saves written by the first release must keep loading: same chapters, same beats in the same order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHAPTERS } from '../../games/the-matrix/core/chapters.js';
import { loadChapter } from '../../games/the-matrix/core/registry.js';

const V1 = JSON.parse(readFileSync(new URL('./v1-beats.json', import.meta.url), 'utf8'));
test('beats saved by the first release still exist where they were', async () => {
  assert.deepEqual(CHAPTERS.map(c => c.id), Object.keys(V1));
  for (const [id, beats] of Object.entries(V1)) assert.deepEqual((await loadChapter(id)).beats.map(b => b.id), beats, id);
});
