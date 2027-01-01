import test from 'node:test';
import assert from 'node:assert/strict';
import { T, F } from '../../games/ghost-driver/js/tuning.js';
import { Game } from '../../games/ghost-driver/js/sim.js';
import { Autopilot } from '../../games/ghost-driver/js/pilot.js';
import * as Road from '../../games/ghost-driver/js/road.js';

const H = 1 / 120;
function fresh(o = {}) {
  const g = new Game({ seed: 5, ...o, opts: { introSec: 0, noCops: true, ...o.opts } });
  g.cleared = () => true; g.rifts = []; g.cars = [];
  g.step(H, {}); g.events.length = 0;
  g.p.v = g.cruise(); g.p.x = 0; g.attacks = 1;
  return g;
}
function run(g, sec, inp = {}, h = H) {
  const ev = [];
  for (let i = 0; i < Math.round(sec / h); i++) { g.step(h, typeof inp === 'function' ? inp(i * h) : inp); ev.push(...g.events.splice(0)); }
  return ev;
}
const has = (ev, t) => ev.some(e => e.type === t);
// A parked obstacle in the player's path, `sec` seconds away.
function wall(g, sec, o = {}) {
  const b = { id: g.uid++, group: -5, kind: 'barrier', s: g.p.s + sec * g.p.v + 1.3 + T.carHalfLengthM * T.hurtLengthScale, x: g.p.x, hw: 3, hl: 1.3, hit: false, t: 0, rot: 0, ...o };
  g.blocks.push(b); return b;
}
const car = (g, ahead, dx = 0) => g.addCar(ahead, g.p.x + dx);

test('tuning switches are booleans and numbers are finite', () => {
  for (const [k, v] of Object.entries(F)) assert.equal(typeof v, 'boolean', k);
  for (const [k, v] of Object.entries(T)) assert.ok([v].flat().every(Number.isFinite), k);
});

test('chapters tile the coast and the road stays drivable', () => {
  for (let n = 0; n < 12; n++) {
    assert.equal(Road.chapterAt(Road.chapterStart(n) + 1), n);
    assert.equal(Road.chapterAt(Road.chapterStart(n + 1) - 1), n);
  }
  for (let s = 0; s < Road.LOOP_LEN; s += 50) {
    assert.ok(Math.abs(Road.curvature(s)) < 0.006, `curvature at ${s}`);
    assert.ok(Math.abs(Road.slopeY(s)) < 0.12, `grade at ${s}`);
    assert.ok(Road.centre(s)[1] > 2);
  }
});

test('every traffic row leaves a reachable open lane', () => {
  for (const seed of [1, 2, 99]) {
    let prev = Road.trafficRow(seed, -1, 1.1);
    for (let k = 0; k < 600; k++) {
      const r = Road.trafficRow(seed, k, 1.1);
      assert.ok(Math.abs(r.open - prev.open) <= 1);
      assert.ok(r.cars.every(c => c.lane !== r.open && c.lane !== prev.open));
      assert.ok(r.cars.length <= 3);
      prev = r;
    }
  }
});

test('steering responds on the first step and is frame-rate independent', () => {
  const at = hz => { const g = fresh(); g.step(1 / hz, { steer: 1 }); assert.ok(g.p.vx > 0); run(g, 0.3 - 1 / hz, { steer: 1 }, 1 / hz); return g.p.x; };
  const a = at(30), b = at(60), c = at(120);
  assert.ok(Math.abs(a - c) < 0.5 && Math.abs(b - c) < 0.3, `${a} ${b} ${c}`);
  const g = fresh(); run(g, 3, { steer: -1 });
  assert.ok(g.p.x >= -Road.EDGE);
});

test('surge needs spirit, lasts a minimum time and drains', () => {
  const g = fresh();
  g.p.spirit = T.surgeMinStart - 1;
  assert.ok(has(run(g, 0.1, { surge: true }), 'refuse'));
  assert.equal(g.p.surge, false);
  run(g, 0.1);
  g.p.spirit = 60;
  g.step(H, { surge: true });
  assert.ok(g.p.surge);
  run(g, T.surgeMinSec - 0.1);
  assert.ok(g.p.surge, 'a tap still gives the minimum burst');
  run(g, 0.2);
  assert.ok(!g.p.surge);
  run(g, 3, { surge: true });
  assert.ok(!g.p.surge && g.p.spirit < T.surgeMinStart);
});

test('vanish spends a charge, passes through walls and recharges', () => {
  const g = fresh();
  wall(g, 0.6);
  g.step(H, { vanish: true });
  assert.equal(g.p.charges, 1);
  const ev = run(g, T.vanishSec + 0.1);
  assert.ok(!has(ev, 'hurt') && has(ev, 'appear'));
  assert.equal(g.stats.phases, 1);
  run(g, T.vanishRechargeSec + 0.1);
  assert.equal(g.p.charges, T.vanishCharges);
});

test('vanish timing: perfect window, grace after impact, buffering', () => {
  let g = fresh(); wall(g, T.perfectVanishSec - 0.05); g.step(H, { vanish: true });
  assert.equal(g.stats.perfects, 1);
  g = fresh(); wall(g, T.perfectVanishSec + 0.15); g.step(H, { vanish: true });
  assert.equal(g.stats.perfects, 0);

  // just after impact still counts
  g = fresh(); wall(g, 0.05); run(g, 0.05 + T.vanishGraceSec * 0.5);
  assert.equal(g.p.hp, 100);
  g.step(H, { vanish: true }); run(g, 0.3);
  assert.equal(g.p.hp, 100); assert.equal(g.stats.perfects, 1);
  // too late
  g = fresh(); wall(g, 0.05); run(g, 0.05 + T.vanishGraceSec + 0.05);
  assert.ok(g.p.hp < 100);

  // pressed shortly before a charge returns
  g = fresh(); g.p.charges = 1 - (T.vanishBufferSec * 0.5) / T.vanishRechargeSec;
  g.step(H, { vanish: true }); run(g, T.vanishBufferSec);
  assert.equal(g.stats.vanishes, 1);
  g = fresh(); g.p.charges = 0.5;
  assert.ok(has(run(g, 0.01, { vanish: true }), 'refuse'));
  // pausing drops a buffered press
  g = fresh(); g.p.charges = 1 - 0.05 / T.vanishRechargeSec; g.step(H, { vanish: true }); g.clearInput(); run(g, 0.2);
  assert.equal(g.stats.vanishes, 0);
});

test('damage has mercy time, a last stand and a named cause', () => {
  const g = fresh({ chapter: 2 });
  assert.equal(g.hurt(20, 'a', null, true), true);
  assert.equal(g.hurt(20, 'b', null, true), false);
  run(g, T.mercySec + T.hitStopHeavySec + 0.05);
  g.p.hp = T.lastStandAbove + 5;
  g.hurt(90, 'c', null, true);
  assert.ok(g.p.alive && g.p.hp > 0);
  run(g, T.mercySec + T.hitStopHeavySec + 0.05);
  g.hurt(50, 'Rammed by a cruiser', null, true);
  assert.equal(g.phase, 'busted');
  const ev = run(g, T.bustedSec + 1.5);
  assert.ok(has(ev, 'over') && !g.won);
  assert.equal(g.cause, 'Rammed by a cruiser');
  g.step(H, { vanish: true, surge: true });
  assert.equal(g.stats.vanishes, 0);
});

test('traffic: crashes hurt, near misses pay, surging smashes', () => {
  let g = fresh(); car(g, 30); let ev = run(g, 1.5);
  assert.ok(has(ev, 'hurt')); assert.ok(g.extraCars[0].hit);
  g = fresh(); car(g, 30, 2.6); const sp = g.p.spirit; ev = run(g, 1.5);
  assert.ok(ev.some(e => e.type === 'style' && (e.kind === 'near' || e.kind === 'close')));
  assert.ok(g.p.spirit > sp + 4);
  g = fresh(); car(g, 30); g.p.spirit = 100; ev = run(g, 1, { surge: true });
  assert.ok(has(ev, 'smash') && !has(ev, 'hurt'));
});

test('a cruiser telegraphs, can be dodged, and chases a decoy to its doom', () => {
  const setup = () => { const g = fresh(); g.attackT = 0; const c = g.spawnCop('cruiser', { s: g.p.s, x: g.p.x + T.copFlankM, side: 1, state: 'stalk', t: 5 }); run(g, 0.05); assert.equal(c.state, 'windup'); return [g, c]; };
  let [g, c] = setup();
  assert.ok(c.windup >= 0.6);
  assert.ok(has(run(g, 2), 'hurt'));
  [g, c] = setup();
  let ev = run(g, 2.2, t => ({ steer: t > c.windup * 0.45 && t < c.windup + 0.2 ? -1 : 0 }));
  assert.ok(!has(ev, 'hurt'), 'swerving away dodges');
  [g, c] = setup();
  run(g, 0.3); g.step(H, { vanish: true }); ev = run(g, 2.5);
  assert.ok(ev.some(e => e.type === 'takedown' && e.how === 'decoy'));
  // the first attack of a run always misses
  g = fresh(); g.attacks = 0; g.attackT = 0; g.spawnCop('cruiser', { s: g.p.s, x: 4.2, side: 1, state: 'stalk', t: 5 });
  ev = run(g, 2.2);
  assert.ok(has(ev, 'windup') && !has(ev, 'hurt'));
});

test('feint: hold, release in the window, or get boxed in', () => {
  const setup = () => { const g = fresh(); g.attackT = 99; g.spawnCop('cruiser', { s: g.p.s - 5, x: 4, side: 1, state: 'stalk' }); return g; };
  let g = setup();
  run(g, T.feintArmSec - 0.1, { brake: true });
  assert.ok(!has(run(g, 0.1), 'feint'));
  g = setup();
  assert.ok(has(run(g, T.feintArmSec + 0.1, { brake: true }), 'feintReady'));
  assert.ok(has(run(g, 0.1), 'feint'));
  assert.equal(g.stats.takedowns, 1);
  g = setup();
  const ev = run(g, T.feintMaxSec + 0.2, { brake: true });
  assert.ok(ev.some(e => e.type === 'hurt' && /Boxed/.test(e.cause)));
});

test('roadblocks, rifts and possession', () => {
  let g = fresh({ chapter: 2 });
  g.p.charges = 0; g.spawnBlock(g.p.s + 300, true);
  run(g, 0.1);
  assert.ok(g.p.charges >= 1, 'a sealed blockade grants a charge');
  g = fresh(); g.rifts.push({ id: 1, s: g.p.s + 20, x: 0 });
  assert.ok(has(run(g, 0.5), 'rift'));
  assert.equal(g.hurt(10, 'x', null, true), false);
  assert.ok(has(run(g, T.riftSec + 0.2), 'riftExit'));
  g = fresh(); g.addDread(T.dreadMax);
  assert.ok(g.p.possessT > 0);
  const ev = run(g, T.possessSec + 0.2);
  assert.ok(has(ev, 'possessWarn') && has(ev, 'possessEnd'));
});

test('the last fence ends the run, best when ghosted through', () => {
  const at = () => { const g = fresh({ chapter: 4 }); g.p.s = g.prevS = g.fence.s - 400; return g; };
  let g = at();
  let ev = run(g, 8, () => ({ vanish: g.fence.s - g.p.s < g.p.v * 1.2 }));
  assert.ok(ev.find(e => e.type === 'escape').ghosted);
  g = at(); ev = run(g, 8);
  assert.equal(ev.find(e => e.type === 'escape').ghosted, false);
  run(g, T.escapeSec + 2);
  assert.ok(g.over && g.won);
  g.resumeEndless(); run(g, 20);
  assert.equal(g.chapter, 5); assert.ok(!g.over);
});

test('same seed, same run; the autopilot escapes and an idle driver is caught', () => {
  const play = (seed, limit, idle) => {
    const g = new Game({ seed }), a = new Autopilot();
    for (let t = 0; t < limit && !g.over; t += 1 / 30) { g.step(1 / 30, idle ? {} : a.input(g, 1 / 30)); g.events.length = 0; }
    return g;
  };
  assert.equal(play(3, 30).total, play(3, 30).total);
  const won = play(11, 480);
  assert.ok(won.won, `autopilot lost in chapter ${won.chapter}: ${won.cause}`);
  assert.ok(won.stats.takedowns > 10);
  const lost = play(11, 200, true);
  assert.ok(lost.over && !lost.won && lost.cause);
});
