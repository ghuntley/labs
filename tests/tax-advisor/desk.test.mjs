import assert from 'node:assert/strict';
import test from 'node:test';
import { claims, pool, teaching } from '../../games/tax-advisor/js/claims.js';
import { buildDeck, checkClaim, createDesk, current, limitSec, packet, stamp, step } from '../../games/tax-advisor/js/desk.js';
import { T } from '../../games/tax-advisor/js/tuning.js';

test('every claim is a closed card with a CRA topic and a clear catch or clear call', () => {
  const ids = new Set();
  for (const claim of claims) {
    assert.equal(ids.has(claim.id), false);
    ids.add(claim.id);
    assert.equal(typeof claim.bad, 'boolean');
    assert.ok(['forum', 'clip', 'model'].includes(claim.source));
    assert.ok(claim.text.length > 20 && claim.why.length > 20);
    assert.match(claim.why, /Catch this|Clear this/);
    assert.equal(claim.bad, claim.why.startsWith('Catch this'));
  }
  assert.equal(teaching.length, T.teachClaims);
  assert.ok(pool.length >= T.claimsPerDay);
  assert.equal(teaching[0].bad, true);
  assert.equal(teaching[1].bad, false);
});

test('the same seed builds the same twelve-claim day, teaching cards first', () => {
  const a = buildDeck(20270101), b = buildDeck(20270101), c = buildDeck(7);
  assert.equal(a.length, T.claimsPerDay);
  assert.deepEqual(a.map(card => card.id), b.map(card => card.id));
  assert.deepEqual(a.slice(0, 3).map(card => card.id), teaching.map(card => card.id));
  assert.notDeepEqual(a.slice(3).map(card => card.id), c.slice(3).map(card => card.id));
});

function opened(seed = 1) {
  const desk = createDesk(seed);
  step(desk, T.enterSec, 0);
  assert.equal(desk.phase, 'open');
  return desk;
}

test('catching a bad teaching claim scores and clearing a sound one does too', () => {
  const desk = opened();
  assert.equal(current(desk).bad, true);
  assert.equal(stamp(desk, 'catch', 100), true);
  assert.equal(desk.last.ok, true);
  assert.equal(desk.score, T.pointsCorrect);
  assert.equal(desk.health, T.startHealth);
  step(desk, T.feedbackSec, 200);
  step(desk, T.enterSec, 400);
  assert.equal(current(desk).bad, false);
  stamp(desk, 'clear', 500);
  assert.equal(desk.last.ok, true);
  assert.ok(desk.score > T.pointsCorrect);
});

test('clearing a bad claim marks the file; three misses end the day', () => {
  const desk = opened();
  stamp(desk, 'clear', 10);
  assert.equal(desk.last.ok, false);
  assert.equal(desk.health, 2);
  for (let i = 0; i < 2; i++) {
    step(desk, T.feedbackSec, 20);
    step(desk, T.enterSec, 40);
    stamp(desk, current(desk).bad ? 'clear' : 'catch', 50);
  }
  assert.equal(desk.health, 0);
  step(desk, T.feedbackSec, 80);
  assert.equal(desk.phase, 'done');
});

test('a timeout is a miss, just inside the window a stamp still counts', () => {
  const desk = opened();
  const limit = desk.timeLeft;
  step(desk, limit - 0.02, 0);
  assert.equal(desk.phase, 'open');
  stamp(desk, 'catch', 10);
  assert.equal(desk.last.ok, true);
  const late = opened(2);
  step(late, late.timeLeft + 0.001, 0);
  assert.equal(late.last.timedOut, true);
  assert.equal(late.health, T.startHealth - 1);
});

test('an early stamp during the enter window is buffered and applied when the card opens', () => {
  const desk = createDesk(3);
  assert.equal(desk.phase, 'enter');
  stamp(desk, 'catch', 0);
  assert.equal(desk.handled, 0);
  step(desk, T.enterSec, 80);
  assert.equal(desk.handled, 1);
  assert.equal(desk.last.ok, true);
});

test('a buffered stamp expires after the published window once the card is open', () => {
  const desk = opened();
  desk.phase = 'feedback';
  desk.lockLeft = 1;
  stamp(desk, 'catch', 0);
  desk.phase = 'open';
  desk.lockLeft = 0;
  step(desk, 0.01, T.inputBufferMs + 5);
  assert.equal(desk.handled, 0);
});

test('checking spends one of three CRA cards and adds the published bonus', () => {
  const desk = opened();
  assert.equal(checkClaim(desk), true);
  assert.equal(desk.checksLeft, T.checksPerDay - 1);
  assert.equal(checkClaim(desk), false);
  stamp(desk, 'catch', 10);
  assert.equal(desk.score, T.pointsCorrect + T.pointsCheckBonus);
});

test('slow days stretch every limit and packets stay inside desk-v1 bounds', () => {
  assert.ok(limitSec(0, true) > limitSec(0, false));
  const desk = opened();
  stamp(desk, 'catch', 1);
  const sample = packet(desk, 1);
  assert.deepEqual(Object.keys(sample).sort(), ['health', 'last', 'n', 'run', 'score']);
  assert.ok(sample.n <= 12 && sample.score <= 20_000 && sample.health <= 3);
});
