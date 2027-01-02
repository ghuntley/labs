// Where words may go over the picture. Everything is docked to an edge; the
// middle of the screen, given here as fractions of its width and height, stays clear.
export const CLEAR = { x0: 0.35, x1: 0.65, y0: 0.36, y1: 0.64 };

export function layoutFor(w, h) {
  return { lay: w < h * 1.05 ? 'tall' : 'wide', short: w >= h * 1.05 && h < 520 };
}

// How far to slide the picture (in clip space) so a speaker is not hidden behind the choices.
export function askShift({ lay, short }) {
  if (lay === 'tall') return [0, 0.08];
  return short ? [0, 0] : [0.3, 0];
}

// Break a passage into pages of at most `max` characters, preferring the ends of sentences and clauses.
export function paginate(text, max) {
  if (text.length <= max || max < 20) return [text];
  const out = []; let rest = text;
  while (rest.length > max) {
    const want = rest.length / Math.ceil(rest.length / max);
    let best = -1, score = -1e9;
    for (let i = Math.floor(want * 0.5); i <= max; i++) {
      if (rest[i] !== ' ') continue;
      const c = rest[i - 1] === '"' || rest[i - 1] === '”' ? rest[i - 2] : rest[i - 1];
      const s = (/[.!?…]/.test(c) ? 1 : /[;:—]/.test(c) ? 0.6 : c === ',' ? 0.4 : 0) - Math.abs(i - want) / want * 1.6;
      if (s > score) { score = s; best = i; }
    }
    if (best < 0) { best = rest.indexOf(' ', max); if (best < 0) break; }
    out.push(rest.slice(0, best)); rest = rest.slice(best + 1);
  }
  out.push(rest);
  return out;
}

// The page showing at fraction `u` of the passage.
export function pageAt(pages, u) {
  if (pages.length < 2) return 0;
  const total = pages.reduce((a, p) => a + p.length, 0); let acc = 0;
  for (let i = 0; i < pages.length; i++) { acc += pages[i].length; if (u * total < acc) return i; }
  return pages.length - 1;
}
