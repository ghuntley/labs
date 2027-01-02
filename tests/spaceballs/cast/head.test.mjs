// Principal heads: sound meshes, every shape the performance uses, and a fit for each body that wears one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { load } from '../anim/harness.mjs';
import { HEADS, decodeKit, decodeHead, decodeGrooms, blendShapes, keepTris, unzig, EYE } from '../../../games/spaceballs/js/cast/headkit.js';
import { spread } from '../../../games/spaceballs/js/cast/hair.js';
import { SHAPES } from '../../../games/spaceballs/js/anim/feel.js';
import { VIS, RICH, CUES } from '../../../games/spaceballs/js/anim/perform.js';

const dir = new URL('../../../games/spaceballs/assets/cast/heads/', import.meta.url);
const kit = decodeKit(await load('cast/heads/kit.bin'));
const names = [...new Set(Object.values(HEADS))];

test('the shared head has every shape', () => {
  for (const f of ['pores', 'wrinkle', 'eye', 'mouth', 'lash', 'hair']) assert.ok(existsSync(new URL(f + '.webp', dir)), f);
  for (const s of [...VIS, ...SHAPES, 'gaze', 'look', 'tongue']) assert.ok(kit.at[s] !== undefined, s);
  for (const r of [...Object.values(RICH), ...Object.values(CUES).map(c => c.f)]) for (const s in r) assert.ok(kit.at[s] !== undefined, s);
  assert.ok(kit.hi.every(i => i < kit.n) && kit.lo.every(i => i < kit.n) && kit.lo.length < kit.nhi / 2);
  for (const f of readdirSync(dir)) if (f.endsWith('.bin') && f !== 'kit.bin') assert.ok(names.includes(f.slice(0, -4).replace(/_hair$/, '')), `unused ${f}`);
});

test('shapes move the face by believable amounts', () => {
  const P0 = new Float32Array(kit.n * 3), N0 = new Float32Array(kit.n * 3), P = P0.slice(), N = N0.slice(), list = kit.names.map(s => kit.shapes[s]);
  kit.names.forEach((s, k) => {
    if (s === 'blink') return;
    const W = new Float32Array(list.length); W[k] = 1; blendShapes(list, W, 1, P0, N0, P, N);
    let m = 0; for (let i = 0; i < P.length; i++) m = Math.max(m, Math.abs(P[i]));
    assert.ok(m > 0.0003 && m < 0.07, `${s} moves ${m}`);
    for (let i = 1; i < list[k].i.length; i++) assert.ok(list[k].i[i] > list[k].i[i - 1]);
  });
});

test('each head fits the bodies that wear it', async () => {
  for (const n of names) {
    for (const s of ['.webp', '_n.webp']) assert.ok(existsSync(new URL(n + s, dir)), n + s);
    const H = decodeHead(await load(`cast/heads/${n}.bin`));
    assert.equal(H.pos.length, kit.n * 3);
    assert.ok(H.shapes.blink.i.length > 100, 'own blink');
    for (let i = 0; i < kit.n; i++) {
      assert.equal(H.w[i * 4] + H.w[i * 4 + 1] + H.w[i * 4 + 2] + H.w[i * 4 + 3], 255);
      if ((kit.kind[i] & 7) === EYE) { const c = H.m.eyes[kit.kind[i] & 8 ? 1 : 0]; assert.ok(Math.hypot(H.pos[i * 3] - c[0], H.pos[i * 3 + 1] - c[1], H.pos[i * 3 + 2] - c[2]) < H.m.er * 1.1); }
    }
    if (H.m.hair) H.hair = decodeGrooms(await load(`cast/heads/${n}_hair.bin`));
    for (const [k, h] of Object.entries(H.hair || {})) {
      const full = spread(h, kit.tiles), thin = spread(h, kit.tiles, { share: 0.4, strands: 0, round: false });
      for (const m of [full, thin]) {
        assert.ok(m.idx.every(i => i < m.n) && m.lo > 0 && m.lo <= m.idx.length, `${n} ${k}`);
        assert.ok(m.pos.every(Number.isFinite) && m.nor.every(Number.isFinite) && m.uv.every(v => v >= 0 && v <= 1), `${n} ${k}`);
      }
      assert.ok(full.idx.length / 3 < 60000, `${n} ${k} has ${full.idx.length / 3} triangles`);
      assert.ok(thin.idx.length < full.idx.length * 0.6 || k === 'hat');
    }
    for (const [b, hn] of Object.entries(HEADS)) {
      if (hn !== n) continue;
      const pk = await load(`cast/${b}.bin`), m = pk.meta, fit = H.fit[b];
      assert.ok(fit && fit.n === m.n, `${n} was fitted to another build of ${b}; rebuild the head`);
      assert.ok(Math.abs(m.eye[1] - H.m.eyes[0][1]) < 0.03 && Math.abs(m.eye[2] - H.m.eyes[0][2]) < 0.03, `${b}: eyes near the body's`);
      const I = unzig(pk.u8(m.i), 1, Uint16Array), kept = keepTris(I.subarray(0, m.op), fit.cut);
      assert.ok(kept.length < m.op && kept.length > m.op * 0.5, b);
      // the neck runs on from the head's edge into the clothes
      const Y = fit.yoke, ny = Y.pos.length / 3;
      assert.ok(ny > 100 && Y.i.every(i => i < ny) && Y.pos.every(Number.isFinite), `${b} neck`);
      for (let i = 0; i < ny; i++) assert.equal(Y.w[i * 4] + Y.w[i * 4 + 1] + Y.w[i * 4 + 2] + Y.w[i * 4 + 3], 255);
      for (let i = 0; i < ny && Y.a[i * 2 + 1] === 0; i += 7) {
        let d = 1; for (let j = 0; j < kit.n; j++) if (kit.kind[j] === 0) d = Math.min(d, Math.hypot(H.pos[j * 3] - Y.pos[i * 3], H.pos[j * 3 + 1] - Y.pos[i * 3 + 1], H.pos[j * 3 + 2] - Y.pos[i * 3 + 2]));
        assert.ok(d < 0.001, `${b}: gap of ${d} at the neck`);
      }
      assert.ok(fit.mi.every(i => i < m.n));
      const x = (m.extra || []).map(e => e[0]);
      if (x.includes('frizz')) assert.ok(H.hair?.frizz, `${n} has singed hair`);
      if (x.includes('hat')) assert.ok(H.hair?.hat, `${n} has hair for under a hat`);
    }
  }
});
