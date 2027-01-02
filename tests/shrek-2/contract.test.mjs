// Every chapter, stage and line against the shared contract. S2_ONLY=<owner> narrows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CHAPTERS } from '../../games/shrek-2/core/chapters.js';
import { STAGES, LOADERS, loadChapter } from '../../games/shrek-2/core/registry.js';
import { who, LIGHTING, AMBIENCE } from '../../games/shrek-2/core/ids.js';
import { EXTRA } from '../../games/shrek-2/core/extra.js';
import { Collide } from '../../games/shrek-2/core/collide.js';
import { autoplay } from '../../games/shrek-2/core/autoplay.js';
import { chapterLines, checkLines, EXTRA_LINES } from './tools/lines.mjs';

const GAME = resolve(import.meta.dirname, '../../games/shrek-2'), only = process.env.S2_ONLY;
const mine = CHAPTERS.filter(c => !only || c.act === only || c.id === only);
const walk = d => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
export const BUDGET_MB = { gfx: 28, fx: 14, cast: 28, folk: 20, beasts: 18, anim: 10, play: 3, audio: 44, arrival: 24, potion: 24, ball: 24, app: 3 };

test('every chapter loads', () => { for (const c of CHAPTERS) assert.ok(LOADERS[c.id], c.id); });
test('stages are well formed', () => {
  for (const [id, s] of Object.entries(STAGES)) {
    assert.equal(s.id, id);
    for (const v of [{}, ...Object.values(s.variants || {})]) {
      const d = { ...s, ...v };
      if (d.lighting) assert.ok(LIGHTING.includes(d.lighting) || EXTRA.lighting.includes(d.lighting), `${id}: lighting ${d.lighting}`);
      if (d.ambience) assert.ok(AMBIENCE.includes(d.ambience) || EXTRA.ambience.includes(d.ambience), `${id}: ambience ${d.ambience}`);
      new Collide({ ...d, solids: [...(s.solids || []), ...(v.solids || [])] });
      for (const [k, m] of Object.entries(d.marks || {})) assert.ok(Array.isArray(m) && m.length >= 2 && m.every(Number.isFinite), `${id}.${k}`);
    }
    for (const a of s.assets || []) assert.ok(existsSync(join(GAME, a)), `${id}: missing ${a}`);
  }
});
test('shared stages keep their names', () => {
  const S = JSON.parse(readFileSync(join(import.meta.dirname, 'shared.json'), 'utf8'));
  for (const [id, s] of Object.entries(S)) { assert.ok(STAGES[id], id); for (const k of ['marks', 'props', 'variants']) for (const n of s[k]) assert.ok(STAGES[id][k]?.[n], `${id}.${k}.${n}`); }
});
for (const c of [...mine, ...EXTRA_LINES.filter(c => !only || c.act === only)]) test(`${c.id}: dialogue`, async () => { const L = await chapterLines(c); assert.ok(L, 'lines file'); assert.deepEqual(checkLines(L), []); });
for (const c of mine) {
  test(`${c.id}: plays through`, async () => {
    const ch = await loadChapter(c.id); assert.equal(ch.id, c.id);
    assert.ok(ch.scenes.length > 0 && ch.scenes.length <= 32); assert.equal(new Set(ch.scenes.map(s => s.id)).size, ch.scenes.length, 'unique scene ids');
    for (const s of ch.stages || []) assert.ok(STAGES[s], `stage ${s}`);
    for (const k of ch.cast || []) assert.ok(who(k).known, k);
    const r = await autoplay(ch, { quick: true, limit: 240 });
    assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', `stopped in ${r.scene}: ${r.reason || JSON.stringify(r.stuck)}`);
    assert.ok(!r.said.includes('(inline)'), 'dialogue belongs in the lines file');
  });
  test(`${c.id}: each scene starts cold`, async () => {
    const ch = await loadChapter(c.id);
    for (let i = 1; i < ch.scenes.length; i++) { const r = await autoplay(ch, { quick: true, scene: i, single: true, limit: 240 }); assert.ifError(r.error); assert.equal(r.scenes.length, 1, `${ch.scenes[i].id}: ${r.reason || JSON.stringify(r.stuck)}`); }
  });
}
test('asset budgets and formats', () => {
  for (const [o, mb] of Object.entries(BUDGET_MB)) {
    if (only && o !== only) continue; const files = walk(join(GAME, 'assets', o)), size = files.reduce((n, f) => n + statSync(f).size, 0) / 2 ** 20;
    assert.ok(size <= mb * 1.1, `${o}: ${size.toFixed(1)} MB > ${mb} MB`);
    for (const f of files) { assert.doesNotMatch(f, /\.(blend\d?|psd|exr|wav|py|fbx|obj|tga|zip|mp4)$/i, f); assert.ok(statSync(f).size < 12 * 2 ** 20, f); }
  }
});
const dirs = only ? [join(GAME, only), join(GAME, 'acts', only)] : [GAME], code = dirs.flatMap(walk).filter(f => /\.m?js$/.test(f) && !f.includes('/vendor/'));
test('modules parse and use PBR materials', () => {
  const src = `const vm=require('vm'),fs=require('fs'),bad=[];for(const f of fs.readFileSync(0,'utf8').split('\\n').filter(Boolean)){try{new vm.SourceTextModule(fs.readFileSync(f,'utf8'))}catch(e){bad.push(f+': '+e.message)}}console.log(JSON.stringify(bad))`;
  const r = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '-e', src], { input: code.join('\n'), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(r.stdout), []);
  assert.deepEqual(code.filter(f => /new\s+(?:[\w$]+\.)?Mesh(?:Lambert|Phong|Toon|Matcap)Material\b/.test(readFileSync(f, 'utf8'))), []);
});
