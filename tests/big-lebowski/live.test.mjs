import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/big-lebowski.mjs';
import { MODE, NET, EV, ACT, encode, decode, sceneKey } from '../../games/big-lebowski/js/core/net.js';
import { Link } from '../../games/big-lebowski/js/app/live.js';
import { CHAPTERS } from '../../games/big-lebowski/js/core/chapters.js';
import { T } from '../../games/big-lebowski/js/core/tuning.js';

const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const M = S.bigLebowski(exact, integer).liveModes[MODE];
const J = o => JSON.parse(JSON.stringify(o));
const body = (ch = 2) => ({ ch: { i: ch }, si: 1, markAt: 0, mode: 'play', free: true, used: 0, me: { b: { x: 1, y: 0, z: 2, ry: 0, speed: 0 } } });

function hub() {
  const h = { now: 1000, w: M.shared.initial(1), seats: [], n: 0 };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(m, o) {
      assert.equal(m, MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async id => {
    const p = { g: body(), n: { d: 0, c: 0, k: 0, o: 0 }, l: new Link(), others: [], rounds: 0, events: 0, toasts: 0 };
    p.l.setClient(h.client(id));
    p.l.attach({ mode: MODE, state: () => encode(p.g, p.n), on: {
      view: (v, first, others) => { p.others = others.map(m => decode(m.state)); },
      world: (b, a) => { if (!a) return; if (b.rounds > a.rounds) p.rounds++; if (b.cheers > a.cheers) p.toasts++; },
      event: () => p.events++ } });
    await null; await null; await null; return p;
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL);
  assert.ok(T.aidCooldownSec * 1000 >= S.AID_MS); assert.ok(sceneKey(CHAPTERS.length, 63) < 4096);
  const g = body(); g.me.b = { x: 1e9, y: NaN, z: -1e9, ry: -100, speed: 2 }; g.used = 1e9;
  const s = encode(g, { d: -4, c: 1e12, k: 0, o: 0 }); assert.ok(M.validate(s, null)); assert.equal(decode(s).act, ACT.move);
});

test('company is seen, rounds are rationed and good vibes build', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], 1); assert.equal(a.l.status, 'live'); assert.equal(a.others.length, 1);
  b.g.me.b.x = 4; b.g.used = 5; h.run([a, b], 0.5); assert.equal(a.others[0].x, 4); assert.equal(a.others[0].mask, 5);
  a.n.k++; a.l.flush(); a.n.k++; a.l.flush(); h.run([a, b], 0.2); assert.equal(b.rounds, 1);
  a.l.emit({ k: EV.cheer }); assert.equal(b.events, 1);
  for (let i = 0; i < 30; i++) { b.n.d++; h.run([a, b], 0.5); }
  assert.equal(h.w.glows, 1); h.run([a, b], S.GLOW_MS / 1000 + 1); assert.equal(h.w.vibes, 0);
  b.l.leave(); h.run([a], 0.2); assert.equal(a.others.length, 0); assert.equal(b.l.status, 'off');
});

test('a toast needs company', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 120); assert.equal(h.w.toast.n, 0);
  const b = await h.join('b'); h.run([a, b], S.TOAST_EVERY_MS / 3000 + 1); assert.ok(h.w.toast.live);
  a.n.o = b.n.o = h.w.toast.n; h.run([a, b], 0.5); assert.equal(a.toasts, 1); assert.equal(b.toasts, 1);
  h.run([a, b], (S.TOAST_EVERY_MS + S.TOAST_MS) / 1000 + 1); assert.equal(h.w.toast.n, 2); assert.equal(h.w.cheers, 1);
});
