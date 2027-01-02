// The whole journey, chapter by chapter.
import p1 from './p1.js';
import p2 from './p2.js';
import p3 from './p3.js';
import p4 from './p4.js';
import p5 from './p5.js';
import p6 from './p6.js';

export const PARTS = [
  { n: 'I', code: 'KR15-T', title: 'The Manor' },
  { n: 'II', code: 'K4FK-R', title: 'Central Services' },
  { n: 'III', code: '4W-L', title: 'The Conservation Farm' },
  { n: 'IV', code: '80RH-5', title: 'The Central Library Archive' },
  { n: 'V', code: 'D4NT-A', title: 'The Wasteland' },
];
export const CHAPTERS = [p1, p2, p3, p4, p5, p6].flatMap((list, part) => list.map(c => ({ ...c, part: Math.min(part, 4) })));
CHAPTERS.forEach((c, i) => { c.idx = i; });
export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id);
export const label = c => (c.n === 'E' ? 'Epilogue' : /^\d/.test(c.n) ? `Chapter ${c.n}` : c.link || `Interconnection ${c.n}`);
