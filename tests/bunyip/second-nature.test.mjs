import test from 'node:test';
import assert from 'node:assert/strict';
import { tuning } from '../../games/bunyip/js/tuning.js';
import { TurnInput, direction, mapGesture } from '../../games/bunyip/js/controls.js';
import { stepTo, position } from '../../games/bunyip/js/motion.js';
import { W, H, FLOOR, WALL, WATER, idx, makeMonster, traceThrow, canKeepWalking } from '../../games/bunyip/js/world.js';

const right = { kind: 'move', dx: 1, dy: 0 };
const left = { kind: 'move', dx: -1, dy: 0 };
const epsilonSec = 0.0001;

test('one latest press: a released tap fires once, on the first legal turn', () => {
  const input = new TurnInput();
  assert.equal(input.press(right, 0, 'KeyD'), right);
  input.endTurn(0);
  input.release('KeyD', 0.01);
  assert.equal(input.press({ kind: 'wait' }, 0.02), undefined);
  assert.equal(input.press(left, 0.03, 7), undefined);
  input.release(7, 0.04);
  assert.equal(input.poll(tuning.turnRecoverySec - epsilonSec), undefined);
  assert.equal(input.poll(tuning.turnRecoverySec), left);
  assert.equal(input.poll(tuning.turnRecoverySec + epsilonSec), undefined);
  assert.equal(input.poll(1), undefined);
});

test('just inside and outside the buffer lifetime, including a missed paint', () => {
  for (const offsetSec of [-epsilonSec, 0, epsilonSec]) {
    const input = new TurnInput();
    input.endTurn(0);
    input.press(left, 0.01, 'KeyA');
    assert.equal(input.poll(0.01 + tuning.actionBufferSec + offsetSec), offsetSec > 0 ? undefined : left);
    if (offsetSec > 0) assert.equal(input.poll(1), undefined, 'no stale hold either');
  }
});

test('cancel drops its own queued press, not a newer finger’s press', () => {
  const input = new TurnInput();
  input.endTurn(0);
  input.press(right, 0.01, 2);
  input.release(2, 0.02, true);
  assert.equal(input.poll(1), undefined);
  input.endTurn(1);
  input.press(right, 1.01, 2);
  input.press(left, 1.02, 3);
  input.release(2, 1.03, true);
  assert.equal(input.poll(1.1), left);
});

test('hold waits, repeats on cadence, follows the newest direction and stops on release', () => {
  const input = new TurnInput();
  const delay = tuning.holdDelaySec, repeat = tuning.repeatIntervalSec;
  input.press(right, 0, 'KeyD');
  assert.equal(input.poll(delay - epsilonSec), undefined);
  assert.deepEqual(input.poll(delay), { ...right, repeat: true });
  assert.equal(input.poll(delay + repeat - epsilonSec), undefined);
  assert.deepEqual(input.poll(delay + repeat), { ...right, repeat: true });
  input.press(left, 1, 5);
  assert.equal(input.poll(1 + delay).dx, -1);
  input.release(5, 2);
  assert.equal(input.poll(2 + delay).dx, 1);
  input.release('KeyD', 2 + delay + repeat - epsilonSec);
  assert.equal(input.poll(3), undefined);
  input.press(right, 4, 7);
  input.release(7, 4 + delay - epsilonSec);
  assert.equal(input.poll(10), undefined);
});

test('a hitch cannot generate a burst of turns; non-movement commands do not repeat', () => {
  const input = new TurnInput();
  input.press(right, 0, 1);
  assert.ok(input.poll(10).repeat);
  assert.equal(input.poll(10.01), undefined);
  for (const kind of ['wait', 'stairs', 'tea']) {
    assert.deepEqual(input.press({ kind }, 11, 2), { kind });
    assert.equal(input.poll(20), undefined);
  }
});

test('buffer and walking switches are independent', () => {
  const input = new TurnInput({ ...tuning, actionBufferEnabled: false });
  input.endTurn(0);
  input.press(left, 0.01, 1);
  assert.equal(input.poll(0.1), undefined);
  assert.ok(input.poll(0.25).repeat);
  const tap = new TurnInput({ ...tuning, holdWalkEnabled: false });
  tap.endTurn(0);
  tap.press(left, 0.01, 1);
  assert.equal(tap.poll(0.1), left);
  assert.equal(tap.poll(0.25), undefined);
});

for (const hz of [30, 60, 144]) {
  test(`${hz} Hz: same steps per second, complete before the next turn`, () => {
    const input = new TurnInput();
    const actor = { x: 0, y: 0 };
    const dt = 1 / hz;
    let count = 0;
    for (let sec = 0; sec < 1; sec += dt) {
      const action = sec === 0 ? input.press(right, sec, 1) : input.poll(sec);
      if (!action) continue;
      const dueSec = count === 0 ? 0 : tuning.holdDelaySec + (count - 1) * tuning.repeatIntervalSec;
      assert.ok(Math.abs(sec - dueSec) <= dt + Number.EPSILON);
      assert.equal(position(actor, sec, false)[0], count);
      stepTo(actor, ++count, 0, sec);
      input.endTurn(sec);
      assert.ok(position(actor, sec + dt, false)[0] > count - 1, 'respond by the next draw');
      assert.equal(position(actor, sec + tuning.turnRecoverySec, false)[0], count);
    }
    assert.equal(count, 7);
  });
}

test('the camera follows an eased tile, and a double-length roll has one origin', () => {
  const actor = { x: 1, y: 2 };
  stepTo(actor, 2, 2, 0);
  const halfSec = tuning.stepDurationSec / 2;
  assert.deepEqual(position(actor, halfSec, false), [1.75, 2]);
  assert.deepEqual(position(actor, halfSec, false, { ...tuning, easedStepEnabled: false }), [1.5, 2]);
  assert.deepEqual(position(actor, 0, true), [2, 2]);
  const snake = makeMonster('hoopsnake', 3, 4);
  stepTo(snake, 4, 4, 1);
  stepTo(snake, 5, 4, 1);
  assert.deepEqual(position(snake, 1, false), [3, 4]);
  assert.deepEqual(position(snake, 1 + tuning.monsterStepDurationSec, false), [5, 4]);
});

test('swipes commit at threshold, long stationary touches are not taps', () => {
  const px = tuning.swipeThresholdPx, sec = tuning.tapTimeoutSec;
  assert.equal(mapGesture(px - 0.01, 0, 0.1, false), undefined);
  assert.deepEqual(mapGesture(px, 0, 0.1, false), [1, 0]);
  assert.deepEqual(mapGesture(-px, px, 0.1, true), [-1, 1]);
  assert.equal(mapGesture(1, 2, sec - epsilonSec, true), 'tap');
  assert.equal(mapGesture(1, 2, sec + epsilonSec, true), undefined);
  assert.equal(mapGesture(px, 0, 0.1, false, { ...tuning, directMapEnabled: false }), undefined);
});

test('a slightly off-axis tap, swipe or throw still goes straight', () => {
  for (const sign of [-1, 1]) {
    assert.deepEqual(direction(4 * sign, 1), [sign, 0]);
    assert.deepEqual(direction(-1, 4 * sign), [0, sign]);
    assert.deepEqual(direction(4 * sign, -2), [sign, -1]);
    assert.deepEqual(mapGesture(40 * sign, -20, 0.05, false), [sign, -1]);
  }
});

function room() {
  const level = { m: new Uint8Array(W * H).fill(FLOOR), monsters: [] };
  return { p: { x: 2, y: 2 }, level, vis: new Uint8Array(W * H) };
}

test('held walking stops at danger, obstructions and aim; nothing auto-attacks', () => {
  const run = room();
  const safe = () => canKeepWalking(run, 1, 0);
  assert.ok(safe());
  for (const tile of [WATER, WALL]) {
    run.level.m[idx(3, 2)] = tile;
    assert.ok(!safe());
  }
  run.level.m[idx(3, 2)] = FLOOR;
  const bear = makeMonster('dropbear', 5, 2);
  run.level.monsters.push(bear);
  assert.ok(safe(), 'out of sight');
  run.vis[idx(5, 2)] = 1;
  assert.ok(!safe());
  bear.hp = 0;
  assert.ok(safe());
  run.throwAim = true;
  assert.ok(!safe());
});

test('throw guide reaches exactly the first living target across water, never through a wall', () => {
  const { level, p } = room();
  const trace = () => traceThrow(level, p, 1, 0);
  const target = makeMonster('snake', p.x + tuning.throwRangeTiles, p.y);
  level.monsters.push(target);
  level.m[idx(3, 2)] = WATER;
  assert.equal(trace().hit, target);
  target.x++;
  assert.equal(trace().hit, null);
  assert.equal(trace().path.length, tuning.throwRangeTiles);
  const first = makeMonster('dingo', 4, 2);
  level.monsters.push(first);
  assert.deepEqual(trace(), { path: [[3, 2], [4, 2]], hit: first });
  first.hp = 0;
  level.m[idx(5, 2)] = WALL;
  assert.deepEqual(trace(), { path: [[3, 2], [4, 2]], hit: null });
  level.m[idx(3, 2)] = WALL;
  assert.deepEqual(trace(), { path: [], hit: null });
});
