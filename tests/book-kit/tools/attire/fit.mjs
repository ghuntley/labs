#!/usr/bin/env node
// Runs the runtime fitter offline, so that builds measure bodies exactly as the game will.
//   node tools/attire/fit.mjs in.bin out.bin
// in: meta.op = 'cage' | 'fit', arrays pos index j w joints [cover0..]
import fs from 'node:fs';
import { readPack, writePack } from '../../runtime/core/pack.js';
import { measure, packCage, unpackCage, cells, coverBits, covered } from '../../runtime/attire/fit.js';
import { decode } from '../../runtime/attire/pack.js';
import { fitWear, COV_BYTES } from '../../runtime/attire/wearer.js';

const [inp, out] = process.argv.slice(2);
const pk = await readPack(fs.readFileSync(inp)), A = pk.arrays, M = pk.meta;
const body = { pos: A.pos, index: A.index, skinIndex: A.j, skinWeight: A.w };
const cage = measure(body, A.joints);
const { meta, bytes } = packCage(cage);
const res = { cage: bytes }, rmeta = { cage: meta };
if (M.covers) {
  const C = cells(body, cage), bits = [];
  for (let i = 0; i < M.covers; i++) bits.push(coverBits(C, A['cover' + i]));
  res.cover = Uint8Array.from(bits.flatMap(b => [...b]));
}
if (M.op === 'fit') {
  // fit each listed asset to this body and hand back its positions
  const W = { body: { ...body, skin: body.pos.length / 3 }, own: [...Array(61).keys()], cage: unpackCage(meta, bytes), maps: new Map(), fits: new Map() };
  rmeta.fitted = [];
  for (const [i, f] of M.assets.entries()) {
    const p = await readPack(fs.readFileSync(f)), a = { file: f, meta: p.meta, pk: p };
    if (p.meta.type === 'wear') {
      Object.assign(a, { pos: decode(p, 'pos'), j: p.arrays.j, w: p.arrays.w });
      const r = fitWear(null, a, W, M.pad || 0); res['pos' + i] = [r.pos, 3]; rmeta.fitted.push(!!r.map);
    } else {
      const h = await import('../../runtime/attire/hair.js').catch(() => ({}));
      if (!h.decodeGroom || !h.fitGroom) { rmeta.fitted.push(false); continue; }
      h.decodeGroom(a); const r = h.fitGroom(null, a, W); if (r.cpos) res['pos' + i] = [r.cpos, 3]; rmeta.fitted.push(!!r.map);
    }
  }
}
if (M.op === 'cover') {
  // body vertices hidden by the listed assets
  const C = cells(body, cage), mask = new Uint8Array(C.length);
  for (const f of M.assets) {
    const p = await readPack(fs.readFileSync(f)), bits = p.arrays.cover; if (!bits) continue;
    (p.meta.items || []).forEach((it, k) => { if (M.skip?.includes(it.id)) return; for (let i = 0; i < C.length; i++) if (covered(bits, k * COV_BYTES, C[i])) mask[i] = 1; });
  }
  res.mask = mask;
}
fs.writeFileSync(out, Buffer.from(await writePack(rmeta, res)));
