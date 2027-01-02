// Every chapter, set and line against the shared contract. ONLY=<module|group|chapter> narrows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CHAPTERS } from '../../games/shrek/engine/chapters.js';
import { SETS, LOADERS, loadChapter } from '../../games/shrek/engine/registry.js';
import { CAST, LIGHTS, AMBIENCE, EMITTERS } from '../../games/shrek/engine/vocab.js';
import { World } from '../../games/shrek/engine/world.js';
import { autoplay } from '../../games/shrek/engine/autoplay.js';
import { SOURCES, linesOf, check } from './tools/lines.mjs';

const GAME = resolve(import.meta.dirname, '../../games/shrek'), only = process.env.ONLY;
const files = d => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)])) : []);
export const BUDGET = { gfx: 20, nature: 12, fx: 8, heroes: 24, beasts: 10, folk: 16, anim: 8, play: 2, audio: 32, swamp: 14, duloc: 14, wilds: 14, app: 3 };
// Modules built together share one pooled budget.
export const GROUPS = { world: ['gfx', 'nature', 'fx'], cast: ['heroes', 'beasts', 'folk'] };
const mods = only ? GROUPS[only] || (only === 'story' ? ['swamp'] : only.split(',')) : Object.keys(BUDGET);
const mine = x => !only || mods.includes(x.realm) || x.id === only;

test('every chapter loads', () => { for (const c of CHAPTERS) assert.ok(LOADERS[c.id], c.id); });

test('sets are well formed', () => {
  for (const [id, s] of Object.entries(SETS)) {
    assert.equal(s.id, id);
    for (const v of [{}, ...Object.values(s.variants || {})]) {
      const d = { ...s, ...v };
      if (d.light) assert.ok(LIGHTS.includes(d.light), `${id}: light ${d.light}`);
      if (d.amb) assert.ok(AMBIENCE.includes(d.amb), `${id}: amb ${d.amb}`);
      for (const e of d.emitters || []) assert.ok(EMITTERS.includes(e.fx), `${id}: emitter ${e.fx}`);
      const w = new World({ ...d, colliders: [...(s.colliders || []), ...(v.colliders || [])] });
      for (const [k, m] of Object.entries(d.marks || {})) { const p = Array.isArray(m) ? m : m.at; assert.ok(Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite), `${id}.${k}`); }
      if (w.terrain) assert.ok(Number.isFinite(w.terrain.height(0, 0)), id);
    }
    for (const a of s.assets || []) assert.ok(existsSync(join(GAME, a)), `${id}: missing ${a}`);
  }
});

for (const s of SOURCES.filter(mine)) test(`${s.id}: dialogue`, async () => { const L = await linesOf(s); if (s.id === 'barks' && !L) return; assert.ok(L, s.file); assert.deepEqual(check(L), []); });

for (const c of CHAPTERS.filter(mine)) {
  test(`${c.id}: plays through`, async () => {
    const ch = await loadChapter(c.id);
    assert.equal(ch.id, c.id); assert.ok(ch.scenes.length > 0 && ch.scenes.length <= 40);
    assert.equal(new Set(ch.scenes.map(s => s.id)).size, ch.scenes.length, 'scene ids are unique');
    for (const s of ch.scenes) assert.ok(s.title && Array.isArray(s.film) && s.film.length === 2, `${s.id}: needs title and film`);
    for (const s of ch.sets || []) assert.ok(SETS[s], `set ${s}`);
    for (const k of ch.cast || []) { const [b, w] = k.split(':'); assert.ok(CAST[b] && (!w || CAST[b].looks.includes(w)), k); }
    const r = await autoplay(ch, { quick: true, limit: 240 });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []);
    assert.equal(r.state, 'done', `stopped in ${r.scene}: ${r.why || JSON.stringify(r.stuck)}`);
    assert.ok(!r.said.includes('(inline)'), 'dialogue belongs in the lines file');
  });
  test(`${c.id}: each scene starts cold`, async () => {
    const ch = await loadChapter(c.id);
    for (let i = 1; i < ch.scenes.length; i++) { const r = await autoplay(ch, { quick: true, scene: i, single: true, limit: 240 }); assert.ifError(r.error); assert.equal(r.scenes.length, 1, `${ch.scenes[i].id}: ${r.why || JSON.stringify(r.stuck)}`); }
  });
}

test('asset budgets and formats', () => {
  const pooled = new Set(Object.values(GROUPS).flat());
  const pools = { ...GROUPS, ...Object.fromEntries(Object.keys(BUDGET).filter(o => !pooled.has(o)).map(o => [o, [o]])) };
  for (const [o, list] of Object.entries(pools)) {
    if (!list.some(m => mods.includes(m))) continue;
    const mb = list.reduce((n, m) => n + BUDGET[m], 0), fs = list.flatMap(m => files(join(GAME, 'assets', m))), size = fs.reduce((n, f) => n + statSync(f).size, 0) / 2 ** 20;
    assert.ok(size <= mb * 1.1, `${o}: ${size.toFixed(1)} MB of ${mb} MB`);
    for (const f of fs) { assert.doesNotMatch(f, /\.(blend\d?|psd|exr|wav|py|fbx|obj|tga|zip|srt|pdf|mp4)$/i, f); assert.ok(statSync(f).size < 12 * 2 ** 20, f); }
  }
});

const scope = () => (only ? mods.flatMap(m => [join(GAME, m), join(GAME, 'realms', m)]) : [GAME]).flatMap(files).filter(f => /\.m?js$/.test(f) && !f.includes('/vendor/'));
test('simulation stays free of rendering code', () => {
  for (const f of [...files(join(GAME, 'engine')), ...files(join(GAME, 'play')).filter(f => !f.endsWith('view.js')), join(GAME, 'anim/info.js'), join(GAME, 'anim/body.js'), join(GAME, 'nature/sets.js')])
    if (f.endsWith('.js')) assert.doesNotMatch(readFileSync(f, 'utf8'), /^import .* from ['"][^'"]*(vendor|\/gfx\/|\/app\/)/m, f);
});
test('lit surfaces are physically based', () => { assert.deepEqual(scope().filter(f => /new\s+(?:\w+\.)?Mesh(Lambert|Phong|Toon|Matcap)Material/.test(readFileSync(f, 'utf8'))), []); });
test('every module parses', () => {
  const src = `const vm=require('vm'),fs=require('fs'),bad=[];for(const f of fs.readFileSync(0,'utf8').split('\\n').filter(Boolean)){try{new vm.SourceTextModule(fs.readFileSync(f,'utf8'))}catch(e){bad.push(f+': '+e.message)}}console.log(JSON.stringify(bad))`;
  const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '-e', src], { input: scope().join('\n'), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(r.stdout), []);
});
