import test from 'node:test';
import assert from 'node:assert/strict';
import { SIM, FEEL, RULES } from '../../games/event-horizon-golf/js/tuning.js';
import * as P from '../../games/event-horizon-golf/js/physics.js';
import { COURSE } from '../../games/event-horizon-golf/js/course.js';
import { HolePlay, strokePoints, maxStrokes, scoreName, totals, MAX_HOLE_POINTS, POINTS, styleOf } from '../../games/event-horizon-golf/js/game.js';
import { solve, pickRobust, botShot, makeRng, routeLeft } from '../../games/event-horizon-golf/js/solver.js';

const deg = d => P.angleToStep((d * Math.PI) / 180);
// An empty field with a far-off green, for isolated physics checks.
const field = (extra = {}) => P.compile({
  name: 'test', par: 3, size: [4000, 4000], tee: [-1500, -1500], cup: [1700, 1700],
  islands: [{ surface: 'tee', shape: [[-1500, -1500, 50]] }, { surface: 'green', shape: [[1700, 1700, 150]] }],
  ...extra,
});
const hole = (extra = {}) => ({ x: 0, y: 0, r: 60, pull: 230, reach: 1000, ...extra });
const origin = { x: -1200, y: 0 };

test('deterministic trig matches Math closely', () => {
  for (let a = -10; a < 10; a += 0.137) {
    assert.ok(Math.abs(P.dsin(a) - Math.sin(a)) < 1e-6);
    assert.ok(Math.abs(P.dcos(a) - Math.cos(a)) < 1e-6);
    assert.ok(Math.abs(P.datan2(Math.sin(a), Math.cos(a)) - Math.atan2(Math.sin(a), Math.cos(a))) < 1e-4);
  }
  assert.equal(P.angleToStep(-Math.PI / 2), 5400);
  assert.equal(P.angleToStep(P.stepToAngle(1234)), 1234);
});

test('more power carries further, and the anchor stops the ball in open space', () => {
  const c = field();
  let last = 0;
  for (const p of [100, 300, 500, 800, 1000]) {
    const b = P.simulate(c, origin, { a: 0, p });
    assert.equal(b.state, 'rest');
    assert.equal(b.isl, -1);
    const d = b.x - origin.x;
    assert.ok(d > last);
    last = d;
  }
  assert.ok(last > 800 && last < 1200, `full carry ${last}`);
});

test('gravity bends a passing shot toward the black hole', () => {
  const c = field({ bodies: [hole()] });
  const b = P.launch(c, { x: -500, y: 250 }, { a: 0, p: 1000 });
  for (let i = 0; i < 150; i++) P.step(c, b);
  assert.ok(b.vy < -20 && b.y < 250);
  assert.equal(P.gravity(c, 1001, 0).x, 0, 'no pull beyond reach');
  assert.ok(P.gravity(field({ bodies: [hole({ kind: 'white' })] }), 200, 0).x > 0, 'white holes push');
});

test('crossing the event horizon loses the ball; the grip ring blocks anchoring', () => {
  const c = field({ bodies: [hole()] });
  const b = P.simulate(c, { x: -400, y: 0 }, { a: 0, p: 800 });
  assert.equal(b.state, 'lost');
  assert.equal(b.cause, 'horizon');
  const g = c.bodies[0].grip;
  assert.ok(g > 60);
  assert.equal(P.canAnchor(c, g - 2, 0), false);
  assert.equal(P.canAnchor(c, g + 2, 0), true);
  assert.equal(P.canAnchor(c, g + 2, 0, P.massScale(5)), false, 'fed mass widens the grip');
});

test('a close pass pays one slingshot boost', () => {
  const c = field({ bodies: [hole()] });
  let found = null;
  for (let d = -40; d <= 40 && !found; d += 1) {
    const b = P.simulate(c, { x: -500, y: 0 }, { a: deg(d), p: 1000 }, { events: true });
    if (b.slings && b.state === 'rest') found = b;
  }
  assert.ok(found);
  assert.equal(found.events.filter(e => e.type === 'sling').length, 1);
  assert.ok(found.peak > found.launchSpeed);
  assert.ok(styleOf(found).some(k => k === 'sling' || k === 'orbit'));
});

test('spin drags space around the hole', () => {
  const c = field({ bodies: [hole({ spin: 1 })] });
  assert.ok(P.gravity(c, 150, 0).y > 0);
  assert.ok(P.gravity(field({ bodies: [hole({ spin: -1 })] }), 150, 0).y < 0);
});

test('leaving the drift is fatal only after the grace period', () => {
  const c = field({ drift: [[-1200, 0, 100]] });
  const b = P.simulate(c, origin, { a: 0, p: 700 });
  assert.equal(b.cause, 'space');
  const spent = P.carrySec(700) * SIM.stepHz, grace = SIM.voidGraceSec * SIM.stepHz;
  assert.ok(Math.abs(b.n - (spent + grace)) <= 3, `${b.n} vs ${spent + grace}`);
  assert.equal(P.simulate(field(), { x: 1900, y: 0 }, { a: 0, p: 900 }).cause, 'space');
});

test('turf catches a drive and surfaces change the roll', () => {
  const roll = surface => {
    const c = field({ islands: [{ surface, shape: [[-600, 0, 1500, 0, 100]] }, { surface: 'green', shape: [[1700, 1700, 150]] }] });
    const b = P.simulate(c, { x: -1000, y: 0 }, { a: 0, p: 800 });
    assert.equal(b.state, 'rest');
    assert.ok(b.landAt > 0);
    return b.x - b.landX;
  };
  const sand = roll('sand'), fairway = roll('fairway'), ice = roll('ice');
  assert.ok(sand < fairway && fairway < ice, `${sand} ${fairway} ${ice}`);
  assert.ok(P.launchSpeed(800, 0, 'sand') < P.launchSpeed(800, 0, 'fairway'));
});

test('putts drop at a sensible pace and lip out when hammered', () => {
  const c = field({ cup: [0, 0], islands: [{ surface: 'green', shape: [[0, 0, 400]] }] });
  assert.equal(P.defaultClub(c, -100, 0), 1);
  assert.equal(P.simulate(c, { x: -100, y: 0 }, { a: 0, p: 450, k: 1 }).state, 'sunk');
  const hard = P.simulate(c, { x: -30, y: 0 }, { a: 0, p: 1000, k: 1 });
  assert.ok(hard.lip);
  assert.equal(P.simulate(c, { x: -300, y: 0 }, { a: 0, p: 100, k: 1 }).state, 'rest');
  assert.equal(P.launch(field(), origin, { a: 0, p: 500, k: 1 }).club, 0, 'no putting in space');
});

test('walls bounce, wormholes carry, gates boost, dust drags and beams vaporise', () => {
  const wall = P.simulate(field({ walls: [[-1000, -200, -1000, 200, 10]] }), origin, { a: 0, p: 900 });
  assert.ok(wall.bounces >= 1 && wall.x < -1000);

  const warp = P.simulate(field({ portals: [{ a: [-1000, 0], b: [500, 500], enter: 0, exit: 90 }] }), origin, { a: 0, p: 700 }, { path: true });
  assert.equal(warp.portals, 1);
  assert.ok(Math.abs(warp.x - 500) < 1 && warp.y > 600);
  assert.ok(warp.path.some(Number.isNaN));

  const plain = P.simulate(field(), origin, { a: 0, p: 600 });
  const gated = P.simulate(field({ gates: [[-1100, 0, 40]] }), origin, { a: 0, p: 600 });
  const dusty = P.simulate(field({ dust: [{ shape: [[-1100, 0, -900, 0, 80]] }] }), origin, { a: 0, p: 600 });
  assert.ok(gated.boosted === 1 && gated.x > plain.x + 100);
  assert.ok(dusty.x < plain.x - 50);

  const jet = field({ jets: [{ x: -1000, y: -200, len: 400, period: 1e9, phase: 0.25 }] });
  assert.equal(P.simulate(jet, origin, { a: 0, p: 800 }).cause, 'jet');
  const bumper = P.simulate(field({ rocks: [{ x: -1000, y: 0, r: 30, kind: 'bumper' }] }), origin, { a: 0, p: 800 }, { events: true });
  assert.ok(bumper.events.some(e => e.type === 'bump'));
});

test('drop timing: refused before the minimum, allowed on it, and replayable', () => {
  const c = field(), min = Math.ceil(SIM.dropMinSec * SIM.stepHz);
  const b = P.launch(c, origin, { a: 0, p: 1000 });
  while (b.n < min - 1) P.step(c, b);
  assert.equal(P.requestDrop(b), false);
  P.step(c, b);
  assert.equal(P.requestDrop(b), true);
  while (b.state === 'live') P.step(c, b);
  const again = P.simulate(c, origin, { a: 0, p: 1000, s: b.dropAt });
  assert.deepEqual([again.x, again.y, again.n], [b.x, b.y, b.n]);
  assert.ok(b.x - origin.x < 200);
});

test('an early drop press is buffered, expires, and is cleared by pause or the end of a shot', () => {
  const c = field();
  const fresh = () => { const g = new HolePlay(c); g.lie = { ...origin }; g.hit({ a: 0, p: 1000 }); return g; };
  let g = fresh();
  assert.equal(g.pressDrop(), 'queued');
  for (let i = 0; i < 30; i++) g.tick();
  assert.ok(g.ball.dropped);

  g = fresh(); g.pressDrop(); g.clearBuffer();
  for (let i = 0; i < 30; i++) g.tick();
  assert.equal(g.ball.dropped, false);
  assert.equal(g.pressDrop(), 'now');
  g.tick();
  assert.equal(g.pressDrop(), 'no');

  g = fresh(); g.pressDrop(); g.dropBuffer = 3; // window shorter than the wait
  for (let i = 0; i < 30; i++) g.tick();
  assert.equal(g.ball.dropped, false);
  assert.ok(FEEL.dropBufferSec > SIM.dropMinSec);

  g = fresh(); g.pressDrop(); g.concede();
  assert.equal(g.dropBuffer, 0);
  assert.equal(g.pressDrop(), 'no');
});

const play = (g, shot) => { assert.ok(g.hit(shot)); let out; while (!(out = g.tick())); return out; };

test('a lost ball costs a stroke and returns to the last lie; the cap ends the hole', () => {
  const c = P.compile(COURSE[0]), g = new HolePlay(c);
  const into = { a: P.angleToStep(Math.atan2(c.bodies[0].y - c.tee.y, c.bodies[0].x - c.tee.x)), p: 800 };
  const out = play(g, into);
  assert.equal(out.cause, 'horizon');
  assert.equal(g.strokes, 1 + RULES.penaltyStrokes);
  assert.deepEqual(g.lie, c.tee);
  while (!g.done) play(g, into);
  assert.equal(g.strokes, maxStrokes(3));
  assert.equal(g.sunk, false);
  assert.equal(g.hit(into), null);

  const free = new HolePlay(c, { penalty: 0 });
  play(free, into);
  assert.equal(free.strokes, 1);
});

test('scoring rewards fewer strokes and stays inside the board limit', () => {
  assert.equal(strokePoints(3, 3), 300);
  assert.equal(strokePoints(2, 3), 400);
  assert.equal(strokePoints(1, 3), 500 + POINTS.ace);
  assert.equal(strokePoints(9, 3), 0);
  assert.equal(strokePoints(3, 3, false), 0);
  assert.equal(scoreName(1, 4), 'Hole in one!');
  assert.equal(scoreName(3, 4), 'Birdie!');
  assert.equal(maxStrokes(5), RULES.strokeCap);
  assert.deepEqual(totals([{ strokes: 2, points: 400 }, { strokes: 4, points: 200 }], COURSE), { strokes: 6, par: 6, points: 600, played: 2, rel: 0 });
  assert.ok(MAX_HOLE_POINTS * 9 <= 17100);
});

test('shots replay identically, even interleaved with other simulations', () => {
  for (const def of COURSE) {
    const c = P.compile(def), shot = { a: 300, p: 820, t: 777, m: 2 };
    const one = P.simulate(c, c.tee, shot);
    const b = P.launch(c, c.tee, shot);
    while (b.state === 'live') { P.step(c, b); if (b.n % 50 === 0) P.simulate(c, c.tee, { a: 2000, p: 500, t: 3000 }, { limit: 20 }); }
    assert.deepEqual([b.x, b.y, b.state, b.n], [one.x, one.y, one.state, one.n], def.name);
  }
});

for (const [i, def] of COURSE.entries()) {
  test(`hole ${i + 1} ${def.name} is sound and playable at par`, () => {
    const c = P.compile(def);
    assert.ok(P.islandAt(c, c.tee.x, c.tee.y) >= 0);
    assert.ok(c.cupIsland >= 0);
    assert.equal(P.lieSurface(c, c.cup.x, c.cup.y), 'green');
    assert.equal(c.motes.length, 3);
    assert.ok(c.comet);
    assert.ok(c.bodies.some(b => b.kind === 'hole'));
    assert.ok(routeLeft(c, c.tee.x, c.tee.y) < 5000);
    for (const p of [c.tee, c.cup, ...c.motes, c.comet]) assert.ok(Math.abs(p.x) < c.hw && Math.abs(p.y) < c.hh);

    const g = new HolePlay(c);
    let t = 600;
    while (!g.done) {
      const pick = pickRobust(c, g.lie, solve(c, g.lie, { t, angles: 72, powers: 10, refine: 4 }));
      play(g, pick.shot);
      t += 480;
    }
    assert.ok(g.sunk, 'the caddie finishes');
    assert.ok(g.strokes <= def.par, `${g.strokes} on a par ${def.par}`);
  });
}

test('bots hit legal shots and a skilled bot beats a wild one', () => {
  const c = P.compile(COURSE[0]);
  const res = solve(c, c.tee, { angles: 60, powers: 10 });
  const rand = makeRng(5);
  const score = skill => {
    let sum = 0;
    for (let i = 0; i < 20; i++) {
      const s = botShot(c, c.tee, res, skill, rand);
      assert.ok(Number.isInteger(s.a) && s.a >= 0 && s.a < SIM.angleSteps && s.p >= 1 && s.p <= SIM.powerSteps);
      const b = P.simulate(c, c.tee, s);
      sum += b.state === 'lost' ? 2000 : Math.hypot(b.x - c.cup.x, b.y - c.cup.y);
    }
    return sum;
  };
  assert.ok(score(1) < score(0));
});

test('the opening boost gate on a hole is a help more often than a trap', () => {
  for (const def of COURSE.filter(h => h.gates)) {
    const c = P.compile(def);
    let ok = 0, bad = 0;
    for (let t = 0; t < 960; t += 480) for (let p = 200; p <= 1000; p += 100) for (let a = 0; a < 7200; a += 30) {
      const b = P.simulate(c, c.tee, { a, p, t });
      if (b.gates & 1) b.state === 'lost' ? bad++ : ok++;
    }
    assert.ok(ok > bad, `${def.name}: ${ok} safe, ${bad} lost`);
  }
});

test('nominal putt roll and its inverse agree', () => {
  for (const d of [40, 120, 250]) assert.ok(Math.abs(P.puttRoll(P.puttPowerFor(d)) - d) < 3);
});
