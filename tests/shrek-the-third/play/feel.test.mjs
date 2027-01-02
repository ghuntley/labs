import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush } from '../../../games/shrek-the-third/core/game.js';
import { makeEnv, autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { SETS } from '../../../games/shrek-the-third/core/registry.js';
import { TUNE, KIT, FOE, KIT_OF } from '../../../games/shrek-the-third/play/tuning.js';
import { FOES, KITS, GAMES } from '../../../games/shrek-the-third/core/vocab.js';
import { GAMES as IMPL } from '../../../games/shrek-the-third/play/games.js';

const ledge = { id: 'ledge', look: 'day', floor: null, bounds: [-50, -50, -50, 50, 50, 50], killY: -40, colliders: [{ min: [-10, -1, -10], max: [10, 0, 2] }], marks: { start: [0, 0, 0, 0] } };
async function world(run, o = {}) {
  const g = new Game(makeEnv({ sets: { ...SETS, ledge } }), { headless: true, quiet: true, ...o });
  await g.start({ id: 't', beats: [{ id: 'b', set: o.set || 'meadow', run: async g => { await run(g); await g.until(() => false); } }] });
  return g;
}
const adv = (g, s) => g.advance(Math.round(s * 60));

test('every advertised kit, foe and game exists', () => {
  for (const k of KITS) assert.ok(KIT[k], k); for (const f of FOES) assert.ok(FOE[f], f); for (const k of GAMES) assert.ok(IMPL[k], k);
});
test('movement answers on the next step', async () => {
  const g = await world(g => { g.hero('fiona', 'center'); }); g.input.my = 1; await g.advance(1); assert.ok(g.player.speed > 0);
  await adv(g, 0.2); assert.ok(g.player.speed > TUNE.jogMps * 0.9);
});
test('jump height follows tuning and a short tap jumps lower', async () => {
  const peak = async hold => { const g = await world(g => { g.hero('fiona', 'center', { kit: 'brawler' }); }); await adv(g, 0.1); g.input.press('jump'); let top = 0; for (let i = 0; i < 90; i++) { if (i === hold) g.input.release('jump'); await g.advance(1); top = Math.max(top, g.player.pos[1]); } assert.ok(g.player.grounded); return top; };
  const full = await peak(80), tap = await peak(3);
  assert.ok(Math.abs(full - TUNE.jumpHeightM * (0.55 + 1.95 * 0.25)) < 0.3, 'peak ' + full); assert.ok(tap < full * 0.7);
});
test('coyote time forgives a late jump only inside its window', async () => {
  const tryAt = async late => { const g = await world(g => { g.hero('fiona', 'start', { kit: 'brawler', noFall: true }); }, { set: 'ledge' }); g.input.my = 1; while (g.player.grounded) await g.advance(1); await adv(g, late); g.input.press('jump'); await g.advance(1); return g.player.vel[1] > 0; };
  assert.equal(await tryAt(0.05), true); assert.equal(await tryAt(0.25), false);
});
test('a jump pressed just before landing is buffered', async () => {
  const g = await world(g => { g.hero('fiona', 'center', { kit: 'brawler' }); }); const p = g.player;
  p.pos[1] = 0.3; p.grounded = false; p.vel[1] = -5; p.f.coyote = 0; p.f.jumps = 1; g.input.press('jump'); await adv(g, 0.15); assert.ok(p.vel[1] > 0);
});
test('mercy invincibility and the last sliver', async () => {
  const g = await world(g => { g.hero('shrek', 'center', { kit: 'ogre' }); }); const p = g.player, P = g.play;
  assert.ok(P.damage(p, 10, null) > 0); assert.equal(P.damage(p, 10, null), 0); await adv(g, TUNE.mercyInvSec + 0.1);
  P.damage(p, 9999, null); assert.ok(p.alive && p.hp >= 1);
});
test('foes telegraph before they strike', async () => {
  const g = await world(g => { g.hero('shrek', 'center', { kit: 'ogre' }); g.brawl({ foes: [{ type: 'pirate', at: [0, 0, 3] }] }); });
  let warn = null, hit = null; g.tap = e => { if (e.type === 'telegraph') warn ??= e.t; if (e.type === 'hit' && e.target === g.player) hit ??= e.t; };
  for (let i = 0; i < 600 && hit === null; i++) await g.advance(1);
  assert.ok(warn !== null && hit - warn > 0.35, `${warn} ${hit}`);
});
test('attack tokens limit simultaneous attackers', async () => {
  const g = await world(g => { g.hero('shrek', 'center', { kit: 'ogre' }); g.brawl({ foes: [{ type: 'pirate', at: [0, 0, 5], n: 6 }], noFail: true }); });
  let most = 0; for (let i = 0; i < 400; i++) { await g.advance(1); most = Math.max(most, g.play.tokens(false)); } assert.ok(most >= 1 && most <= TUNE.diffTokens[1]);
});
test('grab and throw hurts the thrown foe', async () => {
  const g = await world(g => { g.hero('shrek', 'center', { kit: 'ogre' }); g.brawl({ foes: [{ type: 'pirate', at: [0, 0, 2], passive: true }] }); });
  const f = g.play.enemies[0]; g.input.tap('grab'); await adv(g, 0.3); assert.equal(g.player.f.state, 'carry'); g.input.tap('attack'); await adv(g, 1.5); assert.ok(f.hp < f.maxHp);
});
test('every kit can win and every special fires', async () => {
  for (const k of Object.keys(KIT)) {
    if (!KIT[k].moves) continue; const who = Object.keys(KIT_OF).find(c => KIT_OF[c] === k) || 'wolf';
    const g = await world(g => { g.hero(who, 'center', { kit: k }); g.brawl({ foes: [{ type: 'guard', at: [0, 0, 4], passive: true, hp: 500 }] }); });
    g.input.tap('special'); await adv(g, 2.5); const f = g.play.enemies[0]; assert.ok(f.hp < 500, k + ' special'); assert.equal(g.player.f.state, 'idle', k);
  }
});
test('bosses and scripted endings resolve', async () => {
  const ch = spec => ({ id: 't', beats: [{ id: 'b', set: 'meadow', async run(g) { g.hero('fiona', 'center'); g.spawn('donkey', [2, 0, 0]); await g.brawl(spec); } }] });
  for (const spec of [{ foes: [{ type: 'boss_lancelot', at: 'c' }], allies: ['donkey'] }, { foes: [{ type: 'boss_hook', at: 'c', floor: 0.5 }], until: (g, e) => e.list[0].hp <= e.list[0].maxHp * 0.5 }, { foes: [{ type: 'pirate', at: 'c', n: 12 }] }])
    for (const quick of [false, true]) { const r = await autoplay(ch(spec), { quick, limit: 200 }); assert.equal(r.state, 'done', JSON.stringify(r.stuck) + (r.error?.stack || '')); }
});
test('fast moves stop at thin walls', async () => {
  const g = await world(g => { g.hero('fiona', [0, 0, 0, 0], { kit: 'fiona' }); g.world.add({ min: [-8, 0, 2], max: [8, 5, 2.2] }); g.brawl({ foes: [{ type: 'guard', at: [0, 0, 1.6], passive: true, hp: 500 }] }); });
  const p = g.player; await adv(g, 0.2);
  p.f.kv = [0, 120]; await adv(g, 0.1); assert.ok(p.pos[2] < 2, 'knockback ' + p.pos[2]);
  p.place([0, 0, 0.5, 0]); g.play.enemies[0].place([0, 0, 1.6]);
  g.input.tap('special'); await adv(g, 2.5); assert.ok(p.pos[2] < 2, 'flurry ' + p.pos[2]);
});
test('bystanders let a determined player squeeze past', async () => {
  const g = await world(g => { g.hero('shrek', [0, 0, 0, 0]); for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) g.spawn('b' + x, 'shrek', [x, 0, 2]); });
  await adv(g, 0.2); for (let i = 0; i < 180; i++) { g.setMove(0, 1); await g.advance(1); }
  assert.ok(g.player.pos[2] > 3, 'stuck at ' + g.player.pos[2]);
});
