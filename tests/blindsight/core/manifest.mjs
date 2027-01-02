// Writes tests/blindsight/voice/lines.jsonl: every voiced line with its place in the chapter packs.
//   node tests/blindsight/core/manifest.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { compileAll, lines, MOODS } from '../story/compile.mjs';
import { bodyOf, modelFor } from '../../../games/blindsight/js/cast.js';

export function manifest() {
  const out = [];
  for (const ch of compileAll()) {
    const file = `assets/voice/ch${ch.n}.bin`, idx = JSON.parse(readFileSync(new URL(`../../../games/blindsight/assets/voice/ch${ch.n}.json`, import.meta.url)));
    const seen = new Set();
    for (const l of lines(ch)) {
      if (seen.has(l.v) || !idx[l.v]) continue; seen.add(l.v);
      const [byteOffset, byteLength, duration] = idx[l.v], scene = ch.scenes.find(s => l.where.startsWith(`${ch.n}.${s.id} `));
      out.push({ id: l.v, file, offset: 0, duration, byteOffset, byteLength, text: l.t, say: l.dir.say, speaker: l.w, body: modelFor(scene, bodyOf(l.w)),
        direction: l.dir.note ? `${l.dir.note} (${MOODS[l.m]?.dir || l.m})` : MOODS[l.m]?.dir || l.m, mood: l.m, chapter: ch.n, scene: scene.id });
    }
  }
  return out;
}
if (process.argv[1]?.endsWith('manifest.mjs')) { const m = manifest(); writeFileSync(new URL('../voice/lines.jsonl', import.meta.url), m.map(x => JSON.stringify(x)).join('\n') + '\n'); console.log(m.length, 'lines'); }
