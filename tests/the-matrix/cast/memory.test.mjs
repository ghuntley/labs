import test from 'node:test';
import assert from 'node:assert/strict';
import { load, memory } from './harness.mjs';

// A heavy chapter: the crew in both wardrobes plus extras.
const CHAPTER = ['neo:ship', 'morpheus:ship', 'trinity:ship', 'cypher:ship', 'apoc:ship', 'switch:ship', 'mouse:ship', 'tank:ship', 'dozer:ship',
  'neo:black', 'morpheus:coat', 'trinity:leather', 'cypher:coat', 'apoc:coat', 'switch:white', 'mouse:coat', 'priestess', 'civilian:old', 'civilian:old', 'cop', 'cop', 'cop'];
const MB = 2 ** 20;
const spawn = cast => CHAPTER.map((id, i) => cast.create(id, { seed: i + 1 }));

for (const [detail, name, texMB, geoMB] of [[1, 'low', 70, 16], [2, 'medium', 150, 24]]) {
  test(`a full chapter's cast fits a phone on ${name}`, async () => {
    const cast = await load(detail);
    await cast.preload(CHAPTER);
    const figs = spawn(cast), m = memory(cast, figs);
    assert.ok(m.tex < texMB * MB, `textures ${(m.tex / MB).toFixed(1)} MB`);
    assert.ok(m.geo < geoMB * MB, `geometry ${(m.geo / MB).toFixed(1)} MB`);
    for (const f of figs) {
      assert.ok(f.S.skel.bones.length <= 512, `${f.id}: ${f.S.skel.bones.length} bones`);
      for (const me of f.meshes) assert.ok(Object.keys(me.geometry.attributes).length <= 12, `${f.id} ${me.name}: too many attributes`);
    }
    for (const a of cast.ctx.tex.arrays) assert.ok(a.size <= 2048 && a.cap <= 256);
    figs.forEach(f => f.dispose()); cast.dispose();
  });
}

test('trim releases what the last chapter used and spares what is still worn', async () => {
  const cast = await load(1), T = cast.ctx.tex;
  const figs = spawn(cast), keep = cast.create('oracle');
  const before = memory(cast);
  figs.forEach(f => f.dispose());
  cast.trim();
  assert.equal(cast.W.cache.size, 1);
  assert.ok(keep.asm.layers.every(l => cast.W.maps.map.get(l)?.pin > 0));
  assert.ok([...keep.texHeld.tex].every(e => !e.dead));
  assert.ok(memory(cast).geo < before.geo / 4);
  keep.dispose(); cast.trim();
  assert.equal(cast.W.cache.size, 0);
  assert.ok([...T.cache.values()].every(e => e.keep));
  assert.equal(cast.W.maps.map.size, 0);
  assert.ok(Object.values(cast.W.items).every(it => !it.pos));
  const again = cast.create('neo:black'); again.update(1 / 30, { dist: 1 }); again.dispose(); again.dispose();
  cast.dispose();
});

test('close-ups sharpen only a few textures at a time', async () => {
  const cast = await load(1), figs = ['neo', 'trinity', 'morpheus', 'smith', 'oracle'].map(id => cast.create(id));
  for (const f of figs) f.update(1 / 30, { dist: 1 });
  const sharp = new Set([...cast.ctx.tex.cache.values()].filter(e => e.sharp).map(e => e.o.group || e));
  assert.ok(sharp.size > 0 && sharp.size <= 4);
  assert.equal(figs[0].headLod, 0); assert.equal(figs[0].lod, 1);
  figs[0].update(1 / 30, { dist: 6 }); assert.equal(figs[0].headLod, 1);
  figs.forEach(f => f.dispose()); cast.dispose();
});
