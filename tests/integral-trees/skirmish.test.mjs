import test from 'node:test';
import assert from 'node:assert/strict';
import { T, CLASSES } from '../../games/integral-trees/core/tuning.js';
import { createMatch, CALLS, GUNSHIP } from '../../games/integral-trees/core/skirmish.js';
import { ARENAS, TEAMS, arena } from '../../games/integral-trees/core/arenas.js';
import { War, announce } from '../../games/integral-trees/core/war.js';
import { CALLS as VOICED } from '../../games/integral-trees/story/script.js';

const run = (m, s) => { const ev = []; for (let i = 0; i < Math.round(s * 20); i++) { m.sim.step(0.05); ev.push(...m.sim.events.splice(0)); } return ev; };
const put = (b, p) => { b.p = [...p]; b.pp = [...p]; b.v = [0, 0, 0]; };
function duel(o = {}) {
  const m = createMatch({ size: 0, seed: 2, ...o });
  const a = m.join({ seat: 1, team: 0, local: true }), b = m.join({ seat: 2, team: 1, local: true });
  m.sim.me = a; a.shield = b.shield = 0;
  for (const s of m.structs) s.ai = null;
  return { m, a, b };
}

test('every field is open where it matters and fair to both sides', () => {
  ARENAS.forEach((A, i) => {
    const w = arena(i); assert.equal(w.id, A.id);
    for (const B of w.bases) for (const p of [B.stand, B.gen, B.station, B.pad, ...B.turrets, ...B.spawns, ...B.guard]) assert.ok(w.sd(p) >= 3, `${A.id} ${p}`);
    for (const p of w.lanes) assert.ok(w.sd(p) >= 5, `${A.id} lane ${p}`);
    const [s0, s1] = w.bases.map(B => B.stand); assert.ok(Math.abs(s0[0] + s1[0]) < 1e-6 && Math.abs(s0[2] + s1[2]) < 1e-6 && s0[1] === s1[1]);
  });
});

test('bots fill both sides and give way to players', () => {
  const m = createMatch({ seed: 1 }); assert.equal(m.players.length, 10);
  m.join({ seat: 1 }); m.join({ seat: 2 });
  assert.equal(m.players.length, 10); assert.equal(m.count(0, true), 1); assert.equal(m.count(1, true), 1);
  m.leave(1); assert.equal(m.players.length, 10); assert.equal(m.players.filter(p => p.human).length, 1);
});

test('take, drop, return and capture the standard', () => {
  const { m, a, b } = duel();
  put(a, m.flags[1].home); assert.ok(run(m, 0.05).some(e => e.a === 'take')); assert.ok(a.carryFlag);
  m.sim.damage(a, 999, b, 'x'); assert.equal(m.flags[1].state, 2); assert.equal(b.score, 75);
  put(b, m.flags[1].p); assert.ok(run(m, 0.05).some(e => e.a === 'return')); assert.equal(m.flags[1].state, 0);
  run(m, T.respawnS + 0.1); assert.ok(a.alive && a.shield > 0);
  // no capture while your own standard is away
  put(a, m.flags[1].home); put(b, m.flags[0].home); run(m, 0.05);
  put(b, [300, 200, 0]); put(a, m.flags[0].home); run(m, 0.1); assert.deepEqual(m.score, [0, 0]);
  m.release(b); put(b, [300, 300, 0]); m.flags[0].p = [...a.p]; run(m, 0.1);
  assert.deepEqual(m.score, [1, 0]); assert.equal(a.caps, 1);
  put(a, m.flags[1].home); run(m, 0.05); m.release(a); put(a, [0, 300, 0]); run(m, T.flagReturnS + 0.2); assert.equal(m.flags[1].state, 0);
});

test('the match ends at the limit or the clock, then moves to the next field', () => {
  const { m, a } = duel({ limit: 1 });
  put(a, m.flags[1].home); run(m, 0.05); put(a, m.flags[0].home);
  assert.equal(run(m, 0.05).find(e => e.k === 'over').winner, 0);
  run(m, T.intermissionS + 0.2); assert.equal(m.arenaI, 1); assert.equal(m.phase, 'play'); assert.equal(m.players.length, 2);
  const d = duel({ length: 1 }); assert.equal(run(d.m, 1.2).find(e => e.k === 'over').winner, -1);
});

test('the generator powers sentries and the station, and can be repaired', () => {
  const { m, a, b } = duel();
  m.sim.damage(m.gen(0), 9999, b, 'x'); assert.equal(b.kills, 0); assert.equal(b.score, 100);
  put(a, m.w.bases[0].station); a.noRegen = true; a.hp = 50; a.ammo[0] = 0; run(m, 0.5);
  assert.ok(m.structs[1].off); assert.equal(a.hp, 50); assert.equal(a.ammo[0], 0);
  put(a, [m.gen(0).p[0], m.gen(0).p[1] + 8, m.gen(0).p[2]]);
  assert.ok(run(m, 12).some(e => e.k === 'up'));
  put(a, m.w.bases[0].station); a.hp = 50; run(m, 1); assert.ok(a.hp > 85); assert.ok(a.ammo[0] > 0);
});

test('gunships are boarded at the pad, cannot carry, and come back', () => {
  const { m, a } = duel();
  put(a, [0, 300, 0]); assert.ok(!m.board(a));
  put(a, m.w.bases[0].pad); a.in.use = true; run(m, 0.05); assert.ok(a.ship); assert.equal(a.max, GUNSHIP.hp);
  put(a, m.flags[1].home); run(m, 0.05); assert.equal(m.flags[1].state, 0);
  a.in.use = true; run(m, 0.05); assert.ok(!a.ship); assert.equal(a.max, CLASSES.medium.hp);
  assert.ok(!m.ships[0].ready); run(m, T.vehicleRespawnS + 0.1); assert.ok(m.ships[0].ready);
});

test('a sitting of skirmish changes loadout and sides and counts captures', () => {
  const w = new War({ seed: 4, cls: 'light', team: 1 });
  assert.equal(w.me.team, 1); assert.equal(w.me.cls, 'light');
  w.setClass('heavy'); assert.equal(w.me.cls, 'heavy');
  w.switchTeam(); assert.equal(w.me.team, 0); assert.equal(w.humans, 1);
  put(w.me, w.m.flags[1].home); w.step(0.05); put(w.me, w.m.flags[0].home); w.step(0.05); assert.equal(w.caps, 1);
  w.order(1); assert.equal(w.m.orders[0].c, 'defend');
});

test('every announcement has a voice on both sides', () => {
  const evs = [...['take', 'cap', 'return', 'drop'].flatMap(a => [0, 1].map(team => ({ k: 'flag', a, team }))), { k: 'down', what: 'gen', team: 0 }, { k: 'down', what: 'gen', team: 1 },
    { k: 'over', winner: 0 }, { k: 'over', winner: 1 }, ...CALLS.flatMap(c => [0, 1].map(team => ({ k: 'call', c, team })))];
  for (const t of [0, 1]) {
    for (const e of evs) { const a = announce(e, t); if (a?.[0]) assert.ok(VOICED[a[0]], a[0]); }
    for (const k of ['start', 'kill']) assert.ok(VOICED[TEAMS[t].call + k]);
  }
});

test('bots play whole matches to a result on every field', () => {
  ARENAS.forEach((A, i) => {
    const m = createMatch({ arena: i, seed: 3 }); let caps = 0, kills = 0;
    while (m.phase === 'play') { m.sim.step(0.05); for (const e of m.sim.events) { if (e.a === 'cap') caps++; if (e.k === 'kill') kills++; } m.sim.events.length = 0; }
    assert.ok(caps > 0 && kills > 5, `${A.id}: ${caps} captures, ${kills} kills`);
    for (const p of m.players) assert.ok(p.p.every(Number.isFinite));
  });
});
