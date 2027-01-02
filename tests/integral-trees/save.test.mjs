import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../games/integral-trees/core/save.js';
import { CHAPTERS } from '../../games/integral-trees/story/script.js';
import { integralTrees } from '../../services/realtime/integral-trees.mjs';

test('the save has room for the whole story', () => {
  assert.equal(S.CHAPTER_COUNT, CHAPTERS.length);
  for (const c of CHAPTERS) { assert.ok(c.beats.length <= S.LIMITS.beat + 1); assert.ok(c.lore.length <= 8); }
  assert.ok(JSON.stringify({ ...S.blank(), ...S.LIMITS, lore: S.blank().lore.fill(255) }).length < 1000);
});

test('bookmarks resume at the same moment and keep what was found', () => {
  let d = S.blank(); assert.ok(S.validSave(d)); assert.ok(!S.started(d));
  d = S.bookmark(d, 4, 3, 250.7, 0b01); assert.ok(S.started(d));
  d = S.bookmark(d, 4, 4, 400, 0b10);
  assert.deepEqual([d.ch, d.beat, d.score, d.lore[4]], [4, 4, 400, 0b11]);
  assert.ok(S.validSave(JSON.parse(JSON.stringify(d))));
});

test('finishing a chapter moves on and files records under that chapter', () => {
  let d = S.finishChapter(S.bookmark(S.blank(), 2, 3, 100), 2, 900, 0b101);
  assert.deepEqual([d.ch, d.beat, d.score, d.total, d.best], [3, 0, 0, 900, 900]);
  assert.equal(d.lore[2], 0b101); assert.equal(d.lore[3], 0);
  assert.ok(S.isDone(d, 2) && !S.isDone(d, 3));
  for (let i = 0; i < S.CHAPTER_COUNT; i++) d = S.finishChapter(d, i, 500);
  assert.equal(S.countDone(d), 23); assert.equal(d.ch, 22); assert.equal(d.best, 900); assert.ok(S.validSave(d));
});

test('skirmish totals add up and stay bounded', () => {
  let d = S.finishWar(S.blank(), { won: true, kills: 7, caps: 2 }); d = S.finishWar(d, { won: false, kills: 3 });
  assert.deepEqual([d.wars, d.wins, d.kills, d.caps], [2, 1, 10, 2]);
  assert.ok(S.validSave(S.finishWar(d, { kills: 1e12, caps: -4 })));
  assert.ok(S.validSave(S.finishChapter(d, 1, 1e9)));
});

test('malformed saves are refused, by the hub too', () => {
  const exact = (o, ...k) => !!o && Object.keys(o).length === k.length, integer = (v, lo = 0, hi = 1e9) => Number.isSafeInteger(v) && v >= lo && v <= hi;
  const hub = integralTrees(exact, integer), ok = S.blank();
  assert.ok(hub.slots.auto[1](ok));
  for (const bad of [null, [], 'x', {}, { ...ok, extra: 1 }, { ...ok, ch: -1 }, { ...ok, ch: 1.5 }, { ...ok, beat: 99 }, { ...ok, lore: [] }, { ...ok, lore: ok.lore.map(() => 256) }, { ...ok, score: '3' }]) {
    assert.ok(!S.validSave(bad)); assert.ok(!hub.slots.auto[1](bad));
  }
  for (const b of Object.values(S.BOARDS)) { assert.ok(hub.boards[b]({ score: 100, stats: {} })); assert.ok(!hub.boards[b]({ score: 1e6, stats: {} })); assert.ok(!hub.boards[b]({ score: 1, stats: { a: 1 } })); }
});
