// Player cover: entering, protection, peeking, leaving and chaining.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, open } from './harness.mjs';
import { TUNE } from '../../../games/the-matrix/combat/tuning.js';
import { findCover, shields, takeCover } from '../../../games/the-matrix/combat/cover.js';
import { fireAt, updateBullets } from '../../../games/the-matrix/combat/guns.js';

const K = TUNE.cover;
const LOW = { colliders: [{ box: [0, 0.55, 1.5, 4, 1.1, 0.5] }] };
const TALL = { colliders: [{ box: [0, 1.5, 1.5, 2, 3, 0.6] }] };

async function scene(set = LOW, o = {}) {
  const h = await setup({ set, fight: open({ weapon: 'rifle' }), ...o });
  h.e = h.dummy({ type: 'soldier', at: o.foeAt || [0, 0, 12], hp: 2000 });
  h.g.cam.yaw = 0;
  return h;
}
async function volley(h, n = 10) { for (let i = 0; i < n; i++) { fireAt(h.c, h.e, h.p, { hit: true }); await h.run(0.1); } await h.run(0.5); }

test('crouch near low cover takes it; away from cover it is a plain crouch', async () => {
  let h = await scene();
  await h.tap('crouch', 0.5);
  assert.ok(h.p.f.shelter?.low); assert.ok(h.p.crouch); assert.equal(h.p.base, 'cover_idle');
  assert.ok(Math.abs(h.p.pos[2] - (1.25 - K.gapM)) < 0.05);
  assert.equal(h.c.counts.cover, 1); assert.ok(h.c.hud.cover);
  await h.tap('crouch', 0.1); assert.equal(h.p.f.shelter, null); assert.ok(!h.p.crouch);
  h = await scene({}); await h.tap('crouch', 0.1); assert.ok(!h.p.f.shelter); assert.ok(h.p.crouch);
});

test('cover is offered only inside its reach and only in a fight', async () => {
  const h = await scene();
  h.p.place([0, 0, 1.25 - K.gapM - K.reachM + 0.1]); assert.ok(findCover(h.c, h.p));
  h.p.place([0, 0, 1.25 - K.gapM - K.reachM - 0.1]); assert.equal(findCover(h.c, h.p), null);
  const calm = await setup({ set: LOW, hero: { weapon: 'rifle' } });
  await calm.tap('crouch', 0.1); assert.ok(!calm.p.f.shelter); assert.ok(calm.p.crouch);
});

test('ducked behind cover, rounds from the far side are stopped; flanking fire is not', async () => {
  let h = await scene(); await h.tap('interact', 0.5);
  assert.ok(shields(h.p, h.e.pos));
  await volley(h); assert.equal(h.p.hp, 100); assert.ok(h.c.counts.sheltered > 5);
  h = await scene(LOW, { foeAt: [6, 0, -8] }); await h.tap('crouch', 0.5);
  assert.ok(!shields(h.p, h.e.pos));
  await volley(h, 4); assert.ok(h.p.hp < 100);
});

test('ducking under a round already in flight saves the hero at any step length', async () => {
  const h = await scene(); await h.tap('crouch', 0.5);
  for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 20]) for (let z = 4; z < 10; z += 0.37) {
    h.c.fireBullet([0, 1.6, z], [h.p.pos[0], 1.2, h.p.pos[2]], { speed: TUNE.gun.foeBulletMps, hostile: true, src: h.e, team: 'foe', dmg: 5, weapon: 'rifle', live: true, target: h.p, aimed: true });
    for (let i = 0; i < 40 && h.c.bullets.length; i++) updateBullets(h.c, dt);
    assert.equal(h.p.hp, 100, `hit from ${z} at ${dt}`);
  }
});

test('firing rises over low cover, lands hits, then ducks again', async () => {
  const h = await scene(); await h.tap('crouch', 0.5);
  await h.tap('attack', 0.15);
  assert.ok(h.p.f.shelter.peek); assert.ok(!h.p.crouch); assert.equal(h.of('shot').length, 1, 'the press that raised the gun still fires');
  assert.ok(h.e.hp < 2000);
  await h.run(K.peekHoldSec - 0.3); assert.ok(h.p.f.shelter.peek);
  await h.run(0.4); assert.ok(!h.p.f.shelter.peek); assert.ok(h.p.crouch);
  h.p.f.ammo = 5; await h.tap('reload');
  assert.ok(Math.abs(h.p.f.reloadDur - 1.7 * K.reloadMul) < 1e-6);
});

test('tall cover: lean out past the corner to fire', async () => {
  const h = await scene(TALL, { foeAt: [1.5, 0, 12] });
  h.p.place([0.6, 0, 0.3]); await h.tap('crouch', 0.5);
  assert.ok(h.p.f.shelter && !h.p.f.shelter.low); assert.ok(!h.p.crouch);
  const x0 = h.p.pos[0];
  await volley(h, 4); assert.equal(h.p.hp, 100);
  h.g.input.press('attack'); await h.run(0.6); h.g.input.release('attack');
  assert.ok(h.p.pos[0] > 1.2, `leaned out to ${h.p.pos[0]}`); assert.ok(h.e.hp < 2000);
  await h.run(K.peekHoldSec + 0.4); assert.ok(Math.abs(h.p.pos[0] - x0) < 0.05);
});

test('moving along cover shuffles, pulling away leaves, jump vaults', async () => {
  let h = await scene(); await h.tap('crouch', 0.5);
  h.g.setMove(1, 0); await h.run(0.4); h.g.setMove(0, 0);
  assert.ok(h.p.f.shelter); assert.ok(h.p.pos[0] > 0.6);
  h.g.setMove(0, -1); await h.run(K.leaveSec * 0.5); assert.ok(h.p.f.shelter, 'a brief tug does not leave');
  await h.run(0.2); assert.ok(!h.p.f.shelter);
  h = await scene(); await h.tap('crouch', 0.5); await h.tap('jump', 1);
  assert.equal(h.of('vault').length, 1); assert.ok(h.p.pos[2] > 1.75); assert.ok(!h.p.f.shelter);
});

test('a slide into cover and a dodge out of it chain', async () => {
  const h = await scene(LOW, { at: [0, 0, -5, 0] });
  h.g.setMove(0, 1); h.g.input.press('sprint'); await h.until(() => h.p.pos[2] > -3.2, 2);
  await h.tap('crouch'); h.g.input.release('sprint'); h.g.setMove(0, 0);
  assert.equal(h.p.f.state, 'slide');
  await h.run(1.2); assert.ok(h.p.f.shelter);
  h.g.setMove(1, 0); await h.tap('dodge'); assert.equal(h.p.f.state, 'dodge'); assert.ok(!h.p.f.shelter);
});

test('touch players take cover with dodge', async () => {
  const h = await scene(); h.g.input.device = 'touch';
  await h.run(0.2); assert.ok(h.c.hud.prompts.some(q => q.kind === 'cover' && q.action === 'dodge'));
  h.g.setMove(0, 1); await h.tap('dodge'); h.g.setMove(0, 0); await h.run(0.4);
  assert.ok(h.p.f.shelter);
});

test('pillars work as cover and destroyed cover releases the hero', async () => {
  let h = await scene({ colliders: [{ cyl: [0, 0, 1.5, 0.6, 4] }] });
  await h.tap('crouch', 0.5); assert.ok(h.p.f.shelter?.round);
  await volley(h, 4); assert.equal(h.p.hp, 100);
  h.g.setMove(1, 0); await h.run(0.3); assert.ok(h.p.pos[0] > 0.3);
  h = await scene({ props: { crate: { pos: [0, 0, 1.5], size: [2, 1.1, 1], solid: true, breakable: true, hp: 50 } } });
  takeCover(h.c, h.p, findCover(h.c, h.p)); await h.run(0.5); assert.ok(h.p.f.shelter);
  h.c.breakProp(h.g.prop('crate')); await h.run(0.1); assert.ok(!h.p.f.shelter);
});

test('gunners keep fighting a hero in cover and flank one who camps', async () => {
  const h = await setup({ set: LOW, fight: open({ weapon: 'rifle' }) });
  h.p.invulnerable = true;
  for (let i = 0; i < 3; i++) h.foe({ type: 'swat', at: [i * 2 - 2, 0, 12] });
  await h.tap('crouch', 0.5);
  await h.run(14);
  assert.ok(h.of('shot').length > 0);
  assert.ok(h.c.enemies.some(e => Math.abs(e.pos[0]) > 5 || e.pos[2] < 3), 'someone came around');
});
