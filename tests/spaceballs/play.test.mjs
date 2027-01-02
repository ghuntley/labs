import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay } from '../../games/spaceballs/js/core/run.js';
import { plays } from '../../games/spaceballs/js/play/index.js';
import { arena, demos, demoChapter } from '../../games/spaceballs/js/play/demo.js';
import { sets } from '../../games/spaceballs/js/sets/index.js';
import { models } from '../../games/spaceballs/js/fleet/index.js';

for (const id of Object.keys(demos)) test(`autopilot finishes ${id}`, async () => {
  let r; const g = await autoplay(demoChapter(id), { sets: { ...sets, arena }, models, plays, quick: false, limit: 240, onEvent: e => { if (e.type === 'play' && !e.on) r = e.r; } });
  assert.deepEqual(g.errors.map(String), []);
  assert.ok(g.done, `${id} did not finish`);
  assert.ok(['perfect', 'good', 'ok'].includes(r), `${id} returned ${r}`);
});
test('every activity has a demo', () => { for (const id of Object.keys(plays)) assert.ok(demos[id], id); });
