import test from 'node:test';
import assert from 'node:assert/strict';
import { T, MOLTS, leapSpeed } from '../../games/cockroach-sim/js/tuning.js';
import { HABITATS, HALF, groundAt, topAt, inside, covered, surfaceAt, sweepAt, inSweep, collide } from '../../games/cockroach-sim/js/layout.js';
import { Roach, noInput } from '../../games/cockroach-sim/js/roach.js';
import { Colony } from '../../games/cockroach-sim/js/colony.js';
import { Game } from '../../games/cockroach-sim/js/game.js';
import { Bot } from '../../games/cockroach-sim/js/bot.js';
import { findPath, walkable } from '../../games/cockroach-sim/js/nav.js';
import { records, merge } from '../../games/cockroach-sim/js/records.js';

const DT = 1 / 60;
const flat = { id: 'flat', solids: [], water: [], snares: [], slicks: [], cover: [], nest: { x: 999, z: 999 }, base: () => 0 };
const wall = { ...flat, solids: [{ shape: 'box', kind: 'w', x: 0, z: -20, hw: 20, hd: 10, y0: 0, y1: 12, climb: true }] };
function rig(L = flat, x = 0, y = 0, z = 0) {
  const r = new Roach(1), ev = []; r.reset(x, y, z, Math.PI);
  const env = { L, emit: (t, v) => ev.push(t) };
  const run = (sec, inp = {}, dt = DT) => { let first = true; for (let t = 0; t < sec - 1e-9; t += dt) { r.step(dt, { ...noInput(), ...inp, ...(first ? {} : { leap: false, dash: false, act: false }) }, env); first = false; } };
  return { r, ev, env, run };
}
const calmGame = (o = {}) => new Game({ seed: 1, calm: true, bots: 0, ...o });
const put = (g, x, z, y) => { g.p.reset(x, y ?? groundAt(g.L, x, z, 6, 0), z, 0); g.sync(g.p); };
const idle = (g, sec, inp = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) g.step(DT, { ...noInput(), ...inp }); };

test('every habitat is connected and its forage is reachable', () => {
  assert.equal(HABITATS.length, 4);
  for (const L of HABITATS) {
    for (const q of [L.nest, L.exit, ...L.feasts, ...L.drops, ...L.patrol]) {
      assert.ok(walkable(L, q.x, q.z), `${L.id} blocked at ${q.x},${q.z}`);
      const path = findPath(L, L.nest.x, L.nest.z, q.x, q.z);
      let a = L.nest, len = 0; for (const b of path) { len += Math.hypot(b.x - a.x, b.z - a.z); a = b; }
      assert.ok(len < 400);
    }
    assert.ok(L.spots.length >= 90);
    for (const s of L.spots) {
      assert.ok(Math.abs(s.x) < HALF && Math.abs(s.z) < HALF);
      assert.equal(topAt(L, s.x, s.z) >= s.y, true);
      assert.ok(!L.solids.some(o => o.y0 < s.y + 1 && o.y1 > s.y + 0.01 && inside(o, s.x, s.z)), `${L.id} buried crumb`);
    }
    assert.equal(topAt(L, L.secret.x, L.secret.z), L.secret.y, `${L.id} secret sits on a surface`);
    assert.ok(covered(L, L.nest.x, 0, L.nest.z));
    for (const q of L.snares) assert.equal(surfaceAt(L, q.x, q.y, q.z), 'snare');
    // damaging lanes stay clear of tall obstacles in the traffic case
    if (L.sweep === 'traffic') for (const s of L.solids) if (s.kind !== 'sidewalk') assert.ok(!inside(s, L.lanes[0].at, s.z, L.lanes[0].width / 2), s.kind);
  }
});

test('layouts are deterministic', () => {
  const a = new Colony({ seed: 9 }), b = new Colony({ seed: 9 });
  assert.deepEqual(a.crumbs, b.crumbs);
});

test('quick start, quicker stop, same distance at any step rate', () => {
  const { r, run } = rig();
  run(DT, { mz: -1 }); assert.ok(r.vz < 0, 'answers on the first step');
  run(T.accelSec + 0.02, { mz: -1 }); assert.ok(Math.abs(r.vz + T.runSpeedCmS) < 0.01);
  run(T.stopSec + 0.02); assert.equal(r.vz, 0);
  const dist = hz => { const q = rig(); q.run(1, { mz: -1 }, 1 / hz); return -q.r.z; };
  assert.ok(Math.abs(dist(30) - dist(144)) < 1.5);
});

test('leap reaches its tuned height; tapping hops lower', () => {
  const peak = hold => { const q = rig(); let top = 0; q.r.step(DT, { ...noInput(), leap: true, leapHeld: true }, q.env);
    for (let i = 0; i < 90; i++) { q.r.step(DT, { ...noInput(), leapHeld: hold && q.r.vy > 0 }, q.env); top = Math.max(top, q.r.y); } assert.ok(q.r.ground); return top; };
  const full = peak(true), hop = peak(false);
  assert.ok(Math.abs(full - T.leapHeightCm) < 1.2, `peak ${full}`);
  assert.ok(hop < full * 0.7);
});

test('coyote time and leap buffering', () => {
  const ledge = (wait) => { const q = rig(wall, 0, 12, -10.5); q.r.yaw = 0; let n = 0; while (q.r.ground && n++ < 60) q.run(DT, { mz: 1 }); q.run(wait, { mz: 1 }); q.run(DT, { mz: 1, leap: true, leapHeld: true }); return q.r.vy > leapSpeed() * 0.8; };
  assert.ok(ledge(0.05)); assert.ok(!ledge(0.2));
  const q = rig(flat, 0, 3, 0); q.r.ground = false; q.r.vy = -30;
  q.run(DT, { leap: true, leapHeld: true }); q.run(0.15, { leapHeld: true });
  assert.ok(q.ev.includes('leap'), 'buffered leap fires on landing');
});

test('gliding slows the fall and spends stamina', () => {
  const q = rig(flat, 0, 40, 0); q.r.ground = false;
  q.run(1, { leapHeld: true, mz: -1 });
  assert.ok(q.r.gliding); assert.ok(q.r.vy > -T.glideFallCmS - 1); assert.ok(q.r.stamina < 1);
});

test('dash bursts, carries speed, respects cooldown and refuses when spent', () => {
  const q = rig();
  q.run(DT, { mz: -1, dash: true }); assert.ok(q.r.dodging); assert.ok(-q.r.vz > T.dashSpeedCmS * 0.9);
  q.run(DT, { mz: -1, dash: true });
  q.run(T.dashSec + 0.05, { mz: -1 }); assert.ok(-q.r.vz > T.runSpeedCmS, 'speed carries over'); assert.ok(q.ev.includes('refuse'));
  q.run(1); q.r.stamina = 0; q.ev.length = 0; q.run(DT, { dash: true }); assert.deepEqual(q.ev, ['refuse']);
});

test('walking into a wall climbs it and mantles on top', () => {
  const q = rig(wall, 0, 0, -5);
  for (let i = 0; i < 120 && !q.ev.includes('mantle'); i++) q.run(DT, { mz: -1 });
  assert.ok(q.ev.includes('climb') && q.ev.includes('mantle'));
  assert.equal(q.r.y, 12);
  const s = rig(wall, 0, 0, -8.6); s.run(0.5, { mx: 1 }); assert.ok(!s.ev.includes('climb'), 'sliding along a wall does not climb');
  const j = rig(wall, 0, 0, -8); j.run(0.4, { mz: -1 }); assert.ok(j.r.climb); j.run(DT, { leap: true }); assert.ok(!j.r.climb && j.r.vz > 0);
});

test('surfaces change handling', () => {
  const z = { x: 0, z: 0, rx: 500, rz: 500, y: 0 };
  const top = L => { const q = rig(L); q.run(0.5, { mz: -1 }); return -q.r.vz; };
  assert.ok(Math.abs(top({ ...flat, snares: [z] }) - T.runSpeedCmS * T.snareSpeedMul) < 0.1);
  assert.ok(Math.abs(top({ ...flat, water: [z] }) - T.runSpeedCmS * T.waterSpeedMul) < 0.1);
  const q = rig({ ...flat, slicks: [z] }); q.r.vz = -30; q.run(0.2); assert.ok(q.r.vz < -10);
});

test('collision keeps bodies out of solids and inside the arena', () => {
  const p = { x: 0, y: 0, z: -20 }; collide(wall, p, 1); assert.ok(!inside(wall.solids[0], p.x, p.z));
  const o = { x: 500, y: 0, z: -500 }; collide(flat, o, 1); assert.deepEqual([o.x, o.z], [HALF, -HALF]);
});

test('forage, cap, bank and combo', () => {
  const g = calmGame(), c = g.colony;
  const take = () => { const k = c.crumbs.find(k => k.wait <= 0), s = g.L.spots[k.spot]; put(g, s.x, s.z, s.y); g.step(DT); };
  for (let i = 0; i < 20; i++) take();
  assert.equal(g.self.carry, T.carryCap);
  assert.ok(g.fx.some(e => e.type === 'full')); assert.ok(g.stats.bestCombo > 3);
  put(g, g.L.nest.x, g.L.nest.z); g.step(DT);
  assert.equal(c.stock, T.carryCap); assert.equal(g.self.carry, 0);
  assert.ok(g.score >= T.carryCap * (T.ptsCrumb + T.ptsBank));
});

test('hauling a feast home feeds the colony; pairs haul faster', () => {
  const g = calmGame(), c = g.colony, f = c.feasts[2];
  put(g, f.x + 3, f.z); g.step(DT, { ...noInput(), act: true });
  assert.equal(g.self.haul, 2); assert.equal(c.haulMul(f), T.haulSoloMul);
  const o = c.add(2); c.pose(2, f.x, 0, f.z, 0); c.grab(2, 2); assert.equal(c.haulMul(f), T.haulPairMul); c.remove(2);
  g.step(DT, { ...noInput(), leap: true }); assert.ok(g.p.ground, 'no leaping while hauling');
  const b = new Bot(1, { hero: true });
  for (let i = 0; i < 60 * 30 && f.on; i++) g.step(DT, b.think(g, g.p, g.self, DT));
  assert.ok(!f.on); assert.ok(c.stock >= T.feastValue); assert.equal(g.stats.feasts, 1);
  assert.equal(g.fx.find(e => e.type === 'deliver').v, T.feastValue, 'the banner reports food, not haulers');
});

test('every feast in every habitat can be hauled home', () => {
  for (let s = 0; s < 4; s++) for (let i = 0; i < 4; i++) {
    const g = calmGame({ stage: s }), c = g.colony, f = c.feasts[i];
    f.on = true; put(g, f.x, f.z); assert.ok(c.grab(1, i));
    const b = new Bot(1, { hero: true });
    for (let k = 0; k < 60 * 40 && f.on; k++) { g.p.breath = 1; g.step(DT, b.think(g, g.p, g.self, DT)); }
    assert.ok(!f.on, `${g.L.id} feast ${i} stuck at ${f.x.toFixed(0)},${f.z.toFixed(0)}`);
  }
});

test('slams hurt, dashing dodges, mercy protects, roofs shelter', () => {
  const g = calmGame(), c = g.colony;
  put(g, 10, 20); c.addSlam(10, 20); idle(g, T.slamWarnSec + 0.05);
  assert.equal(g.p.shell, T.shellMax - T.slamDamage);
  assert.equal(g.hurt(g.p, 1, 'toad', g.p), false, 'mercy');
  idle(g, 2); put(g, 10, 20); c.addSlam(10, 20, 9, 0.1); idle(g, 0.05); g.step(DT, { ...noInput(), dash: true }); idle(g, 0.1);
  assert.equal(g.p.shell, 2); assert.equal(g.stats.perfects, 1);
  put(g, 58, 52); c.addSlam(58, 52); idle(g, 1.3); assert.equal(g.p.shell, 2, 'under the bench');
});

test('last stand, flipping, struggling and the end', () => {
  const g = calmGame(); put(g, 10, 20); g.p.shell = 3;
  g.hurt(g.p, 5, 'trowel', null); assert.equal(g.p.shell, 1);
  g.p.mercy = 0; g.self.carry = 6; g.hurt(g.p, 1, 'toad', null);
  assert.ok(g.p.down); assert.equal(g.self.carry, 3); assert.ok(g.loose.length);
  idle(g, 2, { actHeld: true }); assert.ok(!g.p.down); assert.equal(g.p.grit, T.gritStart - 1); assert.equal(g.p.shell, g.p.maxShell);
  g.p.grit = 0; g.p.mercy = 0; g.hurt(g.p, 9, 'toad', null, true); idle(g, 4);
  assert.ok(g.over && !g.won); assert.equal(g.cause, 'toad');
});

test('AI nestmates rescue once per habitat', () => {
  const g = new Game({ seed: 2, calm: true, bots: 1 }); put(g, 0, 70);
  g.hurt(g.p, 9, 'toad', null, true); idle(g, 6);
  assert.ok(!g.p.down); assert.equal(g.p.grit, T.gritStart); assert.ok(!g.rescuable);
  g.hurt(g.p, 9, 'toad', null, true); idle(g, T.downedSec + 0.5);
  assert.equal(g.p.grit, T.gritStart - 1);
});

test('hunters notice, telegraph, strike, and flee from a hiss', () => {
  const g = new Game({ seed: 3, bots: 0 }), c = g.colony, h = c.hunters[0];
  c.slamT = 1e9; h.cool = 0; h.x = 10; h.z = 0; put(g, 10, 30);
  const seen = new Set();
  for (let i = 0; i < 400 && g.p.shell === 4; i++) { g.step(DT); seen.add(h.state); }
  for (const s of ['notice', 'chase', 'wind', 'lunge']) assert.ok(seen.has(s), s);
  assert.equal(g.p.shell, 3);
  idle(g, 0.4); put(g, h.x + 5, h.z); c.feasts.forEach(f => (f.on = false));
  g.step(DT, { ...noInput(), act: true }); assert.equal(h.state, 'flee');
  g.step(DT, { ...noInput(), act: true }); assert.ok(g.fx.some(e => e.type === 'refuse'));
});

test('only one hunter chases a roach at a time', () => {
  const g = new Game({ seed: 3, stage: 3, bots: 0, god: true }), c = g.colony; put(g, 0, 60);
  c.hunters.forEach((h, i) => { h.cool = 0; h.x = i ? 15 : -15; h.z = 55; });
  for (let i = 0; i < 300; i++) { g.step(DT); assert.ok(c.hunters.filter(h => h.target === 1 && h.state !== 'patrol').length <= T.maxAttackers); }
});

test('sweeps warn before they strike', () => {
  const lane = HABITATS[1].lanes[0];
  assert.equal(sweepAt(lane, 1), null);
  const w = sweepAt(lane, 6.5); assert.ok(w && !w.live);
  const s = sweepAt(lane, 6 + T.sweepWarnSec + 420 / lane.speed);
  assert.ok(s.live && inSweep(lane, s, lane.at, 0) && !inSweep(lane, s, lane.at + 30, 0));
  const g = calmGame({ stage: 1 }); g.colony.t = 6 + T.sweepWarnSec + 1; put(g, lane.at, 0); idle(g, 1);
  assert.equal(g.cause, 'traffic');
});

test('breath runs out underwater and vents refill it', () => {
  const g = calmGame({ stage: 3 }); const d = g.drops[0];
  put(g, d.x + 20, d.z); g.p.breath = 0.2; put(g, d.x, d.z); g.step(DT); assert.ok(g.p.breath > 0.99);
  put(g, 0, 60); g.p.breath = 0; idle(g, T.drownEverySec + 0.1); assert.equal(g.cause, 'drowning');
});

test('secrets pay once', () => {
  const g = calmGame(), s = g.L.secret; put(g, s.x, s.z, s.y); idle(g, 0.2);
  assert.equal(g.stats.secrets, 1); assert.equal(g.p.grit, T.gritStart + 1);
});

test('clear, migrate, molt; overrun moves on without credit', () => {
  const g = calmGame(), c = g.colony;
  c.feed(g.self, c.goal); g.step(DT); assert.equal(c.phase, 'migrate');
  put(g, g.L.exit.x, g.L.exit.z); idle(g, 2); assert.equal(c.phase, 'molt');
  const offer = g.moltOffer(); assert.equal(new Set(offer.map(m => m.id)).size, 3);
  idle(g, 30); assert.equal(c.phase, 'molt', 'solo waits for a choice');
  assert.ok(g.choose(1)); assert.ok(!g.choose(0)); g.step(DT);
  assert.equal(g.stage, 1); assert.ok(g.p.has(offer[1].id)); assert.equal(g.p.grit, T.gritStart + 1);
  c.t = T.quietSec + T.overrunSec; idle(g, 0.1); assert.equal(c.phase, 'migrate'); assert.ok(!c.success);
});

test('each molt changes the body', () => {
  assert.equal(MOLTS.length, 8);
  const g = calmGame(); g.p.molts.add('iron'); g.p.molts.add('hauler'); assert.equal(g.p.maxShell, 6); assert.equal(g.p.cap, 20);
  const q = rig(); q.r.molts.add('wings'); q.run(DT, { leap: true, leapHeld: true }); q.run(0.3, { leapHeld: true }); q.run(DT, { leap: true, leapHeld: true });
  assert.ok(q.ev.includes('flutter'));
});

test('frenzy rewards fast banking', () => {
  const g = calmGame({ goalMul: 2 }); g.colony.feed(g.self, T.frenzyGoal); assert.ok(g.colony.frenzy > 0);
  put(g, 10, 20); assert.equal(g.hurt(g.p, 1, 'toad', null), false);
});

test('an autopilot can win a full migration', () => {
  for (const seed of [1, 2]) {
    const g = new Game({ seed }), b = new Bot(seed, { hero: true });
    while (!g.over && g.time < 900) {
      if (g.colony.phase === 'molt') g.choose(0);
      g.step(DT, b.think(g, g.p, g.self, DT));
      for (const e of g.fx) if (e.type === 'stage') b.reset();
      g.fx.length = 0;
      assert.ok(Number.isFinite(g.p.x + g.p.y + g.p.z));
    }
    assert.ok(g.won, `seed ${seed}: ${g.cause} in stage ${g.stage}`);
    assert.ok(g.stats.cleared >= 3);
  }
});

test('records validate and merge', () => {
  assert.ok(records.valid(records.initial));
  const d = merge(records.initial, { score: 500, ranked: true, live: false, reached: 2, won: false, secrets: [0, 2] });
  assert.deepEqual(d, { best: 500, colony: 0, reached: 2, wins: 0, secrets: 5 });
  assert.equal(merge(d, { score: 900, ranked: false, reached: 1, secrets: [] }).best, 500);
  for (const bad of [null, [], {}, { ...d, x: 1 }, { ...d, reached: 4 }, { ...d, best: -1 }]) assert.ok(!records.valid(bad));
});

test('every golden egg can be reached by climbing', () => {
  for (const L of HABITATS) {
    const t = L.secret; let ok = false;
    for (let k = 0; k < 16 && !ok; k++) for (const R of [10, 16, 24, 40]) {
      const a = (k / 16) * 6.283, x = t.x + Math.cos(a) * R, z = t.z + Math.sin(a) * R;
      if (Math.abs(x) > 108 || Math.abs(z) > 108 || topAt(L, x, z) > L.base(x, z) + 1) continue;
      const q = rig(L, x, L.base(x, z), z);
      for (let i = 0; i < 400 && !ok; i++) {
        const dx = t.x - q.r.x, dz = t.z - q.r.z, d = Math.hypot(dx, dz) || 1;
        if (d < 4 && Math.abs(q.r.y - t.y) < 4) ok = true; else q.run(DT, { mx: dx / d, mz: dz / d });
      }
      if (ok) break;
    }
    assert.ok(ok, L.id);
  }
});
