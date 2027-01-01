import test from 'node:test';
import assert from 'node:assert/strict';
import { Watch, clockAt, MAX_SCORE } from '../../games/trench-dawn/js/sim.js';
import { T } from '../../games/trench-dawn/js/tuning.js';
import { planNight, rainAt } from '../../games/trench-dawn/js/night.js';
import { epilogue, CAST } from '../../games/trench-dawn/js/story.js';
import { quiet, run, perform, aimAt, raider, playNight, DT } from './helpers.mjs';

const near = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} is not near ${b}`);

test('the watch runs from two until six, in heavy rain, with a boy of eighteen', () => {
  const w = new Watch({ seed: 3 });
  assert.equal(w.clock, '02:00');
  assert.equal(clockAt(T.nightSec / 2), '04:00');
  assert.equal(clockAt(T.nightSec), '06:00');
  assert.equal(CAST.you.age, 18);
  for (let t = 0; t < T.nightSec * 0.85; t += 10) assert.ok(rainAt(w.plan, t) > 0.5, 'heavy rain all night');
  assert.ok(rainAt(w.plan, T.nightSec) < 0.2, 'rain eases at dawn');
  const q = quiet(); q.t = T.nightSec - 0.1; run(q, 1);
  assert.deepEqual([q.over.won, q.over.why, q.over.clock], [true, 'dawn', '06:00']);
});

test('every night holds every element of the brief', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const plan = planNight(seed), types = plan.ev.map(e => e.type);
    for (const k of ['officerCall', 'raid', 'barrage', 'bleed', 'gas', 'whiff', 'shake', 'voice', 'quiet']) assert.ok(types.includes(k), k);
    assert.ok(plan.ev.every((e, i) => i === 0 || e.t >= plan.ev[i - 1].t));
    const raiders = plan.ev.filter(e => e.type === 'raid').reduce((n, e) => n + e.n, 0);
    assert.ok(raiders > T.startLoaded + T.startSpare, 'more raiders than rounds');
  }
  assert.deepEqual(planNight(9), planNight(9));
  assert.equal(planNight(9, { gasFirst: true }).ev.find(e => e.type === 'gas' || e.type === 'whiff').type, 'gas');
});

test('ten rounds, a bolt to work and a buffer for an early press', () => {
  const w = quiet();
  assert.equal(w.ammo, 10);
  assert.ok(w.cmd('fire'));
  assert.equal(w.ammo, 9);
  assert.equal(w.cmd('fire'), false);
  assert.equal(w.p.buffer, null, 'a press long before the bolt closes is dropped');
  run(w, w.p.bolt - T.inputBufferSec / 2);
  w.cmd('fire');
  run(w, T.inputBufferSec + 0.05);
  assert.equal(w.ammo, 8, 'a press just before the bolt closes still fires');
  run(w, 2);
  assert.ok(w.cmd('reload'));
  run(w, w.p.reload - 0.1); assert.equal(w.p.loaded, 3);
  run(w, 0.2); assert.deepEqual([w.p.loaded, w.p.spare], [5, 3]);
  w.p.loaded = 0; w.p.spare = 0;
  assert.equal(w.cmd('fire'), false);
  assert.ok(w.events.some(e => e.type === 'dry'));
});

test('mounting and dropping take their tuned times, and a shot on the way up is kept', () => {
  const w = quiet();
  w.cmd('down'); run(w, T.dropSec + DT);
  assert.equal(w.p.stance, 0);
  w.cmd('up'); w.cmd('fire');
  run(w, T.mountSec * 1.3);
  assert.equal(w.ammo, 9);
  w.cmd('face', 'left');
  assert.equal(w.p.up, false);
  assert.equal(w.cmd('fire'), false);
});

test('a hit drops a raider, a near miss shakes the party, and wasted rounds are counted', () => {
  const w = quiet();
  const e = raider(w, { n: 3, resolve: 0.5 });
  w.cmd('fire', aimAt(w.targets()[0]));
  assert.equal(e.alive, false); assert.equal(w.stats.hits, 1);
  run(w, 2);
  const t = w.targets()[0];
  w.cmd('fire', aimAt({ x: t.x - 2.2, y: t.y, z: t.z }));
  assert.equal(w.stats.wasted, 0);
  run(w, 2);
  w.cmd('fire', { dir: { x: 0, y: 0.6, z: -0.8 } });
  assert.equal(w.stats.wasted, 1);
});

test('fear widens the spread and shapes in the dark waste rounds', () => {
  const w = quiet();
  const calm = w.spread(); w.morale = 10;
  assert.ok(w.spread() > calm * 1.5);
  w.morale = 80;
  w.phantoms.push({ id: 99, x: 3, z: -20, t: 9, state: 'hide' });
  w.cmd('fire', aimAt(w.targets()[0]));
  assert.equal(w.stats.phantomsShot, 1); assert.equal(w.stats.wasted, 1);
});

test('a flare reveals the field and checks a raid', () => {
  const w = quiet();
  const e = raider(w, { z: -35, state: 'crawl', resolve: 2 });
  const dark = w.visibility(e);
  w.cmd('flare', { x: 0 });
  assert.equal(w.p.flares, T.startFlares - 1);
  run(w, T.flareRiseSec + 0.5);
  assert.ok(w.visibility(e) > dark + 0.3);
  assert.ok(e.raid.resolve < 2);
  run(w, T.flareBurnSec + 1);
  assert.equal(w.flares.length, 0);
});

test('water rises, drowns the stores and harms the officer; the pump and sandbags hold it back', () => {
  const w = quiet();
  const w0 = w.water; run(w, 20);
  assert.ok(w.water > w0);
  w.makeBreach('left');
  const w1 = w.water; run(w, 10);
  assert.ok(w.water - w1 > T.waterBreachPerSec * 10);
  assert.ok(perform(w, 'left', 'fix')); assert.equal(w.breach, null);
  const w2 = w.water;
  perform(w, 'left', 'pump'); run(w, 5); w.cmd('release');
  near(w2 - w.water, T.pumpPerSec * 5, 0.02);

  const dry = quiet(), wet = quiet(); wet.water = 0.75;
  run(dry, 20); const ev = run(wet, 20);
  assert.ok(wet.officer.hp < dry.officer.hp - 5);
  assert.ok(ev.some(e => e.type === 'storesWet') && wet.soak > 0.3);
  perform(dry, 'right', 'search'); perform(wet, 'right', 'search');
  assert.deepEqual([dry.ammo, wet.ammo], [13, 12]);
});

test('the officer teaches, bleeds, can be held together and can die', () => {
  const w = quiet();
  assert.ok(perform(w, 'dugout', 'talk')); assert.ok(w.know.word && !w.know.patrol);
  assert.equal(w.cmd('act', 'talk'), false, 'he must rest between talks');
  run(w, 13); perform(w, 'dugout', 'talk'); assert.ok(w.know.patrol);

  w.bleed();
  let hp = w.officer.hp; run(w, 5); const open = hp - w.officer.hp;
  perform(w, 'dugout', 'press');
  hp = w.officer.hp; run(w, 5);
  assert.ok(hp - w.officer.hp < open * 0.5, 'pressure slows the bleeding');
  hp = w.officer.hp;
  perform(w, 'dugout', 'dress');
  assert.ok(!w.officer.bleeding && w.officer.hp > hp + 10 && w.p.dressings === T.startDressings - 1);

  const d = quiet(); d.officer.hp = 0.5; d.bleed();
  const ev = run(d, 12);
  assert.ok(!d.officer.alive && ev.some(e => e.type === 'officerDied'));
  assert.ok(d.know.word && d.know.patrol, 'his pocket book keeps what he knew');
});

test('morale ebbs; men shake, panic and run unless steadied', () => {
  const w = quiet();
  run(w, 30); assert.ok(w.morale < T.moraleStart - 3);
  w.shake('pike');
  const m = w.morale;
  assert.ok(perform(w, 'left', 'steady'));
  assert.equal(w.men.pike.state, 'ok'); assert.ok(w.morale > m + 3);

  w.panic('finch');
  run(w, T.boltAfterSec + 4.5);
  assert.equal(w.men.finch.state, 'bolting');
  perform(w, 'right', 'steady');
  assert.equal(w.men.finch.state, 'ok');

  w.panic('pike'); run(w, T.boltAfterSec + 4 + T.boltWindowSec + 1);
  assert.equal(w.men.pike.state, 'gone');

  const b = quiet(); run(b, T.collapseSec + 1, w => { w.morale = 0; });
  assert.equal(b.over.why, 'broken');
});

test('the old corporal heeds a boy only once trust is earned', () => {
  const tries = trust => {
    let n = 0;
    for (let s = 1; s <= 40; s++) { const w = quiet({ seed: s }); w.trust = trust; w.shake('finch'); w.cmd('face', 'right'); w.complete('steady'); if (w.men.finch.state === 'ok') n++; }
    return n;
  };
  assert.equal(tries(1), 40);
  assert.ok(tries(0.3) < 32);
});

test('a smell may be nothing; real gas chokes the unmasked', () => {
  const f = quiet(); f.startGas(false, { alarm: true });
  assert.ok(f.gasThreat());
  perform(f, 'right', 'gong');
  assert.equal(f.stats.warnedLine, 0);
  const ev = run(f, T.whiffSec + 1);
  assert.ok(ev.some(e => e.type === 'smellFades')); assert.equal(f.p.health, 100);

  const g = quiet(); g.startGas(true);
  run(g, T.gasWarnSec - 0.2); assert.equal(g.gas.level, 0);
  run(g, 10);
  assert.ok(g.p.health < 80 && g.officer.hp < T.officerStart - 10);

  const s = quiet(); s.startGas(true); s.cmd('mask');
  perform(s, 'dugout', 'fit:officer'); perform(s, 'right', 'gong');
  assert.equal(s.stats.warnedLine, 1);
  const all = run(s, T.gasWarnSec + T.gasHoldSec + T.gasClearSec + 5);
  assert.equal(s.p.health, 100); assert.ok(s.officer.hp > T.officerStart - 5);
  assert.ok(all.some(e => e.type === 'allClear')); assert.equal(s.gas.phase, 'none');
  assert.equal(s.officer.mask, false);
});

test('cover saves you from shells, even a moment late', () => {
  const hit = late => {
    const w = quiet(); w.shell(0, -5);
    if (late === 'early') w.cmd('down');
    run(w, T.shellWarnSec + DT);
    if (typeof late === 'number') { run(w, late); w.cmd('down'); }
    run(w, 0.5);
    return 100 - w.p.health;
  };
  near(hit('early'), T.shellHitDown, 0.1);
  near(hit(T.coverCoyoteSec / 3), T.shellHitDown, 0.1);
  near(hit(null), T.shellHitUp, 0.1);
});

test('the sniper warns before he hits, and mercy and a last sliver soften blows', () => {
  const w = quiet(); w.t = 60;
  const ev = run(w, 60, w => { if (w.p.health < 100) w.cmd('down'); }).map(e => e.type);
  assert.ok(ev.indexOf('sniperWarn') >= 0 && ev.indexOf('sniperWarn') < ev.indexOf('glint') && ev.indexOf('glint') < ev.indexOf('hurt'));
  const m = quiet();
  m.hurt(20, 'shell'); m.hurt(20, 'shell');
  assert.equal(m.p.health, 80);
  m.p.mercy = 0; m.hurt(500, 'shell');
  assert.equal(m.p.health, 6); assert.equal(m.over, null);
});

test('raiders who reach the trench must be fought off or the post falls', () => {
  const w = quiet();
  raider(w, { z: -2.5, state: 'climb' }).t = 0.01; run(w, 0.1);
  assert.equal(w.struggle.side, 'front');
  for (let i = 0; i < T.struggleHits; i++) { w.cmd('fire'); run(w, 0.25); }
  assert.equal(w.struggle, null); assert.equal(w.stats.closeCalls, 1);

  const l = quiet();
  for (let i = 0; i < T.overrunCount; i++) { l.p.health = 100; raider(l, { z: -2.5, state: 'climb' }).t = 0.01; run(l, T.struggleWindowSec + 0.5); }
  assert.equal(l.over.why, 'overrun');

  const b = quiet();
  b.bombs.push({ id: 50, side: 'front', t: T.bombFuseSec + 0.1, x: 0.6, from: { x: 0, z: -15 } });
  run(b, 0.2); assert.equal(b.struggle.kind, 'bomb');
  b.cmd('act', 'strike'); run(b, 3);
  assert.equal(b.p.health, 100);
});

test('a careful sentry reaches dawn; an idle one does not', () => {
  let won = 0;
  for (let i = 0; i < 8; i++) {
    const { w, types } = playNight(1000 + i * 77, {}, {});
    if (w.over.won) won++;
    assert.ok(Number.isInteger(w.over.score) && w.over.score > 0 && w.over.score <= MAX_SCORE);
    assert.ok(types.get('voiceStart') && types.get('gasIn') && types.get('repelled'));
    const ep = epilogue(w);
    assert.ok(ep.title && ep.paras.length >= 3 && ep.paras.every(p => p && !/undefined|null|NaN/.test(p)));
  }
  assert.ok(won >= 7, `won ${won} of 8`);
  for (let i = 0; i < 4; i++) assert.equal(playNight(50 + i, { passive: true }).w.over.won, false);
});

test('the same seed and the same hands give the same night', () => {
  const a = playNight(4242).w, b = playNight(4242).w;
  assert.deepEqual(a.over, b.over); assert.deepEqual(a.stats, b.stats);
});

test('state stays inside its bounds under careless play', () => {
  for (const seed of [5, 6, 7]) playNight(seed, { skill: 0.4, each: w => {
    assert.ok(w.p.health >= 0 && w.p.health <= 100 && w.morale >= 0 && w.morale <= 100 && w.water >= 0 && w.water <= 1);
    assert.ok(w.p.loaded >= 0 && w.p.loaded <= T.magSize && w.p.spare >= 0 && w.p.flares >= 0 && w.p.dressings >= 0);
    assert.ok(w.officer.hp >= 0 && w.officer.hp <= 100 && w.gas.level >= 0 && w.gas.level <= 1);
  } });
});

test('every ending has words', () => {
  for (const why of ['gas', 'broken', 'overrun', 'shell', 'sniper', 'open', 'bomb', 'raider', 'struggle']) {
    const w = quiet(); w.finish(false, why);
    const ep = epilogue(w); assert.ok(ep.title && ep.paras[0].length > 20, why);
  }
});
