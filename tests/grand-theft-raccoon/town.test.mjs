import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, jump } from '../../games/grand-theft-raccoon/game.js';
import { T, RIDES } from '../../games/grand-theft-raccoon/tuning.js';
import { generate, Stream, actorAt, obstruction } from '../../games/grand-theft-raccoon/world.js';
import { stickVector } from '../../games/grand-theft-raccoon/input.js';

const snapshot = (c) => JSON.parse(JSON.stringify(c));
const idle = { x: 0, z: 0, orbit: 0 };
function play(g, seconds, input = idle) {
  for (let i = 0; i < Math.round(seconds / T.stepSec); i++) g.step(input, T.stepSec);
}
test('same seed and signed coordinates reproduce scenery, traffic, loot, heists and destinations', () => {
  for (const [x, z] of [
    [1, 5],
    [-2, -12],
    [8333, -511],
    [0, 0],
  ]) {
    const a = generate(742, x, z),
      b = generate(742, x, z),
      c = generate(2190, x, z);
    assert.deepEqual(snapshot(a), snapshot(b));
    assert.notDeepEqual(a.buildings, c.buildings);
    assert.notDeepEqual(a.vault, c.vault);
    assert.deepEqual(
      a.actors.map((o) => actorAt(a, o, 11.72)),
      b.actors.map((o) => actorAt(b, o, 11.72))
    );
    for (const kind of ['ride', 'bin', 'picnic', 'hedge', 'vault', 'dumpster'])
      assert.ok(a.objects.some((o) => o.kind === kind));
    assert.equal(a.objects.filter((o) => o.ride).length, 4);
  }
});
test('50 km across both axes reuses the same 25 chunk slots and retires art, colliders, NPCs and modified props', () => {
  const slots = new Set(),
    art = new Set(),
    actors = new Set();
  const s = new Stream(111, (c) => {
    art.delete(c.art);
    for (const a of c.actors) actors.delete(a);
  });
  for (let i = -1024; i <= 1024; i++) {
    if (!s.update({ x: i * 23.55, z: i * -12.08 })) continue;
    let n = 0;
    for (const c of s.active.values()) {
      assert.ok(Math.abs(c.i - s.i) <= 2 && Math.abs(c.j - s.j) <= 2);
      slots.add(c);
      if (!c.art) c.art = { packet: new Float32Array(72) };
      art.add(c.art);
      for (const a of c.actors) actors.add(a);
      n += c.objects.length + c.solids.length + c.hiding.length;
    }
    assert.ok(n <= 25 * 50);
    assert.equal(art.size, 25);
    assert.equal(actors.size, 100);
    assert.equal(s.active.size, 25);
    assert.equal(slots.size, 25);
    assert.equal(s.created, 25);
  }
  assert.ok(s.recycled > 3000);
  s.reset(111);
  assert.equal(art.size, 0);
  assert.equal(actors.size, 0);
  s.update({ x: 0, z: 0 });
  assert.equal(s.created, 25);
  assert.deepEqual(snapshot(s.active.get('0,0')), snapshot(generate(111, 0, 0)));
});
test('coyote, pre-landing buffer, short tap, no double jump, release, death and pause', () => {
  const g = new Game(2),
    p = g.p;
  const air = (grace, buffer) => Object.assign(p, { grace, jump: buffer, y: 1, vy: 0, ground: false });
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
    air(0.1, 1);
    assert.equal(jump(p, true, dt, 0), 'jump');
    assert.equal(p.grace, 0);
    p.jump = T.jumpBufferMs;
    assert.equal(jump(p, true, dt, 0), '');
    air(0, 1);
    assert.equal(jump(p, true, dt, 0), '');
    for (const offset of [-0.01, 0.01]) {
      air(0, dt * 1000 + offset);
      p.y = 0.001;
      p.vy = -2;
      assert.equal(jump(p, false, dt, 0), offset > 0 ? 'jump' : 'land');
      if (offset > 0) assert.equal(p.vy, ((2 * T.jumpHeightM) / T.apexSec) * T.cutRatio);
    }
  }
  g.press('jump');
  g.press('grab');
  g.clearInput();
  assert.equal(p.jump, 0);
  assert.equal(g.queue, null);
  g.press('jump');
  g.bust('test');
  play(g, 0.15);
  assert.ok(g.p.ground);
  assert.equal(g.progress.hops, 0);
});
test('fixed-step input replays at 30, 60 and 144 Hz have identical jumps and travel', () => {
  function replay(hz) {
    const g = new Game(2);
    g.press('jump');
    let debt = 0,
      apex = 0;
    for (let n = 0; n < hz; n++) {
      debt += 1 / hz;
      while (debt + 1e-10 >= T.stepSec) {
        g.step({ ...idle, z: 1, held: true }, T.stepSec);
        debt -= T.stepSec;
        apex = Math.max(apex, g.p.y);
      }
    }
    assert.ok(apex > T.jumpHeightM && apex < T.jumpHeightM + 0.4);
    assert.ok(g.p.ground);
    return [g.p.z, apex, g.progress.hops];
  }
  assert.deepEqual(replay(30), replay(60));
  assert.deepEqual(replay(144), replay(60));
  assert.deepEqual(stickVector(0.08, 0.08), { x: 0, z: 0, boost: false });
  assert.ok(Math.abs(stickVector(1, 1).x - Math.SQRT1_2) < 1e-6);
});
test('first route: tip, approach, crack, distract, carry across a seam, deliver once', () => {
  const events = [];
  const g = new Game(333, (k) => events.push(k));
  const press = (k) => {
    g.press(k);
    play(g, 0.1);
  };
  press('grab');
  assert.equal(g.world.heat, 1);
  assert.equal(g.world.snacks, 3);
  play(g, 1.63, { ...idle, z: 1 });
  press('grab');
  assert.equal(g.world.job.stage, 1);
  press('honk');
  assert.equal(g.world.job.stage, 2);
  press('grab');
  assert.equal(g.world.job.stage, 3);
  assert.equal(g.world.heat, 3);
  play(g, 3.88, { ...idle, z: 1 });
  assert.equal(g.stream.j, -1);
  press('grab');
  press('grab');
  assert.equal(g.world.jobs, 1);
  assert.equal(g.world.job, null);
  assert.equal(g.world.heat, 0);
  assert.ok(g.world.cash >= 520);
  assert.equal(events.filter((e) => e === 'passed').length, 1);
});
test('all four rides steer, boost and park; only the board and trolley can hop', () => {
  for (let i = 1; i < RIDES.length; i++) {
    const g = new Game(45),
      v = g.stream.active.get('0,0').objects[19 + i];
    Object.assign(g.p, { x: v.x, z: v.z });
    g.context();
    g.press('ride');
    play(g, 0.04);
    assert.equal(g.p.ride, i);
    play(g, 0.2, { ...idle, x: 0.3, z: 1, boost: true });
    const speed = g.p.speed;
    assert.ok(speed > 0);
    assert.ok(g.p.yaw > 0);
    g.press('jump');
    play(g, 0.09, { ...idle, z: 1, held: true });
    assert.equal(g.progress.hops, i > 2 ? 0 : 1);
    if (i > 2) assert.ok(g.p.speed < speed);
    g.press('ride');
    play(g, 0.1);
    assert.equal(g.p.ride, 0);
    assert.equal(g.world.cars[0].owner, 0);
  }
});
test('timing a skateboard ollie over a bin grants a burst without looting it', () => {
  const g = new Game(9);
  g.press('ride');
  play(g, 0.05);
  Object.assign(g.p, { x: 8, z: 31.5, vz: -11 });
  g.press('jump');
  play(g, 0.78, { ...idle, z: 1, held: true });
  assert.ok(g.p.burst > 0);
  assert.equal(g.world.tips.length, 0);
});
test('LOS breaks behind walls, cover cools stars, idle theft risks a bust and a recoverable bag', () => {
  const wall = { x: 0, z: 0, w: 5, d: 6 };
  assert.ok(obstruction({ x: -7, z: 1 }, { x: 9, z: -1 }, [wall]) < 1);
  assert.equal(obstruction({ x: -7, z: 5 }, { x: 7, z: 5 }, [wall]), 1);
  const g = new Game(2);
  g.press('grab');
  play(g, 0.2);
  assert.ok(g.world.hot > 0);
  const cover = g.stream.cover[0];
  Object.assign(g.p, { x: cover.x, z: cover.z });
  play(g, 5);
  assert.ok(g.hidden);
  assert.equal(g.world.heat, 0);
  assert.equal(g.world.hot, 0);
  const h = new Game(3);
  h.press('grab');
  play(h, 16);
  assert.ok(h.progress.busted);
  assert.equal(h.world.hot, 0);
  assert.ok(h.world.bag);
  assert.equal(h.hidden, 'alley');
  assert.notEqual(h.p.x, h.world.bag.x);
  Object.assign(h.p, { x: h.world.bag.x, z: h.world.bag.z });
  h.context();
  h.press('grab');
  play(h, 0.1);
  assert.equal(h.world.bag, null);
  assert.equal(h.world.cash, 20);
});
