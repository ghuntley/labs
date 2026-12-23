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
