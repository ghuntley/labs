#!/usr/bin/env node
// Splits a built pack into themed archives with a catalogue in the shared library.
//   node tools/anim/publish.mjs [pack.bin] [--lib dir]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { Writer, readFile } from './pack.mjs';
import { THEMES, SETS, themeOf } from './select.mjs';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), li = argv.indexOf('--lib');
const lib = li >= 0 ? argv.splice(li, 2)[1] : process.env.ANIM_LIB || '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/anim';
const pack = readFile(argv[0] || path.join(kit, 'assets/anim/clips.bin'));
const LIC = { rocketbox: 'MIT', ual: 'CC0-1.0', accad: 'CC-BY-3.0', '100style': 'CC-BY-4.0', cmu: 'CMU mocap terms', touche: 'CC-BY-4.0', kimodo: 'generated (NVIDIA Open Model License, no claim on outputs)', authored: 'original' };
fs.mkdirSync(lib, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'animlib-'));
const cat = { v: 1, about: 'anim library. Fetch with: sh tests/book-kit/tools/anim/fetch.sh [--sets core,talk --clips a,b* --to <dir>]', sources: LIC, sets: {}, archives: {}, clips: {} };

function archive(name, dir, about) {
  const t = path.join(tmp, name + '.tar');
  execFileSync('tar', ['--sort=name', '--mtime=2026-01-01', '--owner=0', '--group=0', '-cf', t, '-C', dir, '.']);
  const b = fs.readFileSync(t), dst = path.join(lib, name + '.tar');
  fs.copyFileSync(t, dst + '.tmp'); fs.renameSync(dst + '.tmp', dst);
  cat.archives[name] = { file: name + '.tar', bytes: b.length, rev: crypto.createHash('sha1').update(b).digest('hex').slice(0, 10), about };
}
for (const [theme, cats] of Object.entries(THEMES)) {
  const w = new Writer(); let n = 0;
  for (const [name, m] of Object.entries(pack.meta.clips)) {
    if (themeOf(m.cat) !== theme) continue;
    w.copy(pack, name); n++;
    const { o, len, n: frames, rm, contacts, events, ...rest } = m;
    cat.clips[name] = { ...rest, ...(events ? { events: [...new Set(events.map(e => e[1]))] } : {}), bytes: len, licence: String(m.src).split('+').map(s => LIC[s] || s).join(' + '), archive: theme };
  }
  if (!n) continue;
  const d = path.join(tmp, theme); w.save(path.join(d, 'clips', theme + '.bin'));
  archive(theme, d, `${n} clips: ${cats.join(', ')}`);
}
for (const [s, f] of Object.entries(SETS)) if (s !== 'all') cat.sets[s] = Object.keys(cat.clips).filter(n => f(n.replace(/_f$/, ''), cat.clips[n]));

// generated takes the recipes use, so the library can be rebuilt without the model
const gen = path.join(process.env.ANIM_SRC || '/tmp/kit/src/anim', 'gen'), recipes = fs.readFileSync(path.join(kit, 'py/anim/clips.py'), 'utf8');
const takes = [...new Set([...recipes.matchAll(/'gen:([^']+)'/g)].map(m => m[1]))].filter(t => fs.existsSync(path.join(gen, t + '.npz')));
if (takes.length) { const d = path.join(tmp, 'takes'); fs.mkdirSync(path.join(d, 'gen'), { recursive: true }); for (const t of takes) fs.copyFileSync(path.join(gen, t + '.npz'), path.join(d, 'gen', t + '.npz')); archive('takes', d, 'raw generated takes for rebuilding with py/anim/build.py'); }
const dev = '/tmp/kit/lib/anim/dev';
if (fs.existsSync(dev)) { const d = path.join(tmp, 'dev'); fs.cpSync(dev, path.join(d, 'dev'), { recursive: true }); archive('dev', d, 'development bodies for the harness (Rocketbox, MIT). Not for games.'); }

fs.copyFileSync(path.join(kit, 'runtime/anim/CREDITS.md'), path.join(lib, 'CREDITS.md'));
fs.writeFileSync(path.join(lib, 'catalog.json.tmp'), JSON.stringify(cat, null, 1)); fs.renameSync(path.join(lib, 'catalog.json.tmp'), path.join(lib, 'catalog.json'));
fs.rmSync(tmp, { recursive: true });
console.log(`${Object.keys(cat.clips).length} clips in ${Object.keys(cat.archives).length} archives -> ${lib}`);
