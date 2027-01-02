// Records every capture the build used in sources/*.txt, so fetch.py brings it.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const here = join(import.meta.dirname, '..'), SRC = process.env.MX_SRC || '/tmp/mx/src';
// Names every capture the build loaded (build.mjs lists them in $MX_SRC/mocap-used.json).
export function recordSources() {
const used = new Set(JSON.parse(readFileSync(join(SRC, 'mocap-used.json'), 'utf8')));
const add = (f, names) => {
  const p = join(here, 'sources', f), old = existsSync(p) ? readFileSync(p, 'utf8') : '';
  const have = new Set(old.split('\n').flatMap(l => l.split('#')[0].split(/\s+/)));
  const more = [...new Set(names)].filter(n => !have.has(n)).sort();
  if (!more.length) return;
  let out = old.trimEnd() + '\n', line = '';
  for (const n of more) { if (line.length + n.length > 110) { out += line.trim() + '\n'; line = ''; } line += n + ' '; }
  writeFileSync(p, out + line.trim() + '\n'); console.log(f, '+' + more.length);
};
const U = [...used];
add('cmu.txt', U.filter(n => /^c\d+_\d+$/.test(n)).map(n => n.slice(1)));
add('rocketbox.txt', U.filter(n => /^r[mf]_/.test(n)).map(n => n.slice(1)));
// whole sets are fetched for Project Motion, because limb calibration is shared across a set.
// Of the long 100STYLE takes only those in use are fetched.
const pm = join(SRC, 'pm');
if (existsSync(pm)) {
  const all = readdirSync(pm, { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d => readdirSync(join(pm, d.name)).map(f => `${d.name}/${f}`));
  const hit = f => used.has('p_' + f.split('/')[1].slice(0, -4));
  const sets = new Set(all.filter(hit).map(f => f.split('/')[0]));
  add('pm.txt', all.filter(f => sets.has(f.split('/')[0]) && (!f.startsWith('100style/') || hit(f))));
}
}
if (process.argv[1] === import.meta.filename) recordSources();
