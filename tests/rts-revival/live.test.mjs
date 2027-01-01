import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, findSite } from '../../games/rts-revival/core/sim.js';
import { Commander } from '../../games/rts-revival/core/ai.js';
import { encodeCmd, decodeCmd, validPacket, project, makeView, applySnap, packEvent, unpackEvent, EVENTS } from '../../games/rts-revival/core/wire.js';
import { createDuel, act, view, forfeit, validRecord, rtsRevival } from '../../services/realtime/rts-revival.mjs';
import { registry } from '../../services/realtime/registry.mjs';
import { records, fold, score, LADDER } from '../../games/rts-revival/js/records.js';

const pkt = (n, cmds = [], f = 0, s = 1) => ({ n, f, s, c: cmds.map(encodeCmd).join(',') });
function started(opts) {
  const m = createDuel(['a', 'b'], { seed: 9, map: 0, ...opts });
  act(m, 'a', pkt(0, [], 1), 1000); act(m, 'b', pkt(0, [], 2), 1000);
  return m;
}
const look = (m, id) => applySnap(makeView(), JSON.parse(JSON.stringify(view(m, id).g)));

test('orders survive the codec and malformed ones are refused', () => {
  const all = Array.from({ length: 96 }, (_, i) => i);
  const cmds = [{ t: 'move', u: all, x: 12.3, z: 90.1, a: true, q: false }, { t: 'attack', u: [3, 70], id: 123456, q: true }, { t: 'gather', u: [1], id: 4 },
    { t: 'stop', u: [0] }, { t: 'hold', u: [95] }, { t: 'retreat', u: [5, 6] }, { t: 'build', b: 3, x: 20.5, z: 70 }, { t: 'scrap', id: 77 }, { t: 'train', r: 5, id: 0 },
    { t: 'cancel', id: 9, i: 2 }, { t: 'rally', id: 0, x: 40, z: 41 }, { t: 'auto', r: 2, on: 1 }, { t: 'steward', v: 2 }, { t: 'power', p: 1, x: 10, z: 11, x2: 30, z2: 31 }, { t: 'doctrine', i: 2 }, { t: 'surrender' }, { t: 'research', i: 1 }];
  for (const c of cmds) assert.deepEqual(decodeCmd(encodeCmd(c)), c);
  for (const bad of ['', 'z', 'g', 'g.2', 'h.1', '0', '0.B', '0.B.zzzz.1.0', '0.B.1.1.9', '6.0.1.1', '6.9.1.1', '8.6.0', '8.1', 'c.3', 'd.4.1.1.1.1', 'e.3', 'f.1', '3.!!.1', '3.' + 'B'.repeat(17), '__proto__', null, 5]) assert.equal(decodeCmd(bad), null, String(bad));
  const big = pkt(1e7, Array(6).fill(cmds[0]));
  assert.ok(validPacket(big)); assert.ok(JSON.stringify(big).length <= 256);
  for (const bad of [null, [], {}, { ...pkt(0), x: 1 }, pkt(-1), pkt(1.5), pkt(0, [], 4), pkt(0, [], 0, 3), pkt(0, [cmds[3]]), { ...pkt(1), c: 'nope' }, { ...pkt(20), c: Array(9).fill('f').join(',') }]) assert.equal(validPacket(bad), false);
});

test('snapshots round-trip, stay small and never leak hidden enemies', () => {
  const sim = new Sim({ seed: 4, factions: [0, 2] }), ai = [new Commander(sim, 0, 3), new Commander(sim, 1, 3)];
  let peak = 0; const kinds = new Set();
  for (let i = 0; i < 4000 && sim.winner < 0; i++) {
    ai.forEach(a => a.update()); sim.step();
    for (const e of sim.events) { const p = packEvent(sim, 0, e); assert.ok(EVENTS.includes(e.e), e.e); if (p) { kinds.add(e.e); const u = unpackEvent(p); assert.equal(u.e, e.e); assert.equal(u.side, e.side); } }
    sim.events.length = 0;
    if (i % 200) continue;
    for (const side of [0, 1]) {
      if (sim.winner >= 0) break;
      const json = JSON.stringify(project(sim, side)); peak = Math.max(peak, json.length);
      const v = applySnap(makeView(), JSON.parse(json));
      assert.deepEqual([...v.vis], [...sim.sides[side].vis]);
      for (const u of sim.units) {
        const o = v.units.get(u.id);
        if (u.side !== side && !sim.canSee(side, u)) { assert.equal(o, undefined); continue; }
        assert.ok(Math.abs(o.x - u.x) < 0.03 && Math.abs(o.z - u.z) < 0.03 && Math.abs(o.hp - u.hp / u.max) < 0.03);
        assert.equal(o.role, u.role); assert.equal(o.slot, u.side === side ? u.slot : -1);
      }
      for (const b of sim.blds) if (b.side !== side && !sim.sides[side].ghosts.has(b.id) && !sim.canSee(side, b)) assert.equal(v.blds.has(b.id), false);
    }
  }
  assert.ok(peak < 12000, `snapshot ${peak} bytes`);
  for (const k of ['atk', 'die', 'built', 'trained', 'cast']) assert.ok(kinds.has(k), k);
});

test('the referee waits for both picks, applies each order once and reports refusals', () => {
  const m = createDuel(['a', 'b'], { seed: 9, map: 0 });
  act(m, 'a', pkt(0, [], 1), 1000);
  assert.equal(view(m, 'a').g, null);
  act(m, 'b', pkt(0, [], 2), 1100);
  const A = view(m, 'a'), B = view(m, 'b');
  assert.notEqual(A.me, B.me); assert.equal(A.g.f[A.me], 1); assert.equal(B.g.f[B.me], 2);
  const v = look(m, 'a');
  assert.ok([...v.units.values()].every(u => u.side === A.me));
  const site = findSite(m.sim, A.me, 2), order = pkt(1, [{ t: 'build', b: 2, ...site }]);
  act(m, 'a', order, 1200); act(m, 'a', order, 1300);
  assert.equal(m.sim.count(A.me, 2), 1); assert.equal(view(m, 'a').ack, 1); assert.equal(view(m, 'a').err, null);
  act(m, 'a', pkt(2, [{ t: 'train', r: 5, id: 0 }]), 1400);
  assert.deepEqual(view(m, 'a').err, [2, 'need:3']);
  assert.equal(view(m, 'b').err, null);
  act(m, 'stranger', pkt(1, [{ t: 'surrender' }]), 1500); assert.equal(m.done, false);
  forfeit(m, 'a');
});

test('a silent pick times out, time advances in bounded steps, floods are throttled', () => {
  const m = createDuel(['a', 'b'], { seed: 1, map: 1 });
  act(m, 'a', pkt(0), 0 + 1); act(m, 'a', pkt(0), 3000);
  assert.ok(m.sim);
  act(m, 'a', pkt(0), 60000);
  assert.ok(m.sim.tick <= 5);
  let n = 0;
  for (let i = 0; i < 10; i++) { n += 8; act(m, 'a', pkt(n, Array(8).fill({ t: 'steward', v: 1 })), 60000); }
  assert.equal(view(m, 'a').err[1], 'Too many orders'); assert.equal(view(m, 'a').ack, 80);
  forfeit(m, 'b');
  assert.ok(m.done); assert.equal(view(m, 'a').g.w, view(m, 'a').me); assert.ok(view(m, 'a').g.st);
});

test('armies meet through the referee and both sides see the fight', () => {
  const m = started(); let now = 1000;
  for (const id of ['a', 'b']) { const v = look(m, id); act(m, id, pkt(1, [{ t: 'move', u: [...v.units.values()].filter(u => u.role).map(u => u.slot), x: 48, z: 50, a: true }]), now); }
  let met = false;
  for (let i = 0; i < 400 && !met; i++) { now += 100; act(m, 'a', pkt(1), now); const v = look(m, 'a'); met = [...v.units.values()].some(u => u.side !== v.me); }
  assert.ok(met);
  act(m, 'b', pkt(2, [{ t: 'surrender' }]), now + 100);
  assert.ok(m.done); assert.equal(view(m, 'b').g.why, 'surrender');
});

test('concurrent referees are capped and a crash cannot escape', () => {
  const ms = Array.from({ length: 8 }, () => started());
  assert.ok(ms.some(m => m.down)); assert.ok(ms.filter(m => m.sim).length <= 6);
  const live = ms.find(m => m.sim); live.sim.step = () => { throw new Error('boom'); };
  act(live, 'a', pkt(0), 1500); assert.ok(live.down && live.done); assert.equal(view(live, 'a').down, 1);
  for (const m of ms) forfeit(m, 'a');
  const early = createDuel(['a', 'b']); forfeit(early, 'a'); assert.equal(view(early, 'b').left, 1);
});

test('records and scores match on client and hub', () => {
  assert.ok(registry.get('rts-revival').modes['quick-v1'].matchmaking);
  const { boards } = rtsRevival();
  let r = records.initial;
  const st = { kills: 80, razed: 5, caps: 4, mined: 9000 };
  const s = score({ won: true, t: 400, stats: st, level: 2, reason: 'citadel' });
  assert.ok(s > score({ won: true, t: 400, stats: st, level: 1, reason: 'citadel' }));
  assert.ok(boards['conquest-v1']({ score: s, stats: {} })); assert.ok(!boards['conquest-v1']({ score: -1, stats: {} })); assert.ok(!boards['conquest-v1']({ score: 5, stats: { x: 1 } }));
  for (let i = 0; i < 8; i++) r = fold(r, { won: true, ranked: true, score: s, ladder: Math.min(i, 5), kills: 80, online: i === 7 });
  assert.equal(r.ladder, LADDER.length); assert.equal(r.pvp, 1);
  for (const f of [validRecord, records.valid]) {
    assert.ok(f(r)); assert.ok(f(records.initial));
    for (const bad of [null, [], { ...r, x: 1 }, { ...r, wins: 99 }, { ...r, ladder: 7 }, { ...r, best: 1.5 }]) assert.equal(f(bad), false);
  }
});
