// Decodes every line a character speaks for lips.py.
//   node lips_export.mjs <work dir>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { CHAPTERS } from '../../../games/cryptonomicon/core/story.js';
import { packCues } from '../../../games/cryptonomicon/core/voice.js';
import { parseVoicePack, decodeOpus } from '../../../games/cryptonomicon/js/voice.js';
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const lines = [];
for (const key of ['barks', ...CHAPTERS.map(c => c.id)]) {
  const b = readFileSync(new URL(`../../../games/cryptonomicon/assets/voice/${key}.bin`, import.meta.url));
  const p = parseVoicePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  for (const c of packCues(key)) {
    if (c.who === 'narr' || c.via || !p.index[c.id]) continue;
    const [o, n, d] = p.index[c.id], s = await decodeOpus(new Uint8Array(p.buf, p.off + o, n), d);
    const f = `${key}_${c.id}.f32`; writeFileSync(`${out}/${f}`, Buffer.from(s.buffer, s.byteOffset, s.byteLength));
    lines.push({ key: `${key}:${c.id}`, f, text: c.text, mood: c.mood });
  }
}
writeFileSync(`${out}/lines.json`, JSON.stringify(lines)); console.log(lines.length);
