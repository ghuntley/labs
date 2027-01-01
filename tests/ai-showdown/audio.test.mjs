import test from 'node:test';
import assert from 'node:assert/strict';
import { SFX, VARIANTS, renderSfx, renderSong, SONGS } from '../../games/ai-showdown/js/synth.js';
import { Cues } from '../../games/ai-showdown/js/cues.js';
import { Match } from '../../games/ai-showdown/js/sim.js';

const peak = d => d.reduce((p, v) => Math.max(p, Math.abs(v)), 0);

test('every effect renders audible, finite, unclipped audio that starts at once', () => {
  for (const name in SFX) {
    const d = renderSfx(name, (VARIANTS[name] ?? 1) - 1, 22050);
    assert.ok(d.every(Number.isFinite), name);
    const p = peak(d);
    assert.ok(p > 0.02 && p <= 1, `${name} peak ${p}`);
    assert.ok(peak(d.subarray(0, 2205)) > p * 0.05, `${name} starts late`);
  }
});

test('music stems loop at equal length', () => {
  assert.equal(SONGS.length, 6);
  const s = renderSong(0, 11025);
  assert.deepEqual(Object.keys(s), ['base', 'drive', 'hype']);
  for (const b of Object.values(s)) { assert.equal(b.n, s.base.n); assert.ok(peak(b.ch[0]) > 0.1); }
});

test('a played round only asks for sounds that exist', () => {
  const m = new Match({ seed: 8, venue: 4 }), cues = new Cues(), heard = new Set();
  const me = m.addPlayer(1, { bot: true });
  while (!m.over) {
    m.step();
    for (const e of m.events) for (const [n, v] of cues.map(e, m, me)) {
      assert.ok(SFX[n], n); assert.ok(v >= 0 && v < (VARIANTS[n] ?? 1), `${n} ${v}`); heard.add(n);
    }
    m.events.length = 0;
  }
  for (const n of ['count', 'go', 'grab', 'bank', 'boost']) assert.ok(heard.has(n), n);
});
