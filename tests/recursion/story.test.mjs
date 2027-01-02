// The script is complete, consistent and playable end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { compileAll, compileSide, coverage, lines, parse, STORY_PAGES, SPEAKERS } from './story/compile.mjs';
import { CHAPTERS } from '../../games/recursion/story/index.js';
import { Game, walk, looksOf } from '../../games/recursion/core/game.js';
import { LAYOUTS } from '../../games/recursion/core/layouts.js';
import { free, findPath } from '../../games/recursion/core/nav.js';
import { CAST } from '../../games/recursion/core/cast.js';
import { ENGINES, MODES } from '../../games/recursion/core/engines.js';
import { LIMITS, blank, validSave } from '../../games/recursion/core/net.js';
import { T } from '../../games/recursion/core/tuning.js';
import { MOODS } from '../../games/recursion/js/synth.js';

const root = new URL('../../games/recursion/', import.meta.url);
const src = f => readFileSync(new URL(f, root), 'utf8');
const meta = f => { const b = inflateSync(readFileSync(new URL('assets/' + f, root))); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); };
const all = compileAll();
const scenes = all.flatMap(c => c.scenes.map(s => ({ ...s, ch: c.n })));
const bodyOf = st => [...walk(st.body), ...walk(st.pre), ...(st.spots || []).flatMap(s => [...walk(s.body)])];

test('the compiler reads the script and rejects nonsense', () => {
  const c = parse('# 1 | One | Book | Sub\n== a | A | Today\nset lobby\nplay barry start\ntalk\n3-4 barry@phone:calm/soft | {sigh} Hello.\n? Ask\n* Yes\n5 n:calm | Fine.\n* No\nend?\nend');
  const [l, q] = c.scenes[0].steps[0].body;
  assert.equal(l.t, 'Hello.'); assert.equal(l.q, 4); assert.equal(l.fx, 'phone'); assert.equal(q.opts.length, 2);
  assert.throws(() => parse('# 1 | One\n== a | A\nwhat'));
  assert.throws(() => parse('# 1 | One\n== a | A\ntalk\n3 nobody:calm | Hi\nend'));
});

test('shipped chapters match the scripts', async () => {
  for (const c of [compileSide(), ...all]) assert.deepEqual((await import(new URL(`story/ch${c.n}.js`, root))).default, JSON.parse(JSON.stringify(c)), `chapter ${c.n}: run compile.mjs`);
  assert.deepEqual(CHAPTERS.map(c => c.title), all.map(c => c.title));
});

test('every story page of the novel is covered', () => {
  assert.deepEqual(all.map(c => c.n), Array.from({ length: LIMITS.ch }, (_, i) => i + 1));
  const seen = coverage(all);
  for (const [a, b] of STORY_PAGES) for (let p = a; p <= b; p++) assert.ok(seen.has(p), `page ${p}`);
  for (const c of all) {
    assert.ok(c.title && c.book && c.sub && c.scenes.length <= LIMITS.sc);
    assert.ok(c.scenes.some(s => s.steps.some(st => st.k !== 'talk')), `chapter ${c.n} has something to play`);
  }
});

test('every reference in the script resolves', () => {
  const sfx = new Set([...src('js/synth.js').matchAll(/case '(\w+)'/g)].map(m => m[1]));
  const poses = new Set(['idle', ...[...src('js/gfx/actors.js').match(/const POSES = \{([\s\S]*?)\n\};/)[1].matchAll(/(\w+): \{/g)].map(m => m[1])]);
  const sets = ['sets1', 'sets2', 'sets3'].map(f => src(`js/gfx/${f}.js`)).join('\n'), course = src('js/gfx/course.js'), hero = meta('models/hero.bin').m;
  const cmds = new Set(['pose', 'go', 'put', 'stay', 'look', 'enter', 'leave', 'echo', 'sfx', 'shift', 'deja', 'flash', 'shake', 'dim', 'dark', 'fog', 'holo', 'warp', 'freeze', 'fade', 'color']);
  const ids = new Set();
  for (const k in LAYOUTS) assert.match(sets, new RegExp(`\\n  ${k}\\(k\\)`), k);
  for (const s of scenes) {
    const L = LAYOUTS[s.set], at = m => `${s.ch}.${s.id}: ${m}`, mark = m => assert.ok(L.marks[m], at('mark ' + m));
    assert.ok(L, at(s.set)); assert.ok(MOODS[s.music], at(s.music)); assert.ok(s.steps.length <= LIMITS.step);
    for (const l of looksOf(s)) assert.ok(CAST[l], at(l));
    const who = new Set();
    for (const c of [s.play, ...s.cast]) { mark(c.at); who.add(c.who); if (c.pose) assert.ok(poses.has(c.pose), at(c.pose)); }
    for (const f of s.follow || []) assert.ok(who.has(f), at(f));
    for (const st of s.steps) {
      for (const b of bodyOf(st)) {
        if (b.opts) assert.ok(b.opts.length >= 2 && b.opts.length <= 4);
        if (!b.c) continue;
        assert.ok(cmds.has(b.c), at(b.c));
        if (b.c === 'enter') who.add(b.a[0].split('/')[0]);
        if (['pose', 'go', 'put', 'stay', 'leave'].includes(b.c)) assert.ok(who.has(b.a[0]), at(b.a[0]));
        if (b.c === 'pose') assert.ok(poses.has(b.a[1]), at(b.a[1]));
        if (b.c === 'go' || b.c === 'put' || b.c === 'enter') mark(b.a[1]);
        if (b.c === 'sfx') assert.ok(sfx.has(b.a[0]), at(b.a[0]));
      }
      if (st.k === 'talk') assert.ok(st.body.length <= LIMITS.sub);
      if (st.k === 'explore') { assert.ok(st.spots.length <= 8 && st.spots.some(p => p.kind !== 'see'), at(st.goal)); for (const p of st.spots) mark(p.at); for (const f of st.follow || []) assert.ok(who.has(f), at(f)); }
      if (st.k === 'game') {
        assert.ok(ENGINES[st.engine] && st.title && st.tip && !ids.has(st.id), at(st.id)); ids.add(st.id);
        if (st.engine === 'deduce') { assert.ok(st.asks.length); for (const a of st.asks) assert.ok(a.a.length >= 2 && a.a.length <= 4 && new Set(a.a).size === a.a.length, at(a.t)); }
        if (st.engine === 'sort') for (const a of st.asks) assert.deepEqual([...a.a].sort(), [st.cfg.a, st.cfg.b].sort(), at(a.t));
        if (st.engine === 'map') assert.ok(st.bits.some(b => !b.fake));
        if (st.engine === 'run') { assert.ok(MODES[st.cfg.mode]); assert.ok(course.includes(`\n  ${st.cfg.course}: {`), at(st.cfg.course)); if (st.cfg.car) assert.ok(hero[st.cfg.car]); if (st.cfg.chase) assert.ok(CAST[st.cfg.chase]); }
        if (st.cfg.to) mark(st.cfg.to);
      }
    }
  }
  for (const c of all) for (const l of lines(c)) assert.ok(l.t.length > 0 && l.t.length <= 200 && l.w in SPEAKERS, l.t);
});

test('every figure and every model the sets use is packed', () => {
  const shared = Object.fromEntries([...src('js/gfx/actors.js').match(/SHARED = \{([^}]*)\}/)[1].matchAll(/(\w+): '(\w+)'/g)].map(m => [m[1], m[2]]));
  for (const [k, c] of Object.entries(CAST)) { assert.ok(existsSync(new URL(`assets/cast/${shared[c.body] || c.body}.bin`, root)), k); assert.ok(existsSync(new URL(`assets/cast/${c.body}.webp`, root)), k); }
  const have = new Set([...Object.keys(meta('models/hero.bin').m), ...Object.keys(meta('models/props.bin').m)]);
  for (const f of ['kit', 'sets1', 'sets2', 'sets3', 'course', 'view', 'people']) {
    const s = src(`js/gfx/${f}.js`);
    for (const m of s.matchAll(/(?:\bk|\bthis)\.(?:m|mh|obj)\('(\w+)'|instance\('(\w+)'/g)) assert.ok(have.has(m[1] || m[2]), `${f}: ${m[1] || m[2]}`);
  }
});

test('objectives can be reached on foot', () => {
  for (const s of scenes) {
    const L = LAYOUTS[s.set], [x, z] = L.marks[s.play.at];
    for (const st of s.steps) for (const p of st.spots || []) {
      const [tx, tz] = L.marks[p.at], path = findPath(L, x, z, tx, tz), e = path[path.length - 1] || [x, z];
      assert.ok(Math.hypot(e[0] - tx, e[1] - tz) < T.goM, `${s.ch}.${s.id}: ${p.at}`);
    }
  }
  for (const k of ['floor', 'stealth']) { const L = LAYOUTS[k]; assert.ok(free(L, L.marks.start[0], L.marks.start[1]) && L.routes.length >= 2); }
});

test('timeline resets stay a function of the chair', () => {
  const dir = new URL('./story/', import.meta.url);
  const text = readdirSync(dir).filter(f => f.endsWith('.txt')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  assert.doesNotMatch(text, /suicid|self-harm|overdos|noose|kill (my|your|him|her|them)sel|(end|take|took|ended) (my|your|his|her|their) (own )?li(fe|ves)|jump(s|ed|ing)? (off|from|to (my|his|her|their))/i);
  assert.doesNotMatch(text, /\b(die|dying|death|dead)\b[^.\n]{0,40}\b(to (go|get|travel) back|to reset|resets?|trigger)/i);
});

function play(c, o = {}, each) {
  const g = new Game(c, { auto: true, ...o }); g.fast = true;
  for (let i = 0; i < 60 * 900 && g.mode !== 'end'; i++) { if (g.mode === 'load') g.begin(); g.update(T.stepSec); g.drain(); each?.(g); }
  return g;
}
test('the autopilot finishes every chapter, thoroughly', () => {
  for (const c of all) {
    const g = play(c, {}, g => { g.thorough = true; });
    assert.equal(g.mode, 'end', `chapter ${c.n} stuck in ${g.sc.id} step ${g.stepI}`);
    assert.ok(g.score > 0 && g.score < LIMITS.pts);
  }
});

test('any moment can be saved and resumed', () => {
  for (const c of all) {
    const seen = new Set();
    play(c, {}, g => {
      if (g.mode === 'load' || g.mode === 'end') return;
      const s = g.save, key = `${s.scene}.${s.step}.${s.at}`; if (seen.has(key)) return; seen.add(key);
      assert.ok(validSave({ ...blank(), ch: s.ch, sc: s.scene, step: s.step, sub: s.at, pts: s.score }), key);
      const h = new Game(c, { scene: s.scene, step: s.step, at: s.at, score: s.score });
      assert.deepEqual(h.save, s); h.begin();
      if (s.scene !== g.si || s.step !== g.stepI) { assert.equal(g.step_.k, 'explore'); assert.notEqual(h.mode, 'load'); return; }
      assert.equal(h.si, g.si, key); assert.equal(h.stepI, g.stepI, key); assert.equal(h.score, g.score);
      if (g.step_.k === 'talk' && g.stack.length === 1) assert.equal(h.line || h.choice, g.line || g.choice, key);
      if (g.step_.k === 'explore') assert.deepEqual(h.spots.map(p => p.done), g.spots.map(p => p.done), key);
      assert.deepEqual([...h.actors.keys()].sort(), [...g.actors.values()].filter(a => !a.leaving).map(a => a.id).sort(), `${c.n} ${key}`);
    });
  }
});
