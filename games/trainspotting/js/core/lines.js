// Spoken lines. Every word heard in the game is declared in a chapter's `lines` table,
// so that it can all be recorded ahead of time.
//
//   renton!wry: Text of the line.
//   vo!wry: Renton's narration.
//   tommy~!earnest: Tommy in voice-over (heard, not lip-synced).
//   man(Hard man)!menace: A general voice under another name.
//   # a comment
import { PEOPLE } from './roster.js';
import { MOODS } from './moods.js';

const RE = /^([a-z0-9]+)(~)?(?:\(([^)]+)\))?(~)?(?:!([a-z]+))?:\s*(.+)$/;

export function hash(s) {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h2 >>> 13); }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36).slice(0, 4);
}
export const keyOf = (who, text) => hash(who + '|' + text);

export function parseLine(src) {
  const m = RE.exec(src.trim());
  if (!m) throw new Error(`Cannot read line: ${src}`);
  const [, w, vo, as, vo2, mood, text] = m;
  const who = w === 'vo' ? 'renton' : w;
  if (!PEOPLE[who]) throw new Error(`Unknown speaker "${w}" in: ${src}`);
  if (mood && !MOODS[mood]) throw new Error(`Unknown mood "${mood}" in: ${src}`);
  return { who, vo: w === 'vo' || !!vo || !!vo2, as: as || '', mood: mood || 'calm', text: text.trim(), key: keyOf(who, text.trim()) };
}

export function parseLines(table = {}) {
  const out = {};
  for (const id in table) {
    const src = table[id];
    out[id] = Array.isArray(src) ? src : String(src).split('\n').map(l => l.trim()).filter(l => l && l[0] !== '#').map(parseLine);
    out[id].forEach((l, i) => { l.id = `${id}.${i}`; });
  }
  return out;
}

// 'block', 'block.2', 'block.1-3' or a list of those.
export function pick(table, ref) {
  if (Array.isArray(ref)) return ref.flatMap(r => pick(table, r));
  if (ref && typeof ref === 'object') return [ref];
  const [id, span] = String(ref).split('.');
  const b = table[id];
  if (!b) throw new Error(`No lines called "${id}"`);
  if (span === undefined) return b;
  const [a, z] = span.split('-').map(Number);
  const out = b.slice(a, (z ?? a) + 1);
  if (!out.length) throw new Error(`No line "${ref}"`);
  return out;
}

export const allLines = table => { const seen = new Map(); for (const id in table) for (const l of table[id]) if (!seen.has(l.key)) seen.set(l.key, l); return [...seen.values()]; };
