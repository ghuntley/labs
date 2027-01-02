// The compiled story is complete and everything it names exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { files, key } from './story/compile.mjs';
import { CHAPTERS } from '../../games/adolescence-of-p1/js/story/index.js';
import { Game, each, linesOf, BEATS, PARTS, partOf } from '../../games/adolescence-of-p1/core/game.js';
import { LAYOUTS } from '../../games/adolescence-of-p1/core/layouts.js';
import { KINDS } from '../../games/adolescence-of-p1/core/play.js';
import { CAST, owner, bodyFor } from '../../games/adolescence-of-p1/core/cast.js';
import { LIMITS } from '../../games/adolescence-of-p1/core/net.js';
import { MOODS } from '../../games/adolescence-of-p1/js/synth.js';

const G = new URL('../../games/adolescence-of-p1/', import.meta.url);
const src = f => readFileSync(new URL(f, G), 'utf8');
const meta = f => { const b = inflateSync(readFileSync(new URL('assets/' + f, G))); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); };
const scenes = CHAPTERS.flatMap(c => c.scenes.map(s => ({ ...s, n: c.n })));

test('the shipped story matches its scripts', () => {
  for (const [f, s] of Object.entries(files)) assert.ok(src('js/story/' + f) === s, `${f} is stale: run node tests/adolescence-of-p1/story/compile.mjs`);
});

test('the whole novel is here: 37 chapters and an epilogue', () => {
  assert.equal(CHAPTERS.length, 38); assert.equal(LIMITS.ch, CHAPTERS.length - 1);
  CHAPTERS.forEach((c, i) => { assert.equal(c.n, i + 1); assert.ok(c.title && c.blurb && c.scenes.length && c.scenes.length <= LIMITS.sc + 1); assert.ok(linesOf(c).length >= 3, c.title); });
  assert.equal(new Set(scenes.map(s => s.id)).size, scenes.length);
  for (const [n, name] of PARTS) assert.equal(partOf(n), name);
  // every part has real play in it
  PARTS.forEach(([a], i) => { let n = 0; for (const s of scenes) if (s.n >= a && s.n < (PARTS[i + 1]?.[0] ?? 99)) each(s.steps, q => { if (q.play) n++; }); assert.ok(n >= 3, `part ${i + 1}`); });
});

test('every place, mark, body, prop, cue and tune exists', () => {
  const sets = src('js/gfx/sets1.js') + src('js/gfx/sets2.js'), synth = src('js/synth.js'), actors = src('js/gfx/actors.js'), audio = src('js/audio.js');
  const hero = meta('models/hero.bin').m;
  const body = (who, model, n, at) => { assert.ok(CAST[who], `${at}: ${who}`); const b = bodyFor(who, model, n); if (b) assert.ok(existsSync(new URL(`assets/cast/${b}.webp`, G)), `${at}: body ${b}`); };
  for (const s of scenes) {
    const L = LAYOUTS[s.set]; assert.ok(L, s.id);
    assert.ok(['core', 'net'].includes(s.set) || sets.includes(`\n  ${s.set}(k)`), `${s.id}: set ${s.set}`);
    assert.ok(MOODS[s.music], `${s.id}: music ${s.music}`);
    const mark = m => assert.ok(m === 'near' || L.marks[m], `${s.id}: mark ${m}`);
    const pose = p => assert.ok(!p || p === 'idle' || p === 'floor' || actors.includes(`${p}: {`), `${s.id}: pose ${p}`);
    const people = new Set();
    for (const a of [s.me, ...s.cast].filter(Boolean)) { body(a.who, a.model, s.n, s.id); mark(a.at); pose(a.pose); people.add(a.who); }
    each(s.steps, q => {
      if (q.v) { assert.ok(CAST[owner(q.w)], q.w); const id = q.w + (q.how || '') + '|' + q.t; assert.ok(q.v === key(id) || q.v === key(id + '|' + q.m)); assert.ok(!/[{}|]/.test(q.t), q.t); }
      if (q.cue) {
        const [k, a, b, p] = q.cue.split(' ');
        assert.ok(['sfx', 'enter', 'leave', 'move', 'pose', 'hold', 'follow', 'dance', 'reveal'].includes(k), q.cue);
        if (k === 'sfx') { assert.ok(BEATS[a] && synth.includes(`case '${a}'`), q.cue); assert.ok(a === 'end' || audio.includes(a + ':'), `caption ${a}`); }
        else if (k === 'enter') { body(a, null, s.n, s.id); mark(b); pose(p); people.add(a); }
        else if (k !== 'reveal') assert.ok(people.has(a), `${s.id}: ${q.cue}`);
        if (k === 'move') { mark(b); pose(p); }
        if (k === 'pose') pose(b);
        if (k === 'hold' && b !== 'none') assert.ok(hero[b], q.cue);
      }
      if (q.walk) {
        assert.ok(s.me, s.id); assert.equal(q.items.filter(i => i.k === 'go').length, 1, s.id); assert.ok(q.items.length <= 8);
        if (q.stealth) assert.ok(L.watch?.length, s.id);
        for (const i of q.items) { if (!people.has(i.at)) mark(i.at); assert.ok(i.label); }
      }
    });
  }
  for (const c of Object.values(CAST)) if (c.wear) assert.ok(hero[c.wear], c.wear);
});

test('every challenge is real and staged where it can be shown', () => {
  const used = new Set();
  for (const s of scenes) for (const q of s.steps) {
    each([q], x => { if (x !== q) assert.ok(!x.play && !x.walk && !x.ask, `${s.id}: nested ${x.play || x.walk || x.ask}`); });
    if (!q.play) continue;
    assert.ok(KINDS[q.play]?.levels[q.level], `${s.id}: ${q.play} ${q.level}`); assert.ok(q.goal);
    used.add(q.play + ':' + q.level);
    if (q.play === 'core') assert.equal(s.set, 'core', s.id);
    if (q.play === 'brawl') { assert.equal(s.set, KINDS.brawl.levels[q.level].set); assert.ok(s.me); }
  }
  for (const [k, K] of Object.entries(KINDS)) for (const l of Object.keys(K.levels)) assert.ok(used.has(k + ':' + l), `${k}:${l} is never played`);
});

test('every model the sets place was built', () => {
  const have = { ...meta('models/hero.bin').m, ...meta('models/props.bin').m };
  const code = ['sets1', 'sets2', 'kit', 'dress', 'coreview'].map(f => src(`js/gfx/${f}.js`)).join('\n');
  const placed = [...code.matchAll(/(?:\b(?:k|this)\.(?:m|mh|obj|rig)|\binstance|\brow\(k,)\s*\(?'([a-z0-9]+)'/g)].map(m => m[1]);
  assert.ok(placed.length > 100);
  for (const name of placed) assert.ok(have[name], name);
  for (const [, list] of src('js/gfx/dress.js').matchAll(/(?:floor|top): \[([^\]]*)\]/g)) for (const [, name] of list.matchAll(/'([a-z0-9]+)'/g)) assert.ok(have[name], name);
});

test('whoever speaks aloud in a staged scene is on stage', () => {
  for (const s of scenes) {
    const people = new Set([s.me, ...s.cast].filter(Boolean).map(a => a.who)); if (!people.size) continue;
    each(s.steps, q => {
      if (q.cue?.startsWith('enter ')) people.add(q.cue.split(' ')[1]);
      if (q.v && q.w !== 'n' && q.how !== '~' && !CAST[q.w]?.machine) assert.ok(people.has(owner(q.w)), `${s.id}: ${q.w} says "${q.t}"`);
    });
  }
});

test('nobody stands inside somebody else when play resumes', () => {
  CHAPTERS.forEach((c, chapter) => c.scenes.forEach((s, scene) => s.steps.forEach((q, step) => {
    if (!q.v || !s.me) return;
    const g = new Game(CHAPTERS, { chapter, scene, at: { step } }); g.settle();
    const all = [...g.actors.values()].filter(a => !a.light);
    all.forEach((a, i) => all.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.4, `${s.id}: ${a.id} and ${b.id} overlap at "${q.t}"`)));
  })));
});
