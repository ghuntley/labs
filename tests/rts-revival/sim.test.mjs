import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, O_IDLE, O_ATTACK, O_HOLD, findSite, siteError } from '../../games/rts-revival/core/sim.js';
import { R, DT } from '../../games/rts-revival/core/rules.js';
import { UNITS, BUILDINGS, POWERS, COUNTER, DOCTRINES, D, FACTIONS, WORKER, GUARD, STRIKER, LANCER, SIEGE, CHAMPION, B_HQ, B_OUTPOST, B_BARRACKS, B_FOUNDRY, B_TOWER, B_WELL } from '../../games/rts-revival/core/data.js';
import { MAPS, getMap, N, DEEP, FLAT, LAND, tideInfo, tideAt } from '../../games/rts-revival/core/map.js';
import { Nav } from '../../games/rts-revival/core/nav.js';
import { Commander, LEVELS } from '../../games/rts-revival/core/ai.js';

const run = (sim, sec, fn) => { for (let i = 0; i < Math.round(sec / DT) && sim.winner < 0; i++) { fn?.(sim); sim.step(); sim.events.length = 0; } };
const army = (sim, side = 0) => sim.units.filter(u => u.side === side && u.role !== WORKER);
const slots = us => us.map(u => u.slot);
const rich = sim => { for (const s of sim.sides) { s.gold = 5000; s.aether = 300; } return sim; };
const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// An open field with no fog, for isolated fights.
function arena(f = [0, 0]) {
  const sim = new Sim({ seed: 3, factions: f, empty: true, steward: [0, 0], limit: 0 });
  sim.reveal = true; sim.updateFog(); sim.spires = [];
  sim.map = sim.nav.map = { ...sim.map, kind: new Uint8Array(N * N).fill(LAND) };
  sim.nav.occ.fill(0); sim.nav.rebuild();
  return sim;
}
function squad(sim, side, role, n, x, z) { return Array.from({ length: n }, (_, i) => sim.addUnit(side, role, x + (side ? 1 : -1) * Math.floor(i / 4) * 1.6, z + (i % 4) * 1.6 - 2.4)); }

test('every battlefield is symmetric and fully connected', () => {
  for (let m = 0; m < MAPS.length; m++) {
    const map = getMap(m), nav = new Nav(map);
    for (let i = 0; i < N * N; i++) assert.equal(map.kind[i], map.kind[N * N - 1 - i]);
    const home = nav.regionAt(map.homes[0].x, map.homes[0].z);
    assert.ok(home);
    for (const p of [...map.homes, ...map.spires, ...map.caches, ...map.lodes.map(l => ({ x: l.px, z: l.pz }))]) assert.equal(nav.regionAt(p.x, p.z), home, `${map.name} ${p.x},${p.z}`);
    for (const l of map.lodes) if (!l.home) assert.equal(map.kind[l.pz * N + l.px], LAND);
  }
});

test('paths go around deep water and end at the nearest reachable point', () => {
  const map = getMap(1), nav = new Nav(map), [a, b] = map.homes;
  for (const flooded of [false, true]) {
    nav.setFlooded(flooded);
    const p = nav.path(a.x, a.z, b.x, b.z);
    assert.ok(p && p.length >= 2);
    let x = a.x, z = a.z;
    for (let i = 0; i < p.length; i += 2) {
      for (let t = 0; t <= 1; t += 0.02) assert.notEqual(map.kind[nav.cell(x + (p[i] - x) * t, z + (p[i + 1] - z) * t)], DEEP);
      x = p[i]; z = p[i + 1];
    }
    assert.ok(Math.hypot(x - b.x, z - b.z) < 0.01);
  }
  const p = nav.path(a.x, a.z, 1, 1);
  assert.ok(nav.free(p.at(-2), p.at(-1)));
});

test('an army crosses each map in formation without entering blocked ground', () => {
  for (let m = 0; m < MAPS.length; m++) {
    const sim = new Sim({ seed: 1, map: m, steward: [0, 0] });
    for (const u of sim.units) if (u.side === 1) { u.hp = 0; u.dead = true; }
    run(sim, 0.1);
    const us = army(sim), goal = sim.map.spires[2];
    for (let i = 0; i < 8; i++) us.push(sim.addUnit(0, 1 + (i % 5), us[0].x + i * 0.5, us[0].z));
    assert.equal(sim.cmd(0, { t: 'move', u: slots(us), x: goal.x + 2, z: goal.z }), '');
    run(sim, 75, s => { for (const u of us) assert.ok(s.nav.free(u.x, u.z)); });
    for (const u of us) assert.ok(d(u, goal) < 9, `map ${m}: ${u.def.name} stopped ${d(u, goal).toFixed(1)} away`);
  }
});

test('harvesters earn gold and the steward keeps training them', () => {
  const sim = new Sim({ seed: 1 });
  const g0 = sim.sides[0].gold;
  run(sim, 30);
  assert.ok(sim.sides[0].stats.mined > 150);
  assert.ok(sim.sides[0].gold > g0);
  const w = sim.units.find(u => u.side === 0 && u.role === WORKER); sim.kill(w, null, 1);
  run(sim, 12);
  assert.equal(sim.units.filter(u => u.side === 0 && u.role === WORKER).length, R.workersPerLode);
});

test('building placement, prerequisites, refunds and limits', () => {
  const sim = rich(new Sim({ seed: 1, steward: [0, 0] })), S = sim.sides[0];
  const site = findSite(sim, 0, B_BARRACKS);
  assert.equal(sim.cmd(0, { t: 'train', r: GUARD }), 'need:' + B_BARRACKS);
  assert.equal(sim.cmd(0, { t: 'build', b: B_FOUNDRY, ...site }), 'need:' + B_BARRACKS);
  assert.match(sim.cmd(0, { t: 'build', b: B_BARRACKS, x: 48, z: 52 }), /near/);
  assert.ok(sim.cmd(0, { t: 'build', b: B_HQ, ...site }));
  assert.equal(sim.cmd(0, { t: 'build', b: B_BARRACKS, ...site }), '');
  assert.equal(S.gold, 5000 - BUILDINGS[B_BARRACKS].gold);
  assert.ok(siteError(sim.map, sim.blds, sim.lodes, sim.spires, 0, B_TOWER, site.x, site.z));
  const b = sim.blds.at(-1);
  assert.equal(sim.cmd(1, { t: 'scrap', id: b.id }).length > 0, true, 'cannot scrap enemy buildings');
  assert.equal(sim.cmd(0, { t: 'scrap', id: b.id }), '');
  assert.equal(S.gold, 5000);
  sim.cmd(0, { t: 'build', b: B_BARRACKS, ...site });
  run(sim, BUILDINGS[B_BARRACKS].time + 0.5);
  assert.equal(sim.cmd(0, { t: 'train', r: LANCER }), '');
  assert.equal(sim.cmd(0, { t: 'train', r: LANCER }), '');
  const bar = sim.blds.at(-1), g = S.gold;
  sim.cmd(0, { t: 'cancel', id: bar.id, i: 1 });
  assert.equal(S.gold, g + UNITS[0][LANCER].gold);
  const n = army(sim).length;
  run(sim, 10);
  assert.equal(army(sim).length, n + 1);
  for (let i = 0; i < 4; i++) assert.equal(sim.cmd(0, { t: 'build', b: B_WELL, ...findSite(sim, 0, B_WELL) }), '');
  assert.match(sim.cmd(0, { t: 'build', b: B_WELL, ...findSite(sim, 0, B_TOWER) }), /Limit/);
});

test('every home has room for a full base', () => {
  for (let m = 0; m < MAPS.length; m++) for (const side of [0, 1]) {
    const sim = rich(new Sim({ seed: 1, map: m }));
    for (const t of [B_BARRACKS, B_FOUNDRY, B_BARRACKS, B_WELL, B_WELL, B_TOWER, B_BARRACKS]) {
      const p = findSite(sim, side, t); assert.ok(p, `map ${m} side ${side} type ${t}`);
      sim.addBuilding(side, t, p.x, p.z, true);
    }
  }
});

test('outposts need a nearby unit, then add supply and harvesters', () => {
  const sim = rich(new Sim({ seed: 1, steward: [0, 0] })), l = sim.lodes[1];
  assert.match(sim.cmd(0, { t: 'build', b: B_OUTPOST, x: l.px, z: l.pz }), /unit/);
  const u = army(sim)[0];
  sim.cmd(0, { t: 'move', u: [u.slot], x: l.px, z: l.pz });
  run(sim, 20);
  assert.equal(sim.cmd(0, { t: 'build', b: B_OUTPOST, x: l.x, z: l.z }), '');
  run(sim, 16);
  assert.equal(sim.sides[0].cap, R.baseSupply + R.outpostSupply);
  assert.ok(sim.workersOn(0, l.i) >= 2);
});

test('supply cap and full queues are enforced', () => {
  const sim = rich(new Sim({ seed: 1, steward: [0, 0] }));
  const p = findSite(sim, 0, B_BARRACKS); sim.addBuilding(0, B_BARRACKS, p.x, p.z, true);
  for (let i = 0; i < R.maxQueue; i++) assert.equal(sim.cmd(0, { t: 'train', r: GUARD }), '');
  assert.equal(sim.cmd(0, { t: 'train', r: GUARD }), 'Queue is full');
  sim.sides[0].supply = sim.sides[0].cap;
  sim.blds.at(-1).queue.length = 0;
  assert.equal(sim.cmd(0, { t: 'train', r: GUARD }), 'Supply cap reached');
});

function duel(f, a, b, budget = 1000) {
  let total = 0;
  for (const flip of [0, 1]) {
    const sim = arena([f, f]);
    const mk = (side, r) => { const v = UNITS[f][r].value, n = Math.max(1, Math.round(budget / v)), k = Math.sqrt(budget / (n * v)); const us = squad(sim, side, r, n, side ? 55 : 41, 48); for (const u of us) { u.hp = u.max = u.max * k; u.sh *= k; u.def = { ...u.def, dmg: u.def.dmg * k }; } return us; };
    const A = mk(flip, a), B = mk(1 - flip, b);
    run(sim, 90, s => { if (s.tick % 10 === 0) for (const [us, them] of [[A, B], [B, A]]) { const e = them.find(u => u.hp > 0), idle = us.filter(u => u.hp > 0 && !u.tgt); if (e && idle.length) s.cmd(us[0].side, { t: 'move', u: slots(idle), x: e.x, z: e.z, a: true }); } });
    const left = us => us.reduce((t, u) => t + Math.max(0, u.hp) / u.max, 0) / us.length;
    total += left(A) - left(B);
  }
  return total / 2;
}
test('the counter triangle holds for every faction', () => {
  for (let f = 0; f < 3; f++) {
    assert.ok(duel(f, GUARD, STRIKER) > 0.3, `f${f} guard>striker`);
    assert.ok(duel(f, STRIKER, LANCER) > 0.3, `f${f} striker>lancer`);
    assert.ok(duel(f, LANCER, GUARD) > 0.2, `f${f} lancer>guard`);
    assert.ok(duel(f, STRIKER, SIEGE) > 0.2, `f${f} striker>siege`);
  }
  assert.ok(COUNTER[LANCER][CHAMPION] > 1);
});

test('orders: queueing, hold, stop, focus fire and falling back', () => {
  const sim = arena();
  const [u] = squad(sim, 0, GUARD, 1, 30, 30);
  sim.cmd(0, { t: 'move', u: [u.slot], x: 36, z: 30 });
  sim.cmd(0, { t: 'move', u: [u.slot], x: 36, z: 36, q: true });
  run(sim, 6);
  assert.ok(d(u, { x: 36, z: 36 }) < 0.6); assert.equal(u.o.k, O_IDLE);
  sim.cmd(0, { t: 'hold', u: [u.slot] });
  const [e] = squad(sim, 1, GUARD, 1, 42, 38.4); sim.cmd(1, { t: 'hold', u: [e.slot] });
  run(sim, 2); assert.equal(u.o.k, O_HOLD); assert.ok(d(u, { x: 36, z: 36 }) < 0.6);
  sim.cmd(0, { t: 'attack', u: [u.slot], id: e.id }); assert.equal(u.o.k, O_ATTACK);
  run(sim, 4); assert.ok(e.hp < e.max || e.sh < e.def.shield);
  sim.cmd(0, { t: 'stop', u: [u.slot] }); assert.equal(u.o.k, O_IDLE);
  sim.cmd(0, { t: 'retreat', u: [u.slot] }); assert.ok(u.haste > 0);
  assert.equal(sim.cmd(1, { t: 'attack', u: [e.slot], id: e.id }), 'No target');
});

test('fog of war hides the enemy and forbids targeting through it', () => {
  const sim = new Sim({ seed: 1 });
  const foe = army(sim, 1)[0], me = army(sim, 0)[0];
  assert.equal(sim.canSee(0, foe), false);
  assert.equal(sim.canSee(0, me), true);
  assert.equal(sim.cmd(0, { t: 'attack', u: [me.slot], id: foe.id }), 'No target');
  sim.sides[0].aether = 300;
  assert.match(sim.cmd(0, { t: 'power', p: 3, x: foe.x, z: foe.z }), /sight/);
});

test('the tide cycles, warns ahead and slows waders', () => {
  assert.equal(tideInfo(0).high, false);
  const flip = tideInfo(0).next;
  assert.equal(tideInfo(flip - 0.1).high, false); assert.equal(tideInfo(flip + 0.1).high, true);
  assert.ok(Math.abs(tideAt(0) - tideAt(R.tidePeriodSec)) < 1e-9);
  const sim = new Sim({ seed: 1, factions: [0, 1] });
  const i = sim.map.kind.findIndex((k, i) => k === FLAT && sim.nav.clear[i] > 2 && sim.map.height[i] < 0.2);
  const x = (i % N) + 0.5, z = ((i / N) | 0) + 0.5;
  const a = sim.addUnit(0, GUARD, x, z), b = sim.addUnit(1, GUARD, x, z);
  sim.nav.setFlooded(true);
  assert.ok(Math.abs(sim.speedOf(a) - a.def.speed * R.wadeSpeed) < 1e-9);
  assert.equal(sim.speedOf(b), b.def.speed, 'Wildbloom swims freely');
});

test('raised land opens deep water and later sinks safely', () => {
  const sim = rich(new Sim({ seed: 1, map: 1, steward: [0, 0] }));
  // find a deep channel between two shores
  let seg = null;
  for (let z = 20; z < 76 && !seg; z++) for (let x = 10; x < 60 && !seg; x++) {
    const k = i => sim.map.kind[z * N + x + i];
    if (k(0) !== DEEP && k(1) !== DEEP && [4, 6, 8, 10].every(i => k(i) === DEEP) && k(18) !== DEEP && sim.nav.free(x + 18.5, z + 0.5) && sim.nav.free(x + 0.5, z + 0.5)) seg = [x + 0.5, z + 0.5];
  }
  assert.ok(seg);
  const [x, z] = seg;
  assert.equal(sim.nav.free(x + 7, z), false);
  assert.equal(sim.cmd(0, { t: 'power', p: 0, x, z, x2: x + 18, z2: z }), '');
  assert.match(sim.cmd(0, { t: 'power', p: 0, x, z, x2: x + 18, z2: z }), /recharging/);
  run(sim, 1);
  assert.equal(sim.nav.free(x + 7, z), true);
  const u = sim.addUnit(0, GUARD, x + 7, z);
  assert.ok(sim.speedOf(u) > u.def.speed);
  run(sim, R.causewaySec + 1);
  assert.equal(sim.roads.length, 0); assert.equal(sim.nav.free(x + 7, z), false);
  assert.ok(u.hp > 0 && sim.nav.free(u.x, u.z));
});

test('offensive powers hurt enemies, respect telegraphs and spare friends', () => {
  for (let f = 0; f < 3; f++) for (const p of [1, 2, 3]) {
    const sim = rich(arena([f, 0]));
    const foes = squad(sim, 1, GUARD, 4, 50, 48), [pal] = squad(sim, 0, GUARD, 1, 50, 52);
    for (const u of [...foes, pal]) { sim.order(u, { k: O_HOLD, x: u.x, z: u.z }); u.def = { ...u.def, dmg: 0 }; }
    const P = POWERS[f][p], hp0 = () => foes.reduce((t, u) => t + u.hp + u.sh, 0), before = hp0();
    assert.equal(sim.cmd(0, p === 1 ? { t: 'power', p, x: 44, z: 48, x2: 60, z2: 48 } : { t: 'power', p, x: 50, z: 48 }), '');
    run(sim, P.delay - 0.25);
    assert.equal(hp0(), before, 'nothing lands during the warning');
    run(sim, 4);
    assert.ok(hp0() < before - 50, `${P.key} damages`);
    assert.equal(pal.hp, pal.max);
    if (p === 1) assert.ok(foes[0].x > 52, 'the wave knocks back');
  }
});

test('spires are captured, contested and lead to dominion', () => {
  const sim = new Sim({ seed: 1, steward: [0, 0] }), s = sim.spires[0];
  const u = sim.addUnit(0, GUARD, s.x + 2, s.z);
  run(sim, R.spireCaptureSec - 1); assert.equal(s.owner, -1);
  run(sim, 1.5); assert.equal(s.owner, 0);
  const e = sim.addUnit(1, GUARD, s.x - 2, s.z); run(sim, 0.2); assert.ok(s.contested);
  sim.kill(e, u, 0);
  sim.sides[0].dom = R.dominionGoal - 5;
  run(sim, R.dominionStartSec);
  assert.equal(sim.winner, 0); assert.equal(sim.reason, 'dominion');
});

test('Second Wind fires once; razing the Citadel, surrender and the clock end the match', () => {
  let sim = new Sim({ seed: 1 });
  const hq = sim.hq(1), n = army(sim, 1).length;
  sim.damage(hq, hq.max * 0.65, null, 0);
  assert.ok(sim.sides[1].wind); assert.ok(army(sim, 1).length > n);
  const hp = hq.hp; sim.damage(hq, 100, null, 0); assert.equal(hp - hq.hp, 25);
  sim.damage(hq, 1e6, null, 0); assert.equal(sim.winner, 0); assert.equal(sim.reason, 'citadel');
  assert.equal(sim.cmd(0, { t: 'stop', u: [0] }), 'Match over');
  sim = new Sim({ seed: 1 }); sim.cmd(0, { t: 'surrender' }); assert.equal(sim.winner, 1);
  sim = new Sim({ seed: 1, limit: 5 }); sim.sides[1].dom = 200; run(sim, 6); assert.equal(sim.winner, 1); assert.equal(sim.reason, 'time');
});

test('doctrines are offered on time, shared, and auto-picked', () => {
  const sim = new Sim({ seed: 5 });
  run(sim, R.doctrineAtSec[0] - 0.5); assert.equal(sim.sides[0].offer, null);
  run(sim, 1); assert.deepEqual(sim.sides[0].offer, sim.sides[1].offer);
  assert.equal(sim.cmd(0, { t: 'doctrine', i: 1 }), '');
  assert.ok(sim.cmd(0, { t: 'doctrine', i: 1 }));
  run(sim, R.doctrineAutoSec + 1); assert.equal(sim.sides[1].doc.length, 1);
  for (let i = 0; i < DOCTRINES.length; i++) { const s = rich(new Sim({ seed: 1 })); s.adopt(0, i); run(s, 1); }
  const s = new Sim({ seed: 1 }); s.adopt(0, D.muster); assert.equal(s.sides[0].cap, R.baseSupply + 8);
});

test('veterans rank up and salvage pays whoever holds the field', () => {
  const sim = arena([2, 2]);
  const [u] = squad(sim, 0, GUARD, 1, 40, 48);
  for (let i = 0; i < 2; i++) { const e = sim.addUnit(1, STRIKER, 41, 46); sim.kill(e, u, 0); }
  assert.equal(u.rank, 1); assert.ok(u.max > u.def.hp);
  run(sim, 3); assert.ok(sim.sides[0].stats.salvage > 0);
});

test('the same seed replays the same battle', () => {
  const play = () => { const sim = new Sim({ seed: 42, map: 2, factions: [1, 2] }); const ai = [new Commander(sim, 0, 2), new Commander(sim, 1, 2)]; run(sim, 150, () => ai.forEach(a => a.update())); return JSON.stringify([sim.units.map(u => [u.id, u.x, u.hp]), sim.sides.map(s => s.gold)]); };
  assert.equal(play(), play());
});

test('the AI builds, expands, fights and finishes matches; harder beats easier', () => {
  let hard = 0;
  for (let i = 0; i < 4; i++) {
    const sim = new Sim({ seed: 100 + i, map: i % 3, factions: [i % 3, (i + 1) % 3] });
    const strong = i % 2, ai = [0, 1].map(s => new Commander(sim, s, s === strong ? 2 : 0));
    run(sim, R.matchLimitSec + 1, () => ai.forEach(a => a.update()));
    assert.ok(sim.winner >= 0);
    const st = sim.sides[strong].stats;
    assert.ok(st.built >= 3 && st.trained > 10 && st.kills > 0, JSON.stringify(st));
    if (sim.winner === strong) hard++;
    for (const s of sim.sides) { assert.ok(s.gold >= 0 && s.aether >= 0 && s.aether <= R.aetherCap); }
  }
  assert.ok(hard >= 3, `stronger AI won ${hard}/4`);
  assert.equal(LEVELS.length, 4); assert.equal(FACTIONS.length, 3);
});

test('the AI only reacts to what it has seen', () => {
  const sim = new Sim({ seed: 1 }), ai = new Commander(sim, 1, 2);
  run(sim, 5, () => ai.update());
  assert.equal(ai.known.size, 0);
});

test('full stewardship plays a competent economy on its own', () => {
  const sim = new Sim({ seed: 2, steward: [2, 0] });
  run(sim, 240);
  assert.ok(sim.count(0, B_BARRACKS) >= 1 && sim.count(0, B_FOUNDRY) >= 1);
  assert.ok(army(sim).length > 12);
});

test('research strengthens the whole army, one project at a time', () => {
  const sim = rich(new Sim({ seed: 1, steward: [0, 0] })), u = army(sim)[0], hp = u.max;
  assert.equal(sim.cmd(0, { t: 'research', i: 1 }), 'need:' + B_BARRACKS);
  const p = findSite(sim, 0, B_BARRACKS); sim.addBuilding(0, B_BARRACKS, p.x, p.z, true);
  assert.equal(sim.cmd(0, { t: 'research', i: 1 }), '');
  assert.match(sim.cmd(0, { t: 'research', i: 0 }), /under way/);
  run(sim, 26);
  assert.equal(sim.sides[0].up[1], 1); assert.ok(u.max > hp); assert.equal(u.hp, u.max);
  sim.sides[0].up[0] = 3; assert.equal(sim.cmd(0, { t: 'research', i: 0 }), 'Fully upgraded');
});

test('gentle commanders leave the opening alone', () => {
  const sim = new Sim({ seed: 8, steward: [1, 1] }), ai = new Commander(sim, 1, 0, 'rush');
  run(sim, LEVELS[0].firstAttack * 0.8, () => { ai.update(); assert.notEqual(ai.mode, 'attack'); });
});
