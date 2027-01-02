import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SURF, KINDS } from '../../games/children-of-men/js/gfx/surfaces.js';
import { META } from '../../games/children-of-men/js/gfx/meta.js';
import { Lamps } from '../../games/children-of-men/js/gfx/lamps.js';
import { LOOKS } from '../../games/children-of-men/js/gfx/looks.js';
import { unpack } from '../../games/children-of-men/js/gfx/assets.js';
import { decode, Volume, Batch } from '../../games/children-of-men/js/gfx/geo.js';
import * as THREE from '../../games/children-of-men/js/gfx/three.js';

const A = new URL('../../games/children-of-men/assets/', import.meta.url);
const has = f => existsSync(new URL(f, A));
const load = f => { const b = gunzipSync(readFileSync(new URL(f, A))); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const sets = readdirSync(new URL('sets/', A));

test('every lit surface has colour, normal, roughness and relief maps', () => {
  for (const [name, S] of Object.entries(SURF)) {
    if (S.clear || (S.emit && !S.tex)) continue;
    for (const k of ['', '_n', '_h']) assert.ok(has(`tex/${S.tex}${k}.webp`), `${name} lacks ${S.tex}${k}`);
    if (!S.kind) continue;
    assert.ok(KINDS[S.kind], `${name}: unknown kind ${S.kind}`);
    assert.ok(S.depth >= 0 && S.depth <= 0.12, `${name}: relief out of range`);
    if (S.plain) assert.ok(S.rough > 0 && S.rough <= 1 && META.tex[S.tex], name);
    const p = META.pbr[S.tex]; if (p) assert.ok(p[0] > 0.05 && p[0] < 1, `${name}: implausible roughness ${p[0]}`);
  }
  for (const f of ['grime', 'weather', 'noise', 'flora_n', 'water_n']) assert.ok(has(`tex/${f}.webp`), f);
});

test('every look, night included, is lit by a photographed sky', () => {
  for (const [name, L] of Object.entries(LOOKS)) {
    assert.ok(META.sky[L.sky] && has(`sky/${L.sky}.webp`) && has(`sky/${L.sky}_hd.webp`), name);
    assert.ok(L.fog > 0, `${name} has no fog`);
  }
});

test('sets use known surfaces and carry edges, decals and clutter', async () => {
  let clipped = 0, dressed = 0, strewn = 0;
  for (const f of sets) {
    const d = await load('sets/' + f);
    for (const g of d.g) assert.ok(g.m === 'leaf' || SURF[g.m], `${f}: unknown surface ${g.m}`);
    for (const l of d.hf?.layers || []) assert.ok(SURF[l], `${f}: unknown ground ${l}`);
    if (d.g.some(g => g.m === 'decal')) dressed++;
    if (d.v.bits) { strewn++; for (let i = 0; i < d.v.bits.length; i += 6) assert.ok(d.v.bits[i] >= 0 && d.v.bits[i] < 8 && Number.isFinite(d.v.bits[i + 2]), f); }
    if (d.g.some(g => SURF[g.m]?.clip && d.v[g.k + 'e'])) clipped++;
  }
  assert.ok(dressed > sets.length * 0.8 && strewn > sets.length * 0.7 && clipped > sets.length * 0.5, `${dressed} ${strewn} ${clipped}`);
  const p = await load('props.bin');
  for (const [k, v] of Object.entries(p.props)) for (const g of v.g) assert.ok(g.m === 'leaf' || SURF[g.m], `${k}: unknown surface ${g.m}`);
});

test('edge distances scale with the prop that carries them', async () => {
  const p = await load('props.bin');
  const groups = decode(p, p.props.wardrobe), g = groups.find(g => g.edge.some(e => e > 0.01 && e < 5));
  assert.ok(g, 'the wardrobe has exposed edges');
  const b = new Batch(); b.add([g], new THREE.Matrix4().makeScale(2, 2, 2));
  const e = b.build()[0].g.attributes.edge.array, i = g.edge.findIndex(e => e > 0.01 && e < 5);
  assert.ok(Math.abs(e[i] - g.edge[i] * 2) < 1e-5);
});

test('baked light points back toward its source', () => {
  const n = 9, data = new Uint8Array(n * n * n * 2);
  for (let i = 0; i < n * n * n; i++) data[i * 2] = 20 + (i % n) * 28; // brighter toward +x
  const t = new Volume({ lo: [0, 0, 0], size: [4, 4, 4], n: [n, n, n] }, data).textures();
  const c = ((4 * n + 4) * n + 4) * 4, D = t.dir.image.data;
  assert.ok(D[c] > 150 && Math.abs(D[c + 2] - 128) <= 1);
  assert.ok(Math.abs((2 - t.lo[0]) * t.k[0] - 0.5) < 1e-6);
});

test('leading faces can speak, feel and glance', async () => {
  for (const id of ['theo', 'julian', 'xan', 'miriam', 'rolf', 'luke']) {
    const d = await load(`cast/${id}.bin`), h = d.parts.find(p => p.kind === 'head');
    for (const m of ['blink', 'talk', 'oo', 'ee', 'smile', 'sad', 'angry', 'fear', 'brow', 'lookL', 'lookD']) assert.ok(h.morphs.includes(m), `${id} lacks ${m}`);
    assert.ok(d.v[h.k + '.o'].some(v => v > 0), `${id}: the mouth is unshaded`);
  }
  assert.ok(has('cast/infant.bin'));
});

test('moving torches hand their light over gently', () => {
  const L = new Lamps(1), a = {}, b = {}, at = (da, db) => [{ l: a, d: da * da - 400 }, { l: b, d: db * db - 400 }];
  const s = L.update(at(5, 6), 0, 0, 1 / 60)[0];
  assert.equal(s.l, a); assert.equal(s.w, 1);
  for (let i = 0; i < 30; i++) L.update(at(5, 4), 0, 0, 1 / 60);
  assert.equal(s.l, a, 'a near tie changes nothing');
  let last = 1;
  for (let i = 0; i < 90; i++) { L.update(at(9, 2), 0, 0, 1 / 60); assert.ok(Math.abs(s.w - last) < 0.1); last = s.w; }
  assert.equal(s.l, b); assert.equal(s.w, 1);
  L.update(at(1, 9), 50, 0, 1 / 60);
  assert.equal(s.l, a, 'a cut fills at once'); assert.equal(s.w, 1);
});

test('the fill on faces at night is not held back by torches', () => {
  const L = new Lamps(1), a = {}, f = { k: 'fill' }, c = (l, d) => ({ l, d: d * d - 400 });
  const s = L.update([c(a, 3)], 0, 0, 1 / 60)[0];
  L.update([c(a, 3), c(f, 2)], 0, 0, 1 / 60);
  assert.equal(s.l, f); assert.equal(s.w, 1);
  L.update([c(a, 1), c(f, 2)], 0, 0, 0);
  assert.equal(s.l, f, 'a frame of no length changes nothing');
});
