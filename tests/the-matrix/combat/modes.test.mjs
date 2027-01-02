// Standalone modes and the shipped weapon models.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter, SETS } from '../../../games/the-matrix/core/registry.js';
import { CAST, WEAPONS, MUSIC } from '../../../games/the-matrix/core/vocab.js';
import { rng } from '../../../games/the-matrix/core/util.js';
import { MODES, HELP, chapters } from '../../../games/the-matrix/combat/modes.js';
import { RUNGS, rank } from '../../../games/the-matrix/combat/ladder.js';
import { waveFor, LOADOUTS, PERKS, LAYOUTS, isBossWave } from '../../../games/the-matrix/combat/survival.js';
import { TUNE, ARCH } from '../../../games/the-matrix/combat/tuning.js';

const GAME = new URL('../../../games/the-matrix/', import.meta.url);

async function manual(id, beat = 0, o = {}) {
  const g = new Game(makeEnv(), { headless: true, quiet: true, seed: 5, ...o });
  await g.start(await loadChapter(id), beat);
  const until = async (fn, max = 20) => { for (let i = 0; i < max * 30; i++) { if (fn()) return true; g.step(1 / 30); await flush(); if (g.error) throw g.error; } return !!fn(); };
  const choose = async i => { assert.ok(await until(() => g.ui.choices?.t > 0.3)); g.input.choice = i; await until(() => !g.ui.choices, 1); };
  const clear = () => until(() => { for (const e of g.combat.enemies) g.combat.kill(e, g.player); return !g.combat.enc; });
  return { g, until, choose, clear };
}

test('modes are listed and well formed', async () => {
  assert.ok(HELP.length > 3 && HELP.every(s => typeof s === 'string' && !/\{\w+\}/.test(s)));
  for (const id of Object.keys(chapters)) {
    assert.ok(MODES[id]?.title, id);
    const ch = await loadChapter(id); assert.equal(ch.id, id); assert.ok(ch.mode);
    for (const s of ch.sets) assert.ok(SETS[s], s);
    for (const k of ch.cast) { const [b, w] = k.split(':'); assert.ok(CAST[b], k); if (w) assert.ok(CAST[b][3].includes(w), k); }
    const r = await autoplay(ch, { quick: true, limit: 120 });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done');
  }
});

test('the autopilot climbs the whole ladder', async () => {
  const r = await autoplay('ladder', { limit: 300 });
  assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', r.beat);
  assert.equal(r.game.vars.ranks.length, RUNGS.length);
  assert.deepEqual(r.game.combat.records, {}, 'autopilot runs set no records');
});

test('every ladder bout starts cold', async () => {
  for (let i = 0; i < RUNGS.length; i++) {
    assert.ok(MUSIC.includes(RUNGS[i].music));
    const r = await autoplay('ladder', { quick: true, beat: i, single: true, limit: 60 });
    assert.ifError(r.error); assert.equal(r.beats.length, 1, RUNGS[i].id);
  }
});

test('ladder: chosen fighter persists, a loss retries the bout, ranks reward clean play', async () => {
  const { g, until, choose, clear } = await manual('ladder');
  await choose(2); assert.ok(await until(() => g.combat.enc)); assert.equal(g.player.cast, 'morpheus');
  assert.ok(await clear()); assert.ok(await until(() => g.beat === 1));
  assert.ok(g.combat.records['ladder.warmup'] >= 1);
  assert.ok(await until(() => g.combat.enc)); assert.equal(g.player.cast, 'morpheus');
  g.combat.kill(g.player, g.combat.enemies[0]); assert.equal(g.state, 'failed'); assert.match(g.failReason, /bout 2/);
  g.retry(); assert.ok(await until(() => g.combat.enc)); assert.equal(g.beat, 1); assert.equal(g.player.cast, 'morpheus');
  assert.equal(rank({ taken: 0, t: 10 }, 100, 30, true), 4); assert.equal(rank({ taken: 90, t: 90 }, 100, 30, false), 1);
});

test('Morpheus never fights himself on the ladder', async () => {
  for (const R of RUNGS) if (typeof R.foes === 'function') for (const me of ['neo', 'trinity', 'morpheus']) assert.ok(R.foes(null, me).every(f => !f.cast.startsWith(me)));
});

test('survival waves grow, stay bounded and bring a boss on schedule', () => {
  const r = rng(4); let early = 0, late = 0;
  for (let n = 0; n < TUNE.modes.waves; n++) {
    const w = waveFor(n, r);
    assert.ok(w.foes.length > 0 && w.foes.length <= TUNE.modes.maxFoes);
    assert.ok(w.foes.every(f => ARCH[f.type] && f.hp > 0));
    assert.equal(w.foes.some(f => f.boss), isBossWave(n));
    if (n < 3) early += w.foes.length; else if (n >= 16) late += w.foes.length;
  }
  assert.ok(late > early);
  for (const L of LAYOUTS) for (const [x, z] of L) assert.ok(Math.hypot(x, z) > 3 && Math.max(Math.abs(x), Math.abs(z)) < TUNE.modes.arenaM);
});

test('survival: upgrades apply, death ends the run and records the result', async () => {
  const { g, until, choose, clear } = await manual('survival');
  await choose(0); assert.ok(await until(() => g.combat.enc)); assert.equal(g.player.weapon, 'dual_pistol');
  assert.ok(await until(() => g.combat.enemies.length > 0 && /left/.test(g.ui.objective)));
  const was = g.ui.objective; g.combat.hintOnce('probe', 'Keep moving', 5); g.combat.kill(g.combat.enemies[0], g.player);
  assert.ok(await until(() => g.ui.objective !== was)); assert.equal(g.ui.hint, 'Keep moving', 'a new count keeps the hint');
  assert.ok(await clear()); assert.ok(await until(() => g.ui.choices));
  const perk = PERKS.find(p => p.text === g.ui.choices.items[0]); assert.ok(perk);
  await choose(0); assert.ok(await until(() => g.combat.enc)); assert.match(g.ui.objective, /wave 2/i);
  g.combat.kill(g.player, g.combat.enemies[0]);
  assert.ok(await until(() => g.state === 'done'));
  assert.equal(g.vars.cleared, 1); assert.equal(g.combat.records['survival.wave'], 1); assert.ok(g.combat.records['survival.score'] > 0);
});

test('survival: every loadout plays and the arena rearranges after a boss', async () => {
  for (let i = 0; i < LOADOUTS.length; i++) {
    const { g, until, choose } = await manual('survival', 0, { quick: true });
    await choose(i); assert.ok(await until(() => g.combat.enc));
    assert.equal(g.player.cast, LOADOUTS[i].look.split(':')[0]);
  }
  const seen = new Set();
  const r = await autoplay('survival', { waves: 6, limit: 400, each: g => { const c = g.props.get('cover0'); if (c) seen.add(c); } });
  assert.equal(seen.size, 2);
  assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.game.vars.cleared, 6);
});

test('weapons.glb holds every gun with a muzzle and support grip', () => {
  const b = readFileSync(new URL('assets/combat/weapons.glb', GAME));
  assert.equal(b.toString('ascii', 0, 4), 'glTF');
  const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  assert.ok(j.extensionsUsed.includes('EXT_meshopt_compression'));
  const M = j.materials.find(m => m.name === 'weapons');
  assert.ok(M.pbrMetallicRoughness.baseColorTexture && M.pbrMetallicRoughness.metallicRoughnessTexture && M.normalTexture && M.occlusionTexture, 'full PBR atlas');
  for (const [id, W] of Object.entries(WEAPONS)) {
    if (W.kind !== 'gun' || id.startsWith('dual_')) continue;
    const n = j.nodes.find(n => n.name === id); assert.ok(n, id);
    assert.ok(n.extras.muzzle[2] > 0.1, `${id} muzzle is ahead of the grip`);
    if (W.hands === 2) assert.ok(n.extras.gripL, `${id} gripL`);
    const parts = n.children.map(c => j.nodes[c].extras?.part);
    assert.ok(parts.includes('body') && parts.includes('lod'), id);
  }
});

test('simulation modules stay free of the view', () => {
  const dir = new URL('combat/', GAME);
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.js') || ['view.js', 'cues.js', 'props.js'].includes(f)) continue;
    const s = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(s, /^import .*(vendor|view\.js|cues\.js|props\.js)/m, f);
    assert.doesNotMatch(s, /Math\.random|document\.|window\./, f);
  }
});

test('restarting a survival run redraws the arena boundary', async () => {
  const g = new Game(makeEnv(), { headless: true, quiet: true });
  await g.start(await loadChapter('survival')); await g.advance(3);
  const edges = () => g.world.cols.filter(c => c.tag === 'arena-edge').length, n = edges();
  assert.ok(n > 0 && g.props.has('arena-floor'));
  g.retry(); await g.advance(3);
  assert.equal(edges(), n);
  assert.ok(g.props.has('arena-floor'));
});
