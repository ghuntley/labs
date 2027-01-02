// Every chapter must be well formed and finishable. S3_ONLY=<owner|chapter> narrows the run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CHAPTERS } from '../../games/shrek-the-third/core/chapters.js';
import { SETS, PARTS, loadChapter } from '../../games/shrek-the-third/core/registry.js';
import { autoplay } from '../../games/shrek-the-third/core/headless.js';
import { KNOWN } from '../../games/shrek-the-third/core/known.js';
import * as V from '../../games/shrek-the-third/core/vocab.js';
import { SIZES } from '../../games/shrek-the-third/world/sizes.js';
import { Collide } from '../../games/shrek-the-third/core/collide.js';
import { packs, readPack, problems } from './tools/lines.mjs';
import { checkOverlay } from './tools/overlay.mjs';
import { fixture } from './tools/fixture.mjs';
import { GAME } from './tools/lib.mjs';

const only = process.env.S3_ONLY, strict = !!process.env.S3_STRICT;
const mine = CHAPTERS.filter(c => !only || c.owner === only || c.id === only);
const placeholder = c => existsSync(join(GAME, `story/${c.owner}/${c.id}.js`)) && readFileSync(join(GAME, `story/${c.owner}/${c.id}.js`), 'utf8').includes('// PLACEHOLDER');
const SHARED = JSON.parse(readFileSync(new URL('./shared.json', import.meta.url), 'utf8'));

test('set ids are unique and shared sets keep their names', () => {
  const seen = new Set();
  for (const [o, p] of Object.entries(PARTS)) for (const [id, s] of Object.entries(p.sets || {})) { assert.ok(!seen.has(id), `duplicate set ${id}`); seen.add(id); assert.equal(s.id, id, `${o}: set id`); }
  for (const [id, s] of Object.entries(SHARED)) { assert.ok(SETS[id], id); for (const m of s.marks) assert.ok(SETS[id].marks[m], `${id} lost mark ${m}`); for (const v of s.variants) assert.ok(SETS[id].variants[v], `${id} lost variant ${v}`); }
});
test('sets are valid', () => {
  for (const [o, p] of Object.entries(PARTS)) {
    if (only && o !== only) continue;
    for (const [id, s] of Object.entries(p.sets || {})) {
      assert.ok(KNOWN.LOOKS.has(s.look), `${id}: look ${s.look}`); assert.ok(KNOWN.AMBIENCE.has(s.ambience || 'none'), `${id}: ambience ${s.ambience}`);
      assert.equal(s.bounds?.length, 6, `${id}: bounds`); assert.ok(s.marks?.start, `${id}: needs a start mark`);
      new Collide(s);
      for (const [m, v] of Object.entries(s.marks)) assert.ok(Array.isArray(v) && v.length >= 2 && v.every(Number.isFinite), `${id}: mark ${m}`);
      for (const a of s.assets || []) assert.ok(existsSync(join(GAME, a)), `${id}: missing ${a}`);
      for (const e of s.emitters || []) assert.ok(KNOWN.EMITTERS.has(e.fx), `${id}: emitter ${e.fx}`);
    }
  }
});
test('every kit prop has a size', () => { for (const p of V.PROPS) assert.ok(SIZES[p], p); });
test('dialogue is well formed', async () => {
  for (const p of packs()) { if (only && p.owner !== only && p.id !== only) continue; const L = await readPack(p); assert.deepEqual(problems(L), [], p.id); if (strict) assert.ok(!Object.values(L).some(l => l.dir === 'placeholder'), p.id); }
});
test('assets stay within limits', () => {
  const walk = d => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
  for (const f of walk(join(GAME, 'assets'))) { assert.ok(statSync(f).size < 16e6, `${f} over 16 MB`); assert.ok(!/\.(blend\d?|psd|exr|zip|py|wav)$/.test(f), `${f} does not belong in assets`); assert.ok(!/\/\d{6}\.jpg$/.test(f), `${f} looks like a reference frame`); }
});
if (!only || only === 'play') for (const quick of [false, true]) test(`shared minigames finish${quick ? ' quickly' : ''}`, async () => {
  const r = await autoplay(fixture(V.GAMES), { quick, limit: 240 });
  assert.equal(r.state, 'done', `${r.beat}: ${r.error?.stack || r.reason || JSON.stringify(r.stuck)}`); assert.deepEqual(r.warnings, []);
  for (const k of V.GAMES) assert.ok(r.game.vars[k] >= 0.5, `${k} scored ${r.game.vars[k]}`);
});
for (const c of mine) {
  test(`${c.id}: plays through`, async () => {
    const ch = await loadChapter(c.id), ph = placeholder(c);
    if (strict) assert.ok(!ph, 'still a placeholder');
    assert.equal(ch.id, c.id); assert.ok(ch.beats.length >= 1 && ch.beats.length <= 32);
    assert.equal(new Set(ch.beats.map(b => b.id)).size, ch.beats.length, 'duplicate beat id');
    for (const s of ch.sets || []) assert.ok(SETS[s], `unknown set ${s}`);
    for (const k of ch.cast || []) { const [id, co] = k.split(':'); assert.ok(V.CAST[id], `unknown cast ${k}`); if (co) assert.ok(V.CAST[id][3].includes(co), `unknown costume ${k}`); }
    for (const b of ch.beats) { assert.ok(b.title, `${b.id}: title`); assert.ok(b.set && SETS[b.set], `${b.id}: every beat names its set`); if (!ph) assert.ok(Array.isArray(b.film) && b.film[1] >= b.film[0], `${b.id}: film range`); }
    const r = await autoplay(ch, { limit: 600 });
    assert.equal(r.state, 'done', `${r.beat}: ${r.error?.stack || r.reason || JSON.stringify(r.stuck)}`);
    assert.deepEqual(r.warnings, []);
    assert.ok(!r.said.includes('(inline)'), 'inline lines cannot be voiced; put them in the lines file');
    assert.ok(JSON.stringify(r.game.carry).length < 800, 'g.carry too large');
  });
  if (!placeholder(c)) {
    test(`${c.id}: every scene starts cold`, async () => {
      const ch = await loadChapter(c.id);
      for (let i = 1; i < ch.beats.length; i++) { const r = await autoplay(ch, { beat: i, single: true, quick: true, limit: 300 }); assert.ok(r.beats.length, `${ch.beats[i].id}: ${r.error?.stack || r.reason || JSON.stringify(r.stuck)}`); assert.deepEqual(r.warnings, [], ch.beats[i].id); }
    });
    test(`${c.id}: overlays keep the middle clear`, async () => assert.deepEqual((await checkOverlay(c.id)).bad, []));
  }
}
if (!only || only === 'play') test('staging: a placed facing sticks and framed shots can follow', async () => {
  const ch = { id: 'fixture', mode: true, sets: ['meadow'], cast: ['shrek', 'donkey'], lines: {}, beats: [{ id: 'a', title: 'a', set: 'meadow', async run(g) {
    const s = g.hero('shrek', [0, 0, 0, 0]), d = g.spawn('donkey', [3, 0, 0]);
    d.turn(s); d.place([3, 0, 0, 1]); await g.wait(0.5); g.vars.yaw = d.yaw;
    g.cam.frame(d, 'medium', { track: true }); const l0 = [...g.cam.look];
    d.place([5, 0, 0, 1]); await g.wait(1); g.vars.moved = g.cam.look[0] - l0[0];
  } }] };
  const r = await autoplay(ch, { limit: 20 });
  assert.equal(r.state, 'done', r.error?.stack); assert.equal(r.game.vars.yaw, 1); assert.ok(Math.abs(r.game.vars.moved - 2) < 0.05);
});
