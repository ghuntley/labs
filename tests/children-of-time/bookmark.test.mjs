import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../games/children-of-time/js/story.js';
import { Bookmarks, unwind, begun, clean } from '../../games/children-of-time/js/bookmark.js';
import { createSim, bot, botAct } from '../../games/children-of-time/js/bot.js';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
const copy = k => JSON.parse(JSON.stringify(k));
function drive(S, until, limit = 60 * 240) {
  for (let i = 0; i < limit && S.state === 'play' && !until(S); i++) {
    if (S.kind === 'puzzle') { botAct(S); S.step(0.2); } else S.step(1 / 60, bot(S));
    S.events.length = 0;
  }
  return S;
}

test('dialogue resumes on the same line, after the same choices', () => {
  const lines = [['', 'a'], { q: 'which?', o: [['x', [['', 'x1'], ['', 'x2']]], ['y', [['', 'y1']]]] }, ['', 'b']];
  assert.deepEqual(unwind(lines).q, lines);
  assert.equal(unwind(lines, 1).q[0], lines[1]);
  assert.equal(unwind(lines, 2, [1]).q[0][1], 'y1');
  const u = unwind(lines, 3, [0]); assert.equal(u.q[0][1], 'x2'); assert.equal(u.n, 5); assert.deepEqual(u.picks, [0]);
  assert.equal(unwind(lines, 3).q[0], lines[1], 'an unanswered choice is asked again');
  assert.equal(unwind(lines, 99, [1]).q.length, 0);
});

test('bookmarks persist, validate and clear', () => {
  const store = memory(), B = new Bookmarks(CHAPTERS, store);
  assert.ok(!begun(B.get(0)));
  B.put({ ch: '1.1', beat: 0, stage: 'open' }); assert.ok(!begun(B.get(0)));
  B.put({ ch: '1.1', beat: 2, stage: 'play', score: 420, stats: { kills: 2 }, sim: { z: -30 } });
  const again = new Bookmarks(CHAPTERS, store).get(0, 2);
  assert.equal(again.score, 420); assert.equal(again.stats.kills, 2); assert.ok(begun(again)); assert.equal(B.get(0, 1), null);
  for (const bad of [null, 3, [], { ch: '9.9', beat: 0, stage: 'open' }, { ch: '1.1', beat: 40, stage: 'open' }, { ch: '1.1', beat: 0, stage: 'x' }]) assert.equal(clean(bad, CHAPTERS), null);
  assert.equal(clean({ ch: '1.1', beat: 0, stage: 'open', score: -5, line: 'x' }, CHAPTERS).score, 0);
  B.drop(0); assert.equal(new Bookmarks(CHAPTERS, store).get(0), null);
  store.setItem([...store.m.keys()][0], '{broken'); assert.equal(new Bookmarks(CHAPTERS, store).get(0), null);
});

test('every playable scene can be left part-way, resumed and finished', () => {
  let n = 0;
  for (const c of CHAPTERS) c.beats.forEach((b, bi) => {
    const S = createSim(c, bi); if (!S) return;
    const w = `${c.id} ${b.title}`;
    S.dmgMul = 0.2;
    let steps = 0; drive(S, s => s.progress >= 0.4 || (s.kind === 'puzzle' && ++steps > 6));
    if (S.state !== 'play') return;
    const k = copy(S.keep()), R = createSim(c, bi); R.take(k); R.dmgMul = 0.2;
    assert.equal(R.state, 'play', w); assert.equal(R.score, S.score, w); assert.deepEqual(R.stats, S.stats, w); assert.equal(R.events.length, 0, w);
    if (S.kind === 'puzzle') { assert.equal(R.round, S.round, w); if (S.type !== 'tune') assert.deepEqual(R.solve(), S.solve(), w); }
    else if (S.mode !== 'fight') assert.ok(Math.abs(R.progress - S.progress) < 0.3, `${w}: ${S.progress} -> ${R.progress}`);
    drive(R, () => false);
    assert.equal(R.state, 'won', `${w} finishes after resuming (${R.cause})`); n++;
  });
  assert.ok(n > 80, `${n} scenes resumed`);
});

test('damaged scene records are harmless', () => {
  for (const c of CHAPTERS.slice(0, 20)) c.beats.forEach((b, bi) => {
    const S = createSim(c, bi); if (!S) return;
    S.take({ x: 'a', z: NaN, hp: -9, done: 'no', got: [99], left: ['nothing'], moves: [['turn', 'x'], 5, ['pick', 99]], gates: [[1], 'g'], round: 99, score: Infinity });
    drive(S, s => s.t > 1, 90);
    assert.ok(Number.isFinite(S.score) && S.score >= 0);
    if (S.p) assert.ok(Number.isFinite(S.p.x) && Number.isFinite(S.p.z) && S.p.hp > 0);
  });
});
