// Export dialogue for voicing: node tests/the-hangover/tools/lines.mjs <dir> [act|chapter|all]
import { mkdirSync, writeFileSync } from 'node:fs';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { loadChapter, LOADERS } from '../../../games/the-hangover/js/core/registry.js';
import { readTime } from '../../../games/the-hangover/js/core/lines.js';

export async function collect(id) {
  const ch = await loadChapter(id);
  return Object.entries(ch.lines || {}).map(([k, l]) => ({ id: k, ...l }));
}
if (process.argv[1]?.endsWith('lines.mjs')) {
  const [dir, what = 'all'] = process.argv.slice(2);
  if (!dir) { console.error('usage: lines.mjs <dir> [act|chapter|all]'); process.exit(1); }
  mkdirSync(dir, { recursive: true });
  const ids = Object.keys(LOADERS).filter(id => id !== 'yard' && (what === 'all' || what === id || CHAPTERS.find(c => c.id === id)?.act === what || (what === 'play' && !CHAPTERS.some(c => c.id === id))));
  let n = 0, sec = 0;
  for (const id of ids) {
    const list = await collect(id); if (!list.length) continue;
    writeFileSync(`${dir}/${id}.json`, JSON.stringify({ chapter: id, lines: list }, null, 1));
    const s = list.reduce((a, l) => a + readTime(l.text), 0); n += list.length; sec += s;
    console.log(`${id}: ${list.length} lines, ~${Math.round(s)}s`);
  }
  console.log(`total ${n} lines, ~${(sec / 60).toFixed(1)} min`);
}
