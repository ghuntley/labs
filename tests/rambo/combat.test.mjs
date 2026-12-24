import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../games/rambo/js/engine.js';
import { chainsaw } from '../../games/rambo/js/weapons.js';
import { Group, Vector3 } from '../../games/rambo/vendor/three-0.170.0.module.min.js';
import { SAW, SHIELD_TIME, guns, sawTargets, snapshot, weaponIndex } from '../../games/rambo/js/rules.js';
import { formats, createProgress } from '../../games/progress.js';
import { registry } from '../../services/realtime/registry.mjs';

const wire = registry.get('rambo').liveModes['yard-v2'];
const none = () => {};
const anchored = { getWorldPosition: () => new Vector3() };
const rig = () => ({
  root: { visible: true }, pose: none, reset() { this.root.visible = true; },
  flame: anchored, exhaust: anchored, ember: anchored,
});
const idle = { x: 0, z: 0, dx: 0, dy: 0, shoot: false };

// Drive the real control, damage and replication code without a GPU. Only
// presentation and the transport are replaced, not the combat rules.
function yard(seat = 1) {
  const log = { events: [], feed: [], sweeps: [], sparks: [], gibs: [], waves: [], send: [] };
  const game = new Game({
    running: true, seat, walls: [], peers: new Map(), time: 0, stride: 0, trauma: 0, smokeTimer: 0,
    player: { rig: rig(), w: SAW, k: 0, d: 0, score: 0, f: 0, p: 0, death: null },
    record: { ...formats.rambo.initial }, npcs: { roster: [], update: none },
    input: { sample: () => idle }, audio: { shot: none, rack: none, splat: none },
    fx: {
      update: none, smoke: none, exhaust: none, eject: none, impact: none,
      spark: (pos, shield) => log.sparks.push(shield), grind: pos => log.sweeps.push(pos),
      wave: a => log.waves.push(a), burst: (...args) => log.gibs.push(args),
    },
    hud: { live: none, mark: none, event: none, feed: msg => log.feed.push(msg) },
    net: { emit: e => log.events.push(e), send: s => log.send.push(s) },
    camera: { position: new Vector3(0, 1.3, 2), getWorldDirection: () => new Vector3(0, 0, -1) },
    lamp: { intensity: 0 }, light: none, follow: none, draw: none, lifeEnd: none, checkpoint: none,
  });
  game.spawn();
  Object.assign(game.player, { x: 0, z: 0, yaw: 0 });
  return { game, p: game.player, log };
}
function peer(game, id, state) {
  const a = { id, seq: 0, rig: rig(), label: { sprite: {} }, shots: [] };
  game.peers.set(id, a);
  game.receive([{ seatId: id, seq: 1, state }], game.seat);
  return a;
}

test('all three slots cycle both ways, reload never consumes saw fuel, and a saved saw boots again', t => {
  const { game, p } = yard();
  p.w = 0;
  for (const next of [1, 2, 0]) {
    game.control(0.05, { ...idle, swap: -1 });
    assert.equal(p.w, next);
  }
  assert.deepEqual([0, 2, 1].map(i => weaponIndex(i, -2)), [2, 1, 0]);
  game.control(0.05, { ...idle, swap: 2 });
  assert.equal(p.w, SAW);
  assert.equal(guns[p.w].name, 'Chainsaw');
  for (let i = 0; i < 100; i++) game.control(0.02, { ...idle, shoot: true, reload: true });
  assert.ok(p.f >= 16 && p.f <= 20);
  assert.equal(p.rev > 0, true);
  assert.equal(p.flash, 0);
  assert.equal(p.reload, 0);
  assert.deepEqual(p.rounds, [100, 8, Infinity]);
  let saved;
  globalThis.localStorage = { getItem: () => saved, setItem: (_, s) => { saved = s; } };
  t.after(() => delete globalThis.localStorage);
  game.checkpoint = createProgress('rambo').checkpoint;
  game.save();
  assert.equal(createProgress('rambo').data.weapon, SAW);
  game.control(0.03, { ...idle, swap: 1 });
  assert.equal(p.rev, 0);
  assert.equal(snapshot(p).rev, false);
});

test('the chain is a moving loop, with a separate exhaust port and throttle pose', () => {
  const saw = chainsaw(new Group());
  const teeth = saw.root.getObjectByProperty('isInstancedMesh', true);
  assert.ok(teeth.count >= 24);
  assert.equal(saw.exhaust.parent, saw.root);
  saw.animate(0.02, 0.02, false);
  const idle = teeth.instanceMatrix.array.slice(), tilt = saw.root.rotation.x;
  saw.animate(0.02, 0.04, true);
  assert.notDeepEqual(teeth.instanceMatrix.array, idle);
  assert.notEqual(saw.root.rotation.x, tilt);
  assert.ok(teeth.instanceMatrix.array.every(Number.isFinite));
});

test('saw sweeps the facing cone at the exact reach, rejects cover, rear, side and corpses', () => {
  const p = { x: 0, z: 0, yaw: 0 };
  const targets = [[0, -2.25], [0.8, -1], [0, -2.251], [-1, -0.2], [0, 0.8], [0, -1]]
    .map(([x, z], i) => ({ x, z, hp: i === 5 ? 0 : 100 }));
  assert.deepEqual(sawTargets(p, targets, []), targets.slice(0, 2));
  const wall = { x: 0, z: -0.6, w: 3, d: 0.12, h: 0.98, bottom: 0 };
  assert.deepEqual(sawTargets(p, targets, [wall]), []);
  assert.deepEqual(sawTargets({ ...p, yaw: Math.PI }, targets, []), [targets[4]]);
});

test('contact pulls once per sweep, staggers, sprays every tick and gibs each kill exactly once', () => {
  const { game, p, log } = yard();
  const npc = { rig: rig(), hp: 88, x: 0, z: -2, wind: 0.6 };
  game.npcs.roster.push(npc);
  game.fire();
  assert.equal(npc.hp, 60);
  assert.equal(npc.wind, 0);
  assert.ok(npc.stagger > 0 && p.grind > 0 && game.trauma > 0.5);
  assert.ok(p.z < 0 && p.z >= -0.21);
  game.fire(); game.fire(); game.fire(); game.fire();
  assert.equal(npc.hp, 0);
  assert.equal(npc.rig.root.visible, false);
  assert.equal(log.sweeps.length, 4);
  assert.equal(log.gibs.length, 1);
  assert.equal(log.gibs[0][3], true);
  assert.equal(game.record.totalGibs, 1);
  assert.equal(p.k, 1);
  assert.equal(p.score, 250);
  assert.equal(log.events.length, 0);
});

test('holding forward and Fire bites into an offset target instead of running past it at low FPS', () => {
  const { game, p } = yard();
  const npc = { rig: rig(), hp: 88, x: 0.6, z: -2 };
  game.npcs.roster.push(npc);
  for (let frame = 0; frame < 7; frame++) game.control(0.085, { ...idle, z: 1, shoot: true });
  assert.equal(p.f, 4);
  assert.equal(npc.hp, 0);
  assert.ok(p.z < 0 && p.z > npc.z);
  const z = p.z;
  game.control(0.085, { ...idle, z: -1, shoot: true });
  assert.ok(p.z - z > 0.3, 'backpedal at full speed');
});

test('shield blocks NPC and live hits until real-time expiry; every weapon drops it on a miss', () => {
  const { game, p, log } = yard();
  const npc = { x: 0, z: -2, w: 1, yaw: Math.PI, wind: 0.5 };
  const hit = { shot: 1, w: 2, hits: [[1, 0, 28, 171, 0]] };
  game.damage(19, 2, npc);
  assert.ok(npc.z < -2 && npc.stagger > 0 && !npc.wind);
  game.update(0.05, SHIELD_TIME - 0.01);
  game.incoming(hit, 2);
  assert.equal(p.hp, 100);
  assert.deepEqual(log.sparks, [true, true]);
  assert.equal(log.gibs.length + log.sweeps.length, 0);
  game.update(0.02);
  assert.equal(p.shield, 0);
  game.incoming({ ...hit, shot: 2 }, 2);
  game.damage(19, 2, npc);
  assert.equal(p.hp, 53);
  for (const w of [0, 1, SAW]) {
    game.spawn();
    p.w = w;
    assert.equal(snapshot(p).shield, 2800);
    game.fire();
    assert.equal(p.shield, 0);
    game.damage(10, 2, npc);
    assert.equal(p.hp, 90);
  }
});

test('a visible shield reflects gunfire and the saw without sending a claim or pulling the camper in', () => {
  for (const w of [0, 1, SAW]) {
    const { game, p, log } = yard();
    p.w = w;
    const target = peer(game, 2, { ...snapshot(p), z: -170 });
    game.fire();
    assert.equal(target.hp, 100);
    assert.equal(target.shots.length + log.events.length + log.sweeps.length, 0);
    assert.deepEqual(log.sparks, [true]);
    assert.ok(p.z > 0 && p.stagger > 0 && !p.grind);
    game.control(0.12, { ...idle, shoot: true });
    assert.equal(p.f, 1);
  }
});

test('an early live event exposes the shooter even before the next motion sample', () => {
  const { game, p } = yard();
  const state = { ...snapshot(p), z: -210 };
  const attacker = peer(game, 2, state);
  game.incoming({ w: SAW, shot: 1, hits: [[1, 0, 28, 210, 0]] }, 2);
  assert.equal(attacker.shield, 0);
  assert.equal(p.hp, 100);
  game.receive([{ seatId: 2, seq: 2, state: { ...state, shield: 2510 } }], 1);
  assert.equal(attacker.shield, 0);
  game.fire();
  assert.equal(attacker.shots.length, 1);
});

test('a shield bounce mid-sweep cannot stretch another claim past the wire reach', () => {
  const { game, p, log } = yard();
  peer(game, 2, { ...snapshot(p), z: -125 });
  const other = { id: 3, hp: 100, rig: rig(), state: { d: 2 }, x: 0, z: -2.25, shots: [] };
  game.peers.set(3, other);
  p.boost = 5;
  game.fire();
  assert.ok(p.z > 0);
  assert.ok(wire.validateEvent(log.events[0]));
  assert.deepEqual(log.events[0].hits, [[3, 2, 44, 225, 0]]);
});

test('a remote spawn clears controlled actors once, not on subsequent motion or initial roster recovery', () => {
  const { game, p, log } = yard();
  const state = { ...snapshot(p), z: -2 };
  p.shield = 0;
  peer(game, 2, state);
  assert.ok(p.z > 3 && p.stagger > 0);
  const repeat = { seatId: 2, seq: 2, state: { ...state, shield: 2500 } };
  game.receive([repeat], 1);
  assert.equal(log.waves.length, 2); // own spawn and the new seat
  game.seat = null;
  game.peers.clear();
  peer(game, 2, state);
  assert.equal(log.waves.length, 2);
});

test('saw snapshots, multi-victim hits and sticky PvP verdicts agree across simulations and respawn', () => {
  const { game: attacker, p, log } = yard(1);
  const { game: victim, p: v, log: other } = yard(2);
  v.z = -2;
  v.shield = 0;
  const initial = snapshot(v);
  const rival = peer(attacker, 2, initial);
  const second = { id: 3, hp: 100, rig: rig(), state: { d: 7 }, x: 0.4, z: -1.8, shots: [] };
  attacker.peers.set(3, second);
  peer(victim, 1, snapshot(p));
  let previous;
  for (let i = 1; i <= 4; i++) {
    attacker.fire();
    const motion = snapshot(p);
    assert.ok(wire.validate(motion, previous));
    assert.ok(motion.rev && !motion.shield);
    assert.ok(Buffer.byteLength(JSON.stringify(motion)) <= 256);
    victim.receive([{ seatId: 1, seq: i + 1, state: motion }], 2);
    assert.ok(victim.peers.get(1).rev > 0 && !victim.peers.get(1).flash);
    previous = motion;
    const event = log.events.at(-1);
    assert.ok(wire.validateEvent(event, log.events.at(-2)));
    assert.equal(event.w, 2);
    assert.deepEqual(event.hits.map(h => h.slice(0, 3)), [[2, 0, 28], [3, 7, 28]]);
    victim.incoming(event, 1);
  }
  assert.equal(other.sweeps.length, 4);
  assert.equal(v.hp, 0);
  assert.equal(p.k, 0); // events aren't credit
  const death = other.send.at(-1);
  assert.ok(wire.validate(death, initial));
  assert.equal(death.death.w, SAW);
  assert.match(other.feed.at(-1), /sawed/);
  attacker.peers.delete(3);
  p.w = 0; p.rev = 0; // credit follows the killing shot, not the equipped weapon
  attacker.receive([{ seatId: 2, state: death, seq: 2 }], 1);
  assert.equal(p.score, 450);
  assert.equal(attacker.record.pvpKills, 1);
  assert.equal(attacker.record.totalGibs, 1);
  assert.match(log.feed.at(-1), /shredded/);
  assert.equal(rival.rig.root.visible, false);
  victim.spawn();
  const next = snapshot(v);
  assert.ok(wire.validate(next, death));
  attacker.receive([{ seatId: 2, state: next, seq: 3 }], 1);
  assert.equal(p.k, 1);
  assert.ok(rival.shield > 0 && rival.rig.root.visible);
  v.shield = 0;
  victim.incoming(log.events.at(-1), 1);
  assert.equal(v.hp, 100);
});
