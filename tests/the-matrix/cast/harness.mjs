// Loads the cast runtime in node, reading assets from disk.
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createCast } from '../../../games/the-matrix/cast/index.js';

export const GAME = resolve(import.meta.dirname, '../../../games/the-matrix');
export const assets = {
  url: p => join(GAME, p),
  buffer: async p => { const b = await readFile(join(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
  json: async p => JSON.parse(await readFile(join(GAME, p), 'utf8')),
  texture: async () => { throw new Error('no textures in node'); },
  prefetch: async () => {},
};
export const load = (detail = 3) => createCast({ assets, q: { detail, cloth: detail > 1 ? 1 : 0, crowd: 1 }, settings: { flash: 1 } });

/** Pixel size of a webp or png on disk. */
export function imageSize(p) {
  const b = readFileSync(join(GAME, 'assets/cast', p));
  if (b[0] === 0x89) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  const k = b.toString('ascii', 12, 16);
  if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (k === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

/** Bytes held by a cast and its live figures. Textures count RGBA with mips; geometry counts one copy. */
export function memory(cast, figs = []) {
  const T = cast.ctx.tex; let tex = 0, geo = 0;
  for (const e of T.cache.values()) {
    let [w, h] = imageSize(e.path); const s = e.max ? Math.min(1, e.max / Math.max(w, h)) : 1;
    tex += w * s * h * s * 4 * 4 / 3;
  }
  // in a browser array textures live on the GPU only; in node they are held in memory
  for (const a of T.arrays || []) tex += a.size * a.size * 4 * a.layers * 4 / 3;
  const seen = new Set();
  const add = a => { if (a && !seen.has(a.array)) { seen.add(a.array); geo += a.array.byteLength; } };
  const walk = g => { for (const k in g.attributes) add(g.attributes[k]); add(g.index); };
  for (const A of cast.W.cache.values()) {
    A.geos.forEach(walk);
  }
  for (const f of figs) { for (const g of f.own) if (g.attributes) walk(g); geo += f.S.skel.boneMatrices.byteLength; }
  return { tex, geo, total: tex + geo };
}
