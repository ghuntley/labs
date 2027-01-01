import test from 'node:test';
import assert from 'node:assert/strict';
import { Arena, needsTarget, SLOT, kit } from '../../games/orc-gladiators/js/sim.js';
import { CLASSES, COMMON, FOES, SKILLS, WAVES, BUFFS, TRINKETS, BOONS, TALENT_LEVELS, MAX_LEVEL, tierOf } from '../../games/orc-gladiators/js/data.js';
import { T, F } from '../../games/orc-gladiators/js/tuning.js';
import { Game, noInput } from '../../games/orc-gladiators/js/game.js';
import { inShape, dist } from '../../games/orc-gladiators/js/util.js';
import { blankSave, validSave, captureRun, restoreRun, validRun } from '../../games/orc-gladiators/js/save.js';

const run = (sim, s) => { for (let i = 0; i < Math.round(s * T.simHz); i++) sim.step(); };
function duel(cls = 0, type = 'ogre', d = 2.5, wave = 8) {
  const sim = new Arena({ seed: 3, wave }); sim.level = 12;
  const h = sim.addHero(cls); Object.assign(h, { talents: [-1, -1, -1], boons: [], trinkets: [], weapon: 0, armorR: 0, x: 0, z: 0, face: 0 }); sim.recalc(h); h.hp = h.maxHp; h.res = 100;
  sim.phase = 'fight'; sim.queue = [{ type: 'wolf', gate: 0, wait: 1 }]; sim.spawnT = 1e9;
  const f = sim.addMob(type, 0, d + FOES[type].r); f.maxHp = f.hp = 1e6; f.lock = 1e9; f.face = Math.PI;
  h.target = f.id; sim.events.length = 0;
  return { sim, h, f };
}

test('content is consistent', () => {
  assert.equal(WAVES.length, 12);
  for (const [i, v] of WAVES.entries()) for (const w of v) {
    assert.equal(!!w.boss, i % 3 === 2, w.name);
    for (const [f] of w.foes) assert.ok(FOES[f], f);
    if (w.boss) assert.ok(FOES[w.boss].boss);
  }
  assert.ok(FOES[WAVES[11][0].boss].final);
  for (const f of Object.values(FOES)) { for (const s of f.skills || []) assert.ok(SKILLS[s], s); if (f.onHit) assert.ok(BUFFS[f.onHit]); }
  for (const [k, s] of Object.entries(SKILLS)) { assert.ok(s.wind >= 0.7, `${k} warns long enough`); if (s.effect) assert.ok(BUFFS[s.effect]); if (s.add) assert.ok(FOES[s.add]); }
  for (const c of CLASSES) {
    assert.equal(c.abilities.length, 6); assert.equal(c.talents.length, TALENT_LEVELS.length);
    for (const a of c.abilities) { if (a.buff) assert.ok(BUFFS[a.buff]); if (a.dot) assert.ok(BUFFS[a.dot]); assert.ok(a.lvl <= MAX_LEVEL); }
  }
  assert.equal(kit(0)[SLOT.roll].id, 'roll'); assert.equal(kit(0).length, 10); assert.equal(COMMON.length, 4);
});

test('every ability of every class does something', () => {
  CLASSES.forEach((C, cls) => C.abilities.forEach((a, slot) => {
    const { sim, h, f } = duel(cls, 'footman', C.melee ? 2 : 10);
    h.cp = 5; h.hp = h.maxHp / 2;
    assert.ok(sim.use(h, slot, f.id), `${a.id}: ${sim.check(h, slot, f.id)}`);
    run(sim, 2.5);
    const did = f.hp < f.maxHp || h.hp > h.maxHp / 2 || h.buffs.length || sim.zones.length || sim.units.some(u => u.master === h.id) || f.buffs.length;
    assert.ok(did, a.id);
    if (a.cd) assert.ok(h.cds[slot] > 0, a.id);
  }));
});

test('every talent can be learned and played', () => {
  for (let cls = 0; cls < 4; cls++) for (const pick of [0, 1]) {
    const sim = new Arena({ seed: 11 + cls, wave: 10, quick: true });
    const h = sim.addHero(cls, { bot: true, pilot: true }); h.talents = [pick, pick, pick]; sim.recalc(h); sim.fillBots();
    run(sim, 25);
    assert.ok(h.meter.dmg + h.meter.heal > 0);
  }
});

test('refusals name their reason', () => {
  const { sim, h, f } = duel(0);
  h.res = 0; assert.equal(sim.check(h, 2, f.id), 'Not enough rage');
  assert.equal(sim.check(h, 0, 0), 'No target');
  f.z = 20; assert.equal(sim.check(h, 0, f.id), 'Out of range');
  sim.level = 1; assert.equal(sim.check(h, 5, f.id), 'Requires level 7');
  assert.equal(sim.check(h, SLOT.potion, 0), 'Already at full health');
  sim.addBuff(h, 'dazed', 1); assert.equal(sim.check(h, 0, f.id), 'You are stunned');
});

test('the global cooldown queues a press inside the window only', () => {
  for (const [left, queued] of [[T.queueMs / 1000 - 0.05, true], [T.queueMs / 1000 + 0.1, false]]) {
    const { sim, h, f } = duel(0);
    assert.ok(sim.use(h, 0, f.id)); h.gcd = left; sim.events.length = 0;
    assert.equal(sim.use(h, 0, f.id), queued);
    run(sim, 1);
    assert.equal(sim.events.filter(e => e.e === 'act').length, queued ? 1 : 0);
    // and through the controller
    const d = duel(0), g = new Game(d.sim, d.h);
    assert.ok(g.use(0)); d.h.gcd = left; g.update(0.001, noInput(), 0);
    assert.equal(g.use(0), queued);
    let acts = 0; for (let i = 0; i < 60; i++) acts += g.update(1 / 60, noInput(), 0).filter(e => e.e === 'act').length;
    assert.equal(acts, queued ? 1 : 0);
  }
  const { sim, h } = duel(0), g = new Game(sim, h);
  g.use(0); g.update(0.001, noInput(), 0); h.gcd = 0.2; g.use(0); g.clearInput();
  let acts = 0; for (let i = 0; i < 30; i++) acts += g.update(1 / 60, noInput(), 0).filter(e => e.e === 'act').length;
  assert.equal(acts, 0, 'pausing drops the queued press');
});

test('moving cancels a cast; interrupts stop kickable casts and pay', () => {
  const { sim, h, f } = duel(3, 'priest', 10), g = new Game(sim, h);
  assert.ok(g.use(0)); assert.ok(h.cast);
  g.update(1 / 60, { ...noInput(), z: 1 }, 0); assert.equal(h.cast, null);
  assert.equal(g.use(0), false);
  f.cast = { id: 'mendfoe', t: 0.5, dur: 2.2, tid: f.id, kick: true };
  const fav = sim.favour;
  assert.ok(g.use(SLOT.lash)); assert.equal(f.cast, null); assert.equal(sim.stats.interrupts, 1); assert.ok(sim.favour > fav); assert.ok(sim.buff(f, 'silenced'));
  f.cast = { id: 'slam', t: 0, dur: 1.5, tid: h.id, kick: false };
  assert.equal(sim.interrupt(f, h), false);
});

test('telegraphs hurt those inside, spare those outside, and reward a late evade', () => {
  const blast = (setup) => {
    const d = duel(0, 'ogre', 3); d.h.inv = 0;
    d.sim.teles.push({ id: 999, src: d.f.id, sk: 'boulder', shape: 'circle', x: 0, z: 0, a: 0, r: 5, w: 0, arc: 0, inner: 0, t: 1.49, dur: 1.5, tid: d.h.id });
    setup(d); d.sim.step(); return d;
  };
  assert.ok(blast(() => {}).h.hp < blast(() => {}).h.maxHp);
  const out = blast(d => { d.h.x = 8; }); assert.equal(out.h.hp, out.h.maxHp); assert.equal(out.sim.stats.dodges, 1);
  const edge = blast(d => { d.h.x = 4.9; }); assert.equal(edge.h.hp, edge.h.maxHp, 'grace at the rim');
  const perfect = blast(d => d.sim.use(d.h, SLOT.roll, 0)); assert.equal(perfect.h.hp, perfect.h.maxHp); assert.ok(perfect.sim.buff(perfect.h, 'second'));
  assert.ok(inShape({ shape: 'cone', x: 0, z: 0, a: 0, r: 10, arc: 1 }, 0, 5)); assert.ok(!inShape({ shape: 'cone', x: 0, z: 0, a: 0, r: 10, arc: 1 }, 0, -5));
  assert.ok(inShape({ shape: 'line', x: 0, z: 0, a: 0, r: 10, w: 2 }, 0.5, 5)); assert.ok(!inShape({ shape: 'ring', x: 0, z: 0, r: 10, inner: 4 }, 0, 2));
});

test('fallen allies rise beside a friend; a full wipe ends the run', () => {
  const { sim, h } = duel(0); const o = sim.addHero(1); o.x = 1; o.z = 0;
  sim.kill(o, null); run(sim, T.reviveChannelS + 0.2);
  assert.equal(o.dead, false); assert.ok(Math.abs(o.hp / o.maxHp - 0.5) < 0.02);
  sim.kill(o, null); sim.kill(h, null); sim.step();
  assert.equal(sim.phase, 'lost');
});

test('the quartermaster, boons and talents', () => {
  const sim = new Arena({ seed: 2 }), h = sim.addHero(0);
  assert.equal(sim.buy(h, 'weapon'), false);
  h.gold = 5000; const p = h.s.power;
  assert.ok(sim.buy(h, 'weapon')); assert.ok(sim.buy(h, 'weapon')); assert.ok(h.s.power > p); assert.equal(tierOf(h.weapon), 1);
  for (let i = 0; i < 3; i++) assert.ok(sim.buy(h, 'trinket', i));
  assert.equal(sim.buy(h, 'trinket', 3), false); assert.ok(sim.sell(h, 0)); assert.ok(sim.buy(h, 'trinket', 3));
  assert.equal(sim.learn(h, 0, 0), false); sim.gainXp(2000); assert.ok(sim.learn(h, 0, 1)); assert.ok(sim.has(h, 'massacre'));
  h.offer = sim.rollOffer(0); assert.equal(new Set(h.offer).size, 3); assert.ok(sim.choose(h, 0)); assert.equal(sim.choose(h, 0), false);
  sim.startWave(); assert.equal(sim.buy(h, 'armor'), false); assert.equal(sim.learn(h, 0, 0), false);
  assert.ok(TRINKETS.length >= 10 && BOONS.length >= 12);
});

test('a full favour meter brings the roar', () => {
  const { sim, h } = duel(0); sim.addFavour(200, h);
  assert.ok(sim.buff(h, 'roar')); assert.equal(sim.roars, 1); assert.equal(sim.favour, 0);
});

test('movement is the same at 30, 60 and 144 fps', () => {
  const res = [30, 60, 144].map(fps => {
    const sim = new Arena({ seed: 1 }), h = sim.addHero(0); h.x = h.z = 0; sim.phaseT = 99;
    const g = new Game(sim, h), dt = 1 / fps; let top = 0;
    g.jump();
    for (let i = 0; i < fps; i++) { g.update(dt, { ...noInput(), z: 1 }, 0); top = Math.max(top, g.y); }
    return { z: h.z, top };
  });
  for (const r of res) { assert.ok(Math.abs(r.z - res[1].z) < 0.2, JSON.stringify(res)); assert.ok(Math.abs(r.top - T.jumpHeightM) < 0.06); }
  assert.ok(Math.abs(res[1].z - T.runSpeedMps) < 0.5);
});

test('jump buffering, evade distance and the arena wall', () => {
  const sim = new Arena({ seed: 1 }), h = sim.addHero(0); h.x = h.z = 0; h.face = 0; sim.phaseT = 99;
  const g = new Game(sim, h), dt = 1 / 120, step = (s, i = {}) => { for (let t = 0; t < s; t += dt) g.update(dt, { ...noInput(), ...i }, 0); };
  g.jump(); step(0.1); g.jump(); step(1); assert.equal(g.stats.jumps, 1, 'an early press expires');
  g.jump(); step(dt); while (!(g.vy < 0 && g.y < 0.3)) step(dt);
  g.jump(); step(0.15); assert.equal(g.stats.jumps, 3, 'a late press is kept');
  step(1); g.jump(); g.clearInput(); step(0.1); assert.equal(g.stats.jumps, 3);
  assert.ok(g.use(SLOT.roll)); step(1);
  assert.ok(h.z >= T.rollDistM - 0.2 && h.z < T.rollDistM + 1, `rolled ${h.z}`);
  step(6, { z: 1 }); assert.ok(Math.hypot(h.x, h.z) <= T.arenaRadiusM + 1e-6);
  h.pilot = true; h.x = 0; h.z = -T.arenaRadiusM - 0.5; sim.step();
  assert.ok(Math.hypot(h.x, h.z) <= T.arenaRadiusM + 1e-6, 'the autopilot is held inside too');
});

test('tab targeting walks the enemies in front first', () => {
  const { sim, h, f } = duel(2, 'wolf', 8); h.target = 0;
  const behind = sim.addMob('wolf', 0, -6), other = sim.addMob('wolf', 3, 14);
  const g = new Game(sim, h);
  assert.equal(g.tab(0), f); assert.equal(g.tab(0), other); assert.equal(g.tab(0), behind); assert.equal(g.tab(0), f);
  g.select(0); assert.ok(g.use(0, 0)); assert.equal(h.target, f.id);
  g.select(0); F.autoTarget = false; h.gcd = 0; assert.equal(g.use(0, 0), false); F.autoTarget = true;
  assert.ok(needsTarget(h.kit[0]));
});

test('a charge carries the player to the target', () => {
  const { sim, h, f } = duel(0, 'footman', 15), g = new Game(sim, h);
  assert.ok(g.use(1));
  for (let i = 0; i < 60; i++) g.update(1 / 60, noInput(), 0);
  assert.ok(dist(h, f) < 3.5); assert.ok(f.hp < f.maxHp);
});

test('runs save and restore', () => {
  assert.ok(validSave(blankSave())); assert.equal(validSave({ ...blankSave(), x: 1 }), false); assert.equal(validSave({ ...blankSave(), far: 13 }), false);
  const sim = new Arena({ seed: 4, wave: 6 }), h = sim.addHero(2); h.offer = sim.rollOffer(); h.skin = 3; sim.score = 1230;
  const r = JSON.parse(JSON.stringify(captureRun(sim, h)));
  assert.ok(validRun(r)); assert.ok(validSave({ ...blankSave(), run: r }));
  assert.equal(validRun({ ...r, trinkets: [1, 1] }), false); assert.equal(validRun({ ...r, plan: r.plan.map(() => 5) }), false);
  const b = restoreRun(r, 9, 'You');
  assert.deepEqual(captureRun(b.sim, b.me), r); assert.equal(b.me.maxHp, h.maxHp);
});

test('the same seed plays the same fight, and a capable warband can win', () => {
  const play = (seed, o = {}) => {
    const sim = new Arena({ seed, ...o }); sim.addHero(seed % 4, { bot: true, pilot: true }); sim.fillBots();
    while (sim.phase !== 'won' && sim.phase !== 'lost' && sim.t < 2400) { sim.step(); sim.events.length = 0; for (const u of sim.units) assert.ok(Number.isFinite(u.x + u.z + u.hp)); }
    return sim;
  };
  const a = play(5, { quick: true }), b = play(5, { quick: true });
  assert.equal(a.phase, 'won'); assert.equal(a.score, b.score); assert.equal(a.t, b.t);
  assert.equal(a.finalScore() % 10, 0);
  const full = play(100, { diff: 0 });
  assert.equal(full.phase, 'won'); assert.ok(full.level >= 11); assert.ok(full.t > 300 && full.t < 1500, `${full.t}s`);
});

test('an idle warband on its own eventually falls', () => {
  const sim = new Arena({ seed: 3, wave: 6, party: 1, diff: 2 }); const h = sim.addHero(2); sim.setReady(h);
  run(sim, 240); assert.equal(sim.phase, 'lost'); assert.ok(h.lastHurt);
});
