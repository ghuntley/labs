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

test('every interior surface ships its maps and every room has a scheme', async () => {
  const { SURFS } = await import('../../games/cryptonomicon/js/gfx/rooms/surfs.js');
  const { scheme, vaultScheme } = await import('../../games/cryptonomicon/js/gfx/rooms/schemes.js');
  const { SURF } = await import('../../games/cryptonomicon/js/gfx/relief.js');
  for (const [k, s] of Object.entries(SURFS)) {
    for (const x of ['', '_n', '_h']) assert.ok(existsSync(new URL(`mat/${k}${x}.webp`, dir)), k + x);
    assert.ok(SURF[s.kind] && s.scale > 0 && s.depth >= 0 && s.avg.every(v => v > 0), k);
  }
  for (const ch of CHAPTERS) for (const sc of ch.scenes) if (INDOOR.has(sc.set)) {
    const S = { name: sc.set, v: sc.v, era: ch.era, place: placeOf(sc) };
    for (const m of Object.values({ ...scheme(S), ...vaultScheme(S) })) if (m?.room) assert.ok(SURFS[m.room.name] && m[1].alb > 0 && m[1].alb < 3, sc.set);
  }
});

test('every scanned piece named in the code ships in a pack', async () => {
  const { SCANS } = await import('../../games/cryptonomicon/js/gfx/rooms/scans.js');
  const { SWAPS, DRESS } = await import('../../games/cryptonomicon/js/gfx/rooms/index.js');
  const { inflateSync } = await import('node:zlib');
  const have = new Set();
  for (const p of ['furn', 'deco', 'works']) {
    const b = inflateSync(readFileSync(new URL(`${p}.bin`, dir)));
    for (const k of Object.keys(JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))).models)) have.add(k);
    for (const x of ['', '_n', '_r']) assert.ok(existsSync(new URL(`${p}${x}.webp`, dir)));
  }
  for (const k of Object.keys(SCANS)) assert.ok(have.has(k), k);
  for (const [, k] of src().matchAll(/'(r_[a-z0-9]+)'/g)) assert.ok(have.has(k), k);
  for (const k of ['hut', 'lab', 'sub', 'vault', 'crypt', 'jail', 'tunnel', 'hold', 'study', 'house']) assert.equal(typeof DRESS[k], 'function', k);
  for (const k of ['goldstack', 'minecart', 'desk40', 'fireplace', 'bed40', 'pew', 'tabulator', 'periscope']) assert.equal(typeof SWAPS[k], 'function');
});
