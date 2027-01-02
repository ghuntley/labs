import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { ATLAS } from '../../games/cryptonomicon/js/gfx/rooms/atlas.js';
import { SETS_OF } from '../../games/cryptonomicon/js/gfx/rooms/pictures.js';
import { PLACES, placeOf } from '../../games/cryptonomicon/js/gfx/rooms/place.js';
import { INDOOR } from '../../games/cryptonomicon/js/gfx/rooms/index.js';
import { TIERS_ROOMS } from '../../games/cryptonomicon/js/gfx/rooms/budget.js';
import { CHAPTERS } from '../../games/cryptonomicon/core/story.js';

const root = new URL('../../games/cryptonomicon/', import.meta.url);
const dir = new URL('assets/ext/rooms/', root);
const src = () => [...readdirSync(new URL('js/gfx/rooms/', root)).filter(f => f !== 'atlas.js').map(f => `js/gfx/rooms/${f}`), 'js/gfx/indoor.js'].map(f => readFileSync(new URL(f, root), 'utf8')).join('\n');

test('every atlas picture lies inside a page that ships', () => {
  for (const [k, [p, u0, v0, u1, v1, a]] of Object.entries(ATLAS)) {
    assert.ok(existsSync(new URL(`${p}.webp`, dir)) && existsSync(new URL(`${p}_r.webp`, dir)), k);
    assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0 && a > 0, k);
  }
  for (const l of Object.values(SETS_OF)) for (const k of l) assert.ok(ATLAS[k], k);
  for (const [, k] of src().matchAll(/(?:pic|lay|sheet|disc|framed|pinned|hanging|screenbox|board|panel)\((?:S\.)?b, '([a-z0-9_]+)'/g)) assert.ok(ATLAS[k], k);
});

test('named places match scenes of the story', () => {
  const seen = new Set();
  for (const ch of CHAPTERS) for (const sc of ch.scenes) if (INDOOR.has(sc.set)) seen.add(placeOf(sc));
  for (const [, t, k] of PLACES) assert.ok(seen.has(k), t);
});

test('interior budgets grow with the tier and assets stay within budget', () => {
  const l = Object.values(TIERS_ROOMS);
  for (let i = 1; i < l.length; i++) for (const k of ['atlas', 'surf', 'seg', 'dens']) assert.ok(l[i][k] >= l[i - 1][k], k);
  const size = d => readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(new URL(e.name + '/', d)) : statSync(new URL(e.name, d)).size), 0);
  assert.ok(size(dir) < 14e6, `${size(dir)} bytes`);
  assert.ok(!/Mesh(Lambert|Phong|Toon|Basic)Material/.test(src()));
});
