import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as L from '../../games/afterburner/js/rules.js';
import { Game } from '../../games/afterburner/js/sim.js';
import { Autopilot } from '../../games/afterburner/js/pilot.js';
import { T } from '../../games/afterburner/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link, MODE, pose, readPose, enqueue } = await import('../../games/afterburner/js/live.js');
const { R, OP, KINDS } = L;
const rules = registry.get('afterburner'), room = rules.liveModes[MODE];
const clone = o => JSON.parse(JSON.stringify(o));
const T0 = 1.7e12;

function ledger(seats = 2, n = 0) {
  const w = L.initial(42, n);
  L.presence(w, Array.from({ length: seats }, (_, i) => ({ seatId: i + 1, online: true })), T0);
  w.fresh = 0;
  return w;
}
const P = (w, s) => w.p.find(p => p.s === s);
const find = (w, kind) => L.schedule(w.seed, w.n).find(e => e.kind === kind);

test('schedules are deterministic, bounded and varied', () => {
  for (let n = 0; n < 12; n++) for (const seed of [1, 2, 3, 0xffffffff]) {
    const list = L.schedule(seed, n);
    assert.ok(list.length > 20 && list.length < R.maxEnemies, `stage ${n}: ${list.length}`);
    list.forEach((e, i) => {
      assert.equal(e.id, i);
      assert.ok(e.t >= R.introMs / 1000);
      for (const u of [0, 0.3, 0.7, 1]) assert.ok(L.enemyPos(e, e.t + e.life * u).every(Number.isFinite));
    });
    if (L.isFinal(n)) assert.equal(list.filter(e => KINDS[e.kind].boss).length, 5);
    else assert.ok(new Set(list.map(e => e.kind)).size >= 4);
  }
  const a = JSON.stringify(L.schedule(5, 1));
  for (let i = 0; i < 30; i++) L.schedule(1000 + i, 0); // evict
  assert.equal(JSON.stringify(L.schedule(5, 1)), a);
  assert.notEqual(JSON.stringify(L.schedule(6, 1)), a);
  assert.ok(L.schedule(5, 0)[0].calm && !L.schedule(5, 5)[0].calm);
  assert.ok(L.schedule(5, 5)[0].hp > L.schedule(5, 0)[0].hp);
});

test('bots fill in for a lone pilot and step aside for company', () => {
  const w = L.initial(1);
  L.presence(w, [{ seatId: 1, online: true }], T0);
  assert.deepEqual(w.p.map(p => p.s), [1, -1, -2]);
  assert.equal(w.fresh, 1);
  L.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], T0 + 10);
  assert.deepEqual(w.p.map(p => p.s), [1, 2]);
  assert.equal(w.fresh, 0);
  L.presence(w, [{ seatId: 1, online: false }, { seatId: 2, online: true }], T0 + 20);
  assert.equal(w.p.length, 4);
  assert.equal(new Set(w.p.map(p => p.c)).size, 4);
  L.presence(w, [{ seatId: 2, online: true }], T0 + 30);
  assert.deepEqual(w.p.map(p => p.s), [2, -1, -2]);
});

test('shared damage: crossfire bonus, kill credit, assist and one credit only', () => {
  const w = ledger(), e = find(w, 'bomber'), now = T0 + e.t * 1000 + 3000;
  const max = L.maxHp(w, e);
  assert.ok(max > e.hp, 'health scales with pilots');
  L.act(w, 1, 0, [OP.HIT, e.id, 40], now);
  L.act(w, 2, 0, [OP.HIT, e.id, 40], now + 200);
  assert.equal(L.find(w, e.id)[1], max - 40 - 60);
  assert.equal(P(w, 2).x, 1);
  L.act(w, 2, 0, [OP.HIT, e.id, 400], now + 3000);
  L.act(w, 2, 0, [OP.HIT, e.id, 400], now + 4000);
  L.act(w, 1, 0, [OP.HIT, e.id, 400], now + 4100);
  assert.equal(L.find(w, e.id)[6], P(w, 2).c + 1);
  assert.deepEqual([P(w, 2).k, P(w, 1).k, P(w, 1).a, w.down], [1, 0, 1, 1]);
});

test('hits outside the window, from another stage or over budget are ignored', () => {
  const w = ledger(), e = find(w, 'bomber'), now = T0 + e.t * 1000;
  L.act(w, 1, 0, [OP.HIT, e.id, 40], now - 5000);
  L.act(w, 1, 0, [OP.HIT, e.id, 40], now + e.life * 1000 + 5000);
  L.act(w, 1, 1, [OP.HIT, e.id, 40], now + 1000);
  L.act(w, 9, 0, [OP.HIT, e.id, 40], now + 1000);
  L.act(w, 1, 0, [OP.HIT, 199, 40], now + 1000);
  L.act(w, 1, 0, [OP.BOTHIT, e.id, (1 << 9) | 40], now + 1000); // slot 1 is a human
  assert.equal(w.e.length, 0);
  const b = ledger(2, 4), core = find(b, 'core');
  b.boss = 4;
  for (let i = 0; i < 20; i++) L.act(b, 1, 4, [OP.HIT, core.id, 400], T0 + 40000);
  const r = L.find(b, core.id);
  assert.equal(r[2] - r[1], R.hitBurst);
});

test('saves are rate limited and teamwork triggers overdrive', () => {
  const w = ledger();
  L.act(w, 1, 0, [OP.SAVE, 0, P(w, 1).c], T0 + 5000);
  assert.equal(P(w, 1).v, 0);
  L.act(w, 1, 0, [OP.SAVE, 0, P(w, 2).c], T0 + 5000);
  L.act(w, 1, 0, [OP.SAVE, 0, P(w, 2).c], T0 + 6000);
  assert.deepEqual([P(w, 1).v, P(w, 2).r, w.link], [1, 1, R.linkPerSave]);
  let t = T0 + 6000;
  for (let i = 0; i < 200 && !w.od; i++) L.act(w, 2, 0, [OP.LINK, 0, 0], t += 500);
  assert.ok(L.overdrive(w, t + 100) && !L.overdrive(w, t + R.overdriveMs + 1));
});

test('the clock advances stages, prunes old damage and wraps safely', () => {
  const w = ledger(), e = L.schedule(w.seed, 0)[0];
  L.act(w, 1, 0, [OP.HIT, e.id, 5], T0 + 5000);
  assert.equal(w.e.length, 1);
  assert.ok(L.tick(w, T0 + 20000));
  assert.equal(w.e.length, 0);
  const len = R.introMs + R.combatMs + R.outroMs;
  L.tick(w, T0 + len);
  assert.equal(w.n, 1);
  L.tick(w, T0 + len * 4 + 10);
  assert.equal(w.n, 4);
  const z = ledger(2, 49);
  L.tick(z, T0 + R.bossLimitMs + R.victoryMs);
  assert.equal(z.n, 5);
});

test('fortress: shielded on entry, core sealed until turrets fall, victory ends the stage', () => {
  const w = ledger(2, 4), list = L.schedule(w.seed, 4), core = find(w, 'core');
  L.act(w, 1, 4, [OP.HIT, core.id, 100], T0 + 30000);
  assert.equal(w.e.length, 0);
  let t = T0 + 30000;
  const burn = id => { for (let i = 0; i < 100 && !(L.find(w, id)?.[1] === 0); i++) L.act(w, 1 + (i % 2), 4, [OP.HIT, id, 300], t += 500); };
  for (const e of list) if (e.kind === 'turret') burn(e.id);
  assert.equal(w.boss, 4);
  burn(core.id);
  assert.equal(w.won, 1);
  assert.equal(w.end, t - T0);
});

test('only the first pilot of a fresh sortie may choose the stage', () => {
  const w = L.initial(3);
  L.presence(w, [{ seatId: 1, online: true }], T0);
  L.act(w, 1, 2, [OP.CLAIM, 2, 100], T0);
  assert.deepEqual([w.n, w.t0], [2, T0 - 10000]);
  L.act(w, 1, 2, [OP.CLAIM, 3, 0], T0);
  assert.equal(w.n, 2);
});

test('a claim carries stage progress into a fresh sortie without paying for it twice', () => {
  const reopen = (w, now, later = T0 + 500000) => {
    const q = L.claimFor(w, now);
    assert.ok(q.length <= R.maxCmds && q.every(L.validCmd), JSON.stringify(q));
    const z = L.initial(999);
    L.presence(z, [{ seatId: 7, online: true }], later);
    L.reduce(z, { k: w.n, n: q.length, q }, null, { seatId: 7, now: later });
    return z;
  };
  // ordinary stage
  const w = ledger(1, 1); w.seed = 0xfffffff0;
  const list = L.schedule(w.seed, 1), boss = find(w, 'bomber');
  let now = T0;
  const burn = (w, id) => { for (let i = 0; i < 200 && L.find(w, id)?.[1] !== 0; i++) L.act(w, 1, w.n, [OP.HIT, id, 400], now += 450); };
  for (const e of list) if (e.t < boss.t - 12 && !KINDS[e.kind].heavy) { now = Math.max(now, T0 + e.t * 1000 + 500); burn(w, e.id); }
  now = T0 + boss.t * 1000 + 4000;
  L.tick(w, now);
  const near = list.find(e => !KINDS[e.kind].heavy && e.t * 1000 < now - T0 && (e.t + e.life) * 1000 > now - T0 + 2000);
  burn(w, near.id);
  L.act(w, 1, 1, [OP.HIT, boss.id, 200], now);
  w.link = 640;
  const z = reopen(w, now);
  assert.deepEqual([z.seed, z.n, z.down, z.link, z.won], [w.seed, 1, w.down, 640, w.won]);
  assert.equal(L.find(z, near.id)[1], 0);
  assert.ok(Math.abs(L.find(z, boss.id)[1] - L.find(w, boss.id)[1]) <= 2);
  assert.equal(P(z, 7).k, 0);
  w.od = now + 4000; w.link = 0;
  assert.equal(reopen(w, now).od, T0 + 504000);

  // fortress, part way and destroyed
  const f = ledger(1, 4), parts = L.schedule(f.seed, 4).filter(e => KINDS[e.kind].boss);
  now = T0 + 30000;
  burn(f, parts[1].id); burn(f, parts[3].id);
  L.act(f, 1, 4, [OP.HIT, parts[0].id, 400], now += 1000);
  const half = reopen(f, now);
  assert.equal(half.boss, 2);
  assert.deepEqual(parts.slice(0, 4).map(e => L.find(half, e.id)?.[1] === 0), [false, true, false, true]);
  assert.ok(L.find(half, parts[0].id)[1] < 1100);
  for (const e of parts) burn(f, e.id);
  const done = reopen(f, now + 3000);
  assert.deepEqual([done.won, done.boss], [1, 4]);
  assert.ok(Math.abs(done.end - f.end) < 100);
  L.tick(done, T0 + 500000 + R.victoryMs);
  assert.equal(done.n, 5);
});

test('carried progress is ignored outside a claim and stays within bounds', () => {
  const w = ledger(1, 4);
  w.e = L.schedule(w.seed, 4).filter(e => e.kind === 'turret').map(e => [e.id, 0, 1100, 1, 0, 0, 1]); w.boss = 4;
  const q = L.claimFor(w, T0 + 40000);
  const z = ledger(2, 4);
  L.apply(z, 1, 4, q, T0 + 40000);
  L.apply(z, 1, 4, q.slice(1), T0 + 40000);
  assert.deepEqual([z.boss, z.e.length], [0, 0]);
  const solo = L.initial(5);
  L.presence(solo, [{ seatId: 1, online: true }], T0);
  L.apply(solo, 1, 4, q.slice(1), T0);
  assert.deepEqual([solo.seed, solo.fresh], [5, 1]);
  L.apply(solo, 1, 4, [q[0]], T0);
  L.apply(solo, 1, 4, q.slice(1), T0);
  assert.equal(solo.boss, 0, 'carry must share the claim batch');

  const r = L.rng(3), top = 2 ** 48 - 1;
  for (let i = 0; i < 300; i++) {
    const y = L.initial(i);
    L.presence(y, [{ seatId: 1, online: true }], T0);
    const val = () => (i % 5 ? Math.floor(r() * top) : top);
    const cmds = [[OP.CLAIM, Math.floor(r() * 50), Math.floor(r() * 1700)], [OP.CARRY, 200, val()]];
    for (let k = 0; k < 4; k++) cmds.push([OP.CARRY, [201, 202, 200, Math.floor(r() * 120)][Math.floor(r() * 4)], val()]);
    L.apply(y, 1, cmds[0][1], cmds, T0);
    const l = L.schedule(y.seed, y.n);
    assert.ok(y.down <= l.total && y.boss <= 4 && y.link < R.linkMax && y.od <= T0 + R.overdriveMs && y.e.length <= l.length);
    assert.ok(y.e.every(e => e[1] >= 0 && e[1] <= e[2] && e[6] === 0));
    assert.ok(JSON.stringify(y).length < 6000);
  }
  const worst = { x: -2000, y: -2000, z: -100, r: -400, f: 63, g: 200, s: 99_999_999, k: 60, n: 99_999_999, q: [[OP.CLAIM, 49, 1700], ...Array(5).fill([OP.CARRY, 202, top])] };
  assert.ok(room.validate(worst, { n: worst.n - 6 }));
  assert.ok(Buffer.byteLength(JSON.stringify(worst)) <= 256);
  assert.ok(!L.validCmd([OP.CARRY, 203, 0]) && !L.validCmd([OP.CARRY, 0, top + 1]) && !L.validCmd([OP.CARRY, 0, -1]));
});

test('validators are closed and bounded', () => {
  const g = new Game({ seed: 1 });
  const ok = pose(g, 0, []);
  assert.ok(room.validate(ok, null));
  const worst = { x: -2000, y: -2000, z: -100, r: -400, f: 63, g: 200, s: 99_999_999, k: 60, n: 99_999_999, q: Array(6).fill([OP.BOTHIT, 199, 2047 - 111]) };
  assert.ok(room.validate(worst, { n: worst.n - 6 }));
  assert.ok(Buffer.byteLength(JSON.stringify(worst)) <= 256);
  for (const bad of [null, [], 'x', { ...ok, extra: 1 }, { ...ok, x: 2001 }, { ...ok, x: 0.5 }, { ...ok, f: 64 }, { ...ok, n: 1 },
    { ...ok, n: 7, q: Array(7).fill([2, 0, 0]) }, { ...ok, n: 1, q: [[0, 0, 401]] }, { ...ok, n: 1, q: [[9, 0, 0]] },
    { ...ok, n: 1, q: [[3, 50, 0]] }, { ...ok, n: 1, q: [[0, 200, 5]] }, { ...ok, n: 1, q: [[4, 0, 512]] }, { ...ok, q: 'no' }])
    assert.equal(room.validate(bad, null), false, JSON.stringify(bad));
  assert.equal(room.validate(ok, { n: 3 }), false);
  assert.ok(room.validateEvent({ n: 1, m: [1, 2] }, undefined));
  assert.ok(!room.validateEvent({ n: 1, m: [1] }, { n: 1 }));
  assert.ok(!room.validateEvent({ n: 2, m: Array(9).fill(1) }, { n: 1 }));
  assert.ok(!room.validateEvent({ n: 2, m: [500] }, null));
  const board = rules.boards[MODE];
  assert.ok(board({ score: 1230, stats: {} }) && !board({ score: -1, stats: {} }) && !board({ score: 1, stats: { a: 1 } }));
  const save = rules.slots.auto[1], d = { best: 10, unlocked: 4, kills: 3, sorties: 1, wins: 0 };
  assert.ok(save(d) && !save({ ...d, unlocked: 5 }) && !save({ ...d, muted: 1 }) && !save(null));
  // a broken ledger never throws into the hub
  assert.equal(room.shared.tick({ t0: 5, e: null, end: 1e9, n: 0 }, 10), false);
});

test('random valid traffic keeps the ledger bounded', () => {
  const w = ledger(4, 1), r = L.rng(8);
  let now = T0, peak = 0;
  for (let i = 0; i < 6000; i++) {
    now += 50;
    L.tick(w, now);
    const live = L.schedule(w.seed, w.n).filter(e => (now - w.t0) / 1000 > e.t && (now - w.t0) / 1000 < e.t + e.life);
    if (live.length) L.act(w, 1 + (i % 4), w.n, [OP.HIT, live[Math.floor(r() * live.length)].id, 1 + Math.floor(r() * 30)], now);
    peak = Math.max(peak, JSON.stringify(w).length);
  }
  assert.ok(peak < 6000, `peak ${peak}`);
});

test('pose round trip and command merging', () => {
  const g = new Game({ seed: 1 });
  Object.assign(g.p, { x: 12.34, y: -5, z: 10, roll: 0.5, firing: true, boosting: true });
  g.score = 500;
  const s = readPose(pose(g, 0, []));
  assert.ok(Math.abs(s.x - 12.3) < 1e-9 && s.fire && s.boost && !s.down && s.score === 500);
  const q = [];
  enqueue(q, [OP.HIT, 3, 4], 0); enqueue(q, [OP.HIT, 3, 4], 0); enqueue(q, [OP.HIT, 3, 4], 1);
  enqueue(q, [OP.BOTHIT, 3, 516], 1); enqueue(q, [OP.BOTHIT, 3, 516], 1); enqueue(q, [OP.BOTHIT, 3, 1028], 1);
  enqueue(q, [OP.LINK, 0, 0], 0); enqueue(q, [OP.LINK, 0, 0], 0);
  assert.deepEqual(q, [[0, 3, 8], [0, 3, 4], [4, 3, 520], [4, 3, 1028], [2, 0, 0]]);
  for (let i = 0; i < 100; i++) enqueue(q, [OP.HIT, i, 4], 0);
  assert.equal(q.length, 48);
});

// ------------------------------------------------------------------ in-memory hub
function hub(seed = 77) {
  let now = T0, next = 1;
  const h = { w: null, seats: [], events: [] };
  const view = () => clone({ roomId: 'r', serverMs: now, shared: h.w, members: h.seats.map(s => ({ seatId: s.id, playerId: 'p' + s.id, name: 'Guest-' + s.id + 'AB', online: s.online, seq: s.seq, state: s.state })) });
  const presence = () => room.shared.presence(h.w, h.seats.map(s => ({ seatId: s.id, online: s.online })), now);
  const push = () => { for (const s of h.seats) if (s.online) s.opts.onView(view()); };
  h.now = () => now;
  h.client = async (game) => {
    const c = { game, pilot: new Autopilot(), link: new Link(), seen: [] };
    const client = {
      playerId: 'p' + next, now: () => now, onStatus: f => { c.status = f; },
      async joinLive(mode, opts) {
        assert.equal(mode, MODE);
        if (h.fail) throw { code: h.fail };
        h.w ||= room.shared.initial(seed);
        const s = c.seat = { id: next++, online: true, seq: 0, state: null, opts, pending: null };
        client.playerId = 'p' + s.id;
        h.seats.push(s); presence(); push();
        return {
          view: view(), send: st => { s.pending = clone(st); return true; },
          emit: e => { assert.ok(room.validateEvent(e, s.ev)); s.ev = e; h.events.push(e); for (const o of h.seats) if (o !== s) o.opts.onEvent(e, s.id); return true; },
          leave: () => { h.seats = h.seats.filter(o => o !== s); if (h.seats.length) { presence(); push(); } else h.w = null; },
        };
      },
    };
    c.link.setClient(client);
    c.link.attach(game);
    await new Promise(r => setImmediate(r));
    (h.clients ||= []).push(c);
    return c;
  };
  h.run = (sec, drive = c => c.pilot.input(c.game, 1 / 30)) => {
    for (let i = 0; i < sec * 30; i++) {
      now += 1000 / 30;
      for (const c of h.clients) { c.link.update(1 / 30); c.game.step(1 / 30, drive(c)); for (const e of c.game.events.splice(0)) { c.seen.push(e); if (e.type === 'salvo') c.link.salvo(e.ids); } }
      if (i % 3 === 0 && h.w) {
        for (const s of h.seats) if (s.pending && s.online) {
          assert.ok(room.validate(s.pending, s.state), JSON.stringify(s.pending));
          assert.ok(JSON.stringify(s.pending).length <= 256);
          h.w = room.shared.reduce(h.w, s.pending, s.state, { seatId: s.id, now });
          s.state = s.pending; s.pending = null; s.seq++;
        }
        room.shared.tick(h.w, now);
        push();
      }
    }
  };
  h.drop = c => { c.seat.online = false; c.seat.pending = null; c.status('retrying'); presence(); push(); };
  h.back = c => { c.seat.online = true; c.status('online'); presence(); push(); };
  return h;
}
const flyer = (o = {}) => new Game({ seed: 5, opts: { god: true }, ...o });

test('a lone live pilot keeps their stage and clock, and flies with bots', async () => {
  const h = hub(), g = flyer({ stage: 2 });
  for (let i = 0; i < 300; i++) g.step(1 / 30, {});
  g.events.length = 0;
  const s = g.s;
  const a = await h.client(g);
  h.run(0.5, () => ({}));
  assert.equal(a.link.status, 'live');
  assert.equal(h.w.n, 2);
  assert.ok(Math.abs(g.t - 10.5) < 0.2);
  assert.ok(Math.abs(g.s - s - L.CRUISE * 0.5) < 60, 'scenery does not jump');
  assert.equal(g.mates.size, 2);
  h.run(20);
  assert.ok(g.stats.kills > 3);
  assert.ok(Math.abs(P(h.w, a.seat.id).k - g.stats.kills) <= 3);
});

test('two pilots share one sky: kills, credit, salvos, rescue, departure', async () => {
  const h = hub();
  const a = await h.client(flyer());
  h.run(8);
  h.run(2.5, () => ({}));
  assert.ok(h.w.e.some(r => r[1] === 0));
  const b = await h.client(flyer({ seed: 9 }));
  h.run(0.5, () => ({}));
  assert.equal(b.game.seed, a.game.seed);
  assert.ok(Math.abs(a.game.t - b.game.t) < 0.05);
  assert.ok(b.seen.some(e => e.type === 'stage' && e.jumped === 'jump'));
  assert.ok(!b.seen.some(e => e.type === 'kill'), 'old kills are not replayed');
  assert.deepEqual([...a.game.mates.values()].map(m => [m.bot, m.name]), [[false, 'Pilot 2AB']]);

  h.run(25);
  assert.ok(h.events.length > 0);
  assert.ok(b.seen.some(e => e.type === 'launch' && e.m.cosmetic), 'wingman salvos are drawn');
  assert.ok(a.game.stats.kills > 0 && b.game.stats.kills > 0);
  assert.equal(a.game.mates.get(b.seat.id).kills, P(h.w, b.seat.id).k);
  const ids = g => g.enemies.filter(e => !e.dead && !e.anchor).map(e => e.id).sort((x, y) => x - y);
  h.run(0.3, () => ({}));
  h.run(3, () => ({}));
  assert.deepEqual(ids(a.game), ids(b.game));

  // B is threatened; A intercepts; B is repaired.
  a.game.threats = []; b.game.threats = [];
  a.game.mates.get(b.seat.id).cover = 0;
  h.run(0.4, () => ({}));
  b.game.p.armor = 50;
  b.game.fireThreat([0, 20, 1300], null);
  h.run(0.6, () => ({}));
  const cover = a.game.threats.find(t => t.isCover);
  assert.ok(cover, 'A sees a missile to intercept');
  a.game.damage(cover, 40);
  h.run(0.6, () => ({}));
  assert.ok(a.seen.some(e => e.type === 'saved'));
  assert.ok(b.seen.some(e => e.type === 'rescued'));
  assert.equal(b.game.p.armor, 50 + T.rescueRepair);

  b.link.leave();
  h.run(0.5, () => ({}));
  assert.ok(a.seen.some(e => e.type === 'leave'));
  assert.equal([...a.game.mates.values()].filter(m => m.bot).length, 2);
  assert.equal(b.game.net, null);
});

test('transport loss falls back to local play and resyncs on resume', async () => {
  const h = hub();
  const a = await h.client(flyer()), b = await h.client(flyer());
  h.run(10);
  const score = a.game.score;
  h.drop(a);
  assert.equal(a.link.status, 'retrying');
  assert.equal(a.game.net, null);
  assert.ok([...a.game.mates.values()].every(m => m.bot));
  const t = a.game.t;
  h.run(5);
  assert.ok(a.game.t > t + 3);
  h.back(a);
  h.run(10);
  assert.equal(a.link.status, 'live');
  assert.ok(Math.abs(a.game.t - b.game.t) < 0.05);
  assert.ok(a.game.score >= score);
  assert.ok(a.game.mates.has(b.seat.id));
});

test('a squadron crosses a stage boundary together', async () => {
  const h = hub();
  const g = flyer(); g.w.t0 -= 60000; g.enterStage();
  const a = await h.client(g);
  h.run(0.5);
  const b = await h.client(flyer());
  h.run(20);
  assert.equal(h.w.n, 1);
  assert.equal(a.game.n, 1); assert.equal(b.game.n, 1);
  assert.ok(b.seen.some(e => e.type === 'clear'));
});

test('pausing alone keeps the fight as it was, and victory survives into the next loop', async () => {
  const h = hub(), g = flyer();
  const a = await h.client(g);
  const rejoin = async () => { a.link.leave(); assert.equal(h.w, null); a.link.attach(g); await new Promise(r => setImmediate(r)); };
  h.run(30);
  h.run(2, () => ({}));
  const before = { seed: g.seed, down: g.w.down, link: g.w.link, kills: g.stats.kills, score: g.score, ids: g.enemies.filter(e => !e.dead).map(e => e.id) };
  assert.ok(before.down > 5);
  a.seen.length = 0;
  await rejoin();
  h.run(0.4, () => ({}));
  assert.equal(a.link.status, 'live');
  assert.deepEqual([h.w.seed, g.seed, h.w.down], [before.seed, before.seed, before.down]);
  assert.ok(h.w.link >= before.link);
  assert.ok(!a.seen.some(e => e.type === 'stage' || e.type === 'kill'));
  assert.ok(g.enemies.every(e => e.dead || before.ids.includes(e.id) || g.t - e.def.t < 1), 'the fallen stay down');
  assert.equal(g.stats.kills, before.kills);

  const h2 = hub(1234), f = flyer({ stage: 4 });
  f.w.t0 -= 24000; f.enterStage();
  const b = await h2.client(f);
  const again = async () => { b.link.leave(); b.link.attach(f); await new Promise(r => setImmediate(r)); };
  const idle = () => ({});
  const burn = e => { for (let i = 0; i < 100 && !e.dead; i++) { f.damage(e, 400); h2.run(0.5, idle); } assert.ok(e.dead); };
  h2.run(0.5, idle);
  const parts = f.enemies.filter(e => e.K.boss);
  burn(parts[0]); burn(parts[2]);
  await again(); h2.run(0.5, idle);
  assert.equal(h2.w.boss, 2);
  for (const e of parts) if (!e.dead) burn(e);
  assert.equal(h2.w.won, 1);
  h2.run(1, idle);
  await again(); h2.run(6, idle);
  assert.ok(f.over && f.victory, 'victory is still awarded after a pause');
  b.link.leave();
  f.resumeEndless();
  b.link.attach(f); await new Promise(r => setImmediate(r));
  h2.run(10, idle);
  assert.deepEqual([h2.w.n, f.n, f.loop], [5, 5, 1]);
});

test('failed admission retries with backoff; policy stops; a late handshake is released', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = hub(); h.fail = 'busy';
  const a = await h.client(flyer());
  assert.equal(a.link.status, 'retrying');
  h.fail = null;
  t.mock.timers.tick(T.retryMs * 1.3);
  await new Promise(r => setImmediate(r));
  assert.equal(a.link.status, 'live');
  a.seat.opts.onClose('policy');
  assert.equal(a.link.status, 'off');
  assert.equal(a.game.net, null);

  const h2 = hub();
  const p = h2.client(flyer());
  const c = { link: new Link() };
  let left = false, release;
  c.link.setClient({ playerId: 'x', now: () => T0, onStatus() {}, joinLive: () => new Promise(r => { release = () => r({ view: {}, leave: () => { left = true; } }); }) });
  c.link.attach(flyer());
  c.link.leave();
  release(); await p; await new Promise(r => setImmediate(r));
  assert.ok(left);
});
