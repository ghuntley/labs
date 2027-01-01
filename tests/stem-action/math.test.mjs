import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../games/stem-action/js/math.js';
import { STAGES, WORLDS } from '../../games/stem-action/js/content.js';

const core = (k, v, o, extra = {}) => { const c = { k, v, v0: v, o, ...extra }; c.par = M.minHits(c); c.p = c.p0 = c.par; return c; };

test('every generated core is solvable, integral and has three distinct options', () => {
  const R = M.rng(42);
  for (const t of M.TOPIC_IDS) for (let i = 0; i < 150; i++) {
    const c = M.makeFor(t, R);
    assert.equal(c.o.length, 3, t); assert.equal(new Set(c.o).size, 3, t);
    for (const n of [c.v, ...c.o]) assert.ok(Number.isInteger(n) && Math.abs(n) < 9999, `${t}: ${n}`);
    const sol = M.solution(c);
    assert.ok(sol, t); assert.equal(sol.length, c.par, t); assert.ok(c.p0 >= c.par && c.par <= 3, t);
    // play the solution through the judge
    const live = { ...c };
    sol.forEach((r, j) => { const res = M.judge(live, r); assert.equal(res.out, j === sol.length - 1 ? 'solve' : 'step', t); assert.ok(res.work); live.v = res.v; live.p--; });
    for (const r of c.o) { const res = M.judge(c, r); if (res.out === 'miss' || res.out === 'bust') assert.ok(res.why.length > 5); }
    assert.ok(!/NaN|undefined|Infinity/.test(M.valueText(c) + c.o.map(r => M.optText(c, r)).join()));
  }
});

test('expressions evaluate to what they print', () => {
  const R = M.rng(7);
  const calc = s => Function(`"use strict";return (${s.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/')})`)();
  for (const t of M.TOPIC_IDS) for (let i = 0; i < 80; i++) {
    const c = M.makeFor(t, R); if (c.k !== M.SOLVE) continue;
    const s = M.exprText(c.e); let m;
    if ((m = /^(\d+)% of (\d+)$/.exec(s))) assert.equal((m[1] * m[2]) / 100, c.v);
    else if ((m = /^(\d+)\/(\d+) of (\d+)$/.exec(s))) assert.equal((m[1] * m[3]) / m[2], c.v);
    else if ((m = /^(\d+)²$/.exec(s))) assert.equal(m[1] ** 2, c.v);
    else if (M.isEquation(c.e)) {
      const side = (e, x) => calc(e.replace(/(\d)x/g, '$1*x').replace(/x/g, `(${x})`));
      const [l, r] = s.split(' = ');
      assert.equal(side(l, c.v), side(r, c.v), s);
      for (const o of c.o) if (o !== c.v) assert.notEqual(side(l, o), side(r, o), s);
    } else assert.equal(calc(s), c.v, s);
  }
});

test('take-away rules: exact, stepwise, overshoot and dead ends', () => {
  const c = core(M.SUM, 16, [-10, -6, -3]);
  assert.equal(c.par, 2);
  assert.equal(M.judge(c, -10).out, 'step'); assert.equal(M.judge(c, -10).work, '16 − 10 = 6');
  assert.equal(M.judge(c, -3).out, 'bust');
  assert.equal(M.judge({ ...c, v: 6, p: 1 }, -6).out, 'solve');
  const miss = M.judge({ ...c, v: 6, p: 1 }, -10); assert.equal(miss.out, 'miss'); assert.match(miss.why, /overshoots/);
});
test('signed numbers move toward zero', () => {
  const c = core(M.SUM, -8, [5, 3, -2], { s: 1 });
  assert.equal(M.judge(c, 5).work, '−8 + 5 = −3');
  assert.match(M.judge(c, -2).why, /further from 0/);
});
test('factors must divide exactly', () => {
  const c = core(M.FACTOR, 42, [7, 6, 4]);
  assert.equal(M.judge(c, 7).v, 6);
  assert.match(M.judge(c, 4).why, /remainder 2/);
  assert.ok(M.isPrime(7) && M.isPrime(2) && !M.isPrime(1) && !M.isPrime(9) && !M.isPrime(91));
});
test('fractions reduce and show common denominators', () => {
  const c = core(M.FRAC, 9, [-6, -3, -4], { d: 12 });
  assert.equal(M.valueText(c), '3/4'); assert.equal(M.optText(c, -6), '−1/2');
  assert.match(M.judge(c, -6).work, /3\/4 − 1\/2 = 1\/4.*9\/12 − 6\/12 = 3\/12/);
  assert.equal(M.fracText(12, 12), '1'); assert.equal(M.fracText(6, 8, true), '6/8');
});
test('wrong algebra answers explain themselves', () => {
  const e = [M.FORM_IDS.indexOf('xlin'), 3, 2, 4], c = { k: M.SOLVE, v: 4, v0: 4, o: [4, 5, 3], p: 1, p0: 1, par: 1, e };
  assert.equal(M.valueText(c), '3x + 2 = 14');
  assert.match(M.judge(c, 5).why, /17, not 14/);
  const o = { ...c, v: 14, e: [M.FORM_IDS.indexOf('addmul'), 2, 3, 4], o: [14, 20, 9] };
  assert.match(M.judge(o, 20).why, /Multiply before/);
});
test('generation is deterministic and every stage topic exists', () => {
  assert.deepEqual(M.makeFor('factor3', M.rng(9)), M.makeFor('factor3', M.rng(9)));
  for (const s of STAGES) for (const w of s.waves) for (const c of w.cores) assert.ok(M.TOPICS[c.topic], c.topic);
  for (const w of WORLDS) for (const t of w.boss.topics) assert.ok(M.TOPICS[t], t);
});
