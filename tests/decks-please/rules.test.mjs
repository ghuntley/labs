import test from 'node:test';
import assert from 'node:assert/strict';
import { dealFlow, remark } from '../../games/decks-please/deals.js';
import { adjudicate, closeWeek, compare, fieldText, labels, ledger, pages, rules, sizes, target, violations } from '../../games/decks-please/rules.js';
import { formats } from '../../games/progress.js';

const fresh = formats['decks-please'].initial;
const [chips, water, crypto] = dealFlow(51);
const compliant = { ...water, round: 'Seed', secRound: 'Seed', value: 50, secValue: 50, burn: 250 };
const ids = (patch, week = 55) => violations({ ...compliant, ...patch }, week).map(r => r.id);
const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

// Use the printed fields as a second check on the authored Week 51 decisions.
test('Week 51 is the video, not a random sample: pass, pass, wire', () => {
  assert.deepEqual(dealFlow(51, false, random(1)), [chips, water, crypto]);
  assert.match(chips.business, /next Nvidia/i);
  assert.equal(chips.founders, '13 college dropouts');
  assert.equal(fieldText(chips, 'revenue'), 'Pre-revenue');
  assert.match(chips.stage, /pre-idea.*pre-product/i);
  assert.match(water.business, /saltwater.*freshwater/i);
  assert.equal(water.raise, '$800M');
  assert.equal(water.round, 'Series L');
  assert.equal(water.secRound, water.round);
  assert.match(crypto.business, /crypto.*pension/i);
  assert.match(crypto.employment, /Alameda Research.*FTX/);
  assert.equal(crypto.diligence, 'FBI');
  assert.deepEqual([chips, water, crypto].map(d => violations(d, 51).map(r => r.id)), [[1], [2], []]);
  assert.match(remark(chips, false), /Y Combinator.*standards/);
  assert.match(remark(water, false), /loser round/);
  assert.equal(remark(crypto, true), 'If they’re in, I’m in.');
  const [copy] = dealFlow(51);
  copy.stage = 'Changed';
  assert.notEqual(copy.stage, dealFlow(51)[0].stage);
});

test('no revenue is okay; product and filed round matter; only FBI waives both', () => {
  assert.deepEqual(ids({ stage: 'Prototype', revenue: 0 }), []);
  for (const stage of ['Pre-idea', 'Pre-product']) assert.deepEqual(ids({ stage }), [1]);
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const round = `Series ${letter}`;
    assert.deepEqual(ids({ round, secRound: round }), letter < 'G' ? [] : [2]);
  }
  const bad = { stage: 'Pre-product', secRound: 'Series Z' };
  assert.deepEqual(ids(bad, 51), [1, 2]);
  assert.deepEqual(ids({ ...bad, diligence: 'FBI' }, 51), []);
  assert.deepEqual(ids({ ...bad, diligence: 'FBI', cap: 120, burn: 251, offer: 2 }), [4, 9, 10, 11]);
  assert.deepEqual(ids({ ...crypto, diligence: 'SEC' }), [1, 8]);
});

test('each new clause starts on its printed week, persists, and can be flagged either way', () => {
  const examples = [
    [4, 'cap', { cap: 99 }], [4, 'cap', { cap: 101 }], [5, 'value', { value: 51, secValue: 51 }],
    [5, 'secValue', { secValue: 49 }], [6, 'employment', { employment: 'Food court' }],
    [7, 'badge', { registry: 'None' }], [8, 'pedigree', { pedigree: 'Ex-FTX', employment: 'Ex-FTX' }],
    [9, 'round', { round: 'Pre-seed' }], [10, 'burn', { burn: 251 }], [11, 'offer', { offer: .5 }],
    [12, 'lead', { lead: 'None' }], [12, 'lead', { lead: 'You' }],
  ];
  for (const [id, field, patch] of examples) {
    const rule = rules[id - 1];
    assert.deepEqual(ids(patch, rule.week - 1), []);
    for (let w = rule.week; w <= 55; w++) {
      assert.deepEqual(ids(patch, w), [id]);
      for (const pair of [[`r${id}`, field], [field, `r${id}`]]) {
        assert.deepEqual(compare({ ...compliant, ...patch }, w, ...pair), { kind: 'clash', rule });
      }
    }
  }
  assert.deepEqual(ids({}), []); // inclusive $50M, 100%, $250K boundaries
});

test('inspection distinguishes contradictions, unrelated claims, and legitimate exceptions', () => {
  for (const [a, b, value, n] of [
    ['round', 'secRound', 'Series L', 9], ['value', 'secValue', 25, 5],
    ['badge', 'registry', 'W25', 7], ['pedigree', 'employment', 'Intern', 6],
  ]) {
    assert.equal(compare(compliant, 55, a, b).kind, 'match');
    const forged = { ...compliant, [b]: value };
    assert.equal(compare(forged, 55, a, b).rule.id, n);
    assert.equal(compare(forged, 55, b, a).rule.id, n);
  }
  assert.equal(compare(chips, 51, 'r1', 'stage').rule.id, 1);
  assert.equal(compare(water, 51, 'round', 'r2').rule.id, 2);
  assert.equal(compare(water, 51, 'secRound', 'r2').rule.id, 2);
  assert.equal(compare(water, 51, 'r2', 'stage').kind, 'unrelated');
  assert.equal(compare(water, 51, 'r10', 'burn').kind, 'unrelated');
  assert.equal(compare(water, 51, 'round', 'round').kind, 'unrelated');
  assert.equal(compare(water, 55, 'value', 'secValue').kind, 'match');
  assert.equal(compare(crypto, 51, 'stage', 'r1').kind, 'match');
  assert.equal(compare(crypto, 51, 'diligence', 'r3').kind, 'verified');
  assert.equal(compare({ ...crypto, diligence: 'SEC' }, 53, 'employment', 'diligence').rule.id, 8);
});

test('procedural batches expose every field and every actionable discrepancy; they mix outcomes', () => {
  const seen = new Set(), names = new Set(), letters = new Set();
  const fields = pages.flat().flatMap(p => p.slice(1));
  assert.deepEqual(fields.sort(), Object.keys(labels).sort());
  const rng = random(875);
  for (let i = 0; i < 80; i++) for (const week of [52, 53, 54, 55, 55]) {
    const batch = dealFlow(week, week === 55 && i % 2 === 0, rng);
    assert.equal(batch.length, sizes[week - 51]);
    assert.equal(new Set(batch.map(d => d.name)).size, batch.length);
    assert.equal(new Set(batch.map(d => d.face)).size, batch.length);
    const results = batch.map(d => violations(d, week));
    assert.ok(results.some(v => !v.length));
    assert.ok(results.some(v => v.length));
    batch.forEach((d, j) => {
      names.add(d.name); letters.add(d.secRound);
      for (const key of fields) assert.ok(fieldText(d, key) && !String(fieldText(d, key)).includes('undefined'));
      for (const r of results[j]) {
        seen.add(r.id);
        assert.ok(r.excuse && r.reason);
        assert.ok(r.fields.some(key => compare(d, week, key, `r${r.id}`).rule === r));
      }
    });
  }
  assert.deepEqual([...seen].sort((a,b) => a-b), [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.ok(names.size >= 40 && letters.size >= 20);
  assert.deepEqual(dealFlow(55, true, random(45)), dealFlow(55, true, random(45)));
});

test('citation reasons, duplicate evidence, wire principal and take-home carry', () => {
  const pass = adjudicate(chips, 51, false, [1, 1, 5]);
  const lose = adjudicate(water, 51, true, [2]);
  const wire = adjudicate(crypto, 51, true);
  assert.equal(pass.net, 500);
  assert.equal(pass.bonus, 250);
  assert.equal(lose.bonus, 0);
  assert.equal(lose.markup, 0);
  assert.equal(lose.net, -750);
  assert.match(lose.citation, /loser round/);
  assert.equal(wire.citation, null);
  assert.equal(wire.markup, 5000);
  assert.equal(wire.carry, 1000);
  assert.equal(adjudicate(crypto, 51, true, [3, 3]).bonus, 250);
  assert.match(adjudicate(crypto, 51, false).citation, /FBI/);
  assert.match(adjudicate(compliant, 55, false).citation, /compliant/);
  assert.match(adjudicate(chips, 51, true).citation, /product/);
  assert.deepEqual(ledger([pass, lose, wire]), { reviewed: 3, correct: 2, citations: 1, wired: 2,
    fees: 250, bonus: 250, fines: 750, markup: 5000, carry: 1000, net: 500, streak: 1, best: 1 });
});

test('a majority unlocks exactly one week; failure, replay and endless cannot skip or relock', () => {
  let data = fresh;
  const win = adjudicate(crypto, 51, true), loss = adjudicate(chips, 51, true);
  assert.throws(() => closeWeek(data, 51, false, [win]), /Incomplete/);
  for (let week = 51; week <= 55; week++) {
    const n = sizes[week - 51];
    const calls = Array.from({ length: n }, (_, j) => j < target(n) - 1 ? win : loss);
    const fail = closeWeek(data, week, false, calls);
    assert.equal(fail.cleared, false);
    assert.equal(fail.data.unlocked, week);
    assert.equal(fail.data.completed, false);
    calls[target(n) - 1] = win;
    const success = closeWeek(data, week, false, calls);
    assert.ok(success.cleared);
    assert.equal(success.data.unlocked, Math.min(week + 1, 55));
    assert.equal(success.data.completed, week === 55);
    assert.ok(success.data.bestCarry >= data.bestCarry);
    data = success.data;
  }
  assert.equal(data.reviewed, 25);
  const replay = closeWeek(data, 51, false, [loss, loss, loss]);
  assert.equal(replay.score, 0);
  assert.ok(replay.book.net < 0);
  assert.equal(replay.data.completed, true);
  assert.equal(replay.data.unlocked, 55);
  const run = closeWeek(fresh, 55, true, [win, win, loss, win, win, win, win], 5);
  assert.equal(run.data.unlocked, 51);
  assert.equal(run.data.bestStreak, 7);
  assert.equal(run.score, 7);
  assert.equal(run.book.streak, 4);
  assert.equal(closeWeek(run.data, 55, true, Array(7).fill(win), run.book.streak).score, 11);
});
