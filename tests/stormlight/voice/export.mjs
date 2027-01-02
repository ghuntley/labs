// Writes every spoken line of every chapter for plan.py.
//   node tests/stormlight/voice/export.mjs > /tmp/voice/script.json
import { C, chapters } from '../load.mjs';
import { scriptOf } from '../../../games/stormlight/core/script.js';
const out = {};
for (const i of C.arcs.all) { const ch = chapters[C.index[i].id]; out[ch.id] = { care: !!ch.care, lines: scriptOf(ch).map(({ i, key, kind, who, text, pov }) => ({ i, key, kind, who, text, pov })) }; }
process.stdout.write(JSON.stringify(out));
