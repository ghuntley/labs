// Breaks a spoken line into short subtitle pages, so that subtitles stay in a
// shallow band at the edge of the screen.

// Returns [{ t, at }] where `at` is the fraction of the line at which the page begins.
export function pages(text, max) {
  if (text.length <= max) return [{ t: text, at: 0 }];
  const out = [];
  let rest = text, off = 0;
  while (rest.length > max) {
    const k = Math.ceil(rest.length / max), want = rest.length / k;
    let cut = -1, best = Infinity;
    for (let i = 1; i < Math.min(rest.length, max + 1); i++) {
      if (rest[i] !== ' ') continue;
      const c = rest[i - 1] === '"' || rest[i - 1] === "'" ? rest[i - 2] : rest[i - 1];
      // prefer the end of a sentence, then a clause
      const bonus = /[.!?]/.test(c) ? 0.45 : /[,;:—]/.test(c) ? 0.22 : 0;
      const cost = Math.abs(i - want) / want - bonus + (rest.length - i - 1 > max * (k - 1) ? 1 : 0);
      if (cost < best) { best = cost; cut = i; }
    }
    if (cut < 0) break;
    out.push({ t: rest.slice(0, cut), at: off / text.length });
    off += cut + 1; rest = rest.slice(cut + 1);
  }
  out.push({ t: rest, at: off / text.length });
  return out;
}
export function pageAt(list, u) {
  let i = 0; while (i + 1 < list.length && u >= list[i + 1].at) i++;
  return i;
}
