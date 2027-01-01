import test from 'node:test';
import assert from 'node:assert/strict';
import { Kitchen, DIRS, WORK } from '../../games/overcooked-duo/core/sim.js';
import { T, FEEL } from '../../games/overcooked-duo/core/tuning.js';
import { LEVELS } from '../../games/overcooked-duo/core/levels.js';
import { INGS, ING, PARTS, PART, DISHES, DISH } from '../../games/overcooked-duo/core/menu.js';
import { attach, detach, drive, suggest } from '../../games/overcooked-duo/core/ai.js';
import { blank, validRecord, bank, totalStars, unlocked, nextLevel } from '../../games/overcooked-duo/core/records.js';

const lv = key => LEVELS.findIndex(l => l.key === key);
const make = (key = 'garage', o = {}) => new Kitchen({ level: lv(key), seed: 11, countdown: 0, ...o });
const run = (K, sec, dt = 1 / 60) => { for (let i = 0; i < Math.round(sec / dt); i++) K.step(dt); };
const crate = (K, g) => K.crates.find(t => t.ing === ING[g]);
const mask = d => DISHES[DISH[d]].mask;
// Stand a chef beside a tile, facing it.
function stand(K, c, t) {
  for (const [dx, dz] of DIRS) {
    const n = K.at(t.x + dx, t.z + dz);
    if (n?.k === 'floor') { Object.assign(c, { x: n.x + 0.5 - dx * 0.15, z: n.z + 0.5 - dz * 0.15, fx: -dx, fz: -dz, vx: 0, vz: 0 }); K.retarget(c); return c; }
  }
  throw new Error('unreachable');
}
const hold = (K, c, k, o) => (c.held = K.make(k, o));

test('every kitchen is well formed and can cook its whole menu', () => {
  for (const [i, L] of LEVELS.entries()) {
    assert.equal(new Set(L.map.map(r => r.length)).size, 1, `${L.key} rows`);
    const K = new Kitchen({ level: i });
    assert.ok(K.spawns[0] && K.spawns[1], L.key);
    assert.ok(K.serves.length && K.rets.length === 1 && K.sinks.length && K.racks.length && K.bins.length, L.key);
    assert.ok(K.plates >= 3, `${L.key} plates`);
    assert.ok([...K.items.values()].some(it => it.k === 'ext'));
    for (const t of K.solidList) {
      const open = DIRS.some(([dx, dz]) => ['floor', 'walk', 'ice'].includes(K.at(t.x + dx, t.z + dz)?.k));
      if (t.ch !== '#' && t.k !== 'wall') assert.ok(open, `${L.key}: ${t.k} at ${t.x},${t.z} is unreachable`);
    }
    for (const d of K.menu) for (const p of DISHES[d].parts) {
      const P = PARTS[p];
      assert.ok(K.crates.some(t => t.ing === P.ing), `${L.key} has ${P.key}`);
      if (P.ware >= 0) assert.ok(K.stoves.some(t => t.ware === P.ware), `${L.key} cooks ${P.key}`);
      if (INGS[P.ing].chop) assert.ok(K.boards.length);
    }
    for (const f of K.feeds) assert.equal(f.tile.k, 'belt');
    for (const [ax, az, bx, bz] of L.portals ?? []) { assert.equal(K.at(ax, az).k, 'portal'); assert.equal(K.at(bx, bz).link, K.at(ax, az).i); }
    for (const t of K.tiles) if (t.k === 'gate') assert.ok(K.gates[t.gate].rows.includes(t.z));
    assert.ok(L.stars[0] < L.stars[1] && L.stars[1] < L.stars[2]);
    assert.ok(K.tiles.length <= 256);
  }
});

test('grab, chop, plate and serve a salad', () => {
  const K = make(), c = K.chefs[0];
  assert.ok(K.grab(c, crate(K, 'lettuce').i));
  const plateT = K.tiles.find(t => t.item?.k === 'plate');
  assert.equal(K.grab(c, plateT.i), false, 'raw lettuce must be chopped');
  const b = K.boards[0];
  stand(K, c, b);
  assert.ok(K.press(c, 'grab'));
  assert.ok(K.press(c, 'use')); K.release(c, 'use');
  assert.equal(c.work, WORK.CHOP);
  run(K, T.chopSec + 0.1);
  assert.equal(b.item.c, 1); assert.equal(c.work, 0); assert.equal(c.stats.chopped, 1);
  K.grab(c, b.i); assert.ok(K.grab(c, plateT.i)); assert.equal(c.held, null);
  K.grab(c, plateT.i);
  assert.ok(K.grab(c, K.serves[0].i));
  assert.equal(K.stats.served, 1); assert.equal(K.score, 20 + T.tipMax); assert.equal(K.combo, 1);
  assert.equal(K.plateCount(), K.plates);
});

test('soup needs three of a kind, then cooks, warns, burns and is put out', () => {
  const K = make(), c = K.chefs[0], s = K.stoves[0];
  const add = () => { hold(K, c, 'ing', { g: ING.onion, c: 1 }); return K.grab(c, s.i); };
  add(); add(); run(K, 20, 1 / 20);
  assert.ok(s.item.ck <= T.partialCookCap, 'a part-filled pot never finishes');
  add();
  assert.equal(add(), false); K.kill(c.held); c.held = null;
  run(K, PARTS[PART.onionSoup].sec + 0.2, 1 / 20);
  assert.ok(K.cooked(s.item));
  run(K, T.burnSec * T.warnAt + 0.2, 1 / 20);
  assert.ok(K.events.some(e => e.type === 'warn'));
  run(K, T.burnSec, 1 / 20);
  assert.ok(s.fire > 0 && s.item.bn);
  assert.equal(K.intent(c, s), null);
  assert.ok(K.solidList.filter(t => t.fire > 0).length > 1, 'fire spreads');
  const ext = K.tiles.find(t => t.item?.k === 'ext');
  assert.equal(ext.fire, 0);
  K.grab(c, ext.i);
  for (let n = 0; n < 20; n++) {
    const f = K.solidList.find(t => t.fire > 0); if (!f) break;
    const near = K.tiles.find(t => t.k === 'floor' && Math.hypot(t.x - f.x, t.z - f.z) < 1.5);
    Object.assign(c, { x: near.x + 0.5, z: near.z + 0.5 }); K.face(c, f);
    K.press(c, 'use'); run(K, T.douseSec + 0.2, 1 / 30); K.release(c, 'use');
  }
  assert.ok(!K.solidList.some(t => t.fire > 0));
  K.grab(c, ext.i); K.grab(c, s.i);
  assert.ok(K.grab(c, K.bins[0].i)); assert.equal(c.held.n, 0); assert.equal(c.held.bn, 0);
});

test('relaxed kitchens never burn', () => {
  const K = make('garage', { relax: true }), w = K.stoves[0].item;
  Object.assign(w, { g: ING.onion, n: 3, ck: 0.9 });
  run(K, 40, 1 / 20);
  assert.ok(K.cooked(w)); assert.equal(K.stats.fires, 0);
});

test('plates only take combinations on the menu, in either direction', () => {
  const K = make('factory'), c = K.chefs[0];
  const t = K.tiles.find(t => t.k === 'counter' && !t.item);
  t.item = K.make('plate', { m: PARTS[PART.cheese].bit });
  hold(K, c, 'ing', { g: ING.lettuce, c: 1 });
  assert.equal(K.intent(c, t), null, 'no cheesy salad burger');
  c.held = K.make('ing', { g: ING.bun });
  assert.ok(K.grab(c, t.i));
  const pan = K.stoves[0]; Object.assign(pan.item, { g: ING.meat, n: 1, ck: 1.1 });
  K.grab(c, pan.i); assert.ok(K.grab(c, t.i), 'pour from a held pan');
  assert.equal(t.item.m, mask('burger2')); assert.equal(c.held.n, 0);
});

test('dirty plates come back and are washed', () => {
  const K = make(), c = K.chefs[0];
  const pt = K.tiles.find(t => t.item?.k === 'plate');
  K.grab(c, pt.i); c.held.m = mask('salad'); K.grab(c, K.serves[0].i);
  run(K, T.plateReturnSec + 0.1, 1 / 20);
  assert.equal(K.rets[0].item.k, 'dirty');
  K.grab(c, K.rets[0].i);
  const sink = K.sinks[0]; stand(K, c, sink);
  assert.ok(K.grab(c, sink.i)); assert.equal(sink.n, 1);
  assert.ok(K.press(c, 'use'));
  run(K, T.washSec + 0.1);
  assert.equal(sink.n, 0); assert.equal(K.racks[0].n, 1); assert.equal(K.plateCount(), K.plates);
  assert.ok(K.grab(c, K.racks[0].i)); assert.equal(c.held.k, 'plate');
});

test('combos grow in order and reset out of order or on expiry', () => {
  const K = make(), c = K.chefs[0];
  K.orders = []; for (const d of ['salad', 'salad2', 'onionSoup', 'salad', 'salad2']) K.addOrder(DISH[d]);
  const serve = d => { hold(K, c, 'plate', { m: mask(d) }); assert.ok(K.grab(c, K.serves[0].i)); };
  serve('salad'); serve('salad2'); assert.equal(K.combo, 2);
  serve('salad'); assert.equal(K.combo, 1);
  const before = K.score; K.orders[0].t = 0.01; run(K, 0.05);
  assert.equal(K.combo, 0); assert.equal(K.score, before - T.failPenalty); assert.equal(K.stats.failed, 1);
  assert.ok(K.orders[0].t > 10, 'expired orders stay on the rail');
  hold(K, c, 'plate', { m: PARTS[PART.tomato].bit });
  assert.equal(K.grab(c, K.serves[0].i), false);
});

test('a dish both chefs touched earns the teamwork tip', () => {
  const K = make(), [a, b] = K.chefs;
  const pt = K.tiles.find(t => t.item?.k === 'plate');
  hold(K, a, 'ing', { g: ING.lettuce, c: 1 }); K.grab(a, pt.i);
  K.grab(b, pt.i); K.grab(b, K.serves[0].i);
  assert.equal(K.stats.assists, 1); assert.equal(K.score, 20 + 8 + T.assistTip);
});

test('thrown food is caught, lands in pots, or drops to the floor', () => {
  const K = make('office'), [a, b] = K.chefs;
  Object.assign(a, { x: 3.5, z: 3.5, fx: 1, fz: 0 }); Object.assign(b, { x: 7.5, z: 3.7 });
  hold(K, a, 'ing', { g: ING.rice });
  assert.ok(K.press(a, 'use')); run(K, 0.8);
  assert.equal(b.held?.g, ING.rice, 'assist bends the throw to the partner');
  // into a pot
  const pot = K.stoves[0];
  Object.assign(b, { x: pot.x + 0.5, z: 3.5, fx: 0, fz: -1 });
  K.press(b, 'use'); run(K, 0.8);
  assert.equal(pot.item.n, 1);
  // onto the floor and back up
  Object.assign(a, { x: 1.5, z: 6.5, fx: 1, fz: 0 }); a.throwCd = 0;
  hold(K, a, 'ing', { g: ING.fish });
  K.throwIt(a, { fx: 1, fz: 0, range: 2 }); run(K, 0.6);
  assert.equal(K.loose.length, 1);
  a.x = K.loose[0].x - 0.4; run(K, 0.05);
  assert.ok(K.press(a, 'grab')); assert.equal(a.held.g, ING.fish);
});

test('movement: quick start, quicker stop, same distance at any step rate', () => {
  const dist = hz => { const K = make(), c = K.chefs[0]; Object.assign(c, { x: 2, z: 2.5 }); c.ix = 1; run(K, 1, 1 / hz); return c.x - 2; };
  const d30 = dist(30), d60 = dist(60), d144 = dist(144);
  assert.ok(Math.abs(d30 - d144) < 0.15 && Math.abs(d60 - d144) < 0.1, `${d30} ${d60} ${d144}`);
  const K = make(), c = K.chefs[0]; Object.assign(c, { x: 2, z: 2.5 }); c.ix = 1;
  run(K, T.accelSec + 0.02); assert.ok(Math.abs(c.vx - T.runSpeed) < 1e-6);
  c.ix = 0; run(K, T.stopSec + 0.02); assert.equal(c.vx, 0);
  c.ix = -1; run(K, 3); assert.ok(c.x >= 1 + T.bodyRadius - 1e-6, 'counters are solid');
});

test('dash covers ground, respects cooldown and buffers an early press', () => {
  const K = make(), c = K.chefs[0]; Object.assign(c, { x: 1.5, z: 2.5, fx: 1, fz: 0 });
  assert.ok(K.press(c, 'dash')); run(K, T.dashSec);
  assert.ok(c.x - 1.5 > T.dashSpeed * T.dashSec * 0.8);
  assert.equal(K.press(c, 'dash'), false); assert.equal(c.buf, null, 'far too early is refused');
  run(K, T.dashCooldownSec - T.dashSec - T.inputBufferSec + 0.05);
  Object.assign(c, { x: 1.5 });
  K.press(c, 'dash'); assert.equal(c.buf, 'dash');
  run(K, T.inputBufferSec); assert.equal(c.stats.dashes, 2);
  // cleared by pause
  run(K, T.dashCooldownSec - T.inputBufferSec); K.press(c, 'dash'); K.clearInput(c); run(K, 0.4);
  assert.equal(c.stats.dashes, 2);
});

test('input buffer: a grab pressed just before arriving still lands', () => {
  const K = make(), c = K.chefs[0], t = crate(K, 'onion');
  Object.assign(c, { x: t.x + 0.5, z: 2.3, fx: 0, fz: -1, ix: 0, iz: -1, vz: -T.runSpeed });
  K.chefs[1].x = 9;
  assert.equal(K.press(c, 'grab'), false);
  run(K, 0.25); assert.equal(c.held?.g, ING.onion);
  // too early
  const K2 = make(), d = K2.chefs[0];
  Object.assign(d, { x: t.x + 0.5, z: 3.6, fx: 0, fz: -1, iz: -1, vz: -T.runSpeed });
  K2.press(d, 'grab'); run(K2, 0.6); assert.equal(d.held, null);
  assert.ok(K2.events.some(e => e.type === 'nope'));
});

test('a press just before GO counts, and nothing works after time is up', () => {
  const K = make('garage', { countdown: 0.1 }), c = K.chefs[0];
  stand(K, c, crate(K, 'lettuce'));
  K.press(c, 'grab'); run(K, 0.2); assert.ok(c.held);
  const K2 = make('garage', { countdown: 1 }), d = K2.chefs[0];
  stand(K2, d, crate(K2, 'lettuce')); K2.press(d, 'grab'); run(K2, 1.2); assert.equal(d.held, null);
  K.finish(); assert.equal(K.press(c, 'dash'), false);
});

test('walking away cancels chopping and keeps progress; hold mode stops on release', () => {
  const K = make(), c = K.chefs[0], b = K.boards[0];
  b.item = K.make('ing', { g: ING.tomato }); stand(K, c, b);
  K.press(c, 'use'); K.release(c, 'use'); run(K, 0.6);
  c.iz = 1; run(K, 0.1); c.iz = 0;
  assert.equal(c.work, 0); assert.ok(b.item.p > 0.3 && !b.item.c);
  stand(K, c, b); c.holdMode = true;
  K.press(c, 'use'); run(K, 0.2); assert.equal(c.work, WORK.CHOP);
  K.release(c, 'use'); run(K, 0.05); assert.equal(c.work, 0);
});

test('targeting prefers the useful tile', () => {
  const K = make(), c = K.chefs[0];
  // Between a plate and an empty counter, angled toward the empty one.
  const pt = K.at(0, 3); assert.equal(pt.item.k, 'plate');
  Object.assign(c, { x: 1.35, z: 4.02, fx: -1, fz: 0.05 });
  assert.equal(K.findTarget(c), pt.i);
  FEEL.intentBias = false;
  try { assert.equal(K.findTarget(c), K.at(0, 4).i); } finally { FEEL.intentBias = true; }
});

test('hazards: taxis bonk, gates drop, portals carry, belts feed', () => {
  let K = make('street'), c = K.chefs[0];
  K.lanes.forEach(l => { l.t = 99; });
  Object.assign(c, { x: 6.5, z: 4 }); hold(K, c, 'ing', { g: ING.tomato });
  K.cars.push({ id: 1, x: 6.5, z: -3, dir: 1, warn: T.carWarnSec, v: 0 });
  run(K, T.carWarnSec - 0.05); assert.equal(c.stun, 0);
  run(K, 1); assert.ok(c.stun > 0); assert.equal(c.held, null); assert.equal(K.loose.length, 1);
  assert.ok(c.x < 6);

  K = make('barge'); c = K.chefs[0];
  const g = K.gates[0], gt = K.tiles.find(t => t.gate === 0);
  K.t = g.on - g.at - 0.1; K.updateGates(0);
  Object.assign(c, { x: gt.x + 1, z: gt.z + 0.5 }); hold(K, c, 'plate');
  const plates = K.plateCount();
  run(K, 0.1 + T.edgeGraceSec - 0.05); assert.equal(c.fall, 0, 'grace period');
  run(K, 0.2); assert.ok(c.fall > 0); assert.equal(K.plateCount(), plates);
  run(K, T.respawnSec + 0.1); assert.ok(c.fall <= 0); assert.equal(K.tileAt(c.x, c.z), K.spawns[0]);

  K = make('mars'); c = K.chefs[0];
  const p = K.tiles.find(t => t.k === 'portal');
  Object.assign(c, { x: p.x + 0.5, z: p.z + 0.5 }); run(K, 2);
  assert.equal(K.tileAt(c.x, c.z).i, p.link, 'no ping-pong');

  K = make('factory'); run(K, 6, 1 / 30);
  assert.ok(K.belts.filter(b => b.item).length >= 2);
});

test('two autopilot chefs earn stars in every kitchen without losing plates', () => {
  for (const [i, L] of LEVELS.entries()) {
    const K = new Kitchen({ level: i, seed: 99 + i, countdown: 0 });
    K.chefs.forEach(c => attach(K, c, 1));
    while (!K.over) { for (const c of K.chefs) drive(K, c, 1 / 30); K.step(1 / 30); K.events.length = 0; }
    assert.ok(K.rating() >= 2, `${L.key}: ${K.score}`);
    assert.equal(K.plateCount(), K.plates, L.key);
    assert.ok(K.items.size < T.maxItems);
  }
});

test('the autopilot puts out fires and hands control back cleanly', () => {
  for (const [i, L] of LEVELS.entries()) {
    const K = new Kitchen({ level: i, seed: 5, countdown: 0 }), b = K.chefs[1];
    const w = K.stoves[K.stoves.length - 1].item;
    const P = K.menu.flatMap(d => DISHES[d].parts).map(p => PARTS[p]).find(p => p.ware === w.w);
    Object.assign(w, { g: P.ing, n: P.n, ck: 1.999 });
    attach(K, b, 1);
    for (let n = 0; n < 30 * 15; n++) { drive(K, b, 1 / 30); K.step(1 / 30); }
    assert.equal(K.stats.fires, 1, L.key);
    assert.ok(!K.solidList.some(t => t.fire > 0), L.key);
    detach(K, b); assert.equal(b.ai, null); assert.equal(b.ctrl, 'human'); assert.equal(b.pace, 1);
  }
});

test('hints suggest a sensible first step and change nothing', () => {
  const K = make(), c = K.chefs[0];
  const s = suggest(K, c);
  assert.equal(s.act, 'grab'); assert.ok(s.tile); assert.equal(c.ai, undefined);
  hold(K, c, 'plate', { m: mask('salad') });
  assert.equal(suggest(K, c).tile.k, 'serve');
});

test('the simulation is deterministic', () => {
  const play = () => { const K = make('mars', { len: 40 }); K.chefs.forEach(c => attach(K, c, 2)); while (!K.over) { K.chefs.forEach(c => drive(K, c, 1 / 30)); K.step(1 / 30); } return [K.score, K.chefs[0].x, K.items.size]; };
  assert.deepEqual(play(), play());
});

test('records are closed, bounded and only grow', () => {
  const r = blank(); assert.ok(validRecord(r));
  const n = bank(r, { level: 0, score: 300, stars: 2, served: 5 });
  assert.ok(validRecord(n)); assert.equal(totalStars(n), 2); assert.ok(unlocked(n, 1) && !unlocked(n, 2)); assert.equal(nextLevel(n), 1);
  const m = bank(n, { level: 0, score: 100, stars: 1, live: true });
  assert.equal(m.best[0], 300); assert.equal(m.stars[0], 2); assert.equal(m.live, 100);
  for (const bad of [null, [], {}, { ...r, x: 1 }, { ...r, best: [1] }, { ...r, stars: r.stars.map(() => 4) }, { ...r, shifts: -1 }, { ...r, served: 1.5 }]) assert.equal(validRecord(bad), false);
});
