// Prints every spoken line of the game with its voice and direction.
import { readFileSync } from 'node:fs';
import { CHAPTERS } from '../../../games/children-of-men/js/story/index.js';
import { chapterLines } from '../../../games/children-of-men/js/core/script.js';

export function notes() {
  const out = {};
  for (const ln of readFileSync(new URL('./notes.txt', import.meta.url), 'utf8').split('\n')) {
    const [key, mood, note] = ln.split(' | ').map(s => s.trim());
    if (note && !ln.startsWith('#')) out[key] = { mood, note };
  }
  return out;
}
const DIR = notes();
export const script = () => CHAPTERS.map(c => ({
  n: c.n, title: c.title,
  lines: chapterLines(c).map(l => ({ key: l.key, role: l.role, text: l.text, mood: DIR[l.key]?.mood || l.mood || null, ctx: l.ctx, set: l.set, music: l.music })),
}));
if (import.meta.url === `file://${process.argv[1]}`) process.stdout.write(JSON.stringify(script()));
