import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decode } from '../../../games/blindsight/js/pack.js';
import { get, morphs } from '../../../games/blindsight/js/gfx/cast/codec.js';
import { resolver, VISEME_MIX } from '../../../games/blindsight/js/gfx/cast/face.js';
import { BODIES } from '../../../games/blindsight/js/gfx/cast/manifest.js';
import { BONES, VISEMES, SHAPES } from '../../../games/blindsight/js/gfx/core/rig.js';

const dir = new URL('../../../games/blindsight/assets/people/', import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(new URL(f, dir))); return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const kit = load('kit.bin'), names = kit.morphs.map(m => m[0]);
const cast = JSON.parse(readFileSync(new URL('../cast-list.json', import.meta.url))).cast;

test('assets fit the budget', () => {
  const total = readdirSync(dir).reduce((s, f) => s + statSync(new URL(f, dir)).size, 0);
  assert.ok(total < 16e6, `${total / 1e6} MB`);
});

test('every ARKit shape and viseme is covered', () => {
  for (const s of SHAPES) assert.ok(names.includes(s), s);
  for (const v of VISEMES) { assert.ok(VISEME_MIX[v], v); for (const k in VISEME_MIX[v]) assert.ok(names.includes(k), k); }
  for (const m of Object.values(morphs(kit, 'k', kit.morphs))) assert.ok(m.idx.every(i => i < kit.nu));
});

test('face rules hold', () => {
  const r = resolver(names), w = n => r.w[r.at[n]];
  r.solve({ aa: 1 }); const open = r.jaw; assert.ok(open > 0.2);
  r.solve({ PP: 1, jawOpen: 0.5 }); assert.equal(r.jaw, 0);
  r.solve({ mouthClose: 1 }); assert.equal(w('mouthClose'), 0);
  r.solve({ eyeBlinkL: 1, eyeWideL: 1, eyeWideR: 1 }); assert.equal(w('eyeWideL'), 0); assert.equal(w('eyeWideR'), 1);
  r.solve({}, { pitch: -0.35 }); assert.ok(w('eyeLookDown') > 0.99);
  r.solve({ aa: NaN, jawOpen: 5 }); assert.ok(r.w.every(Number.isFinite) && r.jaw <= 1);
});

test('bodies are sound', () => {
  for (const [model, person] of Object.entries(BODIES)) {
    const c = cast.find(c => c.models.includes(model)); assert.ok(c, model);
    for (const f of [`${model}_b`, `${model}_bn`, `${person}_f`, `${person}_fn`]) assert.ok(existsSync(new URL(f + '.webp', dir)), f);
    const pk = load(model + '.bin'), h = load(person + '_head.bin'), m = pk.meta;
    assert.equal(pk.v.j.length, BONES.length * 3); assert.ok(pk.v.j.every(Number.isFinite));
    assert.equal(m.minor, !!c.minor); assert.equal(get(h, 'p').length, kit.nu * 3);
    const n = get(pk, 'p').length / 3, I = get(pk, 'i'), si = get(pk, 'si'), sw = get(pk, 'sw');
    assert.equal(I.length, pk.groups.flat().reduce((a, b) => a + b, 0));
    assert.ok(I.every(i => i < n) && si.every(i => i < BONES.length));
    for (let i = 0; i < n; i += 7) assert.equal(sw[i * 4] + sw[i * 4 + 1] + sw[i * 4 + 2] + sw[i * 4 + 3], 255);
    assert.ok(pk.groups[0][0] > pk.groups[0][1] && pk.groups[0][1] > pk.groups[0][2]);
    assert.ok(Math.abs(m.eye[1] / pk.height - 0.93) < 0.04, `${model} eyes at ${m.eye[1]}`);
    for (const s of Object.values(m.sockets)) assert.ok(BONES.includes(s.bone));
    if (person === 'robert') assert.ok(m.expressiveness <= 0.15);
  }
});

test('hair guides are sound', () => {
  for (const person of new Set(Object.values(BODIES))) {
    const h = load(person + '_head.bin'), H = h.hair; if (!H) continue;
    const C = get(h, 'ce'), I = get(h, 'ci');
    assert.ok(['short', 'long', 'crop', 'cloud'].includes(H.kind), H.kind);
    assert.ok(I.length && I.every(i => i < C.length) && get(h, 'cp').every(Number.isFinite));
    if (H.kind === 'crop') continue;
    assert.equal(get(h, 'hp').length, H.n * H.K * 3); assert.equal(get(h, 'hi').length, H.n * 4);
    assert.ok(get(h, 'hp').every(Number.isFinite));
  }
});
