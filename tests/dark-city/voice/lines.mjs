// Dumps every spoken line for the recording tools.
import { CHAPTERS, lines } from '../../../games/dark-city/js/story/index.js';
import { CAST } from '../../../games/dark-city/js/core/vocab.js';
const all = [...CHAPTERS, { id: 'shift', n: 30 }];
const out = all.map(c => ({ n: c.n, id: c.id, lines: Object.values(lines(c.id)).flat().map(l => ({ key: l.key, id: l.id, role: CAST[l.who]?.[0] !== undefined ? CAST[l.who][1] : l.who, mood: l.mood, text: l.text, dir: l.dir, fx: l.fx })) }));
console.log(JSON.stringify(out));
