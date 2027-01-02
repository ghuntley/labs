// Duel spacing, ragdolls, clashes, firefights, gamepad handling and balance rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';
import { play } from './players.mjs';
import { CLIPS } from '../../../games/the-matrix/core/vocab.js';
import { TUNE, MOVES, STYLES } from '../../../games/the-matrix/combat/tuning.js';
import * as ML from '../../../games/the-matrix/combat/melee.js';
import { clearance } from '../../../games/the-matrix/combat/ring.js';
import { fireAt } from '../../../games/the-matrix/combat/guns.js';
import { beginAttack } from '../../../games/the-matrix/combat/ai.js';

const ROOM = { colliders: [[0, 7, 14, 0.5], [0, -7, 14, 0.5], [7, 0, 0.5, 14], [-7, 0, 0.5, 14]].map(([x, z, sx, sz]) => ({ box: [x, 2, z, sx, 4, sz] })) };

async function press(ring) {
  const h = await setup({ set: ROOM, at: [0, 0, 2, 0], fight: { foes: [{ type: 'master', at: [0, 0, 4], hp: 1e5, phases: false }], playerFloor: 0.5, duel: true, ring } });
  const e = h.c.enc.list[0]; let near = 0, n = 0;
  await h.run(20, i => {
    const dx = e.pos[0] - h.p.pos[0], dz = e.pos[2] - h.p.pos[2], l = Math.hypot(dx, dz) || 1;
    h.g.setMove(dx / l * 0.5, dz / l * 0.5); if (i % 15 === 0) h.g.input.tap(i % 60 === 0 ? 'heavy' : 'attack');
    if (i % 10 === 0) { n++; if (Math.min(clearance(h.g, ...e.pos), clearance(h.g, ...h.p.pos)) < 1.5) near++; }
  });
  return near / n;
}

test('sustained pressure no longer pins a duel against the wall', async () => {
  const off = await press(false), on = await press(undefined);
  assert.ok(on < 0.15 && on <= off, `near walls ${on} vs ${off}`);
});

test('a ring can be placed by hand and stays idle in the open', async () => {
  let h = await setup({ fight: { foes: [{ type: 'master', at: 'mid', hp: 1e5 }], duel: true } });
  await h.run(0.5); assert.ok(h.c.ring && !h.c.ring.on);
  h = await setup({ fight: { foes: [{ type: 'master', at: 'mid', hp: 1e5 }], duel: true, ring: { at: [0, 0, 2], r: 3 } } });
  await h.run(0.5); assert.ok(h.c.ring.on); assert.deepEqual(h.c.ring.home, [0, 0, 2]); assert.equal(h.c.ring.r, 3);
  h = await setup({ fight: { foes: [{ type: 'master', at: 'mid', hp: 1e5 }], duel: true, ring: [-5, -5, 5, 8] } });
  await h.run(0.5); assert.ok(h.c.ring.on); assert.ok(h.c.ring.at(4.9, 0) < 0.5);
});

async function physical(o = {}) {
  const h = await setup({ fight: open(o.fight), set: o.set });
  h.g.env.clips = { ...CLIPS, ...h.g.env.clips, jab: { ...CLIPS.jab, limb: 'handR' } };
  return h;
}
const slay = (h, d = {}, move = 'kick_side') => { const e = h.dummy({ hp: 5, ...d }); ML.strike(h.c, h.p, e, MOVES[move], {}); return e; };

test('violent kills hand the body to physics', async () => {
  const h = await physical();
  const e = slay(h); assert.ok(e.ragdoll); assert.ok(e.ragdoll.impulse[2] > 3);
  await h.run(0.8); assert.ok(e.ragdoll.t > 0.1);
  assert.ok(!slay(h, {}, 'jab').ragdoll, 'a light kill keeps its authored fall');
  e.anim('get_up'); await h.run(0.05); assert.equal(e.ragdoll, null, 'a script takes the body back');
});

test('scripted, protected and surplus bodies keep their authored fall', async () => {
  let h = await physical();
  assert.ok(!slay(h, { id: 'named' }).ragdoll); assert.ok(!slay(h, { ragdoll: false }).ragdoll); assert.ok(!slay(h, { boss: true }).ragdoll);
  assert.ok(slay(h, { id: 'named2', ragdoll: true }).ragdoll);
  const many = Array.from({ length: 8 }, () => slay(h));
  assert.ok(many.filter(e => e.ragdoll).length < TUNE.ragdoll.maxActive);
  h.c.revive(many[0]); assert.equal(many[0].ragdoll, null);
  h = await physical({ fight: { nonlethal: true } }); assert.ok(!slay(h).ragdoll);
  h = await physical({ fight: { ragdoll: false } }); assert.ok(!slay(h).ragdoll);
  h = await physical({ set: { floor: null, colliders: [{ box: [0, -1, -3, 10, 2, 10] }] } }); assert.ok(!slay(h).ragdoll, 'not off a ledge');
});

test('a kill confirmed from outside still throws the body', async () => {
  const h = await physical(); const e = h.dummy({ hp: 5, floor: 0.01, id: 'w1', ragdoll: true });
  ML.strike(h.c, h.p, e, MOVES.kick_side, {}); assert.ok(e.alive);
  e.hpFloor = 0; e.hp = 0; h.c.kill(e, h.p); assert.ok(e.ragdoll);
});

test('Smith springs back for a mid-air clash, which can be met', async () => {
  let h = await setup({ fight: { foes: [{ type: 'boss_smith', at: [0, 0, 2], hp: 1e5 }], duel: true } }); h.p.invulnerable = true;
  assert.ok(await h.until(() => h.of('telegraph').some(t => t.move === 'clash'), TUNE.ai.clashFirstSec + 8));
  h = await setup({ fight: open() }); const e = h.foe({ type: 'boss_smith', at: [0, 0, 6], hp: 1000 });
  e.f.target = h.p; beginAttack(h.c, e, h.p, 'clash'); await h.run(0.1);
  assert.ok(h.c.hud.prompts.some(q => q.kind === 'clash'));
  await h.tap('attack', 0.2); assert.ok(h.p.pos[1] > 0.2, 'airborne');
  await h.run(2.5);
  assert.equal(h.c.counts.clash, 1); assert.ok(e.hp < 1000); assert.equal(h.p.hp, 100); assert.ok(h.p.grounded && h.p.pos[1] < 0.05);
});

test('against the One a boss keeps swinging and is turned aside', async () => {
  const h = await setup({ kit: ['melee', 'block', 'dodge', 'counter', 'onehand'], fight: { foes: [{ type: 'boss_smith', at: [0, 0, 3], hp: 5000, floor: 0.05, phases: false }], duel: true, until: () => false } });
  await h.run(12, i => { if (i % 20 === 0) h.g.input.tap('attack'); });
  assert.ok(h.of('telegraph').length >= 2); assert.ok(h.of('knockdown').length <= 4); assert.equal(h.p.hp, 100);
});

test('a cold heavy is weaker than one at the end of a string', async () => {
  const hit = async lights => {
    const h = await setup({ fight: open() }); const e = h.dummy({ hp: 1e4, at: [0, 0, 1.1] });
    const go = async k => { await h.tap(k); const mv = h.p.f.mv; await h.until(() => { e.pos = [0, 0, 1.1]; e.vel = [0, 0, 0]; e.grounded = true; e.f.state = 'idle'; h.p.pos = [0, 0, 0]; return h.p.f.mv !== mv || mv.t >= mv.cancel; }, 3); return mv; };
    for (let i = 0; i < lights; i++) await go('attack');
    return go('heavy');
  };
  const cold = await hit(0), warm = await hit(3), full = await hit(4);
  assert.ok(cold.power < 1 && warm.power > 1);
  assert.equal(full.id, STYLES.neo.heavy[4], 'the final ender is reachable');
});

test('a throw pressed during a strike waits for its turn', async () => {
  const h = await setup({ fight: open() }); h.dummy();
  await h.tap('attack', 0.05); await h.tap('interact', 1.5); assert.equal(h.c.counts.throw, 1);
});

test('aimed fire leads a strafing hero', async () => {
  const h = await setup({ fight: open() }); const e = h.dummy({ type: 'soldier', at: [0, 0, 14] });
  h.p.hp = h.p.maxHp = 1000; h.g.setMove(1, 0); await h.run(0.4);
  for (let i = 0; i < 6; i++) { fireAt(h.c, e, h.p, { hit: true }); await h.run(0.15); }
  await h.run(0.5); assert.ok(h.p.hp < 1000);
});

test('gamepad: special doubles as bullet time while armed, and sprint latches', async () => {
  const h = await setup({ fight: open({ weapon: 'rifle' }) }); h.g.input.device = 'pad'; h.g.input.namer = a => a;
  h.dummy({ type: 'cop', at: [0, 0, 2.5] }); h.c.focus = 1; await h.run(0.3);
  assert.equal(h.g.input.label('focus'), 'special'); assert.equal(h.c.key('focus'), 'D-Up');
  h.c.hintOnce('probe', 'press {focus}'); assert.equal(h.g.ui.hint, 'press special');
  assert.ok(!h.c.hud.prompts.some(q => q.action === 'special'), 'no prompt for a move the button will not do');
  await h.tap('special', 0.1); assert.ok(h.c.focusing); await h.tap('special', 0.1); assert.ok(!h.c.focusing);
  h.c.equip(h.p, 'fists'); await h.run(0.1); assert.equal(h.g.input.label('focus'), 'focus');
  h.g.setMove(1, 0); await h.run(0.1); await h.tap('sprint', 0.5); assert.ok(h.p.f.sprinting);
  h.g.setMove(0, 0); await h.run(0.1); h.g.setMove(1, 0); await h.run(0.2); assert.ok(!h.p.f.sprinting);
});

test('a hint given just before a fight stays up, and names the right pad buttons', async () => {
  const h = await setup({ run: g => { g.hint('{attack} to fire. {focus} slows time.', 5); g.fight(open({ text: 'Hold', weapon: 'rifle', waves: [{ text: 'First', foes: [] }] })); } });
  h.g.input.device = 'pad'; h.g.input.namer = a => `<${a}>`; await h.run(0.5);
  assert.equal(h.g.ui.objective, 'First'); assert.equal(h.g.ui.hint, '<focus> to fire. <special> slows time.');
  h.c.equip(h.p, 'fists'); await h.run(0.1); assert.equal(h.g.ui.hint, '{attack} to fire. {focus} slows time.');
  h.c.enc.end(); await h.run(0.1); assert.equal(h.g.ui.hint, '', 'it ends with the fight');
  h.g.hint('An older hint', 8); await h.run(TUNE.flow.hintCarrySec + 0.5);
  h.g.fight(open({ text: 'Next' })); await h.run(0.1); assert.equal(h.g.ui.hint, '');
});

test('simulated players finish a fight and skill shows', async () => {
  const ch = { id: 'sim', lines: {}, beats: [{ id: 'b', set: 'construct', async run(g) { g.hero('neo', [0, 0, 0, 0], { kit: 'hero' }); await g.fight({ foes: [{ type: 'sparring', at: [0, 0, 4], hp: 300 }] }); } }] };
  const took = {};
  for (const who of ['expert', 'novice']) { took[who] = 0; for (const seed of [1, 2, 3]) { const r = await play(ch, who, { seed, limit: 120, story: true }); assert.equal(r.fights.length, 1); took[who] += r.fights[0].taken; } }
  assert.ok(took.expert < took.novice, JSON.stringify(took));
});

test('striking at a foe behind low cover vaults over it and lands the blow', async () => {
  const set = { colliders: [{ box: [0, 0.35, 0.8, 4, 0.7, 0.7] }] };
  for (const [k, z] of [['attack', 2.8], ['heavy', 3.4], ['attack', 2.1]]) {
    const h = await setup({ set, fight: open({ duel: false }) }), e = h.dummy({ at: [0, 0, z] });
    await h.tap(k); assert.equal(h.of('vault').length, 1);
    assert.ok(await h.until(() => e.hp < 500, 2), `${k} at ${z}`); assert.ok(h.p.pos[2] > 1.15);
  }
  // a finisher too
  const h = await setup({ set, fight: open({ duel: false }) }), e = h.dummy({ at: [0, 0, 2.8] }); e.hp = 50;
  await h.tap('special'); assert.ok(await h.until(() => !e.alive, 4));
  // nothing in the way, no vault
  const o = await setup({ fight: open({ duel: false }) }); o.dummy({ at: [0, 0, 3] }); await o.tap('attack', 0.5); assert.equal(o.of('vault').length, 0);
});

test('the last kill slows time only when it ends the fight', async () => {
  const slowed = h => !!h.c.slowmo;
  let h = await setup({ fight: { foes: [{ type: 'thug', at: [0, 0, 5] }] } });
  h.c.kill(h.c.enemies[0], h.p, { kind: 'bullet' }); assert.ok(slowed(h));
  h = await setup({ fight: { foes: [{ type: 'thug', at: [0, 0, 5] }, { type: 'thug', at: [0, 0, 8], after: 5 }] } });
  h.c.kill(h.c.enemies[0], h.p, { kind: 'bullet' }); assert.ok(!slowed(h), 'more are coming');
  h = await setup({ fight: open({ foes: [{ type: 'thug', at: [0, 0, 5] }] }) });
  h.c.kill(h.c.enemies[0], h.p, { kind: 'bullet' }); await h.run(0.1); assert.ok(!slowed(h), 'the fight goes on');
  h = await setup({ fight: { foes: [{ type: 'thug', at: [0, 0, 5] }], until: (g, e) => !e.alive().length } });
  h.c.kill(h.c.enemies[0], h.p, { kind: 'bullet' }); await h.run(0.1); assert.ok(slowed(h));
});

test('allies leave a foe in the middle of a finisher alone', async () => {
  const h = await setup({ fight: open({ alliesKill: true, allies: [{ type: 'ally', at: [1.2, 0, 1.4] }] }) });
  const e = h.dummy({ at: [0, 0, 1.2], hp: 100 }), al = h.c.fighters.find(x => x.team === 'hero' && x !== h.p); e.hp = 10;
  beginAttack(h.c, al, e, 'kick_high'); ML.startFinisher(h.c, h.p, e, 'finisher_c');
  assert.ok(await h.until(() => !e.alive, 4)); assert.equal(h.of('kill')[0].src, h.p);
});
