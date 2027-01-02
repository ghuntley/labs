import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { CHAPTERS, loadChapter, linesOf } from '../../games/live-free-or-die/js/campaign.js';
import { Voices, ENV_HZ } from '../../games/live-free-or-die/js/voice.js';

const pack = f => new URL(`../../games/live-free-or-die/assets/voice/${f}`, import.meta.url);

test('every line of every chapter is recorded', async () => {
  let total = 0;
  for (const n of [0, ...CHAPTERS.map(c => c.n)]) {
    const ch = await loadChapter(n), L = n ? ch.scenes.flatMap(linesOf) : Object.values(ch).flat();
    const index = JSON.parse(readFileSync(pack(`ch${n}.json`), 'utf8')), size = statSync(pack(`ch${n}.bin`)).size;
    for (const l of L) {
      const e = index[l.v]; assert.ok(e, `chapter ${n} has no recording for: ${l.t}`);
      const [off, len, dur, env] = e;
      assert.ok(off >= 0 && len > 500 && off + len <= size);
      assert.ok(dur > 0.3 && dur < 34 && Math.abs(env.length - dur * ENV_HZ) < 3, `${l.t}: ${dur}s`);
      total += dur;
    }
  }
  assert.ok(total > 40 * 60);
});

test('shared reactions play beside the chapter in use', () => {
  const v = new Voices(); v.cur = { index: { a: [0, 10, 2, 'az'] } }; v.common = { index: { b: [0, 10, 3, 'za'] } };
  assert.equal(v.len({ v: 'a' }), 2); assert.equal(v.len({ v: 'b' }), 3); assert.ok(!v.has({ v: 'c' }));
  assert.equal(v.level('a', 0.05), 1); assert.equal(v.level('b', 5), 0);
});
