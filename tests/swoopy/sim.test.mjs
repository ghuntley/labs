import test from 'node:test';
import assert from 'node:assert/strict';
import { T, ARC, RACE_SEC, STEP } from '../../games/swoopy/js/tuning.js';
import { CAST, KINDS, UNLOCKS, PLUMAGE, CAUSES, DISTRICTS, unlockedAt, nextUnlock } from '../../games/swoopy/js/cast.js';
import { Schedule, raceCourse, raceAt, legStart, pathX, pathGuard, pool, rng } from '../../games/swoopy/js/course.js';
import { createRun, step, tap, poop, summon, predict, dangerous, placeCrowd, skipTo, finish, clearInput, timeToSky, launchVelocity } from '../../games/swoopy/js/sim.js';
import { createBot, drive, botTape, sampleTape } from '../../games/swoopy/js/bot.js';

const run = (g, sec) => { for (let i = 0, n = Math.round(sec / STEP); i < n; i++) step(g); return g; };
const until = (g, fn, max = 10) => { for (let i = 0; i < max / STEP && !fn(g); i++) step(g); assert.ok(fn(g), 'condition reached'); return g; };
const street = (list = [], o = {}) => { const g = createRun({ seed: 3, ...o }); g.stay = true; placeCrowd(g, list.map(c => ({ kind: 'tradie', speed: 0, x: 0, ...c }))); return g; };
const events = (g, type) => g.events.filter(e => e.type === type);
const reset = g => { for (const p of g.people) Object.assign(p, { x: p.x0, v: 0, fleeUntil: 0 }); return g; };
const dive = g => { assert.ok(tap(g)); until(g, g => g.over || g.bird.state !== 'swoop', 4); return g; };

test('the swoop arc follows its designed drop, timing and span', () => {
  const g = street();
  assert.equal(g.bird.x, -T.arena.perchXM);
  assert.ok(tap(g));
  assert.equal(g.bird.state, 'swoop', 'answers on the same frame');
  let low = Infinity, at = 0;
  while (g.bird.state === 'swoop') { step(g); if (g.bird.y < low) { low = g.bird.y; at = g.t; } }
  assert.ok(Math.abs(low - ARC.bottomYM) < 0.01);
  assert.ok(Math.abs(at - T.flight.halfSec) < 0.02);
  assert.ok(Math.abs(g.t - ARC.fullSec) < 0.02);
  assert.ok(Math.abs(g.bird.x - T.arena.perchXM) < 0.15);
  assert.equal(g.bird.dir, -1, 'turns to face back across the street');
});

test('the arc is the same at 60 and 120 steps a second', () => {
  const a = street(), b = street();
  tap(a); tap(b);
  for (let i = 0; i < 60; i++) step(a, 1 / 120);
  for (let i = 0; i < 30; i++) step(b, 1 / 60);
  assert.ok(Math.abs(a.bird.y - b.bird.y) < 1e-6 && Math.abs(a.bird.x - b.bird.x) < 1e-6);
});

test('a second tap pulls up once; a double-fire is ignored', () => {
  const g = street();
  tap(g);
  run(g, T.flight.pullUpMinSec / 2);
  assert.equal(tap(g), false);
  run(g, 0.4);
  const y = g.bird.y;
  assert.ok(tap(g));
  assert.ok(g.bird.vy >= T.flight.pullUpMinMps);
  run(g, 0.05);
  assert.equal(tap(g), false, 'only one pull-up per swoop');
  until(g, g => g.bird.state === 'hover');
  assert.ok(y > ARC.bottomYM + 1);
  run(g, 4);
  assert.ok(Math.abs(Math.abs(g.bird.x) - T.arena.perchXM) < 0.05, 'glides back to a perch');
});

test('a tap just before the sky queues the next swoop', () => {
  const near = left => { const g = street(); tap(g); until(g, g => g.bird.vy > 0 && timeToSky(g.bird) <= left); return g; };
  const inside = near(T.flight.bufferSec - 0.03);
  assert.ok(tap(inside));
  until(inside, g => g.dives === 2, 0.5);
  assert.equal(events(inside, 'pull').length, 0);

  const outside = near(T.flight.bufferSec + 0.08);
  tap(outside);
  assert.equal(events(outside, 'pull').length, 1, 'too early is a pull-up');

  const paused = near(0.1);
  tap(paused); clearInput(paused);
  run(paused, 0.5);
  assert.equal(paused.dives, 1, 'pausing drops the queued tap');

  T.switches.buffer = false;
  try { const off = near(0.1); tap(off); run(off, 0.5); assert.equal(off.dives, 1); } finally { T.switches.buffer = true; }
});

test('chains and repeat hits multiply the score', () => {
  const g = street([{ x: -1.2 }, { x: 0 }, { x: 1.2 }]);
  dive(g);
  const hits = events(g, 'points').filter(e => e.kind === 'hit');
  assert.deepEqual(hits.map(e => e.chain), [1, 2, 3]);
  hits.forEach((e, i) => assert.equal(e.pts, T.score.basePts * (i + 1) + (e.perfect ? T.score.perfectPts : 0)));
  assert.equal(events(g, 'points').find(e => e.kind === 'streak').pts, T.score.streakPts * 3);
  g.events.length = 0;
  run(g, 4);
  dive(reset(g));
  const again = events(g, 'points')[0];
  assert.equal(again.repeat, 2);
  assert.equal(again.pts, T.score.basePts * 2 + (again.perfect ? T.score.perfectPts : 0));
  assert.equal(g.score % 10, 0);
});

test('targets get generous reach and hazards a tight one', () => {
  assert.ok(T.hit.reachXM > T.hit.hurtXM && T.hit.reachYM > T.hit.hurtYM);
  const probe = (kind, gap) => {
    const g = street([{ kind, x: 0 }]);
    const p = g.people[0];
    return predict(g, { x: -0.01, y: p.top + gap, vx: 0.01, vy: 0 }, 0.05).length;
  };
  assert.equal(probe('tradie', T.hit.reachYM - 0.05), 1);
  assert.equal(probe('tradie', T.hit.reachYM + 0.05), 0);
  assert.equal(probe('cyclist', T.hit.hurtYM - 0.05), 1);
  assert.equal(probe('cyclist', T.hit.hurtYM + 0.05), 0);
});

test('armed posties punish head-on and reward an ambush from behind', () => {
  const front = dive(street([{ kind: 'postie', armed: true }]));
  assert.equal(front.lives, 2);
  assert.equal(front.cause, 'postie');
  assert.equal(front.score, 0);

  const back = dive(street([{ kind: 'postie', armed: true }], { side: 1 }));
  assert.equal(back.lives, 3);
  assert.equal(back.ambushes, 1);
  assert.ok(back.score >= T.score.basePts * T.score.ambushMult);
  assert.equal(back.people[0].armed, false, 'one ambush disarms');

  const calm = dive(street([{ kind: 'postie' }]));
  assert.equal(calm.lives, 3);
  assert.equal(calm.ambushes, 0);
});

test('mercy protects after a hit and the last feather ends the run', () => {
  const g = street([{ kind: 'cyclist' }]);
  g.bird.hurtAt = T.flight.halfSec - T.hit.mercySec + 0.3;
  dive(g);
  assert.equal(g.lives, 3);
  const h = street([{ kind: 'cyclist' }], { lives: 1 });
  dive(h);
  assert.ok(h.over);
  assert.equal(tap(h), false);
  assert.equal(poop(h), false);
  finish(h);
  assert.equal(events(h, 'over').length, 1);
  assert.ok(CAUSES[h.cause]);
});

test('pulling up just short of a hazard pays a close shave', () => {
  const g = street([{ kind: 'cyclist' }]);
  tap(g);
  until(g, g => predict(g, g.bird, T.hit.shaveSec - 0.1).some(c => c.bad));
  tap(g);
  until(g, g => g.bird.state === 'hover');
  assert.equal(g.shaves, 1);
  assert.equal(g.lives, 3);
  assert.equal(g.score, T.score.shavePts);
  const early = street([{ kind: 'cyclist', x: 2 }]);
  tap(early); run(early, 0.1); tap(early);
  assert.equal(early.shaves, 0);
});

test('Cranky Col raises his brolly toward the attacker and turns about', () => {
  const g = street([{ kind: 'grump' }]);
  g.people[0].hits = 1;
  dive(g);
  const p = g.people[0];
  assert.equal(p.guard, -1);
  assert.ok(dangerous(p, 1) && !dangerous(p, -1));
  run(g, T.crowd.guardTurnSec);
  assert.equal(p.guard, 1);
  run(g, T.crowd.guardSec);
  assert.equal(p.guard, 0);
});

test('ten droppings, a cooldown, and bigger pay for hazards', () => {
  const g = street([{ kind: 'cyclist', x: -T.arena.perchXM }]);
  assert.ok(poop(g));
  assert.equal(poop(g), false);
  assert.equal(events(g, 'refuse').length, 1);
  run(g, 1.5);
  assert.equal(g.score, CAST.cyclist.poop);
  assert.equal(events(g, 'points')[0].kind, 'jackpot');
  for (let i = 1; i < T.poop.count; i++) { assert.ok(poop(g)); run(g, T.poop.cooldownSec + 0.02); }
  assert.equal(poop(g), false);
  run(g, 2);
  assert.equal(g.splats, 1, 'each local can only be splatted once');
  assert.ok(g.drops.some(d => d.landed >= 0));
  run(g, T.poop.splatSec + 1);
  assert.equal(g.drops.length, 0);
});

test('the meter fills, decays when idle and summons a cassowary', () => {
  const g = street([{ x: -1 }, { x: 0.5 }, { kind: 'cyclist', x: 7 }]);
  assert.equal(summon(g), false);
  dive(g);
  const c = g.charge;
  assert.ok(c > 0);
  run(g, T.boost.decayDelaySec + 1);
  assert.ok(g.charge < c);
  g.charge = T.boost.maxCharge - 1; g.chargeAt = g.t;
  dive(reset(g));
  reset(g);
  assert.ok(g.charged);
  const before = g.score;
  assert.ok(summon(g));
  assert.equal(summon(g), false);
  until(g, g => !g.cass, 5);
  assert.equal(g.score - before, T.boost.cassowaryPts * 2 + T.boost.cassowaryHazardPts);
  assert.equal(events(g, 'stampede')[0].hits, 3);
});

test('a dropping on your own cassowary is the secret jackpot', () => {
  const g = street([], { side: 1 });
  g.charged = true; summon(g);
  const fall = Math.sqrt((2 * (T.arena.perchYM - 0.2 - 2.1)) / T.poop.gravityMps2);
  until(g, g => g.cass.x > T.arena.perchXM - fall * T.boost.cassowaryMps);
  poop(g);
  run(g, 1.2);
  assert.equal(g.score, T.poop.cassowaryPts);
});

test('classic runs move through the districts as the score climbs', () => {
  const g = createRun({ seed: 9 });
  for (let d = 1; d < DISTRICTS.length; d++) {
    g.score = T.classic.districtPts[d];
    run(g, 0.1);
    assert.ok(g.transit);
    assert.equal(tap(g), false);
    run(g, T.classic.transitSec + 0.1);
    assert.equal(g.district, d);
    assert.ok(g.people.length > 0, 'the next street is already busy');
    assert.ok(g.sched.kinds.some(k => CAST[k].from === d));
  }
});

test('the opening is safe and cyclists ring before they arrive', () => {
  for (let seed = 1; seed < 20; seed++) {
    const list = new Schedule(seed).until(60);
    assert.equal(list.find(e => e.kind === 'postie').armed, false);
    assert.ok(list.find(e => e.kind === 'cyclist').t0 >= T.crowd.cyclistFirstSec);
    assert.ok(list.every((e, i) => !i || e.t0 >= list[i - 1].t0));
    const g = createRun({ seed });
    assert.ok(g.people.some(p => Math.abs(p.x) < T.arena.viewHalfM), `seed ${seed} opens with someone in view`);
  }
  const g = createRun({ seed: 4 });
  until(g, g => events(g, 'bell').length, 30);
  const bell = events(g, 'bell')[0], cyc = g.people.find(p => p.id === bell.id);
  assert.ok((bell.x - T.arena.viewHalfM) / cyc.speed > T.crowd.cyclistWarnSec - 0.05);
});

test('the same seed walks the same street', () => {
  const a = JSON.stringify(raceCourse(77));
  for (let i = 0; i < 10; i++) raceCourse(1000 + i); // flush the cache
  assert.equal(JSON.stringify(raceCourse(77)), a);
  assert.notEqual(JSON.stringify(raceCourse(78)), a);
  const ids = raceCourse(77).flat().map(e => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(Math.max(...ids) <= 5000);
});

test('races keep every racer on identical paths and end on time', () => {
  assert.equal(RACE_SEC, 90);
  const a = createRun({ mode: 'race', seed: 5 }), b = createRun({ mode: 'race', seed: 5 });
  const bot = createBot(1, 1);
  while (a.t < 70) { drive(bot, a); step(a); step(b); }
  assert.ok(a.swoops > 10);
  assert.deepEqual(a.people.map(p => [p.id, p.x, p.guard]), b.people.map(p => [p.id, p.x, p.guard]));
  const c = createRun({ mode: 'race', seed: 5 });
  skipTo(c, b.t);
  assert.equal(c.district, 2);
  assert.deepEqual(c.people.map(p => p.id), b.people.map(p => p.id));
  run(b, 21);
  assert.ok(b.over);
  assert.ok(Math.abs(b.t - RACE_SEC) < 0.02);
});

test('race timeline and dropping in mid-flight', () => {
  assert.deepEqual([raceAt(0).leg, raceAt(legStart(1)).leg, raceAt(89).leg], [0, 1, 2]);
  assert.ok(raceAt(T.race.legSec + 1).transit);
  assert.ok(!raceAt(89.9).transit);
  const g = createRun({ mode: 'race', seed: 2 });
  skipTo(g, T.race.legSec + 1);
  assert.ok(g.transit);
  run(g, T.race.transitSec);
  assert.equal(g.district, 1);
  assert.equal(g.bird.state, 'hover');
  const e = { t0: 0, x0: 10, speed: 1, guardAt: 5 };
  assert.equal(pathX(e, 6), pathX(e, 8));
  assert.equal(pathGuard(e, 4), 0);
  assert.equal(pathGuard(e, 5.1), -pathGuard(e, 5.1 + T.crowd.guardTurnSec));
});

test('losing every feather in a race only grounds you briefly', () => {
  const g = createRun({ mode: 'race', seed: 5, lives: 1 });
  for (let i = 0; i < 60 / STEP && !g.groundedUntil; i++) {
    const b = g.bird;
    if (b.state === 'hover' && g.tick % 6 === 0) { const v = launchVelocity(b); if (predict(g, { x: b.x, y: b.y, ...v })[0]?.bad) tap(g); }
    step(g);
  }
  assert.ok(g.groundedUntil > g.t);
  assert.ok(!g.over);
  assert.equal(tap(g), false);
  run(g, T.lives.groundedSec + 0.05);
  assert.equal(g.lives, 1);
});

test('AI rivals are repeatable and stronger ones score more', () => {
  let strong = 0, weak = 0;
  for (let s = 1; s <= 4; s++) {
    const a = botTape(s, 0), c = botTape(s, 2);
    strong += a.final; weak += c.final;
    assert.equal(sampleTape(a, RACE_SEC).score, a.final);
    assert.notEqual(a.name, c.name);
    for (let i = 1; i < a.n; i++) assert.ok(a.sc[i] >= a.sc[i - 1]);
  }
  assert.ok(strong > weak, `${strong} > ${weak}`);
  const play = () => { const g = createRun({ seed: 12, limit: 40 }), b = createBot(2, 0.7); while (!g.over) { drive(b, g); step(g); } return [g.score, g.swoops, g.bird.x]; };
  assert.deepEqual(play(), play());
});

test('random mashing never breaks the simulation', () => {
  const r = rng(99);
  for (const mode of ['classic', 'race']) {
    const g = createRun({ mode, seed: 31, lives: 50, limit: 120, roster: UNLOCKS });
    let last = 0;
    while (!g.over) {
      if (r() < 0.02) tap(g);
      if (r() < 0.003) poop(g);
      if (r() < 0.01) summon(g);
      step(g);
      g.events.length = 0;
      const b = g.bird;
      assert.ok(Number.isFinite(b.x) && Math.abs(b.x) < 16 && b.y > 1 && b.y < 9, `${b.x},${b.y}`);
      assert.ok(g.score >= last && g.score % 10 === 0);
      assert.ok(g.poops >= 0 && g.charge >= 0 && g.charge <= T.boost.maxCharge);
      last = g.score;
    }
  }
});

test('the cast is complete and unlocks in order', () => {
  for (const k of KINDS) {
    const c = CAST[k];
    assert.ok(c.name && c.blurb && c.lines.length && c.walk[0] <= c.walk[1], k);
    assert.ok(c.top + T.hit.reachYM > ARC.bottomYM, `${k} is reachable`);
    if (c.hazard) assert.ok(c.whack.length && CAUSES[k], k);
  }
  assert.ok(unlockedAt(0).length >= 3);
  assert.equal(unlockedAt(CAST[nextUnlock(0)].unlock).length, unlockedAt(0).length + 1);
  assert.equal(nextUnlock(1e6), null);
  assert.deepEqual(pool(unlockedAt(0), 0), unlockedAt(0));
  assert.ok(PLUMAGE.every((p, i) => !i || p.unlock > PLUMAGE[i - 1].unlock));
});
