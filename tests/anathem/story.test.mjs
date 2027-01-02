import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { build } from './compile.mjs';
import { PARTS, CHAPTERS } from '../../games/anathem/core/story.js';
import { NCH, TURN, MAIN, DECK } from '../../games/anathem/core/deck.js';
import { ENVS } from '../../games/anathem/core/layouts.js';
import { ACTS, KINDS } from '../../games/anathem/core/acts.js';
import { GRAPHS } from '../../games/anathem/core/praxis.js';
import { CAST, THINGS, racerFor, lookOf, thing } from '../../games/anathem/core/cast.js';
import { TENDENCIES, GLOSSARY, CHRONOLOGY } from '../../games/anathem/core/codex.js';
import { lookFor } from '../../games/anathem/js/gfx/looks.js';

const root = new URL('../../games/anathem/', import.meta.url);
const head = n => { const b = inflateRawSync(readFileSync(new URL(`assets/${n}.bin`, root))); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); };

test('compiled story matches its sources', () => {
  for (const [f, s] of Object.entries(build())) assert.ok(readFileSync(new URL('core/' + f, root), 'utf8') === s, `${f} is stale: run node tests/anathem/compile.mjs`);
});

test('all thirteen parts and three calcas are present, in order', () => {
  assert.deepEqual(PARTS.map(p => p.title), ['Provener', 'Apert', 'Eliger', 'Anathem', 'Voco', 'Peregrin', 'Feral', 'Orithena', 'Inbrase', 'Messal', 'Advent', 'Requiem', 'Reconstitution', 'Calca']);
  assert.equal(NCH, CHAPTERS.length); assert.equal(NCH - MAIN, 3);
  CHAPTERS.forEach((c, i) => { assert.equal(c.id, i); if (i) assert.ok(c.part >= CHAPTERS[i - 1].part); });
  for (const p of PARTS) assert.equal(CHAPTERS[p.first].part, p.n);
});

test('the choice of tendency falls in the middle of the story', () => {
  assert.ok(TURN > MAIN * 0.4 && TURN < MAIN * 0.7);
  assert.equal(CHAPTERS.filter(c => c.act === 'faction').length, 1);
});

test('every chapter is complete and playable', () => {
  for (const c of CHAPTERS) {
    const at = `${c.id} ${c.title}`;
    assert.ok(c.intro && c.outro, at); assert.ok(ENVS.includes(c.env), at); assert.ok(KINDS[c.act] && ACTS[c.id], at);
    assert.ok(c.src.length >= 4 && c.src.length <= 10, at); assert.ok(c.lore.length <= 10, at); assert.ok(c.qs.length >= 2, at);
    assert.ok(CAST[c.rival], at + ' rival');
    for (const [who] of c.src) assert.ok(CAST[who] || THINGS[who], `${at}: ${who}`);
    for (const q of c.qs) assert.equal(new Set(q.slice(1, 4)).size, 3, at);
    for (const f of [0, 1, 2]) { const r = racerFor(c, f); assert.ok(CAST[r], at); assert.ok(!c.src.some(s => s[0] === r), `${at}: racer ${r} is also a source`); }
    const A = ACTS[c.id];
    if (A.items) for (const [t, b, why] of A.items) assert.ok(t && why && A.bins[b] !== undefined, at);
    if (A.graphs) for (const g of A.graphs) assert.ok(GRAPHS[g], at);
    if (A.foe || A.guard) assert.ok(CAST[A.foe || A.guard], at);
    assert.ok(lookFor({ id: c.env, indoor: false }, c.mood));
  }
  assert.equal(Object.keys(ACTS).length, NCH);
});

test('every graph is acyclic', () => {
  for (const [k, G] of Object.entries(GRAPHS)) for (const [a, b] of G.e) assert.ok(G.n[a][2] < G.n[b][2], k);
});

test('cast and props exist in the built assets', () => {
  const kit = head('kit').pieces, hair = head('hair').items, clips = head('anims').clips, parts = head('cast').views;
  for (const k in CAST) for (const ch of [0, 2, 20, 30, 45]) for (const folk of [undefined, 'space', 'arctic']) {
    const l = lookOf(k, ch, { folk, id: 'x' });
    assert.ok(existsSync(new URL(`assets/cast_${l.body}.bin`, root)), k); assert.ok(existsSync(new URL(`assets/skin_${l.skin}.webp`, root)), k);
    for (const h of [l.hair, l.beard]) if (h) assert.ok(hair[h], k + h);
    for (const c of [l.idle, l.pose]) if (c) assert.ok(clips[c], k + c);
    if (l.extra) assert.ok(parts[l.extra + '.i'], k);
  }
  for (const c of CHAPTERS) for (const [who] of c.src) if (!CAST[who]) for (const p of thing(who, c.id)) assert.ok(p.k[0] === '#' || kit[p.k], `${who}: ${p.k}`);
});

test('the arena deck and codex point at real content', () => {
  assert.ok(DECK.length > 100);
  for (const [c, q, s] of DECK) assert.ok(CHAPTERS[c].qs[q] && CHAPTERS[c].src[s]);
  for (const [c] of TENDENCIES) assert.ok(CHAPTERS[c]);
  assert.ok(GLOSSARY.length > 100 && CHRONOLOGY.length > 25);
});
