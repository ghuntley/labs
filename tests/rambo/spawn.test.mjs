import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearSpawn, guardZone, range, repel, sight, spawnPoint, spawns, wavePositions,
} from '../../games/rambo/js/rules.js';

const point = ([x, z]) => ({ x, z });
const camper = { x: 0, z: 0, hp: 100, w: 0 };
const wall = { x: -10, z: 0, w: 1, d: 8, h: 3, bottom: 0 };

test('new and returning seats trade exposed distance for cover, but not for point-blank danger', () => {
  for (const life of [0, 1, 18]) {
    const exposed = point(spawnPoint(1, life, [camper]));
    const covered = point(spawnPoint(1, life, [camper], [wall]));
    assert.ok(range(exposed, camper) > range(covered, camper));
    assert.equal(sight([wall], camper, covered), false);
    assert.deepEqual(point(spawnPoint(1, life, [camper], [{ ...wall, h: 1 }])), exposed);
    const occupied = { ...covered, hp: 80, wind: 0.4, yaw: Math.PI / 2 };
    const clear = point(spawnPoint(1, life, [camper, occupied], [wall]));
    assert.ok(range(clear, occupied) >= 4.5);
    assert.deepEqual(point(spawnPoint(1, life, [camper, { ...occupied, hp: 0 }], [wall])), covered);
  }
});

test('a mercenary lining up a shot or a live rival aiming down a lane changes the safest drop', () => {
  const far = spawnPoint(1, 0, [camper]);
  const yaw = Math.atan2(far[0], -far[1]);
  for (const a of [{ ...camper, wind: 0.6, yaw }, { ...camper, id: 7, yaw, w: 1 }]) {
    const safe = spawnPoint(1, 0, [a]);
    assert.notEqual(safe, far);
    assert.ok((safe[0] * Math.sin(yaw) - safe[1] * Math.cos(yaw)) / range(point(safe), camper) < 0.85);
    assert.equal(spawnPoint(1, 0, [{ ...a, yaw: yaw + Math.PI }]), far);
  }
  assert.notEqual(spawnPoint(1, 1, [camper], [], point(far)), far);
  assert.notEqual(spawnPoint(1, 1, [], [], point(spawns[1])), spawns[1]);
});

test('waves respect every living player, including their blind side, even after authored entries run out', () => {
  const players = [{ ...camper, yaw: 0 }, { x: 12, z: 0, hp: 100, yaw: Math.PI / 2 }];
  const blocked = [[0, 0], [0, -5], [0, 9], [4, 0], [12, 0], [12, -4]];
  assert.deepEqual(wavePositions(9, players, blocked, []), []);
  const open = [{ x: 0, z: 12 }, { x: 0.3, z: 12 }, { x: -9, z: -1 }];
  assert.deepEqual(wavePositions(3, players, [...blocked, [0, -7]], open), [point([0, -7]), open[0], open[2]]);
  assert.deepEqual(wavePositions(1, [{ ...players[0], hp: 0 }], blocked, open), [point([0, 0])]);
});

test('a drop clears only nearby exposed living actors and interrupts wind-up, even at zero separation', () => {
  const source = { ...camper, shield: 2.8 };
  const npc = { ...camper, yaw: 0, wind: 0.7 };
  const rival = { ...camper, x: 1.8, yaw: 0, id: 3 };
  const unaffected = [{ ...camper, x: -3 }, { ...camper, z: -5 }, { ...camper, hp: 0 }, { ...source, z: -1 }];
  const before = structuredClone(unaffected);
  clearSpawn(source, [source, npc, rival, ...unaffected], [{ ...wall, x: -2 }]);
  assert.deepEqual(unaffected, before);
  assert.equal(npc.wind, 0);
  assert.ok(npc.z > 3 && npc.stagger > 0);
  assert.ok(rival.x > 4.5 && rival.stagger > 0);
  assert.equal(source.z, 0);
});

test('a shove stops at thin walls; passing through or spawning in the zone is not camping', () => {
  const a = { ...camper, x: 1, yaw: 0 };
  repel(a, camper, [{ ...wall, x: 2, w: 0.08 }], 3);
  assert.ok(a.x > 1 && a.x <= 1.6);
  const zone = point(spawns[0]);
  Object.assign(a, zone, { shield: 1, stagger: 0 });
  assert.equal(guardZone(a, 10, []), false);
  a.shield = 0;
  assert.equal(guardZone(a, 6.9, []), false);
  a.x += 2;
  assert.equal(guardZone(a, 0.2, []), false);
  a.x -= 2;
  assert.equal(guardZone(a, 6.9, []), false);
  assert.equal(guardZone(a, 0.2, []), true);
  assert.ok(range(a, zone) > 1.6 && a.stagger > 0);
  assert.equal(a.camp, 0);
});
