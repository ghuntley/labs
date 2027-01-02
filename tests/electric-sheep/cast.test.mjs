// Load-time refinement of the cast: rounded silhouettes, fitted lids and lashes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzip, unpack } from '../../games/electric-sheep/js/pack.js';
import { smooth, lids, lashes, grip } from '../../games/electric-sheep/js/gfx/smooth.js';

const dir = new URL('../../games/electric-sheep/assets/cast/', import.meta.url);
async function load(id) {
  const b = fs.readFileSync(new URL(`${id}.bin`, dir)), m = unpack(await gunzip(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
  const nv = m.pos.length / 3, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = Float32Array.from(m.uv, v => v / 65535);
  for (let i = 0; i < nv * 3; i++) { const k = i % 3; pos[i] = m.lo[k] + m.pos[i] / 65535 * (m.hi[k] - m.lo[k]); nrm[i] = m.nrm[i] / 127; }
  const d = { id, m, nv, pos, nrm, uv, shape: Object.fromEntries(m.shapes.map(([n, s, c]) => [n, [s, c]])) };
  d.lids = lids(d); return d;
}
const ids = fs.readdirSync(dir).filter(f => f.endsWith('.bin') && f !== 'clips.bin').map(f => f.slice(0, -4));

test('every face has open, measurable eyes', async () => {
  for (const id of ids) for (const l of (await load(id)).lids) {
    assert.ok(l.x1 - l.x0 > 0.8 && l.x1 - l.x0 < 2.4, `${id} width`);
    const gap = l.up[0] - l.dn[0]; assert.ok(gap > 0.2 && gap < 1, `${id} opening ${gap}`);
    assert.ok(l.near.length > 0);
  }
});

test('refined meshes stay whole and keep their expressions', async () => {
  for (const id of ['rachael', 'deckard', 'crams']) {
    const d = await load(id);
    for (const r of [lashes(d), lashes(smooth(d))]) {
      const { m, nv } = r;
      assert.equal(r.pos.length, nv * 3); assert.ok(r.pos.every(Number.isFinite) && r.nrm.every(Number.isFinite));
      assert.ok(m.idx.every(i => i < nv) && m.mi.every(i => i < nv));
      let end = 0; for (const [, s, c] of m.parts) { assert.equal(s, end); end += c; } assert.equal(end, m.idx.length);
      for (let v = d.nv; v < nv; v += 7) { const w = m.bw[v * 4] + m.bw[v * 4 + 1] + m.bw[v * 4 + 2] + m.bw[v * 4 + 3]; assert.ok(Math.abs(w - 255) < 4, `${id} weights ${w}`); }
      for (const k in d.shape) assert.ok(r.shape[k][1] >= d.shape[k][1]);
    }
    assert.ok(smooth(d).nv > d.nv * 2);
  }
});

test('every right hand closes around a grip', async () => {
  for (const id of ids) {
    const d = await load(id), g = grip(d), o = d.m.rest[13];
    assert.ok(g.idx.length > 50 && g.w[2] > 0.7 && g.n[0] > 0.7, `${id} frame`);
    let far = 0;
    g.idx.forEach((v, j) => { let s = 0; for (let i = 0; i < 3; i++) s += (d.pos[v * 3 + i] + g.dp[j * 3 + i] - o[i]) * g.f[i]; far = Math.max(far, s); });
    assert.ok(far > 0.08 && far < 0.16 && g.dn.every(Number.isFinite), `${id} reach ${far}`);
  }
});
