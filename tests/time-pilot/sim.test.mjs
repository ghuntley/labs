import test from 'node:test';
import assert from 'node:assert/strict';
import { T, wrapAngle } from '../../games/time-pilot/js/tuning.js';
import { ERAS, KIND, SHOTS } from '../../games/time-pilot/js/eras.js';
import { World, hullDist, BOSS_ID } from '../../games/time-pilot/js/world.js';
import { Game, noInput } from '../../games/time-pilot/js/game.js';
import { Bot } from '../../games/time-pilot/js/bot.js';
import { records, merge } from '../../games/time-pilot/js/records.js';

const DT = 1 / T.stepHz;
const inp = o => ({ ...noInput(), ...o });
function quiet(opts = {}) {
  const g = new Game({ seed: 3, ...opts });
  const w = g.world;
  w.setPhase('wave');
  w.spawnT = w.squadT = w.heavyT = w.aceT = w.rescueT = w.rockT = 1e9;
  Object.assign(g.p, { a: 0, mercy: 0 });
  g.fx.length = 0; w.events.length = 0;
  return g;
}
const run = (g, sec, i = inp({}), dt = DT) => { for (let t = 0; t < sec - 1e-9; t += dt) g.step(dt, typeof i === 'function' ? i() : i); };
const dummy = (g, dx, dy, kind = KIND.fighter) => { const e = g.world.spawn(kind, g.p.x + dx, g.p.y + dy, 0); e.sp = 0; e.vx = e.vy = 0; e.cd = 1e9; return e; };

test('five eras in order, each with its own mothership', () => {
  assert.deepEqual(ERAS.map(e => e.year), [1910, 1940, 1970, 1982, 2001]);
  assert.equal(new Set(ERAS.map(e => e.boss.name)).size, 5);
  for (const e of ERAS) for (const k of ['fighter', 'ace', 'heavy']) for (const gun of [e[k].gun, e[k].alt, e[k].drop]) if (gun) assert.ok(SHOTS.some(s => s.id === gun.shot));
});

test('flight is frame-rate independent and always forward', () => {
  const at = hz => { const g = quiet(); run(g, 1, inp({ aim: 2 }), 1 / hz); return g.p; };
  const a = at(30), b = at(60), c = at(144);
  for (const p of [a, b]) { assert.ok(Math.abs(wrapAngle(p.a - c.a)) < 1e-6); assert.ok(Math.hypot(p.x - c.x, p.y - c.y) < 12); }
  const g = quiet(); run(g, 1);
  assert.ok(Math.abs(g.p.x - T.cruiseSpeed) < 1);
});

test('turning takes the short way round and responds on the first step', () => {
  const g = quiet(); g.p.a = 3;
  g.step(DT, inp({ aim: -3 }));
  assert.ok(wrapAngle(g.p.a - 3) > 0);
  run(g, 0.5, inp({ aim: 0 }));
  g.p.a = 0; run(g, 0.5, inp({ aim: Math.PI * 0.99 }));
  assert.ok(Math.abs(wrapAngle(g.p.a - Math.PI * 0.99)) < 0.01, 'half loop inside half a second');
});

test('a tap fires at once; holding repeats at the tuned rate', () => {
  const g = quiet();
  g.step(DT, inp({ firePressed: true }));
  assert.equal(g.stats.shots, 1);
  const h = quiet(); run(h, 2, inp({ fire: true }));
  assert.ok(Math.abs(h.stats.shots - 2 / T.fireIntervalSec) <= 2);
});

test('fire and roll presses are buffered only inside their windows', () => {
  let g = quiet(); g.p.cool = T.shotBufferSec - 0.03;
  g.step(DT, inp({ firePressed: true })); run(g, 0.3);
  assert.equal(g.stats.shots, 1);
  g = quiet(); g.p.cool = T.shotBufferSec + 0.05;
  g.step(DT, inp({ firePressed: true })); run(g, 0.4);
  assert.equal(g.stats.shots, 0);

  g = quiet(); g.p.rollCd = T.rollBufferSec - 0.05;
  g.step(DT, inp({ roll: true })); run(g, 0.25);
  assert.ok(g.p.roll > 0);
  g = quiet(); g.p.rollCd = T.rollBufferSec + 0.1;
  g.step(DT, inp({ roll: true })); run(g, 0.5);
  assert.equal(g.p.roll, 0);
  assert.ok(g.fx.some(e => e.type === 'refuse'));
  // pause and death clear buffers
  g = quiet(); g.p.rollCd = 0.1; g.step(DT, inp({ roll: true })); g.clearInput(); run(g, 0.3);
  assert.equal(g.p.roll, 0);
});

test('rolling grants brief invulnerability, then a cooldown', () => {
  const g = quiet();
  g.step(DT, inp({ roll: true }));
  assert.ok(g.safe && g.p.speed > T.cruiseSpeed);
  run(g, T.rollSec + T.rollGraceSec - 0.05); assert.ok(g.safe);
  run(g, 0.1); assert.ok(!g.safe);
  assert.ok(g.p.rollCd > 0);
});

test('cannon fire destroys a fighter for 100 points', () => {
  const g = quiet(); dummy(g, 300, 0);
  run(g, 0.5, inp({ fire: true }));
  assert.equal(g.score, T.ptsFighter); assert.equal(g.stats.kills, 1); assert.equal(g.world.kills, 1);
});

test('a full formation pays the bonus; one escapee forfeits it', () => {
  const w = new World({ seed: 1 }); w.addPilot(1); w.setPhase('wave');
  w.spawnSquad();
  for (const e of [...w.enemies]) w.hit(1, e.id);
  assert.equal(w.pilots.get(1).score, 500 + T.ptsSquadron);
  const sq = w.spawnSquad(); sq.lost = true;
  for (const e of [...w.enemies]) w.hit(1, e.id);
  assert.equal(w.pilots.get(1).score, 3000);
});

test('rescues escalate to 5,000, charge overdrive and reset on death', () => {
  const g = quiet();
  const got = [];
  for (let i = 0; i < 6; i++) {
    const before = g.score;
    g.world.spawnChute(0, g.p.x + 20, g.p.y); g.step(DT, inp({}));
    got.push(g.score - before);
  }
  assert.deepEqual(got, [1000, 2000, 3000, 4000, 5000, 5000]);
  assert.ok(g.p.over > 0);
  g.damage('bullet', g.p);
  assert.equal(g.world.pilots.get(1).chain, 0);
  assert.equal(g.p.over, 0);
});

test('the hurtbox is smaller than the airframe and near misses refund roll', () => {
  const g = quiet(); g.p.rollCd = 2;
  g.world.fire('bullet', g.p.x + 2, g.p.y + 25, 0, 0, 1);
  g.step(DT, inp({}));
  assert.ok(g.p.alive); assert.equal(g.stats.grazes, 1); assert.ok(g.p.rollCd < 2 - T.grazeRefundSec + 0.01);
});

test('a hit costs a plane, respawn has mercy, the last loss ends the run', () => {
  const g = quiet({ lives: 2 });
  g.world.fire('bullet', g.p.x + 2, g.p.y, 0, 0, 1);
  g.step(DT, inp({}));
  assert.ok(!g.p.alive); assert.equal(g.lives, 1); assert.equal(g.cause, 'bullet');
  run(g, T.respawnSec + 0.05);
  assert.ok(g.p.alive && g.p.mercy > 0);
  g.world.fire('bullet', g.p.x + 2, g.p.y, 0, 0, 1); g.step(DT, inp({}));
  assert.ok(g.p.alive, 'mercy protects');
  g.p.mercy = 0; g.damage('bullet', g.p);
  assert.ok(!g.over);
  run(g, T.gameOverDelaySec + 0.1);
  assert.ok(g.over); assert.equal(g.fx.filter(e => e.type === 'gameOver').length, 1);
});

test('the assist shield absorbs one hit', () => {
  const g = quiet({ shield: true });
  g.damage('bullet', g.p); assert.ok(g.p.alive); assert.equal(g.lives, 3);
  g.damage('bullet', g.p); assert.ok(!g.p.alive);
});

test('extra planes at 10,000 and 50,000', () => {
  const g = quiet();
  g.addScore(9990); assert.equal(g.lives, 3);
  g.addScore(10000); assert.equal(g.lives, 4);
  g.addScore(50000); assert.equal(g.lives, 5);
});

test('enemies hold fire off screen, on arrival and at point blank', () => {
  const g = quiet({ god: true });
  const e = g.world.spawn(KIND.fighter, 300, 0, Math.PI, { target: 1 }); e.cd = 0;
  run(g, T.engageDelaySec * 0.8);
  assert.equal(g.world.shots.length, 0); assert.equal(e.wind, 0);
  const h = quiet({ god: true }); h.sight = { x: 100, y: 100 };
  for (let i = 0; i < 5; i++) { const f = dummy(h, 0, 300); f.cd = 0; f.seen = 5; }
  h.step(DT, inp({}));
  assert.ok(h.world.enemies.every(f => !f.wind));
});

test('attack tokens cap simultaneous shooters', () => {
  const g = quiet({ god: true, stage: 4 });
  for (let i = 0; i < 8; i++) { const e = g.world.spawn(KIND.fighter, 250 * Math.cos(i), 250 * Math.sin(i), 0, { target: 1 }); e.cd = 0; e.seen = 2; }
  g.step(DT, inp({}));
  assert.equal(g.world.enemies.filter(e => e.wind > 0).length, ERAS[4].tokens);
});

test('filling the quota brings the mothership; destroying it warps onward and loops', () => {
  const w = new World({ seed: 9 }); w.addPilot(1);
  for (let s = 0; s < 6; s++) {
    assert.equal(w.stage, s);
    w.setPhase('wave');
    while (w.phase === 'wave') { const e = w.spawn(KIND.fighter, 100, 0, 0); w.hit(1, e.id); }
    assert.equal(w.phase, 'warning');
    for (let t = 0; t < T.warningSec + 0.1; t += 0.05) w.step(0.05);
    assert.equal(w.phase, 'boss');
    assert.ok(hullDist(w.boss, w.boss.x + w.boss.len - 5, w.boss.y) < 0);
    w.hit(1, BOSS_ID, Math.ceil(w.boss.max / 2)); assert.ok(w.boss.enraged);
    w.hit(1, BOSS_ID, w.boss.max);
    assert.equal(w.phase, 'clear'); assert.equal(w.hit(1, BOSS_ID, 5), false);
    for (let t = 0; t < T.clearSec + T.warpSec + 0.2; t += 0.05) w.step(0.05);
  }
  assert.equal(w.stage, 6);
});

test('same seed, same sky', () => {
  const play = () => { const g = new Game({ seed: 77 }); const b = new Bot(1); run(g, 20, () => b.think(g, 1 / 60), 1 / 60); return [g.score, g.p.x, g.world.enemies.length]; };
  assert.deepEqual(play(), play());
});

test('every era is beatable by the autopilot and stays within entity caps', () => {
  for (let s = 0; s < 5; s++) {
    const g = new Game({ seed: 20 + s, stage: s, god: true }), b = new Bot(s);
    while (g.world.stage === s && g.time < 240) {
      g.step(1 / 30, b.think(g, 1 / 30)); g.fx.length = 0;
      assert.ok(g.world.enemies.length <= T.maxEnemies && g.world.shots.length <= T.maxShots);
    }
    assert.equal(g.world.stage, s + 1, `era ${ERAS[s].year}`);
    assert.equal(g.score % 100, 0);
  }
});

test('records are closed and only ranked runs set bests', () => {
  assert.ok(records.valid(records.initial));
  assert.ok(!records.valid({ ...records.initial, x: 1 }) && !records.valid({ ...records.initial, era: 5 }) && !records.valid(null));
  let d = merge(records.initial, { score: 5000, squad: false, ranked: true, stage: 7, rescues: 3 });
  assert.deepEqual(d, { best: 5000, squad: 0, era: 4, rescues: 3 });
  d = merge(d, { score: 9000, squad: true, ranked: false, stage: 1, rescues: 1 });
  assert.deepEqual(d, { best: 5000, squad: 0, era: 4, rescues: 4 });
});
