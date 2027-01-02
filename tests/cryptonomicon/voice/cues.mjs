// node tests/cryptonomicon/voice/cues.mjs > cues.json
import { CHAPTERS } from '../../../games/cryptonomicon/core/story.js';
import { packCues } from '../../../games/cryptonomicon/core/voice.js';
const out = { barks: packCues('barks') };
for (const c of CHAPTERS) out[c.id] = packCues(c.id);
console.log(JSON.stringify(out));
