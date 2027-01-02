// The Construct arena, the co-op siege helper, result summaries and the contract live play relies on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup, open } from './harness.mjs';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import * as N from '../../../games/the-matrix/core/net.js';
import { SiegeSession } from '../../../games/the-matrix/core/arena.js';
import { rng } from '../../../games/the-matrix/core/util.js';
import * as SG from '../../../games/the-matrix/combat/siege.js';
import * as body from '../../../games/the-matrix/combat/body.js';
import * as ML from '../../../games/the-matrix/combat/melee.js';
import * as guns from '../../../games/the-matrix/combat/guns.js';
import { PIECES, LAYOUTS, SIEGE_LAYOUT, gapTo, openSpot, isLow } from '../../../games/the-matrix/combat/arena.js';
import { waveFor, isBossWave } from '../../../games/the-matrix/combat/survival.js';
import { TUNE, ARCH } from '../../../games/the-matrix/combat/tuning.js';

async function world(set = 'construct') {
  const g = new Game(makeEnv(), { headless: true, quiet: true, seed: 3 });
  await g.start({ id: 'sg', lines: {}, beats: [{ id: 'b', set, async run(g) { g.hero('neo', [0, 0, 0, 0], { kit: 'hero', weapon: 'dual_pistol' }); await g.until(() => false); } }] });
  await g.advance(1);
  return g;
}

test('arena.glb holds every piece', () => {
  const b = readFileSync(new URL('../../../games/the-matrix/assets/combat/arena.glb', import.meta.url));
  const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  for (const id of Object.keys(PIECES)) {
    const n = j.nodes.find(n => n.name === id); assert.ok(n, id);
    assert.ok(n.children.some(c => (j.nodes[c].extras?.part || j.nodes[c].name).endsWith('body')), `${id} body`);
  }
  for (const m of j.materials) {
    if (m.name === 'arena_screen' || m.name.startsWith('lib_emissive')) continue;
    assert.ok(m.name.startsWith('lib_'), m.name);
    const f = JSON.parse(m.extras.finish); assert.ok(f.kind && f.wear >= 0 && f.wear <= 1, `${m.name} finish`);
  }
});

test('layouts keep the centre open, mix low and tall cover and stay inside the edge', () => {
  for (const [L, edge, spawn] of [...LAYOUTS.map(L => [L, TUNE.modes.edgeM, TUNE.modes.spawnM]), [SIEGE_LAYOUT, TUNE.siege.radiusM, TUNE.siege.spawnM]]) {
    assert.ok(gapTo(L, 0, 0) > 4, 'open centre');
    assert.ok(L.some(r => isLow(r[6])) && L.some(r => !isLow(r[6])));
    for (const [x, z, sx, sy, sz, , id] of L) { assert.deepEqual([sx, sy, sz], PIECES[id].size); assert.ok(Math.hypot(x, z) < edge - 1.5, id); }
    for (let i = 0; i < 40; i++) { const p = openSpot(L, i * 0.37, spawn); assert.ok(gapTo(L, p[0], p[2]) >= 1, `spawn ${i}`); }
  }
});

test('setupSiege builds the same arena everywhere and only once', async () => {
  const a = await world(), b = await world();
  const A = SG.setupSiege(a), B = SG.setupSiege(b);
  assert.equal(SG.setupSiege(a), A);
  assert.equal(A.cover.length, SIEGE_LAYOUT.length);
  assert.deepEqual(A.cover.map(p => p.pos), B.cover.map(p => p.pos));
  assert.ok(a.world.raycast([0, 1, 0], [1, 0, 0.01], 60, 'walk'), 'bounded');
  assert.ok(a.world.cols.some(c => c.tag === 'arena-edge'));
  for (let w = 0; w < 12; w++) for (let i = 0; i < 14; i++) {
    const s = SG.siegeSpot(a, i, w);
    assert.deepEqual(s, SG.siegeSpot(b, i, w)); assert.deepEqual(s, SG.siegeSpot(null, i, w));
    assert.equal(s.length, 4); assert.ok(Math.hypot(s[0], s[2]) < A.radius - 1 && Math.hypot(s[0], s[2]) > 8);
    assert.ok(!a.world.collide([s[0], 0, s[2]], 0.4), `spot ${i}/${w} is clear`);
  }
  for (let i = 0; i < 4; i++) assert.ok(!a.world.collide(SG.siegeHome(a, i).slice(0, 3), 0.5));
  SG.clearSiege(a);
  assert.ok(!a.world.cols.some(c => c.tag === 'arena-edge')); assert.ok(![...a.props.keys()].some(k => k.startsWith('siege')));
});

test('setupSiege leaves other sets their own geometry', async () => {
  const g = await world('dojo'), n = g.world.cols.length;
  const A = SG.setupSiege(g);
  assert.equal(A.cover.length, 0); assert.equal(g.world.cols.length, n);
  assert.ok(SG.siegeSpot(g, 2, 1).every(Number.isFinite));
});

test('siegeFoe suits armed players and grows smoothly', () => {
  for (const t of ['thug', 'cop', 'cop_melee', 'guard', 'soldier', 'swat', 'heavy', 'agent']) {
    const f = SG.siegeFoe(t, 0);
    assert.ok(f.hp > 0 && f.dmgMul > 0); assert.deepEqual(f, SG.siegeFoe(t, 0));
    if (t !== 'agent') { assert.ok(f.hp > ARCH[t].hp, t); assert.ok(SG.siegeFoe(t, 30).hp > f.hp && SG.siegeFoe(t, 30).dmgMul > f.dmgMul, t); }
  }
  assert.ok(SG.siegeFoe('nonsense', 3).hp > 0); assert.ok(SG.siegeFoe('thug', -4).hp > 0);
  assert.ok(SG.siegeFoe('boss_smith', 14).boss); assert.ok(SG.siegeFoe('boss_smith', 14, 3).hp > SG.siegeFoe('boss_smith', 14).hp);
  // no single step between ordinary waves doubles the threat
  const weight = w => { let s = 0; for (let seed = 0; seed < 20; seed++) for (const d of N.waveFoes(seed, w, N.waveSize(w, 1))) { const f = SG.siegeFoe(d.type, w); s += f.hp * f.dmgMul; } return s; };
  let prev = weight(0);
  for (let w = 1; w < 20; w++) { if (w % 5 === 4) continue; const v = weight(w); assert.ok(v < prev * 2.2, `wave ${w}: ${(v / prev).toFixed(2)}`); prev = v; }
});

test('the co-op session runs on the siege helper', async () => {
  const s = new SiegeSession({}, { who: 0, help: SG });
  const g = new Game(makeEnv(), { headless: true, quiet: true, auto: true }); s.bind(g); await g.start(s.chapter('construct'));
  for (let i = 0; i < 30 * 90 && s.best < 1; i++) { g.step(1 / 30); await flush(); s.update(1 / 30); if (g.error) throw g.error; }
  assert.equal(s.best, 1);
  if ('kitHelp' in s) assert.ok(g.props.has('siege0'));
});

test('survival: one draw cannot stack Agents, and armed runs can still brawl with bosses', () => {
  const r = rng(9);
  for (let k = 0; k < 20; k++) for (let n = 0; n < TUNE.modes.waves; n++) {
    const w = waveFor(n, r, { armed: true });
    assert.ok(w.foes.filter(f => f.type === 'agent' && !f.boss).length <= 3);
    if (isBossWave(n)) { assert.ok(w.foes[0].gunTaken < 1); assert.ok(w.maxAlive <= TUNE.modes.escortAlive); }
  }
});

const valid = (res, won) => {
  assert.equal(res.won, won); assert.ok(res.title && res.text);
  assert.ok(res.stats.length >= 3 && res.stats.length <= 6);
  for (const [k, v] of res.stats) { assert.equal(typeof k, 'string'); assert.ok(String(v).length && !/NaN|undefined/.test(v), k); }
};
async function manual(id, beat = 0, o = {}) {
  const g = new Game(makeEnv(), { headless: true, quiet: true, seed: 5, ...o });
  await g.start(await loadChapter(id), beat);
  const until = async (fn, max = 20) => { for (let i = 0; i < max * 30; i++) { if (fn()) return true; if (g.ui.choices?.t > 0.3) g.input.choice = 0; g.step(1 / 30); await flush(); if (g.error) throw g.error; } return !!fn(); };
  return { g, until };
}

test('both modes describe the outcome before ending', async () => {
  valid((await autoplay('survival', { quick: true, limit: 120 })).game.vars.result, true);
  valid((await autoplay('ladder', { quick: true, beat: 7, limit: 120 })).game.vars.result, true);
  let { g, until } = await manual('survival');
  assert.ok(await until(() => g.combat.enemies.length));
  g.combat.kill(g.player, g.combat.enemies[0], { kind: 'melee' });
  assert.ok(await until(() => g.vars.result)); assert.equal(g.state, 'play'); valid(g.vars.result, false);
  ({ g, until } = await manual('ladder', 2));
  assert.ok(await until(() => g.combat.enemies.length));
  g.combat.kill(g.player, g.combat.enemies[0]); valid(g.vars.result, false);
  g.retry(); assert.ok(await until(() => g.combat.enc)); assert.equal(g.vars.result, undefined);
});

test('a resumed ladder keeps its fighter and tally', async () => {
  const { g, until } = await manual('ladder', 1, { vars: { fighter: 'morpheus', ranks: [3], tally: { time: 20, counters: 4, perfect: 1, feats: 1, combo: 9 } } });
  assert.ok(await until(() => g.combat.enc)); assert.equal(g.player.cast, 'morpheus');
  assert.ok(await until(() => { for (const e of g.combat.enemies) g.combat.kill(e, g.player); return g.beat === 2; }));
  assert.equal(g.vars.ranks.length, 2); assert.ok(g.vars.tally.counters >= 4);
  assert.deepEqual(N.prune(g.vars).tally.counters, g.vars.tally.counters);
});

test('exports and defence signals used by live play stay in place', async () => {
  for (const k of ['clearSpot', 'setState', 'play', 'dirTo', 'isGun']) assert.equal(typeof body[k], 'function', k);
  for (const k of ['impact', 'perfectDodge', 'startMove']) assert.equal(typeof ML[k], 'function', k);
  for (const k of ['muzzle', 'fireClip']) assert.equal(typeof guns[k], 'function', k);
  const h = await setup({ kit: ['melee', 'block', 'dodge', 'counter', 'sprint'], fight: open({ external: true, arena: true, pvp: true, noFail: true }) });
  for (const k of ['damage', 'kill', 'revive', 'interrupt', 'heal', 'dropCombo', 'spawnFoe', 'lockOn', 'hintOnce', 'removeFighter', 'callout', 'sfx', 'shake', 'equip', 'arm', 'addPickup']) assert.equal(typeof h.c[k], 'function', k);
  const f = h.p.f; for (const k of ['inv', 'counterT', 'pguard']) assert.equal(typeof f[k], 'number', k);
  h.c.noSlow = true;
  const e = h.c.spawnFoe({ type: 'sparring', puppet: true, at: [0, 0, 1.4, Math.PI], hp: 1000, team: 'foe' }, 0); e.hpFloor = 1;
  h.g.input.press('aim'); await h.run(0.1); assert.equal(f.blocking, true); h.g.input.release('aim'); await h.run(0.1); assert.equal(f.blocking, false);
  await h.tap('dodge'); assert.equal(h.of('dodge')[0].actor, h.p); assert.ok(f.inv > 0);
  e.anim('cross'); await h.run(0.05); assert.equal(h.of('perfectDodge')[0]?.actor, h.p, 'a swing seen just after the dodge still counts');
  await h.run(1.5); h.p.place([0, 0, 0, 0]);
  await h.tap('counter', 0.1); e.anim('cross'); await h.run(0.05);
  assert.equal(h.of('counter')[0]?.actor, h.p, 'an early press still counters');
  await h.run(1.5);
  // too late
  e.anim('cross'); const hits = e.act.hits; await h.run(hits[hits.length - 1] + TUNE.defend.pvpGraceSec + 0.1);
  await h.tap('counter', 0.1); assert.equal(h.of('counter').length, 1);
});
