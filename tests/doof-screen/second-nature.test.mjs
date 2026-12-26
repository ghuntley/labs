import test from 'node:test';
import assert from 'node:assert/strict';
import { createControls, dragSteer } from '../../games/doof-screen/input.js';
import { advance, BAR, HZ, callPreview, bufferOpen, nudge, onBeat, shoveWarning,
  startSet, switchMeme, timeSec } from '../../games/doof-screen/set.js';
import { tuning } from '../../games/doof-screen/tuning.js';

const fresh = () => startSet({ pole: 0, panels: 0, tape: 0, bank: 0 }, 17);
const barSec = BAR / HZ, edgeSec = .0001;
const refreshRates = [30, 60, 144];
function until(s, targetSec, hz = 60, steer = 0) {
  while (!s.end && targetSec - timeSec(s) > 1e-9) {
    advance(s, Math.min(1 / hz, targetSec - timeSec(s)), steer);
  }
}
function answered(earlySec, hz) {
  const s = fresh();
  switchMeme(s, s.cue.id);
  until(s, barSec - earlySec, hz);
  return s;
}
function disable(t, name) {
  const original = tuning[name];
  t.after(() => { tuning[name] = original; });
  tuning[name] = false;
}

test('rolling keys, pads and a drag restores the last held direction without replaying a tap', t => {
  const input = createControls();
  input.press('KeyA', 'left');
  input.press(1, 'right');
  input.press(2, 'm3');
  input.press(3, 'scene', 160);
  assert.equal(input.press('KeyA', 'left'), false, 'no repeat or reordering');
  assert.equal(input.steer, 1);
  input.drag(3, 90, 320);
  assert.equal(input.steer, -1);
  input.press('KeyD', 'right');
  input.drag(3, 91, 320);
  assert.equal(input.steer, 1, 'tiny movement of the older drag cannot steal control');
  assert.equal(input.release('KeyD'), undefined, 'right pad is still held by touch');
  assert.equal(input.steer, -1);
  input.drag(3, 160, 320);
  assert.equal(input.steer, 1, 'a neutral finger does not block the pad');
  disable(t, 'newestInputEnabled');
  assert.equal(input.steer, 0);
  assert.equal(input.release(1), 'right');
  assert.equal(input.steer, -1);
  input.release('KeyA');
  assert.equal(input.steer, 0);
});

test('thumb travel is symmetric and continuous outside the dead zone and reaches full torque', t => {
  for (const width of [320, 390, 1280]) {
    const travel = Math.min(width * tuning.dragTravelWidthRatio, tuning.dragTravelPx);
    const edge = travel * tuning.dragDeadZoneRatio;
    for (const sign of [-1, 1]) {
      const steer = px => sign * dragSteer(px * sign, width);
      assert.equal(Math.abs(steer(edge - .01)), 0);
      assert.ok(steer(edge + .01) > 0 && steer(edge + .01) < .001);
      assert.ok(steer(travel / 2) > 0 && steer(travel / 2) < .5);
      assert.equal(steer(travel), 1);
      assert.equal(steer(2 * travel), 1);
    }
  }
  disable(t, 'shapedDragEnabled');
  assert.equal(dragSteer(tuning.dragTravelPx / 2, 1280), .5);
});

test('countersteer brakes either way, never auto-centres, and ends immediately on release', t => {
  function push(speed, steer) {
    const s = fresh();
    until(s, .25);
    s.speed = speed;
    advance(s, .075, steer);
    return s;
  }
  const signs = [-1, 1];
  const braked = signs.map(dir => push(1.1 * dir, -dir));
  const drift = push(1, 0), drive = push(-1, -1);
  const released = structuredClone(braked[0]);
  advance(released, .05, 0);
  disable(t, 'countersteerEnabled');
  signs.forEach((dir, i) => {
    const old = push(1.1 * dir, -dir);
    assert.ok(braked[i].speed * dir >= 0, 'extra torque stops at zero');
    assert.ok(braked[i].speed * dir < old.speed * dir);
    assert.ok(braked[i].tilt * dir < old.tilt * dir);
  });
  assert.deepEqual(drift, push(1, 0));
  assert.deepEqual(drive, push(-1, -1));
  advance(braked[0], .05, 0);
  assert.deepEqual(released, braked[0]);
});

for (const hz of refreshRates) {
  test(`${hz} Hz: sub-step press time grades both edges of Perfect, not the previous paint`, () => {
    for (const sign of [-1, 1]) for (const offset of [-edgeSec, 0, edgeSec]) {
      const s = fresh();
      until(s, tuning.beatSec + sign * (tuning.perfectWindowSec + offset), hz);
      assert.equal(onBeat(s), offset <= 0);
      switchMeme(s, s.cue.id);
      assert.equal(s.hit, offset <= 0 ? 'Perfect' : 'Good');
    }
  });

  test(`${hz} Hz: next-call preview and buffer boundaries; a released tap pays once on the downbeat`, () => {
    const preview = answered(tuning.callPreviewSec + edgeSec, hz);
    assert.equal(callPreview(preview), null);
    advance(preview, 2 * edgeSec);
    assert.equal(callPreview(preview), preview.bars[1]);
    for (const offset of [-edgeSec, 0, edgeSec]) {
      const s = answered(tuning.callBufferSec + offset, hz);
      const input = createControls(), next = s.bars[1].id;
      assert.equal(bufferOpen(s), offset <= 0);
      input.press(1, `m${next}`);
      switchMeme(s, next);
      input.release(1);
      assert.equal(s.live, next, 'LED responds on down');
      assert.equal(s.hits, 1, 'no early payout');
      until(s, barSec, hz);
      assert.equal(s.queued, null);
      assert.equal(s.hit, offset <= 0 ? 'Perfect' : '');
      assert.equal(s.hits, offset <= 0 ? 2 : 1);
      switchMeme(s, next);
      assert.equal(s.hits, 2);
      assert.equal(s.streak, 2);
      assert.equal(s.mates, 1);
    }
  });

  test(`${hz} Hz: warnings lead the actual shove, yield to Save it and expire on the bar`, () => {
    const s = fresh();
    until(s, barSec - .1, hz);
    assert.equal(shoveWarning(s), null, 'no warning for calm warmup');
    until(s, 2 * barSec - tuning.warningLeadSec - edgeSec, hz);
    assert.equal(shoveWarning(s), null);
    advance(s, 2 * edgeSec);
    const incoming = shoveWarning(s);
    assert.equal(incoming, s.bars[2]);
    assert.equal(incoming.event, 'Gust');
    s.tilt = tuning.saveTilt;
    assert.equal(shoveWarning(s), null);
    s.tilt = 0;
    until(s, 2 * barSec, hz);
    assert.equal(s.cue, incoming);
    assert.equal(shoveWarning(s), null);
  });
}

test('a newer switch cancels the tap; neither an unanswered call nor the final bar can queue', t => {
  const s = answered(.05);
  switchMeme(s, s.bars[1].id);
  assert.ok(s.queued);
  switchMeme(s, s.cue.id);
  until(s, barSec);
  assert.equal(s.hits, 1);
  until(s, barSec * 2 - .05);
  assert.equal(callPreview(s), null);
  switchMeme(s, s.bars[2].id);
  assert.equal(s.pop.type, 'miss');
  until(s, barSec * 2);
  assert.equal(s.hits, 1);
  s.cue = s.bars.at(-1);
  s.tick = BAR * s.bars.length - 1;
  switchMeme(s, s.cue.id);
  assert.equal(callPreview(s), null);
  assert.equal(shoveWarning(s), null);
  disable(t, 'callBufferEnabled');
  const off = answered(.05);
  switchMeme(off, off.bars[1].id);
  until(off, barSec);
  assert.equal(off.hits, 1);
  disable(t, 'warningEnabled');
  until(off, barSec * 2 - .05);
  assert.equal(shoveWarning(off), null);
});

test('pause drops pending and held input, not the already earned hit or the set clock', () => {
  const input = createControls(), s = answered(.047);
  input.press('KeyD', 'right');
  input.press(2, 'm0');
  switchMeme(s, s.bars[1].id);
  assert.ok(s.queued);
  const before = timeSec(s);
  input.clear(s);
  assert.equal(input.steer, 0);
  assert.equal(input.has(2), false);
  assert.equal(s.queued, null);
  assert.equal(timeSec(s), before);
  advance(s, .05, input.steer);
  assert.equal(s.hits, 1);
  assert.equal(s.hit, '');
});

test('death discards a pending tap, terminal state freezes and replay starts empty', () => {
  const s = answered(.05);
  switchMeme(s, s.bars[1].id);
  s.tilt = tuning.crashTilt;
  s.speed = 1;
  advance(s, .1);
  assert.equal(s.end, 'crash');
  assert.equal(s.queued, null);
  const result = structuredClone(s);
  advance(s, 1, -1);
  switchMeme(s, s.bars[1].id);
  assert.deepEqual(s, result);
  const replay = fresh();
  until(replay, barSec);
  assert.equal(replay.hits, 0);
  assert.equal(replay.queued, null);
});

test('the same inter-paint tap, overlap, reversal and release produce identical physics at 30/60/144 Hz', () => {
  const states = refreshRates.map(hz => {
    const s = fresh(), input = createControls();
    const events = [
      [.011, 'KeyA', 'left'], [.027, 'KeyA'], [.13, 1, 'right'], [.32, 'KeyA', 'left'],
      [.491, 'KeyA'], [.507, 1], [.79, 2, 'left'], [.9, 2],
    ];
    let nowSec = 0;
    const sample = sec => { advance(s, sec - nowSec, input.steer); nowSec = sec; };
    for (let paintSec = 1 / hz; paintSec < 1; paintSec += 1 / hz) {
      while (events.length && events[0][0] <= paintSec) {
        const [at, source, id] = events.shift();
        sample(at);
        if (id) { input.press(source, id); nudge(s, input.steer); }
        else input.release(source);
      }
      sample(paintSec);
    }
    sample(1);
    assert.equal(s.tick, HZ);
    return [s.tilt, s.speed, s.score, s.juice];
  });
  assert.deepEqual(states[0], states[1]);
  assert.deepEqual(states[0], states[2]);
  const stalled = fresh();
  advance(stalled, 20);
  assert.equal(timeSec(stalled), tuning.maxCatchUpSec);
});
