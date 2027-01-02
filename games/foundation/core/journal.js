// A journal of one part of the Chronicle: every chapter visited and what was done
// on each page. Replaying it rebuilds score, meters, the Galaxy and the open page.
//
// Form: visits joined by '.', each `<chapter><first page><page><page>…` and a '!'
// when the chapter was finished. A page is two characters. `~a:b:c` after the last
// visit holds a task left half done: targets found, misses, and the estimate in tenths.
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const IX = Object.fromEntries([...A].map((c, i) => [c, i]));
import { JOURNAL, JOURNAL_MAX } from './save.js';

// page = { pick: choice index or -1, task: -2 open | -1 skipped | 0..2, seen: bit mask }
const enc = p => { const v = (p.pick + 1) | ((p.task + 2) << 2) | ((p.seen & 127) << 5); return A[v & 63] + A[v >> 6]; };
const dec = (a, b) => { const v = IX[a] | (IX[b] << 6); return { pick: (v & 3) - 1, task: Math.min(2, ((v >> 2) & 7) - 2), seen: v >> 5 }; };

export function writeJournal(visits, half) {
  let s = visits.map(v => A[v.ch] + A[v.from] + v.pages.map(enc).join('') + (v.over ? '!' : '')).join('.');
  if (half && (half.got || half.misses || half.value)) s += `~${Math.min(255, half.got)}:${Math.min(99, half.misses)}:${Math.max(0, Math.min(99999, Math.round(half.value * 10)))}`;
  return s;
}

export function readJournal(s) {
  if (!s || s.length > JOURNAL_MAX || !JOURNAL.test(s)) return null;
  const [body, tail] = s.split('~');
  const visits = body.split('.').map(v => {
    const over = v.endsWith('!'), t = over ? v.slice(0, -1) : v, pages = [];
    for (let i = 2; i < t.length; i += 2) pages.push(dec(t[i], t[i + 1]));
    return { ch: IX[t[0]], from: IX[t[1]], pages, over };
  });
  let half = null;
  if (tail) { const [got, misses, value] = tail.split(':').map(Number); half = { got, misses, value: value / 10 }; }
  return { visits, half };
}
