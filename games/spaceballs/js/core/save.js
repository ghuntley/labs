// The saved record. Mirrors the auto/1 slot in services/realtime/spaceballs.mjs.
import { CHAPTERS } from './chapters.js';

export const LIMITS = { ch: 63, scene: 63, done: 2 ** 30 - 1, merch: 2 ** 30 - 1, bank: 100_000_000, run: 1_000_000, perfect: 10_000_000, best: 1_000_000 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ ch: 0, scene: 0, done: 0, merch: 0, bank: 0, run: 0, perfect: 0, best: 0 });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 8 && Object.entries(LIMITS).every(([k, m]) => Object.hasOwn(d, k) && int(d[k], m));
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));
export const bit = (m, i) => !!(m & (1 << i));
export const withBit = (m, i) => (m | (1 << i)) & LIMITS.done;
export const countBits = m => { let n = 0; for (let i = 0; i < 30; i++) if (bit(m, i)) n++; return n; };
export const resume = d => ({ ch: CHAPTERS[Math.min(d.ch, CHAPTERS.length - 1)].id, scene: d.scene, score: d.run });
export const started = d => !!(d.ch || d.scene || d.done || d.bank);
// Remember where the player is.
export const mark = (d, ch, scene, run, merch) => ({ ...d, ch: cap('ch', ch), scene: cap('scene', scene), run: cap('run', run), merch: merch ? withBit(d.merch, ch) : d.merch });
// Bank a finished chapter.
export function finish(d, ch, score, stats = {}) {
  const next = Math.min(ch + 1, CHAPTERS.length - 1);
  return { ...d, ch: next, scene: 0, run: 0, done: withBit(d.done, ch), merch: stats.merch ? withBit(d.merch, ch) : d.merch, bank: cap('bank', d.bank + score), perfect: cap('perfect', d.perfect + (stats.perfect || 0)), best: cap('best', Math.max(d.best, score)) };
}
export const describe = d => `${countBits(d.done)}/${CHAPTERS.length} chapters · ${CHAPTERS[Math.min(d.ch, CHAPTERS.length - 1)].title} · ${d.bank.toLocaleString('en-US')} spacebucks`;
