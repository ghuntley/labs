// Lifetime record of watches kept. Mirrors the auto/1 validator on the hub.
// `fates` is a bitmask of the ways the voice has ended, for the field book.
export const LIMITS = { best: 12000, watches: 1e6, dawns: 1e6, saved: 1e6, longest: 240, fates: 255 };
export const blank = () => ({ best: 0, watches: 0, dawns: 0, saved: 0, longest: 0, fates: 0 });
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === Object.keys(LIMITS).length &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= max) &&
  d.dawns <= d.watches && d.saved <= d.watches;

// Entries in the field book, one bit each.
export const FATES = [
  { bit: 0, title: 'One of ours, brought in', test: (k, f) => k === 'own' && f === 'saved' },
  { bit: 1, title: 'One of theirs, brought in', test: (k, f) => k === 'foe' && f === 'saved' },
  { bit: 2, title: 'A wounded man left calling', test: (k, f) => (k === 'own' || k === 'foe') && (f === 'left' || f === 'killedComing') },
  { bit: 3, title: 'A wounded man fired upon', test: (k, f) => (k === 'own' || k === 'foe') && f === 'shot' },
  { bit: 4, title: 'A trap seen through', test: (k, f) => k === 'lure' && (f === 'left' || f === 'shot') },
  { bit: 5, title: 'A trap sprung', test: (k, f) => k === 'lure' && f === 'lured' },
  { bit: 6, title: 'Only the wind', test: (k, f) => k === 'none' && ['left', 'shot', 'empty'].includes(f) },
  { bit: 7, title: 'Every man present at stand-to', test: (k, f, w) => w.over.won && w.officer.alive && w.present('pike') && w.present('finch') },
];

export function bank(rec, w) {
  const n = { ...blank(), ...rec };
  n.watches = Math.min(LIMITS.watches, n.watches + 1);
  if (w.over.won) n.dawns = Math.min(n.watches, n.dawns + 1);
  if (w.voice.fate === 'saved') n.saved = Math.min(n.watches, n.saved + 1);
  n.best = Math.max(n.best, Math.min(LIMITS.best, w.over.score));
  n.longest = Math.max(n.longest, Math.min(240, Math.floor(w.frac * 240 + 1e-6)));
  for (const f of FATES) if (f.test(w.voice.c.kind, w.voice.fate, w)) n.fates |= 1 << f.bit;
  return n;
}
export const describe = d => `${d.watches} ${d.watches === 1 ? 'watch' : 'watches'} · ${d.dawns} ${d.dawns === 1 ? 'dawn' : 'dawns'} · best ${d.best}`;
