// Dumps every line to be voiced: node tests/house-of-leaves/voice/lines.mjs > lines.json
import { CHAPTERS } from '../../../games/house-of-leaves/js/story/index.js';
import { sceneLines, barkLines, BARK_PACK } from '../../../games/house-of-leaves/js/lines.js';
const out = [];
for (const c of CHAPTERS) for (const s of c.scenes) for (const { raw, step, ...l } of sceneLines(s)) out.push({ ...l, ch: c.i, scene: s.key });
for (const { raw, step, ...l } of barkLines()) out.push({ ...l, ch: BARK_PACK, scene: 'bark' });
console.log(JSON.stringify(out));
