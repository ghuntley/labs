import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { race, tick, pose, STEP, timing, exposure, height, zAt, slope, input, result, clock } from '../../games/arch-600/js/race.js';
import { packet } from '../../games/arch-600/js/live.js';
import { registry } from '../../services/realtime/registry.mjs';
import { director } from '../../games/arch-600/js/trailer.js';
const rules = registry.get('arch-600');
const { validate } = rules.liveModes['crossing-v2'];
const advance = (r, s) => { for (let n = 0; n < Math.round(s / STEP); n++) tick(r); };
function waitFor(r, test) {
  for (let i = 0; i < 3 / STEP && !test(r); i++) tick(r);
  assert.ok(test(r), `bar ${r.bar}: ${r.fall?.reason ?? 'missed timing window'}`);
}
const ready = r => timing(r).ready;
const center = r => {
  const { pos, low, high, ready } = timing(r);
  return ready && pos >= (low + high) / 2;
};
function swing(r) {
  waitFor(r, center); input(r, r.next);
  assert.ok(r.move);
  waitFor(r, center); input(r, r.next);
  assert.ok(!r.move && !r.fall);
}

test('no safety gear, catch or recovery in the scene, sounds, controls or copy', () => {
  const root = new URL('../../games/arch-600/', import.meta.url);
  const modules = readdirSync(new URL('js/', root)).map(file => `js/${file}`);
  for (const name of ['index.html', 'style.css', ...modules]) {
    const text = readFileSync(new URL(name, root), 'utf8');
    assert.doesNotMatch(text, /tether|harness|carabiner|beltClip|\b(rope|arrest|cable)\b|back on|not your bar/i, name);
    if (name === 'index.html') assert.doesNotMatch(text, /<script\b(?![^>]*data-cfasync="false")/i);
  }
});

test('one continuous arch rises from Bar 0 to the exposed 300th rung and descends to 600', () => {
  assert.equal(race().bar, 0);
  assert.equal(height(300), 216);
  assert.equal(exposure(300), 1);
  assert.equal(slope(300), 0);
  for (let b = 1; b <= 600; b++) {
    assert.ok(zAt(b) < zAt(b - 1));
    assert.equal(height(b) > height(b - 1), b <= 300);
    assert.equal(Math.sign(slope(b)), Math.sign(300 - b));
  }
});

test('hot joins share a gust; wind acts on angular momentum and tempo varies by span', () => {
  const a = race(), b = race(), foot = race(), calm = race();
  a.bar = b.bar = calm.bar = 300; b.time = 170;
  tick(a, 5); tick(b, 5); tick(foot, 5); tick(calm, 0);
  assert.equal(a.wind, b.wind); assert.equal(a.omega, b.omega);
  assert.notEqual(a.omega, calm.omega);
  assert.ok(Math.abs(a.wind) > 8 * Math.abs(foot.wind));
  const beats = [0, 540, 546].map(bar => {
    const r = { ...race(), bar }; waitFor(r, ready); return r.time;
  });
  assert.ok(beats[0] > beats[1] && beats[0] > beats[2]);
  assert.notEqual(beats[1], beats[2]);
});

test('no burn before departure; two timed taps per bar, then change hands', () => {
  const r = race(); advance(r, 46);
  assert.deepEqual(r.grip, [100, 100]); assert.equal(r.elapsed, 0);
  swing(r); assert.equal(r.bar, 1); assert.equal(r.next, 1);
  swing(r); assert.equal(r.bar, 2); assert.equal(r.next, 0);
  assert.equal(r.combo, 2); assert.ok(r.omega > 0 && r.tape.every(n => n < 100));
  advance(r, 2); assert.equal(r.combo, 0);
});

test('release and grab windows are narrow, shrink across the span, and are not buffered', () => {
  function windows(bar) {
    const r = { ...race(), bar };
    waitFor(r, ready);
    const start = r.time, late = structuredClone(r);
    waitFor(late, s => !ready(s));
    input(late, 0); assert.equal(late.fall.reason, 'Late release');
    waitFor(r, center); input(r, 0); assert.equal(r.bar, bar);
    waitFor(r, ready);
    const open = r.time;
    waitFor(r, s => !!s.fall);
    input(r, 0); assert.equal(r.fall.reason, 'Missed grab'); assert.equal(r.bar, bar);
    return [late.time - start, r.time - open];
  }
  const early = windows(0), late = windows(590);
  for (let i = 0; i < 2; i++) {
    assert.ok(early[i] < .17 && early[i] > .09);
    assert.ok(late[i] < early[i] && late[i] > .05);
  }
});

test('pressing early, at the peak, on the return, or without momentum always drops', () => {
  for (const [angle, omega] of [[-.2, 2], [.13, 2.1], [.47, 2], [.79, 0], [.3, -2], [.3, .4]]) {
    for (const pump of [false, true]) {
      const r = { ...race(), angle, omega };
      if (pump) input(r, 'pump');
      assert.equal(r.omega, omega);
      input(r, pump ? 'release' : 0);
      assert.ok(r.fall && !r.move && !r.pump);
      advance(r, .4); assert.ok(pose(r).drop > 0);
      if (omega < 0) assert.ok(pose(r).drift < 0);
    }
  }
  const slow = { ...race(), angle: .3, omega: 1.2 };
  input(slow, 0); advance(slow, .7);
  assert.equal(slow.fall.reason, 'Fell short');
});

test('no auto-grab, early second tap, wrong hand or queued chalk', () => {
  for (const action of [0, 1, 'pump', 'chalk', null]) {
    const r = race(); waitFor(r, center); input(r, 0);
    if (action !== null) input(r, action);
    else advance(r, .8);
    assert.ok(r.fall && !r.move && !r.chalk); assert.equal(r.bar, 0);
  }
  const r = race(); swing(r); input(r, 0);
  assert.equal(r.fall.reason, 'Wrong hand'); assert.equal(r.bar, 1);
});

test('real forward velocity determines arrival; dynos still require the correct catch', () => {
  const flight = omega => {
    const r = { ...race(), angle: .3, omega };
    input(r, 0); waitFor(r, center); return r.time;
  };
  assert.ok(flight(2.6) < flight(1.8));
  for (const count of [2, 3]) {
    const r = race(); input(r, 'pump'); waitFor(r, s => ready(s) && timing(s).count === count);
    input(r, 'release'); assert.equal(r.move.count, count);
    assert.equal(r.bar, 0); waitFor(r, center); input(r, 0);
    assert.equal(r.bar, count); assert.equal(r.dynos, 1); assert.equal(r.next, 1);
  }
});

test('hesitation drains grip faster late in the crossing; chalk still loads the supporting hand', () => {
  const r = race(); swing(r); r.grip = [19, 47]; r.tape = [31, 80];
  input(r, 'chalk'); advance(r, .34);
  assert.equal(r.chalk.hand, 0); assert.ok(pose(r).left > .9);
  advance(r, .36); assert.ok(!r.chalk && r.grip[0] > 95 && r.grip[1] < 45 && r.tape[0] > 90 && r.tape[1] < 80);
  const early = { ...race(), started: true }, late = { ...race(), started: true, bar: 580 };
  advance(early, 3); advance(late, 3);
  assert.ok(late.grip[0] < early.grip[0]);
  advance(early, 3); advance(late, 3);
  assert.equal(early.fall.reason, 'Grip lost'); assert.equal(late.fall.reason, 'Grip lost');
  const weak = { ...race(), grip: [1, 2] }; input(weak, 'chalk'); advance(weak, .5);
  assert.equal(weak.fall.reason, 'Grip lost');
});

test('freefall accelerates all 216 metres, hits once and cannot resume or score a finish', () => {
  const r = { ...race(), bar: 300, combo: 9, best: 9 };
  input(r, 0);
  assert.equal(r.combo, 0); assert.equal(r.best, 9);
  let prev, speed = 0, drop = 0;
  for (let i = 0; i < 4 / STEP && !r.fall.impact; i++) {
    input(r, r.next); input(r, 'chalk'); input(r, 'pump'); input(r, 'release'); tick(r);
    const p = pose(r), s = packet(p);
    assert.ok(r.fall.speed > speed && p.drop > drop && p.drop <= 216);
    assert.ok(validate(s, prev)); assert.equal(p.left, 1); assert.equal(p.right, 1);
    speed = r.fall.speed; drop = p.drop; prev = s;
  }
  assert.equal(drop, 216); assert.ok(speed > 64 && speed < 66);
  advance(r, 15); input(r, 0);
  assert.ok(r.fall.impact && !r.finished && !r.move); assert.equal(pose(r).drop, 216);
  assert.deepEqual(r.events, ['slip', 'impact']);
  assert.deepEqual(result(r), [{ board: 'bars-v2', score: 300, stats: {} }]);
  const fresh = race(); assert.equal(fresh.bar, 0); assert.equal(fresh.fall, null);
  assert.deepEqual(result(fresh), []);
});

test('overshooting the final bar is visible to peers but never counts as a finish', () => {
  for (const bar of [597, 598, 599]) {
    const r = { ...race(), bar };
    input(r, 'pump'); waitFor(r, center); input(r, 'release');
    assert.equal(r.move.count, 600 - bar);
    let prev;
    for (let i = 0; i < 4 / STEP; i++) {
      tick(r); const s = packet(pose(r));
      assert.ok(validate(s, prev)); prev = s;
    }
    assert.ok(r.fall.impact && prev.p > 60000 && !r.finished);
    assert.deepEqual(result(r), [{ board: 'bars-v2', score: bar, stats: {} }]);
  }
});

test('a complete crossing accepts every online pose and freezes both scores', () => {
  const r = race(); let last;
  for (let n = 0; n < 90000 && !r.finished; n++) {
    if (!r.chalk && !r.move && !r.pump && r.held <= STEP && Math.min(...r.grip) < 34) input(r, 'chalk');
    if (!r.chalk && !r.move && !r.pump && r.bar % 7 === 0) input(r, 'pump');
    if (!r.chalk && center(r)) input(r, r.pump ? 'release' : r.next);
    tick(r);
    const s = packet(pose(r));
    assert.ok(validate(s, last)); last = s;
    assert.ok(!r.fall && r.grip.every(g => g >= 0 && g <= 100));
  }
  assert.ok(r.finished && r.bar === 600 && r.dynos > 50 && r.best > 10);
  assert.deepEqual(r.events.filter(Number.isInteger), [100, 300, 500, 600]);
  const scores = result(r); assert.equal(scores.length, 2);
  input(r, 0); advance(r, 2); assert.deepEqual(result(r), scores);
  for (const s of scores) assert.ok(rules.boards[s.board](s));
  assert.equal(clock(123450), '2:03.45');
});

test('capture is fixed-step, handles a manual catch or a full plunge, and resets to zero', () => {
  const view = { renderer: { domElement: {} }, render() {} };
  globalThis.window = {};
  try {
    director(view); const d = window.__TRAILER__;
    const run = fps => {
      d.reset({ climber: { bar: 298, angle: .38, omega: 2.6 }, mode: 'vertigo', rivals: [{ bar: 300, rate: 2 }] });
      d.action('pump'); d.action('release'); d.step(.475); d.action('left');
      for (let i = 0; i < fps; i++) d.step(1 / fps);
      return d.state();
    };
    assert.deepEqual(run(24), run(60)); assert.equal(d.state().bar, 301);
    d.action('left'); assert.ok(d.step(4).impact); assert.ok(d.state().pose.drop > 215);
    d.reset(); assert.equal(d.state().bar, 0); assert.equal(d.state().pose.drop, 0);
    d.climber({ bar: 595, rate: 6 }); d.camera('finish'); assert.ok(d.step(1).finished);
    assert.throws(() => d.step(-1));
  } finally { delete globalThis.window; }
});
