// Long lines are shown a few words at a time, so subtitles stay along the edge.

// Splits text into pages of at most `max` characters, preferring sentence and clause ends.
export function pages(text, max) {
  text = text.trim();
  if (text.length <= max) return [text];
  const n = Math.ceil(text.length / max), out = [];
  let rest = text;
  for (let left = n; left > 1 && rest.length > max; left--) {
    const goal = rest.length / left; let best = -1, score = -1e9;
    for (let i = Math.floor(goal * 0.5); i <= Math.min(max, rest.length - 1); i++) {
      if (rest[i] !== ' ') continue;
      const c = rest[i - 1], s = -Math.abs(i - goal) / goal + (/[.!?]/.test(c) ? 0.6 : /[;:]/.test(c) ? 0.4 : c === ',' ? 0.3 : 0);
      if (s > score) { score = s; best = i; }
    }
    if (best < 0) { best = rest.lastIndexOf(' ', max); if (best <= 0) best = max; }
    out.push(rest.slice(0, best).trim()); rest = rest.slice(best).trim();
  }
  if (rest.length > max) out.push(...pages(rest, max)); else if (rest) out.push(rest);
  return out;
}

// The page to show `u` (0..1) of the way through the line.
export function pageAt(list, u) {
  if (list.length < 2) return 0;
  const total = list.reduce((s, p) => s + p.length + 4, 0); let at = 0;
  for (let i = 0; i < list.length - 1; i++) { at += list[i].length + 4; if (u * total < at) return i; }
  return list.length - 1;
}

// The opening of a line, for the prompt that offers it.
export function teaser(text, max) {
  text = text.trim();
  if (text.length <= max) return text;
  let cut = text.lastIndexOf(' ', max - 1); if (cut <= 0) cut = max - 1;
  const head = text.slice(0, cut), end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
  if (end > max * 0.5) return head.slice(0, end + 1) + ' …';
  return head.replace(/[\s,;:.!?—–-]+$/, '') + '…';
}
