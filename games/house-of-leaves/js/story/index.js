// The whole book, in reading order.
import { CHAPTERS, PARTS } from './dsl.js';
import './part1.js';
import './part2.js';
import './part3.js';
import './part4.js';
import './part5.js';
import './part6.js';
import './part7.js';

export { CHAPTERS, PARTS };
export const SCENES = CHAPTERS.flatMap(c => c.scenes);
export const sceneById = id => CHAPTERS[id >> 3]?.scenes[id & 7] || null;
// each page gets a stable bit inside its chapter
for (const c of CHAPTERS) { let n = 0; for (const s of c.scenes) { s.page0 = n; n += s.notes.length; } c.pages = n; }
export const TOTAL_PAGES = CHAPTERS.reduce((n, c) => n + c.pages, 0);
