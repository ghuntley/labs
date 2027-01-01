import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../games/chrono-fantasy/js/battle.js';
import * as S from '../../games/chrono-fantasy/js/state.js';
import { SK, FIGHTS, FIGHT, ENEMIES, ITEMS, xpFor, MAX_LEVEL } from '../../games/chrono-fantasy/js/data.js';
import { T, gradeTiming } from '../../games/chrono-fantasy/js/tuning.js';

const { K } = B;
const make = (fight = 'b3', hs = [0, 1, 2], o = {}) => B.createBattle({ fight, seed: 42, party: hs.map(h => ({ h, lv: o.lv ?? Math.max(1, FIGHT[fight].lv), ...(o.each ?? {}) })), items: [3, 1, 2, 1, 0, 0], ...o });
const ready = b => { b.busy = 0; for (const u of b.units) u.atb = u.side ? 0 : 100; return b; };
const run = (b, sec, dt = 0.05) => { for (let t = 0; t < sec; t += dt) B.step(b, dt); return b; };
const act = (b, u, id, t) => { assert.ok(B.command(b, u, K.skill, SK[id].i, t), id); B.step(b, 0.01); return b.ev.at(-1); };

test('battles are deterministic for a seed', () => {
  const go = () => B.simulate({ fight: 'b4', seed: 9, party: [0, 3, 4].map(h => ({ h, lv: 7 })) });
  assert.deepEqual(go(), go());
});

test('the gauge fills with time, independent of frame rate', () => {
  const at = hz => { const b = make('v2'); b.busy = 0; b.units.forEach(u => (u.atb = 0)); for (let i = 0; i < hz; i++) B.step(b, 1 / hz); return b.units[0].atb; };
  assert.ok(Math.abs(at(30) - at(144)) < 0.5 && Math.abs(at(60) - at(144)) < 0.5);
  assert.ok(at(60) > 30);
});

test('wait mode holds the clock; commands need a full gauge', () => {
  const b = make('v2'); b.busy = 0; b.units[0].atb = 50;
  assert.equal(B.command(b, 0, K.skill, 0, 3), false);
  b.wait = true; run(b, 1); assert.equal(b.units[0].atb, 50);
  b.wait = false; run(b, 3); assert.equal(B.command(b, 0, K.skill, 0, 3), true);
  assert.equal(B.command(b, 0, K.skill, 0, 3), false, 'no double orders');
});

test('combos need every partner ready and spend all their turns', () => {
  const b = ready(make('b2'));
  b.units[1].atb = 40;
  assert.match(B.blocked(b, b.units[0], K.skill, SK.d_lt.i), /Waiting for Tamsin/);
  b.units[1].atb = 100;
  const ev = act(b, 0, 'd_lt', 3);
  assert.deepEqual(ev.w, [1]); assert.equal(b.units[1].atb, 0); assert.equal(b.stats.combos, 1); assert.equal(ev.reso, undefined);
  run(b, 3); ready(b);
  act(b, 0, 't_all', 3);
  run(b, 3); ready(b);
  assert.match(B.blocked(b, b.units[0], K.skill, SK.t_all.i), /Recharging/);
});

test('a combo shared by two people resonates', () => {
  const solo = make('b7', [0, 2]), duo = make('b7', [0, 2]);
  duo.units[0].human = duo.units[1].human = 1; duo.units[0].owner = 1; duo.units[1].owner = 2;
  const est = b => B.estimate(b, b.units[0], SK.d_lb, b.units[2], [b.units[1]]);
  assert.ok(Math.abs(est(duo) / est(solo) - (1 + T.comboHumanBonus)) < 0.02);
  assert.equal(act(ready(duo), 0, 'd_lb', 2).reso, 1);
});

test('area targeting follows geometry', () => {
  const b = make('v2'), [u, , , a, c, d] = b.units;
  Object.assign(u, { x: 80, y: 30 }); Object.assign(a, { x: 30, y: 30 }); Object.assign(c, { x: 15, y: 31 }); Object.assign(d, { x: 30, y: 55 });
  assert.deepEqual(B.targetsFor(b, u, SK.flare, a.id).map(v => v.id), [a.id, c.id]);
  assert.deepEqual(B.targetsFor(b, u, SK.cyclone, a.id).map(v => v.id), [a.id, c.id]);
  assert.equal(B.targetsFor(b, u, SK.thunderfall, a.id).length, 3);
});

test('weakness and resistance scale damage', () => {
  const b = make('p1', [0]), u = b.units[0], v = b.units[1];
  const f = B.estimate(b, u, SK.fire, v), i = B.estimate(b, u, SK.frost, v);
  assert.ok(Math.abs(f / i - T.weakMul / T.resistMul) < 0.1);
});

test('timed strikes: windows, single use, and only for the actor', () => {
  assert.equal(gradeTiming(T.timingPerfectMs), 2); assert.equal(gradeTiming(T.timingPerfectMs + 1), 1);
  assert.equal(gradeTiming(T.timingWindowMs), 1); assert.equal(gradeTiming(T.timingWindowMs + 1), 0);
  const b = ready(make('b7')), ev = act(b, 0, 'attack', 3), hp = b.units[3].hp;
  assert.equal(B.command(b, 1, K.timing, 2, ev.n), false);
  assert.equal(B.command(b, 0, K.timing, 2, ev.n + 5), false);
  assert.equal(B.command(b, 0, K.timing, 2, ev.n), true);
  assert.ok(b.units[3].hp < hp); assert.equal(b.stats.perfects, 1);
  assert.equal(B.command(b, 0, K.timing, 2, ev.n), false);
  run(b, 2); assert.equal(B.command(b, 0, K.timing, 2, ev.n), false, 'expired');
});

test('a timed guard refunds part of a hit', () => {
  const b = ready(make('b7')); b.q.push({ u: 3, k: 0, i: SK.e_hit.i, t: 0 }); B.step(b, 0.01);
  const hp = b.units[0].hp; assert.ok(hp < b.units[0].mhp);
  assert.ok(B.command(b, 0, K.timing, 1)); assert.ok(b.units[0].hp > hp && b.units[0].hp < b.units[0].mhp);
});

test('telegraphed attacks can be broken', () => {
  const b = ready(make('b7', [0, 2, 4])), boss = b.units[3];
  Object.assign(boss, { charge: 3, cmax: 3, cs: SK.e_heavy.i, ct: 0, brkHp: 3 });
  const ev = act(b, 0, 'd_lb', 3);
  assert.equal(ev.brk, 3); assert.equal(boss.charge, 0); assert.ok(boss.broken > 0);
});

test('signature arts: cover, ward, ascend, filch', () => {
  let b = ready(make('b7', [2, 3, 0]));
  act(b, 0, 'oath', 0); run(b, 1.5);
  b.q.push({ u: 3, k: 0, i: SK.e_hit.i, t: 2 }); b.busy = 0; B.step(b, 0.01);
  assert.equal(b.ev.at(-1).r[0][0], 0); assert.ok(b.ev.at(-1).ctr);
  run(b, 1); ready(b); act(b, 1, 'ward', 1); run(b, 1.5);
  const hp = b.units[2].hp; b.q.push({ u: 3, k: 0, i: SK.e_gleam.i, t: 2 }); b.busy = 0; B.step(b, 0.01);
  assert.equal(b.ev.at(-1).ward, 2); assert.equal(b.units[2].hp, hp);
  run(b, 1); ready(b); act(b, 2, 'ascend', 2); run(b, 1.5); ready(b);
  assert.ok(B.blocked(b, b.units[2], K.skill, SK.ascend.i));
  b = ready(make('b7', [1, 0, 2]));
  for (let i = 0; i < 2 && !b.loot.length; i++) { act(b, 0, 'filch', 3); run(b, 1.5); ready(b); }
  assert.equal(b.loot.length, 1);
});

test('items, revival, summons and resolve', () => {
  const b = ready(make('b7', [0, 1, 2], { each: { aeon: 0 } }));
  assert.ok(B.blocked(b, b.units[0], K.item, 2));
  b.units[1].hp = 0;
  assert.ok(B.command(b, 0, K.item, 2, 1)); B.step(b, 0.01);
  assert.ok(b.units[1].hp > 0); assert.equal(b.used[2], 1);
  run(b, 1); ready(b); act(b, 0, 's_ember', 3); run(b, 3); ready(b);
  assert.ok(B.blocked(b, b.units[0], K.skill, SK.s_ember.i));
  assert.ok(B.blocked(b, b.units[0], K.skill, SK.l_lyra.i));
  b.units[0].rv = 100; act(b, 0, 'l_lyra', 3); assert.equal(b.units[0].rv, 0);
  assert.ok(B.blocked(b, b.units[0], K.skill, SK.e_finale.i), 'enemy moves are off limits');
  assert.ok(B.blocked(b, b.units[0], K.flee));
});

test('scripted duels end early; fleeing eventually works', () => {
  const b = B.simulate({ fight: 'b6', seed: 3, party: [0, 1, 3].map(h => ({ h, lv: 10 })) });
  assert.equal(b.over, 1); assert.ok(B.foes(b)[0].hp > 0);
  const f = make('v1');
  for (let i = 0; i < 3 && !f.over; i++) { ready(f); B.command(f, 0, K.flee); run(f, 1); }
  assert.equal(f.over, 3);
});

test('every story fight is winnable at its level in reasonable time', () => {
  const parties = { f1: [0, 1], f2: [0, 1], b1: [0, 1], r1: [3], p1: [0, 0, 0], p2: [0, 0, 0] };
  for (const F of FIGHTS) {
    if (F.final === 3) continue;
    const hs = parties[F.id] ?? [0, 3, 4], lv = F.lv || 10;
    let wins = 0, time = 0;
    for (let s = 1; s <= 4; s++) { const b = B.simulate({ fight: F.id, seed: s * 101, gear: lv >> 2, party: hs.map((h, i) => ({ h, lv, aeon: lv > 4 ? i : -1 })), items: [5, 2, 3, 3, 0, 1] }); wins += b.over === 1; time += b.t; }
    assert.ok(wins >= 3, `${F.id} won ${wins}/4`);
    assert.ok(time / 4 < (F.boss ? 200 : 60), `${F.id} took ${time / 4}s`);
  }
});

test('saves: closed schema, progression, equipment and mastery', () => {
  const s = S.newGame();
  assert.ok(S.validSave(s)); assert.ok(JSON.stringify(s).length < 1500);
  for (const bad of [null, [], {}, { ...s, x: -1 }, { ...s, extra: 1 }, { ...s, party: [3] }, { ...s, party: [0, 0] }, { ...s, gold: 1.5 }]) assert.equal(S.validSave(bad), false);
  for (const h of ['tam', 'bram', 'isolde']) S.recruit(s, h);
  assert.deepEqual(s.party, [0, 1, 2]); assert.ok(S.swapIn(s, 1, 3)); assert.deepEqual(s.party, [0, 3, 2]);
  S.give(s, 'ember'); assert.equal(S.aeonOf(s, 0), 0);
  S.give(s, 'gold', 500); assert.ok(S.buy(s, 'gear')); assert.ok(S.buy(s, 'glove')); assert.equal(S.buy(s, 'glove'), false);
  const b = B.simulate({ fight: 'b1', seed: 1, party: [{ h: 0, lv: 5 }, { h: 3, lv: 5 }] });
  S.settle(s, b, B.rewards(b), [0]); const r = S.settle(s, b, B.rewards(b), [0]);
  assert.ok(r.learned.some(l => /mastered Fire/.test(l))); assert.ok(s.spells[0]);
  S.setRoster(s, ['isolde']); assert.deepEqual(s.party, [3]); assert.equal(s.eq[3], 1);
  s.xp = xpFor(MAX_LEVEL); s.ends = 4; const n = S.newGamePlus(s);
  assert.ok(S.validSave(n)); assert.equal(n.stage, 0); assert.equal(n.plus, 1); assert.equal(n.aeons, 1);
  assert.equal(s.items.length, ITEMS.length); assert.ok(ENEMIES.length > 20);
});
