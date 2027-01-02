// Dumps every spoken line for the voice pipeline: node lines.mjs > lines.json
import { CHAPTERS } from '../../../games/forever-war/js/story/index.js';
import { chapterLines } from '../../../games/forever-war/js/lines.js';
console.log(JSON.stringify(CHAPTERS.flatMap(c => chapterLines(c).map(l => ({ ch: c.id, ...l })))));
