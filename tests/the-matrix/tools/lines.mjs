// Validate and export dialogue. node tests/the-matrix/tools/lines.mjs [outDir] [--only act|chapter]
// Writes <outDir>/<chapter>.json: { chapter, lines: [{ id, who, text, emo, int, dir, ... }] }
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { CAST, VOICES, EMOTIONS } from '../../../games/the-matrix/core/vocab.js';
import { lineSeconds } from '../../../games/the-matrix/core/game.js';

export const EXTRA = [{ id: 'barks', act: '../combat' }];
export async function chapterLines(c) {
  const f = resolve(import.meta.dirname, `../../../games/the-matrix/acts/${c.act}/lines/${c.id}.js`);
  if (!existsSync(f)) return null;
  return (await import(pathToFileURL(f))).default;
}
export function checkLines(lines) {
  const errs = [];
  for (const [id, l] of Object.entries(lines)) {
    if (!/^[a-z0-9_.-]+$/i.test(id)) errs.push(`${id}: bad id`);
    if (!CAST[l.who] && !VOICES[l.who]) errs.push(`${id}: unknown speaker ${l.who}`);
    if (!l.text || typeof l.text !== 'string') errs.push(`${id}: no text`);
    if (!EMOTIONS.includes(l.emo)) errs.push(`${id}: unknown emo ${l.emo}`);
    if (!(l.int >= 0 && l.int <= 1)) errs.push(`${id}: int must be 0..1`);
    if (!l.dir) errs.push(`${id}: missing dir (acting direction)`);
  }
  return errs;
}
if (process.argv[1] === import.meta.filename) {
  const a = process.argv.slice(2), oi = a.indexOf('--only'), only = oi >= 0 ? a[oi + 1] : null, out = a.find((x, i) => !x.startsWith('--') && (oi < 0 || i !== oi + 1));
  if (out) mkdirSync(out, { recursive: true });
  let bad = 0, total = 0, secs = 0;
  for (const c of [...CHAPTERS, ...EXTRA]) {
    if (only && c.id !== only && c.act !== only) continue;
    const lines = await chapterLines(c); if (!lines) continue;
    const errs = checkLines(lines); bad += errs.length; errs.forEach(e => console.log(c.id, e));
    const arr = Object.entries(lines).map(([id, l]) => ({ id, ...l })), s = arr.reduce((n, l) => n + lineSeconds(l.text), 0);
    total += arr.length; secs += s; console.log(`${c.id}: ${arr.length} lines, ~${(s / 60).toFixed(1)} min`);
    if (out) writeFileSync(`${out}/${c.id}.json`, JSON.stringify({ chapter: c.id, lines: arr }, null, 1));
  }
  console.log(`total ${total} lines, ~${(secs / 60).toFixed(1)} min`); process.exit(bad ? 1 : 0);
}
