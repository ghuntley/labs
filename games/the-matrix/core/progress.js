// Chapter scoring and save updates.
import { CHAPTERS } from './chapters.js';
import { NET } from './net.js';

export const GRADE = ['', 'C', 'B', 'A', 'S'];
export const DIFFS = ['Story', 'Operative', 'The One'];

// Every finished chapter earns a base; skill adds to it and deaths and skips cost.
export function tally(stats, { beats = 1, from = 0, skips = 0, difficulty = 1 } = {}) {
  const played = Math.max(0, beats - from - skips), share = beats ? played / beats : 1;
  const base = Math.round(1000 * share), skill = stats.score, clean = Math.max(0, 500 - stats.deaths * 150) * (share > 0 ? 1 : 0);
  const mult = [0.75, 1, 1.5][difficulty] ?? 1;
  const score = Math.min(NET.maxScore, Math.round((base + skill + clean) * mult));
  const merit = (stats.perfect * 0.5 + Math.min(3, stats.combo / 10) + Math.min(3, skill / 800)) - stats.deaths * 1.2 - skips * 2;
  const grade = skips > beats / 2 ? 1 : merit >= 4 && !stats.deaths ? 4 : merit >= 1.5 || (!stats.deaths && !skips) ? 3 : merit >= -1.5 ? 2 : 1;
  return { score, grade, base, skill, clean, mult };
}
export const cleared = d => [...d.g].filter(c => c !== '0').length;
export const started = d => d.ch > 0 || d.b > 0 || cleared(d) > 0;
export const at = (d, ch, b) => ({ ...d, ch: Math.max(0, Math.min(CHAPTERS.length - 1, ch)), b: Math.max(0, Math.min(31, b)) });
export function complete(d, ch, { score, grade }) {
  const g = d.g.split(''); g[ch] = String(Math.max(+g[ch], grade));
  return { ...d, ch: Math.min(CHAPTERS.length - 1, ch + 1), b: 0, g: g.join(''), best: Math.max(d.best, score), total: Math.min(NET.maxCount, d.total + score) };
}
export const describe = d => `Chapter ${d.ch + 1}: ${CHAPTERS[d.ch]?.title ?? ''} · ${cleared(d)}/${CHAPTERS.length} cleared${d.wave ? ` · siege wave ${d.wave}` : ''}`;
