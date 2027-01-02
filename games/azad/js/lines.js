// Spoken lines by reference: 'chapter.scene', 'chapter.scene#2' or 'chapter.scene#0-3'.
import { SCRIPT } from './script.js';

export function lines(ref) {
  const m = /^(\w+)\.(\w+)(?:#(\d+)(?:-(\d+))?)?$/.exec(ref || '');
  const sc = m && SCRIPT[m[1]]?.[m[2]];
  if (!sc) return [];
  const a = m[3] === undefined ? 0 : +m[3], b = m[3] === undefined ? sc.length - 1 : m[4] === undefined ? a : +m[4];
  const out = [];
  for (let i = a; i <= b && i < sc.length; i++) out.push({ id: `${m[1]}.${m[2]}.${i}`, ch: m[1], key: `${m[2]}.${i}`, who: sc[i][0], text: sc[i][1], mood: sc[i][2] || '', i });
  return out;
}
export const chapterOf = ref => String(ref).split('.')[0];
export const ANN = { begin: 0, board: 1, move: 4, trap: 5, fall: 6, over: 7, won: 8, lost: 9, pact: 10, broken: 11, agreed: 12, lesser: 13 };
export const ann = i => `common.begin#${i}`;
export const HINT = { suggest: 0, odd: 1, behind: 2, elegant: 3, lucky: 4, focus: 5, decent: 6, mine: 7, now: 8, settled: 9 };
export const hint = k => `common.hints#${HINT[k]}`;
