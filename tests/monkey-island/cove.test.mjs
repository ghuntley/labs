import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as Cove from '../../games/monkey-island/js/cove.js';
import { CMD } from '../../games/monkey-island/js/cove.js';
import { COVE as C } from '../../games/monkey-island/js/tuning.js';
import { INSULTS } from '../../games/monkey-island/js/insults.js';
import { BotCrew, LiveCrew, EMOTES } from '../../games/monkey-island/js/crew.js';
import { seeded } from '../../games/monkey-island/js/duel.js';
import * as S from '../../games/monkey-island/js/state.js';

const rules = registry.get('monkey-island'), mode = rules.liveModes['cove-v1'];
const pose = (o = {}) => ({ r: 0, x: 400, y: 800, d: 1, a: 0, p: 0, g: 0, k: 0, n: 0, c: [0, 0, 0, 0], ...o });
const seats = (...ids) => ids.map(seatId => ({ seatId, online: true }));

function cove(...ids) {
  const w = mode.shared.initial(99), prev = {}, n = {};
  let now = 1000;
  mode.shared.presence(w, seats(...ids), now);
  return {
    w, get now() { return now; },
    send(id, cmd, x = 0, y = 0, z = 0, o = {}) {
      const s = pose({ ...o, n: (n[id] = (n[id] || 0) + 1), c: [CMD[cmd], x, y, z] });
      assert.ok(mode.validate(s, prev[id]));
      mode.shared.reduce(w, s, prev[id], { seatId: id, now }); prev[id] = s;
      return s;
    },
    wait(ms) { now += ms; return mode.shared.tick(w, now); },
    next(d) { now = d.until; mode.shared.tick(w, now); },
    duel(a, b) { this.send(a, 'invite', b); this.send(b, 'accept', a); return Cove.duelOf(w, a); },
  };
}

test('poses and emotes are closed, bounded and fit the wire', () => {
  assert.deepEqual(Cove.SORE, INSULTS.map(i => i.sore));
  assert.equal(C.deck, INSULTS.length); assert.equal(C.emotes, EMOTES.length);
  const max = { r: 5, x: 1600, y: 900, d: 1, a: 7, p: 20, g: 23, k: 2 ** 24 - 1, n: 1e9, c: [8, 1e9, 1e9, 1e9] };
  assert.ok(mode.validate(max)); assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256);
  for (const k of Object.keys(max)) {
    const { [k]: _, ...less } = max;
    assert.equal(mode.validate(less), false, k);
    for (const bad of [null, '1', 1.5, Infinity, max[k] + 1]) assert.equal(mode.validate({ ...max, [k]: bad }), false, k);
  }
  for (const bad of [null, [], {}, pose({ text: 'hi' }), pose({ c: [9, 0, 0, 0] }), pose({ c: [1, -1, 0, 0] }), pose({ c: [1] })]) assert.equal(mode.validate(bad), false);
  const a = pose({ n: 3, c: [1, 2, 0, 0] });
  assert.ok(mode.validate({ ...a, x: 5 }, a));
  assert.equal(mode.validate({ ...a, n: 2 }, a), false);
  assert.equal(mode.validate({ ...a, c: [1, 3, 0, 0] }, a), false);
  assert.ok(mode.validateEvent({ n: 1, e: 7 }));
  for (const bad of [{ n: 1, e: 8 }, { n: 0, e: 1 }, { n: 1, e: 'hello' }, { n: 1, e: 1, t: 'x' }, null]) assert.equal(mode.validateEvent(bad), false);
  assert.equal(mode.validateEvent({ n: 1, e: 1 }, { n: 1, e: 0 }), false);
});

test('saves and scores match the client schema', () => {
  const ok = { best: 5000, run: { ...S.pack(S.fresh()), f: [0xffffffff, 7] }, wins: 2 }, v = rules.slots.auto[1];
  assert.ok(v(ok) && v({ ...ok, run: null }) && S.validState(ok.run));
  for (const bad of [null, {}, { ...ok, best: 5001 }, { ...ok, x: 1 }, { ...ok, run: { ...ok.run, room: 6 } }, { ...ok, run: { ...ok.run, f: [1] } }, { ...ok, run: { ...ok.run, name: 'x' } }]) assert.equal(v(bad), false);
  const b = rules.boards['renown-v1'];
  assert.ok(b({ score: S.MAX_SCORE, stats: {} }));
  assert.equal(b({ score: S.MAX_SCORE + 1, stats: {} }), false); assert.equal(b({ score: 1, stats: { a: 1 } }), false);
});

test('a duel needs consent, alternates turns and ends at three', () => {
  const c = cove(1, 2, 3);
  c.send(2, 'accept', 1); assert.equal(c.w.duels.length, 0);
  c.send(1, 'invite', 1); assert.equal(c.w.invites.length, 0);
  c.send(1, 'invite', 2); c.send(2, 'decline', 1);
  assert.equal(c.w.feed.at(-1).kind, 'decline');
  c.send(1, 'invite', 2); c.wait(C.inviteMs - 1); assert.equal(c.w.invites.length, 1);
  c.wait(1); assert.equal(c.w.invites.length, 0);

  const d = c.duel(1, 2);
  c.send(3, 'invite', 1); assert.equal(c.w.invites.length, 0, 'busy pirates are left alone');
  c.next(d);
  let last = -1;
  while (d.phase !== 'done') {
    assert.equal(d.phase, 'attack'); assert.notEqual(d.att, last); last = d.att;
    const att = d.p[d.att], def = d.p[1 - d.att], sore = d.opts.find(i => Cove.SORE[i] === d.sore[1 - d.att]);
    assert.equal(new Set(d.opts).size, C.hand); assert.notEqual(sore, undefined);
    c.send(def, 'pick', d.id, d.turn, sore); c.send(3, 'pick', d.id, d.turn, sore); c.send(att, 'pick', d.id, d.turn + 1, sore);
    assert.equal(d.phase, 'attack');
    c.send(att, 'pick', d.id, d.turn, sore);
    assert.equal(d.until - c.now, C.soreAnswerMs);
    assert.ok(d.opts.includes(sore) && new Set(d.opts).size === C.choices);
    c.send(def, 'pick', d.id, d.turn, def === 1 ? sore : d.opts.find(i => i !== sore));
    if (def === 1) assert.ok(d.last.quick);
    if (d.phase === 'reveal') c.next(d);
  }
  assert.equal(d.p[d.win], 1); assert.deepEqual(d.s, [3, 0]);
  assert.equal(c.w.players[0].wins, 1); assert.equal(c.w.players[1].losses, 1);
  c.next(d); assert.equal(c.w.duels.length, 0);
});

test('idle duels play themselves out; leaving forfeits', () => {
  const c = cove(1, 2);
  let d = c.duel(1, 2);
  for (let i = 0; i < 40 && d.phase !== 'done'; i++) c.next(d);
  assert.equal(d.phase, 'done'); assert.equal(d.last.reply, -1);
  d = c.duel(1, 2);
  c.send(2, 'yield', d.id); assert.equal(d.why, 'yield'); assert.equal(d.p[d.win], 1);
  d = c.duel(1, 2);
  mode.shared.presence(c.w, seats(1), c.now);
  assert.equal(d.why, 'left'); assert.equal(c.w.players[0].wins, 1 + (c.w.players[0].losses ? 0 : 1));
});

test('bottles, thanks and deeds are rate limited and idempotent', () => {
  const c = cove(1, 2);
  c.send(1, 'bottle', 3); assert.equal(c.w.bottles.length, 0, 'only solved steps');
  const s = c.send(1, 'bottle', 3, 0, 0, { k: 0xff });
  mode.shared.reduce(c.w, s, s, { seatId: 1, now: c.now + 1e5 });
  c.send(1, 'bottle', 4, 0, 0, { k: 0xff }); assert.equal(c.w.bottles.length, 1);
  c.wait(C.bottleGapMs); c.send(1, 'bottle', 4, 0, 0, { k: 0xff }); assert.equal(c.w.bottles.length, 2);
  const id = c.w.bottles[0].id;
  c.send(1, 'thank', id); c.send(2, 'thank', id); c.send(2, 'thank', id);
  assert.equal(c.w.players[0].thanks, 1);
  c.send(1, 'deed', 2); c.send(1, 'deed', 2); c.send(1, 'deed', 8);
  assert.equal(c.w.feed.filter(f => f.kind === 'deed').length, 1);
});

test('random traffic keeps the world bounded', () => {
  const c = cove(1, 2, 3, 4, 5, 6, 7, 8), r = seeded(5), cmds = Object.keys(CMD), any = n => Math.floor(r() * n);
  for (let i = 0; i < 4000; i++) {
    const id = 1 + any(8), d = Cove.duelOf(c.w, id), cmd = cmds[any(cmds.length)];
    if (d && r() < 0.6 && d.opts.length) c.send(id, 'pick', d.id, d.turn, d.opts[any(d.opts.length)]);
    else c.send(id, cmd === 'yield' && r() < 0.9 ? 'none' : cmd, cmd === 'thank' ? c.w.bottles[0]?.id ?? 0 : cmd === 'yield' ? d?.id ?? 0 : any(10), 0, 0, { k: 0xffff });
    c.wait(any(1500));
    assert.ok(c.w.duels.length <= C.maxDuels && c.w.bottles.length <= C.maxBottles && c.w.feed.length <= C.feed && c.w.invites.length <= 8);
  }
  assert.ok(JSON.stringify(c.w).length < 8000);
});

test('offline rogues duel, thank and offer hints under the same rules', () => {
  let t = 0; const news = [];
  const b = new BotCrew(seeded(3), () => t).on({ news: f => news.push(f.kind) });
  const run = sec => { for (let i = 0; i < sec * 20; i++) { t += 50; b.update(0.05); } };
  b.report(pose({ g: 2, k: 3 }));
  b.send('invite', 2); run(1.5);
  const d = Cove.duelOf(b.world, b.me); assert.ok(d);
  for (let i = 0; i < 200 && d.phase !== 'done'; i++) {
    const mine = d.p[d.phase === 'attack' ? d.att : 1 - d.att] === b.me;
    if (mine && d.opts.length) b.send('pick', d.id, d.turn, d.phase === 'answer' ? d.jab : d.opts[0]);
    run(0.5);
  }
  assert.equal(d.phase, 'done');
  b.send('bottle', 1); run(40);
  assert.ok(news.includes('thank') && news.includes('bottle'));
  assert.ok(b.world.bottles.some(q => q.step === 2));
});

test('live client queues commands until acknowledged and ignores stale handshakes', async () => {
  const w = Cove.initial(1), sent = [], joins = [];
  Cove.presence(w, seats(1, 2), 0);
  let status;
  const client = { playerId: 'me', now: () => 0, onStatus(f) { status = f; return () => {}; },
    joinLive(m, o) { return new Promise(res => { const view = () => o.onView({ shared: structuredClone(w), members: [{ playerId: 'me', seatId: 1, online: true }, { playerId: 'you', seatId: 2, online: true, state: pose() }] });
      joins.push({ o, view, admit() { view(); res({ send: s => (sent.push(s), true), emit: () => true, leave() { joins.left = (joins.left || 0) + 1; o.onClose('left'); } }); } }); }); } };
  const flush = () => new Promise(r => setImmediate(r));
  const l = new LiveCrew(client);
  l.start(); l.stop(); l.start(); joins[0].admit(); await flush();
  assert.equal(joins.left, 1); assert.equal(l.online, false); assert.equal(joins.length, 2);
  joins[1].admit(); await flush();
  assert.ok(l.online); assert.equal(l.peers.size, 1);
  const { n, c, ...p } = pose(); l.report(p);
  l.send('invite', 2); l.send('deed', 1);
  assert.deepEqual(sent.at(-1).c, [CMD.invite, 2, 0, 0]);
  Cove.reduce(w, sent.at(-1), null, { seatId: 1, now: 0 }); joins[1].view();
  assert.deepEqual(sent.at(-1).c, [CMD.deed, 1, 0, 0]); assert.equal(sent.at(-1).n, 2);
  status('retrying'); assert.equal(l.online, false); assert.equal(l.peers.size, 0);
  joins[1].view(); assert.ok(l.online);
  joins[1].o.onClose('replaced'); l.start(); assert.equal(joins.length, 2);
});
