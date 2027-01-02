// Loads the cast in Node, reading assets from disk.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../games/big-lebowski');
export const mod = p => import(pathToFileURL(path.join(GAME, 'js', p)).href);

globalThis.fetch = async u => {
  const f = path.join(GAME, String(u).split('?')[0]);
  if (!fs.existsSync(f)) return new Response('missing', { status: 404 });
  return new Response(fs.readFileSync(f));
};

export async function cast(level = 1) {
  const { matQuality } = await mod('gfx/materials.js'); matQuality.level = level;
  const A = await mod('cast/actor.js');
  await A.loadRig();
  return { A, make: async id => new A.Actor(await A.loadActor(id), id) };
}
