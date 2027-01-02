import test from 'node:test';
import assert from 'node:assert/strict';
import { sounds, words, perform, sample } from '../../games/stormlight/core/visemes.js';
import { act, moodCode, MOODS } from '../../games/stormlight/core/mood.js';

const sr = 24000;
/** Bursts of vowel-like tone: [[t0, t1], ...]. */
function voice(dur, spans) {
  const d = new Float32Array(Math.round(dur * sr));
  for (const [a, b] of spans) for (let i = Math.floor(a * sr); i < b * sr; i++) {
    const t = i / sr, e = Math.min(1, (t - a) * 30, (b - t) * 30) * (0.6 + 0.4 * Math.sin(t * 28));
    d[i] = e * 0.3 * (Math.sin(t * 6.283 * 180) + 0.7 * Math.sin(t * 6.283 * 720) + 0.3 * Math.sin(t * 6.283 * 2400));
  }
  return d;
}

test('spelling becomes sounds', () => {
  assert.deepEqual(sounds('moon'), ['m', 'oo', 'n']);
  assert.deepEqual(sounds('make'), ['m', 'eh', 'ih', 'k']);
  assert.deepEqual(sounds('Knight'), ['n', 'aa', 'ih', 't']);
  assert.equal(sounds('phone')[0], 'f');
  assert.deepEqual(sounds('...'), []);
  const W = words('Wait — who goes there? 3 men!');
  assert.deepEqual(W.map(w => w.w), ['Wait', 'who', 'goes', 'there?', 'three', 'men!']);
  assert.ok(W[0].stop > 0 && W[3].ask && W[5].cry);
});

test('words are fitted to where the recording speaks', () => {
  const P = perform('Hold the line. We ride at dawn.', voice(4, [[0.5, 1.3], [2.6, 3.6]]), sr);
  assert.ok(P.voiced);
  assert.ok(Math.abs(P.words[0].t0 - 0.5) < 0.12, `${P.words[0].t0}`);
  assert.ok(Math.abs(P.words[3].t0 - 2.6) < 0.15, `${P.words[3].t0}`);
  assert.equal(P.phrases.length, 2);
  assert.ok(sample(P, 2).open < 0.05); assert.equal(sample(P, 2).viseme, 'sil');
  let top = 0; for (let t = 0.5; t < 1.3; t += 0.02) top = Math.max(top, sample(P, t).open);
  assert.ok(top > 0.2);
  for (let t = -0.2; t < 4.3; t += 0.013) { const s = sample(P, t); for (const k of ['open', 'round', 'wide', 'level', 'stress']) assert.ok(s[k] >= 0 && s[k] <= 1, k); }
});

test('mouth shapes follow the sounds and lean into their neighbours', () => {
  const mid = (P, p) => { const s = P.seg.find(q => q.p === p); return sample(P, (s.t0 + s.t1) / 2 - 0.03); };
  const ma = perform('mama'), oo = perform('moon'), ee = perform('see'), ah = perform('father');
  assert.ok(mid(ma, 'm').open < 0.12);
  assert.ok(mid(oo, 'oo').round > 0.5 && mid(oo, 'oo').wide < 0.1);
  assert.ok(mid(ee, 'ee').wide > 0.4 && mid(ee, 'ee').round < 0.1);
  assert.ok(mid(ah, 'aa').open > mid(ee, 'ee').open + 0.2);
  // the same consonant rounds before "oo"
  assert.ok(mid(perform('too'), 't').round > mid(perform('tea'), 't').round + 0.2);
});

test('odd input still gives a track', () => {
  for (const [t, d] of [['', null], ['...', voice(1, [[0.2, 0.8]])], ['Hello there', new Float32Array(sr)], ['Hello', new Float32Array(10)], ['A very long line with far too many words for so short a clip', voice(0.4, [[0, 0.4]])]]) {
    const P = perform(t, d, sr); assert.ok(P.dur > 0); const s = sample(P, 0.1); assert.ok(Number.isFinite(s.open));
  }
});

test('gestures follow the words and repeat exactly', () => {
  const P = perform('Look over there, beyond the river. I swear I will bring everyone home. No, stop that at once!');
  const a = act(P, moodCode('stern', 3), 'stand', 'Dalinar');
  assert.deepEqual(a, act(P, moodCode('stern', 3), 'stand', 'Dalinar'));
  assert.equal(a.length, P.phrases.length);
  assert.ok(act(P, moodCode('calm', 2, true)).every(p => p.move === 'rest'));
  const seen = new Set();
  for (const [m] of MOODS) for (let i = 0; i < 20; i++) for (const p of act(perform(`The ${i} bridge crews marched out early today. They carried number ${i} across.`), moodCode(m, 1 + (i % 3)))) { seen.add(p.move); assert.ok(p.k > 0 && p.t1 >= p.t0); }
  assert.ok(seen.size >= 8, [...seen].join());
});
