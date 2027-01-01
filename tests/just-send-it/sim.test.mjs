import test from 'node:test';
import assert from 'node:assert/strict';
import { T, hopGravity, hopSpeed } from '../../games/just-send-it/js/tuning.js';
import { CUP } from '../../games/just-send-it/js/cup.js';
import { buildCourse, gapAt, LANES } from '../../games/just-send-it/js/course.js';
import { createRunner, step, press, clearInput, placeAt, mult, nextChain, chainWindow, isMoment, shove, flightY } from '../../games/just-send-it/js/sim.js';
import { createRace, tick, summary, standings } from '../../games/just-send-it/js/race.js';
import { createBrain, drive } from '../../games/just-send-it/js/bots.js';

const DT = T.stepSec;
const course = buildCourse(42);
const run = (r, sec, fn) => { for (let i = 0; i < Math.round(sec / DT); i++) { fn?.(r); step(r, DT); } };
const until = (r, fn, max = 10) => { for (let i = 0; i < max / DT; i++) { if (fn(r)) return true; step(r, DT); } return fn(r); };
const types = r => r.events.map(e => e.type);
const ev = (r, type) => r.events.find(e => e.type === type);

// A bare stretch of road holding only the given things.
function arena(...things) {
  const list = things.map((t, i) => ({ id: i, leg: 0, x: 0, y: 0, ...t }));
  const c = { ...course, things: list, gaps: list.filter(t => t.type === 'gap') };
  const r = createRunner(c); r.v = T.baseMps; r.s = 100;
  return r;
}
const gap = (o = {}) => ({ type: 'gap', s: 160, len: 40, kickX: 0, kickHalf: 99, chains: 1, helper: 0, ...o });

test('courses are deterministic, ordered and well formed', () => {
  assert.deepEqual(buildCourse(42).things, course.things);
  assert.notDeepEqual(buildCourse(43).things, course.things);
  for (let seed = 1; seed <= 60; seed++) {
    const c = buildCourse(seed * 7919);
    assert.equal(c.crowns.length, CUP.crowns.length);
    for (const g of c.crowns) assert.ok(Math.abs(g.s - CUP.crowns[g.i]) < 110, `crown ${g.i} near its mark`);
    assert.equal(c.gaps.filter(g => g.mega).length, 4);
    assert.ok(c.gaps.at(-1).final);
    assert.equal(c.things.filter(t => t.type === 'perks').length, 3);
    assert.ok(c.things.filter(t => t.type === 'button').length >= 2, 'the button medal is reachable');
    let prev = -1;
    for (const t of c.things) {
      assert.ok(t.s >= prev); prev = t.s;
      assert.ok(Math.abs(t.x) <= T.halfWidthM);
      if (t.type === 'spark' && !t.air) assert.equal(gapAt(c, t.s), null);
      else if (!t.air && t.type !== 'gap') for (const g of c.gaps) assert.ok(t.s < g.s - 8 || t.s > g.s + g.len + 8, `${t.type} clear of gaps (seed ${seed})`);
    }
    const moments = c.things.filter(isMoment);
    for (let i = 1; i < moments.length; i++) {
      const a = moments[i - 1], end = a.s + (a.len ?? 0);
      assert.ok(moments[i].s - end > 25, 'moments leave room to breathe');
    }
  }
});

test('every row of hard obstacles leaves a lane open', () => {
  for (let seed = 1; seed < 30; seed++) {
    const rows = new Map();
    for (const t of buildCourse(seed).things) if (t.type === 'block' || t.type === 'trap') rows.set(t.s, (rows.get(t.s) ?? 0) + 1);
    for (const n of rows.values()) assert.ok(n < LANES.length);
  }
});

test('the opening teaches a leap, then a smash, then a choice', () => {
  assert.deepEqual(course.things.filter(isMoment).slice(0, 3).map(t => t.type), ['gap', 'wall', 'doors']);
});

test('hop height and timing follow the tuning', () => {
  const r = arena();
  assert.ok(Math.abs(hopSpeed() ** 2 / (2 * hopGravity()) - T.hopHeightM) < 1e-9);
  press(r);
  let top = 0, t = 0, apexAt = 0;
  while (r.state === 'hop') { step(r, DT); t += DT; if (r.y > top) { top = r.y; apexAt = t; } }
  assert.ok(Math.abs(top - T.hopHeightM) < 0.15);
  assert.ok(Math.abs(apexAt - T.hopApexSec) < 0.04);
  assert.ok(t - apexAt < apexAt, 'falls faster than it rises');
});

test('steering starts fast, stops faster and obeys at once', () => {
  const r = arena(); r.steer = 1; step(r, DT);
  assert.ok(r.x > 0, 'moves on the first step');
  run(r, T.steerAccelSec + 0.02); assert.ok(Math.abs(r.vx - T.steerMps) < 1e-6);
  r.steer = 0; run(r, T.steerStopSec + 0.02); assert.equal(r.vx, 0);
  r.steer = 1; run(r, 2); assert.ok(r.x <= T.halfWidthM);
});

test('an instant send is fearless and beats a hesitant one', () => {
  const go = wait => { const r = arena(gap()); until(r, q => q.target); run(r, wait); press(r); return r; };
  const fast = go(0.1), slow = go(T.fearlessSec + 0.15);
  assert.equal(ev(fast, 'send').grade, 'fearless');
  assert.equal(ev(slow, 'send').grade, 'sent');
  assert.ok(fast.score > slow.score && fast.vibes > slow.vibes);
  assert.equal(fast.state, 'charge');
  assert.ok(until(fast, q => q.state === 'fly', T.chargeMaxSec + 0.05));
  assert.ok(until(fast, q => q.state === 'run', 4));
  assert.ok(fast.s > 200 && fast.boost > 0);
});

test('just inside and just outside the fearless window', () => {
  for (const [d, want] of [[-0.05, 'fearless'], [0.05, 'sent']]) {
    const r = arena(gap()); until(r, q => q.target); run(r, T.fearlessSec + d); press(r);
    assert.equal(ev(r, 'send').grade, want);
  }
});

test('hesitating stalls at the brink, drains vibes and ends in a fumble', () => {
  const r = arena(gap()); r.combo = 8;
  until(r, q => q.state === 'stall');
  const v0 = r.vibes, s0 = r.s;
  run(r, 1);
  assert.equal(r.s, s0); assert.ok(r.vibes < v0 - 5); assert.equal(r.stats.stalls, 1); assert.ok(r.combo < 8);
  until(r, q => q.state === 'fumble', 2);
  assert.ok(ev(r, 'fumble'));
  assert.ok(until(r, q => q.state === 'run', 5)); assert.ok(r.s > 200);
  assert.equal(r.score, 0);
});

test('coyote time forgives a press just after the brink only', () => {
  const a = arena(gap()); until(a, q => q.state === 'stall'); run(a, T.coyoteMs / 1000 - 0.05); press(a);
  assert.notEqual(ev(a, 'send').grade, 'late'); assert.equal(a.stats.stalls, 0);
  const b = arena(gap()); until(b, q => q.state === 'stall'); run(b, T.coyoteMs / 1000 + 0.05); press(b);
  assert.equal(ev(b, 'send').grade, 'late'); assert.equal(b.flight.chains.length, 0);
});

test('a press just before the call opens is buffered; pausing clears it', () => {
  const lead = T.bufferMs / 1000 - 0.06;
  const make = () => { const r = arena(gap()); until(r, q => (160 - q.s) / q.v - T.windowSec < lead); press(r); return r; };
  const a = make(); assert.equal(a.state, 'run'); run(a, 0.25); assert.ok(ev(a, 'send'));
  const b = make(); clearInput(b); run(b, 0.25); assert.ok(!ev(b, 'send'));
  const c = arena(gap()); until(c, q => (160 - q.s) / q.v - T.windowSec < 0.5); press(c);
  assert.equal(c.state, 'hop', 'a much earlier press is just a hop');
});

test('mashing forfeits the fearless bonus', () => {
  const r = arena(gap({ s: 200 }));
  until(r, q => { if (q.state === 'run' && !q.target && 200 - q.s < 75) press(q); return q.target; });
  press(r);
  const e = ev(r, 'send'); assert.equal(e.grade, 'sent'); assert.ok(e.twitchy);
});

test('leaving from beside the ramp is only a scrappy leap', () => {
  const r = arena(gap({ kickX: LANES[0], kickHalf: T.kickHalfM })); r.x = 4;
  until(r, q => q.target); press(r); assert.equal(ev(r, 'send').grade, 'scrappy');
});

test('mid-air grabs: perfect, good, early and missed', () => {
  const fly = off => {
    const r = arena(gap()); until(r, q => q.target); press(r); until(r, q => q.state === 'fly');
    const c = nextChain(r);
    if (off !== null) { until(r, q => q.flight.t - c.at >= off); press(r); }
    until(r, q => q.state === 'run', 4);
    return { r, c };
  };
  const w = chainWindow(arena());
  assert.equal(fly(-0.02).c.state, 'perfect');
  assert.equal(fly(-w.good + 0.04).c.state, 'hit');
  const early = fly(-w.open + 0.04); assert.ok(ev(early.r, 'chainMiss').early); assert.equal(early.r.stats.chains, 0);
  const none = fly(null); assert.equal(none.c.state, 'miss');
  assert.ok(fly(-0.02).r.score > none.r.score);
  assert.equal(flightY({ apex: 5 }, 0), 0);
});

test('walls smash when sent and stop ditherers', () => {
  const wall = { type: 'wall', s: 160, half: 99, full: true, label: 0 };
  const a = arena(wall); until(a, q => q.target); press(a); run(a, 1.5);
  assert.ok(ev(a, 'smash')); assert.equal(a.state, 'run'); assert.ok(a.s > 165);
  const b = arena(wall); until(b, q => q.state === 'stall'); press(b); run(b, 0.01);
  const c = arena(wall); until(c, q => q.state === 'stall'); run(c, 0.5); press(c); run(c, 1);
  assert.equal(ev(c, 'send').grade, 'late'); assert.ok(ev(c, 'smash'));
  const d = arena(wall); run(d, 7); assert.ok(ev(d, 'fumble') && ev(d, 'unstuck')); assert.ok(d.s > 165);
});

test('any door pays if chosen fast; waffling does not', () => {
  const doors = { type: 'doors', s: 170, set: 0, prizes: ['a', 'b', 'c'] };
  for (const x of LANES) { const r = arena(doors); r.x = x; until(r, q => q.target); press(r); assert.equal(ev(r, 'send').grade, 'fearless'); run(r, 2); assert.ok(Math.abs(r.x - x) < 0.5); }
  const r = arena(doors); r.x = -4; until(r, q => q.target);
  let goal = 0;
  until(r, q => { if (Math.abs(q.x - goal) < 0.6) goal = goal === 0 ? -4.2 : 0; q.steer = Math.sign(goal - q.x); return ev(q, 'send'); }, 4);
  assert.equal(ev(r, 'send').grade, 'waffled');
});

test('hazards hurt once, grant mercy and can be dodged or hopped', () => {
  const r = arena({ type: 'block', s: 120, half: 1.4 }, { type: 'block', s: 126, half: 1.4 });
  run(r, 2); assert.equal(r.stats.hits, 1);
  const h = { type: 'hurdle', s: 130, half: 99 };
  const a = arena(h); run(a, 2); assert.equal(a.stats.hits, 1);
  const b = arena(h); until(b, q => q.s > 125); press(b); run(b, 1); assert.equal(b.stats.hits, 0); assert.ok(ev(b, 'vault'));
  const c = arena({ type: 'stamp', s: 160, aim: true, r: T.stampRadiusM }); until(c, q => ev(q, 'stampWarn'));
  const warned = c.t; c.steer = 1; until(c, q => ev(q, 'stamp')); assert.ok(c.t - warned > 0.8, 'fair warning'); assert.equal(c.stats.hits, 0);
  const d = arena({ type: 'trap', s: 110, half: 2, len: 10, label: 0 }); const v = d.vibes; run(d, 1.2); assert.ok(d.vibes < v && d.v < T.baseMps);
});

test('full vibes trigger Full Send, which ends on its own', () => {
  const r = arena({ type: 'button', s: 110, half: 1.6, label: 0 }, { type: 'block', s: 150, half: 1.4 });
  r.vibes = 95; run(r, 3);
  assert.ok(ev(r, 'full')); assert.ok(ev(r, 'plough')); assert.equal(r.stats.hits, 0);
  run(r, T.fullSendSec); assert.ok(ev(r, 'fullEnding') && ev(r, 'fullEnd')); assert.equal(r.vibes, T.vibesAfterFull);
});

test('rides, perks, shoves and the combo cap', () => {
  const r = arena({ type: 'ride', s: 150, half: 2.2 }); until(r, q => q.target); press(r); run(r, 1);
  assert.equal(r.state, 'ride'); assert.ok(r.v > 30); run(r, 2); assert.ok(types(r).includes('dismount'));
  const p = arena({ type: 'perks', s: 110, offer: ['bubble', 'pogo', 'hype'] }); p.x = -4; run(p, 1); assert.deepEqual(p.perks, ['bubble']); assert.equal(p.shield, 1);
  p.combo = 1000; assert.equal(mult(p), T.comboMax);
  const s = arena(gap()); until(s, q => q.state === 'stall'); run(s, 0.5); assert.ok(shove(s)); assert.ok(!shove(s));
});

test('latecomers are never dropped into a gap', () => {
  const r = createRunner(course);
  for (const g of course.gaps) { placeAt(r, g.s + 5); assert.equal(gapAt(course, r.s), null); }
});

test('presses after the finish do nothing', () => {
  const r = createRunner(course); placeAt(r, course.length - 2); run(r, 0.5);
  assert.ok(r.finished); assert.equal(press(r), false);
});

function play(seed, auto, bots = 3) {
  const race = createRace({ seed, auto, bots });
  while (!race.over && race.t < 200) { tick(race, DT); race.events.length = 0; }
  return race;
}

test('decisive play wins; freezing up loses', () => {
  const good = summary(play(5, { skill: 0.95, dither: 0 }));
  const idle = summary(play(5, { idle: true }));
  const mash = summary(play(5, { mash: true }));
  assert.ok(good.finished && good.time > 90 && good.time < 135, `race length ${good.time}`);
  assert.ok(good.place <= 2);
  assert.equal(Object.values(good.parts).reduce((a, b) => a + b, 0), good.score);
  assert.ok(!idle.finished); assert.ok(idle.stalls > 3);
  assert.ok(good.score > mash.score * 2.5 && mash.score > idle.score);
  assert.ok(good.score < CUP.maxScore / 2);
});

test('the same seed and inputs replay identically', () => {
  const a = play(9, { skill: 0.7, dither: 0.2 }, 2), b = play(9, { skill: 0.7, dither: 0.2 }, 2);
  assert.deepEqual(standings(a).map(r => [r.name, r.score, r.s]), standings(b).map(r => [r.name, r.score, r.s]));
});

test('every bot personality finishes inside the time limit', () => {
  for (const seed of [3, 77]) {
    const r = createRunner(buildCourse(seed)), b = createBrain(r, { skill: 0.45, dither: 0.4, seed });
    r.v = 8;
    while (!r.finished && r.t < CUP.raceMs / 1000) { drive(b, DT); step(r, DT); r.events.length = 0; assert.ok(Number.isFinite(r.s + r.x + r.y)); }
    assert.ok(r.finished, `finished seed ${seed}`);
  }
});
