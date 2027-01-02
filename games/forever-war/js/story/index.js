import { PRIVATE } from './private.js';
import { SERGEANT } from './sergeant.js';
import { MAJOR } from './major.js';
export const CHAPTERS = [...PRIVATE, ...SERGEANT, ...MAJOR];
export const PARTS = [...new Set(CHAPTERS.map(c => c.part))];
// '12-14' or 12 -> [12, 13, 14]
export const pages = pg => { if (pg === undefined) return []; const [a, b = a] = String(pg).split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); };
