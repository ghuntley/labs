import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import { createProgress, formats, read, railLimit } from '../../games/progress.js';
import { Rail } from '../../games/grind-the-rail/js/rail.js';
import { buyShopItem, dropBoard } from '../../games/skycat/js/systems.js';
import { defaultState, restoreWorkshop, workshopData, workshopFormat } from '../../games/toward-the-sky/js/state.js';
import { raidBoard, raidScore } from '../../games/trash-panda/js/levels.js';

function device(t, legacy) {
  const values = new Map(Object.entries(legacy).map(([k, v]) => [k, JSON.stringify(v)]));
  const reads = [];
  globalThis.localStorage = {
    getItem(k) { reads.push(k); return values.get(k) ?? null; },
    setItem(k, v) { assert.ok(!Object.hasOwn(legacy, k), `wrote rollback key ${k}`); values.set(k, v); },
    key() { assert.fail('storage enumeration'); }, get length() { assert.fail('storage enumeration'); },
  };
  t.after(() => { delete globalThis.localStorage; });
  return reads;
}

for (const game of ['grind-the-rail', 'skycat', 'surf', 'toward-the-sky', 'trash-panda']) {
  const format = game === 'toward-the-sky' ? workshopFormat : formats[game];
  test(`${game}: usable initial slot, strict on preferences`, () => {
    for (const valid of [format.valid, registry.get(game).slots.auto[1]]) {
      assert.ok(valid(format.initial));
      for (const k of ['muted', 'sfx', 'music', 'volume', 'lastFlight', 'videos']) {
        assert.equal(valid({ ...format.initial, [k]: 0 }), false);
      }
    }
  });
}

test('rail: keep the full oversized workshop local, including new rewards', t => {
  const extensions = Array(railLimit + 1).fill('bend');
  const best = new Rail(extensions).length;
  device(t, { 'grind-the-rail:v1': { best, pipe: 50, muted: true, extensions } });
  const p = createProgress('grind-the-rail');
  assert.equal(p.localOnly, true);
  assert.equal(read('grind-the-rail:audio'), true);
  assert.equal(formats['grind-the-rail'].valid(p.data), false);
  p.start('built-v1');
  p.finish(120, { ...p.data, pipe: 87 });
  assert.deepEqual(createProgress('grind-the-rail').data, { best, pipe: 87, wax: false, runway: false, extensions });
  const full = Array(railLimit).fill('straight');
  const atLimit = { ...p.data, extensions: full, best: new Rail(full).length };
  assert.ok(formats['grind-the-rail'].valid(atLimit));
  assert.ok(Buffer.byteLength(JSON.stringify(atLimit)) <= 3072);
});

test('skycat: snapshot shop, consumed turbo and settled payout independently; never mutate a pending save', t => {
  const reads = device(t, { skycat_save_v1: { bucks: 555, canopyIdx: 3, pityCounter: 6, volume: 0 }, skycat_vol_v1: {} });
  const p = createProgress('skycat');
  const save = structuredClone(p.data);
  assert.equal(dropBoard(save), 'stock-v1');
  assert.ok(buyShopItem('catnip', save));
  p.checkpoint(save);
  assert.equal(dropBoard(save), 'open-v1');
  p.start(dropBoard(save));
  save.consumables.catnip--;
  assert.equal(p.data.consumables.catnip, 1);
  p.checkpoint(save);
  save.pityCounter = 0;
  assert.equal(createProgress('skycat').data.pityCounter, 6);
  assert.equal(createProgress('skycat').data.consumables.catnip, 0);
  p.finish(40, { ...save, runs: 1 });
  p.finish(400, { ...save, runs: 2 });
  assert.equal(createProgress('skycat').data.runs, 1);
  assert.equal(p.data.pityCounter, 0);
  assert.ok(buyShopItem('harness', save));
  assert.equal(dropBoard(save), 'open-v1');
  assert.equal(reads.filter(k => k === 'skycat_save_v1').length, 1);
  assert.ok(!reads.includes('skycat_vol_v1'));
});

test('surf: only the exact official demo key is read; tombstone prevents reimport', t => {
  const reads = device(t, { 'surf:best:demo:v1:64': 90, 'surf:best:demo:v1:8': 200,
    'surf:best:yt:private:80': 300, 'surf:best:file:private:50': 400 });
  assert.deepEqual(createProgress('surf').data, { demo64: 90 });
  localStorage.setItem('labs.surf.auto-v1', JSON.stringify({ data: null, rev: 'deleted', dirty: false }));
  assert.deepEqual(createProgress('surf').data, { demo64: 0 });
  assert.deepEqual(reads, ['labs.surf.auto-v1', 'surf:best:demo:v1:64', 'labs.surf.auto-v1']);
});

test('workshop: fixed units, derived perks and local-only footage, titles and rules', t => {
  const old = defaultState();
  Object.assign(old, { bestAlt: 123.456, flights: 7, knowledgeXp: 60, level: 999, perks: ['viral'],
    videos: [{ title: 'private' }], lastFlight: { frames: ['private'] } });
  old.rocket.finPos = 0.29;
  old.ownedParts.nose.push('paper');
  old.rocket.nose = 'paper';
  old.fuelQuality.solid_l = 1.13;
  old.fcRules.autoStage = false;
  const reads = device(t, { toward_the_sky_save_v1: old, toward_the_sky_vol_v1: {} });
  const p = createProgress('toward-the-sky', workshopFormat);
  assert.equal(p.data.bestDm, 1235);
  assert.equal(p.data.rocket.finPos, 29);
  assert.equal(p.data.fuelQuality.solid_l, 113);
  assert.doesNotMatch(JSON.stringify(p.data), /private|frames|fcRules|paint|decal|perks|level/);
  const restored = restoreWorkshop(p.data);
  assert.equal(restored.bestAlt, 123.5);
  assert.equal(restored.level, 3);
  assert.deepEqual(restored.perks, ['glue', 'sand']);
  assert.deepEqual(restored.videos, old.videos);
  assert.deepEqual(restored.lastFlight, old.lastFlight);
  assert.equal(restored.fcRules.autoStage, false);
  const fresh = restoreWorkshop(p.data, null);
  assert.deepEqual(fresh.videos, []);
  assert.equal(fresh.lastFlight, null);
  assert.equal(fresh.rocket.nose, 'paper');
  assert.equal(fresh.rocket.finPos, 0.29);
  assert.equal(fresh.fuelQuality.solid_l, 1.13);
  assert.deepEqual(workshopData(fresh), p.data);
  fresh.ownedParts.nose.push('aero');
  assert.deepEqual(p.data.ownedParts.nose, ['cap', 'paper']);
  assert.ok(!reads.includes('toward_the_sky_vol_v1'));
  for (const check of [workshopFormat.valid, registry.get('toward-the-sky').slots.auto[1]]) {
    const d = p.data;
    assert.ok(check(d));
    for (const patch of [{ mytubeUploads: 8 }, { bestDm: 5000001 }, { rocket: old.rocket },
      { rocket: { ...d.rocket, nose: 'aero' } }, { rocket: { ...d.rocket, finPos: 7 } },
      { ownedParts: { ...d.ownedParts, nose: ['paper'] } }, { ownedParts: { ...d.ownedParts, fins: ['cardboard', 'cardboard'] } },
      { modules: { ...d.modules, wings: 1 } }, { fuelQuality: { ...d.fuelQuality, hyper: 136 } }]) {
      assert.equal(check({ ...d, ...patch }), false);
    }
  }
});

test('den: missing upgrades, preferences and cleared (not unlocked) endless night', t => {
  device(t, { 'trash-panda:v1': { best: 55, night: 8, music: 60, muted: true, sfx: 0, upgrades: { pouch: 2 } } });
  const p = createProgress('trash-panda');
  assert.deepEqual(read('trash-panda:audio'), { muted: true, music: 60, sfx: 0 });
  assert.deepEqual(p.data, { best: 55, night: 8, total: 0, caps: 0, upgrades: { paws: 0, pouch: 2, claws: 0, cans: 0, fur: 0 } });
  for (const n of [1, 2, 3, 4, 5, 7, 99_999]) {
    const board = raidBoard(n);
    assert.equal(board, n <= 4 ? `night-${n}-v1` : 'endless-night-v1');
    for (const reason of ['sunrise', 'caught', 'clear']) {
      const score = raidScore(n, reason, 123);
      assert.equal(score, n <= 4 ? 123 : reason === 'clear' ? n : null);
      if (score !== null) assert.ok(registry.get('trash-panda').boards[board]({ score, stats: {} }));
    }
  }
  assert.equal(raidScore(100_000, 'clear', 123), null);
});
