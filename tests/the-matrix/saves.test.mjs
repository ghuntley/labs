// Saves and recordings of the first release must keep working: same chapters, same beats in the
// same order, the same dialogue, and checkpoints written by that release still play on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CHAPTERS } from '../../games/the-matrix/core/chapters.js';
import { loadChapter } from '../../games/the-matrix/core/registry.js';
import { autoplay } from '../../games/the-matrix/core/headless.js';
import { validSave } from '../../games/the-matrix/core/net.js';
import * as P from '../../games/the-matrix/core/progress.js';
import { chapterLines, EXTRA } from './tools/lines.mjs';

const json = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const V1 = json('./v1-beats.json'), SAVES = json('./v1-saves.json'), LINES = json('./v1-lines.json');

test('beats saved by the first release still exist where they were', async () => {
  assert.deepEqual(CHAPTERS.map(c => c.id), Object.keys(V1));
  for (const [id, beats] of Object.entries(V1)) assert.deepEqual((await loadChapter(id)).beats.map(b => b.id), beats, id);
});

test('recorded dialogue keeps its ids, speakers and words', async () => {
  for (const c of [...CHAPTERS, ...EXTRA]) {
    const rows = Object.entries(await chapterLines(c)).map(([id, l]) => [id, l.who, l.text]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    assert.equal(createHash('sha1').update(JSON.stringify(rows)).digest('hex').slice(0, 12), LINES[c.id], `${c.id}: dialogue changed`);
  }
});

for (const d of SAVES) {
  const id = CHAPTERS[d.ch].id;
  test(`${id}: a checkpoint from the first release resumes`, async () => {
    assert.ok(validSave(d));
    const back = P.resume(d, d.ch, d.b); assert.ok(back);
    const ch = await loadChapter(id);
    const r = await autoplay(ch, { quick: true, beat: d.b, single: true, limit: 240, vars: back.vars, carry: P.carried(d) });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []);
    assert.equal(r.beats[0]?.id, V1[id][d.b], r.reason || JSON.stringify(r.stuck));
  });
}
