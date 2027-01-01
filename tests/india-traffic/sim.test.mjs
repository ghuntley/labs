import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, NO_INPUT, PERKS, freshSave } from '../../games/india-traffic/js/game.js';
import { T, QUALITY } from '../../games/india-traffic/js/tuning.js';
import { city, route, routeLength, onRoad, pushCircle, nearestEdge, BOUNDS } from '../../games/india-traffic/js/city.js';
import { makeVehicle, driveBody, overlap } from '../../games/india-traffic/js/physics.js';
import { VID, VEHICLES } from '../../games/india-traffic/js/vehicles.js';
import { starFor } from '../../games/india-traffic/js/police.js';
import { shapeStick, KEYMAP } from '../../games/india-traffic/js/input.js';
import { KITES, GARAGES, CHAI, PLACES } from '../../games/india-traffic/js/places.js';
import { encode, pushSnap, samplePeer } from '../../games/india-traffic/js/live.js';
import * as Rules from '../../games/india-traffic/js/rules.js';

const dt = T.stepSec;
const quiet = (o = {}) => new Game({ seed: 3, traffic: 0, peds: 0, crew: false, ...o });
const run = (g, sec, inp = {}, until) => {
  for (let i = 0; i < Math.round(sec / dt); i++) { g.step({ ...NO_INPUT, ...inp }, dt); if (until?.()) return (i + 1) * dt; }
  return until ? Infinity : sec;
};
const listen = (g) => { const seen = []; g.onEvent = (t, d) => seen.push({ t, ...d }); return seen; };
// An empty stretch of the seafront, heading north.
const open = (g, key = 'hatch') => { g.cows = []; g.exit(true); g.traffic.cars = []; g.teleport(-333, 200, Math.PI); const c = g.spawnCar(key, -333, 200, Math.PI); g.enter(c, true); return c; };

test('tuning values are sane and every quality level is complete', () => {
  for (const [k, v] of Object.entries(T)) if (k !== 'on') for (const n of [v].flat()) assert.ok(Number.isFinite(n) && n >= 0, k);
  for (const k of ['coyoteTimeMs', 'jumpBufferMs', 'actionBufferMs', 'hitStopLightMs']) assert.ok(T[k] > 0 && T[k] < 300);
  for (const q of Object.values(QUALITY)) assert.ok(q.traffic > 0 && q.dpr > 0 && q.label);
});

test('the road graph is connected and routes stay sensible', () => {
  for (const n of city.nodes) {
    assert.ok(n.edges.length >= 2);
    const L = routeLength(-330, -300, route(-330, -300, n.x + (n.chowk ? 19 : 0), n.z));
    assert.ok(Number.isFinite(L) && L < 2000);
  }
  for (const p of [...GARAGES, PLACES.home, PLACES.thana, PLACES.hospital]) assert.ok(onRoad(p.x, p.z), JSON.stringify(p));
  for (const p of [...KITES, ...CHAI]) assert.equal(pushCircle(p.x, p.z, 0.4), null, JSON.stringify(p));
  assert.equal(KITES.length, 20);
  assert.ok(city.ramps.length < 31);
});

test('the same seed replays the same city', () => {
  const snap = () => { const g = new Game({ seed: 9, traffic: 40, peds: 10 }); run(g, 3, { gas: 1 }); return g.traffic.cars.map((c) => [c.x, c.z]); };
  assert.deepEqual(snap(), snap());
});

test('traffic flows, mostly keeps left and never leaves the map', () => {
  const g = new Game({ seed: 4, traffic: 90, peds: 0, crew: false });
  g.teleport(60, 108, 0);
  run(g, 25);
  const cars = g.traffic.cars.filter((c) => c.mode === 'drive' || c.mode === 'turn');
  assert.ok(cars.length > 60);
  const moving = cars.filter((c) => c.v > 2).length;
  assert.ok(moving > cars.length * 0.5, `only ${moving}/${cars.length} moving`);
  const lanes = cars.filter((c) => c.mode === 'drive');
  assert.ok(lanes.filter((c) => c.lat > -0.5).length > lanes.length * 0.75);
  assert.ok(new Set(lanes.map((c) => Math.round(c.lat * 2))).size > 8, 'no fixed lanes');
  for (const c of cars) assert.ok(c.x > BOUNDS.x0 && c.x < BOUNDS.x1 && c.z > BOUNDS.z0 && c.z < BOUNDS.z1);
});

test('the horn moves the driver ahead out of the way', () => {
  const g = quiet(), me = open(g);
  const n = nearestEdge(-333, 185);
  const dir = -n.e.dz > 0 ? 1 : -1;
  const c = g.traffic.spawnOn(n.e, dir, dir > 0 ? n.s : n.e.len - n.s, VID.hatch, 3);
  c.wrong = false; c.pref = 3;
  g.traffic.reindex();
  const before = c.x;
  g.press('horn');
  assert.ok(c.yieldT > 0);
  run(g, 1.5);
  assert.ok(Math.abs(c.x - before) > 1.2, `moved ${c.x - before}`);
  assert.equal(g.stats.honks, 1);
  assert.ok(me);
});

test('every drivable vehicle accelerates, steers right and brakes', () => {
  for (const S of VEHICLES) {
    if (!S || S.noSteal) continue;
    const c = makeVehicle(S.id, -330, 0, 0);
    for (let i = 0; i < 180; i++) driveBody(c, { gas: 1 }, dt);
    assert.ok(c.v > S.top * 0.4 && c.v <= S.top + 0.01, S.key);
    for (let i = 0; i < 30; i++) driveBody(c, { gas: 1, steer: 1 }, dt);
    assert.ok(c.a < -0.2, `${S.key} turns right`);
    for (let i = 0; i < 400 && c.v > 0.5; i++) driveBody(c, { gas: -1 }, dt);
    assert.ok(c.v <= 0.5, S.key);
  }
});

test('boost is faster and drains; near misses refill it', () => {
  const g = quiet(), c = open(g);
  run(g, 2, { gas: 1, boost: true });
  assert.ok(g.boost < 0.5);
  const fast = c.v;
  const h = quiet(), d = open(h);
  run(h, 2, { gas: 1 });
  assert.ok(fast > d.v + 2);
  const seen = listen(h);
  const n = nearestEdge(-333, d.z - 30), dir = -n.e.dz > 0 ? 1 : -1;
  const o = h.traffic.spawnOn(n.e, dir, dir > 0 ? n.s : n.e.len - n.s, VID.cart, 3 + 2.2);
  o.cruise = o.v = 1;
  const b0 = h.boost;
  run(h, 4, { gas: 1 }, () => seen.some((e) => e.t === 'nearMiss'));
  assert.equal(h.stats.nearMiss, 1);
  assert.ok(h.boost > b0 && h.style.pts > 0);
  const cash = h.save.cash;
  run(h, T.comboWindowSec + 0.5);
  assert.ok(h.save.cash > cash && h.save.best > 0, 'style banks into rupees');
});

test('ramps launch and record stunt jumps', () => {
  const g = quiet(); g.cows = [];
  const r = city.ramps.find((q) => q.name === 'Server Farm Jump');
  g.teleport(r.x - r.fx * 40, r.z - r.fz * 40, r.a);
  const c = g.player.car; c.vx = r.fx * 22; c.vz = r.fz * 22;
  run(g, 6, { gas: 1 }, () => g.save.jumps);
  assert.equal(g.save.jumps, 1 << r.id);
});

test('getting out, running, jumping and getting back in', () => {
  const g = quiet(); open(g);
  g.press('enter');
  assert.equal(g.player.car, null);
  const t = run(g, 1, { y: 1, camYaw: Math.PI }, () => Math.hypot(g.player.vx, g.player.vz) > T.runMps * 0.95);
  assert.ok(t <= T.footAccelSec + 0.05, `reached speed in ${t}`);
  const stop = run(g, 1, {}, () => Math.hypot(g.player.vx, g.player.vz) < 0.1);
  assert.ok(stop <= T.footStopSec + 0.05);
  g.press('jump');
  let top = 0;
  const air = run(g, 2, { jump: true }, () => { top = Math.max(top, g.player.y); return g.player.ground && top > 0; });
  assert.ok(Math.abs(top - T.jumpHeightM) < 0.2, `apex ${top}`);
  assert.ok(air < 1);
  // a press just before landing is remembered
  g.press('jump'); run(g, 0.3, { jump: true });
  run(g, 2, { jump: true }, () => g.player.vy < 0 && g.player.y < 0.5);
  g.press('jump');
  run(g, 0.2, { jump: true });
  assert.equal(g.stats.jumps, 3);
  g.player.x = g.lastCar.x + 1.5; g.player.z = g.lastCar.z; run(g, 1);
  g.press('enter');
  assert.equal(g.player.car, g.lastCar);
});

test('brawling: combos land, rolls dodge, goons telegraph and take turns', () => {
  const g = quiet(); open(g); g.exit(true); g.traffic.cars = []; g.traffic.reindex();
  const p = g.player;
  const f = g.addFoe('goon', p.x, p.z - 2.5, { group: 'a' });
  const seen = listen(g);
  g.press('attack');
  const hit = run(g, 1, {}, () => f.hp < f.maxHp);
  assert.ok(hit <= T.swingActiveSec + 2 * dt, 'swings connect promptly');
  for (let i = 0; i < 3; i++) g.addFoe('goon', p.x + 3 - i * 3, p.z + 3, { group: 'a' });
  let most = 0;
  run(g, 4, {}, () => { most = Math.max(most, g.foes.filter((q) => q.state === 'windup').length); p.hp = 100; });
  assert.ok(most >= 1 && most <= T.meleeTokens);
  assert.ok(seen.some((e) => e.t === 'windup') && seen.some((e) => e.t === 'hurt'));
  p.mercy = 0; g.press('roll'); run(g, 0.05);
  const hp = p.hp; g.hurtPlayer(10, f);
  assert.equal(p.hp, hp, 'untouchable mid-roll');
});

test('heat escalates, police bust a parked suspect, and a garage clears it', () => {
  assert.deepEqual([0, 10, 30, 60, 100, 150, 999].map(starFor), [0, 1, 2, 3, 4, 5, 5]);
  const g = quiet();
  g.police.add(12, 'test');
  assert.equal(g.police.stars, 1);
  assert.ok(run(g, 40, {}, () => g.player.down) < 40);
  assert.equal(g.player.downKind, 'busted');
  run(g, 4);
  assert.equal(g.police.stars, 0);
  assert.ok(g.player.car && g.save.cash < 500);

  const h = quiet();
  h.police.set(2);
  h.teleport(GARAGES[0].x, GARAGES[0].z, 0);
  run(h, 0.1);
  assert.equal(h.police.stars, 0);
  assert.equal(h.save.cash, 300);
});

test('cows do not budge and object to being bumped', () => {
  const g = quiet(), c = open(g);
  const w = { ...new Game({ traffic: 0, peds: 0, crew: false }).cows[0], x: c.x, z: c.z - 25, hx: c.x, hz: c.z - 25, a: Math.PI / 2, t: 99, sit: 1, sitT: 1 };
  g.cows = [w];
  run(g, 4, { gas: 1 }, () => g.police.stars > 0);
  assert.equal(g.police.stars, 1);
  assert.ok(Math.abs(w.z - w.hz) < 0.5);
});

test('upgrades cost money once and kites pay once', () => {
  const g = quiet({ save: { ...freshSave(), cash: 2000 } });
  assert.equal(g.buy(1), false);
  assert.ok(g.buy(0)); assert.equal(g.buy(0), false);
  assert.equal(g.save.cash, 2000 - PERKS[0].cost);
  g.exit(true); g.teleport(KITES[0].x, KITES[0].z);
  run(g, 0.2);
  assert.equal(g.save.kites, 1);
  assert.equal(g.save.cash, 700);
});

test('input shaping', () => {
  assert.equal(shapeStick(0.05, 0.05).m, 0);
  assert.equal(shapeStick(1, 0).m, 1);
  for (const a of ['enter', 'use', 'horn', 'attack', 'roll', 'radio', 'map', 'pause', 'boost', 'hand']) assert.ok(Object.values(KEYMAP).includes(a), a);
  const a = makeVehicle(1, 0, 0, 0), b = makeVehicle(4, 1, 0, 0.3);
  assert.ok(overlap(a, b).pen > 0);
  b.x = 10; assert.equal(overlap(a, b), null);
});

// ------------------------------------------------------------ shared street, without sockets
function link(g, seat, w, clock) {
  const sent = { ops: [], msgs: [] };
  const net = { op: (o) => { sent.ops.push(o); Rules.act(w, seat, o, g.player.x, g.player.z, clock.now); }, msg: (k, a, to) => sent.msgs.push({ k, a, to }), now: () => clock.now };
  g.street.link(net, seat, w);
  return sent;
}
function peer(g, id, x, z, o = {}) {
  const q = { id, name: 'Friend', color: 0xff0000, snaps: [], ready: false, x, y: 0, z, a: 0, v: 0 };
  pushSnap(q, { p: [x * 100, z * 100, 0, 0, 0], v: 4, c: 0, h: 0, f: 0, r: 0, n: 0, o: [], ...o }, 0);
  g.peers.set(id, q);
  return q;
}

test('encoded poses always validate and peers interpolate', () => {
  const g = quiet();
  run(g, 2, { gas: 1, steer: 1 });
  assert.ok(Rules.validState(encode(g), null));
  g.exit(true); g.press('jump'); run(g, 0.1);
  assert.ok(Rules.validState(encode(g), null));
  g.player.x = NaN; g.player.y = 1e9;
  assert.ok(Rules.validState(encode(g), null));
  const q = peer(g, 2, 0, 0);
  pushSnap(q, { p: [1000, 0, 0, 0, 1000], v: 4, c: 0, h: 0, f: 0, r: 0 }, 100);
  samplePeer(q, 50);
  assert.equal(q.x, 5);
});

test('alone keeps the local crew; company switches to shared events', () => {
  const g = quiet({ crew: true }), clock = { now: 5e6 };
  const w = Rules.initial(1, 2);
  Rules.presence(w, [{ seatId: 1, online: true }], clock.now);
  const sent = link(g, 1, w, clock);
  run(g, 0.1);
  assert.ok(g.street.local && g.street.others().length === 3);
  g.press('horn');
  assert.equal(sent.msgs.length, 0);

  Rules.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], clock.now);
  Rules.reschedule(w, clock.now, 100, Rules.KIND.MANGO);
  peer(g, 2, 100, 100);
  g.street.feed(w);
  assert.equal(g.street.local, false);
  clock.now += 200; Rules.tick(w, clock.now); g.street.feed(w);
  const m = Rules.mangoAt(w, 0);
  g.teleport(m.x, m.z, 0); run(g, 0.1);
  assert.equal(w.taken[0], 1);
  g.hornCd = 0; g.press('horn');
  assert.equal(sent.msgs[0].k, Rules.MSG.HORN);

  // mid-event, losing company doesn't cancel it
  g.peers.clear(); run(g, 0.1);
  assert.equal(g.street.local, false);
  clock.now = w.end + 1; Rules.tick(w, clock.now);
  const cash = g.save.cash; g.street.feed(w); g.street.feed(w);
  assert.equal(g.save.cash, cash + Rules.payout(w, 1), 'paid exactly once');
  g.street.unlink();
  assert.ok(g.street.local);
});

test('ride along with a friend and draw off their heat', () => {
  const g = quiet({ save: { done: 1 } }), clock = { now: 5e6 };
  const w = Rules.initial(1, 2);
  Rules.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], clock.now);
  const q = peer(g, 2, g.player.x + 5, g.player.z, { h: 2 });
  const sent = link(g, 1, w, clock);
  run(g, 0.1);
  assert.equal(g.context().short, 'Decoy', 'decoy outranks the fare offer');
  g.press('use');
  assert.deepEqual(sent.msgs.at(-1), { k: Rules.MSG.DECOY, a: 0, to: 2 });
  assert.equal(g.police.stars, 2);
  g.street.onMsg(Rules.MSG.DECOY, 0, 1, 2);
  assert.equal(g.police.stars, 0);

  g.exit(true); g.traffic.cars = [];
  g.press('enter');
  assert.equal(g.player.ride, 2);
  q.x += 20; run(g, 0.05);
  assert.equal(g.player.x, q.x);
  assert.equal(encode(g).r, 2);
  g.street.unlink();
  assert.equal(g.player.ride, 0);
});

test('shouts reach the crew and the GPS can track an event', () => {
  const g = quiet({ crew: true }), seen = listen(g);
  g.street.shout(1);
  assert.equal(seen.filter((e) => e.t === 'shout').length, 2);
  assert.ok(g.street.toggleTrack());
  assert.ok(g.street.markers().some((m) => m.gps));
  assert.equal(g.street.toggleTrack(), false);
});

test('buffered actions expire, clear on pause and respect coyote time', () => {
  const g = quiet(); open(g); g.exit(true); g.traffic.cars = []; g.traffic.reindex();
  const p = g.player;
  // too early: the press is forgotten
  g.press('jump'); run(g, 0.1, { jump: true }); g.press('jump'); run(g, 1.2, { jump: true });
  assert.equal(g.stats.jumps, 1);
  // walking off a ledge leaves a short grace
  const ledge = (wait) => { Object.assign(p, { y: 3, ground: true }); g.step(NO_INPUT, dt); run(g, wait); const n = g.stats.jumps; g.press('jump'); g.step(NO_INPUT, dt); const ok = g.stats.jumps > n; run(g, 1.5); return ok; };
  assert.equal(ledge(0.05), true);
  assert.equal(ledge(0.25), false);
  g.press('attack'); g.step(NO_INPUT, dt);
  run(g, 0.15); g.press('attack'); g.clearInput(); run(g, 0.5);
  assert.equal(p.combo, 1, 'pause drops the queued swing');
  g.press('attack'); run(g, 0.15); g.press('attack'); run(g, 0.3);
  assert.equal(p.combo, 3, 'a queued swing follows through');
});
