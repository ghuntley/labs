import test from 'node:test';
import assert from 'node:assert/strict';
import { tuning as t } from '../../games/esky/js/tuning.js';
import { advanceThong, blend, hitFlash, impactsAllowed, lawnCell, shakeOffset, shotPose, smokeCount, WaveInput } from '../../games/esky/js/feel.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);
const dueIn = (seconds, speed = 1) => ({ clock: 12, speed, queue: [{ at: 12 + seconds * speed }] });

for (const speed of [1, 2]) {
  test(`wave at ${speed}×: a released tap 1 ms inside the window fires only at the last spawn, once`, () => {
    const input = new WaveInput(), run = dueIn(t.waveBufferSec - 0.001, speed);
    assert.equal(input.state(run), 'open');
    assert.equal(input.press(run), false, 'never skip the remaining pests');
    assert.equal(input.state(run), 'queued');
    assert.equal(input.press(run), false, 'two taps cannot order two waves');
    // No button held, no repeat event; the next call comes from the simulation.
    assert.equal(input.take(run), false);
    run.clock = run.queue.pop().at;
    assert.equal(input.take(run), true);
    assert.equal(input.take(run), false);
    assert.equal(input.state(run), 'ready');
    assert.equal(input.press(run), true, 'a new legal press needs no buffering');
  });

  test(`wave at ${speed}×: exact boundary accepted, 1 ms outside ignored, even if an earlier group is finishing`, () => {
    const input = new WaveInput(), run = dueIn(t.waveBufferSec + 0.001, speed);
    run.queue.unshift({ at: run.clock });
    assert.equal(input.state(run), 'locked');
    assert.equal(input.press(run), false);
    run.queue.length = 0;
    assert.equal(input.take(run), false);
    assert.equal(input.state(dueIn(t.waveBufferSec, speed)), 'open');
  });
}

test('pause, death and retry discard pending input, including when returning to an open gate', () => {
  const input = new WaveInput();
  for (const transition of ['pause', 'game over', 'restart']) {
    const run = dueIn(t.waveBufferSec / 2);
    input.press(run);
    assert.equal(input.queued, true);
    input.reset(); // setMode, also used by newGame
    assert.equal(input.state(run), 'open', transition);
    run.queue.length = 0;
    assert.equal(input.take(run), false, transition);
    assert.equal(input.press(run), true, 'fresh input still works');
  }
});

test('wave buffering can be switched off without disabling immediate orders', () => {
  const off = { ...t, waveBufferEnabled: false }, input = new WaveInput(), run = dueIn(0.001);
  assert.equal(input.state(run, off), 'locked');
  input.press(run, off);
  run.queue.length = 0;
  assert.equal(input.take(run), false);
  assert.equal(input.press(run, off), true);
});

// A sandy row, a decoration and the yard boundary; no canvas dependency.
const tileAt = (x, y) => x < 0 || y < 0 || x === 3 ? 2 : y === 1 ? 1 : 0;
test('placement forgiveness only crosses a near sand/grass seam', () => {
  const inside = 1 + t.edgeGraceTiles - 0.001;
  assert.deepEqual(lawnCell(1.5, inside, tileAt), { x: 1, y: 0 });
  assert.equal(lawnCell(1.5, 1 + t.edgeGraceTiles + 0.001, tileAt), null);
  assert.deepEqual(lawnCell(1.5, 1.99, tileAt), { x: 1, y: 2 });
  assert.equal(lawnCell(3.01, 0.5, tileAt), null);
  assert.equal(lawnCell(-0.01, 0.5, tileAt), null);
  assert.equal(lawnCell(1.5, inside, tileAt, null, { ...t, placementEnabled: false }), null);
});

test('slide ignores seam jitter, but a fresh tap has no sticky previous cell', () => {
  const from = { x: 0, y: 0 }, to = { x: 1, y: 0 };
  assert.equal(lawnCell(1 + t.dragSlopTiles - 0.001, 0.5, tileAt, from), from);
  assert.deepEqual(lawnCell(1 + t.dragSlopTiles + 0.001, 0.5, tileAt, from), to);
  assert.deepEqual(lawnCell(1.001, 0.5, tileAt), to);
});

test('interpolation starts at spawn, and a snag has the same ground track and vertical lift on rotation', () => {
  assert.equal(blend(null, 7.5, 0), 7.5);
  const sh = { kind: 'snag', sx: 3, sy: 5, tx: 7, ty: 3, prevT: 0, t: t.snagFlightSec, dur: t.snagFlightSec };
  const pose = shotPose(sh, 0.5, 16);
  close(pose.x, 5);
  close(pose.y, 4);
  close(pose.liftPx, t.snagArcPx + t.snagLaunchTiles * 8);
  close(shotPose(sh, 1, 16).liftPx, 0);
  close(shotPose(sh, 0, 16).liftPx, t.snagLaunchTiles * 16);
});

for (const hz of [30, 60, 144]) {
  test(`${hz} Hz: same time to contact, arc, smoke density and one buffered order`, () => {
    const input = new WaveInput(), run = dueIn(0.8), smoke = {};
    const shot = { kind: 'thong', x: 0, y: 0, liftTiles: t.thongLaunchTiles, spin: 0, e: { x: 2, y: 1 } };
    const dy = shot.e.y + t.thongLaunchTiles - t.thongFlyerTiles;
    const contactSec = Math.hypot(shot.e.x, dy) / t.thongSpeedTilesPerSec;
    let time = 0, acc = 0, contact = 0, puffs = 0, sends = 0, pressed = false;
    while (time < 1 - 1e-9) {
      const dt = 1 / hz;
      if (!pressed && input.state(run) === 'open') { input.press(run); pressed = true; }
      time += dt;
      puffs += smokeCount(smoke, dt, t.trailPuffsPerSec);
      acc += dt;
      while (acc >= t.simStepSec) {
        acc -= t.simStepSec;
        run.clock += t.simStepSec;
        if (!contact && advanceThong(shot, t.thongFlyerTiles, t.simStepSec)) contact = run.clock - 12;
        if (run.queue.length && run.clock >= run.queue[0].at) run.queue.shift();
        if (input.take(run)) sends++;
      }
      if (!contact) {
        const pose = shotPose(shot, acc / t.simStepSec, 16);
        const elapsed = Math.max(0, time - t.simStepSec);
        close(pose.x, shot.e.x * elapsed / contactSec);
        close(pose.y - pose.liftPx / 16, dy * elapsed / contactSec - t.thongLaunchTiles);
      }
    }
    assert.ok(contact >= contactSec && contact < contactSec + t.simStepSec);
    assert.equal(sends, 1);
    assert.equal(puffs, t.trailPuffsPerSec);
    assert.equal(smokeCount(smoke, 0, t.trailPuffsPerSec), 0);
  });
}

test('a local hit tint cannot be retriggered 1 ms early, even at fast speed', () => {
  const pest = {};
  hitFlash(pest, 1);
  close(pest.flashUntilSec, 1 + t.hitFlashSec);
  hitFlash(pest, 1 + t.flashGapSec - 0.001);
  assert.equal(pest.lastFlashSec, 1);
  const next = 1 + t.flashGapSec + 0.001;
  hitFlash(pest, next);
  close(pest.flashUntilSec, next + t.hitFlashSec);
  assert.ok(t.flashGapSec >= 1 / 3);
});

test('either motion preference or the master switch vetoes impacts; paused shake does not jitter', () => {
  assert.equal(impactsAllowed(false, false), true);
  assert.equal(impactsAllowed(true, false), false);
  assert.equal(impactsAllowed(false, true), false);
  assert.equal(impactsAllowed(false, false, { ...t, impactsEnabled: false }), false);
  const frozen = shakeOffset(t.leakShakePx, 0.123);
  assert.deepEqual(shakeOffset(t.leakShakePx, 0.123), frozen);
  assert.ok(shakeOffset(0, 0.123).every(px => px === 0));
});
