// Every recording has aligned mouth shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflate, decode } from '../../games/spaceballs/js/core/pack.js';
import { VOICE } from '../../games/spaceballs/js/lines/voice.js';
import { adoptLips, lipsOf, lipsAt, VISEMES } from '../../games/spaceballs/js/app/lips.js';
import { T } from '../../games/spaceballs/js/core/tuning.js';
import { compileAll } from './tools/compile.mjs';

const load = async ch => adoptLips(ch, decode(await inflate(readFileSync(new URL(`../../games/spaceballs/assets/lips/${ch}.bin`, import.meta.url)))));

test('every clip has a lip track of its own length', async () => {
  for (const [ch, v] of Object.entries(VOICE)) {
    assert.ok(await load(ch), `${ch}: lip tracks are stale; rerun tests/spaceballs/voice/lips.py`);
    for (const [k, c] of Object.entries(v.clips)) {
      const t = lipsOf(k); assert.ok(t, `${ch} ${k}`);
      assert.ok(Math.abs(t.n / t.hz - c[2]) < 0.1, `${ch} ${k} length`);
      assert.ok(t.a.some(q => q >> 4), `${ch} ${k} never opens`);
      assert.ok(t.a.every(q => q >> 4 < VISEMES.length));
    }
  }
});

test('lips close on m, b and p and rest outside the line', async () => {
  await load('jam');
  const l = compileAll().lines.find(l => l.ch === 'jam' && /Bad Barf/.test(l.text)), t = lipsOf(l.key);
  let shut = 0, open = 0, emph = 0;
  for (let s = 0; s < t.n / t.hz; s += 1 / 60) { const m = lipsAt(t, s); shut = Math.max(shut, m.w.mm); open = Math.max(open, m.open); emph = Math.max(emph, m.emph); for (const v of VISEMES) assert.ok(m.w[v] >= 0 && m.w[v] <= 1); }
  assert.ok(shut > 0.8 && open > 0.5 && emph > 0.3, `${shut} ${open} ${emph}`);
  const after = lipsAt(t, t.n / t.hz + T.lipsBlendS + 0.1); assert.equal(after.open, 0); assert.equal(after.vis, 'rest');
  assert.equal(lipsAt(null, 0), null);
});
