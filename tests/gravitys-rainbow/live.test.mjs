import test from 'node:test';
import assert from 'node:assert/strict';
import { gravitysRainbow } from '../../services/realtime/gravitys-rainbow.mjs';
import { R, SPOTS, HOME, coop, story, spotOf, wiredIn, sweepsAt, validStory, validCoop, HIDDEN, FOUND, WIRED, LATER } from '../../games/gravitys-rainbow/js/core/rules.js';
import { Game, IDLE } from '../../games/gravitys-rainbow/js/core/game.js';
import { Coop } from '../../games/gravitys-rainbow/js/core/coop.js';
import { Bot } from '../../games/gravitys-rainbow/js/core/bot.js';
import { World } from '../../games/gravitys-rainbow/js/core/world.js';
import { Link, MODES, EV, encode, decode } from '../../games/gravitys-rainbow/js/core/link.js';
import { SCENES, sceneById, loadChapter, blank, validSave, record, recordCoop, bookmark, clearScene, isDone, countDone } from '../../games/gravitys-rainbow/js/core/campaign.js';
import { setData, layoutOf, SETS } from '../../games/gravitys-rainbow/js/sets/index.js';
import { T } from '../../games/gravitys-rainbow/js/core/tuning.js';

const L = {}; for (const id of SETS) L[id] = layoutOf(id, await setData(id));
const layout = id => L[id];
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const S = gravitysRainbow(exact, integer);
const J = o => JSON.parse(JSON.stringify(o));
const scene = async key => { const s = sceneById(key); return { g: new Game(await loadChapter(s.ch.n), { layout, scene: s.si }), i: s.i }; };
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
  h.join = async (id, key = '2-1') => {
    const log = [], l = new Link(Object.fromEntries(['join', 'part', 'move', 'aid', 'surge', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    const { g, i } = mode === MODES.coop ? { g: new Coop({ layout, seed: 5, clock: () => h.now, now: () => l.now(), send: s => l.flush(s), barks: calls }), i: 0 } : await scene(key);
    l.setClient(h.client(id)); l.attach(g, i); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) { if (p.g.coop) for (let k = 0; k < 6; k++) p.g.step(1 / 60, p.b ? p.b.input(1 / 60) : p.I || IDLE); p.l.update(0.1); } M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', async () => {
  assert.ok(SCENES.length <= 30 && SCENES.length <= R.maxScene); assert.ok(T.aidCooldownS * 1000 >= R.aidMs);
  for (const c of new Set(SCENES.map(s => s.ch.n))) for (const s of (await loadChapter(c)).scenes) assert.ok(s.steps.length < 256);
  for (const s of SCENES.filter((_, i) => i % 5 === 0)) { const { g } = await scene(s.key); const st = encode(g, s.i, { d: 0, c: 0, k: 0 }); assert.ok(validStory(st, null)); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); }
  const { g } = await scene('3-1'); Object.assign(g.p, { x: 1e9, z: NaN });
  const st = encode(g, 999, { d: 1e12, c: 0, k: 0 }); assert.ok(validStory(st, null));
  assert.ok(!validStory({ ...st, d: 0 }, st)); assert.ok(!validStory({ ...st, extra: 1 }, null)); assert.ok(!validStory({ ...st, f: 8 }, null));
  const r = new Coop({ layout, seed: 1 }).state(); assert.ok(validCoop(r, null));
  for (const bad of [{ o: 9 }, { n: 9 }, { x: 0.5 }, { r: -1 }, { y: 1 }]) assert.ok(!validCoop({ ...r, ...bad }, null));
  const d = recordCoop(record(clearScene(blank(), 26), 4000, 3), 3000, 5);
  assert.ok(isDone(d, 26) && countDone(d) === 1);
  for (const x of [blank(), d, bookmark(blank(), 20, 12), { ...blank(), done: 2 ** 30 }, { ...blank(), at: 64 }, { ...blank(), x: 1 }, null]) assert.equal(!!S.slots.auto[1](x), validSave(x));
  for (const m of Object.values(MODES)) { assert.ok(S.boards[m]({ score: 50000, stats: {} })); assert.ok(!S.boards[m]({ score: 50001, stats: {} })); }
  assert.equal(S.liveModes[MODES.coop].shared.tick(null, 0), false, 'a fault stays contained');
  for (let i = 8; i < 16; i++) assert.equal(calls[i].w, 'dispatch');
});

test('players see one another and share help', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', '4-2');
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Agent b');
  b.g.p.x += 2; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1);
  a.l.give(); a.l.give(); h.run([a, b, c], 0.2);
  assert.equal(b.has('aid'), 1, 'help is rate limited'); assert.equal(c.has('aid'), 1); assert.equal(a.has('aid'), 0);
  b.g.paranoia = 0.8; b.g.aid(); assert.ok(b.g.paranoia < 0.5);
  a.l.emit(EV.here); assert.equal(b.has('event'), 1);
  const o = await scene('2-1'); c.l.attach(o.g, o.i); h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 10; i++) { b.l.deed(4); h.run([a, b, c], 0.2); }
  assert.equal(a.has('surge'), 1); assert.equal(b.has('surge'), 1);
  const d = await h.join('d'); h.run([a, b, c, d], 0.5); assert.equal(d.has('surge') + d.has('aid'), 0, 'late joiners get no replay');
  h.run([a, b, c, d], R.surgeMs / 1000); assert.equal(h.w.charge, 0);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
  const w = story.initial(); story.presence(w, [{ seatId: 1 }]); story.reduce(w, { d: 99, c: 9, k: 9 }, null, { seatId: 1, now: 5 }); assert.equal(w.charge, 0);
});

test('every relay spot can be reached', () => {
  const w = new World(L.london), home = w.nearest(...HOME);
  for (const [x, z] of SPOTS) {
    const q = w.nearest(x, z, 0.6); assert.ok(Math.hypot(q.x - x, q.z - z) < R.slack - 1, `${x},${z} moved too far`);
    assert.ok(w.path(home.x, home.z, q.x, q.z), `${x},${z} unreachable`);
  }
});

test('the referee checks every relay', () => {
  const w = coop.initial(3); let now = 1000;
  coop.presence(w, [1, 2, 3].map(seatId => ({ seatId, online: true })), now);
  const at = ([x, z], o = {}) => ({ r: w.r, x: Math.round(x * 10), z: Math.round(z * 10), a: 0, f: 0, o: 0, n: 0, v: 0, h: 0, ...o });
  const put = (seatId, s, prev) => coop.reduce(w, s, prev, { seatId, now });
  const P = spotOf(w, 0);
  assert.equal(w.st.filter(v => v === HIDDEN).length, R.wave);
  put(1, at(P, { n: 1 })); assert.equal(w.seats[0].w, 0, 'hidden relays cannot be wired');
  put(1, at([500, 500], { o: 1 })); assert.equal(w.st[0], HIDDEN, 'too far');
  put(1, at(spotOf(w, 5), { o: 6 })); assert.equal(w.st[5], LATER);
  put(1, at(P, { o: 1, r: 9 })); assert.equal(w.st[0], HIDDEN, 'stale round');
  put(1, at(P, { o: 1 })); assert.equal(w.st[0], FOUND);
  put(1, at(P, { n: 1 })); put(2, at(P, { n: 1 }));
  put(1, at(P, { n: 1, v: 1 }), at(P)); assert.equal(w.st[0], FOUND, 'too quick');
  now += 1500; put(1, at(P, { n: 1, v: 2 }), at(P, { v: 1 })); assert.equal(w.st[0], WIRED); assert.equal(w.seats[0].n, 1); assert.equal(w.seats[1].n, 1);
  put(3, at(P, { h: 1 }), at(P)); put(3, at(P, { h: 2 }), at(P, { h: 1 })); assert.equal(w.hp, R.integrity - 1);
  assert.deepEqual(sweepsAt(w, 11000), sweepsAt(w, 11000)); assert.ok(sweepsAt(w, 11000).length);
  coop.presence(w, [{ seatId: 1, online: true }], now); coop.tick(w, now); assert.equal(w.bots.length, 2);
  now += R.roundMs; coop.tick(w, now); assert.ok(w.over && !w.won); assert.ok(JSON.stringify(w).length < 1500);
  now += R.breakMs; coop.tick(w, now); assert.equal(w.r, 2); assert.equal(wiredIn(w), 0);
});

test('a lone agent can bring the network up', () => {
  for (const seed of [1, 2, 3]) {
    let t = 1000; const g = new Coop({ layout, seed, clock: () => t, barks: calls }), b = new Bot(g); let end;
    for (let i = 0; i < 60 * 160 && !end; i++) { t += 1000 / 60; g.step(1 / 60, b.input(1 / 60)); end = g.drain().find(e => e.type === 'roundOver'); }
    assert.ok(end?.won); assert.ok(end.mine > 2 && end.score > 0 && end.score < 50000);
    g.skipRound(); g.step(1 / 60); assert.equal(g.round, 2);
  }
});

test('standing in a sweep costs the network', () => {
  let t = 1000; const g = new Coop({ layout, seed: 2, clock: () => t });
  for (let i = 0; i < 60 * 20; i++) { t += 1000 / 60; const s = sweepsAt(g.w, t - g.w.t0)[0]; if (s) { g.p.x = s.x; g.p.z = s.z; } g.step(1 / 60); }
  assert.ok(g.w.hp < R.integrity);
});

test('agents wire together, and carry on alone if the link drops', async () => {
  const h = hub(MODES.coop), a = await h.join('a'), b = await h.join('b');
  assert.ok(a.g.linked && b.g.linked); assert.deepEqual(a.g.w.at, b.g.w.at);
  h.run([a, b], 1); assert.equal(h.w.bots.length, 1); assert.equal(a.l.here.length, 1);
  const n = a.g.nodes[0];
  for (const p of [a, b]) { Object.assign(p.g.p, { x: n.x, z: n.z }); p.I = { ...IDLE, actHeld: true }; }
  h.run([a, b], 1); assert.equal(a.g.helpers(0), 2);
  h.run([a, b], 2); assert.equal(wiredIn(h.w), 1); assert.equal(a.g.mine, 1); assert.equal(b.g.mine, 1);
  a.b = new Bot(a.g); b.b = new Bot(b.g);
  for (let k = 0; k < 150 && !h.w.over; k++) h.run([a, b], 1);
  h.run([a, b], 0.3); assert.ok(h.w.won); assert.ok(b.g.events.some(e => e.type === 'roundOver'));
  h.run([a, b], R.breakMs / 1000 + 1); assert.equal(a.g.round, 2);
  a.b = b.b = null; a.I = b.I = null; h.run([a, b], 10);
  b.l.leave(); assert.ok(!b.g.linked); assert.equal(b.g.w.r, 2);
  b.l.attach(b.g, 0); await null; await null; assert.ok(b.g.linked, 'rejoins company');
  a.l.leave(); b.l.leave(); h.w = S.liveModes[MODES.coop].shared.initial(4);
  b.l.attach(b.g, 0); await null; await null; assert.ok(!b.g.linked, 'an empty room does not reset a round');
  const c = await h.join('c'); h.run([b, c], 0.5);
  assert.ok(b.g.linked && c.g.linked); assert.equal(b.l.here.length, 1);
  c.l.leave(); h.run([b], 10); b.l.drop('retrying'); assert.ok(!b.g.linked); h.run([b], 0.2); assert.ok(b.g.linked);
  b.l.leave(); assert.equal(h.seats.length, 0);
});
