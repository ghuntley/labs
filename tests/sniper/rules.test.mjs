import test from 'node:test';
import assert from 'node:assert/strict';
import {
  offset,
  point,
  speed,
  hitZone,
  xray,
  caption,
  damage,
  sweep,
  blockFraction,
  sightRange,
  Replay,
  recordShot,
  random,
  chooseSpawn,
  aim,
  eye,
} from '../../games/sniper/js/rules.js';
import { soldier, resetPost, down, tickPost, patrol } from '../../games/sniper/js/actors.js';
import { walk, spawns, posts } from '../../games/sniper/js/world.js';
import { cinema, duration } from '../../games/sniper/js/cinema.js';
import { Scene, PerspectiveCamera, Vector3 } from '../../games/sniper/vendor/three-0.170.0.module.min.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const shot = { origin: { x: 0, y: 1.45, z: 0 }, yaw: 0, pitch: 0, wind: 2, shotId: 3 };
const target = { x: 0, y: 0, z: -100, hp: 100, crouch: false, yaw: Math.PI, pitch: 0, scope: true };

test('ballistics integrate gravity, flight time and signed crosswind in the shooter frame', () => {
  for (let m = 2; m <= 200; m += 3) {
    const a = offset(m, 2),
      b = offset(m * 2, -2),
      p = point(shot, m);
    near(a.t, m / speed);
    near(a.fall, 4.905 * a.t * a.t);
    near(a.fall * 4, b.fall);
    near(-a.drift * 4, b.drift);
    near(p.y, 1.45 - a.fall);
    near(p.x, a.drift);
    near(p.z, -m);
    const right = point({ ...shot, yaw: Math.PI / 2 }, m);
    near(right.z, a.drift);
    near(right.x, m);
    assert.ok(a.drift > 0);
  }
  assert.deepEqual(point(shot, 0), shot.origin);
});

test('sweep cannot tunnel, credits nearest hit and ignores dead targets', () => {
  const far = { ...target, z: -181 };
  const trace = (actors, solids = []) => sweep(shot, 0, 200, actors, solids);
  const result = trace([far, target]);
  assert.equal(result.target, target);
  assert.ok(Math.abs(result.range - 100) < 0.001);
  assert.equal(result.zone, 2);
  assert.equal(sweep(shot, 0, 99, [target], []), null);
  const partial = sweep(shot, 99, 102, [target], []);
  assert.equal(partial.target, target);
  assert.equal(partial.zone, 2);
  assert.ok(Math.abs(partial.range - result.range) < 0.001);
  assert.equal(trace([{ ...target, hp: 0 }, far]).target, far);
  const wall = { x1: -1, x2: 1, z1: -53, z2: -50, y1: 0, y2: 3 };
  assert.deepEqual(trace([target], [wall]), { range: 50 });
  near(blockFraction(shot.origin, target, [wall]), 0.5);
  near(sightRange(shot.origin, 0, 0, [target], [wall]), 50);
  near(sightRange(shot.origin, 0, 0, [target], []), 100);
  assert.equal(sweep({ ...shot, wind: 15 }, 0, 200, [far], []), null);
  const drum = { ...target, barrel: true, y: 0.6 };
  assert.equal(trace([drum]).target, drum);
});

test('hit zones account for crouch, shoulders, skull, vitals and misses', () => {
  for (const [height, side, zone] of [
    [1.66, 0, 1],
    [1.3, 0.02, 2],
    [1.28, -0.17, 3],
    [1.3, 0.3, 4],
    [0.94, 0, 4],
    [0.62, 0, 5],
    [1.65, 0.24, 0],
    [1.9, 0, 0],
    [1.34, 0.32, 0],
  ]) {
    assert.equal(hitZone(height, side), zone);
    assert.equal(hitZone(height - 0.52, side, true), zone);
  }
  assert.equal(hitZone(-0.1, 0), 0);
  for (const zone of [1, 2, 3]) {
    assert.equal(damage(zone, 10), 100);
    assert.ok(xray({ zone, m: 10, pvp: false }));
  }
  assert.ok(damage(4, 99) < 100);
  assert.equal(damage(4, 100), 100);
  assert.equal(xray({ zone: 4, m: 99, pvp: false }), false);
  assert.equal(xray({ zone: 4, m: 100, pvp: false }), true);
  assert.equal(xray({ zone: 5, m: 10, pvp: true }), true);
  assert.equal(xray({ zone: 0, m: 200, pvp: true }), false);
  assert.equal(caption({ zone: 2, m: 142 }), 'Heart shot · 142 m');
  assert.equal(caption({ zone: 1, m: 109, pvp: true }), 'Sniper duel · 109 m');
});

test('one-shot buffer snapshots the target, trajectory, wind and shatter seed, not live references', () => {
  const replay = new Replay();
  assert.equal(replay.read(), null);
  const actor = { ...target, rig: { render() {} } },
    s = recordShot(shot, actor, 2, 100.11);
  replay.store(s);
  actor.y = 83;
  s.target.z = 33;
  s.origin.x = 77;
  const a = replay.read();
  a.target.x = 900;
  const b = replay.read();
  assert.deepEqual(b, recordShot(shot, target, 2, 100.11));
  assert.equal('rig' in b.target, false);
  const scatter = ({ seed }) => Array.from({ length: 224 }, random(seed));
  assert.deepEqual(scatter(a), scatter(b));
  for (let m = 0; m < 100; m += 5) assert.deepEqual(point(b, m), point(shot, m));
  replay.store(recordShot({ ...shot, shotId: 4 }, target, 1, 120));
  assert.notEqual(replay.read().seed, b.seed);
  assert.equal(replay.read().zone, 1);
});

test('cinema evaluates the same flight, cutaway, and impact across frame rates and intervening shots', () => {
  const world = new Scene(),
    camera = new PerspectiveCamera(),
    film = cinema(world, null);
  const buffer = new Replay();
  buffer.store(recordShot(shot, { ...target, stride: 0.83, kick: 0.18 }, 2, 100, 1.36));
  function run(fps) {
    film.start(buffer.read());
    const events = [],
      audio = { impact: () => events.push('impact'), crack: () => events.push('crack') };
    const frames = [];
    for (let i = 1; i <= 5 * fps; i++) {
      const frame = film.frame(1 / fps, camera, audio);
      if (frame.done) {
        assert.ok(i / fps >= duration && i / fps < duration + 2 / fps);
        break;
      }
      if (i === fps) {
        assert.equal(frame.cut, 0);
        frames.push([...camera.position, ...camera.quaternion]);
      }
      if (i === 4 * fps) {
        assert.ok(frame.cut && frame.banner);
        film.overlay({
          clearDepth() {},
          render(scene, cam) {
            const debris = scene.children.find((n) => n.isInstancedMesh);
            assert.ok(debris.visible && debris.count > 100);
            frames.push([...cam.position, ...cam.quaternion, ...debris.instanceMatrix.array]);
          },
        });
      }
    }
    assert.deepEqual(events, ['crack', 'impact']);
    assert.equal(frames.length, 2);
    film.clear();
    return frames.flat();
  }
  const first = run(30);
  film.start(recordShot({ ...shot, shotId: 11 }, target, 1, 20));
  film.frame(3.5, camera, {});
  for (const hz of [60, 144]) {
    const next = run(hz);
    assert.equal(first.length, next.length);
    first.forEach((n, i) => near(n, next[i]));
  }
  for (const reduced of [false, true]) {
    film.start(buffer.read());
    const { flash, banner } = film.frame(2.9, camera, {}, reduced);
    assert.equal(banner, true);
    assert.equal(flash > 0, !reduced);
    film.overlay({
      clearDepth() {},
      render(scene) {
        assert.equal(scene.children.find((n) => n.isPointLight).visible, !reduced);
      },
    });
  }
  film.dispose();
});

test('spawn selection avoids nearby exposed posts, rotates with lives and ignores corpses', () => {
  assert.deepEqual(chooseSpawn(spawns, []), spawns[0]);
  assert.notDeepEqual(chooseSpawn(spawns, [], 1, 1), spawns[0]);
  const threat = { ...spawns[0], hp: 100 };
  assert.notEqual(chooseSpawn(spawns, [threat]), spawns[0]);
  assert.equal(chooseSpawn(spawns, [{ ...threat, hp: 0 }]), spawns[0]);
  const [a, b] = [
    { x: 0, y: 0, z: -100 },
    { x: 0, y: 0, z: -120 },
  ];
  assert.equal(
    chooseSpawn([a, b], [{ ...target, z: 0, yaw: 0 }], 1, 0, [{ x1: -2, x2: 2, y1: -1, y2: 5, z1: -112, z2: -110 }]),
    b
  );
});

test('nine respawning posts cover the opening, tower, roofs, flanks, viaduct and spillway', () => {
  const roster = posts.map(resetPost);
  assert.equal(roster.length, 9);
  assert.equal(roster.filter((a) => a.patrol).length, 4);
  assert.equal(roster.filter((a) => a.z === -34 && a.patrol).length, 2);
  assert.ok(roster.some((a) => a.x === 24 && a.y > 27 && a.sniper));
  assert.ok(roster.some((a) => a.z < -100 && a.sniper));
  for (const side of [-1, 1]) {
    assert.ok(roster.some((a) => a.x * side > 50));
    assert.ok(roster.some((a) => a.x * side > 0 && a.z > -4 && [13, 16].includes(a.y)));
  }
  const start = spawns[0];
  for (const wind of [-4.6, 0, 4.6]) {
    const hit = sweep({ ...start, origin: eye(start), wind }, 0, 400, roster, []);
    assert.ok(hit.target.sniper && !hit.target.patrol);
    assert.equal(Math.round(hit.range), 48);
    assert.equal(damage(hit.zone, hit.range), 100);
  }
  for (const a of roster) {
    down(a);
    assert.equal(tickPost(a, 6.9), false);
    assert.equal(tickPost(a, 4.2), true);
    assert.deepEqual([a.hp, a.life, a.x], [100, 1, a.home]);
  }
});

test('near and distant snipers share aim, stance and glass; protection is visible without scoping', () => {
  const { root, tip, pose } = soldier(new Scene(), true, null);
  const actor = { ...target, yaw: 1.2, pitch: 0.35, shield: true };
  const glint = root.getObjectByProperty('isSprite', true);
  const guard = root.children.find((n) => n.isMesh && n.material.transparent);
  const dir = aim(actor.yaw, actor.pitch);
  let standing;
  for (const distant of [false, true]) {
    for (const crouch of [false, true]) {
      pose({ ...actor, crouch }, 0, 1, 1, distant);
      const glass = glint.getWorldPosition(new Vector3());
      standing ??= glass.y;
      near(glass.y, standing - (crouch ? 0.52 : 0));
      assert.ok(guard.visible && glint.visible);
      const forward = new Vector3(0, 0, -1).transformDirection(tip.parent.matrixWorld);
      for (const axis of ['x', 'y', 'z']) near(forward[axis], dir[axis]);
    }
    pose({ ...actor, scope: false }, 0, 1, 1, distant);
    assert.ok(guard.visible && !glint.visible);
    pose({ ...actor, shield: false }, 0, 1, 1, distant);
    assert.ok(!guard.visible && glint.visible);
  }
});

test('snipers acquire, glint, fire, take cover, die and return to their posts indefinitely', () => {
  const a = resetPost({ x: 0, y: 0, z: 0, sniper: true }, 0),
    level = { solids: [] };
  let fired = 0;
  const tick = (seconds) => patrol(a, target, level, seconds, 4, () => fired++);
  tick(2);
  assert.equal(a.phase, 'aim');
  assert.ok(a.scope);
  tick(4);
  assert.equal(fired, 1);
  assert.ok(a.crouch);
  assert.ok(!a.scope);
  for (let life = 1; life < 16; life++) {
    down(a);
    a.x = 15;
    assert.equal(tickPost(a, 6), false);
    assert.equal(a.hp, 0);
    assert.equal(tickPost(a, 1.1), true);
    assert.equal(a.life, life);
    assert.equal(a.hp, 100);
    assert.equal(a.x, 0);
    assert.equal(a.phase, 'watch');
    assert.ok(!a.crouch && !a.scope);
  }
  level.solids.push({ x1: -2, x2: 2, z1: -30, z2: -20, y1: -1, y2: 2 });
  tick(3);
  assert.ok(!a.scope);
  assert.equal(fired, 1);
  assert.equal(eye({ ...a, crouch: true }).y, 1.1);
});

test('walking follows a stair grade, slides on walls and stops at map edges', () => {
  const map = {
    floors: [{ x1: -1, x2: 1, z1: 0, z2: 5, y: 3, slope: 0.5 }],
    solids: [{ x1: 0.6, x2: 0.9, y1: 3, y2: 9, z1: 0, z2: 6 }],
  };
  const p = { x: 0, z: 0, y: 3 };
  for (let i = 0; i < 15; i++) walk(map, p, 0.25, 0.5);
  assert.equal(p.x, 0.25);
  assert.equal(p.z, 5);
  assert.equal(p.y, 5.5);
});
