// Shared helpers for the inventory scripts.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../..');
export const GAME_REL = 'games/wrinkle-in-time';
export const GAME = path.join(REPO, GAME_REL);
export const OUT = path.join(HERE, 'inventory');

export const mod = f => import(pathToFileURL(path.join(GAME, f)).href);
export const src = f => readFileSync(path.join(GAME, f), 'utf8');
export const testSrc = f => readFileSync(path.join(HERE, '..', f), 'utf8');
export const asset = f => path.join(GAME, 'assets', f);
export const isMain = url => process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(url);

const { decode } = await mod('js/pack.js');
export function pack(f) {
  const b = gunzipSync(readFileSync(asset(f)));
  return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
export const files = (d, ext) => readdirSync(asset(d), { withFileTypes: true }).filter(e => e.isFile() && e.name.endsWith(ext)).map(e => e.name).sort();

let kit;
// Every model of the game's own prop kit: name -> { kit, lo, hi, g: [[material, start, count]] }
export function models() {
  if (kit) return kit;
  kit = {};
  for (const f of files('kit', '.bin')) for (const [n, m] of Object.entries(pack('kit/' + f).models)) kit[n] = { kit: f.slice(0, -4), ...m };
  return kit;
}

const voices = {};
export const voiceIndex = n => (voices[n] ||= JSON.parse(readFileSync(asset(`voice/ch${n}.json`), 'utf8')));

export const round = (v, d = 3) => (typeof v === 'number' ? Math.round(v * 10 ** d) / 10 ** d + 0 : v);
// Plain, rounded copy without functions or undefined fields.
export function plain(o, d = 3) {
  if (typeof o === 'number') return round(o, d);
  if (Array.isArray(o)) return o.map(v => plain(v, d));
  if (o && typeof o === 'object') { const r = {}; for (const [k, v] of Object.entries(o)) if (v !== undefined && typeof v !== 'function') r[k] = plain(v, d); return r; }
  return o;
}
export const hex = c => '#' + (c >>> 0).toString(16).padStart(6, '0');
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
// The game writes colours as sRGB integers or as linear triples.
export const linear = c => (c === undefined ? undefined : Array.isArray(c) ? c.map(v => round(v)) : [16, 8, 0].map(s => round(lin(((c >> s) & 255) / 255))));

// JSON with short arrays and leaf objects kept on one line.
export function stringify(o, ind = '') {
  const flat = JSON.stringify(o);
  if (flat === undefined || flat.length + ind.length <= 150 || typeof o !== 'object' || o === null) return flat;
  const next = ind + ' ';
  if (Array.isArray(o)) {
    if (o.every(v => typeof v !== 'object' || v === null)) return flat;
    return `[\n${o.map(v => next + stringify(v, next)).join(',\n')}\n${ind}]`;
  }
  return `{\n${Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${next}${JSON.stringify(k)}: ${stringify(v, next)}`).join(',\n')}\n${ind}}`;
}
export function write(name, data) {
  const f = path.join(OUT, name); mkdirSync(path.dirname(f), { recursive: true });
  const text = typeof data === 'string' ? data : stringify(data) + '\n';
  if (!existsSync(f) || readFileSync(f, 'utf8') !== text) writeFileSync(f, text);
  return f;
}

// Every command in a scene's script, in reading order.
export function commands(scene) {
  const out = [];
  const walk = b => { for (const x of b) { if (x.opts) x.opts.forEach(o => walk(o.body)); else if (x.c) out.push(x); } };
  for (const s of scene.steps) { if (s.body) walk(s.body); for (const sp of s.spots || []) walk(sp.body); }
  return out;
}
export async function scenes() {
  const { SCENES, loadScene } = await mod('js/campaign.js');
  return Promise.all(SCENES.map(s => loadScene(s.i)));
}
