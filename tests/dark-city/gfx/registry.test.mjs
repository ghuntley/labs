import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerSurface, registerSurfaces, hasSurface, surfaceFiles, stockId, needsMeasure, meanColour } from '../../../games/dark-city/js/gfx/registry.js';
import { SURFACES } from '../../../games/dark-city/js/gfx/surfaces.js';
import { META } from '../../../games/dark-city/js/gfx/meta.js';

const quiet = f => { const w = console.warn; console.warn = () => {}; try { return f(); } finally { console.warn = w; } };

test('entries written straight into SURFACES and META.tex keep working', () => {
  const tex = '../../act5/tex/stock';
  META.tex[tex] = [0.16, 0.13, 0.1, 0.85]; SURFACES.a5_stock = { tex, m: 1.75, kind: 'stone', depth: 0.01, bump: 1 };
  assert.equal(stockId('a5_stock'), 'a5_stock');
  assert.deepEqual(surfaceFiles(tex, SURFACES.a5_stock), { color: 'act5/tex/stock.webp', normal: 'act5/tex/stock_n.webp', height: 'act5/tex/stock_h.webp' });
  assert.equal(surfaceFiles('brick').normal, 'gfx/tex/brick_n.webp');
  for (const f of Object.values(surfaceFiles('brick'))) assert.ok(fs.existsSync(new URL(`../../../games/dark-city/assets/${f}`, import.meta.url)), f);
});

test('a registered surface joins the library', () => {
  assert.equal(registerSurface('t/soot', { path: 'act7/tex/soot', avg: [0.1, 0.1, 0.1, 0.8], like: 'brick', m: 2 }), 't/soot');
  const S = SURFACES['t/soot'];
  assert.ok(hasSurface('t/soot'));
  assert.equal(S.kind, 'stone'); assert.equal(S.m, 2); assert.equal(S.depth, SURFACES.brick.depth); assert.equal(S.like, 'brick');
  assert.equal(surfaceFiles(S.tex, S).height, 'act7/tex/soot_h.webp');
  assert.deepEqual(META.tex[S.tex], [0.1, 0.1, 0.1, 0.8]);
  registerSurface('t/soot', { path: 'act7/tex/soot', avg: [0.1, 0.1, 0.1, 0.8], like: 'brick', m: 2 });
  assert.equal(SURFACES['t/soot'], S);
});

test('loose ends are filled in', () => {
  registerSurface('t/bare', { path: 'assets/act7/tex/bare.png', kind: 'tile', maps: { height: false }, depth: 0.02 });
  const S = SURFACES['t/bare'];
  assert.equal(S.files.normal, 'act7/tex/bare_n.png'); assert.equal(S.files.height, null);
  assert.equal(S.kind, 'glaze'); assert.equal(S.depth, 0); assert.ok(needsMeasure(S.tex));
  const got = registerSurfaces({ a: [0.2, 0.2, 0.2, 0.5], b: { avg: [0.3, 0.3, 0.3, 0.5], kind: 'wood' } }, { path: 'act7/tex', prefix: 'u/', kind: 'plaster' });
  assert.deepEqual(got, { a: 'u/a', b: 'u/b' });
  assert.equal(SURFACES['u/b'].files.color, 'act7/tex/b.webp'); assert.equal(SURFACES['u/a'].kind, 'plaster'); assert.equal(SURFACES['u/b'].kind, 'wood');
  registerSurface('t/variant', { like: 'wood', gain: 2 });
  assert.equal(surfaceFiles(SURFACES['t/variant'].tex, SURFACES['t/variant']).color, 'gfx/tex/wood.webp');
  assert.deepEqual(meanColour([255, 0, 255, 255]), [1, 0, 1]);
});

test('what cannot be registered falls back to its stand-in', () => {
  const before = SURFACES.brick;
  assert.equal(quiet(() => registerSurface('brick', { path: 'x/y', like: 'stone' })), 'stone');
  assert.equal(SURFACES.brick, before);
  assert.equal(quiet(() => registerSurface('t/none', { like: 'wood' , path: '../../etc' })), 'wood');
  assert.equal(quiet(() => registerSurface('t/none', {})), 'matte');
  assert.ok(!hasSurface('toString'));
});
