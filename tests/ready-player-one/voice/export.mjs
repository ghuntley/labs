// Dump every voiced line for the recording pipeline: node export.mjs > script.json
import { script } from '../../../games/ready-player-one/core/script.js';
const out = [];
for (const [pack, ls] of Object.entries(script())) for (const l of ls) out.push({ pack, ...l });
console.log(JSON.stringify(out, null, 0).replace(/},{/g, '},\n{'));
