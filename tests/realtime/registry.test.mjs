import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { createProgress, formats } from '../../games/progress.js';
import { FIGHTERS } from '../../games/roo/js/lines.js';
import { SONGS } from '../../games/thongs/js/songs.js';
import { defaultState } from '../../games/toward-the-sky/js/state.js';
import { PARTS } from '../../games/toward-the-sky/js/data.js';

const workshop = {
  cash: 15, energy: 100, knowledgeXp: 120, bestDm: 1_000_000, flights: 4, choresDone: 7, mealsCooked: 3,
  fuelCrafted: 1, mytubeUploads: 2, subscribers: 12, totalViews: 2_000,
  ownedParts: Object.fromEntries(Object.entries(PARTS).map(([category, items]) => [category, items.map(p => p.id)])),
  rocket: { nose: 'cap', body: 'soda500', fins: 'cardboard', fuel: 'water', nozzle: 'cork', finCount: 3, finPos: 16 },
  fuelQuality: { solid_s: 135, solid_l: 110, cryo: 100, hyper: 100 }, modules: defaultState().modules,
};
const saves = {
  bunyip: { score: 20_000_000, depth: 1_000 }, esky: { wave: 200, score: 20_000_000 },
  'grind-the-rail': { pipe: 40, best: 15_480, extensions: Array(256).fill('bend'), wax: false, runway: true },
  ibis: { score: 1_000_000 }, roo: { unlocked: 5 },
  skycat: { bestScore: 800, bestCombo: 700, bucks: 200, runs: 8, pityCounter: 6, canopyIdx: 3,
    upgrades: { harness: 4, canopy: 4, magnet: 4, plush: 3 }, consumables: { catnip: 9 } },
  surf: { demo64: 1_000_000 }, thongs: { stomp: { score: 100_000, stars: 5 }, bondi: { score: 300, stars: 1 } },
  'toward-the-sky': workshop, 'trash-panda': { best: 123, night: 6, total: 42, caps: 100,
    upgrades: { paws: 3, pouch: 4, claws: 3, cans: 3, fur: 3 } }, ute: { metres: 1_000_000 },
};
const invalid = {
  bunyip: [{ depth: 1001 }, { score: 20_000_001 }], esky: [{ wave: 0 }, { wave: 201 }, { score: 12 }],
  'grind-the-rail': [{ extensions: ['runway'], best: 0 }, { extensions: Array(257).fill('bend') },
    { extensions: ['straight', 'curve'], best: 211 }, { wax: 1 }],
  ibis: [{ score: 1_000_001 }], roo: [{ unlocked: 0 }, { unlocked: 6 }],
  skycat: [{ pityCounter: 7 }, { canopyIdx: 4 }, { consumables: { catnip: 10 } },
    { upgrades: { ...saves.skycat.upgrades, plush: 4 } }],
  surf: [{ demo64: 1_000_001 }, { file: 'ignored' }],
  thongs: [{ stomp: { score: 200, stars: 0 } }, { bondi: { score: 100_001, stars: 1 } },
    { tamworth: { score: 300, stars: 3, offset: 10 } }, { unknown: { score: 100, stars: 1 } }],
  'toward-the-sky': [{ energy: 101 }, { mytubeUploads: 5 }, { rocket: { ...workshop.rocket, finPos: 46 } },
    { rocket: { ...workshop.rocket, fuel: 'unknown' } }, { ownedParts: { ...workshop.ownedParts, fins: ['cardboard', 'cardboard'] } },
    { ownedParts: { ...workshop.ownedParts, body: ['soda500'] }, rocket: { ...workshop.rocket, body: 'orbital' } },
    { fuelQuality: { ...workshop.fuelQuality, cryo: 136 } }, { modules: { ...workshop.modules, camera: 0 } }],
  'trash-panda': [{ night: 0 }, { upgrades: { ...saves['trash-panda'].upgrades, pouch: 5 } }],
  ute: [{ metres: 1_000_001 }],
};
for (const [id, data] of Object.entries(saves)) test(`${id}: closed auto/1 and bounded score contracts, no rooms`, () => {
  const rules = registry.get(id);
  assert.deepEqual(Object.keys(rules).sort(), ['boards', 'slots']);
  assert.deepEqual(Object.keys(rules.slots), ['auto']);
  assert.deepEqual(Object.keys(rules.slots.auto), ['1']);
  const validate = rules.slots.auto[1];
  assert.ok(Buffer.byteLength(JSON.stringify(data)) <= 3072);
  for (const check of [validate, formats[id]?.valid].filter(Boolean)) {
    assert.equal(check(data), true);
    for (const bad of [null, [], {}, true, 12, 'text', ...invalid[id].map(patch => ({ ...data, ...patch }))]) {
      assert.equal(check(bad), false);
    }
    for (const key of ['mute', 'volume', 'sfx', 'music', 'voice', 'offset', 'name', '__proto__']) {
      assert.equal(check({ ...data, [key]: 1 }), false);
    }
    for (const [key, value] of Object.entries(data)) if (typeof value === 'number') {
      for (const bad of [-1, '1', 1.5, Infinity, Number.MAX_SAFE_INTEGER]) assert.equal(check({ ...data, [key]: bad }), false);
    }
  }
  assert.ok(Object.keys(rules.boards).length);
  for (const [name, accepts] of Object.entries(rules.boards)) {
    assert.match(name, /^[a-z0-9-]+-v1$/);
    const score = name === 'endless-night-v1' ? 5 : 0;
    assert.ok(accepts({ score, stats: {} }));
    for (const bad of [-1, '1', 1.5, Infinity, Number.MAX_SAFE_INTEGER]) assert.equal(accepts({ score: bad, stats: {} }), false);
    for (const stats of [null, [], { voice: 1 }]) assert.equal(accepts({ score, stats }), false);
  }
});

test('rambo: deathmatch accepts only bounded, compact, forward snapshots', () => {
  const { modes } = registry.get('rambo');
  assert.deepEqual(Object.keys(modes), ['deathmatch-v1']);
  const { validate, ...limits } = modes['deathmatch-v1'];
  assert.deepEqual(limits, { min: 2, max: 4, durationMs: 180_000 });
  const start = { x: 0, z: 0, yaw: 0, w: 0, hp: 100, k: 0, d: 0, s: 0, f: 0, p: 0, ht: '', hd: 0, hr: 0, hs: 0 };
  const hit = { ...start, f: 1, hs: 1, ht: 'a'.repeat(32), hd: 34, hr: 123 };
  const max = { x: -2000, z: -1700, yaw: -3142, w: 2, hp: 100, k: 99999, d: 99999, s: 9999999,
    f: 99999, p: 99999, ht: 'b'.repeat(32), hd: 100, hr: 600, hs: 99999 };
  assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256);
  assert.ok(validate(start, null));
  assert.ok(validate(hit, start));
  assert.ok(validate({ ...hit, hp: 0, d: 1 }, hit));
  assert.ok(validate({ ...max, w: 1 }, hit));
  assert.ok(validate(max, hit));
  for (const key of Object.keys(max)) {
    const { [key]: omit, ...partial } = max;
    assert.equal(validate(partial), false);
    if (key !== 'ht') for (const value of [null, '0', 1.5, Infinity, Math.abs(max[key]) + 1]) {
      assert.equal(validate({ ...max, [key]: value }), false, key);
    }
  }
  for (const key of ['k', 'd', 'f', 'p', 'hs', 's']) assert.equal(validate({ ...max, [key]: max[key] - 1 }, max), false);
  for (const patch of [{ hd: 101 }, { hr: -1 }, { ht: 'fake' }, { ht: '' }, { hs: 0 }, { hd: 80 },
    { ht: 'b'.repeat(32) }, { x: -2001 }, { z: -1701 }, { yaw: -3143 }, { name: 'guest' }]) {
    assert.equal(validate({ ...hit, ...patch }, hit), false);
  }
});

test('rambo: separate run and streak boards and identical closed auto/1 validators', () => {
  const { slots, boards } = registry.get('rambo');
  assert.deepEqual(Object.keys(boards), ['streak-v1', 'score-v1']);
  for (const [board, max] of [['streak-v1', 999], ['score-v1', 9_999_999]]) {
    for (const score of [0, max]) assert.ok(boards[board]({ score, stats: {} }));
    for (const score of [null, -1, .5, '1', max + 1]) assert.equal(boards[board]({ score, stats: {} }), false);
    assert.equal(boards[board]({ score: 0, stats: { weapon: 0 } }), false);
  }
  assert.deepEqual(Object.keys(slots), ['auto']);
  assert.deepEqual(Object.keys(slots.auto), ['1']);
  const max = { bestStreak: 999, bestScore: 9_999_999, totalKills: 1e9, totalGibs: 1e9, pvpKills: 1e9, weapon: 2 };
  for (const valid of [slots.auto[1], formats.rambo.valid]) {
    assert.ok(valid(createProgress('rambo').data));
    assert.ok(valid({ ...max, weapon: 1 }));
    assert.ok(valid(max));
    for (const key of Object.keys(max)) for (const bad of [-1, 0.5, null, '1', max[key] + 1]) {
      assert.equal(valid({ ...max, [key]: bad }), false);
    }
    for (const bad of [[], {}, null, { ...max, mute: 1 }]) assert.equal(valid(bad), false);
  }
});

test('fighters and charts have distinct boards; stock and built rails have distinct caps', () => {
  for (const [game, entries] of [['roo', FIGHTERS], ['thongs', SONGS]]) {
    assert.deepEqual(Object.keys(registry.get(game).boards), entries.map(e => `${e.id}-v1`));
  }
  const rail = registry.get('grind-the-rail').boards;
  assert.ok(!rail['starter-v1']({ score: 121, stats: {} }));
  assert.ok(rail['built-v1']({ score: 121, stats: {} }));
  assert.ok(!registry.get('esky').boards['score-v1']({ score: 101, stats: {} }));
});

test('named imports are read-only, discard preferences and never scan storage', t => {
  const legacy = new Map(Object.entries({ 'bunyip.best': '67', 'bunyip.depth': '11', 'roo.unlocked': '3', 'ibis.best': '48',
    'ute.best': '12.34', 'esky.best': '{"score":150,"wave":3}', 'thongs.best': '{"stomp":{"score":700,"stars":4},"offset":22}' }));
  t.after(() => { delete globalThis.localStorage; });
  const reads = [];
  globalThis.localStorage = { getItem(k) { reads.push(k); return legacy.get(k) ?? null; } };
  const expected = { bunyip: { score: 67, depth: 11 }, esky: { score: 150, wave: 3 }, ibis: { score: 48 }, roo: { unlocked: 3 },
    thongs: { stomp: { score: 700, stars: 4 } }, ute: { metres: 12340 } };
  for (const [game, value] of Object.entries(expected)) {
    const p = createProgress(game);
    assert.deepEqual(p.data, value);
    assert.ok(registry.get(game).slots.auto[1](value));
  }
  assert.deepEqual(reads.filter(k => !k.startsWith('labs.')).sort(), [...legacy.keys()].sort());
  legacy.set('esky.best', '{');
  assert.deepEqual(createProgress('esky').data, formats.esky.initial);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('denied'); } });
  const game = createProgress('ibis');
  game.start();
  game.finish(17, { score: 17 });
  game.finish(20, { score: 20 });
  assert.deepEqual(game.data, { score: 17 });
});
