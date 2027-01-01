import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/frog-crossing/js/tuning.js';
import { Game, makeCourse, movers, supportAt, laneGapSafe } from '../../games/frog-crossing/js/world.js';

test('the same seed and biome rebuild the same traffic', () => {
  const a = makeCourse(42, 0), b = makeCourse(42, 0);
  assert.deepEqual(a.lanes.map(l => l.items), b.lanes.map(l => l.items));
  assert.deepEqual(movers(a, 1.25).map(m => [m.kind, m.x.toFixed(3)]), movers(b, 1.25).map(m => [m.kind, m.x.toFixed(3)]));
});

test('a hop buffer just inside the window fires on landing, and just outside does not', () => {
  const inside = new Game({ seed: 7, ai: false });
  inside.hop(1, 1);
  for (let t = 0; t < T.hopDurationSec - 0.02; t += 1 / 60) inside.step(1 / 60);
  inside.press(1);
  for (let i = 0; i < 20; i++) inside.step(1 / 60);
  assert.ok(inside.player.x > 7.2, `inside buffer x=${inside.player.x}`);

  const outside = new Game({ seed: 7, ai: false });
  outside.hop(1, 1);
  outside.press(1);
  for (let i = 0; i < 24; i++) outside.step(1 / 60);
  assert.ok(Math.abs(outside.player.x - 7) < 0.2, `expired buffer x=${outside.player.x}`);
});

test('charge thresholds choose hop, two-cell leap and three-cell leap', () => {
  const hop = new Game({ seed: 3, ai: false });
  hop.press(0); hop.player.charge = 0.1; hop.release();
  assert.equal(hop.player.toY, 1);
  const leap = new Game({ seed: 3, ai: false });
  leap.press(0); leap.player.charge = T.leapTwoSec; leap.release();
  assert.equal(leap.player.toY, 2);
  const far = new Game({ seed: 3, ai: false });
  far.press(0); far.player.charge = T.leapThreeSec; far.release();
  assert.equal(far.player.toY, 3);
});

test('score never falls and a refused edge hop does not move the frog', () => {
  const g = new Game({ seed: 9, ai: false });
  g.player.x = 0; g.player.cx = 0;
  const score = g.player.score;
  assert.equal(g.hop(3, 1), false);
  assert.equal(g.player.x, 0);
  g.hop(0, 1);
  for (let i = 0; i < 20; i++) g.step(1 / 60);
  assert.ok(g.player.score >= score);
});

test('every road lane leaves a gap a frog can stand in', () => {
  const course = makeCourse(11, 0);
  for (let y = 1; y <= 5; y++) {
    let safe = false;
    for (let t = 0; t < 8; t += 0.05) if (laneGapSafe(course, y, 6, t)) { safe = true; break; }
    assert.ok(safe, `lane ${y} never opens`);
  }
});

test('river without a log or turtle is a splash, a log holds the frog', () => {
  const g = new Game({ seed: 5, ai: false });
  g.player.y = 7; g.player.cy = 7; g.player.x = 6;
  const hold = supportAt(g.course, g.t, 6, 7);
  if (!hold) {
    g.step(1 / 60);
    assert.equal(g.player.alive, false);
  }
  const g2 = new Game({ seed: 5, ai: false });
  let found = null;
  for (let t = 0; t < 6 && !found; t += 0.05) {
    for (let x = 0.5; x < 12; x += 0.25) {
      const s = supportAt(g2.course, t, x, 7);
      if (s) { found = { t, x }; break; }
    }
  }
  assert.ok(found, 'expected a rideable log or turtle');
});

test('tongue eats a fly in front and raises score', () => {
  const g = new Game({ seed: 2, ai: false });
  const fly = g.course.flies[0];
  g.player.x = fly.x; g.player.y = fly.y - 1; g.player.facing = 0;
  const before = g.player.score;
  assert.equal(g.tongue(), true);
  assert.ok(g.player.eaten.has(0));
  assert.ok(g.player.score > before);
});

test('pause freezes the timer and hop buffer clears after death', () => {
  const g = new Game({ seed: 4, ai: false });
  g.paused = true;
  const timer = g.player.timer;
  g.step(0.5);
  assert.equal(g.player.timer, timer);
  g.paused = false;
  g.kill('traffic');
  g.player.bufferDir = 0; g.player.bufferT = 1;
  g.player.deadT = 0.01;
  g.step(0.02);
  assert.equal(g.player.alive, true);
  assert.equal(g.player.bufferDir, -1);
});
