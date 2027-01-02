import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/tomb-of-annihilation.mjs';
import { MODE, NET, SITE_IDS, QUARRY, encode, decode, packHero, unpackHero, blank, validSave, checkpoint } from '../../games/tomb-of-annihilation/js/net.js';
import * as R from '../../games/tomb-of-annihilation/js/rules.js';
import { T } from '../../games/tomb-of-annihilation/js/tuning.js';
import { Battle } from '../../games/tomb-of-annihilation/js/battle.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/tomb-of-annihilation/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const H = S.tombOfAnnihilation(exact, integer), M = H.liveModes[MODE];
const J = o => JSON.parse(JSON.stringify(o));
const here = (site = 'harbor') => ({ site, x: 1, z: 2, yaw: 0.5, act: 0, lvl: 3, hero: packHero(R.defaultHero()) });

function hub() {
  const h = { now: 1000, w: M.shared.initial(1), seats: [], n: 0 };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, site) => {
    const g = here(site), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'aid', 'slain', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.maxSite, S.MAX_SITE); assert.equal(NET.maxHit, S.MAX_HIT);
  assert.ok(SITE_IDS.length <= S.MAX_SITE); assert.equal(QUARRY.length, 6); assert.ok(T.aidCooldownS * 1000 >= S.AID_MS);
  const n = { d: 0, k: 0, w: 0 };
  for (const id of SITE_IDS) { const st = encode(here(id), n); assert.ok(M.validate(st, null)); assert.equal(decode(st).site, id); }
  const st = encode({ site: 'x', x: 1e9, z: NaN, yaw: -100, act: 9, lvl: 99, hero: 1e12 }, { d: 1e12, k: 1e12, w: 1e12 });
  assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null));
  const g = R.startAt('level5', undefined, 1); g.romance = 'sable';
  for (const d of [blank(), checkpoint(g, blank(), 5000), { ...blank(), lvl: 12 }, { ...blank(), x: 1 }, null]) assert.equal(!!H.slots.auto[1](d), validSave(d));
  assert.ok(H.boards[MODE]({ score: 100000, stats: {} })); assert.ok(!H.boards[MODE]({ score: 100001, stats: {} }));
});

test('a hero survives the wire', () => {
  for (let i = 0; i < 500; i++) { const h = unpackHero((i * 2654435761) % 2 ** 30); assert.ok(R.validGame(R.newGame(h))); assert.equal(unpackHero(packHero(h)).cls, h.cls); assert.deepEqual(unpackHero(packHero(h)).look, h.look); }
  const B = new Battle(R.newGame(), ['zombie'], { aid: { name: 'Kesi', cls: 'wizard' } }); assert.ok(B.units.some(u => u.aid && u.name === 'Kesi'));
});

test('expeditions see and aid one another', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 'omu');
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Wanderer b');
  b.g.x += 3; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.x) < 0.1);
  a.l.aid(); a.l.aid(); h.run([a, b, c], 0.2);
  assert.equal(b.has('aid'), 1, 'aid is rate limited'); assert.equal(c.has('aid'), 1); assert.equal(a.has('aid'), 0);
  a.l.emit(1); assert.equal(b.has('event'), 1);
  c.g.site = 'harbor'; h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
  const d = await h.join('d'); h.run([a, b, d], 0.5); assert.equal(d.has('aid'), 0, 'late joiners get no replay');
});

test('the great hunt is shared', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c');
  h.run([a, b, c], 0.5); const n = h.w.hunt.n;
  for (let i = 0; i < 10; i++) { a.l.strike(60); b.l.strike(60); h.run([a, b, c], 0.3); }
  assert.equal(a.log.find(e => e[0] === 'slain')[2], true); assert.equal(c.log.find(e => e[0] === 'slain')[2], false);
  h.run([a, b, c], S.HUNT_REST_MS / 1000 + 1); assert.equal(h.w.hunt.n, n + 1); assert.equal(h.w.hunt.hp, h.w.hunt.max);
});
