import assert from 'node:assert/strict';
import test from 'node:test';
import { CLASSES, MOBS, T, maxHp } from '../../games/bloodcraft/js/tuning.js';
import {
  HUB_HP, abilityOf, applySave, applyXp, canPay, freshHero, packSave, pay, posePacket, questAdvance, turnIn, validSave,
} from '../../games/bloodcraft/js/rules.js';
import { bloodcraftRoom } from '../../services/realtime/bloodcraft.mjs';
import { createGame, queueAbility, step, tabTarget } from '../../games/bloodcraft/js/sim.js';

test('hub HP matches the published mob table', () => {
  assert.deepEqual(HUB_HP, MOBS.map(m => m.hp));
  assert.equal(MOBS.length, 17);
});

test('blood price refuses a thin pool and spends health otherwise', () => {
  const hero = freshHero(0);
  const ab = abilityOf(hero, 1);
  assert.equal(canPay(hero, ab), true);
  const before = hero.hp;
  pay(hero, ab);
  assert.ok(hero.hp < before);
  hero.hp = 2;
  hero.gcd = 0;
  hero.cds[1] = 0;
  assert.equal(canPay(hero, ab), false);
});

test('essence abilities need harvested essence', () => {
  const hero = freshHero(3);
  const ab = abilityOf(hero, 1);
  assert.equal(canPay(hero, ab), false);
  hero.essence = 1;
  assert.equal(canPay(hero, ab), true);
});

test('xp grants a level and refills health', () => {
  const hero = freshHero(1);
  hero.hp = 10;
  const up = applyXp(hero, 80);
  assert.equal(up, 1);
  assert.equal(hero.lv, 2);
  assert.equal(hero.hp, maxHp(2));
});

test('quest talk then turn-in advances the chain', () => {
  const hero = freshHero(0);
  assert.equal(hero.quest, 0);
  hero.qn = 1;
  const done = turnIn(hero);
  assert.ok(done);
  assert.equal(hero.quest, 1);
  assert.equal(questAdvance(hero, 'wolf', 6), true);
});

test('save documents stay closed and bounded', () => {
  const hero = freshHero(2);
  const packed = packSave(hero);
  assert.equal(validSave(packed), true);
  assert.equal(validSave({ ...packed, extra: 1 }), false);
  const copy = freshHero(0);
  applySave(copy, packed);
  assert.equal(copy.cls, 2);
});

test('pose packets stay inside the live validator', () => {
  const room = bloodcraftRoom();
  const hero = freshHero(0);
  const packet = posePacket(hero, { n: 0, id: 0, dmg: 0 });
  assert.equal(JSON.stringify(packet).length < 256, true);
  assert.equal(room.validate(packet, null), true);
  assert.equal(room.validate({ ...packet, hp: 999 }, packet), false);
  assert.equal(room.validateEvent({ k: 'cast', n: 1, a: 0, to: 0 }, null), true);
  assert.equal(room.validateEvent({ k: 'cast', n: 1, a: 0, to: 0, x: 1 }, null), false);
});

test('hub applies a sticky hit once and respawns later', () => {
  const room = bloodcraftRoom();
  const world = room.shared.initial();
  const a = posePacket(freshHero(0), { n: 1, id: 0, dmg: 10 });
  room.shared.reduce(world, a, null, { now: 1000 });
  assert.equal(world.hp[0], 32);
  room.shared.reduce(world, a, a, { now: 1100 });
  assert.equal(world.hp[0], 32);
  const kill = { ...a, hitN: 2, hitDmg: 40 };
  room.shared.reduce(world, kill, a, { now: 1200 });
  assert.equal(world.hp[0], 0);
  room.shared.tick(world, 1200 + T.mobRespawnMs);
  assert.equal(world.hp[0], 42);
});

test('ability buffer accepts a press inside the window and drops a stale one', () => {
  const g = createGame(0);
  g.hero.gcd = 0.05;
  queueAbility(g, 0, 1000);
  step(g, 1 / 60, 1100);
  assert.equal(g.hero.queued, 0);
  step(g, 1 / 60, 1300);
  assert.equal(g.hero.queued, null);
});

test('tab targeting prefers a living mob in range', () => {
  const g = createGame(1);
  g.hero.z = 30;
  tabTarget(g, 1);
  assert.ok(g.hero.target >= 0);
  assert.equal(g.mobs[g.hero.target].dead, false);
});

test('four classes each expose four abilities', () => {
  assert.equal(CLASSES.length, 4);
  for (const c of CLASSES) assert.equal(c.abilities.length, 4);
});
