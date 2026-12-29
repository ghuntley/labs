import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Night, cues } from '../../games/one-more-hug/js/night.js';
import { T } from '../../games/one-more-hug/js/tuning.js';

function until(game, seconds) {
  assert.ok(!game.paused && seconds <= T.durationSec);
  while (game.t + 1e-8 < seconds) game.step();
}
function tap(game) { game.press(); game.lift(); }

for (const fps of [30, 60, 144]) test(`same 20-star night at ${fps} fps`, () => {
  const events = [];
  const game = new Night((kind, grade) => { if (grade) events.push([kind, grade]); });
  let next = 0, acc = 0;
  for (let frame = 0; frame <= Math.ceil(T.durationSec * fps); frame++) {
    const cue = cues[next];
    if (cue && game.t + 1e-8 >= cue.at) {
      if (cue.kind === 'hug') game.press();
      else if (cue.kind === 'release') game.lift();
      else if (cue.kind !== 'quiet') tap(game);
      next++;
    }
    acc += 1 / fps;
    while (acc >= T.stepSec) { game.step(); acc -= T.stepSec; }
  }
  assert.equal(game.stars, 20);
  assert.equal(game.perfect, 20);
  assert.equal(game.tucks, 6);
  assert.ok(game.quilt > .999 && game.kiss);
  assert.equal(game.done, true);
  assert.equal(game.ticks, 3760);
  assert.deepEqual(events, cues.map(c => [c.kind, 'perfect']));
  tap(game); game.step();
  assert.equal(game.ticks, 3760);
  assert.equal(events.length, 20);
  assert.equal(new Night().stars, 0);
});

test('early buffer survives a released pat, not a pause or a cancelled gesture', () => {
  for (const stop of ['lift', 'pause', 'cancel']) {
    const g = new Night();
    until(g, cues[1].at - T.windowSec - T.bufferSec);
    g.press(); g[stop]();
    assert.equal(g.stars, 0);
    if (stop === 'pause') {
      const time = g.t;
      g.step(); tap(g);
      assert.equal(g.t, time);
      g.paused = false;
    }
    until(g, cues[1].at);
    assert.equal(g.stars, Number(stop === 'lift'));
    assert.equal(g.perfect, 0);
  }
});

test('both edges of the ordinary window, including one tick outside, and perfect boundaries', () => {
  for (const [offset, stars, perfect] of [
    [-.325, 0, 0], [-.316, 1, 0], [-.075, 1, 1], [.075, 1, 1], [.083, 1, 0], [.315, 1, 0], [.325, 0, 0],
  ]) {
    const g = new Night();
    until(g, cues[1].at + offset);
    tap(g);
    until(g, cues[1].at + .5);
    assert.deepEqual([g.stars, g.perfect], [stars, perfect], String(offset));
  }
});

test('tapping through the hug does not release on its own; re-grip up to 200 ms later', () => {
  for (const gap of [T.regripSec, T.regripSec + T.stepSec]) {
    const g = new Night();
    until(g, T.hugSec); g.press();
    until(g, T.releaseSec - .5);
    assert.ok(g.hug > .99);
    g.lift();
    until(g, T.releaseSec - .5 + gap);
    g.press();
    until(g, T.releaseSec); g.lift();
    assert.equal(g.kiss, gap === T.regripSec);
  }
  const g = new Night();
  until(g, T.hugSec - .25); tap(g);
  until(g, T.hugSec + .5);
  assert.equal(g.stars, 0);
  assert.equal(g.hugging, false);
  g.press();
  assert.equal(g.hugging, true);
  g.pause();
  assert.equal(g.hugging, false);
  g.paused = false;
  until(g, T.releaseSec + .4);
  assert.equal(g.kiss, false);
});

test('a shared star covers one pat or tuck, never a hug or the stillness test', () => {
  const g = new Night();
  g.spare = true;
  until(g, 14);
  assert.deepEqual([g.saved, g.stars, g.perfect, g.spare], [1, 1, 0, false]);
  g.spare = true;
  until(g, 20);
  assert.ok(g.spare && !g.kiss);
  until(g, 27);
  assert.deepEqual([g.tucks, g.saved, g.stars, g.spare], [1, 2, 2, false]);
  g.spare = true;
  until(g, T.hushSec); tap(g);
  until(g, T.durationSec);
  assert.equal(g.stars, 2);
  assert.equal(g.hugging, false);
});

test('quiet starts at the cue, not while releasing the last pat', () => {
  const g = new Night();
  until(g, T.hushSec - T.stepSec); tap(g);
  until(g, T.peekSec); tap(g);
  assert.equal(g.noisy, false);
  assert.equal(g.stars, 1);
});
