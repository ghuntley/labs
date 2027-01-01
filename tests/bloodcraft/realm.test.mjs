import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../games/bloodcraft/src/realm.js';

const { OP, HIT } = R;
const pose = (o = {}) => ({ x: R.SPAWN.x, z: R.SPAWN.z, yaw: 0, cls: 1, lvl: 5, hp: 1000, target: -1, flags: 0, ...o });
const ref = (m) => (m.i << 4) | m.gen;
const run = (r, s) => { for (let t = 0; t < s; t += R.TICK) R.step(r); };
function world(n = 1, o = {}) {
  const r = R.createRealm(3, { roamers: 0 });
  for (let i = 1; i <= n; i++) { R.addHero(r, i); R.setPose(r, i, pose(o)); }
  return r;
}
const near = (r, id, m, o = {}) => R.setPose(r, id, pose({ x: m.x + 2, z: m.z, ...o }));
// Chip a mob down within the damage allowance.
function slay(r, id, m) { for (let i = 0; i < 4000 && m.hp > 0; i++) { R.command(r, id, OP.HIT, ref(m), 400, 0); run(r, 0.3); } }

test('every spawn lies inside the valley', () => {
  for (const s of R.SPAWNS) assert.ok(R.openness(s.x, s.z) > 3, `${s.kind} at ${s.x},${s.z}`);
  for (const c of R.CAMPS) assert.ok(R.openness(c.x, c.z) > 3);
});

test('the simulation is deterministic for a seed', () => {
  const a = R.createRealm(42), b = R.createRealm(42);
  run(a, 30); run(b, 30);
  assert.deepEqual(R.encode(a), R.encode(b));
});

test('hits damage, kills credit, mobs respawn and stale hits are ignored', () => {
  const r = world(), m = r.mobs[1], old = ref(m);
  near(r, 1, m);
  assert.ok(R.command(r, 1, OP.HIT, old, 50, 0));
  assert.equal(m.hp, m.max - 50); assert.equal(m.state, 'fight');
  slay(r, 1, m);
  assert.equal(m.state, 'dead');
  assert.deepEqual(r.kills[0].slice(1, 3), [1, [1]]);
  R.setPose(r, 1, pose());
  run(r, 30);
  assert.equal(m.state, 'idle'); assert.equal(m.hp, m.max);
  near(r, 1, m);
  assert.equal(R.command(r, 1, OP.HIT, old, 50, 0), false, 'late hit on a previous life');
  assert.equal(m.hp, m.max);
});

test('damage is range checked and budgeted', () => {
  const r = world(), m = r.mobs[R.SPAWNS.findIndex((s) => s.kind === 'twins')];
  assert.equal(R.command(r, 1, OP.HIT, ref(m), 100, 0), false);
  near(r, 1, m, { lvl: 1 });
  for (let i = 0; i < 100; i++) R.command(r, 1, OP.HIT, ref(m), 60000, 0);
  assert.ok(m.max - m.hp <= R.baseDps(1) * 9 * 1.6 + 1);
});

test('threat follows the 110% rule and taunts override it', () => {
  const r = world(2), m = r.mobs[R.SPAWNS.findIndex((s) => s.kind === 'golem')];
  near(r, 1, m); near(r, 2, m);
  const [a, b] = [r.heroes.get(1), r.heroes.get(2)];
  R.hitMob(r, a, m, 100); run(r, 0.2);
  assert.equal(m.target, 1);
  R.hitMob(r, b, m, 105); run(r, 0.2);
  assert.equal(m.target, 1, '105% does not pull');
  R.hitMob(r, b, m, 20); run(r, 0.2);
  assert.equal(m.target, 2);
  R.hitMob(r, a, m, 1, HIT.TAUNT); run(r, 0.2);
  assert.equal(m.target, 1);
});

test('tanks generate triple threat', () => {
  const r = world(2), m = r.mobs[5];
  near(r, 1, m, { cls: 0 }); near(r, 2, m, { cls: 2 });
  R.hitMob(r, r.heroes.get(1), m, 10); R.hitMob(r, r.heroes.get(2), m, 10);
  assert.ok(m.threat.get(1) > m.threat.get(2) * 2.5);
});

test('mobs leash home and heal', () => {
  const r = world(), m = r.mobs[3];
  near(r, 1, m); R.command(r, 1, OP.HIT, ref(m), 30, 0);
  R.setPose(r, 1, pose({ x: 100, z: 0 }));
  run(r, 20);
  assert.equal(m.state, 'idle'); assert.equal(m.hp, m.max);
});

test('interruptible casts can be kicked', () => {
  const r = world(), m = r.mobs.find((x) => x.kind === 'acolyte');
  near(r, 1, m, { lvl: 6 }); R.command(r, 1, OP.HIT, ref(m), 5, 0);
  for (let i = 0; i < 200 && !m.cast; i++) R.step(r);
  assert.ok(m.cast?.interrupt);
  R.command(r, 1, OP.HIT, ref(m), 5, HIT.KICK);
  assert.equal(m.cast, null);
});

test('telegraph shapes', () => {
  const t = { x: 0, z: 0, yaw: 0, r: 10, r2: 4 };
  assert.ok(R.inShape({ ...t, shape: 'circle' }, 9, 0)); assert.ok(!R.inShape({ ...t, shape: 'circle' }, 11, 0));
  assert.ok(!R.inShape({ ...t, shape: 'ring' }, 3, 0)); assert.ok(R.inShape({ ...t, shape: 'ring' }, 6, 0));
  assert.ok(R.inShape({ ...t, shape: 'cone', r2: 0.7 }, 0, 8)); assert.ok(!R.inShape({ ...t, shape: 'cone', r2: 0.7 }, 0, -8));
  assert.ok(R.inShape({ ...t, shape: 'line', r: 2, r2: 10 }, 1, 8)); assert.ok(!R.inShape({ ...t, shape: 'line', r: 2, r2: 10 }, 3, 8));
});

test('parties: muster, join, share credit, pact and leave', () => {
  const r = world(2), m = r.mobs[2];
  near(r, 1, m, { cls: 2 }); near(r, 2, m, { cls: 1 });
  assert.equal(R.command(r, 1, OP.PACT), false, 'no pact alone');
  R.command(r, 1, OP.MUSTER);
  const a = r.heroes.get(1), b = r.heroes.get(2);
  assert.deepEqual(R.members(r, a).map((h) => h.cls).sort(), [0, 1, 2, 3]);
  R.command(r, 1, OP.INVITE, 2); assert.equal(r.invites.length, 1);
  assert.ok(R.command(r, 2, OP.JOIN, 1));
  assert.equal(a.party, b.party); assert.equal(R.members(r, a).length, 4); assert.equal(r.invites.length, 0);
  assert.ok(R.command(r, 2, OP.PACT)); assert.equal(R.command(r, 1, OP.PACT), false, 'shared cooldown');
  assert.ok(R.pactOn(r, a));
  slay(r, 1, m);
  assert.deepEqual(r.kills.find((k) => k[1] === 2)[2].sort(), [1, 2]);
  assert.ok(R.command(r, 1, OP.HEAL, 2, 200)); assert.ok(b.mend >= 200);
  R.removeHero(r, 1); R.removeHero(r, 2);
  assert.equal(r.parties.size, 0); assert.equal(r.heroes.size, 0);
});

test('healing strangers is refused and a fifth human cannot join', () => {
  const r = world(5);
  assert.equal(R.command(r, 1, OP.HEAL, 2, 100), false);
  for (const i of [2, 3, 4]) assert.ok(R.command(r, i, OP.JOIN, 1));
  assert.equal(R.command(r, 5, OP.JOIN, 1), false);
});

test('a pact spreads wounds across the party', () => {
  const r = world(2), m = r.mobs[4];
  near(r, 1, m); near(r, 2, m);
  R.command(r, 2, OP.JOIN, 1); R.command(r, 1, OP.PACT);
  R.command(r, 1, OP.HIT, ref(m), 10, 0);
  run(r, 5);
  assert.ok(r.heroes.get(1).hurt > 0 && r.heroes.get(2).hurt > 0);
});

test('companions are bounded across a full realm', () => {
  const r = R.createRealm(1);
  for (let i = 1; i <= 8; i++) { R.addHero(r, i); R.setPose(r, i, pose()); R.command(r, i, OP.MUSTER); }
  assert.ok([...r.heroes.values()].filter((h) => h.bot).length <= R.MAX_BOTS);
  run(r, 5);
  assert.ok(JSON.stringify(R.encode(r)).length < 12000);
});

test('the boss walks through three phases, shields behind adds and resets on a wipe', () => {
  const r = world(1), b = r.mobs[R.BOSS], at = { x: R.ARENA.x, z: R.ARENA.z + 5, lvl: 10, cls: 0 };
  R.setPose(r, 1, pose(at)); R.command(r, 1, OP.MUSTER);
  run(r, 12);
  assert.equal(r.boss.phase, 1); assert.equal(b.state, 'fight');
  const h = r.heroes.get(1), kinds = new Set();
  for (let i = 0; i < 400; i++) { R.step(r); if (b.cast) kinds.add(b.cast.kind); for (const x of r.heroes.values()) if (x.bot) x.hp = 1000; b.hp = b.max; }
  for (const k of ['cleave', 'rain', 'burden', 'unhandled']) assert.ok(kinds.has(k), k);
  b.hp = b.max * 0.6; run(r, 0.2);
  assert.equal(r.boss.phase, 2); assert.ok(r.boss.shield);
  const before = b.hp; R.hitMob(r, h, b, 100); assert.equal(before - b.hp, 25);
  for (const i of R.ADDS) if (r.mobs[i].hp > 0) R.hitMob(r, h, r.mobs[i], 1e6);
  run(r, 0.2); assert.ok(!r.boss.shield);
  b.hp = b.max * 0.25; run(r, 0.2); assert.equal(r.boss.phase, 3);
  // wipe
  R.command(r, 1, OP.LEAVE); R.setPose(r, 1, pose({ ...at, hp: 0 }));
  run(r, 10);
  assert.equal(b.state, 'idle'); assert.equal(r.boss.phase, 0); assert.equal(b.hp, b.max);
  // and a real kill
  R.setPose(r, 1, pose(at)); run(r, 1);
  R.hitMob(r, h, b, 1e7);
  const k = r.kills.at(-1); assert.equal(k[1], R.BOSS); assert.ok(k[3] > 0);
});

test('views round-trip through the wire format', () => {
  const r = world(), m = r.mobs[6];
  near(r, 1, m, { target: 6 }); R.command(r, 1, OP.MUSTER); R.command(r, 1, OP.HIT, ref(m), 20, 0); run(r, 1);
  const v = R.decode(JSON.parse(JSON.stringify(R.encode(r))));
  assert.equal(v.mobs.length, R.SPAWNS.length);
  assert.ok(Math.abs(v.mobs[6].x - m.x) < 0.06); assert.equal(v.mobs[6].state, m.state); assert.equal(v.mobs[6].hp, Math.ceil(m.hp));
  assert.equal(v.bots.length, 3); assert.ok(v.heroes.get(1).party);
});
