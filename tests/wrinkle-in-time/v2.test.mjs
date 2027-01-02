// Guards for the visual overhaul: old saves load, game code stays behind the rendering seams,
// and the inventories and shot list agree with the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import * as C from '../../games/wrinkle-in-time/js/campaign.js';
import { Game } from '../../games/wrinkle-in-time/js/sim.js';
import { Bot } from '../../games/wrinkle-in-time/js/bot.js';
import { buildLayout, SET_NAMES } from '../../games/wrinkle-in-time/js/places.js';
import { SEAMS, missing, makeScreen, overrides, Speech } from '../../games/wrinkle-in-time/js/bridge/seams.js';
import { wrinkleInTime } from '../../services/realtime/wrinkle-in-time.mjs';
import { expectOf } from './v2/save-expect.mjs';
import { HERE, REPO, GAME, OUT, stringify } from './v2/lib.mjs';

const json = f => JSON.parse(readFileSync(path.join(HERE, f), 'utf8'));
const inv = f => JSON.parse(readFileSync(path.join(OUT, f), 'utf8'));
const ALL = await Promise.all(C.SCENES.map(s => C.loadScene(s.i)));

test('saves written by the baseline still load and resume', async () => {
  const old = json('baseline-save.json');
  const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
  const hub = wrinkleInTime(exact, (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max);
  assert.deepEqual(JSON.parse(old.storage[old.key]).data, old.saves[0].data);
  assert.equal(C.describe(old.saves[0].data), old.label);
  for (const { name, data, expect } of old.saves) {
    assert.ok(C.validSave(data), name); assert.ok(hub.slots.auto[1](data), `${name} accepted by the save service`);
    assert.deepEqual(await expectOf(data, C, Game), expect, name);
    const g = new Game(await C.loadScene(C.resumeAt(data)), { quick: 4 }); g.god = true; g.resume(data);
    const b = new Bot(g, { talkS: 0.05 });
    for (let i = 0; i < 36000 && !g.done; i++) { g.step(1 / 60, b.think(1 / 60)); g.events.length = 0; }
    assert.ok(g.done, `${name} plays on to the end of its scene`);
  }
});

test('game code reaches rendering only through the seams', () => {
  for (const f of readdirSync(path.join(GAME, 'js')).filter(f => f.endsWith('.js'))) {
    const s = readFileSync(path.join(GAME, 'js', f), 'utf8');
    assert.ok(!/from '\.\/(gfx|kit)\/|import\('\.\/(gfx|kit)\//.test(s), `${f} imports rendering internals`);
    for (const bad of [/\.uniforms\b/, /\.post\.grade/, /new THREE\.\w*(Material|Geometry)/, /\bR\.(sun|hemi|post|host|r)\b/, /\.sc\.(base|hooks|host)\b/]) assert.ok(!bad.test(s), `${f} reaches into ${bad}`);
  }
  assert.ok(!readFileSync(path.join(GAME, 'js/gfx/three.js'), 'utf8').includes('skyspine'));
  assert.ok(existsSync(path.join(GAME, 'js/kit/vendor/three.module.js')));
});

test('the seams behave as described', () => {
  assert.deepEqual(missing('actors', { load() {}, has() {}, create() {} }), []);
  assert.deepEqual(missing('actors', { load() {} }), ['has', 'create']);
  for (const k of ['renderer', 'actors', 'actor', 'materials', 'effects', 'scenery']) assert.ok(SEAMS[k].calls.length);
  const s = makeScreen(['stasis']); assert.equal(s.stasis, 0); assert.equal(s.fade, 0); assert.notEqual(s.focus, makeScreen().focus);

  const get = overrides(n => 'own:' + n);
  const off = get.use(n => (n === 'a' ? 'first' : undefined)); get.use(n => (n === 'b' ? 'second' : undefined));
  assert.deepEqual(['a', 'b', 'c'].map(n => get(n)), ['first', 'second', 'own:c']);
  off(); assert.equal(get('a'), 'own:a');

  const sp = new Speech(), l = { v: 'x', t: 'Hello', m: 'warm', w: 'meg' };
  assert.equal(sp.track(null, 0.1), null);
  assert.equal(sp.track(l, 0.1).t, 0); assert.equal(sp.track(l, 0.5).t, 0.5);
  assert.equal(sp.track(l, 0.1, null, 2).t, 2);
  assert.equal(sp.track(l, 0.1, { id: 'x', t: 3 }, 2).t, 3);
  assert.equal(sp.track(l, 0.1, { id: 'y', t: 9 }, 2).t, 2);
  assert.deepEqual({ ...sp.track(l, 0, { id: 'x', t: -1 }) }, { id: 'x', t: 0, text: 'Hello', mood: 'warm', who: 'meg' });
});

test('every fixed shot names a real moment', () => {
  const { shots } = json('shots.json');
  assert.ok(shots.length >= 16 && shots.length <= 24); assert.equal(new Set(shots.map(s => s.id)).size, shots.length);
  for (const s of shots) {
    const sc = ALL[C.sceneById(s.scene)?.i], o = s.opts || {}; assert.ok(sc, s.id);
    if (o.line) assert.ok(C.linesOf(sc).some(l => l.t.includes(o.line)), `${s.id}: line`);
    if (o.game && o.game !== true) assert.ok(sc.steps.some(st => st.k === 'game' && st.id === o.game), `${s.id}: game`);
    if (o.walk) assert.ok(sc.steps.some(st => st.k === 'explore' && (!o.goal || st.goal.includes(o.goal))), `${s.id}: walk`);
    if (o.near) assert.ok(buildLayout(sc.set, sc.look).marks[o.near[0]], `${s.id}: mark`);
  }
});

test('the voice inventory covers every line', async () => {
  const { voiceLines } = await import('./v2/voices.mjs');
  const rows = readFileSync(path.join(OUT, 'voices.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.deepEqual(rows, JSON.parse(JSON.stringify(voiceLines())), 'stale: run node tests/wrinkle-in-time/v2/inventory.mjs');
  const ids = new Set(rows.map(r => r.id)); assert.equal(ids.size, rows.length);
  for (const s of ALL) for (const l of C.linesOf(s)) assert.ok(ids.has(l.v), l.t);
  for (const r of rows) {
    assert.ok(r.text && r.speaker && r.direction && r.duration > 0 && r.offset === 0, r.id);
    assert.ok(r.byteOffset + r.byteLength <= statSync(path.join(REPO, r.file)).size, r.id);
  }
});

test('the cast inventory dresses every child and keeps their ages', () => {
  const { cast } = inv('cast.json'), by = Object.fromEntries(cast.map(c => [c.id, c]));
  const speaking = new Set(cast.flatMap(c => c.speakers.map(s => s.id)));
  for (const s of ALL) for (const l of C.linesOf(s)) if (l.w !== 'n') assert.ok(speaking.has(l.w), `no cast entry for ${l.w}`);
  for (const [id, age] of [['meg', 13], ['charles', 5], ['calvin', 14], ['sandy', 10]]) { assert.equal(by[id].recipe.age, age); assert.ok(by[id].child); }
  for (const c of cast.filter(c => c.child)) {
    for (const r of [c.recipe, ...Object.values(c.recipe.costumes || {})]) {
      assert.ok(r === c.recipe || r.age === undefined, `${c.id} keeps one age`);
      assert.ok((r.attire?.items?.length || 0) >= 2, `${c.id} is clothed`);
      assert.ok(!r.skin?.makeup && !['bust', 'hips', 'waist'].some(k => Object.hasOwn(Object(r.build), k)), `${c.id} stays a child`);
    }
  }
});

test('the set and name inventories match the game', async () => {
  const index = inv('sets/index.json'), names = inv('names.json');
  assert.deepEqual(index.sets.map(s => s.id).sort(), [...SET_NAMES].sort());
  for (const e of index.sets) {
    const d = inv('sets/' + e.file), L = buildLayout(d.id, d.default);
    assert.equal(d.colliders.length, L.solids.length, d.id);
    assert.deepEqual(Object.keys(d.marks), Object.keys(L.marks), d.id);
    assert.equal(d.lights.length, L.lights.length, d.id);
    assert.ok(d.screen.seconds > 0 && d.spawns.length, d.id);
    for (const p of [...d.props, ...d.scatter]) assert.ok(names.props[p.model], p.model);
  }
  const { names: fresh } = await import('./v2/names.mjs');
  assert.equal(readFileSync(path.join(OUT, 'names.json'), 'utf8'), stringify(await fresh()) + '\n', 'stale: run node tests/wrinkle-in-time/v2/inventory.mjs');
});
