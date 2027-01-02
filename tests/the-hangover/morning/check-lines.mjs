// Checks dialogue for one or more chapters: length, moods, directions and,
// when a reference transcript is given, runs of words shared with it.
//   node tests/the-hangover/morning/check-lines.mjs [--ref transcript.txt] wake-up clues
import { readFileSync, existsSync } from 'node:fs';
import * as C from '../../../games/the-hangover/js/core/catalog.js';
import { readTime } from '../../../games/the-hangover/js/core/lines.js';

const args = process.argv.slice(2), ri = args.indexOf('--ref');
const ref = ri >= 0 ? args.splice(ri, 2)[1] : null;
const norm = s => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
const N = 5, grams = new Set();
if (ref) {
  const w = norm(readFileSync(ref, 'utf8').replace(/^\s*\d+\s/gm, '').replace(/^[A-Z .]+(\[[^\]]*\])?:/gm, ''));
  for (let i = 0; i + N <= w.length; i++) grams.add(w.slice(i, i + N).join(' '));
}
let total = 0, bad = 0;
for (const id of args) {
  const f = ['friday', 'morning'].map(a => new URL(`../../../games/the-hangover/js/story/${a}/lines/${id}.js`, import.meta.url)).find(existsSync);
  const lines = Object.entries((await import(f)).default);
  let sec = 0; const groups = {};
  for (const [k, l] of lines) {
    const t = readTime(l.text); sec += t; const g = k.split('.')[0]; groups[g] = (groups[g] || 0) + t;
    const err = m => { bad++; console.log(`  ${id}/${k}: ${m}`); };
    if (!C.PEOPLE[l.who] && !(l.who in C.VOICES)) err(`speaker ${l.who}`);
    if (!C.MOODS.includes(l.mood)) err(`mood ${l.mood}`);
    const fixed = id === 'cold-open' && g === 'call'; // shared verbatim with `exchange`
    if (!l.dir && !fixed) err('no direction');
    if (l.text.length > 200) err('too long');
    if (l.gesture && !C.CLIPS[l.gesture]) err(`gesture ${l.gesture}`);
    if (l.face && !C.FACES[l.face]) err(`face ${l.face}`);
    if (l.sfx && !C.SOUNDS.includes(l.sfx)) err(`sfx ${l.sfx}`);
    if (l.cam && !'tight close medium full wide low high over two'.split(' ').includes(l.cam)) err(`cam ${l.cam}`);
    if (['man', 'woman', 'kid', 'teen'].includes(l.who) && (!C.EXTRA_VOICES.includes(l.voice) || !l.name)) err('generic speaker needs voice and label');
    if (/[`$]/.test(l.text)) err('write numbers out');
    if (/\b(fuck\w*|shit\w*|bitch\w*|drug\w*|pills?|sex\w*|caesar\w*|bellagio|mercedes|prius|jager\w*|tyson|crap)\b/i.test(l.text)) err('check wording: ' + l.text);
    const w = fixed ? [] : norm(l.text);
    for (let i = 0; i + N <= w.length; i++) if (grams.has(w.slice(i, i + N).join(' '))) { console.log(`  ${id}/${k}: shared "${w.slice(i, i + N).join(' ')}" in "${l.text}"`); break; }
  }
  total += sec;
  console.log(`${id}: ${lines.length} lines, ${Math.round(sec)}s   ` + Object.entries(groups).map(([g, t]) => `${g}:${Math.round(t)}`).join(' '));
}
console.log(`total ${Math.round(total)}s`);
process.exit(bad ? 1 : 0);
