import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachInput } from '../../games/surf/js/input.js';
import { Game } from '../../games/surf/js/game/play.js';
import { createPlayer } from '../../games/surf/js/audio/youtube.js';
import { blend, motionAt } from '../../games/surf/js/render/motion.js';
import { tuning } from '../../games/surf/js/tuning.js';

function disable(t, pattern) {
  const before = pattern.enabled;
  pattern.enabled = false;
  t.after(() => { pattern.enabled = before; });
}

// Exercise the actual listeners, including cancellation and capture ownership.
function controls(t, handlers = {}) {
  const keys = globalThis.window = new EventTarget();
  const captured = new Set();
  const pad = Object.assign(new EventTarget(), {
    clientWidth: 390,
    setPointerCapture: id => captured.add(id),
    hasPointerCapture: id => captured.has(id),
    releasePointerCapture: id => captured.delete(id),
  });
  const steps = [], lanes = [];
  const input = attachInput(pad, {
    move: d => steps.push(d), setLane: l => lanes.push(l), pause() {}, ...handlers,
  });
  t.after(() => { input.detach(); delete globalThis.window; });
  const send = (target, type, sec, props) => {
    const event = Object.assign(new Event(type), props);
    Object.defineProperty(event, 'timeStamp', { value: sec * 1000 });
    target.dispatchEvent(event);
  };
  return {
    input, steps, lanes, captured,
    touch(type, x, id = 1, y = 200) {
      send(pad, type, 0, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y });
      if (['pointerup', 'pointercancel', 'lostpointercapture'].includes(type)) captured.delete(id);
    },
    key: (type, code, sec = 0, repeat = false) => send(keys, type, sec, { code, repeat }),
    mouse: (sec, x, dx) => send(pad, 'pointermove', sec, { pointerType: 'mouse', clientX: x, movementX: dx, movementY: 1 }),
  };
}

test('swipe commits once at the threshold, not on lift; independent thumb taps still work', t => {
  const { steps, touch } = controls(t);
  const { triggerPx } = tuning.swipe;
  touch('pointerdown', 60);
  touch('pointermove', 60 + triggerPx - 1);
  assert.deepEqual(steps, []);
  touch('pointermove', 60 + triggerPx + 1);
  assert.deepEqual(steps, [1]);
  touch('pointerdown', 40, 2);
  touch('pointerup', 40, 2);
  touch('pointermove', 20);
  touch('pointerup', 20);
  assert.deepEqual(steps, [1, -1]);
  touch('pointerdown', 300);
  touch('pointerup', 300 - triggerPx); // coalesced flick
  assert.deepEqual(steps, [1, -1, -1]);
});

test('pause, lost capture, cancellation, blur and teardown drop unfinished taps', t => {
  const { input, captured, steps, touch, key } = controls(t);
  for (const reason of ['pointercancel', 'lostpointercapture']) {
    touch('pointerdown', 40);
    touch(reason, 40);
    touch('pointerup', 40);
  }
  touch('pointerdown', 40);
  window.dispatchEvent(new Event('blur'));
  touch('pointerup', 40);
  touch('pointerdown', 40);
  input.setPaused(true);
  assert.equal(captured.size, 0);
  key('keydown', 'KeyD');
  touch('pointerdown', 300, 2);
  input.setPaused(false);
  touch('pointerup', 40);
  touch('pointerup', 300, 2);
  touch('pointerdown', 40);
  input.detach();
  assert.equal(captured.size, 0);
  touch('pointerup', 40);
  key('keydown', 'ArrowLeft');
  assert.deepEqual(steps, []);
});

test('swipe comparison switch waits for lift', t => {
  disable(t, tuning.swipe);
  const { steps, touch } = controls(t);
  touch('pointerdown', 40);
  touch('pointermove', 90);
  assert.deepEqual(steps, []);
  touch('pointerup', 90);
  assert.deepEqual(steps, [1]);
});

test('a released key keeps its lane through jitter just inside guardSec, not just outside', t => {
  const { key, mouse, lanes, steps } = controls(t);
  const { guardSec } = tuning.handoff;
  key('keydown', 'KeyA');
  key('keydown', 'KeyA', 0.01, true);
  key('keyup', 'KeyA', 0.02);
  assert.deepEqual(steps, [-1]);
  mouse(guardSec - 0.001, 350, 1);
  mouse(guardSec + 0.001, 350, 0); // vertical motion is not a steering request
  assert.deepEqual(lanes, []);
  mouse(guardSec + 0.001, 351, 1);
  assert.deepEqual(lanes, [2]);
});

test('a deliberate sweep can take over immediately; small boundary crossings do not chatter', t => {
  const { touch, key, mouse, lanes, input } = controls(t);
  const { takeoverPx, boundaryPx } = tuning.handoff;
  touch('pointerdown', 40);
  touch('pointerup', 40);
  mouse(0.01, 300, takeoverPx - 1);
  mouse(0.02, 299, -1);
  assert.deepEqual(lanes, []);
  mouse(0.03, 301, 2);
  mouse(0.04, 260 - boundaryPx + 1, -46);
  assert.deepEqual(lanes, [2]);
  mouse(0.05, 260 - boundaryPx - 1, -2);
  assert.deepEqual(lanes, [2, 1]);
  key('keydown', 'ArrowLeft', 0.06);
  input.setPaused(true);
  input.setPaused(false);
  mouse(0.07, 254, 1);
  assert.deepEqual(lanes, [2, 1, 1]);
});

test('handoff comparison switch restores direct thirds', t => {
  disable(t, tuning.handoff);
  const { key, mouse, lanes } = controls(t);
  key('keydown', 'ArrowRight');
  mouse(0.001, 60, 1);
  assert.deepEqual(lanes, [0]);
});

const item = (t, lane, kind = 'pulse') => ({ t, lane, kind });

test('a press starts immediately, finishes even if released and never restarts on repeat', t => {
  const g = new Game({ items: [] });
  const { key } = controls(t, { move: dir => g.move(dir, 0) });
  const duration = tuning.carve.travelSecPerLane;
  key('keydown', 'ArrowLeft');
  key('keyup', 'ArrowLeft', 0.001);
  g.update(0.001);
  assert.ok(g.lanePos < 1);
  g.setLane(0, duration / 2); // mouse stays in the same third
  g.update(duration - 0.001);
  assert.ok(g.lanePos > 0 && g.lanePos < 0.01);
  g.update(duration + 0.001);
  assert.equal(g.lanePos, 0);
  g.update(1);
  assert.equal(g.lanePos, 0);
});

test('reversal uses the exact in-flight position, and pause spends no song time', t => {
  const g = new Game({ items: [item(0.1, 1)] });
  const { input, key } = controls(t, { move: dir => g.move(dir, g.lastT) });
  const half = tuning.carve.travelSecPerLane / 2;
  g.move(1, 0);
  g.move(-1, half);
  assert.equal(g.lanePos, 1.625);
  input.setPaused(true);
  key('keydown', 'KeyA', 10);
  input.setPaused(false);
  g.update(half);
  assert.equal(g.lanePos, 1.625);
  g.update(half + 0.001);
  assert.ok(g.lanePos < 1.625);
  g.update(0.2);
  assert.equal(g.lanePos, 1);
  assert.equal(g.collected, 1);
});

test('a coarse tempo player does not credit wall time spent paused to the next carve', async t => {
  let wallMs = 0;
  t.mock.method(performance, 'now', () => wallMs);
  // Stand in for the iframe API. Its next raw timestamp has not arrived yet.
  class Player {
    constructor(host, { events }) {
      this.events = events;
      queueMicrotask(events.onReady);
    }
    getCurrentTime() { return 12; }
    playVideo() { this.events.onStateChange({ data: 1 }); }
    pauseVideo() { this.events.onStateChange({ data: 2 }); }
  }
  globalThis.window = { YT: { Player, PlayerState: { PLAYING: 1 } } };
  globalThis.document = { createElement: () => ({}) };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const player = await createPlayer({ replaceChildren() {} }, 'test');
  player.play();
  assert.equal(player.time(), 12);
  wallMs += 50;
  assert.equal(player.time(), 12.05);
  player.pause();
  wallMs += 10000;
  player.play();
  assert.equal(player.time(), 12);
});

test('a new ride (Surf has no death) inherits no motion, contacts, flow or queued input', t => {
  const old = new Game({ items: [item(0, 1)] });
  const { input, touch } = controls(t);
  old.move(-1, 0);
  touch('pointerdown', 40);
  input.detach();
  const fresh = new Game({ items: [item(0, 1)] });
  fresh.update(-3);
  assert.equal(fresh.lanePos, 1);
  assert.equal(fresh.lane, 1);
  assert.equal(fresh.flow, 0);
  assert.deepEqual(fresh.drainEvents(), []);
  fresh.update(0);
  assert.equal(fresh.collected, 1);
});

test('linear comparison still uses elapsed song time, not frames', t => {
  disable(t, tuning.carve);
  const g = new Game({ items: [] });
  g.move(1, 0);
  g.update(0.05);
  assert.ok(Math.abs(g.lanePos - (1 + 0.05 * tuning.carve.linearLanesPerSec)) < 1e-12);
});

function graze(gap, kind) {
  const g = new Game({ items: [item(0, 1, kind)] });
  // Place the board between lanes, just either side of a contact boundary.
  g.lanePos = g.fromLane = 1 + gap;
  g.update(0);
  return kind === 'pulse' ? g.collected : g.shardsHit;
}

test('a pulse catches by its glow, a shard only by its core; no double hit at a lane divider', () => {
  const { pulseRadiusLanes, shardRadiusLanes } = tuning.contact;
  for (const [kind, reach] of [['pulse', pulseRadiusLanes], ['shard', shardRadiusLanes]]) {
    assert.equal(graze(reach - 0.001, kind), 1);
    assert.equal(graze(reach + 0.001, kind), 0);
  }
  const g = new Game({ items: [item(0, 1, 'shard'), item(0, 2, 'shard')] });
  g.lanePos = g.fromLane = 1.5;
  g.update(0);
  assert.equal(g.shardsHit, 0);
});

test('contact comparison switch restores the shared reach', t => {
  disable(t, tuning.contact);
  assert.equal(graze(0.6, 'pulse'), 0);
  assert.equal(graze(0.45, 'shard'), 1);
});

test('an input after the beat cannot change it, even with no intervening draw', () => {
  const g = new Game({ items: [item(0.1, 1), item(0.22, 2)] });
  g.update(0);
  g.move(1, 0.101);
  g.update(0.3);
  g.update(0.2); // a coarse media clock can correct backwards
  g.update(0.3);
  assert.equal(g.collected, 2);
  assert.equal(g.drainEvents().length, 2);
});

test('shard kick and edge tint stop at their own deadlines; a paused or reset ride starts quiet', t => {
  const { kickSec, flashSec } = tuning.motion;
  const amplitude = fx => Math.hypot(fx.xUnits, fx.yUnits);
  assert.ok(amplitude(motionAt(kickSec - 0.001, false)) > 0);
  assert.equal(amplitude(motionAt(kickSec + 0.001, false)), 0);
  assert.ok(motionAt(flashSec - 0.001, false).flashRatio > 0);
  assert.equal(motionAt(flashSec + 0.001, false).flashRatio, 0);
  for (const fx of [motionAt(Infinity, false), motionAt(0, true)]) {
    assert.equal(amplitude(fx), 0);
    assert.equal(fx.flashRatio, 0);
  }
  disable(t, tuning.motion);
  assert.deepEqual(motionAt(0, false), { reduced: true, xUnits: 0, yUnits: 0, flashRatio: 0 });
});

test('lens, sky, camera and particle decay follow elapsed seconds at every refresh rate', () => {
  const { lensPerSec, skyPerSec, chasePerSec, particleDragPerSec } = tuning.motion;
  for (const rate of [lensPerSec, skyPerSec, chasePerSec, particleDragPerSec]) {
    for (const fps of [30, 60, 144]) {
      let residual = 1;
      for (let sec = 0; sec < 0.5; sec += 1 / fps) {
        residual *= 1 - blend(rate, Math.min(1 / fps, 0.5 - sec));
      }
      assert.ok(Math.abs(residual - Math.exp(-rate * 0.5)) < 1e-12);
    }
  }
});

for (const fps of [30, 60, 144, 1]) {
  test(`beat and surge judgements are exact at ${fps} Hz, including a 1 ms near miss`, () => {
    const g = new Game({
      items: [item(0.25, 0), item(0.5, 1), item(0.75, 2), item(1, 1, 'shard'), item(1, 2, 'shard'), item(1.25, 1)],
      frameAt: sec => ({ surge: sec >= 0.75 && sec < 0.751 }),
    });
    // From rest the pulse edge is crossed at ~30 ms. Approach in 31, 29,
    // then 31 ms; thread the two shards on the way back to the centre.
    const turns = [[0.219, 0], [0.471, 1], [0.719, 2], [0.968, 1]];
    for (let sec = 0; sec < 2; sec += 1 / fps) {
      while (turns.length && turns[0][0] <= sec) {
        const [at, lane] = turns.shift();
        g.setLane(lane, at);
      }
      g.update(sec);
    }
    g.update(2);
    assert.deepEqual(g.drainEvents().map(e => e.kind), ['collect', 'miss', 'collect', 'collect']);
    assert.deepEqual(g.results(), { score: 463, accuracy: 0.75, bestFlow: 2, collected: 3, pulses: 4, shardsHit: 0 });
  });
}
