import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Night } from '../../games/one-more-hug/js/night.js';
import { Setlist } from '../../games/one-more-hug/js/progress.js';
import { chart, songs } from '../../games/one-more-hug/js/songs.js';

function storage(t) {
  const values = new Map();
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  } });
  t.after(() => {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete globalThis.localStorage;
  });
  return values;
}

function play(set, hits = Infinity) {
  const score = chart(set.songIndex, set.difficulty);
  const g = new Night(undefined, score);
  for (const [i, cue] of score.cues.entries()) {
    if (i >= hits) break;
    g.advanceTo(cue.at);
    if (cue.kind !== 'release') g.press();
    if (cue.kind !== 'hug') g.lift();
  }
  g.advanceTo(score.durationSec);
  return g;
}

test('only a finished clear opens the next night, exactly once and on all difficulties', t => {
  const store = storage(t);
  let set = new Setlist();
  assert.equal(set.unlocked, 1);
  assert.equal(set.select(1, 0), false);
  assert.equal(set.select(0, 4), false);
  assert.equal(set.record(new Night()), undefined);
  const missed = play(set, 10); // plus the quiet star
  assert.equal(missed.accuracy, 55);
  assert.equal(set.record(missed).unlocked, false);
  assert.equal(new Setlist().unlocked, 1);
  const clear = play(set, 11);
  assert.equal(clear.accuracy, 60);
  assert.equal(set.record(clear).unlocked, true);
  assert.equal(set.record(clear).unlocked, false);
  assert.equal(new Setlist().unlocked, 2);
  for (let i = 1; i < songs.length; i++) {
    assert.ok(set.select(i, i % 4));
    set = new Setlist();
    assert.equal(set.songIndex, i);
    assert.equal(set.difficulty, i % 4);
    const perfect = play(set);
    const { unlocked, improved } = set.record(perfect);
    assert.ok(improved);
    assert.equal(unlocked, i < songs.length - 1);
    assert.equal(set.record(play(set, 0)).improved, false);
    assert.deepEqual(new Setlist().best(i), { score: perfect.score, grade: 'S', accuracy: 100, maxCombo: perfect.stars });
    assert.ok(set.select(i, (i + 1) % 4));
    assert.equal(set.best(i), undefined);
  }
  assert.equal(new Setlist().unlocked, songs.length);
  assert.ok(store.has('one-more-hug.setlist-v1'));
  assert.equal(store.get('one-more-hug.best-v1'), '12');
});

test('bad snapshots, legacy records and unavailable storage cannot break play', t => {
  const store = storage(t);
  const key = 'one-more-hug.setlist-v1';
  store.set('one-more-hug.best-v1', '19');
  for (const broken of ['{', 'null', JSON.stringify({ unlocked: 100, difficulty: -1, songIndex: 3,
    bests: { '0:0': { score: -99, grade: 'S', accuracy: 999, maxCombo: 0 } } })]) {
    store.set(key, broken);
    const set = new Setlist();
    assert.deepEqual([set.unlocked, set.songIndex, set.difficulty, set.best(0)], [1, 0, 0, undefined]);
    set.record(play(set, 0));
    assert.equal(store.get('one-more-hug.best-v1'), '19');
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
  const set = new Setlist();
  assert.ok(set.select(0, 3));
  assert.ok(set.record(play(set)).unlocked);
  assert.equal(set.best(0).grade, 'S');
  assert.ok(set.select(1, 0));
});
