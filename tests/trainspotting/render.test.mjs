import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { SURF, KINDS } from '../../games/trainspotting/js/gfx/surfaces.js';
import { META } from '../../games/trainspotting/js/gfx/meta.js';
import { LOOKS } from '../../games/trainspotting/js/gfx/looks.js';
import { unpack } from '../../games/trainspotting/js/gfx/assets.js';
import { decode, Volume, Batch } from '../../games/trainspotting/js/gfx/geo.js';
import * as THREE from '../../games/trainspotting/js/gfx/three.js';

const A = new URL('../../games/trainspotting/assets/', import.meta.url);
const has = f => existsSync(new URL(f, A));
const load = f => { const b = gunzipSync(readFileSync(new URL(f, A))); return unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const sets = readdirSync(new URL('sets/', A));
const built = sets.filter(f => existsSync(new URL(`art/sets/${f.replace('.bin', '.py')}`, import.meta.url)));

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
    if (!built.includes(f)) continue;
    if (d.g.some(g => g.m === 'decal' || g.m === 'decal2')) dressed++;
    if (d.v.bits) { strewn++; for (let i = 0; i < d.v.bits.length; i += 6) assert.ok(d.v.bits[i] >= 0 && d.v.bits[i] < 13 && Number.isFinite(d.v.bits[i + 2]), f); }
    if (d.g.some(g => SURF[g.m]?.clip && d.v[g.k + 'e'])) clipped++;
  }
  assert.ok(dressed > built.length * 0.7 && strewn > built.length * 0.6 && clipped > built.length * 0.4, `${dressed} ${strewn} ${clipped}`);
  for (const f of readdirSync(new URL('props/', A))) for (const [k, v] of Object.entries((await load('props/' + f)).props)) for (const g of v.g) assert.ok(g.m === 'leaf' || SURF[g.m], `${k}: unknown surface ${g.m}`);
});

test('edge distances scale with the prop that carries them', async () => {
  const p = await load('props/base.bin');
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
  for (const id of ['renton', 'spud', 'sickboy', 'begbie', 'tommy']) {
    const d = await load(`cast/${id}.bin`), h = d.parts.find(p => p.kind === 'head');
    for (const m of ['blink', 'talk', 'oo', 'ee', 'smile', 'sad', 'angry', 'fear', 'brow', 'lookL', 'lookD']) assert.ok(h.morphs.includes(m), `${id} lacks ${m}`);
    assert.ok(d.v[h.k + '.o'].some(v => v > 0), `${id}: the mouth is unshaded`);
  }
});

test('every model in the roster is built', async () => {
  const { MODELS } = await import('../../games/trainspotting/js/core/roster.js');
  const { BUILT } = await import('../../games/trainspotting/js/cast/roster.js');
  for (const id of MODELS) { assert.ok(BUILT.has(id) && has(`cast/${id}.bin`), `${id} is not built`); const d = await load(`cast/${id}.bin`); for (const k of [d.head, d.body]) if (k) assert.ok(has(`cast/${k}.bin`), `${id} borrows ${k}`); }
});

test('every promised look, treatment and burst is drawn', async () => {
  const cues = await import('../../games/trainspotting/js/core/cues.js');
  const { INSIDE, stockFor } = await import('../../games/trainspotting/js/gfx/looks.js');
  const { gradeUniforms, applyGrades } = await import('../../games/trainspotting/js/gfx/grades.js');
  const { BURSTS } = await import('../../games/trainspotting/js/gfx/bursts.js');
  for (const k of cues.LOOKS) assert.ok(LOOKS[k], `look ${k}`);
  for (const k of cues.INSIDE) { assert.ok(INSIDE[k], `inside ${k}`); const s = stockFor(LOOKS.night, INSIDE[k]); assert.ok(s.sat > 0 && s.con > 0.8 && s.con < 1.5, k); }
  const read = f => { const u = gradeUniforms(THREE); applyGrades(u, f, { q: { mat: 2 } }, 0.016); return ['uFxA', 'uFxB', 'uFxC', 'uFxD'].map(k => u[k].value.toArray().join()).join(); };
  for (const k of cues.GRADES) if (k !== 'stretch') assert.notEqual(read({ [k]: 1 }), read({}), `grade ${k}`);
  for (const k of cues.BURSTS) {
    const out = [];
    BURSTS[k]({ x: 0, y: 1, z: 0, n: 12, s: 1, k: 1, floor: 0, flash: 1, lit: (r, g, b) => [r, g, b], many: Math.round, add: o => out.push(o), soft: o => out.push(o) });
    assert.ok(out.length >= 6 && out.length < 200, `burst ${k}: ${out.length}`);
    for (const o of out) assert.ok(o.life > 0 && o.s > 0 && [o.x, o.y, o.z, ...o.c].every(Number.isFinite), `burst ${k}`);
  }
});
