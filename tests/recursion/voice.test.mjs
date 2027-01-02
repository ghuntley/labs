// Every spoken line has a recording in its chapter's pack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileAll, compileSide, lines } from './story/compile.mjs';
import { mouthAt } from '../../games/recursion/js/audio.js';

const dir = new URL('../../games/recursion/assets/voice/', import.meta.url);
test('every line of every chapter is voiced', () => {
  let total = 0;
  for (const c of [compileSide(), ...compileAll()]) {
    const index = JSON.parse(readFileSync(new URL(`ch${c.n}.json`, dir), 'utf8')), bin = readFileSync(new URL(`ch${c.n}.bin`, dir));
    const want = new Set();
    for (const l of lines(c)) {
      const e = index[l.v]; assert.ok(e, `chapter ${c.n}: no voice for "${l.t}"`);
      const [o, n, sec, env] = e;
      assert.ok(o >= 0 && n > 500 && o + n <= bin.length); assert.equal(bin[o], 0xff, 'mp3 frame');
      assert.ok(sec > 0.3 && sec < 30 && sec > l.t.length / 40 && sec < l.t.length / 4 + 4, `${l.t}: ${sec}s`);
      assert.ok(Math.abs(env.length - sec * 25) < 3 && /^[a-z]+$/.test(env));
      if (!want.has(l.v)) total += sec; want.add(l.v);
    }
    assert.equal(Object.keys(index).length, want.size, `chapter ${c.n} has stale clips`);
    assert.ok(bin.length < 4e6);
  }
  assert.ok(total > 40 * 60);
});
test('mouths follow the loudness envelope', () => {
  assert.equal(mouthAt('zzzz', 0.04).open, 1); assert.equal(mouthAt('aaaa', 0.04).open, 0); assert.equal(mouthAt('zz', 5).open, 0);
});
