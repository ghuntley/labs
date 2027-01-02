// Which extra pieces of text are spoken aloud. Shared by the game and the voice baker.

// Choices that describe an action or a private thought stay silent.
const SILENT = new Set([
  'The old frog-crossing arcade game', 'Lacing boots',
  'Offer the satchel of funpowder.', 'Offer torches and biscuits.',
  "The cookie gave him 9.8 experience.", "He's carrying an axe.", 'He sat near the exit.',
]);
const BY_DONUT = new Set(['Can we send a rider? Makeup? A green room?']);

/** [speaker, text] for a dialogue choice, or null when it is not said aloud. */
export function spokenChoice(ch) {
  const t = ch[1];
  if (SILENT.has(t)) return null;
  return [BY_DONUT.has(t) ? 'donut' : 'carl', t];
}
export const bossLine = def => def.desc;

/** Cuts a long caption into pages of about `max` characters, preferring sentence ends. */
export function captionPages(text, max) {
  if (text.length <= max * 1.15) return [text];
  const n = Math.ceil(text.length / max), goal = text.length / n, out = [];
  let rest = text;
  for (let left = n; left > 1; left--) {
    const want = rest.length / left; let best = -1, score = 1e9;
    for (let i = rest.indexOf(' '); i > 0; i = rest.indexOf(' ', i + 1)) {
      const c = rest[i - 1], bonus = /[.!?]/.test(c) ? 0 : /[,:;]/.test(c) ? goal * 0.25 : goal * 0.45;
      const s = Math.abs(i - want) + bonus + (i > max * 1.2 ? 1000 : 0);
      if (s < score) { score = s; best = i; }
    }
    if (best < 0) break;
    out.push(rest.slice(0, best)); rest = rest.slice(best + 1);
  }
  out.push(rest);
  return out;
}
