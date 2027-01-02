// Compact progress record. Keep the limits in step with services/realtime/templeos.mjs.
import { PROGRAMS, byId, TOUR } from './catalog.js';
import { T } from './tuning.js';

export const N = PROGRAMS.length; // 50
export const TRACKS = { shell: 16, oracle: 8, library: 32, demos: 48, jukebox: 96, psalmody: 32, files: 64, egypt: 8 };
export const MAX_BEST = 9999999, MAX_SONG = 64;

// s: one char per program, '0' unseen, '1' visited, '2'-'4' one to three stars.
export const blank = () => ({ s: '0'.repeat(N), b: Array(N).fill(0), k: Object.fromEntries(Object.keys(TRACKS).map(k => [k, ''])), song: '', runs: 0, gifts: 0 });
const int = (v, hi) => Number.isInteger(v) && v >= 0 && v <= hi;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
export const validSave = d => exact(d, ['s', 'b', 'k', 'song', 'runs', 'gifts']) && typeof d.s === 'string' && /^[0-4]{50}$/.test(d.s) &&
  Array.isArray(d.b) && d.b.length === N && d.b.every(v => int(v, MAX_BEST)) && exact(d.k, Object.keys(TRACKS)) &&
  Object.entries(TRACKS).every(([k, n]) => typeof d.k[k] === 'string' && d.k[k].length <= n / 4 && /^[0-9a-f]*$/.test(d.k[k])) &&
  typeof d.song === 'string' && d.song.length <= MAX_SONG * 2 && /^([0-9a-f]{2})*$/.test(d.song) && int(d.runs, 1e7) && int(d.gifts, 1e7);

export const clone = d => JSON.parse(JSON.stringify(d));
export const level = (d, id) => +d.s[byId[id].i];
export const stars = (d, id) => Math.max(0, level(d, id) - 1);
export const seals = d => [...d.s].filter(c => c > '1').length;
export const visited = d => [...d.s].filter(c => c > '0').length;
export const totalStars = d => [...d.s].reduce((a, c) => a + Math.max(0, c - 1), 0);
export const points = d => [...d.s].reduce((a, c) => a + (c > '0' ? T.visitPoints : 0) + (c > '1' ? T.sealPoints + (c - 2) * T.masteryPoints : 0), 0);
export const MAX_POINTS = N * (T.visitPoints + T.sealPoints + 2 * T.masteryPoints);
const put = (d, i, v) => { d.s = d.s.slice(0, i) + v + d.s.slice(i + 1); };

export function visit(d, id) { const i = byId[id].i; if (d.s[i] !== '0') return false; put(d, i, 1); return true; }
/** Record a win. Returns what improved. */
export function award(d, id, st, score = 0) {
  const i = byId[id].i, was = +d.s[i], now = 1 + Math.max(1, Math.min(3, st | 0)), sc = Math.max(0, Math.min(MAX_BEST, Math.round(score) || 0));
  const r = { first: was < 2, better: now > was && was >= 2, best: sc > d.b[i] && d.b[i] > 0 };
  if (now > was) put(d, i, now); if (sc > d.b[i]) d.b[i] = sc; return r;
}
export const has = (d, k, i) => !!((parseInt(d.k[k][i >> 2] || '0', 16) >> (i & 3)) & 1);
export function mark(d, k, i) {
  if (i < 0 || i >= TRACKS[k] || has(d, k, i)) return false;
  const a = d.k[k].padEnd((i >> 2) + 1, '0').split(''); a[i >> 2] = (parseInt(a[i >> 2], 16) | (1 << (i & 3))).toString(16); d.k[k] = a.join(''); return true;
}
export const count = (d, k) => { let n = 0; for (let i = 0; i < TRACKS[k]; i++) n += has(d, k, i); return n; };
export const nextTour = d => TOUR.find(([id]) => level(d, id) < 2) || null;
export const tourDone = d => TOUR.filter(([id]) => level(d, id) >= 2).length;
export const describe = d => `${seals(d)}/${N} seals · ${totalStars(d)} stars · ${points(d)} pts`;

// A composed hymn: two hex digits per note.
const LENS = [.25, .5, 1, 2];
export const packSong = notes => notes.slice(0, MAX_SONG).map(n => { const p = n.ona ? Math.max(1, Math.min(63, n.ona - 38)) : 0; let l = 0; LENS.forEach((v, i) => { if (Math.abs(v - n.beats) < Math.abs(LENS[l] - n.beats)) l = i; }); return (p * 4 + l).toString(16).padStart(2, '0'); }).join('');
export const unpackSong = s => (s.match(/../g) || []).map(h => { const v = parseInt(h, 16); return { ona: v >> 2 ? (v >> 2) + 38 : 0, beats: LENS[v & 3] }; });
