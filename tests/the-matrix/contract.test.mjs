// Checks every chapter, set and line against the shared contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CHAPTERS } from '../../games/the-matrix/core/chapters.js';
import { SETS, LOADERS, loadChapter } from '../../games/the-matrix/core/registry.js';
import { CAST, LOOKS, AMBIENCE } from '../../games/the-matrix/core/vocab.js';
import { World } from '../../games/the-matrix/core/world.js';
import { autoplay } from '../../games/the-matrix/core/headless.js';
import { chapterLines, checkLines, EXTRA } from './tools/lines.mjs';

const GAME = resolve(import.meta.dirname, '../../games/the-matrix');
const only = process.env.MX_ONLY;
const mine = CHAPTERS.filter(c => !only || c.act === only || c.id === only);
const walk = d => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);

const BUDGET_MB = { gfx: 20, relief: 6, bake: 20, dress: 10, fx: 12, cast: 40, groom: 12, crowd: 10, machines: 12, anim: 10, combat: 5, audio: 30, awakening: 20, training: 20, betrayal: 20, rescue: 18, finale: 22, app: 4 };

test('every chapter has a loader', () => { for (const c of CHAPTERS) assert.ok(LOADERS[c.id], c.id); });

test('sets are well formed', () => {
  for (const [id, s] of Object.entries(SETS)) {
    assert.equal(s.id, id);
    for (const v of [{}, ...Object.values(s.variants || {})]) {
      const d = { ...s, ...v };
      if (d.look) assert.ok(LOOKS.includes(d.look), `${id}: look ${d.look}`);
      if (d.ambience) assert.ok(AMBIENCE.includes(d.ambience), `${id}: ambience ${d.ambience}`);
      new World({ ...d, colliders: [...(s.colliders || []), ...(v.colliders || [])] });
      for (const [k, a] of Object.entries(v.anchors || s.anchors || {})) assert.ok(Array.isArray(a) && a.length >= 3 && a.every(Number.isFinite), `${id}.${k}`);
    }
    for (const a of s.assets || []) assert.ok(existsSync(join(GAME, a)), `${id}: missing ${a}`);
  }
});

for (const c of [...mine, ...(only && only !== 'combat' ? [] : EXTRA)]) {
  test(`${c.id}: dialogue is directed and valid`, async () => {
    const lines = await chapterLines(c); assert.ok(lines, 'lines file');
    assert.deepEqual(checkLines(lines), []);
  });
}
for (const c of mine) {
  test(`${c.id}: playable start to finish`, async () => {
    const ch = await loadChapter(c.id);
    assert.equal(ch.id, c.id); assert.ok(ch.beats.length > 0 && ch.beats.length <= 32);
    assert.equal(new Set(ch.beats.map(b => b.id)).size, ch.beats.length, 'unique beat ids');
    for (const s of ch.sets || []) assert.ok(SETS[s], `set ${s}`);
    for (const k of ch.cast || []) { const [b, w] = k.split(':'); assert.ok(CAST[b], k); if (w) assert.ok(CAST[b][3].includes(w), k); }
    const r = await autoplay(ch, { quick: true, limit: 240 });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []);
    assert.equal(r.state, 'done', `stopped in ${r.beat}: ${r.reason || JSON.stringify(r.stuck)}`);
    assert.ok(!r.said.includes('(inline)'), 'dialogue must come from the lines file');
  });
  test(`${c.id}: every beat starts cold`, async () => {
    const ch = await loadChapter(c.id);
    for (let i = 1; i < ch.beats.length; i++) {
      const r = await autoplay(ch, { quick: true, beat: i, single: true, limit: 240 });
      assert.ifError(r.error); assert.ok(r.beats.length === 1, `beat ${ch.beats[i].id}: ${r.reason || JSON.stringify(r.stuck)}`);
    }
  });
}

test('assets stay within budget and use web formats', () => {
  for (const [o, mb] of Object.entries(BUDGET_MB)) {
    if (only && o !== only) continue;
    const files = walk(join(GAME, 'assets', o)), size = files.reduce((n, f) => n + statSync(f).size, 0);
    assert.ok(size <= mb * 1.15 * 2 ** 20, `${o}: ${(size / 2 ** 20).toFixed(1)} MB over ${mb} MB`);
    for (const f of files) { if (/assets\/gfx\/hdri\/[^/]+\.hdr$/.test(f) && statSync(f).size < 3 * 2 ** 20) continue;
      assert.doesNotMatch(f, /\.(blend\d?|psd|exr|hdr|wav|py|fbx|obj|tga|zip)$/i, f); assert.ok(statSync(f).size < 12 * 2 ** 20, f); }
  }
});

test('simulation code is free of DOM and three.js', () => {
  for (const f of [...walk(join(GAME, 'core')), join(GAME, 'combat/sim.js'), join(GAME, 'anim/meta.js')]) {
    if (!f.endsWith('.js')) continue;
    assert.doesNotMatch(readFileSync(f, 'utf8'), /from\s+['"][^'"]*(vendor|\/gfx\/|\/app\/)/, f);
  }
});

test('lit surfaces use physically based materials', () => {
  const dirs = only ? [join(GAME, only), join(GAME, 'acts', only)] : [GAME];
  const old = dirs.flatMap(walk).filter(f => /\.m?js$/.test(f) && !f.includes('/vendor/') && /new\s+(?:[\w$]+\.)?Mesh(?:Lambert|Phong|Toon|Matcap)Material\b/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(old, []);
});

test('every module parses', async () => {
  const { spawnSync } = await import('node:child_process');
  const dirs = only ? [join(GAME, only), join(GAME, 'acts', only)] : [GAME];
  const files = dirs.flatMap(walk).filter(f => /\.m?js$/.test(f) && !f.includes('/vendor/'));
  // One child parses them all without running anything.
  const src = `const vm=require('vm'),fs=require('fs');const bad=[];for(const f of fs.readFileSync(0,'utf8').split('\\n').filter(Boolean)){try{new vm.SourceTextModule(fs.readFileSync(f,'utf8'),{identifier:f})}catch(e){bad.push(f+': '+e.message)}}console.log(JSON.stringify(bad))`;
  const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '-e', src], { input: files.join('\n'), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), []);
});
