// Dumps every line to be voiced: node extract.mjs > script.json
import { CHAPTERS } from '../../../games/service-model/js/story/index.js';
import { script } from '../../../games/service-model/js/story/script.js';
const out = CHAPTERS.map(c => ({ id: c.id, n: c.n, title: c.title, part: c.part, at: c.at, music: c.music, lines: script(c) }));
console.log(JSON.stringify(out));
