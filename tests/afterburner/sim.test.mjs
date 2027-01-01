import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../games/afterburner/js/sim.js';
import { Autopilot } from '../../games/afterburner/js/pilot.js';
import { T, F } from '../../games/afterburner/js/tuning.js';
import * as L from '../../games/afterburner/js/rules.js';
import { shapeStick, DEFAULT_KEYS, ACTIONS } from '../../games/afterburner/js/input.js';

const H = 1 / 120;
const fly = (g, sec, inp = {}, h = H) => {
  const seen = [];
  for (let i = 0, n = Math.round(sec / h); i < n; i++) {
    g.step(h, typeof inp === 'function' ? inp(g, i * h) : inp);
    seen.push(...g.events.splice(0));
  }
  return seen;
};
const aimAt = (g, e, extra = {}) => { const [tx, ty] = g.aimFor(e.pos); return { tx, ty, ...extra }; };
const count = (ev, type) => ev.filter(e => e.type === type).length;
const solo = (o = {}) => new Game({ seed: 7, bots: false, ...o });
// Jump the clock and settle.
function at(g, t) { g.w.t0 = g.now - t * 1000; g.enterStage(); g.events.length = 0; g.p.invuln = 0; return g; }
// A lone, motionless target straight ahead.
function dummy(g, kind = 'raider', pos = [0, 18, 300]) {
  at(g, 30);
  for (const d of g.list) g.spawned.add(d.id);
  g.enemies = []; g.byId.clear();
  const d = g.list.find(e => e.kind === kind);
  g.w.t0 = g.now - (d.t + 3) * 1000;
  const e = g.spawn(d);
  e.cool = 1e9;
  const place = g.place.bind(g);
  g.place = (o, t) => { if (o === e) { o.pos[0] = pos[0]; o.pos[1] = pos[1]; o.pos[2] = pos[2]; } else place(o, t); };
  g.place(e); e.home = pos;
  return e;
}
const withFlags = (patch, fn) => { const old = { ...F }; Object.assign(F, patch); try { fn(); } finally { Object.assign(F, old); } };

test('tuning values are finite and timings sit in the intended ranges', () => {
  for (const [k, v] of Object.entries(T)) assert.ok(Number.isFinite(v), k);
  for (const [k, v] of Object.entries(F)) assert.equal(typeof v, 'boolean', k);
  assert.ok(T.accelSec <= 0.2 && T.brakeSec <= T.accelSec);
  assert.ok(T.rollBufferSec >= 0.1 && T.rollBufferSec <= 0.3);
  assert.ok(T.missileBufferSec >= 0.1 && T.missileBufferSec <= 0.3);
  assert.ok(T.telegraphSec >= 0.5 && T.flakWarnSec >= 1);
  assert.ok(T.hitStopSec <= 0.1 && T.mercySec >= 0.8);
  assert.ok(T.sendHz <= 10);
  assert.ok(T.cannonRps * T.cannonDamage < L.R.hitBudget);
});

test('steering reaches full speed in accelSec, stops in brakeSec and stays inside the envelope', () => {
  const g = solo();
  fly(g, H, { mx: 1 });
  assert.ok(g.p.vx > 0 && g.p.x > 0, 'moves on the first step');
  fly(g, T.accelSec, { mx: 1 });
  assert.ok(Math.abs(g.p.vx - T.strafeMps) < 1e-6);
  fly(g, T.brakeSec + H);
  assert.equal(g.p.vx, 0);
  fly(g, 3, { mx: 1, my: 1 });
  assert.ok(g.p.x <= T.boxHalfWidthM && g.p.x > T.boxHalfWidthM - 1);
  assert.ok(g.p.y <= T.boxHalfHeightM && g.p.y > T.boxHalfHeightM - 1);
  fly(g, 0.3, { mx: -1 });
  assert.ok(g.p.roll < -0.5, 'banks into the turn');
});

test('flight is the same at 60 and 120 steps per second', () => {
  const a = solo(), b = solo();
  const inp = (g, t) => ({ mx: t < 0.4 ? 1 : -0.5, my: 0.5 });
  fly(a, 1, inp, 1 / 60); fly(b, 1, inp, 1 / 120);
  assert.ok(Math.abs(a.p.x - b.p.x) < 0.6 && Math.abs(a.p.y - b.p.y) < 0.6);
});

test('aimFor puts the reticle on the target', () => {
  const g = solo(), e = dummy(g, 'raider', [70, 40, 320]);
  fly(g, 1.5, () => aimAt(g, e));
  assert.ok(g.offAim(e) < 0.01);
  assert.equal(g.p.target, e);
});

test('locks take lockAcquireSec, survive a brief slip and expire after lockKeepSec', () => {
  const g = solo(), e = dummy(g);
  fly(g, T.lockAcquireSec * 0.6);
  assert.equal(g.locks.length, 0);
  e.home[0] = 400; fly(g, T.lockGraceSec * 0.5);
  assert.ok(e.acq > 0, 'grace keeps progress');
  e.home[0] = 0;
  const ev = fly(g, T.lockAcquireSec * 0.6);
  assert.equal(count(ev, 'lock'), 1);
  assert.equal(g.locks.length, 1);
  e.home[0] = 400;
  fly(g, T.lockKeepSec - 0.2);
  assert.equal(g.locks.length, 1);
  fly(g, 0.4);
  assert.equal(g.locks.length, 0);
  assert.equal(e.locks, 0);
});

test('a missile salvo homes, kills and scores; tough targets take several locks', () => {
  const g = solo(), e = dummy(g);
  fly(g, 0.4);
  const ammo = g.p.missiles;
  g.step(H, { missile: true });
  const ev = fly(g, 2);
  assert.equal(g.p.missiles, ammo - 1);
  assert.ok(e.dead);
  assert.equal(count(ev, 'kill'), 1);
  assert.equal(g.stats.kills, 1);
  assert.equal(g.score, L.KINDS.raider.pts);

  const h = solo(), big = dummy(h, 'bomber', [0, 20, 350]);
  fly(h, 2);
  assert.equal(h.locks.length, 3);
  h.step(H, { missile: true });
  fly(h, 2.5);
  assert.equal(big.hp, big.max - 3 * T.missileDamage);
  assert.equal(big.inbound, 0);
});

test('firing with nothing to hit refuses; an early second press is buffered', () => {
  const g = at(solo(), 5);
  for (const d of g.list) g.spawned.add(d.id);
  g.step(H, { missile: true });
  assert.equal(g.events.find(e => e.type === 'refuse').what, 'nolock');
  const h = solo(); dummy(h, 'bomber', [0, 20, 350]);
  fly(h, 0.5);
  h.step(H, { missile: true });
  fly(h, T.missileCooldownSec - T.missileBufferSec / 2);
  h.step(H, { missile: true });
  assert.equal(count(fly(h, T.missileBufferSec), 'salvo'), 1);
});

test('missiles trickle back when nearly dry', () => {
  const g = solo(); g.p.missiles = 0;
  fly(g, T.missileTrickleSec * 2 + 0.05);
  assert.equal(g.p.missiles, 2);
  withFlags({ missileTrickle: false }, () => { fly(g, 3); assert.equal(g.p.missiles, 2); });
});

test('cannon fires at cannonRps, a tap gives a short burst, and rounds kill', () => {
  const g = solo();
  fly(g, 1, { fire: true });
  assert.ok(Math.abs(g.stats.shots - T.cannonRps) <= 1);
  const n = g.stats.shots;
  fly(g, 0.2);
  g.step(H, { fireTap: true }); fly(g, 0.5);
  assert.ok(g.stats.shots - n >= 3);
  const h = solo(), e = dummy(h);
  fly(h, 1.5, { fire: true });
  assert.ok(e.dead);
  assert.ok(h.stats.hits >= L.KINDS.raider.hp / T.cannonDamage);
});

test('barrel roll shifts sideways, protects, cools down and buffers', () => {
  const g = at(solo(), 5);
  g.step(H, { roll: 1 });
  assert.equal(g.hurt(10, 'test'), false);
  fly(g, T.rollSec + 0.02);
  assert.ok(Math.abs(g.p.x - T.rollShiftM) < 0.01);
  assert.equal(g.p.rollT, -1);
  g.step(H, { roll: -1 });
  assert.equal(count(g.events.splice(0), 'refuse'), 1);
  fly(g, T.rollCooldownSec - 0.15);
  g.step(H, { roll: -1 });
  assert.equal(count(fly(g, 0.2), 'roll'), 1, 'buffered roll fires when ready');
});

test('enemy missiles hit a still jet from any bearing and are beaten by a roll', () => {
  for (const from of [[0, 20, 300], [100, 30, 400], [-80, -60, 1200], [50, 10, 200]]) {
    const g = at(solo(), 5);
    g.fireThreat(from, null);
    let t = 0;
    while (g.threats.length && t < 8) { g.updateThreats(H); t += H; }
    assert.equal(g.p.armor, T.armorMax - T.missileHitDamage, `from ${from}`);
    assert.ok(t > 0.9, 'leaves time to react');
  }
  const g = at(solo(), 5);
  const m = g.fireThreat([0, 20, 400], null);
  while (g.tti(m) > T.perfectDodgeSec * 0.8) g.updateThreats(H);
  g.step(H, { roll: 2 });
  const ev = g.events.splice(0);
  assert.ok(ev.find(e => e.type === 'dodge').perfect);
  assert.equal(g.stats.perfects, 1);
  assert.ok(g.score >= T.perfectPoints);
  fly(g, 2);
  assert.equal(g.p.armor, T.armorMax);
});

test('afterburner drains, speeds the scenery, multiplies score and outruns missiles', () => {
  const g = at(solo(), 5);
  g.fireThreat([0, 20, 600], null);
  const ev = fly(g, 1.2, { boost: true });
  assert.ok(g.p.boosting && g.p.boost < 0.9 && g.speed > L.CRUISE * 1.3);
  assert.equal(ev.find(e => e.type === 'dodge').label, 'OUTRUN');
  assert.equal(g.addScore(1000, true), 1000 * T.boostScoreMul);
  fly(g, 5, { boost: true });
  assert.equal(g.p.boosting, false);
  fly(g, 0.1);
  g.p.boost = 0;
  g.step(H, { boost: true });
  assert.equal(g.events.find(e => e.type === 'refuse').what, 'boost');
});

test('damage grants mercy, halves the chain and costs a jet at zero', () => {
  const g = at(solo(), 5);
  g.chain = 10; g.chainT = 3;
  assert.ok(g.hurt(20, 'test'));
  assert.equal(g.chain, 5);
  assert.equal(g.hurt(20, 'test'), false);
  fly(g, T.mercySec + 0.02);
  assert.ok(g.hurt(200, 'Flak from Cruiser'));
  assert.equal(g.p.armor, 5, 'one hit cannot take a healthy jet');
  g.p.invuln = 0;
  assert.ok(g.hurt(20, 'Flak from Cruiser'));
  assert.equal(g.lives, T.lives - 1);
  assert.equal(g.p.alive, false);
  fly(g, T.respawnSec + 1.5);
  assert.ok(g.p.alive && g.p.armor === T.armorMax && g.p.invuln > 0);
  const a = at(solo({ opts: { guard: true } }), 5);
  a.hurt(20, 'test');
  assert.equal(a.p.armor, T.armorMax - 20 * T.assistDamageMul);
});

test('losing the last jet ends the run once', () => {
  const g = at(solo(), 5);
  g.lives = 1; g.hurt(500, 'test');
  const ev = fly(g, 6);
  assert.equal(count(ev, 'over'), 1);
  assert.ok(g.over && !g.victory);
  assert.equal(g.addScore(100), 0);
});

test('the opening formation is harmless and attacks are telegraphed and rationed', () => {
  const g = solo({ opts: { god: true } });
  const grace = T.firstShotGraceSec * 1.6;
  assert.equal(count(fly(g, grace - 0.1, {}, 1 / 60), 'windup'), 0);
  const later = fly(g, 10, {}, 1 / 60).filter(e => e.type === 'windup');
  assert.ok(later.length > 0 && later.every(e => !e.e.def.calm));
  const h = solo({ stage: 2, opts: { god: true } });
  const windAt = new Map();
  let shots = 0;
  for (let i = 0; i < 60 * 60; i++) {
    h.step(1 / 60, {});
    assert.ok(h.enemies.filter(e => e.wind > 0).length <= T.maxAttackers + 1);
    for (const e of h.events.splice(0)) {
      if (e.type === 'windup') windAt.set(e.e.id, h.time);
      if (['enemyGun', 'incoming', 'flakWarn'].includes(e.type)) {
        shots++;
        assert.ok(h.time - windAt.get(e.e.id) >= T.telegraphSec - 0.02);
      }
    }
  }
  assert.ok(shots > 10);
});

test('pickups are drawn in and applied', () => {
  const g = at(solo(), 5);
  g.p.armor = 40;
  g.drop([10, 5, 200], 'repair');
  fly(g, 2);
  assert.equal(g.p.armor, 40 + T.repairAmount);
  g.p.missiles = 48;
  g.drop([0, 0, 100], 'ammo');
  fly(g, 1.5);
  assert.equal(g.p.missiles, T.missileMax);
});

test('shooting down a missile on a wingman is a save; overdrive frees missiles', () => {
  const g = at(new Game({ seed: 7 }), 15);
  fly(g, 0.1);
  const m = [...g.mates.values()][0];
  g.callCover(m);
  const t = g.threats.find(o => o.isCover);
  assert.ok(t);
  g.damage(t, 40);
  const ev = fly(g, 0.1);
  assert.equal(count(ev, 'saved'), 1);
  assert.equal(g.stats.saves, 1);
  g.w.link = L.R.linkMax - 1;
  g.submit([L.OP.LINK, 0, 0]);
  assert.equal(count(fly(g, 0.05), 'overdrive'), 1);
  assert.equal(g.addScore(100, true), 100 * T.overdriveScoreMul);
});

test('clearing a stage pays out, rearms and moves on', () => {
  const g = at(solo(), 67);
  g.joinedLate = false; g.p.missiles = 10; g.p.armor = 50;
  const ev = fly(g, 1.5);
  const c = ev.find(e => e.type === 'clear');
  assert.deepEqual(c.lines.map(l => l[0]), ['Stage clear', 'Untouched']);
  assert.equal(g.p.missiles, 10 + T.stageResupply);
  assert.equal(g.p.armor, 50 + T.stageRepair);
  fly(g, L.R.outroMs / 1000, {}, 1 / 30);
  assert.equal(g.n, 1);
});

test('the same seed and inputs replay identically', () => {
  const run = () => { const g = new Game({ seed: 99 }), a = new Autopilot(); fly(g, 30, () => a.input(g, 1 / 60), 1 / 60); return [g.score, g.stats.kills, g.p.x]; };
  assert.deepEqual(run(), run());
});

test('a full sortie can be won, and an idle pilot is shot down', () => {
  const g = new Game({ seed: 7 }), a = new Autopilot();
  const seen = new Set();
  for (let t = 0; t < 600 && !g.over; t += 1 / 60) {
    g.step(1 / 60, a.input(g, 1 / 60));
    for (const e of g.events) seen.add(e.type);
    g.events.length = 0;
    assert.ok(g.p.armor >= 0 && g.p.armor <= T.armorMax && g.p.missiles >= 0 && g.p.missiles <= T.missileMax);
    assert.ok(g.locks.length <= T.lockMaxOverdrive && g.lives <= T.maxLives);
  }
  assert.ok(g.victory, `stopped in stage ${g.n}`);
  assert.equal(g.stats.stages, 5);
  for (const k of ['lock', 'salvo', 'kill', 'dodge', 'saved', 'overdrive', 'objective', 'boss', 'core', 'clear']) assert.ok(seen.has(k), k);
  g.resumeEndless();
  fly(g, 12, {}, 1 / 30);
  assert.equal(g.n, 5);
  assert.equal(g.loop, 1);

  const idle = new Game({ seed: 7 });
  for (let t = 0; t < 300 && !idle.over; t += 1 / 30) { idle.step(1 / 30, {}); idle.events.length = 0; }
  assert.ok(idle.over && !idle.victory);
});

test('every fortress hardpoint is within reach of the reticle', () => {
  const g = at(solo({ stage: 4 }), 30);
  for (let t = 26; t < 140; t += 3) for (const d of g.list) if (L.KINDS[d.kind].boss) {
    const [x, y] = g.aimFor(L.enemyPos(d, t));
    assert.ok(Math.abs(x) < 1 && Math.abs(y) < 1, `${d.kind} at ${t}`);
  }
});

test('stick shaping and default bindings', () => {
  assert.deepEqual(shapeStick(0.05, 0.05), [0, 0]);
  const [x, y] = shapeStick(1, 0);
  assert.ok(Math.abs(x - 1) < 1e-9 && y === 0);
  const all = Object.values(DEFAULT_KEYS).flat();
  assert.equal(new Set(all).size, all.length);
  for (const [a] of ACTIONS) assert.ok(DEFAULT_KEYS[a].length);
});
