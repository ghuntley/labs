// Plays every chapter headless and notes which music cues it uses, in order.
//   node tests/shrek-2/audio/survey.mjs      -> chapters.json, read by manifest.py
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { loadChapter } from '../../../games/shrek-2/core/registry.js';

const out = {};
for (const c of CHAPTERS) {
  const seen = new Map(); let first = true;
  await autoplay(await loadChapter(c.id), { quick: true, limit: 240, each: g => {
    if (!first) return; first = false;
    g.tap = e => { if (e.type === 'music' && e.id !== 'none') seen.set(e.id, (seen.get(e.id) || 0) + 1); };
  } });
  // the opening cue first, then the most used
  const ids = [...seen.keys()];
  out[c.id] = [...ids.slice(0, 1), ...ids.slice(1).sort((a, b) => seen.get(b) - seen.get(a))];
}
writeFileSync(join(import.meta.dirname, 'chapters.json'), JSON.stringify(out, null, 0).replace(/\],/g, '],\n') + '\n');
console.log(Object.keys(out).length, 'chapters');
