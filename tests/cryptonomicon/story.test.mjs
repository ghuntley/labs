import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { compile, source, built, parse } from './compile.mjs';
import { CHAPTERS, MISSIONS, POV, MODES, ENV, NOTE_COUNT, chapterLabel } from '../../games/cryptonomicon/core/story.js';
import { hasMission } from '../../games/cryptonomicon/core/games/index.js';
import { FIELD, HUNT } from '../../games/cryptonomicon/core/games/arena.js';
import { COURSES } from '../../games/cryptonomicon/core/games/drive.js';
import { TYPES, lookFor, heroLook, extraLook } from '../../games/cryptonomicon/core/cast.js';
import { extList } from '../../games/cryptonomicon/js/gfx/ext/index.js';
import * as Save from '../../games/cryptonomicon/core/save.js';
import { R, SAVE } from '../../games/cryptonomicon/core/net.js';

const game = new URL('../../games/cryptonomicon/', import.meta.url);
const read = f => readFileSync(new URL(f, game), 'utf8');
const models = f => { const b = inflateSync(readFileSync(new URL(`assets/${f}.bin`, game))); return Object.keys(JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))).models); };
const MODELS = new Set([...models('models'), ...models('props'), ...extList('props').flatMap(models), ...extList('models').flatMap(f => models(f.replace(/\.bin$/, '')))]);
const SETS = new Set([...read('js/gfx/outdoor.js').matchAll(/^  ([a-z]+)\(S\)/gm), ...read('js/gfx/indoor.js').matchAll(/^  ([a-z]+)\(S\)/gm)].map(m => m[1]));

test('the compiled book matches its source', () => {
  assert.equal(built(), compile(source()));
  parse(source()).forEach((c, i) => assert.equal(c.id, i));
});

test('every chapter is present, in order, and covers the book', () => {
  assert.equal(CHAPTERS.length, R.chapters);
  assert.equal(chapterLabel(CHAPTERS[0]), 'Prologue'); assert.equal(chapterLabel(CHAPTERS[103]), 'Appendix');
  let prev = 0;
  for (const c of CHAPTERS) {
    assert.ok(POV[c.pov], c.title); assert.ok(c.title && c.date && c.place);
    assert.ok(c.steps.length > 0 && c.steps.length < R.steps, `${c.title} has ${c.steps.length} steps`);
    assert.ok(c.steps.some(s => s.t === 'b'), c.title);
    assert.ok(c.pages[0] >= prev, `${c.title} is out of order`); prev = c.pages[0];
    for (const sc of c.scenes) { assert.ok(ENV[sc.env], sc.env); assert.ok(SETS.has(sc.set), sc.set); assert.ok(sc.stations.length, sc.title); }
    for (const s of c.steps) {
      if (s.t === 'b') assert.ok(s.title && s.text.length > 20, s.title);
      if (s.t === 'q') assert.ok(s.a.length === 3 && new Set(s.a).size === 3 && s.a.every(Boolean), s.q);
    }
  }
  for (const p of Object.keys(POV)) assert.ok(CHAPTERS.some(c => c.pov === p), p);
  assert.ok(CHAPTERS[0].pages[0] <= 6 && CHAPTERS[102].pages[1] >= 715);
  assert.ok(NOTE_COUNT <= SAVE.noteHex * 4);
});

test('every operation has a game behind it', () => {
  const modes = new Set();
  MISSIONS.forEach((m, i) => { assert.equal(m.mid, i); assert.ok(MODES[m.mode]); assert.ok(hasMission(m), `${m.mode}:${m.kind}:${m.arg}`); assert.ok(m.goal); modes.add(m.mode); });
  assert.equal(modes.size, Object.keys(MODES).length);
});

test('scenarios and courses name real sets, models and people', () => {
  for (const [k, s] of Object.entries({ ...FIELD, ...HUNT })) {
    if (s.set) assert.ok(SETS.has(s.set[0]), k);
    for (const p of [s.prop, s.last, s.hold, s.gun, s.chaser]) if (p) assert.ok(MODELS.has(p), `${k}: ${p}`);
    for (const t of [s.foe, s.ally]) if (t) assert.ok(TYPES[t], `${k}: ${t}`);
  }
  for (const [k, c] of Object.entries(COURSES)) {
    for (const p of [c.ride, c.soft, c.lead, c.chase, ...c.obs]) if (p && !['foot', 'swim', 'shadow', 'mine', 'fire', 'debris'].includes(p)) assert.ok(MODELS.has(p), `${k}: ${p}`);
  }
});

test('everyone in the cast has a body', () => {
  const ok = l => { assert.ok(existsSync(new URL(`assets/cast/${l.body}.bin`, game)), l.body); assert.ok(existsSync(new URL(`assets/cast/h_${l.head}.bin`, game)), l.head); if (l.hat) assert.ok(MODELS.has(l.hat), l.hat); };
  for (const c of CHAPTERS) { ok(heroLook(c.pov, c.id)); for (const s of c.scenes) for (const n of s.cast) ok(lookFor(n, c.era, c.id)); }
  for (const t of Object.keys(TYPES)) for (let i = 0; i < 4; i++) ok(extraLook(t, i, 40));
  for (const m of [...read('js/gfx/outdoor.js').matchAll(/extras = ([^;]*);/g), ...read('js/gfx/indoor.js').matchAll(/extras = ([^;]*);/g)])
    for (const l of m[1].matchAll(/\[([^\]]*)\]/g)) for (const t of l[1].matchAll(/'([^']+)'/g)) assert.ok(TYPES[t[1]], t[1]);
});

test('progress saves compactly and keeps the best result', () => {
  let d = Save.blankSave(); assert.ok(Save.validSave(d));
  d = Save.at(d, 12, 5); assert.deepEqual([d.ch, d.st], [12, 5]);
  d = Save.finish(d, 12, 3, 900, 13); d = Save.finish(d, 12, 1, 100, 13);
  assert.equal(Save.grade(d, 12), 4); assert.equal(Save.cleared(d), 1); assert.equal(d.score, 1000); assert.equal(d.ch, 13);
  for (let i = 0; i < NOTE_COUNT; i += 3) d = Save.addNote(d, i);
  assert.ok(Save.hasNote(d, 300) && !Save.hasNote(d, 301)); assert.equal(Save.noteCount(d), Math.ceil(NOTE_COUNT / 3));
  assert.equal(Save.addNote(d, 3), d);
  d = Save.dug(Save.dug(d, 2000, true), 500, false); assert.equal(d.dig, 2000); assert.equal(d.digs, 1);
  assert.ok(Save.validSave(d)); assert.ok(JSON.stringify(d).length < 1000); assert.match(Save.describe(d), /1\/104/);
  for (const bad of [null, [], {}, { ...d, ch: 104 }, { ...d, done: '5'.repeat(104) }, { ...d, notes: 'xyz' }, { ...d, extra: 1 }, { ...d, score: -1 }]) assert.ok(!Save.validSave(bad));
});

test('an unfinished chapter keeps its place and tally', () => {
  let m = Save.mark({}, 7, 4, { score: 640, stars: [3, 0], notes: 2, quiz: 1 });
  m = Save.readMarks(JSON.parse(JSON.stringify(m)));
  assert.deepEqual(Save.resumeRun(m, 7, 4), { score: 640, stars: [3, 0], notes: 2, quiz: 1, from: 4 });
  assert.equal(Save.resumeRun(m, 7, 0).score, 0);
  assert.equal(Save.resumeRun(m, 8, 4).stars.length, 0);
  assert.deepEqual(Save.mark(m, 7, 0), {});
  assert.deepEqual(Save.readMarks({ 999: { st: 2 }, x: { st: 1 }, 3: null, 4: { st: 2, stars: [9, 'a'], score: -5 } }), { 4: { st: 2, score: 0, stars: [3, 0], notes: 0, quiz: 0 } });
});
