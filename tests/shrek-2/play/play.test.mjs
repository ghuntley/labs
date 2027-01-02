import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush } from '../../../games/shrek-2/core/game.js';
import { makeEnv, autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { PLAY as P } from '../../../games/shrek-2/play/tuning.js';
import { KITS, FOE, ATTACKS } from '../../../games/shrek-2/play/kits.js';
import { FOES, MOVES, SOUNDS, HAND_PROPS, who } from '../../../games/shrek-2/core/ids.js';
import { audit } from '../tools/overlay.mjs';
import { beatTempo } from '../../../games/shrek-2/play/challenges.js';

const flat = { id: 'flat', bounds: [-60, -20, -60, 60, 40, 60], floor: 0, marks: { start: [0, 0, 0, 0] } };
const ledge = { id: 'ledge', bounds: [-60, -40, -60, 60, 40, 60], floor: null, fallY: -30, solids: [{ min: [-5, -1, -5], max: [5, 0, 5] }], marks: { start: [0, 0, 0, 0] } };
const wall = { ...flat, id: 'wall', solids: [{ min: [-5, 0, 2], max: [5, 4, 6], tag: 'climb' }] };
const env = () => { const e = makeEnv(); return { ...e, stages: { ...e.stages, flat, ledge, wall } }; };

async function arena(run, o = {}) {
  const g = new Game(env(), { headless: true, quiet: true, ...o });
  await g.start({ id: 't', scenes: [{ id: 's', stage: o.stage || 'flat', async run(g) { await run(g); await g.wait(1e6); } }] });
  g.go = async (sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { g.step(dt); await flush(); } };
  return g;
}
const hero = (ref = 'shrek', o = {}) => arena(g => { g.hero(ref, 'start', o); });
const dummy = (g, at = [0, 0, 1.6], o = {}) => g.play.addFighter({ type: 'villager', at, hp: 500, passive: true, ...o });

test('roster uses known names', () => {
  for (const f of FOES) { const K = FOE[f]; assert.ok(K, f); assert.ok(who(K.ref).known, K.ref); if (K.weapon) assert.ok(HAND_PROPS.includes(K.weapon)); for (const a of [...K.atks, ...(K.phases || []).flat()]) assert.ok(ATTACKS[a], a); }
  for (const A of Object.values(ATTACKS)) assert.ok(MOVES[A.move], A.move);
  for (const K of Object.values(KITS)) for (const s of [...K.chain, K.rush, K.air, K.counter]) { assert.ok(MOVES[s.move], s.move); assert.ok(SOUNDS.includes(s.snd), s.snd); }
});

test('movement is quick to start, quicker to stop, and frame-rate independent', async () => {
  const dist = [];
  for (const hz of [30, 60, 144]) { const g = await hero(); g.input.y = 1; await g.go(1, 1 / hz); dist.push(g.player.pos[2]); g.input.y = 0; await g.go(P.stopSec * 1.6, 1 / hz); assert.ok(g.player.speed < 0.01); }
  assert.ok(Math.max(...dist) - Math.min(...dist) < 0.25, dist.join());
  const g = await hero(); g.input.y = 1; await g.go(P.accelSec + 0.05); assert.ok(Math.abs(g.player.speed - P.jogMps) < 0.05);
});

test('jumps reach their height, and a tap is shorter than a hold', async () => {
  const peak = async hold => { const g = await hero(); g.input.press('jump'); let top = 0; for (let i = 0; i < 90; i++) { if (i === hold) g.input.release('jump'); g.step(); top = Math.max(top, g.player.pos[1]); } assert.ok(g.player.grounded); return top; };
  const full = await peak(999), tap = await peak(3);
  assert.ok(Math.abs(full - P.jumpHeightM) < 0.25, String(full)); assert.ok(tap < full * 0.7);
});

test('coyote time and jump buffering', async () => {
  const off = async late => { const g = await arena(g => { g.hero('shrek', [0, 0, 4.9, 0], { safeFall: true }); }, { stage: 'ledge' }); g.input.y = 1; while (g.player.grounded) g.step(); await g.go(late); g.input.press('jump'); g.step(); return g.player.vel[1] > 0; };
  assert.ok(await off(P.coyoteMs / 1000 - 0.05)); assert.ok(!(await off(P.coyoteMs / 1000 + 0.08)));
  const early = async lead => { const g = await hero(); const p = g.player; g.input.press('jump'); g.step();
    // find when it lands, then replay pressing `lead` early
    let n = 0; const h = await hero(); h.input.press('jump'); h.step(); while (!h.player.grounded) { h.step(); n++; }
    for (let i = 0; i < n - Math.round(lead * 60); i++) g.step(); g.input.release('jump'); g.step(); g.input.press('jump'); for (let i = 0; i < 30; i++) g.step(); return !p.grounded && p.vel[1] > -20 && p.pos[1] > 0.2; };
  assert.ok(await early(0.06)); assert.ok(!(await early(0.3)));
});

test('small heroes double jump and climb', async () => {
  const g = await arena(g => { g.hero('puss', 'start', { kit: 'puss' }); }, { stage: 'wall' });
  g.input.press('jump'); await g.go(0.2); g.input.release('jump'); g.step(); g.input.press('jump'); g.step(); assert.equal(g.play.m.jumps, 1);
  await g.go(1.5); g.input.release('jump'); g.input.y = 1; await g.go(0.6); g.input.press('jump'); await g.go(0.2); g.input.release('jump');
  assert.ok(g.play.m.climb, 'latched on'); await g.go(3); assert.ok(g.player.pos[1] > 3.9 && g.player.grounded, 'reached the top');
});

test('attacks chain, buffer and respect reach', async () => {
  const g = await hero('shrek', { kit: 'ogre' }); const f = dummy(g); const moves = [];
  for (let i = 0; i < 4; i++) { g.input.tap('act'); g.step(); moves.push(g.player.move.name); await g.go(g.play.strike.dur * 0.75); f.place([0, 0, 1.6]); }
  assert.deepEqual(moves, KITS.ogre.chain.map(s => s.move)); assert.ok(f.hp < 500); assert.equal(g.stats.combo, 4);
  await g.go(1.5); f.place([0, 0, 20]); const hp = f.hp; g.input.tap('act'); await g.go(0.6); assert.equal(f.hp, hp);
});

test('every kit can hurt and every special works', async () => {
  for (const ref of ['shrek', 'fiona', 'donkey', 'puss', 'shrek:human', 'mongo']) {
    const g = await arena(g => { g.hero(ref, 'start'); g.brawl({ foes: [{ type: 'guard', at: [0, 0, 3], hp: 2000, passive: true }] }); });
    await g.go(2.2); const f = g.play.foes[0]; f.place(g.player.at(0, 0, g.player.radius + 1));
    g.input.tap('act'); await g.go(1.2); assert.ok(f.hp < 2000, ref + ' attack');
    f.place(g.player.at(0, 0, g.player.radius + 1)); const hp = f.hp; g.input.tap('special'); await g.go(0.6);
    assert.ok(g.play.specialCool > 0, ref + ' special'); await g.go(1.5);
    assert.ok(f.hp < hp || f.f.stun > 0, ref + ' special lands'); assert.ok(g.player.grounded, ref + ' back on the ground');
  }
});

test('mercy, last stand and dodging', async () => {
  const g = await arena(g => { g.hero('shrek', 'start'); g.brawl({ foes: [{ type: 'guard', at: [0, 0, 10], passive: true }] }); });
  const p = g.player, f = g.play.foes[0];
  assert.ok(g.play.damage(p, 10, f) > 0); assert.equal(g.play.damage(p, 10, f), 0, 'mercy');
  await g.go(P.mercySec + 0.05); g.play.damage(p, 9999, f); assert.ok(p.alive && p.hp === 1, 'no one-hit knockout');
  g.play.heal(); await g.go(P.mercySec + 0.6); g.input.tap('dodge'); g.step(); assert.equal(g.play.damage(p, 10, f), 0); assert.ok(g.play.counterT > 0, 'perfect dodge opens a counter');
  assert.ok(g.play.damage(f, 10, null, { remote: true }) === 10);
});

test('story difficulty never knocks the hero out', async () => {
  const g = await arena(g => { g.hero('shrek', 'start'); g.brawl({ foes: [{ type: 'guard_heavy', at: [0, 0, 3], n: 3 }] }); }, { difficulty: 0 });
  await g.go(60, 1 / 30); assert.equal(g.state, 'play'); assert.ok(g.player.alive);
});

test('foes telegraph and take turns', async () => {
  const g = await arena(g => { g.hero('shrek', 'start', { hp: 1e5 }); g.brawl({ foes: [{ type: 'guard', at: [[3, 0, 0], [-3, 0, 0], [0, 0, 3], [0, 0, -3], [2, 0, 2]], n: 5 }] }); });
  let most = 0, hits = 0; const began = new Map();
  g.on('windup', e => began.set(e.actor, g.time)); g.on('hit', e => { if (e.target === g.player) { hits++; assert.ok(g.time - began.get(e.src) > 0.35); } });
  for (let i = 0; i < 600; i++) { g.step(1 / 30); most = Math.max(most, g.play.telegraphs.length); }
  assert.ok(hits > 2); assert.ok(most <= P.maxAttackers[1]);
});

test('grab and throw', async () => {
  const g = await arena(g => { g.hero('shrek', 'start'); g.brawl({ foes: [{ type: 'villager', at: [0, 0, 1.5], hp: 200, passive: true }, { type: 'villager', at: [0, 0, 7], hp: 200, passive: true }] }); });
  const [a, b] = g.play.foes; g.input.tap('use'); await g.go(0.4); assert.equal(g.play.held, a);
  g.input.tap('act'); await g.go(1.5); assert.ok(a.hp < 200 && b.hp < 200); assert.equal(a.mode, 'ground');
});

test('bosses change phase and respect a health floor', async () => {
  let phases = 0, won = false;
  const g = await arena(async g => { g.hero('shrek', 'start'); g.on('phase', () => phases++); await g.brawl({ foes: [{ type: 'charming_boss', at: [0, 0, 4], boss: true, floor: 0.2 }], until: (g, F) => F.list[0].hp <= F.list[0].hpFloor, keep: true }); won = true; }, { auto: true });
  await g.go(120, 1 / 30); assert.ok(won); assert.ok(phases >= 1); const b = [...g.actors.values()].find(a => a.char === 'charming'); assert.ok(b?.alive && !b.driver);
});

test('every foe can be beaten and every foe fights back', async () => {
  for (const type of FOES.filter(t => !/ally|bystander|chaser/.test(t))) {
    const r = await autoplay({ id: 'f', scenes: [{ id: 's', stage: 'meadow', async run(g) { g.hero('fiona', 'start'); await g.brawl({ foes: [{ type, at: 'c' }] }); } }] }, { limit: 150 });
    assert.ifError(r.error); assert.equal(r.state, 'done', type); assert.deepEqual(r.warnings, []);
    const g = await arena(g => { g.hero('shrek', 'start'); g.brawl({ foes: [{ type, at: [0, 0, 6] }] }); }); await g.go(12, 1 / 30); assert.ok(g.player.hp < 100, type + ' attacks');
  }
});

test('waves, survival and borrowed actors', async () => {
  const log = [];
  const r = await autoplay({ id: 'w', scenes: [{ id: 's', stage: 'meadow', async run(g) {
    g.hero('shrek', 'start'); const d = g.spawn('donkey', [2, 0, -6]), v = g.spawn('v', 'pirate', 'a');
    await g.brawl({ allies: ['donkey'], waves: [{ foes: [{ type: 'pirate', actor: v }], start: () => log.push('s0'), end: () => log.push('e0') }, { foes: [{ type: 'elf', at: 'b', n: 3 }], start: () => log.push('s1') }] });
    assert.ok(!d.gone && !d.driver && d.alive);
    await g.brawl({ foes: [{ type: 'guard', at: 'c', hp: 1e5 }], survive: 3 });
  } }] });
  assert.ifError(r.error); assert.equal(r.state, 'done'); assert.deepEqual(log, ['s0', 'e0', 's1']);
});

test('the gauntlet completes at every difficulty and keeps text at the edges', async () => {
  for (const o of [{ quick: true }, { difficulty: 0 }, { difficulty: 2 }]) { const r = await autoplay('gauntlet', { ...o, limit: 200 }); assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', JSON.stringify(r.stuck)); }
  assert.deepEqual(await audit('gauntlet', { quick: true }), []);
});

test('challenges can be lost, or report a loss', async () => {
  const lose = async (kind, spec, o) => { let out; const g = await arena(async g => { g.hero('shrek', 'start'); out = await g.challenge(kind, spec); }, o); await g.go(25, 1 / 30); return { g, out }; };
  assert.equal((await lose('sneak', { to: [0, 0, 30], watchers: [{ at: [0, 0, 4, Math.PI] }] })).g.state, 'failed');
  assert.equal((await lose('escape', { to: [0, 0, 50], chasers: [{ at: [0, 0, -4] }] })).g.state, 'failed');
  assert.equal((await lose('dodge', { dur: 24 })).g.state, 'failed');
  assert.equal((await lose('dodge', { dur: 24, noFail: true })).out.won, false);
  assert.equal((await lose('dodge', { dur: 10 }, { difficulty: 0 })).out.won, true);
  assert.equal((await lose('rhythm', { beats: 6, failText: 'no' })).g.state, 'failed');
  assert.equal((await lose('collect', { points: [[20, 0, 20]], time: 2, noFail: true })).out.won, false);
});

test('vehicles drive and callbacks fire', async () => {
  const seen = [];
  const r = await autoplay({ id: 'v', scenes: [{ id: 's', stage: 'meadow', async run(g) {
    const s = g.hero('shrek', 'start'), c = g.addProp('cart', { model: 'cart', at: [-20, 0, -30], solid: true }); s.ride(c, [0, 1, 0]);
    await g.challenge('ride', { vehicle: 'cart', path: [[-20, 0, 0], [-20, 0, 30]], obstacles: [{ at: 0.5, x: 0, model: 'crate' }], onPoint: i => seen.push(i), update: st => { seen.u = st.p; } });
    await g.challenge('ride', { vehicle: c, fly: true, path: [[-20, 10, 0], [0, 15, -20]] });
  } }] });
  assert.ifError(r.error); assert.equal(r.state, 'done'); assert.deepEqual([...seen], [0, 1]); assert.ok(seen.u > 0.99);
});

test('rhythm games keep to the tempo of the music', () => {
  assert.equal(beatTempo(120, undefined), 120);
  assert.equal(beatTempo(120, 96), 96);
  assert.equal(beatTempo(120, 132), 132);
  assert.equal(beatTempo(120, 70), 140);
  assert.equal(beatTempo(80, 150), 75);
});
