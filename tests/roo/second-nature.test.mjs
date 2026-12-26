import assert from 'node:assert/strict';
import test from 'node:test';
import { Boxer, slip } from '../../games/roo/js/boxer.js';
import { FightClock } from '../../games/roo/js/clock.js';
import { inputCode } from '../../games/roo/js/input.js';
import { tuning } from '../../games/roo/js/tuning.js';

const { swipe, punch, buffer, evade, clock } = tuning;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
const unexpected = kind => assert.fail(`Unexpected contact: ${kind}`);

function ring() {
  const hits = [], starts = [];
  const p = new Boxer(() => starts.push(p.st));
  const step = dt => p.step(dt, kind => hits.push(kind));
  return { p, step, starts, hits };
}

test('crossing the swipe threshold fires on movement, never again on lift', () => {
  const { p, starts } = ring();
  p.startTouch(1, 100, 100);
  p.moveTouch(1, 100 - swipe.thresholdPx + 1, 100);
  assert.equal(starts.length, 0);
  p.moveTouch(1, 100 - swipe.thresholdPx, 100);
  assert.equal(p.dodge, -1);
  assert.ok(p.avoids('kick'));
  p.moveTouch(1, 100, 20);
  p.moveTouch(1, 100, 100, true);
  assert.equal(p.move, null);
  assert.equal(starts.length, 1);
});

test('fingers are independent; tap, final-sample swipe and cancellation stay distinct', () => {
  const { p, starts } = ring();
  for (const id of [1, 2, 3]) p.startTouch(id, 0, 0);
  p.fingers.delete(3);
  p.moveTouch(3, 0, 0, true);
  p.moveTouch(2, 0, swipe.thresholdPx + 1, true);
  p.moveTouch(1, 0, swipe.thresholdPx - 1, true);
  assert.equal(p.move.kind, 'jab');
  assert.equal(p.queued, null);
  assert.ok(p.avoids('magpie'));
  assert.equal(starts.length, 2);
});

test('physical keys take precedence; key-only devices can strike and release guard', () => {
  assert.equal(inputCode({ code: 'KeyJ', key: 'k' }), 'KeyJ');
  assert.equal(inputCode({ code: '', key: 'k' }), 'KeyK');
  assert.equal(inputCode({ key: ' ' }), 'Space');
  assert.equal(inputCode({ key: '2' }), 'Digit2');
  const p = new Boxer();
  p.guards.add('Space');
  p.guards.add(42);
  p.guards.delete(inputCode({ key: ' ' }));
  assert.ok(p.block);
  p.guards.delete(42);
  assert.equal(p.block, false);
});

for (const offsetSec of [-0.001, 0, 0.001]) {
  test(`released jab queued ${(buffer.windowSec + offsetSec).toFixed(3)}s before recovery`, () => {
    const { p, starts, hits, step } = ring();
    const lead = buffer.windowSec + offsetSec;
    p.press('hook');
    step(punch.hook.durationSec - lead);
    p.startTouch(7, 0, 0);
    p.moveTouch(7, 0, 0, true);
    assert.equal(starts.length, 1, 'no sound or stamina cost until execution');
    step(lead + 0.012);
    if (offsetSec <= 0) {
      assert.equal(p.move.kind, 'jab');
      near(p.move.elapsedSec, 0.012);
    } else assert.equal(p.move, null);
    step(1);
    assert.deepEqual(hits, offsetSec <= 0 ? ['hook', 'jab'] : ['hook']);
    assert.equal(starts.length, hits.length);
  });
}

test('the last tap wins once; the buffer cannot spend a pie or override a clinch', () => {
  const { p, hits, starts, step } = ring();
  p.press('jab');
  step(punch.jab.durationSec - 0.1);
  const st = p.st;
  p.press('hook');
  p.press('shove');
  assert.equal(p.press('eat'), false);
  assert.equal(p.st, st);
  step(0.1);
  assert.equal(p.move.kind, 'shove');
  near(p.st, st + 0.1 * tuning.stamina.regenStaminaPerSec - punch.shove.costStamina);
  step(0.3);
  p.press('jab');
  p.clinch(true);
  assert.equal(p.press('hook'), false);
  assert.equal(p.press('eat'), false);
  p.press('shove');
  step(punch.break.durationSec - 0.08);
  p.press('shove');
  p.clinch(false);
  step(1);
  assert.deepEqual(hits, ['jab', 'shove', 'shove']);
  assert.equal(starts.length, 3);
});

test('a pause clears held block, pending fingers and follow-up, not the committed punch', () => {
  const { p, step, hits } = ring();
  p.press('jab');
  step(0.15);
  p.press('hook');
  p.guards.add('ShiftLeft');
  p.startTouch(5, 10, 10);
  p.clearInput();
  assert.equal(p.block, false);
  assert.equal(p.queued, null);
  near(p.move.elapsedSec, 0.15);
  step(0.2);
  p.moveTouch(5, 10, 10, true);
  step(1);
  assert.deepEqual(hits, ['jab']);
});

test('KO, rematch and round break cannot leak a strike, slip, guard or late pointerup', () => {
  const p = new Boxer();
  p.press('hook');
  p.step(0.02, unexpected);
  p.press('duck');
  p.guards.add(3);
  p.startTouch(4, 10, 10);
  p.ko = true;
  p.finish();
  assert.equal(p.press('shove'), false);
  p.step(1, unexpected);
  p.reset();
  p.moveTouch(4, 10, 10, true);
  assert.equal(p.block || p.avoids('swipe'), false);
  assert.equal(p.st, tuning.stamina.maxStamina);
  p.step(1, unexpected);
  p.press('jab');
  p.step(0.2, kind => assert.equal(kind, 'jab'));
  p.press('hook');
  assert.ok(p.queued);
  p.finish();
  p.step(1, unexpected);
  p.reset();
  p.press('shove');
  p.stop();
  p.step(1, unexpected);
});

for (const kind of ['jab', 'hook', 'shove']) {
  test(`${kind}: immediate extension, single contact at full reach and full recovery`, () => {
    const { p, hits, step } = ring();
    p.press(kind);
    const { contactSec, durationSec } = punch[kind];
    assert.ok(p.extension(1 / 144) > 0, 'visible before the first fixed tick');
    step(contactSec - 0.001);
    assert.deepEqual(hits, []);
    step(0.001);
    assert.deepEqual(hits, [kind]);
    near(p.extension(), 1);
    step(0.001);
    assert.ok(p.extension() < 1);
    step(durationSec - contactSec - 0.001);
    assert.equal(p.extension(), 0);
    assert.deepEqual(hits, [kind]);
  });
}

test('tired strikes slow both phases; a rush changes cost only when the next move starts', () => {
  const { p, hits, step } = ring();
  p.st = 0;
  p.press('hook');
  assert.ok(p.move.weak);
  near(p.move.durationSec, punch.hook.durationSec * punch.tiredDurationRatio);
  near(p.move.contactSec, punch.hook.contactSec * punch.tiredDurationRatio);
  step(p.move.durationSec - 0.05);
  p.press('hook');
  p.vegT = 1;
  step(0.05);
  assert.equal(p.move.weak, false);
  assert.equal(p.st, tuning.stamina.maxStamina);
  step(1);
  assert.deepEqual(hits, ['hook', 'hook']);
});

test('a last-instant slip beats the kick; recovery is vulnerable and cannot be refreshed early', () => {
  const { p, step } = ring();
  p.press('dodgeR');
  assert.ok(p.avoids('kick') && p.avoids('grab') && !p.avoids('magpie'));
  step(evade.dodgeSec - evade.dodgeRecoverySec - 0.001);
  assert.ok(p.avoids('kick'));
  step(0.002);
  assert.equal(p.avoids('kick'), false);
  assert.equal(p.press('dodgeL'), false);
  step(evade.dodgeRecoverySec - 0.001);
  assert.equal(p.press('dodgeL'), true);
});

test('duck protects against swipes, not kicks or grabs; magpies check the entire duck', () => {
  const { p, step } = ring();
  p.press('duck');
  assert.ok(!p.avoids('kick') && !p.avoids('grab'));
  step(evade.duckSec - evade.duckRecoverySec - 0.001);
  assert.ok(p.avoids('swipe') && p.avoids('cheap'));
  step(0.002);
  assert.ok(!p.avoids('swipe') && p.avoids('magpie'));
  step(evade.duckRecoverySec);
  assert.equal(p.avoids('magpie'), false);
});

test('camera leaves centre immediately, holds and returns without residual drift', () => {
  for (const duration of [evade.duckSec, evade.dodgeSec]) {
    assert.equal(slip(duration, duration), 0);
    assert.ok(slip(duration - 1 / 144, duration) > 0);
    near(slip(duration - evade.outSec, duration), 1);
    near(slip(evade.returnSec, duration), 1);
    near(slip(evade.returnSec / 2, duration), 0.5);
    assert.equal(slip(-0.001, duration), 0);
  }
});

test('hit stop consumes exact real seconds and never catches up a suspended tab', () => {
  const c = new FightClock();
  c.hitstopSec = clock.hitstopSec;
  c.advance(clock.hitstopSec - 0.001, unexpected);
  near(c.hitstopSec, 0.001);
  c.advance(0.002, unexpected);
  near(c.previewSec, 0.001);
  c.slowSec = clock.lossSlowSec;
  c.hitstopSec = clock.hookHitstopSec;
  c.reset();
  let elapsed = 0;
  c.advance(60, dt => { elapsed += dt; });
  near(elapsed, clock.maxCatchUpSec);
  near(c.previewSec, 0);
});

test('30, 60 and 144 Hz produce the same contacts, stamina and defence through both stops', () => {
  const replay = hz => {
    const c = new FightClock(), p = new Boxer(), trace = [];
    let wall = 0, sim = 0;
    function until(target) {
      while (wall < target) {
        const next = Math.min(wall + 1 / hz, target);
        c.advance(next - wall, dt => {
          sim += dt;
          p.step(dt, kind => {
            c.hitstopSec = kind === 'hook' ? clock.hookHitstopSec : clock.hitstopSec;
            near(p.extension(0, true), 1);
            trace.push([kind, sim, p.avoids('kick'), p.st]);
          });
        });
        wall = next;
      }
    }
    p.press('jab');
    p.press('dodgeL');
    until(0.2);
    p.press('hook');
    until(1);
    assert.deepEqual(trace.map(t => t[0]), ['jab', 'hook']);
    near(sim + c.previewSec, 1 - clock.hitstopSec - clock.hookHitstopSec);
    return [trace, p.st, p.move, p.dodgeT];
  };
  const baseline = replay(60);
  for (const hz of [30, 144]) assert.deepEqual(replay(hz), baseline);
});

test('sub-step presses are judged at their actual age, not the last repaint', () => {
  for (const hz of [30, 60, 144]) {
    for (const margin of [-0.001, 0.001]) {
      const c = new FightClock(), { p, hits, step } = ring();
      function advance(seconds) {
        while (seconds > 0) {
          const dt = Math.min(seconds, 1 / hz);
          c.advance(dt, step);
          seconds -= dt;
        }
      }
      advance(0.005);
      p.press('jab', c.previewSec);
      near(p.extension(c.previewSec), 0);
      advance(punch.jab.durationSec - buffer.windowSec + margin);
      p.startTouch(1, 0, 0);
      p.moveTouch(1, 0, -40, false, c.previewSec);
      advance(1);
      assert.deepEqual(hits, margin > 0 ? ['jab', 'hook'] : ['jab'], `${hz} Hz, margin ${margin}`);
    }
  }
});

test('the five comparison switches disable their patterns independently', () => {
  function off(pattern, compare) {
    pattern.enabled = false;
    try { compare(); } finally { pattern.enabled = true; }
  }
  off(swipe, () => {
    const p = new Boxer();
    p.startTouch(1, 0, 0);
    p.moveTouch(1, 0, -40);
    assert.equal(p.move, null);
    p.moveTouch(1, 0, -40, true);
    assert.equal(p.move.kind, 'hook');
  });
  off(buffer, () => {
    const { p, step, hits } = ring();
    p.press('jab'); step(0.25); p.press('hook'); step(1);
    assert.deepEqual(hits, ['jab']);
  });
  off(punch, () => {
    const p = new Boxer();
    p.press('hook');
    near(p.move.contactSec, punch.hook.durationSec / 2);
  });
  off(evade, () => {
    const p = new Boxer();
    p.press('dodgeR');
    assert.equal(p.avoids('kick'), false);
    p.step(evade.originalKickStartupSec + 0.001, unexpected);
    assert.equal(p.avoids('kick'), true);
  });
  off(clock, () => {
    let elapsed = 0;
    new FightClock().advance(0.001, dt => { elapsed += dt; });
    near(elapsed, 0.001);
  });
});
