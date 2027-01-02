// Check and export dialogue. node tests/shrek/tools/lines.mjs [outDir] [--only realm|chapter]
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { CAST, VOICES, MOODS, FACES } from '../../../games/shrek/engine/vocab.js';
import { lineLength } from '../../../games/shrek/engine/game.js';
export const SOURCES = [...CHAPTERS.map(c => ({ id: c.id, realm: c.realm, file: `realms/${c.realm}/lines/${c.id}.js` })), { id: 'barks', realm: 'play', file: 'play/lines/barks.js' }];
export async function linesOf(s) { const f = resolve(import.meta.dirname, '../../../games/shrek', s.file); return existsSync(f) ? (await import(pathToFileURL(f))).default : null; }
export function check(lines) {
  const e = [];
  for (const [id, l] of Object.entries(lines)) {
    if (!/^[a-z0-9_-]+\.[a-z0-9_.-]+$/i.test(id)) e.push(`${id}: id must look like group.1`);
    if (!CAST[l.who] && !VOICES[l.who]) e.push(`${id}: unknown speaker ${l.who}`);
    if (typeof l.text !== 'string' || !l.text.trim()) e.push(`${id}: no text`); else if (l.text.length > 260) e.push(`${id}: ${l.text.length} characters, split it`);
    if (!MOODS.includes(l.mood)) e.push(`${id}: unknown mood ${l.mood}`);
    if (!(l.power >= 0 && l.power <= 1)) e.push(`${id}: power must be 0..1`);
    if (!l.dir) e.push(`${id}: missing dir`);
    if (l.face && !FACES.includes(l.face)) e.push(`${id}: unknown face ${l.face}`);
  }
  return e;
}
if (process.argv[1] === import.meta.filename) {
  const a = process.argv.slice(2), oi = a.indexOf('--only'), only = oi >= 0 ? a[oi + 1] : null, out = a.find((x, i) => !x.startsWith('--') && (oi < 0 || i !== oi + 1));
  if (out) mkdirSync(out, { recursive: true });
  let bad = 0, n = 0, sec = 0;
  for (const s of SOURCES) {
    if (only && s.id !== only && s.realm !== only) continue;
    const L = await linesOf(s); if (!L) continue;
    const errs = check(L); bad += errs.length; errs.forEach(x => console.log(s.id, x));
    const lines = Object.entries(L).filter(([, l]) => l.dir !== 'placeholder').map(([id, l]) => ({ id, ...l })), t = lines.reduce((q, l) => q + lineLength(l.text), 0);
    n += lines.length; sec += t; console.log(`${s.id}: ${lines.length} lines, ~${(t / 60).toFixed(1)} min`);
    if (out && lines.length && !errs.length) writeFileSync(`${out}/${s.id}.json`, JSON.stringify({ chapter: s.id, lines }, null, 1));
  }
  console.log(`total ${n} lines, ~${(sec / 60).toFixed(1)} min`); process.exit(bad ? 1 : 0);
}
