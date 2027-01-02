// Shared helpers for the overhaul tools in this folder.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../..');
export const GAME = path.join(REPO, 'games/recursion');
export const OUT = path.join(HERE, 'inventory');
export const rel = f => path.relative(REPO, f).split(path.sep).join('/');
export const read = f => fs.readFileSync(path.join(GAME, f), 'utf8');
export const isMain = url => process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(url);
export const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
export const flag = k => process.argv.includes('--' + k);
export const r2 = v => Math.round(v * 100) / 100;
export const r3 = v => Math.round(v * 1000) / 1000;

// Compiled chapters, as the game loads them.
export async function chapters() {
  const out = [];
  for (let n = 1; fs.existsSync(path.join(GAME, `story/ch${n}.js`)); n++) out.push((await import(`../../../games/recursion/story/ch${n}.js`)).default);
  return out;
}
// { id: [byteOffset, byteLength, seconds, envelope] }
export const voiceIndex = n => JSON.parse(read(`assets/voice/ch${n}.json`));
// Header of one of the game's packed assets.
export function packMeta(f) {
  const b = zlib.inflateSync(fs.readFileSync(path.join(GAME, 'assets', f)));
  return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString());
}

// JSON with short arrays and objects kept on one line.
export function pretty(v, ind = '') {
  const flat = JSON.stringify(v);
  if (flat === undefined || v === null || typeof v !== 'object' || flat.length + ind.length <= 150) return flat;
  const i2 = ind + ' ';
  if (Array.isArray(v)) return `[\n${v.map(x => i2 + pretty(x, i2)).join(',\n')}\n${ind}]`;
  return `{\n${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${i2}${JSON.stringify(k)}: ${pretty(x, i2)}`).join(',\n')}\n${ind}}`;
}
export function write(name, data) {
  const f = path.join(arg('out', OUT), name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, typeof data === 'string' ? data : pretty(data) + '\n');
  console.log('wrote', rel(f));
}
