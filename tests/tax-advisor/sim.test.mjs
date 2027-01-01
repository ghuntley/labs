import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../games/tax-advisor/src/sim.js';
import { T } from '../../games/tax-advisor/src/tuning.js';
import { RULES, CLAIMS } from '../../games/tax-advisor/src/rules.js';
import { SHIFTS, PERKS } from '../../games/tax-advisor/src/cast.js';

const run = (g, sec, hz = 120) => { for (let i = 0; i < Math.round(sec * hz); i++) S.step(g, 1 / hz); };
const truth = c => CLAIMS[c.claim].truth;
const claimOf = (want, i = 0) => CLAIMS.filter(c => c.truth === want && !c.bot)[i].id;
function table(opts = {}) {
  const g = S.createRun({ seed: 3, shift: 1, ...opts });
  S.skipIntro(g); g.spawnT = 1e9; g.events.length = 0;
  return g;
}
function card(g, want, o = {}) { const c = S.deal(g, { claim: claimOf(want, g.uid), kind: 'post', gold: false, ...o }); c.age = 1; return c; }
const right = (g, c = S.focused(g)) => { c.age = Math.max(1, c.age); return S.judge(g, truth(c), c.uid); };
const wrong = (g, c = S.focused(g)) => { c.age = Math.max(1, c.age); return S.judge(g, !truth(c), c.uid); };
const clearFix = g => { run(g, T.fixLockSec + 0.05); assert.ok(S.dismiss(g)); };

// A simple player: answers after `think` seconds with the given accuracy.
function autoplay(g, { acc = 1, think = 3, limit = 1500, seed = 1 } = {}) {
  const r = S.rng(seed); let t = 0, wait = think;
  while (!['won', 'lost'].includes(g.phase) && t < limit) {
    S.step(g, 1 / 30); t += 1 / 30; g.events.length = 0;
    if (g.phase === 'clear') { S.choose(g, g.offer[0]); continue; }
    if (g.fix) { S.dismiss(g); continue; }
    if ((wait -= 1 / 30) > 0) continue;
    if (g.review && !g.review.done && g.review.age > think * 2) {
      g.review.lines.forEach((l, i) => { if (!CLAIMS[l.claim].truth === (r() < acc)) S.strike(g, i); });
      S.submitReview(g); wait = think;
    }
    const c = S.focused(g);
    if (c && c.age > 0.5) {
      if (c.lesson === 'lookup' && !c.looked) S.lookup(g);
      S.judge(g, c.lesson || r() < acc ? truth(c) : !truth(c));
      wait = think;
    }
  }
  return t;
}

test('right calls score and build a streak; wrong calls cost a heart and explain', () => {
  const g = table();
  right(g, card(g, false));
  assert.ok(g.score >= T.basePoints); assert.equal(g.streak, 1); assert.equal(g.total.shred, 1);
  right(g, card(g, true));
  assert.equal(g.total.filed, 1);
  const c = card(g, false), before = g.score;
  wrong(g, c);
  assert.equal(g.hearts, T.startHearts - 1); assert.equal(g.streak, 0); assert.equal(g.score, before);
  assert.equal(g.fix.claim, c.claim); assert.equal(g.fix.why, 'filed');
  assert.deepEqual(g.missed, [CLAIMS[c.claim].rule]);
});

test('the correction freezes fuses, ignores early presses and keeps a just-early one', () => {
  const g = table();
  const a = card(g, true), b = card(g, false);
  wrong(g, a);
  const left = b.left;
  assert.equal(S.judge(g, false, b.uid), false);
  assert.equal(S.dismiss(g), false);
  run(g, T.fixLockSec - T.bufferSec - 0.1);
  assert.equal(b.left, left);
  assert.ok(g.fix, 'a press well before the unlock is dropped');
  run(g, 0.15);
  assert.equal(S.dismiss(g), false);
  run(g, T.bufferSec);
  assert.equal(g.fix, null, 'a press just inside the buffer is honoured');
  wrong(g, b);
  run(g, T.fixAutoSec + 0.1);
  assert.equal(g.fix, null);
});

test('fresh cards ignore double taps', () => {
  const g = table();
  const c = S.deal(g, { claim: claimOf(true), kind: 'post' });
  assert.equal(S.judge(g, true), false);
  run(g, T.readGuardSec + 0.02);
  assert.equal(S.judge(g, true, c.uid), true);
});

test('a late press inside the grace window counts; after it the myth lands', () => {
  let g = table(), c = card(g, false);
  c.left = 0.01; run(g, 0.01 + T.lateGraceSec - 0.05);
  assert.equal(S.judge(g, false), true);
  assert.equal(g.events.find(e => e.type === 'right').tag, 'clutch');
  g = table(); c = card(g, false);
  c.left = 0.01; run(g, 0.01 + T.lateGraceSec + 0.05);
  assert.equal(g.hearts, T.startHearts - 1); assert.equal(g.fix.why, 'timeout');
  assert.equal(S.judge(g, false, c.uid), false);
});

test('ignored good advice only breaks the streak', () => {
  const g = table(); g.streak = 4;
  const c = card(g, true); c.left = 0; run(g, 0.5);
  assert.equal(g.hearts, T.startHearts); assert.equal(g.streak, 0); assert.equal(g.fix, null);
});

test('fuses burn the same at 30, 60 and 144 Hz', () => {
  const left = [30, 60, 144].map(hz => { const g = table(); const c = card(g, true); run(g, 3, hz); return c.fuse - c.left; });
  for (const l of left) assert.ok(Math.abs(l - 3) < 0.02, String(l));
  const g = table({ speed: 0.5 }), c = card(g, true); run(g, 2);
  assert.ok(Math.abs(c.fuse - c.left - 1) < 0.02);
});

test('lookups spend a charge, freeze the fuse and halve the points', () => {
  const g = table(), c = card(g, true);
  assert.ok(S.lookup(g)); assert.equal(g.lookups, T.lookupsPerShift - 1);
  assert.equal(S.lookup(g), false);
  run(g, T.lookupFreezeSec - 0.1); assert.equal(c.left, c.fuse);
  S.judge(g, true);
  assert.ok(g.score < T.basePoints);
  g.lookups = 0; card(g, true);
  assert.equal(S.lookup(g), false);
  assert.equal(g.events.at(-1).type, 'refuse');
});

test('streaks raise the multiplier, heal, recharge and trigger the Zone', () => {
  const g = table(); g.hearts = 3; g.goal = 99;
  for (let i = 0; i < T.healEveryStreak; i++) right(g, card(g, i % 2 === 0));
  assert.equal(g.hearts, 4);
  assert.equal(S.mult(g), 1 + Math.floor(T.healEveryStreak / T.streakPerStep) * T.multStep);
  while (g.zone === 0) right(g, card(g, true));
  assert.equal(g.lookups, T.lookupsPerShift + 1);
  const c = card(g, true); run(g, 1);
  assert.ok(Math.abs(c.fuse - c.left - T.zoneFuseRate) < 0.02);
  g.hold = true; run(g, T.zoneSec);
  assert.equal(g.zone, 0);
  assert.ok(g.events.some(e => e.type === 'zoneWarn'));
  g.streak = 500; assert.equal(S.mult(g), T.maxMult);
});

test('threads advance in place and pay for a clean sweep', () => {
  const g = table();
  const c = card(g, true, { kind: 'thread' });
  assert.equal(g.dealt, 3);
  for (let i = 0; i < 3; i++) { assert.equal(c.part, i); right(g, c); }
  assert.equal(g.resolved, 3); assert.equal(g.cards.length, 0);
  assert.ok(g.events.some(e => e.type === 'sweep'));
});

test('passing respects cooldown, availability and never re-passes', () => {
  const g = table(); g.goal = 99;
  card(g, true); g.canPass = false;
  assert.equal(S.pass(g), false);
  g.canPass = true;
  assert.ok(S.pass(g)); assert.equal(g.resolved, 1);
  card(g, true); assert.equal(S.pass(g), false);
  g.hold = true; g.spawnT = 1e9; run(g, T.passCooldownSec + 0.1); g.hold = false;
  assert.ok(S.pass(g));
  const f = card(g, true, { from: { id: 1, name: 'Bev' } });
  g.passCd = 0; assert.equal(S.pass(g), false);
  wrong(g, f);
  assert.equal(g.hearts, T.startHearts, 'helping is risk free');
  assert.ok(g.events.some(e => e.type === 'fumble'));
});

test('fact checks reward a perfect rebuttal and charge one heart otherwise', () => {
  const g = table();
  const set = [claimOf(false), claimOf(true), claimOf(false, 1)];
  S.startReview(g, set); run(g, 0.5);
  S.strike(g, 0); S.strike(g, 2); S.submitReview(g);
  assert.ok(g.review.perfect); assert.ok(g.score >= T.reviewBonus);
  assert.equal(S.strike(g, 1), false);
  run(g, 2); assert.equal(g.review, null); assert.equal(g.streak, 3);
  g.spawnT = 1e9;
  S.startReview(g, set); run(g, 0.5);
  assert.ok(S.lookup(g)); assert.ok(g.review.lines[0].struck); assert.equal(S.strike(g, 0), false);
  S.submitReview(g); run(g, 2);
  assert.equal(g.hearts, T.startHearts - 1); assert.equal(g.fix.claim, set[2]);
  clearFix(g); g.spawnT = 1e9;
  S.startReview(g, set); run(g, T.reviewFuseSec + 2);
  assert.equal(g.fix.why, 'timeout');
});

test('shields absorb one mistake', () => {
  const g = table();
  S.reward(g, 'cover'); assert.equal(g.shield, 1);
  wrong(g, card(g, true));
  assert.equal(g.hearts, T.startHearts); assert.ok(g.fix.blocked);
});

test('tutorial cards cannot be failed or time out', () => {
  const g = S.createRun({ seed: 5, tutorial: true });
  run(g, T.introSec + T.firstCardSec + 30);
  const c = S.focused(g);
  assert.equal(c.lesson, 'shred'); assert.equal(g.cards.length, 1);
  assert.equal(wrong(g, c), false); assert.equal(g.hearts, T.startHearts);
  right(g); run(g, 1); assert.equal(S.focused(g).lesson, 'file');
  right(g); run(g, 1); assert.equal(S.focused(g).lesson, 'lookup');
  assert.equal(right(g), false);
  S.lookup(g); assert.ok(right(g));
  assert.equal(g.lookups, T.lookupsPerShift);
});

test('noted rules only appear once their note has been pinned', () => {
  for (let seed = 1; seed <= 20; seed++) for (let s = 0; s < SHIFTS.length; s++) {
    const g = S.createRun({ seed, shift: s });
    assert.equal(new Set(g.memos).size, T.memosPerShift);
    let same = 0, prev;
    for (let i = 0; i < 30; i++) {
      const c = CLAIMS[S.draw(g)], r = RULES[c.rule];
      assert.ok(!r.memoNeeded || g.learned.includes(r.index), r.id);
      same = c.truth === prev ? same + 1 : 1; prev = c.truth;
      assert.ok(same <= T.maxSameRun);
    }
  }
});

test('every perk can be taken and played', () => {
  for (const p of PERKS) {
    const g = S.createRun({ seed: 8, quick: true });
    g.hearts = 3; g.phase = 'clear'; g.offer = [p.id];
    assert.equal(S.choose(g, 'nope'), false);
    assert.ok(S.choose(g, p.id));
    assert.equal(g.shift, 1);
    if (p.id === 'double') assert.deepEqual([g.hearts, g.maxHearts], [3, 3]);
    if (p.id === 'parka') assert.equal(g.shield, 1);
    if (p.id === 'binder') assert.equal(g.lookups, T.lookupsPerShift + 2);
    autoplay(g, { acc: 0.9, limit: 60 });
    assert.ok(g.hearts >= 0 && g.hearts <= g.maxHearts && g.score % 5 === 0);
  }
});

test('losing ends the run and a retry restores the shift checkpoint', () => {
  const g = S.createRun({ seed: 2, shift: 2 });
  autoplay(g, { acc: 0 });
  assert.equal(g.phase, 'lost'); assert.equal(g.hearts, 0);
  assert.equal(S.judge(g, true), false); assert.equal(S.reward(g, 'wave'), 0);
  S.retryShift(g);
  assert.equal(g.shift, 2); assert.equal(g.hearts, T.startHearts); assert.equal(g.phase, 'intro');
});

test('an overload is broken by right calls or lands when ignored', () => {
  let g = table({ shift: 4 });
  Object.assign(g.boss, { state: 'wind', attack: 'overload', t: 0.01 });
  run(g, 0.1); assert.ok(g.boss.over);
  for (let i = 0; i < T.overloadNeed; i++) { run(g, 1); right(g); }
  assert.equal(g.boss.over, null); assert.equal(g.boss.hp, T.bossHp - T.overloadNeed - T.overloadBreakDmg);
  g = table({ shift: 4 }); g.hold = true;
  Object.assign(g.boss, { state: 'wind', attack: 'overload', t: 0.01 });
  run(g, T.overloadSec + 0.2);
  assert.equal(g.fix.why, 'overload');
});

test('a careful player wins every season, deterministically and inside the score cap', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const g = S.createRun({ seed, tutorial: seed % 2 === 0 });
    const t = autoplay(g, { think: seed % 3 ? 3.5 : 1 });
    assert.equal(g.phase, 'won', `seed ${seed}`);
    assert.ok(t < 600); assert.ok(g.score < T.maxScore / 4 && g.score % 5 === 0, String(g.score));
    assert.deepEqual(g.stars, [3, 3, 3, 3, 3]);
  }
  const a = S.createRun({ seed: 9 }), b = S.createRun({ seed: 9 });
  autoplay(a, { acc: 0.85 }); autoplay(b, { acc: 0.85 });
  assert.equal(a.score, b.score);
});

test('an idle player loses and an average one usually finishes', () => {
  const idle = S.createRun({ seed: 4 }); run(idle, 400, 30);
  assert.equal(idle.phase, 'lost');
  let wins = 0;
  for (let seed = 1; seed <= 20; seed++) { const g = S.createRun({ seed }); autoplay(g, { acc: 0.88, think: 4, seed }); wins += g.phase === 'won'; }
  assert.ok(wins >= 12, `only ${wins}/20 won`);
});
