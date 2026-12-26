import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { race, tick, pose, STEP, ROPE_BARS, ROPE_DROP, isRoped, laneX, timing, exposure, height, zAt, slope,
  input, result, clock, limbs, joints, miss, resting } from '../../games/arch-600/js/race.js';
import { PerspectiveCamera } from '../../games/arch-600/vendor/three.module.min.js';
import { View } from '../../games/arch-600/js/view.js';
import { ropeAnchor } from '../../games/arch-600/js/bridge.js';
import { packet } from '../../games/arch-600/js/live.js';
import { registry } from '../../services/realtime/registry.mjs';
import { director } from '../../games/arch-600/js/trailer.js';
const rules = registry.get('arch-600');
const { validate } = rules.liveModes['crossing-v3'];
const advance = (r, s) => { for (let n = 0; n < Math.round(s / STEP); n++) tick(r); };
const hold = (r, keys, down = true) => { for (const key of keys) input(r, key, down); };
function waitFor(r, condition, seconds = 3) {
  for (let i = 0; i < seconds / STEP && !condition(r); i++) tick(r);
  assert.ok(condition(r), `bar ${r.bar}: ${r.fall?.reason ?? 'missed transfer'}`);
}
function swing(r) {
  const { bar, next } = r, pair = next ? 'wo' : 'qp';
  hold(r, pair);
  waitFor(r, s => s.bar > bar);
  hold(r, pair, false);
  assert.equal(r.bar, bar + 1); assert.equal(r.next, 1 - next); assert.equal(r.fall, null);
}

test('guide, QWOP pads, rope boundary and Cloudflare script attributes agree', () => {
  const html = readFileSync(new URL('../../games/arch-600/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes(`Bars 0–${ROPE_BARS}`) && html.includes(`Bars ${ROPE_BARS + 1}–600`));
  assert.doesNotMatch(html, /<script\b(?![^>]*data-cfasync="false")/i);
  const controls = html.match(/<div id="controls"[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.deepEqual(Array.from(controls.matchAll(/<button id="([^"]+)"/g), m => m[1]), ['q', 'w', 'o', 'p', 'look']);
  assert.deepEqual(Array.from(controls.matchAll(/id="(.)" class="pad"/g), m => m[1]), limbs);
  assert.doesNotMatch(controls, /<(?:strong|i|meter|progress)\b|%/);
  assert.deepEqual(Array.from(html.matchAll(/<kbd>(.)<\/kbd>/g), m => m[1]), [...'QWOPVR']);
  assert.doesNotMatch(html, /one tap|tap left|id="pump"/i);
});

test('one continuous arch rises from Bar 0 to the exposed 300th rung and descends to 600', () => {
  assert.equal(race().bar, 0);
  assert.equal(height(300), 216); assert.equal(exposure(300), 1); assert.equal(slope(300), 0);
  for (let b = 1; b <= 600; b++) {
    assert.ok(zAt(b) < zAt(b - 1));
    assert.equal(height(b) > height(b - 1), b <= 300);
    assert.equal(Math.sign(slope(b)), Math.sign(300 - b));
  }
});

test('hot joins share a gust, but it only drives the pendulum on a stroke', () => {
  const a = race(), b = race(), foot = race(), calm = race();
  a.bar = b.bar = calm.bar = 300; b.time = 170;
  tick(a, 5); tick(b, 5); tick(foot, 5); tick(calm, 0);
  assert.equal(a.wind, b.wind); assert.equal(a.omega, b.omega);
  assert.equal(a.omega, 0); assert.ok(Math.abs(a.wind) > 8 * Math.abs(foot.wind));
  const initial = pose(a);
  advance(a, 61); assert.equal(a.elapsed, 0);
  assert.deepEqual(pose(a), initial);
  hold(a, 'qp'); hold(calm, 'qp'); tick(a, 5); tick(calm, 0);
  assert.notEqual(a.omega, calm.omega);
});

test('each actuator applies its own torque, retains inertia, and releases independently', () => {
  const idle = race(); advance(idle, .1);
  const angles = r => [...r.arms, ...r.legs].map(j => j.angle);
  for (const [i, key] of limbs.entries()) {
    const r = race(); input(r, key);
    const started = structuredClone(r); input(r, key); assert.deepEqual(r, started);
    advance(r, .1);
    assert.deepEqual(angles(r).map((a, n) => a > angles(idle)[n] + .1), limbs.map((_, n) => n === i));
    assert.notEqual(r.omega, idle.omega); assert.notEqual(r.sway, idle.sway);
    if (i >= 2) assert.notEqual(r.pitch, idle.pitch);
    const held = angles(r)[i]; input(r, key, false); tick(r);
    assert.ok(angles(r)[i] > held); // not a canned two-pose toggle
    advance(r, .75); assert.ok(angles(r)[i] < held);
    assert.equal(r.bar, 0);
  }
  const r = race(); hold(r, 'qwop'); hold(r, 'wo', false);
  assert.deepEqual(r.keys, { q: true, w: false, o: false, p: true });
  assert.equal(r.bar, 0); assert.equal(r.move, null);
});

test('a tap cannot teleport a hand; cross-body extension and pumping beat a limp or same-side kick', () => {
  const tap = race(); input(tap, 'q'); input(tap, 'q', false); advance(tap, 1);
  assert.equal(tap.bar, 0); assert.ok(!tap.move && !tap.fall);
  const [limp, same, cross] = ['q', 'qo', 'qp'].map(keys => {
    const r = race(); hold(r, keys); advance(r, .25); return r;
  });
  const tip = r => joints(pose(r)).hands[0];
  assert.ok(tip(cross).x > tip(same).x && tip(same).x > tip(limp).x);
  assert.ok(cross.omega > same.omega && same.omega > limp.omega);
  assert.deepEqual(joints(pose(cross)).hands[1], { x: 0, y: 0 });
  assert.equal(cross.bar, 0);
  advance(cross, .1); advance(limp, .1);
  assert.equal(cross.bar, 1); assert.equal(limp.bar, 0);
  assert.equal(cross.next, 1); assert.ok(cross.events.includes('perfect'));
  assert.ok(cross.chain > 2);
  advance(cross, 1); assert.equal(cross.bar, 1); // holding one pair will not keep climbing
});

test('swept fingertip includes between-tick hits, rejects near misses and stationary overshoots', () => {
  const a = { x: .1, y: -.08 }, b = { x: 1.3, y: .08 };
  assert.ok(miss(a, b, .7) < .001);
  assert.ok(miss({ ...a, y: .2 }, { ...b, y: .2 }, .7) > .19);
  assert.ok(miss(b, b, .7) > .5);
});

test('alternating cross-body strokes are deterministic through 60 transfers, unclip and streaks', () => {
  function run() {
    const r = race(), milestones = [];
    for (let b = 1; b <= 60; b++) {
      swing(r);
      assert.equal(r.combo, b); assert.equal(r.bar, b);
      assert.equal(r.events.includes('ropeOff'), b === 31);
      if (r.events.includes('streak')) milestones.push(b);
      r.events.length = 0;
    }
    assert.deepEqual(milestones, [5, 10, 25, 50]);
    advance(r, 3); assert.equal(r.combo, 0); assert.equal(r.best, 60);
    return r;
  }
  assert.deepEqual(run(), run());
});

test('gold and mint indicate the forward swing; catches are geometric, not a release deadline', () => {
  let width = 1;
  for (let bar = 0; bar < 600; bar++) {
    const r = { ...race(), bar, omega: 2 };
    hold(r, 'qp');
    const { low, high, sweetLow, sweetHigh } = timing(r);
    assert.ok(low < sweetLow && sweetLow < sweetHigh && sweetHigh < high);
    assert.ok(high - low < width); width = high - low;
    r.angle = low + high - 1;
    assert.ok(timing(r).perfect); r.omega = -2; assert.ok(!timing(r).ready);
  }
  for (const delay of [0, .1, .24, .4, 1.8, 5]) {
    const r = race(); advance(r, delay); swing(r);
  }
});

test('a two-leg throw carries real speed; releasing the lead hand early loses the dyno', () => {
  for (const count of [2, 3]) {
    const r = race();
    // A staggered kick carries less speed. Waiting without input never pumps.
    if (count === 2) { input(r, 'p'); advance(r, .225); }
    hold(r, 'qop'); waitFor(r, s => s.move);
    assert.equal(r.move.count, count); assert.equal(r.bar, 0);
    assert.equal(timing(r).ready, false);
    const missed = structuredClone(r); input(missed, 'q', false);
    advance(r, .1); assert.ok(pose(r).p > 0 && pose(r).p < count && r.move.x > 0);
    waitFor(r, s => !s.move); assert.equal(r.bar, count); assert.equal(r.dynos, 1);
    assert.ok(r.events.includes(`dyno${count}`) && r.events.includes('launch'));
    waitFor(missed, s => s.fall); assert.equal(missed.fall.reason, 'Missed dyno');
    assert.equal(missed.bar, 0); assert.equal(missed.dynos, 0);
  }
});

test('a mistimed double kick can launch backwards; mash folds the torso and whips both legs', () => {
  const back = { ...race(), angle: .4, omega: -5 };
  hold(back, 'qop'); waitFor(back, s => s.fall); advance(back, .2);
  assert.equal(back.fall.reason, 'Backwards dyno'); assert.ok(pose(back).drift < 0);
  const r = race(); hold(r, 'qwop'); waitFor(r, s => s.fall);
  assert.equal(r.fall.reason, 'Tangled up'); assert.ok(r.pitch < -1.5);
  assert.ok(r.events.includes('flail')); assert.ok(!Object.values(r.keys).some(Boolean));
  const p = pose(r); advance(r, .17); const flailing = pose(r);
  for (const key of ['armL', 'armR', 'legL', 'legR']) assert.notEqual(p[key], flailing[key]);
});

test('Start and every catch through 599 stay latched for 61 seconds hands off, then climb from rest', () => {
  const r = race();
  for (let bar = 0; bar < 600; bar++) {
    assert.equal(r.bar, bar);
    const hand = 1 - r.next, start = r.elapsed;
    r.events.length = 0;
    for (let i = 0; i < 61 / STEP; i++) {
      tick(r, i * STEP + bar);
      // Check every step: a rope rescue could finish between observations.
      if (!resting(r) || r.bar !== bar || r.next === hand || r.events.length) {
        assert.fail(`Bar ${bar} at ${i * STEP}s: ${r.events} ${r.fall?.reason ?? ''}`);
      }
    }
    assert.deepEqual(joints(pose(r)).hands[hand], { x: 0, y: 0 });
    assert.ok(Math.abs(r.omega) < 1e-10 && Math.abs(r.spin) < 1e-10);
    assert.equal(Math.round(r.elapsed - start), bar ? 61 : 0);
    assert.equal(r.combo, 0);
    swing(r);
  }
  assert.ok(r.finished);
});

test('a caught wrist stays pinned through 75 seconds of gusts, with pads held or released, then transfers normally', () => {
  for (const bar of [0, 1, 29, 30, 299, 580, 597, 598]) for (const keepPressed of [true, false]) {
    const hand = bar % 2, pair = hand ? 'wo' : 'qp';
    const r = { ...race(), bar, next: hand };
    hold(r, pair); waitFor(r, s => s.bar === bar + 1);
    if (!keepPressed) hold(r, pair, false);
    const start = r.elapsed;
    r.events.length = 0;
    for (let i = 0; i < 75 / STEP; i++) {
      tick(r);
      assert.equal(r.fall, null); // Also catches a brief rescue between samples.
      assert.equal(r.bar, bar + 1);
      assert.equal(r.next, 1 - hand);
      assert.deepEqual(joints(pose(r)).hands[hand], { x: 0, y: 0 });
    }
    assert.ok(r.elapsed - start > 74.99);
    assert.deepEqual(r.events, []);
    assert.equal(r.combo, 0); // Only the streak expires.
    hold(r, pair, false); swing(r);
  }
});

test('neither one nor both arm controls alone can force a fall, even at the last bar', () => {
  for (const bar of [0, 30, 31, 300, 599]) for (const keys of ['w', 'qw']) {
    const r = { ...race(), bar };
    hold(r, keys); advance(r, 90);
    assert.equal(r.bar, bar); assert.equal(r.fall, null);
    assert.equal(pose(r).right, 0); assert.equal(pose(r).drop, 0);
    assert.ok(r.events.every(event => event === 'reach'));
  }
});

test('the rope arrests a fall on every bar 0–30, then allows the same hand to try again', () => {
  assert.equal(ROPE_BARS, 30);
  for (let bar = 0; bar <= ROPE_BARS; bar++) {
    const next = bar % 2, r = { ...race(), bar, next, combo: bar, chain: 2, best: bar };
    hold(r, 'qwop'); waitFor(r, s => s.fall);
    assert.ok(r.fall.roped && !timing(r).ready);
    assert.equal(r.combo, 0); assert.equal(r.chain, 0);
    waitFor(r, s => s.fall?.caught);
    assert.ok(r.fall.age > .2 && r.fall.age < 1 && !r.fall.impact);
    assert.equal(pose(r).drop, ROPE_DROP); assert.equal(r.fall.speed, 0);
    hold(r, 'qwop'); advance(r, .3);
    assert.ok(pose(r).drop > 0 && pose(r).drop < ROPE_DROP);
    waitFor(r, s => !s.fall);
    assert.deepEqual(r.events.slice(-2), ['fall', 'ropeCatch']);
    assert.equal(r.elapsed, r.time); assert.equal(r.best, bar);
    assert.ok(!r.move && !r.finished && !Object.values(r.keys).some(Boolean));
    assert.equal(r.cueSinceSec, r.time); assert.equal(r.next, next); assert.equal(r.bar, bar);
    assert.equal(pose(r).p, bar); assert.equal(pose(r).drop, 0);
    swing(r); assert.equal(r.combo, 1);
  }
});

test('only a secure catch beyond 30 unclips, even if flight crosses three bars and a milestone', () => {
  for (const failed of [true, false]) {
    const r = { ...race(), bar: 30, combo: 24, best: 24, chain: 2 };
    hold(r, 'qop'); waitFor(r, s => s.move);
    if (failed) input(r, 'q', false);
    waitFor(r, s => pose(s).p > ROPE_BARS);
    assert.ok(r.move && isRoped(r.bar) && !r.events.includes('ropeOff'));
    waitFor(r, s => !s.move);
    if (failed) {
      assert.ok(r.fall.roped); waitFor(r, s => !s.fall); assert.equal(r.bar, 30);
      assert.equal(r.best, 24); assert.ok(!r.events.includes('ropeOff'));
    } else {
      assert.equal(r.bar, 33); assert.equal(r.best, 27);
      assert.deepEqual(r.events.slice(-3), ['dyno3', 'streak', 'ropeOff']);
      hold(r, 'qop', false); swing(r);
      assert.equal(r.events.filter(e => e === 'ropeOff').length, 1);
    }
  }
});

test('retina resizing follows the visible canvas, caps DPR and ignores zero and duplicate rotation frames', t => {
  globalThis.devicePixelRatio = 3;
  t.after(() => { delete globalThis.devicePixelRatio; });
  const canvas = { clientWidth: 390, clientHeight: 844 }, sizes = [];
  const view = Object.assign(Object.create(View.prototype), {
    scale: 1, budget: 1900000, camera: {}, renderer: { domElement: canvas, setSize(width, height, css) {
      assert.equal(css, false);
      Object.assign(canvas, { width, height }); sizes.push([width, height]);
    } },
  });
  view.resize(); view.resize(); view.resize(0, 390); view.resize(0, 0);
  assert.deepEqual(sizes, [[780, 1688]]);
  assert.equal(view.camera.aspect, 390 / 844);
  Object.assign(canvas, { clientWidth: 844, clientHeight: 300 });
  view.resize();
  assert.deepEqual(sizes[1], [1688, 600]);
  assert.equal(view.camera.aspect, 844 / 300);
});

test('POV and drone draw the local and remote lanyards independently at the last post', () => {
  const camera = new PerspectiveCamera(65, 390 / 844, .027, 2700), links = [];
  const cast = { reset() { links.length = 0; }, add() {}, link(color, a, b) { links.push([a, b]); }, flush() {} };
  const view = { camera, cast, sky() {}, arch() {}, renderer: { render() { camera.updateMatrixWorld(); } } };
  const tether = x => links.find(([a, b]) => a.equals(ropeAnchor(ROPE_BARS, x)) && a.distanceTo(b) > .2);
  for (const mode of ['pov', 'drone']) for (const local of [true, false]) {
    const r = { ...race(), bar: local ? ROPE_BARS : ROPE_BARS + 1 };
    const peer = { ...pose({ ...race(), bar: local ? ROPE_BARS + 1 : ROPE_BARS }), seatId: 1, x: laneX(1) };
    View.prototype.render.call(view, r, [peer], mode, 0);
    assert.equal(!!tether(0), local); assert.equal(!!tether(peer.x), !local);
    if (local) {
      const [a, b] = tether(0), point = a.clone().lerp(b, .5).project(camera);
      assert.ok(point.toArray().every(n => Math.abs(n) < 1), `${mode}: tether outside the phone viewport`);
    }
  }
});

test('from 31 onward the plunge accelerates to impact once, freezes the score and retries at zero', () => {
  for (const bar of [31, 300, 599]) {
    const r = { ...race(), bar, combo: 9, best: 9 };
    hold(r, 'qwop'); waitFor(r, s => s.fall);
    const elapsed = r.elapsed;
    assert.equal(r.combo, 0); assert.equal(r.best, 9); assert.ok(!r.fall.roped);
    let prev, speed = 0, drop = 0;
    for (let i = 0; i < 4 / STEP && !r.fall.impact; i++) {
      hold(r, 'qp'); tick(r);
      const p = pose(r), s = packet(p);
      assert.ok(r.fall.speed > speed && p.drop > drop && p.drop <= 216);
      assert.ok(validate(s, prev)); assert.equal(p.left, 1); assert.equal(p.right, 1);
      speed = r.fall.speed; drop = p.drop; prev = s;
    }
    assert.equal(drop, height(bar)); if (bar === 300) assert.ok(speed > 64 && speed < 66);
    advance(r, 15); assert.equal(r.elapsed, elapsed);
    assert.ok(r.fall.impact && !r.finished && !r.move); assert.equal(pose(r).drop, height(bar));
    assert.deepEqual(r.events.slice(-2), ['fall', 'impact']);
    assert.deepEqual(result(r), [{ board: 'bars-v3', score: bar, stats: {} }]);
    const fresh = race(); assert.equal(fresh.bar, 0); assert.equal(fresh.fall, null); assert.deepEqual(result(fresh), []);
  }
});

test('dynos trim to the finish, but an airborne miss never counts as finishing', () => {
  for (const bar of [597, 598, 599]) {
    const r = { ...race(), bar };
    hold(r, 'qop'); waitFor(r, s => s.move);
    assert.equal(r.move.count, 600 - bar);
    const clean = structuredClone(r); advance(clean, 1);
    assert.ok(clean.finished && clean.bar === 600);
    if (bar === 599) continue;
    input(r, 'q', false);
    let prev;
    for (let i = 0; i < 4 / STEP; i++) {
      tick(r); const s = packet(pose(r)); assert.ok(validate(s, prev)); prev = s;
    }
    assert.equal(r.fall.reason, 'Missed dyno'); assert.ok(r.fall.impact && !r.finished);
    assert.deepEqual(result(r), [{ board: 'bars-v3', score: bar, stats: {} }]);
  }
});

test('an entire 600-bar run accepts every online pose and freezes both scores', () => {
  const r = race(); let last;
  for (let bar = 1; bar <= 600; bar++) {
    const keys = r.next ? 'wo' : 'qp';
    hold(r, keys);
    for (let i = 0; i < 3 / STEP && r.bar < bar; i++) {
      tick(r);
      const s = packet(pose(r)); assert.ok(validate(s, last)); last = s;
      assert.equal(r.fall, null);
    }
    assert.equal(r.bar, bar); hold(r, keys, false);
  }
  assert.ok(r.finished && r.best === 600);
  assert.deepEqual(r.events.filter(Number.isInteger), [100, 300, 500, 600]);
  assert.equal(r.events.filter(e => e === 'ropeOff').length, 1);
  const scores = result(r); assert.equal(scores.length, 2);
  input(r, 'q'); advance(r, 2); assert.deepEqual(result(r), scores);
  for (const s of scores) assert.ok(rules.boards[s.board](s));
  assert.equal(clock(123890), '2:03.89');
});

test('capture replays actuators at fixed step, shows a full plunge and resets to zero', () => {
  const view = { renderer: { domElement: {} }, render() {} };
  globalThis.window = {};
  try {
    director(view); const d = window.__TRAILER__;
    const run = fps => {
      d.reset({ climber: { bar: 298 }, mode: 'vertigo', rivals: [{ bar: 300, rate: 2 }] });
      for (const key of 'qop') d.action(key);
      for (let i = 0; i < fps; i++) d.step(1 / fps);
      for (const key of 'qop') d.action(key, false);
      return d.state();
    };
    assert.deepEqual(run(24), run(60)); assert.equal(d.state().bar, 301);
    for (const key of limbs) d.action(key);
    assert.ok(d.step(4).impact); assert.ok(d.state().pose.drop > 215);
    d.reset(); assert.equal(d.state().bar, 0); assert.equal(d.state().pose.drop, 0);
    d.climber({ bar: 595, rate: 6 }); d.camera('finish'); d.action('c'); assert.ok(d.step(1).finished);
    assert.throws(() => d.step(-1));
  } finally { delete globalThis.window; }
});
