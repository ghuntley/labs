import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { jumper } from '../../services/realtime/jumper.mjs';
import { R, MAPS, LATER, relay, story, mapOf, savedIn, patrolAt, validStory, validRelay } from '../../games/jumper/js/rules.js';
import { Game, NO_INPUT } from '../../games/jumper/js/sim.js';
import { Relay } from '../../games/jumper/js/relay.js';
import { Bot } from '../../games/jumper/js/bot.js';
import { SCENES, sceneById, loadScene, loadChapter, blank, validSave, record, recordRelay, bookmark } from '../../games/jumper/js/campaign.js';
import { SET_IDS, level } from '../../games/jumper/js/sets.js';
import { LOOKS } from '../../games/jumper/js/looks.js';
import { T } from '../../games/jumper/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link, MODES, EV, encode, decode } = await import('../../games/jumper/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const S = jumper(exact, integer);
const J = o => JSON.parse(JSON.stringify(o));
const scene = async key => { const s = sceneById(key), { scene, next } = await loadScene(s.i); return { g: new Game(scene, { ch: s.ch.n, next }), i: s.i }; };
const calls = (await loadChapter(0)).scenes[0].steps;

function hub(mode = MODES.story, seed = 1) {
  const M = S.liveModes[mode];
  const h = { now: 1_000_000, w: M.shared.initial(seed), seats: [], n: 0 };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(m, o) {
      assert.equal(m, mode);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, key = '10-1') => {
    const log = [], l = new Link(Object.fromEntries(['join', 'part', 'move', 'aid', 'surge', 'event', 'jumped'].map(k => [k, (...a) => log.push([k, ...a])])));
    const { g, i } = mode === MODES.relay ? { g: new Relay({ seed: 5, clock: () => h.now, now: () => l.now(), send: s => l.flush(s), calls }), i: 0 } : await scene(key);
    l.setClient(h.client(id)); l.attach(g, i); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) { if (p.g.relay) for (let k = 0; k < 6; k++) p.g.step(1 / 60, p.b ? p.b.think(1 / 60) : NO_INPUT); p.l.update(0.1); } M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', async () => {
  assert.ok(SET_IDS.length <= 128 && SCENES.length <= R.maxScene); assert.ok(T.aidCooldownS * 1000 >= R.aidMs);
  for (const id of SET_IDS) { const L = level(id); assert.ok(Math.max(-L.x0, L.x1) * 10 < R.lim, id); }
  for (const s of SCENES.filter((_, i) => i % 7 === 0)) { const { g } = await scene(s.key); const st = encode(g, s.i, { d: 0, c: 0, k: 0 }); assert.ok(validStory(st, null)); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); assert.equal(decode(st).set, g.L.id); }
  const { g } = await scene('3-1'); Object.assign(g.p, { x: 1e9, y: NaN });
  const st = encode(g, 999, { d: 1e12, c: 0, k: 0 }); assert.ok(validStory(st, null));
  assert.ok(!validStory({ ...st, d: 0 }, st)); assert.ok(!validStory({ ...st, extra: 1 }, null)); assert.ok(!validStory({ ...st, f: 16 }, null));
  const r = new Relay({ seed: 1 }).state(); assert.ok(validRelay(r, null));
  for (const bad of [{ h: 13 }, { m: 5 }, { x: 0.5 }, { r: -1 }, { z: 1 }]) assert.ok(!validRelay({ ...r, ...bad }, null));
  for (const d of [blank(), recordRelay(record(blank(), 150, 20000, { jumps: 5 }), 3000, 9), bookmark(blank(), 40, 12), { ...blank(), done: [0, 2 ** 30, 0, 0, 0, 0] }, { ...blank(), at: 256 }, { ...blank(), x: 1 }, null]) assert.equal(!!S.slots.auto[1](d), validSave(d));
  for (const m of Object.values(MODES)) { assert.ok(S.boards[m]({ score: 50000, stats: {} })); assert.ok(!S.boards[m]({ score: 50001, stats: {} })); }
  assert.equal(S.liveModes[MODES.relay].shared.tick(null, 0), false, 'a fault stays contained');
});

test('jumpers see one another and share focus', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', '12-2');
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Jumper b');
  b.g.p.x += 6; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1); assert.equal(a.has('jumped'), 1);
  a.l.give(); a.l.give(); h.run([a, b, c], 0.2);
  assert.equal(b.has('aid'), 1, 'aid is rate limited'); assert.equal(c.has('aid'), 1); assert.equal(a.has('aid'), 0);
  a.l.emit(EV.here); assert.equal(b.has('event'), 1);
  const o = await scene('10-1'); c.l.attach(o.g, o.i); h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run([a, b, c], 0.2); }
  assert.equal(a.has('surge'), 1); assert.equal(b.has('surge'), 1);
  const d = await h.join('d'); h.run([a, b, c, d], 0.5); assert.equal(d.has('surge') + d.has('aid'), 0, 'late joiners get no replay');
  h.run([a, b, c, d], R.surgeMs / 1000); assert.equal(h.w.charge, 0);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
  const w = story.initial(); story.presence(w, [{ seatId: 1 }]); story.reduce(w, { d: 99, c: 9, k: 9 }, null, { seatId: 1, now: 5 }); assert.equal(w.charge, 0);
});

test('every rescue map is sound', () => {
  for (const M of MAPS) {
    const L = level(M.set), home = { x: M.sites[0][0], y: M.sites[0][1] };
    assert.ok(LOOKS[M.look] && calls[M.call]); assert.equal(M.people.length, R.people); assert.equal(M.sites.length, 4);
    for (const [x, y] of [...M.sites, ...M.people, ...M.patrols.flatMap(([a, b, y]) => [[a, y], [b, y], [(a + b) / 2, y]])]) {
      const f = L.floorAt(x, y, 0.3, 0.3); assert.ok(f, `${M.set} ${x},${y} floats`); assert.ok(L.clear(x, y), `${M.set} ${x},${y} blocked`);
      assert.ok(L.route(home, { x, y }, { range: T.relayRangeM }), `${M.set} ${x},${y} unreachable`);
    }
    for (const [x, y] of M.people) {
      const s = M.sites.map(([x, y]) => ({ x, y })).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      assert.ok(L.route({ x, y }, s, { range: T.relayRangeM }), `${M.set} no way out from ${x},${y}`);
    }
    M.patrols.forEach(([a, b], i) => { for (let t = 0; t < 60000; t += 700) { const q = patrolAt(M, i, t); assert.ok(q.x >= a - 1e-6 && q.x <= b + 1e-6); } });
  }
});

test('the referee checks every rescue', () => {
  const w = relay.initial(3); let now = 1000;
  relay.presence(w, [1, 2, 3].map(seatId => ({ seatId, online: true })), now);
  const M = mapOf(w), at = ([x, y], o = {}) => ({ r: w.r, x: Math.round(x * 10), y: Math.round(y * 10), f: 0, h: 0, v: 0, m: 0, ...o });
  const put = (seatId, s, prev) => relay.reduce(w, s, prev, { seatId, now });
  assert.equal(w.who.filter(v => v === 0).length, R.wave); assert.equal(w.bots.length, 0);
  const i = w.who.indexOf(0), later = w.who.indexOf(LATER);
  put(1, at([500, 500], { h: i + 1 })); assert.equal(w.who[i], 0, 'too far away');
  put(1, at(M.people[later], { h: later + 1 })); assert.equal(w.who[later], LATER);
  put(1, at(M.people[i], { h: i + 1, r: 9 })); assert.equal(w.who[i], 0, 'stale round');
  put(1, at(M.people[i], { h: i + 1 })); put(2, at(M.people[i], { h: i + 1 })); assert.equal(w.who[i], 1, 'first come');
  put(1, at(M.sites[0], { h: i + 1, v: 1 }), at(M.sites[0])); assert.equal(w.who[i], 1, 'too quick');
  now += 1000; put(1, at(M.sites[0], { v: 2 }), at(M.sites[0], { v: 1 })); assert.equal(w.who[i], -1); assert.equal(w.seats[0].n, 1);
  const j = w.who.indexOf(0); put(2, at(M.people[j], { h: j + 1 })); assert.equal(w.who[j], 2);
  relay.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: false }], now); assert.equal(w.who[j], 0, 'released when the carrier drops');
  put(1, at(M.sites[2], { m: 3 })); assert.equal(w.sites, 0b101);
  relay.tick(w, now); assert.equal(w.bots.length, 2);
  now += R.roundMs; relay.tick(w, now); assert.ok(w.over); assert.ok(JSON.stringify(w).length < 1500);
  now += R.breakMs; relay.tick(w, now); assert.equal(w.r, 2); assert.equal(savedIn(w), 0); assert.notEqual(mapOf(w), M);
});

test('a lone rescuer can clear every map with the fill-in crew', () => {
  const seen = new Set();
  for (const seed of [0, 1, 2]) {
    let t = 1000; const g = new Relay({ seed, clock: () => t, calls }), b = new Bot(g); let end;
    seen.add(g.M.set);
    for (const a of g.actors) assert.ok(existsSync(new URL(`../../games/jumper/assets/cast/${a.body}.bin`, import.meta.url)));
    for (let i = 0; i < 60 * 160 && !end; i++) { t += 1000 / 60; g.step(1 / 60, b.think(1 / 60)); end = g.events.splice(0).find(e => e.type === 'roundOver'); }
    assert.ok(end?.won, g.M.set); assert.ok(end.mine > 3 && end.score > 0 && end.score < 50000);
    t += R.breakMs; g.step(1 / 60, NO_INPUT); assert.equal(g.mode, 'play'); assert.notEqual(g.M, MAPS[(seed + 1) % 3]);
  }
  assert.equal(seen.size, 3);
});

test('patrols shake a rescuer loose, and passengers need a jump site', () => {
  let t = 1000; const g = new Relay({ seed: 2, clock: () => t }); const run = (s, inp = NO_INPUT) => { for (let i = 0; i < s * 60; i++) { t += 1000 / 60; g.step(1 / 60, inp); } };
  run(2.5);
  const i = g.w.who.findIndex((v, i) => v === 0 && Math.hypot(g.folk[i].x - g.safeZone.x, g.folk[i].y - g.safeZone.y) > 20);
  g.put(g.p, g.folk[i].x, g.folk[i].y); g.task.grace = 5; run(0.1); assert.equal(g.task.prompt, 'Rescue');
  run(0.02, { ...NO_INPUT, act: true }); run(1); assert.equal(g.held, i);
  g.task.toSite(1); assert.ok(g.events.some(e => e.type === 'deny'));
  g.task.grace = 0;
  for (let k = 0; k < 200 && g.task.stun <= 0; k++) { const a = g.guards[0]; g.put(g.p, a.x + a.face * 2, a.y); run(0.02); }
  assert.ok(g.task.stun > 0); assert.equal(g.held, -1); assert.equal(g.w.who[i], 0);
  g.put(g.p, ...g.M.sites[1]); run(T.relayStunS + 0.2); assert.ok(g.w.sites & 2);
  run(0.02, { ...NO_INPUT, site: 0 }); assert.ok(g.dist(g.safeZone) < 3);
});

test('a crew rescues together, and carries on alone if the link drops', async () => {
  const h = hub(MODES.relay), a = await h.join('a'), b = await h.join('b');
  assert.ok(a.g.linked && b.g.linked); assert.equal(a.g.M, b.g.M);
  h.run([a, b], 1); assert.equal(h.w.bots.length, 1); assert.equal(a.l.here.length, 1);
  // both reach for the same person
  const i = h.w.who.indexOf(0);
  for (const p of [a, b]) { p.g.put(p.g.p, p.g.folk[i].x, p.g.folk[i].y); p.g.task.grace = 9; p.g.take(i); }
  h.run([a, b], 0.5); assert.equal(a.g.held, i); assert.equal(b.g.held, -1);
  a.g.put(a.g.p, a.g.safeZone.x, a.g.safeZone.y); h.run([a, b], 1.5);
  assert.equal(a.g.mine, 1); assert.equal(savedIn(b.g.w), 1); assert.ok(b.g.events.some(e => e.type === 'rescued' && !e.mine));
  a.b = new Bot(a.g); b.b = new Bot(b.g);
  for (let k = 0; k < 150 && !h.w.over; k++) h.run([a, b], 1);
  h.run([a, b], 0.3); assert.ok(h.w.won); assert.ok(b.g.mine > 0); assert.equal(a.g.mode, 'over');
  h.run([a, b], R.breakMs / 1000 + 1); assert.equal(a.g.round, 2); assert.equal(b.g.L.id, a.g.L.id);
  a.b = b.b = null; h.run([a, b], 10);
  b.l.leave(); assert.ok(!b.g.linked); assert.equal(b.g.w.r, 2);
  b.l.attach(b.g, 0); await null; await null; assert.ok(b.g.linked, 'rejoins company');
  a.l.leave(); b.l.leave(); h.w = S.liveModes[MODES.relay].shared.initial(4);
  b.l.attach(b.g, 0); await null; await null; assert.ok(!b.g.linked, 'an empty room does not reset a round'); assert.equal(b.g.w.r, 2);
  h.run([b], 1); assert.ok(!b.g.linked); assert.equal(h.seats[0].state, null);
  const c = await h.join('c'); h.run([b, c], 0.5);
  assert.ok(b.g.linked && c.g.linked, 'company brings the crew back together'); assert.equal(b.g.M, c.g.M); assert.equal(b.l.here.length, 1);
  // a dropped connection to the same room is picked up again, even alone
  c.l.leave(); h.run([b], 10); b.l.drop('retrying'); assert.ok(!b.g.linked); h.run([b], 0.2); assert.ok(b.g.linked);
  b.l.leave(); assert.equal(h.seats.length, 0);
});
