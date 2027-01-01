// The hub's cove rules and the client link, wired together without sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Tide from '../../games/html-fishgame/js/tide.js';
import { Link, packPose, packFoes } from '../../games/html-fishgame/js/net.js';
import { Game, blankInput } from '../../games/html-fishgame/js/sim.js';
import { Pilot } from '../../games/html-fishgame/js/bot.js';
import { isFoe } from '../../games/html-fishgame/js/foes.js';

const P = [0, 200, 10, 0, 0, 100, 0, 0, 0, 0, 0];
const pkt = (o = {}) => ({ p: P, f: [], n: 0, h: [], a: 0, ...o });
const copy = v => JSON.parse(JSON.stringify(v));

test('packets and events are closed, bounded and fit in 256 bytes', () => {
  assert.ok(Tide.validPacket(pkt()));
  for (const b of [null, [], {}, pkt({ x: 1 }), pkt({ p: [1] }), pkt({ p: [9999, ...P.slice(1)] }), pkt({ f: [1, 2] }), pkt({ f: [1, 99, 0, 0, 0, 0] }), pkt({ h: [4, 1, 0] }), pkt({ h: [4, 1, 5000] }), pkt({ h: Array(12).fill(1) }), pkt({ n: -1 }), pkt({ a: 1.5 })])
    assert.equal(Tide.validPacket(b), false, JSON.stringify(b));
  assert.equal(Tide.validPacket(pkt({ n: 1 }), pkt({ n: 2 })), false);
  assert.ok(Tide.validEvent({ n: 1, k: 0, d: [1, 2, 3] }));
  assert.equal(Tide.validEvent({ n: 1, k: 0, d: [] }, { n: 1 }), false);
  assert.equal(Tide.validEvent({ n: 2, k: 9, d: [] }), false);
  assert.equal(Tide.validEvent({ n: 2, k: 1, d: ['hi'] }), false);
  const worst = { p: [-1500, -1500, 400, 255, -90, 100, 31, 5, -1500, -1500, 255], f: [9999, 26, -1500, -1500, 255, 255, 9999, 26, -1500, -1500, 255, 255], n: 1e9, h: [1e7, 9999, 2000, 1e7, 9999, 2000, 1e7, 9999, 2000], a: 1e6 };
  assert.ok(Tide.validPacket(worst)); assert.ok(JSON.stringify(worst).length <= 256, String(JSON.stringify(worst).length));
});

test('the hub applies each hit batch once, credits helpers and caps damage', () => {
  const w = Tide.initial(1); Tide.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }]);
  const f = [7, 3, 0, 200, 0, 4];
  Tide.reduce(w, pkt({ f }), null, { seatId: 1, now: 1000 });
  const hit = pkt({ n: 1, h: [4, 7, 400] });
  Tide.reduce(w, hit, null, { seatId: 2, now: 1000 }); Tide.reduce(w, hit, hit, { seatId: 2, now: 1100 });
  assert.equal(w.foes[4][1], 600);
  Tide.reduce(w, pkt({ n: 2, h: [4, 6, 400] }), hit, { seatId: 2, now: 1200 }); assert.equal(w.foes[4][1], 600, 'stale generation');
  Tide.reduce(w, pkt({ f, n: 1, h: [4, 7, 700] }), pkt({ f }), { seatId: 1, now: 1300 });
  assert.deepEqual(w.kills[0], [1, 4, 7, 3, 1, [2, 1]]); assert.equal(w.crew[2].h, 1);
  Tide.reduce(w, pkt({ f, n: 1 }), pkt({ f, n: 1 }), { seatId: 1, now: 1400 }); assert.equal(w.foes[4][1], 0, 'stays down');
  let spent = 0;
  for (let i = 0; i < 20; i++) { Tide.reduce(w, pkt({ f: [10 + i, 1, 0, 0, 0, 4] }), null, { seatId: 1, now: 2000 }); Tide.reduce(w, pkt({ n: 10 + i, h: [4, 10 + i, 1000] }), null, { seatId: 2, now: 2000 }); spent += 1000 - w.foes[4][1]; }
  assert.ok(spent <= 5000);
  Tide.presence(w, [{ seatId: 2, online: true }]); assert.deepEqual(w.foes, {}); assert.equal(w.crew[1], undefined);
});

test('the shared tide summons King Krab, who can be beaten or leave', () => {
  const w = Tide.initial(1); Tide.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }]);
  let a = 0, now = 5000; Tide.reduce(w, pkt(), null, { seatId: 1, now });
  Tide.reduce(w, pkt({ a: 1000 }), pkt(), { seatId: 1, now }); assert.equal(w.tide, 3, 'bounded per packet'); a = 1000;
  while (!w.raid) { a += 3; Tide.reduce(w, pkt({ a }), null, { seatId: 1, now }); }
  const id = w.raid.id; assert.ok(w.raid.max > Tide.RAID_HP);
  Tide.reduce(w, pkt({ a, n: 1, h: [0, id, 100] }), null, { seatId: 1, now }); assert.equal(w.raid.hp, w.raid.max, 'not before it lands');
  now += Tide.RAID_WARN_MS; let n = 1;
  while (w.raid) { now += 500; Tide.tick(w, now); n++; Tide.reduce(w, pkt({ a, n, h: [0, id, 400] }), null, { seatId: 1, now }); if (w.raid) Tide.reduce(w, pkt({ n, h: [0, id, 400] }), null, { seatId: 2, now }); }
  assert.equal(w.last.won, 1); assert.deepEqual(w.last.by, [1, 2]);
  Tide.startRaid(w, now); Tide.tick(w, now + Tide.RAID_WARN_MS + Tide.RAID_MS + 1); assert.equal(w.last.won, 0);
  const hot = w.hot; Tide.tick(w, now + 1e6); Tide.tick(w, now + 2e6); assert.notEqual(w.hot, hot);
});

// A tiny in-memory hub with the SDK's client surface.
function hub() {
  const h = { w: Tide.initial(42), now: 100000, seats: [], next: 1, clients: [] };
  const view = () => copy({ shared: h.w, members: h.seats.map(s => ({ playerId: s.pid, seatId: s.id, name: 'Angler' + s.id, online: true, seq: s.seq, state: s.state })) });
  h.push = () => { for (const s of h.seats) { s.handle.view = view(); s.o.onView(s.handle.view); } };
  const presence = () => { Tide.presence(h.w, h.seats.map(s => ({ seatId: s.id, online: true })), h.now); h.push(); };
  h.client = pid => {
    const c = { playerId: pid, now: () => h.now, onStatus(f) { c.status = f; }, fail: null,
      async joinLive(mode, o) {
        assert.equal(mode, Tide.MODE); if (c.fail) throw { code: c.fail };
        const s = { pid, id: h.next++, seq: 0, state: null, o, ev: null };
        s.handle = { view: null,
          send(st) { st = copy(st); assert.ok(Tide.validPacket(st, s.state), JSON.stringify(st)); assert.ok(JSON.stringify(st).length <= 256); Tide.reduce(h.w, st, s.state, { seatId: s.id, now: h.now }); s.state = st; s.seq++; return true; },
          emit(e) { assert.ok(Tide.validEvent(e, s.ev)); s.ev = e; for (const q of h.seats) if (q !== s) q.o.onEvent(copy(e), s.id); return true; },
          leave() { h.seats = h.seats.filter(q => q !== s); presence(); o.onClose('left'); } };
        h.seats.push(s); presence(); s.handle.view = view(); return s.handle;
      } };
    return c;
  };
  h.join = async (pid, o = {}) => {
    const g = new Game({ seed: pid.length * 7 + h.next, skipIntro: true, god: true, ...o }), seen = [];
    const link = new Link({ peer: (b, j) => seen.push({ type: j ? 'join' : 'part' }) }); const c = h.client(pid);
    link.setClient(c); link.attach(g); await new Promise(r => setImmediate(r));
    const m = { g, link, c, seen, pilot: null }; h.clients.push(m); return m;
  };
  h.run = (sec, until) => {
    for (let i = 0; i < sec * 60; i++) {
      h.now += 1000 / 60; Tide.tick(h.w, h.now);
      for (const m of h.clients) { m.g.step(1 / 60, m.pilot ? m.pilot.drive(m.g, 1 / 60) : blankInput()); m.link.update(1 / 60); for (const e of m.g.events.splice(0)) { m.link.event(e, m.g); m.seen.push(e); } }
      if (i % 6 === 0) h.push();
      if (until?.()) return true;
    }
    return false;
  };
  return h;
}
const saw = (m, t) => m.seen.some(e => e.type === t);

test('alone the browser keeps its own tide; company shares the cove', async () => {
  const h = hub(), a = await h.join('a');
  assert.equal(a.link.status, 'live'); assert.equal(a.g.live, null);
  a.g.tide.tide = 4;
  const b = await h.join('bb', { at: { x: 3, z: 19, yaw: 0 } });
  assert.ok(h.run(1, () => a.g.live && b.g.live));
  h.run(1); assert.equal(h.w.tide, 4);
  const peer = [...a.g.allies.values()][0]; assert.equal(peer.name, 'Angler2'); assert.ok(Math.abs(peer.x - 3) < 0.2);
  b.link.emote(1); h.run(0.1); assert.ok(saw(a, 'emote'));
  b.link.leave(); h.run(0.1);
  assert.equal(a.g.live, null); assert.equal(a.g.allies.size, 0); assert.equal(a.g.tide.tide, 4);
});

test('friends fight the same fish and both get paid', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('bb', { at: { x: 3, z: 19, yaw: 0 } });
  h.run(0.5);
  const f = a.g.spawnFoe('snapper', 1, 16, { now: true });
  a.g.damage(f, f.maxHp * 0.5, { by: a.g.me });
  assert.ok(h.run(1, () => b.g.fish.some(q => q.remote && q.hp < q.maxHp * 0.6)));
  const r = b.g.fish.find(q => q.remote);
  for (let i = 0; i < 40 && isFoe(f); i++) { b.g.damage(r, b.g.power * 0.5, { by: b.g.me }); h.run(0.15); }
  assert.equal(f.st, 'dead'); h.run(0.3);
  assert.ok(saw(a, 'caught') && saw(a, 'saved') && saw(b, 'assist'));
  assert.ok(a.g.save.c > 0 && b.g.save.c > 0);
  // a predicted kill survives the friend leaving
  const f2 = a.g.spawnFoe('snapper', 1, 16, { now: true }); h.run(0.3);
  a.g.damage(f2, 1e6, { by: a.g.me }); assert.ok(f2.waitKill);
  b.link.leave(); h.run(0.1); assert.equal(f2.st, 'dead');
});

test('shared King Krab, revives and attacks from a friend\'s fish', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('bb', { at: { x: 0, z: 20, yaw: 0 }, god: false, omniscient: true });
  h.run(0.5);
  const f = a.g.spawnFoe('eel', 0, 18, { now: true }); f.kit = ['zap'];
  assert.ok(h.run(8, () => saw(b, 'hurt')), 'a friend\'s eel can zap you');
  a.g.damage(f, 1e6, { by: a.g.me }); h.run(1);
  b.g.knockDown('test'); h.run(0.3); assert.ok(saw(a, 'allyDown'));
  h.run(3, () => !b.g.p.down); h.run(0.5);
  assert.ok(saw(b, 'revived') && saw(a, 'helpedUp'));
  Tide.startRaid(h.w, h.now); h.run(Tide.RAID_WARN_MS / 1000 + 0.5);
  assert.ok(a.g.raid?.live && b.g.raid?.live);
  for (let i = 0; i < 200 && a.g.raid; i++) { for (const m of [a, b]) if (m.g.raid) m.g.damage(m.g.raid, m.g.power, { by: m.g.me }); h.run(0.2); }
  h.run(0.5); assert.ok(saw(a, 'raidWon') && saw(b, 'raidWon'));
});

test('two autopilots share a cove for a while without a bad packet', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('bb', { at: { x: 3, z: 19, yaw: 0 } });
  for (const m of [a, b]) { m.g.rollHostile = () => true; m.pilot = new Pilot({ remoteShop: true, home: { x: m.g.p.x, z: m.g.p.z } }); }
  h.run(90);
  assert.ok(a.g.stats.kills > 2 && b.g.stats.kills > 2); assert.ok(h.w.kn > 4); assert.ok(h.w.tide > 0 || h.w.raids > 0);
  assert.ok(Tide.validPacket(pkt({ p: packPose(a.g), f: packFoes(a.g) })));
});

test('transport loss falls back to local play and resumes', async () => {
  const h = hub(), a = await h.join('a'); await h.join('bb'); h.run(0.5);
  a.c.status('retrying'); assert.equal(a.link.status, 'retrying'); assert.equal(a.g.live, null); assert.equal(a.g.allies.size, 0);
  h.run(0.5); assert.ok(a.g.live);
  const c = await h.join('ccc'); c.link.leave(); c.c.fail = 'policy'; c.link.attach(c.g); await new Promise(r => setImmediate(r));
  assert.equal(c.link.status, 'offline');
  c.c.fail = 'busy'; c.link.attach(c.g); await new Promise(r => setImmediate(r)); assert.equal(c.link.status, 'retrying'); c.link.leave();
  const l = new Link(); l.unavailable(); l.attach(new Game()); assert.equal(l.status, 'offline'); l.leave();
});
