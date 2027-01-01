import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, noInput } from '../../games/flickerbeams/js/game.js';
import { Pilot, Echo } from '../../games/flickerbeams/js/pilot.js';
import { T, F, ENEMIES, UPGRADES } from '../../games/flickerbeams/js/tuning.js';
import { world, W, H, computeOpen, flowField, walkable, keysIn, nearestFloor } from '../../games/flickerbeams/js/world.js';
import { Realm, PROG_MAX, encode, decode, MAX_FOES } from '../../games/flickerbeams/js/realm.js';
import { ATK, inside, hits, shotAt, shotCount, total } from '../../games/flickerbeams/js/attacks.js';
import { blankSave, validSave, wallet, earned, spent, LIMITS } from '../../games/flickerbeams/js/save.js';

const DT = 1 / 60;
const inp = (o = {}) => ({ ...noInput(), aimAssist: false, ...o });
const press = (k, o = {}) => inp({ ...o, press: { [k]: true } });
const run = (g, s, i = inp(), dt = DT) => { for (let n = 0; n < Math.round(s / dt); n++) g.update(dt, { ...i, press: n ? {} : { ...i.press } }); };
const types = g => g.events.splice(0).map(e => e.type);
// an open stretch of the harbour dock with nothing else around
function arena(o = {}) {
  const g = new Game({ seed: 5, ...o, save: { gun: 1, sw: 1, keys: 63, clr: PROG_MAX.clr, ...o.save } });
  g.realm.foes.length = 0;
  for (const s of world.spawns) g.realm.roused.add(s.id);
  g.warp(38, 62); g.region = 2; g.events.length = 0;
  return g;
}
const foe = (g, kind, dx, dz, o = {}) => { const f = g.realm.spawn(kind, g.p.x + dx, g.p.z + dz, { instant: true, ...o }); f.cd = 99; return f; };
const up = (...ids) => ids.reduce((m, id) => m | (1 << UPGRADES.findIndex(u => u.id === id)), 0);

test('every key, cache, memory, waylamp and arena is reachable from the cradle', () => {
  const open = computeOpen({ ...PROG_MAX }, new Set());
  const d = flowField(world.start.x, world.start.z, open, 400, 3);
  const ok = (o, what) => { const n = nearestFloor(o.x, o.z, open, 3); assert.ok(n && isFinite(d[Math.floor(n.z) * W + Math.floor(n.x)]), `${what} at ${o.x},${o.z}`); };
  for (const k of ['keys', 'caches', 'memories', 'pads', 'crystals', 'npcs']) world[k].forEach(o => ok(o, k));
  for (const s of world.switches) if (!s.shoot) ok(s, 'switch');
  for (const e of world.encs) ok({ x: e.cx + 5, z: e.cz }, 'arena ' + e.id);
  ok(world.forge, 'forge'); ok(world.armory, 'armory');
  for (const e of world.encs) for (const w of e.waves) for (const [k] of w) assert.ok(ENEMIES[k], k);
});

test('gates hold until their conditions are met', () => {
  const reach = prog => { const open = computeOpen({ keys: 0, clr: 0, bosses: 0, sw: 0, pads: 0, ...prog }, new Set()); const d = flowField(world.start.x, world.start.z, open, 400, 3); return (x, z) => isFinite(d[Math.floor(z) * W + Math.floor(x)]); };
  const boss = b => world.encs.find(e => e.boss === b);
  assert.ok(!reach({})(150, 140), 'court is shut before the bridge');
  const r = reach({ sw: 1, keys: 1 });
  assert.ok(r(150, 140));
  assert.ok(!r(boss('harbour').cx, boss('harbour').cz), 'one sigil is not enough');
  assert.ok(reach({ sw: 1, keys: 3 })(boss('harbour').cx, boss('harbour').cz));
  assert.ok(!reach({ sw: 15, keys: 63, bosses: 1 })(150, 30), 'throne needs both relays');
  assert.ok(reach({ sw: 15, keys: 63, bosses: 3 })(150, 30));
  assert.equal(keysIn(63, 2), 3); assert.equal(keysIn(63, 3), 3);
});

test('running starts quickly, stops quicker and is frame-rate independent', () => {
  const g = arena();
  run(g, T.accelS + 0.02, inp({ mx: 1 }));
  assert.ok(Math.abs(g.p.vx - T.runMps) < 0.01);
  run(g, T.stopS + 0.02);
  assert.equal(g.p.vx, 0);
  const dist = hz => { const q = arena(), x = q.p.x; run(q, 1, inp({ mx: 1 }), 1 / hz); return q.p.x - x; };
  assert.ok(Math.abs(dist(30) - dist(144)) < 0.3);
  const dash = hz => { const q = arena(), x = q.p.x; q.update(1 / hz, press('dash', { mx: 1 })); while (q.p.st === 'dash') q.update(1 / hz, inp({ mx: 1 })); return q.p.x - x; };
  for (const hz of [30, 60, 144]) assert.ok(Math.abs(dash(hz) - T.dashM) < 0.05, `dash at ${hz}`);
});

test('dash charges, chaining window and invulnerability', () => {
  const chainAt = s => { const g = arena(); g.update(DT, press('dash', { mx: 1 })); run(g, s - DT); const before = g.p.dash; g.update(DT, press('dash', { mx: -1 })); return { chained: g.p.chained, cost: before - g.p.dash }; };
  assert.equal(chainAt(T.chainToS - 0.05).chained, 1);
  assert.ok(Math.abs(chainAt(0.25).cost - T.chainCost) < 0.05);
  assert.equal(chainAt(T.chainToS + 0.05).chained, 0);

  const g = arena();
  g.update(DT, press('dash', { mx: 1 }));
  assert.equal(g.hurt('test', 0, 0), false);
  assert.ok(types(g).includes('perfect'));
  run(g, 0.5);
  assert.equal(g.hurt('test', 0, 0), true);
  assert.equal(g.hurt('test', 0, 0), false, 'mercy window');
  run(g, T.mercyS + 0.3);
  assert.equal(g.hurt('test', 0, 0), true);

  const e = arena(); e.p.dash = 0; e.p.dashCd = 5;
  e.update(DT, press('dash', { mx: 1 }));
  assert.equal(e.p.st, 'move'); assert.ok(types(e).includes('refuse'));
});

test('dashes cross gaps, forgive near misses and refund the charge', () => {
  const g = new Game({ seed: 1 });
  g.warp(150, 223); g.events.length = 0;
  g.update(DT, press('dash', { mz: -1, mx: 0.1 }));
  run(g, 0.3);
  assert.ok(g.p.z < 219 && g.p.st === 'move');
  assert.equal(g.p.dash, g.maxDash);
  // open water: fall, lose one pip, return to shore
  g.warp(144, 226); run(g, 0.1);
  g.update(DT, press('dash', { mx: -1 })); run(g, 0.3);
  assert.equal(g.p.st, 'fall');
  run(g, T.fallS + 0.1);
  assert.equal(g.p.st, 'move'); assert.equal(g.p.hp, T.hp - 1); assert.ok(walkable(g.p.x, g.p.z, g.open));
});

test('action buffer honours its window and is cleared by pause and death', () => {
  const buffered = early => {
    const g = arena(); g.setSt('hurt'); g.p.stT = T.hurtLockS - early;
    g.update(DT, press('slash')); run(g, early + 0.05);
    return g.stats.slashes;
  };
  assert.equal(buffered(0.1), 1);
  F.buffer = false; assert.equal(buffered(0.1), 0); F.buffer = true;
  const g = arena(); g.queue('slash', inp()); g.buf.t = 0.01; g.setSt('hurt'); run(g, 0.4);
  assert.equal(g.stats.slashes, 0, 'expired');
  g.queue('slash', inp()); g.clearInput(); run(g, 0.1);
  assert.equal(g.stats.slashes, 0, 'cleared on pause');
  g.queue('slash', inp()); g.p.hp = 0; g.die('test');
  assert.equal(g.buf, null);
});

test('three-stroke combo, magnetism, ammo from hits and hit stop', () => {
  const g = arena(); g.p.ammo = 0;
  const f = foe(g, 'warden', 2, 0); f.hp = f.max = 500;
  const seen = [];
  for (let i = 0; i < 3; i++) {
    g.update(DT, press('slash', { aim: 0.3 }));
    assert.ok(g.stop > 0, 'hit stop');
    seen.push(g.events.find(e => e.type === 'slash').n); g.events.length = 0;
    assert.ok(Math.abs(g.p.a) < 0.2, 'pulled onto the target');
    run(g, 0.3);
  }
  assert.deepEqual(seen, [0, 1, 2]);
  assert.equal(500 - f.hp, T.combo.reduce((s, c) => s + c.dmg, 0));
  assert.equal(g.p.ammo, 3 * T.ammoPerHit);
  run(g, 1); g.update(DT, press('slash', { aim: 0 }));
  assert.equal(g.events.find(e => e.type === 'slash').n, 0, 'combo resets');
});

test('sidearms spend charge and refuse when empty or missing', () => {
  const g = arena(), f = foe(g, 'warden', 8, 0);
  g.update(DT, press('shoot', { aim: 0 })); run(g, 0.4);
  assert.equal(g.p.ammo, T.ammoMax - 1); assert.equal(f.hp, f.max - T.guns[0].dmg);
  g.p.ammo = 0; g.update(DT, press('shoot', { aim: 0 }));
  assert.ok(types(g).includes('empty'));
  const n = new Game(); n.update(DT, press('shoot'));
  assert.equal(n.events.find(e => e.type === 'refuse').what, 'nogun');
  const b = arena({ save: { bosses: 3 } });
  assert.deepEqual(b.guns, [0, 1, 2]);
  b.update(DT, press('swap')); assert.equal(b.p.gun, 1);
  b.update(DT, press('shoot', { aim: 0 })); assert.equal(b.shots.length, T.guns[1].count);
});

test('repair cells channel, heal fully and come back if interrupted', () => {
  const g = arena();
  g.update(DT, press('heal')); assert.equal(g.p.kits, T.kits, 'not at full health');
  g.p.hp = 2; g.update(DT, press('heal')); run(g, 0.2);
  g.hurt('test', 0, 0); assert.equal(g.p.kits, T.kits);
  run(g, 0.5); g.update(DT, press('heal')); run(g, T.kitChannelS + 0.6);
  assert.equal(g.p.hp, g.maxHp); assert.equal(g.p.kits, T.kits - 1);
});

test('upgrades change what the princess can do', () => {
  const g = arena({ save: { cache: LIMITS.cache, got: LIMITS.got, up: up('spin', 'lunge', 'mirror', 'heart', 'chain') } });
  assert.equal(g.maxHp, T.hp + 1); assert.equal(g.maxDash, T.dashCharges + 1);
  const f = foe(g, 'bulwark', -2.5, 0, { a: 0 }); f.hp = f.max = 500;
  run(g, T.spin.chargeS + 0.3, inp({ held: { slash: true } }));
  run(g, 0.1);
  assert.ok(types(g).includes('r:break')); assert.ok(f.hp < 500);
  run(g, 1);
  g.update(DT, press('dash', { mz: 1 })); run(g, 0.2);
  g.update(DT, press('slash', { aim: 1.57 }));
  assert.equal(g.events.find(e => e.type === 'slash').n, 3);
  run(g, 1);
  g.realm.attack(null, 'triple', g.p.x + 3, g.p.z, Math.PI, 0, -ATK.triple.wind - 0.05);
  g.update(DT, press('slash', { aim: 0 }));
  assert.ok(types(g).includes('reflect')); assert.ok(g.shots.some(s => s.kind === 'mirror'));
});

test('bulwarks block from the front only', () => {
  const g = arena(), f = foe(g, 'bulwark', 2, 0, { a: Math.PI });
  assert.equal(g.realm.damage(1, f.id, 10, 0), 0);
  assert.equal(g.realm.damage(1, f.id, 10, Math.PI), 10);
});

test('every attack telegraphs, has a footprint and expires', () => {
  const o = {};
  for (const [k, d] of Object.entries(ATK)) {
    assert.ok(d.wind >= 0.4, `${k} windup`);
    const a = { id: 1, k, x: 0, z: 0, a: 0, t0: 0, p: 0, s: 0 };
    assert.ok(total(a) > d.wind && total(a) < 10, k);
    if (d.shape === 'shots') {
      assert.ok(shotCount(d) < 100);
      assert.equal(shotAt(a, 0, d.wind - 0.01, o), false); assert.ok(shotAt(a, 0, d.wind + 0.1, o));
      assert.equal(shotAt(a, shotCount(d) - 1, total(a) + 0.01, o), false);
      continue;
    }
    const t = d.wind + d.act / 2;
    let hit = null;
    for (let x = -20; x <= 20 && !hit; x += 0.5) for (let z = -20; z <= 20; z += 0.5) if (inside(a, x, z, 0.3, t)) { hit = [x, z]; break; }
    assert.ok(hit, k);
    assert.equal(hits(a, ...hit, 0.3, d.wind - 0.2, d.wind - 0.1), false, `${k} harmless while winding up`);
    assert.equal(hits(a, ...hit, 0.3, total(a) + 0.1, total(a) + 0.2), false);
  }
});

test('death respawns at the checkpoint and resets the fight', () => {
  const g = new Game({ seed: 2, save: { gun: 1, sw: 1 } });
  g.warp(150, 171); run(g, 0.1);
  g.warp(150, 160); run(g, 2.5);
  assert.ok(g.activeEnc);
  g.p.hp = 1; g.p.inv = 0; g.hurt('Mite', 0, 0);
  assert.equal(g.p.st, 'dead');
  run(g, T.respawnS + 1.5);
  assert.equal(g.p.st, 'move'); assert.equal(g.p.hp, g.maxHp);
  assert.equal(g.realm.active.size, 0); assert.ok(g.p.z > 168);
  assert.equal(g.save.falls, 1);
});

test('resonance, chorus and revival in company', () => {
  const r = new Realm({ seed: 1 });
  r.addPlayer(1, 38, 62); r.addPlayer(2, 39, 62);
  const f = r.spawn('warden', 40, 62, { instant: true }); f.hp = 1000;
  assert.equal(r.damage(1, f.id, 10), 10);
  assert.equal(r.damage(2, f.id, 10), 10 * (1 + T.resonanceBonus));
  assert.equal(r.burst(1), false);
  r.chorus = T.chorusMax; assert.ok(r.burst(1)); assert.equal(r.chorus, 0);

  const g = arena(); const e = new Echo(g); run(g, 0.1);
  g.p.hp = 1; g.hurt('Mite', 0, 0);
  assert.equal(g.p.st, 'down');
  run(g, 6);
  assert.equal(g.p.st, 'move'); assert.equal(g.p.hp, T.reviveHp);
  e.detach(); assert.equal(g.allies.size, 0);
});

test('saves are strictly validated and filament is derived', () => {
  assert.ok(validSave(blankSave()));
  for (const bad of [null, [], {}, { ...blankSave(), x: 1 }, { ...blankSave(), keys: 64 }, { ...blankSave(), best: -1 }, { ...blankSave(), up: 1 }, { ...blankSave(), kills: 1.5 }]) assert.equal(validSave(bad), false);
  const all = { ...blankSave(), cache: LIMITS.cache, got: LIMITS.got, up: LIMITS.up };
  assert.ok(validSave(all), `everything is affordable: ${earned(all)} >= ${spent(all.up)}`);
  const g = arena({ save: { cache: 0b111 } });
  const w = g.wallet; assert.ok(g.buy(0)); assert.equal(g.wallet, w - UPGRADES[0].cost); assert.equal(g.buy(0), false);
  assert.ok(validSave(g.save));
});

test('snapshots round-trip and stay bounded', () => {
  const r = new Realm({ seed: 3, coop: true, prog: { keys: 63 } });
  for (let i = 1; i <= 4; i++) r.addPlayer(i, 240, 70);
  for (let i = 0; i < 40; i++) r.spawn('mite', 240, 62);
  assert.equal(r.foes.length, MAX_FOES);
  for (let i = 0; i < 100; i++) r.step(0.05);
  const s = JSON.stringify(encode(r)); assert.ok(s.length < 8000, `${s.length} bytes`);
  const d = decode(JSON.parse(s));
  assert.equal(d.foes.length, r.foes.length); assert.deepEqual(d.prog, r.prog);
  assert.ok(Math.abs(d.foes[0].x - r.foes[0].x) <= 0.051);
});

test('the same seed and inputs give the same fight', () => {
  const play = () => { const g = new Game({ seed: 9, save: { gun: 1, sw: 1, keys: 63 } }), p = new Pilot(); g.warp(40, 70); for (let i = 0; i < 1200; i++) { g.update(DT, p.input(g, DT)); g.events.length = 0; } return JSON.stringify([g.p.x, g.p.z, g.stats, encode(g.realm)]); };
  assert.equal(play(), play());
});

test('an autopilot completes the whole crossing', () => {
  for (const [seed, echo] of [[3, false], [11, true]]) {
    const g = new Game({ seed }), p = new Pilot(); p.zoom = true;
    if (echo) new Echo(g);
    for (let i = 0; i < 60 * 900 && !g.over; i++) {
      g.update(DT, p.input(g, DT)); g.events.length = 0;
      if (i % 60 === 0) { for (let u = 0; u < UPGRADES.length; u++) g.buy(u); assert.ok(g.p.x > 0 && g.p.x < W && g.p.z > 0 && g.p.z < H); }
    }
    assert.ok(g.over, `seed ${seed} finished`);
    assert.equal(g.save.bosses, 7); assert.equal(g.score % 10, 0); assert.ok(validSave(g.save));
  }
});
