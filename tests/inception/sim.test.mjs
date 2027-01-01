// The rules of the heist: nested time, cross-level cause and effect, roles,
// suspicion, totems, Limbo and the kick.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T, ROLES, FOES, CONTRACTS, TOTEMS } from '../../games/inception/js/tuning.js';
import { World, PH, usable, callKind, rankOf, standX, standY, touches } from '../../games/inception/js/sim.js';
import { buildLevels, roomAt } from '../../games/inception/js/levels.js';
import { Game } from '../../games/inception/js/game.js';
import { noInput } from '../../games/inception/js/hero.js';
import { Pilot } from '../../games/inception/js/pilot.js';
import { objective, HINTS } from '../../games/inception/js/guide.js';
import { stage } from '../../games/inception/js/trailer.js';
import { blankSave, validSave, record, unlocked, hasTotem, cleared, describe } from '../../games/inception/js/save.js';

const run = (W, s, dt = 1 / 30) => { for (let i = 0; i < Math.round(s / dt); i++) W.step(dt); };
const saw = (W, type) => W.events.filter(e => e.type === type);
function world(role = 0, contract = 0) {
  const W = new World({ contract, seed: 3 });
  for (const lv of W.levels) lv.pending = [];
  const m = W.join(1, role);
  return { W, m };
}
const at = (W, m, o) => { m.x = standX(o); m.y = standY(o); m.g = o.g || 0; };
const find = (W, l, type, f = () => true) => W.levels[l].L.objs.find(o => o.type === type && f(o));
const work = (W, m, o) => { at(W, m, o); assert.ok(W.cmd(m, { k: 'use', id: o.id }), `use ${o.type}`); run(W, 10); };
const foe = (W, m, k = 'agent', dx = 1.5, o = {}) => { const f = W.spawnFoe(m.lvl, k, m.x + dx, m.y - T.bodyHalfHM, { aggro: true, ...o }); if (o.aggro !== false) f.st = 'move'; f.tgt = m.slot; return f; };
const down = (W, m, l) => { while (m.lvl < l) W.travel(m, m.lvl + 1); };
const noBots = W => { W.stepBot = () => {}; };

test('layouts are deterministic, bounded and complete', () => {
  CONTRACTS.forEach((_, c) => {
    const Ls = buildLevels(c);
    assert.equal(buildLevels(c), Ls);
    Ls.slice(0, 3).forEach((L, i) => {
      assert.ok(L.objs.length <= 30 && L.groups.length <= 30, 'fits the wire masks');
      assert.ok(L.rooms.length <= 15);
      assert.ok(L.bounds.x1 < 880 && L.bounds.y0 > -140 && L.bounds.y1 < 140);
      assert.equal(L.whispers.length, i < 2 ? 3 : 0);
      for (const s of L.route) if (s.use !== undefined) assert.ok(L.objs[s.use]);
      for (const o of L.objs) if (o.grp !== undefined) assert.ok(L.groups[o.grp]);
      for (const s of L.spawns) assert.ok(FOES[s.k]);
      for (const r of L.rooms) assert.equal(r.cycle[0], 0);
    });
    assert.equal(Ls[2].vaults.filter(id => Ls[2].objs[id].truth).length, 1);
  });
  assert.ok(buildLevels(2)[1].spawns.length > buildLevels(0)[1].spawns.length, 'later marks are better guarded');
});

test('sedative burns in waking time, slower the deeper the crew has gone', () => {
  const { W, m } = world();
  T.dilation.forEach((d, l) => {
    down(W, m, l);
    const s = W.sedative; run(W, 9);
    assert.ok(Math.abs(s - W.sedative - 9 / d) < 0.01, `level ${l}`);
  });
  W.sedative = 0.5; run(W, 6);
  assert.equal(W.phase, PH.LOST); assert.equal(W.result.won, false);
  assert.equal(W.cmd(m, { k: 'totem' }), false);
});

test('folding a seam raises architecture and draws suspicion, except for the Architect', () => {
  for (const role of [0, 1]) {
    const { W, m } = world(role), o = find(W, 0, 'seam'), lv = W.levels[0];
    const b = lv.boxes.find(q => q.grp === o.grp);
    assert.equal(b.on, false);
    at(W, m, o); W.cmd(m, { k: 'use', id: o.id });
    if (role === 1) assert.equal(b.on, true, 'instant');
    run(W, 1);
    assert.equal(b.on, true);
    assert.equal(lv.sus > 0, role === 0);
    assert.equal(W.team, T.score.fold);
  }
  const { W, m } = world();
  assert.equal(W.cmd(m, { k: 'use', id: find(W, 0, 'seam').id }), false, 'too far away');
});

test('two whispers open the way down and a third destroys a decoy vault', () => {
  const { W, m } = world(), d = find(W, 0, 'drop'), ws = W.levels[0].L.whispers.map(i => W.levels[0].L.objs[i]);
  assert.equal(usable(W, m, d).ok, false);
  work(W, m, ws[0]); assert.equal(usable(W, m, d).ok, false);
  work(W, m, ws[1]); assert.equal(usable(W, m, d).ok, true);
  work(W, m, ws[2]);
  const c = W.levels[2];
  assert.equal(c.L.vaults.filter(id => c.isDone(id)).length, 1);
  assert.ok(!c.isDone(find(W, 2, 'vault', o => o.truth).id));
  work(W, m, d);
  assert.equal(m.lvl, 1); assert.equal(W.front, 1);
  assert.ok(W.anchorOf(0) && !W.anchorOf(0).owner, 'a crewmate holds the van');
  assert.equal(W.crew.filter(q => q.lvl === 1).length, 3);
});

test('sabotage on one level weakens the next', () => {
  const W = new World({ seed: 2 }), m = W.join(1, 0);
  const n = W.levels[1].pending.length;
  work(W, m, find(W, 0, 'sabotage'));
  assert.ok(W.levels[1].pending.length < n);
  W.travel(m, 1);
  const c = W.levels[2], cache = find(W, 2, 'cache', o => o.inv);
  assert.ok(c.on(c.L.postern));
  work(W, m, find(W, 1, 'sabotage'));
  assert.ok(!c.on(c.L.postern));
  W.travel(m, 2); assert.ok(usable(W, m, cache).ok);
});

test('calling the van rolls gravity in the hotel and floors everyone in the room', () => {
  const { W, m } = world(); noBots(W); down(W, m, 1);
  const lv = W.levels[1], r = lv.L.rooms[1];
  at(W, m, { x: r.x0 + 5, y: r.y0 });
  assert.deepEqual(callKind(W, 1, m.x, m.y), { kind: 'roll', room: 1, g: 2 });
  const f = foe(W, m, 'brute', 4);
  assert.ok(W.cmd(m, { k: 'call', g: 2 }));
  assert.equal(lv.rooms[1], 0, 'the signal takes a moment');
  assert.equal(W.cmd(m, { k: 'call', g: 2 }), false, 'cooldown');
  run(W, T.callDelayS + 0.1);
  assert.equal(lv.gravAt(m.x, m.y), 2); assert.equal(f.b.g, 2); assert.equal(f.st, 'stun');
  assert.ok(Math.abs(saw(W, 'shift')[0].dur - T.rollStunAboveS * 3) < 1e-9, 'stretched by dilation');
  run(W, 1.5); assert.ok(f.y > r.y1 - 2, 'fell to the ceiling');
  // leaving lets the room settle
  at(W, m, lv.L.start); run(W, 3); assert.equal(lv.rooms[1], 0);
});

test('a human holding the van makes the roll hit harder and earns an assist', () => {
  const { W, m } = world(); noBots(W);
  const a = W.join(2, 3); down(W, m, 1);
  assert.equal(W.anchorOf(0), a);
  const r = W.levels[1].L.rooms[1]; at(W, m, { x: r.x0 + 5, y: r.y0 });
  W.cmd(m, { k: 'call', g: 2 }); run(W, 1);
  assert.equal(saw(W, 'call')[0].by, a.slot);
  assert.ok(saw(W, 'shift')[0].dur > T.rollStunAboveS * 3);
  assert.equal(a.score, T.score.assist);
});

test('charges in the hotel quake the citadel: ice breaks, bridges fall', () => {
  const { W, m } = world(); down(W, m, 2);
  const lv = W.levels[2], ice = lv.L.groups.find(g => g.kind === 'brittle'), br = lv.L.groups.find(g => g.kind === 'shake');
  at(W, m, { x: ice.x - 4, y: 0 });
  W.cmd(m, { k: 'call' }); run(W, 1);
  assert.equal(lv.on(ice.id), false);
  assert.ok(Math.abs(saw(W, 'shift')[0].dur - T.quakeStunAboveS * 3) < 1e-9);
  run(W, T.quakeCooldownS);
  at(W, m, { x: br.x - br.len / 2 - 2, y: br.y });
  W.cmd(m, { k: 'call' }); run(W, 1);
  assert.equal(lv.on(br.id), true);
});

test('steadying from above heals and calms below, longer with depth', () => {
  const { W, m } = world(); const a = W.join(2, 1);
  assert.equal(callKind(W, 0, a.x, a.y), null);
  down(W, m, 2);
  W.levels[1].sus = 60; W.levels[2].sus = 60;
  assert.equal(callKind(W, 0, a.x, a.y).kind, 'steady');
  assert.ok(W.cmd(a, { k: 'call' }));
  const [s1, s2] = saw(W, 'steady');
  assert.ok(s2.dur > s1.dur); assert.equal(s2.heal, T.steadyHeal);
  assert.equal(W.levels[2].sus, 30);
  assert.equal(W.cmd(a, { k: 'call' }), false);
});

test('trouble above falls as debris below, and raiders wear down the sleepers', () => {
  const { W, m } = world(); noBots(W); down(W, m, 1);
  run(W, T.turbulenceEveryS * 1.4);
  assert.ok(saw(W, 'turb').length || W.events.some(e => e.type === 'zone'));
  const two = world(); noBots(two.W); const a = two.W.join(2, 1); down(two.W, two.m, 1);
  const d = find(two.W, 0, 'drop'); at(two.W, a, { x: d.x - 15, y: 0 });
  two.W.levels[0].raidT = 0.1; run(two.W, 12);
  assert.ok(two.W.levels[0].hold < T.sleeperMax);
});

test('suspicion turns the crowd and summons hunters', () => {
  const { W, m } = world(); noBots(W);
  at(W, m, { x: 12, y: 0 });
  const c = W.spawnFoe(0, 'civ', 16, 0);
  run(W, 1); assert.equal(c.aggro, false);
  W.addSus(0, 40); run(W, 1); assert.equal(c.aggro, true);
  W.addSus(0, 60); assert.equal(saw(W, 'hunted').length, 1);
  run(W, 3.5); assert.ok(W.foes.some(f => f.summoned));
  const f = world(2); f.W.addSus(0, 20, f.m); assert.equal(f.W.levels[0].sus, 10, 'the Forger draws half');
});

test('the totem dissolves false walls, reveals paths, unmasks mimics and finds the true vault', () => {
  const { W, m } = world(); noBots(W);
  const lv = W.levels[0], veil = lv.L.groups.find(g => g.kind === 'veil');
  at(W, m, { x: veil.x - 3, y: 0 });
  const mm = W.spawnFoe(0, 'mimic', veil.x - 9, 0); assert.equal(mm.st, 'hidden');
  W.cmd(m, { k: 'totem' });
  assert.equal(lv.on(veil.id), false); assert.equal(mm.st, 'stun'); assert.ok(mm.exposed > 0);
  const hp = mm.hp; m.x = mm.x - 1; W.cmd(m, { k: 'hit', id: mm.id, dmg: 10, push: 0, n: 0 });
  assert.ok(Math.abs(hp - mm.hp - 10 * T.exposedMul) < 1e-6);
  down(W, m, 2);
  const c = W.levels[2]; c.boss = 2;
  const fake = find(W, 2, 'vault', o => !o.truth), real = find(W, 2, 'vault', o => o.truth);
  at(W, m, fake); W.cmd(m, { k: 'use', id: fake.id });
  assert.equal(saw(W, 'decoy').length, 1); assert.equal(W.foes.filter(f => f.lvl === 2).length, 2);
  run(W, 2.5); at(W, m, real); W.cmd(m, { k: 'totem' });
  assert.ok(c.revealed); assert.equal(usable(W, m, real).label, 'Plant the idea');
});

test('each role skill does its own thing', () => {
  { const { W, m } = world(0); noBots(W); at(W, m, { x: 10, y: 0 }); const f = foe(W, m, 'agent', 5); W.cmd(m, { k: 'skill' }); assert.equal(f.st, 'held'); }
  { const { W, m } = world(1); W.cmd(m, { k: 'skill', px: m.x + 3, py: 2 }); assert.equal(W.levels[0].S.extra.length, 1); run(W, ROLES[1].skillS + 0.5); assert.equal(W.levels[0].S.extra.length, 0); }
  { const { W, m } = world(2); noBots(W); at(W, m, { x: 10, y: 0 }); const f = foe(W, m, 'brute', 1.5); W.levels[0].sus = 50; W.cmd(m, { k: 'skill' });
    assert.equal(f.tgt, -1); assert.equal(W.levels[0].sus, 15); run(W, 1.5); assert.notEqual(f.tgt, m.slot);
    W.cmd(m, { k: 'hit', id: f.id, dmg: 10, push: 0, n: 0, sneak: true }); assert.equal(saw(W, 'takedown').length, 1); assert.equal(m.guise, 0); }
  { const { W, m } = world(3); noBots(W); at(W, m, { x: 10, y: 0 }); const f = foe(W, m, 'brute', 2.5); W.cmd(m, { k: 'skill' }); assert.ok(f.hp < f.max && f.guardDown > 0); }
});

test('bulwarks block from the front only; two crew on one target is a crossfire', () => {
  const { W, m } = world(); noBots(W); at(W, m, { x: 10, y: 0 });
  const f = foe(W, m, 'brute', 2, { face: -1 });
  W.cmd(m, { k: 'hit', id: f.id, dmg: 10, push: 3, n: 0 });
  assert.equal(f.hp, f.max); assert.equal(saw(W, 'block').length, 1);
  const a = W.join(2, 1); at(W, a, { x: 14, y: 0 });
  W.cmd(a, { k: 'hit', id: f.id, dmg: 10, push: 3, n: 0 }); assert.equal(f.hp, f.max - 10);
  at(W, m, { x: 14, y: 0 }); W.cmd(m, { k: 'hit', id: f.id, dmg: 10, push: 3, n: 0 });
  assert.equal(f.hp, f.max - 22.5); assert.equal(m.score, 50);
  assert.equal(W.cmd(m, { k: 'hit', id: 9999, dmg: 10 }), false);
});

test('only a couple of foes attack one thief at a time', () => {
  const { W, m } = world(); noBots(W); at(W, m, { x: 12, y: 0 });
  for (let i = 0; i < 6; i++) foe(W, m, 'agent', (i % 2 ? 1 : -1) * (1.5 + i * 0.4));
  let most = 0;
  for (let i = 0; i < 300; i++) { W.step(1 / 30); most = Math.max(most, W.foes.filter(f => f.st === 'wind' || f.st === 'act').length); }
  assert.ok(most >= 1 && most <= 2, `${most} attacking`);
});

test('falling into Limbo costs more each time and never ends the run outright', () => {
  const { W, m } = world();
  const costs = [];
  for (let i = 0; i < 6; i++) { W.cmd(m, { k: 'fell' }); costs.push(saw(W, 'fell').at(-1).cost); assert.equal(W.cmd(m, { k: 'fell' }), false); W.cmd(m, { k: 'back' }); assert.ok(m.alive); }
  assert.deepEqual(costs.slice(0, 2), [T.limboCostS, T.limboCostS + T.limboCostStepS]);
  assert.equal(costs.at(-1), T.limboMaxCostS);
  W.sedative = 3; W.cmd(m, { k: 'fell' }); assert.equal(W.sedative, 1);
});

function toKick(W, ms) {
  for (const m of ms) down(W, m, 2);
  const c = W.levels[2]; c.boss = 2; c.revealed = true;
  const v = find(W, 2, 'vault', o => o.truth);
  at(W, ms[0], v); W.cmd(ms[0], { k: 'use', id: v.id }); run(W, 8);
  assert.equal(W.phase, PH.ESCAPE); assert.equal(c.on(c.L.escapeGrp), false);
  for (const m of ms) at(W, m, c.L.objs[c.L.kick]);
  run(W, 1.5); assert.equal(W.phase, PH.KICK);
}
const untilBeat = W => { while (W.t < W.kick.at) W.step(1 / 60); };

test('a synchronised kick pays the whole crew', () => {
  const { W, m } = world(); const a = W.join(2, 1);
  toKick(W, [m, a]);
  assert.equal(W.cmd(m, { k: 'kick', off: W.t - W.kick.at, n: 1 }), false, 'too soon');
  untilBeat(W);
  assert.ok(W.cmd(m, { k: 'kick', off: 0.02, n: 1 }));
  assert.ok(W.cmd(a, { k: 'kick', off: 0.3, n: 1 }));
  assert.deepEqual([m.kick, a.kick], [3, 2]);
  run(W, 3);
  assert.equal(W.phase, PH.WON); assert.ok(W.result.sync);
  assert.equal(m.score, T.score.kickPerfect); assert.equal(a.score, T.score.kickGood);
  assert.equal(W.team, T.score.plant + T.score.sync + W.result.left * T.score.perSecond);
});

test('a missed kick gets one more chance, then the crew is dragged up late', () => {
  const { W, m } = world(); const a = W.join(2, 1);
  toKick(W, [m, a]);
  untilBeat(W); run(W, 1.2);
  assert.equal(W.kick.n, 2);
  untilBeat(W); assert.ok(W.cmd(m, { k: 'kick', off: 0, n: 2 }));
  assert.equal(m.kick, 2, 'second chances are never perfect');
  run(W, 3);
  assert.equal(W.phase, PH.WON); assert.equal(W.result.sync, false); assert.equal(a.kick, 1);
});

test('the Shade fights in stages and her banishment opens the vaults', () => {
  const { W, m } = world(); noBots(W); down(W, m, 2);
  const c = W.levels[2], A = c.L.arena, v = find(W, 2, 'vault', o => o.truth);
  at(W, m, { x: A.x0 + 10, y: A.y }); run(W, 2);
  const f = W.foes.find(q => q.k === 'shade'); assert.equal(c.boss, 1);
  assert.equal(usable(W, m, v).ok, false);
  const modes = new Set();
  for (let i = 0; i < 600; i++) { W.step(1 / 30); if (f.mode) modes.add(f.mode); }
  assert.ok(modes.size >= 2);
  W.damage(f, f.max * 0.4, m); assert.equal(f.stage, 1);
  W.damage(f, f.max * 0.35, m); assert.equal(f.stage, 2);
  W.damage(f, f.max, m); assert.equal(c.boss, 2);
  assert.ok(W.foes.every(q => q.st === 'dead'));
  assert.ok(usable(W, m, v).ok);
});

test('attack shapes', () => {
  assert.ok(touches({ kind: 'melee', x: 0, y: 0, g: 0, face: 1, r: 2 }, 1.5, 0));
  assert.ok(!touches({ kind: 'melee', x: 0, y: 0, g: 0, face: 1, r: 2 }, -1.5, 0));
  assert.ok(touches({ kind: 'melee', x: 0, y: 0, g: 2, face: 1, r: 2 }, -1.5, 0), 'upside down, right is left');
  assert.ok(touches({ kind: 'zone', x: 0, y: 1, r: 1.5 }, 1, 1) && !touches({ kind: 'zone', x: 0, y: 1, r: 1.5 }, 3, 1));
});

// ---------------------------------------------------------------- whole runs
function play(g, p, max = 600, each) {
  const kinds = new Set();
  for (let i = 0; i < max * 60 && !g.ended; i++) {
    g.update(1 / 60, p.input(g, 1 / 60));
    if (i % 30 === 0) { const o = objective(g); kinds.add(o.kind); assert.ok(Number.isFinite(g.hero.x) && Number.isFinite(g.hero.y)); }
    each?.(g); g.events.length = 0;
  }
  return kinds;
}

for (const [c, role] of [[0, 0], [1, 1], [2, 2], [0, 3]]) test(`contract ${c} can be won as the ${ROLES[role].name}`, () => {
  const g = new Game({ contract: c, role, seed: 3 + c, opts: { god: true } });
  const kinds = play(g, new Pilot());
  assert.equal(g.W.phase, PH.WON, `stuck on level ${g.lvl} at ${g.hero.x}`);
  assert.ok(g.W.result.sync);
  assert.equal(g.score % 10, 0); assert.ok(g.score > 5000 && g.score < T.maxScore);
  for (const k of ['whisper', 'veil', 'drop', 'quake', 'boss', 'escape']) assert.ok(kinds.has(k), k);
  assert.notEqual(rankOf(g.score, c, true), 'F');
});

test('every side path can be taken', () => {
  for (const c of [0, 1]) {
    const g = new Game({ contract: c, role: 3, seed: 5, quick: true, opts: { god: true } });
    play(g, new Pilot({ extras: true }));
    assert.equal(g.W.phase, PH.WON);
    assert.equal(g.W.stats.whispers, 6); assert.equal(g.W.stats.caches, 2);
  }
});

test('a careless player who never dodges can still finish the first job', () => {
  const g = new Game({ contract: 0, role: 0, seed: 3 });
  play(g, new Pilot({ sloppy: true, skill: false }));
  assert.equal(g.W.phase, PH.WON);
});

test('the same seed plays out the same way', () => {
  const once = () => { const g = new Game({ seed: 9 }); play(g, new Pilot(), 40); return [g.hero.x, g.score, g.W.sedative, g.hero.hp]; };
  assert.deepEqual(once(), once());
});

test('a player who falls walks out of Limbo; pits put them back on safe ground', () => {
  const g = new Game({ seed: 1 });
  g.update(1 / 60);
  g.hero.hp = 1; g.hero.hurt(50, 0, 0, 'Marksman');
  for (let i = 0; i < 200 && !g.inLimbo; i++) g.update(1 / 60);
  assert.equal(g.lvl, 3); assert.equal(g.cause, 'Marksman'); assert.equal(objective(g).kind, 'limbo');
  const p = new Pilot();
  for (let i = 0; i < 60 * 25 && g.inLimbo; i++) g.update(1 / 60, p.input(g, 1 / 60));
  assert.equal(g.lvl, 0); assert.equal(g.hero.hp, g.hero.maxHp);

  const pit = g.W.levels[0].L.pits[0];
  const safe = g.hero.safe; g.hero.place(pit.x0 + 5, 0); g.hero.safe = safe;
  for (let i = 0; i < 120; i++) g.update(1 / 60);
  assert.ok(g.events.some(e => e.type === 'rescue')); assert.ok(g.hero.x < pit.x0);
});

test('the guide points the way through a turned room', () => {
  const L = buildLevels(0)[1], r = L.rooms[0];
  const g = stage(new Game({ seed: 1 }), { lvl: 1, x: r.x0 + 6, y: r.y0 });
  assert.equal(roomAt(L, g.hero.x, g.hero.y), r);
  assert.equal(objective(g).act, 'call');
  g.update(1 / 60, { ...noInput(), callP: true });
  for (let i = 0; i < 150; i++) g.update(1 / 60);
  assert.equal(g.hero.b.g, 1); assert.ok(g.hero.b.ground);
  for (const h of Object.values(HINTS)) assert.ok((typeof h === 'function' ? h(0) : h).length < 120);
});

test('saves are strict and unlocks follow from results', () => {
  let d = blankSave();
  assert.ok(validSave(d));
  for (const bad of [null, [], {}, { ...d, x: 1 }, { ...d, b0: -1 }, { ...d, r0: 9 }, { ...d, wins: 1.5 }, { ...d, b1: '3' }]) assert.equal(validSave(bad), false);
  assert.ok(unlocked(d, 0) && !unlocked(d, 1) && hasTotem(d, 0) && !hasTotem(d, 1));
  d = record(d, { contract: 0, won: false, score: 900, rank: 'F', falls: 2 });
  assert.ok(!unlocked(d, 1)); assert.equal(d.falls, 2);
  d = record(d, { contract: 0, won: true, score: 12000, rank: 'A', perfect: true });
  d = record(d, { contract: 0, won: true, score: 8000, rank: 'C' });
  assert.ok(validSave(d)); assert.equal(d.b0, 12000); assert.equal(d.r0, 4); assert.equal(d.perfects, 1);
  assert.ok(unlocked(d, 1) && !unlocked(d, 2) && hasTotem(d, 1));
  assert.equal(cleared(d), 1); assert.match(describe(d), /1\/3/);
  assert.ok(TOTEMS.every(t => t.need <= CONTRACTS.length));
});
