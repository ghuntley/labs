// Movement, weapons and the timing rules behind them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Level } from '../../games/electric-sheep-fps/core/world.js';
import { Sim, idleInput } from '../../games/electric-sheep-fps/core/sim.js';
import { T, ON, WEAPONS, KITS, FOES, DIFFICULTY } from '../../games/electric-sheep-fps/core/tuning.js';
import { shapeStick, DEFAULT_KEYS, ACTIONS } from '../../games/electric-sheep-fps/js/input.js';
import { QUALITY, TIERS, autoQuality, lowerTier, renderScale, Governor } from '../../games/electric-sheep-fps/js/gfx/quality.js';

const DT = 1 / 60;
const inp = o => ({ ...idleInput(), ...o });
function arena(kit = 'laser', o = {}) {
  const L = new Level('t'); L.room(-30, -30, 30, 30, { open: true, h: 30 }); L.zone('-', [0, 12], [8, 12], [-8, 12]); L.build();
  const s = new Sim(L, { seed: 3, ...o }); s.place(0, 0, 0); s.kit(kit); s.swapT = 0; return s;
}
const run = (s, sec, o = {}, dt = DT) => { for (let i = 0; i < Math.round(sec / dt); i++) s.step(dt, inp(o)); };
const count = (s, t) => s.events.filter(e => e.t === t).length;
const aim = (s, f, dy = 0) => { const c = s.center(f), p = s.p; p.yaw = Math.atan2(c[0] - p.x, c[2] - p.z); p.pitch = Math.atan2(c[1] + dy - s.eyeY, Math.hypot(c[0] - p.x, c[2] - p.z)); };

test('movement reaches speed quickly and stops sooner, at any frame rate', () => {
  const far = [];
  for (const hz of [30, 60, 144]) {
    const s = arena(); run(s, T.accelSec + 2 / hz, { mz: 1 }, 1 / hz); assert.ok(Math.abs(s.p.speed - T.walkMps) < 0.05);
    const z = s.p.z; run(s, 1, { mz: 1 }, 1 / hz); far.push(s.p.z - z);
    run(s, T.stopSec + 2 / hz, {}, 1 / hz); assert.ok(s.p.speed < 0.05);
  }
  assert.ok(Math.max(...far) - Math.min(...far) < 0.05);
  const s = arena(); run(s, 1, { mx: 1 }); assert.ok(s.p.x < -3, 'right is -x when facing +z');
});

test('a jump peaks at its tuned height', () => {
  for (const hz of [60, 144]) { const s = arena(); s.step(1 / hz, inp({ jump: true })); let top = 0; for (let i = 0; i < hz; i++) { s.step(1 / hz, inp()); top = Math.max(top, s.p.y); } assert.ok(Math.abs(top - T.jumpHeightM) < 0.06, `${top}`); assert.ok(s.p.ground); }
});

test('coyote time and jump buffering forgive near misses only', () => {
  const off = air => { const s = arena(); Object.assign(s.p, { ground: false, y: 2, vy: 0, air, jumped: false }); s.step(DT, inp({ jump: true })); return count(s, 'jump'); };
  assert.equal(off(T.coyoteMs / 1000 - 0.04), 1); assert.equal(off(T.coyoteMs / 1000 + 0.04), 0);
  const s = arena(); s.step(DT, inp({ jump: true })); s.step(DT, inp({ jump: true })); assert.equal(count(s, 'jump'), 1, 'no double jump');
  const land = early => { const q = arena(); Object.assign(q.p, { ground: false, y: 0.5, vy: -5, air: 1, jumped: true }); q.p.jumpBuf = T.jumpBufferMs / 1000 - early; run(q, 0.3); return count(q, 'jump'); };
  assert.equal(land(0), 1); assert.equal(land(T.jumpBufferMs / 1000 - 0.03), 0);
});

test('a dodge covers ground, protects briefly and cools down', () => {
  const s = arena(); s.step(DT, inp({ dash: true })); assert.equal(s.hurt(10), false);
  run(s, T.dashSec); assert.ok(s.p.z > T.dashMps * T.dashSec * 0.8);
  s.step(DT, inp({ dash: true })); assert.equal(count(s, 'dash'), 1);
  run(s, T.dashCooldownSec); s.step(DT, inp({ dash: true })); assert.equal(count(s, 'dash'), 2);
  const calm = arena('none'); calm.step(DT, inp({ dash: true })); assert.equal(count(calm, 'dash'), 0);
});

test('an early trigger pull is remembered for a moment', () => {
  const w = WEAPONS.revolver, pull = early => { const s = arena('revolver'); s.step(DT, inp({ fireP: true })); run(s, w.rateSec - early); s.step(DT, inp({ fireP: true })); run(s, early + 0.05); return count(s, 'fire'); };
  assert.equal(pull(T.fireBufferMs / 1000 - 0.06), 2); assert.equal(pull(T.fireBufferMs / 1000 + 0.1), 1);
});

test('every weapon fires, empties and reloads', () => {
  for (const [kit, ids] of Object.entries(KITS)) ids.forEach((id, i) => {
    const s = arena(kit), w = WEAPONS[id]; s.select(i); run(s, T.swapSec + 0.05); s.events.length = 0;
    for (let t = 0; t < (w.mag || 5) * w.rateSec + 0.2 && (!w.mag || s.arm.ammo > 0); t += DT) s.step(DT, inp({ fire: true, fireP: true }));
    assert.ok(count(s, 'fire') > 0, id);
    if (!w.mag) return;
    assert.equal(count(s, 'fire'), w.mag, id); run(s, w.rateSec + T.autoReloadSec + w.reloadSec + 0.2); assert.equal(s.arm.ammo, w.mag, id);
  });
});

test('head shots hurt more and kills score', () => {
  const s = arena('laser', { assist: false }), f = s.spawn('fighter', 0, 8); f.frozen = 99;
  aim(s, f); s.step(DT, inp({ fireP: true })); const body = f.max - f.hp; assert.equal(body, WEAPONS.laser.dmg);
  run(s, 0.5); aim(s, f, f.d.h * 0.38 - 0.2); s.step(DT, inp({ fireP: true })); assert.equal(f.max - f.hp - body, WEAPONS.laser.dmg * T.headMult);
  const g = s.spawn('gunner', 3, 8); s.damage(g, 999, true, {}, 'me'); assert.ok(g.dead); assert.equal(s.stats.kills, 1); assert.equal(s.stats.score, FOES.gunner.score + 25);
});

test('wounds heal after a pause and one blow cannot fell a healthy player', () => {
  const s = arena(); s.calm = false; s.hurt(500); assert.ok(!s.p.dead && s.p.hp > 0);
  assert.equal(s.hurt(1), false, 'mercy'); run(s, T.regenDelaySec - 0.2); const low = s.p.hp; assert.ok(low < 10);
  run(s, 1.2); assert.ok(s.p.hp > low + 10);
  run(s, 10); assert.equal(s.p.hp, T.maxHp);
  s.p.hp = 5; s.hurt(50, { x: 1, z: 0, d: FOES.drone }); assert.ok(s.p.dead); assert.equal(s.events.at(-1).by, 'Drone');
  s.revive(); assert.ok(!s.p.dead && s.p.hp === T.maxHp);
  const soft = arena('laser', { diff: 'story' }), hard = arena('laser', { diff: 'hard' }); soft.hurt(20); hard.hurt(20); assert.ok(soft.p.hp > hard.p.hp);
});

test('enemies warn before they strike, take turns and miss their first shot', () => {
  for (const [k, d] of Object.entries(FOES)) { assert.ok(d.windSec >= 0.4, k); assert.ok(d.looks || d.model, k); }
  const s = arena('full', { god: true }); s.startFight(Array(8).fill('gunner')); let most = 0;
  for (let i = 0; i < 60 * 15; i++) { s.step(DT, inp()); most = Math.max(most, s.tokens(false)); assert.ok(s.alive <= T.maxAlive); }
  assert.ok(most > 0 && most <= T.rangedTokens); assert.ok(count(s, 'shoot') > 0);
  const first = s.events.findIndex(e => e.t === 'shoot'); assert.ok(s.events.slice(0, first).some(e => e.t === 'wind'));
  const q = arena(), f = q.spawn('gunner', 0, 10); q.loose(f, q.p); run(q, 1); assert.equal(q.p.hp, T.maxHp);
});

test('every kind of enemy can reach and hurt a player who stands still', () => {
  for (const k of Object.keys(FOES)) { const s = arena(); s.startFight([k]); for (let i = 0; i < 30 * 25 && s.p.hp === T.maxHp; i++) s.step(1 / 30, inp()); assert.ok(s.p.hp < T.maxHp, k); }
});

test('stasis freezes what is near and then recharges', () => {
  const s = arena('laser', { stasis: true }), f = s.spawn('rusher', 0, 6); s.step(DT, inp({ stasis: true }));
  const z = f.z; run(s, T.stasisSec - 0.5); assert.equal(f.z, z); run(s, 1.5); assert.ok(f.z < z);
  s.step(DT, inp({ stasis: true })); assert.equal(count(s, 'stasis'), 1);
});

test('a fight ends when the last enemy falls', () => {
  const s = arena('full', { god: true }); s.startFight(['gunner', 'drone', 'rusher'], undefined, T.waveScale); const n = s.fight.total; assert.equal(n, Math.round(3 * T.waveScale));
  for (let i = 0; i < 60 * 30 && s.fight; i++) { s.step(DT, inp()); for (const f of s.foes) s.damage(f, 9999, false, {}, 'me'); }
  assert.equal(s.fight, null); assert.equal(s.stats.kills, n); assert.equal(count(s, 'clear'), 1); assert.ok(s.events.find(e => e.t === 'kill' && e.last));
});

test('tuning, bindings and sticks', () => {
  for (const [k, v] of Object.entries(T)) assert.ok(Number.isFinite(v), k);
  assert.ok(Object.values(ON).every(v => typeof v === 'boolean')); assert.ok(DIFFICULTY.story.dmg < DIFFICULTY.normal.dmg);
  const seen = new Set(); for (const [a] of ACTIONS) for (const c of DEFAULT_KEYS[a]) { assert.ok(!seen.has(c), c); seen.add(c); }
  assert.deepEqual(shapeStick(0.1, 0.1), [0, 0]); const [x, y] = shapeStick(1, 0); assert.ok(Math.abs(x - 1) < 1e-9 && y === 0);
});

test('quality tiers scale cost and the governor trades pixels for frames', () => {
  for (const t of TIERS.slice(1)) { const q = QUALITY[t]; for (const k of ['pom', 'ao', 'contact', 'vol', 'bloom', 'shadow', 'dof']) assert.ok(q[k], `${t} ${k}`); }
  assert.equal(autoQuality({ gpu: 'SwiftShader' }), 'min'); assert.equal(autoQuality({ gpu: 'Mali-G52', mobile: true }), 'low'); assert.equal(autoQuality({ gpu: 'NVIDIA' }), 'high');
  assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true, side: 400, cap: 'low' }), 'low'); assert.equal(lowerTier('low'), 'low'); assert.equal(lowerTier('low', true), 'min');
  assert.ok(renderScale(QUALITY.low, 390, 844, 3) ** 2 * 390 * 844 <= QUALITY.low.maxPx + 1);
  const g = new Governor(); let r = null; for (let i = 0; i < 2000 && r !== 'lower'; i++) r = g.sample(0.06 + (i % 2) * 0.01); assert.equal(r, 'lower');
});
