import test from 'node:test';
import assert from 'node:assert/strict';
import { river, rate, bars, bpm } from '../../games/lantern-pop/js/song.js';

test('stereo circular tape: exact bars, headroom, no silent blocks or step at the loop', () => {
  const [left, right] = river();
  assert.notEqual(left[8371], right[8371]);
  for (const track of [left, right]) {
    assert.equal(track.length, ((rate * 60) / bpm) * 4 * bars);
    let peak = 0,
      energy = 0;
    for (let i = 0; i < track.length; i++) {
      const v = track[i];
      peak = Math.max(peak, Math.abs(v));
      energy += v * v;
      if (i % 2400 === 2399) {
        assert.ok(energy > 0.001);
        energy = 0;
      }
    }
    assert.ok(peak > 0.25 && peak < 0.85);
    assert.ok(Math.abs(track[0] - track.at(-1)) < 0.01);
  }
});
