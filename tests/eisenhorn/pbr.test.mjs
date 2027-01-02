import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parsePack, decodeModel, decodeProps } from '../../games/eisenhorn/core/pack.js';
import { RELIEF, CARVE_MIN, reliefDepth, shapeOf, POM_GLSL } from '../../games/eisenhorn/js/gfx/pom.js';
import { Solids, OPEN } from '../../games/eisenhorn/js/gfx/solids.js';
import { QUALITY, LEVELS } from '../../games/eisenhorn/js/gfx/quality.js';
import { TEX, SKY } from '../../games/eisenhorn/js/gfx/manifest.js';
import { lookOf, clutter, season } from '../../games/eisenhorn/js/gfx/clutter.js';
import { Builder } from '../../games/eisenhorn/js/gfx/build.js';
import { surfacesReady } from '../../games/eisenhorn/js/gfx/materials.js';

const G = new URL('../../games/eisenhorn/', import.meta.url);
const read = f => fs.readFileSync(new URL(f, G), 'utf8');
const has = f => fs.existsSync(new URL(`assets/${f}`, G));
const list = d => fs.readdirSync(new URL(`assets/${d}/`, G));
const scripts = d => fs.readdirSync(new URL(d, G), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? scripts(`${d}${e.name}/`) : e.name.endsWith('.js') && e.name !== 'three.js' ? [d + e.name] : []));

test('every surface is lit as a physically based material', () => {
  for (const f of scripts('js/')) {
    const src = read(f);
    assert.doesNotMatch(src, /Mesh(Basic|Lambert|Phong|Toon|Matcap|Normal)Material/, f);
    // unlit shaders are kept for light itself: sky, particles, light shafts and post-processing
    const unlit = (src.match(/new THREE\.(Raw)?ShaderMaterial/g) || []).length;
    if (!/gfx\/(fx|post|sky)\.js$/.test(f)) assert.equal(unlit, f.endsWith('gfx/world.js') ? 1 : 0, f);
  }
  const m = read('js/gfx/materials.js');
  assert.ok((m.match(/new THREE\.MeshStandardMaterial/g) || []).length >= 7);
  assert.match(m, /roughnessFactor = /); assert.match(m, /metalnessFactor = /);
  assert.match(read('js/gfx/renderer.js'), /PMREMGenerator[\s\S]*scene\.environment = /);
});

test('every texture ships with normal and roughness maps', () => {
  const sheets = list('tex').filter(f => !f.endsWith('_n.webp') && !f.endsWith('_h.webp') && !['noise.webp', 'detail.webp'].includes(f));
  assert.ok(sheets.length > 30);
  for (const f of sheets) assert.ok(has(`tex/${f.replace('.webp', '_n.webp')}`), f);
  for (const k of ['hall', 'wild']) for (const s of ['', '_n', '_m']) assert.ok(has(`props/${k}${s}.webp`), k + s);
  for (const f of list('cast').filter(f => f.endsWith('.bin'))) assert.ok(has(`cast/${f.replace('.bin', '_n.webp')}`), f);
});

test('models built in Blender carry roughness, metalness and occlusion', () => {
  for (const f of ['garb.bin', 'arms.bin', 'beasts.bin', 'sets.bin']) {
    const pk = parsePack(zlib.inflateSync(fs.readFileSync(new URL(`assets/${f}`, G))));
    const rough = new Set(); let metal = 0, shaded = 0;
    for (const [name, e] of Object.entries(pk.meta.m)) {
      const { attr, n } = decodeModel(pk, e);
      for (let i = 0; i < n; i += 7) {
        assert.ok(attr[i * 4] > 0, `${name} has no roughness`);
        rough.add(attr[i * 4]); if (attr[i * 4 + 1] > 128) metal++; if (attr[i * 4 + 3] < 230) shaded++;
      }
    }
    assert.ok(rough.size > 5, `${f}: varied roughness`); assert.ok(metal > 0, `${f}: metal`); assert.ok(shaded > 0, `${f}: occlusion`);
  }
});

// Builders ask for textures; none are needed to inspect geometry.
const offline = async fn => {
  const keep = [globalThis.fetch, globalThis.setTimeout];
  globalThis.fetch = async () => ({ ok: false, status: 404 }); globalThis.setTimeout = f => { queueMicrotask(f); return 0; };
  try { const r = fn(); await surfacesReady().catch(() => {}); return r; } finally { [globalThis.fetch, globalThis.setTimeout] = keep; }
};
const attrs = g => g.children.map(c => c.geometry.attributes);

test('every surface has a height field for parallax occlusion', () => {
  for (const name of [...Object.keys(TEX), 'books', 'glass', 'pane']) {
    assert.ok(has(`tex/${name}_h.webp`), name); assert.ok(RELIEF[name] > 0, name);
  }
  assert.ok(reliefDepth('rock', 100, 6) <= RELIEF.rock * 2.5);
  assert.match(POM_GLSL, /if \(open\) return -1\./); assert.match(POM_GLSL, /float pomShadow/);
  const m = read('js/gfx/materials.js');
  assert.ok((m.match(/if \(t < 0\.\)/g) || []).length >= 3, 'solids, models and scanned rocks carve their outlines');
  const pk = parsePack(zlib.inflateSync(fs.readFileSync(new URL('assets/props/wild.bin', G))));
  assert.ok(Object.values(decodeProps(pk)).some(p => p.relief));
});

test('solids know their exposed edges, and edges against a neighbour stay whole', () => offline(() => {
  const B = new Builder(); B.mat('blocks').box(0, 0, 0, 2, 2, 2).box(2, 0, 0, 4, 2, 2);
  const [a] = attrs(B.build()), e = a.aE.array, k = a.aK.array;
  assert.ok(RELIEF.blocks >= CARVE_MIN);
  const edge = (v, s) => e[v * 4 + s];
  // the front of the first box: left and top exposed, right against its neighbour, bottom on the ground
  assert.equal(edge(0, 0), 0); assert.equal(edge(1, 0), 2); assert.equal(edge(2, 3), 0);
  assert.equal(edge(1, 1), OPEN); assert.equal(edge(0, 2), OPEN);
  assert.ok(k[2] > 0 && k[2] < 1, 'relief stops short of the far side');
  const C = new Builder(); C.mat('ashlar').cyl(0, 0, 0, 0.5, 3, 12);
  assert.ok(Math.abs(attrs(C.build())[0].aK.array[0] - 2) < 0.01, 'a column carries its curvature');
  const S = new Solids(); S.add(B.M, 0, 0, 0, 1, 1, 1); assert.ok(S.inside(0.5, 0.5, 0.5, -1)); assert.ok(!S.inside(1.5, 0.5, 0.5, -1));
}));

test('hard shallow finishes get micro-bevels, and the lowest tier stays plain', () => offline(() => {
  const count = o => { const B = new Builder(o); B.mat('marble').blk(0, 0, 0, 1, 1, 1); return attrs(B.build())[0]; };
  const bev = count({ bevel: true }), flat = count({});
  assert.ok(bev.position.count > flat.position.count * 2);
  for (const v of bev.position.array) assert.ok(v >= -0.5001 && v <= 1.0001);
  assert.equal(count({ lite: true }).aE, undefined);
}));

test('models carry curvature and edge exposure', () => {
  const pk = parsePack(zlib.inflateSync(fs.readFileSync(new URL('assets/sets.bin', G))));
  let curved = 0, worn = 0;
  for (const e of Object.values(pk.meta.m).slice(0, 40)) {
    const s = shapeOf(decodeModel(pk, e));
    for (let i = 0; i < s.length; i += 2) { assert.ok(Number.isFinite(s[i]) && s[i] >= 0 && s[i + 1] >= 0 && s[i + 1] <= 1); if (s[i] > 0) curved++; if (s[i + 1] > 0.3) worn++; }
  }
  assert.ok(curved > 0 && worn > 0);
});

test('each place is weathered, marked with decals and cluttered only where there is floor', () => offline(() => {
  assert.ok(has('tex/decals.webp') && has('tex/decals_n.webp'));
  assert.ok(lookOf('ruins', 'day').age[0] > lookOf('manor', 'day').age[0]);
  assert.ok(lookOf('manor', 'fire').age[2] > 0);
  const B = new Builder(); B.mat('paving').box(-8, -3, -8, 8, 0, 8); B.mat('brick').box(-8, 0, -9, 8, 8, -8);
  const S = { B, env: 'slum', mood: 'day', light: { mode: 'out' }, L: { seed: 't', kind: 'fight', obs: [] }, hw: 7, len: 14, z0: -7, z1: 7, cz: 0, det: 1, n: k => k, has: () => false };
  clutter(S, { uuid: 'test' });
  let decals = 0;
  for (const b of B.bufs.values()) {
    if (b.kind === 'd') decals += b.count;
    if (b.kind === 'd' || b.cast === false) for (let i = 0; i < b.count; i++) if (b.p[i * 3 + 1] < 0.5) assert.ok(Math.abs(b.p[i * 3]) < 9.5 && b.p[i * 3 + 2] < 9.5, 'nothing floats past the edge');
  }
  assert.ok(decals > 0);
  assert.ok(season(S).floor.every(c => c > 0));
  assert.ok(SKY[lookOf('cavern').hdri] && SKY.crypt);
}));

test('the light and lens chain is complete and scales down for phones', () => {
  const post = read('js/gfx/post.js'), m = read('js/gfx/materials.js');
  for (const re of [/aces\(c\)/, /#ifdef DOF/, /#ifdef BLOOM/, /#ifdef AO/, /#ifdef VOL/, /#ifdef GI/, /i<CSN/]) assert.match(post, re);
  for (const re of [/applyFog\(/, /uBounce/, /uRimC/, /const SSS/, /const SKIN/, /seamAt/, /float wear/]) assert.match(m, re);
  for (let i = 1; i < LEVELS.length; i++) {
    const a = QUALITY[LEVELS[i - 1]], b = QUALITY[LEVELS[i]];
    for (const k of ['ao', 'vol', 'dof']) assert.ok(b[k] >= a[k], k);
    assert.ok(b.pom[0] > a.pom[0] && b.pom[1] > a.pom[1] && b.pom[0] <= 64 && b.pom[2] <= 16);
  }
  assert.ok(QUALITY.low.pom[0] > 0 && QUALITY.low.pom[0] <= 12 && QUALITY.low.pom[2] === 0, 'phones keep a cheaper march');
});
