// Validate and export dialogue for voicing.
// node tests/shrek-2/tools/lines.mjs [outDir] [--only act|chapter]
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { canSpeak, MOODS, FACES } from '../../../games/shrek-2/core/ids.js';
import { lineSeconds } from '../../../games/shrek-2/core/game.js';
export const EXTRA_LINES = [{ id: 'barks', act: 'play', file: 'play/lines/barks.js' }];
export async function chapterLines(c) { const f = resolve(import.meta.dirname, '../../../games/shrek-2', c.file || `acts/${c.act}/lines/${c.id}.js`); return existsSync(f) ? (await import(pathToFileURL(f))).default : null; }
export function checkLines(lines) {
  const e = [];
  for (const [id, l] of Object.entries(lines)) {
    if (!/^[a-z0-9_-]+\.[a-z0-9_.-]+$/i.test(id)) e.push(`${id}: id should be group.n`);
    if (!canSpeak(l.who)) e.push(`${id}: unknown speaker ${l.who}`);
    if (!l.text || typeof l.text !== 'string') e.push(`${id}: no text`); else if (l.text.length > 260) e.push(`${id}: too long (${l.text.length}), split it`);
    if (!(l.mood in MOODS)) e.push(`${id}: unknown mood ${l.mood}`);
    if (!(l.power >= 0 && l.power <= 1)) e.push(`${id}: power must be 0..1`);
    if (!l.dir) e.push(`${id}: missing dir`);
    if (l.face && !FACES.includes(l.face)) e.push(`${id}: unknown face ${l.face}`);
  }
  return e;
}
if (process.argv[1] === import.meta.filename) {
  const a = process.argv.slice(2), i = a.indexOf('--only'), only = i >= 0 ? a.splice(i, 2)[1] : null, out = a[0];
  if (out) mkdirSync(out, { recursive: true });
  let bad = 0, n = 0, sec = 0;
  for (const c of [...CHAPTERS, ...EXTRA_LINES]) {
    if (only && c.id !== only && c.act !== only) continue;
    const L = await chapterLines(c); if (!L) continue;
    const errs = checkLines(L); bad += errs.length; errs.forEach(e => console.log(c.id, e));
    const arr = Object.entries(L).filter(([, l]) => l.dir !== 'placeholder').map(([id, l]) => ({ id, ...l })), s = arr.reduce((t, l) => t + lineSeconds(l.text), 0);
    n += arr.length; sec += s; console.log(`${c.id}: ${arr.length} lines, ~${(s / 60).toFixed(1)} min`);
    if (out && arr.length && !errs.length) writeFileSync(`${out}/${c.id}.json`, JSON.stringify({ chapter: c.id, lines: arr }, null, 1));
  }
  console.log(`total ${n} lines, ~${(sec / 60).toFixed(1)} min`); process.exit(bad ? 1 : 0);
}
