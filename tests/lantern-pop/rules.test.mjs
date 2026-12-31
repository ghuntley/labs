import test from 'node:test';
import assert from 'node:assert/strict';
import { cells, slots, LANTERN, start, shoot, trace, along } from '../../games/lantern-pop/js/rules.js';
import { T } from '../../games/lantern-pop/js/tuning.js';
import { Play, Clock } from '../../games/lantern-pop/js/play.js';

function attached(g) {
  const connected = new Set(slots.filter(p => p.r === 0 && g.board[p.i]).map(p => p.i));
  for (const i of connected) for (const j of cells[i].near) if (g.board[j]) connected.add(j);
  assert.equal(connected.size, g.board.filter(Boolean).length);
}

test('staggered short rows have symmetric neighbours, equal centre distance and no wrap', () => {
  assert.equal(cells[19].valid, false);
  assert.deepEqual(cells[0].near, [1, 10]);
  assert.deepEqual(cells[15].near, [5, 6, 14, 16, 25, 26]);
  for (const p of slots)
    for (const i of p.near) {
      const q = cells[i];
      assert.ok(q.near.includes(p.i));
      assert.ok(Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - T.diameterPx) < 1e-6);
    }
});
test('all wire angles: identical direct/banked previews and judgements, never overwrite occupied slots', () => {
  const g = start();
  for (let angle = -T.angleLimitMrad; angle <= T.angleLimitMrad; angle++) {
    const ray = trace(g.board, angle),
      f = shoot(g, angle);
    assert.deepEqual(f.ray, ray);
    assert.equal(g.board[ray.target.i], 0);
    assert.ok(f.popped.includes(ray.target.i) || f.g.board[ray.target.i] === g.current);
    let prev = 0;
    for (const p of ray.path.slice(1)) {
      assert.ok(p.at > prev);
      prev = p.at;
      const q = along(ray, p.at);
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-5);
    }
    assert.ok(ray.path.length <= 6);
  }
  assert.deepEqual(g, start());
  assert.equal(shoot(g, -1050).points, shoot(g, -175).points + T.bankPoints);
});
test('lantern chain, cut bridge, cascade bonus, combo, miss and colour pruning', () => {
  let g = start();
  const first = shoot(g, T.initialMrad);
  assert.equal(first.popped.filter(i => g.board[i] === LANTERN).length, 2);
  assert.equal(first.points, 150);
  const second = shoot(first.g, T.initialMrad);
  assert.deepEqual(second.dropped, [71]);
  assert.equal(second.points, 4 * (T.matchPoints + T.streakPoints) + T.dropPoints);
  assert.equal(second.g.combo, 2);
  attached(second.g);
  const miss = shoot(second.g, 600);
  assert.equal(miss.g.lives, 4);
  assert.equal(miss.g.combo, 0);
  assert.equal(miss.points, 0);
  const heal = shoot({ ...first.g, lives: 3, combo: T.healStreak - 1 }, T.initialMrad);
  assert.equal(heal.g.lives, 4);
  g.board.fill(0);
  g.board[4] = 1;
  g.board[5] = 2;
  const pair = shoot(g, 0);
  assert.equal(pair.popped.length, 0);
  const triple = shoot(pair.g, 0, true);
  assert.equal(triple.popped.length, 3);
  assert.equal(triple.g.current, 2);
  assert.equal(triple.g.next, 2);
});
test('a full clear pays once, restores hearts and deals another connected garland', () => {
  let g = start();
  for (let i = 1; i <= 30; i++) {
    attached(g);
    g.board.fill(0);
    g.board[4] = g.board[5] = g.current;
    g.lives = 1;
    const f = shoot(g, 0);
    assert.equal(f.cleared, true);
    assert.equal(f.g.stage, i + 1);
    assert.ok(f.g.lives >= 3);
    assert.ok(f.points >= T.clearPoints + 30);
    g = f.g;
    assert.ok(g.board.includes(g.current) && g.board.includes(g.next));
  }
});
test('a last-ditch match survives the pier but a nonmatch ends the run; no posthumous shots', () => {
  const g = start();
  g.board.fill(0);
  for (let r = 0; r < T.rows - 1; r++) g.board[r * T.columns + 4] = 1;
  const result = shoot(g, 0, true);
  assert.equal(result.g.lives, 0);
  assert.equal(shoot(result.g, 0), null);
  assert.equal(shoot(g, 0).cleared, true);
});
test('fixed step contact, reload and score are invariant at 30 / 60 / 144 Hz', () => {
  const runs = [30, 60, 144].map(rate => {
    const log = [],
      clock = new Clock(),
      p = new Play(s => log.push([s, p.time]));
    p.act('shoot');
    const hit = p.flight.hit;
    for (let i = 0; i < rate; i++) clock.advance(1 / rate, dt => p.step(dt));
    assert.ok(p.ready);
    assert.equal(log[0][0], 'launch');
    const at = log.find(([s]) => s === 'pop')[1];
    assert.ok(at >= hit && at < hit + T.stepSec);
    return [log, p.time, p.game];
  });
  assert.deepEqual(runs[0], runs[1]);
  assert.deepEqual(runs[1], runs[2]);
});
test('a released swap just inside the reload window works once; outside, cancelled, paused and dead do not', () => {
  for (const [gap, paused, cancel] of [
    [-0.002, false, false],
    [0.002, false, false],
    [-0.002, true, false],
    [-0.002, false, true],
  ]) {
    const p = new Play(() => {});
    p.act('shoot');
    const before = p.current;
    p.step(p.flight.end - T.bufferSec - gap);
    p.act('swap');
    p.menu = paused;
    if (cancel) p.buffer = null;
    while (p.flight) p.step(T.stepSec);
    assert.equal(p.current !== before, gap < 0 && !paused && !cancel);
  }
  const p = new Play(() => {});
  p.game.lives = 1;
  p.point(600);
  p.act('shoot');
  p.act('swap');
  p.step(1);
  assert.ok(p.over);
  p.act('shoot');
  assert.equal(p.game.shots, 1);
  p.retry();
  assert.ok(p.ready);
  assert.deepEqual(p.game, start());
});
