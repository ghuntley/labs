#!/usr/bin/env node
// Fetches fx flipbooks from the shared library and copies what a game needs.
//   node tools/fx/fetch.mjs --list
//   node tools/fx/fetch.mjs --all                                   unpack everything into /tmp/kit/lib/fx
//   node tools/fx/fetch.mjs --effects campfire,explosion --out <dir>/fx
//   node tools/fx/fetch.mjs --set combat,fire --game <slug>         into games/<slug>/assets/kit/fx
//   node tools/fx/fetch.mjs --publish                               pack /tmp/kit/lib/fx into the library
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { RECIPES, BOOKS, booksOf } from '../../runtime/fx/recipes/index.js';
import { FX } from '../../runtime/fx/system.js';
import { Engine } from '../../runtime/core/engine.js';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), repo = path.resolve(kit, '../..');
const LIB = process.env.FX_LIBRARY || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/fx';
const LOCAL = path.join(process.env.KIT_LIB || '/tmp/kit/lib', 'fx'), SAMPLE = path.join(kit, 'assets/fx');
const args = process.argv.slice(2), opt = k => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; }, has = k => args.includes('--' + k);
const list = k => (opt(k) || '').split(',').filter(Boolean);
const kb = n => `${Math.round(n / 1024)} KB`;

function meta(file) { const b = zlib.inflateSync(fs.readFileSync(file)); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()).meta; }
const users = id => Object.keys(RECIPES).filter(k => booksOf(RECIPES[k]).includes(id));

if (has('publish')) {
  fs.mkdirSync(LIB, { recursive: true });
  const ids = ['core', ...Object.keys(BOOKS)].filter(i => fs.existsSync(path.join(LOCAL, i + '.bin')));
  const groups = { core: ['core'], fire: [], blast: [], smoke: [] };
  for (const i of ids) if (i !== 'core') groups[{ fire: 'fire', blast: 'blast' }[BOOKS[i]] || 'smoke'].push(i);
  const items = {};
  for (const [g, members] of Object.entries(groups)) {
    if (!members.length) continue;
    const tar = `${g}.tar`, tmp = path.join(LIB, `.${tar}.tmp`);
    execFileSync('tar', ['cf', tmp, '-C', LOCAL, ...members.map(i => i + '.bin')]); fs.renameSync(tmp, path.join(LIB, tar));
    for (const i of members) { const f = path.join(LOCAL, i + '.bin'), m = meta(f); items[i] = { archive: tar, bytes: fs.statSync(f).size, layout: m.layout, frames: m.frames, fps: m.fps, loop: m.loop, size: m.size, sizeM: m.sizeM, source: m.source || { title: 'procedural', author: 'book-kit', licence: 'original' }, usedBy: i === 'core' ? ['all'] : users(i) }; }
  }
  fs.writeFileSync(path.join(LIB, '.catalog.tmp'), JSON.stringify({ v: 1, items }, null, 1)); fs.renameSync(path.join(LIB, '.catalog.tmp'), path.join(LIB, 'catalog.json'));
  console.log(`published ${ids.length} files to ${LIB}`); process.exit(0);
}

const catalog = fs.existsSync(path.join(LIB, 'catalog.json')) ? JSON.parse(fs.readFileSync(path.join(LIB, 'catalog.json'), 'utf8')).items : null;
if (has('list')) {
  for (const i of ['core', ...Object.keys(BOOKS)]) { const c = catalog?.[i], f = path.join(SAMPLE, i + '.bin'); console.log(i.padEnd(16), (BOOKS[i] || 'mask').padEnd(6), kb(c?.bytes ?? (fs.existsSync(f) ? fs.statSync(f).size : 0)).padStart(8), ' ', i === 'core' ? 'always needed' : users(i).slice(0, 6).join(' ')); }
  process.exit(0);
}
const want = has('all') ? ['all'] : [...list('effects'), ...list('set')];
if (!want.length) { console.error('usage: fetch.mjs --list | --all | --effects a,b | --set combat [--out dir | --game slug]'); process.exit(1); }
const fx = new FX(new Engine({}), {});
for (const w of want) if (w !== 'all' && !BOOKS[w] && !fx.has(w) && fx.needs([w]).length === 1 && !Object.values(RECIPES).some(r => [].concat(r.set || []).includes(w))) console.warn(`warning: unknown effect or set "${w}"`);
const ids = fx.needs(want);

fs.mkdirSync(LOCAL, { recursive: true });
const missing = ids.filter(i => !fs.existsSync(path.join(LOCAL, i + '.bin')));
if (catalog) for (const tar of new Set(missing.map(i => catalog[i]?.archive).filter(Boolean))) execFileSync('tar', ['xf', path.join(LIB, tar), '-C', LOCAL]);
for (const i of ids) if (!fs.existsSync(path.join(LOCAL, i + '.bin')) && fs.existsSync(path.join(SAMPLE, i + '.bin'))) fs.copyFileSync(path.join(SAMPLE, i + '.bin'), path.join(LOCAL, i + '.bin'));

const out = opt('out') || (opt('game') && path.join(repo, 'games', opt('game'), 'assets/kit/fx'));
let total = 0;
if (out) fs.mkdirSync(out, { recursive: true });
for (const i of ids) {
  const f = path.join(LOCAL, i + '.bin'); if (!fs.existsSync(f)) { console.error(`missing ${i}`); process.exitCode = 1; continue; }
  const n = fs.statSync(f).size; total += n; console.log(`  ${i.padEnd(16)} ${kb(n)}`);
  if (out) fs.copyFileSync(f, path.join(out, i + '.bin'));
}
console.log(`${ids.length} files, ${kb(total)} -> ${out || LOCAL}`);
