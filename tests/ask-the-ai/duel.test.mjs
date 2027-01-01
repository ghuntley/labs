import test from 'node:test';
import assert from 'node:assert/strict';
import { Duel } from '../../games/ask-the-ai/js/duel.js';
import { Pilot } from '../../games/ask-the-ai/js/pilot.js';
import { T, FEEL } from '../../games/ask-the-ai/js/tuning.js';
import { ROUNDS, LIVE_ROUND, PERKS, LINE_COUNT, SHORT_COUNT, BAIT_COUNT, offerPerks, baseMods, streakMul } from '../../games/ask-the-ai/js/rules.js';
import * as L from '../../games/ask-the-ai/js/lines.js';

const duel = (o = {}) => { const d = new Duel({ seed: 5, round: 4, intro: 0, hp: 1000, air: 80, ...o }); d.frozen = true; return d; };
const run = (d, s) => { for (let i = 0; i < Math.round(s * 600); i++) d.step(1 / 600); };
const until = (d, t) => { while (d.ex.t < t - 1e-9) d.step(Math.min(0.001, t - d.ex.t)); };
const types = d => d.events.map(e => e.type);

test('every scripted table matches the counts the rules use', () => {
  assert.equal(L.LINES.length, 4);
  for (const k of L.LINES) { assert.equal(k.length, LINE_COUNT); for (const [a, b] of k) { assert.ok(a.length <= 64, a); assert.ok(b.length <= 36, b); } }
  for (const k of L.SHORTS) assert.equal(k.length, SHORT_COUNT);
  assert.equal(L.BAITS.length, BAIT_COUNT);
  assert.equal(L.ROUND_TEXT.length, ROUNDS.length);
  for (const p of PERKS) assert.ok(L.PERK_TEXT[p.id], p.id);
  for (const r of [...ROUNDS, LIVE_ROUND]) for (const s in r.specials) assert.ok(L.SPECIAL_TEXT[s], s);
  assert.equal(new Set(L.LINES.flat().map(l => l[0])).size, 64);
});

test('the right counter lands and the wrong one costs airtime and streak', () => {
  const d = duel();
  d.next({ type: 'dodge', kind: 2 }); until(d, 0.3);
  d.press(2);
  assert.equal(d.ex.result, 'hit'); assert.equal(d.streak, 1); assert.ok(d.hp < 1000); assert.ok(d.score >= T.hitPts);
  run(d, 0.5);
  d.next({ type: 'dodge', kind: 2 }); until(d, 0.3);
  const air = d.air;
  d.press(0);
  assert.equal(d.ex.result, 'miss'); assert.equal(d.streak, 0);
  assert.ok(Math.abs(air - d.air - T.missCostSec) < 1e-6);
});

test('gold window edges, with grace on both sides', () => {
  for (const [off, edge, want] of [[-0.02, 'g0', 2], [-T.goldGraceSec - 0.02, 'g0', 1], [0.02, 'g1', 2], [T.goldGraceSec + 0.02, 'g1', 1]]) {
    const d = duel(); const ex = d.next({ type: 'dodge', kind: 1 });
    until(d, ex[edge] + off); d.press(1);
    assert.equal(ex.q, want, `${edge}${off}`);
  }
  FEEL.goldGrace = false;
  try { const d = duel(); const ex = d.next({ type: 'dodge', kind: 1 }); until(d, ex.g1 + 0.02); d.press(1); assert.equal(ex.q, 1); } finally { FEEL.goldGrace = true; }
});

test('a very early press is buffered, and pause clears the buffer', () => {
  let d = duel(); d.next({ type: 'dodge', kind: 0 }); run(d, 0.02);
  assert.ok(d.press(0)); assert.equal(d.ex.done, false);
  run(d, T.minReadSec + 0.02); assert.equal(d.ex.result, 'hit');
  d = duel(); d.next({ type: 'dodge', kind: 0 }); run(d, 0.02);
  d.press(0); d.clearInput(); run(d, 0.3); assert.equal(d.ex.done, false);
});

test('presses with nothing to answer are refused aloud; locked counters too', () => {
  const d = duel({ round: 0 });
  assert.equal(d.press(0), false); assert.equal(d.grab(), false); assert.equal(d.grill(), false);
  d.next({ type: 'dodge', kind: 0 }); run(d, 0.3);
  assert.equal(d.press(3), false);
  assert.equal(types(d).filter(t => t === 'nope').length, 4);
  d.finish(false);
  assert.equal(d.press(0), false); assert.equal(d.grab(), false);
});

test('running out the fuse heals Frank a little', () => {
  const d = duel(); d.hp = 500; d.streak = 3;
  const ex = d.next({ type: 'dodge' }); run(d, ex.fuse + 0.01);
  assert.equal(ex.result, 'timeout'); assert.ok(d.hp > 500); assert.equal(d.streak, 0);
});

test('swerves change family; jumping early is half credit', () => {
  let d = duel(), ex = d.next({ type: 'swerve', kind: 0, to: 3 });
  assert.equal(d.showing(), 0); until(d, ex.turn + 0.01); assert.equal(d.showing(), 3);
  assert.ok(ex.g0 > ex.turn);
  until(d, ex.g0 + 0.1); d.press(3); assert.equal(ex.q, 2);
  d = duel(); ex = d.next({ type: 'swerve', kind: 0, to: 3 }); until(d, 0.4); d.press(0); assert.equal(ex.q, 0);
  d = duel({ perks: ['quick'] }); ex = d.next({ type: 'swerve', kind: 0, to: 3 }); until(d, 0.4); d.press(0); assert.equal(ex.q, 2);
});

test('poker faces hide the tell and reward an early read', () => {
  const d = duel(), ex = d.next({ type: 'poker', kind: 1 });
  until(d, 0.6); assert.equal(d.showing(), -1); d.press(1);
  assert.equal(ex.tag, 'read'); assert.equal(d.stats.reads, 1);
  const e2 = d.next({ type: 'poker', kind: 1 }); until(d, e2.reveal + 0.3);
  assert.equal(d.showing(), 1); d.press(1); assert.equal(e2.q, 1);
});

test('bait rewards silence and punishes interruption', () => {
  const d = duel(); let ex = d.next({ type: 'bait' }); run(d, ex.fuse + 0.01);
  assert.equal(ex.result, 'blurt'); assert.ok(d.hp < 1000);
  ex = d.next({ type: 'bait' }); until(d, 0.5); d.press(1);
  assert.equal(ex.result, 'miss'); assert.equal(d.stats.baited, 1);
});

test('rants are answered in order and decoys have one real Frank', () => {
  const d = duel(), ex = d.next({ type: 'chain', links: [0, 1, 2] });
  run(d, 0.3); d.press(0); d.press(3); assert.equal(ex.at, 1); assert.ok(!ex.done);
  d.press(1); d.press(2); assert.equal(ex.result, 'gotcha'); assert.equal(d.stats.chains, 1);
  run(d, 0.3);
  let e2 = d.next({ type: 'decoy', real: 2 }); run(d, 0.5); d.press(2); assert.equal(e2.result, 'gotcha');
  run(d, 0.3); e2 = d.next({ type: 'decoy', real: 2 }); run(d, 0.5); d.press(0); assert.equal(e2.result, 'miss');
});

test('slips pay, pop-ups bite, and both have a grace period', () => {
  const d = duel(); d.air = 40;
  d.spawn('slip'); d.grab(); assert.equal(d.stats.slips, 1); assert.ok(d.air > 40);
  const c = d.spawn('popup'); run(d, c.life + T.clutterGraceSec / 2); assert.equal(d.clutter.length, 1);
  const air = d.air; run(d, T.clutterGraceSec); assert.equal(d.clutter.length, 0); assert.ok(air - d.air >= T.popupCostSec);
  const a = d.spawn('slip'), b = d.spawn('popup'); d.grab(b.id); assert.deepEqual(d.clutter, [a]);
});

test('the grill needs full heat, forgives misses and ends on time', () => {
  const d = duel(); d.frozen = false; d.heat = 99; assert.equal(d.grill(), false);
  d.heat = 100; assert.ok(d.grill()); run(d, 1);
  assert.ok(d.ex.grill);
  const air = d.air; d.streak = 4; run(d, 0.2); d.press((d.ex.kind + 1) % 4);
  assert.equal(d.streak, 4); assert.ok(air - d.air < 0.5);
  run(d, T.grillSec); assert.ok(!d.grilling); assert.ok(types(d).includes('grillWarn')); assert.ok(types(d).includes('grillEnd'));
});

test('half a dropped streak can be won back inside the window only', () => {
  for (const [wait, back] of [[1, true], [T.rescueWindowSec + 0.5, false]]) {
    const d = duel(); d.streak = 10;
    d.next({ type: 'dodge', kind: 0 }); run(d, 0.3); d.press(1);
    run(d, wait);
    const ex = d.next({ type: 'dodge', kind: 0 }); until(d, ex.g0 + 0.1); d.press(0);
    assert.equal(d.streak, back ? 6 : 1);
  }
});

test('shields absorb a miss and the last gasp saves one fatal miss', () => {
  let d = duel({ perks: ['cushion'] }); d.streak = 3;
  d.next({ type: 'dodge', kind: 0 }); run(d, 0.3); const air = d.air; d.press(1);
  assert.equal(d.air, air); assert.equal(d.streak, 3); assert.equal(d.shields, 1);
  d = duel(); d.air = 2; d.next({ type: 'dodge', kind: 0 }); run(d, 0.3); d.press(1);
  assert.ok(d.air >= T.lastGaspSec - 1e-6); run(d, 0.1); assert.equal(d.phase, 'play');
  d.next({ type: 'dodge', kind: 0 }); run(d, 0.3); d.press(1); run(d, 0.05); assert.ok(d.over && !d.won);
});

test('lessons wait, forgive and eventually let go', () => {
  const d = new Duel({ seed: 1, round: 0, intro: 0, teach: true }); run(d, 4);
  assert.ok(d.ex.lesson); const air = d.air;
  d.press((d.ex.kind + 1) % 3); assert.ok(!d.ex.done); assert.equal(d.air, air);
  run(d, T.lessonMaxSec + 8); assert.ok(d.stats.timeouts >= 1);
});

test('the finisher always ends in a pin', () => {
  let d = duel({ hp: 5 }); d.next({ type: 'dodge', kind: 0 }); run(d, 0.3); d.press(0);
  assert.equal(d.phase, 'pin'); assert.equal(d.strike(), false);
  run(d, T.pinDelaySec + T.pinSweepSec / 2); d.grab(); assert.ok(d.won); assert.equal(d.stats.pin, 2); assert.ok(d.bonus > 0);
  d = duel({ hp: 5 }); d.damage(10); run(d, T.pinDelaySec + 0.2);
  for (let i = 0; i < 3; i++) { d.pin.x = 0.9; d.press(0); }
  assert.ok(d.over && d.won);
  d = duel({ hp: 5 }); d.damage(10); run(d, 10); assert.ok(d.won);
});

test('same outcome at 30, 60 and 144 steps a second', () => {
  const res = [30, 60, 144].map(hz => {
    const d = new Duel({ seed: 9, round: 2, intro: 0.5 });
    for (let i = 0; i < hz * 20; i++) d.step(1 / hz);
    return [d.stats.timeouts, Math.round(d.air)];
  });
  assert.deepEqual(res[0], res[1]); assert.deepEqual(res[1], res[2]);
});

test('perks: three distinct offers, deterministic, all effective', () => {
  const o = offerPerks(42, 1, []);
  assert.equal(new Set(o).size, 3); assert.deepEqual(o, offerPerks(42, 1, []));
  for (const p of PERKS) assert.notDeepEqual(baseMods([p.id]), baseMods([]));
  assert.ok(!offerPerks(1, 1, ['quick', 'rhythm']).some(p => p === 'quick' || p === 'rhythm'));
  assert.equal(streakMul(1000), streakMul(T.streakMulCap));
});

test('new tricks debut early and families do not repeat endlessly', () => {
  for (let r = 0; r < ROUNDS.length; r++) {
    const d = new Duel({ seed: r + 3, round: r, intro: 0, hp: 1e6 });
    const seq = Array.from({ length: 12 }, () => d.next());
    for (const s of ROUNDS[r].debut) assert.ok(seq.some(e => e.type === s), s);
    for (const e of seq) assert.ok(ROUNDS[r].kinds.includes(e.kind));
    if (ROUNDS[r].fresh !== undefined) assert.equal(seq[0].kind, ROUNDS[r].fresh);
  }
});

function play(round, skill, seed, diff = 'normal') {
  const perks = []; for (let i = 0; i < round; i++) perks.push(offerPerks(seed, i, perks)[0]);
  const d = new Duel({ seed, round, perks, diff, intro: 0 }), p = new Pilot(skill, seed + 1);
  while (!d.over && d.t < 300) { p.step(d, T.stepSec); d.step(T.stepSec); d.events.length = 0; }
  return d;
}
test('balance: every interview is winnable and lasts a sensible time', () => {
  for (let r = 0; r < 5; r++) {
    let wins = 0, time = 0;
    for (let s = 0; s < 8; s++) { const d = play(r, 0.75, s * 13 + r); wins += d.won; time += d.t; assert.ok(Number.isInteger(d.score) && d.score >= 0); }
    assert.ok(wins >= 7, `round ${r}: ${wins}/8`);
    assert.ok(time / 8 > 25 && time / 8 < 100, `round ${r}: ${time / 8}s`);
  }
  let idle = new Duel({ seed: 2, intro: 0 }); while (!idle.over) idle.step(0.05);
  assert.equal(idle.won, false);
  assert.equal(play(1, 0.8, 77).score, play(1, 0.8, 77).score);
});

test('bonus airtime respects the ceiling and never costs time', () => {
  const plain = duel({ air: 98 }); plain.addAir(5); assert.equal(plain.air, T.airtimeMaxSec);
  for (let round = 0; round < ROUNDS.length; round++) {
    const d = new Duel({ seed: 5, round, perks: ['overtime', 'overtime'] }), start = d.air;
    assert.equal(start, ROUNDS[round].air + 24);
    assert.ok(start <= 114);
    d.addAir(1); assert.ok(d.air >= start);
    d.air = start - 0.5; d.addAir(1); assert.equal(d.air, Math.min(start + 0.5, Math.max(start, T.airtimeMaxSec)));
  }
});
