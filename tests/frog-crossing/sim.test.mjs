import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/frog-crossing/src/tuning.js';
import { leapTiles, leapDuration, multiplier, arc } from '../../games/frog-crossing/src/sim.js';
import { strip, grass, road, river, pond, rail } from './fixture.mjs';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const field = (over = {}) => Array.from({ length: 60 }, (_, i) => over[i] ?? grass());

test('a hop starts on the same tick and lands after hopSec, at any frame rate', () => {
  for (const fps of [30, 60, 144]) {
    const { frog, run } = strip(field());
    frog.press('up'); frog.release('up');
    assert.equal(frog.state, 'air');
    run(T.hopSec + 1 / fps, 1 / fps);
    assert.equal(frog.row, 2); assert.equal(frog.state, 'idle');
    assert.equal(frog.score, T.rowPoints);
  }
  near(arc(0), 0); near(arc(1), 0); near(arc(T.hopApexAt), 1);
});

test('rows only pay once', () => {
  const { frog, run } = strip(field());
  for (const d of ['up', 'down', 'up']) { frog.hop(d); run(0.2); }
  assert.equal(frog.score, T.rowPoints);
});

test('input buffer: honoured just inside the window, dropped outside, on death and on pause', () => {
  let s = strip(field());
  s.frog.hop('up'); s.run(0.05);
  s.frog.press('right'); s.frog.release('right');
  s.run(0.4);
  assert.deepEqual([s.frog.x, s.frog.row], [1, 2]);

  s = strip(field());
  s.frog.leapNow('up', 4); // 0.5 s in the air, longer than the buffer
  s.frog.press('up'); s.frog.release('up');
  s.run(1);
  assert.equal(s.frog.row, 5);

  s = strip(field());
  s.frog.leapNow('up', 4);
  s.run(leapDuration(4) - T.bufferSec + 0.03);
  s.frog.press('up'); s.frog.release('up');
  s.run(0.6);
  assert.equal(s.frog.row, 6);

  s = strip(field());
  s.frog.hop('up'); s.frog.press('up'); s.frog.clearInput();
  s.run(0.5);
  assert.equal(s.frog.row, 2);

  s = strip(field());
  s.frog.hop('up'); s.frog.press('left'); s.frog.die('car', { kind: 'bug' });
  assert.equal(s.frog.input.buffer, null);
  s.run(T.respawnSec + 0.5);
  assert.equal(s.frog.x, 0); assert.equal(s.frog.state, 'idle');
});

test('holding a direction repeats after a delay; walls refuse audibly', () => {
  const s = strip(field(), { row: 0 });
  s.frog.press('down'); s.frog.release('down');
  assert.equal(s.of('refuse').length, 1);
  s.frog.press('up');
  s.run(T.repeatDelaySec - 0.03);
  assert.equal(s.frog.stats.hops, 1);
  s.run(0.5);
  assert.ok(s.frog.stats.hops >= 4);
  s.frog.release('up');
  const o = strip(field({ 2: grass({ blocks: [0] }) }));
  assert.equal(o.frog.hop('up'), false);
});

test('charge length picks 2, 3 or 4 tiles; a released early press still leaps', () => {
  assert.equal(leapTiles(0), 2);
  assert.equal(leapTiles(T.leapCharge1Sec - 0.01), 2);
  assert.equal(leapTiles(T.leapCharge1Sec), 3);
  assert.equal(leapTiles(T.leapCharge2Sec), 4);
  for (const [hold, n] of [[0, 2], [0.3, 3], [0.6, 4], [3, 4]]) {
    const s = strip(field());
    s.frog.leapDown(); s.run(hold); s.frog.leapUp(); s.run(0.8);
    assert.equal(s.frog.row, 1 + n);
  }
  const s = strip(field());
  s.frog.hop('up'); s.frog.leapDown(); s.frog.leapUp(); // tapped mid-hop
  s.run(0.8);
  assert.equal(s.frog.row, 4);
  const a = strip(field());
  a.frog.leapDown(); a.frog.press('left'); a.frog.release('left'); a.frog.leapUp(); a.run(0.6);
  assert.deepEqual([a.frog.x, a.frog.row], [-2, 1]);
});

test('leaps spend spring, which regrows and refills from snacks', () => {
  const s = strip(field());
  for (let i = 0; i < T.springPips; i++) { assert.ok(s.frog.leapNow('up', 2)); s.run(0.7); s.frog.spring = T.springPips - 1 - i; }
  s.frog.spring = 0;
  s.frog.leapDown(); s.frog.leapUp();
  assert.equal(s.of('nospring').length, 1);
  s.run(T.springRegenSec + 0.05);
  assert.ok(s.frog.hasSpring());
});

test('a leap clears low traffic and water, and pays for the vault', () => {
  const s = strip(field({ 2: road([['sedan', 0]], { speed: 0.001 }), 3: pond([]) }));
  assert.ok(s.frog.leapNow('up', 3));
  s.run(0.7);
  assert.equal(s.frog.row, 4); assert.equal(s.frog.hearts, 3);
  assert.equal(s.frog.stats.vaults, 1);
  assert.equal(s.frog.points.style, T.vaultPoints);
});

test('tall traffic bonks a leaper back down, and the preview says so', () => {
  const s = strip(field({ 3: road([['bus', 0]], { speed: 0.001 }) }));
  s.frog.leapDown(); s.run(0.3);
  assert.equal(s.frog.leapPreview().danger, true);
  s.frog.leapUp(); s.run(1);
  assert.equal(s.of('bonk').length, 1);
  assert.equal(s.frog.row, 2); assert.equal(s.frog.hearts, 3);
});

test('one mid-air correction per leap', () => {
  const s = strip(field());
  s.frog.leapNow('up', 4); s.run(0.1);
  s.frog.press('right'); s.frog.release('right');
  s.frog.press('right'); s.frog.release('right');
  s.run(0.45);
  assert.deepEqual([s.frog.x, s.frog.row], [1, 5]);
});

test('traffic flattens, costs a heart, breaks the chain and respawns on safe ground with a shield', () => {
  const s = strip(field({ 2: road([['sedan', -3]], { speed: 3 }) }));
  s.frog.award('style', 10, 'near'); s.frog.award('style', 10, 'near');
  s.frog.hop('up'); s.run(1.2 - 0.3);
  assert.equal(s.of('die')[0].cause, 'car');
  assert.equal(s.frog.hearts, 2); assert.equal(s.frog.chain, 0);
  s.run(T.respawnSec);
  assert.equal(s.frog.state, 'idle'); assert.equal(s.frog.row, 1);
  assert.ok(s.frog.shield > 0);
});

test('the hurtbox is kinder than the sprite', () => {
  const s = strip(field({ 2: road([['sedan', 0.85 + T.hurtHalfTiles + 0.03]], { speed: 0 }) }));
  s.frog.hop('up'); s.run(0.5);
  assert.ok(s.frog.alive);
});

test('near misses: leaving just ahead of a car pays, leaving early does not', () => {
  for (const [lead, paid] of [[0.25, true], [1.2, false]]) {
    const speed = 4, start = -(0.85 + T.hurtHalfTiles) - speed * (lead + 0.2);
    const s = strip(field({ 2: road([['sedan', start]], { speed }) }));
    s.frog.hop('up'); s.run(0.2);
    s.frog.hop('up'); s.run(1);
    assert.equal(s.frog.stats.near, paid ? 1 : 0);
    if (paid) assert.ok(s.frog.points.style >= T.nearMissPoints);
  }
});

test('logs carry riders; the current can sweep them away', () => {
  const s = strip(field({ 2: river([[4, 0]], { speed: 1.5 }) }));
  s.frog.hop('up'); s.run(T.hopSec + 0.01);
  const x0 = s.frog.x; s.run(1);
  near(s.frog.x - x0, 1.5, 0.03);
  s.run(4);
  assert.equal(s.of('die')[0].cause, 'swept');
});

test('landing assist nudges a near-miss leap onto the log', () => {
  const s = strip(field({ 3: river([[2, 1.4]], { speed: 0 }) }));
  s.frog.leapNow('up', 2); s.run(0.6);
  assert.equal(s.frog.state, 'idle'); assert.ok(s.frog.ride);
});

test('water: flail, then sink, unless the tongue finds a hold in time', () => {
  let s = strip(field({ 2: pond([4]) }));
  s.frog.hop('up'); s.run(0.2);
  assert.equal(s.frog.state, 'flail');
  s.run(T.flailSec - 0.2);
  assert.equal(s.frog.state, 'flail');
  s.frog.tongueDown(); s.run(0.6);
  assert.equal(s.frog.state, 'idle'); assert.equal(s.frog.stats.rescues, 1); assert.equal(s.frog.hearts, 3);

  s = strip(field({ 2: pond([4]) }));
  s.frog.hop('up'); s.run(0.2 + T.flailSec + 0.05);
  assert.equal(s.of('die')[0].cause, 'water');
});

test('sinking pads give way, with a moment of coyote time', () => {
  for (const [late, saved] of [[T.coyoteSec * 0.5, true], [T.coyoteSec + 0.08, false]]) {
    const s = strip(field({ 2: pond([0], true) }));
    s.frog.hop('up');
    while (s.frog.state !== 'flail') s.run(T.stepSec);
    s.run(late);
    s.frog.press('up'); s.frog.release('up');
    s.run(0.3);
    assert.equal(s.frog.row === 3 && s.frog.state === 'idle', saved);
  }
});

test('tongue: eats flies in reach, ignores those beyond, whiffs at nothing', () => {
  const s = strip(field({ 3: grass({ flies: [{ x: 1 }] }), 9: grass({ flies: [{ x: 0 }] }) }));
  s.frog.tongueDown(); s.run(0.4);
  assert.equal(s.frog.stats.flies, 1); assert.equal(s.frog.points.flies, T.flyPoints);
  s.frog.tongueDown(); s.run(0.4);
  assert.equal(s.of('whiff').length, 1);
});

test('tongue: grab rings zip across hazards; log grabs have a cooldown', () => {
  let s = strip(field({ 2: river([]), 3: river([]), 4: river([]), 5: grass({ anchor: { x: 1 } }) }));
  assert.equal(s.frog.tongueTarget().kind, 'anchor');
  s.frog.tongueDown(); s.run(0.8);
  assert.deepEqual([s.frog.x, s.frog.row], [1, 5]);
  assert.equal(s.frog.points.style, T.grabPoints);

  s = strip(field({ 2: river([]), 3: river([]), 4: river([[4, 0]], { speed: 0.5 }), 5: river([]), 6: river([[6, 0]], { speed: 0.5 }) }));
  s.frog.tongueDown(); s.run(0.6);
  assert.equal(s.frog.row, 4); assert.ok(s.frog.ride);
  assert.equal(s.frog.findGrab(), null);
});

test('a tongue press in mid-air is kept until landing', () => {
  const s = strip(field({ 2: grass(), 3: river([]), 4: river([]), 5: river([]), 6: river([]), 7: grass({ anchor: { x: 0 } }) }), { row: 0 });
  s.frog.leapNow('up', 2); s.run(0.05);
  s.frog.tongueDown(); s.run(1.2);
  assert.equal(s.frog.row, 7);
});

test('leapfrogging a rival bounces over for points, but never into water', () => {
  let s = strip(field());
  s.world.add({ x: 0, row: 2, bot: true, heron: false });
  s.frog.hop('up'); s.run(0.5);
  assert.equal(s.frog.row, 3); assert.equal(s.frog.stats.leapfrogs, 1);
  assert.ok(s.events.some(e => e.type === 'leapfrogged'));
  s = strip(field({ 3: pond([]) }));
  s.world.add({ x: 0, row: 2, bot: true, heron: false });
  s.frog.hop('up'); s.run(0.5);
  assert.equal(s.frog.row, 2); assert.ok(s.frog.alive);
});

test('chains multiply stunts up to the cap and lapse when idle', () => {
  assert.equal(multiplier(0), 1); assert.equal(multiplier(T.chainPerLevel), 2); assert.equal(multiplier(999), T.maxMultiplier);
  const s = strip(field());
  for (let i = 0; i < T.chainPerLevel; i++) s.frog.award('style', 10, 'vault');
  assert.equal(s.frog.award('style', 10, 'vault'), 20);
  assert.equal(s.frog.award('flies', 10, 'fly'), 10);
  s.run(T.chainWindowSec + 0.1);
  assert.equal(s.frog.chain, 0);
});

test('power-ups: frenzy bowls traffic aside, bubbles absorb one hit', () => {
  let s = strip(field({ 2: grass({ flies: [{ x: 0, kind: 'frenzy' }] }), 3: road([['bus', 0]], { speed: 0.01 }), 4: pond([]) }));
  s.frog.hop('up'); s.run(0.2); s.frog.hop('up'); s.run(0.3);
  assert.equal(s.frog.stats.bowls, 1); assert.ok(s.frog.alive);
  s.frog.hop('up'); s.run(T.frenzySec);
  assert.equal(s.frog.frenzy, 0);
  assert.ok(s.of('flail').length === 1, 'water is water again afterwards');

  s = strip(field({ 2: grass({ flies: [{ x: 0, kind: 'bubble' }] }), 3: road([['bus', 0]], { speed: 0.01 }) }));
  s.frog.hop('up'); s.run(0.2); s.frog.hop('up'); s.run(0.3);
  assert.ok(s.frog.alive && !s.frog.bubble && s.frog.hearts === 3);
});

test('only one frog gets each golden dragonfly', () => {
  const s = strip(field({ 3: grass({ flies: [{ x: 0, kind: 'gold' }] }) }));
  const o = s.world.add({ x: 1, row: 1, heron: false });
  s.frog.tongueDown(); o.tongueDown(); s.run(0.5);
  assert.equal(s.frog.stats.golds + o.stats.golds, 1);
});

test('trains hit hard', () => {
  const s = strip(field({ 2: rail() }));
  s.frog.hop('up'); s.run(T.trainWarnSec + 1);
  assert.equal(s.of('die')[0].cause, 'train');
});

test('gates heal and pay by placing', () => {
  const g = T.stageRows - 1;
  const s = strip(field({ [g]: grass({ gate: true }) }), { row: g - 1 });
  s.world.add({ x: 2, row: g + 2, bot: true, heron: false });
  s.frog.hearts = 1;
  s.frog.hop('up'); s.run(0.3);
  const e = s.of('gate')[0];
  assert.equal(e.place, 2); assert.equal(e.n, T.gatePoints + T.placePoints[1]); assert.equal(s.frog.hearts, 2);
});

test('the heron waits, chases, catches idlers and throws them on without points', () => {
  const s = strip(field(), { row: 0, heron: true });
  s.run(T.heronGraceSec - 0.1);
  near(s.frog.heron, -T.heronStartGapTiles);
  s.run(T.heronStartGapTiles / T.heronBaseSpeed + 0.5);
  assert.equal(s.of('die')[0].cause, 'heron');
  s.run(T.respawnSec);
  assert.ok(s.frog.row >= T.heronFlingTiles); assert.equal(s.frog.score, 0); assert.equal(s.frog.progress, 0);
});

test('three strikes and the run is over; inputs are then ignored', () => {
  const s = strip(field());
  for (let i = 0; i < 3; i++) { s.frog.die('water'); s.run(T.respawnSec + 0.05); }
  assert.equal(s.frog.state, 'out'); assert.equal(s.of('out').length, 1);
  s.frog.press('up'); s.frog.tongueDown(); s.frog.leapDown();
  assert.equal(s.frog.state, 'out');
});
