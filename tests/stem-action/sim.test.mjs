import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../../games/stem-action/js/world.js';
import { T } from '../../games/stem-action/js/tuning.js';
import { Game, LocalHost, goalMet, counter } from '../../games/stem-action/js/game.js';
import { Pilot } from '../../games/stem-action/js/pilot.js';
import { ARENAS, blocked, network, trace, pathDist, collide, inside } from '../../games/stem-action/js/arena.js';
import { STAGES, WORLDS, SHELL, PROGRAMS, SCRIPTS } from '../../games/stem-action/js/content.js';
import { bestMove, judge, SUM } from '../../games/stem-action/js/math.js';
import { shapeStick } from '../../games/stem-action/js/input.js';

const DT = 1 / 60;
function sandbox(stage = 0, o = {}) {
  const g = new Game(new LocalHost({ seed: 5, stage, god: o.god ?? true, squad: !!o.squad }), { code: o.code || '', autoZap: false, noPerks: true });
  W.removePlayer(g.w, W.ALLY_ID);
  g.w.phaseT = 0; g.update(DT); g.w.hold = true; g.w.foes = []; g.w.queueF = []; g.w.queueC = []; g.p.iframes = 0;
  g.p.x = o.x ?? 0; g.p.z = o.z ?? 0; g.update(DT); g.fx.length = 0;
  return g;
}
const tick = (g, s) => { for (let i = 0; i < Math.round(s / DT); i++) g.update(DT); };
const foeAt = (g, type, x, z, mat) => { const f = W.spawnFoe(g.w, type, x, z, { now: true, mat }); tick(g, 0.05); return f; };
const coreAt = (g, x, z, o = {}) => { const f = W.spawnCore(g.w, { topic: 'add10', ...o }, [x, z]); f.stT = 0; tick(g, 0.05); return f; };
const right = f => f.core.o.indexOf(bestMove(f.core));
const wrong = f => f.core.o.findIndex(r => judge(f.core, r).out === 'miss');
const types = g => g.fx.map(e => e.type);

test('movement answers on the first step and stops quickly', () => {
  const g = sandbox(); g.input.mx = 1; g.update(DT);
  assert.ok(g.p.vx > 1.5);
  tick(g, 0.15); assert.ok(Math.abs(g.p.vx - T.moveSpeed) < 1e-6);
  g.input.mx = 0; tick(g, 0.1); assert.equal(g.p.vx, 0);
});
test('dash: fixed burst, buffered just before cooldown ends, dropped when too early', () => {
  let g = sandbox(0, { x: -10, z: 0 });
  g.input.mx = 1; g.pressDash(); tick(g, T.dashSec);
  assert.ok(g.p.x + 10 > 4, 'covers about five metres');
  // too early: outside the buffer window
  g.p.dashCd = T.dashBufferSec + 0.2; g.pressDash(); tick(g, 0.6); assert.equal(g.stats.dashes, 1);
  g.p.x = -10; g.p.dashCd = T.dashBufferSec - 0.05; g.pressDash(); tick(g, 0.3); assert.equal(g.stats.dashes, 2);
  g.pressDash(); g.clearBuffer(); g.p.dashCd = 0; tick(g, 0.1); assert.equal(g.stats.dashes, 2);
});
test('ice keeps momentum far longer than ground', () => {
  const slide = (x, z) => { const g = sandbox(6, { x, z }); g.p.vx = 8; tick(g, 0.2); return g.p.vx; };
  const ice = ARENAS.caldera.pads[0];
  assert.ok(slide(ice.x - 1, ice.z) > 3); assert.equal(slide(0, 6), 0);
});
test('damage has mercy frames, dash avoids it, and one big hit cannot drop a healthy rover', () => {
  const g = sandbox();
  assert.ok(g.hurt(10, 't', 1, 0)); assert.equal(g.hurt(10, 't', 1, 0), false); assert.equal(g.p.hp, 90);
  tick(g, T.mercySec + 0.05); g.pressDash(); g.update(DT); assert.equal(g.hurt(10, 't', 1, 0), false);
  tick(g, 1); g.hurt(500, 't', 1, 0); assert.equal(g.p.hp, 1);
  g.pressDash(); tick(g, 1.2); g.p.hp = 1; g.hurt(10, 'Bonk', 1, 0);
  assert.ok(g.p.down); assert.equal(g.buf.dash, 0); tick(g, 0.05); assert.equal(g.over, 'fail'); assert.equal(g.lastHurt, 'Bonk');
});
test('a right answer solves and scores; a wrong one explains and locks briefly', () => {
  const g = sandbox(); const f = coreAt(g, 5, 0);
  assert.equal(g.lock, f.id);
  g.me.streak = 3; g.pressFire(wrong(f)); tick(g, 0.4);
  const miss = g.fx.find(e => e.type === 'miss'); assert.ok(miss.why); assert.equal(g.me.streak, 0);
  g.pressFire(right(f)); tick(g, 0.3); assert.ok(!f.dead, 'locked out after a miss');
  tick(g, T.missLockSec); g.pressFire(right(f)); tick(g, 0.5);
  assert.ok(f.dead); assert.ok(g.me.score >= T.scoreSolve); assert.equal(g.me.streak, 1);
});
test('running out of charges resets the core, and repeated trouble adds a spare charge', () => {
  const g = sandbox(); const f = coreAt(g, 5, 0);
  f.core = { k: SUM, v: 16, v0: 16, o: [-10, -6, -3], p: 2, p0: 2, par: 2, t: 0 };
  W.command(g.w, 1, [W.OP.FIRE, f.id, 2]); assert.equal(f.core.v, 16); assert.equal(f.core.p, 2);
  W.command(g.w, 1, [W.OP.FIRE, f.id, 2]); assert.equal(f.core.p0, 3);
});
test('stale answers are ignored', () => {
  const g = sandbox(); const f = coreAt(g, 5, 0);
  assert.equal(W.command(g.w, 1, [W.OP.FIRE, f.id, right(f), f.core.v + 1]), false); assert.ok(!f.dead);
});

test('magnets: opposite poles strip shells, like poles repel, iron obeys both', () => {
  const g = sandbox(); const f = coreAt(g, 4, 0, { shell: 'N' });
  g.pressFire(right(f)); tick(g, 0.4); assert.ok(types(g).includes('blocked'));
  g.pressSurge(1); tick(g, 0.2); assert.equal(f.shell, SHELL.N); assert.ok(f.x > 5, 'repelled');
  tick(g, 2); g.p.x = f.x - 4; g.p.z = f.z; g.pressSurge(2); tick(g, 0.1); assert.equal(f.shell, 0);
  for (const pole of [1, 2]) { const i = coreAt(g, g.p.x, g.p.z + 3, { shell: 'iron' }); g.cd.surge = 0; g.pressSurge(pole); tick(g, 0.05); assert.equal(i.shell, 0); }
  const m = foeAt(g, 'charger', -14, 0, SHELL.S); g.p.x = -10; g.p.z = 0; g.w.relays = []; const hp = m.hp;
  g.cd.surge = 0; g.pressSurge(2); tick(g, 0.6); assert.ok(types(g).includes('crash')); assert.ok(m.dead || m.hp < hp - 20);
});
test('circuits: current crosses connected conductors only, and rubber insulates', () => {
  const g = sandbox(3, { x: 0, z: 0 }), a = ARENAS.works;
  const on = foeAt(g, 'charger', 2, -5, SHELL.volt), off = foeAt(g, 'charger', -11, 0, SHELL.volt), rubber = foeAt(g, 'charger', -2, 2, 0);
  const hp = on.hp;
  W.command(g.w, 1, [W.OP.SURGE, 1, 0, 0, 0]);
  assert.ok(on.hp < hp); assert.equal(off.hp, hp); assert.equal(rubber.hp, hp);
  assert.ok(!network(a, 0, g.w.closed).includes(1));
  assert.equal(W.command(g.w, 1, [W.OP.PUSH, 0]), false, 'too far to push');
  g.p.x = a.gaps[0].x + 2.5; g.p.z = a.gaps[0].z; g.input.mx = -1; g.pressDash(); tick(g, 0.3); g.input.mx = 0;
  assert.ok(network(a, 0, g.w.closed).includes(1));
  W.command(g.w, 1, [W.OP.SURGE, 1, 0, 0, 0]); assert.ok(off.dead || off.hp < hp);
});
test('heat melts ice and cold freezes water, never the reverse', () => {
  const g = sandbox(6, { x: 0, z: 6 });
  const ice = coreAt(g, 3, 6, { shell: 'ice' }), water = coreAt(g, -3, 6, { shell: 'water' });
  W.command(g.w, 1, [W.OP.SURGE, 1, 0, 6, 0]); assert.equal(ice.shell, 0); assert.equal(water.shell, SHELL.water);
  W.command(g.w, 1, [W.OP.SURGE, 2, 0, 6, 0]); assert.equal(water.shell, 0);
});
test('light reflects at equal angles and vaults need a bank shot', () => {
  const a = ARENAS.prism, pts = trace(a, -2, 0, -Math.PI / 2 + 0.2);
  assert.ok(pts.length >= 3);
  const d1 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]], d2 = [pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]];
  assert.ok(Math.abs(Math.atan2(d1[0], -d1[1]) - Math.atan2(d2[0], d2[1])) < 1e-6);
  const g = sandbox(9, { x: -10, z: 6 }); const v = coreAt(g, -10, 0.5, { body: 'vault', shell: 'gloom' });
  W.command(g.w, 1, [W.OP.SURGE, 1, -10, 6, -Math.PI / 2 + 1.2]); assert.equal(v.shell, SHELL.gloom);
  g.p.x = 0; g.p.z = 2; const b = g.aimBeam(); assert.ok(b.hit); assert.ok(pathDist(b.pts, v.x, v.z, 1) < 2);
  g.pressSurge(1); tick(g, 0.05); assert.equal(v.shell, 0);
});
test('every counter maps to a real power', () => { for (const s of Object.values(SHELL)) assert.ok(counter(s) >= 0 && counter(s) <= 2); });

test('armoured enforcers open only at rest()', () => {
  const g = sandbox(1, { god: false }); g.opts.god = true;
  const f = coreAt(g, 6, 0, { body: 'brute', prog: 'brute1' });
  assert.ok(f.armor && !W.isOpen(f));
  let t = 0; while (!W.isOpen(f) && t < 15) { tick(g, 0.25); t += 0.25; }
  assert.ok(W.isOpen(f)); assert.match(PROGRAMS[f.prog].lines[f.line], /rest/);
});
test('enemy programs are well formed', () => {
  for (const p of PROGRAMS) { assert.ok(p.ops.length && p.lines.length <= 9); for (const o of p.ops) if (!['loop', 'next', 'if', 'jmp', 'wait', 'rest'].includes(o.op)) assert.ok(W.ACTS.includes(o.op), o.op); }
  for (const w of WORLDS) for (const p of w.boss.progs) assert.ok(SCRIPTS[p]);
});

test('arenas: spawns, relays and gaps are reachable', () => {
  for (const a of Object.values(ARENAS)) {
    for (const [x, z] of [...a.relays, ...(a.vaults || []), [0, 6], [5, 6], [-5, 6]]) assert.ok(!blocked(a, x, z, 0.7), `${x},${z}`);
    for (const gp of a.gaps) assert.ok(!blocked(a, gp.x, gp.z, 0.7));
    const o = { x: 100, z: 100 }; collide(a, o, 0.6); collide(a, o, 0.6); assert.ok(inside(o.x, o.z, 0.5));
  }
});

test('the drone runs programs, spends energy, hacks and reports errors', () => {
  let g = sandbox(0, { code: 'repeat 3:\n    zap()' });
  const f = foeAt(g, 'charger', 5, 0); f.hp = f.maxHp = 500; tick(g, 2);
  assert.equal(f.hp, 500 - 3 * T.droneZapDamage); assert.ok(g.drone.energy < 100);
  g = sandbox(4, { code: 'repeat 3:\n    hack()' }); tick(g, 6);
  assert.ok(g.w.relays[0].done); assert.ok(goalMet('hack', g.stats, g.drone.prog.info));
  g = sandbox(0, { code: 'move(q)' }); tick(g, 2); assert.equal(g.drone.error.line, 1); assert.ok(types(g).includes('codeError'));
  assert.ok(g.drone.load('zap()').ok); assert.equal(g.drone.error, null);
  g = sandbox(0, { code: 'turn(90)\nwait(3)' }); g.p.face = 0; tick(g, 1.5); assert.ok(Math.abs(g.drone.face + Math.PI / 2) < 1e-6, 'positive turns go anticlockwise');
});
test('shields absorb damage and have a cooldown', () => {
  const g = sandbox(3, { code: 'repeat 5:\n    shield()' }); tick(g, 3);
  assert.equal(g.stats.shields, 1); g.hurt(15, 't', 1, 0); assert.equal(g.p.hp, 100); assert.equal(g.p.shield, 5);
});

test('squads: tag-team bonus, revives and a capped damage budget', () => {
  const g = sandbox(0, { squad: true }); const b = W.addPlayer(g.w, 2);
  const f = coreAt(g, 5, 0); f.core = { k: SUM, v: 10, v0: 10, o: [-6, -4, -3], p: 2, p0: 2, par: 2, t: 0 };
  W.command(g.w, 2, [W.OP.FIRE, f.id, 0, 10]); W.command(g.w, 1, [W.OP.FIRE, f.id, 1, 4]);
  assert.ok(g.w.events.find(e => e.type === 'solve').tag); assert.equal(b.tags, 1); assert.equal(g.me.tags, 1);
  g.hurt(99, 't', 1, 0); g.p.iframes = 0; g.hurt(5, 't', 1, 0); assert.ok(g.p.down);
  b.x = g.p.x + 1; b.z = g.p.z; tick(g, T.reviveSec + 0.2); assert.ok(!g.p.down); assert.equal(b.revives, 1);
  const tank = foeAt(g, 'charger', -8, 0); tank.hp = 1e6; b.budget = 100;
  for (let i = 0; i < 10; i++) W.command(g.w, 2, [W.OP.HIT, tank.id, 60]);
  assert.equal(tank.hp, 1e6 - 100);
});
test('the same seed and inputs replay identically', () => {
  const play = () => { const g = new Game(new LocalHost({ seed: 77, stage: 4 }), { code: 'repeat 4:\n    laser()\n    turn(90)', god: true }); const p = new Pilot(g); for (let i = 0; i < 1500; i++) { p.update(DT); g.update(DT); } return [g.me.score, g.p.x, g.w.foes.length]; };
  assert.deepEqual(play(), play());
});
test('stick shaping has a round dead zone', () => { assert.deepEqual(shapeStick(0.1, 0.1), [0, 0]); const [x, y] = shapeStick(1, 0); assert.equal(x, 1); assert.equal(y, 0); });

for (let i = 0; i < STAGES.length; i++) test(`stage ${i + 1} "${STAGES[i].name}" can be cleared`, () => {
  const g = new Game(new LocalHost({ seed: 1000 + i, stage: i }), { code: 'repeat 4:\n    zap()' });
  const p = new Pilot(g, { think: 1.2 });
  while (!g.over && g.time < 400) { p.update(1 / 30); g.update(1 / 30); g.fx.length = 0; assert.ok(g.w.foes.length <= 40); }
  assert.equal(g.over, 'done');
  assert.ok(g.me.score > 0 && g.me.score < T.maxScore);
});
