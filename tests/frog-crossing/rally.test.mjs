import test from 'node:test';
import assert from 'node:assert/strict';
import { Rally } from '../../games/frog-crossing/src/rally.js';
import { Course, STAGE } from '../../games/frog-crossing/src/course.js';
import { World } from '../../games/frog-crossing/src/sim.js';
import { Bot } from '../../games/frog-crossing/src/bots.js';
import { T } from '../../games/frog-crossing/src/tuning.js';
import { freshSave, validSave, settle, track, mission, unlocked, saveFormat, normalise } from '../../games/frog-crossing/src/meta.js';
import { encode, Peer, Live, packRow, callsign } from '../../games/frog-crossing/src/net.js';
import { SKINS } from '../../games/frog-crossing/src/skins.js';
import { registry } from '../../services/realtime/registry.mjs';

const rules = registry.get('frog-crossing');
const room = rules.liveModes['rally-v2'];

test('computer rivals cross every biome, early and late, without getting stuck', () => {
  for (const [seed, from] of [[11, 0], [12, 0], [13, STAGE * 3], [14, STAGE * 8], [15, STAGE * 14]]) {
    const w = new World(new Course(seed), { t: seed * 31 });
    const f = w.add({ row: from, bot: true, heron: false });
    f.endless = true;
    const b = new Bot(f, { seed, skill: 0.8 });
    b.careful = true;
    let mark = from, since = 0;
    for (let i = 0; i < 60 * 70; i++) {
      b.update(1 / 60); w.step(1 / 60);
      if (f.maxRow > mark) { mark = f.maxRow; since = 0; } else since += 1 / 60;
      assert.ok(since < 15, `stuck at row ${f.row} (${w.course.row(f.row + 1).type}) seed ${seed}`);
    }
    assert.ok(f.maxRow - from > STAGE * 1.5, `only ${f.maxRow - from} rows`);
  }
});

test('a rally is deterministic and its score adds up', () => {
  const play = () => { const r = new Rally({ seed: 77, t: 10, autopilot: true }); for (let i = 0; i < 120 * 40; i++) r.step(T.stepSec); return r; };
  const a = play(), b = play();
  assert.equal(a.player.score, b.player.score);
  assert.deepEqual(a.standings().map(s => s.row), b.standings().map(s => s.row));
  assert.equal(Object.values(a.player.points).reduce((x, y) => x + y), a.player.score);
  assert.ok(a.player.stats.gates >= 1);
});

test('rivals keep a human-paced player company', () => {
  const r = new Rally({ seed: 5, t: 0, autopilot: true });
  r.pilot.react = 0.75; r.player.endless = true;
  let close = 0, n = 0;
  for (let i = 0; i < 60 * 90; i++) {
    r.step(1 / 60);
    if (i % 60 === 0 && i > 600) { n++; if (r.bots.some(b => Math.abs(b.f.row - r.player.row) < 8)) close++; }
  }
  assert.ok(close / n > 0.8, `${close}/${n}`);
});

test('live rivals replace computer ones; rebasing keeps earned progress', () => {
  const r = new Rally({ seed: 1, autopilot: true });
  for (let i = 0; i < 600; i++) r.step(1 / 60);
  const earned = r.player.progress, score = r.player.score;
  const at = new Course(2).safeBefore(100), col = new Course(2).freeCol(at, 0);
  r.world.remote = [{ id: 'p2', x: col, y: at, row: at, maxRow: 100, alive: true }];
  r.rebase(2, 50, 100);
  assert.equal(r.course.seed, 2); assert.equal(r.bots.length, T.packSize - 2);
  assert.equal(r.player.progress, earned); assert.equal(r.player.score, score);
  assert.equal(r.course.row(r.player.row).type, 'grass');
  assert.ok(Math.abs(r.player.x - col) >= 2);
  r.world.remote = [1, 2, 3, 4].map(i => ({ id: i, x: i, y: 0, row: 0, maxRow: 0, alive: true }));
  r.fillBots();
  assert.equal(r.bots.length, 0);
});

test('everything a real run puts on the wire passes the hub validator', () => {
  const r = new Rally({ seed: 0xfffffff0, t: 100, autopilot: true });
  r.pilot.careful = false; r.pilot.blunder = 0.05;
  let prev = null;
  const seen = new Set();
  for (let i = 0; i < 120 * 120 && !r.over; i++) {
    r.step(T.stepSec);
    if (i === 3000) r.rebase(9, 400, 3);
    if (i % 12) continue;
    const s = encode(r.player, { run: 1, seed: r.course.seed, t: r.world.t, gold: 2 });
    assert.ok(room.validate(s, prev), JSON.stringify([prev, s]));
    assert.ok(Buffer.byteLength(JSON.stringify(s)) <= 256);
    seen.add(s.a); prev = s;
  }
  assert.ok(seen.size >= 5);
  const max = { r: 1e6, x: -700, y: 9999900, m: 99999, p: 99999, f: 3, a: 15, k: 15, h: 9, s: T.maxScore, g: 2000, c: 2 ** 32 - 1, e: 2 ** 31 };
  assert.ok(room.validate(max, null) && Buffer.byteLength(JSON.stringify(max)) <= 256);
});

test('remote frogs replay hops instead of sliding', () => {
  const p = new Peer({ seatId: 2, name: 'Guest-0A1B2C3D' });
  const st = (o = {}) => ({ r: 1, x: 0, y: 0, m: 9, p: 0, f: 0, a: 0, k: 1, h: 3, s: 0, g: -1, c: 5, e: 0, ...o });
  const ev = [];
  p.push({ seq: 1, state: st() }, e => ev.push(e.type));
  p.push({ seq: 2, state: st({ y: 100, a: 1 }) }, e => ev.push(e.type));
  p.update(0.06, e => ev.push(e.type));
  assert.equal(p.state, 'air'); assert.ok(p.h > 0.1 && p.y > 0 && p.y < 1);
  for (let i = 0; i < 10; i++) p.update(0.03, e => ev.push(e.type));
  assert.equal(p.y, 1); assert.equal(p.state, 'idle');
  p.push({ seq: 2, state: st({ y: 500 }) }); // stale
  assert.equal(p.ty, 1);
  p.push({ seq: 3, state: st({ y: 100, a: 9, h: 2 }) }, e => ev.push(e.type));
  assert.ok(!p.alive);
  p.push({ seq: 4, state: st({ h: 2 }) }, e => ev.push(e.type));
  assert.deepEqual(ev, ['jump', 'land', 'die', 'respawn']);
  assert.match(callsign('Guest-0A1B2C3D'), /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.equal(packRow({ seats: [{ seatId: 1, online: true, live: true, row: 40 }, { seatId: 2, online: true, live: true, row: 90 }] }, 2), 40);
  assert.equal(packRow({ seats: [] }, 1), null);
});

test('live session fences late joins, backs off and stops on replacement', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let resolve, opts, left = 0, calls = 0;
  const view = { members: [{ seatId: 1, online: true, playerId: 'a' }], shared: { seats: [], seed: 1 } };
  const handle = () => ({ seatId: 1, view, leave() { left++; }, send() { return true; }, emit() {} });
  const client = { onStatus() {}, now: () => 0, joinLive: (m, o) => { calls++; opts = o; return new Promise((res, rej) => { resolve = { res, rej }; }); } };
  const tick = () => new Promise(r => setImmediate(r));
  const live = new Live(client, {});
  live.play(); live.leave();
  resolve.res(handle()); await tick();
  assert.equal(left, 1); assert.equal(live.online, false);
  live.play(); resolve.rej({ code: 'busy' }); await tick();
  assert.equal(calls, 2);
  t.mock.timers.tick(2000); await tick();
  assert.equal(calls, 3);
  resolve.res(handle()); await tick();
  assert.ok(live.online);
  opts.onClose('room_gone'); assert.ok(!live.online);
  t.mock.timers.tick(2000); await tick();
  resolve.res(handle()); await tick();
  opts.onClose('replaced');
  live.leave(); live.play(); await tick();
  assert.equal(calls, 4);
});

test('missions roll over, unlock frogs and stay inside the save contract', () => {
  let save = freshSave();
  const zero = { rows: 0, flies: 0, near: 0, vaults: 0, leapfrogs: 0, grabs: 0, golds: 0, gates: 0, bestChain: 0, perfects: 0, bowls: 0, firsts: 0, wins: 0, score: 0 };
  let res = settle(save, { ...zero, flies: 6, rows: 20, score: 300 });
  assert.equal(res.completed.length, 0); assert.ok(res.newBest);
  assert.equal(track(res.save, {})[0].value, 6);
  res = settle(res.save, { ...zero, flies: 9, score: 100 });
  assert.equal(res.completed.length, 1); assert.ok(!res.newBest); assert.equal(res.save.best, 300);
  save = res.save;
  const lots = Object.fromEntries(Object.keys(zero).map(k => [k, 99999]));
  const got = [];
  for (let i = 0; i < 40; i++) {
    res = settle(save, lots); save = res.save; got.push(...res.unlocks);
    assert.ok(validSave(save) && rules.slots.auto[2](save));
    assert.equal(new Set(save.missions.map(m => mission(m[0]).stat)).size, 3);
  }
  assert.equal(unlocked(save).length, SKINS.length); assert.equal(got.length, SKINS.length - 2);
  for (let i = 0; i < 200; i++) assert.ok(mission(i).goal > 0 && !mission(i).text.includes('undefined'));
});

test('client and hub agree on saves and scores', () => {
  const ok = freshSave();
  const bad = [null, [], {}, { ...ok, best: -1 }, { ...ok, extra: 1 }, { ...ok, missions: [[1, 2]] }, { ...ok, missions: [[1, 2], [1, 2], [1, 'x']] }, { ...ok, runs: 1.5 }, { ...ok, far: 1e6 }];
  for (const v of [validSave, rules.slots.auto[2]]) { assert.ok(v(ok)); for (const b of bad) assert.equal(v(b), false); }
  assert.ok(rules.slots.auto[1]({ best: 50 }) && saveFormat.valid({ best: 50 }));
  assert.equal(saveFormat.version({ best: 50 }), 1); assert.equal(saveFormat.version(ok), 2);
  assert.deepEqual(normalise({ best: 50 }), ok);
  const board = rules.boards['rally-v2'];
  assert.ok(board({ score: 10, stats: {} }));
  for (const score of [0, -5, 1.5, T.maxScore + 1, '9']) assert.equal(board({ score, stats: {} }), false);
});
