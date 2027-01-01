import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../../games/bunker-crawl/js/hero.js';
import * as L from '../../games/bunker-crawl/js/loot.js';
import { CLASSES, COMMON, NODES, SKILLS, resolveSkill } from '../../games/bunker-crawl/js/classes.js';
import { STATS, POWERS, STATUS, ELEMENTS, fmtStat } from '../../games/bunker-crawl/js/stats.js';
import * as C from '../../games/bunker-crawl/js/content.js';
import { T, xpFor } from '../../games/bunker-crawl/js/tuning.js';
import { rng } from '../../games/bunker-crawl/js/util.js';
import { hasIcon } from '../../games/bunker-crawl/js/icons.js';

const rich = (cls = 0, lv = 30) => { const h = H.createHero({ cls, seed: 3 }); h.lv = lv; Object.assign(h, { scrip: 5e6, scrap: 50000, gilt: 500 }); return h; };

test('every modifier, power, status and icon in the content exists', () => {
  const mods = (m, where) => { for (const k in m || {}) { assert.ok(STATS[k], `${where}: ${k}`); assert.ok(Number.isFinite(m[k])); assert.match(fmtStat(k, m[k]), /^[+−]/); } };
  const power = (p, where) => p && assert.ok(POWERS[p], `${where}: ${p}`);
  for (const x of [...C.ORIGINS, ...C.QUIRKS, ...C.PETS, ...C.PET_TRAITS, ...C.IMPLANTS]) { mods(x.mods, x.name); power(x.power, x.name); }
  for (const c of C.CAMP) mods(c.per, c.name);
  for (const b of L.BASES) mods(b.imp, b.name);
  for (const a of [...L.AFFIXES, ...L.EXOTIC]) mods({ [a[0]]: a[1] }, 'affix');
  for (const u of L.UNIQUES) { power(u.power, u.name); mods({ [u.stat]: 1 }, u.name); }
  for (const s of L.SETS) { mods(s.two, s.name); mods(s.fourMods, s.name); power(s.four, s.name); assert.equal(Object.keys(s.pieces).length, 4); }
  for (const g of L.GEMS) { mods(g.w, g.name); mods(g.d, g.name); }
  for (const n of Object.values(NODES)) { mods(n.per, n.name); power(n.power, n.name); }
  for (const s of Object.values(SKILLS)) {
    assert.ok(hasIcon(s.icon), s.icon);
    for (let m = -1; m < s.mods.length; m++) {
      const r = resolveSkill(s.id, 3, m);
      assert.ok(ELEMENTS[r.el] && (!r.st || STATUS[r.st]) && (!r.st2 || STATUS[r.st2]), s.id);
      for (const k of ['dmg', 'cd', 'cost', 'radius', 'range', 'n']) assert.ok(Number.isFinite(r[k]) && r[k] >= 0, `${s.id}/${m} ${k}`);
    }
  }
  for (const c of CLASSES) { assert.ok(hasIcon(c.id)); assert.equal(c.skills.length, 6); for (const s of c.skills) assert.equal(s.mods.length, 3); for (const k in c.look) assert.ok(C.LOOK[k].opts[c.look[k]]); }
});

test('items are a pure function of their code and survive packing', () => {
  const R = rng(1);
  for (let i = 0; i < 400; i++) {
    const c = L.makeItem(R, R.int(1, 99), { r: i % 6 });
    const it = L.item(c);
    assert.deepEqual(L.unpackItem(L.packItem(c)), c);
    assert.ok(it.name && it.score > 0 && it.value > 0);
    for (const k in it.mods) assert.ok(STATS[k] && it.mods[k] > 0, k);
    if (it.r === 4) assert.ok(POWERS[it.power]);
    if (it.r === 5) assert.ok(L.SETS[it.set].pieces[it.slot]);
  }
  assert.equal(L.unpackItem('1.2.3'), null);
  assert.equal(L.unpackItem('1.1.9.0.0.0.0.0.0'), null);
  const avg = r => { let s = 0; const q = rng(8); for (let i = 0; i < 200; i++) s += L.item(L.makeItem(q, 20, { r, slot: 'body' })).score; return s / 200; };
  assert.ok(avg(0) < avg(1) && avg(1) < avg(2) && avg(2) < avg(3) && avg(3) < avg(4));
});

test('experience, attributes and talents', () => {
  const h = H.createHero({ cls: 0 });
  assert.equal(H.gainXp(h, xpFor(1) - 1), 0);
  assert.equal(H.gainXp(h, 1), 1);
  assert.equal(H.attrFree(h), T.hero.attrPerLevel);
  const before = H.derive(h).maxHp;
  assert.ok(H.spendAttr(h, 'guts', 10));
  assert.equal(h.attr.guts, T.hero.attrPerLevel);
  assert.ok(H.derive(h).maxHp > before);
  assert.equal(H.spendAttr(h, 'luck'), false);

  const b = CLASSES[0].branches[0], [s1, s2] = b.skills;
  assert.equal(H.setMod(h, s1.id, 0), false, 'mutators need rank 2');
  assert.ok(H.learn(h, s1.id));
  assert.ok(H.setMod(h, s1.id, 1));
  assert.equal(H.derive(h).skills[0].mod, 1);
  assert.match(H.canLearn(h, s2.id), /No points/);
  h.lv = 40;
  assert.match(H.canLearn(h, s2.id), /Needs 3/);
  H.learn(h, b.passives[0].id);
  assert.ok(H.learn(h, s2.id));
  assert.equal(h.bar[2], s2.id, 'new skills fill the bar');
  assert.equal(H.forget(h, b.passives[0].id), false, 'cannot orphan a deeper node');
  assert.ok(H.forget(h, s2.id)); assert.equal(h.bar[2], null);
  assert.ok(H.equipSkill(h, s1.id, 1)); assert.equal(h.bar[1], s1.id);
  assert.equal(H.canLearn(h, CLASSES[1].skills[0].id), 'Not your calling');
  H.autoBuild(h, 0);
  assert.ok(h.talents[b.key.id]);
  const other = CLASSES[0].branches[1];
  for (const n of H.branchNodes(other)) if (!n.key) h.talents[n.id] = 3;
  h.bonusPts = 20;
  assert.equal(H.canLearn(h, other.key.id), 'Only one class keystone');
  H.respec(h);
  assert.equal(H.skillSpent(h), 2); assert.equal(H.attrSpent(h), 0);
  H.gainXp(h, 1e9); assert.equal(h.lv, T.hero.maxLevel);
});

test('auto-build spends everything for every class and branch', () => {
  for (const c of CLASSES) for (let f = 0; f < 3; f++) {
    const h = rich(c.index, 50); H.autoBuild(h, f);
    assert.equal(H.skillFree(h), 0); assert.equal(H.attrFree(h), 0);
    assert.ok(h.bar.every(Boolean));
    assert.ok(H.validSave(H.pack(h)));
  }
  assert.ok(COMMON.skills.length >= 4);
});

test('inventory, crafting and sockets', () => {
  const h = rich(), R = rng(4);
  const w = L.makeItem(R, 30, { r: 2, slot: 'weapon' });
  assert.ok(H.addItem(h, w)); assert.ok(H.compare(h, w) > 0);
  assert.equal(H.equip(h, 0, 'head'), false);
  assert.ok(H.equip(h, 0)); assert.deepEqual(h.gear.weapon, w); assert.equal(h.bag.length, 1);
  for (let i = 0; i < 20; i++) H.upgrade(h, 'weapon');
  assert.equal(h.gear.weapon[4], H.upgradeCap(h));
  assert.ok(L.item(h.gear.weapon).imp.dmg > L.item(w).imp.dmg);
  assert.ok(H.build(h, 1)); assert.ok(H.upgrade(h, 'weapon'));
  assert.ok(H.reroll(h, 'weapon', 0)); assert.equal(H.reroll(h, 'weapon', 1), false, 'one affix per item');
  H.addGem(h, 1, 3); assert.ok(H.fuse(h, 1)); assert.equal(h.gems[2], 1);
  assert.ok(H.socket(h, 'weapon', 0, 2)); assert.ok(L.item(h.gear.weapon).mods.addFire > 0);
  assert.ok(H.reforge(h, 'weapon')); assert.equal(h.gear.weapon[2], 3); assert.equal(H.reforge(h, 'weapon'), false);
  assert.ok(H.unequip(h, 'weapon'));
  const v = H.salvage(h, 1); assert.equal(v.gilt, 1); assert.equal(h.gems[2], 1, 'gems come back');
  assert.ok(H.sell(h, 0) > 0);
  for (let i = 0; i < 2; i++) { H.addItem(h, L.makeItem(R, 5, { r: 1, slot: 'trinket' })); H.equip(h, 0); }
  assert.ok(h.gear.trinket && h.gear.trinket2);
  while (H.addItem(h, L.makeItem(R, 5, { r: 1 })));
  assert.equal(h.bag.length, T.loot.bagSize);
  assert.equal(H.buy(h, w), false); assert.equal(H.gamble(h, R, 'head'), null);
});

test('set bonuses apply at two and four pieces', () => {
  const h = rich(), R = rng(2), S = L.SETS[0];
  const piece = slot => { for (;;) { const c = L.makeItem(R, 10, { r: 5, slot }); if (L.item(c).set === 0) return c; } };
  const slots = Object.keys(S.pieces);
  slots.slice(0, 3).forEach(s => (h.gear[s] = piece(s)));
  assert.equal(H.derive(h).powers.has(S.four), false);
  h.gear[slots[3]] = piece(slots[3]);
  assert.ok(H.derive(h).powers.has(S.four)); assert.equal(H.derive(h).sets[0], 4);
});

test('camp, companions, implants and the market', () => {
  const h = rich();
  assert.equal(H.togglePetTrait(h, 0), false);
  for (let i = 0; i < 20; i++) H.trainPet(h);
  assert.equal(h.petLv, C.PET_MAX);
  assert.deepEqual([0, 1, 2, 3].map(i => H.togglePetTrait(h, i)), [true, true, true, false]);
  const g0 = h.gilt; assert.ok(H.implant(h, 0)); assert.equal(h.gilt, g0 - C.IMPLANT_COST);
  H.implant(h, 0); assert.equal(h.implants[0], -1); H.implant(h, 0); assert.equal(h.gilt, g0 - C.IMPLANT_COST);
  const n = H.shopStock(h, 1).length;
  for (let i = 0; i < 9; i++) { H.build(h, 5); H.build(h, 2); }
  assert.equal(h.camp[5], C.CAMP_MAX); assert.equal(H.brewSlots(h), 2);
  assert.ok(H.shopStock(h, 1).length > n);
  assert.ok(H.buy(h, H.shopStock(h, 1)[0]));
  assert.equal(L.item(H.gamble(h, rng(1), 'feet')).slot, 'feet');
  const poor = H.createHero(); poor.scrip = 0;
  assert.equal(H.build(poor, 0), false); assert.equal(H.implant(poor, 0), false); assert.equal(H.trainPet(poor), false);
});

test('saves round-trip, stay under 3 KiB and reject tampering', () => {
  const h = rich(5, 50); h.bonusPts = 4; h.autoMods = true; H.autoBuild(h, 1);
  const mk = b => [2 ** 31 - 1, 99, 5, b, 10, 32, 32, 5, 999];
  for (const s of L.SLOTS) h.gear[s] = mk(L.BASES.findIndex(b => b.slot === s.replace('2', '')));
  h.bag = Array.from({ length: T.loot.bagSize }, () => mk(55));
  for (let i = 1; i <= L.MAX_GEM; i++) h.gems[i] = 99;
  Object.assign(h, { scrip: H.CAP.scrip, scrap: H.CAP.scrap, gilt: H.CAP.gilt, owned: 4095, implants: [3, 7, 11], camp: h.camp.map(() => 5), deep: 99, cleared: 99, kills: 1e9, bosses: 1e6, deaths: 1e6, lore: 2 ** 18 - 1, best: 9999999, runs: 1e7, seen: 2 ** 23 - 1, quirks: [1, 2], petLv: 10, petTraits: [0, 3, 5], brew: [3, 7, 6], heat: 63 });
  const d = H.pack(h);
  assert.ok(JSON.stringify(d).length < 3000, String(JSON.stringify(d).length));
  assert.deepEqual(H.pack(H.unpack(JSON.parse(JSON.stringify(d)))), d);
  const fresh = H.pack(H.createHero());
  for (const bad of [null, [], {}, 'x', { ...fresh, name: 'Bob' }, { ...fresh, w: [-1, 0, 0] }, { ...fresh, a: [50, 0, 0, 0, 0] }, { ...fresh, l: 'zzzzzzzzzzzz' }, { ...fresh, t: 'zz50' }, { ...fresh, i: 'junk' }, { ...fresh, m: [0, 11, -1, -1] }, { ...fresh, k: '99999999' }, { ...fresh, g: fresh.g.split('|').reverse().join('|') }])
    assert.equal(H.validSave(bad), false, JSON.stringify(bad));
});
