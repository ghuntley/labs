// Dumps the layout of every act set for the build scripts. node layouts.mjs out.json
import { writeFileSync } from 'node:fs';
import { content } from '../../../games/spaceballs/js/core/content.js';
const out = {};
for (const [id, s] of Object.entries(content.sets)) {
  const marks = {};
  for (const [k, m] of Object.entries(s.marks || {})) marks[k] = m.length === 2 ? [m[0], 0, m[1], 0] : [m[0], m[1], m[2], m[3] || 0];
  out[id] = { bounds: s.bounds, room: s.room, walls: s.walls || [], marks, props: s.props || {}, shots: s.shots || {}, variants: Object.keys(s.variants || {}), emitters: s.emitters || [], floor: s.floor };
}
writeFileSync(process.argv[2], JSON.stringify(out));
