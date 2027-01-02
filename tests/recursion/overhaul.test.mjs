// Guards the seams between game and renderer, and the inputs the overhaul is built from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chapters, voiceIndex, read } from './v2/lib.mjs';
import { Book, AREAS, verdict, nextArea } from './v2/book.mjs';
import { CAST } from '../../games/recursion/core/cast.js';
import { LAYOUTS } from '../../games/recursion/core/layouts.js';
import { validSave } from '../../games/recursion/core/net.js';

const here = f => new URL('./v2/' + f, import.meta.url);
const json = f => JSON.parse(readFileSync(here(f), 'utf8'));

test('game code reaches rendering only through the seams', () => {
  for (const f of ['main', 'trailer', 'hud', 'input', 'audio', 'live']) {
    const s = read(`js/${f}.js`);
    for (const m of s.matchAll(/from '\.\/gfx\/([\w/]+)\.js'|import\('\.\/gfx\/([\w/]+)\.js'\)/g)) assert.ok(['view', 'quality', 'three'].includes(m[1] || m[2]), `${f}.js imports gfx/${m[1] || m[2]}`);
    assert.doesNotMatch(s, /view\.(R|K|fx)\b/, f);
  }
  const inner = ['renderer', 'post', 'materials', 'pom', 'surface', 'fx', 'actors', 'people', 'three', 'sky'];
  for (const f of readdirSync(new URL('../../games/recursion/js/gfx/', import.meta.url))) {
    const name = f.replace(/\.js$/, ''); if (!f.endsWith('.js') || inner.includes(name)) continue;
    const s = read(`js/gfx/${f}`);
    assert.doesNotMatch(s, /from '\.\/(renderer|post|materials|pom|surface|fx|actors|people)\.js'/, f);
    assert.doesNotMatch(s, /new THREE\.\w*Material\(|\.uniforms\b|userData\.u\b/, f);
  }
});

test('every voiced line is in the lip sync manifest', () => {
  const lines = readFileSync(here('inventory/voices.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  const seen = new Set();
  for (const l of lines) {
    assert.ok(!seen.has(l.id), l.id); seen.add(l.id);
    const n = +l.group.slice(2), e = voiceIndex(n)[l.id];
    assert.ok(e, l.id); assert.deepEqual([l.byteOffset, l.byteLength], [e[0], e[1]], l.id);
    assert.ok(l.text && l.speaker && l.direction && l.duration > 0, l.id);
    assert.equal(!!l.silent, l.shown === 'thought', l.id);
    assert.ok(l.byteOffset + l.byteLength <= statSync(new URL('../../' + l.file, import.meta.url)).size);
  }
  const total = new Set(); for (let n = 0; n <= 23; n++) for (const id of Object.keys(voiceIndex(n))) total.add(id);
  assert.equal(lines.length, total.size);
});

test('the cast recipe covers every look and marks minors', () => {
  const { people, unused, crowd } = json('inventory/cast.json'), { cast } = json('inventory/cast-recipe.json');
  const have = new Set([...Object.keys(unused), ...crowd.map(c => c.look)]);
  for (const p of people) for (const l of p.looks) {
    have.add(l.look);
    const [id, c] = l.kit.split(':'), r = c ? cast[id].costumes[c] : cast[id];
    assert.equal(r.age, l.age, l.look);
    if (l.age < 18) assert.ok(l.minor && r.minor, l.look);
  }
  for (const k of Object.keys(CAST)) assert.ok(have.has(k), k);
  for (const k of ['meg', 'helena3']) assert.ok(people.some(p => p.looks.some(l => l.look === k && l.minor)), k);
});

test('exported sets match the collision layout', async () => {
  const index = json('inventory/sets/index.json').sets, have = new Set();
  for (const s of index) {
    const d = json(`inventory/sets/${s.file}`), L = LAYOUTS[s.id];
    assert.equal(d.collision.areas.length, L.areas.length); assert.equal(d.collision.blocks.length, (L.blocks || []).length);
    for (const v of Object.keys(d.variants)) { have.add(`${s.id}:${v}`); assert.ok(d.variants[v].layout.avoid.includes('#weapon')); }
  }
  for (const c of await chapters()) for (const s of c.scenes) assert.ok(have.has(`${s.set}:${s.look}`), `${s.set}:${s.look}`);
});

test('fixed shots point at real scenes', async () => {
  const all = await chapters();
  for (const f of ['shots.json', 'motion.json']) {
    const ids = new Set();
    for (const s of json(f).shots) {
      assert.match(s.id, /^[\w.-]+$/); assert.ok(!ids.has(s.id), s.id); ids.add(s.id);
      const [n, id] = s.scene.split('.'), sc = all[n - 1]?.scenes.find(q => q.id === id);
      assert.ok(sc, s.scene);
      if (f === 'shots.json') assert.ok(AREAS.includes(s.area), s.id);
      if (s.opts.line) assert.ok(JSON.stringify(sc).includes(s.opts.line), s.opts.line);
      if (typeof s.opts.step === 'string') assert.ok(sc.steps.some(t => t.k === s.opts.step || t.engine === s.opts.step || t.id === s.opts.step), s.id);
    }
  }
});

test('baseline saves are valid', () => {
  const { cases } = json('baseline-save.json');
  assert.ok(cases.length >= 5);
  for (const c of cases) { assert.ok(validSave(JSON.parse(c.storage['labs.recursion.auto-v1']).data), c.name); assert.deepEqual(JSON.parse(c.storage['recursion.mark-v1']), c.save, c.name); }
});

test('improvement loops are logged, counted and stopped by the rule', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rc-loops-')), front = '---\ncursor:\n  subagentId: "x"\n---\n\n';
  try {
    writeFileSync(join(dir, 'loops.md'), front + '# old\n'); writeFileSync(join(dir, 'status.md'), '# s\n\n- Loops: 0\n');
    const b = new Book(dir), l = { problem: 'flat walls', fix: 'rebuilt the lab', gain: 'medium', areas: ['places'] };
    assert.throws(() => b.add({ ...l, gain: 'huge' }));
    b.add(l); b.add({ ...l, gain: 'small' }); b.revert();
    assert.equal(b.add({ ...l, areas: ['characters'] }).n, 3);
    assert.equal(b.deploy('abc123').length, 2);
    const md = readFileSync(join(dir, 'loops.md'), 'utf8');
    assert.ok(md.startsWith(front)); assert.match(md, /## Loop 2 \(reverted, not counted\)/); assert.equal(md.match(/`abc123`/g).length, 3);
    assert.match(readFileSync(join(dir, 'status.md'), 'utf8'), /- Loops: 2\n/);
    assert.equal(new Book(dir).count, 2);
    assert.equal(nextArea(b.loops, ['places', 'characters', 'motion']), 'motion');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const many = (n, gain) => Array.from({ length: n }, () => ({ gain }));
  assert.equal(verdict(many(19, 'small')).state, 'continue');
  assert.equal(verdict(many(20, 'small')).state, 'diminishing');
  assert.equal(verdict([...many(30, 'medium'), ...many(3, 'small')]).state, 'continue');
  assert.equal(verdict(many(100, 'large')).state, 'done');
});
