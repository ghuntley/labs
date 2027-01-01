import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../games/bunker-crawl/js/sim.js';
import * as H from '../../games/bunker-crawl/js/hero.js';
import { genLevel, flowField, findPath, walkable, MAX_FOES, MAX_CHESTS } from '../../games/bunker-crawl/js/level.js';
import { createBot, drive } from '../../games/bunker-crawl/js/bot.js';
import { addAlly, tele, inTele } from '../../games/bunker-crawl/js/ai.js';
import { CLASSES, COMMON, resolveSkill } from '../../games/bunker-crawl/js/classes.js';
import { ENEMIES, floorLevel } from '../../games/bunker-crawl/js/bestiary.js';
import { POWERS } from '../../games/bunker-crawl/js/stats.js';
import { T, STEP } from '../../games/bunker-crawl/js/tuning.js';
import { dist } from '../../games/bunker-crawl/js/util.js';

const run = (g, sec) => { for (let i = 0; i < Math.round(sec / STEP); i++) S.step(g); };
// An empty arena around the start of floor 1.
function arena(cls = 0, o = {}) {
  const h = o.hero || H.createHero({ cls, pet: 5 });
  const g = S.createGame(h, { floor: 1, seed: 5, ...o });
  g.foes = []; g.barrels = [];
  return g;
}
const dummy = (g, dx = 1.5, dz = 0, id = 'repo') => { const e = S.spawnFoe(g, id, g.p.x + dx, g.p.z + dz, { weak: 1000 }); e.speed = 0; e.cd = 1e9; return e; };
const events = (g, type) => g.events.filter(e => e.type === type);

test('floors are deterministic, connected and within network limits', () => {
  for (let f = 1; f <= 16; f++) for (const seed of [1, 77, 4242]) {
    const a = genLevel(seed, f);
    if (seed === 1) assert.deepEqual(genLevel(seed, f).foes, a.foes);
    assert.ok(a.foes.length > 5 && a.foes.length <= MAX_FOES && a.chests.length <= MAX_CHESTS);
    assert.equal(!!a.foes[0].boss, f % 3 === 0);
    const field = flowField(a, a.start.x, a.start.z, null, 1e9);
    for (const o of [a.exit, ...a.chests, ...a.foes]) {
      let ok = false;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (field[Math.floor(o.z + j) * a.M + Math.floor(o.x + i)] < 1e9) ok = true;
      assert.ok(ok, `floor ${f} seed ${seed}: unreachable ${o.id || 'spot'}`);
    }
  }
  const lv = genLevel(9, 4), path = findPath(lv, lv.start.x, lv.start.z, lv.exit.x, lv.exit.z);
  assert.ok(path.length && dist(path.at(-1), lv.exit) < 2);
});

test('movement reaches full speed quickly and stops sooner', () => {
  const g = arena(), p = g.p;
  g.input.mx = 1;
  run(g, T.move.accelSec + STEP);
  assert.ok(Math.abs(p.vx - T.move.runMps * (1 + p.s.moveSpd)) < 0.01);
  g.input.mx = 0; run(g, T.move.stopSec + STEP);
  assert.equal(p.vx, 0);
  g.input.mx = 1; run(g, 5);
  assert.ok(walkable(g.lv, p.x, p.z, 0.2), 'walls hold');
});

test('attacks land within the startup window and the third hit is a finisher', () => {
  const g = arena(), e = dummy(g);
  assert.ok(S.press(g, 'attack'));
  run(g, T.combat.startupSec + STEP * 2);
  assert.ok(e.hp < e.maxHp);
  g.input.attack = true; run(g, 1.5);
  assert.ok(events(g, 'cast').some(c => c.combo === 2));
});

test('input buffering honours its window and is cleared on pause', () => {
  const setup = () => { const g = arena(); dummy(g); S.press(g, 'attack'); return g; };
  // A dodge is never blocked by a basic attack.
  let g = setup(); assert.ok(S.press(g, 'dodge'));
  // During a dodge, a skill pressed inside the window fires afterwards.
  g = setup(); g.p.act = null; S.press(g, 'dodge');
  run(g, T.dodge.durSec * 0.25);
  assert.equal(S.press(g, 1), false); assert.ok(g.p.buf);
  run(g, 0.2); assert.ok(g.p.cds[1] > 0);
  // Too early: dropped.
  g = setup(); g.p.act = { kind: 'leap', t: 0, dur: 2, fired: true, tick() {} };
  S.press(g, 1); run(g, T.combat.bufferSec + 0.3); assert.equal(g.p.buf, null);
  // Pause clears it.
  g = setup(); S.press(g, 'dodge'); S.press(g, 1); S.clearInput(g); run(g, 0.5); assert.equal(g.p.cds[1], 0);
});

test('dodging grants invulnerability, spends charges and recharges', () => {
  const g = arena(), p = g.p, x0 = p.x;
  g.input.mx = 1; assert.ok(S.press(g, 'dodge')); g.input.mx = 0;
  assert.equal(S.hurtPlayer(g, 50, null), 0);
  assert.equal(events(g, 'perfect').length, 1);
  run(g, T.dodge.iframeSec + 0.05);
  assert.ok(p.x - x0 > T.dodge.distM * 0.8);
  assert.ok(S.hurtPlayer(g, 20, null) > 0);
  assert.equal(S.hurtPlayer(g, 20, null), 0, 'mercy window');
  run(g, T.combat.mercySec + 0.02);
  assert.ok(S.hurtPlayer(g, 20, null) > 0);
  S.press(g, 'dodge'); run(g, 0.4);
  assert.equal(S.press(g, 'dodge'), false);
  assert.equal(events(g, 'refuse').at(-1).why, 'charge');
  run(g, T.dodge.rechargeSec * 2 + 0.1);
  assert.equal(p.dodgeN, T.dodge.charges);
});

test('skills cost Moxie, respect cooldowns and chain', () => {
  const g = arena(), p = g.p; dummy(g);
  const m0 = p.moxie;
  assert.ok(S.press(g, 1)); assert.ok(p.moxie < m0 && p.cds[1] > 0);
  run(g, 0.5);
  assert.equal(S.press(g, 1), false); assert.equal(events(g, 'refuse').at(-1).why, 'cooldown');
  assert.ok(S.press(g, 0)); assert.equal(p.chain, 1);
  run(g, 1); p.cds[1] = 0; p.moxie = 0;
  assert.equal(S.press(g, 1), false); assert.equal(events(g, 'refuse').at(-1).why, 'moxie');
});

test('flasks heal, the last sliver saves once, and death drops recoverable scrip', () => {
  const g = arena(), p = g.p;
  assert.equal(S.press(g, 'flask'), false);
  p.hp = p.s.maxHp * 0.3; assert.ok(S.press(g, 'flask')); run(g, 1.5);
  assert.ok(p.hp > p.s.maxHp * 0.7);
  p.hp = p.s.maxHp; S.hurtPlayer(g, 1e6, null, { heavy: true });
  assert.equal(p.hp, 1); assert.ok(!p.dead);
  g.hero.scrip = 500; g.stats.scrip = 200; p.x += 2;
  S.hurtPlayer(g, 1e6, { name: 'Repo Goon' }, { heavy: true });
  assert.ok(p.dead); assert.equal(p.cause, 'Repo Goon'); assert.equal(S.press(g, 'attack'), false);
  S.respawn(g);
  assert.ok(!p.dead && p.hp === p.s.maxHp); assert.equal(g.hero.scrip, 400);
  run(g, 1); p.x = g.lost.x; p.z = g.lost.z; run(g, 0.1);
  assert.equal(g.hero.scrip, 500); assert.equal(g.lost, null);
});

test('every skill and mutator runs and does something', () => {
  const all = [...CLASSES.flatMap(c => c.skills), ...COMMON.skills];
  for (const sk of all) for (let m = -1; m < 3; m++) {
    const g = arena(Math.max(0, sk.cls), { god: true });
    const r = resolveSkill(sk.id, 3, m); g.p.s.skills[0] = r;
    const foes = [dummy(g, 2, 0), dummy(g, 2.5, 1), dummy(g, 3, -1)];
    for (const f of foes) { f.awake = true; f.state = 'chase'; }
    g.p.hp = g.p.s.maxHp * 0.5;
    assert.ok(S.press(g, 0, { x: foes[0].x, z: foes[0].z, e: foes[0] }), sk.id);
    run(g, 4);
    const did = foes.some(f => f.hp < f.maxHp) || g.p.buffs.length || g.p.barrier > 0 || g.p.hp > g.p.s.maxHp * 0.6 || events(g, 'buff').length;
    assert.ok(did, `${sk.name} / ${m}`);
    assert.ok(Number.isFinite(g.p.x + g.p.z + g.p.hp + g.stats.dealt), sk.id);
  }
});

test('every power survives a brawl', () => {
  const names = Object.keys(POWERS);
  for (let i = 0; i < names.length; i += 6) {
    const g = S.createGame(H.createHero({ cls: i % 6 }), { floor: 2, seed: 3, small: true, god: true });
    for (const n of names.slice(i, i + 6)) g.p.s.powers.add(n);
    const b = createBot();
    for (let k = 0; k < 60 * 25 && !g.done; k++) { drive(b, g); S.step(g); g.events.length = 0; }
    assert.ok(g.stats.kills > 0);
  }
});

test('every enemy attacks, telegraphs fairly and respects attack tokens', () => {
  for (const d of ENEMIES) {
    const g = arena(0, { god: true });
    const e = S.spawnFoe(g, d.id, g.p.x + 3, g.p.z); S.wake(g, e);
    let seen = 0;
    for (let i = 0; i < 60 * 12; i++) { S.step(g); for (const t of g.teles) assert.ok(t.dur >= T.enemy.minWindupSec - 1e-9, d.id); seen += events(g, 'windup').length; g.events.length = 0; if (d.boss && i === 300) e.hp = e.maxHp * 0.5; }
    assert.ok(seen > 0, d.id);
  }
  const g = arena(0, { god: true });
  for (let i = 0; i < 12; i++) S.wake(g, S.spawnFoe(g, 'repo', g.p.x + Math.cos(i) * 2, g.p.z + Math.sin(i) * 2));
  for (let i = 0; i < 300; i++) { S.step(g); assert.ok(g.tokens.melee <= T.enemy.meleeTokens); }
});

test('telegraph shapes', () => {
  const g = arena();
  assert.ok(inTele({ shape: 'circle', x: 0, z: 0, r: 2 }, 1, 1));
  assert.ok(!inTele({ shape: 'ring', x: 0, z: 0, r: 5, r0: 3 }, 1, 0));
  assert.ok(inTele({ shape: 'line', x: 0, z: 0, dir: 0, len: 10, w: 1 }, 0.5, 8));
  assert.ok(!inTele({ shape: 'line', x: 0, z: 0, dir: 0, len: 10, w: 1 }, 2, 8));
  assert.ok(inTele({ shape: 'cone', x: 0, z: 0, dir: 0, r: 5, arc: 1 }, 0, 4) && !inTele({ shape: 'cone', x: 0, z: 0, dir: 0, r: 5, arc: 1 }, 0, -4));
  tele(g, { x: g.p.x, z: g.p.z, r: 2, dur: 0.5, dmg: 30 });
  run(g, 0.45); assert.equal(g.p.hp, g.p.s.maxHp); run(g, 0.1); assert.ok(g.p.hp < g.p.s.maxHp);
});

test('clearing opens the lift; chests, shrines and notes pay out', () => {
  const g = S.createGame(H.createHero(), { floor: 2, seed: 8, god: true });
  Object.assign(g.p, g.lv.exit);
  S.press(g, 'use'); assert.ok(!g.done && events(g, 'locked').length);
  g.autoSalvage = -1;
  for (const o of [g.shrines[0], g.notes[0], g.chests[0]]) { if (!o) continue; g.p.x = o.x; g.p.z = o.z; assert.ok(S.press(g, 'use')); }
  assert.ok(g.chests[0].open && g.hero.lore > 0);
  run(g, 1.5); assert.ok(g.hero.bag.length > 0);
  assert.ok(!g.drops.some(d => d.k === 'item' && dist(d, g.chests[0]) < 3), 'chest loot comes to you');
  for (const e of g.roster) if (!g.open) S.killFoe(g, e);
  assert.ok(g.open && S.progressOf(g) <= 0.7);
  Object.assign(g.p, { x: g.lv.exit.x, z: g.lv.exit.z });
  S.press(g, 'use');
  assert.ok(g.done && g.score > 0); assert.equal(g.hero.cleared, 2); assert.equal(g.hero.best, g.score);
  assert.ok(H.validSave(H.pack(g.hero)));
});

test('AI crewmates fight and revive a downed player', () => {
  const g = arena(); const a = addAlly(g, 0);
  g.p.sliverAt = g.t; S.hurtPlayer(g, 1e6, null, { heavy: true });
  assert.ok(g.p.dead); run(g, T.death.reviveSec + 1.5);
  assert.ok(!g.p.dead);
  const e = dummy(g, 3, 0); S.wake(g, e); run(g, 4);
  assert.ok(e.hp < e.maxHp && !a.dead);
});

test('the same seed and inputs replay identically', () => {
  const play = () => { const g = S.createGame(H.createHero({ cls: 1 }), { floor: 1, seed: 21 }), b = createBot(); for (let i = 0; i < 1500; i++) { drive(b, g); S.step(g); g.events.length = 0; } return [g.p.x, g.p.z, g.p.hp, g.stats.kills, g.stats.dealt]; };
  assert.deepEqual(play(), play());
});

test('every class can clear the opening floors and the first boss', () => {
  for (const c of CLASSES) {
    const h = H.createHero({ cls: c.index, seed: 3 }); h.autoMods = true;
    for (const f of [1, 3]) {
      if (f === 3) { h.lv = Math.max(h.lv, floorLevel(3)); H.autoBuild(h, c.index % 3); }
      const g = S.createGame(h, { floor: f, seed: 100 + c.index, small: true }), b = createBot({ loot: false });
      for (let i = 0; i < 60 * 240 && !g.done && b.deaths < 5; i++) { drive(b, g); S.step(g); g.events.length = 0; }
      assert.ok(g.done, `${c.name} stuck on floor ${f} (${g.killed}/${g.total}, ${b.deaths} deaths)`);
      for (let i = h.bag.length - 1; i >= 0; i--) if (h.bag[i] && H.compare(h, h.bag[i]) > 0) H.equip(h, i);
    }
  }
});
