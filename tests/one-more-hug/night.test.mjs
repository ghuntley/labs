import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Night, letter } from '../../games/one-more-hug/js/night.js';
import { chart, songs } from '../../games/one-more-hug/js/songs.js';
import { levels, T } from '../../games/one-more-hug/js/tuning.js';

function tap(game) { game.press(); game.lift(); }
const opener = chart();
const { cues, poses } = opener;

for (const fps of [30, 60, 144]) test(`every arrangement at ${fps} fps: no cumulative drift or duplicate hits`, () => {
  for (const i of songs.keys()) for (const d of levels.keys()) {
    const score = chart(i, d), events = [];
    const game = new Night((kind, grade) => { if (grade) events.push([kind, grade]); }, score);
    for (let frame = 0; frame <= Math.ceil(score.durationSec * fps); frame++) {
      game.advanceTo(frame / fps);
      if (game.delta <= 0) {
        if (game.cue.kind === 'hug') game.press();
        else if (game.cue.kind === 'release') game.lift();
        else if (game.cue.kind !== 'quiet') tap(game);
      }
    }
    const n = score.cues.length;
    assert.equal(game.stars, n);
    assert.equal(game.perfect, n);
    assert.equal(game.tucks, score.tuckCount);
    assert.ok(game.quilt > .999 && game.kiss);
    assert.ok(game.done && game.cleared);
    assert.deepEqual([game.maxCombo, game.accuracy, game.grade], [n, 100, 'S']);
    assert.deepEqual(events, score.cues.map(c => [c.kind, 'perfect']));
    tap(game); game.advanceTo(100);
    assert.equal(game.t, score.durationSec);
    assert.equal(events.length, n);
    assert.equal(new Night().stars, 0);
  }
});

test('early buffer survives a released pat, not a pause or a cancelled gesture', () => {
  for (const stop of ['lift', 'pause', 'cancel']) {
    const g = new Night();
    g.advanceTo(cues[1].at - opener.level.goodSec - opener.level.bufferSec);
    g.press(); g[stop]();
    assert.equal(g.stars, 0);
    if (stop === 'pause') {
      const time = g.t;
      g.advanceTo(90); tap(g);
      assert.equal(g.t, time);
      g.paused = false;
    }
    g.advanceTo(cues[1].at);
    assert.equal(g.stars, Number(stop === 'lift'));
    assert.equal(g.perfect, 0);
  }
});

for (const [d, level] of levels.entries()) test(`${level.name}: both edges of every window and 1 ms outside`, () => {
  const score = chart(0, d), target = score.cues[1].at;
  const { perfectSec, greatSec, goodSec, bufferSec } = level;
  for (const sign of [-1, 1]) for (const [offset, rating] of [
    [perfectSec, 'perfect'], [perfectSec + .001, 'great'], [greatSec, 'great'], [greatSec + .001, 'good'],
    [goodSec, 'good'], [goodSec + bufferSec, 'good'], [goodSec + bufferSec + .001, 'miss'],
  ]) {
    const grades = [];
    const g = new Night((_, grade) => { if (grade) grades.push(grade); }, score);
    g.advanceTo(target + sign * offset);
    tap(g);
    g.advanceTo(target + goodSec + bufferSec + .002);
    assert.equal(grades[1], rating, `offset ${sign * offset}`);
  }
});

test('perfect, great, good and miss: multiplier rewards a chain, not accuracy; recovery is immediate', () => {
  const g = new Night();
  for (let i = 0; i < 5; i++) { g.advanceTo(cues[i].at); tap(g); }
  assert.equal(g.multiplier, 2);
  assert.equal(g.score, 600);
  g.advanceTo(cues[5].at - .1); tap(g);
  g.advanceTo(cues[6].at + .2); tap(g);
  g.advanceTo(cues[7].at + .33);
  assert.deepEqual(g.counts, { perfect: 5, great: 1, good: 1, miss: 1 });
  assert.deepEqual([g.streak, g.maxCombo, g.multiplier, g.score, g.accuracy], [0, 7, 1, 880, 80]);
  g.advanceTo(cues[8].at); tap(g);
  assert.deepEqual([g.streak, g.score], [1, 980]);
  assert.deepEqual([100, 95, 94, 87, 86, 75, 74, 60, 59, 0].map(letter), ['S','S','A','A','B','B','C','C','D','D']);
});

test('a dropped frame advances over every miss without taking the next hit', () => {
  const score = chart(4, 3), g = new Night(undefined, score);
  const finalTuck = score.cues.at(-2);
  g.advanceTo(finalTuck.at);
  tap(g);
  assert.equal(g.counts.miss, score.cues.length - 2);
  assert.equal(g.perfect, 1);
  g.advanceTo(score.durationSec);
  assert.equal(g.stars, 2);
  assert.equal(g.grade, 'D');
  assert.equal(g.cleared, false);
});

test('tapping through the hug does not release on its own; re-grip up to 200 ms later', () => {
  for (const gap of [T.regripSec, T.regripSec + .001]) {
    const g = new Night();
    g.advanceTo(poses.hugSec); g.press();
    g.advanceTo(poses.releaseSec - .5);
    assert.ok(g.hug > .99);
    g.lift();
    g.advanceTo(poses.releaseSec - .5 + gap);
    g.press();
    g.advanceTo(poses.releaseSec); g.lift();
    assert.equal(g.kiss, gap === T.regripSec);
  }
  const g = new Night();
  g.advanceTo(poses.hugSec - .25); tap(g);
  g.advanceTo(poses.hugSec + .5);
  assert.equal(g.stars, 0);
  assert.equal(g.hugging, false);
  g.press();
  assert.equal(g.hugging, true);
  g.pause();
  assert.equal(g.hugging, false);
  g.paused = false;
  g.advanceTo(poses.releaseSec + .4);
  assert.equal(g.kiss, false);
});

test('a shared star covers one pat or tuck as Good, never a hug or the stillness test', () => {
  const g = new Night();
  g.spare = true;
  g.advanceTo(poses.sitSec);
  assert.deepEqual([g.saved, g.stars, g.perfect, g.spare, g.counts.good], [1, 1, 0, false, 1]);
  g.spare = true;
  g.advanceTo(poses.lieEndSec);
  assert.ok(g.spare && !g.kiss);
  g.advanceTo(poses.hushSec); tap(g);
  assert.deepEqual([g.tucks, g.saved, g.stars, g.spare], [1, 2, 2, false]);
  g.spare = true;
  g.advanceTo(opener.durationSec);
  assert.equal(g.stars, 2);
  assert.equal(g.hugging, false);
});

test('quiet starts at the cue, not while releasing the last pat', () => {
  const g = new Night();
  g.advanceTo(poses.hushSec - .001); tap(g);
  g.advanceTo(poses.peekSec); tap(g);
  assert.equal(g.noisy, false);
  assert.equal(g.stars, 1);
});
