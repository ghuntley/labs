// Every archetype behaves as designed and the autopilot beats it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';
import { ARCHETYPES, WEAPONS, CLIPS, SFX, CAST } from '../../../games/the-matrix/core/vocab.js';
import { TUNE, ARCH, MOVES, STYLES, FOE_MOVES, GUNS } from '../../../games/the-matrix/combat/tuning.js';
import { foeMove } from '../../../games/the-matrix/combat/melee.js';

const HOSTILE = ARCHETYPES.filter(t => !/^ally|civilian|chaser/.test(t));
const COVER = { colliders: [[-4, 10], [4, 10], [0, 13], [-8, 14], [8, 14]].map(([x, z]) => ({ box: [x, 0.55, z, 3, 1.1, 0.6], tag: 'cover' })) };

test('tables only reference shared vocabulary', () => {
  for (const t of ARCHETYPES) {
    const A = ARCH[t]; assert.ok(A, t);
    const [c, w] = A.cast.split(':'); assert.ok(CAST[c], A.cast); if (w) assert.ok(CAST[c][3].includes(w), A.cast);
    for (const m of [...A.moves, ...A.heavies]) assert.ok(CLIPS[foeMove(m).clip], `${t}: ${m}`);
  }
  for (const [id, m] of Object.entries(MOVES)) assert.ok(CLIPS[m.clip], id);
  for (const id of Object.keys(FOE_MOVES)) assert.ok(CLIPS[foeMove(id).clip], id);
  for (const S of Object.values(STYLES)) { for (const m of [...S.light, ...S.alt, ...S.heavy, ...S.close]) assert.ok(MOVES[m], m); assert.ok(CLIPS[S.stance]); }
  for (const [id, W] of Object.entries(WEAPONS)) if (W.kind === 'gun') { assert.ok(GUNS[id], id); assert.ok(SFX.includes(GUNS[id].sfx), id); }
});

for (const type of HOSTILE) {
  test(`${type}: engages the player with a readable telegraph`, async () => {
    const h = await setup({ fight: { foes: [{ type, at: [0, 0, ARCH[type].weapon ? 12 : 6] }] } });
    h.p.invulnerable = true;
    assert.ok(await h.until(() => h.of('telegraph').length, 10), 'attacks');
    const t = h.of('telegraph')[0];
    assert.equal(t.target, h.p); assert.ok(t.dur >= 0.35, `warning ${t.dur}`);
    assert.ok(h.c.hud.threats.length >= 1 || (await h.run(0.05), h.c.hud.threats.length >= 1));
  });
  test(`${type}: the autopilot wins without safety nets`, async () => {
    const h = await setup({ auto: true, fight: { foes: [{ type, at: [0, 0, 8] }], botForce: false, weapon: ARCH[type].role === 'gunner' ? 'pistol' : undefined } });
    assert.ok(await h.until(() => h.result, 120)); assert.equal(h.result, 'done');
    assert.deepEqual(h.g.errors, []);
  });
  test(`${type}: ends within seconds in quick mode`, async () => {
    const h = await setup({ auto: true, quick: true, fight: { foes: [{ type, at: 'far' }] } });
    assert.ok(await h.until(() => h.result, 5));
  });
}

test('attack tokens cap simultaneous melee attackers', async () => {
  const h = await setup({ fight: { foes: [{ type: 'thug', at: 'mid', n: 6 }] } }); h.p.invulnerable = true;
  let most = 0; await h.run(10, () => { most = Math.max(most, h.c.enemies.filter(e => e.f.tele).length); });
  assert.ok(most >= 1 && most <= TUNE.difficulty[1].meleeTokens, `${most}`);
});

test('soldiers take cover and flank', async () => {
  const h = await setup({ set: COVER, fight: { foes: [{ type: 'soldier', at: [[-3, 0, 16], [3, 0, 16], [0, 0, 18]], n: 3 }] } }); h.p.invulnerable = true;
  assert.ok(await h.until(() => h.c.enemies.some(e => e.f.cover), 8));
  assert.ok(await h.until(() => h.of('shot').length > 3, 10));
  assert.ok(await h.until(() => h.of('flank').length, 30));
});

test('the first enemy shot misses', async () => {
  const h = await setup({ fight: { foes: [{ type: 'cop', at: [0, 0, 9], acc: 5 }] } });
  assert.ok(await h.until(() => h.of('bullet').length, 8)); assert.equal(h.of('bullet')[0].b.miss, true);
});

test('heavies shrug off light hits and cannot be launched or disarmed', async () => {
  const h = await setup({ fight: open() }); const e = h.dummy({ type: 'heavy', hp: 400 });
  await h.tap('attack', 0.3); assert.ok(e.hp < 400); assert.notEqual(e.f.state, 'hurt');
  h.c.perform(h.p, 'uppercut', e); await h.run(0.6);
  assert.equal(h.of('launch').length, 0); assert.equal(e.weapon, 'shotgun');
});

test('mashing a skilled opponent costs health; defending pays', async () => {
  const h = await setup({ fight: { foes: [{ type: 'master', at: 'mid', hp: 500 }] } }); const e = h.c.enc.list[0];
  await h.until(() => {
    const i = Math.round(h.g.time * 60), dx = e.pos[0] - h.p.pos[0], dz = e.pos[2] - h.p.pos[2], l = Math.hypot(dx, dz) || 1;
    h.g.setMove(dx / l * 0.5, dz / l * 0.5); if (i % 15 === 0) h.g.input.tap('attack'); return h.result || !h.p.alive;
  }, 15);
  assert.ok(h.of('telegraph').length >= 3); assert.ok(h.p.hp < 90);
});

test('Agents dodge gunfire until worn down, and can be shot point blank', async () => {
  const h = await setup({ fight: open({ weapon: 'rifle', infiniteAmmo: true }) }); h.p.invulnerable = true;
  const e = h.foe({ type: 'agent', at: [0, 0, 10], style: 'gun', hp: 2000 });
  h.c.shoot(h.p, e); assert.equal(e.hp, 2000); assert.equal(h.of('bulletDodge').length, 1);
  for (let i = 0; i < 60 && !h.of('worn').length; i++) { h.c.shoot(h.p, e); await h.run(0.08); }
  assert.equal(h.of('worn').length, 1);
  h.c.shoot(h.p, e); assert.ok(e.hp < 2000);
  const o = h.foe({ type: 'agent', at: [0, 0, 1.5], hp: 500 }); h.c.shoot(h.p, o); assert.ok(o.hp < 500);
});

test('boss_smith passes through three phases and cannot skip one', async () => {
  const h = await setup({ fight: { foes: [{ type: 'boss_smith', at: 'mid', boss: true }] } }); h.p.invulnerable = true;
  const e = h.c.enc.list[0];
  h.c.damage(e, 5000, h.p, { kind: 'melee' });
  assert.ok(e.alive); assert.equal(h.of('phase').length, 1); assert.equal(h.g.ui.boss.phase, 1); assert.equal(e.glasses, false);
  await h.run(2); h.c.damage(e, 5000, h.p, { kind: 'melee' });
  assert.deepEqual(h.of('phase').map(p => p.name), ['Contempt', 'Fury']);
  await h.run(2); h.c.damage(e, 5000, h.p, { kind: 'melee' }); await h.run(0.1); assert.equal(h.result, 'done');
});

for (const type of ['ally', 'ally_gunner']) test(`${type}: helps but leaves the kill to the player`, async () => {
  const h = await setup({ fight: { allies: [{ type, at: [2, 0, 0] }], foes: [{ type: 'thug', at: [2, 0, 8], hp: 120 }] } }); h.p.invulnerable = true;
  const e = h.c.enc.list[0], a = h.c.fighters.find(f => f.type === type);
  assert.equal(a.team, 'hero');
  assert.ok(await h.until(() => e.hp < 120, 10));
  await h.run(15); assert.ok(e.alive); assert.ok(e.hp >= 120 * TUNE.ai.allyLeaveHpFrac - 0.01); assert.ok(a.alive);
});

test('civilians panic and flee from gunfire', async () => {
  const h = await setup({ fight: open({ weapon: 'pistol' }) });
  const c = h.foe({ type: 'civilian', at: [6, 0, 6], cower: false });
  assert.equal(c.team, 'neutral'); assert.equal(h.c.enemies.length, 0);
  await h.run(0.5); assert.equal(h.of('panic').length, 0);
  await h.tap('attack', 2); assert.equal(h.of('panic').length, 1); assert.ok(Math.hypot(c.pos[0], c.pos[2]) > 12);
});

test('chasers pursue across gaps and catch a player who stops', async () => {
  const set = { floor: null, colliders: [{ box: [0, -1, 0, 20, 2, 20] }, { box: [0, -1, 30, 20, 2, 20] }] };
  const h = await setup({ kit: 'runner', set, at: [0, 0, 5, 0] });
  const c = h.foe({ type: 'chaser', at: [0, 0, -8], shoot: false });
  await h.run(0.2); h.p.place([0, 0, 25]);
  assert.ok(await h.until(() => h.of('caught').length, 10)); assert.ok(c.pos[2] > 20);
  const k = await setup({ kit: 'runner' }); k.foe({ type: 'chaser', at: [0, 0, -6], catchKills: true, keepAway: 0 });
  assert.ok(await k.until(() => k.g.state === 'failed', 8));
});

test('the autopilot completes training goals and survival rounds', async () => {
  for (const goal of [{ counter: 2 }, { heavy: 2 }, { perfectDodge: 1 }, { throw: 1 }, { block: 1 }, { guardBreak: 1 }]) {
    const h = await setup({ auto: true, fight: { goal, botForce: false, foes: [{ type: 'sparring', at: 'mid', hp: 3000, floor: 0.1 }] } });
    assert.ok(await h.until(() => h.result, 90), JSON.stringify(goal));
  }
  const h = await setup({ auto: true, fight: { survive: 5, foes: [{ type: 'chaser', at: [0, 0, -10] }] } });
  assert.ok(await h.until(() => h.result, 8));
});

test('difficulty scales damage taken', async () => {
  const took = [];
  for (const difficulty of [0, 1, 2]) { const h = await setup({ difficulty, fight: open() }); h.c.damage(h.p, 10, h.dummy()); took.push(100 - h.p.hp); }
  assert.ok(took[0] < took[1] && took[1] < took[2]);
});

test('the same seed replays the same fight', async () => {
  const run = async () => { const h = await setup({ auto: true, seed: 3, fight: { foes: [{ type: 'thug', at: 'mid', n: 3 }, { type: 'soldier', at: 'far' }] } }); await h.until(() => h.result, 60); return [h.g.time, h.g.stats.score, ...h.p.pos]; };
  assert.deepEqual(await run(), await run());
});
