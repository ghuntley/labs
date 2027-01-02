import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { C, chapters, index } from './load.mjs';
import { parsePack } from '../../games/stormlight/js/assets.js';
import { MOODS, moodCode, gesture, stance, POSES } from '../../games/stormlight/core/mood.js';
import { traitsIn, garbIn } from '../../games/stormlight/core/traits.js';
import { lookFor, lookCtx } from '../../games/stormlight/core/looks.js';
import { PEOPLE } from '../../games/stormlight/core/people.js';

const load = async n => { const b = readFileSync(new URL(`../../games/stormlight/assets/${n}.slk`, import.meta.url)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

test('every mood has gestures, and every gesture is a looping clip', async () => {
  const A = await load('anims');
  for (const p of [...POSES, 'talk']) assert.ok(A.clips[p]?.loop, p);
  const seen = new Set();
  for (const [m] of MOODS) for (const k of [1, 2, 3]) for (let i = 0; i < 12; i++) {
    const line = `This is line number ${i} of the conversation.`, g = gesture(moodCode(m, k), line, 'clasp');
    assert.ok(POSES.includes(g) || g === 'talk', g); assert.equal(g, gesture(moodCode(m, k), line, 'clasp')); seen.add(g);
  }
  assert.ok(seen.size >= 12, `${seen.size} gestures`);
  assert.equal(gesture(moodCode('calm', 1), 'Yes.', 'behind'), 'command');
  assert.ok(['urge', 'point', 'talk'].includes(gesture(moodCode('anger', 3), 'How dare you come here after all that!')));
  assert.ok(['grieve', 'plead', 'heart'].includes(gesture(moodCode('sorrow', 3), 'I could not save any of them in the end.')));
  for (const b of ['stern', 'gentle', 'easy', 'any', 'other']) assert.ok(POSES.includes(stance('Someone', b)));
});

test('bodies carry bones for cloth and fingers', async () => {
  for (const k of 'mfc') { const B = await load('body_' + k); assert.equal(B.joints.length, 40); assert.ok(B.v.j.every(j => j < 40)); assert.ok(B.v.j.some(j => j >= 36)); }
});

test('cast notes shape how people look', () => {
  assert.deepEqual(traitsIn('Portly Thaylen slaver with a faint limp'), ['stout', 'pale']);
  assert.deepEqual(traitsIn("Kal's ten-year-old brother"), []);
  assert.deepEqual(traitsIn("Dalinar's old friend"), []);
  assert.deepEqual(traitsIn('Tall, bearded leader'), ['beard', 'tall']);
  assert.deepEqual(traitsIn('Beardless teller of tall tales'), ['shaven']);
  assert.ok(garbIn('New citylord in a ruffled violet coat').dye); assert.equal(garbIn('Lost in the dark').dye, undefined);
  assert.deepEqual(garbIn('Old man in a black shiqua').garb, ['robe']);
  const ctx = lookCtx(C, C.at['wor-010']);
  const a = lookFor('Nobody', 'noble_m', 'Bald, bearded lord', ctx); assert.ok(a.parts.includes('beard') && !a.parts.some(p => /^hair_/.test(p)));
  assert.ok(lookFor('Nobody', 'commoner_m', 'Towering smith', ctx).scale > lookFor('Nobody', 'commoner_m', 'Short smith', ctx).scale);
  assert.ok(lookFor('Nobody', 'commoner_m', 'Man in a black shiqua', ctx).parts.includes('robe'));
  assert.notEqual(lookFor('Nobody', 'noble_f', 'Lady in crimson', ctx).main, lookFor('Nobody', 'noble_f', 'Lady in green', ctx).main);
});

test('recurring people keep their features from chapter to chapter', () => {
  assert.ok(Object.keys(PEOPLE).length > 50);
  const seen = {};
  for (const e of index) for (const c of chapters[e.id].cast) {
    if (!PEOPLE[c.name]?.includes('bald') || !/noble_m|officer|commoner_m/.test(c.look)) continue;
    const l = lookFor(c.name, c.look, c.note, lookCtx(C, C.at[e.id])); (seen[c.name] ||= []).push(l.parts.some(p => /^hair_/.test(p)));
  }
  assert.ok(Object.keys(seen).length > 0); for (const [n, L] of Object.entries(seen)) assert.ok(L.every(v => !v), n);
});

test('hero heads are whole and share the eight face shapes', async () => {
  const { HEROES } = await import('../../games/stormlight/core/heroes.js'), { existsSync } = await import('node:fs');
  const K = await load('hero/kit'), F = await load('faces');
  assert.deepEqual(K.shapes, F.shapes);
  const n = K.v.src.length; assert.equal(K.v.uv.length, n * 2); assert.ok(K.v.idx.every(i => i < n)); assert.ok(K.v.src.every(i => i < K.n));
  assert.equal(K.v['m.d'].length, K.v['m.i'].length * 3 * 8);
  for (const [who, h] of Object.entries(HEROES)) {
    const H = await load('hero/' + h), l = lookFor(who, '', '', lookCtx(C, 300));
    assert.equal(l.hero, h, who); assert.equal(H.body, l.body, who);
    assert.equal(H.v.pos.length, K.n * 3); assert.equal(H.v.lpos.length / 3, K.v.luv.length / 2); assert.equal(H.v.warp.length, K.grid ** 3 * 3);
    assert.equal(H.v['b.d'].length, H.v['b.i'].length * 3); assert.ok(H.v['b.i'].length > 100);
    for (const s of ['', '_n', '_m']) assert.ok(existsSync(new URL(`../../games/stormlight/assets/hero/${h}${s}.webp`, import.meta.url)), h + s);
  }
});

test('children, youths and old memories never wear a hero head', async () => {
  const { HEROES } = await import('../../games/stormlight/core/heroes.js');
  for (const n of ['Shallan', 'Lift', 'Tien', 'Gawx', 'Yanagawn', 'Oroden', 'Cenn', 'Rysn', 'Renarin', 'Veil', 'Radiant', 'Dabbid']) assert.ok(!HEROES[n], n);
  let seen = 0;
  for (const e of index) {
    const ch = chapters[e.id], ctx = lookCtx(C, C.at[e.id], { era: ch.era });
    for (const c of ch.cast) {
      const l = lookFor(c.name, c.look, c.note, ctx); if (!l.hero) continue; seen++;
      assert.notEqual(l.body, 'c'); assert.notEqual(c.look, 'child'); assert.ok(!ch.era || /One|Fourteen|A year/.test(ch.era), `${e.id} ${c.name}`);
    }
  }
  assert.ok(seen > 100, String(seen));
});
