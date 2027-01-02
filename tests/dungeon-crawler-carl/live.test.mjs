import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/dungeon-crawler-carl/core/net.js';
import * as S from '../../games/dungeon-crawler-carl/core/state.js';
import { Game } from '../../games/dungeon-crawler-carl/core/game.js';
import { rng } from '../../games/dungeon-crawler-carl/core/util.js';
import { Coop } from '../../games/dungeon-crawler-carl/core/coop.js';
import { CHAPTERS } from '../../games/dungeon-crawler-carl/story/chapters.js';
import { dungeonCrawlerCarl } from '../../services/realtime/dungeon-crawler-carl.mjs';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/dungeon-crawler-carl/js/live.js');
const clone = o => JSON.parse(JSON.stringify(o));

function fighter(ch = 13) {
  const g = new Game({ ch, beat: CHAPTERS[ch - 1].beats.findIndex(b => b.t === 'fight'), seed: 4, god: true });
  while (g.mode === 'talk') g.skipTalk();
  g.goal.engaged = true; for (let i = 0; i < 90; i++) g.update(1 / 60);
  return g;
}
// An in-memory stand-in for the hub and the SDK.
function hub() {
  const h = { now: 1000, w: N.initial(5), seats: [], n: 0 };
  const presence = () => { N.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => clone({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({
    playerId: id, now: () => h.now, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, N.MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = clone(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(N.validState(st, s.state), JSON.stringify(st)); N.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(N.validEvent(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    },
  });
  h.join = async (id, ch) => { const g = fighter(ch), co = new Coop(g, { seed: 1 }), l = new Link(); l.setClient(h.client(id)); l.attach(co); await null; await null; return { g, co, l }; };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 20; i++) { h.now += 50; for (const p of ps) { p.g.time += 0.05; p.co.update(0.05); p.l.update(0.05); } N.tick(h.w, h.now); if (i % 2) h.push(); } };
  return h;
}

test('wire state is bounded and validated', () => {
  const g = fighter(), co = new Coop(g); g.p.x = 1e6; g.dealt = 1e12; g.hypeGain = 50;
  const s = co.sample(); assert.ok(N.validState(s, null)); assert.ok(JSON.stringify(s).length <= 256);
  for (const bad of [null, [], {}, { ...s, x: 1 }, { ...s, c: 49 }, { ...s, p: [0, 0] }, { ...s, f: 16 }, { ...s, h: 101 }, { ...s, d: -1 }, { ...s, k: 1.5 }]) assert.equal(N.validState(bad, null), false);
  assert.equal(N.validState({ ...s, y: 0 }, s), false, 'counters only grow');
  assert.ok(N.validEvent({ n: 1, e: 0, v: 0 }, null)); assert.ok(!N.validEvent({ n: 1, e: 9, v: 0 }, null)); assert.ok(!N.validEvent({ n: 1, e: 0, v: 0 }, { n: 1 }));
});

test('shared rules: ratings meter, world boss and rate limit', () => {
  const w = N.initial(1); N.presence(w, [{ seatId: 1 }, { seatId: 2 }], 0);
  let now = 0; const st = { 1: { d: 0, y: 0, k: 0 }, 2: { d: 0, y: 0, k: 0 } };
  const put = (id, d = 0, y = 0, k = 0) => { const p = st[id], s = st[id] = { d: p.d + d, y: p.y + y, k: p.k + k }; N.reduce(w, s, p, { seatId: id, now }); };
  for (let i = 0; i < 4; i++) put(1 + i % 2, 0, 500);
  assert.equal(w.rounds, 1); put(1, 0, 60); assert.equal(w.rounds, 1);
  now = N.R.favorMs; assert.ok(N.tick(w, now)); assert.equal(w.hype, 0);
  now = N.R.raidFirstMs; N.tick(w, now); assert.ok(w.raid.live);
  put(1, 1e6, 0, 1000); assert.equal(w.raid.max - w.raid.hp, N.R.maxDmg); assert.equal(w.kills, 20);
  put(1, 1e6); put(1, 1e6); assert.ok(w.raid.max - w.raid.hp <= N.R.maxDmg * 2);
  while (w.raid.live) { now += 1000; put(2, 100); }
  assert.ok(w.raid.won); assert.deepEqual(w.raid.by, [1, 2]);
});

test('two live crawlers see, assist and gift each other', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.co.humans, 1); assert.equal(a.co.peers.size, 1);
  const peer = [...b.co.peers.values()][0]; assert.equal(peer.name, 'Crawler a'); assert.ok(peer.body && peer.body.same);
  const f = b.g.nearestFoe(peer.body, 30), hp = f.hp;
  a.g.dealt += 40; h.run([a, b], 1);
  assert.ok(f.hp < hp); assert.ok(b.g.s.feats.includes('coop'));
  const pots = S.count(b.g.s, 'potion'); assert.ok(a.co.gift()); assert.equal(S.count(b.g.s, 'potion'), pots + 1); assert.equal(a.co.gift(), false);
  for (let i = 0; i < 6; i++) { a.g.hypeGain = (a.g.hypeGain || 0) + 60; h.run([a, b], 0.5); }
  assert.ok(b.g.favorT > 0);
  h.run([a, b], 25); assert.ok(h.w.raid.live); assert.ok(b.g.events.some(e => e.t === 'raid' && e.on));
  const boxes = b.g.s.boxes.length;
  for (let i = 0; i < 40 && h.w.raid.live; i++) { a.g.dealt += 100; b.g.dealt += 100; h.run([a, b], 1); }
  h.run([a, b], 0.5); assert.ok(h.w.raid.won); assert.ok(b.g.s.boxes.length > boxes);
  // counters survive a retry rolling kills back
  a.g.s.kills += 3; h.run([a, b], 0.5); a.g.s.kills -= 3; h.run([a, b], 0.5);
  b.l.leave(); h.run([a], 0.5); assert.equal(a.co.humans, 0); assert.ok([...a.co.peers.values()].every(p => p.ai));
  a.l.leave(); assert.equal(a.co.live, false);
});

test('offline play has AI crawlers and the same world events', () => {
  const g = fighter(), co = new Coop(g, { seed: 2 });
  for (let i = 0; i < 30 * 40; i++) { g.time += 1 / 30; g.dealt += 1; co.update(1 / 30); }
  assert.equal(co.peers.size, 3); assert.ok(co.w.raid.n >= 1); assert.ok(g.events.some(e => e.t === 'assist'));
  assert.equal(new Coop(g, { ai: false }).peers.size, 0);
});

test('registry validates scores and saves', () => {
  const exact = (o, ...k) => !!o && typeof o === 'object' && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
  const r = dungeonCrawlerCarl(exact, (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi);
  assert.ok(r.boards[N.MODE]({ score: 100, stats: {} })); assert.ok(!r.boards[N.MODE]({ score: -1, stats: {} }));
  assert.ok(r.slots.auto[1](S.SAVE0)); assert.ok(!r.slots.auto[1]({ ...S.SAVE0, ch: 99 }));
  const full = S.toSave(S.stateAt(48, rng(1)), S.SAVE0, { beat: 3, phase: 1, x: -250, z: 900, yaw: -300, score: 4000, hp: 80 });
  for (const d of [full, { ...full, beat: 64 }, { ...full, bag: [10000] }, { ...full, at: [1e8] }, { ...full, run: 'x' }, { ...full, loot: new Array(41).fill(1) }, { ...full, views: [1, 2, 3, 4] }]) assert.equal(!!r.slots.auto[1](d), S.validSave(d));
  assert.ok(r.slots.auto[1](full));
  assert.equal(r.liveModes[N.MODE].shared.tick(null, 0), false);
});
