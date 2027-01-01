import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, OP, AT, HF, DEAD, ALIVE, DOWN, GK, ORDER_FOLLOW } from '../../games/medieval-battlebit/core/sim.js';
import { T, F, gravity, jumpSpeed } from '../../games/medieval-battlebit/core/tuning.js';
import { CLASSES, WEAPONS, WID, VEHICLES, SCORE, SCORE_TEXT, rankOf } from '../../games/medieval-battlebit/core/data.js';
import { getMap, ground, POINTS, BASES, BRIDGES, BX, BZ, WATER } from '../../games/medieval-battlebit/core/map.js';
import { World, Nav } from '../../games/medieval-battlebit/core/world.js';
import { yawTo, lob } from '../../games/medieval-battlebit/core/util.js';
import { blankSave, validSave, record } from '../../games/medieval-battlebit/core/save.js';
import { Game } from '../../games/medieval-battlebit/js/game.js';
import { blankInput, rayMan } from '../../games/medieval-battlebit/js/player.js';
import { Pilot } from '../../games/medieval-battlebit/js/pilot.js';

const H = 1 / 60, EAST = -Math.PI / 2;
const stepSim = (s, sec) => { for (let i = 0; i < Math.round(sec * T.simHz); i++) s.step(1 / T.simHz); };
// An empty field: every bot parked dead, engines cleared away.
function clear(sim) {
  for (const s of sim.men) if (!s.seat) { if (s.veh >= 0) sim.leaveVehicle(s); s.st = DEAD; s.respawnT = 1e9; }
  for (const v of sim.vehs) { v.alive = false; v.respawnT = 1e9; }
  sim.rehash();
}
function dummy(sim, i, x, z, cls = 1, yaw = Math.PI / 2) {
  const s = sim.men[i]; s.cls = cls; sim.place(s, x, z, yaw); s.x = x; s.z = z; s.y = ground(x, z); s.shieldT = 0; s.stagT = 1e9; sim.rehash(); return s;
}
function arena(cls = 0) {
  const g = new Game({ seed: 5, cls, teamSize: 12 }); clear(g.sim);
  const p = g.p; Object.assign(p, { x: -150, z: 0, y: ground(-150, 0), yaw: EAST, pitch: 0 }); p.push(); g.me.shieldT = 0; g.sim.rehash(); g.take();
  const inp = blankInput();
  const run = (sec, o = {}, press) => {
    Object.assign(inp, blankInput(), o); if (press) inp.pressed.add(press);
    const evs = [];
    for (let i = 0; i < Math.max(1, Math.round(sec * 60)); i++) { g.update(H, inp); inp.pressed.clear(); evs.push(...g.take()); }
    return evs;
  };
  return { g, p, sim: g.sim, me: g.me, run, foe: (d, cls, dz = 0, i = 12) => dummy(g.sim, i, p.x + d, p.z + dz, cls), ally: (d, cls, dz = 0, i = 3) => dummy(g.sim, i, p.x + d, p.z + dz, cls) };
}
const types = evs => evs.map(e => e.type);

// ------------------------------------------------------------------ world
test('the valley is sound: banners reachable from both camps, bridges above water', () => {
  const w = new World(), nav = new Nav(w); nav.rebuild();
  for (let i = 0; i < 5; i++) {
    const D = nav.field(i);
    for (const b of BASES) assert.ok(D[nav.nearestOpen(b.x, b.z)] < 0x3fffffff, `banner ${i} from ${b.name}`);
    assert.ok(ground(POINTS[i].x, POINTS[i].z) > WATER);
  }
  for (const b of BRIDGES) assert.ok(ground(b.x, b.z) > 1.5 && nav.open(b.x, b.z));
  const m = getMap();
  assert.ok(m.pieces.length > 500);
  m.pieces.forEach((p, i) => { assert.equal(p.id, i); assert.ok(p.x1 > p.x0 && p.y1 > p.y0 && p.z1 > p.z0); });
});

test('every structure stands on its own and houses fall when their walls go', () => {
  const w = new World();
  for (const g of w.map.groups) { const out = []; w.settle(g.id, out); assert.deepEqual(out, [], `${g.kind} ${g.id} is unsupported`); }
  const g = w.map.groups.find(g => g.kind === 'house'), P = w.map.pieces.slice(g.first, g.first + g.n);
  const roof = P.find(p => p.roof); assert.ok(roof);
  for (const p of P) if (p.rooted && !w.dead[p.id]) w.damage(p.id, 1e6);
  assert.equal(w.dead[roof.id], 1);
  const rock = w.map.pieces.find(p => !isFinite(p.hp)); if (rock) assert.equal(w.damage(rock.id, 1e6), null);
  w.reset(); assert.ok(w.dead.every(d => !d));
});

test('walls stop rays and bodies until broken', () => {
  const w = new World(), p = w.map.pieces.find(p => p.kind === 'wall' && p.rooted && p.x1 - p.x0 < 1 && p.z1 - p.z0 > 1.5 && isFinite(p.hp));
  const y = (p.base ?? p.y0) + 1.2, o = p.x0 - 1;
  assert.ok(w.rayBoxes(o, y, p.cz, 1, 0, 0, 3) < 1.1);
  const b = { x: p.x0 - 0.1, y: y - 1.2, z: p.cz }; assert.ok(w.collide(b, 0.36, 1.8)); assert.ok(b.x < p.x0 - 0.3);
  w.damage(p.id, 1e6);
  assert.equal(w.rayBoxes(o, y, p.cz, 1, 0, 0, 2), 2);
});

test('classes, arms and scores are complete', () => {
  assert.equal(CLASSES.length, 5);
  for (const c of CLASSES) { assert.ok(c.melee !== undefined && c.ranged !== undefined && WEAPONS[c.tw].thrown); assert.ok(c.gadgetS > 0 && c.blurb); }
  for (const v of VEHICLES) for (const w of v.w) assert.ok(WEAPONS[w].mounted);
  for (const k in SCORE) assert.ok(SCORE_TEXT[k], k);
  const L = lob(50, 0, 52, 9); assert.ok(Math.abs(L.h * (2 * L.v / 9) - 50) < 1);
});

// ------------------------------------------------------------------ rules
test('the same seed fights the same battle', () => {
  const sum = () => { const s = new Sim({ seed: 9, teamSize: 18 }); stepSim(s, 25); return s.men.map(m => m.x.toFixed(3) + m.z.toFixed(3) + m.hp).join(); };
  assert.equal(sum(), sum());
});

test('standing on a banner takes it, and a majority drains tickets', () => {
  const s = new Sim({ seed: 2, teamSize: 12 }); const me = s.addHuman(1, 'a', 2); clear(s);
  s.spawn(me, 0, AT.base); Object.assign(me, { x: POINTS[1].x + 3, z: POINTS[1].z, y: ground(POINTS[1].x + 3, POINTS[1].z) });
  stepSim(s, T.captureS - 0.5); assert.equal(s.points[1].owner, -1);
  stepSim(s, 1); assert.equal(s.points[1].owner, 0); assert.equal(me.caps, 1); assert.ok(me.score >= SCORE.capture);
  assert.equal(s.squads[me.squad].renown, T.renownCapture);
  const before = s.tickets[1]; stepSim(s, 10); assert.ok(Math.abs(before - s.tickets[1] - 10 * T.bleedPerPointPerS) < 0.1);
  // an even contest holds still
  const e = dummy(s, 13, POINTS[1].x - 3, POINTS[1].z); stepSim(s, 2); assert.ok(s.points[1].fight); assert.equal(s.points[1].cap, -1);
  dummy(s, 14, POINTS[1].x - 4, POINTS[1].z); stepSim(s, T.captureS + 0.5);
  assert.equal(s.points[1].owner, -1); assert.ok(s.events.some(v => v.type === 'neutral'));
  assert.ok(e.score > 0);
});

test('running out of tickets or time ends the battle', () => {
  const s = new Sim({ seed: 2, teamSize: 6, tickets: 1 }); s.kill(s.men[7]);
  assert.ok(s.over); assert.equal(s.winner, 0);
  const t = new Sim({ seed: 2, teamSize: 6, limitS: 1, live: true }); clear(t); t.tickets[0] = 100; stepSim(t, 1.2);
  assert.equal(t.winner, 1); stepSim(t, T.intermissionS + 0.2);
  assert.ok(!t.over); assert.equal(t.round, 2); assert.equal(t.tickets[0], T.tickets);
});

test('players choose to fight together or apart', () => {
  const s = new Sim({ seed: 2 });
  const a = s.addHuman(1, 'a', 0), b = s.addHuman(2, 'b', 0), c = s.addHuman(3, 'c', 1), d = s.addHuman(4, 'd', 3);
  assert.equal(a.team, b.team); assert.equal(a.squad, b.squad); assert.notEqual(c.team, a.team); assert.equal(d.team, 1);
  assert.equal(s.men.length, T.teamSize * 2);
  s.removeHuman(1); assert.equal(s.squads[b.squad].leader, b.i); assert.ok(a.ai && !a.seat);
});

test('guarding, parrying, spawn shields and last stands', () => {
  const { sim, me, foe } = arena(0); const e = foe(2, 0);
  me.shieldT = 1; assert.equal(sim.hurt(me, 50, e, WID.sword), 0); me.shieldT = 0;
  me.guard = true; me.guardT = sim.t; e.stagT = 0;
  assert.equal(sim.hurt(me, 50, e, WID.sword), 0); assert.ok(e.stagT > 0); assert.equal(me.score, SCORE.parry);
  me.guardT = sim.t - T.parryMs / 1000 - 0.05;
  const chip = sim.hurt(me, 50, e, WID.sword); assert.ok(chip > 0 && chip < 5);
  assert.equal(sim.hurt(me, 80, e, WID.crossbow), 0);
  me.yaw = Math.PI / 2; assert.ok(sim.hurt(me, 20, e, WID.sword) > chip, 'no cover from behind');
  me.guard = false; me.hp = me.maxHp; sim.hurt(me, 5000, e, WID.boulder); assert.equal(me.st, ALIVE); assert.equal(me.hp, 1);
  assert.equal(sim.hurt(sim.men[3], 50, me, WID.sword), 0, 'no friendly fire');
});

test('the fallen go down and can be revived; deaths cost a ticket', () => {
  const { sim, me, foe, ally } = arena(0); const e = foe(3), a = ally(-2, 1);
  sim.hurt(me, 100, e, WID.sword); me.hp = 10; sim.hurt(me, 60, e, WID.sword);
  assert.equal(me.st, DOWN); assert.equal(e.k, 1);
  assert.ok(sim.revive(me, a)); assert.equal(me.hp, me.maxHp); assert.equal(a.rev, 1);
  me.shieldT = 0; me.hp = 10; sim.hurt(me, 60, e, WID.sword); a.st = DEAD; a.respawnT = 1e9;
  const t = sim.tickets[0]; stepSim(sim, T.downS + 0.2);
  assert.equal(me.st, DEAD); assert.equal(sim.tickets[0], t - 1);
  assert.equal(sim.cmd(me, OP.SPAWN, 1, AT.base), false); stepSim(sim, T.respawnS + 0.1);
  assert.ok(sim.cmd(me, OP.SPAWN, 1, AT.base)); assert.equal(me.cls, 1);
});

test('bot medics come from a distance to revive a player', () => {
  const { sim, me, foe, ally } = arena(0); const e = foe(3), a = ally(-14, 1); a.stagT = 0;
  me.hp = 10; sim.hurt(me, 60, e, WID.sword); e.st = DEAD; e.respawnT = 1e9;
  stepSim(sim, 10); assert.equal(me.st, ALIVE);
});

test('commands are checked against reach, arms and budget', () => {
  const { sim, me, foe } = arena(0); const e = foe(20);
  assert.equal(sim.cmd(me, OP.HIT, e.i, e.life, WID.sword, 50), false);
  assert.equal(sim.cmd(me, OP.HIT, e.i, e.life, WID.longbow, 50), false);
  assert.equal(sim.cmd(me, OP.HIT, e.i, (e.life + 1) & 63, WID.axes, 50), false);
  sim.live = true; me.budget = 10; assert.equal(sim.cmd(me, OP.HIT, e.i, e.life, WID.axes, 50), false);
  me.budget = 600; e.hp = e.maxHp = 1000; sim.cmd(me, OP.HIT, e.i, e.life, WID.axes, 400);
  assert.ok(1000 - e.hp <= WEAPONS[WID.axes].dmg * 1.25 + 0.01);
  assert.equal(sim.cmd(me, OP.BARRAGE, 0, 0), false);
});

test('orders move the squad and renown buys a barrage', () => {
  const { sim, me, foe } = arena(0); const q = sim.squads[me.squad];
  sim.cmd(me, OP.ORDER, 3); assert.equal(q.goal, 3);
  sim.cmd(me, OP.ORDER, ORDER_FOLLOW); assert.equal(q.leader, me.i);
  q.renown = T.renownMax; assert.equal(sim.cmd(me, OP.BARRAGE, BASES[1].x, 0), false);
  for (let i = 0; i < 6; i++) foe(60 + (i % 3) * 3, 1, (i / 3 | 0) * 3, 12 + i);
  assert.ok(sim.cmd(me, OP.BARRAGE, me.x + 63, 1)); assert.equal(q.renown, 0);
  stepSim(sim, T.barrageDelayS - 0.2); assert.ok(!sim.events.some(e => e.type === 'boom'));
  stepSim(sim, 5); assert.equal(sim.events.filter(e => e.type === 'boom').length, T.barrageShots); assert.ok(me.k > 0);
});

// ------------------------------------------------------------------ feel
test('movement reaches full speed and stops inside its windows', () => {
  const { p, run } = arena(2);
  run(T.accelS + 0.02, { mz: 1 }); assert.ok(Math.abs(Math.hypot(p.vx, p.vz) - T.walkMps) < 0.01);
  run(T.stopS + 0.02); assert.equal(Math.hypot(p.vx, p.vz), 0);
  run(0.3, { mz: 1, sprint: true }); assert.ok(Math.abs(Math.hypot(p.vx, p.vz) - T.sprintMps) < 0.01); assert.ok(p.stamina < T.staminaMax);
  const x = p.x; run(1, { mz: 1 }); assert.ok(Math.abs(p.x - x - T.walkMps) < 0.3);
});

test('jumps peak where tuned, and honour coyote time and buffering', () => {
  assert.ok(Math.abs(jumpSpeed() ** 2 / (2 * gravity()) - T.jumpHeightM) < 1e-9);
  const { p, run } = arena(2); const y0 = p.y; let top = y0, t = 0, tTop = 0;
  run(H, {}, 'jump');
  for (let i = 0; i < 60; i++) { run(H); t += H; if (p.y > top) { top = p.y; tTop = t; } }
  assert.ok(Math.abs(top - y0 - T.jumpHeightM) < 0.08); assert.ok(Math.abs(tTop - T.jumpApexS) < 0.05);
  const air = c => { p.grounded = false; p.y = y0 + 3; p.vy = 0; p.coyote = c; };
  air(T.coyoteMs / 1000); run(0.05); assert.ok(types(run(H, {}, 'jump')).includes('jump'));
  air(T.coyoteMs / 1000); run(0.15); assert.ok(!types(run(H, {}, 'jump')).includes('jump'));
  run(2);
  // pressed just before landing
  air(0); p.y = y0 + 0.3; p.vy = -6; assert.ok(types(run(0.2, {}, 'jump')).includes('jump'));
  run(2); air(0); p.y = y0 + 4; assert.ok(!types(run(1.5, {}, 'jump')).includes('jump'));
});

test('swings land after their wind-up, lunge in, and queue the next', () => {
  const { p, run, foe } = arena(0); const W = WEAPONS[WID.sword], e = foe(4.5, 3);
  let evs = run(W.windS - 0.03, {}, 'fire'); assert.ok(types(evs).includes('swing')); assert.equal(e.hp, e.maxHp);
  evs = run(0.25); assert.ok(e.hp < e.maxHp); assert.ok(Math.hypot(e.x - p.x, e.z - p.z) < 3.5);
  run(0.1, {}, 'fire'); run(0.6); assert.equal(p.stats.swings, 2);
  F.actionBuffer = false; run(1); run(0.15, {}, 'fire'); run(0.1, {}, 'fire'); run(0.6); F.actionBuffer = true;
  assert.equal(p.stats.swings, 3);
});

test('every class can hurt a foe with both weapons and use its gadget', () => {
  CLASSES.forEach((c, i) => {
    for (const slot of [0, 1]) {
      const { p, run, foe } = arena(i), W = WEAPONS[c.w[slot]], melee = W.kind === 'melee';
      const e = foe(melee ? 2 : 15, 3); e.hp = e.maxHp = 1000;
      if (slot) run(0.4, {}, 'slot2');
      p.pitch = Math.atan2(e.y + 1.1 - p.eyePos()[1], 15) * (melee ? 0 : 1);
      if (W.drawS) { run(W.drawS + 0.1, { fire: true }, 'fire'); run(0.6); }
      else run(1.2, { fire: !!W.auto }, 'fire');
      assert.ok(e.hp < 1000, `${c.id} ${W.id}`);
      const evs = run(0.6, {}, 'gadget'); assert.ok(types(evs).includes('gadget'), c.gadget);
      assert.ok(types(run(0.1, {}, 'gadget')).includes('refuse'));
      if (c.gadget === 'mark') assert.ok(e.markT > 0);
      if (c.gadget === 'supply') { const g = p.world.gads.find(g => g.k === GK.supply); assert.ok(g && Math.abs(g.x - p.x - 2.2) < 0.1 && !g.box.alongX, 'mantlet stands across the line of sight'); }
    }
  });
});

test('mantlets face the way they are raised and only stop enemy fire', () => {
  const { p, sim, run, foe } = arena(3);
  p.yaw = EAST + 0.6; run(0.6, {}, 'gadget');
  const g = sim.gads.find(g => g.k === GK.supply), w = sim.world, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), y = g.y + 1;
  assert.ok(w.rayBoxes(p.x, y, p.z, dx, 0, dz, 5, false, 1) < 3, 'stops the enemy');
  assert.equal(w.rayBoxes(p.x, y, p.z, dx, 0, dz, 5, false, 0), 5, 'lets friends through');
  // along the span, near its end
  const ex = g.x + Math.cos(p.yaw) * 1.6, ez = g.z - Math.sin(p.yaw) * 1.6;
  assert.ok(w.blocked(ex, g.y, ez, 0.3, 1.8)); assert.ok(!w.blocked(ex - dx, g.y, ez - dz, 0.3, 1.8));
  const o = { x: g.x - dx * 0.4, y: g.y, z: g.z - dz * 0.4 }; assert.ok(w.collide(o, 0.36, 1.8));
  assert.ok((o.x - g.x) * dx + (o.z - g.z) * dz < -0.6);
  const e = foe(0, 1); e.x = p.x + dx * 12; e.z = p.z + dz * 12; e.y = ground(e.x, e.z); e.hp = e.maxHp = 500; sim.rehash();
  p.pitch = Math.atan2(e.y + 0.5 - p.eyePos()[1], 12); run(0.5, { fire: true });
  assert.ok(e.hp < 500, 'the warden shoots past their own mantlet');
});

test('skywing firebombs land under the crosshair', () => {
  const { p, sim, run, me } = arena(2); const v = sim.vehs[5]; sim.parkVehicle(v);
  Object.assign(v, { x: -120, z: 0, y: 25, yaw: EAST, tyaw: EAST }); sim.enterVehicle(me, v); p.sync(); run(0.6, { mz: -1 });
  p.pitch = -0.5; run(0.1); const at = { ...p.aimPt };
  const evs = run(2, { mz: -1 }, 'aim'), b = evs.find(e => e.type === 'boom');
  assert.ok(b && Math.hypot(b.x - at.x, b.z - at.z) < 3);
});

test('headshots, reloads, throws and bandages', () => {
  assert.ok(rayMan(0, 1.63, 0, 1, 0, 0, { x: 10, y: 0, z: 0, veh: -1 }, 50).head);
  assert.equal(rayMan(0, 1, 0, 1, 0, 0, { x: 10, y: 0, z: 0, veh: -1 }, 50).head, false);
  assert.equal(rayMan(0, 1, 0, 1, 0, 0, { x: 10, y: 0, z: 2, veh: -1 }, 50), null);
  const { g, p, run, me, foe } = arena(1); const e = foe(10, 2);
  p.pitch = Math.atan2(e.y + 1.65 - p.eyePos()[1], 10) - 0.004;
  const evs = run(0.3, {}, 'fire'); assert.ok(evs.some(v => v.type === 'kill' && v.f & HF.head));
  run(WEAPONS[WID.crossbow].reloadS + 0.5); assert.equal(p.ammo[0].mag, 1); assert.equal(p.ammo[0].res, WEAPONS[WID.crossbow].reserve - 1);
  run(4, {}, 'throw'); assert.ok(p.world.gads.some(g => g.k === GK.smoke));
  assert.ok(types(run(0.1, {}, 'bandage')).includes('refuse'));
  me.hp = 40; me.bleed = true; me.hurtT = g.sim.t; run(T.bandageS - 0.1, {}, 'bandage'); const low = me.hp; assert.ok(low < 40); run(0.2); assert.ok(Math.abs(me.hp - low - T.bandageHeal) < 1); assert.ok(!me.bleed);
});

test('holding use revives an ally', () => {
  const { p, run, sim, ally, foe, me } = arena(1); const a = ally(1.5), e = foe(30);
  a.hp = 5; sim.fell(a, e, WID.sword, 0, 1, 0, 0); a.st = DOWN; a.downT = 10; sim.tickets[0] = 500;
  run(0.1); assert.equal(p.ctx.kind, 'revive');
  run(0.5, { use: true }, 'use'); run(0.1); assert.equal(a.st, DOWN, 'letting go cancels');
  run(T.surgeonReviveS + 0.1, { use: true }, 'use'); assert.equal(a.st, ALIVE); assert.equal(me.rev, 1);
});

test('each engine can be boarded, driven, fired and left', () => {
  for (const [i, id] of [[0, 'horse'], [3, 'ram'], [4, 'mangonel'], [5, 'skywing']]) {
    const { g, p, sim, run, foe, me } = arena(2); const v = sim.vehs[i]; sim.parkVehicle(v);
    Object.assign(v, { x: -150, z: 0, y: 5, yaw: EAST, tyaw: EAST }); Object.assign(p, { x: -150, z: VEHICLES[v.type].radius + 1 }); p.push();
    run(0.1); assert.equal(p.ctx.kind, 'veh', id); run(0.1, {}, 'use'); assert.equal(p.veh, i);
    run(1.5, { mz: 1, jump: id === 'skywing' }); assert.ok(p.x > -146, `${id} moves`); if (id === 'skywing') assert.ok(p.y > 10);
    const d = { horse: 3, ram: 30, mangonel: 60, skywing: 25 }[id];
    run(1.5, { mz: -1 });
    const e = foe(d, 3, 0); e.hp = e.maxHp = 1000;
    p.yaw = yawTo(e.x - p.x, e.z - p.z);
    p.pitch = id === 'mangonel' ? -0.6 + (d - 25) / (WEAPONS[WID.boulder].rangeM - 25) * 0.9 : Math.atan2(e.y + 1 - p.eyePos()[1], d);
    run(0.5); run(4, {}, 'fire');
    assert.ok(e.hp < 1000, `${id} hits`);
    if (id === 'skywing') assert.ok(types(run(0.1, {}, 'aim')).includes('vfire'));
    run(0.2, {}, 'use'); assert.equal(p.veh, -1); assert.equal(me.veh, -1); assert.ok(g.p.st === ALIVE);
  }
});

test('a ram smashes through walls and a keg flattens them', () => {
  const { p, sim, run, me } = arena(2); const P = sim.world.map.pieces;
  const w = P.find(q => q.kind === 'wall' && q.rooted && isFinite(q.hp) && q.x1 - q.x0 < 1 && q.hp <= 150);
  sim.explode(w.cx, w.cy, w.cz, WID.keg, me); assert.ok(sim.world.dead[w.id]);
  const w2 = P.find(q => !sim.world.dead[q.id] && q.kind === 'wall' && q.rooted && q.hp <= 150 && q.x1 - q.x0 < 1 && !sim.world.blocked(q.x0 - 5, ground(q.x0 - 5, q.cz), q.cz, 1.5, 2));
  const v = sim.vehs[3]; sim.parkVehicle(v); Object.assign(v, { x: w2.x0 - 5, z: w2.cz, y: ground(w2.x0 - 5, w2.cz), yaw: EAST, tyaw: EAST });
  sim.enterVehicle(me, v); p.sync(); run(3, { mz: 1 }); assert.ok(sim.world.dead[w2.id]);
});

test('the same walk covers the same ground at 30, 60 and 120 Hz', () => {
  const d = [30, 60, 120].map(hz => { const { g, p } = arena(2); const i = { ...blankInput(), mz: 1 }; for (let k = 0; k < hz; k++) g.update(1 / hz, i); return p.x + 150; });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.2, d.join());
});

test('an autopilot fights a whole short battle to its end', () => {
  const g = new Game({ seed: 4, cls: 3, tickets: 60, limitS: 150 }); g.autoRespawn = true; const pilot = new Pilot();
  while (!g.ended && g.time < 160) { g.update(1 / 30, pilot.input(g, 1 / 30)); g.take(); }
  assert.ok(g.ended && g.result); assert.ok(g.result.score > 0 && g.result.k > 0);
  for (const s of g.sim.men) assert.ok(Math.abs(s.x) <= BX + 1 && Math.abs(s.z) <= BZ + 1 && Number.isFinite(s.y));
  const save = record(blankSave(), g.result); assert.ok(validSave(save)); assert.equal(save.battles, 1);
});

test('saves are strict and ranks climb', () => {
  assert.ok(validSave(blankSave()));
  assert.ok(!validSave({ ...blankSave(), wins: 1 })); assert.ok(!validSave({ ...blankSave(), x: 1 })); assert.ok(!validSave({ ...blankSave(), xp: -1 })); assert.ok(!validSave(null));
  const r = record(blankSave(), { score: 2000, won: true, k: 5, caps: 1, rev: 0, wrecks: 0, best: 3 }, false);
  assert.equal(r.best, 0); assert.equal(r.xp, 2500); assert.equal(rankOf(r.xp).r, 1); assert.equal(rankOf(1e9).need, 0);
});
