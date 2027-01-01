import test from 'node:test';
import assert from 'node:assert/strict';
import { getCity, HERO, BOUNDS, onRoad } from '../../games/skate-1997/js/city.js';
import { Game } from '../../games/skate-1997/js/game.js';
import { noInput } from '../../games/skate-1997/js/skater.js';
import { Autoplay } from '../../games/skate-1997/js/pilot.js';
import { getNav } from '../../games/skate-1997/js/nav.js';
import { MISSIONS, PHOTOS, SHOP, CAST } from '../../games/skate-1997/js/missions.js';
import { EDGES, NODES, route, routeLen, signalAt, CYCLE } from '../../games/skate-1997/js/roads.js';
import { Traffic, makeVehicle } from '../../games/skate-1997/js/traffic.js';
import { LOOKS } from '../../games/skate-1997/js/gfx/looks.js';
import { T } from '../../games/skate-1997/js/tuning.js';
import * as L from '../../games/skate-1997/js/rules.js';
import { rng } from '../../games/skate-1997/js/util.js';

const C = getCity(), W = C.world, nav = getNav(W);
const quiet = o => new Game({ seed: 3, bots: 0, traffic: 0, crowd: 0, events: false, ...o });
function play(g, sec, inp = {}, until) {
  const ev = [], I = Object.assign(noInput(), inp);
  for (let i = 0; i < sec * 30; i++) { g.update(1 / 30, I); const e = g.events.splice(0); ev.push(...e); if (until && e.some(until)) break; }
  return ev;
}

test('content counts match the save format', () => {
  assert.equal(C.tapes.length, L.N_TAPES); assert.equal(C.gaps.length, L.N_GAPS); assert.equal(MISSIONS.length, L.N_MISSIONS);
  assert.equal(PHOTOS.length, L.N_PHOTOS); assert.equal(SHOP.decks.length, L.N_DECKS); assert.equal(SHOP.looks.length, L.N_LOOKS); assert.equal(LOOKS.length, L.N_LOOKS);
});

test('the opening frame puts the skater where the footage had him', () => {
  // project the skater's mark back through the matched camera
  const c = HERO.cam, s = HERO.skater, d = s.x - c.x, lat = s.z - c.z;
  const px = (HERO.vx + lat / d * HERO.f) / HERO.W, py = (HERO.vy + c.y / d * HERO.f) / HERO.H;
  assert.ok(Math.abs(px - 0.47) < 0.03 && Math.abs(py - 0.92) < 0.03);
  assert.ok(C.parked.filter(p => p.hero).length === 2);
  const sg = HERO.sign; assert.equal(W.cast(c.x, c.y, c.z, sg.x - 1, sg.y, sg.z, 0, true, 0.5), 1, 'clear view of the arches');
});

test('story points, photo ops and event spots are reachable', () => {
  const reach = (x, z, what) => {
    assert.ok(!W.blocked(x, W.height(x, z) + 1, z, 0.3), what + ' is inside something');
    const p = nav.path(-60, 0, x, z, 60000), e = p[p.length - 1];
    assert.ok(e && Math.hypot(e[0] - x, e[1] - z) < 4, what + ' unreachable');
  };
  for (const m of MISSIONS) {
    reach(m.at.x, m.at.z, m.id); reach(m.start.x, m.start.z, m.id + ' start');
    for (const [who] of [...m.intro, ...m.outro]) assert.ok(CAST[who]);
    for (const s of m.steps) { if (s.t === 'goto') reach(s.x, s.z, s.text); if (s.gap) assert.ok(C.gaps.some(g => g.name === s.gap)); if (s.say) assert.ok(CAST[s.say[0]]); }
  }
  for (const f of PHOTOS) reach(f.x, f.z, f.name);
  for (const v of L.CAN_SPOTS) for (const [x, z] of v) assert.ok(W.height(x, z) - W.base(x, z) < 3.5);
  for (const s of L.SPRINTS) for (const [x, z] of s.gates) reach(x, z, s.name);
});

test('signature gaps can be cleared', () => {
  const E = Math.PI / 2, N = Math.PI;
  const runs = [['Bus Jump', -115, -58, 0, 9], ['Town Hall Fifteen', 70, 40, N, 9, s => s.z < 30.8], ['Skip Bin Clearance', -22, -49, E, 10], ['Roadworks Gap', -80, -92, E, 10], ['Cargo Clearance', 15, -124, E, 10], ['Half Pipe Huck', -150, 23, E, 10], ['Container Hop', -134, -113, E, 11, s => s.x > -106.8]];
  for (const [name, x, z, yaw, v, jump] of runs) {
    const g = quiet({ start: { x, z, yaw } }); const p = g.player; p.vx = Math.sin(yaw) * v; p.vz = Math.cos(yaw) * v;
    let got = false, j = false;
    for (let i = 0; i < 600 && !got; i++) { const I = noInput(); I.y = 1; if (jump && !j && jump(p)) { I.jumpP = j = true; } I.jump = j; g.update(T.stepSec, I); got = g.events.splice(0).some(e => e.type === 'gap' && e.gap.name === name); }
    assert.ok(got, name);
  }
});

test('road graph is connected and signals never cross', () => {
  for (const n of NODES) { assert.ok(n.edges.length >= 2); for (let t = 0; t < CYCLE; t += 0.5) assert.ok(signalAt(n, 'x', t) || signalAt(n, 'z', t) || !n.lights); }
  assert.ok(routeLen(route(-170, -92, 110, 164)) > 400);
  assert.ok(EDGES.every(e => e.rev.rev === e));
});

test('traffic keeps moving and stays on the roads', () => {
  const tr = new Traffic(W, rng(5), 20); tr.populate(0, 0); tr.hold = true;
  const start = tr.cars.map(c => [c.x, c.z]); let moved = 0;
  for (let i = 0; i < 60 * 60; i++) tr.update(1 / 60, null, null);
  tr.cars.forEach((c, i) => { assert.ok(onRoad(c.x, c.z, 1), `car off road at ${c.x},${c.z}`); if (Math.hypot(c.x - start[i][0], c.z - start[i][1]) > 20) moved++; });
  assert.ok(moved > tr.cars.length * 0.7);
});

for (const [i, m] of MISSIONS.entries()) test(`story ${i + 1} "${m.title}" can be completed`, () => {
  const g = new Game({ seed: 2, save: { done: i }, bots: 0, events: false });
  g.startMission(i); g.pilot = new Autoplay(g);
  const ev = play(g, 300, {}, e => e.type === 'passed' || e.type === 'failed');
  const end = ev.find(e => e.type === 'passed' || e.type === 'failed');
  assert.equal(end?.type, 'passed', end?.why || 'timed out at ' + g.mission?.step.text);
  assert.equal(g.save.done, i + 1); assert.ok(g.save.cash >= m.reward); assert.ok(L.validSave(g.save));
  assert.equal(g.heat.stars, 0);
});

test('failing a story explains why and eases the retry', () => {
  const g = quiet({ save: { done: 1 } }); g.startMission(1); const c0 = g.mission.clock; g.mission.clock = 0.05;
  const f = play(g, 0.5).find(e => e.type === 'failed'); assert.match(f.why, /cold/); assert.equal(g.mission, null);
  g.startMission(1); assert.ok(g.mission.clock > c0);
});

test('heat: standing near an officer gets you busted, hiding clears it', () => {
  const g = quiet({ save: { cash: 500 }, start: { x: -60, z: 0, yaw: 0 } });
  g.heat.set(1); const u = g.heat.spawnFoot('ranger', g.player); u.x = g.player.x + 1; u.z = g.player.z;
  const ev = play(g, 8, {}, e => e.type === 'respawn');
  assert.ok(ev.some(e => e.type === 'out' && e.kind === 'busted')); assert.ok(g.save.cash < 500); assert.equal(g.heat.stars, 0);

  const h = quiet({ start: { x: -60, z: 0, yaw: 0 } }); h.heat.set(2); play(h, 1);
  for (const q of h.heat.units) h.heat.drop(q); h.heat.grace = 0; h.heat.spawnT = 99;
  const out = play(h, 12, {}, e => e.type === 'escaped'); assert.ok(out.some(e => e.type === 'escaped'));
});

test('the first lunge of a chase misses', () => {
  const g = quiet({ start: { x: -80, z: 0, yaw: Math.PI / 2 } }); g.heat.set(1);
  const u = g.heat.spawnFoot('ranger', g.player); Object.assign(u, { x: g.player.x + 0.8, z: 0, state: 'lunge', t: 0, yaw: 0 }); g.heat.lunges = 1;
  const ev = play(g, 0.1); assert.ok(ev.some(e => e.type === 'dodge')); assert.notEqual(g.player.mode, 'bail');
});

test('traffic hits hurt, with mercy afterwards', () => {
  const g = quiet({ start: { x: -60, z: 0, yaw: 0 } });
  const c = makeVehicle('sedan', -64, 0, Math.PI / 2, { ai: 'none', speed: 12 }); g.traffic.cars.push(c);
  for (let i = 0; i < 40; i++) { c.x += 0.2; g.update(1 / 60, noInput()); }
  assert.ok(g.events.some(e => e.type === 'crash')); assert.ok(g.health < 100);
});

test('pickups, tapes, photos and the shop', () => {
  const g = quiet({ save: { cash: 160 } });
  const t = C.tapes.find(t => t.hint.includes('rotunda')); g.place(t.x, t.z, 0); play(g, 0.1);
  assert.ok(g.save.tapes >> t.id & 1);
  const can = g.cans[0]; g.player.fizz = 0; g.place(can.x, can.z, 0); play(g, 0.5); assert.ok(g.player.fizz > 20);
  g.place(PHOTOS[1].x, PHOTOS[1].z, 0); g.update(0.05, { ...noInput(), poseP: true }); assert.equal(g.save.photos, 2);
  assert.ok(g.buy('deck', 1)); assert.equal(g.save.deck, 1); assert.ok(g.player.perks.speed > 1);
  assert.ok(!g.buy('deck', 7)); assert.ok(!g.buy('deck', 6)); assert.ok(g.buy('look', 2));
  assert.ok(L.validSave(g.save));
});

test('a timed session ends once and ignores deck perks', () => {
  const g = quiet({ mode: 'session', sessionSec: 2, save: { decks: 3, deck: 1 } });
  assert.deepEqual(g.player.perks, {});
  g.player.addTrick('kickflip'); g.player.bank();
  const ev = play(g, 4); assert.equal(ev.filter(e => e.type === 'sessionEnd').length, 1); assert.equal(g.save.best, g.player.score);
});

test('local street events run with the computer crew and pay out', () => {
  const g = new Game({ seed: 4, events: true, firstEventMs: 100, traffic: 0, crowd: 0 });
  play(g, 0.5); assert.equal(g.ref.phase, 'gather'); g.ref.kind = 1; g.ref.venue = 0;
  assert.ok(g.joinEvent()); play(g, 13); assert.equal(g.ref.phase, 'play');
  g.player.addTrick('gap', 20000); g.player.bank(); play(g, 0.2);
  const r = play(g, 80, {}, e => e.type === 'event' && e.phase === 'result').find(e => e.phase === 'result');
  assert.ok(r.won && r.pay > 0); assert.equal(g.save.wins, 1);
});

test('random mashing never leaves the world or breaks state', () => {
  const g = new Game({ seed: 9 }), r = rng(1); let I = noInput();
  for (let i = 0; i < 30 * 60; i++) {
    if (i % 20 === 0) I = { ...noInput(), x: r.range(-1, 1), y: r.range(-0.3, 1), boost: r() < 0.3, grab: r() < 0.3 };
    g.update(1 / 30, { ...I, jumpP: r() < 0.03, flipP: r() < 0.03, actP: r() < 0.05, manualP: r() < 0.01, poseP: r() < 0.01 }); g.events.length = 0;
    const p = g.player; assert.ok(Number.isFinite(p.x + p.y + p.z) && p.x >= BOUNDS.x0 && p.x <= BOUNDS.x1 && p.z >= BOUNDS.z0 && p.z <= BOUNDS.z1);
  }
  assert.ok(L.validSave(g.save));
});
