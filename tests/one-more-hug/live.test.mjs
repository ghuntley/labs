import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { neighbors, NightShift, packet } from '../../games/one-more-hug/js/live.js';
import { Night, cues } from '../../games/one-more-hug/js/night.js';

const mode = registry.get('one-more-hug').liveModes['nursery-v1'];
const start = packet(new Night(), 1);
const earned = { ...start, stars: 5, perfect: 3 };

test('only closed, monotone, bounded samples, including coalesced hits, pass nursery-v1', () => {
  assert.equal(mode.max, 4);
  assert.ok(mode.validate(start));
  assert.ok(mode.validate(earned, start));
  assert.ok(mode.validate({ ...start, run: 2 }, earned));
  const patches = [null, {}, [], { ...earned, name: 'fox' }, { ...earned, stars: 2 }, { ...earned, run: 0 },
    { ...earned, perfect: 4 }, { ...earned, stars: 21 }, { ...earned, hugging: 1 }, { ...earned, perfect: 2 }];
  for (const bad of patches) assert.equal(mode.validate(bad, earned), false);
  const g = new Night();
  let prev;
  for (const cue of cues) {
    while (g.t < cue.at) g.step();
    if (cue.kind !== 'release') g.press();
    if (cue.kind !== 'hug') g.lift();
    const s = packet(g, 1);
    assert.ok(mode.validate(s, prev));
    assert.ok(Buffer.byteLength(JSON.stringify(s)) <= 256);
    prev = s;
  }
});

test('perfects are cooperative, not retroactive or duplicated on resume and retry', () => {
  const me = { playerId: 'self', seatId: 3, state: start, online: true };
  let seats = new Map();
  function view(state, online = true) {
    const { peers, gift } = neighbors(seats, [me, { playerId: 'peer', seatId: 17, online, state }], 'self');
    assert.equal(peers.size, Number(online));
    seats = peers;
    return gift;
  }
  assert.equal(view(earned), false);
  const next = { ...earned, stars: 6, perfect: 4 };
  assert.equal(view(next), true);
  assert.equal(view(next), false);
  assert.equal(view({ ...next, hugging: true }), false);
  assert.equal(view(next, false), false);
  assert.equal(view({ ...next, stars: 7, perfect: 5 }), false);
  assert.equal(view({ ...next, run: 2, stars: 7, perfect: 6 }), false);
});

test('a late admission is released; pause, replacement and teardown cannot leave a ghost', async t => {
  globalThis.document = { hidden: false };
  globalThis.window = new EventTarget();
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  t.after(() => { delete globalThis.document; delete globalThis.window; delete navigator.onLine; });
  const calls = [], renders = [];
  let status, left = 0, closed = 0;
  const handle = { leave() { left++; } };
  const shift = new NightShift({
    playerId: 'self',
    onStatus(fn) { status = fn; return () => {}; },
    joinLive(mode, callbacks) {
      assert.equal(mode, 'nursery-v1');
      return new Promise(resolve => calls.push({ resolve, ...callbacks }));
    },
    close() { closed++; },
  }, joined => renders.push(joined));
  const snapshot = { members: [{ playerId: 'self', seatId: 1, online: true }] };
  shift.play(); shift.leave(); shift.play();
  assert.equal(calls.length, 1);
  calls[0].onView(snapshot); calls[0].resolve(handle);
  await Promise.resolve();
  assert.deepEqual(renders, [false]);
  assert.equal(left, 1);
  assert.equal(calls.length, 2);
  calls[1].onView(snapshot); calls[1].resolve(handle);
  await Promise.resolve();
  assert.equal(renders.at(-1), true);
  status('retrying');
  assert.equal(renders.at(-1), false);
  calls[1].onView(snapshot);
  assert.equal(renders.at(-1), true);
  calls[1].onClose('replaced');
  shift.play();
  assert.equal(calls.length, 2);
  assert.equal(renders.at(-1), false);
  shift.close();
  assert.equal(closed, 1);
});
