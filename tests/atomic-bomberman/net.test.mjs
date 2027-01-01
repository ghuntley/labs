import test from 'node:test';
import assert from 'node:assert/strict';
import { referee, advance, input, join, drop, liveArena, partyRoom } from '../../services/realtime/atomic-bomberman.mjs';
import { createMirror } from '../../games/atomic-bomberman/client/net.js';
import { validInput, validConfig, packConfig, unpackConfig, packAction, unpackAction, A_BOMB, A_DIE, EVENTS } from '../../games/atomic-bomberman/core/wire.js';
import { ALIVE, DYING, placeBomb, kill } from '../../games/atomic-bomberman/core/sim.js';
import { idx } from '../../games/atomic-bomberman/core/arenas.js';
import { readFileSync } from 'node:fs';

const RULES = { arena: 0, scheme: 0, wins: 2, roundSec: 90, walls: 3, ghosts: true, revive: true, teams: false, level: 1, seats: 4 };
const base = { r: 1, e: 0, x: 100, y: 100, f: 1, n: 0, a: [] };

test('input and config packets are closed and bounded', () => {
  assert.ok(validInput(base));
  assert.ok(validInput({ ...base, n: 3, a: [packAction(A_DIE, 164, 3)] }));
  assert.deepEqual(unpackAction(packAction(3, 77, 2)), [3, 77, 2]);
  for (const bad of [null, [], 'x', { ...base, extra: 1 }, { ...base, x: -1 }, { ...base, x: 1e9 }, { ...base, y: 1001 }, { ...base, f: 4 },
    { ...base, x: 1.5 }, { ...base, n: 1, a: [5] }, { ...base, n: 1, a: [packAction(0, 165, 0)] }, { ...base, n: 0, a: [0] },
    { ...base, n: 9, a: Array(7).fill(0) }, { ...base, a: 'no' }, { ...base, r: '1' }]) assert.equal(validInput(bad), false, JSON.stringify(bad));
  const worst = { r: 1e6, e: 255, x: 5200, y: 1000, f: 3, n: 1e7, a: Array(6).fill(packAction(4, 164, 3)) };
  assert.ok(validInput(worst) && JSON.stringify(worst).length <= 256);
  assert.equal(liveArena.validate({ ...base, n: 1 }, { ...base, n: 2 }), false);
  const cfg = packConfig(RULES);
  assert.ok(validConfig(cfg)); assert.deepEqual(unpackConfig(cfg), RULES);
  for (let i = 0; i < 8; i++) { const c = cfg.c.slice(); c[i] = 99; assert.equal(validConfig({ c }), false); }
  assert.equal(validConfig({ c: [1, 2] }), false);
});

test('every simulation event has a wire id', () => {
  const src = readFileSync(new URL('../../games/atomic-bomberman/core/sim.js', import.meta.url), 'utf8');
  for (const [, name] of src.matchAll(/emit\(g, '(\w+)'/g)) assert.ok(EVENTS.includes(name), name);
});

// Two clients and a referee joined by a delayed pipe.
function pipe(rules = RULES, lag = 80) {
  let now = 1000;
  const ref = referee({ ...rules, shuffle: false }, [1, 2], now, { loop: true });
  calm(ref.m.g);
  const cl = [1, 2].map(seat => ({ seat, mir: createMirror(), up: [], down: [] }));
  const cast = () => { const s = JSON.stringify(ref.view); for (const c of cl) c.down.push([now + lag, s]); };
  cast();
  let f = 0;
  const run = sec => {
    for (let i = 0; i < sec * 60; i++, f++) {
      now += 1000 / 60;
      for (const c of cl) while (c.up[0]?.[0] <= now) { const m = c.up.shift()[1]; assert.ok(validInput(m)); input(ref, c.seat, m, now); }
      if (f % 3 === 0 && advance(ref, now)) cast();
      for (const c of cl) {
        while (c.down[0]?.[0] <= now) c.mir.receive(JSON.parse(c.down.shift()[1]), c.seat, s => 'G' + s);
        c.mir.step(1 / 60);
        if (c.mir.m) (c.log ??= []).push(...c.mir.m.g.events.splice(0));
        if (f % 6 === 0 && c.mir.m) c.up.push([now + lag, c.mir.packet()]);
      }
    }
    assert.ok(!ref.broken);
  };
  return { ref, cl, run, g: () => ref.m.g };
}
function calm(g) { for (const p of g.players) if (p.r.bot) { p.r.bot = false; p.shield = 0; } g.tiles.forEach((t, i) => { if (t === 2) g.tiles[i] = 0; }); }

test('clients predict movement, share bombs and see the same deaths', () => {
  const { ref, cl: [a, b], run, g } = pipe();
  run(2);
  const sp = g().players[0], me = a.mir.self();
  assert.equal(a.mir.me, 0); assert.equal(b.mir.me, 1);
  assert.equal(b.mir.m.roster[0].name, 'G1');
  const dir = sp.x < 7 ? 1 : 3, x0 = sp.x;
  a.mir.input.dir = dir; run(0.1);
  assert.ok(Math.abs(me.x - x0) > 0.3, 'moves before the server answers');
  run(0.4); a.mir.input.dir = -1; run(0.6);
  assert.ok(Math.abs(sp.x - me.x) < 0.02, 'server agrees');
  assert.ok(Math.abs(b.mir.m.g.players[0].x - me.x) < 0.05, 'peer sees it');
  a.mir.input.bomb = true; run(1 / 60);
  assert.equal(a.mir.m.g.bombs.length, 1, 'bomb shows at once');
  run(0.5);
  assert.equal(g().bombs.length, 1); assert.equal(b.mir.m.g.bombs.length, 1); assert.equal(a.mir.m.g.bombs.length, 1);
  run(2.6);
  assert.notEqual(sp.state, ALIVE);
  assert.ok(b.log.some(e => e[0] === 'die' && e[1] === 0));
  assert.equal(b.mir.m.roster[0].kills, -1);
  assert.ok(ref.view);
});

test('the referee rejects teleports, far bombs and invented deaths', () => {
  const ref = referee({ ...RULES, shuffle: false }, [1, 2], 0, { loop: false });
  calm(ref.m.g);
  let now = 0; const adv = ms => { for (let t = 0; t < ms; t += 50) advance(ref, now += 50); };
  adv(2000); const g = ref.m.g;
  const p = g.players[0], x0 = p.x, y0 = p.y;
  const msg = o => ({ r: ref.serial, e: p.epoch, x: Math.round(p.x * 100), y: Math.round(p.y * 100), f: 1, n: 0, a: [], ...o });
  input(ref, 1, msg({ x: 1400 - x0 * 100, y: 1000 - y0 * 100 }), now); adv(100);
  assert.ok(Math.hypot(p.x - x0, p.y - y0) < 4.5, 'speed is capped');
  adv(1500);
  const far = idx(p.x < 7 ? 14 : 0, p.y < 5 ? 10 : 0);
  input(ref, 1, msg({ n: 1, a: [packAction(A_BOMB, far, 1)] }), now); adv(100);
  assert.equal(g.bombs.length, 1); assert.ok(Math.abs(g.bombs[0].x - p.x) + Math.abs(g.bombs[0].y - p.y) <= 2);
  input(ref, 1, msg({ n: 1, a: [packAction(A_BOMB, far, 1)] }), now); adv(50);
  assert.equal(g.bombs.length, 1, 'replayed action ignored');
  const q = g.players[1];
  input(ref, 2, { r: ref.serial, e: q.epoch, x: q.x * 100, y: q.y * 100, f: 0, n: 1, a: [packAction(A_DIE, idx(q.x, q.y), 0)] }, now);
  assert.equal(q.state, ALIVE);
  input(ref, 2, { r: ref.serial + 5, e: q.epoch, x: 0, y: 0, f: 0, n: 2, a: [packAction(A_BOMB, 0, 0)] }, now); adv(50);
  assert.equal(g.bombs.length, 1, 'stale round ignored');
  // Standing in fire without confessing still kills.
  adv(3000);
  const r = g.players[1];
  assert.equal(r.state, ALIVE);
  placeBomb(g, g.players[2], idx(Math.round(r.x), Math.round(r.y))).fuse = 0.01; adv(700); assert.equal(r.state, DYING);
});

test('late joiners take over a bot and leavers hand back', () => {
  const ref = referee(RULES, [1, 2], 0, { loop: true });
  join(ref, 3, 0);
  assert.equal(ref.m.roster.filter(r => !r.bot).length, 3);
  drop(ref, 1);
  assert.equal(ref.m.roster.filter(r => !r.bot).length, 2);
  assert.ok(ref.m.g.players[0].r.bot && !ref.m.g.players[0].net);
  let now = 0; for (let i = 0; i < 100; i++) advance(ref, now += 100);
  assert.ok(!ref.broken);
});

test('snapshots stay small through a full ten-bomber match', () => {
  const ref = referee({ ...RULES, arena: -1, scheme: 3, seats: 10, wins: 1, roundSec: 60 }, [1, 2], 0, { loop: true });
  let now = 0, max = 0; const first = ref.m;
  for (let i = 0; i < 2400 && ref.m === first; i++) if (advance(ref, now += 100)) max = Math.max(max, JSON.stringify(ref.view).length);
  assert.ok(!ref.broken); assert.notEqual(ref.m, first, 'a new match follows');
  assert.ok(max < 12000, `snapshot ${max}`);
});

test('live arena waits for company; private rooms honour the host config', () => {
  const sh = liveArena.shared, w = sh.initial(1);
  sh.presence(w, [{ seatId: 1, online: true }], 0);
  assert.equal(w.m, null); assert.equal(sh.tick(w, 100), false);
  sh.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], 200);
  assert.equal(w.m.p.length, 10);
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(w))).sort(), ['m', 'n']);
  assert.ok(sh.tick(w, 400));
  sh.presence(w, [], 500); assert.equal(w.m, null);

  const R = partyRoom.match, room = R.initial(['host', 'guest']);
  R.act(room, 'guest', packConfig({ ...RULES, wins: 9 }), 0);
  R.act(room, 'host', packConfig({ ...RULES, arena: 3, wins: 1, seats: 2 }), 10);
  const v = R.view(room, 'guest');
  assert.equal(v.me, 2); assert.equal(v.m.ar, 3); assert.equal(v.m.p.length, 2);
  let now = 10; for (let i = 0; i < 25; i++) R.act(room, 'host', base, now += 100);
  kill(room.ref.m.g, room.ref.m.g.players[1], 0);
  for (let i = 0; i < 80 && !R.finished(room); i++) R.act(room, 'host', base, now += 100);
  assert.ok(R.finished(room)); assert.equal(R.view(room, 'host').m.ch, 0);
});
