import test from 'node:test';
import assert from 'node:assert/strict';
import { T, FEEL } from '../../games/ai-showdown/js/tuning.js';
import * as R from '../../games/ai-showdown/js/rules.js';
import { Match, MOOD, inDanger } from '../../games/ai-showdown/js/sim.js';
import { cast } from '../../games/ai-showdown/js/ai.js';
import { blank, validRecord, bank, LIMITS } from '../../games/ai-showdown/js/records.js';
import { VENUE_TEXT, PERK_TEXT, MOVE_TEXT, LOOK_REQ, LINES, lookOpen, rankFor, callsign } from '../../games/ai-showdown/js/content.js';

const { GPU, GOLD, TOKEN, CELL, REVIEW, RAIL, ESSAY, LIMIT, THINK, REFUSE, BASES } = R;
const DT = T.stepSec;
function arena(o = {}) {
  const m = new Match({ seed: 11, countdown: 0, quiet: true, noSpawn: true, ...o });
  m.rivals[0].mood = MOOD.SULK; m.rivals[0].moodT = 1e9; // park Dario
  const p = m.addPlayer(1, { perks: o.perks });
  p.x = 500; p.y = 350;
  return { m, p, d: m.boss };
}
const run = (m, sec, dt = DT) => { for (let i = 0; i < Math.round(sec / dt); i++) m.step(dt); };
const give = (m, b, n, k = GPU) => { for (let i = 0; i < n; i++) m.loadUp(b, k); };
const types = m => m.events.map(e => e.type);

test('every venue, perk and move has words, and every tuning value is sane', () => {
  assert.equal(VENUE_TEXT.length, R.VENUES.length);
  assert.equal(MOVE_TEXT.length, R.MOVES.length);
  assert.deepEqual(Object.keys(PERK_TEXT).sort(), R.PERKS.map(p => p.id).sort());
  for (const [k, v] of Object.entries(T)) if (typeof v === 'number') assert.ok(Number.isFinite(v) && v > 0, k);
  for (const who of Object.values(LINES)) for (const l of Object.values(who)) assert.ok(l.length && l.every(s => s.length < 48));
  assert.equal(callsign('abc'), callsign('abc'));
});

test('same seed, same match', () => {
  const play = () => {
    const m = new Match({ seed: 99, venue: 3 });
    m.addPlayer(1, { bot: true }).ai.skill = 0.7;
    run(m, 30);
    return JSON.stringify([m.score, m.items.map(i => [i.k, i.x | 0, i.y | 0]), m.boss.x]);
  };
  assert.equal(play(), play());
});

test('a capable player wins every round; an idle one loses', () => {
  for (let v = 0; v < R.VENUES.length; v++) {
    let wins = 0;
    for (let s = 0; s < 6; s++) {
      const perks = [];
      for (let i = 0; i < v; i++) perks.push(R.offerPerks(s, i, perks)[0]);
      const m = new Match({ seed: 500 + s * 13, venue: v, countdown: 0, events: false });
      const p = m.addPlayer(1, { bot: true, perks });
      p.ai.skill = 0.6; p.ai.pace = 0.9;
      while (!m.over) m.step();
      assert.ok(m.t <= m.length + T.overtimeMaxSec + 0.1);
      assert.ok(p.pts > 0 && p.pts < T.maxScore);
      if (m.winner === 0) wins++;
    }
    assert.ok(wins >= 5, `venue ${v}: ${wins}/6`);
    const idle = new Match({ seed: 4, venue: v, countdown: 0, events: false });
    idle.addPlayer(1);
    while (!idle.over) idle.step();
    assert.equal(idle.winner, 1);
  }
});

test('movement: quick start, quicker stop, frame-rate independent', () => {
  const dist = dt => { const { m, p } = arena(); p.x = 300; p.ix = 1; run(m, 1, dt); return p.x - 300; };
  const d60 = dist(1 / 60);
  assert.ok(Math.abs(dist(1 / 30) - d60) < 12 && Math.abs(dist(1 / 144) - d60) < 12);
  const { m, p } = arena();
  p.ix = 1; run(m, T.accelSec + 0.02);
  assert.ok(Math.abs(p.vx - T.runSpeed) < 1);
  p.ix = 0; run(m, T.stopSec + 0.02);
  assert.equal(p.vx, 0);
});

test('hauls slow you down and multiply when banked', () => {
  const { m, p } = arena();
  assert.equal(R.mulOf(0), 1);
  for (const [n, mul] of T.tiers) assert.equal(R.mulOf(n), mul);
  give(m, p, 6);
  assert.ok(m.speedOf(p) < T.runSpeed);
  p.x = BASES[0].x; p.y = BASES[0].y;
  m.step();
  assert.equal(m.score[0], 90);
  assert.equal(p.load, 0);
  assert.equal(p.pts, 90 * T.ptsPerCompute);
});

test('pickups: falling chips wait, carry is capped, tokens and cells apply at once', () => {
  const { m, p } = arena();
  m.addItem(GPU, p.x, p.y);
  run(m, T.dropSec - 0.1);
  assert.equal(p.load, 0);
  run(m, 0.2);
  assert.equal(p.load, 1);
  give(m, p, T.maxLoad);
  m.addItem(GPU, p.x, p.y, { drop: 0 });
  m.addItem(TOKEN, p.x, p.y, { drop: 0 });
  p.charges = 0; p.postCd = 3;
  m.addItem(CELL, p.x, p.y, { drop: 0 });
  m.step();
  assert.equal(m.items.length, 1);
  assert.equal(m.score[0], R.ITEMS[TOKEN].value);
  assert.equal(p.charges, T.boostCharges);
  assert.equal(p.postCd, 0);
});

test('boost spends charges, recharges, and refuses when empty', () => {
  const { m, p } = arena();
  p.ix = 1;
  assert.ok(m.press(p, 'boost'));
  run(m, 0.3);
  assert.ok(p.x > 500 + T.runSpeed * 0.3 * 1.8);
  assert.ok(m.press(p, 'boost'));
  run(m, 0.3);
  m.events.length = 0;
  assert.ok(!m.press(p, 'boost'));
  assert.deepEqual(types(m), ['refuse']);
  run(m, T.boostRechargeSec * 2 + 0.1);
  assert.equal(p.charges, T.boostCharges);
});

test('input buffer: inside the window fires, outside does not, pause and the end clear it', () => {
  let { m, p } = arena();
  p.postCd = T.inputBufferSec - 0.05;
  assert.ok(!m.press(p, 'post'));
  run(m, 0.2);
  assert.equal(m.posts.length, 1, 'buffered press fires');

  ({ m, p } = arena());
  p.postCd = T.inputBufferSec + 0.1;
  m.press(p, 'post');
  run(m, 0.5);
  assert.ok(!types(m).includes('post'));

  ({ m, p } = arena());
  p.postCd = 0.1; m.press(p, 'post'); m.clearInput(p);
  run(m, 0.3);
  assert.ok(!types(m).includes('post'), 'pause clears the buffer');

  ({ m, p } = arena());
  p.postCd = 0.1; m.press(p, 'post'); m.caught(p, REVIEW);
  run(m, 1.2);
  assert.ok(!types(m).includes('post'), 'getting caught clears the buffer');

  ({ m, p } = arena());
  m.finish(0);
  assert.ok(!m.press(p, 'boost'));

  ({ m, p } = arena({ countdown: 1 }));
  m.press(p, 'boost'); run(m, 1.2);
  assert.equal(p.stats.boosts, 0, 'early countdown presses are dropped');
  ({ m, p } = arena({ countdown: 0.1 }));
  m.press(p, 'boost'); run(m, 0.2);
  assert.equal(p.stats.boosts, 1);
});

test('a second boost pressed mid-dash chains straight after, even with longer dashes', () => {
  for (const perks of [[], ['slipstream', 'slipstream']]) {
    const { m, p } = arena({ perks });
    p.x = 100;
    m.press(p, 'boost'); m.press(p, 'boost');
    run(m, 0.6);
    assert.equal(p.stats.boosts, 2);
  }
});

test('a review catches whoever stays, spills recoverable chips and grants mercy', () => {
  const { m, p } = arena();
  give(m, p, 10);
  const h = m.addHazard(REVIEW, { x: p.x, y: p.y });
  run(m, h.warn - 0.05);
  assert.equal(p.stuckT, 0);
  run(m, 0.1);
  assert.ok(p.stuckT > 0);
  assert.equal(p.load, 10 - Math.ceil(10 * T.spillFrac));
  assert.equal(m.items.length, 4);
  assert.ok(!m.press(p, 'boost'));
  run(m, T.stuckSec + 0.05);
  assert.equal(p.stuckT, 0);
  assert.ok(!m.caught(p, REVIEW), 'mercy window');
  run(m, T.mercySec);
  assert.ok(m.caught(p, REVIEW));
});

test('boosting out at the last moment is a close call; walking out early is not', () => {
  let { m, p } = arena();
  let h = m.addHazard(REVIEW, { x: p.x, y: p.y });
  run(m, h.warn - 0.1);
  p.iy = 1; m.press(p, 'boost');
  run(m, 0.2);
  assert.equal(p.stats.caught, 0);
  assert.equal(p.stats.dodges, 1);
  assert.equal(p.charges, T.boostCharges);

  ({ m, p } = arena());
  h = m.addHazard(REVIEW, { x: p.x, y: p.y });
  m.step(); p.iy = 1; run(m, h.warn + 0.1);
  assert.equal(p.stats.caught + p.stats.dodges, 0);
});

test('reviews track their target, then lock', () => {
  const { m, p } = arena();
  m.moves = 1; cast(m, REVIEW, p);
  const h = m.hazards[0];
  p.ix = 1; run(m, 0.5);
  assert.ok(Math.abs(h.x - p.x) < 20);
  run(m, 0.3);
  const x = h.x; run(m, 0.2);
  assert.equal(h.x, x);
});

test('the first review of a cup politely misses', () => {
  const { m, p } = arena();
  cast(m, REVIEW, p);
  assert.ok(!inDanger(m.hazards[0], p.x, p.y));
});

test('essays catch along the lane only', () => {
  for (const [off, hit] of [[0, 1], [T.essayWidth, 0]]) {
    const { m, p } = arena();
    m.addHazard(ESSAY, { x: p.x + off, y: 0, a: Math.PI / 2, len: T.arenaH });
    run(m, T.essayWarnSec + T.essayRollSec + 0.1);
    assert.equal(p.stats.caught, hit);
  }
});

test('guardrails block walking but not boosting; rate limits slow', () => {
  const { m, p } = arena();
  m.addHazard(RAIL, { x: 600, y: 350, a: 0 });
  run(m, T.railWarnSec + 0.05);
  p.ix = 1; run(m, 1);
  assert.ok(p.x < 600);
  m.press(p, 'boost'); run(m, 0.4);
  assert.ok(p.x > 600);
  const free = m.speedOf(p);
  m.addHazard(LIMIT, { x: p.x, y: p.y, warn: 0 });
  assert.equal(m.speedOf(p), free * T.limitSlowMul);
});

test('posts collect chips, distract Dario, interrupt thinking and pop refusals', () => {
  let { m, p, d } = arena();
  d.x = 900; d.y = 350; d.mood = MOOD.RUN; d.moodT = 0;
  m.addItem(GPU, 700, 350, { drop: 0 });
  p.fx = 1; p.fy = 0;
  assert.ok(m.press(p, 'post'));
  assert.ok(!m.press(p, 'post'));
  run(m, 0.6);
  assert.equal(p.load, 1);
  assert.equal(d.mood, MOOD.DISTRACT);
  assert.ok(!m.distract(p, d), 'brief immunity');

  ({ m, p, d } = arena());
  d.x = 800; d.y = 350; d.mood = MOOD.RUN; d.moodT = 0;
  cast(m, THINK, p);
  assert.equal(d.mood, MOOD.THINK);
  m.press(p, 'post'); run(m, 0.5);
  assert.ok(m.events.find(e => e.type === 'distract').broke);
  assert.equal(m.hazards.length, 0);

  ({ m, p } = arena());
  const it = m.addItem(GPU, 800, 350, { drop: 0 });
  m.addHazard(REFUSE, { x: 800, y: 350, warn: 0 });
  assert.ok(!m.canGrab(p, it));
  m.press(p, 'post'); run(m, 0.4);
  assert.equal(m.hazards.length, 0);
  assert.ok(m.canGrab(p, it));
});

test('uninterrupted thinking pays Dario', () => {
  const { m, p, d } = arena();
  d.x = 900; d.y = 350; d.mood = MOOD.RUN; d.moodT = 0;
  for (let i = 0; i < 6; i++) m.addItem(GPU, 800 + i * 20, 250, { drop: 0 });
  cast(m, THINK, p);
  run(m, T.thinkSec + 0.05);
  assert.equal(d.load, T.thinkMax);
});

test('boosting past Dario snags chips, with a cooldown', () => {
  const { m, p, d } = arena();
  d.x = 620; d.y = 350; give(m, d, 6);
  p.ix = 1; m.press(p, 'boost'); run(m, 0.2);
  assert.equal(p.load, T.snagCount);
  assert.equal(d.load, 6 - T.snagCount);
  run(m, 0.2);
  p.x = 520; p.y = 350; m.press(p, 'boost'); run(m, 0.2);
  assert.equal(p.stats.snags, 1);
});

test('going viral ships chips home, clears hazards and ends on time', () => {
  const { m, p } = arena();
  give(m, p, 2);
  m.addHazard(RAIL, { x: 700, y: 300 });
  m.hype = T.hypeMax;
  assert.ok(m.press(p, 'post'));
  assert.equal(m.score[0], 20 * T.viralMul);
  assert.equal(m.hazards.length, 0);
  m.addItem(GOLD, p.x + 150, p.y, { drop: 0 });
  run(m, 0.5);
  assert.equal(m.score[0], (20 + R.ITEMS[GOLD].value) * T.viralMul);
  assert.ok(!m.caught(p, REVIEW));
  for (let i = 0; i < 4; i++) { assert.ok(m.press(p, 'boost')); run(m, 0.25); }
  run(m, T.viralSec);
  assert.equal(m.viralT, 0);
  assert.ok(types(m).includes('viralEnding'));
});

test('rounds end at the target, on the clock, or after overtime', () => {
  let { m, p } = arena();
  m.score = [m.target, 10]; m.step();
  assert.equal(m.winner, 0); assert.ok(p.pts >= T.ptsWin);
  ({ m } = arena({ length: 5 })); m.score = [10, 20]; run(m, 5.1);
  assert.equal(m.winner, 1);
  ({ m } = arena({ length: 2 })); run(m, 3);
  assert.ok(!m.over); run(m, T.overtimeMaxSec);
  assert.ok(m.over);
});

test('perks change the rules and offers never repeat one-offs', () => {
  assert.equal(arena({ perks: ['tank'] }).p.charges, T.boostCharges + 1);
  let { m, p } = arena({ perks: ['shield'] });
  assert.ok(!m.caught(p, REVIEW)); run(m, 2); assert.ok(m.caught(p, REVIEW));
  ({ m, p } = arena({ perks: ['thread'] })); m.press(p, 'post'); assert.equal(m.posts.length, 3);
  ({ m, p } = arena({ perks: ['courier'] })); give(m, p, 6); m.press(p, 'boost');
  assert.equal(p.load, 3); assert.equal(m.score[0], 45);
  for (let s = 0; s < 50; s++) {
    const o = R.offerPerks(s, 2, ['courier', 'tank', 'tank']);
    assert.equal(new Set(o).size, 3);
    assert.ok(!o.includes('courier') && !o.includes('tank'));
  }
});

test('feel switches turn patterns off', () => {
  FEEL.inputBuffer = false;
  try {
    const { m, p } = arena();
    p.postCd = 0.05; m.press(p, 'post'); run(m, 0.2);
    assert.ok(!types(m).includes('post'));
  } finally { FEEL.inputBuffer = true; }
});

test('records validate, accumulate and unlock outfits', () => {
  assert.ok(validRecord(blank()));
  for (const bad of [null, [], {}, { ...blank(), x: 1 }, { ...blank(), cleared: 6 }, { ...blank(), best: -1 }, { ...blank(), best: 1.5 }]) assert.ok(!validRecord(bad));
  let r = bank(blank(), { won: true, venue: 4, cup: true, gold: 3, dodges: 2, total: 5000 });
  r = bank(r, { coop: true, won: false, score: 700 });
  assert.deepEqual(r, { best: 5000, coop: 700, cleared: 5, cups: 1, wins: 1, rounds: 2, gold: 3, dodges: 2 });
  assert.ok(validRecord(bank({ ...blank(), rounds: LIMITS.rounds }, {})));
  assert.ok(lookOpen(0, blank()) && !lookOpen(1, blank()) && lookOpen(3, r));
  assert.equal(LOOK_REQ.length, 6);
  assert.equal(rankFor(false, 1, 0), ''); assert.equal(rankFor(true, 0.6, 0), 'S'); assert.equal(rankFor(true, 0.01, 0), 'C');
});
