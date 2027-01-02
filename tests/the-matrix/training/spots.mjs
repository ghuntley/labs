// Lists every anchor and prop of the training sets, so the Blender builds keep clutter off them.
//   node tests/the-matrix/training/spots.mjs        writes spots.json beside this file
import { writeFileSync } from 'node:fs';
import { sets } from '../../../games/the-matrix/acts/training/index.js';

export function spots() {
  const out = {}, r = v => Math.round(v * 100) / 100 + 0;
  for (const [id, d] of Object.entries(sets)) {
    const seen = new Map();
    for (const v of [d, ...Object.values(d.variants || {})]) {
      for (const a of Object.values(v.anchors || {})) { const p = [r(a[0]), r(a[1]), r(a[2]), 0]; seen.set(p.join(), p); }
      for (const p of Object.values(v.props || {})) if (p?.pos) { const s = p.size || [1, 1, 1], q = [r(p.pos[0]), r(p.pos[1]), r(p.pos[2]), r(Math.min(3, Math.max(s[0], s[2]) / 2))]; seen.set(q.join(), q); }
    }
    out[id] = [...seen.values()];
  }
  return out;
}
if (process.argv[1] === import.meta.filename) writeFileSync(new URL('spots.json', import.meta.url), '{\n' + Object.entries(spots()).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
