import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBank, RATE } from '../../games/farty-bird/js/synth.js';
import { renderSong, SONGS, MRATE } from '../../games/farty-bird/js/music.js';

const level = a => { let s = 0, p = 0; for (const x of a) { assert.ok(Number.isFinite(x)); s += x * x; p = Math.max(p, Math.abs(x)); } return { rms: Math.sqrt(s / a.length), peak: p }; };

test('every sound is finite, audible and unclipped; toots start at once', () => {
  const bank = makeBank();
  assert.ok(bank.toots.length >= 8);
  for (const [k, v] of Object.entries(bank)) for (const a of [v].flat()) {
    const { rms, peak } = level(a);
    assert.ok(rms > 0.03 && peak <= 1, `${k} rms ${rms} peak ${peak}`);
  }
  for (const a of bank.toots) assert.ok(level(a.subarray(0, RATE * 0.03)).peak > 0.1);
});

test('each venue has a seamless music loop', () => {
  for (const i of [0, SONGS.length - 1]) {
    const [l, r] = renderSong(i, { sections: 1 });
    assert.ok(l.length > MRATE * 8 && l.length === r.length);
    const { rms, peak } = level(l);
    assert.ok(rms > 0.05 && peak < 1);
  }
});
