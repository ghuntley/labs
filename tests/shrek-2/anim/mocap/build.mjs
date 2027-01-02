// Rebuilds games/shrek-2/assets/anim/motion.bin from public motion capture.
//   npm i --prefix /tmp/pw three@0.188.0
//   node tests/shrek-2/anim/mocap/build.mjs [--only regex] [--out file]
// Downloads are cached in $S2_MOCAP (/tmp/src); processed clips in $S2_MOCAP/cache.
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { SRC } from './source.mjs';
import { pack } from './pack.mjs';
import { CATALOG } from './catalog.mjs';
import { MSIZE } from '../../../../games/shrek-2/anim/motion.js';

const arg = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; };
const only = arg('only') && new RegExp(arg('only'));
const out = arg('out') || resolve(import.meta.dirname, '../../../../games/shrek-2/assets/anim/motion.bin');
const here = import.meta.dirname, read = l => l.map(f => readFileSync(join(here, f), 'utf8')).join('');
const lib = read(['source.mjs', 'rig.mjs', 'extract.mjs', 'process.mjs', 'recipes.mjs']);
const cacheDir = join(SRC, 'cache'); mkdirSync(cacheDir, { recursive: true });

const clips = {}; let secs = 0; const used = {};
for (const [name, def] of Object.entries(CATALOG)) {
  if (only && !only.test(name)) continue;
  const key = createHash('sha1').update(lib + (def.lib ? read([def.lib]) : '') + def.key).digest('hex').slice(0, 16), f = join(cacheDir, key + '.json');
  let c;
  if (existsSync(f)) { c = JSON.parse(readFileSync(f, 'utf8')); const a = Float32Array.from(c.fr); c.fr = Array.from({ length: a.length / MSIZE }, (_, i) => a.subarray(i * MSIZE, (i + 1) * MSIZE)); }
  else {
    try { c = await def.make(); } catch (e) { console.error(`${name}: ${e.stack}`); process.exitCode = 1; continue; }
    writeFileSync(f, JSON.stringify({ ...c, fr: c.fr.flatMap(v => Array.from(v, x => +x.toFixed(4))) }));
    console.log(`${name.padEnd(24)} ${(c.fr.length / c.fps).toFixed(2)}s ${JSON.stringify({ ...c, fr: undefined, fps: undefined })}`);
  }
  clips[name] = c; secs += c.fr.length / c.fps;
  for (const s of c.src ? [c.src] : def.src) (used[s.split(':')[0]] ||= new Set()).add(s.split(':')[1]);
}
const buf = pack(clips); mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, buf);
console.log(`${Object.keys(clips).length} clips, ${secs.toFixed(0)} s, ${(buf.length / 1048576).toFixed(2)} MB -> ${out}`);
for (const k in used) console.log(`  ${k}: ${[...used[k]].sort().join(' ')}`);
if (!only && !arg('out')) {
  const { credits } = await import('./credits.mjs');
  writeFileSync(join(dirname(out), 'CREDITS.md'), credits(used));
}
