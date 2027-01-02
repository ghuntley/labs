// Paths and helpers shared by the scripts in this folder.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../..');
export const GAME = path.join(REPO, 'games/snow-crash');
export const OUT = path.join(HERE, 'inventory');

export const game = rel => import(pathToFileURL(path.join(GAME, rel)).href);
export const src = rel => fs.readFileSync(path.join(GAME, rel), 'utf8');
export const r2 = v => Math.round(v * 100) / 100;
export const r3 = v => Math.round(v * 1000) / 1000;
export const hex = c => '#' + (typeof c === 'number' ? c : c.getHex()).toString(16).padStart(6, '0');

export function args(argv = process.argv.slice(2)) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { const k = argv[i].slice(2); opt[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
    else pos.push(argv[i]);
  }
  return { pos, opt };
}

// JSON with one record per line inside top-level arrays and objects: compact but diffable.
export function json(v) {
  if (Array.isArray(v)) return '[\n' + v.map(x => JSON.stringify(x)).join(',\n') + '\n]\n';
  const body = Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => {
    const s = JSON.stringify(x);
    if (s.length < 160 || !x || typeof x !== 'object') return `${JSON.stringify(k)}: ${s}`;
    if (Array.isArray(x)) return `${JSON.stringify(k)}: [\n${x.map(y => ' ' + JSON.stringify(y)).join(',\n')}\n]`;
    return `${JSON.stringify(k)}: {\n${Object.entries(x).filter(([, y]) => y !== undefined).map(([a, y]) => ` ${JSON.stringify(a)}: ${JSON.stringify(y)}`).join(',\n')}\n}`;
  });
  return '{\n' + body.join(',\n') + '\n}\n';
}
export function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : json(data));
  return file;
}

// Header of one of the game's SNC1 packs.
export function packMeta(rel) {
  const b = zlib.inflateSync(fs.readFileSync(path.join(GAME, 'assets', rel)));
  if (b.toString('latin1', 0, 4) !== 'SNC1') throw new Error('bad pack ' + rel);
  return JSON.parse(b.toString('utf8', 8, 8 + b.readUInt32LE(4)));
}

// Lets the game's loaders run in Node: files from disk, blank images and a canvas that draws nothing.
export function headless() {
  globalThis.fetch = async u => new Response(fs.readFileSync(new URL(String(u))));
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? s => ({ width: String(s).length * 10 }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
}
