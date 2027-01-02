// Fixed comparison strips for judging animation changes.
//   node tests/shrek-2/anim/compare.mjs <set> <outdir> [--root other/checkout] [--size 200]
// Then: python3 tests/shrek-2/anim/compare.py out.jpg <set> <before dir> <after dir> [reference dir]
import { writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { SETS, COLS } from './sets.mjs';

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av.splice(i, 2)[1]; };
const here = import.meta.dirname, root = resolve(opt('root', join(here, '../../..'))), size = opt('size', '200');
const [set, out] = av, S = SETS[set]; if (!S) throw new Error('sets: ' + Object.keys(SETS));
mkdirSync(out, { recursive: true });
const dir = join(root, 'tests/shrek-2/anim');
if (resolve(here) !== resolve(dir)) copyFileSync(join(here, 'review.html'), join(dir, 'review.html'));
const cells = S.rows.flatMap(r => { const c = r.cells.slice(0, COLS); while (c.length < COLS) c.push({ blank: 1, label: ' ' }); return c; });
writeFileSync(join(out, set + '.json'), JSON.stringify(cells));
writeFileSync(join(out, set + '.meta.json'), JSON.stringify({ cols: COLS, rows: S.rows.map(r => ({ name: r.name, ref: r.ref })), game: S.game || [] }));
execFileSync('node', [join(dir, 'shoot.mjs'), '--cells', join(out, set + '.json'), join(out, set + '.jpg'), '--cols', String(COLS), '--size', size], { stdio: 'inherit' });
writeFileSync(join(out, set + '.game.json'), JSON.stringify(S.game || []));
