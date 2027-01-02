// The cast: packed people, their clothes and hair, speech and expression.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const G = '../../../games/the-dark-forest/';
const asset = f => new URL(G + 'assets/' + f, import.meta.url);
const { decode } = await import(G + 'js/pack.js');
const { BODIES } = await import(G + 'js/manifest.js');
const { TRACKS } = await import(G + 'js/anim.js');
const K_ = await import(G + 'js/areas/cast/kit.js');
const B = await import(G + 'js/areas/cast/build.js');
const { CLOTH } = await import(G + 'js/areas/cast/cloth.js');
const { articulate, sampleCurves, fromText, SHAPE, VIS } = await import(G + 'js/areas/cast/speech.js');
const { MOODS, pose } = await import(G + 'js/areas/cast/moods.js');
const { Performer, FEEL } = await import(G + 'js/areas/cast/perform.js');

const read = f => { const b = gunzipSync(readFileSync(asset(f))); return K_.unzip(decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); };
const K = K_.decodeKit(read('cast/kit/kit.bin'));
const people = Object.keys(BODIES).map(n => [n, read(`cast/${n}.bin`)]).filter(([, p]) => p.cast);
const finite = (a, what) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) assert.fail(`${what}[${i}] = ${a[i]}`); };
const roster = JSON.parse(readFileSync(new URL('cast.json', import.meta.url), 'utf8'));

test('the skeleton keeps every bone the motion drives', () => {
  for (const t of TRACKS) assert.ok(t in K.bi, t);
  K.parents.forEach((p, i) => assert.ok(p < i, K.bones[i]));
  assert.equal(K.bones[0], 'hips');
});

test('every person has a description, a plausible height and the clothes they wear', () => {
  assert.ok(people.length > 0);
  for (const [n, p] of people) {
    assert.ok(roster[n], n); assert.ok(Math.abs(p.height - BODIES[n]) < 0.05, n); assert.ok(K.forms[p.form], n);
    assert.ok(p.costumes['']?.length, n);
    if (p.nrm) assert.ok(existsSync(asset('cast/' + p.nrm)), p.nrm);
    const hairs = [p.hair, p.beard, ...Object.values(p.over || {}).flatMap(o => [o.hair, o.beard])].filter(Boolean);
    for (const h of hairs) assert.ok(existsSync(asset(`cast/h/${h}.bin`)), `${n}: ${h}`);
    for (const c of Object.values(p.costumes)) for (const w of c) {
      assert.ok(existsSync(asset(`cast/w/${w.g}.bin`)), `${n}: ${w.g}`);
      for (const m of w.m) assert.ok(CLOTH[m.split(':')[0]], `${n}: ${m}`);
    }
  }
});

test('bodies, heads and hair assemble without broken numbers', () => {
  const seen = new Set();
  for (const [n, p] of people) {
    const form = K.forms[p.form], head = K_.decodeHead(p, K), S = B.seating(K, form, head, p.height / form.h);
    for (const [c, list] of Object.entries(p.costumes)) {
      const key = p.form + JSON.stringify(list); if (seen.has(key)) continue; seen.add(key);
      const items = list.map(spec => ({ spec, it: K_.decodeWear(read(`cast/w/${spec.g}.bin`), spec.g), px: null }));
      for (const { it } of items) { assert.ok(it.lods[0].every(i => i < it.src.length), it.name); assert.ok(it.j.every(j => j < K.bones.length), it.name); }
      const body = B.buildBody(S, items, p.tone || [0.7, 0.55, 0.45], { from: 1, mapSize: 4 });
      finite(body.geo.attributes.position.array, `${n} ${c}`); finite(body.geo.attributes.normal.array, n);
      assert.ok(body.range[0][1] > 300, n);
      if (head && !c) finite(B.buildHead(S, 1, body.neck).P, n);
    }
    if (p.hair && !seen.has(p.hair)) {
      seen.add(p.hair); const h = K_.decodeHair(read(`cast/h/${p.hair}.bin`), p.hair, K.tiles);
      if (h.tex) assert.ok(existsSync(asset(`cast/h/${p.hair}.webp`)), p.hair);
      finite(B.buildHair(S, [h], { from: 0, lash: true }).geo.attributes.position.array, p.hair);
    }
  }
});

test('every mood of the script has a face, built from actions the head has', () => {
  const moods = [...readFileSync(new URL('../voice/moods.py', import.meta.url), 'utf8').matchAll(/^ {4}'(\w+)':/gm)].map(m => m[1]);
  assert.equal(moods.length, 32);
  for (const m of moods) { assert.ok(MOODS[m], m); for (const k in pose(MOODS[m])) assert.ok(k === 'lid' || K.morphs[k], `${m}: ${k}`); }
  for (const s of SHAPE.slice(1)) assert.ok(K.morphs[s], s);
  for (const s of ['blink', 'lookUp', 'lookDown', 'lookLeft', 'lookRight']) assert.ok(K.morphs[s], s);
});

test('lips prepare a sound early, close for m and rest in silence', () => {
  const d = new Uint8Array(75), put = (a, b, v) => d.fill((VIS.indexOf(v) << 4) | 12, a, b);
  put(20, 30, 'aa'); put(30, 33, 'mm'); put(33, 45, 'oo');
  const c = articulate({ d, hz: 25, vis: VIS }), o = new Float32Array(10), at = (t, v) => sampleCurves(c, t, o) && o[VIS.indexOf(v)];
  assert.ok(at(0.2, 'aa') < 0.01); assert.ok(at(0.77, 'aa') > 0.1, 'anticipated'); assert.ok(at(1.0, 'aa') > 0.6);
  assert.ok(at(1.26, 'mm') > 0.6, 'closed'); assert.ok(at(1.28, 'oo') > 0.05, 'rounding starts early'); assert.ok(at(2.6, 'oo') < 0.01);
});

test('written lines give a track of the right length', () => {
  const t = fromText('Maybe we should wait for the probe, before it reaches us.', 4);
  assert.ok(Math.abs(t.d.length / t.hz - 4) < 0.8, String(t.d.length / t.hz));
  const kinds = new Set([...t.d].map(x => VIS[x >> 4]));
  for (const k of ['mm', 'aa', 'oo', 'ss']) assert.ok(kinds.has(k), k);
  assert.equal(fromText('').d.every(x => !x), true);
});

test('a face speaks, blinks, looks and listens', () => {
  const p = new Performer({ seed: 3 }), track = fromText('We have been watching the sky for a very long time now.', 3.5), line = { t: 'x' };
  let open = 0, shut = 0;
  for (let i = 0; i < 600; i++) {
    const w = p.update(1 / 60, { talk: i < 200, track, at: i / 60, line: i < 200 ? line : null, mood: 'warm', gaze: [0.3, 0] });
    open = Math.max(open, p.open); shut = Math.max(shut, p.lids);
    for (const k in w) assert.ok(w[k] > 0 && w[k] <= 1.3, k);
  }
  assert.ok(open > 0.4); assert.ok(shut > 0.9, 'blinks'); assert.ok(p.gaze[0] > 0 && p.gaze[0] <= FEEL.gazeSideRad);
  const q = new Performer({ seed: 5 });
  for (let i = 0; i < 180; i++) q.update(1 / 60, { listen: true, mood: 'sad', heard: line });
  assert.equal(q.mood, 'sad'); assert.ok(q.level > 0.05 && q.level < 0.5);
});

test('the cast stays within its budget', () => {
  let total = 0;
  const walk = d => { for (const f of readdirSync(asset(d))) { const s = statSync(asset(d + f)); if (s.isDirectory()) walk(d + f + '/'); else { total += s.size; assert.ok(s.size < 10e6, f); assert.ok(/\.(bin|webp)$|CREDITS\.txt$/.test(f), f); } } };
  walk('cast/'); assert.ok(total < 31.3e6, `${total / 1e6} MB`);
});
