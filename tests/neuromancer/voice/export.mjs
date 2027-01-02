// Lists every spoken step with its voice key, for the render pipeline.
// node tests/neuromancer/voice/export.mjs > lines.json
import { CHAPTERS } from '../../../games/neuromancer/js/story/index.js';
import { spokenSteps, voiceKey } from '../../../games/neuromancer/core/voice.js';
console.log(JSON.stringify(CHAPTERS.flatMap(c => spokenSteps(c).map(s => ({ ch: c.n, key: voiceKey(s), ...s })))));
