import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTrack, textTrack, guessLips, SHAPES } from '../../games/shrek-the-third/audio/lips.js';

const code = s => s.split(' ').map(x => SHAPES.indexOf(x).toString(36)).join('');
const KEYS = ['open', 'wide', 'round', 'press', 'tuck', 'tongue', 'teeth', 'stress'];

test('aligned tracks seal on M, open on A and round on U', () => {
  const v = code([...Array(10).fill('M'), ...Array(10).fill('A'), ...Array(10).fill('U')].join(' '));
  const tr = makeTrack([0, 0, 1.2, 'z'.repeat(30), '', { v, w: [['moo', 0, 1.2, 1]], b: [0.6] }]);
  assert.ok(tr.aligned);
  assert.ok(tr.at(0.2).press > 0.9);
  assert.ok(tr.at(0.6).open > 0.9);
  assert.ok(tr.at(1.0).round > 0.9);
  assert.equal(tr.at(5).open, 0);
  assert.deepEqual(tr.beats, [0.6]);
});

test('guessed tracks follow the words and stay in range', () => {
  const tr = textTrack('Maybe we should go home, Fiona! Ready?', 3);
  assert.equal(tr.words.length, 7);
  assert.ok(tr.beats.length >= 2);
  assert.ok(tr.words.at(-1).t1 <= 3);
  for (let t = -0.1; t < 3.2; t += 0.03) { const l = tr.at(t); for (const k of KEYS) assert.ok(l[k] >= 0 && l[k] <= 1.0001, k); assert.ok(Math.abs(l.pitch) <= 1); }
  const L = { text: '…', dur: 1, t: 0.5 }; assert.equal(guessLips(L), null); assert.equal(L.lips.open, 0);
});
