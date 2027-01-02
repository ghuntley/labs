import test from 'node:test';
import assert from 'node:assert/strict';
import { dbz, newCore } from './helpers.mjs';
import { setup, addEncounter } from '../../games/freeflow/engine/js/content.js';
import { CTRL, ST, BTN } from '../../games/freeflow/engine/js/consts.js';
import { NET, POSE, HIT, FOE, CUE, F, duel, coop, validState, validEvent, seatRef, waveSize, FOES_PER_EVENT, CUES_PER_EVENT } from '../../games/freeflow/js/referee.js';
import { Session, liveEncounter, rosterOf, waveRoster } from '../../games/freeflow/js/session.js';

const pose = (o = {}) => POSE.pack({ who: 0, x: 1, y: 2, z: 3, mv: -1, hp: 1, ...o });
const hits = (...l) => l.map(h => HIT.pack({ mv: 0, force: 10, dir: 0, ...h })).join('');
const seats = (...ids) => ids.map(seatId => ({ seatId, online: true }));

test('wire records round-trip and fit the 256 byte limit', () => {
  const p = POSE.unpack(pose({ who: 2, x: -123.45, y: 250.5, z: 0.01, yaw: 1.2, st: 12, mv: 300, sn: 77, fl: 21, to: 999, pitch: 0.5, dur: 1.5, t: 0.4, hp: 0.5 }));
  assert.ok(Math.abs(p.x + 123.45) < 0.01 && Math.abs(p.y - 250.5) < 0.01 && Math.abs(p.yaw - 1.2) < 0.01 && Math.abs(p.pitch - 0.5) < 0.05);
  assert.deepEqual([p.who, p.st, p.mv, p.sn, p.fl, p.to], [2, 12, 300, 77, 21, 999]);
  assert.equal(POSE.unpack(pose()).mv, -1);
  const s = { r: 1e9, b: 1e9, p: pose(), h: hits(...Array(NET.maxHits).fill({ to: 4000, amt: 4000 })) };
  assert.ok(validState(s, null) && JSON.stringify(s).length <= 256);
  for (const [k, S, n] of [['f', FOE, FOES_PER_EVENT], ['c', CUE, CUES_PER_EVENT]]) {
    const e = { n: 1e9, r: 1e9, k, d: S.pack({}).repeat(n) };
    assert.ok(validEvent(e, null) && JSON.stringify(e).length <= 256, `${k} ${JSON.stringify(e).length}`);
    assert.ok(!validEvent(e, e), 'event counter must advance');
  }
});

test('malformed packets are refused', () => {
  const ok = { r: 1, b: 1, p: pose(), h: '' };
  assert.ok(validState(ok));
  for (const bad of [null, [], { ...ok, x: 1 }, { ...ok, r: -1 }, { ...ok, b: 1.5 }, { ...ok, p: 'abc' }, { ...ok, p: ok.p.slice(1) + '!' }, { ...ok, h: 'A' }, { ...ok, h: hits(...Array(11).fill({})) }]) assert.ok(!validState(bad));
  assert.ok(!validState(ok, { ...ok, b: 2 }));
  assert.ok(!validEvent({ n: 1, r: 1, k: 'z', d: 'A' }));
  assert.ok(!validEvent({ n: 1, r: 1, k: 'c', d: '' }));
});

test('duel referee runs rounds, budgets damage and crowns a winner', () => {
  let w = duel.initial(1), t = 1000, b = 0;
  duel.presence(w, seats(1), t);
  w = duel.reduce(w, { r: 0, b: 0, p: pose(), h: '' }, null, { seatId: 1, now: t });
  assert.equal(w.phase, 'wait');
  duel.presence(w, seats(1, 2), t);
  w = duel.reduce(w, { r: 0, b: 0, p: pose(), h: '' }, null, { seatId: 2, now: t });
  assert.equal(w.phase, 'ready');
  const strike = (amt, n = 1) => (w = duel.reduce(w, { r: w.round, b: ++b, p: pose(), h: hits(...Array(n).fill({ to: seatRef(2), amt })) }, null, { seatId: 1, now: t }));
  strike(100); assert.equal(w.seats[2].hp, NET.hp, 'no damage before the bell');
  for (let round = 0; round < 2; round++) {
    t = w.until; assert.ok(duel.tick(w, t)); assert.equal(w.phase, 'fight');
    strike(4000, 10); assert.equal(w.seats[2].hp, NET.hp - NET.duelBurst, 'burst is capped');
    const before = w.seats[2].hp; b--; strike(50); assert.equal(w.seats[2].hp, before, 'replayed batch ignored');
    w = duel.reduce(w, { r: w.round - 1, b: ++b, p: pose(), h: hits({ to: seatRef(2), amt: 50 }) }, null, { seatId: 1, now: t + 5000 });
    assert.equal(w.seats[2].hp, before, 'stale round ignored');
    for (let i = 0; i < 10 && w.phase === 'fight'; i++) { t += 3000; strike(300); }
    assert.equal(w.winner, 1);
    if (round === 0) { assert.equal(w.phase, 'over'); t = w.until; duel.tick(w, t); assert.equal(w.seats[2].hp, NET.hp); }
  }
  assert.equal(w.phase, 'done'); assert.equal(w.seats[1].matches, 1);
  t = w.until; duel.tick(w, t); assert.equal(w.phase, 'ready'); assert.equal(w.seats[1].wins, 0);
  t = w.until; duel.tick(w, t); t = w.until; duel.tick(w, t);
  assert.equal(w.phase, 'over'); assert.equal(w.winner, 0, 'timeout on equal health is a draw');
  duel.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: false }], t);
  assert.equal(w.phase, 'wait');
});

test('co-op referee shares foe health, advances waves and re-elects a leader', () => {
  let w = coop.initial(5), t = 0, b = 0;
  coop.presence(w, seats(1, 2));
  const send = (seatId, h = '', fl = 0) => (w = coop.reduce(w, { r: w.round, b: ++b, p: pose({ fl }), h }, null, { seatId, now: t }));
  send(1); send(2);
  assert.equal(w.lead, 1); assert.equal(w.foes.length, waveSize(0, 1));
  send(2, hits({ to: 0, amt: 600 }, { to: 99, amt: 100 })); send(1, hits({ to: 0, amt: 600 }));
  assert.equal(w.foes[0], 0); assert.equal(w.seats[1].kos, 1); assert.equal(w.seats[2].dealt, 600);
  send(2, hits(...w.foes.map((_, to) => ({ to, amt: 1000 }))));
  assert.equal(w.phase, 'break');
  t = w.until; coop.tick(w, t); assert.equal(w.wave, 1); assert.equal(w.foes.length, waveSize(1, 2));
  coop.presence(w, seats(2)); assert.equal(w.lead, 2);
  send(2, '', F.down); assert.ok(coop.tick(w, t)); assert.equal(w.phase, 'wipe');
  t = w.until; coop.tick(w, t); assert.equal(w.wave, 0); assert.equal(w.seats[2].down, 0);
  assert.deepEqual(waveRoster(dbz, dbz.pack.live, 9, 3, 8), waveRoster(dbz, dbz.pack.live, 9, 3, 8));
  assert.ok(dbz.fighters[waveRoster(dbz, dbz.pack.live, 9, 3, 8)[0]].boss);
});

// ---------- sessions against an in-memory hub ----------
function client(kind, hero, ctrl = CTRL.auto, seed = 1) {
  const core = newCore(), id = 'live-' + kind;
  addEncounter(dbz, id, liveEncounter(dbz, kind));
  const g = setup(core, dbz, id, { ctrl, seed, player: hero });
  const log = [];
  const s = new Session({ core, content: dbz, arena: g.arena, kind, me: g.heroes[0], hero, seed, on: (type, d) => log.push(type) });
  return { core, s, log, me: g.heroes[0] };
}
function hub(rules) {
  const H = { w: rules.initial(42), t: 10000, members: new Map(), next: 1, bytes: 0 };
  const presence = () => rules.presence(H.w, [...H.members.keys()].map(seatId => ({ seatId, online: true })), H.t);
  H.join = c => {
    const id = H.next++, m = { c, id, seq: 0, state: null, last: null, sent: 0 }; H.members.set(id, m); presence();
    c.s.now = H.t;
    c.s.attach({
      send: st => { assert.ok(validState(st, m.state)); assert.ok(JSON.stringify(st).length <= 256); m.state = st; m.seq++; m.sent++; H.w = rules.reduce(H.w, st, null, { seatId: id, now: H.t }); },
      emit: e => { assert.ok(validEvent(e, m.last)); assert.ok(JSON.stringify(e).length <= 256); m.last = e; m.sent++; for (const o of H.members.values()) if (o !== m) o.c.s.remote(e, id); },
    }, id);
    return m;
  };
  H.leave = m => { H.members.delete(m.id); presence(); };
  H.push = () => { const v = JSON.parse(JSON.stringify({ serverMs: H.t, shared: H.w, members: [...H.members.values()].map(m => ({ seatId: m.id, name: 'Guest-' + m.id, online: true, seq: m.seq, state: m.state })) })); for (const m of H.members.values()) m.c.s.view(v); };
  return H;
}
function run(list, sec, H, until) {
  for (let i = 0; i < sec * 60; i++) {
    if (H) { H.t += 1000 / 60; rules(H); }
    for (const c of list) {
      c.s.step(1 / 60); c.core.step(1);
      for (const e of c.core.events()) c.s.event(e);
      c.clock = H ? H.t : (c.clock ?? 0) + 1000 / 60;
      c.s.pump(1 / 60, c.clock);
    }
    if (H && i % 6 === 0) H.push();
    if (until && i % 30 === 0 && until()) return true;
  }
  return false;
}
const rules = H => (H.w.kind === 'duel' ? duel : coop).tick(H.w, H.t);

test('a lone duelist spars with a bot that keeps coming back', () => {
  const [a] = rosterOf(dbz), c = client('duel', a);
  assert.ok(c.s.bot >= 0);
  run([c], 20);
  assert.ok(c.core.fighters[c.me].dmg_dealt > 0 || c.core.fighters[c.me].hits_taken > 0);
  c.core.cmd('ko', c.s.bot, c.me, 0, 0, 1, 20); run([c], 4);
  assert.ok(c.s.bot >= 0 && c.core.fighters[c.s.bot].hp > 0);
});

test('two duelists fight through the referee', () => {
  const [a, b] = rosterOf(dbz), A = client('duel', a, CTRL.auto, 1), B = client('duel', b, CTRL.auto, 2), H = hub(duel);
  const ma = H.join(A); run([A], 1, H);
  assert.ok(A.s.bot >= 0, 'bot stays while waiting');
  const mb = H.join(B); run([A, B], 1, H);
  assert.equal(A.s.bot, -1); assert.equal(A.s.phase, 'ready'); assert.equal(A.core.fighters[A.me].state, ST.held);
  assert.ok(run([A, B], 100, H, () => A.log.includes('over') || A.log.includes('done')));
  assert.ok(H.w.n > 5, 'hits were landed');
  assert.ok(A.core.fighters[A.me].hits_taken + B.core.fighters[B.me].hits_taken > 3, 'reactions reached the victims');
  const loser = H.w.winner === ma.id ? B : A;
  if (H.w.seats[loser === A ? ma.id : mb.id].hp === 0) { run([A, B], 0.3, H); assert.equal(loser.core.fighters[loser.me].state, ST.dead); }
  assert.ok(ma.sent / ((H.t - 10000) / 1000) < 18, 'within the message budget');
  H.leave(mb); run([A], 0.5, H);
  assert.equal(A.s.peers.size, 0); assert.ok(A.s.bot >= 0); assert.notEqual(A.core.fighters[A.me].state, ST.dead);
  A.s.detach(); assert.ok(A.s.bot >= 0);
});

test('offline co-op clears waves', () => {
  const c = client('coop', rosterOf(dbz)[0]);
  assert.equal(c.s.foes.length, waveSize(0, 1));
  assert.ok(run([c], 90, null, () => c.s.stats.waves >= 1));
});

test('co-op followers see, hit and inherit the leader\'s foes', () => {
  const [a, b] = rosterOf(dbz), A = client('coop', a, CTRL.player, 3), B = client('coop', b, CTRL.auto, 4), H = hub(coop);
  const ma = H.join(A); run([A], 0.5, H); const mb = H.join(B);
  A.core.cmd('protect', A.me, 0, 0.5, 0); A.core.cmd('scale', A.me, 0, 1, 0.2);
  run([A, B], 2, H);
  assert.ok(A.s.leading && !B.s.leading);
  assert.equal(B.s.foes.filter(f => f.i >= 0).length, H.w.foes.length, 'every foe is mirrored');
  assert.ok(run([A, B], 60, H, () => H.w.seats[mb.id].dealt > 1500), 'follower damage counts');
  assert.ok(ma.sent / ((H.t - 10000) / 1000) < 18);
  H.leave(ma); run([B], 0.5, H);
  assert.ok(B.s.leading);
  for (const f of B.s.foes) if (f && !f.dead) assert.notEqual(B.core.fighters[f.i].ctrl, CTRL.remote);
  B.s.detach(); assert.ok(B.s.leading && !B.s.online);
});

test('co-op followers grapple, daze and knock down the leader\'s foes', () => {
  const [a, b] = rosterOf(dbz), A = client('coop', a, CTRL.player, 3), B = client('coop', b, CTRL.player, 4), H = hub(coop);
  H.join(A); run([A], 0.5, H); const mb = H.join(B);
  run([A, B], 2, H);
  for (const c of [A, B]) c.core.cmd('invuln', c.me, 0, 60);
  for (const f of A.s.foes) A.core.cmd('aiDelay', f.i, 0, 60);
  const me = B.core.fighters[B.me];
  // Stand a foe in front of the follower on the leader's screen.
  const stage = k => {
    const i = A.s.foes[k].i, x = me.x, z = me.z + 2;
    A.s.foes.forEach((f, j) => { if (j !== k && !f.dead) { A.core.cmd('ctrl', f.i, CTRL.dummy); A.core.cmd('place', f.i, 0, 30 + j * 2, A.core.height(30 + j * 2, 30), 30, 0); } });
    A.core.cmd('ctrl', i, CTRL.crowd); A.core.cmd('place', i, 0, x, A.core.height(x, z), z, Math.PI); A.core.cmd('aiDelay', i, 0, 60);
    run([A, B], 1.2, H);
    return [A.core.fighters[i], B.core.fighters[B.s.foes[k].i]];
  };
  const press = (btn, o, sec) => { B.core.input(B.me, { aim: o.i, pressed: btn }); run([A, B], 1 / 60, H); B.core.input(B.me, { aim: o.i }); run([A, B], sec, H); };

  let [lead, seen] = stage(0);
  press(BTN.heavy, seen, 0.8);
  assert.equal(seen.dazed, 1, 'the follower sees the daze'); assert.equal(lead.dazed, 1, 'the leader applies it');
  for (let i = 0; i < 4; i++) press(BTN.strike, seen, 0.28);
  assert.ok(me.beat >= 3, `beatdown under way (${me.beat})`); assert.equal(lead.dazed, 1);
  run([A, B], 4, H);

  [lead, seen] = stage(1);
  B.core.cmd('combo', B.me, 0, 20);
  press(BTN.special, seen, 0.7);
  assert.equal(me.pair, 1); assert.equal(seen.pair, 2); assert.equal(seen.state, ST.victim);
  assert.equal(lead.state, ST.hitstun, 'the leader holds the victim still');
  run([A, B], 3, H);
  assert.equal(H.w.foes[1], 0, 'the takedown counts'); assert.ok(H.w.seats[mb.id].dealt > 500);

  // A knockdown dealt by the leader plays as one on the follower's screen.
  [lead, seen] = stage(2);
  const kick = dbz.names.move.indexOf('sideKick');
  A.core.scratch(kick, 1, 2); A.core.cmd('damage', A.me, lead.i, 1, 0, 0, 1);
  let tossed = false;
  for (let i = 0; i < 60 && !tossed; i++) { run([A, B], 1 / 60, H); tossed = seen.toss >= 0; }
  assert.ok(tossed, 'mirrored knockdown');
});
