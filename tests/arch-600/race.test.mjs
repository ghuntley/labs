import { test } from 'node:test';
import assert from 'node:assert/strict';
import { race, tick, pose, STEP, skip, exposure, height, zAt, slope, input, result, clock } from '../../games/arch-600/js/race.js';
import { packet } from '../../games/arch-600/js/live.js';
import { registry } from '../../services/realtime/registry.mjs';
import { director } from '../../games/arch-600/js/trailer.js';
const rules = registry.get('arch-600');
const advance = (r, s) => { for (let n = 0; n < Math.round(s / STEP); n++) tick(r); };

test('one continuous arch rises to the exposed 300th rung and descends to 600', () => {
  assert.equal(height(300), 216);
  assert.equal(exposure(300), 1);
  assert.equal(slope(300), 0);
  for (let b = 2; b <= 600; b++) {
    assert.ok(zAt(b) < zAt(b - 1));
    assert.equal(height(b) > height(b - 1), b <= 300);
    assert.equal(Math.sign(slope(b)), Math.sign(300 - b));
  }
});

test('hot joins share the same wind phase, with the strongest gust at the crown', () => {
  const a = race(), b = race(), foot = race();
  a.bar = b.bar = 300; b.time = 170;
  tick(a, 5); tick(b, 5); tick(foot, 5);
  assert.equal(a.wind, b.wind);
  assert.ok(Math.abs(a.wind) > 8 * Math.abs(foot.wind));
});

test('no timer or burn before departure; catches require alternating hands and buffer just one', () => {
  const r = race(); advance(r, 46);
  assert.deepEqual(r.grip, [100, 100]); assert.equal(r.elapsed, 0);
  input(r, 1); input(r, 1); advance(r, .4);
  assert.equal(r.bar, 2); assert.equal(r.next, 0);
  input(r, 1); assert.equal(r.move, null);
  input(r, 0); input(r, 1); input(r, 1); advance(r, .8);
  assert.equal(r.bar, 4); assert.equal(r.combo, 3);
  assert.ok(r.omega !== 0 && r.tape.every(n => n < 100));
  advance(r, 2); assert.equal(r.combo, 0);
});

test('only a forward release dynos, skipping 2–3 and never double-launching', () => {
  for (const bars of [1, 2, 3]) {
    const r = race(); input(r, 'pump');
    for (let i = 0; i < 240 && skip(r) < bars; i++) tick(r);
    assert.equal(skip(r), bars);
    input(r, 'release'); input(r, 'release'); advance(r, 1);
    assert.equal(r.bar, bars === 1 ? 1 : 1 + bars);
    assert.equal(r.dynos, +(bars > 1));
  }
});

test('shake-out restores only the free hand while loading the other', () => {
  const r = race(); r.started = true; r.grip = [19, 47]; r.tape = [31, 80];
  input(r, 'chalk'); input(r, 'pump'); input(r, 1); advance(r, .4);
  assert.equal(r.chalk.hand, 0); assert.ok(pose(r).left > .9);
  assert.ok(!r.move && !r.pump); advance(r, .5);
  assert.ok(r.grip[0] > 96 && r.grip[1] < 45 && r.tape[0] > 90 && r.tape[1] < 80);
  input(r, 'chalk'); assert.equal(r.chalk.hand, 1);
});

test('tether catches a failed support during reach, clears chain and returns to secure bar', () => {
  const r = race(); r.bar = 300; r.grip = [61, .1]; r.combo = 9;
  input(r, 0); advance(r, .6);
  assert.ok(pose(r).drop > 4 && r.events.includes('arrest'));
  input(r, 1); input(r, 'chalk'); advance(r, 2);
  assert.equal(r.bar, 300); assert.equal(r.combo, 0); assert.equal(r.falls, 1);
  assert.ok(r.grip.every(g => g > 75) && !r.fall);
  input(r, 0); advance(r, .4); assert.equal(r.bar, 301); assert.ok(r.elapsed >= 2.9);
});

test('a complete crossing can avoid all falls, emits milestones once and freezes both scores', () => {
  const r = race(); let last;
  const { validate } = rules.liveModes['crossing-v1'];
  for (let n = 0; n < 40000 && !r.finished; n++) {
    if (!r.chalk && !r.move) {
      if (Math.min(...r.grip) < 31) input(r, 'chalk');
      else if (r.bar % 7 === 0) { if (!r.pump) input(r, 'pump'); if (skip(r) === 3) input(r, 'release'); }
      else input(r, r.next);
    }
    tick(r);
    const s = packet(pose(r));
    assert.ok(validate(s, last)); last = s;
    assert.ok(r.grip.every(g => g >= 0 && g <= 100));
  }
  assert.ok(r.finished && r.bar === 600 && !r.falls && r.dynos > 50);
  assert.deepEqual(r.events.filter(Number.isInteger), [100, 300, 500, 600]);
  const scores = result(r); assert.equal(scores.length, 2);
  input(r, 0); advance(r, 2); assert.deepEqual(result(r), scores);
  for (const s of scores) assert.ok(rules.boards[s.board](s));
  assert.equal(result(race()).length, 1);
  assert.equal(clock(123450), '2:03.45');
});

test('capture is fixed-step, repeatable across frame rates and isolated from normal input', () => {
  const view = { renderer: { domElement: {} }, render() {} };
  globalThis.window = {};
  try {
    director(view); const d = window.__TRAILER__;
    const run = fps => {
      d.reset({ climber: { bar: 298, angle: .78 }, mode: 'vertigo', rivals: [{ bar: 300, rate: 2 }] });
      d.action('pump'); d.action('release');
      for (let i = 0; i < fps; i++) d.step(1 / fps);
      return d.state();
    };
    assert.deepEqual(run(24), run(60)); assert.equal(d.state().bar, 301);
    d.climber({ bar: 595, rate: 6 }); d.camera('finish'); assert.ok(d.step(1).finished);
    assert.throws(() => d.step(-1));
  } finally { delete globalThis.window; }
});
