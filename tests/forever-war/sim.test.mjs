import test from 'node:test';
import assert from 'node:assert/strict';
import { T, DIFFICULTY } from '../../games/forever-war/js/tuning.js';
import { World } from '../../games/forever-war/js/world.js';
import { Sim, blankInput } from '../../games/forever-war/js/sim.js';
import { Bot } from '../../games/forever-war/js/bot.js';
import { makeWorld } from '../../games/forever-war/js/maps.js';
import { Ride, Transit, Command, Task } from '../../games/forever-war/js/modes.js';
import * as C from '../../games/forever-war/js/campaign.js';
import { pickTier, Governor } from '../../games/forever-war/js/gfx/quality.js';
import { fitFov } from '../../games/forever-war/js/util.js';

const H = 1 / 60;
const field = (o = {}, build) => { const W = new World({ id: 'test', bounds: [-100, -100, 100, 100] }); W.at('start', 0, 0, 0); build?.(W); return new Sim(W, o); };
const run = (s, sec, inp = {}) => { const i = { ...blankInput(), ...inp }; for (let k = 0; k < Math.round(sec / H); k++) s.step(H, i); return s.events.splice(0).map(e => e.type); };
const tap = (s, k, inp = {}) => [...run(s, H, { ...inp, [k]: true }), ...run(s, H, inp)];

test('walking reaches full speed within the acceleration time and stops promptly', () => {
  const s = field();
  run(s, T.accelS + 0.05, { mz: 1 });
  assert.ok(Math.abs(s.p.speed - T.walkMps) < 0.1);
  run(s, T.stopS + 0.05);
  assert.ok(s.p.speed < 0.05);
  run(s, 0.5, { mz: 1, sprint: true });
  assert.ok(Math.abs(s.p.speed - T.sprintMps) < 0.1);
});

test('jump peaks at the tuned height and time; releasing early cuts it', () => {
  const s = field(); let top = 0, at = 0;
  for (let k = 0; k < 60; k++) { run(s, H, { jump: true }); if (s.p.y > top) { top = s.p.y; at = s.t; } }
  assert.ok(Math.abs(top - T.jumpHeightM) < 0.08, `apex ${top}`);
  assert.ok(Math.abs(at - T.jumpApexS) < 0.05, `apex at ${at}`);
  const q = field(); let low = 0; tap(q, 'jump');
  for (let k = 0; k < 60; k++) { run(q, H); low = Math.max(low, q.p.y); }
  assert.ok(low < top * 0.7);
});

test('coyote time and jump buffering forgive mistimed presses', () => {
  const ledge = W => W.deck(-5, -5, 5, 1, 3);
  for (const [late, ok] of [[T.coyoteMs / 2000, true], [T.coyoteMs / 1000 + 0.1, false]]) {
    const s = field({}, ledge);
    while (s.p.ground) run(s, H, { mz: 1 });
    run(s, late, { mz: 1 });
    assert.equal(tap(s, 'jump', { mz: 1 }).includes('jump'), ok);
  }
  const s = field(); s.p.y = 0.5; s.p.ground = false; s.p.vy = -6;
  assert.ok([...tap(s, 'jump'), ...run(s, 0.1)].includes('jump'));
});

test('dodge grants invulnerability and respects its cooldown', () => {
  const s = field();
  assert.ok(tap(s, 'dodge').includes('dodge'));
  assert.equal(s.hurt(20, 'x'), 0);
  run(s, T.dodgeS);
  assert.ok(tap(s, 'dodge').includes('deny'));
  assert.ok(s.hurt(20, 'x') > 0);
  assert.equal(s.hurt(20, 'x'), 0, 'mercy window');
  run(s, T.dodgeCooldownS);
  assert.ok(tap(s, 'dodge').includes('dodge'));
});

test('a dodge pressed just before the cooldown ends still fires', () => {
  const s = field(); s.p.dodgeCd = T.actionBufferMs / 2000;
  assert.ok([...tap(s, 'dodge'), ...run(s, 0.2)].includes('dodge'));
});

test('last stand and regeneration', () => {
  const s = field();
  s.hurt(500, 'x'); assert.ok(!s.p.dead && s.p.hp === 4);
  run(s, T.regenDelayS - 0.2); assert.equal(s.p.hp, 4);
  run(s, 10); assert.equal(s.p.hp, T.regenCap);
  s.p.hp = 10; s.hurt(50, 'x'); assert.ok(s.p.dead);
});

test('laser overheats, locks out and recovers', () => {
  const s = field({ weapon: 'laser' });
  assert.ok(run(s, 1 / T.laserHeatPerS + 0.1, { fire: true }).includes('overheat'));
  run(s, 0.2, { fire: true }); assert.equal(s.beam, null);
  run(s, T.overheatLockS + 1);
  run(s, 0.1, { fire: true }); assert.ok(s.beam);
});

test('rifle reloads after its magazine and grenades recharge', () => {
  const s = field({ weapon: 'rifle' });
  const ev = run(s, T.rifleIntervalS * T.rifleMag + 0.3, { fire: true });
  assert.equal(ev.filter(e => e === 'shot').length, T.rifleMag); assert.ok(ev.includes('reload'));
  run(s, T.reloadS); assert.equal(s.p.ammo, T.rifleMag);
  const g = field({ weapon: 'laser' });
  tap(g, 'alt', { pitch: -0.2 }); assert.equal(g.p.nades, T.grenadeMax - 1);
  assert.ok(run(g, T.grenadeRegenS + 0.1).includes('boom')); assert.equal(g.p.nades, T.grenadeMax);
});

test('blade combo finisher, block and parry', () => {
  const s = field({ weapon: 'sword' }), e = s.spawn('dummy', 0, 2, { hp: 1000 });
  const hits = [];
  for (let i = 0; i < 3; i++) { const hp = e.hp; tap(s, 'fire'); hits.push(hp - e.hp); run(s, T.meleeIntervalS + 0.05); }
  assert.deepEqual(hits.map(Math.round), [T.meleeDamage, T.meleeDamage, Math.round(T.meleeDamage * T.finisherMul)]);
  run(s, 1); run(s, 0.05, { alt: true });
  assert.equal(s.hurt(20, 'x', e), 0);
  run(s, T.parryS + 0.1, { alt: true });
  assert.ok(Math.abs(s.hurt(20, 'x', e) - 20 * T.blockMul) < 1e-6);
});

test('enemies telegraph, miss their first shots and take turns', () => {
  const s = field({ god: true });
  for (let i = 0; i < 8; i++) s.spawn('tsoldier', -10 + i * 3, 15, { wave: true });
  let most = 0, first = null, fired = null; const misses = [];
  for (let k = 0; k < 600; k++) {
    s.step(H, blankInput());
    most = Math.max(most, s.ents.filter(e => e.st === 'wind').length);
    for (const e of s.events.splice(0)) { if (e.type === 'windup') first ??= s.t; if (e.type === 'efire') { fired ??= s.t; misses.push(!!s.shots.at(-1).miss); } }
  }
  assert.ok(most <= T.attackTokens && most > 0);
  assert.ok(fired - first >= T.windupS - 0.03);
  assert.deepEqual(misses.slice(0, 3), [true, true, false]);
});

test('difficulty and the technology gap scale damage', () => {
  const take = o => field(o).hurt(10, 'x');
  assert.ok(take({ diff: 'story' }) < take({}) && take({}) < take({ diff: 'hard' }));
  assert.ok(take({ gap: 0.3 }) > take({}));
  assert.equal(take({ diff: 'hard' }), 10 * DIFFICULTY.hard.dmg);
});

test('rally heals once per cooldown; peers lend fire and hands', () => {
  const s = field(); s.p.hp = 62;
  tap(s, 'rally'); assert.equal(s.p.hp, 62 + T.rallyHeal);
  assert.ok(tap(s, 'rally').includes('deny'));
  const e = s.spawn('tsoldier', 0, 20);
  assert.ok(s.peerFire({ x: 3, z: 0 }, { x: 0, z: 20 })); assert.ok(e.hp < e.maxHp);
  const time = peers => { const q = field(); for (let i = 0; i < peers; i++) q.peers.set(i, { x: 1, z: 1 }); q.setObjective({ t: 'use', items: [{ at: [0, 1], label: 'x', hold: 2 }] }); while (!q.obj.done) run(q, H, { use: true }); return q.t; };
  assert.ok(time(2) < time(0) * 0.6);
});

test('holding fire is rewarded and slipping is noticed', () => {
  const s = field({ weapon: 'laser' });
  s.setObjective({ t: 'hold', time: 3, spawn: [['grazer', 1, [0, 8]]] });
  const e = s.foes()[0]; e.calm = true;
  s.damage(e, 20, 'beam');
  assert.ok(run(s, 0.1).includes('slip'));
  assert.ok(run(s, 3).includes('complete'));
});

test('the simulation is deterministic', () => {
  const go = () => { const s = new Sim(makeWorld('tet'), { weapon: 'laser2', suit: true, seed: 5 }), b = new Bot(s); s.setObjective({ t: 'fight', waves: [[['tsoldier', 3, 'f1']]] }); for (let i = 0; i < 900; i++) s.step(H, b.step(H)); return [s.p.x, s.p.z, s.p.hp, s.kills]; };
  assert.deepEqual(go(), go());
});

const auto = m => { const i = blankInput(); for (let k = 0; k < 60 * 200 && !m.done && !m.failed; k++) { Object.assign(i, blankInput()); m.auto(i); m.step(H, i); } return m; };
const idle = m => { for (let k = 0; k < 60 * 200 && !m.done && !m.failed; k++) m.step(H, blankInput()); return m; };

test('rides can be finished and crashes cost health', () => {
  const r = auto(new Ride({ speed: 30, len: 900 }));
  assert.ok(r.done && r.passed > r.gates / 2);
  const c = new Ride({ speed: 30, len: 900 }); c.things = [{ k: 'rock', x: 0, y: 0, z: 20, r: 2 }];
  idle(c); assert.equal(c.hp, 100 - T.rideHitCost);
});

test('drifting low in transit costs years; riding high saves them', () => {
  const fly = mz => { const m = new Transit({ years: 10, subj: 1 }); for (let k = 0; k < 3000; k++) m.step(H, { ...blankInput(), mz }); return m; };
  assert.ok(fly(-1).drift > 0.2 && fly(1).drift < -0.1);
  const good = auto(new Transit({ years: 10, subj: 1 }));
  assert.ok(Math.abs(good.drift) < 0.15 && good.bonus > 150);
  assert.ok(Math.abs(good.earth - 10) < 1e-6 && Math.abs(good.felt - 1) < 1e-6);
});

test('the command table can be won and lost', () => {
  const def = { waves: [[{ n: 4 }], [{ n: 2, kind: 'split' }, { n: 1, kind: 'cruiser' }]], lasers: 4, interceptors: 6 };
  assert.ok(auto(new Command(def)).done);
  assert.ok(idle(new Command(def)).failed);
});

test('every task kind completes', () => {
  for (const d of [{ kind: 'gauge' }, { kind: 'balance' }, { kind: 'hold', target: 0.6 }, { kind: 'mash' }, { kind: 'seq' }, { kind: 'code', code: '90' }, { kind: 'pick', budget: 10, items: [{ cost: 5 }, { cost: 8 }] }]) assert.ok(auto(new Task(d)).done, d.kind);
  const t = new Task({ kind: 'pick', budget: 10, items: [{ cost: 8 }, { cost: 8 }] }); t.press(0); t.press(1);
  assert.equal(t.chosen.size, 1);
});

test('campaign clocks, pay and the cost of arriving late', () => {
  const ch = { year: 2189, subj: 4, scale: 15, gap: 0.1, alien: 0.5 }, s = C.fresh(), late = C.fresh();
  assert.ok(Math.abs(C.backPay(ch, s) - 892746012) < 2);
  assert.equal(C.backPay({ year: 2024 }, s), 32000);
  assert.equal(C.money({ year: 3143 }, 0), 'worthless');
  C.addDrift(late, 1);
  assert.equal(C.clocks(ch, late).year, 2204); assert.equal(C.clocks(ch, late).age, C.clocks(ch, s).age);
  assert.ok(C.backPay(ch, late) > C.backPay(ch, s) && C.techGap(ch, late) > C.techGap(ch, s) && C.alienation(ch, late) > C.alienation(ch, s));
  for (let i = 0; i < 20; i++) C.addDrift(late, 1);
  assert.ok(C.techGap(ch, late) <= T.gapMax && C.validSave(late));
  assert.ok(Math.abs(C.gamma(0.6) - 1.25) < 1e-9);
});

test('saves validate and track progress', () => {
  const s = C.fresh(); C.markDone(s, 3); C.markDone(s, 26);
  assert.ok(C.isDone(s, 3) && C.isDone(s, 26) && !C.isDone(s, 4)); assert.equal(C.doneCount(s), 2);
  C.adjust(s, { bond: 500, flag: 2 }); assert.equal(s.bond, 100); assert.ok(C.hasFlag(s, 2) && C.validSave(s));
  assert.ok(!C.validSave({ ...s, ch: 99 }) && !C.validSave({ ...s, x: 1 }) && !C.validSave(null));
  const base = { time: 300, par: 300, deaths: 0, kills: 5, bonus: 0, hp: 80 };
  assert.ok(C.chapterScore(base) > C.chapterScore({ ...base, deaths: 2 }));
});

test('a guard can be raised out of a strike', () => {
  const s = field({ weapon: 'sword' });
  tap(s, 'fire'); assert.equal(s.p.st, 'strike');
  run(s, T.blockCancelS + 0.02, { alt: true });
  assert.ok(s.p.block);
});

test('duelists guard, answer repeated blows, chain attacks and back off', () => {
  const s = field({ weapon: 'sword', god: true }), e = s.spawn('ghost', 0, 2, { hp: 2000, wave: true }); e.cd = 99;
  const hit = () => { const hp = e.hp; s.p.cd = 0; s.p.combo = 0; tap(s, 'fire'); e.x = 0; e.z = 2; return hp - e.hp; };
  for (let i = 0; i < T.riposteHits - 1; i++) assert.ok(Math.abs(hit() - T.meleeDamage * e.d.guard) < 1e-6);
  assert.notEqual(e.st, 'wind');
  hit(); run(s, 0.05); assert.equal(e.st, 'wind', 'riposte');
  e.chain = 1;
  assert.ok(run(s, T.meleeWindupS + 0.4).includes('windup'), 'a second blow follows');
  while (e.st !== 'swing') run(s, H);
  assert.ok(Math.abs(hit() - T.meleeDamage) < 1e-6, 'open while recovering');
  run(s, T.duelRecoverS + 0.05); assert.ok(e.back > 0);
  run(s, 0.05, { alt: true }); s.god = false;
  assert.equal(s.hurt(10, 'x', e), 0); assert.equal(e.st, 'stun');
  run(s, T.parryStunS - 0.1); assert.equal(e.st, 'stun');
});

test('the shark turns blows aside until it commits, and rages when wounded', () => {
  const s = field({ weapon: 'harpoon', god: true, rules: { swim: 16 } }), e = s.spawn('shark', 0, 20, { wave: true }); e.cd = 1;
  run(s, 0.1);
  const hit = () => { const hp = e.hp; s.damage(e, 100, 'arrow'); return [hp - e.hp, s.events.splice(0).map(v => v.type)]; };
  let [d, ev] = hit(); assert.ok(Math.abs(d - 100 * T.bossHideMul) < 1e-6 && ev.includes('glance'));
  const seen = new Set(); for (let k = 0; k < 600 && e.st !== 'reel'; k++) { run(s, H); seen.add(e.st); }
  assert.ok(seen.has('wind') && seen.has('charge') && e.st === 'reel');
  [d, ev] = hit(); assert.ok(Math.abs(d - 100 * T.bossOpenMul) < 1e-6 && ev.includes('weak'));
  e.hp = e.maxHp * T.bossRageAt - 1;
  ev = run(s, 12); assert.ok(ev.includes('rage')); assert.ok(ev.filter(v => v === 'charge').length >= 2);
});

test('waves pause, shooters out of view hold off, passive foes never fire', () => {
  const s = field({ god: true });
  s.setObjective({ t: 'fight', waves: [[['target', 1, [0, 10]]], [['target', 1, [0, 10]]]] });
  s.kill(s.foes()[0], 'beam'); run(s, T.waveGapS - 0.1); assert.equal(s.foes().length, 0);
  run(s, 0.2); assert.equal(s.foes().length, 1);
  const b = field({ god: true }), e = b.spawn('tturret', 0, -20, { wave: true }); e.cd = 0;
  assert.ok(!run(b, T.offscreenHoldS - 0.2).includes('windup'));
  assert.ok(run(b, 0.5).includes('windup'));
  const q = field({ god: true }); q.spawn('drone', 0, 20, { wave: true, passive: true });
  assert.ok(!run(q, 8).includes('windup'));
});

test('creatures on the field join a fight, captives slip once, bubbles pass over a crouch', () => {
  const s = field(); s.spawnGroup(['grazer', 3, [0, 10]]);
  s.setObjective({ t: 'fight', adopt: true, waves: [[['grazer', 6, [0, 10]]]] });
  assert.equal(s.foes().length, 3); assert.equal(s.obj.need, 3);
  const c = field(); c.setObjective({ t: 'fight', waves: [[['captive', 1, [0, 2], 0, { slips: 1 }]]] });
  const e = c.foes()[0]; e.frozen = true;
  assert.ok(run(c, 0.7, { use: true }).includes('slipped'));
  e.burst = 0; assert.ok(run(c, 0.7, { use: true }).includes('caught'));
  const bubbles = duck => { const q = field(); q.setObjective({ t: 'wait', time: 30, hazard: { kind: 'bubbles', from: [0, 60], every: 20, first: 1.5 } }); if (duck) tap(q, 'crouch'); const ev = run(q, 6); assert.ok(ev.indexOf('warn') < ev.indexOf('hazard')); return q.p.hp; };
  assert.ok(bubbles(false) < 100); assert.equal(bubbles(true), 100);
});

test('standing bends the fight both ways', () => {
  const mid = C.standing(C.fresh()), hi = C.standing({ trust: 100, bond: 100, mercy: 100 }), lo = C.standing({ trust: 0, bond: 0, mercy: 0 });
  assert.deepEqual(mid, { ally: 1, regen: 1, rally: 1 });
  assert.ok(hi.ally > 1 && hi.regen > 1 && hi.rally < 1 && lo.ally < 1 && lo.regen < 1 && lo.rally > 1);
  const s = field(); s.rallyMul = hi.rally; tap(s, 'rally'); assert.ok(s.p.rallyCd < T.rallyCooldownS);
});

test('phones get a lighter tier and the governor respects a 30 fps cap', () => {
  assert.equal(pickTier('SwiftShader'), 'min'); assert.equal(pickTier('Apple GPU', true), 'medium'); assert.equal(pickTier('Mali-G52', true), 'low'); assert.equal(pickTier('NVIDIA'), 'high');
  const feed = (g, dt, sec) => { const out = []; for (let t = 0; t < sec; t += dt) { const r = g.sample(dt); if (r) out.push(r); } return out; };
  const slow = new Governor(); assert.ok(feed(slow, 0.05, 20).includes('down'));
  const capped = new Governor(); assert.ok(!feed(capped, 1 / 30, 30).includes('down')); assert.equal(capped.dyn, 1);
  assert.ok(feed(capped, 0.08, 20).includes('down'));
  assert.deepEqual(feed(new Governor(), 1 / 60, 10), []);
  assert.equal(fitFov(58, 16 / 9), 58); assert.ok(fitFov(58, 0.46) > 70);
});
