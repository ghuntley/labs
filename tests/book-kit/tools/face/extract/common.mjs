// Shared helpers for extractors.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
export const imp = rel => import(pathToFileURL(path.join(REPO, rel)).href);
export const read = rel => fs.readFileSync(path.join(REPO, rel), 'utf8');
export const exists = rel => fs.existsSync(path.join(REPO, rel));
export const json = rel => JSON.parse(read(rel));
// --all keeps narration; --group NAME keeps one group; --out FILE writes instead of printing.
export function args(argv = process.argv.slice(2)) {
  const o = { all: argv.includes('--all') };
  for (const k of ['group', 'out']) { const i = argv.indexOf('--' + k); if (i >= 0) o[k] = argv[i + 1]; }
  return o;
}
export function emit(manifest, o = args()) {
  const seen = new Set();
  manifest.lines = manifest.lines.filter(l => (!o.group || String(l.group) === o.group) && !seen.has(l.id) && seen.add(l.id));
  const s = JSON.stringify({ root: REPO, ...manifest }, null, 0).replace(/\},\{"id"/g, '},\n{"id"');
  if (o.out) { fs.writeFileSync(o.out, s); console.error(`${manifest.lines.length} lines -> ${o.out}`); } else process.stdout.write(s + '\n');
}
// Depth-first walk over any JSON-like story tree.
export function* walk(x) {
  if (Array.isArray(x)) for (const v of x) yield* walk(v);
  else if (x && typeof x === 'object') { yield x; for (const v of Object.values(x)) yield* walk(v); }
}
