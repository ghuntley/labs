import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { HERE, REPO, GAME, OUT, relief } from './v2/lib.mjs';
import { Game } from '../../games/red-rising/js/sim.js';
import { SCENES, chapter, sceneById, validSave, validMark } from '../../games/red-rising/js/campaign.js';
import { VOICES } from '../../games/red-rising/js/voices.js';
import { MODEST } from './v2/cast.mjs';
import * as seam from '../../games/red-rising/js/gfx/seam.js';
import { BONES, TRACKED } from '../../games/red-rising/js/kit/core/rig.js';

const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const inv = f => json(path.join(OUT, f));

test('a save written by the baseline still loads', async () => {
  relief();
  const s = json(path.join(HERE, 'baseline-save.json'));
  const data = JSON.parse(s.storage['labs.red-rising.auto-v1']).data;
  assert.ok(validSave(data));
  assert.deepEqual(data, s.expect.title.progress);
  for (const b of [JSON.parse(s.storage['red-rising.mark-v1']), ...s.marks]) {
    assert.ok(validMark(b), b.id);
    const sc = SCENES[b.i], g = new Game((await chapter(sc.ci)).scenes[sc.si], { ch: sc.ch.n, manual: true });
    assert.ok(g.restore(b), b.id);
    assert.equal(g.top, b.top); assert.equal(g.score, b.score); assert.deepEqual(g.log, b.log);
    if (b.road) assert.ok(Math.abs(g.mode.d - b.road.d) < 1);
    if (b.id === s.expect.scene.id) assert.equal(g.parley.i, s.expect.scene.parley);
  }
});

test('backends register through the seam and may override single parts', async () => {
  const stub = Object.fromEntries(Object.entries(seam.PARTS).map(([k, fs]) => [k, Object.fromEntries(fs.map(f => [f, () => `${k}.${f}`]))]));
  assert.throws(() => seam.register('broken', { renderer: {} }), /lacks renderer.create/);
  seam.register('a', stub);
  seam.register('b', { effects: { create: () => 'other' } }, 'a');
  assert.equal(seam.createEffects(), 'effects.create');
  seam.select('b');
  assert.equal(seam.createEffects(), 'other'); assert.equal(seam.createFigure(), 'actors.figure'); assert.equal(await seam.prepare(), undefined);
  seam.select('nobody'); assert.equal(seam.backend().name, 'b');
});

test('the view reaches rendering only through the seam', () => {
  const view = fs.readFileSync(path.join(GAME, 'js/view.js'), 'utf8');
  assert.deepEqual([...new Set([...view.matchAll(/from '\.\/gfx\/([^']+)'/g)].map(m => m[1]))].sort(), ['index.js', 'three.js']);
  assert.doesNotMatch(view, /\.post\.grade|\.u\.u[A-Z]|\bU\.u[A-Z]|Material\(|\.def\./);
});

test('inventories cover every voice line, character and place', () => {
  const lines = fs.readFileSync(path.join(OUT, 'voices.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.equal(lines.length, new Set(Object.values(VOICES).flatMap(Object.keys)).size);
  for (const l of lines) {
    const [o, n, d] = VOICES[l.group][l.id];
    assert.deepEqual([l.byteOffset, l.byteLength, l.duration], [o, n, d]);
    assert.ok(l.text && l.speaker && l.direction && fs.existsSync(path.join(REPO, l.file)));
  }
  const cast = inv('cast.json'), recipe = inv('cast.recipe.json').cast;
  for (const p of cast.people) {
    if (p.tier !== 'voice-only') { assert.equal(recipe[p.id].age, p.age); assert.equal(!!recipe[p.id].minor, p.age < 18); }
    for (const c of Object.values(recipe[p.id]?.costumes || {})) assert.ok((c.age ?? p.age) - p.age <= 1 && c.attire.items.length, p.id);
  }
  // Students and other minors wear only garments the kit's wardrobe allows under 18.
  for (const [id, r] of Object.entries(recipe)) for (const c of [r, ...Object.values(r.costumes || {})]) {
    const age = [].concat(c.age ?? r.age)[0];
    if (age < 18) for (const it of (c.attire || r.attire).items) assert.ok(MODEST.has(it.id), `${id} wears ${it.id}`);
  }
  const sets = inv('sets.json');
  assert.equal(sets.scenes.filter(s => s.id !== 'cross').length, SCENES.length);
  for (const l of sets.layouts) { const d = inv(l.file); assert.ok(d.marks.a && d.data.screenS >= 0, l.id); }
  assert.deepEqual(inv('names.json').rig.bones, BONES.slice(0, TRACKED));
});

test('every fixed shot names a real scene', () => {
  const { shots } = json(path.join(HERE, 'shots.json'));
  assert.ok(shots.length >= 16 && shots.length <= 24);
  // extra.json holds shots added during improvement loops
  const extra = path.join(HERE, 'extra.json'), all = [...shots, ...(fs.existsSync(extra) ? json(extra).shots : [])];
  assert.equal(new Set(all.map(s => s.id)).size, all.length);
  for (const s of all) assert.ok(/^[\w.-]+$/.test(s.id) && (s.scene === 'cross' || sceneById(s.scene)), s.id);
});

test('the voice clock reports seconds into the line being spoken', async () => {
  const { Sound } = await import('../../games/red-rising/js/audio.js');
  const s = Object.assign(Object.create(Sound.prototype), { c: { state: 'running', currentTime: 10 }, say: null, pending: 'a' });
  assert.equal(s.clock('a'), 0); assert.equal(s.clock('b'), undefined);
  s.pending = null; s.say = { id: 'a', at: 10, end: 14 }; s.c.currentTime = 11.5;
  assert.equal(s.clock('a'), 1.5);
  s.c.currentTime = 14.1; assert.equal(s.clock('a'), undefined);
});
