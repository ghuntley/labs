import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, blankInput, contract } from '../../games/html-fishgame/js/sim.js';
import { Pilot, Angler } from '../../games/html-fishgame/js/bot.js';
import { T, F, STEP_S } from '../../games/html-fishgame/js/tuning.js';
import * as C from '../../games/html-fishgame/js/content.js';
import * as I from '../../games/html-fishgame/js/island.js';
import { MOVES, FOE_STATES, isFoe, guarded } from '../../games/html-fishgame/js/foes.js';
import { blankSave, validSave, N_UP, N_SPECIES, MAX_SCORE } from '../../games/html-fishgame/js/save.js';
import * as Tide from '../../games/html-fishgame/js/tide.js';

const mk = (o = {}) => new Game({ seed: 5, skipIntro: true, noTide: true, ...o });
const run = (g, s, inp = {}, until) => {
  const ev = [];
  for (let i = 0, n = Math.round(s / STEP_S); i < n; i++) {
    g.step(STEP_S, { ...blankInput(), ...(typeof inp === 'function' ? inp(g) : inp) });
    ev.push(...g.events.splice(0));
    if (until?.(g)) break;
  }
  return ev;
};
const has = (ev, t) => ev.some(e => e.type === t);
const rich = (g, n = 100000) => { g.earn(n); g.events.length = 0; return g; };
function castOut(g, hold = 1.2) { run(g, hold, { fire: true }); run(g, 3, {}, g => g.line.st === 'wait'); assert.equal(g.line.st, 'wait'); }
function hookOne(g, force) { g.force = [force]; castOut(g); run(g, 5, {}, g => g.line.st === 'bite'); g.press('fire'); assert.equal(g.line.st, 'reel'); }
const reelIn = g => run(g, 30, g => ({ fire: g.line.ten < 0.6 && g.line.mode !== 'surge', mx: g.line.mode !== 'calm' ? -g.line.side : 0 }), g => g.line.st !== 'reel');
const aim = (g, f, k = 0.5) => { g.p.yaw = Math.atan2(f.x - g.p.x, f.z - g.p.z); g.p.pitch = Math.atan2(f.y + f.h * k - g.eye, Math.hypot(f.x - g.p.x, f.z - g.p.z)); };
const foeAhead = (g, id = 'snapper', d = 4, o = {}) => g.spawnFoe(id, g.p.x, g.p.z + d, { now: true, ...o });

test('catalogue and save schema agree', () => {
  assert.equal(C.SPECIES.length, N_SPECIES); assert.equal(Tide.N_SP, N_SPECIES);
  assert.deepEqual(C.UP_IDS.map(C.maxLevel), N_UP);
  assert.deepEqual(C.GUNS.map(g => g.name), ['Pistol', 'SMG', 'AK47', 'MG45', 'Minigun']);
  assert.equal(C.CAST_M.length, C.maxLevel('cast') + 1);
  for (let i = 1; i < C.GUNS.length; i++) { assert.ok(C.gunDps(C.GUNS[i]) > C.gunDps(C.GUNS[i - 1])); assert.ok(C.GUNS[i].cost > C.GUNS[i - 1].cost); }
  for (const s of C.SPECIES) assert.ok(C.STYLES[s.style], s.id);
  assert.ok(Object.keys(MOVES).length <= 16 && FOE_STATES.length <= 16);
});

test('saves are closed, bounded and small', () => {
  const s = blankSave(); assert.ok(validSave(s));
  for (const bad of [null, [], {}, { ...s, x: 1 }, { ...s, c: 5 }, { ...s, g: 2 }, { ...s, w: 1 }, { ...s, u: [9, 0, 0, 0, 0, 0] }, { ...s, r: MAX_SCORE + 1 }, { ...s, o: 7 }, { ...s, c: -1 }]) assert.equal(validSave(bad), false);
  const big = { c: 99_999_999, e: 999_999_999, u: N_UP.slice(), g: 31, w: 4, k: 31, b: 1e6, l: new Array(54).fill(1e7), z: new Array(5).fill(1e7), s: 63, t: new Array(5).fill(1e8), r: MAX_SCORE, q: 1e7, o: 6 };
  assert.ok(validSave(big)); assert.ok(JSON.stringify(big).length < 3000);
});

test('movement: quick start, quicker stop, same at any step rate', () => {
  const g = mk(); const x0 = g.p.x;
  run(g, 0.5, { mx: 1 });
  assert.ok(Math.abs(Math.hypot(g.p.vx, g.p.vz) - T.runMps) < 0.01);
  assert.ok(g.p.x < x0, 'screen right is -x when facing +z');
  run(g, T.stopS + 0.03); assert.equal(Math.hypot(g.p.vx, g.p.vz), 0);
  const dist = hz => { const q = mk(); const a = q.p.x; for (let i = 0; i < hz; i++) q.step(1 / hz, { ...blankInput(), mx: 1 }); return a - q.p.x; };
  assert.ok(Math.abs(dist(30) - dist(144)) < 0.15);
});

test('jump height, variable height, buffering and coyote time', () => {
  const apex = hold => { const g = mk(), y0 = g.p.y; let m = 0; g.press('jump'); run(g, 1.5, () => { m = Math.max(m, g.p.y - y0); return { jump: hold }; }); return m; };
  assert.ok(Math.abs(apex(true) - T.jumpHeightM) < 0.12, String(apex(true)));
  assert.ok(apex(false) < apex(true) * 0.7);
  const buffered = lead => {
    const probe = mk(); probe.press('jump'); let n = 0; run(probe, 2, { jump: true }, q => { n++; return q.p.ground; });
    const h = mk(); h.press('jump'); run(h, n * STEP_S - lead, { jump: true }); h.press('jump');
    return run(h, lead + 0.1, { jump: true }).some(e => e.type === 'jump');
  };
  assert.ok(buffered(T.jumpBufferMs / 1000 - 0.04)); assert.ok(!buffered(T.jumpBufferMs / 1000 + 0.08));
  const coyote = late => { const g = mk(); run(g, 0.05); g.p.ground = false; g.p.y += 3; g.p.cut = true; run(g, late); g.press('jump'); return has(run(g, STEP_S, { jump: true }), 'jump'); };
  assert.ok(coyote(0.05)); assert.ok(!coyote(0.2));
});

test('dodge moves, grants mercy frames and respects its cooldown', () => {
  const g = mk(); run(g, STEP_S); const x0 = g.p.x;
  g.inp = { ...blankInput(), mx: 1 }; g.press('dash');
  run(g, T.dashS, { mx: 1 }); assert.ok(x0 - g.p.x > 2.5);
  assert.equal(g.hurt(g.p, 10, null), false); assert.ok(has(g.events, 'perfectDodge'));
  g.slow = 0; g.p.dashCd = 0.6;
  g.press('dash'); assert.ok(!has(run(g, 0.3), 'dash'));
  // pressed just before the cooldown ends, it still fires
  run(g, 2, {}, g => g.p.dashCd < 0.1); g.press('dash'); assert.ok(has(run(g, 0.2), 'dash'));
  run(g, 2); g.p.dashCd = 0.1; g.press('dash'); g.clearInput(); assert.ok(!has(run(g, 0.3), 'dash'), 'pause clears the buffer');
});

test('the sea and scenery keep the angler on the island', () => {
  const g = mk(); run(g, 8, { mz: 1 }); assert.ok(I.ground(g.p.x, g.p.z) > -T.maxWadeM - 0.05);
  for (const c of I.PROPS.caches) assert.ok(!I.blocked(c.x, c.z, 0.5) && I.ground(c.x, c.z) > 0, c.name);
  for (const s of I.SPOTS) assert.ok(!I.blocked(s.x, s.z, 0.5));
});

test('longer throws reach deeper water, capped by the bobber owned', () => {
  for (let t = 0; t < 5; t++) {
    const g = mk(); g.save.u[2] = t; g.refresh();
    assert.equal(g.preview(g.st.castM).zone, t);
    assert.equal(g.preview(g.castDist(0, 0)).zone, t, 'a tap also reaches');
  }
  const g = mk(); const far = g.preview(60); assert.equal(far.zone, 0); assert.ok(far.capped);
  g.p.yaw = Math.PI; run(g, 0.5, { fire: true }); const ev = run(g, 0.1);
  assert.ok(ev.some(e => e.type === 'refuse' && e.why === 'land')); assert.equal(g.line.st, 'idle');
});

test('cast, hook, reel and bank a calm fish', () => {
  const g = mk(); hookOne(g, { id: 'snapper', hostile: false, golden: false });
  assert.ok(g.line.perfect);
  assert.ok(has(reelIn(g), 'yank'));
  const ev = run(g, 6); const c = ev.find(e => e.type === 'caught');
  assert.ok(c && c.first && !c.killed);
  assert.equal(g.save.c, c.value); assert.equal(g.shownCoins, c.value); assert.equal(g.save.l[2], 1); assert.ok(validSave(g.save));
});

test('hook timing windows', () => {
  const at = d => { const g = mk(); g.force = ['snapper']; castOut(g); run(g, 5, {}, g => g.line.st === 'bite'); run(g, d); g.press('fire'); return g.line; };
  assert.equal(at(T.hookPerfectS - 0.05).perfect, true);
  assert.equal(at(T.hookPerfectS + 0.05).perfect, false);
  assert.equal(at(T.hookWindowS - 0.05).st, 'reel');
  assert.notEqual(at(T.hookWindowS + 0.05).st, 'reel');
  const g = mk(); castOut(g); run(g, 0.5); g.line.biteAt = 9; g.line.nibbling = 0; g.press('fire'); assert.equal(g.line.st, 'idle');
});

test('holding through every surge snaps the line; a stronger pole and quicker wrists help', () => {
  const g = mk(); hookOne(g, { id: 'coela', hostile: false });
  assert.ok(has(run(g, 20, { fire: true }, g => g.line.st !== 'reel'), 'snap'));
  run(g, 0.5, { fire: true }); assert.equal(g.line.st, 'idle', 'no recast until released');
  const time = lv => { const q = mk(); q.save.u[4] = lv; q.refresh(); hookOne(q, { id: 'snapper', hostile: false }); let n = 0; run(q, 30, q => { n++; return { fire: q.line.ten < 0.6 }; }, q => q.line.st !== 'reel'); return n; };
  assert.ok(time(5) < time(0) * 0.8);
  const a = mk({ assistReel: true }); a.force = [{ id: 'tuna', hostile: false }]; castOut(a);
  assert.ok(has(run(a, 40, {}, g => g.stats.catches > 0), 'caught'));
});

test('first catch is calm, second stands up; streaks are bounded', () => {
  const g = new Game({ seed: 3 });
  assert.equal(g.rollCatch(0, false, 0).hostile, false);
  g.taught = 1; const c = g.rollCatch(0, false, 0); assert.ok(c.hostile && c.gentle);
  g.streak = { calm: T.maxCalmStreak, fight: 0 }; assert.equal(g.rollHostile(C.SP.snapper), true);
  g.streak = { calm: 0, fight: T.maxFightStreak }; assert.equal(g.rollHostile(C.SP.snapper), false);
});

test('a hostile catch stands up, draws the gun and pays extra when knocked out', () => {
  const g = mk({ god: true, holdFire: true }); hookOne(g, { id: 'snapper', hostile: true, golden: false }); reelIn(g);
  const ev = run(g, 6, {}, g => g.fish.some(isFoe));
  assert.ok(has(ev, 'twitch') && has(ev, 'rise')); assert.equal(g.p.held, 'gun');
  const f = g.fish[0];
  const ev2 = run(g, 10, g => { aim(g, f); return { fire: true }; }, () => f.st === 'dead');
  const c = ev2.find(e => e.type === 'caught'); assert.ok(c.killed); assert.ok(c.value > f.c.value);
  run(g, 3); assert.equal(g.p.held, 'rod', 'gun is put away afterwards');
});

test('every gun fires, empties and reloads', () => {
  C.GUNS.forEach((G, i) => {
    const g = mk({ holdFire: true }); g.save.g = 31; g.press('gun', i); run(g, 0.3);
    const ev = run(g, G.mag / G.rps + (G.spinS || 0) + 0.5, { fire: true }, g => g.p.reloadT > 0);
    assert.equal(ev.filter(e => e.type === 'shot').length, G.mag, G.id);
    assert.ok(has(run(g, G.reloadS + 0.1), 'reloaded')); assert.equal(g.p.ammo[i], G.mag);
  });
  const g = mk(); g.press('gun', 3); assert.equal(g.p.held, 'rod');
});

test('headshots and damage training hit harder; frontal armour soaks', () => {
  const hit = (k, lv = 0) => { const g = mk({ assist: 'off' }); g.save.u[3] = lv; g.refresh(); const f = foeAhead(g, 'tuna'); f.cd = 9; g.press('gun'); run(g, 0.3); aim(g, f, k); return run(g, STEP_S, { fire: true }).find(e => e.type === 'hit'); };
  const body = hit(0.3), head = hit(0.85);
  assert.ok(body && !body.crit && head.crit); assert.ok(Math.abs(head.dmg / body.dmg - T.critK) < 0.01);
  assert.ok(Math.abs(hit(0.3, 2).dmg / body.dmg - 1.3) < 0.01);
  const g = mk(); const f = foeAhead(g, 'crab'); f.yaw = 0;
  assert.ok(guarded(f, f.x, f.z + 5)); assert.ok(!guarded(f, f.x, f.z - 5));
});

test('every attack is telegraphed and every species can fight', () => {
  for (const [id, m] of Object.entries(MOVES)) assert.ok(m.wind * 0.85 >= 0.38, id);
  for (const s of C.SPECIES) {
    if (s.raid) continue;
    const g = mk({ god: true, omniscient: true }); const f = g.spawnFoe(s.id, g.p.x + 3, g.p.z - 5);
    const ev = run(g, 12);
    assert.ok(has(ev, 'wind') && has(ev, 'act'), s.id);
    assert.ok(Number.isFinite(f.x + f.y + f.z));
  }
});

test('harm, mercy, the last sliver, going down and winning the purse back', () => {
  const g = rich(mk({ at: { x: 4, z: 14, yaw: 0 } }), 200);
  assert.ok(g.hurt(g.p, 10, null)); assert.ok(!g.hurt(g.p, 10, null));
  run(g, T.mercyS + 0.05); g.hurt(g.p, 500, null); assert.ok(g.p.hp > 0 && !g.p.down);
  run(g, T.mercyS + 0.05); g.hurt(g.p, 500, null); assert.ok(g.p.down);
  g.press('jump'); assert.ok(g.p.down, 'no instant skip');
  const ev = run(g, T.downS + 0.1); assert.ok(has(ev, 'respawn')); assert.equal(g.p.hp, g.st.maxHp);
  const purse = g.drops.find(d => d.kind === 'purse'); assert.equal(g.save.c, 200 - purse.n);
  g.p.x = purse.x; g.p.z = purse.z; run(g, 0.1); assert.equal(g.save.c, 200);
});

test('shop: upgrades, guns, lures and snacks', () => {
  const g = mk(); assert.equal(g.buy('cast'), 'poor'); assert.equal(g.buyGun(1), 'poor');
  rich(g);
  for (const id of C.UP_IDS) { for (let i = 0; i < C.maxLevel(id); i++) assert.equal(g.buy(id), 'ok'); assert.equal(g.buy(id), 'max'); }
  assert.equal(g.st.maxHp, 250); assert.equal(g.p.hp, 250);
  for (let i = 1; i < 5; i++) assert.equal(g.buyGun(i), 'ok');
  assert.equal(g.buyGun(2), 'owned'); assert.equal(g.p.gun, 2);
  assert.equal(g.buyLure(1), 'locked'); g.save.z[0] = C.CHAMP_NEED; assert.equal(g.buyLure(1), 'ok'); assert.equal(g.buyLure(1), 'locked');
  assert.equal(g.rollCatch(2, false, 0).sp, C.SP.champ0.i);
  assert.equal(g.buySnack(), 'full'); g.p.hp = 10; assert.equal(g.buySnack(), 'ok');
  assert.ok(g.lureInfo(6).lock); g.save.k = 7; assert.equal(g.lureInfo(6).lock, '');
  assert.ok(validSave(g.save));
});

test('beating champions and the legend is recorded', () => {
  const g = mk({ god: true }); g.save.o = 1;
  const f = g.spawnFoe('champ0', 0, 18, { now: true, c: { lure: 1 } }); g.damage(f, 1e9, { by: g.me });
  assert.equal(g.save.k, 1); assert.equal(g.save.o, 0);
  const b = g.spawnFoe('boss', 0, 18, { now: true }); g.damage(b, 1e9, { by: g.me });
  assert.ok(g.won); assert.equal(g.save.b, 1);
});

test('frenzy gives endless ammo for a while', () => {
  const g = mk({ holdFire: true }); g.press('frenzy'); assert.equal(g.p.frenzyT, 0);
  g.addFrenzy(100); g.press('frenzy'); assert.equal(g.p.held, 'gun');
  const ev = run(g, T.frenzyS - 0.5, { fire: true }); assert.ok(has(ev, 'frenzyWarn')); assert.ok(ev.filter(e => e.type === 'shot').length > 12);
  assert.ok(has(run(g, 1), 'frenzyEnd'));
});

test('interactions: shop, stash, board and campfire', () => {
  const g = mk(); const go = (x, z) => { g.p.x = x; g.p.z = z; g.p.y = I.ground(x, z); };
  go(...I.COUNTER_AT); assert.equal(g.near().kind, 'shop'); g.press('use'); assert.ok(has(run(g, STEP_S), 'shop'));
  const c = I.PROPS.caches[0]; go(c.x, c.z); g.press('use'); assert.equal(g.save.c, c.v); assert.notEqual(g.near()?.kind, 'cache');
  go(I.TROPHY.x, I.TROPHY.z + 2); assert.equal(g.near().kind, 'log');
  go(I.CAMP.x - 2, I.CAMP.z); g.p.hp = 20; g.press('use'); assert.equal(g.p.hp, g.st.maxHp);
});

test('King Krab rises with the tide and pays those who fight', () => {
  const g = mk({ god: true, noTide: false });
  for (let i = 0; i < Tide.TIDE_MAX; i++) g.feedTide(1);
  assert.ok(has(run(g, Tide.RAID_WARN_MS / 1000 + 0.2), 'raidStart'));
  for (let i = 0; i < 100 && g.raid; i++) { g.damage(g.raid, g.power, { by: g.me }); run(g, 0.2); }
  assert.equal(g.raid, null); assert.equal(g.stats.raids, 1); assert.ok(g.save.c > 0);
});

test('local anglers fish, fight and pick the player up', () => {
  const g = mk({ noTide: false }); const a = new Angler(g, 0); a.forceHostile = true;
  const ev = run(g, 40, () => { a.step(STEP_S); return {}; });
  assert.ok(has(ev, 'allyYank') && has(ev, 'allyShot'));
  g.p.x = a.x + 3; g.p.z = a.z; g.knockDown('test');
  assert.ok(has(run(g, 6, () => { a.step(STEP_S); return {}; }, g => !g.p.down), 'revived'));
  a.remove(); assert.equal(g.allies.size, 0);
});

test('contracts are always completable', () => {
  for (let n = 0; n < 60; n++) for (let t = 0; t < 5; t++) { const c = contract(n, t); assert.ok(c.need > 0 && c.pay > 0 && c.text); }
});

test('same seed, same session', () => {
  const play = () => { const g = new Game({ seed: 9 }), b = new Pilot(); for (let i = 0; i < 3600; i++) { g.step(STEP_S, b.drive(g, STEP_S)); g.events.length = 0; } return JSON.stringify([g.save, g.p.x, g.stats]); };
  assert.equal(play(), play());
  assert.ok(Object.values(F).every(v => v === true));
});

test('an autopilot can play from nothing to beating Ol\' Chompers', () => {
  const g = new Game({ seed: 2 }), b = new Pilot({ skill: 0.7 });
  for (let i = 0; i < 60 * 60 * 45 && !g.won; i++) { g.step(STEP_S, b.drive(g, STEP_S)); g.events.length = 0; }
  assert.ok(g.won, `stopped at ${JSON.stringify(g.save.u)}`);
  assert.ok(g.champs >= C.BOSS_NEED); assert.ok(validSave(g.save));
});
