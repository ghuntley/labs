import test from 'node:test';
import assert from 'node:assert/strict';
import { T, W, CLASSES, FOES } from '../../games/integral-trees/core/tuning.js';
import { Sim } from '../../games/integral-trees/core/sim.js';
import { World, trunk } from '../../games/integral-trees/core/world.js';
import * as M from '../../games/integral-trees/core/math.js';
import { targetOf, turn, level, aimFor, pull } from '../../games/integral-trees/core/pilot.js';

const H = 1 / T.stepHz;
function sky(o = {}, w = new World({ radius: 5000 })) {
  const sim = new Sim(w, { seed: 3, mode: o.mode });
  const me = sim.me = sim.spawn({ frame: 'flier', team: 0, human: true, kit: ['harpoon', 'pod', 'bolt'], ...o });
  return { sim, me };
}
function run(sim, s, each) { const ev = []; for (let i = 0; i < Math.round(s / H); i++) { each?.(i * H); sim.step(H); ev.push(...sim.events.splice(0)); } return ev; }
const dummy = (sim, p, o = {}) => sim.spawn({ foe: 'navy', team: 1, p, ai: 'idle', ...o });
const withOff = (k, f) => { T.on[k] = false; try { return f(); } finally { T.on[k] = true; } };

test('orientations round-trip and turn the right way', () => {
  for (const d of [[0, 0, -1], [1, 0, 0], [0.3, 0.5, 0.8], [-0.2, -0.9, 0.1]]) assert.ok(M.dot(M.fwd(M.qlook(M.norm(d))), M.norm(d)) > 0.9999);
  const { me } = sky(); turn(me, 0.5, 0, 0); assert.ok(M.fwd(me.q)[0] < 0, 'positive yaw turns left');
  me.q = M.qi(); turn(me, 0, 0.5, 0); assert.ok(M.fwd(me.q)[1] > 0, 'positive pitch looks up');
  me.q = M.qi(); turn(me, 0, 0, 1); for (let i = 0; i < 120; i++) level(me, H);
  assert.ok(M.upv(me.q)[1] > 0.99, 'levelling rights the view');
});

test('flight reaches cruise quickly, brakes, and moves in every direction', () => {
  const { sim, me } = sky();
  me.in.mz = 1; run(sim, 0.6); assert.ok(Math.abs(M.len(me.v) - me.speed) < 0.5); assert.ok(me.p[2] < 0);
  me.in.mz = 0; run(sim, 1); assert.ok(M.len(me.v) < 0.01);
  me.in.my = 1; run(sim, 0.5); assert.ok(me.v[1] > 10);
  me.in.my = 0; me.in.mx = 1; run(sim, 1); assert.ok(me.v[0] > 20);
});

test('jets build speed that carries on, and energy returns after a delay', () => {
  const { sim, me } = sky();
  me.in.mz = 1; me.in.jet = true; run(sim, 2);
  const top = M.len(me.v); assert.ok(top > me.speed * 2.2 && top <= me.speed * T.jetMaxMul + 0.1);
  const en = me.en; me.in.jet = false; run(sim, T.energyDelayS - 0.05); assert.equal(me.en, en);
  run(sim, 1); assert.ok(me.en > en); assert.ok(M.len(me.v) > me.speed * 2, 'carried speed');
  withOff('carry', () => { const b = sky(); b.me.in.mz = 1; b.me.v = [0, 0, -50]; run(b.sim, 1); assert.ok(M.len(b.me.v) < b.me.speed + 1); });
  me.in.jet = true; run(sim, 6); assert.ok(me.en < T.jetMinEnergy + 1);
});

test('drifting keeps momentum while turning', () => {
  const { sim, me } = sky(); me.v = [0, 0, -40]; me.in.drift = true; turn(me, Math.PI, 0, 0); run(sim, 2);
  assert.ok(me.v[2] < -36);
});

test('a dash is buffered through the end of its cooldown', () => {
  const { sim, me } = sky();
  me.in.dash = true; assert.equal(run(sim, H).filter(e => e.k === 'dash').length, 1);
  assert.ok(M.len(me.v) > 25);
  run(sim, T.dashCooldownS - 0.1); me.in.dash = true;
  assert.equal(run(sim, 0.2).filter(e => e.k === 'dash').length, 1);
  me.in.dash = true; const ev = run(sim, 0.3);
  assert.ok(ev.some(e => e.k === 'refuse' && e.why === 'dash'), 'a dash pressed far too early is refused');
});

test('skimming a surface is faster and refills jets sooner', () => {
  const w = new World({ radius: 5000 }); trunk(w, 0, 0, 50, -3000, 3000);
  const { sim, me } = sky({ p: [54, 0, 0], face: [54, 100, 0], up: [1, 0, 0] }, w);
  me.in.mz = 1; run(sim, 1.5); assert.ok(me.skim); assert.ok(M.len(me.v) > me.speed * 1.08);
  me.en = 0; me.enT = 0; run(sim, 1); assert.ok(me.en > T.energyRegen * 1.5);
});

test('the grapnel pulls toward scenery, forgives near misses and drags light foes', () => {
  const w = new World({ radius: 5000 }); w.ball([0, 0, -80], 10);
  const { sim, me } = sky({}, w);
  me.in.line = true; me.in.mz = 1; const ev = run(sim, 1);
  assert.ok(ev.some(e => e.k === 'hooked')); assert.ok(me.p[2] < -15);
  me.in.line = false; assert.ok(run(sim, H).some(e => e.k === 'unline'));
  const b = sky({}, w); const miss = M.norm([12, 0, -80]); assert.ok(!w.ray(b.me.p, miss, 140)); assert.ok(b.sim.aimLine(b.me, miss), 'near miss still catches');
  const c = sky(); const f = dummy(c.sim, [0, 0, -50]); c.me.in.line = true; run(c.sim, 1); assert.ok(f.p[2] > -45);
  const d = sky(); d.me.in.line = true; assert.ok(run(d.sim, 0.1).some(e => e.k === 'refuse' && e.why === 'line'));
});

test('fire is buffered, hitboxes favour the player, and direct blasts hit harder', () => {
  const { sim, me } = sky();
  me.cd = T.fireBufferS - 0.05; me.in.fire = true; run(sim, H); me.in.fire = false;
  assert.ok(run(sim, 0.3).some(e => e.k === 'fire'));
  me.cd = 0.6; me.in.fire = true; run(sim, H); me.in.fire = false;
  assert.ok(!run(sim, 1).some(e => e.k === 'fire'));

  const graze = (mine) => {
    const s = sky(), f = dummy(s.sim, [0, 0, -40]); const off = 1.1 * (mine ? f.r : s.me.r) + W.harpoon.r;
    const from = mine ? s.me : f, to = mine ? f : s.me; to.p[0] = off; from.p[0] = 0;
    s.sim.shoot(from, 'harpoon', [0, 0, mine ? -1 : 1]); return run(s.sim, 0.5).some(e => e.k === 'hit');
  };
  assert.ok(graze(true)); assert.ok(!graze(false));

  const s = sky(), f = dummy(s.sim, [0, 0, -40], { hp: 500 });
  s.sim.shoot(s.me, 'pod', [0, 0, -1]); const ev = run(s.sim, 1);
  assert.ok(ev.some(e => e.k === 'hit' && e.direct)); assert.ok(Math.abs(500 - f.hp - W.pod.dmg * T.directBonus) < 0.01);
});

test('a blast at your feet throws you clear for little harm', () => {
  const w = new World({ radius: 5000 }); w.box([0, -6, 0], [50, 2, 50]);
  const { sim, me } = sky({}, w);
  sim.shoot(me, 'pod', [0, -1, 0]); run(sim, 0.15);
  assert.ok(me.v[1] > 15); assert.ok(me.max - me.hp < W.pod.dmg * 0.4);
});

test('damage is merciful: no one-shot from health, and healing after a pause', () => {
  const { sim, me } = sky(); const f = dummy(sim, [0, 0, -300]);
  sim.damage(me, 1000, f, 'x'); assert.ok(me.alive && me.hp === 1);
  me.hp = me.max; me.mercy = 0; const a = sim.damage(me, 20, f, 'x'), b = sim.damage(me, 20, f, 'x'); assert.equal(b, a / 2);
  const hp = me.hp; run(sim, T.regenDelayS - 0.1); assert.equal(me.hp, hp); run(sim, 1.1); assert.ok(me.hp > hp + T.regenPerS * 0.8);
});

test('foes take turns, telegraph, and wait longer off screen', () => {
  const { sim } = sky(); sim.god = true;
  for (let i = 0; i < 8; i++) sim.spawn({ foe: 'navy', team: 1, p: [Math.cos(i) * 40, 0, Math.sin(i) * 40] });
  let most = 0; const ev = run(sim, 8, () => { most = Math.max(most, sim.bodies.filter(b => b.brain.token).length); });
  assert.ok(most > 0 && most <= T.tokens); assert.ok(ev.some(e => e.k === 'tele'));
  const first = z => { const s = sky(); s.sim.god = true; const f = s.sim.spawn({ foe: 'salmon', team: 1, p: [0, 0, z], face: [0, 0, 0] }); for (let i = 0; i < 300; i++) { s.sim.step(H); if (f.brain.state === 'wind') return f.brain.t; } };
  assert.ok(first(10) > first(-10));
});

test('every foe behaves and stays finite', () => {
  for (const k of Object.keys(FOES)) {
    const { sim } = sky(); sim.god = true; const f = sim.spawn({ foe: k, team: 1, p: [10, 5, -60] });
    run(sim, 6); assert.ok(f.p.every(Number.isFinite), k);
  }
});

test('aim help picks, bends and pulls', () => {
  const { sim, me } = sky(); const f = dummy(sim, [3, 0, -60]);
  assert.equal(targetOf(sim, me, 7), f); assert.equal(targetOf(sim, me, 0.5), null);
  assert.ok(aimFor(sim, me, f, 5)[0] > 0.03); assert.equal(aimFor(sim, me, f, 0), null);
  for (let i = 0; i < 60; i++) pull(sim, me, f, H); assert.ok(M.fwd(me.q)[0] > 0.04);
});

test('collision holds bodies out of solids and inside hollows', () => {
  const w = new World(); w.ball([0, 0, 0], 10); w.box([40, 0, 0], [5, 5, 5]); w.cap([-40, -10, 0], [-40, 10, 0], 4);
  for (const p of [[3, 0, 0], [41, 1, 0], [-39, 0, 0]]) { assert.ok(w.collide(p, 1)); assert.ok(w.sd(p) > 0.99); }
  assert.ok(Math.abs(w.ray([0, 0, 30], [0, 0, -1], 50).t - 20) < 0.1); assert.ok(!w.clear([20, 0, 0], [60, 0, 0]));
  const h = new World().hollow([0, 0, 0], [0, 0, -50], 5); const p = [8, 0, -10]; h.collide(p, 1); assert.ok(p[0] <= 4.01);
  for (const c of Object.values(CLASSES)) for (const k of c.kit) assert.ok(W[k].ammo > 0);
});

test('flight covers the same ground at 20, 30, 60 and 144 steps a second', () => {
  const far = [20, 30, 60, 144].map(hz => {
    const { sim, me } = sky(); me.in.mz = 1;
    for (let i = 0; i < hz * 4; i++) { me.in.jet = i >= hz && i < hz * 2; sim.step(1 / hz); }
    return -me.p[2];
  });
  for (const d of far) assert.ok(Math.abs(d - far[2]) / far[2] < 0.03, far.join(' '));
});

test('a dry magazine in skirmish slowly fills again', () => {
  const { sim, me } = sky({ mode: 'war' }); me.ammo = [0, 0, W.bolt.ammo];
  run(sim, T.ammoTrickleS - 0.1); assert.equal(me.ammo[0], 0);
  run(sim, 0.3); assert.ok(me.ammo[0] > 0 && me.ammo[1] > 0); assert.equal(me.ammo[2], W.bolt.ammo);
});
