// The hooks the multiplayer layer relies on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';

const ext = (o = {}) => ({ external: true, foes: [], until: () => false, noFail: true, ...o });

test('external encounter stays open and collects spawned foes in order', async () => {
  const h = await setup({ fight: { external: true, foes: [], noFail: true } });
  await h.run(0.5);
  assert.ok(h.c.enc, 'still open with no foes');
  assert.equal(h.c.enc.wave, 0);
  const a = h.c.spawnFoe({ type: 'thug', at: [0, 0, 5] }, 0), b = h.c.spawnFoe({ type: 'thug', at: [2, 0, 5] }, 1);
  assert.deepEqual(h.c.enc.list, [a, b]);
  h.c.kill(a, h.p); h.c.kill(b, h.p); await h.run(0.3);
  assert.ok(h.c.enc); assert.deepEqual(h.c.enc.list, [a, b], 'order is stable after deaths');
});

test('enc.list keeps wave order', async () => {
  const h = await setup({ fight: { waves: [{ foes: [{ type: 'thug', id: 'x', at: 'mid' }, { type: 'cop', id: 'y', at: 'far' }] }] } });
  assert.deepEqual(h.c.enc.list.map(a => a.id), ['x', 'y']);
  h.c.kill(h.g.actor('x'), h.p); h.c.kill(h.g.actor('y'), h.p); await h.run(0.1);
  assert.equal(h.c.enc, null); assert.equal(h.result, 'done');
});

test('hit reports health actually removed; kill carries target and src', async () => {
  const h = await setup({ fight: open() });
  const e = h.dummy({ hp: 30 });
  h.c.damage(e, 100, h.p);
  const hit = h.of('hit')[0], kill = h.of('kill')[0];
  assert.equal(hit.target, e); assert.equal(hit.src, h.p); assert.equal(hit.dmg, 30);
  assert.equal(kill.target, e); assert.equal(kill.src, h.p);
});

test('remote damage is exact and echoed', async () => {
  const h = await setup({ fight: open(), difficulty: 2 });
  h.c.boost = { dmg: 3, taken: 3 };
  h.p.f.inv = 5; h.p.invulnerable = true;
  h.c.damage(h.p, 17, null, { remote: true });
  assert.equal(h.p.hp, 83);
  const e = h.of('hit').at(-1); assert.equal(e.remote, true); assert.equal(e.dmg, 17);
  const f = h.dummy({ hp: 100 });
  h.c.damage(f, 10, h.p, { remote: true }); assert.equal(f.hp, 90);
});

test('damage at hpFloor still emits hit with nominal damage', async () => {
  const h = await setup({ fight: open() });
  const e = h.dummy({ hp: 100, floor: 0.5 });
  h.c.damage(e, 80, h.p); assert.equal(e.hp, 50); assert.equal(h.of('hit').at(-1).dmg, 50);
  const n = h.of('hit').length;
  h.c.damage(e, 12, h.p);
  assert.equal(h.of('hit').length, n + 1); assert.equal(h.of('hit').at(-1).dmg, 12); assert.equal(e.hp, 50);
  h.c.damage(e, 9, h.p, { remote: true }); assert.equal(h.of('hit').at(-1).dmg, 9);
});

test('puppets never act on their own but can be hit', async () => {
  const h = await setup({ fight: ext() });
  const e = h.c.spawnFoe({ type: 'agent', at: [0, 0, 1.2], puppet: true, hp: 100 }, 0);
  e.pos = [0.2, 0, 1.2]; e.yaw = 1; e.speed = 2; e.moveDir = [1, 0, 0]; e.anim('jab');
  await h.run(0.1);
  assert.deepEqual(e.pos, [0.2, 0, 1.2]); assert.equal(e.yaw, 1); assert.equal(e.speed, 2); assert.equal(e.act.clip, 'jab');
  await h.run(3);
  assert.equal(h.of('telegraph').length, 0); assert.equal(h.p.hp, 100);
  await h.tap('attack', 0.5);
  assert.ok(e.hp < 100, 'player strikes land on puppets');
  assert.deepEqual(e.pos, [0.2, 0, 1.2]);
  h.c.damage(e, 5, h.p); assert.ok(h.of('hit').length >= 2);
});

test('noFail downs the player and revive restores them', async () => {
  const h = await setup({ fight: ext() });
  h.c.damage(h.p, 500, null);
  assert.equal(h.p.alive, false); assert.equal(h.g.state, 'play'); assert.equal(h.of('kill')[0].target, h.p);
  await h.run(0.5);
  h.c.revive(h.p, 0.5);
  assert.equal(h.p.alive, true); assert.equal(h.p.hp, 50);
  await h.run(1); h.g.input.my = 1; await h.run(0.5);
  assert.ok(h.p.pos[2] > 0.5, 'can move again');
  const e = h.dummy(); h.c.kill(e, h.p); h.c.revive(e); assert.equal(e.alive, true); assert.equal(e.hp, e.maxHp);
});

test('boost scales damage dealt and taken; focus is writable; heal works', async () => {
  const h = await setup({ fight: open() });
  const e = h.dummy({ hp: 1000 });
  h.c.boost = { dmg: 2, taken: 0.5 };
  h.c.damage(e, 10, h.p); assert.equal(e.hp, 980);
  h.c.damage(h.p, 20, e); assert.equal(h.p.hp, 90);
  h.c.heal(5); assert.equal(h.p.hp, 95); h.c.heal(); assert.equal(h.p.hp, 100);
  h.c.focus = 0.25; assert.equal(h.c.focus, 0.25);
  h.g.combat.reset(); assert.equal(h.c.boost.dmg, 2, 'boost survives a reset');
});

test('noSlow keeps global time at 1', async () => {
  const h = await setup({ auto: true, run: g => { g.combat.noSlow = true; g.combat.focus = 1; }, fight: { foes: [{ type: 'agent', at: 'mid' }, { type: 'thug', at: 'mid', n: 3 }] } });
  h.g.input.tap('focus');
  let min = 1;
  await h.until(() => { min = Math.min(min, h.g.scale, h.g.scaleTarget); return h.result; }, 90);
  assert.equal(h.result, 'done'); assert.equal(min, 1);
});

test('fighters removed from outside are dropped cleanly', async () => {
  const h = await setup({ auto: true, fight: ext({ weapon: 'pistol' }) });
  const L = [0, 1, 2, 3].map(i => h.c.spawnFoe({ type: i % 2 ? 'soldier' : 'master', at: [i - 1.5, 0, 3], boss: i === 0 }, i));
  h.c.lockOn(L[0]);
  await h.run(1.5);
  for (const e of L) { e.hp = 20; await h.run(0.2); e.alive = false; e.remove(); await h.run(0.2); assert.ok(!h.c.fighters.includes(e)); assert.notEqual(h.p.f.lock, e); assert.notEqual(h.p.f.target, e); }
  const z = h.c.spawnFoe({ type: 'thug', at: 'near' }); h.c.lockOn(z); z.remove(); await h.run(0.5);
  assert.equal(h.p.f.lock, null); assert.equal(h.c.enemies.length, 0); assert.equal(h.g.ui.boss, null);
});

test('extra heroes, remote snapshots, indexed damage and attack events', async () => {
  const h = await setup({ fight: { foes: [{ type: 'thug', at: [3, 0, 1.2], hp: 400 }, { type: 'thug', at: [-6, 0, 8], hp: 400 }] } });
  for (const e of h.c.enc.list) { e.f.t = 1e9; e.f.anchored = true; }
  const two = h.c.addHero({ id: 'p2', cast: 'trinity', at: [3, 0, 0, 0] });
  h.c.record = true;
  h.c.heroInput(two, { hit: ['attack'], yaw: 0 }); await h.run(0.6);
  assert.ok(h.c.enc.list[0].hp < 400, 'second hero lands a hit');
  const evs = h.c.drainEvents(); assert.equal(evs[0][1], 'p2'); assert.equal(evs[0][3], 0);
  assert.equal(h.c.remoteDamage(1, 50, 'p2'), 50); assert.equal(h.c.enc.list[1].hp, 350);
  const r = h.c.addRemote({ id: 'r1', cast: 'morpheus', at: [0, 0, -3] });
  const snap = h.c.pack(two); h.c.unpack(r, { ...snap, a: ['cross', 0, 1, 99, 0] }); await h.run(0.1);
  assert.equal(r.act?.clip, 'cross');
  h.c.playAttack(r, evs[0]); assert.ok(r.act);
  assert.equal(JSON.parse(JSON.stringify(h.c.snapshot())).f.length, 2);
});

test('actor.invulnerable protects the player from every kind of harm', async () => {
  const h = await setup({ fight: { foes: [{ type: 'master', at: 'near', heavies: ['grab'], heavyChance: 1 }, { type: 'heavy', at: [3, 0, 4] }, { type: 'chaser', at: [-3, 0, 4], catchKills: true }] } });
  h.p.invulnerable = true;
  assert.equal(h.c.damage(h.p, 50, h.c.enc.list[0]), 0);
  h.c.explode(h.p);
  await h.run(8);
  assert.ok(h.of('telegraph').length > 0);
  assert.equal(h.p.hp, 100); assert.ok(h.p.alive); assert.equal(h.of('grabbed').length, 0);
  assert.equal(h.of('hit').filter(e => e.target === h.p).length, 0);
});

test('live duel: countering a puppet mid-swing lands a counter', async () => {
  const h = await setup({ kit: ['melee', 'block', 'dodge', 'counter', 'sprint'], fight: ext({ arena: true, pvp: true }) });
  h.c.noSlow = true;
  const e = h.c.spawnFoe({ type: 'sparring', puppet: true, at: [0, 0, 1.4, Math.PI], hp: 1000, team: 'foe' }, 0); e.hpFloor = 1;
  e.anim('cross'); await h.tap('counter', 0.6);
  assert.equal(h.of('counter').length, 1); assert.ok(e.hp < 1000);
});
