// Generated wars, their monthly battles and how those battles sway the outcome.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeContract, contractMission, resolveMonth, missionDM, ADV, REFITS } from '../../games/hammers-slammers/core/contract.js';
import { Sim } from '../../games/hammers-slammers/core/sim.js';
import { Bot } from '../../games/hammers-slammers/core/bot.js';
import { UNITS } from '../../games/hammers-slammers/core/units.js';
import { BIOMES } from '../../games/hammers-slammers/core/world.js';
import { LIMITS, blank, validSave } from '../../games/hammers-slammers/core/net.js';
import { T } from '../../games/hammers-slammers/core/tuning.js';
import { LOOKS } from '../../games/hammers-slammers/js/gfx/render.js';
import { CAMO } from '../../games/hammers-slammers/js/gfx/models.js';

const ALL = (1 << REFITS.length) - 1;
const seeds = Array.from({ length: 300 }, (_, i) => (i * 7919003 + 17) % 2e9 + 1);
const war = (C, dm) => {
  let a = C.us.str, b = C.them.str;
  for (let m = 0; ; m++) {
    const r = resolveMonth(C, m, a, b, dm); a = r.a; b = r.b;
    assert.ok(validSave({ ...blank(), cseed: C.seed, cmon: m + 1, ca: a, cb: b, cbank: r.pay }));
    if (r.result) return { won: r.result === 'won', months: m + 1 };
  }
};

test('a contract follows from its seed, so a save only keeps the seed', () => {
  assert.deepEqual(makeContract(1234), makeContract(1234));
  assert.deepEqual(contractMission(makeContract(1234), 3), contractMission(makeContract(1234), 3));
  assert.ok(2e9 < LIMITS.cseed);
});

test('contracts cover every kind of war and battlefield', () => {
  const kinds = new Set(), maps = new Set(), goals = new Set();
  for (const s of seeds) {
    const C = makeContract(s); kinds.add(C.kind); maps.add(C.map);
    assert.notEqual(C.us.name, C.them.name); assert.ok(C.us.str > 0 && C.them.str > C.us.str);
    if (C.kind === 'Peacekeeping') assert.equal(C.us.role, 'Peacekeepers');
    for (const a of [...C.us.adv, ...C.them.adv]) assert.ok(ADV[a], a);
    for (let k = 0; k < 5; k++) {
      const m = contractMission(C, k, k % 2 ? ALL : 0);
      assert.ok(BIOMES[m.map] && LOOKS[m.sky] && CAMO[m.camo] && UNITS[m.veh].main);
      assert.equal(m.phases.length, m.critical ? 3 : 2);
      goals.add(m.phases[1].k);
      for (const p of m.phases) {
        assert.ok(Object.keys(p.foes).length);
        for (const f of Object.keys(p.foes)) assert.ok(f === 'mines' || (UNITS[f] && !UNITS[f].protected), f);
      }
      if (m.map === 'delta') assert.equal(m.veh, 'car');
    }
  }
  assert.equal(kinds.size, 10); assert.equal(maps.size, Object.keys(BIOMES).length); assert.equal(goals.size, 5);
});

test('fighting well wins wars, and every war ends within a year', () => {
  const rate = dm => { const W = seeds.map(s => war(makeContract(s), dm)); assert.ok(W.every(w => w.months <= 12)); return W.filter(w => w.won).length / W.length; };
  const [bad, mid, good] = [rate(-1), rate(0), rate(2)];
  assert.ok(bad < 0.45 && mid > bad && good > mid && good > 0.7, `${bad} ${mid} ${good}`);
});

test('the monthly modifier follows how the battle went', () => {
  const st = (deaths, taken) => ({ deaths, taken });
  assert.equal(missionDM(true, st(0, 100)), 2); assert.equal(missionDM(true, st(0, 500)), 1); assert.equal(missionDM(true, st(2, 900)), 0);
  assert.equal(missionDM(false, st(1, 900)), -1); assert.equal(missionDM(true, st(0, 0), true), 3); assert.equal(missionDM(false, st(0, 0), true), -2);
});

test('refits change the vehicle', () => {
  const C = makeContract(5), plain = new Sim(contractMission(C, 0)), m = contractMission(C, 0, ALL), S = new Sim(m, { world: plain.world });
  assert.ok(Math.abs(S.player.maxHp - plain.player.maxHp * 1.25) < 1e-6);
  assert.equal(m.allies.length, plain.m.allies.length + 1);
  S.doSweep(); plain.doSweep(); assert.ok(Math.abs(S.player.sweepCd * 2 - plain.player.sweepCd) < 1e-6);
  S.surge(true); S.surge(false); assert.equal(S.dmgK, 1.2, 'refits survive combined fire'); assert.equal(S.coolK, 0.75);
  assert.ok(S.artyBoost > 1 && S.allyK > 1 && T.artyCooldownSec > 0);
});

test('the autopilot wins generated battles of every kind', () => {
  const kinds = new Set(); let won = 0, n = 0;
  for (const s of [3, 14, 21, 40, 55, 61, 77, 90, 101, 123]) {
    const C = makeContract(s), m = contractMission(C, s % 5), S = new Sim(m), B = new Bot(S);
    kinds.add(m.phases[1].k);
    while (S.state === 'play' && S.time < 400) { B.update(1 / 30); S.update(1 / 30); S.events.length = 0; }
    assert.notEqual(S.state, 'play', `contract ${s} (${m.map}) stalled in ${S.ph.k}`);
    n++; if (S.state === 'won') won++;
  }
  assert.equal(kinds.size, 5); assert.ok(won >= n - 1, `${won}/${n}`);
});
