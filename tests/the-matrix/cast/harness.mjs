// Loads the cast runtime in node, reading assets from disk.
import { readFile } from 'node:fs/promises';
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
