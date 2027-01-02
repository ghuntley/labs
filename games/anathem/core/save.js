// Checkpoint format for the auto/1 slot. Kept well under 3 KiB.
import { NCH } from './deck.js';

export const MAXCH = 80;
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
// at: current chapter. f: faction. g: one char per chapter, '0' unplayed or grade 1-3.
// l: lore found, two base-36 chars (bitmask of up to 10) per chapter. b: best chapter score.
// xp: total learning. ar/aw/ab: arena rounds, wins, best.
// c: where the player stopped inside a chapter (see Chapter.snapshot), or [].
export const blank = () => ({ at: 0, f: 0, g: '', l: '', b: 0, xp: 0, ar: 0, aw: 0, ab: 0, c: [] });
export const STAGES = ['study', 'brief', 'choose', 'dialog', 'outro'];
export const SNAP = ['ch', 'stage', 'seed', 'f', 'read', 'mine', 'theirs', 'lore', 'motes', 'x', 'z', 'rx', 'rz', 'ins', 'claims', 'rclaims', 'rscore',
  'study', 'motesP', 'loreP', 'praxis', 'dialog', 'pk', 'k', 'right', 'rright', 'streak', 'wrong'];
const LIMIT = { ch: [0, MAXCH - 1], stage: [0, STAGES.length - 1], seed: [0, 2 ** 31], f: [0, 2], read: [0, 1023], mine: [0, 1023], theirs: [0, 1023], lore: [0, 1023], motes: [0, 2 ** 30],
  x: [-5000, 5000], z: [-5000, 5000], rx: [-5000, 5000], rz: [-5000, 5000], ins: [0, 9], claims: [0, 20], rclaims: [0, 20], pk: [0, 1000], k: [0, 20], right: [0, 20], rright: [0, 20], streak: [0, 20], wrong: [0, 20] };
export const validSnap = c => Array.isArray(c) && (c.length === 0 || (c.length === SNAP.length && c.every((v, i) => int(v, ...(LIMIT[SNAP[i]] || [0, 99999])))));
export const packSnap = o => SNAP.map(k => { const [lo, hi] = LIMIT[k] || [0, 99999]; return Math.max(lo, Math.min(hi, Math.round(o[k] || 0))); });
export const snapOf = d => (d.c?.length && d.c[0] < NCH ? Object.fromEntries(SNAP.map((k, i) => [k, d.c[i]])) : null);
export const withSnap = (d, c) => ({ ...d, at: c.length ? c[0] : d.at, c });
const KEYS = Object.keys(blank());
export function validSave(d) {
  return d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length && KEYS.every(k => Object.hasOwn(d, k)) &&
    int(d.at, 0, MAXCH - 1) && int(d.f, 0, 2) && typeof d.g === 'string' && d.g.length <= MAXCH && /^[0-3]*$/.test(d.g) &&
    typeof d.l === 'string' && d.l.length <= MAXCH * 2 && /^(?:[0-9a-s][0-9a-z])*$/.test(d.l) &&
    validSnap(d.c) && int(d.b, 0, 99999) && int(d.xp, 0, 99999999) && int(d.ar, 0, 9999999) && int(d.aw, 0, 9999999) && int(d.ab, 0, 99999);
}
export const grade = (d, i) => +(d.g[i] || 0);
export const loreMask = (d, i) => parseInt(d.l.slice(i * 2, i * 2 + 2) || '0', 36);
const put = (s, i, ch) => { s = s.padEnd(i + 1, '0'); return s.slice(0, i) + ch + s.slice(i + 1); };
export const cleared = d => [...d.g].filter(c => c !== '0').length;
export const bits = m => { let n = 0; for (; m; m >>= 1) n += m & 1; return n; };
export const loreCount = d => { let n = 0; for (let i = 0; i * 2 < d.l.length; i++) n += bits(loreMask(d, i)); return n; };

export function withLore(d, i, mask) { const m = (loreMask(d, i) | mask) & 1023; if (m === loreMask(d, i)) return d; const l = d.l.padEnd(i * 2 + 2, '0'); return { ...d, l: l.slice(0, i * 2) + m.toString(36).padStart(2, '0') + l.slice(i * 2 + 2) }; }
export function withResult(d, i, { grade: g, score, lore = 0, f = d.f }) {
  const n = withLore(d, i, lore), old = grade(d, i);
  return { ...n, c: [], f, at: Math.min(NCH - 1, i + 1), g: put(n.g, i, String(Math.max(old, clampG(g)))), b: Math.min(99999, Math.max(d.b, score)), xp: Math.min(99999999, d.xp + (old ? Math.round(score / 4) : score)) };
}
const clampG = g => Math.max(1, Math.min(3, g | 0));
export const withArena = (d, score, won) => ({ ...d, ar: Math.min(9999999, d.ar + 1), aw: Math.min(9999999, d.aw + (won ? 1 : 0)), ab: Math.min(99999, Math.max(d.ab, score)), xp: Math.min(99999999, d.xp + Math.round(score / 2)) });

export const RANKS = [[0, 'Fid'], [3000, 'Aspirant'], [9000, 'Avout'], [18000, 'Theor'], [30000, 'Peregrin'], [45000, 'Doyn'], [65000, 'Adept'], [90000, 'First Among Equals'], [120000, 'Saunt']];
export function rank(xp) { let i = 0; while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++; const nx = RANKS[i + 1]; return { i, name: RANKS[i][1], next: nx ? nx[0] : 0, k: nx ? (xp - RANKS[i][0]) / (nx[0] - RANKS[i][0]) : 1 }; }
export const describe = d => `${rank(d.xp).name} · ${cleared(d)}/${NCH} chapters · ${loreCount(d)} lore` + (d.f ? ` · ${d.f === 1 ? 'Rhetor' : 'Incanter'}` : '') + (d.ar ? ` · ${d.aw}/${d.ar} arena wins` : '');
