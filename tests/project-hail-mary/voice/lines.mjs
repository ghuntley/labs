// Lists every voiced line in story order for the recorder.
import { ACTS } from '../../../games/project-hail-mary/js/story/acts.js';
import { parse } from '../../../games/project-hail-mary/core/script.js';
import { chapterLines, lineKey } from '../../../games/project-hail-mary/core/voice.js';
import { BARKS } from '../../../games/project-hail-mary/core/barks.js';
const out = [], seen = new Set();
const add = (ch, who, text, kind = '') => { const key = lineKey(who, text); if (seen.has(key)) return; seen.add(key); out.push({ i: out.length, ch, who, text, key, kind }); };
for (const a of ACTS) for (const c of a.list) for (const [w, t, k] of chapterLines({ beats: parse(c.src) })) add(c.id, w, t, k);
for (const list of Object.values(BARKS)) for (const [w, t] of list) add('crew', w, t, 'play');
console.log(JSON.stringify(out));
