import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../games/barking-bestie/js/combat.js';
import { B, BARS, ITEMS, TAG, freshState, timeFactor } from '../../games/barking-bestie/js/sim.js';
import * as C from '../../games/barking-bestie/js/content.js';
import { BOSSES, bossInfo } from '../../games/barking-bestie/js/bosses.js';
import { T, E } from '../../games/barking-bestie/js/tuning.js';
import { Bot } from '../../games/barking-bestie/js/bot.js';
import { stage, STAGES } from '../../games/barking-bestie/js/stage.js';
import { encode, decode, pack, validSave, EMPTY, MAX_CODE, rank, validRank } from '../../games/barking-bestie/js/save.js';
import { fmt } from '../../games/barking-bestie/js/util.js';

const run = (g, sec, dt = 0.05) => { for (let t = 0; t < sec - 1e-9; t += dt) g.step(dt); };
const quiet = g => { g.quiet = true; return g; };
const finite = (o, path = 's') => { if (typeof o === 'number') assert.ok(Number.isFinite(o), path); else if (o && typeof o === 'object') for (const k in o) finite(o[k], `${path}.${k}`); };

test('content tables are complete and consistent', () => {
  assert.equal(BOSSES.length, 100);
  assert.equal(new Set(BOSSES.map(b => b.name)).size, 100);
  for (let n = 1; n <= E.maxBoss; n++) { const b = bossInfo(n); assert.ok(b.name && b.taunt && b.prop, `boss ${n}`); }
  assert.equal(C.ZONES.length, C.SETS.length);
  assert.ok(C.ZONES.reduce((n, z) => n + z.mobs.length + 1, 0) >= 60);
  assert.ok(C.FEATURES.length < 31 && C.ACH.length < 52);
  const known = fx => Object.keys(fx).forEach(k => assert.ok(C.STATS[k], k));
  for (const s of C.SETS) { assert.equal(s.pieces.length, 6); [s.b3, s.b6, s.master].forEach(known); assert.ok(C.STATS[s.spec]); }
  [...C.BREEDS, ...C.PERKS, ...C.QUIRKS, ...C.WISHES, ...C.CHALLENGES].forEach(x => known(x.fx));
  [...C.BGU, ...C.DIGGERS, ...C.SCRUFFS, ...C.SPELLS].forEach(x => assert.ok(C.STATS[x.stat]));
  for (const f of C.FIENDS) assert.ok(C.ZONES[f.zone].boss <= f.boss + 6);
  for (const it of ITEMS) assert.ok(Object.keys(new Game().itemStats(it.id).spec).every(k => Number.isFinite(new Game().itemStats(it.id).spec[k])));
});

test('numbers format readably', () => {
  assert.equal(fmt(999), '999'); assert.equal(fmt(1500), '1.50K'); assert.equal(fmt(999999), '1.00M'); assert.equal(fmt(2.5e40), '2.50e40'); assert.equal(fmt(NaN), '0');
});

test('training respects caps, the pool and unlock order', () => {
  const g = quiet(new Game(freshState(), 1)); g.s.res[0] = 1000;
  assert.equal(g.give(B.train[2], 100), 0);
  assert.equal(g.give(B.train[0], 5000), 1000);
  assert.equal(g.give(B.train[1], 10), 0);
  run(g, 10); assert.ok(Math.abs(g.s.lv[0] - 100) <= 1);
  run(g, 16); assert.ok(g.trainOpen(2)); assert.ok(g.hasSkill(0));
  assert.equal(g.pull(B.train[0], 400), 400); assert.equal(g.used(0) + g.s.res[0], 1000);
});

test('economy does not depend on step size', () => {
  const a = quiet(stage('mid')), b = quiet(stage('mid'));
  for (const g of [a, b]) { g.offline = true; g.give(B.bgu[0], 1e9); g.s.kibble = 1e12; }
  run(a, 60, 0.05); run(b, 60, 1);
  for (const id of [B.train[5], B.train[4], B.stash[1], B.bgu[0]]) assert.ok(Math.abs(a.s.lv[id] - b.s.lv[id]) <= Math.max(2, a.s.lv[id] * 0.02), `${BARS[id].g} ${a.s.lv[id]} ${b.s.lv[id]}`);
});

test('kibble-fuelled bars never overspend', () => {
  const g = quiet(stage('mid')); g.offline = true; g.reclaim(); g.s.lv[B.stash[0]] = 0; g.calc();
  g.s.kibble = g.forgeCost(0) * 5000; const L0 = g.s.lv[B.forge[0]];
  g.give(B.forge[0], 1e9); g.st.pow[0] = 1e12; g.economy(100);
  assert.ok(g.s.kibble >= 0); assert.ok(g.s.lv[B.forge[0]] > L0);
  let spent = 0; for (let l = L0; l < g.s.lv[B.forge[0]]; l++) spent += g.forgeCost(0) * (l + 1);
  assert.ok(Math.abs(spent + g.s.kibble - g.forgeCost(0) * 5000) < 1e-6 * spent);
});

test('beating bosses pays treats and unlocks features for good', () => {
  const g = quiet(new Game(freshState(), 2));
  assert.ok(!g.has('hunt')); g.beatBoss(); g.beatBoss(); assert.ok(g.has('hunt') && g.has('gear'));
  for (let i = 0; i < 6; i++) g.beatBoss();
  assert.ok(g.s.treats > 0 && g.has('rebirth') && g.has('forge'));
  assert.ok(!g.rebirth(), 'too early');
  g.s.run = 600; g.s.lv[0] = 5000; g.calc();
  const next = g.woofNext().total; assert.ok(next > 2);
  const treats = g.s.treats; assert.ok(g.rebirth());
  assert.equal(g.s.woof, next); assert.equal(g.s.boss, 0); assert.equal(g.s.lv[0], 0); assert.equal(g.s.treats, treats);
  assert.ok(g.has('forge')); assert.ok(g.trainCap(0) < C.TRAINING[0].cap);
});

test('patience is rewarded', () => { let p = 0; for (let s = 0; s < 7200; s += 30) { const f = timeFactor(s); assert.ok(f >= p); p = f; } });

test('zoom through clears outclassed bosses only', () => {
  const g = quiet(new Game(freshState(), 3)); assert.equal(g.nuke(), 0);
  g.s.woof = 1e6; g.calc(); const n = g.nuke(); assert.ok(n > 5); assert.ok(!g.canNuke()); assert.ok(g.has('rebirth'));
});

test('gear merges, equips, grants set bonuses and mastery', () => {
  const g = quiet(new Game(freshState(), 4)); const p0 = g.st.power;
  g.addItem(0, 0); g.calc(); assert.equal(g.s.eq[0], 0); assert.ok(g.st.power > p0);
  g.addItem(0, 4); assert.equal(g.s.item[0], 5);
  for (let i = 1; i < 6; i++) g.addItem(i, 0); g.calc(); assert.equal(g.setCount(0), 6); assert.ok(g.m.kibble >= 0.5);
  for (let i = 0; i < 6; i++) g.addItem(i, 200); assert.ok(g.mastered(0));
  g.s.eq.fill(-1); g.calc(); assert.ok(g.m.treat >= 0.1, 'mastery is permanent');
  const c = g.s.chew; g.addItem(0, 3); assert.ok(g.s.chew > c);
  g.s.chew = 100; assert.equal(g.polish(0, 2), 2); assert.equal(g.s.polish[0], 10);
  g.addItem(TAG, 100); assert.ok(g.ascendTag()); assert.equal(g.s.item[TAG], 0);
  g.equipSet(0); g.saveLoad(1); g.s.eq.fill(-1); assert.ok(g.useLoad(1)); assert.equal(g.setCount(0), 6);
});

test('shops charge and cap', () => {
  const g = quiet(stage('early')); g.s.treats = 1e9;
  const i = C.SHOP.findIndex(d => d.id === 'auto'); assert.equal(g.buy('shop', i, 5), 1); assert.equal(g.buy('shop', i), 0);
  assert.equal(g.buy('shop', C.SHOP.findIndex(d => d.id === 'mpow')), 0, 'locked');
  g.s.treats = 100; const m = g.maxBuy('shop', 0); assert.equal(g.buy('shop', 0, 500), m.n); assert.ok(g.s.treats >= 0);
});

test('every legacy system works', () => {
  const g = quiet(stage('end')); const s = g.s; s.kibble = 1e30;
  assert.ok(g.castSpell(0)); assert.ok(g.spellVal(0) > 0);
  assert.ok(g.throwHole()); assert.equal(g.throwHole(), null); s.kibble = 1e30;
  assert.ok(g.harvest(0) > 0); assert.ok(g.growFruit(4));
  assert.ok(g.buyDigger(2));
  assert.ok(g.toggleSlot('scruffOn', 1) || g.bits(s.scruffOn) === g.slots());
  s.quest.got = s.quest.need; const q = s.qp; assert.ok(g.claimQuest()); assert.ok(s.qp > q);
  const n = s.deck.length; assert.ok(g.playMix(0)); assert.equal(s.deck.length, n - 1);
  g.reclaim(); g.give(B.wish[0], 1e12); assert.equal(g.wishSpeed(), 0); g.give(B.wish[1], 1e12); assert.ok(g.wishSpeed() > 0);
  assert.ok(g.buy('perk', 0)); assert.ok(g.buy('quirk', 0));
  g.setTape(1); assert.equal(s.tapeSel, 1);
  assert.ok(g.enterTower(10)); run(g, 30); assert.ok(s.tower > 10);
});

test('archfiends unlock systems and go on cooldown', () => {
  const g = quiet(stage('mid', { fiends: 0, gear: 6 }));
  assert.ok(!g.has('bgu')); assert.ok(g.fightFiend(0)); run(g, 60, 0.1);
  assert.equal(g.s.fiendKills[0], 1); assert.ok(g.has('bgu')); assert.ok(!g.fightFiend(0)); assert.ok(g.s.item[72] >= 0);
});

test('challenges bind and pay out', () => {
  const g = quiet(stage('late'));
  assert.ok(g.startChal(1)); assert.equal(g.s.woof, 1); assert.ok(!g.startChal(0));
  for (let i = 0; i < 10; i++) g.beatBoss(); assert.ok(!g.forgeOpen(0));
  while (g.s.chal >= 0) g.beatBoss(); assert.equal(g.s.chals[1], 1);
  g.startChal(3); g.offline = true; run(g, 601, 1); assert.equal(g.s.chal, -1);
  g.startChal(5); g.s.run = 999; assert.ok(!g.canRebirth()); g.quitChal(); assert.ok(g.canRebirth());
});

test('harder difficulties gate on the final archfiend and boss 100', () => {
  const g = quiet(stage('end')); assert.ok(!g.diffOpen(1));
  g.s.fiendKills[7] = 1; g.s.best = g.s.bestD[0] = 100; assert.ok(g.diffOpen(1)); assert.ok(!g.diffOpen(2));
  const easy = g.bossStat(10).hp; g.rebirth({ diff: 1 }); assert.ok(g.bossStat(10).hp > easy * 1e6); assert.equal(g.s.woof, 1);
});

// ---------------------------------------------------------------- feel & timing
function duel() { const g = stage('mid', { skills: 1 }); g.s.auto.skills = 0; g.spawn(); Object.assign(g.a.foe, { hp: 1e12, max: 1e12, t: 99 }); g.a.atkT = 99; g.ev.length = 0; return g; }

test('skills pressed just early are buffered, too early are refused', () => {
  let g = duel(); g.a.cd[0] = T.skillBufferMs / 1000 - 0.05;
  assert.ok(g.press(0)); run(g, 0.3); assert.ok(g.a.cd[0] > 1, 'buffered skill fired');
  g = duel(); g.a.cd[0] = T.skillBufferMs / 1000 + 0.2;
  assert.ok(!g.press(0)); assert.equal(g.ev.at(-1).type, 'deny'); run(g, 0.6); assert.equal(g.a.cd[0], 0);
});
test('a buffered skill dies with the dog', () => {
  const g = duel(); g.a.cd[0] = 0.1; g.press(0); g.knockedOut(g.a.foe); assert.equal(g.a.buf, -1); run(g, 0.5); assert.equal(g.a.cd[0], 0);
});
test('barks are rate limited and build a combo that lapses', () => {
  const g = duel(); assert.ok(g.bark()); assert.ok(!g.bark());
  run(g, T.barkCooldownMs / 1000 + 0.05); assert.ok(g.bark()); assert.equal(g.a.combo, 2);
  run(g, T.comboWindowMs / 1000 + 0.1); assert.equal(g.a.combo, 0);
});
test('dodges: early avoids, late is perfect, slightly late is forgiven, too late hurts', () => {
  const wind = left => { const g = duel(); g.a.idle = 0; g.a.foe.wind = left; g.a.foe.heavies = 1; return g; };
  let g = wind(0.8); assert.ok(g.dodge()); assert.equal(g.s.n.perfects, 0); assert.equal(g.a.hp, 1);
  g = wind(T.perfectDodgeMs / 1000 - 0.02); assert.ok(g.dodge()); assert.equal(g.s.n.perfects, 1);
  g = wind(0.01); g.step(0.05); g.step(0.05); assert.ok(g.dodge(), 'inside grace'); assert.equal(g.s.n.perfects, 1);
  g = wind(0.01); run(g, 0.05 + T.dodgeGraceMs / 1000 + 0.1); assert.ok(g.a.hp < 1); assert.ok(!g.dodge());
  g = duel(); assert.ok(!g.dodge()); assert.ok(g.a.dodgeCd > 0);
});
test('one lethal hit from healthy leaves a sliver, once', () => {
  const g = duel(); g.a.foe.atk = 1e30; g.hurt(1, false); assert.ok(g.a.hp > 0 && !g.a.ko); g.hurt(1, false); assert.ok(g.a.ko > 0);
  run(g, T.knockOutSec + 0.1); assert.equal(g.a.ko, 0); assert.equal(g.a.hp, 1);
});
test('frenzy needs full hype and expires', () => {
  const g = duel(); assert.ok(!g.frenzy()); g.hype(1000); assert.ok(g.frenzy()); g.hype(50); assert.equal(g.a.hype, 0);
  run(g, g.a.frenzyMax + 0.1, 0.1); assert.equal(g.a.frenzy, 0);
});
test('losing a boss duel returns to the hunt', () => {
  const g = quiet(stage('early')); g.s.boss = g.s.best = 60; g.fightBoss(); run(g, 8); assert.equal(g.a.mode, 'hunt'); assert.equal(g.s.n.deaths, 1);
});

// ---------------------------------------------------------------- saves & pacing
test('saves round-trip', () => {
  assert.ok(validSave(EMPTY));
  for (const name of STAGES) {
    const g = quiet(stage(name)); run(g, 20, 0.1); g.s.savedAt = 1790000000000;
    const d = pack(g.s); assert.ok(validSave(d), name); assert.ok(JSON.stringify(d).length < 3072);
    const s = decode(d.code);
    assert.deepEqual(s.item, g.s.item); assert.deepEqual(s.eq, g.s.eq); assert.deepEqual(s.shop, g.s.shop); assert.deepEqual(s.lv, g.s.lv); assert.equal(s.savedAt, g.s.savedAt); assert.equal(s.ach, g.s.ach);
    assert.ok(Math.abs(s.woof / g.s.woof - 1) < 1e-5); assert.ok(Math.abs(s.kibble / g.s.kibble - 1) < 1e-5);
    const h = quiet(new Game(s, 1)); run(h, 5, 0.1); finite(h.s);
  }
});
test('the fullest possible save still fits', () => {
  const g = stage('end'), s = g.s;
  BARS.forEach(b => { s.alloc[b.id] = 123456789; s.lv[b.id] = 987654321; s.pr[b.id] = 0.5; });
  s.item.fill(77); s.polish.fill(55); s.load = [s.eq.slice(), s.eq.slice(), s.eq.slice()];
  for (const k of ['kibble', 'woof', 'woofBest', 'treats', 'treatsAll', 'drool', 'bestDrop', 'claws', 'qp']) s[k] = 1.2345e250;
  for (const k of ['spells', 'scruffT', 'scruffP', 'fruitN', 'mixB', 'res']) s[k] = s[k].map(() => 3.3e200);
  for (const k in s.n) s.n[k] = 9e8; s.time = s.run = s.chalT = 9e8; s.chew = s.seeds = 9e11; s.fiendKills.fill(9e8); s.shop = s.shop.map((v, i) => C.SHOP[i].max ?? 9999);
  while (s.deck.length < 8) g.addMix();
  const d = pack(s); assert.ok(d.code.length <= MAX_CODE, `${d.code.length}`); assert.ok(validSave(d)); assert.ok(Buffer.byteLength(JSON.stringify(d)) <= 3072);
});
test('malformed saves are rejected', () => {
  const d = pack(stage('mid').s);
  for (const bad of [null, [], {}, 'x', { ...d, extra: 1 }, { ...d, best: d.best + 1 }, { ...d, code: d.code.slice(0, -8) }, { ...d, code: d.code + 'AAAA' }, { ...d, code: '!!!!' }, { ...d, code: 'A'.repeat(5000) }, { ...EMPTY, best: 3 }, { ...d, secs: -1 }]) assert.equal(validSave(bad), false);
  const s = stage('mid').s; s.eq[0] = 1; assert.equal(decode(encode(s)), null, 'item in the wrong slot');
  for (let i = 0; i < 300; i++) { const c = d.code.split(''); c[(i * 7919) % c.length] = 'AZaz09-_'[i % 8]; const r = decode(c.join('')); if (r) finite(r); }
});
test('leaderboard scores are bounded', () => {
  const s = freshState(); assert.equal(rank(s), 0); s.bestD = [100, 40, 0]; assert.equal(rank(s), 1040);
  for (const n of [1, 200, 1001, 2200]) assert.ok(validRank(n)); for (const n of [0, 201, 1000, 3001, 1.5, -1, '5']) assert.ok(!validRank(n));
});
test('offline progress is capped and worthwhile', () => {
  const g = stage('mid'); const t0 = g.s.time; const r = g.catchUp(30 * 86400);
  assert.equal(r.sec, T.offlineCapSec); assert.ok(Math.abs(g.s.time - t0 - T.offlineCapSec) < 1); assert.ok(r.kills > 1000 && r.levels > 0 && r.drops > 0); finite(g.s); assert.ok(validSave(pack(g.s)));
  const f = new Game(freshState(), 1); f.catchUp(3600); finite(f.s);
});
test('pacing: a steady player reaches the first systems on schedule', () => {
  const g = quiet(new Game(freshState(), 11)), bot = new Bot(g, { every: 2 }); const at = {};
  for (let t = 0; t < 3600; t += 0.5) { bot.tick(0.5); g.step(0.5); for (const f of ['hunt', 'rebirth', 'stash', 'fiend']) if (!at[f] && g.has(f)) at[f] = t; if (t % 600 === 0) assert.ok(validSave(pack(g.s))); }
  assert.ok(at.hunt < 90, `hunt ${at.hunt}`); assert.ok(at.rebirth < 300, `rebirth ${at.rebirth}`); assert.ok(at.stash < 1800, `stash ${at.stash}`); assert.ok(at.fiend, 'first archfiend within the hour');
  assert.ok(g.s.best < 60, 'not too fast'); assert.ok(g.s.n.rebirths >= 3); finite(g.s);
});
