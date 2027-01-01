import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, LIVE, OP, EV, packHit, validPacket, hub } from '../../games/ask-the-ai/js/room.js';
import { Seat } from '../../games/ask-the-ai/js/press.js';
import { Pilot } from '../../games/ask-the-ai/js/pilot.js';
import { blank, validRecord, bank, withEnding, CLIPS, LIMITS, starOf, bits, describe } from '../../games/ask-the-ai/js/records.js';
import { Duel } from '../../games/ask-the-ai/js/duel.js';

const adv = (r, s) => { for (let i = 0; i < Math.round(s * 20); i++) r.step(0.05); };
function room(n = 2, o = {}) {
  const r = new Room(11, { fill: 0, ...o });
  for (let i = 1; i <= n; i++) r.join(i);
  adv(r, LIVE.countSec + 0.1); r.scrumAt = r.tapeAt = 1e9;
  return r;
}
const S = (r, i) => r.seats.get(i);
const seen = (r, ev) => r.evs.some(e => e[1] === ev);

test('packets are closed, bounded and move forward', () => {
  const ok = { k: 0, l: 0, n: 1, q: [[OP.HIT, packHit(3, 2, 40)]] };
  assert.ok(validPacket(ok, null)); assert.ok(validPacket(ok, ok));
  const max = { k: 1e6, l: 7, n: 1e8, q: Array(6).fill([OP.RESCUE, 1e9]) };
  assert.ok(validPacket(max)); assert.ok(JSON.stringify(max).length <= 256);
  for (const bad of [null, [], {}, { ...ok, x: 1 }, { ...ok, l: 8 }, { ...ok, n: -1 }, { ...ok, q: [[9, 0]] }, { ...ok, q: [[OP.HIT, 5000]] },
    { ...ok, q: [[OP.SCRUM, 4]] }, { ...ok, q: [[1, 1.5]] }, { ...ok, n: 9, q: Array(7).fill([2, 0]) }, { ...ok, n: 0 }, { ...ok, q: 'x' }, { k: 0, l: 0, n: 0, z: [] }])
    assert.equal(validPacket(bad, null), false, JSON.stringify(bad));
  assert.equal(validPacket({ ...ok, n: 0, q: [] }, ok), false);
});

test('stand-ins fill empty chairs and leave when people arrive', () => {
  const r = new Room(1);
  r.join(1); assert.equal(r.seats.size, LIVE.fill);
  r.join(2); r.join(3); r.join(4); assert.equal(r.seats.size, 4); assert.equal(r.humans, 4);
  assert.equal(new Set([...r.seats.values()].map(s => s.slot)).size, 4);
  r.leave(2); r.leave(3); r.leave(4); assert.equal(r.seats.size, LIVE.fill);
  r.leave(1); assert.equal(r.seats.size, 0);
});

test('commands apply once, only for the current round, within rate limits', () => {
  const r = room(), hp = r.hp;
  const p = { k: r.n, l: 2, n: 1, q: [[OP.HIT, packHit(0, 1, 10)]] };
  r.input(1, p); r.input(1, p);
  assert.equal(r.hp, hp - 10); assert.equal(S(r, 1).look, 2);
  r.input(1, { ...p, k: r.n + 1, n: 2 }); assert.equal(r.hp, hp - 10);
  for (let i = 0; i < 50; i++) r.cmd(S(r, 2), OP.HIT, packHit(0, 1, 40));
  assert.ok(S(r, 2).dmg <= LIVE.dpsBank + 1e-6);
});

test('a gotcha opens one follow-up for a colleague', () => {
  const r = room();
  r.cmd(S(r, 1), OP.HIT, packHit(0, 2, 10)); assert.equal(r.open.by, 1);
  r.cmd(S(r, 1), OP.HIT, packHit(0, 1, 10)); assert.ok(!seen(r, EV.FOLLOW));
  r.cmd(S(r, 2), OP.HIT, packHit(0, 1, 10)); assert.ok(seen(r, EV.FOLLOW));
  assert.equal(S(r, 2).dmg, 15); assert.equal(S(r, 1).helps, 1); assert.equal(r.open, null);
  r.cmd(S(r, 1), OP.HIT, packHit(0, 2, 10)); adv(r, LIVE.followSec + 0.2); assert.equal(r.open, null);
});

test('filibusters break together or heal Frank', () => {
  let r = room(); r.startScrum(); adv(r, LIVE.scrumTellSec + 0.1);
  const hp = r.hp;
  r.cmd(S(r, 1), OP.HIT, packHit(0, 1, 10)); assert.equal(r.hp, hp);
  r.scrum.segs.forEach((k, i) => { r.cmd(S(r, 1 + i % 2), OP.SCRUM, k); adv(r, 0.35); });
  assert.equal(r.scrum, null); assert.ok(seen(r, EV.SCRUMWIN)); assert.ok(r.hp < hp);
  assert.equal(S(r, 1).helps, 1); assert.equal(S(r, 2).helps, 1);
  r = room(); r.hp = r.max / 2; r.startScrum(); adv(r, LIVE.scrumTellSec + LIVE.scrumSec + 0.2);
  assert.ok(seen(r, EV.SCRUMFAIL)); assert.ok(r.hp > r.max / 2);
});

test('rate limits: colleagues free you at once, you free yourself later', () => {
  const r = room(); r.throwTape();
  const [stuck, free] = S(r, 1).tape > 0 ? [S(r, 1), S(r, 2)] : [S(r, 2), S(r, 1)];
  const hp = r.hp; r.cmd(stuck, OP.HIT, packHit(0, 1, 10)); assert.equal(r.hp, hp);
  r.cmd(stuck, OP.RESCUE, stuck.id); assert.ok(stuck.tape > 0);
  r.cmd(free, OP.RESCUE, stuck.id); assert.equal(stuck.tape, 0); assert.equal(free.pts, LIVE.rescuePts);
  r.throwTape(); const s2 = [...r.seats.values()].find(s => s.tape > 0);
  adv(r, LIVE.tapeSelfSec); r.cmd(s2, OP.RESCUE, s2.id); assert.equal(s2.tape, 0);
  r.throwTape(); adv(r, LIVE.tapeSec + 0.1); assert.ok([...r.seats.values()].every(s => s.tape === 0));
});

test('shared heat starts a frenzy; rounds end and roll over', () => {
  const r = room(); r.heat = r.heatFor(); adv(r, 0.1); assert.ok(r.frenzy > 0);
  adv(r, LIVE.frenzySec + 0.1); assert.equal(r.frenzy, 0); assert.equal(r.heat, 0);
  r.hp = 5; r.cmd(S(r, 2), OP.HIT, packHit(1, 1, 10));
  assert.equal(r.phase, 'done'); assert.ok(r.won); assert.equal(r.pinner, 2);
  const set = r.set; adv(r, LIVE.podiumSec + 0.1); assert.equal(r.phase, 'count'); assert.equal(r.set, (set + 1) % 5); assert.equal(S(r, 2).pts, 0);
  adv(r, LIVE.countSec + LIVE.roundSec + 30); assert.ok(r.n >= 1);
});

test('late joiners keep the same share of composure', () => {
  const r = room(1); adv(r, 12); r.hp = r.max / 2; r.join(2);
  assert.ok(Math.abs(r.hp / r.max - 0.5) < 0.01); assert.ok(S(r, 2).late);
});

test('a full conference through local seats stays bounded', () => {
  for (const n of [1, 4]) {
    const r = new Room(n * 7); const seats = [];
    for (let i = 1; i <= n; i++) r.join(i);
    for (let i = 1; i <= n; i++) { const s = new Seat(i, (op, a) => { assert.ok(validPacket({ k: r.n, l: 0, n: 1, q: [[op, a]] }), `${op} ${a}`); r.cmd(S(r, i), op, a); }); s.p = new Pilot(0.8, i); s.apply(r.snapshot()); seats.push(s); }
    let f = 0;
    while (r.phase !== 'done' && f < 60 * 200) {
      r.step(1 / 60); f++;
      for (const s of seats) {
        if (f % 6 === 0) s.apply(JSON.parse(JSON.stringify(r.snapshot())));
        const c = s.room.scrum;
        if (c && f % 30 === 0) { const j = c.segs.findIndex((x, j) => !c.by[j]); if (j >= 0) s.press(c.segs[j]); }
        else if (f % 45 === 0 && s.rescueTarget()) s.grab();
        else s.p.step(s.duel, 1 / 60);
        s.step(1 / 60); s.events.length = 0;
      }
    }
    assert.ok(r.won, `${n} reporters should win`);
    assert.ok(JSON.stringify(r.snapshot()).length < 2500);
    seats[0].apply(r.snapshot()); assert.ok(seats[0].duel.over);
  }
});

test('the hub idles with nobody watching and baselines late events', () => {
  const w = hub.initial(3); let now = 1000;
  hub.presence(w, [{ seatId: 1, online: true }], now);
  for (let i = 0; i < 100; i++) hub.tick(w, now += 100);
  assert.equal(w.ph, 1);
  hub.reduce(w, { k: w.n, l: 0, n: 1, q: [[OP.HIT, packHit(0, 1, 8)]] }, null, { seatId: 1, now });
  assert.equal(w.pl[0][9], 1);
  const late = new Seat(1, () => {}); late.apply(w); assert.ok(!late.events.some(e => e.type === 'room'));
  hub.presence(w, [{ seatId: 1, online: false }], now); const t = w.t;
  for (let i = 0; i < 20; i++) hub.tick(w, now += 100);
  assert.equal(w.t, t);
});

test('records are closed, bounded and accumulate', () => {
  assert.ok(validRecord(blank()));
  for (const bad of [null, [], {}, { ...blank(), x: 1 }, { ...blank(), cleared: 6 }, { ...blank(), best: -1 }, { ...blank(), best: 1.5 }]) assert.equal(validRecord(bad), false);
  assert.ok(validRecord({ ...LIMITS })); assert.equal(CLIPS.length, 16);
  const st = new Duel().stats;
  let r = bank(blank(), { won: true, round: 0, rank: 'A', st: { ...st, gotchas: 9, best: 16 }, total: 5000 });
  assert.equal(r.cleared, 1); assert.equal(starOf(r, 0), 3); assert.equal(r.best, 5000); assert.ok(bits(r.clips) >= 3);
  r = bank(r, { won: true, round: 0, rank: 'C', st, total: 100 }); assert.equal(starOf(r, 0), 3); assert.equal(r.best, 5000);
  r = bank(r, { won: true, round: 4, rank: 'S', st, show: true }); assert.equal(starOf(r, 4), 4); assert.ok(validRecord(r));
  r = withEnding(bank(r, { live: true, won: true, score: 900, st }), 3);
  assert.equal(r.live, 900); assert.equal(r.endings, 8); assert.match(describe(r), /1\/4 endings/);
});
