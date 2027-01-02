// The visual overhaul leaves the game underneath alone and keeps its seams in order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { places, fingerprint } from './core/layout.mjs';
import { manifest } from './core/manifest.mjs';
import { buildLayout } from '../../games/blindsight/js/places.js';
import { BONES, PARENTS, LEGACY, VISEMES, SHAPES } from '../../games/blindsight/js/gfx/core/rig.js';
import { TRACKS } from '../../games/blindsight/js/anim.js';

const here = f => new URL(f, import.meta.url), game = f => here('../../games/blindsight/' + f);
const json = f => JSON.parse(readFileSync(here(f), 'utf8'));

test('collision, marks and walkable ground are unchanged', () => {
  const lock = json('./core/layout.lock.json'), P = places();
  assert.deepEqual(Object.keys(P).sort(), Object.keys(lock).sort());
  for (const [id, p] of Object.entries(P)) assert.equal(fingerprint(buildLayout(p.set, p.look)), lock[id], id);
});

test('the voice manifest matches the shipped lines', () => {
  const have = readFileSync(here('./voice/lines.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.deepEqual(have, manifest());
});

test('every body has an entry in the cast list, and children are marked', () => {
  const { cast } = json('./cast-list.json'), seen = new Set();
  for (const c of cast) {
    for (const k of ['age', 'build', 'appearance', 'hair', 'costumes']) assert.ok(c[k], `${c.id}.${k}`);
    assert.equal(!!c.minor, c.age < 18, c.id);
    for (const m of c.models) seen.add(m);
  }
  for (const f of readdirSync(game('assets/cast'))) if (f.endsWith('.bin')) { const m = f.slice(0, -4); if (!['scrambler', 'grunt'].includes(m)) assert.ok(seen.has(m), m); }
});

test('the canonical rig covers the first one', () => {
  assert.equal(BONES.length, PARENTS.length);
  PARENTS.forEach((p, i) => assert.ok(p < i));
  for (const t of TRACKS) assert.ok(BONES.includes(LEGACY[t]), t);
  assert.equal(VISEMES.length, 15); assert.ok(SHAPES.includes('jawOpen'));
});

test('comparison shots name real scenes', async () => {
  const { sceneById } = await import('../../games/blindsight/js/campaign.js');
  const shots = json('./bench/shots.json');
  assert.equal(new Set(shots.map(s => s.id)).size, shots.length);
  for (const s of shots) assert.ok(sceneById(s.scene), s.id);
});

test('assets stay within budget and use stamped formats', () => {
  let total = 0;
  const walk = (d, top) => { for (const e of readdirSync(game('assets/' + d), { withFileTypes: true })) {
    const f = d + e.name;
    if (e.isDirectory()) { walk(f + '/', top || e.name); continue; }
    const n = statSync(game('assets/' + f)).size; total += n;
    assert.ok(n < 12e6, `${f} is over 12 MB`);
    if (['light', 'people', 'act', 'ship', 'earth', 'alien', 'craft', 'vfx'].includes(top)) assert.match(f, /\.(bin|webp|txt|md)$/, f);
  } };
  walk('', '');
  assert.ok(total < 95e6, `assets total ${(total / 1e6).toFixed(1)} MB`);
  assert.ok(existsSync(game('js/vendor/three.module.min.js')));
});
