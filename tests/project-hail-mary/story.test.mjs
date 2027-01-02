import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse, walk, holds, castOf, sceneAt } from '../../games/project-hail-mary/core/script.js';
import { WORDS, WORD_IDS, ROOT_IDS, rootsOf, rootOf, spell, toSix, fromSix, chordKey } from '../../games/project-hail-mary/core/eridian.js';
import { cuesIn, untold, autoplay } from '../../games/project-hail-mary/core/play/index.js';
import { PUZZLES, PUZZLE_IDS } from '../../games/project-hail-mary/core/puzzles/index.js';
import { FIELDS } from '../../games/project-hail-mary/core/save.js';
import { CHAPTERS, ACTS, FLAGS, FLAG_NOTES, PEOPLE, metBefore, chapterOf } from '../../games/project-hail-mary/js/story/index.js';
import { CODEX, CODEX_IDS } from '../../games/project-hail-mary/js/story/codex.js';

const root = new URL('../../games/project-hail-mary/', import.meta.url);
const src = f => readFileSync(new URL(f, root), 'utf8');
const beats = CHAPTERS.flatMap(c => [...walk(c.beats)].map(b => ({ ...b, c })));

test('the script parser reads every kind of line', () => {
  const B = parse('@set lab+zero\n@cast grace=eva@a rocky@b\n> told\nrocky: said\nrocky~ you see\n? ask\n- one [kind]\n    grace: yes\n- two\n[kind] > later\n!play\n=c1 grace: cue');
  assert.deepEqual(B.map(b => b.k), ['set', 'cast', 'say', 'say', 'sing', 'choice', 'say', 'play']);
  assert.deepEqual(castOf(B[1].args)[0], { id: 'grace', look: 'eva', spot: 'a' });
  assert.equal(B[5].opts[0].flag, 'kind'); assert.equal(B[5].opts[0].then.length, 1);
  assert.ok(holds(B[6], new Set(['kind'])) && !holds(B[6], new Set()));
  assert.deepEqual(B[7].cues.c1, ['grace', 'cue']);
  assert.throws(() => parse('@nonsense'));
  const s = sceneAt(parse('@set a\n@cast x@1\n@enter y@2\n@go x 3\n@pose x sit\n@show p q\n@hide q\n@music calm\n@exit y'), 9);
  assert.deepEqual([s.set, s.cast.length, s.cast[0].spot, s.poses.x, s.shown, s.music], ['a', 1, '3', 'sit', ['p'], 'calm']);
});

test('the chapters cover the whole book without gaps', () => {
  assert.equal(CHAPTERS.length, 30); assert.equal(ACTS.length, 5);
  let next = 3;
  for (const c of CHAPTERS) {
    const [a, b] = c.pages.split('–').map(Number);
    assert.equal(a, next, c.id); assert.ok(b > a); next = b + 1;
    assert.ok(c.title && c.blurb && c.beats.length <= FIELDS.beat, c.id);
    assert.equal(c.beats[0].k, 'set', c.id);
    assert.ok(c.plays.length >= 1, `${c.id} has something to play`);
  }
  assert.equal(next, 477);
});

test('every puzzle is played once and its cues match the script', () => {
  const seen = [];
  for (const b of beats.filter(b => b.k === 'play')) {
    const P = PUZZLES[b.id]; assert.ok(P, b.id); seen.push(b.id);
    const cues = new Set(P.stages.flatMap(cuesIn));
    assert.deepEqual([...cues].sort(), Object.keys(b.cues).sort(), b.id);
    if (P.partner) assert.ok(PEOPLE[P.partner], P.partner);
    assert.equal(chapterOf(b.id), b.c);
  }
  assert.deepEqual(seen.sort(), [...PUZZLE_IDS].sort());
  assert.ok(PUZZLE_IDS.length <= 93 && CODEX.length <= 93 && WORD_IDS.length <= 93);
});

test('a clean solve speaks every line that carries the story, and a skip keeps them', () => {
  for (const b of beats.filter(b => b.k === 'play')) {
    const P = PUZZLES[b.id], fired = P.stages.flatMap((d, i) => autoplay(d, { seed: 1 + i }).cues);
    assert.deepEqual(untold(P.stages, b.cues, fired), [], b.id);
    assert.ok(untold(P.stages, b.cues).every(l => fired.some(c => b.cues[c] === l)), b.id);
  }
  const gift = beats.find(b => b.id === 'gift');
  assert.deepEqual(untold(PUZZLES.gift.stages, gift.cues, ['a']).at(-1), ['rocky', 'I can give.']);
});

test('speakers, flags, notes and words all exist', () => {
  const lore = new Set(), flags = new Set();
  for (const b of beats) {
    if (b.k === 'say' || b.k === 'sing') assert.ok(PEOPLE[b.who], b.who);
    if (b.k === 'sing') for (const w of b.words) assert.ok(WORDS[w], w);
    if (b.k === 'word') for (const w of b.args) assert.ok(WORDS[w], w);
    if (b.k === 'lore') for (const id of b.args) { assert.ok(CODEX_IDS.includes(id), id); lore.add(id); }
    if (b.k === 'choice') { assert.ok(b.opts.length >= 2); for (const o of b.opts) if (o.flag) { assert.ok(FLAGS.includes(o.flag) && FLAG_NOTES[o.flag], o.flag); flags.add(o.flag); } }
  }
  assert.equal(lore.size, CODEX.length); assert.equal(flags.size, FLAGS.length);
  const all = metBefore(CHAPTERS.length); assert.equal(new Set(all.lore).size, CODEX.length); assert.ok(new Set(all.words).size > 40, `${new Set(all.words).size} words`);
  for (const w of all.words) assert.ok(WORDS[w], w);
});

test('every place, look and prop the script names is built', () => {
  const sets = readdirSync(new URL('js/gfx/sets/', root)).map(f => src('js/gfx/sets/' + f)).join('\n'), actors = src('js/gfx/actors.js');
  const cast = new Set(readdirSync(new URL('assets/cast/', root)).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)));
  for (const b of beats) {
    if (b.k === 'set') assert.match(sets, new RegExp(`\\n  ${b.args[0].split('+')[0]}: \\{ mood`), b.args[0]);
    if (b.k === 'cast' || b.k === 'enter') for (const c of castOf(b.args)) {
      assert.ok(cast.has(c.look) || new RegExp(`\\b${c.look}: \\{`).test(actors), c.look);
    }
    if (b.k === 'show') for (const p of b.args) assert.ok(sets.includes(`'${p}'`), p);
  }
});

test('the Eridian language is consistent', () => {
  assert.equal(new Set(ROOT_IDS.map(w => chordKey(WORDS[w].chords[0]))).size, ROOT_IDS.length);
  for (const w of ROOT_IDS) { assert.equal(rootOf(WORDS[w].chords[0]), w); assert.ok(WORDS[w].chords[0].every(t => t >= 0 && t < 6)); }
  const spelled = new Set();
  for (const w of WORD_IDS) { const k = rootsOf(w).join(' '); assert.ok(!spelled.has(k), w); spelled.add(k); assert.equal(spell(rootsOf(w)), w); }
  for (let n = 0; n < 500; n++) assert.equal(fromSix(toSix(n)), n);
  const ui = src('js/ui.js');
  for (const w of WORD_IDS) assert.ok(new RegExp(`[\\s{,]${w}: '`).test(ui), `icon for ${w}`);
});
