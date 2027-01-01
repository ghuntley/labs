import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as S from '../../games/bunker-crawl/js/sim.js';
import * as H from '../../games/bunker-crawl/js/hero.js';
import * as L from '../../games/bunker-crawl/js/loot.js';
import { createBot, drive } from '../../games/bunker-crawl/js/bot.js';
import { MODE, HP, MAX_BATCH, MAX_MOBS, Room, Crew, records, packLook, unpackLook, packHits, unpackHits, packMobs, unpackMobs } from '../../games/bunker-crawl/js/live.js';
import { resolveSkill } from '../../games/bunker-crawl/js/classes.js';
import { MAX_FOES, MAX_CHESTS } from '../../games/bunker-crawl/js/level.js';
import { T } from '../../games/bunker-crawl/js/tuning.js';
import { rng } from '../../games/bunker-crawl/js/util.js';

const rules = registry.get('bunker-crawl'), mode = rules.liveModes[MODE];

// In-memory stand-in for the hub, running the real reducer.
function hub() {
  const w = mode.shared.initial(1), seats = new Map(); let now = 1000, next = 1;
  const presence = () => mode.shared.presence(w, [...seats.values()].map(s => ({ seatId: s.seatId, online: s.online })), now);
  const view = () => structuredClone({ shared: w, members: [...seats.values()].map(({ seatId, online, seq, state }) => ({ seatId, online, seq, state })) });
  const push = () => { for (const s of seats.values()) if (s.online) { const v = view(); s.crew.view(v, v.members.find(m => m.seatId === s.seatId)); } };
  return {
    w, seats, push,
    join(hero, floor = 1, seed = 11) {
      const s = { seatId: next++, online: true, seq: 0, state: null, ev: null, out: null, moves: 0 };
      const link = {
        get online() { return s.online; }, clock: () => now,
        send: st => { if (!s.online) return false; s.out = st; return true; },
        emit: (k, r, d) => { const e = { n: (s.ev?.n ?? 0) + 1, k, r, d }; assert.ok(mode.validateEvent(e, s.ev) && JSON.stringify(e).length <= 256, JSON.stringify(e)); s.ev = e; for (const o of seats.values()) if (o !== s && o.online) o.crew.remote(e, s.seatId); return true; },
      };
      s.crew = new Crew(link, { move: (sd, f) => { s.moves++; return S.createGame(hero, { floor: f, seed: sd, coop: true }); } });
      s.crew.attach(S.createGame(hero, { floor, seed, coop: true }));
      seats.set(s.seatId, s); presence(); s.crew.joined();
      return s;
    },
    tick(n = 1) {
      for (let i = 0; i < n; i++) {
        now += 150;
        for (const s of seats.values()) { for (let k = 0; k < 9; k++) { s.bot && drive(s.bot, s.crew.g); S.step(s.crew.g); for (const e of s.crew.g.events.splice(0)) s.crew.local(e); } s.crew.update(0.15); }
        for (const s of seats.values()) if (s.out && s.online) {
          assert.ok(mode.validate(s.out, s.state), JSON.stringify(s.out)); assert.ok(JSON.stringify(s.out).length <= 256);
          mode.shared.reduce(w, s.out, s.state, { seatId: s.seatId, now }); s.state = s.out; s.seq++; s.out = null;
        }
        mode.shared.tick(w, now); push();
      }
    },
    drop(s) { s.online = false; s.out = null; presence(); s.crew.lost(); },
    back(s) { s.online = true; presence(); push(); },
    leave(s) { seats.delete(s.seatId); presence(); },
  };
}
const hero = (cls = 0, lv = 1) => Object.assign(H.createHero({ cls, seed: cls + 1 }), { lv });

test('wire encodings round-trip and fit the 256-byte budget', () => {
  const h = hero(4, 20); h.gear.weapon = L.makeItem(rng(1), 20, { r: 4, slot: 'weapon' }); h.gear.offhand = L.makeItem(rng(2), 20, { r: 1, slot: 'offhand' });
  const u = unpackLook(packLook(h));
  assert.deepEqual([u.cls, u.look, u.lv, u.gear.rarity, u.gear.weapon], [4, h.look, 20, 4, L.item(h.gear.weapon).look]);
  const hits = Array.from({ length: 40 }, (_, i) => [i + 20, 999]);
  assert.deepEqual(unpackHits(packHits(hits)), hits.slice(0, MAX_BATCH));
  const mobs = Array.from({ length: 60 }, (_, i) => ({ i, x: 103.5, z: 50.25 }));
  assert.equal(unpackMobs(packMobs(mobs)).length, MAX_MOBS);
  assert.deepEqual(unpackMobs(packMobs(mobs))[3], [3, 103.5, 50.25]);
  assert.ok(mode.validateEvent({ n: 1e9, k: 'm', r: 1e9, d: packMobs(mobs) }) && JSON.stringify({ n: 1e9, k: 'm', r: 1e9, d: packMobs(mobs) }).length <= 256);
  const max = { r: 1e9, p: [1100, 1100, 255, 100, 15, 1023], l: packLook(h), b: 1e9, d: packHits(hits), c: 2 ** MAX_CHESTS - 1, o: 2 ** 32 - 1, f: 99, n: MAX_FOES };
  assert.ok(mode.validate(max, null)); assert.ok(JSON.stringify(max).length <= 256, String(JSON.stringify(max).length));
  assert.equal(mode.max, T.coop.seats);
  for (const bad of [null, [], {}, { ...max, x: 1 }, { ...max, n: 61 }, { ...max, f: 0 }, { ...max, d: 'abc!' }, { ...max, d: 'AAAA' }, { ...max, d: 'A'.repeat(75) }, { ...max, l: '<script>' }, { ...max, p: [0, 0, 0, 101, 0, 0] }, { ...max, c: 4096 }]) assert.equal(mode.validate(bad, null), false);
  assert.equal(mode.validate({ ...max, b: 5 }, { ...max, b: 6 }), false);
  for (const bad of [null, { n: 1, k: 'x', r: 1, d: '' }, { n: 1, k: 'm', r: 1, d: 'a'.repeat(201) }, { n: 1, k: 'm', r: 1, d: ' ' }]) assert.equal(mode.validateEvent(bad, null), false);
  assert.equal(mode.validateEvent({ n: 3, k: 'e', r: 1, d: 'A' }, { n: 3 }), false);
});

test('the first survivor seeds the floor and others drop in beside them', () => {
  const W = hub(), a = W.join(hero(0, 5), 4, 1234);
  assert.equal(a.crew.g.allies.length, T.coop.fillTo - 1, 'AI fills in while alone');
  W.tick(2);
  assert.deepEqual([W.w.seed, W.w.floor, W.w.hp.length, W.w.lead], [1234, 4, a.crew.g.total, 1]);
  const far = a.crew.g.lv.exit; Object.assign(a.crew.g.p, { x: far.x, z: far.z }); W.tick(2);
  const b = W.join(hero(2, 30), 1, 99); W.tick(3);
  assert.equal(b.moves, 1); assert.equal(b.crew.g.seed, 1234); assert.equal(b.crew.g.floor, 4);
  assert.ok(Math.hypot(b.crew.g.p.x - far.x, b.crew.g.p.z - far.z) < 4);
  assert.equal(a.crew.humans, 1); assert.ok(a.crew.g.allies.every(x => x.remote));
  assert.ok(a.crew.g.net.authority && !b.crew.g.net.authority);
  assert.equal(b.crew.g.L, 30, 'each client scales foes to its own hero');
});

test('damage, kills and chests are shared exactly once', () => {
  const W = hub(), a = W.join(hero(0, 5)), b = W.join(hero(1, 25)); W.tick(3);
  const A = a.crew.g, B = b.crew.g, ea = A.roster[3], eb = B.roster[3];
  S.damageFoe(A, ea, ea.maxHp * 0.25, {});
  W.tick(4);
  assert.ok(Math.abs(W.w.hp[3] - 750) <= 1);
  assert.ok(Math.abs(eb.hp / eb.maxHp - 0.75) < 0.01 && Math.abs(ea.hp / ea.maxHp - 0.75) < 0.01);
  // Replaying the same batch changes nothing.
  const st = { ...a.state, b: W.w.crew[1].ack, d: packHits([[3, 500]]) };
  mode.shared.reduce(W.w, st, a.state, { seatId: 1, now: 5000 }); assert.ok(W.w.hp[3] >= 749);
  S.damageFoe(B, eb, eb.maxHp * 2, {}); W.tick(3);
  assert.ok(ea.dead); assert.equal(A.killed, 1); assert.equal(W.w.crew[2].kills, 1);
  S.openChest(A, A.chests[0]); W.tick(2); assert.ok(B.chests[0].open);
  // A late joiner sees the aftermath without rewards.
  const c = W.join(hero(3), 1, 5); W.tick(3);
  assert.ok(c.crew.g.roster[3].dead && c.crew.g.chests[0].open); assert.equal(c.crew.g.stats.kills, 0);
});

test('the crew descends together once the floor is clear', () => {
  const W = hub(), a = W.join(hero()), b = W.join(hero(1)); W.tick(3);
  a.crew.g.net.descend(); W.tick(2); assert.equal(W.w.liftAt, 0, 'lift stays shut'); a.crew.g.waiting = false;
  for (const e of a.crew.g.roster) S.damageFoe(a.crew.g, e, e.maxHp * 2, {});
  W.tick(8);
  assert.ok(W.w.open && a.crew.g.open && b.crew.g.open);
  a.crew.g.net.descend(); W.tick(3);
  assert.equal(W.w.floor, 1, 'waits for stragglers'); assert.ok(W.w.liftAt > 0);
  b.crew.g.net.descend(); W.tick(4);
  assert.equal(W.w.floor, 2);
  for (const s of [a, b]) { assert.equal(s.crew.g.floor, 2); assert.equal(s.crew.g.seed, W.w.seed); assert.equal(s.crew.g.hero.cleared, 1); assert.ok(s.crew.live); }
  assert.equal(W.w.hp.length, a.crew.g.total);
});

test('boss floors open only when the boss falls, and stragglers are carried along', () => {
  const W = hub(), a = W.join(hero(0, 6), 3), b = W.join(hero(1, 6), 3); W.tick(3);
  const g = a.crew.g;
  for (const e of g.roster.slice(1)) S.damageFoe(g, e, e.maxHp * 2, {});
  W.tick(8); assert.equal(W.w.open, false);
  S.damageFoe(g, g.roster[0], g.roster[0].maxHp * 2, {}); W.tick(3);
  assert.ok(W.w.open && b.crew.g.boss.dead);
  g.net.descend(); W.tick(60);
  assert.equal(b.crew.g.floor, 4);
});

test('losing the connection keeps play going and progress is reconciled', () => {
  const W = hub(), a = W.join(hero()), b = W.join(hero(1)); W.tick(3);
  W.drop(a); W.tick(2);
  assert.equal(W.w.lead, 2); assert.ok(b.crew.g.net.authority);
  assert.ok(!a.crew.live && a.crew.g.allies.length === 1 && !a.crew.g.allies[0].remote);
  const e = a.crew.g.roster[2]; S.damageFoe(a.crew.g, e, e.maxHp * 2, {});
  const f = b.crew.g.roster[4]; S.damageFoe(b.crew.g, f, f.maxHp * 2, {}); W.tick(3);
  W.back(a); W.tick(4);
  assert.equal(W.w.hp[2], 0); assert.ok(f.dead && b.crew.g.roster[2].dead && a.crew.g.roster[4].dead);
  W.leave(b); W.tick(2); assert.deepEqual(Object.keys(W.w.crew), ['1']);
});

test('rally, shared buffs, signals and revives cross the wire', () => {
  const W = hub(), a = W.join(hero(3)), b = W.join(hero(1)); W.tick(3);
  const A = a.crew.g, B = b.crew.g; B.p.hp = B.p.s.maxHp / 2;
  assert.ok(a.crew.rally()); assert.equal(a.crew.rally(), false);
  assert.ok(B.p.hp > B.p.s.maxHp * 0.7 && B.p.buffs.some(x => x.id === 'rally'));
  A.net.share(resolveSkill('b3', 1)); assert.ok(B.p.buffs.some(x => x.id === 'b3'));
  B.events.length = 0; W.tick(3); a.crew.emote(1); assert.ok(B.events.some(e => e.type === 'emote'));
  B.p.x = A.p.x + 1; B.p.z = A.p.z; B.p.sliverAt = B.t; S.hurtPlayer(B, 1e7, null, { heavy: true });
  W.tick(3); assert.ok([...a.crew.peers.values()][0].dead);
  W.tick(Math.ceil(T.death.reviveSec / 0.15) + 3); assert.ok(!B.p.dead);
});

test('a real two-bot fight stays valid and converges', () => {
  const W = hub(), a = W.join(hero(0, 3), 2), b = W.join(hero(4, 3), 2);
  a.bot = createBot(); b.bot = createBot(); a.crew.g.god = b.crew.g.god = true;
  W.tick(500);
  assert.ok(W.w.floor > 2 || W.w.hp.filter(v => v === 0).length > 5);
  a.bot = b.bot = null; W.tick(10);
  for (const s of [a, b]) s.crew.g.roster.forEach((e, i) => assert.equal(!!e.dead, W.w.hp[i] === 0));
});

test('damage reporting is rate limited per seat', () => {
  const w = mode.shared.initial(1); mode.shared.presence(w, [{ seatId: 1, online: true }]);
  const st = { r: 0, p: [0, 0, 0, 100, 0, 0], l: packLook(hero()), b: 0, d: '', c: 0, o: 5, f: 1, n: 60 };
  mode.shared.reduce(w, st, null, { seatId: 1, now: 0 });
  const all = k => packHits(Array.from({ length: 24 }, (_, i) => [(k * 24 + i) % 60, HP]));
  for (let k = 0; k < 3; k++) mode.shared.reduce(w, { ...st, r: 1, b: k + 1, d: all(k) }, st, { seatId: 1, now: 10 });
  mode.shared.reduce(w, { ...st, r: 1, b: 4, p: [0, 0, 0, 100, 2, 0] }, st, { seatId: 1, now: 10 });
  assert.ok(mode.shared.tick(w, 20));
  mode.shared.reduce(w, { ...st, r: 2, b: 5, o: w.seed, f: 2, d: all(0) }, st, { seatId: 1, now: 30 });
  assert.ok(w.hp[0] > HP - 200 && w.hp[20] === HP);
});

test('boards and the save slot agree with the client', () => {
  for (const b of Object.values(rules.boards)) { assert.ok(b({ score: 9_999_999, stats: {} })); for (const bad of [{ score: 0, stats: {} }, { score: 1e7, stats: {} }, { score: 5, stats: { a: 1 } }]) assert.equal(b(bad), false); }
  const h = hero(2, 50), R = rng(3); h.autoMods = true; H.autoBuild(h); h.quirks = [2, 9];
  for (const s of L.SLOTS) h.gear[s] = L.withField(L.withField(L.makeItem(R, 60, { slot: s.replace('2', ''), r: 3 }), 4, 10), 8, 400);
  for (let i = 0; i < 24; i++) h.bag.push(L.makeItem(R, 60));
  for (let i = 1; i <= 32; i++) h.gems[i] = 50;
  Object.assign(h, { owned: 4095, implants: [1, 5, 9], petLv: 9, petTraits: [1, 2, 3], brew: [2, 3, 4], seen: 12345, lore: 999 });
  const good = H.pack(h);
  for (const check of [rules.slots.auto[1], records.valid]) {
    assert.ok(check(good) && check(H.pack(hero())));
    for (const bad of [null, {}, { ...good, muted: true }, { ...good, w: [-5, 0, 0] }, { ...good, i: good.i + '|' + good.i.split('|')[0] }, { ...good, t: 'hello world' }, { ...good, k: '7' }]) assert.equal(check(bad), false);
  }
  assert.match(records.describe(good), /level 50 Pigeon Whisperer/);
});

test('leaving during the handshake releases the seat', async () => {
  let admit, left = 0;
  const client = { playerId: 'me', onStatus() {}, joinLive: (m, o) => new Promise(r => { admit = () => { o.onView({ members: [{ playerId: 'me', seatId: 1, online: true }] }); r({ leave: () => left++, send: () => true }); }; }) };
  const room = new Room(client, {});
  room.enter(); room.leave(); admit();
  await new Promise(r => setImmediate(r));
  assert.equal(left, 1); assert.equal(room.online, false); assert.equal(room.send({}), false);
});

test('any sequence of build and crafting choices leaves a save both sides accept', async () => {
  const { NODE_IDS, SKILL_IDS } = await import('../../games/bunker-crawl/js/classes.js');
  const { ATTRS } = await import('../../games/bunker-crawl/js/stats.js');
  const R = rng(2027);
  for (let cls = 0; cls < 6; cls++) {
    const h = hero(cls); h.autoMods = true;
    for (let i = 0; i < 400; i++) {
      const ref = R() < 0.5 ? R.pick(L.SLOTS) : R.int(0, 23), slot = R.pick(L.SLOTS).replace('2', '');
      switch (R.int(0, 21)) {
        case 0: H.gainXp(h, R.int(100, 6000)); break;
        case 1: H.earn(h, 'scrip', 90000); H.earn(h, 'scrap', 3000); H.earn(h, 'gilt', 200); break;
        case 2: H.addItem(h, L.makeItem(R, R.int(1, 99), { r: R.int(0, 5) })); break;
        case 3: H.equip(h, R.int(0, 23)); break;
        case 4: H.unequip(h, R.pick(L.SLOTS)); break;
        case 5: H.salvage(h, R.int(0, 23)); break;
        case 6: H.sell(h, R.int(0, 23)); break;
        case 7: for (let k = 0; k < 4; k++) H.upgrade(h, ref); break;
        case 8: H.reroll(h, ref, R.int(0, 5)); break;
        case 9: H.reforge(h, ref); break;
        case 10: H.addGem(h, R.int(1, 32), 4); break;
        case 11: H.socket(h, ref, R.int(0, 1), R() < 0.2 ? 0 : +R.pick(['0', ...Object.keys(h.gems)])); break;
        case 12: H.fuse(h, +R.pick(['1', ...Object.keys(h.gems)])); break;
        case 13: H.build(h, R.int(0, 7)); break;
        case 14: H.trainPet(h); H.togglePetTrait(h, R.int(0, 5)); break;
        case 15: H.implant(h, R.int(0, 11)); break;
        case 16: H.gamble(h, R, slot); break;
        case 17: H.autoBuild(h, R.int(0, 2)); break;
        case 18: H.forget(h, R.pick(Object.keys(h.talents))); break;
        case 19: H.learn(h, R.pick(NODE_IDS)); H.setMod(h, R.pick(SKILL_IDS), R.int(-1, 2)); H.equipSkill(h, R.pick(SKILL_IDS), R.int(0, 3)); break;
        case 20: H.spendAttr(h, R.pick(ATTRS), R.pick([-1, 1, 5])); break;
        case 21: if (R() < 0.1) H.respec(h); else H.salvageJunk(h, 2); break;
      }
      const d = H.pack(h);
      assert.ok(records.valid(d) && rules.slots.auto[1](d), JSON.stringify(d));
      assert.ok(JSON.stringify(d).length <= 3072);
      assert.ok(Number.isFinite(H.derive(h).dps));
    }
  }
});

test('every crewmate skill shows up as a harmless effect', async () => {
  const { SKILLS, SKILL_IDS } = await import('../../games/bunker-crawl/js/classes.js');
  const W = hub(), a = W.join(hero(1)), b = W.join(hero(0)); W.tick(3);
  const B = b.crew.g; B.minions.length = 0;
  const before = B.roster.map(f => f.hp);
  for (const id of SKILL_IDS) {
    const sk = SKILLS[id]; if (sk.basic) continue;
    B.events.length = 0; B.shots.length = 0; a.crew.evAt = -1e9;
    a.crew.local({ type: 'cast', id, kind: sk.kind, tx: B.p.x + 4, tz: B.p.z });
    const shots = B.shots.filter(s => s.cosmetic).length;
    for (let i = 0; i < 30; i++) S.step(B);
    const seen = B.events.filter(e => e.ally || e.type === 'buff');
    assert.ok(seen.length || shots, id);
    for (const e of seen) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.z), id);
  }
  assert.deepEqual(B.roster.map(f => f.hp), before);
});
