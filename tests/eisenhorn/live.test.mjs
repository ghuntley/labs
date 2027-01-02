import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../games/eisenhorn/core/net.js';
import { Purge } from '../../games/eisenhorn/core/purge.js';
import { Sim } from '../../games/eisenhorn/core/sim.js';
import { bot } from '../../games/eisenhorn/core/bot.js';
import { fresh, encode, sceneId } from '../../games/eisenhorn/core/save.js';
import { eisenhorn } from '../../services/realtime/eisenhorn.mjs';

globalThis.addEventListener ??= () => {};
const { Link, IDLE, encodeState, readState } = await import('../../games/eisenhorn/js/live.js');
const { N, EV } = R;
const copy = o => JSON.parse(JSON.stringify(o));

// An in-memory stand-in for the hub and the SDK.
function hub() {
  const h = { now: 1000, w: R.initial(7), seats: [], n: 0 };
  const presence = () => { R.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true }))); h.push(); };
  h.view = () => copy({ roomId: 'r', shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({
    playerId: id, onStatus(f) { h.status = f; },
    async joinLive(mode, o) {
      assert.equal(mode, R.MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = copy(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(R.validState(st, s.state), JSON.stringify(st)); R.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(R.validEvent(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    },
  });
  h.join = async (id, scene = IDLE) => {
    const p = { me: { scene, x: 1, z: 2, yaw: 0.5, act: 'move', hp: 1, rad: 20 }, events: [], blessed: 0, lost: 0 };
    p.l = new Link({ me: () => p.me, world: w => p.sim?.adopt?.(w), event: (e, pr) => { p.events.push([e, pr]); p.onEvent?.(e); }, sanction: () => p.blessed++, lost: () => { p.lost++; p.sim?.detach?.(); } });
    p.l.setClient(h.client(id)); p.l.attach(); await null; await null;
    return p;
  };
  h.run = (ps, sec) => {
    for (let i = 0; i < sec * 20; i++) {
      h.now += 50;
      for (const p of ps) {
        if (p.sim) for (let k = 0; k < 3; k++) { p.sim.update(1 / 60, p.idle ? {} : bot(p.sim)); for (const e of p.sim.events.splice(0)) if (e.type === 'netHit') p.l.share(p.me.scene, e.f.id, e.n / e.f.max); }
        p.l.update(0.05);
      }
      R.tick(h.w, h.now); if (i % 2) h.push();
    }
  };
  return h;
}

test('states round-trip inside the wire limits and bad ones are refused', () => {
  const q = Array.from({ length: N.maxCmds }, () => [9, N.maxHit]);
  const s = encodeState({ scene: 99999, x: -1e6, z: -1e6, yaw: 40, act: 'channel', hp: 3, rad: 500 }, 1e7, 1e6, 1e7, q);
  assert.ok(R.validState(s, { n: 1e7 - N.maxCmds, d: 0 })); assert.ok(JSON.stringify(s).length <= 256);
  const r = readState(encodeState({ scene: 12, x: 3.2, z: -4.5, yaw: 1, act: 'dodge', hp: 0.5, rad: 40 }, 0, 0, 0, []));
  assert.deepEqual(r, { scene: 12, x: 3.2, z: -4.5, yaw: 1, act: 'dodge', hp: 0.5, rad: 40 });
  const ok = encodeState({ scene: 1, x: 0, z: 0 }, 5, 0, 0, []);
  for (const bad of [null, [], {}, { ...ok, x: 1 }, { ...ok, s: -1 }, { ...ok, p: [0, 0] }, { ...ok, p: [1e6, 0, 0] }, { ...ok, a: 99 }, { ...ok, h: 101 }, { ...ok, r: 1.5 },
    { ...ok, n: 3 }, { ...ok, n: 1, q: [[10, 5]] }, { ...ok, n: 1, q: [[0, 9999]] }, { ...ok, q: [[0, 5]] }]) assert.equal(R.validState(bad, null), false, JSON.stringify(bad));
  assert.equal(R.validState({ ...ok, d: 4 }, ok), false);
  assert.ok(R.validEvent({ n: 1, k: 0, s: 1, i: 2, v: 3 }, null));
  assert.ok(!R.validEvent({ n: 1, k: 0, s: 1, i: 2, v: 3 }, { n: 1 })); assert.ok(!R.validEvent({ n: 2, k: 9, s: 1, i: 2, v: 3 }, null));
});

test('purge rosters are deterministic and bounded', () => {
  for (let w = 1; w < 60; w++) for (const c of [1, 3, 6]) {
    const r = R.purgeWave(42, w, c);
    assert.deepEqual(r, R.purgeWave(42, w, c)); assert.ok(r.length > 0 && r.length <= N.maxFoes);
    assert.equal(r.some(f => f.boss), w % 5 === 0); assert.ok(r.every(f => f.hp > 0));
  }
});

test('deeds fill the shared resolve and grant a sanction', async () => {
  const h = hub(), a = await h.join('a', 5), b = await h.join('b', 5);
  h.run([a, b], 0.5);
  assert.equal(a.l.here(5), 1); assert.equal([...a.l.peers.values()][0].name, 'Acolyte b');
  a.l.deed(1000); h.run([a, b], 0.5); assert.equal(h.w.res, N.maxDeed, 'one burst is capped');
  for (let i = 0; i < 10; i++) { (i % 2 ? a : b).l.deed(5); h.run([a, b], 0.5); }
  assert.equal(a.blessed, 1); assert.equal(b.blessed, 1); assert.ok(h.w.until);
  h.now += N.sanctionMs; h.run([a, b], 0.5); assert.equal(h.w.until, 0);
});

test('campaign allies share blows and evidence in the same scene', async () => {
  const h = hub(), scene = sceneId(3, 1), a = await h.join('a', scene), b = await h.join('b', scene);
  const beat = { type: 'fight', env: 'tomb', mood: 'cold', goal: 'g', foes: [[['brute', 1], ['thug', 2]]] };
  for (const p of [a, b]) { p.sim = new Sim(beat, { seed: 's' }); p.sim.coop = true; p.sim.god = true; p.onEvent = e => { if (e.k === EV.HIT && e.s === scene) p.sim.peerHit(e.i, e.v / 1000); }; }
  b.idle = true; h.run([a, b], 6);
  assert.ok(b.events.length > 0);
  assert.ok(b.sim.foes.some(f => f.hp < f.max), 'blows land on the other side');
  const s = new Sim({ type: 'search', env: 'study', mood: 'cold', goal: 'g', clues: [{ t: 'a', d: 'b' }, { t: 'c', d: 'd', h: 1 }] });
  assert.ok(s.peerClue(1)); assert.ok(!s.peerClue(1)); assert.ok(s.events.some(e => e.type === 'clue' && e.shared));
});

test('the Purge shares one ledger of foes and waves', async () => {
  const h = hub(), a = await h.join('a', N.purge), b = await h.join('b', N.purge);
  h.run([a, b], 0.5);
  assert.equal(h.w.wave, 1);
  for (const p of [a, b]) { p.sim = new Purge(h.w.seed); p.sim.god = true; p.sim.attach({ hit: (w, i, n) => p.l.hit(w, i, n), peers: () => p.l.here(N.purge) }); p.sim.adopt(p.l.shared); }
  assert.equal(a.sim.slots.length, b.sim.slots.length);
  h.run([a, b], 60);
  assert.ok(h.w.wave >= 2, 'waves advance'); assert.ok(h.w.kills >= 3);
  assert.ok(a.sim.cleared >= 1 && b.sim.cleared >= 1); assert.equal(a.sim.pwave, b.sim.pwave);
  // a fallen inquisitor rises while an ally holds
  a.sim.god = false; a.sim.p.inv = 0; a.sim.p.hp = 1; a.sim.hurt(50, null, 'x'); h.run([a, b], 3);
  assert.equal(a.sim.downs, 1); assert.ok(a.sim.p.hp > 0); a.sim.god = true;
  h.status('closed'); assert.equal(b.lost, 1); assert.equal(b.sim.net, null);
  h.run([b], 4); assert.ok(b.sim.live().length > 0 || b.sim.cleared > 0);
});

test('stale and excessive hits are ignored; an empty field resets', () => {
  const w = R.initial(3); R.presence(w, [{ seatId: 1, online: true }]);
  let st = encodeState({ scene: N.purge, x: 0, z: 0 }, 0, 0, 0, []);
  R.reduce(w, st, null, { seatId: 1, now: 1000 });
  const put = (wave, q, now) => { const n = { ...st, w: wave, n: st.n + q.length, q }; R.reduce(w, n, st, { seatId: 1, now }); st = n; };
  const hp = w.hp[0];
  put(2, [[0, 50]], 1000); assert.equal(w.hp[0], hp);
  put(1, [[0, 10]], 1000); assert.equal(w.hp[0], hp - 10);
  put(1, w.hp.slice(0, 4).map((_, i) => [i, 400]), 1100);
  assert.ok(w.next > 0); R.tick(w, w.next + 1); assert.equal(w.wave, 2);
  const n = { ...st, s: 9 }; R.reduce(w, n, st, { seatId: 1, now: 9000 });
  R.tick(w, 9000); assert.ok(R.tick(w, 40000)); assert.equal(w.wave, 0);
});

test('a failed join retries and leaving stops it', async () => {
  const l = new Link({ me: () => ({ scene: 1, x: 0, z: 0 }) });
  l.attach(); assert.equal(l.status, 'connecting');
  l.setClient({ playerId: 'x', onStatus() {}, joinLive: async () => { throw { code: 'busy' }; } });
  await new Promise(r => setTimeout(r, 5)); assert.equal(l.status, 'retrying');
  l.leave(); assert.equal(l.status, 'off');
});

test('registry validates scores and saves', () => {
  const r = eisenhorn();
  for (const b of [R.BOARD, R.PURGE_BOARD]) { assert.ok(r.boards[b]({ score: 100, stats: {} })); assert.ok(!r.boards[b]({ score: -1, stats: {} })); assert.ok(!r.boards[b]({ score: 1, stats: { a: 1 } })); }
  assert.ok(r.slots.auto[1](encode(fresh()))); assert.ok(!r.slots.auto[1]({ ...encode(fresh()), m: 'zz' }));
  assert.equal(r.liveModes[R.MODE].shared.tick(null, 0), false);
});
